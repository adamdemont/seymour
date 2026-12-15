// The navigation panel (docs/screens.md, The navigation panel; prototype round 1): three
// tabs, Sections, Taxonomy and Feeds, with gray counts; the status line at its foot. On
// a phone the same tabs fill the More screen (MoreScreen). Every list is A to Z until you
// drag it into your own order; the content sections can be dragged, or moved with Alt and
// an arrow key.

import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { TimerPill } from './TaskTimer.jsx';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { say } from './toast.jsx';
import { dropProps } from './favorites.jsx';
import { pref, setPref } from './prefs.js';
import { useAttention } from './attention.js';
import { useSync, placeName, syncing } from './sync.js';
import { online } from './app-shell.js';
import { when } from '@core/time.js';
import { addOpen } from './add-open.js';
import { helpOpen } from './Help.jsx';
import { route, href } from './router.js';
import { SECTIONS, CONTENT, contentOrder, moved } from './sections.js';
import { MODULES, GROUPS } from './modules/registry.js';
import { useChangedCount } from './changed.js';
import { myContent, myFixed } from './sections-on.js';
import { menuOf } from './panel-menu.js';

/* ------------------------------------------------------------------ shared pieces */

/** What the counts depend on: now, to the minute, and the end of today on this device. */
export function clock() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  return { now, todayEnd: end.getTime() };
}

/** Is this link the screen showing? Its path and, when it has one, its query. */
function isCurrent(/** @type {string} */ to) {
  const [path, query = ''] = to.split('?');
  const r = route.value;
  if (r.path !== path) return false;
  return query ? r.query.toString() === query : r.query.toString() === '';
}

/** Dragged rows first, in their Position (a fractional index, so plain text order), then A to Z. */
/** A section's entry is current on any of its screens: its table, a source, an item, a group. */
function inSection(/** @type {string} */ to) {
  const r = route.value;
  return r.path === to || r.path.startsWith(`${to}/`);
}

const byPosition = (/** @type {{ position?: string, name: string }} */ a, /** @type {{ position?: string, name: string }} */ b) => {
  if (a.position && b.position && a.position !== b.position) return a.position > b.position ? 1 : -1;
  if (!!a.position !== !!b.position) return a.position ? -1 : 1;
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
};

/** A list in your order (panel.childOrder) if you dragged it, otherwise A to Z. @template {{ key: string, name: string }} T */
function ordered(/** @type {string} */ list, /** @type {T[]} */ rows) {
  const mine = /** @type {string[] | undefined} */ (pref('panel.childOrder')?.[list]);
  const az = [...rows].sort(byPosition);
  if (!mine?.length) return az;
  const at = (/** @type {T} */ r) => { const i = mine.indexOf(r.key); return i === -1 ? Infinity : i; };
  return az.sort((a, b) => at(a) - at(b));
}

/** What an unread count is called in a section: unplayed, unwatched; Events' own count is something else, so its unread is "unread". */
const unreadWord = (/** @type {string} */ id) => t(id === 'events' ? 'frame.count.unread' : `frame.count.${id}`);

function folded(/** @type {string} */ id, fallback = false) {
  const f = pref('panel.folds')?.[id];
  return f === undefined ? fallback : !!f;
}
const setFold = (/** @type {string} */ id, /** @type {boolean} */ isFolded) => setPref('panel.folds', { ...pref('panel.folds'), [id]: isFolded });

/** Whether a section's counts are off (Hide this count, in its menu; panel.quietCounts). @param {string} id */
export const quietCount = (id) => (/** @type {string[]} */ (pref('panel.quietCounts')) ?? []).includes(id);

/** @param {{ n: number, what: string, section?: string }} props section: whose count it is, when it's one section's */
export function Count({ n, what, section }) {
  if (!n || !pref('panel.showCounts') || (section && quietCount(section))) return null;
  return <span class="fr-count" title={`${num(n)} ${what}`}>{num(n)}<span class="sy-visually-hidden">{` ${what}`}</span></span>;
}

/** The twisty that folds a list open or shut. @param {{ open: boolean, name: string, onToggle: () => void }} props */
function Twisty({ open, name, onToggle }) {
  return (
    <button type="button" class={`fr-twisty ${open ? 'is-open' : ''}`} aria-expanded={open} aria-label={open ? t('frame.fold.open', { name }) : t('frame.fold.closed', { name })}
      onClick={onToggle}>
      <Icon name="chev" />
    </button>
  );
}

