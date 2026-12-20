// The navigation panel, as in the prototype Adam approved (December 16), made easier to scan
// (layout pass, December 20): Find anything (Ctrl+K), Today, What changed, Follow anything, the
// modules you opened lately, then the groups, each with its icon and color, folded except Core and
// the one you're in, with every module that's on and gray counts; Modules and Settings; the status line at its foot. On a phone the same list
// fills the More screen (MoreScreen). Categories and sources live in Feeds (TaxonomyTab and
// SourcesTab are its Sources tab's lists).

import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { themeOpen } from './theme-switch.js';
import { keyOf } from './keymap.js';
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
import { SECTIONS, CONTENT } from './sections.js';
import { GROUPS, TOP, MODULES, sectionsOf, topOfSection } from './modules/registry.js';
import { GROUP_ICON } from './modules/group-looks.js';
import { sectionOfScreen } from './sections.js';
import { recent } from './recent.js';
import { goOpen } from './go.js';
import { isOn } from './sections-on.js';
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
export function LibraryEntries() {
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
      <span class="fr-group__icon"><Icon name={GROUP_ICON[/** @type {import('./modules/registry.js').Group} */ (id)] ?? 'modules'} /></span>
      <span class="fr-entry__name">{name}</span>
      {!open && n > 0 && pref('panel.showCounts') ? <span class="fr-group__n">{num(n)}</span> : null}
      <span class={`fr-twisty ${open ? 'is-open' : ''}`} aria-hidden="true"><Icon name="chev" /></span>
    </button>
  );
}

/** Views whose count is something else (open favorites, projects due), so a module's count leaves them out. */
const OWN_COUNT = new Set(['saved', 'projects']);
/** A module's count: its own section's and its views' unread. @param {import('./modules/registry.js').Module} m @param {Record<string, number>} counts */
const countOf = (m, counts) => sectionsOf(m).filter((s) => s === m.section || !OWN_COUNT.has(s)).reduce((a, s) => a + (quietCount(s) ? 0 : counts[s] ?? 0), 0);

/**
 * A module's entry: its icon and name, lit on any of its screens and its views' (Feeds on
 * Articles, Forums and Social), with the count of all of them. @param {{ m: import('./modules/registry.js').Module, counts: Record<string, number> }} props
 */
function ModuleEntry({ m, counts }) {
  const id = /** @type {string} */ (m.section);
  const to = `/${id}`;
  const secs = sectionsOf(m);
  const name = t(`frame.section.${id}`);
  const n = countOf(m, counts);
  const what = n ? t(`frame.count.${id}`) : '';
  const here = secs.some((s) => inSection(`/${s}`)) || (id === 'podcasts' && (inSection('/queue') || inSection('/player')));
  return (
    <div class="fr-row">
      <a class="fr-entry" href={href(to)} aria-current={isCurrent(to) ? 'page' : here ? 'true' : undefined} data-section={id} {...menuOf({ kind: 'section', key: id })}
        title={pref('panel.collapsed') && n ? `${name} · ${n} ${what}` : undefined}>
        <Icon name={id} />
        <span class="fr-entry__name">{name}</span>
        <Count n={n} what={what} />
      </a>
    </div>
  );
}

/** The panel's entries in its order (open groups only), for the 1 to 9 keys. */
export function panelOrder() {
  const on = new Set([...myContent(), ...myFixed()]);
  const mods = GROUPS.flatMap((g) => (!groupOpen(g) ? [] : TOP.filter((m) => m.group === g && m.section && on.has(m.section))
    .map((m) => /** @type {string} */ (m.section))));
  return ['home', 'changed', 'follow', ...mods, 'modules', 'settings'];
}

/** The group of the screen showing, if it's a module's. */
function groupHere() {
  const r = route.value;
  const s = sectionOfScreen(r.screen, r.params) ?? r.path.split('/')[1] ?? '';
  return s ? topOfSection(s)?.group ?? null : null;
}

/**
 * Whether a group shows its modules (layout pass, December 20): Core and the group you're in are
 * open; the rest start folded, so the panel is nineteen headings you can scan rather than 115
 * modules (Hick's law); one you open stays open until you fold it.
 * @param {string} g
 */
function groupOpen(g) {
  return !folded(`group:${g}`, g !== 'core' && g !== groupHere());
}

/** The modules you opened last, under Today (layout pass, December 20): back to one in one click. @param {{ counts: Record<string, number> }} props */
function RecentEntries({ counts }) {
  // Not the one you're in (it's lit in its group), nor Core's (always in view).
  const r = route.value;
  const here = sectionOfScreen(r.screen, r.params) ?? r.path.split('/')[1] ?? '';
  const mods = recent.value.filter((s) => s !== here).map((s) => MODULES.find((m) => m.section === s)).filter((m) => m && !m.partOf && m.group !== 'core' && isOn(/** @type {string} */ (m.section))).slice(0, 4);
  if (!mods.length) return null;
  return (
    <div class="fr-modgroup fr-recent" role="group" aria-label={t('frame.go.group.recent')}>
      <p class="fr-group fr-group--label" aria-hidden="true"><span class="fr-entry__name">{t('frame.go.group.recent')}</span></p>
      {mods.map((m) => <ModuleEntry key={`r-${m?.id}`} m={/** @type {any} */ (m)} counts={counts} />)}
    </div>
  );
}

