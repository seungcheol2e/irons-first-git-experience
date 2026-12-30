"""매크로 소스를 엑셀 VBA의 규칙으로 읽어 본다 → python3 excel/tests/check.py

진짜 엑셀이 없는 곳에서도 '컴파일 오류'가 날 만한 것을 찾으려는 작은 VBA 읽기 도구다.
  · 문법: 블록의 짝, 식의 모양, 부르는 모양
  · 이름: 선언하지 않은 이름, 한 곳에 두 번 선언한 이름, 예약어, 모듈끼리 겹치는 이름 (VBA는 대소문자를 가리지 않는다)
  · 부르기: 인자의 수, ByRef 인자의 형, 돌려주는 것이 없는 Sub를 식에 쓴 것
  · 형: Set이 빠졌거나 잘못 붙은 것, 글과 수를 섞은 것, 16비트 정수끼리 셈하다 넘치는 것
  · 개체: 아래 표에 적어 둔 (엑셀 문서에서 확인한) 속성 · 메서드가 아닌 것
  · 글과 도형: 없는 글을 부르는 것, 같은 이름이 둘인 것 (매크로는 이름으로 찾고 대소문자를 가리지 않는다)
"""
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent

RESERVED = set('''and as boolean byref byte byval call case const currency date declare dim do double each else elseif empty end enum eqv erase event exit
false for friend function get global gosub goto if imp implements in input integer is let like lock long longlong longptr loop lset me mod new next not nothing null on open option optional or
paramarray preserve print private property public put raiseevent redim rem resume return rset seek select set single static stop string sub then to true type unlock until variant
wend while with withevents write xor step base text1 object debug circle scale pset currency decimal any alias lib attribute'''.split()) - {'base', 'text1'}
INT, LNG, DBL, STR, BOOL, VAR, BYT, OBJ, NOTHING = 'Integer', 'Long', 'Double', 'String', 'Boolean', 'Variant', 'Byte', 'Object', 'Nothing'
NUM = {INT, LNG, DBL, BYT}

# 이름: (최소 인자, 최대 인자, 돌려주는 형)
VBA = {k.lower(): v for k, v in {
    'Abs': (1, 1, 'same'), 'AscW': (1, 1, INT), 'CBool': (1, 1, BOOL), 'CDbl': (1, 1, DBL), 'ChrW': (1, 1, STR), 'CLng': (1, 1, LNG), 'CStr': (1, 1, STR), 'CByte': (1, 1, BYT),
    'DateSerial': (3, 3, VAR), 'Day': (1, 1, INT), 'Month': (1, 1, INT), 'Year': (1, 1, INT), 'Dir$': (0, 2, STR), 'Format$': (1, 4, STR), 'FreeFile': (0, 1, INT), 'IIf': (3, 3, VAR), 'InStr': (2, 4, LNG),
    'InStrRev': (2, 4, LNG), 'Int': (1, 1, 'same'), 'IsEmpty': (1, 1, BOOL), 'IsError': (1, 1, BOOL), 'IsMissing': (1, 1, BOOL), 'IsNull': (1, 1, BOOL), 'IsNumeric': (1, 1, BOOL), 'IsArray': (1, 1, BOOL), 'Join': (1, 2, STR),
    'LCase$': (1, 1, STR), 'UCase$': (1, 1, STR), 'Left$': (2, 2, STR), 'Right$': (2, 2, STR), 'Mid$': (2, 3, STR), 'Len': (1, 1, LNG), 'LOF': (1, 1, LNG), 'LTrim$': (1, 1, STR), 'RTrim$': (1, 1, STR), 'Trim$': (1, 1, STR),
    'MsgBox': (1, 5, INT), 'Now': (0, 0, VAR), 'Replace': (3, 6, STR), 'RGB': (3, 3, LNG), 'Rnd': (0, 1, DBL), 'Split': (1, 4, VAR), 'StrConv': (2, 3, STR), 'Timer': (0, 0, DBL), 'UBound': (1, 2, LNG), 'LBound': (1, 2, LNG),
    'Val': (1, 1, DBL), 'VarType': (1, 1, INT), 'Hex$': (1, 1, STR), 'Kill': (1, 1, None), 'MkDir': (1, 1, None), 'FileDateTime': (1, 1, VAR), 'Randomize': (0, 1, None), 'Space$': (1, 1, STR), 'String$': (2, 2, STR), 'Erl': (0, 0, LNG),
}.items()}
CONST = {k.lower(): v for k, v in {
    'vbCr': STR, 'vbLf': STR, 'vbCrLf': STR, 'vbTab': STR, 'vbString': INT, 'vbDate': INT, 'vbDouble': INT, 'vbUnicode': INT, 'vbFromUnicode': INT,
    'vbBoolean': INT, **{k: LNG for k in 'xlCopy xlCut xlMinimized xlNone xlUnderlineStyleNone xlUnlockedCells xlLeft xlRight xlCenter xlEdgeBottom xlInsideHorizontal xlContinuous xlThin xlValidateList xlValidAlertWarning xlBetween xlClipboardFormatText'.split()}}.items()}
