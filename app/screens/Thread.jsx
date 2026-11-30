// A thread's page (/forums/item/:key; modules/forums.md, A thread's page; 8.2): the first
// post, then the replies in order, read whole from the forum where its platform allows
// (core/forum-threads.js), kept on this device. The replies you'd read fold into one bar,
// "New replies start here" marks where you left off, the starter's posts say OP, long
// quotes fold, replies that answer one another nest in a tree that folds by branch, and an
// accepted answer is copied to the top. Reaching the last reply marks it read.

import { HeadMore } from '../HeadMore.jsx';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { threadAt, postUrl, tree, foldQuotes, NESTED, PLATFORM_NAME } from '@core/forum-threads.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href } from '../router.js';
import { ItemText } from '../components/ItemText.jsx';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { FavoriteBar, offerDone } from '../favorites.jsx';
import { refreshThread, readNow } from '../thread-reader.js';
import { pref } from '../prefs.js';
import { ThreadBadges, forumPath, repliesWords, keepThread } from './Forums.jsx';
import { AddTaskButton } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import { ThreadSummary } from '../ThreadSummary.jsx';
import { remembering } from '../history-pause.js';

/** @typedef {{ id: string, parent: string | null, author: string | null, at: number, html: string, likes: number | null, original: any, position?: number }} Shown */

/**
 * One post: who, when, its words, and what to do with it.
 * @param {{ p: Shown, op: string | null, where: any, base: string | null, isNew?: boolean, depth?: number, under?: number, folded?: boolean, onFold?: () => void, parentAuthor?: string | null, solution?: boolean, answers?: number }} props
 */
