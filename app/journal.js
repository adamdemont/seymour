// The Journal's shared pieces (R12; modules/journal.md): days as written (YYYY-MM-DD in your
// time zone), their names, an entry's title when it has none, where a link goes, and a
// new entry or Write about this, each opening the entry.

import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { pref } from './prefs.js';
import { say } from './toast.jsx';

/** A moment as the day it falls on here. @param {number} at */
export const ymd = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const today = () => ymd(Date.now());

/** A day's start and the next day's, here. @param {string} day YYYY-MM-DD */
export function dayBounds(day) {
  const [y, m, d] = day.split('-').map(Number);
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
}

/** Why a thing is offered under From your day: what you did with it that day. @param {{ why: string, section?: string | null }} r */
export function fromDayWhy(r) {
  if (r.why === 'favorite' || r.why === 'noted' || r.why === 'going' || r.why === 'done') return t(`frame.journal.why.${r.why}`);
  const verb = r.section === 'podcasts' ? 'heard' : r.section === 'videos' ? 'watched' : 'read';
  return t(`frame.journal.why.${verb}${r.why === 'partway' ? 'Part' : ''}`);
}

/** A day's name: "Monday, November 16", with the year when it isn't this one. @param {string} day */
export function dayWords(day) {
  const [y, m, d] = day.split('-').map(Number);
  const same = y === new Date().getFullYear();
  return new Date(y, m - 1, d).toLocaleDateString(getFormatLocale(), { weekday: 'long', month: 'long', day: 'numeric', ...(same ? {} : { year: 'numeric' }) });
}

/** An entry's name: its title, else its first line that isn't a quote, else Untitled. @param {{ title?: string | null, excerpt?: string | null, body?: string | null }} e */
export function entryTitle(e) {
  if (e.title?.trim()) return e.title.trim();
  const text = String(e.body ?? e.excerpt ?? '');
  const line = text.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('>'));
  return line ? line.replace(/^#+\s*/, '').slice(0, 60) : t('frame.journal.untitled');
}

/** An entry's text in a line or two, its quotes in quotation marks. @param {string} text */
export const excerptOf = (text) => String(text ?? '').replace(/^> ?(.*)$/gm, '“$1”').replace(/^#+\s*/gm, '').replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '').replace(/[*_`]/g, '').replace(/\s*\n+\s*/g, ' ').trim();

/** Where a link opens. @param {{ table: string, key: string, section?: string | null }} l */
export function linkPath(l) {
  const k = encodeURIComponent(l.key);
  switch (l.table) {
    case 'Items': return `/${l.section ?? 'articles'}/item/${k}`;
    case 'People': return `/people/${k}`;
    case 'Tasks': return `/tasks/${k}`;
    case 'Projects': return `/projects/${k}`;
    case 'Sources': return `/${l.section ?? 'articles'}/source/${k}`;
    default: return '/journal';
  }
}

/** The icon for a link. @param {{ table: string, section?: string | null }} l */
export const linkIcon = (l) => (l.table === 'Items' || l.table === 'Sources' ? l.section ?? 'articles' : l.table === 'People' ? 'people' : l.table === 'Tasks' ? 'tasks' : 'projects');

/** The links JSON from a row. @param {string | null | undefined} json @returns {any[]} */
export const linksOf = (json) => { try { return (JSON.parse(json ?? '[]') ?? []).filter((/** @type {any} */ l) => l && l.key); } catch { return []; } };

export const entryPath = (/** @type {string} */ key) => `/journal/${encodeURIComponent(key)}`;

/**
 * Write about this (14.1.2): a draft for today, linked to the item, starting with the words
 * you selected, opened.
 * @param {{ key: string, title: string }} item @param {string | null} [quote]
 */
export async function writeAbout(item, quote = null) {
  const made = store.writeAbout({ itemKey: item.key, title: item.title, quote: quote?.trim().slice(0, 600) || null, date: today(), now: Date.now() });
  await library.change(made.changes);
  say(t('frame.journal.started', { title: item.title }));
  navigate(entryPath(made.key));
}

/** The words selected on the page, when they're inside `within`. @param {Element | null} within */
export function selectedWords(within) {
  const sel = typeof getSelection === 'function' ? getSelection() : null;
  if (!sel || sel.isCollapsed || !within) return null;
  const node = sel.anchorNode;
  return node && within.contains(node) ? sel.toString().trim() || null : null;
}
