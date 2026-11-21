// Dropbox (13.2), ported from spike 2 (spikes/02-sync/cloud/dropbox.js). Seymour's files
// live in Apps/Seymour, the only folder its app-folder permission can see; each library is
// a folder there: Apps/Seymour/<library>/...

import { FolderError } from '../folder.js';
import { requester, problem, conflict, gather, rechunk, SignedOut } from './http.js';

/** Upload sizes (the tests use small ones). Larger files go up in an upload session, a chunk at a time. */
export const SIZES = {
  SINGLE_MAX: 8 * 1024 * 1024,
  CHUNK: 8 * 1024 * 1024,
};

const API = 'https://api.dropboxapi.com/2';
const CONTENT = 'https://content.dropboxapi.com/2';
const FOLDERS = ['devices', 'logs', 'snapshots'];
const LABEL = 'Dropbox';

// The Dropbox-API-Arg header must be plain ASCII.
const arg = (/** @type {unknown} */ o) => JSON.stringify(o).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** @type {import('./http.js').Classify} */
const classify = (status, text) => {
  if (/insufficient_space/.test(text)) return 'full';
  if (/too_many_write_operations/.test(text)) return 'retry';
  if (status === 409 && /not_found/.test(text)) return 'missing';
  return null;
};

/** @typedef {import('../folder.js').Place} Place */

/** @implements {Place} */
export class Dropbox {
  /** @param {{ tokens: import('./http.js').Tokens }} options */
  constructor({ tokens }) {
    this.request = requester({ label: LABEL, tokens, classify });
    this.label = LABEL;
    this.where = 'Dropbox/Apps/Seymour';
  }