GLOBAL = {'application': 'Application', 'thisworkbook': 'Workbook', 'activeworkbook': 'Workbook', 'activesheet': 'Worksheet', 'activewindow': 'Window', 'activecell': 'Range', 'err': 'ErrObject'}
# 개체의 속성(p, 쓸 수 있으면 w) · 메서드(m): (종류, 최소 인자, 최대 인자, 형)
W, P, M = 'w', 'p', 'm'
MEMBERS = {
    'Application': {'ScreenUpdating': (W, 0, 0, BOOL), 'EnableEvents': (W, 0, 0, BOOL), 'DisplayAlerts': (W, 0, 0, BOOL), 'EnableCancelKey': (W, 0, 0, LNG), 'Caller': (P, 0, 1, VAR), 'OnKey': (M, 1, 2, None), 'OnUndo': (M, 2, 2, None), 'Intersect': (M, 2, 30, 'Range'),
                    'CutCopyMode': (W, 0, 0, VAR), 'GetOpenFilename': (M, 0, 5, VAR), 'GetSaveAsFilename': (M, 0, 5, VAR), 'CountA': (M, 1, 30, VAR), 'ClipboardFormats': (P, 0, 1, VAR), 'PathSeparator': (P, 0, 0, STR)},
    'Workbook': {'Worksheets': (P, 0, 1, 'Worksheet'), 'Name': (P, 0, 0, STR), 'Path': (P, 0, 0, STR), 'ReadOnly': (P, 0, 0, BOOL), 'Save': (M, 0, 0, None), 'SaveCopyAs': (M, 1, 1, None), 'Saved': (W, 0, 0, BOOL)},
    'Worksheet': {'Name': (W, 0, 0, STR), 'CodeName': (P, 0, 0, STR), 'Paste': (M, 0, 2, None), 'Range': (P, 1, 2, 'Range'), 'Cells': (P, 0, 2, 'Range'), 'Rows': (P, 0, 1, 'Range'), 'Columns': (P, 0, 1, 'Range'), 'UsedRange': (P, 0, 0, 'Range'), 'Shapes': (P, 0, 1, 'Shapes'),
                  'ListObjects': (P, 0, 1, 'ListObjects'), 'Protect': (M, 0, 16, None), 'Unprotect': (M, 0, 1, None), 'Activate': (M, 0, 0, None), 'EnableSelection': (W, 0, 0, LNG), 'ScrollArea': (W, 0, 0, STR), 'Application': (P, 0, 0, 'Application')},
    'Range': {'Value': (W, 0, 1, VAR), 'Value2': (W, 0, 0, VAR), 'Cells': (P, 0, 2, 'Range'), 'Rows': (P, 0, 1, 'Range'), 'Columns': (P, 0, 1, 'Range'), 'Count': (P, 0, 0, LNG), 'Row': (P, 0, 0, LNG), 'Column': (P, 0, 0, LNG),
              'Width': (P, 0, 0, VAR), 'Height': (P, 0, 0, VAR), 'Left': (P, 0, 0, VAR), 'Top': (P, 0, 0, VAR), 'ColumnWidth': (W, 0, 0, VAR), 'Interior': (P, 0, 0, 'Interior'), 'Font': (P, 0, 0, 'Font'), 'Borders': (P, 0, 1, 'Borders'),
              'HorizontalAlignment': (W, 0, 0, VAR), 'VerticalAlignment': (W, 0, 0, VAR), 'IndentLevel': (W, 0, 0, VAR), 'WrapText': (W, 0, 0, VAR), 'Locked': (W, 0, 0, VAR), 'NumberFormat': (W, 0, 0, VAR), 'Merge': (M, 0, 1, None),
              'Select': (M, 0, 0, None), 'ClearContents': (M, 0, 0, None), 'Delete': (M, 0, 1, None), 'Insert': (M, 0, 2, None), 'Clear': (M, 0, 0, None), 'UnMerge': (M, 0, 0, None), 'Worksheet': (P, 0, 0, 'Worksheet'), 'Areas': (P, 0, 0, 'Areas'),
              'Formula': (W, 0, 0, VAR), 'HasFormula': (P, 0, 0, VAR), 'ShrinkToFit': (W, 0, 0, VAR), 'RowHeight': (W, 0, 0, VAR), 'Validation': (P, 0, 0, 'Validation'), 'Hyperlinks': (P, 0, 0, 'Hyperlinks'), 'FormatConditions': (P, 0, 0, 'FormatConditions'), 'ClearComments': (M, 0, 0, None)},
    'Areas': {'Count': (P, 0, 0, LNG)}, 'ListObjects': {'Count': (P, 0, 0, LNG), 'Item': (P, 1, 1, 'ListObject')}, 'ListObject': {'Unlist': (M, 0, 0, None)}, 'FormatConditions': {'Delete': (M, 0, 0, None)}, 'Hyperlinks': {'Delete': (M, 0, 0, None)}, 'Validation': {'Delete': (M, 0, 0, None), 'Add': (M, 1, 5, None), 'ShowError': (W, 0, 0, BOOL)},
    'Font': {'Name': (W, 0, 0, VAR), 'Size': (W, 0, 0, VAR), 'Bold': (W, 0, 0, VAR), 'Italic': (W, 0, 0, VAR), 'Underline': (W, 0, 0, VAR), 'Strikethrough': (W, 0, 0, VAR), 'Color': (W, 0, 0, VAR)},
    'Interior': {'Color': (W, 0, 0, VAR), 'Pattern': (W, 0, 0, VAR)}, 'Borders': {'LineStyle': (W, 0, 0, VAR), 'Weight': (W, 0, 0, VAR), 'Color': (W, 0, 0, VAR)},
    'Shapes': {'Count': (P, 0, 0, LNG), 'Item': (M, 1, 1, 'Shape')},
    'Shape': {'Name': (W, 0, 0, STR), 'Left': (W, 0, 0, DBL), 'Top': (W, 0, 0, DBL), 'Width': (W, 0, 0, DBL), 'Height': (W, 0, 0, DBL), 'Visible': (W, 0, 0, LNG), 'Fill': (P, 0, 0, 'FillFormat'), 'Line': (P, 0, 0, 'LineFormat'),
              'TextFrame2': (P, 0, 0, 'TextFrame2'), 'Adjustments': (P, 0, 0, 'Adjustments'), 'Type': (P, 0, 0, LNG), 'TopLeftCell': (P, 0, 0, 'Range'), 'Delete': (M, 0, 0, None)},
    'FillFormat': {'ForeColor': (P, 0, 0, 'ColorFormat'), 'Transparency': (W, 0, 0, DBL)}, 'LineFormat': {'ForeColor': (P, 0, 0, 'ColorFormat')}, 'ColorFormat': {'RGB': (W, 0, 0, LNG)},
    'TextFrame2': {'TextRange': (P, 0, 0, 'TextRange2'), 'MarginTop': (W, 0, 0, DBL)}, 'TextRange2': {'Text': (W, 0, 0, STR), 'Font': (P, 0, 0, 'Font2')},
    'Font2': {'Bold': (W, 0, 0, LNG), 'StrikeThrough': (W, 0, 0, LNG), 'Fill': (P, 0, 0, 'FillFormat')}, 'Adjustments': {'Item': (W, 1, 1, DBL)},
    'Window': {'Zoom': (W, 0, 0, VAR), 'ScrollRow': (W, 0, 0, LNG), 'ScrollColumn': (W, 0, 0, LNG), 'WindowState': (W, 0, 0, LNG), 'UsableWidth': (P, 0, 0, DBL), 'UsableHeight': (P, 0, 0, DBL)},
    'Collection': {'Add': (M, 1, 4, None), 'Item': (M, 1, 1, VAR), 'Count': (P, 0, 0, LNG), 'Remove': (M, 1, 1, None)},
    'ErrObject': {'Number': (P, 0, 0, LNG), 'Description': (P, 0, 0, STR), 'Raise': (M, 1, 5, None)},
}
MEMBERS = {t: {k.lower(): (k, *v) for k, v in m.items()} for t, m in MEMBERS.items()}
NAMED = {'protect': {'drawingobjects', 'contents', 'scenarios', 'userinterfaceonly', 'password'}}
EVENTS = {'workbook_open': 0, 'workbook_activate': 0, 'workbook_deactivate': 0, 'workbook_sheetactivate': 1, 'workbook_sheetdeactivate': 1, 'workbook_sheetselectionchange': 2, 'workbook_sheetchange': 2, 'workbook_windowresize': 1,
          'workbook_beforesave': 2, 'workbook_aftersave': 1}
CLASSES = set(MEMBERS) | {OBJ}
BOUND = {'day': 31, 'month': 12, 'year': 9999, 'vartype': 8204, 'freefile': 511, 'msgbox': 7, 'ascw': 32767}       # 16비트 정수를 돌려주는 함수의 가장 큰 값

TOKEN = re.compile(r'''\s*(?:(?P<str>"(?:[^"]|"")*")|(?P<num>&H[0-9A-Fa-f]+&?|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[#&!%@]?|\.\d+)|(?P<id>[A-Za-z][A-Za-z0-9_]*\$?)|(?P<op><=|>=|<>|:=|[=<>+\-*/\\^&(),.:#;]))''')


class Bad(Exception):
    pass


class Param:
    def __init__(self, name, typ, byval, optional, array):
        self.name, self.type, self.byval, self.optional, self.array = name, typ, byval, optional, array


