/* 브라우저로 실제로 써 보기 — node tests/e2e.mjs (Playwright와 Chromium 필요)
   시각은 2026-12-30(수) 10:52로 멈춰 두고 본다 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(e ? '' : b); });
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const URL_ = `http://localhost:${server.address().port}/`, NOW = '2026-12-30T10:52:00+09:00';
const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8', LANGUAGE: 'ko' }, args: ['--lang=ko'] });   /* 한글 파일 이름을 그대로 받으려면 · 날짜 칸이 연 → 월 → 일 차례로 나오게 */
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const only = process.argv[2], queue = [];                                                   /* 시험마다 브라우저 자리가 따로라 여섯씩 함께 돌린다 */

async function open(o = {}) {
  const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, hasTouch: !!o.touch, isMobile: !!o.touch, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|ERR_/.test(m.text())) p.errors.push(m.text()); });
  await p.route(/jsdelivr/, (r) => r.abort());
  await p.clock.install({ time: new Date(o.now || NOW) });
  if (o.init) await p.addInitScript(o.init, o.arg);
  await p.goto(URL_); await p.clock.runFor(50);
  if (!o.examples && await p.locator('#note button').isVisible()) { await p.click('#note button'); await p.clock.runFor(7000); }
  return p;
}
const test = (name, fn) => { if (!only || name.includes(only)) queue.push({ name, fn }); };
async function run({ name, fn }) {
  const pages = [];
  try { await fn(async (o) => { const p = await open(o); pages.push(p); return p; }); for (const p of pages) assert.deepEqual(p.errors, [], '화면에서 난 오류'); console.log('ok   ' + name); return true; }
  catch (e) { console.log('FAIL ' + name + '\n     ' + String(e.stack || e).split('\n').slice(0, 14).join('\n     ')); for (const p of pages) if (p.errors.length) console.log('     오류:', p.errors.slice(0, 3)); return false; }
  finally { for (const p of pages) await p.context().close().catch(() => {}); }
}
const items = (p) => p.evaluate(() => CalStore.items(true).map((x) => ({ ...x })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt)));
const add = async (p, text) => { await p.keyboard.press('n'); await p.keyboard.type(text); await p.keyboard.press('Enter'); await p.clock.runFor(400); };
const put = (p, list) => p.evaluate((l) => { CalStore.apply({ put: l.map((x) => CalModel.normalize(x)), del: [] }); }, list);
const cell = (p, n) => p.locator(`.d[aria-label^="${n}"]`);
const undo = async (p) => { await p.click('#toast button'); await p.clock.runFor(400); };
async function drag(p, from, to, steps = 8) { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps }); await p.mouse.move(to.x, to.y, { steps }); await p.mouse.up(); await p.clock.runFor(400); }
const mid = async (l, dy) => { const b = await l.boundingBox(); return { x: b.x + b.width / 2, y: b.y + (dy === undefined ? b.height / 2 : dy) }; };

test('처음 열면 예시가 보이고, 비우면 다시 나오지 않는다', async (open) => {
  const p = await open({ examples: true });
  assert.equal(await p.textContent('#title'), '2026년 12월'); assert.match(await p.textContent('#sub'), /오늘 30일 수요일 · 53주차/);
  assert.deepEqual(await p.locator('.wn-no').allTextContents(), ['49', '50', '51', '52', '53']);
  assert.ok(await p.locator('.ev').count() > 10); assert.equal((await items(p)).length, 0);
  await p.click('#note button'); assert.equal(await p.locator('.ev').count(), 0); assert.ok(await p.locator('#note').isHidden());
  await p.reload(); await p.clock.runFor(50); assert.equal(await p.locator('.ev').count(), 0);
});

test('예시는 진짜 일정을 하나 적으면 사라지고, 되돌리면 돌아온다', async (open) => {
  const p = await open({ examples: true });
  await add(p, '내일 오후 3시 주간 회의 1시간');
  assert.equal(await p.locator('.ev').count(), 1); assert.equal((await items(p)).length, 1);
  await undo(p); assert.equal((await items(p)).length, 0); assert.ok(await p.locator('.ev').count() > 10);
});

test('한 줄로 적기 — 읽은 것을 보여 주고 그대로 넣는다', async (open) => {
  const p = await open();
  await p.keyboard.press('n'); await p.keyboard.type('다음주 화요일 오후 2시 협력사 미팅 1시간 반 @판교 3층');
  assert.match(await p.textContent('.found'), /협력사 미팅 · 1월 5일 화요일 14:00 – 15:30 · 판교 3층/);
  await p.keyboard.press('Enter'); await p.clock.runFor(400);
  const [it] = await items(p); assert.deepEqual([it.title, it.date, it.start, it.end, it.cat, it.place], ['협력사 미팅', '2027-01-05', '14:00', '15:30', 'meet', '판교 3층']);
  assert.equal(await p.textContent('#title'), '2027년 1월'); assert.match(await p.textContent('#day .big'), /15/);   /* 적은 날로 간다 */
  assert.match(await p.textContent('#toast'), /1월 5일 화요일에 적었어요/);
  /* 그대로 적기 · 손으로 고친 칸은 건드리지 않는다 */
  await p.keyboard.press('n'); await p.keyboard.type('3시 회의록'); await p.click('.found button'); assert.ok(await p.locator('.found').isHidden()); await p.keyboard.press('Enter'); await p.clock.runFor(400);
  assert.ok((await items(p)).some((x) => x.title === '3시 회의록'));
  await p.keyboard.press('n'); await p.fill('.edit input[type=date] >> nth=0', '2027-02-10'); await p.click('.cats button:has-text("교육")'); await p.fill('#e-title', '내일 5시 발표'); await p.click('#e-save'); await p.clock.runFor(400);
  const x = (await items(p)).find((y) => /발표/.test(y.title)); assert.deepEqual([x.date, x.cat, x.title], ['2027-02-10', 'edu', '발표']);
});

test('한글을 조합하는 중의 Enter는 저장하지 않는다', async (open) => {
  const p = await open(); await p.keyboard.press('n'); await p.keyboard.type('보고서');
  await p.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true }); document.getElementById('e-title').dispatchEvent(e); });
  assert.equal((await items(p)).length, 0); assert.ok(await p.locator('.sheet').isVisible());
});

