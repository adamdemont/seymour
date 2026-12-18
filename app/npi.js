// The national provider registry (NPPES, every U.S. doctor, therapist, clinic and pharmacy that
// bills health plans, public by law), searched through the National Library of Medicine's free
// Clinical Tables service: no key, open to any site (checked from the preview, December 16).
// Medical's Doctors and Places of care look a name up from this device while you add one: only
// the words typed go there (a name, and a city or ZIP if you add one), with no cookies and no
// referrer. What comes back is the registry's public listing, shown as plain text.

const IDV = 'https://clinicaltables.nlm.nih.gov/api/npi_idv/v3/search';
const ORG = 'https://clinicaltables.nlm.nih.gov/api/npi_org/v3/search';
const MAX = 12;

/** Words the registry writes in capitals, as people write them: "SMITH, JANE" is "Jane Smith". @param {string} s */
export function titled(s) {
  return String(s ?? '').toLowerCase().replace(/\b([a-z])([a-z']*)/g, (_, a, b) => a.toUpperCase() + b)
    // State codes, directions and suite letters stay capitals; ordinals stay lowercase (1St is 1st).
    .replace(/\b(Ne|Nw|Se|Sw|Po|Llc|Pa|Pc|Pllc|Md|Do|Np|Dds|Dmd|Od|Lcsw|Lmhc|Phd)\b/g, (w) => w.toUpperCase())
    .replace(/,\s*([A-Za-z]{2})\s+(\d{5})(-\d{4})?$/, (_, st, zip, plus) => `, ${st.toUpperCase()} ${zip}${plus ?? ''}`)
    .replace(/(\d)(St|Nd|Rd|Th)\b/g, (_, d, o) => d + o.toLowerCase());
}

/** A registry name ("SMITH, JANE") as a person's name ("Jane Smith"). @param {string} full */
export const personName = (full) => {
  const [last, first] = String(full ?? '').split(/,\s*/, 2);
  return titled(first ? `${first} ${last}` : last).slice(0, 120);
};

/** A doctor's specialty, from the registry's kind of provider (its taxonomy classification); Other when it isn't one of Seymour's. @param {string | null | undefined} type */
export function specialtyOf(type) {
  const s = String(type ?? '').toLowerCase();
  if (/orthodont/.test(s)) return 'Orthodontist';
  if (/dentist|dental/.test(s)) return 'Dentist';
  if (/optometr/.test(s)) return 'Optometrist';
  if (/ophthalm/.test(s)) return 'Ophthalmologist';
  if (/dermatolog/.test(s)) return 'Dermatologist';
  if (/cardi/.test(s)) return 'Cardiologist';
  if (/orthop/.test(s)) return 'Orthopedist';
  if (/pediatric/.test(s)) return 'Pediatrics';
  if (/^psychiatry$|psychiatr(y|ist)\b(?!.*neurolog)/.test(s)) return 'Psychiatrist';
  if (/physical therap/.test(s)) return 'Physical Therapist';
  if (/psycholog|counselor|social worker|marriage|family therap|behavior analyst/.test(s)) return 'Therapist';
  if (/^(family medicine|internal medicine|general practice)$/.test(s)) return 'Primary Care';
  return 'Other';
}

/** A place of care's kind, from the registry's kind of provider; Other when it doesn't say. @param {string | null | undefined} type */
export function facilityOf(type) {
  const s = String(type ?? '').toLowerCase();
  if (/pharmac/.test(s)) return 'Pharmacy';
  if (/urgent care/.test(s)) return 'Urgent Care';
  if (/hospital/.test(s)) return 'Hospital';
  if (/laborator/.test(s)) return 'Laboratory';
  if (/radiolog|imaging|mammograph/.test(s)) return 'Imaging Center';
  if (/dentist|dental/.test(s)) return 'Dental Office';
  if (/optometr|ophthalm|optician|eye/.test(s)) return 'Eye Care';
  if (/clinic|center|practice|group|physician|medicine/.test(s)) return 'Clinic';
  return 'Other';
}

/** A phone number as the registry gives it ("(239) 555-0100"), or null. @param {unknown} p */
const phoneOf = (p) => (typeof p === 'string' && /\d{3}.*\d{4}/.test(p) ? p.slice(0, 40) : null);

/**
 * The matches in a Clinical Tables answer: [total, NPIs, extra fields, display rows].
 * @param {any} body @param {'person' | 'place'} kind
 * @returns {import('./RecordsScreen.jsx').LookupHit[]}
 */
export function providersFrom(body, kind) {
  if (!Array.isArray(body) || !Array.isArray(body[1])) return [];
  const ef = body[2] && typeof body[2] === 'object' ? body[2] : {};
  /** @param {string} f @param {number} i */
  const at = (f, i) => (Array.isArray(ef[f]) && typeof ef[f][i] === 'string' ? ef[f][i] : null);
  /** @type {import('./RecordsScreen.jsx').LookupHit[]} */ const out = [];
  body[1].slice(0, MAX).forEach((/** @type {unknown} */ npi, /** @type {number} */ i) => {
    if (typeof npi !== 'string' || !/^\d{10}$/.test(npi)) return;
    const full = at('name.full', i);
    if (!full) return;
    const type = at('provider_type', i)?.slice(0, 120) ?? '';
    const address = at('addr_practice.full', i) ? titled(/** @type {string} */ (at('addr_practice.full', i))).slice(0, 300) : null;
    const phone = phoneOf(at('addr_practice.phone', i));
    if (kind === 'person') {
      const name = personName(full);
      out.push({ id: npi, name, detail: [type, address].filter(Boolean).join(' · '),
        values: { PersonID: name, Specialty: specialtyOf(type), NPI: npi, Phone: phone, Address: address } });
    } else {
      // A chain has many places with one name: the street tells them apart ("Walgreen Co (1525 Colonial Blvd)").
      const street = address ? address.split(',')[0].trim() : '';
      const name = (street ? `${titled(full)} (${street})` : titled(full)).slice(0, 200);
      out.push({ id: npi, name, detail: [type, address].filter(Boolean).join(' · '),
        values: { EstablishmentID: name, FacilityType: facilityOf(type), Phone: phone, Address: address } });
    }
  });
  return out;
}

/**
 * Doctors or places of care that match what was typed (a name, with a city or ZIP to narrow it).
 * @param {'person' | 'place'} kind @param {string} q @param {AbortSignal} signal
 */
async function search(kind, q, signal) {
  const url = new URL(kind === 'person' ? IDV : ORG);
  url.searchParams.set('terms', q.trim().replace(/\s+/g, ' ').slice(0, 100));
  url.searchParams.set('maxList', String(MAX));
  url.searchParams.set('ef', 'name.full,provider_type,addr_practice.full,addr_practice.phone');
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!r.ok) throw new Error(`Clinical Tables answered ${r.status}`);
  return providersFrom(await r.json(), kind);
}

/** @param {string} q @param {AbortSignal} signal */
export const findDoctors = (q, signal) => search('person', q, signal);
/** @param {string} q @param {AbortSignal} signal */
export const findCarePlaces = (q, signal) => search('place', q, signal);

/** The registry's own public page for a number (opens in a new tab). @param {string} npi */
export const registryPage = (npi) => `https://npiregistry.cms.hhs.gov/provider-view/${encodeURIComponent(npi)}`;

/** Directions to an address, in the maps app (as calendar events do). @param {string} address */
export const directions = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
