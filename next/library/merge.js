// How changes made on two devices become one library (docs/security-and-sync.md, "Sync"). Plain data in, plain data out: no
// screens, no network, no keys. A row is known by "Table|Key", and its links are written as "@Key", as in library.js.
//
// A change is { h, o, t, k, v, w }:
//   h  its stamp: when, and by which device. Stamps compare as text, and every device agrees which of two is newer.
//   o  put (a row was added), set (some of it was changed) or del (deleted for good)
//   v  values by column. A set always carries whole groups.
//   w  for a set: what each group said before, so a change nobody saw can be told from one that was replaced on purpose
//
// The rules, which give the same library whatever order changes arrive in and however often:
//   - Columns that only make sense together (an amount and its currency) are one group. Each group keeps its newest set.
//     Until there is one it shows what the row was added with, so adding never undoes a change.
//   - Deleting for good is final. Moving to the Trash is an ordinary change.
//   - A row that needs another one waits out of sight until that one is here.
//   - Two rows that may exist only once (the same setting, the same pair) show as one. Both keep their own changes underneath.

const WIDE = 9; const COUNT = 5; const DEVICE = 12; const LETTERS = 'abcdefghijklmnopqrstuvwxyz234567';
export const STAMP = /^[0-9a-z]{14}[a-z2-7]{12}$/;
/** A change from a clock this far ahead would win every time, for as long as it is ahead. */
export const AHEAD = 24 * 36e5;
export const newDevice = () => [...crypto.getRandomValues(new Uint8Array(DEVICE))].map((b) => LETTERS[b & 31]).join('');
export const timeOf = (h) => parseInt(h.slice(0, WIDE), 36); export const deviceOf = (h) => h.slice(WIDE + COUNT);
/**
 * Stamps for this device's changes. A change made away from the others is stamped with when it was made, not when it was sent, and always
 * comes after what it replaced, whatever either clock said. count never repeats, so it is kept between visits.
 */
export class Clock {
  constructor(device, { now = () => Date.now(), count = 0 } = {}) { if (!/^[a-z2-7]{12}$/.test(device)) throw new Error('That is not a device.'); this.device = device; this.now = now; this.count = count; }
  /** at: when it was made. after: the newest stamp it replaces. */
  stamp(at = null, after = '') { const now = Math.floor(this.now()); let ms = Number.isFinite(at) && at > 0 ? Math.min(Math.floor(at), now) : now; if (after) ms = Math.max(ms, timeOf(after) + 1); return ms.toString(36).padStart(WIDE, '0') + (++this.count).toString(36).padStart(COUNT, '0') + this.device; }
  /** False when a stamp is a day or more ahead of this device's clock: one of the two clocks is wrong, so its changes must wait. */
  near(h) { return timeOf(h) - this.now() <= AHEAD; }
}

/** What one device knows and another doesn't yet: a table, a field or a choice from a newer Seymour. */
export class Newer extends Error { constructor(what) { super(`Another device uses a newer Seymour (${what}).`); this.name = 'Newer'; } }

