/* IronModel — 일지 데이터 (스키마 v1) · 다듬기 · 텍스트로 쓰기 · 링크에 담기
   일지 하나 = { v:1, date:'YYYY-MM-DD', minutes:운동 시간(분 · 없으면 0), title:제목(없으면 ''), place:운동한 곳(없으면 ''),
                exercises:[{ name:운동명, rows:[{ kg:무게(없으면 null), reps:횟수, minutes:시간(분), sets:세트 }] }] }
   횟수와 시간(분)은 한 줄에 하나만 — 유산소 · 버티기는 횟수 대신 분으로 적는다.
   앱 안에서는 여기에 id · createdAt · updatedAt이 붙는다 (밖으로 내보낼 땐 뗀다 — exportLog). */
(function (root) {
  'use strict';
  var F = root.IronFmt;
  var SCHEMA = 1;
  var LIMITS = { exercises: 40, rows: 12, name: 60, title: 40, place: 40, kg: 2000, reps: 9999, sets: 999, minutes: 1440 };

  var idSeq = 0;
  function newId() { idSeq += 1; return Date.now().toString(36) + '-' + idSeq.toString(36) + Math.random().toString(36).slice(2, 7); }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function today() { return ymd(new Date()); }
  function addDays(s, n) { var d = F.parseDate(s) || new Date(); d.setDate(d.getDate() + n); return ymd(d); }

  /* 숫자 다듬기 — 양수만 · 범위 안으로 · step 단위로 반올림 (아니면 null) */
  function cleanNum(v, max, step) {
    if (typeof v === 'string') v = v.replace(/,/g, '.').trim();
    if (v === '' || v === null || v === undefined || typeof v === 'boolean') return null;
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return null;
    n = Math.round(n / step) * step;
    n = Math.round(n * 100) / 100;
    if (n <= 0) return null;
    return Math.min(n, max);
  }
  function cleanText(v, max) {
    if (v === null || v === undefined) return '';
    var s = String(v).replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.normalize) s = s.normalize('NFC');   /* 맥에서 온 글은 'ㅂㅔㄴ'처럼 풀려 있을 수 있다 */
    return Array.from(s).slice(0, max).join('').trim();
  }
  function cleanDate(v) { return F.parseDate(typeof v === 'string' ? v.trim() : '') ? v.trim() : ''; }

  /* 밖에서 온 id는 글자 · 숫자 · '-'만 받고, 겹치면 새로 붙인다 — 화면은 id로 찾아 고치므로 둘이 같으면 엉뚱한 운동이 바뀐다 */
  function cleanId(v, seen) {
    var id = typeof v === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(v) && !seen[v] ? v : newId();
    seen[id] = 1;
    return id;
  }

  /* 줄의 값 — 여기서만 정한다 (밖으로 내보내는 차례이기도 하다) */
  var ROW = [['kg', 0.01], ['reps', 1], ['minutes', 1], ['sets', 1]];
  /* 줄 하나 다듬기 · 베끼기 (id는 따로 준다) */
  function cleanRow(r, id) {
    var out = { id: id || newId() };
    ROW.forEach(function (f) { out[f[0]] = r ? cleanNum(r[f[0]], LIMITS[f[0]], f[1]) : null; });
    if (out.reps) out.minutes = null;
    return out;
  }
  function copyRow(r) { return cleanRow(r); }
  function rowHasValue(r) { return !!r && ROW.some(function (f) { return !!r[f[0]]; }); }
  /* 값이 있는 것만 (링크 · 백업에 담는 모양) */
  function rowValues(r) { var o = {}; ROW.forEach(function (f) { if (r[f[0]]) o[f[0]] = r[f[0]]; }); return o; }

  /* 보통 횟수가 아니라 시간으로 재는 운동의 이름인가 (유산소 · 구기 · 요가 · 스트레칭). 낱말만 겹치는 근력 운동(자전거 크런치 · 워킹 런지 · 매달리기)은 아니다.
     여기 없는 이름도 화면의 '분으로 적기'로 바꾸거나, 한 번 분으로 적어 두면 다음부터 그렇게 나온다 */
  var RE_TIMED = new RegExp('자전거|[사싸]이클|바이크|스피닝|[러런]닝|런(?=$|[\\s\\d(])|트레드\\s*밀|달리기|뛰기|조깅|마라톤|걷기|산책|워킹|등산|하이킹|트[레래]킹|계단|스텝\\s*밀|스[테텝]퍼|마이\\s*마운틴|[일엘]립티[컬칼]|크로스\\s*트레이너|로[잉윙]\\s*머신|스키\\s*(?:에르그|머신)|줄넘기|수영|스케이트' +
    '|^(?:준비|정리)\\s*운동$|^(?:워밍|웜)\\s*업$|^쿨\\s*다운$|유산소|인터벌|타바타|[서써]킷|에어로빅|줌바|댄스|축구|풋살|농구|배구|족구|배드민턴|테니스|탁구|스쿼시|골프|복싱|주짓수|클라이밍|크로스핏|요가|필라테스|스트레칭|폼\\s*롤[러링]' +
    '|cardio|hiit|tabata|\\b(?:bik(?:e|ing)|cycl(?:e|ing)|spin(?:ning)?|run(?:ning)?|jog(?:ging)?|walk(?:ing)?|hik(?:e|ing)|swim(?:ming)?|stairs?|rower|yoga|pilates|boxing|stretch(?:ing)?)\\b|treadmill|stair\\s*master|step\\s*mill|stepper|elliptical|rowing\\s*machine|ski\\s*erg|jump\\s*rope', 'i');
  var RE_NOT_TIMED = /크런치|런지|스쿼트|데드리프트|프레스|레이즈|플랭크|푸[시쉬]업|풀업|버피|매달리기|(?:벌려|멀리|높이)\s*뛰기|마운틴\s*클라이|밴드|몬스터|파머|crunch|lunge|squat|deadlift|press|raise|plank|farmer|monster|duck|crab|bear|wall|hand/i;
  function byTime(name) { return RE_TIMED.test(name) && !RE_NOT_TIMED.test(name); }

  function blankRow() { return cleanRow(null); }
  function blankExercise() { return { id: newId(), name: '', by: '', rows: [blankRow()] }; }
  function blankLog(date) {
    var now = Date.now();
    return { id: newId(), v: SCHEMA, date: cleanDate(date) || today(), minutes: 0, title: '', place: '', exercises: [blankExercise()], createdAt: now, updatedAt: now };
  }

  /* 어떤 값이 오든 (링크 · 붙여넣기 · 저장된 것 · 스킬이 만든 것) 앱이 쓰는 모양으로 — 못 쓰는 값은 버린다. 객체가 아니면 null */
  function normalizeLog(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var now = Date.now(), seen = Object.create(null);
    var log = {
      id: cleanId(raw.id, seen),
      v: SCHEMA,
      date: cleanDate(raw.date) || today(),
      minutes: cleanNum(raw.minutes, LIMITS.minutes, 1) || 0,
      title: cleanText(raw.title, LIMITS.title),
      place: cleanText(raw.place, LIMITS.place),
      from: typeof raw.from === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.from) ? raw.from : '',   /* 링크 · 스킬이 준 파일에서 온 일지면 그 표시 (IronApp.takeIncoming) */
      exercises: [],
      createdAt: typeof raw.createdAt === 'number' && isFinite(raw.createdAt) ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'number' && isFinite(raw.updatedAt) ? raw.updatedAt : now
    };
    var exs = Array.isArray(raw.exercises) ? raw.exercises.slice(0, LIMITS.exercises) : [];
    exs.forEach(function (ex) {
      if (!ex || typeof ex !== 'object') return;
      var rows = Array.isArray(ex.rows) ? ex.rows.slice(0, LIMITS.rows) : [];
      /* by = 손으로 고른 재는 방식 ('minutes' | 'reps' · 안 골랐으면 '') — 화면에만 쓰고 내보내지 않는다 */
      var out = { id: cleanId(ex.id, seen), name: cleanText(ex.name, LIMITS.name), by: ex.by === 'minutes' || ex.by === 'reps' ? ex.by : '', rows: [] };
      rows.forEach(function (r) { if (r && typeof r === 'object') out.rows.push(cleanRow(r, cleanId(r.id, seen))); });
      if (!out.rows.length) out.rows.push(blankRow());
      log.exercises.push(out);
    });
    return log;
  }

  /* 적은 것이 하나도 없는 일지인가 (운동명 · 숫자 · 제목 · 위치 · 시간 모두 비어 있음) */
  function isEmpty(log) {
    if (!log) return true;
    if (log.title || log.place || log.minutes) return false;
    return !(log.exercises || []).some(function (ex) { return ex.name || ex.rows.some(rowHasValue); });
  }

  /* 밖으로 내보내는 모양 — id · 시각 · 빈 운동 · 빈 줄을 떼고 값이 있는 것만 (링크 · 백업 · 스킬과 같은 스키마) */
  function exportLog(log) {
    var out = { v: SCHEMA, date: log.date };
    if (log.minutes) out.minutes = log.minutes;
    if (log.title) out.title = log.title;
    if (log.place) out.place = log.place;
    out.exercises = F.visibleExercises(log).map(function (ex) {
      return { name: ex.name, rows: ex.rows.map(rowValues) };
    });
    return out;
  }
  /* 글 → 짧은 표시 (같은 글이면 늘 같은 것 · 비밀용이 아니다) */
  function fingerprint(text) {
    var a = 0x811c9dc5, b = 0x1000193, i, c;
    for (i = 0; i < text.length; i++) { c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b + c, 0x5bd1e995) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
    return a.toString(36) + b.toString(36);
  }
  function contentKey(log) { return JSON.stringify(exportLog(log)); }   /* 같은 내용이면 같은 글 */
  function sameContent(a, b) { return contentKey(a) === contentKey(b); }

  /* 일지 → 정해진 모양의 글 (인스타그램 글 · 메모에 붙여넣기 좋게). parseText가 그대로 다시 읽는다 */
  function toText(log) {
    var d = F.dateParts(log.date), dur = F.duration(log.minutes), lines = ['WORKOUT LOG'];
    lines.push((d ? d.ymd + ' (' + d.dow + ')' : log.date) + (dur ? ' · ' + dur : ''));
    if (log.title) lines.push(log.title);
    if (log.place) lines.push('위치: ' + log.place);
    var exs = F.visibleExercises(log);
    if (exs.length) lines.push('');
    exs.forEach(function (ex, i) {
      var n = (i + 1) + '. ' + ex.name;
      if (ex.rows.length <= 1) lines.push(n + (ex.rows.length ? ' — ' + F.rowText(ex.rows[0]) : ''));
      else { lines.push(n); ex.rows.forEach(function (r) { lines.push('   ' + F.rowText(r)); }); }
    });
    var st = F.stats(log), sum = [];
    if (st.exercises) sum.push(st.exercises + '종목');
    if (st.sets) sum.push(F.num(st.sets) + '세트');
    if (st.volume) sum.push('볼륨 ' + F.num(st.volume) + 'kg');
    if (sum.length) { lines.push(''); lines.push(sum.join(' · ')); }
    return lines.join('\n');
  }

  /* 링크에 담기 — JSON을 UTF-8 base64url로 (주소 뒤 #log=…) */
  function b64urlEncode(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
    while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  function encodePayload(payload) { return b64urlEncode(JSON.stringify(payload)); }
  /* 못 읽으면 null (깨진 링크 · 너무 긴 것) */
  function decodePayload(s) {
    if (typeof s !== 'string' || !s || s.length > 60000) return null;
    try { var v = JSON.parse(b64urlDecode(s)); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
  }

  root.IronModel = {
    SCHEMA: SCHEMA, LIMITS: LIMITS, newId: newId, today: today, addDays: addDays, ymd: ymd,
    cleanNum: cleanNum, cleanText: cleanText, cleanDate: cleanDate,
    blankRow: blankRow, copyRow: copyRow, rowHasValue: rowHasValue, rowValues: rowValues, blankExercise: blankExercise, blankLog: blankLog, byTime: byTime,
    normalizeLog: normalizeLog, isEmpty: isEmpty, exportLog: exportLog, contentKey: contentKey, fingerprint: fingerprint, sameContent: sameContent,
    toText: toText, encodePayload: encodePayload, decodePayload: decodePayload
  };
})(typeof window !== 'undefined' ? window : globalThis);
