/* 웹앱의 로직(js/*.js)을 정답으로 삼아, 엑셀 매크로에 같은 것을 물어볼 문제와 답을 만든다 → node excel/tests/expect.mjs 답.json */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
for (const f of ['date', 'model', 'parse', 'lines', 'file', 'sample']) vm.runInThisContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), { filename: f });
const D = globalThis.CalDate, M = globalThis.CalModel, P = globalThis.CalParse, L = globalThis.CalLines, F = globalThis.CalFile;

let seed = 20261230; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296, pick = (a) => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const clock = (s, h, mi) => { const [y, m, d] = s.split('-').map(Number); D.now = () => new Date(y, m - 1, d, h, mi); };
const serial = (n) => n - D.make(1899, 12, 30), REP = M.REPEATS;
const bits = (days) => days.reduce((a, d) => a | 1 << d, 0);
const text = (it, more = '') => [it.kind, it.title, it.cat, it.allDay ? 'Y' : '', it.date, it.start, it.endDate, it.end, REP.indexOf(it.repeat || ''), bits(it.days || []), it.until, (it.skip || []).join(' '), (it.done || []).join(' '), it.place, (it.memo || '').replace(/\n/g, '\\n')].join('|') + more;

/* ── 한 줄 글 ── 시험 문장 + 조각을 마구 이은 것 */
const cases = JSON.parse(fs.readFileSync(path.join(root, 'tests/parse-cases.json'), 'utf8')).cases.map((c) => c[0]);
const when = ['내일', '모레', '글피', '오늘', '어제', '금요일', '월욜', '다음 주 화요일', '다음주 월', '이번 주 금요일', '지난주 수요일', '다다음주 목요일', '1/5', '12/31', '2/29', '13/40', '1월 5일', '3월 말', '내년 3월 2일', '올해 12월 31일', '2027-02-03', '27.3.4', '2027년 3월 4일', '1.15', '15일', '31일', '5일', '말일', '월말', '이번 달 말', '다음 달 3일', '다음달 말일', '이달 말', '주말', '다음 주말', '이번 주까지', '다음주 내로', '사흘 뒤', '3일 뒤', '이틀 후', '2주 뒤', '한 달 뒤', '5영업일 뒤', '보름 뒤', '내일 모레', '1/5(화)', '1월 5일 (화)', '월~수', '화-목', '금요일~일요일', '1/5~1/7', '1/5~7', '5일~7일', '1월 5일부터 7일까지', '내일부터 모레까지', '다음 주 월~수', '3일간', '2박 3일', '12.24', '금일', '익일', '99일', '0일', '이번주', '차주 화요일',
  '금요일 전까지', '오늘 중으로', '내일 이전까지', '1월 5~7일', '5-7일', '28~2일', '1.5~1.7', '사흘 뒤에', '3일 후까지', '열흘 후', '닷새간', '이틀', '일주일간', '2주간', '3주 동안', '한 주간', '일주일 전', '3월까지', '2월부터', '11월까지', '1월 말까지', '다음 달까지', '이번 달 안에', '다음달부터', '연말까지', '다음 주 내내', '다음주부터', '이번 주부터', '이번 주말', '1월 셋째 주 수요일', '다음 달 둘째 화요일', '이번 달 마지막 금요일', '2월 다섯째 월요일', '3월 2번째 월요일', '금요일은', '내일은', '금요일에는', '내일까지는', '낼', '낼모레', '내주 월요일', '익주', '수요일로', '1월 7일로', '1월 5일 (수)', '30일자', '1/4분기', '1/2차', '2월 30일', '1월 5일간', '5일 동안', '1.5 버전', '(1/5)', '오늘의', '명일동', '일시: 1/15(금)', '기간 : 1/5~1/7', '1월5일', '15일경'];
