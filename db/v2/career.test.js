// Career (December 16; app/records/jobs.jsx, resume.jsx): interviews with their people and
// questions, references with their email and phone, résumé versions and the entries on them, and
// cover letters reach another device, and each screen's query reads them back.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { QUERIES } from './queries.js';
import { addJobApplication } from './store-more.js';
import { orgKey, skillKey, certificationKey, lastFour } from './store-career.js';
import { linkRows, onResumes, personKey, readPay, slugOf, namesIn } from '../../app/records/career.js';
import { fillLetter } from '../../app/records/letters.js';

const rows = (/** @type {any} */ d, /** @type {string} */ name, /** @type {any} */ p = {}) => { const q = /** @type {any} */ (QUERIES)[name]; return d.db.selectObjects(q.sql, q.bind(p)); };
const T = 1_800_000_000_000;

test('an interview, its interviewers and the questions asked reach the other device', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const job = addJobApplication({ title: 'Support Engineer', company: 'Acme', now: T, stage: 'Applied' });
  const sam = personKey('Sam Lee');
  const q = 'q1';
  b.receive(a.make([
    ...job.changes,
    { o: 'put', t: 'People', k: sam, v: { Name: 'Sam Lee', CreatedAt: T } },
    { o: 'put', t: 'InterviewQuestions', k: q, v: { AskedBy: 'Interviewer', Question: 'Tell me about a hard ticket.', QuestionType: 'Behavioral', CreatedAt: T } },
    { o: 'put', t: 'Interviews', k: 'iv1', v: { JobApplicationID: job.key, InterviewType: 'Video', Status: 'Scheduled', ScheduledAt: T + 86_400_000, DurationMinutes: 45, CreatedAt: T } },
    ...linkRows('InterviewParticipants', 'iv1', 'InterviewID', 'PersonID', [sam], [], T),
    ...linkRows('InterviewQuestionsAsked', 'iv1', 'InterviewID', 'InterviewQuestionID', [q], [], T),
  ]));
  const [iv] = rows(b, 'jobs.interviews');
  assert.deepEqual([iv.JobTitle, iv.OrgName, iv.Interviewers, JSON.parse(iv.Asked)], ['Support Engineer', 'Acme', 'Sam Lee', [q]]);
  const [app] = rows(b, 'jobs.applications');
  assert.equal(app.Interviews, 1);
  const [question] = rows(b, 'jobs.questions');
  assert.equal(question.TimesAsked, 1);
  // Taking a person off the interview trashes the link; picking them again brings it back.
  b.receive(a.make(linkRows('InterviewParticipants', 'iv1', 'InterviewID', 'PersonID', [], [sam], T + 1)));
  assert.equal(rows(b, 'jobs.interviews')[0].Interviewers, null);
  b.receive(a.make(linkRows('InterviewParticipants', 'iv1', 'InterviewID', 'PersonID', [sam], [], T + 2)));
  assert.equal(rows(b, 'jobs.interviews')[0].Interviewers, 'Sam Lee');
});

test('a reference with email and phone, given on an application', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const job = addJobApplication({ title: 'Analyst', company: 'Globex', now: T });
  const ana = personKey('Ana Diaz');
  b.receive(a.make([
    ...job.changes,
    { o: 'put', t: 'People', k: ana, v: { Name: 'Ana Diaz', LinkedInSlug: slugOf('https://www.linkedin.com/in/ana-diaz/', 'in'), CreatedAt: T } },
    { o: 'put', t: 'PersonEmails', k: `${ana}>email`, v: { PersonID: ana, Email: 'ana@example.com', EmailType: 'Other', IsPrimary: 1, CreatedAt: T } },
    { o: 'put', t: 'PersonPhones', k: `${ana}>phone`, v: { PersonID: ana, Phone: '555-0100', PhoneType: 'Other', IsPrimary: 1, CreatedAt: T } },
    { o: 'put', t: 'WorkReferences', k: 'ref1', v: { ReferencePersonID: ana, Relationship: 'Manager', IsActive: 1, CreatedAt: T } },
    ...linkRows('ApplicationReferences', job.key, 'JobApplicationID', 'WorkReferenceID', ['ref1'], [], T),
  ]));
  const [r] = rows(b, 'jobs.references');
  assert.deepEqual([r.PersonName, r.Email, r.Phone, r.LinkedInSlug, r.Used], ['Ana Diaz', 'ana@example.com', '555-0100', 'ana-diaz', 1]);
  const [app] = rows(b, 'jobs.applications');
  assert.deepEqual([JSON.parse(app.References_), app.ReferenceNames], [['ref1'], 'Ana Diaz']);
  assert.deepEqual(rows(b, 'jobs.referenceNames').map((x) => x.name), ['Ana Diaz']);
});

