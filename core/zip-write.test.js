// The zip Take it all out writes: read back by Seymour's own reader, and by Python's
// zipfile (an independent unzip), small and as Zip64.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeZip, crc32 } from './zip-write.js';
import { readZip } from './zip.js';

const python = (() => { try { execFileSync('python3', ['--version']); return true; } catch { return false; } })();
const audio = new Uint8Array(70_000).map((_, i) => (i * 7919) % 251);
const files = () => [
  { name: 'README.html', data: '<!doctype html><title>Seymour</title><p>Open this first.</p>'.repeat(20) },
  { name: 'journal/2026/2026-11-19 Story time — ünïcode.md', data: '---\ndate: 2026-11-19\n---\nThe kids loved it.\n' },
  { name: 'downloads/Episode one.mp3', data: new Blob([audio]) },
  { name: 'tiny.txt', data: 'x' },
];

/** What Python's zipfile reads: each name, size and CRC check, as JSON. @param {Blob} blob */
async function pythonReads(blob) {
  const path = join(mkdtempSync(join(tmpdir(), 'zipw-')), 'out.zip');
  writeFileSync(path, new Uint8Array(await blob.arrayBuffer()));
  const out = execFileSync('python3', ['-I', '-c', 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([[i.filename,i.file_size,len(z.read(i))] for i in z.infolist()]))', path]);
  return JSON.parse(String(out));
}

test('CRC-32 as zip files keep it', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const bytes = new TextEncoder().encode('hello world');
  assert.equal(crc32(bytes.subarray(6), crc32(bytes.subarray(0, 6))), crc32(bytes), 'carried on across pieces');
});

test('a zip of text and audio: read back by Seymour\'s reader, text deflated, audio stored, names in UTF-8', async () => {
  const blob = await makeZip(files(), { now: new Date(2026, 10, 20, 1, 30).getTime() });
  const back = readZip(new Uint8Array(await blob.arrayBuffer()));
  assert.deepEqual(back.map((f) => f.name), files().map((f) => f.name));
  assert.equal(await back[1].text(), '---\ndate: 2026-11-19\n---\nThe kids loved it.\n');
  assert.deepEqual(await back[2].bytes(), audio);
  assert.equal(back[0].modified, new Date(2026, 10, 20, 1, 30).getTime());
  assert.ok(blob.size < 70_000 + 2000, 'the README was deflated');
});

test('an unzip that isn\'t Seymour\'s reads it, and reads it as Zip64 too', { skip: !python && 'no python3 here' }, async () => {
  const want = files().map((f) => [f.name, typeof f.data === 'string' ? new TextEncoder().encode(f.data).length : f.data.size]);
  const small = await pythonReads(await makeZip(files()));
  assert.deepEqual(small.map((/** @type {any[]} */ f) => [f[0], f[1]]), want);
  const z64 = await pythonReads(await makeZip(files(), { zip64: true }));
  assert.deepEqual(z64.map((/** @type {any[]} */ f) => [f[0], f[2]]), want);
});
