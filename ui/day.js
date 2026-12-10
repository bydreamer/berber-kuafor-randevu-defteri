/* Bugün (the day's list) and Gün sonu (done work and the day's total). */
(function (root, f) { root.RDUiDay = f(root.RDDom, root.RDMoney, root.RDDates, root.RDUiAppointment, root.RDUiBackup); })(this, function (Dom, Money, Dates, UiAppt, UiBackup) {
  'use strict';
  var h = Dom.h;
  var PURPOSE = 'Randevularını, müşteri notlarını ve günlük kazancını tek yerde tut. Berber ve kuaförler için; üyelik yok, her şey telefonunda.';
  var DONE_HINT = "Hizmet bitince randevuya dokun, 'Yapıldı, ödeme alındı' de.";
  var FIRST_HINT = 'Şimdi ilk randevunu ekle.';

  function services(a) { return a.items.map(function (it) { return it.name; }).join(' + '); }

  function row(ctx, a) {
    return h('li', null, h('button', { type: 'button', class: 'appt', onclick: function () {
      ctx.run(async function () {
        var cur = await ctx.repo.getAppointment(a.id); // fresh from the store: the button may be stale
        if (!cur) { ctx.notify('Bu randevu artık listede yok. Listeye dönüp tekrar bak.', 'error'); return; }
        UiAppt.openEdit(ctx, cur);
      });
    } },
      h('span', { class: 'appt-time' }, a.start), ' ',
      h('span', { class: 'appt-body' },
        h('span', { class: 'appt-name' }, a.customerName), ' ',
        h('span', { class: 'appt-svc' }, services(a)),
        a.status === 'done' ? [' ', h('span', { class: 'appt-done' }, '✓ Yapıldı')] : null),
      ' ', h('span', { class: 'appt-price' }, Money.formatTL(a.totalKurus))));
  }

  function dayNav(date, today) {
    return h('div', { class: 'daynav' },
      h('a', { class: 'btn btn-small btn-quiet', href: UiAppt.dayHash(Dates.addDays(date, -1)) }, 'Önceki gün'),
      date !== today ? h('a', { class: 'btn btn-small btn-quiet', href: '#/bugun' }, 'Bugüne dön') : null,
      h('a', { class: 'btn btn-small btn-quiet', href: UiAppt.dayHash(Dates.addDays(date, 1)) }, 'Sonraki gün'));
  }

  function bugun(ctx, view, now, date) {
    var today = Dates.isoDay(now), day = view.day, isToday = date === today;
    var out = [h('h1', null, isToday ? 'Bugün' : Dates.isoLabel(date)), isToday ? h('p', { class: 'date' }, Dates.dayLabel(now)) : null, dayNav(date, today)];
    // Just starting: services exist but there is no customer or appointment yet. Show the purpose line and the next step.
    var starting = isToday && view.services.length > 0 && view.records === view.services.length;
    if (starting) out.push(h('p', { class: 'hint purpose' }, PURPOSE));
    var n = view.nudge;
    if (n && !n.hidden) {
      out.push(h('div', { class: 'banner', role: 'region', 'aria-label': 'Yedek hatırlatması' },
        h('p', null, n.text),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-small btn-banner', onclick: function () { UiBackup.doExport(ctx, 'download'); } }, 'Şimdi yedekle'),
          h('button', { type: 'button', class: 'btn btn-small btn-quiet', onclick: function () { ctx.run(function () { return ctx.repo.dismissNudge(); }); } }, 'Yarın hatırlat'))));
    }
    if (day.appointments.length) {
      out.push(h('ul', { class: 'appts' }, day.appointments.map(function (a) { return row(ctx, a); })));
      if (!day.doneCount) out.push(h('p', { class: 'hint' }, DONE_HINT));
    }
    else if (isToday) out.push(h('div', { class: 'empty' }, h('p', null, "Bugün randevu yok. İlk randevuyu ekle: örneğin 'Ahmet, saç kesimi, 14:00'."), starting ? h('p', { class: 'first-step' }, FIRST_HINT) : null));
    else out.push(h('div', { class: 'empty' }, h('p', null, 'Bu gün için randevu yok.')));
    out.push(h('div', { class: 'main-action' }, h('button', { type: 'button', class: 'btn btn-main', onclick: function () { UiAppt.openNew(ctx, date); } }, '+ Randevu ekle')));
    if (isToday && day.appointments.length) {
      out.push(h('p', { class: 'earn' }, 'Bugün kazanç: ' + Money.formatTL(day.totalKurus) + ' (ödemesi alınanlar) - ', h('a', { href: '#/gun-sonu' }, 'Gün sonuna bak')));
    }
    return out;
  }

  function gunSonu(ctx, view, now) {
    var day = view.day, done = day.appointments.filter(function (a) { return a.status === 'done'; });
    var out = [h('h1', null, 'Gün sonu'), h('p', { class: 'date' }, Dates.dayLabel(now))];
    if (done.length) {
      out.push(h('ul', { class: 'rows' }, done.map(function (a) {
        return h('li', { class: 'row' }, h('span', { class: 'row-name' }, a.start + ' ' + a.customerName + ' - ' + services(a)), h('span', { class: 'row-price' }, Money.formatTL(a.totalKurus)));
      })));
    } else {
      out.push(h('div', { class: 'empty' }, h('p', null, "Bugün tamamlanan iş yok. Randevuya dokunup 'Yapıldı, ödeme alındı' de; kazanç burada görünür.")));
    }
    out.push(h('p', { class: 'total' }, 'Bugün: ' + Money.formatTL(day.totalKurus)));
    out.push(h('p', { class: 'hint' }, 'Yedek dosyası telefonuna iner.'));
    out.push(h('div', { class: 'main-action' }, h('button', { type: 'button', class: 'btn btn-main', onclick: function () { UiBackup.doExport(ctx, 'download'); } }, 'Günü kapat ve yedek al')));
    return out;
  }
  return { bugun: bugun, gunSonu: gunSonu, PURPOSE: PURPOSE, FIRST_HINT: FIRST_HINT };
});
