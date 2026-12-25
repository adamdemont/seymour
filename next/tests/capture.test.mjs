// The camera, photos of words, recordings and Anki files: what is worked out here, without a camera.
import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { readFileSync, readdirSync, rmSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { deflateRawSync } from 'node:zlib';
import { PICKS, READS, SCANS, SCANFIELD, meaning, modelIn, tidyWords, vinFits } from '../app/ui/capture.js'; import { cardsOf, openAnki, readTables } from '../app/modules/anki.js'; import { makeIcs } from '../app/modules/events.js'; import { wordsInPdf, picturesInPdf } from '../app/modules/pdf-words.js'; import { phoneAlarm } from '../app/modules/phone-alarm.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url), 'utf8'));

test('a code means something only in the box it belongs to', () => {
  assert.equal(meaning('store', '9780441478125'), '9780441478125'); assert.equal(meaning('store', '0737628064502'), '737628064502'); assert.equal(meaning('store', '9780441478126'), null); assert.equal(meaning('store', 'https://example.com'), null);
  assert.equal(meaning('vin', 'I1M8GDM9AXKP042788'), '1M8GDM9AXKP042788'); assert.equal(meaning('vin', '1M8GDM9AXKP042789'), null); assert.ok(vinFits('11111111111111111')); assert.ok(!vinFits('1M8GDM9AXKP04278')); assert.equal(meaning('label', ' x#r-MovingBoxes-1 '), 'x#r-MovingBoxes-1');
});
test('words from a photo lose the specks and keep the lines', () => { assert.equal(tidyWords('  Yard   Sale\r\n~~ |\n\n\n\n9 AM\n—\n'), 'Yard Sale\n\n9 AM'); assert.equal(tidyWords(null), ''); });
test('every photo and scan button sits under a box that is there', async () => {
  const mods = {}; for (const f of readdirSync(new URL('../app/modules/', import.meta.url))) if (/^([A-Z]\d\d|X)\.js$/.test(f)) mods[f.slice(0, -3)] = (await import(`../app/modules/${f}`)).default; const field = (at, key) => { const [c, t] = at.split('/'); return mods[c].tools.find((x) => x.key === t)?.fields.find((f) => f.key === key); };
  for (const [at, key] of Object.entries(READS)) assert.equal(field(at, key)?.type, PICKS[at] ? 'text' : 'textarea', `${at} ${key}`); for (const [at, [key]] of Object.entries(SCANS)) assert.ok(['text', 'textarea'].includes(field(at, key)?.type), `${at} ${key}`);
  for (const c of Object.keys(SCANFIELD)) assert.ok(tables.some((t) => t.columns.some((x) => x.name === c)), c);
});

test('the model number comes out of the words on a label, and nothing is guessed', () => {
  assert.equal(modelIn('WHIRLPOOL CORP.\nMODEL NO. WDT750SAKZ\nSERIAL F91234567'), 'WDT750SAKZ'); assert.equal(modelIn('Model: SD-426\nMade in USA'), 'SD-426'); assert.equal(modelIn('Mod. No: 665.13743K700'), '665.13743K700'); assert.equal(modelIn('MODEL YEAR WARRANTY\nSERIAL F9123'), null); assert.equal(modelIn(''), null);
});
test('an alarm for the calendar app rings at its time, and only when that is ahead', () => {
  const x = makeIcs([{ uid: 'a', title: 'Walk back', at: Date.UTC(2027, 0, 2, 15), end: Date.UTC(2027, 0, 2, 15, 5), alarm: '0' }], 'Meter'); assert.match(x, /DTSTART:20270102T150000Z/); assert.match(x, /TRIGGER:-PT0M/); assert.equal(phoneAlarm([{ uid: 'b', title: 'x', at: Date.now() - 1000 }]), null); assert.ok(phoneAlarm([{ uid: 'b', title: 'x', at: Date.now() + 6e5 }]));
});

/** A PDF written by hand: each object in order, streams packed or not. */
const pdf = (...objs) => Uint8Array.from(Buffer.from(`%PDF-1.4\n${objs.map((o, i) => `${i + 1} 0 obj\n${typeof o === 'string' ? o : `<<${o.dict ?? ''}/Length ${o.body.length}>>\nstream\n${o.body}\nendstream`}\nendobj\n`).join('')}trailer\n<</Root 1 0 R>>\n`, 'latin1'));
test('the words come out of a PDF: line by line, by the font\'s own table, and never guessed', async () => {
  const page = (body, font, dict = '') => pdf('<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1/Resources<</Font<</F1 4 0 R>>>>>>', '<</Type/Page/Parent 2 0 R/Contents 5 0 R>>', font, { body, dict }, { body: 'begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfrange <0001> <0003> <0041> <0004> <0005> [<00E9> <00660069>] endbfrange' });
  const plain = '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>';
  assert.equal(await wordsInPdf(page('BT /F1 12 Tf 72 700 Td (Rent \\(due\\) ) Tj 0 -14 Td [(on)-300(the)20( 1st)] TJ ET', plain)), 'Rent (due)\non the 1st');
  assert.equal(await wordsInPdf(page('BT /F1 10 Tf 1 0 0 1 72 700 Tm <000100020003> Tj 15 0 Td <0004> Tj 30 0 Td <0005> Tj ET', '<</Type/Font/Subtype/Type0/ToUnicode 6 0 R/DescendantFonts[<</W[1[500 500 500 500 500]]>>]>>')).then((t) => t.replace(/\s/g, '')), 'ABC\u00e9fi');
  const z = (await import('node:zlib')).deflateSync(Buffer.from('BT /F1 12 Tf (Packed words) Tj ET')).toString('latin1'); assert.equal(await wordsInPdf(page(z, plain, '/Filter/FlateDecode')), 'Packed words');
  assert.equal(await wordsInPdf(page('q 100 0 0 100 0 0 cm /Im1 Do Q', plain)), ''); assert.deepEqual(await picturesInPdf(page('q Q', plain)), []);
  await assert.rejects(wordsInPdf(Uint8Array.from(Buffer.from('hello'))), /not a PDF/); await assert.rejects(wordsInPdf(Uint8Array.from(Buffer.from('%PDF-1.4 trailer <</Encrypt 9 0 R>>'))), /password/);
});

/** A small .apkg, made with a real SQLite. */
function apkg({ newest = false, long = '' } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'anki-')); const f = path.join(dir, 'c.db'); const db = new DatabaseSync(f); db.exec('PRAGMA page_size=1024; CREATE TABLE col (id integer primary key, crt integer not null, mod integer, scm integer, ver integer, dty integer, usn integer, ls integer, conf text, models text, decks text, dconf text, tags text); CREATE TABLE notes (id integer primary key, guid text, mid integer, mod integer, usn integer, tags text, flds text, sfld integer, csum integer, flags integer, data text); CREATE TABLE cards (id integer primary key, nid integer, did integer, ord integer, mod integer, usn integer, type integer, queue integer, due integer, ivl integer, factor integer, reps integer, lapses integer, left integer, odue integer, odid integer, flags integer, data text)');
  const both = { type: 0, flds: [{ name: 'Front' }, { name: 'Back' }], tmpls: [{ qfmt: '{{Front}}', afmt: '{{FrontSide}}<hr id=answer>{{Back}}' }, { qfmt: '{{Back}}', afmt: '{{FrontSide}}<hr>{{Front}}' }] }; const cloze = { type: 1, flds: [{ name: 'Text' }, { name: 'Extra' }], tmpls: [{ qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>{{Extra}}' }] };
  db.prepare('INSERT INTO col VALUES (1,?,0,0,11,0,0,0,?,?,?,?,?)').run(Date.UTC(2026, 0, 1, 12) / 1000, '{}', JSON.stringify({ 100: both, 200: cloze }), JSON.stringify({ 1: { name: 'Spanish::Food' } }), '{}', '{}');
  const n = db.prepare('INSERT INTO notes VALUES (?,?,?,0,0,?,?,0,0,0,?)'); n.run(1700000000001, 'gA', 100, '', `<b>la manzana</b> <img src="apple.png">\x1fthe apple &amp; tree[sound:manzana.mp3]${long}`, ''); n.run(1700000000002, 'gB', 200, '', 'The {{c1::Binghamton::city}} bus goes to {{c2::Vestal}}.\x1fRoute 35', '');
  const c = db.prepare('INSERT INTO cards VALUES (?,?,1,?,0,0,?,?,?,?,2300,4,?,0,0,0,0,?)'); c.run(1, 1700000000001, 0, 2, 2, 400, 30, 2, ''); c.run(2, 1700000000001, 1, 0, 0, 5, 0, 0, ''); c.run(3, 1700000000002, 0, 0, -1, 1, 0, 0, ''); c.run(4, 1700000000002, 1, 0, 0, 1, 0, 0, ''); for (let i = 0; i < 300; i++) { n.run(1800000000000 + i, `x${i}`, 100, '', `word ${i}\x1fmeaning ${i}`, ''); c.run(100 + i, 1800000000000 + i, 0, 0, 0, i, 0, 0, ''); } db.close();
  const files = [[newest ? 'collection.anki21b' : 'collection.anki21', readFileSync(f)], ['collection.anki2', Buffer.from('old')], ['media', Buffer.from('{"0":"apple.png","1":"manzana.mp3"}')], ['0', Buffer.from([1, 2, 3])], ['1', Buffer.from([4, 5])]]; rmSync(dir, { recursive: true }); const parts = []; const list = []; let at = 0;
  for (const [name, raw] of files) { const z = deflateRawSync(raw); const nm = Buffer.from(name); const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nm.length, 26); const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(8, 10); e.writeUInt32LE(z.length, 20); e.writeUInt32LE(raw.length, 24); e.writeUInt16LE(nm.length, 28); e.writeUInt32LE(at, 42); parts.push(h, nm, z); list.push(e, nm); at += 30 + nm.length + z.length; }
  const dirs = Buffer.concat(list); const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(dirs.length, 12); e.writeUInt32LE(at, 16); return new Blob([...parts, dirs, e]);
}
test('an Anki file gives its cards, pictures, sounds and dates', async () => {
  const { cards, media } = await openAnki(apkg({ long: ' and more'.repeat(900) })); assert.equal(cards.length, 303); const [a, b, c] = cards; assert.deepEqual([a.deck, a.front, a.pic, a.sound, a.state, a.due, a.gap, a.lapses], ['Spanish, Food', 'la manzana', 'apple.png', 'manzana.mp3', 'Review', '2027-02-05', 30, 2]); assert.ok(a.back.startsWith('the apple & tree') && a.back.length > 8000, 'a long note runs over several pages of the file');
  assert.equal(b.front, a.back); assert.equal(b.back, 'la manzana'); assert.equal(b.state, 'New'); assert.equal(c.front, 'The {{Binghamton}} bus goes to {{Vestal}}.'); assert.equal(c.back, null); assert.equal(c.state, 'Paused'); assert.equal(new Set(cards.map((x) => x.key)).size, 303); assert.deepEqual([...await media.get('apple.png').bytes()], [1, 2, 3]);
});
test('a file Seymour cannot read says what to do', async () => { await assert.rejects(openAnki(apkg({ newest: true })), /Support older Anki versions/); assert.throws(() => readTables(new Uint8Array(200), ['notes'])); assert.deepEqual(cardsOf({ col: [], notes: [], cards: [] }), []); });
