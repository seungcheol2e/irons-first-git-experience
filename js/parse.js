/* IronParse — 글로 적은 운동을 일지로 읽기 (빠른 입력 · 붙여넣기 · Claude가 정리해 준 글)
   한 줄에 운동 하나:  운동명  [무게kg]  횟수회  세트세트      예) 벤치프레스 60kg 10회 5세트 · 풀업 10회 3세트
   · 단위 없이 숫자만 쓰면 차례대로 무게 → 횟수 → 세트 (숫자가 둘이면 횟수 → 세트) · 사이의 x × * 는 있어도 없어도 됨
   · 무게 · 횟수가 다른 세트는 '/'로 잇거나 다음 줄에 숫자만:  스쿼트 100kg 5회 2세트 / 120kg 3회 3세트
     같은 것은 한 번만 써도 됨:  60/70/80kg 10회 · 80kg 10/8/6회 · 세트마다 번호를 붙여도 됨:  1세트 60kg 10회 (다음 줄) 2세트 70kg 8회
   · 한 줄에 쉼표로 이어 적어도 됨:  벤치프레스 60 10 5, 딥스 12 3
   · 날짜 줄 (2026-12-29 · 12월 29일 · 12/29 · 오늘 · 어제) · 운동 시간 줄 (75분 · 1시간 15분) · 제목 줄 (숫자 없는 첫 줄 · '제목: …') · 위치 줄 ('위치: …' · '…에서')
   IronModel.toText가 쓴 글은 그대로 다시 읽힌다. 앞뒤에 다른 말이 붙어 있어도(Claude의 답을 통째로 복사) 그 글이나 링크만 골라 읽는다. */