test('a résumé version holds the entries put on it, and an organization takes an industry', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const org = orgKey('Acme'), skill = skillKey('Active Directory'), cat = skillKey('Systems');
  const cert = certificationKey(orgKey('CompTIA'), 'A+');
  b.receive(a.make([
    { o: 'put', t: 'Industries', k: 'industry:541512', v: { Code: '541512', Name: 'Computer Systems Design Services', CreatedAt: T } },
    { o: 'put', t: 'Organizations', k: org, v: { Name: 'Acme', OrganizationType: 'Company', IndustryID: 'industry:541512', CreatedAt: T } },
    { o: 'put', t: 'Organizations', k: orgKey('CompTIA'), v: { Name: 'CompTIA', CreatedAt: T } },
    { o: 'put', t: 'PersonOrganizations', k: 'job1', v: { JobTitle: 'Help Desk Technician', OrganizationID: org, StartDate: '2020-03', CreatedAt: T } },
    { o: 'put', t: 'Achievements', k: 'b1', v: { AchievementType: 'Accomplishment', Name: 'Closed 40 tickets a day', PersonOrganizationID: 'job1', CreatedAt: T } },
    { o: 'put', t: 'Skills', k: cat, v: { Name: 'Systems', CreatedAt: T } },
    { o: 'put', t: 'Skills', k: skill, v: { Name: 'Active Directory', ParentID: cat, CreatedAt: T } },
    { o: 'put', t: 'PersonSkills', k: skill, v: { SkillID: skill, Proficiency: 'Advanced', CreatedAt: T } },
    { o: 'put', t: 'Certifications', k: cert, v: { IssuingOrganizationID: orgKey('CompTIA'), Name: 'A+', Status: 'Active', CreatedAt: T } },
    { o: 'put', t: 'PersonCertifications', k: 'c1', v: { CertificationID: cert, Status: 'Earned', CredentialID: lastFour('COMP 0012 3456 7890'), CreatedAt: T } },
    { o: 'put', t: 'Resumes', k: 'cv1', v: { Name: 'Service desk', IsDefault: 1, CreatedAt: T } },
    ...onResumes('PersonOrganizationID', 'job1', ['cv1'], [], T),
    ...onResumes('AchievementID', 'b1', ['cv1'], [], T),
    ...onResumes('PersonSkillID', skill, ['cv1'], [], T),
    ...onResumes('PersonCertificationID', 'c1', ['cv1'], [], T),
    { o: 'put', t: 'CoverLetters', k: 'l1', v: { Name: 'Standard', Content: 'Dear {Hiring manager}, I want the {Job title} job at {Organization}.', CreatedAt: T } },
  ]));
  const [cv] = rows(b, 'resume.resumes');
  assert.deepEqual([cv.Name, cv.Jobs, cv.Achievements, cv.Skills, cv.Certs], ['Service desk', 1, 1, 1, 1]);
  const items = rows(b, 'resume.items', { resume: 'cv1' });
  assert.equal(items.length, 4);
  const [job] = rows(b, 'resume.jobs');
  assert.deepEqual([JSON.parse(job.Bullets).map((/** @type {any} */ x) => x.name), JSON.parse(job.Resumes)], [['Closed 40 tickets a day'], ['cv1']]);
  const [s] = rows(b, 'resume.skills');
  assert.deepEqual([s.SkillName, s.Category, s.Proficiency], ['Active Directory', 'Systems', 'Advanced']);
  const [c] = rows(b, 'resume.certs');
  assert.deepEqual([c.CertName, c.Issuer, c.CredentialID], ['A+', 'CompTIA', '7890'], 'only the last four of a credential ID');
  const acme = rows(b, 'jobs.orgs').find((o) => o.Name === 'Acme');
  assert.deepEqual([acme.IndustryName, acme.IndustryCode, acme.JobsHeld], ['Computer Systems Design Services', '541512', 1]);
  // Taking the skill off the résumé.
  b.receive(a.make(onResumes('PersonSkillID', skill, [], ['cv1'], T + 5)));
  assert.equal(rows(b, 'resume.resumes')[0].Skills, 0);
  assert.equal(rows(b, 'resume.entries').length, 4);
});

test('pay as written, names typed together, and a cover letter filled in', () => {
  assert.deepEqual(readPay('$60K - $70K a year'), { SalaryMin: 60000, SalaryMax: 70000, SalaryPeriod: 'Annual' });
  assert.deepEqual(readPay('$25/hr'), { SalaryMin: 25, SalaryMax: 25, SalaryPeriod: 'Hourly' });
  assert.deepEqual(readPay('Competitive'), { SalaryMin: null, SalaryMax: null, SalaryPeriod: null });
  assert.equal(readPay('45,000').SalaryPeriod, null, 'no period guessed');
  assert.deepEqual(namesIn('Sam Lee, Ana Diaz and Bo'), ['Sam Lee', 'Ana Diaz', 'Bo']);
  assert.equal(slugOf('not a slug!', 'company'), null);
  assert.equal(fillLetter('Dear {Hiring manager}, {Job title} at {Organization}. {My name}', { org: 'Acme', title: 'Analyst', me: '' }),
    'Dear Hiring Manager, Analyst at Acme. {My name}', 'a blank with nothing to fill stays');
});