test('적던 것을 실수로 닫으면 다시 열 수 있다', async (open) => {
  const p = await open(); await p.keyboard.press('n'); await p.keyboard.type('내일 3시 면담'); await p.fill('#e-memo', '이력서 보기'); await p.keyboard.press('Escape'); await p.clock.runFor(400);
  await undo(p); assert.equal(await p.inputValue('#e-title'), '내일 3시 면담'); assert.equal(await p.inputValue('#e-memo'), '이력서 보기');
  await p.click('#e-save'); await p.clock.runFor(400); const [it] = await items(p); assert.deepEqual([it.title, it.date, it.start, it.memo], ['면담', '2026-12-31', '15:00', '이력서 보기']);
  await p.keyboard.press('n'); await p.keyboard.press('Escape'); await p.clock.runFor(7000); assert.ok(!(await p.locator('#toast.on').count()));   /* 빈 창은 조용히 닫힌다 */
});

const paste = (p, sel, text) => p.evaluate(({ sel, text }) => { const d = new DataTransfer(); d.setData('text/plain', text); document.querySelector(sel).dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, { sel, text });
const got = (p) => p.locator('.got .row').evaluateAll((l) => l.map((b) => (b.getAttribute('aria-checked') === 'true' ? '+ ' : '- ') + b.querySelector('b').textContent + ' · ' + b.querySelector('small').textContent));
const MAIL = '안녕하세요. 다음 주 일정 공유드립니다.\n\n1월 5일(화)\n- 10:00 팀 회의 (본사 12층)\n- 14:00~15:30 고객사 미팅\n1월 6일(수)\n- 부산 출장\n- 17시까지 견적서 제출\n\n감사합니다.';
test('여러 건 — 받은 글을 붙여 넣으면 읽어 보여 주고, 고른 것만 한 번에 저장한다', async (open) => {
  const p = await open(); await p.keyboard.press('n'); await p.click('#e-many'); await p.clock.runFor(400);
  assert.equal(await p.textContent('.sheet.on h3'), '여러 건 한꺼번에 적기'); assert.equal(await p.evaluate(() => document.activeElement.id), 'm-text'); assert.ok(await p.locator('#m-save').isDisabled());
  await p.fill('#m-text', MAIL);
  assert.deepEqual(await got(p), ['+ 팀 회의 · 1월 5일 화요일 10:00 – 11:00 · 본사 12층 · 회의', '+ 고객사 미팅 · 1월 5일 화요일 14:00 – 15:30 · 회의', '+ 부산 출장 · 1월 6일 수요일 종일 · 출장', '+ 견적서 제출 · 1월 6일 수요일 17:00까지 할 일 · 업무']);
  assert.equal(await p.textContent('#m-save'), '4건 저장'); assert.match(await p.textContent('.got .fold'), /빼 둔 줄 1/);
  await p.click('.got .fold'); assert.equal((await got(p))[4], '- 감사합니다. · 1월 6일 수요일 종일 · 업무');
  await p.locator('.got .row').nth(1).click(); assert.equal(await p.textContent('#m-save'), '3건 저장'); assert.match(await p.evaluate(() => document.activeElement.textContent), /고객사 미팅/, '누른 줄에 머문다');
  await p.fill('#m-text', '1/4 시무식\n' + MAIL); assert.equal((await got(p)).filter((x) => x[0] === '-').length, 2, '글을 고쳐도 빼 둔 것은 그대로');
  await p.click('#m-save'); await p.clock.runFor(400);
  assert.deepEqual((await items(p)).map((x) => [x.title, x.kind, x.date, x.start, x.place]), [['시무식', 'event', '2027-01-04', '', ''], ['팀 회의', 'event', '2027-01-05', '10:00', '본사 12층'], ['부산 출장', 'event', '2027-01-06', '', ''], ['견적서 제출', 'todo', '2027-01-06', '17:00', '']]);
  assert.match(await p.textContent('#toast'), /4건을 적었어요/); assert.match(await p.textContent('#day .big'), /14/); assert.equal(await p.textContent('#title'), '2027년 1월');
  await undo(p); assert.equal((await items(p)).length, 0, '한 번에 되돌린다');
});

test('여러 건 — 제목 칸에 여러 줄을 붙여 넣어도 열린다 · 이미 있는 것 · 모두 할 일로 · 날짜 없는 줄', async (open) => {
  const p = await open(); await add(p, '1/5 10시 팀 회의'); await p.keyboard.press('n'); await paste(p, '#e-title', '1/5 10시 팀 회의\n1/6 점검\n'); await p.clock.runFor(400);
  assert.equal(await p.inputValue('#m-text'), '1/5 10시 팀 회의\n1/6 점검\n'); assert.notEqual(await p.evaluate(() => document.activeElement.id), 'm-text', '읽은 것을 자판이 가리지 않게');
  assert.deepEqual((await got(p)).map((x) => x.slice(0, 7)), ['- 팀 회의 ', '+ 점검 · ']); assert.equal(await p.textContent('.got .tag'), '이미 있음'); await p.click('#m-save'); await p.clock.runFor(400); assert.equal((await items(p)).length, 2);
  await p.keyboard.press('n'); await paste(p, '#e-title', '한 줄만'); assert.ok(await p.locator('#e-title').isVisible(), '한 줄이면 그대로 붙는다'); await p.keyboard.press('Escape'); await p.clock.runFor(400);
  await cell(p, '1월 13일').dblclick(); await p.click('#e-many'); await p.clock.runFor(400); await p.fill('#m-text', '비품 신청\n메일 답장\n비품 신청'); assert.deepEqual(await got(p), ['+ 비품 신청 · 1월 13일 수요일 종일 · 업무', '+ 메일 답장 · 1월 13일 수요일 종일 · 업무', '+ 비품 신청 · 1월 13일 수요일 종일 · 업무']);
  await p.locator('.got .row').nth(2).click(); assert.deepEqual((await got(p)).map((x) => x[0]), ['+', '+', '-'], '같은 줄이 둘이어도 누른 것만');
  await p.click('.many .switch'); await p.fill('#m-date', '2027-01-15'); await p.locator('#m-date').blur(); assert.equal((await got(p))[0], '+ 비품 신청 · 1월 15일 금요일까지 할 일 · 업무');
  /* 실수로 닫아도 이어서 */
  await p.keyboard.press('Escape'); await p.clock.runFor(400); await undo(p); assert.deepEqual((await got(p)).map((x) => x[0]), ['+', '+', '-']); assert.equal(await p.inputValue('#m-date'), '2027-01-15');
  await p.locator('#m-text').press('Control+Enter'); await p.clock.runFor(400); assert.deepEqual((await items(p)).slice(2).map((x) => [x.title, x.kind, x.date]), [['비품 신청', 'todo', '2027-01-15'], ['메일 답장', 'todo', '2027-01-15']]);
});

test('바로 하기 — 하나 더 · 내일로 · 다음 주로', async (open) => {
  const p = await open(), tap = async (t) => { await p.click(`.quick button:has-text("${t}")`); await p.clock.runFor(400); }, labels = () => p.locator('.quick button').allTextContents();
  await put(p, [{ id: 'a', title: '자료 준비', kind: 'todo', cat: 'work', date: '2026-12-28' }, { id: 'b', title: '점검', cat: 'work', date: '2026-12-30', start: '10:00', end: '11:30', place: '3층', memo: '열쇠' }, { id: 'w', title: '주간 회의', cat: 'meet', date: '2026-12-02', start: '14:00', end: '15:00', repeat: 'week', days: [3] }]);
  const open1 = async (t) => { await p.locator('.ev', { hasText: t }).last().click(); await p.clock.runFor(400); };
  await open1('자료 준비'); assert.deepEqual(await labels(), ['하나 더같은 내용으로', '내일로12월 31일 목', '다음 주로1월 4일 월']); await tap('내일로'); assert.match(await p.textContent('#toast'), /12월 31일 목요일\(으\)로 옮겼어요/); assert.equal((await items(p)).find((x) => x.id === 'a').date, '2026-12-31');
  assert.equal(await p.textContent('#title'), '2026년 12월', '보던 자리에 머문다'); await undo(p); assert.equal((await items(p)).find((x) => x.id === 'a').date, '2026-12-28');
  /* 고치던 것까지 함께 저장한다 */
  await open1('점검'); await p.fill('#e-title', '설비 점검'); await tap('다음 주로'); let x = (await items(p)).find((y) => y.id === 'b'); assert.deepEqual([x.title, x.date, x.start, x.end, x.endDate, x.place, x.memo], ['설비 점검', '2027-01-06', '10:00', '11:30', '2027-01-06', '3층', '열쇠']);
  /* 되풀이하는 것은 이번 것만 */
  await open1('주간 회의'); await tap('내일로'); assert.match(await p.textContent('#toast'), /이번 것만 12월 31일 목요일 14:00/); let list = await items(p); assert.deepEqual(list.find((y) => y.id === 'w').skip, ['2026-12-30']); assert.deepEqual(list.filter((y) => y.title === '주간 회의' && y.id !== 'w').map((y) => [y.date, y.repeat, y.start]), [['2026-12-31', '', '14:00']]); await undo(p); assert.equal((await items(p)).length, 3);
  await open1('주간 회의'); await p.selectOption('#e-repeat', 'week2'); assert.deepEqual(await p.locator('.quick button').evaluateAll((l) => l.map((b) => b.disabled)), [false, true, true], '되풀이를 고치는 중에는 미루지 못한다'); await p.keyboard.press('Escape'); await p.clock.runFor(400);
  /* 하나 더 — 내용은 같고 되풀이는 빼고, 새로 적는 창에서 고쳐 저장한다 */
  await open1('주간 회의'); await tap('하나 더'); assert.equal(await p.textContent('.sheet.on h3'), '하나 더 적기'); assert.equal(await p.inputValue('#e-title'), '주간 회의'); assert.equal(await p.inputValue('#e-repeat'), ''); assert.equal(await p.locator('.quick').count(), 0); await p.fill('.edit input[type=date] >> nth=0', '2027-01-08'); await p.click('#e-save'); await p.clock.runFor(400);
  x = (await items(p)).find((y) => y.date === '2027-01-08'); assert.deepEqual([x.title, x.start, x.end, x.repeat, x.cat], ['주간 회의', '14:00', '15:00', '', 'meet']); assert.equal((await items(p)).length, 4);
  /* 앞으로 올 것은 그날에서 센다 · 끝낸 할 일에는 미루기가 없다 */
  await cell(p, '1월 8일').click(); await p.click('#day .row-main'); assert.deepEqual((await labels()).slice(1), ['월요일로1월 11일 월', '한 주 뒤로1월 15일 금']); await p.fill('.edit input[type=date] >> nth=0', '2027-01-12'); assert.deepEqual((await labels()).slice(1), ['하루 뒤로1월 13일 수', '한 주 뒤로1월 19일 화'], '날짜를 고치면 따라간다'); await p.keyboard.press('Escape'); await p.clock.runFor(7000);
  await p.keyboard.press('t'); await p.evaluate(() => { const it = CalStore.get('a'); CalStore.apply({ put: [CalModel.toggleDone(it, it.date)], del: [] }); }); await open1('자료 준비'); assert.deepEqual(await labels(), ['하나 더같은 내용으로']);
});

test('앱이 새 판으로 바뀌어 화면이 새로 열려도 보던 자리와 적던 창이 이어진다', async (open) => {
  const hot = (d) => { window.claude = { use: () => Promise.resolve(null), hot: { snapshot: (fn) => { window.__snap = fn; }, ready: (fn) => { fn(d || {}); } } }; };
  const snap = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__snap())));
  const p = await open({ init: hot });
  await put(p, [{ id: 'a', title: '정기 점검', date: '2027-02-02', start: '10:00', end: '11:00', repeat: 'week' }]);
  assert.equal((await snap(p)).draft, null);
  await p.click('.tabbar button[data-tab=week]'); await p.click('#btn-next'); await p.clock.runFor(400);
  await p.keyboard.press('n'); await p.keyboard.type('다음주 목요일 3시 품질 회의 @공장'); await p.fill('#e-memo', '도면 챙기기'); await p.click('.cats button:has-text("출장")');
  const q = await open({ init: hot, arg: await snap(p), examples: true });                                    /* 저장된 일정은 없는 새 화면 */
  assert.equal(await q.getAttribute('#app', 'data-tab'), 'week'); assert.equal(await q.textContent('#sub'), await p.textContent('#sub'));
  assert.equal(await q.inputValue('#e-title'), '다음주 목요일 3시 품질 회의 @공장'); assert.equal(await q.inputValue('#e-memo'), '도면 챙기기');
  await q.click('#e-save'); await q.clock.runFor(400);
  const [it] = await items(q); assert.deepEqual([it.title, it.date, it.start, it.place, it.memo, it.cat], ['품질 회의', '2027-01-07', '15:00', '공장', '도면 챙기기', 'trip']);
  /* 고치던 일정 — 있으면 그 일정을 이어서, 지워졌으면 새로 적는 창으로 */
  await p.keyboard.press('Escape'); await p.clock.runFor(400);
  await p.evaluate(() => CalEdit.resume({ today: CalDate.today(), now: CalDate.today() * 1440 + 652, day: CalDate.today(), cats: CalStore.cats(), prefs: CalStore.prefs(), cat: (id) => CalStore.cats().find((x) => x.id === id), commit: () => {} }, { id: 'a', on: '2027-02-09', raw: '정기 점검 (연기)', plain: true, hand: {}, form: { kind: 'event', title: '정기 점검', cat: 'work', allDay: false, date: '2027-02-09', start: '13:00', endDate: '2027-02-09', end: '14:00', repeat: 'week', days: [2], until: '', place: '', memo: '' } }));
  assert.equal(await p.textContent('.sheet h3'), '일정'); assert.equal(await p.inputValue('#e-title'), '정기 점검 (연기)'); assert.equal((await snap(p)).draft.on, '2027-02-09');
  /* 여러 건을 적던 창도 */
  await p.keyboard.press('Escape'); await p.clock.runFor(400); await p.keyboard.press('n'); await p.click('#e-many'); await p.fill('#m-text', '1/5 점검\n1/6 면담'); await p.locator('.got .row').first().click();
  const r = await open({ init: hot, arg: await snap(p), examples: true }); assert.equal(await r.inputValue('#m-text'), '1/5 점검\n1/6 면담'); assert.deepEqual((await got(r)).map((x) => x[0]), ['-', '+']);
});

