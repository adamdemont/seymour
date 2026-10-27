// The folder adapter in Chromium, against the browser's real folder handles. A test can't
// click through the folder picker, so it uses the browser's private folder (the same kind
// of handle, minus the picker); the test page on real computers covers iCloud Drive itself.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, chromiumPath } from '../../../security/browser.js';

const skip = chromiumPath() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';
let server;
let browser;
before(async () => {
  if (skip) return;
  server = await serve();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test('folder adapter on Chromium\'s own folder handles', { skip, timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${server.origin}/`);
    const r = await page.evaluate(async () => {
      const { FolderCloud } = await import('/02-sync/cloud/folder.js');
      const root = await navigator.storage.getDirectory();
      for await (const [name] of root.entries()) await root.removeEntry(name, { recursive: true });
      const chosen = await root.getDirectoryHandle('iCloudDrive', { create: true });
      const provider = new FolderCloud({ handle: chosen, kind: 'icloud' });
      const out = { account: await provider.account(), before: await provider.listLibraries() };
      const lib = provider.library('Personal');
      const enc = new TextEncoder();
      await lib.write('library.json', enc.encode('{"id":"x"}'), { ifAbsent: true });
      try { await lib.write('library.json', enc.encode('{}'), { ifAbsent: true }); out.conflict = 'none'; } catch (e) { out.conflict = e.name; }
      await lib.write('logs/aaaaaaaaaaaa-0000000001-0000000002.seylog', new Uint8Array([1, 2, 3]));
      await lib.write('logs/aaaaaaaaaaaa-0000000001-0000000002.seylog', new Uint8Array([4, 5])); // overwrite: shorter
      await lib.writePieces('snapshots/s.seysnap', [new Uint8Array(70_000).fill(7), new Uint8Array(30_000).fill(8)], 100_000);
      await lib.write('devices/aaaaaaaaaaaa.json', enc.encode('{}'));
      // Left by a sync app still downloading: an empty file.
      const logs = await (await (await chosen.getDirectoryHandle('Seymour')).getDirectoryHandle('Personal')).getDirectoryHandle('logs');
      await logs.getFileHandle('bbbbbbbbbbbb-0000000001-0000000001.seylog', { create: true });
      out.list = (await lib.list()).sort((a, b) => a.path.localeCompare(b.path));
      out.libraries = await provider.listLibraries();
      out.read = [...await lib.read('logs/aaaaaaaaaaaa-0000000001-0000000002.seylog')];
      const snap = await lib.read('snapshots/s.seysnap');
      out.snap = [snap.length, snap[0], snap[69_999], snap[70_000], snap[99_999]];
      out.exists = [await lib.exists('devices/aaaaaaaaaaaa.json'), await lib.exists('devices/nope.json')];
      await lib.remove('devices/aaaaaaaaaaaa.json');
      await lib.remove('devices/aaaaaaaaaaaa.json'); // already gone
      try { await lib.read('devices/aaaaaaaaaaaa.json'); out.missing = 'read'; } catch (e) { out.missing = e.status; }
      try { await lib.read('logs/bbbbbbbbbbbb-0000000001-0000000001.seylog'); out.empty = 'read'; } catch (e) { out.empty = e.status; }
      out.top = [];
      for await (const [name] of chosen.entries()) out.top.push(name);
      return out;
    });
    assert.deepEqual(r.account, { name: 'iCloud Drive', email: '' });
    assert.deepEqual(r.before, []);
    assert.equal(r.conflict, 'Conflict');
    assert.deepEqual(r.list, [
      { path: 'devices/aaaaaaaaaaaa.json', size: 2 },
      { path: 'logs/aaaaaaaaaaaa-0000000001-0000000002.seylog', size: 2 },
      { path: 'snapshots/s.seysnap', size: 100_000 },
    ]);
    assert.deepEqual(r.libraries, [{ name: 'Personal' }]);
    assert.deepEqual(r.read, [4, 5]);
    assert.deepEqual(r.snap, [100_000, 7, 7, 8, 8]);
    assert.deepEqual(r.exists, [true, false]);
    assert.equal(r.missing, 404);
    assert.equal(r.empty, 503);
    assert.deepEqual(r.top, ['Seymour']);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test('the spike 2 page: two devices share an encrypted library through iCloud Drive', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext();
  // The picker hands back a folder in the browser's private storage instead of asking.
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('iCloudDrive', { create: true });
  });
  const errors = [];
  const open = async (device) => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await page.goto(`${server.origin}/02-sync/?device=${device}`); // ?device: its own database, as a second device
    await page.waitForSelector('[data-do="use-icloud"]:not([disabled])');
    return page;
  };
  try {
    const a = await open(1);
    await a.click('[data-do="use-icloud"]');
    await a.waitForSelector('#connected:not([hidden])');
    assert.equal(await a.textContent('#account'), 'Connected to iCloud Drive');
    assert.equal(await a.textContent('#where'), "Seymour's files go in iCloud Drive/Seymour.");
    await a.fill('#lib-pass', 'correct horse battery');
    await a.click('[data-do="create"]');
    await a.waitForSelector('#library-joined:not([hidden])', { timeout: 60_000 });
    await a.click('[data-act="add"]');
    await a.click('[data-do="sync"]');
    await a.waitForFunction(() => /Last synced/.test(document.querySelector('#sync-line').textContent));

    const b = await open(2);
    await b.click('[data-do="use-icloud"]');
    await b.waitForSelector('[data-join="Personal"]', { timeout: 30_000 });
    await b.fill('[data-pass="Personal"]', 'correct horse battery');
    await b.click('[data-join="Personal"]');
    await b.waitForFunction(() => /^5 items, 5 unread/.test(document.querySelector('#v-posts').textContent), null, { timeout: 60_000 });
    await b.click('[data-act="read"]');
    await b.click('[data-do="sync"]');
    await b.waitForFunction(() => /Last synced/.test(document.querySelector('#sync-line').textContent));
    await a.click('[data-do="sync"]');
    await a.waitForFunction(() => /^5 items, 2 unread/.test(document.querySelector('#v-posts').textContent), null, { timeout: 30_000 });

    // A reload keeps the folder: the page finds it again without asking.
    await a.reload();
    await a.waitForSelector('#library-joined:not([hidden])');
    assert.equal(await a.textContent('#account'), 'Connected to iCloud Drive');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
