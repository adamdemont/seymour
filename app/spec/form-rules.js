// What a form's picks fill in and link to (Adam, December 19: "display relevant government-related
// jobs links and concatenate any URLs to filter for the chosen state... 100s or 1000s of examples
// where things like this can be used to auto-fill form fields based on selections"). Rules here
// apply by what a field is, not by module: every form with a state, a job title or a place gets
// them, in every module that has one, now and as modules are added.
//
// Every address is an official public page whose pattern was checked against the live site on
// December 19, 2026 (state codes and names come from app/us-places.js). Nothing is fetched: these
// are links the person opens, in a new tab. Their words are catalog keys (frame.formlink.*).

import { ISSUERS } from '../us-places.js';

/** A link a form shows: its address and its words (a catalog key and what fills it in). @typedef {{ href: string, word: string, vars?: { [name: string]: string } }} FormLink */
/** @typedef {{ col: string, list?: string, kind?: string, place?: string }} RuleField */

/** US states, DC and territories: code -> name. */
export const STATES = new Map(ISSUERS.filter((p) => p.key.startsWith('state:')).map((p) => [p.key.slice(-2).toUpperCase(), p.name]));

const enc = encodeURIComponent;
/** "New York" -> "new-york" (HUD's pages). */
const hyphened = (/** @type {string} */ name) => name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

/**
 * The US state a form names so far: a state picked from the list, a State column typed as its
 * code, or a place written "City, ST". Null when it names none.
 * @param {{ [col: string]: any }} v @param {readonly RuleField[]} fields
 */
export function stateOf(v, fields) {
  for (const f of fields) {
    const x = v[f.col];
    if (typeof x !== 'string' || !x) continue;
    if (f.list === 'states' || /(^|[a-z])State(ID|Code)?$/.test(f.col)) {
      const code = x.trim().toUpperCase();
      if (STATES.has(code)) return code;
    }
  }
  for (const f of fields) {
    const x = v[f.col];
    if ((f.kind !== 'place' && !f.place) || typeof x !== 'string') continue;
    const code = x.match(/,\s*([A-Za-z]{2})\s*$/)?.[1]?.toUpperCase();
    if (code && STATES.has(code)) return code;
  }
  return null;
}

/** The job title words a form names so far (a job title picked, or typed), for searches. @param {{ [col: string]: any }} v @param {readonly RuleField[]} fields @param {(list: string, value: string) => string | null} label */
function jobWords(v, fields, label) {
  for (const f of fields) {
    const x = v[f.col];
    if (typeof x !== 'string' || !x) continue;
    if (f.list === 'jobTitles' || f.list === 'occupations') return (label(f.list, x) ?? '').replace(/\s*\([\d-]+\)$/, '') || null;
    if (/^(JobTitle|Title|Position|Role)$/.test(f.col)) return x;
  }
  return null;
}

/** The detailed SOC code (29-1141) a form names so far. @param {{ [col: string]: any }} v @param {readonly RuleField[]} fields @param {(id: string) => string | null} socOf */
function socIn(v, fields, socOf) {
  for (const f of fields) {
    const x = v[f.col];
    if (typeof x !== 'string' || !x) continue;
    if (f.list === 'occupations' && /^\d\d-\d{4}$/.test(x)) return x;
    if (f.list === 'jobTitles') { const c = socOf(x); if (c && /^\d\d-\d{3}[1-9]$/.test(c)) return c; }
  }
  return null;
}

/**
 * Links by group, built from what the form says. `group` is the module's group; "any" applies
 * everywhere a state is named.
 * @type {{ groups: string[], needs: 'state' | 'job' | 'soc', link: (x: { st: string, name: string, job: string | null, soc: string | null }) => FormLink }[]}
 */
export const LINK_RULES = [
  // Jobs and pay, filtered to the state picked (and the job title, when there is one).
  { groups: ['career'], needs: 'state', link: ({ name, job }) => ({ href: `https://www.usajobs.gov/search/results/?${job ? `k=${enc(job)}&` : ''}l=${enc(name)}`, word: 'frame.formlink.usajobs', vars: { state: name } }) },
  { groups: ['career'], needs: 'state', link: ({ name, job }) => ({ href: `https://www.governmentjobs.com/jobs?${job ? `keyword=${enc(job)}&` : ''}location=${enc(name)}`, word: 'frame.formlink.govjobs', vars: { state: name } }) },
  { groups: ['career'], needs: 'state', link: ({ st, name }) => ({ href: `https://www.bls.gov/oes/current/oes_${st.toLowerCase()}.htm`, word: 'frame.formlink.blsPay', vars: { state: name } }) },
  { groups: ['career'], needs: 'state', link: ({ st, name }) => ({ href: `https://www.bls.gov/eag/eag.${st.toLowerCase()}.htm`, word: 'frame.formlink.blsEconomy', vars: { state: name } }) },
  { groups: ['career'], needs: 'state', link: () => ({ href: 'https://www.careeronestop.org/JobSearch/FindJobs/state-job-banks.aspx', word: 'frame.formlink.jobBank' }) },
  { groups: ['career'], needs: 'soc', link: ({ soc }) => ({ href: `https://www.onetonline.org/link/summary/${soc}.00`, word: 'frame.formlink.onet' }) },
  // Public help and civic life in the state picked.
  { groups: ['government', 'family', 'finances'], needs: 'state', link: () => ({ href: 'https://www.careeronestop.org/LocalHelp/UnemploymentBenefits/Find-Unemployment-Benefits.aspx', word: 'frame.formlink.unemployment' }) },
  { groups: ['government', 'home', 'finances'], needs: 'state', link: ({ name }) => ({ href: `https://www.hud.gov/states/${hyphened(name)}`, word: 'frame.formlink.hud', vars: { state: name } }) },
  { groups: ['government'], needs: 'state', link: ({ st, name }) => ({ href: `https://vote.gov/register/${st.toLowerCase()}`, word: 'frame.formlink.vote', vars: { state: name } }) },
  { groups: ['government'], needs: 'state', link: ({ name }) => ({ href: `https://ballotpedia.org/${enc(name.replace(/ /g, '_'))}`, word: 'frame.formlink.ballotpedia', vars: { state: name } }) },
  { groups: ['government', 'safety', 'home', 'local'], needs: 'state', link: ({ name }) => ({ href: `https://www.fema.gov/locations/${enc(name.toLowerCase())}`, word: 'frame.formlink.fema', vars: { state: name } }) },
  { groups: ['any'], needs: 'state', link: ({ st, name }) => ({ href: `https://www.census.gov/quickfacts/${st}`, word: 'frame.formlink.census', vars: { state: name } }) },
];

