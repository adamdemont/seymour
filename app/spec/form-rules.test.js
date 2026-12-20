// What a form's picks fill in and link to (app/spec/form-rules.js, Adam, December 19): a state
// picked gives that state's jobs, pay and help, with the job title in the searches; a job title
// fills its occupation; a place written "City, ST" fills the state; every link is https and
// encodes what was typed; nothing shows until the form names something.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATES, stateOf, linksFor, fillsFor, LINK_RULES } from './form-rules.js';

const en = readFileSync(new URL('../catalog/en.js', import.meta.url), 'utf8');

test('Form rules: a state picked in a Career form links to federal, state and local jobs there, filtered by the job title', () => {
  const fields = [{ col: 'StateID', list: 'states' }, { col: 'JobTitle', kind: 'text' }];
  assert.deepEqual(linksFor('career', fields, {}), [], 'nothing until the form names a state');
  const links = linksFor('career', fields, { StateID: 'OH', JobTitle: 'Nurse & aide' });
  const hrefs = links.map((l) => l.href);
  assert.ok(hrefs.includes('https://www.usajobs.gov/search/results/?k=Nurse%20%26%20aide&l=Ohio'));
  assert.ok(hrefs.includes('https://www.governmentjobs.com/jobs?keyword=Nurse%20%26%20aide&location=Ohio'));
  assert.ok(hrefs.includes('https://www.bls.gov/oes/current/oes_oh.htm'));
  assert.ok(hrefs.includes('https://www.bls.gov/eag/eag.oh.htm'));
  assert.ok(hrefs.includes('https://www.census.gov/quickfacts/OH'));
  assert.ok(!hrefs.some((h) => h.includes('vote.gov')), 'voting is a Government link, not a Career one');
});

test('Form rules: Government forms link to voting, elections, housing and disaster help for the state; names with spaces are encoded', () => {
  const hrefs = linksFor('government', [{ col: 'State' }], { State: 'ny' }).map((l) => l.href);
  assert.ok(hrefs.includes('https://vote.gov/register/ny'));
  assert.ok(hrefs.includes('https://ballotpedia.org/New_York'));
  assert.ok(hrefs.includes('https://www.hud.gov/states/new-york'));
  assert.ok(hrefs.includes('https://www.fema.gov/locations/new%20york'));
});

test('Form rules: the state can come from a place written "City, ST"; anything else names none', () => {
  const fields = [{ col: 'PlaceName', kind: 'place' }];
  assert.equal(stateOf({ PlaceName: 'Tampa, FL' }, fields), 'FL');
  assert.equal(stateOf({ PlaceName: 'Remote' }, fields), null);
  assert.equal(stateOf({ PlaceName: 'Paris, XX' }, fields), null);
  assert.equal(stateOf({ State: 'Ohio' }, [{ col: 'State' }]), null, 'a state is its two-letter code');
});

test('Form rules: a job title fills its occupation (detailed SOC only) and links to O*NET; a place fills the state field', () => {
  const fields = [{ col: 'JobTitleID', list: 'jobTitles' }, { col: 'OccupationID', list: 'occupations' }, { col: 'PlaceName', kind: 'place' }, { col: 'StateID', list: 'states' }];
  const soc = /** @type {Record<string, string>} */ ({ 42: '29-1141', 7: '11-1030' });
  const lookup = { socOf: (/** @type {string} */ id) => soc[id] ?? null };
  const job = fillsFor(fields[0], fields, lookup);
  assert.deepEqual(job?.('42', {}), { OccupationID: '29-1141' });
  assert.equal(job?.('7', {}), null, 'a broad group is not an occupation');
  assert.deepEqual(fillsFor(fields[2], fields)?.('Columbus, OH', {}), { StateID: 'OH' });
  assert.equal(fillsFor(fields[1], fields), undefined);
  const hrefs = linksFor('career', fields, { JobTitleID: '42' }, lookup).map((l) => l.href);
  assert.deepEqual(hrefs, ['https://www.onetonline.org/link/summary/29-1141.00']);
});

test('Form rules: every link is https, has words in the catalog, and every state has a name', () => {
  assert.ok(STATES.size >= 51);
  for (const [st, name] of STATES) assert.ok(/^[A-Z]{2}$/.test(st) && name.length > 2, st);
  for (const r of LINK_RULES) {
    const l = r.link({ st: 'TX', name: 'Texas', job: 'Welder', soc: '51-4121' });
    assert.match(l.href, /^https:\/\/[a-z0-9.-]+\.(gov|com|org)\//);
    assert.ok(en.includes(`'${l.word}':`), l.word);
  }
});

test('Your own lists: a state page list is checked row by row, nothing guessed; what Seymour ships passes the same checks', async () => {
  const { parseCsv, checkRows, LOCAL_LISTS } = await import('../../scripts/import-list.mjs');
  const csv = 'State,Kind,Name,URL,Source,CheckedOn\nOH,jobBank,"OhioMeansJobs, the state\'s",https://ohiomeansjobs.ohio.gov/,https://www.careeronestop.org/,2026-12-19\nOH,jobBank,Again,https://example.org/,https://example.org/,2026-12-19\nZZ,dmv,Nowhere,http://x.example/,https://example.org/,someday\n';
  const { rows, bad } = checkRows('stateLinks', parseCsv(csv));
  assert.deepEqual(rows.map((r) => r.Name), ['OhioMeansJobs, the state\'s']);
  assert.equal(bad.length, 2);
  assert.match(bad[1], /State .*URL .*CheckedOn/);
  const shipped = JSON.parse(readFileSync(new URL(`../../${LOCAL_LISTS.stateLinks.file}`, import.meta.url), 'utf8'));
  const cols = LOCAL_LISTS.stateLinks.columns.map((c) => c.name);
  const again = checkRows('stateLinks', shipped.map((/** @type {string[]} */ r) => Object.fromEntries(cols.map((c, i) => [c, r[i]]))));
  assert.equal(again.bad.length, 0);
});

test('Your own lists: a state page you gathered shows in the forms of the groups it fits', async () => {
  const { STATE_LINKS } = await import('./form-rules.js');
  STATE_LINKS.set('OH.jobBank', ['OhioMeansJobs', 'https://ohiomeansjobs.ohio.gov/']);
  const career = linksFor('career', [{ col: 'State' }], { State: 'OH' });
  assert.deepEqual(career.find((l) => l.word === 'frame.formlink.statePage'), { href: 'https://ohiomeansjobs.ohio.gov/', word: 'frame.formlink.statePage', vars: { name: 'OhioMeansJobs', state: 'Ohio' } });
  assert.ok(!linksFor('nature', [{ col: 'State' }], { State: 'OH' }).some((l) => l.word === 'frame.formlink.statePage'));
  STATE_LINKS.clear();
});
