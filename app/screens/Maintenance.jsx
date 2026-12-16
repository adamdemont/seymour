// Maintenance (Home; modules redesign, December 15; prototype "Maintenance"): upkeep for your
// home on commons Homes, Appliances, MaintenanceSchedules and MaintenanceLogs. Tabs Schedule
// (recurring jobs, soonest first; Done logs today and sets the next date), History (what was
// done, by whom and what it cost) and Appliances (filter sizes, model numbers, manuals).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as home from '@db/v2/store-home.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { EditTable, useView } from '../EditTable.jsx';

/**
 * @typedef {{ key: string, name: string, type: string | null, ownership: string | null, yearBuilt: number | null, placeKey: string | null }} Home
 * @typedef {{ key: string, homeKey: string, name: string, days: number, lastDate: string | null, nextDate: string | null, instructions: string | null, active: number, month: number | null, dueDay: number | null, applianceKey: string | null, applianceType: string | null, filter: string | null }} Job
 * @typedef {{ key: string, homeKey: string, description: string, date: string, cost: number | null, notes: string | null, pro: string | null, applianceType: string | null }} Log
 * @typedef {{ key: string, homeKey: string, type: string, model: string | null, installed: string | null, filter: string | null, manual: string | null, notes: string | null, lastWork: string | null }} Appliance
 */

const TABS = /** @type {const} */ (['schedule', 'seasonal', 'history', 'appliances']);
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const checked = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).checked;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10) || 1)) / 86_400_000);
const daysTo = (/** @type {string} */ d) => dayNumber(d) - dayNumber(today());
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
/** "Dec 28", or "Feb 14, 2027" for another year; a year or month alone as it is. @param {string} d */
const shortDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  if (!m) return String(y);
  return new Date(y, m - 1, day || 1).toLocaleDateString(undefined, { month: 'short', ...(day ? { day: 'numeric' } : {}), ...(y === new Date().getFullYear() && day ? {} : { year: 'numeric' }) });
};
/** "Every 3 months". @param {number} n */
const every = (n) => (/** @type {readonly number[]} */ (home.INTERVALS).includes(n) ? t(`frame.maintenance.every.${n}`) : t('frame.maintenance.everyDays', { n }));
/** "Due today", "In 5 days", "3 days overdue". @param {string} d */
const dueWords = (d) => { const n = daysTo(d); return n === 0 ? t('frame.maintenance.dueToday') : n < 0 ? t('frame.maintenance.overdue', { n: -n }) : t('frame.maintenance.inDays', { n }); };
/** Due within the week, or overdue. @param {number} n */
const thisWeek = (n) => !(n > 7);