/**
 * Official state pages you gathered (scripts/import-list.mjs stateLinks; empty until then):
 * "OH.jobBank" -> [name, url]. Loaded once, the first time a form opens.
 * @type {Map<string, [string, string]>}
 */
export const STATE_LINKS = new Map();
let stateLinksLoaded = /** @type {Promise<void> | null} */ (null);
export function loadStateLinks() {
  stateLinksLoaded ??= import('../../core/lists/stateLinks.json').then((m) => {
    for (const [st, kind, name, url] of /** @type {string[][]} */ (m.default)) STATE_LINKS.set(`${st}.${kind}`, [name, url]);
  }, () => {});
  return stateLinksLoaded;
}
/** Which kinds of state page each group's forms show. */
const STATE_KINDS = /** @type {Record<string, string[]>} */ ({
  career: ['jobBank', 'unemployment', 'licensing'], government: ['unemployment', 'medicaid', 'snap', 'elections', 'unclaimedProperty', 'veterans', 'childSupport', 'housing'],
  finances: ['tax', 'unclaimedProperty', 'consumerProtection'], legal: ['courts', 'consumerProtection', 'businessSearch', 'childSupport'], business: ['businessSearch', 'tax', 'licensing'],
  health: ['medicaid', 'health'], family: ['childSupport', 'snap', 'education'], education: ['education'], home: ['utilities', 'housing'], local: ['dmv', 'parks', 'emergency'],
  safety: ['emergency', 'consumerProtection'], nature: ['parks'], technology: ['consumerProtection'],
});

/**
 * The links a form shows for what it says so far, for a module of this group.
 * @param {string} group @param {readonly RuleField[]} fields @param {{ [col: string]: any }} v
 * @param {{ label?: (list: string, value: string) => string | null, socOf?: (id: string) => string | null }} [lookup]
 * @returns {FormLink[]}
 */
export function linksFor(group, fields, v, lookup = {}) {
  const st = stateOf(v, fields);
  const job = jobWords(v, fields, lookup.label ?? (() => null));
  const soc = socIn(v, fields, lookup.socOf ?? (() => null));
  const name = st ? /** @type {string} */ (STATES.get(st)) : '';
  /** @type {FormLink[]} */ const out = [];
  for (const r of LINK_RULES) {
    if (!r.groups.includes(group) && !r.groups.includes('any')) continue;
    if (r.needs === 'state' && !st) continue;
    if (r.needs === 'soc' && !soc) continue;
    if (r.needs === 'job' && !job) continue;
    out.push(r.link({ st: st ?? '', name, job, soc }));
  }
  // The state's own pages, where you've gathered them (word: the page's own name).
  if (st) for (const kind of STATE_KINDS[group] ?? []) {
    const page = STATE_LINKS.get(`${st}.${kind}`);
    if (page) out.push({ href: page[1], word: 'frame.formlink.statePage', vars: { name: page[0], state: name } });
  }
  return out.filter((l, i) => out.findIndex((x) => x.href === l.href) === i);
}

/**
 * What picking a value fills in elsewhere in the same form, by what the fields are: a job title
 * fills its occupation (SOC), a place written "City, ST" fills a state field.
 * @param {RuleField} f @param {readonly RuleField[]} fields @param {{ socOf?: (id: string) => string | null }} [lookup]
 * @returns {((value: any, v: { [col: string]: any }) => { [col: string]: any } | null) | undefined}
 */
export function fillsFor(f, fields, lookup = {}) {
  const occupation = fields.find((x) => x.list === 'occupations');
  const state = fields.find((x) => x.list === 'states' || /(^|[a-z])State(ID|Code)?$/.test(x.col));
  if (f.list === 'jobTitles' && occupation) {
    return (value) => {
      const c = typeof value === 'string' ? lookup.socOf?.(value) : null;
      return c && /^\d\d-\d{3}[1-9]$/.test(c) ? { [occupation.col]: c } : null;
    };
  }
  if ((f.kind === 'place' || f.place) && state) {
    return (value) => {
      const code = typeof value === 'string' ? value.match(/,\s*([A-Za-z]{2})\s*$/)?.[1]?.toUpperCase() : null;
      return code && STATES.has(code) ? { [state.col]: code } : null;
    };
  }
  return undefined;
}
