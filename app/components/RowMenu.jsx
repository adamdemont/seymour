// A row's menu (0.7.14), from right-click or long-press: open, mark read or unread,
// star, save, keep offline or remove the offline copy (0.3.2, 0.3.10), move to the Trash.
// Swipes on phones (0.7.15) live in ItemRow and do what the Reading settings say.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate } from '@core/router.js';
import { markRead, favorite, save, trashItems } from '@core/actions.js';
import { offlineState, keepWithRoom, removeCopies } from '@core/offline.js';
import { library } from '@core/library.js';
import { Icon } from './Icon.jsx';

/** @param {{ row: any, href: string, at: { x: number, y: number }, onClose: () => void }} props */
export function RowMenu({ row, href, at, onClose }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') onClose(); };
    const onDown = (/** @type {Event} */ e) => { if (box.current && !box.current.contains(/** @type {Node} */ (e.target))) onClose(); };
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onDown, true);
    box.current?.querySelector('button')?.focus();
    return () => { removeEventListener('keydown', onKey); removeEventListener('pointerdown', onDown, true); };
  }, []);
  const x = Math.min(at.x, innerWidth - 250);
  const y = Math.min(at.y, innerHeight - 280);
  const item = (/** @type {string} */ icon, /** @type {string} */ label, /** @type {() => unknown} */ run) => (
    <button class="sy-menu__item body" type="button" role="menuitem" onClick={() => { onClose(); run(); }}><Icon name={icon} /><span class="sy-menu__label">{label}</span></button>
  );
  return (
    <div ref={box} class="sy-menu rowmenu" role="menu" aria-label={row.name} style={`left:${x}px;top:${y}px`}>
      {item('inbox', t('shortcuts.open'), () => navigate(href))}
      {item('check', row.read ? t('reader.markUnread') : t('reader.markRead'), () => markRead([row.key], !row.read))}
      {item('star', row.favorite ? t('rowmenu.unstar') : t('shortcuts.star'), () => favorite(row.key, !row.favorite))}
      {item('bookmark', row.saved ? t('rowmenu.unsave') : t('shortcuts.later'), () => save(row.key, !row.saved))}
      {offlineState(row.key) ? item('offline', t('offline.removeCopy'), () => removeCopies([row.key])) : item('offline', t('offline.keep'), async () => keepWithRoom(await library.query('items.one', { key: row.key })))}
      <div class="sy-menu__sep" />
      {item('trash', t('reader.delete'), () => trashItems([row.key]))}
    </div>
  );
}