export function MaintenanceScreen() {
  const ready = useWords('maintenance');
  const homes = /** @type {Home[] | null} */ (useQuery('home.homes').result.value ?? null);
  const jobs = /** @type {Job[]} */ (useQuery('home.jobs').result.value ?? []);
  const appliances = /** @type {Appliance[]} */ (useQuery('home.appliances').result.value ?? []);
  const [form, setForm] = useState(/** @type {null | 'home' | 'job' | 'appliance' | 'work'} */ (null));
  const [view, setView] = useView('maintenance');
  const tab = /** @type {typeof TABS[number]} */ (TABS.find((x) => x === route.value.params.tab) ?? 'schedule');
  if (!ready || homes === null) return <div class="fr-screen fr-resume fr-g-home" />;
  if (!homes.length) {
    return (
      <div class="fr-screen fr-resume fr-g-home">
        <ScreenHead title={t('frame.section.maintenance')} sub={t('frame.maintenance.subEmpty')} add={{ label: t('frame.maintenance.addHome'), icon: 'house', onClick: () => setForm('home') }} />
        <Empty title={t('frame.maintenance.empty.title')} text={t('frame.maintenance.empty.text')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => setForm('home')}><Icon name="plus" />{t('frame.maintenance.addHome')}</button>
        </Empty>
        {form === 'home' && <HomeForm open h={null} onClose={() => setForm(null)} />}
      </div>
    );
  }
  const active = jobs.filter((j) => j.active);
  const due = active.filter((j) => j.nextDate && thisWeek(daysTo(j.nextDate))).length;
  const add = { schedule: ['job', 'frame.maintenance.addJob'], seasonal: ['job', 'frame.maintenance.addJob'], history: ['work', 'frame.maintenance.logWork'], appliances: ['appliance', 'frame.maintenance.addAppliance'] }[tab];
  return (
    <div class="fr-screen fr-resume fr-g-home">
      <ScreenHead title={t('frame.section.maintenance')} sub={t('frame.maintenance.sub', { home: homes.map((h) => homeLine(h)).join('; '), n: due })}
        actions={<button type="button" class="fr-btn" onClick={() => setForm('home')}><Icon name="house" />{t('frame.maintenance.homeDetails')}</button>}
        add={{ label: t(add[1]), onClick: () => setForm(/** @type {'job' | 'work' | 'appliance'} */ (add[0])) }} />
      <ModuleTabs base="/maintenance" module="homeCare" label={t('frame.section.maintenance')} current={tab}
        tabs={TABS.map((id) => ({ id, label: t(`frame.maintenance.tab.${id}`), n: id === 'schedule' ? active.length : id === 'appliances' ? appliances.length : undefined }))}
        view={tab === 'history' || tab === 'seasonal' ? undefined : { value: view, onChange: setView }} />
      {form === 'home' && <HomeForm open h={homes[0]} onClose={() => setForm(null)} />}
      {form === 'job' && <JobForm open homes={homes} appliances={appliances} job={null} onClose={() => setForm(null)} />}
      {form === 'appliance' && <ApplianceForm open homes={homes} a={null} onClose={() => setForm(null)} />}
      {form === 'work' && <WorkForm open homes={homes} appliances={appliances} job={null} onClose={() => setForm(null)} />}
      {tab === 'schedule' && (jobs.length
        ? view === 'table' ? <JobsTable jobs={jobs} /> : <ul class="fr-resume__list">{jobs.map((j) => <JobRow key={j.key} j={j} homes={homes} appliances={appliances} />)}</ul>
        : <Empty title={t('frame.maintenance.empty.schedule.title')} text={t('frame.maintenance.empty.schedule.text')} />)}
      {tab === 'seasonal' && <Seasonal jobs={active} homes={homes} appliances={appliances} />}
      {tab === 'history' && <History />}
      {tab === 'appliances' && (appliances.length
        ? view === 'table' ? <AppliancesTable appliances={appliances} /> : <ul class="fr-resume__list">{appliances.map((a) => <ApplianceRow key={a.key} a={a} homes={homes} />)}</ul>
        : <Empty title={t('frame.maintenance.empty.appliances.title')} text={t('frame.maintenance.empty.appliances.text')} />)}
    </div>
  );
}

/** The season a month (1 to 12) is in. @param {number} m */
export const seasonOf = (m) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'fall');
const SEASONS = /** @type {const} */ (['winter', 'spring', 'summer', 'fall']);

/**
 * Seasonal (the prototype's): the jobs that come every three months or less often, by the season
 * they're next due in over the coming year, starting with this one.
 * @param {{ jobs: Job[], homes: Home[], appliances: Appliance[] }} props
 */
function Seasonal({ jobs, homes, appliances }) {
  const now = seasonOf(new Date().getMonth() + 1);
  const order = [...SEASONS.slice(SEASONS.indexOf(now)), ...SEASONS.slice(0, SEASONS.indexOf(now))];
  const long = jobs.filter((j) => j.days >= 90 && j.nextDate && 365 >= daysTo(j.nextDate));
  if (!long.length) return <Empty title={t('frame.maintenance.empty.seasonal.title')} text={t('frame.maintenance.empty.seasonal.text')} />;
  const by = (/** @type {string} */ s) => long.filter((j) => seasonOf(Number(String(j.nextDate).slice(5, 7))) === s)
    .sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)));
  return (
    <>
      <p class="fr-hint">{t('frame.maintenance.seasonalNote')}</p>
      {order.map((s) => {
        const list = by(s);
        const name = t(`frame.maintenance.season.${s}`);
        if (!list.length && s !== now) return null;
        return (
          <section key={s} class="fr-resume__group" aria-labelledby={`season-${s}`}>
            <div class="fr-resume__grouphead">
              <h2 id={`season-${s}`} class="fr-records__h">{s === now ? t('frame.maintenance.season.now', { season: name }) : name}</h2>
              <span class="fr-resume__meta">{t(`frame.maintenance.months.${s}`)}</span>
            </div>
            {list.length
              ? <ul class="fr-resume__list">{list.map((j) => <JobRow key={j.key} j={j} homes={homes} appliances={appliances} />)}</ul>
              : <p class="fr-resume__meta">{t('frame.maintenance.season.none')}</p>}
          </section>
        );
      })}
    </>
  );
}

