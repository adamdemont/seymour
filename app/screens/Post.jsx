// A post's page (/social/item/:key; modules/social.md, A post's page; 9.3): who posted it
// and where, who boosted it in, its whole text behind its content warning, every picture
// with its description (a marker when it has none), a poll's results, the post it quotes,
// a link's card with Read in Seymour and Also add to Articles, a date in it to Add to
// Events, its earlier versions when it was edited, and the conversation as a tree where its
// network gives one (Mastodon's context, Bluesky's thread). Like, Boost and Reply open the
// network until an account is connected (step 5). Opening a post marks it read.

import { useWords } from '../words.js';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { extrasOf } from '@core/social-post.js';
import { tree } from '@core/forum-threads.js';
import { dateInText } from '@core/event-text.js';
import { urlKey } from '@db/v2/links.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { ItemText } from '../components/ItemText.jsx';
import { TranslateButton } from '../TranslateButton.jsx';
import { canTranslate, languageName } from '../translate.js';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { FavoriteBar, offerDone } from '../favorites.jsx';
import { say } from '../toast.jsx';
import { refreshEventDates } from '../event-dates.js';
import { conversationOf, editsOf } from '../social-reader.js';
import { AddTaskButton } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import { connectedNetworks, actOn, ACTS, SocialRefused } from '../social-accounts.js';
import { PostBadges, Counts, Pictures, Poll, LinkCard, Quoted, Warned, keepPost, accountPath } from './Social.jsx';
import { remembering } from '../history-pause.js';

const hashtagsOf = (/** @type {any} */ x) => { try { return /** @type {string[]} */ (JSON.parse(x.hashtags ?? '[]')) ?? []; } catch { return []; } };
const out = { target: '_blank', rel: 'noopener noreferrer', referrerPolicy: /** @type {const} */ ('no-referrer') };

/**
 * A link's card, with Read in Seymour (the article added and opened) and Also add to Articles.
 * @param {{ card: any }} props
 */
function CardActions({ card }) {
  const [busy, setBusy] = useState(false);
  const keep = async (/** @type {boolean} */ open) => {
    setBusy(true);
    try {
      const page = urlKey(card.url);
      const have = page ? /** @type {any} */ (await library.query('articles.byUrl', { url: page })) : null;
      let key = have?.key ?? null;
      if (!key) {
        const { articleAt } = await import('../full-text.js');
        const r = await articleAt(card.url);
        const now = Date.now();
        const a = await store.addArticle({ url: r.ok ? r.finalUrl ?? card.url : card.url, title: (r.ok ? r.title : null) || card.title || card.url, author: r.ok ? r.byline ?? null : null,
          publishedAt: r.ok ? r.publishedAt ?? now : now, html: r.ok ? r.html ?? null : null, excerpt: (r.ok ? r.excerpt : null) ?? card.description ?? null,
          imageUrl: (r.ok ? r.image : null) ?? card.image ?? null, words: r.ok ? r.words ?? null : null, now });
        await library.change(a.changes);
        key = a.key;
      }
      if (open) navigate(`/articles/item/${encodeURIComponent(key)}`);
      else say(have ? t('frame.post.alreadyArticle') : t('frame.post.addedArticle'));
    } finally { setBusy(false); }
  };
  return (
    <div class="fr-toolbar fr-post-cardacts">
      <button type="button" class="fr-btn fr-btn--quiet" disabled={busy} onClick={() => keep(true)}><Icon name="articles" />{t('frame.post.readHere')}</button>
      <button type="button" class="fr-btn fr-btn--quiet" disabled={busy} onClick={() => keep(false)}>{t('frame.post.alsoArticles')}</button>
    </div>
  );
}

