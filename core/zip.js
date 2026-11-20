// Reading a .zip file's text files (R13: Letterboxd and Trakt hand over their exports as
// zips). Stored and deflated entries only, which is all an export uses; read with the
// platform's own DecompressionStream, in the browser and in Node alike.

/** How much of a zip is read at most: an export is a few megabytes. */
const MAX_BYTES = 64 * 1024 * 1024;

/**
 * The files in a zip, by name, each read as text when asked.
 * @param {Uint8Array} bytes
 * @returns {{ name: string, modified: number | null, text: () => Promise<string>, bytes: () => Promise<Uint8Array> }[]}
 */
export function readZip(bytes) {
  if (bytes.length > MAX_BYTES) throw new Error('That file is too big to be an export.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end of central directory record, searched for from the end (a comment can follow it).
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65_535); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('Not a zip file.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  /** @type {{ name: string, modified: number | null, text: () => Promise<string>, bytes: () => Promise<Uint8Array> }[]} */
  const files = [];
  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('A damaged zip file.');
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    // When the file was last changed, as the zip's maker said (MS-DOS time, local).
    const t = view.getUint16(at + 12, true);
    const d = view.getUint16(at + 14, true);
    const modified = d ? new Date(1980 + (d >> 9), ((d >> 5) & 15) - 1, d & 31, t >> 11, (t >> 5) & 63, (t & 31) * 2).getTime() : null;
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + comment;
    if (name.endsWith('/') || (method !== 0 && method !== 8)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    const inflate = () => new Response(new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (data.slice())]).stream().pipeThrough(new DecompressionStream('deflate-raw')));
    files.push({
      name,
      modified,
      text: async () => (method === 0 ? decoder.decode(data) : inflate().text()),
      // A zip inside the zip (Notion splits a big export into parts that way).
      bytes: async () => (method === 0 ? data.slice() : new Uint8Array(await inflate().arrayBuffer())),
    });
  }
  return files;
}

/** Whether these bytes start like a zip file. @param {Uint8Array} bytes */
export const isZip = (bytes) => bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
