// The download worker (spike 4, docs/architecture.md "The fetch worker"): writes offline
// copies into the browser's private file storage, under offline/. Only workers get the
// synchronous file handles that write fast and work in every browser with that storage
// (Safari included), so every file Seymour keeps is written here.
//
// A download resumes where it stopped with a Range request, but only once it's sure the
// server still has the same file: its size, and its date when the server gives one.
// Podcasts insert different ads per download, and joining parts of two files would garble
// the episode, so a file that changed starts over. Straight from the file's host when it
// lets web pages read it (CORS), otherwise through the relay's single route, never cached
// there (`GET /api/fetch?url=&fresh=1`). Resuming goes to the final address after the
// redirects, which is the file itself (spike 4: The Vergecast's passes 5 analytics hops).
//
// Messages in:
//   { cmd: 'download', id, url, path, finalUrl?, check?: { total, modified }, fresh?, room?, max?, device?, via?: 'auto' | 'relay' }
//     room: bytes it may use (the space left above the Storage setting's level)
//     max: the largest file it takes (images)
//   { cmd: 'write', id, path, blob }   a file made on the device: a document kept in Seymour, an image list
//   { cmd: 'stop', id }
//   { cmd: 'remove', id, path }         a file or a folder with everything in it; its download stops first
//   { cmd: 'sizes', id }                every file under offline/ with its size
// Messages out, each with the id it answers:
//   { type: 'progress', have, total }
//   { type: 'done', have, total, finalUrl, check, changed, contentType, via }
//   { type: 'stopped' | 'failed', have, total, finalUrl, check, changed, code, error, status }
//     code: network (try again later), http, no-space, too-large, changed (it kept changing), busy (another tab holds the file)
//   { type: 'written', bytes } | { type: 'removed' } | { type: 'sizes', files: { path: bytes } }

const ROOT = 'offline';
const FLUSH_EVERY = 4 * 1024 * 1024;
const PROGRESS_EVERY_MS = 400;
const STALL_MS = 30_000;
/** @type {Map<number, { controller: AbortController, path: string, ended: Promise<void> }>} */
const running = new Map();

class Stop extends Error {
  constructor(/** @type {string} */ code, /** @type {string} */ message, status = 0) { super(message); this.code = code; this.status = status; }
}

/** The folder a path's file sits in, made if asked, and the file's name. */
async function place(/** @type {string} */ path, create = true) {
  let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(ROOT, { create });
  const parts = path.split('/').filter(Boolean);
  const name = /** @type {string} */ (parts.pop());
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
  return { dir, name };
}

/** A sync access handle for a file, or Stop('busy') while another tab's worker still holds it. */
async function handleFor(/** @type {string} */ path) {
  const { dir, name } = await place(path);
  const file = await dir.getFileHandle(name, { create: true });
  try {
    return await /** @type {any} */ (file).createSyncAccessHandle();
  } catch (e) {
    throw new Stop('busy', /** @type {Error} */ (e).message || 'The file is in use.');
  }
}

const relayed = (/** @type {string} */ url) => `/api/fetch?url=${encodeURIComponent(url)}&fresh=1`;

/**
 * @param {{ id: number, url: string, path: string, finalUrl?: string, check?: { total?: number, modified?: string }, fresh?: boolean, room?: number, max?: number, device?: string, via?: 'auto' | 'relay' }} job
 */
