#!/usr/bin/env python3
"""업무캘린더.xlsm 만들기 — python3 excel/build.py

  vba/*.bas · ThisWorkbook.cls   매크로 소스 (ASCII만)
  texts.json                     화면에 나오는 한글과, 한 줄 글을 읽는 규칙
  make/design.py                 달력 화면의 도형
설치할 것은 없다 (파이썬 기본 라이브러리만 쓴다).
"""
import datetime
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from make import book, design, ovba                                  # noqa: E402
from make.shapes import Sheet, icon                                  # noqa: E402

OUT = HERE / '업무캘린더.xlsm'
COLORS = [('파랑', '0071E3'), ('청록', '1FA98F'), ('주황', 'F08A00'), ('보라', '6B3FA8'), ('장미', 'D4183F'), ('회색', '7A7A80'), ('하늘', '48B0E8'), ('연두', '7CA010'), ('갈색', '8E5C30'), ('분홍', 'E26EA4')]
CATS = [('회의', '파랑', 'meet'), ('업무', '청록', 'work'), ('출장', '주황', 'trip'), ('교육', '보라', 'edu'), ('휴가', '장미', 'off'), ('기타', '회색', 'etc')]
HEADS = ['구분', '제목', '분류', '종일', '시작일', '시작시각', '종료일', '종료시각', '반복', '반복요일', '반복끝', '빠진날', '장소', '메모', '완료', 'ID', '수정']
DATE, TIME, STAMP = 'yyyy\\-mm\\-dd', 'hh:mm', 'yyyy\\-mm\\-dd\\ hh:mm:ss'
LINE = {'bottom': 'E6E6EA'}


def serial(y, m, d):
    return (datetime.date(y, m, d) - datetime.date(1899, 12, 30)).days


def holidays():
    """웹앱의 공휴일 표를 그대로 가져온다 — 한 곳만 고치면 되게"""
    src = (HERE.parent / 'js' / 'date.js').read_text('utf-8')
    names = dict(re.findall(r"(\w): '([^']+)'", re.search(r'NAMES = \{(.*?)\};', src, re.S).group(1)))
    out = []
    for year, row in re.findall(r"^\s+(\d{4}): '([^']+)'", src, re.M):
        out += [(serial(int(year), int(t[:2]), int(t[2:4])), names[t[4]]) for t in row.split()]
    return sorted(out)


def calendar(st):
    p = book.Page('캘린더')
    for i, px in enumerate(design.COLS, 1):
        p.cols.append((i, i, book.width(px), None, False))
    p.cols.append((len(design.COLS) + 1, 16384, book.width(64), None, False))
    y = 0
    for r, px in enumerate(design.ROWS, 1):
        ground = design.ground_at(y + px / 2)
        p.row(r, px * .75, st.get(fill=ground))
        for c in range(1, len(design.COLS) + 1):
            panel = 6 <= c <= 10 and 2 <= r <= len(design.ROWS) - 1
            p.put(r, c, None, st.get(fill='FFFFFF' if panel else ground))
        y += px
    white, grey = dict(fill='FFFFFF', size=11, locked=False, fmt='@'), dict(fill=design.FIELD, size=11, fmt='@')
    p.put(2, 2, None, st.get(indent=4, **white))
    p.put(2, 4, None, st.get(indent=4, **white))

    def field(name, ref, merge=False, **k):
        r, c1, c2 = int(re.search(r'\d+', ref).group()), 7, 9 if merge else None
        c1 = {'G': 7, 'I': 9}[ref[0]]
        for c in range(c1, (c2 or c1) + 1):
            p.put(r, c, None, st.get(**{**grey, **k}))
        if merge:
            p.merges.append(f'{ref}:I{r}')
        names[name] = f"캘린더!${ref[0]}${r}" + (f":$I${r}" if merge else '')
    names = {'in_quick': '캘린더!$B$2', 'in_find': '캘린더!$D$2'}
    field('in_title', 'G4', True, bold=True, size=12, indent=1)
    field('in_d1', 'G11', fmt='[$-412]yyyy\\-mm\\-dd\\ \\(aaa\\)', h='left', indent=1)
    field('in_t1', 'I11', fmt=TIME, h='left', indent=1)
    field('in_d2', 'G13', fmt='[$-412]yyyy\\-mm\\-dd\\ \\(aaa\\)', h='left', indent=1)
    field('in_t2', 'I13', fmt=TIME, h='left', indent=1)
    field('in_until', 'I19', fmt='yyyy\\-mm\\-dd', h='left', indent=1)
    field('in_place', 'G21', True, indent=1)
    field('in_memo', 'G23', True, indent=1, v='top', wrap=True, size=10)
    n = len(design.ROWS)
    names['_xlnm.Print_Area!0'] = f'캘린더!$A$1:$E${n}'
    p.view = 'showGridLines="0" showRowColHeaders="0" showZeros="0" tabSelected="1" zoomScale="90" zoomScaleNormal="90"'
    p.format = ' customHeight="1"'
    p.protect = '<sheetProtection sheet="1" objects="1" scenarios="1" selectLockedCells="1"/>'
    p.tail = '<printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="1"/>'
    p.drawing = design.calendar()
    return p, names


