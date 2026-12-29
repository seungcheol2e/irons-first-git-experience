// 브라우저로 앱을 실제로 써 본다 (Playwright + Chromium) —  node tests/e2e.mjs  ·  한 묶음만: node tests/e2e.mjs 작성  ·  느린 휴대전화처럼: SLOW=6 node tests/e2e.mjs
// 작성 → 미리보기 → 캡처(클립보드에서 PNG를 다시 꺼내 투명도까지 확인) → 저장 · 기록 → 링크 · 스킬이 만든 파일 열기
// 서로 기대지 않는 묶음은 브라우저를 따로 띄워 동시에 돌린다 (클립보드가 섞이지 않게)
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'skills', 'iron-log', 'scripts', 'make_log.py');
const SLOW = +process.env.SLOW || 1;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

function serve() {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: 'http://127.0.0.1:' + server.address().port + '/' })));
}

const results = [];
function stepper(lines) {
  return async (name, fn) => {
    const t = Date.now();
    try { await fn(); results.push({ name, ok: true }); lines.push('  ✓ ' + name + ' (' + (Date.now() - t) + 'ms)'); }
    catch (e) { results.push({ name, ok: false, error: e }); lines.push('  ✗ ' + name + '\n    ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n    ')); }
  };
}

const SAMPLE = [['벤치프레스', '60', '10', '5'], ['인클라인 덤벨프레스', '22', '12', '4'], ['딥스', '', '12', '3']];
async function fillSample(page) {
  await page.fill('#f-hours', '1'); await page.fill('#f-mins', '15'); await page.fill('#f-title', '가슴 · 삼두'); await page.fill('#f-place', '동네 헬스장');
  for (let i = 0; i < SAMPLE.length; i++) {
    if (i > 0) await page.click('#btn-add-ex');
    const card = page.locator('#ex-list .ex').nth(i);
    await card.locator('.ex-name').fill(SAMPLE[i][0]);
    await card.locator('[data-f=kg]').fill(SAMPLE[i][1]);
    await card.locator('[data-f=reps]').fill(SAMPLE[i][2]);
    await card.locator('[data-f=sets]').fill(SAMPLE[i][3]);
  }
}
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* 클립보드의 PNG를 꺼내 크기와 투명도 통계를 낸다 */
async function clipboardImage(page) {
  return page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const item = items.find((it) => it.types.includes('image/png'));
    if (!item) return { types: items.flatMap((it) => it.types) };
    const blob = await item.getType('image/png');
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none' });
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let max = 0, clear = 0, solid = 0;
    for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a > max) max = a; if (a === 0) clear++; else if (a === 255) solid++; }
    const n = d.length / 4, at = (x, y) => d[(Math.round(y) * cv.width + Math.round(x)) * 4 + 3];
    return { width: cv.width, height: cv.height, size: blob.size, maxAlpha: max, clear: clear / n, solid: solid / n, corner: at(2, 2), center: at(cv.width / 2, cv.height / 2) };
  });
}
const canvasSize = (page) => page.evaluate(() => { const c = document.getElementById('card-canvas'); return { width: c.width, height: c.height, css: c.getBoundingClientRect().width }; });
/* 단추를 누르고 그 뒤에 새로 뜬 알림을 읽는다 (앞의 알림이 남아 있으면 착각하므로 먼저 지운다) */
async function toastAfter(page, act) {
  await page.evaluate(() => { const t = document.getElementById('toast'); t.classList.remove('on'); t.textContent = ''; });
  await act();
  return page.locator('#toast.on').textContent({ timeout: 4000 });
}
const capture = async (page) => { assert.match(await toastAfter(page, () => page.click('#btn-capture')), /^복사했어요 · 스토리에서/); return clipboardImage(page); };
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ironlog.v1') || 'null'));

/* 묶음 하나 = 브라우저 하나 */
async function group(title, base, fn) {
  const lines = [], step = stepper(lines), errors = [];
  const browser = await chromium.launch();
  const open = async (opts = {}, url = base) => {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], ...opts, permissions: ['clipboard-read', 'clipboard-write'] });
    ctx.setDefaultTimeout(SLOW > 1 ? 15000 : 6000);
    const page = await ctx.newPage();
    if (SLOW > 1) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto(url);
    await page.waitForSelector('html.ready');
    return { ctx, page, url };
  };
  try { await fn({ step, open, base }); await step('실행 중 오류가 없었다', async () => { assert.deepEqual(errors, []); }); }
  catch (e) { results.push({ name: title, ok: false }); lines.push('  ✗ ' + title + ' 묶음이 멈췄다\n    ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n    ')); }
  await browser.close();
  console.log(title + '\n' + lines.join('\n'));
}

