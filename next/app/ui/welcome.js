// The first few minutes of a new library: who you are, where you live, who is with you. Every step can be skipped, and each answer is a record you can change later.
import { html, useState, app, SheetHead, Icon, SimplePick, closeSheets, go, toast } from './base.js';
import { STATES } from '../core/places.js';

const s = () => app.store;
const WHO = [['Partner', 'Partner'], ['Child', 'Child'], ['Parent', 'Parent'], ['Other', 'Someone else'], ['Dog', 'Dog'], ['Cat', 'Cat'], ['Pet', 'Another pet']]; const PET = { Dog: 'Dog', Cat: 'Cat', Pet: 'Other' };
/** Saves the answers as one step, so one Undo takes it all back. */
export function saveStart(store, { name, town, zip, state, own, folk }) {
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
export function Welcome() {
  const [i, setI] = useState(0); const [v, setV] = useState({ name: '', town: '', zip: '', state: '', own: '', folk: [{ name: '', who: 'Partner' }] }); const put = (k) => (e) => setV({ ...v, [k]: e.target.value }); const who = (n, x) => setV({ ...v, folk: v.folk.map((f, j) => (j === n ? { ...f, ...x } : f)) });
  const steps = [
    ['What should Seymour call you?', 'user', () => html`<label class="fld"><span>Your name</span><input id="wname" data-first autocomplete="name" value=${v.name} onInput=${put('name')} /></label><p class="fine2">Only this device sees it. Every step here can be skipped.</p>`],
    ['Where do you live?', 'house', () => html`<div class="opts"><label class="fld"><span>City or town</span><input data-first autocomplete="address-level2" value=${v.town} onInput=${put('town')} /></label><label class="fld"><span>State</span><select value=${v.state} autocomplete="address-level1" onChange=${put('state')}><option value="">Pick one</option>${STATES.map((x) => html`<option value=${x.key}>${x.name}</option>`)}</select></label><label class="fld"><span>ZIP</span><input inputmode="numeric" maxlength="5" autocomplete="postal-code" value=${v.zip} onInput=${put('zip')} /></label><label class="fld"><span>Is it yours?</span><select value=${v.own} onChange=${put('own')}><option value="">Skip</option>${['Own', 'Rent', 'Live with family', 'Employer or school provides it', 'Other'].map((x) => html`<option value=${x}>${x}</option>`)}</select></label></div><p class="fine2">Rules, deadlines and weather depend on the place. No street address is needed.</p>`],
    ['Who is with you?', 'users', () => html`${v.folk.map((f, n) => html`<div class="opts"><label class="fld"><span>Name</span><input data-first=${n === v.folk.length - 1} value=${f.name} onInput=${(e) => who(n, { name: e.target.value })} /></label><label class="fld"><span>They are</span><select value=${f.who} onChange=${(e) => who(n, { who: e.target.value })}>${WHO.map(([k, w]) => html`<option value=${k}>${w}</option>`)}</select></label></div>`)}<button onClick=${() => setV({ ...v, folk: [...v.folk, { name: '', who: 'Child' }] })}><${Icon} name="plus" size=${16} />Someone else</button>`],
    ['How much do you want to see?', 'layers', () => html`<p>Simple shows the few most useful pages and tools in each module. Everything shows all of it. You can switch any time.</p><${SimplePick} />`],
    ['One more thing: keep a copy', 'archive', () => html`<p>Your library is only on this device. If the browser's data is cleared or the device is lost, it is gone. Once you have added a few things, save an encrypted copy somewhere else, such as your own cloud folder or a USB drive.</p><p>Coming back with a copy, or bringing a list from another app? Both are one press from here.</p>`],
  ]; const [t, ic, body] = steps[i]; const last = i === steps.length - 1; const next = () => { if (i === 2) { try { saveStart(s(), v); } catch (e) { toast(e.message); return; } } setI(i + 1); }; const to = (h) => () => { closeSheets(); go(h); };
  return html`<${SheetHead} title=${t} sub=${`Step ${i + 1} of ${steps.length}`} /><form id="wform" class="sbody welcome" key=${i} onSubmit=${(e) => { e.preventDefault(); if (!last) next(); }}><${Icon} name=${ic} size=${46} />${body()}</form><footer class="sfoot">${i > 0 && i < 3 && html`<button onClick=${() => setI(i - 1)}>Back</button>`}<span class="grow" />${last ? html`<button onClick=${to('x-import')}>Bring in a list</button><button onClick=${to('x-backup')}>Open a copy</button><button class="primary" data-first onClick=${to('home')}>Start</button>` : html`<button class="primary" type="submit" form="wform">Next</button>`}</footer>`;
}
