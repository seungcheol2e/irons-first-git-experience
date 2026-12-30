// 화면과 상관없는 규칙 — node --test work-calendar/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
for (const f of ['date', 'model', 'parse', 'lines', 'file']) vm.runInThisContext(read('js/' + f + '.js'), { filename: f + '.js' });
const { CalDate: D, CalModel: M, CalParse: P, CalLines: L, CalFile: F } = globalThis;
const n = D.num, item = (o) => M.normalize({ title: '일정', ...o });
const at = (c, fn) => { const was = D.now, [y, mo, d] = c.today.split('-').map(Number), [h, mi] = c.now.split(':').map(Number); D.now = () => new Date(y, mo - 1, d, h, mi); try { fn(); } finally { D.now = was; } };
const days = (o, from, to) => M.starts(item(o), n(from), n(to)).map(D.str);

test('날짜 — 번호로 바꿨다가 되돌려도 같고, 없는 날짜는 받지 않는다', () => {
  for (const s of ['1999-12-31', '2024-02-29', '2026-12-30', '2100-03-01']) assert.equal(D.str(n(s)), s);
  for (const s of ['2026-02-29', '2026-13-01', '2026-1-1', '', null, 'abc']) assert.equal(n(s), null);
  assert.equal(D.dow(n('2026-12-30')), 3);
  assert.equal(D.str(D.addMonths(n('2026-01-31'), 1)), '2026-02-28');
  assert.equal(D.str(D.addMonths(n('2026-12-31'), -13)), '2025-11-30');
});

test('주차 — ISO 8601', () => {
  for (const [s, y, w] of [['2026-12-30', 2026, 53], ['2027-01-03', 2026, 53], ['2027-01-04', 2027, 1], ['2024-12-30', 2025, 1], ['2021-01-01', 2020, 53], ['2026-01-01', 2026, 1]]) assert.deepEqual(D.weekNo(n(s)), { y, w }, s);
});

test('공휴일 — 대체공휴일과 2026년에 새로 생긴 두 날', () => {
  const y = (year) => { const out = []; for (let d = n(year + '-01-01'); d <= n(year + '-12-31'); d++) if (D.holiday(d)) out.push(D.str(d).slice(5) + ' ' + D.holiday(d)); return out; };
  assert.deepEqual(y(2027).filter((s) => /대체/.test(s)).map((s) => s.slice(0, 5)), ['02-09', '05-03', '07-19', '08-16', '10-04', '10-11', '12-27']);   // 우주항공청 2027년 월력요항의 대체공휴일 7개
  assert.equal(D.holiday(n('2026-05-01')), '노동절'); assert.equal(D.holiday(n('2026-07-17')), '제헌절');
  assert.equal(D.holiday(n('2025-05-01')), ''); assert.equal(D.holiday(n('2025-07-17')), '');
  assert.equal(D.holiday(n('2027-02-07')), '설날'); assert.equal(D.holiday(n('2027-06-07')), '');
  assert.equal(D.holiday(n('2040-03-01')), '삼일절');
  assert.equal(D.str(D.workday(n('2026-12-31'), 1)), '2027-01-04');
  for (let year = 2025; year <= 2030; year++) for (const s of y(year)) assert.ok(!/undefined/.test(s), year + ' ' + s);
});

