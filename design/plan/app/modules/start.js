// A brand-new library: what a tool says before anything it needs is there. Never "all is well" about nothing, and always the next step.
import { oneOf, tableName } from '../core/names.js';

// Tools whose answer would sound like good news with nothing entered: the list they need, and the honest words instead.
const NEEDS = {
  G03: { inventory: ['Belongings'], recall: ['Belongings', 'Add what you own first, then this can check it'], five: ['Belongings', 'Nothing listed yet, so nothing to decide'], value: ['Belongings', 'Add what you own to see what it is worth'], heirs: ['Belongings', 'Add the things that matter to someone first'], name: ['Belongings', 'Add a few things first'] },
  G05: { first: ['Pets', 'Add your first pet to see what needs you.'], today: ['Pets', 'Add your first pet to see the day\'s jobs.'], evacuate: ['Pets', 'Add your pets, then see who is ready to go.'], sitter: ['Pets', 'Add your pets, and this page writes itself.'], recalls: ['PetFoods', 'Add the food your pet eats, then this can check it.'], due: ['Pets', 'Add your first pet to see what is due.'], visits: ['Pets', 'Add your first pet to plan visits.'] },
  G06: { first: ['Vehicles', 'Add your first car, bike or boat to see what needs you.'], recalls: ['Vehicles', 'Add your car first. Until then, check its VIN at NHTSA.'], next: ['Vehicles', 'Add a vehicle to see its next service.'], papers: ['Vehicles', 'Add a vehicle to track its dates.'], parked: ['Vehicles', 'Add a vehicle, then save where you left it.'] },
  F01: { 'who-is-due': [['DentalTreatments', 'Appointments', 'PreventiveCare'], 'No cleanings written down yet. Add the last one to see who is due'], 'tooth-chart': ['Teeth', 'Nothing recorded for these teeth yet'] },
  F04: { 'replace-soon': [['CareProducts', 'HealthSupplies'], 'Add your toothbrush and razors to get one reminder for all of them'], 'fresh-linens': ['Chores', 'Add the laundry you do to get a rhythm'] },
  F05: { 'family-care': [['MedicationSchedules', 'PersonMedications'], 'No medicines or visits written down yet'], equipment: [['HealthSupplies', 'HealthDevices'], 'Add a device or supply you use'] },
  F07: { household: ['SleepSchedules', 'Add when each person sleeps to find quiet hours'], trend: ['SleepLog', 'Log last night to start your average'] },
};
// Typed-in examples that teach the sample family's tools. In a library of your own these boxes start empty, so nobody saves an example by mistake.
const EXAMPLES = { G01: { repair: ['what'] }, G02: { gedcom: ['text'] }, G03: { receipt: ['text'], where: ['q', 'text'], parts: ['q', 'text'] }, G04: { roommates: ['n1', 'n2'] }, G06: { vin: ['vin'] }, F02: { 'read-a-recipe': ['text'], 'log-it': ['text'], elimination: ['foods'] }, F05: { 'add-a-medicine': ['text', 'name', 'q'], 'after-visit': ['said'], 'import-records': ['json'], 'explain-result': ['text'], pregnancy: ['date'] }, F07: { 'import-sleep': ['csv'] } };
/** These show a sample file while the box is empty: fine to look at, never to save. */
const SAMPLE_WHEN_EMPTY = { F03: { 'read-a-route': 'text', 'read-a-file': 'text' } };
const SAVED_AS = { PersonMedications: 'medicines', CustodySchedules: 'parenting schedules', PropertyListings: 'homes to look at', MaintenanceLogs: 'service records', PersonSymptoms: 'symptoms', PreventiveCare: 'checkups' };
// What people type when something is wrong, so search can bring the right tool: their words, not ours.
const WORDS = {
  G01: { trouble: 'gas smell leak flood burst pipe no heat no power sparks carbon monoxide alarm', fix: 'broken leaking dripping clogged toilet faucet drain disposal running', pros: 'plumber electrician handyman roofer contractor', repair: 'landlord mold broken heat rent rental tenant', lease: 'rent went up landlord eviction notice deposit tenant', jump: 'high bill electric water gas utility expensive' },
  G02: { baby: 'newborn feeding diaper', pickup: 'ride school who is picking up', parent: 'aging parent mom dad caregiver', 'two-homes': 'custody divorce coparent', sitter: 'babysitter' },
  G03: { where: 'lost find missing cannot find', theft: 'stolen robbed burglary broken into', claim: 'fire flood damage insurance', recall: 'recalled unsafe dangerous product', receipt: 'bought barcode' },
  G04: { scam: 'fake listing rental scam apartment', deposit: 'security deposit back landlord kept', afford: 'how much rent can i afford', movers: 'moving company quotes', help: 'eviction cannot pay rent homeless shelter' },
  G05: { safe: 'dog cat ate eaten poison chocolate grapes xylitol lily onion toxic', chocolate: 'dog ate chocolate poison', emergency: 'dog cat sick vomiting hit by car not breathing seizure', lost: 'missing ran away dog cat', 'help-paying': 'cannot afford vet bill cheap low cost', first: 'sick limping' },
  G06: { light: 'check engine warning light dashboard', roadside: 'flat tire breakdown dead battery overheating stuck locked out', crash: 'accident hit fender bender', 'look-over': 'used car buying buy inspect', 'fair-price': 'mechanic estimate overcharged repair quote', 'sale-safe': 'sell buy used car scam', 'real-cost': 'car cost expensive' },
  F01: { 'tooth-pain': 'toothache tooth hurts ache gum swollen', 'dental-emergency': 'knocked out broken chipped tooth crown fell bleeding', 'find-affordable-care': 'cheap free dentist no insurance' },
  F02: { 'cook-with-what-i-have': 'cheap dinner nothing to eat hungry', 'power-cut': 'power out fridge freezer food outage', 'safe-food': 'cook temperature chicken still good', 'log-it': 'carbs calories diabetes', 'recall-check': 'recalled food' },
  F03: { 'falls-check': 'fell fall fallen balance unsteady dizzy', 'sore-spot': 'back knee shoulder hurts pain sore', 'easy-return': 'out of shape start over after sick' },
  F04: { 'spot-check': 'mole rash skin spot', suspects: 'rash itchy reaction', 'free-help': 'free soap diapers period supplies laundry', 'care-log': 'bath shower help caregiver' },
  F05: { readings: 'blood sugar glucose diabetes low high pressure fever temperature oxygen weight', 'first-aid': 'choking bleeding burn seizure stroke fell hit head unconscious bee sting low blood sugar', 'find-care': 'urgent care emergency room where to go fever hurt fell sick', 'can-i-take-another': 'tylenol ibuprofen too soon another dose painkiller', 'bill-check': 'hospital bill surprise medical debt', 'pay-less': 'expensive prescription cheaper insulin cost', 'explain-result': 'lab result understand test doctor letter', refills: 'running out pharmacy prescription', 'todays-doses': 'pills medicine medication today missed' },
  F06: { 'help-now': 'suicide hurt myself crisis panic emergency 988', 'low-day': 'sad depressed cannot get up', 'worry-time': 'anxious anxiety worried', calm: 'panic attack breathe anxious stressed', grief: 'died death loss funeral', craving: 'quit smoking drinking urge relapse', 'find-support': 'therapist counselor therapy cost' },
  F07: { bedtime: 'cannot sleep insomnia', 'wind-down': 'cannot sleep awake', 'tired-today': 'exhausted slept badly no sleep', 'snoring-check': 'snore apnea gasping', 'child-sleep': 'baby will not sleep nap', 'body-clock': 'night shift jet lag' },
};
const sampleHere = (s) => !!s.byKey('People', 'p-rowan');
const none = (s, t) => [t].flat().every((x) => !s.tables.has(x) || !s.all(x).length);
const tabFor = (m, table) => m.tabs.find((t) => t.table === table) ?? m.tabs.find((t) => (t.blocks ?? []).some((b) => b.table === table));
const where = (m, table) => { const t = tabFor(m, table); return t ? `Add ${/^[aeiou]/i.test(oneOf(table)) ? 'an' : 'a'} ${oneOf(table).toLowerCase()} on the "${t.name}" tab. The name is enough to begin.` : null; };

