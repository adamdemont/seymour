// Changed on two devices (R16, docs/r16-plan.md; prototype round 8): Needs attention's
// group, Compare with both versions and the words that differ marked, and the one-line
// note on the thing itself. The engine finds the clashes (db/v2/conflicts.js); here they're
// shown and settled (db/v2/store.js, settleClash), and a choice syncs, so it clears on
// every device. The switch in Settings, Sync and devices hides them all.

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact, formatDate } from '@core/time.js';
import { wordDiff } from '@core/word-diff.js';
import { isLong } from '@db/v2/conflicts.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { pref } from './prefs.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

/** @typedef {{ key: string, tableName: string, rowKey: string, groupName: string, keptValues: string, otherValues: string, keptStamp: string, otherStamp: string,
 *   keptDevice: string | null, otherDevice: string | null, keptHere: number, otherHere: number, name: string, section: string | null, entryDate: string | null, foundAt: number }} Clash */

/** The clash Compare shows, by its key; null when it's closed. */
export const comparing = signal(/** @type {Clash | null} */ (null));

/** The open clashes (all, or one row's), when the switch is on. @param {{ table?: string, key?: string }} [about] */
export function useClashes(about = {}) {
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const rows = /** @type {Clash[]} */ (useQuery('conflicts.open', { now: hour, table: about.table ?? null, key: about.key ?? null }).result.value ?? []);
  return pref('sync.conflicts') === false ? [] : rows;
}

/** When a change was made, from its stamp (sync/hlc.js: milliseconds in base 36 first). @param {string} stamp */
const madeAt = (stamp) => parseInt(stamp.slice(0, 9), 36);
/** Which device made a version: this one, another by its name, or another not named yet; head is for the start of a line. @param {string | null} name @param {number} here @param {boolean} [head] */
const deviceWords = (name, here, head = false) => (here ? t(head ? 'frame.clash.thisDeviceHead' : 'frame.clash.thisDevice') : name || t(head ? 'frame.clash.anotherHead' : 'frame.clash.another'));
const parse = (/** @type {string} */ json) => { try { return /** @type {Record<string, any>} */ (JSON.parse(json)); } catch { return {}; } };

/** A version's values in words, as the group means them. @param {Clash} c @param {Record<string, any>} v @param {Map<string, string>} projects */
export function valueWords(c, v, projects) {
  switch (c.groupName) {
    case 'title': return v.Title ?? v.Name ?? '';
    case 'name': return v.Name ?? '';
    case 'body': return v.Body ?? '';
    case 'notes': return v.Notes ?? '';
    case 'note': return v.Note ?? '';
    case 'text': return v.Note || v.Quote || '';
    case 'date': return v.EntryDate ? formatDate({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, new Date(`${v.EntryDate}T12:00:00`)) : '';
    case 'dates': return v.IsSomeday ? t('frame.clash.someday') : v.DueAt != null ? (v.DueHasTime ? exact(Number(v.DueAt)) : formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date(Number(v.DueAt)))) : t('frame.clash.noDue');
    case 'due': return v.DueAt != null ? formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date(Number(v.DueAt))) : t('frame.clash.noDue');
    case 'project': return v.ProjectID ? projects.get(v.ProjectID) ?? t('frame.clash.aProject') : t('frame.clash.noProject');
    default: return '';
  }
}

/** Project keys to names, for a task's project. */
function useProjectNames() {
  const list = /** @type {{ key: string, name: string }[]} */ (useQuery('projects.list', { now: 0 }).result.value ?? []);
  return new Map(list.map((p) => [p.key, p.name]));
}

/** The thing's name; an untitled journal entry goes by its day. @param {Clash} c */
const nameOf = (c) => (c.tableName === 'JournalEntries' && c.name === c.entryDate ? formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date(`${c.entryDate}T12:00:00`)) : c.name);
/** A name or a title (not what was written, or a date). @param {Clash} c */
const isName = (c) => c.groupName === 'title' || c.groupName === 'name';

