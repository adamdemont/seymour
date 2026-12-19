// Industries (NAICS 2022, from commons; scripts/industries.mjs): loaded only when an
// organization's form opens. An industry is picked by name; the same name at two levels of the
// list (a five-digit and a six-digit code) is one industry here, the more specific code.

/** @typedef {{ code: string, name: string }} Industry */

/** @type {Map<string, Industry> | null} by lowercase name */ let byName = null;
/** @type {Promise<unknown> | null} */ let loading = null;

/** The list as Seymour uses it. @param {{ industries: [string, string][] }} data */
export function industriesFrom(data) {
  /** @type {Map<string, Industry>} */ const out = new Map();
  for (const [code, name] of data.industries) {
    const k = name.toLowerCase();
    const was = out.get(k);
    if (!was || code.length > was.code.length) out.set(k, { code, name });
  }
  return out;
}

/** Loads the list once (a separate file, fetched the first time it's needed). */
export function loadIndustries() {
  loading ??= import('../core/industries.json').then((x) => { byName = industriesFrom(/** @type {any} */ (x.default ?? x)); });
  return loading;
}
/** For tests: the list to use. @param {Map<string, Industry>} m */
export const useIndustries = (m) => { byName = m; };

/** The industry a typed name is: its exact name (any case), or "code · name". @param {unknown} typed @returns {Industry | null} */
export function industryOf(typed) {
  if (!byName) return null;
  const s = String(typed ?? '').trim();
  const named = byName.get(s.toLowerCase());
  if (named) return named;
  const code = /^(\d{2,6})\b/.exec(s)?.[1];
  return code ? [...byName.values()].find((x) => x.code === code) ?? null : null;
}

/** Up to n industries for what's typed: names starting with it first, then names holding every word. @param {string} typed */
export function findIndustries(typed, n = 8) {
  if (!byName) return [];
  const q = typed.trim().toLowerCase();
  if (q.length < 2) return [];
  const words = q.split(/\s+/);
  const all = [...byName.values()];
  const starts = all.filter((x) => x.name.toLowerCase().startsWith(q));
  const holds = all.filter((x) => !x.name.toLowerCase().startsWith(q) && words.every((w) => x.name.toLowerCase().includes(w)));
  return [...starts, ...holds].slice(0, n);
}
