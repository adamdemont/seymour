// Jobs (December 11; docs/modules/jobs.md): boards you follow and jobs you track sync, and a
// job's stage keeps its history and the day you applied.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { addJobBoard, addJobApplication, jobStage, jobNext, jobNotes, removeJobApplication } from './store.js';

const rows = (/** @type {any} */ d, /** @type {string} */ name) => { const q = /** @type {any} */ (QUERIES)[name]; return d.db.selectObjects(q.sql, q.bind({})); };

test('a followed board and a tracked job reach the other device; stages keep their history', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const T = 1_800_000_000_000;
  const board = addJobBoard({ company: 'Acme', ats: 'greenhouse', org: 'Acme', now: T });
  const job = addJobApplication({ title: 'Engineer', company: 'Acme', location: 'Remote', url: 'https://example.com/1', boardJob: 'greenhouse:acme:1', now: T });
  b.receive(a.make([...board.changes, ...job.changes]));
  assert.deepEqual(rows(b, 'jobs.boards').map((r) => [r.company, r.ats, r.org]), [['Acme', 'greenhouse', 'acme']]);
  let [j] = rows(b, 'jobs.tracked');
  assert.equal(j.stage, 'Saved');
  assert.equal(j.appliedAt, null);
  b.receive(a.make(jobStage(job.key, { stage: 'Saved', history: JSON.parse(j.history), appliedAt: null }, 'Applied', T + 10)));
  [j] = rows(b, 'jobs.tracked');
  assert.equal(j.appliedAt, T + 10);
  b.receive(a.make(jobStage(job.key, { stage: 'Applied', history: JSON.parse(j.history), appliedAt: j.appliedAt }, 'Interviewing', T + 20)));
  b.receive(a.make([...jobNext(job.key, 'Call with Sam', T + 99), ...jobNotes(job.key, 'Sam, recruiter', 'Liked the team')]));
  [j] = rows(b, 'jobs.tracked');
  assert.deepEqual(JSON.parse(j.history).map((h) => h.stage), ['Saved', 'Applied', 'Interviewing']);
  assert.equal(j.appliedAt, T + 10, 'the day you applied stays');
  assert.deepEqual([j.nextStep, j.nextAt, j.contact, j.notes], ['Call with Sam', T + 99, 'Sam, recruiter', 'Liked the team']);
  b.receive(a.make(removeJobApplication(job.key)));
  assert.deepEqual(rows(b, 'jobs.tracked'), []);
});
