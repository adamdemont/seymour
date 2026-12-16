// Add (0.7; screens.md, Add; prototype round 1): paste a link and Seymour finds the feed
// there, says which section it goes in (you can change it), and follows it; what it holds
// comes in at once. The same sheet from anywhere: the panel, the phone's header, and each
// section's own Add (which starts it in that section). Social handles, channel names and
// podcast search come with their sections' slices.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { completeAddress, feedLinks } from '@core/addresses.js';
import { calendarAddress, calendarLinks, eventsCalendarIcal } from '@core/calendar-links.js';
import { sectionOf, podcastByContent } from '@db/v2/opml.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchFeed, storeNew, noteChecked } from './checker.js';
import { navigate } from './router.js';
import { CONTENT } from './sections.js';
import { Icon } from './Icon.jsx';
import { AddArticle } from './AddArticle.jsx';
import { FollowShow, AddEpisode } from './AddPodcast.jsx';
import { AddEvent } from './AddEvent.jsx';
import { EventsByName } from './EventsByName.jsx';
import { findCalendars } from './calendar-finder.js';
import { refreshEventDates } from './event-dates.js';
import { isName, searchByName, youtubeFeedFor } from './name-search.js';
import { youtubePlaylistOf, loadYouTubeVideos } from './youtube-history.js';
import { forumOf, forumName, isReddit } from '@core/forum-platform.js';
import { FollowForum, AddThread } from './AddForum.jsx';
import { forumsByName, findForum } from './forum-finder.js';
import { FollowSocial, AddSocialPost, ImportFollows } from './AddSocial.jsx';
import { lazyScreen } from './lazy.js';
import { socialAddress, accountsNamed } from './social-finder.js';

const StarterSheet = lazyScreen(() => import('./Starters.jsx').then((m) => m.StarterSheet));

import { addOpen } from './add-open.js';
import { hintsFor } from './module-hints.js';
import { startAdd } from './start-add.js';
import { isOn, switchOff } from './sections-on.js';
export { addOpen };

/** Modules whose screen opens its own add form with what was typed (app/start-add.js). */
const TAKES = new Set(['gifts', 'books', 'pets', 'medical', 'devices', 'websites', 'updates', 'weather', 'places', 'sports', 'products', 'documents', 'trips', 'flights']);

/**
 * Follow anything (December 16): the modules that could keep what's typed, offered as you
 * type (app/module-hints.js), worked out on this device. Choosing one turns its module on
 * when it's off and opens its add form with what you typed.
 * @param {{ text: string, onPick: (h: import('./module-hints.js').Hint) => void }} props
 */
