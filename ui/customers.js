/* Müşteriler (search, list, add) and the customer card (call, WhatsApp link, last visit, history, note, edit). */
(function (root, f) { root.RDUiCustomers = f(root.RDDom, root.RDMoney, root.RDDates, root.RDText, root.RDCustomers, root.RDUiAppointment); })(this, function (Dom, Money, Dates, Text, Customers, UiAppt) {
  'use strict';
  var h = Dom.h;
  var MSG_NONE = 'Henüz müşteri yok. Randevu eklerken isim yazman yeterli; kart kendiliğinden açılır.';
  var MSG_NO_HIT = "Aramayla eşleşen müşteri yok. İsmin ya da telefonun bir kısmını yaz; yeni biriyse 'Yeni müşteri ekle' ile kart aç.";
  var query = '';
  // null | {mode:'add'|'edit'|'note', id, name, phone, note, error, field, dup}
  var form = null;

  function reset() { form = null; query = ''; }
  function services(a) { return a.items.map(function (it) { return it.name; }).join(' + '); }

  // The address base of the free WhatsApp link lives in index.html (a plain outgoing link; the page itself loads nothing).
  function waHref(phone) {
    var n = Customers.waNumber(phone), base = document.getElementById('wa-base');
    return n && base ? base.getAttribute('href') + n : null;
  }

  // Locks every button of the form on the first tap; the screen is redrawn when the answer is in.
  function lockAll(buttons) {
    if (buttons.some(function (b) { return b.disabled; })) return false;
    buttons.forEach(function (b) { b.disabled = true; });
    return true;
  }

  function submit(ctx, allowDuplicate, buttons) {
    if (!lockAll(buttons)) return;
    var snap = form;
    ctx.run(async function () {
      var r;
      if (snap.mode === 'add') r = await ctx.repo.addCustomer({ id: snap.id, name: snap.name, phone: snap.phone, note: snap.note }, { allowDuplicate: allowDuplicate });
      else if (snap.mode === 'note') r = await ctx.repo.updateCustomer(snap.id, { note: snap.note });
      else r = await ctx.repo.updateCustomer(snap.id, { name: snap.name, phone: snap.phone }, { allowDuplicate: allowDuplicate });
      if (r.ok) {
        if (form === snap) form = null;
        ctx.notify((snap.mode === 'add' ? 'Müşteri eklendi: ' : snap.mode === 'note' ? 'Not kaydedildi: ' : 'Müşteri güncellendi: ') + r.customer.name + '.', 'ok', 'musteri');
        ctx.navigate('#/musteri/' + r.customer.id);
        ctx.requestPersist();
      } else if (r.duplicate) { snap.dup = r.duplicate; snap.error = r.error; snap.field = null; }
      else if (r.field) { snap.error = r.error; snap.field = r.field; snap.dup = null; }
      else { if (form === snap) form = null; ctx.notify(r.error, 'error', 'musteriler'); ctx.navigate('#/musteriler'); }
    }, function () { buttons.forEach(function (b) { b.disabled = false; }); });
  }

  function renderForm(ctx) {
    var f = form, isNote = f.mode === 'note';
    var bad = function (k) { return f.field === k ? 'true' : null; };
    var nameIn = h('input', { id: 'c-name', type: 'text', maxlength: '80', autocomplete: 'off', 'aria-invalid': bad('name'), 'aria-describedby': f.error ? 'c-err' : null });
    var phoneIn = h('input', { id: 'c-phone', type: 'tel', maxlength: '30', autocomplete: 'off', placeholder: '0532 123 45 67', 'aria-invalid': bad('phone'), 'aria-describedby': f.error ? 'c-err' : null });
    var noteIn = h(isNote ? 'textarea' : 'input', isNote ? { id: 'c-note', rows: '4', maxlength: '600', 'aria-invalid': bad('note'), 'aria-describedby': f.error ? 'c-err' : null }
      : { id: 'c-note', type: 'text', maxlength: '600', autocomplete: 'off', 'aria-invalid': bad('note'), 'aria-describedby': f.error ? 'c-err' : null });
    nameIn.value = f.name; phoneIn.value = f.phone; noteIn.value = f.note;
    function read() { f.name = nameIn.value; f.phone = phoneIn.value; f.note = noteIn.value; }
    nameIn.addEventListener('input', function () { if (f.dup) { read(); f.dup = null; f.error = ''; ctx.rerender(); } });
    var save = h('button', { type: 'submit', class: 'btn btn-main' }, f.mode === 'add' ? 'Müşteriyi kaydet' : 'Değişikliği kaydet');
    var anyway = h('button', { type: 'button', class: 'btn btn-banner' }, f.mode === 'add' ? 'Yine de ekle' : 'Yine de kaydet');
    anyway.hidden = !f.dup;
    var cancel = h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () { form = null; ctx.rerender(); } }, 'Vazgeç');
    var buttons = [save, anyway, cancel];
    anyway.addEventListener('click', function () { read(); submit(ctx, true, buttons); });
    var open = f.dup ? h('a', { class: 'btn btn-quiet', href: '#/musteri/' + f.dup.id, onclick: function () { form = null; } }, 'Mevcut kartı aç') : null;
    var el = h('form', { class: 'card form', novalidate: true, onsubmit: function (e) { e.preventDefault(); read(); submit(ctx, false, buttons); } },
      isNote ? null : h('div', { class: 'field' }, h('label', { for: 'c-name' }, 'Müşteri adı'), nameIn),
      isNote ? null : h('div', { class: 'field' }, h('label', { for: 'c-phone' }, 'Telefon (isteğe bağlı)'), phoneIn),
      f.mode === 'edit' ? null : h('div', { class: 'field' }, h('label', { for: 'c-note' }, isNote ? 'Özel not' : 'Not (isteğe bağlı)'), noteIn),
      f.dup ? h('div', { class: 'clash', role: 'alert', id: 'c-err' }, h('p', null, f.error)) : f.error ? h('p', { class: 'error', id: 'c-err', role: 'alert' }, f.error) : null,
      h('div', { class: 'actions' }, save, anyway, open, cancel));
    ctx.afterRender(function () {
      if (!form) return;
      var t = f.dup ? document.getElementById('c-err') : f.field === 'phone' ? phoneIn : f.field === 'note' || isNote ? noteIn : nameIn;
      if (t && t.focus) { if (f.dup) t.setAttribute('tabindex', '-1'); t.focus(); }
    });
    return el;
  }

  function openAdd(ctx) { form = { mode: 'add', id: ctx.repo.newAppointmentId(), name: '', phone: '', note: '', error: '', field: null, dup: null }; ctx.rerender(); }

  // ---- list ----
  function list(ctx, view) {
    var customers = view.customers || [];
    var out = [h('h1', null, 'Müşteriler')];
    if (!customers.length && !form) {
      out.push(h('div', { class: 'empty' }, h('p', null, MSG_NONE)));
    } else if (customers.length) {
      var input = h('input', { id: 'c-search', type: 'search', autocomplete: 'off', enterkeyhint: 'search' });
      input.value = query;
      var results = h('ul', { class: 'appts', 'aria-live': 'polite' });
      var paint = function () {
        results.replaceChildren();
        var hits = Customers.search(customers, query);
        if (!hits.length) { results.appendChild(h('li', null, h('div', { class: 'empty' }, h('p', null, MSG_NO_HIT)))); return; }
        hits.forEach(function (c) {
          results.appendChild(h('li', null, h('a', { class: 'appt cust', href: '#/musteri/' + c.id },
            h('span', { class: 'appt-body' }, h('span', { class: 'appt-name' }, c.name), c.phone ? h('span', { class: 'appt-svc' }, c.phone) : null))));
        });
      };
      input.addEventListener('input', function () { query = input.value; paint(); });
      out.push(h('div', { class: 'field' }, h('label', { for: 'c-search' }, 'İsim veya telefon ara'), input), results);
      paint();
    }
    if (form && form.mode === 'add') out.push(renderForm(ctx));
    else out.push(h('div', { class: 'main-action' }, h('button', { type: 'button', class: 'btn btn-main', onclick: function () { openAdd(ctx); } }, 'Yeni müşteri ekle')));
    return out;
  }

  // ---- card ----
  function openAppt(ctx, id) {
    ctx.run(async function () {
      var cur = await ctx.repo.getAppointment(id); // fresh: the row may be stale
      if (!cur) { ctx.notify('Bu randevu artık listede yok. Listeye dönüp tekrar bak.', 'error'); return; }
      UiAppt.openEdit(ctx, cur);
    });
  }

  function card(ctx, data) {
    var c = data.customer;
    if (form && form.id !== c.id) form = null;
    var out = [h('h1', null, c.name)];
    var tel = Customers.telHref(c.phone), wa = waHref(c.phone);
    if (c.phone) {
      out.push(tel ? h('a', { class: 'btn btn-quiet phone', href: tel, 'aria-label': 'Ara: ' + c.phone }, c.phone) : h('p', { class: 'lead' }, c.phone));
      if (wa) out.push(h('a', { class: 'btn btn-quiet', href: wa, target: '_blank', rel: 'noopener noreferrer' }, "WhatsApp'tan yaz"));
    } else out.push(h('p', { class: 'hint' }, "Telefon yok. 'Adı ve telefonu düzenle' ile ekleyebilirsin."));
    if (data.upcoming.length) {
      out.push(h('h2', { class: 'sect' }, 'Yaklaşan randevu'), h('p', { class: 'hint' }, 'Taşımak için randevuya dokun.'), h('ul', { class: 'appts' }, data.upcoming.map(function (a) {
        return h('li', null, h('button', { type: 'button', class: 'appt', onclick: function () { openAppt(ctx, a.id); } },
          h('span', { class: 'appt-time' }, a.start), ' ',
          h('span', { class: 'appt-body' }, h('span', { class: 'appt-name' }, Dates.isoLabel(a.date)), h('span', { class: 'appt-svc' }, services(a))), ' ',
          h('span', { class: 'appt-price' }, Money.formatTL(a.totalKurus))));
      })));
    }

    out.push(h('h2', { class: 'sect' }, 'Son ziyaret'),
      h('p', null, data.lastVisit ? Dates.isoLabel(data.lastVisit) : 'Henüz tamamlanan işlem yok.'));

    out.push(h('h2', { class: 'sect' }, 'Yapılan işlemler'));
    // Done ones plus past appointments never marked done ("Bekliyor"), newest first; a waiting one opens for editing.
    var past = data.history.concat(data.pending || []).sort(function (a, b) { return a.date + a.start < b.date + b.start ? 1 : a.date + a.start > b.date + b.start ? -1 : 0; });
    if (past.length) {
      out.push(h('ul', { class: 'rows' }, past.map(function (a) {
        if (a.status === 'done') return h('li', { class: 'row' }, h('span', { class: 'row-name' }, Dates.isoLabel(a.date) + ' - ' + services(a)), h('span', { class: 'row-price' }, Money.formatTL(a.totalKurus)));
        return h('li', { class: 'row' }, h('span', { class: 'row-name' }, Dates.isoLabel(a.date) + ' - ' + services(a) + ' (Bekliyor)'),
          h('button', { type: 'button', class: 'btn btn-small btn-quiet', 'aria-label': Dates.isoLabel(a.date) + ' randevusunu aç', onclick: function () { openAppt(ctx, a.id); } }, 'Aç'));
      })));
    } else out.push(h('p', { class: 'hint' }, "Yapılan iş yok. Randevuya dokunup 'Yapıldı, ödeme alındı' dediğinde burada görünür."));

    out.push(h('h2', { class: 'sect' }, 'Özel not'));
    if (form && form.mode === 'note') out.push(renderForm(ctx));
    else {
      out.push(c.note ? h('p', { class: 'note' }, c.note) : h('p', { class: 'hint' }, "Not yok. Örnek: 'Kısa kesim, 3 numara'."));
      out.push(h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () {
        form = { mode: 'note', id: c.id, name: '', phone: '', note: c.note || '', error: '', field: null, dup: null }; ctx.rerender();
      } }, 'Notu düzenle'));
    }
    out.push(h('div', { class: 'main-action' }, h('button', { type: 'button', class: 'btn btn-main', onclick: function () {
      UiAppt.openNew(ctx, Dates.isoDay(new Date()), c);
    } }, '+ Randevu ekle')));
    if (form && form.mode === 'edit') out.push(renderForm(ctx));
    else out.push(h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () {
      form = { mode: 'edit', id: c.id, name: c.name, phone: c.phone || '', note: '', error: '', field: null, dup: null }; ctx.rerender();
    } }, 'Adı ve telefonu düzenle'));
    out.push(h('a', { class: 'btn btn-quiet', href: '#/musteriler' }, 'Müşterilere dön'));
    return out;
  }
  return { list: list, card: card, reset: reset };
});
