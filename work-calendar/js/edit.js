/* CalEdit — 일정 · 할 일을 적고 고치는 창
   새로 적을 때 제목 칸은 한 줄 입력을 겸한다: '내일 오후 3시 주간 회의 1시간'이라고 적으면 날짜 · 시각 · 분류를 읽어 아래 칸에 채운다.
   손으로 고친 칸은 그 뒤로 건드리지 않고, '그대로 적기'를 누르면 읽지 않고 적은 글을 제목으로 쓴다. 여러 줄을 붙여 넣으면 CalMany로 넘긴다
   있는 일정을 열면 제목 아래에 '하나 더'와 미루기 단추가 있다 */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel, P = root.CalParse, U = root.CalUI, h = U.h;
  var WEEK = [1, 2, 3, 4, 5, 6, 0], live = null;                                              /* live: 열려 있는 창에 적힌 것을 주는 함수 */

  /* o: 고칠 일정(펼친 것) — 없으면 새로 · pre: { date, start:분, end:분, kind } 또는 닫았던 것 · 베낀 것({ form, copy }) · onClose: 창이 닫힐 때 */
  function open(c, o, pre, onClose) {
    pre = pre || {};
    var it = o ? o.it : null, base = pre.form || (it ? fromItem(o) : blank(c, pre)), hand = pre.hand || {}, raw = pre.raw !== undefined ? pre.raw : base.title, plain = !!it || !!pre.plain, read = null, f, saved = false, first, drawn = {};

    /* ── 틀 ── */
    var title = h('input', { type: 'text', id: 'e-title', maxlength: '200', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': '제목', placeholder: it ? '제목' : '예) 내일 오후 3시 주간 회의' });
    var found = h('div', { class: 'found', role: 'status', hidden: true }), foundText = h('span'), cats = h('div', { class: 'cats', role: 'radiogroup', 'aria-label': '분류' });
    found.appendChild(foundText); found.appendChild(h('button', { type: 'button', text: '그대로 적기', onclick: function () { plain = true; update(); title.focus(); } }));
    var kind = U.seg([['event', '일정'], ['todo', '할 일']], base.kind, function (v) { set('kind', { kind: v }); }, '일정인지 할 일인지');
    var allDay = U.toggle('종일', base.allDay, function (v) { set('when', v ? { allDay: true } : Object.assign({ allDay: false }, f.start ? {} : times(c, D.num(f.date)))); });
    var quick = h('div', { class: 'quick', role: 'group', 'aria-label': '바로 하기' });
    var sd = input('date', '시작하는 날'), st = input('time', '시작하는 시각'), ed = input('date', '끝나는 날'), et = input('time', '끝나는 시각');
    var startLbl = h('span', { class: 'lbl' }), endLbl = h('span', { class: 'lbl' });
    var endBox = h('div', { class: 'fld' }, [endLbl, h('div', { class: 'frow' }, [ed, et])]), startRow = h('div', { class: 'frow' }, [sd, st]);
    var repeat = h('select', { id: 'e-repeat', 'aria-label': '반복', onchange: function () { set('repeat', { repeat: repeat.value, days: /^week2?$/.test(repeat.value) && !f.days.length ? [D.dow(D.num(f.date))] : f.days }); } });
    var days = h('div', { class: 'days', role: 'group', 'aria-label': '되풀이하는 요일' }, WEEK.map(function (d) {
      return h('button', { type: 'button', 'data-d': d, text: D.DOW[d], 'aria-label': D.DOW[d] + '요일', onclick: function () { var on = f.days.indexOf(d) >= 0; if (on && f.days.length === 1) return; set('repeat', { days: on ? f.days.filter(function (x) { return x !== d; }) : f.days.concat(d).sort() }); } });
    }));
    var until = input('date', '반복이 끝나는 날'), untilBox = h('label', { class: 'fld' }, [h('span', { class: 'lbl', html: '언제까지 <em>비워 두면 계속</em>' }), until]);
    var place = h('input', { type: 'text', id: 'e-place', maxlength: '80', autocomplete: 'off', enterkeyhint: 'done', placeholder: '예) 본사 12층 회의실', oninput: function () { set('place', { place: place.value }, true); } });
    var memo = h('textarea', { id: 'e-memo', maxlength: '2000', rows: '2', oninput: function () { base.memo = memo.value; f.memo = memo.value; } });
    memo.value = base.memo;

    /* 날짜 · 시각 칸을 자판으로 치면 한 자마다 값이 바뀐다 (2027년을 치는 동안 0002년 → 0020년 → 0202년).
       치는 동안에는 그 칸을 되돌려 적지 않고, 앞뒤가 안 맞는 값은 다 적고 나갈 때 맞춘다 */
    function field(el, apply) {
      el.addEventListener('change', function () { apply(el.value, false); });
      el.addEventListener('blur', function () { apply(el.value, true); show(); });
    }
    field(sd, function (x) { var n = day(x), gap = D.num(f.endDate) - D.num(f.date); if (n !== null && x !== f.date) set('when', { date: x, endDate: D.str(n + gap), days: shiftDays(D.num(f.date), n) }); });
    field(st, function (x) {
      var m = D.toMin(x), e;
      if (x === f.start) return;
      if (f.kind === 'todo') { set('when', { start: m === null ? '' : x }); return; }
      if (m !== null) { e = D.num(f.date) * 1440 + m + length(f); set('when', { start: x, endDate: D.str(Math.floor(e / 1440)), end: D.toHM(e) }); }
    });
    field(ed, function (x, done) {
      var n = day(x);
      if (n === null || x === f.endDate) return;
      if (n >= D.num(f.date)) set('when', { endDate: x }); else if (done) set('when', { date: x, endDate: x });
      fixEnd();
    });
    field(et, function (x) {
      var m = D.toMin(x), s = D.num(f.date);
      if (m === null || x === f.end) return;
      set('when', { end: x, endDate: D.num(f.endDate) === s + 1 && length(f) < 1440 && m > D.toMin(f.start) ? f.date : f.endDate });     /* 자정을 넘겼던 끝을 시작보다 뒤로 고치면 그날로 돌아온다 */
      fixEnd();
    });
    field(until, function (x) { if (x !== f.until) set('repeat', { until: day(x) === null ? '' : x }); });
    title.addEventListener('input', function () { raw = title.value; if (!raw.trim()) plain = !!it; update(); });
    title.addEventListener('paste', function (e) {                                             /* 한 줄짜리 칸이라 그냥 두면 줄이 모두 이어 붙는다 */
      var t = !it && e.clipboardData ? e.clipboardData.getData('text') : '';
      if (t.split(/[\r\n]+/).filter(function (x) { return x.trim(); }).length > 1) { e.preventDefault(); many(raw.slice(0, title.selectionStart) + t + raw.slice(title.selectionEnd)); }
    });
    title.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); save(); } });

    function input(type, label) { return h('input', { type: type, 'aria-label': label, autocomplete: 'off', id: label === '시작하는 날' ? 'e-date' : null, max: type === 'date' ? '2999-12-31' : null }); }     /* max가 있어야 해를 네 자리만 받고 달로 넘어간다 (크롬) */
    function day(x) { return x >= '1900' && x < '3000' ? D.num(x) : null; }
    /* 끝이 시작보다 앞이면 — 시각만 고친 것이면 다음 날로 (22:00 – 02:00) */
    function fixEnd() { if (f.kind === 'event' && !f.allDay && length(f) <= 0) set('when', { endDate: D.str(D.num(f.date) + (D.toMin(f.end) <= D.toMin(f.start) ? 1 : 0)) }); }
    function shiftDays(from, to) { return f.days.length === 1 && f.days[0] === D.dow(from) ? [D.dow(to)] : f.days; }

    /* 손으로 고친 것 — 읽어 온 값에서 이어서 고치고, 그 묶음은 더 읽지 않는다 */
    function set(group, patch, quiet) {
      hand[group] = true;
      GROUPS[group].forEach(function (k) { base[k] = f[k]; });
      Object.assign(base, patch); update(quiet);
    }
    function update(quiet) {
      var r = plain || !raw.trim() ? null : P.read(raw, { today: c.today, base: D.num(base.date), cats: c.cats, work: [D.toMin(c.prefs.workFrom), D.toMin(c.prefs.workTo)] });
      f = Object.assign({}, base); read = r && r.found ? r : null;
      if (r && !hand.cat) f.cat = r.cat;
      if (read) {
        if (!hand.kind && r.kind === 'todo') f.kind = 'todo';
        if (!hand.when && (r.has.date || r.has.time)) {
          if (r.has.time || !pre.start) Object.assign(f, { date: r.date, endDate: r.endDate, allDay: r.allDay, start: r.start, end: r.end });
          else { var gap = D.num(f.endDate) - D.num(f.date); f.date = r.date; f.endDate = D.str(D.num(r.date) + gap); }
        }
        if (!hand.when && r.has.repeat && !r.has.date) { f.date = r.date; f.endDate = r.endDate; if (!r.has.time && !pre.start) { f.allDay = true; f.start = f.end = ''; } }
        if (!hand.repeat && r.has.repeat) { f.repeat = r.repeat; f.days = r.days; f.until = r.until; }
        if (!hand.place && r.has.place) f.place = r.place;
      }
      f.title = (read ? r.title : M.line(raw, 100)) || '';
      if (!quiet) show();
    }
    function show() {
      var todo = f.kind === 'todo', s = D.num(f.date);
      if (title.value !== raw) title.value = raw;
      found.hidden = !read;
      if (it) once('quick', f.date + (hand.repeat ? '!' : ''), function () {
        quick.textContent = ''; shortcut('하나 더', '같은 내용으로', '같은 내용으로 하나 더 적기', again);
        if (!o.done) M.later(s, c.today).forEach(function (x) { shortcut(x.label, D.md(x.day) + ' ' + D.DOW[D.dow(x.day)], D.mdw(x.day) + '(으)로 미루기', function () { later(x.day); }).disabled = !!hand.repeat; });      /* 되풀이를 고치는 중에는 어느 것을 미루는지 알 수 없다 */
      });
      if (read) { foundText.textContent = ''; foundText.appendChild(h('b', { text: f.title || c.cat(f.cat).name })); foundText.appendChild(root.document.createTextNode(' · ' + describe(f))); }
      kind.set(f.kind);
      once('cats', JSON.stringify(c.cats), function () {
        cats.textContent = '';
        c.cats.forEach(function (x) { cats.appendChild(h('button', { type: 'button', role: 'radio', 'data-id': x.id, style: '--c:' + M.rgb(x.color), onclick: function () { set('cat', { cat: x.id }); } }, [h('i', { class: 'dot' }), x.name])); });
      });
      each(cats, function (b) { b.setAttribute('aria-checked', b.getAttribute('data-id') === f.cat ? 'true' : 'false'); });
      allDay.el.parentNode.hidden = todo; allDay.input.checked = f.allDay;
      startLbl.textContent = todo ? '언제까지' : '시작'; if (todo) startLbl.appendChild(h('em', { text: ' 시각은 비워도 돼요' }));
      endLbl.textContent = '끝'; var len = todo ? 0 : f.allDay ? D.num(f.endDate) - s + 1 : length(f); if (len > 0) endLbl.appendChild(h('em', { text: ' ' + (f.allDay ? len + '일' : D.dur(len)) }));
      val(sd, f.date); val(st, f.start); val(ed, f.endDate); val(et, f.end); val(place, f.place); val(until, f.until);
      endBox.hidden = todo; st.hidden = et.hidden = !todo && f.allDay;
      startRow.className = endBox.children[1].className = 'frow' + (!todo && f.allDay ? ' solo' : '');
      var beats = M.REPEATS.map(function (r) { return !r ? '반복 안 함' : r === 'week' ? '매주' : r === 'week2' ? '격주 (2주마다)' : M.repeatText({ repeat: r, date: f.date, days: [] }); });
      once('beats', beats.join('|'), function () { repeat.textContent = ''; beats.forEach(function (t, i) { repeat.appendChild(h('option', { value: M.REPEATS[i], text: t })); }); });
      repeat.value = f.repeat;
      days.hidden = !/^week2?$/.test(f.repeat); untilBox.hidden = !f.repeat;
      each(days, function (b) { b.setAttribute('aria-pressed', f.days.indexOf(+b.getAttribute('data-d')) >= 0 ? 'true' : 'false'); });
    }
    /* 단추를 다시 만들면 누르던 손가락 아래에서 사라진다 — 달라졌을 때만 새로 그린다 */
    function once(key, now, make) { if (drawn[key] !== now) { drawn[key] = now; make(); } }
    function each(el, fn) { Array.prototype.forEach.call(el.children, fn); }
    function val(el, v) { if (el.value !== v && root.document.activeElement !== el) el.value = v; }

    /* ── 바로 하기 ── 베끼기는 새로 적는 창으로 · 미루기는 고치던 것까지 함께 저장한다 (되풀이하는 것은 이번 것만) */
    function shortcut(label, note, say, fn) { return quick.appendChild(h('button', { type: 'button', 'aria-label': label + ' — ' + say, onclick: fn }, [h('b', { text: label }), h('small', { text: note })])); }
    function again() { var x = Object.assign({}, f, { repeat: '', days: [], until: '' }); finish(); open(c, null, { form: x, raw: x.title, plain: true, copy: true }, onClose); }
    function later(n) {
      var next = item(), gap = n - D.num(next.date);
      next.date = D.str(n); next.endDate = D.str(D.num(next.endDate) + gap); next = M.normalize(next);
      finish(); c.commit(M.save(it, o.on, next, 'one'), (it.repeat ? '이번 것만 ' : '') + D.mdw(n) + (next.start ? ' ' + next.start : '') + '(으)로 옮겼어요');
    }
    function many(t) { var n = D.num(base.date), todo = f.kind === 'todo' && !read; finish(); root.CalMany.open(c, { text: t, date: n, todo: todo }, onClose); }

    /* ── 저장 · 지우기 ── */
    function item() {
      return { id: it ? it.id : '', kind: f.kind, title: f.title || c.cat(f.cat).name, cat: f.cat, allDay: f.allDay, date: f.date, start: f.allDay && f.kind === 'event' ? '' : f.start, endDate: f.endDate, end: f.allDay ? '' : f.end,
        repeat: f.repeat, days: f.days, until: f.until, place: f.place, memo: f.memo, sample: it ? it.sample : false };
    }
    function save() {
      var next = M.normalize(item()); if (!next) return;
      if (!it) { finish(); c.commit(M.save(null, '', next), D.mdw(D.num(next.date)) + (next.kind === 'todo' ? '까지 할 일로' : '에') + ' 적었어요', D.num(next.date)); return; }
      var was = M.normalize(Object.assign(M.clone(it), fromItem(o))), rule = ['repeat', 'until'].some(function (k) { return was[k] !== next[k]; }) || was.days.join() !== next.days.join();
      if (JSON.stringify(pick(was)) === JSON.stringify(pick(next))) { finish(); return; }
      ask(rule ? ['next', 'all'] : ['one', 'next', 'all'], '되풀이하는 일정이에요', '어디까지 고칠까요?', function (scope) { finish(); c.commit(M.save(it, o.on, next, scope), '고쳤어요', D.num(next.date)); });
    }
    function remove() { ask(['one', 'next', 'all'], '되풀이하는 일정이에요', '어디까지 지울까요?', function (scope) { finish(); c.commit(M.remove(it, o.on, scope), '‘' + (it.title || '일정') + '’을(를) 지웠어요'); }); }
    function ask(which, head, msg, then) { if (!it.repeat) then('all'); else scope(which, head, msg).then(function (v) { if (v) then(v); }); }
    function finish() { saved = true; sheet.close(); }

    var body = h('div', { class: 'edit' }, [h('div', { class: 'title-in fld' }, [title, found, it ? quick : null]), h('div', { class: 'fld' }, [kind.el]), h('div', { class: 'fld' }, [cats]),
      h('div', { class: 'set' }, [allDay.el]), h('div', { class: 'fld' }, [startLbl, startRow]), endBox,
      h('div', { class: 'fld' }, [h('span', { class: 'lbl', text: '반복' }), repeat, days]), untilBox,
      h('label', { class: 'fld' }, [h('span', { class: 'lbl', text: '장소' }), place]), h('label', { class: 'fld' }, [h('span', { class: 'lbl', text: '메모' }), memo])]);
    update(); first = JSON.stringify([raw, base]);
    var foot = [{ label: '저장', kind: 'pri', id: 'e-save', onClick: save }];
    if (it) foot.unshift({ label: '', aria: '지우기', icon: 'trash', kind: 'danger', id: 'e-del', onClick: remove });
    var sheet = U.openSheet({ title: it ? (it.kind === 'todo' ? '할 일' : '일정') : pre.copy ? '하나 더 적기' : '새로 적기', body: body, foot: foot, focus: it ? null : pre.copy ? '#e-date' : '#e-title',
      tool: it || pre.copy ? null : { label: '여러 건', icon: 'list', id: 'e-many', aria: '여러 건 한꺼번에 적기', onClick: function () { many(raw); } },
      onClose: function () {
        live = null; if (onClose) onClose();
        if (!saved && changed()) U.toast('적던 것을 닫았어요', '다시 열기', function () { open(c, o, typed()); });
      } });
    function changed() { return !!raw.trim() && JSON.stringify([raw, base]) !== first; }
    function typed() { return { form: base, hand: hand, raw: raw, plain: plain, start: pre.start }; }
    live = function () { return !saved && (changed() || pre.form) ? Object.assign(typed(), { id: it ? it.id : '', on: o ? o.on : '' }) : null; };
  }
  /* 화면이 새로 열려도 이어서 적게 — draft: 지금 적고 있는 것(없으면 null) · resume: 그것으로 창을 다시 연다. 그사이 지워진 일정이면 새로 적는 창으로 */
  function draft() { return live ? live() : null; }
  function resume(c, d) { var it = d.id && root.CalStore.get(d.id); open(c, it ? { it: it, on: d.on } : null, { form: d.form, hand: d.hand, raw: d.raw, plain: d.plain, start: d.start }); }

  var GROUPS = { kind: ['kind'], when: ['date', 'start', 'endDate', 'end', 'allDay', 'days'], cat: ['cat'], repeat: ['repeat', 'days', 'until'], place: ['place'] };
  function pick(x) { return [x.kind, x.title, x.cat, x.allDay, x.date, x.start, x.endDate, x.end, x.repeat, x.days, x.until, x.place, x.memo]; }
  function length(f) { return (D.num(f.endDate) - D.num(f.date)) * 1440 + D.toMin(f.end || '00:00') - D.toMin(f.start || '00:00'); }
  /* 시각을 안 적었을 때 — 오늘이면 다음 정각, 다른 날이면 출근 시각 */
  function times(c, n) { var m = n === c.today ? Math.min(1380, (Math.floor(c.now % 1440 / 60) + 1) * 60) : D.toMin(c.prefs.workFrom); return { start: D.toHM(m), end: D.toHM(m + 60), endDate: D.str(n + (m + 60 >= 1440 ? 1 : 0)) }; }
  function blank(c, pre) {
    var n = pre.date === undefined ? c.day : pre.date, f = { kind: pre.kind || 'event', title: '', cat: c.cats[0].id, allDay: false, date: D.str(n), start: '', endDate: D.str(n), end: '', repeat: '', days: [], until: '', place: '', memo: '' };
    if (pre.start !== undefined) { f.start = D.toHM(pre.start); f.end = D.toHM(pre.end); f.endDate = D.str(n + Math.floor(pre.end / 1440)); }
    else if (f.kind === 'event') Object.assign(f, times(c, n));
    return f;
  }
  function fromItem(o) {
    var it = o.it, span = D.num(it.endDate) - D.num(it.date), n = D.num(o.on);
    return { kind: it.kind, title: it.title, cat: it.cat, allDay: it.kind === 'event' && it.allDay, date: o.on, start: it.start, endDate: D.str(n + span), end: it.end, repeat: it.repeat, days: it.days.slice(), until: it.until, place: it.place, memo: it.memo };
  }
  function describe(f) {
    var s = D.num(f.date), e = D.num(f.endDate), t = D.mdw(s);
    if (f.kind === 'todo') t += (f.start ? ' ' + f.start : '') + '까지 할 일';
    else if (f.allDay) t += e > s ? ' – ' + D.mdw(e) : ' 종일';
    else t += ' ' + f.start + ' – ' + (e > s && !(e === s + 1 && f.end <= f.start) ? D.md(e) + ' ' : '') + f.end;
    return [t, f.repeat ? M.repeatText(f) + (f.until ? ' (' + D.md(D.num(f.until)) + '까지)' : '') : '', f.place].filter(Boolean).join(' · ');
  }
  /* 되풀이하는 일정을 어디까지 → Promise<'one'|'next'|'all'|null> */
  function scope(which, head, msg) {
    var all = { one: '이 일정만', next: '이 날부터 뒤로 모두', all: '지난 것까지 모두' };
    return U.choose({ title: head, message: msg, options: which.map(function (v) { return { value: v, label: all[v] }; }) });
  }

  root.CalEdit = { open: open, scope: scope, describe: describe, draft: draft, resume: resume };
})(window);