const OWN = ['TrashedAt', 'CreatedAt'];
/** Every column of a table, and the group it changes with. */
export function groupsOf(t) {
  const has = new Set(t.columns.map((c) => c.name)); const up = new Map([...has, ...OWN].map((c) => [c, c])); const root = (c) => { while (up.get(c) !== c) c = up.get(c); return c; };
  const join = (cols) => { const l = [...new Set(cols)].filter((c) => has.has(c)); for (const c of l.slice(1)) { const [a, b] = [root(l[0]), root(c)].sort(); up.set(b, a); } };
  for (const l of [...(t.oneOf ?? []), ...(t.atMostOne ?? [])]) join(l);
  for (const c of t.checks ?? []) join(c.replace(/'[^']*'/g, '').match(/\b[A-Za-z]\w*\b/g) ?? []);
  for (const c of has) {
    if (/EntityType$/.test(c)) join([c, c.replace(/Type$/, 'Key')]);
    if (/Latitude$/.test(c)) join([c, c.replace(/Latitude$/, 'Longitude')]);
    if (/.Unit$/.test(c)) join([c, c.slice(0, -4)]);
    if (/CurrencyCode$/.test(c)) join([c, ...(t.meta?.money ?? []).map((m) => m.col).filter((m) => m.startsWith('Foreign') === c.startsWith('Foreign'))]);
  }
  join(['NorthLatitude', 'SouthLatitude', 'EastLongitude', 'WestLongitude']); join(['Unit', 'Quantity', 'Amount', 'Value']);
  return new Map([...up.keys()].map((c) => [c, root(c)]));
}

const plain = (v) => (v === undefined || v === '' ? null : typeof v === 'boolean' ? Number(v) : v);
const link = (v) => (typeof v === 'string' && v[0] === '@' ? v.slice(1) : null);
/** Rows that may exist only once although their table has no rule that says so. */
const ONCE = { Settings: [['SettingKey']], ModuleSettings: [['ModuleCode']], RuleRuns: [['DedupeKey']], Rules: [['RuleKey']], People: [['IsMe']] };

export class Merge {
  /**
   * @param {any} tables the library's tables
   * @param {{ state?: any, built?: (id: string) => any, leave?: (table: string, column: string) => boolean }} [o]
   * state: what save() gave. built: a row that comes with the app, as it comes, or null. Only changes to it are ever sent. leave: columns this device never sends.
   */
  constructor(tables, { state = null, built = () => null, leave = () => false } = {}) {
    this.built = built; this.leave = leave; this.rows = new Map(); this.kinds = new Map();
    for (const t of tables.values()) {
      const groups = groupsOf(t); const members = new Map(); for (const [c, g] of groups) (members.get(g) ?? members.set(g, []).get(g)).push(c);
      const refs = t.columns.filter((c) => c.references).map((c) => ({ name: c.name, to: c.references, needed: !!c.required, whole: t.meta?.partOf === c.references }));
      this.kinds.set(t.name, {
        groups, members, refs, options: new Map(t.columns.filter((c) => c.options).map((c) => [c.name, new Set(c.options)])), pairs: t.columns.filter((c) => /EntityType$/.test(c.name) && groups.has(c.name.replace(/Type$/, 'Key'))).map((c) => [c.name, c.name.replace(/Type$/, 'Key')]),
        once: [...(ONCE[t.name] ?? []), ...(t.unique ?? []), ...(t.uniqueWhenPresent ?? []), ...t.columns.filter((c) => c.unique || c.uniqueWhenPresent).map((c) => [c.name])].filter((l) => l.every((c) => groups.has(c))),
      });
    }
    this.memo = null; if (state) this.absorb(state);
  }
  save() { return [...this.rows]; }

  /** Throws before anything is touched, when a change can't be one of ours or comes from a newer Seymour. */
  look(c) {
    const bad = () => { throw new Error('That is not a change Seymour can read.'); };
    if (!c || typeof c !== 'object' || typeof c.t !== 'string' || typeof c.k !== 'string' || !c.k || c.k.length > 1000 || !STAMP.test(c.h ?? '')) bad();
    const kind = this.kinds.get(c.t); if (!kind) throw new Newer(c.t); if (!['put', 'set', 'del'].includes(c.o)) throw new Newer(String(c.o).slice(0, 20));
    if (c.o === 'del') return kind; if (!c.v || typeof c.v !== 'object' || Array.isArray(c.v)) bad();
    for (const [n, v] of Object.entries(c.v)) {
      if (!kind.groups.has(n)) throw new Newer(`${c.t}.${n}`.slice(0, 80)); if (!(v === null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v))) bad();
      if (v !== null && v !== '' && kind.options.has(n) && !kind.options.get(n).has(v)) throw new Newer(`${c.t}.${n}`);
    }
    return kind;
  }
  /** Takes one change in. Returns what it wrote over that whoever made it had not seen: [{ id, group, values }]. */
  apply(c) {
    const kind = this.look(c); const id = `${c.t}|${c.k}`; const lost = []; let r = this.rows.get(id); if (!r) this.rows.set(id, r = { g: {}, v: {} }); this.memo = null;
    if (c.o === 'del') { if (!r.d || c.h < r.d) r.d = c.h; r.g = {}; r.v = {}; delete r.p; return lost; }
    if (r.d) return lost; const put = c.o === 'put'; if (put && !(r.p >= c.h)) r.p = c.h;
    // Worked out as text, so "0..." (how it was added) is always older than "1..." (changed on purpose).
    const mark = (put ? '0' : '1') + c.h; const named = new Set(Object.keys(c.v).map((n) => kind.groups.get(n)));
    for (const g of put ? kind.members.keys() : named) {
      const was = r.g[g] ?? ''; if (mark <= was) continue; const cols = kind.members.get(g);
      if (!put && was[0] === '1' && (c.w?.[g] ?? '') !== was && cols.some((n) => plain(r.v[n]) !== plain(c.v[n]))) lost.push({ id, group: g, values: Object.fromEntries(cols.map((n) => [n, r.v[n] ?? null])) });
      r.g[g] = mark; for (const n of cols) { const v = plain(c.v[n]); if (v === null) delete r.v[n]; else r.v[n] = v; }
    }
    return lost;
  }

  /** Takes in everything another device knew, from its save(). The same as every change it had seen, in any order. */
  absorb(state) { // a group is named after one of its fields, so a library kept by an older version still fits
    this.memo = null; for (const [id, x] of state) {
      const kind = this.kinds.get(cut(id)[0]); if (!kind) throw new Newer(cut(id)[0]); let r = this.rows.get(id); if (!r) this.rows.set(id, r = { g: {}, v: {} });
      if (x.d) { if (!r.d || x.d < r.d) r.d = x.d; r.g = {}; r.v = {}; delete r.p; } if (r.d) continue; if (x.p && !(r.p >= x.p)) r.p = x.p;
      for (const [was, mark] of Object.entries(x.g)) { const g = kind.groups.get(was); if (!g) throw new Newer(`${cut(id)[0]}.${was}`); const cols = kind.members.get(g); if (mark <= (r.g[g] ?? '')) continue; r.g[g] = mark; for (const n of cols) { const v = plain(x.v[n]); if (v === null) delete r.v[n]; else r.v[n] = v; } }
    }
  }

  /** The library as every device with the same changes sees it: { rows, into, waiting }. into: a row shown as another one. */
  view() {
    if (this.memo) return this.memo; const live = new Map(); for (const [id, r] of this.rows) if (!r.d && (r.p || this.built(id))) live.set(id, r); const waiting = new Set(); const gone = (id) => !!this.rows.get(id)?.d;
    for (let again = true; again;) { again = false; for (const [id, r] of live) if (r.p) for (const f of this.kinds.get(cut(id)[0]).refs) { const k = link(r.v[f.name]); const to = `${f.to}|${k}`; if (k === null ? f.needed : (f.needed && !live.has(to) && !this.built(to)) || (f.whole && gone(to))) { live.delete(id); waiting.add(id); again = true; break; } } }
    const up = new Map(); const root = (id) => { while (up.has(id)) id = up.get(id); return id; }; let sets = new Map([...live.keys()].map((id) => [id, [id]])); let rows;
    for (;;) {
      rows = new Map(); for (const [id, l] of sets) rows.set(id, this.one(id, l, live, root)); let joined = false; const seen = new Map();
      for (const [id, row] of rows) { const t = cut(id)[0]; for (const [i, cols] of this.kinds.get(t).once.entries()) { if (cols.some((c) => row[c] === null || (c === 'IsMe' && !row[c]))) continue; const k = JSON.stringify([t, i, cols.map((c) => row[c])]); const other = seen.get(k); if (other === undefined) { seen.set(k, id); continue; } const [a, b] = [root(other), root(id)].sort(); if (a !== b) { up.set(b, a); joined = true; } } }
      if (!joined) break; sets = new Map(); for (const id of live.keys()) { const a = root(id); (sets.get(a) ?? sets.set(a, []).get(a)).push(id); }
    }
    const into = new Map(); for (const id of up.keys()) into.set(id, root(id)); return (this.memo = { rows, into, waiting, sets });
  }
  /** One row as it shows, out of everything known about it. */
  one(id, l, live, root) {
    const [t, k] = cut(id); const kind = this.kinds.get(t); const row = { Key: k }; let last = ''; const base = l.length === 1 && !live.get(id).p ? this.built(id) : null; for (const m of l) for (const mark of Object.values(live.get(m).g)) if (mark.slice(1) > last) last = mark.slice(1);
    for (const [g, cols] of kind.members) {
      if (base && !live.get(id).g[g]) { for (const c of cols) row[c] = plain(base[c]); continue; }
      let best = null; for (const m of l) { const r = live.get(m); const mark = r.g[g] ?? ''; if (l.length > 1 && g === 'TrashedAt' && !r.v.TrashedAt) { best = { r, rank: '9' }; break; } const rank = `${mark[0] ?? ''}${cols.some((c) => r.v[c] !== undefined) ? 1 : mark[0] === '1' ? 1 : 0}${mark}${m}`; if (!best || rank > best.rank) best = { r, rank }; }
      for (const c of cols) row[c] = best.r.v[c] ?? null;
    }
    for (const f of kind.refs) { const to = link(row[f.name]); if (to === null) continue; const at = `${f.to}|${to}`; row[f.name] = live.has(at) ? `@${cut(root(at))[1]}` : this.built(at) && !this.rows.get(at)?.d ? row[f.name] : null; }
    for (const [type, key] of kind.pairs) if (row[type] && row[key]) { const at = `${row[type]}|${row[key]}`; if (live.has(at)) row[key] = cut(root(at))[1]; }
    row.UpdatedAt = last ? timeOf(last) : plain(base?.UpdatedAt); return row;
  }

  /** A row nobody has been told about yet. Quick, for sending a whole library the first time. */
  add(id, now, clock) { const [t, k] = cut(id); const v = {}; for (const c of this.kinds.get(t).groups.keys()) if (!this.leave(t, c) && plain(now[c]) !== null) v[c] = plain(now[c]); const c = { h: clock.stamp(now.UpdatedAt), o: 'put', t, k, v }; this.apply(c); return [c]; }
  /** What to send because a row now looks like this (null: deleted for good). Takes it in here too. Nothing to say: an empty list. seen: one view() for several rows told together. */
  tell(id, now, clock, seen = this.view()) {
    const [t, k] = cut(id); const kind = this.kinds.get(t); if (!kind) return []; const { rows, sets } = seen; const was = rows.get(id); const out = [];
    const say = (o, key, v, w) => { const c = { h: o === 'del' ? clock.stamp() : clock.stamp(now.UpdatedAt, Object.values(w).map((m) => m.slice(1)).sort().at(-1)), o, t, k: key }; if (v) c.v = v; if (w) c.w = w; this.apply(c); out.push(c); };
    if (now === null) { for (const m of sets.get(id) ?? (this.rows.get(id)?.d ? [] : [id])) say('del', cut(m)[1]); return out; }
    if (this.rows.get(id)?.d) return out; const has = (c) => plain(now[c]); const mine = (c) => !this.leave(t, c);
    if (!was && !this.rows.get(id)?.p && !this.built(id)) return this.add(id, now, clock);
    const shown = was ?? this.built(id) ?? {}; const under = this.rows.get(id)?.v ?? {}; const v = {}; const groups = [];
    for (const [g, cols] of kind.members) {
      const changed = cols.filter((c) => mine(c) && c !== 'CreatedAt' && has(c) !== plain(shown[c])); if (!changed.length) continue; groups.push(g);
      // A link whose row hasn't come yet stays as it was, unless another link was picked in its place.
      const relinked = changed.some((c) => kind.refs.some((f) => f.name === c)); for (const c of cols) v[c] = changed.includes(c) ? has(c) : plain(shown[c] ?? (relinked ? null : under[c]));
    }
    // Rows shown as one are changed as one, so they stay one.
    if (groups.length) for (const m of sets.get(id) ?? [id]) say('set', cut(m)[1], v, Object.fromEntries(groups.map((g) => [g, this.rows.get(m)?.g[g] ?? ''])));
    return out;
  }
}
const cut = (id) => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