const hour = ['3시', '오후 3시', '오전 10시', '10시 반', '15시', '15:30', '9:00', '09:05', '오후 2:30', '2-4시', '10~12시', '오전 9시~오후 1시', '10시부터 12시까지', '14:00-15:30', '밤 10시~2시', '새벽 2시', '저녁 7시', '7시', '아침 8시', '정오', '자정', '12시', '오전 12시', '24:00', '25시', '3시 20분', '3시에', '5시까지', '6시쯤', '1시간 뒤', '30분 뒤', '3pm', 'pm 3시', 'a.m. 9시', '낮 12시', '점심 12시', '11시~1시', '8시-9시 반', '13시 ~ 14시 30분', '0시', '3시경',
  '오전까지', '오전 중으로', '오후까지', '퇴근 전까지', '점심 전까지', '자정까지', '24시까지', '밤 12시', '밤 1시', '오늘 밤 12시', '밤 11시~1시', '22시~24시', '자정~2시', '10:30~12', '10~12:30', '10시 반-12', '2:30 PM', '2:30pm', '10am-12pm', '3 PM', '세 시', '두시 반', '오후 네 시', '열한 시까지', '종일', '하루 종일', '3시로', '5시에는', '10시쯤에', '2시간 뒤에', '30분 후까지', '3시까지는', '시간: 3시', '15:00까지만', '3시 전까지'];
const size = ['1시간', '30분', '1시간 30분', '1시간 반', '두 시간', '한시간 반', '1.5시간', '90분간', '2시간 동안', '45분짜리', '3시간정도', '0분', '24시간', '1시간 후속'];
const what = ['회의', '주간 회의', '회의실 예약', '회의록 정리', '보고서 제출', '부산 출장', '연차', '오전 반차', '오후 반차', '팀 회식', '점심 약속', '정보보안 교육', '고객사 미팅', '견적서 보내기', '1:1', '콜', '워크숍', '저녁 모임', '할 일: 메일 회신', 'todo 정리', '할일 청소', 'A/S 접수', '3층 청소', '계약 마감', '방문', '리뷰', '<b>굵게</b>', '2차 면접', '4분기 결산', '100일 기념', '10명 참석', '주중 점검', '월례 보고', '콜센터 방문', '반기 평가', '병원 검진',
  '간담회', '전체 회의', '후속 조치', '분기 마감 회의', '자료 마감', '제출하기', '출장 보고서 작성', '휴가 신청서 제출', '매일유업 미팅', '내일채움공제 서류', '일일 보고', '연차 소진', '종일반 상담', '1일 1회 점검', '회의에서 나온 의견 정리', 'v10.1.3 배포', '10층 공사', '초과근무 정산', '이전 설치', '중간 점검', '[공지] 안전 교육', '월간 계획'];
const again = ['매주 월요일', '매주 월수금', '매주 화,목', '매주', '격주 금요일', '격주', '2주마다 수요일', '매일', '평일마다', '매 평일', '주중 매일', '매월 10일', '매월 말일', '매월 31일', '매월 30일', '매월 첫째 월요일', '매달 마지막 금요일', '매월 셋째 주 수요일', '매월 다섯째 목요일', '매년 3월 2일', '매년', '월요일마다', '월수금마다', '날마다', '매월', '월례 5일', '매월 45일',
  '매주 금요일까지', '매주 월~금', '매주 월요일부터 수요일까지', '매주 금~월', '매주 월요일, 수요일', '매주 화요일과 목요일', '매주 월·수', '월요일, 금요일마다', '매주마다 화요일에는', '격주로 금요일', '격주로', '2주에 한 번 월요일', '2주 간격으로 화요일', '2주에 한 번', '평일 9시', '평일 매일', '매일마다', '매월 10일까지', '매월 말일까지', '매월 마지막 날', '매월 첫째 월요일까지', '매월 2번째 화요일', '매월 3째 주 금요일', '매월 5일~7일', '매월 25일부터 2일까지', '매월 5일부터 3일간', '매년 3월 31일까지', '매년 3월 2일~4일', '1/4~3/31 매주 월요일', '1/4부터 매일', '3월부터 매월 10일', '2월부터 매월 첫째 월요일', '3/31까지 매주 화요일', '3일간 매일', '2주간 평일마다', '월요일 10시마다', '월수금 오전 9시 반마다', '매주 일일', '매월 말레이시아'];
