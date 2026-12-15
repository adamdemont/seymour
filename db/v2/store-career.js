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
const norm = (/** @type {string} */ s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** An organization's key from its name: the same name on two devices is one row. @param {string} name */
export const orgKey = (name) => `org:${norm(name)}`;
/** A skill's key from its name. @param {string} name */
export const skillKey = (name) => `skill:${norm(name)}`;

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

/** @typedef {{ title: string, org: { name: string, exists: boolean }, type?: string | null, start?: string | null, end?: string | null, location?: string | null, placeKey?: string | null, about?: string | null }} Job */

/** A job or role you held (Experience). @param {Job} j @param {number} now */
export function addJob(j, now) {
  const org = organization(j.org, now);
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([...org.changes, { o: 'put', t: 'PersonOrganizations', k: key, v: {
    PersonID: null, OrganizationID: org.key, JobTitle: cut(j.title, 200), EmploymentType: oneOf(EMPLOYMENT_TYPES, j.type, null), Description: cut(j.about, 4000),
    StartDate: date(j.start), EndDate: date(j.end), Location: cut(j.location, 200), PlaceKey: cut(j.placeKey, 80), CreatedAt: now,
  } }]) };
}
/** Changes to a job; an organization named anew is made too. @param {string} key @param {Job} j @param {number} now */
export function editJob(key, j, now) {
  const org = organization(j.org, now);
  return /** @type {Change[]} */ ([...org.changes, { o: 'set', t: 'PersonOrganizations', k: key, v: {
    OrganizationID: org.key, JobTitle: cut(j.title, 200), EmploymentType: oneOf(EMPLOYMENT_TYPES, j.type, null), Description: cut(j.about, 4000),
    StartDate: date(j.start), EndDate: date(j.end), Location: cut(j.location, 200), PlaceKey: cut(j.placeKey, 80),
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
    PersonID: null, CertificationID: certKey, Status: oneOf(CERT_STATUSES, c.status, 'Earned'), CredentialID: cut(c.credentialId, 120),
    IssueDate: date(c.issued), ExpirationDate: date(c.expires), CredentialURL: https(c.url), CreatedAt: now,
  } });
  return { key, changes };
}
/** @param {string} issuerKey @param {string} name */
export const certificationKey = (issuerKey, name) => `cert:${issuerKey.slice(4)}:${norm(name)}`;

/** @typedef {{ school: { name: string, exists: boolean, website?: string | null }, credential: string, start?: string | null, end?: string | null, expected?: string | null, honors?: string | null, about?: string | null, location?: string | null, placeKey?: string | null }} Schooling */

/** A school you went to (Schools). @param {Schooling} e @param {number} now */
export function addEducation(e, now) {
  const school = organization({ ...e.school, type: 'School' }, now);
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([...school.changes, { o: 'put', t: 'PersonEducation', k: key, v: {
    PersonID: null, OrganizationID: school.key, Credential: cut(e.credential, 200) ?? 'Coursework', StartDate: date(e.start), EndDate: date(e.end),
    ExpectedEndDate: date(e.expected), Honors: cut(e.honors, 200), Description: cut(e.about, 4000), Location: cut(e.location, 200), PlaceKey: cut(e.placeKey, 80), CreatedAt: now,
  } }]) };
}
/** Changes to a school entry. @param {string} key @param {Schooling} e @param {number} now */
export function editEducation(key, e, now) {
  const school = organization({ ...e.school, type: 'School' }, now);
  return /** @type {Change[]} */ ([...school.changes, { o: 'set', t: 'PersonEducation', k: key, v: {
    OrganizationID: school.key, Credential: cut(e.credential, 200) ?? 'Coursework', StartDate: date(e.start), EndDate: date(e.end), ExpectedEndDate: date(e.expected),
    Honors: cut(e.honors, 200), Description: cut(e.about, 4000), Location: cut(e.location, 200), PlaceKey: cut(e.placeKey, 80),
  } }]);
}

/** Any of these rows to the Trash. @param {'PersonOrganizations' | 'PersonSkills' | 'Achievements' | 'PersonCertifications' | 'PersonEducation'} table @param {string} key @param {number} now */
export const trashRow = (table, key, now) => /** @type {Change[]} */ ([{ o: 'set', t: table, k: key, v: { TrashedAt: now } }]);
