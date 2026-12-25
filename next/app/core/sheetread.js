// Reads an Excel workbook (.xlsx) or a ZIP someone picked, on this device: the first sheet with rows becomes the same text a spreadsheet saves as CSV.
const un = (s) => String(s ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');
const words = (x) => un([...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => m[1]).join(''));
const at = (tag, k) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(tag)?.[1] ?? null;
const colOf = (ref) => [...(/^[A-Z]+/.exec(ref)?.[0] ?? 'A')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** Excel keeps a day as a number counted from the end of 1899. */
export const dayFrom = (n, y1904 = false) => { const d = new Date(Math.round((n + (y1904 ? 1462 : 0) - 25569) * 864e5)).toISOString(); return n % 1 > 0.0000001 ? (n < 1 ? d.slice(11, 16) : `${d.slice(0, 10)}T${d.slice(11, 19)}`) : d.slice(0, 10); };
const DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
export function dateStyles(xml) { const own = new Map([...String(xml ?? '').matchAll(/<numFmt\s([^>]*)\/?>/g)].map((m) => [Number(at(m[1], 'numFmtId')), un(at(m[1], 'formatCode') ?? '')])); const x = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml ?? '')?.[1] ?? ''; return [...x.matchAll(/<xf\s([^>]*)/g)].map((m) => { const id = Number(at(m[1], 'numFmtId') ?? 0); return DATES.has(id) || /[ymdhs]/i.test((own.get(id) ?? '').replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, '').replace(/General/gi, '')); }); }
/** One sheet's rows as lists of words. */
export function sheetRows(xml, shared = [], dates = [], y1904 = false) {
  const out = []; for (const r of String(xml).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) { const row = []; for (const c of (r[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const i = at(c[1], 'r') ? colOf(at(c[1], 'r')) : row.length; if (i > 400) continue; const t = at(c[1], 't'); const v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1]; let x = ''; if (t === 's') x = shared[Number(v)] ?? ''; else if (t === 'inlineStr') x = words(c[2] ?? ''); else if (t === 'b') x = v === '1' ? 'Yes' : 'No'; else if (t === 'e' || v === undefined) x = ''; else if (t === 'str' || t === 'd') x = un(v); else x = dates[Number(at(c[1], 's') ?? -1)] ? dayFrom(Number(v), y1904) : String(Number.isInteger(Number(v)) ? v : Number(Number(v).toPrecision(15))); while (row.length < i) row.push(''); row[i] = x; } if (row.some((x) => String(x).trim())) out.push(row); if (out.length >= 100000) break; } return out;
}
const csv = (rows) => { const n = Math.max(...rows.map((r) => r.length)); return rows.map((r) => Array.from({ length: n }, (_, i) => { const x = String(r[i] ?? ''); return /[",\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; }).join(',')).join('\n'); };
/** entries: [{ name, open() }] from the ZIP the workbook is. Gives [{ name, text }] for each sheet with rows. */
export async function sheetsIn(entries) {
  const get = async (n) => { const e = entries.find((x) => x.name.toLowerCase() === n.toLowerCase()); return e ? new Response(await e.open()).text() : ''; }; const book = await get('xl/workbook.xml'); const rel = await get('xl/_rels/workbook.xml.rels'); if (!book) throw new Error('That Excel file could not be read. Save it as CSV and try again.');
  const shared = [...(await get('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => words(m[1] ?? '')); const dates = dateStyles(await get('xl/styles.xml')); const y1904 = /date1904="(?:1|true)"/.test(book); const where = new Map([...rel.matchAll(/<Relationship\s([^>]*)/g)].map((m) => [at(m[1], 'Id'), at(m[1], 'Target')])); const out = [];
  for (const m of book.matchAll(/<sheet\s([^>]*)/g)) { if (/hidden/i.test(at(m[1], 'state') ?? '')) continue; const t = where.get(at(m[1], 'r:id')); if (!t) continue; const rows = sheetRows(await get(t.startsWith('/') ? t.slice(1) : `xl/${t}`), shared, dates, y1904); if (rows.length) out.push({ name: un(at(m[1], 'name')), text: csv(rows) }); } return out;
}
const READS = /\.(csv|tsv|txt|ics|vcf|opml|xml|ofx|qfx|xlsx)$/i;
/** What a ZIP holds that Seymour can bring in. The person picks when there is more than one. */
export const readable = (entries) => entries.filter((e) => READS.test(e.name) && !/^__MACOSX|(^|\/)\._/.test(e.name)).slice(0, 200);
