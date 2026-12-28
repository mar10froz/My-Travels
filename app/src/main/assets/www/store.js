/* Storage: IndexedDB on the device. Falls back to memory when it is unavailable. */
const Store = (() => {
  const NAMES = ['trips', 'media', 'expenses', 'meta'];
  const mem = Object.fromEntries(NAMES.map(n => [n, new Map()]));
  let db = null;

  const open = () => new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    try {
      const r = indexedDB.open('my-travels', 1);
      r.onupgradeneeded = () => {
        for (const n of NAMES) {
          const s = r.result.createObjectStore(n, { keyPath: 'id' });
          if (n === 'media' || n === 'expenses') s.createIndex('tripId', 'tripId');
        }
      };
      r.onsuccess = () => finish(r.result);
      r.onerror = () => finish(null);
      setTimeout(() => finish(null), 4000);
    } catch { finish(null); }
  });

  /* A trip in progress has no last day yet, so it always reads as ending today. */
  const live = t => t && t.ongoing ? { ...t, end: today() > t.start ? today() : t.start } : t;
  const read = (n, p) => n === 'trips' ? p.then(r => Array.isArray(r) ? r.map(live) : live(r)) : p;

  const run = (names, mode, fn) => new Promise((resolve, reject) => {
    const t = db.transaction(names, mode);
    const req = fn(t);
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = t.onabort = () => reject(t.error || new Error('Storage failed'));
  });

  return {
    async init() { db = await open(); return !!db; },
    get persistent() { return !!db; },
    all(n) { return read(n, db ? run([n], 'readonly', t => t.objectStore(n).getAll()) : Promise.resolve([...mem[n].values()])); },
    get(n, id) { return read(n, db ? run([n], 'readonly', t => t.objectStore(n).get(id)) : Promise.resolve(mem[n].get(id))); },
    forTrip(n, id) {
      return db ? run([n], 'readonly', t => t.objectStore(n).index('tripId').getAll(id))
        : Promise.resolve([...mem[n].values()].filter(x => x.tripId === id));
    },
    put(n, v) { if (db) return run([n], 'readwrite', t => { t.objectStore(n).put(v); }); mem[n].set(v.id, v); return Promise.resolve(); },
    del(n, id) { if (db) return run([n], 'readwrite', t => { t.objectStore(n).delete(id); }); mem[n].delete(id); return Promise.resolve(); },
    /* Deletes a trip with its media and expenses in one transaction. */
    delTrip(id) {
      if (!db) {
        mem.trips.delete(id);
        for (const n of ['media', 'expenses']) for (const [k, v] of mem[n]) if (v.tripId === id) mem[n].delete(k);
        return Promise.resolve();
      }
      return run(['trips', 'media', 'expenses'], 'readwrite', t => {
        t.objectStore('trips').delete(id);
        for (const n of ['media', 'expenses']) {
          const s = t.objectStore(n);
          s.index('tripId').getAllKeys(id).onsuccess = e => e.target.result.forEach(k => s.delete(k));
        }
      });
    },
  };
})();
