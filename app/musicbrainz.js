// MusicBrainz (musicbrainz.org, the open music encyclopedia; no key, open to any site): artists
// found by name while you follow one, and each followed artist's albums and EPs, read from this
// device while Music is open (Music, December 16). Only an artist's name or MusicBrainz id goes
// there, with no cookies and no referrer. Requests go one at a time, more than a second apart
// (MusicBrainz asks for no more than one a second), and an artist's albums are kept on this
// device for a day, so an open screen asks again at most once a day per artist.

const BASE = 'https://musicbrainz.org/ws/2';
/** A MusicBrainz id: only these make keys and links. */
export const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** How long an artist's albums are kept before they're asked for again. */
export const KEEP_MS = 24 * 3600_000;
/** The gap between two requests. */
export const GAP_MS = 1100;
const STORE = 'seymour.music';

/** @param {unknown} x @param {number} n */
const cut = (x, n) => (typeof x === 'string' && x.trim() ? x.trim().replace(/\s+/g, ' ').slice(0, n) : null);
/** A date as MusicBrainz gives it (2026, 2026-05 or 2026-05-01), or null. @param {unknown} x */
const dateOf = (x) => (typeof x === 'string' && /^\d{4}(-\d{2}){0,2}$/.test(x) ? x : null);

/** @param {string} url @param {AbortSignal} [signal] */
async function get(url, signal) {
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`MusicBrainz answered ${r.status}`);
  return r.json();
}

/**
 * Artists by name, best first, for Music's Look up: each with its MusicBrainz id (it makes the
 * artist's key, so the same artist followed on two devices is one) and a line that tells two
 * of the same name apart.
 * @param {string} q @param {AbortSignal} signal
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findArtists(q, signal) {
  return artistsFrom(await get(`${BASE}/artist?query=${encodeURIComponent(q.slice(0, 200))}&fmt=json&limit=8`, signal));
}

/** The artists in MusicBrainz's answer (exported for its tests). @param {any} body */
export function artistsFrom(body) {
  const list = Array.isArray(body?.artists) ? body.artists : [];
  /** @type {import('./RecordsScreen.jsx').LookupHit[]} */ const out = [];
  for (const a of list) {
    const id = typeof a?.id === 'string' && MBID.test(a.id) ? a.id : null;
    const name = cut(a?.name, 200);
    if (!id || !name || out.some((x) => x.id === `mb-${id}`)) continue;
    const began = dateOf(a?.['life-span']?.begin)?.slice(0, 4);
    const detail = [cut(a?.type, 40), cut(a?.country, 4), began, cut(a?.disambiguation, 120)].filter(Boolean).join(' · ');
    out.push({ id: `mb-${id}`, name, detail, values: { Name: name } });
  }
  return out;
}

/**
 * Albums by name (and artist), for Music's Look up: each with its MusicBrainz id, which makes the
 * album's key, its artists as credited, and its first release date.
 * @param {string} q @param {AbortSignal} signal
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findAlbums(q, signal) {
  return albumsFrom(await get(`${BASE}/release-group?query=${encodeURIComponent(q.slice(0, 200))}&fmt=json&limit=8`, signal));
}

/** The albums in MusicBrainz's search answer (exported for its tests). @param {any} body */
export function albumsFrom(body) {
  const list = Array.isArray(body?.['release-groups']) ? body['release-groups'] : [];
  /** @type {import('./RecordsScreen.jsx').LookupHit[]} */ const out = [];
  for (const g of list) {
    const id = typeof g?.id === 'string' && MBID.test(g.id) ? g.id : null;
    const title = cut(g?.title, 300);
    if (!id || !title || out.some((x) => x.id === `mb-${id}`)) continue;
    const credit = (Array.isArray(g?.['artist-credit']) ? g['artist-credit'] : []).map((/** @type {any} */ c) => cut(c?.name ?? c?.artist?.name, 120)).filter(Boolean).slice(0, 4).join(', ') || null;
    const date = dateOf(g?.['first-release-date']);
    const type = cut(g?.['primary-type'], 20);
    out.push({ id: `mb-${id}`, name: title, detail: [credit, type, date?.slice(0, 4)].filter(Boolean).join(' · '),
      values: { Title: title, Artist: credit, Release: date, Link: `https://musicbrainz.org/release-group/${id}` } });
  }
  return out;
}

/** @typedef {{ id: string, title: string, type: string, date: string | null, extra: string[] }} Release */

