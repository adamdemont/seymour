// A ZIP code's USDA plant hardiness zone (Garden, December 16): the USDA's 2023 Plant Hardiness
// Zone Map (made with Oregon State University's PRISM Climate Group), from commons' places data
// through Seymour's own relay since December 20 (it was phzmapi.org). Asked only when you press
// Find my zone; only the ZIP code goes.

/** The zone in the relay's answer about a ZIP code, or null (exported for its tests). @param {any} body */
export function zoneFrom(body) {
  const h = body?.hardiness;
  const zone = typeof h?.zone === 'string' && /^\d{1,2}[ab]$/.test(h.zone) ? h.zone : null;
  if (!zone) return null;
  const range = typeof h.rangeF === 'string' && /^-?\d{1,3} to -?\d{1,3}$/.test(h.rangeF) ? h.rangeF : null;
  return { zone, range };
}

/**
 * The zone for a five-digit ZIP code, as a lookup's one match, or none.
 * @param {string} zip @param {AbortSignal} signal @param {(range: string | null) => string} detail
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findZone(zip, signal, detail) {
  if (!/^\d{5}$/.test(zip)) return [];
  const { openAsk } = await import('./spec/open-data.js');
  const a = await openAsk(`/api/svc/places/about?ref=${encodeURIComponent(`postal:US-${zip}`)}`, signal);
  if (a.state !== 'ok') {
    if (signal.aborted) return [];
    throw new Error("The places data didn't answer");
  }
  const z = zoneFrom(a.body);
  return z ? [{ id: zip, name: z.zone, detail: detail(z.range), values: { HardinessZone: z.zone } }] : [];
}
