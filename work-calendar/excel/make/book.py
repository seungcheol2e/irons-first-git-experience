"""통합 문서(xlsm)의 나머지 — 셀 · 서식 · 시트 · 묶기."""
import zipfile
from xml.sax.saxutils import escape, quoteattr

FONT = '맑은 고딕'
NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'


def col(n):
    """1 → A"""
    s = ''
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def width(px):
    """px → 열 너비. 파일에는 양옆 여백 5px까지 넣은 px ÷ 7 (기본 글꼴 Calibri 11의 숫자 폭)을 1/256 자리까지 적는다 — ECMA-376 18.3.1.13"""
    return int(px * 256 / 7) / 256


class Styles:
    """같은 서식은 한 번만 적는다"""

    def __init__(self):
        self.fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>']      # 열 너비의 기준 — 바꾸면 모든 자리가 달라진다
        self.fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
        self.borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>']
        self.formats, self.xfs, self.dxfs = {}, ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], []

    @staticmethod
    def _of(items, xml):
        if xml not in items:
            items.append(xml)
        return items.index(xml)

    def get(self, size=10, bold=False, color='1D1D1F', fill=None, border=None, fmt=None, h=None, v='center', indent=0, wrap=False, locked=True):
        f = self._of(self.fonts, f'<font>{"<b/>" if bold else ""}<sz val="{size}"/><color rgb="FF{color}"/><name val="{FONT}"/><family val="3"/><charset val="129"/></font>')
        b = self._of(self.fills, f'<fill><patternFill patternType="solid"><fgColor rgb="FF{fill}"/><bgColor indexed="64"/></patternFill></fill>') if fill else 0
        e = 0
        if border:                                                    # {'bottom': 'E6E6EA', …}
            e = self._of(self.borders, '<border>' + ''.join(f'<{s} style="thin"><color rgb="FF{border[s]}"/></{s}>' if s in border else f'<{s}/>' for s in ('left', 'right', 'top', 'bottom')) + '<diagonal/></border>')
        n = 0
        if fmt:
            n = {'@': 49}.get(fmt) or self.formats.setdefault(fmt, 164 + len(self.formats))
        h = h or ('left' if indent else None)                         # 들여쓰기는 왼쪽 맞춤일 때만 먹는다
        a = ''.join((f' horizontal="{h}"' if h else '', f' vertical="{v}"', f' indent="{indent}"' if indent else '', ' wrapText="1"' if wrap else ''))
        return self._of(self.xfs, f'<xf numFmtId="{n}" fontId="{f}" fillId="{b}" borderId="{e}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1">'
                                  f'<alignment{a}/>{"" if locked else "<protection locked=" + chr(34) + "0" + chr(34) + "/>"}</xf>')

    def dxf(self, color):
        return self._of(self.dxfs, f'<dxf><font><color rgb="FF{color}"/></font></dxf>')

    def xml(self):
        def many(tag, items):
            return f'<{tag} count="{len(items)}">{"".join(items)}</{tag}>'
        fm = many('numFmts', [f'<numFmt numFmtId="{i}" formatCode={quoteattr(f)}/>' for f, i in self.formats.items()]) if self.formats else ''
        return (f'{HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">{fm}{many("fonts", self.fonts)}{many("fills", self.fills)}{many("borders", self.borders)}'
                f'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>{many("cellXfs", self.xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
                f'{many("dxfs", self.dxfs)}<tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"/></styleSheet>')


