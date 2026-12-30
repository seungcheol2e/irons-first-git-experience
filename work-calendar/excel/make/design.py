"""달력 시트의 생김새 — 웹앱의 1440px 화면을 그대로 옮긴 도형들.

  · 항상 있는 것(머리 단추 · 카드)과 '못'(글과 자리만 바꿔 가며 다시 쓰는 도형 묶음: 날짜 칸 · 일정 칩 · 시간표 …)으로 나뉜다.
  · 못은 여기서 모양을 다 갖춰 숨겨 두고, 매크로는 자리 · 글 · 색 · 보임만 바꾼다 (빠르고, 어느 PC에서나 같은 모양이 나온다).
  · pin = 창 너비가 바뀔 때 무엇을 따라가는지 — L 왼쪽 · W 달력 너비만큼 늘어남 · R 달력의 오른쪽 끝 · M 화면 가운데 · E 화면 오른쪽 끝 · P 옆 칸의 왼쪽 · S 옆 칸 너비만큼 늘어남
  · role = 포인트 색을 바꿀 때 다시 칠할 곳 — fill 칠 · ink 글자 · tint 옅은 칠 · line 선
"""
from .shapes import Sheet, corner, icon, preset

COLS = [24, 668, 16, 316, 20, 16, 180, 10, 150, 16, 24]
ROWS = [70, 44, 6, 44, 44, 36, 8, 30, 32, 22, 42, 18, 42, 20, 30, 30, 32, 18, 42, 18, 42, 18, 50, 8, 42, 12, 20]
W, H = sum(COLS), sum(ROWS)
LX, LW, PX, PW, TOP = 24, 1000, 1044, 372, 70
HOURS = 168                                                         # 시간표 칸의 가장 큰 수 (7일 × 24시간)
CHIPS = 140                                                         # 한 달에 보일 수 있는 칩의 가장 큰 수 (5주 × 7일 × 4줄)

INK, INK2, MUTED, HINT = '1D1D1F', '3A3A3C', '6E6E73', '7C7C80'
ACCENT, ACCENT_INK, DANGER, WHITE = '0071E3', '0066CC', 'D70015', 'FFFFFF'
HAIR, FIELD, OFF = 'E6E6EA', 'F1F2F5', 'F7F7F9'
GROUND = [(0, 'F8F9FB'), (52, 'F2F3F7'), (100, 'EAECF1')]
GLASS = {'stops': [(0, WHITE), (55, 'F9FAFC'), (100, 'F4F5F9')], 'angle': 90}
DROP = {'stops': [(0, WHITE), (100, 'F6F7FA')], 'angle': 90}
SOFT = (18, 5, '0F172A', .13)                                        # 유리 알약의 그림자
LIFT = (6, 2, '0F172A', .10)                                         # 작은 단추의 그림자
CARD = (16, 4, '111827', .08)                                        # 흰 카드의 그림자

ICONS = {
    'plus': '<path d="M12 5v14M5 12h14"/>', 'x': '<path d="M6 6l12 12M18 6 6 18"/>', 'check': '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    'left': '<path d="m14.5 6-6 6 6 6"/>', 'right': '<path d="m9.5 6 6 6-6 6"/>', 'up': '<path d="m6 14.5 6-6 6 6"/>', 'down': '<path d="m6 9.5 6 6 6-6"/>',
    'month': '<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M8 3v3.5M16 3v3.5M3.5 10h17"/><path d="M7.7 13.8h.8M11.7 13.8h.8M15.7 13.8h.8M7.7 17h.8M11.7 17h.8"/>',
    'week': '<rect x="3.5" y="4" width="17" height="16.5" rx="4"/><path d="M9.2 4v16.5M14.8 4v16.5"/>',
    'list': '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4 6.5h1M4 12h1M4 17.5h1"/>',
    'search': '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/>',
    'gear': '<path d="M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9"/><circle cx="15.5" cy="7.5" r="2.5"/><circle cx="8.5" cy="16.5" r="2.5"/>',
    'table': '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10"/>',
}


def ground_at(y):
    """그 높이의 바탕색"""
    t = max(0.0, min(100.0, y / H * 100))
    for (p1, a), (p2, b) in zip(GROUND, GROUND[1:]):
        if t <= p2:
            k = (t - p1) / (p2 - p1)
            return ''.join('%02X' % round(int(a[i:i + 2], 16) * (1 - k) + int(b[i:i + 2], 16) * k) for i in (0, 2, 4))
    return GROUND[-1][1]


