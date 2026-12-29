/* IronParse — 글로 적은 운동을 일지로 읽기 (빠른 입력 · 붙여넣기 · Claude가 정리해 준 글)
   한 줄에 운동 하나:  운동명  [무게kg]  횟수회  세트세트      예) 벤치프레스 60kg 10회 5세트 · 풀업 10회 3세트
   · 단위 없이 숫자만 쓰면 차례대로 무게 → 횟수 → 세트 (숫자가 둘이면 횟수 → 세트) · 사이의 x × * 는 있어도 없어도 됨
   · 무게 · 횟수가 다른 세트는 '/'로 잇거나 다음 줄에 숫자만:  스쿼트 100kg 5회 2세트 / 120kg 3회 3세트
   · 날짜 줄 (2026-12-29 · 12월 29일 · 오늘 · 어제) · 운동 시간 줄 (75분 · 1시간 15분) · 제목 줄 (숫자 없는 첫 줄 · '제목: …') · 위치 줄 ('위치: …')
   IronModel.toText가 쓴 글은 그대로 다시 읽힌다. */
(function (root) {
  'use strict';
  var F = root.IronFmt, M = root.IronModel;

  var NUM = '(\\d+(?:\\.\\d+)?)';
  var UNITS = [
    ['kg', /^(?:kgs?|㎏|킬로그램|킬로|키로|k)$/i], ['lb', /^(?:lbs?|파운드)$/i],
    ['reps', /^(?:회|번|개|reps?|r)$/i], ['sets', /^(?:세트|셋트|셋|sets?|s)$/i]
  ];
  var TOKEN = new RegExp(NUM + '\\s*(kgs?|㎏|킬로그램|킬로|키로|lbs?|파운드|회|번|개|reps?|세트|셋트|셋|sets?|k|r|s)?(?![A-Za-z가-힣])', 'gi');
  var SLOT = { kg: 0, reps: 1, sets: 2 }, SLOT_NAMES = ['kg', 'reps', 'sets'];

  function unitOf(u) {
    if (!u) return '';
    for (var i = 0; i < UNITS.length; i++) if (UNITS[i][1].test(u)) return UNITS[i][0];
    return '';
  }

  /* '60kg 10회 5세트' · '60 10 5' · '10 3' · '5세트 10회' → { kg, reps, sets } (하나도 못 읽으면 null) */
  function parseGroup(spec, warn) {
    var toks = [], m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(spec))) toks.push({ n: parseFloat(m[1]), u: unitOf(m[2]) });
    if (!toks.length) return null;
    var row = { kg: null, reps: null, sets: null }, extra = 0;
    toks.forEach(function (t) {
      if (t.u === 'lb') { t.u = 'kg'; t.n = Math.round(t.n * 0.45359237 * 10) / 10; warn('파운드(lb)는 kg으로 바꿔 적었어요'); }
      if (t.u) { if (row[t.u] === null) row[t.u] = t.n; else extra += 1; }
    });
    /* 단위 없는 숫자 — 앞뒤 단위 사이의 빈 자리에 차례대로 (자리가 남으면 무게를 비운다 — 무게는 안 써도 되니까) */
    var i = 0;
    while (i < toks.length) {
      if (toks[i].u) { i += 1; continue; }
      var j = i; while (j < toks.length && !toks[j].u) j += 1;
      var run = toks.slice(i, j), p = i > 0 ? SLOT[toks[i - 1].u] : -1, q = j < toks.length ? SLOT[toks[j].u] : 3;
      var open = SLOT_NAMES.filter(function (k, idx) { return idx > p && idx < q && row[k] === null; });
      if (!open.length) open = ['reps', 'sets', 'kg'].filter(function (k) { return row[k] === null; });
      if (run.length < open.length && open[0] === 'kg') open = open.slice(1);
      run.forEach(function (t, k) { if (k < open.length) row[open[k]] = t.n; else extra += 1; });
      i = j;
    }
    if (extra) warn('남는 숫자가 있어 앞의 것만 읽었어요: ' + spec.trim());
    return row;
  }
  function parseRows(spec, warn) {
    var rows = [];
    spec.split('/').forEach(function (g) { var r = parseGroup(g, warn); if (r) rows.push(r); });
    return rows;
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

  var RE_MARKER = /^\s*(?:[-•*▪▸◦]|\d{1,2}[.)]|[①-⑳])\s+/;
  var RE_HEADER = /^(workout\s*log|iron\s*log|운동\s*일지|오운완)\s*$/i;
  var RE_SUMMARY = /^(\d+\s*종목|(총\s*)?볼륨\s*[:：]?\s*[\d,.]+\s*kg)/i;
  var RE_TITLE = /^(?:제목|부위|title)\s*[:：]\s*(.+)$/i;
  var RE_PLACE = /^(?:(?:위치|장소)(?:\s*[:：]\s*|\s+)|(?:헬스장|체육관|location|place|gym)\s*[:：]\s*|\uD83D\uDCCD\s*)(\S.*)$/i;   /* '위치: 동네 헬스장' · '장소 …' · '📍 …' */
  var RE_SPEC_START = new RegExp('(^|[\\s:：\\-–—·|,(\\[])' + '\\d');

  function trimName(s) { return s.replace(/[\s:：\-–—·|,(\[]+$/, '').replace(/^[\s:：\-–—·|,)\]]+/, ''); }

  /* 앱이 쓴 글(IronModel.toText) 그대로인가 — 그러면 모양대로 정확히 읽는다 (운동명에 숫자가 있어도 · 천 단위 쉼표가 있어도 틀리지 않게).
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
    var lines = String(text || '').replace(/\r\n?/g, '\n').replace(/[\u200B\uFEFF]/g, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); });
    while (lines.length && !lines[0]) lines.shift();
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    if (lines.length < 2 || lines[0] !== 'WORKOUT LOG') return null;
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

  /* 글 → { log, warnings, found:{ date, minutes, title, place, exercises } }. today = 'YYYY-MM-DD' (시험용 · 안 주면 오늘) */
  function parseText(text, opts) {
    var canon = parseCanonical(text);
    if (canon) return canon;
    var today = (opts && opts.today) || M.today();
    var warnings = [], seen = {};
    function warn(w) { if (!seen[w]) { seen[w] = 1; warnings.push(w); } }
    var raw = { date: '', minutes: 0, title: '', place: '', exercises: [] }, found = { date: false, minutes: false, title: false, place: false, exercises: 0 };
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(function (l) { return l.replace(/[\u200B\uFEFF]/g, '').trim(); }).filter(Boolean);

    function isContinuation(line) { var t = line.replace(RE_MARKER, ''); return /^\d/.test(t) && !metaLine(t, today) && !RE_SUMMARY.test(t) && !leadingDate(t, today); }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var cont = /^\d/.test(line) && !RE_MARKER.test(line) ? line : null;   /* '100kg 5회 2세트' 같은 이어지는 줄 (목록 번호 '1. '과 구분) */
      var t = line.replace(RE_MARKER, '').trim();
      if (!t || RE_HEADER.test(t)) continue;
      if (RE_SUMMARY.test(t)) continue;

      var meta = metaLine(t, today);
      if (meta) {
        if (meta.date && !found.date) { raw.date = meta.date; found.date = true; }
        if (meta.minutes !== undefined && !found.minutes) { raw.minutes = meta.minutes; found.minutes = true; }
        continue;
      }
      var ld = leadingDate(t, today);
      if (ld) {   /* '오늘 가슴 삼두' · '2026-12-29 등' — 날짜를 떼고 나머지를 이어서 읽는다 */
        if (!found.date) { raw.date = ld.date; found.date = true; }
        t = trimName(ld.rest.replace(new RegExp('^\\s*' + DOW), ''));
        var du = /\d/.test(t) && !raw.exercises.length ? takeDuration(t) : null;
        if (du && !/\d/.test(du.rest)) { if (!found.minutes) { raw.minutes = du.minutes; found.minutes = true; } t = trimName(du.rest); }
        if (!t) continue;
        cont = null;
      }
      var tm = RE_TITLE.exec(t);
      if (tm) { raw.title = tm[1]; found.title = true; continue; }
      var pm = RE_PLACE.exec(t);
      if (pm) { raw.place = pm[1]; found.place = true; continue; }

      if (!/\d/.test(t)) {   /* 숫자 없는 줄 — 다음 줄이 숫자 줄이면 운동명 · 아니면 (아직 운동이 없을 때) 제목 */
        var next = lines[i + 1];
        if (next && isContinuation(next)) raw.exercises.push({ name: t, rows: [] });
        else if (!raw.exercises.length && !found.title) { raw.title = t; found.title = true; }
        else raw.exercises.push({ name: t, rows: [] });
        continue;
      }

      var sm = cont ? null : RE_SPEC_START.exec(t), name = '', spec = t;
      if (sm) { var at = sm.index + sm[1].length; name = trimName(t.slice(0, at)); spec = t.slice(at); }
      var rows = parseRows(spec, warn);
      if (!name) {
        var last = raw.exercises[raw.exercises.length - 1];
        if (last && rows.length) Array.prototype.push.apply(last.rows, rows);
        else if (rows.length) warn('운동명이 없는 줄은 건너뛰었어요: ' + t);
        else raw.exercises.push({ name: t, rows: [] });
        continue;
      }
      if (!rows.length) { name = t; }
      raw.exercises.push({ name: name, rows: rows });
    }

    if (raw.exercises.length > M.LIMITS.exercises) warn('운동은 ' + M.LIMITS.exercises + '개까지만 읽었어요');
    var log = M.normalizeLog(raw);
    if (!found.date) log.date = today;
    found.exercises = F.visibleExercises(log).length;
    return { log: log, warnings: warnings, found: found };
  }

  /* 붙여넣은 것이 무엇이든 읽는다 → { kind:'log'|'backup'|'none', log?, logs?, settings?, warnings }
     · JSON 일지 하나 ({date, exercises}) · 감싼 것 ({log, settings}) · 백업 ({app:'iron-log', logs:[…]}) · 링크 (…#log=…) · 글 */
  function parseAny(text, opts) {
    var s = String(text || '').trim();
    if (!s) return { kind: 'none', warnings: [] };
    var hm = /[#&?]log=([A-Za-z0-9_\-]+)/.exec(s);
    if (hm && /^(https?:|file:|#|\?)/i.test(s) && !/\s/.test(s)) {
      var p = M.decodePayload(hm[1]);
      return p ? fromObject(p) : { kind: 'none', warnings: ['링크를 읽지 못했어요 (잘렸거나 깨졌어요)'] };
    }
    if (/^[{[]/.test(s)) {
      try { return fromObject(JSON.parse(s)); } catch (e) { return { kind: 'none', warnings: ['JSON을 읽지 못했어요 (잘렸거나 깨졌어요)'] }; }
    }
    var r = parseText(s, opts);
    if (!r.found.exercises && !r.found.title && !r.found.place && !r.found.minutes) return { kind: 'none', warnings: r.warnings.concat(['운동을 찾지 못했어요']) };
    return { kind: 'log', log: r.log, warnings: r.warnings };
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
    return { kind: 'log', log: log, settings: o && o.settings && typeof o.settings === 'object' ? o.settings : null, view: o && typeof o.view === 'string' ? o.view : '', warnings: [] };
  }

  root.IronParse = { parseText: parseText, parseCanonical: parseCanonical, parseAny: parseAny, fromObject: fromObject, parseGroup: parseGroup };
})(typeof window !== 'undefined' ? window : globalThis);
