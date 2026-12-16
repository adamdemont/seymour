// Jobs (Career; December 11, rebuilt on the records screen December 16 from Adam's career
// workbook): Applications (commons JobApplications: the job, its organization, pay, where it
// stands, the résumé, cover letter and references sent, the next step), Openings (the open jobs
// of companies you follow), Interviews (who, when, the questions asked, the thank-you note),
// Questions (a bank of questions to practice and to ask), Organizations (industry from NAICS,
// size, careers page, LinkedIn), References (who'll speak for you and how to reach them) and
// Searches (watched searches, and any search on the big job sites). Every stage an application
// reaches is kept (ApplicationStatusHistory).

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { jobStage, jobStatus } from '@db/v2/store-more.js';
import { orgKey } from '@db/v2/store-career.js';
import { RecordsScreen, day, moment, dollars, createdKey } from '../RecordsScreen.jsx';
import { pref } from '../prefs.js';
import { useWords } from '../words.js';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { loadIndustries, industryOf, findIndustries } from '../industries.js';
import { Openings, SearchesView } from './job-openings.jsx';
import { readPay, slugOf, personKey, namesIn, linkRows } from './career.js';
import { fillLetter } from './letters.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

export const ACTIVE = ['Saved', 'Applied', 'Interviewing', 'Offer'];
/** The stage an application usually moves to next. */
const NEXT = /** @type {Record<string, string>} */ ({ Applied: 'Interviewing', Interviewing: 'Offer', Offer: 'Accepted' });
const DAY = 86_400_000;
/** Whether a date is from `lo` to `hi` days from today. @param {string} d @param {number} lo @param {number} hi */
const inDays = (d, lo, hi) => { const n = daysBetween(today(), d); return n >= lo && hi >= n; };

/** A finished interview whose thank-you isn't sent yet, within three days. @param {any} r */
const thanksDue = (r) => r.Status === 'Completed' && !r.ThankYouSentAt && Date.now() - r.ScheduledAt < 3 * DAY;