def calendar():
    s = Sheet(COLS, ROWS)
    add = s.add

    def ic(name, kind, x, y, size=20, color=INK, width=1.85, **k):
        add(name, x, y, size, size, geom=icon(ICONS[kind]), line=(color, width * size / 24 * 1.1, 'round'), **k)

    def label(name, x, y, w, h, t, size, color=INK, bold=0, **k):
        add(name, x, y, w, h, text=[(t, size, bold, color)], **k)

    # ── 옆 칸을 덮는 가림막 (적는 창이 닫혀 있을 때) ──
    add('curtain', LX + LW, TOP, W - LX - LW + 2, H - TOP, fill={'stops': [(0, ground_at(TOP)), (48, 'F2F3F7'), (100, 'EAECF1')], 'angle': 90}, pin='V', group='side', prints=False)

    # ── 한 줄로 적기 · 찾기 ── 셀 둘레를 바탕색 굵은 선으로 가려서 둥근 칸처럼 보이게 한다 (가운데는 비어 있어 셀이 그대로 눌린다).
    #    머리의 유리 알약보다 먼저 그려야 그 그림자가 잘리지 않는다
    qy, g = TOP, ground_at(TOP + 22)
    for n, x, w, pin in (('q', LX, 668, 'W'), ('f', LX + 684, 316, 'R')):
        add(n + 'mask', x, qy, w, 44, r=11, line=(g, 9), pin=pin, prints=False)
        add(n + 'ring', x + 4, qy + 4, w - 8, 36, r=9, line=('DADDE6', 1), pin=pin, prints=False)
    ic('qi', 'plus', LX + 15, qy + 14, 16, ACCENT_INK, 2.3, prints=False, role='line')
    ic('fi', 'search', LX + 698, qy + 13, 17, HINT, 2, pin='R', prints=False)
    add('fx', LX + 962, qy + 10, 24, 24, geom=preset('ellipse'), fill='EDEEF2', macro='Tap', hidden=True, pin='R', prints=False, alt='찾기 지우기')
    ic('fxi', 'x', LX + 968, qy + 16, 12, INK2, 2.6, macro='Tap', hidden=True, pin='R', prints=False)
    label('qph', LX + 38, qy + 7, 470, 30, '한 줄로 적고 Enter — 내일 오후 3시 주간 회의 1시간', 10, '8A8A8E', macro='Tap', prints=False)
    label('fph', LX + 722, qy + 7, 240, 30, '일정 찾기 — 제목 · 장소 · 메모', 10, '8A8A8E', macro='Tap', pin='R', prints=False)

    # ── 머리 ──
    label('title', LX + 6, 8, 330, 34, '업무 캘린더', 19.5, bold=1)
    label('sub', LX + 7, 43, 340, 18, ' ', 9.5, MUTED)
    add('tabs', 583, 11, 274, 50, r=25, fill=GLASS, line=((WHITE, .9), 1), shadow=SOFT, pin='M', prints=False)
    add('tabon', 587, 15, 88, 42, r=21, fill='DCEAFB', line=('CFE2F9', .75), pin='M', prints=False, role='tint')
    for i, (key, name) in enumerate((('month', '월간'), ('week', '주간'), ('list', '목록'))):
        x = 587 + i * 89
        ic(f'tabi{i + 1}', key, x + 16, 27, 18, ACCENT_INK if i == 0 else INK2, 1.7, pin='M', prints=False)
        label(f'tab{i + 1}', x, 15, 88, 42, name, 10.5, ACCENT_INK if i == 0 else INK2, 1, inset=(40, 0, 0, 0), macro='Tap', pin='M', prints=False, alt=name + ' 보기')
    add('navp', 1100, 16, 122, 40, r=20, fill=GLASS, line=((WHITE, .9), 1), shadow=SOFT, pin='E', prints=False)
    ic('navi1', 'left', 1112, 27, 18, pin='E', prints=False)
    ic('navi3', 'right', 1192, 27, 18, pin='E', prints=False)
    add('nav1', 1103, 18, 36, 36, r=18, fill=(WHITE, 0), macro='Tap', pin='E', prints=False, alt='이전')
    label('nav2', 1139, 18, 44, 36, '오늘', 10.5, INK, 1, align='c', macro='Tap', pin='E', prints=False, alt='오늘로')
    add('nav3', 1183, 18, 36, 36, r=18, fill=(WHITE, 0), macro='Tap', pin='E', prints=False, alt='다음')
    add('setp', 1231, 16, 84, 40, r=20, fill=GLASS, line=((WHITE, .9), 1), shadow=SOFT, pin='E', prints=False)
    ic('seti1', 'table', 1244, 27, 18, pin='E', prints=False)
    ic('seti2', 'gear', 1284, 27, 18, pin='E', prints=False)
    add('bdata', 1235, 18, 36, 36, r=18, fill=(WHITE, 0), macro='Tap', pin='E', prints=False, alt='일정 표')
    add('bset', 1275, 18, 36, 36, r=18, fill=(WHITE, 0), macro='Tap', pin='E', prints=False, alt='설정')
    add('newp', 1323, 16, 93, 40, r=20, fill=ACCENT, line=((WHITE, .35), .75), shadow=(14, 5, '0F172A', .22), pin='E', prints=False, role='fill')
    add('newg', 1323, 16, 93, 40, r=20, fill={'stops': [(0, (WHITE, .28)), (55, (WHITE, 0)), (100, (WHITE, 0))], 'angle': 90}, pin='E', prints=False)
    ic('newi', 'plus', 1334, 28, 16, WHITE, 2.4, pin='E', prints=False)
    label('bnew', 1323, 16, 93, 40, '새 일정', 10.5, WHITE, 1, inset=(31, 0, 0, 0), macro='Tap', pin='E', prints=False, alt='새 일정')

    # ── 달력 카드 ──
    add('card', LX, 122, LW, H - 142, r=22, fill=WHITE, shadow=CARD, pin='W')

    # 월간
    m = dict(group='month', hidden=True)
    for i in range(7):
        label(f'mn{i + 1}', LX + 40 + i * 136, 126, 120, 34, '일월화수목금토'[i], 9.5, MUTED, 1, align='l', **m)
    for i in range(6):
        add(f'mr{i + 1}', LX, 160 + i * 119, LW, 1, fill=HAIR, **m)
        label(f'mw{i + 1}', LX + 4, 164 + i * 119, 30, 24, '53', 8, HINT, 1, align='c', **m)
    add('msel', LX + 40, 162, 134, 116, r=13, fill='E5F1FC', line=('A3CBF5', 1), role='sel', **m)
    add('mtod', LX + 40, 164, 27, 27, geom=preset('ellipse'), fill=ACCENT, role='fill', **m)
    for i in range(42):
        label(f'md{i + 1:02d}', LX + 40, 162, 134, 116, '1', 10.5, INK, 1, anchor='t', inset=(8, 5, 0, 0), macro='Tap', **m)
    for i in range(14):
        label(f'mh{i + 1:02d}', LX + 40, 165, 90, 22, '신정', 8.25, DANGER, 1, macro='Tap', **m)
    for i in range(42):
        label(f'mp{i + 1:02d}', LX + 40, 250, 120, 20, '+2', 8.5, HINT, 1, inset=(8, 0, 0, 0), macro='Tap', **m)

    # 주간
    w = dict(group='week', hidden=True)
    for i in range(HOURS):
        add(f'ws{i + 1:03d}', LX + 52, 260, 135, 44, fill=WHITE, line=('ECECF0', .75), macro='Tap', **w)
    add('whead', LX, 160, LW, 1, fill=HAIR, **w)
    add('wline', LX, 200, LW, 1, fill=HAIR, **w)
    label('wall', LX + 6, 200, 40, 20, '종일', 8, HINT, 1, align='c', **w)
    for i in range(25):
        label(f'wl{i + 1:02d}', LX + 4, 260, 42, 16, '09:00', 8, HINT, 1, align='r', **w)
    add('wsel', LX + 98, 148, 36, 36, geom=preset('ellipse'), fill='E5F1FC', line=('A3CBF5', 1), role='sel', **w)
    add('wtod', LX + 100, 150, 30, 30, geom=preset('ellipse'), fill=ACCENT, role='fill', **w)
    for i in range(7):
        label(f'wn{i + 1}', LX + 52, 128, 135, 18, '월', 8.5, MUTED, 1, align='c', **w)
        label(f'wd{i + 1}', LX + 52, 124, 135, 62, '28', 12.5, INK, 1, align='c', macro='Tap', **w)
        label(f'wh{i + 1}', LX + 52, 180, 135, 15, '신정', 7.5, DANGER, 1, align='c', **w)
    label('wmore', LX + 58, 226, 160, 20, '3개 더 보기', 8.5, ACCENT_INK, 1, macro='Tap', role='ink', **w)
    add('wnow', LX + 52, 300, 135, 2, fill=ACCENT, role='fill', **w)
    for i in range(42):
        k = f'{i + 1:02d}'
        add('wb' + k, LX + 54, 300, 128, 60, r=8, fill='E4F0FD', line=('C9DFF8', .75), text=[('회의', 9, 1, INK)], anchor='t', inset=(8.7, 5, 3, 0), macro='Tap', **w)      # 둥근 네모의 글은 모서리 반지름의 .29배만큼 더 들어간다
        add('wc' + k, LX + 58, 304, 3, 52, r=1.5, fill=ACCENT, macro='Tap', **w)
        label('wt' + k, LX + 65, 320, 112, 16, '10:00', 8, MUTED, macro='Tap', **w)
    add('wdot', LX + 48, 296, 9, 9, geom=preset('ellipse'), fill=ACCENT, line=(WHITE, 1.5), role='fill', **w)
    add('wtime', LX + 6, 292, 42, 17, r=8.5, fill=ACCENT, text=[('10:52', 8, 1, WHITE)], align='c', role='fill', **w)
    add('spanp', LX, 122, 260, 38, r=19, fill='E4E5EA', prints=False, **w)
    add('spanon', LX + 3, 125, 84, 32, r=16, fill=WHITE, shadow=LIFT, prints=False, **w)
    for i, t in enumerate(('하루', '5일', '7일')):
        label(f'span{i + 1}', LX + 3 + i * 85, 125, 84, 32, t, 10, INK, 1, align='c', macro='Tap', prints=False, **w)
    add('wfull', LX + 272, 125, 116, 32, r=16, fill=DROP, line=('E3E5EB', .75), text=[('24시간 보기', 9.5, 1, INK)], align='c', macro='Tap', prints=False, **w)
    add('wend', LX + 396, 125, 170, 32, r=16, fill=DROP, line=('E3E5EB', .75), text=[('토 · 일 일정 2개', 9.5, 1, INK)], align='c', macro='Tap', prints=False, **w)

    # 일정 칩 (월간의 칸 · 주간의 종일 줄)
    c = dict(group='chip', hidden=True, macro='Tap')
    for i in range(CHIPS):
        k = f'{i + 1:03d}'
        add('cb' + k, LX + 44, 200, 126, 20, r=6, fill=(WHITE, 0), text=[('일정', 9, 0, INK)], inset=(19, 0, 2, 0), **c)
        add('cd' + k, LX + 51, 206.5, 7, 7, geom=preset('ellipse'), fill=ACCENT, line=(ACCENT, 1.25), **c)
        label('ct' + k, LX + 134, 200, 34, 20, '10:00', 8, MUTED, align='r', **c)

    # 목록
    r = dict(group='list', hidden=True)
    for i in range(13):
        add(f'lq{i:02d}', LX + i * 70, 122, 64, 32, r=16, fill=WHITE, line=('E3E5EB', .75), text=[('회의', 9.5, 1, INK)], align='c', macro='Tap', prints=False, **r)
    for i in range(14):
        k = f'{i + 1:02d}'
        add('lb' + k, LX + 4, 170 + i * 42, LW - 8, 42, r=10, fill=(WHITE, 0), macro='Tap', **r)
        add('lr' + k, LX + 80, 170 + i * 42, LW - 96, 1, fill=HAIR, **r)
        add('lo' + k, LX + 28, 174 + i * 42, 30, 30, geom=preset('ellipse'), fill=(WHITE, 0), text=[('30', 12, 1, INK)], align='c', macro='Tap', **r)
        label('lw' + k, LX + 60, 180 + i * 42, 26, 20, '수', 9, HINT, 1, macro='Tap', **r)
        add('lc' + k, LX + 96, 176 + i * 42, 4, 30, r=2, fill=ACCENT, macro='Tap', **r)
        add('lk' + k, LX + 91, 181 + i * 42, 20, 20, geom=preset('ellipse'), fill=WHITE, line=(ACCENT, 1.75), text=[('✓', 8.5, 1, WHITE)], align='c', macro='Tap', **r)
        label('lt' + k, LX + 112, 173 + i * 42, 600, 20, '일정', 10.5, INK, 1, macro='Tap', **r)
        label('ls' + k, LX + 112, 192 + i * 42, 600, 16, '업무', 8.5, MUTED, macro='Tap', **r)
        add('lg' + k, LX + 850, 180 + i * 42, 60, 22, r=11, fill='E7F1FD', text=[('지금', 8.5, 1, ACCENT_INK)], align='c', macro='Tap', **r)
        label('lm' + k, LX + 890, 173 + i * 42, 90, 20, '10:30', 10, INK, align='r', macro='Tap', **r)
        label('le' + k, LX + 890, 192 + i * 42, 90, 16, '12:00', 8.5, HINT, align='r', macro='Tap', **r)
    add('lmore', LX + 400, H - 60, 200, 30, r=15, fill=DROP, line=('E3E5EB', .75), shadow=LIFT, text=[('다음 일정 더 보기', 9.5, 1, INK)], align='c', macro='Tap', pin='L', prints=False, **r)
    add('lless', LX + 180, H - 60, 200, 30, r=15, fill=DROP, line=('E3E5EB', .75), shadow=LIFT, text=[('앞으로', 9.5, 1, INK)], align='c', macro='Tap', pin='L', prints=False, **r)
    label('lnone', LX, 300, LW, 40, '이 기간에는 일정이 없어요', 11, HINT, align='c', **r)

    # ── 옆 칸: 하루 카드 ──
    p = dict(group='side', prints=False, pin='P')
    add('ycard', PX, TOP, PW, 440, r=26, fill={'stops': [(0, 'F9D2A2'), (32, 'FAE6CE'), (62, 'D3E6FA'), (100, 'B3D5F8')], 'angle': 24}, shadow=(22, 8, '0F172A', .14), group='side', prints=False, pin='S')
    add('ywash', PX, TOP, PW, 440, r=26, fill={'stops': [(0, ('C9D8E6', 0)), (45, ('C9DDE0', .15)), (100, ('BFE0C6', .92))], 'angle': 90}, group='side', prints=False, pin='S')
    add('yglass', PX + 14, TOP + 14, PW - 28, 412, r=18, fill={'stops': [(0, (WHITE, .84)), (50, (WHITE, .72)), (100, (WHITE, .78))], 'angle': 90}, line=((WHITE, .95), 1), group='side', prints=False, pin='S')
    label('yday', PX + 32, TOP + 30, 150, 20, '오늘', 9.5, ACCENT_INK, 1, role='ink', **p)
    label('ysum', PX + 130, TOP + 30, 210, 20, '일정 3개', 9, MUTED, 1, align='r', **p)
    label('ybig', PX + 30, TOP + 48, 184, 64, '12.30', 43, INK, 1, spacing=80, **p)
    label('ydow', PX + 210, TOP + 62, 132, 20, '수요일', 10.5, INK, 1, **p)
    label('ywk', PX + 210, TOP + 82, 132, 18, '2026 · 53주차', 9, MUTED, 1, **p)
    add('ytrack', PX + 32, TOP + 124, PW - 64, 12, r=6, fill=(('1D1D1F'), .10), group='side', prints=False, pin='S')
    for i in range(12):
        add(f'yb{i + 1:02d}', PX + 60, TOP + 124, 40, 12, r=3, fill=ACCENT, hidden=True, **p)
    add('ynow', PX + 80, TOP + 121, 2, 18, fill=INK, hidden=True, **p)
    for i in range(5):
        label(f'yh{i + 1}', PX + 24 + i * 100, TOP + 138, 40, 16, '9', 8, HINT, 1, align='c', **p)
    for i in range(8):
        y, k = TOP + 160 + i * 52, str(i + 1)
        q = dict(hidden=True, **p)
        add('yl' + k, PX + 46, y, PW - 78, 1, fill=(('3C3C43'), .16), **q)
        add('yr' + k, PX + 24, y + 1, PW - 48, 50, r=10, fill=(WHITE, 0), macro='Tap', **q)
        add('yc' + k, PX + 32, y + 9, 4, 32, r=2, fill=ACCENT, macro='Tap', **q)
        add('yo' + k, PX + 32, y + 14, 21, 21, geom=preset('ellipse'), fill=WHITE, line=(ACCENT, 1.75), text=[('✓', 9, 1, WHITE)], align='c', macro='Tap', **q)
        label('yt' + k, PX + 46, y + 6, 180, 20, '신제품 기획 회의', 10.5, INK, 1, macro='Tap', **q)
        label('ys' + k, PX + 46, y + 26, 180, 16, '회의', 8.5, MUTED, macro='Tap', **q)
        add('yg' + k, PX + 250, y + 14, 40, 22, r=11, fill='DCEAFB', text=[('지금', 8.5, 1, ACCENT_INK)], align='c', macro='Tap', **q)
        label('ym' + k, PX + 280, y + 6, 60, 20, '10:30', 10, INK, align='r', macro='Tap', **q)
        label('ye' + k, PX + 280, y + 26, 60, 16, '12:00', 8.5, HINT, align='r', macro='Tap', **q)
    label('ynone', PX + 32, TOP + 164, PW - 64, 40, '잡힌 일정이 없어요', 10, MUTED, align='c', hidden=True, **p)
    label('ymore', PX + 32, TOP + 350, PW - 64, 18, '+2개 더', 9, MUTED, 1, align='c', hidden=True, macro='Tap', **p)
    add('yadd', PX + 32, TOP + 372, PW - 64, 42, r=21, fill={'stops': [(0, (WHITE, .92)), (100, (WHITE, .66))], 'angle': 90}, line=((WHITE, .95), 1), text=[('+  이 날에 추가', 10.5, 1, ACCENT_INK)], align='c', macro='Tap', role='ink', group='side', prints=False, pin='S')

    # ── 옆 칸: 할 일 ──
    label('ohead', PX + 6, 530, 100, 30, '할 일', 14, INK, 1, **p)
    label('ocount', PX + 60, 532, 60, 28, '5', 11.5, HINT, 1, **p)
    add('oadd', PX + PW - 74, 530, 72, 32, r=16, fill=DROP, line=('E3E5EB', .75), shadow=LIFT, text=[('+  추가', 9.5, 1, INK)], align='c', macro='Tap', **p)
    add('omore', PX + PW - 150, 530, 70, 32, r=16, fill=DROP, line=('E3E5EB', .75), shadow=LIFT, text=[('1 / 2', 9.5, 1, INK)], align='c', macro='Tap', hidden=True, **p)
    add('ocard', PX, 570, PW, 180, r=22, fill=WHITE, shadow=CARD, group='side', prints=False, pin='S')
    for i in range(8):
        y, k = 572 + i * 52, str(i + 1)
        q = dict(hidden=True, **p)
        add('ol' + k, PX + 46, y, PW - 62, 1, fill=HAIR, **q)
        add('or' + k, PX + 6, y + 1, PW - 12, 50, r=10, fill=(WHITE, 0), macro='Tap', **q)
        add('oo' + k, PX + 15, y + 15, 21, 21, geom=preset('ellipse'), fill=WHITE, line=(ACCENT, 1.75), text=[('✓', 9, 1, WHITE)], align='c', macro='Tap', **q)
        label('ot' + k, PX + 46, y + 6, 220, 20, '견적서 보내기', 10.5, INK, 1, macro='Tap', **q)
        label('os' + k, PX + 46, y + 26, 220, 16, '업무', 8.5, MUTED, macro='Tap', **q)
        add('og' + k, PX + 300, y + 14, 58, 24, r=12, fill='EFEFF2', text=[('D-2', 8.5, 1, INK2)], align='c', macro='Tap', **q)
    label('onone', PX + 16, 590, PW - 32, 40, '남은 할 일이 없어요', 10, HINT, align='c', hidden=True, **p)
    label('ofold', PX + 16, 720, PW - 32, 30, '끝낸 일 4개 보기', 9.5, MUTED, 1, macro='Tap', hidden=True, **p)

    # ── 적는 창 (옆 칸의 셀 위에) ──
    f = dict(group='form', hidden=True, prints=False, pin='P')
    y0, y1 = TOP, H - 20
    add('gline', PX, y0, PW, y1 - y0, r=22, line=('DFE2EA', 1), group='form', hidden=True, prints=False, pin='S')
    for n, x, y, rot in (('g1', PX, y0, 0), ('g2', PX + PW - 22, y0, 1), ('g3', PX + PW - 22, y1 - 22, 2), ('g4', PX, y1 - 22, 3)):
        add(n, x - .5 * (rot in (0, 3)) + .5 * (rot in (1, 2)), y - .5 * (rot < 2) + .5 * (rot > 1), 22, 22, geom=corner(22) if rot == 0 else _turned(rot), fill=ground_at(y + 11), group='form', hidden=True, prints=False, pin='P' if rot in (0, 3) else 'Q')
    label('ghead', PX + 20, y0 + 10, 220, 28, '새로 적기', 13, INK, 1, **f)
    add('gx', PX + PW - 44, y0 + 9, 30, 30, geom=preset('ellipse'), fill='EDEEF2', macro='Tap', alt='닫기', group='form', hidden=True, prints=False, pin='Q')
    ic('gxi', 'x', PX + PW - 37, y0 + 16, 16, INK2, 2.3, macro='Tap', group='form', hidden=True, prints=False, pin='Q')
    add('fmany', PX + PW - 128, y0 + 10, 76, 28, r=14, fill=DROP, line=('E3E5EB', .75), shadow=LIFT, text=[('여러 건', 9.5, 1, INK)], align='c', macro='Tap', alt='여러 건 한꺼번에 적기', group='form', hidden=True, prints=False, pin='Q')
    rowy = [sum(ROWS[:i]) for i in range(len(ROWS) + 1)]

    def field(key, row, x, w, pin='P'):
        h = ROWS[row]
        add(key + 'm', x, rowy[row], w, h, r=11, line=(WHITE, 9), group='form', hidden=True, prints=False, pin=pin)
        add(key + 'r', x + 4, rowy[row] + 4, w - 8, h - 8, r=8, line=('E3E5EB', .75), group='form', hidden=True, prints=False, pin=pin)
    fx, fw = PX + 16, PW - 32
    for key, row, dx, w in (('ft', 3, 0, fw), ('f1', 10, 0, 180), ('f2', 10, 190, 150), ('f3', 12, 0, 180), ('f4', 12, 190, 150), ('f5', 18, 190, 150), ('f6', 20, 0, fw), ('f7', 22, 0, fw)):
        field(key, row, fx + dx, w)                                   # 이름표와 화살표 단추가 이 위에 놓인다
    label('ftph', fx + 13, rowy[3] + 8, 300, 28, '제목 또는 “내일 3시 회의 1시간”', 10, '8A8A8E', macro='Tap', **f)
    add('fnote', fx + 4, rowy[4], fw - 8, 42, r=12, fill='EAF2FD', text=[('회의 · 12월 31일 목요일 15:00 – 16:00', 9, 1, ACCENT_INK)], inset=(11, 0, 0, 0), role='note', **f)
    add('fraw', fx + fw - 80, rowy[4] + 3, 72, 19, r=9.5, fill=DROP, line=('E3E5EB', .75), text=[('그대로 적기', 8, 1, INK)], align='c', macro='Tap', **f)
    for i, (t, n) in enumerate((('하나 더', '같은 내용으로'), ('내일로', '12월 31일 목'), ('다음 주로', '1월 6일 수'))):      # 있는 일정을 열었을 때 — 바로 위의 '이렇게 적습니다'와 같은 자리
        x, w = fx + 4 + i * 112, 108
        add(f'fq{i + 1}', x, rowy[4] + 1, w, 40, r=12, fill='EFF0F3', text=[(t, 9.5, 1, INK)], align='c', anchor='t', inset=(0, 4, 0, 0), macro='Tap', **f)
        label(f'fq{i + 1}t', x, rowy[4] + 20, w, 16, n, 8, MUTED, align='c', macro='Tap', **f)
    add('fkp', fx + 4, rowy[5], fw - 8, 34, r=17, fill='E9EAEE', **f)
    add('fkon', fx + 7, rowy[5] + 3, (fw - 14) / 2, 28, r=14, fill=WHITE, shadow=LIFT, **f)
    for i, t in enumerate(('일정', '할 일')):
        label(f'fk{i + 1}', fx + 7 + i * (fw - 14) / 2, rowy[5] + 3, (fw - 14) / 2, 28, t, 10, INK, 1, align='c', macro='Tap', **f)
    for i in range(12):
        add(f'fc{i + 1:02d}', fx + 4 + (i % 6) * 56, rowy[7] + (i // 6) * 31, 52, 27, r=13.5, fill='EFF0F3', line=('EFF0F3', 1), text=[('회의', 9, 0, INK)], align='c', inset=(12, 0, 0, 0), macro='Tap', **f)
        add(f'fd{i + 1:02d}', fx + 13 + (i % 6) * 56, rowy[7] + 10 + (i // 6) * 31, 7, 7, geom=preset('ellipse'), fill=ACCENT, macro='Tap', **f)

    def steps(key, x, y):
        for j, t in enumerate(('left', 'right')):
            add(f'{key}{j + 1}', x + j * 26, y, 24, 20, r=10, fill='EFF0F3', macro='Tap', **f)
            ic(f'{key}{j + 1}i', t, x + j * 26 + 5, y + 3, 14, INK2, 2.4, macro='Tap', **f)
    label('fl1', fx + 6, rowy[9] + 1, 60, 18, '시작', 9, MUTED, 1, **f)
    steps('fs', fx + 42, rowy[9] + 1)
    steps('fu', fx + 194, rowy[9] + 1)
    add('fcmore', fx + 280, rowy[7] + 31, 56, 27, r=13.5, fill=WHITE, line=('DADCE3', 1), text=[('더 보기', 9, 1, INK)], align='c', macro='Tap', **f)
    label('fall', fx + 252, rowy[9] + 1, 46, 20, '종일', 9.5, INK, 1, align='r', macro='Tap', **f)
    add('fallp', fx + 302, rowy[9] + 1, 34, 20, r=10, fill='D9DADF', macro='Tap', **f)
    add('fallk', fx + 304, rowy[9] + 3, 16, 16, geom=preset('ellipse'), fill=WHITE, shadow=(3, 1, '000000', .25), macro='Tap', **f)
    label('fl2', fx + 6, rowy[11] - 1, 130, 18, '끝', 9, MUTED, 1, **f)
    steps('fe', fx + 42, rowy[11] - 1)
    steps('fv', fx + 194, rowy[11] - 1)
    label('flen', fx + 250, rowy[11] - 1, 86, 20, '1시간', 9.5, ACCENT_INK, 1, align='r', role='ink', **f)
    label('fl3', fx + 6, rowy[13], 200, 18, '반복', 9, MUTED, 1, **f)
    for i, t in enumerate(('안 함', '매일', '평일', '매주', '격주', '매월', '매월 요일', '매년')):
        add(f'fr{i + 1}', fx + 4 + (i % 4) * 83.5, rowy[14] + (i // 4) * 30, 80, 26, r=13, fill='EFF0F3', line=('EFF0F3', 1), text=[(t, 9, 0, INK)], align='c', macro='Tap', **f)
    for i in range(7):
        add(f'fw{i + 1}', fx + 4 + i * 34, rowy[16] + 2, 29, 27, r=13.5, fill='EFF0F3', line=('EFF0F3', 1), text=[('월화수목금토일'[i], 9, 0, INK)], align='c', macro='Tap', **f)
    label('fl4', fx + 190 + 6, rowy[17] - 1, 140, 18, '언제까지', 9, MUTED, 1, **f)
    label('frep', fx + 6, rowy[17] + 18, 182, 40, '매주 화요일', 9.5, ACCENT_INK, 1, wrap=True, role='ink', **f)
    label('fuph', fx + 203, rowy[18] + 8, 120, 26, '계속', 10, '8A8A8E', macro='Tap', **f)
    label('fl5', fx + 6, rowy[19] - 1, 60, 18, '장소', 9, MUTED, 1, **f)
    label('fl6', fx + 6, rowy[21] - 1, 60, 18, '메모', 9, MUTED, 1, **f)
    add('fsave', fx + 4, rowy[24] - 1, 230, 42, r=21, fill=ACCENT, line=((WHITE, .35), .75), shadow=(10, 4, '0F172A', .18), text=[('저장', 11.5, 1, WHITE)], align='c', macro='Tap', role='fill', **f)
    add('fdel', fx + 244, rowy[24] - 1, 92, 42, r=21, fill='FBE9EA', text=[('지우기', 10.5, 1, DANGER)], align='c', macro='Tap', **f)

    # 되풀이 일정 — 어디까지 바꿀지
    z = dict(group='scope', hidden=True, prints=False, pin='P')
    add('zcard', PX + 1, y0 + 1, PW - 2, y1 - y0 - 2, r=21, fill=WHITE, macro='Tap', **z)
    label('zt', PX + 24, y0 + 150, PW - 48, 26, '어디까지 바꿀까요?', 13, INK, 1, align='c', **z)
    label('zs', PX + 24, y0 + 180, PW - 48, 40, '되풀이하는 일정이에요', 9.5, MUTED, 0, align='c', wrap=True, **z)
    for i, t in enumerate(('이 일정만', '이 날부터', '모두', '그만두기')):
        add(f'z{i + 1}', PX + 36, y0 + 236 + i * 54, PW - 72, 44, r=22, fill='EFF0F3' if i < 3 else (WHITE, 0), text=[(t, 11, 1, INK if i < 3 else MUTED)], align='c', macro='Tap', **z)

    # ── 띠 · 알림 ──
    b = dict(group='banner', hidden=True, prints=False)
    add('nbar', LX, 120, LW, 36, r=18, fill='E6EFFB', text=[('지금 보이는 것은 예시예요', 9.5, 1, INK2)], inset=(16, 0, 150, 0), pin='W', **b)
    add('nbtn', LX + LW - 132, 124, 126, 28, r=14, fill=DROP, line=((WHITE, .9), .75), shadow=LIFT, text=[('비우고 시작하기', 9.5, 1, ACCENT_INK)], align='c', macro='Tap', pin='R', role='ink', **b)
    t = dict(group='toast', hidden=True, prints=False)
    add('tbox', LX + 270, H - 74, 460, 42, r=21, fill={'stops': [(0, WHITE), (100, 'F4F6FA')], 'angle': 90}, line=('E1E4EB', .75), shadow=(22, 8, '0F172A', .22), text=[('12월 31일 목요일에 적었어요', 10, 1, INK)], inset=(20, 0, 90, 0), macro='Tap', pin='C', **t)
    label('tact', LX + 640, H - 74, 84, 42, '되돌리기', 10, ACCENT_INK, 1, align='c', macro='Tap', pin='C', role='ink', **t)

    # ── 매크로가 꺼져 있을 때 ── 처음 받은 파일은 이 카드가 덮고 있고, 매크로가 켜지면 스스로 걷힌다
    v = dict(group='cover', prints=False)
    add('v0', 0, 0, W + 600, H + 2, fill={'stops': [(0, 'F8F9FB'), (52, 'F2F3F7'), (100, 'EAECF1')], 'angle': 90}, **v)
    add('v1', 340, 96, 760, 584, r=34, fill={'stops': [(0, 'F9D2A2'), (32, 'FAE6CE'), (62, 'D3E6FA'), (100, 'B3D5F8')], 'angle': 24}, shadow=(36, 14, '0F172A', .16), **v)
    add('v2', 340, 96, 760, 584, r=34, fill={'stops': [(0, ('C9D8E6', 0)), (45, ('C9DDE0', .15)), (100, ('BFE0C6', .92))], 'angle': 90}, **v)
    add('v3', 360, 116, 720, 544, r=24, fill={'stops': [(0, (WHITE, .88)), (50, (WHITE, .78)), (100, (WHITE, .84))], 'angle': 90}, line=((WHITE, .95), 1), **v)
    add('v4', 408, 160, 64, 64, r=15, fill={'stops': [(0, '6DB7FF'), (100, '0064D2')], 'angle': 90}, **v)
    ic('v5', 'month', 419, 171, 42, WHITE, 1.7, **v)
    label('v6', 492, 160, 540, 36, '업무 캘린더', 21, INK, 1, **v)
    label('v7', 493, 198, 540, 22, '회사 업무 스케줄 · 엑셀 매크로판', 10.5, MUTED, 0, **v)
    label('v8', 408, 258, 620, 28, '매크로를 켜면 달력이 나옵니다', 15, INK, 1, **v)
    steps_ = (('1', '위쪽 노란 줄의 [콘텐츠 사용]을 누르세요.', '한 번만 누르면 다음부터는 바로 열립니다.'),
              ('2', '빨간 줄로 ‘차단’이 보이면, 파일을 닫고 파일을 오른쪽 단추로 눌러 [속성]을 여세요.', '[일반] 맨 아래의 ‘차단 해제’에 표시하고 [확인] → 다시 엽니다.'),
              ('3', '노란 줄도 빨간 줄도 없으면', '[파일] → [옵션] → [보안 센터] → [보안 센터 설정] → [매크로 설정]에서 ‘알림을 표시하고 매크로 사용 안 함’을 고르고 다시 엽니다.'))
    for i, (n, t1, t2) in enumerate(steps_):
        y = 306 + i * 84
        add(f'v9{i}', 408, y, 34, 34, geom=preset('ellipse'), fill=ACCENT, text=[(n, 12, 1, WHITE)], align='c', **v)
        label(f'va{i}', 458, y - 3, 590, 22, t1, 11, INK, 1, **v)
        label(f'vb{i}', 458, y + 20, 590, 40, t2, 9.5, MUTED, 0, wrap=True, anchor='t', **v)
    label('vc', 408, 572, 640, 56, '적은 일정은 이 파일 안에만 저장되고 밖으로 보내지지 않습니다. 회사에서 매크로를 막아 두었다면 보안 담당자에게 허용을 요청해야 합니다.', 9.5, MUTED, 0, wrap=True, **v)
    return s


def _turned(rot):
    """corner()를 90도씩 돌린 것"""
    k, n = 1 - 0.5523, 1000
    c = int(n * k)
    pts = {1: [(n, 0), (n, n), (n, c), (n - c, 0), (0, 0)], 2: [(n, n), (0, n), (n - c, n), (n, n - c), (n, 0)], 3: [(0, n), (0, 0), (0, n - c), (c, n), (n, n)]}[rot]

    def pt(p):
        return f'<a:pt x="{p[0]}" y="{p[1]}"/>'
    return ('<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>'
            f'<a:path w="{n}" h="{n}"><a:moveTo>{pt(pts[0])}</a:moveTo><a:lnTo>{pt(pts[1])}</a:lnTo><a:cubicBezTo>{pt(pts[2])}{pt(pts[3])}{pt(pts[4])}</a:cubicBezTo><a:close/></a:path></a:pathLst></a:custGeom>')
