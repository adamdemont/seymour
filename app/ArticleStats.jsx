// Reading stats (modules/articles.md, 6.4.2): what you read this week and how long it took,
// what's unread, your streak of days with something read, how many have your highlights;
// the sources you read most and least; and the ones you've never opened, each with
// Unfollow (and Undo). A sheet from the Articles screen.

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { minutesWords, WORDS_A_MINUTE } from './articles.js';
import { restoreRow } from './trash.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

export const statsOpen = signal(false);
const DAY = 86_400_000;

/** The start of this week, Monday, in this device's time zone. */
function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Days in a row with something read, up to today (or yesterday, if nothing yet today). @param {number[]} times */
export function streak(times, now = new Date()) {
  const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const days = new Set(times.map(day));
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(day(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(day(d.getTime()))) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

export function ArticleStats() {
  const open = statsOpen.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { statsOpen.value = false; };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-stats-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-stats-title">{t('frame.stats.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      {open && <Stats />}
    </dialog>
  );
}

function Stats() {
  const since = weekStart();
  const s = /** @type {any} */ (useQuery('articles.stats', { since }).result.value);
  const sources = /** @type {any[]} */ (useQuery('articles.statsBySource').result.value ?? []);
  // From the start of a day, so the query's parameters hold still between renders.
  const times = /** @type {{ at: number }[]} */ (useQuery('articles.readTimes', { since: since - 400 * DAY }).result.value ?? []);
  if (!s) return <div class="fr-sheet__body" aria-busy="true" />;
  const minutes = Math.round(s.wordsSince / WORDS_A_MINUTE);
  const read = sources.filter((x) => x.read > 0);
  const never = sources.filter((x) => x.read === 0 && x.items > 0);
  const unfollow = async (/** @type {any} */ x) => {
    await library.change(/** @type {any[]} */ (store.unfollow(x.key, Date.now())));
    say(t('frame.source.unfollowed', { name: x.name }), () => restoreRow('Sources', x.key));
  };
  const tiles = /** @type {[string, string][]} */ ([
    [s.readSince.toLocaleString(), t('frame.stats.readWeek')],
    [minutesWords(minutes), t('frame.stats.time')],
    [s.unread.toLocaleString(), t('frame.stats.unread')],
    [t('frame.stats.days', { n: streak(times.map((x) => x.at)) }), t('frame.stats.streak')],
    [s.highlighted.toLocaleString(), t('frame.stats.highlighted')],
  ]);
  return (
    <div class="fr-sheet__body">
      <dl class="fr-stats">
        {tiles.map(([n, label]) => (
          <div key={label} class="fr-stat"><dt>{label}</dt><dd>{n}</dd></div>
        ))}
      </dl>
      {read.length > 0 && (
        <section aria-labelledby="fr-stats-most">
          <h3 class="fr-label" id="fr-stats-most">{t('frame.stats.most')}</h3>
          <ul class="fr-rows">
            {read.slice(0, 5).map((x) => (
              <li key={x.key} class="fr-rows__row">
                <a class="fr-rows__body" href={href(`/articles/source/${encodeURIComponent(x.key)}`)}>{x.name}</a>
                <span class="fr-muted fr-num">{t('frame.stats.readOf', { n: x.read, of: x.items })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {never.length > 0 && (
        <section aria-labelledby="fr-stats-never">
          <h3 class="fr-label" id="fr-stats-never">{t('frame.stats.never')}</h3>
          <ul class="fr-rows">
            {never.map((x) => (
              <li key={x.key} class="fr-rows__row">
                <div class="fr-rows__body">
                  <a href={href(`/articles/source/${encodeURIComponent(x.key)}`)}>{x.name}</a>
                  <p class="fr-rows__meta">{t('frame.stats.posts', { n: x.items })}</p>
                </div>
                <button type="button" class="fr-btn fr-btn--quiet" onClick={() => unfollow(x)}>{t('frame.following.unfollow')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
