// Send feedback and usage counts through the relay: passed on, never kept.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { setMessageMaker, feedbackEmail } from '../src/feedback.js';

const O = 'https://seymourfeeds.com';
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const post = (env, path, body, headers = { 'sec-fetch-site': 'same-origin', origin: O }) =>
  worker.fetch(new Request(O + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env, { waitUntil() {} });
const config = async (env) => (await worker.fetch(new Request(`${O}/api/config`), env, { waitUntil() {} })).json();

setMessageMaker(async (from, to, raw) => ({ from, to, raw }));

test('not set up: config says so, and the relay refuses, so the app uses the email app', async () => {
  const c = await config(base);
  assert.deepEqual([c.feedback, c.usage], [{ ready: false }, { ready: false }]);
  assert.equal((await post(base, '/api/feedback', { note: 'hi' })).status, 503);
  assert.equal((await post(base, '/api/usage', { day: '2026-12-01' })).status, 503);
});

test('a note goes on as one email, with the reply address, details and screenshot, and nothing is kept', async () => {
  const sent = [];
  const env = { ...base, FEEDBACK_TO: 'adam@example.com', FEEDBACK_EMAIL: { send: async (m) => { sent.push(m); } } };
  assert.deepEqual((await config(env)).feedback, { ready: true });
  const r = await post(env, '/api/feedback', { note: 'The list jumped — twice', email: 'tester@example.org', details: ['Seymour 1.0.0', 'Screen: /articles'], picture: 'data:image/png;base64,iVBORw0KGgo=' });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].from, 'feedback@seymourfeeds.com');
  assert.equal(sent[0].to, 'adam@example.com');
  const raw = sent[0].raw;
  assert.match(raw, /^From: Seymour feedback <feedback@seymourfeeds\.com>\r\nTo: <adam@example\.com>\r\nReply-To: <tester@example\.org>\r\n/);
  assert.match(raw, /Subject: =\?UTF-8\?B\?/);
  assert.match(raw, /Content-Type: image\/png; name="screenshot\.png"/);
  assert.match(raw, /\r\niVBORw0KGgo=\r\n/);
  const text = raw.match(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/)[1].replace(/\r\n/g, '');
  const words = new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
  assert.equal(words, 'The list jumped — twice\r\n\r\nReply to: tester@example.org\r\n\r\n--\r\nSeymour 1.0.0\r\nScreen: /articles');
});

test('a plain note is a plain email; a bad one, another site, or a GET is refused; a failed send says so', async () => {
  const sent = [];
  const env = { ...base, FEEDBACK_TO: 'adam@example.com', FEEDBACK_EMAIL: { send: async (m) => { sent.push(m); } } };
  assert.equal((await post(env, '/api/feedback', { note: 'Plain' })).status, 200);
  assert.doesNotMatch(sent[0].raw, /multipart|Reply-To/);
  assert.equal((await post(env, '/api/feedback', { note: '' })).status, 400);
  assert.equal((await post(env, '/api/feedback', { note: 'x', email: 'x@y.co\nBcc: z@w.co' })).status, 400);
  assert.equal((await post(env, '/api/feedback', 'not json')).status, 400);
  assert.equal((await post(env, '/api/feedback', { note: 'x' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await worker.fetch(new Request(`${O}/api/feedback`), env, {})).status, 405);
  assert.equal((await post(env, '/api/feedback', { note: 'x', picture: `data:image/jpeg;base64,${'A'.repeat(2_200_000)}` })).status, 413);
  const broken = { ...env, FEEDBACK_EMAIL: { send: async () => { throw new Error('destination not verified'); } } };
  assert.equal((await post(broken, '/api/feedback', { note: 'x' })).status, 502);
  assert.equal(sent.length, 1);
});

test('a few a minute from each address', async () => {
  let n = 0;
  const env = { ...base, FEEDBACK_TO: 'a@b.co', FEEDBACK_EMAIL: { send: async () => {} }, LIMIT_FEEDBACK: { limit: async () => ({ success: ++n <= 2 }) } };
  assert.equal((await post(env, '/api/feedback', { note: 'x' })).status, 200);
  assert.equal((await post(env, '/api/feedback', { note: 'x' })).status, 200);
  assert.equal((await post(env, '/api/feedback', { note: 'x' })).status, 429);
});

test('usage counts: one data point per device-day, with totals only and nothing that tells devices apart', async () => {
  const points = [];
  const env = { ...base, USAGE: { writeDataPoint: (p) => points.push(p) } };
  assert.deepEqual((await config(env)).usage, { ready: true });
  const day = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const r = await post(env, '/api/usage', { day, version: '1.0.0+20261201', form: 'computer', installed: false, browser: 'Edge', places: ['tasks', 'articles'], deviceId: 'nope' });
  assert.equal(r.status, 204);
  assert.deepEqual(points, [{ indexes: [day], blobs: [day, '1.0.0+20261201', 'computer', 'browser', 'Edge', ',articles,tasks,'], doubles: [1, 2] }]);
  assert.doesNotMatch(JSON.stringify(points), /nope|192\.|cf-connecting/);
  assert.equal((await post(env, '/api/usage', { day, version: 'x', form: 'computer', installed: false, browser: 'Edge', places: ['Private Feed Name'] })).status, 400);
  assert.equal(points.length, 1);
});

test('the email\'s subject is the note\'s first line, on one line', () => {
  const raw = feedbackEmail({ note: 'Line one\nLine two', email: '', details: [], picture: '' }, { from: 'f@seymourfeeds.com', to: 't@x.co', now: new Date(Date.UTC(2026, 11, 2)), id: 'abc' });
  assert.match(raw, /\r\nSubject: Seymour feedback: Line one\r\n/);
  assert.match(raw, /Message-ID: <abc@seymourfeeds\.com>/);
});
