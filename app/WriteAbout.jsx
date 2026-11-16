// Write about this (R12 step 2; modules/journal.md, 14.1.2): on any item, a draft journal
// entry for today, linked to it, starting with the words you selected on the page as a quote.

import { useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { writeAbout, selectedWords } from './journal.js';

/**
 * The button. `within`: where selected words count (the article's text), else the page.
 * @param {{ item: { key: string, title: string }, within?: () => Element | null, short?: boolean }} props
 */
export function WriteAboutButton({ item, within, short = false }) {
  // Pressing the button can clear the selection, so it's read as the press starts.
  const quote = useRef(/** @type {string | null} */ (null));
  const read = () => { quote.current = selectedWords(within?.() ?? document.querySelector('main')); };
  return (
    <button type="button" class="fr-btn fr-btn--quiet" onPointerDown={read} onClick={() => { const q = quote.current ?? selectedWords(within?.() ?? document.querySelector('main')); quote.current = null; writeAbout(item, q); }}>
      <Icon name="journal" />{short ? <span class="fr-reader__label">{t('frame.journal.writeShort')}</span> : t('frame.journal.writeAbout')}
    </button>
  );
}
