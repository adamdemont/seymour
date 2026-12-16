// Résumé (Career; modules redesign, December 15; prototype "Résumé"): what you've done, kept
// once and used everywhere. Tabs Experience, Skills, Achievements (with certifications) and
// Titles (each title you've held, from Experience). Every job reads "Job title, Organization
// (Location)" (Adam, round 2). Copy as text makes a plain résumé to paste anywhere.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, span } from '../partial-dates.js';
import * as career from '@db/v2/store-career.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { PlaceField } from '../PlaceField.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';

/** @typedef {{ key: string, title: string | null, org: string, orgKey: string, type: string | null, about: string | null, start: string | null, end: string | null, location: string | null, placeKey: string | null, arrangement: string | null }} Job */
/** @typedef {{ key: string, name: string, level: string | null, years: number | null, trashed: number }} Skill */
/** @typedef {{ key: string, type: string, name: string, about: string | null, date: string | null, url: string | null, jobTitle: string | null, jobOrg: string | null }} Achievement */
/** @typedef {{ key: string, certKey: string, name: string, abbr: string | null, issuer: string, status: string, credentialId: string | null, issued: string | null, expires: string | null, url: string | null }} Cert */

const TABS = /** @type {const} */ (['experience', 'skills', 'achievements', 'titles']);
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const LEVEL_BARS = /** @type {Record<string, number>} */ ({ Beginner: 1, Intermediate: 2, Advanced: 3, Expert: 4 });

/** Adam's format: Job title, Organization (Location). @param {Pick<Job, 'title' | 'org' | 'location'>} j */
export const jobName = (j) => `${j.title ? `${j.title}, ` : ''}${j.org}${j.location ? ` (${j.location})` : ''}`;

/** A plain-text résumé from what's here. @param {Job[]} jobs @param {Skill[]} skills @param {Achievement[]} achievements @param {Cert[]} certs @param {{ school: string, location: string | null, credential: string, start: string | null, end: string | null, expected: string | null, honors: string | null }[]} [schools] */
export function resumeText(jobs, skills, achievements, certs, schools = []) {
  const out = [];
  if (jobs.length) {
    out.push(t('frame.resume.tab.experience').toUpperCase());
    for (const j of jobs) out.push('', jobName(j), ...[span(j.start, j.end)].filter(Boolean), ...(j.about ? j.about.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (l.startsWith('-') || l.startsWith('•') ? l : `• ${l}`)) : []));
    out.push('');
  }
  if (schools.length) {
    out.push(t('frame.resume.education').toUpperCase());
    for (const e of schools) out.push('', `${e.credential}, ${e.school}${e.location ? ` (${e.location})` : ''}`, ...[!e.end && e.expected ? t('frame.resume.expected', { date: when(e.expected) }) : span(e.start, e.end), e.honors].filter(Boolean));
    out.push('');
  }
  const mine = skills.filter((s) => !s.trashed);
  if (mine.length) out.push(t('frame.resume.tab.skills').toUpperCase(), mine.map((s) => s.name).join(', '), '');
  if (certs.length) out.push(t('frame.resume.certs').toUpperCase(), ...certs.filter((c) => c.status !== 'Expired').map((c) => [c.name, c.issuer, c.issued ? when(c.issued) : ''].filter(Boolean).join(', ')), '');
  if (achievements.length) out.push(t('frame.resume.tab.achievements').toUpperCase(), ...achievements.map((a) => `• ${a.name}${a.date ? ` (${when(a.date)})` : ''}`), '');
  return out.join('\n').trim() + '\n';
}

