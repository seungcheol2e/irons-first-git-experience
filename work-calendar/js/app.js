/* 업무 캘린더 — 화면을 묶는 곳. 무엇을 보고 있는지(v)와 저장된 일정(CalStore)으로 화면을 그린다 */
(function (root) {
  'use strict';
  var doc = root.document, D = root.CalDate, M = root.CalModel, S = root.CalStore, U = root.CalUI, R = root.CalRows;
  var Month = root.CalMonth, Week = root.CalWeek, Edit = root.CalEdit, Many = root.CalMany, h = U.h, $ = function (id) { return doc.getElementById(id); };
  var TABS = ['month', 'week', 'list', 'todo'];

  var v = { tab: 'month', day: D.today(), month: D.monthStart(D.today()), today: D.today(), allHours: false, showDone: false, find: '', cat: '', past: false, navAt: 0 };
  var cache = Object.create(null);

  function wide() { return root.innerWidth >= 980; }
  function tab() { return v.tab === 'todo' && wide() ? 'month' : v.tab; }

  /* 화면 조각에 넘기는 것 — 지금 보는 자리 + 일정을 읽는 법 + 할 수 있는 일 */
  function ctx() {
    var cats = S.cats(), by = Object.create(null), prefs = S.prefs(), last = cats[cats.length - 1];
    cats.forEach(function (x) { by[x.id] = { id: x.id, name: x.name, rgb: M.rgb(x.color) }; });
    return {
      today: v.today, now: v.today * 1440 + D.nowMin(), day: v.day, month: v.month, prefs: prefs, cats: cats, allHours: v.allHours, navAt: v.navAt, tight: !$('note').hidden,
      days: prefs.days || (wide() ? 7 : root.innerWidth >= 600 ? 5 : 1),
      cat: function (id) { return by[id] || by[last.id]; },
      occs: function (a, b) { var k = a + '|' + b; return cache[k] || (cache[k] = M.occurrences(S.items(), a, b)); },
      select: select, show: show, open: function (o) { Edit.open(ctx(), o); }, create: function (pre, done) { Edit.open(ctx(), null, pre, done); }, commit: commit, tick: tick, move: move, redraw: function () { pane(); },
      setDays: function (n) { S.setPrefs({ days: n }); }, foldHours: function () { v.allHours = !v.allHours; pane(); }
    };
  }

  /* ── 고치기 ── 모두 여기를 지나고, 언제나 되돌릴 수 있다 */
  function commit(change, msg, day) {
    var undo = S.apply(change); S.askDurable();
    if (day !== undefined) reveal(day);
    U.toast(msg, '되돌리기', function () { S.undo(undo); });
  }
  function tick(o) { var next = M.toggleDone(o.it, o.on); next.updatedAt = Date.now(); if (o.done) S.apply({ put: [next], del: [] }); else commit({ put: [next], del: [] }, '끝냈어요'); }
  function move(o, day, sm, em) {
    var next = M.normalize(M.moved(o, day, sm, em)), when = D.mdw(day) + (o.allDay ? '' : ' ' + next.start);
    next.sample = o.it.sample;
    if (!o.it.repeat) { commit(M.save(o.it, o.on, next), when + '(으)로 옮겼어요'); return; }
    Edit.scope(['one', 'next', 'all'], '되풀이하는 일정이에요', '어디까지 옮길까요?').then(function (k) { if (k) commit(M.save(o.it, o.on, next, k), when + '(으)로 옮겼어요'); else pane(); });
  }

  /* ── 옮겨 다니기 ── */
  function setTab(t) {
    if (t === v.tab) { root.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    v.tab = t; v.past = false; if (t === 'month' || t === 'list') v.month = D.monthStart(v.day);
    try { root.sessionStorage.setItem('workcal.tab', t); } catch (e) { /* 없어도 된다 */ }
    render('in-u'); root.scrollTo(0, 0);
  }
  function go(dir) {
    v.navAt = Date.now();
    if (tab() === 'week') { v.day += dir * (ctx().days === 1 ? 1 : 7); v.month = D.monthStart(v.day); }
    else { v.month = D.addMonths(v.month, dir); v.day = D.monthStart(v.today) === v.month ? v.today : v.month; }
    render(dir > 0 ? 'in-r' : 'in-l');
  }
  function goToday() { var d = v.today - v.day; v.day = v.today; v.past = false; if (tab() !== 'week' && v.month === D.monthStart(v.today)) d = 0; v.month = D.monthStart(v.today); render(d > 0 ? 'in-r' : d < 0 ? 'in-l' : ''); }
  function select(n, focus) {
    v.day = n;
    if (tab() === 'month' && Month.select($('pane'), n, focus)) { day(); return; }
    if (tab() === 'month') { var dir = n > v.month ? 'in-r' : 'in-l'; v.month = D.monthStart(n); render(dir); var el = $('pane').querySelector('.d.sel'); if (focus && el) el.focus(); return; }
    v.month = D.monthStart(n); head(); pane(); day();
  }
  function show(n) { v.day = n; v.month = D.monthStart(n); v.tab = 'month'; render('in-u'); root.scrollTo(0, 0); }
  /* 새로 적거나 고친 날이 화면에 보이게 */
  function reveal(n) {
    v.day = n; if (tab() !== 'list' || n < v.month || n >= D.addMonths(v.month, 3)) v.month = D.monthStart(n);
    render();
  }

  /* ── 그리기 ── */
  function render(anim) { doc.documentElement.setAttribute('data-accent', S.prefs().accent); note(); head(); pane(anim); day(); todo(); }
  function head() {
    var t = tab(), p = D.parts(v.month), c = ctx(), sub = [], title = (wide() ? p.y + '년 ' : '') + p.m + '월', here = v.month === D.monthStart(v.today);
    if (t === 'todo') {
      var open = R.todos(c).open, late = open.filter(function (o) { return o.s < v.today; }).length, now = open.filter(function (o) { return o.s === v.today; }).length;
      title = '할 일'; sub = [open.length + '개 남음', late ? '지난 것 ' + late : '', now ? '오늘까지 ' + now : ''];
    } else if (t === 'week') {
      var s = Week.span(c); if (s.n > 1) { p = D.parts(s.from + 3); title = (wide() ? p.y + '년 ' : '') + p.m + '월'; }
      sub = [s.n > 1 ? D.short(s.from) + ' – ' + D.short(s.to) : D.parts(v.day).d + '일 ' + D.DOW[D.dow(v.day)] + '요일', s.n === 1 ? D.away(v.day, v.today) : '', D.weekNo(s.n > 1 ? s.from + 3 : v.day).w + '주차'];
    } else {
      var end = v.month + D.daysIn(p.y, p.m) - 1, q = D.parts(v.today), n = c.occs(v.month, end).filter(function (o) { return !o.todo; }).length;
      sub = [wide() ? '' : p.y + '년', here ? '오늘 ' + q.d + '일 ' + D.DOW[D.dow(v.today)] + '요일' : '일정 ' + n + '개', here && wide() ? D.weekNo(v.today).w + '주차 · 일정 ' + n + '개' : ''];
    }
    $('title').textContent = title; $('sub').textContent = sub.filter(Boolean).join(' · ');
    doc.title = '업무 캘린더';
    $('app').setAttribute('data-tab', t);
    Array.prototype.forEach.call(doc.querySelectorAll('.tabbar button'), function (b) { var on = b.getAttribute('data-tab') === t; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    doc.querySelector('.tabbar').style.setProperty('--i', TABS.indexOf(t));
  }
  function pane(anim) {
    var el = $('pane'), t = tab(), c = ctx();
    if (t === 'month') Month.render(el, c); else if (t === 'week') Week.render(el, c); else if (t === 'list') list(el, c); else el.textContent = '';
    if (anim) { var inner = t === 'list' ? el.lastChild : el.querySelector('.card') || el.firstChild; if (inner) inner.classList.add(anim); }
  }
  function list(el, c) {
    var box = el.querySelector('#found'), q = { text: v.find, cat: v.cat, past: v.past, showPast: function () { v.past = true; pane(); } };
    if (!box) {
      el.textContent = '';
      var find = h('input', { type: 'search', id: 'find', placeholder: '일정 찾기 — 제목 · 장소 · 메모', 'aria-label': '일정 찾기', autocomplete: 'off', enterkeyhint: 'search', oninput: function () { v.find = find.value; pane(); } });
      find.value = v.find;
      el.appendChild(h('div', { class: 'find', html: U.ic('search') }, [find])); el.appendChild(h('div', { class: 'pick-row', role: 'group', 'aria-label': '분류로 거르기' })); box = h('div', { id: 'found' }); el.appendChild(box);
    }
    var picks = el.querySelector('.pick-row'); picks.textContent = '';
    [{ id: '', name: '전체' }].concat(c.cats).forEach(function (x) { picks.appendChild(h('button', { type: 'button', class: 'chip', 'aria-pressed': v.cat === x.id ? 'true' : 'false', style: x.color ? '--c:' + M.rgb(x.color) : null, onclick: function () { v.cat = x.id; pane(); } }, [x.id ? h('i', { class: 'dot' }) : null, x.name])); });
    box.textContent = ''; box.appendChild(R.list(c, q));
  }
  /* 다시 그려도 누르고 있던 줄에서 자리를 잃지 않게 */
  function keep(el, fn) {
    var a = doc.activeElement, i = a && el.contains(a) ? Array.prototype.indexOf.call(el.querySelectorAll('button'), a) : -1;
    fn(); if (i >= 0) { var b = el.querySelectorAll('button'); if (b.length) b[Math.min(i, b.length - 1)].focus({ preventScroll: true }); }
  }
  function day() { var el = $('day'); keep(el, function () { el.textContent = ''; el.appendChild(R.day(ctx())); }); }
  function todo() { var el = $('todo'); keep(el, function () { el.textContent = ''; el.appendChild(R.todo(ctx(), v.showDone, function () { v.showDone = !v.showDone; todo(); })); }); }
  /* 머리 밑 한 줄 — 저장이 잘 안 되는 때 · 계정에서 불러오는 동안 · 예시 일정 */
  function note() {
    var el = $('note'), w = S.where(), bad = S.trouble(), text = '', ex = false;
    if (w === 'none') text = '이 화면에서는 일정을 저장할 수 없어요. 닫기 전에 설정에서 파일로 내보내 두세요.';
    else if (bad === 'lost' || bad === 'denied') text = '계정에 연결하지 못해서 지금은 이 브라우저에만 저장돼요.';
    else if (bad === 'full') text = '계정의 저장 공간이 가득 찼어요. 지난 일정을 파일로 내보낸 뒤 지워 주세요.';
    else if (bad === 'late') text = '계정에 연결이 늦어지고 있어요. 지금 적는 것은 이 브라우저에 두었다가 이어지면 올려요.';
    else if (w === 'wait' && !S.items().length) text = '일정을 불러오고 있어요…';
    else if (S.hasExamples()) { text = '지금 보이는 것은 예시예요'; ex = true; }
    el.hidden = !text; el.className = 'banner' + (w === 'none' || bad ? ' warn' : ''); el.textContent = '';
    if (text) el.appendChild(h('span', { text: text }));
    if (ex) el.appendChild(h('button', { type: 'button', text: '비우고 시작하기', onclick: function () { S.dropExamples(); U.toast('이제 내 일정을 적어 보세요'); } }));
  }

  /* ── 손과 자판 ── */
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || U.busy() || /^(?:INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var k = e.code, t = { Digit1: 'month', Digit2: 'week', Digit3: 'list' }[k];
    if (t) setTab(t); else if (k === 'KeyN') Edit.open(ctx(), null, { kind: tab() === 'todo' ? 'todo' : 'event' }); else if (k === 'KeyT') goToday(); else if (k === 'ArrowLeft') go(-1); else if (k === 'ArrowRight') go(1); else if (k === 'Slash') find(); else return;
    e.preventDefault();
  }
  function find() { if (v.tab !== 'list') setTab('list'); var el = $('find'); el.focus(); el.select(); }
  /* 옆으로 쓸어 넘기기 — 화면 가장자리에서 시작한 것은 브라우저의 뒤로 가기에 맡긴다 */
  function swipe(el) {
    var x = null, y, at;
    el.addEventListener('touchstart', function (e) { var t = e.touches[0]; x = e.touches.length === 1 && t.clientX > 24 && t.clientX < root.innerWidth - 24 && !e.target.closest('.pick-row,input') ? t.clientX : null; y = t.clientY; at = Date.now(); }, { passive: true });
    el.addEventListener('touchend', function (e) { if (x === null || tab() === 'list') return; var t = e.changedTouches[0], dx = t.clientX - x, dy = t.clientY - y; x = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - at < 700) go(dx < 0 ? 1 : -1); }, { passive: true });
  }
  /* 1분마다 — 지금 줄과 '40분 뒤'를 고치고, 날이 바뀌었으면 오늘을 옮긴다 */
  var minute = D.nowMin();
  function clock() {
    var t = D.today(), m = D.nowMin();
    if (t !== v.today) { if (v.day === v.today) { v.day = t; v.month = D.monthStart(t); } v.today = t; minute = m; render(); return; }
    if (m === minute) return; minute = m;
    if (tab() === 'week') Week.now(ctx()); day();
  }

  /* Claude에서 열어 둔 채 앱이 새 판으로 바뀌면 화면이 새로 열린다 — 보던 자리와 적던 창을 넘겨받는다 */
  function carry() {
    var hot = root.claude && root.claude.hot, n = function (x) { return typeof x === 'number' && x > 0; };
    if (!hot || !hot.snapshot || !hot.ready) return;
    hot.snapshot(function () { return { tab: v.tab, day: v.day, month: v.month, find: v.find, cat: v.cat, draft: Edit.draft() || Many.draft() }; });
    hot.ready(function (d) {
      if (!d || TABS.indexOf(d.tab) < 0 || !n(d.day) || !n(d.month)) return;
      v.tab = d.tab; v.day = d.day; v.month = D.monthStart(d.month); v.find = d.find || ''; v.cat = d.cat || ''; render();
      if (d.draft && !U.busy()) { if (d.draft.form) Edit.resume(ctx(), d.draft); else if (d.draft.text) Many.open(ctx(), d.draft); }
    });
  }

  function start() {
    U.hydrateIcons(); S.init();
    try { var t = root.sessionStorage.getItem('workcal.tab'); if (TABS.indexOf(t) >= 0) v.tab = t; } catch (e) { /* 없어도 된다 */ }
    S.showExamples(root.CalSample.make(v.today));
    S.onChange(function (what) { cache = Object.create(null); if (what === 'cloud' && S.where() !== 'wait' && S.showExamples(root.CalSample.make(v.today))) return; render(); });
    $('btn-prev').onclick = function () { go(-1); }; $('btn-next').onclick = function () { go(1); }; $('btn-today').onclick = goToday; $('btn-find').onclick = find;
    $('btn-set').onclick = function () { root.CalSettings.open(ctx); };
    $('btn-new').onclick = $('fab').onclick = function () { Edit.open(ctx(), null, { kind: tab() === 'todo' ? 'todo' : 'event' }); };
    Array.prototype.forEach.call(doc.querySelectorAll('.tabbar button'), function (b) { b.onclick = function () { setTab(b.getAttribute('data-tab')); }; });
    doc.addEventListener('keydown', onKey); swipe($('pane'));
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) { S.refresh(); clock(); } });
    root.addEventListener('focus', clock); root.setInterval(clock, 15000);
    var size = root.innerWidth + 'x' + (wide() ? root.innerHeight : 0), raf = 0;
    root.addEventListener('resize', function () { root.cancelAnimationFrame(raf); raf = root.requestAnimationFrame(function () { var s = root.innerWidth + 'x' + (wide() ? root.innerHeight : 0); if (s !== size) { size = s; render(); } }); });
    render(); carry();
  }
  start();
})(window);
