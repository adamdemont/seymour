// A true Excel workbook (.xlsx) from rows, made on the device with nothing installed. Google Sheets, Numbers and LibreOffice open it too.
import { zip } from './docfile.js';

const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'; const O = 'http://schemas.openxmlformats.org'; const MAIN = `${O}/spreadsheetml/2006/main`; const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const letter = (i) => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** Excel counts days from the end of 1899. */
const serial = (d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86400000) + 25569;
const cell = (at, v, kind, bold) => {
  if (v === null || v === undefined || v === '') return ''; if (bold) return `<c r="${at}" s="1" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
  if (kind === 'date' && /^\d{4}-\d\d-\d\d$/.test(v)) return `<c r="${at}" s="2"><v>${serial(v)}</v></c>`; const n = kind === 'money' || kind === 'number' ? Number(v) : NaN; if (Number.isFinite(n)) return `<c r="${at}" s="${kind === 'money' ? 3 : 0}"><v>${n}</v></c>`;
  return `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v).slice(0, 32000))}</t></is></c>`;
};
function sheet({ cols, rows }) {
  const wide = cols.map((c, i) => Math.min(60, Math.max(8, c.name.length + 2, ...rows.slice(0, 500).map((r) => String(r[i] ?? '').length + 2)))); const line = (r, n, bold) => `<row r="${n}">${r.map((v, i) => cell(`${letter(i)}${n}`, v, cols[i].kind, bold)).join('')}</row>`;
  return `${X}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${line(cols.map((c) => c.name), 1, true)}${rows.map((r, i) => line(r, i + 2)).join('')}</sheetData><autoFilter ref="A1:${letter(cols.length - 1)}${rows.length + 1}"/></worksheet>`;
}
/** sheets: [{ name, cols: [{ name, kind: 'text' | 'date' | 'money' | 'number' }], rows: [[...]] }]. Gives the bytes of the file. */
export function xlsx(sheets) {
  const names = sheets.map((s, i) => String(s.name).replace(/[[\]:*?/\\]/g, ' ').slice(0, 31).trim() || `Sheet ${i + 1}`);
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${O}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${O}/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${MAIN}" xmlns:r="${O}/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${O}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${O}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]\\-#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)]),
  ]);
}
