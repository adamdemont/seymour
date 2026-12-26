// Finding a town or ZIP to add to your places.
import { find } from './places.js';
import { str } from './keep.js';

export const lookups = [{
  id: 'place-find', service: 'places', label: 'Find it', sends: 'only the town or ZIP you typed.', tools: ['I05/add-place'],
  ask: (v) => { const q = str(v.q, 80); return !q || q.length < 3 ? { say: 'Type a town or a ZIP code first.' } : { key: q.toLowerCase(), q }; }, get: (net, { q }) => find(net, q),
  show: (l, s) => ({ items: l.map((r) => ({ title: r.label, label: 'Add', rows: [{ table: 'SavedPlaces', set: { Name: r.name, PlaceKey: r.ref ?? null, Latitude: r.lat, Longitude: r.lon, PlaceType: s.where('SavedPlaces', { IsDefault: 1 }).length ? 'Other' : 'Home', IsDefault: s.where('SavedPlaces', { IsDefault: 1 }).length ? 0 : 1 } }] })), credit: 'Place names from GeoNames (CC BY 4.0) and OpenStreetMap.' }),
}];
