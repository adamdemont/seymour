// Scanned pages as one PDF (Core > Files, December 20): each page a JPEG, fitted to a US Letter
// page (portrait or landscape, whichever the photo is) with a quarter-inch margin, written by
// hand in PDF 1.4 (JPEGs go in as they are, DCTDecode), so no library is needed and the file
// opens in every PDF reader. Made on the device: nothing is sent anywhere.

/** @typedef {{ jpeg: Uint8Array, width: number, height: number }} Page */

const LETTER = /** @type {const} */ ([612, 792]); // points, 8.5 x 11 in
const MARGIN = 18;

/** One PDF of these pages. @param {Page[]} pages @param {{ title?: string }} [o] @returns {Uint8Array} */
export function pagesToPdf(pages, o = {}) {
  if (!pages.length) throw new Error('No pages');
  const enc = new TextEncoder();
  /** @type {Uint8Array[]} */ const chunks = [];
  /** @type {number[]} */ const offsets = [];
  let at = 0;
  const put = (/** @type {Uint8Array | string} */ x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); at += b.length; };
  const object = (/** @type {number} */ n, /** @type {string} */ body, /** @type {Uint8Array} */ stream = new Uint8Array(0)) => {
    offsets[n] = at;
    put(`${n} 0 obj\n${body}`);
    if (stream.length) { put('\nstream\n'); put(stream); put('\nendstream'); }
    put('\nendobj\n');
  };
  // Objects: 1 catalog, 2 pages, 3 info, then per page: page, image, contents.
  const kids = pages.map((_, i) => 4 + i * 3);
  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // a binary comment, so tools treat the file as binary
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  object(3, `<< /Producer (Seymour) /Title (${pdfText(o.title ?? 'Scan')}) >>`);
  pages.forEach((p, i) => {
    const n = 4 + i * 3;
    const [pw, ph] = p.width > p.height ? [LETTER[1], LETTER[0]] : LETTER;
    const scale = Math.min((pw - 2 * MARGIN) / p.width, (ph - 2 * MARGIN) / p.height);
    const w = round(p.width * scale);
    const h = round(p.height * scale);
    const x = round((pw - w) / 2);
    const y = round((ph - h) / 2);
    const draw = enc.encode(`q ${w} 0 0 ${h} ${x} ${y} cm /Im0 Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
    object(n + 1, `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
    object(n + 2, `<< /Length ${draw.length} >>`, draw);
  });
  const count = 4 + pages.length * 3;
  const xref = at;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) put(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(at);
  let o2 = 0;
  for (const c of chunks) { out.set(c, o2); o2 += c.length; }
  return out;
}

/** Two decimals at most. @param {number} n */
const round = (n) => Math.round(n * 100) / 100;

/** A PDF string's text: ASCII, with ( ) \ escaped. @param {string} s */
const pdfText = (s) => s.replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, (c) => `\\${c}`).slice(0, 200);
