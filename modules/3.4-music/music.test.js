// The Music module with the core (docs/modules/3.4-music.md): titles' ids and addresses,
// MusicBrainz's artists, albums and songs found by name or address (3.4), a title's
// details again, an artist's albums, and an artist's new releases as a fileless feed of
// events (3.0.5), every question a second apart. MusicBrainz is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, moduleWords, titleSections, platformOf, platformNamed } from '../../core/modules.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import calendars from '../4.1-calendars/module.js';
import entertainment from '../3.0-entertainment/module.js';
import music from './module.js';
import { idOf, followOf, artistOf, pastedOf } from './addresses.js';

register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?(worker&url|raw)$/.test(specifier)) {
      const r = await next(specifier.slice(0, q), context);
      return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true };
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    if (url.endsWith('?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url.replace(/\\?raw$/, '')), 'utf8')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { values } = await import('../../core/settings.js');
const { GAP_MS, query, dayMs, creditOf } = await import('./musicbrainz.js');
const { search, refresh, releasesOf, lengthOf } = await import('./search.js');
const platform = (await import('./platform.js')).default;
const { followAddress, canFollow, dayOf, startOfToday } = await import('../3.0-entertainment/titles.js');

resetModules();
registerModule(blogs);
registerModule(calendars);
registerModule(entertainment);
registerModule(music);
setCatalog('en-US', { ...en, ...moduleWords() });

const RADIOHEAD = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';
const OKC = 'b1392450-e666-3926-a536-22c65f834433';
const PARANOID = 'f7e6e4d5-63c4-4b9a-9b4c-4c3f4f8d8a11';
const RELEASE = 'c1e7e4b2-0a6f-4f5e-9a3c-1b2d3e4f5a6b';

let asked = /** @type {{ url: string, at: number }[]} */ ([]);
let answers = /** @type {Record<string, (u: URL) => Response>} */ ({});
const json = (/** @type {any} */ body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  asked = [];
  answers = {};
  values.value = {};
  GAP_MS.value = 0;
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ raw) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    if (u.pathname === '/api/config') return json({});
    asked.push({ url: decodeURIComponent(u.href), at: Date.now() });
    const fn = answers[`${u.host}${u.pathname}`];
    return fn ? fn(u) : json({ error: 'Not Found' }, 404);
  });
});

const radiohead = { id: RADIOHEAD, name: 'Radiohead', type: 'Group', country: 'GB', area: { name: 'United Kingdom' }, 'life-span': { begin: '1985', ended: false }, score: 100, tags: [{ name: 'rock', count: 9 }, { name: 'alternative rock', count: 20 }] };
const credit = [{ name: 'Radiohead', artist: { id: RADIOHEAD, name: 'Radiohead' }, joinphrase: '' }];
const okc = { id: OKC, title: 'OK Computer', 'primary-type': 'Album', 'secondary-types': [], 'first-release-date': '1997-05-21', 'artist-credit': credit, score: 100 };

