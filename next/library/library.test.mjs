import test from 'node:test'; import assert from 'node:assert/strict';
import { Library, PAGES, pageOf, lineUp } from './library.js'; import { memoryIdb, Full } from './idb.js'; import * as C from './crypt.js'; import { newCode, openFile, sealFile, tidyCode } from './crypt.js';
const PW = 'a dimension of sound'; const make = async (disk = memoryIdb()) => { const code = newCode(); const l = new Library(disk, { turn: lineUp('t') }); await l.create(PW, code); return { l, disk, code }; };
const again = async (disk, secret = PW) => { const l = new Library(disk, { turn: lineUp('t') }); assert.equal(await l.unlock(secret), true); return { l, rows: await l.load() }; };
const row = (k, o = {}) => ({ Key: k, Name: `Row ${k}`, ...o });

test('password and recovery code open it, nothing else does', async () => {
  const { disk, code } = await make(); const l = new Library(disk); assert.equal(await l.unlock('a dimension of sight'), false); assert.equal(await l.unlock(''), false); assert.equal(l.key, null);
  await again(disk, code.toLowerCase().replaceAll('-', ' ')); assert.equal(tidyCode(code), code); assert.match(code, /^([2-9A-HJKMNP-Z]{4}-){5}[2-9A-HJKMNP-Z]{4}$/);
});
test('changes come back, deletes stay deleted, before and after folding', async () => {
  const { l, disk } = await make(); await l.write({ 'People|a': row('a'), 'People|b': row('b') }); await l.write({ 'People|b': null, 'People|a': row('a', { Name: 'Rod' }) });
  for (let i = 0; i < 2; i++) { const { rows, l: x } = await again(disk); assert.deepEqual([...rows.keys()], ['People|a']); assert.equal(rows.get('People|a').Name, 'Rod'); assert.deepEqual(x.damaged, []); assert.equal(await l.fold(), i === 0); }
  assert.equal((await disk.keys('log')).length, 0); await l.write({ 'People|a': null }); await l.fold(); assert.equal((await again(disk)).rows.size, 0); assert.equal((await disk.keys('pages')).length, 0);
});
test('many changes fold by themselves and none are lost', async () => {
  const { l, disk } = await make(); const want = new Map(); for (let i = 0; i < 400; i++) { const id = `Tasks|k${(i * 7) % 90}`; const r = i % 11 === 5 ? null : row(id, { n: i }); await l.write({ [id]: r }); if (r) want.set(id, r); else want.delete(id); }
  const { rows } = await again(disk); assert.equal(rows.size, want.size); for (const [id, r] of want) assert.deepEqual(rows.get(id), r); assert.ok((await disk.keys('log')).length < 150);
});
test('nothing readable is on the disk: no names, tables, keys or password', async () => {
  const { l, disk, code } = await make(); await l.write({ 'Conditions|secret-key': row('secret-key', { Name: 'Kanamit cookbook' }) }); await l.putFile('f1', new TextEncoder().encode('To Serve Man')); await l.fold(); await l.write({ 'People|x': row('x') });
  const text = JSON.stringify([...disk.data].map(([s, m]) => [s, [...m]]), (k, v) => (v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : v)); for (const w of ['Kanamit', 'secret-key', 'Conditions', 'People', 'Serve', PW, code, tidyCode(code)]) assert.ok(!text.includes(w), w);
});
test('a failed save throws, changes nothing, and works when tried again', async () => {
  const { l, disk } = await make(); await l.write({ 'People|a': row('a') }); disk.failNext = new Full(); await assert.rejects(l.write({ 'People|b': row('b') }), /out of room/); assert.equal((await again(disk)).rows.size, 1); await l.write({ 'People|b': row('b') }); assert.equal((await again(disk)).rows.size, 2);
  disk.failNext = new Full(); await assert.rejects(l.fold()); const { rows, l: x } = await again(disk); assert.equal(rows.size, 2); assert.deepEqual(x.damaged, []);
});
test('damage is noticed, the rest still opens, and nothing is written over it', async () => {
  const { l, disk } = await make(); await l.write(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`People|p${i}`, row(`p${i}`)]))); await l.fold(); const page = pageOf('People|p3'); const box = disk.data.get('pages').get(page); const bad = { ...box, data: box.data.slice() }; bad.data[9] ^= 1; disk.data.get('pages').set(page, bad);
  const { rows, l: x } = await again(disk); assert.deepEqual(x.damaged, [`page ${page}`]); assert.ok(rows.size >= 37 && !rows.has('People|p3')); await x.write({ 'People|p3': row('p3') }); assert.equal(await x.fold(), false); assert.equal(disk.data.get('pages').get(page), bad); assert.ok((await again(disk)).rows.has('People|p3'));
});
test('a page taken out, moved, or put back from an older copy is noticed', async () => {
  const { l, disk } = await make(); const ids = Array.from({ length: 30 }, (_, i) => `Tasks|t${i}`); await l.write(Object.fromEntries(ids.map((i) => [i, row(i)]))); await l.fold(); const p = disk.data.get('pages'); const [a, b] = [...p.keys()]; const old = p.get(a); const id = ids.find((i) => pageOf(i) === a);
  await l.write({ [id]: row(id, { Name: 'new' }) }); await l.fold(); const now = p.get(a); p.set(a, old); assert.deepEqual((await again(disk)).l.damaged, [`page ${a}`]); p.set(a, p.get(b)); assert.deepEqual((await again(disk)).l.damaged, [`page ${a}`]); p.delete(a); assert.deepEqual((await again(disk)).l.damaged, [`page ${a}`]); p.set(a, now); assert.deepEqual((await again(disk)).l.damaged, []);
});
test('a change cut out of the log is noticed, and the log is never folded over the hole', async () => {
  const { l, disk } = await make(); for (const k of 'abc') await l.write({ [`People|${k}`]: row(k) }); disk.data.get('log').delete(2); const { l: x, rows } = await again(disk); assert.equal(rows.size, 2); assert.equal(x.damaged.length, 1); assert.equal(await x.fold(), false); await assert.rejects(l.fold(), /missing/); assert.equal((await disk.keys('log')).length, 2);
});
test('a new password works at once, the old one stops, the code still opens it, rows are untouched', async () => {
  const { l, disk, code } = await make(); await l.write({ 'People|a': row('a') }); assert.equal(await l.change('wrong one', { password: 'x' }), false); assert.equal(await l.change(PW, { password: 'a dimension of mind' }), true); const x = new Library(disk); assert.equal(await x.unlock(PW), false); assert.equal((await again(disk, 'a dimension of mind')).rows.size, 1); assert.equal((await again(disk, code)).rows.size, 1);
  const next = newCode(); assert.equal(await l.change(code, { code: next }), true); assert.equal(await x.unlock(code), false); assert.equal((await again(disk, next)).rows.size, 1);
});
test('a lock made weaker by hand is refused', async () => { const { disk } = await make(); const lock = structuredClone(disk.data.get('meta').get('lock')); lock.pass.kdf.memory = 8; disk.data.get('meta').set('lock', lock); await assert.rejects(new Library(disk).unlock(PW), /does not accept/); });
test('two windows: each sees the other, and neither loses a change', async () => {
  const disk = memoryIdb(); const turn = lineUp('two'); const code = newCode(); const wires = new Set(); const wire = () => { const w = { postMessage(d) { for (const o of wires) if (o !== w) setTimeout(() => o.onmessage?.({ data: d })); } }; wires.add(w); return w; };
  const a = new Library(disk, { turn, channel: wire() }); await a.create(PW, code); const b = new Library(disk, { turn, channel: wire() }); await b.unlock(PW); await b.load(); const got = { a: {}, b: {} }; a.onOther = (r) => Object.assign(got.a, r); b.onOther = (r) => Object.assign(got.b, r);
  await Promise.all([...Array(40).keys()].map((i) => (i % 2 ? a : b).write({ [`Tasks|${i}`]: row(i) }))); await new Promise((r) => { setTimeout(r, 30); }); await a.catchUp(); await b.catchUp(); assert.equal(Object.keys(got.a).length, 20); assert.equal(Object.keys(got.b).length, 20); const { rows } = await again(disk); assert.equal(rows.size, 40);
});
test('a window that slept through a fold is told to open again instead of writing', async () => { const disk = memoryIdb(); const { l: a } = await make(disk); const b = new Library(disk, { turn: a.turn }); await b.unlock(PW); await b.load(); await a.write({ 'People|a': row('a') }); await a.fold(); let stale = null; b.onStale = (w) => { stale = w; }; await assert.rejects(b.write({ 'People|b': row('b') }), { name: 'Stale' }); assert.equal(stale, 'folded'); });
test('files are sealed one by one', async () => { const { l, disk } = await make(); const f = crypto.getRandomValues(new Uint8Array(50000)); await l.putFile('scan', f); const { l: x } = await again(disk); assert.deepEqual(await x.getFile('scan'), f); disk.data.get('files').set('other', disk.data.get('files').get('scan')); await assert.rejects(x.getFile('other')); await x.dropFile('scan'); assert.equal(await x.getFile('scan'), null); });
test('staying open runs out, and locking ends it', async () => { const { l, disk } = await make(); await l.write({ 'People|a': row('a') }); await l.stay(50); const x = new Library(disk); assert.equal(await x.stayed(), true); assert.equal((await x.load()).size, 1); await new Promise((r) => { setTimeout(r, 60); }); assert.equal(await new Library(disk).stayed(), false); await l.stay(5000); await l.forget(); assert.equal(await new Library(disk).stayed(), false); await assert.rejects(l.write({ 'People|b': row('b') }), /locked/); });
test('a saved copy opens only with its own password, whole', async () => { const text = await sealFile('witching', { rows: 1, savedAt: 5 }, { 'People|a': row('a') }); assert.ok(!text.includes('Row a')); assert.deepEqual((await openFile('witching', text)).body, { 'People|a': row('a') }); await assert.rejects(openFile('Witching', text), /password/); const f = JSON.parse(text); f.rows = 2; await assert.rejects(openFile('witching', JSON.stringify(f)), /changed/); await assert.rejects(openFile('witching', text.slice(0, -40)), /missing/); });
test('rows spread over the pages', () => { const n = new Set(Array.from({ length: 5000 }, (_, i) => pageOf(`Tasks|${i}`))); assert.ok(n.size > PAGES * 0.95); });
test('a copy made to freeze or fill the device is refused at once', async () => {
  const good = JSON.parse(await C.sealFile('a dimension of sound', {}, { a: 1 })); const t = Date.now();
  for (const kdf of [{ memory: 1048576, passes: 20 }, { memory: 65536, passes: 1e9 }, { lanes: 1e6 }, { lanes: 1.5 }, { memory: '65536x' }, { name: 'none' }]) await assert.rejects(C.openFile('a dimension of sound', JSON.stringify({ ...good, kdf: { ...good.kdf, ...kdf } })), C.NotACopy);
  for (const x of [{ salt: '%%%' }, { salt: 5 }, { iv: {} }, { data: '*' }, { kdf: null }]) await assert.rejects(C.openFile('a dimension of sound', JSON.stringify({ ...good, ...x })), C.NotACopy); assert.ok(Date.now() - t < 2000);
  const big = new Uint8Array(await new Response(new Blob([new Uint8Array(5e6)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); await assert.rejects(C.unzip(big, 1e6), RangeError); assert.equal((await C.unzip(big)).length, 5e6);
});
test('a second device joins with the password or the code, and has the same key', async () => {
  const { l, code } = await make(); await l.write({ 'People|a': row('a') }); const file = JSON.parse(JSON.stringify(await l.lockFile())); assert.doesNotMatch(JSON.stringify(file), /Row|dimension/); for (const secret of [PW, code]) { const d = memoryIdb(); const x = new Library(d, { turn: lineUp('u') }); assert.equal(await x.join(file, 'not it, sorry'), false); assert.equal(await x.exists(), false); assert.equal(await x.join(file, secret), true); assert.equal(x.id, l.id); assert.equal((await x.load()).size, 0); assert.deepEqual(await C.unseal(x.key, 't', await C.seal(l.key, 't', [1])), [1]); await x.write({ 'People|b': row('b') }); assert.equal((await again(d)).rows.size, 1); await assert.rejects(x.join(file, secret), /already a library/); }
  for (const bad of [null, {}, { app: 'seymour-next', lock: {} }, { ...file, app: 'other' }, { ...file, lock: { ...file.lock, pass: { data: 1 } } }]) await assert.rejects(new Library(memoryIdb()).join(bad, PW), /nothing this Seymour can open/); await assert.rejects(new Library(memoryIdb()).join({ ...file, format: 4 }, PW), /newer Seymour/);
});
test('a password changed on one device reaches the others, and a made-up lock does not', async () => {
  const { l } = await make(); const d = memoryIdb(); const x = new Library(d, { turn: lineUp('v') }); await x.join(await l.lockFile(), PW); assert.equal(await x.follows(await l.lockFile()), false); await l.change(PW, { password: 'a dimension of mind' }); const file = JSON.parse(JSON.stringify(await l.lockFile()));
  const forged = (await make()).l; await assert.rejects(x.follows(await forged.lockFile()), /another library/); const { proof: _, ...bare } = file; await assert.rejects(x.follows({ ...bare, proof: file.lock.pass }), /left alone/); assert.equal(await x.check(PW), true); assert.equal(await x.follows(file), true); assert.equal(await x.check('a dimension of mind'), true); assert.equal(await x.check(PW), false);
});
test('what is kept beside a change is saved with it, or not at all', async () => { const { l, disk } = await make(); await l.write({ 'People|a': row('a') }, null, (rows) => ({ touched: Object.keys(rows) })); assert.deepEqual(await l.kept('touched'), ['People|a']); disk.failNext = new Full(); await assert.rejects(l.write({ 'People|b': row('b') }, null, { touched: ['b'] })); assert.deepEqual(await l.kept('touched'), ['People|a']); });
