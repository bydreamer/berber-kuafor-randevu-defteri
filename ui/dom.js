/* DOM helpers. User text is only ever set as text nodes or attributes, never parsed as markup. */
(function (root, f) { root.RDDom = f(); })(this, function () {
  'use strict';
  // h('button', {class:'btn', onclick: fn, disabled: true}, 'Text', childNode, [more])
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'class') el.className = v;
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, String(v));
      });
    }
    function add(c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      el.appendChild(c && c.nodeType ? c : document.createTextNode(String(c)));
    }
    for (var i = 2; i < arguments.length; i++) add(arguments[i]);
    return el;
  }

  // Modal question. opts: {title, lines[], confirmLabel, cancelLabel, danger, onConfirm: async fn}
  // The first tap on confirm locks both buttons, so a double tap cannot run the action twice.
  function dialog(opts) {
    var previous = document.activeElement;
    var closed = false;
    var confirmBtn, cancelBtn;
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (previous && previous.focus && document.contains(previous)) previous.focus();
    }
    function onKey(e) {
      if (e.key === 'Escape' && !confirmBtn.disabled) { e.preventDefault(); close(); }
      else if (e.key === 'Tab') {
        var f = [cancelBtn, confirmBtn].filter(function (b) { return !b.disabled; });
        if (!f.length) { e.preventDefault(); return; }
        var i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    }
    confirmBtn = h('button', { type: 'button', class: 'btn ' + (opts.danger ? 'btn-danger' : 'btn-main'), onclick: async function () {
      if (confirmBtn.disabled) return;
      confirmBtn.disabled = true; cancelBtn.disabled = true;
      try { await opts.onConfirm(); } finally { close(); }
    } }, opts.confirmLabel);
    cancelBtn = h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () { if (!cancelBtn.disabled) close(); } }, opts.cancelLabel || 'Vazgeç');
    var box = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' },
      h('h2', { id: 'dlg-title' }, opts.title),
      (opts.lines || []).map(function (l) { return h('p', null, l); }),
      h('div', { class: 'actions' }, confirmBtn, cancelBtn));
    var overlay = h('div', { class: 'overlay' }, box);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey, true);
    cancelBtn.focus();
    return { close: close };
  }
  return { h: h, dialog: dialog };
});
