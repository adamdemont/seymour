// Jobs (December 11): a company's open jobs from its public Greenhouse, Lever or Ashby
// board, cut to what the Jobs section shows, asked with Seymour named, only from the app.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { trimmedBoard, boardUrl } from '../src/jobs.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const app = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' };
const get = (path, headers = app) => worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });

let seen;
beforeEach(() => {
  seen = [];
  delete globalThis.caches;
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    const u = new URL(String(url));
    if (u.pathname.includes('nobody')) return new Response('nope', { status: 404 });
    if (u.hostname === 'boards-api.greenhouse.io') return Response.json({ jobs: [
      { id: 1, title: 'Engineer', company_name: 'Acme', location: { name: 'Remote - US' }, first_published: '2026-12-01T00:00:00Z', absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/1', metadata: [{ name: 'Department', value: 'Platform' }] },
      { id: 2, title: 'Designer', company_name: 'Acme', location: { name: 'Austin, TX' }, updated_at: '2026-12-05T00:00:00Z', absolute_url: 'javascript:alert(1)' },
      { title: 'no id' },
    ], meta: { total: 2 } });
    return Response.json([]);
  };
});

test('Greenhouse jobs: newest first, where, remote, team, page; only https pages', async () => {
  const res = await get('/api/svc/jobs/board?ats=greenhouse&org=Acme');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.company, 'Acme');
  assert.equal(body.credit, 'Greenhouse');
  assert.deepEqual(body.jobs.map((j) => j.title), ['Designer', 'Engineer']);
  assert.equal(body.jobs[1].kind, 'remote');
  assert.equal(body.jobs[1].team, 'Platform');
  assert.equal(body.jobs[0].url, null);
  assert.equal(seen[0].url, 'https://boards-api.greenhouse.io/v1/boards/acme/jobs');
  assert.match(seen[0].h.get('user-agent'), /Seymour/);
});

test('a board that isn’t there, a bad name, and asks from outside the app', async () => {
  assert.equal((await get('/api/svc/jobs/board?ats=lever&org=nobody')).status, 404);
  assert.equal((await get('/api/svc/jobs/board?ats=workday&org=acme')).status, 400);
  assert.equal((await get('/api/svc/jobs/board?ats=lever&org=../x')).status, 400);
  assert.notEqual((await get('/api/svc/jobs/board?ats=lever&org=acme', { 'sec-fetch-site': 'cross-site' })).status, 200);
});

test('Lever and Ashby answers trimmed the same way', () => {
  const lever = trimmedBoard('lever', 'x', [{ id: 'a', text: 'Analyst', categories: { location: 'NYC', team: 'Ops', commitment: 'Full-time' }, workplaceType: 'hybrid', createdAt: 5, hostedUrl: 'https://jobs.lever.co/x/a', salaryRange: { min: 90000, max: 120000, currency: 'USD', interval: 'per-year-salary' } }]);
  assert.deepEqual(lever.jobs[0], { id: 'a', title: 'Analyst', where: 'NYC', kind: 'hybrid', team: 'Ops', pay: 'USD 90,000 – 120,000 per year salary', type: 'Full-time', posted: 5, url: 'https://jobs.lever.co/x/a' });
  const ashby = trimmedBoard('ashby', 'x', { jobs: [
    { id: 'b', title: 'PM', location: 'Remote', isRemote: true, workplaceType: 'Remote', team: 'Product', employmentType: 'FullTime', publishedAt: '2026-12-01T00:00:00Z', jobUrl: 'https://jobs.ashbyhq.com/x/b', compensation: { compensationTierSummary: '$150K – $180K' } },
    { id: 'c', title: 'Hidden', isListed: false },
  ] });
  assert.equal(ashby.jobs.length, 1);
  assert.equal(ashby.jobs[0].kind, 'remote');
  assert.equal(ashby.jobs[0].type, 'Full-Time');
  assert.equal(ashby.jobs[0].pay, '$150K – $180K');
  const sr = trimmedBoard('smartrecruiters', 'boschgroup', { totalFound: 1, content: [{ id: '74', name: 'Electrical Engineer', company: { identifier: 'BoschGroup', name: 'Bosch Group' },
    location: { fullLocation: 'Roseville, CA, United States', remote: false, hybrid: true }, function: { label: 'Engineering' }, typeOfEmployment: { label: 'Full-time' }, releasedDate: '2026-12-11T22:03:47Z' }] });
  assert.equal(sr.company, 'Bosch Group');
  assert.deepEqual(sr.jobs[0], { id: '74', title: 'Electrical Engineer', where: 'Roseville, CA, United States', kind: 'hybrid', team: 'Engineering', pay: null, type: 'Full-time', posted: Date.parse('2026-12-11T22:03:47Z'), url: 'https://jobs.smartrecruiters.com/BoschGroup/74' });
  const wk = trimmedBoard('workable', 'skroutz', { name: 'Skroutz', jobs: [{ title: 'Forklift Operator', shortcode: 'C58', city: 'Aspropyrgos', state: 'Attica', country: 'Greece', telecommuting: false, department: 'FBS', employment_type: 'Full-time', published_on: '2026-12-02', url: 'https://apply.workable.com/j/C58' }] });
  assert.equal(wk.company, 'Skroutz');
  assert.deepEqual([wk.jobs[0].where, wk.jobs[0].kind, wk.jobs[0].url], ['Aspropyrgos, Attica, Greece', null, 'https://apply.workable.com/j/C58']);
  assert.equal(boardUrl('ashby', 'x'), 'https://api.ashbyhq.com/posting-api/job-board/x?includeCompensation=true');
});