test('되풀이 — 매일 · 평일 · 매주 · 격주 · 매월 · n째 주 · 매년', () => {
  assert.deepEqual(days({ date: '2026-12-30', repeat: 'day' }, '2026-12-01', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(days({ date: '2026-12-30', repeat: 'weekday' }, '2026-12-30', '2027-01-05'), ['2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05']);   // 신정과 주말은 뺀다
  assert.deepEqual(days({ date: '2026-12-30', repeat: 'week', days: [1, 3] }, '2026-12-28', '2027-01-11'), ['2026-12-30', '2027-01-04', '2027-01-06', '2027-01-11']);
  assert.deepEqual(days({ date: '2026-12-30', repeat: 'week2', days: [1, 3] }, '2026-12-28', '2027-01-31'), ['2026-12-30', '2027-01-11', '2027-01-13', '2027-01-25', '2027-01-27']);
  assert.deepEqual(days({ date: '2026-12-31', repeat: 'month' }, '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(days({ date: '2027-01-20', repeat: 'nth' }, '2027-01-01', '2027-04-30'), ['2027-01-20', '2027-02-17', '2027-03-17', '2027-04-21']);
  assert.deepEqual(days({ date: '2027-01-29', repeat: 'nth' }, '2027-01-01', '2027-04-30'), ['2027-01-29', '2027-02-26', '2027-03-26', '2027-04-30']);   // 다섯째 금요일 = 마지막 금요일
  assert.deepEqual(days({ date: '2024-02-29', repeat: 'year' }, '2025-01-01', '2028-12-31'), ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  assert.deepEqual(days({ date: '2026-12-30', repeat: 'day', until: '2027-01-01', skip: ['2026-12-31'] }, '2026-01-01', '2028-01-01'), ['2026-12-30', '2027-01-01']);
  assert.equal(days({ date: '2020-01-01', repeat: 'week2' }, '2026-12-01', '2026-12-31').length, 3 - 1);                                                 // 오래전에 시작했어도 짝이 맞는 주에
});

test('일정 다듬기 — 앞뒤가 안 맞는 값도 보여 줄 수 있는 일정으로', () => {
  assert.equal(M.normalize({ title: 'x' }), null);
  assert.equal(M.normalize({ date: '2026-02-30' }), null);
  let it = item({ date: '2026-12-30', start: '15:00', end: '14:00' }); assert.deepEqual([it.start, it.end, it.endDate], ['15:00', '15:30', '2026-12-30']);
  it = item({ date: '2026-12-30', start: '22:00', end: '24:00' }); assert.deepEqual([it.end, it.endDate], ['00:00', '2026-12-31']);
  it = item({ date: '2026-12-30', start: '22:00', end: '00:00' }); assert.deepEqual([it.end, it.endDate], ['00:00', '2026-12-31']);
  it = item({ date: '2026-12-30', endDate: '2026-12-01', allDay: true, start: '10:00' }); assert.deepEqual([it.start, it.endDate], ['', '2026-12-30']);
  it = item({ kind: 'todo', date: '2026-12-30', start: '17:00', endDate: '2027-01-05' }); assert.deepEqual([it.allDay, it.start, it.endDate, it.end], [false, '17:00', '2026-12-30', '']);
  assert.deepEqual(item({ date: '2026-12-30', repeat: 'week' }).days, [3]);
  assert.equal(item({ date: '2026-12-30', repeat: 'week', until: '2026-01-01' }).until, '');
  assert.ok(/^e\w+/.test(item({ id: '<img>', date: '2026-12-30' }).id));
});

test('펼치기 — 여러 날 · 밤을 넘긴 일정 · 자정에 끝나는 일정', () => {
  const occ = (o, a, b) => M.occurrences([item(o)], n(a), n(b));
  assert.equal(occ({ date: '2026-12-28', endDate: '2027-01-02', allDay: true }, '2027-01-01', '2027-01-31').length, 1);
  const night = occ({ date: '2026-12-30', start: '22:00', endDate: '2026-12-31', end: '02:00' }, '2026-12-31', '2026-12-31');
  assert.equal(night.length, 1); assert.equal(night[0].bar, false); assert.equal(M.onDay(night, n('2026-12-31')).length, 0);
  assert.deepEqual(M.columns(night, n('2026-12-31')).map((g) => [g.a, g.b]), [[0, 120]]);
  const mid = occ({ date: '2026-12-30', start: '22:00', end: '24:00' }, '2026-12-30', '2026-12-31')[0];
  assert.deepEqual([mid.e - mid.s, mid.em], [0, 1440]);
  assert.equal(occ({ date: '2026-12-30', start: '10:00', endDate: '2027-01-01', end: '12:00' }, '2026-12-30', '2026-12-30')[0].bar, true);
});

test('달력 한 줄 — 겹치지 않게 윗줄부터', () => {
  const ws = n('2026-12-27'), it = [
    item({ id: 'a', date: '2026-12-28', endDate: '2026-12-30', allDay: true }), item({ id: 'b', date: '2026-12-30', endDate: '2027-01-05', allDay: true }),
    item({ id: 'c', date: '2026-12-31', start: '09:00', end: '10:00' }), item({ id: 'd', date: '2026-12-28', start: '09:00', end: '10:00' })];
  const row = Object.fromEntries(M.lanes(M.occurrences(it, ws, ws + 6), ws, 7).map((l) => [l.o.id, [l.a, l.b, l.lane, l.head, l.tail]]));
  assert.deepEqual(row, { a: [1, 3, 0, true, true], b: [3, 6, 1, true, false], d: [1, 1, 1, true, true], c: [4, 4, 0, true, true] });
});

test('시간표 — 겹치는 일정은 나란히, 빈 칸은 넓게', () => {
  const at = (id, start, end) => item({ id, date: '2026-12-30', start, end }), d = n('2026-12-30');
  const seg = M.columns(M.occurrences([at('a', '09:00', '11:00'), at('b', '09:30', '10:00'), at('c', '10:00', '11:00'), at('d', '11:00', '12:00')], d, d), d);
  assert.deepEqual(Object.fromEntries(seg.map((g) => [g.o.id, [g.col, g.cols, g.wide]])), { a: [0, 2, 1], b: [1, 2, 1], c: [1, 2, 1], d: [0, 1, 1] });
  assert.equal(M.booked(M.occurrences([at('a', '09:00', '11:00'), at('b', '10:00', '12:00')], d, d), d), 180);
  const three = M.columns(M.occurrences([at('a', '09:00', '12:00'), at('b', '09:00', '10:00'), at('c', '09:00', '09:30'), at('d', '10:30', '11:00')], d, d), d).find((g) => g.o.id === 'd');
  assert.deepEqual([three.col, three.cols, three.wide], [1, 3, 2]);
});

test('되풀이 일정 고치기 — 이 일정만 · 이 날부터 · 모두', () => {
  const it = item({ id: 'w', date: '2026-12-07', start: '10:00', end: '11:00', repeat: 'week', days: [1], skip: ['2026-12-14', '2027-01-11'] });
  const edit = (on, change, scope) => M.save(it, on, { ...M.clone(it), date: on, endDate: on, ...change }, scope);
  const all = (r, from, to) => { const map = new Map([[it.id, it]]); r.del.forEach((id) => map.delete(id)); r.put.forEach((x) => map.set(x.id, x)); return M.occurrences([...map.values()], n(from), n(to)).sort((a, b) => a.s - b.s).map((o) => o.on.slice(5) + ' ' + o.it.start); };
  assert.deepEqual(all(edit('2026-12-21', { date: '2026-12-22', endDate: '2026-12-22', start: '14:00', end: '15:00' }, 'one'), '2026-12-01', '2027-01-20'), ['12-07 10:00', '12-22 14:00', '12-28 10:00', '01-04 10:00', '01-18 10:00']);
  assert.deepEqual(all(edit('2026-12-28', { start: '14:00', end: '15:00' }, 'next'), '2026-12-01', '2027-01-20'), ['12-07 10:00', '12-21 10:00', '12-28 14:00', '01-04 14:00', '01-18 14:00']);
  assert.deepEqual(all(edit('2026-12-28', { date: '2026-12-29', endDate: '2026-12-29', days: [2] }, 'all'), '2026-12-01', '2027-01-20'), ['12-08 10:00', '12-22 10:00', '12-29 10:00', '01-05 10:00', '01-19 10:00']);
  assert.deepEqual(all(edit('2026-12-28', { repeat: '' }, 'all'), '2026-12-01', '2027-01-20'), ['12-28 10:00']);
  assert.deepEqual(all(M.remove(it, '2026-12-21', 'one'), '2026-12-01', '2027-01-06'), ['12-07 10:00', '12-28 10:00', '01-04 10:00']);
  assert.deepEqual(all(M.remove(it, '2026-12-21', 'next'), '2026-12-01', '2027-01-06'), ['12-07 10:00']);
  assert.deepEqual(M.remove(it, '2026-12-07', 'next').del, ['w']);
  const last = item({ id: 'z', date: '2026-12-07', repeat: 'week', days: [1], until: '2026-12-08' }); assert.deepEqual(M.remove(last, '2026-12-07', 'one').del, ['z']);
});

test('되풀이하는 할 일 — 끝냈다는 표시는 날마다 따로', () => {
  let it = item({ kind: 'todo', date: '2026-12-25', repeat: 'week' });
  it = M.toggleDone(it, '2027-01-01');
  assert.deepEqual(M.occurrences([it], n('2026-12-25'), n('2027-01-10')).map((o) => o.done), [false, true, false]);
  assert.deepEqual(M.toggleDone(it, '2027-01-01').done, []);
  const one = M.toggleDone(item({ kind: 'todo', date: '2026-12-30' }), '2026-12-30');
  assert.equal(M.occurrences([M.normalize({ ...one, date: '2027-01-05' })], n('2027-01-05'), n('2027-01-05'))[0].done, true);                          // 날짜를 옮겨도 끝낸 일은 끝낸 일
});

test('끌어서 옮기기 — 시각 · 요일이 따라간다', () => {
  const it = item({ date: '2026-12-28', start: '22:00', end: '23:30', repeat: 'week', days: [1, 3] }), o = M.occurrences([it], n('2026-12-28'), n('2026-12-28'))[0];
  const m = M.normalize(M.moved(o, n('2026-12-29'), 1380, 1470));
  assert.deepEqual([m.date, m.start, m.endDate, m.end, m.days], ['2026-12-29', '23:00', '2026-12-30', '00:30', [2, 3]]);
});

test('미루기 — 지난 것과 오늘 것은 오늘에서, 앞으로 올 것은 그날에서', () => {
  const to = (day, today) => M.later(n(day), n(today || '2026-12-30')).map((x) => x.label + ' ' + D.str(x.day).slice(5)).join(' · ');
  assert.equal(to('2026-12-30'), '내일로 12-31 · 다음 주로 01-06');
  assert.equal(to('2026-12-28'), '내일로 12-31 · 다음 주로 01-04');                       // 지난 월요일 것 → 다음 주 월요일
  assert.equal(to('2026-12-31'), '월요일로 01-04 · 다음 주로 01-07');                     // 신정과 주말을 건너뛴다
  assert.equal(to('2027-01-05'), '하루 뒤로 01-06 · 한 주 뒤로 01-12');
  assert.equal(to('2027-01-08'), '월요일로 01-11 · 한 주 뒤로 01-15');
  assert.equal(to('2026-12-30', '2027-01-08'), '월요일로 01-11 · 다음 주로 01-13');       // 금요일에 지난 것을 미루면
  assert.equal(to('2027-01-09', '2027-01-09'), '월요일로 01-11 · 다음 주로 01-16');
  assert.equal(to('2027-01-03', '2027-01-03'), '내일로 01-04 · 다음 주로 01-10');         // 일요일에서 다음 날은 월요일
});

test('빠른 입력 — 문장 표', () => {
  const c = JSON.parse(read('tests/parse-cases.json'));
  at(c, () => { for (const [text, want] of c.cases) { const got = P.read(text, {}); for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], text + ' → ' + k); } });
});

/* 표에 적힌 모양으로 — '+ 팀 회의 · 1월 5일 화요일 · 10:00 – 11:00 · @본사 12층' */
const line = (x) => {
  if (x.day !== null) return '# ' + D.mdw(x.day);
  const it = M.normalize({ ...x.r, title: x.r.title || '-' }), a = n(it.date), b = n(it.endDate), o = M.occurrences([it], a, a)[0];
  return (x.on ? '+ ' : '- ') + [it.title, D.mdw(a) + (b > a ? ' – ' + D.mdw(b) : ''), M.timeText(o), it.repeat && M.repeatText(it), it.kind === 'todo' && '할 일', it.place && '@' + it.place].filter(Boolean).join(' · ');
};
test('여러 건 — 붙여 넣은 글 표', () => {
  const c = JSON.parse(read('tests/lines-cases.json')), ctx = { today: n(c.today), base: n(c.today), cats: M.CATS, work: [540, 1080] };
  at(c, () => { for (const k of c.cases) assert.deepEqual(L.read(k.text.join('\n'), ctx).map(line), k.want, k.name); });
});

test('여러 건 — 고른 날 · 줄 바꿈 · 길이', () => {
  const ctx = { today: n('2026-12-30'), base: n('2027-02-10'), cats: M.CATS, work: [540, 1080] }, got = (s) => L.read(s, ctx).map(line);
  assert.deepEqual(got('10시 팀 회의\r\n\r\n1/5 점검\r면담 3시'), ['+ 팀 회의 · 2월 10일 수요일 · 10:00 – 11:00', '+ 점검 · 1월 5일 화요일 · 종일', '+ 면담 · 2월 10일 수요일 · 15:00 – 16:00']);
  assert.deepEqual(got(''), []); assert.deepEqual(got(' \n\t\n- \n'), []); assert.deepEqual(got(null), []);
  assert.equal(L.read('1/5 회의\n'.repeat(500), ctx).length, L.MAX);
  assert.ok(read('excel/vba/modLines.bas').includes('LINES_MAX As Long = ' + L.MAX) && JSON.parse(read('excel/texts.json'))['many.rest'].startsWith(L.MAX + '줄'), '엑셀판이 한 번에 읽는 줄 수');
  const t0 = Date.now(); L.read(('1월 5일(화) 오후 3시부터 5시까지 @본사 12층 아주 긴 제목의 회의 '.repeat(8) + '\n').repeat(L.MAX), ctx); assert.ok(Date.now() - t0 < 2500, '오래 걸린다');
  for (const t of ['\t\t\t', '날짜\t내용', '장소:', '일시:', '[]', '①②③', '😀😀', '(((((\n)))))', '-----\n=====', '1.\n2.\n3.', '월\n화\n수', '[가] [오후 3:12]', '\u0000\u0001', '제목:\n장소:\n일시:']) assert.doesNotThrow(() => L.read(t, ctx), t);
});

test('빠른 입력 — 엑셀판도 같은 정규식을 같은 차례로 쓴다', () => {
  const raw = JSON.parse(read('excel/texts.json')), parts = Object.keys(raw).filter((k) => k[0] === '{'), code = read('js/parse.js') + read('js/lines.js');
  const full = (s) => { for (let i = 0; i < 3; i++) for (const k of parts) s = s.split(k).join(raw[k]); return s; };
  const plain = Object.keys(raw).filter((k) => k.startsWith('rx.') && (!/^rx\.[nrdtbp]\d/.test(k) || code.includes('/' + raw[k] + '/')) && k !== 'rx.todo');
  for (const k of plain) assert.ok(code.includes('/' + full(raw[k]) + '/'), k + ' 가 parse.js · lines.js에 없다');
  const excel = Object.keys(raw).filter((k) => /^rx\.[nrdtbp]\d/.test(k) && !plain.includes(k)).map((k) => full(raw[k])), Was = globalThis.RegExp;
  const used = (text) => {
    const list = []; globalThis.RegExp = new Proxy(Was, { construct(T, a) { if (!list.includes(a[0])) list.push(a[0]); return new T(...a); } });
    try { P.read(text, {}); } finally { globalThis.RegExp = Was; } return list;
  };
  const all = new Set();
  for (const t of ['회의', '3시 회의', '매월 5일 3시', '매월 5일~7일 회의', '1/5부터 매월 5일 회의', '매일 회의', '1/5~1/7 매일 회의']) {
    const list = used(t); list.forEach((x) => all.add(x));
    assert.deepEqual(list, excel.filter((x) => list.includes(x)), t + ' — 차례가 다르다');
  }
  assert.deepEqual(excel.filter((x) => !all.has(x)), [], '엑셀에만 있다'); assert.equal(all.size, excel.length, '웹앱에만 있다');
});

test('빠른 입력 — 분류는 직접 지은 이름이 먼저', () => {
  const cats = [...M.CATS, { id: 'c1', name: '영업', color: 'sky' }, { id: 'c2', name: '프로젝트 나', color: 'lime' }];
  assert.equal(P.guess('영업 회의', cats), 'c1');
  assert.equal(P.guess('프로젝트 나 착수 회의', cats), 'c2');
  assert.equal(P.guess('주간 회의', cats), 'meet');
  assert.equal(P.guess('회의실 예약', cats), 'work');
  assert.equal(P.guess('영업 회의', M.CATS.map((c) => (c.id === 'etc' ? { ...c, name: '영업' } : c))), 'etc');   // 이름만 바꾼 분류도 직접 지은 이름이다
  assert.equal(P.guess('아무 일', [{ id: 'c1', name: '영업', color: 'sky' }]), 'c1');
});

test('빠른 입력 — 어떤 글을 넣어도 멈추거나 넘어지지 않는다', () => {
  for (const t of ['99시 99분', '13/45', '0월 0일', '⟦D1⟧⟦T9⟧', '매주', '까지까지까지', '~~~~', '1'.repeat(300), '월'.repeat(300), '(((((((', '매월 31일 31일간 24시간', '<b>회의</b> 3시', '매월 다섯째 월요일', '매월 0일', '매월 45일 점검', '매달 99일', '2월 30일 회의', '30일간', '0일 뒤']) {
    const t0 = Date.now(), r = P.read(t, {}); assert.ok(M.normalize({ ...r, title: r.title || 'x' }), t); assert.ok(Date.now() - t0 < 300, t);
  }
});

test('일정 파일 — 썼다가 읽으면 그대로', () => {
  const items = [
    item({ id: 'a1', title: '주간 회의, "팀"', cat: 'meet', date: '2026-12-28', start: '10:00', end: '11:00', repeat: 'week', days: [1, 3], until: '2027-03-31', skip: ['2027-01-04'], place: '3층', memo: '첫 줄\n둘째 줄', updatedAt: 1798600000000, createdAt: 1798600000000 }),
    item({ id: 'c3', kind: 'todo', title: '보고서', cat: 'work', date: '2027-01-01', start: '17:00', repeat: 'week', done: ['2027-01-01'], updatedAt: 1798600000000, createdAt: 1798600000000 }),
    item({ id: 'b2', title: '=SUM(A1)', cat: 'trip', allDay: true, date: '2027-01-05', endDate: '2027-01-07', memo: "-준비물\n'따옴표", updatedAt: 1798600000000, createdAt: 1798600000000 })];   // 파일에는 날짜순으로 적힌다
  const text = F.write(items, M.CATS), back = F.read(text), name = Object.fromEntries(M.CATS.map((c) => [c.name, c.id]));
  assert.ok(text.startsWith('\uFEFF구분,제목,')); assert.ok(text.includes("'=SUM(A1)"));
  assert.deepEqual(back.items.map((it) => ({ ...it, cat: name[it.cat] })), items);
  assert.deepEqual(back.cats, [{ name: '회의', color: 'blue' }, { name: '업무', color: 'teal' }, { name: '출장', color: 'orange' }]);
});

test('일정 파일 — 엑셀로 고쳐 저장한 것도 읽는다', () => {
  const r = F.read('구분\t제목\t분류\t종일\t시작일\t시작시각\t종료일\t종료시각\t완료\r\n일정\t미팅\t회의\t\t2026/12/30\t오후 2:00\t2026/12/30\t오후 3:30\t\r\n할 일\t정산\t업무\t\t2026. 12. 31\t\t\t\tY\r\n일정\t점검\t새 분류\t\t46387\t0.375\t\t\t\r\n일정\t날짜 없음\t\t\t\t\t\t\t\r\n');
  assert.deepEqual(r.items.map((i) => [i.title, i.cat, i.date, i.start, i.end, i.allDay, i.done.length]), [['미팅', '회의', '2026-12-30', '14:00', '15:30', false, 0], ['정산', '업무', '2026-12-31', '', '', true, 1], ['점검', '새 분류', '2026-12-31', '09:00', '10:00', false, 0]]);
  assert.equal(r.bad, 1);
  assert.equal(F.read('이름,나이\n가,1'), null); assert.equal(F.read(''), null);
  assert.equal(F.decode(Uint8Array.from([0xC8, 0xB8, 0xC0, 0xC7]).buffer), '회의');   // CP949
});
