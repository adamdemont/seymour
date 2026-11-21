// A tag's favorites and a category's (R9 step 3; modules/saved.md 3.4, prototype round 3).
// Tags do the collection job: a hand-picked set across sections, shared with Tasks. A tag's
// page has its note and date, its open tasks, and Clear Done items after 30 days; its
// favorites By section or Mixed in your own order (drag, or Move up and Move down); Share,
// Export and Print. A category's page lists what's filed there, by section.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import { exportFavorites, favoritesMarkdown } from '@core/saved-io.js';
import * as store from '@db/v2/store.js';
import { between } from '@db/v2/position.js';
import { library, useQuery } from '../library.js';
import { route, href } from '../router.js';
import { pref } from '../prefs.js';
import { contentOrder } from '../sections.js';
import { ScreenHead, Empty, useMenuDismiss } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { download } from '../reading.js';
import { ShareListButton } from '../ShareList.jsx';
import { SavedRow, savedDone } from './Saved.jsx';
import { dueWords, days } from '../tasks.js';

/** A date input's value, from a time. @param {number | null} ms */
const dateValue = (ms) => (ms == null ? '' : (() => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })());
/** A time at local noon, from a date input's value. @param {string} v */
const dateOf = (v) => { const [y, m, d] = v.split('-').map(Number); return y && m && d ? new Date(y, m - 1, d, 12).getTime() : null; };

/** Favorites grouped by section, each group under its name. @param {{ rows: any[], now: number }} props */
function BySection({ rows, now }) {
  // In the panel's order of sections.
  /** @type {Map<string, any[]>} */ const groups = new Map(contentOrder(pref('panel.sectionOrder')).map((id) => [id, []]));
  for (const x of rows) groups.set(x.section, [...(groups.get(x.section) ?? []), x]);
  for (const [id, list] of groups) if (!list.length) groups.delete(id);
  return (
    <>
      {[...groups].map(([section, list]) => (
        <section key={section} class="fr-saved__part" aria-labelledby={`fr-group-${section}`}>
          <h2 class="fr-label" id={`fr-group-${section}`}><Icon name={section} /> {t(`frame.section.${section}`)} <span class="fr-muted">{list.length}</span></h2>
          <ul class="fr-rows">{list.map((x) => <SavedRow key={x.key} x={x} now={now} />)}</ul>
        </section>
      ))}
    </>
  );
}

/**
 * Mixed, in your order: drag a row, or Move up and Move down. The first move writes a place
 * for every row, so the order holds as favorites come and go.
 * @param {{ rows: any[], now: number, tagKey: string }} props
 */
function Mixed({ rows, now, tagKey }) {
  const dragging = useRef(/** @type {string | null} */ (null));
  const [over, setOver] = useState(/** @type {string | null} */ (null));
  const move = async (/** @type {string} */ key, /** @type {number} */ to) => {
    const order = rows.filter((x) => x.key !== key);
    const it = rows.find((x) => x.key === key);
    if (!it) return;
    order.splice(Math.max(0, Math.min(to, order.length)), 0, it);
    // Every row gets its place in the new order; only the ones that moved are written.
    /** @type {any[]} */ const changes = [];
    let prev = /** @type {string | null} */ (null);
    const at = Date.now();
    for (const x of order) {
      const pos = between(prev, null);
      if (!x.placed || x.position !== pos) changes.push(...store.orderInTag(tagKey, x.key, pos, Boolean(x.placed), at));
      prev = pos;
    }
    if (changes.length) await library.change(changes);
  };
  return (
    <ul class="fr-rows fr-saved-mixed">
      {rows.map((x, i) => (
        <SavedRowDraggable key={x.key} x={x} now={now} over={over === x.key}
          onDragStart={() => { dragging.current = x.key; }}
          onDragOver={() => setOver(x.key)}
          onDrop={() => { const k = dragging.current; dragging.current = null; setOver(null); if (k && k !== x.key) move(k, i); }}>
          <button type="button" class="fr-iconbtn" disabled={i === 0} aria-label={t('frame.saved.moveUp', { title: x.title })} title={t('frame.saved.moveUpShort')} onClick={() => move(x.key, i - 1)}><Icon name="up" /></button>
          <button type="button" class="fr-iconbtn" disabled={i === rows.length - 1} aria-label={t('frame.saved.moveDown', { title: x.title })} title={t('frame.saved.moveDownShort')} onClick={() => move(x.key, i + 1)}><Icon name="down" /></button>
        </SavedRowDraggable>
      ))}
    </ul>
  );
}

