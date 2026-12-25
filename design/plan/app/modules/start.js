// A brand-new library: what a tool says before anything it needs is there. Never "all is well" about nothing, and always the next step.
import { sampled } from './samples.js';
import { oneOf, tableName } from '../core/names.js';
import { inGroups } from './groups.js';
import { timeOfDay } from './typed.js';

// Tools whose answer would sound like good news with nothing entered: the list they need, and the honest words instead.
const NEEDS = {
  G03: { inventory: ['Belongings', 'Start with five things, not sixty'], recall: ['Belongings', 'Add what you own first, then this can check it'], five: ['Belongings', 'Nothing listed yet, so nothing to decide'], value: ['Belongings', 'Add what you own to see what it is worth'], heirs: ['Belongings', 'Add the things that matter to someone first'], name: ['Belongings', 'Add a few things first'] },
  G05: { first: ['Pets', 'Add your first pet to see what needs you.'], today: ['Pets', 'Add your first pet to see the day\'s jobs.'], evacuate: ['Pets', 'Add your pets, then see who is ready to go.'], sitter: ['Pets', 'Add your pets, and this page writes itself.'], recalls: ['PetFoods', 'Add the food your pet eats, then this can check it.'], due: ['Pets', 'Add your first pet to see what is due.'], visits: ['Pets', 'Add your first pet to plan visits.'] },
  G06: { first: ['Vehicles', 'Add your first car, bike or boat to see what needs you.'], recalls: ['Vehicles', 'Add your car first. Until then, check its VIN at NHTSA.'], next: ['Vehicles', 'Add a vehicle to see its next service.'], papers: ['Vehicles', 'Add a vehicle to track its dates.'], parked: ['Vehicles', 'Add a vehicle, then save where you left it.'] },
  F01: { 'who-is-due': [['DentalTreatments', 'Appointments', 'PreventiveCare'], 'No cleanings written down yet. Add the last one to see who is due'], 'tooth-chart': ['Teeth', 'Nothing recorded for these teeth yet'] },
  F04: { 'replace-soon': [['CareProducts', 'HealthSupplies'], 'Add your toothbrush and razors to get one reminder for all of them'], 'fresh-linens': ['Chores', 'Add the laundry you do to get a rhythm'] },
  F05: { 'family-care': [['MedicationSchedules', 'PersonMedications'], 'No medicines or visits written down yet'], equipment: [['HealthSupplies', 'HealthDevices'], 'Add a device or supply you use'] },
  F07: { household: ['SleepSchedules', 'Add when each person sleeps to find quiet hours'], trend: ['SleepLog', 'Log last night to start your average'] },
};
// Typed-in examples that teach the sample family's tools. In a library of your own these boxes start empty, so nobody saves an example by mistake.
const EXAMPLES = {
  G01: { repair: ['what'], ask: ['q'] }, G02: { gedcom: ['text'] }, G03: { receipt: ['text'], where: ['q'], parts: ['q'] }, G04: { roommates: ['n1', 'n2'] }, G06: { vin: ['vin'], 'repair-or-replace': ['what', 'cost'] },
  F01: { 'what-was-that-code': ['code'] }, F02: { 'read-a-recipe': ['text'], 'log-it': ['text'], elimination: ['foods'], 'safe-food': ['q'], barcode: ['code'], leftovers: ['what'], 'pregnancy-and-baby': ['q'] },
  F05: { 'add-a-medicine': ['name'], 'which-pill': ['looks'], 'after-visit': ['said'], 'import-records': ['json'], 'explain-result': ['text'] }, F06: { 'thought-record': ['sit', 'th'], reflect: ['text'] }, F07: { 'import-sleep': ['csv'] },
};
// Boxes that only add to a page: they start empty, with the example under them, so it never lands in a letter or a list.
const HINTS = { F01: { 'tooth-pain': ['tooth'] }, F02: { 'ask-for-a-menu': ['extra'] }, F03: { 'therapy-report': ['ask'], 'coach-draft': ['ask'] }, F05: { 'questions-to-ask': ['add'] }, F06: { 'early-signs': ['offer'] } };
/** These show a sample file while the box is empty: fine to look at, never to save. */
const SAMPLE_WHEN_EMPTY = { F03: { 'read-a-route': 'text', 'read-a-file': 'text' } };
const SAVED_AS = { PersonMedications: 'medicines', CustodySchedules: 'parenting schedules', PropertyListings: 'homes to look at', MaintenanceLogs: 'service records', PersonSymptoms: 'symptoms', PreventiveCare: 'checkups' };
// What people type when something is wrong, so search can bring the right tool: their words, not ours.
const WORDS = {
  G01: { 'shutoffs': 'water pouring in burst pipe', 'water': 'water pouring in burst pipe leak flood', 'bills': 'condo fee', trouble: 'gas smell leak flood burst pipe no heat no power sparks carbon monoxide alarm furnace wont turn on not working', fix: 'broken leaking dripping clogged toilet faucet drain disposal running', pros: 'plumber electrician handyman roofer contractor', repair: 'landlord mold broken heat rent rental tenant', lease: 'rent went up landlord eviction notice deposit tenant condo fee hoa dues association fee break my lease early', jump: 'high bill electric water gas utility expensive' },
  G02: { baby: 'newborn feeding diaper', pickup: 'ride school who is picking up', parent: 'aging parent mom dad caregiver', 'two-homes': 'custody divorce coparent', sitter: 'babysitter' },
  G03: { 'sell': 'estate sale yard sale', 'lending': 'who has my drill lent borrowed loaned to friend', where: 'lost find missing cannot find who has my drill where is my', theft: 'stolen robbed burglary broken into', claim: 'fire flood damage insurance', recall: 'recalled unsafe dangerous product', receipt: 'bought barcode' },
  G04: { 'tell': 'change my address forward mail', scam: 'fake listing rental scam apartment', deposit: 'security deposit back landlord kept', afford: 'how much rent can i afford what can i afford rent budget first apartment', movers: 'moving company quotes movers holding my stuff hostage', help: 'eviction cannot pay rent homeless shelter illegal lockout locked out landlord changed the locks shut off utilities' },
  G05: { 'behavior': 'barking biting scratching', 'hive': 'varroa mites bees beekeeping beehive hive', safe: 'dog cat ate eaten poison chocolate grapes xylitol lily onion toxic', chocolate: 'dog ate chocolate poison', emergency: 'dog cat sick vomiting hit by car not breathing seizure', lost: 'missing ran away dog cat', 'help-paying': 'cannot afford vet bill cheap low cost', first: 'sick limping' },
  G06: { 'bill-of-sale': 'sold my car sell', light: 'check engine warning light dashboard brake light', roadside: 'flat tire breakdown dead battery overheating stuck locked out locked keys in car wont start', crash: 'accident hit fender bender', 'look-over': 'used car buying buy inspect', 'fair-price': 'mechanic estimate overcharged repair quote brakes grinding squeaking', 'sale-safe': 'sell buy used car scam', 'real-cost': 'car cost expensive' },
  F01: { 'wear-time': 'braces wire poking bracket broke aligner lost tray broken bracket', 'comfort-card': 'scared of the dentist afraid nervous dental fear anxiety needles phobia', 'tooth-pain': 'toothache tooth hurts ache gum swollen', 'dental-emergency': 'knocked out broken chipped tooth crown fell bleeding braces wire poking wire poking cheek bracket loose', 'find-affordable-care': 'cheap free dentist no insurance' },
  F02: { 'pregnancy-and-baby': 'pregnant tuna sushi coffee can i eat', 'check-a-dish': 'allergy allergic gluten free vegan', 'cook-with-what-i-have': 'cheap dinner nothing to eat hungry', 'power-cut': 'power out fridge freezer food outage', 'safe-food': 'cook temperature chicken still good moldy mold on bread spoiled leftovers', 'log-it': 'carbs calories diabetes spaghetti sandwich prediabetes eat with prediabetes', 'recall-check': 'recalled food' },
  F03: { 'plan-to-event': 'marathon half marathon 5k 10k race training plan running', 'find-exercise': 'water aerobics pool prosthetic leg amputee squats push ups abs stretches', 'start-a-program': 'water aerobics water exercise pool swimming aqua aquatic prosthetic leg prosthesis amputee amputation limb loss wheelchair seated chair one arm seniors start walking every day beginner couch workout plan', 'falls-check': 'fell fall fallen balance unsteady dizzy', 'sore-spot': 'back knee shoulder hurts pain sore', 'easy-return': 'out of shape start over after sick' },
  F04: { 'teen-guide': 'body odor smell deodorant period shaving acne', 'for-kids': 'brush teeth wash hands bath', 'fresh-linens': 'how to wash sheets towels bedding laundry how often wash sheets laundry how to', 'spot-check': 'mole rash skin spot', suspects: 'rash itchy reaction', 'free-help': 'free soap diapers period supplies laundry', 'care-log': 'bath shower help caregiver' },
  F05: { 'add-a-medicine': 'new prescription new pill', 'condition-page': 'diabetes prediabetes asthma copd high blood pressure new diagnosis chronic illness', 'after-visit': 'discharge instructions after the hospital sent home cardiologist', readings: 'blood sugar glucose diabetes low high pressure fever temperature oxygen weight', 'first-aid': 'choking bleeding burn seizure stroke fell hit head head injury concussion unconscious bee sting low blood sugar', 'find-care': 'urgent care emergency room where to go fever hurt fell sick head lice nits pink eye rash', 'can-i-take-another': 'tylenol ibuprofen too soon another dose painkiller can i take ibuprofen tylenol advil acetaminophen again too soon', 'bill-check': 'hospital bill surprise medical debt', 'pay-less': 'expensive prescription cheaper insulin cost', 'log-symptom': 'headache migraine stomach ache cough sick fever child fever rash dizzy nausea', 'explain-result': 'lab result understand test doctor letter', refills: 'running out pharmacy prescription', 'todays-doses': 'pills medicine medication today missed' },
  F06: { 'help-now': 'suicide hurt myself crisis panic emergency 988', 'low-day': 'sad depressed cannot get up', 'worry-time': 'anxious anxiety worried', calm: 'panic attack breathe anxious stressed', grief: 'died death loss funeral', craving: 'quit smoking drinking urge relapse', 'find-support': 'therapist counselor therapy cost' },
  F07: { 'machine': 'cpap bipap apap mask leak sleep apnea machine', bedtime: 'cannot sleep insomnia cant fall asleep trouble sleeping', 'wind-down': 'cannot sleep awake', 'tired-today': 'exhausted slept badly no sleep', 'snoring-check': 'snore apnea gasping snoring snores stops breathing sleep apnea', 'child-sleep': 'baby will not sleep nap', 'body-clock': 'night shift jet lag' },
};
const sampleHere = (s) => !!s.byKey('People', 'p-rowan');
/** What Simple shows: up to four pages and about five tools for each module, the ones used most weeks. */
const BASIC = {
  G01: ['', ''], G02: ['us week people kids', 'board two-of-us on-my-own week person'], G03: ['things find cover', 'start-five where inventory lending recall'], G04: ['move places tell', 'next compare scam budget deposit'], G05: ['today safe health', 'emergency first today safe due'], G06: ['garage care papers', 'first roadside light next papers'],
  F01: ['visits chart gear', 'tooth-pain dental-emergency who-is-due denture find-affordable-care'], F02: ['week shop log goals', 'the-week cook-with-what-i-have shopping-list safe-food log-it carbs-and-sugar'], F03: ['week log exercises programs', 'active-week log-it quick-session start-a-program sore-spot find-exercise'], F04: ['today shelf home', 'todays-care replace-soon check-a-label spot-check fresh-linens'], F05: ['', 'readings'], F06: ['today help calm', 'help-now calm low-day check-in find-support'], F07: ['diary tonight breathing', 'bedtime diary trend tired-today snoring-check'],
};
const none = (s, t) => [t].flat().every((x) => !s.tables.has(x) || !s.all(x).length);
const tabFor = (m, table) => m.tabs.find((t) => t.table === table) ?? m.tabs.find((t) => (t.blocks ?? []).some((b) => b.table === table));
const where = (m, table) => { const t = tabFor(m, table); return t ? `Add ${/^[aeiou]/i.test(oneOf(table)) ? 'an' : 'a'} ${oneOf(table).toLowerCase()} on the "${t.name}" tab. The name is enough to begin.` : null; };

