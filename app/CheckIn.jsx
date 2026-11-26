// A day's check-in (14.5; the module research, Health top idea 1, added November 26): how the
// day went, one tap from Rough to Great, and your energy if you like. On Home's Today's
// entry and on a Journal day; the Journal's timeline and calendar show it. Tap another to
// change it, the same one to clear it. A day without one stays blank: no streak, no
// reminder, nothing counted against you. Settings → Sections → Journal turns it off.

import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { useWords } from './words.js';
import { pref } from './prefs.js';

export const LEVELS = [1, 2, 3, 4, 5];

/** A check-in's mood or energy, set or cleared, read fresh so two taps in a row both land. @param {string} day @param {'mood' | 'energy'} part @param {number | null} value */
async function save(day, part, value) {
  const now = /** @type {any} */ (await library.query('checkins.day', { day }));
  await library.change(store.checkIn(day, { [part]: value }, Boolean(now), Date.now()));
}

/**
 * One row of five, as toggle buttons (one pressed at most).
 * @param {{ day: string, part: 'mood' | 'energy', value: number | null }} props
 */
function Levels({ day, part, value }) {
  return (
    <span class={`fr-checkin__levels fr-checkin__levels--${part}`} role="group" aria-label={t(`frame.checkin.${part}`)}>
      {LEVELS.map((n) => (
        <button key={n} type="button" class={`fr-checkin__level is-${n}`} aria-pressed={value === n}
          onClick={() => save(day, part, value === n ? null : n)}>{t(`frame.checkin.${part}.${n}`)}</button>
      ))}
    </span>
  );
}

/**
 * A day's check-in. Compact on Home: energy once there's a mood.
 * @param {{ day: string, today?: boolean, compact?: boolean }} props
 */
export function CheckIn({ day, today = false, compact = false }) {
  const ready = useWords('checkin');
  const row = /** @type {{ mood: number | null, energy: number | null } | null | undefined} */ (useQuery('checkins.day', { day }).result.value);
  if (!ready || row === undefined || pref('journal.checkIn') === false) return null;
  const mood = row?.mood ?? null;
  const energy = row?.energy ?? null;
  return (
    <div class="fr-checkin" role="group" aria-labelledby={`fr-checkin-${day}`}>
      <div class="fr-checkin__row">
        <span class="fr-checkin__label" id={`fr-checkin-${day}`}>{today ? t('frame.checkin.today') : t('frame.checkin.thatDay')}</span>
        <Levels day={day} part="mood" value={mood} />
      </div>
      {(!compact || mood || energy) && (
        <div class="fr-checkin__row">
          <span class="fr-checkin__label fr-checkin__label--sub">{t('frame.checkin.energy')}</span>
          <Levels day={day} part="energy" value={energy} />
        </div>
      )}
      {mood === 1 && <p class="fr-hint fr-checkin__note">{t('frame.checkin.rough')}</p>}
    </div>
  );
}

/** A day's mood as a word, for the timeline and calendar. @param {number | null | undefined} mood */
export const moodWord = (mood) => (mood ? t(`frame.checkin.mood.${mood}`) : '');