test('날짜와 시각을 자판으로 친다 — 치는 동안의 값에 흔들리지 않는다', async (open) => {
  const p = await open(), date = p.locator('.sheet input[type=date]'), time = p.locator('.sheet input[type=time]');
  const type = async (el, keys) => { await p.locator('#e-title').focus(); await el.focus(); for (const k of keys) await p.keyboard.press(k); };
  const now = async () => [await date.nth(0).inputValue(), await time.nth(0).inputValue(), await date.nth(1).inputValue(), await time.nth(1).inputValue()].join(' ');
  await p.click('#btn-new'); await p.fill('#e-title', '해외 거래처 방문');
  await type(date.nth(0), '20271130'); assert.equal(await now(), '2027-11-30 11:00 2027-11-30 12:00');
  await type(date.nth(1), '20271224'); assert.equal(await now(), '2027-11-30 11:00 2027-12-24 12:00');
  await type(date.nth(1), '20271130'); assert.equal(await now(), '2027-11-30 11:00 2027-11-30 12:00');
  await type(date.nth(1), '20270105'); assert.equal(await date.nth(0).inputValue(), '2027-11-30', '다 적기 전에는 시작하는 날을 건드리지 않는다');
  await p.keyboard.press('Tab'); await p.locator('#e-title').focus(); assert.equal(await now(), '2027-01-05 11:00 2027-01-05 12:00');
  await type(time.nth(0), ['ArrowRight', '1', '0', '3', '0']); assert.equal((await now()).slice(11, 16), '10:30');
  await type(time.nth(1), ['ArrowRight', '1', '1', '0', '0']); assert.equal(await now(), '2027-01-05 10:30 2027-01-05 11:00', '1을 친 순간(01:00)에 다음 날로 넘어갔다가 돌아온다');
  await type(date.nth(0), '2028'); await p.keyboard.press('Backspace'); await p.locator('#e-title').focus(); assert.match(await date.nth(0).inputValue(), /^\d{4}-01-05$/, '지우다 만 칸은 되돌린다');
  await date.nth(0).focus(); await p.click('.cats button:has-text("출장")'); assert.equal(await p.locator('.cats button[aria-checked=true]').textContent(), '출장', '날짜 칸에서 바로 분류를 눌러도 눌린다');
  await p.click('#e-save'); await p.clock.runFor(400);
  assert.equal((await items(p)).length, 1);
});
test('월간 — 누르면 고르고, 두 번 누르면 그날에 적는다', async (open) => {
  const p = await open(); await cell(p, '12월 16일').click();
  assert.match(await p.textContent('#day .dc'), /1216/); assert.match(await p.textContent('#day .dc-top'), /14일 전/);
  await cell(p, '12월 9일').dblclick(); assert.equal(await p.inputValue('.edit input[type=date] >> nth=0'), '2026-12-09'); assert.equal(await p.inputValue('.edit input[type=time] >> nth=0'), '09:00');
  await p.fill('#e-title', '점검'); await p.click('#e-save'); await p.clock.runFor(400); assert.equal((await items(p))[0].date, '2026-12-09');
});

