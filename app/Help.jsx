// The ? sheet (screens.md, At a glance; prototype round 1): what the screen you're on is
// for and what you can do there, then the keys, this screen's first. From the panel's ?,
// the More screen, or the ? key.

import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { route } from './router.js';
import { Icon } from './Icon.jsx';
import { feedbackHref, installed } from '@core/feedback.js';
import { openFeedback } from './feedback-open.js';
import { wordsFor, haveWords } from './words.js';
import { singleKeys } from './rows.js';
import { keyOf } from './keymap.js';

export const helpOpen = signal(false);
/** Asked for this screen's tip, from the sheet (app/Tips.jsx): a count, so asking again asks again. */
export const tipAsked = signal(0);

/** The frame's keys (app/keys.js), as Settings, Keyboard has them (app/keymap.js), and the catalog key that says what each does. */
export const shortcuts = () => [
  ['1 – 9', 'frame.keys.numbers'],
  [`${keyOf('go')} h · ${keyOf('go')} a · ${keyOf('go')} ,`, 'frame.keys.go'],
  [keyOf('search'), 'frame.keys.search'],
  [keyOf('add'), 'frame.keys.add'],
  [keyOf('refresh'), 'frame.keys.refresh'],
  [keyOf('help'), 'frame.keys.help'],
  [keyOf('theme'), 'frame.keys.theme'],
  ['Ctrl K · ⌘K', 'frame.keys.goAnywhere'],
];

/** Screens with words of their own in the sheet: every one (the review of November 20 wrote
 * the rest, which still said they were being built); an address that isn't a screen says so. */
const ABOUT = new Set(['following', 'needsAttention', 'trash', 'settings', 'bring', 'more', 'articles', 'reader', 'podcasts', 'player', 'queue', 'source', 'videos', 'video',
  'home', 'car', 'search', 'saved', 'savedGroup', 'savedNotes', 'share', 'projects', 'project', 'tasks', 'task', 'journal', 'journalDay', 'journalEntry', 'weather', 'watches', 'jobs', 'products', 'documents', 'lists', 'resume', 'resumePrint', 'schools', 'courses', 'contacts', 'bills', 'vehicles', 'recalls', 'civic', 'updates', 'pets', 'collections', 'garden', 'medical', 'fitness', 'recipes', 'groceries', 'meals', 'budget', 'taxes', 'devices', 'websites', 'gifts', 'notebook', 'books', 'games', 'music', 'trips', 'flights', 'feeds', 'sports', 'places', 'network', 'insurance', 'investments', 'restaurants', 'goals', 'credit', 'freestuff', 'income', 'liabilities', 'nutrition', 'sides', 'snacks', 'beverages', 'dental', 'hygiene', 'mental', 'institutions', 'laws', 'elections', 'knowledge', 'movies', 'radio', 'standup', 'television', 'theater', 'regulations', 'locals', 'heritage', 'attractions', 'fauna', 'flora', 'fungi', 'microbes', 'sources', 'apps', 'systems', 'follow', 'setup', 'podcastShows', 'podcastDownloads', 'eventCalendars',
  'category', 'tag', 'unfiled', 'people', 'person', 'events', 'event', 'forums', 'thread', 'social', 'post',
  'connectSocial', 'connectDone']);

/** A content section's list keys (round 15; app/rows.js), as set. */
export const listKeys = () => [[`${keyOf('list.next')} · ${keyOf('list.prev')}`, 'frame.keys.list.move'], [`Enter · ${keyOf('list.open')}`, 'frame.keys.list.open'], [keyOf('list.favorite'), 'frame.keys.list.favorite'],
  [keyOf('list.read'), 'frame.keys.list.read'], [keyOf('list.pick'), 'frame.keys.list.pick'], ['Esc', 'frame.keys.list.letGo']];
