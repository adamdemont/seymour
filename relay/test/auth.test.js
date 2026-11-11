import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../src/index.js';
test('sign-in helper: origins, secrets, scopes and filtering', async () => {
const env = { GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsecret', MICROSOFT_CLIENT_ID: 'mid', MICROSOFT_CLIENT_SECRET: 'msecret', DROPBOX_APP_KEY: 'dbx', ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const O = 'https://seymourfeeds.com';
let sent = null;
globalThis.fetch = async (url, init) => { sent = { url, body: Object.fromEntries(new URLSearchParams(init.body.toString())) }; return new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3599, id_token: 'drop-me' }), { status: 200 }); };
const req = (path, { method = 'POST', origin = O, body, type = 'application/json' } = {}) => new Request(O + path, { method, headers: { ...(origin ? { origin } : {}), 'content-type': type }, body: body === undefined ? undefined : JSON.stringify(body) });
const call = async (r) => { const res = await worker.fetch(r, env); return { status: res.status, body: await res.json().catch(() => null), cc: res.headers.get('cache-control') }; };

let r = await call(new Request(O + '/api/config'));
assert.equal(r.status, 200); assert.equal(r.body.google.clientId, 'gid'); assert.equal(r.body.google.ready, true); assert.ok(!JSON.stringify(r.body).includes('secret'));
r = await call(req('/api/auth/token', { origin: 'https://evil.example', body: { provider: 'google', grant_type: 'refresh_token', refresh_token: 'x' } }));
assert.equal(r.status, 403);
r = await call(req('/api/auth/token', { origin: null, body: { provider: 'google', grant_type: 'refresh_token', refresh_token: 'x' } }));
assert.equal(r.status, 403);
r = await call(req('/api/auth/token', { body: { provider: 'nope', grant_type: 'refresh_token', refresh_token: 'x' } }));
assert.equal(r.status, 400);
r = await call(req('/api/auth/token', { body: { provider: 'google', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: 'https://evil.example/cb' } }));
assert.equal(r.status, 400);
r = await call(req('/api/auth/token', { body: { provider: 'google', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: O + '/02-sync/callback.html' } }));
assert.equal(r.status, 200); assert.equal(r.cc, 'no-store'); assert.equal(r.body.refresh_token, 'r'); assert.equal(r.body.id_token, undefined);
assert.equal(sent.url, 'https://oauth2.googleapis.com/token'); assert.equal(sent.body.client_secret, 'gsecret'); assert.equal(sent.body.code_verifier, 'v'); assert.equal(sent.body.scope, undefined);
r = await call(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'refresh_token', refresh_token: 'rt' } }));
assert.equal(r.status, 200); assert.ok(sent.url.includes('login.microsoftonline.com')); assert.equal(sent.body.client_secret, 'msecret'); assert.ok(sent.body.scope.includes('Files.ReadWrite.AppFolder'));
r = await call(req('/api/auth/token', { body: 'x'.repeat(9000) }));
assert.equal(r.status, 413);
r = await call(req('/api/auth/token', { method: 'GET', body: undefined }));
assert.equal(r.status, 405);
r = await call(new Request(O + '/api/nothing'));
assert.equal(r.status, 404);
// A path that isn't a file is a screen's address: the app's page, with its headers. The
// assets answer as Cloudflare's do: the page at '/', and '/index.html' a redirect to it.
const assets = { fetch: async (/** @type {Request} */ q) => {
  const path = new URL(q.url).pathname;
  if (path === '/') return new Response('<!doctype html>app', { headers: { 'content-type': 'text/html' } });
  if (path === '/index.html') return new Response(null, { status: 307, headers: { location: '/' } });
  return new Response('asset 404', { status: 404 });
} };
// The app is served on the workers.dev address; seymourfeeds.com shows the holding page until
// device checkpoint 1 (relay/test/hold.test.js).
const APP = 'https://seymour.adam-demont.workers.dev';
r = await worker.fetch(new Request(APP + '/items/unread'), { ...env, ASSETS: assets }); assert.equal(r.status, 200); assert.equal(await r.text(), '<!doctype html>app');
assert.equal(r.headers.get('content-type'), 'text/html'); assert.equal(r.headers.get('location'), null);
assert.match(r.headers.get('content-security-policy') || '', /trusted-types seymour-item/);
assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
// A missing file stays a 404, and a spike's address is served as it is, with no app headers.
r = await worker.fetch(new Request(APP + '/missing.js'), { ...env, ASSETS: assets }); assert.equal(r.status, 404);
r = await worker.fetch(new Request(APP + '/06-tabs/missing'), { ...env, ASSETS: assets }); assert.equal(r.status, 404); assert.equal(r.headers.get('content-security-policy'), null);
const r2 = await worker.fetch(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'refresh_token', refresh_token: 'rt' } }), { ...env, MICROSOFT_CLIENT_SECRET: '' });
assert.equal(r2.status, 503);

