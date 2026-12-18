// Remote job boards (Round 2, December 16): five boards' free lists, cut to what Openings
// shows, searched by words, each board named; only Himalayas is sent the words searched, and
// each board's list is kept as long as its rules ask.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { trimmedRemote, matchingRemote, BOARDS } from '../src/remote-jobs.js';

const O = 'https://seymourfeeds.com';
const env = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const app = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' };
const get = (path, headers = app) => worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });

const FEEDS = {
  'remotive.com': { 'job-count': 2, jobs: [
    { id: 11, url: 'https://remotive.com/remote-jobs/software-dev/data-analyst-11', title: 'Data Analyst', company_name: 'Northwind', category: 'Data', job_type: 'full_time', publication_date: '2026-12-10T08:00:00', candidate_required_location: 'USA', salary: '$80k - $95k', tags: ['sql'] },
    { id: 12, url: 'javascript:alert(1)', title: 'Support Lead', company_name: 'Initech', publication_date: '2026-12-12T08:00:00', candidate_required_location: 'Worldwide' },
  ] },
  'remoteok.com': [{ legal: 'API Terms of Service: link back and mention Remote OK.' },
    { id: '21', epoch: 1_765_500_000, position: 'Senior Data &amp; ML Engineer', company: 'Globex', location: 'Worldwide', tags: ['python'], salary_min: 120000, salary_max: 150000, url: 'https://remoteok.com/remote-jobs/21' }],
  'jobicy.com': { jobs: [{ id: 31, url: 'https://jobicy.com/jobs/31-analyst', jobTitle: 'Marketing Analyst', companyName: 'Hooli', jobIndustry: ['Marketing &amp; Sales'], jobType: ['full-time'], jobGeo: 'USA', jobLevel: 'Midweight', pubDate: '2026-12-11 10:00:00', salaryMin: 60000, salaryMax: 70000, salaryCurrency: 'USD', salaryPeriod: 'year' }] },
  'himalayas.app': { jobs: [{ guid: 'h-41', title: 'Data Analyst II', companyName: 'Umbrella', locationRestrictions: ['United States'], minSalary: 70000, maxSalary: 90000, currency: 'USD', salaryPeriod: 'yearly', categories: ['Data-Analysis'], employmentType: 'Full Time', pubDate: 1_765_400_000, applicationLink: 'https://himalayas.app/companies/umbrella/jobs/data-analyst-ii' }] },
  'www.arbeitnow.com': { data: [
    { slug: 'analyst-berlin-51', company_name: 'Stark', title: 'Data Analyst', remote: false, url: 'https://www.arbeitnow.com/jobs/analyst-berlin-51', tags: ['Data'], job_types: ['full time'], location: 'Berlin', created_at: 1_765_300_000 },
    { slug: 'dev-52', company_name: 'Wayne', title: 'Developer', remote: true, url: 'https://www.arbeitnow.com/jobs/dev-52', location: 'Remote', created_at: 1_765_310_000 },
  ] },
};

let seen;
beforeEach(() => {
  seen = [];
  delete globalThis.caches;
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    const host = new URL(String(url)).hostname;
    return host in FEEDS ? Response.json(FEEDS[host]) : new Response('nope', { status: 503 });
  };
});

test('each board, cut to title, company, where, pay, when and its own page; newest first; only https pages', () => {
  const rem = trimmedRemote('remotive', FEEDS['remotive.com']);
  assert.deepEqual(rem.map((j) => j.title), ['Support Lead', 'Data Analyst']);
  assert.equal(rem[0].url, null);
  assert.deepEqual([rem[1].company, rem[1].where, rem[1].pay, rem[1].type, rem[1].kind], ['Northwind', 'USA', '$80k - $95k', 'full-time', 'remote']);
  const [ok] = trimmedRemote('remoteok', FEEDS['remoteok.com']);
  assert.deepEqual([ok.title, ok.pay, ok.posted, ok.url], ['Senior Data & ML Engineer', '$120,000 – $150,000 a year', 1_765_500_000_000, 'https://remoteok.com/remote-jobs/21'], 'the legal notice is not a job');
  const [jc] = trimmedRemote('jobicy', FEEDS['jobicy.com']);
  assert.deepEqual([jc.title, jc.team, jc.pay, jc.where], ['Marketing Analyst', 'Marketing & Sales', '$60,000 – $70,000 a year', 'USA']);
  const [hi] = trimmedRemote('himalayas', FEEDS['himalayas.app']);
  assert.deepEqual([hi.where, hi.pay, hi.url, hi.team], ['United States', '$70,000 – $90,000 a year', 'https://himalayas.app/companies/umbrella/jobs/data-analyst-ii', 'Data Analysis']);
  const an = trimmedRemote('arbeitnow', FEEDS['www.arbeitnow.com']);
  assert.deepEqual(an.map((j) => [j.title, j.kind]), [['Developer', 'remote'], ['Data Analyst', null]]);
  assert.deepEqual(trimmedRemote('remotive', null), []);
});