(function (root) {
  'use strict';
  var F = root.IronFmt, M = root.IronModel;

  var UNITS = [
    ['kg', /^(?:kgs?|㎏|킬로그램|킬로|키로|k)$/i], ['lb', /^(?:lbs?|파운드)$/i],
    ['reps', /^(?:회|번|개|reps?|r)$/i], ['sets', /^(?:세트|셋트|셋|sets?|s)$/i]
  ];
  var SLOT = { kg: 0, reps: 1, sets: 2 }, SLOT_NAMES = ['kg', 'reps', 'sets'];
  function unitOf(u) {
    if (!u) return '';
    for (var i = 0; i < UNITS.length; i++) if (UNITS[i][1].test(u)) return UNITS[i][0];
    return '';
  }

  /* ── 한 줄에서 숫자 토막 찾기 ──
     토막 = 숫자 + (아는 단위). 앞뒤가 빈칸 · 기호 · 줄 끝이라야 한다 → '90초' '45도' '5km' 'T5'처럼 모르는 것이 붙은 숫자는 토막이 아니고 운동명에 남는다 */
  var RE_NUM = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/y;
  var RE_UNIT = /\s*(kgs?|㎏|킬로그램|킬로|키로|lbs?|파운드|회|번|개|reps?|세트|셋트|셋|sets?|k|r|s)(?:씩|으로|로|에|을|를|은|는|도|만|짜리|정도|하고|이랑|랑|요|임|함|했[가-힣]*|하[가-힣]*|[ㅋㅎㅠㅜ]+)*/iy;   /* '10회씩' · '5세트했어' */
  var RE_SEP = /[\s×*@/,，、·|:：\-–—~+()[\].;!?]/, RE_ONLY_SEP = /^[\sx×*@/,，、·|:：\-–—~+()[\].;]*$/i;
  function at(re, s, i) { re.lastIndex = i; return re.exec(s); }
  function endsAt(s, i) { return i >= s.length || RE_SEP.test(s.charAt(i)) || /^x\s*\d/i.test(s.slice(i)); }   /* '10x3'의 x는 사이 기호 */
  function tokenAt(s, i, prevEnd) {
    var before = s.charAt(i - 1), clear = i === 0 || RE_SEP.test(before) || (prevEnd >= 0 && /^\s*x$/i.test(s.slice(prevEnd, i)));
    if (!clear && !/[가-힣]/.test(before)) return null;
    var m = at(RE_NUM, s, i); if (!m) return null;
    var end = i + m[0].length, n = parseFloat(m[0].replace(/,/g, '')), u = at(RE_UNIT, s, end);
    if (u && endsAt(s, end + u[0].length)) return { n: n, u: unitOf(u[1]), weak: /^(?:[krs]|번)$/i.test(u[1]), i: i, end: end + u[0].length };
    return clear && endsAt(s, end) ? { n: n, u: '', weak: true, i: i, end: end } : null;                   /* '벤치60kg'은 읽고 '머신2'는 이름으로 둔다 */
  }
  function scan(s) {
    var toks = [], i = 0, prevEnd = -1, t;
    while (i < s.length) {
      if (!/\d/.test(s.charAt(i))) { i += 1; continue; }
      t = tokenAt(s, i, prevEnd);
      if (t) { toks.push(t); i = prevEnd = t.end; continue; }
      while (i < s.length && /[\d.,]/.test(s.charAt(i))) i += 1;                                            /* 토막이 아닌 숫자는 통째로 건너뛴다 (90초 → 9와 0으로 쪼개지 않게) */
      while (i < s.length && !RE_SEP.test(s.charAt(i))) i += 1;
    }
    return toks;
  }
  /* 토막과 기호를 걷어 낸 나머지 말 */
  function leftover(s, toks) {
    var out = '', from = 0;
    toks.forEach(function (t) { out += s.slice(from, t.i) + ' '; from = t.end; });
    out = trimName((out + s.slice(from)).replace(/(^|\s)[x×*@/,，、·|:：\-–—~+()[\].;]+(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim());
    return /[()[\]]/.test(out) && !/\(.*\)|\[.*\]/.test(out) ? out.replace(/[()[\]]/g, '').trim() : out;   /* 숫자를 걷어 내고 남은 짝 없는 괄호 */
  }
  /* '운동명 숫자…' → { name, spec }. 숫자가 없으면 spec = '' (줄 전체가 이름), 이름이 없으면 name = '' (앞 운동에 이어지는 줄) */
  function splitSpec(t) {
    var toks = scan(t), runs = [], k, pick;
    if (!toks.length) return { name: trimName(t), spec: '' };
    toks.forEach(function (tk) {
      var run = runs[runs.length - 1], last = run && run[run.length - 1];
      if (last && RE_ONLY_SEP.test(t.slice(last.end, tk.i))) run.push(tk); else runs.push([tk]);
    });
    /* 숫자는 단위가 분명한 첫 묶음부터. 단위가 없으면 숫자가 가장 많은 묶음부터 ('인클라인 30 덤벨프레스 22 12 4') */
    for (k = 0; k < runs.length && !pick; k++) if (runs[k].some(function (x) { return x.u && (!x.weak || runs[k].length > 1); })) pick = runs[k];
    if (!pick) pick = runs.reduce(function (a, b) { return b.length > a.length ? b : a; });
    var name = trimName(t.slice(0, pick[0].i)), spec = t.slice(pick[0].i);
    if (!name && runs.length > 1) {                                                                         /* '60kg 벤치프레스 10회 5세트' — 이름이 숫자 사이에 */
      var mid = trimName(t.slice(pick[pick.length - 1].end, runs[runs.indexOf(pick) + 1] ? runs[runs.indexOf(pick) + 1][0].i : t.length));
      if (/[A-Za-z가-힣]{2}/.test(mid) && !RE_FILLER.test(mid)) return { name: mid, spec: t.replace(mid, ' ') };
    }
    return { name: name, spec: spec };
  }
  var RE_FILLER = /^(?:총|합계|각|좌우|양쪽|했(?:음|다|어|어요|습니다)?|함|완료|끝|진행|수행|total|x)$/i;

  /* ── 숫자 토막 → 줄 ──
     줄 하나에는 무게 · 횟수 · 세트가 하나씩만 들어간다. '/'에서는 늘 나누고, 쉼표에서는 한 줄에 다 담을 수 없을 때만 (45kg, 12회, 4세트는 한 줄) · 같은 단위가 또 나와도 나눈다 */
  function groupToks(s, toks) {
    var groups = [], parts = [[]], i;
    for (i = 0; i < toks.length; i++) {
      if (i && s.slice(toks[i - 1].end, toks[i].i).indexOf('/') >= 0) parts.push([]);
      parts[parts.length - 1].push(toks[i]);
    }
    parts.forEach(function (part) {
      var cut = part.length > 3, cur = null, used = {};
      part.forEach(function (t, k) {
        var gap = k ? s.slice(part[k - 1].end, t.i) : '', again = k > 0 && !!t.u && !!used[t.u] && RE_ONLY_SEP.test(gap) && gap.indexOf('(') < 0;
        if (!k || again || (cut && /[,，、;]/.test(gap))) { cur = []; used = {}; groups.push(cur); }
        cur.push(t); if (t.u) used[t.u] = 1;
      });
    });
    return groups;
  }
  function empty() { return { kg: null, reps: null, sets: null }; }
  /* 토막 한 묶음 → 한 줄 { kg, reps, sets }. first = 첫 토막이 들어간 자리 */
  function rowOf(toks, note) {
    var row = empty(), extra = 0, first = '';
    toks.forEach(function (t, k) { if (t.u) { if (row[t.u] === null) { row[t.u] = t.n; if (!k) first = t.u; } else extra += 1; } });
    /* 단위 없는 숫자 — 앞뒤 단위 사이의 빈 자리에 차례대로 (자리가 남으면 무게를 비운다 — 무게는 안 써도 되니까) */
    var i = 0;
    while (i < toks.length) {
      if (toks[i].u) { i += 1; continue; }
      var j = i; while (j < toks.length && !toks[j].u) j += 1;
      var run = toks.slice(i, j), p = i > 0 ? SLOT[toks[i - 1].u] : -1, q = j < toks.length ? SLOT[toks[j].u] : 3;
      var open = SLOT_NAMES.filter(function (k, idx) { return idx > p && idx < q && row[k] === null; });
      if (!open.length) open = ['reps', 'sets', 'kg'].filter(function (k) { return row[k] === null; });
      if (run.length < open.length && open[0] === 'kg' && !(run.length === 2 && looksKg(run[0].n, run[1].n, note))) open = open.slice(1);
      run.forEach(function (t, k) { if (k < open.length) { row[open[k]] = t.n; if (i + k === 0) first = open[k]; } else extra += 1; });
      i = j;
    }
    if (extra) note.extra = true;
    return { row: row, first: first };
  }
  /* 단위 없는 숫자 둘 — 보통은 횟수 → 세트. 앞이 무게일 수밖에 없으면 무게 → 횟수: '12.5 10'(소수점) · '60 10'(세트로 보기엔 뒤가 크다) · '120 5'(횟수로 보기엔 앞이 크다).
     맨몸 운동은 '푸시업 30 10'도 횟수 → 세트 */
  var RE_BODY = /맨몸|푸[시쉬]업|팔굽혀|풀업|턱걸이|친업|딥스|크런치|[싯씻]업|윗몸|플랭크|버피|점핑|레그\s*레이즈|마운틴|브[릿리]지|런지|push[\s-]?ups?|pull[\s-]?ups?|chin[\s-]?ups?|dips?\b|crunch|sit[\s-]?ups?|burpee|bodyweight/i;
  function looksKg(a, b, note) {
    if (a % 1 === 0 && (note.body || !(a > b && (a >= 60 || (a >= 20 && (b >= 7 || note.pairs > 1)))))) return false;
    note.guess.push(F.num(a) + ' ' + F.num(b) + ' → ' + F.num(a) + 'kg ' + F.num(b) + '회');
    return true;
  }
  function rowsOf(s, warn, name) {
    var toks = scan(s), note = { extra: false, guess: [], pairs: 0, body: RE_BODY.test(name || '') };
    if (!toks.length) return [];
    toks.forEach(function (t) { if (t.u === 'lb') { t.u = 'kg'; t.n = Math.round(t.n * 0.45359237 * 10) / 10; warn('파운드(lb)는 kg으로 바꿔 적었어요'); } });
    /* '3x10 @ 60kg' — 영어식 적기: 세트 × 횟수 @ 무게 */
    if (toks.length === 3 && !toks[0].u && !toks[1].u && toks[2].u !== 'sets' && toks[2].u !== 'reps' && s.slice(toks[1].end, toks[2].i).indexOf('@') >= 0) return [{ kg: toks[2].n, reps: toks[1].n, sets: toks[0].n }];
    var groups = groupToks(s, toks), n = groups.length;
    note.pairs = groups.filter(function (g) { return g.length === 2 && !g[0].u && !g[1].u; }).length;
    var got = groups.map(function (g) { return rowOf(g, note); }), rows = got.map(function (r) { return r.row; }), i, k;
    function bare(g) { return g.length === 1 && !g[0].u; }
    function oneEach(from, to) {   /* '10/8/6회 3세트' — 줄 수와 세트 수가 같으면 한 세트씩 */
      var sets = rows[to].sets; if (sets === null) return;
      for (var x = from; x <= to; x++) rows[x].sets = sets === to - from + 1 ? 1 : sets;
    }
    /* '60/70/80kg 10회' — 앞의 숫자들은 뒤에 나온 것과 같은 단위 · 나머지도 같다 */
    for (k = 0; k < n && bare(groups[k]);) k += 1;
    if (k > 0 && k < n) {
      for (i = 0; i < k; i++) { var v = groups[i][0].n; rows[i] = { kg: rows[k].kg, reps: rows[k].reps, sets: rows[k].sets }; rows[i][got[k].first] = v; }
      oneEach(0, k);
    }
    /* '80kg 10/8/6회' — 뒤의 횟수들은 앞과 같은 무게 */
    for (i = 1; i < n; i++) {
      var g = groups[i], prev = groups[i - 1], start = i - 1;
      if (rows[i].kg !== null || rows[i - 1].kg === null || rows[i - 1].sets !== null || got[i].first !== 'reps') continue;
      if (g.length > 1 && prev[prev.length - 1].u && prev.length > 1) continue;                       /* '100kg 5회 / 10회 3세트'의 뒤는 맨몸일 수도 있으니 그대로 */
      rows[i].kg = rows[i - 1].kg;
      while (start > 0 && rows[start - 1].kg === rows[i].kg && rows[start - 1].sets === null) start -= 1;
      if (g.length > 1) oneEach(start, i);
    }
    /* '1세트 60kg 10회' — 세트를 맨 앞에 쓴 줄은 세트 번호일 수 있다 (아래 setNumbers에서 가린다) */
    got.forEach(function (r, x) {
      if (r.first === 'sets' && groups[x].length > 1) rows[x].no = rows[x].sets;
      if (groups[x].length === 2 && !groups[x][0].u && !groups[x][1].u) rows[x].pair = true;
    });
    if (note.extra) warn('남는 숫자가 있어 앞의 것만 읽었어요: ' + s.trim());
    note.guess.forEach(function (w) { warn('이렇게 읽었어요: ' + w); });
    return rows;
  }
  /* 1세트 · 2세트 · 3세트 … 로 번호를 붙여 적은 줄 → 한 세트씩 (2세트 · 3세트를 '두 세트 · 세 세트'로 읽지 않게) */
  function setNumbers(rows) {
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].no !== 1) continue;
      for (var j = i; j < rows.length && rows[j].no === j - i + 1; j++) rows[j].sets = 1;
      i = j - 1;
    }
    rows.forEach(function (r) { delete r.no; });
    return rows;
  }
  /* 한 운동 안에서 어떤 줄은 '60 10'(무게 · 횟수), 어떤 줄은 '80 5'(횟수 · 세트)로 갈리지 않게 — 무게가 있는 운동이면 큰 수가 앞선 숫자 둘은 무게 · 횟수 */
  function samePairs(rows, warn, name) {
    if (!RE_BODY.test(name || '') && rows.some(function (r) { return r.kg !== null; })) rows.forEach(function (r) {
      if (!r.pair || r.kg !== null || r.reps < 20 || r.reps <= r.sets) return;
      r.kg = r.reps; r.reps = r.sets; r.sets = null;
      warn('이렇게 읽었어요: ' + F.num(r.kg) + ' ' + F.num(r.reps) + ' → ' + F.num(r.kg) + 'kg ' + F.num(r.reps) + '회');
    });
    rows.forEach(function (r) { delete r.pair; });
  }
  /* 숫자 부분 → { rows, more }. more = 무게 · 횟수 · 세트가 아닌 말 ('60초' · '휴식 90초' · '힘들었음') */
  function parseRows(spec, warn, name) {
    var more = spec.split('/').map(function (g) { return leftover(g, scan(g)); }).filter(function (m) { return m && !RE_FILLER.test(m); });
    return { rows: rowsOf(spec, warn, name), more: more.join(' ') };
  }

  var DOW = '(?:\\(\\s*[월화수목금토일]\\s*(?:요일)?\\s*\\)|[월화수목금토일]요일)';
  var RE_YMD = /(\d{4})\s*(?:[-./]|년)\s*(\d{1,2})\s*(?:[-./]|월)\s*(\d{1,2})\s*일?/;
  var RE_MD_KO = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/;
  var RE_MD_SLASH = /^(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*\/|\d)/;
  var RE_REL = /^(오늘|어제|그제|그저께)(?![가-힣])/;

  function mkDate(y, mo, d) { var s = y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d; return F.parseDate(s) ? s : ''; }
  /* 해가 없는 날짜 — 올해로 보되, 내일보다 뒤면 지난해 (1월에 '12월 30일'을 적는 경우) */
  function guessYear(mo, d, today) {
    var y = +today.slice(0, 4), s = mkDate(y, mo, d);
    if (s && s > M.addDays(today, 1)) s = mkDate(y - 1, mo, d) || s;
    return s;
  }
  /* 줄 맨 앞의 날짜를 떼어 낸다 → { date, rest } (없으면 null). 해가 없는 '12/29' 꼴은 여기서 읽지 않는다 (숫자 줄과 헷갈림) */
  function leadingDate(t, today) {
    var m = RE_REL.exec(t);
    if (m) return { date: M.addDays(today, m[1] === '오늘' ? 0 : m[1] === '어제' ? -1 : -2), rest: t.slice(m[0].length) };
    m = RE_YMD.exec(t);
    if (m && m.index === 0) { var s = mkDate(+m[1], +m[2], +m[3]); if (s) return { date: s, rest: t.slice(m[0].length) }; }
    m = RE_MD_KO.exec(t);
    if (m && m.index === 0) { var s2 = guessYear(+m[1], +m[2], today); if (s2) return { date: s2, rest: t.slice(m[0].length) }; }
    return null;
  }
  /* 글 맨 앞(아직 운동이 없을 때)에서만 날짜로 보는 짧은 꼴 — '12/29 가슴' · '12.29(화)' · '26.12.29' · '261229' */
  function headDate(t, today) {
    var m = /^(?:20)?(\d{2})(\d{2})(\d{2})(?!\d)/.exec(t) || /^(\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})(?![\d/])/.exec(t), s = '', rest;
    if (m && Math.abs(2000 + +m[1] - +today.slice(0, 4)) <= 5) s = mkDate(2000 + +m[1], +m[2], +m[3]);
    if (!s && (m = RE_MD_SLASH.exec(t))) { rest = t.slice(m[0].length); if (/^\s*(?:$|[(가-힣A-WYZa-wyz])/.test(rest)) s = guessYear(+m[1], +m[2], today); if (s && s < M.addDays(today, -200)) s = ''; }   /* '1/2 스쿼트'는 운동명 */
    if (!s && (m = /^(\d{1,2})\.\s?(\d{1,2})\.?(?=\s|$|\()/.exec(t))) {
      rest = t.slice(m[0].length);
      if (new RegExp('^\\s*' + DOW).test(rest) || (m[2].length === 2 && !/\d/.test(rest))) s = guessYear(+m[1], +m[2], today);
    }
    return s ? { date: s, rest: t.slice(m[0].length) } : null;
  }
  /* 글에서 운동 시간을 떼어 낸다 → { minutes, rest } (없으면 null) */
  function takeDuration(t) {
    var m = /(\d+(?:\.\d+)?)\s*시간(?:\s*(\d+)\s*분)?/.exec(t);
    if (m) return { minutes: Math.round(parseFloat(m[1]) * 60) + (m[2] ? +m[2] : 0), rest: t.replace(m[0], ' ') };
    m = /(\d+)\s*분/.exec(t);
    if (m) return { minutes: +m[1], rest: t.replace(m[0], ' ') };
    m = /(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?(?![a-z])(?:\s*(\d+)\s*m(?:ins?|inutes?)?(?![a-z]))?/i.exec(t);
    if (m) return { minutes: Math.round(parseFloat(m[1]) * 60) + (m[2] ? +m[2] : 0), rest: t.replace(m[0], ' ') };
    m = /(\d+)\s*m(?:ins?|inutes?)(?![a-z])/i.exec(t);
    if (m) return { minutes: +m[1], rest: t.replace(m[0], ' ') };
    m = /(?:^|\s)(\d{1,2}):(\d{2})(?=\s|$)/.exec(t);
    if (m) return { minutes: +m[1] * 60 + +m[2], rest: t.replace(m[0], ' ') };
    return null;
  }
  var LABELS = /(날짜|일자|운동\s*시간|소요\s*시간|시간|운동\s*기록|운동\s*일지|운동|기록|일지|총|date|duration|time)\s*[:：]?/gi;
  /* 날짜 · 요일 · 운동 시간만 있는 줄인가 → { date?, minutes? } (다른 말이 섞여 있으면 null) */
  function metaLine(t, today) {
    var out = {}, rest = t, hit = false;
    var ld = leadingDate(rest.replace(/^(날짜|일자|date)\s*[:：]?\s*/i, ''), today);
    if (ld) { out.date = ld.date; rest = ld.rest; hit = true; }
    else {
      var ms = RE_MD_SLASH.exec(rest.trim());
      if (ms) { var s = guessYear(+ms[1], +ms[2], today); if (s) { out.date = s; rest = rest.trim().slice(ms[0].length); hit = true; } }
    }
    rest = rest.replace(new RegExp(DOW, 'g'), ' ');
    var du = takeDuration(rest);
    if (du) { out.minutes = du.minutes; rest = du.rest; hit = true; }
    rest = rest.replace(LABELS, ' ').replace(/[·•|,/\-–—~:：()\s]+/g, '');
    return hit && !rest ? out : null;
  }

  var RE_PARTS = /^(?:(?:가슴|등|어깨|하체|상체|전신|팔|이두|삼두|복근|코어|엉덩이|둔근|힙|무분할|push|pull|legs?|upper|lower|full\s*body)(?:\s*(?:운동|데이|day))?[\s·,&+/]*)+$/i;
  /* '동네헬스장에서 가슴' · '집에서' · '스포츠짐 강남점' → { place, rest } (장소로 볼 수 없으면 null) */
  var RE_GYM = /(?:헬스장|헬스클럽|체육관|피트니스|휘트니스|fitness|gym)(?:\s*\S{1,10}점)?$|\s\S{2,10}점$/i;   /* '…헬스장' · '스포애니 강남점' */
  function placePhrase(t) {
    var m = /^(\S.{0,39}?)에서(?:\s+(.+))?$/.exec(t);
    if (m) return { place: m[1], rest: (m[2] || '').replace(/^(?:운동|함|했[가-힣]*|하고\s*옴)(?:\s*(?:함|했[가-힣]*))?[.!~]*$/, '') };
    return RE_GYM.test(t) ? { place: t, rest: '' } : null;
  }

  var RE_MARKER = /^\s*(?:[-•*▪▸◦]\s*(?=\D)|\d{1,2}[.)](?:\s+|(?=[^\d\s]))|[①-⑳]\s*|[✅☑✔]\uFE0F?\s*)/;   /* '- ' · '1. ' · '1)벤치' · '①' ('1.5kg'은 아니다) */
  var RE_HEADER = /^(workout\s*log|iron\s*log|운동\s*일지|오운완)\s*$/i;
  var RE_SUMMARY = /^(\d+\s*종목|(총\s*)?볼륨\s*[:：]?\s*[\d,.]+\s*kg)/i;
  var RE_TITLE = /^(?:제목|부위|title)\s*[:：]\s*(.+)$/i;
  var RE_PLACE = /^(?:(?:위치|장소)(?:\s*[:：]\s*|\s+)|(?:헬스장|체육관|location|place|gym)\s*[:：]\s*|\uD83D\uDCCD\s*)(\S.*)$/i;   /* '위치: 동네 헬스장' · '장소 …' · '📍 …' */
  var RE_TAGS = /^(?:#[^\s#]+\s*)+$/;                                        /* '#오운완 #헬스' */
  var RE_LINK_LINE = /^(?:[-•*]\s*)?(?:\[[^\]]*\]\()?https?:\/\/|^IRON LOG에서 열기/i;

  function trimName(s) {
    var t = s.replace(/[\s:：\-–—·|,+@~(\[]+$/, '').replace(/^[\s:：\-–—·|,)\]]+/, '');
    return t.replace(/(\S)\s+[x×*@]$/i, '$1');   /* '플랭크 60초 x 3세트' → 이름에서 사이 기호 x를 뗀다 */
  }

  /* 앱이 쓴 글(IronModel.toText)이 들어 있는가 — 그러면 모양대로 정확히 읽는다 (운동명에 숫자가 있어도 · 천 단위 쉼표가 있어도 틀리지 않게).
     모양이 조금이라도 다르면 null → 아래의 너그러운 읽기로 넘어간다 */
  var RE_C_DATE = /^(\d{4})\.(\d{2})\.(\d{2}) \([일월화수목금토]\)(?: · (.+))?$/;
  var RE_C_DUR = /^(?:(\d+)시간)?(?: ?(\d+)분)?$/;
  var RE_C_ROW = /^(?:(\d[\d,]*(?:\.\d+)?)kg)?(?:(?:^| × )(\d[\d,]*)회)?(?:(?:^| × )(\d[\d,]*)세트)?$/;
  function canonRow(spec) {
    var m = spec ? RE_C_ROW.exec(spec) : null;
    if (!m || (!m[1] && !m[2] && !m[3])) return null;
    function n(v) { return v ? parseFloat(v.replace(/,/g, '')) : null; }
    return { kg: n(m[1]), reps: n(m[2]), sets: n(m[3]) };
  }
  function parseCanonical(text) {
    var lines = cutCanonical(toLines(text));
    if (!lines) return null;
    lines = lines.map(function (l) { return l.replace(/\s+$/, ''); });
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    if (lines.length < 2) return null;
    var dm = RE_C_DATE.exec(lines[1]), date = dm ? mkDate(+dm[1], +dm[2], +dm[3]) : '';
    if (!date) return null;
    var raw = { date: date, minutes: 0, title: '', place: '', exercises: [] }, i = 2, pm;
    if (dm[4]) { var du = RE_C_DUR.exec(dm[4]); if (!du || (!du[1] && !du[2])) return null; raw.minutes = (+du[1] || 0) * 60 + (+du[2] || 0); }
    if (i < lines.length && lines[i] && !(lines[i].indexOf('위치: ') === 0 && !lines[i + 1])) { raw.title = lines[i]; i += 1; }
    if (i < lines.length && (pm = /^위치: (\S.*)$/.exec(lines[i]))) { raw.place = pm[1]; i += 1; }
    if (i < lines.length && lines[i]) return null;          /* 머리(날짜 · 제목) 다음은 빈 줄이어야 한다 */
    for (i += 1; i < lines.length && lines[i]; i++) {
      var em = /^(\d+)\. (\S.*)$/.exec(lines[i]), rm = em ? null : /^ {3}(\S.*)$/.exec(lines[i]);
      if (em) {
        if (+em[1] !== raw.exercises.length + 1) return null;
        var rest = em[2], cut = rest.lastIndexOf(' — '), one = cut > 0 ? canonRow(rest.slice(cut + 3)) : null;
        raw.exercises.push(one ? { name: rest.slice(0, cut), rows: [one] } : { name: rest, rows: [] });
      } else if (rm && raw.exercises.length) {
        var row = canonRow(rm[1]);
        if (!row) return null;
        raw.exercises[raw.exercises.length - 1].rows.push(row);
      } else return null;
    }
    if (i < lines.length && !(i === lines.length - 2 && RE_SUMMARY.test(lines[i + 1]))) return null;   /* 끝에는 요약 한 줄만 */
    var log = M.normalizeLog(raw);
    return { log: log, warnings: [], found: { date: true, minutes: raw.minutes > 0, title: !!log.title, place: !!log.place, exercises: F.visibleExercises(log).length } };
  }

  /* 글을 줄로 — 줄바꿈을 맞추고 보이지 않는 글자를 뺀다. 줄 · 글이 터무니없이 길면 자른다 (잘못 붙여넣은 큰 글에 화면이 멈추지 않게) */
  var MAX_LINE = 2000, MAX_LINES = 2000;
  function toLines(text) {
    var all = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out = all.slice(0, MAX_LINES).map(function (l) { return l.slice(0, MAX_LINE).replace(/[\u200B\uFEFF]/g, ''); });
    out.cut = all.length > MAX_LINES || all.some(function (l) { return l.length > MAX_LINE; });
    return out;
  }

  /* 앱이 쓴 글만 오려 낸다 — 'WORKOUT LOG' 줄부터 요약 줄(또는 코드 상자 끝)까지. 없으면 null */
  var RE_FENCE = /^\s*(?:```|~~~)/;
  function cutCanonical(lines) {
    var a = 0, b;
    while (a < lines.length && lines[a].trim() !== 'WORKOUT LOG') a += 1;
    if (a >= lines.length) return null;
    for (b = a + 1; b < lines.length; b++) {
      if (RE_FENCE.test(lines[b])) break;
      if (RE_SUMMARY.test(lines[b]) && !lines[b - 1].trim()) { b += 1; break; }
    }
    return ['WORKOUT LOG'].concat(lines.slice(a + 1, b));
  }

  /* 글 → { log, warnings, found:{ date, minutes, title, place, exercises } }. today = 'YYYY-MM-DD' (시험용 · 안 주면 오늘) */
  function parseText(text, opts) {
    var canon = parseCanonical(text);
    if (canon) return canon;
    var today = (opts && opts.today) || M.today();
    var warnings = [], seen = {};
    function warn(w) { if (!seen[w]) { seen[w] = 1; warnings.push(w); } }
    var raw = { date: '', minutes: 0, title: '', place: '', exercises: [] }, found = { date: false, minutes: false, title: false, place: false, exercises: 0 };
    var lines = toLines(text);
    if (lines.cut) warn('글이 너무 길어 앞부분만 읽었어요');
    lines = lines.map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    lines = lines.filter(function (l) { return !RE_FENCE.test(l) && !RE_LINK_LINE.test(l) && !RE_TAGS.test(l); });   /* 코드 상자 표시 · 링크 · 해시태그 줄은 운동이 아니다 */
    lines = Array.prototype.concat.apply([], lines.map(splitLine));

    /* 운동명 + 숫자가 다 있는 토막인가 */
    function holdsExercise(part) {
      var ld = leadingDate(part, today), body = trimName(ld ? ld.rest : part);
      if (!body || metaLine(body, today)) return false;
      var sp = splitSpec(body);
      return !!sp.name && !!sp.spec;
    }
    /* '벤치 60 10 5, 딥스 12 3' → 운동마다 한 줄로. 쉼표 뒤가 새 운동이고 앞도 운동 · 날짜 · 시간일 때만 가른다 (운동명 속 쉼표 · 무게를 나누는 '/'는 그대로) */
    function splitLine(line) {
      var re = /[,，、;/+]\s*|(?:\s*(?:하고|그리고|이랑|다음에?)|\s+(?:and|then))\s+/gi, cuts = [], out = [], start = 0, m;
      while ((m = re.exec(line))) cuts.push([m.index, m.index + m[0].length]);
      cuts.forEach(function (c, k) {
        var left = line.slice(start, c[0]).replace(RE_MARKER, '').trim(), right = line.slice(c[1], k + 1 < cuts.length ? cuts[k + 1][0] : line.length).trim();
        if (left && !holdsExercise(right) && /^[^\d+]/.test(line.slice(c[1]).trim())) right = line.slice(c[1]).trim();   /* '딥스 +5kg 10회'처럼 뒤에 기호가 더 있는 것 */
        if (left && holdsExercise(right) && (holdsExercise(left) || metaLine(left, today) || leadingDate(left, today))) { out.push(line.slice(start, c[0]).trim()); start = c[1]; }
      });
      out.push(line.slice(start).trim());
      return out;
    }

    /* 이름 없이 숫자만 있는 줄인가 (앞줄 운동의 세트) */
    function isContinuation(line) { var t = line.replace(RE_MARKER, ''), sp = splitSpec(t); return !sp.name && !!sp.spec && !metaLine(t, today) && !RE_SUMMARY.test(t) && !leadingDate(t, today); }

    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].replace(RE_MARKER, '').trim();
      if (!t || RE_HEADER.test(t)) continue;
      if (RE_SUMMARY.test(t)) continue;

      var meta = metaLine(t, today);
      if (meta) {
        if (meta.date && !found.date) { raw.date = meta.date; found.date = true; }
        if (meta.minutes !== undefined && !found.minutes) { raw.minutes = meta.minutes; found.minutes = true; }
        continue;
      }
      var ld = leadingDate(t, today) || (!found.date && !raw.exercises.length ? headDate(t, today) : null);
      if (ld) {   /* '오늘 가슴 삼두' · '2026-12-29 등' — 날짜를 떼고 나머지를 이어서 읽는다 */
        if (!found.date) { raw.date = ld.date; found.date = true; }
        t = trimName(ld.rest.replace(new RegExp('^\\s*' + DOW), ''));
        var du = /\d/.test(t) && !raw.exercises.length ? takeDuration(t) : null;
        if (du && !/\d/.test(du.rest)) { if (!found.minutes) { raw.minutes = du.minutes; found.minutes = true; } t = trimName(du.rest); }
        if (!t || RE_HEADER.test(t)) continue;
      }
      if (/\d/.test(t) && !raw.exercises.length && !found.minutes) {   /* '동네헬스장에서 가슴 1시간' · '하체 75분' ('유산소 30분'은 운동) */
        var dt = takeDuration(t), left = dt ? trimName(dt.rest).replace(/\s+/g, ' ') : '';
        if (left && !/\d/.test(left) && (RE_PARTS.test(left) || placePhrase(left))) { raw.minutes = dt.minutes; found.minutes = true; t = left; }
      }
      var tm = RE_TITLE.exec(t);
      if (tm) { raw.title = tm[1]; found.title = true; continue; }
      var pm = RE_PLACE.exec(t);
      if (pm) { raw.place = pm[1]; found.place = true; continue; }

      if (!/\d/.test(t)) {   /* 숫자 없는 줄 — 다음 줄이 숫자 줄이면 운동명 · 아니면 (아직 운동이 없을 때) 제목 */
        var next = lines[i + 1], follows = !!next && isContinuation(next), where = !follows && !raw.exercises.length && !found.place ? placePhrase(t) : null;
        if (where) { raw.place = where.place; found.place = true; t = where.rest; if (!t) continue; }
        if (follows) raw.exercises.push({ name: t, rows: [] });
        else if (!raw.exercises.length && !found.title) { raw.title = t; found.title = true; }
        else raw.exercises.push({ name: t, rows: [] });
        continue;
      }

      var sp = splitSpec(t), name = sp.name, last = raw.exercises[raw.exercises.length - 1], read = sp.spec ? parseRows(sp.spec, warn, name || (last && last.name)) : { rows: [], more: '' };
      if (!name) {   /* 숫자만 있는 줄 → 앞 운동의 세트 */
        if (last && read.rows.length) Array.prototype.push.apply(last.rows, read.rows);
        else if (read.rows.length && /[A-Za-z가-힣]{2}/.test(read.more)) { raw.exercises.push({ name: read.more, rows: read.rows }); read.more = ''; }   /* '20회 5세트 스쿼트' */
        else if (read.rows.length) { warn('운동명이 없는 줄은 건너뛰었어요: ' + t); continue; }
      } else {
        if (read.more && !read.rows.some(function (r) { return r.reps !== null; }) && /^(?:\d+(?:\.\d+)?\s*[A-Za-z가-힣%]{1,4}\s*)+$/.test(read.more)) { name += ' ' + read.more; read.more = ''; }   /* '플랭크 3세트 60초' → 운동명 '플랭크 60초' */
        raw.exercises.push({ name: name, rows: read.rows });
      }
      if (read.more) warn('이 말은 넣지 않았어요: ' + read.more);
    }

    raw.exercises.forEach(function (e) { setNumbers(e.rows); samePairs(e.rows, warn, e.name); });
    if (raw.exercises.length > M.LIMITS.exercises) warn('운동은 ' + M.LIMITS.exercises + '개까지만 읽었어요');
    var log = M.normalizeLog(raw);
    if (!found.date) log.date = today;
    found.exercises = F.visibleExercises(log).length;
    return { log: log, warnings: warnings, found: found };
  }

  /* 붙여넣은 것이 무엇이든 읽는다 → { kind:'log'|'backup'|'none', log?, dated? (날짜가 적혀 있었는지), logs?, settings?, warnings }
     · JSON 일지 하나 ({date, exercises}) · 감싼 것 ({log, settings}) · 백업 ({app:'iron-log', logs:[…]}) · 링크 (…#log=…) · 글 */
  function parseAny(text, opts) {
    var s = String(text || '').trim();
    if (!s) return { kind: 'none', warnings: [] };
    /* 링크가 들어 있으면 그 안의 일지가 가장 정확하다 (Claude의 답을 통째로 복사한 경우도) */
    var hm = /[#&?]log=([A-Za-z0-9_\-]+)/.exec(s);
    if (hm) {
      var p = M.decodePayload(hm[1]), got = p ? fromObject(p) : null;
      if (got && got.kind !== 'none') return got;
      if (!/\s/.test(s)) return { kind: 'none', warnings: ['링크를 읽지 못했어요 (잘렸거나 깨졌어요)'] };
    }
    if (/^(?:```|~~~)/.test(s)) {   /* 코드 상자에 든 JSON */
      var from = s.indexOf('\n'), to = s.lastIndexOf(s.slice(0, 3)), inner = from > 0 && to > from ? s.slice(from, to).trim() : '';
      if (/^[{[]/.test(inner)) s = inner;
    }
    if (/^[{[]/.test(s)) {
      try { return fromObject(JSON.parse(s)); } catch (e) { return { kind: 'none', warnings: ['JSON을 읽지 못했어요 (잘렸거나 깨졌어요)'] }; }
    }
    var r = parseText(s, opts);
    if (!r.found.exercises && !r.found.title && !r.found.place && !r.found.minutes) return { kind: 'none', warnings: r.warnings.concat(['운동을 찾지 못했어요']) };
    return { kind: 'log', log: r.log, dated: r.found.date, warnings: r.warnings };
  }
  function fromObject(o) {
    if (Array.isArray(o)) o = { logs: o };
    if (o && Array.isArray(o.logs)) {
      var logs = o.logs.map(M.normalizeLog).filter(function (l) { return l && !M.isEmpty(l); });
      return logs.length ? { kind: 'backup', logs: logs, settings: o.settings && typeof o.settings === 'object' ? o.settings : null, warnings: [] }
        : { kind: 'none', warnings: ['백업에 일지가 없어요'] };
    }
    var src = o && o.log && typeof o.log === 'object' ? o.log : o;
    var log = src && Array.isArray(src.exercises) ? M.normalizeLog(src) : null;
    if (!log) return { kind: 'none', warnings: ['일지 모양이 아니에요'] };
    return { kind: 'log', log: log, dated: !!M.cleanDate(src.date), settings: o && o.settings && typeof o.settings === 'object' ? o.settings : null, view: o && typeof o.view === 'string' ? o.view : '', warnings: [] };
  }

  root.IronParse = { parseText: parseText, parseCanonical: parseCanonical, parseAny: parseAny, fromObject: fromObject };
})(typeof window !== 'undefined' ? window : globalThis);
