// Today's entry (14.3): how today's going, a quick line added to today's entry, and what you've
// written today. On Home (the One line for today widget) and in Journal's Write tab.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href, navigate } from './router.js';
import { pref } from './prefs.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { today, entryTitle, entryPath } from './journal.js';
import { openEntryForm } from './AddForms.jsx';
import { CheckIn } from './CheckIn.jsx';

/**
 * A quick line to today's entry (14.3; the module research, Journal quick wins): typed on
 * Home, it goes at the end of today's latest entry as a paragraph of its own, or starts
 * today's entry when there's none, without leaving Home.
 * @param {string} day
 * @param {string | null} into the entry to add to, if any
 * @param {string} line
 */
async function addLine(day, into, line) {
  const words = line.trim();
  if (!words) return null;
  if (into) {
    const e = /** @type {any} */ (await library.query('journal.item', { key: into }));
    if (e && !e.trashedAt) {
      const body = String(e.body ?? '').replace(/\s+$/, '');
      await library.change(store.editJournalEntry(into, { body: body ? `${body}\n\n${words}` : words }));
      return into;
    }
  }
  const made = store.addJournalEntry({ date: day, body: words, status: pref('journal.newStatus') === 'Draft' ? 'Draft' : 'Final', now: Date.now() });
  await library.change(made.changes);
  return made.key;
}

/** Today's entry: how today's going, what you've written today, or a start. */
export function TodayEntry() {
  const day = today();
  const rows = /** @type {any[]} */ (useQuery('journal.list', { day, limit: 3 }).result.value ?? []).filter((r) => !r.private);
  const [line, setLine] = useState('');
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const key = await addLine(day, rows[0]?.key ?? null, line);
    if (!key) return;
    setLine('');
    say(t('frame.home.lineAdded'), () => navigate(entryPath(key)), t('frame.home.lineOpen'));
  };
  return (
    <>
      <CheckIn day={day} today compact />
      <form class="fr-addform fr-wline" onSubmit={add}>
        <input class="fr-input" value={line} placeholder={t('frame.home.linePlaceholder')} aria-label={t('frame.home.line')}
          onInput={(e) => setLine(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn" disabled={!line.trim()}>{t('frame.home.lineAdd')}</button>
      </form>
      {rows.length > 0 && (
        <ul class="fr-wlist">
          {rows.map((e) => (
            <li key={e.key} class="fr-wrow">
              <a href={href(entryPath(e.key))}>
                <span class="fr-wrow__title">{entryTitle(e)}</span>
                <span class="fr-rows__meta">{t('frame.journal.words', { n: e.words ?? 0 })}{e.status === 'Draft' ? ` · ${t('frame.journal.draft')}` : ''}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <button type="button" class="fr-btn" onClick={() => openEntryForm(day)}><Icon name="plus" />{rows.length ? t('frame.home.journalMore') : t('frame.home.journalStart')}</button>
    </>
  );
}
