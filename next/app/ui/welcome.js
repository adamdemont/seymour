// The first minute of a new library: your name, then where you live. Both can be skipped, and each answer is a record you can change later. The rest is asked later, one quiet line at a time, on Home.
import { html, useState, app, SheetHead, closeSheet, leaveSheet, closeSheets, openSheet, go, toast } from './base.js';
import { STATES } from '../core/places.js';

const s = () => app.store;
const PET = { Dog: 'Dog', Cat: 'Cat', Pet: 'Other' };
/** Saves the answers as one step, so one Undo takes it all back. */
export function saveStart(store, { name = '', town = '', zip = '', state = '', own = '', folk = [] }) {
  return store.group('Getting started', 'Edit', () => {
    const me = store.me(); const n = name.trim().split(/\s+/); if (name.trim()) store.save('People', { FirstName: n[0], ...(n.length > 1 ? { LastName: n.slice(1).join(' ') } : {}) }, { id: me.ID });
    const z = /^\d{5}$/.test(zip.trim()) ? zip.trim() : null; let home = null;
    if (town.trim() || z || state || own) {
      const a = town.trim() || z || state ? store.save('Addresses', { CityText: town.trim() || null, StateKey: state || null, PostalCodeText: z, PostalCodeKey: z ? `postal:US-${z}` : null, CountryKey: 'country:US' }) : null;
      if (z && !store.one('PlaceNames', { PlaceKey: `postal:US-${z}` })) store.save('PlaceNames', { PlaceKey: `postal:US-${z}`, Name: town.trim() ? `${town.trim()} ${z}` : z, ShortName: town.trim() || z, PlaceKind: 'ZIP or postal code', StateKey: state || null, CountryKey: 'country:US' });
      home = store.save('Homes', { Name: 'My home', HomeUse: 'Main home', Ownership: own || null, AddressID: a?.ID ?? null, PlaceKey: z ? `postal:US-${z}` : state || null });
      if (z || town.trim()) store.save('SavedPlaces', { Name: 'Home', PlaceType: 'Home', IsDefault: 1, HomeID: home.ID, AddressID: a.ID, PlaceKey: z ? `postal:US-${z}` : null, Icon: 'house' });
    }
    for (const f of folk) {
      if (!f.name.trim()) continue; if (PET[f.who]) { store.save('Pets', { Name: f.name.trim(), Species: PET[f.who], Status: 'With us', HomeID: home?.ID ?? null }); continue; }
      const p = store.save('People', { FirstName: f.name.trim() }); store.save('PersonRelationships', { PersonID: me.ID, RelatedPersonID: p.ID, RelationshipType: f.who }); if (f.who !== 'Other') store.save('FamilyMembers', { PersonID: p.ID, FamilyRole: f.who, IsChild: f.who === 'Child' ? 1 : 0 });
    }
  });
}
/** The second question by itself, for a page that needs a town and has none. */
export const askHome = () => openSheet(() => html`<${Welcome} only=${1} />`);
export function Welcome({ only = null }) {
  const [i, setI] = useState(only ?? 0); const [v, setV] = useState({ name: '', town: '', zip: '', state: '' }); const put = (k) => (e) => setV({ ...v, [k]: e.target.value }); const to = (h) => { closeSheets(); go(h); };
  const steps = [
    ['What should Seymour call you?', () => html`<label class="fld"><span>Your name</span><input id="wname" data-first autocomplete="name" value=${v.name} onInput=${put('name')} /></label><p class="fine2">Already have a Seymour library? <button type="button" class="linkb" onClick=${() => { app.ui.openCopy = true; to('x-backup'); }}>Open your saved copy</button></p>`],
    ['Where do you live?', () => html`<label class="fld"><span>City or town</span><input data-first autocomplete="address-level2" value=${v.town} onInput=${put('town')} /></label><div class="two1"><label class="fld"><span>State</span><select value=${v.state} autocomplete="address-level1" onChange=${put('state')}><option value="">Pick one</option>${STATES.map((x) => html`<option value=${x.key}>${x.name}</option>`)}</select></label><label class="fld"><span>ZIP</span><input inputmode="numeric" maxlength="5" autocomplete="postal-code" value=${v.zip} onInput=${put('zip')} /></label></div><p class="fine2">For your weather and your state's rules. No street address is needed.</p>`],
  ]; const [t, body] = steps[i]; const last = i === steps.length - 1;
  const keep = (x) => { try { if (Object.values(x).some((y) => y.trim())) saveStart(s(), x); return true; } catch (e) { toast(e.message); return false; } }; const next = () => { const { name, ...place } = v; if (keep(last ? place : { name })) { if (only !== null) { closeSheet(); if (Object.values(place).some((y) => y.trim())) toast('Saved where you live.', { undo: true }); } else if (last) to('home'); else setI(1); } };
  const skip = () => (last ? to('home') : setI(1));
  return html`<${SheetHead} title=${t} sub=${only === null ? `Step ${i + 1} of ${steps.length}` : null} /><form id="wform" class="sbody welcome" key=${i} onSubmit=${(e) => { e.preventDefault(); next(); }}>${body()}</form><footer class="sfoot">${i > 0 && only === null && html`<button onClick=${() => setI(i - 1)}>Back</button>`}<span class="grow" />${only === null ? html`<button class="skipb" onClick=${skip}>Skip</button>` : html`<button onClick=${leaveSheet}>Cancel</button>`}<button class="primary" type="submit" form="wform">${last ? only === null ? 'Done' : 'Save' : 'Next'}</button></footer>`;
}
