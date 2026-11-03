// Where a library's files live (docs/sync.md, "The cloud folder"). Every place Seymour
// keeps libraries gives the same two things, as in spike 2:
//
//   listLibraries()   the libraries there: [{ name }]
//   library(name)     one library's folder, with four requests:
//     list()                            every file: [{ path: 'logs/…', size }], in no order
//     read(path)                        its bytes; a FolderError with status 404 if it isn't there
//     write(path, bytes, { ifAbsent })  the whole file at once; ifAbsent refuses one that exists
//     remove(path)                      deletes it; one already gone is fine
//
// A library's folder holds library.json and flat folders (devices/, logs/, and snapshots/
// later), so a whole library lists in a few requests. Each device writes only its own
// files. A listing can be late and any request can fail, or fail after it worked;
// sync/syncer.js is built for both. The tests' folder, which does both on purpose, is in
// sync/testing.js.
//
// This file has the folder on this computer, ported from spike 2's folder adapter
// (spikes/02-sync/cloud/folder.js): a folder your own sync app carries to your other
// computers (Syncthing, or the desktop apps of Dropbox, OneDrive, Nextcloud, Box...),
// reached through the File System Access API, which Chrome and Edge have on computers.
// Libraries go in a Seymour folder inside the one you choose (or in the one you choose, if
// it's already called Seymour): <your folder>/Seymour/<library>/...
//
// The browser writes each file to a temporary copy (.crswap) and swaps it in when it's
// complete, so a sync app never carries half a file; it can briefly carry an empty one,
// since the browser creates the file first. Seymour never writes an empty file, so an
// empty one counts as still on its way.
//
// The folder's handle is kept in this browser (IndexedDB, below), never in the library,
// so Seymour finds it again after a reload. The browser may ask again for permission to
// use it, and only a click on the page can grant that: until then every request fails
// with NeedsPermission.

export const folderSupported = () => typeof (/** @type {any} */ (globalThis)).showDirectoryPicker === 'function';

/** A request to the folder that failed. status 404: not there; 503: try again later; 507: full. */
export class FolderError extends Error {
  /** @param {string} message @param {{ status?: number, code?: string }} [about] */
  constructor(message, { status = 503, code = '' } = {}) {
    super(message);
    this.name = 'FolderError';
    this.status = status;
    this.code = code;
  }
}

export class NeedsPermission extends Error {
  constructor() { super('Seymour needs your permission to use the folder again.'); this.name = 'NeedsPermission'; }
}

// What the folder is called where people see it: Finder and File Explorer show iCloud
// Drive's real folder names differently.
/** @type {Record<string, string>} */ const SHOWN = { 'com~apple~clouddocs': 'iCloud Drive', iclouddrive: 'iCloud Drive' };
export const shownName = (/** @type {{ name: string }} */ handle) => SHOWN[handle.name.toLowerCase()] || handle.name;

// If someone picks a folder in iCloud Drive anyway, an older Mac replaces a file iCloud has
// moved off the disk with a stub named ".<name>.icloud" until it's opened in Finder. A
// browser can't bring it back, so such files are listed as offline: still on their way.
const STUB = /^\.(.+)\.icloud$/;
const FOLDERS = ['devices', 'logs', 'snapshots'];

/** @typedef {{ path: string, size: number, offline?: boolean }} Listed */
/**
 * @typedef {object} LibraryFolder
 * @property {() => Promise<Listed[]>} list
 * @property {(path: string) => Promise<Uint8Array>} read
 * @property {(path: string, bytes: Uint8Array, options?: { ifAbsent?: boolean }) => Promise<void>} write
 * @property {(path: string) => Promise<void>} remove
 */
/**
 * @typedef {object} Place where libraries live
 * @property {string} where how to name it: "Dropbox/Seymour"
 * @property {() => Promise<{ name: string }[]>} listLibraries
 * @property {(name: string) => LibraryFolder} library
 */

/** The folder on this computer. @implements {Place} */
export class LocalFolder {
  /** @param {{ handle: any }} options a FileSystemDirectoryHandle the person chose */
  constructor({ handle }) {
    this.handle = handle;
    const top = shownName(handle);
    this.name = top;
    this.where = top.toLowerCase() === 'seymour' ? top : `${top}/Seymour`;
  }

  // Any request: fails with NeedsPermission until the person grants it again.
  async allowed() {
    if (typeof this.handle.queryPermission !== 'function') return; // the tests' stand-ins
    if ((await this.handle.queryPermission({ mode: 'readwrite' })) !== 'granted') throw new NeedsPermission();
  }

  /** The folder that holds the libraries, or null if there isn't one yet. @returns {Promise<any>} */
  async seymour(create = false) {
    await this.allowed();
    if (this.handle.name.toLowerCase() === 'seymour') return this.handle;
    try {
      return await this.handle.getDirectoryHandle('Seymour', { create });
    } catch (e) {
      if (/** @type {any} */ (e).name === 'NotFoundError') return null;
      throw this.problem(e, 'Seymour');
    }
  }

  /** @param {any} e @param {string} path */
  problem(e, path) {
    if (e instanceof NeedsPermission || e instanceof FolderError) return e;
    if (e.name === 'NotFoundError') return new FolderError(`${path} not found`, { status: 404 });
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return new NeedsPermission();
    if (e.name === 'QuotaExceededError') return new FolderError(`${path}: the disk is full`, { status: 507, code: e.name });
    // A sync app holding the file, and so on: worth trying again later.
    return new FolderError(`${path}: ${e.message || e.name}`, { status: 503, code: e.name });
  }