class Proc:
    def __init__(self, mod, line, kind, name, params, ret, public):
        self.mod, self.line, self.kind, self.name, self.params, self.ret, self.public, self.body = mod, line, kind, name, params, ret, public, []
        self.least = sum(not p.optional for p in params)


class Var:
    def __init__(self, name, typ, array=False, const=False, line=0, value=None):
        self.name, self.type, self.array, self.const, self.line, self.value, self.used, self.set = name, typ, array, const, line, value, False, False


class Ex:
    """식 하나: 형, 배열인지, 넣을 수 있는 곳인지, 16비트 정수라면 가장 큰 값"""
    def __init__(self, typ, array=False, var=None, top=None, lit=False, member=None, prop=False):
        self.type, self.array, self.var, self.top, self.lit, self.member, self.prop = typ, array, var, top, lit, member, prop


def split_comment(line):
    inside = False
    for i, c in enumerate(line):
        if c == '"':
            inside = not inside
        elif c == "'" and not inside:
            return line[:i]
    return line


class Module:
    def __init__(self, name, src):
        self.name, self.lines, self.vars, self.procs, self.types, self.public, self.private = name, [], {}, {}, {}, set(), set()
        raw, buf, start = src.split('\n'), '', 0
        joined = 0
        for n, line in enumerate(raw, 1):
            code = split_comment(line).rstrip()
            if not buf:
                start, joined = n, 0
            if code.endswith(' _'):
                buf += code[:-1]
                joined += 1
                continue
            text = (buf + code).strip()
            if text:
                self.lines.append((start, text, joined))
            buf = ''


class Checker:
    def __init__(self, sources, keys=None):
        self.out, self.notes, self.mods = [], [], {n: Module(n, s) for n, s in sources.items()}
        self.keys, self.used_keys = keys or {}, set()
        self.types, self.globals, self.procs = {}, {}, {}
        for n, s in sources.items():
            for i, line in enumerate(s.split('\n'), 1):
                if len(line) > 1000:
                    self.say(n, i, '한 줄이 너무 길다')
                if any(ord(c) > 126 or (ord(c) < 32 and c != '\t') for c in line):
                    self.say(n, i, 'ASCII가 아닌 글자')
        for m in self.mods.values():
            self.outline(m)
        self.clashes()
        for m in self.mods.values():
            for p in m.procs.values():
                Body(self, m, p).run()
        for m in self.mods.values():
            for v in m.vars.values():
                if not v.used and not (v.name.lower() in m.public and v.const):
                    self.note(m.name, v.line, f'쓰지 않는 이름: {v.name}')
            for p in m.procs.values():
                if not getattr(p, 'called', False) and p.name.lower() not in EVENTS:
                    self.note(m.name, p.line, f'부르는 곳이 없는 프로시저: {p.name}')

    def say(self, mod, line, text):
        self.out.append(f'{mod}:{line}: {text}')

    def note(self, mod, line, text):
        self.notes.append(f'{mod}:{line}: {text}')

    # ── 모듈의 뼈대 ──
    def outline(self, m):
        i, L, seen_proc = 0, m.lines, False
        if m.lines and m.lines[0][1].lower() != 'option explicit':
            self.say(m.name, 1, 'Option Explicit이 없다')
        while i < len(L):
            n, t, joined = L[i]
            i += 1
            low = t.lower()
            if joined > 24:
                self.say(m.name, n, '이어 쓴 줄이 너무 많다')
            if low.startswith('option '):
                continue
            g = re.match(r'(public|private)?\s*type\s+(\w+)$', low)
            if g:
                fields = {}
                name = t.split()[-1]
                while i < len(L) and L[i][1].lower() != 'end type':
                    f = re.match(r'(\w+)\s+As\s+(\w+)$', L[i][1])
                    if not f:
                        self.say(m.name, L[i][0], 'Type의 칸을 읽지 못함: ' + L[i][1])
                    else:
                        if f.group(1).lower() in fields:
                            self.say(m.name, L[i][0], '두 번 적은 칸: ' + f.group(1))
                        if f.group(1).lower() in RESERVED:
                            self.say(m.name, L[i][0], '예약어를 칸 이름으로 썼다: ' + f.group(1))
                        fields[f.group(1).lower()] = (f.group(1), f.group(2))
                    i += 1
                i += 1
                self.types[name.lower()] = (name, fields)
                continue
            g = re.match(r'(?:(Public|Private)\s+)?(Sub|Function)\s+(\w+)\s*\((.*)\)(?:\s+As\s+(\w+(?:\(\))?))?$', t)
            if g:
                seen_proc = True
                p = Proc(m, n, g.group(2), g.group(3), self.params(m, n, g.group(4)), g.group(5) if g.group(2) == 'Function' else None, (g.group(1) or 'Public') == 'Public')
                if p.kind == 'Function' and not g.group(5):
                    self.say(m.name, n, f'돌려주는 형이 없다: {p.name}')
                end = 'end ' + p.kind.lower()
                while i < len(L) and L[i][1].lower() != end:
                    if re.match(r'(?:(?:public|private)\s+)?(?:sub|function)\s', L[i][1].lower()):
                        self.say(m.name, L[i][0], f'{p.name}이(가) 끝나기 전에 다른 프로시저가 시작된다')
                        break
                    p.body.append(L[i])
                    i += 1
                else:
                    if i >= len(L):
                        self.say(m.name, n, f'{end}가 없다: {p.name}')
                    i += 1
                if p.name.lower() in m.procs:
                    self.say(m.name, n, f'같은 이름의 프로시저: {p.name}')
                if p.name.lower() in RESERVED or p.name.lower() in VBA or p.name.lower() + '$' in VBA or p.name.lower() in GLOBAL or p.name.lower() in CONST:
                    self.say(m.name, n, f'VBA가 쓰는 이름: {p.name}')
                m.procs[p.name.lower()] = p
                (m.public if p.public else m.private).add(p.name.lower())
                continue
            g = re.match(r'(Public|Private|Dim)\s+(Const\s+)?(.+)$', t)
            if g:
                if seen_proc:
                    self.say(m.name, n, '프로시저 뒤에 모듈 변수를 선언했다')
                for v in self.declare(m, n, g.group(3), bool(g.group(2))):
                    k = v.name.lower()
                    if k in m.vars:
                        self.say(m.name, n, f'두 번 선언한 이름: {v.name}')
                    m.vars[k] = v
                    (m.public if g.group(1) == 'Public' else m.private).add(k)
                continue
            self.say(m.name, n, '모듈 바깥에 올 수 없는 줄: ' + t)

    def pieces(self, s):
        """괄호와 따옴표 바깥의 쉼표로 나눈다"""
        out, depth, quote, cur = [], 0, False, ''
        for c in s:
            if c == '"':
                quote = not quote
            if not quote:
                depth += (c == '(') - (c == ')')
                if c == ',' and not depth:
                    out.append(cur.strip())
                    cur = ''
                    continue
            cur += c
        return out + [cur.strip()] if cur.strip() else out

    def params(self, m, n, s):
        out = []
        for t in self.pieces(s):
            g = re.match(r'(Optional\s+)?(ByVal|ByRef)?\s*(\w+)(\(\))?\s+As\s+(\w+)(?:\s*=\s*(-?\d+|"[^"]*"|True|False))?$', t)
            if not g:
                self.say(m.name, n, '인자를 읽지 못함: ' + t)
                continue
            p = Param(g.group(3), g.group(5), g.group(2) == 'ByVal', bool(g.group(1)), bool(g.group(4)))
            if not g.group(2) and m.name != 'ThisWorkbook':
                self.say(m.name, n, f'ByVal / ByRef가 없다: {p.name}')
            if p.array and p.byval:
                self.say(m.name, n, f'배열 인자는 ByRef여야 한다: {p.name}')
            if p.byval and p.type.startswith('T') and p.type[1:2].isupper():
                self.say(m.name, n, f'Type 인자는 ByRef여야 한다: {p.name}')
            if g.group(6) and not p.optional:
                self.say(m.name, n, f'Optional이 아닌데 기본값이 있다: {p.name}')
            if p.optional and p.type != VAR and not g.group(6):
                self.note(m.name, n, f'빠졌는지 알 수 없는 Optional: {p.name}')
            if p.name.lower() in RESERVED:
                self.say(m.name, n, f'예약어를 인자 이름으로 썼다: {p.name}')
            if p.name.lower() in [q.name.lower() for q in out]:
                self.say(m.name, n, f'두 번 적은 인자: {p.name}')
            out.append(p)
        return out

    def declare(self, m, n, s, const):
        out = []
        for t in self.pieces(s):
            if const:
                g = re.match(r'(\w+)\s+As\s+(\w+)\s*=\s*(.+)$', t)
                if not g:
                    self.say(m.name, n, '상수를 읽지 못함: ' + t)
                    continue
                if re.search(r'[A-Za-z]\w*\s*\(', re.sub(r'"[^"]*"', '', g.group(3))):
                    self.say(m.name, n, '상수에 함수를 썼다: ' + t)
                value = None
                if re.fullmatch(r'-?\d+', g.group(3)):
                    value = int(g.group(3))
                out.append(Var(g.group(1), g.group(2), const=True, line=n, value=value))
            else:
                g = re.match(r'(\w+)(\([^)]*\))?\s+As\s+(New\s+)?(\w+)$', t)
                if not g:
                    self.say(m.name, n, '선언을 읽지 못함 (형을 꼭 적는다): ' + t)
                    continue
                out.append(Var(g.group(1), g.group(4), array=bool(g.group(2)), line=n))
            v = out[-1]
            if v.name.lower() in RESERVED:
                self.say(m.name, n, f'예약어를 이름으로 썼다: {v.name}')
            if v.type.lower() not in {x.lower() for x in (INT, LNG, DBL, STR, BOOL, VAR, BYT, OBJ, *CLASSES)} and v.type.lower() not in self.types:
                self.later = getattr(self, 'later', [])
                self.later.append((m.name, n, v.type))
        return out

    def clashes(self):
        for mod, n, t in getattr(self, 'later', []):
            if t.lower() not in self.types:
                self.say(mod, n, f'모르는 형: {t}')
        for m in self.mods.values():
            for k in m.vars:
                if k in m.procs:
                    self.say(m.name, m.vars[k].line, f'변수와 프로시저의 이름이 같다: {m.vars[k].name}')
            for k in m.public | m.private:
                if k in [x.lower() for x in self.mods]:
                    self.say(m.name, 0, f'모듈과 이름이 같다: {k}')
        where = {}
        for m in self.mods.values():
            for k in m.public:
                where.setdefault(k, []).append(m)
        for k, ms in where.items():
            if len(ms) > 1 and all(m.name != 'ThisWorkbook' for m in ms):
                self.say(ms[0].name, 0, f'여러 모듈에 있는 Public 이름: {k} ({", ".join(m.name for m in ms)})')
            m = ms[0]
            if k in m.procs:
                self.procs[k] = m.procs[k]
            else:
                self.globals[k] = m.vars[k]
        for m in self.mods.values():
            for k in m.private:
                if k in where:
                    self.note(m.name, 0, f'Private인데 다른 모듈의 Public과 이름이 같다: {k} ({where[k][0].name})')


