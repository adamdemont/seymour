// The library in memory: every table, one write function, and everything that must happen with a write (names, dates,
// amounts, search, history, undo, rules). The live app will keep the same steps around SQLite; here rows sit in Maps.
import { registryRows, titleOf } from './registry.js';
import { learnPlace } from './places.js';
import { secretInRow } from './secrets.js';
import { readyMade } from './yours.js';
import { clock, today, toDay, fromDay, asDay, isDayOnly, dayOnlyCols, noonUTC, utcDay } from './dates.js';

const QUIET = new Set(['RecordChanges', 'ChangeBatches', 'RuleRuns', 'Notifications', 'Logs', 'RecordMarks', 'ModuleSettings', 'Settings', 'Rules', 'RuleActions', 'RecentSearches', 'OutsideRequests']);
const ROLES = { People: new Set(['Doctors', 'OfficeHolders', 'PatientDoctors', 'Employees', 'HouseholdMembers', 'Contacts']), Organizations: new Set(['Establishments', 'LocalServices', 'PersonOrganizations', 'PersonEducation', 'SchoolDetails', 'GovernmentBodies', 'PeopleGroups', 'LoyaltyPrograms', 'MembershipPlans', 'ServiceSubscriptions', 'OnlineAccounts', 'InsurancePolicies']) };
// Where a surprise leads next, besides everything that points at it.
const SURPRISE = { GiftIdeas: [['ProjectID', 'Projects']], Gifts: [['GiftIdeaID', 'GiftIdeas'], ['TransactionItemID', 'TransactionItems'], ['OrderID', 'Orders'], ['TransactionID', 'Transactions'], ['BelongingID', 'Belongings'], ['MailItemID', 'MailItems'], ['ProjectID', 'Projects']], TransactionItems: [['OrderID', 'Orders'], ['TransactionID', 'Transactions'], ['BelongingID', 'Belongings']], RecordLinks: [] };
const NONE = new Set();
export class Problem extends Error { constructor(field, message) { super(message); this.field = field; } }
export const uuid = () => (globalThis.crypto?.randomUUID?.() ?? `k-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`);