const json = (/** @type {unknown} */ s) => { try { const v = JSON.parse(String(s ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
/** "Job title, Organization (Location)" (Adam's format, round 2). @param {any} r @param {{ [col: string]: string }} [typed] */
export const jobLine = (r, typed) => {
  const org = typed?.OrganizationID ?? r.OrgName ?? '';
  return `${r.JobTitle ?? ''}${org ? `, ${org}` : ''}${r.Location ? ` (${r.Location})` : ''}`;
};

/** Pay as a range: "$60,000–$70,000 a year", "$25 an hour". @param {any} r */
export function payLine(r) {
  const lo = r.SalaryMin, hi = r.SalaryMax;
  if (lo == null && hi == null) return '';
  const fmt = (/** @type {number} */ n) => (Number.isInteger(n) ? dollars(n).replace(/\.00$/, '') : dollars(n));
  const range = lo != null && hi != null && hi !== lo ? `${fmt(lo)}–${fmt(hi)}` : fmt(lo ?? hi);
  return r.SalaryPeriod ? t(`frame.jobs.per.${r.SalaryPeriod}`, { pay: range }) : range;
}

const PERSON = { table: 'People', col: 'Name', prefix: 'person' };
const ORG = { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey };
const SKILL = { table: 'Skills', col: 'Name', prefix: 'skill' };
/** An industry's row, from the NAICS list, the first time an organization uses it. @param {string} typed */
const industryRow = (typed) => {
  const x = industryOf(typed);
  return x ? { key: `industry:${x.code}`, values: { Code: x.code, Name: x.name } } : null;
};
const INDUSTRY = { table: 'Industries', col: 'Name', prefix: 'industry', values: industryRow };

/** Loads the industry list while Jobs is open, so an organization's form can find industries. */
function Industries() {
  useEffect(() => { loadIndustries(); }, []);
  return null;
}

/** Questions' practice round: one question at a time, your answer hidden until you ask for it. @param {{ rows: any[] }} props */
function Practice({ rows }) {
  const list = rows.filter((q) => q.AskedBy === 'Interviewer');
  const [on, setOn] = useState(false);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  if (!list.length) return null;
  const q = list[i % list.length];
  const next = () => { setShown(false); setI(list.length > 1 ? (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length : 0); };
  if (!on) return <p class="fr-records__tools"><button type="button" class="fr-btn fr-btn--primary" onClick={() => { setOn(true); setI(Math.floor(Math.random() * list.length)); }}><Icon name="star" />{t('frame.jobs.practice.start')}</button></p>;
  return (
    <section class="fr-setcard fr-jobs__practice" aria-labelledby="fr-practice">
      <h2 class="fr-setcard__title" id="fr-practice">{t('frame.jobs.practice.title')}</h2>
      <p class="fr-jobs__question" aria-live="polite">{q.Question}</p>
      {q.QuestionType && <p class="fr-hint">{t(`frame.jobs.o.QuestionType.${q.QuestionType}`)}{q.SkillName ? ` · ${q.SkillName}` : ''}</p>}
      {shown && <p class="fr-records__text fr-jobs__answer">{q.PreparedAnswer || t('frame.jobs.practice.noAnswer')}</p>}
      <p class="fr-records__tools">
        {!shown && <button type="button" class="fr-btn" onClick={() => setShown(true)}>{t('frame.jobs.practice.show')}</button>}
        <button type="button" class="fr-btn fr-btn--primary" onClick={next}>{t('frame.jobs.practice.next')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setOn(false)}>{t('frame.jobs.practice.stop')}</button>
      </p>
    </section>
  );
}

/** The application's cover letter, filled in for this job, on the clipboard. @param {any} r */
async function copyLetter(r) {
  const me = /** @type {{ name?: string } | null} */ (pref('resume.contact'))?.name ?? '';
  try { await navigator.clipboard.writeText(fillLetter(r.LetterContent ?? '', { org: r.OrgName, title: r.JobTitle, me })); say(t('frame.jobs.letterCopied')); } catch { say(t('frame.resume.copyFailed')); }
  return /** @type {Change[]} */ ([]);
}

/** @type {RecordModule} */
export const JOBS = {
  id: 'jobs', group: 'career', icon: 'briefcase',
  picks: ['career.orgs', 'jobs.applicationNames', 'jobs.referenceNames', 'jobs.questionNames', 'people.names', 'resume.names', 'resume.letterNames', 'resume.skillNames', 'resume.jobNames', 'jobs.industries'],
  sub: (all) => {
    const active = all.applications.filter((a) => ACTIVE.includes(a.Status)).length;
    const soon = all.interviews.filter((i) => i.Status === 'Scheduled' && i.ScheduledAt >= Date.now() - 3_600_000).length;
    if (!all.applications.length) return t('frame.jobs.subEmpty');
    return soon ? t('frame.jobs.subInterviews', { n: active, i: soon }) : t('frame.jobs.subActive', { n: active });
  },
  intro: () => <Industries />,
  tabs: [
    {
      id: 'applications', table: 'JobApplications', query: 'jobs.applications', icon: 'briefcase',
      fields: [
        { col: 'JobTitle', aka: ['Job Title', 'Title', 'Position', 'Role'] },
        { col: 'OrganizationID', pick: 'career.orgs', create: ORG, aka: ['Company', 'Company Name', 'Org Name', 'Org. Name', 'Organization', 'Employer'] },
        { col: 'Status', words: true, aka: ['Stage'] },
        { col: 'Priority', words: true },
        { col: 'JobURL', wide: true, loose: true, aka: ['Posting URL', 'URL', 'Link', 'Job Link'] },
        { col: 'Location', place: 'PlaceKey', aka: ['Job Location', 'City'] },
        { col: 'WorkArrangement', words: true, aka: ['Job Presence', 'Presence', 'Workplace'] },
        { col: 'EmploymentType', words: true, aka: ['Job Type', 'Type'] },
        { col: 'ExperienceLevel', words: true, aka: ['Job Experience', 'Experience', 'Seniority'] },
        { col: 'Schedule', aka: ['Job Schedule', 'Hours'], hint: true },
        { col: 'SalaryMin', aka: ['Pay From', 'Salary From'] }, { col: 'SalaryMax', aka: ['Pay To', 'Salary To'] }, { col: 'SalaryPeriod', words: true },
        { col: 'Pay', importOnly: true, virtual: { type: 'text', max: 200 }, aka: ['Job Compensation', 'Compensation', 'Salary'] },
        { col: 'Source', words: true },
        { col: 'ApplicationDeadline', table: false, aka: ['Deadline'] },
        { col: 'AppliedDate', aka: ['Date Applied', 'Applied'] },
        { col: 'ClosedDate', aka: ['Date Closed', 'Closed'], show: (v) => !ACTIVE.includes(v.Status) },
        { col: 'ClosedReason', words: true, show: (v) => !ACTIVE.includes(v.Status), table: false },
        { col: 'ResumeID', pick: 'resume.names', table: false },
        { col: 'CoverLetterID', pick: 'resume.letterNames', table: false },
        { col: 'References', pick: 'jobs.referenceNames', virtual: { type: 'multi' }, hint: true },
        { col: 'NextStep', aka: ['Next Step'] }, { col: 'NextAt' },
        { col: 'JobDescription', table: false, aka: ['Description', 'Job Description'] },
        { col: 'Notes', table: false },
      ],
      defaults: () => ({ Status: 'Saved', Priority: 'Medium' }),
      toForm: (row) => ({ References: json(row.References_) }),
      before: (v, row) => {
        const out = { ...v };
        if (v.Pay && v.SalaryMin == null && v.SalaryMax == null) Object.assign(out, readPay(v.Pay));
        if (!ACTIVE.includes(v.Status)) {
          out.ClosedDate = v.ClosedDate ?? (row && !ACTIVE.includes(row.Status) ? row.ClosedDate : null) ?? today();
          out.ClosedReason = v.ClosedReason ?? { Accepted: 'Accepted', Declined: 'Declined', Rejected: 'Rejected', Withdrawn: 'Withdrew' }[/** @type {string} */ (v.Status)] ?? null;
        } else { out.ClosedDate = null; out.ClosedReason = null; }
        if (v.Status !== 'Saved' && !v.AppliedDate && row?.Status === 'Saved') out.AppliedDate = today();
        if (v.WorkArrangement === 'Remote' && !v.Location) out.PlaceKey = null;
        if (out.SalaryMin != null && out.SalaryMax != null && out.SalaryMax < out.SalaryMin) [out.SalaryMin, out.SalaryMax] = [out.SalaryMax, out.SalaryMin];
        return out;
      },
      after: (key, v, row) => {
        const now = Date.now();
        /** @type {Change[]} */ const out = [];
        if (!row || row.Status !== v.Status) out.push({ o: 'set', t: 'JobApplications', k: key, v: { StatusAt: now } }, jobStatus(key, v.Status, now));
        out.push(...linkRows('ApplicationReferences', key, 'JobApplicationID', 'WorkReferenceID', v.References ?? null, row ? json(row.References_) : [], now));
        return out;
      },
      title: (r, typed) => jobLine(r, typed),
      chips: [{ id: 'active', test: (r) => ACTIVE.includes(r.Status) }, { id: 'closed', test: (r) => !ACTIVE.includes(r.Status) }, { id: 'all', test: () => true }],
      badges: (r) => {
        const next = r.NextInterviewAt;
        return [
          { text: t(`frame.jobs.stage.${r.Status}`), tone: r.Status === 'Offer' || r.Status === 'Accepted' ? 'ok' : ACTIVE.includes(r.Status) ? 'going' : undefined },
          next && next - Date.now() < 7 * DAY && { text: t('frame.jobs.interviewOn', { when: moment(next) }), tone: 'warn' },
          ACTIVE.includes(r.Status) && r.ApplicationDeadline && inDays(r.ApplicationDeadline, 0, 7) && { text: t('frame.jobs.deadline', { date: day(r.ApplicationDeadline) }), tone: 'warn' },
          ACTIVE.includes(r.Status) && r.NextAt && r.NextAt < Date.now() - DAY && { text: t('frame.jobs.late'), tone: 'bad' },
          r.Priority === 'High' && ACTIVE.includes(r.Status) && { text: t('frame.jobs.o.Priority.High') },
        ];
      },
      meta: (r) => [
        [r.WorkArrangement && t(`frame.jobs.o.WorkArrangement.${r.WorkArrangement}`), r.EmploymentType && t(`frame.jobs.o.EmploymentType.${r.EmploymentType}`), r.ExperienceLevel && t(`frame.jobs.o.ExperienceLevel.${r.ExperienceLevel}`)].filter(Boolean).join(', '),
        payLine(r),
        r.AppliedDate ? t('frame.jobs.appliedOn', { day: day(r.AppliedDate) }) : r.Status === 'Saved' ? t('frame.jobs.savedOn', { day: moment(r.CreatedAt) }) : null,
        r.ClosedDate && !ACTIVE.includes(r.Status) ? t('frame.jobs.closedOn', { day: day(r.ClosedDate), why: r.ClosedReason ? t(`frame.jobs.o.ClosedReason.${r.ClosedReason}`) : '' }) : null,
        r.NextStep || r.NextAt ? t('frame.jobs.nextLine', { step: r.NextStep || t('frame.jobs.nextStep'), day: r.NextAt ? moment(r.NextAt) : '—' }) : null,
        r.Interviews ? t('frame.jobs.nInterviews', { n: r.Interviews }) : null,
        r.ResumeName ? t('frame.jobs.sentResume', { name: r.ResumeName }) : null,
        r.ReferenceNames ? t('frame.jobs.refsLine', { names: r.ReferenceNames }) : null,
      ],
      text: (r) => r.Notes,
      tone: (r) => (ACTIVE.includes(r.Status) && r.NextAt && Date.now() - DAY > r.NextAt ? 'bad' : r.Status === 'Offer' ? 'ok' : null),
      links: (r) => [r.JobURL && { href: r.JobURL, text: t('frame.jobs.posting') }, r.OrgCareers && { href: r.OrgCareers, text: t('frame.jobs.careers') }],
      actions: [
        { id: 'applied', icon: 'done', label: 'frame.jobs.act.applied', primary: true, when: (r) => r.Status === 'Saved',
          run: (r) => jobStage(r.key, { appliedDate: r.AppliedDate }, 'Applied', Date.now()), said: (r) => t('frame.jobs.moved', { title: r.JobTitle, stage: t('frame.jobs.stage.Applied') }),
          undo: (r) => [{ o: 'set', t: 'JobApplications', k: r.key, v: { Status: r.Status, StatusAt: r.StatusAt, AppliedDate: r.AppliedDate } }] },
        { id: 'next', icon: 'arrow-right', label: 'frame.jobs.act.next', when: (r) => Boolean(NEXT[r.Status]),
          run: (r) => jobStage(r.key, { appliedDate: r.AppliedDate }, NEXT[r.Status], Date.now()), said: (r) => t('frame.jobs.moved', { title: r.JobTitle, stage: t(`frame.jobs.stage.${NEXT[r.Status]}`) }),
          undo: (r) => [{ o: 'set', t: 'JobApplications', k: r.key, v: { Status: r.Status, StatusAt: r.StatusAt, ClosedDate: r.ClosedDate, ClosedReason: r.ClosedReason } }] },
        { id: 'interview', icon: 'calendar', label: 'frame.jobs.act.interview', when: (r) => ACTIVE.includes(r.Status) && r.Status !== 'Saved', open: (r) => ({ tab: 'interviews', values: { JobApplicationID: r.key, Status: 'Scheduled' } }) },
        { id: 'letter', icon: 'copy', label: 'frame.jobs.act.letter', when: (r) => Boolean(r.LetterContent), run: (r) => copyLetter(r) },
        { id: 'rejected', icon: 'close', label: 'frame.jobs.act.rejected', when: (r) => ['Applied', 'Interviewing'].includes(r.Status),
          run: (r) => jobStage(r.key, { appliedDate: r.AppliedDate }, 'Rejected', Date.now()), said: (r) => t('frame.jobs.moved', { title: r.JobTitle, stage: t('frame.jobs.stage.Rejected') }),
          undo: (r) => [{ o: 'set', t: 'JobApplications', k: r.key, v: { Status: r.Status, StatusAt: r.StatusAt, ClosedDate: null, ClosedReason: null } }] },
      ],
      stats: (rows, all) => {
        const apps = all.applications;
        const sent = apps.filter((a) => a.Status !== 'Saved');
        const heard = sent.filter((a) => !['Applied', 'Withdrawn'].includes(a.Status) || a.Interviews > 0);
        const month = today().slice(0, 7);
        const upcoming = all.interviews.filter((i) => i.Status === 'Scheduled' && i.ScheduledAt >= Date.now() - 3_600_000).sort((a, b) => a.ScheduledAt - b.ScheduledAt);
        return [
          { label: t('frame.jobs.stat.active'), value: apps.filter((a) => ACTIVE.includes(a.Status)).length },
          { label: t('frame.jobs.stat.month'), value: sent.filter((a) => (a.AppliedDate ?? '').startsWith(month)).length },
          { label: t('frame.jobs.stat.heard'), value: sent.length ? `${Math.round((heard.length / sent.length) * 100)}%` : '—', note: sent.length ? t('frame.jobs.stat.heardNote', { n: heard.length, of: sent.length }) : undefined },
          { label: t('frame.jobs.stat.next'), value: upcoming[0] ? moment(upcoming[0].ScheduledAt) : t('frame.jobs.stat.none'), note: upcoming[0] ? `${upcoming[0].JobTitle}, ${upcoming[0].OrgName}` : undefined },
        ];
      },
    },
    {
      id: 'openings', table: 'JobApplications', query: 'jobs.boards', icon: 'search', always: true, addTo: 'applications', noTable: true,
      fields: [], title: () => '', count: (rows) => rows.length,
      view: (_, all) => <Openings tracked={all.applications} />,
    },
    {
      id: 'interviews', table: 'Interviews', query: 'jobs.interviews', icon: 'calendar',
      fields: [
        { col: 'JobApplicationID', pick: 'jobs.applicationNames', wide: true, addOnly: true },
        { col: 'ScheduledAt', aka: ['Interview Date', 'Date', 'When'] }, { col: 'DurationMinutes', aka: ['Minutes', 'Length'] },
        { col: 'InterviewType', words: true, aka: ['Type'] }, { col: 'Status', words: true },
        { col: 'Interviewers', pick: 'people.names', virtual: { type: 'text', max: 600 }, hint: true, wide: true, aka: ['Interviewed By', 'Interviewer', 'With'] },
        { col: 'MeetingURL', loose: true, wide: true, aka: ['Meeting', 'Link'] },
        { col: 'Asked', pick: 'jobs.questionNames', virtual: { type: 'multi' }, hint: true },
        { col: 'ThankYouSentAt', table: false }, { col: 'SelfRating', hint: true }, { col: 'Notes', table: false },
      ],
      defaults: () => ({ Status: 'Scheduled' }),
      toForm: (row) => ({ Asked: json(row.Asked) }),
      before: (v) => ({ ...v, MeetingURL: v.MeetingURL && !/^https?:\/\//i.test(String(v.MeetingURL)) ? `https://${String(v.MeetingURL).trim()}` : v.MeetingURL }),
      first: (v, _, picks) => {
        const known = new Set((picks['people.names'] ?? []).map((p) => p.name.toLowerCase()));
        return namesIn(v.Interviewers).filter((n) => !known.has(n.toLowerCase())).map((n) => /** @type {Change} */ ({ o: 'put', t: 'People', k: personKey(n), v: { Name: n, TrashedAt: null, CreatedAt: Date.now() } }));
      },
      after: (key, v, row, picks) => {
        const now = Date.now();
        const people = picks['people.names'] ?? [];
        const keyOf = (/** @type {string} */ n) => people.find((p) => p.name.toLowerCase() === n.toLowerCase())?.key ?? personKey(n);
        const was = row ? namesIn(row.Interviewers).map(keyOf) : [];
        return [
          ...linkRows('InterviewParticipants', key, 'InterviewID', 'PersonID', v.Interviewers == null && row ? null : namesIn(v.Interviewers).map(keyOf), was, now),
          ...linkRows('InterviewQuestionsAsked', key, 'InterviewID', 'InterviewQuestionID', v.Asked ?? null, row ? json(row.Asked) : [], now),
        ];
      },
      title: (r, typed) => `${r.JobTitle ?? typed?.JobApplicationID ?? ''}${r.OrgName ? `, ${r.OrgName}` : ''}`,
      // Coming up keeps a finished interview until its thank-you is sent (three days at most).
      chips: [{ id: 'upcoming', test: (r) => r.Status === 'Scheduled' || r.Status === 'Rescheduled' || thanksDue(r) }, { id: 'past', test: (r) => (r.Status === 'Completed' || r.Status === 'Cancelled') && !thanksDue(r) }, { id: 'all', test: () => true }],
      sort: (a, b) => {
        const up = (/** @type {any} */ r) => (r.Status === 'Scheduled' || r.Status === 'Rescheduled' ? 0 : 1);
        return up(a) - up(b) || (up(a) === 0 ? a.ScheduledAt - b.ScheduledAt : b.ScheduledAt - a.ScheduledAt);
      },
      badges: (r) => [
        r.Status !== 'Scheduled' && { text: t(`frame.jobs.o.Status.${r.Status}`), tone: r.Status === 'Completed' ? 'ok' : undefined },
        r.Status === 'Scheduled' && r.ScheduledAt < Date.now() + DAY && r.ScheduledAt > Date.now() - 3 * 3_600_000 && { text: t('frame.jobs.soon'), tone: 'warn' },
        thanksDue(r) && { text: t('frame.jobs.thanksDue'), tone: 'warn' },
      ],
      meta: (r) => [
        moment(r.ScheduledAt) + (r.DurationMinutes ? ` · ${t('frame.jobs.minutes', { n: r.DurationMinutes })}` : ''),
        r.InterviewType && t(`frame.jobs.o.InterviewType.${r.InterviewType}`),
        r.Interviewers && t('frame.jobs.with', { names: r.Interviewers }),
        r.ThankYouSentAt && t('frame.jobs.thanked', { when: moment(r.ThankYouSentAt) }),
        r.SelfRating && t('frame.jobs.rated', { n: r.SelfRating }),
        json(r.Asked).length > 0 && t('frame.jobs.nAsked', { n: json(r.Asked).length }),
      ],
      text: (r) => r.Notes,
      links: (r) => [r.MeetingURL && { href: r.MeetingURL, text: t('frame.jobs.join') }],
      actions: [
        { id: 'done', icon: 'done', label: 'frame.jobs.act.done', primary: true, when: (r) => r.Status === 'Scheduled' && r.ScheduledAt < Date.now() + 3_600_000,
          run: (r) => [{ o: 'set', t: 'Interviews', k: r.key, v: { Status: 'Completed' } }], said: () => t('frame.jobs.doneSaid'),
          undo: (r) => [{ o: 'set', t: 'Interviews', k: r.key, v: { Status: r.Status } }] },
        { id: 'thanks', icon: 'mail', label: 'frame.jobs.act.thanks', primary: true, when: (r) => r.Status === 'Completed' && !r.ThankYouSentAt,
          run: (r) => [{ o: 'set', t: 'Interviews', k: r.key, v: { ThankYouSentAt: Date.now() } }], said: () => t('frame.jobs.thanksSaid'),
          undo: (r) => [{ o: 'set', t: 'Interviews', k: r.key, v: { ThankYouSentAt: null } }] },
        { id: 'question', icon: 'plus', label: 'frame.jobs.act.question', when: (r) => r.Status === 'Completed', open: () => ({ tab: 'questions', values: { AskedBy: 'Interviewer' } }) },
      ],
    },
    {
      id: 'questions', table: 'InterviewQuestions', query: 'jobs.questions', icon: 'clipboard',
      fields: [
        { col: 'Question', wide: true, aka: ['Question'] },
        { col: 'AskedBy', words: true, hint: true, aka: ['Questioned By', 'Asked By', 'Who Asks'] },
        { col: 'QuestionType', words: true, aka: ['Type', 'Kind'] },
        { col: 'PreparedAnswer', wide: true, aka: ['Answer', 'My Answer'] },
        { col: 'SkillID', pick: 'resume.skillNames', create: SKILL, aka: ['Skill'] },
        { col: 'OrganizationID', pick: 'career.orgs', create: ORG, hint: true, aka: ['Company', 'Org. Name', 'Organization'] },
      ],
      defaults: () => ({ AskedBy: 'Interviewer' }),
      title: (r) => r.Question,
      chips: [{ id: 'theirs', test: (r) => r.AskedBy === 'Interviewer' }, { id: 'mine', test: (r) => r.AskedBy === 'Me' }, { id: 'unanswered', test: (r) => r.AskedBy === 'Interviewer' && !r.PreparedAnswer }],
      badges: (r) => [r.AskedBy === 'Interviewer' && !r.PreparedAnswer && { text: t('frame.jobs.noAnswer'), tone: 'warn' }],
      meta: (r) => [r.QuestionType && t(`frame.jobs.o.QuestionType.${r.QuestionType}`), r.SkillName, r.OrgName, r.TimesAsked ? t('frame.jobs.timesAsked', { n: r.TimesAsked }) : null],
      text: (r) => r.PreparedAnswer,
      head: (rows) => <Practice rows={rows} />,
    },
    {
      id: 'organizations', table: 'Organizations', query: 'jobs.orgs', icon: 'building',
      fields: [
        { col: 'Name', aka: ['Org Name', 'Org. Name', 'Company', 'Company Name', 'Organization'] },
        { col: 'OrganizationType', words: true },
        { col: 'IndustryID', pick: 'jobs.industries', create: INDUSTRY, suggest: (s) => findIndustries(s).map((x) => ({ value: x.name, label: `${x.code} · ${x.name}` })), hint: true, aka: ['Industry', 'Industry Name'] },
        { col: 'EmployeeCountRange', aka: ['Size', 'Company Size', 'Org. Size', 'Org Size'] }, { col: 'EmployeeCount', hint: true, aka: ['Employees'] }, { col: 'YearFounded', aka: ['Founded'] },
        { col: 'WebsiteURL', loose: true, aka: ['Website', 'Website URL'] }, { col: 'CareersURL', loose: true, aka: ['Careers', 'Careers URL', 'Careers Page'] },
        { col: 'LinkedInSlug', hint: true, aka: ['LinkedIn', 'LinkedIn Org. Slug', 'LinkedIn Slug', 'LinkedIn URL'] },
      ],
      defaults: () => ({ OrganizationType: 'Company' }),
      keyOf: (v) => (v.Name ? orgKey(String(v.Name)) : null),
      before: (v) => {
        const https = (/** @type {unknown} */ x) => (x && !/^https?:\/\//i.test(String(x)) ? `https://${String(x).trim()}` : x ? String(x).replace(/^http:/i, 'https:') : x);
        return { ...v, WebsiteURL: https(v.WebsiteURL), CareersURL: https(v.CareersURL), LinkedInSlug: slugOf(v.LinkedInSlug, 'company') };
      },
      title: (r) => r.Name,
      chips: [{ id: 'active', test: (r) => r.Active > 0 }, { id: 'worked', test: (r) => r.JobsHeld > 0 }, { id: 'all', test: () => true }],
      badges: (r) => [r.Active > 0 && { text: t('frame.jobs.nActive', { n: r.Active }), tone: 'going' }, r.Board && { text: t('frame.jobs.boardFollowed') }],
      meta: (r) => [
        r.IndustryName, r.OrganizationType && r.OrganizationType !== 'Company' && t(`frame.jobs.o.OrganizationType.${r.OrganizationType}`),
        r.EmployeeCount ? t('frame.jobs.employees', { n: r.EmployeeCount }) : r.EmployeeCountRange && t('frame.jobs.employeesRange', { range: r.EmployeeCountRange }), r.YearFounded && t('frame.jobs.founded', { year: String(r.YearFounded) }),
        r.Applications ? t('frame.jobs.nApplications', { n: r.Applications }) : null, r.JobsHeld ? t('frame.jobs.nJobsHeld', { n: r.JobsHeld }) : null,
      ],
      links: (r) => [r.CareersURL && { href: r.CareersURL, text: t('frame.jobs.careers') }, r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.jobs.website') },
        r.LinkedInSlug && { href: `https://www.linkedin.com/company/${encodeURIComponent(r.LinkedInSlug)}`, text: 'LinkedIn' }],
      actions: [{ id: 'apply', icon: 'plus', label: 'frame.jobs.act.apply', open: (r) => ({ tab: 'applications', values: { OrganizationID: r.Name, Status: 'Saved', Priority: 'Medium' } }) }],
    },
    {
      id: 'references', table: 'WorkReferences', query: 'jobs.references', icon: 'users',
      fields: [
        { col: 'ReferencePersonID', pick: 'people.names', create: PERSON, addOnly: true, aka: ['Full Name', 'Name', 'Reference'] },
        { col: 'Relationship', words: true },
        { col: 'PersonOrganizationID', pick: 'resume.jobNames', hint: true, aka: ['Where'] },
        { col: 'Email', virtual: { type: 'text', max: 254 }, aka: ['Email Address', 'E-mail'] },
        { col: 'Phone', virtual: { type: 'text', max: 40 }, aka: ['Phone Number', 'Mobile'] },
        { col: 'LinkedIn', virtual: { type: 'text', max: 200 }, hint: true, aka: ['LinkedIn URL'] },
        { col: 'PermissionDate', hint: true }, { col: 'IsActive' },
      ],
      defaults: () => ({ IsActive: 1 }),
      toForm: (row) => ({ Email: row.Email, Phone: row.Phone, LinkedIn: row.LinkedInSlug }),
      after: (_, v, row) => {
        const now = Date.now(), p = v.ReferencePersonID ?? row?.ReferencePersonID;
        if (!p) return [];
        /** @type {Change[]} */ const out = [];
        const email = typeof v.Email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.Email) ? v.Email.toLowerCase() : null;
        if (email) out.push({ o: 'put', t: 'PersonEmails', k: `${p}>email`, v: { PersonID: p, Email: email, EmailType: 'Other', IsPrimary: 1, CreatedAt: now } }, { o: 'set', t: 'PersonEmails', k: `${p}>email`, v: { TrashedAt: null } });
        else if (row?.Email && v.Email == null) out.push({ o: 'set', t: 'PersonEmails', k: `${p}>email`, v: { TrashedAt: now } });
        const phone = typeof v.Phone === 'string' && /\d{3}/.test(v.Phone) ? v.Phone.trim() : null;
        if (phone) out.push({ o: 'put', t: 'PersonPhones', k: `${p}>phone`, v: { PersonID: p, Phone: phone, PhoneType: 'Other', IsPrimary: 1, CreatedAt: now } }, { o: 'set', t: 'PersonPhones', k: `${p}>phone`, v: { TrashedAt: null } });
        else if (row?.Phone && v.Phone == null) out.push({ o: 'set', t: 'PersonPhones', k: `${p}>phone`, v: { TrashedAt: now } });
        if (v.LinkedIn !== undefined) out.push({ o: 'set', t: 'People', k: p, v: { LinkedInSlug: slugOf(v.LinkedIn, 'in') } });
        return out;
      },
      title: (r, typed) => r.PersonName ?? typed?.ReferencePersonID ?? '',
      chips: [{ id: 'active', test: (r) => r.IsActive === 1 }, { id: 'all', test: () => true }],
      badges: (r) => [!r.IsActive && { text: t('frame.jobs.notAsking') }, r.Used > 0 && { text: t('frame.jobs.usedN', { n: r.Used }) }],
      meta: (r) => [
        r.Relationship && t(`frame.jobs.o.Relationship.${r.Relationship}`) + (r.JobOrg ? ` · ${[r.JobTitle, r.JobOrg].filter(Boolean).join(', ')}` : ''),
        r.Email, r.Phone, r.PermissionDate && t('frame.jobs.okd', { date: day(r.PermissionDate) }),
      ],
      links: (r) => [r.Email && { href: `mailto:${r.Email}`, text: t('frame.jobs.email') }, r.Phone && { href: `tel:${String(r.Phone).replace(/[^\d+]/g, '')}`, text: t('frame.jobs.call') },
        r.LinkedInSlug && { href: `https://www.linkedin.com/in/${encodeURIComponent(r.LinkedInSlug)}`, text: 'LinkedIn' }],
    },
    {
      id: 'searches', table: 'JobSearches', query: 'jobs.searches', icon: 'search', always: true, noTable: true, noImport: true, addable: false,
      fields: [], title: (r) => r.name ?? '',
      view: (rows) => <SearchesView searches={rows} />,
    },
  ],
};

export function JobsScreen() {
  // Résumé's words too: a cover letter's copy messages.
  useWords('jobs'); useWords('resume');
  return <RecordsScreen m={JOBS} />;
}
