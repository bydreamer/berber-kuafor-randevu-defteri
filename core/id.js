/* Random ids. Works without a secure context (file://) and in Node: uses getRandomValues when present. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RDId = f(); })(this, function () {
  'use strict';
  function bytes(n) {
    var a = new Uint8Array(n);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) { crypto.getRandomValues(a); }
    else { for (var i = 0; i < n; i++) { a[i] = Math.floor(Math.random() * 256); } }
    return a;
  }
  // 16 random bytes as 32 hex chars with dashes (UUID-like, not a strict UUID).
  function newId() {
    var b = bytes(16), s = '';
    for (var i = 0; i < 16; i++) { s += (b[i] < 16 ? '0' : '') + b[i].toString(16); if (i === 3 || i === 5 || i === 7 || i === 9) s += '-'; }
    return s;
  }
  return { newId: newId };
});