export class Store {
  constructor(tables) {
    this.tables = tables instanceof Map ? tables : new Map(tables.map((t) => [t.name, t]));
    for (const t of this.tables.values()) t.byName ??= new Map(t.columns.map((c) => [c.name, c]));
    this.data = new Map([...this.tables.keys()].map((n) => [n, { rows: new Map(), keys: new Map(), next: 1 }]));
    this.dates = new Map(); this.money = new Map(); this.records = new Map(); this.search = new Map(); this.parts = new Map();
    this.rev = 0; this.listeners = new Set(); this.after = []; this.batch = null; this.who = 'You'; this.recording = true;
    // Which columns of which tables point at a table: the "See more" panel and safe deletes read this.
    this.incoming = new Map();
    for (const t of this.tables.values()) for (const c of t.columns) if (c.references) { if (!this.incoming.has(c.references)) this.incoming.set(c.references, []); this.incoming.get(c.references).push({ table: t.name, col: c.name }); }
    this.poly = [...this.tables.values()].flatMap((t) => t.columns.filter((c) => /EntityType$/.test(c.name) && t.byName.has(c.name.replace(/Type$/, 'Key'))).map((c) => ({ table: t.name, type: c.name, key: c.name.replace(/Type$/, 'Key') })));
  }
  t(n) { const t = this.tables.get(n); if (!t) throw new Error(`No table ${n}`); return t; }
  get(n, id) { return id === null || id === undefined ? null : this.data.get(n).rows.get(typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : id) ?? null; }
  byKey(n, key) { const d = this.data.get(n); return d ? d.rows.get(d.keys.get(key)) ?? null : null; }
  /** Every row of a table, less what is a surprise for you. Payments stay, so balances still add up; the lists that show them leave them out. */
  all(n, { trashed = false } = {}) { const out = []; const hid = this.quiet || n === 'People' || n === 'Transactions' ? null : this.hidden(); for (const r of this.data.get(n).rows.values()) if ((trashed || !r.TrashedAt) && !(hid?.size && hid.has(`${n}|${r.Key}`))) out.push(r); return out; }
  where(n, f, o) { return this.all(n, o).filter(typeof f === 'function' ? f : (r) => Object.entries(f).every(([k, v]) => (r[k] ?? null) === (v ?? null))); }
  one(n, f) { return this.where(n, f)[0] ?? null; }
  me() { if (this.loading) return this.one('People', { IsMe: 1 }); if (this.meRow?.rev !== this.rev) this.meRow = { rev: this.rev, row: this.one('People', { IsMe: 1 }) }; return this.meRow.row; }
  title(n, row) { if (!row) return ''; const cover = this.hideLocked && this.cover(n, row); if (cover) return cover; const t = this.t(n); return titleOf(t, row, this.tables, (a, b) => this.get(a, b)) || `Untitled (${asDay(row.CreatedAt) ?? 'new'})`; }
  titleByKey(type, key) { if (this.hideLocked && this.marks().locked.size) { const r = this.byKey(type, key); const cover = r && this.cover(type, r); if (cover) return cover; } return this.records.get(`${type}|${key}`)?.Title ?? null; }
  /** Stars, pins, covers and locks by record, read once per change. */
  marks() {
    if (this.markMemo?.rev === this.rev) return this.markMemo; const by = new Map(); const locked = new Set(); const noSearch = new Set();
    for (const m of this.data.get('RecordMarks')?.rows.values() ?? []) { if (m.TrashedAt) continue; const k = `${m.EntityType}|${m.EntityKey}`; by.set(k, m); if (m.IsLocked) locked.add(k); if (m.IsHiddenFromSearch) noSearch.add(k); }
    const books = new Set(); for (const j of this.data.get('Journals')?.rows.values() ?? []) if (j.IsLocked && !j.TrashedAt && !locked.has(`Journals|${j.Key}`)) books.add(`Journals|${j.Key}`); for (const k of books) locked.add(k); // A locked journal asks for the password, and so does everything in it. Its own name still shows.
    return (this.markMemo = { rev: this.rev, by, locked, noSearch, books });
  }
  /** The locked record that covers this row: itself, the journal it is in, or the legal matter it belongs to. Null when nothing locks it. */
  lockOf(n, row) {
    const { locked } = this.marks(); if (!row || !locked.size) return null; const own = `${n}|${row.Key}`; if (locked.has(own)) return own;
    const book = n === 'JournalEntries' ? row.JournalID : n === 'PrivatePassages' ? this.get('JournalEntries', row.JournalEntryID)?.JournalID : row.EntityType === 'JournalEntries' ? this.byKey('JournalEntries', row.EntityKey)?.JournalID : null; if (book) { const j = this.get('Journals', book); if (j && locked.has(`Journals|${j.Key}`)) return `Journals|${j.Key}`; }
    if (row.EntityType === 'LegalMatters' && locked.has(`LegalMatters|${row.EntityKey}`)) return `LegalMatters|${row.EntityKey}`;
    const id = row.LegalMatterID ?? row.ParentMatterID; const m = id ? this.get('LegalMatters', id) : null; return m && locked.has(`LegalMatters|${m.Key}`) ? `LegalMatters|${m.Key}` : null;
  }
  /** Is it locked right now? Opening one with the password lasts a few minutes. */
  isShut(n, row) { const k = this.lockOf(n, row); return !!k && !(this.opened?.[k] > clock.now()); }
  /** What a locked record is called until it's opened: its own cover name, or nothing telling. */
  cover(n, row) { return this.marks().locked.size && !this.marks().books.has(`${n}|${row.Key}`) && this.isShut(n, row) ? (this.lockOf(n, row) === `${n}|${row.Key}` && row.CoverName) || 'A locked record' : null; }

