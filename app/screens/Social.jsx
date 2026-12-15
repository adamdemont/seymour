// Social (/social; modules/social.md, Table; prototype round 1): posts from the accounts,
// hashtags, feeds and lists you follow on the open networks, unread and newest first. A
// table (on a computer), a timeline of cards (the phone's default), a grid of media, by
// account, or by conversation. Content warnings stay closed until tapped; a daily cap per
// account folds the rest into one line; muted words and hashtags fold posts as in Articles.

import { useWords } from '../words.js';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t, countWords } from '@core/catalog.js';
import { LIST_CAP } from 'virtual:query-tables';
import { when, exact } from '@core/time.js';
import { extrasOf, networkShort } from '@core/social-post.js';
import { Brand } from '../Brand.jsx';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { compileMutes, mutedFor } from '@db/v2/muted.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead, orderedCols, shownWith } from '../col-menu.js';
import { href } from '../router.js';
import { useSourceLink } from '../source-link.js';
import { ItemText } from '../components/ItemText.jsx';
import { holdPictures, showPictures } from '../pictures.js';
import { ScreenHead, Empty, useMenuDismiss, SearchEverything } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { rowOf } from '../rows.js';
import { ShowDone, DoneMark, doneOf, useFromSaved } from '../favorites.jsx';
import { addOpen } from '../add-open.js';
import { say } from '../toast.jsx';
import { useCategoryFilter, CategoryChip, titleWith } from '../category-filter.jsx';
import { SinceNote, SinceLine, withLine } from '../Since.jsx';
import { newClass, lineAt } from '../since.js';
import { pileOpen, pileFor } from '../pile-open.js';
import { Filters, changedFilters } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';

/** When something arrived in the library (New since you were last here). @param {any} x */
const arrived = (x) => x.arrivedAt;

const MORE = 200;
const DAY = 86_400_000;
const VIEWS = ['table', 'timeline', 'grid', 'account', 'convo'];
const VIEW_ICON = /** @type {Record<string, string>} */ ({ table: 'table', timeline: 'rows', grid: 'cards', account: 'social', convo: 'forums' });
const KINDS = ['posts', 'noboosts', 'noreplies', 'media', 'links', 'polls'];
/** The table's columns after Post, and the sort each header gives (null: none). */
const COLUMNS = /** @type {[string, string | null, boolean][]} */ ([
  ['account', 'account', true], ['network', 'network', true], ['when', 'when', false], ['category', null, true], ['kind', null, true],
  ['boosts', 'boosts', false], ['likes', 'likes', false], ['replies', 'replies', false], ['hashtags', null, true], ['tags', null, true],
  ['favorite', null, true], ['cw', null, true], ['language', null, true], ['alt', null, true],
]);
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
const START = { unread: true, favorites: false, mentions: false, network: '', source: '', kind: '', cw: '', lang: '', hashtag: '', q: '', sort: 'when', asc: false, limit: MORE };
const filters = signal(START);
const setFilters = (/** @type {Partial<typeof START>} */ v) => { filters.value = { ...filters.value, ...v }; };
/** Posts opened from the list this session stay in it under Unread. */
const kept = signal(/** @type {string[]} */ ([]));
export const keepPost = (/** @type {string} */ key) => { if (!kept.value.includes(key)) kept.value = [...kept.value, key]; };
/** Content warnings opened, posts a muted word folded and shown anyway, accounts uncapped, this session. */
const opened = signal(/** @type {string[]} */ ([]));
const shownAnyway = signal(/** @type {string[]} */ ([]));
const uncapped = signal(/** @type {string[]} */ ([]));

/** This device's languages, as two-letter codes: the ones Social shows when Settings says so. */
const deviceLanguages = () => [...new Set((typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : ['en']).map((l) => String(l).slice(0, 2).toLowerCase()))];

export const postPath = (/** @type {string} */ key) => `/social/item/${encodeURIComponent(key)}`;
export const accountPath = (/** @type {string} */ key) => `/social/source/${encodeURIComponent(key)}`;
const hashtagsOf = (/** @type {any} */ p) => { try { return /** @type {string[]} */ (JSON.parse(p.hashtags ?? '[]')) ?? []; } catch { return []; } };