async function mainFlow({ step, open }) {
  // ── 1. 작성 → 미리보기 → 캡처 ──
  const a = await open();
  await step('빈 화면: 오늘 날짜 · 캡처 단추는 꺼져 있음', async () => {
    assert.equal(await a.page.inputValue('#f-date'), today());
    assert.match(await a.page.textContent('#hdr-sub'), /오늘$/);
    await a.page.click('.tabbar [data-tab=preview]');
    assert.equal(await a.page.isDisabled('#btn-capture'), true);
    assert.equal(await a.page.isVisible('#stage-empty'), true);
    await a.page.click('.tabbar [data-tab=write]');
  });
  await step('운동을 적으면 자동 저장되고 카드가 그려진다', async () => {
    await fillSample(a.page);
    assert.equal(await a.page.textContent('#ex-count'), '3');
    await a.page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem('ironlog.v1') || 'null'); const e = s && s.logs.length === 1 && s.logs[0].exercises[2]; return !!e && e.rows[0].sets === 3; });   // 마지막 숫자까지 저장될 때까지
    const s = await stored(a.page);
    assert.equal(s.logs[0].minutes, 75);
    assert.equal(s.logs[0].place, '동네 헬스장');
    assert.deepEqual(s.logs[0].exercises[2].rows.map((r) => [r.kg, r.reps, r.sets]), [[null, 12, 3]]);
    await a.page.click('.tabbar [data-tab=preview]');
    const c = await canvasSize(a.page);
    assert.ok(c.width >= 1000 && c.height > 600, JSON.stringify(c));
    assert.ok(c.css > 250 && c.css <= c.width / 3 + 1, '미리보기는 화면에 맞게 줄어 보인다: ' + JSON.stringify(c));
    assert.equal(await a.page.isDisabled('#btn-capture'), false);
  });
  await step('캔버스가 비워져도(사파리) 미리보기로 돌아오면 다시 그린다', async () => {
    const ink = () => a.page.evaluate(() => { const c = document.getElementById('card-canvas'); return c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3]; });
    const wipe = () => a.page.evaluate(() => { const c = document.getElementById('card-canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); });
    await wipe(); assert.equal(await ink(), 0);
    await a.page.click('.tabbar [data-tab=history]'); await a.page.click('.tabbar [data-tab=preview]');
    assert.equal(await ink(), 255);
    await wipe(); await a.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // 다른 앱에 다녀온 뒤
    await a.page.waitForFunction(() => { const c = document.getElementById('card-canvas'); return c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 255; });
  });
  await step('캡처 → 클립보드에 투명 배경 PNG (불투명도 100%)', async () => {
    const img = await capture(a.page), c = await canvasSize(a.page);
    assert.equal(img.width, c.width); assert.equal(img.height, c.height);
    assert.equal(img.corner, 0, '카드 바깥은 투명');
    assert.equal(img.maxAlpha, 255);
    assert.ok(img.center >= 250, '카드 면은 불투명: ' + img.center);
    assert.ok(img.solid > 0.3, JSON.stringify(img));
  });
  await step('불투명도 막대 40% (카드 면만) → 면은 비치고 글자는 또렷', async () => {
    await a.page.fill('#f-opacity', '40');
    assert.equal(await a.page.textContent('#opacity-out'), '40%');
    const img = await capture(a.page);          // 막대를 움직이자마자 눌러도 새 그림이 복사돼야 한다
    assert.equal(img.maxAlpha, 255, '글자는 그대로');
    assert.ok(img.center > 70 && img.center < 140, '면의 알파가 40% 근처: ' + img.center);
    assert.ok(img.solid < 0.2, JSON.stringify(img));
    assert.equal(img.corner, 0);
  });
  await step('글자까지 투명하게 → 전체가 40%를 넘지 않는다', async () => {
    await a.page.click('#seg-mode [data-v=all]');
    const img = await capture(a.page);
    assert.ok(img.maxAlpha <= 106 && img.maxAlpha >= 96, '최대 알파 ≈ 102: ' + img.maxAlpha);
  });
  await step('불투명도 0% (카드 면만) → 글자만 남는다', async () => {
    await a.page.click('#seg-mode [data-v=bg]');
    await a.page.fill('#f-opacity', '0');
    const img = await capture(a.page);
    assert.equal(img.maxAlpha, 255);
    assert.ok(img.clear > 0.75, '대부분 투명: ' + JSON.stringify(img));
  });
  await step('어두운 카드 · 초록 포인트 → 그림이 바뀌고 설정이 저장된다', async () => {
    await a.page.fill('#f-opacity', '100');
    const before = await a.page.evaluate(() => document.getElementById('card-canvas').toDataURL().length);
    await a.page.click('#seg-tone [data-v=dark]');
    await a.page.click('.swatch[data-accent=green]');
    await a.page.waitForTimeout(400);
    const after = await a.page.evaluate(() => document.getElementById('card-canvas').toDataURL().length);
    assert.notEqual(before, after);
    assert.equal(await a.page.getAttribute('html', 'data-accent'), 'green');
    assert.deepEqual((await stored(a.page)).settings, { accent: 'green', tone: 'dark', opacityMode: 'bg', backdrop: 'check', opacity: 100 });
  });
  await step('글로 복사 → 정해진 모양의 글', async () => {
    assert.match(await toastAfter(a.page, () => a.page.click('#btn-text')), /글로 복사했어요/);
    const text = await a.page.evaluate(() => navigator.clipboard.readText());
    const d = new Date(), dow = '일월화수목금토'[d.getDay()];
    assert.equal(text, 'WORKOUT LOG\n' + today().replace(/-/g, '.') + ' (' + dow + ') · 1시간 15분\n가슴 · 삼두\n위치: 동네 헬스장\n\n1. 벤치프레스 — 60kg × 10회 × 5세트\n2. 인클라인 덤벨프레스 — 22kg × 12회 × 4세트\n3. 딥스 — 12회 × 3세트\n\n3종목 · 12세트 · 볼륨 4,056kg');
  });
  await step('이미지로 보기 → 길게 눌러 복사할 수 있는 그림', async () => {
    await a.page.click('#btn-image');
    const img = a.page.locator('.sheet .shot img');
    await img.waitFor();
    await a.page.waitForFunction(() => { const i = document.querySelector('.sheet .shot img'); return i && i.complete && i.naturalWidth > 0; });
    const c = await canvasSize(a.page);
    assert.equal(await img.evaluate((i) => i.naturalWidth), c.width);
    await a.page.keyboard.press('Escape');
    await a.page.waitForSelector('.sheet', { state: 'detached' });
  });
  await step('새로 고쳐도 그대로 · 기록 탭에 보인다', async () => {
    await a.page.reload(); await a.page.waitForSelector('html.ready');
    assert.equal(await a.page.inputValue('#f-title'), '가슴 · 삼두');
    assert.equal(await a.page.locator('#ex-list .ex').count(), 3);
    assert.equal(await a.page.getAttribute('html', 'data-accent'), 'green');
    await a.page.click('.tabbar [data-tab=history]');
    assert.equal(await a.page.locator('#hist-list .item').count(), 1);
    assert.match(await a.page.textContent('#hist-list .item'), /가슴 · 삼두.*3종목 · 12세트 · 1시간 15분 · 동네 헬스장/s);
  });
  await step('지난 구성으로 오늘 다시 · 지난번 기록 채우기', async () => {
    // 어제 날짜로 바꿔 두고 → 새 일지에서 같은 운동명을 적으면 '지난번' 단추가 보인다
    await a.page.click('#hist-list .item-main');
    const y = await a.page.evaluate(() => window.IronModel.addDays(window.IronModel.today(), -1));
    await a.page.fill('#f-date', y);
    await a.page.waitForFunction((d) => JSON.parse(localStorage.getItem('ironlog.v1')).logs[0].date === d, y);
    await a.page.click('#btn-new');
    assert.equal(await a.page.inputValue('#f-date'), today());
    assert.equal(await a.page.inputValue('#f-place'), '', '위치는 저절로 채우지 않는다');
    await a.page.click('#f-place');
    assert.deepEqual(await a.page.locator('.sug button').allTextContents(), ['동네 헬스장'], '써 본 위치가 칩으로 뜬다');
    await a.page.locator('.sug button').first().click();
    assert.equal(await a.page.inputValue('#f-place'), '동네 헬스장');
    assert.equal(await a.page.locator('.sug').count(), 0);
    await a.page.locator('#ex-list .ex-name').first().fill('벤치프레스');
    const last = a.page.locator('#ex-list .last');
    assert.match(await last.textContent(), /지난번 .*60kg × 10회 × 5세트/);
    await last.click();
    assert.equal(await a.page.locator('#ex-list [data-f=kg]').first().inputValue(), '60');
    await a.page.waitForFunction(() => JSON.parse(localStorage.getItem('ironlog.v1')).logs.length === 2);
    await a.page.click('.tabbar [data-tab=history]');
    assert.equal(await a.page.locator('#hist-list .item').count(), 2);
  });
  await step('기록 삭제는 확인을 거친다', async () => {
    await a.page.locator('#hist-list [data-menu]').first().click();
    await a.page.locator('.menu button.danger').click();
    assert.match(await toastAfter(a.page, () => a.page.locator('.sheet .sheet-foot button.danger').click()), /기록을 지웠어요/);
    assert.equal(await a.page.locator('#hist-list .item').count(), 1);
    assert.equal((await stored(a.page)).logs.length, 1);
  });
  await step('빠른 입력 — 글을 붙여넣으면 읽어서 넣는다', async () => {
    await a.page.click('.tabbar [data-tab=write]');
    await a.page.click('#btn-quick');
    await a.page.fill('.sheet textarea', '어제 · 50분\n등\n위치: 회사 헬스장\n풀업 10 5\n바벨 로우 60kg 10회 4세트\n스쿼트 100kg 5회 2세트 / 120kg 3회 3세트');
    await a.page.waitForFunction(() => /3종목을 찾았어요/.test(document.querySelector('.sheet .found')?.textContent || ''));
    assert.deepEqual(await a.page.locator('.sheet .found li').allTextContents(), ['풀업10회 × 5세트', '바벨 로우60kg × 10회 × 4세트', '스쿼트100kg × 5회 × 2세트 / 120kg × 3회 × 3세트']);   // 어떻게 읽었는지 먼저 보여 준다
    await a.page.locator('.sheet .sheet-foot button.pri').click();
    await a.page.waitForSelector('.sheet', { state: 'detached' });
    assert.equal(await a.page.inputValue('#f-title'), '등');
    assert.equal(await a.page.inputValue('#f-place'), '회사 헬스장');
    assert.equal(await a.page.locator('#ex-list .ex').count(), 3);
    assert.equal(await a.page.locator('#ex-list .ex').nth(2).locator('.row').count(), 2);
    assert.deepEqual(await a.page.locator('#ex-list .ex').first().locator('input[data-f]').evaluateAll((els) => els.map((e) => e.value)), ['풀업', '', '10', '5']);
  });
  await step('빠른 입력 — Claude의 답을 통째로 붙여넣어도 그 일지 그대로 열린다', async () => {
    const reply = await a.page.evaluate(() => {
      const l = IronModel.normalizeLog({ date: '2026-12-20', minutes: 80, title: '하체', place: '동네 헬스장', exercises: [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 5 }] }, { name: '런지', rows: [{ reps: 12, sets: 3 }] }] });
      return '```text\n' + IronModel.toText(l) + '\n```\n\n[IRON LOG에서 열기](https://example.github.io/x/#log=' + IronModel.encodePayload({ log: IronModel.exportLog(l) }) + ') → **캡처해서 복사** → 인스타그램 스토리에 붙여넣기';
    });
    await a.page.click('#btn-quick');
    await a.page.fill('.sheet textarea', reply);
    await a.page.waitForFunction(() => /2종목을 찾았어요/.test(document.querySelector('.sheet .found')?.textContent || ''));
    await a.page.click('#imp-new');
    await a.page.waitForSelector('.sheet', { state: 'detached' });
    assert.deepEqual([await a.page.inputValue('#f-date'), await a.page.inputValue('#f-title'), await a.page.inputValue('#f-place'), await a.page.locator('#ex-list .ex').count()], ['2026-12-20', '하체', '동네 헬스장', 2]);
  });
  await a.ctx.close();

}

