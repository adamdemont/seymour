import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onMobileData, syncWaits } from './mobile-data.js';

test('sync waits for Wi-Fi only when asked to and the browser says it is mobile data', () => {
  assert.equal(syncWaits('wifi', { type: 'cellular' }), true);
  assert.equal(syncWaits('wifi', { type: 'wifi', saveData: true }), true, 'Data Saver counts');
  assert.equal(syncWaits('wifi', { type: 'wifi' }), false);
  assert.equal(syncWaits('wifi', undefined), false, 'a browser that can\'t tell: as Wi-Fi');
  assert.equal(syncWaits('always', { type: 'cellular' }), false);
  assert.equal(onMobileData(null), false);
});
