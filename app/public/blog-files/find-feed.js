// The feed finder in "How to find any site's feed": an address in, its feeds out. It looks
// the way Seymour does (app/Add.jsx, find): the address itself, the feeds its page names,
// then the usual places.
import { ago, ask, closedSite, completeAddress, copyButton, el, feedLinks, readFeed } from './feeds.js';

const USUAL = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom.xml', '/index.xml', '/feed.json'];
const form = /** @type {HTMLFormElement} */ (document.getElementById('finder'));
const box = /** @type {HTMLInputElement} */ (document.getElementById('site'));
const out = /** @type {HTMLElement} */ (document.getElementById('found'));
/** @type {AbortController | null} */ let asking = null;

const say = (/** @type {(Node | string)[]} */ ...kids) => out.replaceChildren(...kids);
const note = (/** @type {string} */ strong, /** @type {string} */ rest) => el('p', { class: 'verdict' }, el('strong', {}, strong), ` ${rest}`);

/** YouTube's own address for a channel's feed. @param {string} address @param {AbortSignal} signal */
async function youtube(address, signal) {
  const u = new URL(address); const host = u.hostname.replace(/^(www|m|music)\./, '');
  if (host !== 'youtube.com' && host !== 'youtu.be') return null;
  if (u.pathname === '/feeds/videos.xml') return address;
  const feed = (/** @type {string} */ q) => `https://www.youtube.com/feeds/videos.xml?${q}`;
  const list = u.searchParams.get('list'); if (u.pathname === '/playlist' && list) return feed(`playlist_id=${encodeURIComponent(list)}`);
  const id = /^\/channel\/(UC[\w-]{20,})/.exec(u.pathname)?.[1]; if (id) return feed(`channel_id=${id}`);
  const handle = /^\/(@[\w.-]{3,})/.exec(u.pathname)?.[1]; const video = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0] : u.searchParams.get('v');
  const q = handle ? `handle=${encodeURIComponent(handle)}` : video ? `video=${encodeURIComponent(video)}` : ''; if (!q) return '';
  const r = await fetch(`/api/svc/youtube/channel?${q}`, { credentials: 'omit', signal }); const j = r.ok ? await r.json() : null;
  return j?.channelId ? feed(`channel_id=${encodeURIComponent(j.channelId)}`) : '';
}

/** @param {{ url: string, feed: NonNullable<ReturnType<typeof readFeed>> }} hit */
function card({ url, feed }) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return el('li', { class: 'hit' },
    el('h3', {}, feed.title || host),
    feed.posts.length ? el('ul', { class: 'newest' }, ...feed.posts.map((p) => el('li', {}, el('span', {}, p.title), p.at ? el('small', {}, ago(p.at)) : null))) : el('p', {}, 'It has no posts in it right now.'),
    el('div', { class: 'address' }, el('code', {}, url), copyButton(url, 'Copy address')));
}

/** @param {string} raw */
async function find(raw) {
  asking?.abort(); const mine = new AbortController(); asking = mine; const { signal } = mine;
  const address = completeAddress(raw); box.setAttribute('aria-invalid', String(!address));
  if (!address) { say(note('That doesn’t look like an address.', 'Type it the way you see it at the top of your browser, like nasa.gov.')); return; }
  const closed = closedSite(address);
  if (closed) { say(note(`${closed.name} has no feeds.`, closed.instead)); return; }
  const host = new URL(address).hostname.replace(/^www\./, '');
  out.setAttribute('aria-busy', 'true'); say(el('p', { class: 'looking' }, `Looking on ${host}…`));
  try {
    const yt = await youtube(address, signal);
    if (yt === '') { say(note('That isn’t a channel page.', 'Open the channel itself, or type its @name.')); return; }
    const first = await ask(yt ?? address, signal);
    if (signal.aborted) return;
    if (first.busy) { say(note('That was a lot of looking.', 'Wait a minute, then try again.')); return; }
    /** @type {{ url: string, feed: any }[]} */ let hits = []; let looked = '';
    const itself = first.ok ? readFeed(first.text) : null;
    if (itself) hits = [{ url: first.url, feed: itself }];
    else {
      const named = first.ok ? [...new Set(feedLinks(first.text, first.url).map((l) => l.url))].slice(0, 6) : [];
      const tries = named.length ? named : USUAL.map((p) => new URL(p, first.ok ? first.url : address).href);
      looked = named.length ? 'the feeds its page names' : `the page, and the usual places (${USUAL.slice(0, 4).join(', ')} and more)`;
      const got = await Promise.all(tries.map(async (url) => { try { const r = await ask(url, signal); return { url: r.url, feed: r.ok ? readFeed(r.text) : null }; } catch { return { url, feed: null }; } }));
      hits = got.filter((g, i) => g.feed && got.findIndex((x) => x.url === g.url) === i);
    }
    if (signal.aborted) return;
    if (hits.length) {
      say(el('p', { class: 'verdict' }, el('strong', {}, hits.length === 1 ? `Found it. ${host} has a feed.` : `Found ${hits.length} feeds on ${host}.`), hits.length > 1 ? ' The first is usually the one you want.' : ''), el('ul', { class: 'hits' }, ...hits.map(card)),
        el('p', { class: 'next' }, 'To follow it, copy the address, ', el('a', { href: '/follow' }, 'open Seymour'), ' and paste it. Any other feed reader takes the same address.'));
    } else if (!first.ok) say(note(`${host} didn’t answer.`, 'Check the spelling. Some sites also turn away anything that isn’t a person’s browser.'));
    else say(note(`No feed on ${host}.`, `The finder looked at ${looked}.`), el('p', { class: 'next' }, el('a', { href: '#no-feed' }, 'What to do when a site has no feed')));
  } catch (e) {
    if (!signal.aborted) { console.warn('Feed finder', e); say(note('That didn’t work just now.', 'Check your connection, then try again.')); }
  } finally { if (asking === mine) out.removeAttribute('aria-busy'); }
}

form.hidden = false;
form.addEventListener('submit', (e) => { e.preventDefault(); find(box.value); });
for (const b of form.querySelectorAll('[data-try]')) b.addEventListener('click', () => { box.value = /** @type {HTMLElement} */ (b).dataset.try ?? ''; find(box.value); });
for (const spot of document.querySelectorAll('[data-copy]')) spot.append(copyButton(/** @type {HTMLElement} */ (spot).dataset.copy ?? '', 'Copy its feed'));
