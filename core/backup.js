/* Backup file: build, validate, migrate, preview. Pure. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(function (n, p) { return require(p); }); else root.RDBackup = f(function (n) { return root[n]; }); })(this, function (dep) {
  'use strict';
  var Dates = dep('RDDates', './dates.js');
  var Text = dep('RDText', './text.js');
  var APP = 'berber-kuafor-randevu-defteri';
  var SCHEMA = 1;
  var MAX_RECORDS = 100000;
  var MAX_CUSTOMER_NAME = 60;
  var MSG = {
    bad: "Bu dosya bir yedek gibi görünmüyor. 'berber-yedek-...json' dosyasını seç.",
    newer: 'Bu yedek uygulamanın daha yeni bir sürümünden. Uygulamayı güncelleyip tekrar dene.',
    big: "Bu dosya bir yedek gibi görünmüyor. 'berber-yedek-...json' dosyasını seç."
  };
  // Upgrade steps, one per version: MIGRATIONS[n] turns schema n into n+1. Empty until a v2 exists.
  var MIGRATIONS = {};

  function fileName(now) { return 'berber-yedek-' + Dates.isoDay(now) + '.json'; }

  // snapshot: {settings:{}, services:[], customers:[], appointments:[]} -> backup object
  function build(snapshot, now) {
    var t = now instanceof Date ? now : new Date(now);
    return {
      app: APP, schemaVersion: SCHEMA, exportedAt: t.toISOString(),
      settings: snapshot.settings || {}, services: snapshot.services || [],
      customers: snapshot.customers || [], appointments: snapshot.appointments || []
    };
  }

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function str(x, max) { return typeof x === 'string' && x.length >= 1 && x.length <= max; }

  function cleanService(s, i) {
    if (!isObj(s) || !str(s.id, 100) || !str(typeof s.name === 'string' ? s.name.trim() : s.name, 60)) return null;
    if (!Number.isInteger(s.priceKurus) || s.priceKurus < 0 || s.priceKurus > 100000000) return null;
    return {
      id: s.id, name: s.name.trim(), priceKurus: s.priceKurus,
      durationMin: Number.isInteger(s.durationMin) && s.durationMin > 0 && s.durationMin <= 1440 ? s.durationMin : null,
      active: s.active !== false, order: Number.isInteger(s.order) ? s.order : i
    };
  }
  function isoOrNull(x) { return typeof x === 'string' && isFinite(Date.parse(x)) ? x : null; }
  function optText(x, max) { return x === undefined || x === null ? '' : (typeof x === 'string' && x.length <= max ? x : null); }
  // The search name is recomputed, never trusted from the file.
  function cleanCustomer(c) {
    if (!isObj(c) || !str(c.id, 100) || typeof c.name !== 'string') return null;
    var name = Text.clean(c.name);
    if (!name || name.length > MAX_CUSTOMER_NAME) return null; // same limit as the app (book.js MAX_NAME): too long is refused, never cut
    var note = optText(c.note, 2000);
    var phone = c.phone === undefined || c.phone === null || c.phone === '' ? null : (typeof c.phone === 'string' && c.phone.length <= 30 ? c.phone : false);
    if (note === null || phone === false) return null;
    return { id: c.id, name: name, nameNorm: Text.fold(name), phone: phone, note: note, createdAt: isoOrNull(c.createdAt), updatedAt: isoOrNull(c.updatedAt) };
  }
  var STATUSES = ['booked', 'done', 'cancelled'];
  function cleanAppointment(a, customerIds) {
    if (!isObj(a) || !str(a.id, 100) || !str(a.customerId, 100) || !customerIds[a.customerId]) return null;
    if (Dates.parseISO(a.date) === null || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.start))) return null;
    if (STATUSES.indexOf(a.status) < 0 || !Array.isArray(a.items) || a.items.length < 1 || a.items.length > 50) return null;
    var items = [], sum = 0;
    for (var i = 0; i < a.items.length; i++) {
      var it = a.items[i];
      if (!isObj(it) || typeof it.name !== 'string' || !str(it.name.trim(), 60)) return null;
      if (!Number.isInteger(it.priceKurus) || it.priceKurus < 0 || it.priceKurus > 100000000) return null;
      if (!str(it.serviceId, 100)) return null;
      items.push({ serviceId: it.serviceId, name: it.name.trim(), priceKurus: it.priceKurus });
      sum += it.priceKurus;
    }
    if (a.totalKurus !== sum) return null;
    var note = optText(a.note, 2000);
    if (note === null) return null;
    return { id: a.id, customerId: a.customerId, date: a.date, start: a.start, items: items, totalKurus: sum, status: a.status, note: note,
      createdAt: isoOrNull(a.createdAt), updatedAt: isoOrNull(a.updatedAt), doneAt: isoOrNull(a.doneAt) };
  }
  function listOf(x, name) {
    if (x === undefined) return [];
    if (!Array.isArray(x) || x.length > MAX_RECORDS) throw new Error(name);
    return x;
  }
  function uniqueIds(list) {
    var seen = Object.create(null);
    for (var i = 0; i < list.length; i++) {
      if (!isObj(list[i]) || !str(list[i].id, 100) || seen[list[i].id]) return false;
      seen[list[i].id] = 1;
    }
    return true;
  }

  // text or already-parsed object -> {ok:true, data} | {ok:false, error}
  function validate(input) {
    var obj = input;
    if (typeof input === 'string') {
      try { obj = JSON.parse(input); } catch (e) { return { ok: false, error: MSG.bad }; }
    }
    if (!isObj(obj) || obj.app !== APP || !Number.isInteger(obj.schemaVersion) || obj.schemaVersion < 1) return { ok: false, error: MSG.bad };
    if (obj.schemaVersion > SCHEMA) return { ok: false, error: MSG.newer };
    var v = obj;
    while (v.schemaVersion < SCHEMA) {
      var step = MIGRATIONS[v.schemaVersion];
      if (!step) return { ok: false, error: MSG.bad };
      v = step(v);
    }
    try {
      var rawServices = listOf(v.services, 'services'), customers = listOf(v.customers, 'customers'), appts = listOf(v.appointments, 'appointments');
      if (!uniqueIds(rawServices) || !uniqueIds(customers) || !uniqueIds(appts)) return { ok: false, error: MSG.bad };
      var services = [];
      for (var i = 0; i < rawServices.length; i++) {
        var c = cleanService(rawServices[i], i);
        if (!c) return { ok: false, error: MSG.bad };
        services.push(c);
      }
      var cleanCustomers = [], customerIds = Object.create(null);
      for (i = 0; i < customers.length; i++) {
        var cc = cleanCustomer(customers[i]);
        if (!cc) return { ok: false, error: MSG.bad };
        cleanCustomers.push(cc); customerIds[cc.id] = 1;
      }
      var cleanAppts = [];
      for (i = 0; i < appts.length; i++) {
        var ca = cleanAppointment(appts[i], customerIds);
        if (!ca) return { ok: false, error: MSG.bad };
        cleanAppts.push(ca);
      }
      var exported = typeof v.exportedAt === 'string' && isFinite(Date.parse(v.exportedAt)) ? v.exportedAt : null;
      if (!exported) return { ok: false, error: MSG.bad };
      var st = isObj(v.settings) ? v.settings : {};
      return { ok: true, data: {
        app: APP, schemaVersion: SCHEMA, exportedAt: exported,
        settings: { createdAt: typeof st.createdAt === 'string' && isFinite(Date.parse(st.createdAt)) ? st.createdAt : null },
        services: services, customers: cleanCustomers, appointments: cleanAppts
      } };
    } catch (e) { return { ok: false, error: MSG.bad }; }
  }

  // What would come in: counts and a plain sentence.
  function preview(data) {
    var s = data.services.length, c = data.customers.length, a = data.appointments.length;
    return { services: s, customers: c, appointments: a,
      text: 'Yedekte ' + s + ' hizmet, ' + c + ' müşteri, ' + a + ' randevu var. Yedek tarihi: ' + Dates.shortLabel(data.exportedAt) + '.' };
  }
  return { build: build, validate: validate, preview: preview, fileName: fileName, APP: APP, SCHEMA: SCHEMA, MSG: MSG };
});