test('월간 — 끌어서 옮기고 되돌린다 (여러 날 일정은 잡은 자리를 지킨다)', async (open) => {
  const p = await open(); await put(p, [{ id: 'a', title: '회의', cat: 'meet', date: '2026-12-08', start: '10:00', end: '11:00' }, { id: 'b', title: '출장', cat: 'trip', date: '2026-12-14', endDate: '2026-12-16', allDay: true }]);
  await drag(p, await mid(p.locator('.ev', { hasText: '회의' })), await mid(cell(p, '12월 17일')));
  assert.deepEqual((await items(p)).map((x) => [x.id, x.date, x.start]), [['b', '2026-12-14', ''], ['a', '2026-12-17', '10:00']]); assert.ok(await p.locator('.sheet').count() === 0);
  await undo(p); assert.equal((await items(p))[0].date, '2026-12-08');
  const bar = await p.locator('.ev', { hasText: '출장' }).boundingBox();
  await drag(p, { x: bar.x + bar.width - 20, y: bar.y + 10 }, await mid(cell(p, '12월 24일'))); const b = (await items(p)).find((x) => x.id === 'b'); assert.deepEqual([b.date, b.endDate], ['2026-12-22', '2026-12-24']);
  /* 달력 밖에 놓거나 Esc를 누르면 그대로 */
  await drag(p, await mid(p.locator('.ev', { hasText: '회의' })), { x: 1300, y: 60 }); assert.equal((await items(p)).find((x) => x.id === 'a').date, '2026-12-08');
});

test('월간 — 넘치는 날은 몇 개 더 있는지 보인다', async (open) => {
  const p = await open(); await put(p, Array.from({ length: 9 }, (_, i) => ({ id: 'm' + i, title: '일정 ' + i, date: '2026-12-10', start: `${String(9 + i).padStart(2, '0')}:00`, end: `${String(9 + i).padStart(2, '0')}:30` })));
  const shown = await p.locator('.ev').count(), more = await p.textContent('.more'); assert.equal(shown + +more.slice(1), 9);
  const row = await p.locator('.wk').nth(1).boundingBox(), last = await p.locator('.more').boundingBox(); assert.ok(last.y + last.height <= row.y + row.height + 1, '칸을 넘지 않는다');
});

