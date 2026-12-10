/* Customer cards: phone checks for Turkey, search, card figures (derived from appointments, never stored). Pure. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(function (n, p) { return require(p); }); else root.RDCustomers = f(function (n) { return root[n]; }); })(this, function (dep) {
  'use strict';
  var Text = dep('RDText', './text.js');
  var Book = dep('RDBook', './book.js');
  var MSG = {
    phone: 'Telefon numarası geçersiz. Örnek: 0532 123 45 67.',
    gone: 'Bu müşteri kartı artık yok. Listeye dönüp tekrar bak.',
    noteLong: 'Not en fazla ' + Book.MAX_NOTE + ' harf olabilir.'
  };

  // Turkish number as typed (0532 123 45 67, 532-123-4567, +90 532 123 45 67, 0090 ...) -> {ok, phone, national}.
  // phone is the one stored form "0532 123 45 67"; empty input is fine (phone null).
  function normalizePhone(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: true, phone: null, national: null };
    if (s.length > 30 || !/^\+?[\d\s().-]+$/.test(s)) return { ok: false, error: MSG.phone };
    var d = s.replace(/\D/g, '');
    if (s.charAt(0) === '+' && d.slice(0, 2) !== '90') return { ok: false, error: MSG.phone };
    if (d.slice(0, 4) === '0090') d = d.slice(4);
    else if (d.length === 12 && d.slice(0, 2) === '90') d = d.slice(2);
    else if (d.length === 11 && d.charAt(0) === '0') d = d.slice(1);
    if (!/^[2-5]\d{9}$/.test(d)) return { ok: false, error: MSG.phone };
    return { ok: true, national: d, phone: '0' + d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6, 8) + ' ' + d.slice(8, 10) };
  }
  // A stored phone may come from an old backup in any shape: only a readable Turkish number gets links.
  function national(stored) { var r = normalizePhone(stored); return r.ok && r.national ? r.national : null; }
  function telHref(stored) { var n = national(stored); return n ? 'tel:+90' + n : null; }
  // Digits for a WhatsApp address (country code included, no plus): the page adds the address base.
  function waNumber(stored) { var n = national(stored); return n ? '90' + n : null; }

  // input has only the keys to check: name, phone, note. -> {ok, values:{...checked}} | {ok:false, field, error}
  function validate(input) {
    var i = input || {}, v = {};
    if (i.name !== undefined) {
      var name = Text.clean(i.name);
      if (!name) return { ok: false, field: 'name', error: Book.MSG.name };
      if (name.length > Book.MAX_NAME) return { ok: false, field: 'name', error: Book.MSG.nameLong };
      v.name = name;
    }
    if (i.phone !== undefined) {
      var p = normalizePhone(i.phone);
      if (!p.ok) return { ok: false, field: 'phone', error: p.error };
      v.phone = p.phone;
    }
    if (i.note !== undefined) {
      var note = String(i.note == null ? '' : i.note).trim();
      if (note.length > Book.MAX_NOTE) return { ok: false, field: 'note', error: MSG.noteLong };
      v.note = note;
    }
    return { ok: true, values: v };
  }

  // Another card with the same folded name (oldest first), or null.
  function findSameName(customers, name, exceptId) {
    var norm = Text.fold(name);
    var same = (customers || []).filter(function (c) { return c.nameNorm === norm && c.id !== exceptId; }).sort(function (a, b) {
      return String(a.createdAt) < String(b.createdAt) ? -1 : String(a.createdAt) > String(b.createdAt) ? 1 : 0;
    });
    return same[0] || null;
  }
  function duplicateMessage(c) {
    return c.name + ' adında bir müşteri zaten var' + (c.phone ? ' (' + c.phone + ')' : '') + '. Aynı kişiyse kartını aç; başka biriyse yine de ekle.';
  }

  // Name (folded) or phone digits. A query is a phone search when it has 3+ digits; "+90 532", "0532" and "532" all find 0532 ...
  function search(customers, query) {
    var q = Text.fold(query);
    if (!q) return (customers || []).slice();
    var digits = String(query).replace(/\D/g, '');
    var keys = [];
    if (digits.length >= 3 && /^[\d\s+().-]+$/.test(String(query).trim())) {
      keys.push(digits);
      if (digits.slice(0, 2) === '90') keys.push(digits.slice(2));
      if (digits.charAt(0) === '0') keys.push(digits.slice(1));
    }
    return (customers || []).filter(function (c) {
      if (c.nameNorm && c.nameNorm.indexOf(q) >= 0) return true;
      if (!keys.length || !c.phone) return false;
      var pd = String(c.phone).replace(/\D/g, '');
      return keys.some(function (k) { return k.length >= 3 && pd.indexOf(k) >= 0; });
    });
  }

  function later(a, b) { return a.date + ' ' + a.start < b.date + ' ' + b.start ? -1 : a.date + ' ' + a.start > b.date + ' ' + b.start ? 1 : 0; }
  // Card figures from this customer's appointments. today = 'YYYY-MM-DD'.
  // lastVisit: date of the latest done one; history: done, newest first; upcoming: still booked from today on, soonest first; pending: booked in the past, newest first.
  function cardData(appts, today) {
    var mine = (appts || []).filter(function (a) { return a && a.status !== 'cancelled'; });
    var history = mine.filter(function (a) { return a.status === 'done'; }).sort(function (a, b) { return later(b, a); });
    var upcoming = mine.filter(function (a) { return a.status === 'booked' && a.date >= today; }).sort(later);
    // pending: still "booked" although the day has passed (never marked done); shown so they do not vanish.
    var pending = mine.filter(function (a) { return a.status === 'booked' && a.date < today; }).sort(function (a, b) { return later(b, a); });
    return { lastVisit: history.length ? history[0].date : null, history: history, upcoming: upcoming, pending: pending };
  }
  return { normalizePhone: normalizePhone, telHref: telHref, waNumber: waNumber, validate: validate, findSameName: findSameName,
    duplicateMessage: duplicateMessage, search: search, cardData: cardData, MSG: MSG };
});
