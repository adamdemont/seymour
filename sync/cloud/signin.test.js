// Signing in to cloud storage (sync/cloud/signin.js): the address each provider is sent
// to, the return checked against what this tab started, the code swapped (through the
// relay, or directly for Dropbox) and taken out of the address bar, tokens kept and
// refreshed under a lock, and a refused refresh ending the sign-in. The tokens' encryption
// is security/secrets.js's, checked in Chromium (app/app.test.js), where the whole flow
// also runs through the app's own screens.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeClouds, memoryStore, memorySession } from './fakes.js';
import { startSignIn, finishSignIn, takeReturn, saveSignIn, signInFor, forgetSignIn, tokensFor, challengeFor, SignInRefused, KINDS, RETURN_PATH } from './signin.js';
import { SignedOut } from './http.js';
import { FolderError } from '../folder.js';

const ORIGIN = 'https://seymourfeeds.com';
const CONFIG = {
  google: { clientId: 'google-id', ready: true },
  microsoft: { clientId: 'microsoft-id', ready: true },
  dropbox: { appKey: 'dropbox-key', ready: true },
  box: { clientId: 'box-id', ready: true },
};

function setup() {
  const f = fakeClouds(ORIGIN);
  const store = memoryStore();
  const session = memorySession();
  const clock = { now: 1_800_000_000_000 };
  const env = { origin: ORIGIN, fetch: f.fetch, store: async () => store, session, now: () => clock.now, locks: null };
  return { f, store, session, clock, env };
}

/** Goes through the provider's page the way a person would: it hands back a code bound to the challenge. */
function signInPage(f, href) {
  const u = new URL(href);
  const code = f.server.issue(u.searchParams.get('client_id').split('-')[0].replace('key', 'dropbox'), u.searchParams.get('code_challenge'));
  return `?code=${encodeURIComponent(code)}&state=${encodeURIComponent(u.searchParams.get('state'))}`;
}

test('each provider is sent the right sign-in address: its own page, Seymour\'s return address, a state, and PKCE where it takes it', async () => {
  const { session, env } = setup();
  const pages = {
    google: 'https://accounts.google.com/o/oauth2/v2/auth',
    dropbox: 'https://www.dropbox.com/oauth2/authorize',
    microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    box: 'https://account.box.com/api/oauth2/authorize',
  };
  for (const kind of KINDS) {
    const u = new URL(await startSignIn(kind, { library: 'default', config: CONFIG }, env));
    assert.equal(`${u.origin}${u.pathname}`, pages[kind]);
    const q = Object.fromEntries(u.searchParams);
    assert.equal(q.response_type, 'code');
    assert.equal(q.redirect_uri, `${ORIGIN}${RETURN_PATH}`);
    assert.equal(q.client_id, kind === 'dropbox' ? 'dropbox-key' : `${kind}-id`);
    assert.match(q.state, /^[\w-]{20,}$/);
    const started = JSON.parse(session.getItem(`seymour-signin:${q.state}`));
    assert.equal(started.kind, kind);
    assert.equal(started.library, 'default');
    if (kind === 'box') {
      // Box's reference names no code_challenge, so none is sent.
      assert.equal(q.code_challenge, undefined);
      assert.equal(started.verifier, null);
    } else {
      assert.equal(q.code_challenge_method, 'S256');
      assert.equal(q.code_challenge, await challengeFor(started.verifier));
    }
  }
  const google = Object.fromEntries(new URL(await startSignIn('google', { library: 'default', config: CONFIG }, env)).searchParams);
  assert.equal(google.scope, 'https://www.googleapis.com/auth/drive.file');
  assert.equal(google.access_type, 'offline');
  const dropbox = Object.fromEntries(new URL(await startSignIn('dropbox', { library: 'default', config: CONFIG }, env)).searchParams);
  assert.equal(dropbox.token_access_type, 'offline');
  const microsoft = Object.fromEntries(new URL(await startSignIn('microsoft', { library: 'default', config: CONFIG }, env)).searchParams);
  assert.equal(microsoft.scope, 'https://graph.microsoft.com/Files.ReadWrite.AppFolder https://graph.microsoft.com/User.Read offline_access');
  assert.equal(microsoft.response_mode, 'query');
  // Only providers the relay says are ready.
  await assert.rejects(startSignIn('box', { library: 'default', config: { ...CONFIG, box: { clientId: 'box-id', ready: false } } }, env), (e) => e instanceof SignInRefused && e.code === 'not-ready');
  await assert.rejects(startSignIn('icloud', { library: 'default', config: CONFIG }, env), { code: 'not-ready' });
});

