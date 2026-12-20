// Goals (Planning, Round 2, December 16): what you're working toward, and how far along you are,
// counted from what Seymour already keeps: a goal's projects' tasks (Projects), or books finished
// (Books), workouts or their miles (Fitness), days written (Journal), courses completed (Courses)
// or restaurants tried (Restaurants), from the day it starts. Each says whether you're on track
// for its date and what it takes from here. Money goals stay in Investments, shown here too.

import { t } from '@core/catalog.js';
import { today } from '@db/v2/records.js';
import { RecordsScreen, SummaryList, day } from '../RecordsScreen.jsx';
import { navigate } from '../router.js';
import { useWords } from '../words.js';
import { saved } from '../net-worth.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

export const MEASURES = /** @type {const} */ (['Tasks', 'Books', 'Workouts', 'Miles', 'Journal', 'Courses', 'Restaurants']);
/** Where each measure's rows are kept. */
const PAGES = /** @type {Record<string, string>} */ ({ Tasks: '/projects', Books: '/books', Workouts: '/fitness', Miles: '/fitness', Journal: '/journal', Courses: '/courses', Restaurants: '/restaurants/visits' });
const DAY_MS = 86_400_000;

/** A day's start where you are, from "2026-01-01". @param {string} d */
export const startOf = (d) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).getTime(); };
/** A day's end where you are. @param {string} d */
const endOf = (d) => startOf(d) + DAY_MS - 1;
/** The day a moment falls on, where you are. @param {number} ms */
const dayOf = (ms) => today(new Date(ms));
/** A whole number or one decimal place. @param {number} n */
const num = (n) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 }));

/**
 * How far along a goal is: done of the goal, whether it's there, and against its date, the pace
 * it needs (how many a week from here) and whether it's on track (at least as far along as the
 * days gone by say it should be). Null when there's nothing to count against.
 * @param {any} r @param {number} now
 * @returns {{ have: number, goal: number, there: boolean, onTrack: boolean | null, perWeek: number | null } | null}
 */
export function progress(r, now) {
  const tasks = r.MeasureType === 'Tasks';
  const goal = tasks ? r.Tasks : r.TargetValue;
  if (!goal) return null;
  const have = tasks ? r.TasksDone : r.Value ?? 0;
  const there = have >= goal;
  if (there || !r.DueAt || r.Status !== 'Active') return { have, goal, there, onTrack: null, perWeek: null };
  const from = tasks ? r.CreatedAt : r.StartsAt ?? r.CreatedAt;
  const span = r.DueAt - from;
  const gone = Math.min(1, Math.max(0, (now - from) / (span || 1)));
  const left = Math.max(0, r.DueAt - now);
  const weeks = left / (7 * DAY_MS);
  return { have, goal, there, onTrack: have >= goal * gone, perWeek: weeks >= 1 ? Math.ceil(((goal - have) / weeks) * 10) / 10 : null };
}

/** A goal's count in words: "12 of 24 books". @param {any} r @param {number} have @param {number} goal */
const counted = (r, have, goal) => t(`frame.goals.of.${r.MeasureType}`, { have: num(have), goal: num(goal), n: goal });

/** Savings goals from Investments, with how far along each is, and a way there. @param {{ rows: any[] }} props */
function Money({ rows }) {
  return (
    <>
      <h2 class="fr-records__h">{t('frame.goals.money.h')}</h2>
      <SummaryList label={t('frame.goals.money.h')} items={rows.map((r) => {
        const have = Math.max(0, saved(r));
        return {
          key: r.key, title: r.Name, tone: r.Status === 'Active' && have >= r.TargetAmount ? 'ok' : null,
          meta: [r.AccountName, r.TargetDate ? t('frame.goals.byDate', { date: day(r.TargetDate) }) : null, r.Status !== 'Active' ? t(`frame.goals.money.${r.Status}`) : null],
          meter: { value: have, max: r.TargetAmount, tone: have >= r.TargetAmount ? 'ok' : null, label: t('frame.goals.money.meter', { have: Math.round(have).toLocaleString(), goal: Math.round(r.TargetAmount).toLocaleString() }) },
          action: { text: t('frame.goals.money.open'), icon: 'target', run: () => navigate('/investments/goals') },
        };
      })} />
    </>
  );
}

