/* CalModel — 일정 하나의 모양 · 되풀이 · 화면에 놓는 자리 셈
   일정(item) = { id, kind:'event'|'todo', title, cat, allDay, date, start, endDate, end, repeat, days, until, skip, done, place, memo, createdAt, updatedAt, sample }
     · 종일이면 start · end는 비고, endDate는 마지막 날(그날 포함) · 할 일은 date가 끝낼 날이고 start는 끝낼 시각(없어도 된다)
     · 되풀이하는 일정은 하나만 저장하고, 보여 줄 때 날마다 펼친다. 하나만 빼거나 고친 날은 skip에, 끝낸 할 일의 날은 done에 적는다
   펼친 것(occ) = { it, id, on:'그날', s, e:날 번호, sm, em:분, allDay, todo, done, bar:여러 날에 걸친 띠인지 } */
(function (root) {
  'use strict';
  var D = root.CalDate;

  /* 앞의 다섯 색은 색각이상에서도 서로 구분되는지 확인한 조합 (어느 둘을 골라도 차이 8 이상) */
  var COLORS = [
    { id: 'blue', name: '파랑', rgb: '0,113,227' }, { id: 'teal', name: '청록', rgb: '31,169,143' }, { id: 'orange', name: '주황', rgb: '240,138,0' },
    { id: 'purple', name: '보라', rgb: '107,63,168' }, { id: 'rose', name: '장미', rgb: '212,24,63' }, { id: 'gray', name: '회색', rgb: '122,122,128' },
    { id: 'sky', name: '하늘', rgb: '72,176,232' }, { id: 'lime', name: '연두', rgb: '124,160,16' }, { id: 'brown', name: '갈색', rgb: '142,92,48' }, { id: 'pink', name: '분홍', rgb: '226,110,164' }
  ];
  var CATS = [
    { id: 'meet', name: '회의', color: 'blue' }, { id: 'work', name: '업무', color: 'teal' }, { id: 'trip', name: '출장', color: 'orange' },
    { id: 'edu', name: '교육', color: 'purple' }, { id: 'off', name: '휴가', color: 'rose' }, { id: 'etc', name: '기타', color: 'gray' }
  ];
  var REPEATS = ['', 'day', 'weekday', 'week', 'week2', 'month', 'nth', 'year'];
  var MAX_SPAN = 366;

  function map() { return Object.create(null); }
  function newId() { return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function line(s, max) { return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max); }
  function dates(a) {   /* 날짜 목록 — 맞는 것만, 겹치지 않게, 차례대로 */
    var seen = map();
    (Array.isArray(a) ? a : String(a || '').split(/[\s,;|]+/)).forEach(function (s) { if (D.num(s) !== null) seen[s] = 1; });
    return Object.keys(seen).sort();
  }
  function rgb(color) { for (var i = 0; i < COLORS.length; i++) if (COLORS[i].id === color) return COLORS[i].rgb; return COLORS[5].rgb; }

  /* 어디서 왔든(저장된 것 · 파일 · 입력 창) 앞뒤가 맞는 일정으로. 날짜가 없으면 null */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var s = D.num(raw.date); if (s === null) return null;
    var it = {
      id: /^[\w-]{1,40}$/.test(raw.id || '') ? raw.id : newId(), kind: raw.kind === 'todo' ? 'todo' : 'event',
      title: line(raw.title, 100), cat: line(raw.cat, 40) || 'etc', allDay: !!raw.allDay, date: raw.date, start: '', endDate: raw.date, end: '',
      repeat: REPEATS.indexOf(raw.repeat) > 0 ? raw.repeat : '', days: [], until: '', skip: [], done: [],
      place: line(raw.place, 80), memo: String(raw.memo || '').replace(/\r\n?/g, '\n').slice(0, 2000).replace(/\s+$/, ''),
      createdAt: +raw.createdAt || Date.now(), updatedAt: +raw.updatedAt || +raw.createdAt || Date.now()
    };
    if (raw.sample) it.sample = true;
    var sm = D.toMin(raw.start), em = D.toMin(raw.end), e = D.num(raw.endDate);
    if (it.kind === 'todo') { it.allDay = sm === null || sm === 1440; it.start = it.allDay ? '' : D.toHM(sm); }
    else {
      if (sm === null || sm === 1440) it.allDay = true;
      if (e === null || e < s) e = s;
      if (e - s > MAX_SPAN) e = s + MAX_SPAN;
      if (!it.allDay) {
        if (em === null) em = Math.min(sm + 60, 1440);
        if (e === s && em === 0 && sm > 0) em = 1440;                                          /* 22:00 – 00:00 = 그날 자정까지 */
        if (e === s && em <= sm) em = Math.min(sm + 30, 1440);
        if (em === 1440) { e += 1; em = 0; }
        it.start = D.toHM(sm); it.end = D.toHM(em);
      }
      it.endDate = D.str(e);
    }
    if (it.repeat) {
      if (it.repeat === 'week' || it.repeat === 'week2') {
        var on = map();
        (Array.isArray(raw.days) ? raw.days : []).forEach(function (d) { if (d >= 0 && d <= 6) on[+d] = 1; });
        it.days = Object.keys(on).map(Number).sort();
        if (!it.days.length) it.days = [D.dow(s)];
      }
      if (D.num(raw.until) !== null && D.num(raw.until) >= s) it.until = raw.until;
      it.skip = dates(raw.skip);
    }
    if (it.kind === 'todo') it.done = dates(raw.done);
    return it;
  }

  /* ── 되풀이 펼치기 ── 시작하는 날이 from~to에 드는 것들의 날 번호 (차례대로) */
  function starts(it, from, to) {
    var s = D.num(it.date), out = [], skip = map(), p = D.parts(s), n, i, k;
    it.skip.forEach(function (x) { skip[x] = 1; });
    if (it.until) to = Math.min(to, D.num(it.until));
    if (from < s) from = s;
    function add(x) { if (x >= from && x <= to && !skip[D.str(x)]) out.push(x); }
    if (!it.repeat) { add(s); return out; }
    if (it.repeat === 'day' || it.repeat === 'weekday') {
      for (n = from; n <= to; n++) if (it.repeat === 'day' || !D.isOff(n)) add(n);
      return out;
    }
    if (it.repeat === 'week' || it.repeat === 'week2') {
      var step = it.repeat === 'week2' ? 14 : 7, w0 = D.weekStart(s, 1), days = it.days.map(function (d) { return (d + 6) % 7; }).sort();
      for (n = w0 + Math.max(0, Math.floor((from - w0) / step)) * step; n <= to; n += step) for (i = 0; i < days.length; i++) add(n + days[i]);
      return out;
    }
    var f = D.parts(from), each = it.repeat === 'year' ? 12 : 1;
    k = Math.max(0, Math.floor(((f.y - p.y) * 12 + f.m - p.m) / each) - 1);
    for (i = k; i < k + 2400; i++) {
      n = it.repeat === 'nth' ? nthDay(s, i) : D.addMonths(s, i * each);
      if (n > to) break;
      add(n);
    }
    return out;
  }
  /* 'n째 주 무슨 요일' — 다섯째는 그 달의 마지막 그 요일로 */
  function nthDay(s, months) {
    var p = D.parts(s), first = D.addMonths(D.make(p.y, p.m, 1), months), q = D.parts(first), nth = Math.ceil(p.d / 7);
    var n = first + (D.dow(s) - D.dow(first) + 7) % 7 + (nth - 1) * 7;
    while (n > first + D.daysIn(q.y, q.m) - 1) n -= 7;
    return n;
  }

  /* from~to(날 번호)에 걸치는 모든 일정을 펼쳐서 차례대로 */
  function occurrences(items, from, to) {
    var out = [];
    items.forEach(function (it) {
      var span = D.num(it.endDate) - D.num(it.date), todo = it.kind === 'todo', sm = it.allDay ? 0 : D.toMin(it.start), em = it.allDay ? 1440 : todo ? sm : D.toMin(it.end);
      if (!it.allDay && !todo && em === 0 && span > 0) { span -= 1; em = 1440; }              /* 자정에 끝나면 앞날까지로 센다 */
      starts(it, from - span, to).forEach(function (n) {
        var on = D.str(n);
        out.push({ it: it, id: it.id, on: on, s: n, e: n + span, sm: sm, em: em, allDay: it.allDay, todo: todo, done: todo && isDone(it, on),
          bar: !todo && (it.allDay || span * 1440 + em - sm >= 1440) });
      });
    });
    return out.sort(order);
  }
  /* 하루 안의 차례 — 띠(종일 · 여러 날) → 시각 없는 할 일 → 시각 순 */
  function rank(o) { return o.bar ? 0 : o.todo && o.allDay ? 1 : 2; }
  function order(a, b) {
    return rank(a) - rank(b) || (rank(a) === 0 ? a.s - b.s || b.e - a.e : 0) || a.sm - b.sm || a.s - b.s || b.em - a.em || a.it.createdAt - b.it.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }
  /* 그날 보일 것 — 밤을 넘긴 일정은 시작한 날에만 */
  function onDay(occs, n) { return occs.filter(function (o) { return o.bar ? o.s <= n && o.e >= n : o.s === n; }); }

  function isDone(it, on) { return it.repeat ? it.done.indexOf(on) >= 0 : it.done.length > 0; }
  function toggleDone(it, on) {
    var next = clone(it), i = next.done.indexOf(on);
    if (!it.repeat) next.done = it.done.length ? [] : [on];
    else if (i >= 0) next.done.splice(i, 1);
    else next.done = next.done.concat(on).sort();
    return next;
  }
  function clone(it) { return JSON.parse(JSON.stringify(it)); }

  /* ── 놓는 자리 ── */
  /* 달력 한 줄(ws부터 len일) — 겹치지 않는 가장 윗줄에 놓는다. → [{ o, a, b:첫·끝 칸, lane, head, tail:이 줄에서 시작·끝나는지 }] */
  function lanes(occs, ws, len) {
    var used = [], out = [];
    occs.filter(function (o) { return (o.bar ? o.e : o.s) >= ws && o.s < ws + len; }).forEach(function (o) {
      var a = Math.max(o.s, ws) - ws, b = Math.min(o.bar ? o.e : o.s, ws + len - 1) - ws, lane = 0, i, free = false;
      while (!free) {
        if (!used[lane]) used[lane] = [];
        for (free = true, i = a; i <= b; i++) if (used[lane][i]) free = false;
        if (!free) lane += 1;
      }
      for (i = a; i <= b; i++) used[lane][i] = 1;
      out.push({ o: o, a: a, b: b, lane: lane, head: o.s >= ws, tail: !o.bar || o.e < ws + len });
    });
    return out;
  }
  /* 시간표의 하루 — 겹치는 일정을 나란히. → [{ o, a, b:분, col, cols, wide:오른쪽으로 더 쓸 수 있는 칸 }] */
  var MIN_BLOCK = 24;                                                                          /* 이보다 짧은 일정도 이만큼은 자리를 차지한다 (글이 보이게) */
  function columns(occs, n) {
    var segs = occs.filter(function (o) { return !o.bar && !o.todo && o.s <= n && o.e >= n; }).map(function (o) {
      return { o: o, a: o.s === n ? o.sm : 0, b: o.e === n ? o.em : 1440 };
    }).sort(function (x, y) { return x.a - y.a || y.b - x.b; });
    var group = [], end = -1;
    function low(g) { return Math.max(g.b, g.a + MIN_BLOCK); }
    function close() {
      var cols = 0;
      group.forEach(function (g) { cols = Math.max(cols, g.col + 1); });
      group.forEach(function (g) {
        g.cols = cols; g.wide = 1;
        for (var c = g.col + 1; c < cols; c++) { if (group.some(function (x) { return x.col === c && x.a < low(g) && low(x) > g.a; })) break; g.wide += 1; }
      });
      group = [];
    }
    segs.forEach(function (g) {
      if (group.length && g.a >= end) { close(); end = -1; }
      for (g.col = 0; group.some(function (x) { return x.col === g.col && low(x) > g.a; });) g.col += 1;
      group.push(g); end = Math.max(end, low(g));
    });
    close();
    return segs;
  }
  /* 그날 잡힌 시간(분) — 겹친 시간은 한 번만 센다 */
  function booked(occs, n) {
    var end = 0, sum = 0;
    columns(occs, n).forEach(function (g) { if (g.b > end) { sum += g.b - Math.max(g.a, end); end = g.b; } });
    return sum;
  }

  /* ── 고치기 · 지우기 ── 되풀이하는 일정은 이 일정만(one) · 이 날부터(next) · 모두(all). → { put:[…], del:[…] } */
  function save(it, on, next, scope) {
    var put = clone(next); put.updatedAt = Date.now();
    if (!it) return { put: [normalize(put)], del: [] };
    var stamp = put.updatedAt, old = clone(it); old.updatedAt = stamp;
    put.createdAt = it.createdAt;
    if (!it.repeat) { put.id = it.id; put.done = put.kind === 'todo' ? it.done : []; return { put: [normalize(put)], del: [] }; }
    if (scope === 'next' && on === it.date) scope = 'all';
    if (scope === 'one') {
      old.skip = dates(old.skip.concat(on));
      put.id = newId(); put.repeat = ''; put.until = ''; put.skip = []; put.done = isDone(it, on) ? [put.date] : [];
      old.done = old.done.filter(function (x) { return x !== on; });
      return { put: [normalize(old), normalize(put)], del: [] };
    }
    var shift = D.num(put.date) - D.num(on);
    function move(list) { return list.map(function (x) { return D.str(D.num(x) + shift); }); }
    function from(list) { return list.filter(function (x) { return x >= on; }); }
    if (scope === 'next') {
      put.id = newId(); put.skip = move(from(old.skip)); put.done = move(from(old.done));
      old.skip = old.skip.filter(function (x) { return x < on; }); old.done = old.done.filter(function (x) { return x < on; });
      old.until = D.str(D.num(on) - 1);
      return { put: [normalize(old), normalize(put)], del: [] };
    }
    put.id = it.id;
    if (put.repeat) {                                                                          /* 첫날부터 모두 같은 만큼 옮긴다 */
      var span = D.num(put.endDate) - D.num(put.date);
      put.date = D.str(D.num(it.date) + shift); put.endDate = D.str(D.num(put.date) + span);
      put.skip = move(it.skip); put.done = move(it.done);
    } else put.done = isDone(it, on) ? [put.date] : [];
    return { put: [normalize(put)], del: [] };
  }
  function remove(it, on, scope) {
    if (!it.repeat || scope === 'all' || (scope === 'next' && on === it.date)) return { put: [], del: [it.id] };
    var old = clone(it); old.updatedAt = Date.now();
    if (scope === 'next') old.until = D.str(D.num(on) - 1); else old.skip = dates(old.skip.concat(on));
    old = normalize(old);
    return starts(old, D.num(old.date), D.num(old.date) + 4000).length ? { put: [old], del: [] } : { put: [], del: [it.id] };   /* 남은 날이 없으면 통째로 */
  }
  /* 날(과 시각)만 옮기기 — 끌어서 놓기. 매주 되풀이하던 요일도 따라 옮긴다 */
  function moved(o, day, sm, em) {
    var next = clone(o.it), span = D.num(next.endDate) - D.num(next.date), was = D.dow(o.s), to = D.dow(day);
    next.date = D.str(day); next.endDate = D.str(day + span);
    if (sm !== undefined && !o.allDay) {
      next.start = D.toHM(sm);
      if (!o.todo) { var end = day * 1440 + em; next.endDate = D.str(Math.floor(end / 1440)); next.end = D.toHM(end); }
    }
    if (next.days.length && was !== to) next.days = next.days.filter(function (d) { return d !== was; }).concat(to);
    return next;
  }

  /* 같은 일정인지 — 파일에서 가져올 때 · 같은 글을 또 붙여 넣었을 때 */
  function key(it) { return [it.kind, it.title, it.date, it.start, it.repeat].join('|'); }
  /* 미루기 — 지난 것과 오늘 것은 오늘에서, 앞으로 올 것은 그날에서 센다. 하루 미루면 다음 일하는 날(금요일 → 월요일), 한 주 미루면 같은 요일로.
     → [{ day:옮길 날, label:'내일로' }, { day, label:'다음 주로' }] */
  function later(n, today) {
    var from = Math.max(n, today), a = D.workday(from + 1, 0), monday = D.weekStart(today, 1) + 7, b = n >= today ? n + 7 : monday + (D.dow(n) + 6) % 7;
    return [{ day: a, label: a === today + 1 ? '내일로' : a === from + 1 ? '하루 뒤로' : D.DOW[D.dow(a)] + '요일로' }, { day: b, label: D.weekStart(b, 1) === monday ? '다음 주로' : '한 주 뒤로' }];
  }

  /* ── 보여 주는 말 ── */
  var NTH = ['', '첫째', '둘째', '셋째', '넷째', '마지막'];
  function repeatText(it) {
    var s = D.num(it.date), p = D.parts(s), t = '';
    if (it.repeat === 'day') t = '매일';
    else if (it.repeat === 'weekday') t = '평일마다';
    else if (it.repeat === 'week' || it.repeat === 'week2') t = (it.repeat === 'week' ? '매주 ' : '격주 ') + (it.days.length > 1 ? daysText(it.days) : D.DOW[it.days[0]] + '요일');
    else if (it.repeat === 'month') t = '매월 ' + (p.d === 31 ? '말일' : p.d + '일');
    else if (it.repeat === 'nth') t = '매월 ' + NTH[Math.ceil(p.d / 7)] + ' ' + D.DOW[D.dow(s)] + '요일';
    else if (it.repeat === 'year') t = '매년 ' + D.md(s);
    return t;
  }
  function daysText(days) { return [1, 2, 3, 4, 5, 6, 0].filter(function (d) { return days.indexOf(d) >= 0; }).map(function (d) { return D.DOW[d]; }).join('·'); }
  /* '09:30 – 10:00' · '종일' · '17:00까지' */
  function timeText(o) {
    if (o.todo) return o.allDay ? '' : o.it.start + '까지';
    if (o.allDay) return o.e > o.s ? D.short(o.s) + ' – ' + D.short(o.e) : '종일';
    return o.it.start + ' – ' + o.it.end;
  }

  root.CalModel = {
    COLORS: COLORS, CATS: CATS, REPEATS: REPEATS, rgb: rgb, newId: newId, normalize: normalize, clone: clone, dates: dates, line: line,
    starts: starts, occurrences: occurrences, order: order, onDay: onDay, isDone: isDone, toggleDone: toggleDone,
    lanes: lanes, columns: columns, booked: booked, save: save, remove: remove, moved: moved, key: key, later: later, repeatText: repeatText, daysText: daysText, timeText: timeText
  };
})(typeof window !== 'undefined' ? window : globalThis);
