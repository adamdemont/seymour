// Jobs (December 11; docs/modules/jobs.md): the pure parts. Which board a careers link is,
// which jobs match what you're looking for, the stages a job moves through, and the CSV of
// what you're tracking. Pure, so tests run it in Node.

export const BOARDS = /** @type {const} */ (['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable']);

/** Stages in order; the first four are still going. */
export const STAGES = /** @type {const} */ (['Saved', 'Applied', 'Interviewing', 'Offer', 'Accepted', 'Declined', 'Rejected', 'Withdrawn']);
export const ACTIVE = ['Saved', 'Applied', 'Interviewing', 'Offer'];
export const isStage = (/** @type {unknown} */ s) => STAGES.includes(/** @type {any} */ (s));

/**
 * A company's board from a careers link (or "greenhouse:acme"): Greenhouse's
 * boards.greenhouse.io/acme or job-boards.greenhouse.io/acme, Lever's jobs.lever.co/acme,
 * Ashby's jobs.ashbyhq.com/acme, SmartRecruiters' jobs.smartrecruiters.com/Acme, Workable's
 * apply.workable.com/acme. Null for anything else.
 * @param {string} text @returns {{ ats: string, org: string } | null}
 */
export function boardOf(text) {
  const s = String(text ?? '').trim();
  const pair = /^(greenhouse|lever|ashby|smartrecruiters|workable)\s*[:/]\s*([a-z0-9][a-z0-9._-]*)$/i.exec(s);
  if (pair) return { ats: pair[1].toLowerCase(), org: pair[2].toLowerCase() };
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  const org = (parts[0] === 'embed' ? u.searchParams.get('for') : parts[0]) ?? u.searchParams.get('for');
  if (!org || !/^[a-z0-9][a-z0-9._-]{0,79}$/i.test(org)) return null;
  if (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io' || host === 'boards.eu.greenhouse.io' || host === 'job-boards.eu.greenhouse.io') return { ats: 'greenhouse', org: org.toLowerCase() };
  if (host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') return { ats: 'lever', org: org.toLowerCase() };
  if (host === 'jobs.ashbyhq.com') return { ats: 'ashby', org: org.toLowerCase() };
  if (host === 'jobs.smartrecruiters.com' || host === 'careers.smartrecruiters.com') return { ats: 'smartrecruiters', org: org.toLowerCase() };
  if (host === 'apply.workable.com' && org !== 'j' && org !== 'api') return { ats: 'workable', org: org.toLowerCase() };
  return null;
}

/** A name for a board that didn't say its company's: "acme-labs" → "Acme Labs". */
export const nameOf = (/** @type {string} */ org) => org.split(/[-_.]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/** @typedef {{ id: string, title: string, where: string | null, kind: string | null, team: string | null, pay: string | null, type: string | null, posted: number | null, url: string | null, company?: string, board?: string }} Job */

/** US states by name, so "florida" finds "Fort Myers, FL". */
const STATES = Object.fromEntries('alabama al alaska ak arizona az arkansas ar california ca colorado co connecticut ct delaware de florida fl georgia ga hawaii hi idaho id illinois il indiana in iowa ia kansas ks kentucky ky louisiana la maine me maryland md massachusetts ma michigan mi minnesota mn mississippi ms missouri mo montana mt nebraska ne nevada nv new_hampshire nh new_jersey nj new_mexico nm new_york ny north_carolina nc north_dakota nd ohio oh oklahoma ok oregon or pennsylvania pa rhode_island ri south_carolina sc south_dakota sd tennessee tn texas tx utah ut vermont vt virginia va washington wa west_virginia wv wisconsin wi wyoming wy'
  .split(' ').reduce((/** @type {string[][]} */ a, w, i, all) => (i % 2 ? a : [...a, [w.replace('_', ' '), all[i + 1]]]), []));
/** Whether a place holds the words: each word, or a state's name as its two letters. @param {string} place @param {string} words */
function placeHas(place, words) {
  const state = STATES[words.trim()];
  if (state && new RegExp(`(^|[^a-z])${state}([^a-z]|$)`).test(place)) return true;
  return words.split(/[,\s]+/).filter(Boolean).every((w) => place.includes(w));
}

const fold = (/** @type {string | null | undefined} */ s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/**
 * The jobs that match: every word in the title, team or company; the place words in where it
 * is (a remote job matches any place unless "remote only" is asked); remote only; posted
 * within some days; one company.
 * @param {Job[]} jobs @param {{ q?: string, where?: string, remote?: boolean, days?: number, board?: string | null, now?: number }} f
 */
export function matching(jobs, f) {
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  const where = fold(f.where).trim();
  const after = f.days ? (f.now ?? Date.now()) - f.days * 86_400_000 : 0;
  return jobs.filter((j) => {
    if (f.board && j.board !== f.board) return false;
    if (f.remote && j.kind !== 'remote') return false;
    if (after && (j.posted ?? 0) < after) return false;
    const about = fold(`${j.title} ${j.team ?? ''} ${j.company ?? ''} ${j.type ?? ''}`);
    if (!words.every((w) => about.includes(w))) return false;
    if (where) {
      if (!placeHas(fold(j.where), where) && !(j.kind === 'remote' && !f.remote)) return false;
    }
    return true;
  });
}

const cell = (/** @type {unknown} */ v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const day = (/** @type {number | null} */ at) => (at ? new Date(at).toISOString().slice(0, 10) : '');

/**
 * What you're tracking as CSV, for a spreadsheet: one row a job, with a header row.
 * @param {{ title: string, company: string | null, location: string | null, url: string | null, pay: string | null, stage: string, stageAt: number | null, appliedAt: number | null, nextStep: string | null, nextAt: number | null, contact: string | null, notes: string | null }[]} rows
 * @param {string[]} header
 */
export function csvOf(rows, header) {
  const lines = [header.map(cell).join(',')];
  for (const r of rows) lines.push([r.title, r.company, r.location, r.stage, day(r.stageAt), day(r.appliedAt), r.nextStep, day(r.nextAt), r.pay, r.contact, r.notes, r.url].map(cell).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

/* Remote job boards (Round 2, December 16; app/remote-jobs.js) */

/** @typedef {Job & { company: string | null, source: string, via: string, viaUrl: string }} RemoteJob */

const plain = (/** @type {unknown} */ s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The boards' answers as one list: newest first, a job on two boards (the same title at the same
 * company) once, from the board that posted it first.
 * @param {{ source: string, jobs: any[], credit: { name: string, url: string } }[]} answers @returns {RemoteJob[]}
 */
export function mergeRemote(answers) {
  /** @type {Map<string, RemoteJob>} */ const by = new Map();
  for (const a of answers) {
    for (const j of a.jobs ?? []) {
      const k = `${plain(j.title)}|${plain(j.company)}`;
      const job = { ...j, source: a.source, via: a.credit.name, viaUrl: a.credit.url };
      const was = by.get(k);
      if (!was || (j.posted ?? Infinity) < (was.posted ?? Infinity)) by.set(k, was ? { ...job, posted: was.posted ?? j.posted } : job);
    }
  }
  return [...by.values()].sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0));
}

/** Words that mean a job is open to people anywhere. */
const ANYWHERE = /\b(anywhere|worldwide|global|world)\b/;
/**
 * Whether you can take a remote job from where you live: it's open anywhere, or where it's
 * open names your words ("usa", "united states", "florida").
 * @param {{ where: string | null }} j @param {string} where
 */
export function openTo(j, where) {
  const w = plain(where);
  if (!w) return true;
  const place = plain(j.where);
  if (!place || ANYWHERE.test(place)) return true;
  const us = /^(us|usa|united states|america)$/.test(w) || /\b(us|usa|united states)\b/.test(w);
  if (us && /\b(us|usa|united states|north america|americas)\b/.test(place)) return true;
  return w.split(' ').every((x) => place.includes(x));
}