const HOME = { headline: 'Start with your home', lines: [{ label: 'Rent or own', value: 'Both work', note: 'The address, rooms and lease can wait.' }], save: { label: 'Add my home', rows: [{ table: 'Homes', set: { Name: 'My home', HomeUse: 'Main home' } }] } };

/** Wraps a module so every tool copes with an empty library. With rows in place it changes nothing. */
export function startWith(m) {
  for (const t of m.tools) {
    for (const k of EXAMPLES[m.code]?.[t.key] ?? []) { const f = t.fields.find?.((x) => x.key === k); if (!f) continue; const was = f.default; f.default = (ctx) => (!sampleHere(ctx.store) ? '' : typeof was === 'function' ? was(ctx) : was); }
    const box = SAMPLE_WHEN_EMPTY[m.code]?.[t.key];
    if (WORDS[m.code]?.[t.key]) t.words = WORDS[m.code][t.key];
    const run = t.run; const need = NEEDS[m.code]?.[t.key];
    t.run = (v, ctx) => {
      const s = ctx.store; const r = run(v, ctx) ?? {}; const head = String(r.headline ?? '');
      if (box && !v[box] && !sampleHere(s)) return { ...r, headline: `A sample: ${head}`, save: undefined };
      if (/^Add your home first/.test(head) && none(s, 'Homes')) return HOME;
      if (need && none(s, need[0])) { const at = where(m, [need[0]].flat()[0]); return { ...r, headline: need[1] ?? head, table: undefined, warn: undefined, save: undefined, text: undefined, steps: [...(at ? [at] : []), ...(r.steps ?? [])] }; }
      if (/^(Pick|Add|Plan|Mark) /.test(head) && !/birthday|a date /.test(head) && !r.warn && !r.steps?.length) { const f = (typeof t.fields === 'object' ? t.fields : []).find((x) => x.type === 'row' && none(s, x.table)); if (f?.table === 'Homes') return HOME; const at = f && where(m, f.table); if (at) return { ...r, headline: `No ${SAVED_AS[f.table] ?? tableName(f.table).toLowerCase()} yet`, steps: [at] }; }
      return r;
    };
  }
  return m;
}
