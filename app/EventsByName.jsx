// Events by name (modules/events.md, Add; Follow a place): the places and sites a name
// finds, each looked on for the calendar it publishes; only the calendars found are shown,
// as they're found, each to follow. When none turns up, how to find one by hand.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { sitesByName, findCalendars } from './calendar-finder.js';

/** At most this many sites looked on at once. */
const AT_ONCE = 3;

/**
 * @param {{ q: string, busy: string, following: (url: string) => unknown, onFollow: (c: { url: string, feed: any, result: any }) => unknown }} props
 */
export function EventsByName({ q, busy, following, onFollow }) {
  const [phase, setPhase] = useState(/** @type {'sites' | 'looking' | 'done'} */ ('sites'));
  const [found, setFound] = useState(/** @type {{ site: import('./calendar-finder.js').Site, url: string, feed: any, result: any, already: boolean }[]} */ ([]));
  const [count, setCount] = useState(0);
  const [credit, setCredit] = useState(/** @type {string | null} */ (null));
  const [down, setDown] = useState(false);
  useEffect(() => {
    let live = true;
    setPhase('sites');
    setFound([]);
    (async () => {
      const r = await sitesByName(q);
      if (!live) return;
      setCredit(r.credit);
      setDown(!r.answered);
      setCount(r.sites.length);
      setPhase('looking');
      let next = 0;
      const lane = async () => {
        while (live && next < r.sites.length) {
          const site = r.sites[(next += 1) - 1];
          const cals = await findCalendars(site.url).catch(() => []);
          for (const c of cals) {
            const already = Boolean(await following(c.url));
            if (live) setFound((list) => (list.some((x) => x.url === c.url) ? list : [...list, { site, ...c, already }]));
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, lane));
      if (live) setPhase('done');
    })();
    return () => { live = false; };
  }, [q]);
  return (
    <div class="fr-named" aria-busy={phase !== 'done'}>
      <p class="fr-hint" role="status">
        {phase === 'sites' ? t('frame.eventsByName.searching') : phase === 'looking' ? t('frame.eventsByName.looking', { n: count }) : ''}
      </p>
      {found.length > 0 && (
        <section aria-labelledby="fr-named-calendars">
          <h3 class="fr-label" id="fr-named-calendars">{t('frame.eventsByName.calendars')}</h3>
          <ul class="fr-rows">
            {found.map((c) => (
              <li key={c.url} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{c.feed.title || c.site.name}</p>
                  <p class="fr-rows__meta">{[t('frame.eventsByName.events', { n: c.feed.items?.length ?? 0 }), t('frame.eventsByName.from', { name: c.site.name }), c.site.where].filter(Boolean).join(' · ')}</p>
                </div>
                {c.already ? <span class="fr-badge">{t('frame.add.already')}</span> : (
                  <button type="button" class="fr-btn fr-btn--primary" disabled={Boolean(busy)} onClick={() => onFollow(c)}>{busy === c.url ? t('frame.add.finding') : t('frame.add.follow')}</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {phase === 'done' && !found.length && <p class="fr-error" role="alert">{down ? t('frame.add.error.searchDown') : t('frame.eventsByName.none')}</p>}
      {credit && <p class="fr-hint fr-named__credit">{t('frame.eventsByName.credit', { credit })}</p>}
    </div>
  );
}
