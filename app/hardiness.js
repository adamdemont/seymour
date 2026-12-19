// A ZIP code's USDA plant hardiness zone (Garden, December 16), from phzmapi.org: the USDA's
// 2023 Plant Hardiness Zone Map (made with Oregon State University's PRISM Climate Group) as one
// small file per ZIP code, open to any site, no key. Asked from this device only when you press
// Find my zone; only the ZIP code goes.

/** The zone in phzmapi.org's answer, or null (exported for its tests). @param {any} body */
export function zoneFrom(body) {
  const zone = typeof body?.zone === 'string' && /^\d{1,2}[ab]$/.test(body.zone) ? body.zone : null;
  if (!zone) return null;
  const range = typeof body.temperature_range === 'string' && /^-?\d{1,3} to -?\d{1,3}$/.test(body.temperature_range) ? body.temperature_range : null;
  return { zone, range };
}

/**
 * The zone for a five-digit ZIP code, as a lookup's one match, or none.
 * @param {string} zip @param {AbortSignal} signal @param {(range: string | null) => string} detail
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findZone(zip, signal, detail) {
  if (!/^\d{5}$/.test(zip)) return [];
  const r = await fetch(`https://phzmapi.org/${zip}.json`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`phzmapi.org answered ${r.status}`);
  const z = zoneFrom(await r.json().catch(() => null));
  return z ? [{ id: zip, name: z.zone, detail: detail(z.range), values: { HardinessZone: z.zone } }] : [];
}