/** The reader's keys, and the picture viewer's (round 14), as set. */
export const readerKeys = () => [[`${keyOf('reader.next')} · ${keyOf('reader.prev')}`, 'frame.keys.reader.move'], [keyOf('reader.open'), 'frame.keys.reader.open'], [keyOf('reader.favorite'), 'frame.keys.reader.favorite'],
  [keyOf('reader.unread'), 'frame.keys.reader.unread'], [keyOf('reader.highlight'), 'frame.keys.reader.highlight'], [keyOf('reader.listen'), 'frame.keys.reader.listen'],
  [keyOf('reader.whole'), 'frame.keys.reader.whole'], [keyOf('reader.task'), 'frame.keys.reader.task'], [keyOf('reader.view'), 'frame.keys.reader.view'], ['+ · −', 'frame.keys.reader.size']];
/** The players' keys (0.15.2; app/player-keys.js), YouTube's. */
export const PLAYER_KEYS = [['Space · k', 'frame.keys.player.play'], ['j · l', 'frame.keys.player.skip'], ['← · →', 'frame.keys.player.nudge'], ['< · >', 'frame.keys.player.speed'], ['t', 'frame.keys.player.transcript']];
export const VIDEO_KEYS = [['Space · k', 'frame.keys.player.play'], ['j · l', 'frame.keys.player.skip'], ['← · →', 'frame.keys.player.nudge'], ['< · >', 'frame.keys.player.speed'], ['f', 'frame.keys.player.full'], ['c', 'frame.keys.player.captions']];
export const PICTURE_KEYS = [['← · →', 'frame.keys.picture.move'], ['+ · − · 0', 'frame.keys.picture.zoom'], ['Esc', 'frame.keys.picture.close']];

/** A screen's own keys, shown before the frame's. */
const SCREEN_KEYS = /** @type {Record<string, () => string[][]>} */ ({
  reader: readerKeys, player: () => PLAYER_KEYS, video: () => VIDEO_KEYS,
  articles: listKeys, podcasts: listKeys, videos: listKeys, forums: listKeys, social: listKeys,
});

/** The help page (app/public/help/) for each screen; the rest open the index. */
const PAGE = /** @type {Record<string, string>} */ ({
  home: 'home-and-search', search: 'home-and-search', saved: 'saved', savedNotes: 'saved', projects: 'tasks', project: 'tasks', tasks: 'tasks', task: 'tasks',
  journal: 'journal', journalDay: 'journal', journalEntry: 'journal', weather: 'weather', watches: 'watches', jobs: 'jobs', products: 'products', documents: 'documents', lists: 'lists', resume: 'resume', resumePrint: 'resume', schools: 'schools', courses: 'courses', contacts: 'contacts', bills: 'bills', vehicles: 'vehicles', recalls: 'recalls', civic: 'civic', updates: 'updates', pets: 'pets', collections: 'collections', garden: 'garden', medical: 'medical', fitness: 'fitness', recipes: 'recipes', groceries: 'groceries', meals: 'meals', budget: 'budget', taxes: 'taxes', devices: 'devices', websites: 'websites', gifts: 'gifts', notebook: 'notebook', books: 'books', games: 'games', music: 'music', trips: 'trips', flights: 'flights', feeds: 'feeds', sports: 'sports', places: 'places', network: 'network', insurance: 'insurance', investments: 'investments', restaurants: 'restaurants', goals: 'goals', credit: 'credit', freestuff: 'freestuff', income: 'income', liabilities: 'liabilities', nutrition: 'nutrition', sides: 'sides', snacks: 'snacks', beverages: 'beverages', dental: 'dental', hygiene: 'hygiene', mental: 'mental', institutions: 'institutions', laws: 'laws', elections: 'elections', knowledge: 'knowledge', movies: 'movies', radio: 'radio', standup: 'standup', television: 'television', theater: 'theater', regulations: 'regulations', locals: 'locals', heritage: 'heritage', attractions: 'attractions', fauna: 'fauna', flora: 'flora', fungi: 'fungi', microbes: 'microbes', sources: 'sources', apps: 'apps', systems: 'systems', follow: 'getting-around', setup: 'getting-around', podcastShows: 'podcasts', podcastDownloads: 'podcasts', eventCalendars: 'events', articles: 'articles', reader: 'articles', events: 'events', forums: 'forums', social: 'social',
  podcasts: 'podcasts', player: 'podcasts', queue: 'podcasts', videos: 'videos', video: 'videos',
  people: 'people', person: 'people', following: 'following', needsAttention: 'questions', trash: 'following', source: 'following', bring: 'bring-and-take',
  event: 'events', thread: 'forums', post: 'social', car: 'podcasts', savedGroup: 'saved', share: 'saved',
  category: 'getting-around', tag: 'getting-around', unfiled: 'getting-around', connectSocial: 'social', connectDone: 'sync', settings: '',
});

