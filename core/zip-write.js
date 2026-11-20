// Writing a .zip file in the browser (R15 step 5: Take it all out). Text files are
// deflated with the platform's own CompressionStream; files that are already compressed
// (an episode's audio) are stored as they are, read in pieces, so a big one never has to
// sit in memory: the zip is a Blob made of its parts. Past 4 GB, or 65,535 files, it's
// written as Zip64, which every current unzip tool reads. Names are UTF-8.

/** @type {Uint32Array | null} */ let table = null;
/** The CRC-32 a zip keeps of each file, carried on from crc. @param {Uint8Array} bytes @param {number} [crc] */
export function crc32(bytes, crc = 0) {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  }
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < bytes.length; i += 1) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A Blob's CRC-32, read a piece at a time. @param {Blob} blob */
async function crcOfBlob(blob) {
  let crc = 0;
  const reader = /** @type {ReadableStreamDefaultReader<Uint8Array>} */ (blob.stream().getReader());
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return crc;
    crc = crc32(value, crc);
  }
}

/** Bytes deflated (raw, as a zip keeps them). @param {Uint8Array} bytes */
async function deflate(bytes) {
  const stream = new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (bytes)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A file's time as MS-DOS writes it (local time, two-second steps, from 1980). @param {number} ms */
function dosTime(ms) {
  const d = new Date(Math.max(ms, new Date(1980, 0, 1).getTime()));
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

const MAX32 = 0xffffffff;

/**
 * @typedef {{ name: string, data: string | Uint8Array | Blob, modified?: number, store?: boolean }} ZipEntry
 *   store: keep it as it is (already compressed); a Blob is always stored
 */

/**
 * A zip of these files, as a Blob.
 * @param {ZipEntry[]} entries
 * @param {{ zip64?: boolean, now?: number, onProgress?: (done: number, of: number) => void }} [o] zip64: write Zip64 records even when it's small (for the tests)
 * @returns {Promise<Blob>}
 */
export async function makeZip(entries, o = {}) {
  const enc = new TextEncoder();
  const now = o.now ?? Date.now();
  /** @type {BlobPart[]} */ const parts = [];
  /** @type {{ name: Uint8Array, crc: number, size: number, packed: number, offset: number, method: number, time: number, date: number }[]} */ const done = [];
  let offset = 0;
  const forced = Boolean(o.zip64);
  for (const [i, e] of entries.entries()) {
    const name = enc.encode(e.name);
    const { time, date } = dosTime(e.modified ?? now);
    /** @type {Uint8Array | Blob} */ let body;
    let crc;
    let size;
    let method;
    if (e.data instanceof Blob) {
      body = e.data; size = e.data.size; crc = await crcOfBlob(e.data); method = 0;
    } else {
      const raw = typeof e.data === 'string' ? enc.encode(e.data) : e.data;
      size = raw.length; crc = crc32(raw);
      const packed = e.store ? raw : await deflate(raw);
      // Deflating doesn't always help: what's smaller is kept.
      if (!e.store && packed.length < raw.length) { body = packed; method = 8; } else { body = raw; method = 0; }
    }
    const packed = body instanceof Blob ? body.size : body.length;
    const big = forced || size >= MAX32 || packed >= MAX32;
    const local = new DataView(new ArrayBuffer(30 + (big ? 20 : 0)));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, big ? 45 : 20, true);
    local.setUint16(6, 0x0800, true); // names in UTF-8
    local.setUint16(8, method, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, big ? MAX32 : packed, true);
    local.setUint32(22, big ? MAX32 : size, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, big ? 20 : 0, true);
    const head = new Uint8Array(local.buffer);
    if (big) {
      const x = new DataView(local.buffer, 30);
      x.setUint16(0, 0x0001, true); x.setUint16(2, 16, true);
      x.setBigUint64(4, BigInt(size), true); x.setBigUint64(12, BigInt(packed), true);
    }
    // The name goes between the header and its extra field.
    parts.push(head.subarray(0, 30), /** @type {BlobPart} */ (name), head.subarray(30), /** @type {BlobPart} */ (body));
    done.push({ name, crc, size, packed, offset, method, time, date });
    offset += head.length + name.length + packed;
    o.onProgress?.(i + 1, entries.length);
  }
  const dirStart = offset;
  for (const f of done) {
    const big = forced || f.size >= MAX32 || f.packed >= MAX32 || f.offset >= MAX32;
    const dir = new DataView(new ArrayBuffer(46 + (big ? 28 : 0)));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, (3 << 8) | (big ? 45 : 20), true); // made on Unix, so file modes read normally
    dir.setUint16(6, big ? 45 : 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, f.method, true);
    dir.setUint16(12, f.time, true);
    dir.setUint16(14, f.date, true);
    dir.setUint32(16, f.crc, true);
    dir.setUint32(20, big ? MAX32 : f.packed, true);
    dir.setUint32(24, big ? MAX32 : f.size, true);
    dir.setUint16(28, f.name.length, true);
    dir.setUint16(30, big ? 28 : 0, true);
    dir.setUint32(38, (0o100644 << 16) >>> 0, true); // an ordinary file, readable by all
    dir.setUint32(42, big ? MAX32 : f.offset, true);
    const head = new Uint8Array(dir.buffer);
    if (big) {
      const x = new DataView(dir.buffer, 46);
      x.setUint16(0, 0x0001, true); x.setUint16(2, 24, true);
      x.setBigUint64(4, BigInt(f.size), true); x.setBigUint64(12, BigInt(f.packed), true); x.setBigUint64(20, BigInt(f.offset), true);
    }
    parts.push(head.subarray(0, 46), /** @type {BlobPart} */ (f.name), head.subarray(46));
    offset += head.length + f.name.length;
  }
  const dirSize = offset - dirStart;
  const big = forced || done.length >= 0xffff || dirStart >= MAX32 || dirSize >= MAX32;
  if (big) {
    const z = new DataView(new ArrayBuffer(56 + 20));
    z.setUint32(0, 0x06064b50, true);
    z.setBigUint64(4, 44n, true);
    z.setUint16(12, (3 << 8) | 45, true);
    z.setUint16(14, 45, true);
    z.setBigUint64(24, BigInt(done.length), true);
    z.setBigUint64(32, BigInt(done.length), true);
    z.setBigUint64(40, BigInt(dirSize), true);
    z.setBigUint64(48, BigInt(dirStart), true);
    z.setUint32(56, 0x07064b50, true);
    z.setBigUint64(64, BigInt(offset), true);
    z.setUint32(72, 1, true);
    parts.push(new Uint8Array(z.buffer));
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, big ? 0xffff : done.length, true);
  end.setUint16(10, big ? 0xffff : done.length, true);
  end.setUint32(12, big ? MAX32 : dirSize, true);
  end.setUint32(16, big ? MAX32 : dirStart, true);
  parts.push(new Uint8Array(end.buffer));
  return new Blob(parts, { type: 'application/zip' });
}
