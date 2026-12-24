// Fills a letter, card or packet from your records. Every blank says where it was filled from.
import { nice, today, addTo, asDay } from './dates.js';

const usd = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function mailing(store, id) {
  const a = store.get('Addresses', id); if (!a) return null; if (a.WrittenOutText) return a.WrittenOutText;
  const st = a.StateKey?.split('-').at(-1);
  return [a.AddressLine1, a.AddressLine2, [a.CityText, [st, a.PostalCodeText].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join('\n') || null;
}
/** Follows "AccountID.OrganizationID.title" from a row; ".mailing" writes an address the way an envelope needs it. */
export function readPath(store, table, row, path) {
  let v = row; let t = store.t(table); const parts = path.split('.');
  for (const [i, p] of parts.entries()) {
    if (v === null || v === undefined) return null;
    if (p === 'title') return store.title(t.name, v);
    if (p === 'mailing') return mailing(store, v.ID ?? v);
    const c = t.byName.get(p); if (!c) return null; const raw = v[p];
    if (c.references) { v = store.get(c.references, raw); t = store.t(c.references); if (i === parts.length - 1) return v ? store.title(t.name, v) : null; continue; }
    if (raw === null || raw === undefined || raw === '') return null;
    if (c.type === 'DATE' || c.type === 'DATETIME') return nice(raw);
    if (/^DECIMAL\(\d+,2\)/.test(c.type)) return usd(raw);
    if (c.type === 'BOOLEAN') return raw ? 'Yes' : 'No';
    return String(raw);
  }
  return null;
}
function mineOf(store, table) {
  const me = store.me(); if (table === 'People') return me; const c = store.t(table).columns.find((x) => x.references === 'People');
  return store.where(table, (r) => !c || r[c.name] === me?.ID).sort((a, b) => (b.IsPrimary ?? 0) - (a.IsPrimary ?? 0) || (a.EndDate ? 1 : 0) - (b.EndDate ? 1 : 0))[0] ?? null;
}
const byOrder = (a, b) => (a.SortOrder ?? 0) - (b.SortOrder ?? 0);
/** The blanks of a template with first answers from the record you picked. */
const double = (body) => (body ?? '').replace(/(^|[^{])\{(\w+)\}(?!\})/g, '$1{{$2}}');
export function blanks(store, tpl, table = null, row = null) {
  const list = made(store, tpl, table, row); const have = new Set(list.map((b) => b.key));
  for (const [, k] of double(tpl.Body).matchAll(/\{\{#?(\w+)\}\}/g)) {
    if (have.has(k)) continue; have.add(k); const c = table && store.t(table).byName.has(k); const me = k === 'MyName' ? store.title('People', store.me()) : null; const v = me ?? (c && row ? readPath(store, table, row, k) : null);
    list.push({ key: k, label: k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ ([A-Z])/g, (x) => x.toLowerCase()), value: v ?? '', from: v ? (me ? 'your details' : store.title(table, row)) : null, help: null, long: /Text|Description|Outcome/.test(k), needed: true, empty: null, options: null });
  }
  return list;
}
function made(store, tpl, table, row) {
  return store.where('TemplateFields', { TemplateID: tpl.ID }).sort(byOrder).map((f) => {
    let v = null; let from = null;
    if (f.FillFrom === 'Today') { v = nice(today()); from = 'today'; }
    else if (f.FillFrom === 'Worked out') {
      const m = /(\w+)\s*([+-])\s*(\d+)\s*day/.exec(f.FormulaText ?? '');
      const base = m && (/today/i.test(m[1]) ? today() : row?.[m[1]]);
      if (base) { v = nice(addTo(asDay(base), (m[2] === '-' ? -1 : 1) * Number(m[3]), 'days')); from = 'worked out'; }
    } else if ((f.FillFrom === 'Me' || f.FillFrom === 'My home') && f.SourceTable) {
      const r = mineOf(store, f.SourceTable); if (r && f.SourceField) { v = readPath(store, f.SourceTable, r, f.SourceField); from = 'your details'; }
    } else if (row) {
      const src = [...(f.SourceTable === table && f.SourceField ? [f] : []), ...store.where('TemplateFieldSources', { TemplateFieldID: f.ID }).filter((x) => x.SourceTable === table).sort(byOrder)];
      for (const x of src) { v = readPath(store, table, row, x.SourceField); if (v) { from = store.title(table, row); break; } }
    }
    return { key: f.FieldName, label: f.Label, value: v ?? f.DefaultText ?? '', from: v ? from : f.DefaultText ? 'the template' : null, help: f.HelpText ?? f.Question, long: f.FieldType === 'Long text' || f.FieldType === 'Address', needed: !!f.IsRequired, empty: f.WhenEmpty, options: f.OptionsText?.split(/\s*[,|]\s*/) ?? null };
  });
}
export function fill(body, list) {
  const by = Object.fromEntries(list.map((b) => [b.key, b]));
  const blank = (k) => (by[k]?.empty === 'Leave it out' ? '' : by[k]?.empty === 'Leave a line to write on' ? '____________________' : `[${by[k]?.label ?? k}]`);
  return double(body).replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k, x) => (by[k]?.value ? x : '')).replace(/\{\{(\w+)\}\}/g, (_, k) => by[k]?.value || blank(k)).replace(/\n{3,}/g, '\n\n').trim();
}
/** What a packet needs and which of it you already have. */
export function packetParts(store, tpl) {
  const year = String(Number(today().slice(0, 4)) - 1);
  return store.where('TemplateParts', { TemplateID: tpl.ID }).sort(byOrder).map((p) => {
    const table = p.SourceTable ?? (p.PartType === 'File' ? 'Attachments' : null); const t = table && store.tables.get(table); let rows = null;
    if (t) {
      let f = {}; try { f = JSON.parse((p.Filters ?? '{}').replaceAll('{year}', year)); } catch { f = {}; }
      const fits = (x, v) => (Array.isArray(v) ? v.includes(x) : String(x ?? '') === String(v === true ? 1 : v));
      rows = store.all(table).filter((r) => Object.entries(f).every(([k, v]) => !t.byName.has(k) || fits(r[k], v)) && (table !== 'Attachments' || !p.DocumentType || r.DocumentType === p.DocumentType));
      const c = t.meta.dates[0]?.col; if (p.MonthsBack && c) rows = rows.filter((r) => !r[c] || asDay(r[c]) >= addTo(today(), -p.MonthsBack, 'months'));
      if (p.HowMany) rows = rows.slice(-p.HowMany);
    }
    return { part: p, table: t ? table : null, rows, cols: (p.ColumnsText ?? '').split(',').map((x) => x.trim()).filter((k) => t?.byName.has(k)) };
  });
}
