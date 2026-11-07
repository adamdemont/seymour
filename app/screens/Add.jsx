// Add (docs/screens.md, "Add"; flows.md, "Subscribing"): one box that takes an address
// or words. For an address, Seymour finds the feeds there, shows each with its type and
// the reason, flags the ones you already follow, and subscribes to the ones you check.
// Words search by name (0.4.5): a tab for each source a module adds whose connection is
// ready (Apple Podcasts, Podcast Index; GitHub, GitLab, Codeberg, npm and ecosyste.ms's
// registries, 5.1.2); choosing a result finds its feeds the same way.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate, route } from '@core/router.js';
import { library } from '@core/library.js';
import { discoverFeeds, looksLikeAddress } from '@core/discover.js';
import { feedTypes, searchSources, loadPart, finderFor, titleSections } from '@core/modules.js';
import { serviceUsable } from '@core/services.js';
import { notify } from '@core/notices.js';
import { when } from '@core/time.js';
import { Icon } from '../components/Icon.jsx';
import { AddItemPanel } from './AddItem.jsx';
import { ImportPanel } from './Import.jsx';

const WHATS = ['feed', 'item', 'title', 'import'];
/** Add's tabs: A title only while Entertainment has a section (3.0.2). */
const whats = () => WHATS.filter((w) => w !== 'title' || titleSections().length > 0);

