// A Moment as a row (R9; modules/saved.md 3.5): the quote or note, what it's on, its
// section, kind and when. A tap goes back to the moment: the paragraph of an article, the
// time in an episode or video, the event, the thread, the post, the account's page.

import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { href } from './router.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { TaskFromMoment } from './AddTask.jsx';
import { writeAbout } from './journal.js';

/** The kinds a Moment can be, as the Kind filter lists them (Highlights.Kind). */
export const MOMENT_KINDS = ['Highlight', 'Bookmark', 'Note', 'Why I saved it', 'Account note'];
/** A kind's catalog name. @param {string} kind */
export const kindWord = (kind) => t(`frame.notes.kind.${kind.replaceAll(' ', '')}`);

/** Where a moment is: its item's page (with the time, for a bookmark), or the account's. @param {any} m */
export function momentPath(m) {
  if (!m.itemKey) return m.sourceKey ? `/social/source/${encodeURIComponent(m.sourceKey)}` : '/saved/notes';
  const base = `/${m.section}/item/${encodeURIComponent(m.itemKey)}`;
  if (m.section === 'articles') return `${base}#moment-${encodeURIComponent(m.key)}`;
  if (m.atSeconds != null && (m.section === 'podcasts' || m.section === 'videos')) return `${base}?t=${m.atSeconds}`;
  return base;
}

/** A time in an episode or video, as 1:02:03 or 4:05. @param {number} s */
export function clock(s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** The words a moment shows: its quote, else its note, else the time it marks. @param {any} m */
export const momentText = (m) => m.quote || m.note || (m.atSeconds != null ? t('frame.notes.bookmarkAt', { time: clock(m.atSeconds) }) : '');

/**
 * One moment: tap to go back to it; Add Task; Write about this (a draft for today, linked to
 * what it's on and quoting it; the module research, Journal quick wins); Copy quote. pick: a
 * tick box, for exporting the ones ticked.
 * @param {{ m: any, now: number, picked?: boolean, onPick?: (on: boolean) => void }} props
 */
export function NoteRow({ m, now, picked, onPick }) {
  const text = momentText(m);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); say(t('frame.notes.copied')); } catch { say(t('frame.notes.copyFailed')); }
  };
  const on = m.itemTitle ?? m.sourceName ?? '';
  return (
    <li class="fr-rows__row fr-note">
      {onPick && (
        <input type="checkbox" class="fr-note__pick" checked={Boolean(picked)} aria-label={t('frame.notes.pick', { what: text.slice(0, 60) })}
          onChange={(e) => onPick(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      )}
      <a class="fr-note__body" href={href(momentPath(m))}>
        <span class={`fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{text}</span>
        <span class="fr-rows__meta">
          <span class="fr-badge">{kindWord(m.kind)}</span>
          {' '}{on ? t('frame.notes.on', { what: on }) : ''}
          {m.section ? ` · ${t(`frame.section.${m.section}`)}` : ''}
          {m.atSeconds != null ? ` · ${clock(m.atSeconds)}` : ''}
          {' · '}<time dateTime={new Date(m.createdAt).toISOString()} title={exact(m.createdAt)}>{when(m.createdAt, now)}</time>
          {m.quote && m.note ? <i>{` · ${m.note}`}</i> : null}
          {m.tags ? ` · ${m.tags.split(', ').map((/** @type {string} */ g) => `#${g}`).join(' ')}` : ''}
        </span>
      </a>
      {m.itemKey && <TaskFromMoment item={{ key: m.itemKey, title: m.itemTitle ?? '', section: m.section }} moment={{ key: m.key, quote: m.quote, note: m.note, at: m.atSeconds }} label={t('frame.notes.task', { what: text.slice(0, 60) })} />}
      {m.itemKey && (
        <button type="button" class="fr-iconbtn" aria-label={t('frame.notes.write', { what: text.slice(0, 60) })} title={t('frame.journal.writeAbout')}
          onClick={() => writeAbout({ key: m.itemKey, title: m.itemTitle ?? '' }, m.quote || m.note || null)}>
          <Icon name="journal" />
        </button>
      )}
      <button type="button" class="fr-iconbtn" aria-label={t('frame.notes.copy')} title={t('frame.notes.copy')} onClick={copy}><Icon name="ext" /></button>
    </li>
  );
}
