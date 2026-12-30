/* CalUI — 선 아이콘 · 알림(되돌리기 단추까지) · 아래에서 올라오는 창(시트) · 작은 메뉴 · 고르는 단추
   alert / confirm / prompt는 쓰지 않는다 (막아 둔 곳이 있어서) — 모두 화면 안에 그린다. IRON LOG의 것과 같은 모양 */
(function (root) {
  'use strict';
  var doc = root.document;

  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    left: '<path d="m14.5 6-6 6 6 6"/>',
    right: '<path d="m9.5 6 6 6-6 6"/>',
    up: '<path d="m6 14.5 6-6 6 6"/>',
    down: '<path d="m6 9.5 6 6 6-6"/>',
    month: '<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M8 3v3.5M16 3v3.5M3.5 10h17"/><path d="M8 13.7h.01M12 13.7h.01M16 13.7h.01M8 17h.01M12 17h.01" stroke-width="2.2"/>',
    week: '<rect x="3.5" y="4" width="17" height="16.5" rx="4"/><path d="M9.2 4v16.5M14.8 4v16.5"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" stroke-width="2.6"/>',
    todo: '<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.3 2.7 2.7 5-5.6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/>',
    gear: '<path d="M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9"/><circle cx="15.5" cy="7.5" r="2.5"/><circle cx="8.5" cy="16.5" r="2.5"/>',
    more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.8"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/>',
    out: '<path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    into: '<path d="M12 4v11M8 11l4 4 4-4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-10.6a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
    again: '<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20v-4.5h4.5"/>'
  };
  function ic(name) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>'; }
  /* 마크업의 <span data-ic="plus"></span> 자리에 아이콘을 넣는다 */
  function hydrateIcons(scope) {
    Array.prototype.forEach.call((scope || doc).querySelectorAll('[data-ic]'), function (el) { el.innerHTML = ic(el.getAttribute('data-ic')); el.removeAttribute('data-ic'); });
  }

  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* 작은 DOM 만들기 — h('button', { class:'pri', onclick:fn, text:'확인' }, [자식…]) · 글은 언제나 textContent로 (마크업으로 읽지 않는다) */
  function h(tag, attrs, kids) {
    var el = doc.createElement(tag), k;
    for (k in (attrs || {})) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return el;
  }
  function btn(cls, icon, label, onclick, more) {   /* 아이콘 + 글 단추 */
    return h('button', Object.assign({ type: 'button', class: cls, html: (icon ? ic(icon) : '') + (label ? '<span>' + esc(label) + '</span>' : ''), onclick: onclick }, more || {}));
  }

  /* 알림 — action을 주면 누를 수 있는 단추가 붙고 조금 더 오래 남는다 */
  var toastTimer = 0;
  function toast(msg, action, fn) {
    var el = doc.getElementById('toast'); if (!el) return;
    el.textContent = ''; el.appendChild(h('span', { text: msg }));
    if (action) el.appendChild(h('button', { type: 'button', text: action, onclick: function () { hideToast(); fn(); } }));
    el.classList.toggle('act', !!action); el.classList.add('on');
    root.clearTimeout(toastTimer); toastTimer = root.setTimeout(hideToast, action ? 6000 : 2600);
  }
  function hideToast() { root.clearTimeout(toastTimer); doc.getElementById('toast').classList.remove('on'); }

  /* 고르는 단추 묶음(하나만) — 고른 쪽으로 유리 방울이 미끄러진다. options: [[값, 이름]] → { el, set(값) } */
  function seg(options, value, onPick, label) {
    var el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label, style: '--n:' + options.length }, [h('i', { class: 'drop', 'aria-hidden': 'true' })]);
    options.forEach(function (o) { el.appendChild(h('button', { type: 'button', role: 'radio', 'data-v': o[0], text: o[1], onclick: function () { set(o[0]); onPick(o[0]); } })); });
    el.addEventListener('keydown', function (e) {
      var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k) return;
      e.preventDefault(); e.stopPropagation();
      var bs = el.querySelectorAll('button'), i = (Array.prototype.indexOf.call(bs, doc.activeElement) + k + bs.length) % bs.length; bs[i].focus(); bs[i].click();
    });
    function set(v) {
      var i = -1;
      options.forEach(function (o, k) { var on = String(o[0]) === String(v), b = el.children[k + 1]; if (on) i = k; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      el.style.setProperty('--i', Math.max(0, i)); el.classList.toggle('none', i < 0); if (i < 0) el.children[1].tabIndex = 0;
    }
    set(value);
    return { el: el, set: set };
  }
  /* 켜고 끄기 — 아이폰 모양의 스위치. → { el, input } */
  function toggle(label, on, onChange) {
    var input = h('input', { type: 'checkbox', role: 'switch', onchange: function () { onChange(input.checked); } }); input.checked = on;
    return { el: h('label', { class: 'switch' }, [h('span', { text: label }), input, h('i', { 'aria-hidden': 'true' })]), input: input };
  }

  function layer() { return doc.getElementById('layer'); }
  function focusables(el) { return Array.prototype.filter.call(el.querySelectorAll('button,input,textarea,select,a[href],[tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.tabIndex >= 0 && n.offsetParent !== null; }); }

  /* 화면 자판이 창의 단추를 가리지 않게 — 아이폰은 자판이 올라와도 화면 배치를 줄이지 않으므로, 실제로 보이는 부분(visualViewport)에 맞춰 창을 올린다 */
  var vv = root.visualViewport;
  function fitKeyboard() {
    var under = vv && openSheets.length && vv.scale < 1.02 ? Math.round(root.innerHeight - vv.height - vv.offsetTop) : 0, el = layer();
    if (under > 60) { el.style.setProperty('--kb', under + 'px'); el.style.setProperty('--seen', Math.round(vv.height) + 'px'); }
    else { el.style.removeProperty('--kb'); el.style.removeProperty('--seen'); }
  }
  if (vv) { vv.addEventListener('resize', fitKeyboard); vv.addEventListener('scroll', fitKeyboard); }

  var openSheets = [];
  /* 창 — { title, tool:{ label, icon, id, aria, onClick }(머리 오른쪽 단추), body:Node, foot:[{ label, kind:'pri'|'danger'|'', icon, id, onClick(api) }], focus:'선택자', onClose } → { el, body, close } */
  function openSheet(o) {
    hideToast();
    var prev = doc.activeElement, closed = false;
    var back = h('div', { class: 'back' });
    var titleId = 'sh-' + Math.random().toString(36).slice(2, 8);
    var sheet = h('div', { class: 'sheet' + (o.cls ? ' ' + o.cls : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' });
    var api = { el: sheet, body: null, close: close };
    sheet.appendChild(h('div', { class: 'sheet-head' }, [h('h3', { id: titleId, text: o.title || '' }), o.tool ? btn('chip', o.tool.icon, o.tool.label, o.tool.onClick, { id: o.tool.id, 'aria-label': o.tool.aria || o.tool.label }) : null, btn('ibtn sheet-close', 'x', '', function () { close(); }, { 'aria-label': '닫기' })]));
    api.body = sheet.appendChild(h('div', { class: 'sheet-body' }, [o.body]));
    if (o.foot && o.foot.length) {
      sheet.appendChild(h('div', { class: 'sheet-foot' }, o.foot.map(function (b) { return btn(b.kind || '', b.icon, b.label, function () { b.onClick(api); }, { id: b.id, 'aria-label': b.label || b.aria }); })));
    }
    function onKey(e) {
      if (openSheets[openSheets.length - 1] !== api || e.isComposing || e.keyCode === 229) return;   /* 한글을 조합하는 중의 Esc는 조합을 끝내는 것 */
      if (e.key === 'Escape') { if (menuClose) return; e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(sheet); if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (doc.activeElement === first || doc.activeElement === sheet)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    function close(result) {
      if (closed) return; closed = true;
      openSheets.splice(openSheets.indexOf(api), 1);
      doc.removeEventListener('keydown', onKey, true);
      back.classList.remove('on'); sheet.classList.remove('on');
      root.setTimeout(function () { if (back.parentNode) back.parentNode.removeChild(back); if (sheet.parentNode) sheet.parentNode.removeChild(sheet); }, 300);
      if (!openSheets.length) doc.documentElement.classList.remove('lock', 'gutter');
      if (prev && typeof prev.focus === 'function' && doc.contains(prev)) { try { prev.focus({ preventScroll: true }); } catch (e) { /* 그냥 둔다 */ } }
      if (o.onClose) o.onClose(result);
    }
    back.addEventListener('click', function () { close(); });
    doc.addEventListener('keydown', onKey, true);
    layer().appendChild(back); layer().appendChild(sheet);
    openSheets.push(api); fitKeyboard();
    if (root.innerWidth > doc.documentElement.clientWidth) doc.documentElement.classList.add('gutter');
    doc.documentElement.classList.add('lock');
    void sheet.offsetHeight;   /* 처음 자리를 그린 뒤 올라오게 */
    back.classList.add('on'); sheet.classList.add('on');
    var target = o.focus ? sheet.querySelector(o.focus) : null;
    try { (target || sheet).focus({ preventScroll: true }); } catch (e) { /* 그냥 둔다 */ }
    return api;
  }

  /* 하나를 고르는 창 → Promise<값|null>. options: [{ value, label, note, danger }] */
  function choose(o) {
    return new Promise(function (resolve) {
      var picked = null, api;
      api = openSheet({
        title: o.title, cls: 'small',
        body: h('div', {}, [o.message ? h('p', { text: o.message }) : null, h('div', { class: 'picks' }, o.options.map(function (x) {
          return h('button', { type: 'button', class: x.danger ? 'danger' : '', 'data-v': x.value, onclick: function () { picked = x.value; api.close(); } }, [h('b', { text: x.label }), x.note ? h('small', { text: x.note }) : null]);
        }))]),
        focus: '.picks button', onClose: function () { resolve(picked); }
      });
    });
  }

  var menuClose = null;
  /* 작은 메뉴 — 단추 옆에 뜨는 유리 판. items: [{ label, icon, danger, onClick } | 'sep'] */
  function openMenu(anchor, items) {
    if (menuClose) menuClose();
    var menu = h('div', { class: 'menu', role: 'menu' });
    items.forEach(function (it) { menu.appendChild(it === 'sep' ? h('hr') : btn(it.danger ? 'danger' : '', it.icon, it.label, function () { close(); it.onClick(); }, { role: 'menuitem' })); });
    /* 투명한 막 — 메뉴를 닫으려고 바깥을 누른 것이 그 밑의 단추까지 누르지 않게 */
    var veil = h('div', { class: 'menu-veil', onclick: function () { close(); } });
    layer().appendChild(veil); layer().appendChild(menu);
    var r = anchor.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight, vw = doc.documentElement.clientWidth, vh = root.innerHeight;
    var left = Math.max(12, Math.min(r.right - mw, vw - mw - 12)), below = r.bottom + 6 + mh <= vh - 12;
    var top = below ? r.bottom + 6 : Math.max(12, r.top - 6 - mh);
    menu.style.left = left + 'px'; menu.style.top = top + 'px';
    menu.style.setProperty('--ox', Math.round(r.right - left - r.width / 2) + 'px'); menu.style.setProperty('--oy', below ? '0%' : '100%');
    void menu.offsetHeight; menu.classList.add('on');
    anchor.setAttribute('aria-expanded', 'true');
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); try { anchor.focus(); } catch (err) { /* 그냥 둔다 */ } return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var f = focusables(menu), i = f.indexOf(doc.activeElement); if (!f.length) return;
      e.preventDefault(); e.stopPropagation(); f[(i + (e.key === 'ArrowDown' ? 1 : f.length - 1)) % f.length].focus();
    }
    function close() {
      if (menuClose !== close) return; menuClose = null;
      if (veil.parentNode) veil.parentNode.removeChild(veil);
      doc.removeEventListener('keydown', onKey, true);
      root.removeEventListener('scroll', close, true); root.removeEventListener('resize', close);
      anchor.removeAttribute('aria-expanded'); menu.classList.remove('on');
      root.setTimeout(function () { if (menu.parentNode) menu.parentNode.removeChild(menu); }, 160);
    }
    menuClose = close;
    root.setTimeout(function () {
      if (menuClose !== close) return;
      doc.addEventListener('keydown', onKey, true);
      root.addEventListener('scroll', close, true); root.addEventListener('resize', close);
    }, 0);
    var first = focusables(menu)[0]; if (first) { try { first.focus({ preventScroll: true }); } catch (e) { /* 그냥 둔다 */ } }
    return close;
  }

  root.CalUI = { ic: ic, hydrateIcons: hydrateIcons, esc: esc, h: h, btn: btn, toast: toast, seg: seg, toggle: toggle, openSheet: openSheet, choose: choose, openMenu: openMenu,
    busy: function () { return openSheets.length > 0 || !!menuClose; } };
})(window);