// Refresh keeps the scopes the sign-in was given, and refuses others.
let r3 = await call(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'refresh_token', refresh_token: 'rt', scope: 'https://graph.microsoft.com/Files.ReadWrite.AppFolder' } }));
assert.equal(r3.status, 200); assert.equal(sent.body.scope, 'https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access');
r3 = await call(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'refresh_token', refresh_token: 'rt', scope: 'Files.ReadWrite.AppFolder User.Read' } }));
assert.equal(r3.status, 200); assert.ok(sent.body.scope.includes('https://graph.microsoft.com/User.Read'));
r3 = await call(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'refresh_token', refresh_token: 'rt', scope: 'https://graph.microsoft.com/Mail.Read' } }));
assert.equal(r3.status, 400);

r3 = await call(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'refresh_token', refresh_token: 'rt' } }));
assert.equal(r3.status, 200); assert.equal(sent.body.scope, 'https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access');
r3 = await call(req('/api/auth/token', { body: { provider: 'microsoft', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: O + '/02-sync/callback.html' } }));
assert.ok(sent.body.scope.includes('User.Read'));


});

test('Box signs in through the relay like Google and Microsoft; /api/config says ready only with both its id and its secret', async () => {
  const O = 'https://seymourfeeds.com';
  const base = { GOOGLE_CLIENT_ID: 'gid', MICROSOFT_CLIENT_ID: 'mid', DROPBOX_APP_KEY: 'dbx', ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
  const config = async (env) => (await worker.fetch(new Request(`${O}/api/config`), env)).json();

  // Each provider that needs a secret is ready only when the relay holds it.
  let c = await config(base);
  assert.equal(c.google.ready, false);
  assert.equal(c.microsoft.ready, false);
  assert.equal(c.dropbox.ready, true);
  assert.equal(c.box, null);
  c = await config({ ...base, BOX_CLIENT_ID: 'box-id' });
  assert.deepEqual(c.box, { clientId: 'box-id', ready: false });
  c = await config({ ...base, GOOGLE_CLIENT_SECRET: 'g', MICROSOFT_CLIENT_SECRET: 'm', BOX_CLIENT_ID: 'box-id', BOX_CLIENT_SECRET: 'box-secret' });
  assert.equal(c.google.ready, true);
  assert.equal(c.microsoft.ready, true);
  assert.deepEqual(c.box, { clientId: 'box-id', ready: true });
  assert.ok(!JSON.stringify(c).includes('box-secret'));

  const env = { ...base, BOX_CLIENT_ID: 'box-id', BOX_CLIENT_SECRET: 'box-secret' };
  let sent = null;
  globalThis.fetch = async (url, init) => { sent = { url, body: Object.fromEntries(new URLSearchParams(init.body.toString())) }; return new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r2', expires_in: 3600, token_type: 'bearer', restricted_to: [] }), { status: 200 }); };
  const call = async (body, e = env, origin = O) => {
    const res = await worker.fetch(new Request(`${O}/api/auth/token`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), e);
    return { status: res.status, body: await res.json() };
  };

  // A code: Box takes no PKCE verifier and no return address, so neither is sent on.
  let r = await call({ provider: 'box', grant_type: 'authorization_code', code: 'c', redirect_uri: `${O}/connect/done` });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { access_token: 'a', refresh_token: 'r2', expires_in: 3600, token_type: 'bearer' });
  assert.equal(sent.url, 'https://api.box.com/oauth2/token');
  assert.deepEqual(sent.body, { client_id: 'box-id', client_secret: 'box-secret', grant_type: 'authorization_code', code: 'c' });
  // A verifier sent anyway isn't passed on.
  await call({ provider: 'box', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: `${O}/connect/done` });
  assert.equal(sent.body.code_verifier, undefined);
  // A refresh.
  r = await call({ provider: 'box', grant_type: 'refresh_token', refresh_token: 'r1' });
  assert.equal(r.status, 200);
  assert.deepEqual(sent.body, { client_id: 'box-id', client_secret: 'box-secret', grant_type: 'refresh_token', refresh_token: 'r1' });

  // Refused: another site's return address, another site's page, no code, and no secret yet.
  sent = null;
  r = await call({ provider: 'box', grant_type: 'authorization_code', code: 'c', redirect_uri: 'https://evil.example/connect/done' });
  assert.equal(r.status, 400);
  r = await call({ provider: 'box', grant_type: 'authorization_code', code: 'c', redirect_uri: `${O}/connect/done` }, env, 'https://evil.example');
  assert.equal(r.status, 403);
  r = await call({ provider: 'box', grant_type: 'authorization_code', redirect_uri: `${O}/connect/done` });
  assert.equal(r.status, 400);
  r = await call({ provider: 'box', grant_type: 'refresh_token', refresh_token: 'r1' }, { ...env, BOX_CLIENT_SECRET: '' });
  assert.equal(r.status, 503);
  assert.equal(sent, null, 'nothing reached Box');

  // Google and Microsoft still need a verifier with a code, and take the app's own return
  // address as they take the spike's.
  r = await call({ provider: 'google', grant_type: 'authorization_code', code: 'c', redirect_uri: `${O}/connect/done` }, { ...env, GOOGLE_CLIENT_SECRET: 'g' });
  assert.equal(r.status, 400);
  r = await call({ provider: 'google', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: `${O}/connect/done` }, { ...env, GOOGLE_CLIENT_SECRET: 'g' });
  assert.equal(r.status, 200);
  assert.equal(sent.body.redirect_uri, `${O}/connect/done`);
  assert.equal(sent.body.code_verifier, 'v');
});
