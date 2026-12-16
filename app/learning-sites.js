// Learning sites' own search pages (Courses > Find, December 16): what you want to learn, opened
// on each site in a new tab, the way the site's search box would. Seymour calls none of them;
// you open them yourself, so they aren't services Seymour uses (the privacy page's list). Each
// address is the site's public search page; {q} is what to search for. cost says how its courses
// are paid for: free, free to audit (pay only for a certificate) or paid (some free).

/** @typedef {{ id: string, name: string, url: string, cost: 'free' | 'audit' | 'paid' }} LearningSite */

/** @type {LearningSite[]} */
export const LEARNING_SITES = [
  { id: 'khan', name: 'Khan Academy', url: 'https://www.khanacademy.org/search?page_search_query={q}', cost: 'free' },
  { id: 'mitocw', name: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu/search/?q={q}', cost: 'free' },
  { id: 'mslearn', name: 'Microsoft Learn', url: 'https://learn.microsoft.com/en-us/training/browse/?terms={q}', cost: 'free' },
  { id: 'freecodecamp', name: 'freeCodeCamp', url: 'https://www.freecodecamp.org/news/search/?query={q}', cost: 'free' },
  { id: 'saylor', name: 'Saylor Academy', url: 'https://learn.saylor.org/course/search.php?search={q}', cost: 'free' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/results?search_query={q}+course', cost: 'free' },
  { id: 'classcentral', name: 'Class Central', url: 'https://www.classcentral.com/search?q={q}', cost: 'audit' },
  { id: 'coursera', name: 'Coursera', url: 'https://www.coursera.org/search?query={q}', cost: 'audit' },
  { id: 'edx', name: 'edX', url: 'https://www.edx.org/search?q={q}', cost: 'audit' },
  { id: 'futurelearn', name: 'FutureLearn', url: 'https://www.futurelearn.com/search?q={q}', cost: 'audit' },
  { id: 'alison', name: 'Alison', url: 'https://alison.com/courses?query={q}', cost: 'audit' },
  { id: 'udemy', name: 'Udemy', url: 'https://www.udemy.com/courses/search/?q={q}', cost: 'paid' },
  { id: 'linkedin', name: 'LinkedIn Learning', url: 'https://www.linkedin.com/learning/search?keywords={q}', cost: 'paid' },
  { id: 'codecademy', name: 'Codecademy', url: 'https://www.codecademy.com/search?query={q}', cost: 'paid' },
];

/** A site's search page for these words, sent as typed (encoded); nothing else is added. @param {LearningSite} site @param {string} q */
export const learnSearch = (site, q) => site.url.replace('{q}', encodeURIComponent(q.trim()));
