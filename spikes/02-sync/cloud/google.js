// Google Drive: Seymour can only see files it created (the drive.file permission), so it
// creates a "Seymour" folder in the place the person picks (My Drive by default) and
// keeps every library inside it. Drive finds things by id, not by path, so this adapter
// keeps a map of folder ids, and tags everything it makes so another device can find
// the Seymour folder even after the person moves it.

import { makeRequester, CloudError, concat, rechunk } from './http.js';

// Upload sizes (exported so tests can use small ones).
export const SIZES = {
  SIMPLE_MAX: 5 * 1024 * 1024,
  RESUMABLE_CHUNK: 8 * 1024 * 1024, // must be a multiple of 256 KiB
};

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export class GoogleCloud {
  constructor({ tokens, stats }) {
    this.request = makeRequester({ provider: 'Google Drive', tokens, stats });
    this.label = 'Google Drive';
    this.where = 'Seymour folder in Google Drive';
    this.ids = new Map(); // path ('' = the Seymour folder) -> id
  }

  async json(url, init = {}, opts = {}) {
    const res = await this.request(url, init, opts);
    return res.status === 204 ? null : res.json();
  }

  async find(query, fields = 'files(id,name,size,mimeType,parents,createdTime)') {
    const out = [];
    let pageToken = '';
    do {
      const url = new URL(`${API}/files`);
      url.searchParams.set('q', `${query} and trashed = false`);
      url.searchParams.set('fields', `nextPageToken,${fields}`);
      url.searchParams.set('pageSize', '1000');
      url.searchParams.set('spaces', 'drive');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const data = await this.json(url);
      out.push(...data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);
    return out;
  }

  async account() {
    const data = await this.json(`${API}/about?fields=user(displayName,emailAddress)`);
    return { name: data.user?.displayName, email: data.user?.emailAddress };
  }

  async createFolder(name, parent, appProperties) {
    const data = await this.json(`${API}/files?fields=id`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent], appProperties }),
    });
    return data.id;
  }

  // The Seymour folder: the one this app made before (wherever it is now), or a new one
  // inside `parentId` (a folder the person picked, or My Drive).
  async root({ parentId = 'root', create = true } = {}) {
    if (this.ids.has('')) return this.ids.get('');
    const found = await this.find(`mimeType = '${FOLDER}' and appProperties has { key='seymour' and value='root' }`);
    found.sort((a, b) => (a.createdTime < b.createdTime ? -1 : 1));
    let id = found[0]?.id;
    if (!id && create) id = await this.createFolder('Seymour', parentId, { seymour: 'root' });
    if (id) this.ids.set('', id);
    return id;
  }

  async folder(path, create = true) {
    if (this.ids.has(path)) return this.ids.get(path);
    const parts = path.split('/');
    const name = parts.pop();
    const parent = parts.length ? await this.folder(parts.join('/'), create) : await this.root({ create });
    if (!parent) return null;
    const found = await this.find(`'${parent}' in parents and mimeType = '${FOLDER}' and name = '${q(name)}'`);
    let id = found[0]?.id;
    if (!id && create) id = await this.createFolder(name, parent, { seymour: 'folder' });
    if (id) this.ids.set(path, id);
    return id;
  }

  async listLibraries() {
    const root = await this.root({ create: false });
    if (!root) return [];
    const out = [];
    for (const f of await this.find(`'${root}' in parents and mimeType = '${FOLDER}'`)) {
      if ((await this.find(`'${f.id}' in parents and name = 'library.json'`, 'files(id)')).length) out.push({ name: f.name });
      this.ids.set(f.name, f.id);
    }
    return out;
  }

  library(name) {
    const self = this;
    const files = new Map(); // path -> id, from the last listing or write
    const locate = async (path) => {
      if (files.has(path)) return files.get(path);
      const parts = path.split('/');
      const fileName = parts.pop();
      const parent = await self.folder([name, ...parts].join('/'), false);
      if (!parent) return null;
      const found = await self.find(`'${parent}' in parents and name = '${q(fileName)}'`, 'files(id,createdTime)');
      found.sort((a, b) => (a.createdTime < b.createdTime ? -1 : 1));
      if (found[0]) files.set(path, found[0].id);
      return found[0]?.id ?? null;
    };
    const metadataFor = async (path) => {
      const parts = path.split('/');
      const fileName = parts.pop();
      return { name: fileName, parents: [await self.folder([name, ...parts].join('/'))], appProperties: { seymour: 'file' } };
    };
    return {
      async list() {
        // The three folders at once.
        const folders = ['devices', 'logs', 'snapshots'];
        const lists = await Promise.all(folders.map(async (folder) => {
          const id = await self.folder(`${name}/${folder}`, false);
          return id ? self.find(`'${id}' in parents`, 'files(id,name,size)') : [];
        }));
        return lists.flatMap((items, i) => items.map((f) => {
          const path = `${folders[i]}/${f.name}`;
          files.set(path, f.id);
          return { path, size: Number(f.size || 0) };
        }));
      },
      async exists(path) { return Boolean(await locate(path)); },
      async read(path) {
        const id = await locate(path);
        if (!id) throw new CloudError(`${path} not found`, { status: 404, provider: 'Google Drive' });
        const res = await self.request(`${API}/files/${id}?alt=media`, {}, { ok: [404] });
        if (res.status === 404) { files.delete(path); throw new CloudError(`${path} not found`, { status: 404, provider: 'Google Drive' }); }
        return new Uint8Array(await res.arrayBuffer());
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        // Only this device writes its own files, so a lookup before writing is enough.
        const existing = await locate(path);
        if (existing && ifAbsent) { const e = new Error(`${path} already exists`); e.name = 'Conflict'; throw e; }
        if (bytes.length > SIZES.SIMPLE_MAX) return this.writePieces(path, [bytes], bytes.length);
        if (existing) {
          await self.request(`${UPLOAD}/files/${existing}?uploadType=media`, { method: 'PATCH', headers: { 'content-type': 'application/octet-stream' }, body: bytes });
          return;
        }
        const boundary = `seymour${crypto.getRandomValues(new Uint32Array(2)).join('')}`;
        const head = new TextEncoder().encode(`--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(await metadataFor(path))}\r\n--${boundary}\r\ncontent-type: application/octet-stream\r\n\r\n`);
        const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
        const data = await self.json(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
          method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body: concat([head, bytes, tail]),
        });
        files.set(path, data.id);
      },
      async writePieces(path, pieces, size) {
        if (size <= SIZES.SIMPLE_MAX) return this.write(path, concat(pieces, size));
        const existing = await locate(path);
        const start = await self.request(existing ? `${UPLOAD}/files/${existing}?uploadType=resumable` : `${UPLOAD}/files?uploadType=resumable&fields=id`, {
          method: existing ? 'PATCH' : 'POST',
          headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'application/octet-stream', 'x-upload-content-length': String(size) },
          body: JSON.stringify(existing ? {} : await metadataFor(path)),
        });
        const session = start.headers.get('location');
        if (!session) throw new CloudError('Google Drive did not start the upload (no session address)', { provider: 'Google Drive' });
        let offset = 0;
        for (const chunk of rechunk(pieces, SIZES.RESUMABLE_CHUNK)) {
          const end = offset + chunk.length - 1;
          const res = await self.request(session, { method: 'PUT', headers: { 'content-range': `bytes ${offset}-${end}/${size}` }, body: chunk }, { auth: false, ok: [308] });
          offset = end + 1;
          if (res.status !== 308) { const data = await res.json(); files.set(path, data.id); }
        }
      },
      async remove(path) {
        const id = await locate(path);
        if (!id) return;
        await self.request(`${API}/files/${id}`, { method: 'DELETE' }, { ok: [404] });
        files.delete(path);
      },
    };
  }
}

// Main thread only: lets the person pick where the Seymour folder goes, using Google's
// own folder picker.
export async function pickFolder({ accessToken, apiKey, appId }) {
  if (!globalThis.google?.picker) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.onload = () => globalThis.gapi.load('picker', { callback: resolve, onerror: reject });
      s.onerror = () => reject(new Error("Couldn't load Google's folder picker."));
      document.head.append(s);
    });
  }
  const { picker } = globalThis.google;
  return new Promise((resolve) => {
    const view = new picker.DocsView(picker.ViewId.FOLDERS).setSelectFolderEnabled(true).setIncludeFolders(true).setMimeTypes(FOLDER);
    new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(accessToken)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setTitle('Choose where to put the Seymour folder')
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED) resolve({ id: data.docs[0].id, name: data.docs[0].name });
        else if (data.action === picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}
