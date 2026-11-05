// Google Fonts (0.8.7), loaded the first time one is chosen. Everything comes through the
// relay (GET /api/fetch), so Google sees Cloudflare, not you (docs/security.md, "Fonts and
// site icons"). The files are kept on the device in the browser's Cache Storage, under
// addresses of Seymour's own, and given to the page as bytes (FontFace), so nothing is
// fetched from Google again and the page's policy (font-src 'self') stays as it is.
//
//   use(['Merriweather'], { keep: true })   → downloads once, then loads from the device
//   preview('Lora', 'The quick brown fox')   → just those letters, kept nowhere

import { library } from './library.js';
import { fontStates } from './appearance.js';

// Not "seymour-…": the service worker clears those caches when a new version takes over.
const CACHE = 'seymour.fonts';
const KEPT = '/fonts/kept/';
const SHEETS = 'https://fonts.googleapis.com/css2';
const FILES = 'https://fonts.gstatic.com/';
// The alphabets kept: Latin, and the accented letters of Latin's other languages.
const SUBSETS = new Set(['latin', 'latin-ext']);
// The styles asked for, most first; a family that lacks one refuses the whole request.
const AXES = [':ital,wght@0,400;0,500;0,700;1,400;1,700', ':ital,wght@0,400;0,700;1,400', ':wght@400;500;700', ':wght@400;700', ''];
const MAX_BYTES = 2 * 1024 * 1024;

/** @typedef {{ style: string, weight: string, range?: string, url: string }} Face */

/** The relay's single route, for an address the page mustn't fetch itself. */
async function relayed(/** @type {string} */ url) {
  const device = library?.info?.deviceId ?? '';
  const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: device ? { 'x-seymour-device': device } : {} });
  const status = Number(r.headers.get('x-seymour-status') ?? r.status);
  if (status < 200 || status >= 300) throw Object.assign(new Error(`the font server answered ${status}`), { status });
  return r;
}

const familyParam = (/** @type {string} */ family) => encodeURIComponent(family.trim()).replace(/%20/g, '+');

/**
 * The faces a Google Fonts style sheet names, keeping Latin's alphabets when it splits them.
 * @returns {Face[]}
 */
export function facesOf(/** @type {string} */ css) {
  /** @type {Face[]} */ const out = [];
  const split = /\/\*\s*[\w-]+\s*\*\/\s*@font-face/.test(css);
  for (const m of css.matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)) {
    if (split && !SUBSETS.has(m[1] ?? '')) continue;
    const body = m[2];
    const url = /src:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/.exec(body)?.[1] ?? '';
    if (!url.startsWith(FILES)) continue;
    out.push({
      style: /font-style:\s*(\w+)/.exec(body)?.[1] ?? 'normal',
      weight: /font-weight:\s*([\d ]+)/.exec(body)?.[1]?.trim() ?? '400',
      range: /unicode-range:\s*([^;]+)/.exec(body)?.[1]?.trim(),
      url,
    });
  }
  return out;
}

/** A family's style sheet, asking for fewer styles until Google has them all. */
async function sheetOf(/** @type {string} */ family) {
  let last = /** @type {any} */ (null);
  for (const axes of AXES) {
    try { return await (await relayed(`${SHEETS}?family=${familyParam(family)}${axes}&display=swap`)).text(); } catch (e) {
      last = e;
      if (/** @type {any} */ (e).status !== 400) break;
    }
  }
  throw last ?? new Error('no answer');
}

const slug = (/** @type {string} */ family) => family.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
const store = async () => (typeof caches === 'undefined' ? null : caches.open(CACHE).catch(() => null));

/** @type {Map<string, Promise<void>>} this session's loads, by family */
const loading = new Map();
/** @type {Map<string, FontFace[]>} */
const added = new Map();

function setState(/** @type {string} */ family, /** @type {import('./appearance.js').FontState} */ state) {
  fontStates.value = { ...fontStates.value, [family]: state };
}

/**
 * Downloads a family once (or takes it from the device) and adds its faces to the page.
 * @param {string} family
 * @param {{ keep: boolean }} o
 */
