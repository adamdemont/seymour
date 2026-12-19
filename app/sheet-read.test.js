import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, crc32 } from 'node:zlib';
import { parseDelimited, sheetOf, readXlsx, readDate, readYes, columnName, matchable, unzip } from './sheet-read.js';

/** A zip of these files, the first stored and the rest deflated. @param {[string, string][]} files */
function zip(files) {
  const parts = [], dir = [];
  let at = 0;
  files.forEach(([name, text], i) => {
    const raw = Buffer.from(text), n = Buffer.from(name);
    const data = i === 0 ? raw : deflateRawSync(raw);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(i === 0 ? 0 : 8, 8);
    head.writeUInt32LE(crc32(raw), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(i === 0 ? 0 : 8, 10);
    c.writeUInt32LE(crc32(raw), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(head, n, data); dir.push(c, n);
    at += 30 + n.length + data.length;
  });
  const cd = Buffer.concat(dir);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  const b = Buffer.concat([...parts, cd, end]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test('Pasted rows: tabs, quotes, line breaks in a cell, blank lines', () => {
  assert.deepEqual(parseDelimited('Name\tCity\nAcme\tTampa\n\nGlobex\t"Fort Myers"\n'), [['Name', 'City'], ['Acme', 'Tampa'], ['Globex', 'Fort Myers']]);
  assert.deepEqual(parseDelimited('﻿a,b\r\n"x, y","say ""hi""\nthere"\r\n'), [['a', 'b'], ['x, y', 'say "hi"\nthere']]);
  assert.deepEqual(parseDelimited('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
});

test('A sheet names blank headers by their column and pads short rows', () => {
  const s = sheetOf('x', [['Name', ''], ['Acme'], ['Globex', 'Tampa', 'extra']]);
  assert.deepEqual(s.headers, ['Name', 'B', 'C']);
  assert.deepEqual(s.rows, [['Acme', '', ''], ['Globex', 'Tampa', 'extra']]);
  assert.equal(columnName(0), 'A');
  assert.equal(columnName(27), 'AB');
});

test('An .xlsx workbook: shared and inline strings, numbers, gaps, two sheets', async () => {
  const buf = zip([
    ['xl/workbook.xml', '<workbook><sheets><sheet name="Jobs" sheetId="1" r:id="rId1"/><sheet name="Empty &amp; done" sheetId="2" r:id="rId2"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>'],
    ['xl/sharedStrings.xml', '<sst><si><t>Title</t></si><si><r><t>Pay</t></r><r><t xml:space="preserve"> rate</t></r></si><si><t>Tech &lt;lead&gt;</t></si></sst>'],
    ['xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="inlineStr"><is><t>Remote</t></is></c><c r="C2"><v>45.5</v></c></row></sheetData></worksheet>'],
    ['xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>'],
  ]);
  const sheets = await readXlsx(buf);
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].name, 'Jobs');
  assert.deepEqual(sheets[0].headers, ['Title', 'B', 'Pay rate']);
  assert.deepEqual(sheets[0].rows, [['Tech <lead>', 'Remote', '45.5']]);
});

test('A file that isn\'t a zip is refused', () => {
  assert.throws(() => unzip(new ArrayBuffer(40)), /Not a zip/);
});

test('Dates read only as precisely as written, never guessed', () => {
  assert.equal(readDate('2024-03-05'), '2024-03-05');
  assert.equal(readDate('3/5/2024'), '2024-03-05');
  assert.equal(readDate('2024/03/05'), '2024-03-05', 'Goodreads');
  assert.equal(readDate('03/05/24'), '2024-03-05');
  assert.equal(readDate('Mar 5, 2024'), '2024-03-05');
  assert.equal(readDate('5 March 2024'), '2024-03-05');
  assert.equal(readDate('March 2024'), '2024-03');
  assert.equal(readDate('3/2024'), '2024-03');
  assert.equal(readDate('2024'), '2024');
  assert.equal(readDate('45356'), '2024-03-05');
  assert.equal(readDate('2/30/2024'), null);
  assert.equal(readDate('soon'), null);
  assert.equal(readDate('13/5/2024'), null);
});

test('Yes and no, and names to match columns by', () => {
  assert.ok(readYes('Yes') && readYes('x') && readYes('TRUE') && readYes('1'));
  assert.ok(!readYes('') && !readYes('no') && !readYes('0'));
  assert.equal(matchable('Company Name'), 'companyname');
  assert.equal(matchable('Résumé'), 'resume');
});