/** The schedule as a table you change in place (app/EditTable.jsx). @param {{ jobs: Job[] }} props */
function JobsTable({ jobs }) {
  const days = /** @type {number[]} */ ([...home.INTERVALS]);
  /** @type {import('../EditTable.jsx').Column<Job>[]} */
  const columns = [
    { id: 'name', label: t('frame.maintenance.jobName'), type: 'text', get: (j) => j.name, required: true, maxLength: 200 },
    { id: 'days', label: t('frame.maintenance.col.often'), type: 'select', get: (j) => String(j.days), required: true,
      options: days.map((n) => /** @type {[string, string]} */ ([String(n), t(`frame.maintenance.every.${n}`)])),
      show: (_, v) => (days.includes(Number(v)) ? t(`frame.maintenance.every.${v}`) : t('frame.maintenance.everyDays', { n: Number(v) })) },
    { id: 'next', label: t('frame.maintenance.col.next'), type: 'date', get: (j) => j.nextDate, show: (_, v) => (typeof v === 'string' ? shortDate(v) : '') },
    { id: 'instructions', label: t('frame.maintenance.col.how'), type: 'text', get: (j) => j.instructions, maxLength: 2000 },
  ];
  return <EditTable label={t('frame.maintenance.tab.schedule')} rows={jobs} rowKey={(j) => j.key} rowName={(j) => j.name} columns={columns}
    save={(j, p) => home.editJob(j.key, { name: j.name, days: j.days, next: j.nextDate, applianceKey: j.applianceKey, instructions: j.instructions, month: j.month, dueDay: j.dueDay,
      ...p, ...('days' in p ? { days: Number(p.days) } : {}), ...('days' in p && Number(p.days) < 365 ? { month: null, dueDay: null } : {}) }, today())} />;
}

/** Appliances as a table you change in place. @param {{ appliances: Appliance[] }} props */
function AppliancesTable({ appliances }) {
  /** @type {import('../EditTable.jsx').Column<Appliance>[]} */
  const columns = [
    { id: 'type', label: t('frame.maintenance.applianceType'), type: 'select', get: (a) => a.type, required: true,
      options: home.APPLIANCE_TYPES.map((x) => /** @type {[string, string]} */ ([x, t(`frame.maintenance.atype.${x}`)])), show: (_, v) => t(`frame.maintenance.atype.${v}`) },
    { id: 'model', label: t('frame.maintenance.col.model'), type: 'text', get: (a) => a.model, maxLength: 100 },
    { id: 'installed', label: t('frame.maintenance.col.installed'), type: 'text', get: (a) => a.installed, valid: (s) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(s),
      show: (_, v) => (typeof v === 'string' && v ? shortDate(v) : '') },
    { id: 'filter', label: t('frame.maintenance.col.filter'), type: 'text', get: (a) => a.filter, maxLength: 40 },
    { id: 'notes', label: t('frame.maintenance.col.notes'), type: 'text', get: (a) => a.notes, maxLength: 2000 },
  ];
  return <EditTable label={t('frame.maintenance.tab.appliances')} rows={appliances} rowKey={(a) => a.key} rowName={(a) => t(`frame.maintenance.atype.${a.type}`)} columns={columns}
    save={(a, p) => home.editAppliance(a.key, { homeKey: a.homeKey, type: a.type, model: a.model, installed: a.installed, filter: a.filter, manual: a.manual, notes: a.notes, ...p })} />;
}

/** What logWork needs of a job. @param {Job} j */
const jobRef = (j) => ({ key: j.key, days: j.days, month: j.month, dueDay: j.dueDay, lastDate: j.lastDate, nextDate: j.nextDate });
/** "June 1". @param {number} month @param {number | null} day */
const monthDay = (month, day) => new Date(2001, month - 1, day ?? 1).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
/** "June". @param {number} month */
const monthName = (month) => new Date(2001, month - 1, 1).toLocaleDateString(undefined, { month: 'long' });

/** "House in 1987, owned". @param {Home} h */
const homeLine = (h) => [h.name, h.type ? t(`frame.maintenance.htype.${h.type}`).toLowerCase() : '', h.yearBuilt ? t('frame.maintenance.built', { year: String(h.yearBuilt) }) : ''].filter(Boolean).join(', ');

