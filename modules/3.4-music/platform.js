// An artist followed for its new releases (3.0.5, 3.4): a feed with no file, read from
// MusicBrainz (Feeds.FeedFormat API). Its items are the artist's albums, EPs and singles
// released in the last year or announced, each an event on its release date with its
// cover, so they show in Calendars' agenda and arrive as new items when announced.

import { t } from '../../core/catalog.js';
import { serviceUsable } from '../../core/services.js';
import { ask, creditOf, coverOf, dayMs, SITE } from './musicbrainz.js';
import { releaseType } from './search.js';

/** @typedef {import('../../core/feed-parse.js').ParsedItem} ParsedItem */

const YEAR = 365 * 24 * 3600 * 1000;

/** A release group as an event on its release date; null without a full date. @returns {ParsedItem | null} */
export function releaseItem(/** @type {any} */ rg, now = Date.now()) {
  const start = dayMs(rg?.['first-release-date']);
  if (!rg?.id || !rg.title || start === null) return null;
  const by = creditOf(rg['artist-credit']);
  const type = releaseType(rg);
  const url = `${SITE}/release-group/${rg.id}`;
  return {
    externalId: url, url, name: String(rg.title), author: by, publishedAt: start <= now ? start : 0, updatedAt: null,
    summary: t('music.release.summary', { type, by: by ?? '' }), content: null, image: coverOf('release-group', rg.id), enclosure: null,
    categories: [type], startTime: start, endTime: null, allDay: true, location: null, duration: null, commentsUrl: null, transcriptUrl: null, chaptersUrl: null,
    details: { releaseType: type }, extra: {},
  };
}

/** @type {import('../../core/modules.js').PlatformPart} */
export default {
  async latest(mbid) {
    // Off in Connections: the feed says so in Logs, and picks up once it's on again.
    if (!(await serviceUsable('musicBrainz'))) throw new Error(t('music.follow.off'));
    const now = Date.now();
    const from = new Date(now - YEAR).toISOString().slice(0, 10);
    const r = await ask(`release-group?query=${encodeURIComponent(`arid:${mbid} AND firstreleasedate:[${from} TO 9999-12-31]`)}&limit=50`);
    const groups = Array.isArray(r?.['release-groups']) ? r['release-groups'] : [];
    const items = /** @type {ParsedItem[]} */ (groups.map((rg) => releaseItem(rg, now)).filter(Boolean));
    const credit = groups.flatMap((rg) => (Array.isArray(rg?.['artist-credit']) ? rg['artist-credit'] : [])).find((c) => c?.artist?.id === mbid);
    const name = credit?.artist?.name ?? credit?.name ?? null;
    return { items, via: 'Direct', only: true, feed: { title: name ? t('music.follow.feedName', { name }) : '', link: `${SITE}/artist/${mbid}` } };
  },
};
