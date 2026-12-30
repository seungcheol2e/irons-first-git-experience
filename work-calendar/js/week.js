/* CalWeek — 주간 시간표 (하루 · 5일 · 7일). 근무 시간 앞뒤만 펼쳐 두고, 그 밖의 시간은 접어 둔다 (일정이 있으면 거기까지 보인다)
   빈 곳을 누르거나 끌면 그 시각에 새 일정 · 일정을 끌면 옮기고, 아래 끝을 끌면 길이가 바뀐다 (15분씩). 손가락으로는 빈 곳을 한 번 누르면 자리가 보이고, 그 자리를 누르면 적는다 */
(function (root) {
  'use strict';
  var doc = root.document, D = root.CalDate, M = root.CalModel, U = root.CalUI, R = root.CalRows, h = U.h;
  var SNAP = 15, LANES = 3;
  var geo = null, allOpen = false;                                                             /* geo: 그린 시간표의 치수 (지금 줄을 옮길 때 쓴다) */

  function span(c) {
    var n = c.days, from = n === 1 ? c.day : D.weekStart(c.day, n === 5 ? 1 : c.prefs.first);
    return { n: n, from: from, to: from + n - 1 };
  }

  function render(el, c) {
    var v = span(c), n = v.n, from = v.from, occs = c.occs(from, v.to), wide = root.innerWidth >= 980, i;
    var segs = []; for (i = 0; i < n; i++) segs.push(M.columns(occs, from + i));
    var wf = D.toMin(c.prefs.workFrom), wt = D.toMin(c.prefs.workTo), a = Math.floor((wf - 60) / 60) * 60, b = Math.ceil((wt + 120) / 60) * 60;
    segs.forEach(function (s) { s.forEach(function (g) { a = Math.min(a, Math.floor(g.a / 60) * 60); b = Math.max(b, Math.ceil(g.b / 60) * 60); }); });
    if (c.allHours) { a = 0; b = 1440; }
    a = Math.max(0, a); b = Math.min(1440, b);

    /* 막대 — 며칠씩 볼지 · 5일로 볼 때 가려진 주말 일정 */
    var bar = h('div', { class: 'wbar' }, [U.seg([[1, '하루'], [5, '5일'], [7, '7일']], n, c.setDays, '며칠씩 보기').el]), off = n === 5 ? c.occs(from + 5, from + 6).length : 0;
    if (off) bar.appendChild(U.btn('chip', '', '토 · 일 일정 ' + off + '개', function () { c.setDays(7); }));

    /* 머리 — 요일 · 종일 줄 */
    var head = h('div', { class: 'tt-head' }), week = D.weekStart(c.day, c.prefs.first), busy = n === 1 ? c.occs(week, week + 6) : [];
    head.appendChild(n === 1
      ? h('div', { class: 'tt-days strip' }, [h('span')].concat([0, 1, 2, 3, 4, 5, 6].map(function (k) { return dayHead(week + k, M.onDay(busy, week + k).length > 0); })))
      : h('div', { class: 'tt-days' }, [h('span')].concat(segs.map(function (s, k) { return dayHead(from + k); }))));
    var top = M.lanes(occs.filter(function (o) { return o.bar || o.todo; }), from, n), rows = 0;
    top.forEach(function (x) { rows = Math.max(rows, x.lane + 1); });
    if (rows) {
      var show = allOpen || rows <= LANES ? rows : LANES - 1, evs = h('div', { class: 'evs' }), hid = 0;
      top.forEach(function (x) {
        if (x.lane >= show) { hid += 1; return; }
        var l = x.head ? 3 : 0, r = x.tail ? 3 : 0;
        evs.appendChild(R.chip(c, x.o, (x.head ? '' : ' cut-l') + (x.tail ? '' : ' cut-r'), 'left:calc(' + x.a * 100 / n + '% + ' + l + 'px);width:calc(' + (x.b - x.a + 1) * 100 / n + '% - ' + (l + r) + 'px);top:' + x.lane * 23 + 'px', true));
      });
      var all = h('div', { class: 'tt-all', style: 'height:' + ((show + (hid ? 1 : 0)) * 23 + 5) + 'px' }, [h('small', { text: '종일' }), evs]);
      if (hid || (allOpen && rows > LANES)) evs.appendChild(U.btn('link', '', hid ? hid + '개 더 보기' : '줄이기', function () { allOpen = !allOpen; c.redraw(); }, { style: 'position:absolute;left:8px;top:' + show * 23 + 'px;padding:0;line-height:21px;pointer-events:auto' }));
      if (allOpen && rows > LANES) all.style.height = ((show + 1) * 23 + 5) + 'px';
      head.appendChild(all);
    }

    var hours = (b - a) / 60, hh = 52, up = a > 0 || c.allHours ? U.btn('tt-fold up', c.allHours ? 'down' : 'up', c.allHours ? '근무 시간만 보기' : '0 – ' + a / 60 + '시', c.foldHours) : null;
    var tt = h('div', { class: 'card tt', style: '--n:' + n + ';--rows:' + hours }, [head, up, b < 1440 ? U.btn('tt-fold dn', 'down', b / 60 + ' – 24시', c.foldHours) : null]);
    el.textContent = ''; el.appendChild(bar); el.appendChild(tt);
    if (wide) hh = Math.max(44, Math.min(80, Math.floor((root.innerHeight - 24 - 76 - (c.tight ? 54 : 0) - bar.offsetHeight - 12 - tt.offsetHeight) / hours)));   /* 넓은 화면에서는 한눈에 다 들어오게 */
    tt.style.setProperty('--hh', hh + 'px');
    var body = h('div', { class: 'tt-body' }), gut = h('div', { class: 'tt-h', 'aria-hidden': 'true' }), cols = [], t;
    for (t = a + 60; t < b; t += 60) gut.appendChild(h('span', { style: 'top:' + (t - a) / 60 * hh + 'px', text: D.pad(t / 60) + ':00' }));
    body.appendChild(gut);
    for (i = 0; i < n; i++) cols.push(body.appendChild(column(i)));
    tt.insertBefore(body, tt.querySelector('.tt-fold.dn'));
    geo = { a: a, b: b, hh: hh, from: from, n: n, gut: gut, cols: cols };
    now(c);

    function dayHead(d, dot) {
      var q = D.parts(d), hol = D.holiday(d);
      return h('button', { type: 'button', class: 'tt-d' + (d === c.today ? ' today' : '') + (d === c.day ? ' sel' : '') + (D.isRed(d) ? ' red' : D.dow(d) === 6 ? ' sat' : ''), 'aria-label': D.mdw(d) + (hol ? ', ' + hol : ''), 'aria-pressed': d === c.day ? 'true' : 'false', 'data-n': d, onclick: function () { c.select(d); } },
        [h('span', { text: D.DOW[D.dow(d)] }), h('b', { text: String(q.d) }), hol && n > 1 && el.clientWidth > 520 ? h('small', { text: hol }) : dot ? h('i', { class: 'dot', style: '--c:var(--ar);width:4px;height:4px' }) : null]);
    }
    function shade(x, y) { x = Math.max(a, x); y = Math.min(b, y); return y > x ? h('i', { class: 'off', style: 'top:' + (x - a) / 60 * hh + 'px;height:' + (y - x) / 60 * hh + 'px' }) : null; }
    function column(k) {
      var d = from + k, col = h('div', { class: 'tt-c', 'data-n': d }, D.isOff(d) ? [shade(0, 1440)] : [shade(0, wf), shade(wt, 1440)]);
      segs[k].forEach(function (g) { col.appendChild(block(g, d)); });
      col.addEventListener('pointerdown', function (e) { if (e.target === col || e.target.className === 'off') draw(e, col, d); });
      return col;
    }
    function block(g, d) {
      var o = g.o, px = Math.max((g.b - g.a) / 60 * hh, 22), low = px < 40;
      var el2 = h('button', { type: 'button', class: 'blk' + (low ? ' low' : '') + (R.isPast(c, o) ? ' past' : ''), 'data-id': o.id, 'aria-label': R.say(c, o),
        style: R.tint(c, o.it) + ';top:' + ((g.a - a) / 60 * hh + 1) + 'px;height:' + (px - 2) + 'px;left:calc(' + g.col / g.cols * 100 + '% + 2px);width:calc(' + g.wide / g.cols * 100 + '% - 5px);--l:' + Math.max(1, Math.floor((px - 24) / 16)),
        onclick: function () { c.open(o); } }, [h('b', { text: R.name(o) }), h('time', { text: low ? o.it.start : o.it.start + ' – ' + o.it.end }), px >= 62 && o.it.place ? h('small', { text: o.it.place }) : null, o.s === d && o.e === d ? h('i', { class: 'grip' }) : null]);
      if (o.s === d) el2.addEventListener('pointerdown', function (e) { grab(e, el2, o); });
      return el2;
    }

    function minute(col, y) { return a + (y - col.getBoundingClientRect().top) / hh * 60; }
    function snap(m, how) { return Math.min(b, Math.max(a, (how || Math.round)(m / SNAP) * SNAP)); }
    function ghost(col, x, y) {
      var g = tt.querySelector('.blk.new') || h('div', { class: 'blk new' }), px = (y - x) / 60 * hh;
      g.style.cssText = 'left:2px;width:calc(100% - 5px);top:' + ((x - a) / 60 * hh + 1) + 'px;height:' + (px - 2) + 'px'; g.classList.toggle('low', px < 40);
      g.textContent = D.toHM(x) + ' – ' + D.toHM(y); if (g.parentNode !== col) col.appendChild(g);
      return g;
    }
    /* 빈 곳 — 마우스는 누른 채 끌어서 길이까지, 손가락은 한 번 눌러 자리를 보고 한 번 더 */
    function draw(e, col, d) {
      if (e.button) return;
      var y0 = e.clientY, x0 = e.clientX, m0 = snap(minute(col, y0), Math.floor), at = Math.min(b - 60, Math.floor(m0 / 30) * 30), g = null, r = null, touch = e.pointerType === 'touch', old = tt.querySelector('.blk.new');
      if (old) old.parentNode.removeChild(old);
      function move(ev) {
        if (touch) return;
        if (!g && Math.abs(ev.clientY - y0) < 6) return;
        var m1 = snap(minute(col, ev.clientY)); r = m1 >= m0 ? [m0, Math.max(m1, m0 + SNAP)] : [m1, m0 + SNAP]; g = ghost(col, r[0], r[1]);
      }
      function end(ev) {
        listen(move, end, false);
        if (ev.type !== 'pointerup') { if (g) g.parentNode.removeChild(g); return; }
        if (touch) {
          if (Math.abs(ev.clientY - y0) + Math.abs(ev.clientX - x0) > 12 || Date.now() - c.navAt < 400) return;
          g = ghost(col, at, at + 60);
          var again = false;                                                                   /* 자리를 만든 그 손길이 바로 '누름'으로 이어지지 않게, 다시 눌렀을 때만 */
          g.addEventListener('pointerdown', function () { again = true; }); g.addEventListener('click', function () { if (again) c.create({ date: d, start: at, end: at + 60 }); });
          return;
        }
        if (!r) r = [at, at + 60];
        c.create({ date: d, start: r[0], end: r[1] }, function () { if (g && g.parentNode) g.parentNode.removeChild(g); });
      }
      listen(move, end, true);
      if (!touch) e.preventDefault();
    }
    /* 일정 — 끌어서 옮기기 · 아래 끝을 끌어서 늘리기 */
    function grab(e, blk, o) {
      if (e.pointerType === 'touch' || e.button) return;
      var x0 = e.clientX, y0 = e.clientY, len = (o.e - o.s) * 1440 + o.em - o.sm, size = e.target.classList.contains('grip'), day = o.s, sm = o.sm, em = o.sm + len, on = false, home = blk.style.cssText, col0 = blk.parentNode;
      function move(ev) {
        if (!on) { if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) return; on = true; blk.classList.add('moving'); if (!size) doc.body.classList.add('dragging'); }
        var dm = Math.round((ev.clientY - y0) / hh * 60 / SNAP) * SNAP;
        if (size) em = Math.min(b, Math.max(sm + SNAP, o.sm + len + dm));
        else {
          sm = Math.max(a, Math.min(Math.max(a, b - len), o.sm + dm)); em = sm + len;
          cols.forEach(function (col, k) { var r = col.getBoundingClientRect(); if (ev.clientX >= r.left && ev.clientX < r.right) { day = from + k; if (blk.parentNode !== col) col.appendChild(blk); } });
          blk.style.left = '2px'; blk.style.width = 'calc(100% - 5px)';
        }
        blk.style.top = (sm - a) / 60 * hh + 1 + 'px'; blk.style.height = Math.max(22, (Math.min(em, b) - sm) / 60 * hh) - 2 + 'px';
        blk.querySelector('time').textContent = D.toHM(sm) + ' – ' + D.toHM(em);
      }
      function end(ev) {
        listen(move, end, false); if (!on) return;
        doc.body.classList.remove('dragging'); blk.classList.remove('moving');
        if (ev.type === 'pointerup') { doc.addEventListener('click', root.CalMonth.swallow, true); root.setTimeout(function () { doc.removeEventListener('click', root.CalMonth.swallow, true); }, 0); }
        if (ev.type === 'pointerup' && (day !== o.s || sm !== o.sm || em !== o.sm + len)) c.move(o, day, sm, em);
        else { blk.style.cssText = home; col0.appendChild(blk); blk.querySelector('time').textContent = o.it.start + ' – ' + o.it.end; }
      }
      listen(move, end, true);
    }
    function listen(move, end, on) {
      var f = on ? 'addEventListener' : 'removeEventListener';
      doc[f]('pointermove', move); doc[f]('pointerup', end); doc[f]('pointercancel', end);
    }
  }

  /* 지금 줄 — 1분마다 자리만 옮긴다 */
  function now(c) {
    if (!geo) return;
    Array.prototype.forEach.call(geo.gut.parentNode.querySelectorAll('.now,.now-t'), function (x) { x.parentNode.removeChild(x); });
    var k = c.today - geo.from, m = c.now % 1440; if (k < 0 || k >= geo.n || m < geo.a || m > geo.b) return;
    var top = 'top:' + (m - geo.a) / 60 * geo.hh + 'px';
    geo.cols[k].appendChild(h('i', { class: 'now', style: top })); geo.cols[k].appendChild(h('i', { class: 'now', style: top })); geo.gut.appendChild(h('b', { class: 'now-t', style: top, text: D.toHM(m) }));
  }

  root.CalWeek = { render: render, span: span, now: now };
})(window);