async function download(job) {
  const { id, path } = job;
  const controller = new AbortController();
  /** @type {() => void} */ let ended = () => {};
  running.set(id, { controller, path, ended: new Promise((r) => { ended = r; }) });
  let handle = null;
  let have = 0;
  let total = 0;
  let target = job.finalUrl || job.url;
  let via = job.via === 'relay' ? 'relay' : 'direct';
  let check = { total: job.check?.total || 0, modified: job.check?.modified || '' };
  let changed = 0;
  let contentType = '';
  let lastProgress = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */ let stall = null;
  const watch = () => { if (stall) clearTimeout(stall); stall = setTimeout(() => controller.abort(new Stop('network', 'No data for 30 seconds.')), STALL_MS); };
  const progress = (force = false) => {
    const now = performance.now();
    if (!force && now - lastProgress < PROGRESS_EVERY_MS) return;
    lastProgress = now;
    postMessage({ id, type: 'progress', have, total });
  };
  try {
    handle = await handleFor(path);
    if (job.fresh) handle.truncate(0);
    have = handle.getSize();
    if (!have) check = { total: 0, modified: '' }; // nothing to continue: whatever the server sends now is the file
    for (;;) {
      /** @type {Record<string, string>} */ const headers = {};
      if (have > 0) headers.range = `bytes=${have}-`;
      watch();
      /** @type {Response} */ let res;
      let status;
      if (via === 'direct') {
        try {
          res = await fetch(target, { headers, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal });
        } catch (e) {
          if (controller.signal.aborted || job.via !== 'auto') throw e;
          via = 'relay'; // the host doesn't let web pages read it, or isn't https: the relay can
          continue;
        }
        if (res.url) target = res.url; // the redirects' end, which resuming goes straight to
        status = res.status;
      } else {
        if (job.device) headers['x-seymour-device'] = job.device;
        res = await fetch(relayed(target), { headers, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal });
        if (!res.headers.get('x-seymour-status')) {
          const body = await res.json().catch(() => ({}));
          throw new Stop(res.status === 429 ? 'network' : 'http', body.error_description || body.error || `The relay answered ${res.status}.`, res.status);
        }
        target = res.headers.get('x-seymour-final-url') || target;
        status = Number(res.headers.get('x-seymour-status'));
      }
      if (status === 200 && have > 0) {
        // The server ignored the request to continue, so it's sending the whole file.
        handle.truncate(0);
        have = 0;
      } else if (status !== 200 && status !== 206) {
        res.body?.cancel().catch(() => {});
        if (status === 416 && have > 0 && check.total && have >= check.total) break; // asked past the end: it's all here
        throw new Stop(status === 429 || status >= 500 ? 'network' : 'http', `The server answered ${status}.`, status);
      }
      contentType = res.headers.get('content-type') || contentType;
      const range = /\/(\d+)\s*$/.exec(res.headers.get('content-range') || '');
      const length = Number(res.headers.get('content-length')) || 0;
      const modified = res.headers.get('last-modified') || '';
      const serverTotal = range ? Number(range[1]) : status === 200 ? length : 0;
      const differs = (check.total && serverTotal && serverTotal !== check.total) || (check.modified && modified && modified !== check.modified);
      if (status === 206 && have > 0 && differs) {
        res.body?.cancel().catch(() => {});
        handle.truncate(0);
        have = 0;
        check = { total: 0, modified: '' };
        changed += 1;
        if (changed > 2) throw new Stop('changed', 'The file keeps changing on its server.');
        continue;
      }
      if (serverTotal) check.total = serverTotal;
      if (modified) check.modified = modified;
      total = range ? Number(range[1]) : status === 200 ? length : status === 206 && length ? have + length : total;
      if (job.max && total > job.max) { res.body?.cancel().catch(() => {}); throw new Stop('too-large', 'The file is larger than Seymour keeps.'); }
      if (job.room != null && total && total - have > job.room) { res.body?.cancel().catch(() => {}); throw new Stop('no-space', `It needs ${total - have} bytes more and ${job.room} are free.`); }
      progress(true);
      if (!res.body) throw new Stop('network', 'The answer had no body.');
      const reader = res.body.getReader();
      let sinceFlush = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        watch();
        if (job.max && have + value.length > job.max) { reader.cancel().catch(() => {}); throw new Stop('too-large', 'The file is larger than Seymour keeps.'); }
        if (job.room != null && !total && have + value.length > job.room) { reader.cancel().catch(() => {}); throw new Stop('no-space', 'The space ran out.'); }
        try { handle.write(value, { at: have }); } catch (e) { throw /** @type {any} */ (e)?.name === 'QuotaExceededError' ? new Stop('no-space', 'The device is out of space.') : e; }
        have += value.length;
        sinceFlush += value.length;
        if (sinceFlush >= FLUSH_EVERY) { handle.flush(); sinceFlush = 0; }
        progress();
      }
      handle.flush();
      if (!total) total = have; // no size given: the end of the stream is the end of the file
      if (have >= total) break;
      // The connection ended early without an error: the loop asks for the rest.
    }
    progress(true);
    handle.close();
    handle = null;
    postMessage({ id, type: 'done', have, total, finalUrl: target, check, changed, contentType, via });
  } catch (err) {
    const e = /** @type {any} */ (err);
    try { handle?.flush(); handle?.close(); } catch { /* already closed */ }
    const reason = controller.signal.aborted ? controller.signal.reason : e;
    const stopped = controller.signal.aborted && !(reason instanceof Stop);
    const code = reason instanceof Stop ? reason.code : e?.name === 'QuotaExceededError' ? 'no-space' : 'network';
    postMessage({ id, type: stopped ? 'stopped' : 'failed', have, total, finalUrl: target, check, changed, code, error: stopped ? undefined : String(reason?.message ?? reason), status: reason?.status ?? 0 });
  } finally {
    if (stall) clearTimeout(stall);
    running.delete(id);
    ended();
  }
}