test('words match the title, company, kind of work or tags, all of them', () => {
  const jobs = trimmedRemote('remotive', FEEDS['remotive.com']);
  assert.deepEqual(matchingRemote(jobs, 'analyst').map((j) => j.id), ['11']);
  assert.deepEqual(matchingRemote(jobs, 'northwind sql').map((j) => j.id), ['11']);
  assert.deepEqual(matchingRemote(jobs, 'analyst lead').map((j) => j.id), []);
  assert.equal(matchingRemote(jobs, '').length, 2);
});

test('the relay answers each board by name; only Himalayas is sent the words; a short private cache', async () => {
  const res = await get('/api/svc/jobs/remote?source=remotive&q=analyst');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, max-age=600');
  const body = await res.json();
  assert.deepEqual(body.credit, { name: 'Remotive', url: 'https://remotive.com' });
  assert.deepEqual(body.jobs.map((j) => j.title), ['Data Analyst']);
  assert.equal(body.total, 1);
  assert.equal('tags' in body.jobs[0], false);
  assert.equal(seen[0].url, 'https://remotive.com/api/remote-jobs', 'the whole list, never the words');
  assert.match(seen[0].h.get('user-agent'), /Seymour/);
  await get('/api/svc/jobs/remote?source=himalayas&q=Data%20Analyst');
  assert.equal(seen[1].url, 'https://himalayas.app/jobs/api/search?q=data%20analyst&page=1');
  for (const s of ['remoteok', 'jobicy', 'arbeitnow']) assert.equal((await get(`/api/svc/jobs/remote?source=${s}`)).status, 200);
  assert.deepEqual(seen.slice(2).map((x) => new URL(x.url).hostname), ['remoteok.com', 'jobicy.com', 'www.arbeitnow.com']);
});

test('a board kept in the cache is asked again only after its rules allow (Remotive four times a day)', async () => {
  /** @type {Map<string, Response>} */ const store = new Map();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } } };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const ask = (path) => worker.fetch(new Request(`${O}${path}`, { headers: app }), env, ctx);
  await ask('/api/svc/jobs/remote?source=remotive&q=analyst');
  await Promise.all(waits);
  await ask('/api/svc/jobs/remote?source=remotive&q=support');
  assert.equal(seen.length, 1, 'the second search reads the kept list');
  const kept = [...store.values()][0];
  assert.equal(kept.headers.get('cache-control'), `public, max-age=${BOARDS.remotive.keep}`);
  assert.equal(BOARDS.remotive.keep, 6 * 3600);
  delete globalThis.caches;
});

test('bad requests, a board that fails, and only from the app', async () => {
  assert.equal((await get('/api/svc/jobs/remote?source=indeed')).status, 400);
  assert.equal((await get(`/api/svc/jobs/remote?source=remotive&q=${'x'.repeat(81)}`)).status, 400);
  globalThis.fetch = async () => new Response('down', { status: 503 });
  const res = await get('/api/svc/jobs/remote?source=jobicy');
  assert.equal(res.status, 502);
  assert.match((await res.json()).error_description, /Jobicy didn’t answer \(503\)/);
  assert.equal((await get('/api/svc/jobs/remote?source=remotive', { 'sec-fetch-site': 'cross-site' })).status, 403);
});
