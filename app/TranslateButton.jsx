// The reader's Translate (0.14.5; app/translate.js): the article's words in this device's
// language, by the browser's own translator, then Show the original. Shown only where the
// browser has one.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { languageOf, languageName, myLanguage, translateIn } from './translate.js';

/**
 * @param {{ language: string | null | undefined, text: () => HTMLElement | null, translated: string | null, done: (from: string) => void, original: () => void }} props
 */
export function TranslateButton({ language, text, translated, done, original }) {
  const [working, setWorking] = useState(false);
  if (translated) {
    return <button type="button" class="fr-btn fr-btn--quiet is-on" aria-pressed="true" onClick={original}><Icon name="translate" /><span class="fr-reader__label">{t('frame.reader.untranslate')}</span></button>;
  }
  const go = async () => {
    const el = text();
    if (!el || working) return;
    setWorking(true);
    try {
      const from = await languageOf(el.textContent ?? '', language);
      const to = myLanguage();
      if (!from) say(t('frame.reader.translateUnknown'));
      else if (from === to) say(t('frame.reader.sameLanguage', { language: languageName(to) }));
      else if ((await translateIn(el, from, to)) === 'unavailable') say(t('frame.reader.translateUnavailable', { from: languageName(from), to: languageName(to) }));
      else done(from);
    } catch (e) {
      console.warn('Translate:', /** @type {any} */ (e)?.message ?? String(e));
      say(t('frame.reader.translateFailed'));
    } finally {
      setWorking(false);
    }
  };
  return (
    <button type="button" class="fr-btn fr-btn--quiet" aria-busy={working} disabled={working} onClick={go}>
      <Icon name="translate" /><span class="fr-reader__label">{working ? t('frame.reader.translating') : t('frame.reader.translate')}</span>
    </button>
  );
}
