// Forms: Enter saves and never closes, what is already chosen is not asked again, and the focus has somewhere to go.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { html } from '../app/ui/base.js'; import { toldIn } from '../app/ui/record.js'; import { Store } from '../app/core/store.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url))); const s = new Store(structuredClone(tables));
const files = ['ui', 'modules'].flatMap((d) => readdirSync(new URL(`../app/${d}/`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => [`${d}/${f}`, readFileSync(new URL(`../app/${d}/${f}`, import.meta.url), 'utf8')]));
test('a button sends its form only when it says so', () => { assert.equal(html`<button class="iconb">x</button>`.props.type, 'button'); assert.equal(html`<button type="submit">Save</button>`.props.type, 'submit'); });
test('every form has a button that sends it', () => { const bad = []; for (const [f, text] of files) for (const m of text.matchAll(/<form\b[\s\S]*?<\/form>/g)) if (!/type="submit"/.test(m[0]) && !/onSubmit=\$\{\(e\) => e\.preventDefault\(\)\}/.test(m[0]) && !/id="wform"/.test(m[0])) bad.push(`${f}: ${m[0].slice(0, 80)}`); assert.deepEqual(bad, []); });
test('no Cancel throws typed words away without asking', () => { for (const [f, text] of files) for (const m of text.matchAll(/onClick=\$\{closeSheet\}>Cancel</g)) assert.ok(f === 'ui/base.js', `${f} at ${m.index}`); });
test('what was chosen on the way to a form is said, not asked', () => {
  assert.deepEqual(toldIn(s.t('Works'), { WorkType: 'Book' }), ['WorkType']); assert.deepEqual(toldIn(s.t('FuelLogs'), { VehicleID: 3 }), ['VehicleID']);
  assert.deepEqual(toldIn(s.t('PersonWorks'), { Status: 'Want to' }), []); assert.deepEqual(toldIn(s.t('Vehicles'), { ModelYear: 2019, VehicleType: null }), []); assert.deepEqual(toldIn(s.t('Tasks'), { EntityType: 'Vehicles', EntityKey: 'x' }), []);
});
test('a button that names a kind and a state never asks for them again', async () => {
  const { presetOf, helpOf } = await import('../app/ui/record.js'); const s = new Store(JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url)))); const where = [['Status', 'is', 'In progress'], ['WorkID.WorkType', 'in', ['Magazine', 'Book']]];
  assert.equal(presetOf(where, 'a book I’m reading').links.WorkID.WorkType, 'Book'); assert.equal(presetOf(where).links.WorkID.WorkType, 'Magazine'); assert.deepEqual(toldIn(s.t('PersonWorks'), { Status: 'In progress' }, true), ['Status']); assert.equal(helpOf("Shown in each module's own words: Want to read, Playing, Seen."), null);
});
