/* IRON LOG — 화면 (작성 · 미리보기 · 기록)
   지금 쓰는 일지(log) 하나를 고치면 → 잠깐 뒤 자동 저장 + 카드 다시 그림. 캡처는 미리 만들어 둔 PNG를 바로 클립보드로. */
(function (root) {
  'use strict';
  var doc = root.document, F = root.IronFmt, M = root.IronModel, P = root.IronParse, S = root.IronStore, C = root.IronClip, U = root.IronUI, Card = root.IronCard;
  var h = U.h, $ = function (id) { return doc.getElementById(id); };

  var COMMON_NAMES = ['벤치프레스', '인클라인 벤치프레스', '덤벨 벤치프레스', '인클라인 덤벨프레스', '체스트 프레스', '케이블 크로스오버', '펙덱 플라이', '딥스', '푸시업',
    '스쿼트', '프론트 스쿼트', '레그프레스', '레그 익스텐션', '레그 컬', '런지', '불가리안 스플릿 스쿼트', '힙 쓰러스트', '카프 레이즈',
    '데드리프트', '루마니안 데드리프트', '바벨 로우', '덤벨 로우', '시티드 로우', '랫풀다운', '풀업', '친업', '페이스 풀',
    '오버헤드 프레스', '덤벨 숄더프레스', '사이드 레터럴 레이즈', '리어 델트 플라이', '바벨 컬', '덤벨 컬', '해머 컬', '트라이셉스 푸시다운', '라잉 트라이셉스 익스텐션',
    '행잉 레그레이즈', '크런치', '플랭크', '케이블 크런치',
    '실내 자전거', '러닝머신', '천국의 계단', '일립티컬', '로잉머신', '줄넘기', '러닝', '걷기', '수영', '유산소', '스트레칭'];

  var log = null, settings = null, tab = 'write';
  var dirty = false, saveTimer = 0, previewRaf = 0, blobTimer = 0;
  var pendingSet = null, settingsTimer = 0;                 /* 화면에는 반영했지만 아직 저장하지 않은 설정 */
  var shot = { version: 0, stale: false, blob: null, blobVersion: -1 };   /* 캡처용 PNG — 그릴 때마다 version이 오르고, 잠깐 뒤 그 판의 PNG를 만들어 둔다 */
  var seen = { at: 0, today: false }, AWAY = 3 * 3600 * 1000;   /* 마지막으로 쓰던 때 · 열 때 '오늘' 일지였는지 (켜 둔 채 날이 바뀌었는지 보려고) */

  /* ── 저장 ── */
  function touch() {
    log.updatedAt = Date.now(); dirty = true;
    root.clearTimeout(saveTimer);
    saveTimer = root.setTimeout(flushSave, 300);
    schedulePreview();
    renderHeader();
    markSeen();
  }
  /* 고친 것이 있을 때만 쓴다 — 열어만 둔 탭이 닫히면서, 다른 탭에서 더 고친 일지를 옛것으로 덮지 않게 */
  function flushSave() {
    root.clearTimeout(saveTimer); saveTimer = 0;
    if (!log || !dirty) return;
    dirty = false;
    S.putLog(log, { keepTime: true });
    S.setCurrentId(M.isEmpty(log) ? '' : log.id);
    $('persist-note').hidden = S.isPersistent();
    if (!M.isEmpty(log)) S.askDurable();
  }

  /* 설정은 모두 여기로 바꾼다. 화면의 값은 바로 바뀌고, 막대를 끄는 동안(later)에는 저장만 잠깐 미룬다 —
     미뤄 둔 값이 있는 채로 다른 설정을 바꿔도 막대가 되돌아가지 않게, 아직 저장하지 않은 것(pendingSet)을 모아 함께 쓴다 */
  function changeSettings(patch, later) {
    pendingSet = Object.assign(pendingSet || {}, patch);
    settings = mergedSettings();
    root.clearTimeout(settingsTimer);
    if (later) settingsTimer = root.setTimeout(flushSettings, 250); else flushSettings();
    applyAccent(); renderControls(); schedulePreview();
  }
  function mergedSettings() { return S.cleanSettings(Object.assign({}, S.getSettings(), pendingSet || {})); }
  function flushSettings() {
    root.clearTimeout(settingsTimer);
    var patch = pendingSet; pendingSet = null;
    if (patch) settings = S.setSettings(patch);
  }

  /* 다른 탭에서 바뀌었을 때 — 여기서 고치던 것이 없으면 그쪽 것으로 맞춘다 */
  function onExternal() {
    settings = mergedSettings();
    var theirs = S.getLog(log.id);
    if (!dirty && theirs && theirs.updatedAt > log.updatedAt) { var was = log.date; log = clone(theirs); if (log.date !== was) noteDay(); renderAll(); }
    applyAccent(); renderControls(); schedulePreview();
    if (tab === 'history') renderHistory();
  }

  /* 오늘 일지 — 쓰던 것이 오늘 것이면 그것, 아니면 오늘 날짜의 것, 없으면 빈 일지 */
  function todayLog() {
    var today = M.today(), cur = S.getLog(S.getCurrentId()), mine = cur && cur.date === today ? cur : S.findByDate(today);
    return mine ? clone(mine) : M.blankLog(today);
  }
  function markSeen() { seen.at = Date.now(); }
  function noteDay() { seen.today = log.date === M.today(); }   /* 일지를 열 때 · 날짜를 고칠 때만 — 자정을 넘겨 계속 쓰는 동안에는 바뀌지 않는다 */
  function onLeave() { flushSave(); flushSettings(); markSeen(); }
  /* 돌아왔을 때 — 다른 탭의 것을 읽고, 켜 둔 채로 날이 바뀌었으면 처음 열 때처럼 오늘 일지로 (어제 일지에 오늘 운동을 적지 않게).
     자정 무렵 잠깐 다녀온 것이면 쓰던 일지를 그대로 둔다 */
  function onReturn() {
    if (!log) return;
    S.refresh();
    var empty = M.isEmpty(log), long = Date.now() - seen.at > AWAY;
    if (seen.today && log.date !== M.today() && (empty || long)) {
      setLog(todayLog(), empty ? null : { tab: 'write' });
      if (!empty) U.toast('날이 바뀌어 오늘 일지를 열었어요 · 지난 일지는 기록에 있어요', 3800);
    }
    markSeen(); renderHeader();   /* 머리글의 '오늘'도 다시 본다 */
  }
  /* 창을 켜 둔 채 밤을 넘긴 컴퓨터 — 돌아왔다는 신호가 없으므로 오래 쉬었다가 처음 만질 때 본다 */
  function onTouchAfterRest() { if (Date.now() - seen.at > AWAY) onReturn(); else markSeen(); }

  /* ── 지금 일지 바꾸기 ── */
  function setLog(next, opts) {
    flushSave();
    log = next; noteDay();
    S.setCurrentId(M.isEmpty(log) ? '' : log.id);
    renderAll();
    if (opts && opts.tab) setTab(opts.tab);
  }
  /* 밖에서 온 일지 (링크 · 붙여넣기 · 스킬) — 같은 내용이 이미 있으면 그 일지를 연다 (두 번 열어도 하나만) */
  function adopt(incoming, opts, from) {
    var same = S.findSame(incoming);
    if (same) { same = clone(same); if (from && same.from !== from) { same.from = from; S.putLog(same, { keepTime: true }); } setLog(same, opts); return false; }
    incoming.id = M.newId(); incoming.from = from || ''; incoming.createdAt = incoming.updatedAt = Date.now();
    S.putLog(incoming, { keepTime: true });
    setLog(incoming, opts);
    return true;
  }
  function newLog() {
    if (log && M.isEmpty(log)) { log.date = M.today(); noteDay(); renderAll(); setTab('write'); focusFirstName(); U.toast('새 일지예요'); return; }
    setLog(M.blankLog(), { tab: 'write' });
    focusFirstName();
    U.toast('새 일지를 시작했어요');
  }
  function focusFirstName() { var el = doc.querySelector('#ex-list .ex-name'); if (el && root.matchMedia && root.matchMedia('(min-width:980px)').matches) el.focus(); }

  /* ── 머리 · 탭 ── */
  function renderHeader() {
    var d = F.dateParts(log.date);
    $('hdr-sub').textContent = d ? d.md + ' ' + d.dowLong + (log.date === M.today() ? ' · 오늘' : '') : '웨이트 트레이닝 일지';
  }
  function setTab(next) {
    tab = next === 'preview' || next === 'history' ? next : 'write';
    $('app').setAttribute('data-tab', tab);
    Array.prototype.forEach.call(doc.querySelectorAll('.tabbar button'), function (b) {
      var on = b.getAttribute('data-tab') === tab || (tab === 'preview' && b.getAttribute('data-tab') === 'write' && wide());
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (tab === 'history') { flushSave(); renderHistory(); }   /* 적자마자 와도 방금 적은 것이 보이게 */
    if (previewShown() && (shot.stale || tab === 'preview')) drawPreview();   /* 사파리(WebKit)는 숨겼다가 다시 보인 캔버스를 비워 보일 때가 있다 → 미리보기를 열 때는 늘 다시 그린다 */
    root.scrollTo(0, 0);
  }
  function wide() { return !!(root.matchMedia && root.matchMedia('(min-width:980px)').matches); }
  function applyAccent() {
    doc.documentElement.setAttribute('data-accent', settings.accent);
    Array.prototype.forEach.call(doc.querySelectorAll('.swatch'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-accent') === settings.accent)); });
  }

  /* ── 작성: 날짜 · 운동 시간 · 제목 ── */
  function renderMeta() {
    $('f-date').value = log.date;
    $('f-date').max = M.addDays(M.today(), 1);
    var hh = Math.floor(log.minutes / 60), mm = log.minutes % 60;
    $('f-hours').value = hh ? String(hh) : '';
    $('f-mins').value = mm ? String(mm) : '';
    $('f-title').value = log.title;
    $('f-place').value = log.place;
  }
  function digits(el, max) { var v = el.value.replace(/\D+/g, '').slice(0, max); if (v !== el.value) el.value = v; return v; }
  function readDuration(normalize) {
    var hh = +digits($('f-hours'), 2) || 0, mm = +digits($('f-mins'), 3) || 0;
    var total = Math.min(hh * 60 + mm, M.LIMITS.minutes);
    if (total !== log.minutes) { log.minutes = total; touch(); }
    if (normalize) renderMeta();   /* 75분 → 1시간 15분 */
  }

  /* ── 작성: 운동 목록 ── */
  var FIELDS = { kg: ['무게', 'kg'], reps: ['횟수', '회'], minutes: ['시간(분)', '분'], sets: ['세트', '세트'] };
  function numField(field, r) {
    var label = FIELDS[field][0], unit = FIELDS[field][1];
    var input = h('input', { type: 'text', inputmode: field === 'kg' ? 'decimal' : 'numeric', 'data-f': field, placeholder: label, 'aria-label': field === 'minutes' ? label : label + ' (' + unit + ')', autocomplete: 'off', maxlength: field === 'kg' ? '7' : '4', enterkeyhint: 'next' });
    input.value = r[field] ? String(r[field]) : '';
    return h('label', { class: 'num' }, [input, h('span', { text: unit })]);
  }
  /* 횟수 대신 분으로 적는 운동인가 — 손으로 고른 것 → 이미 적은 줄 → 지난번에 적은 방식 → 이름(유산소) 차례로 본다 */
  function timed(ex) {
    if (ex.by) return ex.by === 'minutes';
    var last = ex.name ? S.lastRowsFor(ex.name, log.id) : null, said = ex.rows.concat(last ? last.rows : []).filter(function (r) { return r.reps || r.minutes; })[0];
    return said ? !!said.minutes : M.byTime(ex.name);
  }
  /* 줄마다 보일 칸 — 'r' 무게 × 횟수 × 세트 · 'm' 무게 × 분 × 세트 · 't' 분 × 세트 (유산소에는 무게 칸이 없다 — 무게가 적혀 있으면 보인다) */
  function rowKinds(ex) {
    var t = timed(ex), noKg = M.byTime(ex.name) && !ex.rows.some(function (r) { return r.kg; });
    return ex.rows.map(function (r) { return r.reps || !(r.minutes || t) ? 'r' : noKg ? 't' : 'm'; }).join('');
  }
  function rowEl(ex, r, kind) {
    var parts = [];
    (kind === 't' ? ['minutes', 'sets'] : ['kg', kind === 'm' ? 'minutes' : 'reps', 'sets']).forEach(function (f, i) {
      if (i) parts.push(h('span', { class: 'x', 'aria-hidden': 'true', text: '×' }));
      parts.push(numField(f, r));
    });
    parts.push(h('button', { type: 'button', class: 'ibtn', 'data-act': 'row-del', 'aria-label': '이 줄 지우기', html: U.ic('minus') }));
    return h('div', { class: 'row' + (kind === 't' ? ' time' : '') + (ex.rows.length === 1 ? ' solo' : ''), 'data-row': r.id }, parts);
  }
  function rowsEl(ex, kinds) { return h('div', { class: 'rows' }, ex.rows.map(function (r, i) { return rowEl(ex, r, kinds.charAt(i)); })); }
  function addLabel(kinds) { return kinds.indexOf('r') >= 0 ? '+ 무게 · 횟수가 다른 세트' : kinds.indexOf('m') >= 0 ? '+ 무게 · 시간이 다른 세트' : '+ 시간이 다른 세트'; }
  function exEl(ex, i) {
    var kinds = rowKinds(ex), name = h('input', { type: 'text', class: 'ex-name', 'data-f': 'name', placeholder: '운동명', maxlength: String(M.LIMITS.name), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'next', 'aria-label': (i + 1) + '번째 운동명' });
    name.value = ex.name;
    return h('div', { class: 'card ex', 'data-ex': ex.id, 'data-kinds': kinds }, [
      h('div', { class: 'ex-top' }, [h('span', { class: 'ex-no', 'aria-hidden': 'true', text: (i < 9 ? '0' : '') + (i + 1) }), name,
        h('button', { type: 'button', class: 'ibtn', 'data-act': 'ex-menu', 'aria-label': '운동 메뉴', 'aria-haspopup': 'menu', html: U.ic('more') })]),
      rowsEl(ex, kinds),
      h('div', { class: 'ex-foot' }, [h('button', { type: 'button', class: 'link', 'data-act': 'row-add', text: addLabel(kinds) }), sideEl(ex, kinds)])
    ]);
  }
  /* 카드 오른쪽 아래 — 숫자를 아직 안 적었으면 지난번 기록(누르면 그대로 채운다), 처음 하는 운동이면 '분으로 적기'.
     숫자만 적고 이름을 빠뜨렸으면 그렇다고 알린다 (이름이 없으면 카드에 안 나온다) */
  function sideEl(ex, kinds) {
    var empty = !ex.rows.some(M.rowHasValue), byReps = kinds.indexOf('r') >= 0;
    if (!empty && !ex.name) return h('span', { class: 'last need', text: '운동명을 적어 주세요' });
    var last = empty && ex.name ? S.lastRowsFor(ex.name, log.id) : null;
    if (last) {
      var d = F.dateParts(last.date);
      return h('button', { type: 'button', class: 'link last', 'data-act': 'fill-last', title: '지난번 기록으로 채우기', text: '지난번 ' + (d ? d.mdDot + ' · ' : '') + last.rows.map(F.rowText).join(' / ') });
    }
    return empty || (byReps && M.byTime(ex.name)) ? h('button', { type: 'button', class: 'link unit', 'data-act': 'unit', text: unitLabel(byReps) }) : null;
  }
  function unitLabel(byReps) { return byReps ? '분으로 적기' : '횟수로 적기'; }
  function renderExercises() {
    var list = $('ex-list');
    closeSug();
    list.textContent = '';
    log.exercises.forEach(function (ex, i) { list.appendChild(exEl(ex, i)); });
    renderCount();
  }
  function renderCount() { var n = F.visibleExercises(log).length; $('ex-count').textContent = n ? String(n) : ''; }

  /* ── 골라 쓰기 — 운동명 · 위치 칸에 들어가면 써 본 것들이 칩으로 뜬다 (늘 같은 이름으로 적히게).
        쓰는 만큼 걸러지고, 첫소리만 쳐도 찾는다 (ㅂㅊ → 벤치프레스). 아이폰의 datalist는 세 개만 보여서 직접 만들었다 ── */
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  var sug = { box: null, input: null, hold: false, timer: 0 };
  function squeeze(t) { return String(t).toLowerCase().replace(/\s+/g, ''); }
  function initials(t) { return Array.from(t).map(function (c) { var k = c.charCodeAt(0) - 0xAC00; return k >= 0 && k < 11172 ? CHO.charAt(Math.floor(k / 588)) : c; }).join(''); }
  /* 0 = 앞이 같음 · 1 = 안에 들어 있음 · 2 = 첫소리로 맞음 (쓰는 중인 마지막 글자 포함) · -1 = 안 맞음 */
  function matchRank(name, q) {
    if (!q) return 0;
    var n = squeeze(name), at = n.indexOf(q);
    if (at >= 0) return at ? 1 : 0;
    var head = q.slice(0, -1), tail = initials(q.slice(-1)), ni = initials(n);
    if (ni.indexOf(q) >= 0) return 2;
    if (head && CHO.indexOf(tail) >= 0) { at = n.indexOf(head); if (at >= 0 && ni.charAt(at + head.length) === tail) return 2; }
    return -1;
  }
  function sugItems(input) {
    var q = squeeze(input.value), now = input.value.trim(), taken = Object.create(null), pool, ranked = [[], [], []];
    if (input.id === 'f-place') pool = S.placeNames();
    else {
      pool = S.exerciseNames().concat(COMMON_NAMES);
      log.exercises.forEach(function (ex) { if (ex.name) taken[ex.name] = 1; });
    }
    pool.forEach(function (n) { if (n === now || taken[n]) return; taken[n] = 1; var r = matchRank(n, q); if (r >= 0) ranked[r].push(n); });
    return ranked[0].concat(ranked[1], ranked[2]).slice(0, 14);
  }
  function isSugInput(el) { return !!el && (el.id === 'f-place' || (el.classList && el.classList.contains('ex-name'))); }
  function closeSug() {
    root.clearTimeout(sug.timer);
    if (sug.box && sug.box.parentNode) sug.box.parentNode.removeChild(sug.box);
    sug.box = sug.input = null; sug.hold = false;
  }
  function renderSug(input) {
    if (sug.input && sug.input !== input) closeSug();
    root.clearTimeout(sug.timer); sug.input = input; sug.hold = false;
    var items = sugItems(input);
    if (!items.length) { if (sug.box && sug.box.parentNode) sug.box.parentNode.removeChild(sug.box); return; }
    if (!sug.box) {
      sug.box = h('div', { class: 'sug', role: 'group', 'aria-label': input.id === 'f-place' ? '써 본 위치' : '운동명 고르기' });
      sug.box.addEventListener('mousedown', function (e) { e.preventDefault(); });          /* 누르는 동안 쓰던 칸에서 커서가 빠지지 않게 */
      sug.box.addEventListener('pointerdown', function () { sug.hold = true; root.clearTimeout(sug.timer); });
      sug.box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) pickSug(b.textContent); });
      sug.box.addEventListener('keydown', onSugKey);
    }
    sug.box.textContent = '';
    items.forEach(function (n) { sug.box.appendChild(h('button', { type: 'button', tabindex: '-1', text: n })); });
    sug.box.scrollLeft = 0;
    var host = input.closest(input.id === 'f-place' ? '.frow' : '.ex-top');
    if (host.nextSibling !== sug.box) host.parentNode.insertBefore(sug.box, host.nextSibling);
  }
  function pickSug(name) {
    var input = sug.input; if (!input) return;
    input.value = name;
    input.dispatchEvent(new root.Event('input', { bubbles: true }));
    closeSug();
    if (input.id === 'f-place') { input.blur(); return; }
    var card = input.closest('[data-ex]'), first = card && card.querySelector('.row input');   /* 무게 칸 · 유산소면 시간 칸 */
    if (first) first.focus();
  }
  function onSugKey(e) {   /* 자판으로: 칸에서 ↓ → 칩으로 · ← → 로 고르고 Enter · Esc로 돌아가기 */
    var all = Array.prototype.slice.call(sug.box.querySelectorAll('button')), k = all.indexOf(doc.activeElement), next = null;
    if (e.key === 'ArrowRight') next = all[k + 1]; else if (e.key === 'ArrowLeft') next = all[k - 1] || sug.input;
    else if (e.key === 'ArrowUp' || e.key === 'Escape') next = sug.input; else return;
    e.preventDefault(); if (next) next.focus();
  }
  /* 칩 줄은 손을 뗀 뒤에 닫는다 — 누르는 도중에 없애면 화면이 밀려 엉뚱한 곳이 눌린다 */
  function closeSugLater() {
    root.clearTimeout(sug.timer);
    sug.timer = root.setTimeout(function () { if (sug.hold) return; if (pressing) closeSugLater(); else closeSug(); }, 200);
  }
  var pressing = false;
  function bindSug() {
    var pane = $('pane-write');
    doc.addEventListener('pointerdown', function (e) {
      pressing = true;
      if (sug.hold && sug.box && !sug.box.contains(e.target) && e.target !== sug.input) { sug.hold = false; closeSugLater(); }
    }, true);
    ['pointerup', 'pointercancel'].forEach(function (t) { doc.addEventListener(t, function () { pressing = false; }, true); });
    pane.addEventListener('focusin', function (e) {
      if (isSugInput(e.target)) { if (e.target !== sug.input || !sug.box) renderSug(e.target); else root.clearTimeout(sug.timer); }
      else if (sug.box && !sug.box.contains(e.target)) { sug.hold = false; closeSugLater(); }
    });
    pane.addEventListener('focusout', function (e) { if (sug.box && !(e.relatedTarget && sug.box.contains(e.relatedTarget))) closeSugLater(); });
    pane.addEventListener('input', function (e) { if (isSugInput(e.target) && doc.activeElement === e.target) renderSug(e.target); });
    pane.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' && isSugInput(e.target) && sug.box && sug.box.firstChild) { e.preventDefault(); sug.box.firstChild.focus(); } });
  }
  function findEx(id) { for (var i = 0; i < log.exercises.length; i++) if (log.exercises[i].id === id) return i; return -1; }
  function exOf(el) { var c = el.closest('[data-ex]'); return c ? findEx(c.getAttribute('data-ex')) : -1; }
  function rowOf(ex, el) { var r = el.closest('[data-row]'), id = r && r.getAttribute('data-row'); for (var i = 0; i < ex.rows.length; i++) if (ex.rows[i].id === id) return i; return -1; }
  function focusIn(exId, selector) { var card = doc.querySelector('[data-ex="' + exId + '"]'), el = card && card.querySelector(selector); if (el) el.focus(); }
  /* 쓰는 동안 — 달라진 것만 다시 그린다 (쓰는 중인 칸 · 막 누르려는 단추는 건드리지 않게). 이름을 고쳐 재는 방식이 바뀌면 숫자 칸도 바꾼다 */
  function refreshEx(ex, renamed) {
    var card = doc.querySelector('[data-ex="' + ex.id + '"]'); if (!card) return;
    var kinds = renamed ? rowKinds(ex) : card.getAttribute('data-kinds');
    if (kinds !== card.getAttribute('data-kinds')) { card.setAttribute('data-kinds', kinds); card.replaceChild(rowsEl(ex, kinds), card.querySelector('.rows')); }
    var foot = card.querySelector('.ex-foot'), add = foot.firstChild, old = add.nextSibling, next = sideEl(ex, kinds);
    if (add.textContent !== addLabel(kinds)) add.textContent = addLabel(kinds);
    if (old && next && old.className === next.className && old.textContent === next.textContent) return;
    if (old) foot.removeChild(old);
    if (next) foot.appendChild(next);
  }

  function onExInput(e) {
    var el = e.target, f = el.getAttribute('data-f'), i = exOf(el);
    if (!f || i < 0) return;
    var ex = log.exercises[i];
    if (f === 'name') { ex.name = M.cleanText(el.value, M.LIMITS.name); renderCount(); refreshEx(ex, true); touch(); return; }
    var j = rowOf(ex, el); if (j < 0) return;
    var v = el.value;
    if (f === 'kg' || f === 'minutes') { v = v.replace(/,/g, '.').replace(/[^\d.]/g, ''); var dot = v.indexOf('.'); if (dot >= 0) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2); }
    else v = v.replace(/\D+/g, '');
    if (v !== el.value) el.value = v;
    ex.rows[j][f] = M.cleanNum(v, M.LIMITS[f], f === 'kg' ? 0.01 : 1);   /* 분에 2.5를 치면 칸을 떠날 때 3으로 보인다 */
    if (f === 'minutes') ex.by = 'minutes';                              /* 지웠다 다시 쳐도 분 칸이 그대로 있게 */
    refreshEx(ex); touch();
  }
  /* 칸을 떠나면 실제로 적힌 값으로 맞춰 보인다 (007 → 7 · 한도를 넘은 수 → 한도) */
  function onExChange(e) {
    var el = e.target, f = el.getAttribute('data-f'), i = exOf(el), j, v;
    if (!f || i < 0) return;
    if (f === 'name') { v = log.exercises[i].name; if (el.value !== v) el.value = v; return; }
    j = rowOf(log.exercises[i], el); if (j < 0) return;
    v = log.exercises[i].rows[j][f]; el.value = v ? String(v) : '';
  }
  function onExClick(e) {
    var btn = e.target.closest('[data-act]'); if (!btn) return;
    var act = btn.getAttribute('data-act'), i = exOf(btn); if (i < 0) return;
    var ex = log.exercises[i];
    if (act === 'row-add') {
      if (ex.rows.length >= M.LIMITS.rows) { U.toast('한 운동에 ' + M.LIMITS.rows + '줄까지 적을 수 있어요'); return; }
      var row = M.copyRow(ex.rows[ex.rows.length - 1]);
      row.sets = null;   /* 앞줄의 무게 · 횟수(분)를 이어받아 고치기 쉽게 (세트는 비워 둠) */
      ex.rows.push(row); renderExercises(); touch();
      focusIn(ex.id, '[data-row="' + row.id + '"] input');
    } else if (act === 'row-del') {
      var j = rowOf(ex, btn); if (j < 0 || ex.rows.length <= 1) return;
      ex.rows.splice(j, 1); renderExercises(); touch();
    } else if (act === 'fill-last') {
      var last = S.lastRowsFor(ex.name, log.id); if (!last) return;
      ex.rows = last.rows.map(M.copyRow); ex.by = '';
      renderExercises(); touch(); U.toast('지난번 기록으로 채웠어요');
    } else if (act === 'unit') {
      switchUnit(ex.id);
    } else if (act === 'ex-menu') {
      var byReps = rowKinds(ex).indexOf('r') >= 0;
      U.openMenu(btn, [
        { label: '위로', icon: 'arrowUp', disabled: i === 0, onClick: function () { moveEx(ex.id, -1); } },
        { label: '아래로', icon: 'arrowDown', disabled: i === log.exercises.length - 1, onClick: function () { moveEx(ex.id, 1); } },
        { label: '복제', icon: 'copy', disabled: log.exercises.length >= M.LIMITS.exercises, onClick: function () { dupEx(ex.id); } },
        { label: unitLabel(byReps), icon: byReps ? 'clock' : 'again', onClick: function () { switchUnit(ex.id); } },
        'sep',
        { label: '삭제', icon: 'trash', danger: true, onClick: function () { delEx(ex.id); } }
      ]);
    }
  }
  /* 한글을 짓는 중에 누른 Enter인가 (맥 사파리는 isComposing 없이 keyCode 229로만 알려 준다) */
  function composing(e) { return e.isComposing || e.keyCode === 229; }
  function onExKey(e) {   /* Enter → 다음 칸 (마지막 칸이면 운동 추가) */
    if (e.key !== 'Enter' || composing(e) || !e.target.getAttribute('data-f')) return;
    e.preventDefault();
    var all = Array.prototype.slice.call($('ex-list').querySelectorAll('input[data-f]')), k = all.indexOf(e.target);
    if (k >= 0 && k < all.length - 1) all[k + 1].focus(); else addEx();
  }
  function addEx() {
    if (log.exercises.length >= M.LIMITS.exercises) { U.toast('운동은 ' + M.LIMITS.exercises + '개까지 적을 수 있어요'); return; }
    var ex = M.blankExercise();
    log.exercises.push(ex); renderExercises(); touch();
    focusIn(ex.id, '.ex-name');
    var card = doc.querySelector('[data-ex="' + ex.id + '"]');
    if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function moveEx(id, dir) { var i = findEx(id), j = i + dir; if (i < 0 || j < 0 || j >= log.exercises.length) return; var x = log.exercises.splice(i, 1)[0]; log.exercises.splice(j, 0, x); renderExercises(); touch(); focusIn(id, '[data-act=ex-menu]'); }
  function dupEx(id) {
    var i = findEx(id); if (i < 0) return;
    var src = log.exercises[i], copy = M.blankExercise();
    copy.name = src.name; copy.by = src.by; copy.rows = src.rows.map(M.copyRow);
    log.exercises.splice(i + 1, 0, copy); renderExercises(); touch(); focusIn(copy.id, '.ex-name');
  }
  /* 횟수 ↔ 분 — 적어 둔 숫자는 그대로 두고 재는 방식만 바꾼다 */
  function switchUnit(id) {
    var ex = log.exercises[findEx(id)]; if (!ex) return;
    var to = rowKinds(ex).indexOf('r') >= 0 ? 'minutes' : 'reps', from = to === 'reps' ? 'minutes' : 'reps';
    ex.by = to;
    ex.rows.forEach(function (r) { if (r[from]) { r[to] = M.cleanNum(r[from], M.LIMITS[to], 1); r[from] = null; } });
    renderExercises(); touch();
    focusIn(id, '[data-f=' + to + ']');
  }
  function delEx(id) {
    var i = findEx(id); if (i < 0) return;
    var removed = log.exercises.splice(i, 1)[0];
    if (!log.exercises.length) log.exercises.push(M.blankExercise());
    renderExercises(); touch();
    if (removed.name) U.toast('‘' + removed.name + '’을(를) 지웠어요');
  }

  /* ── 미리보기 · 캡처 ── */
  function cardEmpty() { return M.isEmpty(log); }
  function cardOpts() { return { accent: settings.accent, tone: settings.tone, opacity: settings.opacity / 100, opacityMode: settings.opacityMode, scale: 3 }; }
  /* 안 보이는 동안은 그리지 않는다 (글자를 칠 때마다 큰 그림을 그리면 휴대전화에서 버벅인다) — 미리보기를 열 때 그린다 */
  function previewShown() { return tab === 'preview' || wide(); }
  function schedulePreview() {
    if (!previewShown()) { shot.stale = true; return; }
    if (previewRaf) return;
    previewRaf = (root.requestAnimationFrame || root.setTimeout)(function () { previewRaf = 0; drawPreview(); }, 16);
  }
  function drawPreview() {
    if (previewRaf) { (root.cancelAnimationFrame || root.clearTimeout)(previewRaf); previewRaf = 0; }
    var empty = cardEmpty(), stage = $('stage'), cv = $('card-canvas');
    stage.classList.toggle('is-empty', empty);
    $('btn-capture').disabled = $('btn-image').disabled = $('btn-text').disabled = empty;
    shot.version += 1; shot.blob = null; shot.stale = false;
    root.clearTimeout(blobTimer);
    if (empty) return;
    var src;
    try { src = Card.render(log, cardOpts()); }
    catch (err) { stage.classList.add('is-empty'); $('btn-capture').disabled = $('btn-image').disabled = true; if (root.console) root.console.error(err); return; }
    cv.width = src.width; cv.height = src.height;
    cv.style.width = (src.cssWidth || Math.round(src.width / 3)) + 'px';
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(src, 0, 0);
    blobTimer = root.setTimeout(function () { makeBlob().catch(function () {}); }, 180);   /* 조금 뒤 PNG를 만들어 둔다 → 캡처를 누르는 순간 바로 복사 */
  }
  function keepShot(blob, v) { if (v === shot.version) { shot.blob = blob; shot.blobVersion = v; } return blob; }
  function makeBlob() {
    var v = shot.version, cv = $('card-canvas');
    return new Promise(function (resolve, reject) {
      try { cv.toBlob(function (b) { if (b) resolve(keepShot(b, v)); else reject(new Error('toBlob')); }, 'image/png'); }
      catch (e) { reject(e); }
    });
  }
  /* 기다림 없이 그 자리에서 PNG 만들기. toBlob은 브라우저가 바쁘면 몇 초씩 미뤄지기도 해서(크로미움) 단추를 누른 순간에는 이것을 쓴다 */
  function pngNow(cv) {
    try {
      var url = cv.toDataURL('image/png'), at = url.indexOf(';base64,');
      if (at < 0) return null;
      var bin = root.atob(url.slice(at + 8)), n = bin.length, bytes = new Uint8Array(n), i;
      for (i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
      return n ? new root.Blob([bytes], { type: 'image/png' }) : null;
    } catch (e) { return null; }
  }
  /* 지금 화면 그대로의 PNG — 만들어 둔 것 → 그 자리에서 만들기 → (그것도 안 되면) Promise */
  function currentShot() {
    if (previewRaf || shot.stale) drawPreview();
    if (shot.blob && shot.blobVersion === shot.version) return shot.blob;
    var now = pngNow($('card-canvas'));
    return now ? keepShot(now, shot.version) : makeBlob();
  }
  function fileName() { return 'iron-log-' + log.date + '.png'; }

  function onCapture() {
    if (cardEmpty()) return;
    var btn = $('btn-capture');
    C.copyImage(currentShot()).then(function () {   /* 기다림 없이 바로 — 누른 순간에만 허락되는 브라우저가 있다 */
      U.toast('복사했어요 · 스토리에서 Aa 누르고 붙여넣기', 3600);
      btn.classList.add('done'); root.setTimeout(function () { btn.classList.remove('done'); }, 1800);
    }, function (err) { openImageSheet(err && err.reason || 'failed'); });
  }
  function onCopyText() {
    if (cardEmpty()) return;
    C.copyText(M.toText(log)).then(function () { U.toast('글로 복사했어요'); }, function () { openTextSheet('운동일지 (글)', M.toText(log), '아래 글을 길게 눌러 복사하세요.'); });
  }
  function saveFile(blob, name, other) {
    C.save(blob, name).then(function (how) { U.toast(how === 'saved' ? '저장했어요' : '저장을 시작했어요 · 안 되면 ' + other, 3400); },
      function (e) { if (e.reason !== 'cancelled') U.toast('저장하지 못했어요 · ' + other, 3400); });
  }
  /* 이미지로 보기 — 바로 복사가 안 되는 곳에서도 길게 눌러 복사 · 저장할 수 있게 (공유 · 파일 저장 단추도) */
  function openImageSheet(reason) {
    if (cardEmpty() || U.sheetCount()) return;
    var name = fileName(), url = '', blobRef = null;
    var img = h('img', { alt: '운동일지 카드', draggable: 'true' });
    var why = reason === 'manual' ? '' : reason === 'unsupported' ? '이 브라우저는 이미지를 바로 복사하지 못해요. ' : '여기서는 바로 복사가 막혀 있어요. ';
    var note = h('p', { text: why + '이미지를 길게 눌러(PC는 오른쪽 클릭) ‘복사’나 ‘저장’을 고르세요.' });
    var shareBtn = { label: '공유 · 저장', icon: 'share', kind: 'pri', onClick: function () {
      if (!blobRef) return;
      var file = C.inViewer() ? null : C.toFile(blobRef, name), save = function () { saveFile(blobRef, name, '이미지를 길게 눌러 주세요'); };
      if (file && C.canShareFile(file)) C.shareFile(file).catch(function (e) { if (e.reason !== 'cancelled') save(); });
      else save();
    } };
    var again = { label: '다시 복사', icon: 'copy', onClick: function () {
      if (!blobRef) return;
      C.copyImage(blobRef).then(function () { U.toast('복사했어요'); }, function () { U.toast('복사하지 못했어요 · 이미지를 길게 눌러 주세요'); });
    } };
    U.openSheet({ title: '카드 이미지', body: h('div', {}, [note, h('div', { class: 'shot' }, [img])]), foot: [again, shareBtn],
      onClose: function () { if (url) root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 500); } });
    Promise.resolve(currentShot()).then(function (b) { blobRef = b; url = root.URL.createObjectURL(b); img.src = url; }, function () { note.textContent = '이미지를 만들지 못했어요. 잠시 뒤 다시 해 주세요.'; });
  }
  function openTextSheet(title, text, note, file) {
    var ta = h('textarea', { readonly: true, spellcheck: 'false', 'aria-label': title });
    ta.value = text;
    var foot = [{ label: '복사', icon: 'copy', kind: 'pri', onClick: function () { ta.focus(); ta.select(); C.copyText(text).then(function () { U.toast('복사했어요'); }, function () { U.toast('길게 눌러 복사해 주세요'); }); } }];
    if (file) foot.unshift({ label: '파일로 저장', icon: 'down', onClick: function () {
      saveFile(new root.Blob([text], { type: 'application/json' }), file, '복사해 두세요');
    } });
    U.openSheet({ title: title, body: h('div', {}, [note ? h('p', { class: 'sub', text: note }) : null, ta]), foot: foot });
  }

  function setSeg(id, value) { Array.prototype.forEach.call($(id).querySelectorAll('button'), function (b) { var on = b.getAttribute('data-v') === value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }
  function renderControls() {
    var op = $('f-opacity');
    if (op.value !== String(settings.opacity)) op.value = String(settings.opacity);
    op.style.setProperty('--p', settings.opacity + '%');
    $('opacity-out').textContent = settings.opacity + '%';
    setSeg('seg-mode', settings.opacityMode); setSeg('seg-tone', settings.tone); setSeg('seg-bg', settings.backdrop);
    $('stage').setAttribute('data-bg', settings.backdrop);
  }
  function bindSeg(id, key) {
    $(id).addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]'); if (!b) return;
      var patch = {}; patch[key] = b.getAttribute('data-v');
      changeSettings(patch);
    });
  }

  /* ── 기록 ── */
  function clone(l) { return M.normalizeLog(JSON.parse(JSON.stringify(l))); }
  function summaryTitle(l) {
    if (l.title) return l.title;
    var names = F.visibleExercises(l).map(function (e) { return e.name; });
    return names.length ? names.slice(0, 2).join(' · ') + (names.length > 2 ? ' 외 ' + (names.length - 2) : '') : '운동일지';
  }
  function summarySub(l) {
    var st = F.stats(l), d = F.dateParts(l.date), a = [];
    if (d && d.y !== new Date().getFullYear()) a.push(d.y + '년');
    if (st.exercises) a.push(st.exercises + '종목');
    if (st.sets) a.push(st.sets + '세트');
    if (F.workoutMinutes(l)) a.push(F.duration(F.workoutMinutes(l)));
    if (l.place) a.push(l.place);
    return a.join(' · ');
  }
  function renderHistory() {
    var logs = S.listLogs(), list = $('hist-list'), group = null, key = '';
    list.textContent = '';
    logs.forEach(function (l) {
      var d = F.dateParts(l.date), title = summaryTitle(l), k = d ? d.y + '년 ' + d.m + '월' : '날짜 없음';
      if (k !== key) {                                     // 달이 바뀌면 작은 제목 + 새 흰 카드
        key = k;
        list.appendChild(h('h3', { class: 'grp', text: k }));
        group = list.appendChild(h('div', { class: 'card list' }));
      }
      group.appendChild(h('div', { class: 'item' + (log && l.id === log.id ? ' on' : '') }, [
        h('button', { type: 'button', class: 'item-main', 'data-open': l.id, 'aria-label': (d ? d.md + ' ' + d.dowLong : l.date) + ' ' + title + ' 열기' }, [
          h('span', { class: 'i-date' }, [h('b', { text: d ? String(d.d) : '–' }), h('small', { text: d ? d.dow : '' })]),
          h('span', { class: 'i-body' }, [h('b', { text: title }), h('small', { text: summarySub(l) })])]),
        h('button', { type: 'button', class: 'ibtn', 'data-menu': l.id, 'aria-label': '기록 메뉴', 'aria-haspopup': 'menu', html: U.ic('more') })]));
    });
    $('hist-empty').hidden = logs.length > 0;
    $('hist-count').textContent = logs.length ? String(logs.length) : '';
    $('btn-backup').disabled = !logs.length;
    $('persist-note').hidden = S.isPersistent();
    renderStoreHint();
  }
  /* 기록이 어디에 남는지 솔직하게 — 아이폰 사파리의 탭은 오래 안 열면 저장한 것을 지울 수 있고, 홈 화면 앱은 저장소가 따로다 */
  function renderStoreHint() {
    var nav = root.navigator, ios = /iP(hone|ad|od)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
    var installed = nav.standalone === true || !!(root.matchMedia && root.matchMedia('(display-mode: standalone)').matches);
    $('store-hint').textContent = installed ? '기록은 이 홈 화면 앱 안에만 남아요. 앱을 지우면 함께 사라지니 가끔 백업을 내보내 두세요.'
      : ios ? '기록은 이 브라우저에만 남고, 오래 안 열면 지워질 수 있어요. 공유 → ‘홈 화면에 추가’로 만든 앱에서 쓰면 안전해요. 지금까지의 기록은 백업으로 옮기세요.'
      : '기록은 이 기기의 이 브라우저에만 남아요. 가끔 백업을 내보내 두세요.';
  }
  function openLog(id) {
    flushSave();
    var l = S.getLog(id); if (!l) return;
    setLog(clone(l), { tab: 'write' });
  }
  /* 지난 구성으로 오늘 다시 — 운동 · 무게 · 횟수(분) · 세트를 그대로 가져와 숫자만 고치면 되게 */
  function reuseLog(id) {
    var l = S.getLog(id); if (!l) return;
    var next = M.blankLog();
    next.title = l.title;
    next.exercises = F.visibleExercises(l).map(function (ex) {
      var e = M.blankExercise(); e.name = ex.name;
      e.rows = ex.rows.length ? ex.rows.map(M.copyRow) : [M.blankRow()];
      return e;
    });
    if (!next.exercises.length) next.exercises = [M.blankExercise()];
    setLog(next, { tab: 'write' }); touch();
    U.toast('지난 구성을 오늘 일지로 가져왔어요');
  }
  function deleteLog(id) {
    var l = S.getLog(id); if (!l) return;
    var d = F.dateParts(l.date);
    U.confirm({ title: '기록 삭제', message: (d ? d.md + ' ' + d.dowLong : l.date) + ' ‘' + summaryTitle(l) + '’ 기록을 지울까요? 되돌릴 수 없어요.', okLabel: '삭제', danger: true }).then(function (ok) {
      if (!ok) return;
      var wasCurrent = log && log.id === id;
      if (wasCurrent) { root.clearTimeout(saveTimer); saveTimer = 0; dirty = false; } else flushSave();
      S.removeLog(id);
      if (wasCurrent) { log = M.blankLog(); S.setCurrentId(''); renderAll(); }
      renderHistory();
      U.toast('기록을 지웠어요');
    });
  }
  function onHistoryClick(e) {
    var open = e.target.closest('[data-open]'), menu = e.target.closest('[data-menu]');
    if (open) { openLog(open.getAttribute('data-open')); return; }
    if (!menu) return;
    var id = menu.getAttribute('data-menu');
    U.openMenu(menu, [
      { label: '열어서 고치기', icon: 'pen', onClick: function () { openLog(id); } },
      { label: '이 구성으로 오늘 다시', icon: 'again', onClick: function () { reuseLog(id); } },
      'sep',
      { label: '삭제', icon: 'trash', danger: true, onClick: function () { deleteLog(id); } }
    ]);
  }

  /* ── 빠른 입력 · 가져오기 (글 · 링크 · JSON · 백업을 붙여넣으면 알아서 읽는다) ── */
  function appendExercises(incoming) {
    log.exercises = log.exercises.filter(function (ex) { return ex.name || ex.rows.some(M.rowHasValue); });
    var room = M.LIMITS.exercises - log.exercises.length, add = F.visibleExercises(incoming).slice(0, Math.max(0, room));
    add.forEach(function (ex) {
      var e = M.blankExercise(); e.name = ex.name;
      e.rows = ex.rows.length ? ex.rows.map(M.copyRow) : [M.blankRow()];
      log.exercises.push(e);
    });
    if (!log.exercises.length) log.exercises.push(M.blankExercise());
    if (!log.title && incoming.title) log.title = incoming.title;
    if (!log.place && incoming.place) log.place = incoming.place;
    if (!log.minutes && incoming.minutes) log.minutes = incoming.minutes;
    renderAll(); touch();
    return add.length;
  }
  /* '60kg × 10회 / 70kg × 8회' — 줄은 '/'에서만 바뀐다 */
  function rowBits(ex) {
    var out = [];
    ex.rows.forEach(function (r, i) { if (i) out.push(' / '); out.push(h('span', { class: 'nb', text: F.rowText(r) })); });
    return out.length ? out : ['숫자 없음'];
  }
  var drafts = {};   /* 넣지 않고 닫은 글 — 창 바깥을 잘못 눌러도 다시 열면 그대로 있다 */
  function openImportSheet(mode) {
    var result = { kind: 'none', warnings: [] }, timer = 0, used = false, api;
    var ta = h('textarea', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': '붙여넣을 내용',
      placeholder: '예) 어제 · 1시간 15분\n가슴 · 삼두\n위치: 동네 헬스장\n벤치프레스 60kg 10회 5세트\n딥스 12회 3세트\n실내 자전거 30분' });
    var found = h('div', { class: 'found', hidden: true, role: 'status' });
    var file = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
    var pick = h('button', { type: 'button', class: 'link', text: '파일에서 불러오기', onclick: function () { file.click(); } });
    var wipe = h('button', { type: 'button', class: 'link', hidden: true, text: '모두 지우기', onclick: function () { ta.value = ''; refresh(); ta.focus(); } });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      if (f.size > 5 * 1024 * 1024) { U.toast('파일이 너무 커요'); return; }
      var rd = new root.FileReader();
      rd.onload = function () { ta.value = String(rd.result || ''); refresh(); };
      rd.onerror = function () { U.toast('파일을 읽지 못했어요'); };
      rd.readAsText(f);
    });
    function btn(id) { return api.el.querySelector('#' + id); }
    function refresh() {
      result = P.parseAny(ta.value);
      var bNew = btn('imp-new'), bAdd = btn('imp-add'), lines = [], head = '', blank = M.isEmpty(log), other = false;
      var list = null;
      wipe.hidden = !ta.value;
      bNew.hidden = true; bAdd.disabled = true; bAdd.textContent = '넣기';
      if (result.kind === 'log') {
        if (!result.dated && blank) result.log.date = log.date;   /* 날짜를 먼저 골라 두었으면 그 날짜로 */
        other = !blank && result.dated && result.log.date !== log.date;
        var l = result.log, d = result.dated || blank ? F.dateParts(l.date) : null, exs = F.visibleExercises(l), n = exs.length, bits = [];
        if (n) list = h('ul', {}, exs.map(function (ex) { return h('li', {}, [h('b', { text: ex.name }), h('span', {}, rowBits(ex))]); }));   /* 어떻게 읽었는지 넣기 전에 보여 준다 */
        if (d) bits.push(d.md + ' (' + d.dow + ')');
        if (F.duration(l.minutes)) bits.push(F.duration(l.minutes));
        if (l.title) bits.push('‘' + l.title + '’');
        if (l.place) bits.push(l.place);
        head = (n ? n + '종목을 찾았어요' : '운동은 못 찾았어요') + (bits.length ? ' · ' + bits.join(' · ') : '');
        bAdd.disabled = false;
        if (!blank) { bNew.hidden = false; bAdd.textContent = '지금 일지에 추가'; }
        if (other) lines.push('지금 열린 일지(' + F.dateParts(log.date).md + ')와 날짜가 달라요');
      } else if (result.kind === 'backup') {
        head = '백업에서 기록 ' + result.logs.length + '개를 찾았어요';
        bAdd.disabled = false; bAdd.textContent = '기록에 합치기';
      } else if (ta.value.trim()) head = '읽을 수 있는 내용이 없어요';
      /* 다른 날의 일지면 '새 일지로'가 으뜸 단추 (오른쪽 · 색) — 두 날이 한 일지에 섞이지 않게 */
      bNew.className = other ? 'pri' : ''; bAdd.className = other ? '' : 'pri'; bNew.parentNode.appendChild(other ? bNew : bAdd);
      (result.warnings || []).slice(0, 4).forEach(function (w) { lines.push(w); });
      found.hidden = !head; found.textContent = '';
      found.classList.toggle('bad', result.kind === 'none');
      if (head) {
        found.appendChild(doc.createTextNode(head));
        if (list) found.appendChild(list);
        lines.forEach(function (w) { found.appendChild(h('small', { text: w })); });
      }
    }
    function apply(asNew) {
      root.clearTimeout(timer); refresh();   /* 방금 친 글자까지 */
      used = result.kind !== 'none';
      if (result.kind === 'backup') {
        var r = S.importLogs(result.logs);
        renderHistory(); api.close();
        U.toast(r.added ? '기록 ' + r.added + '개를 넣었어요' + (r.skipped ? ' (같은 것 ' + r.skipped + '개는 건너뜀)' : '') : '이미 모두 들어 있어요', 3200);
        return;
      }
      if (result.kind !== 'log') return;
      api.close();
      if (result.settings) changeSettings(result.settings);   /* 링크를 눌러 연 것과 같게 */
      if (asNew || M.isEmpty(log)) { var fresh = adopt(result.log, { tab: 'write' }); U.toast(fresh ? '일지에 넣었어요' : '같은 기록이 있어 그 일지를 열었어요'); }
      else { var n = appendExercises(result.log); setTab('write'); U.toast(n ? '운동 ' + n + '개를 추가했어요' : '추가할 운동이 없어요'); }
    }
    api = U.openSheet({
      title: mode === 'restore' ? '가져오기' : '빠른 입력',
      body: h('div', {}, [
        h('p', { class: 'sub', text: mode === 'restore' ? '백업 내용 · 링크 · 운동을 적은 글을 붙여넣으세요.' : '한 줄에 운동 하나씩 적거나 붙여넣으세요. 무게는 안 써도 되고, 유산소는 분으로 적으면 돼요.' }),
        ta, found, h('p', { class: 'links' }, [pick, file, wipe])]),
      foot: [{ label: '새 일지로', id: 'imp-new', onClick: function () { apply(true); } }, { label: '넣기', kind: 'pri', id: 'imp-add', onClick: function () { apply(false); } }],
      focus: 'textarea', onClose: function () { root.clearTimeout(timer); drafts[mode] = used ? '' : ta.value; }
    });
    ta.value = drafts[mode] || '';
    ta.addEventListener('input', function () { root.clearTimeout(timer); timer = root.setTimeout(refresh, 120); });
    refresh();
  }
  function openBackupSheet() {
    flushSave();
    openTextSheet('백업 내보내기', JSON.stringify(S.exportBackup(), null, 1), '이 내용을 복사하거나 파일로 저장해 보관하세요. ‘가져오기’에 붙여넣으면 다시 들어와요.', 'iron-log-backup-' + M.today() + '.json');
  }

  /* ── 밖에서 온 일지 (심어 둔 것 · 링크 #log=…) ── */
  function readEmbed() {
    var el = $('ironlog-embed');
    if (!el) return null;
    try { return JSON.parse(el.textContent || 'null'); } catch (e) { return null; }
  }
  function hashPayload() { var m = /[#&]log=([A-Za-z0-9_\-]+)/.exec(root.location.hash || ''); return m ? (M.decodePayload(m[1]) || false) : null; }   /* 없으면 null · 깨졌으면 false */
  function clearHash() { try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) { /* 그냥 둔다 */ } }
  /* 이 탭에서 벌써 읽은 것인가 (새로 고침 · 브라우저가 되살린 탭) — 탭을 닫으면 잊는다 */
  function sameTab(key) { try { var ss = root.sessionStorage, was = ss.getItem('ironlog.embed'); ss.setItem('ironlog.embed', key); return was === key; } catch (e) { return false; } }
  /* 링크 · 심어 둔 일지. 전에 넣은 것이면(고쳤더라도) 그 일지를 연다 — 원본을 또 넣어 고친 것과 나란히 두지 않게.
     심어 둔 파일은 열 때마다 여기로 오므로, 그 안의 설정(색 · 불투명도)도 처음 한 번만 따른다. 링크는 누를 때마다 따른다 */
  function takeIncoming(payload, embedded) {
    var r = P.fromObject(payload);
    if (r.kind !== 'log') return false;
    var key = M.fingerprint(M.contentKey(r.log)), from = key + '-' + M.fingerprint(JSON.stringify(r.settings || null)), mine = S.findFrom(key);
    var opts = { tab: r.view === 'write' ? 'write' : 'preview' };
    if (embedded && S.isPersistent() && sameTab(key)) {   /* 새로 고친 것 — 보던 일지 그대로 (다른 일지를 쓰던 중일 수도, 이 일지를 지웠을 수도 있다) */
      var cur = S.getLog(S.getCurrentId());
      if (cur && !(mine && mine.id === cur.id)) { setLog(clone(cur), { tab: 'write' }); return true; }
      if (!mine) return false;
    }
    if (r.settings && !(embedded && mine && mine.from === from)) changeSettings(r.settings);
    if (!mine) { adopt(r.log, opts, from); return true; }
    mine = clone(mine);
    if (mine.from !== from) { mine.from = from; S.putLog(mine, { keepTime: true }); }
    if (!embedded && !M.sameContent(mine, r.log)) root.setTimeout(function () { U.toast('전에 넣은 일지예요 · 고친 내용 그대로 열었어요', 3200); }, 300);
    setLog(mine, opts);
    return true;
  }
  function onHashChange() {
    var p = hashPayload();
    if (p === null) return;
    clearHash();
    if (p === false || !takeIncoming(p)) U.toast('링크를 읽지 못했어요 (잘렸거나 깨졌어요)', 3200);
  }

  function renderAll() { renderHeader(); renderMeta(); renderExercises(); renderControls(); schedulePreview(); if (tab === 'history') renderHistory(); }

  function bind() {
    doc.querySelector('.tabbar').addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (b) setTab(b.getAttribute('data-tab')); });
    doc.querySelector('.hgrp').addEventListener('click', function (e) {
      var sw = e.target.closest('.swatch'); if (!sw) return;
      changeSettings({ accent: sw.getAttribute('data-accent') });
    });
    $('btn-new').addEventListener('click', newLog);

    var fd = $('f-date');
    function onDate() {
      var v = M.cleanDate(fd.value);
      if (!v) return;   /* 치는 도중 잠깐 없는 날짜(11월 31일)가 되면 빈 값이 온다 — 여기서 되돌리면 치던 것이 망가지므로 칸을 떠날 때 되돌린다 */
      if (v !== log.date) { log.date = v; noteDay(); touch(); }
    }
    fd.addEventListener('input', onDate); fd.addEventListener('change', onDate); fd.addEventListener('blur', function () { if (!M.cleanDate(fd.value)) fd.value = log.date; });
    $('f-hours').addEventListener('input', function () { readDuration(false); });
    $('f-mins').addEventListener('input', function () { readDuration(false); });
    $('f-hours').addEventListener('change', function () { readDuration(true); });
    $('f-mins').addEventListener('change', function () { readDuration(true); });
    $('f-title').addEventListener('input', function () { log.title = M.cleanText($('f-title').value, M.LIMITS.title); touch(); });
    $('f-place').addEventListener('input', function () { log.place = M.cleanText($('f-place').value, M.LIMITS.place); touch(); });
    ['f-title', 'f-place'].forEach(function (id) { $(id).addEventListener('change', function () { $(id).value = id === 'f-title' ? log.title : log.place; }); });
    $('f-title').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !composing(e)) { e.preventDefault(); $('f-place').focus(); } });
    $('f-place').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !composing(e)) { e.preventDefault(); $('f-place').blur(); } });
    bindSug();

    var list = $('ex-list');
    list.addEventListener('input', onExInput); list.addEventListener('change', onExChange); list.addEventListener('click', onExClick); list.addEventListener('keydown', onExKey);
    $('btn-add-ex').addEventListener('click', addEx);
    $('btn-quick').addEventListener('click', function () { openImportSheet('quick'); });

    $('f-opacity').addEventListener('input', function () { changeSettings({ opacity: Math.round(+$('f-opacity').value || 0) }, true); });
    bindSeg('seg-mode', 'opacityMode'); bindSeg('seg-tone', 'tone'); bindSeg('seg-bg', 'backdrop');
    $('btn-capture').addEventListener('click', onCapture);
    $('btn-image').addEventListener('click', function () { openImageSheet('manual'); });
    $('btn-text').addEventListener('click', onCopyText);

    $('hist-list').addEventListener('click', onHistoryClick);
    $('btn-backup').addEventListener('click', openBackupSheet);
    $('btn-restore').addEventListener('click', function () { openImportSheet('restore'); });

    root.addEventListener('pagehide', onLeave); root.addEventListener('blur', markSeen);
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') onLeave(); else { onReturn(); schedulePreview(); } });   /* 다른 앱에 다녀오면 캔버스가 비워져 있을 수 있다 */
    root.addEventListener('pageshow', function (e) { onReturn(); renderMeta(); renderControls(); if (e.persisted) schedulePreview(); });   /* 브라우저가 칸에 옛 값을 채워 넣었을 수 있다 */
    root.addEventListener('focus', onReturn);
    doc.addEventListener('pointerdown', onTouchAfterRest, true); doc.addEventListener('keydown', onTouchAfterRest, true);
    root.addEventListener('hashchange', onHashChange);
    if (root.matchMedia) { var mq = root.matchMedia('(min-width:980px)'), re = function () { setTabQuiet(); schedulePreview(); };   /* 배치가 바뀔 때도 (위와 같은 까닭) */
      if (mq.addEventListener) mq.addEventListener('change', re); else if (mq.addListener) mq.addListener(re); }
    S.onChange(function (what) { if (what === 'external') onExternal(); });
  }
  function setTabQuiet() { var y = root.scrollY; setTab(tab); root.scrollTo(0, y); }

  /* 시작 — hot = (Claude 아티팩트에서 새 판으로 바뀔 때) 쓰던 내용 */
  function start(hot) {
    S.init();
    settings = S.getSettings();
    U.hydrateIcons(doc);
    log = M.blankLog();
    bind();
    applyAccent();
    var opened = false, firstTab = 'write';
    if (hot && hot.log && typeof hot.log === 'object') {
      var back = M.normalizeLog(hot.log);
      if (back) { log = back; opened = true; firstTab = hot.tab || 'write'; dirty = true; if (hot.settings) settings = S.setSettings(hot.settings); }
    }
    if (!opened) {
      var embed = readEmbed();
      if (embed) { opened = takeIncoming(embed, true); if (opened) firstTab = tab; }
    }
    if (!opened) {
      var p = hashPayload();
      if (p !== null) { clearHash(); if (p) { opened = takeIncoming(p); if (opened) firstTab = tab; } if (!opened) root.setTimeout(function () { U.toast('링크를 읽지 못했어요 (잘렸거나 깨졌어요)', 3200); }, 300); }
    }
    if (!opened) log = todayLog();
    noteDay(); applyAccent(); renderAll(); setTab(firstTab); markSeen();
    $('persist-note').hidden = S.isPersistent();
    doc.documentElement.classList.add('ready');
  }

  var hotApi = root.claude && root.claude.hot;
  if (hotApi && typeof hotApi.snapshot === 'function') {
    try { hotApi.snapshot(function () { return log ? { log: JSON.parse(JSON.stringify(log)), settings: settings, tab: tab } : {}; }); } catch (e) { /* 없어도 된다 */ }
  }
  function boot() { if (hotApi && typeof hotApi.ready === 'function') hotApi.ready(start); else start((hotApi && hotApi.data) || {}); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();

  root.IronApp = { getLog: function () { return log; }, getSettings: function () { return settings; }, setTab: setTab, flush: flushSave, currentShot: function () { return Promise.resolve(currentShot()); } };
})(window);