/** Find anything (Go anywhere, Ctrl+K): at the top of the panel, where people look for search. */
function FindButton() {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <div class="fr-row">
      <button type="button" class="fr-entry fr-find" onClick={() => { goOpen.value = true; }} aria-keyshortcuts="Control+K Meta+K" title={pref('panel.collapsed') ? t('frame.go.find') : undefined}>
        <Icon name="search" />
        <span class="fr-entry__name">{t('frame.go.find')}</span>
        <kbd class="fr-find__key" aria-hidden="true">{mac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
    </div>
  );
}

/**
 * The panel's one list, as in the prototype Adam approved (December 16): Today, What changed,
 * Search and Follow anything; then every group, A to Z, with its modules in the order Adam gave
 * them (Round 3, December 17; app/modules/registry.js); then Modules
 * and Settings. Views inside a module (Articles in Feeds, Videos in Podcasts, Projects in Tasks)
 * are reached from the module's own tabs.
 */
function SectionsTab() {
  const { now, todayEnd } = clock();
  const countRows = /** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []);
  /** @type {Record<string, number>} */ const counts = Object.fromEntries(countRows.map((r) => [r.section, r.count]));
  const changed = useChangedCount();
  const on = new Set([...myContent(), ...myFixed()]);
  // Going into a module whose group you folded opens the group, so the panel shows where you are.
  const here = groupHere();
  useEffect(() => { if (here && pref('panel.folds')?.[`group:${here}`] === true) setFold(`group:${here}`, false); }, [here]);
  // ...and keeps the module you're in in sight, as the group opens below the fold.
  const path = route.value.path;
  useEffect(() => {
    const at = setTimeout(() => document.querySelector('.fr-panel .fr-modgroup:not(.fr-recent) a[aria-current]')?.scrollIntoView({ block: 'nearest' }), 60);
    return () => clearTimeout(at);
  }, [path]);
  return (
    <div class="fr-list">
      <FindButton />
      <SectionEntry id="home" counts={counts} />
      <SpineEntry id="changed" n={changed} />
      <SpineEntry id="follow" />
      <RecentEntries counts={counts} />
      {GROUPS.map((g) => {
        // In the registry's order: each group's modules as Adam ordered them (Round 3), not A to Z.
        const mods = TOP.filter((m) => m.group === g && m.section && on.has(m.section)).map((m) => ({ m }));
        if (!mods.length) return null;
        const open = groupOpen(g);
        const n = mods.reduce((a, { m }) => a + countOf(m, counts), 0);
        return (
          <div key={g} class={`fr-modgroup fr-g-${g}`} role="group" aria-label={t(`frame.group.${g}`)}>
            <GroupHead id={g} open={open} n={n} />
            {open && mods.map(({ m }) => <ModuleEntry key={m.id} m={m} counts={counts} />)}
          </div>
        );
      })}
      <div class="fr-rule" role="presentation" />
      <SpineEntry id="modules" />
      <SectionEntry id="settings" counts={counts} />
    </div>
  );
}

/* ------------------------------------------------------------------ Taxonomy */

export function TaxonomyTab() {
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

/** @param {{ only?: string[] }} [props] only: these sections' sources (Feeds shows its own three) */
export function SourcesTab({ only } = {}) {
  const sources = /** @type {any[]} */ (useQuery('panel.sources').result.value ?? []);
  const order = myContent().filter((id) => !only || only.includes(id));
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
      {!sources.length && <p class="fr-note">{t('frame.feeds.noneFollowed')}</p>}
      <div class="fr-rule" role="presentation" />
      <a class="fr-entry" href={href('/following')} aria-current={isCurrent('/following') ? 'page' : undefined}>
        <Icon name="eye" /><span class="fr-entry__name">{t('frame.feeds.manage')}</span>
      </a>
    </div>
  );
}

/* ------------------------------------------------------------------ the tabs and the status line */

/** The panel's list (the More screen on a phone shows the same). @param {{ where: string }} props */
export function PanelTabs({ where }) {
  return <div class="fr-tabpanel" id={`${where}-list`}><SectionsTab /></div>;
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
        <button type="button" class="fr-iconbtn" aria-label={t('frame.go.theme')} title={t('frame.go.themeKey', { key: keyOf('theme') })} aria-expanded={themeOpen.value} onClick={() => { themeOpen.value = !themeOpen.value; }}><Icon name="palette" /></button>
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

