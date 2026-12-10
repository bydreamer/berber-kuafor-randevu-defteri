/* Use cases over an injected store (see data/idb-store.js for the interface). Pure: no browser objects. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(function (n, p) { return require(p); }); else root.RDRepo = f(function (n) { return root[n]; }); })(this, function (dep) {
  'use strict';
  var Services = dep('RDServices', './services.js');
  var Backup = dep('RDBackup', './backup.js');
  var Nudge = dep('RDNudge', './nudge.js');
  var Id = dep('RDId', './id.js');
  var Text = dep('RDText', './text.js');
  var Book = dep('RDBook', './book.js');
  var Customers = dep('RDCustomers', './customers.js');
  var Dates = dep('RDDates', './dates.js');
  var MSG_GONE = Services.MSG.gone;

  // store: async get(name,id), getAll(name), put(name,obj), remove(name,id), replaceAll(snapshot)
  // Stores: settings (one record, id 'main'), services, customers, appointments.
  function createRepo(opts) {
    var store = opts.store;
    var now = opts.now || function () { return new Date(); };
    var newId = opts.newId || Id.newId;

    async function getSettings() {
      var s = await store.get('settings', 'main');
      if (s) return s;
      s = { id: 'main', schemaVersion: Backup.SCHEMA, createdAt: now().toISOString(), firstRunDone: false,
            lastBackupAt: null, changes: 0, persist: 'unknown', nudgeDismissedAt: null };
      await store.put('settings', s);
      return s;
    }
    async function patchSettings(patch) {
      var s = await getSettings();
      var next = Object.assign({}, s, patch);
      await store.put('settings', next);
      return next;
    }
    async function bump() {
      var s = await getSettings();
      await store.put('settings', Object.assign({}, s, { changes: (s.changes || 0) + 1, lastChangeAt: now().toISOString() }));
    }

    async function listServices() {
      var all = await store.getAll('services');
      return all.filter(function (s) { return s.active !== false; }).sort(function (a, b) {
        return (a.order - b.order) || String(a.name).localeCompare(String(b.name), 'tr');
      });
    }
    async function addService(input) {
      var list = await listServices();
      var v = Services.validate(input, list, null);
      if (!v.ok) return v;
      var order = list.reduce(function (m, s) { return Math.max(m, s.order); }, -1) + 1;
      var svc = { id: newId(), name: v.name, priceKurus: v.priceKurus, durationMin: null, active: true, order: order };
      await store.put('services', svc);
      await bump();
      return { ok: true, service: svc };
    }
    async function updateService(id, input) {
      var cur = await store.get('services', id);
      if (!cur || cur.active === false) return { ok: false, field: null, error: MSG_GONE };
      var v = Services.validate(input, await listServices(), id);
      if (!v.ok) return v;
      var svc = Object.assign({}, cur, { name: v.name, priceKurus: v.priceKurus });
      await store.put('services', svc);
      await bump();
      return { ok: true, service: svc };
    }
    // Deletes exactly the item with this id; a second call (double tap, stale button) finds nothing and changes nothing.
    async function deleteService(id) {
      var cur = await store.get('services', id);
      if (!cur) return { ok: false, error: MSG_GONE };
      await store.remove('services', id);
      await bump();
      return { ok: true, service: cur };
    }

    async function recordCount() {
      var parts = await Promise.all([store.getAll('services'), store.getAll('customers'), store.getAll('appointments')]);
      return parts[0].length + parts[1].length + parts[2].length;
    }
    // opts.date: also return that day's appointments and figures (`day`); opts.customers: also the customer list.
    async function view(opts) {
      var o = opts || {};
      var settings = await getSettings();
      var services = await listServices();
      var records = await recordCount();
      var apptCount = (await store.getAll('appointments')).length;
      var out = { settings: settings, services: services, records: records, apptCount: apptCount, nudge: Nudge.compute(settings, records, now()) };
      if (o.date) out.day = await dayView(o.date);
      if (o.week) out.week = await weekView(o.week);
      if (o.customers) out.customers = (await store.getAll('customers')).sort(byName);
      return out;
    }
    function byName(a, b) { return String(a.name).localeCompare(String(b.name), 'tr'); }

    // ---- appointments ----
    async function dayView(date) {
      var all = await store.getAll('appointments');
      var customers = await store.getAll('customers');
      var names = Object.create(null);
      customers.forEach(function (c) { names[c.id] = c.name; });
      var list = Book.dayList(all, date).map(function (a) { return Object.assign({}, a, { customerName: names[a.customerId] || '?' }); });
      var sum = Book.daySummary(all, date);
      return { date: date, appointments: list, count: sum.count, doneCount: sum.doneCount, totalKurus: sum.totalKurus };
    }
    // The Monday..Sunday week that holds `date`: {start, days:[{date, count}]}; cancelled appointments are not counted.
    async function weekView(date) {
      var all = await store.getAll('appointments');
      var days = Dates.weekDays(date).map(function (d) { return { date: d, count: Book.dayList(all, d).length }; });
      return { start: days.length ? days[0].date : null, days: days, total: days.reduce(function (s, d) { return s + d.count; }, 0) };
    }
    async function getAppointment(id) {
      var a = await store.get('appointments', id);
      if (!a || a.status === 'cancelled') return null;
      var c = await store.get('customers', a.customerId);
      return Object.assign({}, a, { customerName: c ? c.name : '?' });
    }
    function newAppointmentId() { return newId(); }

    // The customer card for a typed name: the picked one when the name still matches, else any card with the same
    // folded name, else a new card (not written here).
    function resolveCustomer(all, name, pickedId, stamp) {
      var norm = Text.fold(name);
      if (pickedId) {
        for (var i = 0; i < all.length; i++) if (all[i].id === pickedId && all[i].nameNorm === norm) return { customer: all[i], created: false };
      }
      var same = all.filter(function (c) { return c.nameNorm === norm; }).sort(function (a, b) {
        return String(a.createdAt) < String(b.createdAt) ? -1 : String(a.createdAt) > String(b.createdAt) ? 1 : 0;
      });
      if (same.length) return { customer: same[0], created: false };
      return { customer: { id: newId(), name: name, nameNorm: norm, phone: null, note: '', createdAt: stamp, updatedAt: stamp }, created: true };
    }

    // input: {id, isNew, customerText, customerId, serviceIds[], date, start, note} as typed.
    // opts: {allowClash, markDone}. Nothing is written unless everything checks out. Returns
    // {ok:true, appointment, customer, createdCustomer} | {ok:false, field, error} | {ok:false, clash:{...}, error}.
    // A new appointment keeps the id the form was opened with, so a repeated send updates instead of duplicating.
    async function saveAppointment(input, opts) {
      var o = opts || {};
      var v = Book.validate(input);
      if (!v.ok) return v;
      var cur = null;
      if (input.id) {
        cur = (await store.get('appointments', input.id)) || null;
        if (!input.isNew && (!cur || cur.status === 'cancelled')) return { ok: false, field: null, error: Book.MSG.gone };
        if (cur && cur.status === 'cancelled') return { ok: false, field: null, error: Book.MSG.gone };
      }
      if (o.markDone && cur && cur.status === 'done') return { ok: false, field: null, error: Book.MSG.already };
      var all = await store.getAll('appointments');
      var moved = !cur || cur.date !== v.date || cur.start !== v.start;
      if (moved && !o.allowClash && !o.markDone) {
        var other = Book.findClash(all, { date: v.date, start: v.start, excludeId: cur ? cur.id : null });
        if (other) {
          var oc = await store.get('customers', other.customerId);
          var oname = oc ? oc.name : '?';
          return { ok: false, field: null, clash: { appointmentId: other.id, name: oname }, error: Book.clashMessage(oname) };
        }
      }
      // Prices are copied: a service that was already on this appointment keeps its stored name and price.
      var services = await store.getAll('services');
      var items = [];
      for (var i = 0; i < v.serviceIds.length; i++) {
        var sid = v.serviceIds[i];
        var kept = cur && cur.items.filter(function (it) { return it.serviceId === sid; })[0];
        if (kept) { items.push({ serviceId: kept.serviceId, name: kept.name, priceKurus: kept.priceKurus }); continue; }
        var svc = services.filter(function (s) { return s.id === sid && s.active !== false; })[0];
        if (!svc) return { ok: false, field: 'service', error: MSG_GONE };
        items.push({ serviceId: svc.id, name: svc.name, priceKurus: svc.priceKurus });
      }
      var stamp = now().toISOString();
      var customers = await store.getAll('customers');
      var rc = resolveCustomer(customers, v.name, input.customerId, stamp);
      var appt = {
        id: cur ? cur.id : (input.id || newId()), customerId: rc.customer.id, date: v.date, start: v.start,
        items: items, totalKurus: Book.total(items), status: cur ? cur.status : 'booked', note: v.note,
        createdAt: cur ? cur.createdAt : stamp, updatedAt: stamp, doneAt: cur ? (cur.doneAt || null) : null
      };
      if (o.markDone) { appt.status = 'done'; appt.doneAt = stamp; }
      if (rc.created) await store.put('customers', rc.customer);
      await store.put('appointments', appt);
      await bump();
      return { ok: true, appointment: appt, customer: rc.customer, createdCustomer: rc.created };
    }
    // Cancels exactly this appointment; a second call (double tap, stale button) finds it gone and changes nothing.
    async function cancelAppointment(id) {
      var cur = await store.get('appointments', id);
      if (!cur || cur.status === 'cancelled') return { ok: false, error: Book.MSG.gone };
      var next = Object.assign({}, cur, { status: 'cancelled', updatedAt: now().toISOString() });
      await store.put('appointments', next);
      await bump();
      var c = await store.get('customers', cur.customerId);
      return { ok: true, appointment: next, customerName: c ? c.name : '?' };
    }

    // ---- customers ----
    // The card: the customer plus last visit, done history (newest first) and upcoming appointments. null when the card is gone.
    async function customerCard(id, today) {
      var c = await store.get('customers', id);
      if (!c) return null;
      var mine = (await store.getAll('appointments')).filter(function (a) { return a.customerId === id; });
      return Object.assign({ customer: c }, Customers.cardData(mine, today));
    }
    // input: {id?, name, phone, note}; opts.allowDuplicate. A name that already has a card asks first. The id the form was
    // opened with makes a repeated send harmless: the card that exists is returned, nothing is written twice.
    async function addCustomer(input, opts) {
      var o = opts || {}, i = input || {};
      if (i.id) { var again = await store.get('customers', i.id); if (again) return { ok: true, customer: again, repeated: true }; }
      var v = Customers.validate({ name: i.name === undefined ? '' : i.name, phone: i.phone, note: i.note });
      if (!v.ok) return v;
      var all = await store.getAll('customers');
      var same = o.allowDuplicate ? null : Customers.findSameName(all, v.values.name, null);
      if (same) return { ok: false, field: null, duplicate: { id: same.id, name: same.name, phone: same.phone }, error: Customers.duplicateMessage(same) };
      var stamp = now().toISOString();
      var c = { id: i.id || newId(), name: v.values.name, nameNorm: Text.fold(v.values.name), phone: v.values.phone || null, note: v.values.note || '', createdAt: stamp, updatedAt: stamp };
      await store.put('customers', c);
      await bump();
      return { ok: true, customer: c };
    }
    // patch: only the keys to change (name, phone, note); the rest is read fresh, so a stale screen cannot overwrite other fields.
    async function updateCustomer(id, patch, opts) {
      var o = opts || {};
      var cur = await store.get('customers', id);
      if (!cur) return { ok: false, field: null, error: Customers.MSG.gone };
      var p = patch || {};
      var v = Customers.validate({ name: p.name, phone: p.phone, note: p.note });
      if (!v.ok) return v;
      var next = Object.assign({}, cur, v.values);
      if (v.values.name !== undefined) {
        next.nameNorm = Text.fold(next.name);
        if (!o.allowDuplicate && next.nameNorm !== cur.nameNorm) {
          var same = Customers.findSameName(await store.getAll('customers'), next.name, id);
          if (same) return { ok: false, field: null, duplicate: { id: same.id, name: same.name, phone: same.phone }, error: Customers.duplicateMessage(same) };
        }
      }
      next.updatedAt = now().toISOString();
      await store.put('customers', next);
      await bump();
      return { ok: true, customer: next };
    }

    async function exportBackup() {
      var settings = await getSettings();
      var snap = {
        settings: { createdAt: settings.createdAt },
        services: await store.getAll('services'), customers: await store.getAll('customers'),
        appointments: await store.getAll('appointments')
      };
      var t = now();
      var obj = Backup.build(snap, t);
      return { name: Backup.fileName(t), json: JSON.stringify(obj, null, 1), at: t.toISOString() };
    }
    async function markBackedUp(at) { return patchSettings({ lastBackupAt: at || now().toISOString(), changes: 0, nudgeDismissedAt: null }); }

    // data comes from Backup.validate. One all-or-nothing replace; device settings (persist) are kept.
    async function restore(data) {
      var old = await getSettings();
      var settings = Object.assign({}, old, {
        createdAt: data.settings.createdAt || old.createdAt, firstRunDone: true,
        lastBackupAt: data.exportedAt, changes: 0, nudgeDismissedAt: null
      });
      await store.replaceAll({ settings: [settings], services: data.services, customers: data.customers, appointments: data.appointments });
      return { ok: true };
    }
    function dismissNudge() { return patchSettings({ nudgeDismissedAt: now().toISOString() }); }
    function setPersist(v) { return patchSettings({ persist: v }); }
    function completeFirstRun() { return patchSettings({ firstRunDone: true }); }

    return { customerCard: customerCard, addCustomer: addCustomer, updateCustomer: updateCustomer, getSettings: getSettings, view: view, dayView: dayView, weekView: weekView, getAppointment: getAppointment, saveAppointment: saveAppointment,
      cancelAppointment: cancelAppointment, newAppointmentId: newAppointmentId, listServices: listServices, addService: addService, updateService: updateService,
      deleteService: deleteService, exportBackup: exportBackup, markBackedUp: markBackedUp, restore: restore,
      dismissNudge: dismissNudge, setPersist: setPersist, completeFirstRun: completeFirstRun };
  }
  return { createRepo: createRepo };
});
