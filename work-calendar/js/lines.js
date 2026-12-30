/* CalLines — 메일이나 메신저에서 받은 여러 줄을 일정 여러 건으로 나눈다. 한 줄을 읽는 일은 CalParse가 한다
   ① 표에서 온 줄(칸 사이가 탭)은 칸 이름대로 한 줄 글로 잇고, 글머리표 · 번호 · '일시:' 같은 이름표는 뗀다
   ② 날짜만 적힌 줄('1월 5일(화)' · '다음 주 일정')은 그 아래 줄들의 날짜로 삼는다 — 아래 줄은 그날을 오늘로 여기고 읽는다
   ③ 언제인지만 적힌 줄('일시: 1/15 10시')과 장소만 적힌 줄은 가까운 줄의 제목과 묶어 한 건으로 읽는다
   인사말처럼 언제인지 못 읽은 줄은 빼 두고, 넣을지는 사람이 고른다. 엑셀판(modLines)도 같은 정규식을 같은 차례로 쓴다 */
(function (root) {
  'use strict';
  var D = root.CalDate, P = root.CalParse, MAX = 200;
  var MARKS = '-*+=>·•ㆍ∙◦‣▪▫■□◆◇●○◎▶▷►▸☞→※√❖';
  var CHAT = /^(?:\[[^\]]{1,30}\] ?\[(?:오전|오후) ?\d{1,2}:\d{2}\] ?|20\d{2}[년.] ?\d{1,2}[월.] ?\d{1,2}[일.] ?(?:오전|오후) ?\d{1,2}:\d{2}, ?[^:]{1,30}: ?)/;      /* 카카오톡에서 가져온 글에 붙는 '[이름] [오후 3:12] ' · '2026년 12월 29일 오후 3:12, 이름 : ' */
  var COUNT = /^(?:\(?\d{1,2}\) ?|\d{1,2}\.(?=[가-힣\[(<])|\d{1,2}\. (?!\d{1,2}(?:\.(?!\d)| ?\(| ?$| (?![~-])| ?[~-] ?\d{1,2}\.))|[가나다라마바사아자차카타파하][.)] |[ㅇㅁㅡoO] )/;      /* '1. ' · '2) ' · '가. ' · 'ㅇ ' — '1. 5. 회의'는 1월 5일이다 */
  var WRAP = /^(?:\[([^\[\]]+)\]|<([^<>]+)>|\(([^()]+)\)|【([^【】]+)】|「([^「」]+)」|《([^《》]+)》)$/;
  var ASIDE = /^(?:보낸 ?(?:사람|날짜|시간)|받는 ?사람|발신(?:자|일)?|수신(?:자|일)?|참조|작성(?:자|일)|문의(?:처)?|연락처|담당(?:자|부서)?|참석(?:자|대상)?|참가(?:자|대상)?|대상(?:자)?|준비물|비고|비용|회비|주차|첨부|From|Sent|To|Cc|Date) ?:/;      /* 메일 머리와 곁다리 — 일정으로 읽지 않는다 */
  var WHEN = /^(?:[\[<(【] ?(?:[가-힣]{1,4} ?)?(?:일시|일자|날짜|시간|기간|시각) ?[\]>)】] ?:? ?|(?!소요)(?:[가-힣]{1,4} ?)?(?:일시|일자|날짜|시간|기간|시각) ?: ?|(?:일시|일자|날짜|시간|기간) (?=\d))/;
  var DUE = /^(?:[\[<(【] ?(?:[가-힣]{1,4} ?)?(?:기한|마감|마감일|마감일시|납기|납기일|데드라인) ?[\]>)】] ?:? ?|(?:[가-힣]{1,4} ?)?(?:기한|마감|마감일|마감일시|납기|납기일|데드라인) ?: ?)/;
  var WHERE = /^(?:[\[<(【] ?(?:[가-힣]{1,4} ?)?(?:장소|위치) ?[\]>)】] ?:? ?|(?:[가-힣]{1,4} ?)?(?:장소|위치|회의실) ?: ?|@ ?)/;
  var NAME = /^(?:[\[<(【] ?(?:제목|건명|회의명|행사명|교육명|과정명|일정명|내용|안건|주제) ?[\]>)】] ?:? ?|(?:제목|건명|회의명|행사명|교육명|과정명|일정명|내용|안건|주제) ?: ?)/;
  var DOW = /^\(?([월화수목금토일])(?:\) ?:?|[:.]| -) ?(?=[^\s월화수목금토일])/, DOW2 = /^([월화수목금토일]) (?=[^\s~-])/;      /* '월: 팀 회의' · '월 팀 회의' (뒤의 것은 그런 줄이 둘은 있을 때만) */
  var MONTH = /^(?:(20\d{2})년 ?)?(\d{1,2})월(?: ?(?:주요|업무|팀|부서|전체|상세|월간)){0,3} ?(?:일정|스케줄|스케쥴|계획)(?:표|입니다)?(?: ?(?:공유|안내|전달|송부|정리).*)?$/;
  var ABOUT = /(?:^|\s)(?:일정|스케줄|스케쥴)(?:표|입니다|이에요|임)?(?:[ :]*(?:공유|안내|전달|송부|정리|알려|참고|드립).*)?$/;      /* '다음 주 일정 공유드립니다' — 일정이 아니라 아래 줄들의 제목 */
  var TALK = /(?:(?:^|\. ?)(?:끝|이상)|니다|세요|까요|어요|아요|네요|에요|예요|해요|려요|나요|군요|시오|바람|드림|올림|배상)[ .,!?~^)ㅎㅋㅠㅜ]*$/;      /* 말을 건네는 줄 — 제목이 달리 없을 때만 제목으로 쓴다 */
  var ENDING = /([^이가은는을를]) (?:있습니다|있어요|(?:진행 ?)?예정(?:입니다|이에요)|진행(?:합니다|됩니다)|부탁(?:드립니다|드려요|합니다|해요)|바랍니다)[ .!~]*$/;      /* '팀 회의 있습니다' → '팀 회의' */
  var HELLO = /^(?:안녕|감사|고맙|수고|네[ ,.!]|넵|예[ ,.!]|(?:끝|이상)[ .]*$)/;
  var NOTE = /^(?:[가-힣] ?){1,8}: ?/;                                                         /* '복장: 자유' — 제목이 아니다 */
  var SPOT = /^(?:[^ ]+ ){0,3}[^ ]*(?:\d ?(?:층|호|호실)|회의실|강당|센터|본관|별관|사옥|세미나실|교육장)$/;      /* '본사 12층' — 이것만 적힌 줄은 장소 */
  /* 표의 칸 이름 — 언제 · 끝 · 마감 · 무엇 · 어디 · 쓰지 않는 것 */
  var COLS = [/^(?:날짜|일자|일시|요일|시간|시각|기간|시작(?:일|일자|일시| ?시간| ?시각)?)$/, /^(?:종료|끝)(?:일|일자|일시| ?시간| ?시각)?$/, /^(?:마감|기한|납기|완료 ?예정)(?:일|일자|일시)?$/,
    /^(?:내용|제목|안건|주제|항목|건명|할 ?일|(?:일정|업무|회의|행사|교육|과정)(?:명| ?내용)?)$/, /^(?:장소|위치|회의실|회의 ?장소)$/, /^(?:번호|순번|No\.?|NO\.?|구분|분류|담당(?:자|부서)?|참석(?:자|대상)?|대상(?:자)?|부서|주관|비고|상태|메모)$/];
  var DAYCOL = /^(?:날짜|일자|일시|요일|기간|시작일(?:자|시)?)$/;

  function symbol(c) {
    var k = c.charCodeAt(0);
    return c === ' ' || MARKS.indexOf(c) >= 0 || (k >= 0x2460 && k <= 0x2473) || (k >= 0x2600 && k <= 0x27BF) || (k >= 0xD800 && k <= 0xDFFF) || (k >= 0x200B && k <= 0x200D) || k === 0x2060 || k === 0xFE0F;      /* ① · ✔ · 그림 글자 */
  }
  function bare(s) {
    var a = 0, b = s.length;
    while (a < b && symbol(s.charAt(a))) a += 1;
    while (b > a && ' -=*'.indexOf(s.charAt(b - 1)) >= 0) b -= 1;
    return s.slice(a, b);
  }
  function split(text) { return String(text || '').split(/\r\n|[\r\n\v\f\u0085\u2028\u2029]/); }

  /* 표에서 온 줄을 한 줄 글로 — 맨 위의 칸 이름('날짜 · 시간 · 내용 · 장소')을 보고 잇는다. 비어 있는 날짜 칸은 위의 것을 이어받는다 (합친 칸) */
  function flat(raw) {
    var cols = null, above = [], carry = [true];
    return raw.map(function (one) {
      var cells = one.split('\t').map(function (x) { return P.plain(x).trim(); }), n = cells.length, kinds, when = '', name = '', where = '';
      while (n > 0 && !cells[n - 1]) n -= 1;
      if (n < 2) return one;
      kinds = cells.map(function (x) { for (var k = 0; k < 6; k++) if (!x || COLS[k].test(x)) return x ? k : 5; return -1; });
      if (kinds.indexOf(-1) < 0 && (kinds.indexOf(0) >= 0 || kinds.indexOf(2) >= 0)) { cols = kinds; above = []; carry = cells.map(function (x) { return DAYCOL.test(x); }); return ''; }
      cells.forEach(function (x, i) {
        var k = cols ? cols[i] : i === cells.length - 1 && i === n - 1 && SPOT.test(x) ? 4 : 0;
        if (carry[i]) { if (x) above[i] = x; else x = above[i] || ''; }
        if (!x || k === 5) return;
        if (/^[월화수목금토일]$/.test(x)) x = '(' + x + ')';
        if (k === 3) name += ' ' + x; else if (k === 4) where = ' @' + x.replace(/,/g, ' '); else when += ' ' + (k === 1 ? '~' : '') + x + (k === 2 ? '까지' : '');
      });
      return (when + name + where).trim();
    });
  }

  /* 한 줄에서 군더더기를 뗀다 → { text, chat:메신저의 말, label:무엇이라고 적혀 있었는지('when' · 'due' · 'where' · 'aside' · ''), dow:'월:'로 시작하는지 } */
  function clean(raw, week) {
    var s = P.plain(raw).trim(), chat = CHAT.test(s), label = '', m, i;
    s = bare(bare(s.replace(CHAT, '')).replace(COUNT, ''));
    m = WRAP.exec(s);
    if (m) for (i = 1; i <= 6; i++) if (m[i]) s = bare(m[i]);
    if (ASIDE.test(s)) label = 'aside';
    else if (WHEN.test(s)) { label = 'when'; s = s.replace(WHEN, ''); }
    else if (DUE.test(s)) { label = 'due'; s = s.replace(DUE, ''); }
    else if (WHERE.test(s)) { label = 'where'; s = s.replace(WHERE, ''); }
    else if (SPOT.test(s) && !/\d ?(?:시|분|월|일)|[:~/,]/.test(s)) label = 'where';
    else s = s.replace(NAME, '');
    m = label ? null : DOW.exec(s) || (week ? DOW2.exec(s) : null);
    if (m) s = m[1] + '요일 ' + s.slice(m[0].length);
    return { text: s.trim().slice(0, 300), chat: chat, label: label, dow: !!m };
  }

  /* ctx = { today, base:고른 날, cats, work } → 차례대로 [{ at:몇 번째 줄, more:[함께 묶인 줄], day:날짜 줄이면 그 날(아니면 null), r:읽은 것, on:넣을지 }] */
  function read(text, ctx) {
    var raw = flat(split(text).slice(0, MAX)), out = [], some = false;
    var day = null, flow = null;                                                               /* day: 날짜 줄이 정한 날 · flow: 요일로 시작하는 줄들은 차례대로 온다고 본다 */
    var last = null, name = null, wait = null, said = null, where = null;                      /* last: 바로 앞의 일정 · name: 아직 안 묶인 제목 · wait: 제목을 기다리는 줄 · said: 말로 된 줄 · where: 먼저 나온 장소 */
    var week = raw.filter(function (x) { return DOW2.test(bare(P.plain(x).trim())); }).length > 1;
    function look(x) {
      x.r = P.read(x.aside ? '' : (x.name + ' ' + x.when).trim(), { today: x.from === null ? ctx.today : x.from, base: x.from === null ? ctx.base : x.from, cats: ctx.cats, work: ctx.work });
      x.r.title = x.aside ? x.when.slice(0, 100) : x.r.title.replace(ENDING, '$1');
      if (x.place && !x.r.place) { x.r.place = x.place.slice(0, 80); x.r.has.place = true; }
      return x;
    }
    function add(x, i) { x.at = i; x.more = []; x.day = null; out.push(x); return x; }
    function join(x, key, value, i) { x[key] = value; x.more.push(i); return look(x); }
    function put(x) { last = x; name = said = null; if (where && !x.r.place) join(x, 'place', where.text, where.at); where = null; }      /* 언제인지 읽은 일정 하나 */
    function head(x, i, n) { day = n; add(x, i).day = n; name = last = wait = said = where = null; }

    raw.forEach(function (one, i) {
      var t = clean(one, week), x, r, when, m;
      if (!t.text) return;
      x = { name: '', when: t.text, place: '', from: t.dow && day === null ? flow : day, under: day !== null, aside: t.label === 'aside', talk: t.chat || t.label === 'aside' || TALK.test(t.text), sure: false };
      if (t.label === 'where') {
        m = last && !last.r.place ? last : name;
        if (m && !m.r.place) join(m, 'place', t.text, i); else where = { text: t.text, at: i };
        return;
      }
      m = MONTH.exec(t.text);
      if (m) { some = true; x.when = (m[1] ? m[1] + '년 ' : '') + m[2] + '월 1일'; look(x); if (x.r.has.date) { head(x, i, D.num(x.r.date)); return; } x.when = t.text; }
      r = look(x).r; when = r.has.date || r.has.time || r.has.repeat;
      if (when && t.label === 'due' && r.kind !== 'todo') { x.when = t.text + '까지'; r = look(x).r; }
      if (when) { some = x.sure = true; if (t.dow && day === null) flow = D.num(r.date); }
      if (when && !t.label && r.has.date && !r.has.time && !r.has.repeat && !r.has.place && (!r.title || ABOUT.test(r.title))) {      /* 날짜만 — 며칠에 걸친 것이면 바로 아래가 그 제목일 수도 있다 */
        m = !r.title && r.endDate !== r.date; x.from = null; head(x, i, D.num(r.date)); if (m) wait = x;
      } else if (when && (!r.title || (t.label && name))) {                                     /* 언제인지만 */
        if (name) { x = name; x.name = x.when; x.sure = true; put(join(x, 'when', t.label === 'due' ? t.text + '까지' : t.text, i)); wait = null; }
        else { add(x, i).said = said; put(x); wait = x; }
      } else if (when || (r.kind === 'todo' && !x.talk)) { x.sure = true; wait = null; put(add(x, i)); }
      else if (wait && !x.talk && !NOTE.test(t.text)) { x = wait; x.day = null; put(join(x, 'name', t.text, i)); wait = null; }
      else {
        add(x, i);
        if (!x.talk && !NOTE.test(t.text)) name = x; else if (!t.chat && !t.label && !HELLO.test(t.text)) said = x;
      }
    });
    out.forEach(function (x) { if (x.day === null && !x.r.title && x.said) { join(x, 'name', x.said.when, x.said.at); x.said.gone = true; } });      /* 끝내 제목이 없으면 바로 앞의 말로 */
    out = out.filter(function (x) { return !x.gone; });
    out.forEach(function (x) { x.on = x.day === null && !!x.r.title && (x.sure || (!x.talk && (x.under || !some))); });
    return out;
  }

  root.CalLines = { read: read, clean: clean, flat: flat, split: split, MAX: MAX };
})(typeof window !== 'undefined' ? window : globalThis);