function ModuleHints({ text, onPick }) {
  const hints = hintsFor(text);
  if (!hints.length) return null;
  return (
    <div class="fr-add__keep">
      <h3 class="fr-add__keephead" id="fr-add-keep">{t('frame.add.keepIn')}</h3>
      <ul class="fr-options" aria-labelledby="fr-add-keep">
        {hints.map((h) => (
          <li key={`${h.module}:${h.tab}`}>
            <button type="button" class="fr-option" onClick={() => onPick(h)}>
              <Icon name={h.module} />
              <span class="fr-option__text">
                <span class="fr-option__title">{t(`frame.add.hint.${h.why}`)}</span>
                <span class="fr-hint">{t(`frame.add.hint.${h.why}.text`)}{isOn(h.module) ? '' : `. ${t('frame.add.turnsOn', { module: t(`frame.section.${h.module}`) })}`}</span>
              </span>
              <Icon name="chev" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The ways into a section's Add, when it has more than one: mode, icon, words. */
const PICKS = /** @type {Record<string, ['feed' | 'article' | 'topic' | 'page' | 'show' | 'episode' | 'event' | 'forum' | 'thread' | 'account' | 'post' | 'import', string, string][]>} */ ({
  social: [['account', 'social', 'frame.addSocial.pick.account'], ['post', 'ext', 'frame.addSocial.pick.post'], ['import', 'people', 'frame.addSocial.pick.import']],
  forums: [['forum', 'forums', 'frame.addForum.pick.forum'], ['thread', 'ext', 'frame.addForum.pick.thread']],
  events: [['feed', 'events', 'frame.addEvent.pick.calendar'], ['event', 'ext', 'frame.addEvent.pick.event']],
  articles: [['feed', 'articles', 'frame.addArticle.pick.feed'], ['article', 'ext', 'frame.addArticle.pick.article'], ['topic', 'search', 'frame.addArticle.pick.topic'], ['page', 'eye', 'frame.addArticle.pick.page']],
  podcasts: [['show', 'podcasts', 'frame.addPodcast.pick.show'], ['episode', 'ext', 'frame.addPodcast.pick.episode']],
  videos: [['feed', 'videos', 'frame.addVideo.pick.channel']],
});

const KIND = { articles: 'Site', events: 'Calendar', forums: 'Forum', social: 'Account', podcasts: 'Show', videos: 'Channel' };
const WELL_KNOWN = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom.xml', '/index.xml', '/feed.json'];

/** @typedef {{ url: string, feed: any, result: any, section: string, platform: string | null, following: { key: string, section: string } | null, name?: string, kind?: string }} Found */
/** @typedef {Awaited<ReturnType<typeof searchByName>> & { forums: import('./forum-finder.js').NamedForum[], people: Awaited<ReturnType<typeof accountsNamed>> }} Named */

/** Watch a page for changes (6.10; app/AddPageWatch.jsx), loaded when it's chosen. @param {{ onClose: () => void, start?: string }} props */
function LazyPage(props) {
  const [C, setC] = useState(/** @type {any} */ (null));
  useEffect(() => { import('./AddPageWatch.jsx').then((m) => setC(() => m.AddPageWatch)).catch((e) => console.error('Watch a page', e)); }, []);
  return C ? <C {...props} /> : <div class="fr-sheet__body" aria-busy="true" />;
}

/**
 * Follow a topic (6.11; app/AddTopic.jsx), loaded when it's chosen, out of the first download.
 * @param {any} props
 */
function LazyTopic(props) {
  const [C, setC] = useState(/** @type {any} */ (null));
  useEffect(() => { import('./AddTopic.jsx').then((m) => setC(() => m.AddTopic)).catch((e) => console.error('Follow a topic', e)); }, []);
  return C ? <C {...props} /> : <div class="fr-sheet__body" aria-busy="true" />;
}

/** A feed's section: by its address, and when that says no more than Articles, by what it holds (its audio). @param {string} url @param {any} feed */
function guessByAddressThenContent(url, feed) {
  const byAddress = sectionOf(url, feed.title ?? '');
  return byAddress.section === 'Articles' ? podcastByContent(feed) ?? byAddress : byAddress;
}

/** The feeds at what was pasted: the address itself, the feeds a page names, then the usual places. @param {string} raw @param {string | null} [section] */
export async function find(raw, section = null) {
  // A YouTube handle on its own ("@name") is its channel's page.
  const handle = /^@[\w.-]{3,}$/.test(raw.trim()) ? `https://www.youtube.com/${raw.trim()}` : null;
  // A calendar as people paste it: webcal, Google Calendar, Meetup; Facebook and Eventbrite say why not.
  const cal = calendarAddress(raw);
  if (cal && 'error' in cal) return { error: cal.error, found: [] };
  const address = cal?.url ?? handle ?? completeAddress(raw);
  if (!address) return { error: 'invalid', found: [] };
  // Reddit has closed itself to apps like Seymour (decision 6).
  if (isReddit(address)) return { error: 'reddit', found: [] };
  // YouTube: its channel's feed, looked up, rather than its page read.
  const yt = await youtubeFeedFor(address);
  if (/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(address) && !/\/feeds\/videos\.xml/.test(address) && !yt) return { error: 'youtube', found: [] };
  const first = await fetchFeed({ url: yt ?? address, fresh: true });
  /** @type {{ url: string, r: any }[]} */ let hits = [];
  if (first.ok && first.feed) hits = [{ url: first.finalUrl ?? address, r: first }];
  else if (first.code !== 'feed.not-a-feed') return { error: 'unreachable', found: [] };
  else {
    const base = first.finalUrl ?? address;
    const named = first.html ? [...feedLinks(first.html, base).map((l) => l.url), ...calendarLinks(first.html, base)] : [];
    const tries = named.length ? named.slice(0, 8) : WELL_KNOWN.map((p) => new URL(p, new URL(base).origin).href);
    const results = await Promise.all(tries.map(async (url) => ({ url, r: await fetchFeed({ url, fresh: true }) })));
    hits = results.filter((x) => x.r.ok && x.r.feed).map((x) => ({ url: x.r.finalUrl ?? x.url, r: x.r }));
  }
  // The Events Calendar's RSS has no dates in it: the same events as iCal instead.
  hits = await Promise.all(hits.map(async (h) => {
    const ical = eventsCalendarIcal(h.url, h.r.feed);
    if (!ical) return h;
    const c = await fetchFeed({ url: ical, fresh: true });
    return c.ok && c.feed?.format === 'iCal' && c.feed.items?.length ? { url: c.finalUrl ?? ical, r: c } : h;
  }));
  // From Events, a site with no calendar on its first page: look on its events pages and
  // where event plugins publish one.
  // From anywhere else, a page with no feed at all gets the same look for a calendar.
  if ((section === 'events' && !hits.some((h) => h.r.feed?.format === 'iCal')) || (!section && !hits.length)) {
    const cals = await findCalendars(first.finalUrl ?? address).catch(() => []);
    hits.push(...cals.map((c) => ({ url: c.url, r: c.result })));
  }
  /** @type {Found[]} */ const found = [];
  for (const h of hits) {
    if (found.some((f) => f.url === h.url)) continue;
    const forum = h.r.feed.format === 'iCal' ? null : forumOf(h.url, h.r.feed);
    const guess = h.r.feed.format === 'iCal' ? { section: 'Events', platform: null }
      : forum && forum !== 'Forum' ? { section: 'Forums', platform: forum } : forum ? { section: 'Forums', platform: null } : guessByAddressThenContent(h.url, h.r.feed);
    const following = /** @type {any} */ (await library.query('frame.sourceByAddress', { address: h.url }));
    found.push({ url: h.url, feed: h.r.feed, result: h.r, section: guess.section.toLowerCase(), platform: guess.platform, following });
  }
  return { error: found.length ? null : 'none', found };
}

/** Follows a feed that was found, in the section chosen, and brings what it holds. @param {Found} f */
export async function followFound(f) {
  const now = Date.now();
  const name = f.name ?? (f.section === 'forums' ? forumName(f.feed.title) || new URL(f.url).hostname.replace(/^www\./, '') : f.feed.title || new URL(f.url).hostname);
  const s = await store.followSource({ section: /** @type {any} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' })[f.section],
    kind: f.kind ?? /** @type {any} */ (KIND)[f.section], name, address: f.url, format: f.feed.format === 'RSS 1.0' ? 'RSS' : f.feed.format, website: f.feed.link ?? undefined,
    platform: f.platform ?? undefined, imageUrl: f.feed.image ?? undefined, now });
  await library.change(s.changes);
  let added = await storeNew({ key: s.key, section: f.section, kind: f.kind ?? /** @type {any} */ (KIND)[f.section], name, address: f.url, platform: f.platform }, f.feed, now);
  await noteChecked(s.key, f.result, now);
  if (f.section === 'events') await refreshEventDates().catch(() => 0);
  // A YouTube channel starts with its newest 50, not only the feed's 15 (best effort).
  if (f.section === 'videos' && youtubePlaylistOf(f.url)) added += (await loadYouTubeVideos({ key: s.key, name, address: f.url }, { now }).catch(() => ({ added: 0 }))).added;
  return { name, added, key: s.key, section: f.section, items: f.feed.items?.length ?? 0 };
}

/**
 * What a search by name found, by kind: sites to look in for feeds, shows and channels to follow.
 * @param {{ named: Named, busy: string, onSite: (url: string) => void, onForum: (url: string) => void, onFollow: (url: string, section: string, platform: string | null, name?: string) => void,
 *   onAccount: (address: string) => void }} props
 */
function NamedResults({ named, busy, onSite, onForum, onFollow, onAccount }) {
  const host = (/** @type {string} */ u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  return (
    <div class="fr-named">
      {named.people.length > 0 && (
        <section aria-labelledby="fr-named-people">
          <h3 class="fr-label" id="fr-named-people">{t('frame.add.named.people')}</h3>
          <ul class="fr-rows">
            {named.people.map((p) => (
              <li key={p.address} class="fr-rows__row">
                {p.avatar ? <img class="fr-social-tick__pic" src={p.avatar} alt="" width={28} height={28} loading="lazy" referrerPolicy="no-referrer" /> : null}
                <div class="fr-rows__body"><p class="fr-rows__title">{p.name || p.handle}</p><p class="fr-rows__meta">{[p.handle, p.network, p.bio].filter(Boolean).join(' · ')}</p></div>
                <button type="button" class="fr-btn" disabled={!!busy} onClick={() => onAccount(p.address)}>{t('frame.addSocial.see')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {named.forums.length > 0 && (
        <section aria-labelledby="fr-named-forums-main">
          <h3 class="fr-label" id="fr-named-forums-main">{t('frame.add.named.forums')}</h3>
          <ul class="fr-rows">
            {named.forums.map((f) => (
              <li key={f.url} class="fr-rows__row">
                <div class="fr-rows__body"><p class="fr-rows__title">{f.name}</p><p class="fr-rows__meta">{[f.by, f.about, f.count ? t('frame.addForum.members', { n: f.count }) : null].filter(Boolean).join(' · ')}</p></div>
                {f.look
                  ? <button type="button" class="fr-btn" disabled={!!busy} onClick={() => onForum(f.url)}>{busy === f.url ? t('frame.add.finding') : t('frame.addForum.findForum')}</button>
                  : <button type="button" class="fr-btn fr-btn--primary" disabled={!!busy} onClick={() => onFollow(f.url, 'forums', f.platform, f.name)}>{busy === f.url ? t('frame.add.finding') : t('frame.add.follow')}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {named.channels.length > 0 && (
        <section aria-labelledby="fr-named-channels">
          <h3 class="fr-label" id="fr-named-channels">{t('frame.add.named.channels')}</h3>
          <ul class="fr-rows">
            {named.channels.map((c) => (
              <li key={c.url} class="fr-rows__row">
                {c.image ? <img class="fr-ep__art" src={c.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span class="fr-ep__art fr-ep__art--none" />}
                <div class="fr-rows__body"><p class="fr-rows__title">{c.title}</p><p class="fr-rows__meta">{t('frame.add.named.youtube', { handle: c.handle })}</p></div>
                <button type="button" class="fr-btn fr-btn--primary" disabled={!!busy} onClick={() => onFollow(c.url, 'videos', 'YouTube')}>{busy === c.url ? t('frame.add.finding') : t('frame.add.follow')}</button>
              </li>
            ))}
            {named.channels.flatMap((c) => c.playlists.map((p) => (
              <li key={p.url} class="fr-rows__row fr-named__playlist">
                {p.image ? <img class="fr-ep__art" src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span class="fr-ep__art fr-ep__art--none" />}
                <div class="fr-rows__body"><p class="fr-rows__title">{p.title}</p><p class="fr-rows__meta">{t('frame.add.named.playlist', { channel: c.title, n: p.count })}</p></div>
                <button type="button" class="fr-btn" disabled={!!busy} onClick={() => onFollow(p.url, 'videos', 'YouTube')}>{busy === p.url ? t('frame.add.finding') : t('frame.add.follow')}</button>
              </li>
            )))}
          </ul>
        </section>
      )}
      {named.shows.length > 0 && (
        <section aria-labelledby="fr-named-shows">
          <h3 class="fr-label" id="fr-named-shows">{t('frame.add.named.shows')}</h3>
          <ul class="fr-rows">
            {named.shows.map((p) => (
              <li key={p.url} class="fr-rows__row">
                {p.image ? <img class="fr-ep__art" src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span class="fr-ep__art fr-ep__art--none" />}
                <div class="fr-rows__body"><p class="fr-rows__title">{p.title}</p><p class="fr-rows__meta">{[p.author, p.episodeCount ? t('frame.addPodcast.episodes', { n: p.episodeCount }) : null].filter(Boolean).join(' · ')}</p></div>
                <button type="button" class="fr-btn fr-btn--primary" disabled={!!busy} onClick={() => onFollow(p.url, 'podcasts', null)}>{busy === p.url ? t('frame.add.finding') : t('frame.add.follow')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {named.sites.length > 0 && (
        <section aria-labelledby="fr-named-sites">
          <h3 class="fr-label" id="fr-named-sites">{t('frame.add.named.sites')}</h3>
          <ul class="fr-rows">
            {named.sites.map((site) => (
              <li key={site.url} class="fr-rows__row">
                <div class="fr-rows__body"><p class="fr-rows__title">{site.title}</p><p class="fr-rows__meta">{[host(site.url), site.description].filter(Boolean).join(' · ')}</p></div>
                <button type="button" class="fr-btn" onClick={() => onSite(site.url)}>{t('frame.add.named.findFeeds')}</button>
              </li>
            ))}
          </ul>
          <p class="fr-hint">{t('frame.add.named.credit')}</p>
        </section>
      )}
    </div>
  );
}

export function AddSheet() {
  const open = addOpen.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const formRef = useRef(/** @type {HTMLFormElement | null} */ (null));
  const [text, setText] = useState('');
  const [phase, setPhase] = useState(/** @type {'idle' | 'finding' | 'found' | 'done'} */ ('idle'));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [found, setFound] = useState(/** @type {Found[]} */ ([]));
  const [done, setDone] = useState(/** @type {{ name: string, added: number, key: string, section: string, items?: number } | null} */ (null));
  // A section with more than one way in asks first (prototype round 1): Articles (a blog, or
  // one article from a link), Podcasts (a show, or one episode from a link).
  const [mode, setMode] = useState(/** @type {'pick' | 'feed' | 'article' | 'topic' | 'page' | 'show' | 'episode' | 'event' | 'forum' | 'thread' | 'account' | 'post' | 'import' | 'starters'} */ ('feed'));
  const [threadStart, setThreadStart] = useState('');
  const [pageStart, setPageStart] = useState('');
  const [socialStart, setSocialStart] = useState('');
  const reset = () => { setText(''); setPhase('idle'); setError(null); setFound([]); setDone(null); setNamed(null); setEventQuery(''); setSocialStart(''); setPageStart(''); setMode(addOpen.value?.mode ?? (PICKS[addOpen.value?.section ?? ''] ? 'pick' : 'feed')); };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      reset();
      d.showModal();
      // Opened with something to find (Search's Follow): it's typed in and found at once.
      // A Follow anything example opens with its words typed in and its modules offered, unfound (find: false).
      if (open.text) { setText(open.text); if (open.find !== false) setTimeout(() => formRef.current?.requestSubmit(), 60); }
    }
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { addOpen.value = null; };
  const [eventQuery, setEventQuery] = useState('');
  const [named, setNamed] = useState(/** @type {Named | null} */ (null));
  // From the main Add: how many calendars the search by name found, once it's done.
  const [calendarsFound, setCalendarsFound] = useState(/** @type {number | null} */ (null));
  // Nothing at all only when both searches are done, whichever finishes last.
  useEffect(() => {
    if (addOpen.value?.section || !named || calendarsFound !== 0) return;
    if (!named.sites.length && !named.shows.length && !named.channels.length && !named.forums.length && !named.people.length) setError(named.answered ? 'noNames' : 'searchDown');
  }, [named, calendarsFound]);
  const [busy, setBusy] = useState('');
  const submit = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPhase('finding');
    setError(null);
    setNamed(null);
    setCalendarsFound(null);
    setFound([]);
    setEventQuery('');
    try {
      // A handle, a hashtag, a profile or a post on a social network: Social's own Add.
      const social = calendarAddress(text) ? null : socialAddress(text);
      if (social && !('error' in social)) {
        setSocialStart('post' in social ? social.post : text.trim());
        setPhase('idle');
        setMode('post' in social ? 'post' : 'account');
        return;
      }
      // Words, not an address: search for it by name (a Google Calendar's ID is an address).
      if (isName(text) && !calendarAddress(text)) {
        const section = addOpen.value?.section ?? null;
        // From Events: places and sites by that name, each looked on for its calendar.
        if (section === 'events') { setEventQuery(text.trim()); setPhase('idle'); return; }
        // From the main Add, calendars by that name are looked for alongside everything else.
        if (!section) setEventQuery(text.trim());
        // From the main Add, forums and social accounts by that name too.
        const [found_, forums, people] = await Promise.all([searchByName(text, section), section ? Promise.resolve([]) : forumsByName(text).catch(() => []),
          section ? Promise.resolve([]) : accountsNamed(text.trim()).catch(() => [])]);
        const n = { ...found_, forums, people };
        setNamed(n);
        const none = !n.sites.length && !n.shows.length && !n.channels.length && !n.forums.length && !n.people.length;
        // Calendars may still turn up: whether there's nothing at all is said when they're done.
        // But when the searches through Seymour's server didn't answer, say so now, so only
        // calendars coming back isn't taken for nothing else being there.
        if (!section && none) { setError(n.answered ? null : 'searchPartDown'); setPhase('idle'); return; }
        if (!section && !n.answered) { setError('searchPartDown'); setPhase('idle'); return; }
        // From Videos, a name is tried as a channel's handle: say so when there's none.
        setError(!none ? null : section === 'videos' ? 'noHandle' : !n.answered ? 'searchDown' : 'noNames');
        setPhase('idle');
        return;
      }
      await findAt(text.trim());
    } catch (err) {
      // Whatever went wrong, say so rather than sit there.
      console.error('Add', err);
      setError('unreachable');
      setPhase('idle');
    }
  };
  /** The feeds at an address, shown to follow. @param {string} address */
  const findAt = async (address) => {
    setPhase('finding');
    const want = addOpen.value?.section;
    const r = await find(address, want ?? null);
    setFound(r.found.map((f) => (want && CONTENT.includes(want) ? { ...f, section: want } : f)));
    setError(r.error);
    setPhase(r.found.length ? 'found' : 'idle');
  };
  /** Follow anything: hands what was typed to a module, switched on if it was off. @param {import('./module-hints.js').Hint} h */
  const keepIn = (h) => {
    if (!isOn(h.module)) switchOff(h.module, true);
    if (TAKES.has(h.module)) startAdd.value = { module: h.module, tab: h.tab, values: h.values ?? {} };
    close();
    navigate(h.tab ? `/${h.module}/${h.tab}` : `/${h.module}`);
  };
  /** A community found by name, looked on for its forum's feed: shown to follow, or why not. @param {string} site */
  const lookForForum = async (site) => {
    setBusy(site);
    setError(null);
    try {
      const r = await findForum(site);
      if (!r.forum) { setError(r.error === 'unreachable' ? 'unreachable' : 'forumNone'); return; }
      const following = /** @type {any} */ (await library.query('frame.sourceByAddress', { address: r.forum.url }));
      setNamed(null);
      setFound([{ url: r.forum.url, feed: r.forum.feed, result: r.forum.result, section: 'forums', platform: r.forum.platform, following, name: r.forum.name }]);
      setPhase('found');
    } catch (err) { console.error('Add', err); setError('unreachable'); } finally { setBusy(''); }
  };
  /** Follows a show, a channel or a forum found by name, straight from its feed. @param {string} url @param {string} section @param {string | null} platform @param {string} [name] what it's called, when its feed doesn't say well */
  const followNamed = async (url, section, platform, name = '') => {
    setBusy(url);
    setError(null);
    try {
      const r = await fetchFeed({ url, fresh: true });
      if (!r.ok || !r.feed) { console.error('Add', r.code, r.reason); setError('unreachable'); return; }
      setDone(await followFound({ url: r.finalUrl ?? url, feed: r.feed, result: r, section, platform, following: null, ...(name ? { name } : {}) }));
      setPhase('done');
    } catch (err) {
      console.error('Add', err);
      setError('unreachable');
    } finally { setBusy(''); }
  };
  const follow = async (/** @type {Found} */ f) => {
    try {
      setDone(await followFound(f));
      setPhase('done');
    } catch (err) {
      console.error('Add', err);
      setError('unreachable');
    }
  };
  const section = addOpen.value?.section ?? '';
  const picks = PICKS[section];
  const fromArticles = section === 'articles';
  const title = mode === 'article' ? t('frame.addArticle.heading') : mode === 'topic' ? t('frame.addTopic.heading') : mode === 'page' ? t('frame.watchPage.heading') : mode === 'show' ? t('frame.addPodcast.showHeading') : mode === 'episode' ? t('frame.addPodcast.episodeHeading')
    : mode === 'event' ? t('frame.addEvent.heading') : mode === 'forum' ? t('frame.addForum.heading') : mode === 'thread' ? t('frame.addForum.threadHeading')
    : mode === 'account' ? t('frame.addSocial.heading') : mode === 'post' ? t('frame.addSocial.postHeading') : mode === 'import' ? t('frame.addSocial.importHeading')
    : mode === 'starters' ? (section ? t('frame.add.startersIn', { section: t(`frame.section.${section}`) }) : t('frame.add.startersTitle'))
    : mode === 'feed' && fromArticles ? t('frame.addArticle.followHeading')
    : mode === 'feed' && section === 'events' ? t('frame.addEvent.followHeading') : t(section ? 'frame.add.title' : 'frame.add.anything');
  const back = (picks && mode !== 'pick' && phase !== 'done') || (!picks && ['article', 'account', 'post', 'starters'].includes(mode))
    ? <button type="button" class="fr-btn fr-btn--quiet fr-back" onClick={() => setMode(picks ? 'pick' : 'feed')}><Icon name="back" />{picks ? t('frame.addArticle.allWays') : t('frame.addArticle.backToFind')}</button>
    : null;
  const followShow = async (/** @type {{ url: string, feed: any, result: any }} */ f, /** @type {boolean} */ played) => {
    const d = await followFound({ ...f, section: 'podcasts', platform: null, following: null });
    // Past episodes as played: only what comes later arrives unplayed.
    if (played) {
      const keys = /** @type {{ key: string }[]} */ (await library.query('source.unreadKeys', { key: d.key })).map((r) => r.key);
      if (keys.length) await library.change(store.markRead(keys, Date.now()));
    }
    return d;
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-add-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-add-title">{title}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      {back}
      {mode === 'pick' && (
        <div class="fr-sheet__body">
          <ul class="fr-options">
            {(picks ?? []).map(([m, icon, words]) => (
              <li key={m}>
                <button type="button" class="fr-option" onClick={() => setMode(m)}>
                  <Icon name={icon} />
                  <span class="fr-option__text"><span class="fr-option__title">{t(words)}</span><span class="fr-hint">{t(`${words}.text`)}</span></span>
                  <Icon name="chev" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mode === 'account' && <FollowSocial onClose={close} start={socialStart} onPost={(url) => { setSocialStart(url); setMode('post'); }} />}
      {mode === 'post' && <AddSocialPost onClose={close} start={socialStart} />}
      {mode === 'starters' && <StarterSheet onClose={close} section={section || null} />}
      {mode === 'import' && <ImportFollows onClose={close} />}
      {mode === 'forum' && <FollowForum onClose={close} onThread={(address) => { setThreadStart(address); setMode('thread'); }} />}
      {mode === 'thread' && <AddThread onClose={close} start={threadStart} />}
      {mode === 'show' && <FollowShow onClose={close} onFollow={followShow} />}
      {mode === 'episode' && <AddEpisode onClose={close} onFollow={followShow} />}
      {mode === 'event' && <AddEvent onClose={close} onFollow={(url, feed, result) => followFound({ url, feed, result, section: 'events', platform: null, following: null })} />}
      {mode === 'page' && <LazyPage onClose={close} start={pageStart} />}
      {mode === 'topic' && <LazyTopic onClose={close} onFollow={(/** @type {string} */ url, /** @type {any} */ feed, /** @type {any} */ result, /** @type {string} */ name) => followFound({ url, feed, result, section: 'articles', platform: null, following: null, name })} />}
      {mode === 'article' && <AddArticle start={text} onClose={close} onFollow={(url, feed, result) => followFound({ url, feed, result, section: 'articles', platform: null, following: null })} />}
      {mode !== 'feed' ? null : phase === 'done' && done ? (
        <div class="fr-sheet__body" role="status">
          <p class="fr-sheet__lead">{t('frame.add.done', { name: done.name, section: t(`frame.section.${done.section}`) })}</p>
          <p class="fr-hint">{done.section === 'events' && !done.added && done.items ? t('frame.add.noDates') : t('frame.add.came', { n: done.added })}</p>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.add.close')}</button>
            <button type="button" class="fr-btn" onClick={reset}>{t('frame.add.another')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { close(); navigate('/following'); }}>{t('frame.screen.following')}</button>
          </div>
        </div>
      ) : (
        <div class="fr-sheet__body">
          <p class="fr-hint">{addOpen.value?.section ? t('frame.add.leadIn', { section: t(`frame.section.${addOpen.value.section}`) }) : t('frame.add.lead')}</p>
          <form class="fr-addform" ref={formRef} onSubmit={submit}>
            <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text}
              placeholder={t('frame.add.placeholder')} aria-label={t('frame.add.what')} aria-describedby={error ? 'fr-add-error' : undefined}
              onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            <button type="submit" class="fr-btn fr-btn--primary" disabled={phase === 'finding'}>{phase === 'finding' ? t('frame.add.finding') : t('frame.add.find')}</button>
          </form>
          {error && <p class="fr-error" id="fr-add-error" role="alert">{t(`frame.add.error.${error}`)}</p>}
          {!section && !found.length && phase !== 'finding' && <ModuleHints text={text} onPick={keepIn} />}
          {!section && !text.trim() && !named && !found.length && (
            <p class="fr-add__starters"><span class="fr-hint">{t('frame.add.notSure')}</span> <button type="button" class="fr-link" onClick={() => setMode('starters')}>{t('frame.add.starters')}</button></p>
          )}
          {error === 'none' && (
            <div class="fr-toolbar">
              <button type="button" class="fr-btn" onClick={() => setMode('article')}>{t('frame.addArticle.instead')}</button>
              <button type="button" class="fr-btn" onClick={() => { setPageStart(text); setMode('page'); }}>{t('frame.addArticle.pageInstead')}</button>
            </div>
          )}
          {Boolean(eventQuery) && !found.length && (
            <EventsByName q={eventQuery} busy={busy} quiet={!addOpen.value?.section}
              onDone={(n) => setCalendarsFound(n)}
              following={async (url) => Boolean(await library.query('frame.sourceByAddress', { address: url }))}
              onFollow={(c) => followNamed(c.url, 'events', null)} />
          )}
          {named && !found.length && <NamedResults named={named} busy={busy} onSite={(url) => { setNamed(null); findAt(url); }} onForum={lookForForum} onFollow={followNamed}
            onAccount={(address) => { setSocialStart(address); setMode('account'); }} />}
          {found.length > 0 && (
            <ul class="fr-rows" aria-label={t('frame.add.foundLabel')}>
              {found.map((f, i) => (
                <li key={f.url} class="fr-rows__row">
                  <div class="fr-rows__body">
                    <p class="fr-rows__title">{f.name || f.feed.title || f.url}</p>
                    <p class="fr-rows__meta">{t('frame.add.items', { n: f.feed.items?.length ?? 0 })}{f.feed.items?.[0]?.publishedAt ? ` · ${t('frame.add.newest', { when: when(Math.max(...f.feed.items.map((/** @type {any} */ x) => x.publishedAt || 0))) })}` : ''} · {f.url}</p>
                  </div>
                  {f.following ? (
                    <span class="fr-badge">{t('frame.add.already')}</span>
                  ) : (
                    <>
                      <select class="fr-select" value={f.section} aria-label={t('frame.add.section', { name: f.feed.title || f.url })}
                        onChange={(e) => setFound(found.map((x, j) => (j === i ? { ...x, section: /** @type {HTMLSelectElement} */ (e.currentTarget).value } : x)))}>
                        {CONTENT.map((id) => <option key={id} value={id}>{t(`frame.section.${id}`)}</option>)}
                      </select>
                      <button type="button" class="fr-btn fr-btn--primary" onClick={() => follow(f)}>{t('frame.add.follow')}</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </dialog>
  );
}
