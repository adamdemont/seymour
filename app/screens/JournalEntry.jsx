// A journal entry (R12 step 1; modules/journal.md, 14.1; prototype round 4's entry sheet, as
// a page at /journal/<key>): an optional title, the day it's about, Draft or Final, the text
// with Markdown (Write and Preview), a category and tags, what it links to (Link searches
// your library), Move to Trash with Undo. Saved as you type. A new entry left empty is
// removed when you leave it.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { markdownToHtml } from '@core/markdown.js';
import { wordCount } from '@core/clean.js';
import * as store from '@db/v2/store.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { TagsField } from '../favorites.jsx';
import { ItemText } from '../components/ItemText.jsx';
import { dayWords, dayBounds, entryTitle, fromDayWhy, linkPath, linkIcon, today } from '../journal.js';
import { pref } from '../prefs.js';
import { ClashNote } from '../Clashes.jsx';
import { useWords } from '../words.js';

/** How many prompts there are (frame.prompt.q1 to q32, app/catalog/en-prompts.js). */
export const PROMPTS = 32;
/** A number from a string, so each entry starts on a prompt of its own. @param {string} s */
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Prompts on a blank entry (14.1.4; the module research, Journal quick wins): a gentle
 * question to start from, while the entry is empty. Use it puts it at the top as a quote;
 * Another shows a different one. Nothing asks how much you did; nothing is sent anywhere.
 * @param {{ seed: string, onUse: (q: string) => void }} props
 */
function Prompt({ seed, onUse }) {
  const ready = useWords('prompts');
  const [n, setN] = useState(() => hash(seed) % PROMPTS);
  if (!ready) return null;
  const q = t(`frame.prompt.q${n + 1}`);
  return (
    <p class="fr-jprompt">
      <span class="fr-muted">{t('frame.prompt.lead')}</span>{' '}
      <span class="fr-jprompt__q" aria-live="polite">{q}</span>
      <span class="fr-jprompt__acts">
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => onUse(q)}>{t('frame.prompt.use')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setN((n + 1 + (hash(`${seed}${n}`) % (PROMPTS - 1))) % PROMPTS)}>{t('frame.prompt.another')}</button>
      </span>
    </p>
  );
}

/** One labeled row of the page. @param {{ label: string, id: string, children: any }} props */
function Row({ label, id, children }) {
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id={id}>{label}</span></span>
      <span class="fr-task-field__value">{children}</span>
    </div>
  );
}

