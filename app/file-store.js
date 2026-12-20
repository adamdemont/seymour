// Files kept in Seymour (Core > Files, December 20): a file's bytes stay on this device, in the
// browser's own storage (the Cache API, which every browser Seymour runs in has, Safari included),
// filed by their SHA-256 so the same file added twice is kept once. Its Attachments row (name,
// kind, person, dates, size, MediaType and that Checksum) is in the library and syncs like any
// row; the bytes reach your other devices through your own cloud (docs/sync.md). Nothing goes to
// Seymour's servers. Clear this device (Settings) removes them with everything else.

const CACHE = 'seymour-files';
/** Where a file's bytes sit in the cache. @param {string} sum */
const pathOf = (sum) => `/files/${sum}`;

/** A SHA-256 as hex. @param {ArrayBuffer | Uint8Array} bytes */
export async function sha256(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', /** @type {any} */ (bytes)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Whether a checksum is one this store makes. @param {unknown} sum */
export const isSum = (sum) => typeof sum === 'string' && /^[0-9a-f]{64}$/.test(sum);

/**
 * Keeps a file's bytes on this device; its checksum, size and type for the Attachments row.
 * @param {Blob} blob @returns {Promise<{ sum: string, size: number, type: string }>}
 */
export async function keepFile(blob) {
  const bytes = await blob.arrayBuffer();
  const sum = await sha256(bytes);
  const type = blob.type || 'application/octet-stream';
  const cache = await caches.open(CACHE);
  if (!(await cache.match(pathOf(sum)))) {
    await cache.put(pathOf(sum), new Response(bytes, { headers: { 'content-type': type, 'content-length': String(bytes.byteLength), 'x-kept-at': String(Date.now()) } }));
  }
  return { sum, size: bytes.byteLength, type };
}

/** A kept file's bytes, or null when they aren't on this device (yet). @param {string} sum @returns {Promise<Blob | null>} */
export async function keptFile(sum) {
  if (!isSum(sum)) return null;
  const r = await (await caches.open(CACHE)).match(pathOf(sum)).catch(() => undefined);
  return r ? r.blob() : null;
}

/** The checksums of every file kept on this device. @returns {Promise<Set<string>>} */
export async function keptSums() {
  const keys = await (await caches.open(CACHE)).keys().catch(() => /** @type {readonly Request[]} */ ([]));
  return new Set(keys.map((k) => new URL(k.url).pathname.replace(/^\/files\//, '')).filter(isSum));
}

/** Lets a kept file go (once no row needs it). @param {string} sum */
export async function dropFile(sum) {
  if (isSum(sum)) await (await caches.open(CACHE)).delete(pathOf(sum)).catch(() => false);
}

/**
 * Opens a kept file in a new tab (a PDF or picture shows; anything else downloads), named as
 * its row says. False when its bytes aren't on this device.
 * @param {{ Checksum?: string | null, FileName?: string | null, MediaType?: string | null }} row
 */
export async function openKept(row) {
  const blob = await keptFile(String(row.Checksum ?? ''));
  if (!blob) return false;
  const typed = row.MediaType && blob.type !== row.MediaType ? new Blob([blob], { type: row.MediaType }) : blob;
  const url = URL.createObjectURL(typed);
  const shows = /^(application\/pdf|image\/|text\/plain)/.test(typed.type);
  const w = shows ? window.open(url, '_blank') : null;
  if (w) {
    w.opener = null;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = String(row.FileName || 'file');
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
