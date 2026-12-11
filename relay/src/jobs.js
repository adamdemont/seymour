// Jobs (December 11; docs/modules/jobs.md): a company's open jobs from the job board it
// publishes, for the Jobs section. Greenhouse, Lever, Ashby, SmartRecruiters and Workable each publish a public list of
// a company's open jobs with no key, meant for careers pages and job sites to show. The
// relay asks once an hour for each board (Cloudflare's cache), names Seymour, and answers
// with every job cut to what Jobs shows: title, where, remote or not, team, pay when the
// board gives it, when it was posted, and its page. Nothing about who asked is sent.
//
//   GET /api/svc/jobs/board?ats=greenhouse|lever|ashby|smartrecruiters|workable&org=slug  →  { company, jobs: [...], credit }

import { USER_AGENT } from './fetcher.js';

export const JOBS = { cacheSeconds: 3600, keep: 1500, timeoutMs: 15_000 };
export const ATS = /** @type {const} */ (['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable']);
/** SmartRecruiters answers 100 jobs a page: at most this many pages. */
const SR_PAGES = 10;

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const str = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : null);
const when = (v) => { const n = typeof v === 'number' ? v : Date.parse(String(v ?? '')); return Number.isFinite(n) ? n : null; };
const https = (v) => { try { const u = new URL(String(v)); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
/** remote, hybrid or onsite, from what a board says. */
const placeKind = (v) => { const s = String(v ?? '').toLowerCase().replace(/[^a-z]/g, ''); return s === 'remote' ? 'remote' : s === 'hybrid' ? 'hybrid' : s === 'onsite' || s === 'inoffice' ? 'onsite' : null; };

/** Where a board's list is. @param {string} ats @param {string} org */
export function boardUrl(ats, org) {
  const o = encodeURIComponent(org);
  if (ats === 'greenhouse') return `https://boards-api.greenhouse.io/v1/boards/${o}/jobs`;
  if (ats === 'lever') return `https://api.lever.co/v0/postings/${o}?mode=json`;
  if (ats === 'smartrecruiters') return `https://api.smartrecruiters.com/v1/companies/${o}/postings?limit=100`;
  if (ats === 'workable') return `https://apply.workable.com/api/v1/widget/accounts/${o}`;
  return `https://api.ashbyhq.com/posting-api/job-board/${o}?includeCompensation=true`;
}

/**
 * A board's answer as Jobs shows it.
 * @param {string} ats @param {string} org @param {any} data
 * @returns {{ company: string | null, jobs: { id: string, title: string, where: string | null, kind: string | null, team: string | null, pay: string | null, type: string | null, posted: number | null, url: string | null }[] }}
 */
export function trimmedBoard(ats, org, data) {
  const jobs = [];
  let company = null;
  if (ats === 'greenhouse') {
    for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
      const title = str(j?.title, 200);
      if (!title || j?.id == null) continue;
      company ??= str(j.company_name, 120);
      const dept = (Array.isArray(j.metadata) ? j.metadata : []).find((m) => /department/i.test(String(m?.name)))?.value;
      const where = str(j.location?.name, 200);
      jobs.push({ id: String(j.id), title, where, kind: placeKind(where) ?? (/remote/i.test(where ?? '') ? 'remote' : null), team: str(Array.isArray(dept) ? dept[0] : dept, 120),
        pay: null, type: null, posted: when(j.first_published ?? j.updated_at), url: https(j.absolute_url) });
    }
  } else if (ats === 'lever') {
    for (const j of Array.isArray(data) ? data : []) {
      const title = str(j?.text, 200);
      if (!title || !j?.id) continue;
      const c = j.categories ?? {};
      const r = j.salaryRange;
      const pay = r && Number.isFinite(r.min) && Number.isFinite(r.max) ? `${r.currency ?? ''} ${Math.round(r.min).toLocaleString('en-US')} – ${Math.round(r.max).toLocaleString('en-US')}${r.interval ? ` ${String(r.interval).replace(/-/g, ' ')}` : ''}`.trim() : null;
      jobs.push({ id: String(j.id), title, where: str(c.location, 200), kind: placeKind(j.workplaceType), team: str(c.team, 120), pay, type: str(c.commitment, 60), posted: when(j.createdAt), url: https(j.hostedUrl) });
    }
  } else if (ats === 'smartrecruiters') {
    for (const j of Array.isArray(data?.content) ? data.content : []) {
      const title = str(j?.name, 200);
      if (!title || !j?.id) continue;
      company ??= str(j.company?.name, 120);
      const l = j.location ?? {};
      jobs.push({ id: String(j.id), title, where: str(l.fullLocation ?? [l.city, l.region, l.country?.toUpperCase()].filter(Boolean).join(', '), 200),
        kind: l.remote ? 'remote' : l.hybrid ? 'hybrid' : 'onsite', team: str(j.department?.label ?? j.function?.label, 120), pay: null,
        type: str(j.typeOfEmployment?.label, 60), posted: when(j.releasedDate), url: `https://jobs.smartrecruiters.com/${encodeURIComponent(j.company?.identifier ?? org)}/${encodeURIComponent(String(j.id))}` });
    }
  } else if (ats === 'workable') {
    company = str(data?.name, 120);
    for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
      const title = str(j?.title, 200);
      if (!title || !j?.shortcode) continue;
      jobs.push({ id: String(j.shortcode), title, where: str([j.city, j.state, j.country].filter(Boolean).join(', '), 200), kind: j.telecommuting ? 'remote' : null,
        team: str(j.department, 120), pay: null, type: str(j.employment_type, 60), posted: when(j.published_on ?? j.created_at), url: https(j.url ?? j.shortlink) });
    }
  } else {
    for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
      const title = str(j?.title, 200);
      if (!title || !j?.id || j.isListed === false) continue;
      jobs.push({ id: String(j.id), title, where: str(j.location, 200), kind: j.isRemote && placeKind(j.workplaceType) !== 'hybrid' ? 'remote' : placeKind(j.workplaceType), team: str(j.team ?? j.department, 120),
        pay: str(j.compensation?.compensationTierSummary, 120), type: str(String(j.employmentType ?? '').replace(/([a-z])([A-Z])/g, '$1-$2'), 60), posted: when(j.publishedAt), url: https(j.jobUrl) });
    }
  }
  jobs.sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0));
  return { company, jobs: jobs.slice(0, JOBS.keep) };
}