export function ResumeScreen() {
  const ready = useWords('resume');
  const jobs = /** @type {Job[] | null} */ (useQuery('career.jobs').result.value ?? null);
  const skills = /** @type {Skill[] | null} */ (useQuery('career.skills').result.value ?? null);
  const achievements = /** @type {Achievement[] | null} */ (useQuery('career.achievements').result.value ?? null);
  const certs = /** @type {Cert[] | null} */ (useQuery('career.certs').result.value ?? null);
  const schools = /** @type {any[]} */ (useQuery('career.schools').result.value ?? []);
  const [adding, setAdding] = useState(/** @type {'' | 'job' | 'skill' | 'achievement' | 'cert'} */ (''));
  const [editing, setEditing] = useState(/** @type {Job | null} */ (null));
  const tab = TABS.find((x) => x === route.value.params.tab) ?? 'experience';
  if (!ready || !jobs || !skills || !achievements || !certs) return <div class="fr-screen fr-resume fr-g-career" />;
  const mySkills = skills.filter((s) => !s.trashed);
  const titles = titlesOf(jobs);
  const copy = async () => {
    try { await navigator.clipboard.writeText(resumeText(jobs, skills, achievements, certs, schools)); say(t('frame.resume.copied')); } catch { say(t('frame.resume.copyFailed')); }
  };
  const addLabel = { experience: 'addJob', skills: 'addSkill', achievements: 'addAchievement', titles: 'addJob' }[tab];
  return (
    <div class="fr-screen fr-resume fr-g-career">
      <ScreenHead title={t('frame.section.resume')} sub={t('frame.resume.sub')}
        actions={<>
          <button type="button" class="fr-btn" onClick={copy} disabled={!jobs.length && !mySkills.length}><Icon name="copy" />{t('frame.resume.copy')}</button>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(tab === 'skills' ? 'skill' : tab === 'achievements' ? 'achievement' : 'job')}><Icon name="plus" />{t(`frame.resume.${addLabel}`)}</button>
        </>} />
      <ModuleTabs base="/resume" module="career" label={t('frame.section.resume')} current={tab}
        tabs={[{ id: 'experience', label: t('frame.resume.tab.experience'), n: jobs.length }, { id: 'skills', label: t('frame.resume.tab.skills'), n: mySkills.length },
          { id: 'achievements', label: t('frame.resume.tab.achievements'), n: achievements.length + certs.length }, { id: 'titles', label: t('frame.resume.tab.titles'), n: titles.length }]} />
      <JobForm key={editing?.key ?? 'new'} open={adding === 'job' || !!editing} job={editing} onClose={() => { setAdding(''); setEditing(null); }} />
      <SkillForm open={adding === 'skill'} skills={skills} onClose={() => setAdding('')} />
      <AchievementForm open={adding === 'achievement'} jobs={jobs} onClose={() => setAdding('')} />
      <CertForm open={adding === 'cert'} onClose={() => setAdding('')} />
      {tab === 'experience' && (jobs.length ? <ul class="fr-resume__list">{jobs.map((j) => <JobRow key={j.key} j={j} onEdit={() => setEditing(j)} />)}</ul>
        : <Empty title={t('frame.resume.empty.experience.title')} text={t('frame.resume.empty.experience.text')} />)}
      {tab === 'skills' && (mySkills.length ? <ul class="fr-resume__skills">{mySkills.map((s) => <SkillRow key={s.key} s={s} />)}</ul>
        : <Empty title={t('frame.resume.empty.skills.title')} text={t('frame.resume.empty.skills.text')} />)}
      {tab === 'achievements' && <>
        <section class="fr-resume__group" aria-labelledby="fr-certs">
          <div class="fr-resume__grouphead"><h2 id="fr-certs">{t('frame.resume.certs')}</h2><button type="button" class="fr-btn" onClick={() => setAdding('cert')}><Icon name="plus" />{t('frame.resume.addCert')}</button></div>
          {certs.length ? <ul class="fr-resume__list">{certs.map((c) => <CertRow key={c.key} c={c} />)}</ul> : <p class="fr-resume__hint">{t('frame.resume.empty.certs')}</p>}
        </section>
        <section class="fr-resume__group" aria-labelledby="fr-ach">
          <div class="fr-resume__grouphead"><h2 id="fr-ach">{t('frame.resume.tab.achievements')}</h2></div>
          {achievements.length ? <ul class="fr-resume__list">{achievements.map((a) => <AchievementRow key={a.key} a={a} />)}</ul> : <p class="fr-resume__hint">{t('frame.resume.empty.achievements')}</p>}
        </section>
      </>}
      {tab === 'titles' && (titles.length ? (
        <ul class="fr-resume__list">{titles.map((x) => (
          <li key={x.title} class="fr-resume__row"><div><div class="fr-resume__name">{x.title}</div><div class="fr-resume__meta">{[x.orgs.join(', '), x.years].filter(Boolean).join(' · ')}</div></div></li>
        ))}</ul>
      ) : <Empty title={t('frame.resume.empty.titles.title')} text={t('frame.resume.empty.titles.text')} />)}
    </div>
  );
}

