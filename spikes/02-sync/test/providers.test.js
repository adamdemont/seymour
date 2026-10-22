// The Dropbox, Google Drive and OneDrive adapters, run against small imitations of each
// provider's API (only the parts Seymour uses, as documented). This checks the adapters'
// own logic: paths, paging, uploads in pieces, "already exists" and "not found" answers,
// and two devices syncing a library through each one. It can't prove the real services
// behave as documented; the test page does that on real devices.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, random } from './harness.js';
import { Replica } from '../engine/replica.js';
import { Syncer } from '../engine/syncer.js';
import { createLibrary, readLibrary } from '../engine/library.js';
import { DropboxCloud, SIZES as DROPBOX } from '../cloud/dropbox.js';
import { GoogleCloud, SIZES as GOOGLE } from '../cloud/google.js';
import { OneDriveCloud, SIZES as ONEDRIVE } from '../cloud/onedrive.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const bytesOf = async (body) => new Uint8Array(body ? await new Response(body).arrayBuffer() : new ArrayBuffer(0));
const tokens = { get: async () => 'test-token' };
const PAGE = 3; // small pages, so paging is exercised

/* -------------------------------------------------------------- Dropbox */

function fakeDropbox() {
  const files = new Map(); // lower-case path -> { name, bytes }
  const sessions = new Map();
  const folderOf = (p) => p.slice(0, p.lastIndexOf('/'));
  const listing = (path) => {
    const base = path.toLowerCase();
    const entries = new Map();
    for (const [p, f] of files) {
      if (!p.startsWith(`${base}/`)) continue;
      const rest = p.slice(base.length + 1);
      if (!rest.includes('/')) entries.set(p, { '.tag': 'file', name: f.name, path_lower: p, size: f.bytes.length });
      else {
        const folder = rest.split('/')[0];
        const display = f.display.split('/')[base.split('/').length]; // the folder's name as typed
        entries.set(`${base}/${folder}`, { '.tag': 'folder', name: display, path_lower: `${base}/${folder}` });
      }
    }
    return [...entries.values()];
  };
  const pages = new Map();
  return async (url, init = {}) => {
    const h = new Headers(init.headers);
    assert.equal(h.get('authorization'), 'Bearer test-token');
    const argHeader = h.get('dropbox-api-arg');
    if (argHeader) assert.ok(/^[\x00-\x7f]*$/.test(argHeader), 'Dropbox-API-Arg must be ASCII');
    const arg = argHeader ? JSON.parse(argHeader) : null;
    const body = url.includes('content.dropboxapi.com') ? null : JSON.parse(init.body);
    const route = new URL(url).pathname.replace('/2/', '');
    switch (route) {
      case 'users/get_current_account': return json({ name: { display_name: 'Test Person' }, email: 'test@example.com' });
      case 'files/list_folder': {
        const all = body.path === '' ? listing('') : listing(body.path);
        if (body.path && !all.length && ![...files.keys()].some((p) => p.startsWith(`${body.path.toLowerCase()}/`))) return json({ error_summary: 'path/not_found/' }, 409);
        const cursor = `c${pages.size}`;
        pages.set(cursor, all.slice(PAGE));
        return json({ entries: all.slice(0, PAGE), has_more: all.length > PAGE, cursor });
      }
      case 'files/list_folder/continue': {
        const rest = pages.get(body.cursor);
        const cursor = `${body.cursor}+`;
        pages.set(cursor, rest.slice(PAGE));
        return json({ entries: rest.slice(0, PAGE), has_more: rest.length > PAGE, cursor });
      }
      case 'files/get_metadata': return files.has(body.path.toLowerCase()) ? json({ '.tag': 'file' }) : json({ error_summary: 'path/not_found/' }, 409);
      case 'files/delete_v2': return files.delete(body.path.toLowerCase()) ? json({}) : json({ error_summary: 'path_lookup/not_found/' }, 409);
      case 'files/download': {
        const f = files.get(arg.path.toLowerCase());
        return f ? new Response(f.bytes) : json({ error_summary: 'path/not_found/' }, 409);
      }
      case 'files/upload': {
        const p = arg.path.toLowerCase();
        if (arg.mode === 'add' && files.has(p)) return json({ error_summary: 'path/conflict/file/' }, 409);
        files.set(p, { name: arg.path.split('/').pop(), display: arg.path, bytes: await bytesOf(init.body) });
        return json({ name: arg.path.split('/').pop() });
      }
      case 'files/upload_session/start': { const id = `s${sessions.size}`; sessions.set(id, [await bytesOf(init.body)]); return json({ session_id: id }); }
      case 'files/upload_session/append_v2': {
        const parts = sessions.get(arg.cursor.session_id);
        assert.equal(arg.cursor.offset, parts.reduce((n, p) => n + p.length, 0), 'append offset');
        parts.push(await bytesOf(init.body));
        return json(null);
      }
      case 'files/upload_session/finish': {
        const parts = sessions.get(arg.cursor.session_id);
        const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
        let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
        assert.equal(arg.cursor.offset, all.length, 'finish offset');
        files.set(arg.commit.path.toLowerCase(), { name: arg.commit.path.split('/').pop(), display: arg.commit.path, bytes: all });
        return json({});
      }
      default: throw new Error(`fake Dropbox: no route ${route} (${folderOf(route)})`);
    }
  };
}

