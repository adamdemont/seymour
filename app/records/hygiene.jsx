// Hygiene (Health; Round 3, December 17, Adam’s notes): care routines with Done today, the
// products you use with when to replace them, and grooming visits (CareRoutines, CareProducts,
// GroomingVisits: Seymour’s own until commons has them).

import { t } from '@core/catalog.js';
import { RecordsScreen, day, moment, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Is it a cosmetic, a drug or both? (FDA)', url: 'https://www.fda.gov/cosmetics', about: 'Cosmetic safety, recalls and how to report a bad reaction.' },
  { name: 'Skin care tips (American Academy of Dermatology)', url: 'https://www.aad.org/public/everyday-care', about: 'Everyday skin, hair and nail care from dermatologists.' },
  { name: 'Mouth health (American Dental Association)', url: 'https://www.mouthhealthy.org/', about: 'Brushing, flossing and when to replace a toothbrush.' },
  { name: 'Handwashing (CDC)', url: 'https://www.cdc.gov/clean-hands/about/index.html', about: 'When and how to wash your hands.' },
  { name: 'Cosmetics recalls (FDA)', url: 'https://www.fda.gov/cosmetics/cosmetics-recalls-alerts', about: 'Recalled cosmetics and care products.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

/** @type {RecordModule} */
export const HYGIENE = {
  id: 'hygiene', group: 'health', icon: 'sparkles', picks: [],
  sub: (all) => (all.routines.length ? t('frame.hygiene.sub', { n: all.routines.length }) : t('frame.hygiene.subEmpty')),
  tabs: [
    {
      id: 'routines', table: 'CareRoutines', query: 'hygiene.routines', icon: 'sparkles',
      fields: [{ col: 'Name', hint: true }, { col: 'Schedule', words: true }, { col: 'Steps', hint: true, wide: true, table: false }, { col: 'LastDoneDate' }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ Schedule: 'Morning' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Schedule ? t(`frame.hygiene.o.Schedule.${r.Schedule}`) : null), (r.LastDoneDate ? t('frame.hygiene.m.LastDoneDate', { v: day(r.LastDoneDate) }) : null)],
      text: (r) => r.Steps,
      actions: [{
        id: 'doneToday', icon: 'done', label: 'frame.hygiene.act.doneToday', when: (r) => r.LastDoneDate !== today(),
        run: (r) => [{ o: 'set', t: 'CareRoutines', k: r.key, v: { LastDoneDate: today() } }],
        said: (r) => t('frame.hygiene.act.doneTodaySaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'CareRoutines', k: r.key, v: { LastDoneDate: r.LastDoneDate } }],
      }],
    },
    {
      id: 'products', table: 'CareProducts', query: 'hygiene.products', icon: 'bath',
      fields: [{ col: 'Name', as: 'CareProductsName' }, { col: 'ProductType', words: true }, { col: 'BrandName' }, { col: 'OpenedDate' }, { col: 'ReplaceDate', hint: true }, { col: 'Price' }, { col: 'StoreName' }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ ProductType: 'Skin Care' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.ProductType ? t(`frame.hygiene.o.ProductType.${r.ProductType}`) : null), r.BrandName, (r.ReplaceDate ? t('frame.hygiene.m.ReplaceDate', { v: day(r.ReplaceDate) }) : null), (r.Price != null ? dollars(r.Price) : null), r.StoreName],
      text: (r) => r.Notes,
      actions: [{
        id: 'opened', icon: 'repeat', label: 'frame.hygiene.act.opened', when: (r) => true,
        run: (r) => [{ o: 'set', t: 'CareProducts', k: r.key, v: { OpenedDate: today() } }],
        said: (r) => t('frame.hygiene.act.openedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'CareProducts', k: r.key, v: { OpenedDate: r.OpenedDate } }],
      }],
    },
    {
      id: 'visits', table: 'GroomingVisits', query: 'hygiene.visits', icon: 'scissors',
      fields: [{ col: 'VisitType', words: true }, { col: 'PlaceName', hint: true }, { col: 'VisitAt' }, { col: 'Cost' }, { col: 'Tip' }, { col: 'RepeatEveryWeeks', hint: true }, { col: 'Notes', as: 'GroomingVisitsNotes', hint: true, wide: true, table: false }],
      defaults: () => ({ VisitType: 'Haircut' }),
      title: (r) => (r.VisitType ? t(`frame.hygiene.o.VisitType.${r.VisitType}`) : ''),
      meta: (r) => [r.PlaceName, (r.VisitAt ? moment(r.VisitAt) : null), (r.Cost != null ? dollars(r.Cost) : null), (r.Tip != null ? dollars(r.Tip) : null), (r.RepeatEveryWeeks ? t('frame.hygiene.m.RepeatEveryWeeks', { v: r.RepeatEveryWeeks }) : null)],
      text: (r) => r.Notes,
    },
    {
      id: 'help', table: 'CareRoutines', query: 'hygiene.routines', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function HygieneScreen() {
  useWords('hygiene');
  return <RecordsScreen m={HYGIENE} />;
}
