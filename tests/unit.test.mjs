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
  assert.deepEqual(ex(r), [{ name: '플랭크', rows: [{ minutes: 1, sets: 3 }] }, { name: '벤치프레스', rows: [{ kg: 60, reps: 10, sets: 5 }] }]);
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

test('빠른 입력 — Claude의 답을 통째로 복사해도 일지만 읽는다', () => {
  const src = M.normalizeLog({ date: '2026-12-29', minutes: 75, title: '가슴 · 삼두', place: '동네 헬스장', exercises: [
    { name: '벤치프레스', rows: [{ kg: 60, reps: 10, sets: 5 }] }, { name: '플랭크 1분', rows: [{ sets: 3 }] }, { name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 2 }, { kg: 120, reps: 3, sets: 3 }] }] });
  const want = JSON.stringify(M.exportLog(src)), text = M.toText(src), url = 'https://example.github.io/app/#log=' + M.encodePayload({ log: M.exportLog(src), view: 'preview' });
  const same = (t, why) => { const r = P.parseAny(t, { today: TODAY }); assert.equal(r.kind, 'log', why); assert.equal(JSON.stringify(M.exportLog(r.log)), want, why); };
  same('```text\n' + text + '\n```\n\n[IRON LOG에서 열기](' + url + ') → **캡처해서 복사** → 인스타그램 스토리에 붙여넣기', '복사 단추 (마크다운)');
  same(text + '\n\nIRON LOG에서 열기 → 캡처해서 복사 → 인스타그램 스토리에 붙여넣기', '화면에서 골라 복사 (링크 주소가 빠짐)');
  same('오늘 일지예요!\n\n' + text + '\n\n앱 파일도 함께 만들었어요.\n100kg 넘긴 것 축하해요', '앞뒤에 다른 말');
  same('```text\n' + text + '\n```\n\n[IRON LOG에서 열기](' + url.slice(0, -30) + ') → 캡처', '링크가 잘렸으면 글을 읽는다');
  same('여기 ' + url + ' 이거야', '글 속의 링크');
  same('```json\n' + JSON.stringify(M.exportLog(src)) + '\n```', '코드 상자 속 JSON');
  assert.equal(P.parseAny(url.slice(0, -30)).kind, 'none');
  // 느슨한 글에 링크 줄이 섞여도 운동이 되지 않는다
  assert.deepEqual(ex(parse('벤치프레스 60 10 5\nhttps://example.com/x\n딥스 12 3')).map((e) => e.name), ['벤치프레스', '딥스']);
});

test('빠른 입력 — 쉼표로 이어 적은 운동을 가른다 (운동명 속 쉼표는 그대로)', () => {
  const names = (t) => ex(parse(t)).map((e) => e.name + ' ' + e.rows.map((r) => [r.kg, r.reps, r.sets].filter((v) => v !== undefined).join('x')).join('/'));
  assert.deepEqual(names('벤치프레스 60kg 10회 5세트, 딥스 12회 3세트, 풀업 10 3'), ['벤치프레스 60x10x5', '딥스 12x3', '풀업 10x3']);
  assert.deepEqual(names('스쿼트 100 5 5 / 120 3 3, 레그 컬 40 12 3'), ['스쿼트 100x5x5/120x3x3', '레그 컬 40x12x3']);
  assert.deepEqual(names('- 벤치 60 10 5, 딥스 12 3\n- 풀업 10 3'), ['벤치 60x10x5', '딥스 12x3', '풀업 10x3']);
  assert.deepEqual(names('벤치프레스, 클로즈그립 60 10 5'), ['벤치프레스, 클로즈그립 60x10x5']);
  assert.deepEqual(names('레그프레스 45도, 와이드 100 10 5').length, 1);
  assert.deepEqual(names('데드리프트 100kg 5회, 5세트'), ['데드리프트 100x5x5']);
  const r = parse('어제 1시간 15분, 벤치 60 10 5, 딥스 12 3');
  assert.equal(r.log.date, '2026-12-28'); assert.equal(r.log.minutes, 75); assert.equal(r.log.exercises.length, 2);
  const q = parse('2026년 12월 20일, 가슴 1시간\n벤치 60 10 5');
  assert.equal(q.log.date, '2026-12-20'); assert.equal(q.log.title, '가슴'); assert.equal(q.log.minutes, 60);
});

