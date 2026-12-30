/* CalSettings — 설정 창: 색 · 달력 모양 · 근무 시간 · 분류 · 파일로 주고받기 · 어디에 저장되는지 */
(function (root) {
  'use strict';
  var D = root.CalDate, M = root.CalModel, S = root.CalStore, F = root.CalFile, U = root.CalUI, h = U.h;

  function open(c) {
    var body = h('div', {}), sheet, opened = '';                                               /* opened: 색을 고르고 있는 분류 */
    function set(patch) { S.setPrefs(patch); }
    function row(label, control) { return h('div', { class: 'set-row' }, [h('span', { text: label }), control]); }
    function fits(p) { var now = S.prefs(), a = D.toMin(p.workFrom || now.workFrom), b = D.toMin(p.workTo || now.workTo); return Object.keys(p).every(function (k) { return D.toMin(p[k]) !== null; }) && a < b; }
    function hour(key, label) {
      var el = h('input', { type: 'time', 'aria-label': label, value: S.prefs()[key], onchange: function () { var p = {}; p[key] = el.value; if (fits(p)) set(p); },
        onblur: function () { var p = {}; p[key] = el.value; if (fits(p)) return; if (el.value) U.toast('퇴근이 출근보다 뒤여야 해요'); el.value = S.prefs()[key]; } });     /* 치는 동안의 값은 그냥 두고, 나갈 때 맞춘다 */
      return el;
    }
    function accent(id, label) { return h('button', { type: 'button', class: 'swatch', style: '--sw:' + (id === 'blue' ? '#0071E3' : '#07835A'), 'aria-label': label, 'aria-pressed': S.prefs().accent === id ? 'true' : 'false', onclick: function () { set({ accent: id }); draw(); } }, [h('i')]); }

    function draw() {
      var p = S.prefs(), top = sheet ? sheet.body.scrollTop : 0;
      body.textContent = '';
      add('모양', [row('포인트 색', h('span', { style: 'display:flex' }, [accent('blue', '파랑'), accent('green', '초록')])),
        row('한 주의 시작', U.seg([[0, '일요일'], [1, '월요일']], p.first, function (v) { set({ first: v }); }, '한 주의 시작').el),
        U.toggle('몇 주차인지 보기', p.weekNo, function (v) { set({ weekNo: v }); }).el, row('출근', hour('workFrom', '출근 시각')), row('퇴근', hour('workTo', '퇴근 시각'))]);
      add('분류', S.cats().map(category).concat(S.cats().length < 20 ? [U.btn('link', '', '+ 분류 추가', function () { var id = 'c' + M.newId().slice(1); S.setCats(S.cats().concat({ id: id, name: '새 분류', color: 'sky' })); opened = id; draw(); var el = body.querySelector('[data-cat="' + id + '"] input'); el.focus(); el.select(); })] : []));
      body.appendChild(h('h4', { text: '파일' }));
      body.appendChild(h('div', { class: 'row2' }, [button('out', '내보내기', save), button('into', '가져오기', load)]));
      body.appendChild(h('p', { class: 'note', text: '엑셀에서 열리는 .csv 파일이에요. 백업으로 두거나, 엑셀 매크로판과 일정을 서로 옮길 때 쓰세요. 가져오면 지금 일정에 더해져요.' }));
      body.appendChild(h('h4', { text: '저장되는 곳' }));
      body.appendChild(h('p', { class: 'note', style: 'margin-top:0', text: place() }));
      body.appendChild(h('p', { class: 'note', text: '공휴일은 ' + D.HOLIDAY_YEARS[0] + '~2027년은 정부 월력요항과 같고, 2028~' + D.HOLIDAY_YEARS[1] + '년은 지금 법에 따라 셈한 예상이에요. 임시공휴일은 앱을 새로 고쳐야 나와요.' }));
      if (sheet) sheet.body.scrollTop = top;
    }
    function add(name, kids) { body.appendChild(h('h4', { text: name })); body.appendChild(h('div', { class: 'set' }, kids)); }
    function button(icon, label, fn) { return U.btn('', icon, label, fn); }

    /* 분류 한 줄 — 색 점을 누르면 색을 고른다. 이름은 칸을 벗어날 때 저장 */
    function category(x) {
      function put(patch) { S.setCats(S.cats().map(function (y) { return y.id === x.id ? Object.assign({}, y, patch) : y; })); }
      var used = S.items().filter(function (it) { return it.cat === x.id; }), el;
      var name = h('input', { type: 'text', maxlength: '12', 'aria-label': '분류 이름', autocomplete: 'off', onchange: function () { var v = M.line(name.value, 12); if (!v || S.cats().some(function (y) { return y.id !== x.id && y.name === v; })) { name.value = x.name; if (v) U.toast('같은 이름의 분류가 있어요'); return; } put({ name: v }); x.name = v; } });
      name.value = x.name;
      el = h('div', { 'data-cat': x.id }, [h('div', { class: 'cat-row' }, [
        h('button', { type: 'button', class: 'swatch', style: '--sw:rgb(' + M.rgb(x.color) + ')', 'aria-label': x.name + ' 색 고르기', 'aria-expanded': opened === x.id ? 'true' : 'false', onclick: function () { opened = opened === x.id ? '' : x.id; draw(); } }, [h('i')]), name,
        S.cats().length > 1 ? U.btn('ibtn', 'trash', '', function () { drop(x, used); }, { 'aria-label': x.name + ' 지우기' }) : null])]);
      if (opened === x.id) el.appendChild(h('div', { class: 'colors', role: 'radiogroup', 'aria-label': '색' }, M.COLORS.map(function (k) {
        return h('button', { type: 'button', class: 'swatch', role: 'radio', style: '--sw:rgb(' + k.rgb + ')', 'aria-label': k.name, 'aria-checked': k.id === x.color ? 'true' : 'false', onclick: function () { put({ color: k.id }); draw(); } }, [h('i')]);
      })));
      return el;
    }
    function drop(x, used) {
      var rest = S.cats().filter(function (y) { return y.id !== x.id; }), to = rest.filter(function (y) { return y.id === 'etc'; })[0] || rest[rest.length - 1];
      function go() {
        if (used.length) S.apply({ put: used.map(function (it) { var y = M.clone(it); y.cat = to.id; y.updatedAt = Date.now(); return y; }), del: [] });
        S.setCats(rest); draw();
      }
      if (!used.length) { go(); return; }
      U.choose({ title: '‘' + x.name + '’ 지우기', message: '이 분류로 적은 일정 ' + used.length + '개는 ‘' + to.name + '’(으)로 옮겨요.', options: [{ value: 'go', label: '옮기고 지우기', danger: true }, { value: '', label: '그만두기' }] }).then(function (v) { if (v) go(); });
    }

    /* ── 파일 ── */
    function save() {
      var items = S.items(true); if (!items.length) { U.toast('내보낼 일정이 없어요'); return; }
      F.save(F.write(items, S.cats()), '업무캘린더_' + D.str(c().today) + '.csv').then(function (r) { if (r === 'saved' || r === 'started') U.toast('일정 ' + items.length + '개를 파일로 내보냈어요'); else if (r === 'failed') U.toast('이 화면에서는 파일을 저장할 수 없어요'); });
    }
    function load() {
      var pick = h('input', { type: 'file', accept: '.csv,.txt,.tsv,text/csv,text/plain', style: 'display:none', onchange: function () {
        var file = pick.files[0]; root.document.body.removeChild(pick); if (!file) return;
        file.arrayBuffer().then(function (buf) {
          var data = F.read(F.decode(buf)); if (!data || !data.items.length) { U.toast('일정 파일이 아니에요. 내보내기로 만든 .csv 파일을 골라 주세요'); return; }
          var r = S.importFile(data), msg = [r.added ? '새로 ' + r.added + '개' : '', r.updated ? '고친 것 ' + r.updated + '개' : ''].filter(Boolean).join(' · '), skip = [r.same ? '이미 있는 ' + r.same + '개' : '', data.bad ? '못 읽은 ' + data.bad + '줄' : ''].filter(Boolean).join(' · ');
          draw();
          if (r.undo) U.toast('가져왔어요 — ' + msg + (skip ? ' (' + skip + '은 건너뜀)' : ''), '되돌리기', function () { S.undo(r.undo); }); else U.toast('새로 넣을 일정이 없어요' + (skip ? ' (' + skip + ')' : ''));
        }).then(null, function () { U.toast('파일을 읽지 못했어요'); });
      } });
      root.document.body.appendChild(pick); pick.click();
    }

    draw();
    sheet = U.openSheet({ title: '설정', body: body, foot: [{ label: '완료', kind: 'pri', onClick: function (api) { api.close(); } }] });
  }

  function place() {
    var w = S.where(), t = S.trouble(), left = S.waiting();
    if (t === 'full') return '계정의 저장 공간이 가득 찼어요. 지난 일정을 파일로 내보낸 뒤 지워 주세요.';
    if (w === 'cloud') return '내 Claude 계정에 저장돼요. 다른 기기에서 같은 주소를 열어도 같은 일정이 보이고, 나만 볼 수 있어요.' + (left ? ' 아직 올리지 못한 것이 ' + left + '개 있어요.' : '');
    if (w === 'wait') return '내 Claude 계정에 연결하고 있어요. 그동안 적은 것은 이 브라우저에 두었다가 이어지면 올려요.';
    if (w === 'none') return '이 화면에서는 일정을 저장할 수 없어요. 닫기 전에 파일로 내보내 두세요.';
    return (t ? '계정에 연결하지 못해서 지금은 이 브라우저에만 저장돼요.' : '이 브라우저에만 저장돼요.') + ' 방문 기록을 지우면 함께 지워지니, 가끔 파일로 내보내 두세요.';
  }

  root.CalSettings = { open: open, place: place };
})(window);
