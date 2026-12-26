// Ready-made rules and dates for one state show only to people with an address there. The full list stays on the table's own page and in search.
import { readyMade } from './yours.js';

const COLS = ['PlaceKey', 'StateKey', 'JurisdictionPlaceKey', 'IssuingPlaceKey'];
const stateOf = (store, k) => (!k ? null : /^state:US-/.test(k) ? k : /^(?:county:|place:|postal:US-)/.test(k) ? store.where('PlaceNames', (p) => p.PlaceKey === k)[0]?.StateKey ?? null : null);
/** Every state you keep an address or a place in. */
export const myStates = (store) => new Set([...store.all('Addresses').map((a) => a.StateKey), ...['SavedPlaces', 'Homes'].flatMap((t) => store.all(t).map((r) => stateOf(store, r.PlaceKey)))].filter(Boolean));
/** A block's rows without the ready-made ones for other states. */
export function near(store, table, rows) {
  const t = store.tables.get(table); const cols = COLS.filter((c) => t?.columns?.some((x) => x.name === c)); if (!cols.length || !rows.some((r) => readyMade(t, r))) return rows;
  const mine = myStates(store); return rows.filter((r) => { if (!readyMade(t, r)) return true; const k = cols.map((c) => r[c]).find((x) => /^(?:state:US-|county:|place:|postal:US-)/.test(x ?? '')); if (!k) return true; const st = stateOf(store, k); return !!st && mine.has(st); });
}
