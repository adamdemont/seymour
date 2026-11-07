// The privacy policy and terms (app/public/privacy.html, terms.html) keep up with the app.
// A new service on the Connections screen fails here until the policy's table of outside
// services names it, and the plan's Privacy and terms tab, which changes first, does too.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../db/node-loader.js';

const { MODULES } = await import('../modules/index.js');
const { CORE_CONNECTIONS } = await import('../core/services.js');

const page = (/** @type {string} */ name) => readFileSync(new URL(`./public/${name}.html`, import.meta.url), 'utf8');
const words = (/** @type {string} */ html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/\s+/g, ' ');

/** The words the privacy policy names each Connections service by. */
const NAMED = /** @type {Record<string, string[]>} */ ({
  imageProxy: ['image proxy'],
  oembed: ['link titles'],
  bluesky: ['Bluesky'],
  mastodon: ['Mastodon'],
  hackerNews: ['Hacker News'],
  lobsters: ['Lobsters'],
  lemmy: ['Lemmy'],
  discourse: ['Discourse'],
  stackExchange: ['Stack Exchange'],
  openLibrary: ['Open Library'],
  librivox: ['LibriVox'],
  musicBrainz: ['MusicBrainz', 'Cover Art Archive'],
  applePodcasts: ['Apple Podcasts'],
  podcastIndex: ['Podcast Index'],
  youtube: ['YouTube'],
  sponsorBlock: ['SponsorBlock'],
  deArrow: ['DeArrow'],
  github: ['GitHub'],
  gitlab: ['GitLab'],
  forgejo: ['Forgejo'],
  pypi: ['PyPI'],
  npm: ['npm'],
  ecosystems: ['ecosyste.ms'],
});

test('the privacy policy names every outside service on the Connections screen', () => {
  const policy = words(page('privacy'));
  // A service still to come (soon) is named when it arrives.
  const services = [...CORE_CONNECTIONS, ...MODULES.flatMap((m) => m.connections ?? [])].filter((c) => !c.soon);
  for (const c of services) {
    const named = NAMED[c.id];
    assert.ok(named, `${c.id} is new: add it to the privacy policy's outside services (and the plan's Privacy and terms tab), then to NAMED here`);
    for (const w of named) assert.ok(policy.includes(w), `the privacy policy doesn't name ${w} (${c.id})`);
  }
  assert.deepEqual(Object.keys(NAMED).filter((id) => !services.some((c) => c.id === id)), [], 'a service in NAMED is no longer on the Connections screen');
});

test('the pages carry a date, link each other and the contact address, and run no script', () => {
  for (const name of ['privacy', 'terms']) {
    const html = page(name);
    assert.match(html, /<p class="updated">Last updated (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d<\/p>/, `${name} has its Last updated date`);
    assert.match(html, /href="\/privacy"/);
    assert.match(html, /href="\/terms"/);
    assert.match(html, /dev@seymourfeeds\.com/);
    assert.doesNotMatch(html, /<script/i, `${name} runs no script`);
  }
});
