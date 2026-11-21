// Google Drive (13.1), ported from spike 2 (spikes/02-sync/cloud/google.js). Seymour asks
// only for drive.file, so it can see only the files and folders it made itself. It makes a
// Seymour folder in My Drive and keeps every library inside it: My Drive/Seymour/<library>.
// The person can move that folder anywhere in their Drive and every device still finds it,
// because Seymour tags what it makes (appProperties) and looks the folder up by its tag,
// not by where it is. Choosing the place in Google's own folder picker, as spike 2 also
// tried, would mean running Google's script in the page, which the security design rules
// out (docs/security.md, "Google Drive's folder picker: dropped").
//
// Drive finds things by id, not by path, so this keeps a map of ids. Drive also allows two
// files of the same name in one folder: where two devices make the same folder or
// library.json at the same moment, both settle on the older one and the newer is removed.

import { FolderError } from '../folder.js';
import { requester, conflict, gather, sendInChunks, concat } from './http.js';

/** Upload sizes (the tests use small ones). Drive's resumable chunks must be multiples of 256 KiB. */
export const SIZES = {
  SIMPLE_MAX: 5 * 1024 * 1024,
  CHUNK: 8 * 1024 * 1024,
};

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const FOLDERS = ['devices', 'logs', 'snapshots'];
const LABEL = 'Google Drive';