def head_shapes(cols, rows, x, buttons):
    """일정 표 · 설정 시트의 단추들"""
    s = Sheet(cols, rows)
    for name, kind, text, w, main in buttons:
        fill = design.ACCENT if main else design.DROP
        ink = design.WHITE if main else design.INK
        s.add(name + 'p', x, 76, w, 36, r=18, fill=fill, line=('E3E5EB', .75) if not main else None, shadow=design.LIFT, prints=False)
        if s._at(cols, x + 13)[0] != s._at(cols, x + 31)[0]:
            raise ValueError('그림이 열 경계에 걸리면 화면 배율에 따라 늘어난다: ' + name)
        s.add(name + 'i', x + 13, 85, 18, 18, geom=icon(design.ICONS[kind]), line=(ink, 1.6, 'round'), prints=False)
        s.add(name, x, 76, w, 36, fill=None, text=[(text, 10, 1, ink)], inset=(38, 0, 0, 0), macro='Tap', prints=False)
        x += w + 10
    return s


design.ICONS.update(out='<path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', into='<path d="M12 4v11M8 11l4 4 4-4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>')


def data(st):
    p = book.Page('데이터')
    widths = [74, 260, 84, 56, 104, 84, 104, 84, 90, 84, 104, 130, 170, 280, 130, 110, 160]
    kinds = {**{c: dict(indent=1) for c in (1, 2, 3, 9, 10, 12, 13, 15)}, 4: dict(h='center'), 5: dict(fmt=DATE, h='center'), 6: dict(fmt=TIME, h='center'), 7: dict(fmt=DATE, h='center'), 8: dict(fmt=TIME, h='center'), 11: dict(fmt=DATE, h='center'), 14: dict(indent=1), 17: dict(fmt=STAMP, color='7C7C80', h='center'), 16: dict(fmt='@', color='7C7C80', indent=1)}
    for i, px in enumerate(widths, 1):
        s = st.get(**{**dict(size=10, fmt='@', border=LINE, locked=False), **kinds.get(i, {})})
        p.cols.append((i, i, book.width(px), s, False))
    p.row(1, 34)
    p.row(2, 18)
    p.row(3, 43.5)
    p.row(4, 24)
    plain = st.get()
    for r in (1, 2, 3):
        p.row(r, p.rows[r][0], plain)
        for c in range(1, len(widths) + 1):
            p.put(r, c, None, plain)
    p.put(1, 1, '일정 데이터', st.get(size=18, bold=True, indent=1))
    p.put(2, 1, '한 줄이 일정 하나입니다. 여기서 직접 고치거나 붙여넣어도 달력에 그대로 나옵니다. 구분 · 제목 · 시작일만 있으면 됩니다.', st.get(size=9.5, color='6E6E73', indent=1))
    for c, t in enumerate(HEADS, 1):
        p.put(4, c, t, st.get(size=10, bold=True, color='3A3A3C', fill='EEF0F4', border={'bottom': 'D5D8E0'}, **(dict(h='center') if c in (4, 5, 6, 7, 8, 11, 17) else dict(indent=1))))
    p.check('A5:A5000', ['일정', '할 일'])
    p.check('C5:C5000', formula='설정!$E$6:$E$17')
    p.check('D5:D5000', ['Y'])
    p.check('I5:I5000', ['매일', '평일', '매주', '격주', '매월', '매월요일', '매년'])
    p.view = 'showGridLines="0"'
    p.panes = '<pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="B5" sqref="B5"/>'
    p.filter = f'<autoFilter ref="A4:{book.col(len(HEADS))}2000"/>'
    p.tail = '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>'
    p.drawing = head_shapes(widths, [45, 24, 58, 32, 22], 12, [('dback', 'month', '달력으로', 112, True), ('dout', 'out', '파일로 내보내기', 150, False), ('dinto', 'into', '파일에서 가져오기', 160, False)])
    names = {'_xlnm._FilterDatabase!1': f'데이터!$A$4:${book.col(len(HEADS))}$2000', '_xlnm.Print_Titles!1': '데이터!$4:$4'}
    return p, names