/** One post of the conversation. @param {{ p: any, depth: number, base: string | null }} props */
function Said({ p, depth, base }) {
  return (
    <article class={`fr-post fr-post--said ${p.here ? 'is-here' : ''}`} style={depth ? { marginInlineStart: `${Math.min(depth, 8) * 18}px` } : undefined}
      aria-label={t('frame.thread.postBy', { author: p.author ?? p.handle ?? t('frame.thread.someone') })} aria-current={p.here ? 'true' : undefined}>
      <header class="fr-post__head">
        <b class="fr-post__author">{p.author ?? p.handle}</b>
        {p.handle && p.author ? <span class="fr-muted">{p.handle}</span> : null}
        {p.here && <span class="fr-badge">{t('frame.post.thisOne')}</span>}
        {p.at ? <time class="fr-muted" dateTime={new Date(p.at).toISOString()} title={exact(p.at)}>{when(p.at)}</time> : null}
        {p.url && !p.here ? <a class="fr-link fr-muted" href={p.url} {...out}><Icon name="ext" /><span class="sy-visually-hidden">{t('frame.post.openThere')}</span></a> : null}
      </header>
      <ItemText html={p.html} base={base} class="fr-post__text" />
    </article>
  );
}

/** A post's page, once its words are in (app/catalog/en-social.js). */
export function PostScreen() {
  return useWords('social') ? <PostScreenHere /> : null;
}