class Body:
    """프로시저 하나를 줄마다 읽는다"""
    def __init__(self, c, m, p):
        self.c, self.m, self.p, self.local, self.n, self.blocks, self.labels, self.gotos = c, m, p, {}, p.line, [], set(), []

    def say(self, text):
        self.c.say(self.m.name, self.n, f'{self.p.name}: {text}')

    def note(self, text):
        self.c.note(self.m.name, self.n, f'{self.p.name}: {text}')

    def run(self):
        p = self.p
        for a in p.params:
            v = Var(a.name, a.type, a.array, line=p.line)
            v.used = v.set = True
            v.param = a
            self.local[a.name.lower()] = v
        for n, t, _ in p.body:
            self.n = n
            try:
                self.line(t)
            except Bad as e:
                self.say(f'{e}  ← {t}')
        for kind, n in self.blocks:
            self.n = n
            self.say(f'끝나지 않은 {kind}')
        for lab, n in self.gotos:
            if lab not in self.labels:
                self.n = n
                self.say(f'없는 이름표: {lab}')
        for v in self.local.values():
            if not v.used:
                self.n = v.line
                self.note(f'쓰지 않는 변수: {v.name}')
        if p.kind == 'Function' and not getattr(p, 'given', False):
            self.n = p.line
            self.note('돌려주는 값을 넣는 곳이 없다')

    # ── 낱말 ──
    def tokens(self, t):
        out, at = [], 0
        while at < len(t):
            if not t[at:].strip():
                break
            g = TOKEN.match(t, at)
            if not g:
                raise Bad('읽을 수 없는 글자: ' + t[at:at + 12])
            kind = g.lastgroup
            out.append((kind, g.group(kind)))
            at = g.end()
        return out

    def line(self, t):
        g = re.match(r'(\w+):$', t)
        if g:
            if g.group(1).lower() in self.labels:
                self.say('두 번 쓴 이름표: ' + g.group(1))
            self.labels.add(g.group(1).lower())
            return
        # 줄 안의 ':' 으로 나뉜 문장들
        toks, part, parts = self.tokens(t), [], []
        for k in toks:
            if k == ('op', ':'):
                parts.append(part)
                part = []
            else:
                part.append(k)
        parts.append(part)
        low = t.lower()
        if len(parts) > 1 and low.startswith('case ') and parts[0]:
            self.statement(parts[0])
            parts = parts[1:]
        for x in parts:
            if x:
                self.statement(x)

    # ── 문장 ──
    def word(self, i=0):
        return self.t[i][1].lower() if i < len(self.t) and self.t[i][0] == 'id' else ''

    def statement(self, toks):
        self.t, self.i = toks, 0
        w, w2 = self.word(), self.word(1)
        if w == 'dim' or w == 'static':
            text = re.sub(r'\s*\(\s*', '(', ' '.join(x[1] for x in toks[1:])).replace(' )', ')')
            for v in self.c.declare(self.m, self.n, text, False):
                self.local_var(v)
            for g in re.finditer(r'\(([^()]*)\)', text):
                for name in re.findall(r'[A-Za-z]\w*', g.group(1)):
                    if name.lower() != 'to' and not self.constant(name):
                        self.say(f'고정 배열의 크기가 상수가 아니다: {name}')
            return
        if w == 'const':
            for v in self.c.declare(self.m, self.n, ' '.join(x[1] for x in toks[1:]), True):
                self.local_var(v)
            return
        if w == 'redim':
            return self.redim(w2 == 'preserve')
        if w == 'if':
            return self.if_()
        if w == 'elseif':
            self.i = 1
            self.cond()
            self.want('then')
            self.done()
            if not self.blocks or self.blocks[-1][0] != 'If':
                self.say('짝이 없는 ElseIf')
            return
        if w == 'else' and len(toks) == 1:
            if not self.blocks or self.blocks[-1][0] not in ('If',):
                self.say('짝이 없는 Else')
            return
        if w == 'end' and len(toks) == 2:
            kind = {'if': 'If', 'select': 'Select', 'with': 'With'}.get(w2)
            if not kind:
                return self.say('모르는 End')
            return self.close(kind)
        if w == 'for':
            return self.for_()
        if w == 'next':
            var = self.close('For')
            if len(toks) > 1:
                if len(toks) != 2:
                    self.say('Next 뒤에는 변수 하나만')
                elif var and w2 != var:
                    self.say(f'Next {w2} — For는 {var}')
            return
        if w == 'do':
            self.i = 1
            if len(toks) > 1:
                if w2 not in ('while', 'until'):
                    raise Bad('Do 뒤를 읽지 못함')
                self.i = 2
                self.cond()
                self.done()
            self.blocks.append(('Do', self.n))
            return
        if w == 'loop':
            self.close('Do')
            if len(toks) > 1:
                self.i = 2
                self.cond()
                self.done()
            return
        if w == 'select':
            self.i = 2
            self.expr()
            self.done()
            self.blocks.append(('Select', self.n))
            return
        if w == 'case':
            if not self.blocks or self.blocks[-1][0] != 'Select':
                self.say('짝이 없는 Case')
            if w2 == 'else' and len(toks) == 2:
                return
            self.i = 1
            while True:
                if self.word(self.i) == 'is':
                    self.i += 2
                self.expr()
                if self.word(self.i) == 'to':
                    self.i += 1
                    self.expr()
                if not self.take(','):
                    break
            return self.done()
        if w == 'exit':
            if w2 in ('sub', 'function'):
                if w2 != self.p.kind.lower():
                    self.say(f'{self.p.kind} 안의 Exit {w2}')
            elif w2 in ('for', 'do'):
                if not any(b[0].lower() == w2 for b in self.blocks):
                    self.say(f'{w2} 바깥의 Exit')
            else:
                self.say('모르는 Exit')
            return
        if w == 'on':
            text = ' '.join(x[1].lower() for x in toks)
            if text == 'on error resume next' or text == 'on error goto 0':
                return
            g = re.match(r'on error goto (\w+)$', text)
            if not g:
                raise Bad('On Error를 읽지 못함')
            return self.gotos.append((g.group(1), self.n))
        if w == 'goto':
            return self.gotos.append((w2, self.n))
        if w in ('open', 'close', 'put', 'get'):
            return self.file(w)
        if w == 'set':
            self.i = 1
            return self.assign(True)
        if w == 'call':
            raise Bad('Call은 쓰지 않는다')
        if w == 'with':
            raise Bad('With는 쓰지 않는다 (배열 속 Type에서 엑셀과 LibreOffice가 다르게 군다)')
        if w in RESERVED - {'me', 'empty', 'nothing'}:
            raise Bad('모르는 문장')
        # 넣기인가 부르기인가: 괄호 바깥에 '='가 있고 그 앞이 '이름(…).이름…' 꼴이면 넣기
        depth = 0
        for k, (kind, s) in enumerate(toks):
            depth += (s == '(' and kind == 'op') - (s == ')' and kind == 'op')
            if kind == 'op' and s == '=' and not depth:
                if self.lvalue(toks[:k]):
                    return self.assign(False)
                break
        self.call()

    @staticmethod
    def lvalue(toks):
        """a, a(…), a.b, a(…).b(…) … 꼴인가"""
        depth, last = 0, ''
        for kind, s in toks:
            if depth == 0:
                if kind == 'id':
                    if last not in ('', '.'):
                        return False
                elif kind == 'op' and s == '(':
                    if last != 'id':
                        return False
                elif not (kind == 'op' and s == '.' and last in ('id', ')')):
                    return False
            if kind == 'op' and s in '()':
                depth += 1 if s == '(' else -1
            if depth == 0:
                last = 'id' if kind == 'id' else s
        return depth == 0

    def local_var(self, v):
        k = v.name.lower()
        if k in self.local:
            self.say(f'두 번 선언한 변수: {v.name}')
        if k == self.p.name.lower():
            self.say(f'함수와 같은 이름의 변수: {v.name}')
        v.line = self.n
        self.local[k] = v

    def constant(self, name):
        v = self.local.get(name.lower()) or self.m.vars.get(name.lower()) or self.c.globals.get(name.lower())
        return bool(v and v.const)

    def close(self, kind):
        if not self.blocks or self.blocks[-1][0] != kind:
            self.say(f'{kind}의 짝이 맞지 않는다 (열린 것: {[b[0] for b in self.blocks]})')
            return None
        b = self.blocks.pop()
        return getattr(self, 'vars', {}).pop(len(self.blocks), None) if kind == 'For' else None

    def if_(self):
        self.i = 1
        self.cond()
        self.want('then')
        if self.i == len(self.t):
            self.blocks.append(('If', self.n))
            return
        rest = self.t[self.i:]
        # 한 줄 If: Then 문장 [Else 문장]
        depth, cut = 0, None
        for k, (kind, s) in enumerate(rest):
            if kind == 'id' and s.lower() == 'else':
                cut = k
                break
        first, second = (rest, None) if cut is None else (rest[:cut], rest[cut + 1:])
        for part in (first, second):
            if part is None:
                continue
            if not part:
                raise Bad('빈 Then / Else')
            if part[0][1].lower() in ('if', 'for', 'do', 'select', 'dim', 'redim'):
                raise Bad('한 줄 If 안의 ' + part[0][1])
            self.statement(part)
        if second is not None:
            for part in (first, second):
                if len(part) > 1 and part[1] != ('op', '=') and not self.lvalue_first(part):
                    self.say('한 줄 If … Else 안에서 인자 있는 프로시저를 부른다 (LibreOffice가 읽지 못한다)')

    def lvalue_first(self, part):
        for k, (kind, s) in enumerate(part):
            if kind == 'op' and s == '=':
                return self.lvalue(part[:k])
        return False

    def for_(self):
        if not hasattr(self, 'vars'):
            self.vars = {}
        if self.word(1) == 'each':
            v = self.find(self.word(2))
            if v is None:
                raise Bad('선언하지 않은 변수: ' + self.word(2))
            v.used = v.set = True
            self.i = 3
            self.want('in')
            self.expr()
            self.done()
        else:
            v = self.find(self.word(1))
            if v is None:
                raise Bad('선언하지 않은 변수: ' + self.word(1))
            if v.type not in (LNG, INT):
                self.say(f'For의 변수가 정수가 아니다: {v.name} As {v.type}')
            v.used = v.set = True
            self.i = 2
            self.need('=')
            self.number(self.expr(), 'For의 시작')
            self.want('to')
            self.number(self.expr(), 'For의 끝')
            if self.word(self.i) == 'step':
                self.i += 1
                self.number(self.expr(), 'For의 Step')
            self.done()
        self.vars[len(self.blocks)] = self.word(2) if self.word(1) == 'each' else self.word(1)
        self.blocks.append(('For', self.n))

    def redim(self, keep):
        self.i = 2 if keep else 1
        name = self.word(self.i)
        v = self.find(name)
        if v is None:
            raise Bad('선언하지 않은 배열: ' + name)
        if not v.array and v.type != VAR:
            self.say(f'배열이 아닌 것을 ReDim: {v.name}')
        v.used = v.set = True
        self.i += 1
        self.need('(')
        while True:
            self.number(self.expr(), 'ReDim의 크기')
            if self.word(self.i) == 'to':
                self.i += 1
                self.number(self.expr(), 'ReDim의 크기')
            if not self.take(','):
                break
        self.need(')')
        self.done()

    def file(self, w):
        text = ' '.join(x[1] for x in self.t)
        shapes = {'open': r'Open (\w+) For Binary Access (Read|Write) As # (\w+)$', 'close': r'Close # (\w+)$', 'put': r'Put # (\w+) , 1 , (\w+)$', 'get': r'Get # (\w+) , 1 , (\w+)$'}
        g = re.match(shapes[w], text)
        if not g:
            raise Bad('파일 문장을 읽지 못함')
        for name in g.groups():
            if name not in ('Read', 'Write'):
                v = self.find(name.lower())
                if v is None:
                    raise Bad('선언하지 않은 이름: ' + name)
                v.used = v.set = True

    def assign(self, is_set):
        target = self.primary(True)
        self.need('=')
        value = self.expr()
        self.done()
        t, v = target.type, value.type
        if target.member and target.member[1] != W:
            self.say(f'쓸 수 없는 속성에 넣는다: {target.member[0]}')
        if target.var is not None and target.var.const:
            self.say(f'상수에 넣는다: {target.var.name}')
        if is_set:
            if t not in CLASSES and t != VAR:
                self.say(f'개체가 아닌 것에 Set ({t})')
            if v not in CLASSES and v not in (VAR, NOTHING):
                self.say(f'개체가 아닌 것을 Set ({v})')
            if t in MEMBERS and v in MEMBERS and t != v:
                self.say(f'형이 다른 개체를 Set ({t} ← {v})')
            return
        if t in CLASSES:
            self.say(f'Set이 빠졌다 ({t})')
        if v in CLASSES or v == NOTHING:
            self.say(f'개체를 Set 없이 넣는다 ({v})')
        if target.array != value.array and not (t == VAR or v == VAR):
            self.say('배열과 배열이 아닌 것')
        self.fits(t, value, '넣는 값')

    def fits(self, t, value, what):
        v = value.type
        if v is None:
            self.say(f'돌려주는 것이 없는 프로시저를 값으로 썼다 ({what})')
        elif t in NUM and v == STR:
            self.say(f'{what}: 수에 글을 넣는다')
        elif t == STR and v in NUM | {BOOL}:
            self.say(f'{what}: 글에 {v}을(를) 그대로 넣는다')
        elif t in (LNG, INT, BYT) and v == DBL and not value.lit:
            self.note(f'{what}: {t} ← Double (반올림)')
        elif t == INT and v == LNG:
            self.note(f'{what}: Integer ← Long')
        elif t == BOOL and v == STR:
            self.say(f'{what}: Boolean에 글')
        elif t in NUM and v == BOOL:
            self.say(f'{what}: 수에 Boolean (True는 -1)')
        elif t.lower() in self.c.types and t != v:
            self.say(f'{what}: {t}에 {v}')
        elif v and v.lower() in self.c.types and t != v:
            self.say(f'{what}: {t}에 {v}')

    def number(self, e, what):
        if e.type not in NUM | {VAR}:
            self.say(f'{what}이(가) 수가 아니다 ({e.type})')
        elif e.type == DBL and not e.lit:
            self.note(f'{what}: Double')

    def cond(self):
        e = self.expr()
        if e.type not in (BOOL, VAR):
            self.say(f'조건이 Boolean이 아니다 ({e.type})')

    def call(self):
        """값을 쓰지 않는 부르기 — 인자는 괄호 없이"""
        # 이름 하나이거나 a.b.c 꼴의 앞부분을 읽고, 남은 것을 인자로
        kind, name = self.t[0]
        if kind != 'id':
            raise Bad('문장이 이름으로 시작하지 않는다')
        low = name.lower()
        dotted = len(self.t) > 1 and any(k == ('op', '.') for k in self.top_level())
        if not dotted:
            p = self.proc(low)
            if p is None and low not in VBA and low + '$' not in VBA:
                raise Bad(f'모르는 프로시저: {name}')
            self.i = 1
            if self.i < len(self.t) and self.t[self.i] == ('op', '(') and self.closing(self.i) == len(self.t) - 1:
                depth = 0
                for tok in self.t[self.i:]:
                    depth += (tok == ('op', '(')) - (tok == ('op', ')'))
                    if depth == 1 and tok == ('op', ','):
                        self.say(f'부를 때 괄호를 쓰지 않는다: {name}')
                        break
            args = self.args(None)
            self.done()
            if p is not None:
                self.match(p, args)
            else:
                least, most, _ = VBA.get(low) or VBA[low + '$']
                if not least <= len(args) <= most:
                    self.say(f'{name}의 인자 수: {len(args)}')
            return
        e = self.primary(False, stop=True)
        if not e.member:
            raise Bad('부르기를 읽지 못함')
        args = self.args(e.member[0]) if self.i < len(self.t) else []
        self.done()
        _, kind, least, most, _ = e.member
        if kind != M:
            self.say(f'메서드가 아닌 것을 부른다: {e.member[0]}')
        if args and not least <= len(args) <= most:
            self.say(f'{e.member[0]}의 인자 수: {len(args)}')
        elif not args and least > 0:
            self.say(f'{e.member[0]}의 인자가 없다')

    def top_level(self):
        depth, out = 0, []
        for k, tok in enumerate(self.t):
            if tok == ('op', '('):
                depth += 1
            if depth == 0:
                if k and tok[0] != 'op' and self.t[k - 1] != ('op', '.'):
                    break                                             # 여기부터는 인자
                out.append(tok)
            if tok == ('op', ')'):
                depth -= 1
        return out

    def closing(self, i):
        depth = 0
        for k in range(i, len(self.t)):
            depth += (self.t[k] == ('op', '(')) - (self.t[k] == ('op', ')'))
            if depth == 0:
                return k
        return -1

    def args(self, method, end=None):
        out = []
        if self.i >= len(self.t) or (end and self.t[self.i] == ('op', end)):
            return out
        while True:
            if self.t[self.i:self.i + 1] == [('op', ',')]:
                out.append(None)                                      # 비운 인자
                self.i += 1
                continue
            if self.i + 1 < len(self.t) and self.t[self.i + 1] == ('op', ':='):
                name = self.word(self.i)
                if name not in NAMED.get((method or '').lower(), ()):
                    self.say(f'모르는 이름 붙은 인자: {name}')
                self.i += 2
            out.append(self.expr())
            if not self.take(','):
                return out

    def match(self, p, args):
        p.called = True
        if not p.least <= len(args) <= len(p.params):
            return self.say(f'{p.name}의 인자 수: {len(args)} (선언은 {len(p.params)})')
        for a, e in zip(p.params, args):
            if e is None:
                if not a.optional:
                    self.say(f'{p.name}: 비운 인자 {a.name}')
                continue
            if a.array:
                if not e.array or e.var is None:
                    self.say(f'{p.name}: {a.name}에는 배열을 줘야 한다')
                elif e.type != a.type:
                    self.say(f'{p.name}: {a.name}() As {a.type} ← {e.type} 배열')
                continue
            if e.array and a.type != VAR:
                self.say(f'{p.name}: {a.name}에 배열을 준다')
            if a.type in CLASSES:
                if e.type not in CLASSES and e.type != NOTHING:
                    self.say(f'{p.name}: {a.name} As {a.type} ← {e.type}')
                elif a.type != OBJ and e.type in MEMBERS and e.type != a.type:
                    self.say(f'{p.name}: {a.name} As {a.type} ← {e.type}')
            elif e.type in CLASSES and a.type != VAR:
                self.say(f'{p.name}: {a.name} As {a.type} ← 개체 {e.type}')
            elif a.byval:
                self.fits(a.type, e, f'{p.name}의 {a.name}')
            elif e.var is not None and not getattr(e, 'field', False) and e.type != a.type:
                self.say(f'{p.name}: ByRef {a.name} As {a.type} ← {e.type} (형이 같아야 한다)')
            elif e.type != a.type and e.type != VAR:
                self.say(f'{p.name}: ByRef {a.name} As {a.type} ← {e.type}')
            elif e.var is None and e.type == VAR and a.type != VAR:
                self.say(f'{p.name}: ByRef {a.name} As {a.type} ← Variant')

    # ── 식 ──
    def take(self, s):
        if self.i < len(self.t) and self.t[self.i] == ('op', s):
            self.i += 1
            return True
        return False

    def need(self, s):
        if not self.take(s):
            raise Bad(f"'{s}'가 와야 할 곳: {self.t[self.i][1] if self.i < len(self.t) else '줄 끝'}")

    def want(self, w):
        if self.word(self.i) != w:
            raise Bad(f'{w}이(가) 와야 할 곳: {self.t[self.i][1] if self.i < len(self.t) else "줄 끝"}')
        self.i += 1

    def done(self):
        if self.i < len(self.t):
            raise Bad('문장 뒤에 남은 것: ' + ' '.join(x[1] for x in self.t[self.i:]))

    LEVELS = [('imp',), ('eqv',), ('xor',), ('or',), ('and',), ('not',), ('=', '<>', '<', '>', '<=', '>=', 'like', 'is'), ('&',), ('+', '-'), ('mod',), ('\\',), ('*', '/'), ('neg',), ('^',)]

    def expr(self, level=0):
        if level == len(self.LEVELS):
            return self.primary(False)
        ops = self.LEVELS[level]
        if ops == ('not',):
            if self.word(self.i) == 'not':
                self.i += 1
                e = self.expr(level)
                if e.type not in (BOOL, VAR):
                    self.say(f'Not 뒤가 Boolean이 아니다 ({e.type})')
                return Ex(BOOL)
            return self.expr(level + 1)
        if ops == ('neg',):
            if self.take('-'):
                e = self.expr(level)
                if e.type not in NUM | {VAR}:
                    self.say(f'빼기표 뒤가 수가 아니다 ({e.type})')
                return Ex(e.type, top=e.top, lit=e.lit)
            return self.expr(level + 1)
        a = self.expr(level + 1)
        while self.i < len(self.t):
            kind, s = self.t[self.i]
            op = s.lower()
            if op not in ops or (kind == 'id') != op.isalpha():
                break
            self.i += 1
            b = self.expr(level + 1)
            a = self.binary(op, a, b)
        return a

    def binary(self, op, a, b):
        for e in (a, b):
            if e.type is None:
                self.say('돌려주는 것이 없는 프로시저를 식에 썼다')
                e.type = VAR
            if e.array:
                self.say(f'배열을 그대로 셈한다 ({op})')
        if op == 'is':
            if a.type not in CLASSES or b.type not in CLASSES | {NOTHING}:
                self.say(f'Is의 양쪽이 개체가 아니다 ({a.type}, {b.type})')
            return Ex(BOOL)
        for e in (a, b):
            if e.type in CLASSES or e.type == NOTHING:
                self.say(f'개체를 셈한다 ({op})')
        if op in ('and', 'or', 'xor'):
            pair = {a.type, b.type}
            if pair <= {INT, LNG, BYT}:                               # 비트끼리의 셈
                return Ex(LNG if LNG in pair else INT)
            if pair - {BOOL, VAR}:
                self.say(f'{op}의 양쪽이 맞지 않는다 ({a.type}, {b.type})')
            return Ex(VAR if pair == {VAR} else BOOL)
        if op in ('=', '<>', '<', '>', '<=', '>=', 'like'):
            pair = {a.type, b.type}
            if STR in pair and pair & (NUM | {BOOL}):
                self.say(f'글과 {(pair - {STR}).pop()}을(를) 견준다')
            if BOOL in pair and pair & NUM:
                self.say('Boolean과 수를 견준다')
            return Ex(BOOL)
        if op == '&':
            return Ex(STR)
        for e in (a, b):
            if e.type not in NUM | {VAR}:
                self.say(f"'{op}'의 한쪽이 수가 아니다 ({e.type})")
        if op in ('/', '^'):
            return Ex(DBL)
        if op in ('\\', 'mod'):
            if DBL in (a.type, b.type):
                self.note(f"'{op}'에 Double")
            return Ex(LNG if LNG in (a.type, b.type) or VAR in (a.type, b.type) or DBL in (a.type, b.type) else INT, top=a.top if op == '\\' else b.top)
        kinds = {a.type, b.type}
        if VAR in kinds:
            return Ex(VAR)
        if DBL in kinds:
            return Ex(DBL)
        if LNG in kinds:
            return Ex(LNG)
        x, y = a.top if a.top is not None else 32767, b.top if b.top is not None else 32767
        top = x * y if op == '*' else x + y                          # 둘 다 16비트: 32767을 넘으면 '넘침' 오류가 난다
        if top > 32767:
            self.say(f"16비트 정수끼리 '{op}' — {top}까지 갈 수 있다 (CLng을 붙인다)")
        return Ex(INT, top=top)

    def find(self, low):
        v = self.local.get(low) or self.m.vars.get(low) or self.c.globals.get(low)
        return v

    def proc(self, low):
        p = self.m.procs.get(low) or self.c.procs.get(low)
        return p

    def primary(self, target, stop=False):
        if self.i >= len(self.t):
            raise Bad('식이 끊겼다')
        kind, s = self.t[self.i]
        self.i += 1
        if kind == 'str':
            return Ex(STR, lit=True)
        if kind == 'num':
            if s[0] == '&':
                n = int(s[2:].rstrip('&'), 16)
                return Ex(LNG if s.endswith('&') or n > 0xFFFF else INT, top=n, lit=True)
            if s[-1] in '#!@' or '.' in s or 'e' in s.lower():
                return Ex(DBL, lit=True)
            n = int(s.rstrip('&%'))
            return Ex(LNG if n > 32767 or s.endswith('&') else INT, top=n, lit=True)
        if kind == 'op':
            if s == '(':
                e = self.expr()
                self.need(')')
                return Ex(e.type, top=e.top, lit=e.lit)
            raise Bad(f'식에 올 수 없는 것: {s}')
        low = s.lower()
        if low in ('true', 'false'):
            return Ex(BOOL, lit=True)
        if low == 'nothing':
            return Ex(NOTHING)
        if low == 'new':
            what = self.word(self.i)
            self.i += 1
            if what != 'collection':
                raise Bad(f'New 뒤에 올 수 없는 것: {what}')
            return Ex('Collection')
        if low == 'empty':
            return Ex(VAR)
        if low == 'me':
            return self.dots(Ex('Workbook'), stop)
        v = self.find(low)
        fn = low == self.p.name.lower() and self.p.kind == 'Function'
        if fn and not (self.i < len(self.t) and self.t[self.i] == ('op', '(') and not target):
            if target:
                self.p.given = True
            return self.dots(Ex(self.p.ret, var=Var(s, self.p.ret)), stop)
        if v is not None:
            v.used = True
            e = Ex(v.type, v.array, v)
            if v.const and v.value is not None and v.type == INT:
                e.top = abs(v.value)
            if self.i < len(self.t) and self.t[self.i] == ('op', '('):
                self.i += 1
                args = self.args(None, ')')
                self.need(')')
                for a in args:
                    if a is not None and v.type != 'Collection' and a.type not in NUM | {VAR}:
                        self.say(f'{s}의 번호가 수가 아니다 ({a.type})')
                    if a is not None and a.type == DBL:
                        self.note(f'{s}의 번호가 Double')
                if v.array:
                    e = Ex(v.type, False, v)
                elif v.type == VAR:
                    e = Ex(VAR, False, v)
                elif v.type == 'Collection':
                    e = Ex(VAR)
                else:
                    self.say(f'배열이 아닌 {s} 뒤의 괄호')
            return self.dots(e, stop)
        if low in GLOBAL:
            return self.dots(Ex(GLOBAL[low]), stop)
        if low in CONST:
            return Ex(CONST[low])
        p = self.proc(low)
        if p is not None:
            args = []
            if self.take('('):
                args = self.args(None, ')')
                self.need(')')
            self.match(p, args)
            if p.kind == 'Sub':
                self.say(f'Sub를 값으로 쓴다: {p.name}')
            if p.name.lower() in ('msg', 'rawtext', 'piece', 'pieceno'):
                self.key(args)
            return self.dots(Ex(p.ret), stop)
        if low in VBA or low + '$' in VBA:
            if low not in VBA:
                self.say(f'{s}$ 를 쓴다 ($가 없으면 Variant)')
                low += '$'
            least, most, ret = VBA[low]
            args = []
            if self.take('('):
                args = self.args(None, ')')
                self.need(')')
            if not least <= len(args) <= most:
                self.say(f'{s}의 인자 수: {len(args)}')
            if ret == 'same':
                ret = args[0].type if args else VAR
            if low in ('replace', 'mid$', 'left$', 'right$', 'len', 'trim$', 'ucase$', 'lcase$', 'ascw', 'val', 'split') and args and args[0] is not None and args[0].type in NUM | {BOOL}:
                self.say(f'{s}에 수를 준다')
            return self.dots(Ex(ret, top=BOUND.get(low)), stop)
        raise Bad(f'선언하지 않은 이름: {s}')

    def key(self, args):
        """Msg("…")의 글이 texts.json에 있는지, {0} {1}의 수가 맞는지"""
        k = self.t
        for j in range(len(k) - 2):
            if k[j][1].lower() in ('msg', 'rawtext', 'piece', 'pieceno') and k[j + 1] == ('op', '(') and k[j + 2][0] == 'str' and k[j + 3][1] in (',', ')'):
                name = k[j + 2][1][1:-1]
                if name in self.c.used_keys:
                    continue
                self.c.used_keys.add(name)
                if self.c.keys and name not in self.c.keys:
                    self.say(f'texts.json에 없는 글: {name}')

    def dots(self, e, stop):
        while self.i < len(self.t) and self.t[self.i] == ('op', '.'):
            self.i += 1
            if self.i >= len(self.t) or self.t[self.i][0] != 'id':
                raise Bad('점 뒤에 이름이 없다')
            name = self.t[self.i][1]
            self.i += 1
            if e.array:
                self.say(f'배열에 .{name} — 번호가 빠졌다')
            udt = self.c.types.get((e.type or '').lower())
            if udt:
                f = udt[1].get(name.lower())
                if not f:
                    raise Bad(f'{udt[0]}에 없는 칸: {name}')
                e = Ex(f[1], var=Var(name, f[1]))
                continue
            if e.type == OBJ and e.var is not None and self.m.name == 'ThisWorkbook':
                e.type = 'Worksheet'                                  # Sh As Object
            if e.type not in MEMBERS:
                raise Bad(f'{e.type}에는 점을 쓸 수 없다: .{name}')
            mem = MEMBERS[e.type].get(name.lower())
            if not mem:
                raise Bad(f'{e.type}에 없는 것: .{name}')
            if mem[0] != name:
                self.say(f'대소문자가 다르다: .{name} → .{mem[0]}')
            _, kind, least, most, typ = mem
            args, given = [], False
            if self.i < len(self.t) and self.t[self.i] == ('op', '(') and not (stop and self.i + 1 < len(self.t) and kind == M and self.closing(self.i) == len(self.t) - 1):
                self.i += 1
                args = self.args(mem[0], ')')
                self.need(')')
                given = True
            last = self.i >= len(self.t) or self.t[self.i] != ('op', '.')
            if not (stop and last and not given) and not least <= len(args) <= most:
                if typ == VAR and most == 0 and args:                 # Value2(1, 1)처럼 돌려받은 배열에 붙은 번호
                    self.say(f'.{name}에 바로 번호를 붙인다')
                else:
                    self.say(f'.{name}의 인자 수: {len(args)}')
            e = Ex(typ, member=mem)
        return e