/** @param {{ j: Job, homes: Home[], appliances: Appliance[] }} props */
function JobRow({ j, homes, appliances }) {
  const [form, setForm] = useState(/** @type {null | 'edit' | 'work'} */ (null));
  const done = () => {
    const r = home.logWork({ homeKey: j.homeKey, description: j.name, date: today(), job: jobRef(j), applianceKey: j.applianceKey }, Date.now());
    library.change(r.changes);
    say(t('frame.maintenance.doneSaid', { name: j.name, date: shortDate(home.nextDue(today(), j.days, j.month, j.dueDay)) }), () => library.change(r.undo), t('frame.undo'));
  };
  const late = j.nextDate ? daysTo(j.nextDate) : null;
  const meta = [every(j.days) + (j.month ? ` ${t('frame.maintenance.byDay', { date: monthDay(j.month, j.dueDay) })}` : ''), j.applianceType ? t(`frame.maintenance.atype.${j.applianceType}`) + (j.filter ? ` (${j.filter})` : '') : '',
    j.lastDate ? t('frame.maintenance.lastDone', { date: shortDate(j.lastDate) }) : '', j.instructions ?? ''].filter(Boolean);
  return (
    <li class={`fr-resume__row ${j.active ? '' : 'fr-maint__paused'}`}>
      <div>
        <div class="fr-resume__name">{j.name}</div>
        <div class="fr-resume__meta">{meta.join(' · ')}</div>
      </div>
      <div class="fr-bills__amount">
        {!j.active && <span class="fr-resume__meta">{t('frame.maintenance.paused')}</span>}
        {!!j.active && !!j.nextDate && late !== null && <><b>{shortDate(j.nextDate)}</b><div class={`fr-resume__meta ${late < 0 ? 'fr-bills__late' : ''}`}>{dueWords(j.nextDate)}</div></>}
        {!!j.active && !(j.nextDate && late !== null) && <span class="fr-resume__meta">{t('frame.maintenance.notStarted')}</span>}
      </div>
      <div class="fr-resume__acts">
        {j.active ? <button type="button" class="fr-btn fr-btn--primary" onClick={done} aria-label={t('frame.maintenance.doneLabel', { name: j.name })}><Icon name="done" />{t('frame.maintenance.doneToday')}</button> : null}
        {j.active ? <button type="button" class="fr-btn" onClick={() => setForm('work')} aria-label={t('frame.maintenance.logLabel', { name: j.name })}>{t('frame.maintenance.logDetails')}</button> : null}
        <button type="button" class="fr-btn" onClick={() => setForm('edit')} aria-label={t('frame.maintenance.changeLabel', { name: j.name })}><Icon name="edit" />{t('frame.maintenance.change')}</button>
        <button type="button" class="fr-btn" onClick={() => { library.change(home.setJobActive(j.key, !j.active)); say(t(j.active ? 'frame.maintenance.pausedSaid' : 'frame.maintenance.resumedSaid', { name: j.name })); }}>
          {t(j.active ? 'frame.maintenance.pause' : 'frame.maintenance.resume')}</button>
        <ConfirmButton icon="trash" label={t('frame.maintenance.remove')} confirm={t('frame.maintenance.removeConfirm')} onConfirm={() => {
          library.change(home.trashRow('MaintenanceSchedules', j.key, Date.now()));
          say(t('frame.maintenance.removed', { name: j.name }), () => restoreRow('MaintenanceSchedules', j.key), t('frame.undo'));
        }} />
      </div>
      {form === 'edit' && <JobForm open homes={homes} appliances={appliances} job={j} onClose={() => setForm(null)} />}
      {form === 'work' && <WorkForm open homes={homes} appliances={appliances} job={j} onClose={() => setForm(null)} />}
    </li>
  );
}

