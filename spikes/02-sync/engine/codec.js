// Seymour's sync files: compression, optional encryption, and the passphrase.
//
// Every file Seymour writes to the cloud has the same shape:
//
//   "SEY1" | header length (4 bytes, little-endian) | header (JSON) | body
//
// The header says what the file is (a device's changes, or a snapshot of the whole
// library), which library and device it belongs to, and how the body is protected. The
// body is gzip-compressed JSON. With a passphrase, the body is also encrypted with
// AES-256-GCM, and the header is bound into the encryption so it can't be altered or
// moved to another library without the file failing to open.
//
// Snapshots can be far larger than memory allows on a phone, so they're streamed: the
// body is JSON Lines, compressed as a stream, cut into 1 MiB pieces, and each piece is
// encrypted on its own (numbered, with the last one marked, so pieces can't be dropped,
// reordered or added). Nothing ever holds the whole library in memory at once.
//
// The passphrase never leaves the device. It unlocks a random library key, stored in
// library.json wrapped (encrypted) by a key derived from the passphrase with Argon2id.
// Changing the passphrase only rewraps that key; files never need re-encrypting.

const MAGIC = new Uint8Array([0x53, 0x45, 0x59, 0x31]); // "SEY1"
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class WrongPassphrase extends Error {
  constructor() { super('That passphrase does not unlock this library.'); this.name = 'WrongPassphrase'; }
}
export class DamagedFile extends Error {
  constructor(why) { super(`This sync file can't be read: ${why}`); this.name = 'DamagedFile'; }
}

export const b64 = {
  encode: (bytes) => btoa(String.fromCharCode(...bytes)),
  decode: (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
};

async function streamThrough(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export const gzip = (bytes) => streamThrough(bytes, new CompressionStream('gzip'));
export const gunzip = (bytes) => streamThrough(bytes, new DecompressionStream('gzip'));

/* ------------------------------------------------------------- passphrase */

// Argon2id settings: 64 MiB of memory, 3 passes. Stored with each library, so they can
// be raised later without breaking existing libraries.
export const ARGON2_DEFAULTS = { name: 'argon2id', memoryKiB: 65536, passes: 3, parallelism: 1 };

let argon2Impl = null;
// The Argon2 implementation (hash-wasm) is passed in, so this module runs the same in
// the browser and in Node tests.
export function useArgon2(fn) { argon2Impl = fn; }

async function deriveWrappingKey(passphrase, kdf) {
  const salt = b64.decode(kdf.salt);
  let bits;
  if (kdf.name === 'argon2id') {
    if (!argon2Impl) throw new Error('Argon2 is not loaded');
    bits = await argon2Impl({
      password: passphrase.normalize('NFC'), salt, iterations: kdf.passes, memorySize: kdf.memoryKiB,
      parallelism: kdf.parallelism, hashLength: 32, outputType: 'binary',
    });
  } else if (kdf.name === 'pbkdf2-sha256') {
    const base = await crypto.subtle.importKey('raw', encoder.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: kdf.iterations }, base, 256));
  } else {
    throw new Error(`Unknown key derivation: ${kdf.name}`);
  }
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

// Sets up encryption for a new library. Returns what goes in library.json and the key.
export async function createEncryption(passphrase, libraryId, kdfSettings = ARGON2_DEFAULTS) {
  const kdf = { ...kdfSettings, salt: b64.encode(crypto.getRandomValues(new Uint8Array(16))) };
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const wrapping = await deriveWrappingKey(passphrase, kdf);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(`seymour-library-key:${libraryId}`) }, wrapping, raw));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  raw.fill(0);
  return { params: { kdf, iv: b64.encode(iv), wrappedKey: b64.encode(wrapped) }, key };
}

// Unlocks an existing library's key; throws WrongPassphrase if it doesn't fit.
export async function openEncryption(passphrase, libraryId, params) {
  const wrapping = await deriveWrappingKey(passphrase, params.kdf);
  let raw;
  try {
    raw = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64.decode(params.iv), additionalData: encoder.encode(`seymour-library-key:${libraryId}`) },
      wrapping, b64.decode(params.wrappedKey)));
  } catch {
    throw new WrongPassphrase();
  }
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  raw.fill(0);
  return key;
}

/* ------------------------------------------------------------------ files */

