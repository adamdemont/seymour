// One item in the Table layout (the design system's ItemRow): the category's color
// thread, the unread dot, the type's icon, title, feed and date, and the favorite star.
// An episode shows its length, and a resume marker once it's part-played (0.7.27); an item
// kept offline, the offline badge, or its download's progress (0.3.5). A video shows its
// thumbnail, and a label when it's a Short, a live stream or a premiere (3.10.1, 3.10.6);
// a Ctrl, Cmd or Shift-click opens it where its type says (a video on YouTube, 3.10.5).

import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { when, exact } from '@core/time.js';
import { navigate } from '@core/router.js';
import { setting } from '@core/settings.js';
import { imageProxyOn } from '@core/services.js';
import { favorite, markRead, save } from '@core/actions.js';
import { useRef, useState } from 'preact/hooks';
import { RowMenu } from './RowMenu.jsx';
import { ResumeMarker } from './Player.jsx';
import { length } from '@core/playback.js';
import { OfflineBadge } from './Offline.jsx';
import { itemType } from '@core/modules.js';
import { nameOf, imageOf } from '@core/shown.js';
import { proxyImage } from '@security/sanitize.js';

/**
 * A Ctrl, Cmd or Shift-click on an item opens it where its type says instead of in a new
 * Seymour tab (a video's page on YouTube, 3.10.5). True when it did.
 * @param {MouseEvent} e
 * @param {any} row
 */
export function openElsewhere(e, row) {
  if (!(e.ctrlKey || e.metaKey || e.shiftKey)) return false;
  const to = itemType(row.type)?.external?.(row);
  if (!to) return false;
  e.preventDefault();
  e.stopPropagation();
  open(to, '_blank', 'noopener,noreferrer');
  return true;
}

const SWIPE_PX = 72;
const HOLD_MS = 500;