test('a return is accepted once, only in the tab that started it and only soon after; the code is swapped and the tokens kept', async () => {
  for (const kind of KINDS) {
    const { f, store, session, clock, env } = setup();
    const back = signInPage(f, await startSignIn(kind, { library: 'default', config: CONFIG }, env));
    clock.now += 60_000;
    const { kind: k, library, signIn } = await finishSignIn(back, env);
    assert.equal(k, kind);
    assert.equal(library, 'default');
    assert.match(signIn.access_token, new RegExp(`^access-${kind}-`));
    assert.match(signIn.refresh_token, new RegExp(`^refresh-${kind}-`));
    assert.equal(signIn.expires_at, clock.now + 3600_000);
    assert.equal(session.length, 0, 'the start is used up');
    // Dropbox swaps the code with the page directly; the others through the relay.
    if (kind === 'dropbox') assert.ok(f.dropbox.log.includes('POST api.dropboxapi.com/oauth2/token'));
    await saveSignIn(library, { ...signIn, account: { name: 'Test Person', email: 'test@example.com' } }, env);
    assert.deepEqual(await signInFor('default', env), { kind, account: { name: 'Test Person', email: 'test@example.com' }, connectedAt: clock.now, signedOut: false });
    assert.equal((await store.get('sync:default')).access_token, signIn.access_token);

    // The same return again: refused, since the start is used up.
    await assert.rejects(finishSignIn(back, env), (e) => e instanceof SignInRefused && e.code === 'other-tab');
  }

  const { f, session, clock, env } = setup();
  // A return this tab didn't start (another tab, or another site's link).
  await assert.rejects(finishSignIn('?code=c&state=unknown', env), { code: 'other-tab' });
  await assert.rejects(finishSignIn('?code=c', env), { code: 'other-tab' });
  // Too late: a start 16 minutes ago.
  let back = signInPage(f, await startSignIn('google', { library: 'default', config: CONFIG }, env));
  clock.now += 16 * 60_000;
  await assert.rejects(finishSignIn(back, env), { code: 'stale' });
  // The person said no at the provider.
  const href = new URL(await startSignIn('dropbox', { library: 'default', config: CONFIG }, env));
  await assert.rejects(finishSignIn(`?error=access_denied&state=${href.searchParams.get('state')}`, env), (e) => e.code === 'declined' && e.kind === 'dropbox');
  // A code that doesn't match the verifier this tab kept (PKCE) is refused by the provider.
  back = signInPage(f, await startSignIn('microsoft', { library: 'default', config: CONFIG }, env));
  const key = `seymour-signin:${new URLSearchParams(back).get('state')}`;
  session.setItem(key, JSON.stringify({ ...JSON.parse(session.getItem(key)), verifier: 'a-different-verifier-entirely' }));
  await assert.rejects(finishSignIn(back, env), (e) => e.code === 'failed' && /PKCE/.test(e.detail));
  // Starts this tab never finished go once they're too old to be accepted.
  await startSignIn('google', { library: 'default', config: CONFIG }, env);
  clock.now += 16 * 60_000;
  await startSignIn('google', { library: 'default', config: CONFIG }, env);
  assert.equal(session.length, 1);
});

