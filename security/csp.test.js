// The app's Content Security Policy (security/csp.js), directive by directive, so nothing
// widens it by accident; and the cloud connectors (sync/cloud/) need nothing beyond it:
// their APIs are requests connect-src already allows, and their sign-in pages are
// top-level navigations, which the policy doesn't govern. No provider's script, style or
// frame runs in Seymour, and no other site can be put in a frame. The shared player needs
// media-src alone: audio from any https host, from Seymour (the relay, for plain-http
// episodes) and from saved files; the app's Chromium test plays one under the real
// headers (app/app.test.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP, SPIKE, NEXT, headers, headersFor, HTTPS_ONLY } from './csp.js';
import { CLOUDS } from '../sync/cloud/signin.js';

test('the app\'s policy is exactly this', () => {
  assert.deepEqual(APP, {
    'default-src': ["'none'"],
    'script-src': ["'self'", "'wasm-unsafe-eval'"],
    'style-src': ["'self'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'blob:', 'https:'],
    'font-src': ["'self'"],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'frame-src': ['https://www.youtube-nocookie.com', 'https://www.youtube.com'],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'none'"],
    'frame-ancestors': ["'none'"],
    'require-trusted-types-for': ["'script'"],
    'trusted-types': ['seymour-item', 'seymour-url', 'seymour-inert'],
    'upgrade-insecure-requests': [],
    'connect-src': ["'self'", 'https:', 'wss:'],
  });
  assert.deepEqual(SPIKE['connect-src'], ["'self'"]);
  assert.deepEqual(SPIKE['frame-src'], ['https://www.youtube-nocookie.com'], 'spike 5 frames the privacy-enhanced player alone');
  const h = headers();
  assert.equal(h['Cross-Origin-Opener-Policy'], 'same-origin');
  assert.equal(h['Referrer-Policy'], 'no-referrer');
  assert.equal(h['Strict-Transport-Security'], undefined, 'added by the relay, over https alone');
  assert.deepEqual(HTTPS_ONLY, { 'Strict-Transport-Security': 'max-age=63072000' }, 'HTTPS only, without subdomains or preloading');
});

/** Whether a source list allows a URL (the parts of CSP's matching the policy uses). @param {string[]} sources @param {string} url */
function allows(sources, url) {
  const u = new URL(url);
  return sources.some((s) => (s === 'https:' ? u.protocol === 'https:' : s.startsWith('https://') ? u.origin === s : false));
}

test('cloud storage needs nothing more: its APIs are allowed requests, and no provider can run code or appear in a frame', () => {
  const apis = [
    'https://www.googleapis.com/drive/v3/files', 'https://www.googleapis.com/upload/drive/v3/files', 'https://oauth2.googleapis.com/revoke',
    'https://api.dropboxapi.com/2/files/list_folder', 'https://content.dropboxapi.com/2/files/upload', 'https://api.dropboxapi.com/oauth2/token',
    'https://graph.microsoft.com/v1.0/me/drive/special/approot', 'https://my.microsoftpersonalcontent.com/upload',
  ];
  for (const url of apis) assert.ok(allows(APP['connect-src'], url), url);
  // The sign-in pages are where the page goes, not something it loads.
  for (const cloud of Object.values(CLOUDS)) {
    for (const directive of ['script-src', 'style-src', 'frame-src', 'worker-src', 'form-action']) {
      assert.ok(!allows(APP[directive], cloud.authorize), `${directive} must not allow ${cloud.authorize}`);
    }
  }
  // Every frame Seymour may show is YouTube's player; no provider's picker or sign-in window.
  for (const host of ['https://apis.google.com', 'https://docs.google.com', 'https://www.dropbox.com', 'https://login.microsoftonline.com']) {
    assert.ok(!allows(APP['frame-src'], host) && !allows(APP['script-src'], host), host);
  }
});

test('media plays from https hosts, Seymour and saved files only', () => {
  assert.deepEqual(APP['media-src'], ["'self'", 'blob:', 'https:']);
  for (const loose of ['http:', 'data:', '*', "'unsafe-inline'", "'unsafe-eval'"]) assert.ok(!APP['media-src'].includes(loose), `media-src has no ${loose}`);
  assert.match(headers(APP)['Content-Security-Policy'], /(^|; )media-src 'self' blob: https:(;|$)/);
  assert.deepEqual(SPIKE['media-src'], APP['media-src']);
});

test('playing opens nothing else: plain-http addresses are upgraded, autoplay is Seymour\'s and YouTube\'s alone', () => {
  assert.deepEqual(APP['upgrade-insecure-requests'], []);
  const h = headers(APP);
  assert.match(h['Permissions-Policy'], /autoplay=\(self "https:\/\/www\.youtube-nocookie\.com" "https:\/\/www\.youtube\.com"\)/);
  assert.match(h['Permissions-Policy'], /fullscreen=\(self "https:\/\/www\.youtube-nocookie\.com" "https:\/\/www\.youtube\.com"\)/);
  assert.match(h['Permissions-Policy'], /microphone=\(\)/);
  // Use my location (My places) asks this page only, never a frame inside it.
  assert.match(h['Permissions-Policy'], /geolocation=\(self\)/);
  assert.match(headers(SPIKE)['Permissions-Policy'], /autoplay=\(self "https:\/\/www\.youtube-nocookie\.com"\),/);
});

test('the only frames are YouTube\'s two players (3.10.5): no other YouTube or Google host, no wildcard', () => {
  assert.deepEqual(APP['frame-src'], ['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
  for (const url of ['https://www.youtube-nocookie.com/embed/M7lc1UVf-VE', 'https://www.youtube.com/embed/M7lc1UVf-VE']) assert.ok(allows(APP['frame-src'], url), url);
  for (const url of ['https://youtube.com/embed/x', 'https://m.youtube.com/watch?v=x', 'https://accounts.google.com/', 'https://sponsor.ajay.app/', 'https://example.com/']) {
    assert.ok(!allows(APP['frame-src'], url), `no frame from ${url}`);
  }
  for (const loose of ['https:', '*', "'self'"]) assert.ok(!APP['frame-src'].includes(loose));
  // YouTube's script never runs in the page; its player is controlled by messages.
  assert.ok(!allows(APP['script-src'], 'https://www.youtube.com/iframe_api'));
});

test('the new app: one worker may reach the three clouds and nobody else, and the page may not', () => {
  const h = headersFor('/next/assets/cloud.worker-Ab_c-123.js');
  const rule = String(h['Content-Security-Policy'].split('; ').find((x) => x.startsWith('connect-src')));
  assert.deepEqual(rule.split(' ').slice(1), ["'self'", 'https://api.dropboxapi.com', 'https://content.dropboxapi.com', 'https://www.googleapis.com', 'https://oauth2.googleapis.com', 'https://graph.microsoft.com', 'https://*.microsoftpersonalcontent.com', 'https://*.1drv.com', 'https://*.sharepoint.com']);
  for (const p of ['/next/', '/next/cloud.worker.js', '/next/assets/x/cloud.worker-a.js', '/next/assets/main-a.js']) assert.ok(!headersFor(p)['Content-Security-Policy'].includes('dropbox'), p);
});

test('the new app (/next/): it can reach nobody but Seymour, and only this site itself may ask for the camera or microphone', () => {
  assert.deepEqual(NEXT, { ...APP, 'connect-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'], 'frame-src': ["'none'"], 'trusted-types': ['seymour-url'] });
  const h = headersFor('/next/');
  assert.deepEqual(h['Permissions-Policy'].split(', '), ['camera=(self)', 'microphone=(self)', 'geolocation=(self)', 'payment=()', 'usb=()', 'browsing-topics=()', 'autoplay=(self)', 'fullscreen=(self)', 'picture-in-picture=(self)', 'encrypted-media=(self)']);
  for (const p of ['/next', '/next/', '/next/sw.js', '/next/assets/main-abcdefgh.js']) assert.deepEqual(headersFor(p), h, p);
  for (const p of ['/', '/nextdoor', '/items/next/', '/settings']) assert.deepEqual(headersFor(p), headers(), p);
  assert.match(headers()['Permissions-Policy'], /^camera=\(\), microphone=\(\)/);
});
