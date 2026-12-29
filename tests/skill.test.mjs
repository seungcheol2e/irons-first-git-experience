// 스킬(파이썬) ↔ 앱(자바스크립트)이 같은 일지를 같은 글로 쓰는지 · 링크와 심은 일지를 앱이 그대로 읽는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['fmt', 'model', 'parse']) vm.runInThisContext(readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), { filename: f + '.js' });
const { IronModel: M, IronParse: P } = globalThis;
const SCRIPT = path.join(root, 'skills', 'iron-log', 'scripts', 'make_log.py');

function py(cases) {
  const r = spawnSync('python3', [path.join(root, 'tests', 'py_bridge.py')], { input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1 << 28 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
function cli(args, input) {
  return spawnSync('python3', [SCRIPT, ...args], { input: input ?? '', encoding: 'utf8', env: { ...process.env, OUTPUT_DIR: '', IRONLOG_APP_URL: '', IRONLOG_UTC_OFFSET: '' } });
}
const jsText = (input) => M.toText(M.normalizeLog(input));
const jsLog = (input) => JSON.stringify(M.exportLog(M.normalizeLog(input)));

const fixtures = JSON.parse(readFileSync(path.join(root, 'tests', 'fixtures', 'logs.json'), 'utf8'));

test('정해 둔 본보기 — 앱과 스킬이 모두 같은 글을 쓴다', () => {
  const out = py(fixtures.map((f) => ({ input: f.input })));
  fixtures.forEach((f, i) => {
    assert.equal(jsText(f.input), f.text, '앱: ' + f.name);
    assert.equal(out[i].ok, true, '스킬: ' + f.name + ' ' + out[i].error);
    assert.equal(out[i].text, f.text, '스킬: ' + f.name);
    assert.equal(out[i].log, jsLog(f.input), '스킬 일지: ' + f.name);
    assert.deepEqual(out[i].warnings, []);
  });
});

test('본보기 글은 앱의 빠른 입력이 그대로 다시 읽는다', () => {
  for (const f of fixtures) {
    const r = P.parseText(f.text, { today: '2027-01-05' });
    assert.equal(JSON.stringify(M.exportLog(r.log)), jsLog(f.input), f.name);
    assert.deepEqual(r.warnings, [], f.name);
  }
});

// 씨앗이 정해진 난수 (언제 돌려도 같은 사례)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const NAMES = ['벤치프레스', '스쿼트', '데드리프트', 'Overhead Press', '  랫  풀다운  ', '덤벨\t컬', '풀업 (와이드)', 'RDL 💪', "O'Brien 프레스", '사이드 "레터럴" 레이즈', '</script><!-- & <b>', '\\백슬래시', '아'.repeat(70), 'Zercher—Squat', '레그\u00a0프레스', '1분 플랭크', 'ㅎ'];
const PLACES = ['', '', '', '열아홉'.repeat(13) + ' 뒤는 잘린다', '동네 헬스장', '스포애니 강남점 2층', '  집  ', 'Gym "A" <b>&', '한강공원 30분 코스', '위'.repeat(50), 'ㅂㅔㄴ\u1100\u1161'];
const TITLES = ['', '', '가슴 · 삼두', '하체', 'Push Day', ' 등\n이두 ', '제목'.repeat(30), '<i>&amp;</i>'];
function randomLog(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const num = (kind) => {
    const x = r();
    if (kind === 'kg') {
      if (x < 0.12) return undefined;
      if (x < 0.4) return Math.floor(r() * 300) + 1;
      if (x < 0.6) return (Math.floor(r() * 400) + 1) / 2;
      if (x < 0.75) return Math.round(r() * 30000) / 100 + 0.01;
      if (x < 0.85) return r() * 250 + 0.02;                       // 소수 여러 자리 → 둘째 자리로
      if (x < 0.9) return 2000 + Math.floor(r() * 900);            // 넘치는 값 → 2000
      if (x < 0.95) return String(Math.floor(r() * 200) + 1) + ',5';
      return null;
    }
    const max = kind === 'reps' ? 9999 : kind === 'minutes' ? 1440 : 999;
    if (x < 0.1) return undefined;
    if (x < 0.7) return Math.floor(r() * 30) + 1;
    if (x < 0.8) return Math.floor(r() * 29) + 1 + (r() < 0.5 ? 0.5 : 0.4);
    if (x < 0.85) return max + Math.floor(r() * 50);
    if (x < 0.9) return String(Math.floor(r() * 20) + 1);
    if (x < 0.95) return 0;
    return null;
  };
  const y = 1999 + Math.floor(r() * 32), mo = 1 + Math.floor(r() * 12), d = 1 + Math.floor(r() * 28);
  const log = { date: y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0'), exercises: [] };
  const mx = r();
  if (mx < 0.7) log.minutes = Math.floor(r() * 200) + 1; else if (mx < 0.8) log.minutes = 1400 + Math.floor(r() * 200); else if (mx < 0.9) log.minutes = Math.floor(r() * 120) + 0.5;
  const t = pick(TITLES); if (t) log.title = t;
  const pl = pick(PLACES); if (pl) log.place = pl;
  const n = Math.floor(r() * 9);
  for (let i = 0; i < n; i++) {
    const rows = [], rn = r() < 0.75 ? 1 : Math.floor(r() * 4);
    for (let j = 0; j < rn; j++) { const row = {}; for (const k of ['kg', r() < 0.3 ? 'minutes' : 'reps', 'sets']) { const v = num(k); if (v !== undefined) row[k] = v; } rows.push(row); }
    log.exercises.push({ name: pick(NAMES), rows });
  }
  return log;
}

test('난수 일지 600개 — 글 · 내보낸 일지 · 링크 · 심은 일지가 서로 맞는다', () => {
  const r = rng(20261229), cases = [];
  for (let i = 0; i < 600; i++) cases.push({ input: randomLog(r) });
  const out = py(cases);
  cases.forEach((c, i) => {
    const o = out[i], ctx = JSON.stringify(c.input);
    assert.equal(o.ok, true, o.error + ' ← ' + ctx);
    assert.equal(o.text, jsText(c.input), ctx);
    assert.equal(o.log, jsLog(c.input), ctx);
    // 링크 → 앱이 읽은 일지
    const m = /#log=([A-Za-z0-9_-]+)$/.exec(o.url);
    assert.ok(m, o.url);
    const got = P.fromObject(M.decodePayload(m[1]));
    assert.equal(got.kind, 'log');
    assert.equal(JSON.stringify(M.exportLog(got.log)), o.log, ctx);
    assert.equal(got.view, 'preview');
    // 심은 일지 → HTML이 먼저 읽을 글자가 없고, JSON으로 읽으면 같은 일지
    assert.ok(!/[<>&\u2028\u2029]/.test(o.embed), o.embed);
    assert.equal(JSON.stringify(M.exportLog(P.fromObject(JSON.parse(o.embed)).log)), o.log, ctx);
    // 글 → 앱의 빠른 입력이 다시 읽은 일지 (운동명에 숫자 · 기호가 있어도 같아야 한다)
    const back = P.parseText(o.text, { today: '2031-01-01' });
    assert.equal(JSON.stringify(M.exportLog(back.log)), o.log, o.text);
    assert.deepEqual(back.warnings, []);
  });
});

test('설정은 청한 것만 링크에 담긴다 · 앱 파일에 일지가 심긴다', () => {
  const input = fixtures[0].input;
  const [plain, withSet] = py([{ input, html: true }, { input, settings: { accent: 'green', opacity: 60 }, html: true }]);
  const dec = (o) => M.decodePayload(/#log=(.+)$/.exec(o.url)[1]);
  assert.equal(dec(plain).settings, undefined);
  assert.deepEqual(dec(withSet).settings, { accent: 'green', opacity: 60 });
  const m = /<script type="application\/json" id="ironlog-embed">(.*?)<\/script>/s.exec(withSet.html);
  assert.ok(m);
  assert.deepEqual(JSON.parse(m[1]), dec(withSet));
  assert.equal(withSet.html.split('id="ironlog-embed"').length, 2);
});

test('명령줄 — 파일을 쓰고, 잘못된 입력은 어느 항목이 틀렸는지 말하며 끝난다', async () => {
  const fs = await import('node:fs'), os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-'));
  try {
    const ok = cli(['--out-dir', dir, '--today', '2026-12-29', '--format', 'json'], JSON.stringify({ date: '어제', exercises: [{ name: '풀업', reps: 10, sets: 5 }] }));
    assert.equal(ok.status, 0, ok.stderr);
    const res = JSON.parse(ok.stdout);
    assert.equal(res.text, 'WORKOUT LOG\n2026.12.28 (월)\n\n1. 풀업 — 10회 × 5세트\n\n1종목 · 5세트');
    assert.equal(path.basename(res.html_path), 'iron-log-2026-12-28.html');
    assert.ok(fs.readFileSync(res.html_path, 'utf8').includes('"date":"2026-12-28"'));
    assert.ok(res.url.startsWith('https://seungcheol2e.github.io/irons-first-git-experience/#log='));

    const noHtml = cli(['--no-html', '--today', '2026-12-29'], JSON.stringify({ exercises: [{ name: '스쿼트', rows: [{ kg: 100, reps: 5, sets: 5 }] }] }));
    assert.equal(noHtml.status, 0, noHtml.stderr);
    assert.match(noHtml.stdout, /^\[일지\]\nWORKOUT LOG\n2026\.12\.29 \(화\)\n\n1\. 스쿼트 — 100kg × 5회 × 5세트\n\n1종목 · 5세트 · 볼륨 2,500kg\n\n\[앱에서 열기\]\nhttps:/);
    assert.ok(!noHtml.stdout.includes('[앱 파일]'));
    assert.equal(noHtml.stderr, '');   // 날짜를 말하지 않으면 오늘 — 당연한 것은 알리지 않는다

    const bad = [
      ['{"exercises":[{"name":"풀업","weight":10}]}', /exercises\[1\].*weight/],
      ['{"date":"2026-02-30","exercises":[{"name":"풀업"}]}', /date/],
      ['{"exercises":[{"name":"","reps":3}]}', /exercises\[1\].*name/],
      ['{"exercises":[{"name":"풀업","rows":[{"reps":-3}]}]}', /rows\[1\].*reps/],
      ['{"exercises":[{"name":"풀업","rows":[{"kg":10,"lb":20}]}]}', /kg과 lb/],
      ['{"exercises":[{"name":"줄넘기","rows":[{"reps":1000,"minutes":20}]}]}', /rows\[1\].*reps.*minutes.*name/],
      ['{"exercises":[{"name":"자전거","minutes":-30}]}', /rows\[1\].*minutes/],
      ['{"exercises":[]}', /적을 내용이 없어요/],
      ['[1,2]', /JSON 객체/],
      ['{oops', /JSON을 읽지 못했어요/]
    ];
    for (const [input, re] of bad) {
      const r = cli(['--no-html'], input);
      assert.equal(r.status, 2, input + ' → ' + r.stdout + r.stderr);
      assert.match(r.stderr, re, input);
      assert.equal(r.stdout, '');
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('명령줄 — 유산소는 분으로 · 초가 섞이면 분으로 맞추고 알린다', () => {
  const run = (exercises) => { const r = cli(['--no-html', '--today', '2026-12-29', '--format', 'json'], JSON.stringify({ exercises })); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  let r = run([{ name: '실내 자전거', minutes: 30 }, { name: '플랭크', rows: { minutes: '1', sets: 3 } }]);
  assert.equal(r.text, 'WORKOUT LOG\n2026.12.29 (화)\n\n1. 실내 자전거 — 30분\n2. 플랭크 — 1분 × 3세트\n\n2종목 · 3세트');
  assert.deepEqual(r.log.exercises, [{ name: '실내 자전거', rows: [{ minutes: 30 }] }, { name: '플랭크', rows: [{ minutes: 1, sets: 3 }] }]);
  assert.equal(r.log.minutes, undefined, '한 운동의 시간을 전체 운동 시간으로 옮겨 적지 않는다');
  assert.deepEqual(r.warnings, []);
  r = run([{ name: '플랭크', minutes: 1.5, sets: 3 }, { name: '걷기', minutes: 2000 }, { name: '등산', minutes: ' 2000 ' }, { name: '수영', minutes: '45' }]);
  assert.deepEqual(r.log.exercises.map((e) => e.rows[0].minutes), [2, 1440, 1440, 45]);
  assert.equal(r.warnings.length, 3); assert.match(r.warnings[0], /분 단위로만.*2분/); for (const w of r.warnings.slice(1)) assert.match(w, /1,440까지만/);
});

test('같은 날 일지를 여러 번 만들어도 앞의 파일을 덮어쓰지 않는다', async () => {
  const fs = await import('node:fs'), os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-'));
  const make = (name) => path.basename(JSON.parse(cli(['--out-dir', dir, '--format', 'json'], JSON.stringify({ date: '2026-12-28', exercises: [{ name, reps: 10 }] })).stdout).html_path);
  try {
    assert.equal(make('풀업'), 'iron-log-2026-12-28.html');
    assert.equal(make('딥스'), 'iron-log-2026-12-28-2.html');
    assert.equal(make('런지'), 'iron-log-2026-12-28-3.html');
    assert.equal(make('풀업'), 'iron-log-2026-12-28.html', '같은 일지면 같은 파일');
    assert.equal(make('딥스'), 'iron-log-2026-12-28-2.html');
    assert.equal(fs.readdirSync(dir).length, 3);
    assert.ok(fs.readFileSync(path.join(dir, 'iron-log-2026-12-28.html'), 'utf8').includes('"name":"풀업"'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('만든 일지가 스킬 묶음에 섞여 들어가지 않는다', async () => {
  const fs = await import('node:fs'), os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-')), copy = path.join(dir, 'repo'), skill = path.join(copy, 'skills', 'iron-log');
  try {
    for (const p of ['skills/iron-log', 'tools', 'css', 'js', 'icons', 'index.html', 'dist']) fs.cpSync(path.join(root, p), path.join(copy, p), { recursive: true });
    // 스킬 폴더 안에서 돌려도 거기에는 쓰지 않는다 (어디에 쓸지 고르는 함수만 부른다 — 이 기계에 공용 폴더가 있든 없든 같게)
    const where = (cwd) => spawnSync('python3', ['-B', '-c', 'import os,sys; sys.path.insert(0,sys.argv[1]); import make_log as m; from pathlib import Path; real=Path.is_dir; Path.is_dir=lambda s: False if str(s)=="/mnt/user-data/outputs" else real(s); print(m.out_dir())', path.join(skill, 'scripts')], { cwd, encoding: 'utf8', env: { ...process.env, OUTPUT_DIR: '', TMPDIR: dir } }).stdout.trim();
    assert.equal(where(skill), dir);
    assert.equal(where(path.join(skill, 'scripts')), dir);
    assert.equal(fs.realpathSync(where(copy)), fs.realpathSync(copy));
    // 그래도 섞여 있으면 묶음을 만들지 않고 알려 준다
    const check = () => spawnSync('python3', ['-B', path.join(copy, 'tools', 'build.py'), '--check'], { encoding: 'utf8' });
    assert.equal(check().status, 0);
    fs.writeFileSync(path.join(skill, 'iron-log-2026-12-28.html'), 'x');
    assert.equal(check().status, 1);
    assert.match(check().stdout, /있으면 안 되는 파일: iron-log-2026-12-28\.html/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('스킬에 든 앱 파일이 지금 소스와 같다 (tools/build.py)', () => {
  const r = spawnSync('python3', [path.join(root, 'tools', 'build.py'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