/** Each section's item page, by the words that describe it. */
const ITEM = /** @type {Record<string, string>} */ ({ articles: 'reader', podcasts: 'player', videos: 'video', events: 'event', forums: 'thread', social: 'post' });
/** Which help a route gets: a section's list by its name, an item by its section's page. @param {import('./router.js').Route} r */
export const helpFor = (r) => (r.screen === 'section' ? r.params.section : r.screen === 'item' ? ITEM[r.params.section] ?? 'reader'
  : r.screen === 'saved' && (r.params.tag || r.params.cat) ? 'savedGroup' : r.screen);

export function HelpSheet() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const open = helpOpen.value;
  // What each screen is for is a part of the catalog, loaded the first time the sheet opens
  // (app/words.js), so it stays out of the first download.
  const [words, setWords] = useState(() => haveWords(['help']));
  useEffect(() => { if (open && !words) wordsFor('help').then(() => setWords(true), (e) => console.error('Loading words', e)); }, [open, words]);
  // Help search, this screen's tip and Getting started (app/HelpSearch.jsx), loaded the first time the sheet opens.
  const [Extra, setExtra] = useState(/** @type {any} */ (null));
  useEffect(() => { if (open && !Extra) import('./HelpSearch.jsx').then((m) => setExtra(() => m.HelpSearch), (e) => console.warn('Help search:', e?.message ?? String(e))); }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { helpOpen.value = false; };
  const screen = helpFor(route.value);
  const keys = [...(SCREEN_KEYS[screen]?.() ?? []), ...shortcuts()];
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-help-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-help-title">{t('frame.help.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {Extra && open && <Extra onClose={close} />}
        <section aria-labelledby="fr-help-here">
          <h3 class="fr-label" id="fr-help-here">{t('frame.help.here')}</h3>
          <p>{!words ? null : ABOUT.has(screen) ? t(`frame.help.about.${screen}`) : t('frame.help.about.soon')}</p>
          <p class="fr-help-links">
            <a href={`/help/${PAGE[screen] ?? ''}`} target="_blank" rel="noopener">{t('frame.help.more')}</a>
          </p>
        </section>
        {/* Everything else Help used to scatter (site reorganization, December 10): the help
            pages, what's new and feedback on one line; who runs Seymour and its policies on the next. */}
        <section aria-labelledby="fr-help-else">
          <h3 class="fr-label" id="fr-help-else">{t('frame.help.else')}</h3>
          <p class="fr-help-links">
            <a href="/help/" target="_blank" rel="noopener">{t('frame.help.all')}</a>
            <a href="/blog/" target="_blank" rel="noopener">{t('frame.help.blog')}</a>
            <a href="/help/whats-new" target="_blank" rel="noopener">{t('frame.about.whatsNew')}</a>
            <a href={feedbackHref({ screen: route.value.path, installed: installed() })} onClick={(e) => { openFeedback(route.value.path)(e); if (e.defaultPrevented) helpOpen.value = false; }}>{t('frame.feedback.send')}</a>
          </p>
          <p class="fr-help-links">
            <a href="/about" target="_blank" rel="noopener">{t('frame.about.page')}</a>
            <a href="/privacy" target="_blank" rel="noopener">{t('frame.about.privacy')}</a>
            <a href="/terms" target="_blank" rel="noopener">{t('frame.about.terms')}</a>
          </p>
        </section>
        {/* Keys are for a keyboard: a touch-only phone leaves them out (December 10), as it does the keys hint. */}
        <section class="fr-help-keys" aria-labelledby="fr-help-keys">
          <h3 class="fr-label" id="fr-help-keys">{t('frame.help.keys')}</h3>
          {!singleKeys() && <p class="fr-hint">{t('frame.keys.singleOff')}</p>}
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
