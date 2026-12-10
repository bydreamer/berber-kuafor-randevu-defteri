/* Dates in Turkish. "Today" is the Istanbul calendar day (UTC+3, no DST since 2016); `now` is always passed in. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RDDates = f(); })(this, function () {
  'use strict';
  var MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  var DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  var HOUR = 3600000, DAY = 86400000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ms(x) { return x instanceof Date ? x.getTime() : (typeof x === 'number' ? x : Date.parse(x)); }
  // The Istanbul wall clock as a Date whose UTC fields hold that wall clock.
  function wall(x) { return new Date(ms(x) + 3 * HOUR); }

  // -> 'YYYY-MM-DD' (Istanbul) or null for an unreadable value
  function isoDay(x) {
    var t = ms(x);
    if (!isFinite(t)) return null;
    var d = wall(t);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function parseISO(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return t;
  }
  // Whole calendar days from a to b (b later = positive); null when unreadable.
  function daysBetween(a, b) {
    var ta = parseISO(isoDay(a)), tb = parseISO(isoDay(b));
    return ta === null || tb === null ? null : Math.round((tb - ta) / DAY);
  }
  // "Perşembe 10 Aralık"
  function dayLabel(x) {
    var d = wall(x);
    return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
  }
  // "10 Ara"
  function shortLabel(x) {
    var t = ms(x);
    if (!isFinite(t)) return '';
    var d = wall(t);
    return d.getUTCDate() + ' ' + SHORT[d.getUTCMonth()];
  }
  // 'YYYY-MM-DD' plus n whole days (n may be negative) -> 'YYYY-MM-DD'; null for an unreadable date
  function addDays(iso, n) {
    var t = parseISO(iso);
    return t === null ? null : isoDay(new Date(t + n * DAY - 3 * HOUR));
  }
  // Istanbul wall-clock time 'HH:MM' of an instant, or null
  function timeOf(x) {
    var t = ms(x);
    if (!isFinite(t)) return null;
    var d = wall(t);
    return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }
  // The next free 15-minute step after `now` (Istanbul), 'HH:MM'. After 23:45 there is no valid slot left today: '' (the caller leaves the time empty). Unreadable input: 09:00.
  function nextQuarter(x) {
    var t = ms(x);
    if (!isFinite(t)) return '09:00';
    var d = wall(t);
    var mins = d.getUTCHours() * 60 + d.getUTCMinutes();
    var next = (Math.floor(mins / 15) + 1) * 15;
    if (next >= 24 * 60) return '';
    return pad(Math.floor(next / 60)) + ':' + pad(next % 60);
  }
  // 'YYYY-MM-DD' -> 'Perşembe 10 Aralık' (an ISO day, not an instant); '' when unreadable
  function isoLabel(iso) {
    var t = parseISO(iso);
    return t === null ? '' : dayLabel(new Date(t - 3 * HOUR));
  }
  // Monday of the week that holds this ISO day ('YYYY-MM-DD'); null when unreadable. Weeks run Monday to Sunday.
  function weekStart(iso) {
    var t = parseISO(iso);
    if (t === null) return null;
    var dow = new Date(t).getUTCDay(); // 0 = Sunday
    return addDays(iso, -((dow + 6) % 7));
  }
  // The seven ISO days Monday..Sunday of the week that holds `iso`; [] when unreadable.
  function weekDays(iso) {
    var s = weekStart(iso), out = [];
    if (s === null) return out;
    for (var i = 0; i < 7; i++) out.push(addDays(s, i));
    return out;
  }
  // 'YYYY-MM-DD' -> '10 Ara' (an ISO day, not an instant); '' when unreadable
  function isoShort(iso) {
    var t = parseISO(iso);
    return t === null ? '' : shortLabel(new Date(t - 3 * HOUR));
  }
  // 'YYYY-MM-DD' -> 'Perşembe'; '' when unreadable
  function isoDayName(iso) {
    var t = parseISO(iso);
    return t === null ? '' : DAYS[new Date(t).getUTCDay()];
  }
  return { weekStart: weekStart, weekDays: weekDays, isoShort: isoShort, isoDayName: isoDayName, isoDay: isoDay, parseISO: parseISO, daysBetween: daysBetween, dayLabel: dayLabel, shortLabel: shortLabel, DAY: DAY,
    addDays: addDays, timeOf: timeOf, nextQuarter: nextQuarter, isoLabel: isoLabel };
});