function Post({ p, op, where, base, isNew = false, depth = 0, under = 0, folded = false, onFold, parentAuthor = null, solution = false, answers = 0 }) {
  const html = useMemo(() => foldQuotes(p.html, t('frame.thread.quote')), [p.html]);
  return (
    <article id={`post-${p.id}`} class={`fr-post ${isNew ? 'is-new' : ''} ${solution ? 'is-solution' : ''}`} style={depth ? { marginInlineStart: `${Math.min(depth, 8) * 18}px` } : undefined}
      aria-label={t('frame.thread.postBy', { author: p.author ?? t('frame.thread.someone') })}>
      <header class="fr-post__head">
        <b class="fr-post__author">{p.author ?? t('frame.thread.someone')}</b>
        {Boolean(op) && p.author === op && <span class="fr-badge" title={t('frame.thread.opHelp')}>{t('frame.thread.op')}</span>}
        {isNew && <span class="fr-badge fr-badge--going">{t('frame.thread.newBadge')}</span>}
        {solution && <span class="fr-badge fr-badge--solved"><Icon name="check" />{t('frame.thread.accepted')}</span>}
        {p.at ? <time class="fr-muted" dateTime={new Date(p.at).toISOString()} title={exact(p.at)}>{when(p.at)}</time> : null}
        {p.likes ? <span class="fr-muted fr-num">{t('frame.thread.likes', { n: p.likes })}</span> : null}
      </header>
      {parentAuthor && <a class="fr-post__inreply fr-link" href={`#post-${p.parent}`}>{t('frame.thread.inReplyTo', { author: parentAuthor })}</a>}
      <ItemText html={html} base={base} class="fr-post__text" />
      <div class="fr-post__actions">
        {Boolean(answers) && !onFold && <span class="fr-muted">{t('frame.thread.repliedBy', { n: answers })}</span>}
        {where && <a class="fr-link fr-muted" href={postUrl(where, p.original ? null : p.id)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.thread.replyThere')}</a>}
        {Boolean(under) && onFold && (
          <button type="button" class="fr-link" aria-expanded={!folded} onClick={onFold}>{folded ? t('frame.thread.showBranch', { n: under }) : t('frame.thread.foldBranch')}</button>
        )}
      </div>
    </article>
  );
}

export function ThreadScreen() {
  const key = route.value.params.id;
  const x = /** @type {any} */ (useQuery('forums.item', { key }).result.value);
  const stored = /** @type {Shown[]} */ (useQuery('forums.posts', { key }).result.value ?? []);
  const where = useMemo(() => (x ? threadAt({ url: x.url, commentsUrl: x.commentsUrl }, x.platform) : null), [x?.url, x?.commentsUrl, x?.platform]);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  const [showRead, setShowRead] = useState(false);
  const [folded, setFolded] = useState(/** @type {Set<string>} */ (new Set()));
  const [tries, setTries] = useState(0);
  const end = useRef(/** @type {HTMLDivElement | null} */ (null));
  // The read point as it was on opening: replies read since then stay where they were.
  const readPoint = useRef(/** @type {{ key: string, n: number } | null} */ (null));
  if (x && readPoint.current?.key !== key) readPoint.current = { key, n: x.repliesRead ?? 0 };

  useEffect(() => { if (x) keepThread(x.key); setShowRead(false); setFolded(new Set()); setProblem(null); }, [key]);
  // The whole conversation from the forum, each time the thread is opened.
  useEffect(() => {
    if (!x || !where) return undefined;
    let gone = false;
    setReading(true);
    setProblem(null);
    readNow(key);
    refreshThread(key, where, x).catch((e) => { if (!gone) setProblem(String(e?.message ?? e)); }).finally(() => { if (!gone) setReading(false); });
    return () => { gone = true; };
  }, [key, Boolean(x), where?.kind, where?.id, tries]);
  // An open thread keeps up: read again every two minutes while it's on screen.
  useEffect(() => {
    if (!where) return undefined;
    const timer = setInterval(() => { if (document.visibilityState === 'visible') setTries((n) => n + 1); }, 2 * 60_000);
    return () => clearInterval(timer);
  }, [key, where?.kind, where?.id]);

  const posts = stored.length ? stored : x ? [{ id: 'first', parent: null, author: x.author, at: x.publishedAt, html: x.content ?? x.summary ?? '', likes: null, original: 1, position: 0 }] : [];
  const first = posts.find((p) => p.original) ?? posts[0];
  const replies = posts.filter((p) => p !== first);
  const lastReply = replies[replies.length - 1] ?? null;
  // Reaching the end marks it read, once the conversation is in.
  useEffect(() => {
    const el = end.current;
    if (!el || !x || reading || typeof IntersectionObserver === 'undefined') return undefined;
    const unread = !x.readAt || (x.replies ?? 0) > (x.repliesRead ?? 0);
    if (!unread || x.mutedAt || !remembering()) return undefined;
    // Read on opening, when Settings says so.
    if (pref('forums.markRead') === 'open') {
      library.change(store.threadsRead([{ key: x.key, replies: Math.max(x.replies ?? 0, replies.length), lastPostId: lastReply?.id ?? null }], Date.now()));
      return undefined;
    }
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      library.change(store.threadsRead([{ key: x.key, replies: Math.max(x.replies ?? 0, replies.length), lastPostId: lastReply?.id ?? null }], Date.now()));
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [x?.key, x?.readAt, x?.replies, x?.repliesRead, reading, replies.length]);

  if (x === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (x === null || x.inTrash) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.thread.gone')}</h1>
        <Empty title={t('frame.thread.gone')}><a class="fr-btn" href={href('/forums')}>{t('frame.section.forums')}</a></Empty>
      </div>
    );
  }
  const now = Date.now();
  const op = first?.author ?? x.author ?? null;
  const read = Math.min(readPoint.current?.n ?? 0, replies.length);
  const newOnes = replies.slice(read);
  const newIds = new Set(newOnes.map((p) => p.id));
  const nested = where ? NESTED.has(where.kind) : false;
  const byId = new Map(posts.map((p) => [p.id, p]));
  /** How many replies answer each post ("replied to by 3"). */
  const answered = new Map();
  for (const p of replies) if (p.parent) answered.set(p.parent, (answered.get(p.parent) ?? 0) + 1);
  const solution = x.answerPostId ? byId.get(String(x.answerPostId)) ?? null : null;
  const unread = !x.readAt || (x.replies ?? 0) > (x.repliesRead ?? 0);
  const base = x.url ?? null;
  const fold = (/** @type {string} */ id) => setFolded((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const post = (/** @type {Shown} */ p, /** @type {Partial<Parameters<typeof Post>[0]>} */ more = {}) => (
    <Post key={p.id} p={p} op={op} where={where} base={base} isNew={newIds.has(p.id)} solution={solution?.id === p.id} answers={answered.get(p.id) ?? 0}
      parentAuthor={!nested && p.parent ? byId.get(p.parent)?.author ?? null : null} {...more} />
  );
  /** The tree, with each folded branch's replies left out. */
  const branches = () => {
    const out = [];
    let skipBelow = Infinity;
    for (const n of tree(/** @type {any[]} */ (replies))) {
      if (n.depth > skipBelow) continue;
      skipBelow = folded.has(n.post.id) ? n.depth : Infinity;
      out.push(post(n.post, { depth: n.depth, under: n.under, folded: folded.has(n.post.id), onFold: () => fold(n.post.id) }));
    }
    return out;
  };
  const site = where ? PLATFORM_NAME[where.kind] : null;
  // Read from a feed of its forum's newest posts: its first post isn't here, or fewer replies than it has.
  const firstHere = stored.some((p) => Boolean(p.original));
  const partial = !where && Boolean(stored.length) && (!firstHere || (x.replies ?? 0) >= stored.length);
  return (
    <article class="fr-screen fr-thread" aria-labelledby="fr-title">
      <header class="fr-thread__head">
        <h1 class="fr-player__title" id="fr-title" tabIndex={-1}>{x.title}</h1>
        <p class="fr-reader__byline">
          <ThreadBadges x={x} />
          {x.sourceKey ? <a class="fr-link fr-plain" href={href(forumPath(x.sourceKey))}>{x.forum}</a> : <span>{x.forum}</span>}
          {x.board ? <span>{x.board}</span> : null}
          {op ? <span>{t('frame.thread.startedBy', { author: op, when: when(x.publishedAt, now) })}</span> : null}
          <span>{repliesWords({ replies: x.replies ?? 0, newReplies: x.mutedAt ? 0 : Math.max(0, (x.replies ?? 0) - (x.repliesRead ?? 0)) })}</span>
        </p>
      </header>
      <div class="fr-toolbar">
        <button type="button" class={`fr-btn ${x.followedAt ? '' : 'fr-btn--primary'}`} aria-pressed={Boolean(x.followedAt)} onClick={() => library.change(store.followThread(x.key, x.followedAt ? null : Date.now()))}>
          <Icon name="eye" />{x.followedAt ? t('frame.forums.following') : t('frame.thread.follow')}
        </button>
        <FavoriteBar x={x} />
        {/* On a phone, the rest sit behind More, so the thread starts higher up the screen. */}
        <HeadMore>
        <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={Boolean(x.mutedAt)} onClick={() => library.change(store.mute(x.key, x.mutedAt ? null : Date.now()))}>{x.mutedAt ? t('frame.thread.unmute') : t('frame.thread.mute')}</button>
        <button type="button" class="fr-btn fr-btn--quiet"
          onClick={() => library.change(unread ? store.threadsRead([{ key: x.key, replies: Math.max(x.replies ?? 0, replies.length), lastPostId: lastReply?.id ?? null }], Date.now()) : store.markRead(x.key, null))}>
          <Icon name="check" />{unread ? t('frame.thread.markRead') : t('frame.thread.markUnread')}
        </button>
        <AddTaskButton item={{ key: x.key, title: x.title, section: 'forums' }} />
        <WriteAboutButton item={{ key: x.key, title: x.title }} />
        {x.url && <a class="fr-btn fr-btn--quiet" href={where ? postUrl(where, null) : x.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.thread.openThere')}</a>}
        </HeadMore>
      </div>
      <p class="fr-hint" role="status" aria-live="polite">
        {reading ? t('frame.thread.reading', { site: site ?? '' }) : problem ? null : !where && stored.length < 2 ? t('frame.thread.feedOnly') : ''}
      </p>
      {problem && (
        <p class="fr-reader__note">{t('frame.thread.couldNot', { reason: problem })} <button type="button" class="fr-link" onClick={() => setTries((n) => n + 1)}>{t('frame.thread.tryAgain')}</button></p>
      )}
      {Boolean(x.mutedAt) && <p class="fr-reader__note">{t('frame.thread.mutedNote')}</p>}
      {partial && <p class="fr-reader__note">{t('frame.thread.earlier')}</p>}
      {solution && (
        <section class="fr-thread__solution" aria-labelledby="fr-solution-title">
          <div class="fr-thread__solution-head">
            <h2 class="fr-label" id="fr-solution-title"><Icon name="check" />{t('frame.thread.acceptedBy', { author: solution.author ?? t('frame.thread.someone') })}</h2>
            <a class="fr-link" href={`#post-${solution.id}`}>{t('frame.thread.jump')}</a>
          </div>
          <ItemText html={solution.html} base={base} class="fr-post__text" />
        </section>
      )}
      {first && post(first)}
      {nested ? (
        <>
          {Boolean(newOnes.length) && (
            <p class="fr-thread__newline"><span>{t('frame.thread.newCount', { n: newOnes.length })}</span> <a class="fr-link" href={`#post-${newOnes[0].id}`}>{t('frame.thread.jumpNew')}</a></p>
          )}
          <ThreadSummary title={x.title ?? ''} replies={newOnes} />
          {branches()}
        </>
      ) : (
        <>
          {Boolean(read) && (showRead
            ? <><button type="button" class="fr-thread__readbar" aria-expanded="true" onClick={() => setShowRead(false)}><Icon name="up" />{t('frame.thread.foldRead', { n: read })}</button>{replies.slice(0, read).map((p) => post(p))}</>
            : <button type="button" class="fr-thread__readbar" aria-expanded="false" onClick={() => setShowRead(true)}><Icon name="chev" />{t('frame.thread.readCount', { n: read })}</button>)}
          {Boolean(newOnes.length) && <p class="fr-thread__newline"><span>{t('frame.thread.newStart')}</span></p>}
          <ThreadSummary title={x.title ?? ''} replies={newOnes} />
          {newOnes.map((p) => post(p))}
          {!newOnes.length && Boolean(replies.length) && <p class="fr-thread__newline is-quiet"><span>{t('frame.thread.caughtUp')}</span></p>}
        </>
      )}
      <div class="fr-thread__end fr-hint" ref={end}>{t('frame.thread.end')}{site ? ` · ${t('frame.thread.readFrom', { site })}` : ''}</div>
    </article>
  );
}
