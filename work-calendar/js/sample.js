/* CalSample — 처음 열었을 때 보여 주는 예시 일정. 오늘을 기준으로 만들고, 어디에도 저장하지 않는다 */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel;

  function make(today) {
    var mon = D.weekStart(today, 1), next = mon + 7, seq = 0;
    function on(n) { while (D.isOff(n)) n += 1; return n; }                                    /* 쉬는 날이면 다음 일하는 날로 */
    function ev(title, cat, n, start, end, more) { return M.normalize(Object.assign({ id: 'x' + (++seq), title: title, cat: cat, date: D.str(n), start: start, end: end, allDay: !start, createdAt: seq, updatedAt: seq }, more || {})); }
    function todo(title, cat, n, more) { return M.normalize(Object.assign({ id: 'x' + (++seq), kind: 'todo', title: title, cat: cat, date: D.str(n), createdAt: seq, updatedAt: seq }, more || {})); }
    function until(n) { return { endDate: D.str(n), allDay: true }; }
    var d1 = on(today + 1), trip = on(next + 1), off = on(next + 10);
    return [
      ev('주간 팀 회의', 'meet', mon - 56, '10:00', '11:00', { repeat: 'week', place: '본사 12층 회의실' }),
      ev('업무 공유', 'work', mon - 53, '16:30', '17:00', { repeat: 'week2', days: [4], place: '온라인' }),
      ev('신제품 기획 회의', 'meet', today, '10:30', '12:00', { place: '본사 12층 회의실', memo: '경쟁 제품 비교표 챙기기' }),
      ev('분기 보고서 쓰기', 'work', today, '13:30', '15:30'),
      ev('협력사 통화', 'work', today, '16:00', '16:30'),
      ev('고객사 미팅', 'meet', d1, '14:00', '15:30', { place: '강남역 2번 출구' }),
      ev('부산 출장', 'trip', trip, '', '', until(trip + 1)),
      ev('정보보안 교육', 'edu', on(next + 3), '15:00', '17:00', { place: '대강당' }),
      ev('연차', 'off', off, '', ''),
      ev('디자인 검토', 'meet', on(mon - 6), '14:00', '15:00'),
      ev('대구 공장 방문', 'trip', on(mon - 13), '', '', until(on(mon - 13) + 1)),
      ev('하반기 평가 면담', 'meet', on(mon - 11), '11:00', '11:30'),
      ev('엑셀 실무 교육', 'edu', on(mon - 18), '13:00', '17:00'),
      ev('팀 회식', 'etc', on(mon - 10), '18:30', '20:30'),
      ev('송년 워크숍', 'edu', on(mon - 4), '', ''),
      todo('견적서 보내기', 'work', today, { start: '18:00' }),
      todo('발표 자료 초안', 'work', d1 + 1),
      todo('계약서 검토 의견 보내기', 'work', today - 1),
      todo('주간 업무 보고', 'work', mon - 52, { repeat: 'week', days: [5], done: [0, 1, 2, 3, 4, 5, 6, 7].map(function (k) { return D.str(mon - 52 + k * 7); }).filter(function (s) { return D.num(s) < today; }) }),
      todo('법인카드 정산', 'etc', D.addMonths(D.make(2026, 1, 31), (D.parts(today).y - 2026) * 12 + D.parts(today).m - 1))
    ];
  }

  root.CalSample = { make: make };
})(typeof window !== 'undefined' ? window : globalThis);
