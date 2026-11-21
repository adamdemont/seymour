// Small imitations of the parts of Google Drive, Dropbox, Microsoft Graph and Box that
// Seymour uses, as each documents them, for the tests: sync/cloud/providers.test.js runs
// the places against them, and app/app.test.js answers the app's requests with them in
// Chromium. Like spike 2's (spikes/02-sync/test/providers.test.js), they check the
// adapters' own logic; they can't prove the real services behave as documented.
//
// Each can be made to misbehave the way the real ones do: refuse a token (401), ask Seymour
// to slow down (429 with Retry-After), fail (5xx) before or after doing the work, drop the
// connection, run out of space, list new files late, and show a file still on its way.
// A token server stands in for the providers' sign-in and for Seymour's relay.

import { createHash } from 'node:crypto';

const enc = new TextEncoder();
const dec = new TextDecoder();
const PAGE = 3; // small pages, so paging is exercised
const json = (body, status = 200, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const sha1 = (bytes) => createHash('sha1').update(bytes).digest();
const join = (a, b) => { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; };

async function bodyOf(init) {
  if (init.body == null) return { bytes: new Uint8Array(0), type: '' };
  const r = new Response(init.body);
  return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get('content-type') || '' };
}

/**
 * What every fake shares: which tokens it accepts, the trouble it's been told to make, a
 * clock for late listings, and a record of requests.
 */
class Fake {
  constructor(hosts) {
    this.hosts = new Set(hosts);
    this.tokens = new Set(['token-1']);
    this.troubles = [];
    this.full = false; // storage full: uploads are refused
    this.lag = 0; // a new file shows in listings this many ticks late
    this.time = 0;
    this.log = [];
  }

  /**
   * Trouble for the next `times` requests that match: 'busy' (a 503 before doing
   * anything), 'lost' (the work is done, then the connection drops), 'network' (it drops
   * first), 'rate' (429 with Retry-After: seconds). A new file shows in listings `lag`
   * ticks of `time` after it's written.
   */
  trouble(match, kind, { times = 1, seconds = 3 } = {}) { this.troubles.push({ match, kind, times, seconds }); return this; }

  async fetch(url, init = {}) {
    const u = new URL(url);
    const method = (init.method || 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    const { bytes, type } = await bodyOf(init);
    const req = { url: u, href: u.href, method, headers, bytes, type, text: () => dec.decode(bytes), json: () => JSON.parse(dec.decode(bytes) || 'null') };
    this.log.push(`${method} ${u.hostname}${u.pathname}`);
    const t = this.troubles.find((x) => x.times > 0 && x.match(req));
    if (t) {
      t.times -= 1;
      if (t.kind === 'network') throw new TypeError('fetch failed');
      if (t.kind === 'busy') return json({ error: 'busy' }, 503);
      if (t.kind === 'rate') return json({ error: 'slow down' }, 429, { 'retry-after': String(t.seconds) });
    }
    if (this.needsToken(req)) {
      const token = (headers.get('authorization') || '').replace(/^Bearer /, '');
      if (!this.tokens.has(token)) return this.unauthorized();
    }
    const res = await this.handle(req);
    if (t?.kind === 'lost') throw new TypeError('the connection dropped after the request arrived');
    return res;
  }

  needsToken() { return true; }
  visible(f) { return f.visibleAt <= this.time; }
  later() { return this.time + this.lag; }
}

/* ------------------------------------------------------------------ Google Drive */

export class FakeGoogleDrive extends Fake {
  constructor() {
    super(['www.googleapis.com']);
    this.items = new Map(); // id -> { id, name, mimeType, parents, appProperties, bytes, createdTime, visibleAt }
    this.n = 0;
    this.sessions = new Map();
  }

  add(meta, bytes = null) {
    const id = `id${(this.n += 1)}`;
    // Only files list late; a folder shows at once.
    this.items.set(id, { id, createdTime: new Date(1e12 + this.n * 1000).toISOString(), appProperties: {}, parents: [], ...meta, bytes, visibleAt: bytes ? this.later() : this.time });
    return id;
  }

  /** Puts a file straight into a library's folder (path from the Seymour folder), as another device's upload would. */
  putFile(path, bytes) {
    const parts = path.split('/');
    const name = parts.pop();
    const parent = this.file(parts.join('/'));
    const old = [...this.items.values()].find((i) => i.parents.includes(parent.id) && i.name === name);
    if (old) old.bytes = bytes; else this.items.set(`id${(this.n += 1)}`, { id: `id${this.n}`, name, parents: [parent.id], appProperties: { seymour: 'file' }, bytes, createdTime: new Date(1e12 + this.n * 1000).toISOString(), visibleAt: this.time });
  }

  /** A library's file by path from the Seymour folder, or undefined. */
  file(path) {
    const parts = path.split('/');
    let parent = [...this.items.values()].find((i) => i.appProperties?.seymour === 'root')?.id;
    for (const [n, name] of parts.entries()) {
      const found = [...this.items.values()].filter((i) => i.parents.includes(parent) && i.name === name).sort((a, b) => a.createdTime.localeCompare(b.createdTime))[0];
      if (!found) return undefined;
      if (n === parts.length - 1) return found;
      parent = found.id;
    }
    return undefined;
  }

