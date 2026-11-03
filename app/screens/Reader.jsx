// The reader (docs/screens.md, "The reader"): an Article in v0.1. Above the text, the
// title, feed, author, date and reading time; the text, sanitized; then the original's
// link. Star, Read later, mark unread, delete, next and previous. Opening marks it read
// unless Reading settings say otherwise (0.7.7).

import { useEffect } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { exact, when } from '@core/time.js';
import { setting } from '@core/settings.js';
import { markRead, favorite, save, trashItems } from '@core/actions.js';
import { Icon } from '../components/Icon.jsx';
import { ItemText } from '../components/ItemText.jsx';
import { CategoryPicker, TagPicker } from '../components/Filing.jsx';
import { fileItem } from '@core/taxonomy.js';
import { setItemType } from '@core/feed-actions.js';
import { allModules } from '@core/modules.js';

const WORDS_PER_MINUTE = 230;

/**
 * @param {{ itemKey: string, listHref: string, neighbors?: { prev: string | null, next: string | null }, onClose?: () => void }} props
 */
export function Reader({ itemKey, listHref, neighbors = { prev: null, next: null }, onClose }) {
  const q = useQuery('items.one', { key: itemKey });
  const item = /** @type {any} */ (q.result.value);
  const markOnOpen = setting('mark_read_on_open') !== false;
  useEffect(() => {
    if (item && item.unread && markOnOpen) markRead([item.key], true);
  }, [item?.key, item?.unread, markOnOpen]);
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'j' && neighbors.next) navigate(`${listHref}/${encodeURIComponent(neighbors.next)}`);
      else if (e.key === 'k' && neighbors.prev) navigate(`${listHref}/${encodeURIComponent(neighbors.prev)}`);
      else if (e.key === 'Escape') navigate(listHref);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [neighbors.next, neighbors.prev, listHref]);

  if (q.error.value) return <aside class="frame__reader reader"><p class="body reader__pad">{q.error.value}</p></aside>;
  if (!item) return <aside class="frame__reader reader" aria-busy="true" />;
  const minutes = item.words ? Math.max(1, Math.round(item.words / WORDS_PER_MINUTE)) : 0;
  const exactDates = setting('dates') === 'exact';
  const html = item.fullContent ?? item.content ?? item.summary;
  const sameTab = setting('links_same_tab') === true;
  const type = String(item.feedType ?? 'Blogs').toLowerCase();
  const proxy = setting('image_proxy') !== false;
  return (
    <article class="frame__reader reader" aria-labelledby="reader-title" data-type={type}>
      <div class="toolbar reader__bar">
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.back')} onClick={() => (onClose ? onClose() : navigate(listHref))}><Icon name="back" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.previous')} disabled={!neighbors.prev} onClick={() => neighbors.prev && navigate(`${listHref}/${encodeURIComponent(neighbors.prev)}`)}><Icon name="up" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.next')} disabled={!neighbors.next} onClick={() => neighbors.next && navigate(`${listHref}/${encodeURIComponent(neighbors.next)}`)}><Icon name="down" /></button>
        <span class="toolbar__gap" />
        <button class="sy-star sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={item.favorite ? 'true' : 'false'} aria-label={t('items.column.favorite')} title={t('items.column.favorite')} onClick={() => favorite(item.key, !item.favorite)}><Icon name="star" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={item.saved ? 'true' : 'false'} aria-label={t('items.readLater')} title={t('items.readLater')} onClick={() => save(item.key, !item.saved)}><Icon name="bookmark" /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={item.read ? t('reader.markUnread') : t('reader.markRead')} title={item.read ? t('reader.markUnread') : t('reader.markRead')} onClick={() => markRead([item.key], !item.read)}><Icon name={item.read ? 'inbox' : 'check'} /></button>
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('reader.delete')} title={t('reader.delete')} onClick={async () => { await trashItems([item.key]); navigate(listHref); }}><Icon name="trash" /></button>
      </div>
      <div class="reader__scroll">
        <header class="reader__head">
          <div class="meta reader__feed">
            <Icon name={`type-${type}`} label={t(`type.${item.type}`)} />
            {item.feedKey ? <a href={`/feeds/${encodeURIComponent(item.feedKey)}`}>{item.feedName}</a> : <span>{t('reader.noFeed')}</span>}
          </div>
          <h1 class="screen-title reader__title" id="reader-title">{item.name}</h1>
          <p class="meta reader__byline">
            {item.author && <span>{item.author}</span>}
            <time dateTime={new Date(item.publishedAt).toISOString()} title={exact(item.publishedAt)}>{exactDates ? exact(item.publishedAt) : when(item.publishedAt)}</time>
            {minutes > 0 && <span>{t('reader.minutes', { n: minutes })}</span>}
            {item.trackers > 0 && <span class="muted">{t('reader.trackers', { n: item.trackers })}</span>}
          </p>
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
        {item.imageUrl && !/<img/i.test(html ?? '') && <img class="reader__image" src={item.imageUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />}
        <ItemText html={html} base={item.url} proxy={proxy} class="reader__text item-text" />
        {!html && <p class="body reader__pad muted">{t('reader.noText')}</p>}
        <footer class="reader__foot">
          {item.url && <a class="sy-btn label" href={item.url} target={sameTab ? undefined : '_blank'} rel="noopener noreferrer">{t('reader.openOriginal')}</a>}
          {item.commentsUrl && <a class="sy-btn sy-btn--quiet label" href={item.commentsUrl} target={sameTab ? undefined : '_blank'} rel="noopener noreferrer">{t('reader.comments')}</a>}
          {item.url && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => navigator.clipboard?.writeText(item.url)}>{t('reader.copyLink')}</button>}
          {item.words > 0 && <span class="meta muted">{t('reader.words', { n: num(item.words) })}</span>}
        </footer>
      </div>
    </article>
  );
}
