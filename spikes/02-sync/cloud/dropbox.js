// Dropbox: Seymour's files live in Apps/Seymour, the only folder it can see.
// Each library is a folder there: Apps/Seymour/<library>/...

import { makeRequester, CloudError, concat, rechunk } from './http.js';

// Upload sizes (exported so tests can use small ones).
export const SIZES = {
  SINGLE_UPLOAD_MAX: 140 * 1024 * 1024, // Dropbox allows 150 MB in one request
  SESSION_CHUNK: 8 * 1024 * 1024,
};

const API = 'https://api.dropboxapi.com/2';
const CONTENT = 'https://content.dropboxapi.com/2';

// The Dropbox-API-Arg header must be plain ASCII.
const arg = (o) => JSON.stringify(o).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export class DropboxCloud {
  constructor({ tokens, stats }) {
    this.request = makeRequester({ provider: 'Dropbox', tokens, stats });
    this.label = 'Dropbox';
    this.where = 'Apps/Seymour';
  }

  async rpc(endpoint, body, ok = []) {
    const res = await this.request(`${API}/${endpoint}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? null),
    }, { ok });
    return { status: res.status, data: await res.json().catch(() => null) };
  }

  async account() {
    const { data } = await this.rpc('users/get_current_account');
    return { name: data?.name?.display_name, email: data?.email };
  }

  async listFolder(path, recursive = false) {
    const out = [];
    let { status, data } = await this.rpc('files/list_folder', { path, recursive, limit: 2000 }, [409]);
    if (status === 409) return out; // the folder doesn't exist yet
    for (;;) {
      out.push(...data.entries);
      if (!data.has_more) return out;
      ({ data } = await this.rpc('files/list_folder/continue', { cursor: data.cursor }));
    }
  }

  async listLibraries() {
    const folders = (await this.listFolder('')).filter((e) => e['.tag'] === 'folder');
    const out = [];
    for (const f of folders) {
      const { status } = await this.rpc('files/get_metadata', { path: `${f.path_lower}/library.json` }, [409]);
      if (status === 200) out.push({ name: f.name });
    }
    return out;
  }

  library(name) {
    const root = `/${name}`;
    const full = (path) => `${root}/${path}`;
    const self = this;
    return {
      async list() {
        // The three folders at once.
        const folders = ['devices', 'logs', 'snapshots'];
        const lists = await Promise.all(folders.map((folder) => self.listFolder(full(folder))));
        return lists.flatMap((entries, i) => entries.filter((e) => e['.tag'] === 'file').map((e) => ({ path: `${folders[i]}/${e.name}`, size: e.size })));
      },
      async exists(path) {
        const { status } = await self.rpc('files/get_metadata', { path: full(path) }, [409]);
        return status === 200;
      },
      async read(path) {
        const res = await self.request(`${CONTENT}/files/download`, { method: 'POST', headers: { 'dropbox-api-arg': arg({ path: full(path) }) } }, { ok: [409] });
        if (res.status === 409) throw new CloudError(`${path} not found`, { status: 404, provider: 'Dropbox' });
        return new Uint8Array(await res.arrayBuffer());
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        const res = await self.request(`${CONTENT}/files/upload`, {
          method: 'POST',
          headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ path: full(path), mode: ifAbsent ? 'add' : 'overwrite', autorename: false, mute: true }) },
          body: bytes,
        }, { ok: [409] });
        if (res.status === 409) { const e = new Error(`${path} already exists`); e.name = 'Conflict'; throw e; }
      },
      async writePieces(path, pieces, size) {
        if (size <= SIZES.SINGLE_UPLOAD_MAX) return this.write(path, concat(pieces, size));
        let session = null;
        let offset = 0;
        for (const chunk of rechunk(pieces, SIZES.SESSION_CHUNK)) {
          if (!session) {
            const res = await self.request(`${CONTENT}/files/upload_session/start`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ close: false }) }, body: chunk });
            session = (await res.json()).session_id;
          } else {
            await self.request(`${CONTENT}/files/upload_session/append_v2`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ cursor: { session_id: session, offset }, close: false }) }, body: chunk });
          }
          offset += chunk.length;
        }
        await self.request(`${CONTENT}/files/upload_session/finish`, {
          method: 'POST',
          headers: { 'content-type': 'application/octet-stream', 'dropbox-api-arg': arg({ cursor: { session_id: session, offset }, commit: { path: full(path), mode: 'overwrite', mute: true } }) },
        });
      },
      async remove(path) {
        await self.rpc('files/delete_v2', { path: full(path) }, [409]); // already gone is fine
      },
    };
  }
}
