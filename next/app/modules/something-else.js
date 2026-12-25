// "My case isn't in the list": the last choice in a list of problems is always Something else. It takes words and gives a useful general answer. Not a module.
import { beyond, MOST } from '../core/redlines.js';
import { petNow } from '../core/redlines.js';
import { dangerIn } from '../core/danger.js';

export const ELSE = 'Something else';
const SOURCE = { label: 'Where this comes from', value: 'Not checked yet', note: 'General steps in Seymour\'s own words' };
/** By module, tool and field: the headline, the steps, the warning that always leads, and pages that may fit. */
const GENERAL = {
  G01: {
    trouble: ['what', 'Get people safe first, then stop the source', ['Anyone hurt, or fire, smoke or gas: get everyone out and call 911 from outside.', 'If it is safe to reach, turn off what feeds it: the water valve, the breaker, or the appliance.', 'Keep children and pets out of the room.', 'Take photos before you clean up.', 'Call the building or the landlord if you rent, or the right trade if you own.'], null, [['Where the shutoffs are', '#m-G01']]],
    fix: ['what', 'Make it safe, then find out what it is', ['Turn off its power or water before you touch it.', 'Look for the model number, and read the trouble page in its manual.', 'Take a photo before you take anything apart.', 'Stop and call a pro for gas, wiring behind the wall, a roof, a wall that holds up the house, or anything still wet or hot.', 'Under warranty? Call them first. A repair of your own can end it.'], 'Smell gas, see smoke or sparks, or feel a shock? Stop, get out, and call for help.', [['Find the manual', '#t-G01--manual']]],
    ready: ['hazard', 'Be able to stay home three days, or leave in ten minutes', ['Water: a gallon a person a day, and some for pets.', 'Food that needs no cooking, a light, a radio and a charged battery.', 'A week of medicines, and copies of your papers.', 'Pick a place to meet, and one person out of town to call.', 'Sign up for your county\'s alerts, and do what they say.'], null, []],
    water: ['worry', 'Ask for your water report, then test for that one thing', ['City water: the supplier must publish a yearly report. Ask for it, and look for your worry by name.', 'Your own well: nobody tests it but you. Ask the county health office which tests to run.', 'Use a lab your state has certified. Someone selling filters should not be the one testing.', 'Buy a filter only after a test, and only one certified for that substance.'], 'Water that suddenly changes color, smells of fuel, or makes people sick: stop drinking it and call the water supplier.', []],
  },
  G02: { change: ['what', 'The steps that fit most big changes', ['Write down the date, and count back from it.', 'List who must be told: work, school, bank, insurance, doctors and the post office.', 'Check what ends or begins: income, health insurance, a lease, benefits. Many have a deadline that starts on the day it happens.', 'Ask about money before you sign anything.', 'Pick one person to help, and tell them what you need.'], null, [['Tell everyone', '#t-G04--tell']]] },
  G03: {
    claim: ['what', 'Stop more damage, take photos, then call your insurance', ['Photo everything before you move it or throw it out.', 'Do what keeps it from getting worse, and keep the receipts.', 'Call the insurance company, and write down the claim number and the name.', 'Ask: "Is this kind of damage covered, and what is my deductible?"', 'List what was lost, with ages and prices. Don\'t guess high.'], null, []],
    care: ['what', 'Read its label first, then try a hidden spot', ['Look for a care tag, or the maker\'s page for that material.', 'Start with a dry cloth, then a damp one, then a little mild soap.', 'Test where nobody looks, and wait until it dries.', 'Never mix cleaners. Bleach with ammonia or an acid makes a poison gas.', 'Old, valuable or loved? Ask someone who works with that material.'], null, []],
  },
  G05: {
    emergency: ['see', 'Not sure? Call your vet now, and say what you see', ['Say when it started, what they ate, and whether they drink, eat, pee and poop.', 'Closed? Call an emergency vet. They will tell you if it can wait.', 'Don\'t give any medicine made for people.', 'Keep them warm, quiet and away from other pets.', 'Take a short video. It helps the vet.'], 'Go now, without waiting for a call back, for trouble breathing, collapse, a seizure, heavy bleeding, a swollen hard belly, straining to pee, or something poisonous.', [['What did they eat?', '#t-G05--safe']]],
    adopt: ['kind', 'Learn the animal before you say yes', ['How long does it live, and how big does it get?', 'What does it eat, and what will food, housing and vets cost each month?', 'Is there a vet near you who treats this animal? Call and ask first.', 'Is it allowed where you live, by the state, the city and the lease?', 'Who takes over if you can\'t keep it?'], null, []],
    meet: ['kind', 'Go slow, and keep them apart at first', ['Give the new one its own room, food and water.', 'Let them smell each other\'s things before they meet.', 'Keep the first meetings short, with you there and a way out for both.', 'Never leave them alone together until it has been calm for weeks. Some kinds never should be.', 'Ask a vet who treats this animal.'], 'Biting, chasing or hiding without eating? Separate them and call the vet.', []],
  },
  G06: {
    roadside: ['what', 'Get out of traffic, then call for help', ['Put the flashers on, and pull as far off the road as you can.', 'On a fast road, get out on the side away from traffic and stand behind the barrier. If you can\'t get out safely, stay buckled in.', 'Call roadside help: your insurance, your auto club, or the number on the car\'s papers.', 'Say where you are by mile marker or exit, and what the car did.', 'Don\'t get under the car, and don\'t accept a tow you didn\'t call.'], 'In a lane, hurt, or in danger: call 911 first.', [['Which light is on?', '#t-G06--light']]],
    light: ['light', 'Go by its color, then look it up in the manual', ['Red: stop as soon as it is safe, and turn the engine off.', 'Yellow or orange: drive gently, and have it checked soon.', 'Flashing: treat it as worse than steady.', 'Green or blue: something is on, not wrong.', 'The manual has every picture, near the front or under "warning lights".'], 'Red with steam, smoke, a burning smell, or brakes that feel wrong: stop now and don\'t drive it.', []],
  },
  F01: {
    'dental-emergency': ['what', 'Call a dentist today, and say what happened', ['Rinse with warm water, and look.', 'Bleeding: bite on clean gauze for 10 to 15 minutes.', 'Swelling: hold a cold cloth on the cheek.', 'Don\'t put aspirin on the gum, and don\'t glue anything.', 'Keep any piece that came out, and bring it.'], 'Trouble breathing or swallowing, swelling that spreads to the eye or neck, a broken jaw, or bleeding that won\'t stop: call 911 or go to an emergency room.', []],
    denture: ['what', 'Take it out, rest your mouth, and call the office', ['Say what changed, and when.', 'Don\'t file it, glue it or reline it yourself.', 'Leave it out at night, in water.', 'A sore, lump or patch that lasts two weeks needs to be looked at.'], null, []],
  },
  F03: { 'easy-return': ['why', 'Start with about half, and build slowly', ['Do half of what you used to, for the first week.', 'Leave a day between, and stop while it still feels easy.', 'Add a little each week only if the week before felt fine.', 'Ask your doctor first after an illness, an injury, surgery, or a new medicine.'], 'Chest pain, fainting, or trouble breathing: stop and call 911.', []] },
  F04: { 'wash-a-load': ['what', 'Read the tag, and when in doubt wash it cold', ['A tub with an X means don\'t wash it. "Dry clean only" means take it to a cleaner.', 'Turn it inside out. Close zippers.', 'New or bright? Wash it alone the first time.', 'Gentle cycle, cold water, and half the soap.', 'Let it air dry. Heat is what shrinks and sets stains.'], 'Clothes with gasoline, oil or paint thinner on them can catch fire in a dryer, even after a wash. Don\'t put them in one.', []] },
  F05: {
    'first-aid': ['what', 'Not sure how bad it is? Call and ask', ['Bad or getting worse: call 911. The person who answers will tell you what to do.', 'Something swallowed, breathed in or splashed: Poison Help, 1-800-222-1222, free, day or night.', 'Not an emergency, and not sure: call the doctor\'s office. Many have a nurse on the line at night.', 'Keep them still and warm, and stay with them.', 'Write down when it started and what they took.'], 'Call 911 now if they can\'t breathe, can\'t be woken, have chest pain, are bleeding hard, are suddenly weak or confused, or you feel it can\'t wait.', [['Where to go for care', '#t-F05--find-care']]],
    readings: ['kind', 'Write it down the same way each time', ['Note the number, its unit, the time, and what you were doing.', 'Ask the office which number means "call us".', 'Compare several readings, not one.', 'A number far from usual? Measure again after a few minutes.'], 'Feeling very unwell matters more than any number. Call 911 for chest pain, trouble breathing, fainting or confusion.', [['Log how you feel', '#t-F05--log-symptom']]],
  },
};
export const PET_LINE = 'That can\'t wait: call an emergency vet on the way, and go now. Closed or not sure where? The nearest open animal hospital will take you.';
const add = (o) => [...(o ?? []), ELSE];
/** Below zero makes no sense in these boxes, and a report can't go back a thousand years: say so instead of working it out. */
const COLD = /°|temp|degree|\blow\b|sphere|lens|diopter|altitude|time zone/i;
export function sane(m) {
  for (const t of m.tools ?? []) {
    if (Array.isArray(t.fields) && Object.hasOwn(MOST, `${m.code}/${t.key}`)) { const first = t.run; t.run = (v, ctx) => { const b = beyond(m.code, t, v); if (b) { const r = first({ ...v, [b.key]: null }, ctx); if (/911|\bnow\b|right away|can't wait/i.test(r?.headline ?? '')) return r; } return b ? { headline: 'Check that number', ...(b.warn ? { warn: b.warn } : {}), lines: [{ label: b.label, value: String(b.value), note: b.say }] } : first(v, ctx); }; }
    if (!Array.isArray(t.fields)) continue; const l = t.fields.filter((f) => ['number', 'money'].includes(f.type) && !COLD.test(`${f.key} ${f.label} ${f.help ?? ''}`)); if (!l.length) continue; const was = t.run;
    t.run = (v, ctx) => { const low = l.find((f) => typeof v[f.key] === 'number' && v[f.key] < 0); if (low) return { headline: `${low.label}: type zero or more` }; const far = l.find((f) => f.key === 'days' && v.days > 3660); return far ? { headline: `${far.label}: ten years is the most, 3,660 days` } : was(v, ctx); };
  }
  return m;
}
export function elses(m) {
  const mine = GENERAL[m.code]; if (!mine) return m;
  for (const t of m.tools ?? []) {
    const g = mine[t.key]; const f = g && Array.isArray(t.fields) && t.fields.find((x) => x.key === g[0]); if (!f || f.elsed) continue; const [k, headline, steps, warn, links] = g; const was = t.run;
    const list = f.options; const ears = f.hears; const next = { ...f, elsed: true, options: typeof list === 'function' ? (ctx) => add(list(ctx)) : add(list) }; const box = { key: 'elseText', label: 'Say what it is', type: 'text', default: '', deaf: true, when: (v) => v[k] === ELSE };
    t.fields = t.fields.flatMap((x) => (x === f ? [next, box] : [x]));
    t.run = (v, ctx) => {
      if (v[k] !== ELSE) return was(v, ctx); const said = String(v.elseText ?? '').trim(); const near = said && ears ? ears(said, ctx) : null; const opts = (typeof list === 'function' ? list(ctx) : list).map((o) => (o !== null && typeof o === 'object' ? o : { value: o, label: o })); const hit = near ? opts.find((o) => o.value === near) : null; const pet = m.code === 'G05' && said ? petNow(said) : null; const bad = pet ? { line: PET_LINE } : m.code === 'G05' && /chok/i.test(said) ? { line: 'A choking pet: go to the vet now, and call on the way.' } : m.code === 'G06' && /smoke|smoking|fire|flames/i.test(said) ? { line: 'Smoke or fire: stop, get everyone out and far from the car, and call 911.' } : said ? dangerIn(said) : null;
      return { warn: [bad?.line, warn].filter(Boolean).join(' ') || null, headline: pet ? 'This can\'t wait. Go to the vet now' : headline, lines: [...(said ? [{ label: 'You said', value: said.slice(0, 120) }] : []), ...(hit ? [{ label: 'This may be in the list', value: hit.label, note: 'Pick it above for the exact steps' }] : []), SOURCE], steps, links: links.map(([label, url]) => ({ label, url })) };
    };
  }
  return m;
}
