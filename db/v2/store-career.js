// Career and education changes (Résumé and Schools; modules redesign, December 15), on
// commons 1.18.1's Organizations, PersonOrganizations, Skills, PersonSkills, Achievements,
// Certifications, PersonCertifications and PersonEducation. Each function returns changes for
// library.change(); none reads the library, so a caller says whether a named organization or
// skill is already there (a put would reset its other columns).

import { randomKey } from '../keys.js';

/** @typedef {import('./store.js').Change} Change */

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const date = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(d) ? d : null);
const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim().slice(0, 2000) : null);
/** A credential ID's last four characters only: the rest is never kept (CLAUDE.md, no secrets). @param {unknown} v */
export const lastFour = (v) => (typeof v === 'string' && v.replace(/\s/g, '') ? v.replace(/\s/g, '').slice(-4) : null);
const norm = (/** @type {string} */ s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** An organization's key from its name: the same name on two devices is one row. @param {string} name */
export const orgKey = (name) => `org:${norm(name)}`;
/** A skill's key from its name. @param {string} name */
export const skillKey = (name) => `skill:${norm(name)}`;

export const WORK_ARRANGEMENTS = /** @type {const} */ (['On-site', 'Hybrid', 'Remote']);
/** Where the work (or school) happens: remote keeps no place key, and says so when no location was typed.
 * @param {{ location?: string | null, placeKey?: string | null, arrangement?: string | null }} x @param {string} remoteWord */
function where(x, remoteWord) {
  const WorkArrangement = oneOf(WORK_ARRANGEMENTS, x.arrangement, null);
  const remote = WorkArrangement === 'Remote';
  return { Location: cut(x.location, 200) ?? (remote ? remoteWord : null), PlaceKey: remote ? null : cut(x.placeKey, 80), WorkArrangement };
}
export const EMPLOYMENT_TYPES = /** @type {const} */ (['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance', 'Volunteer']);
export const PROFICIENCIES = /** @type {const} */ (['Beginner', 'Intermediate', 'Advanced', 'Expert']);
export const ACHIEVEMENT_TYPES = /** @type {const} */ (['Accomplishment', 'Award', 'Project', 'Publication', 'Patent']);
export const CERT_STATUSES = /** @type {const} */ (['Earned', 'In Progress', 'Expired']);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string | null} */ fallback) => (list.includes(/** @type {any} */ (v)) ? /** @type {string} */ (v) : fallback);

/**
 * The organization by name, made when it isn't there yet.
 * @param {{ name: string, exists: boolean, type?: string | null, website?: string | null }} o @param {number} now
 * @returns {{ key: string, changes: Change[] }}
 */
export function organization(o, now) {
  const name = cut(o.name, 200);
  if (!name) throw new Error('An organization needs a name');
  const key = orgKey(name);
  return { key, changes: o.exists ? [] : [{ o: 'put', t: 'Organizations', k: key, v: { Name: name, OrganizationType: cut(o.type, 60), WebsiteURL: https(o.website), CreatedAt: now } }] };
}

/** @typedef {{ title: string, org: { name: string, exists: boolean }, type?: string | null, start?: string | null, end?: string | null, location?: string | null, placeKey?: string | null, arrangement?: string | null, about?: string | null }} Job */

/** A job or role you held (Experience). @param {Job} j @param {number} now */
export function addJob(j, now) {
  const org = organization(j.org, now);
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([...org.changes, { o: 'put', t: 'PersonOrganizations', k: key, v: {
    PersonID: null, OrganizationID: org.key, JobTitle: cut(j.title, 200), EmploymentType: oneOf(EMPLOYMENT_TYPES, j.type, null), Description: cut(j.about, 4000),
    StartDate: date(j.start), EndDate: date(j.end), ...where(j, 'Remote'), CreatedAt: now,
  } }]) };
}
/** Changes to a job; an organization named anew is made too. @param {string} key @param {Job} j @param {number} now */
export function editJob(key, j, now) {
  const org = organization(j.org, now);
  return /** @type {Change[]} */ ([...org.changes, { o: 'set', t: 'PersonOrganizations', k: key, v: {
    OrganizationID: org.key, JobTitle: cut(j.title, 200), EmploymentType: oneOf(EMPLOYMENT_TYPES, j.type, null), Description: cut(j.about, 4000),
    StartDate: date(j.start), EndDate: date(j.end), ...where(j, 'Remote'),
  } }]);
}

