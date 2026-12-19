// The few EXIF details Seymour reads from a JPEG photo, on the device: when it was taken and the
// camera's make and model. Location (GPS) is deliberately not read, so a photo's place is saved only
// when you type it. Nothing is uploaded.

/**
 * @param {ArrayBuffer} buf the start of the file (the first 128 KB is plenty)
 * @returns {{ taken: string | null, make: string | null, model: string | null }} taken as "YYYY-MM-DDTHH:MM:SS" local time
 */
export function readExif(buf) {
  const none = { taken: null, make: null, model: null };
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return none;
  let at = 2;
  while (at + 4 <= v.byteLength) {
    if (v.getUint8(at) !== 0xff) return none;
    const marker = v.getUint8(at + 1);
    const len = v.getUint16(at + 2);
    if (marker === 0xe1 && at + 10 <= v.byteLength && v.getUint32(at + 4) === 0x45786966 && v.getUint16(at + 8) === 0) return fromTiff(v, at + 10, Math.min(v.byteLength, at + 2 + len)) ?? none;
    if (marker === 0xda || len < 2) return none;
    at += 2 + len;
  }
  return none;
}

/** @param {DataView} v @param {number} tiff @param {number} end */
function fromTiff(v, tiff, end) {
  if (tiff + 8 > end) return null;
  const order = v.getUint16(tiff);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const le = order === 0x4949;
  const u16 = (/** @type {number} */ o) => (tiff + o + 2 <= end ? v.getUint16(tiff + o, le) : 0);
  const u32 = (/** @type {number} */ o) => (tiff + o + 4 <= end ? v.getUint32(tiff + o, le) : 0);
  /** @returns {Map<number, { type: number, count: number, at: number }>} */
  const ifd = (/** @type {number} */ o) => {
    const out = new Map();
    const n = u16(o);
    for (let i = 0; i < n && i < 500; i++) {
      const e = o + 2 + i * 12;
      if (tiff + e + 12 > end) break;
      out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
    }
    return out;
  };
  const text = (/** @type {{ type: number, count: number, at: number } | undefined} */ e) => {
    if (!e || e.type !== 2 || e.count > 200) return null;
    const o = e.count <= 4 ? e.at : u32(e.at);
    let s = '';
    for (let i = 0; i < e.count && tiff + o + i < end; i++) { const c = v.getUint8(tiff + o + i); if (!c) break; s += String.fromCharCode(c); }
    return s.trim() || null;
  };
  const zero = ifd(u32(4));
  const exifAt = zero.get(0x8769);
  const exif = exifAt ? ifd(u32(exifAt.at)) : new Map();
  const raw = text(exif.get(0x9003)) ?? text(zero.get(0x0132));
  const m = raw?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  return { taken: m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null, make: text(zero.get(0x010f)), model: text(zero.get(0x0110)) };
}