test('주간 — 끌어서 만들고, 옮기고, 늘린다', async (open) => {
  const p = await open(); await p.keyboard.press('2'); await p.clock.runFor(50);
  assert.equal(await p.locator('.tt-c').count(), 7); assert.match(await p.textContent('#sub'), /12\.27 – 1\.2 · 53주차/); assert.equal(await p.locator('.now-t').textContent(), '10:52');
  const hh = await p.locator('.tt').evaluate((e) => parseFloat(getComputedStyle(e).getPropertyValue('--hh')));
  const col = p.locator('.tt-c[data-n]').nth(4), at = async (c, h) => mid(c, (h - 8) * hh);
  await drag(p, await at(col, 13.05), await at(col, 14.5)); assert.equal(await p.inputValue('.edit input[type=time] >> nth=0'), '13:00'); assert.equal(await p.inputValue('.edit input[type=time] >> nth=1'), '14:30');
  await p.fill('#e-title', '자료 정리'); await p.click('#e-save'); await p.clock.runFor(400); let [it] = await items(p); assert.deepEqual([it.date, it.start, it.end], ['2026-12-31', '13:00', '14:30']);
  await drag(p, await mid(p.locator('.blk'), 10), await (async () => { const a = await mid(p.locator('.blk'), 10), b = await mid(p.locator('.tt-c').nth(2)); return { x: b.x, y: a.y - 2 * hh }; })());
  [it] = await items(p); assert.deepEqual([it.date, it.start, it.end], ['2026-12-29', '11:00', '12:30']);
  const b = await p.locator('.blk').boundingBox(); await drag(p, { x: b.x + 30, y: b.y + b.height - 3 }, { x: b.x + 30, y: b.y + b.height - 3 + hh }); [it] = await items(p); assert.deepEqual([it.date, it.start, it.end], ['2026-12-29', '11:00', '13:30']);
  /* 빈 곳을 그냥 누르면 한 시간짜리 */
  const q = await at(p.locator('.tt-c').nth(1), 15.7); await p.mouse.click(q.x, q.y); await p.clock.runFor(50); assert.deepEqual([await p.inputValue('.edit input[type=date] >> nth=0'), await p.inputValue('.edit input[type=time] >> nth=0'), await p.inputValue('.edit input[type=time] >> nth=1')], ['2026-12-28', '15:30', '16:30']);
});

test('주간 — 5일로 보면 주말 일정이 있다고 알려 주고, 밤 일정이 있으면 거기까지 펼친다', async (open) => {
  const p = await open(); await put(p, [{ id: 's', title: '토요 근무', date: '2027-01-02', start: '09:00', end: '12:00' }, { id: 'n', title: '야간 점검', date: '2026-12-29', start: '22:00', endDate: '2026-12-30', end: '02:00' }]);
  await p.keyboard.press('2'); await p.click('.seg button:has-text("5일")'); await p.clock.runFor(50);
  assert.equal(await p.locator('.tt-c').count(), 5); assert.match(await p.textContent('.wbar .chip'), /토 · 일 일정 1개/); assert.equal(await p.locator('.blk').count(), 2); assert.equal(await p.locator('.tt-fold').count(), 0);   /* 0시~24시가 모두 필요하다 */
  await p.click('.wbar .chip'); assert.equal(await p.locator('.tt-c').count(), 7);
});

test('되풀이 일정 — 이 일정만 · 이 날부터 · 모두', async (open) => {
  const p = await open(); await add(p, '매주 월요일 10시 팀 회의'); let list = await items(p); assert.deepEqual([list[0].repeat, list[0].days, list[0].date], ['week', [1], '2027-01-04']);
  assert.equal(await p.locator('.ev').count(), 5);   /* 1월 4 · 11 · 18 · 25일 + 마지막 줄의 2월 1일 */
  await p.locator('.ev').nth(1).click(); assert.equal(await p.inputValue('.edit input[type=date] >> nth=0'), '2027-01-11'); await p.fill('#e-title', '특별 회의'); await p.click('#e-save'); await p.click('.picks button:has-text("이 일정만")'); await p.clock.runFor(400);
  list = await items(p); assert.equal(list.length, 2); assert.deepEqual(list[0].skip, ['2027-01-11']); assert.deepEqual([list[1].title, list[1].date, list[1].repeat], ['특별 회의', '2027-01-11', '']); assert.equal(await p.locator('.ev').count(), 5);
  await p.locator('.ev').nth(2).click(); await p.click('#e-del'); await p.click('.picks button:has-text("이 날부터")'); await p.clock.runFor(400); assert.equal(await p.locator('.ev').count(), 2); assert.equal((await items(p))[0].until, '2027-01-17');
  await undo(p); assert.equal(await p.locator('.ev').count(), 5);
  await p.locator('.ev').nth(0).click(); await p.click('#e-del'); await p.keyboard.press('Escape'); await p.clock.runFor(400); assert.equal((await items(p)).length, 2, '고르지 않으면 그대로');
});

test('할 일 — 적고 끝내고 되살린다', async (open) => {
  const p = await open(); await add(p, '금요일까지 보고서 제출'); await add(p, '어제까지 계약서 검토'); let list = await items(p); assert.ok(list.every((x) => x.kind === 'todo'));
  assert.deepEqual(await p.locator('#todo .tag').allTextContents(), ['1일 지남', 'D-2']); assert.equal(await p.textContent('#todo .count'), '2');
  await p.locator('#todo .tick').first().click(); await p.clock.runFor(400); assert.equal(await p.textContent('#todo .count'), '1'); assert.deepEqual((await items(p))[0].done, ['2026-12-29']);
  await p.click('#todo .fold'); assert.equal(await p.locator('#todo .row.done').count(), 1); await p.locator('#todo .row.done .tick').click(); assert.equal(await p.textContent('#todo .count'), '2');
  await add(p, '매주 금요일 주간 보고 마감'); assert.equal(await p.locator('#todo .row').count(), 3); await p.locator('#todo .row', { hasText: '주간 보고' }).locator('.tick').click(); assert.match(await p.locator('#todo .row', { hasText: '주간 보고' }).locator('.tag').textContent(), /D-9/);
});