function History() {
  const rows = /** @type {Log[]} */ (useQuery('home.logs').result.value ?? []);
  if (!rows.length) return <Empty title={t('frame.maintenance.empty.history.title')} text={t('frame.maintenance.empty.history.text')} />;
  const year = String(new Date().getFullYear());
  const spent = rows.filter((l) => l.date.startsWith(year)).reduce((n, l) => n + (l.cost ?? 0), 0);
  return (
    <>
      <div class="fr-bills__stats">
        <div class="fr-bills__stat"><div class="fr-bills__statLabel">{t('frame.maintenance.spentYear', { year })}</div><div class="fr-bills__statValue fr-num">{usd.format(spent)}</div></div>
      </div>
      <ul class="fr-resume__list">
        {rows.map((l) => (
          <li key={l.key} class="fr-resume__row">
            <div>
              <div class="fr-resume__name">{l.description}</div>
              <div class="fr-resume__meta">{[shortDate(l.date), l.pro ? t('frame.maintenance.by', { pro: l.pro }) : '', l.applianceType ? t(`frame.maintenance.atype.${l.applianceType}`) : '', l.notes ?? ''].filter(Boolean).join(' · ')}</div>
            </div>
            <b class="fr-num">{l.cost !== null ? usd.format(l.cost) : ''}</b>
            <div class="fr-resume__acts">
              <ConfirmButton icon="trash" label={t('frame.maintenance.remove')} confirm={t('frame.maintenance.removeEntry')} onConfirm={() => {
                library.change(home.trashRow('MaintenanceLogs', l.key, Date.now()));
                say(t('frame.maintenance.entryRemoved'), () => restoreRow('MaintenanceLogs', l.key), t('frame.undo'));
              }} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** @param {{ a: Appliance, homes: Home[] }} props */
function ApplianceRow({ a, homes }) {
  const [editing, setEditing] = useState(false);
  const name = t(`frame.maintenance.atype.${a.type}`);
  const meta = [a.model ? t('frame.maintenance.modelIs', { model: a.model }) : '', a.installed ? t('frame.maintenance.installed', { date: shortDate(a.installed) }) : '',
    a.lastWork ? t('frame.maintenance.lastWork', { date: shortDate(a.lastWork) }) : '', a.notes ?? ''].filter(Boolean);
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">{name}{a.filter ? <span class="fr-chip fr-chip--static fr-bills__up">{t('frame.maintenance.filterIs', { size: a.filter })}</span> : null}</div>
        <div class="fr-resume__meta">{meta.join(' · ')}</div>
        {a.manual && <a href={a.manual} target="_blank" rel="noopener noreferrer">{t('frame.maintenance.manual')}</a>}
      </div>
      <span />
      <div class="fr-resume__acts">
        <button type="button" class="fr-btn" onClick={() => setEditing(true)} aria-label={t('frame.maintenance.changeLabel', { name })}><Icon name="edit" />{t('frame.maintenance.change')}</button>
        <ConfirmButton icon="trash" label={t('frame.maintenance.remove')} confirm={t('frame.maintenance.removeEntry')} onConfirm={() => {
          library.change(home.trashRow('Appliances', a.key, Date.now()));
          say(t('frame.maintenance.removed', { name }), () => restoreRow('Appliances', a.key), t('frame.undo'));
        }} />
      </div>
      {editing && <ApplianceForm open homes={homes} a={a} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** Which home, when there's more than one. @param {{ homes: Home[], value: string, onChange: (k: string) => void }} props */
function WhichHome({ homes, value, onChange }) {
  if (homes.length < 2) return null;
  return (
    <Field label={t('frame.maintenance.whichHome')}>
      <select class="fr-select" value={value} onChange={(e) => onChange(val(e))}>{homes.map((h) => <option key={h.key} value={h.key}>{h.name}</option>)}</select>
    </Field>
  );
}

/** Add your home (with starter jobs), or change its details. @param {{ open: boolean, h: Home | null, onClose: () => void }} props */
function HomeForm({ open, h, onClose }) {
  const [name, setName] = useState(h?.name ?? t('frame.maintenance.homeDefault'));
  const [type, setType] = useState(h?.type ?? 'House');
  const [ownership, setOwnership] = useState(h?.ownership ?? 'Own');
  const [yearBuilt, setYearBuilt] = useState(h?.yearBuilt ? String(h.yearBuilt) : '');
  const [jobs, setJobs] = useState(/** @type {string[]} */ ([]));
  const [placeKey, setPlaceKey] = useState(h?.placeKey ?? '');
  // Where it is comes from My places (Weather), so no street address is ever kept here.
  const places = /** @type {{ key: string, name: string, label: string | null, ref: string | null }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => p.ref);
  const knownPlace = places.some((p) => p.ref === placeKey);
  const reset = () => { setName(t('frame.maintenance.homeDefault')); setYearBuilt(''); setJobs([]); setPlaceKey(''); };
  const save = () => {
    const v = { name, type, ownership, yearBuilt: yearBuilt ? Number(yearBuilt) : null, placeKey: placeKey || null };
    if (h) library.change(home.editHome(h.key, v));
    else library.change(home.addHome({ ...v, jobs }, Date.now()).changes);
    say(t(h ? 'frame.maintenance.homeSaved' : 'frame.maintenance.homeAdded', { name: name.trim() || t('frame.maintenance.homeDefault') }));
    onClose();
  };
  const starters = home.STARTER_JOBS.filter((j) => ownership !== 'Rent' || j.rent);
  return (
    <FormSheet open={open} onClose={onClose} id="fr-homeform" title={t(h ? 'frame.maintenance.homeDetails' : 'frame.maintenance.addHome')} onSubmit={save} onClear={reset}
      submit={t(h ? 'frame.maintenance.save' : 'frame.maintenance.addIt')} canSubmit={!!name.trim()}>
      <Field label={t('frame.maintenance.homeName')}><input class="fr-input" type="text" value={name} maxLength={100} required autoComplete="off" onInput={(e) => setName(val(e))} /></Field>
      <Field label={t('frame.maintenance.homeType')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{home.HOME_TYPES.map((x) => <option key={x} value={x}>{t(`frame.maintenance.htype.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.maintenance.ownership')}>
        <select class="fr-select" value={ownership} onChange={(e) => setOwnership(val(e))}>{home.OWNERSHIP.map((x) => <option key={x} value={x}>{t(`frame.maintenance.own.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.maintenance.yearBuilt')}><input class="fr-input" type="number" inputMode="numeric" min="1600" max="2100" value={yearBuilt} onInput={(e) => setYearBuilt(val(e))} /></Field>
      <Field label={t('frame.maintenance.where')} hint={t(places.length ? 'frame.maintenance.whereHelp' : 'frame.maintenance.whereNone')}>
        <select class="fr-select" value={placeKey} onChange={(e) => setPlaceKey(val(e))}>
          <option value="">{t('frame.maintenance.whereNotSet')}</option>
          {places.map((p) => <option key={p.key} value={p.ref ?? ''}>{p.label ? `${p.name} (${p.label})` : p.name}</option>)}
          {placeKey && !knownPlace && <option value={placeKey}>{t('frame.maintenance.whereKept')}</option>}
        </select>
      </Field>
      {!h && (
        <fieldset class="fr-vehicles__starters">
          <legend>{t('frame.maintenance.starters')}</legend>
          {starters.map((j) => (
            <label key={j.name} class="fr-check"><input type="checkbox" checked={jobs.includes(j.name)} onChange={(e) => setJobs(checked(e) ? [...jobs, j.name] : jobs.filter((x) => x !== j.name))} />
              {' '}{t(`frame.maintenance.starter.${j.name}`)}, {every(j.days).toLowerCase()}</label>
          ))}
          <p class="fr-hint">{t('frame.maintenance.startersHelp')}</p>
        </fieldset>
      )}
    </FormSheet>
  );
}

/** @param {{ open: boolean, homes: Home[], appliances: Appliance[], job: Job | null, onClose: () => void }} props */
function JobForm({ open, homes, appliances, job, onClose }) {
  const [homeKey, setHomeKey] = useState(job?.homeKey ?? homes[0].key);
  const [name, setName] = useState(job?.name ?? '');
  const [days, setDays] = useState(String(job?.days ?? 90));
  const [next, setNext] = useState(job?.nextDate ?? '');
  const [applianceKey, setApplianceKey] = useState(job?.applianceKey ?? '');
  const [instructions, setInstructions] = useState(job?.instructions ?? '');
  const [month, setMonth] = useState(job?.month ? String(job.month) : '');
  const [dueDay, setDueDay] = useState(job?.dueDay ? String(job.dueDay) : '');
  const reset = () => { setName(''); setDays('90'); setNext(''); setApplianceKey(''); setInstructions(''); setMonth(''); setDueDay(''); };
  const yearly = Number(days) >= 365;
  const mine = appliances.filter((a) => a.homeKey === homeKey);
  const save = () => {
    const pinned = yearly && month ? { month: Number(month), dueDay: dueDay ? Number(dueDay) : null } : { month: null, dueDay: null };
    const j = { name, days: Number(days), next: next || null, applianceKey: applianceKey || null, instructions, ...pinned };
    if (job) library.change(home.editJob(job.key, j, today()));
    else library.change(home.addJob({ homeKey, ...j }, Date.now(), today()).changes);
    say(t(job ? 'frame.maintenance.saved' : 'frame.maintenance.added', { name: name.trim() }));
    onClose();
  };
  const options = /** @type {number[]} */ ([...home.INTERVALS]);
  if (!options.includes(Number(days))) options.push(Number(days));
  return (
    <FormSheet open={open} onClose={onClose} id={job ? `fr-job-${job.key}` : 'fr-jobform'} title={job ? t('frame.maintenance.changeTitle', { name: job.name }) : t('frame.maintenance.addJob')}
      onSubmit={save} onClear={reset} submit={t(job ? 'frame.maintenance.save' : 'frame.maintenance.addIt')} canSubmit={!!name.trim()}>
      {!job && <WhichHome homes={homes} value={homeKey} onChange={setHomeKey} />}
      <Field label={t('frame.maintenance.jobName')} wide><input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" placeholder={t('frame.maintenance.jobPlaceholder')} onInput={(e) => setName(val(e))} /></Field>
      <Field label={t('frame.maintenance.howOften')}>
        <select class="fr-select" value={days} onChange={(e) => setDays(val(e))}>{options.map((n) => <option key={n} value={String(n)}>{every(n)}</option>)}</select>
      </Field>
      {yearly && (
        <Field label={t('frame.maintenance.timeOfYear')} hint={t('frame.maintenance.timeOfYearHelp')}>
          <span class="fr-maint__when">
            <select class="fr-select" value={month} aria-label={t('frame.maintenance.month')} onChange={(e) => setMonth(val(e))}>
              <option value="">{t('frame.maintenance.anyTime')}</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1)}>{monthName(i + 1)}</option>)}
            </select>
            {month && <input class="fr-input" type="number" inputMode="numeric" min="1" max="31" value={dueDay} aria-label={t('frame.maintenance.day')} placeholder="1" onInput={(e) => setDueDay(val(e))} />}
          </span>
        </Field>
      )}
      <Field label={t('frame.maintenance.nextDue')} hint={t('frame.maintenance.nextDueHelp')}><input class="fr-input" type="date" value={next} onInput={(e) => setNext(val(e))} /></Field>
      {mine.length > 0 && (
        <Field label={t('frame.maintenance.appliance')}>
          <select class="fr-select" value={applianceKey} onChange={(e) => setApplianceKey(val(e))}>
            <option value="">{t('frame.maintenance.noAppliance')}</option>
            {mine.map((a) => <option key={a.key} value={a.key}>{t(`frame.maintenance.atype.${a.type}`)}{a.model ? ` (${a.model})` : ''}</option>)}
          </select>
        </Field>
      )}
      <Field label={t('frame.maintenance.instructions')} wide><input class="fr-input" type="text" value={instructions} maxLength={2000} autoComplete="off" placeholder={t('frame.maintenance.instructionsPlaceholder')} onInput={(e) => setInstructions(val(e))} /></Field>
    </FormSheet>
  );
}

/** Work done, with when, who and what it cost. @param {{ open: boolean, homes: Home[], appliances: Appliance[], job: Job | null, onClose: () => void }} props */
function WorkForm({ open, homes, appliances, job, onClose }) {
  const orgs = /** @type {{ key: string, name: string }[]} */ (useQuery('career.orgs').result.value ?? []);
  const [homeKey, setHomeKey] = useState(job?.homeKey ?? homes[0].key);
  const [description, setDescription] = useState(job?.name ?? '');
  const [date, setDate] = useState(today());
  const [pro, setPro] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [applianceKey, setApplianceKey] = useState(job?.applianceKey ?? '');
  const reset = () => { setDescription(job?.name ?? ''); setDate(today()); setPro(''); setCost(''); setNotes(''); };
  const mine = appliances.filter((a) => a.homeKey === homeKey);
  const save = () => {
    const r = home.logWork({
      homeKey, description, date, job: job ? jobRef(job) : null, applianceKey: applianceKey || null,
      pro: pro.trim() ? { name: pro, exists: orgs.some((o) => o.key === home.orgKey(pro)) } : null, cost: cost ? Number(cost) : null, notes,
    }, Date.now());
    library.change(r.changes);
    say(t('frame.maintenance.logged', { name: description.trim() }), () => library.change(r.undo), t('frame.undo'));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-workform" title={job ? t('frame.maintenance.logTitle', { name: job.name }) : t('frame.maintenance.logWork')}
      onSubmit={save} onClear={reset} submit={t('frame.maintenance.logIt')} canSubmit={!!description.trim() && /^\d{4}-\d{2}-\d{2}$/.test(date)}>
      {!job && <WhichHome homes={homes} value={homeKey} onChange={setHomeKey} />}
      {!job && <Field label={t('frame.maintenance.whatDone')} wide><input class="fr-input" type="text" value={description} maxLength={500} required autoComplete="off" placeholder={t('frame.maintenance.whatPlaceholder')} onInput={(e) => setDescription(val(e))} /></Field>}
      <Field label={t('frame.maintenance.when')}><input class="fr-input" type="date" value={date} max={today()} required onInput={(e) => setDate(val(e))} /></Field>
      <Field label={t('frame.maintenance.pro')} hint={t('frame.maintenance.proHelp')}>
        <input class="fr-input" type="text" value={pro} maxLength={200} autoComplete="off" list="fr-pros" onInput={(e) => setPro(val(e))} />
        <datalist id="fr-pros">{orgs.map((o) => <option key={o.key} value={o.name} />)}</datalist>
      </Field>
      <Field label={t('frame.maintenance.cost')}><input class="fr-input" type="number" inputMode="decimal" min="0" step="0.01" value={cost} onInput={(e) => setCost(val(e))} /></Field>
      {!job && mine.length > 0 && (
        <Field label={t('frame.maintenance.appliance')}>
          <select class="fr-select" value={applianceKey} onChange={(e) => setApplianceKey(val(e))}>
            <option value="">{t('frame.maintenance.noAppliance')}</option>
            {mine.map((a) => <option key={a.key} value={a.key}>{t(`frame.maintenance.atype.${a.type}`)}</option>)}
          </select>
        </Field>
      )}
      <Field label={t('frame.maintenance.notes')} wide><input class="fr-input" type="text" value={notes} maxLength={2000} autoComplete="off" onInput={(e) => setNotes(val(e))} /></Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, homes: Home[], a: Appliance | null, onClose: () => void }} props */
function ApplianceForm({ open, homes, a, onClose }) {
  const [homeKey, setHomeKey] = useState(a?.homeKey ?? homes[0].key);
  const [type, setType] = useState(a?.type ?? 'HVAC');
  const [model, setModel] = useState(a?.model ?? '');
  const [installed, setInstalled] = useState(a?.installed ?? '');
  const [filter, setFilter] = useState(a?.filter ?? '');
  const [manual, setManual] = useState(a?.manual ?? '');
  const [notes, setNotes] = useState(a?.notes ?? '');
  const reset = () => { setModel(''); setInstalled(''); setFilter(''); setManual(''); setNotes(''); };
  const save = () => {
    const v = { homeKey, type, model, installed: installed || null, filter, manual, notes };
    if (a) library.change(home.editAppliance(a.key, v));
    else library.change(home.addAppliance(v, Date.now()).changes);
    say(t(a ? 'frame.maintenance.saved' : 'frame.maintenance.added', { name: t(`frame.maintenance.atype.${type}`) }));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={a ? `fr-appl-${a.key}` : 'fr-applform'} title={a ? t('frame.maintenance.changeTitle', { name: t(`frame.maintenance.atype.${a.type}`) }) : t('frame.maintenance.addAppliance')}
      onSubmit={save} onClear={reset} submit={t(a ? 'frame.maintenance.save' : 'frame.maintenance.addIt')} canSubmit>
      {!a && <WhichHome homes={homes} value={homeKey} onChange={setHomeKey} />}
      <Field label={t('frame.maintenance.applianceType')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{home.APPLIANCE_TYPES.map((x) => <option key={x} value={x}>{t(`frame.maintenance.atype.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.maintenance.model')}><input class="fr-input" type="text" value={model} maxLength={100} autoComplete="off" onInput={(e) => setModel(val(e))} /></Field>
      <Field label={t('frame.maintenance.installedLabel')} hint={t('frame.maintenance.installedHelp')}><input class="fr-input" type="text" value={installed} maxLength={10} autoComplete="off" placeholder="2019-05" onInput={(e) => setInstalled(val(e))} /></Field>
      <Field label={t('frame.maintenance.filter')} hint={t('frame.maintenance.filterHelp')}><input class="fr-input" type="text" value={filter} maxLength={40} autoComplete="off" placeholder="16x25x1" onInput={(e) => setFilter(val(e))} /></Field>
      <Field label={t('frame.maintenance.manualLabel')} wide><input class="fr-input" type="url" value={manual} placeholder="https://" onInput={(e) => setManual(val(e))} /></Field>
      <Field label={t('frame.maintenance.notes')} wide><input class="fr-input" type="text" value={notes} maxLength={2000} autoComplete="off" onInput={(e) => setNotes(val(e))} /></Field>
    </FormSheet>
  );
}
