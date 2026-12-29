// 단위 테스트 — node --test tests/unit.test.mjs  (브라우저 없이 · 표시 규칙 · 다듬기 · 글 읽기 · 링크)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['js/fmt.js', 'js/model.js', 'js/parse.js']) vm.runInThisContext(readFileSync(resolve(root, f), 'utf8'), { filename: f });
const F = globalThis.IronFmt, M = globalThis.IronModel, P = globalThis.IronParse;
const TODAY = '2026-12-29';
const parse = (t) => P.parseText(t, { today: TODAY });
const ex = (r) => M.exportLog(r.log).exercises;

test('표시 규칙 — 날짜 · 시간 · 숫자', () => {
  assert.deepEqual(F.dateParts('2026-12-29'), { y: 2026, m: 12, d: 29, dow: '화', dowLong: '화요일', ymd: '2026.12.29', md: '12월 29일', mdDot: '12.29' });
  assert.equal(F.dateParts('2026-02-30'), null);
  assert.equal(F.dateParts('nope'), null);
  assert.equal(F.duration(75), '1시간 15분');
  assert.equal(F.duration(45), '45분');
  assert.equal(F.duration(120), '2시간');
  assert.equal(F.duration(0), '');
  assert.equal(F.num(62.5), '62.5');
  assert.equal(F.num(8450), '8,450');
  assert.equal(F.num(1234567.891), '1,234,567.89');
  assert.equal(F.num(60.0), '60');
  assert.equal(F.num(null), '');
});

test('표시 규칙 — 줄 · 요약 (무게가 없으면 무게를 안 적는다)', () => {
  assert.equal(F.rowText({ kg: 60, reps: 10, sets: 5 }), '60kg × 10회 × 5세트');
  assert.equal(F.rowText({ kg: null, reps: 10, sets: 3 }), '10회 × 3세트');
  assert.equal(F.rowText({ kg: 62.5, reps: 8, sets: null }), '62.5kg × 8회');
  assert.equal(F.rowText({ kg: null, reps: null, sets: null }), '');
  const log = { exercises: [
    { name: '벤치프레스', rows: [{ kg: 60, reps: 10, sets: 5 }] },
    { name: '풀업', rows: [{ kg: null, reps: 10, sets: 3 }] },
    { name: '', rows: [{ kg: 100, reps: 1, sets: 1 }] },
    { name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 2 }, { kg: 120, reps: 3, sets: null }, { kg: null, reps: null, sets: null }] }] };
  assert.deepEqual(F.stats(log), { exercises: 3, sets: 11, volume: 60 * 10 * 5 + 100 * 5 * 2 + 120 * 3 });
  assert.equal(F.visibleExercises(log)[2].rows.length, 2);
});

test('다듬기 — 이상한 값은 버리고 범위 안으로', () => {
  const log = M.normalizeLog({ date: '2026-13-40', minutes: '75', title: '  가슴\n삼두  ', exercises: [
    { name: ' 벤치프레스 ', rows: [{ kg: '62,5', reps: 10.4, sets: -3 }, 'x', { kg: 99999, reps: 'abc', sets: 5 }] },
    null, { name: '<img src=x onerror=alert(1)>', rows: [] }] });
  assert.equal(log.date, M.today());
  assert.equal(log.minutes, 75);
  assert.equal(log.title, '가슴 삼두');
  assert.equal(log.exercises.length, 2);
  assert.deepEqual(log.exercises[0].rows.map(({ kg, reps, sets }) => ({ kg, reps, sets })), [{ kg: 62.5, reps: 10, sets: null }, { kg: 2000, reps: null, sets: 5 }]);
  assert.equal(log.exercises[1].rows.length, 1);
  assert.equal(M.normalizeLog(null), null);
  assert.equal(M.normalizeLog([1, 2]), null);
  assert.equal(M.normalizeLog('x'), null);
  assert.equal(M.isEmpty(M.blankLog('2026-12-29')), true);
  assert.equal(M.isEmpty(log), false);
});

test('글 읽기 — 기본 꼴', () => {
  const r = parse('벤치프레스 60kg 10회 5세트\n풀업 10회 3세트\n덤벨 컬 12.5kg 12회 3세트');
  assert.deepEqual(ex(r), [
    { name: '벤치프레스', rows: [{ kg: 60, reps: 10, sets: 5 }] },
    { name: '풀업', rows: [{ reps: 10, sets: 3 }] },
    { name: '덤벨 컬', rows: [{ kg: 12.5, reps: 12, sets: 3 }] }]);
  assert.equal(r.log.date, TODAY);
  assert.deepEqual(r.warnings, []);
});

