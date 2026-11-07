// The reader (docs/screens.md, "The reader"). Above the text, the title, feed, author,
// date and reading time, then what the item's type needs: an episode's player (the core's,
// 0.7.27) and its type's own part beside it (a transcript, from the module); the text,
// sanitized; then the original's link. Star, Read later (Listen later...), mark unread,
// delete, next and previous. Opening marks it read unless Reading settings say otherwise
// (0.7.7); opening an episode plays it when its type says so (Start playing immediately).

import { useEffect, useState, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t, num } from '@core/catalog.js';
import { navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { exact, when } from '@core/time.js';
import { setting } from '@core/settings.js';
import { imageProxyOn } from '@core/services.js';
import { proxyImage } from '@security/sanitize.js';
import { markRead, favorite, save, trashItems } from '@core/actions.js';
import { Icon } from '../components/Icon.jsx';
import { ItemText } from '../components/ItemText.jsx';
import { CategoryPicker, TagPicker } from '../components/Filing.jsx';
import { fileItem } from '@core/taxonomy.js';
import { setItemType } from '@core/feed-actions.js';
import { setSetting } from '@core/settings.js';
import { allModules, itemType, loadPart } from '@core/modules.js';
import { playable, opened } from '@core/player.js';
import { PlayerPanel } from '../components/Player.jsx';
import { setHandlers, keyFor } from '@core/shortcuts.js';
import { sanitizer$ } from '@core/clean.js';
import { nameOf } from '@core/shown.js';
import { library } from '@core/library.js';
import { wantsFullText } from '@core/full-text-wants.js';
import { downloadDialog, dataSaving } from '@core/offline.js';
import { KeepButton, OfflineStatus, useSavedImages } from '../components/Offline.jsx';

// On a phone the reader takes the whole screen and the list is hidden, so the reader is
// the screen's main content; beside the list it's complementary to it.
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 719px)') : null;
const phone = signal(!!narrow?.matches);
narrow?.addEventListener?.('change', (e) => { phone.value = e.matches; });
const role = () => (phone.value ? 'main' : 'complementary');
// The extractor loads only when an article is wanted.
const fullText = () => import('@core/full-text.js');


/**
 * The reading guide (0.8.16, Accessibility): a band across the text at the line the pointer
 * or finger is on, where it stays while scrolling. It draws two lines and covers nothing.
 */
function ReadingGuide() {
  const band = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => {
    const el = band.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    let y = box.clientHeight * 0.3;
    const place = () => el.style.setProperty('top', `${Math.round(box.scrollTop + y)}px`);
    const onMove = (/** @type {PointerEvent} */ e) => { y = e.clientY - box.getBoundingClientRect().top - el.offsetHeight / 2; place(); };
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerdown', onMove);
    box.addEventListener('scroll', place);
    place();
    return () => { box.removeEventListener('pointermove', onMove); box.removeEventListener('pointerdown', onMove); box.removeEventListener('scroll', place); };
  }, []);
  return <div ref={band} class="reading-guide" aria-hidden="true" />;
}

/** The item type's own part of the reader, loaded the first time one is shown. @param {{ item: any }} props */
function TypePart({ item }) {
  const loader = itemType(item.type)?.reader;
  const [Part, setPart] = useState(/** @type {any} */ (null));
  useEffect(() => {
    let alive = true;
    setPart(null);
    loadPart(loader).then((p) => { if (alive) setPart(() => p); });
    return () => { alive = false; };
  }, [loader]);
  return Part ? <Part item={item} /> : null;
}

/**
 * @param {{ itemKey: string, listHref: string, neighbors?: { prev: string | null, next: string | null }, onClose?: () => void }} props
 */
