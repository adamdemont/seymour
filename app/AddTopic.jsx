// Follow a topic (6.11; Add for Articles): a few words followed across the world's news, as
// the feed GDELT makes of them (core/topic-feed.js). It's a source like any other: checked
// as often as the rest, its articles in Articles, unread.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { topicFeedUrl, goodTopic, topicName } from '@core/topic-feed.js';
import { fetchFeed } from './checker.js';

/**
 * @callback Follow
 * @param {string} url @param {any} feed @param {any} result @param {string} name
 * @returns {Promise<{ name: string, added: number }>}
 */
/** @param {{ onClose: () => void, onFollow: Follow }} props */
export function AddTopic({ onClose, onFollow }) {
  const [words, setWords] = useState('');
  const [english, setEnglish] = useState(true);
  const [state, setState] = useState(/** @type {'idle' | 'busy' | 'none' | 'failed'} */ ('idle'));
  const [done, setDone] = useState(/** @type {{ name: string, added: number } | null} */ (null));
  const follow = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!goodTopic(words)) return;
    setState('busy');
    try {
      const url = topicFeedUrl(words, { english });
      const r = /** @type {any} */ (await fetchFeed({ url, fresh: true }));
      if (!r?.ok || !r.feed) { setState('failed'); return; }
      if (!r.feed.items?.length) { setState('none'); return; }
      setDone(await onFollow(url, r.feed, r, topicName(words)));
      setState('idle');
    } catch (err) {
      console.error('Follow a topic', err);
      setState('failed');
    }
  };
  if (done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.addTopic.done', { name: done.name })}</p>
        <p class="fr-hint">{t('frame.add.came', { n: done.added })}</p>
        <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={onClose}>{t('frame.add.close')}</button></div>
      </div>
    );
  }
  return (
    <form class="fr-sheet__body" onSubmit={follow}>
      <p class="fr-sheet__lead">{t('frame.addTopic.lead')}</p>
      <label class="fr-field">
        <span class="fr-field__label">{t('frame.addTopic.words')}</span>
        <input class="fr-input" type="search" value={words} placeholder={t('frame.addTopic.placeholder')} onInput={(e) => { setWords(/** @type {HTMLInputElement} */ (e.currentTarget).value); setState('idle'); }} />
      </label>
      <p class="fr-hint">{t('frame.addTopic.how')}</p>
      <label class="fr-check"><input type="checkbox" checked={english} onChange={(e) => setEnglish(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />{t('frame.addTopic.english')}</label>
      {state === 'none' && <p class="fr-error" role="status">{t('frame.addTopic.none')}</p>}
      {state === 'failed' && <p class="fr-error" role="status">{t('frame.addTopic.failed')}</p>}
      <div class="fr-toolbar">
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!goodTopic(words) || state === 'busy'} aria-busy={state === 'busy'}>{state === 'busy' ? t('frame.addTopic.looking') : t('frame.addTopic.follow')}</button>
      </div>
      <p class="fr-hint">{t('frame.addTopic.privacy')}</p>
    </form>
  );
}