/** A title (3.0.2): what to find and in which section; Find opens the section with it found. */
function TitlePanel() {
  const sections = titleSections();
  const [slug, setSlug] = useState(sections[0]?.slug ?? '');
  const [words, setWords] = useState('');
  const section = sections.find((s) => s.slug === slug) ?? sections[0];
  if (!section) return null;
  return (
    <form class="add__form" onSubmit={(e) => { e.preventDefault(); if (words.trim()) navigate(`/entertainment/${section.slug}?find=${encodeURIComponent(words.trim())}`); }}>
      {sections.length > 1 && (
        <>
          <label class="label" for="add-title-section">{t('add.title.section')}</label>
          <span class="sy-select"><select id="add-title-section" class="body" value={section.slug} onChange={(e) => setSlug(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {sections.map((s) => <option key={s.slug} value={s.slug}>{s.label()}</option>)}
          </select><Icon name="down" /></span>
        </>
      )}
      <label class="label" for="add-title-box">{t('add.title.label', { section: section.label() })}</label>
      <div class="add__row">
        <input id="add-title-box" class="sy-input body add__input" type="search" autoComplete="off" placeholder={section.hint?.() ?? ''} value={words} onInput={(e) => setWords(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button class="sy-btn sy-btn--primary label" type="submit" disabled={!words.trim()}><Icon name="search" />{t('add.find')}</button>
      </div>
      <p class="caption muted add__help">{t('add.title.help')}</p>
    </form>
  );
}

/** The site an address is on, or what was typed when it isn't one. */
const hostOf = (/** @type {string | undefined} */ address) => { try { return address ? new URL(address).hostname : ''; } catch { return address ?? ''; } };

/** @typedef {import('@core/discover.js').Found} Found */

/** @param {{ f: Found, picked: boolean, type: string, onPick: (on: boolean) => void, onType: (type: string) => void }} props */
function FoundFeed({ f, picked, type, onPick, onType }) {
  const types = feedTypes();
  const id = `found-${f.url.replace(/\W/g, '')}`;
  return (
    <li class="add__found sy-panel" data-followed={f.followed && !f.followed.trashed ? 'true' : undefined}>
      <label class="sy-check add__pick">
        <input type="checkbox" checked={picked} disabled={!!f.followed && !f.followed.trashed} onChange={(e) => onPick(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} aria-labelledby={id} />
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>
      </label>
      <div class="add__about">
        <div class="item-title" id={id}>{f.title}</div>
        <div class="meta add__meta">
          <span>{f.format}</span>
          <span>{t('add.items', { n: f.items })}</span>
          {f.newestAt && <span>{t('add.newest', { when: when(f.newestAt) })}</span>}
        </div>
        <div class="caption muted add__url">{f.url}</div>
        {f.followed && !f.followed.trashed ? (
          <div class="add__followed label"><Icon name="check" />{t('add.following')} <a href={`/feeds/${encodeURIComponent(f.followed.key)}`}>{t('add.open')}</a></div>
        ) : (
          <div class="add__type">
            <label class="label" for={`${id}-type`}>{t('add.type')}</label>
            <span class="sy-select">
              <select id={`${id}-type`} class="body" value={type} onChange={(e) => onType(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                {types.map((ft) => <option key={ft.type} value={ft.type}>{t(`feedType.${ft.type}`)}</option>)}
              </select>
              <Icon name="down" />
            </span>
            <span class="caption muted add__reason">{type === f.type ? f.reason : t('add.youChose')}</span>
          </div>
        )}
      </div>
    </li>
  );
}

/** @typedef {import('@core/modules.js').SearchPlug} SearchPlug */
/** @typedef {{ state: 'waiting' | 'looking' | 'done' | 'failed', rows: import('@core/modules.js').SearchResult[] }} SourceResult */

/**
 * Search by name (0.4.5, 3.5.2, 5.1.2): one tab each (the tabs pattern: arrow keys move
 * between them). Every ready source is asked at once, except one that waits for its tab
 * (SearchPlug.lazy: the software sites), so what's typed reaches only the sites looked at.
 * @param {{ words: string, onPick: (feedUrl: string) => void }} props
 */
function NameSearch({ words, onPick }) {
  const [sources, setSources] = useState(/** @type {SearchPlug[] | null} */ (null));
  const [results, setResults] = useState(/** @type {Record<string, SourceResult>} */ ({}));
  const [tab, setTab] = useState('');
  // Tabs the person chose themselves: a source that waits is asked only once it's chosen.
  const [chosen, setChosen] = useState(/** @type {string[]} */ ([]));
  const choose = (/** @type {string} */ id) => { setTab(id); setChosen((c) => (c.includes(id) ? c : [...c, id])); };
  const asked = useRef(/** @type {{ words: string, ids: Set<string> }} */ ({ words: '', ids: new Set() }));
  const ask = (/** @type {SearchPlug} */ s) => {
    if (asked.current.words === words && asked.current.ids.has(s.id)) return;
    if (asked.current.words !== words) asked.current = { words, ids: new Set() };
    asked.current.ids.add(s.id);
    const now = asked.current;
    const still = () => asked.current === now;
    setResults((r) => ({ ...r, [s.id]: { state: 'looking', rows: [] } }));
    loadPart(s.run).then((part) => (part ? part.search(words) : Promise.reject(new Error('no source'))))
      .then((rows) => { if (still()) setResults((r) => ({ ...r, [s.id]: { state: 'done', rows } })); })
      .catch(() => { if (still()) setResults((r) => ({ ...r, [s.id]: { state: 'failed', rows: [] } })); });
  };
  useEffect(() => {
    let alive = true;
    (async () => {
      // Shown only when its service is on in Connections, not paused, and has a key (0.11).
      const all = searchSources();
      const ready = (await Promise.all(all.map(async (s) => (!s.service || (await serviceUsable(s.service)) ? s : null)))).filter((s) => s !== null);
      if (!alive) return;
      asked.current = { words, ids: new Set() };
      setChosen([]);
      setSources(ready);
      setResults(Object.fromEntries(ready.map((s) => [s.id, { state: 'waiting', rows: [] }])));
      setTab((cur) => (ready.some((s) => s.id === cur) ? cur : ready.find((s) => !s.lazy)?.id ?? ready[0]?.id ?? ''));
      for (const s of ready) if (!s.lazy) ask(s);
    })();
    return () => { alive = false; asked.current = { words: '', ids: new Set() }; };
  }, [words]);
  // A source that waits for its tab is asked once it's chosen.
  useEffect(() => {
    const s = sources?.find((x) => x.id === tab);
    if (s && results[tab]?.state === 'waiting' && (!s.lazy || chosen.includes(tab))) ask(s);
  }, [tab, sources, results[tab]?.state, chosen.join()]);
  if (!sources) return <p class="body add__status" role="status">{t('add.searching', { words })}</p>;
  if (!sources.length) return <div class="sy-banner sy-banner--danger body" role="alert"><Icon name="warn" /><span class="sy-banner__text">{t('add.error.words')}</span></div>;
  const move = (/** @type {KeyboardEvent} */ e) => {
    const i = sources.findIndex((s) => s.id === tab);
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? sources.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = sources[(to + sources.length) % sources.length];
    choose(next.id);
    /** @type {HTMLElement | null} */ (document.getElementById(`add-tab-${next.id}`))?.focus();
  };
  const shown = results[tab];
  // A line under the results, for data that asks to be credited (ecosyste.ms).
  const credit = shown?.state === 'done' && shown.rows.length !== 0 ? sources.find((s) => s.id === tab)?.credit?.() ?? null : null;
  return (
    <section class="add__results" aria-labelledby="add-search-title">
      <h2 class="section-title" id="add-search-title">{t('add.searchTitle', { words })}</h2>
      <div class="sy-seg add__sources" role="tablist" aria-label={t('add.sources')} onKeyDown={move}>
        {sources.map((s) => (
          <button key={s.id} id={`add-tab-${s.id}`} type="button" role="tab" class="label" aria-selected={tab === s.id ? 'true' : 'false'} aria-controls="add-search-panel" tabIndex={tab === s.id ? 0 : -1} onClick={() => choose(s.id)}>
            {s.label()}{results[s.id]?.state === 'done' ? ` (${results[s.id].rows.length})` : ''}
          </button>
        ))}
      </div>
      <div id="add-search-panel" role="tabpanel" aria-labelledby={`add-tab-${tab}`}>
        {shown?.state === 'looking' && <p class="body add__status" role="status">{t('add.searching', { words })}</p>}
        {shown?.state === 'waiting' && <p class="body add__status"><button class="sy-btn label" type="button" onClick={() => choose(tab)}><Icon name="search" />{t('add.searchThere', { source: sources.find((s) => s.id === tab)?.label() ?? '', words })}</button></p>}
        {shown?.state === 'failed' && <p class="body add__status" role="status">{t('add.searchFailed', { source: sources.find((s) => s.id === tab)?.label() ?? '' })}</p>}
        {shown?.state === 'done' && !shown.rows.length && <p class="body add__status" role="status">{t('add.searchNone', { words })}</p>}
        {shown?.state === 'done' && shown.rows.length > 0 && (
          <ul class="add__list">
            {shown.rows.map((r) => (
              <li key={r.feedUrl} class="add__found sy-panel">
                {r.image ? <img class="add__art" src={r.image} alt="" width="48" height="48" loading="lazy" referrerpolicy="no-referrer" /> : <span class="add__art" />}
                <div class="add__about">
                  <div class="item-title">{r.name}</div>
                  <div class="meta add__meta">
                    {r.by && <span>{r.by}</span>}
                    {r.count != null && <span>{t('add.episodes', { n: r.count })}</span>}
                    {r.detail && <span>{r.detail}</span>}
                  </div>
                </div>
                <button class="sy-btn label" type="button" aria-label={t('add.findFeedOf', { name: r.name })} onClick={() => onPick(r.feedUrl)}><Icon name="search" />{t('add.findFeed')}</button>
              </li>
            ))}
          </ul>
        )}
        {credit && <p class="caption muted add__credit">{credit}</p>}
      </div>
    </section>
  );
}

export function AddScreen() {
  const [text, setText] = useState(route.value.query.get('url') ?? '');
  const [state, setState] = useState(/** @type {'idle' | 'looking' | 'found' | 'none' | 'error' | 'subscribing' | 'search'} */ ('idle'));
  const [words, setWords] = useState('');
  const [result, setResult] = useState(/** @type {Awaited<ReturnType<typeof discoverFeeds>> | null} */ (null));
  const [picked, setPicked] = useState(/** @type {Record<string, boolean>} */ ({}));
  const [types, setTypes] = useState(/** @type {Record<string, string>} */ ({}));
  const box = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { box.current?.focus(); }, []);

  async function find(/** @type {Event} */ e) {
    e.preventDefault();
    const raw = text.trim();
    if (!raw) return;
    // An address, or something a module recognizes (a YouTube @handle or ID, 3.10.2), is
    // looked up at once; anything else searches by name.
    if (!looksLikeAddress(raw) && !finderFor(raw)) { setWords(raw); setState('search'); return; }
    await look(raw);
  }

  async function look(/** @type {string} */ raw) {
    setState('looking');
    const r = await discoverFeeds(raw);
    setResult(r);
    const p = /** @type {Record<string, boolean>} */ ({});
    const ty = /** @type {Record<string, string>} */ ({});
    for (const f of r.found) { p[f.url] = !f.followed || f.followed.trashed; ty[f.url] = f.type; }
    setPicked(p);
    setTypes(ty);
    setState(r.error ? 'error' : r.found.length ? 'found' : 'none');
  }

  async function subscribeAll() {
    if (!result) return;
    const chosen = result.found.filter((f) => picked[f.url]);
    if (!chosen.length) return;
    setState('subscribing');
    let added = 0, items = 0, lastKey = '';
    for (const f of chosen) {
      const r = await library.request('subscribe', { url: f.url, type: types[f.url] !== f.type ? types[f.url] : null }, { write: true });
      if (r.ok || r.already) { added += 1; items += r.items ?? 0; lastKey = r.key; }
      else notify(t('add.failed', { name: f.title }), { kind: 'warn' });
    }
    if (added === 1) notify(t('add.subscribedOne', { name: chosen[0].title, n: items }), { kind: 'ok', href: `/feeds/${encodeURIComponent(lastKey)}` });
    else if (added > 1) notify(t('add.subscribedMany', { n: added, items }), { kind: 'ok', href: '/feeds' });
    navigate(route.value.query.get('back') ?? '/items/unread');
  }

  const what = whats().includes(route.value.query.get('what') ?? '') ? /** @type {string} */ (route.value.query.get('what')) : (route.value.screen === 'share' && !looksLikeAddress(route.value.query.get('url') ?? route.value.query.get('text') ?? '') ? 'item' : 'feed');
  const back = route.value.query.get('back');
  const tabHref = (/** @type {string} */ w) => `/add?what=${w}${back ? `&back=${encodeURIComponent(back)}` : ''}`;
  const errorText = result?.error === 'words' ? t('add.error.words') : result?.error === 'invalid' ? t('add.error.invalid')
    : result?.error === 'notFound' ? t('add.error.notFound', { text: result.address }) : result?.error === 'unavailable' ? t('add.error.lookup') : result?.error ? t('add.error.unreachable') : '';
  const anyPicked = Object.values(picked).some(Boolean);
  return (
    <main class="frame__main add" aria-labelledby="screen-title">
      <div class="toolbar">
        <a class="sy-btn sy-btn--quiet sy-btn--icon" href={route.value.query.get('back') ?? '/items/unread'} aria-label={t('reader.back')}><Icon name="back" /></a>
        <h1 class="screen-title toolbar__title" id="screen-title">{t('add.title')}</h1>
      </div>
      <div class="add__body">
        <div class="sy-seg add__tabs" role="tablist" aria-label={t('add.title')}>
          {whats().map((w) => <a key={w} role="tab" href={tabHref(w)} aria-selected={what === w ? 'true' : 'false'} class="label sy-seg__link">{t(`add.what.${w}`)}</a>)}
        </div>
        {what === 'item' && <AddItemPanel />}
        {what === 'import' && <ImportPanel />}
        {what === 'title' && <TitlePanel />}
        {what === 'feed' && <form class="add__form" onSubmit={find}>
          <label class="label" for="add-box">{t('add.label')}</label>
          <div class="add__row">
            <input id="add-box" ref={box} class="sy-input body add__input" type="text" inputMode="url" autoComplete="off" spellcheck={false} placeholder={t('add.placeholder')} value={text} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            <button class="sy-btn sy-btn--primary label" type="submit" disabled={state === 'looking' || !text.trim()}><Icon name="search" />{t('add.find')}</button>
          </div>
          <p class="caption muted add__help">{t('add.help')}</p>
        </form>}
        {what === 'feed' && state === 'search' && <NameSearch words={words} onPick={(url) => { setText(url); look(url); }} />}
        {what === 'feed' && state === 'looking' && <p class="body add__status" role="status">{t('add.looking', { host: text.trim().replace(/^https?:\/\//, '').split('/')[0] })}</p>}
        {what === 'feed' && state === 'error' && <div class="sy-banner sy-banner--danger body" role="alert"><Icon name="warn" /><span class="sy-banner__text">{errorText}</span></div>}
        {what === 'feed' && state === 'none' && <div class="sy-banner body" role="status"><Icon name="info" /><span class="sy-banner__text">{t('add.none', { host: hostOf(result?.address) })}</span></div>}
        {what === 'feed' && (state === 'found' || state === 'subscribing') && result && (
          <section class="add__results" aria-labelledby="add-found">
            <h2 class="section-title" id="add-found">{t('add.found', { n: result.found.length })}</h2>
            <ul class="add__list">
              {result.found.map((f) => <FoundFeed key={f.url} f={f} picked={!!picked[f.url]} type={types[f.url] ?? f.type} onPick={(on) => setPicked({ ...picked, [f.url]: on })} onType={(ty) => setTypes({ ...types, [f.url]: ty })} />)}
            </ul>
            <div class="add__actions">
              <button class="sy-btn sy-btn--primary label" type="button" disabled={!anyPicked || state === 'subscribing'} onClick={subscribeAll}>
                <Icon name="plus" />{state === 'subscribing' ? t('add.subscribing') : t('add.subscribe', { n: Math.max(1, Object.values(picked).filter(Boolean).length) })}
              </button>
              <span class="caption muted">{t('add.unreadNote')}</span>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