async function suggestions({ step, open }) {
  // ── 1-1. 골라 쓰기 ──
  const g = await open();
  await step('운동명 골라 쓰기 — 걸러지고, 첫소리로도 찾고, 누르면 무게 칸으로', async () => {
    const name = g.page.locator('#ex-list .ex-name').first(), chips = g.page.locator('.sug button');
    await name.click();
    assert.ok(await chips.count() >= 8, '빈 칸에서는 자주 하는 운동을 보여 준다');
    await name.fill('벤치');
    const list = await chips.allTextContents();
    assert.equal(list[0], '벤치프레스');
    assert.ok(list.includes('인클라인 벤치프레스') && !list.includes('스쿼트'), list.join());
    await name.fill('ㄷㄷ');
    assert.ok((await chips.allTextContents()).includes('데드리프트'), (await chips.allTextContents()).join());
    await name.fill('벤ㅊ');
    assert.ok((await chips.allTextContents()).includes('벤치프레스'));
    await chips.filter({ hasText: /^벤치프레스$/ }).click();
    assert.equal(await name.inputValue(), '벤치프레스');
    assert.equal(await g.page.evaluate(() => document.activeElement.getAttribute('data-f')), 'kg');
    assert.equal(await g.page.locator('.sug').count(), 0);
    assert.equal(await g.page.evaluate(() => IronApp.getLog().exercises[0].name), '벤치프레스');
  });
  await step('숫자를 치자마자 기록 탭으로 가도 방금 적은 것이 보인다', async () => {
    await g.page.evaluate(() => { const i = document.querySelector('[data-f=reps]'); i.value = '10'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.tabbar [data-tab=history]').click(); });
    assert.match(await g.page.locator('#hist-list .item').textContent(), /벤치프레스.*1종목 · 1세트/s);
    await g.page.click('.tabbar [data-tab=write]');
  });
  await step('위치만 비우면 카드 · 글 · 저장에서 빠진다', async () => {
    await g.page.fill('#f-place', '집'); await g.page.fill('#f-place', '');
    await g.page.evaluate(() => IronApp.flush());
    assert.equal((await stored(g.page)).logs[0].place, '');
    assert.ok(!(await g.page.evaluate(() => IronModel.toText(IronApp.getLog()))).includes('위치'));
  });
  await g.ctx.close();

}

async function blockedClipboard({ step, open }) {
  // ── 2. 복사가 막힌 곳에서는 그림을 보여 준다 ──
  const b = await open();
  await step('클립보드가 막혀 있으면 이미지 창으로 넘어간다', async () => {
    await fillSample(b.page);
    await b.page.click('.tabbar [data-tab=preview]');
    await b.page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
    await b.page.click('#btn-capture');
    await b.page.waitForSelector('.sheet .shot img');
    assert.match(await b.page.textContent('.sheet-body'), /길게 눌러/);
    await b.page.waitForFunction(() => document.querySelector('.sheet .shot img').naturalWidth > 0);
  });
  await step('공유 · 저장 — 공유가 없으면 파일로 저장한다', async () => {
    const [file] = await Promise.all([b.page.waitForEvent('download'), b.page.locator('.sheet-foot button', { hasText: '공유 · 저장' }).click()]);
    assert.equal(file.suggestedFilename(), 'iron-log-' + today() + '.png');
    assert.match(await b.page.locator('#toast.on').textContent(), /저장을 시작했어요/);
  });
  await step('Claude 아티팩트 안에서는 뷰어의 저장 창을 쓴다 (거절하면 조용히)', async () => {
    const c = await open();
    await c.page.addInitScript(() => { window.saves = []; window.claude = { use: (n) => Promise.resolve(n !== 'downloads' ? null : { save: (r) => { window.saves.push([r.filename, r.data.type, r.data.size > 1000]); return window.refuse ? Promise.reject({ code: 'declined' }) : Promise.resolve({ status: 'saved' }); } }) }; });
    await c.page.reload(); await c.page.waitForSelector('html.ready');
    await c.page.fill('#f-title', '하체'); await c.page.click('.tabbar [data-tab=preview]'); await c.page.click('#btn-image'); await c.page.waitForFunction(() => document.querySelector('.sheet .shot img').naturalWidth > 0);
    const save = c.page.locator('.sheet-foot button', { hasText: '공유 · 저장' });
    assert.equal(await toastAfter(c.page, () => save.click()), '저장했어요');
    assert.deepEqual(await c.page.evaluate(() => window.saves), [['iron-log-' + today() + '.png', 'image/png', true]]);
    await c.page.evaluate(() => { window.refuse = true; const t = document.getElementById('toast'); t.classList.remove('on'); }); await save.click(); await c.page.waitForTimeout(200);
    assert.equal(await c.page.locator('#toast.on').count(), 0);
    await c.ctx.close();
  });
  await step('막힌 곳에서 캡처를 거듭 눌러도 창은 하나만 뜬다', async () => {
    await b.page.keyboard.press('Escape'); await b.page.waitForFunction(() => !document.querySelector('.sheet'));
    await b.page.evaluate(() => { navigator.clipboard.write = () => new Promise((_, no) => setTimeout(() => no(new DOMException('no', 'NotAllowedError')), 200)); const c = document.getElementById('btn-capture'); c.click(); c.click(); });
    await b.page.waitForSelector('.sheet .shot img'); await b.page.waitForTimeout(300);
    assert.equal(await b.page.locator('.sheet').count(), 1);
  });
  await b.ctx.close();

}

/* 잘못 눌러도 · 서둘러도 적은 것을 잃지 않는다 */
async function safeHands({ step, open }) {
  const quick = async (page, text) => { await page.click('#btn-quick'); if (text !== undefined) await page.fill('.sheet textarea', text); await page.waitForTimeout(200); };
  const closed = (page) => page.waitForFunction(() => !document.querySelector('.sheet'));
  const daysAgo = (page, n) => page.evaluate((k) => IronModel.addDays(IronModel.today(), -k), n);
  await step('빠른 입력 — 골라 둔 날짜를 지킨다 (글에 날짜가 있으면 그 날짜)', async () => {
    const { page, ctx } = await open(), picked = await daysAgo(page, 3);
    await page.fill('#f-date', picked);
    await quick(page, '스쿼트 100kg 5회 5세트'); await page.click('#imp-add'); await closed(page);
    assert.equal(await page.inputValue('#f-date'), picked);
    assert.deepEqual((await stored(page)).logs.map((l) => l.date), [picked]);
    await page.click('#btn-new'); await page.fill('#f-date', picked);
    await quick(page, '어제\n런지 12회 3세트'); await page.click('#imp-add'); await closed(page);
    assert.equal(await page.inputValue('#f-date'), await daysAgo(page, 1));
    await ctx.close();
  });
  await step('빠른 입력 — 바깥을 누르거나 Esc를 눌러 닫혀도 쓰던 글이 남아 있다 · 넣고 나면 비워진다', async () => {
    const { page, ctx } = await open(), text = '벤치프레스 60kg 10회 5세트\n딥스 12회 3세트';
    await quick(page, text); await page.touchscreen.tap(195, 12); await closed(page);
    await quick(page); assert.equal(await page.inputValue('.sheet textarea'), text);
    await page.keyboard.press('Escape'); await closed(page);
    await quick(page); assert.equal(await page.inputValue('.sheet textarea'), text);
    // 한글을 조합하는 중의 Esc는 창을 닫지 않는다
    await page.evaluate(() => document.querySelector('.sheet textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true })));
    await page.waitForTimeout(350); assert.equal(await page.locator('.sheet.on').count(), 1);
    await page.click('#imp-add'); await closed(page);
    await quick(page); assert.equal(await page.inputValue('.sheet textarea'), '');
    assert.equal(await page.locator('.sheet .link', { hasText: '모두 지우기' }).isVisible(), false);
    await page.fill('.sheet textarea', '필요 없는 글'); await page.locator('.sheet .link', { hasText: '모두 지우기' }).click();
    assert.equal(await page.inputValue('.sheet textarea'), '');
    await ctx.close();
  });
  await step('빠른 입력 — 다른 날의 일지를 붙여넣으면 새 일지로 넣는 것이 으뜸 단추다', async () => {
    const { page, ctx } = await open(), day = await daysAgo(page, 10);
    await page.fill('#f-title', '하체'); await page.locator('.ex-name').first().fill('스쿼트');
    await quick(page, 'WORKOUT LOG\n' + day.replace(/-/g, '.') + '\n등\n\n1. 풀업 — 10회 × 5세트\n\n1종목 · 5세트');
    const main = page.locator('.sheet-foot button.pri');
    assert.equal(await main.textContent(), '새 일지로'); assert.match(await page.textContent('.found'), /날짜가 달라요/);
    const [a, b] = [await main.boundingBox(), await page.locator('#imp-add').boundingBox()]; assert.ok(a.x > b.x, '으뜸 단추는 오른쪽');
    await main.click(); await closed(page);
    assert.deepEqual((await stored(page)).logs.map((l) => [l.date === day, l.title]).sort(), [[false, '하체'], [true, '등']]);
    // 날짜를 안 적은 글이면 지금 일지에 더하는 것이 으뜸
    await quick(page, '친업 8회 3세트'); assert.equal(await main.textContent(), '지금 일지에 추가'); await main.click(); await closed(page);
    assert.equal(await page.locator('#ex-list .ex').count(), 2);
    await ctx.close();
  });
  await step('날짜를 자판으로 쳐도 그대로 적힌다 (치는 도중에 잠깐 없는 날짜가 되어도)', async () => {
    const { page, ctx } = await open({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, userAgent: undefined });
    await page.fill('#f-title', '늦게 적는 기록');
    for (const [from, keys, want] of [['2026-12-31', '11302026', '2026-11-30'], ['2026-12-29', '02102026', '2026-02-10'], ['2026-12-31', '1130', '2026-11-30']]) {   // 이 브라우저의 칸 차례는 월 · 일 · 연도
      await page.fill('#f-date', from); await page.evaluate(() => document.activeElement.blur()); await page.focus('#f-date');
      for (const k of keys) await page.keyboard.press(k);
      assert.equal(await page.inputValue('#f-date'), want, from + ' → ' + keys);
      await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(350);
      assert.equal((await stored(page)).logs[0].date, want);
    }
    await page.focus('#f-date'); await page.keyboard.press('Backspace');   // 지운 채로 떠나면 되돌린다
    await page.evaluate(() => document.activeElement.blur()); assert.equal(await page.inputValue('#f-date'), '2026-11-30');
    await ctx.close();
  });
  await step('메뉴를 닫으려고 바깥을 누른 것이 그 밑의 단추를 누르지 않는다', async () => {
    const { page, ctx } = await open();
    await page.locator('.ex-name').first().fill('스쿼트'); await page.locator('[data-f=kg]').first().fill('100'); await page.locator('[data-act=row-add]').first().click();
    const at = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const menu = page.locator('[data-act=ex-menu]').first();
    await menu.tap(); assert.equal(await page.locator('.menu.on').count(), 1);
    await page.touchscreen.tap(...await at(page.locator('[data-f=kg]').first())); await page.waitForTimeout(250);
    assert.equal(await page.locator('.menu').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-f')), null, '밑의 칸에 들어가지 않는다');
    await menu.tap(); await page.waitForTimeout(100); await page.touchscreen.tap(...await at(menu)); await page.waitForTimeout(250);
    assert.equal(await page.locator('.menu').count(), 0, '같은 단추를 다시 누르면 닫힌다');
    await page.locator('[data-act=row-del]').first().click();
    assert.equal(await page.locator('#ex-list .row').count(), 1, '닫힌 뒤에는 바로 눌린다');
    await ctx.close();
  });
  await step('뒤로 가기로 돌아와도 날짜 칸과 저장되는 날짜가 같다', async () => {
    const { page, ctx } = await open(), past = await daysAgo(page, 9);
    await page.fill('#f-title', '지난 기록'); await page.fill('#f-date', past); await page.waitForTimeout(350);
    await page.goto('about:blank'); await page.goBack(); await page.waitForSelector('html.ready'); await page.waitForTimeout(200);
    assert.equal(await page.inputValue('#f-date'), await page.evaluate(() => IronApp.getLog().date));
    assert.equal(await page.inputValue('#f-date'), today());
    await ctx.close();
  });
  await step('저장할 수 없는 곳이면 어느 탭에서나 알린다', async () => {
    const { page, ctx } = await open();
    await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('q', 'QuotaExceededError'); }; });
    await page.goto('about:blank'); await page.goBack(); await page.waitForSelector('html.ready');
    for (const t of ['write', 'preview', 'history']) { await page.click('.tabbar [data-tab=' + t + ']'); assert.equal(await page.isVisible('#persist-note'), true, t); }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await ctx.close();
  });
  await step('화면 자판이 올라와도 넣기 단추가 자판 위에 보인다 (아이폰처럼 배치가 줄지 않는 곳)', async () => {
    const { page, ctx } = await open();   // 진짜 자판은 띄울 수 없으므로, 보이는 높이가 줄었다고 알려 준다
    await quick(page, '벤치프레스 60kg 10회 5세트\n딥스 12회 3세트');
    const seen = await page.evaluate(() => { const vv = visualViewport, hgt = innerHeight - 330; Object.defineProperty(vv, 'height', { configurable: true, get: () => hgt }); vv.dispatchEvent(new Event('resize')); return hgt; });
    await page.waitForTimeout(350);
    const foot = await page.locator('#imp-add').boundingBox(), head = await page.locator('.sheet-head').boundingBox();
    assert.ok(foot.y + foot.height <= seen, JSON.stringify([foot, seen])); assert.ok(head.y >= 0, JSON.stringify(head));
    await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(100); assert.equal(await page.evaluate(() => document.getElementById('layer').style.getPropertyValue('--kb')), '');
    await ctx.close();
  });
  await step('숫자만 적고 이름을 빠뜨리면 알려 준다', async () => {
    const { page, ctx } = await open();
    await page.locator('[data-f=kg]').first().fill('60'); assert.equal(await page.textContent('.ex-foot .need'), '운동명을 적어 주세요');
    await page.locator('.ex-name').first().fill('벤치프레스'); assert.equal(await page.locator('.ex-foot .need').count(), 0);
    await ctx.close();
  });
}

async function skillOutput({ step, open, base }) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ironlog-e2e-'));
  try {
  // ── 3. 스킬이 만든 링크 · 파일 ──
  const input = path.join(tmp, 'in.json');
  const log = { date: '2026-12-28', minutes: 50, title: '등 <b>&</b>', place: '체육관 "3층"', exercises: [{ name: '풀업', rows: [{ reps: 10, sets: 5 }] }, { name: '바벨 로우 </script>', rows: [{ kg: 62.5, reps: 8, sets: 4 }] }] };
  writeFileSync(input, JSON.stringify(log));
  const run = spawnSync('python3', [SCRIPT, '--in', input, '--out-dir', tmp, '--accent', 'green', '--opacity', '60', '--base-url', base, '--format', 'json'], { encoding: 'utf8' });
  const made = run.status === 0 ? JSON.parse(run.stdout) : null;
  await step('스킬 스크립트가 글 · 링크 · 앱 파일을 만든다', async () => {
    assert.equal(run.status, 0, run.stderr);
    assert.ok(made.url.startsWith(base + '#log='));
    assert.ok(existsSync(made.html_path));
  });
  if (made) {
    const c = await open({}, made.url);
    await step('링크를 열면 미리보기에 카드가 채워져 있다 (주소의 #log는 지워짐 · 기록에 저장)', async () => {
      assert.equal(await c.page.getAttribute('#app', 'data-tab'), 'preview');
      assert.equal(c.page.url(), base);
      assert.equal(await c.page.getAttribute('html', 'data-accent'), 'green');
      assert.equal(await c.page.inputValue('#f-opacity'), '60');
      assert.equal(await c.page.isDisabled('#btn-capture'), false);
      const s = await stored(c.page);
      assert.equal(s.logs.length, 1);
      assert.equal(s.logs[0].title, '등 <b>&</b>');
      assert.equal(s.logs[0].place, '체육관 "3층"');
      assert.equal(s.logs[0].exercises[1].name, '바벨 로우 </script>');
      await toastAfter(c.page, () => c.page.click('#btn-text'));
      assert.equal(await c.page.evaluate(() => navigator.clipboard.readText()), made.text);
    });
    await step('같은 링크를 다시 열어도 기록이 늘지 않는다', async () => {
      await c.page.goto(base); await c.page.waitForSelector('html.ready');
      await c.page.goto(made.url); await c.page.waitForFunction(() => !location.hash);
      await c.page.waitForTimeout(300);
      assert.equal((await stored(c.page)).logs.length, 1);
      assert.equal(await c.page.getAttribute('#app', 'data-tab'), 'preview');
    });
    await step('링크로 받은 일지를 고친 뒤 같은 링크를 다시 눌러도 고친 것이 열린다', async () => {
      await c.page.click('.tabbar [data-tab=write]'); await c.page.locator('#ex-list [data-f=kg]').nth(1).fill('65'); await c.page.waitForTimeout(400);
      assert.match(await toastAfter(c.page, () => c.page.goto(made.url)), /고친 내용 그대로/);
      assert.equal(await c.page.locator('#ex-list [data-f=kg]').nth(1).inputValue(), '65');
      assert.equal((await stored(c.page)).logs.length, 1);
    });
    await step('일지 여러 개를 담은 링크는 받지 않는다 (누르기만 해도 기록이 쏟아지지 않게)', async () => {
      const many = Buffer.from(JSON.stringify({ logs: [{ date: '2026-01-01', title: 'x', exercises: [] }, { date: '2026-01-02', title: 'y', exercises: [] }] })).toString('base64url');
      assert.match(await toastAfter(c.page, () => c.page.goto(base + '#log=' + many)), /링크를 읽지 못했어요/);
      assert.equal((await stored(c.page)).logs.length, 1);
    });
    await step('깨진 링크는 알려 주고 빈 일지로 연다', async () => {
      // 이미 열려 있는 앱에서
      assert.match(await toastAfter(c.page, () => c.page.goto(base + '#log=AAAA')), /링크를 읽지 못했어요/);
      // 새로 열 때
      const p2 = await c.ctx.newPage();
      await p2.goto(base + '#log=AAAA'); await p2.waitForSelector('html.ready');
      assert.match(await p2.locator('#toast.on').textContent({ timeout: 4000 }), /링크를 읽지 못했어요/);
      assert.equal(p2.url(), base);
      await p2.close();
      assert.equal((await stored(c.page)).logs.length, 1);
    });
    await c.ctx.close();

    const d = await open({}, pathToFileURL(made.html_path).href);
    await step('스킬이 만든 앱 파일(파일 하나)을 열면 카드가 채워져 있다', async () => {
      assert.equal(await d.page.getAttribute('#app', 'data-tab'), 'preview');
      assert.equal(await d.page.getAttribute('html', 'data-accent'), 'green');
      assert.equal(await d.page.inputValue('#f-title'), '등 <b>&</b>');
      assert.equal(await d.page.locator('#ex-list .ex').count(), 2);
      const c2 = await canvasSize(d.page);
      assert.ok(c2.width >= 1000 && c2.height > 400);
      assert.equal(await d.page.locator('script[src], link[rel=stylesheet]').count(), 0);
    });
    await step('그 파일에서 고친 것은 다시 열어도 남는다 (원본이 되살아나거나 둘이 되지 않는다)', async () => {
      const url = pathToFileURL(made.html_path).href, again = async (page) => { await page.waitForSelector('html.ready'); await page.waitForTimeout(150); };
      await d.page.evaluate(() => { const o = document.getElementById('f-opacity'); o.value = 85; o.dispatchEvent(new Event('input', { bubbles: true })); });
      await d.page.click('.hgrp [data-accent=blue]');
      await d.page.click('.tabbar [data-tab=write]'); await d.page.locator('#ex-list [data-f=kg]').nth(1).fill('65'); await d.page.waitForTimeout(400);
      const same = async (page, how) => {
        assert.equal(await page.locator('#ex-list [data-f=kg]').nth(1).inputValue(), '65', how);
        assert.equal(await page.inputValue('#f-opacity'), '85', how); assert.equal(await page.getAttribute('html', 'data-accent'), 'blue', how);
        assert.equal((await stored(page)).logs.length, 1, how);
      };
      await d.page.reload(); await again(d.page); await same(d.page, '새로 고침');
      const p2 = await d.ctx.newPage(); await p2.goto(url); await again(p2); await same(p2, '새 탭에서 다시 열기'); await p2.close();
      // 그 파일로 새 일지를 쓰다가 새로 고치면 쓰던 것이, 지운 뒤 새로 고치면 빈 일지가 나온다
      await d.page.click('#btn-new'); await d.page.fill('#f-title', '새로 쓰는 것'); await d.page.waitForTimeout(400);
      await d.page.reload(); await again(d.page); assert.equal(await d.page.inputValue('#f-title'), '새로 쓰는 것');
      await d.page.evaluate(() => { IronStore.listLogs().slice().forEach((l) => IronStore.removeLog(l.id)); });
      await d.page.goto('about:blank'); await d.page.goBack(); await again(d.page);
      assert.equal(await d.page.inputValue('#f-title'), ''); assert.equal((await stored(d.page)).logs.length, 0);
    });
    await d.ctx.close();
  }

  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/* 설정을 바꾸자마자 · 브라우저가 바쁠 때 */
async function quickHands({ step, open }) {
  const q = await open();
  const now = () => q.page.evaluate(() => ({ shown: document.getElementById('opacity-out').textContent, slider: document.getElementById('f-opacity').value, app: IronApp.getSettings().opacity, mode: IronApp.getSettings().opacityMode, tone: IronApp.getSettings().tone, accent: IronApp.getSettings().accent }));
  await step('막대를 옮긴 직후 다른 설정을 눌러도 막대가 되돌아가지 않는다', async () => {
    await fillSample(q.page);
    await q.page.click('.tabbar [data-tab=preview]');
    // 한 번에 이어서 (250ms 안에) 바꾼다
    await q.page.evaluate(() => {
      const op = document.getElementById('f-opacity'), set = (v) => { op.value = v; op.dispatchEvent(new Event('input', { bubbles: true })); };
      set(70); set(40); document.querySelector('#seg-mode [data-v=all]').click(); document.querySelector('.swatch[data-accent=green]').click();
    });
    const want = { shown: '40%', slider: '40', app: 40, mode: 'all', tone: 'light', accent: 'green' };
    assert.deepEqual(await now(), want);
    const img = await capture(q.page);
    assert.ok(img.maxAlpha <= 106 && img.maxAlpha >= 96, '보이는 대로 복사된다: ' + img.maxAlpha);
    await q.page.waitForTimeout(400);
    assert.deepEqual(await now(), want, '잠시 뒤에도 그대로');
    assert.equal((await stored(q.page)).settings.opacity, 40);
  });
  await step('막대를 옮기고 곧바로 새로 고쳐도 남는다', async () => {
    await q.page.evaluate(() => { const op = document.getElementById('f-opacity'); op.value = 25; op.dispatchEvent(new Event('input', { bubbles: true })); location.reload(); });
    await q.page.waitForFunction(() => document.documentElement.classList.contains('ready') && IronApp.getSettings().opacity === 25);
  });
  await step('브라우저가 PNG 만들기를 미뤄도(toBlob이 답하지 않아도) 캡처는 바로 된다', async () => {
    await q.page.click('.tabbar [data-tab=preview]');
    await q.page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = function () {}; });
    await q.page.click('#seg-mode [data-v=bg]'); await q.page.fill('#f-opacity', '100');
    const img = await capture(q.page), c = await canvasSize(q.page);
    assert.equal(img.width, c.width); assert.equal(img.corner, 0); assert.ok(img.center >= 250);
  });
  await step('숫자 칸을 떠나면 실제로 적힌 값이 보인다', async () => {
    await q.page.click('.tabbar [data-tab=write]');
    const card = q.page.locator('#ex-list .ex').first(), kg = card.locator('[data-f=kg]'), reps = card.locator('[data-f=reps]');
    await kg.fill('062.555'); await reps.fill('0012'); await card.locator('[data-f=sets]').focus();
    assert.equal(await kg.inputValue(), '62.55'); assert.equal(await reps.inputValue(), '12');
    await kg.fill('9999'); await reps.focus();
    assert.equal(await kg.inputValue(), '2000');
    await kg.fill('0'); await reps.focus();
    assert.equal(await kg.inputValue(), '', '0은 안 적은 것과 같다');
  });
  await q.ctx.close();
}

/* 탭이 둘 — 클로드가 준 링크는 새 탭으로 열리므로 흔한 일이다 */
async function twoTabs({ step, open, base }) {
  const a = await open();
  const b = await a.ctx.newPage();
  // b는 storage 알림을 못 받는 탭 (아이폰이 뒤에 있는 탭을 얼려 둔 것처럼)
  await b.addInitScript(() => { const add = window.addEventListener.bind(window); window.addEventListener = (t, ...r) => (t === 'storage' ? undefined : add(t, ...r)); });
  await step('뒤에 있던 탭이 나중에 저장해도 다른 탭의 기록이 남는다', async () => {
    await a.page.fill('#f-title', '첫 일지'); await a.page.evaluate(() => IronApp.flush());
    await b.goto(base); await b.waitForSelector('html.ready');
    assert.equal(await b.inputValue('#f-title'), '첫 일지');
    await a.page.click('#btn-new'); await a.page.fill('#f-title', '둘째 일지'); await a.page.fill('#f-place', '집'); await a.page.evaluate(() => IronApp.flush());
    await b.fill('#f-place', '동네 헬스장'); await b.evaluate(() => IronApp.flush());
    const s = await stored(b);
    assert.deepEqual(s.logs.map((l) => l.title + '@' + l.place).sort(), ['둘째 일지@집', '첫 일지@동네 헬스장']);
  });
  await step('열어만 둔 탭이 닫혀도 다른 탭에서 더 고친 일지를 되돌리지 않는다', async () => {
    const id = await b.evaluate(() => IronApp.getLog().id);
    // a에서 b가 열어 둔 바로 그 일지를 더 고친다
    await a.page.click('.tabbar [data-tab=history]');
    await a.page.locator('#hist-list [data-open="' + id + '"]').click();
    await a.page.locator('#ex-list .ex-name').first().fill('스쿼트'); await a.page.evaluate(() => IronApp.flush());
    await b.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    assert.equal((await stored(b)).logs.find((l) => l.id === id).exercises[0].name, '스쿼트');
    // b로 돌아오면 고친 것이 보인다
    await b.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.equal(await b.locator('#ex-list .ex-name').first().inputValue(), '스쿼트');
  });
  await a.ctx.close();
}

/* 좁은 화면 — 넘치지 않고, 할 일이 가려지지 않게 */
async function narrowLayout({ step, open }) {
  const LONG = '아주긴운동이름'.repeat(8) + ' Extremely-long-unbreakable-exercise-name';
  for (const [w, hgt] of [[390, 664], [360, 640], [320, 553]]) {
    const n = await open({ viewport: { width: w, height: hgt }, screen: { width: w, height: hgt } });
    const overflow = () => n.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, vw: innerWidth }));
    /* 화면에 보이고, 그 자리를 다른 것이 덮고 있지 않은가 */
    const reachable = (sel) => n.page.evaluate((q) => { const el = [...document.querySelectorAll(q)].pop(), r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!hit && (el === hit || el.contains(hit)); }, sel);
    await step(w + 'px — 칩 줄 · 긴 이름이 있어도 옆으로 넘치지 않는다', async () => {
      await n.page.locator('#ex-list .ex-name').first().click();
      assert.ok(await n.page.locator('.sug button').count() >= 8);
      assert.deepEqual(await overflow(), { over: 0, vw: w }, '칩 줄');
      await n.page.fill('#f-title', '가'.repeat(40)); await n.page.fill('#f-place', 'W'.repeat(40));
      await n.page.locator('#ex-list .ex-name').first().fill(LONG);
      const card = n.page.locator('#ex-list .ex').first();
      await card.locator('[data-f=kg]').fill('1999.75'); await card.locator('[data-f=reps]').fill('9999'); await card.locator('[data-f=sets]').fill('999');
      for (const t of ['preview', 'history', 'write']) { await n.page.click('.tabbar [data-tab=' + t + ']'); assert.deepEqual(await overflow(), { over: 0, vw: w }, t); }
    });
    await step(w + 'px — 102.5kg · 100회 · 10세트가 칸 안에서 잘리지 않는다', async () => {
      const card = n.page.locator('#ex-list .ex').first();
      await card.locator('[data-act=row-add]').click();   // 줄이 둘이면 지우기 단추 때문에 칸이 더 좁다
      for (const [f, v] of [['kg', '102.5'], ['reps', '100'], ['sets', '10']]) for (const j of [0, 1]) await card.locator('[data-f=' + f + ']').nth(j).fill(v);
      const cut = () => n.page.evaluate(() => [...document.querySelectorAll('#ex-list .num input')].filter((i) => i.scrollWidth > i.clientWidth).map((i) => i.value + ' ' + i.scrollWidth + '>' + i.clientWidth));
      assert.deepEqual(await cut(), []);
      await card.locator('[data-f=kg]').first().fill('88888.8'); assert.equal((await cut()).length, 1, '재는 방법이 맞는지'); await card.locator('[data-f=kg]').first().fill('102.5');
    });
    await step(w + 'px — 운동을 더하면 새 칸이 화면 안에 보인다', async () => {
      for (let i = 0; i < 6; i++) { await n.page.click('#btn-add-ex'); await n.page.locator('#ex-list .ex-name').last().fill('운동 ' + i); }
      await n.page.waitForTimeout(500);
      assert.equal(await reachable('#ex-list .ex-name'), true);
    });
    await step(w + 'px — 카드가 길어도 막대와 캡처 단추가 바로 손 닿는 곳에 있다', async () => {
      await n.page.click('.tabbar [data-tab=preview]');
      assert.equal(await reachable('#btn-capture'), true, '캡처 단추');
      assert.equal(await reachable('#f-opacity'), true, '불투명도 막대');
      const img = await capture(n.page), c = await canvasSize(n.page);
      assert.equal(img.height, c.height, '화면에 보이는 만큼이 아니라 카드 전체가 복사된다');
    });
    await n.ctx.close();
  }
}

