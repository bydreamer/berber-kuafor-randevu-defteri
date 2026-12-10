/* Tab screens and the first-run screen. */
(function (root, f) { root.RDScreens = f(root.RDDom, root.RDDates, root.RDUiBackup, root.RDUiServices, root.RDUiDay, root.RDUiAppointment, root.RDUiCustomers, root.RDUiWeek); })(this, function (Dom, Dates, UiBackup, UiServices, UiDay, UiAppt, UiCust, UiWeek) {
  'use strict';
  var h = Dom.h;
  var PURPOSE = UiDay.PURPOSE;
  var LOSS = 'Bilgilerin sadece bu telefonda. Tarayıcı verisini silersen kaybolur. Haftada bir yedek al.';

  var FIRST_STEP = 'Önce fiyat listeni yaz (örnek: Saç kesimi 250 ₺), sonra randevu eklersin.';

  var ABOUT = [
    'Randevu Defteri, berber ve kuaförler için ücretsiz bir randevu defteridir. Üyelik yok.',
    'Bilgilerin yalnızca bu telefonun tarayıcısında durur; internete gönderilmez.',
    'Haftada bir Yedek ekranından dosyayı indir. Telefon kaybolursa aynı yerden geri yüklersin.',
    "Ana ekrana eklemek için tarayıcı menüsünden 'Ana ekrana ekle' seç; uygulama gibi açılır."
  ];
  // Plain privacy note (no legal claims).
  var PRIVACY = [
    'Gizlilik: Bilgilerin bu telefonda kalır; hiçbir sunucuya gönderilmez.',
    'Yedek dosyasında müşteri adları ve telefonlar şifresiz yazılıdır; dosyayı dikkatli sakla ve dikkatli paylaş.',
    "WhatsApp düğmesi, yalnızca ona dokunduğunda müşterinin numarasıyla WhatsApp'ı açar."
  ];

  function ilk(ctx) {
    return h('section', { class: 'first-run' },
      h('h1', null, 'Randevu Defteri'),
      h('p', { class: 'lead' }, PURPOSE),
      h('p', { class: 'loss' }, LOSS),
      h('p', { class: 'hint' }, FIRST_STEP),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-main', onclick: function () {
          ctx.run(async function () { await ctx.repo.completeFirstRun(); ctx.requestPersist(true); ctx.navigate('#/hizmetler'); });
        } }, 'İlk hizmetini ekle'),
        UiBackup.restoreButton(ctx, 'btn btn-quiet')));
  }

  function dahaFazla(overdue) {
    return [h('h1', null, 'Daha fazla'),
      h('ul', { class: 'menu' },
        h('li', null, h('a', { href: '#/hizmetler' }, 'Hizmetler')),
        h('li', null, h('a', { href: '#/gun-sonu' }, 'Gün sonu')),
        overdue ? h('li', { class: 'menu-note' }, 'Yedek zamanı geldi.') : null,
        h('li', null, h('a', { href: '#/yedek' }, 'Yedek'))),
      h('section', { class: 'about' },
        h('h2', null, 'Nasıl çalışır?'),
        ABOUT.map(function (line) { return h('p', null, line); }),
        PRIVACY.map(function (line) { return h('p', { class: 'privacy' }, line); }))];
  }
  return { ilk: ilk, bugun: UiDay.bugun, gunSonu: UiDay.gunSonu, randevu: UiAppt.render, hasForm: UiAppt.has, hafta: UiWeek.hafta, musteriler: UiCust.list, musteri: UiCust.card, dahaFazla: dahaFazla, hizmetler: UiServices.render, yedek: UiBackup.renderScreen, PURPOSE: PURPOSE, LOSS: LOSS, PRIVACY: PRIVACY };
});
