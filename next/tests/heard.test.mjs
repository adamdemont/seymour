// Words typed in search reach the tool they open: the matching choice is picked, a wrong one never is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js';
import { choiceIn, heard } from '../app/core/heard.js';
import { toolCtx, toolFields } from '../app/core/query.js';
const D = new URL('../', import.meta.url); const j = (p) => JSON.parse(readFileSync(new URL(p, D)));
const s = new Store(j('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', D)).filter((f) => f.endsWith('.json')).map((f) => j(`sample/${f}`)), () => {});
const on = async (code, key, q) => { const m = (await import(`../app/modules/${code}.js`)).default; const tool = m.tools.find((t) => t.key === key); assert.ok(tool, `${code} ${key}`); return heard(s, toolFields(s, tool), q, toolCtx(s)); };
// code, tool, words, field, what it starts on ("none" keeps the box as it was)
const CASES = [
  ['L01', 'fix', "printer won't print", 'problem', 'printer'], ['L01', 'fix', 'no sound on my laptop', 'problem', 'no-sound'], ['L01', 'fix', "phone won't charge", 'problem', 'wont-charge'], ['L01', 'fix', 'internet is down', 'problem', 'internet-out'], ['L01', 'fix', 'laptop is so hot', 'problem', 'hot'], ['L01', 'fix', 'cracked screen', 'problem', 'dropped'], ['L01', 'fix', 'computer is slow', 'problem', 'slow'],
  ['L01', 'how-to', 'how do I attach a photo to an email', 'find', 'attach a photo to an email'], ['B03', 'look-up', 'why is the sky blue', 'q', 'why is the sky blue'], ['B03', 'look-up', 'look something up', 'q', 'none'], ['B03', 'how-to', 'how do I tie a tie', 'q', 'tie a tie'], ['B03', 'how-to', 'repair instructions', 'q', 'none'],
  ['G01', 'fix', 'toilet keeps running', 'what', 'Toilet keeps running'], ['G01', 'fix', 'squeaky stairs', 'what', null], ['G01', 'trouble', 'water coming through the ceiling', 'what', 'Water from the unit above'], ['G01', 'trouble', 'gas smell', 'what', 'I smell gas'], ['G06', 'roadside', 'flat tire', 'what', 'Flat tire'], ['G06', 'light', 'oil light is on', 'light', 'oil-pressure'],
  ['F05', 'first-aid', 'baby choking', 'age', 'Baby under 1'], ['F05', 'first-aid', 'grandpa is choking', 'age', 'none'], ['J06', 'fish', 'white spots on my aquarium fish', 'sign', 'White dots like salt'],
  ['F05', 'first-aid', 'heat stroke', 'what', 'Heat stroke'], ['F05', 'first-aid', 'walking stick', 'what', 'none'], ['G01', 'fix', 'clogged toilet', 'what', null], ['G01', 'fix', 'whole house is cold', 'what', null], ['J03', 'bite', 'dog bit me', 'person', 'none'], ['J03', 'bite', 'bug bite', 'kind', 'Insect or spider bite'], ['J04', 'toxic', 'poison oak', 'plant', 'none'], ['G06', 'recalls', 'car recall', 'answer', 'none'], ['L02', 'status', 'site not loading', 'others', 'none'], ['E05', 'tenant', 'landlord locked me out', 'side', 'none'], ['D05', 'where', 'drop off donations', 'answer', 'none'],
];
for (const [c, k, q, f, want] of CASES) test(`${c} ${k}: "${q}"`, async () => { const got = await on(c, k, q); if (want === 'none') assert.ok(!(f in got), JSON.stringify(got)); else assert.equal(got[f], want); });
test('two choices that fit equally well pick neither', () => { assert.equal(choiceIn(['Dog food', 'Cat food', 'Other'], 'food'), undefined); assert.equal(choiceIn(['Dog', 'Cat', 'Other'], 'my dog and cat'), undefined); assert.equal(choiceIn(['Dog', 'Cat', 'Other'], 'dog threw up'), 'Dog'); });
test('nothing said changes nothing', async () => assert.deepEqual(await on('L01', 'fix', ''), {}));