function PostScreenHere() {
  const key = route.value.params.id;
  const x = /** @type {any} */ (useQuery('social.item', { key }).result.value);
  const [convo, setConvo] = useState(/** @type {{ posts: any[], editedAt: number | null, history: boolean } | null | undefined} */ (undefined));
  const [versions, setVersions] = useState(/** @type {{ at: number, html: string }[] | null} */ (null));
  const [nets, setNets] = useState(/** @type {Set<string>} */ (new Set()));
  const [done, setDone] = useState(/** @type {Set<string>} */ (new Set()));
  // Translate (9.9): the post's words in this device's language, on the device.
  const textBox = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [translatedAs, setTranslated] = useState(/** @type {{ from: string, key: string } | null} */ (null));
  const [version, setVersion] = useState(0);
  const translated = translatedAs && translatedAs.key === x?.key ? translatedAs.from : null;
  const untranslate = () => { setTranslated(null); setVersion((v) => v + 1); };
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState('');
  const [acting, setActing] = useState('');
  useEffect(() => { connectedNetworks().then(setNets).catch(() => 0); }, []);

  // Opening a post reads it; it stays in the list it came from under Unread.
  useEffect(() => { if (x?.key) { keepPost(x.key); if (!x.readAt && remembering()) library.change(store.markRead(x.key, Date.now())); } }, [x?.key]);
  useEffect(() => {
    if (!x?.key) return undefined;
    let gone = false;
    setConvo(undefined);
    setVersions(null);
    setDone(new Set());
    setReplying(false);
    conversationOf({ network: x.network, url: x.url, externalId: x.externalId }).then((c) => { if (!gone) setConvo(c); }).catch(() => { if (!gone) setConvo(null); });
    return () => { gone = true; };
  }, [x?.key]);

  if (x === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (x === null || x.inTrash) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.post.gone')}</h1>
        <Empty title={t('frame.post.gone')}><a class="fr-btn" href={href('/social')}>{t('frame.section.social')}</a></Empty>
      </div>
    );
  }
  const now = Date.now();
  const extras = extrasOf(x.media);
  const date = x.content || x.summary ? dateInText(x.content ?? x.summary, { ref: x.publishedAt }) : null;
  const tags = hashtagsOf(x);
  const others = convo?.posts.filter((p) => !p.here) ?? [];
  const addEvent = async () => {
    if (!date) return;
    const k = await store.occasionKey('post', x.key);
    await library.change([store.occasion({ key: k, originKey: x.key, title: x.title, startsAt: date.startsAt, endsAt: date.endsAt, allDay: date.allDay, onlineUrl: x.url ?? null, now: Date.now() }).change]);
    await refreshEventDates([k]).catch(() => 0);
    say(t('frame.post.addedEvent', { when: exact(date.startsAt) }));
  };
  const network = x.network ?? '';
  // With your account on its network connected, Like, Boost, Bookmark and Reply happen from here.
  const mine = nets.has(network) ? ACTS[network] ?? [] : [];
  const act = async (/** @type {'like' | 'boost' | 'bookmark' | 'reply'} */ a, text = '') => {
    setActing(a);
    try {
      await actOn({ network, url: x.url, externalId: x.externalId }, a, text);
      setDone(new Set([...done, a]));
      if (a === 'reply') { setReplying(false); setReply(''); }
      say(t(`frame.post.did.${a}`, { network }));
    } catch (e) { say(t(`frame.connect.error.${e instanceof SocialRefused ? e.code : 'unreachable'}`)); } finally { setActing(''); }
  };
  return (
    <article class="fr-screen fr-post-page" aria-labelledby="fr-title">
      {x.boostedBy && <p class="fr-hint fr-post-boostline">{`↻ ${t('frame.social.boostedBy', { who: x.boostedBy })}`}</p>}
      <header class="fr-post-page__head">
        <h1 class="fr-player__title" id="fr-title" tabIndex={-1}>{x.author ?? x.account}</h1>
        <p class="fr-reader__byline">
          <span class="fr-muted">{x.account}</span>
          <PostBadges p={x} />
          {x.sourceKey ? <a class="fr-link fr-plain" href={href(accountPath(x.sourceKey))}>{x.sourceName}</a> : null}
          <time dateTime={new Date(x.publishedAt).toISOString()} title={exact(x.publishedAt)}>{when(x.publishedAt, now)}</time>
          {x.language ? <span class="fr-muted" lang={x.language}>{x.language}</span> : null}
        </p>
      </header>
      <div class="fr-toolbar">
        {!mine.length && x.url && (/** @type {const} */ (['like', 'boost', 'reply'])).map((a) => (
          <a key={a} class="fr-btn fr-btn--quiet" href={x.url} {...out} title={t('frame.post.onNetwork', { network })}><Icon name={a === 'reply' ? 'forums' : a === 'boost' ? 'social' : 'saved'} />{t(`frame.post.${a}`)}</a>
        ))}
        {mine.map((a) => (
          <button key={a} type="button" class="fr-btn fr-btn--quiet" aria-pressed={a === 'reply' ? replying : done.has(a)} disabled={Boolean(acting) || (a !== 'reply' && done.has(a))}
            onClick={() => (a === 'reply' ? setReplying(!replying) : act(/** @type {any} */ (a)))}>
            <Icon name={a === 'reply' ? 'forums' : a === 'boost' ? 'social' : a === 'bookmark' ? 'saved' : 'check'} />{t(`frame.post.${a}`)}
          </button>
        ))}
        <FavoriteBar x={x} />
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { library.change(store.markRead(x.key, x.readAt ? null : Date.now())); if (x.readAt) navigate('/social'); }}>
          <Icon name="check" />{x.readAt ? t('frame.thread.markUnread') : t('frame.thread.markRead')}
        </button>
        <AddTaskButton item={{ key: x.key, title: x.title, section: 'social' }} />
        <WriteAboutButton item={{ key: x.key, title: x.title }} />
        {canTranslate() && (x.content ?? x.summary) && <TranslateButton language={x.language} text={() => textBox.current} translated={translated} done={(from) => setTranslated({ from, key: x.key })} original={untranslate} />}
        {x.url && <a class="fr-btn fr-btn--quiet" href={x.url} {...out}><Icon name="ext" />{t('frame.post.openOn', { network })}</a>}
      </div>
      {!mine.length && <p class="sy-visually-hidden">{t('frame.post.actsHelp', { network })}</p>}
      {replying && (
        <form class="fr-post-reply" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) act('reply', reply.trim()); }}>
          <textarea class="fr-input" rows={3} value={reply} aria-label={t('frame.post.replyAs', { network })} placeholder={t('frame.post.replyPlaceholder', { who: x.account ?? '' })}
            onInput={(e) => setReply(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
          <div class="fr-toolbar">
            <button type="submit" class="fr-btn fr-btn--primary" disabled={acting === 'reply' || !reply.trim()}>{t('frame.post.send')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setReplying(false)}>{t('frame.post.cancel')}</button>
          </div>
        </form>
      )}
      {extras.replyTo && <p class="fr-hint">{extras.replyTo.url ? <a class="fr-link" href={extras.replyTo.url} {...out}>{t('frame.social.replyingTo', { who: extras.replyTo.handle ?? '' })}</a> : t('frame.social.replyingTo', { who: extras.replyTo.handle ?? '' })}</p>}
      <div class="fr-post-page__body">
        <Warned p={x}>
          {translated && (
            <p class="fr-reader__note" role="status">
              {t('frame.reader.translated', { language: languageName(translated) })}
              <button type="button" class="fr-link" onClick={untranslate}>{t('frame.reader.untranslate')}</button>
            </p>
          )}
          <div ref={textBox} key={`${x.key}:${version}`}><ItemText html={x.content ?? x.summary} base={x.url} class="fr-post-page__text" /></div>
          <Pictures pictures={extras.pictures} full />
          {extras.poll && <Poll poll={extras.poll} />}
          {extras.quote && <Quoted quote={extras.quote} />}
          {extras.card && <><LinkCard card={extras.card} /><CardActions card={extras.card} /></>}
        </Warned>
      </div>
      {date && (
        <p class="fr-reader__note">
          {t('frame.post.dateIn', { when: exact(date.startsAt) })}
          <button type="button" class="fr-link fr-budget__off" onClick={addEvent}>{t('frame.videos.addToEvents')}</button>
        </p>
      )}
      <footer class="fr-post-foot">
        <span class="fr-post-tags">{tags.map((h) => <span key={h} class="fr-chip fr-chip--small">{`#${h}`}</span>)}</span>
        <Counts p={x} />
      </footer>
      {convo?.history && (
        <section class="fr-post-page__edits" aria-labelledby="fr-post-edits">
          <p class="fr-hint" id="fr-post-edits">
            {t('frame.post.edited', { when: convo.editedAt ? exact(convo.editedAt) : '' })}
            {!versions && <button type="button" class="fr-link fr-budget__off" onClick={() => editsOf(x.url).then(setVersions).catch(() => setVersions([]))}>{t('frame.post.showEdits')}</button>}
          </p>
          {versions && (versions.length ? (
            <ol class="fr-post-page__versions">
              {versions.map((v, i) => <li key={i}><p class="fr-hint">{exact(v.at)}</p><ItemText html={v.html} base={x.url} /></li>)}
            </ol>
          ) : <p class="fr-hint">{t('frame.post.noEdits')}</p>)}
        </section>
      )}
      <section class="fr-post-page__convo" aria-labelledby="fr-post-convo">
        <h2 class="fr-label" id="fr-post-convo">{t('frame.post.conversation')}</h2>
        {convo === undefined && <p class="fr-hint" role="status">{t('frame.post.reading', { network })}</p>}
        {convo === null && <p class="fr-hint">{t('frame.post.noConvo', { network })}</p>}
        {Boolean(convo) && !others.length && <p class="fr-hint">{t('frame.post.alone')}</p>}
        {Boolean(convo) && Boolean(others.length) && tree(convo?.posts ?? []).map((n) => <Said key={n.post.id} p={n.post} depth={n.depth} base={x.url} />)}
      </section>
      {x.sourceKey && <p class="fr-hint"><a class="fr-link" href={href(accountPath(x.sourceKey))}>{t('frame.post.moreFrom', { name: x.sourceName })}</a></p>}
    </article>
  );
}

