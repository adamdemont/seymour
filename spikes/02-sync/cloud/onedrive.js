// OneDrive: Seymour's files live in Apps/Seymour (OneDrive's "app folder"), the only
// folder it can see. Each library is a folder there: Apps/Seymour/<library>/...

import { makeRequester, CloudError, concat, rechunk } from './http.js';

// Upload sizes (exported so tests can use small ones).
export const SIZES = {
  SIMPLE_MAX: 4 * 1024 * 1024,
  SESSION_CHUNK: 10 * 1024 * 1024, // must be a multiple of 320 KiB
};

const GRAPH = 'https://graph.microsoft.com/v1.0';
const APPROOT = `${GRAPH}/me/drive/special/approot`;

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

export class OneDriveCloud {
  constructor({ tokens, stats }) {
    this.request = makeRequester({ provider: 'OneDrive', tokens, stats });
    this.label = 'OneDrive';
    this.where = 'Apps/Seymour in OneDrive';
  }

  async json(url, init = {}, opts = {}) {
    const res = await this.request(url, init, opts);
    if (res.status === 204 || res.status === 404) return res.status === 404 ? undefined : null;
    return res.json();
  }

  async account() {
    const me = await this.json(`${GRAPH}/me?$select=displayName,userPrincipalName,mail`);
    return { name: me.displayName, email: me.mail || me.userPrincipalName };
  }

  async children(path) {
    const out = [];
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
    const out = [];
    for (const f of (await this.children('')).filter((x) => x.folder)) {
      const meta = await this.json(`${APPROOT}:/${encodePath(`${f.name}/library.json`)}`, {}, { ok: [404] });
      if (meta) out.push({ name: f.name });
    }
    return out;
  }

  library(name) {
    const self = this;
    const at = (path) => `${APPROOT}:/${encodePath(`${name}/${path}`)}:`;
    return {
      async list() {
        // The three folders at once.
        const folders = ['devices', 'logs', 'snapshots'];
        const lists = await Promise.all(folders.map((folder) => self.children(`${name}/${folder}`)));
        return lists.flatMap((items, i) => items.filter((f) => f.file).map((f) => ({ path: `${folders[i]}/${f.name}`, size: f.size })));
      },
      async exists(path) { return Boolean(await self.json(at(path), {}, { ok: [404] })); },
      async read(path) {
        // OneDrive answers with a redirect to a short-lived download address.
        const res = await self.request(`${at(path)}/content`, {}, { ok: [404] });
        if (res.status === 404) throw new CloudError(`${path} not found`, { status: 404, provider: 'OneDrive' });
        return new Uint8Array(await res.arrayBuffer());
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        if (bytes.length > SIZES.SIMPLE_MAX) return this.writePieces(path, [bytes], bytes.length, { ifAbsent });
        const res = await self.request(`${at(path)}/content?@microsoft.graph.conflictBehavior=${ifAbsent ? 'fail' : 'replace'}`, {
          method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: bytes,
        }, { ok: [409] });
        if (res.status === 409) { const e = new Error(`${path} already exists`); e.name = 'Conflict'; throw e; }
      },
      async writePieces(path, pieces, size, { ifAbsent = false } = {}) {
        if (size <= SIZES.SIMPLE_MAX) return this.write(path, concat(pieces, size), { ifAbsent });
        const session = await self.json(`${at(path)}/createUploadSession`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': ifAbsent ? 'fail' : 'replace' } }),
        });
        let offset = 0;
        for (const chunk of rechunk(pieces, SIZES.SESSION_CHUNK)) {
          const end = offset + chunk.length - 1;
          // The upload address carries its own permission; sending the sign-in token is refused.
          await self.request(session.uploadUrl, { method: 'PUT', headers: { 'content-range': `bytes ${offset}-${end}/${size}` }, body: chunk }, { auth: false });
          offset = end + 1;
        }
      },
      async remove(path) {
        await self.request(at(path), { method: 'DELETE' }, { ok: [404] });
      },
    };
  }
}
