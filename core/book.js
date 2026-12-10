/* Day book rules: input checks, time clashes, day lists and totals. Pure. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(function (n, p) { return require(p); }); else root.RDBook = f(function (n) { return root[n]; }); })(this, function (dep) {
  'use strict';
  var Dates = dep('RDDates', './dates.js');
  var Text = dep('RDText', './text.js');
  var MAX_NAME = 60, MAX_NOTE = 500, MAX_ITEMS = 20;
  var MSG = {
    name: 'Müşteri adı yaz. Örnek: Ahmet.',
    nameLong: 'Müşteri adı en fazla ' + MAX_NAME + ' harf olabilir.',
    service: 'Bir hizmet seç. Örnek: Saç kesimi.',
    manyServices: 'En fazla ' + MAX_ITEMS + ' hizmet seçebilirsin.',
    date: 'Günü seç.',
    time: 'Saati 15 dakikalık adımlarla yaz. Örnek: 14:00 ya da 14:15.',
    note: 'Not en fazla ' + MAX_NOTE + ' harf olabilir.',
    gone: 'Bu randevu artık listede yok. Listeye dönüp tekrar bak.',
    already: "Bu randevu zaten 'Yapıldı' olarak işaretli."
  };

  // 'HH:MM' on a 15-minute step (also accepts '9:30' and '09.30'), or null
  function parseTime(s) {
    var m = /^(\d{1,2})[:.](\d{2})$/.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59 || mi % 15 !== 0) return null;
    return (h < 10 ? '0' : '') + h + ':' + m[2];
  }
  function validDate(s) {
    var t = Dates.parseISO(s);
    if (t === null) return false;
    var y = new Date(t).getUTCFullYear();
    return y >= 2000 && y <= 2100;
  }

  // input: {customerText, serviceIds[], date, start, note} as typed. -> {ok, name, serviceIds, date, start, note} | {ok:false, field, error}
  function validate(input) {
    var i = input || {};
    var name = Text.clean(i.customerText);
    if (!name) return { ok: false, field: 'customer', error: MSG.name };
    if (name.length > MAX_NAME) return { ok: false, field: 'customer', error: MSG.nameLong };
    var ids = [];
    (Array.isArray(i.serviceIds) ? i.serviceIds : []).forEach(function (x) { if (typeof x === 'string' && ids.indexOf(x) < 0) ids.push(x); });
    if (!ids.length) return { ok: false, field: 'service', error: MSG.service };
    if (ids.length > MAX_ITEMS) return { ok: false, field: 'service', error: MSG.manyServices };
    if (!validDate(i.date)) return { ok: false, field: 'date', error: MSG.date };
    var start = parseTime(i.start);
    if (!start) return { ok: false, field: 'time', error: MSG.time };
    var note = String(i.note == null ? '' : i.note).trim();
    if (note.length > MAX_NOTE) return { ok: false, field: 'note', error: MSG.note };
    return { ok: true, name: name, serviceIds: ids, date: i.date, start: start, note: note };
  }

  function live(a) { return a && a.status !== 'cancelled'; }
  // The other live appointment at the same day and start time, or null. Same start = clash (the price list has no durations).
  function findClash(appts, probe) {
    var list = appts || [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (live(a) && a.date === probe.date && a.start === probe.start && a.id !== probe.excludeId) return a;
    }
    return null;
  }
  function clashMessage(name) { return 'Bu saatte ' + Text.genitive(name) + ' randevusu var. Başka saat seç ya da yine de kaydet.'; }

  function total(items) { return (items || []).reduce(function (s, it) { return s + (it.priceKurus | 0); }, 0); }
  // Live appointments of one day, earliest first (ties by creation order).
  function dayList(appts, date) {
    return (appts || []).filter(function (a) { return live(a) && a.date === date; }).sort(function (a, b) {
      return a.start < b.start ? -1 : a.start > b.start ? 1 : String(a.createdAt) < String(b.createdAt) ? -1 : String(a.createdAt) > String(b.createdAt) ? 1 : 0;
    });
  }
  // Day-end figures: only appointments marked done count; cancelled and still-booked ones never do.
  function daySummary(appts, date) {
    var list = dayList(appts, date);
    var done = list.filter(function (a) { return a.status === 'done'; });
    return { count: list.length, doneCount: done.length, done: done,
      totalKurus: done.reduce(function (s, a) { return s + a.totalKurus; }, 0) };
  }
  return { validate: validate, parseTime: parseTime, findClash: findClash, clashMessage: clashMessage, total: total,
    dayList: dayList, daySummary: daySummary, MSG: MSG, MAX_NAME: MAX_NAME, MAX_NOTE: MAX_NOTE, MAX_ITEMS: MAX_ITEMS };
});
