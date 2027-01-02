// What leaves the Trash for good, what it takes along, and what has to stay.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Store } from '../app/core/store.js'; import { clock } from '../app/core/dates.js'; import { empty, leaving } from '../app/core/emptying.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url))); const now = clock.now; const on = (days, f) => { clock.now = () => now() - days * 864e5; try { return f(); } finally { clock.now = now; } };
const lib = () => { const s = new Store(tables); for (const d of s.data.values()) d.next = 100001; return s; };
/** Every link still leads somewhere. */
const whole = (s) => { for (const [to, l] of s.incoming) for (const { table, col } of l) for (const r of s.data.get(table).rows.values()) if (r[col] !== null && r[col] !== undefined) assert.ok(s.get(to, r[col]), `${table}.${col} leads nowhere`); };

test('after the days, and not before; put back in time, it stays', () => {
  const s = lib(); const [a, b, c] = ['old', 'new', 'back'].map((Name) => s.save('Tasks', { Name })); on(31, () => { s.trash('Tasks', a.ID); s.trash('Tasks', c.ID); }); on(29, () => s.trash('Tasks', b.ID)); s.untrash('Tasks', c.ID); const seen = []; s.touched = (t, k) => seen.push(`${t}|${k}`);
  assert.deepEqual(empty(s, { days: 30 }), { gone: 1, stayed: 0 }); assert.equal(s.get('Tasks', a.ID), null); assert.ok(s.get('Tasks', b.ID) && s.get('Tasks', c.ID)); assert.ok(seen.includes(`Tasks|${a.Key}`), 'the library and the other devices hear of it'); assert.deepEqual(empty(s), { gone: 1, stayed: 0 }); whole(s);
});
test('its parts, marks and history go along, and its name is nowhere any more', () => {
  const s = lib(); const l = s.save('Lists', { Name: 'Zanti party', ListType: 'Groceries' }); s.save('ListItems', { ListID: l.ID, [s.t('ListItems').meta.title.find((c) => !s.t('ListItems').byName.get(c)?.references)]: 'Zanti cake' }); s.save('RecordMarks', { EntityType: 'Lists', EntityKey: l.Key, IsStarred: 1 }); s.save('Lists', { Name: 'Zanti party 2' }, { id: l.ID }); const e = s.save('Tasks', { Name: 'Call', EntityType: 'Lists', EntityKey: l.Key }); s.trash('Lists', l.ID); empty(s);
  for (const [n, d] of s.data) for (const r of d.rows.values()) assert.doesNotMatch(JSON.stringify(r), /Zanti/, n); assert.deepEqual([s.get('Tasks', e.ID).EntityType, s.get('Tasks', e.ID).EntityKey], [null, null]); assert.equal(s.undo(), false); whole(s);
});
test('what something else needs stays, and says what needs it', () => {
  const s = lib(); const cal = s.save('Calendars', { Name: 'Work' }); const ev = s.save('CalendarEvents', { CalendarID: cal.ID, Title: 'Dentist', StartAt: now() }); s.trash('Calendars', cal.ID); const p = leaving(s); assert.equal(p.go.size, 0); assert.equal(p.stay[0].by.row.ID, ev.ID); assert.deepEqual(empty(s), { gone: 0, stayed: 1 }); assert.ok(s.get('Calendars', cal.ID));
  s.trash('CalendarEvents', ev.ID); assert.equal(empty(s).gone, 2); whole(s);
});
test('a feed you left takes its posts along, but not when you saved one', () => {
  const make = (saved) => { const s = lib(); const src = s.save('Sources', { Name: 'X' }); const f = s.save('Feeds', { Name: 'X', FeedType: s.t('Feeds').byName.get('FeedType').options[0], SourceID: src.ID }); s.save('Posts', { FeedID: f.ID, ExternalID: '1', Name: 'Post', PublishedAt: now(), PostType: s.t('Posts').byName.get('PostType').options[0], SavedAt: saved ? now() : null }, { key: 'feed:1' }); s.trash('Feeds', f.ID); const r = empty(s); whole(s); return [r.gone, s.all('Posts').length]; };
  assert.deepEqual(make(false), [1, 0]); assert.deepEqual(make(true), [0, 1]);
});
test('ready-made rows and answers from outside stay listed, so they never come back by themselves', () => {
  const s = lib(); const a = s.save('Tasks', { Name: 'From outside' }, { key: 'nws:1' }); s.trash('Tasks', a.ID); s.data.get('Tasks').next = 5; const b = s.save('Tasks', { Name: 'Came with it' }); s.trash('Tasks', b.ID); assert.deepEqual(empty(s), { gone: 0, stayed: 2 });
});
test('one of each kind of record, all in the Trash, can go without leaving a loose end', () => {
  const s = lib(); let n = 0; for (const t of s.tables.values()) { if (t.meta.device || ['RecordChanges', 'ChangeBatches'].includes(t.name)) continue; const set = {}; for (const c of t.columns) if (c.required && c.default === undefined) { if (c.references) { const r = s.all(c.references)[0]; if (r) set[c.name] = r.ID; } else set[c.name] = c.options?.[0] ?? (c.type === 'TEXT' ? 'x' : 1); } try { s.save(t.name, set); n++; } catch { /* needs more than this */ } }
  assert.ok(n > 300, String(n)); for (const [t, d] of s.data) for (const r of [...d.rows.values()]) if (!['RecordChanges', 'ChangeBatches'].includes(t) && !r.TrashedAt) { s.quiet = true; s.trash(t, r.ID); s.quiet = false; } const r = empty(s); assert.ok(r.gone > n * 0.9, JSON.stringify(r)); whole(s);
});
test('someone whose details were erased is not in the history either, after the days', () => {
  const s = lib(); const p = s.save('People', { FirstName: 'Zanti', LastName: 'Quill' }); const n = s.save('Notes', { Name: 'Lunch', Content: 'With Zanti' }); const other = s.save('Notes', { Name: 'Shop', Content: 'Milk' }); s.save('Notes', { Content: 'Eggs' }, { id: other.ID });
  on(31, () => { s.batch = { changes: [], Label: 'Erased Zanti' }; const b = s.batch; s.save('People', { FirstName: 'Someone', LastName: null }, { id: p.ID }); s.save('Notes', { Content: 'With someone' }, { id: n.ID }); s.batch = null; s.keep(b); }); for (const r of s.data.get('RecordChanges').rows.values()) if (r.EntityKey === n.Key) r.CreatedAt = now() - 40 * 864e5;
  const knows = () => [...s.data].some(([, d]) => [...d.rows.values()].some((r) => /Zanti|Quill/.test(JSON.stringify(r)))); empty(s, { days: 32 }); assert.ok(knows(), 'not before'); empty(s, { days: 30 }); assert.ok(!knows()); assert.equal(s.where('RecordChanges', { EntityKey: other.Key, FieldName: 'Content' }).length, 1, 'the rest keeps its history'); whole(s);
});
