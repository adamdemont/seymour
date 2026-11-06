// One post as the timeline and the reader show it (2.1.1): who boosted it, its author with
// their handle and when, whom it replies to, its content warning folded until opened
// (Keep content warnings folded until opened), its words, its pictures (Images in posts:
// inline, as thumbnails, or a count) blurred while they're marked sensitive (0.7.13), a
// quoted post, a link's preview and a poll's choices. Its words come sanitized from the
// library and are shown through the item text, so links and pictures behave as in any
// item; its pictures come through the image proxy, as every picture does.

import { useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { imageProxyOn } from '../../core/services.js';
import { when, exact } from '../../core/time.js';
import { proxyImage } from '../../security/sanitize.js';
import { Icon } from '../../app/components/Icon.jsx';
import { ItemText } from '../../app/components/ItemText.jsx';
import { Sensitive } from '../../app/components/Sensitive.jsx';
import { postParts } from './parts.js';

/** @typedef {import('../../core/feed-parse.js').MediaPicture} Picture */

const shown = (/** @type {string} */ url) => (imageProxyOn() ? proxyImage('')(url) : url);
const sameTab = () => setting('links_same_tab') === true;

/** @param {{ media: Picture[], url: string | null, sensitive: boolean }} props */
function Pictures({ media, url, sensitive }) {
  const how = String(setting('social_images') ?? 'inline');
  if (!media.length) return null;
  if (how === 'hidden') return <p class="caption muted post__count">{t('social.pictures', { n: media.length })}</p>;
  return (
    <Sensitive on={sensitive || media.some((p) => p.sensitive)} class="post__sensitive">
      <div class={`post__media post__media--${how} post__media--n${Math.min(media.length, 4)}`}>
        {media.slice(0, 4).map((p) => (
          <figure key={p.url} class="post__picture">
            <img src={shown(p.url)} alt={p.alt ?? ''} loading="lazy" referrerpolicy="no-referrer" width={p.width ?? undefined} height={p.height ?? undefined} />
            {p.video && url && <a class="sy-btn label post__play" href={url} target={sameTab() ? undefined : '_blank'} rel="noopener noreferrer"><Icon name="play" />{t('social.playThere')}</a>}
          </figure>
        ))}
      </div>
      {media.length > 4 && <p class="caption muted post__count">{t('social.morePictures', { n: media.length - 4 })}</p>}
    </Sensitive>
  );
}

/**
 * @param {{ row: any, href?: string | null, current?: boolean, headingId?: string }} props
 * row: an item with its body (content, media, details, repostOf, sensitive); href opens it in Seymour
 */
export function Post({ row, href = null, current = false, headingId }) {
  const { media, details, boost, quote } = postParts(row);
  const folded = setting('social_cw_folded') !== false;
  const [open, setOpen] = useState(false);
  const cw = typeof details.cw === 'string' && details.cw ? details.cw : null;
  const showBody = !cw || !folded || open;
  const exactDates = setting('dates') === 'exact';
  const author = boost ? boost.author : row.author;
  const handle = boost ? boost.handle : details.handle;
  const to = details.replyTo;
  const html = row.content ?? row.summary ?? '';
  const link = href ?? row.url;
  return (
    <div class={`post${current ? ' is-current' : ''}`}>
      {boost && <p class="caption muted post__boost"><Icon name="repost" />{t('social.boosted', { name: row.author || details.handle || '' })}</p>}
      <p class="post__head" id={headingId}>
        <span class="label post__author">{author || handle || t('social.someone')}</span>
        {handle && author && <span class="caption muted post__handle">{handle}</span>}
        {link && <a class="caption muted post__time" href={link} title={exact(row.publishedAt)}><time dateTime={new Date(row.publishedAt).toISOString()}>{exactDates ? exact(row.publishedAt) : when(row.publishedAt)}</time></a>}
      </p>
      {to && (to.self
        ? <p class="caption muted post__reply"><Icon name="reply" />{t('social.continues')}</p>
        : <p class="caption muted post__reply"><Icon name="reply" />{to.url ? <a href={to.url} target={sameTab() ? undefined : '_blank'} rel="noopener noreferrer">{t('social.replyingTo', { handle: to.handle ?? t('social.someone') })}</a> : t('social.replyingTo', { handle: to.handle ?? t('social.someone') })}</p>)}
      {cw && (
        <div class="post__cw">
          <span class="body post__warning"><Icon name="warn" />{cw}</span>
          {folded && <button class="sy-btn sy-btn--quiet label" type="button" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}>{open ? t('social.hidePost') : t('social.showPost')}</button>}
        </div>
      )}
      {showBody && (
        <>
          {html && <ItemText html={html} base={row.url ?? null} proxy={imageProxyOn()} class="body post__text" />}
          <Pictures media={media} url={row.url ?? null} sensitive={!!row.sensitive} />
          {quote && (
            <blockquote class="post__quote">
              <p class="caption"><span class="label">{quote.author ?? quote.handle}</span>{quote.handle && <span class="muted"> {quote.handle}</span>}</p>
              {quote.text && <p class="body">{quote.text}</p>}
              {quote.url && <a class="caption" href={quote.url} target={sameTab() ? undefined : '_blank'} rel="noopener noreferrer">{t('social.quotedPost')}</a>}
            </blockquote>
          )}
          {details.card && setting('show_images') !== false && (
            <a class="post__card" href={details.card.url} target={sameTab() ? undefined : '_blank'} rel="noopener noreferrer">
              {details.card.image && setting('social_images') !== 'hidden' && <img class="post__cardImage" src={shown(details.card.image)} alt="" loading="lazy" referrerpolicy="no-referrer" />}
              <span class="post__cardText"><span class="label">{details.card.title ?? details.card.url}</span>{details.card.description && <span class="caption muted">{details.card.description}</span>}</span>
            </a>
          )}
          {details.poll?.options?.length > 0 && (
            <div class="post__poll" role="group" aria-label={t('social.poll')}>
              <ul class="post__choices">{details.poll.options.map((/** @type {string} */ o) => <li key={o} class="body">{o}</li>)}</ul>
              <p class="caption muted">{details.poll.closes && details.poll.closes > Date.now() ? t('social.pollOpen', { when: when(details.poll.closes) }) : t('social.pollClosed')}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
