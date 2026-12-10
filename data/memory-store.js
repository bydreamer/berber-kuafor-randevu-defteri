/* In-memory store with the same interface as idb-store.js. Used by tests and as a fallback when IndexedDB is blocked. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RDMemoryStore = f(); })(this, function () {
  'use strict';
  var NAMES = ['settings', 'services', 'customers', 'appointments'];
  function clone(x) { return x === undefined ? x : JSON.parse(JSON.stringify(x)); }
  function createMemoryStore() {
    var data = {};
    NAMES.forEach(function (n) { data[n] = new Map(); });
    function table(n) { if (!data[n]) throw new Error('unknown store ' + n); return data[n]; }
    return {
      kind: 'memory',
      get: async function (n, id) { var v = table(n).get(id); return v === undefined ? undefined : clone(v); },
      getAll: async function (n) { return Array.from(table(n).values()).map(clone); },
      put: async function (n, obj) { table(n).set(obj.id, clone(obj)); },
      remove: async function (n, id) { table(n).delete(id); },
      // All or nothing: build the new tables first, swap only when every record was accepted.
      replaceAll: async function (snap) {
        var next = {};
        NAMES.forEach(function (n) {
          next[n] = new Map();
          (snap[n] || []).forEach(function (o) {
            if (!o || typeof o.id !== 'string') throw new Error('record without id in ' + n);
            next[n].set(o.id, clone(o));
          });
        });
        data = next;
      }
    };
  }
  return { createMemoryStore: createMemoryStore, NAMES: NAMES };
});
