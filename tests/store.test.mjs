// 저장소 시험 — node --test tests/store.test.mjs  (기록을 잃지 않는가 · 탭이 둘일 때 · 밖에서 온 이상한 값)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = ['js/fmt.js', 'js/model.js', 'js/store.js'].map((f) => [f, readFileSync(resolve(root, f), 'utf8')]);

/* 브라우저 하나의 localStorage — 탭 여럿이 함께 쓴다 */
function disk() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
/* 탭 하나. storage 알림은 일부러 보내지 않는다 (아이폰이 뒤에 있는 탭을 얼려 두는 것과 같은 상황) */
function tab(localStorage) {
  const w = { localStorage, TextEncoder, TextDecoder, btoa, atob, addEventListener() {}, navigator: {}, console };
  w.window = w; vm.createContext(w);
  for (const [name, code] of SRC) vm.runInContext(code, w, { filename: name });
  w.IronStore.init();
  return { S: w.IronStore, M: w.IronModel };
}
const mk = (t, title, date = '2026-12-29', extra = {}) => t.M.normalizeLog({ date, title, exercises: [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 5 }] }], ...extra });
const titles = (t) => [...t.S.listLogs()].map((l) => l.title).sort();   // [...] = 다른 실행 환경의 배열을 이쪽 배열로

test('탭 둘 — 옛 목록을 든 탭이 저장해도 다른 탭의 새 기록이 남는다', () => {
  const d = disk(), a = tab(d), b = tab(d);
  a.S.putLog(mk(a, 'A'));
  b.S.putLog(mk(b, 'B'));                       // b는 A가 생긴 것을 모르는 채로 쓴다
  assert.deepEqual(titles(tab(d)), ['A', 'B']);
  a.S.putLog(mk(a, 'A2'));                      // a는 B를 모르는 채로 쓴다
  assert.deepEqual(titles(tab(d)), ['A', 'A2', 'B']);
  b.S.removeLog(b.S.listLogs().find((l) => l.title === 'B').id);
  assert.deepEqual(titles(tab(d)), ['A', 'A2']);
});

test('탭 둘 — 설정은 바꾼 항목만 쓴다', () => {
  const d = disk(), a = tab(d), b = tab(d);
  a.S.setSettings({ accent: 'green' });
  b.S.setSettings({ opacity: 40 });
  const s = tab(d).S.getSettings();
  assert.equal(s.accent, 'green'); assert.equal(s.opacity, 40);
});

test('돌아왔을 때 refresh로 다른 탭의 것을 읽고 알린다 (바뀐 것이 없으면 조용하다)', () => {
  const d = disk(), a = tab(d), b = tab(d), heard = [];
  b.S.onChange((w) => heard.push(w));
  b.S.refresh(); assert.deepEqual(heard, []);
  a.S.putLog(mk(a, 'A'));
  b.S.refresh(); assert.deepEqual(heard, ['external']);
  assert.deepEqual(titles(b), ['A']);
  b.S.refresh(); assert.deepEqual(heard, ['external']);
});

test('빈 일지는 남기지 않고, 비운 일지는 목록에서 빠진다', () => {
  const d = disk(), a = tab(d), log = mk(a, 'A');
  a.S.putLog(a.M.blankLog()); assert.equal(a.S.listLogs().length, 0);
  a.S.putLog(log); assert.equal(a.S.listLogs().length, 1);
  a.S.putLog({ ...log, title: '', exercises: [] }); assert.equal(tab(d).S.listLogs().length, 0);
});

test('저장된 것이 깨져 있으면 옆에 남겨 두고 시작한다', () => {
  const d = disk(); d.setItem('ironlog.v1', '{"v":1,"logs":[{"date"');
  const a = tab(d);
  assert.equal(a.S.listLogs().length, 0);
  a.S.putLog(mk(a, 'A'));
  assert.equal(d.getItem('ironlog.v1.broken'), '{"v":1,"logs":[{"date"');
  assert.deepEqual(titles(tab(d)), ['A']);
});

test('저장소를 못 쓰는 곳에서도 멈추지 않고, 그렇다고 알려 준다', () => {
  for (const broken of [{ getItem: () => null, setItem() { throw new Error('QuotaExceededError'); }, removeItem() {} }, undefined]) {
    const a = tab(broken);
    a.S.putLog(mk(a, 'A')); a.S.setSettings({ accent: 'green' });
    assert.equal(a.S.isPersistent(), false);
    assert.deepEqual(titles(a), ['A']);
    assert.equal(a.S.getSettings().accent, 'green');
  }
});

test('밖에서 온 id — 이상하거나 겹치면 새로 붙인다', () => {
  const { M, S } = tab(disk());
  const log = M.normalizeLog({ id: '"]<x>', date: '2026-12-29', exercises: [
    { id: 'same', name: 'A', rows: [{ id: 'r', reps: 1 }, { id: 'r', reps: 2 }] }, { id: 'same', name: 'B', rows: [{ id: 'same', reps: 3 }] }, { id: '__proto__', name: 'C', rows: [] }] });
  const ids = [log.id, ...log.exercises.flatMap((e) => [e.id, ...e.rows.map((r) => r.id)])];
  assert.equal(new Set(ids).size, ids.length, ids.join());
  for (const id of ids) assert.match(id, /^[A-Za-z0-9-]{1,40}$/);
  assert.equal(log.exercises[0].id, 'same');
  // 자바스크립트가 쓰는 이름의 운동 · 위치도 탈이 없다
  S.putLog(M.normalizeLog({ date: '2026-12-29', place: 'constructor', exercises: [{ name: 'toString', rows: [{ reps: 1 }] }, { name: '__proto__', rows: [{ reps: 1 }] }] }));
  assert.deepEqual([...S.exerciseNames()].sort(), ['__proto__', 'toString']);
  assert.deepEqual([...S.placeNames()], ['constructor']);
  assert.equal(S.getLog('constructor'), null);
});

