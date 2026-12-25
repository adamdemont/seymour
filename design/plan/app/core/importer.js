// Bringing a file in: read it, line up its columns, spot repeats, save the rows as one step, and keep the ones that could not be read.
import { asDay, clock } from './dates.js';
import { maskNumbers } from './hints.js';
import { contactsFrom, fromCards, saveMore } from './contacts.js';

const unQP = (v) => { const b = []; for (let i = 0; i < v.length; i++) { const h = v[i] === '=' && /^[0-9A-F]{2}$/i.test(v.slice(i + 1, i + 3)); if (h) { b.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; } else b.push(...new TextEncoder().encode(v[i])); } return new TextDecoder().decode(new Uint8Array(b)); };

/** Rows of a spreadsheet file, tabs or commas, quotes and line breaks inside cells included. */
export const split = (t) => { t = t.replace(/^\uFEFF/, ''); const l1 = t.split('\n')[0]; const d = l1.includes('\t') ? '\t' : l1.split(';').length > l1.split(',').length ? ';' : ','; const out = []; let row = []; let c = ''; let q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"' && t[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; } else if (x === '"') q = true; else if (x === d) { row.push(c); c = ''; } else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; row.push(c); out.push(row); row = []; c = ''; } else c += x; } if (c || row.length) { row.push(c); out.push(row); } return out.filter((r) => r.some((x) => x.trim())); };
export const toDate = (v) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v.trim()); if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; if (/^\d{4}(-\d\d){0,2}$/.test(v.trim())) return v.trim(); const y = /^(\d{4})\/(\d\d?)\/(\d\d?)$/.exec(v.trim()); if (y) return `${y[1]}-${y[2].padStart(2, '0')}-${y[3].padStart(2, '0')}`; const d = Date.parse(v); return Number.isFinite(d) ? asDay(d) : v; };
const unfold = (t) => t.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
const plain = (v) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
const prop = (l) => { const m = /^([A-Za-z0-9.-]+)((?:;[^:"]*(?:"[^"]*")?)*):(.*)$/.exec(l); return m ? { name: m[1].replace(/^.*\./, '').toUpperCase(), par: m[2].toUpperCase(), v: m[3] } : null; };
const stamp = (p) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(p.v.trim()); if (!m) return p.v; const d = `${m[1]}-${m[2]}-${m[3]}`; return m[4] ? `${d}T${m[4]}:${m[5]}:${m[6] ?? '00'}${m[7] ?? ''}` : d; };
function blocks(text, kind) { const out = []; let cur = null; let deep = 0; for (const l of unfold(text)) { const p = prop(l); if (!p) continue; if (p.name === 'BEGIN') { if (p.v.toUpperCase() === kind) { cur = []; deep = 0; } else if (cur) deep++; continue; } if (p.name === 'END') { if (p.v.toUpperCase() === kind && cur) { out.push(cur); cur = null; } else if (cur) deep--; continue; } if (cur && !deep) cur.push(p); } return out; }