// key: the library's CryptoKey, or null for an unencrypted library.
export async function encodeFile(header, body, key) {
  const fullHeader = { ...header, format: 1, compression: 'gzip', encryption: key ? 'aes-256-gcm' : 'none' };
  let iv = null;
  if (key) {
    iv = crypto.getRandomValues(new Uint8Array(12));
    fullHeader.iv = b64.encode(iv);
  }
  const headerBytes = encoder.encode(JSON.stringify(fullHeader));
  let payload = await gzip(encoder.encode(JSON.stringify(body)));
  if (key) {
    payload = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: headerBytes }, key, payload));
  }
  const out = new Uint8Array(8 + headerBytes.length + payload.length);
  out.set(MAGIC, 0);
  new DataView(out.buffer).setUint32(4, headerBytes.length, true);
  out.set(headerBytes, 8);
  out.set(payload, 8 + headerBytes.length);
  return out;
}

// Reads just the header, without decrypting.
export function readHeader(bytes) {
  if (bytes.length < 8 || MAGIC.some((b, i) => bytes[i] !== b)) throw new DamagedFile('not a Seymour file');
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  if (8 + length > bytes.length) throw new DamagedFile('cut short');
  const headerBytes = bytes.subarray(8, 8 + length);
  let header;
  try { header = JSON.parse(decoder.decode(headerBytes)); } catch { throw new DamagedFile('header unreadable'); }
  if (header.format !== 1) throw new DamagedFile(`made by a newer Seymour (format ${header.format})`);
  return { header, headerBytes, payload: bytes.subarray(8 + length) };
}

export async function decodeFile(bytes, key) {
  const { header, headerBytes, payload } = readHeader(bytes);
  let data = payload;
  if (header.encryption === 'aes-256-gcm') {
    if (!key) throw new WrongPassphrase();
    try {
      data = new Uint8Array(await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: b64.decode(header.iv), additionalData: headerBytes }, key, payload));
    } catch {
      throw new DamagedFile('it was altered, cut short, or locked with a different key');
    }
  } else if (header.encryption !== 'none') {
    throw new DamagedFile(`unknown encryption ${header.encryption}`);
  }
  let text;
  try { text = decoder.decode(await gunzip(data)); } catch { throw new DamagedFile('compressed data is damaged'); }
  return { header, body: JSON.parse(text) };
}

/* ------------------------------------------------------- streamed files */

const PIECE = 1 << 20; // 1 MiB of compressed data per encrypted piece

function pieceIv(prefix, index) {
  const iv = new Uint8Array(12);
  iv.set(prefix, 0);
  new DataView(iv.buffer).setUint32(8, index, false);
  return iv;
}

function pieceAad(headerBytes, index, final) {
  const aad = new Uint8Array(headerBytes.length + 5);
  aad.set(headerBytes, 0);
  const view = new DataView(aad.buffer);
  view.setUint32(headerBytes.length, index, false);
  aad[headerBytes.length + 4] = final ? 1 : 0;
  return aad;
}

function frame(bytes, final) {
  // Each piece: length (4 bytes, top bit marks the last piece) then the bytes.
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, bytes.length | (final ? 0x80000000 : 0), true);
  out.set(bytes, 4);
  return out;
}