/* ------------------------------------------------------------------ Sections */

/**
 * A section's entry: its link, and the twisty beside it when it has categories inside.
 * @param {{ id: string, counts: Record<string, number>, fold?: import('preact').JSX.Element | null, drag?: Record<string, any> }} props
 */
function SectionEntry({ id, counts, fold = null, drag = {} }) {
  const to = `/${id}`;
  const [lit, setLit] = useState(false);
  // Saved takes a row dropped on it: the item becomes a favorite (modules/saved.md 3.8).
  const drop = id === 'saved' ? dropProps((key) => { library.change(store.favorite(key, Date.now())); say(t('frame.saved.droppedFavorite')); }, setLit) : {};
  const name = t(`frame.section.${id}`);
  const n = counts[id] ?? 0;
  const what = n ? t(`frame.count.${id}`) : '';
  const { class: dragClass = '', ...dragProps } = drag;
  return (
    <div class={`fr-row ${dragClass} ${lit ? 'is-drop' : ''}`}>
      <a class="fr-entry" href={href(to)} aria-current={isCurrent(to) ? 'page' : inSection(to) ? 'true' : undefined} data-section={id} {...menuOf({ kind: 'section', key: id })}
        title={pref('panel.collapsed') && n && !quietCount(id) ? `${name} · ${n} ${what}` : undefined} {...dragProps} {...drop}>
        <Icon name={id} />
        <span class="fr-entry__name">{name}</span>
        <Count n={n} what={what} section={id} />
      </a>
      {fold}
    </div>
  );
}

/** Following, People, Watches, Trash and Bring your stuff: looking after the library, not reading it. */
function LibraryEntries() {
  const questions = useQuery('panel.peopleQuestions').result.value ?? 0;
  const entry = (/** @type {string} */ to, /** @type {string} */ icon, /** @type {string} */ name, /** @type {any} */ extra = null) => (
    <a class="fr-entry" href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined}>
      <Icon name={icon} /><span class="fr-entry__name">{name}</span>{extra}
    </a>
  );
  return (
    <>
      {entry('/following', 'eye', t('frame.screen.following'))}
      {entry('/people', 'people', t('frame.screen.people'), <Count n={questions} what={t('frame.count.people')} />)}
      {entry('/watches', 'bell', t('frame.screen.watches'))}
      {entry('/trash', 'trash', t('frame.screen.trash'))}
      {entry('/bring', 'plus', t('frame.screen.bring'))}
    </>
  );
}

/** Today, What changed and Search, Modules: the spine's own entries (modules redesign, December 15). @param {{ id: string, n?: number }} props */
function SpineEntry({ id, n = 0 }) {
  const to = `/${id}`;
  const name = t(`frame.section.${id}`);
  const what = n ? t(`frame.count.${id}`) : '';
  return (
    <div class="fr-row">
      <a class="fr-entry" href={href(to)} aria-current={isCurrent(to) ? 'page' : inSection(to) ? 'true' : undefined} data-section={id}
        title={pref('panel.collapsed') && n ? `${name} · ${n} ${what}` : undefined}>
        <Icon name={id} />
        <span class="fr-entry__name">{name}</span>
        <Count n={n} what={what} />
      </a>
    </div>
  );
}

/** A module group's heading, which folds it (the panel shows groups, not every module). @param {{ id: string, open: boolean, n: number }} props */
function GroupHead({ id, open, n }) {
  const name = t(`frame.group.${id}`);
  return (
    <button type="button" class={`fr-group fr-group--mod fr-g-${id}`} aria-expanded={open} onClick={() => setFold(`group:${id}`, open)}
      title={pref('panel.collapsed') ? name : undefined}>
      <span class="fr-entry__name">{name}</span>
      {!open && n > 0 && pref('panel.showCounts') ? <span class="fr-group__n">{num(n)}</span> : null}
      <span class={`fr-twisty ${open ? 'is-open' : ''}`} aria-hidden="true"><Icon name="chev" /></span>
    </button>
  );
}

