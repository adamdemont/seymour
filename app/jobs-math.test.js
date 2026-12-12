import test from 'node:test';
import assert from 'node:assert/strict';
import { boardOf, nameOf, matching, csvOf, isStage } from './jobs-math.js';

test('a careers link to its board, and anything else to nothing', () => {
  assert.deepEqual(boardOf('https://job-boards.greenhouse.io/Cloudflare/jobs/123'), { ats: 'greenhouse', org: 'cloudflare' });
  assert.deepEqual(boardOf('boards.greenhouse.io/embed/job_board?for=acme'), { ats: 'greenhouse', org: 'acme' });
  assert.deepEqual(boardOf('jobs.lever.co/palantir'), { ats: 'lever', org: 'palantir' });
  assert.deepEqual(boardOf('https://jobs.ashbyhq.com/openai?x=1'), { ats: 'ashby', org: 'openai' });
  assert.deepEqual(boardOf('lever:netflix'), { ats: 'lever', org: 'netflix' });
  assert.deepEqual(boardOf('https://jobs.smartrecruiters.com/BoschGroup/744000166746430-engineer'), { ats: 'smartrecruiters', org: 'boschgroup' });
  assert.deepEqual(boardOf('https://apply.workable.com/skroutz/'), { ats: 'workable', org: 'skroutz' });
  assert.equal(boardOf('https://apply.workable.com/j/C5803F4090'), null, 'a single job link doesn\'t name the company');
  assert.equal(boardOf('https://example.com/careers'), null);
  assert.equal(boardOf('jobs.lever.co/'), null);
  assert.equal(nameOf('acme-labs'), 'Acme Labs');
  assert.ok(isStage('Offer') && !isStage('Ghosted'));
});

test('matching: words, place (remote counts unless remote only), remote, posted within, company', () => {
  const now = 1_800_000_000_000;
  const jobs = [
    { id: '1', title: 'Senior Engineer', where: 'Austin, TX', kind: null, team: 'Platform', pay: null, type: null, posted: now - 86_400_000, url: null, company: 'Acme', board: 'a' },
    { id: '2', title: 'Engineer, Café', where: 'Anywhere', kind: 'remote', team: null, pay: null, type: null, posted: now - 10 * 86_400_000, url: null, company: 'Beta', board: 'b' },
    { id: '3', title: 'Designer', where: 'New York, NY', kind: 'hybrid', team: 'Design', pay: null, type: null, posted: now, url: null, company: 'Acme', board: 'a' },
  ];
  const ids = (/** @type {any} */ f) => matching(jobs, { now, ...f }).map((j) => j.id);
  assert.deepEqual(ids({ q: 'engineer' }), ['1', '2']);
  assert.deepEqual(ids({ q: 'cafe' }), ['2']);
  assert.deepEqual(ids({ where: 'austin' }), ['1', '2']);
  assert.deepEqual(ids({ where: 'austin', remote: true }), []);
  assert.deepEqual(ids({ where: 'Texas', remote: true }), []);
  assert.deepEqual(ids({ where: 'texas' }), ['1', '2']);
  assert.deepEqual(ids({ where: 'new york' }), ['2', '3']);
  assert.deepEqual(ids({ remote: true }), ['2']);
  assert.deepEqual(ids({ days: 7 }), ['1', '3']);
  assert.deepEqual(ids({ board: 'a', q: 'design' }), ['3']);
});

test('the tracker as CSV: quoted where needed, dates as days', () => {
  const csv = csvOf([{ title: 'Engineer, Platform', company: 'Acme', location: null, url: 'https://x', pay: null, stage: 'Applied', stageAt: Date.UTC(2026, 11, 1), appliedAt: Date.UTC(2026, 11, 1), nextStep: 'Say "hi"', nextAt: null, contact: null, notes: 'a\nb' }], ['Job', 'Company']);
  assert.equal(csv, 'Job,Company\r\n"Engineer, Platform",Acme,,Applied,2026-12-01,2026-12-01,"Say ""hi""",,,,"a\nb",https://x\r\n');
});
