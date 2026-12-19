// Seymour's sync files (docs/sync.md, "The cloud folder"): the shape every file in a
// library's folder shares, ported from spike 2 (spikes/02-sync/engine/codec.js) at format 2.
//
//   "SEY1" | header length (4 bytes, little-endian) | header (JSON) | body
//
// The header says what the file is (a device's log, its device file, a snapshot or a
// snapshot's vector), which library and device it belongs to, the format, and how the
// body is protected. The body is gzip-compressed JSON. In a library locked with a
// passphrase, the body is also encrypted with AES-256-GCM and the header is bound into the
// encryption, so a file can't be altered or passed off as another library's or device's.
//
// A snapshot is a database file, too big to hold in memory twice on a phone, so it's
// streamed: compressed as it's read, cut into 1 MiB pieces, and in a locked library each
// piece is encrypted on its own, numbered, with the last one marked, so a piece dropped,
// reordered, added, altered, or a file cut short, is refused. Each piece's framing:
//
//   length (4 bytes, little-endian; the top bit marks the last piece) | bytes
//
// The passphrase never leaves the device. It unlocks a random library key, kept in
// library.json wrapped (encrypted) by a key made from the passphrase with Argon2id (64 MiB
// of memory, 3 passes). Changing the passphrase only wraps the same key again, so files
// never need encrypting again.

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

/** An encrypted file and no key to open it, or a passphrase that doesn't unlock the library. */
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

/** "SEY1", the header's length, the header. @param {Uint8Array} headerBytes */
function start(headerBytes) {
  const out = new Uint8Array(8 + headerBytes.length);
  out.set(MAGIC, 0);
  new DataView(out.buffer).setUint32(4, headerBytes.length, true);
  out.set(headerBytes, 8);
  return out;
}

/** @param {any} header */
function checkFormat(header) {
  if (!header || typeof header !== 'object') throw new DamagedFile('header unreadable');
  if (typeof header.format === 'number' && header.format > FORMAT) throw new NewerVersion(`file format ${header.format}`);
  if (header.format !== FORMAT) throw new DamagedFile(header.format === 1 ? 'made by an early test version (format 1)' : 'no format');
}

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
  const head = start(headerBytes);
  const out = new Uint8Array(head.length + payload.length);
  out.set(head, 0);
  out.set(payload, head.length);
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
  checkFormat(header);
  return { header, headerBytes, payload: bytes.subarray(8 + length) };
}

/**
 * A file's header and body. With a key, the file must be locked with it: in a locked
 * library, a file that isn't encrypted could have been put there by anyone.
 * @param {Uint8Array} bytes
 * @param {CryptoKey | null} [key]
 * @returns {Promise<{ header: any, body: any }>}
 */
export async function decodeFile(bytes, key = null) {
  const { header, headerBytes, payload } = readHeader(bytes);
  if (header.streamed) throw new DamagedFile('a snapshot, read in pieces');
  let data = payload;
  if (header.encryption === 'aes-256-gcm') {
    if (!key) throw new WrongPassphrase();
    try {
      data = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.decode(header.iv), additionalData: /** @type {BufferSource} */ (headerBytes) }, key, /** @type {BufferSource} */ (payload)));
    } catch {
      throw new DamagedFile('it was altered, cut short, or locked with a different key');
    }
  } else if (header.encryption === 'none') {
    if (key) throw new DamagedFile('it isn\'t locked, and the library is');
  } else {
    throw new DamagedFile(`unknown encryption ${header.encryption}`);
  }
  let text;
  try { text = decoder.decode(await gunzip(data)); } catch { throw new DamagedFile('compressed data is damaged'); }
  try { return { header, body: JSON.parse(text) }; } catch { throw new DamagedFile('its changes are unreadable'); }
}

/* ------------------------------------------------------------------ files in pieces */

/** The compressed bytes in each piece of a streamed file. */
export const PIECE = 1 << 20;

/** @param {Uint8Array} prefix @param {number} index */
function pieceIv(prefix, index) {
  const iv = new Uint8Array(12);
  iv.set(prefix, 0);
  new DataView(iv.buffer).setUint32(8, index, false);
  return iv;
}

/** The header, the piece's number and whether it's the last, bound into its encryption. @param {Uint8Array} headerBytes @param {number} index @param {boolean} final */
function pieceAad(headerBytes, index, final) {
  const aad = new Uint8Array(headerBytes.length + 5);
  aad.set(headerBytes, 0);
  new DataView(aad.buffer).setUint32(headerBytes.length, index, false);
  aad[headerBytes.length + 4] = final ? 1 : 0;
  return aad;
}