test('글 읽기 — 단위 없이 · 기호 섞어서 · 차례 바꿔서', () => {
  const rows = (t) => ex(parse(t))[0].rows[0];
  assert.deepEqual(rows('스쿼트 100 5 5'), { kg: 100, reps: 5, sets: 5 });
  assert.deepEqual(rows('풀업 10 3'), { reps: 10, sets: 3 });
  assert.deepEqual(rows('푸시업 20'), { reps: 20 });
  assert.deepEqual(rows('벤치프레스: 60kg x 10 x 5'), { kg: 60, reps: 10, sets: 5 });
  assert.deepEqual(rows('벤치프레스 60kg × 10회 × 5세트'), { kg: 60, reps: 10, sets: 5 });
  assert.deepEqual(rows('벤치프레스 60kg*10*5'), { kg: 60, reps: 10, sets: 5 });
  assert.deepEqual(rows('벤치프레스 5세트 10회 60kg'), { kg: 60, reps: 10, sets: 5 });
  assert.deepEqual(rows('벤치프레스 60 10회'), { kg: 60, reps: 10 });
  assert.deepEqual(rows('벤치프레스 60키로 10번 5셋'), { kg: 60, reps: 10, sets: 5 });
  assert.deepEqual(rows('딥스 10회 3'), { reps: 10, sets: 3 });
  assert.deepEqual(rows('딥스 3세트 12'), { reps: 12, sets: 3 });
  assert.deepEqual(rows('Bench Press 60kg 10reps 5sets'), { kg: 60, reps: 10, sets: 5 });
  assert.deepEqual(rows('1. 레그프레스 — 220kg × 12회 × 4세트'), { kg: 220, reps: 12, sets: 4 });
  assert.equal(ex(parse('1. 레그프레스 — 220kg × 12회 × 4세트'))[0].name, '레그프레스');
});

test('글 읽기 — 날짜 · 운동 시간 · 제목', () => {
  let r = parse('2026.12.25 (금) · 1시간 15분\n가슴 · 삼두\n\n벤치프레스 60kg 10회 5세트');
  assert.equal(r.log.date, '2026-12-25'); assert.equal(r.log.minutes, 75); assert.equal(r.log.title, '가슴 · 삼두');
  r = parse('어제\n90분\n스쿼트 100 5 5');
  assert.equal(r.log.date, '2026-12-28'); assert.equal(r.log.minutes, 90); assert.equal(r.log.title, '');
  r = parse('12월 20일 일요일\n운동 시간: 1시간\n제목: 하체\n스쿼트 100 5 5');
  assert.equal(r.log.date, '2026-12-20'); assert.equal(r.log.minutes, 60); assert.equal(r.log.title, '하체');
  r = parse('오늘 등 · 이두\n풀업 10 3');
  assert.equal(r.log.date, TODAY); assert.equal(r.log.title, '등 · 이두');
  r = parse('12/27\n1.5시간\n풀업 10 3');
  assert.equal(r.log.date, '2026-12-27'); assert.equal(r.log.minutes, 90);
  r = P.parseText('12월 30일\n풀업 10 3', { today: '2027-01-02' });
  assert.equal(r.log.date, '2026-12-30', '1월에 적은 12월 날짜는 지난해');
  r = parse('2026-12-29 1h 20m\n풀업 10 3');
  assert.equal(r.log.minutes, 80);
});

test('글 읽기 — 시간처럼 보이는 운동 줄은 운동으로', () => {
  const r = parse('플랭크 1분 3세트\n벤치프레스 60kg 10회 5세트');
  assert.equal(r.log.minutes, 0);
  assert.equal(ex(r).length, 2);
});

test('글 읽기 — 무게 · 횟수가 다른 세트 (/ 또는 다음 줄)', () => {
  let r = parse('스쿼트 100kg 5회 2세트 / 120kg 3회 3세트');
  assert.deepEqual(ex(r), [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 2 }, { kg: 120, reps: 3, sets: 3 }] }]);
  r = parse('스쿼트\n100kg 5회 2세트\n120kg 3회 3세트\n풀업 8 4');
  assert.deepEqual(ex(r), [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 2 }, { kg: 120, reps: 3, sets: 3 }] }, { name: '풀업', rows: [{ reps: 8, sets: 4 }] }]);
  assert.equal(r.log.title, '');
});

test('글로 쓰기 ↔ 다시 읽기 (같은 일지가 나온다)', () => {
  const src = M.normalizeLog({ date: '2026-11-08', minutes: 130, title: '하체 · 등 (고중량)', exercises: [
    { name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 2 }, { kg: 120, reps: 3, sets: 3 }, { kg: 80, reps: 10, sets: 2 }] },
    { name: '컨벤셔널 데드리프트', rows: [{ kg: 140, reps: 5, sets: 3 }] },
    { name: '인클라인 덤벨 벤치프레스 (슈퍼세트 · 천천히 내리기)', rows: [{ kg: 27.5, reps: 10, sets: 4 }] },
    { name: '풀업', rows: [{ reps: 8, sets: 4 }] },
    { name: '행잉 레그레이즈', rows: [{ reps: 15 }] },
    { name: '스트레칭', rows: [] }] });
  const text = M.toText(src);
  assert.match(text, /^WORKOUT LOG\n2026\.11\.08 \(일\) · 2시간 10분\n하체 · 등 \(고중량\)\n\n1\. 스쿼트\n   100kg × 5회 × 2세트\n/);
  assert.match(text, /\n6종목 · 19세트 · 볼륨 [\d,.]+kg$/);
  const back = parse(text);
  assert.deepEqual(M.exportLog(back.log), M.exportLog(src));
  assert.deepEqual(back.warnings, []);
});

