// A folder on this computer that your own sync app carries to your other devices: iCloud
// Drive (with iCloud for Windows, or on a Mac), Syncthing, Nextcloud's or Box's desktop
// app, and others. Seymour reaches it through the browser's File System Access API, which
// Chrome and Edge have on computers. Libraries go in a Seymour folder inside the one you
// choose (or in the one you choose, if it's already called Seymour):
// <your folder>/Seymour/<library>/...
//
// Each device only ever writes its own files, so a sync app never sees two devices
// changing the same file. The browser writes each file to a temporary copy (.crswap) and
// swaps it in when complete, so a sync app never uploads half a file; it can briefly
// upload an empty one, though, since the browser creates the file first. Seymour never
// writes an empty file, so an empty one counts as still on its way.
//
// The folder's handle is kept in this browser (IndexedDB), so Seymour finds it again after
// a reload. The browser may ask again for permission to use it, and only a tap on the page
// can grant that: until then every call fails with NeedsPermission.

import { CloudError } from './http.js';

export const folderSupported = () => typeof globalThis.showDirectoryPicker === 'function';

export class NeedsPermission extends Error {
  constructor(label) { super(`Seymour needs your permission to use ${label} again. Tap Reconnect folder.`); this.name = 'NeedsPermission'; }
}

// What the folder is called where people see it: Finder and File Explorer show iCloud
// Drive's real folder names differently.
const SHOWN = { 'com~apple~clouddocs': 'iCloud Drive', iclouddrive: 'iCloud Drive' };
export const shownName = (handle) => SHOWN[handle.name.toLowerCase()] || handle.name;

// On older Macs, iCloud Drive replaces a file it has moved off the disk with a stub named
// ".<name>.icloud" until the file is opened in Finder. A browser can't bring it back, so
// such files count as still on their way.
const STUB = /^\.(.+)\.icloud$/;
const FOLDERS = ['devices', 'logs', 'snapshots'];

export class FolderCloud {
  // handle: a FileSystemDirectoryHandle the person chose. kind: 'icloud' or 'folder', only
  // for how it's described.
  constructor({ handle, kind = 'folder', stats }) {
    this.handle = handle;
    this.stats = stats;
    this.label = kind === 'icloud' ? 'iCloud Drive' : 'A folder on this computer';
    const top = shownName(handle);
    this.where = top.toLowerCase() === 'seymour' ? top : `${top}/Seymour`;
  }

  count() { if (this.stats) this.stats.requests += 1; }

  // Any call: fails with NeedsPermission until the person grants it again.
  async allowed() {
    if (typeof this.handle.queryPermission !== 'function') return; // test stand-ins
    if ((await this.handle.queryPermission({ mode: 'readwrite' })) !== 'granted') throw new NeedsPermission(this.label);
  }

  // The folder that holds the libraries, or null if there isn't one yet.
  async seymour(create = false) {
    await this.allowed();
    if (this.handle.name.toLowerCase() === 'seymour') return this.handle;
    try {
      return await this.handle.getDirectoryHandle('Seymour', { create });
    } catch (e) {
      if (e.name === 'NotFoundError') return null;
      throw this.problem(e, 'Seymour');
    }
  }

  problem(e, path) {
    if (e instanceof NeedsPermission || e instanceof CloudError) return e;
    if (e.name === 'NotFoundError') return new CloudError(`${path} not found`, { status: 404, provider: this.label });
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return new NeedsPermission(this.label);
    // A sync app holding the file, a full disk, and so on: worth trying again later.
    return new CloudError(`${path}: ${e.message || e.name}`, { status: 503, code: e.name, provider: this.label });
  }

  async account() {
    await this.allowed();
    return { name: shownName(this.handle), email: '' };
  }

  async listLibraries() {
    this.count();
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

  library(name) {
    const self = this;
    const split = (path) => { const parts = path.split('/'); return { folders: parts.slice(0, -1), file: parts.at(-1) }; };
    async function dir(folders, create) {
      const root = await self.seymour(create);
      if (!root) throw new CloudError(`${name} not found`, { status: 404, provider: self.label });
      let d = await root.getDirectoryHandle(name, { create });
      for (const f of folders) d = await d.getDirectoryHandle(f, { create });
      return d;
    }
    async function fileHandle(path, create = false) {
      const { folders, file } = split(path);
      return (await dir(folders, create)).getFileHandle(file, { create });
    }
    async function stubbed(path) {
      const { folders, file } = split(path);
      try { await (await dir(folders, false)).getFileHandle(`.${file}.icloud`); return true; } catch { return false; }
    }
    async function writeAll(path, chunks) {
      try {
        const w = await (await fileHandle(path, true)).createWritable();
        try {
          for (const c of chunks) await w.write(c);
          await w.close();
        } catch (e) {
          await w.abort().catch(() => {});
          throw e;
        }
      } catch (e) {
        throw self.problem(e, path);
      }
    }
    return {
      async list() {
        self.count();
        const out = [];
        for (const folder of FOLDERS) {
          let d;
          try { d = await dir([folder], false); } catch (e) {
            if (self.problem(e, folder).status === 404) continue; // not there yet
            throw self.problem(e, folder);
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
      async exists(path) {
        self.count();
        try { await fileHandle(path); return true; } catch (e) {
          if (self.problem(e, path).status === 404) return stubbed(path);
          throw self.problem(e, path);
        }
      },
      async read(path) {
        self.count();
        let bytes;
        try {
          bytes = new Uint8Array(await (await (await fileHandle(path)).getFile()).arrayBuffer());
        } catch (e) {
          const p = self.problem(e, path);
          if (p.status === 404 && (await stubbed(path))) {
            throw new CloudError(`${path} is still in iCloud, not on this computer. Open the library's folder in Finder to bring it back.`, { status: 503, code: 'NotDownloaded', provider: self.label });
          }
          throw p;
        }
        if (!bytes.length) throw new CloudError(`${path} is still on its way to this computer`, { status: 503, code: 'Empty', provider: self.label });
        return bytes;
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        self.count();
        if (ifAbsent && (await this.exists(path))) { const e = new Error(`${path} already exists`); e.name = 'Conflict'; throw e; }
        await writeAll(path, [bytes]);
      },
      // Large files go to disk piece by piece, never whole in memory.
      async writePieces(path, pieces) {
        self.count();
        await writeAll(path, pieces);
      },
      async remove(path) {
        self.count();
        const { folders, file } = split(path);
        try { await (await dir(folders, false)).removeEntry(file); } catch (e) {
          if (self.problem(e, path).status !== 404) throw self.problem(e, path); // already gone is fine
        }
      },
    };
  }
}

/* ------------------------------------------------------- the page's side */

// Page only: asks the person to choose the folder. Their tap is what allows it.
export async function chooseFolder() {
  try {
    return await globalThis.showDirectoryPicker({ id: 'seymour-library', mode: 'readwrite', startIn: 'documents' });
  } catch (e) {
    if (e.name === 'AbortError') return null; // closed without choosing
    throw e;
  }
}

// Page only: asks again for permission to use a folder chosen before. Needs a tap.
export async function reconnect(handle) {
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}