/** @param {{ x: any, now: number, over: boolean, onDragStart: () => void, onDragOver: () => void, onDrop: () => void, children: import('preact').ComponentChildren }} props */
function SavedRowDraggable({ x, now, over, onDragStart, onDragOver, onDrop, children }) {
  return (
    <div class={`fr-saved-drag ${over ? 'is-over' : ''}`} onDragStart={onDragStart} onDragOver={(e) => { e.preventDefault(); onDragOver(); }} onDrop={(e) => { e.preventDefault(); onDrop(); }}>
      <SavedRow x={x} now={now}>{children}</SavedRow>
    </div>
  );
}

/** Export a set of favorites: a bookmarks file, Markdown, CSV or JSON. @param {{ rows: any[], title: string, file: string }} props */
export function ExportMenu({ rows, title, file }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const out = (/** @type {'html' | 'md' | 'csv' | 'json'} */ format) => {
    const made = exportFavorites(format, rows, title);
    download(`${file}.${made.ext}`, made.text, made.type);
    if (ref.current) ref.current.open = false;
  };
  return (
    <details class="fr-menu" ref={ref}>
      <summary class="fr-btn">{t('frame.saved.export')}</summary>
      <div class="fr-menu__body" role="group" aria-label={t('frame.saved.export')}>
        {/** @type {const} */ (['html', 'md', 'csv', 'json']).map((f) => <button key={f} type="button" class="fr-menu__item" onClick={() => out(f)}>{t(`frame.saved.exportAs.${f}`)}</button>)}
      </div>
    </details>
  );
}

