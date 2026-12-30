/* CalStore — 일정 · 분류 · 설정 보관
   ① 늘 이 브라우저(localStorage)에 저장한다. 탭이 여럿이면 쓰기 전에 다른 탭이 바꾼 것부터 읽는다.
   ② Claude에서 열었을 때는 내 계정의 저장소(db)에도 일정 하나당 문서 하나로 두어, PC와 휴대전화가 같은 일정을 본다.
      아직 못 올린 것은 wait에 적어 두었다가 이어지면 올린다. 같은 일정을 양쪽에서 고쳤으면 나중에 고친 것이 남는다.
   예시 일정(sample)은 화면에만 있고 어디에도 저장하지 않는다 — 진짜 일정을 하나라도 넣으면 사라진다. */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel;
  var KEY = 'workcal.v1', PREFS = 'prefs';

  function map() { return Object.create(null); }
  function blank() { return { items: map(), cats: M.CATS.slice(), prefs: cleanPrefs(null), prefsAt: 0, link: '', wait: map() }; }   /* link: 이어 둔 계정 · wait: { id: 1 } 고쳤거나 지웠는데 아직 못 올린 것 */
  var state = blank(), persistent = false, lastRaw = null, listeners = [];
  var cloud = { on: false, ready: false, col: null, busy: map(), error: '', tries: 0 };

  function cleanPrefs(p) {
    p = p && typeof p === 'object' ? p : {};
    var a = D.toMin(p.workFrom), b = D.toMin(p.workTo), ok = a !== null && b !== null && a < b;
    return { accent: p.accent === 'green' ? 'green' : 'blue', first: p.first === 1 ? 1 : 0, weekNo: p.weekNo !== false, days: [1, 5, 7].indexOf(p.days) >= 0 ? p.days : 0,
      workFrom: ok ? p.workFrom : '09:00', workTo: ok ? p.workTo : '18:00', example: p.example !== false };
  }
  function cleanCats(list) {
    var seen = map(), out = [];
    (Array.isArray(list) ? list : []).forEach(function (c) {
      var id = M.line(c && c.id, 40), name = M.line(c && c.name, 12);
      if (!/^[\w-]+$/.test(id) || !name || seen[id]) return;
      seen[id] = 1; out.push({ id: id, name: name, color: M.COLORS.some(function (x) { return x.id === c.color; }) ? c.color : 'gray' });
    });
    return out.length ? out.slice(0, 20) : M.CATS.slice();
  }

  /* ── ① 이 브라우저 ── */
  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }
  function rawNow() { var ls = storage(); if (!ls) return null; try { return ls.getItem(KEY); } catch (e) { return null; } }
  function values(real) { return Object.keys(state.items).map(function (k) { return state.items[k]; }).filter(function (it) { return !real || !it.sample; }); }
  function load(raw) {
    var data = null, next = blank(), old = state;
    if (raw) {
      try { data = JSON.parse(raw); }
      catch (e) { try { storage().setItem(KEY + '.broken', raw); } catch (e2) { /* 자리가 없으면 그만둔다 */ } }   /* 못 읽는 것은 덮어쓰기 전에 옆에 남겨 둔다 */
    }
    lastRaw = raw;
    if (data) {
      (Array.isArray(data.items) ? data.items : []).forEach(function (x) { var it = M.normalize(x); if (it && !it.sample) next.items[it.id] = it; });
      next.cats = cleanCats(data.cats); next.prefs = cleanPrefs(data.prefs); next.prefsAt = +data.prefsAt || 0; next.link = M.line(data.link, 200);
      if (data.wait && typeof data.wait === 'object') Object.keys(data.wait).forEach(function (k) { next.wait[k] = 1; });
    }
    state = next;
    if (next.prefs.example && !values().length) Object.keys(old.items).forEach(function (id) { if (old.items[id].sample) next.items[id] = old.items[id]; });
  }
  function sync() { var raw = rawNow(); if (raw === null || raw === lastRaw) return false; load(raw); return true; }
  function write() {
    var ls = storage(); if (!ls) { persistent = false; return; }
    try {
      var raw = JSON.stringify({ v: 1, items: values(true), cats: state.cats, prefs: state.prefs, prefsAt: state.prefsAt, link: state.link, wait: state.wait });
      if (raw !== lastRaw) { ls.setItem(KEY, raw); lastRaw = raw; }
      persistent = true;
    } catch (e) { persistent = false; }
  }
  function emit(what) { listeners.slice().forEach(function (fn) { fn(what); }); }

  /* 고치기는 모두 여기로: 다른 탭 것 읽기 → 고치기(고친 id들을 돌려받음) → 쓰기 → 알리기 → 올리기 */
  function change(what, fn) {
    sync();
    var ids = fn();
    if (state.link) ids.forEach(function (id) { state.wait[id] = 1; });
    write(); emit(what); push();
  }
  /* 일정 여럿을 한꺼번에 넣고 지운다. 되돌리기에 쓸 그 전 모습을 돌려준다 */
  function apply(c) {
    var undo = { put: [], del: [] };
    change('items', function () {
      var ids = [], real = c.put.some(function (it) { return !it.sample; });
      function take(id) { var was = state.items[id]; if (was) { undo.put.push(was); if (!was.sample) ids.push(id); delete state.items[id]; } }
      c.del.forEach(take);
      if (real) {
        values().forEach(function (it) { if (it.sample) take(it.id); });
        if (state.prefs.example) { state.prefs.example = false; state.prefsAt = Date.now(); ids.push(PREFS); }
      }
      c.put.forEach(function (it) {
        if (state.items[it.id]) undo.put.push(state.items[it.id]); else undo.del.push(it.id);
        state.items[it.id] = it; if (!it.sample) ids.push(it.id);
      });
      return ids;
    });
    return undo;
  }
  function undo(c) { return apply({ put: c.put.map(function (it) { var x = M.clone(it); x.updatedAt = Date.now(); return x; }), del: c.del }); }
  /* 예시 — 아무것도 없을 때만. 계정의 답을 기다리는 동안에는 넣지 않는다 */
  function showExamples(list) {
    if (values().length || !state.prefs.example || where() === 'wait') return false;
    list.forEach(function (it) { it.sample = true; state.items[it.id] = it; }); emit('items'); return true;
  }
  function dropExamples() { change('items', function () { values().forEach(function (it) { if (it.sample) delete state.items[it.id]; }); state.prefs.example = false; state.prefsAt = Date.now(); return [PREFS]; }); }
  function setPrefs(patch) { change('prefs', function () { state.prefs = cleanPrefs(Object.assign({}, state.prefs, patch)); state.prefsAt = Date.now(); return [PREFS]; }); }
  function setCats(cats) { change('cats', function () { state.cats = cleanCats(cats); state.prefsAt = Date.now(); return [PREFS]; }); }

  /* 파일에서 — 같은 일정(ID)이면 나중에 고친 것을 쓰고, 내용이 같은 것은 건너뛴다 */
  function importFile(data) {
    var added = 0, updated = 0, same = 0, put = [], cats = state.cats.slice(), have = map();
    function key(it) { return [it.kind, it.title, it.date, it.start, it.repeat].join('|'); }
    values(true).forEach(function (it) { have[key(it)] = 1; });
    data.cats.forEach(function (c) {
      var name = M.line(c.name, 12); if (!name || cats.some(function (x) { return x.name === name; })) return;
      cats.push({ id: 'c' + M.newId().slice(1), name: name, color: c.color });
    });
    if (cats.length > state.cats.length) setCats(cats);
    data.items.forEach(function (raw) {
      var it = M.clone(raw), was = state.items[it.id], name = M.line(raw.cat, 12);
      it.cat = (state.cats.filter(function (x) { return x.name === name; })[0] || state.cats[state.cats.length - 1]).id;
      if (was && !was.sample) { if (it.updatedAt > was.updatedAt + 999) { it.createdAt = was.createdAt; put.push(it); updated += 1; } else same += 1; }
      else if (have[key(it)]) same += 1;
      else { put.push(it); have[key(it)] = 1; added += 1; }
    });
    return { added: added, updated: updated, same: same, undo: put.length ? apply({ put: put, del: [] }) : null };
  }

  /* ── ② 내 Claude 계정 ── */
  function connect() {
    var c = root.claude;
    if (!c || typeof c.use !== 'function') return;
    cloud.on = true;
    Promise.all([c.use('db'), c.use('user')]).then(function (r) {
      if (!r[0] || !r[1]) return off('');
      return r[1].id().then(function (uid) { if (uid) listen(r[0].collection('data/users/' + uid), uid); else off(''); });
    }).then(null, function () { off(''); });
  }
  function off(why) { cloud.on = cloud.ready = false; cloud.col = null; cloud.error = why; emit('cloud'); }
  function listen(col, uid) {
    cloud.col = col;
    var late = root.setTimeout(function () { cloud.error = 'late'; emit('cloud'); }, 10000);
    col.onSnapshot(function (snap) {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites || !cloud.col) return;     /* 확인된 것만 믿는다 */
      root.clearTimeout(late); cloud.error = '';
      merge(snap.docs, uid);
      var first = !cloud.ready; cloud.ready = true; if (first) emit('cloud');
      push();
    }, function () { root.clearTimeout(late); off('lost'); });
  }
  /* 저장소의 것이 바탕 — 여기에만 있는 것은, 아직 못 올린 것이면 남기고 아니면 다른 기기에서 지운 것이다 */
  function merge(docs, uid) {
    sync();
    if (state.link !== uid) {                                                                  /* 처음 이은 것 — 여기 있던 것을 모두 올린다. 다른 사람의 계정이면 비우고 시작한다 */
      if (state.link) state = blank();
      state.link = uid; values(true).forEach(function (it) { state.wait[it.id] = 1; }); if (state.prefsAt) state.wait[PREFS] = 1;
    }
    var seen = map(), before = lastRaw, had = values().length;
    docs.forEach(function (d) {
      var x = d.data(); seen[d.id] = 1;
      if (d.id === PREFS) {
        if (x && !(state.wait[PREFS] && state.prefsAt >= +x.at)) { state.prefs = cleanPrefs(x.prefs); state.cats = cleanCats(x.cats); state.prefsAt = +x.at || 0; delete state.wait[PREFS]; }
        return;
      }
      var it = M.normalize(Object.assign({}, x, { id: d.id })), mine = state.items[d.id];
      if (!it || (state.wait[d.id] && (!mine || mine.updatedAt >= it.updatedAt))) return;       /* 여기서 지웠거나 더 나중에 고쳤다 → 곧 올린다 */
      state.items[d.id] = it; delete state.wait[d.id];
    });
    Object.keys(state.items).forEach(function (id) { if (!seen[id] && !state.wait[id] && !state.items[id].sample) delete state.items[id]; });
    if (values(true).length || !state.prefs.example) values().forEach(function (it) { if (it.sample) delete state.items[it.id]; });
    write(); if (lastRaw !== before || values().length !== had) emit('items');
  }
  /* 못 올린 것을 넷씩 — 같은 문서에는 한 번에 하나만 쓴다. 안 되면 조금씩 더 쉬었다가 다시 */
  var pushTimer = 0;
  function push() {
    if (!cloud.col || !cloud.ready) return;
    root.clearTimeout(pushTimer);
    var free = 4 - Object.keys(cloud.busy).length;
    if (free > 0) Object.keys(state.wait).filter(function (id) { return !cloud.busy[id]; }).slice(0, free).forEach(send);
  }
  function stampOf(id) { return id === PREFS ? state.prefsAt : state.items[id] ? state.items[id].updatedAt : 0; }
  function send(id) {
    var it = state.items[id], ref = cloud.col.doc(id), at = stampOf(id);
    cloud.busy[id] = 1;
    (id === PREFS ? ref.set({ prefs: state.prefs, cats: state.cats, at: at }) : it ? ref.set(M.clone(it)) : ref.delete()).then(function () {
      delete cloud.busy[id]; cloud.tries = 0;
      if (stampOf(id) === at) { delete state.wait[id]; write(); }                              /* 그사이 또 고쳤으면 한 번 더 */
      if (cloud.error) { cloud.error = ''; emit('cloud'); }
      push();
    }, function (e) {
      delete cloud.busy[id];
      var code = e && e.code;
      if (code !== 'unavailable' && code !== 'resource_exhausted' && code !== 'quota_exceeded') { off(code === 'invalid_argument' ? 'denied' : 'lost'); return; }   /* 이 계정에는 쓸 수 없다 → 이 브라우저에만 둔다 (wait은 그대로 남는다) */
      cloud.error = code === 'quota_exceeded' ? 'full' : 'late'; emit('cloud');
      cloud.tries += 1; root.clearTimeout(pushTimer); pushTimer = root.setTimeout(push, Math.min(60000, 2000 * Math.pow(2, cloud.tries)) * (0.8 + Math.random() * 0.4));
    });
  }

  function init() {
    load(rawNow());
    var ls = storage();
    if (ls) { try { ls.setItem(KEY + '.probe', '1'); ls.removeItem(KEY + '.probe'); persistent = true; } catch (e) { persistent = false; } }
    root.addEventListener('storage', function (e) { if (e.key === KEY) refresh(); });
    connect();
  }
  function refresh() { if (sync()) emit('items'); push(); }
  /* 'cloud' 계정에 저장 중 · 'wait' 계정에 잇는 중 · 'local' 이 브라우저에만 · 'none' 저장 못 함 */
  function where() { return cloud.on ? (cloud.ready ? 'cloud' : 'wait') : persistent ? 'local' : 'none'; }

  /* 저장한 것이 저절로 지워지지 않게 브라우저에 부탁한다 (들어주지 않아도 그대로 쓴다) */
  var asked = false;
  function askDurable() { if (asked || !persistent) return; asked = true; try { var st = root.navigator.storage; if (st && st.persist) st.persist().then(null, function () { /* 괜찮다 */ }); } catch (e) { /* 없어도 된다 */ } }

  root.CalStore = {
    KEY: KEY, init: init, refresh: refresh, askDurable: askDurable, apply: apply, undo: undo, importFile: importFile, setPrefs: setPrefs, setCats: setCats, showExamples: showExamples, dropExamples: dropExamples,
    items: values, get: function (id) { return state.items[id] || null; }, cats: function () { return state.cats; }, prefs: function () { return state.prefs; },
    hasExamples: function () { return values().some(function (it) { return it.sample; }); },
    where: where, trouble: function () { return cloud.error; }, waiting: function () { return state.link ? Object.keys(state.wait).length : 0; },
    onChange: function (fn) { listeners.push(fn); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