/** The network, and Boost, Reply, Quote, Poll or Link. @param {{ p: any }} props */
export function PostBadges({ p }) {
  return (
    <>
      <span class="fr-badge fr-badge--net" title={p.network}><Brand name={p.network} />{networkShort(p.network)}</span>
      {['Boost', 'Reply', 'Quote', 'Poll', 'Link'].includes(p.kind) && <span class="fr-badge">{t(`frame.social.kind.${p.kind}`)}</span>}
    </>
  );
}

/** Boosts, likes and replies, where the network counts them. @param {{ p: any }} props */
export function Counts({ p }) {
  if (p.boosts == null && p.likes == null && p.replies == null) return null;
  return (
    <span class="fr-post-counts fr-muted fr-num">
      <span title={t('frame.social.col.boosts')} aria-hidden="true">{`↻ ${p.boosts ?? 0}`}</span>
      <span title={t('frame.social.col.likes')} aria-hidden="true">{`♥ ${p.likes ?? 0}`}</span>
      <span title={t('frame.social.col.replies')} aria-hidden="true">{`↩ ${p.replies ?? 0}`}</span>
      <span class="sy-visually-hidden">{t('frame.social.countsWords', { boosts: p.boosts ?? 0, likes: p.likes ?? 0, replies: p.replies ?? 0 })}</span>
    </span>
  );
}

/**
 * A post's pictures, each with its description, or a marker when it has none. A tap shows
 * one whole, with the rest a swipe away; when pictures wait for a tap (Settings, Reading),
 * one button shows them (round 14).
 * @param {{ pictures: any[], full?: boolean }} props
 */
export function Pictures({ pictures, full = false }) {
  const [shown, setShown] = useState(false);
  if (!pictures.length) return null;
  if (!shown && holdPictures()) {
    return <button type="button" class="fr-btn fr-post-media__held" onClick={() => setShown(true)}><Icon name="image" />{t('frame.pic.showN', { n: pictures.length })}</button>;
  }
  // The marker on a picture without a description, unless Settings turns it off.
  const remind = pref('social.altReminder') !== false;
  const list = pictures.slice(0, full ? 20 : 4);
  const all = list.map((m) => ({ src: m.url, alt: m.alt ?? null, video: m.video ?? null }));
  return (
    <div class={`fr-post-media ${full ? 'is-full' : ''} n${Math.min(pictures.length, 4)}`}>
      {list.map((m, i) => (
        <figure key={i} class="fr-post-media__item">
          <button type="button" class="fr-post-media__open" onClick={() => showPictures(all, i)}
            aria-label={m.alt ? t('frame.pic.seeNamed', { name: m.alt }) : t(m.video ? 'frame.pic.seeVideo' : 'frame.pic.see')}>
            <img src={m.url} alt={m.alt ?? ''} loading="lazy" referrerPolicy="no-referrer" />
          </button>
          {m.video && <span class="fr-post-media__play" aria-hidden="true"><Icon name="play" /></span>}
          {Boolean(m.alt) && <span class="fr-post-media__alt" title={m.alt}>{t('frame.social.alt')}</span>}
          {!m.alt && remind && <span class="fr-post-media__alt is-missing">{t('frame.social.noAlt')}</span>}
        </figure>
      ))}
    </div>
  );
}

/** A poll's choices, with how many chose each where the network says. @param {{ poll: any }} props */
export function Poll({ poll }) {
  const total = poll.votes ?? poll.options.reduce((/** @type {number} */ n, /** @type {any} */ o) => n + (o.votes ?? 0), 0);
  return (
    <ul class="fr-post-poll" aria-label={t('frame.social.kind.Poll')}>
      {poll.options.map((/** @type {any} */ o, /** @type {number} */ i) => {
        const pct = total && o.votes != null ? Math.round((o.votes / total) * 100) : null;
        return (
          <li key={i} class="fr-post-poll__option">
            {pct != null && <i style={{ width: `${pct}%` }} aria-hidden="true" />}
            <span>{o.title}</span>{pct != null && <span class="fr-num">{pct}%</span>}
          </li>
        );
      })}
      <li class="fr-hint">{[total ? t('frame.social.votes', { n: total }) : '', poll.closes ? t(poll.closes > Date.now() ? 'frame.social.closes' : 'frame.social.closed', { when: exact(poll.closes) }) : ''].filter(Boolean).join(' · ')}</li>
    </ul>
  );
}

