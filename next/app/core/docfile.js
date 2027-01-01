// True Word (.docx) and PDF files from a page's parts, made on the device with nothing installed. No drawing here.
// parts: [{ k: 'h1' | 'h2' | 'p' | 'li' | 'gap', s, bold }], as modules/paper.js reads them from plain text.
const utf = new TextEncoder();
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const le = (...pairs) => { const out = []; for (const [n, size] of pairs) for (let i = 0; i < size; i++) out.push(Math.floor(n / 2 ** (8 * i)) & 255); return Uint8Array.from(out); };
const join = (list) => { const out = new Uint8Array(list.reduce((a, b) => a + b.length, 0)); let at = 0; for (const b of list) { out.set(b, at); at += b.length; } return out; };

/** A zip file with nothing squeezed. files: [[name, text or bytes]] */
export function zip(files, when = new Date()) {
  const time = [(when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), 2]; const day = [((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(), 2];
  const body = []; const list = []; let at = 0;
  for (const [name, data] of files) {
    const n = utf.encode(name); const d = typeof data === 'string' ? utf.encode(data) : data; const same = [[0x0800, 2], [0, 2], time, day, [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2]];
    const head = le([0x04034b50, 4], [20, 2], ...same, [0, 2]); body.push(head, n, d); list.push(le([0x02014b50, 4], [20, 2], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n); at += head.length + n.length + d.length;
  }
  const dir = join(list); return join([...body, dir, le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [dir.length, 4], [at, 4], [0, 2])]);
}

const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const esc = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'; const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'; const OFFICE = 'http://schemas.openxmlformats.org'; const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const style = (id, name, ppr, rpr, more = '') => `<w:style w:type="paragraph" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>'}${more}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
const STYLES = `${X}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${style('Normal', 'Normal', '', '')}${style('Title', 'Title', '<w:spacing w:after="60"/>', '<w:b/><w:sz w:val="40"/><w:szCs w:val="40"/>')}${style('Heading1', 'heading 1', '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="666666"/></w:pBdr><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="23"/><w:szCs w:val="23"/>')}${style('ListBullet', 'List Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:ind w:left="360" w:hanging="260"/>', '')}</w:styles>`;
const NUMBERS = `${X}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#8226;"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="260"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
/** A real .docx: headings are headings and bullets are bullets, so Word and hiring sites can read them. */
export function docx(parts, title = 'Page', when = new Date()) {
  const para = (p) => { if (p.k === 'gap') return '<w:p><w:pPr><w:spacing w:after="0" w:line="140" w:lineRule="exact"/></w:pPr></w:p>'; const st = { h1: 'Title', h2: 'Heading1', li: 'ListBullet' }[p.k]; const ppr = `${st ? `<w:pStyle w:val="${st}"/>` : ''}${p.bold ? '<w:keepNext/>' : ''}`; return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}<w:r>${p.bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(p.s)}</w:t></w:r></w:p>`; };
  const iso = when.toISOString().replace(/\.\d+Z$/, 'Z');
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TYPE}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${TYPE}.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${OFFICE}/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['word/document.xml', `${X}<w:document ${W}><w:body>${parts.map(para).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1008" w:right="1080" w:bottom="1008" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ['word/_rels/document.xml.rels', `${X}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`],
    ['word/styles.xml', STYLES], ['word/numbering.xml', NUMBERS],
    ['docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="${OFFICE}/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`],
  ], when);
}

// Letter widths of Helvetica, in thousandths, from the space (32) to the tilde (126). Every PDF reader has this font.
const PLAIN = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const BOLD = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);
const WIN = new Map([...'€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'].map((c, i) => [c, 128 + i])); export const code = (c) => { const n = c.codePointAt(0); return n < 127 || (n > 159 && n < 256) ? n : WIN.get(c) ?? null; };
const wide = (c, bold) => { const t = bold ? BOLD : PLAIN; const n = c.normalize('NFD').charCodeAt(0); return t[n - 32] ?? ({ '•': 350, '’': bold ? 278 : 222, '‘': bold ? 278 : 222, '“': bold ? 500 : 333, '”': bold ? 500 : 333 }[c] ?? 600); };
export const widthOf = (s, size, bold) => ([...s].reduce((a, c) => a + wide(c, bold), 0) * size) / 1000;
/** False when a letter is outside the ones this PDF can print, such as Polish or Chinese. Word files take every letter. */
export const canPdf = (parts) => parts.every((p) => [...clean(p.s).replace(/\s/g, ' ')].every((c) => code(c) !== null));
/** A PDF with real, selectable words, on US letter paper. */
export function pdf(parts, title = 'Page', when = new Date()) {
  const LEFT = 54; const FULL = 612 - 2 * LEFT; const TOP = 742; const END = 50; const pages = []; let ops = []; let y = TOP; const hex = (s) => [...s].map((c) => (code(c) ?? 63).toString(16).padStart(2, '0')).join('');
  const LOOK = { h1: [20, true, 25, 0, 3], h2: [11.5, true, 15, 9, 5], li: [10.5, false, 13.6, 0, 1.5], p: [10.5, false, 13.6, 0, 1.5] };
  const wrap = (s, size, bold, room) => { const out = []; let line = ''; for (let w of clean(s).replace(/\s/g, ' ').split(/ +/)) { while (widthOf(w, size, bold) > room) { if (line) { out.push(line); line = ''; } let n = 1; while (widthOf(w.slice(0, n + 1), size, bold) <= room) n++; out.push(w.slice(0, n)); w = w.slice(n); } const next = line ? `${line} ${w}` : w; if (widthOf(next, size, bold) > room) { out.push(line); line = w; } else line = next; } if (line) out.push(line); return out; };
  const turn = () => { pages.push(ops.join('\n')); ops = []; y = TOP; };
  for (const p of parts) {
    if (p.k === 'gap') { if (y < TOP) y -= 7; continue; } const [size, heavy, step, before, after] = LOOK[p.k]; const bold = heavy || !!p.bold; const x = LEFT + (p.k === 'li' ? 14 : 0); const lines = wrap(p.s, size, bold, FULL - (x - LEFT)); if (y < TOP) y -= before;
    if (y - step * Math.min(lines.length, 2) - (p.k === 'h2' || p.bold ? 40 : 0) < END) turn();
    lines.forEach((s, i) => { if (y - step < END) turn(); y -= step; if (p.k === 'li' && !i) ops.push(`BT /F1 ${size} Tf ${LEFT + 3} ${y.toFixed(1)} Td <95> Tj ET`); ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y.toFixed(1)} Td <${hex(s)}> Tj ET`); });
    if (p.k === 'h2') { ops.push(`0.4 G 0.5 w ${LEFT} ${(y - 3.5).toFixed(1)} m ${LEFT + FULL} ${(y - 3.5).toFixed(1)} l S`); y -= 1; } y -= after;
  }
  if (ops.length || !pages.length) turn();
  const font = (n) => `<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`; const stamp = when.toISOString().replace(/\D/g, '').slice(0, 14); const words = (s) => `<feff${[...Array(s.length)].map((_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
  const obj = ['<< /Type /Catalog /Pages 2 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}] >>`, font('Helvetica'), font('Helvetica-Bold'), `<< /Title ${words(clean(title))} /Producer (Seymour) /CreationDate (D:${stamp}Z) >>`];
  pages.forEach((s, i) => obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + 2 * i} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`));
  let out = '%PDF-1.4\n'; const at = obj.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; }); const x = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF\n`; return utf.encode(out);
}
/** A cell a spreadsheet would run as a formula (=, +, -, @, also after a space or tab, or written wide) gets a ' in front. A plain number stays a number. */
export const cell = (x) => { const s = x === null || x === undefined ? '' : typeof x === 'boolean' ? (x ? 'Yes' : 'No') : String(x); const t = /^\s*[=+@\-\uFF1D\uFF0B\uFF0D\uFF20]/.test(s) && !/^-?[\d.,]+%?$/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