  needsToken(req) { return !req.url.searchParams.has('upload_id'); }
  unauthorized() { return json({ error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } }, 401); }
  quota() { return json({ error: { code: 403, message: "The user's Drive storage quota has been exceeded.", errors: [{ domain: 'usageLimits', reason: 'storageQuotaExceeded' }] } }, 403); }

  static CLAUSE = /'([^']+)' in parents|mimeType = '([^']+)'|name = '((?:[^'\\]|\\.)*)'|appProperties has \{ key='([^']+)' and value='([^']+)' \}|trashed = false/g;
  matches(item, q) {
    const clauses = [...q.matchAll(FakeGoogleDrive.CLAUSE)];
    if (q.replace(FakeGoogleDrive.CLAUSE, '').replace(/\band\b/g, '').trim()) throw new Error(`fake Drive: can't read the query ${q}`);
    return clauses.every(([, parent, mime, name, key, value]) => {
      if (parent) return item.parents.includes(parent === 'root' ? 'root' : parent);
      if (mime) return item.mimeType === mime;
      if (name !== undefined) return item.name === name.replace(/\\(.)/g, '$1');
      if (key) return item.appProperties?.[key] === value;
      return true;
    });
  }

  parseMultipart(bytes, boundary) {
    const find = (needle, from = 0) => {
      outer: for (let i = from; i <= bytes.length - needle.length; i += 1) {
        for (let j = 0; j < needle.length; j += 1) if (bytes[i + j] !== needle[j]) continue outer;
        return i;
      }
      return -1;
    };
    const metaStart = find(enc.encode('\r\n\r\n')) + 4;
    const metaEnd = find(enc.encode(`\r\n--${boundary}`), metaStart);
    const meta = JSON.parse(dec.decode(bytes.slice(metaStart, metaEnd)));
    const dataStart = find(enc.encode('\r\n\r\n'), metaEnd) + 4;
    const dataEnd = bytes.length - enc.encode(`\r\n--${boundary}--`).length;
    return { meta, data: bytes.slice(dataStart, dataEnd) };
  }

  sessionAnswer(s) {
    if (s.done) return json({ id: s.done });
    return new Response(null, { status: 308, headers: s.received.length ? { range: `bytes=0-${s.received.length - 1}` } : {} });
  }

  async handle(req) {
    const { url: u, method } = req;
    if (u.searchParams.has('upload_id')) {
      const s = this.sessions.get(u.searchParams.get('upload_id'));
      if (!s) return json({ error: { code: 404 } }, 404);
      const range = req.headers.get('content-range');
      if (/^bytes \*\//.test(range)) return this.sessionAnswer(s);
      const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(range).map(Number);
      if (start > s.received.length) return json({ error: { code: 400, message: 'a gap in the upload' } }, 400);
      if (req.bytes.length !== end - start + 1) return json({ error: { code: 400, message: 'wrong length' } }, 400);
      if (end + 1 < total && (end + 1) % (256 * 1024)) return json({ error: { code: 400, message: 'chunks must be multiples of 256 KiB' } }, 400);
      s.received = join(s.received, req.bytes.subarray(s.received.length - start));
      if (s.received.length < total) return this.sessionAnswer(s);
      const id = s.id || this.add(s.meta, s.received);
      this.items.get(id).bytes = s.received;
      s.done = id;
      return this.sessionAnswer(s);
    }
    if (u.pathname === '/drive/v3/about') return json({ user: { displayName: 'Test Person', emailAddress: 'test@example.com' } });
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      const q = u.searchParams.get('q');
      const all = [...this.items.values()].filter((i) => this.visible(i) && this.matches(i, q));
      const start = Number(u.searchParams.get('pageToken') || 0);
      const page = all.slice(start, start + PAGE).map(({ bytes, visibleAt, ...meta }) => ({ ...meta, ...(bytes ? { size: String(bytes.length) } : {}) }));
      return json({ files: page, ...(all.length > start + PAGE ? { nextPageToken: String(start + PAGE) } : {}) });
    }
    if (u.pathname === '/drive/v3/files' && method === 'POST') {
      const meta = req.json();
      if (meta.parents.some((p) => p !== 'root' && !this.items.has(p))) return json({ error: { code: 404, message: 'File not found' } }, 404);
      return json({ id: this.add(meta) });
    }
    let m;
    if ((m = /^\/drive\/v3\/files\/(\w+)\/permissions$/.exec(u.pathname)) && method === 'POST') {
      const item = this.items.get(m[1]);
      if (!item) return json({ error: { code: 404, message: 'File not found' } }, 404);
      item.anyone = req.json().type === 'anyone';
      return json({ id: 'anyoneWithLink' });
    }
    if ((m = /^\/drive\/v3\/files\/(\w+)$/.exec(u.pathname))) {
      const item = this.items.get(m[1]);
      if (!item) return json({ error: { code: 404, message: 'File not found' } }, 404);
      if (method === 'DELETE') { this.items.delete(m[1]); return new Response(null, { status: 204 }); }
      if (u.searchParams.get('alt') !== 'media') throw new Error('fake Drive: only downloads');
      return new Response(item.bytes);
    }
    if (u.pathname === '/upload/drive/v3/files' && u.searchParams.get('uploadType') === 'multipart') {
      if (this.full) return this.quota();
      const { meta, data } = this.parseMultipart(req.bytes, /boundary=(.+)$/.exec(req.headers.get('content-type'))[1]);
      return json({ id: this.add(meta, data) });
    }
    if ((m = /^\/upload\/drive\/v3\/files\/(\w+)$/.exec(u.pathname)) && u.searchParams.get('uploadType') === 'media') {
      if (this.full) return this.quota();
      const item = this.items.get(m[1]);
      if (!item) return json({ error: { code: 404 } }, 404);
      item.bytes = req.bytes;
      return json({ id: m[1] });
    }
    if (u.searchParams.get('uploadType') === 'resumable') {
      if (this.full) return this.quota();
      m = /^\/upload\/drive\/v3\/files\/(\w+)$/.exec(u.pathname);
      const id = String(this.sessions.size + 1);
      this.sessions.set(id, { id: m?.[1], meta: m ? null : req.json(), received: new Uint8Array(0), done: null });
      return new Response(null, { status: 200, headers: { location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${id}` } });
    }
    throw new Error(`fake Drive: no route ${method} ${u.href}`);
  }
}

/* ------------------------------------------------------------------ Dropbox */

export class FakeDropbox extends Fake {
  constructor() {
    super(['api.dropboxapi.com', 'content.dropboxapi.com']);
    this.files = new Map(); // lower-case path -> { name, display, bytes, visibleAt }
    this.sessions = new Map();
    this.pages = new Map();
  }

  /** A library's file by path from Apps/Seymour. */
  file(path) { return this.files.get(`/${path}`.toLowerCase()); }
  putFile(path, bytes) { this.files.set(`/${path}`.toLowerCase(), { name: path.split('/').pop(), display: `/${path}`, bytes, visibleAt: this.time }); }

  needsToken(req) { return req.url.pathname !== '/oauth2/token'; }
  unauthorized() { return json({ error_summary: 'expired_access_token/', error: { '.tag': 'expired_access_token' } }, 401); }

  listing(path) {
    const base = path.toLowerCase();
    const entries = new Map();
    for (const [p, f] of this.files) {
      if (!p.startsWith(`${base}/`) || !this.visible(f)) continue;
      const rest = p.slice(base.length + 1);
      if (!rest.includes('/')) entries.set(p, { '.tag': 'file', name: f.name, path_lower: p, size: f.bytes.length });
      else {
        const folder = rest.split('/')[0];
        entries.set(`${base}/${folder}`, { '.tag': 'folder', name: f.display.split('/')[base.split('/').length], path_lower: `${base}/${folder}` });
      }
    }
    return [...entries.values()];
  }

  save(path, bytes, mode) {
    const p = path.toLowerCase();
    if (this.full) return json({ error_summary: 'path/insufficient_space/..', error: { '.tag': 'path', reason: { '.tag': 'insufficient_space' } } }, 409);
    if (mode === 'add' && this.files.has(p)) return json({ error_summary: 'path/conflict/file/..', error: { '.tag': 'path', reason: { '.tag': 'conflict' } } }, 409);
    const old = this.files.get(p);
    this.files.set(p, { name: path.split('/').pop(), display: path, bytes, visibleAt: old ? old.visibleAt : this.later(), ...(old?.link ? { link: old.link } : {}) }); // a shared link outlives writing the file again, as Dropbox's does
    return json({ name: path.split('/').pop(), size: bytes.length });
  }

  async handle(req) {
    const route = req.url.pathname.replace(/^\/2\//, '');
    if (req.url.pathname === '/oauth2/token') return this.tokenServer.dropbox(req);
    const argHeader = req.headers.get('dropbox-api-arg');
    if (argHeader && !/^[\x00-\x7f]*$/.test(argHeader)) throw new Error('fake Dropbox: Dropbox-API-Arg must be ASCII');
    const arg = argHeader ? JSON.parse(argHeader) : null;
    const body = req.url.hostname === 'content.dropboxapi.com' ? null : req.json();
    switch (route) {
      case 'users/get_current_account': return json({ name: { display_name: 'Test Person' }, email: 'test@example.com' });
      case 'auth/token/revoke': this.tokens.delete(req.headers.get('authorization').replace(/^Bearer /, '')); this.revoked = true; return json(null);
      case 'files/list_folder': {
        const all = this.listing(body.path);
        if (body.path && !all.length && ![...this.files.keys()].some((p) => p.startsWith(`${body.path.toLowerCase()}/`))) return json({ error_summary: 'path/not_found/' }, 409);
        const cursor = `c${this.pages.size}`;
        this.pages.set(cursor, all.slice(PAGE));
        return json({ entries: all.slice(0, PAGE), has_more: all.length > PAGE, cursor });
      }
      case 'files/list_folder/continue': {
        const rest = this.pages.get(body.cursor);
        const cursor = `${body.cursor}+`;
        this.pages.set(cursor, rest.slice(PAGE));
        return json({ entries: rest.slice(0, PAGE), has_more: rest.length > PAGE, cursor });
      }
      case 'files/get_metadata': {
        const f = this.files.get(body.path.toLowerCase());
        return f ? json({ '.tag': 'file', name: f.name, size: f.bytes.length }) : json({ error_summary: 'path/not_found/' }, 409);
      }
      case 'files/delete_v2': return this.files.delete(body.path.toLowerCase()) ? json({}) : json({ error_summary: 'path_lookup/not_found/' }, 409);
      case 'files/download': {
        const f = this.files.get(arg.path.toLowerCase());
        return f ? new Response(f.bytes) : json({ error_summary: 'path/not_found/' }, 409);
      }
      case 'files/upload': return this.save(arg.path, req.bytes, arg.mode);
      case 'files/upload_session/start': { const id = `s${this.sessions.size}`; this.sessions.set(id, { bytes: req.bytes, closed: false }); return json({ session_id: id }); }
      case 'files/upload_session/append_v2': {
        const s = this.sessions.get(arg.cursor.session_id);
        if (!s || s.closed) return json({ error_summary: 'not_found/', error: { '.tag': 'not_found' } }, 409);
        if (arg.cursor.offset !== s.bytes.length) return json({ error_summary: 'incorrect_offset/', error: { '.tag': 'incorrect_offset', correct_offset: s.bytes.length } }, 409);
        s.bytes = join(s.bytes, req.bytes);
        return json(null);
      }
      case 'files/upload_session/finish': {
        const s = this.sessions.get(arg.cursor.session_id);
        if (!s || s.closed) return json({ error_summary: 'lookup_failed/not_found/', error: { '.tag': 'lookup_failed', lookup_failed: { '.tag': 'not_found' } } }, 409);
        if (arg.cursor.offset !== s.bytes.length) return json({ error_summary: 'lookup_failed/incorrect_offset/', error: { '.tag': 'lookup_failed', lookup_failed: { '.tag': 'incorrect_offset', correct_offset: s.bytes.length } } }, 409);
        const res = this.save(arg.commit.path, s.bytes, arg.commit.mode);
        if (res.status === 200) s.closed = true;
        return res;
      }
      // Shared links (calendar feeds): refused without sharing.write, which a test takes away with noSharing.
      case 'sharing/create_shared_link_with_settings': {
        if (this.noSharing) return json({ error_summary: 'missing_scope/', error: { '.tag': 'missing_scope', required_scope: 'sharing.write' } }, 401);
        const f = this.files.get(body.path.toLowerCase());
        if (!f) return json({ error_summary: 'path/not_found/', error: { '.tag': 'path', path: { '.tag': 'not_found' } } }, 409);
        const url = `https://www.dropbox.com/scl/fi/${encodeURIComponent(f.name)}?rlkey=k${this.files.size}&dl=0`;
        if (f.link) return json({ error_summary: 'shared_link_already_exists/', error: { '.tag': 'shared_link_already_exists', shared_link_already_exists: { '.tag': 'metadata', metadata: { url: f.link } } } }, 409);
        f.link = url;
        return json({ url, name: f.name });
      }
      case 'sharing/list_shared_links': return json({ links: [...this.files.entries()].filter(([p, f]) => p === body.path.toLowerCase() && f.link).map(([, f]) => ({ url: f.link })) });
      default: throw new Error(`fake Dropbox: no route ${route}`);
    }
  }
}

/* ------------------------------------------------------------------ OneDrive */

const APPROOT = '/v1.0/me/drive/special/approot';

export class FakeOneDrive extends Fake {
  constructor() {
    super(['graph.microsoft.com', 'upload.onedrive.test']);
    this.files = new Map(); // path under the app folder -> { bytes, visibleAt }
    this.sessions = new Map();
  }

  file(path) { return this.files.get(path); }
  putFile(path, bytes) { this.files.set(path, { bytes, visibleAt: this.time }); }

  needsToken(req) { return req.url.hostname === 'graph.microsoft.com'; }
  unauthorized() { return json({ error: { code: 'InvalidAuthenticationToken', message: 'Access token has expired or is not yet valid.' } }, 401); }
  quota() { return json({ error: { code: 'quotaLimitReached', message: 'Insufficient Space Available' } }, 507); }

  children(path) {
    const base = path ? `${path}/` : '';
    const out = new Map();
    for (const [p, f] of this.files) {
      if (!p.startsWith(base) || !this.visible(f)) continue;
      const rest = p.slice(base.length);
      if (!rest.includes('/')) out.set(rest, { name: rest, size: f.bytes.length, file: {} });
      else out.set(rest.split('/')[0], { name: rest.split('/')[0], folder: {} });
    }
    return [...out.values()];
  }

  page(items, skip, href) {
    const next = items.length > skip + PAGE ? { '@odata.nextLink': `${href.split('&skip=')[0]}&skip=${skip + PAGE}` } : {};
    return json({ value: items.slice(skip, skip + PAGE), ...next });
  }

  save(path, bytes) {
    const old = this.files.get(path);
    this.files.set(path, { bytes, visibleAt: old ? old.visibleAt : this.later() });
  }

  async handle(req) {
    const { url: u, method } = req;
    if (u.hostname === 'upload.onedrive.test') {
      if (req.headers.get('authorization')) return json({ error: { code: 'invalidRequest', message: 'upload addresses take no token' } }, 401);
      const s = this.sessions.get(u.pathname);
      if (!s || s.done) return json({ error: { code: 'itemNotFound' } }, 404);
      if (method === 'GET') return json({ nextExpectedRanges: [`${s.received.length}-`] });
      const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(req.headers.get('content-range')).map(Number);
      if (start !== s.received.length) return json({ error: { code: 'invalidRange', message: `expected ${s.received.length}` } }, 416);
      if (req.bytes.length !== end - start + 1) return json({ error: { code: 'invalidRange' } }, 400);
      if (end + 1 < total && req.bytes.length % (320 * 1024)) return json({ error: { code: 'invalidRange', message: 'chunks must be multiples of 320 KiB' } }, 400);
      s.received = join(s.received, req.bytes);
      if (s.received.length < total) return json({ nextExpectedRanges: [`${s.received.length}-`] }, 202);
      this.save(s.path, s.received);
      s.done = true;
      return json({ id: 'x', name: s.path.split('/').pop(), size: total }, 201);
    }
    if (u.pathname === '/v1.0/me') return json({ displayName: 'Test Person', mail: 'test@example.com' });
    const skip = Number(u.searchParams.get('skip') || 0);
    if (u.pathname === `${APPROOT}/children`) return this.page(this.children(''), skip, u.href);
    // Items are addressed as approot:/<path>: (the item) or approot:/<path>:/<action>.
    const tail = decodeURIComponent(u.pathname.slice(`${APPROOT}:`.length));
    const at = /^\/(.+?)(?::(\/[a-zA-Z]+)?)?$/.exec(tail);
    if (!at) throw new Error(`fake OneDrive: unexpected address ${u.href}`);
    const [, path, action = ''] = at;
    if (action === '/children') {
      const items = this.children(path);
      if (!items.length && ![...this.files.keys()].some((p) => p.startsWith(`${path}/`))) return json({ error: { code: 'itemNotFound' } }, 404);
      return this.page(items, skip, u.href);
    }
    const f = this.files.get(path);
    if (action === '/content' && method === 'GET') return f ? new Response(f.bytes) : json({ error: { code: 'itemNotFound' } }, 404);
    if (action === '/content' && method === 'PUT') {
      if (this.full) return this.quota();
      if (u.searchParams.get('@microsoft.graph.conflictBehavior') === 'fail' && f) return json({ error: { code: 'nameAlreadyExists' } }, 409);
      this.save(path, req.bytes);
      return json({ id: 'x', size: req.bytes.length }, 201);
    }
    if (action === '/createUploadSession') {
      if (this.full) return this.quota();
      if (req.json().item['@microsoft.graph.conflictBehavior'] === 'fail' && f) return json({ error: { code: 'nameAlreadyExists' } }, 409);
      const at2 = `/session/${this.sessions.size + 1}`;
      this.sessions.set(at2, { path, received: new Uint8Array(0), done: false });
      return json({ uploadUrl: `https://upload.onedrive.test${at2}` });
    }
    if (action === '' && method === 'DELETE') return this.files.delete(path) ? new Response(null, { status: 204 }) : json({ error: { code: 'itemNotFound' } }, 404);
    if (action === '' && method === 'GET') return f ? json({ name: path.split('/').pop(), size: f.bytes.length, file: {} }) : json({ error: { code: 'itemNotFound' } }, 404);
    throw new Error(`fake OneDrive: no route ${method} ${u.href}`);
  }
}

/* ------------------------------------------------------------------ Box */

export class FakeBox extends Fake {
  constructor() {
    super(['api.box.com', 'upload.box.com']);
    this.items = new Map([['0', { id: '0', type: 'folder', name: 'All Files', parent: null, visibleAt: 0 }]]);
    this.n = 100;
    this.sessions = new Map();
    this.partSize = 1024 * 1024; // Box says; real accounts get 8 MiB or more
    this.chunkedMin = 20_000_000;
    this.notReady = new Set(); // file ids that answer 202 once, as if just uploaded
    this.commitWaits = 0; // commits that answer 202 first
  }

  add(meta) { const id = String((this.n += 1)); this.items.set(id, { id, visibleAt: meta.type === 'file' ? this.later() : this.time, ...meta }); return id; }

  /** Puts a file straight into a library's folder (path from the Seymour folder), as another device's upload would. */
  putFile(path, bytes) {
    const parts = path.split('/');
    const name = parts.pop();
    const parent = this.file(parts.join('/'));
    const old = this.named(parent.id, name);
    if (old) { this.saveVersion(old, bytes); return; }
    const id = String((this.n += 1));
    this.items.set(id, { id, type: 'file', name, parent: parent.id, visibleAt: this.time });
    this.saveVersion(this.items.get(id), bytes);
  }
  childrenOf(id) { return [...this.items.values()].filter((i) => i.parent === id); }
  named(parent, name) { return this.childrenOf(parent).find((i) => i.name.toLowerCase() === name.toLowerCase()); }

  /** A library's file by path from the Seymour folder. */
  file(path) {
    let at = this.named('0', 'Seymour');
    for (const name of path.split('/')) { if (!at) return undefined; at = this.named(at.id, name); }
    return at;
  }

  needsToken(req) { return req.url.pathname !== '/oauth2/token'; }
  unauthorized() { return new Response(null, { status: 401, headers: { 'www-authenticate': 'Bearer realm="Service", error="invalid_token"' } }); }
  quota() { return json({ type: 'error', status: 403, code: 'storage_limit_exceeded', message: 'Account storage limit reached' }, 403); }
  inUse(item) { return json({ type: 'error', status: 409, code: 'item_name_in_use', context_info: { conflicts: item.type === 'folder' ? [{ type: 'folder', id: item.id, name: item.name }] : { type: 'file', id: item.id, name: item.name } } }, 409); }
  entry(i) { return { type: i.type, id: i.id, name: i.name, ...(i.type === 'file' ? { size: i.bytes.length } : {}) }; }

  async form(req) {
    const form = await new Response(req.bytes, { headers: { 'content-type': req.type || req.headers.get('content-type') } }).formData();
    const names = [...form.keys()];
    if (names.indexOf('attributes') > names.indexOf('file')) return { error: json({ type: 'error', status: 400, code: 'metadata_after_file_contents' }, 400) };
    return { attributes: JSON.parse(form.get('attributes')), bytes: new Uint8Array(await form.get('file').arrayBuffer()) };
  }

  saveVersion(item, bytes) { item.bytes = bytes; item.sha1 = sha1(bytes).toString('hex'); }

  async handle(req) {
    const { url: u, method } = req;
    if (u.pathname === '/oauth2/token') return this.tokenServer.box(req);
    let m;
    if (u.hostname === 'api.box.com') {
      if (u.pathname === '/2.0/users/me') return json({ type: 'user', id: '9', name: 'Test Person', login: 'test@example.com' });
      if ((m = /^\/2\.0\/files\/(\w+)$/.exec(u.pathname)) && method === 'PUT' && u.searchParams.get('fields') === 'shared_link') {
        const item = this.items.get(m[1]);
        if (!item) return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        item.shared = req.json().shared_link;
        return json({ type: 'file', id: m[1], shared_link: { url: `https://app.box.com/s/x${m[1]}`, download_url: `https://app.box.com/shared/static/x${m[1]}.ics`, access: 'open' } });
      }
      if ((m = /^\/2\.0\/folders\/(\w+)\/items$/.exec(u.pathname))) {
        if (!this.items.has(m[1]) || this.items.get(m[1]).type !== 'folder') return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        if (u.searchParams.get('usemarker') !== 'true') throw new Error('fake Box: use marker paging');
        const all = this.childrenOf(m[1]).filter((i) => this.visible(i));
        const start = Number(u.searchParams.get('marker') || 0);
        return json({ entries: all.slice(start, start + PAGE).map((i) => this.entry(i)), limit: PAGE, ...(all.length > start + PAGE ? { next_marker: String(start + PAGE) } : {}) });
      }
      if (u.pathname === '/2.0/folders' && method === 'POST') {
        const { name, parent } = req.json();
        if (!this.items.has(parent.id)) return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        const there = this.named(parent.id, name);
        if (there) return this.inUse(there);
        return json({ type: 'folder', id: this.add({ type: 'folder', name, parent: parent.id }) }, 201);
      }
      if ((m = /^\/2\.0\/files\/(\w+)\/content$/.exec(u.pathname))) {
        const f = this.items.get(m[1]);
        if (!f || f.type !== 'file') return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        if (this.notReady.delete(m[1])) return new Response(null, { status: 202, headers: { 'retry-after': '1' } });
        return new Response(f.bytes);
      }
      if ((m = /^\/2\.0\/files\/(\w+)$/.exec(u.pathname))) {
        const f = this.items.get(m[1]);
        if (!f || f.type !== 'file') return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        if (method === 'DELETE') { this.items.delete(m[1]); return new Response(null, { status: 204 }); }
        return json({ type: 'file', id: f.id, size: f.bytes.length, sha1: f.sha1 });
      }
    }
    if (u.hostname === 'upload.box.com') {
      if (u.pathname === '/api/2.0/files/content' && method === 'POST') {
        const { error, attributes, bytes } = await this.form(req);
        if (error) return error;
        if (this.full) return this.quota();
        const there = this.named(attributes.parent.id, attributes.name);
        if (there) return this.inUse(there);
        const id = this.add({ type: 'file', name: attributes.name, parent: attributes.parent.id });
        this.saveVersion(this.items.get(id), bytes);
        return json({ total_count: 1, entries: [this.entry(this.items.get(id))] }, 201);
      }
      if ((m = /^\/api\/2\.0\/files\/(\w+)\/content$/.exec(u.pathname)) && method === 'POST') {
        const f = this.items.get(m[1]);
        if (!f) return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        const { error, bytes } = await this.form(req);
        if (error) return error;
        if (this.full) return this.quota();
        this.saveVersion(f, bytes);
        return json({ total_count: 1, entries: [this.entry(f)] }, 201);
      }
      const startSession = (meta) => {
        if (meta.size < this.chunkedMin) return json({ type: 'error', status: 400, code: 'file_size_too_small' }, 400);
        if (this.full) return this.quota();
        const id = `S${this.sessions.size + 1}`;
        const base = `https://upload.box.com/api/2.0/files/upload_sessions/${id}`;
        this.sessions.set(id, { ...meta, parts: [] });
        return json({ type: 'upload_session', id, part_size: this.partSize, total_parts: Math.ceil(meta.size / this.partSize), num_parts_processed: 0,
          session_endpoints: { upload_part: base, commit: `${base}/commit`, list_parts: `${base}/parts`, abort: base, status: base, log_event: `${base}/log` } }, 201);
      };
      if (u.pathname === '/api/2.0/files/upload_sessions' && method === 'POST') {
        const { folder_id: parent, file_size: size, file_name: name } = req.json();
        const there = this.named(parent, name);
        if (there) return this.inUse(there);
        return startSession({ parent, size, name, file: null });
      }
      if ((m = /^\/api\/2\.0\/files\/(\w+)\/upload_sessions$/.exec(u.pathname)) && method === 'POST') {
        const f = this.items.get(m[1]);
        if (!f) return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        return startSession({ parent: f.parent, size: req.json().file_size, name: f.name, file: f.id });
      }
      if ((m = /^\/api\/2\.0\/files\/upload_sessions\/(\w+)(\/parts|\/commit)?$/.exec(u.pathname))) {
        const s = this.sessions.get(m[1]);
        if (!s) return json({ type: 'error', status: 404, code: 'not_found' }, 404);
        if (m[2] === '/parts') return json({ entries: s.parts, total_count: s.parts.length, limit: 1000, offset: 0 });
        if (m[2] === '/commit') {
          if (this.commitWaits > 0) { this.commitWaits -= 1; return new Response(null, { status: 202, headers: { 'retry-after': '1' } }); }
          const listed = req.json().parts;
          const parts = [...s.parts].sort((a, b) => a.offset - b.offset);
          let at = 0;
          for (const p of parts) { if (p.offset !== at) return json({ type: 'error', status: 400, code: 'missing_parts' }, 400); at += p.size; }
          if (at !== s.size || listed.length !== parts.length || listed.some((p, i) => p.part_id !== parts[i].part_id)) return json({ type: 'error', status: 400, code: 'parts_mismatch' }, 400);
          const bytes = parts.reduce((all, p) => join(all, p.bytes), new Uint8Array(0));
          if (req.headers.get('digest') !== `sha=${sha1(bytes).toString('base64')}`) return json({ type: 'error', status: 412, code: 'sha1_mismatch' }, 412);
          const id = s.file ?? this.add({ type: 'file', name: s.name, parent: s.parent });
          this.saveVersion(this.items.get(id), bytes);
          this.sessions.delete(m[1]);
          return json({ total_count: 1, entries: [this.entry(this.items.get(id))] }, 201);
        }
        if (method === 'PUT') {
          const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(req.headers.get('content-range')).map(Number);
          if (total !== s.size || start % this.partSize || req.bytes.length !== end - start + 1 || (req.bytes.length !== this.partSize && end + 1 !== total)) return json({ type: 'error', status: 416, code: 'range_not_satisfiable' }, 416);
          if (req.headers.get('digest') !== `sha=${sha1(req.bytes).toString('base64')}`) return json({ type: 'error', status: 412, code: 'sha1_mismatch' }, 412);
          if (s.parts.some((p) => p.offset === start)) return json({ type: 'error', status: 416, code: 'range_overlaps_existing_part' }, 416);
          const part = { part_id: `P${start}`, offset: start, size: req.bytes.length, sha1: sha1(req.bytes).toString('hex') };
          s.parts.push({ ...part, bytes: req.bytes });
          return json({ part });
        }
      }
    }
    throw new Error(`fake Box: no route ${method} ${u.href}`);
  }
}

/* ------------------------------------------------------------------ signing in */

/**
 * The providers' sign-in and Seymour's relay, as far as Seymour sees them: codes swapped
 * for tokens (checked against the PKCE challenge where there is one), refreshes, and
 * Microsoft's and Box's new refresh token on each. Tokens it hands out are the ones the
 * matching fake accepts.
 */
export class FakeTokenServer {
  constructor(clouds, origin) {
    this.clouds = clouds;
    this.origin = origin;
    this.codes = new Map(); // code -> { kind, challenge }
    this.refresh = new Map(); // refresh token -> kind
    this.n = 0;
    this.refreshes = 0;
    for (const c of Object.values(clouds)) c.tokenServer = this;
  }

  /** A code, as the provider's sign-in page would send back. */
  issue(kind, challenge = null) { const code = `code-${kind}-${(this.n += 1)}`; this.codes.set(code, { kind, challenge }); return code; }

  tokens(kind, previous = null) {
    const n = (this.n += 1);
    const access = `access-${kind}-${n}`;
    this.clouds[kind].tokens.add(access);
    const rotate = kind === 'microsoft' || kind === 'box';
    let refresh = previous;
    if (!previous || rotate) { if (previous) this.refresh.delete(previous); refresh = `refresh-${kind}-${n}`; this.refresh.set(refresh, kind); }
    return { access_token: access, token_type: 'bearer', expires_in: 3600, ...(previous && !rotate ? {} : { refresh_token: refresh }), ...(kind === 'microsoft' ? { scope: 'https://graph.microsoft.com/Files.ReadWrite.AppFolder https://graph.microsoft.com/User.Read' } : {}) };
  }

  /** The swap itself: { grant_type, code, code_verifier, refresh_token }. */
  swap(kind, body) {
    if (body.grant_type === 'authorization_code') {
      const c = this.codes.get(body.code);
      this.codes.delete(body.code);
      if (!c || c.kind !== kind) return json({ error: 'invalid_grant', error_description: 'bad code' }, 400);
      if (c.challenge && createHash('sha256').update(body.code_verifier || '').digest('base64url') !== c.challenge) return json({ error: 'invalid_grant', error_description: 'PKCE verification failed' }, 400);
      return json(this.tokens(kind));
    }
    if (body.grant_type === 'refresh_token') {
      this.refreshes += 1;
      if (this.refresh.get(body.refresh_token) !== kind) return json({ error: 'invalid_grant', error_description: 'refresh token is invalid or revoked' }, 400);
      return json(this.tokens(kind, body.refresh_token));
    }
    return json({ error: 'unsupported_grant_type' }, 400);
  }

  /** Ends every sign-in to one provider, as revoking access there would. */
  revokeAll(kind) { for (const [r, k] of this.refresh) if (k === kind) this.refresh.delete(r); this.clouds[kind].tokens.clear(); }

  dropbox(req) { return this.swap('dropbox', Object.fromEntries(new URLSearchParams(req.text()))); }
  box(req) { return this.swap('box', Object.fromEntries(new URLSearchParams(req.text()))); }

  /** Seymour's relay: /api/auth/token, for Google, Microsoft and Box. */
  relay(req) {
    const body = req.json();
    if (!['google', 'microsoft', 'box'].includes(body.provider)) return json({ error: 'invalid_request' }, 400);
    if (body.grant_type === 'authorization_code' && body.redirect_uri !== `${this.origin}/connect/done`) return json({ error: 'invalid_request', error_description: 'redirect_uri not allowed' }, 400);
    return this.swap(body.provider, body);
  }

  /** Google's revoke endpoint. */
  revoke(req) { const token = req.url.searchParams.get('token'); if (this.refresh.get(token) === 'google') this.revokeAll('google'); this.googleRevoked = true; return json({}); }
}

/**
 * All four, with the token server, behind one fetch that sends each request where it
 * belongs. origin is Seymour's own (the relay's address).
 */
export function fakeClouds(origin = 'https://seymourfeeds.com') {
  const clouds = { google: new FakeGoogleDrive(), dropbox: new FakeDropbox(), microsoft: new FakeOneDrive(), box: new FakeBox() };
  const server = new FakeTokenServer(clouds, origin);
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    if (u.origin === origin && u.pathname === '/api/auth/token') {
      const { bytes } = await bodyOf(init);
      return server.relay({ json: () => JSON.parse(dec.decode(bytes)) });
    }
    if (u.href.startsWith('https://oauth2.googleapis.com/revoke')) return server.revoke({ url: u });
    for (const c of Object.values(clouds)) if (c.hosts.has(u.hostname)) return c.fetch(url, init);
    throw new TypeError(`fake clouds: nothing at ${u.hostname}`);
  };
  return { ...clouds, server, fetch };
}

/** A device's encrypted store, without the encryption (security/secrets.js is checked in Chromium). */
export function memoryStore() {
  const values = new Map();
  const store = {
    values,
    get: async (id) => (values.has(id) ? structuredClone(values.get(id)) : null),
    set: async (id, value) => { values.set(id, structuredClone(value)); },
    delete: async (id) => { values.delete(id); },
  };
  return store;
}

/** This tab's session storage. */
export function memorySession() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => m.clear(),
  };
}
