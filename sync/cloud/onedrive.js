// OneDrive (13.3), ported from spike 2 (spikes/02-sync/cloud/onedrive.js). Seymour's files
// live in Apps/Seymour, OneDrive's app folder for Seymour and the only folder its
// permission can see; each library is a folder there: Apps/Seymour/<library>/...

import { FolderError } from '../folder.js';
import { requester, problem, conflict, gather, sendInChunks } from './http.js';

/**
 * Upload sizes (the tests use small ones). Upload-session chunks must be multiples of 320 KiB. One request takes up to 250 MB
 * (learn.microsoft.com/graph/api/driveitem-put-content, checked January 1, 2027). Sessions are kept for the few files over 60 MB:
 * from April 1, 2027 Microsoft starts removing the addresses that carry their own permission, which a session's chunks go to.
 */
export const SIZES = {
  SIMPLE_MAX: 60 * 1024 * 1024,
  CHUNK: 10 * 1024 * 1024,
};

const GRAPH = 'https://graph.microsoft.com/v1.0';
const APPROOT = `${GRAPH}/me/drive/special/approot`;
const FOLDERS = ['devices', 'logs', 'snapshots'];
const LABEL = 'OneDrive';

const encodePath = (/** @type {string} */ path) => path.split('/').map(encodeURIComponent).join('/');

/** @type {import('./http.js').Classify} */
const classify = (status, text) => {
  if (/quotaLimitReached|insufficientStorage/i.test(text)) return 'full';
  if (/activityLimitReached/.test(text)) return 'retry';
  return null;
};

/** @typedef {import('../folder.js').Place} Place */

/** @implements {Place} */
export class OneDrive {
  /** @param {{ tokens: import('./http.js').Tokens }} options */
  constructor({ tokens }) {
    this.request = requester({ label: LABEL, tokens, classify });
    this.label = LABEL;
    this.where = 'OneDrive/Apps/Seymour';
  }

  /** The answer as JSON, null for none, undefined for 404. @param {string} url @param {RequestInit} [init] @param {import('./http.js').RequestOptions} [opts] @returns {Promise<any>} */
  async json(url, init = {}, opts = {}) {
    const res = await this.request(url, init, opts);
    if (res.status === 404) { await res.body?.cancel().catch(() => {}); return undefined; }
    return res.status === 204 ? null : res.json();
  }

  async account() {
    const me = await this.json(`${GRAPH}/me?$select=displayName,userPrincipalName,mail`);
    return { name: String(me?.displayName ?? ''), email: String(me?.mail || me?.userPrincipalName || '') };
  }

  /** @param {string} path @returns {Promise<any[]>} */
  async children(path) {
    /** @type {any[]} */ const out = [];
    let url = path ? `${APPROOT}:/${encodePath(path)}:/children?$select=name,size,folder,file&$top=200` : `${APPROOT}/children?$select=name,size,folder,file&$top=200`;
    while (url) {
      const data = await this.json(url, {}, { ok: [404] });
      if (!data) return out; // the folder doesn't exist yet
      out.push(...data.value);
      url = data['@odata.nextLink'];
    }
    return out;
  }

  async listLibraries() {
    /** @type {{ name: string }[]} */ const out = [];
    for (const f of (await this.children('')).filter((x) => x.folder)) {
      const meta = await this.json(`${APPROOT}:/${encodePath(`${f.name}/library.json`)}`, {}, { ok: [404] });
      if (meta) out.push({ name: String(f.name) });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @param {string} name @returns {import('../folder.js').LibraryFolder} */
  library(name) {
    const self = this;
    const at = (/** @type {string} */ path) => `${APPROOT}:/${encodePath(`${name}/${path}`)}:`;
    /** @type {import('../folder.js').LibraryFolder} */
    const libraryFolder = {
      async list(which = FOLDERS) {
        // The three folders at once (or the ones asked for: backups/, Settings' list of them).
        const lists = await Promise.all(which.map((folder) => self.children(`${name}/${folder}`)));
        return lists.flatMap((items, i) => items.filter((f) => f.file && f.size > 0) // empty: still on its way
          .map((f) => ({ path: `${which[i]}/${f.name}`, size: Number(f.size) })));
      },
      async read(path) {
        // OneDrive answers with a redirect to a short-lived download address.
        const res = await self.request(`${at(path)}/content`, {}, { ok: [404] });
        if (res.status === 404) { await res.body?.cancel().catch(() => {}); throw new FolderError(`${path} not found`, { status: 404 }); }
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!bytes.length) throw new FolderError(`${path} is still on its way to ${LABEL}`, { status: 503, code: 'Empty' });
        return bytes;
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        if (bytes.length > SIZES.SIMPLE_MAX) return libraryFolder.writePieces?.(path, [bytes], bytes.length, { ifAbsent });
        const res = await self.request(`${at(path)}/content?@microsoft.graph.conflictBehavior=${ifAbsent ? 'fail' : 'replace'}`, {
          method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: /** @type {BodyInit} */ (bytes),
        }, { ok: [409] });
        if (res.status === 409) throw ifAbsent ? conflict(path) : problem(LABEL, 409, await res.text().catch(() => ''));
      },
      // Large files (snapshots): an upload session, a chunk at a time. After a failure the
      // session says which bytes it still expects, and the upload carries on from there.
      async writePieces(path, pieces, size, { ifAbsent = false } = {}) {
        if (size <= SIZES.SIMPLE_MAX) return libraryFolder.write(path, await gather(pieces, size), { ifAbsent });
        const res = await self.request(`${at(path)}/createUploadSession`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': ifAbsent ? 'fail' : 'replace' } }),
        }, { ok: [409] });
        if (res.status === 409) throw ifAbsent ? conflict(path) : problem(LABEL, 409, await res.text().catch(() => ''));
        const session = String((await res.json()).uploadUrl);
        // 202: unfinished, with the ranges still expected; 200 or 201: the file.
        const answer = async (/** @type {Response} */ r) => {
          if (r.status !== 202) { await r.body?.cancel().catch(() => {}); return { next: size, done: true }; }
          const ranges = (await r.json())?.nextExpectedRanges ?? [];
          return { next: ranges.length ? Number(String(ranges[0]).split('-')[0]) : size };
        };
        await sendInChunks({
          label: LABEL, pieces, size, chunk: SIZES.CHUNK,
          // The upload address carries its own permission; sending the sign-in token is refused.
          send: async (bytes, from) => answer(await self.request(session, { method: 'PUT', headers: { 'content-range': `bytes ${from}-${from + bytes.length - 1}/${size}` }, body: /** @type {BodyInit} */ (bytes) }, { auth: false, retries: 0 })),
          received: async () => {
            const r = await self.request(session, {}, { auth: false, ok: [404] });
            if (r.status !== 404) {
              const ranges = (await r.json())?.nextExpectedRanges ?? [];
              return { next: ranges.length ? Number(String(ranges[0]).split('-')[0]) : 0 };
            }
            // The session has ended: the file is there if the last answer was only lost.
            await r.body?.cancel().catch(() => {});
            const item = await self.json(at(path), {}, { ok: [404] });
            if (item && Number(item.size) === size) return { next: size, done: true };
            throw new FolderError(`${LABEL} ended the upload before the file was complete`, { status: 503, code: 'upload-lost' });
          },
        });
      },
      async remove(path) {
        const res = await self.request(at(path), { method: 'DELETE' }, { ok: [404] }); // already gone is fine
        await res.body?.cancel().catch(() => {});
      },
    };
    return libraryFolder;
  }
}