  async listLibraries() {
    const root = await this.seymour(false);
    if (!root) return [];
    const out = [];
    for await (const [name, entry] of root.entries()) {
      if (entry.kind !== 'directory') continue;
      try {
        await entry.getFileHandle('library.json');
        out.push({ name });
      } catch { /* a folder that isn't a library */ }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @param {string} name @returns {LibraryFolder} */
  library(name) {
    const self = this;
    const split = (/** @type {string} */ path) => { const parts = path.split('/'); return { folders: parts.slice(0, -1), file: /** @type {string} */ (parts.at(-1)) }; };
    /** @param {string[]} folders @param {boolean} create @returns {Promise<any>} */
    async function dir(folders, create) {
      const root = await self.seymour(create);
      if (!root) throw new FolderError(`${name} not found`, { status: 404 });
      let d = await root.getDirectoryHandle(name, { create });
      for (const f of folders) d = await d.getDirectoryHandle(f, { create });
      return d;
    }
    /** @param {string} path */
    async function fileHandle(path, create = false) {
      const { folders, file } = split(path);
      return (await dir(folders, create)).getFileHandle(file, { create });
    }
    /** @param {string} path */
    async function stubbed(path) {
      const { folders, file } = split(path);
      try { await (await dir(folders, false)).getFileHandle(`.${file}.icloud`); return true; } catch { return false; }
    }
    /** @param {string} path */
    async function exists(path) {
      try { await fileHandle(path); return true; } catch (e) {
        if (self.problem(e, path) instanceof FolderError && /** @type {FolderError} */ (self.problem(e, path)).status === 404) return stubbed(path);
        throw self.problem(e, path);
      }
    }
    return {
      async list() {
        /** @type {Listed[]} */ const out = [];
        for (const folder of FOLDERS) {
          let d;
          try { d = await dir([folder], false); } catch (e) {
            const p = self.problem(e, folder);
            if (p instanceof FolderError && p.status === 404) continue; // not there yet
            throw p;
          }
          for await (const [file, entry] of d.entries()) {
            if (entry.kind !== 'file' || file.endsWith('.crswap')) continue; // the browser's temporary copies
            const stub = STUB.exec(file);
            if (stub) { out.push({ path: `${folder}/${stub[1]}`, size: 0, offline: true }); continue; }
            if (file.startsWith('.')) continue; // sync apps' own files
            const { size } = await entry.getFile();
            if (size) out.push({ path: `${folder}/${file}`, size }); // empty: still on its way
          }
        }
        return out;
      },
      async read(path) {
        let bytes;
        try {
          bytes = new Uint8Array(await (await (await fileHandle(path)).getFile()).arrayBuffer());
        } catch (e) {
          const p = self.problem(e, path);
          if (p instanceof FolderError && p.status === 404 && (await stubbed(path))) {
            throw new FolderError(`${path} is still in iCloud, not on this computer. Open the library's folder in Finder to bring it back.`, { status: 503, code: 'NotDownloaded' });
          }
          throw p;
        }
        if (!bytes.length) throw new FolderError(`${path} is still on its way to this computer`, { status: 503, code: 'Empty' });
        return bytes;
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        if (ifAbsent && (await exists(path))) throw Object.assign(new Error(`${path} already exists`), { name: 'Conflict' });
        try {
          const w = await (await fileHandle(path, true)).createWritable();
          try {
            await w.write(bytes);
            await w.close();
          } catch (e) {
            await w.abort().catch(() => {});
            throw e;
          }
        } catch (e) {
          throw self.problem(e, path);
        }
      },
      async remove(path) {
        const { folders, file } = split(path);
        try { await (await dir(folders, false)).removeEntry(file); } catch (e) {
          const p = self.problem(e, path);
          if (!(p instanceof FolderError && p.status === 404)) throw p; // already gone is fine
        }
      },
    };
  }
}

/* ------------------------------------------------------------------ keeping the handle */

// The handle the person chose, per library on this device, in IndexedDB: a handle can be
// stored there and read back in the page and in workers, and nowhere else.
const STORE = 'seymour-folders';

/** @returns {Promise<IDBDatabase>} */
function openStore() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(STORE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('folders');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** @param {IDBTransactionMode} mode @param {(store: IDBObjectStore) => IDBRequest} fn */
async function inStore(mode, fn) {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('folders', mode);
      const req = fn(tx.objectStore('folders'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

/** @param {string} library @param {any} handle */
export const rememberFolder = (library, handle) => inStore('readwrite', (s) => s.put(handle, library));
/** @param {string} library @returns {Promise<any>} the handle, or null */
export const rememberedFolder = async (library) => (await inStore('readonly', (s) => s.get(library))) ?? null;
/** @param {string} library */
export const forgetFolder = (library) => inStore('readwrite', (s) => s.delete(library));

/* ------------------------------------------------------------------ the page's side */

/** Page only: asks the person to choose the folder; their click is what allows it. Null if they close the picker. */
export async function pickFolder() {
  try {
    return await /** @type {any} */ (globalThis).showDirectoryPicker({ id: 'seymour-sync', mode: 'readwrite', startIn: 'documents' });
  } catch (e) {
    if (/** @type {any} */ (e)?.name === 'AbortError') return null;
    throw e;
  }
}

/** Page only: asks again for permission to use a folder chosen before. Needs a click. */
export async function allowFolder(/** @type {any} */ handle) {
  if (typeof handle.requestPermission !== 'function') return true;
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}
