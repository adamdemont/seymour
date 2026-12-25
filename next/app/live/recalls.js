// Safety recalls: every vehicle by year, make and model (NHTSA), and household products from the last two weeks and by brand (CPSC).
// A match is only "possible" until the person compares the VIN, model or lot number.
import { asDay, clock } from '../core/dates.js';
import { long, str } from './keep.js';
import { plainCase } from '../core/official.js';

const DAY = 24 * 60; const URGENT = 'Stop using it now'; const squash = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Year, make and model, from the picked model or from what was typed ("2019 Subaru Outback", "Ford F-150 XLT"). */
export function carOf(s, v) {
  const m = s.get('VehicleModels', v.VehicleModelID); const year = v.ModelYear ?? Number(/\b(19|20)\d\d\b/.exec(v.MakeModelText ?? '')?.[0]) ?? null; if (!year) return null;
  if (m) return { year, make: s.get('VehicleMakes', m.VehicleMakeID)?.Name, model: m.Name }; const t = String(v.MakeModelText ?? '').replace(/\b(19|20)\d\d\b/, '').trim(); const two = /^(land rover|alfa romeo|aston martin|mercedes[- ]benz|harley[- ]davidson)\s+(.+)$/i.exec(t); const x = two ?? /^(\S+)\s+(.+)$/.exec(t); return x ? { year, make: x[1], model: x[2] } : null;
}
export const vehicles = {
  id: 'recalls-vehicles', service: 'nhtsa', name: 'Vehicle recalls', every: 7 * DAY, tools: ['G06/recalls', 'X/recalls'],
  needs: (s) => s.where('Vehicles', (v) => !['Sold', 'Given away', 'Donated', 'Totaled', 'Returned'].includes(v.Status)).map((v) => ({ key: v.Key, row: v, car: carOf(s, v) })).filter((x) => x.car?.make && x.car.model).map((x) => ({ ...x, label: `${x.car.year} ${x.car.make} ${x.car.model}` })), missing: (s) => (s.all('Vehicles').length ? 'Fill in the year, make and model of your vehicle first.' : 'Add your vehicle first.'),
  async get(net, { car, label }) { const ask = (model) => net.relay('nhtsa', `Recalls for a ${label}`, `/api/svc/recalls/vehicle?make=${encodeURIComponent(car.make)}&model=${encodeURIComponent(model)}&year=${car.year}`); const a = await ask(car.model); const first = car.model.split(' ')[0]; return a.recalls?.length || first === car.model ? a : ask(first); }, // "Outback Limited" is listed as "Outback"
  keep(s, { row: v }, a, w) {
    for (const r of a.recalls ?? []) {
      const old = s.where('Recalls', (x) => x.Source === 'NHTSA' && squash(x.CampaignNumber).replace(/000$/, '') === squash(r.campaign).replace(/000$/, ''))[0]; const stop = r.parkIt || r.parkOutside;
      const row = w.put('Recalls', old?.Key ?? `nhtsa:${r.campaign}`, { CampaignNumber: r.campaign, Source: 'NHTSA', RecallKind: 'Vehicle', Component: plainCase(r.component)?.slice(0, 200) ?? null, Summary: long(r.summary, 1500), Hazard: long(r.consequence, 1000), FixText: long(r.remedy, 1000), IssuedDate: r.date, URL: r.url, UrgencyLevel: stop ? URGENT : 'Get it fixed soon', ...(stop ? { WhatToStopText: r.parkIt ? 'The notice says not to drive it until it is fixed.' : 'The notice says to park it outside, away from buildings, until it is fixed.' } : {}) });
      if (!s.one('RecallMatches', { RecallID: row.ID, EntityType: 'Vehicles', EntityKey: v.Key })) w.put('RecallMatches', `nhtsa:${r.campaign}:${v.Key}`, { RecallID: row.ID, EntityType: 'Vehicles', EntityKey: v.Key, MatchedOn: 'Model', Confidence: 'Possible' });
    }
    return a.recalls?.length ?? 0;
  },
};
const words = (t) => new Set(String(t ?? '').toLowerCase().match(/[a-z0-9]{3,}/g) ?? []); const brand = (s, b) => s.get('Brands', b.BrandID ?? s.get('Products', b.ProductID)?.BrandID)?.Name ?? null;
/** What you own that a notice could be about: the same brand, and either the model number or a shared word for the thing. */
export function matches(s, r) {
  const said = [r.title, ...r.makers, ...r.products.map((p) => p.name)].filter(Boolean).join(' '); const flat = squash([said, r.description, ...r.products.map((p) => p.model)].join(' ')); const w = words(`${r.title} ${r.products.map((p) => p.name).join(' ')}`); const out = [];
  for (const b of s.where('Belongings', (x) => !x.Status || !/^(Sold|Given away|Donated|Recycled|Thrown away|Lost|Stolen|Returned)$/.test(x.Status))) { const br = brand(s, b); if (!br || br.length < 3 || !new RegExp(`(^|[^a-z0-9])${br.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(said)) continue; const model = squash(b.ModelNumber); if (model.length >= 4 && flat.includes(model)) out.push([b, 'Model', 'Likely']); else if ([...words(`${b.Name} ${b.Category ?? ''}`)].some((x) => w.has(x) && !words(br).has(x))) out.push([b, 'Brand and name', 'Possible']); }
  return out;
}
export function keepProducts(s, list, w, { all = true } = {}) {
  let n = 0; for (const r of list) { const hit = matches(s, r); if (!all && !hit.length) continue; n++;
    const row = w.put('Recalls', `cpsc:${r.id}`, { CampaignNumber: r.number, Source: 'CPSC', RecallKind: 'Product', Component: str(r.title, 300), Summary: long(r.description, 1500), Hazard: long(r.hazard, 1000), FixText: long([r.options.join(' or '), r.remedy].filter(Boolean).join('. '), 1000), IssuedDate: r.date, URL: r.url, SoldWhereText: str(r.sellers.join(' '), 500), UrgencyLevel: /immediately stop|stop using/i.test(`${r.remedy} ${r.description}`) ? URGENT : 'Not said' });
    for (const [b, on, sure] of hit) if (!s.one('RecallMatches', { RecallID: row.ID, EntityType: 'Belongings', EntityKey: b.Key })) w.put('RecallMatches', `cpsc:${r.id}:${b.Key}`, { RecallID: row.ID, EntityType: 'Belongings', EntityKey: b.Key, MatchedOn: on, Confidence: sure }); }
  return n;
}
const PRODUCT_TOOLS = ['G03/recall', 'D08/recalls', 'X/recalls'];
export const products = {
  id: 'recalls-products', service: 'cpsc', name: 'Product recalls', every: DAY, tools: PRODUCT_TOOLS, needs: () => [{ key: 'recent', label: 'The last two weeks' }], get: (net) => net.relay('cpsc', 'Product recalls from the last two weeks', '/api/svc/recalls/recent'),
  keep(s, x, a, w) { const n = keepProducts(s, a.recalls ?? [], w); const used = new Set(s.all('RecallMatches').map((m) => m.RecallID)); w.sweep('Recalls', (r) => r.Key.startsWith('cpsc:') && !used.has(r.ID) && r.IssuedDate < asDay(clock.now() - 120 * 864e5)); return n; },
};
/** Older recalls, by the brands of what you own. Asked slowly, a few brands a day. */
export const brands = {
  id: 'recalls-brands', service: 'cpsc', name: 'Recalls for your brands', every: 30 * DAY, atMost: 5, tools: PRODUCT_TOOLS, needs: (s) => [...new Set(s.where('Belongings', (b) => brand(s, b)?.length >= 3).map((b) => brand(s, b)))].sort().map((b) => ({ key: b, label: b })), get: (net, { key: b }) => net.relay('cpsc', `Product recalls that name ${b}`, `/api/svc/recalls/products?brand=${encodeURIComponent(b)}`), keep: (s, x, a, w) => keepProducts(s, a.recalls ?? [], w, { all: false }),
};