test('a title’s id says what it is; an artist is followed by its MusicBrainz page', () => {
  assert.deepEqual(idOf(`artist:${RADIOHEAD}`), { kind: 'artist', mbid: RADIOHEAD });
  assert.deepEqual(idOf(`album:${OKC}`), { kind: 'album', mbid: OKC });
  assert.equal(idOf('artist:not-an-id'), null);
  assert.equal(followOf(`artist:${RADIOHEAD}`), `https://musicbrainz.org/artist/${RADIOHEAD}`);
  assert.equal(followOf(`album:${OKC}`), null);
  assert.equal(artistOf(`https://musicbrainz.org/artist/${RADIOHEAD}`), RADIOHEAD);
  assert.equal(artistOf(`https://musicbrainz.org/release-group/${OKC}`), null);
  assert.equal(pastedOf(`https://musicbrainz.org/release-group/${OKC}`), `album:${OKC}`);
  assert.equal(pastedOf(`https://musicbrainz.org/recording/${PARANOID}/`), `song:${PARANOID}`);
  assert.equal(pastedOf('radiohead'), null);
  // The platform knows the address and reads it without a file; Entertainment follows through it.
  assert.deepEqual(platformOf(`https://musicbrainz.org/artist/${RADIOHEAD}`), { platform: 'MusicBrainz', platformId: RADIOHEAD });
  assert.equal(platformNamed('MusicBrainz')?.fileless, true);
  assert.equal(titleSections().find((s) => s.slug === 'music')?.lists.done(), 'Listened');
  assert.ok(canFollow(), 'Calendars is on');
  assert.equal(followAddress({ section: 'Music', source: 'MusicBrainz', sourceId: `artist:${RADIOHEAD}` }), `https://musicbrainz.org/artist/${RADIOHEAD}`);
  assert.equal(followAddress({ section: 'Music', source: 'MusicBrainz', sourceId: `album:${OKC}` }), null);
  assert.equal(query('AC/DC: back (in) black!'), 'AC\\/DC\\: back \\(in\\) black\\!');
  assert.equal(creditOf([{ name: 'Jay-Z', joinphrase: ' feat. ' }, { name: 'Alicia Keys' }]), 'Jay-Z feat. Alicia Keys');
  assert.equal(dayMs('2026-11-20'), Date.UTC(2026, 10, 20));
  assert.equal(dayMs('2026-11'), null);
  assert.equal(lengthOf(263_000), '4:23');
  assert.equal(dayOf(Date.UTC(2026, 10, 20), true, Date.UTC(2026, 5, 1)), 'Nov 20');
  assert.equal(startOfToday(new Date(2026, 10, 7, 23, 30)), Date.UTC(2026, 10, 7));
});

test('found by name: artists, then albums, then songs, a question at a time; weak matches left out', async () => {
  answers['musicbrainz.org/ws/2/artist'] = () => json({ artists: [radiohead, { id: '00000000-0000-0000-0000-000000000001', name: 'Radiohead tribute', score: 40 }] });
  answers['musicbrainz.org/ws/2/release-group'] = () => json({ 'release-groups': [okc, { ...okc, id: '00000000-0000-0000-0000-000000000002', title: 'OK Computer OKNOTOK', 'secondary-types': ['Compilation'], 'first-release-date': '2017' }] });
  answers['musicbrainz.org/ws/2/recording'] = () => json({ recordings: [{ id: PARANOID, title: 'Paranoid Android', length: 387_000, 'first-release-date': '1997-05-26', 'artist-credit': credit, score: 95, releases: [{ id: RELEASE, title: 'OK Computer', 'release-group': { id: OKC, 'primary-type': 'Album' } }] }] });
  GAP_MS.value = 40;
  const found = await search('radiohead');
  assert.deepEqual(asked.map((a) => a.url.replace(/\?.*/, '')), ['https://musicbrainz.org/ws/2/artist', 'https://musicbrainz.org/ws/2/release-group', 'https://musicbrainz.org/ws/2/recording']);
  assert.ok(asked[1].at - asked[0].at >= 35 && asked[2].at - asked[1].at >= 35, 'a gap between questions');
  assert.match(asked[0].url, /query=radiohead&limit=6&fmt=json$/);
  assert.deepEqual(found.map((f) => [f.kind, f.name]), [['Artist', 'Radiohead'], ['Album', 'OK Computer'], ['Album', 'OK Computer OKNOTOK'], ['Song', 'Paranoid Android']]);
  assert.deepEqual(found[0], {
    sourceId: `artist:${RADIOHEAD}`, kind: 'Artist', name: 'Radiohead', creator: null, releaseDate: null, description: null, imageUrl: null,
    url: `https://musicbrainz.org/artist/${RADIOHEAD}`, externalIds: { musicBrainz: RADIOHEAD },
    details: { artistType: 'group', area: 'United Kingdom', began: '1985', genres: ['alternative rock', 'rock'] }, line: 'Group · United Kingdom · 1985',
  });
  assert.equal(found[1].imageUrl, `https://coverartarchive.org/release-group/${OKC}/front-250`);
  assert.equal(found[1].creator, 'Radiohead');
  assert.equal(found[2].line, 'Album · Compilation');
  assert.equal(found[3].line, 'Song · 6:27 · on OK Computer');
  assert.equal(found[3].imageUrl, `https://coverartarchive.org/release/${RELEASE}/front-250`);
});