/** @param {Uint8Array} bytes @param {boolean} final */
function frame(bytes, final) {
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, (bytes.length | (final ? 0x80000000 : 0)) >>> 0, true);
  out.set(bytes, 4);
  return out;
}

/** Bytes arriving in any size of chunk, taken out in the sizes asked for. */
class Bytes {
  constructor() {
    /** @type {Uint8Array[]} */
    this.parts = [];
    this.size = 0;
  }
  /** @param {Uint8Array} b */
  push(b) { if (b.length) { this.parts.push(b); this.size += b.length; } }
  /** @param {number} n */
  take(n) {
    const out = new Uint8Array(n);
    let at = 0;
    while (at < n) {
      const part = this.parts[0];
      const use = Math.min(part.length, n - at);
      out.set(part.subarray(0, use), at);
      at += use;
      if (use === part.length) this.parts.shift(); else this.parts[0] = part.subarray(use);
    }
    this.size -= n;
    return out;
  }
}

/**
 * A streamed file, as pieces to write one after another: the start, then each 1 MiB of
 * compressed bytes, framed (and encrypted, with a key). Nothing holds more than a few
 * pieces at once.
 * @param {Record<string, unknown>} header
 * @param {AsyncIterable<Uint8Array> | Iterable<Uint8Array>} chunks the bytes to send, in any size of chunk
 * @param {CryptoKey | null} [key]
 * @returns {AsyncGenerator<Uint8Array>}
 */
export async function* encodeStream(header, chunks, key = null) {
  const prefix = key ? crypto.getRandomValues(new Uint8Array(8)) : null;
  /** @type {Record<string, unknown>} */ const full = { ...header, format: FORMAT, compression: 'gzip', encryption: key ? 'aes-256-gcm-stream' : 'none', streamed: true };
  if (prefix) full.iv = b64.encode(prefix);
  const headerBytes = encoder.encode(JSON.stringify(full));
  yield start(headerBytes);

  const gz = new CompressionStream('gzip');
  const writer = gz.writable.getWriter();
  const reader = gz.readable.getReader();
  const feeding = (async () => {
    try {
      for await (const chunk of chunks) await writer.write(/** @type {any} */ (chunk));
      await writer.close();
    } catch (e) {
      await writer.abort(e).catch(() => {});
      throw e;
    }
  })();
  feeding.catch(() => {}); // surfaced below
  let index = 0;
  const emit = async (/** @type {Uint8Array} */ bytes, /** @type {boolean} */ final) => {
    const out = key && prefix
      ? new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: pieceIv(prefix, index), additionalData: pieceAad(headerBytes, index, final) }, key, /** @type {BufferSource} */ (bytes)))
      : bytes;
    index += 1;
    return frame(out, final);
  };
  const waiting = new Bytes();
  for (;;) {
    let next;
    try { next = await reader.read(); } catch (e) { await feeding; throw e; }
    if (next.done) break;
    waiting.push(next.value);
    while (waiting.size > PIECE) yield await emit(waiting.take(PIECE), false);
  }
  await feeding;
  yield await emit(waiting.take(waiting.size), true);
}

/**
 * Reads a streamed file from its pieces as they arrive. Returns the header at once, and
 * the bytes it holds, decompressed, as they're checked: a piece out of place, altered or
 * missing, or anything after the last, is refused (DamagedFile) before any byte after it.
 * @param {AsyncIterable<Uint8Array> | Iterable<Uint8Array>} source the file, in any size of chunk
 * @returns {Promise<{ header: any, bytes: (key?: CryptoKey | null) => AsyncGenerator<Uint8Array> }>}
 */