/** An artist's albums and EPs, as MusicBrainz lists them (up to 300). @param {string} mbid @param {AbortSignal} [signal] @returns {Promise<Release[]>} */
export async function releasesOf(mbid, signal) {
  if (!MBID.test(mbid)) return [];
  /** @type {Release[]} */ const all = [];
  for (let offset = 0; offset < 300; offset += 100) {
    if (offset) await wait(GAP_MS, signal);
    const body = await get(`${BASE}/release-group?artist=${mbid}&type=album|ep&fmt=json&limit=100&offset=${offset}`, signal);
    all.push(...releasesFrom(body));
    const count = Number(body?.['release-group-count'] ?? 0);
    if (offset + 100 >= count) break;
  }
  return all;
}

/** The albums and EPs in MusicBrainz's answer (exported for its tests). @param {any} body @returns {Release[]} */
export function releasesFrom(body) {
  const list = Array.isArray(body?.['release-groups']) ? body['release-groups'] : [];
  /** @type {Release[]} */ const out = [];
  for (const g of list) {
    const id = typeof g?.id === 'string' && MBID.test(g.id) ? g.id : null;
    const title = cut(g?.title, 300);
    const type = g?.['primary-type'] === 'EP' ? 'EP' : g?.['primary-type'] === 'Album' ? 'Album' : null;
    if (!id || !title || !type) continue;
    const extra = (Array.isArray(g?.['secondary-types']) ? g['secondary-types'] : []).map((/** @type {unknown} */ s) => cut(s, 40)).filter(Boolean).slice(0, 3);
    out.push({ id, title, type, date: dateOf(g?.['first-release-date']), extra: /** @type {string[]} */ (extra) });
  }
  return out;
}

/** @param {number} ms @param {AbortSignal} [signal] */
const wait = (ms, signal) => new Promise((ok, no) => {
  const id = setTimeout(ok, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); no(new DOMException('Aborted', 'AbortError')); }, { once: true });
});

/** @typedef {{ at: number, list: Release[] }} Kept */

/** What this device keeps, by artist id. @returns {Record<string, Kept>} */
export function kept() {
  try {
    const x = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    return x && typeof x === 'object' && x.v === 1 && x.artists && typeof x.artists === 'object' ? x.artists : {};
  } catch { return {}; }
}
/** @param {Record<string, Kept>} artists */
function keep(artists) {
  try { localStorage.setItem(STORE, JSON.stringify({ v: 1, artists })); } catch { /* storage full or off: asked again next time */ }
}

/**
 * Brings each followed artist's albums up to date, oldest first, one request at a time, and
 * calls back as each arrives. Artists no longer followed are let go.
 * @param {string[]} ids MusicBrainz ids @param {{ signal: AbortSignal, now?: () => number, onArtist: (id: string) => void, fetchOne?: typeof releasesOf }} o
 */
export async function refresh(ids, { signal, now = Date.now, onArtist, fetchOne = releasesOf }) {
  const want = [...new Set(ids.filter((x) => MBID.test(x)))];
  const have = kept();
  for (const id of Object.keys(have)) if (!want.includes(id)) delete have[id];
  keep(have);
  const due = want.filter((id) => !have[id] || now() - have[id].at > KEEP_MS).sort((a, b) => (have[a]?.at ?? 0) - (have[b]?.at ?? 0));
  for (let i = 0; i < due.length; i++) {
    if (signal.aborted) return;
    if (i) await wait(GAP_MS, signal);
    try {
      const list = await fetchOne(due[i], signal);
      const next = kept();
      next[due[i]] = { at: now(), list };
      keep(next);
      onArtist(due[i]);
    } catch (e) {
      if (/** @type {any} */ (e)?.name === 'AbortError') return;
      // One artist that didn't answer waits for next time; the rest go on.
      console.warn('MusicBrainz', due[i], e);
    }
  }
}

/**
 * New and coming albums: released in the last `days` days, or dated ahead, newest coming first.
 * A year or a month alone counts as new while it isn't over, and as coming once it's still ahead.
 * @param {{ id: string, name: string }[]} artists @param {Record<string, Kept>} store @param {string} today YYYY-MM-DD @param {number} [days]
 * @returns {(Release & { artist: string, artistId: string, coming: boolean })[]}
 */
export function newReleases(artists, store, today, days = 120) {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
  const endOf = (/** @type {string | null} */ d) => (!d ? '' : d.length === 4 ? `${d}-12-31` : d.length === 7 ? `${d}-31` : d);
  const out = [];
  const seen = new Set();
  for (const a of artists) {
    for (const r of store[a.id]?.list ?? []) {
      if (!r.date || seen.has(r.id)) continue;
      if (endOf(r.date) < since) continue;
      seen.add(r.id);
      out.push({ ...r, artist: a.name, artistId: a.id, coming: r.date > today.slice(0, r.date.length) });
    }
  }
  return out.sort((x, y) => Number(y.coming) - Number(x.coming) || (y.coming ? endOf(x.date).localeCompare(endOf(y.date)) : endOf(y.date).localeCompare(endOf(x.date))));
}
