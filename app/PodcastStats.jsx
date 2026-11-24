// Listening stats (modules/podcasts.md, 10.8): time listened this week and this month, the
// time a faster speed saved, episodes, your streak of days with something heard; the shows
// you listened to most this month; and what you played last. A sheet from the Podcasts
// screen. It's worked out from how far into each episode you got, which syncs, so it counts
// every device's listening (app/podcast-stats.js).

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { useQuery } from './library.js';
import { href } from './router.js';
import { pref } from './prefs.js';
import { minutesWords } from './articles.js';
import { heardOf } from './podcast-stats.js';
import { weekStart, monthStart, streak } from './stats-time.js';
import { Icon } from './Icon.jsx';

export const listenStatsOpen = signal(false);
const DAY = 86_400_000;

/** Seconds as words, rounded to the minute ("0 min" under half a minute). @param {number} s */
const timeWords = (s) => minutesWords(Math.round(s / 60));

export function PodcastStats() {
  const open = listenStatsOpen.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { listenStatsOpen.value = false; };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-listen-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-listen-title">{t('frame.listen.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      {open && <Stats />}
    </dialog>
  );
}

/** A recent episode's line: played, or how much is left. @param {{ readAt: number | null, progress: number, duration: number | null }} e */
function leftOf(e) {
  if (e.readAt) return t('frame.listen.played');
  return e.duration ? t('frame.podcasts.left', { time: timeWords(Math.max(0, e.duration - e.progress)) }) : '';
}

function Stats() {
  const week = weekStart();
  const month = monthStart();
  // From the start of a day or a month, so the queries' parameters hold still between renders.
  const thisWeek = /** @type {any[] | null} */ (useQuery('podcasts.listened', { since: week }).result.value);
  const thisMonth = /** @type {any[] | null} */ (useQuery('podcasts.listened', { since: month }).result.value);
  const times = /** @type {{ at: number }[]} */ (useQuery('podcasts.listenTimes', { since: Math.min(week, month) - 400 * DAY }).result.value ?? []);
  const recent = /** @type {any[]} */ (useQuery('podcasts.recent', { limit: 10 }).result.value ?? []);
  if (!thisWeek || !thisMonth) return <div class="fr-sheet__body" aria-busy="true" />;
  const fallback = Number(pref('playback.speed')) || 1;
  const w = heardOf(thisWeek, fallback);
  const m = heardOf(thisMonth, fallback);
  const tiles = /** @type {[string, string][]} */ ([
    [timeWords(w.seconds), t('frame.listen.week')],
    [timeWords(m.seconds), t('frame.listen.month')],
    [m.episodes.toLocaleString(), t('frame.listen.episodes')],
    [timeWords(m.saved), t('frame.listen.saved')],
    [t('frame.stats.days', { n: streak(times.map((x) => x.at)) }), t('frame.stats.streak')],
  ]);
  const shows = thisMonth.filter((x) => x.key).slice(0, 5);
  return (
    <div class="fr-sheet__body">
      {recent.length === 0 && <p class="fr-hint">{t('frame.listen.none')}</p>}
      <dl class="fr-stats">
        {tiles.map(([n, label]) => (
          <div key={label} class="fr-stat"><dt>{label}</dt><dd>{n}</dd></div>
        ))}
      </dl>
      <p class="fr-hint">{t('frame.listen.how')}</p>
      {shows.length > 0 && (
        <section aria-labelledby="fr-listen-most">
          <h3 class="fr-label" id="fr-listen-most">{t('frame.listen.most')}</h3>
          <ul class="fr-rows">
            {shows.map((x) => (
              <li key={x.key} class="fr-rows__row">
                <a class="fr-rows__body" href={href(`/podcasts/source/${encodeURIComponent(x.key)}`)}>{x.name}</a>
                <span class="fr-muted fr-num">{timeWords(x.seconds)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {recent.length > 0 && (
        <section aria-labelledby="fr-listen-recent">
          <h3 class="fr-label" id="fr-listen-recent">{t('frame.listen.recent')}</h3>
          <ul class="fr-rows">
            {recent.map((e) => (
              <li key={e.key} class="fr-rows__row">
                <div class="fr-rows__body">
                  <a href={href(`/podcasts/item/${encodeURIComponent(e.key)}`)}>{e.title}</a>
                  <p class="fr-rows__meta">{[e.sourceName, when(e.at), leftOf(e)].filter(Boolean).join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
