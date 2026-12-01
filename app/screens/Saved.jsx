// Saved (R9 step 2; modules/saved.md 3.1, prototype round 3): the front door to your
// favorites, not a table. A tile per section opens that section's own table at its
// Favorites filter; then Recent favorites, By tag and By category, the latest Notes, and
// Dusty when it's on. Favorite anything, anywhere, and it's here.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { wordsFor } from '../words.js';
import { when, exact, formatDate } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { href } from '../router.js';
import { pref } from '../prefs.js';
import { myContent } from '../sections-on.js';
import { ScreenHead, Empty, useMenuDismiss } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { TagsField, dropProps } from '../favorites.jsx';
import { NoteRow } from '../notes.jsx';
import { ExportMenu } from './SavedGroup.jsx';
import { readSavedExport } from '@core/saved-io.js';
import { linksChanges } from '../saved-import.js';
import { sizeWords } from '../sizes.js';

const DAY = 86_400_000;
/** Show done on Saved, for the session; until pressed, the setting. */
const showDone = signal(/** @type {boolean | null} */ (null));
export const savedDone = () => showDone.value ?? Boolean(pref('saved.showDone'));

/** An item's own page. @param {{ section: string, key: string }} x */
export const itemPath = (x) => `/${x.section}/item/${encodeURIComponent(x.key)}`;

/** About how much this device keeps, as the browser counts it. */
function useStorage() {
  const [used, setUsed] = useState(/** @type {number | null} */ (null));
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsed(e.usage ?? null)).catch(() => {});
  }, []);
  return used;
}

/** A section's tile: its favorites, the newest, and the unread among them. @param {{ id: string, n: number, newest?: string | null, unread?: number }} props */
function Tile({ id, n, newest, unread = 0 }) {
  const to = id === 'tasks' ? '/tasks?favorites=1' : `/${id}?favorites=1`;
  return (
    <a class="fr-tile" href={href(to)}>
      <span class="fr-tile__name"><Icon name={id} />{t(`frame.section.${id}`)}</span>
      <span class="fr-tile__big fr-num">{n}</span>
      <span class="fr-tile__sub">{newest ?? t('frame.saved.nothingYet')}{unread ? ` · ${t(`frame.saved.unread.${id}`, { n: unread })}` : ''}</span>
    </a>
  );
}

/** A tag's or a category's tile, with its mix of sections. @param {{ to: string, name: string, n: number, sections: string | null, date?: number | null, color?: string | null, tag?: boolean }} props */
function GroupTile({ to, name, n, sections, date, color, tag = false }) {
  const mix = (sections ?? '').split(',').filter(Boolean);
  const [lit, setLit] = useState(false);
  const tagKey = decodeURIComponent(to.split('/').pop() ?? '');
  // A row dropped on a tag's tile is tagged with it (3.8).
  const drop = tag ? dropProps((key) => { library.change(store.tagItem(key, tagKey, true)); say(t('frame.saved.droppedTag', { tag: name })); }, setLit) : {};
  return (
    <a class={`fr-tile ${lit ? 'is-drop' : ''}`} href={href(to)} data-tag-tile={tag ? tagKey : undefined} style={color ? { borderTopColor: color } : undefined} {...drop}>
      <span class="fr-tile__name">{tag ? `#${name}` : name}</span>
      <span class="fr-tile__big fr-num">{n}</span>
      <span class="fr-tile__sub">{mix.map((s) => t(`frame.section.${s}`)).join(', ')}{date ? ` · ${t('frame.saved.byDate', { date: formatDate({ month: 'short', day: 'numeric', year: 'numeric' }, new Date(date)) })}` : ''}</span>
    </a>
  );
}

/**
 * A favorite in Saved's lists: its section, where it's from, when it was favorited, its
 * tags and why; Done in one tap, and a menu with Tags and note and Unfavorite.
 * @param {{ x: any, now: number, children?: import('preact').ComponentChildren }} props
 */
