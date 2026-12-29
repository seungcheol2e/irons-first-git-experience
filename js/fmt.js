/* IronFmt — 운동일지 표시 규칙. 화면 · 카드 이미지 · 텍스트가 모두 이 규칙 하나를 쓴다 (언제나 같은 모양으로 적히게). */
(function (root) {
  'use strict';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return (d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3]) ? d : null;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* '2026-12-29' → { y, m, d, dow:'화', ymd:'2026.12.29', md:'12월 29일', mdDot:'12.29', dowLong:'화요일' } (날짜가 이상하면 null) */
  function dateParts(s) {
    var d = parseDate(s);
    if (!d) return null;
    var y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate(), w = DOW[d.getDay()];
    return { y: y, m: mo, d: da, dow: w, dowLong: w + '요일', ymd: y + '.' + pad2(mo) + '.' + pad2(da), md: mo + '월 ' + da + '일', mdDot: pad2(mo) + '.' + pad2(da) };
  }

  /* 분 → '1시간 15분' · '45분' · '2시간' (없거나 0이면 '') */
  function duration(min) {
    min = Math.round(+min || 0);
    if (!(min > 0)) return '';
    var h = Math.floor(min / 60), m = min % 60;
    return (h ? h + '시간' : '') + (h && m ? ' ' : '') + (m ? m + '분' : '');
  }

  /* 숫자 → 소수 둘째 자리까지 (뒤 0은 뗌) · 천 단위 쉼표: 62.5 → '62.5' · 8450 → '8,450' */
  function num(n) {
    if (n === null || n === undefined || n === '' || !isFinite(+n)) return '';
    var v = Math.round(+n * 100) / 100, s = String(v), p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return p.join('.');
  }

  function pos(n) { return typeof n === 'number' && isFinite(n) && n > 0; }

  /* 카드에 보일 운동만 (이름이 있는 것) · 줄은 무게 · 횟수 · 세트 중 하나라도 있는 것만 */
  function visibleExercises(log) {
    var out = [];
    (log && log.exercises || []).forEach(function (ex) {
      var name = String(ex && ex.name || '').trim();
      if (!name) return;
      var rows = (ex.rows || []).filter(function (r) { return r && (pos(r.kg) || pos(r.reps) || pos(r.sets)); });
      out.push({ name: name, rows: rows });
    });
    return out;
  }

  /* 한 줄 → 조각 { kg:'60', reps:'10', sets:'5' } (없는 값은 '') */
  function rowParts(r) {
    return { kg: pos(r.kg) ? num(r.kg) : '', reps: pos(r.reps) ? num(r.reps) : '', sets: pos(r.sets) ? num(r.sets) : '' };
  }
  /* 한 줄 → '60kg × 10회 × 5세트' · 무게가 없으면 '10회 × 3세트' */
  function rowText(r) {
    var p = rowParts(r), a = [];
    if (p.kg) a.push(p.kg + 'kg');
    if (p.reps) a.push(p.reps + '회');
    if (p.sets) a.push(p.sets + '세트');
    return a.join(' × ');
  }

  /* 요약 — 종목 수 · 총 세트 · 총 볼륨(kg · 무게 × 횟수 × 세트의 합 · 무게 없는 줄은 뺌) */
  function stats(log) {
    var exs = visibleExercises(log), sets = 0, vol = 0;
    exs.forEach(function (ex) {
      ex.rows.forEach(function (r) {
        var s = pos(r.sets) ? r.sets : (pos(r.reps) || pos(r.kg) ? 1 : 0);
        sets += s;
        if (pos(r.kg) && pos(r.reps)) vol += r.kg * r.reps * s;
      });
    });
    return { exercises: exs.length, sets: sets, volume: Math.round(vol * 100) / 100 };
  }

  root.IronFmt = { parseDate: parseDate, dateParts: dateParts, duration: duration, num: num, visibleExercises: visibleExercises, rowParts: rowParts, rowText: rowText, stats: stats };
})(typeof window !== 'undefined' ? window : globalThis);
