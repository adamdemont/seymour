// Music from MusicBrainz (3.4): artists, albums (release groups: every edition of one
// album) and songs (recordings), found by name or from a pasted MusicBrainz address, with
// album covers from the Cover Art Archive; a title's details read again when it opens.
// No account and no key. A title's id says what it is: artist:, album: or song:.

import { serviceUsable } from '../../core/services.js';
import { t } from '../../core/catalog.js';
import { ask, query, creditOf, coverOf, SITE } from './musicbrainz.js';
import { idOf, pastedOf } from './addresses.js';

/** @typedef {import('../../core/modules.js').FoundTitle} FoundTitle */

const year = (/** @type {unknown} */ d) => String(d ?? '').match(/^\d{4}/)?.[0] ?? null;
const genresOf = (/** @type {any} */ x) => [...(Array.isArray(x?.genres) ? x.genres : []), ...(Array.isArray(x?.tags) ? x.tags : [])]
  .sort((a, b) => (Number(b?.count) || 0) - (Number(a?.count) || 0)).map((g) => String(g?.name ?? '')).filter(Boolean).filter((g, i, all) => all.indexOf(g) === i).slice(0, 8);

/** "4:23", or "1:02:10". */
export function lengthOf(/** @type {unknown} */ ms) {
  const s = Math.round((Number(ms) || 0) / 1000);
  if (!s) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** What kind of release a release group is: "Album", "EP", "Single", with "Live" or "Compilation" when it's one. */
export function releaseType(/** @type {any} */ rg) {
  const primary = String(rg?.['primary-type'] ?? '');
  const second = (Array.isArray(rg?.['secondary-types']) ? rg['secondary-types'] : []).map(String);
  const words = [primary ? t(`music.type.${['Album', 'EP', 'Single', 'Broadcast'].includes(primary) ? primary : 'Other'}`) : t('music.type.Other'),
    ...second.filter((s) => ['Live', 'Compilation', 'Soundtrack', 'Remix', 'Demo'].includes(s)).map((s) => t(`music.type.${s}`))];
  return words.join(' · ');
}

/** An artist as a found title. @returns {FoundTitle | null} */
export function fromArtist(/** @type {any} */ a) {
  if (!a?.id || !a.name) return null;
  const life = a['life-span'] ?? {};
  const area = a.area?.name ?? a['begin-area']?.name ?? null;
  const kind = a.type === 'Group' || a.type === 'Orchestra' || a.type === 'Choir' ? 'group' : a.type === 'Person' ? 'person' : 'other';
  return {
    sourceId: `artist:${a.id}`, kind: 'Artist', name: String(a.name), creator: null, releaseDate: null, description: null, imageUrl: null,
    url: `${SITE}/artist/${a.id}`, externalIds: { musicBrainz: String(a.id) },
    details: {
      artistType: kind, ...(area ? { area } : {}), ...(year(life.begin) ? { began: year(life.begin) } : {}), ...(life.ended && year(life.end) ? { ended: year(life.end) } : {}),
      ...(a.disambiguation ? { note: String(a.disambiguation) } : {}), ...(genresOf(a).length ? { genres: genresOf(a) } : {}),
    },
    line: [t(`music.artist.${kind}`), area, year(life.begin), a.disambiguation || null].filter(Boolean).join(' · '),
  };
}

/** An album (a release group) as a found title. @returns {FoundTitle | null} */
export function fromReleaseGroup(/** @type {any} */ rg) {
  if (!rg?.id || !rg.title) return null;
  const type = releaseType(rg);
  return {
    sourceId: `album:${rg.id}`, kind: 'Album', name: String(rg.title), creator: creditOf(rg['artist-credit']), releaseDate: rg['first-release-date'] || null, description: null,
    imageUrl: coverOf('release-group', rg.id), url: `${SITE}/release-group/${rg.id}`, externalIds: { musicBrainz: String(rg.id) },
    details: { releaseType: type, ...(genresOf(rg).length ? { genres: genresOf(rg) } : {}) },
    line: type,
  };
}

/** A song (a recording) as a found title, its cover its first release's. @returns {FoundTitle | null} */
export function fromRecording(/** @type {any} */ r) {
  if (!r?.id || !r.title) return null;
  const releases = Array.isArray(r.releases) ? r.releases : [];
  const on = releases.find((/** @type {any} */ x) => x?.['release-group']?.['primary-type'] === 'Album') ?? releases[0] ?? null;
  const length = lengthOf(r.length);
  return {
    sourceId: `song:${r.id}`, kind: 'Song', name: String(r.title), creator: creditOf(r['artist-credit']), releaseDate: r['first-release-date'] || null, description: null,
    imageUrl: on?.id ? coverOf('release', on.id) : null, url: `${SITE}/recording/${r.id}`, externalIds: { musicBrainz: String(r.id) },
    details: { ...(length ? { length } : {}), ...(on?.title ? { album: String(on.title) } : {}), ...(on?.['release-group']?.id ? { albumId: String(on['release-group'].id) } : {}), ...(genresOf(r).length ? { genres: genresOf(r) } : {}) },
    line: [t('music.kind.song'), length, on?.title ? t('music.onAlbum', { album: on.title }) : null].filter(Boolean).join(' · '),
  };
}

/**
 * Music matching what was typed: artists, then albums, then songs, each asked in turn
 * (a second apart, as MusicBrainz asks); a pasted MusicBrainz address gives that title.
 * @returns {Promise<FoundTitle[]>}
 */
export async function search(/** @type {string} */ words) {
  if (!(await serviceUsable('musicBrainz'))) return [];
  const pasted = pastedOf(words);
  if (pasted) { const one = await refresh(pasted); return one ? [one] : []; }
  const q = encodeURIComponent(query(words));
  if (!q) return [];
  const artists = await ask(`artist?query=${q}&limit=6`);
  const albums = await ask(`release-group?query=${q}&limit=10`);
  const songs = await ask(`recording?query=${q}&limit=8`);
  // Only good matches: MusicBrainz scores each from 0 to 100.
  const good = (/** @type {any[]} */ list) => (Array.isArray(list) ? list : []).filter((x) => x?.score == null || Number(x.score) >= 60);
  return /** @type {FoundTitle[]} */ ([
    ...good(artists?.artists).map(fromArtist), ...good(albums?.['release-groups']).map(fromReleaseGroup), ...good(songs?.recordings).map(fromRecording),
  ].filter(Boolean));
}

/**
 * A title's details again (3.0.2): an artist with its genres and where it's from, an album
 * with its type, date and genres, a song with its length and album. Null when MusicBrainz
 * no longer has it.
 * @returns {Promise<FoundTitle | null>}
 */
export async function refresh(/** @type {string} */ sourceId) {
  const id = idOf(sourceId);
  if (!id || !(await serviceUsable('musicBrainz'))) return null;
  try {
    if (id.kind === 'artist') return fromArtist(await ask(`artist/${id.mbid}?inc=genres`));
    if (id.kind === 'album') return fromReleaseGroup(await ask(`release-group/${id.mbid}?inc=artist-credits+genres`));
    return fromRecording(await ask(`recording/${id.mbid}?inc=artist-credits+releases+release-groups+genres`));
  } catch (e) {
    if (/** @type {any} */ (e)?.status === 404) return null;
    throw e;
  }
}

/**
 * An artist's albums and EPs, newest first, for its page: what it's released, each to put
 * on a list.
 * @returns {Promise<FoundTitle[]>}
 */
export async function releasesOf(/** @type {string} */ sourceId) {
  const id = idOf(sourceId);
  if (id?.kind !== 'artist' || !(await serviceUsable('musicBrainz'))) return [];
  const r = await ask(`release-group?artist=${id.mbid}&type=album|ep&inc=artist-credits&limit=100`);
  const list = (Array.isArray(r?.['release-groups']) ? r['release-groups'] : [])
    .filter((rg) => !(Array.isArray(rg?.['secondary-types']) && rg['secondary-types'].some((/** @type {string} */ s) => ['Compilation', 'Live', 'Remix', 'Demo', 'DJ-mix', 'Mixtape/Street'].includes(s))))
    .sort((a, b) => String(b?.['first-release-date'] ?? '').localeCompare(String(a?.['first-release-date'] ?? '')));
  return /** @type {FoundTitle[]} */ (list.map(fromReleaseGroup).filter(Boolean));
}

export default { search, refresh };