export function SavedRow({ x, now, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const close = () => { if (ref.current) ref.current.open = false; };
  const unfavorite = async () => {
    close();
    await library.change(store.favorite(x.key, null));
    say(t('frame.saved.unfavorited', { title: x.title }), () => library.change([...store.favorite(x.key, x.favoritedAt), ...(x.doneAt ? store.done(x.key, x.doneAt) : [])]));
  };
  return (
    <li class={`fr-rows__row fr-saved-row ${x.doneAt ? 'is-done' : ''}`} draggable data-item={x.key}>
      <a class="fr-saved-row__body" href={href(itemPath(x))}>
        <span class="fr-saved-row__title">{x.doneAt ? <span class="fr-badge">{t('frame.saved.doneMark')}</span> : null}{x.title}</span>
        <span class="fr-rows__meta">
          <span class="fr-badge fr-badge--section">{t(`frame.section.${x.section}`)}</span>
          {x.sourceName ? ` ${x.sourceName} ·` : ''}{' '}
          <time dateTime={new Date(x.favoritedAt).toISOString()} title={exact(x.favoritedAt)}>{t('frame.saved.favoritedWhen', { when: when(x.favoritedAt, now) })}</time>
          {x.tags ? ` · ${x.tags.split(', ').map((/** @type {string} */ g) => `#${g}`).join(' ')}` : ''}
          {x.why ? <i>{` · ${x.why}`}</i> : null}
        </span>
      </a>
      {children}
      <button type="button" class="fr-iconbtn" aria-pressed={Boolean(x.doneAt)} aria-label={x.doneAt ? t('frame.saved.notDone', { title: x.title }) : t('frame.saved.doneOf', { title: x.title })}
        title={x.doneAt ? t('frame.saved.notDoneShort') : t('frame.saved.done')} onClick={() => library.change(store.done(x.key, x.doneAt ? null : Date.now()))}>
        <Icon name="check" />
      </button>
      <details class="fr-menu" ref={ref}>
        <summary class="fr-iconbtn" aria-label={t('frame.saved.menu', { title: x.title })}><Icon name="more" /></summary>
        <div class="fr-menu__body" role="group" aria-label={t('frame.saved.menu', { title: x.title })}>
          <button type="button" class="fr-menu__item" onClick={() => { close(); setOpen(!open); }}>{t('frame.saved.tagsAndNote')}</button>
          <button type="button" class="fr-menu__item" onClick={unfavorite}>{t('frame.saved.unfavorite')}</button>
        </div>
      </details>
      {open && (
        <div class="fr-favmore">
          <span class="fr-tagsfield">
            <span class="fr-tagsfield__label" id={`fr-tags-${x.key}`}>{t('frame.saved.tags')}</span>
            <TagsField query="items.tagsOf" itemKey={x.key} tag={store.tagItem} id={`fr-tags-${x.key}`} placeholder={t('frame.tasks.tagsPlaceholder')} />
          </span>
        </div>
      )}
    </li>
  );
}

/** Untouched for 90 days: Done or Unfavorite in one tap (3.1.2). @param {{ now: number }} props */
function Dusty({ now }) {
  const before = Math.floor((now - 90 * DAY) / DAY) * DAY;
  const rows = /** @type {any[]} */ (useQuery('saved.dusty', { before }).result.value ?? []);
  return (
    <section class="fr-saved__part" aria-labelledby="fr-saved-dusty">
      <h2 class="fr-label" id="fr-saved-dusty">{t('frame.saved.dusty')} <span class="fr-muted">{t('frame.saved.dustyWhy')}</span></h2>
      {rows.length ? (
        <ul class="fr-rows">
          {rows.map((x) => (
            <li key={x.key} class="fr-rows__row fr-saved-row">
              <a class="fr-saved-row__body" href={href(itemPath(x))}>
                <span class="fr-saved-row__title">{x.title}</span>
                <span class="fr-rows__meta">{t(`frame.section.${x.section}`)} · {t('frame.saved.favoritedWhen', { when: when(x.favoritedAt, now) })}</span>
              </a>
              <button type="button" class="fr-btn" onClick={() => library.change(store.done(x.key, Date.now()))}>{t('frame.saved.done')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.favorite(x.key, null))}>{t('frame.saved.unfavorite')}</button>
            </li>
          ))}
        </ul>
      ) : <p class="fr-muted">{t('frame.saved.nothingDusty')}</p>}
    </section>
  );
}

const APP_NAMES = /** @type {Record<string, string>} */ ({ bookmarks: 'a bookmarks file', pocket: 'Pocket', instapaper: 'Instapaper', raindrop: 'Raindrop', omnivore: 'Omnivore', seymour: 'Seymour', csv: 'a CSV file' });

/** Bring links in, take favorites out, and what's kept on this device (3.6). */
/**
 * Save from any page (round 10): on a phone with Seymour installed, its share sheet; on a
 * computer, a bookmark to drag to the bookmarks bar, which opens Seymour's Share on the page
 * it's clicked on (the same /share the share sheet uses). Clicked here, it does nothing.
 */
function SaveAnywhere() {
  const code = `javascript:(()=>{window.open(${JSON.stringify(`${location.origin}/share?url=`)}+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title),'_blank')})()`;
  return (
    <>
      <h3 class="fr-label">{t('frame.saved.anywhere')}</h3>
      <p class="fr-hint">{t('frame.saved.anywhereHint')}</p>
      <div class="fr-toolbar">
        <a class="fr-btn fr-saved-bookmarklet" href={code} draggable={true} onClick={(e) => { e.preventDefault(); say(t('frame.saved.anywhereDrag')); }}>
          <Icon name="saved" />{t('frame.saved.anywhereButton')}
        </a>
      </div>
    </>
  );
}

function SavedMore() {
  const [section, setSection] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = /** @type {any[]} */ (useQuery('saved.all', { section: section || null }).result.value ?? []);
  const kept = /** @type {any[]} */ (useQuery('offline.summary').result.value ?? []);
  const order = myContent();
  const bring = async (/** @type {Event} */ e) => {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const got = readSavedExport(await file.text());
      if (!got || !got.links.length) { say(t('frame.saved.importNothing')); return; }
      const made = await linksChanges(got.links);
      await wordsFor('imports');
      await library.importRun({ app: APP_NAMES[got.app] ?? got.app, what: t('frame.imp.what.links', { n: made.added }), changes: made.changes });
      const r = made;
      say(t('frame.saved.imported', { n: r.added, from: APP_NAMES[got.app] ?? got.app }) + (r.already ? ` ${t('frame.saved.importedAlready', { n: r.already })}` : ''));
    } catch (err) {
      console.error('Importing favorites', err);
      say(t('frame.saved.importFailed'));
    } finally { setBusy(false); }
  };
  const title = section ? `${t('frame.section.saved')}: ${t(`frame.section.${section}`)}` : t('frame.section.saved');
  return (
    <section class="fr-setcard fr-saved-more" aria-labelledby="fr-saved-more">
      <h2 class="fr-label" id="fr-saved-more">{t('frame.saved.bringTake')}</h2>
      <div class="fr-toolbar">
        <label class={`fr-btn fr-btn--wrap ${busy ? 'is-busy' : ''}`}>
          {t('frame.saved.import')}
          <input type="file" class="sy-visually-hidden" accept=".html,.htm,.csv,.json,text/html,text/csv,application/json" disabled={busy} onChange={bring} />
        </label>
      </div>
      <p class="fr-hint">{t('frame.saved.importHint')}</p>
      <SaveAnywhere />
      {/* Export only once there's something to take (design review, November 29). */}
      {(rows.length > 0 || section !== '') && <div class="fr-toolbar">
        <select class="fr-select" value={section} aria-label={t('frame.saved.exportWhich')} onChange={(e) => setSection(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.saved.exportAll')}</option>
          {order.map((id) => <option key={id} value={id}>{t(`frame.section.${id}`)}</option>)}
        </select>
        <ExportMenu rows={rows} title={title} file={`seymour-favorites${section ? `-${section}` : ''}`} />
      </div>}
      <h3 class="fr-label">{t('frame.saved.keptOffline')}</h3>
      <ul class="fr-rows">
        {order.map((id) => {
          const k = kept.find((x) => x.section === id);
          return <li key={id} class="fr-rows__row"><span>{t(`frame.section.${id}`)}</span><span class="fr-muted">{t(`frame.saved.keeps.${id}`)}{k ? ` · ${t('frame.saved.keptCount', { n: k.n })}${k.bytes ? `, ${sizeWords(k.bytes)}` : ''}` : ''}</span></li>;
        })}
      </ul>
      <p class="fr-hint">{t('frame.saved.keptHint')} <a class="fr-link" href={href('/settings/sections')}>{t('frame.saved.keptSettings')}</a></p>
    </section>
  );
}

export function SavedScreen() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const done = savedDone();
  const summary = /** @type {any} */ (useQuery('saved.summary').result.value);
  const sections = /** @type {any[]} */ (useQuery('saved.sections', { done }).result.value ?? []);
  const tasks = /** @type {any} */ (useQuery('saved.tasks').result.value);
  const recent = /** @type {any[]} */ (useQuery('saved.recent', { done, limit: 10 }).result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('saved.tags', { done }).result.value ?? []);
  const cats = /** @type {any[]} */ (useQuery('saved.categories', { done }).result.value ?? []);
  const notes = /** @type {any[]} */ (useQuery('notes.list', { limit: 4 }).result.value ?? []);
  const used = useStorage();
  const [more, setMore] = useState(false);
  const bySection = Object.fromEntries(sections.map((s) => [s.section, s]));
  const order = myContent();
  const open = summary?.open ?? 0;
  const doneCount = (summary?.favorites ?? 0) - open;
  const sub = summary ? [`${t('frame.saved.sub', { n: open })} ${t('frame.saved.across', { n: summary.sections })}`, t('frame.saved.subDone', { n: doneCount }), used ? t('frame.saved.subStored', { size: sizeWords(used) }) : ''].filter(Boolean).join(' · ') : '';
  if (summary && !summary.favorites && !(tasks?.n) && !notes.length) {
    return (
      <div class="fr-screen">
        <ScreenHead title={t('frame.section.saved')} />
        <Empty title={t('frame.saved.empty.title')} text={t('frame.saved.empty.text')} />
        <SavedMore />
      </div>
    );
  }
  return (
    <div class="fr-screen fr-saved">
      <ScreenHead title={t('frame.section.saved')} sub={sub} actions={(
        <>
          <button type="button" class={`fr-btn ${done ? 'is-on' : 'fr-btn--quiet'}`} aria-pressed={done} onClick={() => { showDone.value = !done; }}><Icon name="check" />{t('frame.saved.showDone')}</button>
          <a class="fr-btn" href={href('/saved/notes')}><Icon name="articles" />{t('frame.saved.notes')}</a>
          <button type="button" class="fr-btn fr-btn--quiet" aria-expanded={more} onClick={() => setMore(!more)}><Icon name="more" />{t('frame.saved.more')}</button>
        </>
      )} />
      {more && <SavedMore />}
      <p class="fr-hint">{t('frame.saved.intro')}</p>
      {/* With no favorites yet (only notes or tasks), a grid of zero tiles is noise: the line above says how it fills. */}
      {(summary?.favorites || tasks?.n) ? <div class="fr-tiles">
        <Tile id="tasks" n={tasks?.n ?? 0} newest={tasks?.newest} />
        {order.map((id) => <Tile key={id} id={id} n={bySection[id]?.n ?? 0} newest={bySection[id]?.newest} unread={bySection[id]?.unread ?? 0} />)}
      </div> : null}
      <section class="fr-saved__part" aria-labelledby="fr-saved-recent">
        <h2 class="fr-label" id="fr-saved-recent">{t('frame.saved.recent')}</h2>
        {recent.length ? <ul class="fr-rows">{recent.map((x) => <SavedRow key={x.key} x={x} now={now} />)}</ul> : <p class="fr-muted">{t('frame.saved.noRecent')}</p>}
      </section>
      <section class="fr-saved__part" aria-labelledby="fr-saved-tags">
        <h2 class="fr-label" id="fr-saved-tags">{t('frame.saved.byTag')}</h2>
        <p class="fr-hint">{t('frame.saved.byTagHint')}</p>
        {tags.length ? (
          <div class="fr-tiles">{tags.map((g) => <GroupTile key={g.key} tag to={`/saved/tag/${encodeURIComponent(g.key)}`} name={g.name} n={g.n} sections={g.sections} date={g.date} color={g.color} />)}</div>
        ) : <p class="fr-muted">{t('frame.saved.noTags')}</p>}
      </section>
      <section class="fr-saved__part" aria-labelledby="fr-saved-cats">
        <h2 class="fr-label" id="fr-saved-cats">{t('frame.saved.byCategory')}</h2>
        {cats.length ? (
          <div class="fr-tiles">{cats.map((c) => <GroupTile key={c.key} to={`/saved/cat/${encodeURIComponent(c.key)}`} name={c.name} n={c.n} sections={c.sections} color={c.color} />)}</div>
        ) : <p class="fr-muted">{t('frame.saved.noCategories')}</p>}
      </section>
      <section class="fr-saved__part" aria-labelledby="fr-saved-notes">
        <div class="fr-saved__parthead">
          <h2 class="fr-label" id="fr-saved-notes">{t('frame.saved.notes')}</h2>
          <a class="fr-link" href={href('/saved/notes')}>{t('frame.saved.openAll')}</a>
        </div>
        {notes.length ? <ul class="fr-rows">{notes.map((m) => <NoteRow key={m.key} m={m} now={now} />)}</ul> : <p class="fr-muted">{t('frame.saved.noNotes')}</p>}
      </section>
      {Boolean(pref('saved.dusty')) && <Dusty now={now} />}
    </div>
  );
}
