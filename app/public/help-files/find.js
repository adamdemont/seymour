// Finds the help that answers a question, from /help/topics.json: each page's heading and the words under it.
// Little words don't count, a word matches from its start, a rare word counts more, and a heading counts most.

const LITTLE = new Set('a an and are as at be but by can cannot can\'t did do does doing don\'t for from get has have help how i i\'m if in into is isn\'t it its me my need not of on or our please should so that the their them there this to up want was way we what when where which who why will with won\'t would you your'.split(' '));
/** Words people use, and the words the pages use. Each part of a phrase is looked for by itself. @type {[RegExp, string][]} */
const SAME = [
  [/\b(turn|switch|shut) off\b|\bhide\b|\bdisable\b/g, 'switch off hidden'], [/\b(new|another|second|other) (phone|computer|device|tablet|laptop)\b/g, 'second device sync'], [/\bback ?ups?\b|\bbacking up\b/g, 'backup'],
  [/\b(lost|forgot|forgotten|reset) (my |the )?(password|passphrase|pin)\b/g, 'forgot passphrase'], [/\bopml\b|\bimport(ing)?\b/g, 'bring import opml'], [/\bexport(ing)?\b/g, 'export take out'], [/\b(feedly|inoreader|newsblur|feedbin|switch readers?)\b/g, 'opml bring import'],
  [/\bcosts?\b|\bprice of seymour\b/g, 'cost'], [/\bdark( mode)?\b|\bcolou?rs?\b/g, 'theme dark'], [/\b(font|text|letter) size\b|\b(bigger|larger) (text|font|letters|words)\b/g, 'text size bigger'],
  [/\b(delete|erase|remove|wipe) (everything|all|all my data|my data)\b/g, 'clear everything device'], [/\bundelete\b|\b(get|bring) .{1,20} back\b|\bdeleted\b/g, 'trash back'], [/\b(not|isn't|stopped) (working|loading|updating)\b|\bbroken\b|\berrors?\b/g, 'fix read attention'],
  [/\bnotifications?\b|\balerts?\b/g, 'notification reminder'], [/\b(icon|home screen|download|install)\b/g, 'install'], [/\boffline\b|\bno (internet|connection|signal)\b/g, 'offline'], [/\bsubscribe\b/g, 'follow'], [/\bblogs?\b|\bwebsites?\b/g, '$& site'],
];
const stem = (/** @type {string} */ w) => (w.length > 4 ? w.replace(/(?:(ss|sh|ch|x)es|([^s])s)$/, '$1$2') : w);
/** @param {string} text */
const split = (text) => text.toLowerCase().replace(/[’‘]/g, "'").split(/[^\p{L}\p{N}']+/u).map((w) => w.replace(/^'+|'s$|'+$/g, '')).filter(Boolean);
/** The words of a question that matter, each with how much. @param {string} q @returns {Map<string, number>} */
export function wanted(q) {
  const plain = q.toLowerCase().replace(/[’‘]/g, "'").replace(/\bis (it|this|seymour) (really )?free\b/g, 'seymour cost'); const out = new Map();
  for (const w of split(plain)) if (!LITTLE.has(w) && (w.length > 1 || /\d/.test(w))) out.set(stem(w), 1);
  for (const [say, mean] of SAME) for (const m of plain.match(say) ?? []) for (const w of split(mean.replace('$&', m))) if (!LITTLE.has(w) && !out.has(stem(w))) out.set(stem(w), 0.8);
  return out;
}
/** @typedef {{ p: string, h: string, t: string, w: string }} Topic page, heading id, title ("Page: Heading") and the words under it */
/** Topics ready to search. @param {Topic[]} all */
export function index(all) {
  const rows = all.filter((x) => x.p && x.h !== 'how-do-i' && x.h !== 'tabs').map((x) => { const at = x.h ? x.t.indexOf(': ') : -1; const page = at < 0 ? x.t : x.t.slice(0, at); const head = at < 0 ? '' : x.t.slice(at + 2); return { x, page, head: head || page, words: { head: split(head || page), page: split(page), body: split(x.w) } }; });
  return rows;
}
const has = (/** @type {string[]} */ list, /** @type {string} */ w) => list.some((y) => y === w || stem(y) === w || (w.length > 3 && y.startsWith(w)));
/** The best answers, best first. @param {ReturnType<typeof index>} rows @param {string} q */
export function find(rows, q, most = 6) {
  const want = [...wanted(q)]; if (!want.length) return [];
  const priv = want.some(([w]) => /^(priva|share|data)/.test(w));
  const hits = rows.map((r) => want.map(([w]) => (has(r.words.head, w) ? 4 : 0) + (has(r.words.page, w) ? 1.5 : 0) + (has(r.words.body, w) ? 1 : 0)));
  const rare = want.map((_, i) => Math.log(1 + rows.length / (1 + hits.filter((h) => h[i]).length)));
  const scored = rows.map((r, n) => { let s = 0; let got = 0; if (r.x.h === 'privacy' && !priv) return { r, s: 0 }; want.forEach(([, much], i) => { s += hits[n][i] * rare[i] * much; if (hits[n][i]) got += much; }); const all = want.reduce((a, [, m]) => a + m, 0); return { r, s: (s * (0.4 + (0.6 * got) / all)) / (1 + r.words.head.length / 20) }; }).filter((y) => y.s > 0).sort((a, b) => b.s - a.s);
  const seen = new Set(); return scored.filter((y) => { const k = y.r.head.toLowerCase(); if (y.s <= scored[0].s * 0.3 || (seen.has(k) && y.r.x.h !== 'privacy')) return false; seen.add(k); return true; }).slice(0, most).map(({ r }) => ({ href: `/help/${r.x.p}${r.x.h ? `#${r.x.h}` : ''}`, page: r.page, head: r.head, words: r.x.w }));
}
