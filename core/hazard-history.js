// What to plan for where you live, from the disasters FEMA has declared in your county
// (OpenFEMA's Disaster Declarations Summaries, public domain): one row per disaster and area, so
// a disaster that named both your county and the whole state counts once.

/** @typedef {{ disasterNumber: number, declarationDate: string, incidentType: string, declarationTitle?: string, designatedArea?: string }} Declaration */

/** FEMA's title in plain case: HURRICANE MILTON -> Hurricane Milton. @param {string} s */
export const plainTitle = (s) => String(s ?? '').toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\s+/g, ' ').replace(/ (And|Of|The|In|To|For)\b/g, (w) => w.toLowerCase()).trim();

/** OpenFEMA's address for one county's declarations and its state's statewide ones: only the county's name and state go out. @param {string} state two letters @param {string} county as the Census names it (Lee County, Anchorage Municipality, Richmond city) */
export function declarationsUrl(state, county) {
  if (!/^[A-Z]{2}$/.test(state) || !county) return null;
  const q = (/** @type {string} */ s) => `'${s.replace(/'/g, "''")}'`;
  const p = new URLSearchParams({
    $filter: `state eq ${q(state)} and (designatedArea eq ${q(county.slice(0, 120))} or designatedArea eq 'Statewide')`,
    $select: 'disasterNumber,declarationDate,incidentType,declarationTitle,designatedArea',
    $orderby: 'declarationDate desc',
    $top: '1000',
  });
  return `https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?${p}`;
}

/**
 * The kinds of disaster declared there, most often first: how many, and the latest of each.
 * @param {Declaration[]} rows
 */
export function hazardHistory(rows) {
  /** @type {Map<number, Declaration>} */ const once = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !Number.isFinite(r.disasterNumber) || !/^\d{4}-\d{2}-\d{2}/.test(String(r.declarationDate)) || !r.incidentType) continue;
    const had = once.get(r.disasterNumber);
    if (!had || (had.designatedArea === 'Statewide' && r.designatedArea !== 'Statewide')) once.set(r.disasterNumber, r);
  }
  /** @type {Map<string, { type: string, n: number, last: string, title: string }>} */ const kinds = new Map();
  for (const r of once.values()) {
    const day = r.declarationDate.slice(0, 10);
    const k = kinds.get(r.incidentType) ?? { type: r.incidentType, n: 0, last: '', title: '' };
    k.n += 1;
    if (day > k.last) { k.last = day; k.title = plainTitle(r.declarationTitle ?? ''); }
    kinds.set(r.incidentType, k);
  }
  const days = [...once.values()].map((r) => r.declarationDate.slice(0, 10)).sort();
  return {
    total: once.size,
    since: days[0]?.slice(0, 4) ?? null,
    statewide: [...once.values()].filter((r) => r.designatedArea === 'Statewide').length,
    kinds: [...kinds.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)),
  };
}
