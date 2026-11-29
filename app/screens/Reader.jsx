// The reader (/articles/item/:key; modules/articles.md, The reader; prototype round 1):
// the article's title, source, author, date and read time, then its text. Opening it marks
// it read. When the feed sent only a summary, the whole article is fetched from its page
// (app/full-text.js) and Show original goes back to what the feed sent; that choice is kept
// for the article and follows you. How far you've read is kept as you scroll, and you come
// back to it. Next and previous follow the list you came from: buttons, j and k, a swipe.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { exact, when } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref } from '../prefs.js';
import { route, navigate, href } from '../router.js';
import { listed, noteOpened, readMinutes, minutesWords, articlePath } from '../articles.js';
import { ItemText } from '../components/ItemText.jsx';
import { Empty, useMenuDismiss } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { FavoriteBar, offerDone } from '../favorites.jsx';
import { say } from '../toast.jsx';
import { ArticleMoments } from '../ArticleMoments.jsx';
import { AddTaskButton, addTaskFrom } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import { TranslateButton } from '../TranslateButton.jsx';
import { Summary } from '../Summary.jsx';
import { Discussions } from '../Discussions.jsx';
import { keyOf } from '../keymap.js';
import { ArchivedCopy } from '../ArchivedCopy.jsx';
import { articleText, ARTICLE_AT_LEAST } from '../thread-summary.js';
import { canTranslate, languageName } from '../translate.js';
import { exportArticle, download, fileName, speak } from '../reading.js';
import { AaPanel } from '../ReadingLook.jsx';
import { stepSize } from '../reading-look.js';
import { singleKeys } from '../rows.js';
import { readerTheme } from '../reading-look.js';
import { remembering } from '../history-pause.js';