const where = ['@본사 12층', '@ 강남역 2번 출구', '본사 12층에서', '3층 회의실에서', '강남에서', '@온라인, 준비물 노트북', '(온라인)', '회의실에서', '@본사 12층', '@회의실A', '장소: 대강당', '위치 : 3층 소회의실', '자료에서', '부산@벡스코'];
const glue = [' ', ' ', ' ', '  ', ', ', ' - ', '부터 ', '까지 ', '에 ', ' ~ ', ''];
const lines = cases.slice();
for (let i = 0; i < 2600; i++) {
  const parts = []; if (rnd() < .22) parts.push(pick(again)); if (rnd() < .75) parts.push(pick(when)); if (rnd() < .6) parts.push(pick(hour)); if (rnd() < .2) parts.push(pick(size)); if (rnd() < .25) parts.push(pick(where)); if (rnd() < .92) parts.push(pick(what)); if (rnd() < .1) parts.push(pick(when));
  if (rnd() < .3) parts.sort(() => rnd() - .5);
  lines.push(parts.reduce((s, x, k) => s + (k ? pick(glue) : '') + x, ''));
}
for (const t of ['99시 99분', '13/45', '0월 0일', '까지까지까지', '~~~~', '1'.repeat(300), '월'.repeat(120), '(((((((', '1/5～1/7 출장', '오후 3시–4시 회의', '3：30 회의', '\t내일\t회의\t']) lines.push(t);
const read = {};
for (const [day, h, mi] of [['2026-12-30', 9, 0], ['2027-02-27', 16, 43], ['2028-02-29', 23, 58]]) {
  clock(day, h, mi);
  const ask = day === '2026-12-30' ? lines : lines.filter((_, i) => i % 3 === 0);
  read[day] = { now: serial(D.today()) + (h * 60 + mi) / 1440, lines: ask, want: ask.map((t) => { const r = P.read(t, {}); return text({ ...r, title: M.line(r.title, 100) }, '|' + ['date', 'time', 'repeat', 'place'].map((k) => r.has[k] ? 1 : 0).join('') + (r.found ? 1 : 0)); }) };
}

/* ── 여러 줄 ── 시험 글 + 줄을 마구 이은 것. 줄마다 하나씩: 0 없음 · 1 넣기 일정 · 2 날짜 줄 · 3 몇째 줄과 한 건 */
clock('2026-12-30', 9, 0);
const texts = JSON.parse(fs.readFileSync(path.join(root, 'tests/lines-cases.json'), 'utf8')).cases.map((c) => c.text.join('\n'));
const heads = ['1월 5일(화)', '다음 주 일정', '[1/6]', '■ 1월 주요 일정', '2027년 1월 일정', '<금요일>', '1/5~1/7', '1/12~1/14 일정 안내', '다음 주 일정 공유드립니다', '1월 5일 화요일:', '회의 일정 안내', '■ 다음 주'], dots = ['- ', '• ', '1. ', '2) ', '(3) ', '가. ', '① ', '★ ', '* ', '☞ ', '✔ ', '📌 ', '', '', '', '', ''];
const names = ['일시: ', '일 시 : ', '날짜: ', '시간 : ', '[일시] ', '■ 일시: ', '교육 일시: ', '소요 시간: ', '기한: ', '제출 마감일: ', '[마감] ', '장소: ', '회의 장소 : ', '[장소] ', '@', '제목: ', '회의명 : ', '안건: ', '참석자: ', '보낸 사람: ', '담당: ', '첨부: ', '복장: ', '월: ', '화) ', '(수) ', '목 - ', '금 '];
const talk = ['안녕하세요', '감사합니다.', '확인 부탁드립니다', '내일 3시에 봬요', '자료는 금요일까지 부탁드려요~', '네 알겠습니다', '회의 있습니다.', '1/5 10시 팀 회의 예정입니다', '[김대리] [오후 3:12] 내일 10시 회의 어때요?', '2026년 12월 29일 오후 3:12, 이과장 : 1/8 14시 고객사 방문', '본사 12층', '3층 대회의실', '강남역 2번 출구', '12층', '온라인', '--- 끝 ---', '====', '•', 'https://example.com/a/b?c=1', '문의: 02-123-4567', ''];
const grid = [['날짜', '시간', '내용', '장소'], ['날짜', '시작', '종료', '제목'], ['일자', '요일', '안건', '담당자'], ['번호', '마감일', '할 일', '비고'], ['시간', '월', '화'], ['내용', '장소']], cellsOf = { 날짜: ['1/5', '1월 6일', '', '', '2027-01-07'], 일자: ['1/5', '', '1/8'], 요일: ['화', '수', ''], 시간: ['10:00', '14:00~15:30', '오후 2시', ''], 시작: ['9:00', '13:30'], 종료: ['10:00', '15:00', ''], 마감일: ['1/8', '금요일', ''], 담당자: ['김대리'], 비고: ['급함', ''], 번호: ['1', '2'], 장소: ['본사 12층', '온라인', '', '3층, 소회의실'], 내용: null, 제목: null, 안건: null, '할 일': null, 월: null, 화: null };
for (let i = 0; i < 420; i++) {
  const out = [], n = int(1, 7);
  if (rnd() < .2) {                                                                            /* 표 */
    const h = pick(grid); if (rnd() < .75) out.push(h.join('\t')); for (let k = 0; k < n; k++) out.push(h.map((x) => pick(cellsOf[x] || what)).join('\t'));
  } else for (let k = 0; k < n; k++) {
    const p = rnd();
    if (p < .16) out.push(pick(heads));
    else if (p < .3) out.push(pick(talk));
    else { const parts = []; if (rnd() < .5) parts.push(pick(when)); if (rnd() < .5) parts.push(pick(hour)); if (rnd() < .15) parts.push(pick(where)); if (rnd() < .75) parts.push(pick(what)); if (rnd() < .06) parts.push(pick(again)); out.push(pick(dots) + (rnd() < .3 ? pick(names) : '') + parts.join(' ') + (rnd() < .07 ? ' 있습니다' : '')); }
  }
  texts.push(out.join('\n'));
}
const linesOf = (t, base) => {
  const raw = L.split(t), out = raw.map(() => '0');
  L.read(t, { today: D.today(), base, cats: M.CATS, work: [540, 1080] }).forEach((x) => {
    x.more.forEach((k) => { out[k] = '3 ' + (x.at + 1); });
    out[x.at] = x.day !== null ? '2 ' + D.str(x.day) : '1 ' + (x.on ? '+' : '-') + (x.r.title ? ' ' : '? ') + text(M.normalize({ ...x.r, title: x.r.title || M.CATS.find((c) => c.id === x.r.cat).name }));
  });
  return out.join('\n');
};
const many = texts.map((t, i) => { const base = D.today() + (i % 3 ? 0 : 6); return { text: t, base: D.str(base), want: t ? linesOf(t, base) : '' }; });      // 빈 글: 매크로에는 한 줄도 없는 것으로 간다