function SectionsTab() {
  const { now, todayEnd } = clock();
  const countRows = /** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []);
  const cats = /** @type {any[]} */ (useQuery('panel.sectionCategories').result.value ?? []);
  /** @type {Record<string, number>} */ const counts = Object.fromEntries(countRows.map((r) => [r.section, r.count]));
  const changed = useChangedCount();
  // The sections switched off aren't shown, but keep their place in your order (sections-on.js).
  const content = myContent();
  const fixed = myFixed();
  const [dragging, setDragging] = useState(/** @type {string | null} */ (null));
  const [over, setOver] = useState(/** @type {string | null} */ (null));
  const move = (/** @type {string} */ id, /** @type {string} */ to) => { if (id !== to) setPref('panel.sectionOrder', moved(contentOrder(pref('panel.sectionOrder')), id, to)); };
  /** A group's modules that are on: content sections in your order, then the rest in the registry's. @param {import('./modules/registry.js').Group} g */
  const onIn = (g) => {
    const mine = MODULES.filter((m) => m.group === g && m.section).map((m) => /** @type {string} */ (m.section));
    return [...content.filter((id) => mine.includes(id)), ...mine.filter((id) => !CONTENT.includes(id) && fixed.includes(id))];
  };
  /** A content section's entry, which drags (and moves with Alt and an arrow) within its group. @param {string} id @param {string[]} order */
  const contentEntry = (id, order) => {
    const i = order.indexOf(id);
    const inside = ordered(`section:${id}`, cats.filter((c) => c.section === id));
    // A section's categories start folded, so the panel stays short; opening one is remembered (UX review, November 29).
    const open = inside.length > 0 && !folded(`section:${id}`, true);
    const drag = {
      draggable: true,
      'aria-describedby': 'fr-reorder-hint',
      class: `${dragging === id ? 'is-dragging' : ''} ${over === id ? 'is-over' : ''}`,
      onDragStart: (/** @type {DragEvent} */ e) => { setDragging(id); e.dataTransfer?.setData('text/plain', id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; },
      onDragOver: (/** @type {DragEvent} */ e) => { if (dragging && order.includes(dragging)) { e.preventDefault(); setOver(id); } },
      onDragLeave: () => setOver(null),
      onDrop: (/** @type {DragEvent} */ e) => { e.preventDefault(); if (dragging && order.includes(dragging)) move(dragging, id); setDragging(null); setOver(null); },
      onDragEnd: () => { setDragging(null); setOver(null); },
      onKeyDown: (/** @type {KeyboardEvent} */ e) => {
        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        const to = order[i + (e.key === 'ArrowUp' ? -1 : 1)];
        if (to) { move(id, to); requestAnimationFrame(() => /** @type {HTMLElement | null} */ (document.querySelector(`.fr-panel [data-section="${id}"], .fr-more [data-section="${id}"]`))?.focus()); }
      },
    };
    return (
      <Fragment key={id}>
        <SectionEntry id={id} counts={counts} drag={drag}
          fold={inside.length ? <Twisty open={open} name={t(`frame.section.${id}`)} onToggle={() => setFold(`section:${id}`, open)} /> : null} />
        {open && inside.map((c) => {
          const to = `/${id}?cat=${encodeURIComponent(c.key)}`;
          return (
            <a key={`${id}:${c.key}`} class="fr-entry fr-entry--sub" href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined} {...menuOf({ kind: 'category', key: c.key })}
              title={t('frame.categoryIn', { name: c.name, section: t(`frame.section.${id}`) })}>
              <span class="fr-swatch" style={c.color ? { background: c.color } : undefined} />
              <span class="fr-entry__name">{c.name}</span>
              <Count n={c.unread} what={unreadWord(id)} section={id} />
            </a>
          );
        })}
      </Fragment>
    );
  };
  const libraryOpen = !folded('group:library', true);
  return (
    <div class="fr-list">
      {/* The spine: Today, What changed, Search (design round 1, C2). */}
      <SectionEntry id="home" counts={counts} />
      <SpineEntry id="changed" n={changed} />
      <SectionEntry id="search" counts={counts} />
      {/* Then the module groups, each with the modules that are on; a group shows once one of its modules is. */}
      {GROUPS.map((g) => {
        const ids = onIn(g);
        if (!ids.length) return null;
        const open = !folded(`group:${g}`, false);
        const order = ids.filter((id) => CONTENT.includes(id));
        const n = ids.reduce((a, id) => a + (quietCount(id) ? 0 : counts[id] ?? 0), 0);
        return (
          <div key={g} class={`fr-modgroup fr-g-${g}`} role="group" aria-label={t(`frame.group.${g}`)}>
            <GroupHead id={g} open={open} n={n} />
            {open && ids.map((id) => {
              if (CONTENT.includes(id)) return contentEntry(id, order);
              return <SectionEntry key={id} id={id} counts={counts} />;
            })}
          </div>
        );
      })}
      <div class="fr-rule" role="presentation" />
      {/* Your library's own screens, folded: looking after the library, not reading it (C3). */}
      <div class="fr-modgroup" role="group" aria-label={t('frame.group.library')}>
        <GroupHead id="library" open={libraryOpen} n={0} />
        {libraryOpen && <LibraryEntries />}
      </div>
      <div class="fr-rule" role="presentation" />
      <SpineEntry id="modules" />
      <SectionEntry id="settings" counts={counts} />
      <button type="button" class="fr-entry fr-entry--btn" onClick={() => { helpOpen.value = true; }} aria-haspopup="dialog">
        <Icon name="help" /><span class="fr-entry__name">{t('frame.help.entry')}</span>
      </button>
      <p id="fr-reorder-hint" class="sy-visually-hidden">{t('frame.reorder.hint')}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Taxonomy */

function TaxonomyTab() {
  const categories = /** @type {any[]} */ (useQuery('panel.categories').result.value ?? []);
  const totals = /** @type {any[]} */ (useQuery('panel.categoryTotals').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const [filter, setFilter] = useState('');
  const f = filter.trim().toLowerCase();
  const hit = (/** @type {string} */ name) => !f || name.toLowerCase().includes(f);
  const tops = ordered('categories', categories.filter((c) => !c.parentKey));
  const subsOf = (/** @type {string} */ key) => ordered(`category:${key}`, categories.filter((c) => c.parentKey === key));
  /** The sections with items filed on these categories, with their unread. */
  const sectionsOn = (/** @type {(string | null)[]} */ keys) => {
    /** @type {Map<string, number>} */ const m = new Map();
    for (const r of totals) if (keys.includes(r.key)) m.set(r.section, (m.get(r.section) ?? 0) + r.unread);
    return SECTIONS.filter((s) => m.has(s.id)).map((s) => ({ id: s.id, unread: /** @type {number} */ (m.get(s.id)) }));
  };
  const unreadOn = (/** @type {(string | null)[]} */ keys) => sectionsOn(keys).reduce((a, x) => a + x.unread, 0);
  const sectionRows = (/** @type {string} */ key, /** @type {number} */ depth) => sectionsOn([key]).map((s) => {
    const to = `/${s.id}?cat=${encodeURIComponent(key)}`;
    return (
      <a key={`${key}:${s.id}`} class={`fr-entry fr-entry--sub fr-entry--d${depth}`} href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined}>
        <Icon name={s.id} />
        <span class="fr-entry__name">{t(`frame.section.${s.id}`)}</span>
        <Count n={s.unread} what={unreadWord(s.id)} section={s.id} />
      </a>
    );
  });
  /** @type {import('preact').JSX.Element[]} */ const rows = [];
  for (const c of tops) {
    const subs = subsOf(c.key);
    const shownSubs = subs.filter((s) => hit(s.name) || hit(c.name));
    if (!hit(c.name) && !shownSubs.length) continue;
    const open = !!f || folded(`category:${c.key}`, true) === false;
    const to = `/cat/${encodeURIComponent(c.key)}`;
    rows.push(
      <div key={c.key} class="fr-row">
        <Twisty open={open} name={c.name} onToggle={() => setFold(`category:${c.key}`, open)} />
        <a class="fr-entry" href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined} {...menuOf({ kind: 'category', key: c.key })}>
          <span class="fr-swatch" style={c.color ? { background: c.color } : undefined} />
          <span class="fr-entry__name">{c.name}</span>
          <Count n={unreadOn([c.key, ...subs.map((s) => s.key)])} what={t('frame.count.unread')} />
        </a>
      </div>,
    );
    if (!open) continue;
    for (const s of shownSubs) {
      const subOpen = !!f || folded(`category:${s.key}`, true) === false;
      const has = sectionsOn([s.key]).length > 0;
      const subTo = `/cat/${encodeURIComponent(s.key)}`;
      rows.push(
        <div key={s.key} class="fr-row fr-row--sub">
          {has ? <Twisty open={subOpen} name={s.name} onToggle={() => setFold(`category:${s.key}`, subOpen)} /> : <span class="fr-twisty" aria-hidden="true" />}
          <a class="fr-entry" href={href(subTo)} aria-current={isCurrent(subTo) ? 'page' : undefined} {...menuOf({ kind: 'category', key: s.key })}>
            <span class="fr-entry__name">{s.name}</span>
            <Count n={unreadOn([s.key])} what={t('frame.count.unread')} />
          </a>
        </div>,
      );
      if (subOpen) rows.push(...sectionRows(s.key, 2));
    }
    // Filed on the category itself, not a subcategory.
    if (!subs.length) rows.push(...sectionRows(c.key, 1));
    else if (sectionsOn([c.key]).length) {
      rows.push(<p key={`${c.key}:direct`} class="fr-label fr-label--sub">{t('frame.taxonomy.direct', { name: c.name })}</p>);
      rows.push(...sectionRows(c.key, 2));
    }
  }
  const shownTags = ordered('tags', tags.filter((g) => hit(g.name)));
  const unfiled = unreadOn([null]);
  return (
    <div class="fr-list">
      <label class="fr-filter">
        <Icon name="search" />
        <input type="search" value={filter} placeholder={t('frame.taxonomy.filter')} aria-label={t('frame.taxonomy.filter')} onInput={(e) => setFilter(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </label>
      {rows}
      {!categories.length && !f && <p class="fr-note">{t('frame.taxonomy.none')}</p>}
      {shownTags.length > 0 && <p class="fr-label">{t('frame.taxonomy.tags')}</p>}
      {shownTags.map((g) => {
        const to = `/tag/${encodeURIComponent(g.key)}`;
        return (
          <a key={g.key} class="fr-entry fr-entry--tag" href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined} {...menuOf({ kind: 'tag', key: g.key })}>
            <span class="fr-hash" aria-hidden="true">#</span>
            <span class="fr-entry__name">{g.name}</span>
            <Count n={g.unread} what={t('frame.count.unread')} />
          </a>
        );
      })}
      {f && !rows.length && !shownTags.length && <p class="fr-note">{t('frame.taxonomy.noMatch', { q: filter.trim() })}</p>}
      {!f && (
        <>
          {/* Making one (round 18): the name is asked for in a sheet (app/PanelMenu.jsx). */}
          <button type="button" class="fr-entry fr-entry--new" onClick={() => { import('./PanelMenu.jsx').then((m) => m.newCategory()).catch(() => {}); }}>
            <Icon name="plus" /><span class="fr-entry__name">{t('frame.taxonomy.newCategory')}</span>
          </button>
          <button type="button" class="fr-entry fr-entry--new" onClick={() => { import('./PanelMenu.jsx').then((m) => m.newTag()).catch(() => {}); }}>
            <Icon name="plus" /><span class="fr-entry__name">{t('frame.taxonomy.newTag')}</span>
          </button>
          <div class="fr-rule" role="presentation" />
          <a class="fr-entry" href={href('/unfiled')} aria-current={isCurrent('/unfiled') ? 'page' : undefined}>
            <span class="fr-swatch fr-swatch--none" />
            <span class="fr-entry__name">{t('frame.taxonomy.unfiled')}</span>
            <Count n={unfiled} what={t('frame.count.unread')} />
          </a>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Feeds */

/** A source's health, as its dot and the words read out for it. @param {{ status: string, health: string }} s */
function health(s) {
  if (s.status === 'Paused') return { dot: 'paused', words: t('frame.health.pausedByYou') };
  if (s.status === 'Muted') return { dot: 'paused', words: t('frame.health.muted') };
  switch (s.health) {
    case 'Broken': return { dot: 'bad', words: t('frame.health.broken') };
    case 'Paused by its service': return { dot: 'paused', words: t('frame.health.pausedByService') };
    case 'Moved': return { dot: 'bad', words: t('frame.health.moved') };
    case 'Slow': return { dot: 'slow', words: t('frame.health.slow') };
    case 'Quiet': return { dot: 'quiet', words: t('frame.health.quiet') };
    default: return { dot: 'ok', words: t('frame.health.fine') };
  }
}

function SourcesTab() {
  const sources = /** @type {any[]} */ (useQuery('panel.sources').result.value ?? []);
  const order = myContent();
  return (
    <div class="fr-list">
      {order.map((id) => {
        const list = ordered(`sources:${id}`, sources.filter((s) => s.section === id));
        if (!list.length) return null;
        const open = !folded(`sources:${id}`);
        const name = t(`frame.section.${id}`);
        return (
          <Fragment key={id}>
            <button type="button" class="fr-group" aria-expanded={open} onClick={() => setFold(`sources:${id}`, open)}>
              <span class={`fr-twisty ${open ? 'is-open' : ''}`} aria-hidden="true"><Icon name="chev" /></span>
              <span class="fr-entry__name">{name}</span>
              <span class="fr-group__n">{num(list.length)}</span>
            </button>
            {open && list.map((s) => {
              const h = health(s);
              const to = `/${id}/source/${encodeURIComponent(s.key)}`;
              return (
                <a key={s.key} class="fr-entry fr-entry--source" href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined} title={h.words} {...menuOf({ kind: 'source', key: s.key, section: id })}>
                  <span class={`fr-health fr-health--${h.dot}`} />
                  <span class="fr-entry__name">{s.name}</span>
                  <span class="sy-visually-hidden">{`, ${h.words}`}</span>
                  <Count n={s.unread} what={unreadWord(id)} section={id} />
                </a>
              );
            })}
          </Fragment>
        );
      })}
      {!sources.length && <p class="fr-note">{t('frame.sources.none')}</p>}
      <div class="fr-rule" role="presentation" />
      <a class="fr-entry" href={href('/following')} aria-current={isCurrent('/following') ? 'page' : undefined}>
        <Icon name="eye" /><span class="fr-entry__name">{t('frame.sources.manage')}</span>
      </a>
    </div>
  );
}

/* ------------------------------------------------------------------ the tabs and the status line */

const TABS = ['sections', 'taxonomy', 'sources'];

/** The three tabs and the list under the chosen one. @param {{ where: string }} props where: panel or more, for ids */
export function PanelTabs({ where }) {
  const tab = TABS.includes(pref('panel.tab')) ? pref('panel.tab') : 'sections';
  const choose = (/** @type {string} */ id) => setPref('panel.tab', id);
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    const i = TABS.indexOf(tab);
    const next = e.key === 'ArrowRight' ? TABS[(i + 1) % 3] : e.key === 'ArrowLeft' ? TABS[(i + 2) % 3] : e.key === 'Home' ? TABS[0] : e.key === 'End' ? TABS[2] : null;
    if (!next) return;
    e.preventDefault();
    choose(next);
    requestAnimationFrame(() => /** @type {HTMLElement | null} */ (document.getElementById(`${where}-tab-${next}`))?.focus());
  };
  return (
    <>
      <div class="fr-tabs" role="tablist" aria-label={t('frame.tabs.label')} onKeyDown={onKey}>
        {TABS.map((id) => (
          <button key={id} type="button" role="tab" id={`${where}-tab-${id}`} aria-selected={tab === id} aria-controls={`${where}-tabpanel`}
            tabIndex={tab === id ? 0 : -1} onClick={() => choose(id)}>{t(`frame.tab.${id}`)}</button>
        ))}
      </div>
      <div class="fr-tabpanel" role="tabpanel" id={`${where}-tabpanel`} aria-labelledby={`${where}-tab-${tab}`}>
        {tab === 'taxonomy' ? <TaxonomyTab /> : tab === 'sources' ? <SourcesTab /> : <SectionsTab />}
      </div>
    </>
  );
}

/**
 * The sync line's words and dot (R14; prototype round 6): on this device, Device-only,
 * syncing, offline with changes kept, a problem in a word, or when it last synced.
 * @param {ReturnType<typeof useSync>} s
 */
export function syncLine(s) {
  if (!s.connected) return { dot: 'is-off', text: t('frame.status.local') };
  const place = placeName(s.folder.provider);
  if (pref('sync.deviceOnly')) return { dot: 'is-off', text: t('frame.status.deviceOnly') };
  if (syncing.value) return { dot: 'is-busy', text: t('frame.sync.syncing') };
  if (!online.value) return { dot: 'is-off', text: s.outbox ? t('frame.status.offlineKept', { n: s.outbox }) : t('frame.status.offline') };
  if (s.error) return { dot: 'is-trouble', text: t(`frame.status.trouble.${['permission', 'full', 'no-folder', 'locked'].includes(s.error.code) ? s.error.code : 'other'}`, { place }) };
  return { dot: '', text: s.syncedAt ? t('frame.sync.syncedWhen', { when: when(s.syncedAt) }) : t('frame.sync.notYet') };
}

/** Sync state and Needs attention (screens.md, The status line). */
export function StatusLine() {
  const attention = useAttention().count;
  const line = syncLine(useSync());
  return (
    <div class="fr-status">
      <span class={`fr-status__sync ${line.dot}`} aria-hidden="true" />
      <a class="fr-status__text" href={href('/settings/sync')}>{line.text}</a>
      {attention > 0 && (
        <a class="fr-attention" href={href('/needs-attention')} aria-current={isCurrent('/needs-attention') ? 'page' : undefined}>
          <Icon name="warn" />{t('frame.status.attention', { n: attention })}
        </a>
      )}
    </div>
  );
}

/** The panel beside the main area, on a tablet or a computer. */
export function Panel() {
  const collapsed = !!pref('panel.collapsed');
  const attention = useAttention().count;
  const startResize = (/** @type {PointerEvent} */ e) => {
    const handle = /** @type {HTMLElement} */ (e.currentTarget);
    handle.setPointerCapture(e.pointerId);
    const shell = /** @type {HTMLElement} */ (handle.closest('.fr'));
    const left = shell.getBoundingClientRect().left;
    let width = pref('panel.width');
    const onMove = (/** @type {PointerEvent} */ m) => { width = Math.round(Math.min(400, Math.max(200, m.clientX - left))); shell.style.setProperty('--fr-nav-w', `${width}px`); };
    // Let go, or taken away (a touch the browser turned into a scroll): either way the
    // drag ends there, and its listeners with it.
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove); handle.removeEventListener('pointerup', onUp); handle.removeEventListener('pointercancel', onUp);
      setPref('panel.width', width);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };
  const nudge = (/** @type {KeyboardEvent} */ e) => {
    const step = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
    if (!step) return;
    e.preventDefault();
    setPref('panel.width', Math.min(400, Math.max(200, pref('panel.width') + step)));
  };
  return (
    <nav class="fr-panel" aria-label={t('frame.panel.label')}>
      <div class="fr-panel__top">
        <a class="fr-brand" href={href('/home')}><img class="fr-brand__mark" src="/favicon.svg" alt="" width="28" height="28" /><span>{t('frame.brand')}</span></a>
        <button type="button" class="fr-iconbtn fr-wide-only" aria-label={collapsed ? t('frame.panel.expand') : t('frame.panel.collapse')} title={collapsed ? t('frame.panel.expand') : t('frame.panel.collapse')}
          onClick={() => setPref('panel.collapsed', !collapsed)}>
          <Icon name={collapsed ? 'expand' : 'collapse'} />
        </button>
      </div>
      <PanelTabs where="panel" />
      <TimerPill />
      <div class="fr-panel__foot">
        <StatusLine />
        <button type="button" class="fr-iconbtn" aria-label={t('frame.add.anything')} title={t('frame.add.anything')} onClick={() => { addOpen.value = {}; }}><Icon name="plus" /></button>
        <button type="button" class="fr-iconbtn fr-help" aria-label={t('frame.help.title')} title={t('frame.help.title')} onClick={() => { helpOpen.value = true; }}><span aria-hidden="true">?</span></button>
        {attention > 0 && (
          <a class="fr-iconbtn fr-icons-only fr-attention" href={href('/needs-attention')} aria-label={t('frame.status.attention', { n: attention })} title={t('frame.status.attention', { n: attention })}>
            <Icon name="warn" />
          </a>
        )}
      </div>
      <div class="fr-resizer" role="separator" aria-orientation="vertical" aria-label={t('frame.panel.resize')} tabIndex={0}
        aria-valuenow={pref('panel.width')} aria-valuemin={200} aria-valuemax={400} onPointerDown={startResize} onKeyDown={nudge} />
    </nav>
  );
}