/** Calendar, contacts and podcast or feed lists become the same rows and columns a spreadsheet has. */
const READ = {
  'Calendar (ICS)': (t) => ({ table: 'CalendarEvents', head: ['Title', 'StartAt', 'EndAt', 'IsAllDay', 'LocationText', 'Description', 'RecurrenceRule'], data: blocks(t, 'VEVENT').map((e) => { const g = (n) => e.find((p) => p.name === n); const a = g('DTSTART'); const b = g('DTEND'); const whole = a && !/T/.test(a.v); let end = b ? stamp(b) : ''; if (whole && /^\d{4}-\d\d-\d\d$/.test(end)) end = asDay(Date.parse(`${end}T12:00:00`) - 864e5); return [plain(g('SUMMARY')?.v ?? ''), a ? stamp(a) : '', end, whole ? 'true' : '', plain(g('LOCATION')?.v ?? ''), plain(g('DESCRIPTION')?.v ?? ''), g('RRULE')?.v ?? '']; }) }),
  'Contacts (vCard)': (t) => { if (!/BEGIN:VCARD/i.test(t)) { const r = split(t); return contactsFrom(r[0] ?? [], r.slice(1)) ?? { head: r[0] ?? [], data: r.slice(1), table: null }; } return fromCards(blocks(t.replace(/^[^\n]*QUOTED-PRINTABLE[^\n]*(?:=\r?\n[^\n]*)+/gim, (m) => m.replace(/=\r?\n/g, '')), 'VCARD').map((c) => c.map((p) => (/QUOTED-PRINTABLE/.test(p.par) ? { ...p, v: unQP(p.v) } : p)))); },
  'Subscriptions (OPML)': (t) => ({ table: 'Feeds', head: ['Name', 'FeedURL', 'WebsiteURL'], data: [...t.matchAll(/<outline\b([^>]*)>/gi)].map((m) => { const g = (n) => (new RegExp(`${n}="([^"]*)"`, 'i').exec(m[1])?.[1] ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'); return [g('title') || g('text'), g('xmlUrl'), g('htmlUrl')]; }).filter((r) => r[1]) }),
};
export const canRead = (f) => !!READ[f.FileKind] || f.FileKind === 'Spreadsheet (CSV)';
/** Which kind of file this is, from the words that give it away. */
export const formatOf = (store, text) => { const top = text.slice(0, 600).toLowerCase().replace(/^\uFEFF/, ''); return store.all('ImportFormats').filter((f) => f.SignatureText && top.includes(f.SignatureText.toLowerCase())).sort((a, b) => b.SignatureText.length - a.SignatureText.length)[0] ?? null; };
/** { head, data, table } for a file's text. A spreadsheet keeps the list you picked. */
export function readText(text, format, picked = null) { if (/^\s*\uFEFF?BEGIN:VCARD/i.test(text)) return READ['Contacts (vCard)'](text); const f = format && READ[format.FileKind]; if (f) return f(text); const r = split(text); const plain1 = { head: r[0] ?? [], data: r.slice(1), table: null }; return (!picked || picked === 'People') && (!format || format.FormatKey === 'spreadsheet-csv') ? contactsFrom(plain1.head, plain1.data) ?? plain1 : plain1; }
/** What a plain spreadsheet seems to hold, from its column names, or null when it isn't clear. */
export function guessTable(head) { const h = head.map((x) => x.toLowerCase().trim()); const has = (re) => h.some((x) => re.test(x)); if (!h.length) return null; if (has(/^(date|posted|posting date|transaction date)$/) && has(/^(amount|debit|credit|withdrawal)/)) return 'Transactions'; if (has(/^(start|start date|start time|starts?)$/) && has(/^(subject|title|event|name)$/)) return 'CalendarEvents'; if (has(/^(task|to ?do)( name)?$/) || (has(/^(due|due date|deadline)$/) && has(/^(name|title)$/))) return 'Tasks'; if (has(/^(ingredients|servings|cook time)$/)) return 'Recipes'; if (has(/^(vin|license plate|odometer)$/)) return 'Vehicles'; if (has(/^(name|item|description)$/) && has(/purchase|price|cost|value|serial|brand|model|room|quantity/)) return 'Belongings'; return null; }

const norm = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Column number to field: the format's own map first, then the same name, then a name that is part of it. */
export function lineUp(store, table, head, label, format = null) {
  const t = store.t(table); const cols = t.columns.filter((c) => !/Entity(Type|Key)$/.test(c.name)); let own = {}; try { own = JSON.parse(format?.ColumnMap ?? '{}'); } catch { own = {}; } const m = {};
  head.forEach((h, i) => { const told = own[h] && own[h].split('.').at(-1); const c = cols.find((k) => k.name === told) ?? cols.find((k) => norm(k.name) === norm(h) || norm(label(t, k.name)) === norm(h)) ?? cols.find((k) => norm(h).length > 3 && (norm(k.name).includes(norm(h)) || norm(h).includes(norm(k.name)))); if (c && !Object.values(m).includes(c.name)) m[i] = c.name; }); return m;
}
/** One row of the file as a record's fields. Names link to records that exist; long numbers keep the last four. */
export function rowFrom(store, table, map, cells) {
  const t = store.t(table); const o = {}; for (const [i, c] of Object.entries(map)) { const v = (cells[i] ?? '').trim(); const k = c && t.byName.get(c); if (!k || !v) continue; if (k.references) { const hit = store.all(k.references).find((x) => store.title(k.references, x).toLowerCase() === v.toLowerCase()); if (hit) o[c] = hit.ID; continue; } if (k.options) { const hit = k.options.find((x) => x.toLowerCase() === v.toLowerCase()); if (hit) o[c] = hit; continue; } o[c] = k.type === 'DATE' ? toDate(v) : /LastFour$/.test(c) ? v.replace(/\W/g, '').slice(-4) : k.type === 'TEXT' && !/URL$/.test(c) ? maskNumbers(v) : v; } return o;
}
/** A record you already have that this row seems to be: the same name, and the same day when both have one. */
export function repeatOf(store, table, o) {
  const t = store.t(table); const names = (t.meta.title ?? []).filter((c) => t.byName.has(c) && o[c] !== undefined && o[c] !== null); const dates = t.meta.dates.map((d) => d.col).filter((c) => o[c] && t.byName.get(c)); if (!names.length) return null; const low = (x) => String(x ?? '').trim().toLowerCase();
  return store.all(table).find((r) => names.every((c) => low(r[c]) === low(o[c])) && dates.every((c) => !r[c] || (asDay(r[c]) ?? r[c]) === (asDay(t.byName.get(c).type === 'DATETIME' && typeof o[c] === 'string' ? Date.parse(o[c].length === 10 ? `${o[c]}T12:00:00` : o[c]) : o[c]) ?? o[c]))) ?? null;
}
/** Saves the rows as one step. Rows that fail are kept with the reason, ready to fix. Returns { added, skipped, repeats, row, batch }. */
export function bringIn(store, { table, map, head, data, fileName, format = null, repeats = 'Skip repeats' }) {
  const bad = []; let added = 0; let again = 0; const child = table === 'People' && !data.some((r) => r.more) ? [['Phone', 'PersonPhones', 'Mobile'], ['Email', 'PersonEmails', 'Personal']].map(([h, t, kind]) => [head.indexOf(h), t, h, kind]).filter(([i]) => i >= 0) : [];
  store.group(`Imported ${data.length} rows from ${fileName}`, 'Import', () => data.forEach((r, i) => {
    let o = {}; try { o = rowFrom(store, table, map, r); if (table === 'CalendarEvents') o.CalendarID ??= store.all('Calendars')[0]?.ID; if (table === 'Feeds' && !o.SourceID) o.SourceID = store.one('Sources', { Name: o.Name })?.ID ?? store.save('Sources', { Name: o.Name, ...(store.t('Sources').byName.has('WebsiteURL') ? { WebsiteURL: o.WebsiteURL } : {}) }).ID;
      const old = repeats === 'Add anyway' ? null : repeatOf(store, table, o); if (old) { again++; bad.push({ n: i + 2, r, kind: 'Maybe a repeat', text: `You already have ${store.title(table, old)}.`, at: old.Key }); return; }
      if (table === 'People' && r.more?.only) o.PersonKind = 'Private'; const row = store.save(table, o); added++; if (table === 'People' && r.more) saveMore(store, row, r.more); for (const [at, t, col, kind] of child) for (const v of (r[at] ?? '').split('\n').map((x) => x.trim()).filter(Boolean)) store.save(t, { PersonID: row.ID, [col]: v, [`${col}Type`]: kind });
    } catch (e) { bad.push({ n: i + 2, r, field: e.field ?? null, kind: /needed|Fill/.test(e.message) ? 'Something is missing' : /list/.test(e.message) ? 'Not on the list' : "Can't read it", text: e.message }); }
  }));
  const rec = store.recording; store.recording = false; try {
    const row = store.save('Imports', { FileName: fileName, FormatKey: format?.FormatKey ?? 'spreadsheet-csv', SourceApp: format?.AppName ?? null, ImportFormatID: format?.ID ?? null, Status: added ? 'Done' : 'Failed', ImportedAt: clock.now(), TargetTable: table, ModuleCode: store.t(table).meta.home, ColumnMap: JSON.stringify(Object.fromEntries(Object.entries(map).filter(([, c]) => c).map(([i, c]) => [head[i], c]))), RowsRead: data.length, RowsAdded: added, RowsMatched: again, RowsSkipped: bad.length, RepeatRule: repeats, NotCarriedOver: [format?.NotCarriedOver, ...head.filter((_, i) => !map[i] && !child.some(([at]) => at === i) && !data.some((r) => r.more))].filter(Boolean).join(', ') || null, ChangeBatchID: added ? store.lastBatch : null });
    for (const b of bad) store.save('ImportProblems', { ImportID: row.ID, RowNumber: b.n, RawRow: maskNumbers(b.r.join(', ')), ProblemText: b.text, ProblemKind: b.kind, FieldName: b.field ?? null, ...(b.at ? { EntityType: table, EntityKey: b.at } : {}) });
    return { added, skipped: bad, repeats: again, row, batch: row.ChangeBatchID };
  } finally { store.recording = rec; }
}
