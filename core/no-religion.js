// No religion in Seymour (Adam, December 19, 2026): no religious modules, observances, practices,
// texts, groups or labels anywhere. Legal holidays stay, under their official names (Christmas Day
// is a federal holiday), because they are days off by law. The standard lists Seymour bundles
// (NAICS industries, CIP subjects, topic words) are filtered through this when they're written,
// and scripts/no-religion.test.js checks the bundled lists, words and specs stay clear of it.

/** Words that mark a religious name. Whole words only, so "Temple, Texas" (a place) and "Good Faith Estimate" (a legal term) aren't caught by accident: see ALLOWED. */
export const RELIGIOUS = /\b(relig\w*|faiths?|interfaith|spiritual\w*|theolog\w*|divinity|ministr(y|ies|ial)|ministerial|missiolog\w*|clergy|pastoral|chaplain\w*|church\w*|mosques?|synagogues?|temples?|worship\w*|prayers?|bible|biblical|qur'?an|torah|talmud\w*|gita|dhammapada|sacred|kosher|halal|tithes?|tithing|baptism\w*|mitzvah|christian\w*|catholic\w*|protestant\w*|orthodoxy|islam\w*|judaism|jewish|hindu\w*|buddhis\w*|sikh\w*|mormon\w*|scientology|shia|sunni|confucianism|taoism|atheis\w*|agnostic\w*|saints?|pope|canonization|ramadan|hanukkah|diwali|easter|passover|yom kippur|rosh hashanah|advent|walpurgis|sabbath|congregations?|parish\w*|rabbis?|rabbinic\w*|imam\w*|halaqah|ustaz|priests?|nuns?|monaster\w*|seminar(y|ies)|evangel\w*|apologetics|missionar\w*|adhan|aladhan|sefaria|gospel)\b/i;

/** Names that hold one of those words but aren't religious, this file's own included. */
export const ALLOWED = [/no-religion\.js/i, /good faith estimate/i, /christmas day/i, /christmas bird count/i, /temple,? (tx|texas)/i, /saint (paul|louis|petersburg|george|cloud|augustine|joseph|charles|lucia|kitts|vincent|helena|thomas|croix|pierre|john'?s|martin)/i, /\bst\.? /i, /faithful/i];

/** Whether a name is religious (and so stays out of Seymour). @param {string | null | undefined} name */
export function isReligious(name) {
  if (!name) return false;
  let s = String(name);
  for (const a of ALLOWED) s = s.replace(new RegExp(a.source, 'gi'), ' ');
  return RELIGIOUS.test(s);
}

/** NAICS, CIP and SOC codes that are religious, whatever their names say: whole families. */
export const RELIGIOUS_CODES = { naics: ['8131'], cip: ['38.02', '39'], soc: ['21-2'] };

/** Whether a standard list's code sits in one of those families. @param {'naics' | 'cip' | 'soc'} list @param {string} code */
export const religiousCode = (list, code) => RELIGIOUS_CODES[list].some((p) => String(code).startsWith(p));
