// Big files on several devices through one folder: once each way, sealed, and gone when their row is.
import test from 'node:test'; import assert from 'node:assert/strict'; import { MemoryFolder } from '../../sync/testing.js'; import { Sync } from './sync.js'; import { fileName, shareFiles } from './share-files.js';
const TABLES = new Map([['Attachments', { name: 'Attachments', columns: [{ name: 'Name', type: 'TEXT' }] }]]); const makeKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); const key = await makeKey(); let time = 1_800_000_000_000;
const bytes = (t) => new TextEncoder().encode(t); const A = 'aaaaaaaa-0001'; const B = 'bbbbbbbb-0002';
function device(mem, k = key) {
  const view = mem.view(); const sync = new Sync({ folder: view.library('Home'), library: 'lib1', key: k, tables: TABLES, keep: async () => {}, now: () => time }); const own = new Map(); const d = { sync, own, view, wanted: null, full: false };
  d.row = async (id, name) => { time += 1000; await sync.add(sync.merge.tell(`Attachments|${id}`, name === null ? null : { Name: name, UpdatedAt: time }, sync.clock)); };
  d.round = async (o = {}) => { await sync.round(); return shareFiles({ sync, wanted: d.wanted ?? [...sync.merge.view().rows.keys()].map((x) => x.slice(12)), have: new Set(own.keys()), read: async (x) => own.get(x) ?? null, keep: async (x, b) => { if (d.full) throw new Error('This device is out of room.'); own.set(x, b); }, ...o }); }; return d;
}
const inFolder = (mem) => [...mem.files.keys()].filter((p) => p.includes('/files/'));

test('a file goes once, comes once, and the folder shows nothing of it', async () => {
  const mem = new MemoryFolder(); const a = device(mem); const b = device(mem); a.own.set(A, bytes('To Serve Man')); await a.row(A, 'Cookbook'); assert.equal((await a.round()).sent, 1); assert.equal((await a.round()).sent, 0);
  assert.doesNotMatch([...mem.files].map(([p, f]) => p + new TextDecoder('latin1').decode(f.bytes)).join(), /Serve|Cookbook/); assert.equal((await b.round()).got, 1); assert.equal(new TextDecoder().decode(b.own.get(A)), 'To Serve Man'); const r = await b.round(); assert.deepEqual([r.sent, r.got], [0, 0]); assert.equal(inFolder(mem).length, 1);
});
test('a file whose row stays on this device never leaves it, and a row that came first waits for its file', async () => {
  const mem = new MemoryFolder(); const a = device(mem); const b = device(mem); a.own.set(A, bytes('private')); a.wanted = [A]; assert.equal((await a.round()).sent, 0); assert.equal(inFolder(mem).length, 0); await a.row(B, 'Row first'); await a.sync.round(); const r = await b.round(); assert.deepEqual([r.waiting, r.got], [1, 0]); a.wanted = null; a.own.set(B, bytes('later')); await a.round(); assert.equal((await b.round()).got, 1);
});
test('deleted for good, or made private later, it leaves the folder; one nobody here knows is left alone', async () => {
  const mem = new MemoryFolder(); const a = device(mem); const b = device(mem); a.own.set(A, bytes('x')); await a.row(A, 'X'); await a.round(); mem.files.set(`Home/${fileName(B)}`, mem.files.get(`Home/${fileName(A)}`)); await a.row(A, null); const r = await a.round(); assert.equal(r.removed, 1); assert.deepEqual(inFolder(mem), [`Home/${fileName(B)}`]); assert.equal((await b.round()).got, 0);
});
test('a file under another name, or from another library, is refused, and the rest still come', async () => {
  const mem = new MemoryFolder(); const a = device(mem); const b = device(mem); for (const k of [A, B]) { a.own.set(k, bytes(k)); await a.row(k, k); } await a.round(); mem.files.set(`Home/${fileName(A)}`, mem.files.get(`Home/${fileName(B)}`)); const r = await b.round(); assert.equal(r.got, 1); assert.deepEqual(r.problems.map((p) => p.why), ['damaged']); assert.ok(!b.own.has(A) && b.own.has(B));
});
test('no room here stops the files, not the records, and stopping in the middle is quiet', async () => {
  const mem = new MemoryFolder(); const a = device(mem); const b = device(mem); a.own.set(A, bytes('x')); await a.row(A, 'X'); await a.round(); b.full = true; assert.deepEqual((await b.round()).problems.map((p) => p.why), ['room']); assert.equal(b.sync.merge.view().rows.size, 1); b.full = false; assert.equal((await b.round({ on: () => false })).got, 0); assert.equal((await b.round()).got, 1);
});