export async function decodeStream(source) {
  const it = /** @type {any} */ (source)[Symbol.asyncIterator] ? /** @type {AsyncIterable<Uint8Array>} */ (source)[Symbol.asyncIterator]() : /** @type {Iterable<Uint8Array>} */ (source)[Symbol.iterator]();
  const buffer = new Bytes();
  let ended = false;
  const need = async (/** @type {number} */ n) => {
    while (buffer.size < n && !ended) {
      const { value, done } = await it.next();
      if (done) { ended = true; break; }
      buffer.push(new Uint8Array(value));
    }
    if (buffer.size < n) throw new DamagedFile('cut short');
  };
  await need(8);
  const magic = buffer.take(4);
  if (MAGIC.some((b, i) => magic[i] !== b)) throw new DamagedFile('not a Seymour file');
  const length = new DataView(buffer.take(4).buffer).getUint32(0, true);
  if (length > 64 * 1024) throw new DamagedFile('header unreadable');
  await need(length);
  const headerBytes = buffer.take(length);
  let header;
  try { header = JSON.parse(decoder.decode(headerBytes)); } catch { throw new DamagedFile('header unreadable'); }
  checkFormat(header);
  if (!header.streamed) throw new DamagedFile('not a file in pieces');
  const encrypted = header.encryption === 'aes-256-gcm-stream';
  if (!encrypted && header.encryption !== 'none') throw new DamagedFile(`unknown encryption ${header.encryption}`);
  const prefix = encrypted ? b64.decode(header.iv) : null;

  return {
    header,
    async* bytes(key = null) {
      if (encrypted && !key) throw new WrongPassphrase();
      if (!encrypted && key) throw new DamagedFile('it isn\'t locked, and the library is');
      const gunz = new DecompressionStream('gzip');
      const writer = gunz.writable.getWriter();
      const reader = gunz.readable.getReader();
      const pump = (async () => {
        try {
          for (let index = 0, final = false; !final; index += 1) {
            await need(4);
            const word = new DataView(buffer.take(4).buffer).getUint32(0, true);
            final = (word & 0x80000000) !== 0;
            const size = word & 0x7fffffff;
            if (size > PIECE + 64) throw new DamagedFile('a piece too large');
            await need(size);
            let piece = buffer.take(size);
            if (encrypted && key && prefix) {
              try {
                piece = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: pieceIv(prefix, index), additionalData: pieceAad(headerBytes, index, final) }, key, /** @type {BufferSource} */ (piece)));
              } catch {
                throw new DamagedFile('a piece was altered, moved, or locked with a different key');
              }
            }
            await writer.write(/** @type {any} */ (piece));
          }
          if (buffer.size || !(await it.next()).done) throw new DamagedFile('extra data after the end');
          await writer.close();
        } catch (e) {
          await writer.abort(e).catch(() => {}); // wakes the reader below
          throw e;
        }
      })();
      pump.catch(() => {}); // surfaced below
      for (;;) {
        let chunk;
        try { chunk = await reader.read(); } catch { await pump; throw new DamagedFile('compressed data is damaged'); }
        if (chunk.done) break;
        yield chunk.value;
      }
      await pump;
    },
  };
}

/* ------------------------------------------------------------------ the passphrase */

/** Argon2id's settings for a new passphrase: kept in library.json, so they can be raised later. */
export const ARGON2 = Object.freeze({ name: 'argon2id', memoryKiB: 65536, passes: 3, parallelism: 1 });
/** What a new passphrase uses: ARGON2, unless a test asks for less. */
export const KDF = { ...ARGON2 };

/** @param {string} libraryId */
const keyLabel = (libraryId) => encoder.encode(`seymour-library-key:${libraryId}`);

/**
 * The key a passphrase makes, which wraps the library's key.
 * @param {string} passphrase @param {{ name: string, memoryKiB: number, passes: number, parallelism: number, salt: string }} kdf
 */
async function wrappingKey(passphrase, kdf) {
  if (kdf?.name !== 'argon2id') throw new NewerVersion(`a passphrase made with ${kdf?.name}`);
  const { argon2id } = await import('hash-wasm');
  const bits = await argon2id({
    password: passphrase.normalize('NFC'), salt: b64.decode(kdf.salt), iterations: kdf.passes, memorySize: kdf.memoryKiB,
    parallelism: kdf.parallelism, hashLength: 32, outputType: 'binary',
  });
  return crypto.subtle.importKey('raw', /** @type {BufferSource} */ (bits), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/**
 * A backup file's own key, from a passphrase you give it (Back up now, December 16): Argon2id
 * with a new random salt for each file, kept in the file's header (which is authenticated with
 * every piece), so the file opens with that passphrase alone, on any device.
 * @param {string} passphrase @param {{ name: string, memoryKiB: number, passes: number, parallelism: number, salt: string } | null} [kdf] the file's, to open it; none for a new file
 * @returns {Promise<{ key: CryptoKey, kdf: { name: string, memoryKiB: number, passes: number, parallelism: number, salt: string } }>}
 */
export async function fileKey(passphrase, kdf = null) {
  const settings = kdf ?? { ...KDF, salt: b64.encode(crypto.getRandomValues(new Uint8Array(16))) };
  if (typeof settings.salt !== 'string' || !(settings.memoryKiB >= 8 && settings.memoryKiB <= 1 << 21) || !(settings.passes >= 1 && settings.passes <= 20) || !(settings.parallelism >= 1 && settings.parallelism <= 8)) throw new DamagedFile('its passphrase settings are unreadable');
  return { key: await wrappingKey(passphrase, settings), kdf: { name: settings.name, memoryKiB: settings.memoryKiB, passes: settings.passes, parallelism: settings.parallelism, salt: settings.salt } };
}

/** The library's key, wrapped with a passphrase. @param {Uint8Array} raw @param {string} passphrase @param {string} libraryId */
async function wrap(raw, passphrase, libraryId, kdfSettings = KDF) {
  const kdf = { ...kdfSettings, salt: b64.encode(crypto.getRandomValues(new Uint8Array(16))) };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: keyLabel(libraryId) }, await wrappingKey(passphrase, kdf), /** @type {BufferSource} */ (raw)));
  return { kdf, iv: b64.encode(iv), wrappedKey: b64.encode(wrapped) };
}

