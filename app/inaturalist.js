// Species names from iNaturalist (Nature, Round 3, December 17): a search of iNaturalist's free
// taxa list, from this device, when you press Look up on a species form. Only the words you typed
// go, with no cookies, no referrer and nothing about you; iNaturalist asks apps to stay under 60
// requests a minute, and one press is one request. A match fills in the common and scientific
// names, its group, iNaturalist's taxon number, its page and, when iNaturalist gives one, its
// global conservation status. Nothing is guessed: what iNaturalist doesn't say stays empty.

const SEARCH = 'https://api.inaturalist.org/v1/taxa/autocomplete';

/** Which of iNaturalist's iconic groups each Nature module looks in. */
export const ICONIC = /** @type {const} */ ({
  fauna: ['Animalia', 'Aves', 'Mammalia', 'Reptilia', 'Amphibia', 'Actinopterygii', 'Mollusca', 'Arachnida', 'Insecta'],
  flora: ['Plantae'],
  fungi: ['Fungi'],
  microbes: ['Protozoa', 'Chromista', 'Bacteria'],
});

/** iNaturalist's iconic groups in plain words. */
const GROUP = /** @type {Record<string, string>} */ ({
  Aves: 'Birds', Mammalia: 'Mammals', Reptilia: 'Reptiles', Amphibia: 'Amphibians', Actinopterygii: 'Ray-finned fishes', Mollusca: 'Mollusks',
  Arachnida: 'Spiders and kin', Insecta: 'Insects', Animalia: 'Animals', Plantae: 'Plants', Fungi: 'Fungi', Protozoa: 'Protozoa', Chromista: 'Algae and kin', Bacteria: 'Bacteria',
});

/** IUCN's words, as Seymour's ConservationStatus choices have them. */
const IUCN = /** @type {Record<string, string>} */ ({
  'least concern': 'Least Concern', 'near threatened': 'Near Threatened', vulnerable: 'Vulnerable', endangered: 'Endangered',
  'critically endangered': 'Critically Endangered', 'extinct in the wild': 'Extinct in the Wild',
});

/** Text cut to a length, or null. @param {unknown} s @param {number} max */
const cut = (s, max) => (typeof s === 'string' && s.trim() ? s.trim().replace(/\s+/g, ' ').slice(0, max) : null);

/**
 * Looks up species by name in one module's groups.
 * @param {string} q @param {readonly string[]} groups @param {AbortSignal} signal
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findTaxa(q, groups, signal) {
  const url = `${SEARCH}?q=${encodeURIComponent(q.trim().slice(0, 100))}&per_page=20&is_active=true&locale=en`;
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!r.ok) throw new Error(`iNaturalist answered ${r.status}`);
  return taxaFrom(await r.json(), groups);
}

/**
 * The matches in iNaturalist's answer that are in the module's groups (exported for its tests).
 * @param {any} body @param {readonly string[]} groups
 */
export function taxaFrom(body, groups) {
  const results = Array.isArray(body?.results) ? body.results : [];
  /** @type {import('./RecordsScreen.jsx').LookupHit[]} */ const out = [];
  for (const x of results) {
    const id = Number.isInteger(x?.id) && x.id > 0 ? x.id : null;
    const sci = cut(x?.name, 200);
    const iconic = typeof x?.iconic_taxon_name === 'string' ? x.iconic_taxon_name : '';
    if (!id || !sci || !groups.includes(iconic) || out.length >= 8) continue;
    const common = cut(x.preferred_common_name, 200);
    const status = IUCN[String(x?.conservation_status?.status_name ?? '').toLowerCase()] ?? null;
    const rank = cut(x.rank, 30);
    out.push({
      id: `inat-${id}`, name: common ?? sci,
      detail: [common ? sci : null, GROUP[iconic] ?? null, rank && rank !== 'species' ? rank : null].filter(Boolean).join(' · '),
      values: {
        CommonName: common ?? sci, ScientificName: sci, TaxonGroup: GROUP[iconic] ?? null, INaturalistTaxonID: String(id),
        InfoURL: `https://www.inaturalist.org/taxa/${id}`, ...(status ? { ConservationStatus: status } : {}),
      },
    });
  }
  return out;
}
