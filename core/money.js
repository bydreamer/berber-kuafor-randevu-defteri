/* Money as integer kurus. Never floats. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RDMoney = f(); })(this, function () {
  'use strict';
  var MAX_KURUS = 100000000; // 1.000.000 TL: far above any salon price; stops typos like 2500000

  // "250", "250,50", "250.5", "1.250", "1.250,50", "250 ₺", "250 TL" -> kurus integer, or null when not a clear amount.
  function parseKurus(text) {
    var s = String(text == null ? '' : text).replace(/\s+/g, '').replace(/(tl|₺)$/i, '');
    var whole, frac = '';
    if (s === '') return null;
    if (s.indexOf(',') !== -1) {
      var m = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})$/.exec(s);
      if (!m) return null;
      whole = m[1].replace(/\./g, ''); frac = m[2];
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      whole = s.replace(/\./g, '');
    } else {
      var d = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
      if (!d) return null;
      whole = d[1]; frac = d[2] || '';
    }
    if (whole.length > 9) return null;
    var kurus = parseInt(whole, 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
    return kurus > MAX_KURUS ? null : kurus;
  }

  // 145000 -> "1.450 ₺"; 25050 -> "250,50 ₺"
  function formatTL(kurus) {
    var k = Math.round(Number(kurus) || 0), neg = k < 0; k = Math.abs(k);
    var whole = String(Math.floor(k / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var frac = k % 100;
    return (neg ? '-' : '') + whole + (frac ? ',' + (frac < 10 ? '0' : '') + frac : '') + ' ₺';
  }

  // Text for an edit field: 25000 -> "250", 25050 -> "250,50" (no thousands dots, so it parses back).
  function toInput(kurus) {
    var k = Math.round(Number(kurus) || 0), frac = k % 100;
    return String(Math.floor(k / 100)) + (frac ? ',' + (frac < 10 ? '0' : '') + frac : '');
  }
  return { parseKurus: parseKurus, formatTL: formatTL, toInput: toInput, MAX_KURUS: MAX_KURUS };
});