// Yields the file as a series of byte pieces. records: any (async) iterable of JSON values.
export async function* encodeStream(header, records, key) {
  const prefix = key ? crypto.getRandomValues(new Uint8Array(8)) : null;
  const fullHeader = { ...header, format: 1, compression: 'gzip', encryption: key ? 'aes-256-gcm-stream' : 'none', streamed: true };
  if (prefix) fullHeader.iv = b64.encode(prefix);
  const headerBytes = encoder.encode(JSON.stringify(fullHeader));
  const start = new Uint8Array(8 + headerBytes.length);
  start.set(MAGIC, 0);
  new DataView(start.buffer).setUint32(4, headerBytes.length, true);
  start.set(headerBytes, 8);
  yield start;

  // Compress the records as they come, collecting compressed bytes into pieces.
  const gz = new CompressionStream('gzip');
  const writer = gz.writable.getWriter();
  const reader = gz.readable.getReader();
  const feeding = (async () => {
    let batch = '';
    for await (const record of records) {
      batch += JSON.stringify(record) + '\n';
      if (batch.length >= 256 * 1024) { await writer.write(encoder.encode(batch)); batch = ''; }
    }
    if (batch) await writer.write(encoder.encode(batch));
    await writer.close();
  })();

  let index = 0;
  const emit = async (bytes, final) => {
    const out = key
      ? new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: pieceIv(prefix, index), additionalData: pieceAad(headerBytes, index, final) }, key, bytes))
      : bytes;
    index += 1;
    return frame(out, final);
  };
  // Compressed output arrives in small chunks; gather them into whole pieces.
  let parts = [];
  let size = 0;
  const gather = (n) => {
    const out = new Uint8Array(n);
    let at = 0;
    while (at < n) {
      const part = parts[0];
      const use = Math.min(part.length, n - at);
      out.set(part.subarray(0, use), at);
      at += use;
      if (use === part.length) parts.shift(); else parts[0] = part.subarray(use);
    }
    size -= n;
    return out;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    while (size > PIECE) yield await emit(gather(PIECE), false);
  }
  await feeding;
  yield await emit(gather(size), true);
  parts = null;
}

// Reads a streamed file from any (async) iterable of byte pieces. Returns the header and
// an async iterator of records.
export async function decodeStream(source) {
  const it = source[Symbol.asyncIterator] ? source[Symbol.asyncIterator]() : source[Symbol.iterator]();
  let buffer = new Uint8Array(0);
  let ended = false;
  const need = async (n) => {
    while (buffer.length < n && !ended) {
      const { value, done } = await it.next();
      if (done) { ended = true; break; }
      const joined = new Uint8Array(buffer.length + value.length);
      joined.set(buffer, 0);
      joined.set(value, buffer.length);
      buffer = joined;
    }
    if (buffer.length < n) throw new DamagedFile('cut short');
  };
  const take = (n) => { const out = buffer.slice(0, n); buffer = buffer.slice(n); return out; };

  await need(8);
  if (MAGIC.some((b, i) => buffer[i] !== b)) throw new DamagedFile('not a Seymour file');
  const headerLength = new DataView(buffer.buffer, buffer.byteOffset).getUint32(4, true);
  take(8);
  await need(headerLength);
  const headerBytes = take(headerLength);
  const header = JSON.parse(decoder.decode(headerBytes));
  if (header.format !== 1 || !header.streamed) throw new DamagedFile('not a streamed file');
  const encrypted = header.encryption === 'aes-256-gcm-stream';
  const prefix = encrypted ? b64.decode(header.iv) : null;

  return {
    header,
    async *records(key) {
      if (encrypted && !key) throw new WrongPassphrase();
      const gunz = new DecompressionStream('gzip');
      const writer = gunz.writable.getWriter();
      const reader = gunz.readable.pipeThrough(new TextDecoderStream()).getReader();
      const pump = (async () => {
        try {
          for (let index = 0, final = false; !final; index += 1) {
            await need(4);
            const word = new DataView(buffer.buffer, buffer.byteOffset).getUint32(0, true);
            take(4);
            final = (word & 0x80000000) !== 0;
            const length = word & 0x7fffffff;
            await need(length);
            let piece = take(length);
            if (encrypted) {
              try {
                piece = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: pieceIv(prefix, index), additionalData: pieceAad(headerBytes, index, final) }, key, piece));
              } catch {
                throw new DamagedFile('it was altered, cut short, or locked with a different key');
              }
            }
            await writer.write(piece);
          }
          await need(0);
          if (buffer.length || !(await it.next()).done) throw new DamagedFile('extra data after the end');
          await writer.close();
        } catch (e) {
          await writer.abort(e).catch(() => {}); // wakes the reader below
          throw e;
        }
      })();
      pump.catch(() => {}); // surfaced below
      let carry = '';
      for (;;) {
        let chunk;
        try { chunk = await reader.read(); } catch { await pump; throw new DamagedFile('compressed data is damaged'); }
        if (chunk.done) break;
        carry += chunk.value;
        let nl;
        while ((nl = carry.indexOf('\n')) >= 0) {
          const line = carry.slice(0, nl);
          carry = carry.slice(nl + 1);
          if (line) yield JSON.parse(line);
        }
      }
      await pump;
      if (carry.trim()) yield JSON.parse(carry);
    },
  };
}
