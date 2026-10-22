// A pretend cloud folder inside this browser (IndexedDB), for testing the page with two
// tabs acting as two devices: open ./?cloud=local&device=1 and ./?cloud=local&device=2.

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('seymour-spike2-local-cloud', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction('files', mode);
    const result = fn(t.objectStore('files'));
    t.oncomplete = () => resolve(result.value);
    t.onerror = () => reject(t.error);
  });
}
const keysUnder = (prefix) => tx('readonly', (s) => {
  const out = { value: [] };
  s.openCursor(IDBKeyRange.bound(prefix, `${prefix}￿`)).onsuccess = (e) => {
    const c = e.target.result;
    if (c) { out.value.push({ path: c.key.slice(prefix.length), size: c.value.byteLength }); c.continue(); }
  };
  return out;
});

export class LocalCloud {
  constructor({ stats }) { this.stats = stats; this.label = 'Local test storage'; this.where = 'this browser (testing only)'; }
  async account() { return { name: 'Local test', email: '' }; }
  async listLibraries() {
    const names = new Set((await keysUnder('')).filter((f) => f.path.endsWith('/library.json')).map((f) => f.path.split('/')[0]));
    return [...names].map((name) => ({ name }));
  }
  library(name) {
    const root = `${name}/`;
    const count = () => { if (this.stats) this.stats.requests += 1; };
    return {
      async list() { count(); return (await keysUnder(root)).filter((f) => f.path !== 'library.json'); },
      async exists(path) { count(); return (await tx('readonly', (s) => { const o = { value: false }; s.count(root + path).onsuccess = (e) => { o.value = e.target.result > 0; }; return o; })); },
      async read(path) {
        count();
        const v = await tx('readonly', (s) => { const o = { value: undefined }; s.get(root + path).onsuccess = (e) => { o.value = e.target.result; }; return o; });
        if (!v) { const e = new Error(`${path} not found`); e.status = 404; throw e; }
        return new Uint8Array(v);
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        count();
        if (ifAbsent && (await this.exists(path))) { const e = new Error(`${path} already exists`); e.name = 'Conflict'; throw e; }
        await tx('readwrite', (s) => { s.put(bytes.slice().buffer, root + path); return {}; });
      },
      async writePieces(path, pieces, size) {
        const out = new Uint8Array(size);
        let at = 0;
        for (const p of pieces) { out.set(p, at); at += p.length; }
        return this.write(path, out);
      },
      async remove(path) { count(); await tx('readwrite', (s) => { s.delete(root + path); return {}; }); },
    };
  }
}