/** A skill you have, at a level; adding one you have changes its level. @param {{ name: string, exists: boolean, level?: string | null, years?: number | null, have: boolean }} s @param {number} now */
export function addSkill(s, now) {
  const name = cut(s.name, 120);
  if (!name) throw new Error('A skill needs a name');
  const key = skillKey(name);
  const level = { Proficiency: oneOf(PROFICIENCIES, s.level, null), YearsOfExperience: typeof s.years === 'number' && s.years >= 0 && s.years < 100 ? Math.round(s.years * 10) / 10 : null };
  /** @type {Change[]} */ const changes = s.exists ? [] : [{ o: 'put', t: 'Skills', k: key, v: { Name: name, CreatedAt: now } }];
  changes.push(s.have ? { o: 'set', t: 'PersonSkills', k: key, v: { ...level, TrashedAt: null } } : { o: 'put', t: 'PersonSkills', k: key, v: { PersonID: null, SkillID: key, ...level, CreatedAt: now } });
  return { key, changes };
}
/** @param {string} key @param {string | null} level */
export const skillLevel = (key, level) => /** @type {Change[]} */ ([{ o: 'set', t: 'PersonSkills', k: key, v: { Proficiency: oneOf(PROFICIENCIES, level, null) } }]);

/** @param {{ type: string, name: string, about?: string | null, date?: string | null, url?: string | null, jobKey?: string | null, schoolKey?: string | null }} a @param {number} now */
export function addAchievement(a, now) {
  const name = cut(a.name, 300);
  if (!name) throw new Error('An achievement needs a name');
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Achievements', k: key, v: {
    PersonID: null, PersonOrganizationID: a.jobKey ?? null, PersonEducationID: a.schoolKey ?? null, AchievementType: oneOf(ACHIEVEMENT_TYPES, a.type, 'Accomplishment'),
    Name: name, Description: cut(a.about, 4000), AchievedDate: date(a.date), URL: https(a.url), CreatedAt: now,
  } }]) };
}

/**
 * A certification you earned or are working on: the certification itself (by issuer and
 * name) is made when it isn't there; a renewal is a new row.
 * @param {{ name: string, abbreviation?: string | null, issuer: { name: string, exists: boolean }, certExists: boolean, status?: string | null, issued?: string | null, expires?: string | null, url?: string | null, credentialId?: string | null }} c @param {number} now
 */
export function addCertification(c, now) {
  const name = cut(c.name, 200);
  if (!name) throw new Error('A certification needs a name');
  const issuer = organization(c.issuer, now);
  const certKey = certificationKey(issuer.key, name);
  const key = randomKey();
  /** @type {Change[]} */ const changes = [...issuer.changes];
  if (!c.certExists) changes.push({ o: 'put', t: 'Certifications', k: certKey, v: { IssuingOrganizationID: issuer.key, Name: name, Abbreviation: cut(c.abbreviation, 30), Status: 'Active', CreatedAt: now } });
  changes.push({ o: 'put', t: 'PersonCertifications', k: key, v: {
    PersonID: null, CertificationID: certKey, Status: oneOf(CERT_STATUSES, c.status, 'Earned'), CredentialID: lastFour(c.credentialId),
    IssueDate: date(c.issued), ExpirationDate: date(c.expires), CredentialURL: https(c.url), CreatedAt: now,
  } });
  return { key, changes };
}
/** @param {string} issuerKey @param {string} name */
export const certificationKey = (issuerKey, name) => `cert:${issuerKey.slice(4)}:${norm(name)}`;

/** @typedef {{ school: { name: string, exists: boolean, website?: string | null }, credential: string, start?: string | null, end?: string | null, expected?: string | null, honors?: string | null, about?: string | null, location?: string | null, placeKey?: string | null, arrangement?: string | null }} Schooling */

