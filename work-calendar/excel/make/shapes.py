"""도형 하나하나를 DrawingML(xl/drawings/drawing1.xml)로 적는다.

자리는 웹앱과 같은 px로 받는다 (1px = 0.75pt = 9525 EMU). 시트에는 '셀과 함께 움직이지 않는' 도형으로 놓는다.
"""
import math
import re
from xml.sax.saxutils import escape, quoteattr

EMU = 9525
FONT = '맑은 고딕'


def emu(px):
    return int(round(px * EMU))


# ── 색과 칠 ──
def colour(c):
    """'0071E3' 또는 ('0071E3', 0.5) — 뒤는 불투명도"""
    if isinstance(c, tuple):
        return f'<a:srgbClr val="{c[0]}"><a:alpha val="{int(round(c[1] * 100000))}"/></a:srgbClr>'
    return f'<a:srgbClr val="{c}"/>'


def fill_xml(f):
    """None = 없음 · 색 = 한 가지 · {'stops': [(0~100, 색), …], 'angle': 도} = 그라데이션"""
    if f is None:
        return '<a:noFill/>'
    if isinstance(f, dict):
        stops = ''.join(f'<a:gs pos="{int(p * 1000)}">{colour(c)}</a:gs>' for p, c in f['stops'])
        return f'<a:gradFill rotWithShape="1"><a:gsLst>{stops}</a:gsLst><a:lin ang="{int(f.get("angle", 90) * 60000)}" scaled="0"/></a:gradFill>'
    return f'<a:solidFill>{colour(f)}</a:solidFill>'


def line_xml(ln):
    """None = 없음 · (색, px[, 'round'])"""
    if ln is None:
        return '<a:ln><a:noFill/></a:ln>'
    cap = ' cap="rnd"' if len(ln) > 2 else ''
    return f'<a:ln w="{emu(ln[1])}"{cap}><a:solidFill>{colour(ln[0])}</a:solidFill>{"<a:round/>" if len(ln) > 2 else ""}</a:ln>'


def shadow_xml(s):
    """(흐림 px, 내려가는 px, 색, 불투명도)"""
    if not s:
        return ''
    blur, down, c, alpha = s
    return f'<a:effectLst><a:outerShdw blurRad="{emu(blur)}" dist="{emu(down)}" dir="5400000" algn="t" rotWithShape="0">{colour((c, alpha))}</a:outerShdw></a:effectLst>'


# ── 모양 ──
def preset(name, **av):
    gd = ''.join(f'<a:gd name="{k}" fmla="val {int(v)}"/>' for k, v in av.items())
    return f'<a:prstGeom prst="{name}"><a:avLst>{gd}</a:avLst></a:prstGeom>'


def rounded(w, h, r):
    side = min(w, h)
    return preset('roundRect', adj=min(50000, r / side * 100000) if side else 0)


def corner(r):
    """네모의 모서리를 둥글게 가려 주는 조각 — 왼쪽 위 (바탕색으로 칠한다)"""
    k = 1 - 0.5523
    n = 1000
    return ('<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>'
            f'<a:path w="{n}" h="{n}"><a:moveTo><a:pt x="0" y="0"/></a:moveTo><a:lnTo><a:pt x="{n}" y="0"/></a:lnTo>'
            f'<a:cubicBezTo><a:pt x="{int(n * k)}" y="0"/><a:pt x="0" y="{int(n * k)}"/><a:pt x="0" y="{n}"/></a:cubicBezTo><a:close/></a:path></a:pathLst></a:custGeom>')


def _arc(x1, y1, rx, ry, phi, large, sweep, x2, y2):
    """SVG의 호 → 3차 곡선들"""
    if rx == 0 or ry == 0 or (x1 == x2 and y1 == y2):
        return [(x1, y1, x2, y2, x2, y2)]
    p = math.radians(phi)
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    xp, yp = math.cos(p) * dx + math.sin(p) * dy, -math.sin(p) * dx + math.cos(p) * dy
    s = xp * xp / (rx * rx) + yp * yp / (ry * ry)
    if s > 1:
        rx, ry = rx * math.sqrt(s), ry * math.sqrt(s)
    num = max(0, rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp)
    k = math.sqrt(num / (rx * rx * yp * yp + ry * ry * xp * xp)) * (-1 if large == sweep else 1)
    cxp, cyp = k * rx * yp / ry, -k * ry * xp / rx
    cx, cy = math.cos(p) * cxp - math.sin(p) * cyp + (x1 + x2) / 2, math.sin(p) * cxp + math.cos(p) * cyp + (y1 + y2) / 2
    a1 = math.atan2((yp - cyp) / ry, (xp - cxp) / rx)
    da = math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a1
    if sweep and da < 0:
        da += 2 * math.pi
    if not sweep and da > 0:
        da -= 2 * math.pi
    n = max(1, math.ceil(abs(da) / (math.pi / 2) - 1e-9))
    out, d = [], da / n
    t = 4 / 3 * math.tan(d / 4)
    for i in range(n):
        a, b = a1 + i * d, a1 + (i + 1) * d

        def at(u, v):
            return cx + math.cos(p) * rx * u - math.sin(p) * ry * v, cy + math.sin(p) * rx * u + math.cos(p) * ry * v
        q1, q2, q3 = at(math.cos(a) - t * math.sin(a), math.sin(a) + t * math.cos(a)), at(math.cos(b) + t * math.sin(b), math.sin(b) - t * math.cos(b)), at(math.cos(b), math.sin(b))
        out.append((*q1, *q2, *q3))
    return out


