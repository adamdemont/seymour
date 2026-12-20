import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pagesToPdf } from './pdf-pages.js';

// A stand-in JPEG body: the writer copies the bytes as they are.
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const text = (/** @type {Uint8Array} */ b) => new TextDecoder('latin1').decode(b);

test('scanned pages make one PDF whose cross-reference table points at each object', () => {
  const pdf = pagesToPdf([{ jpeg, width: 400, height: 300 }, { jpeg, width: 300, height: 500 }], { title: 'Lease (page 1)' });
  const s = text(pdf);
  assert.ok(s.startsWith('%PDF-1.4\n'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  const startxref = Number(/startxref\n(\d+)/.exec(s)?.[1]);
  assert.ok(s.slice(startxref).startsWith('xref\n0 10\n'), 'xref where startxref says');
  const rows = s.slice(startxref).split('\n').slice(3, 12);
  rows.forEach((row, i) => assert.ok(s.slice(Number(row.slice(0, 10))).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  assert.match(s, /\/Count 2/);
  assert.match(s, /\/Title \(Lease \\\(page 1\\\)\)/);
});

test('a wide photo gets a landscape page and a tall one a portrait page, each fitted inside the margins', () => {
  const s = text(pagesToPdf([{ jpeg, width: 4000, height: 3000 }, { jpeg, width: 3000, height: 4000 }]));
  const boxes = [...s.matchAll(/\/MediaBox \[0 0 (\d+) (\d+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(boxes, [[792, 612], [612, 792]]);
  const draws = [...s.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm/g)].map((m) => m.slice(1).map(Number));
  for (const [i, [w, h, x, y]] of draws.entries()) {
    const [pw, ph] = boxes[i];
    assert.ok(x >= 18 - 0.01 && y >= 18 - 0.01 && x + w <= pw - 18 + 0.01 && y + h <= ph - 18 + 0.01);
  }
});

test('no pages is an error, not an empty file', () => {
  assert.throws(() => pagesToPdf([]));
});