/** Each title you've held, once, with where and the years it spans. @param {Job[]} jobs */
function titlesOf(jobs) {
  /** @type {Map<string, { title: string, orgs: string[], from: string | null, to: string | null, now: boolean }>} */ const by = new Map();
  for (const j of jobs) {
    if (!j.title) continue;
    const k = j.title.toLowerCase();
    const x = by.get(k) ?? { title: j.title, orgs: [], from: null, to: null, now: false };
    if (!x.orgs.includes(j.org)) x.orgs.push(j.org);
    if (j.start && (!x.from || j.start < x.from)) x.from = j.start;
    if (!j.end) x.now = true; else if (!x.to || j.end > x.to) x.to = j.end;
    by.set(k, x);
  }
  return [...by.values()].map((x) => ({ title: x.title, orgs: x.orgs, years: x.from ? span(x.from.slice(0, 4), x.now ? null : x.to?.slice(0, 4) ?? null) : '' }));
}

/** @param {{ j: Job, onEdit: () => void }} props */
function JobRow({ j, onEdit }) {
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">{jobName(j)}</div>
        <div class="fr-resume__meta">{[span(j.start, j.end), j.type ? t(`frame.resume.types.${j.type}`) : ''].filter(Boolean).join(' · ')}</div>
        {j.about && <ul class="fr-resume__points">{j.about.split('\n').map((l) => l.replace(/^[-•]\s*/, '').trim()).filter(Boolean).map((l, i) => <li key={i}>{l}</li>)}</ul>}
      </div>
      <div class="fr-resume__acts">
        <button type="button" class="fr-btn" onClick={onEdit}><Icon name="edit" />{t('frame.resume.edit')}</button>
        <ConfirmButton icon="trash" label={t('frame.resume.remove')} confirm={t('frame.resume.removeConfirm')} onConfirm={() => trash('PersonOrganizations', j.key, jobName(j))} />
      </div>
    </li>
  );
}

const trash = (/** @type {Parameters<typeof career.trashRow>[0]} */ table, /** @type {string} */ key, /** @type {string} */ name) => {
  library.change(career.trashRow(table, key, Date.now()));
  say(t('frame.resume.removed', { name }), () => restoreRow(table, key), t('frame.undo'));
};

/** @param {{ s: Skill }} props */
function SkillRow({ s }) {
  const n = LEVEL_BARS[s.level ?? ''] ?? 0;
  return (
    <li class="fr-resume__skill">
      <span class="fr-resume__name">{s.name}</span>
      <span class="fr-resume__level" aria-hidden="true">{[1, 2, 3, 4].map((i) => <span key={i} class={i <= n ? 'is-on' : ''} />)}</span>
      <select class="fr-select" aria-label={t('frame.resume.levelOf', { name: s.name })} value={s.level ?? ''} onChange={(e) => library.change(career.skillLevel(s.key, val(e) || null))}>
        <option value="">{t('frame.resume.noLevel')}</option>
        {career.PROFICIENCIES.map((p) => <option key={p} value={p}>{t(`frame.resume.levels.${p}`)}</option>)}
      </select>
      <button type="button" class="fr-iconbtn" aria-label={t('frame.resume.removeSkill', { name: s.name })} onClick={() => trash('PersonSkills', s.key, s.name)}><Icon name="close" /></button>
    </li>
  );
}