/** What a clash is about, in a line. @param {Clash} c */
export function clashTitle(c) {
  const what = t(`frame.clash.what.${c.tableName}`);
  const name = nameOf(c);
  if (c.tableName === 'JournalEntries' && c.groupName === 'body') return t('frame.clash.entry', { name });
  if (isName(c)) return t('frame.clash.renamed', { what, name });
  return t('frame.clash.changed', { what, name, field: t(`frame.clash.field.${c.groupName}`) });
}

/** Where the thing is, when it has a page. @param {Clash} c @returns {string | null} */
export function clashPath(c) {
  const k = encodeURIComponent(c.rowKey);
  switch (c.tableName) {
    case 'Tasks': return `/tasks/${k}`;
    case 'Projects': return `/projects/${k}`;
    case 'JournalEntries': return `/journal/${k}`;
    case 'Categories': return `/cat/${k}`;
    case 'Tags': return `/tag/${k}`;
    case 'Feeds': return `/${c.section}/source/${k}`;
    case 'Posts': return `/${c.section}/item/${k}`;
    case 'People': return `/people/${k}`;
    case 'Highlights': return '/saved/notes';
    default: return null;
  }
}

/** Settles a clash, on every device. @param {Clash} c @param {'kept' | 'other' | 'both'} how */
export async function settle(c, how) {
  const keptValues = parse(c.keptValues);
  const otherValues = parse(c.otherValues);
  /** @type {{ date?: string, title?: string | null, links?: { table: string, key: string }[] }} */ let entry = {};
  if (how === 'both' && c.tableName === 'JournalEntries') {
    const rows = /** @type {{ link: string }[]} */ (await library.query('journal.links', { key: c.rowKey }));
    entry = { date: c.entryDate ?? undefined, title: c.name !== c.entryDate ? c.name : null, links: rows.map((r) => parse(r.link)).map((l) => ({ table: l.table, key: l.key })) };
  }
  await library.change(store.settleClash({ key: c.key, table: c.tableName, rowKey: c.rowKey, group: c.groupName, keptValues, otherValues }, how, Date.now(), entry));
  comparing.value = null;
  say(how === 'both' ? t(c.tableName === 'JournalEntries' ? 'frame.clash.bothEntryDone' : 'frame.clash.bothNotesDone') : how === 'other' ? t('frame.clash.otherDone', { device: deviceWords(c.otherDevice, c.otherHere) }) : t('frame.clash.keptDone'));
}

/** A clash's line in Needs attention. @param {{ c: Clash }} props */
export function ClashRow({ c }) {
  const projects = useProjectNames();
  const kept = valueWords(c, parse(c.keptValues), projects);
  const other = valueWords(c, parse(c.otherValues), projects);
  const long = isLong(c.tableName, c.groupName);
  const path = clashPath(c);
  const meta = long
    ? t('frame.clash.keptLong', { keptBy: deviceWords(c.keptDevice, c.keptHere), when: when(madeAt(c.keptStamp)), otherBy: deviceWords(c.otherDevice, c.otherHere) })
    : t('frame.clash.kept', { kept, keptBy: deviceWords(c.keptDevice, c.keptHere), other, otherBy: deviceWords(c.otherDevice, c.otherHere) });
  return (
    <li class="fr-rows__row fr-clashrow">
      <span class="fr-rows__mark fr-rows__mark--warn" aria-hidden="true"><Icon name="devices" /></span>
      <div class="fr-rows__body">
        <p class="fr-rows__title">{path ? <a href={path}>{clashTitle(c)}</a> : clashTitle(c)}</p>
        <p class="fr-rows__meta">{meta}</p>
      </div>
      <button type="button" class="fr-btn" onClick={() => { comparing.value = c; }}>{t('frame.clash.compare')}</button>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => settle(c, 'kept')}>{t('frame.clash.keepAsIs')}</button>
    </li>
  );
}

