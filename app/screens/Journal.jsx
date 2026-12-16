// The Journal (R12 step 1; modules/journal.md, 14.2; prototype round 4): entries you write,
// dated by the day they're about. Timeline by day, newest first, with On this day from
// earlier years at the top; Calendar, a month with a dot on each day you wrote; Table.
// Search inside the journal, Drafts or Final, a tag. /journal/day/<day> is one day's.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { journalMarkdown } from '@core/journal-io.js';
import { library, useQuery } from '../library.js';
import { download } from '../reading.js';
import { useMenuDismiss } from '../ui.jsx';
import { route, href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { colHead } from '../col-menu.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { today, dayWords, entryTitle, excerptOf, linkPath, linkIcon, linksOf, entryPath } from '../journal.js';
import { sameDayBefore } from '@core/time.js';
import { momentPath, momentText, kindWord } from '../notes.jsx';
import { openEntryForm } from '../AddForms.jsx';
import { ImportSheet, importing } from '../ImportSheet.jsx';
import { useWords } from '../words.js';
import { CheckIn, moodWord } from '../CheckIn.jsx';
import { TodayEntry } from '../TodayEntry.jsx';

const VIEWS = ['timeline', 'calendar', 'table'];

/** Entries as a Markdown file, all or the ones shown. @param {string[] | null} keys */
async function exportEntries(keys) {
  const rows = /** @type {any[]} */ (await library.query('journal.export', { keys }));
  const md = journalMarkdown(rows.map((e) => ({
    title: e.title, date: e.date, status: e.status, body: e.body,
    tags: JSON.parse(e.tags ?? '[]'),
    links: linksOf(e.links).map((l) => ({ name: l.name, url: new URL(linkPath(l), location.origin).href })),
  })));
  download(`seymour-journal-${today()}.md`, md, 'text/markdown');
}

/** Export (every entry, or the ones shown) and Import from another app, which opens the import preview. @param {{ shown: string[] | null }} props */
function ExportMenu({ shown }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const go = (/** @type {string[] | null} */ keys) => { if (ref.current) ref.current.open = false; exportEntries(keys); };
  return (
    <>
      <details class="fr-menu" ref={ref}>
        <summary class="fr-btn">{t('frame.journal.export')}</summary>
        <div class="fr-menu__body">
          <button type="button" class="fr-menu__item" onClick={() => go(null)}>{t('frame.journal.exportAll')}</button>
          {shown && <button type="button" class="fr-menu__item" onClick={() => go(shown)}>{t('frame.journal.exportShown', { n: shown.length })}</button>}
          <label class="fr-menu__item">{t('frame.journal.import')}
            <input type="file" class="sy-visually-hidden" accept=".zip,.json,.csv,.md,application/zip,application/json,text/csv,text/markdown"
              onChange={(e) => { const input = /** @type {HTMLInputElement} */ (e.currentTarget); const f = input.files?.[0]; if (f) { importing.value = f; if (ref.current) ref.current.open = false; } input.value = ''; }} />
          </label>
        </div>
      </details>
      <ImportSheet />
    </>
  );
}
const STATUSES = ['', 'Draft', 'Final'];

/** Its links as chips that open what they link to. @param {{ links: any[] }} props */
export function LinkChips({ links }) {
  return (
    <>
      {links.map((l) => (
        <a key={`${l.table}:${l.key}`} class="fr-chip fr-jlink" href={href(linkPath(l))}>
          <Icon name={linkIcon(l)} /><span>{l.name ?? t('frame.journal.notHere')}</span>
        </a>
      ))}
    </>
  );
}

/** One entry on the timeline. @param {{ e: any }} props */
export function EntryCard({ e }) {
  const text = excerptOf(e.excerpt ?? '');
  const links = linksOf(e.links);
  const tags = String(e.tags ?? '').split(', ').filter(Boolean);
  return (
    <article class="fr-jentry">
      <a class="fr-jentry__open" href={href(entryPath(e.key))}>
        <span class="fr-jentry__title">{entryTitle(e)}</span>
        {e.status === 'Draft' && <span class="fr-badge">{t('frame.journal.draft')}</span>}
      </a>
      {text && <p class="fr-jentry__text">{text.slice(0, 220)}{text.length > 220 || (e.length ?? 0) > 600 ? '…' : ''}</p>}
      {(links.length > 0 || tags.length > 0) && (
        <div class="fr-jmeta"><LinkChips links={links} />{tags.map((g) => <span key={g} class="fr-chip">{`#${g}`}</span>)}</div>
      )}
    </article>
  );
}

/** On this day (14.2.1): entries about this day in earlier years, then highlights and notes made on it. */
function OnThisDay() {
  const day = today();
  const rows = /** @type {any[]} */ (useQuery('journal.onThisDay', { today: day }).result.value ?? []);
  const notes = /** @type {any[]} */ (useQuery('notes.onThisDay', { days: sameDayBefore(day), limit: 5 }).result.value ?? []);
  if (!rows.length && !notes.length) return null;
  return (
    <section class="fr-widget fr-jotd" aria-labelledby="fr-jotd">
      <header class="fr-widget__head"><h2 id="fr-jotd">{t('frame.journal.onThisDay')}</h2></header>
      <div class="fr-widget__body">
        {rows.map((e) => (
          <div key={e.key} class="fr-jotd__row">
            <span class="fr-chip">{t('frame.journal.yearsAgo', { n: e.yearsAgo })}</span>
            <EntryCard e={e} />
          </div>
        ))}
        {notes.map((m) => (
          <div key={m.key} class="fr-jotd__row">
            <span class="fr-chip">{t('frame.journal.yearsAgo', { n: m.yearsAgo })}</span>
            <a class="fr-jotd__note" href={href(momentPath(m))}>
              <span class={`fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{momentText(m)}</span>
              <span class="fr-rows__meta"><span class="fr-badge">{kindWord(m.kind)}</span>{m.itemTitle ?? m.sourceName ? ` ${t('frame.notes.on', { what: m.itemTitle ?? m.sourceName })}` : ''}</span>
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The timeline: a heading for each day, newest first. @param {{ rows: any[] }} props */
function Timeline({ rows }) {
  /** @type {Map<string, any[]>} */ const days = new Map();
  for (const e of rows) { if (!days.has(e.date)) days.set(e.date, []); days.get(e.date)?.push(e); }
  const now = today();
  // Each day's check-in (14.5), beside its date.
  const dates = [...days.keys()].sort();
  const words = useWords('checkin');
  const checks = /** @type {any[]} */ (useQuery('checkins.range', { from: dates[0] ?? '', to: dates.at(-1) ?? '' }).result.value ?? []);
  const moodOf = Object.fromEntries(checks.map((c) => [c.day, c.mood]));
  const showMood = words && pref('journal.checkIn') !== false;
  return (
    <div class="fr-jtimeline">
      {[...days].map(([d, es]) => (
        <section key={d} class="fr-jday" data-day={d} aria-labelledby={`fr-jday-${d}`}>
          <h2 class="fr-jday__head" id={`fr-jday-${d}`}>
            <a class="fr-plain" href={href(`/journal/day/${d}`)}>{d === now ? t('frame.journal.todayIs', { day: dayWords(d) }) : dayWords(d)}</a>
            {showMood && moodOf[d] ? <span class={`fr-mood is-${moodOf[d]}`}>{moodWord(moodOf[d])}</span> : null}
          </h2>
          {es.map((e) => <EntryCard key={e.key} e={e} />)}
        </section>
      ))}
    </div>
  );
}

/** The months around one, as YYYY-MM. @param {string} month @param {number} by */
const shift = (month, by) => { const [y, m] = month.split('-').map(Number); const d = new Date(y, m - 1 + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

/** The calendar: a month, a dot on each day you wrote, each such day opening its entries. */
function Calendar() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const got = /** @type {any[]} */ (useQuery('journal.days', { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }).result.value ?? []);
  const n = Object.fromEntries(got.map((r) => [r.date, r.n]));
  // Each day's check-in (14.5) tints it, and a day with only a check-in opens too.
  const words = useWords('checkin');
  const checks = /** @type {any[]} */ (useQuery('checkins.range', { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }).result.value ?? []);
  const moodOf = words && pref('journal.checkIn') !== false ? Object.fromEntries(checks.filter((c) => c.mood).map((c) => [c.day, c.mood])) : {};
  const start = Number(pref('tasks.weekStart') ?? 0);
  const lead = (new Date(y, m - 1, 1).getDay() - start + 7) % 7;
  const names = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 1 + ((start + i) % 7)).toLocaleDateString(getFormatLocale(), { weekday: 'short' }));
  const now = today();
  const title = new Date(y, m - 1, 1).toLocaleDateString(getFormatLocale(), { month: 'long', year: 'numeric' });
  return (
    <section class="fr-jcal" aria-labelledby="fr-jcal-title">
      <div class="fr-jcal__bar">
        <button type="button" class="fr-iconbtn" aria-label={t('frame.journal.prevMonth')} onClick={() => setMonth(shift(month, -1))}><Icon name="prev" /></button>
        <h2 class="fr-jcal__title" id="fr-jcal-title">{title}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.journal.nextMonth')} onClick={() => setMonth(shift(month, 1))}><Icon name="next" /></button>
        {month !== now.slice(0, 7) && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setMonth(now.slice(0, 7))}>{t('frame.journal.thisMonth')}</button>}
      </div>
      <div class="fr-jcal__grid">
        {names.map((d) => <span key={d} class="fr-jcal__dow" aria-hidden="true">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: last }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`;
          const count = n[day] ?? 0;
          const mood = moodOf[day];
          const cls = `fr-jcal__day ${count ? 'has' : ''} ${mood ? `fr-mood is-${mood}` : ''} ${day === now ? 'is-today' : ''}`;
          const named = count ? t('frame.journal.dayEntries', { day: dayWords(day), n: count }) : dayWords(day);
          const label = mood ? t('frame.checkin.dayMood', { day: named, mood: moodWord(mood) }) : named;
          return count || mood
            ? <a key={day} class={cls} href={href(`/journal/day/${day}`)} aria-label={label}>{i + 1}<i /></a>
            : <span key={day} class={cls} aria-label={label}>{i + 1}</span>;
        })}
      </div>
    </section>
  );
}

const SORTS = /** @type {Record<string, (e: any) => any>} */ ({ title: (e) => entryTitle(e).toLowerCase(), date: (e) => e.date, status: (e) => e.status, category: (e) => e.category ?? '', words: (e) => e.words ?? 0, links: (e) => linksOf(e.links).length });

/** The table: Title, Day, Status, Category, Tags, Links and Words, sorted by any of them. @param {{ rows: any[] }} props */
function Table({ rows }) {
  const [sort, setSort] = useState('date');
  const [asc, setAsc] = useState(false);
  const key = SORTS[sort];
  const sorted = [...rows].sort((a, b) => { const x = key(a); const y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1); });
  const head = (/** @type {string} */ id, /** @type {boolean} */ num = false) => (
    <th scope="col" class={num ? 'fr-num' : ''} aria-sort={sort === id ? (asc ? 'ascending' : 'descending') : undefined}
      {...colHead({ id, sort: { asc: sort === id ? asc : null, set: (up) => { setSort(id); setAsc(up); } } })}>
      <button type="button" class="fr-sort" onClick={() => { if (sort === id) setAsc(!asc); else { setSort(id); setAsc(id === 'title'); } }}>
        {t(`frame.journal.col.${id}`)}{sort === id && <Icon name={asc ? 'up' : 'down'} />}
      </button>
    </th>
  );
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-jtable">
        <caption class="sy-visually-hidden">{t('frame.section.journal')}</caption>
        <thead><tr>{head('title')}{head('date')}{head('status')}{head('category')}<th scope="col">{t('frame.journal.col.tags')}</th>{head('links', true)}{head('words', true)}</tr></thead>
        <tbody>
          {sorted.map((e) => (
            <tr key={e.key}>
              <th scope="row" class="fr-table__title"><a href={href(entryPath(e.key))}>{entryTitle(e)}</a></th>
              <td class="fr-num">{dayWords(e.date)}</td>
              <td>{e.status === 'Draft' ? t('frame.journal.draft') : t('frame.journal.final')}</td>
              <td class="fr-muted">{e.category ?? ''}</td>
              <td class="fr-muted">{String(e.tags ?? '').split(', ').filter(Boolean).map((g) => `#${g}`).join(' ')}</td>
              <td class="fr-num">{linksOf(e.links).length}</td>
              <td class="fr-num">{e.words ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The n days before a day and the day itself, oldest first. @param {string} day @param {number} n */
export function daysUpTo(day, n) {
  return Array.from({ length: n }, (_, i) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - (n - 1 - i)); return d.toISOString().slice(0, 10); });
}

/**
 * Write (prototype Journal, Write): how today's going, a line for today's entry, and what you've
 * written today, the same as Home's One line for today; then the last few days you wrote.
 */
function WritePage() {
  const ready = useWords('checkin');
  const day = today();
  const recent = /** @type {any[]} */ (useQuery('journal.list', { limit: 4 }).result.value ?? []).filter((e) => e.date !== day && !e.private);
  if (!ready) return null;
  return (
    <>
      <section class="fr-setcard fr-jwrite" aria-labelledby="fr-jwrite">
        <h2 class="fr-setcard__title" id="fr-jwrite">{dayWords(day)}</h2>
        <TodayEntry />
      </section>
      {recent.length > 0 && (
        <section class="fr-jwrite__recent" aria-labelledby="fr-jrecent">
          <h2 class="fr-records__h" id="fr-jrecent">{t('frame.journal.recently')}</h2>
          {recent.slice(0, 3).map((e) => <EntryCard key={e.key} e={e} />)}
        </section>
      )}
    </>
  );
}

/**
 * Mood (prototype Journal, Mood): the last 30 days' check-ins as a chart, a day with none left
 * blank (nothing is counted against you), with how many days have one, the usual mood, and
 * energy beside it. Off, like the check-in, when Settings turns check-ins off.
 */
function MoodPage() {
  const ready = useWords('checkin');
  const day = today();
  const days = daysUpTo(day, 30);
  const rows = /** @type {{ day: string, mood: number | null, energy: number | null }[] | undefined} */ (useQuery('checkins.range', { from: days[0], to: day }).result.value);
  if (!ready || !rows) return null;
  if (pref('journal.checkIn') === false) return <Empty title={t('frame.journal.mood.off.title')} text={t('frame.journal.mood.off.text')} />;
  const by = new Map(rows.map((r) => [r.day, r]));
  const moods = rows.map((r) => r.mood).filter((x) => x != null);
  const energies = rows.map((r) => r.energy).filter((x) => x != null);
  const avg = (/** @type {any[]} */ xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const usual = moods.length ? Math.round(avg(moods)) : 0;
  const locale = getFormatLocale();
  const label = (/** @type {string} */ d) => new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  return (
    <>
      <CheckIn day={day} today />
      {!moods.length ? (
        <Empty title={t('frame.journal.mood.empty.title')} text={t('frame.journal.mood.empty.text')} />
      ) : (
        <>
          <dl class="fr-stats fr-records__stats">
            <div class="fr-stat"><dt>{t('frame.journal.mood.days')}</dt><dd class="fr-num">{t('frame.journal.mood.daysOf', { n: String(moods.length) })}</dd></div>
            <div class="fr-stat"><dt>{t('frame.journal.mood.usual')}</dt><dd class="fr-num">{moodWord(usual)}</dd></div>
            {energies.length > 0 && <div class="fr-stat"><dt>{t('frame.journal.mood.energy')}</dt><dd class="fr-num">{t(`frame.checkin.energy.${Math.round(avg(energies))}`)}</dd></div>}
          </dl>
          <section class="fr-setcard fr-jmood" aria-labelledby="fr-jmood">
            <h2 class="fr-setcard__title" id="fr-jmood">{t('frame.journal.mood.title')}</h2>
            <ol class="fr-jmood__bars">
              {days.map((d) => {
                const m = by.get(d)?.mood ?? null;
                const words = m ? t('frame.checkin.dayMood', { day: label(d), mood: moodWord(m) }) : t('frame.journal.mood.none', { day: label(d) });
                return (
                  <li key={d} class={`fr-jmood__day ${m ? `fr-mood is-${m}` : 'is-none'} ${d === day ? 'is-today' : ''}`} title={words}>
                    <a href={href(`/journal/day/${d}`)} aria-label={words}><span class="fr-jmood__bar" style={{ height: `${m ? m * 20 : 4}%` }} /></a>
                  </li>
                );
              })}
            </ol>
            <p class="fr-jmood__axis fr-hint" aria-hidden="true"><span>{label(days[0])}</span><span>{t('frame.journal.mood.today')}</span></p>
          </section>
        </>
      )}
    </>
  );
}

export function JournalScreen() {
  const path = route.value.path;
  if (path === '/journal/write' || path === '/journal/mood') {
    return (
      <div class="fr-screen fr-journal">
        <ScreenHead title={t('frame.section.journal')} sub={path === '/journal/write' ? t('frame.journal.writeSub') : t('frame.journal.mood.sub')} />
        {path === '/journal/write' ? <WritePage /> : <MoodPage />}
      </div>
    );
  }
  return <JournalEntries />;
}

function JournalEntries() {
  const day = route.value.screen === 'journalDay' ? route.value.params.day : null;
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [tag, setTag] = useState('');
  const view = /** @type {string} */ (pref('journal.view') ?? 'timeline');
  useEffect(() => { const id = setTimeout(() => setQ(typed), 250); return () => clearTimeout(id); }, [typed]);
  const fts = q.trim() ? ftsQuery(parseQuery(q)) : '';
  const got = /** @type {any[] | undefined} */ (useQuery('journal.list', { status: status || null, fts: fts || null, day, tag: tag || null, limit: 500 }).result.value);
  const counts = /** @type {any} */ (useQuery('journal.counts').result.value);
  const tags = /** @type {any[]} */ (useQuery('journal.tags').result.value ?? []);
  const rows = got ?? [];
  const narrowed = Boolean(q.trim() || status || tag || day);
  // Opening at today (a setting): the first day that isn't after today, under any written ahead.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !got?.length || narrowed || view !== 'timeline' || pref('journal.opensAt') !== 'today') return;
    opened.current = true;
    const now = today();
    const at = [...document.querySelectorAll('.fr-jday')].find((s) => String(/** @type {HTMLElement} */ (s).dataset.day) <= now);
    if (at && at !== document.querySelector('.fr-jday')) at.scrollIntoView({ block: 'start' });
  }, [got?.length]);
  const total = counts?.total ?? 0;
  const sub = day ? '' : total ? t('frame.journal.sub', { n: total, drafts: t('frame.journal.drafts', { n: counts?.drafts ?? 0 }) }) : ''; // empty: the empty state says it (polish pass)
  return (
    <div class="fr-screen fr-journal">
      <ScreenHead title={day ? dayWords(day) : t('frame.section.journal')} sub={sub} actions={(
        <>
          {0 < total && <ExportMenu shown={narrowed && rows.length ? rows.map((e) => e.key) : null} />}
          {/* With nothing written, the empty page's own button is the one (design review, November 29). */}
          {0 < total && <button type="button" class="fr-btn fr-btn--primary" onClick={() => openEntryForm(day ?? undefined)}><Icon name="plus" />{t('frame.journal.new')}</button>}
        </>
      )} />
      {day && <p class="fr-hint"><a class="fr-link" href={href('/journal')}><Icon name="back" />{t('frame.section.journal')}</a></p>}
      {day && <CheckIn day={day} today={day === today()} />}
      {(0 < total || day) && (
        <div class="fr-toolbar fr-journal__filters" role="search">
          <label class="fr-field">
            <Icon name="search" />
            <input type="search" value={typed} placeholder={t('frame.journal.search')} aria-label={t('frame.journal.search')} onInput={(e) => setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          {!day && (
            <span class="fr-seg" role="radiogroup" aria-label={t('frame.journal.view')}>
              {VIEWS.map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setPref('journal.view', v)}>{t(`frame.journal.views.${v}`)}</button>)}
            </span>
          )}
          <span class="fr-seg" role="radiogroup" aria-label={t('frame.journal.status')}>
            {STATUSES.map((s) => <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => setStatus(s)}>{t(`frame.journal.statuses.${s || 'All'}`)}</button>)}
          </span>
          {tags.length > 0 && (
            <select class="fr-select" value={tag} aria-label={t('frame.journal.tag')} onChange={(e) => setTag(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
              <option value="">{t('frame.journal.everyTag')}</option>
              {tags.map((g) => <option key={g.key} value={g.key}>{`#${g.name}`}</option>)}
            </select>
          )}
        </div>
      )}
      {got !== undefined && counts && !total && !day && (
        <Empty title={t('frame.journal.empty')} text={t('frame.journal.emptyText')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => openEntryForm()}><Icon name="plus" />{t('frame.journal.first')}</button>
        </Empty>
      )}
      {0 < total && !narrowed && view === 'timeline' && pref('journal.onThisDay') !== false && <OnThisDay />}
      {0 < total && view === 'calendar' && !day && <Calendar />}
      {got !== undefined && rows.length > 0 && (view === 'table' && !day ? <Table rows={rows} /> : view !== 'calendar' || day ? <Timeline rows={rows} /> : null)}
      {got !== undefined && !rows.length && narrowed && (0 < total || day) && (
        <Empty title={day ? t('frame.journal.dayEmpty') : t('frame.journal.noneFound')} text={day ? '' : t('frame.journal.noneFoundText')}>
          {day && <button type="button" class="fr-btn" onClick={() => openEntryForm(day)}><Icon name="plus" />{t('frame.journal.writeThisDay')}</button>}
        </Empty>
      )}
    </div>
  );
}
