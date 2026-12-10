/* Hafta: the Monday..Sunday week as seven day rows with appointment counts. */
(function (root, f) { root.RDUiWeek = f(root.RDDom, root.RDDates, root.RDUiAppointment); })(this, function (Dom, Dates, UiAppt) {
  'use strict';
  var h = Dom.h;
  var EMPTY = "Bu hafta randevu yok. Bir güne dokun ya da '+ Randevu ekle' ile ilk randevuyu ekle.";

  function countText(n) { return n ? n + ' randevu' : 'Randevu yok'; }

  function hafta(ctx, view, now) {
    var today = Dates.isoDay(now), wk = view.week, days = wk.days;
    var thisWeek = Dates.weekStart(today) === wk.start;
    var out = [h('h1', null, 'Hafta'),
      h('p', { class: 'date' }, Dates.isoShort(days[0].date) + ' - ' + Dates.isoShort(days[6].date)),
      h('div', { class: 'daynav' },
        h('a', { class: 'btn btn-small btn-quiet', href: '#/hafta/' + Dates.addDays(wk.start, -7) }, 'Önceki hafta'),
        thisWeek ? null : h('a', { class: 'btn btn-small btn-quiet', href: '#/hafta' }, 'Bu hafta'),
        h('a', { class: 'btn btn-small btn-quiet', href: '#/hafta/' + Dates.addDays(wk.start, 7) }, 'Sonraki hafta'))];
    out.push(h('ul', { class: 'week' }, days.map(function (d) {
      var isToday = d.date === today;
      return h('li', null, h('a', { class: 'wday' + (isToday ? ' wday-today' : ''), href: UiAppt.dayHash(d.date), 'aria-current': isToday ? 'date' : null },
        h('span', { class: 'wday-name' }, Dates.isoDayName(d.date) + ' ' + Dates.isoShort(d.date), isToday ? [' ', h('span', { class: 'wday-tag' }, '(bugün)')] : null),
        ' ', h('span', { class: 'wday-count' + (d.count ? '' : ' wday-zero') }, countText(d.count)), h('span', { class: 'wday-go', 'aria-hidden': 'true' }, '›')));
    })));
    if (!wk.total) out.push(h('div', { class: 'empty' }, h('p', null, EMPTY)));
    out.push(h('div', { class: 'main-action' }, h('button', { type: 'button', class: 'btn btn-main', onclick: function () { UiAppt.openNew(ctx, today); } }, '+ Randevu ekle')));
    return out;
  }
  return { hafta: hafta, EMPTY: EMPTY };
});
