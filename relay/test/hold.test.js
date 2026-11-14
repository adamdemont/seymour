// The holding page on the public addresses while the rebuild is developed (relay/src/hold.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const served = [];
const env = {
  ASSETS: {
    fetch: async (/** @type {Request} */ r) => {
      const path = new URL(r.url).pathname;
      served.push(path);
      if (path === '/soon/') return new Response('<h1>Seymour is being developed and will be released soon.</h1>', { headers: { 'content-type': 'text/html' } });
      if (path === '/privacy' || path === '/') return new Response(`page ${path}`, { headers: { 'content-type': 'text/html' } });
      return new Response('asset 404', { status: 404 });
    },
  },
};
const get = (url) => worker.fetch(new Request(url), env, { waitUntil() {} });

test('seymourfeeds.com shows the holding page at /, and at old screen addresses with a 404', async () => {
  for (const host of ['https://seymourfeeds.com', 'https://www.seymourfeeds.com']) {
    const home = await get(`${host}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /being developed and will be released soon/);
    assert.equal(home.headers.get('cache-control'), 'no-store');
    assert.ok(home.headers.get('content-security-policy'));
    const old = await get(`${host}/items/unread`);
    assert.equal(old.status, 404);
    assert.match(await old.text(), /released soon/);
  }
});

test('the privacy policy, terms and the relay stay reachable on seymourfeeds.com', async () => {
  served.length = 0;
  const privacy = await get('https://seymourfeeds.com/privacy');
  assert.equal(await privacy.text(), 'page /privacy');
  for (const path of ['/terms', '/terms.html', '/legal.css', '/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', '/soon/lockup.svg', '/favicon.svg']) {
    await get(`https://seymourfeeds.com${path}`);
    assert.ok(served.includes(path), path);
  }
  const api = await get('https://seymourfeeds.com/api/nope');
  assert.notEqual(await api.text(), '<h1>Seymour is being developed and will be released soon.</h1>');
});

test('an installed first build is retired: /sw.js removes itself and its caches', async () => {
  const sw = await get('https://seymourfeeds.com/sw.js');
  assert.match(sw.headers.get('content-type'), /javascript/);
  const code = await sw.text();
  assert.match(code, /registration\.unregister\(\)/);
  assert.match(code, /caches\.delete/);
});

test('the workers.dev addresses run the app as usual', async () => {
  const home = await get('https://seymour.adam-demont.workers.dev/');
  assert.equal(await home.text(), 'page /');
  const preview = await get('https://r1-data-seymour.adam-demont.workers.dev/');
  assert.equal(await preview.text(), 'page /');
});
