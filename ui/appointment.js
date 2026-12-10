/* Randevu screen: add, edit, move, mark done, cancel. The draft lives in `form` until saved or left. */
(function (root, f) { root.RDUiAppointment = f(root.RDDom, root.RDMoney, root.RDDates, root.RDText, root.RDBook); })(this, function (Dom, Money, Dates, Text, Book) {
  'use strict';
  var h = Dom.h;
  var NO_SERVICES = "Fiyat listen boş. Örnek: 'Saç kesimi - 250 ₺'.";
  // null | {id, isNew, mode:'full'|'move', origName, keptItems[], customerText, customerId, serviceIds[], date, start, note, error, field, clash}
  var form = null;

  function reset() { form = null; }
  function has() { return !!form; }
  function dayHash(date) { return date === Dates.isoDay(new Date()) ? '#/bugun' : '#/bugun/' + date; }

  function openNew(ctx, date, customer) {
    var today = Dates.isoDay(new Date());
    form = { id: ctx.repo.newAppointmentId(), isNew: true, mode: 'full', origName: '', keptItems: [], customerText: customer ? customer.name : '', customerId: customer ? customer.id : null,
      serviceIds: [], date: date, start: date === today ? Dates.nextQuarter(new Date()) : '09:00', note: '', error: '', field: null, clash: null };
    if (!form.start) form.focus = 'time'; // after 23:45 no valid time is left today: empty, the field gets the focus
    ctx.navigate('#/randevu');
  }
  function openEdit(ctx, a) {
    form = { id: a.id, isNew: false, mode: 'full', origName: a.customerName, keptItems: a.items.map(function (it) { return Object.assign({}, it); }),
      customerText: a.customerName, customerId: a.customerId, serviceIds: a.items.map(function (it) { return it.serviceId; }),
      date: a.date, start: a.start, note: a.note || '', error: '', field: null, clash: null, status: a.status };
    ctx.navigate('#/randevu');
  }

  function input() {
    return { id: form.id, isNew: form.isNew, customerText: form.customerText, customerId: form.customerId, serviceIds: form.serviceIds.slice(),
      date: form.date, start: form.start, note: form.note };
  }

  // Sends the draft. opts: {allowClash, markDone}. The first tap locks every button of the form until the answer is in.
  function send(ctx, opts, buttons, okText) {
    if (buttons.some(function (b) { return b.disabled; })) return;
    buttons.forEach(function (b) { b.disabled = true; });
    var snap = form, wasMove = form.mode === 'move';
    ctx.run(async function () {
      var r = await ctx.repo.saveAppointment(input(), opts);
      if (r.ok) {
        var a = r.appointment, label = a.start + ' ' + r.customer.name;
        form = null;
        ctx.notify(opts.markDone ? 'Kazanca eklendi: ' + r.customer.name + ', ' + Money.formatTL(a.totalKurus) + '.'
          : (snap.isNew ? 'Randevu kaydedildi: ' : wasMove ? 'Randevu taşındı: ' : 'Randevu güncellendi: ') + label + '.', 'ok', 'bugun');
        ctx.navigate(dayHash(a.date));
        ctx.requestPersist();
      } else if (r.clash) { snap.clash = r.error; snap.error = ''; snap.field = null; }
      else if (r.field) { snap.error = r.error; snap.field = r.field; snap.clash = null; }
      else { form = null; ctx.notify(r.error, 'error', 'bugun'); ctx.navigate('#/bugun'); }
    }, function () { buttons.forEach(function (b) { b.disabled = false; }); });
  }

  function askCancel(ctx) {
    var snap = form;
    Dom.dialog({
      title: snap.origName + ' randevusu iptal edilsin mi?', lines: [],
      confirmLabel: 'Evet, iptal et', cancelLabel: 'Vazgeç', danger: true,
      onConfirm: function () {
        return ctx.run(async function () {
          var r = await ctx.repo.cancelAppointment(snap.id);
          if (form === snap) form = null;
          ctx.notify(r.ok ? 'Randevu iptal edildi: ' + r.customerName + '.' : r.error, r.ok ? 'ok' : 'error', 'bugun');
          ctx.navigate(r.ok ? dayHash(snap.date) : '#/bugun');
        });
      }
    });
  }

  function render(ctx, view) {
    var move = form.mode === 'move';
    var customers = view.customers || [];
    var err = function (field) { return form.field === field && form.error ? 'f-err' : null; };
    var bad = function (field) { return form.field === field ? 'true' : null; };

    var nameIn = h('input', { id: 'f-cust', type: 'text', maxlength: '80', autocomplete: 'off', 'aria-invalid': bad('customer'), 'aria-describedby': err('customer') });
    nameIn.value = form.customerText;
    var sugg = h('ul', { class: 'suggest' });
    function paintSuggestions() {
      sugg.replaceChildren();
      var q = Text.fold(form.customerText);
      if (!q) return;
      customers.filter(function (c) { return c.nameNorm.indexOf(q) >= 0 && !(form.customerId === c.id && c.nameNorm === q); }).slice(0, 5).forEach(function (c) {
        sugg.appendChild(h('li', null, h('button', { type: 'button', class: 'btn btn-quiet btn-small suggest-item', onclick: function () {
          form.customerText = c.name; form.customerId = c.id; nameIn.value = c.name; paintSuggestions();
        } }, c.name + (c.phone ? ' · ' + c.phone : ''))));
      });
    }
    nameIn.addEventListener('input', function () { form.customerText = nameIn.value; form.customerId = null; paintSuggestions(); });
    paintSuggestions();

    var defs = view.services.map(function (s) { return { id: s.id, name: s.name, price: s.priceKurus }; });
    form.keptItems.forEach(function (it) {
      if (!defs.some(function (d) { return d.id === it.serviceId; })) defs.push({ id: it.serviceId, name: it.name, price: it.priceKurus });
    });
    var chips = defs.map(function (d) {
      var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' });
      function paint() {
        var on = form.serviceIds.indexOf(d.id) >= 0;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.className = 'chip' + (on ? ' chip-on' : '');
        b.textContent = (on ? '✓ ' : '') + d.name + ' · ' + Money.formatTL(d.price);
      }
      b.addEventListener('click', function () {
        var i = form.serviceIds.indexOf(d.id);
        if (i >= 0) form.serviceIds.splice(i, 1); else form.serviceIds.push(d.id);
        paint();
      });
      paint();
      return b;
    });

    var dateIn = h('input', { id: 'f-date', type: 'date', 'aria-invalid': bad('date'), 'aria-describedby': err('date') });
    var timeIn = h('input', { id: 'f-time', type: 'time', step: '900', 'aria-invalid': bad('time'), 'aria-describedby': err('time') });
    var noteIn = h('input', { id: 'f-note', type: 'text', maxlength: '600', autocomplete: 'off', 'aria-invalid': bad('note'), 'aria-describedby': err('note') });
    dateIn.value = form.date; timeIn.value = form.start; noteIn.value = form.note;
    var clashBox = form.clash ? h('div', { class: 'clash', role: 'alert', tabindex: '-1', id: 'f-clash' }, h('p', null, form.clash)) : null;
    function timeChanged() { form.date = dateIn.value; form.start = timeIn.value; if (form.clash) { form.clash = null; if (clashBox && clashBox.parentNode) clashBox.parentNode.removeChild(clashBox); extra.forEach(function (b) { b.hidden = true; }); } }
    dateIn.addEventListener('input', timeChanged); timeIn.addEventListener('input', timeChanged);
    noteIn.addEventListener('input', function () { form.note = noteIn.value; });

    var existingOpen = !form.isNew && form.status === 'booked' && !move; // the usual next step is "done"
    var save = h('button', { type: 'submit', class: 'btn ' + (existingOpen ? 'btn-quiet' : 'btn-main') }, 'Randevuyu kaydet');
    var anyway = h('button', { type: 'button', class: 'btn btn-banner' }, 'Yine de kaydet');
    var other = h('button', { type: 'button', class: 'btn btn-quiet' }, 'Başka saat seç');
    var extra = [anyway, other];
    extra.forEach(function (b) { b.hidden = !form.clash; });
    var done = !form.isNew && form.status === 'booked' && !move ? h('button', { type: 'button', class: 'btn btn-main' }, 'Yapıldı, ödeme alındı') : null;
    var moveBtn = !form.isNew && !move ? h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () { form.mode = 'move'; form.error = ''; form.field = null; ctx.rerender(); } }, 'Başka saate taşı') : null;
    var cancel = !form.isNew ? h('button', { type: 'button', class: 'btn btn-danger-quiet', onclick: function () { askCancel(ctx); } }, 'Randevuyu iptal et') : null;
    var back = h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () { var d = form.date; form = null; ctx.navigate(dayHash(d)); ctx.rerender(); } }, 'Listeye dön');
    var buttons = [done, save, anyway, other, moveBtn, cancel, back].filter(Boolean);
    anyway.addEventListener('click', function () { form.date = dateIn.value; form.start = timeIn.value; send(ctx, { allowClash: true }, buttons); });
    other.addEventListener('click', function () { form.clash = null; form.focus = 'time'; ctx.rerender(); });
    if (done) done.addEventListener('click', function () { send(ctx, { markDone: true, allowClash: true }, buttons); });

    var el = h('form', { class: 'card form', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      form.date = dateIn.value; form.start = timeIn.value; form.note = noteIn.value; form.customerText = nameIn.value;
      send(ctx, {}, buttons);
    } },
      move ? null : h('div', { class: 'field' }, h('label', { for: 'f-cust' }, 'Müşteri'), nameIn, sugg),
      move ? null : h('fieldset', { class: 'field chips' }, h('legend', null, 'Hizmet'),
        defs.length ? h('div', { class: 'chip-row' }, chips)
          : h('div', null, h('p', null, NO_SERVICES), h('a', { class: 'btn btn-quiet', href: '#/hizmetler' }, 'İlk hizmeti ekle')),
        form.field === 'service' ? h('p', { class: 'error', id: 'f-err', role: 'alert' }, form.error) : null),
      h('div', { class: 'field' }, h('label', { for: 'f-time' }, 'Saat'), timeIn),
      h('div', { class: 'field' }, h('label', { for: 'f-date' }, 'Gün'), dateIn),
      move ? null : h('div', { class: 'field' }, h('label', { for: 'f-note' }, 'Not'), noteIn),
      form.error && form.field !== 'service' ? h('p', { class: 'error', id: 'f-err', role: 'alert' }, form.error) : null,
      clashBox,
      h('div', { class: 'actions' }, done, save, anyway, other, moveBtn, cancel, back));

    ctx.afterRender(function () {
      var target = form && form.clash ? document.getElementById('f-clash') : form && form.field === 'customer' ? nameIn
        : form && form.field === 'date' ? dateIn : form && (form.field === 'time' || form.focus === 'time' || move) ? timeIn : form && form.field === 'note' ? noteIn
        : form && form.field === 'service' ? el.querySelector('.chip') : null;
      if (form) form.focus = null;
      if (target && target.focus) target.focus();
    });
    return [h('h1', null, move ? 'Başka saate taşı' : 'Randevu'),
      move ? h('p', { class: 'lead' }, form.origName) : null, el];
  }
  return { render: render, openNew: openNew, openEdit: openEdit, reset: reset, has: has, dayHash: dayHash };
});
