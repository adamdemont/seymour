// Box (13.4). Box has no app folder for apps that sign people in, and only one permission
// for files ("Read and write all files and folders stored in Box"), so Seymour makes a
// Seymour folder at the top of the person's Box and never looks outside it:
// Box/Seymour/<library>/... Box finds things by id, so this keeps a map of ids; names in a
// Box folder are unique (ignoring case), so two devices making the same folder at once
// end up with one, and a file made with ifAbsent is refused if it's there.
//
// Large files go up through Box's chunked upload: Box says how big each part must be,
// each part carries its SHA-1, and the whole file's SHA-1 is checked when it's committed.
// Box only takes chunked uploads from 20 MB; smaller files go up in one request.
// Written from Box's API reference; unlike the other providers, not yet tried on a real
// account (docs/sync.md, "For Phase 3").

import { FolderError } from '../folder.js';
import { requester, problem, conflict, gather, rechunk, transient, retryAfter, backoff, TIMING } from './http.js';
import { Sha1, base64 } from './sha1.js';

/** Upload sizes (the tests use small ones). Box refuses chunked uploads under 20,000,000 bytes. */
export const SIZES = {
  CHUNKED_MIN: 20_000_000,
};

const API = 'https://api.box.com/2.0';
const UPLOAD = 'https://upload.box.com/api/2.0';
const FOLDERS = ['devices', 'logs', 'snapshots'];
const LABEL = 'Box';
const TOP = '0'; // "All Files"

/** @type {import('./http.js').Classify} */
const classify = (status, text) => {
  if (/storage_limit_exceeded|insufficient_storage/.test(text)) return 'full';
  if (/operation_blocked_temporary|rate_limit_exceeded/.test(text)) return 'retry';
  return null;
};

/** The id Box names in a 409 for a name already in use (a folder's conflicts are a list, a file's one item). @param {string} text */
function conflicting(text) {
  try {
    const body = JSON.parse(text);
    if (body?.code !== 'item_name_in_use') return null;
    const c = body.context_info?.conflicts;
    return String((Array.isArray(c) ? c[0] : c)?.id ?? '') || null;
  } catch { return null; }
}

const sha1Of = async (/** @type {Uint8Array} */ bytes) => base64(new Uint8Array(await crypto.subtle.digest('SHA-1', /** @type {BufferSource} */ (bytes))));

/** @typedef {import('../folder.js').Place} Place */

/** @implements {Place} */
export class Box {
  /** @param {{ tokens: import('./http.js').Tokens }} options */
  constructor({ tokens }) {
    this.request = requester({ label: LABEL, tokens, classify });
    this.label = LABEL;
    this.where = 'Box/Seymour';
    /** @type {Map<string, string>} folder path ('' is the Seymour folder) to its id */ this.ids = new Map();
  }

  /** @param {string} url @param {RequestInit} [init] @returns {Promise<any>} */
  async json(url, init = {}) {
    const res = await this.request(url, init);
    return res.status === 204 ? null : res.json();
  }

  async account() {
    const me = await this.json(`${API}/users/me?fields=name,login`);
    return { name: String(me?.name ?? ''), email: String(me?.login ?? '') };
  }

  /** Everything in a folder, page by page; [] if the folder is gone. @param {string} id @returns {Promise<any[]>} */
  async items(id) {
    /** @type {any[]} */ const out = [];
    let marker = '';
    for (;;) {
      const url = `${API}/folders/${id}/items?fields=id,type,name,size&limit=1000&usemarker=true${marker ? `&marker=${encodeURIComponent(marker)}` : ''}`;
      const res = await this.request(url, {}, { ok: [404] });
      if (res.status === 404) { await res.body?.cancel().catch(() => {}); return out; }
      const data = await res.json();
      out.push(...(data.entries ?? []));
      marker = data.next_marker ?? '';
      if (!marker) return out;
    }
  }