/** The note on the thing itself (a task, a project, an entry, a source). @param {{ table: string, rowKey: string }} props */
export function ClashNote({ table, rowKey }) {
  const clashes = useClashes({ table, key: rowKey });
  const projects = useProjectNames();
  if (!clashes.length) return null;
  return (
    <>
      {clashes.map((c) => {
        const other = valueWords(c, parse(c.otherValues), projects);
        const by = { device: deviceWords(c.otherDevice, c.otherHere), when: when(madeAt(c.otherStamp)) };
        return (
          <p key={c.key} class="fr-clashnote" role="note">
            <Icon name="devices" />
            <span>{isLong(c.tableName, c.groupName) || !other ? t('frame.clash.noteLong', by) : t(isName(c) ? 'frame.clash.noteNamed' : 'frame.clash.note', { ...by, other })}</span>
            <button type="button" class="fr-link" onClick={() => { comparing.value = c; }}>{t('frame.clash.compare')}</button>
          </p>
        );
      })}
    </>
  );
}

/** A run of words, marked when the other version lacks it. @param {{ text: string, changed: boolean }} p @param {number} i */
function piece(p, i) {
  if (p.changed) return <mark key={i}>{p.text}</mark>;
  return <span key={i}>{p.text}</span>;
}

/** One version, with the words the other lacks marked. @param {{ text: string, against: string }} props */
function Marked({ text, against }) {
  const pieces = wordDiff(text, against);
  return (
    <div class="fr-clash__text">
      {text ? pieces.map(piece) : <span class="fr-clash__none">{t('frame.clash.empty')}</span>}
    </div>
  );
}

/** Compare: both versions side by side (stacked on a phone), and the choices. */
export function ClashSheet() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const c = comparing.value;
  const projects = useProjectNames();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (c && !d.open) d.showModal();
    if (!c && d.open) d.close();
  }, [c]);
  const close = () => { comparing.value = null; };
  if (!c) return <dialog ref={ref} class="fr-sheet fr-clash" aria-label={t('frame.clash.compare')} onClose={close} />;
  const kept = valueWords(c, parse(c.keptValues), projects);
  const other = valueWords(c, parse(c.otherValues), projects);
  const long = isLong(c.tableName, c.groupName);
  return (
    <dialog ref={ref} class="fr-sheet fr-clash" aria-labelledby="fr-clash-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-clash-title">{t('frame.clash.sheetTitle', { what: t(`frame.clash.what.${c.tableName}`), name: nameOf(c) })}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p class="fr-setrow__help">{t('frame.clash.sheetLead')}</p>
        <div class="fr-clash__sides">
          <section class="fr-clash__side is-kept" aria-labelledby="fr-clash-kept">
            <h3 class="fr-clash__head" id="fr-clash-kept">{t('frame.clash.keptNow')}<span>{t('frame.clash.by', { device: deviceWords(c.keptDevice, c.keptHere, true), when: exact(madeAt(c.keptStamp)) })}</span></h3>
            <Marked text={kept} against={other} />
            <button type="button" class="fr-btn" onClick={() => settle(c, 'kept')}>{t('frame.clash.keepThis')}</button>
          </section>
          <section class="fr-clash__side" aria-labelledby="fr-clash-other">
            <h3 class="fr-clash__head" id="fr-clash-other">{t('frame.clash.otherChange')}<span>{t('frame.clash.by', { device: deviceWords(c.otherDevice, c.otherHere, true), when: exact(madeAt(c.otherStamp)) })}</span></h3>
            <Marked text={other} against={kept} />
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => settle(c, 'other')}>{t('frame.clash.keepOther')}</button>
          </section>
        </div>
        {long && (
          <p class="fr-clash__both">
            <button type="button" class="fr-btn" onClick={() => settle(c, 'both')}>{t('frame.clash.keepBoth')}</button>
            <span class="fr-setrow__help">{t(c.tableName === 'JournalEntries' ? 'frame.clash.keepBothEntry' : 'frame.clash.keepBothNotes')}</span>
          </p>
        )}
      </div>
    </dialog>
  );
}
