// Search (R10 step 1; modules/search.md 2.1 to 2.4, prototype round 1): one box that
// searches everything in your library as you type. Results grouped by section, newest
// first, each with its words highlighted in a line of context; your own sources,
// categories, tags and views that match, as chips; your notes and tasks. Operators narrow
// it (source:, tag:, in:, is:unread, is:saved, before:, after:, "quotes", and dates in
// words). A hit in a transcript opens the episode or video at that moment. Recent searches
// stay on this device.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { library } from '../library.js';
import { route, href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { myContent } from '../sections-on.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { TOP } from '../modules/registry.js';
import * as store from '@db/v2/store.js';
import { useQuery } from '../library.js';
import { useMenuDismiss } from '../ui.jsx';
import { say } from '../toast.jsx';
import { CouldAdd, TaskFromWords, addTaskFromWords } from '../SearchAdd.jsx';
import { momentText } from '../notes.jsx';
import { dayWords, entryTitle, entryPath, excerptOf } from '../journal.js';
import { phone } from '../Filters.jsx';

const MORE = 50;

/** The words to mark in a result: the box's words and phrases, without its operators. @param {any} q */
const termsOf = (q) => [...(q?.phrases ?? []), ...(q?.words ?? [])].filter((w) => w.length > 1);
const fold = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Text with the searched words marked. @param {{ text: string, terms: string[] }} props */
export function Marked({ text, terms }) {
  if (!terms.length || !text) return <>{text}</>;
  const f = fold(text);
  /** @type {[number, number][]} */ const spans = [];
  for (const term of terms) {
    const w = fold(term);
    for (let i = f.indexOf(w); i >= 0 && w; i = f.indexOf(w, i + w.length)) spans.push([i, i + w.length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  /** @type {import('preact').ComponentChildren[]} */ const out = [];
  let at = 0;
  for (const [a, b] of spans) {
    if (a < at) continue;
    if (a > at) out.push(text.slice(at, a));
    out.push(<mark key={a}>{text.slice(a, b)}</mark>);
    at = b;
  }
  out.push(text.slice(at));
  return <>{out}</>;
}

/** Where a result opens: its page, at the moment for a transcript hit. @param {any} x */
const itemPath = (x) => `/${x.section.toLowerCase()}/item/${encodeURIComponent(x.key)}${x.at != null ? `?t=${x.at}` : ''}`;
/** Where a chip opens. @param {any} c */
function thingPath(c) {
  if (c.kind === 'Source') return `/${String(c.section).toLowerCase()}/source/${encodeURIComponent(c.key)}`;
  if (c.kind === 'Category') return `/cat/${encodeURIComponent(c.key)}`;
  if (c.kind === 'Tag') return `/saved/tag/${encodeURIComponent(c.key)}`;
  return `/${String(c.section).toLowerCase()}`;
}
const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Remembers a search on this device, newest first, unless Settings, Privacy says not to. @param {string} text */
export function remember(text) {
  const q = text.trim();
  if (!q || !pref('privacy.recentSearches')) return;
  const list = /** @type {string[]} */ (pref('search.recent') ?? []).filter((x) => x !== q);
  setPref('search.recent', [q, ...list].slice(0, 10));
}

/** Search's Views: your saved searches with their counts, and Save this search. @param {{ typed: string, onPick: (q: string) => void }} props */
function ViewsMenu({ typed, onPick }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const views = /** @type {any[]} */ (useQuery('views.list', { section: 'Search' }).result.value ?? []);
  const [counts, setCounts] = useState(/** @type {Record<string, number>} */ ({}));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    for (const v of views) {
      const q = JSON.parse(v.definition).q ?? '';
      library.call('search', { text: q, limit: 1 }).then((r) => setCounts((c) => ({ ...c, [v.key]: Object.values(/** @type {Record<string, number>} */ (r.counts)).reduce((a, b) => a + b, 0) }))).catch(() => {});
    }
  }, [open, views.length]);
  const close = () => { if (ref.current) ref.current.open = false; };
  const save = async () => {
    const name = typed.trim();
    if (!name) return;
    await library.change(store.addView({ section: 'Search', name, definition: { q: name }, now: Date.now() }).changes);
    close();
    say(t('frame.search.saved', { name }));
  };
  return (
    <details class="fr-menu" ref={ref} onToggle={(e) => setOpen(/** @type {HTMLDetailsElement} */ (e.currentTarget).open)}>
      <summary class="fr-btn">{t('frame.search.views')}</summary>
      <div class="fr-menu__body" role="group" aria-label={t('frame.search.views')}>
        {views.map((v) => (
          <button key={v.key} type="button" class="fr-menu__item" onClick={() => { close(); onPick(JSON.parse(v.definition).q ?? ''); }}>
            {v.name}{counts[v.key] != null ? <span class="fr-muted fr-num">{` ${counts[v.key]}`}</span> : null}
          </button>
        ))}
        {!views.length && <p class="fr-muted fr-menu__note">{t('frame.search.noViews')}</p>}
        <button type="button" class="fr-menu__item" disabled={!typed.trim()} onClick={save}>{t('frame.search.saveView')}</button>
      </div>
    </details>
  );
}

const OPERATORS = ['source', 'tag', 'in', 'group', 'kind', 'unread', 'saved', 'dates', 'phrase'];

export function SearchScreen() {
  const typed0 = route.value.query.get('q') ?? '';
  const [typed, setTyped] = useState(typed0);
  const [section, setSection] = useState(/** @type {string | null} */ (route.value.query.get('in')));
  const [limit, setLimit] = useState(MORE);
  const [r, setR] = useState(/** @type {any} */ (null));
  const [busy, setBusy] = useState(false);
  const [tableOn, setTable] = useState(false);
  // A table needs the width: on a phone the results are always the list.
  const table = tableOn && !phone.value;
  const box = useRef(/** @type {HTMLInputElement | null} */ (null));
  const listRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => { box.current?.focus(); }, []);
  // The address keeps what's typed, so Back comes back to the same results: after a pause,
  // and at once when a result is opened.
  const keepAddress = () => {
    const qs = new URLSearchParams();
    if (typed.trim()) qs.set('q', typed);
    if (section) qs.set('in', section);
    const to = `/search${qs.toString() ? `?${qs}` : ''}`;
    if (route.value.screen === 'search' && href(to) !== `${location.pathname}${location.search}`) history.replaceState(null, '', href(to));
  };
  useEffect(() => { const id = setTimeout(keepAddress, 300); return () => clearTimeout(id); }, [typed, section]);
  const opened = () => { keepAddress(); remember(typed); };
  // Searching as you type, after a pause, and again when the library changes.
  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!typed.trim()) { setR(null); return; }
      setBusy(true);
      library.call('search', { text: typed, section, limit }).then((got) => { if (alive) { setR(got); setBusy(false); } }).catch(() => { if (alive) setBusy(false); });
    };
    const id = setTimeout(run, 150);
    const off = library.onChange((tables) => { if (tables.includes('Posts') || tables.includes('Highlights') || tables.includes('Tasks')) run(); });
    return () => { alive = false; clearTimeout(id); off(); };
  }, [typed, section, limit]);
  const terms = termsOf(r?.query);
  const counts = /** @type {Record<string, number>} */ (r?.counts ?? {});
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const order = myContent();
  const sectionOf = (/** @type {string} */ id) => order.find((s) => s === id.toLowerCase()) ?? id.toLowerCase();
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const recent = /** @type {string[]} */ (pref('search.recent') ?? []);
  const keepRecent = Boolean(pref('privacy.recentSearches'));
  // Turned off in Settings, Privacy: the ones kept are cleared too.
  useEffect(() => { if (!keepRecent && recent.length) setPref('search.recent', []); }, [keepRecent]);
  // Enter opens the first result; the arrow keys move through them.
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); if (typed.trim()) addTaskFromWords(typed); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      opened();
      const first = listRef.current?.querySelector('a.fr-sres__link');
      if (first instanceof HTMLAnchorElement) first.click();
    } else if (e.key === 'ArrowDown') {
      const first = listRef.current?.querySelector('a.fr-sres__link');
      if (first instanceof HTMLElement) { e.preventDefault(); first.focus(); }
    }
  };
  const onListKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const links = [...(listRef.current?.querySelectorAll('a.fr-sres__link') ?? [])];
    const i = links.indexOf(/** @type {any} */ (document.activeElement));
    if (i < 0) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' && i === 0) { box.current?.focus(); return; }
    /** @type {HTMLElement | undefined} */ (links[e.key === 'ArrowDown' ? Math.min(i + 1, links.length - 1) : i - 1])?.focus();
  };
  // How to narrow a search: under the box before you type, after the results once you have them.
  const ops = (
    <details class="fr-search__ops">
      <summary class="fr-link">{t('frame.search.operators')}</summary>
      <ul>{OPERATORS.map((o) => <li key={o}><code>{t(`frame.search.op.${o}.code`)}</code> {t(`frame.search.op.${o}`)}</li>)}</ul>
    </details>
  );
  return (
    <div class="fr-screen fr-search">
      <ScreenHead title={t('frame.section.search')} actions={(
        <>
          <ViewsMenu typed={typed} onPick={(q) => { setTyped(q); setLimit(MORE); }} />
          {!phone.value && <button type="button" class={`fr-btn ${table ? 'is-on' : 'fr-btn--quiet'}`} aria-pressed={table} onClick={() => setTable(!table)}><Icon name="table" />{t('frame.search.asTable')}</button>}
        </>
      )} />
      <form class="fr-bigsearch" role="search" onSubmit={(e) => { e.preventDefault(); remember(typed); }}>
        <Icon name="search" />
        <input ref={box} type="search" value={typed} placeholder={t('frame.search.placeholder')} aria-label={t('frame.search.label')} autoComplete="off"
          aria-describedby="fr-search-count" onInput={(e) => { setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value); setLimit(MORE); }} onKeyDown={onKey} />
      </form>
      {/* With results, the count is on the In your library chip, so this line is for screen readers only. */}
      <p class={`fr-hint ${r && typed.trim() ? 'sy-visually-hidden' : ''}`} id="fr-search-count" aria-live="polite">{r && typed.trim() ? t('frame.search.found', { n: total }) : t('frame.search.what')}</p>
      {!typed.trim() && ops}
      {!typed.trim() && (
        <section class="fr-saved__part" aria-labelledby="fr-search-recent">
          <h2 class="fr-label" id="fr-search-recent">{t('frame.search.recent')}</h2>
          {!keepRecent && <p class="fr-muted">{t('frame.search.recentOff')}</p>}
          {keepRecent && recent.length > 0 && (
            <ul class="fr-chips">
              {recent.map((x) => (
                <li key={x} class="fr-chip fr-chip--static fr-search__recent">
                  <button type="button" class="fr-link" onClick={() => setTyped(x)}>{x}</button>
                  <button type="button" class="fr-iconbtn" aria-label={t('frame.search.forget', { q: x })} onClick={() => setPref('search.recent', recent.filter((y) => y !== x))}><Icon name="close" /></button>
                </li>
              ))}
            </ul>
          )}
          {keepRecent && !recent.length && <p class="fr-muted">{t('frame.search.noRecent')}</p>}
        </section>
      )}
      {/* Jump to a module (the prototype Adam approved, December 16): every module that's on, by name. */}
      {!typed.trim() && <JumpToModule />}
      {r && typed.trim() && (
        <div ref={listRef} onKeyDown={onListKey} aria-busy={busy}>
          {r.things.length > 0 && (
            <ul class="fr-chips fr-search__scroll" aria-label={t('frame.search.things')}>
              {r.things.map((/** @type {any} */ c) => (
                <li key={`${c.kind}:${c.key}`}><a class="fr-chip" href={href(thingPath(c))}>{c.section ? <Icon name={String(c.section).toLowerCase()} /> : null}<span class="sy-visually-hidden">{t(`frame.search.kind.${c.kind}`)} </span>{c.kind === 'Tag' ? `#${c.name}` : c.name}</a></li>
              ))}
            </ul>
          )}
          <div class="fr-chips fr-search__scroll" role="group" aria-label={t('frame.search.bySection')}>
            <button type="button" class={`fr-chip ${!section ? 'is-on' : ''}`} aria-pressed={!section} onClick={() => setSection(null)}>{t('frame.search.inLibrary')} <b class="fr-num">{total}</b></button>
            {order.filter((s) => counts[s[0].toUpperCase() + s.slice(1)]).map((s) => {
              const id = s[0].toUpperCase() + s.slice(1);
              return <button key={s} type="button" class={`fr-chip ${section === id ? 'is-on' : ''}`} aria-pressed={section === id} onClick={() => setSection(section === id ? null : id)}>{t(`frame.section.${s}`)} <b class="fr-num">{counts[id]}</b></button>;
            })}
          </div>
          {r.didYouMean && (
            <p class="fr-didyoumean">{t('frame.search.noExact')} <button type="button" class="fr-link" onClick={() => setTyped(r.didYouMean)}>{t('frame.search.didYouMean', { words: r.didYouMean })}</button></p>
          )}
          {table && r.items.length > 0 && (
            <div class="fr-tablewrap">
              <table class="fr-table fr-sres-table">
                <caption class="sy-visually-hidden">{t('frame.search.label')}</caption>
                <thead><tr>{['title', 'section', 'source', 'date'].map((c) => <th key={c} scope="col">{t(`frame.search.col.${c}`)}</th>)}</tr></thead>
                <tbody>
                  {r.items.map((/** @type {any} */ x) => (
                    <tr key={x.key} class={x.readAt ? 'is-read' : 'is-unread'}>
                      <th scope="row" class="fr-table__title"><a class="fr-sres__link" href={href(itemPath(x))} onClick={opened}><Marked text={x.title} terms={terms} /></a></th>
                      <td class="fr-muted">{t(`frame.section.${sectionOf(x.section)}`)}</td>
                      <td class="fr-muted">{x.sourceName ?? ''}</td>
                      <td class="fr-muted"><time dateTime={new Date(x.publishedAt).toISOString()} title={exact(x.publishedAt)}>{when(x.publishedAt, now)}</time></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!table && r.items.length > 0 && (
            <ul class="fr-rows fr-sres">
              {r.items.map((/** @type {any} */ x) => (
                <li key={x.key} class={`fr-rows__row fr-sres__row ${x.readAt ? 'is-read' : ''}`}>
                  <a class="fr-sres__link" href={href(itemPath(x))} onClick={opened}>
                    <span class="fr-sres__title"><Marked text={x.title} terms={terms} /></span>
                    {x.context && x.context !== x.title && <span class="fr-sres__context">{x.at != null ? <span class="fr-badge">{t('frame.search.saidAt', { time: clock(x.at) })}</span> : null} <Marked text={x.context} terms={terms} /></span>}
                    <span class="fr-rows__meta">
                      <Icon name={sectionOf(x.section)} /> {t(`frame.section.${sectionOf(x.section)}`)}{x.sourceName ? ` · ${x.sourceName}` : ''}{' · '}
                      <time dateTime={new Date(x.publishedAt).toISOString()} title={exact(x.publishedAt)}>{when(x.publishedAt, now)}</time>
                      {x.favoritedAt ? ` · ${t('frame.search.favorite')}` : ''}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {!r.items.length && !r.notes.length && !r.tasks.length && !(r.journal ?? []).length && (
            <Empty title={t('frame.search.none')} text={r.query.unread ? t('frame.search.noneUnread') : r.query.after != null || r.query.before != null ? t('frame.search.noneDates') : t('frame.search.noneText')} />
          )}
          {limit <= r.items.length && <button type="button" class="fr-btn" onClick={() => setLimit(limit + MORE)}>{t('frame.search.more')}</button>}
          {r.notes.length > 0 && (
            <section class="fr-saved__part" aria-labelledby="fr-search-notes">
              <h2 class="fr-label" id="fr-search-notes">{t('frame.saved.notes')} <span class="fr-muted">{r.notes.length}</span></h2>
              <ul class="fr-rows">
                {r.notes.map((/** @type {any} */ m) => (
                  <li key={m.key} class="fr-rows__row">
                    <a class="fr-sres__link" href={href(m.itemKey ? `/${m.section}/item/${encodeURIComponent(m.itemKey)}${m.section === 'articles' ? `#moment-${encodeURIComponent(m.key)}` : m.atSeconds != null ? `?t=${m.atSeconds}` : ''}` : '/saved/notes')}>
                      <span class="fr-sres__title"><Marked text={momentText(m)} terms={terms} /></span>
                      <span class="fr-rows__meta">{m.itemTitle ? t('frame.notes.on', { what: m.itemTitle }) : ''}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {r.tasks.length > 0 && (
            <section class="fr-saved__part" aria-labelledby="fr-search-tasks">
              <h2 class="fr-label" id="fr-search-tasks">{t('frame.section.tasks')} <span class="fr-muted">{r.tasks.length}</span></h2>
              <ul class="fr-rows">
                {r.tasks.map((/** @type {any} */ x) => (
                  <li key={x.key} class="fr-rows__row"><a class="fr-sres__link" href={href(`/tasks/${encodeURIComponent(x.key)}`)}><span class="fr-sres__title"><Marked text={x.title} terms={terms} /></span></a></li>
                ))}
              </ul>
            </section>
          )}
          {(r.journal ?? []).length > 0 && (
            <section class="fr-saved__part" aria-labelledby="fr-search-journal">
              <h2 class="fr-label" id="fr-search-journal">{t('frame.section.journal')} <span class="fr-muted">{r.journal.length}</span></h2>
              <ul class="fr-rows">
                {r.journal.map((/** @type {any} */ e) => (
                  <li key={e.key} class="fr-rows__row">
                    <a class="fr-sres__link" href={href(entryPath(e.key))}>
                      <span class="fr-sres__title"><Marked text={entryTitle(e)} terms={terms} /></span>
                      <span class="fr-sres__context"><Marked text={excerptOf(e.body ?? '').slice(0, 200)} terms={terms} /></span>
                      <span class="fr-rows__meta"><Icon name="journal" /> {dayWords(e.date)}{e.status === 'Draft' ? ` · ${t('frame.journal.draft')}` : ''}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {typed.trim() && ops}
      {typed.trim() && <TaskFromWords text={typed} />}
      {typed.trim() && <CouldAdd text={typed} />}
      <p class="fr-hint fr-keys-hint">{t('frame.search.keys')}</p>
    </div>
  );
}

/** Every module that's on, A to Z, each a chip in its group's color. */
function JumpToModule() {
  const off = new Set(/** @type {string[]} */ (pref('sections.off') ?? []));
  const mods = TOP.filter((m) => typeof m.section === 'string' && !off.has(m.section))
    .map((m) => ({ id: /** @type {string} */ (m.section), group: m.group, name: t(`frame.section.${m.section}`) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section class="fr-saved__part" aria-labelledby="fr-search-jump">
      <h2 class="fr-label" id="fr-search-jump">{t('frame.search.jump')}</h2>
      <ul class="fr-chips">
        {mods.map((m) => <li key={m.id} class={`fr-g-${m.group}`}><a class="fr-chip fr-chip--mod" href={href(`/${m.id}`)}><Icon name={m.id} />{m.name}</a></li>)}
      </ul>
    </section>
  );
}
