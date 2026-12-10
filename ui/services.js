/* Hizmetler screen: price list with add / edit / delete. */
(function (root, f) { root.RDUiServices = f(root.RDDom, root.RDMoney, root.RDDates, root.RDUiAppointment); })(this, function (Dom, Money, Dates, UiAppt) {
  'use strict';
  var h = Dom.h;
  var READY = 'Fiyat listen hazır. Şimdi ilk randevunu ekle.';
  var form = null; // null | {mode:'add'|'edit', id, name, price, error, field}

  function reset() { form = null; }

  function renderForm(ctx) {
    var nameIn = h('input', { id: 'f-name', type: 'text', maxlength: '80', autocomplete: 'off', value: form.name,
      'aria-invalid': form.field === 'name' ? 'true' : null, 'aria-describedby': form.error ? 'f-err' : null });
    var priceIn = h('input', { id: 'f-price', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: form.price,
      'aria-invalid': form.field === 'price' ? 'true' : null, 'aria-describedby': form.error ? 'f-err' : null });
    nameIn.value = form.name; priceIn.value = form.price;
    var save = h('button', { type: 'submit', class: 'btn btn-main' }, form.mode === 'edit' ? 'Değişikliği kaydet' : 'Hizmeti kaydet');
    var el = h('form', { class: 'card form', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (save.disabled) return;
      save.disabled = true; // first tap locks; the screen is redrawn when the save is finished
      form.name = nameIn.value; form.price = priceIn.value;
      var snapshot = form;
      ctx.run(async function () {
        var r = snapshot.mode === 'edit' ? await ctx.repo.updateService(snapshot.id, { name: snapshot.name, price: snapshot.price })
                                         : await ctx.repo.addService({ name: snapshot.name, price: snapshot.price });
        if (!r.ok) {
          if (r.field) { snapshot.error = r.error; snapshot.field = r.field; }
          else { form = null; ctx.notify(r.error, 'error'); }
          return;
        }
        form = null;
        var line = r.service.name + ' (' + Money.formatTL(r.service.priceKurus) + ')';
        ctx.notify((snapshot.mode === 'edit' ? 'Hizmet güncellendi: ' : 'Hizmet eklendi: ') + line + '.', 'ok');
        ctx.requestPersist();
      }, function () { save.disabled = false; });
    } },
      h('div', { class: 'field' }, h('label', { for: 'f-name' }, 'Hizmet adı'), nameIn),
      h('div', { class: 'field' }, h('label', { for: 'f-price' }, 'Fiyat (₺)'), priceIn),
      form.error ? h('p', { class: 'error', id: 'f-err', role: 'alert' }, form.error) : null,
      h('div', { class: 'actions' }, save,
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () { form = null; ctx.rerender(); } }, 'Vazgeç')));
    ctx.afterRender(function () { (form && form.field === 'price' ? priceIn : nameIn).focus(); });
    return el;
  }

  function askDelete(ctx, svc) {
    Dom.dialog({
      title: svc.name + ' silinsin mi?', lines: ['Eski randevulardaki fiyatlar değişmez.'],
      confirmLabel: 'Evet, sil', cancelLabel: 'Vazgeç', danger: true,
      onConfirm: function () {
        return ctx.run(async function () {
          var r = await ctx.repo.deleteService(svc.id);
          if (form && form.id === svc.id) form = null;
          ctx.notify(r.ok ? 'Hizmet silindi: ' + svc.name + '.' : r.error, r.ok ? 'ok' : 'error');
        });
      }
    });
  }

  function render(ctx, view) {
    var list = view.services;
    var open = function () { form = { mode: 'add', id: null, name: '', price: '', error: '', field: null }; ctx.rerender(); };
    var out = [h('h1', null, 'Hizmetler')];
    if (!list.length && !form) {
      out.push(h('div', { class: 'empty' }, h('p', null, "Fiyat listen boş. Örnek: 'Saç kesimi - 250 ₺'.")));
    }
    if (list.length) {
      out.push(h('ul', { class: 'rows' }, list.map(function (s) {
        return h('li', { class: 'row' },
          h('span', { class: 'row-name' }, s.name),
          h('span', { class: 'row-price' }, Money.formatTL(s.priceKurus)),
          h('button', { type: 'button', class: 'btn btn-small btn-quiet', 'aria-label': s.name + ' hizmetini düzenle', onclick: function () {
            form = { mode: 'edit', id: s.id, name: s.name, price: Money.toInput(s.priceKurus), error: '', field: null }; ctx.rerender();
          } }, 'Düzenle'),
          h('button', { type: 'button', class: 'btn btn-small btn-danger-quiet', 'aria-label': s.name + ' hizmetini sil', onclick: function () { askDelete(ctx, s); } }, 'Sil'));
      })));
    }
    if (form) out.push(renderForm(ctx));
    else if (list.length === 1 && !view.apptCount) {
      out.push(h('p', { class: 'first-step' }, READY),
        h('div', { class: 'main-action' },
          h('button', { type: 'button', class: 'btn btn-main', onclick: function () { UiAppt.openNew(ctx, Dates.isoDay(new Date())); } }, 'Randevu ekle'),
          h('button', { type: 'button', class: 'btn btn-quiet', onclick: open }, 'Hizmet ekle')));
    }
    else out.push(h('div', { class: 'main-action' }, h('button', { type: 'button', class: 'btn btn-main', onclick: open }, list.length ? 'Hizmet ekle' : 'İlk hizmeti ekle')));
    return out;
  }
  return { render: render, reset: reset };
});