  /** Turns a typed-in value into what the column stores, or throws a Problem the form can show. */
  clean(t, c, v) {
    if (v === undefined || v === null || v === '') return null;
    if (c.references) { const id = typeof v === 'object' ? v.ID : typeof v === 'string' && !/^\d+$/.test(v) ? this.byKey(c.references, v)?.ID : Number(v); if (!id || !this.get(c.references, id)) throw new Problem(c.name, `Pick a ${c.references} row that exists (${String(v)}).`); return id; }
    if (c.type === 'BOOLEAN') return v === true || v === 1 || v === '1' || v === 'true' || v === 'Yes' ? 1 : 0;
    if (c.type === 'DATETIME') { const n = typeof v === 'number' ? v : /^\d{4}-\d\d-\d\d$/.test(v) ? fromDay(v) : Date.parse(v); if (!Number.isFinite(n)) throw new Problem(c.name, 'Use a date and time.'); return n; }
    if (c.type === 'DATE') { const s = typeof v === 'number' ? (v < 1e5 ? String(v) : toDay(v)) : String(v).trim(); if (!/^\d{4}(-\d\d(-\d\d)?)?$/.test(s)) throw new Problem(c.name, 'Use a year, a month or a day, such as 1985, 1985-09 or 1985-09-09.'); return s; }
    if (c.type === 'INTEGER' || c.type === 'REAL' || /^DECIMAL/.test(c.type)) { const n = Number(String(v).replace(/[$,\s]/g, '')); if (!Number.isFinite(n)) throw new Problem(c.name, 'Use a number.'); if (c.type === 'INTEGER') return Math.round(n); const d = /,\s*(\d+)\)/.exec(c.type); return d ? Number(n.toFixed(Number(d[1]))) : n; }
    const s = String(v);
    if (/LastFour$/.test(c.name) && s.length > 4) throw new Problem(c.name, 'Only the last four characters, never the whole number.');
    if (c.options && !c.options.includes(s)) throw new Problem(c.name, `Pick one of: ${c.options.join(', ')}. "${s}" isn't on the list.`);
    return s;
  }
  defaults(t) {
    const o = {};
    for (const c of t.columns) if (c.default !== undefined) o[c.name] = c.default === 'today' ? today() : c.default === 'now' ? clock.now() : c.type === 'BOOLEAN' ? (c.default === 'true' ? 1 : 0) : /^(INTEGER|REAL|DECIMAL)/.test(c.type) ? Number(c.default) : c.default;
    return o;
  }
  /** Adds or changes one row. */
  save(n, input, { id = null, key = null } = {}) {
    const t = this.t(n); const d = this.data.get(n); const old = id ? d.rows.get(id) : null;
    // Passwords, PINs, codes and full numbers are never kept, whoever asks: a form, a list, a tool or a file. Opening a library or an outside answer isn't typing.
    if (!this.loading && !this.quiet) { const x = secretInRow(t, input, old); if (x) throw Object.assign(new Problem(x.column, x.say), { secret: x }); }
    const row = old ? { ...old } : { ID: d.next, Key: key ?? uuid(), TrashedAt: null, CreatedAt: clock.now(), ...(t.blank ??= Object.fromEntries(t.columns.map((c) => [c.name, null]))), ...this.defaults(t) };
    for (const [k, v] of Object.entries(input)) {
      if (k === 'TrashedAt' || k === 'CreatedAt') { row[k] = v; continue; }
      const c = t.byName.get(k); if (!c) throw new Problem(k, `${n} has no field ${k}.`);
      row[k] = this.clean(t, c, v);
    }
    for (const c of dayOnlyCols(n)) if (row[c] !== null) {
      if (isDayOnly(n, c, row)) { if (row[c] % 864e5 !== 432e5) row[c] = noonUTC(toDay(row[c])); } else if (old && row[c] === old[c] && isDayOnly(n, c, old)) row[c] = fromDay(utcDay(old[c]));
    }
    for (const c of t.columns) if (c.required && (row[c.name] === null || row[c.name] === '')) throw new Problem(c.name, 'This one is needed.');
    for (const o of t.oneOf) if (o.filter((c) => row[c] !== null).length !== 1) throw new Problem(o[0], `Fill exactly one of ${o.join(', ')}.`);
    for (const o of t.atMostOne) if (o.filter((c) => row[c] !== null).length > 1) throw new Problem(o[0], `Fill only one of ${o.join(', ')}.`);
    for (const chk of t.checks) { const m = /^(\w+ IS NOT NULL(?: OR \w+ IS NOT NULL)+)$/.exec(chk); if (m) { const cs = chk.split(' OR ').map((x) => x.split(' ')[0]); if (!cs.some((c) => row[c] !== null)) throw new Problem(cs[0], `Fill at least one of ${cs.join(', ')}.`); } }
    for (const u of [...t.unique, ...t.uniqueWhenPresent, ...t.columns.filter((c) => c.unique || c.uniqueWhenPresent).map((c) => [c.name])]) if (u.every((c) => row[c] !== null) && taken(d.rows, row, u)) throw new Problem(u[0], 'That one is already in the list.');
    row.UpdatedAt = clock.now();
    if (!old) d.next = row.ID + 1;
    d.rows.set(row.ID, row); d.keys.set(row.Key, row.ID); this.touched?.(n, row.Key);
    this.index(t, row);
    if (old && !this.loading && this.incoming.has(n)) { this.retitle(n, row, old); this.recount(n, row, old); }
    this.track(n, old, row);
    for (const f of this.after) f(n, row, old, this);
    this.changed(n, row, old);
    return row;
  }
  index(t, row) {
    if (t.name === 'PlaceNames') learnPlace(row); if (this.loading) return;
    const k = `${t.name}|${row.Key}`; const r = registryRows(t, row, this.tables, (a, b) => this.get(a, b));
    this.rev++; this.records.set(k, r.record); this.dates.set(k, r.dates); this.money.set(k, r.money);
    if (r.search) { const x = `${r.search.Title ?? ''} ${r.search.Body}`.toLowerCase(); const j = x.match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+/gu); this.search.set(k, j ? `${x} ${[...new Set(j)].map((w) => w.replaceAll('-', '')).join(' ')}` : x); } else this.search.delete(k); // K-9 is found by k9, Wi-Fi by wifi
    if (r.part) this.parts.set(k, r.part.toLowerCase()); else this.parts.delete(k);
  }
  /** A renamed company, person or place renames every row named after it. */
  retitle(n, row, old, depth = 0) {
    if (depth > 3 || (this.title(n, row) === (titleOf(this.t(n), old, this.tables, (a, b) => this.get(a, b)) ?? ''))) return;
    for (const { table, col } of this.incoming.get(n) ?? []) { const t = this.t(table); if (!(t.meta.title ?? []).includes(col)) continue; for (const r of this.data.get(table).rows.values()) if (r[col] === row.ID) { this.index(t, r); } }
  }
  /** Conditions on amounts and dates may read another record (whose money a person's is, which side of a lease you're on). When that one changes, the rows that read it are counted again. */
  recount(n, row, old) {
    if (!this.readers) {
      this.readers = new Map();
      for (const t of this.tables.values()) for (const c of [...t.meta.money.flatMap((m) => m.if ?? []), ...(t.meta.done ?? [])]) {
        const path = c.col.split('.'); let at = t;
        for (const [i, p] of path.entries()) { const x = at?.byName.get(p); if (i) { if (!this.readers.has(at.name)) this.readers.set(at.name, new Map()); const k = `${t.name}|${path.slice(0, i).join('.')}`; const m = this.readers.get(at.name); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(p); } at = x?.references ? this.tables.get(x.references) : null; if (!at) break; }
      }
    }
    for (const [k, cols] of this.readers.get(n) ?? []) {
      if (![...cols, 'TrashedAt'].some((c) => (old[c] ?? null) !== (row[c] ?? null))) continue;
      const [name, way] = k.split('|'); const t = this.t(name); const links = way.split('.');
      for (const r of this.data.get(name).rows.values()) { let x = r; let at = t; for (const p of links) { const c = at.byName.get(p); x = x && x[p] ? this.get(c.references, x[p]) : null; at = this.t(c.references); } if (x?.ID === row.ID) this.index(t, r); }
    }
  }
  /** Everything inside f becomes one step you can undo. */
  group(label, kind, f, who = 'You') {
    if (this.batch) return f(this.batch);
    const was = this.who; this.who = who; this.batch = { Label: label, BatchKind: kind, changes: [] };
    try { const out = f(this.batch); this.keep(this.batch); return out; } catch (e) { const b = this.batch; this.batch = null; this.restore(b.changes); throw e; } finally { this.batch = null; this.who = was; }
  }
  track(n, old, row) {
    if (!this.recording || QUIET.has(n)) return;
    const change = { table: n, id: row.ID, old, row: { ...row }, n: this.seq = (this.seq ?? 0) + 1 };
    if (this.batch) this.batch.changes.push(change); else this.keep({ Label: `${old ? (row.TrashedAt && !old.TrashedAt ? 'Moved to the Trash' : 'Changed') : 'Added'}: ${this.title(n, row)}`, BatchKind: old ? (row.TrashedAt && !old.TrashedAt ? 'Delete' : 'Edit') : 'Edit', changes: [change] });
  }
  /** Runs one big step. What rules did because of it goes back with the same Undo. */
  wide(f) { const outer = this.kept; const kept = this.kept = []; let out; try { out = f(); } finally { this.kept = outer; } const id = this.lastBatch; const rest = kept.filter((x) => x !== id); if (kept.includes(id) && rest.length) (this.along ??= new Map()).set(id, rest); return out; }
  /** Runs f as part of the step that was just kept, so one Undo takes back both. */
  more(f) { if (this.batch || !this.recording) return f(); const into = this.lastBatch; const b = this.batch = { changes: [] }; try { return f(); } finally { this.batch = null; if (into && b.changes.length) this.keep(b, into); } }
  keep(b, into = null) {
    if (!b.changes.length) return;
    const rec = this.recording; this.recording = false;
    const opts = this.t('ChangeBatches').byName.get('BatchKind').options; const was = into && this.get('ChangeBatches', into); const batch = was ? this.save('ChangeBatches', { RowCount: (was.RowCount ?? 0) + b.changes.length }, { id: into }) : this.save('ChangeBatches', { Label: b.Label, BatchKind: opts.includes(b.BatchKind) ? b.BatchKind : 'Edit', RowCount: b.changes.length });
    for (const c of b.changes) {
      const base = { ChangeBatchID: batch.ID, EntityType: c.table, EntityKey: c.row.Key, ChangedBy: this.who };
      if (!c.old) { this.save('RecordChanges', { ...base, ChangeType: 'Added' }); continue; }
      for (const k of Object.keys(c.row)) if (!['UpdatedAt', 'ID', 'Key'].includes(k) && c.old[k] !== c.row[k]) this.save('RecordChanges', { ...base, ChangeType: k === 'TrashedAt' ? (c.row.TrashedAt ? 'Trashed' : 'Restored') : 'Changed', FieldName: k, OldValue: c.old[k] === null ? null : String(c.old[k]), NewValue: c.row[k] === null ? null : String(c.row[k]) });
    }
    this.undoable ??= new Map(); if (was) this.undoable.get(into)?.push(...b.changes); else this.undoable.set(batch.ID, b.changes); b.id = batch.ID; this.lastBatch = batch.ID; if (this.kept && !was) this.kept.push(batch.ID); this.recording = rec;
  }
  restore(changes) {
    for (const c of [...changes].reverse()) {
      const d = this.data.get(c.table); const t = this.t(c.table); this.touched?.(c.table, c.row.Key);
      if (c.old) { d.rows.set(c.id, c.old); this.index(t, c.old); if (this.incoming.has(c.table)) { this.retitle(c.table, c.old, c.row); this.recount(c.table, c.old, c.row); } } else { const r = d.rows.get(c.id); if (r) { this.rev++; d.rows.delete(c.id); d.keys.delete(r.Key); const k = `${c.table}|${r.Key}`; for (const m of [this.records, this.dates, this.money, this.search]) m.delete(k); } }
    }
  }
  undo(batchId = this.lastBatch) {
    const b = this.get('ChangeBatches', batchId); const ch = this.undoable?.get(batchId); if (!b || !ch || b.UndoneAt) return false;
    const also = (this.along?.get(batchId) ?? []).filter((x) => this.undoable.has(x) && !this.get('ChangeBatches', x)?.UndoneAt); this.restore(also.length ? [ch, ...also.map((x) => this.undoable.get(x))].flat().sort((x, y) => x.n - y.n) : ch); const rec = this.recording; this.recording = false; for (const x of [...also, batchId]) { this.save('ChangeBatches', { UndoneAt: clock.now() }, { id: x }); if (x !== batchId) for (const r of this.where('RuleRuns', { ChangeBatchID: x })) this.save('RuleRuns', { Status: 'Undone' }, { id: r.ID }); }
    for (const r of this.where('Imports', { ChangeBatchID: batchId })) this.save('Imports', { Status: 'Undone' }, { id: r.ID }); for (const r of this.where('RuleRuns', { ChangeBatchID: batchId })) this.save('RuleRuns', { Status: 'Undone' }, { id: r.ID });
    this.recording = rec; this.changed(null); return true;
  }
  trash(n, id) { return this.save(n, { TrashedAt: clock.now() }, { id }); }
  /** Takes a row away for good, with no Trash and no history. Only for answers from outside that went stale (live/), never for something a person made. */
  drop(n, id) { const d = this.data.get(n); const r = d.rows.get(id); if (!r) return; this.touched?.(n, r.Key); this.rev++; d.rows.delete(id); d.keys.delete(r.Key); const k = `${n}|${r.Key}`; for (const m of [this.records, this.dates, this.money, this.search, this.parts]) m.delete(k); this.changed(n, null, r); }
  untrash(n, id) { return this.save(n, { TrashedAt: null }, { id }); }
  changed(...a) { if (!this.quiet) for (const f of this.listeners) f(...a); }

  /** Everything connected to a row: what it points to, what points to it, and what was linked by hand. */
  related(n, row) {
    const out = []; const seen = new Set([`${n}|${row.Key}`]);
    const add = (table, r, how, why, via = null) => { const k = `${table}|${r.Key}`; if (!r || r.TrashedAt || seen.has(k) || this.secret(table, r)) return; seen.add(k); out.push({ table, row: r, how, why, via }); };
    const t = this.t(n);
    for (const c of t.columns) if (c.references && row[c.name]) { const r = this.get(c.references, row[c.name]); if (r) add(c.references, r, 'from', c.name); }
    for (const { table, col } of this.incoming.get(n) ?? []) { if (QUIET.has(table)) continue; for (const r of this.data.get(table).rows.values()) if (r[col] === row.ID && !r.TrashedAt) add(table, r, 'to', col); }
    for (const { table, type, key } of this.poly) {
      if (['RecordChanges', 'RuleRuns', 'RecordMarks', 'GapChecks', 'RecordTags'].includes(table)) continue;
      for (const r of this.data.get(table).rows.values()) if (r[type] === n && r[key] === row.Key && !r.TrashedAt) {
        if (table === 'RecordLinks') { const o = type.startsWith('From') ? [r.ToEntityType, r.ToEntityKey] : [r.FromEntityType, r.FromEntityKey]; const x = this.byKey(...o); if (x) add(o[0], x, 'link', r.RelationType); } else if (table === 'RecordPeople') { const x = this.get('People', r.PersonID); if (x) add('People', x, 'link', r.Role); } else add(table, r, 'about', type);
      }
    }
    if (row.EntityType && row.EntityKey) { const x = this.byKey(row.EntityType, row.EntityKey); if (x) add(row.EntityType, x, 'from', 'about'); }
    if (n === 'People') for (const r of this.data.get('RecordPeople').rows.values()) if (r.PersonID === row.ID && !r.TrashedAt) { const x = this.byKey(r.EntityType, r.EntityKey); if (x) add(r.EntityType, x, 'link', r.Role); }
    // A person is also a doctor or a job contact, a company is also its stores and your account there: what hangs off those roles belongs on the page too.
    const roles = ROLES[n]; if (roles) for (const x of out.filter((o) => o.how === 'to' && roles.has(o.table))) { const name = this.title(x.table, x.row); for (const { table, col } of this.incoming.get(x.table) ?? []) { if (QUIET.has(table)) continue; for (const r of this.data.get(table).rows.values()) if (r[col] === x.row.ID && !r.TrashedAt) add(table, r, 'through', col, name); } }
    return out;
  }
  find(text, limit = 60) {
    const ws = String(text ?? '').toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return [];
    const out = []; const flat = ws.join(' ').replaceAll('-', ''); const hid = this.hidden(); const { noSearch, locked } = this.marks();
    // A short word is a whole word or the start of one: "mom" is never the middle of something, and "moment" only counts when nobody is called Mom.
    const starts = ws.length === 1 && /^[a-z]{2,3}$/.test(ws[0]) ? new RegExp(`(?:^|[^a-z])${ws[0]}`) : null; const whole = starts && new RegExp(`(?:^|[^a-z])${ws[0]}(?:$|[^a-z])`);
    for (const [k, s] of this.search) if (starts ? starts.test(s) : ws.every((w) => s.includes(w))) { if (hid.has(k) || noSearch.has(k)) continue; if (locked.size) { const i = k.indexOf('|'); if (this.isShut(k.slice(0, i), this.byKey(k.slice(0, i), k.slice(i + 1)))) continue; } const r = this.records.get(k); const ti = (r.Title || '').toLowerCase(); out.push({ ...r, score: (ti.startsWith(ws[0]) ? 4 : 0) + ws.filter((w) => ti.includes(w)).length * 2 + (ti.replaceAll('-', '') === flat ? 6 : 0) + (whole?.test(ti) ? 3 : 0) + (MAIN.has(r.EntityType) && ws.every((w) => ti.replaceAll('-', '').includes(w.replaceAll('-', ''))) ? 5 : 0) }); }
    const exact = whole ? out.filter((r) => whole.test(this.search.get(`${r.EntityType}|${r.EntityKey}`) ?? '')) : []; return (exact.length ? exact : out).sort((a, b) => b.score - a.score || (b.UpdatedAt ?? 0) - (a.UpdatedAt ?? 0)).slice(0, limit);
  }
  /** Rows that live inside another one (a line on a list, a size, a part number), for when the search above has room left. The same hidden and locked rules hold. */
  findParts(text, limit = 20) {
    const ws = text.toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return []; const out = []; const hid = this.hidden(); const { noSearch, locked } = this.marks();
    for (const [k, x] of this.parts) { if (!ws.every((w) => (w.length < 4 ? new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(x) : x.includes(w))) || hid.has(k) || noSearch.has(k)) continue; const i = k.indexOf('|'); const n = k.slice(0, i); if (QUIET.has(n)) continue; const row = this.byKey(n, k.slice(i + 1)); if (!row || (locked.size && this.isShut(n, row))) continue; out.push({ ...this.records.get(k), score: (ws.every((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(x)) ? 1 : 0) + (readyMade(this.t(n), row) ? 0 : 4) + (String(this.records.get(k)?.Title ?? '').toLowerCase() === ws.join(' ') ? 2 : 0) }); }
    return out.sort((a, b) => b.score - a.score || (b.UpdatedAt ?? 0) - (a.UpdatedAt ?? 0)).slice(0, limit);
  }
  /** A surprise someone is keeping from you (a gift another person already bought) stays out of sight until its day, with everything that would give it away. */
  secret(n, row, who = null) { return !!row && (who ? this.surprises(who) : this.hidden()).has(`${n}|${row.Key}`); }
  hidden() { if (this.meMemo?.rev !== this.rev) this.meMemo = { rev: this.rev, id: this.me()?.ID }; return this.meMemo.id ? this.surprises(this.meMemo.id) : NONE; }
  /** The whole thread of every surprise kept from one person: the idea, its project, order, item, thing, tasks, dates and files. Their own wish list stays visible; only who is buying it is hidden. */
  surprises(who) {
    const day = today(); const memo = (this.surpriseMemo ??= new Map()); const was = memo.get(who); if (was?.rev === this.rev && was.day === day) return was.set;
    if (![...this.data.get('GiftClaims')?.rows.values() ?? []].some((c) => c.HiddenFromPersonID === who)) return NONE;
    const set = new Set(); let next = []; const hide = (n, r) => { if (!r || set.has(`${n}|${r.Key}`)) return; set.add(`${n}|${r.Key}`); next.push([n, r]); }; const products = new Set();
    for (const c of this.data.get('GiftClaims')?.rows.values() ?? []) if (!c.TrashedAt && c.HiddenFromPersonID === who && !(c.RevealDate && c.RevealDate <= day)) { hide('GiftClaims', c); hide('Gifts', this.get('Gifts', c.GiftID)); hide('Transactions', this.get('Transactions', c.TransactionID)); hide('GiftIdeas', this.get('GiftIdeas', c.GiftIdeaID)); }
    for (let depth = 0; next.length && depth < 5; depth++) {
      const now = next; next = []; const ids = new Map(); const keys = new Set();
      for (const [n, r] of now) { keys.add(`${n}|${r.Key}`); if (!ids.has(n)) ids.set(n, new Set()); ids.get(n).add(r.ID); if (n === 'GiftIdeas' && r.ProductID) products.add(this.get('Products', r.ProductID)?.Key); for (const [col, to] of SURPRISE[n] ?? []) hide(to, this.get(to, r[col])); }
      for (const [n, set2] of ids) for (const { table, col } of this.incoming.get(n) ?? []) if (!QUIET.has(table)) for (const r of this.data.get(table).rows.values()) if (set2.has(r[col])) hide(table, r);
      for (const { table, type, key } of this.poly) if (!QUIET.has(table)) for (const r of this.data.get(table).rows.values()) if (r[key] && (keys.has(`${r[type]}|${r[key]}`) || (table === 'Watches' && r[type] === 'Products' && products.has(r[key])))) hide(table, r);
    }
    // The list of changes would name it too.
    for (const c of this.data.get('RecordChanges')?.rows.values() ?? []) if (set.has(`${c.EntityType}|${c.EntityKey}`)) { const b = this.get('ChangeBatches', c.ChangeBatchID); if (b) set.add(`ChangeBatches|${b.Key}`); }
    memo.set(who, { rev: this.rev, day, set }); return set;
  }
  dump() { return Object.fromEntries([...this.data].filter(([, d]) => d.rows.size).map(([n, d]) => [n, [...d.rows.values()]])); }
  load(o) {
    this.recording = false; this.quiet = true;
    for (const [n, rows] of Object.entries(o)) { const d = this.data.get(n); if (!d) continue; for (const r of rows) { d.rows.set(r.ID, r); d.keys.set(r.Key, r.ID); d.next = Math.max(d.next, r.ID + 1); } }
    for (const r of this.data.get('PlaceNames')?.rows.values() ?? []) learnPlace(r);
    for (const [n, d] of this.data) for (const r of d.rows.values()) this.index(this.t(n), r);
    this.recording = true; this.quiet = false;
  }
}
/** The people and things themselves come before the papers about them. */
const MAIN = new Set(['People', 'Pets', 'Vehicles', 'Homes', 'Trips', 'Belongings', 'Projects']);
const taken = (rows, row, cols) => { for (const r of rows.values()) if (r.ID !== row.ID && cols.every((c) => r[c] === row[c])) return true; return false; };
/** Loads sample rows: { Table: [{ Key, Field: value or "@key" }] }. Dates may be written as today+3, now-2h, year-1. */
export function loadSample(store, files, onError) { for (const _ of sampleSteps(store, files, onError)); }
/** The same in small steps, so a page can load it while someone types: stop at any yield and go on later. */
export function* sampleSteps(store, files, onError = (m) => { throw new Error(m); }) {
  // Titles, dates and search words are worked out once, at the end, when every linked row is there.
  store.recording = false; store.quiet = true; store.loading = true;
  const rows = files.flatMap((f) => Object.entries(f).filter(([n]) => n[0] !== '_').flatMap(([n, l]) => l.map((r) => ({ n, r }))));
  const later = [];
  const rel = (v) => {
    if (typeof v !== 'string') return v; let m;
    if ((m = /^today(?:([+-]\d+)([dmy])?)?$/.exec(v))) { if (!m[1]) return today(); const d = new Date(fromDay(today(), 12)); const n = Number(m[1]); if (m[2] === 'm') { const k = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(k, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } else if (m[2] === 'y') d.setFullYear(d.getFullYear() + n); else d.setDate(d.getDate() + n); return toDay(d.getTime()); }
    if ((m = /^today([+-]\d+)?[dD]? (\d\d):(\d\d)$/.exec(v))) { const d = new Date(clock.now()); d.setDate(d.getDate() + Number(m[1] ?? 0)); d.setHours(Number(m[2]), Number(m[3]), 0, 0); return d.getTime(); }
    if ((m = /^now(?:([+-]\d+)([mhd]))?$/.exec(v))) { const off = m[1] ? Number(m[1]) * { m: 6e4, h: 36e5, d: 864e5 }[m[2]] : 0; if (Math.abs(off) < 1728e5) return clock.now() + off; return new Date(clock.now()).setHours(10, 0, 0, 0) + off; } // days away from now: count from 10 in the morning, so nothing lands at 3 AM because the app was opened at night
    if ((m = /^year([+-]\d+)?$/.exec(v))) return new Date(clock.now()).getFullYear() + Number(m[1] ?? 0);
    return v;
  };
  // Rows whose required links aren't loaded yet wait for the next pass.
  let queue = rows; let n0 = 0;
  while (queue.length) {
    const next = [];
    for (const { n, r } of queue) {
      if (++n0 % 100 === 0) yield;
      const t = store.tables.get(n); if (!t) { onError(`no table ${n}`, { n, r }); continue; }
      try {
        const { Key, ...rest } = r; const out = {}; const wait = {}; let missing = null;
        for (const [k, v0] of Object.entries(rest)) { const c = t.byName.get(k); if (!c) { onError(`${n} ${Key}: no field ${k}`, { n, r }); continue; } const v = rel(v0); if (c.references && v !== null) { const kk = String(v).replace(/^@/, ''); const hit = store.byKey(c.references, kk); if (hit) out[k] = hit.ID; else if (c.required || t.oneOf.concat(t.atMostOne).some((o) => o.includes(k)) || t.checks.some((x) => x.includes(`${k} IS NOT NULL`))) missing = `${k}: no row "${kk}" in ${c.references}`; else wait[k] = kk; } else out[k] = v; }
        if (missing) { next.push({ n, r, missing }); continue; }
        const row = store.save(n, out, { key: Key }); if (Object.keys(wait).length) later.push({ n, row, wait });
      } catch (e) { onError(`${n} ${r.Key}: ${e.field ? `${e.field}: ` : ''}${e.message}`, { n, r }); }
    }
    if (next.length === queue.length) { for (const q of next) onError(`${q.n} ${q.r.Key}.${q.missing}`, q); break; }
    queue = next;
  }
  for (const { n, row, wait } of later) for (const [k, kk] of Object.entries(wait)) { const hit = store.byKey(store.t(n).byName.get(k).references, kk); if (!hit) onError(`${n} ${row.Key}.${k}: no row "${kk}" in ${store.t(n).byName.get(k).references}`, { n, r: row }); else store.save(n, { [k]: hit.ID }, { id: row.ID }); }
  store.loading = false; for (const [n, d] of store.data) for (const r of d.rows.values()) { store.index(store.t(n), r); if (++n0 % 100 === 0) yield; }
  store.recording = true; store.quiet = false;
}