  /** @param {string} endpoint @param {unknown} body @param {number[]} [ok] @returns {Promise<{ status: number, data: any }>} */
  async rpc(endpoint, body, ok = []) {
    const res = await this.request(`${API}/${endpoint}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? null),
    }, { ok });
    return { status: res.status, data: await res.json().catch(() => null) };
  }

  async account() {
    const { data } = await this.rpc('users/get_current_account', null);
    return { name: String(data?.name?.display_name ?? ''), email: String(data?.email ?? '') };
  }

  /** @param {string} path @returns {Promise<any[]>} */
  async listFolder(path) {
    /** @type {any[]} */ const out = [];
    let { status, data } = await this.rpc('files/list_folder', { path, recursive: false, limit: 2000 }, [409]);
    if (status === 409) return out; // the folder doesn't exist yet
    for (;;) {
      out.push(...data.entries);
      if (!data.has_more) return out;
      ({ data } = await this.rpc('files/list_folder/continue', { cursor: data.cursor }));
    }
  }

  async listLibraries() {
    const folders = (await this.listFolder('')).filter((e) => e['.tag'] === 'folder');
    /** @type {{ name: string }[]} */ const out = [];
    for (const f of folders) {
      const { status } = await this.rpc('files/get_metadata', { path: `${f.path_lower}/library.json` }, [409]);
      if (status === 200) out.push({ name: String(f.name) });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @param {string} name @returns {import('../folder.js').LibraryFolder} */
  library(name) {
    const self = this;
    const full = (/** @type {string} */ path) => `/${name}/${path}`;
    /** A 409 the caller didn't expect: a conflict, storage that's full, or something else. @param {string} path @param {string} text @param {boolean} ifAbsent */
    const refused = (path, text, ifAbsent) => (ifAbsent && /conflict/.test(text) ? conflict(path) : problem(LABEL, 409, text, classify(409, text)));
    /** @type {import('../folder.js').LibraryFolder} */
    const libraryFolder = {
      // A calendar feed's link (R15 step 6): a public shared link, its raw form giving the
      // file itself. Making one needs the sharing.write permission, which Seymour asks for
      // only then; without it, the FolderError's code is 'scope'.
      async share(path) {
        const res = await self.request(`${API}/sharing/create_shared_link_with_settings`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: full(path), settings: { requested_visibility: 'public', audience: 'public', access: 'viewer' } }),
        }, { ok: [400, 401, 409] });
        const text = await res.text().catch(() => '');
        if ((res.status === 401 || res.status === 400) && /missing_scope|sharing\.write/.test(text)) throw new FolderError(`${LABEL} needs one more permission to make a link`, { status: 403, code: 'scope' });
        if (res.status === 401) throw new SignedOut(LABEL);
        /** @type {any} */ let data = null;
        try { data = JSON.parse(text); } catch { /* not JSON */ }
        let url = res.ok ? data?.url : data?.error?.shared_link_already_exists?.metadata?.url;
        if (!url && res.status === 409 && /shared_link_already_exists/.test(text)) {
          const { data: links } = await self.rpc('sharing/list_shared_links', { path: full(path), direct_only: true });
          url = links?.links?.[0]?.url;
        }
        if (!url) throw problem(LABEL, res.status, text);
        const u = new URL(url);
        u.searchParams.delete('dl');
        u.searchParams.set('raw', '1');
        return u.href;
      },
      async list(which = FOLDERS) {
        // The three folders at once (or the ones asked for: backups/, Settings' list of them).
        const lists = await Promise.all(which.map((folder) => self.listFolder(full(folder))));
        return lists.flatMap((entries, i) => entries.filter((e) => e['.tag'] === 'file' && e.size > 0) // empty: still on its way
          .map((e) => ({ path: `${which[i]}/${e.name}`, size: Number(e.size) })));
      },
      async read(path) {
        const res = await self.request(`${CONTENT}/files/download`, { method: 'POST', headers: { 'dropbox-api-arg': arg({ path: full(path) }) } }, { ok: [409] });
        if (res.status === 409) {
          const text = await res.text().catch(() => '');
          throw /not_found/.test(text) ? new FolderError(`${path} not found`, { status: 404 }) : problem(LABEL, 409, text);
        }
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!bytes.length) throw new FolderError(`${path} is still on its way to ${LABEL}`, { status: 503, code: 'Empty' });
        return bytes;
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        if (bytes.length > SIZES.SINGLE_MAX) return libraryFolder.writePieces?.(path, [bytes], bytes.length, { ifAbsent });
        const res = await self.request(`${CONTENT}/files/upload`, {
          method: 'POST',
          headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ path: full(path), mode: ifAbsent ? 'add' : 'overwrite', autorename: false, mute: true }) },
          body: /** @type {BodyInit} */ (bytes),
        }, { ok: [409] });
        if (res.status === 409) throw refused(path, await res.text().catch(() => ''), ifAbsent);
      },
      // Large files (snapshots): an upload session, a chunk at a time. Each append names
      // its offset, so one sent again after a lost answer is told where Dropbox is up to
      // (incorrect_offset) and carries on from there.
      async writePieces(path, pieces, size, { ifAbsent = false } = {}) {
        if (size <= SIZES.SINGLE_MAX) return libraryFolder.write(path, await gather(pieces, size), { ifAbsent });
        /** @type {string | null} */ let session = null;
        let at = 0;
        for await (const chunk of rechunk(pieces, SIZES.CHUNK)) {
          const end = at + chunk.length;
          if (!session) {
            const res = await self.request(`${CONTENT}/files/upload_session/start`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ close: false }) }, body: /** @type {BodyInit} */ (chunk) });
            session = String((await res.json()).session_id);
            at = end;
            continue;
          }
          let from = at;
          for (let tries = 0; from < end; tries += 1) {
            const res = await self.request(`${CONTENT}/files/upload_session/append_v2`, {
              method: 'POST', headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ cursor: { session_id: session, offset: from }, close: false }) }, body: /** @type {BodyInit} */ (chunk.subarray(from - at)),
            }, { ok: [409] });
            if (res.status !== 409) { from = end; break; }
            const text = await res.text().catch(() => '');
            let correct = -1;
            try { const e = JSON.parse(text).error; if (e?.['.tag'] === 'incorrect_offset') correct = Number(e.correct_offset); } catch { /* not JSON */ }
            if (correct < at || correct > end || tries >= 3) throw refused(path, text, false);
            from = correct;
          }
          at = end;
        }
        const commit = { path: full(path), mode: ifAbsent ? 'add' : 'overwrite', autorename: false, mute: true };
        const res = await self.request(`${CONTENT}/files/upload_session/finish`, {
          method: 'POST', headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ cursor: { session_id: session, offset: at }, commit }) },
        }, { ok: [409] });
        if (res.status !== 409) return;
        const text = await res.text().catch(() => '');
        // A finish sent again after its answer was lost finds the session closed: the file is there.
        if (/lookup_failed/.test(text)) {
          const { status, data } = await self.rpc('files/get_metadata', { path: full(path) }, [409]);
          if (status === 200 && Number(data?.size) === size) return;
        }
        throw refused(path, text, ifAbsent);
      },
      async remove(path) {
        await self.rpc('files/delete_v2', { path: full(path) }, [409]); // already gone is fine
      },
    };
    return libraryFolder;
  }
}