/** Writes a file made on the device. */
async function write(/** @type {{ id: number, path: string, blob: Blob }} */ { id, path, blob }) {
  const handle = await handleFor(path);
  try {
    handle.truncate(0);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try { handle.write(bytes, { at: 0 }); } catch (e) { throw /** @type {any} */ (e)?.name === 'QuotaExceededError' ? new Stop('no-space', 'The device is out of space.') : e; }
    handle.flush();
    postMessage({ id, type: 'written', bytes: handle.getSize() });
  } finally {
    handle.close();
  }
}

/** Removes a file or a folder, stopping any download into it first. */
async function remove(/** @type {{ id: number, path: string }} */ { id, path }) {
  const clean = path.replace(/\/+$/, '');
  const stopping = [];
  for (const job of running.values()) {
    if (job.path === clean || job.path.startsWith(`${clean}/`)) { job.controller.abort(); stopping.push(job.ended); }
  }
  await Promise.all(stopping); // its file handle is closed before the file goes
  try {
    const { dir, name } = await place(clean, false);
    await dir.removeEntry(name, { recursive: true });
  } catch (e) {
    if (/** @type {any} */ (e)?.name !== 'NotFoundError') throw e;
  }
  postMessage({ id, type: 'removed' });
}

/** Every file under offline/, by its path there, with its real size (spike 4: the browser's own figures can't be trusted). */
async function sizes(/** @type {{ id: number }} */ { id }) {
  /** @type {Record<string, number>} */ const files = {};
  const walk = async (/** @type {any} */ dir, /** @type {string} */ prefix) => {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'directory') await walk(h, `${prefix}${name}/`);
      else files[`${prefix}${name}`] = (await h.getFile()).size;
    }
  };
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(ROOT, { create: true });
  await walk(dir, '');
  postMessage({ id, type: 'sizes', files });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.cmd === 'download') await download(data);
    else if (data.cmd === 'write') await write(data);
    else if (data.cmd === 'stop') running.get(data.id)?.controller.abort();
    else if (data.cmd === 'remove') await remove(data);
    else if (data.cmd === 'sizes') await sizes(data);
  } catch (err) {
    const e = /** @type {any} */ (err);
    postMessage({ id: data.id, type: 'failed', code: e instanceof Stop ? e.code : 'network', error: String(e?.message ?? e) });
  }
};
