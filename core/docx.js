// A Word document made on the device (0.3.13): the item's blocks (core/formats.js) as
// WordprocessingML, in a ZIP (core/zip.js). The smallest set of parts Word, LibreOffice and
// Google Docs open: the document, its styles (Title, three headings, Quote, code, links),
// its links and images, and the core properties with the title. Lists are paragraphs with
// their bullet or number and a hanging indent, so no numbering part is needed. Images are
// JPEGs drawn on the device (formats.js, asJpeg), at most the page's width.

import { zip } from './zip.js';
import { headOf, asJpeg } from './formats.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const EMU_PER_PX = 9525; // at 96 pixels an inch
const MAX_WIDTH_EMU = 6 * 914400; // the text's width on a Letter page with 1.25-inch margins

/** Text as XML takes it: the five escapes, and nothing XML 1.0 refuses. */
export const xml = (/** @type {unknown} */ s) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[\ud800-\udfff]/gu, '') // a surrogate on its own (with u, a pair is one character and stays)
  .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] ?? c);

/**
 * @param {any} item
 * @param {import('./formats.js').Block[]} blocks
 * @param {Map<string, { blob: Blob }>} images
 * @returns {Promise<Uint8Array>}
 */
export async function toWord(item, blocks, images) {
  const head = headOf(item);
  /** @type {{ id: string, target: string, external?: boolean, type: string }[]} */ const rels = [
    { id: 'rIdStyles', type: 'styles', target: 'styles.xml' },
  ];
  /** @type {{ name: string, data: Uint8Array }[]} */ const media = [];
  const links = new Map();
  const linkId = (/** @type {string} */ href) => {
    if (!links.has(href)) { const id = `rIdLink${links.size + 1}`; links.set(href, id); rels.push({ id, type: 'hyperlink', target: href, external: true }); }
    return links.get(href);
  };
  // A run's properties in the schema's order: its one style (a link's, or code's), then bold and italic.
  const run = (/** @type {import('./formats.js').Run} */ r) => {
    const look = r.href ? 'Hyperlink' : r.code ? 'Code' : '';
    const props = `${look ? `<w:rStyle w:val="${look}"/>` : ''}${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}`;
    const parts = r.text.split('\n').map((line) => `<w:t xml:space="preserve">${xml(line)}</w:t>`).join('<w:br/>');
    return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${parts}</w:r>`;
  };
  const runs = (/** @type {import('./formats.js').Run[]} */ list) => list.map((r) => (r.href ? `<w:hyperlink r:id="${linkId(r.href)}">${run(r)}</w:hyperlink>` : run(r))).join('');
  const para = (/** @type {string} */ inner, /** @type {string} */ props = '') => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${inner}</w:p>`;
  /** @type {string[]} */ const body = [];
  body.push(para(`<w:r><w:t xml:space="preserve">${xml(head.title)}</w:t></w:r>`, '<w:pStyle w:val="Title"/>'));
  if (head.by) body.push(para(`<w:r><w:t xml:space="preserve">${xml(head.by)}</w:t></w:r>`, '<w:pStyle w:val="Subtitle"/>'));
  if (head.url) body.push(para(runs([{ text: head.url, href: head.url }]), '<w:pStyle w:val="Subtitle"/>'));
  let pictures = 0;
  for (const b of blocks) {
    if (b.type === 'heading') body.push(para(runs(b.runs), `<w:pStyle w:val="Heading${Math.min(3, b.level)}"/>`));
    else if (b.type === 'para') body.push(para(runs(b.runs), b.quote ? '<w:pStyle w:val="Quote"/>' : ''));
    else if (b.type === 'item') {
      const left = 360 * b.depth + 360;
      const mark = b.ordered ? `${b.n}.` : '\u2022';
      body.push(para(`<w:r><w:t xml:space="preserve">${xml(mark)}\t</w:t></w:r>${runs(b.runs)}`, `<w:pStyle w:val="ListParagraph"/><w:tabs><w:tab w:val="left" w:pos="${left}"/></w:tabs><w:ind w:left="${left}" w:hanging="360"/>`));
    } else if (b.type === 'code') {
      for (const line of b.text.split('\n')) body.push(para(`<w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r>`, '<w:pStyle w:val="CodeBlock"/>'));
    } else if (b.type === 'rule') {
      body.push(para('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BBBBBB"/></w:pBdr>'));
    } else if (b.type === 'image') {
      const got = images.get(b.src);
      const jpeg = got ? await asJpeg(got.blob).catch(() => null) : null;
      if (!jpeg) { if (b.alt) body.push(para(runs([{ text: b.alt, italic: true }]))); continue; }
      pictures += 1;
      const name = `image${pictures}.jpeg`;
      media.push({ name: `word/media/${name}`, data: jpeg.bytes });
      const id = `rIdImage${pictures}`;
      rels.push({ id, type: 'image', target: `media/${name}` });
      let cx = jpeg.width * EMU_PER_PX, cy = jpeg.height * EMU_PER_PX;
      if (cx > MAX_WIDTH_EMU) { cy = Math.round((cy * MAX_WIDTH_EMU) / cx); cx = MAX_WIDTH_EMU; }
      body.push(para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${pictures}" name="Picture ${pictures}" descr="${xml(b.alt)}"/>`
        + `<a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${pictures}" name="${name}" descr="${xml(b.alt)}"/><pic:cNvPicPr/></pic:nvPicPr>`
        + `<pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`
        + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'));
    }
  }
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="${WP}"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const relationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map((r) => `<Relationship Id="${r.id}" Type="${R}/${r.type}" Target="${xml(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const created = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
    + `<dc:title>${xml(head.title)}</dc:title>${item.author ? `<dc:creator>${xml(item.author)}</dc:creator>` : ''}<dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created></cp:coreProperties>`;
  return zip([
    { name: '[Content_Types].xml', data: CONTENT_TYPES },
    { name: '_rels/.rels', data: PACKAGE_RELS },
    { name: 'word/document.xml', data: document },
    { name: 'word/_rels/document.xml.rels', data: relationships },
    { name: 'word/styles.xml', data: STYLES },
    { name: 'docProps/core.xml', data: core },
    ...media,
  ]);
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>`
  + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
  + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
  + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';

const PACKAGE_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/>`
  + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';

const style = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string} */ props, /** @type {string} */ runProps, type = 'paragraph') => `<w:style w:type="${type}"${id === 'Normal' ? ' w:default="1"' : ''} w:styleId="${id}"><w:name w:val="${name}"/>${type === 'paragraph' && id !== 'Normal' ? '<w:basedOn w:val="Normal"/><w:qFormat/>' : ''}${props ? `<w:pPr>${props}</w:pPr>` : ''}${runProps ? `<w:rPr>${runProps}</w:rPr>` : ''}</w:style>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
  + style('Normal', 'Normal', '', '')
  + style('Title', 'Title', '<w:spacing w:after="80"/>', '<w:b/><w:sz w:val="48"/><w:szCs w:val="48"/>')
  + style('Subtitle', 'Subtitle', '<w:spacing w:after="80"/>', '<w:color w:val="595959"/><w:sz w:val="20"/>')
  + style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="32"/><w:szCs w:val="32"/>')
  + style('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>')
  + style('Heading3', 'heading 3', '<w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="2"/>', '<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>')
  + style('Quote', 'Quote', '<w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="BBBBBB"/></w:pBdr><w:ind w:left="720"/>', '<w:i/><w:color w:val="404040"/>')
  + style('ListParagraph', 'List Paragraph', '<w:spacing w:after="60"/>', '')
  + style('CodeBlock', 'Code Block', '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/>')
  + style('Code', 'Code', '', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>', 'character')
  + style('Hyperlink', 'Hyperlink', '', '<w:color w:val="0563C1"/><w:u w:val="single"/>', 'character')
  + '</w:styles>';