test('찾기와 거르기', async (open) => {
  const p = await open(); await put(p, [{ id: 'a', title: '예산 회의', cat: 'meet', date: '2025-03-05', start: '10:00', end: '11:00' }, { id: 'b', title: '예산안 쓰기', cat: 'work', date: '2027-01-08', allDay: true, memo: '부산 지사' }, { id: 'c', title: '점검', cat: 'work', date: '2026-12-01', allDay: true, repeat: 'day' }]);
  await p.keyboard.press('/'); assert.equal(await p.evaluate(() => document.activeElement.id), 'find'); await p.keyboard.type('예산'); assert.equal(await p.locator('#found .row').count(), 2); await p.fill('#find', '부산'); assert.equal(await p.locator('#found .row').count(), 1);
  await p.fill('#find', '점검'); assert.equal(await p.locator('#found .row').count(), 3); await p.fill('#find', '없는말'); assert.match(await p.textContent('#found'), /찾지 못했어요/);
  await p.fill('#find', ''); await p.click('.pick-row .chip:has-text("회의")'); assert.match(await p.textContent('#found'), /일정이 없어요/); await p.click('.pick-row .chip:has-text("전체")'); assert.ok(await p.locator('#found .row').count() > 30);
  await p.click('#found .chip:has-text("지난 일정")'); assert.equal(await p.locator('#found .lday').first().locator('.i-date b').textContent(), '1');
});

test('자판 — 옮겨 다니기', async (open) => {
  const p = await open(); await p.keyboard.press('ArrowRight'); assert.equal(await p.textContent('#title'), '2027년 1월'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); assert.equal(await p.textContent('#title'), '2026년 11월'); await p.keyboard.press('t'); assert.equal(await p.textContent('#title'), '2026년 12월');
  await cell(p, '12월 30일').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); assert.match(await p.textContent('#day .dc'), /신정/); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), '1월 1일 금요일, 신정');
  await p.keyboard.press('ArrowDown'); assert.equal(await p.textContent('#title'), '2027년 1월'); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), '1월 8일 금요일'); await p.keyboard.press('Enter'); assert.equal(await p.inputValue('.edit input[type=date] >> nth=0'), '2027-01-08');
  await p.keyboard.press('Escape'); await p.clock.runFor(400); await p.keyboard.press('3'); assert.ok(await p.locator('#find').isVisible()); await p.keyboard.press('1'); assert.ok(await p.locator('.cal').isVisible());
});

test('설정 — 바꾼 것이 남는다', async (open) => {
  const p = await open(); await add(p, '1/5 부산 출장'); await p.click('#btn-set'); await p.click('.swatch[aria-label="초록"]'); await p.click('.seg button:has-text("월요일")'); await p.locator('.switch').click();
  await p.locator('[data-cat=trip] input').fill('외근'); await p.locator('[data-cat=trip] input').blur(); await p.locator('[data-cat=trip] .swatch').first().click(); await p.click('.colors [aria-label="분홍"]');
  await p.click('.set .link'); await p.keyboard.type('인사'); await p.keyboard.press('Tab'); await p.reload(); await p.clock.runFor(50);
  assert.equal(await p.getAttribute('html', 'data-accent'), 'green'); assert.equal(await p.locator('.dow [role=columnheader]').first().textContent(), '월'); assert.equal(await p.locator('.cal.wn').count(), 0);
  assert.deepEqual(await p.evaluate(() => CalStore.cats().map((c) => c.name + ':' + c.color).slice(2)), ['외근:pink', '교육:purple', '휴가:rose', '기타:gray', '인사:sky']);
  /* 쓰던 분류를 지우면 일정은 기타로 */
  await p.click('#btn-set'); await p.click('[data-cat=trip] .ibtn'); await p.click('.picks button.danger'); await p.clock.runFor(400); assert.equal((await items(p))[0].cat, 'etc'); assert.ok(!(await p.evaluate(() => CalStore.cats().some((c) => c.id === 'trip'))));
});

test('파일로 내보내고 다른 브라우저에서 가져온다', async (open) => {
  const p = await open(); await add(p, '내일 3시 "예산", 회의'); await add(p, '매주 수금 9시 점검'); await add(p, '금요일까지 =SUM 정리'); await p.click('#btn-set');
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('.row2 button:has-text("내보내기")')]); assert.equal(file.suggestedFilename(), '업무캘린더_2026-12-30.csv'); const at = await file.path(), text = fs.readFileSync(at, 'utf8'); assert.ok(text.startsWith('\uFEFF구분,제목,')); assert.match(text, /"내일/.test(text) ? /x/ : /""예산""/);
  const q = await open(); await q.click('#btn-set'); let [pick] = await Promise.all([q.waitForEvent('filechooser'), q.click('.row2 button:has-text("가져오기")')]); await pick.setFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: fs.readFileSync(at) }); await q.waitForFunction(() => CalStore.items(true).length === 3);
  const strip = (l) => l.map(({ createdAt, updatedAt, ...x }) => x); assert.deepEqual(strip(await items(q)).sort((a, b) => (a.id < b.id ? -1 : 1)), strip(await items(p)).sort((a, b) => (a.id < b.id ? -1 : 1)));
  assert.match(await q.textContent('#toast'), /새로 3개/);
  [pick] = await Promise.all([q.waitForEvent('filechooser'), q.click('.row2 button:has-text("가져오기")')]); await pick.setFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: fs.readFileSync(at) }); await q.waitForFunction(() => /이미 있는 3개/.test(document.getElementById('toast').textContent)); assert.equal((await items(q)).length, 3);
  [pick] = await Promise.all([q.waitForEvent('filechooser'), q.click('.row2 button:has-text("가져오기")')]); await pick.setFiles({ name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('아무 글') }); await q.waitForFunction(() => /일정 파일이 아니에요/.test(document.getElementById('toast').textContent));
});

test('적은 글은 마크업으로 읽지 않는다', async (open) => {
  const p = await open(), bad = '<img src=x onerror="window.hacked=1"><b>굵게</b>'; await put(p, [{ id: 'x', title: bad, place: bad, memo: bad, date: '2026-12-30', start: '11:00', end: '12:00' }]); await p.evaluate((b) => CalStore.setCats([{ id: 'a', name: b, color: 'blue' }]), bad);
  for (const k of ['1', '2', '3']) { await p.keyboard.press(k); await p.clock.runFor(50); } await p.locator('#found .row-main').first().click(); await p.keyboard.press('Escape'); await p.click('#btn-set'); await sleep(50);
  assert.equal(await p.evaluate(() => window.hacked), undefined); assert.equal(await p.locator('#app img, #layer img').count(), 0);
});

test('자정이 지나면 오늘이 옮겨 간다', async (open) => {
  const p = await open({ now: '2026-12-31T23:58:00+09:00' }); assert.match(await p.textContent('#day .dc-top'), /오늘/); await p.clock.runFor(4 * 60 * 1000); assert.equal(await p.textContent('#title'), '2027년 1월'); assert.equal(await p.locator('.d.today').getAttribute('aria-label'), '1월 1일 금요일, 신정'); assert.match(await p.textContent('#day .dc-top'), /오늘/);
});