def settings(st):
    p = book.Page('설정')
    cols = [24, 160, 130, 40, 150, 110, 60, 40, 130, 190, 40]
    for i, px in enumerate(cols, 1):
        p.cols.append((i, i, book.width(px), st.get(), False))
    p.row(1, 34)
    p.row(2, 18)
    p.row(3, 43.5)
    p.row(4, 24)
    p.put(1, 2, '설정', st.get(size=18, bold=True))
    p.put(2, 2, '회색 칸을 고치면 달력에 바로 반영됩니다.', st.get(size=9.5, color='6E6E73'))
    head = st.get(size=11, bold=True, border={'bottom': 'D5D8E0'})
    left, centre = st.get(size=9, color='7C7C80', indent=1), st.get(size=9, color='7C7C80', h='center')
    name, mid = st.get(size=10.5, border=LINE), dict(size=10.5, fill=design.FIELD, border={'bottom': 'FFFFFF', 'top': 'FFFFFF'}, locked=False)
    for c, t in ((2, '화면'), (3, None), (5, '분류'), (6, None), (7, None), (9, '공휴일 · 회사 휴일'), (10, None)):
        p.put(4, c, t, head)
    rows = [('포인트 색', '파랑', ['파랑', '초록']), ('한 주의 시작', '일요일', ['일요일', '월요일']), ('몇 주차인지 보기', '켬', ['켬', '끔']), ('출근 시각', 9 / 24, None), ('퇴근 시각', 18 / 24, None), ('적을 때마다 파일 저장', '켬', ['켬', '끔']), ('하루에 한 번 백업', '켬', ['켬', '끔'])]
    for i, (t, v, items) in enumerate(rows):
        r = 6 + i
        p.put(r, 2, t, name)
        p.put(r, 3, v, st.get(h='center', fmt=TIME if items is None else '@', **mid))
        if items:
            p.check(f'C{r}', items)
    p.put(13, 2, '아직 남긴 백업이 없습니다', st.get(size=9, color='6E6E73'))          # modBackup이 고쳐 적는다
    for c, t, s in ((5, '이름 (최대 12개)', left), (6, '색', centre), (9, '날짜', centre), (10, '이름', left)):
        p.put(5, c, t, s)
    hidden = st.get(size=8, color='FFFFFF')
    for i in range(12):
        n, c, key = CATS[i] if i < len(CATS) else (None, None, None)
        r = 6 + i
        p.put(r, 5, n, st.get(indent=1, fmt='@', **mid))
        p.put(r, 6, c, st.get(h='center', fmt='@', **mid))
        p.put(r, 7, '●', st.get(size=12, color='FFFFFF', h='center'))
        p.put(r, 8, key, hidden)
    p.check('F6:F17', [c for c, _ in COLORS])
    rules = ''.join(f'<cfRule type="expression" dxfId="{st.dxf(v)}" priority="{i + 1}"><formula>$F6="{n}"</formula></cfRule>' for i, (n, v) in enumerate(COLORS))
    p.rules.append(f'<conditionalFormatting sqref="G6:G17">{rules}</conditionalFormatting>')
    days = holidays()
    for i in range(len(days) + 60):
        r = 6 + i
        d, n = days[i] if i < len(days) else (None, None)
        p.put(r, 9, d, st.get(h='center', fmt='[$-412]yyyy\\-mm\\-dd\\ \\(aaa\\)', **mid))
        p.put(r, 10, n, st.get(indent=1, fmt='@', **mid))
    notes = ['2027년까지는 발표된 월력요항과 같고, 2028년부터는', '지금 법으로 셈한 예상입니다. 임시공휴일이나 회사 휴일은', '표의 아래 빈 줄에 적어 넣으면 됩니다.', '',
             '백업 — 그날 처음 열 때, 이 파일 옆의 ‘(파일 이름) 백업’', '폴더에 사본을 남깁니다. 열 개가 넘으면 오래된 것부터', '지웁니다. 되살리려면 사본을 그 폴더 밖으로 옮겨서 여세요.', '',
             '자판 — PageUp · PageDown 앞뒤로, Insert 새 일정,', 'Ctrl+Enter 저장, Esc 창 닫기, Ctrl+Z 되돌리기']
    for i, t in enumerate(notes):
        p.put(20 + i, 2, t, st.get(size=9, color='6E6E73'))
    p.view = 'showGridLines="0" showRowColHeaders="0"'
    p.panes = '<pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="C6" sqref="C6"/>'
    p.tail = '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="portrait" fitToHeight="0"/>'
    p.drawing = head_shapes(cols, [45, 24, 58, 32, 22], 24, [('sback', 'month', '달력으로', 112, True), ('sout', 'out', '파일로 내보내기', 150, False), ('sinto', 'into', '파일에서 가져오기', 160, False)])
    return p