/** Link to…: search your library and link what you choose. @param {{ entryKey: string, linked: any[], onClose: () => void }} props */
function LinkPicker({ entryKey, linked, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { const id = setTimeout(() => setQ(typed.trim()), 200); return () => clearTimeout(id); }, [typed]);
  const fts = q ? ftsQuery(parseQuery(q)) : '';
  const rows = /** @type {any[]} */ (useQuery('journal.pick', { fts: fts || null, like: q ? `%${q}%` : null }).result.value ?? []);
  const isLinked = (/** @type {any} */ r) => linked.some((l) => l.table === r.tbl && l.key === r.key);
  const pick = async (/** @type {any} */ r) => {
    await library.change(store.linkJournal(entryKey, r.tbl, r.key, true, Date.now()));
    say(t('frame.journal.linked', { name: r.name }));
    onClose();
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-jpick-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-jpick-title">{t('frame.journal.linkTo')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <label class="fr-field fr-jpick__field">
          <Icon name="search" />
          <input type="search" value={typed} placeholder={t('frame.journal.searchLibrary')} aria-label={t('frame.journal.searchLibrary')} onInput={(e) => setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <ul class="fr-rows fr-jpick">
          {rows.map((r) => (
            <li key={`${r.tbl}:${r.key}`} class="fr-rows__row">
              <button type="button" class="fr-jpick__row" disabled={isLinked(r)} onClick={() => pick(r)}>
                <Icon name={linkIcon({ table: r.tbl, section: r.section })} />
                <span class="fr-jpick__name">{r.name}</span>
                <span class="fr-rows__meta">{isLinked(r) ? t('frame.journal.alreadyLinked') : r.section ? t(`frame.section.${r.section}`) : t(`frame.journal.kind.${r.tbl}`)}</span>
              </button>
            </li>
          ))}
        </ul>
        {q && !rows.length && <p class="fr-muted">{t('frame.journal.pickNone')}</p>}
      </div>
    </dialog>
  );
}

/**
 * From your day (14.1.3): what you read, heard, watched, kept, noted, went to and finished on
 * the entry's day, each a tap from being linked; Link all takes them together. Nothing leaves
 * the device: it's your own library, read here. Off in Settings (Journal: From your day).
 * @param {{ entryKey: string, day: string }} props
 */
function FromYourDay({ entryKey, day }) {
  const [start, end] = dayBounds(day);
  const rows = /** @type {any[]} */ (useQuery('journal.fromDay', { start, end, key: entryKey }).result.value ?? []);
  if (!rows.length) return null;
  const link = async (/** @type {any[]} */ list) => {
    const now = Date.now();
    await library.change(list.flatMap((r) => store.linkJournal(entryKey, r.tbl, r.key, true, now)));
    say(list.length === 1 ? t('frame.journal.linked', { name: list[0].name }) : t('frame.journal.linkedAll', { n: list.length }));
  };
  return (
    <section aria-labelledby="fr-jentry-fromday" class="fr-jfromday">
      <h2 class="fr-label" id="fr-jentry-fromday">{t('frame.journal.fromDay')}</h2>
      <p class="fr-hint">{t('frame.journal.fromDayHint')}</p>
      <ul class="fr-rows">
        {rows.map((r) => (
          <li key={`${r.tbl}:${r.key}`} class="fr-rows__row">
            <Icon name={linkIcon({ table: r.tbl, section: r.section })} />
            <div class="fr-rows__body">
              <p class="fr-rows__title"><a class="fr-plain" href={href(linkPath({ table: r.tbl, key: r.key, section: r.section }))}>{r.name}</a></p>
              <p class="fr-rows__meta">{fromDayWhy(r)}</p>
            </div>
            <button type="button" class="fr-btn fr-btn--quiet" aria-label={t('frame.journal.linkOne', { name: r.name })} onClick={() => link([r])}><Icon name="plus" />{t('frame.journal.link')}</button>
          </li>
        ))}
      </ul>
      {rows.length > 1 && <div class="fr-toolbar"><button type="button" class="fr-btn" onClick={() => link(rows)}>{t('frame.journal.linkAll', { n: rows.length })}</button></div>}
    </section>
  );
}

/** The categories as one list, each subcategory under its category. */
function useCategories() {
  const all = /** @type {any[]} */ (useQuery('panel.categories').result.value ?? []);
  const top = all.filter((c) => !c.parentKey).sort((a, b) => a.name.localeCompare(b.name));
  return top.flatMap((c) => [{ key: c.key, name: c.name }, ...all.filter((s) => s.parentKey === c.key).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ key: s.key, name: `${c.name} › ${s.name}` }))]);
}

