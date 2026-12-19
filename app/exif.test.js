import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readExif } from './exif.js';

/** A tiny JPEG with an EXIF block: Make, Model, and DateTimeOriginal in the Exif IFD (little-endian). */
function jpeg() {
  const make = 'Sample\0', model = 'Cam 1\0', when = '2026:07:04 18:30:05\0';
  const ifd0 = 8, entries0 = 3, exifIfd = ifd0 + 2 + entries0 * 12 + 4, dataAt = exifIfd + 2 + 12 + 4;
  const tiff = new Uint8Array(dataAt + make.length + model.length + when.length);
  const v = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49]); v.setUint16(2, 42, true); v.setUint32(4, ifd0, true);
  const entry = (/** @type {number} */ o, /** @type {number} */ tag, /** @type {number} */ type, /** @type {number} */ count, /** @type {number} */ value) => { v.setUint16(o, tag, true); v.setUint16(o + 2, type, true); v.setUint32(o + 4, count, true); v.setUint32(o + 8, value, true); };
  v.setUint16(ifd0, entries0, true);
  entry(ifd0 + 2, 0x010f, 2, make.length, dataAt);
  entry(ifd0 + 14, 0x0110, 2, model.length, dataAt + make.length);
  entry(ifd0 + 26, 0x8769, 4, 1, exifIfd);
  v.setUint16(exifIfd, 1, true);
  entry(exifIfd + 2, 0x9003, 2, when.length, dataAt + make.length + model.length);
  [...make + model + when].forEach((c, i) => { tiff[dataAt + i] = c.charCodeAt(0); });
  const app1 = new Uint8Array(10 + tiff.length);
  const a = new DataView(app1.buffer);
  a.setUint16(0, 0xffe1); a.setUint16(2, 8 + tiff.length); a.setUint32(4, 0x45786966); a.setUint16(8, 0);
  app1.set(tiff, 10);
  return new Uint8Array([0xff, 0xd8, ...app1, 0xff, 0xda, 0, 2]).buffer;
}

test('readExif finds when a photo was taken and the camera, and nothing else', () => {
  assert.deepEqual(readExif(jpeg()), { taken: '2026-07-04T18:30:05', make: 'Sample', model: 'Cam 1' });
  assert.deepEqual(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer), { taken: null, make: null, model: null });
});
