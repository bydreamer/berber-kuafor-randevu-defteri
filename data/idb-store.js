/* The only IndexedDB code. Same interface as memory-store.js. Verified on real browsers by QA, not in the test box. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RDIdb = f(); })(this, function () {
  'use strict';
  var DB_NAME = 'randevu-defteri', VERSION = 1;
  var NAMES = ['settings', 'services', 'customers', 'appointments'];

  function wrap(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function done(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error || new Error('aborted')); };
    });
  }

  // Resolves to a store, or rejects when IndexedDB is missing or blocked (private tabs, some file:// setups).
  function open() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined' || !indexedDB) { reject(new Error('no indexedDB')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        NAMES.forEach(function (n) { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' }); });
      };
      req.onblocked = function () { reject(new Error('blocked')); };
      req.onerror = function () { reject(req.error || new Error('open failed')); };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); };
        resolve({
          kind: 'indexeddb',
          get: function (n, id) { return wrap(db.transaction(n, 'readonly').objectStore(n).get(id)); },
          getAll: function (n) { return wrap(db.transaction(n, 'readonly').objectStore(n).getAll()); },
          put: function (n, obj) { var tx = db.transaction(n, 'readwrite'); tx.objectStore(n).put(obj); return done(tx); },
          remove: function (n, id) { var tx = db.transaction(n, 'readwrite'); tx.objectStore(n).delete(id); return done(tx); },
          // One transaction over every store: clear + write all, or nothing (an error aborts the whole thing).
          replaceAll: function (snap) {
            var tx = db.transaction(NAMES, 'readwrite');
            var finished = done(tx);
            try {
              NAMES.forEach(function (n) {
                var os = tx.objectStore(n);
                os.clear();
                (snap[n] || []).forEach(function (o) { os.put(o); });
              });
            } catch (e) {
              try { tx.abort(); } catch (e2) { /* already finished */ }
              return finished.then(function () { throw e; }, function () { throw e; }); // nothing was replaced
            }
            return finished;
          }
        });
      };
    });
  }
  return { open: open, NAMES: NAMES };
});