/* ------------------------------------------------------------- OneDrive */

function fakeOneDrive() {
  const files = new Map(); // path under approot -> bytes
  const sessions = new Map();
  const APPROOT = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
  const children = (path) => {
    const base = path ? `${path}/` : '';
    const out = new Map();
    for (const [p, b] of files) {
      if (!p.startsWith(base)) continue;
      const rest = p.slice(base.length);
      if (!rest.includes('/')) out.set(rest, { name: rest, size: b.length, file: {} });
      else out.set(rest.split('/')[0], { name: rest.split('/')[0], folder: {} });
    }
    return [...out.values()];
  };
  const pageOf = (items, start, url) => json({ value: items.slice(start, start + PAGE), ...(items.length > start + PAGE ? { '@odata.nextLink': `${url.split('&skip=')[0]}&skip=${start + PAGE}` } : {}) });
  return async (url, init = {}) => {
    const h = new Headers(init.headers);
    const method = init.method || 'GET';
    if (url.startsWith('https://upload.fake/')) {
      assert.equal(h.get('authorization'), null, 'OneDrive upload addresses must not get the sign-in token');
      const s = sessions.get(url);
      const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(h.get('content-range')).map(Number);
      assert.equal(start, s.received.length, 'chunks in order');
      const chunk = await bytesOf(init.body);
      assert.equal(chunk.length, end - start + 1);
      if (end + 1 < total) assert.equal(chunk.length % (320 * 1024), 0, 'OneDrive chunks must be multiples of 320 KiB');
      const joined = new Uint8Array(s.received.length + chunk.length); joined.set(s.received); joined.set(chunk, s.received.length); s.received = joined;
      if (end + 1 === total) { files.set(s.path, s.received); return json({ id: 'x' }, 201); }
      return json({ nextExpectedRanges: [`${end + 1}-`] }, 202);
    }
    assert.equal(h.get('authorization'), 'Bearer test-token');
    const u = new URL(url);
    if (url.startsWith('https://graph.microsoft.com/v1.0/me?')) return json({ displayName: 'Test Person', mail: 'test@example.com' });
    const skip = Number(u.searchParams.get('skip') || 0);
    if (url.startsWith(`${APPROOT}/children`)) return pageOf(children(''), skip, url);
    // Items are addressed as approot:/<path> (an item) or approot:/<path>:/<action>.
    const tail = decodeURIComponent(u.pathname.slice(u.pathname.indexOf('approot:') + 'approot:'.length));
    const at = /^\/(.+?)(?::(\/[a-zA-Z]+)?)?$/.exec(tail);
    assert.ok(at, `fake OneDrive: unexpected address ${url}`);
    const path = at[1];
    const action = at[2] || '';
    if (action === '/children') {
      const items = children(path);
      if (!items.length && ![...files.keys()].some((p) => p.startsWith(`${path}/`))) return json({ error: { code: 'itemNotFound' } }, 404);
      return pageOf(items, skip, url);
    }
    if (action === '/content' && method === 'GET') return files.has(path) ? new Response(files.get(path)) : json({ error: { code: 'itemNotFound' } }, 404);
    if (action === '/content' && method === 'PUT') {
      if (u.searchParams.get('@microsoft.graph.conflictBehavior') === 'fail' && files.has(path)) return json({ error: { code: 'nameAlreadyExists' } }, 409);
      files.set(path, await bytesOf(init.body));
      return json({ id: 'x' }, 201);
    }
    if (action === '/createUploadSession') {
      const behavior = JSON.parse(init.body).item['@microsoft.graph.conflictBehavior'];
      if (behavior === 'fail' && files.has(path)) return json({ error: { code: 'nameAlreadyExists' } }, 409);
      const uploadUrl = `https://upload.fake/${sessions.size}`;
      sessions.set(uploadUrl, { path, received: new Uint8Array(0) });
      return json({ uploadUrl });
    }
    if (action === '' && method === 'DELETE') return files.delete(path) ? new Response(null, { status: 204 }) : json({ error: { code: 'itemNotFound' } }, 404);
    if (action === '' && method === 'GET') return files.has(path) ? json({ name: path.split('/').pop() }) : json({ error: { code: 'itemNotFound' } }, 404);
    throw new Error(`fake OneDrive: no route ${method} ${url}`);
  };
}

