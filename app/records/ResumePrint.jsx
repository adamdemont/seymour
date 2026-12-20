// A résumé version as a page (Résumé > Résumés > Print or save as PDF, December 16): your name
// and ways to reach you (kept once, on every device), the version's summary, then the jobs,
// bullets, education, certifications and skills put on it, in the usual order. The browser's
// own Print makes the paper copy or the PDF; Copy as text gives the same in plain text, for a
// job site's text box. Nothing leaves the device.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from '../library.js';
import { route, href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { useWords } from '../words.js';
import { span, when } from '../partial-dates.js';
import { Empty } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { jobName } from './resume.jsx';

/** @typedef {{ name?: string, email?: string, phone?: string, location?: string, linkedin?: string }} Contact */

const json = (/** @type {unknown} */ s) => { try { const v = JSON.parse(String(s ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
const LEVEL = /** @type {Record<string, number>} */ ({ Expert: 0, Advanced: 1, Intermediate: 2, Beginner: 3 });

/**
 * What a version holds, in résumé order.
 * @param {{ Name: string, Summary: string | null }} r @param {any[]} items @param {{ jobs: any[], skills: any[], achievements: any[], certs: any[], schools: any[] }} all
 */
export function resumeParts(r, items, all) {
  const has = (/** @type {string} */ col, /** @type {string} */ key) => items.some((i) => i[col] === key);
  const jobs = all.jobs.filter((j) => has('jobKey', j.key));
  const achievements = all.achievements.filter((a) => has('achievementKey', a.key));
  const bulletsOf = (/** @type {string} */ job) => achievements.filter((a) => a.AchievementType === 'Accomplishment' && a.PersonOrganizationID === job);
  const loose = achievements.filter((a) => !(a.AchievementType === 'Accomplishment' && jobs.some((j) => j.key === a.PersonOrganizationID)));
  const skills = all.skills.filter((s) => has('skillKey', s.key)).sort((a, b) => (LEVEL[a.Proficiency] ?? 4) - (LEVEL[b.Proficiency] ?? 4));
  /** @type {Map<string, string[]>} */ const byCategory = new Map();
  for (const s of skills) { const c = s.Category ?? ''; byCategory.set(c, [...(byCategory.get(c) ?? []), s.SkillName]); }
  return {
    summary: r.Summary,
    jobs: jobs.map((j) => ({ key: j.key, name: jobName(j), when: span(j.StartDate, j.EndDate), about: j.Description, bullets: bulletsOf(j.key).map((a) => a.Name) })),
    schools: all.schools.filter((s) => has('schoolKey', s.key)).map((e) => ({ key: e.key, name: `${e.major ? t('frame.resume.degreeIn', { credential: e.credential, major: e.major }) : e.credential}, ${e.school}${e.location ? ` (${e.location})` : ''}`, when: !e.end && e.expected ? t('frame.resume.expected', { date: when(e.expected) }) : span(e.start, e.end), honors: e.honors })),
    certs: all.certs.filter((c) => has('certKey', c.key)).map((c) => ({ key: c.key, name: c.CertName, issuer: c.Issuer, when: c.IssueDate ? when(c.IssueDate) : '' })),
    achievements: loose.map((a) => ({ key: a.key, name: a.Name, when: a.AchievedDate ? when(a.AchievedDate) : '' })),
    skills: [...byCategory].map(([category, names]) => ({ category, names })),
  };
}

/** The same in plain text. @param {Contact} me @param {ReturnType<typeof resumeParts>} p */
export function resumeAsText(me, p) {
  const out = [];
  if (me.name) out.push(me.name);
  const reach = [me.email, me.phone, me.location, me.linkedin ? `linkedin.com/in/${me.linkedin}` : ''].filter(Boolean).join(' | ');
  if (reach) out.push(reach);
  if (out.length) out.push('');
  if (p.summary) out.push(p.summary, '');
  const head = (/** @type {string} */ k) => out.push(t(k).toUpperCase());
  if (p.jobs.length) {
    head('frame.resume.tab.experience');
    for (const j of p.jobs) out.push('', j.name, ...(j.when ? [j.when] : []), ...(j.about ? [j.about] : []), ...j.bullets.map((b) => `• ${b}`));
    out.push('');
  }
  if (p.schools.length) { head('frame.resume.education'); for (const e of p.schools) out.push('', e.name, ...[e.when, e.honors].filter(Boolean)); out.push(''); }
  if (p.certs.length) { head('frame.resume.tab.certifications'); out.push(...p.certs.map((c) => [c.name, c.issuer, c.when].filter(Boolean).join(', ')), ''); }
  if (p.achievements.length) { head('frame.resume.tab.achievements'); out.push(...p.achievements.map((a) => `• ${a.name}${a.when ? ` (${a.when})` : ''}`), ''); }
  if (p.skills.length) { head('frame.resume.tab.skills'); out.push(...p.skills.map((s) => (s.category ? `${s.category}: ${s.names.join(', ')}` : s.names.join(', '))), ''); }
  return `${out.join('\n').trim()}\n`;
}

export function ResumePrintScreen() {
  const ready = useWords('resume');
  const key = decodeURIComponent(route.value.params.key ?? '');
  const resumes = /** @type {any[] | null} */ (useQuery('resume.resumes').result.value ?? null);
  const items = /** @type {any[] | null} */ (useQuery('resume.items', { resume: key }).result.value ?? null);
  const jobs = /** @type {any[] | null} */ (useQuery('resume.jobs').result.value ?? null);
  const skills = /** @type {any[] | null} */ (useQuery('resume.skills').result.value ?? null);
  const achievements = /** @type {any[] | null} */ (useQuery('resume.achievements').result.value ?? null);
  const certs = /** @type {any[] | null} */ (useQuery('resume.certs').result.value ?? null);
  const schools = /** @type {any[] | null} */ (useQuery('career.schools').result.value ?? null);
  const [editing, setEditing] = useState(false);
  if (!ready || !resumes || !items || !jobs || !skills || !achievements || !certs || !schools) return <div class="fr-screen fr-cv" />;
  const r = resumes.find((x) => x.key === key);
  if (!r) return <div class="fr-screen fr-cv"><Empty title={t('frame.resume.gone.title')} text={t('frame.resume.gone.text')}><a class="fr-btn fr-btn--primary" href={href('/resume/resumes')}>{t('frame.resume.tab.resumes')}</a></Empty></div>;
  const me = /** @type {Contact} */ (pref('resume.contact') ?? {});
  const p = resumeParts(r, items, { jobs, skills, achievements, certs, schools });
  const empty = !p.jobs.length && !p.schools.length && !p.certs.length && !p.achievements.length && !p.skills.length;
  const copy = async () => { try { await navigator.clipboard.writeText(resumeAsText(me, p)); say(t('frame.resume.copied')); } catch { say(t('frame.resume.copyFailed')); } };
  return (
    <div class="fr-screen fr-cv">
      <div class="fr-cv__bar">
        <a class="fr-btn fr-btn--quiet" href={href('/resume/resumes')}><Icon name="back" />{t('frame.resume.tab.resumes')}</a>
        <span class="fr-cv__grow" />
        <button type="button" class="fr-btn" aria-expanded={editing} onClick={() => setEditing(!editing)}><Icon name="user" />{t('frame.resume.contact')}</button>
        <button type="button" class="fr-btn" onClick={copy}><Icon name="copy" />{t('frame.resume.copy')}</button>
        <button type="button" class="fr-btn fr-btn--primary" onClick={() => window.print()}><Icon name="download" />{t('frame.resume.printGo')}</button>
      </div>
      {editing && <ContactForm me={me} onDone={() => setEditing(false)} />}
      <p class="fr-hint fr-cv__note">{t('frame.resume.printNote', { name: r.Name })}</p>
      <article class="fr-cv__page" aria-label={r.Name}>
        <header class="fr-cv__head">
          <h1 class="fr-cv__name">{me.name || t('frame.resume.yourName')}</h1>
          <p class="fr-cv__reach">{[me.email, me.phone, me.location, me.linkedin ? `linkedin.com/in/${me.linkedin}` : ''].filter(Boolean).join(' · ')}</p>
        </header>
        {p.summary && <p class="fr-cv__summary">{p.summary}</p>}
        {empty && <p class="fr-hint">{t('frame.resume.printEmpty')}</p>}
        {p.jobs.length > 0 && (
          <section class="fr-cv__part"><h2>{t('frame.resume.tab.experience')}</h2>
            {p.jobs.map((j) => (
              <div key={j.key} class="fr-cv__entry">
                <div class="fr-cv__line"><strong>{j.name}</strong><span>{j.when}</span></div>
                {j.about && <p class="fr-cv__about">{j.about}</p>}
                {j.bullets.length > 0 && <ul>{j.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
              </div>
            ))}
          </section>
        )}
        {p.schools.length > 0 && (
          <section class="fr-cv__part"><h2>{t('frame.resume.education')}</h2>
            {p.schools.map((e) => <div key={e.key} class="fr-cv__entry"><div class="fr-cv__line"><strong>{e.name}</strong><span>{e.when}</span></div>{e.honors && <p class="fr-cv__about">{e.honors}</p>}</div>)}
          </section>
        )}
        {p.certs.length > 0 && (
          <section class="fr-cv__part"><h2>{t('frame.resume.tab.certifications')}</h2>
            <ul>{p.certs.map((c) => <li key={c.key}>{[c.name, c.issuer, c.when].filter(Boolean).join(', ')}</li>)}</ul>
          </section>
        )}
        {p.achievements.length > 0 && (
          <section class="fr-cv__part"><h2>{t('frame.resume.tab.achievements')}</h2>
            <ul>{p.achievements.map((a) => <li key={a.key}>{a.name}{a.when ? ` (${a.when})` : ''}</li>)}</ul>
          </section>
        )}
        {p.skills.length > 0 && (
          <section class="fr-cv__part"><h2>{t('frame.resume.tab.skills')}</h2>
            {p.skills.map((s) => <p key={s.category} class="fr-cv__skills">{s.category && <strong>{s.category}: </strong>}{s.names.join(', ')}</p>)}
          </section>
        )}
      </article>
    </div>
  );
}

/** Your name and ways to reach you, kept once for every résumé. @param {{ me: Contact, onDone: () => void }} props */
function ContactForm({ me, onDone }) {
  const [v, setV] = useState({ name: me.name ?? '', email: me.email ?? '', phone: me.phone ?? '', location: me.location ?? '', linkedin: me.linkedin ?? '' });
  const field = (/** @type {keyof typeof v} */ k, /** @type {'text' | 'email' | 'tel'} */ type, /** @type {number} */ max) => (
    <label class="fr-formfield"><span class="fr-label">{t(`frame.resume.me.${k}`)}</span>
      <input class="fr-input" type={/** @type {any} */ (type)} value={v[k]} maxLength={max} autoComplete={{ name: 'name', email: 'email', phone: 'tel', location: 'address-level2', linkedin: 'off' }[k]}
        onInput={(e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value })} /></label>
  );
  return (
    <form class="fr-setcard fr-cv__contact" onSubmit={async (e) => {
      e.preventDefault();
      const slug = v.linkedin.trim().replace(/^.*linkedin\.com\/in\//i, '').replace(/[/?#].*$/, '');
      await setPref('resume.contact', { name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(), location: v.location.trim(), linkedin: slug });
      say(t('frame.resume.contactSaved'));
      onDone();
    }}>
      <p class="fr-hint">{t('frame.resume.contactHelp')}</p>
      <div class="fr-cv__fields">
        {field('name', 'text', 120)}{field('email', 'email', 254)}{field('phone', 'tel', 40)}{field('location', 'text', 120)}{field('linkedin', 'text', 200)}
      </div>
      <p class="fr-records__tools"><button type="submit" class="fr-btn fr-btn--primary">{t('frame.resume.save')}</button><button type="button" class="fr-btn" onClick={onDone}>{t('frame.form.later')}</button></p>
    </form>
  );
}