test('다른 탭에서 고친 것이 보이고, 서로 덮어쓰지 않는다', async (open) => {
  const p = await open(), q = await open({ ctx: p.context() }); await add(p, '내일 10시 회의'); await q.waitForFunction(() => document.querySelectorAll('.ev').length === 1); await add(q, '내일 11시 면담'); await p.waitForFunction(() => document.querySelectorAll('.ev').length === 2); assert.equal((await items(p)).length, 2);
});

test('저장할 수 없는 화면이면 알린다', async (open) => {
  const p = await open({ init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('막힘'); } }); } }); assert.match(await p.textContent('#note'), /저장할 수 없어요/); await add(p, '내일 10시 회의'); assert.equal((await items(p)).length, 1);
});

test('못 읽는 저장 내용은 옆에 남겨 둔다', async (open) => {
  const p = await open({ init: () => { if (!sessionStorage.seen) { sessionStorage.seen = 1; localStorage.setItem('workcal.v1', '{"items":[{'); } } }); await add(p, '내일 10시 회의'); assert.equal(await p.evaluate(() => localStorage.getItem('workcal.v1.broken')), '{"items":[{'); assert.equal((await items(p)).length, 1);
});

/* ── Claude 안에서 — 계정 저장소 흉내 ── 두 기기가 같은 저장소를 본다 */
const fake = (o) => {
  const subs = [], db = window.__db = { docs: Object.create(null), fail: null };
  const push = () => { const docs = Object.keys(db.docs).map((id) => ({ id, exists: true, data: () => Object.freeze(JSON.parse(db.docs[id])) })); subs.forEach((f) => f({ docs, metadata: { fromCache: false, hasPendingWrites: false } })); };
  db.set = (id, v) => { if (v === null) delete db.docs[id]; else db.docs[id] = JSON.stringify(v); push(); };
  if (o && o.docs) Object.assign(db.docs, o.docs);
  const write = (id, v) => new Promise((ok, no) => setTimeout(() => { if (db.fail) { no({ code: db.fail }); return; } db.set(id, v); ok(); }, 20));
  const col = (path) => { if (path !== 'data/users/u1') throw new TypeError(path); return { doc: (id) => ({ set: (v) => write(id, v), delete: () => write(id, null) }), onSnapshot: (f, bad) => { db.bad = bad; subs.push(f); f({ docs: [], metadata: { fromCache: true, hasPendingWrites: false } }); setTimeout(push, (o && o.slow) || 30); return () => {}; } }; };
  window.claude = { use: (n) => Promise.resolve(n === 'db' ? { collection: col } : n === 'user' ? { id: () => Promise.resolve((o && o.uid) === undefined ? 'u1' : o.uid) } : null) };
};
test('Claude 계정에 저장 — 올리고, 다른 기기에서 고친 것을 받고, 지운 것은 지운다', async (open) => {
  const p = await open({ init: fake, arg: { slow: 5000 }, examples: true }); assert.equal(await p.locator('.ev').count(), 0, '답을 기다리는 동안 예시를 넣지 않는다'); assert.match(await p.textContent('#note'), /불러오고 있어요/); await p.clock.runFor(5000);     /* 화면의 시계는 저절로도 흐르므로, 컴퓨터가 바빠도 답보다 먼저 볼 수 있게 넉넉히 */
  await p.waitForFunction(() => CalStore.where() === 'cloud'); assert.ok(await p.locator('.ev').count() > 10);
  const docs = () => p.evaluate(() => Object.fromEntries(Object.entries(__db.docs).map(([k, v]) => [k, JSON.parse(v)]))); assert.deepEqual(await docs(), {}, '예시는 올리지 않는다');
  await add(p, '내일 10시 회의'); await p.clock.runFor(500); let d = await docs(); const id = Object.keys(d).find((k) => k !== 'prefs'); assert.equal(d[id].title, '회의'); assert.equal(d.prefs.prefs.example, false); assert.equal(await p.evaluate(() => CalStore.waiting()), 0);
  await p.evaluate(({ id, x }) => __db.set(id, { ...x, title: '임원 회의', updatedAt: x.updatedAt + 5 }), { id, x: d[id] }); assert.match(await p.textContent('.ev'), /임원 회의/);
  await p.evaluate((x) => __db.set('from-phone', { ...x, id: 'from-phone', title: '휴대전화에서', date: '2026-12-10', endDate: '2026-12-10' }), d[id]); assert.equal(await p.locator('.ev').count(), 2);
  await p.evaluate((id) => __db.set(id, null), id); assert.deepEqual(await p.locator('.ev .tx').allTextContents(), ['휴대전화에서']);
  await p.locator('.ev').click(); await p.click('#e-del'); await p.clock.runFor(500); assert.deepEqual(Object.keys(await docs()), ['prefs']);
  await p.click('#btn-set'); assert.match(await p.textContent('.sheet-body'), /내 Claude 계정에 저장돼요/);
});
test('Claude 계정 — 끊겼다 이어지면 다시 올리고, 쓸 수 없는 계정이면 이 브라우저에 남긴다', async (open) => {
  const p = await open({ init: fake, examples: true }); await p.clock.runFor(200); await p.evaluate(() => { __db.fail = 'unavailable'; }); await add(p, '내일 10시 회의'); await p.clock.runFor(3000); assert.equal(await p.evaluate(() => CalStore.waiting()), 2); await p.evaluate(() => { __db.fail = null; }); await p.clock.runFor(40000); assert.equal(await p.evaluate(() => CalStore.waiting()), 0); assert.equal(await p.evaluate(() => Object.keys(__db.docs).length), 2);
  await p.evaluate(() => { __db.fail = 'invalid_argument'; }); await add(p, '내일 11시 면담'); await p.clock.runFor(500); assert.equal(await p.evaluate(() => CalStore.where()), 'local'); assert.equal((await items(p)).length, 2); assert.match(await p.textContent('#note'), /이 브라우저에만/); await p.evaluate(() => { __db.fail = null; }); await p.click('#btn-set'); assert.match(await p.textContent('.sheet-body'), /계정에 연결하지 못해서/);
});
test('Claude 계정 — 먼저 적어 둔 것을 처음 이을 때 올린다 · 로그인하지 않았으면 이 브라우저에', async (open) => {
  const seed = (x) => { localStorage.setItem('workcal.v1', JSON.stringify({ v: 1, items: [{ id: 'old', title: '전부터', date: '2026-12-11', allDay: true }], prefs: { example: false }, prefsAt: 5 })); };
  const p = await open({ init: seed }); await p.addInitScript(fake); await p.evaluate(() => 0); const q = await p.context().newPage(); q.errors = []; await q.addInitScript(fake); await q.route(/jsdelivr/, (r) => r.abort()); await q.goto(URL_); await q.waitForFunction(() => CalStore.where() === 'cloud' && CalStore.waiting() === 0); assert.deepEqual(await q.evaluate(() => Object.keys(__db.docs).sort()), ['old', 'prefs']);
  const r = await open({ init: fake, arg: { uid: null }, examples: true }); await r.clock.runFor(200); assert.equal(await r.evaluate(() => CalStore.where()), 'local'); assert.ok(await r.locator('.ev').count() > 10);
});

