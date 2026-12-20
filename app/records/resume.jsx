// Résumé (Career; December 15, rebuilt on the records screen December 16 from Adam's career
// workbook): Experience (each job, with its supervisor, why you left and its accomplishment
// bullets), Skills (by category, with a level), Achievements, Certifications (issuer, credential
// ID's last four only, verify link, expiry), Titles (each title held, from Experience),
// Résumés (versions, one per kind of job you go for: each entry is put on the versions it
// suits, commons ResumeItems, and a version prints as a page or a PDF) and Cover letters
// (kept once, filled in for each application). Every job reads "Job title, Organization
// (Location)" (Adam, round 2).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { orgKey, skillKey, certificationKey } from '@db/v2/store-career.js';
import { RecordsScreen, SummaryList, day } from '../RecordsScreen.jsx';
import { span } from '../partial-dates.js';
import { href } from '../router.js';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { BLANKS } from './letters.js';
import { useWords } from '../words.js';
import { LinkedInPanel, linkedInOpen } from './LinkedInImport.jsx';
import { onResumes } from './career.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

const json = (/** @type {unknown} */ s) => { try { const v = JSON.parse(String(s ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
const ORG = { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey };
const SKILL = { table: 'Skills', col: 'Name', prefix: 'skill', key: skillKey };
const PERSON = { table: 'People', col: 'Name', prefix: 'person' };
const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
/** Bring in a LinkedIn data export, from Experience, Skills or Certifications. */
const LINKEDIN = { id: 'linkedin', icon: 'upload', label: 'frame.resume.li.open', when: () => true, open: () => { linkedInOpen.value = true; } };
const RESUMES = { col: 'Resumes', pick: 'resume.names', virtual: /** @type {const} */ ({ type: 'multi' }), hint: true, as: 'Resumes' };

/** Counts in words, first one capitalized: "2 jobs, 1 skill". @param {[string, number][]} list */
const counts = (list) => {
  const s = list.map(([k, n]) => t(`frame.resume.n.${k}`, { n: Number(n) || 0 })).join(', ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** "Job title, Organization (Location)". @param {any} r @param {{ [col: string]: string }} [typed] */
export const jobName = (r, typed) => {
  const org = typed?.OrganizationID ?? r.OrgName ?? '';
  const where = r.Location || (r.WorkArrangement === 'Remote' ? t('frame.resume.o.WorkArrangement.Remote') : '');
  return `${r.JobTitle ? `${r.JobTitle}, ` : ''}${org}${where ? ` (${where})` : ''}`;
};

/** Each title you've held, once, with where and the years it spans. @param {any[]} jobs */
export function titlesOf(jobs) {
  /** @type {Map<string, { title: string, orgs: string[], from: string | null, to: string | null, now: boolean }>} */ const by = new Map();
  for (const j of jobs) {
    if (!j.JobTitle) continue;
    const k = j.JobTitle.toLowerCase();
    const x = by.get(k) ?? { title: j.JobTitle, orgs: /** @type {string[]} */ ([]), from: /** @type {string | null} */ (null), to: /** @type {string | null} */ (null), now: false };
    if (!x.orgs.includes(j.OrgName)) x.orgs.push(j.OrgName);
    if (j.StartDate && (!x.from || j.StartDate < x.from)) x.from = j.StartDate;
    if (!j.EndDate) x.now = true; else if (!x.to || j.EndDate > x.to) x.to = j.EndDate;
    by.set(k, x);
  }
  return [...by.values()].map((x) => ({ title: x.title, orgs: x.orgs, years: x.from ? span(x.from.slice(0, 4), x.now ? null : x.to?.slice(0, 4) ?? null) : '' }));
}

/** Within six months of expiring, or past it. @param {string | null} d */
const expiring = (d) => (d ? daysBetween(today(), d) : null);

/** A cover letter's blanks, as buttons that copy each one. */
function Blanks() {
  return (
    <p class="fr-hint fr-resume__blanks">
      {t('frame.resume.blanks')}{' '}
      {BLANKS.map((b) => <button key={b} type="button" class="fr-chip" onClick={async () => { try { await navigator.clipboard.writeText(b); say(t('frame.resume.blankCopied', { blank: b })); } catch { /* not allowed */ } }}>{b}</button>)}
    </p>
  );
}

/** @type {RecordModule} */
export const RESUME = {
  id: 'resume', about: 'career', group: 'career', icon: 'file',
  picks: ['career.orgs', 'resume.names', 'resume.jobNames', 'resume.skillNames', 'resume.certNames', 'people.names', 'resume.entries'],
  intro: (all) => <LinkedInPanel m={RESUME} all={all} />,
  sub: (all) => (all.experience.length ? `${counts([['jobs', all.experience.length], ['skills', all.skills.length], ['resumes', all.resumes.length]])}.` : t('frame.resume.sub')),
  tabs: [
    {
      id: 'experience', table: 'PersonOrganizations', query: 'resume.jobs', icon: 'briefcase',
      fields: [
        { col: 'JobTitle', aka: ['Job Title', 'Title', 'Position'] },
        { col: 'OrganizationID', pick: 'career.orgs', create: ORG, aka: ['Org Name', 'Org. Name', 'Company', 'Company Name', 'Employer', 'Organization'] },
        { col: 'EmploymentType', words: true, aka: ['Employment Type', 'Type'] },
        { col: 'WorkArrangement', words: true, aka: ['Presence', 'Workplace'] },
        { col: 'Location', place: 'PlaceKey', aka: ['City'] },
        { col: 'StartDate', aka: ['Start Date', 'Started On', 'From'] }, { col: 'EndDate', hint: true, aka: ['End Date', 'Finished On', 'To'] },
        { col: 'Description', wide: true, hint: true, aka: ['About', 'Summary'] },
        { col: 'SupervisorPersonID', pick: 'people.names', create: PERSON, table: false, aka: ['Sup. Name', 'Supervisor', 'Manager'] },
        { col: 'ReasonForLeaving', table: false, aka: ['Reason for Leaving', 'Why I Left'] },
        RESUMES,
      ],
      before: (v) => (v.WorkArrangement === 'Remote' && !v.Location ? { ...v, Location: null, PlaceKey: null } : v),
      toForm: (row) => ({ Resumes: json(row.Resumes) }),
      after: (key, v, row) => onResumes('PersonOrganizationID', key, v.Resumes ?? null, row ? json(row.Resumes) : [], Date.now()),
      title: (r, typed) => jobName(r, typed),
      badges: (r) => [!r.EndDate && r.StartDate && { text: t('frame.resume.now'), tone: 'ok' }],
      meta: (r) => [
        span(r.StartDate, r.EndDate),
        [r.EmploymentType && t(`frame.resume.o.EmploymentType.${r.EmploymentType}`), r.WorkArrangement && t(`frame.resume.o.WorkArrangement.${r.WorkArrangement}`)].filter(Boolean).join(', '),
        r.SupervisorName && t('frame.resume.supervisor', { name: r.SupervisorName }),
        r.ReasonForLeaving && t('frame.resume.left', { why: r.ReasonForLeaving }),
        json(r.Resumes).length > 0 && t('frame.resume.onN', { n: json(r.Resumes).length }),
      ],
      text: (r) => [r.Description, ...json(r.Bullets).map((b) => `• ${b.name}`)].filter(Boolean).join('\n'),
      tools: [LINKEDIN],
      actions: [{ id: 'bullet', icon: 'plus', label: 'frame.resume.act.bullet', open: (r) => ({ tab: 'achievements', values: { AchievementType: 'Accomplishment', PersonOrganizationID: r.key } }) }],
      stats: (rows, all) => [
        { label: t('frame.resume.stat.jobs'), value: rows.length },
        { label: t('frame.resume.stat.bullets'), value: all.achievements.filter((a) => a.AchievementType === 'Accomplishment').length },
        { label: t('frame.resume.stat.skills'), value: all.skills.length },
        { label: t('frame.resume.stat.resumes'), value: all.resumes.length },
      ],
    },
    {
      id: 'skills', table: 'PersonSkills', query: 'resume.skills', icon: 'star',
      fields: [
        { col: 'SkillID', pick: 'resume.skillNames', create: SKILL, addOnly: true, aka: ['Skill', 'Name'] },
        { col: 'Category', pick: 'resume.skillNames', virtual: { type: 'text', max: 120 }, hint: true, aka: ['Skill Category', 'Group'] },
        { col: 'Proficiency', words: true, aka: ['Skill Level', 'Level'] },
        { col: 'YearsOfExperience', aka: ['Years'] },
        RESUMES,
      ],
      keyOf: (v) => (v.SkillID ? skillKey(String(v.SkillID).trim().replace(/\s+/g, ' ')) : null),
      toForm: (row) => ({ Resumes: json(row.Resumes), Category: row.Category }),
      after: (key, v, row, picks) => {
        const now = Date.now();
        /** @type {Change[]} */ const out = onResumes('PersonSkillID', key, v.Resumes ?? null, row ? json(row.Resumes) : [], now);
        const cat = typeof v.Category === 'string' ? v.Category.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
        const skill = v.SkillID ?? row?.SkillID;
        if (v.Category === undefined || !skill) return out;
        if (!cat) { if (row?.Category) out.push({ o: 'set', t: 'Skills', k: skill, v: { ParentID: null } }); return out; }
        const ck = (picks['resume.skillNames'] ?? []).find((p) => p.name.toLowerCase() === cat.toLowerCase())?.key ?? skillKey(cat);
        if (ck === skill) return out;
        if (!(picks['resume.skillNames'] ?? []).some((p) => p.key === ck)) out.push({ o: 'put', t: 'Skills', k: ck, v: { Name: cat, TrashedAt: null, CreatedAt: now } });
        out.push({ o: 'set', t: 'Skills', k: skill, v: { ParentID: ck } });
        return out;
      },
      title: (r, typed) => r.SkillName ?? typed?.SkillID ?? '',
      meta: (r) => [r.Category, r.YearsOfExperience != null && t('frame.resume.years', { n: r.YearsOfExperience })],
      meter: (r) => (r.Proficiency ? { value: LEVELS.indexOf(r.Proficiency) + 1, max: 4, label: t(`frame.resume.o.Proficiency.${r.Proficiency}`) } : null),
      tools: [LINKEDIN],
      chips: [{ id: 'all', test: () => true }, { id: 'strong', test: (r) => r.Proficiency === 'Advanced' || r.Proficiency === 'Expert' }, { id: 'unrated', test: (r) => !r.Proficiency }],
    },
    {
      id: 'achievements', table: 'Achievements', query: 'resume.achievements', icon: 'award',
      fields: [
        { col: 'Name', wide: true, as: 'AchievementName', aka: ['Achievement', 'Experience', 'Bullet', 'Accomplishment'] },
        { col: 'AchievementType', words: true, aka: ['Achievement Type', 'Experience Type', 'Type'] },
        { col: 'PersonOrganizationID', pick: 'resume.jobNames', hint: true, aka: ['Job'] },
        { col: 'AchievedDate', aka: ['Earned Date', 'Date'] },
        { col: 'Description', wide: true, table: false },
        { col: 'URL', loose: true, aka: ['Link', 'Verify URL'] },
        RESUMES,
      ],
      defaults: () => ({ AchievementType: 'Accomplishment' }),
      before: (v) => ({ ...v, URL: v.URL && !/^https?:\/\//i.test(String(v.URL)) ? `https://${String(v.URL).trim()}` : v.URL ? String(v.URL).replace(/^http:/i, 'https:') : v.URL }),
      toForm: (row) => ({ Resumes: json(row.Resumes) }),
      after: (key, v, row) => onResumes('AchievementID', key, v.Resumes ?? null, row ? json(row.Resumes) : [], Date.now()),
      title: (r) => r.Name,
      chips: [{ id: 'all', test: () => true }, { id: 'bullets', test: (r) => r.AchievementType === 'Accomplishment' }, { id: 'other', test: (r) => r.AchievementType !== 'Accomplishment' }],
      meta: (r) => [t(`frame.resume.o.AchievementType.${r.AchievementType}`), r.JobOrg && [r.JobTitle, r.JobOrg].filter(Boolean).join(', '), r.AchievedDate && day(r.AchievedDate),
        json(r.Resumes).length > 0 && t('frame.resume.onN', { n: json(r.Resumes).length })],
      text: (r) => r.Description,
      links: (r) => [r.URL && { href: r.URL, text: t('frame.resume.open') }],
    },
    {
      id: 'certifications', table: 'PersonCertifications', query: 'resume.certs', icon: 'verified',
      fields: [
        { col: 'CertName', pick: 'resume.certNames', virtual: { type: 'text', max: 200, required: true }, wide: true, aka: ['Certification', 'Achievement', 'Name', 'License'] },
        { col: 'Issuer', pick: 'career.orgs', virtual: { type: 'text', max: 200, required: true }, hint: true, aka: ['Org. Name', 'Org Name', 'Authority', 'Issuing Organization', 'Certifying Authority'] },
        { col: 'Status', words: true },
        { col: 'IssueDate', aka: ['Earned Date', 'Issued', 'Started On'] }, { col: 'ExpirationDate', aka: ['Expiry Date', 'Expires', 'Finished On'] },
        { col: 'CredentialID', hint: true, typeMax: 200, aka: ['Credential ID', 'License Number'] },
        { col: 'CredentialURL', loose: true, wide: true, aka: ['Verify URL', 'Verify', 'URL', 'Url'] },
        RESUMES,
      ],
      defaults: () => ({ Status: 'Earned' }),
      toForm: (row) => ({ CertName: row.CertName, Issuer: row.Issuer, Resumes: json(row.Resumes) }),
      before: (v) => {
        const name = String(v.CertName ?? '').trim().replace(/\s+/g, ' ').slice(0, 200), issuer = String(v.Issuer ?? '').trim().replace(/\s+/g, ' ').slice(0, 200);
        const url = v.CredentialURL && !/^https?:\/\//i.test(String(v.CredentialURL)) ? `https://${String(v.CredentialURL).trim()}` : v.CredentialURL ? String(v.CredentialURL).replace(/^http:/i, 'https:') : v.CredentialURL;
        const expired = v.ExpirationDate && v.ExpirationDate < today() && v.Status === 'Earned';
        return { ...v, CertificationID: name && issuer ? certificationKey(orgKey(issuer), name) : null, CredentialURL: url, Status: expired ? 'Expired' : v.Status };
      },
      first: (v, _, picks) => {
        const name = String(v.CertName ?? '').trim().replace(/\s+/g, ' '), issuer = String(v.Issuer ?? '').trim().replace(/\s+/g, ' ');
        if (!name || !issuer) return [];
        const now = Date.now(), ok = orgKey(issuer), ck = certificationKey(ok, name);
        /** @type {Change[]} */ const out = [];
        if (!(picks['career.orgs'] ?? []).some((p) => p.key === ok)) out.push({ o: 'put', t: 'Organizations', k: ok, v: { Name: issuer, TrashedAt: null, CreatedAt: now } });
        if (!(picks['resume.certNames'] ?? []).some((p) => p.key === ck)) out.push({ o: 'put', t: 'Certifications', k: ck, v: { IssuingOrganizationID: ok, Name: name, Status: 'Active', TrashedAt: null, CreatedAt: now } });
        return out;
      },
      after: (key, v, row) => onResumes('PersonCertificationID', key, v.Resumes ?? null, row ? json(row.Resumes) : [], Date.now()),
      title: (r) => r.CertName ?? '',
      tools: [LINKEDIN],
      chips: [{ id: 'current', test: (r) => r.Status !== 'Expired' }, { id: 'expired', test: (r) => r.Status === 'Expired' }, { id: 'all', test: () => true }],
      badges: (r) => {
        const d = expiring(r.ExpirationDate);
        return [
          r.Status !== 'Earned' && { text: t(`frame.resume.o.Status.${r.Status}`), tone: r.Status === 'Expired' ? 'bad' : 'going' },
          r.Status === 'Earned' && d != null && d >= 0 && d <= 180 && { text: t('frame.resume.renewBy', { date: day(r.ExpirationDate) }), tone: 'warn' },
        ];
      },
      tone: (r) => { const d = expiring(r.ExpirationDate); return r.Status === 'Earned' && d != null && d <= 180 ? 'warn' : null; },
      meta: (r) => [r.Issuer, r.IssueDate && t('frame.resume.issued', { date: day(r.IssueDate) }), r.ExpirationDate && t(r.Status === 'Expired' ? 'frame.resume.expired' : 'frame.resume.expires', { date: day(r.ExpirationDate) }),
        r.CredentialID && t('frame.resume.credential', { last4: r.CredentialID })],
      links: (r) => [r.CredentialURL && { href: r.CredentialURL, text: t('frame.resume.verify') }],
    },
    {
      id: 'titles', table: 'PersonOrganizations', query: 'resume.jobs', icon: 'id-card', always: false, addTo: 'experience',
      fields: [], title: () => '', count: (rows) => titlesOf(rows).length,
      view: (rows) => <SummaryList label={t('frame.resume.tab.titles')} items={titlesOf(rows).map((x) => ({ key: x.title, title: x.title, meta: [x.orgs.join(', '), x.years] }))} />,
    },
    {
      id: 'resumes', table: 'Resumes', query: 'resume.resumes', icon: 'file',
      fields: [
        { col: 'Name', as: 'ResumeName', hint: true },
        { col: 'Summary', wide: true, hint: true },
        { col: 'IsDefault' },
        { col: 'Everything', virtual: { type: 'check' }, hint: true, table: false },
      ],
      defaults: (rows) => ({ IsDefault: rows.length ? 0 : 1, Everything: 1 }),
      toForm: () => ({ Everything: 0 }),
      after: (key, v, row, picks) => {
        const now = Date.now();
        /** @type {Change[]} */ const out = [];
        if (v.IsDefault && !row?.IsDefault) for (const p of picks['resume.names'] ?? []) if (p.key !== key) out.push({ o: 'set', t: 'Resumes', k: p.key, v: { IsDefault: 0 } });
        if (v.Everything) for (const e of picks['resume.entries'] ?? []) out.push({ o: 'put', t: 'ResumeItems', k: `${key}>${e.key}`, v: { ResumeID: key, [e.name]: e.key, SortOrder: 0, CreatedAt: now } }, { o: 'set', t: 'ResumeItems', k: `${key}>${e.key}`, v: { TrashedAt: null } });
        return out;
      },
      title: (r) => r.Name,
      badges: (r) => [r.IsDefault === 1 && { text: t('frame.resume.default'), tone: 'ok' }],
      meta: (r) => [counts([['jobs', r.Jobs], ['bullets', r.Achievements], ['skills', r.Skills], ['certs', r.Certs]]), r.Sent ? t('frame.resume.sentN', { n: r.Sent }) : null],
      text: (r) => r.Summary,
      links: (r) => [{ href: href(`/resume/print/${encodeURIComponent(r.key)}`), text: t('frame.resume.print'), icon: 'file' }],
    },
    {
      id: 'letters', table: 'CoverLetters', query: 'resume.letters', icon: 'mail',
      fields: [{ col: 'Name', as: 'LetterName' }, { col: 'Content', wide: true, hint: true }],
      title: (r) => r.Name,
      meta: (r) => [r.Sent ? t('frame.resume.sentN', { n: r.Sent }) : null],
      text: (r) => (r.Content && r.Content.length > 400 ? `${r.Content.slice(0, 400)}…` : r.Content),
      head: () => <Blanks />,
      actions: [{ id: 'copy', icon: 'copy', label: 'frame.resume.act.copy', run: async (r) => {
        try { await navigator.clipboard.writeText(r.Content ?? ''); say(t('frame.resume.letterCopied')); } catch { say(t('frame.resume.copyFailed')); }
        return [];
      } }],
    },
  ],
};

export function ResumeScreen() {
  useWords('resume');
  return <RecordsScreen m={RESUME} />;
}