/* --------------------------------------------------------- Google Drive */

function fakeGoogle() {
  const items = new Map(); // id -> { id, name, mimeType, parents, appProperties, bytes, createdTime }
  let n = 0;
  const sessions = new Map();
  const add = (meta, bytes = null) => { const id = `id${++n}`; items.set(id, { id, createdTime: new Date(1e12 + n).toISOString(), appProperties: {}, ...meta, bytes }); return id; };
  const CLAUSE = /'([^']+)' in parents|mimeType = '([^']+)'|name = '((?:[^'\\]|\\.)*)'|appProperties has \{ key='([^']+)' and value='([^']+)' \}|trashed = false/g;
  const matches = (item, q) => {
    const clauses = [...q.matchAll(CLAUSE)];
    assert.equal(q.replace(CLAUSE, '').replace(/\band\b/g, '').trim(), '', `fake Drive: can't read query ${q}`);
    return clauses.every(([, parent, mime, name, key, value]) => {
      if (parent) return item.parents?.includes(parent);
      if (mime) return item.mimeType === mime;
      if (name !== undefined) return item.name === name.replace(/\\(.)/g, '$1');
      if (key) return item.appProperties?.[key] === value;
      return true; // trashed = false
    });
  };
  const find = (bytes, needle, from = 0) => {
    outer: for (let i = from; i <= bytes.length - needle.length; i += 1) {
      for (let j = 0; j < needle.length; j += 1) if (bytes[i + j] !== needle[j]) continue outer;
      return i;
    }
    return -1;
  };
  const parseMultipart = (bytes, boundary) => {
    const metaStart = find(bytes, enc.encode('\r\n\r\n')) + 4;
    const metaEnd = find(bytes, enc.encode(`\r\n--${boundary}`), metaStart);
    const meta = JSON.parse(dec.decode(bytes.slice(metaStart, metaEnd)));
    const dataStart = find(bytes, enc.encode('\r\n\r\n'), metaEnd) + 4;
    const dataEnd = bytes.length - enc.encode(`\r\n--${boundary}--`).length;
    return { meta, data: bytes.slice(dataStart, dataEnd) };
  };
  return async (url, init = {}) => {
    const h = new Headers(init.headers);
    const method = init.method || 'GET';
    const u = new URL(url);
    if (u.hostname === 'upload.fake') {
      const s = sessions.get(url);
      const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(h.get('content-range')).map(Number);
      const chunk = await bytesOf(init.body);
      assert.equal(start, s.received.length);
      if (end + 1 < total) assert.equal(chunk.length % (256 * 1024), 0, 'Drive chunks must be multiples of 256 KiB');
      const joined = new Uint8Array(s.received.length + chunk.length); joined.set(s.received); joined.set(chunk, s.received.length); s.received = joined;
      if (end + 1 < total) return new Response(null, { status: 308 });
      const id = s.id || add(s.meta, s.received);
      items.get(id).bytes = s.received;
      return json({ id });
    }
    assert.equal(h.get('authorization'), 'Bearer test-token');
    if (u.pathname === '/drive/v3/about') return json({ user: { displayName: 'Test Person', emailAddress: 'test@example.com' } });
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      const q = u.searchParams.get('q');
      const all = [...items.values()].filter((i) => matches(i, q));
      const start = Number(u.searchParams.get('pageToken') || 0);
      return json({ files: all.slice(start, start + PAGE).map(({ bytes, ...meta }) => ({ ...meta, size: bytes ? String(bytes.length) : undefined })), ...(all.length > start + PAGE ? { nextPageToken: String(start + PAGE) } : {}) });
    }
    if (u.pathname === '/drive/v3/files' && method === 'POST') return json({ id: add(JSON.parse(init.body)) });
    let m;
    if ((m = /^\/drive\/v3\/files\/(\w+)$/.exec(u.pathname))) {
      const item = items.get(m[1]);
      if (!item) return json({ error: { code: 404 } }, 404);
      if (method === 'DELETE') { items.delete(m[1]); return new Response(null, { status: 204 }); }
      assert.equal(u.searchParams.get('alt'), 'media');
      return new Response(item.bytes);
    }
    if (u.pathname === '/upload/drive/v3/files' && u.searchParams.get('uploadType') === 'multipart') {
      const boundary = /boundary=(.+)$/.exec(h.get('content-type'))[1];
      const { meta, data } = parseMultipart(await bytesOf(init.body), boundary);
      return json({ id: add(meta, data) });
    }
    if ((m = /^\/upload\/drive\/v3\/files\/(\w+)$/.exec(u.pathname)) && u.searchParams.get('uploadType') === 'media') {
      items.get(m[1]).bytes = await bytesOf(init.body);
      return json({ id: m[1] });
    }
    if (u.searchParams.get('uploadType') === 'resumable') {
      const session = `https://upload.fake/${sessions.size}`;
      m = /^\/upload\/drive\/v3\/files\/(\w+)$/.exec(u.pathname);
      sessions.set(session, { id: m?.[1], meta: m ? null : JSON.parse(init.body), received: new Uint8Array(0) });
      return new Response(null, { status: 200, headers: { location: session } });
    }
    throw new Error(`fake Drive: no route ${method} ${url}`);
  };
}

