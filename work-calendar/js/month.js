/* CalMonth — 월간. 칸이 넓으면 제목과 시각까지(full), 좁으면 분류 색 띠만(mini) 보인다
   한 번 누르면 그날을 고르고, 두 번 누르면 그날에 새 일정. 마우스로는 일정을 끌어 다른 날로 옮길 수 있다 */
(function (root) {
  'use strict';
  var doc = root.document, D = root.CalDate, M = root.CalModel, U = root.CalUI, R = root.CalRows, h = U.h;
  var FULL = 84;                                                                               /* 한 칸이 이보다 좁으면 mini */

  function render(el, c) {
    var width = el.clientWidth, wn = c.prefs.weekNo && width >= 560, full = (width - (wn ? 34 : 0)) / 7 >= FULL;
    var p = D.parts(c.month), len = D.daysIn(p.y, p.m), first = D.weekStart(c.month, c.prefs.first), weeks = Math.ceil((c.month + len - first) / 7), last = first + weeks * 7 - 1;
    var occs = c.occs(first, last), names = [], i, w;
    for (i = 0; i < 7; i++) names.push((c.prefs.first + i) % 7);
    var cal = h('div', { class: 'card cal' + (full ? ' full' : ' mini') + (wn ? ' wn' : '') + (c.tight ? ' tight' : ''), role: 'grid', 'aria-label': p.y + '년 ' + p.m + '월' }, [
      h('div', { class: 'dow', role: 'row' }, [h('span', { role: 'presentation' })].concat(names.map(function (d) { return h('span', { role: 'columnheader', class: d === 0 ? 'red' : '', 'aria-label': D.DOW[d] + '요일', text: D.DOW[d] }); })))]);
    for (w = 0; w < weeks; w++) cal.appendChild(week(first + w * 7));
    el.textContent = ''; el.appendChild(cal);
    var rows = cal.querySelectorAll('.wk'), room = rows[0].clientHeight - (full ? 38 : 34);
    var max = full ? Math.max(1, Math.floor((room + 2) / 23)) : Math.max(2, Math.floor((room - 2) / 6));
    for (w = 0; w < weeks; w++) fill(rows[w], first + w * 7);

    function week(ws) {
      var kids = [h('span', { class: 'wn-no', role: 'presentation', text: wn ? String(D.weekNo(ws + (c.prefs.first ? 0 : 1)).w) : '' })], n;   /* 일요일에 시작하면 그 다음 날(월요일)의 주차 */
      for (n = ws; n < ws + 7; n++) kids.push(cell(n));
      return h('div', { class: 'wk', role: 'row' }, kids);
    }
    function cell(n) {
      var q = D.parts(n), hol = D.holiday(n), count = M.onDay(occs, n).length, sel = n === c.day;
      return h('button', { type: 'button', role: 'gridcell', class: 'd' + (q.m !== p.m ? ' out' : '') + (n === c.today ? ' today' : '') + (D.isRed(n) ? ' red' : D.dow(n) === 6 ? ' sat' : '') + (sel ? ' sel' : ''),
        'data-n': n, tabindex: sel ? '0' : '-1', 'aria-selected': sel ? 'true' : 'false', 'aria-current': n === c.today ? 'date' : null,
        'aria-label': [D.mdw(n), hol, count ? count + '개' : ''].filter(Boolean).join(', '),
        onclick: function () { c.select(n); }, ondblclick: function () { c.create({ date: n }); }, onkeydown: function (e) { key(e, n); } },
        [h('b', { text: String(q.d) }), hol ? h('em', { text: hol }) : null]);
    }
    function key(e, n) {
      var k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (k) { e.preventDefault(); e.stopPropagation(); c.select(n + k, true); }
      else if (e.key === 'Enter') { e.preventDefault(); c.create({ date: n }); }
    }
    /* 한 줄의 일정 — max줄을 넘치는 날은 마지막 줄에 '+몇 개' */
    function fill(row, ws) {
      var box = h('div', { class: 'evs' }), list = M.lanes(occs, ws, 7), over = [], hide = [], i;
      list.forEach(function (x) { if (x.lane >= max) for (i = x.a; i <= x.b; i++) over[i] = 1; });
      list.forEach(function (x) {
        var no = x.lane >= max; for (i = x.a; i <= x.b && !no; i++) no = x.lane === max - 1 && over[i];
        if (no) { for (i = x.a; i <= x.b; i++) hide[i] = (hide[i] || 0) + 1; } else box.appendChild(full ? chip(x) : mark(x));
      });
      for (i = 0; i < 7; i++) if (hide[i]) box.appendChild(h('span', { class: 'more', style: 'left:' + i * 100 / 7 + '%;width:' + 100 / 7 + '%;top:' + (max - 1) * (full ? 23 : 6) + 'px', text: '+' + hide[i] }));
      if (box.childNodes.length) row.appendChild(box);
    }
    function cut(x) { return (x.head ? '' : ' cut-l') + (x.tail ? '' : ' cut-r'); }
    function place(x, gap, step) {
      var l = x.head ? gap : 0, r = x.tail ? gap : 0;
      return 'left:calc(' + x.a * 100 / 7 + '% + ' + l + 'px);width:calc(' + (x.b - x.a + 1) * 100 / 7 + '% - ' + (l + r) + 'px);top:' + x.lane * step + 'px';
    }
    function mark(x) { return h('i', { class: 'mark' + (x.o.todo ? ' todo' : '') + (x.o.done ? ' done' : '') + cut(x), style: R.tint(c, x.o.it) + ';' + place(x, 5, 6) }); }
    function chip(x) {
      var el = R.chip(c, x.o, cut(x), place(x, 4, 23), width >= 760);
      el.addEventListener('pointerdown', function (e) { grab(e, el, x.o, c); });
      return el;
    }
  }

  /* 고른 날만 바꾸기 — 달력을 다시 그리지 않는다 (두 번 누르기가 끊기지 않게) */
  function select(el, n, focus) {
    var old = el.querySelector('.d.sel'), now = el.querySelector('.d[data-n="' + n + '"]');
    if (!now) return false;
    if (old) { old.classList.remove('sel'); old.tabIndex = -1; old.setAttribute('aria-selected', 'false'); }
    now.classList.add('sel'); now.tabIndex = 0; now.setAttribute('aria-selected', 'true');
    if (focus) now.focus({ preventScroll: false });
    return true;
  }

  function cellAt(x, y) { var hit = doc.elementsFromPoint(x, y).filter(function (e) { return e.classList.contains('d') && e.hasAttribute('data-n'); })[0]; return hit || null; }
  /* 끌어서 옮기기 — 여러 날 일정은 잡은 자리를 기억해서, 잡은 날이 놓은 날로 가게 한다 */
  function grab(e, el, o, c) {
    if (e.pointerType === 'touch' || e.button) return;
    var x0 = e.clientX, y0 = e.clientY, r = el.getBoundingClientRect(), ghost = null, over = null, at = cellAt(x0, y0), off = at ? +at.getAttribute('data-n') - o.s : 0;
    function move(ev) {
      if (!ghost) {
        if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 6) return;
        ghost = el.cloneNode(true); ghost.classList.add('ghost'); ghost.style.left = r.left + 'px'; ghost.style.top = r.top + 'px'; ghost.style.width = Math.min(r.width, 220) + 'px';
        if (r.width > 220) x0 = r.left + Math.min(x0 - r.left, 200);
        doc.body.appendChild(ghost); doc.body.classList.add('dragging'); el.classList.add('drag-src');
      }
      ghost.style.transform = 'translate(' + (ev.clientX - x0) + 'px,' + (ev.clientY - y0) + 'px)';
      var hit = cellAt(ev.clientX, ev.clientY); if (hit === over) return;
      if (over) over.classList.remove('drop'); over = hit; if (over) over.classList.add('drop');
    }
    function end(ev) {
      doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', end); doc.removeEventListener('pointercancel', end); doc.removeEventListener('keydown', esc, true);
      if (!ghost) return;
      if (ev.type === 'pointerup') doc.addEventListener('click', swallow, true);
      root.setTimeout(function () { doc.removeEventListener('click', swallow, true); }, 0);
      doc.body.removeChild(ghost); doc.body.classList.remove('dragging'); el.classList.remove('drag-src'); if (over) over.classList.remove('drop');
      if (ev.type === 'pointerup' && over) { var n = +over.getAttribute('data-n') - off; if (n !== o.s) c.move(o, n); }
    }
    function esc(ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end({ type: 'cancel' }); } }
    doc.addEventListener('pointermove', move); doc.addEventListener('pointerup', end); doc.addEventListener('pointercancel', end); doc.addEventListener('keydown', esc, true);
  }
  function swallow(e) { e.stopPropagation(); e.preventDefault(); }

  root.CalMonth = { render: render, select: select, swallow: swallow };
})(window);