test('링크에 담기 ↔ 꺼내기 · 붙여넣기 종류 가리기', () => {
  const log = M.exportLog(parse('가슴\n벤치프레스 60kg 10회 5세트\n풀업 10 3').log);
  const enc = M.encodePayload({ log, settings: { accent: 'green' } });
  assert.match(enc, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(M.decodePayload(enc), { log, settings: { accent: 'green' } });
  assert.equal(M.decodePayload('!!!'), null);
  assert.equal(M.decodePayload(''), null);
  let a = P.parseAny('https://example.com/app/#log=' + enc);
  assert.equal(a.kind, 'log'); assert.deepEqual(M.exportLog(a.log), log); assert.deepEqual(a.settings, { accent: 'green' });
  a = P.parseAny(JSON.stringify(log));
  assert.equal(a.kind, 'log'); assert.deepEqual(M.exportLog(a.log), log);
  a = P.parseAny(JSON.stringify({ app: 'iron-log', logs: [log, {}, { exercises: [] }] }));
  assert.equal(a.kind, 'backup'); assert.equal(a.logs.length, 1);
  assert.equal(P.parseAny('{"broken":').kind, 'none');
  assert.equal(P.parseAny('   ').kind, 'none');
  assert.equal(P.parseAny('안녕하세요').kind, 'log', '숫자 없는 한 줄은 제목으로 읽힌다');
  assert.equal(P.parseAny('벤치프레스 60 10 5', { today: TODAY }).kind, 'log');
});

test('위치 — 적었을 때만 남고, 여러 모양으로 적어도 읽는다', () => {
  const log = M.normalizeLog({ date: '2026-12-29', place: '  동네\n헬스장 ', exercises: [{ name: '풀업', rows: [{ reps: 10, sets: 5 }] }] });
  assert.equal(log.place, '동네 헬스장');
  assert.equal(M.toText(log), 'WORKOUT LOG\n2026.12.29 (화)\n위치: 동네 헬스장\n\n1. 풀업 — 10회 × 5세트\n\n1종목 · 5세트');
  assert.equal(M.exportLog(M.normalizeLog({ date: '2026-12-29', exercises: [] })).place, undefined);
  assert.equal(M.normalizeLog({ place: '위'.repeat(60) }).place.length, M.LIMITS.place);
  assert.equal(M.isEmpty(M.normalizeLog({ place: '집' })), false);

  for (const line of ['위치: 스포애니 강남점', '장소 : 스포애니 강남점', '위치 스포애니 강남점', '장소 스포애니 강남점', '헬스장: 스포애니 강남점', 'Location: 스포애니 강남점', '📍스포애니 강남점', '- 위치: 스포애니 강남점']) {
    const r = P.parseText('오늘 1시간\n가슴\n' + line + '\n벤치프레스 60 10 5', { today: '2026-12-29' });
    assert.equal(r.log.place, '스포애니 강남점', line);
    assert.equal(r.log.title, '가슴', line);
    assert.equal(r.log.exercises.length, 1, line);
    assert.equal(r.found.place, true, line);
  }
  // 숫자가 든 위치도 운동으로 잘못 읽지 않는다
  assert.equal(P.parseText('위치: 한강공원 2호 철봉\n풀업 10 5', { today: '2026-12-29' }).log.place, '한강공원 2호 철봉');
  // 위치가 없으면 비어 있다
  assert.equal(P.parseText('벤치프레스 60 10 5', { today: '2026-12-29' }).log.place, '');
  // 앱이 쓴 글: 제목만 · 위치만 · 둘 다
  for (const [title, place] of [['가슴', ''], ['', '집'], ['가슴', '집'], ['', '']]) {
    const src = M.normalizeLog({ date: '2026-12-29', title, place, exercises: [{ name: '풀업', rows: [{ reps: 10, sets: 5 }] }] });
    assert.equal(JSON.stringify(M.exportLog(P.parseText(M.toText(src)).log)), JSON.stringify(M.exportLog(src)));
  }
});

test('맥에서 온 풀어진 한글(NFD)은 합쳐서 담는다', () => {
  const nfd = '벤치프레스'.normalize('NFD');
  assert.notEqual(nfd, '벤치프레스');
  assert.equal(M.normalizeLog({ exercises: [{ name: nfd, rows: [] }] }).exercises[0].name, '벤치프레스');
});
