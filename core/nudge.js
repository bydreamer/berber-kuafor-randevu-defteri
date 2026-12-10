/* Backup nudge: pure. ux.md: no backup for 7 days or 20+ changes since the last one. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(function (n, p) { return require(p); }); else root.RDNudge = f(function (n) { return root[n]; }); })(this, function (dep) {
  'use strict';
  var Dates = dep('RDDates', './dates.js');
  var DAYS_LIMIT = 7, CHANGES_LIMIT = 20, HIDE_MS = 86400000;

  // settings: {createdAt, lastBackupAt, changes, persist, nudgeDismissedAt}; records = number of stored records.
  // -> null (nothing to lose or backup fresh) or {overdue:true, hidden:boolean, text, strong}
  function compute(settings, records, now) {
    var s = settings || {};
    if (!records || records <= 0) return null;
    var base = s.lastBackupAt || s.createdAt || null;
    var days = base ? Dates.daysBetween(base, now) : null;
    if (days === null) days = s.lastBackupAt ? DAYS_LIMIT : 0;
    if (days < 0) days = 0;
    var changes = s.changes || 0;
    var late = days >= DAYS_LIMIT, many = changes >= CHANGES_LIMIT;
    if (!late && !many) return null;
    var head;
    if (!s.lastBackupAt) head = late ? 'Henüz yedek almadın.' : 'Henüz yedek almadın; ' + changes + ' değişiklik yaptın.';
    else if (late) head = 'Son yedeğin ' + days + ' gün önce.';
    else head = 'Son yedeğinden beri ' + changes + ' değişiklik yaptın.';
    var strong = s.persist === 'denied';
    var text = head + ' Kaybetmemek için şimdi yedekle.' + (strong ? ' Yedek almazsan veri silinebilir.' : '');
    var dismissed = s.nudgeDismissedAt ? Date.parse(s.nudgeDismissedAt) : NaN;
    var t = now instanceof Date ? now.getTime() : Date.parse(now);
    var hidden = isFinite(dismissed) && t - dismissed >= 0 && t - dismissed < HIDE_MS;
    return { overdue: true, hidden: hidden, text: text, strong: strong };
  }
  return { compute: compute, DAYS_LIMIT: DAYS_LIMIT, CHANGES_LIMIT: CHANGES_LIMIT };
});