export function JournalEntryScreen() {
  const key = route.value.params.id;
  const x = /** @type {any} */ (useQuery('journal.item', { key }).result.value);
  const links = /** @type {any[]} */ (useQuery('journal.links', { key }).result.value ?? []).map((r) => JSON.parse(r.link));
  const categories = useCategories();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [preview, setPreview] = useState(false);
  const [picking, setPicking] = useState(false);
  // What's in the boxes was last saved or loaded as this: news from another device only replaces what you haven't changed.
  const saved = useRef({ title: '', body: '', key: '' });
  const timer = useRef(0);
  const area = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  useEffect(() => {
    if (!x) return;
    const s = saved.current;
    if (s.key !== x.key) { saved.current = { title: x.title ?? '', body: x.body ?? '', key: x.key }; setTitle(x.title ?? ''); setBody(x.body ?? ''); return; }
    if (title === s.title && (x.title ?? '') !== s.title) { s.title = x.title ?? ''; setTitle(s.title); }
    if (body === s.body && (x.body ?? '') !== s.body) { s.body = x.body ?? ''; setBody(s.body); }
  }, [x?.key, x?.title, x?.body]);
  const flush = (/** @type {string} */ ti = title, /** @type {string} */ bo = body) => {
    clearTimeout(timer.current);
    const s = saved.current;
    if (!x || s.key !== x.key) return;
    /** @type {any} */ const v = {};
    if (ti !== s.title) { v.title = ti.trim() || null; s.title = ti; }
    if (bo !== s.body) { v.body = bo; s.body = bo; }
    if (Object.keys(v).length) library.change(store.editJournalEntry(x.key, v));
  };
  // Leaving: what's typed is saved; a new entry with nothing in it goes.
  const latest = useRef({ flush, x, title, body, links });
  latest.current = { flush, x, title, body, links };
  useEffect(() => () => {
    const { flush: f, x: e, title: ti, body: bo, links: ls } = latest.current;
    f(ti, bo);
    if (e && !e.trashedAt && !ti.trim() && !bo.trim() && !ls.length && Date.now() - e.createdAt < 6 * 3600_000) {
      library.query('journal.tagsOf', { key: e.key }).then((/** @type {any} */ tags) => { if (!tags?.length) library.change([{ o: 'del', t: 'JournalEntries', k: e.key }]); });
    }
  }, [key]);

  if (x === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (x === null || x.trashedAt) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.journal.gone')}</h1>
        <Empty title={t('frame.journal.gone')}><a class="fr-btn" href={href('/journal')}>{t('frame.section.journal')}</a></Empty>
      </div>
    );
  }
  const typeBody = (/** @type {string} */ v) => { setBody(v); clearTimeout(timer.current); timer.current = window.setTimeout(() => flush(title, v), 800); };
  // A prompt used: at the top as a quote, the cursor on the line after it.
  const usePrompt = (/** @type {string} */ q) => {
    const v = `> ${q}\n\n`;
    setBody(v);
    flush(title, v);
    requestAnimationFrame(() => { const a = area.current; if (a) { a.focus(); a.setSelectionRange(v.length, v.length); } });
  };
  const remove = async () => {
    flush();
    await library.change(store.trash('JournalEntries', x.key, Date.now()));
    say(t('frame.journal.trashed'), () => restoreRow('JournalEntries', x.key));
    navigate('/journal');
  };
  const words = wordCount(body);
  return (
    <article class="fr-screen fr-jpage" aria-labelledby="fr-title">
      <p class="fr-hint"><a class="fr-link" href={href('/journal')}><Icon name="back" />{t('frame.section.journal')}</a></p>
      <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{entryTitle({ title, body })}</h1>
      <input class="fr-task-page__title" value={title} placeholder={t('frame.journal.untitled')} aria-label={t('frame.journal.titleLabel')}
        onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={() => flush()}
        onKeyDown={(e) => { if (e.key === 'Enter') /** @type {HTMLInputElement} */ (e.currentTarget).blur(); }} />
      <ClashNote table="JournalEntries" rowKey={x.key} />
      <p class="fr-reader__byline">
        <span>{x.date === today() ? t('frame.journal.todayIs', { day: dayWords(x.date) }) : dayWords(x.date)}</span>
        <span class="fr-muted">{t('frame.journal.words', { n: words })}</span>
        <span class="fr-muted">{t('frame.journal.savedAsYouType')}</span>
      </p>
      <section class="fr-setcard" aria-label={t('frame.journal.details')}>
        <Row label={t('frame.journal.day')} id="fr-jentry-day">
          <input class="fr-input" type="date" value={x.date} aria-labelledby="fr-jentry-day" required
            onChange={(e) => { const v = /** @type {HTMLInputElement} */ (e.currentTarget).value; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) library.change(store.editJournalEntry(x.key, { date: v })); }} />
        </Row>
        <Row label={t('frame.journal.status')} id="fr-jentry-status">
          <span class="fr-seg" role="radiogroup" aria-labelledby="fr-jentry-status">
            {['Draft', 'Final'].map((s) => <button key={s} type="button" role="radio" aria-checked={x.status === s} onClick={() => library.change(store.editJournalEntry(x.key, { status: s }))}>{s === 'Draft' ? t('frame.journal.draft') : t('frame.journal.final')}</button>)}
          </span>
        </Row>
        <Row label={t('frame.journal.category')} id="fr-jentry-cat">
          <select class="fr-select" value={x.categoryKey ?? ''} aria-labelledby="fr-jentry-cat" onChange={(e) => library.change(store.editJournalEntry(x.key, { categoryKey: /** @type {HTMLSelectElement} */ (e.currentTarget).value || null }))}>
            <option value="">{t('frame.journal.noCategory')}</option>
            {categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        </Row>
        <Row label={t('frame.journal.tags')} id="fr-jentry-tags">
          <TagsField query="journal.tagsOf" itemKey={x.key} tag={store.tagJournal} id="fr-jentry-tags" placeholder={t('frame.journal.tagsPlaceholder')} />
        </Row>
      </section>
      <section class="fr-jbody" aria-labelledby="fr-jentry-text">
        <div class="fr-jbody__bar">
          <h2 class="fr-label" id="fr-jentry-text">{t('frame.journal.entry')}</h2>
          <span class="fr-seg" role="radiogroup" aria-label={t('frame.journal.show')}>
            <button type="button" role="radio" aria-checked={!preview} onClick={() => setPreview(false)}>{t('frame.journal.write')}</button>
            <button type="button" role="radio" aria-checked={preview} onClick={() => { flush(); setPreview(true); }}>{t('frame.journal.preview')}</button>
          </span>
        </div>
        {preview
          ? (body.trim() ? <ItemText class="fr-jbody__preview" html={markdownToHtml(body)} /> : <p class="fr-muted">{t('frame.journal.nothingYet')}</p>)
          : (
            <>
              {!body.trim() && pref('journal.prompts') !== false && <Prompt seed={x.key} onUse={usePrompt} />}
              <textarea ref={area} class="fr-input fr-jbody__text" rows={12} value={body} aria-labelledby="fr-jentry-text" placeholder={t('frame.journal.bodyPlaceholder')}
                onInput={(e) => typeBody(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} onBlur={() => flush()} />
            </>
          )}
      </section>
      <section aria-labelledby="fr-jentry-links">
        <h2 class="fr-label" id="fr-jentry-links">{t('frame.journal.linkedTo')}</h2>
        <div class="fr-jmeta">
          {links.map((l) => (
            <span key={`${l.table}:${l.key}`} class="fr-chip fr-jlink">
              <a class="fr-plain" href={href(linkPath(l))}><Icon name={linkIcon(l)} /><span>{l.name ?? t('frame.journal.notHere')}</span></a>
              <button type="button" class="fr-iconbtn" aria-label={t('frame.journal.unlink', { name: l.name ?? '' })} onClick={() => library.change(store.linkJournal(x.key, l.table, l.key, false, Date.now()))}><Icon name="close" /></button>
            </span>
          ))}
          <button type="button" class="fr-btn" onClick={() => setPicking(true)}><Icon name="plus" />{t('frame.journal.link')}</button>
        </div>
        <p class="fr-hint">{t('frame.journal.linkHint')}</p>
      </section>
      {pref('journal.fromDay') !== false && <FromYourDay entryKey={x.key} day={x.date} />}
      <div class="fr-toolbar">
        <button type="button" class="fr-btn fr-btn--quiet fr-btn--dangerText" onClick={remove}><Icon name="trash" />{t('frame.journal.trash')}</button>
      </div>
      {picking && <LinkPicker entryKey={x.key} linked={links} onClose={() => setPicking(false)} />}
    </article>
  );
}
