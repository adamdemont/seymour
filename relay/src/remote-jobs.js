// Remote job boards (Round 2, December 16; docs/modules/jobs.md): open jobs from five boards
// that publish a free public list with no key, for Jobs > Openings. Each board's own rules are
// kept: Remotive at most four times a day (its whole list is kept six hours), Jobicy at most
// once an hour, Himalayas' search kept a day (its data changes daily), Remote OK and Arbeitnow
// an hour. Every job links to the board's own page (Himalayas: its applicationLink), and the
// answer names the board, which Seymour shows as "via Remotive". Jobs are only shown to the
// person searching, never passed on to another job board or marked up as JobPosting data.
// Nothing about who asked is sent; the words searched go only to Himalayas, whose search is
// the only way to reach its whole list.
//
//   GET /api/svc/jobs/remote?source=remotive|remoteok|jobicy|himalayas|arbeitnow&q=words
//     →  { jobs: [...], credit: { name, url } }

import { USER_AGENT } from './fetcher.js';

export const SOURCES = /** @type {const} */ (['remotive', 'remoteok', 'jobicy', 'himalayas', 'arbeitnow']);
/** Each board: where its list is, how long it's kept, its name and home page. */
export const BOARDS = {
  remotive: { url: () => 'https://remotive.com/api/remote-jobs', keep: 6 * 3600, name: 'Remotive', home: 'https://remotive.com' },
  remoteok: { url: () => 'https://remoteok.com/api', keep: 3600, name: 'Remote OK', home: 'https://remoteok.com' },
  jobicy: { url: () => 'https://jobicy.com/api/jobs?count=200', keep: 3600, name: 'Jobicy', home: 'https://jobicy.com' },
  himalayas: { url: (/** @type {string} */ q) => (q ? `https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&page=1` : 'https://himalayas.app/jobs/api?limit=20'), keep: 24 * 3600, name: 'Himalayas', home: 'https://himalayas.app' },
  arbeitnow: { url: () => 'https://www.arbeitnow.com/api/job-board-api', keep: 3600, name: 'Arbeitnow', home: 'https://www.arbeitnow.com' },
};
/** At most this many jobs in an answer, newest first. */
export const SHOW = 200;
const TIMEOUT = 20_000;

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const str = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : null);
const text = (v, max = 300) => str(String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"'), max);
const https = (v) => { try { const u = new URL(String(v)); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
const when = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  const n = Date.parse(String(v ?? ''));
  return Number.isFinite(n) ? n : null;
};
const money = (n) => Math.round(Number(n)).toLocaleString('en-US');
/** Pay from a low and high number: "$90,000 – $120,000 a year". */
const range = (lo, hi, cur, per) => {
  const a = Number(lo) > 0 ? Number(lo) : null, b = Number(hi) > 0 ? Number(hi) : null;
  if (!a && !b) return null;
  const sign = !cur || cur === 'USD' ? '$' : `${cur} `;
  const span = a && b && a !== b ? `${sign}${money(a)} – ${sign}${money(b)}` : `${sign}${money(a ?? b)}`;
  const p = String(per ?? '').toLowerCase();
  return `${span}${/hour/.test(p) ? ' an hour' : /month/.test(p) ? ' a month' : /year|annual/.test(p) ? ' a year' : ''}`;
};
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : typeof v === 'string' && v ? [v] : []);

/**
 * A board's answer as Openings shows it: title, company, where it may be done from, remote or
 * not, kind of work, pay, when, the board's page, and words to match a search against (its tags).
 * @param {string} source @param {any} data
 * @returns {{ id: string, title: string, company: string | null, where: string | null, kind: string | null, team: string | null, pay: string | null, type: string | null, posted: number | null, url: string | null, tags: string }[]}
 */
export function trimmedRemote(source, data) {
  const out = [];
  if (source === 'remotive') {
    for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
      const title = str(j?.title, 200);
      if (!title || j?.id == null) continue;
      out.push({ id: String(j.id), title, company: str(j.company_name, 120), where: str(j.candidate_required_location, 200), kind: 'remote', team: str(j.category, 120),
        pay: str(j.salary, 120), type: str(String(j.job_type ?? '').replace(/_/g, '-'), 60), posted: when(j.publication_date), url: https(j.url), tags: list(j.tags).join(' ') });
    }
  } else if (source === 'remoteok') {
    for (const j of Array.isArray(data) ? data : []) {
      const title = text(j?.position, 200);
      if (!title || j?.id == null) continue; // the first entry is the board's legal notice
      out.push({ id: String(j.id), title, company: text(j.company, 120), where: str(j.location, 200), kind: 'remote', team: null,
        pay: range(j.salary_min, j.salary_max, 'USD', 'year'), type: null, posted: when(j.epoch ?? j.date), url: https(j.url), tags: list(j.tags).join(' ') });
    }
  } else if (source === 'jobicy') {
    for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
      const title = text(j?.jobTitle, 200);
      if (!title || j?.id == null) continue;
      out.push({ id: String(j.id), title, company: text(j.companyName, 120), where: str(j.jobGeo, 200), kind: 'remote', team: str(list(j.jobIndustry).map((x) => text(x)).join(', '), 120),
        pay: range(j.salaryMin ?? j.annualSalaryMin, j.salaryMax ?? j.annualSalaryMax, j.salaryCurrency, j.salaryPeriod ?? 'year'), type: str(list(j.jobType).join(', '), 60),
        posted: when(j.pubDate), url: https(j.url), tags: [j.jobLevel, ...list(j.jobIndustry)].filter(Boolean).join(' ') });
    }
  } else if (source === 'himalayas') {
    for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
      const title = str(j?.title, 200);
      const id = j?.guid ?? j?.applicationLink;
      if (!title || !id) continue;
      const where = list(j.locationRestrictions).map((x) => str(x, 60)).filter(Boolean).join(', ');
      out.push({ id: String(id), title, company: str(j.companyName, 120), where: where || 'Anywhere', kind: 'remote', team: str(list(j.categories).join(', ').replace(/-/g, ' '), 120),
        pay: range(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod), type: str(j.employmentType, 60), posted: when(j.pubDate), url: https(j.applicationLink), tags: list(j.seniority).join(' ') });
    }
  } else if (source === 'arbeitnow') {
    for (const j of Array.isArray(data?.data) ? data.data : []) {
      const title = str(j?.title, 200);
      if (!title || !j?.slug) continue;
      out.push({ id: String(j.slug), title, company: str(j.company_name, 120), where: str(j.location, 200), kind: j.remote ? 'remote' : null, team: null,
        pay: null, type: str(list(j.job_types).join(', '), 60), posted: when(j.created_at), url: https(j.url), tags: list(j.tags).join(' ') });
    }
  }
  return out.sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0));
}

