/* CalFile — 일정 파일(.csv). 백업이면서, 웹앱과 엑셀 매크로가 서로 일정을 주고받는 하나뿐인 형식
   첫 줄은 항목 이름 · 한 줄에 일정 하나. 엑셀로 열어 고친 파일(날짜 · 시각 모양이 바뀌거나 글자 코드가 달라진 것)도 읽는다 */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel;
  var HEAD = ['구분', '제목', '분류', '분류색', '종일', '시작일', '시작시각', '종료일', '종료시각', '반복', '반복요일', '반복끝', '빠진날', '장소', '메모', '완료', 'ID', '수정'];
  var REPEAT = { day: '매일', weekday: '평일', week: '매주', week2: '격주', month: '매월', nth: '매월요일', year: '매년' };

  /* =, +, -, @ 로 시작하는 글은 엑셀이 수식으로 읽는다 → 앞에 '를 붙여 두고, 읽을 때 뗀다 */
  function cell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    if (/^'*[=+\-@\t]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function stamp(ms) { var t = new Date(ms); return D.str(D.make(t.getFullYear(), t.getMonth() + 1, t.getDate())) + ' ' + D.pad(t.getHours()) + ':' + D.pad(t.getMinutes()) + ':' + D.pad(t.getSeconds()); }

  function write(items, cats) {
    var rows = [HEAD.join(',')];
    items.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : a.createdAt - b.createdAt; }).forEach(function (it) {
      var c = cats.filter(function (x) { return x.id === it.cat; })[0] || cats[cats.length - 1] || { name: '기타', color: 'gray' };
      var color = M.COLORS.filter(function (x) { return x.id === c.color; })[0];
      rows.push([it.kind === 'todo' ? '할 일' : '일정', it.title, c.name, color ? color.name : '', it.allDay && it.kind !== 'todo' ? 'Y' : '', it.date, it.start, it.kind === 'todo' ? '' : it.endDate, it.end,
        REPEAT[it.repeat] || '', M.daysText(it.days).replace(/·/g, ''), it.until, it.skip.join(' '), it.place, it.memo, it.done.join(' '), it.id, stamp(it.updatedAt)].map(cell).join(','));
    });
    return '\uFEFF' + rows.join('\r\n') + '\r\n';
  }

  /* 글 → 줄과 칸. 나누는 글자는 첫 줄에서 가장 많은 것(쉼표 · 탭 · 쌍반점) */
  function table(text) {
    text = text.replace(/^\uFEFF/, '');
    var first = text.split(/\r?\n/, 1)[0], sep = [',', '\t', ';'].sort(function (a, b) { return first.split(b).length - first.split(a).length; })[0];
    var rows = [], row = [], s = '', q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text.charAt(i);
      if (q) { if (c !== '"') s += c; else if (text.charAt(i + 1) === '"') { s += '"'; i += 1; } else q = false; }
      else if (c === '"' && s === '') q = true;
      else if (c === sep) { row.push(s); s = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text.charAt(i + 1) === '\n') i += 1; row.push(s); rows.push(row); row = []; s = ''; }
      else s += c;
    }
    if (s || row.length) { row.push(s); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); });
  }

  function date(s) {
    s = String(s || '').trim(); var m;
    if ((m = /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(s))) return ymd(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) return ymd(+m[3], +m[1], +m[2]);
    if (/^\d{5}(\.0*)?$/.test(s) && +s > 32874 && +s < 73051) return D.str(D.make(1899, 12, 30) + Math.floor(+s));   /* 엑셀의 날짜 번호 */
    return '';
  }
  function ymd(y, m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= D.daysIn(y, m) ? D.str(D.make(y, m, d)) : ''; }
  function time(s) {
    s = String(s || '').trim(); var m;
    if ((m = /^(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i.exec(s))) {
      var h = +m[2], ap = (m[1] || m[4] || '').toUpperCase();
      if (/오후|PM/.test(ap) && h < 12) h += 12; if (/오전|AM/.test(ap) && h === 12) h = 0;
      return h <= 24 && +m[3] < 60 ? D.pad(h) + ':' + m[3] : '';
    }
    if (/^0?\.\d+$/.test(s)) return D.toHM(Math.round(+s * 1440));
    return '';
  }

  /* → { items:[일정], cats:[{ name, color }], bad:못 읽은 줄 수 }. 일정 파일이 아니면 null */
  function read(text) {
    var rows = table(String(text || '')), col = Object.create(null);
    if (!rows.length) return null;
    rows[0].forEach(function (name, i) { col[name.replace(/\s+/g, '')] = i; });
    if (col['제목'] === undefined || col['시작일'] === undefined) return null;
    var out = { items: [], cats: [], bad: 0 }, seen = Object.create(null);
    rows.slice(1).forEach(function (r) {
      function get(name) { var v = col[name] === undefined ? '' : r[col[name]] || ''; return v.replace(/^'(?='*[=+\-@\t])/, '').trim(); }
      var todo = /할\s*일/.test(get('구분')), start = time(get('시작시각')), repeat = '', k, cat = get('분류') || '기타', color = M.COLORS.filter(function (c) { return c.name === get('분류색'); })[0];
      for (k in REPEAT) if (REPEAT[k] === get('반복').replace(/\s+/g, '')) repeat = k;
      var t = Date.parse(get('수정').replace(' ', 'T'));
      var it = M.normalize({ id: get('ID'), kind: todo ? 'todo' : 'event', title: get('제목'), cat: cat, allDay: /^(?:y|yes|o|1|true|종일|예)$/i.test(get('종일')) || !start, date: date(get('시작일')), start: start,
        endDate: date(get('종료일')) || date(get('시작일')), end: time(get('종료시각')), repeat: repeat, days: get('반복요일').split('').map(function (c) { return D.DOW.indexOf(c); }), until: date(get('반복끝')),
        skip: get('빠진날').split(/[\s,;]+/).map(date), done: get('완료').split(/[\s,;]+/).map(date), place: get('장소'), memo: get('메모'), createdAt: t || Date.now(), updatedAt: t || Date.now() });
      if (!it || !it.title) { out.bad += 1; return; }
      if (todo && !it.done.length && /^(?:y|yes|o|1|true|완료)$/i.test(get('완료'))) it.done = [it.date];
      out.items.push(it);
      if (!seen[cat]) { seen[cat] = 1; out.cats.push({ name: cat, color: color ? color.id : 'gray' }); }
    });
    return out;
  }

  /* 파일의 바이트 → 글. UTF-8이 아니면 한글 윈도우의 글자 코드(CP949)로 */
  function decode(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0xFF && b[1] === 0xFE) return new root.TextDecoder('utf-16le').decode(b);
    try { return new root.TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new root.TextDecoder('euc-kr').decode(b); }
  }

  /* 저장 — Claude 아티팩트 안에서는 뷰어가 맡고, 다른 곳에서는 내려받기로. → 'saved' | 'started' | 'cancelled' | 'failed' */
  var viewer = null;
  try { if (root.claude && typeof root.claude.use === 'function') root.claude.use('downloads').then(function (d) { viewer = d || null; }, function () { /* 없으면 없는 대로 */ }); } catch (e) { /* 없어도 된다 */ }
  function save(text, filename) {
    if (viewer) return viewer.save({ filename: filename, data: text }).then(function () { return 'saved'; }, function (e) { return e && e.code === 'declined' ? 'cancelled' : 'failed'; });
    try {
      var doc = root.document, url = root.URL.createObjectURL(new root.Blob([text], { type: 'text/csv;charset=utf-8' })), a = doc.createElement('a');
      a.href = url; a.download = filename; a.style.display = 'none'; doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
      root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 60000);
      return Promise.resolve('started');
    } catch (e) { return Promise.resolve('failed'); }
  }

  root.CalFile = { HEAD: HEAD, write: write, read: read, decode: decode, save: save };
})(typeof window !== 'undefined' ? window : globalThis);