/* ── 휴대전화 ── */
test('휴대전화 — 탭 · 하루 · 적기 · 쓸어 넘기기', async (open) => {
  const p = await open({ w: 390, h: 844, touch: true, examples: true }); assert.equal(await p.textContent('#title'), '12월'); assert.ok(await p.locator('.cal.mini').count() === 1); assert.ok(await p.locator('.mark').count() > 10);
  await cell(p, '12월 15일').tap(); assert.match(await p.textContent('#day'), /대구 공장 방문/); assert.match(await p.textContent('#day'), /1\/2일째/);
  await p.tap('.tabbar button[data-tab=week]'); await p.clock.runFor(50); assert.equal(await p.locator('.tt-c').count(), 1); assert.ok(await p.locator('#day').isHidden()); await p.locator('.strip .tt-d').nth(4).tap(); assert.match(await p.textContent('#sub'), /17일 목요일/);
  const c = await p.locator('.tt-c').boundingBox(); await p.touchscreen.tap(c.x + 150, c.y + 5.2 * 52); await p.clock.runFor(50); assert.equal(await p.textContent('.blk.new'), '13:00 – 14:00'); await p.locator('.blk.new').tap(); assert.equal(await p.inputValue('.edit input[type=time] >> nth=0'), '13:00'); await p.tap('.sheet-close'); await p.clock.runFor(400);
  await p.tap('.tabbar button[data-tab=todo]'); assert.equal(await p.textContent('#title'), '할 일'); assert.ok(await p.locator('.nav').isHidden()); await p.tap('#fab'); assert.equal(await p.locator('.seg [aria-checked=true]').first().textContent(), '할 일'); await p.tap('.sheet-close'); await p.clock.runFor(400);
  await p.tap('.tabbar button[data-tab=month]'); const swipe = (dx) => p.evaluate((dx) => { const el = document.getElementById('pane'), t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(200)], changedTouches: [t(200)], bubbles: true })); el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(200 + dx)], bubbles: true })); }, dx);
  await swipe(-120); assert.equal(await p.textContent('#title'), '1월'); await swipe(120); assert.equal(await p.textContent('#title'), '12월'); await swipe(20); assert.equal(await p.textContent('#title'), '12월');
});

for (const [w, hgt, touch] of [[320, 640, 1], [360, 740, 1], [390, 844, 1], [600, 900, 1], [720, 960, 1], [979, 800, 0], [980, 700, 0], [1180, 800, 0], [1440, 900, 0], [1920, 1080, 0]]) {
  test(`너비 ${w}px — 옆으로 넘치지 않고, 누를 곳이 너무 작지 않다`, async (open) => {
    const p = await open({ w, h: hgt, touch: !!touch, examples: true });
    const check = async (what) => { const r = await p.evaluate(() => { const cw = document.documentElement.clientWidth, out = [...document.querySelectorAll('#app *, #layer *')].filter((e) => { if (e.closest('.pick-row') || !e.offsetParent) return false; const b = e.getBoundingClientRect(); return b.width && (b.right > cw + 1 || b.left < -1); }).map((e) => e.className || e.tagName); return { over: document.documentElement.scrollWidth - cw, out: out.slice(0, 3) }; }); assert.ok(r.over <= 0 && !r.out.length, `${w}px ${what}: ${JSON.stringify(r)}`); };
    for (const t of ['month', 'week', 'list', 'todo']) { const b = p.locator(`.tabbar button[data-tab=${t}]`); if (!(await b.isVisible())) continue; await b.click(); await p.clock.runFor(50); await check(t); if (t === 'week') { for (const n of ['하루', '5일', '7일']) { await p.click(`.wbar .seg button:has-text("${n}")`); await check('주간 ' + n); } } }
    await p.click(w >= 980 ? '#btn-new' : '#fab'); await p.keyboard.type('매주 월수금 10시 아주 긴 제목의 업무 협의와 진행 상황 공유 회의 @본사 12층 큰 회의실 가운데 자리'); await check('적는 창'); await p.click('#e-many'); await p.clock.runFor(400); await p.fill('#m-text', '1월 5일 화요일 오전 10시부터 오후 5시까지 아주 긴 제목의 업무 협의와 진행 상황 공유 회의 @본사 12층 큰 회의실 가운데 자리\n' + 'https://example.com/' + 'a'.repeat(120) + '\n1/6 점검'); await check('여러 건'); await p.click('#m-save'); await p.clock.runFor(400); const m = p.locator('.tabbar button[data-tab=month]'); if (await m.isVisible()) await m.click(); await p.clock.runFor(50); await check('긴 제목이 있는 하루'); await p.click('#day .row-main'); await p.clock.runFor(400); assert.equal(await p.locator('.quick button').count(), 3); await check('고치는 창'); await p.click('.sheet-close'); await p.clock.runFor(400); await p.click('#btn-set'); await check('설정'); await p.click('.sheet-close'); await p.clock.runFor(400);
    if (touch) { const small = await p.evaluate(() => [...document.querySelectorAll('.hbtn,.tabbar button,.fab,.tick,.row-main,.d,.tt-d,.seg button,.chip,.btn-add,.quick button,.got button')].filter((e) => e.offsetParent && Math.min(e.offsetWidth, e.offsetHeight) < 30).map((e) => e.className + ' ' + e.offsetWidth + 'x' + e.offsetHeight)); assert.deepEqual(small.slice(0, 4), [], w + 'px'); }
  });
}

const results = [];
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) results.push(await run(queue.shift())); }));
const failed = results.filter((x) => !x).length;
await browser.close(); server.close();
console.log(`\n${results.filter(Boolean).length}개 통과${failed ? ` · ${failed}개 실패` : ''}`);
process.exit(failed ? 1 : 0);
