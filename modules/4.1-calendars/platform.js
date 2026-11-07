// A calendar's events read their best way (4.1.3; core/modules.js, PlatformPart): The
// Events Calendar's RSS feed and Mobilizon's Atom feed leave out when each event is, so
// on each check their site's calendar file is read in their place (latest), through the
// core's feed reader. A site that turns out to have none is left to its feed, and not
// asked again this session.

import { fetchText } from '../../core/fetch-text.js';
import { parseFeed } from '../../core/feed-parse.js';
import { icsOf } from './addresses.js';

/** Platform ids whose calendar file wasn't there. @type {Set<string>} */ const missing = new Set();

/** @param {'EventsCalendar' | 'Mobilizon'} which */
const part = (which) => /** @type {import('../../core/modules.js').PlatformPart} */ ({
  async latest(id) {
    if (missing.has(id)) return null;
    try {
      const r = await fetchText(icsOf[which](id), { accept: 'text/calendar' });
      const feed = parseFeed(r.text, { url: icsOf[which](id), contentType: r.contentType });
      if (feed.format !== 'iCal') throw new Error('not a calendar file');
      return { items: feed.items, via: r.via, only: true };
    } catch {
      missing.add(id);
      return null;
    }
  },
});

export const EventsCalendar = part('EventsCalendar');
export const Mobilizon = part('Mobilizon');