def icon(svg, box=24):
    """웹앱의 선 아이콘(SVG)을 그대로 도형으로"""
    cmds = []
    for tag, attrs in re.findall(r'<(path|rect|circle)\s([^>]*?)/?>', svg):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        if tag == 'rect':
            x, y, w, h, r = (float(a.get(k, 0)) for k in ('x', 'y', 'width', 'height', 'rx'))
            a['d'] = f'M{x + r} {y}H{x + w - r}A{r} {r} 0 0 1 {x + w} {y + r}V{y + h - r}A{r} {r} 0 0 1 {x + w - r} {y + h}H{x + r}A{r} {r} 0 0 1 {x} {y + h - r}V{y + r}A{r} {r} 0 0 1 {x + r} {y}Z'
        elif tag == 'circle':
            x, y, r = (float(a[k]) for k in ('cx', 'cy', 'r'))
            a['d'] = f'M{x + r} {y}A{r} {r} 0 1 1 {x - r} {y}A{r} {r} 0 1 1 {x + r} {y}Z'
        cmds.append(_path(a['d']))
    n = 1000

    def pt(x, y):
        return f'<a:pt x="{int(round(x * n))}" y="{int(round(y * n))}"/>'
    body = ''
    for c in (c for part in cmds for c in part):
        if c[0] == 'M':
            body += f'<a:moveTo>{pt(*c[1:])}</a:moveTo>'
        elif c[0] == 'L':
            body += f'<a:lnTo>{pt(*c[1:])}</a:lnTo>'
        elif c[0] == 'C':
            body += f'<a:cubicBezTo>{pt(*c[1:3])}{pt(*c[3:5])}{pt(*c[5:7])}</a:cubicBezTo>'
        else:
            body += '<a:close/>'
    return (f'<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>'
            f'<a:path w="{box * n}" h="{box * n}" fill="none">{body}</a:path></a:pathLst></a:custGeom>')


def _path(d):
    tok = re.findall(r'[MmLlHhVvCcAaZz]|-?(?:\d+\.\d+|\.\d+|\d+)', d)
    out, i, cmd, x, y, sx, sy = [], 0, '', 0.0, 0.0, 0.0, 0.0

    def num():
        nonlocal i
        i += 1
        return float(tok[i - 1])
    while i < len(tok):
        if re.match(r'[A-Za-z]', tok[i]):
            cmd = tok[i]
            i += 1
        rel, c = cmd.islower(), cmd.upper()
        if c == 'Z':
            out.append(('Z',))
            x, y = sx, sy
            continue
        if c in 'ML':
            nx, ny = num(), num()
            x, y = (x + nx, y + ny) if rel else (nx, ny)
            out.append((c, x, y))
            if c == 'M':
                sx, sy, cmd = x, y, 'l' if rel else 'L'
        elif c == 'H':
            v = num()
            x = x + v if rel else v
            out.append(('L', x, y))
        elif c == 'V':
            v = num()
            y = y + v if rel else v
            out.append(('L', x, y))
        elif c == 'C':
            p = [num() for _ in range(6)]
            if rel:
                p = [p[k] + (x if k % 2 == 0 else y) for k in range(6)]
            out.append(('C', *p))
            x, y = p[4], p[5]
        elif c == 'A':
            rx, ry, phi, large, sweep, nx, ny = (num() for _ in range(7))
            if rel:
                nx, ny = x + nx, y + ny
            out += [('C', *q) for q in _arc(x, y, rx, ry, phi, int(large), int(sweep), nx, ny)]
            x, y = nx, ny
    return out


# ── 글 ──
ALIGN = {'l': 'l', 'c': 'ctr', 'r': 'r'}


