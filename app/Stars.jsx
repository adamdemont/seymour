// Your rating of a movie or special (11.14; the module research, Library top idea 11, added
// November 26): five stars, by half (1 to 10 kept), as Letterboxd rates. On its page, a tap
// on a star rates it whole, a second tap on the same star makes it half, a third clears it;
// arrow keys go by half stars. Imported ratings come with a Letterboxd, IMDb or Trakt
// history (app/watch-import.js). And Watched again (11.15): each time after the first, on its
// day, each one taken off with Undo; Watched shows how many times. Its words load with it.

import { t } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { useWords } from './words.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

/** Half stars as words: "4½ stars", "1 star". @param {number} n */
export const starsWords = (n) => t(n % 2 ? 'frame.rate.half' : 'frame.rate.whole', { n: Math.floor(n / 2) });
/** Half stars as marks: ★★★★½. @param {number} n */
export const starMarks = (n) => `${'★'.repeat(Math.floor(n / 2))}${n % 2 ? '½' : ''}`;

/** What a tap on star `i` (1 to 5) does to `now`: whole, then half, then none. @param {number | null} now @param {number} i */
export function tapped(now, i) {
  if (now === i * 2) return i * 2 - 1;
  if (now === i * 2 - 1) return null;
  return i * 2;
}

/** The rating on a movie's page. @param {{ x: { key: string, title: string, stars: number | null, rated: number | boolean } }} props */
export function Stars({ x }) {
  const ready = useWords('rate');
  if (!ready) return null;
  const now = x.stars ?? null;
  const set = async (/** @type {number | null} */ v) => {
    const fresh = /** @type {any} */ (await library.query('screen.title', { key: x.key }));
    await library.change(store.rate(x.key, v, Boolean(fresh?.rated), Date.now()));
  };
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(10, (now ?? 0) + by));
    set(next || null);
  };
  return (
    <span class="fr-stars" role="group" aria-label={t('frame.rate.label', { title: x.title })} onKeyDown={onKey}>
      <span class="fr-muted">{t('frame.rate.yours')}</span>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = now == null ? 'none' : now >= i * 2 ? 'full' : now === i * 2 - 1 ? 'half' : 'none';
        return (
          <button key={i} type="button" class={`fr-star is-${fill}`} aria-pressed={fill !== 'none'} aria-label={t('frame.rate.star', { n: i })}
            onClick={() => set(tapped(now, i))}>★</button>
        );
      })}
      <span class="fr-stars__words" aria-live="polite">{now ? starsWords(now) : t('frame.rate.none')}</span>
    </span>
  );
}

/** A day, short: "Wed, Nov 25". @param {number} at */
const shortDay = (at) => formatDate({ weekday: 'short', month: 'short', day: 'numeric' }, new Date(at));

/** Watched again (11.15) on a movie's page, once it's watched. @param {{ x: { key: string, readAt: number | null, again?: string | null } }} props */
export function Again({ x }) {
  const ready = useWords('rate');
  if (!ready || !x.readAt) return null;
  /** @type {{ key: string, at: number }[]} */ let list = [];
  try { list = JSON.parse(x.again ?? '[]'); } catch { list = []; }
  const add = async () => {
    const now = Date.now();
    const made = store.watchedAgain(x.key, now, now);
    await library.change(made.changes);
    say(t('frame.rate.againAdded'), () => library.change(store.removeViewing(made.key, Date.now())), t('frame.undo'));
  };
  const remove = async (/** @type {{ key: string, at: number }} */ v) => {
    await library.change(store.removeViewing(v.key, Date.now()));
    say(t('frame.rate.againRemoved', { day: shortDay(v.at) }), () => library.change(store.removeViewing(v.key, null)), t('frame.undo'));
  };
  return (
    <div class="fr-again">
      <button type="button" class="fr-btn fr-btn--quiet" onClick={add}><Icon name="plus" />{t('frame.rate.again')}</button>
      {list.length > 0 && <span class="fr-hint">{t('frame.rate.times', { n: list.length + 1 })}</span>}
      {list.length > 0 && (
        <ul class="fr-again__list">
          {list.map((v) => (
            <li key={v.key}>
              <span>{t('frame.rate.againOn', { day: shortDay(v.at) })}</span>
              <button type="button" class="fr-iconbtn" aria-label={t('frame.rate.removeAgain', { day: shortDay(v.at) })} onClick={() => remove(v)}><Icon name="close" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