/** A link's preview card. @param {{ card: any }} props */
export function LinkCard({ card }) {
  let host = '';
  try { host = new URL(card.url).hostname.replace(/^www\./, ''); } catch { host = ''; }
  return (
    <a class="fr-post-card" href={card.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
      {card.image && <img src={card.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
      <span class="fr-post-card__body"><span class="fr-hint">{host}</span><b>{card.title || card.url}</b>{card.description ? <span class="fr-post-card__desc">{card.description}</span> : null}</span>
    </a>
  );
}

/** A quoted post, nested. @param {{ quote: any }} props */
export function Quoted({ quote }) {
  return (
    <blockquote class="fr-post-quote">
      <p class="fr-post-quote__who"><b>{quote.author ?? quote.handle}</b> <span class="fr-muted">{quote.handle}</span></p>
      {quote.text ? <p>{quote.text}</p> : null}
      {quote.url && <a class="fr-link" href={quote.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('frame.social.openQuoted')}</a>}
    </blockquote>
  );
}

/** A content warning, closed until tapped (or open, by Settings). @param {{ p: any, children: any }} props */
export function Warned({ p, children }) {
  const open = !p.cw || pref('social.cwOpen') === true || opened.value.includes(p.key);
  if (open) return children;
  return (
    <button type="button" class="fr-post-cw" aria-expanded="false" onClick={() => { opened.value = [...opened.value, p.key]; }}>
      <Icon name="eye" />{t('frame.social.cw', { warning: p.cw })}
    </button>
  );
}

/** One post as a card: who, when, the boost or reply it is, its words and parts, its hashtags and counts. @param {{ p: any, now: number }} props */
function PostCard({ p, now }) {
  const x = extrasOf(p.media);
  return (
    <article class={`fr-post-cardrow ${p.readAt ? 'is-read' : 'is-unread'}${newClass('social', p.arrivedAt)}`} aria-labelledby={`post-${p.key}`} {...rowOf(p.key, 'social', p.private)}>
      {p.boostedBy && <p class="fr-hint fr-post-boostline">{`↻ ${t('frame.social.boostedBy', { who: p.boostedBy })}`}</p>}
      <header class="fr-post-head">
        <span class="fr-post-head__who">
          <b id={`post-${p.key}`}>{p.author ?? p.account}</b> <span class="fr-muted">{p.account}</span>
        </span>
        <PostBadges p={p} />
        <a class="fr-muted fr-num" href={href(postPath(p.key))} onClick={() => keepPost(p.key)} title={exact(p.publishedAt)}>{when(p.publishedAt, now)}</a>
      </header>
      {x.replyTo && <p class="fr-hint">{t('frame.social.replyingTo', { who: x.replyTo.handle ?? '' })}</p>}
      <Warned p={p}>
        <a class="fr-post-text fr-plain" href={href(postPath(p.key))} onClick={() => keepPost(p.key)}><ItemText html={p.content ?? p.summary} base={p.url} /></a>
        <Pictures pictures={x.pictures} />
        {x.poll && <Poll poll={x.poll} />}
        {x.quote && <Quoted quote={x.quote} />}
        {x.card && <LinkCard card={x.card} />}
      </Warned>
      <footer class="fr-post-foot">
        <span class="fr-post-tags">{hashtagsOf(p).slice(0, 6).map((h) => <button key={h} type="button" class="fr-chip fr-chip--small" onClick={() => setFilters({ hashtag: h, limit: MORE })}>{`#${h}`}</button>)}</span>
        <Counts p={p} />
        {p.alsoOn ? <span class="fr-hint">{t('frame.social.alsoOn', { names: p.alsoOn })}</span> : null}
        {p.changedAt ? <span class="fr-hint">{t('frame.social.edited')}</span> : null}
      </footer>
    </article>
  );
}

/** A row a muted word folded: one line naming the word, and Show anyway. @param {{ p: any, as?: 'li' | 'div' }} props */
function Folded({ p, as = 'div' }) {
  const Tag = as;
  return (
    <Tag class="fr-rows__row fr-art-folded">
      <span class="fr-muted">{t('frame.articles.folded', { word: p.mutedBy, source: p.sourceName ?? p.account })}</span>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { shownAnyway.value = [...shownAnyway.value, p.key]; }}>{t('frame.articles.showAnyway')}</button>
    </Tag>
  );
}

/** Marks posts read: one account's, or every unread one, with Undo. @param {string | null} source */
async function markAllRead(source, /** @type {string | null} */ cat = null) {
  const keys = /** @type {{ key: string }[]} */ (await library.query('social.unreadKeys', { source, cat })).map((r) => r.key);
  if (!keys.length) return;
  await library.change(store.markRead(keys, Date.now()));
  say(t('frame.social.markedRead', { n: keys.length }), () => library.change(store.markRead(keys, null)));
}

/**
 * The timeline: cards, newest first; past an account's daily cap the rest fold into one line,
 * and a busy account says how many it posted since yesterday.
 * @param {{ rows: any[], now: number }} props
 */
function Timeline({ rows, now }) {
  const cap = Number(pref('social.cap')) || 0;
  const since = now - DAY;
  /** @type {Map<string, number>} */ const recent = new Map();
  for (const p of rows) if (p.publishedAt >= since && p.sourceKey) recent.set(p.sourceKey, (recent.get(p.sourceKey) ?? 0) + 1);
  /** @type {any[]} */ const out = [];
  /** @type {Map<string, number>} */ const seen = new Map();
  for (const p of rows) {
    const k = p.sourceKey ?? '';
    const limit = Number(p.cap) || cap;
    if (limit && k && p.publishedAt >= since && !uncapped.value.includes(k)) {
      const n = (seen.get(k) ?? 0) + 1;
      seen.set(k, n);
      if (n > limit) {
        const fold = out.find((o) => o.fold === k);
        if (fold) fold.n += 1; else out.push({ fold: k, n: 1, name: p.sourceName ?? p.account });
        continue;
      }
    }
    out.push(p);
  }
  const busy = [...recent.entries()].filter(([, n]) => n >= 5);
  return (
    <div class="fr-timeline">
      {busy.map(([k, n]) => {
        const name = rows.find((p) => p.sourceKey === k)?.sourceName ?? '';
        return (
          <p key={`busy-${k}`} class="fr-timeline__fold">
            <span>{t('frame.social.since', { name, n })}</span>
            <button type="button" class="fr-link" onClick={() => markAllRead(k)}>{t('frame.social.markTheseRead')}</button>
          </p>
        );
      })}
      {out.map((p) => {
        if (p.fold) {
          return (
            <p key={`fold-${p.fold}`} class="fr-timeline__fold">
              <span>{t('frame.social.andMore', { n: p.n, name: p.name })}</span>
              <button type="button" class="fr-link" onClick={() => { uncapped.value = [...uncapped.value, p.fold]; }}>{t('frame.social.showThem')}</button>
            </p>
          );
        }
        if (p.mutedBy) return <Folded key={p.key} p={p} />;
        return <PostCard key={p.key} p={p} now={now} />;
      })}
    </div>
  );
}

/** The posts' words in a cell, or its warning. @param {any} p */
const cellWords = (p) => (p.cw && pref('social.cwOpen') !== true ? t('frame.social.cwShort', { warning: p.cw }) : p.title);

/** @param {{ rows: any[], now: number }} props */
function PostTable({ rows, now }) {
  const f = filters.value;
  const cols = /** @type {string[]} */ (pref('social.columns'));
  const shown = orderedCols(cols, COLUMNS);
  /** @param {string} sort */
  const sorting = (sort) => ({ asc: f.sort === sort ? f.asc : null, set: (/** @type {boolean} */ asc) => setFilters({ sort, asc }) });
  const sortButton = (/** @type {string} */ sort, /** @type {boolean} */ up, /** @type {string} */ words) => (
    <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === sort ? { asc: !f.asc } : { sort, asc: up })}>
      {words}{f.sort === sort && <Icon name={f.asc ? 'up' : 'down'} />}
    </button>
  );
  /** @param {any} p @param {string} id */
  const cell = (p, id) => {
    switch (id) {
      case 'account': return <td>{p.sourceKey ? <a class="fr-link fr-plain" href={href(accountPath(p.sourceKey))}>{p.author ?? p.account}</a> : p.author}<span class="fr-hint fr-post__handle">{p.account}</span></td>;
      case 'network': return <td class="fr-muted">{p.network}</td>;
      case 'when': return <td class="fr-muted"><time dateTime={new Date(p.publishedAt).toISOString()} title={exact(p.publishedAt)}>{when(p.publishedAt, now)}</time></td>;
      case 'category': return <td class="fr-muted">{p.category ?? ''}</td>;
      case 'kind': return <td class="fr-muted">{t(`frame.social.kind.${p.kind}`)}</td>;
      case 'boosts': return <td class="fr-num">{p.boosts ?? ''}</td>;
      case 'likes': return <td class="fr-num">{p.likes ?? ''}</td>;
      case 'replies': return <td class="fr-num">{p.replies ?? ''}</td>;
      case 'hashtags': return <td class="fr-muted">{hashtagsOf(p).map((h) => `#${h}`).join(' ')}</td>;
      case 'tags': return <td class="fr-muted">{p.tags ?? ''}</td>;
      case 'favorite': return <td>{p.favoritedAt ? <><Icon name="saved" /><span class="sy-visually-hidden">{t('frame.articles.col.favorite')}</span><DoneMark x={p} /></> : null}</td>;
      case 'cw': return <td class="fr-muted">{p.cw ?? ''}</td>;
      case 'language': return <td class="fr-muted">{(p.language ?? '').toUpperCase()}</td>;
      case 'alt': {
        const pics = extrasOf(p.media).pictures;
        return <td>{!pics.length ? null : p.hasAlt ? <><Icon name="check" /><span class="sy-visually-hidden">{t('frame.social.col.alt')}</span></> : <span class="fr-warn-text">{t('frame.social.missing')}</span>}</td>;
      }
      default: return <td />;
    }
  };
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-social-table">
        <caption class="sy-visually-hidden">{t('frame.section.social')}</caption>
        <thead>
          <tr>
            <th scope="col" {...colHead({ id: 'post' })}>{t('frame.social.col.post')}</th>
            {shown.map(([id, sort, up]) => (
              <th key={id} scope="col" class={['boosts', 'likes', 'replies'].includes(id) ? 'fr-num' : undefined} aria-sort={sort && f.sort === sort ? (f.asc ? 'ascending' : 'descending') : undefined}
                {...colHead({ id, prefKey: 'social.columns', sort: sort ? sorting(sort) : undefined })}>
                {sort ? sortButton(sort, up, t(`frame.social.col.${id}`)) : t(`frame.social.col.${id}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {withLine(rows, f.sort === 'when' && !f.asc ? lineAt('social', rows, arrived) : -1, <SinceLine key="fr-since" section="social" cols={shown.length + 1} />, (p) => {
            if (p.mutedBy) return <tr key={p.key} class="fr-art-folded-row"><td colSpan={shown.length + 1}><Folded p={p} /></td></tr>;
            return (
              <tr key={p.key} class={`${p.readAt ? 'is-read' : 'is-unread'}${newClass('social', p.arrivedAt)}`} {...rowOf(p.key, 'social', p.private)}>
                <th scope="row" class="fr-table__title"><PostBadges p={p} /><a href={href(postPath(p.key))} onClick={() => keepPost(p.key)}>{cellWords(p)}</a></th>
                {shown.map(([id]) => <Cell key={id}>{cell(p, id)}</Cell>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Renders its one child as it is (a keyed wrapper for a table cell). @param {{ children: any }} props */
function Cell({ children }) { return children; }

/** Every picture and video, as a grid. @param {{ rows: any[] }} props */
function MediaGrid({ rows }) {
  const cells = rows.filter((p) => !p.mutedBy && !(p.cw && pref('social.cwOpen') !== true && !opened.value.includes(p.key)))
    .map((p) => ({ p, pic: extrasOf(p.media).pictures[0] })).filter((c) => c.pic);
  if (!cells.length) return <Empty title={t('frame.social.noMedia')} text={t('frame.social.noMediaText')} />;
  return (
    <ul class="fr-media-grid">
      {cells.map(({ p, pic }) => (
        <li key={p.key} {...rowOf(p.key, 'social', p.private)}>
          <a href={href(postPath(p.key))} onClick={() => keepPost(p.key)} title={p.title}>
            <img src={pic.url} alt={pic.alt ?? t('frame.social.pictureBy', { who: p.author ?? p.account })} loading="lazy" referrerPolicy="no-referrer" />
            <span class="fr-badge fr-badge--net"><Brand name={p.network} />{networkShort(p.network)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** A compact row: who, the words, when. @param {{ p: any, now: number, who?: boolean }} props */
function PostLine({ p, now, who = true }) {
  if (p.mutedBy) return <Folded p={p} as="li" />;
  return (
    <li class={`fr-rows__row ${p.readAt ? 'is-read' : 'is-unread'}${newClass('social', p.arrivedAt)}`}>
      <div class="fr-rows__body">
        <p class="fr-rows__title"><PostBadges p={p} /><a href={href(postPath(p.key))} onClick={() => keepPost(p.key)}>{cellWords(p)}</a></p>
        <p class="fr-rows__meta">{[who ? p.author ?? p.account : null, when(p.publishedAt, now)].filter(Boolean).join(' · ')}</p>
      </div>
      <Counts p={p} />
    </li>
  );
}

/** @param {{ rows: any[], now: number, accounts: any[] }} props */
function ByAccount({ rows, now, accounts }) {
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const p of rows) { const k = p.sourceKey ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k)?.push(p); }
  const about = new Map(accounts.map((a) => [a.key, a]));
  return (
    <div class="fr-ep-shows">
      {[...groups.entries()].map(([k, list]) => {
        const a = about.get(k);
        return (
          <section key={k} class="fr-ep-show" aria-labelledby={`acct-${k}`}>
            <div class="fr-ep-show__head">
              <h2 class="fr-ep-show__name" id={`acct-${k}`}>{k ? <a href={href(accountPath(k))}>{a?.name ?? list[0].sourceName}</a> : t('frame.articles.yours')}</h2>
              <span class="fr-muted">{[a?.platform, t('frame.forums.unreadThreads', { n: a?.unread ?? 0 })].filter(Boolean).join(' · ')}</span>
              {Boolean(a?.unread) && <button type="button" class="fr-btn" onClick={() => markAllRead(k)}><Icon name="check" />{t('frame.forums.markAll')}</button>}
            </div>
            <ul class="fr-rows">{list.map((p) => <PostLine key={p.key} p={p} now={now} who={false} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

/** Conversations: the posts that answer one another, one row each, newest activity first. @param {{ rows: any[], now: number }} props */
function Conversations({ rows, now }) {
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const p of rows) {
    const k = p.conversation ?? (p.kind === 'Reply' ? p.key : null);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)?.push(p);
  }
  const list = [...groups.values()].filter((g) => g.length > 1 || g.some((p) => p.kind === 'Reply'));
  if (!list.length) return <Empty title={t('frame.social.noConvos')} text={t('frame.social.noConvosText')} />;
  return (
    <ul class="fr-rows">
      {list.map((g) => {
        const first = [...g].sort((a, b) => a.publishedAt - b.publishedAt)[0];
        const latest = Math.max(...g.map((p) => p.publishedAt));
        return (
          <li key={first.key} class={`fr-rows__row ${g.every((p) => p.readAt) ? 'is-read' : 'is-unread'}`}>
            <div class="fr-rows__body">
              <p class="fr-rows__title"><PostBadges p={first} /><a href={href(postPath(first.key))} onClick={() => keepPost(first.key)}>{cellWords(first)}</a></p>
              <p class="fr-rows__meta">{[first.author ?? first.account, t('frame.social.inConvo', { n: g.length }), when(latest, now)].join(' · ')}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Which columns the table shows, on this device. */
function ColumnsMenu() {
  const cols = /** @type {string[]} */ (pref('social.columns'));
  const flip = (/** @type {string} */ id, /** @type {boolean} */ on) => setPref('social.columns', on ? shownWith(cols, id, COLUMNS.map(([c]) => c)) : cols.filter((c) => c !== id));
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  return (
    <details class="fr-menu" ref={ref} data-columns-menu>
      <summary class="fr-btn fr-btn--quiet"><Icon name="columns" />{t('frame.articles.columns')}</summary>
      <fieldset class="fr-menu__body">
        <legend class="sy-visually-hidden">{t('frame.articles.columns')}</legend>
        {COLUMNS.map(([id]) => (
          <label key={id} class="fr-menu__item">
            <input type="checkbox" checked={cols.includes(id)} onChange={(e) => flip(id, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            {t(`frame.social.col.${id}`)}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

function viewNow() {
  const v = pref('social.view');
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'timeline' : 'table';
}

/** Social, once its words are in (app/catalog/en-social.js). */
export function SocialScreen() {
  return useWords('social') ? <SocialScreenHere /> : null;
}

function SocialScreenHere() {
  useFromSaved(setFilters, { unread: false });
  useSourceLink('social', (source) => setFilters({ ...START, unread: false, source }));
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const cat = useCategoryFilter();
  const params = { cat: cat.key, unread: f.unread, favorites: f.favorites, done: doneOf(f), mentions: f.mentions, network: f.network || null, source: f.source || null, kind: f.kind || null, cw: f.cw || null,
    lang: f.lang || null, hashtag: f.hashtag || null, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit, keep: kept.value,
    boosts: pref('social.boosts') !== false, replies: pref('social.replies') !== false, langs: pref('social.languages') === 'device' ? deviceLanguages() : null };
  const got = /** @type {any[] | undefined} */ (useQuery('social.list', params).result.value);
  const last = useRef(/** @type {any[]} */ ([]));
  if (got) last.current = got;
  const words = /** @type {any[]} */ (useQuery('muted.active', { now: Math.floor(now / 3_600_000) * 3_600_000 }).result.value ?? []);
  const mutes = useMemo(() => compileMutes(words), [words]);
  // Muted words and muted hashtags (#name) fold a post to one line (0.12, 9.6).
  const rows = useMemo(() => {
    const base = got ?? last.current;
    const hits = mutedFor(mutes, base.map((p) => ({ id: p.id, section: 'Social', title: `${p.title} ${hashtagsOf(p).map((h) => `#${h}`).join(' ')}`, author: p.author, summary: p.content ?? p.summary })));
    const anyway = shownAnyway.value;
    return hits.size ? base.map((p) => (hits.has(p.id) && !anyway.includes(p.key) ? { ...p, mutedBy: hits.get(p.id) } : p)) : base;
  }, [got, mutes, shownAnyway.value]);
  const totals = /** @type {any} */ (useQuery('social.totals').result.value);
  const accounts = /** @type {any[]} */ (useQuery('social.accounts').result.value ?? []);
  const facets = /** @type {{ facet: string, value: string, n: number }[]} */ (useQuery('social.facets').result.value ?? []);
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const view = viewNow();
  const shownAll = rows[0]?.shown ?? 0;
  const more = Math.max(0, shownAll - rows.length);
  const networks = facets.filter((x) => x.facet === 'network');
  const langs = facets.filter((x) => x.facet === 'language');
  const tags = facets.filter((x) => x.facet === 'hashtag');
  const narrowed = Boolean(f.q.trim() || f.favorites || f.mentions || f.network || f.source || f.kind || f.cw || f.lang || f.hashtag);
  // Nothing in the section yet: its empty screen says so, without "0 of 0" above it.
  const sub = totals?.items ? [
    f.unread ? t('frame.social.subUnread', { n: countWords(shownAll, LIST_CAP) }) : t('frame.social.sub', { n: countWords(shownAll, LIST_CAP) }),
    t('frame.social.accountsOn', { n: totals.accounts, networks: totals.networks }),
  ].join(' · ') : '';
  const chip = (/** @type {'unread' | 'favorites' | 'mentions'} */ id) => (
    <button type="button" class={`fr-chip ${f[id] ? 'is-on' : ''}`} aria-pressed={f[id]} onClick={() => setFilters({ [id]: !f[id], limit: MORE })}>
      {f[id] && <Icon name="check" />}{t(`frame.social.filter.${id}`)}
    </button>
  );
  const select = (/** @type {'network' | 'source' | 'kind' | 'cw' | 'lang' | 'hashtag'} */ id, /** @type {string} */ label, /** @type {[string, string][]} */ options) => (
    <select class="fr-select" value={f[id]} aria-label={label} onChange={(e) => setFilters({ [id]: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
      {options.map(([v, w]) => <option key={v} value={v}>{w}</option>)}
    </select>
  );
  const add = () => { addOpen.value = { section: 'social' }; };
  return (
    <div class={`fr-screen fr-social${totals?.items === 0 ? ' is-blank' : ''}`}>
      <ScreenHead title={titleWith('social', cat.name)} sub={sub} actions={<>
        {pileFor(totals?.unread) && <button type="button" class="fr-btn" onClick={() => { pileOpen.value = 'social'; }}>{t('frame.pileOpen')}</button>}
        {Boolean(totals?.unread) && <button type="button" class="fr-btn" onClick={() => markAllRead(f.source || null, cat.key)}>{t('frame.forums.markAll')}</button>}
        <button type="button" class="fr-btn fr-btn--primary fr-head-add" onClick={add}><Icon name="plus" />{t('frame.add.title')}</button>
      </>} />
      <CategoryChip section="social" name={cat.name} />
      <SinceNote section="social" rows={rows} arrived={arrived} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.social.search')} aria-label={t('frame.social.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <ViewMenu icon={VIEW_ICON[view]} name={t(`frame.social.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.social.view.${v}`)} title={t(`frame.social.view.${v}`)} onClick={() => setPref('social.view', v)}>
                <Icon name={VIEW_ICON[v]} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.social.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
        {view === 'table' && <ColumnsMenu />}
      </div>
      <Filters id="fr-social-filters" on={changedFilters(f, START)}>
        <div class="fr-toolbar fr-chips">
          {chip('unread')}
          {chip('favorites')}
          <ShowDone f={f} set={(v) => setFilters({ ...v, limit: MORE })} />
          {networks.length > 1 && select('network', t('frame.social.col.network'), [['', t('frame.social.everyNetwork')], ...networks.map((n) => /** @type {[string, string]} */ ([n.value, n.value]))])}
          {accounts.length > 1 && select('source', t('frame.social.col.account'), [['', t('frame.social.everyAccount')], ...accounts.map((a) => /** @type {[string, string]} */ ([a.key, a.name]))])}
          {select('kind', t('frame.social.col.kind'), [['', t('frame.social.everyKind')], ...KINDS.map((k) => /** @type {[string, string]} */ ([k, t(`frame.social.kindFilter.${k}`)]))])}
          {select('cw', t('frame.social.col.cw'), [['', t('frame.social.cwAny')], ['none', t('frame.social.cwNone')], ['only', t('frame.social.cwOnly')]])}
          {langs.length > 1 && select('lang', t('frame.social.col.language'), [['', t('frame.social.everyLanguage')], ...langs.map((l) => /** @type {[string, string]} */ ([l.value, l.value.toUpperCase()]))])}
          {(tags.length > 0 || Boolean(f.hashtag)) && select('hashtag', t('frame.social.col.hashtags'), [['', t('frame.social.everyHashtag')], ...(f.hashtag && !tags.some((x) => x.value === f.hashtag) ? [/** @type {[string, string]} */ ([f.hashtag, `#${f.hashtag}`])] : []), ...tags.map((x) => /** @type {[string, string]} */ ([x.value, `#${x.value}`]))])}
          {chip('mentions')}
        </div>
      </Filters>
      {totals && totals.items === 0 && (
        <Empty title={t('frame.social.none')} text={t('frame.social.noneText')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="plus" />{t('frame.add.title')}</button>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && (f.unread && !narrowed
        ? (
          <Empty title={t('frame.forums.caughtUp')} text={t('frame.social.caughtUpText')}>
            <button type="button" class="fr-btn" onClick={() => setFilters({ unread: false, limit: MORE })}>{t('frame.social.showAll')}</button>
          </Empty>
        )
        : (
          <Empty title={t('frame.articles.noMatch')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        ))}
      {Boolean(rows.length) && view === 'table' && <PostTable rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'timeline' && <Timeline rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'grid' && <MediaGrid rows={rows} />}
      {Boolean(rows.length) && view === 'account' && <ByAccount rows={rows} now={now} accounts={accounts} />}
      {Boolean(rows.length) && view === 'convo' && <Conversations rows={rows} now={now} />}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}
