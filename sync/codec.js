// Seymour's sync files (docs/sync.md, "The cloud folder"): the shape every file in a
// library's folder shares, ported from spike 2 (spikes/02-sync/engine/codec.js) at format 2.
//
//   "SEY1" | header length (4 bytes, little-endian) | header (JSON) | body
//
// The header says what the file is (a device's log, or its device file), which library
// and device it belongs to, the format, and how the body is protected. The body is
// gzip-compressed JSON. With a key, the body is also encrypted with AES-256-GCM and the
// header is bound into the encryption, as spike 2 proved; this slice writes every file
// without one, and the passphrase that unlocks a key comes later. Snapshots, streamed in
// pieces, come with their own slice.

/** The file format this version writes and reads. Spike 2's files are format 1. */
export const FORMAT = 2;

const MAGIC = new Uint8Array([0x53, 0x45, 0x59, 0x31]); // "SEY1"
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** A file that can't be read: cut short, altered, or not a Seymour file. */
export class DamagedFile extends Error {
  constructor(/** @type {string} */ why) { super(`This sync file can't be read: ${why}`); this.name = 'DamagedFile'; }
}

/** Something made by a newer version of Seymour: a file format, a table or a column this one doesn't know. */
export class NewerVersion extends Error {
  constructor(/** @type {string} */ what) { super(`Made by a newer version of Seymour: ${what}`); this.name = 'NewerVersion'; }
}

/** An encrypted file and no key to open it. */
export class WrongPassphrase extends Error {
  constructor() { super('That passphrase does not unlock this library.'); this.name = 'WrongPassphrase'; }
}

const b64 = {
  encode: (/** @type {Uint8Array} */ bytes) => btoa(String.fromCharCode(...bytes)),
  decode: (/** @type {string} */ text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
};

/** @param {Uint8Array} bytes @param {any} transform a CompressionStream or DecompressionStream */
async function streamThrough(bytes, transform) {
  const stream = new Blob([/** @type {BlobPart} */ (bytes)]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const gzip = (/** @type {Uint8Array} */ bytes) => streamThrough(bytes, new CompressionStream('gzip'));
const gunzip = (/** @type {Uint8Array} */ bytes) => streamThrough(bytes, new DecompressionStream('gzip'));

/**
 * A whole file, ready to write.
 * @param {Record<string, unknown>} header what the file is: kind, library, device...
 * @param {unknown} body anything JSON can hold
 * @param {CryptoKey | null} [key] the library's key, or none for an unlocked library
 */
export async function encodeFile(header, body, key = null) {
  /** @type {Record<string, unknown>} */ const full = { ...header, format: FORMAT, compression: 'gzip', encryption: key ? 'aes-256-gcm' : 'none' };
  let iv = null;
  if (key) {
    iv = crypto.getRandomValues(new Uint8Array(12));
    full.iv = b64.encode(iv);
  }
  const headerBytes = encoder.encode(JSON.stringify(full));
  let payload = await gzip(encoder.encode(JSON.stringify(body)));
  if (key && iv) payload = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: headerBytes }, key, payload));
  const out = new Uint8Array(8 + headerBytes.length + payload.length);
  out.set(MAGIC, 0);
  new DataView(out.buffer).setUint32(4, headerBytes.length, true);
  out.set(headerBytes, 8);
  out.set(payload, 8 + headerBytes.length);
  return out;
}

/**
 * Just the header, without opening the body.
 * @param {Uint8Array} bytes
 * @returns {{ header: any, headerBytes: Uint8Array, payload: Uint8Array }}
 */
export function readHeader(bytes) {
  if (bytes.length < 8 || MAGIC.some((b, i) => bytes[i] !== b)) throw new DamagedFile('not a Seymour file');
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  if (8 + length > bytes.length) throw new DamagedFile('cut short');
  const headerBytes = bytes.subarray(8, 8 + length);
  let header;
  try { header = JSON.parse(decoder.decode(headerBytes)); } catch { throw new DamagedFile('header unreadable'); }
  if (!header || typeof header !== 'object') throw new DamagedFile('header unreadable');
  if (typeof header.format === 'number' && header.format > FORMAT) throw new NewerVersion(`file format ${header.format}`);
  if (header.format !== FORMAT) throw new DamagedFile(header.format === 1 ? 'made by an early test version (format 1)' : 'no format');
  return { header, headerBytes, payload: bytes.subarray(8 + length) };
}

/**
 * A file's header and body.
 * @param {Uint8Array} bytes
 * @param {CryptoKey | null} [key]
 * @returns {Promise<{ header: any, body: any }>}
 */
export async function decodeFile(bytes, key = null) {
  const { header, headerBytes, payload } = readHeader(bytes);
  let data = payload;
  if (header.encryption === 'aes-256-gcm') {
    if (!key) throw new WrongPassphrase();
    try {
      data = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.decode(header.iv), additionalData: /** @type {BufferSource} */ (headerBytes) }, key, /** @type {BufferSource} */ (payload)));
    } catch {
      throw new DamagedFile('it was altered, cut short, or locked with a different key');
    }
  } else if (header.encryption !== 'none') {
    throw new DamagedFile(`unknown encryption ${header.encryption}`);
  }
  let text;
  try { text = decoder.decode(await gunzip(data)); } catch { throw new DamagedFile('compressed data is damaged'); }
  try { return { header, body: JSON.parse(text) }; } catch { throw new DamagedFile('its changes are unreadable'); }
}
