/* CalParse — 한 줄로 적은 일정을 읽는다
   '내일 오후 3시 주간 회의 1시간' · '금요일까지 보고서 제출' · '매주 월요일 10시 팀 회의' · '1/5~1/7 부산 출장' · '2-4시 고객사 미팅 @본사 12층'
   ① 날짜 · 시각 · 길이를 표시(⟦D날번호⟧ ⟦T분⟧ ⟦L분⟧ ⟦S날수⟧)로 바꾸고 ② '~ · 부터 · 까지'로 이어진 것을 묶고 ③ 남은 글이 제목이 된다.
   오전 · 오후를 안 적은 1~6시는 오후로 읽는다 (일하는 시간). */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel;
  var W = '[월화수목금토일]', AP = '오전|오후|아침|저녁|밤|새벽|낮|점심|[aApP]\\.?[mM]\\.?';
  var TO = '\\s*(?:~|-|부터|에서)\\s*';                                                         /* A부터 B까지를 잇는 말 */
  var TAIL = '(?:에는|에|쯤|경|부로)?(?=\\s|$|[,~\\-)⟦]|까지|부터|에서)';                        /* '3시에' '3시쯤'의 뒤붙이도 함께 떼어 낸다 */
  var HAN = { 한: 1, 두: 2, 세: 3, 네: 4, 일: 1, 이: 2, 삼: 3 };

  /* 말 → 분류. 앞에 있는 것이 이긴다 */
  var WORDS = [
    ['off', /휴가|연차|반차|월차|휴무|병가|대휴|공가|휴직/],
    ['trip', /출장|외근|방문|출국|귀국|답사/],
    ['edu', /교육|세미나|강의|연수|워크[숍샵]|컨퍼런스|콘퍼런스|학회|훈련/],
    ['meet', /회의(?!실|록)|미팅|면담|1:1|스탠드업|브리핑|킥오프|간담회|인터뷰|면접|리뷰|보고회|발표회|콜(?=\s|$)/],
    ['etc', /회식|점심|저녁|약속|경조사|결혼|돌잔치|병원|검진/]
  ];

  function dowOf(c) { return D.DOW.indexOf(c); }
  function isWeekWord(s) { return /^(?:다음|담|차)$/.test(s) ? 1 : /^다다음$/.test(s) ? 2 : /^(?:지난|저번)$/.test(s) ? -1 : 0; }

  /* ctx = { today:오늘, base:날짜를 안 적었을 때 쓸 날(고른 날), cats:[분류], work:[시작 분, 끝 분] } */
  function read(text, ctx) {
    var today = ctx.today === undefined ? D.today() : ctx.today, base = ctx.base === undefined ? today : ctx.base, work = ctx.work || [540, 1080];
    var s = ' ' + String(text || '').normalize('NFC').replace(/[\r\n\t]+/g, ' ').replace(/[〜～∼˜]/g, '~').replace(/[–—−]/g, '-').replace(/：/g, ':').replace(/[⟦⟧]/g, '').slice(0, 300) + ' ';
    var P = D.parts(today), mon = D.weekStart(today, 1);
    var r = { title: '', kind: 'event', allDay: true, date: '', start: '', endDate: '', end: '', repeat: '', days: [], until: '', cat: '', place: '', has: { date: false, time: false, repeat: false, place: false } };

    function swap(re, fn) { s = s.replace(new RegExp(re, 'g'), function () { var out = fn.apply(null, arguments); return out === null ? arguments[0] : out; }); }
    function day(n) { return '⟦D' + n + '⟧'; }
    /* 해를 안 적은 날짜 — 지난 지 두 달이 넘었으면 내년으로 (12월에 '1/5'라고 적으면 내년 1월) */
    function near(m, d) {
      if (m < 1 || m > 12 || d < 1 || d > D.daysIn(P.y, m) && !(m === 2 && d === 29)) return null;
      var n = D.make(P.y, m, d);
      if (n < today - 60) n = D.make(P.y + 1, m, d); else if (n > today + 305) n = D.make(P.y - 1, m, d);
      return n;
    }
    function full(y, m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= D.daysIn(y, m) ? D.make(y, m, d) : null; }
    function put(n, tail) { return n === null ? null : day(n) + (tail || ''); }

    /* ── 되풀이 ── */
    var list = '((?:' + W + '(?:\\s*[,·/]?\\s*))+)(?:요일|욜)?(?=\\s|$|\\d|마다|에)(?:마다|에)?';
    function week(kind) { return function (all, a) { r.repeat = kind; r.days = a.replace(/[^월화수목금토일]/g, '').split('').map(dowOf); return ' '; }; }
    swap('(?:격주|2\\s*주\\s*(?:마다|에\\s*한\\s*번))\\s*' + list, week('week2'));
    if (!r.repeat) swap('매주\\s*' + list, week('week'));
    if (!r.repeat) swap('(?:매\\s*)?(?:평일|주중)\\s*(?:마다|매일)|매\\s*평일', function () { r.repeat = 'weekday'; return ' '; });
    if (!r.repeat) swap('(?:^|\\s)((?:' + W + '[,·/]?)+)(?:요일|욜)?마다', week('week'));
    if (!r.repeat) swap('매일|날마다', function () { r.repeat = 'day'; return ' '; });
    if (!r.repeat) swap('(격주|매주)(?:마다)?(?=\\s)', function (all, a) { r.repeat = a === '격주' ? 'week2' : 'week'; return ' '; });
    if (!r.repeat) swap('(?:매월|매달|월례(?=\\s*\\d))\\s*(?:(\\d{1,2})\\s*일|(말일?)|(첫|첫째|둘째|셋째|넷째|다섯째|마지막)\\s*(?:주\\s*)?(' + W + ')요일)?' + '(?:마다|에)?', function (all, d, end, nth, w) {
      if (d && (+d < 1 || +d > 31)) return null;                                               /* '매월 45일' — 없는 날이면 글 그대로 둔다 */
      var first = D.monthStart(today), n;
      r.repeat = 'month';
      if (end || +d > 28) {                                                                    /* 29~31일이 없는 달은 말일로 — 31일이 있는 달에서 시작해야 뜻이 남는다 */
        n = first; while (D.daysIn(D.parts(n).y, D.parts(n).m) < (end ? 31 : +d) || n + (end ? 31 : +d) - 1 < today) n = D.addMonths(n, 1);
        return day(n + (end ? 31 : +d) - 1) + ' ';
      }
      if (d) { n = first + +d - 1; if (n < today) n = D.addMonths(n, 1); return day(n) + ' '; }
      if (nth) {
        r.repeat = 'nth';
        var k = { 첫: 0, 첫째: 0, 둘째: 1, 셋째: 2, 넷째: 3, 다섯째: 4, 마지막: 4 }[nth];
        for (;; first = D.addMonths(first, 1)) {
          n = first + (dowOf(w) - D.dow(first) + 7) % 7 + k * 7;
          if (k === 4 && D.parts(n).m !== D.parts(first).m) continue;                          /* 다섯째가 있는 달에서 시작해야 '마지막'이 된다 */
          if (n >= today) return day(n) + ' ';
        }
      }
      return ' ';
    });
    if (!r.repeat) swap('(?:매년|해마다)', function () { r.repeat = 'year'; return ' '; });
    r.has.repeat = !!r.repeat;

    /* ── 날짜 ── */
    swap('(\\d{4})\\s*(?:[-./]|년)\\s*(\\d{1,2})\\s*(?:[-./]|월)\\s*(\\d{1,2})(?!\\d)\\s*일?' , function (all, y, m, d) { return put(full(+y, +m, +d)); });
    swap('([^\\d.:/-])(\\d{2})([-./])(\\d{1,2})\\3(\\d{1,2})(?![\\d:])', function (all, pre, y, x, m, d) { var n = full(2000 + +y, +m, +d); return n === null ? null : pre + day(n); });
    swap('(내년|올해)?\\s*(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일', function (all, y, m, d) { return put(y ? full(P.y + (y === '내년' ? 1 : 0), +m, +d) : near(+m, +d)); });
    swap('(\\d{1,2})\\s*월\\s*말일?(?![가-힣])', function (all, m) { if (+m < 1 || +m > 12) return null; var n = near(+m, 28); return day(D.addMonths(D.monthStart(n), 1) - 1); });
    swap('(다음|담|내|이번|이|지난)\\s*달\\s*(?:(\\d{1,2})\\s*일|(말일?))', function (all, a, d, end) {
      var first = D.addMonths(D.monthStart(today), a === '지난' ? -1 : /이/.test(a) ? 0 : 1), last = D.addMonths(first, 1) - 1;
      return end ? day(last) : +d >= 1 && first + +d - 1 <= last ? day(first + +d - 1) : null;
    });
    swap('([^\\d/])(\\d{1,2})/(\\d{1,2})(?![\\d/])', function (all, pre, m, d) { var n = near(+m, +d); return n === null ? null : pre + day(n); });
    swap('^(\\s*)(\\d{1,2})\\.\\s?(\\d{1,2})\\.?(?=\\s|[(~-])(?!\\s*(?:시|분|배|%))', function (all, pre, m, d) { var n = near(+m, +d); return n === null ? null : pre + day(n); });
    swap('(\\s)(\\d{1,2})\\.(\\d{1,2})\\.?(?=\\s*$|\\(|까지|부터|\\s*~\\s*\\d)', function (all, pre, m, d) { var n = near(+m, +d); return n === null ? null : pre + day(n); });
    swap('(⟦D-?\\d+⟧)\\s*(?:\\(\\s*' + W + '(?:요일)?\\s*\\)|' + W + '(?:요일|욜))', function (all, t) { return t; });      /* 날짜 뒤의 요일은 덧붙인 말 */
    swap('내일\\s*모레|글피|모레|오늘|금일|내일|명일|익일|어제|그저께|그제', function (t) {
      return day(today + (/모레/.test(t) ? 2 : t === '글피' ? 3 : /^(?:내일|명일|익일)$/.test(t) ? 1 : t === '어제' ? -1 : /^그/.test(t) ? -2 : 0));
    });
    swap('(\\d{1,3}|일|이|삼|한|두|세|네)\\s*(영업일|주일|주|달|개월|일)\\s*(?:뒤|후)(?:에)?|보름\\s*(?:뒤|후)', function (all, a, u) {
      if (!u) return day(today + 15);
      var k = HAN[a] || +a; if (!k) return null;
      return day(u === '영업일' ? D.workday(today, k) : /주/.test(u) ? today + k * 7 : u === '일' ? today + k : D.addMonths(today, k));
    });
    swap('(지난|저번|이번|금|다음|담|차|다다음)\\s*주\\s*(' + W + ')(?:(?:요일|욜)?' + TO + '(' + W + ')(?:요일|욜|(?![가-힣]))|요일|욜|(?![가-힣]))', function (all, a, w, w2) {
      var m0 = mon + isWeekWord(a) * 7, n = m0 + (dowOf(w) + 6) % 7;
      return day(n) + (w2 ? '~' + day(m0 + (dowOf(w2) + 6) % 7) : '');
    });
    swap('(이번|금|다음|담|차|다다음)?\\s*주말(?![가-힣]|\\s*(?:근무|특근))', function (all, a) { return ' ' + day(mon + isWeekWord(a || '') * 7 + 5); });
    swap('(이번|금|다음|담|차|다다음)\\s*주\\s*(?:(까지)|(?:내|중|안)(?:으로|로|에)?(?=\\s))', function (all, a) { return day(mon + isWeekWord(a) * 7 + 4) + '까지'; });
    swap('(다음|담|차|다다음)\\s*주(?:에)?(?![가-힣])', function (all, a) { return day(mon + isWeekWord(a) * 7); });
    swap('(?:이번\\s*)?월말|이달\\s*말|(\\s)말일', function (all, sp) { return (sp || '') + day(D.addMonths(D.monthStart(today), 1) - 1); });
    /* 요일만 — 오늘이거나 가장 가까운 앞날 */
    function next(w) { return today + (dowOf(w) - D.dow(today) + 7) % 7; }
    swap('(\\s)(' + W + ')(?:요일|욜)?\\s*[~-]\\s*(' + W + ')(?:요일|욜)?(?![가-힣])', function (all, sp, a, b) { var n = next(a); return sp + day(n) + '~' + day(n + (dowOf(b) - dowOf(a) + 7) % 7); });
    var bare = false;
    swap('(' + W + ')(?:요일|욜)', function (all, w) { bare = true; return day(next(w)); });
    swap('(\\d{1,2})\\s*박\\s*(\\d{1,2})\\s*일|(\\d{1,2})\\s*일\\s*(?:간|동안)', function (all, a, b, c) { return '⟦S' + (b || c) + '⟧'; });
    swap('(⟦D(-?\\d+)⟧' + TO + ')(\\d{1,2})\\s*일?(?=까지|\\s|$)(?!\\s*(?:시|분|:|월|층|호|명|건|개))', function (all, head, n, d) {      /* 1/5~7 · 5일부터 7일 */
      var a = +n, p = D.parts(a), b = full(p.y, p.m, +d); if (b !== null && b < a) b = D.addMonths(b, 1);
      return b === null ? null : head + day(b);
    });
    swap('([^\\d⟦DTLS])(\\d{1,2})\\s*일(?=\\s|$|[,~\\-(]|에|까지|부터|오전|오후)(?!\\s*(?:간|차|동안|뒤|후|전|째))', function (all, pre, d) {
      if (+d < 1 || +d > 31) return null;
      var n = D.monthStart(today) + +d - 1, q = D.parts(today);
      if (n < today || +d > D.daysIn(q.y, q.m)) { var f = D.addMonths(D.monthStart(today), 1); while (D.daysIn(D.parts(f).y, D.parts(f).m) < +d) f = D.addMonths(f, 1); n = f + +d - 1; }
      return pre + day(n);
    });
    swap('(⟦D-?\\d+⟧' + TO + ')(\\d{1,2})\\s*일?(?=까지|\\s|$)(?!\\s*(?:시|분|:|월|층|호|명|건|개))', function (all, head, d) {
      var a = +/D(-?\d+)/.exec(head)[1], p = D.parts(a), b = full(p.y, p.m, +d); if (b !== null && b < a) b = D.addMonths(b, 1);
      return b === null ? null : head + day(b);
    });

    /* ── 시각 · 길이 ── 표시 = ⟦T분x⟧ (x: a 오전 · p 오후 · ? 안 적음 · = 24시간제) */
    function time(ap, h, m, colon) {
      h = +h; m = +m || 0; if (h > 24 || m > 59) return null;
      var k = !ap ? (h > 12 || h === 0 || (colon && /^0/.test(colon)) ? '=' : '?') : /오전|아침|새벽|[aA]/.test(ap) ? 'a' : 'p';
      if (k === 'p' && h < 12) h += /밤|새벽/.test(ap) && h < 5 ? 0 : 12;
      if (k === 'a' && h === 12) h = 0;
      return '⟦T' + (h * 60 + m) + (h > 12 && k === '?' ? '=' : k) + '⟧';
    }
    swap('(\\d{1,2})\\s*시간\\s*(?:뒤|후)(?:에)?|(\\d{1,3})\\s*분\\s*(?:뒤|후)(?:에)?', function (all, h, m) {
      var t = D.nowMin() + (h ? +h * 60 : +m), d = Math.floor(t / 1440); t = Math.ceil((t % 1440) / 5) * 5;
      return day(today + d) + ' ⟦T' + t + '=⟧';
    });
    swap('(\\d+(?:\\.\\d)?)\\s*시간(?:\\s*(\\d{1,2})\\s*분|\\s*(반))?(?:\\s*(?:동안|짜리|정도)|간)?(?=\\s|$|[,)])|(한|두|세|네)\\s*시간(?:\\s*(반))?(?:\\s*(?:동안|짜리|정도))?(?=\\s|$|[,)])', function (all, h, m, half, han, half2) {
      return '⟦L' + Math.round((han ? HAN[han] : +h) * 60 + (+m || 0) + (half || half2 ? 30 : 0)) + '⟧';
    });
    swap('(' + AP + ')?\\s*(\\d{1,2}):(\\d{2})(?!\\d)' + TAIL, function (all, ap, h, m) { var t = time(ap, h, m, h); return t && ' ' + t; });                 /* 먼저 — '15:00~5시'의 00을 0시로 읽지 않게 */
    swap('(' + AP + ')?\\s*(\\d{1,2})\\s*[~-]\\s*(' + AP + ')?\\s*(\\d{1,2})\\s*시(?!간)\\s*(반|(\\d{1,2})\\s*분)?' + TAIL, function (all, ap, a, ap2, b, half, m) {
      var x = time(ap, a), y = time(ap2, b, half === '반' ? 30 : m); return x && y ? ' ' + x + '~' + y : null;
    });
    swap('(' + AP + ')?\\s*(\\d{1,2})\\s*시(?!간)\\s*(?:(\\d{1,2})\\s*분|(반))?' + TAIL, function (all, ap, h, m, half) { var t = time(ap, h, half ? 30 : m); return t && ' ' + t; });
    swap('(정오|자정)' + TAIL, function (all, t) { return t === '정오' ? '⟦T720=⟧' : '⟦T1440=⟧'; });
    swap('(\\d{1,3})\\s*분(?:\\s*(?:동안|짜리|정도)|간)?(?=\\s|$|[,)])', function (all, m) { return '⟦L' + m + '⟧'; });

    /* ── 묶기 ── */
    var from = null, to = null, upto = false, m, late = /저녁|회식|석식|모임|야간/.test(s);
    s = s.replace(/(⟦D-?\d+⟧)에(?=\s)/g, '$1 ');
    if ((m = new RegExp('⟦D(-?\\d+)⟧' + TO + '⟦D(-?\\d+)⟧(?:까지)?').exec(s))) { from = +m[1]; to = +m[2]; if (to < from && bare) to += 7; cut(m); }
    else if (r.repeat && (m = /⟦D(-?\d+)⟧\s*까지/.exec(s))) { r.until = +m[1]; cut(m); if ((m = /⟦D(-?\d+)⟧(?:부터)?/.exec(s))) { from = +m[1]; cut(m); } }
    else if ((m = /⟦D(-?\d+)⟧(\s*까지)?/.exec(s))) { from = +m[1]; upto = !!m[2]; cut(m); if (/^\s*부터/.test(s.slice(m.index))) s = s.slice(0, m.index) + s.slice(m.index).replace(/^\s*부터/, ' '); }
    function cut(x) { s = s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length); }
    if ((m = /⟦S(\d+)⟧/.exec(s))) { cut(m); if (to === null && +m[1] >= 1) to = (from === null ? base : from) + +m[1] - 1; }

    var a = null, b = null, len = 0, dueTime = false;
    function first(t, k) { if (k !== '?') return t; var h = Math.floor(t / 60); return (h >= 1 && h <= 6) || (h === 7 && late) ? t + 720 : t; }
    if ((m = new RegExp('⟦T(\\d+)(.)⟧' + TO + '⟦T(\\d+)(.)⟧(?:\\s*(?:까지|사이))?').exec(s))) {
      a = first(+m[1], m[2]); b = +m[3];
      if (m[2] === '?' && m[4] === 'p' && a > b) a -= 720;
      while (b <= a) b += m[4] === '?' ? 720 : 1440;                                           /* 10시~2시는 오후 2시, 밤 10시~2시는 다음 날 새벽 2시 */
      cut(m);
    } else if ((m = /⟦T(\d+)(.)⟧(\s*까지)?/.exec(s))) { a = first(+m[1], m[2]); dueTime = !!m[3]; cut(m); s = s.replace(/^(\s*)부터(?=\s)/, '$1'); }
    if ((m = /⟦L(\d+)⟧/.exec(s))) { len = +m[1]; cut(m); }
    s = s.replace(/⟦[DTLS][^⟧]*⟧(?:까지|부터|에서)?/g, ' ');                                   /* 두 번째로 적은 날짜 · 시각은 쓰지 않는다 */

    /* ── 장소 ── '@본사 12층' · '본사 12층에서 …' */
    if ((m = /\s@\s*([^,]+?)(?=,|\s*$)/.exec(s))) { r.place = tidy(m[1]); cut(m); }
    else if ((m = /^\s*((?:\S+\s+){0,2}\S+)에서\s+(?=\S)/.exec(s))) { r.place = tidy(m[1]); cut(m); }
    else if ((m = /\s((?:\S+\s+)?\d+\s*(?:층|호|호실)|(?:\d+층\s+)?\S*회의실|\S+)에서\s*$/.exec(s))) { r.place = tidy(m[1]); cut(m); }
    r.has.place = !!r.place;

    /* ── 무엇인지 ── */
    s = s.replace(/^\s*(?:할\s?일|to-?do)\s*[:：]?\s*/i, function () { r.kind = 'todo'; return ' '; });
    r.title = tidy(s);
    r.cat = guess(r.title, ctx.cats || M.CATS);
    var away = r.cat === 'off' || r.cat === 'trip';
    if (upto && away && to === null) { to = from; from = base; upto = false; }                 /* '금요일까지 휴가' = 오늘부터 금요일까지 */
    if (b === null && !len && to === null && (upto || dueTime || /마감|제출|기한|납기|데드라인/.test(r.title))) r.kind = 'todo';
    if ((m = /(오전|오후)\s*반차/.exec(r.title)) && a === null) { a = m[1] === '오전' ? work[0] : work[1] - 240; b = a + 240; }

    r.has.date = from !== null || to !== null; r.has.time = a !== null;
    if (from === null) from = r.repeat && r.days.length ? firstOf(r.days, base) : base;
    else if (bare && a !== null && from === today && a <= D.nowMin() && !r.repeat) { from += 7; if (to !== null) to += 7; }      /* 오늘 요일인데 시각이 지났으면 다음 주 */
    if (r.repeat && !r.days.length && /^week2?$/.test(r.repeat)) r.days = [D.dow(from)];
    if (r.repeat === 'weekday') from = D.workday(from, 0);
    if (r.until && r.until < from) r.until = '';
    if (r.until) r.until = D.str(r.until);
    r.date = D.str(from); r.endDate = D.str(to !== null && to >= from ? to : from);
    if (a !== null && r.kind === 'todo') { r.allDay = false; r.start = D.toHM(a); r.endDate = r.date; }
    else if (a !== null) {
      if (b === null) b = a + (len || 60);
      var over = Math.floor(b / 1440);
      r.allDay = false; r.start = D.toHM(a); r.end = D.toHM(b);
      if (r.endDate === r.date && over) r.endDate = D.str(from + over);
    } else if (r.kind === 'todo') r.endDate = r.date;
    r.found = r.has.date || r.has.time || r.has.repeat || r.has.place || r.kind === 'todo';
    return r;
  }
  function firstOf(days, n) { while (days.indexOf(D.dow(n)) < 0) n += 1; return n; }

  function tidy(t) {
    return t.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/^(?:[\s,.;:~·|\/-]|(?:에|까지|부터)(?=\s))+/, '').replace(/[\s,;:~·|\/@-]+$/, '').trim().slice(0, 100);
  }
  /* 제목에서 분류를 짐작 — 분류의 이름이 그대로 있으면 그것 먼저, 그중에서도 직접 지은 이름 먼저 */
  function guess(title, cats) {
    var ids = cats.map(function (c) { return c.id; }), i;
    var named = cats.filter(function (c) { return c.name.length > 1 && title.indexOf(c.name) >= 0 && !(c.id === 'meet' && /회의(?:실|록)/.test(title)); });
    var own = named.filter(function (c) { return !M.CATS.some(function (d) { return d.id === c.id && d.name === c.name; }); });
    if (named.length) return (own[0] || named[0]).id;
    for (i = 0; i < WORDS.length; i++) if (WORDS[i][1].test(title) && ids.indexOf(WORDS[i][0]) >= 0) return WORDS[i][0];
    return ids.indexOf('work') >= 0 ? 'work' : ids[0] || 'etc';
  }

  root.CalParse = { read: read, guess: guess };
})(typeof window !== 'undefined' ? window : globalThis);