test('백업 — 내보냈다가 다시 넣으면 그대로, 두 번 넣어도 늘지 않고, 많아도 빠르다', () => {
  const a = tab(disk()), many = [];
  for (let i = 0; i < 1500; i++) many.push(mk(a, '기록 ' + i, a.M.addDays('2026-12-29', -i), { place: i % 3 ? '집' : '헬스장', minutes: i % 90 }));
  assert.equal(a.S.importLogs(many).added, 1500);
  const backup = JSON.parse(JSON.stringify(a.S.exportBackup()));
  const b = tab(disk()), t = Date.now();
  assert.deepEqual({ ...b.S.importLogs(backup.logs) }, { added: 1500, skipped: 0 });
  assert.deepEqual({ ...b.S.importLogs(backup.logs) }, { added: 0, skipped: 1500 });
  assert.ok(Date.now() - t < 5000, (Date.now() - t) + 'ms');
  assert.equal(JSON.stringify(b.S.exportBackup().logs), JSON.stringify(backup.logs));
});

test('분으로 적은 기록 — 백업에 담기고, 다음에 같은 운동을 적을 때 지난 시간으로 꺼낸다', () => {
  const a = tab(disk());
  a.S.putLog(a.M.normalizeLog({ date: '2026-12-20', exercises: [{ name: '실내 자전거', rows: [{ minutes: 30 }] }, { name: '플랭크', rows: [{ kg: 10, minutes: 1, sets: 3 }] }] }));
  a.S.putLog(a.M.normalizeLog({ date: '2026-12-27', exercises: [{ name: '실내 자전거', rows: [{ minutes: 45 }, {}] }, { name: '', rows: [{ minutes: 20 }] }] }));
  const backup = JSON.parse(JSON.stringify(a.S.exportBackup()));
  assert.deepEqual(backup.logs.flatMap((l) => l.exercises), [{ name: '실내 자전거', rows: [{ minutes: 45 }] }, { name: '', rows: [{ minutes: 20 }] }, { name: '실내 자전거', rows: [{ minutes: 30 }] }, { name: '플랭크', rows: [{ kg: 10, minutes: 1, sets: 3 }] }]);
  const b = tab(disk());
  assert.deepEqual({ ...b.S.importLogs(backup.logs) }, { added: 2, skipped: 0 });
  assert.deepEqual({ ...b.S.importLogs(backup.logs) }, { added: 0, skipped: 2 });
  const last = b.S.lastRowsFor('실내 자전거', '없는 id');
  assert.equal(last.date, '2026-12-27'); assert.equal(JSON.stringify(last.rows), '[{"minutes":45}]');
});

test('백업 — 이름을 아직 안 적은 운동의 숫자도 빠뜨리지 않는다', () => {
  const a = tab(disk());
  a.S.putLog(a.M.normalizeLog({ date: '2026-12-29', title: '쓰는 중', exercises: [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 5 }, {}] }, { name: '', rows: [{ kg: 60, reps: 10 }, {}] }, { name: '', rows: [{}] }] }));
  const backup = JSON.parse(JSON.stringify(a.S.exportBackup()));
  assert.deepEqual(backup.logs[0].exercises, [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 5 }] }, { name: '', rows: [{ kg: 60, reps: 10 }] }]);
  const b = tab(disk());
  b.S.importLogs(backup.logs);
  assert.deepEqual([...b.S.listLogs()[0].exercises].map((e) => [e.name, e.rows[0].kg]), [['스쿼트', 100], ['', 60]]);
});

test('링크 · 스킬 파일에서 온 일지는 고친 뒤에도 찾는다 (그 표시는 백업 · 링크에 나가지 않는다)', () => {
  const d = disk(), a = tab(d), log = mk(a, '스킬이 만든 것'), key = a.M.fingerprint(a.M.contentKey(log));
  log.from = key + '-' + a.M.fingerprint('null');
  a.S.putLog(log);
  assert.equal(a.S.findFrom(key).id, log.id);
  log.title = '고친 것'; a.S.putLog(log);
  assert.equal(tab(d).S.findFrom(key).title, '고친 것');
  assert.equal(a.S.findFrom('없는것'), null);
  assert.equal(JSON.stringify(a.S.exportBackup()).includes(key), false);
  assert.equal(a.M.normalizeLog({ from: '<b>', exercises: [] }).from, '');
  const keys = new Set(); for (let i = 0; i < 20000; i++) keys.add(a.M.fingerprint('일지 ' + i)); assert.equal(keys.size, 20000);
});

test('써 본 위치는 최근 것 먼저 · 겹치지 않게', () => {
  const a = tab(disk());
  a.S.putLog(mk(a, '1', '2026-12-01', { place: '집' }));
  a.S.putLog(mk(a, '2', '2026-12-20', { place: '회사 헬스장' }));
  a.S.putLog(mk(a, '3', '2026-12-10', { place: '집' }));
  a.S.putLog(mk(a, '4', '2026-12-28'));
  assert.deepEqual([...a.S.placeNames()], ['회사 헬스장', '집']);
});
