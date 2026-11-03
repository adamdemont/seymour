import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, toJson } from './export-view.js';

test('CSV quotes what needs it; JSON keeps only the columns', () => {
  const cols = [{ key: 'name', label: 'Title' }, { key: 'feedName', label: 'Feed' }];
  const rows = [{ name: 'A, "quoted"', feedName: 'F', extra: 1 }, { name: 'B', feedName: null }];
  assert.equal(toCsv(cols, rows), 'Title,Feed\r\n"A, ""quoted""",F\r\nB,\r\n');
  assert.deepEqual(JSON.parse(toJson(cols, rows)), [{ name: 'A, "quoted"', feedName: 'F' }, { name: 'B', feedName: null }]);
});
