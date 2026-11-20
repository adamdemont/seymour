// The ? sheet (screens.md, At a glance; prototype round 1): what the screen you're on is
// for and what you can do there, then the keys, this screen's first. From the panel's ?,
// the More screen, or the ? key.

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { route } from './router.js';
import { Icon } from './Icon.jsx';
import { feedbackHref, installed } from '@core/feedback.js';

export const helpOpen = signal(false);

/** The frame's keys (app/keys.js), and the catalog key that says what each does. */
const SHORTCUTS = [
  ['1 – 9', 'frame.keys.numbers'],
  ['g h · g a · g ,', 'frame.keys.go'],
  ['/', 'frame.keys.search'],
  ['a', 'frame.keys.add'],
  ['r', 'frame.keys.refresh'],
  ['?', 'frame.keys.help'],
];

/** Screens with words of their own in the sheet; the rest say they're still being built. */
const ABOUT = new Set(['following', 'needsAttention', 'trash', 'settings', 'bring', 'more', 'articles', 'reader', 'podcasts', 'player', 'queue', 'source', 'videos', 'video']);

/** A screen's own keys, shown before the frame's. */
const SCREEN_KEYS = /** @type {Record<string, string[][]>} */ ({
  reader: [['j · k', 'frame.keys.reader.move'], ['o', 'frame.keys.reader.open'], ['s', 'frame.keys.reader.favorite'], ['m', 'frame.keys.reader.unread'], ['h', 'frame.keys.reader.highlight'], ['l', 'frame.keys.reader.listen']],
});

/** The help page (app/public/help/) for each screen; the rest open the index. */
const PAGE = /** @type {Record<string, string>} */ ({
  home: 'home-and-search', search: 'home-and-search', saved: 'saved', savedNotes: 'saved', projects: 'tasks', project: 'tasks', tasks: 'tasks', task: 'tasks',
  journal: 'journal', journalDay: 'journal', journalEntry: 'journal', articles: 'articles', reader: 'articles', events: 'events', forums: 'forums', social: 'social',
  podcasts: 'podcasts', player: 'podcasts', queue: 'podcasts', videos: 'videos', video: 'videos', watch: 'videos', show: 'videos', title: 'videos', tmdb: 'videos',
  people: 'people', person: 'people', following: 'following', needsAttention: 'problems', trash: 'following', source: 'following', bring: 'bring-and-take',
});

/** Which help a route gets: a section's list by its name, an article by the reader's. @param {import('./router.js').Route} r */
const helpFor = (r) => (r.screen === 'section' ? r.params.section : r.screen === 'item' ? (r.params.section === 'podcasts' ? 'player' : r.params.section === 'videos' ? 'video' : 'reader') : r.screen);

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
  const screen = helpFor(route.value);
  const keys = [...(SCREEN_KEYS[screen] ?? []), ...SHORTCUTS];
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
          <p class="fr-help-links">
            <a href={`/help/${PAGE[screen] ?? ''}`} target="_blank" rel="noopener">{t('frame.help.more')}</a>
            <a href={feedbackHref({ screen: route.value.path, installed: installed() })}>{t('frame.feedback.send')}</a>
          </p>
        </section>
        <section aria-labelledby="fr-help-keys">
          <h3 class="fr-label" id="fr-help-keys">{t('frame.help.keys')}</h3>
          <dl class="fr-keys">
            {keys.map(([k, words]) => (
              <div key={k} class="fr-keys__row"><dt><kbd>{k}</kbd></dt><dd>{t(words)}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </dialog>
  );
}
