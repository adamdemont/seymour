// Schools (Education; modules redesign, December 15; on the records screen December 16, from
// commons 1.24.0 and Adam's education workbook): each school you went to, the credential you
// earned or are working toward, your major and minor (CIP fields of study, app/subjects.js),
// GPA, honors and the résumés it belongs on. News and Events show what the feeds you follow on
// each school's own site bring (Follow opens Add with the site).

import { useEffect } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { orgKey } from '@db/v2/store-career.js';
import { useQuery } from '../library.js';
import { RecordsScreen, createdKey } from '../RecordsScreen.jsx';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { href } from '../router.js';
import { addOpen } from '../add-open.js';
import { span, when } from '../partial-dates.js';
import { onResumes } from './career.js';
import { loadSubjects, subjectOf, findSubjects, subjectWords } from '../subjects.js';

/** @typedef {import('@db/v2/store.js').Change} Change */

const json = (/** @type {unknown} */ s) => { try { const v = JSON.parse(String(s ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
const https = (/** @type {unknown} */ u) => (u && !/^https?:\/\//i.test(String(u)) ? `https://${String(u).trim()}` : u ? String(u).replace(/^http:/i, 'https:') : null);
const ORG = { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey, extra: { OrganizationType: 'School' } };
const RESUMES = { col: 'Resumes', pick: 'resume.names', virtual: /** @type {const} */ ({ type: 'multi' }), hint: true };
/** Subjects as you type: CIP fields of study. @param {string} s */
const suggest = (s) => findSubjects(s).map((x) => ({ value: subjectWords(x), label: x.family }));

/** A website's host without www: "usf.edu". @param {string | null} url */
export function hostOf(url) {
  try { return url ? new URL(url).hostname.toLowerCase().replace(/^www\./, '') : null; } catch { return null; }
}

/**
 * The subject a field names, and its row's values when it's new: a CIP subject keyed by its code
 * (subject:11.0701), or a name the list doesn't have keyed by itself.
 * @param {unknown} typed @returns {{ key: string, values: { Code: string | null, Name: string } } | null}
 */
export function subjectRow(typed) {
  const s = String(typed ?? '').trim().replace(/\s+/g, ' ').slice(0, 200);
  if (!s) return null;
  const x = subjectOf(s);
  if (x) return { key: `subject:${x.code}`, values: { Code: x.code, Name: x.name } };
  // "Name (11.0701)" names its code even before the list has loaded.
  const coded = /^(.+?)\s*\((\d{2}\.\d{4})\)$/.exec(s);
  return coded ? { key: `subject:${coded[2]}`, values: { Code: coded[2], Name: coded[1] } } : { key: createdKey('subject', s), values: { Code: null, Name: s } };
}

/**
 * A school entry's major or minor kept in step with its form: the subject picked is linked (its
 * row made if new), the one it replaces goes to the Trash.
 * @param {string} entry @param {'Major' | 'Minor'} type @param {unknown} typed @param {string | null} was @param {{ key: string }[]} have @param {number} at
 */
export function subjectLinks(entry, type, typed, was, have, at) {
  const now = subjectRow(typed);
  /** @type {Change[]} */ const out = [];
  if (now?.key === was) return out;
  if (now) {
    if (!have.some((p) => p.key === now.key)) out.push({ o: 'put', t: 'Subjects', k: now.key, v: { ...now.values, CreatedAt: at } }, { o: 'set', t: 'Subjects', k: now.key, v: { TrashedAt: null } });
    out.push({ o: 'put', t: 'PersonEducationSubjects', k: `${entry}>${now.key}>${type}`, v: { PersonEducationID: entry, SubjectID: now.key, SubjectType: type, CreatedAt: at } },
      { o: 'set', t: 'PersonEducationSubjects', k: `${entry}>${now.key}>${type}`, v: { TrashedAt: null } });
  }
  if (was) out.push({ o: 'set', t: 'PersonEducationSubjects', k: `${entry}>${was}>${type}`, v: { TrashedAt: at } });
  return out;
}

/** A subject as its field shows it: "Computer Science (11.0701)" for a CIP subject, so saving it again finds the same one. @param {string | null} name @param {string | null} key */
export const subjectField = (name, key) => { const code = /^subject:(\d\d\.\d{4})$/.exec(key ?? '')?.[1]; return name && code ? `${name} (${code})` : name; };

/** "University of South Florida (Tampa, FL)". @param {{ School: string, Location?: string | null }} s */
export const schoolName = (s) => `${s.School}${s.Location ? ` (${s.Location})` : ''}`;
/** When: "2013 to 2017", or "expected May 2027" while you're there. @param {any} s */
const years = (s) => (s.EndDate || !s.ExpectedEndDate ? span(s.StartDate, s.EndDate) : [s.StartDate ? when(s.StartDate) : '', t('frame.schools.expected', { date: when(s.ExpectedEndDate) })].filter(Boolean).join(' · '));
const num = (/** @type {number} */ n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));

/** Loads the subject list while Schools is open, so the form can find majors. */
function Subjects() {
  useEffect(() => { loadSubjects(); }, []);
  return null;
}

/** @type {import('../RecordsScreen.jsx').RecordModule} */
export const SCHOOLS = {
  id: 'schools', group: 'education', icon: 'school',
  picks: ['career.orgs', 'resume.names', 'education.subjects'],
  intro: () => <Subjects />,
  sub: (all) => (all.schools.length ? t('frame.schools.subN', { n: all.schools.length }) : t('frame.schools.sub')),
  tabs: [
    {
      id: 'schools', table: 'PersonEducation', query: 'education.schools', icon: 'school',
      fields: [
        { col: 'OrganizationID', pick: 'career.orgs', create: ORG, lookup: 'colleges', as: 'School', aka: ['School', 'School Name', 'Institution', 'College', 'University'] },
        { col: 'Credential', words: true, aka: ['Degree', 'Diploma', 'Type'] },
        { col: 'Major', pick: 'education.subjects', virtual: { type: 'text', max: 200 }, suggest, hint: true, aka: ['Major', 'Field of Study', 'Subject', 'Program'] },
        { col: 'Minor', pick: 'education.subjects', virtual: { type: 'text', max: 200 }, suggest, table: false, aka: ['Minor'] },
        { col: 'WorkArrangement', words: true, aka: ['Attendance', 'Presence'] },
        { col: 'Location', place: 'PlaceKey', aka: ['City'] },
        { col: 'StartDate', aka: ['Start Date', 'Started', 'From'] },
        { col: 'EndDate', hint: true, aka: ['End Date', 'Graduation Date', 'Graduated', 'To'] },
        { col: 'ExpectedEndDate', show: (v) => !v.EndDate, table: false, aka: ['Expected Graduation'] },
        { col: 'GPA', table: false, aka: ['Grade Point Average'] }, { col: 'GPAScale', hint: true, table: false, aka: ['GPA Scale', 'Out Of'] },
        { col: 'Honors', hint: true, aka: ['Achievement', 'Awards'] },
        { col: 'Website', virtual: { type: 'url' }, loose: true, wide: true, table: false, aka: ['Website URL', 'Website', 'URL'] },
        { col: 'Description', wide: true, table: false, aka: ['Notes', 'About'] },
        RESUMES,
      ],
      defaults: () => ({ Credential: "Bachelor's" }),
      toForm: (row) => ({ Major: subjectField(row.Major, row.MajorKey), Minor: subjectField(row.Minor, row.MinorKey), Website: row.Website, Resumes: json(row.Resumes) }),
      before: (v) => ({
        ...v, ...('Website' in v ? { Website: https(v.Website) } : {}), GPAScale: v.GPA != null && v.GPA !== '' && (v.GPAScale == null || v.GPAScale === '') ? (Number(v.GPA) > 4 ? 100 : 4) : v.GPAScale,
        ExpectedEndDate: v.EndDate ? null : v.ExpectedEndDate,
        ...(v.WorkArrangement === 'Remote' && !v.Location ? { Location: null, PlaceKey: null } : {}),
      }),
      after: (key, v, row, picks) => {
        const at = Date.now(), have = picks['education.subjects'] ?? [];
        const url = https(v.Website), org = v.OrganizationID ?? row?.OrganizationID;
        return [
          // The school's website is the school's own (its news and events come from it).
          ...('Website' in v && org && (url ?? null) !== (row?.Website ?? null) ? [/** @type {Change} */ ({ o: 'set', t: 'Organizations', k: String(org), v: { WebsiteURL: url } })] : []),
          ...('Major' in v ? subjectLinks(key, 'Major', v.Major, row?.MajorKey ?? null, have, at) : []),
          ...('Minor' in v ? subjectLinks(key, 'Minor', v.Minor, row?.MinorKey ?? null, have, at) : []),
          ...onResumes('PersonEducationID', key, v.Resumes ?? null, row ? json(row.Resumes) : [], at),
        ];
      },
      title: (r, typed) => schoolName({ School: r.School ?? typed?.OrganizationID ?? '', Location: r.Location }),
      chips: [{ id: 'all', test: () => true }, { id: 'now', test: (r) => !r.EndDate }, { id: 'done', test: (r) => !!r.EndDate }],
      badges: (r) => [!r.EndDate && { text: t('frame.schools.studying'), tone: 'going' }],
      meta: (r) => [
        r.Major ? t('frame.schools.degreeIn', { credential: t(`frame.schools.o.Credential.${r.Credential}`), major: r.Major }) : t(`frame.schools.o.Credential.${r.Credential}`),
        r.Minor && t('frame.schools.minorIn', { minor: r.Minor }), years(r),
        r.GPA != null && t('frame.schools.gpaOf', { gpa: num(r.GPA), scale: num(r.GPAScale ?? 4) }), r.Honors,
        json(r.Resumes).length > 0 && t('frame.schools.onN', { n: json(r.Resumes).length }),
      ],
      text: (r) => r.Description,
      links: (r) => [r.Website && { href: r.Website, text: t('frame.schools.site') }],
    },
    {
      id: 'news', table: 'PersonEducation', query: 'education.schools', icon: 'newspaper', fields: [], title: () => '',
      view: (rows) => <SchoolPosts kind="news" schools={rows} />, always: true, addTo: 'schools', count: () => /** @type {any} */ (undefined),
    },
    {
      id: 'events', table: 'PersonEducation', query: 'education.schools', icon: 'calendar', fields: [], title: () => '',
      view: (rows) => <SchoolPosts kind="events" schools={rows} />, always: true, addTo: 'schools', count: () => /** @type {any} */ (undefined),
    },
  ],
};

export function SchoolsScreen() {
  useWords('schools');
  return <RecordsScreen m={SCHOOLS} />;
}

/**
 * A school's news, or its events not past, from the feeds you follow on its own site.
 * @param {{ kind: 'news' | 'events', schools: any[] }} props
 */
function SchoolPosts({ kind, schools }) {
  useWords('schools');
  const hosts = [...new Set(schools.map((s) => hostOf(s.Website)).filter(Boolean))];
  const posts = /** @type {any[] | null} */ (useQuery('schools.posts', { hosts, since: new Date().setHours(0, 0, 0, 0) }).result.value ?? null);
  if (posts === null) return null;
  const rows = posts.filter((p) => p.section === (kind === 'news' ? 'articles' : 'events'));
  const followed = new Set(posts.map((p) => p.host));
  const schoolOf = (/** @type {string} */ host) => schools.find((s) => hostOf(s.Website) === host)?.School ?? host;
  const withSite = schools.filter((s) => hostOf(s.Website));
  const toFollow = withSite.filter((s) => !followed.has(hostOf(s.Website)));
  const follow = toFollow.length > 0 && (
    <p class="fr-empty__actions">
      {toFollow.map((s) => <button key={s.key} type="button" class="fr-btn" onClick={() => { addOpen.value = { text: /** @type {string} */ (s.Website), find: true }; }}><Icon name="rss" />{t('frame.schools.followOf', { name: s.School })}</button>)}
    </p>
  );
  if (!rows.length) {
    return <Empty title={t(`frame.schools.${kind}.empty.title`)} text={t(withSite.length ? `frame.schools.${kind}.empty.text` : 'frame.schools.noSite')}>{follow}</Empty>;
  }
  const locale = getFormatLocale();
  const date = (/** @type {number} */ at, /** @type {boolean} */ time) => new Date(at).toLocaleString(locale, time ? { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' });
  return (
    <>
      <ul class="fr-resume__list fr-records__summary" aria-label={t(`frame.schools.tab.${kind}`)}>
        {rows.map((p) => (
          <li key={p.key} class="fr-resume__row fr-recalls__card fr-records__card">
            <div class="fr-recalls__main">
              <a class="fr-resume__name fr-records__name" href={href(`/${p.section}/item/${encodeURIComponent(p.key)}`)}>{p.title}</a>
              <div class="fr-resume__meta">{[schoolOf(p.host), p.source !== schoolOf(p.host) ? p.source : null,
                kind === 'events' ? date(p.startsAt, !p.allDay) : date(p.at, false), kind === 'events' ? p.place : null].filter(Boolean).join(' · ')}</div>
            </div>
          </li>
        ))}
      </ul>
      {follow}
    </>
  );
}