def many(st, texts):
    """여러 건 한꺼번에 — 회색 칸에 붙여 넣은 글을 modMany가 읽어 오른쪽에 적는다 (모양도 붙여 넣을 때마다 modMany가 다시 입힌다)"""
    p = book.Page('여러 건')
    widths = [370, 72, 262, 230, 74, 140, 180, 40, 40]
    line = dict(size=10, fmt='@', border=LINE, locked=False, indent=1)
    for i, px in enumerate(widths, 1):
        p.cols.append((i, i, book.width(px), st.get(**{**line, **{1: dict(fill=design.FIELD), 2: dict(fill=design.FIELD, h='center', indent=0)}.get(i, {})}), i > 7))
    p.row(1, 34)
    p.row(2, 18)
    p.row(3, 43.5)
    p.row(4, 24)
    plain = st.get()
    for r in (1, 2, 3):
        p.row(r, p.rows[r][0], plain)
        for c in range(1, len(widths) + 1):
            p.put(r, c, None, plain)
    p.put(1, 1, texts['many.title'], st.get(size=18, bold=True, indent=1))
    p.put(2, 1, texts['many.note'], st.get(size=9.5, color='6E6E73', indent=1))
    p.put(2, 6, texts['many.free'], st.get(size=9.5, color='6E6E73', h='right'))
    p.put(2, 7, None, st.get(size=10, fill=design.FIELD, fmt='[$-412]yyyy\\-mm\\-dd\\ \\(aaa\\)', h='center', locked=False))
    for c, t in enumerate(texts['many.heads'].split('|'), 1):
        p.put(4, c, t, st.get(size=10, bold=True, color='3A3A3C', fill='EEF0F4', border={'bottom': 'D5D8E0'}, **(dict(h='center') if c == 2 else dict(indent=1))))
    for i, t in enumerate(texts['many.help'].split('|')):
        p.put(5 + i, 3, t, st.get(**{**line, 'color': '6E6E73'}))
    p.check('B5:B3004', texts['many.kinds'].split('|'))
    p.view = 'showGridLines="0" showRowColHeaders="0"'
    p.panes = '<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A5" sqref="A5"/>'
    p.tail = '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>'
    p.drawing = head_shapes(widths, [45, 24, 58, 32, 22], 12, [('msave', 'check', texts['many.save0'], 124, True), ('mback', 'month', '달력으로', 112, False), ('mtodo', 'list', texts['many.todo'], 130, False), ('mclear', 'x', texts['many.clear'], 98, False)])
    return p