async function load(family, { keep }) {
  setState(family, { state: 'loading' });
  try {
    const cache = keep ? await store() : null;
    const index = `${KEPT}${slug(family)}/faces.json`;
    /** @type {{ faces: Array<Omit<Face, 'url'> & { file: string }>, bytes: number } | null} */
    let kept = cache ? await cache.match(index).then((r) => r?.json()).catch(() => null) : null;
    /** @type {Array<{ face: Omit<Face, 'url'>, data: ArrayBuffer }>} */
    let files = [];
    if (kept) {
      for (const f of kept.faces) {
        const r = await cache?.match(f.file);
        if (!r) { kept = null; files = []; break; }
        files.push({ face: f, data: await r.arrayBuffer() });
      }
    }
    if (!kept) {
      const faces = facesOf(await sheetOf(family));
      if (!faces.length) throw new Error('no faces');
      let total = 0;
      for (const [i, face] of faces.entries()) {
        const data = await (await relayed(face.url)).arrayBuffer();
        total += data.byteLength;
        if (total > MAX_BYTES) throw new Error('too large');
        files.push({ face: { style: face.style, weight: face.weight, range: face.range }, data });
        if (cache) await cache.put(`${KEPT}${slug(family)}/${i}`, new Response(data, { headers: { 'content-type': 'font/woff2' } }));
      }
      if (cache) await cache.put(index, new Response(JSON.stringify({ faces: files.map((f, i) => ({ ...f.face, file: `${KEPT}${slug(family)}/${i}` })), bytes: total }), { headers: { 'content-type': 'application/json' } }));
    }
    const faces = files.map(({ face, data }) => new FontFace(family, data, { style: face.style, weight: face.weight, ...(face.range ? { unicodeRange: face.range } : {}), display: 'swap' }));
    await Promise.all(faces.map((f) => f.load()));
    for (const f of faces) document.fonts.add(f);
    added.set(family, faces);
    setState(family, { state: 'ready', bytes: files.reduce((n, f) => n + f.data.byteLength, 0), kept: !!cache });
  } catch (e) {
    loading.delete(family);
    setState(family, { state: 'failed', why: navigator.onLine === false ? 'offline' : 'unavailable' });
  }
}

/**
 * Makes these families the ones on the page: each loaded once a session, kept on the device
 * when keep is on. Families no longer chosen leave the page and the device.
 * @param {string[]} families
 * @param {{ keep: boolean }} o
 */
export async function use(families, { keep }) {
  const wanted = new Set(families);
  for (const [family, faces] of added) {
    if (wanted.has(family)) continue;
    for (const f of faces) document.fonts.delete(f);
    added.delete(family);
    loading.delete(family);
  }
  const cache = await store();
  if (cache) {
    for (const req of await cache.keys()) {
      const path = new URL(req.url).pathname;
      if (!keep || !families.some((f) => path.startsWith(`${KEPT}${slug(f)}/`))) await cache.delete(req);
    }
  }
  await Promise.all(families.map((family) => {
    if (!loading.has(family)) loading.set(family, load(family, { keep }));
    return loading.get(family);
  }));
}

/**
 * A family drawn in just the letters of a sample (Google's text= sheet), kept nowhere: what
 * the font list shows before you choose. Resolves with the name to draw it under, or null.
 */
export async function preview(/** @type {string} */ family, /** @type {string} */ text) {
  try {
    const css = await (await relayed(`${SHEETS}?family=${familyParam(family)}&text=${encodeURIComponent(text)}`)).text();
    const [face] = facesOf(css.replace(/\/\*[^*]*\*\//g, ''));
    if (!face) return null;
    const name = `${family} preview`;
    const f = new FontFace(name, await (await relayed(face.url)).arrayBuffer(), { display: 'swap' });
    await f.load();
    document.fonts.add(f);
    return name;
  } catch {
    return null;
  }
}

/** What the kept fonts take on this device, in bytes. */
export async function keptBytes() {
  const cache = await store();
  if (!cache) return 0;
  let n = 0;
  for (const req of await cache.keys()) if (req.url.endsWith('/faces.json')) n += (await (await cache.match(req))?.json().catch(() => null))?.bytes ?? 0;
  return n;
}