test('a pasted address gives that title; details read again; one MusicBrainz no longer has gives nothing; a refused question is asked once more', async () => {
  let refused = 1;
  answers[`musicbrainz.org/ws/2/release-group/${OKC}`] = () => (refused-- > 0 ? json({ error: 'slow down' }, 503) : json({ ...okc, genres: [{ name: 'art rock', count: 3 }] }));
  const [album] = await search(`https://musicbrainz.org/release-group/${OKC}`);
  assert.equal(album.name, 'OK Computer');
  assert.deepEqual(album.details, { releaseType: 'Album', genres: ['art rock'] });
  assert.equal(asked.length, 2, 'asked again after a 503');
  assert.equal(await refresh(`song:${PARANOID}`), null);
  assert.equal(await refresh('nonsense'), null);
});

test('an artist’s albums and EPs, newest first, without compilations or live albums', async () => {
  answers['musicbrainz.org/ws/2/release-group'] = (u) => {
    assert.equal(u.searchParams.get('artist'), RADIOHEAD);
    return json({ 'release-groups': [okc, { ...okc, id: '00000000-0000-0000-0000-000000000003', title: 'A Moon Shaped Pool', 'first-release-date': '2016-05-08' }, { ...okc, id: '00000000-0000-0000-0000-000000000004', title: 'I Might Be Wrong', 'secondary-types': ['Live'], 'first-release-date': '2001-11-12' }] });
  };
  const rows = await releasesOf(`artist:${RADIOHEAD}`);
  assert.deepEqual(rows.map((r) => r.name), ['A Moon Shaped Pool', 'OK Computer']);
  assert.deepEqual(await releasesOf(`album:${OKC}`), []);
});

test('an artist followed: the last year’s and announced releases as all-day events, from MusicBrainz alone', async () => {
  const soon = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  answers['musicbrainz.org/ws/2/release-group'] = (u) => {
    assert.match(u.searchParams.get('query') ?? '', new RegExp(`^arid:${RADIOHEAD} AND firstreleasedate:\\[\\d{4}-\\d{2}-\\d{2} TO 9999-12-31\\]$`));
    return json({ 'release-groups': [
      { ...okc, id: '00000000-0000-0000-0000-000000000005', title: 'A New Album', 'first-release-date': soon },
      { ...okc, id: '00000000-0000-0000-0000-000000000006', title: 'A Single', 'primary-type': 'Single', 'first-release-date': '2026-03-02' },
      { ...okc, id: '00000000-0000-0000-0000-000000000007', title: 'Some Day', 'first-release-date': '2027' },
    ] });
  };
  const got = /** @type {any} */ (await platform.latest?.(RADIOHEAD));
  assert.equal(got.only, true);
  assert.deepEqual(got.feed, { title: 'Radiohead: new releases', link: `https://musicbrainz.org/artist/${RADIOHEAD}` });
  assert.deepEqual(got.items.map((/** @type {any} */ i) => [i.name, i.allDay, i.publishedAt === 0]), [['A New Album', true, true], ['A Single', true, false]]);
  const [album] = got.items;
  assert.equal(album.startTime, dayMs(soon));
  assert.equal(album.externalId, 'https://musicbrainz.org/release-group/00000000-0000-0000-0000-000000000005');
  assert.equal(album.summary, 'Album by Radiohead');
  assert.equal(album.image, 'https://coverartarchive.org/release-group/00000000-0000-0000-0000-000000000005/front-250');
});

test('switched off in Connections, MusicBrainz isn’t asked', async () => {
  values.value = { music_musicbrainz: false };
  assert.deepEqual(await search('radiohead'), []);
  assert.equal(await refresh(`artist:${RADIOHEAD}`), null);
  assert.deepEqual(await releasesOf(`artist:${RADIOHEAD}`), []);
  await assert.rejects(() => /** @type {any} */ (platform.latest)(RADIOHEAD), /switched off in Connections/);
  assert.deepEqual(asked, []);
});
