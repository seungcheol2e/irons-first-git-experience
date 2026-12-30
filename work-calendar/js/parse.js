/* CalParse — 한 줄로 적은 일정을 읽는다
   '내일 오후 3시 주간 회의 1시간' · '금요일까지 보고서 제출' · '매주 월요일 10시 팀 회의' · '1/5~1/7 부산 출장' · '2-4시 고객사 미팅 @본사 12층'
   ① 날짜 · 시각 · 길이를 표시(⟦D날번호⟧ ⟦R되풀이하는 날⟧ ⟦T분⟧ ⟦L분⟧ ⟦S날수⟧)로 바꾸고 ② '~ · 부터 · 까지'로 이어진 것을 묶고 ③ 남은 글이 제목이 된다.
   오전 · 오후를 안 적은 1~6시는 오후로 읽는다 (일하는 시간). */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel;
  var W = '[월화수목금토일]', AP = '오전|오후|아침|저녁|밤|새벽|낮|점심|[aApP]\\.?[mM]\\.?';
  var TO = '\\s*(?:~|-|부터|에서)\\s*';                                                         /* A부터 B까지를 잇는 말 */
  var TAIL = '(?:에는|에|쯤에?|경에?|부로|로)?(?=\\s|$|[,~\\-)⟦]|까지|부터|에서)';                        /* '3시에' '3시쯤'의 뒤붙이도 함께 떼어 낸다 */
  var HAN = { 한: 1, 두: 2, 세: 3, 네: 4, 일: 1, 이: 2, 삼: 3 };
  var HOURS = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두'];
  var SPAN = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 열흘: 10, 보름: 15 };
  var CUT = '(?=\\s|[^가-힣]|까지|부터|에\\s)';                                                   /* 낱말이 여기서 끝난다 — '5일 후'와 '5일 후속 회의'를 가른다 */
  var LONG = '(?:간|차|동안|뒤|후|전|째|소요|정도|이내)(?:\\s|까지|부터|에)';                        /* '5일 동안' '3일 전' — 며칠째가 아니라 며칠 동안 */
  var ONE = W + '(?:요일|욜)?', NTH = '첫|첫째|둘째|셋째|넷째|다섯째|마지막|[1-5]\\s*(?:번째|째)', EVERY2 = '2\\s*주\\s*(?:마다|에\\s*한\\s*번|간격으로)';
  /* 요일 여럿 — '월~금' · '월요일부터 금요일까지' | '월수금' · '월, 수' | '월요일' · '월요일, 수요일' · '월요일과 목요일' */
  var DAYS = '(' + ONE + '\\s*(?:~|-|부터)\\s*' + ONE + '(?:까지)?|' + W + '(?:\\s*[,·/]?\\s*' + W + ')+(?:요일|욜)?|' + ONE + '(?:(?:\\s*[,·/&]\\s*|\\s+|\\s*및\\s*|(?:과|와|하고)\\s*)' + W + '(?:요일|욜))*)';
  var AFTER = '(?=\\s|$|\\d|마다|에|까지)(마다|에는|에|까지)?';
  var AWAY = /(?:휴가|연차|휴무|병가|대휴|공가|휴직|출장|외근|파견|답사)$/;                           /* '금요일까지 휴가' — '출장 보고서'는 아니다 */
  var DUE = /(?:마감|제출|기한|납기|데드라인)(?:하기|일|일자)?$/;
  var NOPLACE = /(?:회의|미팅|면담|교육|세미나|행사|통화|메일|문서|자료|파일|시스템)$/;                  /* '회의에서 나온 의견' */

  /* 말 → 분류. 앞에 있는 것이 이긴다 */
  var WORDS = [
    ['off', /휴가|연차|반차|월차|휴무|병가|대휴|공가|휴직/],
    ['trip', /출장|외근|방문|출국|귀국|답사/],
    ['edu', /교육|세미나|강의|연수|워크[숍샵]|컨퍼런스|콘퍼런스|학회|훈련/],
    ['meet', /회의(?!실|록)|미팅|면담|1:1|스탠드업|브리핑|킥오프|간담회|인터뷰|면접|리뷰|보고회|발표회|콜(?=\s|$)/],
    ['etc', /회식|점심|저녁|약속|경조사|결혼|돌잔치|병원|검진/]
  ];

  function dowOf(c) { return D.DOW.indexOf(c); }
  function daysOf(s) {
    var l = s.replace(/요일|욜/g, ''), a = l.replace(/[^월화수목금토일]/g, '').split('').map(dowOf), d = a[0], out;
    if (/[~-]|부터/.test(l)) { for (a = [a[1]]; d !== a[0]; d = (d + 1) % 7) a.push(d); }     /* 월~금 */
    out = [0, 1, 2, 3, 4, 5, 6].filter(function (x) { return a.indexOf(x) >= 0; });
    return out.length === a.length ? out : null;                                               /* '일일 보고' */
  }
  function nth(s) { return s === '마지막' ? 4 : /^\d/.test(s) ? parseInt(s, 10) - 1 : { 첫: 0, 첫째: 0, 둘째: 1, 셋째: 2, 넷째: 3, 다섯째: 4 }[s]; }
  function isWeekWord(s) { return /^(?:다음|담|차)$/.test(s) ? 1 : /^다다음$/.test(s) ? 2 : /^(?:지난|저번)$/.test(s) ? -1 : 0; }

  /* 빈칸은 하나로, 모양만 다른 물결 · 줄표 · 쌍점은 한 가지로 */
  function plain(text) { return String(text || '').normalize('NFC').replace(/\s+/g, ' ').replace(/[〜～∼˜]/g, '~').replace(/[–—−]/g, '-').replace(/：/g, ':').replace(/[⟦⟧]/g, ''); }

  /* ctx = { today:오늘(또는 오늘로 여길 날), base:날짜를 안 적었을 때 쓸 날(고른 날), cats:[분류], work:[시작 분, 끝 분] } */
  function read(text, ctx) {
    var today = ctx.today === undefined ? D.today() : ctx.today, base = ctx.base === undefined ? today : ctx.base, work = ctx.work || [540, 1080];
    var s = ' ' + plain(text).slice(0, 300) + ' ';
    var P = D.parts(today), mon = D.weekStart(today, 1);
    var r = { title: '', kind: 'event', allDay: true, date: '', start: '', endDate: '', end: '', repeat: '', days: [], until: '', cat: '', place: '', has: { date: false, time: false, repeat: false, place: false } };

    function swap(re, fn) { s = s.replace(new RegExp(re, 'g'), function () { var out = fn.apply(null, arguments); return out === null ? arguments[0] : out; }); }
    function day(n) { return '⟦D' + n + '⟧'; }
    /* 해를 안 적은 날짜 — 지난 지 두 달이 넘었으면 내년으로 (12월에 '1/5'라고 적으면 내년 1월) */
    function near(m, d) {
      if (m < 1 || m > 12 || d < 1 || d > 31) return null;
      var n = D.make(P.y, m, d);
      return full(n < today - 60 ? P.y + 1 : n > today + 305 ? P.y - 1 : P.y, m, d);            /* 그 해에 없는 날(2/30, 평년의 2/29)이면 null */
    }
    function full(y, m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= D.daysIn(y, m) ? D.make(y, m, d) : null; }
    function put(n, tail) { return n === null ? null : day(n) + (tail || ''); }

    /* ── 다듬기 ── 같은 뜻의 다른 말을 한 가지로 */
    swap('([^\\d/.:])(\\d{1,2})(:\\d{2})?\\s*([aApP])\\.?[mM]\\.?(?![a-zA-Z]|\\s*\\d)', function (all, pre, h, m, ap) { return pre + ap + 'm ' + h + (m || '시'); });      /* 2:30 PM → pm 2:30 */
    swap('(\\s|[~-]|오전|오후|아침|저녁|밤|새벽|낮)(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열한|열두|열)\\s*시(?=\\s|$|반|에|까지|부터|쯤|경|[~-])', function (all, pre, h) { return pre + (HOURS.indexOf(h) + 1) + '시'; });
    swap('(\\s)(?:내주|익주)(?=\\s|' + W + '|까지|부터|에|내|중)', function (all, sp) { return sp + '다음주'; });
    swap('(\\s)낼(?=\\s|모레)', function (all, sp) { return sp + '내일'; });
    swap('까지(?:는|만)(?=\\s)', function () { return '까지'; });
    swap('(\\s)(?:장소|위치)\\s*:\\s*', function (all, sp) { return sp + '@'; });                /* '일시: 1/15 14:00 장소: 대강당' */
    swap('([가-힣)])@', function (all, pre) { return pre + ' @'; });
    swap('(?:\\s*\\(|\\s[/|])\\s*(?![^()]*\\d\\s*(?:시|분|월|일))([^(),:~/|]*(?:\\d\\s*(?:층|호|호실)|회의실|강당|센터|본관|별관|사옥|세미나실|교육장))\\s*\\)?(?=\\s*$)', function (all, x) { return ' @' + x; });      /* 주간 회의 (본사 12층) · 주간 회의 / 대회의실 */
    swap('([^\\d/.:-])(\\d{1,2})\\s*[~-]\\s*(\\d{1,2})\\s*일(?=\\s|[,(:]|까지|에|오전|오후)(?!\\s*' + LONG + ')', function (all, pre, x, y) { return pre + x + '일~' + y + '일'; });      /* 1월 5~7일 */
    swap('\\s' + DAYS + '(\\s+(?:' + AP + ')?\\s*\\d{1,2}(?:시(?:\\s*반|\\s*\\d{1,2}\\s*분)?|:\\d{2}))마다(?=\\s)', function (all, d, time) { return ' 매주 ' + d + time; });      /* 월요일 10시마다 */

    /* ── 되풀이 ── */
    var due = false, own = null;                                                               /* due: '매주 금요일까지' · own: 매월 며칠이나 몇째 무슨 요일 */
    function week(kind) { return function (all, a, tail) { var l = daysOf(a); if (!l) return null; r.repeat = kind; r.days = l; if (tail === '까지') due = true; return ' '; }; }
    swap('(?:격주(?:로|마다)?|' + EVERY2 + ')\\s*' + DAYS + AFTER, week('week2'));
    if (!r.repeat) swap('매주(?:마다)?\\s*' + DAYS + AFTER, week('week'));
    if (!r.repeat) swap('(?:매\\s*)?(?:평일|주중)\\s*(?:마다|매일)|매\\s*평일|\\s(?:평일|주중)(?=\\s*(?:' + AP + ')?\\s*\\d{1,2}\\s*(?:시(?!간)|:\\d))', function () { r.repeat = 'weekday'; return ' '; });
    if (!r.repeat) swap('\\s' + DAYS + '마다', week('week'));
    if (!r.repeat) swap('(?:매일|날마다)(?:마다)?(?=\\s|\\d|' + AP + ')', function () { r.repeat = 'day'; return ' '; });      /* '매일유업'은 아니다 */
    if (!r.repeat) swap('(매주)(?:마다)?(?=\\s)|격주(?:마다|로)?(?=\\s)|' + EVERY2 + '(?=\\s)', function (all, a) { r.repeat = a ? 'week' : 'week2'; return ' '; });
    if (!r.repeat) swap('(?:매월|매달|월례(?=\\s*\\d))\\s*(?:(\\d{1,2})\\s*일|(말일?|마지막\\s*날)(?=\\s|\\d|마다|에|까지)|(' + NTH + ')\\s*(?:주\\s*)?(' + W + ')요일)?(마다|에|까지)?', function (all, d, end, k, w, tail) {
      if (d && (+d < 1 || +d > 31)) return null;                                               /* '매월 45일' — 없는 날이면 글 그대로 둔다 */
      r.repeat = k ? 'nth' : 'month';
      if (!d && !end && !k) return ' ';
      own = k ? { k: nth(k), w: dowOf(w) } : { d: end ? 31 : +d };
      return '⟦R' + ownDay(today) + '⟧' + (tail === '까지' ? tail : ' ');
    });
    if (!r.repeat) swap('(?:매년|해마다)', function () { r.repeat = 'year'; return ' '; });
    r.has.repeat = !!r.repeat;
    /* 그 뒤로 처음 오는 날. 31일이나 다섯째가 없는 달은 건너뛴다 — 있는 달에서 시작해야 '말일' '마지막'의 뜻이 남는다 */
    function ownDay(since) {
      for (var first = D.monthStart(since); ; first = D.addMonths(first, 1)) {
        var n = own.d ? first + own.d - 1 : first + (own.w - D.dow(first) + 7) % 7 + own.k * 7;
        if (n >= since && n < D.addMonths(first, 1)) return n;
      }
    }

    /* ── 날짜 ── */
    swap('(20\\d{2})\\s*(?:[-./]|년)\\s*(\\d{1,2})\\s*(?:[-./]|월)\\s*(\\d{1,2})(?!\\d)\\.?\\s*일?', function (all, y, m, d) { return put(full(+y, +m, +d)); });
    swap('([^\\d.:/-])[\'’‘]?([23]\\d)([-./])\\s?(\\d{1,2})\\3\\s?(\\d{1,2})(?![\\d:])\\.?', function (all, pre, y, x, m, d) { var n = full(2000 + +y, +m, +d); return n === null ? null : pre + day(n); });
    swap('(내년|올해)?\\s*(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일(?!자\\s|간|차)', function (all, y, m, d) { return put(y ? full(P.y + (y === '내년' ? 1 : 0), +m, +d) : near(+m, +d)); });
    function monthEnd(n) { return D.addMonths(D.monthStart(n), 1) - 1; }
    swap('(\\d{1,2})\\s*월\\s*말일?' + CUT, function (all, m) { return +m < 1 || +m > 12 ? null : day(monthEnd(near(+m, 28))); });
    swap('(\\d{1,2})\\s*월\\s*(까지|부터)', function (all, m, tail) {                         /* 3월까지 = 3월 말일까지 */
      if (+m < 1 || +m > 12) return null;
      var n = near(+m, 1); if (tail === '부터') return day(n) + tail;
      n = monthEnd(n); return day(n < today ? monthEnd(D.addMonths(n, 12)) : n) + tail;
    });
    swap('(다음|담|내|이번|이|지난)\\s*달\\s*(?:(\\d{1,2})\\s*일(?!간|차)|(말일?)' + CUT + ')', function (all, a, d, end) {
      var first = D.addMonths(D.monthStart(today), a === '지난' ? -1 : /이/.test(a) ? 0 : 1), last = D.addMonths(first, 1) - 1;
      return end ? day(last) : +d >= 1 && first + +d - 1 <= last ? day(first + +d - 1) : null;
    });
    swap('(다음|담|내|이번|이)\\s*달\\s*(?:(까지|부터)|(?:안에|안으로|내로|내에|중으로|중에)(?=\\s))', function (all, a, tail) {
      var first = D.addMonths(D.monthStart(today), /이/.test(a) ? 0 : 1);
      return tail === '부터' ? day(first) + tail : day(monthEnd(first)) + '까지';
    });
    swap('(?:(\\d{1,2})\\s*월|(다음|담|내|이번|이)\\s*달)\\s*(' + NTH + ')\\s*(?:주\\s*)?(' + W + ')(?:요일|욜)', function (all, m, a, k, w) {      /* 1월 셋째 주 수요일 */
      if (m && (+m < 1 || +m > 12)) return null;
      var first = m ? near(+m, 1) : D.addMonths(D.monthStart(today), /이/.test(a) ? 0 : 1), n = first + (dowOf(w) - D.dow(first) + 7) % 7 + nth(k) * 7;
      while (k === '마지막' && n > monthEnd(first)) n -= 7;
      return n > monthEnd(first) ? null : day(n);
    });
    swap('([^\\d/])(\\d{1,2})/(\\d{1,2})(?![\\d/차]|\\s*분기|자\\s)', function (all, pre, m, d) { var n = near(+m, +d); return n === null ? null : pre + day(n); });
    swap('^(\\s*)(\\d{1,2})\\.\\s?(\\d{1,2})\\.?(?=\\s|[(~-])(?!\\s*(?:시|분|배|%|버전|버젼|톤|억|만|천)\\s)', function (all, pre, m, d) { var n = near(+m, +d); return n === null ? null : pre + day(n); });
    swap('(\\s)(\\d{1,2})\\.\\s?(\\d{1,2})\\.?(?=\\s*$|\\(|까지|부터|\\s*~\\s*\\d|\\s+(?:' + AP + ')?\\s*\\d{1,2}(?::\\d|\\s*시))', function (all, pre, m, d) { var n = near(+m, +d); return n === null ? null : pre + day(n); });
    swap('(⟦D(-?\\d+)⟧' + TO + ')(\\d{1,2})\\.(\\d{1,2})\\.?(?![\\d가-힣])', function (all, head, a, m, d) { var n = near(+m, +d); return n === null ? null : head + day(n); });      /* 1.5~1.7 */
    swap('(⟦D(-?\\d+)⟧)\\s*(?:\\(\\s*(' + W + ')(?:요일)?\\s*\\)|(' + W + ')(?:요일|욜))', function (all, t, n, w, w2) { return dowOf(w || w2) === D.dow(+n) ? t : null; });      /* 날짜 뒤의 요일은 덧붙인 말 — 안 맞으면 남겨서 눈에 띄게 */
    swap('내일\\s*모레|글피|모레|오늘(?!의)|금일(?!봉)|내일(?!배움|채움|의\\s)|명일(?!동|역)|익일|어제|그저께|그제', function (t) {
      return day(today + (/모레/.test(t) ? 2 : t === '글피' ? 3 : /^(?:내일|명일|익일)$/.test(t) ? 1 : t === '어제' ? -1 : /^그/.test(t) ? -2 : 0));
    });
    swap('(\\d{1,3}|일|이|삼|한|두|세|네)\\s*(영업일|주일|주|달|개월|일)\\s*(?:뒤|후)(?:에)?' + CUT + '|(하루|이틀|사흘|나흘|닷새|열흘|보름)\\s*(?:뒤|후)(?:에)?' + CUT, function (all, a, u, w) {
      if (w) return day(today + SPAN[w]);
      var k = HAN[a] || +a; if (!k) return null;
      return day(u === '영업일' ? D.workday(today, k) : /주/.test(u) ? today + k * 7 : u === '일' ? today + k : D.addMonths(today, k));
    });
    swap('(지난|저번|이번|금|다음|담|차|다다음)\\s*주\\s*(' + W + ')(?:(?:요일|욜)?' + TO + '(' + W + ')(?:요일|욜|(?![가-힣]))|요일|욜|(?![가-힣]))', function (all, a, w, w2) {
      var m0 = mon + isWeekWord(a) * 7, n = m0 + (dowOf(w) + 6) % 7;
      return day(n) + (w2 ? '~' + day(m0 + (dowOf(w2) + 6) % 7) : '');
    });
    swap('(이번|금|다음|담|차|다다음)\\s*주말(?:에)?(?![가-힣])|주말(?:에)?(?![가-힣]|\\s*(?:근무|특근))', function (all, a) { return ' ' + day(mon + isWeekWord(a || '') * 7 + 5) + ' '; });
    swap('(이번|금|다음|담|차|다다음)\\s*주\\s*내내', function (all, a) { var n = mon + isWeekWord(a) * 7; return day(n) + '~' + day(n + 4); });
    swap('(이번|금|다음|담|차|다다음)\\s*주\\s*(?:(까지)|(?:내|중|안)(?:으로|로|에)?(?=\\s))', function (all, a) { return day(mon + isWeekWord(a) * 7 + 4) + '까지'; });
    swap('(다음|담|차|다다음)\\s*주(?:에)?(?:(?=부터)|(?![가-힣]))|이번\\s*주(?=부터)', function (all, a) { return day(a ? mon + isWeekWord(a) * 7 : today); });
    swap('(?:이번\\s*)?월말|이달\\s*말' + CUT + '|(\\s)말일', function (all, sp) { return (sp || '') + day(monthEnd(today)); });
    swap('(\\s)연말(?=\\s*까지)', function (all, sp) { return sp + day(D.make(P.y, 12, 31)); });
    /* 요일만 — 오늘이거나 가장 가까운 앞날 */
    function next(w) { return today + (dowOf(w) - D.dow(today) + 7) % 7; }
    swap('(\\s)(' + W + ')(?:요일|욜)?\\s*[~-]\\s*(' + W + ')(?:요일|욜)?(?![가-힣])', function (all, sp, a, b) { var n = next(a); return sp + day(n) + '~' + day(n + (dowOf(b) - dowOf(a) + 7) % 7); });
    var bare = false, loose = false;                                                           /* 요일만 · 며칠인지만 적었다 */
    swap('(' + W + ')(?:요일|욜)', function (all, w) { bare = true; return day(next(w)); });
    swap('(\\d{1,2})\\s*박\\s*(\\d{1,2})\\s*일(?:\\s*(?:간|동안)(?![가-힣]))?|(\\d{1,2})\\s*일\\s*(?:간|동안)(?![가-힣])', function (all, a, b, c) { return '⟦S' + (b || c) + '⟧'; });
    swap('([^\\d가-힣:])(\\d{1,2}|일|한|두|세)\\s*(?:주일?\\s*(?:간|동안)|주일)(?![가-힣]|\\s*전)', function (all, pre, n) { return pre + '⟦S' + (HAN[n] || +n) * 7 + '⟧'; });
    swap('(\\s)(이틀|사흘|나흘|닷새|열흘|보름)(?:\\s*(?:간|동안))?(?=\\s)(?!\\s*전)', function (all, sp, w) { return sp + '⟦S' + SPAN[w] + '⟧'; });
    function until() {                                                                         /* 1/5~7 · 5일부터 7일 */
      swap('(⟦[DR](-?\\d+)⟧' + TO + ')(\\d{1,2})\\s*일?(?=까지|\\s)(?!\\s*(?:시|분|월|층|호|명|건|개)\\s)', function (all, head, n, d) {
        var a = +n, p = D.parts(a), b = full(p.y, p.m, +d); if (b !== null && b < a) b = D.addMonths(b, 1);
        return b === null ? null : head + day(b);
      });
    }
    until();
    swap('(\\d\\s*월)?([^\\d⟦DRTLS])(\\d{1,2})\\s*일(?=\\s|[,~\\-(:]|에|까지|부터|오전|오후)(?!\\s*(?:' + LONG + '|\\d+\\s*회(?!차)))', function (all, month, pre, d) {
      if (month || pre === '월' || +d < 1 || +d > 31) return null;                              /* '2월 30일'의 30일이 아니다 */
      loose = true;
      var n = D.monthStart(today) + +d - 1, q = D.parts(today);
      if (n < today || +d > D.daysIn(q.y, q.m)) { var f = D.addMonths(D.monthStart(today), 1); while (D.daysIn(D.parts(f).y, D.parts(f).m) < +d) f = D.addMonths(f, 1); n = f + +d - 1; }
      return pre + day(n);
    });
    until();

    /* ── 시각 · 길이 ── 표시 = ⟦T분x⟧ (x: a 오전 · p 오후 · ? 안 적음 · = 24시간제) */
    function time(ap, h, m, colon) {
      h = +h; m = +m || 0; if (h > 24 || m > 59) return null;
      var k = !ap ? (h > 12 || h === 0 || (colon && /^0/.test(colon)) ? '=' : '?') : /오전|아침|새벽|[aA]/.test(ap) ? 'a' : 'p';
      if (k === 'p' && /밤/.test(ap) && (h < 5 || h === 12)) h = h % 12 + 24;                   /* 밤 12시 · 밤 1시는 자정을 넘긴 때 */
      else if (k === 'p' && h < 12) h += 12;
      if (k === 'a' && h === 12) h = 0;
      return '⟦T' + (h * 60 + m) + (h > 12 && k === '?' ? '=' : k) + '⟧';
    }
    var whole = false;
    swap('(오전|오후)\\s*(?:중(?:으로|에)?|안(?:에|으로)|내(?:로|에)|까지)(?=\\s)|(점심|퇴근)\\s*(?:시간\\s*)?(?:전\\s*(?:까지|에)|까지)(?=\\s)', function (all, a, b) { return '⟦T' + (a === '오전' || b === '점심' ? 720 : work[1]) + '=⟧까지'; });
    swap('\\s(?:하루\\s*)?종일(?=\\s)', function () { whole = true; return ' '; });
    swap('(\\d{1,2})\\s*시간\\s*(?:뒤|후)(?:에)?' + CUT + '|(\\d{1,3})\\s*분\\s*(?:뒤|후)(?:에)?' + CUT, function (all, h, m) {
      var t = D.nowMin() + (h ? +h * 60 : +m), d = Math.floor(t / 1440); t = Math.ceil((t % 1440) / 5) * 5;
      return day(today + d) + ' ⟦T' + t + '=⟧';
    });
    swap('(\\d+(?:\\.\\d)?)\\s*시간(?:\\s*(\\d{1,2})\\s*분|\\s*(반))?(?:\\s*(?:동안|짜리|정도)|간)?(?=\\s|$|[,)])|(한|두|세|네)\\s*시간(?:\\s*(반))?(?:\\s*(?:동안|짜리|정도))?(?=\\s|$|[,)])', function (all, h, m, half, han, half2) {
      return '⟦L' + Math.round((han ? HAN[han] : Math.min(+h, 9000)) * 60 + (+m || 0) + (half || half2 ? 30 : 0)) + '⟧';
    });
    swap('(' + AP + ')?\\s*(\\d{1,2}):(\\d{2})(?!\\d)' + TAIL, function (all, ap, h, m) { var t = time(ap, h, m, h); return t && ' ' + t; });                 /* 먼저 — '15:00~5시'의 00을 0시로 읽지 않게 */
    swap('(' + AP + ')?\\s*(\\d{1,2})\\s*[~-]\\s*(' + AP + ')?\\s*(\\d{1,2})\\s*시(?!간)\\s*(반|(\\d{1,2})\\s*분)?' + TAIL, function (all, ap, a, ap2, b, half, m) {
      var x = time(ap, a), y = time(ap2, b, half === '반' ? 30 : m); return x && y ? ' ' + x + '~' + y : null;
    });
    swap('(' + AP + ')?\\s*(\\d{1,2})\\s*시(?!간)\\s*(?:(\\d{1,2})\\s*분|(반))?' + TAIL, function (all, ap, h, m, half) { var t = time(ap, h, half ? 30 : m); return t && ' ' + t; });
    swap('(⟦T\\d+.⟧' + TO + ')(\\d{1,2})(?=\\s|까지)', function (all, head, h) { var t = time('', h); return t && head + t; });      /* 10:30~12 */
    swap('(\\s)(' + AP + ')?\\s*(\\d{1,2})\\s*[~-]\\s*(?=⟦T)', function (all, sp, ap, h) { var t = time(ap, h); return t && sp + t + '~'; });      /* 10~12:30 */
    swap('(정오|자정)' + TAIL, function (all, t) { return t === '정오' ? '⟦T720=⟧' : '⟦T1440=⟧'; });
    swap('(\\d{1,3})\\s*분(?:\\s*(?:동안|짜리|정도)|간)?(?=\\s|$|[,)])', function (all, m) { return '⟦L' + m + '⟧'; });

    swap('(\\s)(?:일시|일자|날짜|시간|기간)\\s*:\\s*(?=⟦)', function (all, sp) { return sp; });

    /* ── 묶기 ── */
    var from = null, to = null, since = null, till = null, upto = due, span = 0, m, late = /저녁|회식|석식|모임|야간/.test(s);
    function cut(x) { s = s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length); }
    function take(re) { m = new RegExp(re).exec(s); if (m) cut(m); return m; }
    function trail() { s = s.slice(0, m.index) + s.slice(m.index).replace(/^\s*(?:부터|로(?=\s))/, ' '); }                    /* '수요일부터' · '수요일로 변경' */
    swap('(⟦[DR]-?\\d+⟧)(?:에(?:는|도)?|엔|은|는)(?=\\s)', function (all, t) { return t + ' '; });
    swap('(⟦[DRT][^⟧]*⟧)\\s*(?:이?전\\s*(?:까지|에)|중(?:으로|에)?|안(?:에|으로)|내(?:로|에))(?=\\s)', function (all, t) { return t + '까지'; });      /* 금요일 전까지 · 오늘 중으로 */
    swap('([^⟧\\s]\\s*|^\\s*)~\\s*(⟦D-?\\d+⟧)(?!\\s*(?:까지|부터|~|-))', function (all, pre, t) { return pre + t + '까지'; });      /* 보고서 제출 (~1/15) */
    if (r.repeat === 'year') s = s.replace('⟦D', '⟦R');                                        /* 매년 3월 31일까지 */
    if (r.repeat) {
      if (take('⟦R(-?\\d+)⟧' + TO + '⟦D(-?\\d+)⟧(?:까지)?')) { from = +m[1]; to = +m[2]; }          /* 매월 5일~7일 */
      else if (take('⟦R(-?\\d+)⟧(\\s*까지)?')) { from = +m[1]; upto = !!m[2]; trail(); }
      /* 되풀이하는 기간 — '1/4~3/31' · '1/4부터' · '3/31까지' */
      if (take('⟦D(-?\\d+)⟧' + TO + '⟦D(-?\\d+)⟧(?:까지)?')) { since = +m[1]; till = +m[2]; }
      else {
        if (take('⟦D(-?\\d+)⟧\\s*까지')) till = +m[1];
        if (take(from === null ? '⟦D(-?\\d+)⟧(?:\\s*부터)?' : '⟦D(-?\\d+)⟧\\s*부터')) since = +m[1];
      }
      if (since !== null) { if (from === null) from = since; else if (own) { to = to === null ? null : to - from; from = ownDay(since); to = to === null ? null : to + from; } }
    } else if (take('⟦D(-?\\d+)⟧' + TO + '⟦D(-?\\d+)⟧(?:까지)?')) {
      from = +m[1]; to = +m[2];
      if (to < from && bare) to += 7; else if (to < from && loose) to = D.addMonths(to, 1);
    } else if (take('⟦D(-?\\d+)⟧(\\s*까지)?')) { from = +m[1]; upto = !!m[2]; trail(); }
    if (take('⟦S(\\d+)⟧') && to === null && (span = +m[1]) >= 1) {
      var last = (from === null ? base : from) + span - 1;
      if (r.repeat === 'day' || r.repeat === 'weekday' || (/^week/.test(r.repeat) && span >= 7)) till = till === null ? last : till;      /* '3일간 매일' */
      else to = last;
    }

    var a = null, b = null, len = 0, dueTime = false;
    function first(t, k) { if (k !== '?') return t; var h = Math.floor(t / 60); return (h >= 1 && h <= 6) || (h === 7 && late) ? t + 720 : t; }
    if (take('⟦T(\\d+)(.)⟧' + TO + '⟦T(\\d+)(.)⟧(?:\\s*(?:까지|사이))?')) {
      a = first(+m[1], m[2]); b = +m[3];
      if (m[2] === '?' && m[4] === 'p' && a > b) a -= 720;
      while (b <= a) b += m[4] === '?' ? 720 : 1440;                                           /* 10시~2시는 오후 2시, 밤 10시~2시는 다음 날 새벽 2시 */
    } else if (take('⟦T(\\d+)(.)⟧(\\s*까지)?')) { a = first(+m[1], m[2]); dueTime = !!m[3]; s = s.replace(/^(\s*)부터(?=\s)/, '$1'); }
    if (a !== null && take('⟦L(\\d+)⟧')) len = +m[1];
    /* 쓰지 않은 날짜 · 시각 — 같은 것을 두 번 적었으면 지우고, 다른 것이면 제목에 남긴다 */
    swap('⟦([DRTLS])(-?\\d+)(.?)⟧(까지|부터|에서)?', function (all, k, n, how, tail) {
      n = +n; tail = tail || '';
      if (k === 'T') { n = first(n, how); return ' ' + (n === a || n === b ? '' : D.toHM(n) + tail); }
      if (k === 'L') return ' ' + (n === len || (b !== null && n === b - a) ? '' : D.dur(n) + tail);
      if (k === 'S') return ' ' + (n === span ? '' : n + '일간' + tail);
      return ' ' + (n === from || n === to || n === since || n === till ? '' : D.md(n) + tail);
    });

    /* ── 장소 ── '@본사 12층' · '본사 12층에서 …' */
    ['^\\s*@\\s*(\\S+(?:\\s\\S+)*)\\s\\s+(?=\\S)', '^\\s*@\\s*([^\\s,]+(?:\\s+\\d+\\s*(?:층|호실|호)|\\s+[^\\s,]*회의실)*)(?:\\s*,\\s*|\\s+)(?=\\S)', '\\s@\\s*([^,]+?)(?=,|\\s*$)',      /* 앞의 둘은 '@본사 12층 3시 미팅'처럼 장소부터 적은 것 */
      '^\\s*((?:\\S+\\s+){0,2}\\S+)에서\\s+(?=\\S)', '\\s((?:\\S+\\s+)?\\d+\\s*(?:층|호|호실)|(?:\\d+층\\s+)?\\S*회의실|\\S+)에서\\s*$'].some(function (re, i) {
      m = new RegExp(re).exec(s); if (!m || (i > 2 && NOPLACE.test(m[1]))) return false;
      r.place = tidy(m[1]); cut(m); return true;
    });
    r.has.place = !!r.place;

    /* ── 무엇인지 ── */
    s = s.replace(/^\s*(?:할\s?일|to-?do)\s*[:：]?\s*/i, function () { r.kind = 'todo'; return ' '; });
    r.title = tidy(s);
    r.cat = guess(r.title, ctx.cats || M.CATS);
    if (upto && AWAY.test(r.title) && to === null && !r.repeat) { to = from; from = base; upto = false; }                 /* '금요일까지 휴가' = 오늘부터 금요일까지 */
    if (b === null && !len && to === null && (upto || dueTime || DUE.test(r.title))) r.kind = 'todo';
    if ((m = /(오전|오후)\s*반차/.exec(r.title)) && a === null) { a = m[1] === '오전' ? work[0] : work[1] - 240; b = a + 240; }

    r.has.date = from !== null || to !== null; r.has.time = a !== null || whole;
    if (r.days.length) from = firstOf(r.days, from === null ? base : from);
    else if (from === null) from = base;
    else if (bare && a !== null && from === D.today() && a <= D.nowMin() && !r.repeat) { from += 7; if (to !== null) to += 7; }      /* 오늘 요일인데 시각이 지났으면 다음 주 */
    if (a >= 1440) {                                                                           /* 자정 · 밤 1시 — 다음 날로. '자정까지'는 그날이 끝날 때까지 */
      if (r.kind === 'todo' && a === 1440) a = 1439; else { a -= 1440; from += 1; if (b !== null) b -= 1440; if (to !== null) to += 1; }
    }
    if (/^week2?$/.test(r.repeat) && !r.days.length) r.days = [D.dow(from)];
    if (r.repeat === 'weekday') from = D.workday(from, 0);
    if (till !== null && till >= from) r.until = D.str(till);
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
    return t.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/^(?:[\s,.;:~·|\/-]|(?:에|까지|부터)(?=\s))+/, '').replace(/[\s,;:~·|\/@-]+$/, '').trim().slice(0, 100);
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

  root.CalParse = { read: read, guess: guess, plain: plain };
})(typeof window !== 'undefined' ? window : globalThis);
