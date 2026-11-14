// Muted words (0.12; Settings > Reading): a phrase that folds matching items to one line,
// naming it, so they're out of the way but never gone. Whole words unless you say
// otherwise; for good, or for a week or a month. They follow you to your other devices.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { Icon } from './Icon.jsx';

const DAY = 86_400_000;
const FOR = [0, 7, 30];

export function MutedWords() {
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const words = /** @type {any[]} */ (useQuery('muted.active', { now: hour }).result.value ?? []);
  const [phrase, setPhrase] = useState('');
  const [whole, setWhole] = useState(true);
  const [days, setDays] = useState(0);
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
