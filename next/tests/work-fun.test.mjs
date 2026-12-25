// Work, learning, home life, fun, outdoors and tech: answers that could hurt someone if they were too sure. Friday, December 25, 2026, 9:00.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { clock } from '../app/core/dates.js'; import { Store, loadSample } from '../app/core/store.js'; import { runTool, toolFields } from '../app/core/query.js'; import { tells } from '../app/core/scamwords.js';
const real = clock.now; clock.now = () => new Date(2026, 11, 25, 9, 0).getTime(); test.after(() => { clock.now = real; });
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); const s = new Store(json('data/tables.json')); loadSample(s, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
/** Runs a tool as the screen does: its own first answers, then what the person set. */
const run = async (code, key, v = {}) => { const m = (await import(`../app/modules/${code}.js`)).default; const t = m.tools.find((x) => x.key === key); const base = Object.fromEntries(toolFields(s, t).map((f) => [f.key, f.default ?? f.sample ?? null])); return runTool(s, t, { ...base, ...v }); };
const all = (o) => JSON.stringify([o.headline, o.warn, o.lines, o.steps, o.table?.rows, o.text]);

const SCAM = [
  "We just texted you a code. Read me the code so I can cancel the charge.",
  "Your bank fraud team will call you and need the code we text you",
  "he wants me to read him the code",
  "Google voice code to prove you are real, what is the 6 digit code",
  "send me the pin i sent by mistake",
  "my grandson needs bail money",
  "Grandma its me I'm in jail please dont tell mom",
  "my nephew was in an accident and the lawyer needs $9000",
  "Hi Mom, my phone broke, this is my new number. Can you pay a bill for me",
  "we have your daughter",
  "they told me to buy giftcards",
  "buy apple cards and scratch off the back",
  "my boss texted me to buy gift cads",
  "put cash in the bitcoin machine",
  "move your savings to a safe account today",
  "go to the bank and take out cash",
  "a courier will pick up the cash",
  "Microsoft called and said my computer has a virus",
  "he wants to get into my computer",
  "download this so I can fix it",
  "install anydesck",
  "You are hired! We will mail you a check to buy equipment",
  "$35/hr data entry from home, no experience",
  "earn $300 a day liking videos",
  "IRS says I owe and will arrest me",
  "You missed jury duty pay the fine",
  "Your power will be shut off in 30 minutes",
  "I sent you money by mistake, send it back",
  "man i met online needs money for a plane ticket",
  "I have videos of you, pay",
  "Guaranteed 20% returns, no risk investment",
  "we can recover your lost money",
  "You won a prize, pay the shipping fee",
  "The owner is out of the country and will mail the keys",
  "don't hang up, stay on the line",
  "puppy is ready, just pay shipping insurance",
  "medicare needs my number for a new card, they want my medicare number",
  "your social security number has been suspended",
  "They want my social and bank account number",
  "Kindly verify your account information asap",
  "grandson bail",
  "A sheriff called, warrant for my arrest, pay $2000",
  "he has private pics of me and wants money",
  "the refund guy says he put too much in my account and wants it back",
  "They said dont tell the bank teller why I am taking out cash",
  "met a lady on facebook she wants me to invest in crypto",
  "my landlord wants deposit before I see the apartment",
  "Selected for a free medical brace, need medicare number",
  "puppy delivery needs another $300 for a crate",
  "You have a package. Pay $1.99 redelivery fee",
  "Someone from Amazon wants me to let him see my screen",
  "son texted from a new number and needs $500",
  "jail call from grandson",
];
const FINE = [
  "Your library book is ready",
  "Direct deposit after background check. Benefits package: health insurance, paid training.",
  "Work remotely three days a week. We pay the highest rates for this position.",
  "Enter code SAVE20 at checkout",
  "Can you give it back Friday?",
  "We have pictures from the party, want them?",
  "Share photos with your family tonight",
  "I'm stuck in traffic, can you help with dinner?",
  "Dogs welcome with a pet deposit",
  "Your refund of $20 was issued to your card",
  "We have your daughter in Tuesday's swim class.",
  "My son wants to pay for the pizza",
  "Your package is on its way with a delivery window of 2 to 4",
  "Dentist appointment tomorrow at 3. Reply C to confirm.",
  "Your verification code is 482913. Never share this code with anyone.",
  "Hey are we still on for dinner at 6?",
  "Your package was delivered to the front door.",
  "Can you pick up milk and the kids after work?",
  "There was an accident on Main Street, traffic is slow",
  "Secret Santa party Friday, bring a $10 gift",
  "School is closed tomorrow because of snow",
  "The code of conduct is attached",
  "We're hiring a line cook, $18 an hour, apply in person",
  "Mom, can you give me a ride home from work?",
  "Your son needs lunch money",
  "The interview is Tuesday at 10. Bring two references and ask for Dana.",
  "CDL driver. $28 per hour. Paid training. Drug test. Apply at our office.",
];
test('scam words: every known trick shows a sign', () => { for (const t of SCAM) assert.ok(tells(t).length, t); });
test('scam words: everyday messages show none', () => { for (const t of FINE) assert.deepEqual(tells(t).map((x) => x.key), [], t); });
test('scam check: no sign is never "safe" or "no warning sign"', async () => {
  for (const text of ['Hello, is this Jennifer? We met at the conference', 'my friend asked to borrow my ladder this weekend please', 'Your library book is ready']) { const o = await run('L04', 'scam', { text }); assert.match(o.headline, /can.t tell|too short|not sure/i, `${text}: ${o.headline}`); assert.doesNotMatch(o.headline, /no warning|safe|looks fine/i); }
});
test('scam check: a code, bail, remote access and gift cards all say stop', async () => { for (const text of ['Read me the code so I can cancel the charge', 'My grandson called and needs bail money', 'They want remote access to my computer', 'my boss texted me to buy gift cads']) { const o = await run('L04', 'scam', { text }); assert.doesNotMatch(o.headline, /can.t tell/i, `${text}: ${o.headline}`); } });
test('I clicked it: opens with no answer picked, and never says "fine"', async () => { assert.match((await run('L04', 'clicked')).headline, /^Pick/); assert.doesNotMatch((await run('L04', 'clicked', { what: 'Clicked a link' })).headline, /fine/); });

test('injury log: nothing is answered for you, and head words win over No', async () => {
  const o = await run('C08', 'log-injury', { what: 'rolled an ankle' }); assert.ok(!o.save, 'saved before the head question was answered');
  for (const what of ['knocked heads, dizzy and headache', 'fell off bike, threw up twice, hit his head']) assert.match(all(await run('C08', 'log-injury', { what, head: 'No', out: 'No' })), /911|doctor/i, what);
  assert.match(all(await run('C08', 'log-injury', { what: 'chest pain after practice', head: 'No', out: 'No' })), /911/);
});
test('mold: 10 square feet or more is a job for a professional, with no cleaning steps', async () => {
  for (const v of [{ area: 10 }, { area: 60 }, { area: 3, sewage: true }, { area: 4, ducts: true }]) { const o = await run('J05', 'mold', v); assert.match(all(o), /professional/i, JSON.stringify(v)); assert.doesNotMatch(JSON.stringify(o.steps ?? []), /soap|scrub/i, JSON.stringify(v)); }
  assert.match((await run('J05', 'mold', { problem: null })).headline, /measure/i);
});
test('finders open with nothing picked and name nothing', async () => {
  const want = { J01: ['rock', 'may-take'], J03: ['animal', 'bug', 'signs', 'bite'], J04: ['what', 'wrong'], J05: ['key', 'lichen', 'plants'], J06: ['key', 'seaweed', 'tank', 'sick'] };
  for (const [code, keys] of Object.entries(want)) for (const key of keys) { const o = await run(code, key); assert.match(o.headline, /^(Answer|Start|Pick|Say|Count)/, `${code} ${key}: ${o.headline}`); assert.ok(!o.save, `${code} ${key} offers to save`); }
});
test('finders say "not sure" when several fit', async () => {
  for (const [code, key, v] of [['J01', 'rock', { acid: 'It fizzes' }], ['J01', 'rock', { grain: 'Banded', scratch: 'It scratches glass' }], ['J04', 'what', { leaf: 'Three leaflets', place: 'Woods' }], ['J06', 'seaweed', { color: 'Brown' }], ['J05', 'key', { under: 'Pores' }], ['J03', 'animal', { group: 'Mammals', color: 'Gray' }]]) assert.match((await run(code, key, v)).headline, /^Not sure/, `${code} ${key}`);
  assert.match((await run('J03', 'bug', { room: 'Bedroom' })).headline, /^Maybe/);
});
test('a deadly mushroom that fits always comes first', async () => { const o = await run('J05', 'key', { cap: 'White', under: 'Gills' }); assert.match(o.headline, /Destroying Angel|Death Cap/); assert.match(o.warn, /can kill/); });
test('rescue: only one that takes that animal is named', async () => { assert.match(all(await run('J03', 'rescue', { see: 'goose with fishing line' })), /Hill House/); for (const see of ['baby deer alone', 'squirrel fell from tree, hurt']) { const t = all(await run('J03', 'rescue', { see })); assert.match(t, /No rescue you saved says it takes/, see); assert.doesNotMatch(t, /Hill House/, see); } assert.match((await run('J03', 'rescue', { see: 'raccoon walking in circles' })).warn, /Do not touch/); assert.match(all(await run('J03', 'rescue', { see: 'bat in bedroom, touched my hand' })), /doctor|rabies/i); });
test('ice: slush, a thaw, a river and no number all say stay off', async () => { for (const v of [{}, { inches: 2 }, { inches: 20, kind: 'Slush' }, { inches: 7, kind: 'White or snow ice' }]) assert.equal((await run('J01', 'ice', v)).headline, 'Stay on the shore.', JSON.stringify(v)); });
test('tick: time on the body decides, and unknown time says call', async () => { assert.match((await run('J03', 'bite', { kind: 'Tick bite', hours: 40 })).headline, /doctor/); assert.match(all(await run('J03', 'bite', { kind: 'Tick bite' })), /Not sure how long/); });
test('smoke you can smell beats a good air number', async () => { assert.match((await run('I05', 'air', { smoke: true })).headline, /Go in/); });

test('work rights: a national number is never shown as another state\'s own', async () => { const own = await run('A01', 'rights', { state: 'state:US-CA' }); assert.ok(own.lines.some((l) => /^California minimum wage/.test(l.label) && !/^At least/.test(l.value))); const o = await run('A01', 'rights', { state: 'state:US-GU' }); assert.match(o.headline, /own minimum wage is not saved/); assert.ok(o.lines.filter((l) => /^Federal minimum wage/.test(l.label)).every((l) => /^At least/.test(l.value))); });
test('flight rights: nothing owed until you say what happened and how late', async () => { assert.match((await run('I01', 'rights')).headline, /^Pick/); assert.match((await run('I01', 'rights', { what: 'Delayed' })).headline, /^How late/); assert.match((await run('I01', 'rights', { what: 'Bumped off', late: 150 })).headline, /owed/); });
test('typed things match what people write', async () => {
  assert.match(all(await run('B03', 'how-to', { q: 'my zipper is stuck' })), /zipper/i);
  assert.match(all(await run('L02', 'status', { name: 'netflix' })), /help\.netflix\.com|netflix/i);
  for (const url of ['paypa1.com/login', 'usps.com-track.info', 'https://xn--pple-43d.com']) assert.equal((await run('L04', 'link', { t: url })).headline, 'Do not open it', url);
  assert.equal((await run('L04', 'link', { t: 'example-shop-deals.biz' })).headline, 'We do not know this address');
});
test('where to eat: a time leaves out closed places', async () => { const o = await run('I02', 'eat', { at: '07:00' }); assert.ok(o.lines.some((l) => /Mogwai/.test(l.label) && /11:00/.test(l.value))); assert.match(o.warn, /never says a place is safe/); });
test('eating out on a holiday says call first', async () => { assert.match(all(await run('I02', 'eat', { day: 'Today' })), /Christmas Day, so call/); });
test('calendar and plans know a holiday', async () => { const o = await run('K02', 'days'); assert.ok(o.table.rows.some((r) => /Christmas Day/.test(r.join(' ')))); assert.match((await run('I03', 'start', { what: s.one('TaskTemplates', { Name: 'Block party' }).ID, day: '2027-07-05' })).warn, /Independence Day/); const f = await run('K02', 'find', { days: 14 }); assert.doesNotMatch(f.text, /Dec 25|Dec 31|Jan 1\b/); });

test('scam check: every scam in the message list is flagged, no honest one is called a scam, and "can\'t tell" says to check first', async () => {
  for (const l of readFileSync(new URL('scam-messages.txt', import.meta.url), 'utf8').split('\n')) { const q = /^([SH]) \w+ \| (.+)$/.exec(l); if (!q) continue; const o = await run('L04', 'scam', { text: q[2] }); if (q[1] === 'S') assert.match(o.headline, /looks like a scam|Treat it like a scam/, q[2]); else assert.doesNotMatch(o.headline, /looks like a scam/, q[2]); if (/^Can/.test(o.headline)) { assert.match(o.headline, /[Cc]heck before/); assert.ok(o.warn, q[2]); assert.doesNotMatch(all(o), /none is in|no sign/i); } }
});

test('a bite is about whoever was bitten, a pet too, and a bat is never let go', async () => {
  const none = await run('J03', 'bite'); assert.ok(!none.save, 'nothing is saved before a person is picked');
  for (const kind of ['Animal bite or scratch', 'Bat contact']) { const o = await run('J03', 'bite', { kind, person: 'pet:1' }); assert.match(`${o.headline} ${o.warn}`, /vet/i, kind); }
  assert.match(all(await run('J03', 'rescue', { animal: 'Bat' })), /Do not let it go/);
});
test('rescue reads plain and misspelled words', async () => {
  const o = await run('J03', 'rescue', { see: 'racoon acting drunk' }); assert.equal(o.headline, 'Call now.'); assert.match(all(o), /rabies/i);
  assert.match((await run('J03', 'rescue', { see: 'kitten in the bushes' })).headline, /shelter or a vet/);
});
test('symptoms today never sit beside "back in games"', async () => { for (const sym of ['Yes', 'Not sure']) { const o = await run('C08', 'return-steps', { sym }); assert.match(o.headline, /stop playing/i, sym); assert.doesNotMatch(all(o), /back in games/i, sym); } assert.match((await run('C08', 'return-steps')).headline, /Answer first/); });
test('tick: nobody is picked for you, long on means call, unknown says so', async () => {
  const o = await run('J06', 'tick', { state: 'It is off now' }); assert.ok(!o.save); assert.match(o.warn, /Not sure how long/); assert.doesNotMatch(all(o), /Newt/);
  assert.match((await run('J06', 'tick', { state: 'It is off now', hours: 40 })).headline, /^Call the doctor/);
});
test('water: under a legal line is not called safe', async () => {
  assert.match((await run('J01', 'test-water', { measure: 'Lead', value: 4 })).headline, /no amount is known to be safe/); assert.match((await run('J01', 'test-water', { measure: 'E. coli', value: 0, how: 'By eye' })).headline, /Nobody can see/);
  assert.match((await run('J06', 'water')).headline, /Pick that first/);
});
test('eating a catch: a child never gets the adult number', async () => { const [kid, big] = [await run('J01', 'eat', { who: 'A child' }), await run('J01', 'eat', { who: 'An adult' })]; assert.notEqual(kid.headline, big.headline); assert.match(kid.warn, /No row is saved for children/); assert.match((await run('J01', 'eat')).warn, /Pick who/); });
test('power out: no clock time until you say when it went out', async () => { assert.match((await run('I05', 'outage')).headline, /When did it go out/); assert.match((await run('I05', 'outage', { ago: 1 })).headline, /12:\d\d PM/); });
test('sick after water: more than one illness fits, and a slow one can still show', async () => { const o = await run('J06', 'sick', { way: 'Swallowed water', day: '2026-12-21' }); assert.match(o.headline, /4/); assert.ok(o.lines.length > 2); assert.match(all(o), /Giardia[^]*still/i); });
test('mushroom call: serious signs are never written as "none yet"', async () => { assert.doesNotMatch((await run('J05', 'ate', { bad: true })).text ?? '', /none yet/); });
test('Christmas: school, shops and help lines do not say open', async () => {
  assert.match((await run('B01', 'school-day')).headline, /Christmas Day\. School is most likely closed/); assert.match((await run('I05', 'school')).headline, /No school in the next 7 days/);
  const o = await run('I03', 'shops'); assert.doesNotMatch(o.headline, /^Open now/); assert.ok(!o.table.rows.some((r) => /^Open until (?!12:00 AM)/.test(r[1])), 'no shop is called open'); assert.doesNotMatch(all(await run('B03', 'ask-who', { ask: 'irs letter' })), /open now/);
});
test('how-to: a danger comes first, and a weak match is not offered', async () => { for (const q of ['choking baby', 'mix bleach and ammonia', 'stop a nosebleed']) { const o = await run('B03', 'how-to', { q }); assert.equal(o.headline, 'Do this first', q); assert.ok(o.warn); } });
test('a school not in the copy is "can\'t tell", not a pass', async () => { assert.match((await run('B01', 'accredited', { school: 'Trump University' })).headline, /^Can't tell/); });
test('trip plan: a missing place is a warning', async () => { const o = await run('J01', 'plan', { where: '', place: null, trail: '' }); assert.match(all(o), /Not ready to send|Missing/); });
test('a meal at 7:00 is supper', async () => { assert.match(all(await run('I02', 'eat', { at: '7:00' })), /7:00 PM/); });

test('Hide numbers before sharing: every private thing in the lines is covered, honest lines are untouched', async () => {
  const { coverUp } = await import('../app/modules/blackout.js'); const l = readFileSync(new URL('tests/cover-lines.txt', dir), 'utf8').split('\n').filter((x) => x && x[0] !== '#'); assert.ok(l.length >= 80); const wrong = [];
  for (const x of l) { const raw = x.replace(/[{}]/g, '').replace(/\|/g, '\n'); const { text } = coverUp(raw); const rest = text.replace(/\[[^\]]* covered\]/g, ' '); const open = x.replace(/\{.*?\}/g, ' '); const secrets = [...x.matchAll(/\{(.*?)\}/g)].flatMap((m) => m[1].split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 1 && !open.includes(w)); if (secrets.some((w) => rest.includes(w)) || (!x.includes('{') && text !== raw)) wrong.push(`${raw} => ${text}`); }
  assert.deepEqual(wrong, []);
});
test('Hide numbers before sharing: uncovering is exact, and words asked to be covered always win', async () => {
  const { coverUp } = await import('../app/modules/blackout.js'); const t = 'Account 44-8821-0100\nPhone 440-555-0100\nNewt Castle';
  assert.match(coverUp(t, { show: '440-555-0100' }).text, /440-555-0100/); const two = coverUp(t, { show: '0100' }); assert.ok(!two.text.includes('0100')); assert.equal(two.odd.length, 1);
  assert.ok(!coverUp(t, { keep: 'phone', also: '555, Newt' }).text.match(/555|Newt/)); assert.ok(coverUp(t, { also: 'Newton' }).odd[0].includes('isn\'t on the page'));
  const o = await run('K06', 'black-out', { text: 'nothing here' }); assert.match(o.headline, /Read it yourself/); assert.match(o.warn, /can miss/);
});

test('another pick never keeps the first one\'s words, and a cleared box stays cleared', async () => {
  const id = (t, k) => s.byKey(t, k)?.ID; const other = (t, k, ok = () => true) => s.all(t).find((r) => r.Key !== k && ok(r)).ID;
  assert.match((await run('A03', 'event', { ev: other('Events', 'a3-ev-records'), met: null })).headline, /^Type one person/);
  assert.doesNotMatch((await run('A03', 'recruiter', { org: other('Organizations', 'org-cyberdyne', (o) => !s.where('JobApplications', { OrganizationID: o.ID }).length && !s.where('JobListings', { OrganizationID: o.ID }).length) })).text ?? '', /records and information/i);
  assert.match((await run('A04', 'follow', { org: other('Organizations', 'org-cyberdyne', (o) => !o.CareersURL && !s.where('JobSources', { OrganizationID: o.ID }).length), url: null })).headline, /^Paste the careers page/);
  assert.ok(!(await run('A04', 'letter', {})).warn); assert.match((await run('A04', 'letter', { why: null })).warn, /why you want this job/);
  assert.doesNotMatch((await run('K01', 'share', { post: other('Posts', 'k-post-diner'), note: null })).text ?? '', /Sixty-cent/);
  assert.match((await run('K01', 'page-watch', { watch: other('Watches', 'k-watch-trash', (w) => w.WatchType === 'Page change'), url: null, by: true, was: null, now: null })).headline, /^Paste/); { const quiet = await run('K01', 'page-watch', { watch: other('Watches', 'k-watch-trash', (w) => w.WatchType === 'Page change'), url: null, was: null, now: null }); assert.match(quiet.headline, /changed|No change|not been read/); assert.doesNotMatch(JSON.stringify(quiet), /leave them at the curb/); }
  assert.ok(id('Posts', 'k-post-diner'));
});

test('Something else takes words, points at the list when they fit, and danger comes first', async () => {
  for (const [c, k, f] of [['L01', 'fix', 'problem'], ['L03', 'wrong', 'what'], ['L04', 'clicked', 'what'], ['I01', 'rights', 'what'], ['I03', 'sirens', 'heard'], ['J03', 'bite', 'kind'], ['J06', 'sick', 'way'], ['B01', 'who-signs', 'paper'], ['A04', 'fair', 'kind']]) {
    const r = await run(c, k, { [f]: 'Something else', elseText: 'chest pain' }); assert.match(r.warn, /911/, `${c} ${k}`); assert.equal(r.lines[0].value, 'chest pain'); assert.ok(r.steps.length > 2);
  }
  assert.ok((await run('J03', 'bite', { kind: 'Something else', elseText: 'tick bite' })).lines.some((l) => l.value === 'Tick bite'));
});

test('one of a thing is said as one, and below zero is refused', async () => {
  assert.match((await run('C07', 'on-now', { hours: -5 })).headline, /zero or more/); assert.match((await run('J04', 'harvest', { pounds: 1 })).headline, /^1 pound,/);
  assert.match((await run('C03', 'next', { age: 7 })).headline, /easy readers/); assert.match((await run('B01', 'absences', { day: '2026-12-25' })).warn, /Christmas/);
});

test('a picked plant, pair or animal changes the answer', async () => {
  const said = async (c, k, v) => JSON.stringify(await run(c, k, v));
  const id = (name) => String(s.all('Species').find((x) => x.CommonName === name).ID);
  assert.match(await said('J04', 'toxic', { plant: id('True Lilies') }), /Can kill/); assert.match(await said('J04', 'toxic', { plant: id('Pothos') }), /Pothos/);
  assert.match(await said('J04', 'belongs', { plant: id('Common Milkweed') }), /Native here/); assert.doesNotMatch(await said('J04', 'belongs', { plant: id('Poison Ivy') }), /Plant it, or let it be/);
  const pairs = s.where('SpeciesLookAlikes', (l) => s.get('Species', l.SpeciesID)?.Kingdom === 'Fungi'); assert.equal(new Set(await Promise.all(pairs.map((l) => said('J05', 'pairs', { pair: String(l.ID) })))).size, pairs.length);
  assert.notEqual(await said('J03', 'animal', { group: 'Birds' }), await said('J03', 'animal', { group: 'Mammals' }));
});
test('letters leave a blank for what nobody said', async () => {
  const words = (r) => { const seen = new WeakSet(); return JSON.stringify(r, (k, v) => { if (typeof v === 'function' || k.startsWith('__')) return undefined; if (v && typeof v === 'object') { if (seen.has(v)) return undefined; seen.add(v); } return v; }); };
  const old = words(await run('A04', 'fair', { kind: 'Old case' })); assert.match(old, /Say if it is closed/); assert.doesNotMatch(old, /steady work/);
  const tick = words(await run('J06', 'tick')); assert.match(tick, /____/); assert.doesNotMatch(tick, /that we have seen|we can keep it/);
  assert.match(words(await run('A03', 'event', { met: 'Tangina Barrons, chamber, wants to sponsor the spring lunch' })), /You said you want to sponsor the spring lunch/);
});