/** A tag's note, date and clear rule; saved as you leave each. @param {{ g: any }} props */
function TagCard({ g }) {
  const [note, setNote] = useState(g.note ?? '');
  useEffect(() => { setNote(g.note ?? ''); }, [g.key, g.note]);
  const save = (/** @type {{ note?: string, date?: number | null }} */ v) => library.change(store.tagPage(g.key, { note: v.note ?? note, date: v.date !== undefined ? v.date : g.date }));
  return (
    <div class="fr-setcard fr-tagcard">
      <label class="fr-tagcard__note">
        <span class="fr-tagsfield__label">{t('frame.saved.tagNote')}</span>
        <textarea class="fr-input" rows={2} value={note} placeholder={t('frame.saved.tagNotePlaceholder')}
          onInput={(e) => setNote(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} onBlur={() => { if (note !== (g.note ?? '')) save({ note }); }} />
      </label>
      <div class="fr-tagcard__side">
        <label>
          <span class="fr-tagsfield__label">{t('frame.saved.tagDate')}</span>
          <input class="fr-input" type="date" value={dateValue(g.date)} onChange={(e) => save({ date: dateOf(/** @type {HTMLInputElement} */ (e.currentTarget).value) })} />
        </label>
        <label class="fr-task-inline">
          <input type="checkbox" checked={Boolean(g.clearAfterDays)} onChange={(e) => library.change(store.tagPage(g.key, { clearAfterDays: /** @type {HTMLInputElement} */ (e.currentTarget).checked ? 30 : null }))} />
          {t('frame.saved.clearDone')}
        </label>
      </div>
    </div>
  );
}

/** Share a tag's favorites: the phone's share sheet, or copied. @param {any[]} rows @param {string} title */
async function share(rows, title) {
  const text = favoritesMarkdown(rows, title);
  try {
    if (navigator.share) { await navigator.share({ title, text }); return; }
    await navigator.clipboard.writeText(text);
    say(t('frame.saved.copiedList'));
  } catch (e) {
    if (/** @type {any} */ (e)?.name !== 'AbortError') say(t('frame.notes.copyFailed'));
  }
}

const VIEWS = ['section', 'mixed'];

/** @param {{ tagKey: string }} props */
function TagScreen({ tagKey }) {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const done = savedDone();
  const g = /** @type {any} */ (useQuery('saved.tag', { key: tagKey }).result.value);
  const rows = /** @type {any[]} */ (useQuery('saved.tagItems', { key: tagKey, done }).result.value ?? []);
  const tasks = /** @type {any[]} */ (useQuery('saved.tagTasks', { key: tagKey }).result.value ?? []);
  const [view, setView] = useState('section');
  if (g === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (!g) return <div class="fr-screen"><Empty title={t('frame.saved.noSuchTag')} text={t('frame.saved.noSuchTagText')}><a class="fr-btn" href={href('/saved')}>{t('frame.saved.backToSaved')}</a></Empty></div>;
  const kinds = new Set(rows.map((x) => x.section)).size;
  const title = `#${g.name}`;
  const sub = [`${t('frame.saved.sub', { n: rows.length })} ${t('frame.saved.across', { n: kinds })}`, tasks.length ? t('frame.saved.tagTasksSub', { n: tasks.length }) : '',
    g.date ? t('frame.saved.byDate', { date: formatDate({ month: 'short', day: 'numeric', year: 'numeric' }, new Date(g.date)) }) : ''].filter(Boolean).join(' · ');
  return (
    <div class="fr-screen fr-saved fr-saved-group">
      <ScreenHead title={title} sub={sub} actions={(
        <>
          <button type="button" class="fr-btn" disabled={!rows.length} onClick={() => share(rows, title)}><Icon name="ext" />{t('frame.saved.share')}</button>
          <ShareListButton from="tag" listKey={g.key} name={title} count={rows.length} />
          <ExportMenu rows={rows} title={title} file={`seymour-${g.name.replace(/[^\w-]+/g, '-').toLowerCase()}`} />
          <button type="button" class="fr-btn fr-btn--quiet" disabled={!rows.length} onClick={() => print()}>{t('frame.saved.print')}</button>
        </>
      )} />
      <TagCard g={g} />
      <div class="fr-seg" role="radiogroup" aria-label={t('frame.saved.groupBy')}>
        {VIEWS.map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}>{t(`frame.saved.view.${v}`)}</button>)}
      </div>
      {!rows.length ? <Empty title={t('frame.saved.noTagFavorites')} text={t('frame.saved.noTagFavoritesText')} />
        : view === 'mixed' ? <><Mixed rows={rows} now={now} tagKey={g.key} /><p class="fr-hint">{t('frame.saved.mixedHint')}</p></>
          : <BySection rows={rows} now={now} />}
      {tasks.length > 0 && (
        <section class="fr-saved__part" aria-labelledby="fr-tag-tasks">
          <h2 class="fr-label" id="fr-tag-tasks"><Icon name="tasks" /> {t('frame.saved.tagTasks', { tag: g.name })}</h2>
          <ul class="fr-rows">
            {tasks.map((x) => (
              <li key={x.key} class="fr-rows__row">
                <a class="fr-link" href={href(`/tasks/${encodeURIComponent(x.key)}`)}>{x.title}</a>
                {x.dueAt != null && <span class="fr-muted">{dueWords(x, days())}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** @param {{ catKey: string }} props */
function CategoryScreen({ catKey }) {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const done = savedDone();
  const c = /** @type {any} */ (useQuery('saved.category', { key: catKey }).result.value);
  const rows = /** @type {any[]} */ (useQuery('saved.categoryItems', { key: catKey, done }).result.value ?? []);
  if (c === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (!c) return <div class="fr-screen"><Empty title={t('frame.saved.noSuchCategory')} text={t('frame.saved.noSuchTagText')}><a class="fr-btn" href={href('/saved')}>{t('frame.saved.backToSaved')}</a></Empty></div>;
  return (
    <div class="fr-screen fr-saved fr-saved-group">
      <ScreenHead title={c.name} sub={t('frame.saved.categorySub', { n: rows.length })} actions={<><ShareListButton from="cat" listKey={c.key} name={c.name} count={rows.length} /><ExportMenu rows={rows} title={c.name} file={`seymour-${c.name.replace(/[^\w-]+/g, '-').toLowerCase()}`} /></>} />
      {rows.length ? <BySection rows={rows} now={now} /> : <Empty title={t('frame.saved.noCategoryFavorites')} />}
    </div>
  );
}

/** /saved/tag/:tag and /saved/cat/:cat. */
export function SavedGroupScreen() {
  const p = route.value.params;
  return p.tag ? <TagScreen tagKey={p.tag} /> : <CategoryScreen catKey={p.cat} />;
}
