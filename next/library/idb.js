// Where sealed boxes are kept on the device: IndexedDB behind four small calls. Every write is one commit: all of it, or none.
const STORES = ['meta', 'pages', 'log', 'files'];
export class Full extends Error { constructor() { super('This device is out of room, so the last change is not saved yet.'); this.name = 'Full'; } }
export class Gone extends Error { constructor(m = 'The library was closed by the browser.') { super(m); this.name = 'Gone'; } }
const fix = (e) => (e?.name === 'QuotaExceededError' ? new Full() : e?.name === 'InvalidStateError' ? new Gone() : e ?? new Gone());

export async function openIdb(name) {
  const db = await new Promise((ok, no) => {
    let r; try { r = indexedDB.open(name, 1); } catch (e) { no(fix(e)); return; }
    r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(fix(r.error)); r.onblocked = () => no(new Gone('Another Seymour window is holding the library. Close it and try again.'));
  });
  let shut = false; db.onversionchange = () => { shut = true; db.close(); }; db.onclose = () => { shut = true; };
  const ask = (store, f) => new Promise((ok, no) => { if (shut) { no(new Gone()); return; } try { const t = db.transaction(store, 'readonly'); const r = f(t.objectStore(store)); t.oncomplete = () => ok(r.result); t.onabort = () => no(fix(t.error)); } catch (e) { no(fix(e)); } });
  const span = (from) => (from === undefined ? undefined : IDBKeyRange.lowerBound(from));
  return {
    get: (store, key) => ask(store, (s) => s.get(key)), keys: (store, from) => ask(store, (s) => s.getAllKeys(span(from))),
    /** [[key, value]] in key order. */
    async all(store, from) { return new Promise((ok, no) => { if (shut) { no(new Gone()); return; } try { const t = db.transaction(store, 'readonly'); const s = t.objectStore(store); const k = s.getAllKeys(span(from)); const v = s.getAll(span(from)); t.oncomplete = () => ok(k.result.map((x, i) => [x, v.result[i]])); t.onabort = () => no(fix(t.error)); } catch (e) { no(fix(e)); } }); },
    /** ops: ['put' | 'add', store, key, value], ['del', store, key], ['clear', store]. */
    commit(ops) {
      return new Promise((ok, no) => {
        if (shut) { no(new Gone()); return; }
        try {
          const t = db.transaction([...new Set(ops.map((o) => o[1]))], 'readwrite', { durability: 'strict' });
          for (const [op, store, key, value] of ops) { const s = t.objectStore(store); if (op === 'del') s.delete(key); else if (op === 'clear') s.clear(); else s[op](value, key); }
          t.oncomplete = () => ok(); t.onabort = () => no(fix(t.error));
        } catch (e) { no(fix(e)); }
      });
    },
    close() { shut = true; db.close(); },
  };
}

/** The same calls in memory, for tests: `failNext` makes the next commit fail before anything is written. */
export function memoryIdb(data = new Map(STORES.map((s) => [s, new Map()]))) {
  const sort = (m, from) => [...m.entries()].filter(([k]) => from === undefined || k >= from).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)); const me = {
    data, failNext: null, writes: 0, get: async (s, k) => data.get(s).get(k), keys: async (s, from) => sort(data.get(s), from).map(([k]) => k), all: async (s, from) => sort(data.get(s), from),
    async commit(ops) { if (me.failNext) { const e = me.failNext; me.failNext = null; throw e; } for (const [op, s, k] of ops) if (op === 'add' && data.get(s).has(k)) throw Object.assign(new Error('key exists'), { name: 'ConstraintError' }); for (const [op, s, k, v] of ops) { if (op === 'del') data.get(s).delete(k); else if (op === 'clear') data.get(s).clear(); else data.get(s).set(k, v); } me.writes++; }, close() {},
  }; return me;
}
