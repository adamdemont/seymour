// Schools (Education; modules redesign, December 15; prototype "Schools"): the schools you
// went to and what you earned at each, on commons PersonEducation and Organizations. Each
// reads "School (Location)"; Résumé's Copy as text includes them. A school's news and events
// come once following an organization's feeds lands in the spine (Follow anything).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as career from '@db/v2/store-career.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { PlaceField } from '../PlaceField.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { span, when } from '../partial-dates.js';

/** @typedef {{ key: string, school: string, website: string | null, credential: string, start: string | null, end: string | null, expected: string | null, honors: string | null, about: string | null, location: string | null, placeKey: string | null, arrangement: string | null }} School */

const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
/** "University of South Florida (Tampa, FL)". @param {Pick<School, 'school' | 'location'>} s */
export const schoolName = (s) => `${s.school}${s.location ? ` (${s.location})` : ''}`;
/** When: "2013 to 2017", or "expected May 2027" while you're there. @param {School} s */
const years = (s) => (s.end || !s.expected ? span(s.start, s.end) : [s.start ? when(s.start) : '', t('frame.schools.expected', { date: when(s.expected) })].filter(Boolean).join(' · '));

export function SchoolsScreen() {
  const ready = useWords('schools');
  const rows = /** @type {School[] | null} */ (useQuery('career.schools').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(/** @type {School | null} */ (null));
  if (!ready || rows === null) return <div class="fr-screen fr-resume fr-g-education" />;
  return (
    <div class="fr-screen fr-resume fr-g-education">
      <ScreenHead title={t('frame.section.schools')} sub={t('frame.schools.sub')}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.schools.add')}</button>} />
      <ModuleTabs base="/schools" module="schools" label={t('frame.section.schools')} current="schools" tabs={[{ id: 'schools', label: t('frame.schools.tab'), n: rows.length }]} />
      <SchoolForm key={editing?.key ?? 'new'} open={adding || !!editing} entry={editing} onClose={() => { setAdding(false); setEditing(null); }} />
      {rows.length ? (
        <ul class="fr-resume__list">
          {rows.map((s) => (
            <li key={s.key} class="fr-resume__row">
              <div>
                <div class="fr-resume__name">{schoolName(s)}</div>
                <div class="fr-resume__meta">{[s.credential, years(s), s.honors].filter(Boolean).join(' · ')}</div>
                {s.about && <p class="fr-resume__about">{s.about}</p>}
                {s.website && <a class="fr-resume__meta" href={s.website} target="_blank" rel="noopener noreferrer">{t('frame.schools.site')}<Icon name="ext" /></a>}
              </div>
              <div class="fr-resume__acts">
                <button type="button" class="fr-btn" onClick={() => setEditing(s)}><Icon name="edit" />{t('frame.schools.edit')}</button>
                <ConfirmButton icon="trash" label={t('frame.schools.remove')} confirm={t('frame.schools.removeConfirm')} onConfirm={() => {
                  library.change(career.trashRow('PersonEducation', s.key, Date.now()));
                  say(t('frame.schools.removed', { name: schoolName(s) }), () => restoreRow('PersonEducation', s.key), t('frame.undo'));
                }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty title={t('frame.schools.empty.title')} text={t('frame.schools.empty.text')} />}
    </div>
  );
}

/** @param {{ open: boolean, entry: School | null, onClose: () => void }} props */
function SchoolForm({ open, entry, onClose }) {
  const orgs = /** @type {{ key: string, name: string }[]} */ (useQuery('career.orgs').result.value ?? []);
  const [school, setSchool] = useState(entry?.school ?? '');
  const [credential, setCredential] = useState(entry?.credential ?? '');
  const [location, setLocation] = useState(entry?.location ?? '');
  const [placeKey, setPlaceKey] = useState(entry?.placeKey ?? null);
  const [arrangement, setArrangement] = useState(entry?.arrangement ?? '');
  const [start, setStart] = useState(entry?.start?.slice(0, 7) ?? '');
  const [end, setEnd] = useState(entry?.end?.slice(0, 7) ?? '');
  const [expected, setExpected] = useState(entry?.expected?.slice(0, 7) ?? '');
  const [honors, setHonors] = useState(entry?.honors ?? '');
  const [website, setWebsite] = useState('');
  const reset = () => { setSchool(''); setCredential(''); setLocation(''); setPlaceKey(null); setArrangement(''); setStart(''); setEnd(''); setExpected(''); setHonors(''); setWebsite(''); };
  const save = () => {
    const exists = orgs.some((o) => o.key === career.orgKey(school));
    const e = { school: { name: school, exists, website }, credential, location, placeKey, arrangement: arrangement || null, start: start || null, end: end || null, expected: end ? null : expected || null, honors, about: entry?.about ?? null };
    const now = Date.now();
    library.change(entry ? career.editEducation(entry.key, e, now) : career.addEducation(e, now).changes);
    say(t(entry ? 'frame.schools.saved' : 'frame.schools.added', { name: schoolName({ school: school.trim(), location: location.trim() || (arrangement === 'Remote' ? 'Online' : '') }) }));
    if (!entry) reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-schoolform" title={t(entry ? 'frame.schools.editTitle' : 'frame.schools.add')} onSubmit={save} onClear={reset}
      submit={t(entry ? 'frame.schools.save' : 'frame.schools.addIt')} canSubmit={!!school.trim() && !!credential.trim()}>
      <Field label={t('frame.schools.school')} wide>
        <input class="fr-input" type="text" value={school} maxLength={200} required autoComplete="off" list="fr-schools" placeholder={t('frame.schools.schoolPlaceholder')} onInput={(e) => setSchool(val(e))} />
        <datalist id="fr-schools">{orgs.map((o) => <option key={o.key} value={o.name} />)}</datalist>
      </Field>
      <Field label={t('frame.schools.credential')} wide>
        <input class="fr-input" type="text" value={credential} maxLength={200} required autoComplete="off" placeholder={t('frame.schools.credentialPlaceholder')} onInput={(e) => setCredential(val(e))} />
      </Field>
      <Field label={t('frame.schools.arrangement')}>
        <select class="fr-select" value={arrangement} onChange={(e) => setArrangement(val(e))}>
          <option value="">{t('frame.schools.arrangementNone')}</option>
          {career.WORK_ARRANGEMENTS.map((x) => <option key={x} value={x}>{t(`frame.schools.arrangements.${x}`)}</option>)}
        </select>
      </Field>
      <PlaceField id="fr-school-where" label={t('frame.schools.location')} value={location} placeKey={placeKey} onChange={(l, k) => { setLocation(l); setPlaceKey(k); }} />
      <Field label={t('frame.schools.start')}><input class="fr-input" type="month" value={start} onInput={(e) => setStart(val(e))} /></Field>
      <Field label={t('frame.schools.end')} hint={t('frame.schools.endHelp')}><input class="fr-input" type="month" value={end} onInput={(e) => setEnd(val(e))} /></Field>
      {!end && <Field label={t('frame.schools.expectedLabel')}><input class="fr-input" type="month" value={expected} onInput={(e) => setExpected(val(e))} /></Field>}
      <Field label={t('frame.schools.honors')}><input class="fr-input" type="text" value={honors} maxLength={200} autoComplete="off" placeholder={t('frame.schools.honorsPlaceholder')} onInput={(e) => setHonors(val(e))} /></Field>
      {!entry && <Field label={t('frame.schools.website')} wide><input class="fr-input" type="url" value={website} placeholder="https://" onInput={(e) => setWebsite(val(e))} /></Field>}
    </FormSheet>
  );
}
