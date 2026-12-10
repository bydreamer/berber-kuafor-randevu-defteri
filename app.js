/* Boot, hash router, shell (status line, bottom tabs), persistent-storage request, service worker. Browser only. */
(function () {
  'use strict';
  var Dom = window.RDDom, h = Dom.h;
  var Screens = window.RDScreens, UiServices = window.RDUiServices, UiAppt = window.RDUiAppointment, UiCust = window.RDUiCustomers, Dates = window.RDDates;
  var MSG_STORAGE = 'Kayıt yapılamadı, telefonda yer dolmuş olabilir. Yer aç ve tekrar dene. Gizli sekmede kayıt tutulmaz.';
  var MSG_NOSTORE = 'Bu tarayıcıda kayıt tutulamıyor; sayfayı kapatırsan girdiklerin silinir. Gizli sekmede kayıt tutulmaz.';
  var TABS = [['bugun', 'Bugün'], ['hafta', 'Hafta'], ['musteriler', 'Müşteriler'], ['daha-fazla', 'Daha fazla']];
  var TAB_OF = { hizmetler: 'daha-fazla', yedek: 'daha-fazla', 'gun-sonu': 'daha-fazla', randevu: 'bugun', musteri: 'musteriler' };
  var ROUTES = ['bugun', 'hafta', 'musteriler', 'daha-fazla', 'hizmetler', 'yedek', 'ilk', 'gun-sonu', 'randevu', 'musteri'];

  var state = { busy: false, status: null, seq: 0, after: [], lastRoute: null, fallback: false };
  var repo, root;

  function parts() { return (location.hash || '').replace(/^#\//, '').split('/'); }
  function route() { var r = parts()[0]; return ROUTES.indexOf(r) >= 0 ? r : ''; }
  // The day shown on Bugün: '#/bugun/2026-12-11' or today; an unreadable date falls back to today.
  function routeDay(now) { var d = parts()[1]; return route() === 'bugun' && d && Dates.parseISO(d) !== null ? d : Dates.isoDay(now); }
  // The week shown on Hafta: '#/hafta/YYYY-MM-DD' (any day inside it) or this week.
  function routeWeekDay(now) { var d = parts()[1]; return route() === 'hafta' && d && Dates.parseISO(d) !== null ? d : Dates.isoDay(now); }
  function navigate(hash) { if (location.hash === hash) return; location.hash = hash; }

  function notify(text, kind, forRoute) { state.status = { text: text, kind: kind || 'ok', route: forRoute || route() }; }

  // Serialises actions: a second tap while one runs is ignored (lock first). `after` always runs.
  async function run(fn, after) {
    if (state.busy) { if (after) after(); return; }
    state.busy = true;
    try { await fn(); }
    catch (e) { notify(MSG_STORAGE, 'error'); }
    finally { state.busy = false; if (after) after(); }
    await render();
  }

  async function requestPersist(force) {
    try {
      var s = await repo.getSettings();
      if (s.persist === 'granted' || (!force && s.persist === 'denied')) return;
      if (!navigator.storage || !navigator.storage.persist) return;
      var ok = (navigator.storage.persisted && await navigator.storage.persisted()) || await navigator.storage.persist();
      await repo.setPersist(ok ? 'granted' : 'denied');
    } catch (e) { /* the request is a bonus; never block the user */ }
  }

  var ctx = { repo: null, run: run, notify: notify, navigate: navigate, rerender: function () { return render(); },
    afterRender: function (fn) { state.after.push(fn); }, requestPersist: requestPersist };

  function nav(active, overdue) {
    return h('nav', { class: 'tabs', 'aria-label': 'Ana menü' }, TABS.map(function (t) {
      var link = h('a', { href: '#/' + t[0], class: 'tab', 'aria-current': t[0] === active ? 'page' : null }, t[1],
        t[0] === 'daha-fazla' && overdue ? h('span', { class: 'dot', role: 'img', 'aria-label': 'Yedek gerekli' }) : null);
      return link;
    }));
  }

  async function render() {
    var seq = ++state.seq;
    var view, now = new Date(), r0 = route();
    state.day = Dates.isoDay(now);
    try { view = await repo.view({ date: r0 === 'bugun' ? routeDay(now) : r0 === 'gun-sonu' ? state.day : null, customers: r0 === 'randevu' || r0 === 'musteriler', week: r0 === 'hafta' ? routeWeekDay(now) : null });
      if (view && r0 === 'musteri') view.card = await repo.customerCard(parts()[1] || '', state.day); }
    catch (e) { view = null; }
    if (seq !== state.seq) return; // a newer render took over
    var app = document.getElementById('app');
    var r = route();
    var main;
    if (!view) {
      main = [h('div', { class: 'status status-error', role: 'alert' }, MSG_STORAGE)];
      r = 'err';
    } else {
      var first = !view.settings.firstRunDone;
      var want = r;
      if (first && r !== 'yedek') want = 'ilk';
      else if (!first && (r === '' || r === 'ilk')) want = 'bugun';
      else if (r === '') want = first ? 'ilk' : 'bugun';
      else if (r === 'randevu' && !Screens.hasForm()) want = 'bugun';
      else if (r === 'musteri' && !view.card) { notify('Bu müşteri kartı artık yok. Listeye dönüp tekrar bak.', 'error', 'musteriler'); want = 'musteriler'; }
      if (want !== r) { location.replace('#/' + want); return; } // hashchange renders again
      if (state.status && state.status.route !== r) state.status = null;
      var body;
      if (r === 'ilk') body = Screens.ilk(ctx);
      else if (r === 'bugun') body = Screens.bugun(ctx, view, now, routeDay(now));
      else if (r === 'gun-sonu') body = Screens.gunSonu(ctx, view, now);
      else if (r === 'randevu') body = Screens.randevu(ctx, view);
      else if (r === 'hafta') body = Screens.hafta(ctx, view, now);
      else if (r === 'musteriler') body = Screens.musteriler(ctx, view);
      else if (r === 'musteri') body = Screens.musteri(ctx, view.card);
      else if (r === 'daha-fazla') body = Screens.dahaFazla(!!view.nudge);
      else if (r === 'hizmetler') body = Screens.hizmetler(ctx, view);
      else body = Screens.yedek(ctx, view);
      main = [
        state.fallback ? h('div', { class: 'status status-error', role: 'alert' }, MSG_NOSTORE) : null,
        state.status ? h('div', { class: 'status status-' + state.status.kind, role: state.status.kind === 'error' ? 'alert' : 'status' }, state.status.text) : null,
        body
      ];
      main.push(r === 'ilk' ? null : nav(TAB_OF[r] || r, !!view.nudge));
    }
    var holder = h('div', { class: 'screen' }, main);
    app.replaceChildren(holder);
    if (r !== state.lastRoute) {
      state.lastRoute = r;
      if (r !== 'hizmetler') UiServices.reset();
      if (r !== 'randevu' && r !== 'hizmetler') UiAppt.reset();
      if (r !== 'musteriler' && r !== 'musteri') UiCust.reset();
      var title = holder.querySelector('h1');
      if (title) { title.setAttribute('tabindex', '-1'); title.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
    }
    var cbs = state.after; state.after = [];
    cbs.forEach(function (fn) { fn(); });
  }

  async function boot() {
    var store;
    try { store = await window.RDIdb.open(); }
    catch (e) { store = window.RDMemoryStore.createMemoryStore(); state.fallback = true; }
    repo = window.RDRepo.createRepo({ store: store });
    ctx.repo = repo;
    window.addEventListener('hashchange', function () { render(); });
    // The app can stay open past midnight (Istanbul): when the day has changed, redraw the day screens.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.day && state.day !== Dates.isoDay(new Date()) && (route() === 'bugun' || route() === 'gun-sonu' || route() === 'hafta')) render();
    });
    await render();
    if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* offline use is a bonus */ });
    }
  }
  boot();
})();