class Page:
    """시트 하나"""

    def __init__(self, name, state=''):
        self.name, self.state = name, state
        self.cols, self.rows, self.cells, self.merges, self.checks, self.rules = [], {}, {}, [], [], []
        self.view = self.tail = self.format = self.panes = self.filter = self.protect = ''
        self.drawing = None

    def put(self, r, c, value=None, style=0):
        self.cells.setdefault(r, {})[c] = (value, style)

    def row(self, r, height=None, style=None):
        self.rows[r] = (height, style)

    def check(self, ref, items=None, formula=None):
        """고르는 목록 (다른 것을 적어도 막지는 않는다)"""
        f = formula or '"' + ','.join(items) + '"'
        self.checks.append(f'<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="{ref}"><formula1>{escape(f)}</formula1></dataValidation>')

    def xml(self, code):
        out = [f'{HEAD}<worksheet {NS}><sheetPr codeName="{code}">{"<pageSetUpPr fitToPage=" + chr(34) + "1" + chr(34) + "/>" if self.tail else ""}</sheetPr>']
        last = max([1] + list(self.cells)), max([1] + [c for r in self.cells.values() for c in r])
        out.append(f'<dimension ref="A1:{col(last[1])}{last[0]}"/><sheetViews><sheetView {self.view} workbookViewId="0">{self.panes}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16.5"{self.format}/>')
        if self.cols:
            out.append('<cols>' + ''.join(f'<col min="{a}" max="{b}" width="{w:.7f}"{f" style={chr(34)}{s}{chr(34)}" if s else ""}{" hidden=" + chr(34) + "1" + chr(34) if hid else ""} customWidth="1"/>' for a, b, w, s, hid in self.cols) + '</cols>')
        out.append('<sheetData>')
        for r in sorted(set(self.rows) | set(self.cells)):
            h, s = self.rows.get(r, (None, None))
            attr = (f' s="{s}" customFormat="1"' if s is not None else '') + (f' ht="{h}" customHeight="1"' if h is not None else '')
            out.append(f'<row r="{r}"{attr}>')
            for c, (v, st) in sorted(self.cells.get(r, {}).items()):
                ref, sx = f'{col(c)}{r}', f' s="{st}"' if st else ''
                if v is None:
                    out.append(f'<c r="{ref}"{sx}/>')
                elif isinstance(v, (int, float)):
                    out.append(f'<c r="{ref}"{sx}><v>{v}</v></c>')
                else:
                    out.append(f'<c r="{ref}"{sx} t="inlineStr"><is><t xml:space="preserve">{escape(v)}</t></is></c>')
            out.append('</row>')
        out.append('</sheetData>')
        out.append(self.protect)
        out.append(self.filter)
        if self.merges:
            out.append(f'<mergeCells count="{len(self.merges)}">' + ''.join(f'<mergeCell ref="{m}"/>' for m in self.merges) + '</mergeCells>')
        out += self.rules
        if self.checks:
            out.append(f'<dataValidations count="{len(self.checks)}">' + ''.join(self.checks) + '</dataValidations>')
        out.append(self.tail)
        if self.drawing:
            out.append('<drawing r:id="rId1"/>')
        out.append('</worksheet>')
        return ''.join(out)


def theme():
    """기본 테마 — 색과 글꼴 이름만 채운 가장 작은 것"""
    c = [('dk1', '000000'), ('lt1', 'FFFFFF'), ('dk2', '1F497D'), ('lt2', 'EEECE1'), ('accent1', '0071E3'), ('accent2', '1FA98F'), ('accent3', 'F08A00'), ('accent4', '6B3FA8'), ('accent5', 'D4183F'), ('accent6', '7A7A80'), ('hlink', '0066CC'), ('folHlink', '6B3FA8')]
    colors = ''.join(f'<a:{k}><a:srgbClr val="{v}"/></a:{k}>' for k, v in c)
    font = f'<a:latin typeface="{FONT}"/><a:ea typeface="{FONT}"/><a:cs typeface=""/>'
    fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    line = f'<a:ln w="9525" cap="flat" cmpd="sng" algn="ctr">{fill}<a:prstDash val="solid"/></a:ln>'
    return (f'{HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Work Calendar"><a:themeElements><a:clrScheme name="Work Calendar">{colors}</a:clrScheme>'
            f'<a:fontScheme name="Work Calendar"><a:majorFont>{font}</a:majorFont><a:minorFont>{font}</a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>{fill * 3}</a:fillStyleLst><a:lnStyleLst>{line * 3}</a:lnStyleLst>'
            f'<a:effectStyleLst>{"<a:effectStyle><a:effectLst/></a:effectStyle>" * 3}</a:effectStyleLst><a:bgFillStyleLst>{fill * 3}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>')