/** @param {{ a: Achievement }} props */
function AchievementRow({ a }) {
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a> : a.name}</div>
        <div class="fr-resume__meta">{[t(`frame.resume.achTypes.${a.type}`), a.date ? when(a.date) : '', a.jobTitle || a.jobOrg ? [a.jobTitle, a.jobOrg].filter(Boolean).join(', ') : ''].filter(Boolean).join(' · ')}</div>
        {a.about && <p class="fr-resume__about">{a.about}</p>}
      </div>
      <div class="fr-resume__acts"><ConfirmButton icon="trash" label={t('frame.resume.remove')} confirm={t('frame.resume.removeConfirm')} onConfirm={() => trash('Achievements', a.key, a.name)} /></div>
    </li>
  );
}

/** In its last six months. @param {number | null} days */
const renewSoon = (days) => days != null && days >= 0 && !(days > 180);

/** @param {{ c: Cert }} props */
function CertRow({ c }) {
  const days = c.expires ? Math.round((new Date(c.expires).getTime() - Date.now()) / 86_400_000) : null;
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">{c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer">{c.name}</a> : c.name}</div>
        <div class="fr-resume__meta">{[c.issuer, t(`frame.resume.certStatus.${c.status}`), c.issued ? t('frame.resume.issued', { date: when(c.issued) }) : '',
          c.expires ? t(days != null && days < 0 ? 'frame.resume.expired' : 'frame.resume.expires', { date: when(c.expires) }) : ''].filter(Boolean).join(' · ')}</div>
      </div>
      {renewSoon(days) && <span class="fr-resume__soon">{t('frame.resume.renewSoon')}</span>}
      <div class="fr-resume__acts"><ConfirmButton icon="trash" label={t('frame.resume.remove')} confirm={t('frame.resume.removeConfirm')} onConfirm={() => trash('PersonCertifications', c.key, c.name)} /></div>
    </li>
  );
}

/** Organizations already here, by key, to know which names are new. */
function useOrgKeys() {
  const orgs = /** @type {{ key: string, name: string }[]} */ (useQuery('career.orgs').result.value ?? []);
  return { orgs, has: (/** @type {string} */ name) => orgs.some((o) => o.key === career.orgKey(name)) };
}