def sources(extra=()):
    sys.path.insert(0, str(ROOT))
    import build
    return {n: s for n, k, s in build.modules(extra) if k in ('module', 'workbook')}, build.load_texts()


def twice(what, names):
    seen = {}
    for n in names:
        if n.lower() in seen:
            yield f'{what} 이름이 둘이다: {seen[n.lower()]} · {n}'
        seen[n.lower()] = n


if __name__ == '__main__':
    src, texts = sources()
    c = Checker(src, {**texts, 'font': '', 'fit.cols': '', 'fit.rows': '', 'cell.keys': '', 'cell.at': ''})
    from make import design
    c.out += twice('글', [k for k, _ in json.loads((ROOT / 'texts.json').read_text('utf-8'), object_pairs_hook=list)])
    c.out += twice('도형', [i['name'] for i in design.calendar().items])
    for x in c.out:
        print(x)
    if '-v' in sys.argv:
        print('--- 참고')
        for x in c.notes:
            print(x)
        print('--- 쓰지 않는 글:', ', '.join(k for k in texts if k not in c.used_keys))
    print(f'매크로 {sum(s.count(chr(10)) for s in src.values())}줄 · 프로시저 {sum(len(m.procs) for m in c.mods.values())}개 — ' + (f'걸린 것 {len(c.out)}개' if c.out else '걸린 것 없음'))
    sys.exit(bool(c.out))
