// One item in the Table layout (the design system's ItemRow): the category's color
// thread, the unread dot, the type's icon, title, feed and date, and the favorite star.

import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { when, exact } from '@core/time.js';
import { navigate } from '@core/router.js';
import { setting } from '@core/settings.js';
import { favorite } from '@core/actions.js';

/** @param {{ row: any, selected?: boolean, href: string, color?: string | null }} props */
export function ItemRow({ row, selected = false, href, color: given }) {
  const type = String(row.feedType ?? 'Blogs').toLowerCase();
  const thread = given ?? row.categoryColor;
  const color = thread ? { '--uc': thread } : undefined;
  const exactDates = setting('dates') === 'exact';
  const open = (/** @type {MouseEvent} */ e) => {
    if (e.target instanceof Element && e.target.closest('button, a')) return;
    navigate(href);
  };
  return (
    <tr class={`sy-row${row.unread ? ' is-unread' : ''}`} data-type={type} aria-selected={selected ? 'true' : 'false'} onClick={open}>
      <td class="sy-row__lead">
        <span>
          <span class="sy-thread" style={color} />
          <span class="sy-unread" role="img" aria-label={row.unread ? t('items.unreadMark') : t('items.readMark')} />
          <Icon name={`type-${type}`} label={t(`type.${row.type}`)} />
        </span>
      </td>
      <td class="sy-row__title item-title"><a href={href} class="items__link">{row.name}</a></td>
      <td class="sy-row__feed meta">{row.feedName ?? ''}</td>
      <td class="sy-row__date meta sy-num" title={exact(row.publishedAt)}>{exactDates ? exact(row.publishedAt) : when(row.publishedAt)}</td>
      <td class="items__star">
        <button class="sy-star" type="button" aria-pressed={row.favorite ? 'true' : 'false'} aria-label={t('items.column.favorite')} onClick={() => favorite(row.key, !row.favorite)}><Icon name="star" /></button>
      </td>
    </tr>
  );
}
