// The ? sheet (screens.md, At a glance; prototype round 1): what the screen you're on is
// for and what you can do there, then the keys, this screen's first. From the panel's ?,
// the More screen, or the ? key.

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { route } from './router.js';
import { Icon } from './Icon.jsx';

export const helpOpen = signal(false);

/** The frame's keys (app/next/keys.js), and the catalog key that says what each does. */
const SHORTCUTS = [
  ['1 – 9', 'frame.keys.numbers'],
  ['g h · g a · g ,', 'frame.keys.go'],
  ['/', 'frame.keys.search'],
  ['a', 'frame.keys.add'],
  ['r', 'frame.keys.refresh'],
  ['?', 'frame.keys.help'],
];

/** Screens with words of their own in the sheet; the rest say they're still being built. */
const ABOUT = new Set(['following', 'needsAttention', 'trash', 'settings', 'bring', 'more']);

export function HelpSheet() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const open = helpOpen.value;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { helpOpen.value = false; };
  const screen = route.value.screen;
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-help-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-help-title">{t('frame.help.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <section aria-labelledby="fr-help-here">
          <h3 class="fr-label" id="fr-help-here">{t('frame.help.here')}</h3>
          <p>{ABOUT.has(screen) ? t(`frame.help.about.${screen}`) : t('frame.help.about.soon')}</p>
        </section>
        <section aria-labelledby="fr-help-keys">
          <h3 class="fr-label" id="fr-help-keys">{t('frame.help.keys')}</h3>
          <dl class="fr-keys">
            {SHORTCUTS.map(([keys, words]) => (
              <div key={keys} class="fr-keys__row"><dt><kbd>{keys}</kbd></dt><dd>{t(words)}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </dialog>
  );
}
