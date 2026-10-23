// Downloads one episode into the browser's private file storage (OPFS), resuming from
// wherever it stopped. Runs in a worker because only workers get synchronous file
// handles, which write fast and work in every browser that has OPFS (Safari included).
//
// Messages in:
//   { cmd: 'download', id, url, via: 'direct' | 'relay', device, total, finalUrl, stopAt, check }
//     check: { total, modified } from the first part, to make sure a resume continues
//     the same file
//   { cmd: 'stop' }
//   { cmd: 'meta', id, meta }      write an episode's details next to its file
// Messages out:
//   { type: 'progress', id, have, total, bps }
//   { type: 'done' | 'stopped' | 'failed', id, have, total, requests, error?, finalUrl, check, changed }

const FLUSH_EVERY = 4 * 1024 * 1024;
let controller = null;

async function mediaDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('media', { create: true });
}

async function writeMeta(id, meta) {
  const dir = await mediaDir();
  const handle = await (await dir.getFileHandle(`${id}.json`, { create: true })).createSyncAccessHandle();
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(meta));
    handle.truncate(0);
    handle.write(bytes, { at: 0 });
    handle.flush();
  } finally {
    handle.close();
  }
}

async function download({ id, url, via, device, total = 0, finalUrl, stopAt = 0, check = {} }) {
  const dir = await mediaDir();
  const file = await dir.getFileHandle(`${id}.audio`, { create: true });
  const handle = await file.createSyncAccessHandle();
  let have = handle.getSize();
  let target = finalUrl || url;
  let requests = 0;
  let changed = 0; // times the file turned out different on the server, so it started over
  const t0 = performance.now();
  const startedAt = have;
  controller = new AbortController();
  const progress = () => {
    const seconds = (performance.now() - t0) / 1000;
    postMessage({ type: 'progress', id, have, total, bps: seconds > 0 ? (have - startedAt) / seconds : 0, finalUrl: target });
  };
  try {
    while (!total || have < total) {
      const headers = {};
      if (have > 0) headers.range = `bytes=${have}-`;
      let res;
      requests += 1;
      if (via === 'relay') {
        headers['x-seymour-device'] = device;
        // fresh=1: never kept in Cloudflare's cache, which is for feeds, not audio.
        res = await fetch(`/api/fetch?url=${encodeURIComponent(target)}&fresh=1`, { headers, signal: controller.signal });
        if (!res.headers.get('x-seymour-status')) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || body.error_description || `The relay answered ${res.status}.`);
        }
        target = res.headers.get('x-seymour-final-url') || target;
      } else {
        res = await fetch(target, { headers, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal });
        if (res.url) target = res.url; // skip the tracking redirects next time
      }
      const status = via === 'relay' ? Number(res.headers.get('x-seymour-status')) : res.status;
      if (status === 200 && have > 0) {
        // The server ignored the request to continue, so it's sending the whole file.
        handle.truncate(0);
        have = 0;
      } else if (status !== 200 && status !== 206) {
        res.body?.cancel();
        throw new Error(`The podcast's server answered ${status}.`);
      }
      const range = /\/(\d+)\s*$/.exec(res.headers.get('content-range') || '');
      const length = Number(res.headers.get('content-length')) || 0;
      const modified = res.headers.get('last-modified') || '';
      const serverTotal = range ? Number(range[1]) : (status === 200 ? length : 0);
      // Before carrying on from the middle, make sure it's still the same file. Podcasts
      // that insert ads per download can hand out a different file each time, and joining
      // parts of two would garble the episode. Size and date are all a web page can see.
      const differs = (check.total && serverTotal && serverTotal !== check.total)
        || (check.modified && modified && modified !== check.modified);
      if (status === 206 && have > 0 && differs) {
        res.body?.cancel();
        handle.truncate(0);
        have = 0;
        check = {};
        changed += 1;
        if (changed > 2) throw new Error('The file keeps changing on the podcast\'s server.');
        continue;
      }
      if (serverTotal) check.total = serverTotal;
      if (modified) check.modified = modified;
      if (range) total = Number(range[1]);
      else if (status === 200 && length) total = length;
      else if (status === 206 && length) total = have + length;
      const reader = res.body.getReader();
      let sinceFlush = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        handle.write(value, { at: have });
        have += value.length;
        sinceFlush += value.length;
        if (sinceFlush >= FLUSH_EVERY) {
          handle.flush();
          sinceFlush = 0;
          progress();
        }
        // The resume test: stop partway, as if the connection dropped.
        if (stopAt && have >= stopAt) {
          stopAt = 0;
          controller.abort();
        }
      }
      handle.flush();
      if (!total) total = have; // no size given: the end of the stream is the end
      progress();
      // If the connection ended early without an error, the loop asks for the rest.
    }
    handle.close();
    postMessage({ type: 'done', id, have, total, requests, finalUrl: target, check, changed, ms: performance.now() - t0 });
  } catch (e) {
    try { handle.flush(); handle.close(); } catch { /* already closed */ }
    const stopped = e.name === 'AbortError';
    postMessage({ type: stopped ? 'stopped' : 'failed', id, have, total, requests, finalUrl: target, check, changed, error: stopped ? undefined : e.message, ms: performance.now() - t0 });
  } finally {
    controller = null;
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.cmd === 'stop') controller?.abort();
    else if (data.cmd === 'download') await download(data);
    else if (data.cmd === 'meta') { await writeMeta(data.id, data.meta); postMessage({ type: 'meta-saved', id: data.id }); }
  } catch (e) {
    postMessage({ type: 'failed', id: data.id, error: e.message });
  }
};
