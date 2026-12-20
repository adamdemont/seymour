// Subjects (CIP 2020, from commons; scripts/subjects.mjs): fields of study, loaded only when a
// school's or a course's form opens. A subject is picked by name; the same name twice in the
// list (Accounting under Business and under another family) is told apart by its family.

/** @typedef {{ code: string, name: string, family: string }} Subject */

/** @type {Subject[] | null} */ let all = null;
/** @type {Promise<unknown> | null} */ let loading = null;

/** The list as Seymour uses it. @param {{ families: Record<string, string>, subjects: [string, string, string][] }} data @returns {Subject[]} */
export const subjectsFrom = (data) => data.subjects.map(([code, name, fam]) => ({ code, name, family: data.families[fam] ?? '' }));

/** Loads the list once (a separate file, fetched the first time it's needed). */
export function loadSubjects() {
  loading ??= import('../core/subjects.json').then((x) => { all = subjectsFrom(/** @type {any} */ (x.default ?? x)); });
  return loading;
}
/** For tests: the list to use. @param {Subject[]} list */
export const useSubjects = (list) => { all = list; };

/** How a subject reads in a list: "Computer Science (11.0701)". @param {Subject} s */
export const subjectWords = (s) => `${s.name} (${s.code})`;

/** The subject a typed name is: "Name (code)", a code, a name (any case) only one subject has, or one with ", General" after it. @param {unknown} typed @returns {Subject | null} */
export function subjectOf(typed) {
  if (!all) return null;
  const s = String(typed ?? '').trim();
  const code = /(?:^|\()(\d{2}\.\d{4})\)?$/.exec(s)?.[1];
  if (code) return all.find((x) => x.code === code) ?? null;
  const named = all.filter((x) => x.name.toLowerCase() === s.toLowerCase());
  if (named.length === 1) return named[0];
  // "Mathematics" is the list's "Mathematics, General".
  const general = named.length ? [] : all.filter((x) => x.name.toLowerCase() === `${s.toLowerCase()}, general`);
  return general.length === 1 ? general[0] : null;
}

/** Up to n subjects for what's typed: names starting with it first, then names holding every word. @param {string} typed */
export function findSubjects(typed, n = 8) {
  if (!all) return [];
  const q = typed.trim().toLowerCase();
  if (q.length < 2) return [];
  if (/^\d{2}\.\d{0,4}$/.test(q)) return all.filter((x) => x.code.startsWith(q)).slice(0, n);
  const words = q.split(/\s+/);
  const starts = all.filter((x) => x.name.toLowerCase().startsWith(q));
  const holds = all.filter((x) => !x.name.toLowerCase().startsWith(q) && words.every((w) => x.name.toLowerCase().includes(w)));
  return [...starts, ...holds].slice(0, n);
}