/** @param {string} passphrase @param {string} libraryId @param {any} encryption library.json's */
async function unwrap(passphrase, libraryId, encryption) {
  const kek = await wrappingKey(passphrase, encryption.kdf);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.decode(encryption.iv), additionalData: keyLabel(libraryId) }, kek, /** @type {BufferSource} */ (b64.decode(encryption.wrappedKey))));
  } catch {
    throw new WrongPassphrase();
  }
}

/** A usable key that can never be read out. @param {Uint8Array} raw */
const useKey = (raw) => crypto.subtle.importKey('raw', /** @type {BufferSource} */ (raw), 'AES-GCM', false, ['encrypt', 'decrypt']);

/**
 * Locks a library: a new random key, wrapped with the passphrase. Returns what goes in
 * library.json's "encryption", and the key, which can't be read out.
 * @param {string} passphrase @param {string} libraryId
 */
export async function lockLibrary(passphrase, libraryId) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  try {
    const keyId = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
    return { encryption: { keyId, ...(await wrap(raw, passphrase, libraryId)) }, key: await useKey(raw) };
  } finally { raw.fill(0); }
}

/**
 * The library's key, unlocked by its passphrase; WrongPassphrase if it doesn't fit.
 * @param {string} passphrase @param {string} libraryId @param {any} encryption library.json's
 */
export async function unlockLibrary(passphrase, libraryId, encryption) {
  const raw = await unwrap(passphrase, libraryId, encryption);
  try { return await useKey(raw); } finally { raw.fill(0); }
}

/**
 * The same key wrapped with a new passphrase: what library.json's "encryption" becomes.
 * Every file stays readable, since the key itself doesn't change.
 * @param {string} current @param {string} next @param {string} libraryId @param {any} encryption library.json's
 */
export async function changePassphrase(current, next, libraryId, encryption) {
  const raw = await unwrap(current, libraryId, encryption);
  try { return { ...encryption, ...(await wrap(raw, next, libraryId)) }; } finally { raw.fill(0); }
}

/* ------------------------------------------------------------------ removing the passphrase */

const proofText = (/** @type {string} */ libraryId, /** @type {string} */ keyId) => encoder.encode(`seymour-passphrase-removed:${libraryId}:${keyId}`);

/**
 * Proof that a device holding a library's key took its passphrase away (docs/sync.md,
 * "Encryption"): a fixed text naming the library and the key, sealed with that key. Only
 * a device that can open the library's files can make one, so a library.json that stops
 * saying it's locked without it is refused. Bound to the key id, so an old proof can't
 * unlock a library locked again since with a new key.
 * @param {CryptoKey} key @param {string} libraryId @param {string} keyId
 */
export async function removalProof(key, libraryId, keyId) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const text = proofText(libraryId, keyId);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: /** @type {BufferSource} */ (text) }, key, /** @type {BufferSource} */ (text)));
  return { keyId, iv: b64.encode(iv), sealed: b64.encode(sealed) };
}

/** Whether a removal proof was made with this key, for this library and key id. @param {CryptoKey} key @param {string} libraryId @param {any} proof */
export async function checkRemovalProof(key, libraryId, proof) {
  if (!proof || typeof proof.keyId !== 'string' || typeof proof.iv !== 'string' || typeof proof.sealed !== 'string') return false;
  const text = proofText(libraryId, proof.keyId);
  try {
    const opened = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: /** @type {BufferSource} */ (b64.decode(proof.iv)), additionalData: /** @type {BufferSource} */ (text) }, key, /** @type {BufferSource} */ (b64.decode(proof.sealed))));
    return opened.length === text.length && opened.every((b, i) => b === text[i]);
  } catch { return false; }
}
