// Events by name (modules/events.md, Add; Follow a place): the places and sites a name
// finds, each looked on for the calendar it publishes; only the calendars found are shown,
// as they're found, each to follow. When none turns up, how to find one by hand.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { sitesByName, findCalendars } from './calendar-finder.js';

/** At most this many sites looked on at once. */
const AT_ONCE = 2;
/** Enough calendars to choose from: the rest of the sites aren't looked on. */
const ENOUGH = 6;

/**
 * quiet: from the main Add, where other results show too: no message of its own when nothing's found, only onDone.
 * @param {{ q: string, busy: string, quiet?: boolean, following: (url: string) => unknown, onFollow: (c: { url: string, feed: any, result: any }) => unknown, onDone?: (found: number) => void }} props
 */
export function EventsByName({ q, busy, quiet = false, following, onFollow, onDone }) {
  const [phase, setPhase] = useState(/** @type {'sites' | 'looking' | 'done'} */ ('sites'));
  const [found, setFound] = useState(/** @type {{ site: import('./calendar-finder.js').Site, url: string, feed: any, result: any, already: boolean }[]} */ ([]));
  const [count, setCount] = useState(0);
  const [credit, setCredit] = useState(/** @type {string | null} */ (null));
  const [down, setDown] = useState(false);
  const [slow, setSlow] = useState(false);
  const total = useRef(0);
  // The latest onDone, since the search outlives the render that started it.
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let live = true;
    setPhase('sites');
    setFound([]);
    setSlow(false);
    total.current = 0;
    (async () => {
      const r = await sitesByName(q);
      if (!live) return;
      setCredit(r.credit);
      setDown(!r.answered);
      setCount(r.sites.length);
      setPhase('looking');
      let next = 0;
      const lane = async () => {
        while (live && next < r.sites.length && total.current < ENOUGH) {
          const site = r.sites[(next += 1) - 1];
          // A slow site is given up on after 20 seconds.
          const cals = await Promise.race([findCalendars(site.url, { onSlow: () => { if (live) setSlow(true); } }).catch(() => []), new Promise((done) => { setTimeout(() => done([]), 20_000); })]);
          for (const c of /** @type {import('./calendar-finder.js').FoundCalendar[]} */ (cals)) {
            const already = Boolean(await following(c.url));
            if (live) setFound((list) => (list.some((x) => x.url === c.url) ? list : [...list, { site, ...c, already }]));
            total.current += 1;
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, lane));
      if (live) { setPhase('done'); done.current?.(total.current); }
    })();
    return () => { live = false; };
  }, [q]);
  return (
    <div class="fr-named-cal" aria-busy={phase !== 'done'}>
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
      {phase === 'done' && !found.length && !quiet && <p class="fr-error" role="alert">{down ? t('frame.add.error.searchDown') : t('frame.eventsByName.none')}</p>}
      {slow && phase === 'done' && <p class="fr-hint" role="note">{t('frame.eventsByName.slow')}</p>}
      {credit && <p class="fr-hint fr-named__credit">{t('frame.eventsByName.credit')}</p>}
    </div>
  );
}
