// RxNorm (the U.S. National Library of Medicine's free list of medicines, through its RxNav
// service; no key, open to any site): a medicine's strengths and forms, looked up from this
// device while you add one in Medical (December 16). Only the name you typed goes there, with
// no cookies and no referrer; what comes back is shown as plain text.

const DRUGS = 'https://rxnav.nlm.nih.gov/REST/drugs.json';
const UNITS = /** @type {Record<string, string>} */ ({ MG: 'mg', MCG: 'mcg', ML: 'mL', 'MG/ML': 'mg/mL', 'MCG/ML': 'mcg/mL', UNT: 'units', 'UNT/ML': 'units/mL', MEQ: 'mEq', '%': '%', 'MG/ACTUAT': 'mg per spray', 'MCG/ACTUAT': 'mcg per spray', 'MG/HR': 'mg/hr', 'MCG/HR': 'mcg/hr' });
const STRENGTH = /(\d[\d.,]*)\s*(MG\/ML|MCG\/ML|UNT\/ML|MG\/ACTUAT|MCG\/ACTUAT|MG\/HR|MCG\/HR|MG|MCG|ML|UNT|MEQ|%)(?=\s|$)/g;

/** "Lisinopril", from RxNorm's lowercase. @param {string} s */
const cap = (s) => s.replace(/^\w/, (c) => c.toUpperCase());

/**
 * One RxNorm clinical or branded drug's name, as Medical's fields: the medicine (its brand, or
 * its ingredients) and the dosage (strength and form): "lisinopril 10 MG Oral Tablet [Zestril]"
 * is Zestril, 10 mg oral tablet. Null for a name it can't read.
 * @param {string} full
 */
export function medicineOf(full) {
  const brand = /\s\[([^\]]{1,80})\]$/.exec(full)?.[1] ?? null;
  const body = full.replace(/\s\[[^\]]*\]$/, '');
  const found = [...body.matchAll(STRENGTH)];
  if (!found.length) return null;
  const last = found[found.length - 1];
  const form = body.slice(/** @type {number} */ (last.index) + last[0].length).trim().toLowerCase();
  const strengths = found.map((m) => `${m[1]} ${UNITS[m[2]] ?? m[2].toLowerCase()}`);
  const ingredients = body.slice(0, /** @type {number} */ (last.index) + last[0].length).replace(STRENGTH, '').split('/').map((s) => s.trim()).filter(Boolean);
  if (!ingredients.length) return null;
  return { name: brand ?? cap(ingredients.join(' / ')), generic: ingredients.join(' / '), dosage: [strengths.join(' / '), form].filter(Boolean).join(' ') };
}

/**
 * Medicines that match what was typed: generics first, then brands, each with the form's values
 * (MedicationID as a name, Dosage). @param {string} q @param {AbortSignal} signal
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findMedicines(q, signal) {
  const r = await fetch(`${DRUGS}?name=${encodeURIComponent(q.trim().slice(0, 100))}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!r.ok) throw new Error(`RxNav answered ${r.status}`);
  return medicinesFrom(await r.json());
}

/** The matches in RxNav's answer (exported for its tests). @param {any} body */
export function medicinesFrom(body) {
  const groups = Array.isArray(body?.drugGroup?.conceptGroup) ? body.drugGroup.conceptGroup : [];
  /** @type {import('./RecordsScreen.jsx').LookupHit[]} */ const out = [];
  // Within each kind: the single medicine before combinations, then by form, then lowest strength first.
  const first = (/** @type {string} */ n) => Number((/([\d.]+)\s*(MG|MCG|ML|UNT|%)/i.exec(n) ?? [])[1] ?? Infinity);
  const order = (/** @type {any} */ a, /** @type {any} */ b) => (String(a.name).includes(' / ') ? 1 : 0) - (String(b.name).includes(' / ') ? 1 : 0)
    || String(a.name).replace(/^.*?\d[\d.]*\s*\S+\s*/, '').localeCompare(String(b.name).replace(/^.*?\d[\d.]*\s*\S+\s*/, ''))
    || first(String(a.name)) - first(String(b.name));
  for (const tty of ['SCD', 'SBD']) {
    const list = groups.filter((/** @type {any} */ g) => g?.tty === tty).flatMap((/** @type {any} */ g) => (Array.isArray(g.conceptProperties) ? g.conceptProperties : [])).filter((/** @type {any} */ c) => typeof c?.name === 'string').sort(order);
    for (const c of list) {
      if (typeof c?.name !== 'string' || !/^\d{1,10}$/.test(String(c.rxcui ?? ''))) continue;
      const m = medicineOf(c.name.slice(0, 300));
      if (!m || out.some((x) => x.id === String(c.rxcui))) continue;
      out.push({ id: String(c.rxcui), name: m.name, detail: m.name.toLowerCase() === m.generic.toLowerCase() ? m.dosage : `${m.dosage} · ${m.generic}`, values: { MedicationID: m.name, Dosage: m.dosage } });
    }
  }
  return out.slice(0, 25);
}