export function Reader({ itemKey, listHref, neighbors = { prev: null, next: null }, onClose }) {
  const q = useQuery('items.one', { key: itemKey });
  const item = /** @type {any} */ (q.result.value);
  // What's kept of it on this device (0.3.2): its saved images show from the device.
  const copies = useQuery('offline.forItem', { key: itemKey });
  const offlineRows = /** @type {any[]} */ (copies.result.value ?? []);
  const saved = useSavedImages(offlineRows);
  const markOnOpen = setting('mark_read_on_open') !== false;
  useEffect(() => {
    if (item && item.unread && markOnOpen) markRead([item.key], true);
  }, [item?.key, item?.unread, markOnOpen]);
  // An episode opened by a tap or a key plays at once if its type says so (3.5.3).
  useEffect(() => { if (item && playable(item)) opened(item); }, [item?.key]);
  const sameTab = setting('links_same_tab') === true;
  // The shortcuts while an item is open (core/shortcuts.js).
  useEffect(() => setHandlers({
    next: () => { if (neighbors.next) navigate(`${listHref}/${encodeURIComponent(neighbors.next)}`); },
    previous: () => { if (neighbors.prev) navigate(`${listHref}/${encodeURIComponent(neighbors.prev)}`); },
    close: () => navigate(listHref),
    toggleRead: () => { if (item) markRead([item.key], !item.read); },
    star: () => { if (item) favorite(item.key, !item.favorite); },
    later: () => { if (item) save(item.key, !item.saved); },
    original: () => { if (item?.url) { if (sameTab) location.assign(item.url); else open(item.url, '_blank', 'noopener'); } },
    delete: async () => { if (item) { await trashItems([item.key]); navigate(listHref); } },
  }), [neighbors.next, neighbors.prev, listHref, item?.key, item?.read, item?.favorite, item?.saved, item?.url, sameTab]);
  // The reader's width (0.7.3): dragged on its left edge, remembered on this device; double-click resets.
  const width = Number(setting('reader_width')) || 0;
  const drag = useRef(/** @type {{ x: number, w: number } | null} */ (null));
  const onEdgeDown = (/** @type {PointerEvent} */ e) => { const el = /** @type {HTMLElement} */ (e.currentTarget).parentElement; if (!el) return; drag.current = { x: e.clientX, w: el.getBoundingClientRect().width }; /** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId); };
  const onEdgeMove = (/** @type {PointerEvent} */ e) => { if (!drag.current) return; const w = Math.max(360, Math.min(innerWidth - 400, drag.current.w + (drag.current.x - e.clientX))); setSetting('reader_width', Math.round(w)); };
  const onEdgeUp = () => { drag.current = null; };
  // Focus mode (0.8.8): nothing but the text.
  const focus = setting('focus_mode') === true;
  const [notes, setNotes] = useState(/** @type {string | null} */ (null));
  useEffect(() => { setNotes(null); setArticle('auto'); }, [itemKey]);
  // Whole articles (1.1.2): on their own when the feed or the setting says so, or on the button.
  const [article, setArticle] = useState(/** @type {'auto' | 'fetching' | 'failed' | 'summary'} */ ('auto'));
  const [fullTextSetting, minWords] = [setting('full_text'), setting('full_text_min_words')];
  useEffect(() => {
    if (!item || article !== 'auto' || itemType(item.type)?.ownText || !wantsFullText({ feedFullText: item.feedFullText, words: item.words, fullContent: item.fullContent, url: item.url })) return;
    setArticle('fetching');
    fullText().then((m) => m.fetchFullText({ key: item.key, url: item.url })).then((words) => setArticle(words ? 'auto' : 'failed'));
  }, [item?.key, item?.fullContent, fullTextSetting, minWords]);
  const getArticle = async () => { if (!item?.url) return; setArticle('fetching'); const words = await (await fullText()).fetchFullText({ key: item.key, url: item.url }); setArticle(words ? 'auto' : 'failed'); };

  if (q.error.value) return <section class="frame__reader reader" role={role()} aria-label={t('reader.label')}><p class="body reader__pad">{q.error.value}</p></section>;
  if (!item) return <section class="frame__reader reader" role={role()} aria-label={t('reader.label')} aria-busy="true" />;
  const minutes = setting('reading_time') !== false && item.words ? Math.max(1, Math.round(item.words / (Number(setting('reading_speed')) || 230))) : 0;
  const exactDates = setting('dates') === 'exact';
  const html = article === 'summary' ? (item.content ?? item.summary) : (item.fullContent ?? item.content ?? item.summary);
  const type = String(item.feedType ?? 'Blogs').toLowerCase();
  const laterKey = itemType(item.type)?.later ?? 'items.readLater';
  const proxy = imageProxyOn();
  // A post shows its own words, with its thread (2.1.1): the title is its words' start.
  const ownText = itemType(item.type)?.ownText === true;
  return (
    // An aside named by the item's title, as while it loads: the reader sits beside the list's
    // main landmark, and content outside every landmark is skipped by landmark navigation.
    <section class={`frame__reader reader${focus ? ' reader--focus' : ''}`} role={role()} aria-labelledby="reader-title" data-type={type} style={width ? `width:${width}px` : undefined}>
      <div class="reader__edge" role="separator" aria-orientation="vertical" aria-label={t('reader.resize')} title={t('reader.resize')} onPointerDown={onEdgeDown} onPointerMove={onEdgeMove} onPointerUp={onEdgeUp} onPointerCancel={onEdgeUp} onDblClick={() => setSetting('reader_width', 0)} />
      <div class="toolbar reader__bar">
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.back')} onClick={() => (onClose ? onClose() : navigate(listHref))}><Icon name="back" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.previous')} aria-keyshortcuts={keyFor('previous')} disabled={!neighbors.prev} onClick={() => neighbors.prev && navigate(`${listHref}/${encodeURIComponent(neighbors.prev)}`)}><Icon name="up" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.next')} aria-keyshortcuts={keyFor('next')} disabled={!neighbors.next} onClick={() => neighbors.next && navigate(`${listHref}/${encodeURIComponent(neighbors.next)}`)}><Icon name="down" /></button>
        <span class="toolbar__gap" />
        <button class="sy-star sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={item.favorite ? 'true' : 'false'} aria-label={t('items.column.favorite')} aria-keyshortcuts={keyFor('star')} onClick={() => favorite(item.key, !item.favorite)}><Icon name="star" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={item.saved ? 'true' : 'false'} aria-label={t(laterKey)} aria-keyshortcuts={keyFor('later')} onClick={() => save(item.key, !item.saved)}><Icon name="bookmark" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={item.read ? t('reader.markUnread') : t('reader.markRead')} aria-keyshortcuts={keyFor('toggleRead')} onClick={() => markRead([item.key], !item.read)}><Icon name={item.read ? 'inbox' : 'check'} /></button>
        <KeepButton item={item} />
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-haspopup="dialog" aria-label={t('reader.download')} title={t('reader.download')} onClick={() => { downloadDialog.value = { key: item.key }; }}><Icon name="download" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.delete')} aria-keyshortcuts={keyFor('delete')} onClick={async () => { await trashItems([item.key]); navigate(listHref); }}><Icon name="trash" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={focus ? 'true' : 'false'} aria-label={t('reader.focus')} title={t('reader.focus')} onClick={() => setSetting('focus_mode', !focus)}><Icon name="filter" /></button>
      </div>
      <div class="reader__scroll">
        {setting('reading_guide') === true && <ReadingGuide />}
        <header class="reader__head">
          <div class="meta reader__feed">
            <Icon name={`type-${type}`} label={t(`type.${item.type}`)} />
            {item.feedKey ? <a href={`/feeds/${encodeURIComponent(item.feedKey)}`}>{item.feedName}</a> : <span>{t('reader.noFeed')}</span>}
          </div>
          <h1 class={`screen-title reader__title${ownText ? ' sy-visually-hidden' : ''}`} id="reader-title">{nameOf(item)}</h1>
          <p class="meta reader__byline">
            {item.author && <span>{item.author}</span>}
            <time dateTime={new Date(item.publishedAt).toISOString()} title={exact(item.publishedAt)}>{exactDates ? exact(item.publishedAt) : when(item.publishedAt)}</time>
            {minutes > 0 && <span>{t('reader.minutes', { n: minutes })}</span>}
            {item.trackers > 0 && <span class="muted">{t('reader.trackers', { n: item.trackers })}</span>}
          </p>
          <OfflineStatus rows={offlineRows} itemKey={item.key} />
          <div class="reader__filing">
            <CategoryPicker id="reader-filing" value={item.categoryKey ?? null} onChange={(key) => fileItem(item.key, key)} compact />
            <TagPicker itemKey={item.key} />
            <label class="caption muted reader__type">{t('reader.itemType')}
              <span class="sy-select"><select class="body" value={item.type} onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setItemType(item.key, v === (item.feedType ? (allModules().flatMap((m) => m.feedTypes).find((f) => f.type === item.feedType)?.itemType ?? 'Article') : 'Article') ? null : v); }}>
                {allModules().flatMap((m) => m.itemTypes).map((it) => <option key={it.type} value={it.type}>{t(`type.${it.type}`)}</option>)}
              </select><Icon name="down" /></span>
            </label>
          </div>
        </header>
        {playable(item) && <PlayerPanel item={item} />}
        <TypePart item={item} />
        {item.imageUrl && !itemType(item.type)?.ownImage && !/<img/i.test(html ?? '') && <img class="reader__image" src={saved.get(item.imageUrl) ?? (proxy ? proxyImage('')(item.imageUrl) : item.imageUrl)} alt="" loading="lazy" referrerpolicy="no-referrer" />}
        {!ownText && <ItemText html={html} base={item.url} proxy={proxy} saved={saved} smaller={dataSaving.value} class="reader__text item-text" />}
        {!html && !ownText && <p class="body reader__pad muted">{t('reader.noText')}</p>}
        <section class="reader__notes">
          <label class="label" for="reader-notes">{t('reader.notes')}</label>
          <textarea id="reader-notes" class="sy-input body add__textarea" rows={3} value={notes ?? (item.notes ? String(item.notes).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '') : '')} placeholder={t('reader.notes.placeholder')}
            onInput={(e) => setNotes(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)}
            onChange={() => { if (notes !== null) library.change([{ o: 'set', t: 'Items', k: item.key, v: { 'ItemBodies.Notes': notes.trim() ? String(sanitizer$().note(notes.trim().replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c).replace(/\n/g, '<br>')).html) : null } }]); }} />
        </section>
        <footer class="reader__foot">
          {item.url && !item.fullContent && !ownText && article !== 'fetching' && <button class="sy-btn label" type="button" onClick={getArticle}><Icon name="download" />{t('reader.fullArticle')}</button>}
          {article === 'fetching' && <span class="meta muted" role="status">{t('reader.fetchingArticle')}</span>}
          {article === 'failed' && <span class="meta muted" role="status">{t('reader.fullArticleFailed')}</span>}
          {item.fullContent && <button class="sy-btn sy-btn--quiet label" type="button" aria-pressed={article === 'summary' ? 'true' : 'false'} onClick={() => setArticle(article === 'summary' ? 'auto' : 'summary')}>{article === 'summary' ? t('reader.fullArticle') : t('reader.showSummary')}</button>}
          {item.url && <a class="sy-btn label" href={item.url} target={sameTab ? undefined : '_blank'} rel="noopener noreferrer">{t('reader.openOriginal')}</a>}
          {item.commentsUrl && <a class="sy-btn sy-btn--quiet label" href={item.commentsUrl} target={sameTab ? undefined : '_blank'} rel="noopener noreferrer">{t('reader.comments')}</a>}
          {item.url && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => navigator.clipboard?.writeText(item.url)}>{t('reader.copyLink')}</button>}
          {item.words > 0 && <span class="meta muted">{t('reader.words', { n: num(item.words) })}</span>}
        </footer>
      </div>
    </section>
  );
}
