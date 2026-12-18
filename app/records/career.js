// Career's pure helpers (Jobs and Résumé, December 16), apart from the screens so they can be
// tested: pay as a posting writes it, LinkedIn slugs, people typed by name, and the link rows
// that keep an application's references, an interview's people and questions, and a résumé's
// entries in step with what a form picked.

import { createdKey } from '../record-save.js';

/** @typedef {import('../../db/v2/store.js').Change} Change */

/**
 * Pay as a posting writes it ("$60K - $70K a year", "$25/hr", "45,000"), as a range and how
 * often, as far as it says: the period only when the posting names one.
 * @param {string} s @returns {{ SalaryMin: number | null, SalaryMax: number | null, SalaryPeriod: 'Hourly' | 'Annual' | null }}
 */
export function readPay(s) {
  const nums = [...String(s).replace(/,/g, '').matchAll(/\$?\s*(\d+(?:\.\d+)?)\s*([kK])?/g)].map((m) => Number(m[1]) * (m[2] ? 1000 : 1)).filter((n) => n > 0);
  const period = /\b(hour|hourly|hr)\b/i.test(s) ? 'Hourly' : /\b(year|yearly|yr|annual|annually|salary)\b/i.test(s) ? 'Annual' : null;
  if (!nums.length) return { SalaryMin: null, SalaryMax: null, SalaryPeriod: period };
  return { SalaryMin: Math.min(...nums.slice(0, 2)), SalaryMax: Math.max(...nums.slice(0, 2)), SalaryPeriod: period };
}

/** A LinkedIn company or person slug from what's typed: a slug, or a link to the page. @param {unknown} s @param {'company' | 'in'} kind */
export const slugOf = (s, kind) => {
  const x = String(s ?? '').trim();
  if (!x) return null;
  const m = new RegExp(`linkedin\\.com/${kind}/([^/?#\\s]+)`, 'i').exec(x);
  const slug = (m ? decodeURIComponent(m[1]) : x).replace(/^@/, '').replace(/\/+$/, '');
  return /^[\w%.-]{1,100}$/u.test(slug) ? slug : null;
};

/** The key of a person typed by name (an interviewer, a reference, a supervisor). @param {string} name */
export const personKey = (name) => createdKey('person', name);
/** Names typed in one field, separated by commas or "and". @param {unknown} s */
export const namesIn = (s) => String(s ?? '').split(/\s*(?:,|;|\band\b)\s*/i).map((x) => x.trim().replace(/\s+/g, ' ').slice(0, 120)).filter(Boolean);

/**
 * Link rows kept in step with a list (an application's references, an interview's questions):
 * each one picked is put (or brought back), each one dropped goes to the Trash.
 * @param {string} table @param {string} from the row's key @param {string} fromCol @param {string} toCol
 * @param {string[] | null} now picked now, or null to leave them as they are @param {string[]} was @param {number} at
 */
export function linkRows(table, from, fromCol, toCol, now, was, at) {
  if (now == null) return [];
  /** @type {Change[]} */ const out = [];
  for (const k of now) if (!was.includes(k)) out.push({ o: 'put', t: table, k: `${from}>${k}`, v: { [fromCol]: from, [toCol]: k, CreatedAt: at }, }, { o: 'set', t: table, k: `${from}>${k}`, v: { TrashedAt: null } });
  for (const k of was) if (!now.includes(k)) out.push({ o: 'set', t: table, k: `${from}>${k}`, v: { TrashedAt: at } });
  return out;
}

/**
 * An entry kept on the résumés picked for it: a ResumeItems row ("<résumé>><entry>") for each
 * résumé picked, brought back if it was taken off, and taken off each one no longer picked.
 * @param {string} col the entry's column in ResumeItems @param {string} entry @param {string[] | null} now @param {string[]} was @param {number} at
 */
