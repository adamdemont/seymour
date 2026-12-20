// Job sites' own search pages (Jobs > Searches, December 16): a search's words and place
// opened on each site, in a new tab, the way the site's search box would. Seymour calls none of
// them; you open them yourself, so they aren't services Seymour uses (the privacy page's list).
// Each address is the site's public search page; {q} is what to search for, {where} the place.

/** @typedef {{ id: string, name: string, url: string, remote?: string, us?: boolean, kind?: 'all' | 'remote' | 'government' | 'tech' }} JobSite */

/** @type {JobSite[]} */
export const JOB_SITES = [
  { id: 'linkedin', name: 'LinkedIn', url: 'https://www.linkedin.com/jobs/search/?keywords={q}&location={where}', remote: 'https://www.linkedin.com/jobs/search/?keywords={q}&f_WT=2', kind: 'all' },
  { id: 'indeed', name: 'Indeed', url: 'https://www.indeed.com/jobs?q={q}&l={where}', remote: 'https://www.indeed.com/jobs?q={q}&l=Remote', kind: 'all' },
  { id: 'glassdoor', name: 'Glassdoor', url: 'https://www.glassdoor.com/Job/jobs.htm?sc.keyword={q}&locKeyword={where}', kind: 'all' },
  { id: 'ziprecruiter', name: 'ZipRecruiter', url: 'https://www.ziprecruiter.com/jobs-search?search={q}&location={where}', remote: 'https://www.ziprecruiter.com/jobs-search?search={q}&location=Remote', kind: 'all' },
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q={q}+jobs+{where}&ibp=htl;jobs', remote: 'https://www.google.com/search?q={q}+remote+jobs&ibp=htl;jobs', kind: 'all' },
  { id: 'simplyhired', name: 'SimplyHired', url: 'https://www.simplyhired.com/search?q={q}&l={where}', kind: 'all' },
  { id: 'monster', name: 'Monster', url: 'https://www.monster.com/jobs/search?q={q}&where={where}', kind: 'all' },
  { id: 'careerbuilder', name: 'CareerBuilder', url: 'https://www.careerbuilder.com/jobs?keywords={q}&location={where}', kind: 'all' },
  { id: 'talent', name: 'Talent.com', url: 'https://www.talent.com/jobs?k={q}&l={where}', kind: 'all' },
  { id: 'dice', name: 'Dice', url: 'https://www.dice.com/jobs?q={q}&location={where}', kind: 'tech' },
  { id: 'builtin', name: 'Built In', url: 'https://builtin.com/jobs?search={q}', kind: 'tech' },
  { id: 'roberthalf', name: 'Robert Half', url: 'https://www.roberthalf.com/us/en/jobs?keyword={q}&location={where}', kind: 'all' },
  { id: 'usajobs', name: 'USAJOBS', url: 'https://www.usajobs.gov/search/results/?k={q}&l={where}', kind: 'government' },
  { id: 'governmentjobs', name: 'GovernmentJobs', url: 'https://www.governmentjobs.com/jobs?keyword={q}&location={where}', kind: 'government' },
  { id: 'flexjobs', name: 'FlexJobs', url: 'https://www.flexjobs.com/search?search={q}', kind: 'remote' },
  { id: 'weworkremotely', name: 'We Work Remotely', url: 'https://weworkremotely.com/remote-jobs/search?term={q}', kind: 'remote' },
];

/**
 * A site's search page for these words and place (Remote: the site's remote search, or its
 * search for "Remote"). Words and place are sent as typed, encoded; nothing else is added.
 * @param {JobSite} site @param {{ q: string, where?: string, remote?: boolean }} s
 */
export function siteSearch(site, s) {
  const q = encodeURIComponent(s.q.trim());
  const where = s.remote ? 'Remote' : (s.where ?? '').trim();
  const pattern = s.remote && site.remote ? site.remote : site.url;
  return pattern.replace('{q}', q).replace('{where}', encodeURIComponent(where))
    // A site whose search has no place takes none; an empty place leaves no "+jobs+" tail.
    .replace(/\+jobs\+(?=&|$)/, '+jobs').replace(/[?&][a-zA-Z.]+=(?=&|$)/g, (m) => (m.startsWith('?') ? '?' : '')).replace(/\?&/, '?');
}