/** A school you went to (Schools). @param {Schooling} e @param {number} now */
export function addEducation(e, now) {
  const school = organization({ ...e.school, type: 'School' }, now);
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([...school.changes, { o: 'put', t: 'PersonEducation', k: key, v: {
    PersonID: null, OrganizationID: school.key, Credential: cut(e.credential, 200) ?? 'Coursework', StartDate: date(e.start), EndDate: date(e.end),
    ExpectedEndDate: date(e.expected), Honors: cut(e.honors, 200), Description: cut(e.about, 4000), ...where(e, 'Online'), CreatedAt: now,
  } }]) };
}
/** Changes to a school entry. @param {string} key @param {Schooling} e @param {number} now */
export function editEducation(key, e, now) {
  const school = organization({ ...e.school, type: 'School' }, now);
  return /** @type {Change[]} */ ([...school.changes, { o: 'set', t: 'PersonEducation', k: key, v: {
    OrganizationID: school.key, Credential: cut(e.credential, 200) ?? 'Coursework', StartDate: date(e.start), EndDate: date(e.end), ExpectedEndDate: date(e.expected),
    Honors: cut(e.honors, 200), Description: cut(e.about, 4000), ...where(e, 'Online'),
  } }]);
}

/** Any of these rows to the Trash. @param {'PersonOrganizations' | 'PersonSkills' | 'Achievements' | 'PersonCertifications' | 'PersonEducation' | 'PersonCourses'} table @param {string} key @param {number} now */
export const trashRow = (table, key, now) => /** @type {Change[]} */ ([{ o: 'set', t: table, k: key, v: { TrashedAt: now } }]);

export const COURSE_STATUSES = /** @type {const} */ (['In Progress', 'Planned', 'Completed', 'Dropped']);
/** @param {string} orgK @param {string} name */
export const courseKey = (orgK, name) => `course:${orgK.slice(4)}:${norm(name)}`;
/**
 * A course you're taking or plan to: the course itself (by provider and name) is made when it
 * isn't there; taking it again is a new row (commons allows retakes).
 * @param {{ name: string, provider: { name: string, exists: boolean }, courseExists: boolean, url?: string | null, hours?: number | null, status?: string | null, start?: string | null, next?: string | null }} c @param {number} now
 */
export function addCourse(c, now) {
  const name = cut(c.name, 200);
  if (!name) throw new Error('A course needs a name');
  const provider = organization(c.provider, now);
  const ck = courseKey(provider.key, name);
  const key = randomKey();
  /** @type {Change[]} */ const changes = [...provider.changes];
  if (!c.courseExists) changes.push({ o: 'put', t: 'Courses', k: ck, v: { OrganizationID: provider.key, Name: name, CourseURL: https(c.url), DurationHours: typeof c.hours === 'number' && c.hours > 0 ? Math.round(c.hours * 10) / 10 : null, CreatedAt: now } });
  changes.push({ o: 'put', t: 'PersonCourses', k: key, v: { PersonID: null, CourseID: ck, Status: oneOf(COURSE_STATUSES, c.status, 'Planned'), StartDate: date(c.start), NextStep: cut(c.next, 200), ProgressPercent: c.status === 'In Progress' ? 0 : null, CreatedAt: now } });
  return { key, changes };
}
/** Where you are in a course: a percent and what's next. @param {string} key @param {{ percent?: number | null, next?: string | null }} p */
export function courseProgress(key, p) {
  /** @type {Record<string, any>} */ const v = {};
  if (p.percent !== undefined) v.ProgressPercent = p.percent == null ? null : Math.max(0, Math.min(100, Math.round(p.percent)));
  if (p.next !== undefined) v.NextStep = cut(p.next, 200);
  return /** @type {Change[]} */ ([{ o: 'set', t: 'PersonCourses', k: key, v }]);
}
/** A course's status; finishing dates it today, starting dates it if it wasn't. @param {string} key @param {string} status @param {string} today YYYY-MM-DD @param {string | null} started */
export function courseStatus(key, status, today, started) {
  const s = oneOf(COURSE_STATUSES, status, 'Planned');
  /** @type {Record<string, any>} */ const v = { Status: s, CompletedDate: s === 'Completed' ? today : null };
  if (s === 'In Progress' && !started) v.StartDate = today;
  if (s === 'Completed') v.ProgressPercent = 100;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'PersonCourses', k: key, v }]);
}