/** Below this many words, what a feed sent is taken for a summary. */
const SHORT = 300;
const typing = (/** @type {EventTarget | null} */ el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const TAGS = /<[^>]+>/g;
const wordsIn = (/** @type {string | null} */ html) => (html ? html.replace(TAGS, ' ').split(/\s+/).filter(Boolean).length : 0);
/** Articles whose whole text was already tried this session, so a site that refuses isn't asked on every open. */
const tried = new Set();

/**
 * Related (6.2.5): earlier articles of yours that share the title's words (db/v2/related.js),
 * at the end of the article. Nothing from outside your library; nothing shown when none match.
 * @param {{ itemKey: string }} props
 */
function Related({ itemKey }) {
  const [rows, setRows] = useState(/** @type {any[]} */ ([]));
  useEffect(() => {
    let alive = true;
    library.call('related', { key: itemKey }).then((r) => { if (alive) setRows(/** @type {any[]} */ (r) ?? []); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [itemKey]);
  if (!rows.length) return null;
  return (
    <section class="fr-related" aria-labelledby="fr-related-title">
      <h2 class="fr-label" id="fr-related-title">{t('frame.reader.related')}</h2>
      <ul class="fr-related__list">
        {rows.map((r) => (
          <li key={r.key} class={r.readAt ? 'is-read' : undefined}>
            <a href={href(articlePath(r.key))}>{r.title}</a>
            <span class="fr-hint">{[r.sourceName, r.publishedAt ? when(r.publishedAt) : ''].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Whether to fetch the whole article: yours for this article, else the source's, else the Reading setting. @param {any} a */
export function wantsWhole(a) {
  const choice = a.fullTextChoice ?? a.sourceFullText ?? (pref('reading.fullText') ? 'Full text' : 'Summary');
  return choice === 'Full text' && !a.fullContent && !!a.url && !a.paywalled && wordsIn(a.content ?? a.summary) < SHORT;
}

/** How far down the article the bottom of the screen is, 0 to 1000. @param {HTMLElement} main @param {HTMLElement} text */
function depth(main, text) {
  const top = text.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
  const seen = main.scrollTop + main.clientHeight - top;
  return Math.max(0, Math.min(1000, Math.round((seen / Math.max(1, text.offsetHeight)) * 1000)));
}

/**
 * The article's text, its progress kept as you scroll.
 * @param {{ a: any, html: string | null, onDepth: (n: number) => void, scroller: () => HTMLElement | null, textRef: { current: HTMLDivElement | null } }} props
 */
function Body({ a, html, onDepth, scroller, textRef: ref }) {
  useEffect(() => {
    const main = scroller();
    const text = ref.current;
    if (!main || !text) return undefined;
    let saved = a.progress ?? 0;
    let latest = saved;
    // Back where you left off, unless you'd finished or only just started.
    if (30 < saved && saved < 970) {
      const top = text.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      main.scrollTo(0, Math.max(0, top + (saved / 1000) * text.offsetHeight - main.clientHeight));
    }
    const save = () => {
      if (latest === saved || (Math.abs(latest - saved) < 10 && latest !== 1000)) return;
      saved = latest;
      if (remembering()) library.change(store.progress(a.key, latest, Date.now()));
    };
    const onScroll = () => { latest = depth(main, text); onDepth(latest); };
    onScroll();
    const timer = setInterval(save, 3000);
    main.addEventListener('scroll', onScroll, { passive: true });
    // The whole article arriving, or images loading, changes how far down you are.
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(onScroll) : null;
    resized?.observe(text);
    return () => { main.removeEventListener('scroll', onScroll); resized?.disconnect(); clearInterval(timer); save(); };
  }, [a.key]);
  return (
    <div ref={ref} class="fr-reader__text">
      {a.imageUrl && !/<img\b/i.test(html ?? '') && <img class="fr-reader__lead" src={a.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" />}
      <ItemText html={html} base={a.url} />
    </div>
  );
}

const mainArea = () => document.getElementById('fr-main');
const canSpeak = typeof speechSynthesis !== 'undefined';

/** Marks an article read, with any copy of the same story from another source. @param {any} a */
function markReadNow(a) {
  const copies = /** @type {string[]} */ (JSON.parse(a.alsoKeys ?? '[]'));
  if (!a.readAt || copies.length) library.change(store.markRead([a.key, ...copies], a.readAt ?? Date.now()));
}

/** The reader as a screen of its own: /articles/item/:key. */
export function ReaderScreen() {
  const key = route.value.params.id;
  return <ArticleView articleKey={key} go={(k) => navigate(articlePath(k), { replace: true })} scroller={mainArea} />;
}

/**
 * One article, on its own screen or beside the list (the Reader view).
 * @param {{ articleKey: string, go: (key: string) => void, scroller: () => HTMLElement | null, inline?: boolean }} props
 *   go: moves to another article in the list; scroller: what scrolls the text
 */
export function ArticleView({ articleKey: key, go: moveTo, scroller, inline = false }) {
  const q = useQuery('articles.item', { key });
  const a = /** @type {any} */ (q.result.value);
  const [fetching, setFetching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(0);
  const [focusNote, setFocusNote] = useState(/** @type {string | null} */ (null));
  const [listening, setListening] = useState(false);
  const [aa, setAa] = useState(false); // the Aa panel, open
  // Translate (0.14.5): the language it was translated from, while it shows so; a new
  // version of the text puts the original back.
  const [translatedAs, setTranslated] = useState(/** @type {{ from: string, html: string | null, key: string } | null} */ (null));
  const [version, setVersion] = useState(0);
  const untranslate = () => { setTranslated(null); setVersion((v) => v + 1); };
  const stopListening = useRef(/** @type {(() => void) | null} */ (null));
  const textRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const exportMenu = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(exportMenu);
  const moments = /** @type {any[]} */ (useQuery('articles.moments', { key }).result.value ?? []);
  const marked = useRef('');
  const endRead = useRef('');
  const list = listed.value;
  const at = list.indexOf(key);
  const prev = at > 0 ? list[at - 1] : null;
  const next = at !== -1 && at !== list.length - 1 ? list[at + 1] : null;
  const go = (/** @type {string | null} */ k) => { if (k) moveTo(k); };

  const fetchWhole = async () => {
    if (!a?.url) return;
    tried.add(a.key);
    setFetching(true);
    setFailed(false);
    const { fetchFullText } = await import('../full-text.js');
    const words = await fetchFullText({ key: a.key, url: a.url }).catch(() => 0);
    setFetching(false);
    if (!words) setFailed(true);
  };

  // Opening marks it read, once; it stays in the list you came from.
  useEffect(() => {
    if (!a || marked.current === a.key) return;
    marked.current = a.key;
    setFailed(false);
    // On its own screen, focus moves to the title for a screen reader, unless you're in the panel or the bar.
    if (!inline && !document.activeElement?.closest('.fr-panel, .fr-tabbar')) document.getElementById('fr-title')?.focus({ preventScroll: true });
    noteOpened(a.key);
    // Read as the Reading setting says: when opened (the usual), at the end, or by hand.
    // The same story from another source is read with it (Also in, 6.4).
    if (pref('reading.markRead') === 'open' && remembering()) markReadNow(a);
    if (wantsWhole(a) && !tried.has(a.key)) fetchWhole();
  }, [a?.key]);

  // Reading on to the end counts, when that's the setting.
  const onDepth = (/** @type {number} */ n) => {
    setShown(n);
    if (n >= 980 && a && endRead.current !== a.key && pref('reading.markRead') === 'end' && remembering()) { endRead.current = a.key; markReadNow(a); }
    // A favorite read to the end: Done? (once; Settings, Sections, Saved).
    if (n >= 980 && a?.favoritedAt && !a.doneAt) offerDone(a.key);
  };
  // Listening stops when you leave the article.
  useEffect(() => () => { stopListening.current?.(); stopListening.current = null; setListening(false); }, [key]);
  const listen = () => {
    if (listening) { stopListening.current?.(); stopListening.current = null; setListening(false); return; }
    const el = textRef.current;
    if (!el) return;
    setListening(true);
    stopListening.current = speak(el, a?.language ?? null, () => setListening(false));
  };
  const save = (/** @type {'md' | 'txt'} */ as) => {
    const el = textRef.current;
    if (!el || !a) return;
    const text = exportArticle({ title: a.title, url: a.url, author: a.author, sourceName: a.sourceName, published: exact(a.publishedAt) }, el, moments, as,
      { highlights: t('frame.moments.title'), notes: t('frame.moments.title') });
    download(fileName(a.title, as), text, as === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8');
    if (exportMenu.current) exportMenu.current.open = false;
  };
  const newNote = async () => {
    const m = store.addMoment({ kind: 'Note', itemKey: a.key, now: Date.now() });
    await library.change(m.changes);
    setFocusNote(m.key);
  };
  const favorite = () => library.change(store.favorite(a.key, a.favoritedAt ? null : Date.now()));
  const unread = () => { library.change(store.markRead(a.key, null)); say(t('frame.reader.markedUnread')); };
  const openSite = () => { if (a?.url) window.open(a.url, '_blank', 'noopener,noreferrer'); };

  // The reader's keys: j and k move on, o opens the site, s favorites, m marks unread. One
  // listener for the reader's life, reading the latest of everything, so a key pressed
  // while the next article loads isn't lost.
  const latest = useRef(/** @type {Record<string, () => void>} */ ({}));
  // f, t and v (6.2.8): the whole article or the feed's version, Add Task, and Aa.
  const whole = () => { if (a?.fullContent) library.change([{ o: 'set', t: 'Items', k: a.key, v: { 'ArticleDetails.FullTextChoice': a.fullTextChoice === 'Summary' ? 'Full text' : 'Summary' } }]); };
  // Each letter as Settings, Keyboard has it (0.15.3; app/keymap.js).
  latest.current = { [keyOf('reader.next')]: () => go(next), [keyOf('reader.prev')]: () => go(prev), '+': () => stepSize(1), '=': () => stepSize(1), '-': () => stepSize(-1), [keyOf('reader.view')]: () => setAa(!aa), ...(aa ? { Escape: () => setAa(false) } : {}),
    ...(a ? { [keyOf('reader.open')]: openSite, [keyOf('reader.favorite')]: favorite, [keyOf('reader.unread')]: unread, [keyOf('reader.listen')]: listen, [keyOf('reader.whole')]: whole,
      [keyOf('reader.task')]: () => addTaskFrom({ key: a.key, title: a.title, section: 'articles', words: a.words ?? wordsIn(a.fullContent ?? a.content ?? a.summary) }) } : {}) };
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]') || (e.key.length === 1 && !singleKeys())) return;
      const act = latest.current[e.key];
      if (act) { e.preventDefault(); act(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // A swipe across moves on, on a phone.
  useEffect(() => {
    const main = scroller();
    if (!main || inline) return undefined;
    let x = 0; let y = 0;
    const start = (/** @type {TouchEvent} */ e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; };
    const end = (/** @type {TouchEvent} */ e) => {
      const dx = e.changedTouches[0].clientX - x;
      const dy = e.changedTouches[0].clientY - y;
      if (80 < Math.abs(dx) && Math.abs(dy) < 40 && !getSelection()?.toString()) go(dx < 0 ? next : prev);
    };
    main.addEventListener('touchstart', start, { passive: true });
    main.addEventListener('touchend', end, { passive: true });
    return () => { main.removeEventListener('touchstart', start); main.removeEventListener('touchend', end); };
  }, [next, prev]);

  if (a === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (a === null || a.inTrash) {
    return (
      <div class="fr-screen">
        {!inline && <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.reader.gone')}</h1>}
        <Empty title={t('frame.reader.gone')} text={t('frame.reader.goneText')}>
          <a class="fr-btn" href={href('/articles')}>{t('frame.reader.toList')}</a>
        </Empty>
      </div>
    );
  }

  const feedText = a.content ?? a.summary;
  const original = a.fullTextChoice === 'Summary' || !a.fullContent;
  const html = original ? feedText : a.fullContent;
  // A translation holds for the words it was made from: the whole article arriving, or the
  // next article, shows the original.
  const translated = translatedAs && translatedAs.key === a.key && translatedAs.html === html ? translatedAs.from : null;
  const words = a.words ?? wordsIn(html);
  // Long enough to be worth a summary (6.9).
  const summarizable = Boolean(html) && words >= ARTICLE_AT_LEAST;
  const m = readMinutes(words);
  const showChoice = (/** @type {'Full text' | 'Summary'} */ c) => library.change([{ o: 'set', t: 'Items', k: a.key, v: { 'ArticleDetails.FullTextChoice': c } }]);
  return (
    <article class={inline ? 'fr-reader fr-reader--inline' : 'fr-screen fr-reader'} aria-labelledby={inline ? 'fr-reader-title' : 'fr-title'} data-theme={readerTheme()}>
      <div class="fr-reader__bar">
        <div class="fr-toolbar">
          {!inline && <a class="fr-btn fr-btn--quiet fr-reader__back" href={href('/articles')}><Icon name="back" />{t('frame.section.articles')}</a>}
          {at >= 0 && (
            <>
              <button type="button" class="fr-iconbtn" aria-label={t('frame.reader.prev')} disabled={!prev} onClick={() => go(prev)}><Icon name="prev" /></button>
              <span class="fr-muted fr-num">{t('frame.reader.position', { n: at + 1, of: list.length })}</span>
              <button type="button" class="fr-iconbtn" aria-label={t('frame.reader.next')} disabled={!next} onClick={() => go(next)}><Icon name="next" /></button>
            </>
          )}
        </div>
        <div class="fr-toolbar fr-reader__tools">
          <button type="button" class={`fr-btn fr-btn--quiet ${aa ? 'is-on' : ''}`} aria-expanded={aa} aria-controls="fr-aa" onClick={() => setAa(!aa)}><span aria-hidden="true">{t('frame.reading.mark')}</span><span class="sy-visually-hidden">{t('frame.reading.aa')}</span></button>
          <FavoriteBar x={a} reader onFavorite={favorite} />
          <button type="button" class="fr-btn fr-btn--quiet" onClick={unread}><Icon name="unread" /><span class="fr-reader__label">{t('frame.reader.unread')}</span></button>
          <AddTaskButton item={{ key: a.key, title: a.title, section: 'articles', words }} short />
          <WriteAboutButton item={{ key: a.key, title: a.title }} within={() => textRef.current} short />
          {canTranslate() && html && <TranslateButton language={a.language} text={() => textRef.current} translated={translated} done={(from) => setTranslated({ from, html, key: a.key })} original={untranslate} />}
          {canSpeak && <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={listening} onClick={listen}><Icon name="speaker" /><span class="fr-reader__label">{listening ? t('frame.reader.stop') : t('frame.reader.listen')}</span></button>}
          {a.url && <a class="fr-btn fr-btn--quiet" href={a.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" /><span class="fr-reader__label">{t('frame.reader.open')}</span></a>}
        </div>
        <div class="fr-reader__progress" role="progressbar" aria-label={t('frame.reader.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shown / 10)}>
          <i style={{ width: `${shown / 10}%` }} />
        </div>
      </div>
      {aa && <AaPanel />}
      <header class="fr-reader__head">
        <p class="fr-reader__kind">{a.sourceName ?? t('frame.articles.yours')}</p>
        {inline
          ? <h2 class="fr-reader__title" id="fr-reader-title">{a.title}</h2>
          : <h1 class="fr-reader__title" id="fr-title" tabIndex={-1}>{a.title}</h1>}
        <p class="fr-reader__byline">
          {a.author && <span>{a.author}</span>}
          <time dateTime={new Date(a.publishedAt).toISOString()}>{exact(a.publishedAt)}</time>
          {m && <span>{t('frame.reader.minutes', { time: minutesWords(m) })}</span>}
          {a.alsoIn != null && <span>{t('frame.articles.alsoIn', { source: a.alsoIn || t('frame.articles.yours') })}</span>}
        </p>
      </header>
      {a.paywalled ? <p class="fr-reader__note">{t('frame.reader.paywall')}</p> : null}
      {fetching && <p class="fr-reader__note" role="status">{t('frame.reader.fetching')}</p>}
      {translated && (
        <p class="fr-reader__note" role="status">
          {t('frame.reader.translated', { language: languageName(translated) })}
          <button type="button" class="fr-link" onClick={untranslate}>{t('frame.reader.untranslate')}</button>
        </p>
      )}
      {/* Summarize, on the device, where the browser can (6.9): a long article in a few points, the whole of it below. */}
      {summarizable && (
        <Summary on={`${a.key}:${version}:${translated ? 'translated' : ''}`} context={`An article titled "${a.title}"${a.sourceName ? ` from ${a.sourceName}` : ''}`}
          text={() => articleText(textRef.current?.innerText ?? '')} cls="fr-reader" titleId={inline ? 'fr-reader-summary-title-inline' : 'fr-reader-summary-title'}
          words={{ button: t('frame.reader.summarize'), working: t('frame.thread.summarizing'), title: t('frame.reader.summaryTitle'), note: t('frame.reader.summaryNote') }} />
      )}
      <Body key={`${a.key}:${version}`} a={a} html={html} onDepth={onDepth} scroller={scroller} textRef={textRef} />
      {!html && !fetching && <p class="fr-reader__note">{t('frame.reader.noText')}</p>}
      <div class="fr-reader__foot">
        {/* The page wouldn't give its text: why, and the ways on, together, apart from the
            everyday actions below (design review, November 29). */}
        {failed && (
          <div class="fr-reader__note fr-reader__recover" role="status">
            <p>{t('frame.reader.failed')}</p>
            <div class="fr-toolbar">
              {a.url && <a class="fr-btn" href={a.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.reader.open')}</a>}
              {!a.fullContent && a.url && !fetching && <button type="button" class="fr-btn" onClick={fetchWhole}>{t('frame.reader.tryAgain')}</button>}
              {/* The Wayback Machine's copy, if it has one (6.8). */}
              {a.url && <ArchivedCopy url={a.url} />}
            </div>
          </div>
        )}
        <div class="fr-toolbar">
          {a.fullContent && original && <button type="button" class="fr-btn" onClick={() => showChoice('Full text')}>{t('frame.reader.showWhole')}</button>}
          {a.fullContent && !original && <button type="button" class="fr-btn" onClick={() => showChoice('Summary')}>{t('frame.reader.showOriginal')}</button>}
          {!a.fullContent && a.url && !fetching && !failed && <button type="button" class="fr-btn" onClick={fetchWhole}>{t('frame.reader.fetch')}</button>}
          {a.url && !failed && <a class="fr-btn" href={a.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.reader.open')}</a>}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={a.readAt ? unread : () => markReadNow(a)}>{a.readAt ? t('frame.reader.unread') : t('frame.articles.markRead')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={newNote}>{t('frame.moments.newNote')}</button>
          <details class="fr-menu fr-menu--up" ref={exportMenu}>
            <summary class="fr-btn fr-btn--quiet">{t('frame.reader.export')}</summary>
            <div class="fr-menu__body">
              <button type="button" class="fr-menu__item" onClick={() => save('md')}>{t('frame.reader.exportMd')}</button>
              <button type="button" class="fr-menu__item" onClick={() => save('txt')}>{t('frame.reader.exportTxt')}</button>
            </div>
          </details>
        </div>
        <ArticleMoments a={a} moments={moments} text={() => textRef.current} html={html} focusNote={focusNote} setFocusNote={setFocusNote} />
        {/* Where it's discussed (6.7), when Settings, Reading says to look. */}
        <Discussions url={a.url ?? null} />
        <Related itemKey={a.key} />
        {next && <a class="fr-btn fr-btn--primary fr-reader__next" href={href(articlePath(next))} onClick={(e) => { e.preventDefault(); go(next); }}>{t('frame.reader.nextArticle')}<Icon name="next" /></a>}
      </div>
    </article>
  );
}