/** Add or change a job. @param {{ open: boolean, job: Job | null, onClose: () => void }} props */
function JobForm({ open, job, onClose }) {
  const { orgs, has } = useOrgKeys();
  const [title, setTitle] = useState(job?.title ?? '');
  const [org, setOrg] = useState(job?.org ?? '');
  const [type, setType] = useState(job?.type ?? 'Full-time');
  const [start, setStart] = useState(job?.start?.slice(0, 7) ?? '');
  const [end, setEnd] = useState(job?.end?.slice(0, 7) ?? '');
  const [location, setLocation] = useState(job?.location ?? '');
  const [placeKey, setPlaceKey] = useState(job?.placeKey ?? null);
  const [arrangement, setArrangement] = useState(job?.arrangement ?? '');
  const [about, setAbout] = useState(job?.about ?? '');
  const reset = () => { setTitle(''); setOrg(''); setType('Full-time'); setStart(''); setEnd(''); setLocation(''); setPlaceKey(null); setArrangement(''); setAbout(''); };
  const save = () => {
    const j = { title, org: { name: org, exists: has(org) }, type, start: start || null, end: end || null, location, placeKey, arrangement: arrangement || null, about };
    const now = Date.now();
    library.change(job ? career.editJob(job.key, j, now) : career.addJob(j, now).changes);
    say(t(job ? 'frame.resume.saved' : 'frame.resume.added', { name: jobName({ title, org: org.trim(), location: location.trim() || (arrangement === 'Remote' ? 'Remote' : '') }) }));
    if (!job) reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-jobform" title={t(job ? 'frame.resume.editJob' : 'frame.resume.addJob')} onSubmit={save} onClear={reset}
      submit={t(job ? 'frame.resume.save' : 'frame.resume.add')} canSubmit={!!org.trim() && !!title.trim()}>
      <Field label={t('frame.resume.title')}><input class="fr-input" type="text" value={title} maxLength={200} required autoComplete="off" placeholder={t('frame.resume.titlePlaceholder')} onInput={(e) => setTitle(val(e))} /></Field>
      <Field label={t('frame.resume.org')}>
        <input class="fr-input" type="text" value={org} maxLength={200} required autoComplete="off" list="fr-orgs" onInput={(e) => setOrg(val(e))} />
        <datalist id="fr-orgs">{orgs.map((o) => <option key={o.key} value={o.name} />)}</datalist>
      </Field>
      <Field label={t('frame.resume.arrangement')}>
        <select class="fr-select" value={arrangement} onChange={(e) => setArrangement(val(e))}>
          <option value="">{t('frame.resume.arrangementNone')}</option>
          {career.WORK_ARRANGEMENTS.map((x) => <option key={x} value={x}>{t(`frame.resume.arrangements.${x}`)}</option>)}
        </select>
      </Field>
      <PlaceField id="fr-job-where" label={t('frame.resume.location')} value={location} placeKey={placeKey} onChange={(l, k) => { setLocation(l); setPlaceKey(k); }} />
      <Field label={t('frame.resume.type')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{career.EMPLOYMENT_TYPES.map((x) => <option key={x} value={x}>{t(`frame.resume.types.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.resume.start')}><input class="fr-input" type="month" value={start} onInput={(e) => setStart(val(e))} /></Field>
      <Field label={t('frame.resume.end')} hint={t('frame.resume.endHelp')}><input class="fr-input" type="month" value={end} onInput={(e) => setEnd(val(e))} /></Field>
      <Field label={t('frame.resume.about')} wide hint={t('frame.resume.aboutHelp')}><textarea value={about} maxLength={4000} onInput={(e) => setAbout(val(e))} /></Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, skills: Skill[], onClose: () => void }} props */
function SkillForm({ open, skills, onClose }) {
  const names = /** @type {{ key: string, name: string }[]} */ (useQuery('career.skillNames').result.value ?? []);
  const [name, setName] = useState('');
  const [level, setLevel] = useState('Intermediate');
  const [years, setYears] = useState('');
  const reset = () => { setName(''); setLevel('Intermediate'); setYears(''); };
  const save = () => {
    const key = career.skillKey(name);
    library.change(career.addSkill({ name, exists: names.some((n) => n.key === key), have: skills.some((s) => s.key === key), level, years: years ? Number(years) : null }, Date.now()).changes);
    say(t('frame.resume.added', { name: name.trim() }));
    reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-skillform" title={t('frame.resume.addSkill')} onSubmit={save} onClear={reset} submit={t('frame.resume.add')} canSubmit={!!name.trim()}>
      <Field label={t('frame.resume.skill')}>
        <input class="fr-input" type="text" value={name} maxLength={120} required autoComplete="off" list="fr-skills" placeholder={t('frame.resume.skillPlaceholder')} onInput={(e) => setName(val(e))} />
        <datalist id="fr-skills">{names.map((n) => <option key={n.key} value={n.name} />)}</datalist>
      </Field>
      <Field label={t('frame.resume.level')}>
        <select class="fr-select" value={level} onChange={(e) => setLevel(val(e))}>{career.PROFICIENCIES.map((p) => <option key={p} value={p}>{t(`frame.resume.levels.${p}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.resume.years')}><input class="fr-input" type="number" inputMode="decimal" min="0" max="60" step="0.5" value={years} onInput={(e) => setYears(val(e))} /></Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, jobs: Job[], onClose: () => void }} props */
function AchievementForm({ open, jobs, onClose }) {
  const [type, setType] = useState('Accomplishment');
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [job, setJob] = useState('');
  const [url, setUrl] = useState('');
  const [about, setAbout] = useState('');
  const reset = () => { setType('Accomplishment'); setName(''); setDate(''); setJob(''); setUrl(''); setAbout(''); };
  const save = () => {
    library.change(career.addAchievement({ type, name, date: date || null, jobKey: job || null, url, about }, Date.now()).changes);
    say(t('frame.resume.added', { name: name.trim() }));
    reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-achform" title={t('frame.resume.addAchievement')} onSubmit={save} onClear={reset} submit={t('frame.resume.add')} canSubmit={!!name.trim()}>
      <Field label={t('frame.resume.achName')} wide><input class="fr-input" type="text" value={name} maxLength={300} required autoComplete="off" placeholder={t('frame.resume.achPlaceholder')} onInput={(e) => setName(val(e))} /></Field>
      <Field label={t('frame.resume.achType')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{career.ACHIEVEMENT_TYPES.map((x) => <option key={x} value={x}>{t(`frame.resume.achTypes.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.resume.when')}><input class="fr-input" type="month" value={date} onInput={(e) => setDate(val(e))} /></Field>
      <Field label={t('frame.resume.atJob')}>
        <select class="fr-select" value={job} onChange={(e) => setJob(val(e))}>
          <option value="">{t('frame.resume.noJob')}</option>
          {jobs.map((j) => <option key={j.key} value={j.key}>{jobName(j)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.resume.link')}><input class="fr-input" type="url" value={url} placeholder="https://" onInput={(e) => setUrl(val(e))} /></Field>
      <Field label={t('frame.resume.achAbout')} wide><textarea value={about} maxLength={4000} onInput={(e) => setAbout(val(e))} /></Field>
    </FormSheet>
  );
}

/** @param {{ open: boolean, onClose: () => void }} props */
function CertForm({ open, onClose }) {
  const { has } = useOrgKeys();
  const certs = /** @type {{ key: string }[]} */ (useQuery('career.certNames').result.value ?? []);
  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [status, setStatus] = useState('Earned');
  const [issued, setIssued] = useState('');
  const [expires, setExpires] = useState('');
  const [url, setUrl] = useState('');
  const reset = () => { setName(''); setIssuer(''); setStatus('Earned'); setIssued(''); setExpires(''); setUrl(''); };
  const save = () => {
    const certKey = career.certificationKey(career.orgKey(issuer), name);
    library.change(career.addCertification({ name, issuer: { name: issuer, exists: has(issuer) }, certExists: certs.some((c) => c.key === certKey), status, issued: issued || null, expires: expires || null, url }, Date.now()).changes);
    say(t('frame.resume.added', { name: name.trim() }));
    reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-certform" title={t('frame.resume.addCert')} onSubmit={save} onClear={reset} submit={t('frame.resume.add')} canSubmit={!!name.trim() && !!issuer.trim()}>
      <Field label={t('frame.resume.certName')}><input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" placeholder="CompTIA A+" onInput={(e) => setName(val(e))} /></Field>
      <Field label={t('frame.resume.certIssuer')}><input class="fr-input" type="text" value={issuer} maxLength={200} required autoComplete="off" placeholder="CompTIA" onInput={(e) => setIssuer(val(e))} /></Field>
      <Field label={t('frame.resume.certStatusLabel')}>
        <select class="fr-select" value={status} onChange={(e) => setStatus(val(e))}>{career.CERT_STATUSES.map((x) => <option key={x} value={x}>{t(`frame.resume.certStatus.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.resume.issuedLabel')}><input class="fr-input" type="date" value={issued} onInput={(e) => setIssued(val(e))} /></Field>
      <Field label={t('frame.resume.expiresLabel')}><input class="fr-input" type="date" value={expires} onInput={(e) => setExpires(val(e))} /></Field>
      <Field label={t('frame.resume.verify')} wide><input class="fr-input" type="url" value={url} placeholder="https://" onInput={(e) => setUrl(val(e))} /></Field>
    </FormSheet>
  );
}