/* ---------------------------------------------------------------- tests */

async function exercise(t, makeCloud, sizes, small) {
  const saved = { ...sizes };
  Object.assign(sizes, small); // force uploads in pieces
  try {
    const provider = makeCloud();
    assert.equal((await provider.account()).email, 'test@example.com');
    assert.deepEqual(await provider.listLibraries(), []);
    const cloud = provider.library('Personal');
    const { info, key } = await createLibrary(cloud, { name: 'Personal', passphrase: 'correct horse battery', kdf: { name: 'pbkdf2-sha256', iterations: 1000 } });
    await assert.rejects(createLibrary(cloud, { name: 'Personal' }), { name: 'LibraryExists' });
    assert.deepEqual((await provider.listLibraries()).map((l) => l.name), ['Personal']);
    assert.equal((await readLibrary(cloud)).id, info.id);

    const time = { now: 1_800_000_000_000 };
    const device = async (id) => new Syncer({ replica: new Replica(await openDb(), { deviceId: id, now: () => time.now }), cloud: provider.library('Personal'), libraryId: info.id, key });
    const a = await device('aaaaaaaaaaaa');
    const b = await device('bbbbbbbbbbbb');
    const rand = random(7);
    // Enough changes for several log files, and posts big enough that snapshots go up in pieces.
    a.replica.batch(({ put }) => {
      for (let i = 0; i < 12_000; i += 1) put('posts', `p${i}`, { feed: 'f', title: `Post ${i}`, author: 'A', link: `https://x/${i}`, published_at: i, content: rand.id(60), is_read: 0, is_favorite: 0 });
    });
    await a.sync();
    await a.writeDeviceInfo();
    const snap = await a.writeSnapshot();
    assert.ok(snap.bytes > small[Object.keys(small)[0]], 'the snapshot should be big enough to upload in pieces');
    await b.bootstrap();
    await b.writeDeviceInfo();
    b.replica.set('posts', 'p5', { is_read: 1 });
    await b.sync(); await a.sync();
    assert.equal(a.replica.row('posts', 'p5').is_read, 1);
    assert.deepEqual(b.replica.dump(), a.replica.dump());
    assert.equal((await a.readDevicesInfo()).length, 2);
    // Overwriting, removing, and missing files.
    await a.writeDeviceInfo();
    const files = await cloud.list();
    assert.ok(files.some((f) => f.path.startsWith('logs/')) && files.some((f) => f.path.startsWith('snapshots/')) && files.some((f) => f.path.startsWith('devices/')));
    await cloud.remove('logs/does-not-exist.seylog');
    await assert.rejects(cloud.read('logs/does-not-exist.seylog'));
    t.diagnostic(`${files.length} files, snapshot ${snap.bytes.toLocaleString()} bytes`);
  } finally {
    Object.assign(sizes, saved);
  }
}

const withFetch = async (fake, fn) => {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try { await fn(); } finally { globalThis.fetch = real; }
};

test('Dropbox adapter', (t) => withFetch(fakeDropbox(), () => exercise(t, () => new DropboxCloud({ tokens }), DROPBOX, { SINGLE_UPLOAD_MAX: 200 * 1024, SESSION_CHUNK: 64 * 1024 })));
test('OneDrive adapter', (t) => withFetch(fakeOneDrive(), () => exercise(t, () => new OneDriveCloud({ tokens }), ONEDRIVE, { SIMPLE_MAX: 200 * 1024, SESSION_CHUNK: 320 * 1024 })));
test('Google Drive adapter', (t) => withFetch(fakeGoogle(), () => exercise(t, () => new GoogleCloud({ tokens }), GOOGLE, { SIMPLE_MAX: 200 * 1024, RESUMABLE_CHUNK: 256 * 1024 })));
