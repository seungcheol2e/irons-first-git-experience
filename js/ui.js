/* IronUI — 선 아이콘 · 알림(토스트) · 아래에서 올라오는 창(시트) · 작은 메뉴 · 확인 창
   alert / confirm / prompt는 쓰지 않는다 (막아 둔 곳이 있어서) — 모두 화면 안에 그린다 */
(function (root) {
  'use strict';
  var doc = root.document;

  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M6 12h12"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    bolt: '<path d="M13 3 5 13.5h6L11 21l8-10.5h-6z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 15.5-4.5-4.5L8 19"/>',
    text: '<path d="M5 7h14M5 12h14M5 17h9"/>',
    up: '<path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    down: '<path d="M12 4v11M8 11l4 4 4-4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    pen: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m14.5 7.5 3 3"/>',
    card: '<rect x="4" y="3.5" width="16" height="17" rx="3.5"/><path d="M8 8.5h8M8 12.5h8M8 16.5h4.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.8"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    open: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    again: '<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20v-4.5h4.5"/>',
    share: '<path d="M12 15V4M8 7.5 12 4l4 3.5M7 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H17"/>'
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

  var toastTimer = 0;
  function toast(msg, ms) {
    var el = doc.getElementById('toast');
    if (!el) return;
    el.textContent = msg; el.classList.add('on');
    root.clearTimeout(toastTimer);
    toastTimer = root.setTimeout(function () { el.classList.remove('on'); }, ms || 2600);
  }

  function layer() { return doc.getElementById('layer'); }
  function focusables(el) { return Array.prototype.filter.call(el.querySelectorAll('button,input,textarea,select,a[href],[tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.offsetParent !== null; }); }

  /* 화면 자판이 창의 단추를 가리지 않게 — 아이폰은 자판이 올라와도 화면 배치를 줄이지 않으므로, 실제로 보이는 부분(visualViewport)에 맞춰 창을 올린다 */
  var vv = root.visualViewport;
  function fitKeyboard() {
    var under = vv && openSheets.length && vv.scale < 1.02 ? Math.round(root.innerHeight - vv.height - vv.offsetTop) : 0, el = layer();
    if (under > 60) { el.style.setProperty('--kb', under + 'px'); el.style.setProperty('--seen', Math.round(vv.height) + 'px'); }
    else { el.style.removeProperty('--kb'); el.style.removeProperty('--seen'); }
  }
  if (vv) { vv.addEventListener('resize', fitKeyboard); vv.addEventListener('scroll', fitKeyboard); }

  var openSheets = [];
  /* 창 — { title, body:Node, foot:[{ label, kind:'pri'|'danger'|'', icon, onClick(api) }], onClose } → { close, el, body } */
  function openSheet(o) {
    var prev = doc.activeElement, closed = false;
    var back = h('div', { class: 'back' });
    var titleId = 'sh-' + Math.random().toString(36).slice(2, 8);
    var sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' });
    var api = { el: sheet, body: null, close: close };
    var head = h('div', { class: 'sheet-head' }, [h('h3', { id: titleId, text: o.title || '' }), h('button', { type: 'button', class: 'ibtn sheet-close', 'aria-label': '닫기', html: ic('x'), onclick: function () { close(); } })]);
    var body = h('div', { class: 'sheet-body' }, [o.body]);
    api.body = body;
    sheet.appendChild(head); sheet.appendChild(body);
    if (o.foot && o.foot.length) {
      sheet.appendChild(h('div', { class: 'sheet-foot' }, o.foot.map(function (b) {
        var btn = h('button', { type: 'button', class: b.kind || '', html: (b.icon ? ic(b.icon) : '') + esc(b.label), onclick: function () { b.onClick(api, btn); } });
        if (b.id) btn.id = b.id;
        return btn;
      })));
    }
    function onKey(e) {
      if (openSheets[openSheets.length - 1] !== api || e.isComposing || e.keyCode === 229) return;   /* 한글을 조합하는 중의 Esc는 조합을 끝내는 것 */
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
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
      if (!openSheets.length) doc.documentElement.style.overflow = '';
      if (prev && typeof prev.focus === 'function' && doc.contains(prev)) { try { prev.focus({ preventScroll: true }); } catch (e) { /* 그냥 둔다 */ } }
      if (o.onClose) o.onClose(result);
    }
    back.addEventListener('click', function () { close(); });
    doc.addEventListener('keydown', onKey, true);
    layer().appendChild(back); layer().appendChild(sheet);
    openSheets.push(api); fitKeyboard();
    doc.documentElement.style.overflow = 'hidden';
    void sheet.offsetHeight;   /* 처음 자리를 그린 뒤 올라오게 */
    back.classList.add('on'); sheet.classList.add('on');
    var target = o.focus ? sheet.querySelector(o.focus) : null;
    try { (target || sheet).focus({ preventScroll: true }); } catch (e) { /* 그냥 둔다 */ }
    return api;
  }

  /* 확인 창 → Promise<boolean> */
  function confirmBox(o) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v, api) { if (done) return; done = true; resolve(v); if (api) api.close(); }
      openSheet({
        title: o.title, body: h('div', {}, [h('p', { text: o.message || '' })]),
        foot: [{ label: o.cancelLabel || '취소', onClick: function (api) { finish(false, api); } },
               { label: o.okLabel || '확인', kind: o.danger ? 'danger' : 'pri', id: 'confirm-ok', onClick: function (api) { finish(true, api); } }],
        onClose: function () { finish(false); }, focus: '#confirm-ok'
      });
    });
  }

  var menuClose = null;
  /* 작은 메뉴 — 단추 옆에 뜨는 유리 판. items: [{ label, icon, danger, disabled, onClick } | 'sep'] */
  function openMenu(anchor, items) {
    if (menuClose) menuClose();
    var menu = h('div', { class: 'menu', role: 'menu' });
    items.forEach(function (it) {
      if (it === 'sep') { menu.appendChild(h('hr')); return; }
      menu.appendChild(h('button', { type: 'button', role: 'menuitem', class: it.danger ? 'danger' : '', disabled: !!it.disabled, html: ic(it.icon) + esc(it.label),
        onclick: function () { close(); it.onClick(); } }));
    });
    /* 투명한 막 — 메뉴를 닫으려고 바깥을 누른 것이 그 밑의 단추까지 누르지 않게 */
    var veil = h('div', { class: 'menu-veil', onclick: function () { close(); } });
    layer().appendChild(veil); layer().appendChild(menu);
    var r = anchor.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight, vw = root.innerWidth, vh = root.innerHeight;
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
      e.preventDefault(); f[(i + (e.key === 'ArrowDown' ? 1 : f.length - 1)) % f.length].focus();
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

  root.IronUI = { ic: ic, hydrateIcons: hydrateIcons, esc: esc, h: h, toast: toast, openSheet: openSheet, confirm: confirmBox, openMenu: openMenu,
    closeMenu: function () { if (menuClose) menuClose(); }, sheetCount: function () { return openSheets.length; } };
})(window);
