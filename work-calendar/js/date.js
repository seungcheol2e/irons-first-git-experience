/* CalDate — 날짜 · 시각 · 공휴일
   날짜는 'YYYY-MM-DD' 글로 두고, 계산은 하루에 하나씩 늘어나는 번호(1970-01-01 = 0)로 한다 — 시간대나 서머타임에 흔들리지 않게.
   시각은 'HH:MM' 글로 두고, 계산은 자정부터 센 분으로 한다. */
(function (root) {
  'use strict';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ── 날짜 ── */
  function make(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 864e5); }                 /* m = 1~12. 넘치는 날은 다음 달로 (2월 30일 → 3월 2일) */
  function parts(n) { var t = new Date(n * 864e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function str(n) { var p = parts(n); return p.y + '-' + pad(p.m) + '-' + pad(p.d); }
  /* 'YYYY-MM-DD' → 번호. 없는 날짜(2월 30일)나 다른 모양은 null */
  function num(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var n = make(+m[1], +m[2], +m[3]);
    return str(n) === m[0] ? n : null;
  }
  function dow(n) { return ((n + 4) % 7 + 7) % 7; }                                             /* 0 = 일요일 */
  function daysIn(y, m) { return parts(make(y, m + 1, 0)).d; }
  /* 달 옮기기 — 없는 날은 그 달의 마지막 날로 (1월 31일 + 1달 = 2월 28일) */
  function addMonths(n, k) {
    var p = parts(n), i = p.y * 12 + (p.m - 1) + k, y = Math.floor(i / 12), m = i - y * 12 + 1;
    return make(y, m, Math.min(p.d, daysIn(y, m)));
  }
  function monthStart(n) { var p = parts(n); return make(p.y, p.m, 1); }
  function weekStart(n, first) { return n - (dow(n) - first + 7) % 7; }                         /* first = 한 주의 첫 요일 (0 일 · 1 월) */
  /* 몇 주차 — ISO 8601 (월요일에 시작 · 그해 첫 목요일이 든 주가 1주) */
  function weekNo(n) {
    var thu = n - (dow(n) + 6) % 7 + 3, y = parts(thu).y;
    return { y: y, w: Math.floor((thu - make(y, 1, 1)) / 7) + 1 };
  }

  function now() { return new Date(); }
  function today() { var t = CalDate.now(); return make(t.getFullYear(), t.getMonth() + 1, t.getDate()); }
  function nowMin() { var t = CalDate.now(); return t.getHours() * 60 + t.getMinutes(); }

  /* ── 시각 ── */
  function toMin(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); if (!m || +m[1] > 24 || +m[2] > 59 || +m[1] * 60 + +m[2] > 1440) return null; return +m[1] * 60 + +m[2]; }
  function toHM(min) { min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
  function dur(min) { var h = Math.floor(min / 60), m = min % 60; return (h ? h + '시간' : '') + (h && m ? ' ' : '') + (m || !h ? m + '분' : ''); }

  /* ── 보여 주는 말 ── */
  function md(n) { var p = parts(n); return p.m + '월 ' + p.d + '일'; }
  function mdw(n) { return md(n) + ' ' + DOW[dow(n)] + '요일'; }
  function short(n) { var p = parts(n); return p.m + '.' + p.d; }
  /* 오늘과 얼마나 떨어졌는지 — 할 일의 남은 날 */
  function dday(n, base) { var k = n - base; return k === 0 ? '오늘' : k === 1 ? '내일' : k > 0 ? 'D-' + k : -k + '일 지남'; }
  function away(n, base) { var k = n - base; return k === 0 ? '오늘' : k === 1 ? '내일' : k === 2 ? '모레' : k === -1 ? '어제' : k > 0 ? k + '일 뒤' : -k + '일 전'; }

  /* ── 공휴일 ──
     2027년까지는 우주항공청 월력요항과 같고, 2028년부터는 지금 법을 그대로 셈한 예상이다 (임시공휴일 · 선거일은 바뀔 수 있다).
     '날짜:이름' — 이름의 약자는 아래 NAMES */
  var NAMES = { N: '신정', s: '설날 연휴', S: '설날', I: '삼일절', L: '노동절', C: '어린이날', B: '부처님오신날', M: '현충일', K: '제헌절', G: '광복절',
    c: '추석 연휴', U: '추석', O: '개천절', H: '한글날', X: '성탄절', R: '대체공휴일', T: '임시공휴일', V: '선거일' };
  var TABLE = {
    2025: '0101N 0127T 0128s 0129S 0130s 0301I 0303R 0505C 0506R 0603V 0606M 0815G 1003O 1005c 1006U 1007c 1008R 1009H 1225X',
    2026: '0101N 0216s 0217S 0218s 0301I 0302R 0501L 0505C 0524B 0525R 0603V 0606M 0717K 0815G 0817R 0924c 0925U 0926c 1003O 1005R 1009H 1225X',
    2027: '0101N 0206s 0207S 0208s 0209R 0301I 0501L 0503R 0505C 0513B 0606M 0717K 0719R 0815G 0816R 0914c 0915U 0916c 1003O 1004R 1009H 1011R 1225X 1227R',
    2028: '0101N 0126s 0127S 0128s 0301I 0412V 0501L 0502B 0505C 0606M 0717K 0815G 1002c 1003U 1004c 1005R 1009H 1225X',
    2029: '0101N 0212s 0213S 0214s 0301I 0501L 0505C 0507R 0520B 0521R 0606M 0717K 0815G 0921c 0922U 0923c 0924R 1003O 1009H 1225X',
    2030: '0101N 0202s 0203S 0204s 0205R 0301I 0327V 0501L 0505C 0506R 0509B 0606M 0612V 0717K 0815G 0911c 0912U 0913c 1003O 1009H 1225X'
  };
  var FIXED = '0101N 0301I 0501L 0505C 0606M 0717K 0815G 1003O 1009H 1225X';                    /* 표에 없는 해는 날짜가 정해진 것만 */
  var years = Object.create(null);
  function holiday(n) {
    var p = parts(n);
    if (!years[p.y]) {
      var map = years[p.y] = Object.create(null);
      (TABLE[p.y] || FIXED).split(' ').forEach(function (t) { map[t.slice(0, 4)] = NAMES[t.charAt(4)]; });
    }
    return years[p.y][pad(p.m) + pad(p.d)] || '';
  }
  function isOff(n) { var w = dow(n); return w === 0 || w === 6 || !!holiday(n); }              /* 쉬는 날 */
  function isRed(n) { return dow(n) === 0 || !!holiday(n); }                                    /* 빨간 날 */
  /* k번째 뒤의 일하는 날 (k = 0이면 그날이 쉬는 날일 때만 다음으로) */
  function workday(n, k) { while (isOff(n)) n += 1; for (; k > 0; k--) { n += 1; while (isOff(n)) n += 1; } for (; k < 0; k++) { n -= 1; while (isOff(n)) n -= 1; } return n; }

  var CalDate = root.CalDate = {
    DOW: DOW, HOLIDAY_YEARS: [2025, 2030], pad: pad, make: make, parts: parts, str: str, num: num, dow: dow, daysIn: daysIn, addMonths: addMonths, monthStart: monthStart, weekStart: weekStart, weekNo: weekNo,
    now: now, today: today, nowMin: nowMin, toMin: toMin, toHM: toHM, dur: dur, md: md, mdw: mdw, short: short, dday: dday, away: away,
    holiday: holiday, isOff: isOff, isRed: isRed, workday: workday
  };
})(typeof window !== 'undefined' ? window : globalThis);