/* ── 되풀이 · 차례 · 놓는 자리 ── */
clock('2026-12-30', 9, 0);
const items = [], today = D.today();
for (let i = 0; i < 260; i++) {
  const n = today + int(-420, 120), todo = rnd() < .25, all = rnd() < .25, a = int(0, 47) * 30, len = pick([15, 30, 60, 60, 90, 120, 240, 600, 1500]), rep = rnd() < .45 ? pick(REP.slice(1)) : '';
  const raw = { id: 'i' + (i + 1), kind: todo ? 'todo' : 'event', title: '일정 ' + (i + 1), cat: pick(['meet', 'work', 'trip', 'edu', 'off', 'etc']), allDay: all, date: D.str(n), start: todo && rnd() < .5 || all ? '' : D.toHM(a), endDate: D.str(all ? n + int(0, 9) : n + Math.floor((a + len) / 1440)), end: all ? '' : D.toHM(a + len),
    repeat: rep, days: rep === 'week' || rep === 'week2' ? [0, 1, 2, 3, 4, 5, 6].filter(() => rnd() < .35) : [], until: rep && rnd() < .4 ? D.str(n + int(5, 500)) : '', place: '', memo: rnd() < .1 ? '첫 줄\n둘째 줄 ' : '', createdAt: i + 1, updatedAt: 1 };
  const it = M.normalize(raw);
  if (rep) { const s = M.starts(it, n, n + 200); it.skip = M.dates(s.filter(() => rnd() < .08).map(D.str)); }
  if (todo) it.done = M.dates((rep ? M.starts(it, n, n + 200).filter(() => rnd() < .4) : rnd() < .4 ? [n] : []).map(D.str));
  items.push(M.normalize(it));
}
function days(from, to) {
  const lo = D.num(from), hi = D.num(to), oc = M.occurrences(items, lo, hi), out = [];
  oc.forEach((o) => out.push(`o ${o.id} ${D.str(o.s)} ${D.str(o.e)} ${o.sm} ${o.em} ${o.bar ? 'b' : '-'}${o.done ? 'd' : '-'}`));
  for (let n = lo; n <= hi; n += 7) M.lanes(oc, n, 7).forEach((x) => out.push(`l ${x.o.id} ${x.a} ${x.b} ${x.lane} ${x.head ? 'h' : '-'}${x.tail ? 't' : '-'}`));
  for (let n = lo; n <= hi; n++) { out.push(`m ${D.str(n)} ${M.booked(oc, n)}`); M.columns(oc, n).forEach((g) => out.push(`c ${g.o.id} ${g.a} ${g.b} ${g.col} ${g.cols} ${g.wide}`)); }
  return out;
}
const spans = [['2026-11-29', '2027-01-09'], ['2026-02-01', '2026-03-07'], ['2027-02-28', '2027-04-03'], ['2028-02-20', '2028-03-11']];

