// What a saved row adds to the shared registry: its name, its dates, its amounts and its search words.
// The app's one write function calls this for every row, in the same transaction, on every device. Pure: no database.
export function guessTitle(t) {
  for (const n of ['Name', 'Title', 'Text', 'Subject', 'Topic', 'Label', 'Description']) if (t.columns.some((c) => c.name === n)) return [n];
  const link = t.columns.find((c) => c.references && c.required);
  return link ? [link.name] : [];
}

const YEARLY = new Set(['Birthday', 'Anniversary']);
const TEXTY = /^(Name|Title|Description|Notes?|Content|Body|Summary|Text|Topic|Subject|Nickname|Brand|Reason|Outcome|Keywords|Symptoms|Ingredients|Instructions)$|(Name|Text|Notes)$/;
export const words = (s) => String(s).replace(/(Date|At|On)$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
/** A day as stored text (1985, 1985-09, 1985-09-09) from a DATE or DATETIME value, in the person's own time zone. */
export function day(v, type) {
  if (v === null || v === undefined || v === '') return null;
  if (type !== 'DATETIME') return String(v);
  const d = new Date(Number(v)); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** A row's name. lookup(table, id) returns the linked row. */
export function titleOf(t, row, tables, lookup, parts = null, depth = 0) {
  const out = (parts ?? t.meta.title ?? guessTitle(t)).map((n) => {
    if (/^['"]/.test(n)) return n.slice(1, -1);
    const c = t.columns.find((x) => x.name === n); const v = row[n];
    if (!c || v === null || v === undefined || v === '') return null;
    if (!c.references) return c.type === 'DATETIME' ? day(v, c.type) : String(v);
    const r = tables.get(c.references); const linked = depth < 3 && r ? lookup(c.references, v) : null;
    return linked ? titleOf(r, linked, tables, lookup, null, depth + 1) : null;
  }).filter(Boolean).join(' ').trim();
  if (!out && !parts) for (const other of t.meta.titleElse ?? []) { const x = titleOf(t, row, tables, lookup, other, depth); if (x) return x; }
  return out || null;
}
/** A date stops needing you once the row says it's settled: paid, returned, canceled (the table's @done lines). */
export const isDone = (t, row, col) => (t.meta.done ?? []).some((d) => (!d.dates || d.dates.includes(col)) && (d.is ? d.is.includes(row[d.col]) : row[d.col] !== null && row[d.col] !== undefined && row[d.col] !== 0 && row[d.col] !== ''));
export function registryRows(t, row, tables, lookup) {
  const record = {
    EntityType: t.name, EntityKey: row.Key, Title: titleOf(t, row, tables, lookup),
    Subtitle: t.meta.subtitle ? titleOf(t, row, tables, lookup, t.meta.subtitle) : null,
    ModuleCode: t.meta.home ?? null, IsPart: t.meta.partOf ? 1 : 0, IsMissing: 0,
    TrashedAt: row.TrashedAt ?? null, CreatedAt: row.CreatedAt ?? null, UpdatedAt: row.UpdatedAt ?? null,
  };
  const live = !row.TrashedAt; const type = (n) => t.columns.find((c) => c.name === n)?.type;
  const dates = !live ? [] : t.meta.dates.flatMap((d) => {
    const v = day(row[d.col], type(d.col)); if (!v) return [];
    return [{ EntityType: t.name, EntityKey: row.Key, DateField: d.col, DateKind: d.kind, Label: d.label || words(d.col), DateValue: v, MonthDay: YEARLY.has(d.kind) && v.length === 10 ? v.slice(5) : null, LeadDays: d.lead ?? null, IsDone: isDone(t, row, d.col) ? 1 : 0, ModuleCode: t.meta.home ?? null }];
  });
  const money = !live ? [] : t.meta.money.flatMap((m) => (row[m.col] === null || row[m.col] === undefined ? [] : [{ EntityType: t.name, EntityKey: row.Key, MoneyField: m.col, MoneyKind: m.kind, Amount: Number(row[m.col]), MoneyDate: m.date ? day(row[m.date], type(m.date)) : null, ModuleCode: t.meta.home ?? null }]));
  const search = live && !t.meta.partOf ? { Title: record.Title, Body: t.columns.filter((c) => c.type === 'TEXT' && !c.options && TEXTY.test(c.name) && row[c.name]).map((c) => row[c.name]).join(' ') } : null;
  return { record, dates, money, search };
}
