// Today's briefing (1.1.18; the module research, Feed top idea 10, "a daily briefing with an
// ending", added November 26): a Home widget, off until you switch it on. What's new and
// unread in Articles, Forums and Social since the last one, a few from each category; what's
// due today and what's on; then an end, "That's today's briefing", and Done, which marks the
// ones it showed read. Never a count of what's left: the rest wait in their sections.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { dayKey } from '@core/habit.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { useWords } from './words.js';
import { pref, setPref } from './prefs.js';
import { days } from './tasks.js';
import { say } from './toast.jsx';

const DAY = 86_400_000;
const SECTIONS = ['Articles', 'Forums', 'Social'];

/** Where the briefing starts: the last one finished, if it was in the last three days; else a day ago. @param {any} last @param {number} now */
export const briefingSince = (last, now) => (last && typeof last.at === 'number' && now - last.at < 3 * DAY ? last.at : now - DAY);

export function Briefing() {
  const ready = useWords('brief');
  const at = days();
  const today = dayKey(new Date());
  const last = /** @type {{ day: string, at: number } | null} */ (pref('home.briefing'));
  const [now] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  const [again, setAgain] = useState(false);
  const since = briefingSince(last, now);
  const rows = /** @type {any[] | undefined} */ (useQuery('home.briefing', { since, each: 3, limit: 15 }).result.value);
  const counts = /** @type {any} */ (useQuery('tasks.counts', at).result.value);
  const events = /** @type {any[]} */ (useQuery('events.list', { lo: now, hi: at.tomorrow, limit: 20 }).result.value ?? []).filter((e) => !e.private);
  if (!ready || !rows) return null;
  if (last?.day === today && !again) {
    return (
      <div class="fr-brief">
        <p class="fr-brief__end">{t('frame.brief.done')}</p>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAgain(true)}>{t('frame.brief.again')}</button>
      </div>
    );
  }
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const r of rows) groups.set(r.grp, [...(groups.get(r.grp) ?? []), r]);
  const finish = async () => {
    const keys = rows.map((r) => r.key);
    if (keys.length) await library.change(store.markRead(keys, Date.now()));
    setPref('home.briefing', { day: today, at: Date.now() });
    setAgain(false);
    say(t('frame.brief.finished'), async () => {
      if (keys.length) await library.change(store.markRead(keys, null));
      setPref('home.briefing', last);
    });
  };
  const due = (counts?.today ?? 0) + (counts?.overdue ?? 0);
  return (
    <div class="fr-brief">
      {rows.length ? [...groups].map(([grp, items]) => (
        <section key={grp} class="fr-brief__group" aria-label={name(grp)}>
          <h3 class="fr-brief__head">{name(grp)}</h3>
          <ul class="fr-wlist">
            {items.map((x) => (
              <li key={x.key} class="fr-wrow">
                <a href={href(`/${x.section}/item/${encodeURIComponent(x.key)}`)}>
                  <span class="fr-wrow__title">{x.title}</span>
                  <span class="fr-rows__meta">{t(`frame.section.${x.section}`)}{x.sourceName ? ` · ${x.sourceName}` : ''}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )) : <p class="fr-wempty">{t('frame.brief.nothing')}</p>}
      <p class="fr-brief__today">
        {due ? <a href={href('/tasks')}>{t('frame.brief.tasks', { n: due })}</a> : t('frame.brief.noTasks')}
        {' · '}
        {events.length ? <a href={href('/events')}>{t('frame.brief.events', { n: events.length })}</a> : t('frame.brief.noEvents')}
      </p>
      <p class="fr-brief__end">{t('frame.brief.end')}</p>
      <button type="button" class="fr-btn fr-btn--primary" onClick={finish}>{t(rows.length ? 'frame.brief.finish' : 'frame.brief.finishEmpty')}</button>
    </div>
  );
}

/** A group's name: its category, or its section's. @param {string} grp */
const name = (grp) => (SECTIONS.includes(grp) ? t(`frame.section.${grp.toLowerCase()}`) : grp);