export async function jobsBoard(request, env, ctx, url) {
  const ats = url.searchParams.get('ats') ?? '';
  const org = (url.searchParams.get('org') ?? '').trim().toLowerCase();
  if (!ATS.includes(/** @type {any} */ (ats)) || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(org)) return answer({ error: 'invalid_request', error_description: 'Send ats (greenhouse, lever, ashby, smartrecruiters or workable) and the board’s name as org.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/jobs/board?v=1&ats=${ats}&org=${encodeURIComponent(org)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r;
  try {
    r = await fetch(boardUrl(ats, org), { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(JOBS.timeoutMs) });
  } catch { return answer({ error: 'unavailable', error_description: 'The job board didn’t answer.' }, 502); }
  if (r.status === 404) { r.body?.cancel(); return answer({ error: 'not_found', error_description: 'No job board by that name.' }, 404); }
  if (!r.ok) { r.body?.cancel(); return answer({ error: 'unavailable', error_description: `The job board answered ${r.status}.` }, 502); }
  let data = await r.json().catch(() => null);
  // SmartRecruiters answers a page at a time: ask for the rest, up to SR_PAGES pages.
  if (ats === 'smartrecruiters' && data && Array.isArray(data.content)) {
    const total = Math.min(Number(data.totalFound) || 0, SR_PAGES * 100);
    for (let offset = 100; offset < total; offset += 100) {
      const more = await fetch(`${boardUrl(ats, org)}&offset=${offset}`, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(JOBS.timeoutMs) })
        .then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (!Array.isArray(more?.content) || !more.content.length) break;
      data = { ...data, content: [...data.content, ...more.content] };
    }
  }
  const trimmed = trimmedBoard(ats, org, data);
  const body = { ...trimmed, credit: { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', smartrecruiters: 'SmartRecruiters', workable: 'Workable' }[ats] };
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${JOBS.cacheSeconds}`)));
  return answer(body);
}