test('the code is taken out of the address bar before anything else happens', async () => {
  const events = [];
  const where = { search: '?code=secret-code&state=s', pathname: '/connect/done' };
  const history = { replaceState: (_d, _u, url) => { events.push(`replace ${url}`); where.search = ''; } };
  assert.equal(takeReturn(where, history), '?code=secret-code&state=s');
  assert.deepEqual(events, ['replace /connect/done']);
  assert.equal(takeReturn(where, history), '');
  assert.equal(events.length, 1, 'nothing to take the second time');
});

test('tokens: kept while they last, refreshed near the end under one lock, a refused one refreshed unless another tab already did, a refused refresh ends the sign-in', async () => {
  for (const kind of KINDS) {
    const { f, store, clock, env } = setup();
    const t = f.server.tokens(kind);
    await saveSignIn('default', { kind, clientId: 'dropbox-key', account: null, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: clock.now + 3600_000, scope: t.scope ?? '', connected_at: clock.now }, env);
    const tokens = tokensFor('default', env);
    assert.equal(await tokens.get(), t.access_token);
    assert.equal(f.server.refreshes, 0);
    // Less than two minutes left: four askers at once, one refresh.
    clock.now += 3600_000 - 60_000;
    const got = await Promise.all([tokens.get(), tokens.get(), tokensFor('default', env).get(), tokensFor('default', env).get()]);
    assert.equal(new Set(got).size, 1);
    assert.notEqual(got[0], t.access_token);
    assert.equal(f.server.refreshes, 1);
    const kept = await store.get('sync:default');
    // Microsoft and Box send a new refresh token each time, and the old one stops working.
    if (kind === 'microsoft' || kind === 'box') assert.notEqual(kept.refresh_token, t.refresh_token);
    else assert.equal(kept.refresh_token, t.refresh_token);
    if (kind === 'microsoft') assert.match(kept.scope, /Files\.ReadWrite\.AppFolder/);
    // The provider refused the token just given: refreshed, even with time left.
    assert.equal(await tokens.get(), got[0]);
    const again = await tokens.get({ force: true });
    assert.notEqual(again, got[0]);
    assert.equal(f.server.refreshes, 2);
    // Refused, but another context refreshed it meanwhile: that one is used, not refreshed again.
    const other = tokensFor('default', env);
    assert.equal(await other.get(), again);
    const newer = await tokens.get({ force: true });
    assert.equal(f.server.refreshes, 3);
    assert.equal(await other.get({ force: true }), newer, 'the other one sees the newer token');
    assert.equal(f.server.refreshes, 3);

    // The relay can't be reached: try again later, still signed in.
    clock.now += 3600_000;
    const realFetch = env.fetch;
    env.fetch = async () => { throw new TypeError('fetch failed'); };
    await assert.rejects(tokensFor('default', env).get(), (e) => e instanceof FolderError && e.status === 503);
    env.fetch = realFetch;
    assert.equal((await signInFor('default', env)).signedOut, false);
    // The sign-in has ended at the provider: SignedOut, and the tokens go (which provider stays).
    f.server.revokeAll(kind);
    await assert.rejects(tokensFor('default', env).get(), SignedOut);
    assert.equal((await signInFor('default', env)).signedOut, true);
    assert.equal((await store.get('sync:default')).access_token, null);
    await assert.rejects(tokensFor('default', env).get(), SignedOut);
  }
});

test('signing out ends the sign-in at Google and Dropbox, then deletes it here', async () => {
  for (const kind of KINDS) {
    const { f, store, clock, env } = setup();
    const t = f.server.tokens(kind);
    await saveSignIn('default', { kind, clientId: 'dropbox-key', account: null, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: clock.now + 3600_000, scope: '', connected_at: clock.now }, env);
    await forgetSignIn('default', env);
    assert.equal(await store.get('sync:default'), null);
    assert.equal(await signInFor('default', env), null);
    if (kind === 'google') assert.equal(f.server.googleRevoked, true);
    if (kind === 'dropbox') assert.equal(f.dropbox.revoked, true);
    if (kind === 'google' || kind === 'dropbox') assert.equal(f[kind].tokens.has(t.access_token), false);
  }
  // Nothing to sign out of: fine.
  const { env } = setup();
  await forgetSignIn('default', env);
});