export function onResumes(col, entry, now, was, at) {
  if (now == null) return [];
  /** @type {Change[]} */ const out = [];
  for (const r of now) if (!was.includes(r)) out.push({ o: 'put', t: 'ResumeItems', k: `${r}>${entry}`, v: { ResumeID: r, [col]: entry, SortOrder: 0, CreatedAt: at } }, { o: 'set', t: 'ResumeItems', k: `${r}>${entry}`, v: { TrashedAt: null } });
  for (const r of was) if (!now.includes(r)) out.push({ o: 'set', t: 'ResumeItems', k: `${r}>${entry}`, v: { TrashedAt: at } });
  return out;
}


/**
 * How to reach someone, kept on the person (a reference, someone in your network): one email,
 * one phone and their LinkedIn, each brought back when typed again and sent to the Trash when
 * cleared. Values left out of the form (undefined) are left as they are.
 * @param {string} p the person's key @param {{ Email?: unknown, Phone?: unknown, LinkedIn?: unknown }} v
 * @param {{ Email?: string | null, Phone?: string | null } | null} row what the form showed @param {number} now
 */
export function reachRows(p, v, row, now) {
  /** @type {Change[]} */ const out = [];
  const email = typeof v.Email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.Email.trim()) ? v.Email.trim().toLowerCase() : null;
  if (email) out.push({ o: 'put', t: 'PersonEmails', k: `${p}>email`, v: { PersonID: p, Email: email, EmailType: 'Other', IsPrimary: 1, CreatedAt: now } }, { o: 'set', t: 'PersonEmails', k: `${p}>email`, v: { TrashedAt: null } });
  else if (row?.Email && v.Email == null) out.push({ o: 'set', t: 'PersonEmails', k: `${p}>email`, v: { TrashedAt: now } });
  const phone = typeof v.Phone === 'string' && /\d{3}/.test(v.Phone) ? v.Phone.trim() : null;
  if (phone) out.push({ o: 'put', t: 'PersonPhones', k: `${p}>phone`, v: { PersonID: p, Phone: phone, PhoneType: 'Other', IsPrimary: 1, CreatedAt: now } }, { o: 'set', t: 'PersonPhones', k: `${p}>phone`, v: { TrashedAt: null } });
  else if (row?.Phone && v.Phone == null) out.push({ o: 'set', t: 'PersonPhones', k: `${p}>phone`, v: { TrashedAt: now } });
  if (v.LinkedIn !== undefined) out.push({ o: 'set', t: 'People', k: p, v: { LinkedInSlug: slugOf(v.LinkedIn, 'in') } });
  return out;
}

/**
 * Where someone in your network works now: one PersonOrganizations row per person
 * ("work:<person key>"), on an organization picked by name or made from it, so Jobs can say
 * who you know at a company. Clearing the organization sends the row to the Trash.
 * @param {string} p the person's key @param {unknown} org the organization's name as typed @param {unknown} title
 * @param {{ OrgName?: string | null } | null} row @param {{ key: string, name: string }[]} orgs organizations you have
 * @param {(name: string) => string} keyOfOrg @param {number} now
 */
export function workRows(p, org, title, row, orgs, keyOfOrg, now) {
  /** @type {Change[]} */ const out = [];
  const k = `work:${p}`;
  const name = typeof org === 'string' ? org.trim().replace(/\s+/g, ' ').slice(0, 200) : '';
  if (!name) {
    if (row?.OrgName) out.push({ o: 'set', t: 'PersonOrganizations', k, v: { TrashedAt: now } });
    return out;
  }
  let ok = orgs.find((o) => o.name.toLowerCase() === name.toLowerCase())?.key;
  if (!ok) {
    ok = keyOfOrg(name);
    if (!orgs.some((o) => o.key === ok)) out.push({ o: 'put', t: 'Organizations', k: ok, v: { Name: name, OrganizationType: 'Company', CreatedAt: now } }, { o: 'set', t: 'Organizations', k: ok, v: { TrashedAt: null } });
  }
  const job = typeof title === 'string' && title.trim() ? title.trim().replace(/\s+/g, ' ').slice(0, 200) : null;
  out.push({ o: 'put', t: 'PersonOrganizations', k, v: { PersonID: p, OrganizationID: ok, JobTitle: job, CreatedAt: now } }, { o: 'set', t: 'PersonOrganizations', k, v: { TrashedAt: null } });
  return out;
}
