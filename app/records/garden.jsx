// Garden (Home; modules redesign, December 16; prototype "Garden"): what you grow and when it
// needs care, on commons Gardens, PlantSpecies, Plantings, PlantCareSchedules and PlantCareLogs.
// A garden and a species are made by typing their names on a plant, so there's no setup step.
// "Done" on a care job logs it and moves its next date on by its interval. Nothing is looked up
// or guessed: a species knows only what you've written on it.

import { t } from '@core/catalog.js';
import { daysBetween, addDays, today } from '@db/v2/records.js';
import { RecordsScreen, day, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { findZone } from '../hardiness.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

const SOON = 2;
const ENDED = ['Done', 'Died'];

/** Whether a care date is past, today, in the next two days or later. @param {string | null} due @param {string} now */
export function careState(due, now) {
  if (!due) return null;
  const d = daysBetween(now, due);
  return d < 0 ? 'overdue' : d === 0 ? 'today' : d <= SOON ? 'soon' : 'later';
}

/** A care date as a badge. @param {string | null} due @param {string} now */
const careBadge = (due, now) => {
  const s = careState(due, now);
  if (s === 'overdue') return { text: t('frame.garden.overdue', { date: day(due) }), tone: /** @type {const} */ ('bad') };
  if (s === 'today') return { text: t('frame.garden.today'), tone: /** @type {const} */ ('warn') };
  if (s === 'soon') return { text: t('frame.garden.dueOn', { date: day(due) }), tone: /** @type {const} */ ('going') };
  return null;
};
/** Whether a care date is today or past. @param {string | null} due */
const isDue = (due) => ['overdue', 'today'].includes(careState(due, today()) ?? '');

/** @param {string | null} due @returns {'bad' | 'warn' | null} */
const careTone = (due) => {
  const s = careState(due, today());
  return s === 'overdue' ? 'bad' : s === 'today' ? 'warn' : null;
};

/**
 * A plant's name: its nickname, else its species and variety. Just added, its species is the
 * name typed for it.
 * @param {any} r @param {{ [col: string]: string }} [typed]
 */
export const plantName = (r, typed) => {
  const kind = r.CommonName ?? typed?.PlantSpeciesID ?? '';
  return r.Nickname ? `${r.Nickname} (${kind})` : [kind, r.Variety].filter(Boolean).join(', ');
};

/**
 * When a plant should be ready: the date you wrote, else its planting day plus the species' days
 * to maturity (shown as "about"), else nothing.
 * @param {any} r @returns {{ date: string, about: boolean } | null}
 */
export function readyOn(r) {
  if (r.ExpectedHarvestDate) return { date: r.ExpectedHarvestDate, about: false };
  if (r.DaysToMaturity && /^\d{4}-\d{2}-\d{2}$/.test(r.PlantedDate ?? '')) return { date: addDays(r.PlantedDate, r.DaysToMaturity), about: true };
  return null;
}

/** The key of a care job done on a day: the same on every device for the same job and day. @param {string} key @param {string} on */
const doneKey = (key, on) => `${key}@${on}`;

/** @type {RecordModule} */
export const GARDEN = {
  id: 'garden', group: 'nature', icon: 'sprout', picks: ['garden.gardenNames', 'garden.speciesNames', 'garden.plantNames'],
  sub: (all) => {
    if (!all.plants.length) return t('frame.garden.subEmpty');
    const growing = all.plants.filter((p) => !ENDED.includes(p.Status)).length;
    const due = all.care.filter((c) => isDue(c.NextDueDate)).length;
    return t(due ? 'frame.garden.subDue' : 'frame.garden.sub', { plants: t('frame.garden.nPlants', { n: growing }), n: due });
  },
  tabs: [
    {
      id: 'plants', table: 'Plantings', query: 'garden.plants', icon: 'sprout',
      fields: [
        { col: 'PlantSpeciesID', pick: 'garden.speciesNames', hint: true, addOnly: true, create: { table: 'PlantSpecies', col: 'CommonName', prefix: 'species' } },
        { col: 'Variety', hint: true }, { col: 'Nickname', hint: true },
        { col: 'GardenID', pick: 'garden.gardenNames', hint: true, addOnly: true, create: { table: 'Gardens', col: 'Name', prefix: 'garden' } },
        { col: 'Quantity' }, { col: 'StartMethod', words: true }, { col: 'PlantedDate' }, { col: 'ExpectedHarvestDate', hint: true }, { col: 'Status', words: true },
      ],
      defaults: (rows, picks) => {
        const gardens = picks['garden.gardenNames'] ?? [];
        const garden = gardens.length === 1 ? gardens[0].name : gardens.length ? rows.slice(-1)[0]?.GardenName ?? null : t('frame.garden.myGarden');
        return { GardenID: garden, Quantity: 1, Status: 'Growing', PlantedDate: today() };
      },
      title: plantName,
      badges: (r) => [
        r.Status !== 'Growing' ? { text: t(`frame.garden.o.Status.${r.Status}`), tone: r.Status === 'Harvesting' ? /** @type {const} */ ('ok') : undefined } : null,
        !ENDED.includes(r.Status) && careBadge(r.NextCareDate, today()),
        r.IsToxicToPets === 1 && { text: t('frame.garden.toxic'), tone: /** @type {const} */ ('bad') },
      ],
      tone: (r) => (ENDED.includes(r.Status) ? null : careTone(r.NextCareDate)),
      meta: (r) => {
        const ready = ENDED.includes(r.Status) ? null : readyOn(r);
        return [
          r.GardenName,
          r.Quantity > 1 ? t('frame.garden.quantity', { n: r.Quantity }) : null,
          r.PlantedDate ? t(r.StartMethod ? `frame.garden.started.${r.StartMethod}` : 'frame.garden.planted', { date: day(r.PlantedDate) }) : null,
          ready ? t(ready.about ? 'frame.garden.readyAbout' : 'frame.garden.ready', { date: day(ready.date) }) : null,
          !ENDED.includes(r.Status) && r.NextCareDate && careState(r.NextCareDate, today()) === 'later' ? t('frame.garden.nextCare', { date: day(r.NextCareDate) }) : null,
        ];
      },
      sort: (a, b) => Number(ENDED.includes(a.Status)) - Number(ENDED.includes(b.Status)),
      stats: (rows, all) => {
        const growing = rows.filter((p) => !ENDED.includes(p.Status));
        const due = all.care.filter((c) => isDue(c.NextDueDate));
        const next = growing.map((p) => ({ p, ready: readyOn(p) })).filter((x) => x.ready && x.ready.date >= today()).sort((a, b) => (a.ready?.date ?? '').localeCompare(b.ready?.date ?? ''))[0];
        return [
          { label: t('frame.garden.stat.growing'), value: growing.reduce((n, p) => n + (p.Quantity ?? 1), 0) },
          { label: t('frame.garden.stat.care'), value: due.length, bad: due.some((c) => careState(c.NextDueDate, today()) === 'overdue'), note: due.map((c) => c.PlantName).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3).join(', ') || undefined },
          { label: t('frame.garden.stat.ready'), value: next?.ready ? day(next.ready.date) : t('frame.garden.stat.none'), note: next ? plantName(next.p) : undefined },
        ];
      },
    },
    {
      id: 'care', table: 'PlantCareSchedules', query: 'garden.care', icon: 'droplet',
      fields: [{ col: 'PlantingID', pick: 'garden.plantNames' }, { col: 'CareType', words: true }, { col: 'IntervalDays', hint: true }, { col: 'NextDueDate' }],
      defaults: () => ({ CareType: 'Water', IntervalDays: 7, NextDueDate: today() }),
      title: (r, typed) => [t(`frame.garden.o.CareType.${r.CareType}`), r.PlantName ?? typed?.PlantingID].filter(Boolean).join(', '),
      badges: (r) => [careBadge(r.NextDueDate, today())],
      tone: (r) => careTone(r.NextDueDate),
      meta: (r) => [
        r.GardenName,
        t('frame.garden.every', { n: r.IntervalDays }),
        r.NextDueDate && careState(r.NextDueDate, today()) === 'later' ? t('frame.garden.next', { date: day(r.NextDueDate) }) : null,
        r.LastDoneAt ? t('frame.garden.last', { when: moment(r.LastDoneAt) }) : null,
      ],
      actions: [{
        id: 'done', icon: 'done', label: 'frame.garden.doneToday', primary: true, when: (r) => !r.NextDueDate || careState(r.NextDueDate, today()) !== 'later',
        run: (r) => {
          const now = today();
          return [
            { o: 'set', t: 'PlantCareSchedules', k: r.key, v: { NextDueDate: addDays(now, r.IntervalDays) } },
            { o: 'put', t: 'PlantCareLogs', k: doneKey(r.key, now), v: { PlantingID: r.PlantingID, CareType: r.CareType, DoneAt: Date.now(), TrashedAt: null, CreatedAt: Date.now() } },
            // Out of the Trash if it was undone earlier today (a put keeps a set's TrashedAt).
            { o: 'set', t: 'PlantCareLogs', k: doneKey(r.key, now), v: { TrashedAt: null } },
          ];
        },
        said: (r) => t('frame.garden.doneSaid', { what: t(`frame.garden.o.CareType.${r.CareType}`), plant: r.PlantName, date: day(addDays(today(), r.IntervalDays)) }),
        undo: (r) => [
          { o: 'set', t: 'PlantCareSchedules', k: r.key, v: { NextDueDate: r.NextDueDate } },
          // To the Trash, not deleted: a deleted key can never be used again (sync/merge.js).
          { o: 'set', t: 'PlantCareLogs', k: doneKey(r.key, today()), v: { TrashedAt: Date.now() } },
        ],
      }],
    },
    {
      id: 'history', table: 'PlantCareLogs', query: 'garden.log', icon: 'history',
      fields: [{ col: 'PlantingID', pick: 'garden.plantNames' }, { col: 'CareType', words: true }, { col: 'DoneAt' }, { col: 'Notes', wide: true }, { col: 'PhotoURL', hint: true, table: false }],
      defaults: () => ({ CareType: 'Observation', DoneAt: Date.now() }),
      title: (r, typed) => [t(`frame.garden.o.CareType.${r.CareType}`), r.PlantName ?? typed?.PlantingID].filter(Boolean).join(', '),
      meta: (r) => [moment(r.DoneAt)],
      text: (r) => r.Notes,
    },
    {
      id: 'species', table: 'PlantSpecies', query: 'garden.species', icon: 'flower',
      fields: [{ col: 'CommonName' }, { col: 'ScientificName' }, { col: 'PlantType', words: true }, { col: 'Sunlight', words: true }, { col: 'WaterNeeds', words: true },
        { col: 'HardinessZones', hint: true }, { col: 'DaysToMaturity', hint: true }, { col: 'IsPerennial' }, { col: 'IsToxicToPets', hint: true }, { col: 'Notes', table: false }],
      title: (r) => r.CommonName,
      badges: (r) => [r.IsToxicToPets === 1 && { text: t('frame.garden.toxic'), tone: /** @type {const} */ ('bad') }],
      meta: (r) => [
        r.ScientificName,
        r.PlantType ? t(`frame.garden.o.PlantType.${r.PlantType}`) : null,
        r.IsPerennial === 1 ? t('frame.garden.perennial') : r.IsPerennial === 0 ? t('frame.garden.annual') : null,
        r.Sunlight ? t(`frame.garden.o.Sunlight.${r.Sunlight}`) : null,
        r.WaterNeeds ? t('frame.garden.water', { level: t(`frame.garden.o.WaterNeeds.${r.WaterNeeds}`) }) : null,
        r.HardinessZones ? t('frame.garden.zones', { zones: r.HardinessZones }) : null,
        r.DaysToMaturity ? t('frame.garden.days', { n: r.DaysToMaturity }) : null,
        t('frame.garden.nGrowing', { n: r.Growing }),
      ],
      text: (r) => r.Notes,
    },
    {
      id: 'gardens', table: 'Gardens', query: 'garden.gardens', icon: 'leaf',
      fields: [{ col: 'Name' }, { col: 'GardenType', words: true }, { col: 'HardinessZone', hint: true }, { col: 'Notes', table: false }],
      // A ZIP code typed in the zone's box finds the zone (app/hardiness.js).
      lookup: {
        after: 'HardinessZone', query: (v) => (/^\s*\d{5}\s*$/.test(String(v.HardinessZone ?? '')) ? String(v.HardinessZone).trim() : ''),
        find: (zip, signal) => findZone(zip, signal, (range) => (range ? t('frame.garden.zoneRange', { range }) : t('frame.garden.zoneFor', { zip }))),
      },
      title: (r) => r.Name,
      meta: (r) => [r.GardenType ? t(`frame.garden.o.GardenType.${r.GardenType}`) : null, r.HardinessZone ? t('frame.garden.zone', { zone: r.HardinessZone }) : null, t('frame.garden.nGrowing', { n: r.Growing })],
      text: (r) => r.Notes,
    },
  ],
};

export function GardenScreen() {
  useWords('garden');
  return <RecordsScreen m={GARDEN} />;
}
