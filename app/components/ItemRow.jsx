// One item in the Table layout (the design system's ItemRow): the category's color
// thread, the unread dot, the type's icon, title, feed and date, and the favorite star.

import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { when } from '@core/time.js';

/** @param {{ row: any, selected?: boolean, onOpen?: (key: string) => void }} props */
export function ItemRow({ row, selected = false, onOpen }) {
  const type = String(row.feedType ?? 'Blogs').toLowerCase();
  const color = row.categoryColor ? { '--uc': row.categoryColor } : undefined;
  return (
    <tr class={`sy-row${row.unread ? ' is-unread' : ''}`} data-type={type} aria-selected={selected ? 'true' : 'false'} onClick={() => onOpen?.(row.key)}>
      <td class="sy-row__lead">
        <span>
          <span class="sy-thread" style={color} />
          <span class="sy-unread" role="img" aria-label={row.unread ? t('items.unreadMark') : t('items.readMark')} />
          <Icon name={`type-${type}`} label={t(`type.${row.type}`)} />
        </span>
      </td>
      <td class="sy-row__title item-title"><a href={`/item/${encodeURIComponent(row.key)}`} class="items__link">{row.name}</a></td>
      <td class="sy-row__feed meta">{row.feedName ?? ''}</td>
      <td class="sy-row__date meta sy-num">{when(row.publishedAt)}</td>
      <td class="items__star">
        <button class="sy-star" type="button" aria-pressed={row.favorite ? 'true' : 'false'} aria-label={t('items.column.favorite')}><Icon name="star" /></button>
      </td>
    </tr>
  );
}