/* ── 고치기 · 지우기 ── 되풀이하는 일정의 한 날을 골라 고친 뒤의 모습 */
const edits = [];
for (const it of items.slice(0, 200)) {
  const s = M.starts(it, D.num(it.date), D.num(it.date) + 120); if (!s.length) continue;
  const on = D.str(pick(s)), scope = pick(['one', 'next', 'all']), next = M.clone(it), move = pick([0, 0, 1, -2, 7]), span = D.num(it.endDate) - D.num(it.date);
  next.date = D.str(D.num(on) + move); next.endDate = D.str(D.num(on) + move + span); next.title = '고친 ' + it.title; if (rnd() < .2) next.repeat = ''; if (rnd() < .15) next.kind = it.kind === 'todo' ? 'event' : 'todo';
  const kind = pick(['save', 'save', 'drop', 'tick']);
  const c = kind === 'save' ? M.save(it, on, M.normalize(next), scope) : kind === 'drop' ? M.remove(it, on, scope) : { put: [M.normalize(M.toggleDone(it, on))], del: [] };
  if (kind === 'tick' && it.kind !== 'todo') continue;
  edits.push({ kind, scope: ['one', 'next', 'all'].indexOf(scope), on, item: text(it), next: text(M.normalize(next)), want: c.put.map((x) => text(x)) });
}

/* ── 날짜 ── */
const dates = [];
for (let n = D.make(2024, 12, 20); n <= D.make(2032, 1, 10); n++) { const e = serial(n); dates.push(`${e} ${D.dow(n)} ${D.weekNo(n).w} ${D.str(D.addMonths(n, 1))} ${D.str(D.addMonths(n, -13))} ${D.holiday(n)}`); if (e % 3 === 0) n += 2; }

/* ── 미루기 ── */
const later = {};
for (const now of ['2026-12-30', '2027-01-01', '2027-02-05', '2027-02-28']) {
  clock(now, 9, 0); const t = D.today();
  later[now] = { now: serial(t) + .375, want: Array.from({ length: 80 }, (_, i) => { const n = t - 20 + i; return D.str(n) + M.later(n, t).map((x) => ' ' + D.str(x.day) + ' ' + x.label).join(''); }) };
}

/* ── 파일 ── */
clock('2026-12-30', 9, 0);
const cats = M.CATS.slice(), stampAt = (i) => new Date(2026, 11, 1, 8, i % 60, i % 50).getTime();
const kept = items.slice(0, 120).map((it, i) => ({ ...it, updatedAt: stampAt(i), createdAt: i + 1, title: i % 9 === 0 ? '=합계 "' + i + '", 확인' : it.title, place: i % 7 === 0 ? '본사, 12층' : '' }));
const csv = F.write(kept, cats);

const out = { read, many, items: items.map((it) => text(it)), itemsWant: items.map((it) => text(it, '|' + (it.repeat ? M.repeatText(it) : ''))), spans: spans.map(([a, b]) => ({ a, b, want: days(a, b) })), edits, dates, later, now: serial(today) + .375,
  sample: globalThis.CalSample.make(today).map((it) => text(it)), csv, csvItems: kept.map((it) => text(it)) };
fs.writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`문장 ${Object.values(read).reduce((a, r) => a + r.lines.length, 0)} · 여러 줄 ${many.length} · 일정 ${items.length} · 고치기 ${edits.length} · 날짜 ${dates.length}`);
