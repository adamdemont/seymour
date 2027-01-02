// The list checker in "How to change feed readers": reads a list of feeds on this device,
// says what's in it, and, only when asked, looks at each feed to find the quiet and the gone.
import { ago, ask, closedSite, el, kindOf, readFeed, readList, sameFeed, writeList } from './feeds.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const out = $('report'); const file = /** @type {HTMLInputElement} */ ($('list-file')); const drop = $('drop');
const YEAR = 365 * 864e5; const TOP = 10e6; const PACE = 300; // about 200 feeds a minute, under the relay's fair-use limit
/** @typedef {import('./feeds.js').Listed & { state?: 'fine' | 'quiet' | 'gone' | 'closed' | 'unsure', newest?: number | null }} Feed */
/** @type {AbortController | null} */ let asking = null;

const ONE = /** @type {Record<string, string>} */ ({ Sites: 'site', Podcasts: 'podcast', People: 'person', 'YouTube channels': 'YouTube channel' });
const many = (/** @type {number} */ n, /** @type {string} */ one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const names = (/** @type {Feed[]} */ l, /** @type {(f: Feed) => string} */ why) => el('ul', { class: 'names' }, ...l.map((f) => el('li', {}, el('strong', {}, f.title), ' ', el('small', {}, why(f)))));
const group = (/** @type {string} */ title, /** @type {Feed[]} */ l, /** @type {(f: Feed) => string} */ why, /** @type {string} */ help) => (l.length ? el('details', {}, el('summary', {}, title), el('p', {}, help), names(l, why)) : null);

/** Shows these, leaving out what there is none of. @param {HTMLElement} at @param {(Node | null)[]} kids */
const fill = (at, ...kids) => at.replaceChildren(.../** @type {Node[]} */ (kids.filter(Boolean)));

function save(/** @type {Feed[]} */ feeds) {
  const url = URL.createObjectURL(new Blob([writeList(feeds)], { type: 'text/x-opml' }));
  const a = el('a', { href: url, download: 'my-feeds-clean.opml' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** @param {string} text @param {string} name */
function report(text, name) {
  asking?.abort();
  const all = /** @type {Feed[] | null} */ (readList(text));
  if (!all) { out.replaceChildren(el('p', { class: 'verdict' }, el('strong', {}, `${name} isn’t a list of feeds.`), ' The file you want ends in .opml or .xml. If you have a .zip, open it first and look inside.')); return; }
  if (!all.length) { out.replaceChildren(el('p', { class: 'verdict' }, el('strong', {}, 'There are no feeds in this file.'), ' Export it again from your old reader.')); return; }
  const seen = new Set();
  /** @type {Feed[]} */
  const feeds = [];
  /** @type {Feed[]} */
  const twice = [];
  for (const f of all) { const k = sameFeed(f.url); if (seen.has(k)) twice.push(f); else { seen.add(k); feeds.push(f); } }
  const closed = feeds.filter((f) => closedSite(f.url)); for (const f of closed) f.state = 'closed';
  const folders = new Set(all.map((f) => f.folder.join(' / ')).filter(Boolean)); const kinds = ['Sites', 'Podcasts', 'YouTube channels', 'People'].map((k) => /** @type {[string, Feed[]]} */ ([k, feeds.filter((f) => kindOf(f.url) === k)])).filter(([, l]) => l.length);
  const live = el('div', { class: 'live' }); const left = feeds.filter((f) => !f.state);
  const check = el('button', { type: 'button', class: 'main', onclick: () => look(feeds, left, twice, live) }, `Check if ${left.length === 1 ? 'it still works' : `all ${left.length.toLocaleString('en-US')} still work`}`);
  live.append(check, el('p', { class: 'small' }, `This asks each site for its feed through Seymour’s relay, which keeps no record of it. It takes about ${left.length > 200 ? `${Math.ceil(left.length / 200)} minutes` : left.length > 60 ? 'a minute' : 'half a minute'}.`));
  const clean = [...new Set([...twice, ...closed])].length;
  fill(out, el('p', { class: 'verdict' }, el('strong', {}, `${many(feeds.length, 'feed')} in ${many(folders.size, 'folder')}.`), ' ', clean ? '' : 'Nothing is listed twice. This file is ready to move.'),
    el('ul', { class: 'tally' }, ...kinds.map(([k, l]) => el('li', {}, el('b', {}, l.length.toLocaleString('en-US')), ` ${l.length === 1 ? ONE[k] ?? k : k.toLowerCase().replace('youtube', 'YouTube')}`))),
    group(`${many(twice.length, 'feed')} listed twice`, twice, (f) => f.url, 'The same feed under another name or in another folder. A clean copy keeps the first one.'),
    group(`${many(closed.length, 'feed')} that can’t work any more`, closed, (f) => `${closedSite(f.url)?.name} has no feeds`, 'No feed reader can bring these back.'),
    clean ? el('p', { id: 'clean-now' }, el('button', { type: 'button', class: 'quiet', onclick: () => save(feeds.filter((f) => f.state !== 'closed')) }, 'Save a clean copy')) : null, live);
}

/** @param {Feed[]} feeds @param {Feed[]} todo @param {Feed[]} twice @param {HTMLElement} at */
async function look(feeds, todo, twice, at) {
  const mine = new AbortController(); asking = mine; const { signal } = mine; let done = 0; let next = 0; let turn = Date.now();
  const bar = /** @type {HTMLProgressElement} */ (el('progress', { max: todo.length, value: 0, 'aria-label': 'Feeds checked' })); const count = el('p', { class: 'small' }, `0 of ${todo.length}`);
  at.replaceChildren(bar, count, el('button', { type: 'button', class: 'quiet', onclick: () => { mine.abort(); show(); } }, 'Stop here'));
  const wait = async () => { const t = Math.max(turn, Date.now()); turn = t + PACE; await new Promise((r) => setTimeout(r, t - Date.now())); };
  const one = async (/** @type {Feed} */ f) => {
    for (let go = 0; go < 2; go++) {
      await wait(); if (signal.aborted) return;
      try {
        const r = await ask(f.url, AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : signal); if (r.busy) { turn = Date.now() + 30_000; continue; }
        const feed = r.ok ? readFeed(r.text) : null;
        if (feed) { f.newest = feed.newest; f.state = feed.newest && Date.now() - feed.newest > YEAR ? 'quiet' : 'fine'; return; }
        // A page where the feed was, or a plain "not here": gone. Anything else may be a site that turns robots away.
        f.state = r.ok || r.status === 404 || r.status === 410 ? 'gone' : 'unsure'; return;
      } catch { if (signal.aborted) return; f.state = 'unsure'; return; }
    }
    f.state = 'unsure';
  };
  const show = () => {
    const by = (/** @type {string} */ s) => feeds.filter((f) => f.state === s); const fine = by('fine'); const quiet = by('quiet'); const gone = by('gone'); const unsure = by('unsure');
    const keep = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', id: 'drop-quiet' }));
    $('clean-now')?.remove();
    fill(at, el('p', { class: 'verdict', tabindex: '-1' }, el('strong', {}, `${many(fine.length, 'feed')} working well.`), done < todo.length ? ` ${done} of ${todo.length} checked.` : ''),
      group(`${many(quiet.length, 'feed')} quiet for over a year`, quiet, (f) => (f.newest ? `last post ${ago(f.newest)}` : ''), 'These still work. They cost nothing to keep, and now and then one wakes up.'),
      group(`${many(gone.length, 'feed')} gone`, gone, (f) => f.url, 'There’s no feed at this address now. The site may have moved it, so try its home page in the feed finder.'),
      group(`${many(unsure.length, 'feed')} we couldn’t tell`, unsure, (f) => f.url, 'The site didn’t answer, or turned the check away. Keep these, and see how they do in your new reader.'),
      quiet.length ? el('p', {}, el('label', { class: 'tick' }, keep, ' Leave out the quiet ones too')) : null,
      el('p', {}, el('button', { type: 'button', class: 'main', onclick: () => save(feeds.filter((f) => f.state !== 'closed' && f.state !== 'gone' && !(keep.checked && f.state === 'quiet'))) }, 'Save a clean copy')),
      el('p', { class: 'small' }, `It leaves out the feeds that are gone${twice.length ? ' and the ones listed twice' : ''}. Your own file isn’t changed.`));
    /** @type {HTMLElement} */ (at.firstElementChild).focus();
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < todo.length && !signal.aborted) { await one(todo[next++]); if (signal.aborted) return; done += 1; bar.value = done; count.textContent = `${done} of ${todo.length}`; } }));
  if (!signal.aborted) show();
}

const open = async (/** @type {File | undefined} */ f) => { if (!f) return; if (f.size > TOP) { out.replaceChildren(el('p', { class: 'verdict' }, 'That file is too big to be a list of feeds.')); return; } report(await f.text(), f.name); };
$('checker').hidden = false;
file.addEventListener('change', () => { open(file.files?.[0]); file.value = ''; });
for (const t of ['dragover', 'dragleave', 'drop']) drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.toggle('over', t === 'dragover'); if (t === 'drop') open(/** @type {DragEvent} */ (e).dataTransfer?.files[0]); });
$('sample').addEventListener('click', async () => report(await (await fetch('/blog-files/sample.opml')).text(), 'The sample'));
