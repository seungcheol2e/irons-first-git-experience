/* CalRows — 여러 화면이 함께 쓰는 조각: 일정 한 줄 · 할 일 동그라미 · 하루 카드 · 할 일 모음 · 목록
   c(화면에 넘기는 것) = { today, now:지금(날 번호×1440+분), day:고른 날, month:보고 있는 달의 1일, prefs, cat(id), occs(from,to), select, open, create, tick, move, go } */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel, U = root.CalUI, h = U.h;

  function tint(c, it) { return '--c:' + c.cat(it.cat).rgb; }
  function ring() { return h('span', { class: 'ring', html: U.ic('check') }); }
  function name(o) { return o.it.title || '(제목 없음)'; }
  function starts(o) { return o.s * 1440 + o.sm; }
  function ends(o) { return o.e * 1440 + o.em; }
  function isNow(c, o) { return !o.todo && !o.bar && starts(o) <= c.now && ends(o) > c.now; }
  function isPast(c, o) { return o.todo ? false : ends(o) <= c.now; }
  /* 읽어 주는 말 — '주간 회의, 12월 30일 수요일 10:00 – 11:00, 회의, 본사 12층' */
  function say(c, o) { return [name(o), D.mdw(o.s) + ' ' + M.timeText(o), c.cat(o.it.cat).name, o.it.place, M.repeatText(o.it), o.todo ? (o.done ? '끝낸 할 일' : '할 일') : ''].filter(Boolean).join(', '); }
  function sub(c, o) { return [c.cat(o.it.cat).name, o.todo && !o.allDay ? o.it.start + '까지' : '', o.it.place, M.repeatText(o.it)].filter(Boolean).join(' · '); }

  /* 달력 칸 안의 한 줄 — 종일 · 여러 날 = 물든 유리 방울, 시각이 있는 일정 = 점 + 제목 + 시각, 할 일 = 동그라미 */
  function chip(c, o, cut, style, time) {
    return h('button', { type: 'button', tabindex: '-1', class: 'ev' + (o.bar ? ' fill' : '') + (o.done ? ' done' : '') + cut, style: tint(c, o.it) + ';' + style, 'data-id': o.id, 'aria-label': say(c, o),
      title: [name(o), M.timeText(o) || D.mdw(o.s), o.it.place, o.it.memo.split('\n')[0]].filter(Boolean).join('\n'), onclick: function (e) { e.stopPropagation(); c.open(o); } },
      [o.todo ? ring() : h('i', { class: 'dot' }), h('span', { class: 'tx', text: name(o) }), time && !o.bar && !o.allDay ? h('time', { text: o.it.start }) : null]);
  }
  function tick(c, o) {
    return h('button', { type: 'button', class: 'tick', role: 'checkbox', 'aria-checked': o.done ? 'true' : 'false', 'aria-label': name(o) + ' 끝냄', onclick: function () { c.tick(o); } }, [ring()]);
  }
  /* 한 줄 — day: 이 줄이 놓이는 날 · due: 할 일 옆에 남은 날을 적을지 */
  function row(c, o, day, due) {
    var past = isPast(c, o), on = isNow(c, o), tag = null, time = null, wait = starts(o) - c.now;
    var el = h('div', { class: 'row' + (o.todo ? ' td' : '') + (o.done ? ' done' : '') + (past ? ' past' : ''), style: tint(c, o.it) });
    if (o.todo) {
      el.appendChild(tick(c, o));
      if (due && !o.done) { var k = o.s - c.today; tag = h('span', { class: 'tag' + (k < 0 ? ' late' : k === 0 ? ' soon' : ''), text: D.dday(o.s, c.today) }); }
    } else {
      if (on) tag = h('span', { class: 'tag now-on', text: '지금' });
      else if (!o.bar && wait > 0 && wait <= 180) tag = h('span', { class: 'tag soon', text: D.dur(wait) + ' 뒤' });
      if (o.bar && o.e > o.s) time = h('time', {}, [o.allDay ? '종일' : D.short(o.s) + ' ' + o.it.start, h('em', { text: (day - o.s + 1) + '/' + (o.e - o.s + 1) + '일째' })]);
      else if (o.allDay) time = h('time', { text: '종일' });
      else time = h('time', {}, [o.it.start, h('em', { text: o.it.end })]);
    }
    el.appendChild(h('button', { type: 'button', class: 'row-main', 'aria-label': say(c, o), 'data-id': o.id, onclick: function () { c.open(o); } }, [
      o.todo ? null : h('span', { class: 'band' }),
      h('span', { class: 'txt' }, [h('b', { text: name(o) }), h('small', {}, [h('span', { text: sub(c, o) })])]), tag, time]));
    return el;
  }

  /* ── 하루 카드 ── */
  function day(c) {
    var n = c.day, p = D.parts(n), all = M.onDay(c.occs(n, n), n), evs = all.filter(function (o) { return !o.todo; }), mins = M.booked(all, n), hol = D.holiday(n);
    var sum = [evs.length ? '일정 ' + evs.length + '개' : '', all.length > evs.length ? '할 일 ' + (all.length - evs.length) + '개' : '', mins ? D.dur(mins) : ''].filter(Boolean).join(' · ');
    return h('div', { class: 'stage' }, [h('div', { class: 'dc' }, [
      h('div', { class: 'dc-top' }, [h('b', { text: D.away(n, c.today) }), h('span', { class: 'num', text: sum })]),
      h('div', { class: 'dc-date' }, [
        h('span', { class: 'big', 'aria-hidden': 'true' }, [String(p.m), h('i'), String(p.d)]),
        h('p', {}, [h('strong', { class: D.isRed(n) ? 'red' : '', text: D.DOW[D.dow(n)] + '요일' + (hol ? ' · ' + hol : '') }), h('small', { text: p.y + ' · ' + D.weekNo(n).w + '주차' })])]),
      ribbon(c, all, n),
      all.length ? h('div', {}, all.map(function (o) { return row(c, o, n); })) : h('p', { class: 'empty', text: D.isOff(n) ? '쉬는 날이에요' : '잡힌 일정이 없어요' }),
      U.btn('btn-add', 'plus', '이 날에 추가', function () { c.create({ date: n }); })
    ])]);
  }
  /* 하루 띠 — 근무 시간을 바탕으로, 그 밖의 일정이 있으면 거기까지 넓힌다 */
  function ribbon(c, all, n) {
    var segs = M.columns(all, n); if (!segs.length) return null;
    var a = D.toMin(c.prefs.workFrom), b = D.toMin(c.prefs.workTo), el, t, step;
    segs.forEach(function (g) { a = Math.min(a, g.a); b = Math.max(b, g.b); });
    a = Math.floor(a / 60) * 60; b = Math.ceil(b / 60) * 60; step = b - a > 720 ? 240 : 180;
    function at(m) { return ((m - a) / (b - a) * 100).toFixed(2) + '%'; }
    el = h('div', { class: 'rib', 'aria-hidden': 'true' }, [h('div', { class: 'rib-t' }, segs.map(function (g) { return h('i', { style: tint(c, g.o.it) + ';left:' + at(g.a) + ';width:' + ((g.b - g.a) / (b - a) * 100).toFixed(2) + '%' }); }))]);
    for (t = a; t <= b; t += step) if (t === a || b - t >= step / 2) el.appendChild(h('span', { style: 'left:' + at(t), text: String(t / 60) }));
    el.appendChild(h('span', { style: 'left:100%', text: String(b / 60) }));
    if (n === c.today && c.now % 1440 > a && c.now % 1440 < b) el.appendChild(h('u', { style: 'left:' + at(c.now % 1440) }));
    return el;
  }

  /* ── 할 일 ── 되풀이하는 것은 지금 할 하나만: 오늘까지 온 것 중 마지막 것이 안 끝났으면 그것, 끝났으면 다음 것 */
  function todos(c) {
    var open = [], done = [];
    c.occs(c.today - 400, c.today + 400).filter(function (o) { return o.todo; }).reduce(function (groups, o) {
      var g = groups.filter(function (x) { return x[0].id === o.id; })[0]; if (g) g.push(o); else groups.push([o]);
      return groups;
    }, []).forEach(function (g) {
      if (!g[0].it.repeat) { (g[0].done ? done : open).push(g[0]); return; }
      g.sort(function (a, b) { return a.s - b.s; });
      var last = null, next = null;
      g.forEach(function (o) { if (o.s <= c.today) last = o; else if (!next && !o.done) next = o; if (o.done && o.s > c.today - 31) done.push(o); });
      if (last && !last.done) open.push(last); else if (next) open.push(next);
    });
    function by(a, b) { return a.s - b.s || (a.allDay ? 1 : 0) - (b.allDay ? 1 : 0) || a.sm - b.sm || a.it.createdAt - b.it.createdAt; }
    return { open: open.sort(by), done: done.sort(by).reverse().slice(0, 30) };
  }
  function todo(c, showDone, onFold) {
    var t = todos(c), card = h('div', { class: 'card' });
    card.appendChild(t.open.length ? h('div', { class: 'rows' }, t.open.map(function (o) { return row(c, o, o.s, true); })) : h('p', { class: 'empty', text: t.done.length ? '할 일을 모두 끝냈어요' : '할 일이 없어요. 끝낼 날을 정해 적어 두면 남은 날을 세어 드려요' }));
    if (t.done.length) {
      card.appendChild(U.btn('fold', 'down', '끝낸 일 ' + t.done.length, onFold, { 'aria-expanded': showDone ? 'true' : 'false' }));
      if (showDone) card.appendChild(h('div', { class: 'rows' }, t.done.map(function (o) { return row(c, o, o.s, true); })));
    }
    return h('div', {}, [h('div', { class: 'sec-head' }, [h('h2', { text: '할 일' }), h('span', { class: 'count', text: t.open.length ? String(t.open.length) : '' }), U.btn('chip', 'plus', '추가', function () { c.create({ kind: 'todo' }); }, { 'aria-label': '할 일 추가' })]), card]);
  }

  /* ── 목록 ── 보고 있는 달부터 석 달. 찾는 말이나 분류를 고르면 지난 일정까지 모두에서 찾는다 */
  function list(c, q) {
    var words = q.text.toLowerCase().split(/\s+/).filter(Boolean), search = words.length > 0, box = h('div', {}), from = c.month, to = D.addMonths(c.month, 3) - 1, hidden = 0, count = 0;
    if (search) { from = c.today - 1100; to = c.today + 740; }
    var occs = c.occs(from, to).filter(function (o) {
      if (q.cat && o.it.cat !== q.cat) return false;
      var text = [o.it.title, o.it.place, o.it.memo, c.cat(o.it.cat).name].join(' ').toLowerCase();
      return words.every(function (w) { return text.indexOf(w) >= 0; });
    });
    if (search) occs = thin(c, occs);
    var by = Object.create(null), days;
    occs.forEach(function (o) { var n = Math.max(o.s, from); (by[n] = by[n] || []).push(o); });
    if (!search && c.today >= from && c.today <= to && !by[c.today]) by[c.today] = [];
    days = Object.keys(by).map(Number).sort(function (a, b) { return a - b; });
    if (!search && !q.past && c.month === D.monthStart(c.today)) days = days.filter(function (n) { if (n >= c.today) return true; hidden += by[n].length; return false; });
    if (hidden) box.appendChild(h('div', { class: 'center', style: 'margin:0 0 ' + 'var(--s3)' }, [U.btn('chip', 'up', '지난 일정 ' + hidden + '개', q.showPast)]));
    var month = -1, card = null;
    days.forEach(function (n) {
      var p = D.parts(n), key = p.y * 12 + p.m; count += by[n].length;
      if (key !== month) { month = key; box.appendChild(h('h3', { class: 'grp', text: p.y + '년 ' + p.m + '월' })); card = box.appendChild(h('div', { class: 'card' })); }
      card.appendChild(h('div', { class: 'lday' }, [
        h('button', { type: 'button', class: 'i-date' + (n === c.today ? ' today' : D.isRed(n) ? ' red' : ''), 'aria-label': D.mdw(n) + ' 달력에서 보기', onclick: function () { c.show(n); } }, [h('b', { text: String(p.d) }), h('small', { text: D.DOW[D.dow(n)] })]),
        h('div', { class: 'rows' }, by[n].length ? by[n].map(function (o) { return row(c, o, n); }) : [h('p', { class: 'none', text: D.holiday(n) || '오늘은 잡힌 일정이 없어요' })])]));
    });
    if (!count && (search || q.cat || !days.length)) { box.textContent = ''; box.appendChild(h('p', { class: 'empty', text: search ? '‘' + q.text.trim() + '’ 일정을 찾지 못했어요' : '이 기간에는 일정이 없어요' })); }
    return box;
  }
  /* 찾기에서 되풀이하는 일정은 지난 마지막 것과 앞으로 올 둘만 — 매일 회의가 몇백 줄을 채우지 않게 */
  function thin(c, occs) {
    var last = Object.create(null), seen = Object.create(null);
    occs.forEach(function (o) { if (o.it.repeat && o.s < c.today) last[o.id] = o; });
    return occs.filter(function (o) { if (!o.it.repeat) return true; if (o.s < c.today) return last[o.id] === o; seen[o.id] = (seen[o.id] || 0) + 1; return seen[o.id] <= 2; });
  }

  root.CalRows = { tint: tint, name: name, say: say, isPast: isPast, chip: chip, row: row, day: day, todo: todo, todos: todos, list: list };
})(window);