const fold = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
/** The jobs with every word searched in their title, company, kind of work or tags. @param {ReturnType<typeof trimmedRemote>} jobs @param {string} q */
export function matchingRemote(jobs, q) {
  const words = fold(q).split(/[\s,]+/).filter(Boolean);
  if (!words.length) return jobs;
  return jobs.filter((j) => { const hay = fold(`${j.title} ${j.company ?? ''} ${j.team ?? ''} ${j.tags}`); return words.every((w) => hay.includes(w)); });
}

/** A board's list (Himalayas: one search's), trimmed, from Cloudflare's cache or the board. */
async function listOf(source, q, origin, ctx) {
  const board = BOARDS[source];
  const own = source === 'himalayas' ? fold(q).trim() : '';
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${origin}/api/svc/jobs/remote?v=1&source=${source}&list=${encodeURIComponent(own)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return /** @type {any[]} */ (await kept.json());
  const r = await fetch(board.url(own), { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) { r.body?.cancel(); const e = new Error(String(r.status)); /** @type {any} */ (e).status = r.status; throw e; }
  const jobs = trimmedRemote(source, await r.json().catch(() => null));
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(jobs, 200, `public, max-age=${board.keep}`)));
  return jobs;
}

export async function remoteJobs(request, env, ctx, url) {
  const source = url.searchParams.get('source') ?? '';
  const q = (url.searchParams.get('q') ?? '').trim().replace(/\s+/g, ' ');
  if (!SOURCES.includes(/** @type {any} */ (source)) || q.length > 80) return answer({ error: 'invalid_request', error_description: `Send source (${SOURCES.join(', ')}) and at most 80 characters of words as q.` }, 400);
  const board = BOARDS[source];
  let jobs;
  try {
    jobs = await listOf(source, q, url.origin, ctx);
  } catch (e) {
    return answer({ error: 'unavailable', error_description: `${board.name} didn’t answer${/** @type {any} */ (e)?.status ? ` (${/** @type {any} */ (e).status})` : ''}.` }, 502);
  }
  const found = matchingRemote(jobs, q);
  // A short browser cache too: the same search typed again within ten minutes asks nobody.
  return answer({ jobs: found.slice(0, SHOW).map(({ tags, ...j }) => j), total: found.length, credit: { name: board.name, url: board.home } }, 200, 'private, max-age=600');
}