def hidden(st, texts, shapes):
    a = book.Page('_MSG', 'veryHidden')
    for r, (k, v) in enumerate(texts.items(), 1):
        a.put(r, 1, k)
        a.put(r, 2, v)
    b = book.Page('_APP', 'veryHidden')
    for r, i in enumerate(shapes, 1):
        for c, v in enumerate((i['name'], i['group'], i['pin'], round(i['x'], 3), round(i['y'], 3), round(i['w'], 3), round(i['h'], 3), i['role']), 1):
            if v != '':
                b.put(r, c, v)
    return a, b


def load_texts():
    """글 — 정규식 속의 {W} {TO} … 는 그 이름의 것으로 바꿔 넣는다"""
    raw = {k: v for k, v in json.loads((HERE / 'texts.json').read_text('utf-8')).items() if not k.startswith('//')}
    parts = {k: raw.pop(k) for k in list(raw) if k.startswith('{')}
    for k in raw:
        for _ in range(3 if k.startswith('rx.') else 0):
            for name, v in parts.items():
                raw[k] = raw[k].replace(name, v)
    return raw


def modules(extra=()):
    mods = [('ThisWorkbook', 'workbook', (HERE / 'vba' / 'ThisWorkbook.cls').read_text('ascii'))] + [(f'Sheet{i}', 'sheet', '') for i in range(1, 7)]
    for f in sorted((HERE / 'vba').glob('*.bas')):
        mods.append((f.stem, 'module', f.read_text('ascii')))
    return mods + list(extra)


def build(out=OUT, extra=(), swap=None):
    """extra = 시험할 때만 더하는 모듈 · swap = 시험할 때 바꿔 끼우는 모듈 {이름: 소스}"""
    st = book.Styles()
    cal, names = calendar(st)
    texts = {**load_texts(), 'font': book.FONT, 'fit.cols': '|'.join(map(str, design.COLS)), 'fit.rows': '|'.join(map(str, design.ROWS)),
             'cell.keys': '|'.join(k[3:] for k in names if k.startswith('in_')), 'cell.at': '|'.join(v.split('!')[1].replace('$', '') for k, v in names.items() if k.startswith('in_'))}
    dat, more = data(st)
    names.update(more)
    pages = [cal, dat, settings(st), many(st, texts), *hidden(st, texts, cal.drawing.items)]      # 이 차례가 매크로의 SH_… 번호다 (modStore)
    mods = [(n, k, (swap or {}).get(n, s)) for n, k, s in modules(extra)]
    book.write(out, pages, st, names, ovba.project(mods), '업무 캘린더')
    return len(cal.drawing.items)


if __name__ == '__main__':
    n = build()
    print(f'{OUT.name} — {OUT.stat().st_size // 1024} KB · 도형 {n}개')