test('빠른 입력 — 실제로 흔한 적기 (표)', () => {
  const row = (r) => [r.kg !== undefined ? r.kg + 'kg' : '', r.reps !== undefined ? r.reps + '회' : '', r.minutes !== undefined ? r.minutes + '분' : '', r.sets !== undefined ? r.sets + '세트' : ''].filter(Boolean).join('×');
  const read = (t) => { const o = M.exportLog(parse(t).log); return [o.date.slice(5), o.minutes || '', o.title || '', o.place || ''].join('|').replace(/^12-29\|\|\|$/, '') + ' ' + o.exercises.map((e) => `${e.name}: ${e.rows.map(row).join(' / ')}`.trim()).join(' ; '); };
  const TABLE = [
    /* 숫자가 붙은 이름 — 모르는 단위는 이름에 남긴다 */
    ['플랭크 90초 3세트', '플랭크 90초: 3세트'], ['플랭크 3세트 60초', '플랭크 60초: 3세트'], ['플랭크 60초 x 3세트', '플랭크 60초: 3세트'], ['러닝 5km', '러닝 5km:'], ['러닝 10km 50분', '러닝 10km: 50분'],
    ['인클라인 30도 덤벨프레스 22 12 4', '인클라인 30도 덤벨프레스: 22kg×12회×4세트'], ['T5 로우 40kg 10회 4세트', 'T5 로우: 40kg×10회×4세트'], ['머신2 40 10 4', '머신2: 40kg×10회×4세트'], ['시티드로우 7번 핀 12회 4세트', '시티드로우 7번 핀: 12회×4세트'],
    ['21s 바벨컬 20 21 3', '21s 바벨컬: 20kg×21회×3세트'], ['풀업 (밴드) 10회 3세트', '풀업 (밴드): 10회×3세트'], ['1/2 스쿼트 60 10 5', '1/2 스쿼트: 60kg×10회×5세트'],
    /* 순서 · 붙여 쓰기 · 말끝 */
    ['벤치프레스60kg 10회 5세트', '벤치프레스: 60kg×10회×5세트'], ['60kg 벤치프레스 10회 5세트', '벤치프레스: 60kg×10회×5세트'], ['1.5kg 덤벨 레터럴 15 3', '덤벨 레터럴: 1.5kg×15회×3세트'], ['20회 5세트 스쿼트', '스쿼트: 20회×5세트'],
    ['벤치 60kg로 10회씩 5세트 했어', '벤치: 60kg×10회×5세트'], ['벤치프레스 (60kg×10회×5세트)', '벤치프레스: 60kg×10회×5세트'], ['풀업 +10kg 8회 3세트', '풀업: 10kg×8회×3세트'], ['벤치프레스 1,000kg 1회', '벤치프레스: 1000kg×1회'],
    ['스쿼트 5x5 100kg', '스쿼트: 100kg×5회×5세트'], ['bench press 3x10 @ 60kg', 'bench press: 60kg×10회×3세트'], ['레그 익스텐션: 45kg, 12회, 4세트', '레그 익스텐션: 45kg×12회×4세트'],
    /* 세트마다 다른 무게 · 횟수 */
    ['벤치 60/70/80kg 10회', '벤치: 60kg×10회 / 70kg×10회 / 80kg×10회'], ['벤치 60/70/80kg 10회 3세트', '벤치: 60kg×10회×1세트 / 70kg×10회×1세트 / 80kg×10회×1세트'],
    ['벤치 80kg 10/8/6회', '벤치: 80kg×10회 / 80kg×8회 / 80kg×6회'], ['벤치 80kg 10, 8, 6회', '벤치: 80kg×10회 / 80kg×8회 / 80kg×6회'], ['벤치 60kg 10회 8회 6회', '벤치: 60kg×10회 / 60kg×8회 / 60kg×6회'], ['풀업 10/8/6', '풀업: 10회 / 8회 / 6회'],
    ['벤치 60kg 10회, 70kg 8회, 80kg 5회', '벤치: 60kg×10회 / 70kg×8회 / 80kg×5회'], ['벤치 60x10, 70x8, 80x5', '벤치: 60kg×10회 / 70kg×8회 / 80kg×5회'], ['벤치\n60 10\n70 8\n80 5', '벤치: 60kg×10회 / 70kg×8회 / 80kg×5회'],
    ['벤치\n1세트 60kg 10회\n2세트 70kg 8회\n3세트 80kg 5회', '벤치: 60kg×10회×1세트 / 70kg×8회×1세트 / 80kg×5회×1세트'], ['벤치\n1. 60kg 10회\n2. 70kg 8회', '벤치: 60kg×10회 / 70kg×8회'],
    ['스쿼트 100kg 5회 2세트 / 10회 3세트', '스쿼트: 100kg×5회×2세트 / 10회×3세트'], ['스쿼트 100kg 5회 / 120kg 3회 2세트', '스쿼트: 100kg×5회 / 120kg×3회×2세트'], ['풀업\n12/10/8', '풀업: 12회 / 10회 / 8회'],
    /* 한 줄에 운동 여럿 */
    ['벤치 60 10 5 / 딥스 12 3 / 풀업 10 3', '벤치: 60kg×10회×5세트 ; 딥스: 12회×3세트 ; 풀업: 10회×3세트'], ['벤치 60kg 10회 5세트하고 딥스 12회 3세트했어', '벤치: 60kg×10회×5세트 ; 딥스: 12회×3세트'], ['벤치 60kg 10회 5세트, 70kg 8회 3세트, 딥스 12회 3세트', '벤치: 60kg×10회×5세트 / 70kg×8회×3세트 ; 딥스: 12회×3세트'],
    ['풀업 +10kg 8회, 딥스 +5kg 10회, 푸시업 20회', '풀업: 10kg×8회 ; 딥스: 5kg×10회 ; 푸시업: 20회'],
    /* 숫자 둘 — 보통 횟수 · 세트, 세트로 보기 어려우면 무게 · 횟수 */
    ['크런치 50 3', '크런치: 50회×3세트'], ['벤치 60 10', '벤치: 60kg×10회'], ['덤벨컬 12.5 10', '덤벨컬: 12.5kg×10회'], ['스쿼트 120 5', '스쿼트: 120kg×5회'], ['데드리프트 180 1', '데드리프트: 180kg×1회'], ['푸시업 30 10', '푸시업: 30회×10세트'], ['풀업\n10kg 8회\n20 7', '풀업: 10kg×8회 / 20회×7세트'],
    /* 날짜 · 시간 · 제목 · 위치 */
    ['12/28 가슴 1시간 10분\n풀업 10 3', '12-28|70|가슴| 풀업: 10회×3세트'], ['12.28(월) 등\n풀업 10 3', '12-28||등| 풀업: 10회×3세트'], ['26.12.28 하체\n풀업 10 3', '12-28||하체| 풀업: 10회×3세트'], ['261228\n풀업 10 3', '12-28||| 풀업: 10회×3세트'],
    ['동네헬스장에서 가슴 1시간\n풀업 10 3', '12-29|60|가슴|동네헬스장 풀업: 10회×3세트'], ['어제 집에서 운동했어\n푸시업 20 5', '12-28|||집 푸시업: 20회×5세트'], ['가슴 삼두\n동네 헬스장\n풀업 10 3', '12-29||가슴 삼두|동네 헬스장 풀업: 10회×3세트'],
    ['가슴\n스포애니 강남점\n풀업 10 3', '12-29||가슴|스포애니 강남점 풀업: 10회×3세트'], ['가슴 찢어짐\n풀업 10 3', '12-29||가슴 찢어짐| 풀업: 10회×3세트'], ['유산소 30분\n풀업 10 3', '유산소: 30분 ; 풀업: 10회×3세트'], ['#오운완 #헬스타그램\n풀업 10 3', '풀업: 10회×3세트']
  ];
  for (const [text, want] of TABLE) assert.equal(read(text).trim(), want, JSON.stringify(text));
  /* 넘겨짚은 것 · 빠뜨린 것은 말해 준다 */
  for (const [text, re] of [['벤치 60 10', /60 10 → 60kg 10회/], ['벤치 60kg 10회 5세트 힘들었음', /넣지 않았어요: 힘들었음/], ['벤치 60kg 8~12회 4세트', /남는 숫자/], ['벤치 135lb 10 5', /kg으로 바꿔/]]) assert.match(parse(text).warnings.join('\n'), re, text);
  for (const text of ['벤치프레스 60kg 10회 5세트', '풀업 10 3', '벤치 60/70/80kg 10회', '플랭크 90초 3세트']) assert.deepEqual(parse(text).warnings, [], text);
});

test('빠른 입력 — 아주 긴 글을 붙여넣어도 멈추지 않는다', () => {
  for (const t of ['벤치' + ' '.repeat(1e5) + '60 10 5', '1'.repeat(1e5), '```\n' + '\n'.repeat(1e5) + 'a', '벤치 60 10 5, '.repeat(1e4)]) {
    const t0 = performance.now(); P.parseAny(t, { today: TODAY }); assert.ok(performance.now() - t0 < 1500);
  }
  assert.match(parse('벤치 60 10 5, '.repeat(1e4)).warnings.join(), /앞부분만 읽었어요/);
  assert.deepEqual(parse('벤치 60 10 5\n'.repeat(30)).warnings, []);
});
