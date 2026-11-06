// An item in the Cards and Magazine layouts (0.7.1): the image when there is one and
// images are on, the title, a snippet when summaries are on, feed, date, reading time. A
// video's thumbnail and title are DeArrow's when it has better ones (3.10.8), with its
// kind's label (3.10.6); a Ctrl, Cmd or Shift-click opens it on YouTube (3.10.5).

import { t } from '@core/catalog.js';
import { navigate } from '@core/router.js';
import { when, exact } from '@core/time.js';
import { setting } from '@core/settings.js';
import { imageProxyOn } from '@core/services.js';
import { proxyImage } from '@security/sanitize.js';
import { favorite } from '@core/actions.js';
import { Icon } from './Icon.jsx';
import { ResumeMarker } from './Player.jsx';
import { length } from '@core/playback.js';
import { OfflineBadge } from './Offline.jsx';
import { openElsewhere } from './ItemRow.jsx';
import { nameOf, imageOf } from '@core/shown.js';
import { itemType } from '@core/modules.js';

/** The words of a snippet, with its markup and entities gone. @param {string | null} html */
function text(html) {
  if (!html) return '';
  const tag = new RegExp('<[^>]+>', 'g');
  return html.replace(tag, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

/** @param {{ row: any, href: string, color?: string | null, magazine?: boolean, gallery?: boolean, selected?: boolean }} props */
export function ItemCard({ row, href, color, magazine = false, gallery = false, selected = false }) {
  const images = setting('show_images') !== false;
  const summaries = setting('show_summaries') !== false;
  const speed = Number(setting('reading_speed')) || 230;
  const minutes = setting('reading_time') !== false && row.words ? Math.max(1, Math.round(row.words / speed)) : 0;
  const exactDates = setting('dates') === 'exact';
  const type = String(row.feedType ?? 'Blogs').toLowerCase();
  // A type can say how much of its summary a card shows (a paper's abstract, 6.1.1).
  const plug = itemType(row.type);
  const shapeSetting = plug?.snippetSetting;
  // An alert's severity as a band, and faded once it's ended (4.6.1, 5.5.1).
  const band = plug?.bandSetting && setting(plug.bandSetting) !== false && row.severity ? String(row.severity).toLowerCase() : undefined;
  const ended = plug?.timed && row.endTime && row.endTime <= Date.now() ? 'true' : undefined;
  const shape = shapeSetting ? String(setting(shapeSetting) ?? '') : null;
  const snippet = summaries && shape !== 'hidden' ? text(row.snippet).slice(0, shape ? 600 : magazine ? 260 : 140) : '';
  const picture = images ? imageOf(row) : null;
  // The gallery (2.3.1): the picture alone, its title for screen readers and on hover.
  if (gallery) {
    return (
      <article class={`card card--tile${row.unread ? ' is-unread' : ''}${selected ? ' is-selected' : ''}`} data-type={type} aria-current={selected ? 'true' : undefined} onClick={(e) => { if (e.target instanceof Element && e.target.closest('button, a')) return; if (openElsewhere(e, row)) return; navigate(href); }}>
        <a class="items__link card__tileLink" href={href} title={nameOf(row)} onClick={(e) => openElsewhere(e, row)}>
          {picture ? <img class="card__tileImage" src={imageProxyOn() ? proxyImage('')(picture) : picture} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <span class="card__tileImage card__tileImage--none" />}
          <span class="sy-visually-hidden">{nameOf(row)}</span>
        </a>
        <span class="sy-unread" role="img" aria-label={row.unread ? t('items.unreadMark') : t('items.readMark')} />
      </article>
    );
  }
  return (
    <article class={`card${magazine ? ' card--magazine' : ''}${row.unread ? ' is-unread' : ''}${selected ? ' is-selected' : ''}`} data-type={type} data-severity={band} data-ended={ended} aria-current={selected ? 'true' : undefined} onClick={(e) => { if (e.target instanceof Element && e.target.closest('button, a')) return; if (openElsewhere(e, row)) return; navigate(href); }}>
      {picture && <img class="card__image" src={imageProxyOn() ? proxyImage('')(picture) : picture} alt="" loading="lazy" referrerpolicy="no-referrer" />}
      <div class="card__body">
        <div class="card__meta meta">
          {color && <span class="sy-thread" style={`--uc:${color}`} />}
          <span class="sy-unread" role="img" aria-label={row.unread ? t('items.unreadMark') : t('items.readMark')} />
          <Icon name={`type-${type}`} label={t(`type.${row.type}`)} />
          <span class="card__feed">{row.feedName ?? t('reader.noFeed')}</span>
        </div>
        <h2 class="item-title card__title"><a class="items__link" href={href} onClick={(e) => openElsewhere(e, row)}>{nameOf(row)}</a></h2>
        {snippet && <p class={`body card__snippet${shape === 'two' || shape === 'whole' ? ` card__snippet--${shape}` : ''}`}>{snippet}</p>}
        <div class="card__foot meta">
          <time dateTime={new Date(row.publishedAt).toISOString()} title={exact(row.publishedAt)}>{exactDates ? exact(row.publishedAt) : when(row.publishedAt)}</time>
          {row.duration > 0 ? <span class="sy-num">{length(row.duration)}</span> : minutes > 0 && <span>{t('reader.minutes', { n: minutes })}</span>}
          {row.videoKind && <span class="caption video-kind">{t(`items.videoKind.${row.videoKind}`)}</span>}
          <ResumeMarker position={row.position} duration={row.duration} />
          <OfflineBadge itemKey={row.key} />
          <span class="toolbar__gap" />
          <button class="sy-star" type="button" aria-pressed={row.favorite ? 'true' : 'false'} aria-label={t('items.column.favorite')} onClick={() => favorite(row.key, !row.favorite)}><Icon name="star" /></button>
        </div>
      </div>
    </article>
  );
}
