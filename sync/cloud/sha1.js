// SHA-1 a piece at a time. Box's chunked upload asks for the SHA-1 of the whole file when
// it's committed, and the browser's own SHA-1 (crypto.subtle) only takes all the bytes at
// once, which for a 70 MB snapshot means holding it all. Box checks the file with it; it
// isn't used for anything that needs a strong hash.

const H0 = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];

export class Sha1 {
  constructor() {
    this.h = Uint32Array.from(H0);
    this.block = new Uint8Array(64);
    this.used = 0;
    this.length = 0;
    this.w = new Uint32Array(80);
  }

  /** @param {Uint8Array} bytes */
  update(bytes) {
    this.length += bytes.length;
    let i = 0;
    if (this.used) {
      const take = Math.min(64 - this.used, bytes.length);
      this.block.set(bytes.subarray(0, take), this.used);
      this.used += take;
      i = take;
      if (this.used < 64) return this;
      this.compress(this.block, 0);
      this.used = 0;
    }
    for (; i + 64 <= bytes.length; i += 64) this.compress(bytes, i);
    if (i < bytes.length) { this.block.set(bytes.subarray(i), 0); this.used = bytes.length - i; }
    return this;
  }

  /** @returns {Uint8Array} the 20-byte digest */
  digest() {
    const bits = this.length * 8;
    const tail = new Uint8Array(this.used < 56 ? 64 : 128);
    tail.set(this.block.subarray(0, this.used));
    tail[this.used] = 0x80;
    const view = new DataView(tail.buffer);
    view.setUint32(tail.length - 8, Math.floor(bits / 2 ** 32));
    view.setUint32(tail.length - 4, bits >>> 0);
    for (let i = 0; i < tail.length; i += 64) this.compress(tail, i);
    const out = new Uint8Array(20);
    const o = new DataView(out.buffer);
    for (let j = 0; j < 5; j += 1) o.setUint32(j * 4, this.h[j]);
    return out;
  }

  /** @param {Uint8Array} b @param {number} at */
  compress(b, at) {
    const w = this.w;
    for (let t = 0; t < 16; t += 1) { const p = at + t * 4; w[t] = (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]; }
    for (let t = 16; t < 80; t += 1) { const x = w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16]; w[t] = (x << 1) | (x >>> 31); }
    let [a, bb, c, d, e] = this.h;
    for (let t = 0; t < 80; t += 1) {
      const f = t < 20 ? (bb & c) | (~bb & d) : t < 40 ? bb ^ c ^ d : t < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
      const k = t < 20 ? 0x5a827999 : t < 40 ? 0x6ed9eba1 : t < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const tmp = (((a << 5) | (a >>> 27)) + f + e + k + w[t]) >>> 0;
      e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = tmp;
    }
    this.h[0] += a; this.h[1] += bb; this.h[2] += c; this.h[3] += d; this.h[4] += e;
  }
}

/** Base64, for Box's Digest header ("sha=<base64>"). @param {Uint8Array} bytes */
export const base64 = (bytes) => btoa(String.fromCharCode(...bytes));