/** @param {{ row: any, selected?: boolean, href: string, color?: string | null, picked?: boolean, onPick?: () => void, picking?: boolean, columns?: { feed?: boolean, date?: boolean, length?: boolean } }} props */
export function ItemRow({ row, selected = false, href, color: given, picked = false, onPick, picking = false, columns = { feed: true, date: true, length: false } }) {
  const speed = Number(setting('reading_speed')) || 230;
  const type = String(row.feedType ?? 'Blogs').toLowerCase();
  const thread = given ?? row.categoryColor;
  const color = thread ? { '--uc': thread } : undefined;
  const exactDates = setting('dates') === 'exact';
  const go = (/** @type {MouseEvent} */ e) => {
    if (e.target instanceof Element && e.target.closest('button, a')) return;
    if (swiped.current) { swiped.current = false; return; }
    if (openElsewhere(e, row)) return;
    navigate(href);
  };
  const plug = itemType(row.type);
  const picture = plug?.thumbnails && setting('show_images') !== false ? imageOf(row) : null;
  // An alert's severity as a band, and faded once it's ended (4.6.1, 5.5.1).
  const band = plug?.bandSetting && setting(plug.bandSetting) !== false && row.severity ? String(row.severity).toLowerCase() : undefined;
  const ended = plug?.timed && row.endTime && row.endTime <= Date.now() ? 'true' : undefined;
  // The row's menu (0.7.14) and swipes (0.7.15).
  const [menu, setMenu] = useState(/** @type {{ x: number, y: number } | null} */ (null));
  const [offset, setOffset] = useState(0);
  const touch = useRef(/** @type {{ x: number, y: number, t: number, timer: ReturnType<typeof setTimeout> | null } | null} */ (null));
  const swiped = useRef(false);
  const swipeLeft = String(setting('swipe_left') ?? 'read');
  const swipeRight = String(setting('swipe_right') ?? 'save');
  const act = (/** @type {string} */ what) => {
    if (what === 'read') markRead([row.key], !!row.unread);
    else if (what === 'star') favorite(row.key, !row.favorite);
    else if (what === 'save') save(row.key, !row.saved);
  };
  const onPointerDown = (/** @type {PointerEvent} */ e) => {
    if (e.pointerType === 'mouse' || (e.target instanceof Element && e.target.closest('button, a, input'))) return;
    const timer = setTimeout(() => { touch.current = null; setMenu({ x: e.clientX, y: e.clientY }); }, HOLD_MS);
    touch.current = { x: e.clientX, y: e.clientY, t: Date.now(), timer };
  };
  const onPointerMove = (/** @type {PointerEvent} */ e) => {
    const s = touch.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) { if (s.timer) { clearTimeout(s.timer); s.timer = null; } }
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) setOffset(Math.max(-120, Math.min(120, dx)));
  };
  const onPointerEnd = (/** @type {PointerEvent} */ e) => {
    const s = touch.current;
    if (!s) return;
    if (s.timer) clearTimeout(s.timer);
    touch.current = null;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) >= SWIPE_PX) { swiped.current = true; act(dx < 0 ? swipeLeft : swipeRight); }
    else if (Math.abs(dx) > 8) swiped.current = true;
    setOffset(0);
  };
  return (
    <tr class={`sy-row${row.unread ? ' is-unread' : ''}${picked ? ' is-picked' : ''}${row.mark === 'Watched' ? ' is-watched' : ''}${offset ? ' is-swiping' : ''}`} data-type={type} data-severity={band} data-ended={ended} aria-selected={selected ? 'true' : 'false'} onClick={go}
      onContextMenu={(e) => { if (e.target instanceof Element && e.target.closest('button, a, input')) return; e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
      style={offset ? `transform:translateX(${offset}px)` : undefined} data-swipe={offset < 0 ? swipeLeft : offset > 0 ? swipeRight : undefined}>
      {onPick && (
        <td class={`items__pick${picking ? ' is-picking' : ''}`}>
          <label class="sy-check" onClick={(e) => e.stopPropagation()}>
            <input type="checkbox" aria-label={t('bulk.pick', { name: row.name })} checked={picked} onChange={onPick} />
            <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>
          </label>
        </td>
      )}
      <td class="sy-row__lead">
        <span>
          <span class="sy-thread" style={color} />
          <span class="sy-unread" role="img" aria-label={row.unread ? t('items.unreadMark') : t('items.readMark')} />
          <Icon name={`type-${type}`} label={t(`type.${row.type}`)} />
        </span>
      </td>
      <td class="sy-row__title item-title">{picture && <img class="sy-row__thumb" src={imageProxyOn() ? proxyImage('')(picture) : picture} alt="" width="64" height="36" loading="lazy" referrerpolicy="no-referrer" />}<a href={href} class="items__link" onClick={(e) => openElsewhere(e, row)}>{nameOf(row)}</a>{row.videoKind && <span class="caption video-kind">{t(`items.videoKind.${row.videoKind}`)}</span>}{row.sources && <span class="caption muted sy-row__sources" title={row.sources.join(', ')}> {t('items.sources', { n: row.sources.length })}</span>}
        {row.duration && !columns.length ? <span class="caption muted sy-row__length sy-num">{length(row.duration)}</span> : null}
        <ResumeMarker position={row.position} duration={row.duration} /><OfflineBadge itemKey={row.key} /></td>
      {columns.feed !== false && <td class="sy-row__feed meta">{row.feedName ?? ''}</td>}
      {columns.date !== false && <td class="sy-row__date meta sy-num" title={exact(row.publishedAt)}>{exactDates ? exact(row.publishedAt) : when(row.publishedAt)}</td>}
      {columns.length && <td class="sy-row__date meta sy-num">{row.duration > 0 ? length(row.duration) : row.words ? t('reader.minutes', { n: Math.max(1, Math.round(row.words / speed)) }) : ''}</td>}
      <td class="items__star">
        <button class="sy-star" type="button" aria-pressed={row.favorite ? 'true' : 'false'} aria-label={t('items.column.favorite')} onClick={() => favorite(row.key, !row.favorite)}><Icon name="star" /></button>
        {menu && <RowMenu row={row} href={href} at={menu} onClose={() => setMenu(null)} />}
      </td>
    </tr>
  );
}