const quote = (/** @type {string} */ s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
/** @typedef {{ id: string, name?: string, size?: string, createdTime?: string }} DriveFile */
const oldest = (/** @type {DriveFile} */ a, /** @type {DriveFile} */ b) => String(a.createdTime).localeCompare(String(b.createdTime)) || a.id.localeCompare(b.id);

/** @type {import('./http.js').Classify} */
const classify = (status, text) => {
  if (status === 403 && /storageQuotaExceeded/.test(text)) return 'full';
  if ((status === 403 || status === 429) && /rateLimitExceeded/i.test(text)) return 'retry';
  return null;
};

/** @typedef {import('../folder.js').Place} Place */

/** @implements {Place} */
export class GoogleDrive {
  /** @param {{ tokens: import('./http.js').Tokens }} options */
  constructor({ tokens }) {
    this.request = requester({ label: LABEL, tokens, classify });
    this.label = LABEL;
    this.where = 'Google Drive/Seymour';
    /** @type {Map<string, string>} folder path ('' is the Seymour folder) to its id */ this.ids = new Map();
  }

  /** @param {string} url @param {RequestInit} [init] @returns {Promise<any>} */
  async json(url, init = {}) {
    const res = await this.request(url, init);
    return res.status === 204 ? null : res.json();
  }

  /** Every file a query finds, page by page. @param {string} query @returns {Promise<DriveFile[]>} */
  async find(query, fields = 'files(id,name,size,createdTime)') {
    /** @type {DriveFile[]} */ const out = [];
    let pageToken = '';
    do {
      const url = new URL(`${API}/files`);
      url.searchParams.set('q', `${query} and trashed = false`);
      url.searchParams.set('fields', `nextPageToken,${fields}`);
      url.searchParams.set('pageSize', '1000');
      url.searchParams.set('spaces', 'drive');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const data = await this.json(url.href);
      out.push(...(data?.files ?? []));
      pageToken = data?.nextPageToken ?? '';
    } while (pageToken);
    return out;
  }

  /** Who is signed in, for Settings. */
  async account() {
    const data = await this.json(`${API}/about?fields=user(displayName,emailAddress)`);
    return { name: String(data?.user?.displayName ?? ''), email: String(data?.user?.emailAddress ?? '') };
  }

  /** @param {string} name @param {string} parent @param {string} tag */
  async createFolder(name, parent, tag) {
    const data = await this.json(`${API}/files?fields=id`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent], appProperties: { seymour: tag } }),
    });
    return String(data.id);
  }

  /**
   * The folder a query finds (the oldest, if two devices made one at once), or one made
   * now. After making one it looks again, so two devices making it together keep one.
   * @param {string} query @param {(() => Promise<string>) | null} make
   */
  async settle(query, make) {
    let found = (await this.find(query)).sort(oldest);
    if (found.length || !make) return found[0]?.id ?? null;
    const mine = await make();
    found = (await this.find(query)).sort(oldest);
    const first = found[0]?.id ?? mine;
    if (first !== mine) await this.request(`${API}/files/${mine}`, { method: 'DELETE' }, { ok: [404] }).catch(() => {});
    return first;
  }

  /** The Seymour folder, wherever the person has moved it. */
  async root(create = true) {
    const known = this.ids.get('');
    if (known) return known;
    const id = await this.settle(`mimeType = '${FOLDER}' and appProperties has { key='seymour' and value='root' }`, create ? () => this.createFolder('Seymour', 'root', 'root') : null);
    if (id) this.ids.set('', id);
    return id;
  }

  /** A folder inside the Seymour folder, by path ("Personal/logs"). @param {string} path @returns {Promise<string | null>} */
  async folder(path, create = true) {
    const known = this.ids.get(path);
    if (known) return known;
    const parts = path.split('/');
    const name = /** @type {string} */ (parts.pop());
    const parent = parts.length ? await this.folder(parts.join('/'), create) : await this.root(create);
    if (!parent) return null;
    const id = await this.settle(`'${parent}' in parents and mimeType = '${FOLDER}' and name = '${quote(name)}'`, create ? () => this.createFolder(name, parent, 'folder') : null);
    if (id) this.ids.set(path, id);
    return id;
  }

  async listLibraries() {
    const root = await this.root(false);
    if (!root) return [];
    /** @type {{ name: string }[]} */ const out = [];
    for (const f of await this.find(`'${root}' in parents and mimeType = '${FOLDER}'`)) {
      if ((await this.find(`'${f.id}' in parents and name = 'library.json'`, 'files(id)')).length) out.push({ name: String(f.name) });
      this.ids.set(String(f.name), f.id);
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @param {string} name @returns {import('../folder.js').LibraryFolder} */
  library(name) {
    const self = this;
    /** @type {Map<string, string>} path to id, from the last listing or write */ const files = new Map();
    const parentOf = (/** @type {string} */ path) => [name, ...path.split('/').slice(0, -1)].join('/');
    const fileName = (/** @type {string} */ path) => /** @type {string} */ (path.split('/').at(-1));
    const sameName = async (/** @type {string} */ path) => {
      const parent = await self.folder(parentOf(path), false);
      return parent ? (await self.find(`'${parent}' in parents and name = '${quote(fileName(path))}'`, 'files(id,createdTime)')).sort(oldest) : [];
    };
    /** @param {string} path @returns {Promise<string | null>} */
    async function locate(path) {
      const known = files.get(path);
      if (known) return known;
      const [first] = await sameName(path);
      if (first) files.set(path, first.id);
      return first?.id ?? null;
    }
    const metadata = async (/** @type {string} */ path) => ({ name: fileName(path), parents: [await self.folder(parentOf(path))], appProperties: { seymour: 'file' } });
    // A file made with ifAbsent: if another device made the same one at the same moment,
    // the older stays and this one goes, as if it had been refused.
    /** @param {string} path @param {string} mine */
    async function keepOlder(path, mine) {
      const [first] = await sameName(path);
      if (!first || first.id === mine) return;
      await self.request(`${API}/files/${mine}`, { method: 'DELETE' }, { ok: [404] }).catch(() => {});
      files.set(path, first.id);
      throw conflict(path);
    }
    /** @type {import('../folder.js').LibraryFolder} */
    const libraryFolder = {
      // A calendar feed's link (R15 step 6): the file readable by anyone with its address,
      // which drive.file allows for a file Seymour made; the address gives the file itself.
      async share(path) {
        const id = await locate(path);
        if (!id) throw new FolderError(`${path} not found`, { status: 404 });
        await self.json(`${API}/files/${id}/permissions?fields=id`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'anyone', role: 'reader', allowFileDiscovery: false }) });
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
      },
      async list(which = FOLDERS) {
        // The three folders at once (or the ones asked for: backups/, Settings' list of them).
        const lists = await Promise.all(which.map(async (folder) => {
          const id = await self.folder(`${name}/${folder}`, false);
          return id ? self.find(`'${id}' in parents`) : [];
        }));
        /** @type {import('../folder.js').Listed[]} */ const out = [];
        lists.forEach((items, i) => {
          const seen = new Set();
          for (const f of items.sort(oldest)) {
            const path = `${which[i]}/${f.name}`;
            if (seen.has(path)) continue; // a second copy of the same name: the older one counts
            seen.add(path);
            files.set(path, f.id);
            const size = Number(f.size || 0);
            if (size) out.push({ path, size }); // empty: still on its way
          }
        });
        return out;
      },
      async read(path) {
        for (let tries = 0; tries < 2; tries += 1) {
          const id = await locate(path);
          if (!id) break;
          const res = await self.request(`${API}/files/${id}?alt=media`, {}, { ok: [404] });
          if (res.status === 404) { await res.body?.cancel().catch(() => {}); files.delete(path); continue; } // replaced since it was listed
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (!bytes.length) throw new FolderError(`${path} is still on its way to ${LABEL}`, { status: 503, code: 'Empty' });
          return bytes;
        }
        throw new FolderError(`${path} not found`, { status: 404 });
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        if (bytes.length > SIZES.SIMPLE_MAX) return libraryFolder.writePieces?.(path, [bytes], bytes.length, { ifAbsent });
        const existing = await locate(path);
        if (existing && ifAbsent) throw conflict(path);
        if (existing) {
          const res = await self.request(`${UPLOAD}/files/${existing}?uploadType=media&fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/octet-stream' }, body: /** @type {BodyInit} */ (bytes) }, { ok: [404] });
          if (res.status !== 404) return;
          files.delete(path); // removed since: make it again
        }
        const boundary = `seymour${crypto.getRandomValues(new Uint32Array(2)).join('')}`;
        const enc = new TextEncoder();
        const head = enc.encode(`--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(await metadata(path))}\r\n--${boundary}\r\ncontent-type: application/octet-stream\r\n\r\n`);
        const tail = enc.encode(`\r\n--${boundary}--`);
        const data = await self.json(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
          method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body: /** @type {BodyInit} */ (concat([head, bytes, tail])),
        });
        files.set(path, String(data.id));
        if (ifAbsent) await keepOlder(path, String(data.id));
      },
      // Large files (snapshots): Drive's resumable upload, a chunk at a time, carrying on
      // after a failure from what Drive says it has.
      async writePieces(path, pieces, size, { ifAbsent = false } = {}) {
        if (size <= SIZES.SIMPLE_MAX) return libraryFolder.write(path, await gather(pieces, size), { ifAbsent });
        const existing = await locate(path);
        if (existing && ifAbsent) throw conflict(path);
        const start = await self.request(existing ? `${UPLOAD}/files/${existing}?uploadType=resumable&fields=id` : `${UPLOAD}/files?uploadType=resumable&fields=id`, {
          method: existing ? 'PATCH' : 'POST',
          headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'application/octet-stream', 'x-upload-content-length': String(size) },
          body: JSON.stringify(existing ? {} : await metadata(path)),
        });
        const session = start.headers.get('location');
        if (!session) throw new FolderError(`${LABEL} didn't start the upload`, { status: 503, code: 'no-session' });
        // 308: unfinished, and Range says how much Drive has (none without one).
        const answer = async (/** @type {Response} */ res) => {
          if (res.status !== 308) return { next: size, done: String((await res.json()).id) };
          const range = /bytes=0-(\d+)/.exec(res.headers.get('range') ?? '');
          return { next: range ? Number(range[1]) + 1 : 0 };
        };
        const id = /** @type {string} */ (await sendInChunks({
          label: LABEL, pieces, size, chunk: SIZES.CHUNK,
          send: async (bytes, from) => answer(await self.request(session, { method: 'PUT', headers: { 'content-range': `bytes ${from}-${from + bytes.length - 1}/${size}` }, body: /** @type {BodyInit} */ (bytes) }, { auth: false, ok: [308], retries: 0 })),
          received: async () => answer(await self.request(session, { method: 'PUT', headers: { 'content-range': `bytes */${size}` } }, { auth: false, ok: [308] })),
        }));
        files.set(path, id);
        if (ifAbsent && !existing) await keepOlder(path, id);
      },
      async remove(path) {
        const id = await locate(path);
        if (!id) return;
        await self.request(`${API}/files/${id}`, { method: 'DELETE' }, { ok: [404] });
        files.delete(path);
      },
    };
    return libraryFolder;
  }
}
