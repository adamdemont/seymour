// Muted words (0.12; Settings > Reading): a phrase that folds matching items to one line,
// naming it, so they're out of the way but never gone. Whole words unless you say
// otherwise; for good, or for a week or a month. They follow you to your other devices.
// As you type, it says how many of your latest items the phrase would hide, with a few of
// their titles, before you add it (the module research, Feed Manager quick wins).

import { useEffect, useMemo, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { compileMutes, mutedFor } from '@db/v2/muted.js';
import { library, useQuery } from './library.js';
import { useWords } from './words.js';
import { Icon } from './Icon.jsx';

const DAY = 86_400_000;
const FOR = [0, 7, 30];
/** How many of the latest items the preview reads. */
const SAMPLE = 300;

/**
 * What a phrase would hide among the latest items: how many, and up to three titles.
 * @param {string} phrase
 * @param {boolean} whole
 * @param {any[]} sample rows from muted.sample
 */
export function previewMute(phrase, whole, sample) {
  const mutes = compileMutes([{ Phrase: phrase, WholeWord: whole ? 1 : 0, Sections: null, ExpiresAt: null }]);
  const hit = mutedFor(mutes, sample);
  return { n: hit.size, titles: sample.filter((r) => hit.has(r.id)).slice(0, 3).map((r) => String(r.title ?? '').slice(0, 60)) };
}

export function MutedWords() {
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const words = /** @type {any[]} */ (useQuery('muted.active', { now: hour }).result.value ?? []);
  const [phrase, setPhrase] = useState('');
  const [whole, setWhole] = useState(true);
  const [days, setDays] = useState(0);
  // The latest items, read once you start typing, for the preview.
  const [sample, setSample] = useState(/** @type {any[] | null} */ (null));
  const ready = useWords('settings');
  const typed = phrase.trim();
  const asked = Boolean(typed) || sample !== null;
  useEffect(() => {
    if (!asked || sample) return;
    let alive = true;
    library.query('muted.sample', { limit: SAMPLE }).then((r) => { if (alive) setSample(/** @type {any[]} */ (r)); }).catch(() => {});
    return () => { alive = false; };
  }, [asked]);
  const preview = useMemo(() => (typed && sample?.length ? previewMute(typed, whole, sample) : null), [typed, whole, sample]);
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!phrase.trim()) return;
    const now = Date.now();
    await library.change(store.addMutedWord({ phrase, wholeWord: whole, expiresAt: days ? now + days * DAY : null, now }).changes);
    setPhrase('');
  };
  return (
    <section class="fr-setcard" aria-labelledby="group-muted">
      <h2 class="fr-setcard__title" id="group-muted">{t('frame.muted.title')}</h2>
      <p class="fr-setrow__help">{t('frame.muted.help')}</p>
      <form class="fr-addform fr-muted-form" onSubmit={add}>
        <input class="fr-input" value={phrase} placeholder={t('frame.muted.placeholder')} aria-label={t('frame.muted.phrase')} onInput={(e) => setPhrase(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <select class="fr-select" value={days} aria-label={t('frame.muted.for')} onChange={(e) => setDays(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
          {FOR.map((d) => <option key={d} value={d}>{t(`frame.muted.for.${d}`)}</option>)}
        </select>
        <label class="fr-muted-form__whole"><input type="checkbox" checked={whole} onChange={(e) => setWhole(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />{t('frame.muted.whole')}</label>
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!phrase.trim()}>{t('frame.muted.add')}</button>
      </form>
      {ready && preview && (
        <p class="fr-setrow__help fr-muted-preview" aria-live="polite">
          {preview.n
            ? t('frame.setting.mutedPreview.some', { n: preview.n, of: sample?.length ?? 0, titles: preview.titles.map((x) => `“${x}”`).join(', ') })
            : t('frame.setting.mutedPreview.none', { of: sample?.length ?? 0 })}
        </p>
      )}
      {words.length > 0 && (
        <ul class="fr-rows fr-muted-list" aria-label={t('frame.muted.title')}>
          {words.map((w) => (
            <li key={w.key} class="fr-rows__row">
              <div class="fr-rows__body">
                <p class="fr-rows__title">{w.Phrase}</p>
                <p class="fr-rows__meta">{[w.WholeWord ? t('frame.muted.wholeShort') : t('frame.muted.anyShort'), w.ExpiresAt ? t('frame.muted.until', { when: exact(w.ExpiresAt) }) : t('frame.muted.forGood')].join(' · ')}</p>
              </div>
              <button type="button" class="fr-iconbtn" aria-label={t('frame.muted.remove', { phrase: w.Phrase })} onClick={() => library.change(store.removeMutedWord(w.key))}><Icon name="close" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
