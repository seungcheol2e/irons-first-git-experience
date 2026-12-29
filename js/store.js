/* IronStore — 일지 · 설정을 이 브라우저(localStorage)에 보관. 저장소를 못 쓰는 곳(비공개 창 · 일부 미리보기 틀)에서는 메모리에만 두고 persistent=false
   한 덩어리로 저장하므로, 탭이 여럿일 때 옛 목록으로 덮어쓰지 않게 쓰기 전에 꼭 다른 탭이 바꾼 것부터 읽는다 (sync) */
(function (root) {
  'use strict';
  var F = root.IronFmt, M = root.IronModel;
  var KEY = 'ironlog.v1';
  var DEFAULTS = { accent: 'blue', tone: 'light', opacity: 100, opacityMode: 'bg', backdrop: 'check' };
  var CHOICES = { accent: ['blue', 'green'], tone: ['light', 'dark'], opacityMode: ['bg', 'all'], backdrop: ['check', 'light', 'dark'] };

  function map() { return Object.create(null); }   /* 이름이 'constructor' 같아도 탈이 없는 빈 표 */
  var state = { logs: map(), currentId: '', settings: cleanSettings(null) };
  var persistent = false, listeners = [], lastRaw = null;   /* lastRaw = 이 탭이 마지막으로 읽거나 쓴 저장 내용 */

  function cleanSettings(s) {
    var out = {}, k;
    s = s && typeof s === 'object' ? s : {};
    for (k in CHOICES) out[k] = CHOICES[k].indexOf(s[k]) >= 0 ? s[k] : DEFAULTS[k];
    var op = Number(s.opacity);
    out.opacity = isFinite(op) && s.opacity !== null && s.opacity !== '' && s.opacity !== undefined ? Math.max(0, Math.min(100, Math.round(op))) : DEFAULTS.opacity;
    return out;
  }

  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }

  function rawNow() { var ls = storage(); if (!ls) return null; try { return ls.getItem(KEY); } catch (e) { return null; } }
  function load(raw) {
    var data = null;
    if (raw) {
      try { data = JSON.parse(raw); }
      catch (e) { data = null; try { storage().setItem(KEY + '.broken', raw); } catch (e2) { /* 자리가 없으면 그만둔다 */ } }   /* 못 읽는 것은 덮어쓰기 전에 옆에 남겨 둔다 */
    }
    lastRaw = raw;
    var next = { logs: map(), currentId: '', settings: cleanSettings(data && data.settings) };
    if (data && Array.isArray(data.logs)) {
      data.logs.forEach(function (l) { var log = M.normalizeLog(l); if (log && !M.isEmpty(log)) next.logs[log.id] = log; });
      if (typeof data.currentId === 'string' && next.logs[data.currentId]) next.currentId = data.currentId;
    }
    state = next;
  }
  /* 그사이 다른 탭이 바꿔 놓았으면 읽어 들인다. 아이폰은 뒤에 있는 탭을 얼려 두어 storage 알림을 놓칠 수 있다 → 쓰기 전 · 돌아왔을 때마다 확인 */
  function sync() {
    var raw = rawNow();
    if (raw === null || raw === lastRaw) return false;
    load(raw);
    return true;
  }
  function refresh() { if (sync()) emit('external'); }

  function write() {
    var ls = storage();
    if (!ls) { persistent = false; return false; }
    try {
      var raw = JSON.stringify({ v: 1, savedAt: Date.now(), currentId: state.currentId, settings: state.settings, logs: values() });
      ls.setItem(KEY, raw);
      lastRaw = raw; persistent = true;
    } catch (e) { persistent = false; }
    return persistent;
  }

  function values() { return Object.keys(state.logs).map(function (k) { return state.logs[k]; }); }
  /* 고치기는 모두 여기로: 다른 탭 것 읽기 → 고치기 → 쓰기 → 알리기. fn이 false를 돌려주면 아무것도 안 바뀐 것 */
  function change(what, fn) {
    var fresh = sync(), changed = fn() !== false, ok = changed ? write() : false;
    if (changed && what) emit(what);
    if (fresh) emit('external');
    return ok;
  }
  function emit(what) { listeners.slice().forEach(function (fn) { try { fn(what); } catch (e) { /* 듣는 쪽 오류가 저장을 막지 않게 */ } }); }

  function init() {
    load(rawNow());
    var ls = storage();
    if (ls) { try { ls.setItem(KEY + '.probe', '1'); ls.removeItem(KEY + '.probe'); persistent = true; } catch (e) { persistent = false; } }
    if (root.addEventListener) root.addEventListener('storage', function (e) { if (e.key === KEY) refresh(); });
    return { persistent: persistent };
  }

  /* 저장한 것이 저절로 지워지지 않게 브라우저에 부탁한다 (들어주지 않아도 그대로 쓴다 — 아이폰은 홈 화면 앱에서만 들어준다) */
  var askedDurable = false;
  function askDurable() {
    if (askedDurable || !persistent) return;
    askedDurable = true;
    try { var st = root.navigator.storage; if (st && st.persist) st.persist().then(function () {}, function () {}); } catch (e) { /* 없어도 된다 */ }
  }

  /* 날짜 최신순 → 같은 날은 나중에 고친 것 먼저 */
  function listLogs() {
    return values().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.updatedAt - a.updatedAt; });
  }
  function getLog(id) { return state.logs[id] || null; }

  /* 넣기 · 고치기 — 비어 있는 일지는 보관하지 않는다 (지우면 목록에서도 빠짐) */
  function putLog(log, opts) {
    var copy = M.normalizeLog(JSON.parse(JSON.stringify(log)));
    if (!copy) return false;
    return change('logs', function () {
      if (M.isEmpty(copy)) { if (!state.logs[copy.id]) return false; delete state.logs[copy.id]; return true; }
      if (!(opts && opts.keepTime)) copy.updatedAt = Date.now();
      state.logs[copy.id] = copy;
      return true;
    });
  }
  function removeLog(id) {
    change('logs', function () {
      if (!state.logs[id]) return false;
      delete state.logs[id];
      if (state.currentId === id) state.currentId = '';
      return true;
    });
  }
  function setCurrentId(id) { change('', function () { if (state.currentId === (id || '')) return false; state.currentId = id || ''; return true; }); }

  /* 바꾼 항목만 준다 — 나머지는 저장돼 있는 값 그대로 */
  function setSettings(patch) {
    change('settings', function () {
      var merged = {}, k;
      for (k in state.settings) merged[k] = state.settings[k];
      for (k in patch) merged[k] = patch[k];
      state.settings = cleanSettings(merged);
      return true;
    });
    return state.settings;
  }

  /* 이름을 아직 안 적은 운동도 숫자가 있으면 백업에는 넣는다 */
  function fullExercises(log) {
    return log.exercises.map(function (ex) {
      return { name: ex.name, rows: ex.rows.filter(function (r) { return r.kg || r.reps || r.sets; }).map(function (r) { var o = {}; if (r.kg) o.kg = r.kg; if (r.reps) o.reps = r.reps; if (r.sets) o.sets = r.sets; return o; }) };
    }).filter(function (ex) { return ex.name || ex.rows.length; });
  }
  /* 백업 — 다른 기기 · 브라우저로 옮기거나 보관용 (가져오기는 같은 내용의 일지를 건너뛴다) */
  function exportBackup() {
    return { app: 'iron-log', v: 1, exportedAt: new Date().toISOString(), settings: state.settings,
      logs: listLogs().map(function (l) { var o = M.exportLog(l); o.exercises = fullExercises(l); o.id = l.id; o.createdAt = l.createdAt; o.updatedAt = l.updatedAt; return o; }) };
  }
  function importLogs(logs) {
    var added = 0, skipped = 0;
    change('logs', function () {
      var have = map();
      values().forEach(function (l) { have[M.contentKey(l)] = 1; });
      (logs || []).forEach(function (raw) {
        var log = M.normalizeLog(raw);
        if (!log || M.isEmpty(log)) return;
        var key = M.contentKey(log);
        if (have[key]) { skipped += 1; return; }
        if (state.logs[log.id]) log.id = M.newId();
        state.logs[log.id] = log; have[key] = 1; added += 1;
      });
      return added > 0;
    });
    return { added: added, skipped: skipped };
  }
  /* 같은 내용의 일지가 이미 있으면 그 일지 (링크를 두 번 열어도 하나만 남게) */
  function findSame(log) { var key = M.contentKey(log), v = values(); for (var i = 0; i < v.length; i++) if (M.contentKey(v[i]) === key) return v[i]; return null; }
  /* 링크 · 스킬 파일에서 온 일지 (고쳤더라도). key = 처음 내용의 표시 */
  function findFrom(key) { var v = values(); for (var i = 0; i < v.length; i++) if (v[i].from && v[i].from.split('-')[0] === key) return v[i]; return null; }
  function findByDate(date) { var l = listLogs(); for (var i = 0; i < l.length; i++) if (l[i].date === date) return l[i]; return null; }

  /* 운동명 자동완성 — 많이 쓴 순 */
  function exerciseNames() {
    var count = map(), last = map();
    values().forEach(function (log) {
      F.visibleExercises(log).forEach(function (ex) { count[ex.name] = (count[ex.name] || 0) + 1; if (!(last[ex.name] >= log.updatedAt)) last[ex.name] = log.updatedAt; });
    });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a] || last[b] - last[a] || (a < b ? -1 : 1); });
  }
  /* 써 본 위치 — 최근에 간 곳 먼저 (저절로 채우지는 않는다: 위치는 직접 고를 때만 카드에 들어가게) */
  function placeNames() {
    var seen = map(), out = [];
    listLogs().forEach(function (log) { if (log.place && !seen[log.place]) { seen[log.place] = 1; out.push(log.place); } });
    return out;
  }
  /* 그 운동을 가장 최근에 한 기록의 줄들 (운동명을 고르면 지난번 무게 · 횟수를 채워 주려고) */
  function lastRowsFor(name, exceptId) {
    var logs = listLogs();
    for (var i = 0; i < logs.length; i++) {
      if (logs[i].id === exceptId) continue;
      var exs = F.visibleExercises(logs[i]);
      for (var j = 0; j < exs.length; j++) if (exs[j].name === name && exs[j].rows.length) return { date: logs[i].date, rows: exs[j].rows.map(function (r) { return { kg: r.kg, reps: r.reps, sets: r.sets }; }) };
    }
    return null;
  }

  root.IronStore = {
    KEY: KEY, DEFAULTS: DEFAULTS, init: init, cleanSettings: cleanSettings, askDurable: askDurable,
    isPersistent: function () { return persistent; }, refresh: refresh,
    getSettings: function () { return state.settings; }, setSettings: setSettings,
    listLogs: listLogs, getLog: getLog, putLog: putLog, removeLog: removeLog,
    getCurrentId: function () { return state.currentId; }, setCurrentId: setCurrentId,
    exportBackup: exportBackup, importLogs: importLogs, findSame: findSame, findFrom: findFrom, findByDate: findByDate,
    exerciseNames: exerciseNames, placeNames: placeNames, lastRowsFor: lastRowsFor,
    onChange: function (fn) { listeners.push(fn); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