/* 유산소 · 버티기는 횟수 대신 분으로 */
async function cardio({ step, open }) {
  const c = await open(), { page } = c;
  const card = (i) => page.locator('#ex-list .ex').nth(i);
  const fields = (i) => card(i).locator('.row').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('input')].map((e) => e.getAttribute('data-f') + (e.value ? '=' + e.value : '')).join(' ')));
  const lines = () => page.evaluate(() => IronModel.toText(IronApp.getLog()).split('\n').filter((l) => /^(\d+\. |   )/.test(l)));
  const focused = () => page.evaluate(() => document.activeElement.getAttribute('data-f'));
  /* 카드에 실제로 그려지는 글자 */
  await page.addInitScript(() => { const p = CanvasRenderingContext2D.prototype, f = p.fillText; window.drawn = []; p.fillText = function (t, ...r) { window.drawn.push(String(t)); return f.call(this, t, ...r); }; });
  await page.reload(); await page.waitForSelector('html.ready');
  const drawn = async () => { await page.click('.tabbar [data-tab=preview]'); await page.evaluate(() => { window.drawn = []; document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForFunction(() => window.drawn.length > 0); const t = await page.evaluate(() => window.drawn.join(' ')); await page.click('.tabbar [data-tab=write]'); return t; };

  await step('자전거라고 적으면 무게 · 횟수 칸이 시간(분) 칸으로 바뀐다 (이름 칸은 그대로 쓰는 중)', async () => {
    assert.deepEqual(await fields(0), ['kg reps sets']);
    await card(0).locator('.ex-name').click(); await page.keyboard.type('실내 자전거');
    assert.deepEqual(await fields(0), ['minutes sets']); assert.equal(await focused(), 'name'); assert.equal(await card(0).locator('.ex-name').inputValue(), '실내 자전거');
    await card(0).locator('.ex-name').fill('실내 자전거 크런치'); assert.deepEqual(await fields(0), ['kg reps sets'], '낱말만 겹치는 근력 운동');
    await card(0).locator('.ex-name').fill('ㅅㄴ'); await page.locator('.sug button', { hasText: /^실내 자전거$/ }).click();
    assert.equal(await focused(), 'minutes', '골라 쓰면 바로 시간 칸으로');
    await page.keyboard.type('30');
    assert.deepEqual(await lines(), ['1. 실내 자전거 — 30분']);
    await page.evaluate(() => IronApp.flush());
    assert.deepEqual((await stored(page)).logs[0].exercises[0].rows.map((r) => [r.kg, r.reps, r.minutes, r.sets]), [[null, null, 30, null]]);
  });
  await step('유산소만 한 날 — 카드에 30분이 그려지고, 그 합이 운동 시간으로 보인다', async () => {
    const t = await drawn();
    assert.match(t, /실내 자전거/); assert.match(t, /30 ?분/); assert.ok(!/회|볼륨|kg/.test(t), t);
    await page.click('.tabbar [data-tab=history]');
    assert.match(await page.textContent('#hist-list .item'), /1종목 · 30분/);
    await page.click('.tabbar [data-tab=write]');
    assert.equal(await page.inputValue('#f-mins'), '', '운동 시간 칸을 마음대로 채우지는 않는다');
  });
  await step('시간이 다른 세트 — 앞줄의 분을 이어받고 시간 칸으로 간다 · 소수는 분으로 맞춘다', async () => {
    assert.equal(await card(0).locator('[data-act=row-add]').textContent(), '+ 시간이 다른 세트');
    await card(0).locator('[data-act=row-add]').click();
    assert.equal(await focused(), 'minutes'); assert.deepEqual(await fields(0), ['minutes=30 sets', 'minutes=30 sets']);
    await card(0).locator('[data-f=minutes]').nth(1).fill('12.5'); await card(0).locator('[data-f=sets]').nth(1).fill('2');
    assert.deepEqual(await fields(0), ['minutes=30 sets', 'minutes=13 sets=2']);
    assert.deepEqual(await lines(), ['1. 실내 자전거', '   30분', '   13분 × 2세트']);
    await card(0).locator('[data-act=row-del]').nth(1).click();
  });
  await step('플랭크처럼 분으로도 재는 운동 — 분으로 적기를 누르면 무게 × 분 × 세트', async () => {
    await page.click('#btn-add-ex'); await card(1).locator('.ex-name').fill('플랭크');
    assert.deepEqual(await fields(1), ['kg reps sets']);
    await card(1).locator('[data-act=unit]', { hasText: '분으로 적기' }).click();
    assert.deepEqual(await fields(1), ['kg minutes sets']); assert.equal(await focused(), 'minutes');
    await page.keyboard.type('1'); await card(1).locator('[data-f=sets]').fill('3');
    assert.deepEqual(await lines(), ['1. 실내 자전거 — 30분', '2. 플랭크 — 1분 × 3세트']);
    assert.equal(await card(1).locator('.ex-foot .unit').count(), 0, '다 적었으면 조용히');
  });
  await step('메뉴에서도 횟수 ↔ 분을 바꾼다 (적어 둔 숫자는 남는다)', async () => {
    const pick = async (text) => { await card(1).locator('[data-act=ex-menu]').click(); await page.locator('.menu button', { hasText: text }).click(); };
    const gone = () => page.waitForFunction(() => !document.querySelector('.menu'));
    await pick('횟수로 적기'); await gone(); assert.deepEqual(await fields(1), ['kg reps=1 sets=3']); assert.deepEqual((await lines())[1], '2. 플랭크 — 1회 × 3세트');
    await pick('분으로 적기'); await gone(); assert.deepEqual(await fields(1), ['kg minutes=1 sets=3']);
    await pick('복제'); await gone(); assert.deepEqual(await fields(2), ['kg minutes=1 sets=3']);
    await card(2).locator('[data-act=ex-menu]').click(); await page.locator('.menu button.danger').click();
  });
  await step('빠른 입력 — 유산소의 분을 읽어 시간 칸에 넣는다', async () => {
    await page.click('#btn-quick'); await page.fill('.sheet textarea', '벤치프레스 60 10 5, 러닝 5km 30분\n자전거 20');
    await page.waitForFunction(() => /3종목을 찾았어요/.test(document.querySelector('.sheet .found')?.textContent || ''));
    assert.deepEqual(await page.locator('.sheet .found li').allTextContents(), ['벤치프레스60kg × 10회 × 5세트', '러닝 5km30분', '자전거20분']);
    await page.click('#imp-add'); await page.waitForSelector('.sheet', { state: 'detached' });
    assert.deepEqual([await fields(2), await fields(3), await fields(4)], [['kg=60 reps=10 sets=5'], ['minutes=30 sets'], ['minutes=20 sets']]);
    const t = await drawn(); assert.match(t, /60 ?kg/); assert.match(t, /10 ?회/); assert.match(t, /20 ?분/); assert.match(t, /1 ?분/);
  });
  await step('다음에 같은 운동을 적으면 지난번의 분을 보여 주고 채운다 · 지난 구성으로 오늘 다시', async () => {
    await page.fill('#f-date', await page.evaluate(() => IronModel.addDays(IronModel.today(), -2))); await page.evaluate(() => IronApp.flush());
    await page.click('#btn-new'); await card(0).locator('.ex-name').fill('플랭크');
    assert.deepEqual(await fields(0), ['kg minutes sets'], '지난번에 분으로 적은 운동은 처음부터 분 칸');
    const last = card(0).locator('.last'); assert.match(await last.textContent(), /지난번 [\d.]+ · 1분 × 3세트/); await last.click();
    assert.deepEqual(await fields(0), ['kg minutes=1 sets=3']);
    await page.click('.tabbar [data-tab=history]'); await page.locator('#hist-list .item').last().locator('[data-menu]').click(); await page.locator('.menu button', { hasText: '오늘 다시' }).click();
    assert.deepEqual([await fields(0), await fields(1), await fields(3)], [['minutes=30 sets'], ['kg minutes=1 sets=3'], ['minutes=30 sets']]);
  });
  await step('링크로 열어도 분이 그대로', async () => {
    const hash = await page.evaluate(() => IronModel.encodePayload({ log: { date: '2026-12-20', exercises: [{ name: '수영', rows: [{ minutes: 40 }] }] }, view: 'write' }));
    await page.goto('about:blank'); await page.goto(new URL('#log=' + hash, c.url).href); await page.waitForSelector('html.ready');
    await page.click('.tabbar [data-tab=write]');
    assert.deepEqual(await fields(0), ['minutes=40 sets']); assert.deepEqual(await lines(), ['1. 수영 — 40분']);
  });
  await c.ctx.close();
  for (const w of [390, 360, 320]) await step(w + 'px — 시간 칸의 숫자가 잘리거나 옆으로 넘치지 않는다', async () => {
    const n = await open({ viewport: { width: w, height: 664 }, screen: { width: w, height: 664 } }), ex = (i) => n.page.locator('#ex-list .ex').nth(i);
    await n.page.fill('#f-hours', '1'); await n.page.fill('#f-mins', '15');
    await ex(0).locator('.ex-name').fill('실내 자전거'); await ex(0).locator('[data-act=row-add]').click();
    for (const j of [0, 1]) { await ex(0).locator('[data-f=minutes]').nth(j).fill('1440'); await ex(0).locator('[data-f=sets]').nth(j).fill('10'); }
    await n.page.click('#btn-add-ex'); await ex(1).locator('.ex-name').fill('플랭크'); await ex(1).locator('[data-act=unit]').click(); await ex(1).locator('[data-act=row-add]').click();
    for (const j of [0, 1]) for (const [f, v] of [['kg', '102.5'], ['minutes', '100'], ['sets', '10']]) await ex(1).locator('[data-f=' + f + ']').nth(j).fill(v);
    await n.page.click('#btn-add-ex'); await ex(2).locator('.ex-name').fill('천국의 계단');
    const m = await n.page.evaluate(() => ({
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      cut: [...document.querySelectorAll('.num input, .ex-foot .link:not(.last)')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => (e.value || e.textContent) + ' ' + e.scrollWidth + '>' + e.clientWidth),
      sets: [...document.querySelectorAll('#ex-list .ex')].slice(0, 2).map((e) => Math.round(e.querySelector('[data-f=sets]').closest('.num').getBoundingClientRect().left)) }));
    assert.equal(m.over, 0); assert.deepEqual(m.cut, []); assert.equal(m.sets[0], m.sets[1], '세트 칸은 다른 운동과 같은 자리');
    assert.equal(await ex(2).locator('[data-f=minutes]').getAttribute('placeholder'), '시간(분)');
    await n.ctx.close();
  });
}

/* 켜 둔 채 날이 바뀜 */
async function nextDay({ step, open }) {
  const hide = (page, hidden) => page.evaluate((h) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await step('켜 둔 채 다음 날 돌아오면 오늘 일지가 열린다 (어제 것은 기록에)', async () => {
    const d = await openAt(open, '2026-12-29T19:00:00');
    await d.page.fill('#f-title', '어제 운동');
    await hide(d.page, true);
    await d.page.clock.setFixedTime(new Date('2026-12-30T18:30:00'));
    await hide(d.page, false);
    assert.equal(await d.page.inputValue('#f-date'), '2026-12-30');
    assert.equal(await d.page.inputValue('#f-title'), '');
    assert.match(await d.page.textContent('#toast'), /날이 바뀌어/);
    assert.deepEqual((await stored(d.page)).logs.map((l) => [l.date, l.title]), [['2026-12-29', '어제 운동']]);
    await d.ctx.close();
  });
  await step('자정 무렵 잠깐 다녀온 것이면 쓰던 일지를 그대로 둔다', async () => {
    const d = await openAt(open, '2026-12-29T23:55:00');
    await d.page.fill('#f-title', '밤 운동');
    await hide(d.page, true);
    await d.page.clock.setFixedTime(new Date('2026-12-30T00:10:00'));
    await hide(d.page, false);
    assert.equal(await d.page.inputValue('#f-date'), '2026-12-29');
    assert.equal(await d.page.inputValue('#f-title'), '밤 운동');
    assert.equal(await d.page.textContent('#hdr-sub'), '12월 29일 화요일', "자정이 지났으면 '오늘'이 아니다");
    await d.page.fill('#f-place', '집');                 // 자정 뒤에 더 적고
    await hide(d.page, true);
    await d.page.clock.setFixedTime(new Date('2026-12-30T19:00:00'));   // 저녁에 돌아오면
    await hide(d.page, false);
    assert.equal(await d.page.inputValue('#f-date'), '2026-12-30');
    assert.deepEqual((await stored(d.page)).logs.map((l) => [l.date, l.title, l.place]), [['2026-12-29', '밤 운동', '집']]);
    await d.ctx.close();
  });
  await step('창을 켜 둔 채 밤을 넘겨도 다음 날 처음 누를 때 오늘 일지로 바뀐다 · 지난 일지를 고치던 중이면 그대로', async () => {
    const d = await openAt(open, '2026-12-29T19:00:00');
    await d.page.fill('#f-title', '어제 운동'); await d.page.waitForTimeout(400);
    await d.page.clock.setFixedTime(new Date('2026-12-30T18:30:00'));
    await d.page.locator('#hdr-sub').click();
    assert.equal(await d.page.inputValue('#f-date'), '2026-12-30');
    assert.equal(await d.page.inputValue('#f-title'), '');
    await d.page.click('.tabbar [data-tab=history]'); await d.page.click('#hist-list [data-open]');
    await d.page.clock.setFixedTime(new Date('2026-12-31T18:30:00'));
    await d.page.locator('#hdr-sub').click();
    assert.equal(await d.page.inputValue('#f-title'), '어제 운동');
    await d.ctx.close();
  });
}
async function openAt(open, iso) {
  const o = await open();
  await o.page.clock.setFixedTime(new Date(iso));
  await o.page.evaluate(() => localStorage.clear());
  await o.page.goto('about:blank'); await o.page.goBack();
  await o.page.waitForSelector('html.ready');
  return o;
}

async function wideScreen({ step, open }) {
  // ── 4. 넓은 화면 ──
  const w = await open({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, userAgent: undefined });
  await step('넓은 화면: 작성과 미리보기가 나란히 · 오류 없음', async () => {
    await fillSample(w.page);
    assert.equal(await w.page.isVisible('#pane-write'), true);
    assert.equal(await w.page.isVisible('#pane-preview'), true);
    assert.equal(await w.page.isVisible('.tabbar [data-tab=preview]'), false);
    const box = await w.page.locator('#pane-preview').boundingBox(), form = await w.page.locator('#pane-write').boundingBox();
    assert.ok(box.x > form.x + form.width - 1);
    const img = await capture(w.page);
    assert.equal(img.corner, 0);
  });
  await step('넓은 화면: 긴 카드도 미리보기에서 잘리지 않는다', async () => {
    for (let i = 0; i < 9; i++) { await w.page.click('#btn-add-ex'); await w.page.locator('#ex-list .ex-name').last().fill('운동 ' + i); }
    await w.page.waitForTimeout(100);
    const m = await w.page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), c = document.getElementById('card-canvas').getBoundingClientRect(); return { cut: Math.round(c.bottom - s.bottom), fit: getComputedStyle(document.getElementById('card-canvas')).objectFit, h: Math.round(c.height) }; });
    assert.ok(m.cut <= 0, JSON.stringify(m)); assert.equal(m.fit, 'contain'); assert.ok(m.h >= 340);
  });
  await w.ctx.close();

}

const { server, base } = await serve();
const t0 = Date.now();
const only = process.argv[2] || '';
await Promise.all([
  ['작성 · 캡처 · 기록', mainFlow],
  ['골라 쓰기', suggestions],
  ['유산소는 분으로', cardio],
  ['빠른 손', quickHands],
  ['탭 두 개', twoTabs],
  ['날이 바뀜', nextDay],
  ['좁은 화면', narrowLayout],
  ['클립보드가 막힌 곳', blockedClipboard],
  ['실수해도 잃지 않기', safeHands],
  ['스킬이 만든 링크 · 파일', skillOutput],
  ['넓은 화면', wideScreen]
].filter(([title]) => title.includes(only)).map(([title, fn]) => group(title, base, fn)));
server.close();
const failed = results.filter((r) => !r.ok);
console.log('\n' + (results.length - failed.length) + ' / ' + results.length + ' 통과 (' + ((Date.now() - t0) / 1000).toFixed(1) + '초)');
process.exit(failed.length ? 1 : 0);
