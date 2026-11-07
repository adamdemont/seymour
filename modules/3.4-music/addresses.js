// What Music reads from ids and addresses: a title's id says what it is (artist:,
// album:, song:), and an artist followed for new releases is its MusicBrainz page.

// Loads with the app (the manifest uses it), so it asks nothing of the network itself.
export const SITE = 'https://musicbrainz.org';

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A title's id (Titles.SourceID) as what it is and its MusicBrainz id; null when it isn't one. */
export function idOf(/** @type {string} */ sourceId) {
  const m = String(sourceId ?? '').match(/^(artist|album|song):(.+)$/);
  return m && MBID.test(m[2]) ? { kind: /** @type {'artist' | 'album' | 'song'} */ (m[1]), mbid: m[2] } : null;
}

/** The feed an artist's new releases arrive in (3.0.5): its page; null for an album or a song. */
export const followOf = (/** @type {string} */ sourceId) => { const id = idOf(sourceId); return id?.kind === 'artist' ? `${SITE}/artist/${id.mbid}` : null; };

/** The artist an address names (musicbrainz.org/artist/<id>), for the platform; else null. */
export function artistOf(/** @type {string} */ url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^(www\.)?musicbrainz\.org$/i.test(u.hostname)) return null;
  const id = u.pathname.match(/^\/artist\/([0-9a-f-]{36})\/?$/)?.[1];
  return id && MBID.test(id) ? id : null;
}

/** A pasted MusicBrainz address as a title's id: an artist, a release group (album) or a recording (song). */
export function pastedOf(/** @type {string} */ text) {
  let u;
  try { u = new URL(String(text ?? '').trim()); } catch { return null; }
  if (!/^(www\.)?musicbrainz\.org$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(artist|release-group|recording)\/([0-9a-f-]{36})\b/);
  if (!m || !MBID.test(m[2])) return null;
  return `${m[1] === 'artist' ? 'artist' : m[1] === 'release-group' ? 'album' : 'song'}:${m[2]}`;
}