def text_xml(runs, align='l', anchor='ctr', inset=(0, 0, 0, 0), wrap=False, spacing=None):
    """runs = [(글, 크기pt, 굵게, 색)] 또는 줄마다의 목록 [[…], […]]"""
    paras = runs if runs and isinstance(runs[0], list) else [runs]
    sp = f'<a:lnSpc><a:spcPct val="{int(spacing * 1000)}"/></a:lnSpc>' if spacing else ''
    out = ''
    for p in paras:
        body = ''
        for t, size, bold, c in p:
            body += (f'<a:r><a:rPr lang="ko-KR" altLang="en-US" sz="{int(size * 100)}" b="{int(bool(bold))}"><a:solidFill>{colour(c)}</a:solidFill>'
                     f'<a:latin typeface="{FONT}"/><a:ea typeface="{FONT}"/></a:rPr><a:t>{escape(t)}</a:t></a:r>')
        out += f'<a:p><a:pPr algn="{ALIGN[align]}">{sp}</a:pPr>{body}</a:p>'
    l, t, r, b = (emu(v) for v in inset)
    return (f'<xdr:txBody><a:bodyPr vertOverflow="clip" horzOverflow="clip" wrap="{"square" if wrap else "none"}" lIns="{l}" tIns="{t}" rIns="{r}" bIns="{b}" rtlCol="0" anchor="{anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>{out}</xdr:txBody>')


class Sheet:
    """도형을 차례대로(뒤 → 앞) 모은다. cols · rows = 칸의 px"""

    def __init__(self, cols, rows):
        self.cols, self.rows, self.items = cols, rows, []

    def add(self, name, x, y, w, h, geom=None, r=None, fill=None, line=None, shadow=None, text=None, align='l', anchor='ctr', inset=(0, 0, 0, 0), wrap=False, spacing=None,
            macro=None, hidden=False, prints=True, group='', pin='L', role='', alt=''):
        if any(i['name'] == name for i in self.items):
            raise ValueError('같은 이름의 도형: ' + name)
        if r is not None:
            geom = rounded(w, h, r)
        if macro and fill is None:
            fill = ('FFFFFF', 0)                                      # '칠 없음'은 글자만 눌린다 — 투명하게 칠해 두면 어디를 눌러도 된다
        self.items.append(dict(name=name, x=x, y=y, w=w, h=h, geom=geom or preset('rect'), fill=fill, line=line, shadow=shadow, text=text, align=align, anchor=anchor, inset=inset, wrap=wrap,
                               spacing=spacing, macro=macro, hidden=hidden, prints=prints, group=group, pin=pin, role=role, alt=alt))

    def _at(self, sizes, px):
        for i, s in enumerate(sizes):
            if px < s or i == len(sizes) - 1:
                return i, emu(px)
            px -= s

    def xml(self):
        out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">']
        for n, i in enumerate(self.items):
            (c1, o1), (r1, p1) = self._at(self.cols, i['x']), self._at(self.rows, i['y'])
            (c2, o2), (r2, p2) = self._at(self.cols, i['x'] + i['w']), self._at(self.rows, i['y'] + i['h'])
            hid = ' hidden="1"' if i['hidden'] else ''
            alt = f' descr={quoteattr(i["alt"])}' if i['alt'] else ''
            mac = f'[0]!{i["macro"]}' if i['macro'] else ''
            body = text_xml(i['text'], i['align'], i['anchor'], i['inset'], i['wrap'], i['spacing']) if i['text'] else ''
            out.append(f'<xdr:twoCellAnchor editAs="absolute"><xdr:from><xdr:col>{c1}</xdr:col><xdr:colOff>{o1}</xdr:colOff><xdr:row>{r1}</xdr:row><xdr:rowOff>{p1}</xdr:rowOff></xdr:from>'
                       f'<xdr:to><xdr:col>{c2}</xdr:col><xdr:colOff>{o2}</xdr:colOff><xdr:row>{r2}</xdr:row><xdr:rowOff>{p2}</xdr:rowOff></xdr:to>'
                       f'<xdr:sp macro="{mac}" textlink=""><xdr:nvSpPr><xdr:cNvPr id="{n + 2}" name="{i["name"]}"{alt}{hid}/><xdr:cNvSpPr/></xdr:nvSpPr>'
                       f'<xdr:spPr><a:xfrm><a:off x="{emu(i["x"])}" y="{emu(i["y"])}"/><a:ext cx="{emu(i["w"])}" cy="{emu(i["h"])}"/></a:xfrm>{i["geom"]}{fill_xml(i["fill"])}{line_xml(i["line"])}{shadow_xml(i["shadow"])}</xdr:spPr>'
                       f'{body}</xdr:sp><xdr:clientData{"" if i["prints"] else chr(32) + "fPrintsWithSheet=" + chr(34) + "0" + chr(34)}/></xdr:twoCellAnchor>')
        out.append('</xdr:wsDr>')
        return ''.join(out)
