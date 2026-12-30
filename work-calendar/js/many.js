/* CalMany — 여러 건 한꺼번에 적기. 붙여 넣은 글을 CalLines로 나누어 무엇이 될지 보여 주고, 고른 것만 한 번에 저장한다 (되돌리기도 한 번에)
   일정으로 읽지 않은 줄은 '빼 둔 줄'에 접어 둔다 — 누르면 넣는다. 이미 있는 일정과 똑같은 것도 처음에는 빼 둔다 */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel, L = root.CalLines, U = root.CalUI, h = U.h, live = null;

  /* pre: { text, date:날짜를 안 적은 줄의 날, todo:모두 할 일로, pick:{ 손으로 넣고 뺀 줄 } } */
  function open(c, pre, onClose) {
    pre = pre || {};
    var day = pre.date === undefined ? c.day : pre.date, todo = !!pre.todo, pick = Object.assign({}, pre.pick), rows = [], long = false, unfold = null, saved = false, sheet;
    var area = h('textarea', { id: 'm-text', rows: '6', 'aria-label': '받은 글', placeholder: '1/5 10시 주간 회의 @본사 12층\n1/6~1/7 부산 출장\n금요일까지 보고서 제출', oninput: read });
    area.value = pre.text || '';
    area.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); save(); } });
    var date = h('input', { type: 'date', id: 'm-date', max: '2999-12-31', value: D.str(day), onblur: function () { date.value = D.str(day); }, onchange: function () { var x = date.value, n = D.num(x); if (n !== null && x >= '1900' && x < '3000') { day = n; read(); } } });
    var all = U.toggle('모두 할 일로 적기', todo, function (v) { todo = v; read(); }), count = h('h4', { role: 'status' }), list = h('div', { class: 'got' });
    var body = h('div', { class: 'edit many' }, [
      h('p', { class: 'note', text: '메일이나 메신저에서 받은 글을 그대로 붙여 넣으세요. 날짜만 적힌 줄 아래에 있는 것은 그날 일정으로 읽어요.' }), area,
      h('div', { class: 'set' }, [h('label', { class: 'set-row' }, [h('span', { text: '날짜를 안 적은 줄은' }), date]), all.el]), count, list]);

    function read() {
      var raw = L.split(area.value), have = Object.create(null), seen = Object.create(null);
      root.CalStore.items(true).forEach(function (it) { have[M.key(it)] = 1; });
      long = raw.length > L.MAX;
      rows = L.read(area.value, { today: c.today, base: day, cats: c.cats, work: [D.toMin(c.prefs.workFrom), D.toMin(c.prefs.workTo)] }).filter(function (x) { return x.day === null; }).map(function (x) {
        var it = M.normalize(Object.assign({}, x.r, { title: x.r.title || c.cat(x.r.cat).name, kind: todo ? 'todo' : x.r.kind })), text = raw[x.at].trim(), old = !!have[M.key(it)], key;
        seen[text] = (seen[text] || 0) + 1; key = seen[text] + ' ' + text;                     /* 똑같은 줄이 여럿이면 몇 번째 것인지로 가린다 */
        return { it: it, key: key, named: !!x.r.title, old: old, on: key in pick ? pick[key] : x.on && !old, main: x.on || key in pick };
      });
      draw();
    }
    function draw() {
      var on = rows.filter(function (x) { return x.on; }).length, off = rows.filter(function (x) { return !x.main; }), shown = unfold === null ? !on : unfold, b = sheet.el.querySelector('#m-save');
      count.textContent = !rows.length ? '' : (on ? '저장할 것 ' + on + '건' : '저장할 것이 없어요') + (long ? ' · 앞의 ' + L.MAX + '줄까지만 읽었어요' : '');
      list.textContent = '';
      add(rows.filter(function (x) { return x.main; }));
      if (off.length) {
        list.appendChild(U.btn('fold', 'down', '빼 둔 줄 ' + off.length, function () { unfold = !shown; draw(); list.querySelector('.fold').focus({ preventScroll: true }); }, { 'aria-expanded': shown ? 'true' : 'false' }));
        if (shown) add(off);
      }
      b.disabled = !on; b.firstChild.textContent = on ? on + '건 저장' : '저장'; b.setAttribute('aria-label', b.textContent);
      function add(l) { if (l.length) list.appendChild(h('div', { class: 'rows' }, l.map(row))); }
    }
    function row(x) {
      var cat = c.cat(x.it.cat);
      return h('button', { type: 'button', class: 'row td', role: 'checkbox', 'aria-checked': x.on ? 'true' : 'false', 'data-key': x.key, style: '--c:' + cat.rgb, onclick: function () {
        pick[x.key] = !x.on; read();
        Array.prototype.forEach.call(list.querySelectorAll('.row'), function (b) { if (b.getAttribute('data-key') === x.key) b.focus({ preventScroll: true }); });
      } }, [h('span', { class: 'ring', html: U.ic('check') }), h('span', { class: 'txt' }, [h('b', { text: x.named ? x.it.title : '(제목 없음)' }), h('small', {}, [h('span', { text: root.CalEdit.describe(x.it) + ' · ' + cat.name })])]), x.old ? h('span', { class: 'tag', text: '이미 있음' }) : null]);
    }
    function save() {
      var now = Date.now(), put = rows.filter(function (x) { return x.on; }).map(function (x, i) { x.it.createdAt = now + i; return M.save(null, '', x.it).put[0]; });      /* 같은 시각이면 적은 차례대로 보이게 */
      if (!put.length) return;
      saved = true; sheet.close();
      c.commit({ put: put, del: [] }, put.length + '건을 적었어요', Math.min.apply(null, put.map(function (it) { return D.num(it.date); })));
    }
    function typed() { return { text: area.value, date: day, todo: todo, pick: pick }; }
    function left() { return !saved && !!area.value.trim(); }

    /* 붙여 넣은 글이 있으면 글 칸을 누르지 않은 채로 — 화면 자판이 올라와 읽은 것을 가리지 않게 */
    sheet = U.openSheet({ title: '여러 건 한꺼번에 적기', body: body, foot: [{ label: '저장', kind: 'pri', id: 'm-save', onClick: save }], focus: pre.text ? null : '#m-text',
      onClose: function () { live = null; if (onClose) onClose(); if (left()) U.toast('적던 것을 닫았어요', '다시 열기', function () { open(c, typed()); }); } });
    live = function () { return left() ? typed() : null; };
    read();
  }

  root.CalMany = { open: open, draft: function () { return live ? live() : null; } };
})(window);
