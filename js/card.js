/* IronCard — 운동일지 카드 그리기 (캔버스 → 배경이 투명한 PNG). 미리보기와 복사되는 그림이 이 함수 하나에서 나온다.
     IronCard.render(log, { accent:'blue'|'green', tone:'light'|'dark', opacity:0~1, opacityMode:'bg'|'all', scale:3 }) → canvas
   활자의 위계가 일을 한다: 아주 큰 날짜 숫자 → 제목 · 위치 → 큰 수치 둘 → 가지런한 운동 표.
   포인트 색은 머리글 'WORKOUT LOG' · 날짜의 점 · 위치 핀에만. 나머지는 무채색 · 0.5px 선 · 여백.
   사파리에는 ctx.filter가 없고 letterSpacing · roundRect도 늦게 들어와서, 없을 때의 길을 따로 둔다. */
(function (root) {
  'use strict';

  /* ── 토큰 ─────────────────────────────────────────────────────────── */
  var CARD_W = 360, RADIUS = 22, PAD = 24, INNER = CARD_W - PAD * 2;
  var MARGIN = { x: 16, top: 6, bottom: 38 };            // 바깥 여백 = 그림자가 번지는 만큼만
  var FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Segoe UI", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
  var DATE_SIZE = 84, DATE_MIN = 56, SIDE_GAP = 14;      // 날짜 숫자 · 옆 글씨와의 틈
  var DOT_R = 0.1, DOT_GAP = 0.06;                       // 날짜의 점 (em) — 반지름 · 앞뒤 숫자와의 틈
  var DOT_TUCK = { before: { '7': 0.13 }, after: { '1': 0.09 } };   // 밑줄 근처가 빈 숫자(7의 발 · 1의 깃) 쪽으로는 점을 당긴다
  var HERO_SIZE = 32, HERO_MIN = 18, HERO_GUTTER = 32;   // 큰 수치 둘 · 사이 틈 (가운데에 세로선)
  var SECTION_GAP = 17;                                  // 선과 내용 사이
  var ROW_LH = 21, ROW_PAD = 8, COL_GAP = 12, NAME_GAP = 16, NAME_LINES = 3;
  var MAX_AREA = 16e6, MAX_SIDE = 16000;                  // 아이폰 사파리(17 이하)의 캔버스 한도 4096×4096 — 넘으면 오류 없이 하얗게 비므로 배율을 낮춘다
  var UNITS = { kg: 'kg', reps: '회', sets: '세트' };

  var TONES = {
    light: {
      ink: { main: '#1D1D1F', sub: '#6E6E73', hint: '#7C7C80' },
      line: { rgb: '60,60,67', row: 0.13, section: 0.26 },                // 0.5px 선 — 줄 사이는 옅게 · 구역 사이는 조금 진하게
      accent: { blue: { text: '#0066CC', mark: '#0071E3' }, green: { text: '#047857', mark: '#07835A' } },
      face: [[0, '#FFFFFF'], [0.48, '#F1F3F7'], [1, '#FAFBFD']],        // 위 · 아래가 밝고 가운데는 옅은 쿨 그레이
      sheen: [0.28, 0.14],
      rim: [[0, 0.95], [0.45, 0.3], [1, 0.6]],
      ring: 'rgba(0,0,0,.06)',
      shadows: [{ y: 8, blur: 20, spread: -8, rgb: '15,23,42', a: 0.14 }, { y: 22, blur: 40, spread: -24, rgb: '15,23,42', a: 0.2 }],
      halo: { rgb: '255,255,255', a: 0.9 },
      dateWeight: 800, dateTrack: -0.035
    },
    dark: {
      ink: { main: '#F5F5F7', sub: '#A1A1A6', hint: '#8E8E93' },
      line: { rgb: '235,235,245', row: 0.13, section: 0.28 },
      accent: { blue: { text: '#4DA3FF', mark: '#4DA3FF' }, green: { text: '#34D399', mark: '#34D399' } },
      face: [[0, '#2F2F33'], [0.38, '#1E1E20'], [1, '#161618']],        // 위에서 빛을 받는 어두운 유리
      sheen: [0.07, 0.02],
      rim: [[0, 0.24], [0.3, 0.06], [1, 0.06]],                         // 가장자리 빛은 위쪽만
      ring: 'rgba(0,0,0,.4)',
      shadows: [{ y: 8, blur: 20, spread: -8, rgb: '0,0,0', a: 0.3 }, { y: 22, blur: 40, spread: -24, rgb: '0,0,0', a: 0.42 }],
      halo: { rgb: '0,0,0', a: 0.8 },
      dateWeight: 700, dateTrack: -0.03                                 // 흰 글자는 번져 보이니 한 단계 가늘게 · 덜 좁게
    }
  };

  function type(weight, size, track) {
    return { font: weight + ' ' + size + 'px ' + FONT, size: size, ls: (track || 0) * size };
  }
  var T = {
    kicker: type(700, 11, 0.16), meta: type(600, 11, 0.01),
    weekday: type(700, 17, -0.01), year: type(600, 13, 0.03), title: type(700, 20, -0.02), place: type(600, 14, -0.005),
    heroUnit: type(600, 13), label: type(600, 11, 0.02),
    name: type(600, 15), num: type(700, 15), unit: type(600, 11)
  };

  /* ── 재기 ─────────────────────────────────────────────────────────── */
  var HAS_LS = typeof CanvasRenderingContext2D !== 'undefined' && 'letterSpacing' in CanvasRenderingContext2D.prototype;
  var mctx = null;
  function measure(s, st) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = st.font;
    return mctx.measureText(s);
  }
  function chars(s) { return Array.from ? Array.from(s) : s.split(''); }
  /* 자간을 넣은 너비 (마지막 글자 뒤의 자간은 세지 않는다) */
  function textWidth(s, st) {
    if (!st.ls) return measure(s, st).width;
    var cs = chars(s), w = 0;
    if (HAS_LS) w = measure(s, st).width;
    else cs.forEach(function (c) { w += measure(c, st).width; });
    return w + st.ls * (cs.length - 1);
  }
  function inkAscent(s, st) { return measure(s, st).actualBoundingBoxAscent || st.size * 0.74; }
  /* 글자 잉크의 왼쪽 · 오른쪽 끝 (원점에서) — 큰 숫자를 글자 틀이 아니라 보이는 획에 맞춰 놓는다 */
  function inkLeft(s, st) { return -(measure(chars(s)[0], st).actualBoundingBoxLeft || 0); }
  function inkRight(s, st) {
    var cs = chars(s), m = measure(cs.pop(), st);
    return (cs.length ? textWidth(cs.join(''), st) + st.ls : 0) + (m.actualBoundingBoxRight || m.width);
  }

  function ellipsize(s, st, maxW) {
    if (textWidth(s, st) <= maxW) return s;
    var cs = chars(s);
    while (cs.length > 1 && textWidth(cs.join('') + '…', st) > maxW) cs.pop();
    return cs.join('').replace(/[\s·,(\-]+$/, '') + '…';
  }
  /* 한 줄에 들어가는 글자 수 — 띄어쓰기에서 끊고, 낱말 하나가 줄보다 길면 글자에서 끊는다 */
  function breakIndex(cs, st, maxW) {
    var fit = 1, space = 0;
    for (var i = 1; i <= cs.length; i++) {
      if (textWidth(cs.slice(0, i).join(''), st) > maxW) break;
      fit = i;
      if (i === cs.length || cs[i] === ' ') space = i;
    }
    return space || fit;
  }
  /* 최대 maxLines줄 — 마지막 줄에 다 못 들어가면 말줄임 */
  function wrapLines(s, st, maxW, maxLines) {
    var rest = chars(s.replace(/\s+/g, ' ').trim()), lines = [];
    while (rest.length) {
      if (lines.length === maxLines - 1) { lines.push(ellipsize(rest.join(''), st, maxW)); break; }
      var cut = breakIndex(rest, st, maxW);
      lines.push(rest.slice(0, cut).join(''));
      rest = rest.slice(rest[cut] === ' ' ? cut + 1 : cut);
    }
    return lines;
  }

  /* ── 그릴 것 목록 (레이아웃이 만들고, 그리기가 읽는다) ─────────────── */
  function textOp(s, x, y, st, color, align) {
    return { s: s, x: align === 'right' ? x - textWidth(s, st) : x, y: y, st: st, color: color };
  }
  function ruleOp(x, y, w, h, color) { return { rule: true, x: x, y: y, w: w, h: h, color: color }; }
  function dotOp(x, y, r, color) { return { dot: true, x: x, y: y, r: r, color: color }; }
  function pinOp(x, y, size, color) { return { pin: true, x: x, y: y, size: size, color: color }; }

  /* 크기가 다른 글자를 한 줄로 이은 것 (큰 숫자 + 작은 단위) */
  function makeRun(pieces) {
    var w = 0;
    pieces.forEach(function (p) { p.dx = w + (p.gap || 0); w = p.dx + textWidth(p.s, p.st); });
    return { pieces: pieces, w: w };
  }
  function putRun(ops, run, x, y, alignRight) {
    var x0 = alignRight ? x - run.w : x;
    run.pieces.forEach(function (p) { ops.push(textOp(p.s, x0 + p.dx, y, p.st, p.color)); });
  }
  /* '1시간 15분' · '5,931kg' → 숫자는 크게, 단위는 작게 */
  function valueRun(str, numSt, unitSt, numColor, unitColor) {
    var pieces = [], re = /([\d.,]+)|(\s+)|([^\d\s]+)/g, m, spaced = false;
    while ((m = re.exec(str))) {
      if (m[2]) { spaced = true; continue; }
      pieces.push({ s: m[0], st: m[1] ? numSt : unitSt, color: m[1] ? numColor : unitColor,
        gap: !pieces.length ? 0 : spaced ? numSt.size * 0.24 : numSt.size * 0.06 });
      spaced = false;
    }
    return makeRun(pieces);
  }

  /* ── 레이아웃: 재기만 한다 → { ops, height } ─────────────────────── */
  /* 수치 넷 가운데 있는 것만, 앞의 둘이 큰 수치가 되고 나머지는 머리글 오른쪽의 작은 글씨로 간다 */
  function figures(log, F) {
    var st = F.stats(log), dur = F.duration(log.minutes), out = [];
    if (dur) out.push({ label: '운동 시간', value: dur });
    if (st.volume > 0) out.push({ label: '총 볼륨', value: F.num(st.volume) + 'kg' });
    if (st.sets > 0) out.push({ label: '총 세트', value: F.num(st.sets) + '세트' });
    if (st.exercises > 0) out.push({ label: '운동 종목', value: F.num(st.exercises) + '종목' });
    return out;
  }

  /* 날짜 '12.29' — 숫자 두 덩어리와 그 사이의 점. 점은 글꼴의 마침표 대신 동그라미를 직접 놓아
     어떤 숫자 사이에서도 · 어떤 글꼴에서도 앞뒤 틈이 같다 */
  function dateLockup(str, st) {
    var r = st.size * DOT_R, gap = st.size * DOT_GAP, x = 0, items = [];
    str.split('.').forEach(function (part, i, all) {
      if (i) {
        x -= st.size * (DOT_TUCK.before[all[i - 1].slice(-1)] || 0);
        items.push({ dot: true, x: x + gap + r, r: r });
        x += (gap + r) * 2 - st.size * (DOT_TUCK.after[part.charAt(0)] || 0);
      }
      if (!part) return;
      var origin = x - inkLeft(part, st);
      items.push({ s: part, x: origin });
      x = origin + inkRight(part, st);
    });
    return { items: items, w: x };
  }

  function layoutHeader(ops, log, th, F, rest) {
    var ink = th.ink, d = F.dateParts(log.date), title = String(log.title || '').trim(), place = String(log.place || '').trim();
    var y = PAD + 9;
    ops.push(textOp('WORKOUT LOG', PAD, y, T.kicker, th.accent.text));
    if (rest.length) {
      ops.push(textOp(rest.map(function (f) { return f.value; }).reverse().join(' · '), PAD + INNER, y, T.meta, ink.hint, 'right'));
    }
    // 날짜 숫자 — 옆 글씨(요일 · 연도)까지 한 줄에 들어갈 때까지만 줄인다
    var str = d ? d.mdDot : '--.--', side = d ? [d.dowLong, String(d.y)] : null;
    var sideW = side ? SIDE_GAP + Math.max(textWidth(side[0], T.weekday), textWidth(side[1], T.year)) : 0;
    var size = DATE_SIZE + 2, st, lock;
    do { size -= 2; st = type(th.dateWeight, size, th.dateTrack); lock = dateLockup(str, st); } while (lock.w + sideW > INNER && size > DATE_MIN);
    y += 17 + inkAscent('0', st);
    lock.items.forEach(function (it) {                                // 점만 포인트 색 · 둥근 꼴이라 밑줄 아래로 살짝 내린다
      ops.push(it.dot ? dotOp(PAD + it.x, y - it.r + st.size * 0.01, it.r, th.accent.mark) : textOp(it.s, PAD + it.x, y, st, ink.main));
    });
    if (side) {                                                       // 숫자 바로 옆, 밑줄에 앉힌 두 줄 — 요일 위 · 연도 아래
      var sx = PAD + lock.w + SIDE_GAP;
      ops.push(textOp(side[0], sx, y - 19, T.weekday, ink.main));
      ops.push(textOp(side[1], sx, y, T.year, ink.hint));
    }
    if (title) wrapLines(title, T.title, INNER, 2).forEach(function (line, n) { y += n ? 25 : 31; ops.push(textOp(line, PAD, y, T.title, ink.main)); });
    if (place) {                                                      // 운동한 곳 — 작은 핀 + 이름 (적었을 때만)
      y += title ? 23 : 28;
      ops.push(pinOp(PAD - 1.5, y - 12.2, 15, th.accent.mark));
      wrapLines(place, T.place, INNER - 16, 2).forEach(function (line, n) { y += n ? 19 : 0; ops.push(textOp(line, PAD + 16, y, T.place, ink.sub)); });
    }
    return y + (title || place ? 4 : 3) + SECTION_GAP;
  }

  function layoutHeroes(ops, y, heroes, th) {
    if (!heroes.length) return y;
    var ink = th.ink, two = heroes.length > 1, colW = two ? (INNER - HERO_GUTTER) / 2 : INNER;
    var size = HERO_SIZE + 2, runs, fits = function (run) { return run.w <= colW; };
    do {                                                              // 둘 다 칸에 들어가는 가장 큰 크기 — 두 수치는 언제나 같은 크기
      size -= 2;
      runs = heroes.map(function (h) { return valueRun(h.value, type(700, size, -0.02), T.heroUnit, ink.main, ink.sub); });
    } while (!runs.every(fits) && size > HERO_MIN);
    ops.push(ruleOp(PAD, y, INNER, 0, th.ruleStrong));
    heroes.forEach(function (h, i) {
      var x = PAD + i * (colW + HERO_GUTTER), first = runs[i].pieces[0];
      putRun(ops, runs[i], x - inkLeft(first.s, first.st), y + SECTION_GAP + 24);
      ops.push(textOp(h.label, x, y + SECTION_GAP + 43, T.label, ink.sub));
    });
    if (two) ops.push(ruleOp(PAD + colW + HERO_GUTTER / 2, y + SECTION_GAP, 0, 46, th.rule));
    return y + SECTION_GAP + 46 + SECTION_GAP;
  }

  function layoutList(ops, y, exs, th, F) {
    if (!exs.length) return y;
    var ink = th.ink, colW = { kg: 0, reps: 0, sets: 0 }, right = {}, edge = PAD + INNER;
    // 1) 칸 너비는 내용에서 잰다 — 숫자 + 단위를 한 덩어리로 오른쪽 맞춤
    var blocks = exs.map(function (ex) {
      return { name: ex.name, rows: ex.rows.map(function (r) {
        var p = F.rowParts(r), cells = {};
        Object.keys(UNITS).forEach(function (k) {
          if (!p[k]) return;
          cells[k] = makeRun([{ s: p[k], st: T.num, color: ink.main }, { s: UNITS[k], st: T.unit, color: ink.sub, gap: 1.5 }]);
          colW[k] = Math.max(colW[k], cells[k].w);
        });
        return cells;
      }) };
    });
    ['sets', 'reps', 'kg'].forEach(function (k) { if (colW[k]) { right[k] = edge; edge -= colW[k] + COL_GAP; } });
    var nameW = Math.max(24, (edge < PAD + INNER ? edge + COL_GAP - NAME_GAP : edge) - PAD);
    // 2) 운동마다 한 덩어리 — 이름은 한 번, 줄이 여럿이면 숫자만 아래로 쌓는다
    ops.push(ruleOp(PAD, y, INNER, 0, th.ruleStrong));
    blocks.forEach(function (b, i) {
      if (i) ops.push(ruleOp(PAD, y, INNER, 0, th.rule));
      var lines = wrapLines(b.name, T.name, nameW, NAME_LINES), base = y + ROW_PAD + 15.5;
      lines.forEach(function (line, n) { ops.push(textOp(line, PAD, base + n * ROW_LH, T.name, ink.main)); });
      b.rows.forEach(function (cells, n) {
        Object.keys(cells).forEach(function (k) { putRun(ops, cells[k], right[k], base + n * ROW_LH, true); });
      });
      y += ROW_PAD * 2 + ROW_LH * Math.max(lines.length, b.rows.length, 1);
    });
    return y - ROW_PAD - 2.5 + SECTION_GAP;
  }

  function layout(log, th) {
    var F = root.IronFmt, ops = [], figs = figures(log, F);
    var y = layoutHeader(ops, log, th, F, figs.slice(2));
    y = layoutHeroes(ops, y, figs.slice(0, 2), th);
    y = layoutList(ops, y, F.visibleExercises(log), th, F);
    return { ops: ops, height: Math.ceil(y - SECTION_GAP + PAD) };   // 섹션은 '글자 끝 + SECTION_GAP'을 돌려준다
  }

  /* ── 그리기 ───────────────────────────────────────────────────────── */
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function rgba(rgb, a) { return 'rgba(' + rgb + ',' + Math.round(a * 1000) / 1000 + ')'; }
  function white(a) { return rgba('255,255,255', a); }
  function mixHex(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), out = 0;
    [16, 8, 0].forEach(function (sh) { var ca = (pa >> sh) & 255, cb = (pb >> sh) & 255; out |= Math.round(ca + (cb - ca) * t) << sh; });
    return '#' + ('000000' + out.toString(16)).slice(-6);
  }
  function verticalGradient(ctx, h, stops, toColor) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(function (s) { g.addColorStop(s[0], toColor ? toColor(s[1]) : s[1]); });
    return g;
  }
  /* 비스듬한 빛 — CSS linear-gradient(112deg, …)와 같은 방향 · 길이 */
  function sheenGradient(ctx, w, h, a) {
    var rad = 112 * Math.PI / 180, dx = Math.sin(rad), dy = -Math.cos(rad);
    var half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = w / 2, cy = h / 2;
    var g = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
    g.addColorStop(0, white(a[0])); g.addColorStop(0.22, white(0)); g.addColorStop(0.78, white(0)); g.addColorStop(1, white(a[1]));
    return g;
  }

  /* 카드 면 — 그림자 · 유리 칠 · 빛. alpha(불투명도)만큼 옅어진다 */
  function paintCard(ctx, h, th, alpha, scale) {
    var glow = Math.sqrt(alpha);                       // 가장자리 빛은 면보다 천천히 사라져 낮은 불투명도에서도 판의 윤곽이 남는다
    th.shadows.forEach(function (s) {                  // 그림자: 안쪽으로 줄인 판이 드리운다 (값은 변환을 타지 않아 scale을 곱한다)
      ctx.save();
      ctx.shadowColor = rgba(s.rgb, s.a * alpha);
      ctx.shadowBlur = s.blur * scale; ctx.shadowOffsetY = s.y * scale;
      ctx.fillStyle = '#000';
      roundRectPath(ctx, -s.spread, -s.spread, CARD_W + s.spread * 2, h + s.spread * 2, RADIUS + s.spread);
      ctx.fill();
      ctx.restore();
    });
    ctx.save();                                        // 카드 자리는 도려낸다 — CSS box-shadow처럼 그림자는 바깥에만
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    roundRectPath(ctx, 0, 0, CARD_W, h, RADIUS); ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, 0, 0, CARD_W, h, RADIUS); ctx.clip();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = verticalGradient(ctx, h, th.face); ctx.fillRect(0, 0, CARD_W, h);
    ctx.globalAlpha = glow;
    ctx.fillStyle = sheenGradient(ctx, CARD_W, h, th.sheen); ctx.fillRect(0, 0, CARD_W, h);
    ctx.strokeStyle = verticalGradient(ctx, h, th.rim, white); ctx.lineWidth = 2;   // 바깥 절반은 잘려 1px 띠가 된다
    roundRectPath(ctx, 0, 0, CARD_W, h, RADIUS); ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha; ctx.strokeStyle = th.ring; ctx.lineWidth = 0.5;
    roundRectPath(ctx, -0.25, -0.25, CARD_W + 0.5, h + 0.5, RADIUS + 0.25); ctx.stroke();
    ctx.restore();
  }

  function drawText(ctx, op) {
    var st = op.st, x = op.x;
    ctx.font = st.font; ctx.fillStyle = op.color;
    if (!st.ls) { ctx.fillText(op.s, x, op.y); return; }
    if (HAS_LS) { ctx.letterSpacing = st.ls + 'px'; ctx.fillText(op.s, x, op.y); ctx.letterSpacing = '0px'; return; }
    chars(op.s).forEach(function (c) { ctx.fillText(c, x, op.y); x += ctx.measureText(c).width + st.ls; });   // 자간 대체: 한 글자씩
  }
  function drawDot(ctx, op) {
    ctx.fillStyle = op.color;
    ctx.beginPath(); ctx.arc(op.x, op.y, op.r, 0, Math.PI * 2); ctx.fill();
  }
  /* 위치 핀 — 24칸 그림을 size로 줄여 그린다 (가운데 구멍은 evenodd로 뚫는다) */
  function drawPin(ctx, op) {
    ctx.save();
    ctx.translate(op.x, op.y); ctx.scale(op.size / 24, op.size / 24);
    ctx.fillStyle = op.color;
    ctx.beginPath();
    ctx.moveTo(12, 22.4);
    ctx.bezierCurveTo(8.2, 18, 4.6, 14, 4.6, 9.6);
    ctx.arc(12, 9.6, 7.4, Math.PI, 0);
    ctx.bezierCurveTo(19.4, 14, 15.8, 18, 12, 22.4);
    ctx.closePath();
    ctx.moveTo(14.8, 9.6); ctx.arc(12, 9.6, 2.8, 0, Math.PI * 2);
    ctx.fill('evenodd');
    ctx.restore();
  }
  function drawRule(ctx, op, scale) {
    var t = Math.max(1, Math.round(0.5 * scale)) / scale;                      // 0.5px 선을 기기 픽셀에 맞춘다
    var snap = function (v, m) { return Math.round((v + m) * scale) / scale - m; };
    ctx.fillStyle = op.color;
    ctx.fillRect(snap(op.x, MARGIN.x), snap(op.y, MARGIN.top), op.w || t, op.h || t);
  }
  /* 글자 · 선 — 언제나 또렷하게. 면이 옅어질수록 작은 글자 뒤에 아주 옅은 빛(어두운 카드는 그늘)을 깐다 */
  function paintInk(ctx, ops, th, scale) {
    var fade = th.fade;
    if (fade > 0) {
      ctx.save();
      ctx.shadowColor = rgba(th.halo.rgb, th.halo.a);
      ops.forEach(function (op) {
        if (!op.st) return;
        var small = Math.max(0.2, Math.min(1, (34 - op.st.size) / 16));        // 큰 글자는 빛이 거의 필요 없다
        ctx.globalAlpha = Math.min(1, fade * 1.25) * small;                    // 면이 옅어지는 만큼 서서히 — 100% 근처에서 글자 굵기가 튀지 않는다
        ctx.shadowBlur = Math.max(2.5, Math.min(4, op.st.size * 0.2)) * scale;
        drawText(ctx, op);
      });
      ctx.restore();
    }
    ops.forEach(function (op) { (op.rule ? drawRule : op.dot ? drawDot : op.pin ? drawPin : drawText)(ctx, op, scale); });
  }

  /* 아주 긴 일지 — 캔버스 한도를 넘지 않게 배율을 낮춘다 */
  function safeScale(plan, scale) {
    var w = CARD_W + MARGIN.x * 2, h = plan.height + MARGIN.top + MARGIN.bottom;
    return Math.min(scale, Math.sqrt(MAX_AREA / (w * h)), MAX_SIDE / h);
  }
  function paint(plan, th, scale, alpha) {
    var canvas = document.createElement('canvas');
    canvas.width = Math.round((CARD_W + MARGIN.x * 2) * scale);
    canvas.height = Math.round((plan.height + MARGIN.top + MARGIN.bottom) * scale);
    var ctx = canvas.getContext('2d');
    ctx.scale(scale, scale); ctx.translate(MARGIN.x, MARGIN.top);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    paintCard(ctx, plan.height, th, alpha, scale);
    paintInk(ctx, plan.ops, th, scale);
    return canvas;
  }
  /* opacityMode 'all' — 다 그린 것을 통째로 옅게 옮긴다 */
  function faded(src, alpha) {
    var canvas = document.createElement('canvas');
    canvas.width = src.width; canvas.height = src.height;
    var ctx = canvas.getContext('2d');
    ctx.globalAlpha = alpha; ctx.drawImage(src, 0, 0);
    return canvas;
  }

  function options(o) {
    o = o || {};
    var a = o.opacity === undefined || o.opacity === null ? 1 : +o.opacity;
    return {
      accent: o.accent === 'green' ? 'green' : 'blue',
      tone: o.tone === 'dark' ? 'dark' : 'light',
      opacity: isFinite(a) ? Math.min(1, Math.max(0, a)) : 1,
      whole: o.opacityMode === 'all',
      scale: +o.scale > 0 ? +o.scale : 3
    };
  }
  /* 톤 + 포인트 색 + 면이 옅어진 만큼의 보정 (회색 글자는 본문 색 쪽으로, 선은 조금 진하게) */
  function theme(o) {
    var tone = TONES[o.tone], th = {}, fade = o.whole ? 0 : 1 - o.opacity, lift = fade * 0.8;
    Object.keys(tone).forEach(function (k) { th[k] = tone[k]; });
    th.fade = fade;
    th.accent = tone.accent[o.accent];
    th.ink = {};
    Object.keys(tone.ink).forEach(function (k) { th.ink[k] = mixHex(tone.ink[k], tone.ink.main, lift); });
    th.rule = rgba(tone.line.rgb, tone.line.row + fade * 0.1);
    th.ruleStrong = rgba(tone.line.rgb, tone.line.section + fade * 0.1);
    return th;
  }

  function render(log, opts) {
    var o = options(opts), th = theme(o);
    var plan = layout(log || {}, th);                              // 1) 잰다 — 높이는 여기서 정해진다
    var whole = o.whole && o.opacity < 1;
    var canvas = paint(plan, th, safeScale(plan, o.scale), whole ? 1 : o.opacity);  // 2) 그린다
    if (whole) canvas = faded(canvas, o.opacity);
    canvas.cssWidth = CARD_W + MARGIN.x * 2;                       // 화면에 보일 너비 (배율과 상관없이 늘 같다)
    return canvas;
  }

  root.IronCard = { render: render };
})(typeof window !== 'undefined' ? window : globalThis);