  /** A folder's id inside a parent, made if it's missing (and `create`). @param {string} parent @param {string} name @param {boolean} create */
  async child(parent, name, create) {
    const found = (await this.items(parent)).find((e) => e.type === 'folder' && String(e.name).toLowerCase() === name.toLowerCase());
    if (found || !create) return found ? String(found.id) : null;
    const res = await this.request(`${API}/folders?fields=id`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, parent: { id: parent } }),
    }, { ok: [409] });
    if (res.status !== 409) return String((await res.json()).id);
    const text = await res.text();
    const id = conflicting(text); // another device made it at the same moment
    if (!id) throw problem(LABEL, 409, text, classify(409, text));
    return id;
  }

  /** A folder by path from the Seymour folder ("" is the Seymour folder itself). @param {string} path @returns {Promise<string | null>} */
  async folder(path, create = true) {
    const known = this.ids.get(path);
    if (known) return known;
    let id;
    if (!path) id = await this.child(TOP, 'Seymour', create);
    else {
      const parts = path.split('/');
      const name = /** @type {string} */ (parts.pop());
      const parent = await this.folder(parts.join('/'), create);
      id = parent ? await this.child(parent, name, create) : null;
    }
    if (id) this.ids.set(path, id);
    return id;
  }

  async listLibraries() {
    const root = await this.folder('', false);
    if (!root) return [];
    /** @type {{ name: string }[]} */ const out = [];
    for (const f of (await this.items(root)).filter((e) => e.type === 'folder')) {
      this.ids.set(String(f.name), String(f.id));
      if ((await this.items(String(f.id))).some((e) => e.type === 'file' && e.name === 'library.json')) out.push({ name: String(f.name) });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @param {string} name @returns {import('../folder.js').LibraryFolder} */
  library(name) {
    const self = this;
    /** @type {Map<string, string>} path to file id, from the last listing or write */ const files = new Map();
    const parentOf = (/** @type {string} */ path) => [name, ...path.split('/').slice(0, -1)].join('/');
    const fileName = (/** @type {string} */ path) => /** @type {string} */ (path.split('/').at(-1));
    /** @param {string} path @returns {Promise<string | null>} */
    async function locate(path) {
      const known = files.get(path);
      if (known) return known;
      const parent = await self.folder(parentOf(path), false);
      if (!parent) return null;
      const found = (await self.items(parent)).find((e) => e.type === 'file' && e.name === fileName(path));
      if (found) files.set(path, String(found.id));
      return found ? String(found.id) : null;
    }
    /** One request with the file's details and its bytes, attributes first as Box requires. @param {Record<string, unknown>} attributes @param {Uint8Array} bytes */
    const form = (attributes, bytes) => {
      const f = new FormData();
      f.append('attributes', JSON.stringify(attributes));
      f.append('file', new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/octet-stream' }), String(attributes.name ?? 'file'));
      return f;
    };
    /** @param {string} path @param {string} id @param {Uint8Array} bytes */
    async function newVersion(path, id, bytes) {
      const res = await self.request(`${UPLOAD}/files/${id}/content?fields=id`, { method: 'POST', body: form({ name: fileName(path) }, bytes) }, { ok: [404] });
      if (res.status === 404) { await res.body?.cancel().catch(() => {}); files.delete(path); return false; }
      await res.body?.cancel().catch(() => {});
      return true;
    }
    /** @type {import('../folder.js').LibraryFolder} */
    const libraryFolder = {
      // A calendar feed's link (R15 step 6): an open shared link that allows downloads; its
      // download address gives the file itself.
      async share(path) {
        const id = await locate(path);
        if (!id) throw new FolderError(`${path} not found`, { status: 404 });
        const data = await self.json(`${API}/files/${id}?fields=shared_link`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ shared_link: { access: 'open', permissions: { can_download: true } } }) });
        const url = data?.shared_link?.download_url;
        if (!url) throw new FolderError(`${LABEL} didn't make a link for ${path}`, { status: 503, code: 'no-link' });
        return String(url);
      },
      async list(which = FOLDERS) {
        // The three folders at once (or the ones asked for: backups/, Settings' list of them).
        const lists = await Promise.all(which.map(async (folder) => {
          const id = await self.folder(`${name}/${folder}`, false);
          return id ? self.items(id) : [];
        }));
        /** @type {import('../folder.js').Listed[]} */ const out = [];
        lists.forEach((entries, i) => {
          for (const e of entries) {
            if (e.type !== 'file') continue;
            const path = `${which[i]}/${e.name}`;
            files.set(path, String(e.id));
            if (Number(e.size) > 0) out.push({ path, size: Number(e.size) }); // empty: still on its way
          }
        });
        return out;
      },
      async read(path) {
        for (let tries = 0; tries < 2; tries += 1) {
          const id = await locate(path);
          if (!id) break;
          // Box answers 202 with Retry-After for a file uploaded a moment ago: still on its way.
          for (let wait = 0; ; wait += 1) {
            const res = await self.request(`${API}/files/${id}/content`, {}, { ok: [202, 404] });
            if (res.status === 404) { await res.body?.cancel().catch(() => {}); files.delete(path); break; } // replaced since it was listed
            if (res.status === 202) {
              await res.body?.cancel().catch(() => {});
              const asked = retryAfter(res.headers.get('retry-after')) ?? backoff(wait);
              if (wait >= 2 || asked > TIMING.maxWait) throw new FolderError(`${path} is still on its way to ${LABEL}`, { status: 503, code: 'NotReady' });
              await TIMING.sleep(asked);
              continue;
            }
            const bytes = new Uint8Array(await res.arrayBuffer());
            if (!bytes.length) throw new FolderError(`${path} is still on its way to ${LABEL}`, { status: 503, code: 'Empty' });
            return bytes;
          }
        }
        throw new FolderError(`${path} not found`, { status: 404 });
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        if (bytes.length >= SIZES.CHUNKED_MIN) return libraryFolder.writePieces?.(path, [bytes], bytes.length, { ifAbsent });
        const existing = await locate(path);
        if (existing && ifAbsent) throw conflict(path);
        if (existing && (await newVersion(path, existing, bytes))) return;
        const parent = /** @type {string} */ (await self.folder(parentOf(path)));
        const res = await self.request(`${UPLOAD}/files/content?fields=id`, { method: 'POST', body: form({ name: fileName(path), parent: { id: parent } }, bytes) }, { ok: [409] });
        if (res.status !== 409) { files.set(path, String((await res.json()).entries[0].id)); return; }
        const text = await res.text();
        const id = conflicting(text);
        if (!id) throw problem(LABEL, 409, text, classify(409, text));
        files.set(path, id);
        if (ifAbsent) throw conflict(path);
        await newVersion(path, id, bytes); // made since this device looked: replace it
      },
      // Large files (snapshots): a chunked upload session, in the part size Box asks for.
      // A part sent again after a lost answer is found among the parts Box already has.
      async writePieces(path, pieces, size, { ifAbsent = false } = {}) {
        if (size < SIZES.CHUNKED_MIN) return libraryFolder.write(path, await gather(pieces, size), { ifAbsent });
        let existing = await locate(path);
        if (existing && ifAbsent) throw conflict(path);
        let res = existing
          ? await self.request(`${UPLOAD}/files/${existing}/upload_sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file_size: size }) })
          : await self.request(`${UPLOAD}/files/upload_sessions`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ folder_id: await self.folder(parentOf(path)), file_size: size, file_name: fileName(path) }),
          }, { ok: [409] });
        if (res.status === 409) {
          const text = await res.text();
          existing = conflicting(text);
          if (!existing) throw problem(LABEL, 409, text, classify(409, text));
          if (ifAbsent) throw conflict(path);
          res = await self.request(`${UPLOAD}/files/${existing}/upload_sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file_size: size }) });
        }
        const session = await res.json();
        const ends = session.session_endpoints ?? {};
        const partSize = Number(session.part_size);
        /** @type {any[]} */ const parts = [];
        const whole = new Sha1();
        let at = 0;
        for await (const part of rechunk(pieces, partSize)) {
          whole.update(part);
          const digest = await sha1Of(part);
          const range = `bytes ${at}-${at + part.length - 1}/${size}`;
          /** @type {any} */ let got = null;
          for (let failures = 0; !got; failures += 1) {
            try {
              const r = await self.request(ends.upload_part, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', digest: `sha=${digest}`, 'content-range': range }, body: /** @type {BodyInit} */ (part) }, { retries: 0, ok: [409, 416] });
              if (r.status === 200) { got = (await r.json()).part; break; }
              await r.body?.cancel().catch(() => {});
            } catch (e) {
              if (!transient(e) || failures >= TIMING.retries) throw e;
              await TIMING.sleep(backoff(failures));
            }
            // Sent before, and its answer lost: Box already has it.
            const listed = await self.json(`${ends.list_parts}?limit=1000`);
            got = (listed?.entries ?? []).find((/** @type {any} */ p) => Number(p.offset) === at && Number(p.size) === part.length) ?? null;
            if (!got && failures >= TIMING.retries) throw new FolderError(`${LABEL} lost part of the upload`, { status: 503, code: 'upload-lost' });
          }
          parts.push({ part_id: got.part_id, offset: Number(got.offset), size: Number(got.size), sha1: got.sha1 });
          at += part.length;
        }
        const sum = whole.digest();
        const digest = base64(sum);
        const hex = Array.from(sum, (b) => b.toString(16).padStart(2, '0')).join('');
        for (let wait = 0; ; wait += 1) {
          const r = await self.request(ends.commit, { method: 'POST', headers: { 'content-type': 'application/json', digest: `sha=${digest}` }, body: JSON.stringify({ parts }) }, { ok: [202, 404] });
          if (r.status === 201 || r.status === 200) { const data = await r.json(); files.set(path, String(data.entries?.[0]?.id ?? existing ?? '')); return; }
          await r.body?.cancel().catch(() => {});
          if (r.status === 404) {
            // A commit sent again after its answer was lost finds the session gone: the
            // file is there, with these very bytes.
            files.delete(path);
            const id = await locate(path);
            const file = id ? await self.json(`${API}/files/${id}?fields=sha1,size`) : null;
            if (file?.sha1 === hex && Number(file.size) === size) return;
            throw new FolderError(`${LABEL} ended the upload before the file was complete`, { status: 503, code: 'upload-lost' });
          }
          // 202: Box is still putting the parts together.
          const asked = retryAfter(r.headers.get('retry-after')) ?? backoff(wait);
          if (wait >= TIMING.retries || asked > TIMING.maxWait) throw new FolderError(`${LABEL} didn't finish the upload`, { status: 503, code: 'upload-unfinished' });
          await TIMING.sleep(asked);
        }
      },
      async remove(path) {
        const id = await locate(path);
        if (!id) return;
        const res = await self.request(`${API}/files/${id}`, { method: 'DELETE' }, { ok: [404] }); // already gone is fine
        await res.body?.cancel().catch(() => {});
        files.delete(path);
      },
    };
    return libraryFolder;
  }
}