const HOME = { headline: 'Start with your home', lines: [{ label: 'Rent or own', value: 'Both work', note: 'The address, rooms and lease can wait.' }], save: { label: 'Add my home', rows: [{ table: 'Homes', set: { Name: 'My home', HomeUse: 'Main home' } }] } };

/** What each tab opens with. The first names stay open in this order; "~name" sits there folded; every other list or tool folds to one line below. Tool keys or list names. */
const OPEN = {
  G01: { month: ['month', '~ready', 'Packages and letters'], upkeep: ['Coming up'], guide: ['trouble', 'Shutoffs and emergencies'], systems: ['Appliances and systems'], rooms: ['Rooms', '~paint'], projects: ['Home projects', 'project'], problems: ['Open now', 'fix'], bills: ['jump', 'Accounts'] },
  G02: { today: ['board', '~pickup', '~two-of-us', '~kid-page', '~list'], us: ['two-of-us', '~on-my-own', '~far-apart', '~load', '~away'], week: ['Family calendar', '~week', '~activities'], chores: ['Waiting for your OK', 'payday', '~rewards', '~Chores'], people: ['Family', 'person', '~change'], kids: ['sitter', '~two-homes', '~milestones', '~growth', '~baby', '~planner', '~pickup-list'], care: ['parent', '~far-apart', '~breaks', '~visit'], rules: ['meeting', '~agreement', '~tradition'], tree: ['tree', '~interview', '~story'] },
  G03: { things: ['inventory', '~start-five', '~capture', '~Everything at home'], find: ['where', 'Shelves, bins and drawers', 'Boxes never opened'], cover: ['recall', 'Ending next'], go: ['five', 'For sale'], closet: ['closet', '~Clothes', 'Outfits'], fix: ['repair', '~care', '~setup'], proof: ['claim'] },
  G04: { move: ['next', 'plan'], places: ['compare', 'Places you saved'], tours: ['tour', 'Every visit'], apply: ['Applications', 'packet', '~roommates', '~starter'], buy: ['afford', 'Offers', '~buying'], tell: ['Who needs the new address', 'tell'], day: ['day'], cost: ['budget', 'Quotes'] },
  G05: { today: ['first', 'today', 'Your pets', '~emergency', '~safe', '~chocolate'], safe: ['emergency', 'safe', '~chocolate', 'Who to call'], health: ['due', 'Medicines', 'Vet visits'], food: ['food', 'What they eat'], learning: ['training', 'Skills'], papers: ['evacuate', '~license', 'Licenses and tags'], money: ['costs', 'visits'], habitats: ['Homes', 'tank'] },
  G06: { garage: ['first', '~roadside', '~light', '~crash', 'Your vehicles'], care: ['next', 'Service history'], papers: ['papers', 'glove-box'], drivers: ['teen', 'car-seat'], buy: ['Cars you looked at', 'look-over', '~compare', '~sale-safe', '~bill-of-sale'], seasons: ['season', 'boat', '~bike'] },
  F01: { visits: ['who-is-due', 'Coming up'], chart: ['tooth-chart', 'Teeth to watch'], braces: ['wear-time', 'Braces and aligners'], gear: ['denture', '~Implants, crowns, dentures and guards'] },
  F02: { recipes: ['The recipe box'], pantry: ['use-soon', '~power-cut', 'Everything we have'], shop: ['shopping-list', 'Grocery lists'], log: ['log-it', 'week-in-food', '~carbs-and-sugar', '~drinks', '~food-without-numbers'], people: ['check-a-dish', 'Food allergies and intolerances'], goals: ['carbs-and-sugar', 'goals'], hosting: ['dish-list', 'What is on the menu'], guides: ['safe-food', 'recall-check'] },
  F03: { week: ['active-week', 'Coming up'], log: ['log-it', 'repeat-last'], exercises: ['find-exercise', 'other-ways'], programs: ['start-a-program', 'Ours', '~plan-to-event', '~missed-a-day'], therapy: ['therapy-round', 'sore-spot'], progress: ['next-weights', 'bests'], outside: ['best-window'], gear: ['shoes', 'gym-cost'], together: ['challenge'] },
  F04: { today: ['todays-care', 'replace-soon'], shelf: ['open-or-finish', '~What we have', 'shelf-cleanout'], labels: ['check-a-label', 'Avoid, careful, look for'], hair: ['show-the-barber', 'next-cut'], skin: ['spot-check'], kids: ['teen-guide', '~for-kids'], helping: ['care-log', 'Care notes'], home: ['fresh-linens', 'house-nudge'] },
  F05: { medicines: ['todays-doses', '~can-i-take-another', '~What everyone takes', '~refills'], visits: ['Coming up', '~before-visit', '~after-visit', '~questions-to-ask'], help: ['first-aid', '~emergency-card', '~find-care', 'Numbers to call'], tracking: ['readings', '~meter-file', '~log-symptom'], prevention: ['whats-due'], profile: ['family-care', 'One profile each'], gear: ['equipment'], paperwork: ['Medical bills', 'bill-check'], private: ['cycle'] },
  F06: { today: ['check-in', 'low-day'], help: ['help-now', 'safety-plan'], calm: ['calm', 'What helps me'], thoughts: ['thought-record', 'gratitude'], patterns: ['patterns', 'early-signs'], care: ['therapy', 'Sessions'], recovery: ['craving', 'recovery'], people: ['People I look out for', 'hard-date', '~loved-one', '~grief'] },
  F07: { diary: ['diary', 'trend'], tonight: ['bedtime', 'wind-down'], helps: ['what-affects', 'One change at a time'], house: ['household', '~night-feeds', "Everyone's hours"], breathing: ['snoring-check'], hours: ['body-clock', 'Plans'] },
};
// The Tools page of each module, under a few plain headings, the most urgent first.
const GROUPS = {
  G01: { 'Right now': 'trouble month fraud mail', 'Look after it': 'ready season wear clean fix pros packet', 'The house book': 'book manual paint floor plan history smart internet', Projects: 'project quotes remodel', 'Bills and energy': 'jump energy solar water', 'Rent, own or rent out': 'lease repair mortgage rental guests ask' },
  G02: { Us: 'two-of-us on-my-own far-apart load away', 'This week': 'board week pickup activities payday rewards kid-page list', Kids: 'sitter planner two-homes milestones growth baby pickup-list', 'Parents and guests': 'parent breaks visit', 'House rules and big changes': 'meeting agreement tradition change', 'Family story': 'person tree interview story gedcom records health-tree dna' },
  G03: { 'Find it': 'where parts label tag', 'List it': 'inventory start-five capture name receipt value', 'Is it covered or recalled': 'recall warranty claim theft', 'Look after it': 'repair care setup storage', 'Lend it or let it go': 'lending five one-out sell heirs', Clothes: 'closet pack' },
  G04: { 'Find a place': 'compare scam tour questions street listing cities', Rent: 'packet roommates starter deposit', 'Buy or sell': 'afford rent-buy buying findings selling', 'The move': 'next plan boxes lighten tell services day first-month kids-pets', 'Money and trouble': 'budget movers claim help abroad' },
  G05: { 'Something is wrong': 'emergency chocolate safe first lost evacuate', 'Every day': 'today due food recalls record vet-visit training behavior wellbeing', 'Money and helpers': 'costs insurance help-paying visits sitter', Papers: 'license travel', 'New, old and remembered': 'adopt meet birthday remember', 'Tanks, hens and hives': 'tank flock hive' },
  G06: { 'On the road': 'roadside light crash parked stations', 'Keep it running': 'first next ideas tires recalls diy', 'At the shop': 'shop-sheet fair-price repair-or-replace', 'What it costs': 'mpg real-cost', 'Papers and drivers': 'papers glove-box teen car-seat history', 'Buy or sell': 'look-over compare vin crash-facts sale-safe bill-of-sale', 'Boats, bikes and seasons': 'boat bike season' },
  F01: { 'It hurts': 'tooth-pain dental-emergency denture', Visits: 'who-is-due before-my-visit comfort-card move-my-x-rays', 'My teeth': 'tooth-chart one-tooth this-week kids-teeth wear-time', Money: 'my-share what-was-that-code compare-plans second-opinion-packet use-it-or-lose-it dental-spending find-affordable-care' },
  F02: { 'Eat tonight': 'the-week cook-with-what-i-have cooking-mode scale-and-swap lunch-ideas cook-with-a-kid', 'Shop and save': 'shopping-list cheapest-store good-price meal-costs in-season freezer-day', 'Is it safe': 'check-a-dish safe-food recall-check barcode use-soon leftovers power-cut allergy-card pregnancy-and-baby', Health: 'carbs-and-sugar goals log-it drinks week-in-food food-without-numbers symptom-detective elimination weight-trend fasting for-the-clinic', 'Recipes and guests': 'read-a-recipe recipe-book dish-list big-meal ask-for-a-menu' },
  F03: { Today: 'active-week quick-session log-it repeat-last desk-breaks best-window', 'It hurts, or I stopped': 'sore-spot other-ways therapy-round therapy-report falls-check easy-return missed-a-day', 'Exercises and plans': 'find-exercise start-a-program plan-to-event guided coach-draft', 'How I am doing': 'next-weights bests training-load my-zones then-and-now challenge', 'Places and gear': 'places-to-move gym-cost shoes plates read-a-route read-a-file' },
  F04: { 'Every day': 'todays-care for-kids teen-guide sunscreen', 'What I use': 'check-a-label replace-soon open-or-finish shelf-cleanout year-of-care wash-bag', Skin: 'spot-check skin-diary suspects patch-test', Hair: 'show-the-barber next-cut hair-color', 'Home and helping': 'fresh-linens house-nudge care-log free-help' },
  F05: { 'Something is wrong': 'first-aid find-care emergency-card rescue-ready', Medicines: 'todays-doses can-i-take-another refills add-a-medicine label-check which-pill medicine-chart list-checkup pay-less old-medicine time-zones', Visits: 'before-visit questions-to-ask after-visit book-a-visit surgery-planner doctor-report clinician-page', 'Track it': 'readings meter-file log-symptom symptom-timeline test-results explain-result condition-page cycle pregnancy', 'Stay well': 'whats-due shot-record allergy-history eyes hearing equipment access-card', 'Papers and bills': 'bill-check before-the-reset get-records import-records family-care trials' },
  F06: { 'Right now': 'help-now calm safety-plan craving', 'A hard day': 'low-day check-in worry-time one-thing enough thought-record', 'Getting help': 'find-support therapy mood-meds phq-9 gad-7', 'What I notice': 'patterns early-signs what-helps helped-before gratitude reflect', People: 'loved-one boundaries grief hard-date', 'Staying off something': 'recovery', Privacy: 'extra-lock' },
  F07: { Tonight: 'bedtime wind-down sounds caffeine night-mode', 'After a bad night': 'tired-today nap easing', 'What helps': 'diary trend what-affects bedroom sleep-window dreams', Breathing: 'snoring-check machine clinic-diary', 'Everyone at home': 'household night-feeds child-sleep body-clock import-sleep' },
};
// These already have an answer from what you keep. On a phone it shows first, and the choices wait behind "Change".
const ANSWER_FIRST = { G04: 'afford', F01: 'who-is-due tooth-chart this-week wear-time dental-spending', F02: 'the-week shopping-list use-soon goals week-in-food dish-list', F03: 'active-week best-window next-weights bests shoes gym-cost', F04: 'todays-care replace-soon show-the-barber next-cut fresh-linens house-nudge', F05: 'refills whats-due family-care equipment', F06: 'patterns early-signs hard-date', F07: 'bedtime trend household body-clock what-affects' };
/** Puts the few things people come for first and folds the rest. A name that is not on the tab but is a tool of the module joins it. */
export function layOut(m) {
  if (GROUPS[m.code]) m.tools = inGroups(GROUPS[m.code], m.tools);
  for (const t of m.tools) if (ANSWER_FIRST[m.code]?.split(' ').includes(t.key)) t.resultFirst = true;
  const [bt, bk] = (BASIC[m.code] ?? ['', '']).map((x) => x.split(' ')); for (const t of m.tabs) if (bt.includes(t.id)) t.basic = true; for (const t of m.tools) if (bk.includes(t.key)) t.basic = true;
  const tools = new Set(m.tools.map((t) => t.key));
  for (const t of m.tabs) {
    const want = OPEN[m.code]?.[t.id]; if (!want || !t.blocks) continue; const rest = [...t.blocks];
    const top = want.map((w) => { const shut = w.startsWith('~'); const n = shut ? w.slice(1) : w; const i = rest.findIndex((b) => (b.tool ?? b.name) === n); const b = i >= 0 ? rest.splice(i, 1)[0] : tools.has(n) ? { tool: n } : null; return b && { ...b, fold: shut }; }).filter(Boolean);
    t.blocks = [...top, ...rest.map((b) => ({ ...b, fold: true }))];
  }
  return m;
}
// Boxes that take a time, by tool: which half of the day a bare "7" or "10:30" means there. 'ask' never guesses.
const HALF = {
  F05: { 'book-a-visit': { time: 'day', stop: 'ask' } }, F06: { 'worry-time': { at: 'pm' }, recovery: { time: 'pm' } },
  F07: { diary: { out: (v) => (['Nap', 'Day sleep'].includes(v.kind) ? 'ask' : 'night'), up: (v) => (['Nap', 'Day sleep'].includes(v.kind) ? 'ask' : 'am') }, bedtime: { by: 'day' }, nap: { at: 'day' }, caffeine: { at: 'day' }, 'child-sleep': { at: 'ask' }, 'sleep-window': { wake: 'am' }, 'body-clock': { from: 'night', to: 'ask' } },
};
const SAID = /[ap]\.?\s?m?\.?$|noon|midday|midnight|morning|afternoon|evening|night/i;
const plainTime = (x) => { const m = /^(\d{1,2}):(\d\d)$/.exec(String(x ?? '')); return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) < 12 ? 'AM' : 'PM'}` : x; };
/** What was typed, as 24-hour text. { ask } when it could be morning or night, { bad } when it isn't a time. */
function clockText(typed, half) {
  const x = String(typed).trim(); const bare = !SAID.test(x) && !/^0\d|^00/.test(x); const t = timeOfDay(x, 'am'); if (!t) return { bad: true }; const h = Number(t.slice(0, 2)); if (!bare || h > 12) return { t }; if (half === 'ask') return { ask: true };
  return { t: half === 'day' ? (h < 7 ? `${h + 12}${t.slice(2)}` : t) : timeOfDay(x, half) };
}
/** Time boxes read "7pm", "7:30 PM", "noon" or "19:30". A time nobody can read stops the tool, so an old time is never used in its place. */
function readsTimes(m, t) {
  const by = HALF[m.code]?.[t.key]; if (!by || !Array.isArray(t.fields)) return; const fs = t.fields.filter((f) => by[f.key]); const run = t.run;
  for (const f of fs) { const d = f.default; f.label = f.label.replace(/ \(24-hour\)/, ''); f.help = f.help ?? 'Such as 7:30 AM or 9 PM.'; if (d !== undefined) f.default = typeof d === 'function' ? (ctx) => plainTime(d(ctx)) : plainTime(d); }
  t.run = (v0, ctx) => {
    const v = { ...v0 };
    for (const f of fs) { const x = v[f.key]; if (x === null || x === undefined || String(x).trim() === '') continue; const h = by[f.key]; const r = clockText(x, typeof h === 'function' ? h(v) : h); if (!r.t) { const calm = run({ ...v, [f.key]: undefined }, ctx) ?? {}; if (/988|911/.test(calm.warn ?? '')) return calm; } if (!r.t) return { headline: r.ask ? `Is that ${String(x).trim()} AM or PM?` : `"${String(x).trim()}" isn't a time I can read`, steps: [r.ask ? `Add AM or PM to "${f.label}".` : `Type "${f.label}" like 7:30 AM, 9 PM or noon.`] }; v[f.key] = r.t; }
    return run(v, ctx);
  };
}
/** Wraps a module so every tool copes with an empty library. With rows in place it changes nothing. */
export function startWith(m) {
  for (const t of m.tools) {
    readsTimes(m, t);
    for (const k of HINTS[m.code]?.[t.key] ?? []) { const f = t.fields.find?.((x) => x.key === k); if (f?.default) { if (typeof f.default === 'string') f.help = f.help ?? `For example: ${f.default.split('\n')[0]}`; delete f.default; f.optional = true; } }
    const egs = (EXAMPLES[m.code]?.[t.key] ?? []).map((k) => t.fields.find?.((x) => x.key === k)).filter((f) => f && f.default !== undefined);
    // The sample family sees a marked example until the first word is typed. Your own library starts with a plain empty box.
    if (egs.length) { for (const f of egs) { f.sample = f.default; delete f.default; } const own = t.run; const eg = sampled({ ...t }); t.fields = eg.fields; t.resultFirst = false; t.run = (v, ctx) => (sampleHere(ctx.store) ? eg.run(v, ctx) : own(v, ctx)); }
    const box = SAMPLE_WHEN_EMPTY[m.code]?.[t.key];
    if (WORDS[m.code]?.[t.key]) t.words = `${t.words ?? ''} ${WORDS[m.code][t.key]}`.trim();
    const run = t.run; const need = NEEDS[m.code]?.[t.key];
    t.run = (v, ctx) => {
      const s = ctx.store; const r = run(v, ctx) ?? {}; const head = String(r.headline ?? '');
      if (box && !v[box] && !sampleHere(s)) return { ...r, headline: `A sample: ${head}`, save: undefined };
      if (/^Add your home first/.test(head) && none(s, 'Homes')) return HOME;
      if (need && none(s, need[0])) { const at = where(m, [need[0]].flat()[0]); if (m.code === 'G03' && t.key === 'inventory') return { headline: need[1], steps: ['Your phone, your laptop, your bike. That already covers a claim and a theft report.', 'The rest can wait, or never come.'], links: [{ label: 'Start with five', to: 't-G03--start-five' }] }; return { ...r, headline: need[1] ?? head, table: undefined, warn: undefined, save: undefined, text: undefined, steps: [...(at ? [at] : []), ...(r.steps ?? [])] }; }
      if (/^(Pick|Add|Plan|Mark) /.test(head) && !/birthday|a date /.test(head) && !r.warn && !r.steps?.length) { const f = (typeof t.fields === 'object' ? t.fields : []).find((x) => x.type === 'row' && none(s, x.table)); if (f?.table === 'Homes') return HOME; const at = f && where(m, f.table); if (at) return { ...r, headline: `No ${SAVED_AS[f.table] ?? tableName(f.table).toLowerCase()} yet`, steps: [at] }; }
      return r;
    };
  }
  return layOut(m);
}