def write(path, pages, styles, names, vba, title):
    """pages = [Page] (첫 장이 처음 보인다) · names = {이름: 자리} · vba = vbaProject.bin의 바이트"""
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    ct = 'application/vnd.openxmlformats-officedocument.'
    files, types, links = {}, [], []
    drawn = 0
    for i, p in enumerate(pages, 1):
        files[f'xl/worksheets/sheet{i}.xml'] = p.xml(f'Sheet{i}')
        types.append((f'/xl/worksheets/sheet{i}.xml', ct + 'spreadsheetml.worksheet+xml'))
        links.append((f'rId{i}', rel + '/worksheet', f'worksheets/sheet{i}.xml'))
        if p.drawing:
            drawn += 1
            files[f'xl/drawings/drawing{drawn}.xml'] = p.drawing.xml()
            files[f'xl/worksheets/_rels/sheet{i}.xml.rels'] = _rels([('rId1', rel + '/drawing', f'../drawings/drawing{drawn}.xml')])
            types.append((f'/xl/drawings/drawing{drawn}.xml', ct + 'drawing+xml'))
    n = len(pages)
    links += [(f'rId{n + 1}', rel + '/theme', 'theme/theme1.xml'), (f'rId{n + 2}', rel + '/styles', 'styles.xml'), (f'rId{n + 3}', 'http://schemas.microsoft.com/office/2006/relationships/vbaProject', 'vbaProject.bin')]
    sheets = ''.join(f'<sheet name={quoteattr(p.name)} sheetId="{i}"{f" state={chr(34)}{p.state}{chr(34)}" if p.state else ""} r:id="rId{i}"/>' for i, p in enumerate(pages, 1))
    defined = ''.join(f'<definedName name="{k.split("!")[0]}"{f" localSheetId={chr(34)}{k.split("!")[1]}{chr(34)}" if "!" in k else ""}{" hidden=" + chr(34) + "1" + chr(34) if "Filter" in k else ""}>{escape(v)}</definedName>' for k, v in sorted(names.items()))
    files['xl/workbook.xml'] = (f'{HEAD}<workbook {NS}><fileVersion appName="xl" lastEdited="7" lowestEdited="7" rupBuild="22228"/><workbookPr codeName="ThisWorkbook" defaultThemeVersion="124226"/>'
                                f'<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000" tabRatio="700"/></bookViews><sheets>{sheets}</sheets><definedNames>{defined}</definedNames><calcPr calcId="191029"/></workbook>')
    files['xl/_rels/workbook.xml.rels'] = _rels(links)
    files['xl/styles.xml'], files['xl/theme/theme1.xml'], files['xl/vbaProject.bin'] = styles.xml(), theme(), vba
    files['docProps/app.xml'] = f'{HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application><AppVersion>16.0300</AppVersion></Properties>'
    files['docProps/core.xml'] = (f'{HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
                                  f'<dc:title>{escape(title)}</dc:title></cp:coreProperties>')
    files['_rels/.rels'] = _rels([('rId1', rel + '/officeDocument', 'xl/workbook.xml'), ('rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'), ('rId3', rel + '/extended-properties', 'docProps/app.xml')])
    types += [('/xl/workbook.xml', 'application/vnd.ms-excel.sheet.macroEnabled.main+xml'), ('/xl/styles.xml', ct + 'spreadsheetml.styles+xml'), ('/xl/theme/theme1.xml', ct + 'theme+xml'),
              ('/docProps/app.xml', ct + 'extended-properties+xml'), ('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')]
    files['[Content_Types].xml'] = (f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>'
                                    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
                                    + ''.join(f'<Override PartName="{a}" ContentType="{b}"/>' for a, b in types) + '</Types>')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:                  # 같은 소스면 언제나 같은 파일이 나오게 시각을 고정한다
        for name in ['[Content_Types].xml', '_rels/.rels'] + sorted(k for k in files if k not in ('[Content_Types].xml', '_rels/.rels')):
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type, info.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            body = files[name]
            z.writestr(info, body if isinstance(body, bytes) else body.encode('utf-8'))


def _rels(links):
    return HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="{a}" Type="{b}" Target="{c}"/>' for a, b, c in links) + '</Relationships>'