/** @type {RecordModule} */
export const GOALS = {
  id: 'goals', group: 'personal', icon: 'goal', picks: ['goals.areas'],
  sub: (all) => {
    const active = all.goals.filter((g) => g.Status === 'Active');
    if (!all.goals.length) return t('frame.goals.subEmpty');
    const behind = active.filter((g) => progress(g, Date.now())?.onTrack === false).length;
    return [t('frame.goals.nActive', { n: active.length }), behind ? t('frame.goals.nBehind', { n: behind }) : null].filter(Boolean).join(' ');
  },
  tabs: [
    {
      id: 'goals', table: 'Goals', query: 'goals.records', icon: 'goal',
      fields: [
        { col: 'Name', hint: true, aka: ['Goal'] },
        { col: 'MeasureType', words: true, hint: true, aka: ['Measured by', 'Count'] },
        { col: 'TargetValue', hint: true, show: (v) => Boolean(v.MeasureType) && v.MeasureType !== 'Tasks', aka: ['Goal amount', 'How many'] },
        { col: 'From', virtual: { type: 'date' }, hint: true, show: (v) => Boolean(v.MeasureType) && v.MeasureType !== 'Tasks', table: false, aka: ['Start', 'Starts'] },
        { col: 'By', virtual: { type: 'date' }, hint: true, aka: ['Due', 'Target date'] },
        { col: 'Area', pick: 'goals.areas', hint: true, aka: ['Category'] },
        { col: 'Why', table: false, hint: true },
        { col: 'Status', words: true },
      ],
      defaults: () => ({ MeasureType: 'Tasks', Status: 'Active', From: today() }),
      toForm: (row) => ({ From: row.StartDate ?? null, By: row.DueAt ? dayOf(row.DueAt) : null }),
      before: (v, row) => {
        const tasks = v.MeasureType === 'Tasks';
        const from = tasks ? null : (typeof v.From === 'string' && v.From) || row?.StartDate || today();
        const done = v.Status === 'Done';
        return {
          ...v, TargetValue: tasks ? null : v.TargetValue, StartDate: from, StartsAt: from ? startOf(from) : null,
          DueAt: typeof v.By === 'string' && v.By ? endOf(v.By) : null,
          CompletedAt: done ? row?.CompletedAt ?? Date.now() : null,
        };
      },
      title: (r) => r.Name,
      meter: (r) => {
        const p = progress(r, Date.now());
        return p ? { value: p.have, max: p.goal, tone: p.there ? 'ok' : p.onTrack === false ? 'warn' : null, label: counted(r, p.have, p.goal) } : null;
      },
      badges: (r) => {
        const p = progress(r, Date.now());
        return [
          r.Status === 'Done' && { text: t('frame.goals.o.Status.Done'), tone: /** @type {const} */ ('ok') },
          r.Status === 'Paused' && { text: t('frame.goals.o.Status.Paused') },
          r.Status === 'Active' && Boolean(p?.there) && { text: t('frame.goals.there'), tone: /** @type {const} */ ('ok') },
          r.Status === 'Active' && p?.onTrack === true && { text: t('frame.goals.onTrack'), tone: /** @type {const} */ ('ok') },
          r.Status === 'Active' && p?.onTrack === false && { text: t('frame.goals.behind'), tone: /** @type {const} */ ('warn') },
        ];
      },
      tone: (r) => (r.Status === 'Active' && progress(r, Date.now())?.onTrack === false ? 'warn' : null),
      meta: (r) => {
        const p = progress(r, Date.now());
        return [
          r.Area,
          r.MeasureType !== 'Tasks' && r.StartDate ? t('frame.goals.since', { date: day(r.StartDate) }) : null,
          r.DueAt ? t('frame.goals.byDate', { date: day(dayOf(r.DueAt)) }) : null,
          p?.perWeek ? t(`frame.goals.pace.${r.MeasureType}`, { n: num(p.perWeek) }) : null,
          r.MeasureType === 'Tasks' && !r.Projects ? t('frame.goals.noProjectsYet') : null,
          r.MeasureType === 'Tasks' && r.Projects ? t('frame.goals.nProjects', { n: r.Projects }) : null,
          r.MeasureType !== 'Tasks' && !r.TargetValue ? t('frame.goals.noTarget') : null,
          r.Status === 'Done' && r.CompletedAt ? t('frame.goals.doneOn', { date: day(dayOf(r.CompletedAt)) }) : null,
        ];
      },
      text: (r) => r.Why,
      links: (r) => [{ href: PAGES[r.MeasureType] ?? '/projects', text: t(`frame.goals.open.${r.MeasureType}`), icon: 'ext' }],
      actions: [
        {
          id: 'done', icon: 'done', label: 'frame.goals.act.done', primary: true, when: (r) => r.Status !== 'Done',
          run: (r) => [{ o: 'set', t: 'Goals', k: r.key, v: { Status: 'Done', CompletedAt: Date.now() } }],
          said: (r) => t('frame.goals.said.done', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'Goals', k: r.key, v: { Status: r.Status, CompletedAt: null } }],
        },
        {
          id: 'pause', icon: 'pause', label: 'frame.goals.act.pause', when: (r) => r.Status === 'Active',
          run: (r) => [{ o: 'set', t: 'Goals', k: r.key, v: { Status: 'Paused', CompletedAt: null } }],
          said: (r) => t('frame.goals.said.pause', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'Goals', k: r.key, v: { Status: 'Active', CompletedAt: null } }],
        },
        {
          id: 'resume', icon: 'play', label: 'frame.goals.act.resume', when: (r) => r.Status !== 'Active',
          run: (r) => [{ o: 'set', t: 'Goals', k: r.key, v: { Status: 'Active', CompletedAt: null } }],
          said: (r) => t('frame.goals.said.resume', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'Goals', k: r.key, v: { Status: r.Status, CompletedAt: r.CompletedAt ?? null } }],
        },
      ],
      chips: [
        { id: 'now', test: (r) => r.Status !== 'Done' },
        { id: 'behind', test: (r) => r.Status === 'Active' && progress(r, Date.now())?.onTrack === false },
        { id: 'done', test: (r) => r.Status === 'Done' },
      ],
      stats: (rows) => {
        const now = Date.now();
        const active = rows.filter((g) => g.Status === 'Active');
        const year = String(new Date().getFullYear());
        return [
          { label: t('frame.goals.stat.active'), value: active.length },
          { label: t('frame.goals.stat.onTrack'), value: active.filter((g) => { const p = progress(g, now); return p?.there || p?.onTrack; }).length, note: t('frame.goals.stat.ofActive', { n: active.length }) },
          { label: t('frame.goals.stat.done'), value: rows.filter((g) => g.Status === 'Done' && g.CompletedAt && dayOf(g.CompletedAt).startsWith(year)).length, note: t('frame.goals.stat.thisYear') },
        ];
      },
    },
    {
      id: 'money', table: 'SavingsGoals', query: 'worth.goals', icon: 'coins', fields: [], title: (r) => r.Name,
      addTo: 'goals', count: (rows) => rows.filter((r) => r.Status === 'Active').length || null,
      view: (rows) => <Money rows={rows} />,
    },
  ],
};

export function GoalsScreen() {
  useWords('goals');
  return <RecordsScreen m={GOALS} />;
}
