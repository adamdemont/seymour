// "Something else" at the end of every "what happened" and "what kind" list in the work, school, tech, fun, travel and outdoors modules. Not a module. It takes words, points back at the list when they fit a choice there, and gives a plain answer that helps anyway.
import { TECH_FIX } from './hears.js';
import { choiceIn } from '../core/heard.js';
import { dangerIn } from '../core/danger.js';

export const ELSE = 'Something else';
const SOURCE = { label: 'Where this comes from', value: 'Not checked yet', note: 'General steps in Seymour\'s own words' };
const to = (label, t) => ({ label, to: t }); const site = (label, url) => ({ label, url });
const L211 = site('211: local help by phone or online', 'https://www.211.org');
const ACCESS = ['what', 'Ask one plain question before you go', ['Call, and say what the person needs to be able to do, not the name of a condition. "She needs to sit every ten minutes."', 'Ask who to look for when you arrive, and write down the name.', 'Ask for quiet times, a place to rest, food rules, or a way to skip the line.', 'Have a second plan close by.'], null, []];
const PLANT = ['see', 'Look closer before you treat it', ['Look under the leaves and at the stem by the soil. Many pests hide there.', 'Feel the soil two inches down. Too much water causes more trouble than too little.', 'Move it away from the other plants for now.', 'Take three photos: the whole plant, the worst leaf, and the underside.', 'Your county Extension office will look at photos, often for free.', 'Don\'t spray until you know what it is.'], null, [site('Find your county Extension office', 'https://extension.org/find-cooperative-extension-in-your-state/')]];
const SPANISH = (l) => ['say', 'Say it in English here, then have it checked', ['Use short, plain sentences. They carry over best.', 'Ask someone who speaks both, or ask for an interpreter. Many courts, hospitals and agencies have to give you one free.', 'Use a phone translator for a quick question, not for something you sign.'], null, l];

/** By module and tool: the list, the headline, the steps, the warning that always leads, and where to go next. */
const GENERAL = {
  A03: {
    draft: ['kind', 'Four lines are enough', ['Say how you know each other.', 'Say the one thing you want, in one sentence.', 'Give them an easy way to say no.', 'Thank them, and stop there.'], null, []],
    chat: ['goal', 'Send your one question ahead', ['Say how long you need. Fifteen minutes is easy to give.', 'Ask what they would do in your place.', 'Ask who else you should talk to.', 'End on time, and write to say what you did with the advice.'], null, []],
  },
  A04: {
    'two-languages': SPANISH([]),
    fair: ['kind', 'Ask before the interview, in writing', ['Say what you need and when, in one or two lines. You don\'t have to say why.', 'Ask who decides, and by what day.', 'Keep a copy of what they answer.', 'Turned down for who you are? Write down the date and the words. There is a time limit to complain.'], null, [site('EEOC: unfair treatment at work', 'https://www.eeoc.gov/filing-charge-discrimination')]],
  },
  B01: { 'who-signs': ['paper', 'Ask the office whose name they will take', ['Read the paper for "parent or guardian", "legal custodian" or "caregiver". They are not the same.', 'Ask: "Will you take my signature, and what proof do you need?"', 'Not sure you may sign? Ask the caseworker, or whoever holds the court order, before you do.', 'Keep a photo of what you signed.'], null, []] },
  B02: {
    'find-course': ['need', 'Start at the public library, in person', ['Tell them what you want to be able to do, and by when.', 'Ask what is free with a card. Many have classes online too.', 'Ask the nearest community college about short, low-cost classes.', 'Ask 211 for groups near you that teach it.'], null, [L211, to('Find something to learn', 't-B02--find-course')]],
    'reading-comfort': ['hard', 'Change one thing, and read the same page again', ['Try bigger letters first, then more space between lines.', 'Try it read aloud while you follow along.', 'Take a break every ten minutes.', 'New trouble seeing, double words, or headaches: have the eyes checked.'], 'Sudden loss of sight, or sudden trouble reading or speaking: call 911.', []],
  },
  K06: { 'two-languages': SPANISH([]) },
  L01: {
    fix: ['problem', 'Write down what it does, then try the safe things', ['Write the exact words on the screen, or take a photo of it.', 'Restart it. Turn it all the way off, wait 30 seconds, and turn it on.', 'Think back: what changed just before? An update, a new app, a drop, a spill?', 'Copy what matters before you try anything bigger.', 'Look up the exact words with the name of the device, and use the maker\'s own page.'], 'Smoke, a burning smell, sparks, or a battery that swells: unplug it if that is safe, get away from it, and call 911 if it burns.', [to('Is it still under warranty?', 'm-L01')]],
    easier: ['help', 'Look for Accessibility in its settings', ['Open Settings and search for "accessibility". Phones, computers and TVs all have it.', 'Turn on one thing, and use it for a day.', 'Apple, Google and Microsoft each have a help line for this. Ask for the accessibility team.', 'Your state has a program that lends and shows devices, often free.'], null, []],
  },
  L03: {
    wrong: ['what', 'Find out if it is one device or all of them', ['Try a second device in the same spot.', 'Only one? Turn its Wi-Fi off and on, then restart it.', 'All of them? Unplug the modem and the router, wait 30 seconds, plug in the modem first, then the router.', 'Still wrong after ten minutes? Call the internet company, and say what you already tried.'], null, [to('Is it out for everyone?', 't-L03--outage')]],
    smart: ['what', 'Try it the plain way first', ['Is there a switch, a key or a dial that works without the internet? Find it now.', 'Unplug the thing for a minute, and see what else stops.', 'Write down what stopped, and tape the plain way beside it.', 'Locks, heat, water sensors and medical devices need a backup that doesn\'t use the internet.'], null, []],
  },
  L04: { clicked: ['what', 'Stop, then lock the things that matter', ['Don\'t answer, call back or pay anything more.', 'Change the password of your email first, from a device you trust. Then the bank.', 'Look at your bank and card for charges you don\'t know.', 'Write down what happened, with times, and keep the messages.', 'Tell someone you trust. This happens to careful people every day.'], 'If money moved, or they have your card or bank details, call the bank now, on the number on your card.', [site('Report it (FTC)', 'https://reportfraud.ftc.gov'), to('Is this a scam?', 't-L04--scam')]] },
  I01: {
    rights: ['what', 'Get it in writing before you leave the desk', ['Ask the airline: "What will you do for me, and which rule says so?"', 'Ask for a report number, and the name of the person.', 'Keep the boarding pass, bag tags and every receipt.', 'Not a flight? Read the ticket or booking page for "changes and refunds", and ask the company in writing.', 'Paid by card and they won\'t help? Ask the card company about a dispute.'], null, [site('Department of Transportation: complain about an airline', 'https://www.transportation.gov/airconsumer')]],
    access: ACCESS.with(0, 'who'),
  },
  I02: { access: ACCESS.with(0, 'who') },
  I03: {
    start: ['what', 'Find two neighbors first', ['Say what you want in one sentence, and ask two people if they would come.', 'Pick a day, a place, and one small first step.', 'On a street, a park or a sidewalk? Ask city hall if you need a permit, and how early to ask.', 'Ask who pays, and who is covered if someone gets hurt.', 'Put a phone number on the flyer, and one person who answers it.'], null, []],
    sirens: ['heard', 'Go inside, then find out', ['Look at local radio, TV news, or the county\'s own page.', 'Don\'t call 911 only to ask what it is. Keep that line free.', 'Do what the officials say, even if it looks calm.', 'Tell a neighbor who may not have heard it.'], 'If you see or smell fire, smoke or gas, or someone is hurt, act first and call 911.', [to('Weather alerts', 't-I05--alert-rules')]],
    'help-near': ['need', 'Call 211 and say it in your own words', ['Give your ZIP code and what you need today.', 'Ask: "What do I bring, and what if they are full?"', 'Ask for a second place before you hang up.', 'The public library can look it up and print it for you.'], 'In danger right now: call 911. Thinking about suicide, or worried about someone: call or text 988, any hour.', [L211]],
  },
  I05: { outage: ['kind', 'Find out if it is only you', ['Ask a neighbor. Only you? Look at your own breaker, valve or box first.', 'Report it to the company that runs it. Don\'t count on a neighbor to.', 'Ask for a time, and write down the report number.', 'Someone needs it for their health? Say so on the call.'], 'You smell gas, or a wire is down: get far away, then call 911.', []] },
  J01: { 'may-take': ['what', 'Leave it, and take a photo instead', ['Find out who owns the land, and ask them. Parks usually say no.', 'Bones, bottles, arrowheads, metal and old things: don\'t move them. Tell the land office where it is.', 'Feathers, nests, eggs and shells with something living in them often have laws of their own.', 'If the answer is yes, get it in writing.'], null, []] },
  J03: { bite: ['kind', 'Wash it, watch it, and ask', ['Wash with soap and running water for several minutes.', 'Take off rings before it swells.', 'Take a photo of the bite now, and of what did it only if that is safe.', 'Call Poison Help at 1-800-222-1222, free, day and night, or the doctor\'s office.', 'Any animal that broke the skin: ask a doctor today about rabies and tetanus.', 'A pet was bitten? Call the vet today.'], 'Trouble breathing, a swollen face or tongue, fainting, or a snake bite: call 911 now.', []] },
  J04: { wrong: PLANT },
  J05: { plants: PLANT },
  J06: {
    sick: ['way', 'Call the doctor, and say where you were', ['Say the water, the woods or the animal, and the day.', 'Say when you began to feel sick, and what came first.', 'Write down your temperature twice a day.', 'Others from the same trip sick too? Tell them, and tell the county health department.'], 'Trouble breathing or fainting: 911. Bad headache, fever or a stiff neck after warm water went up the nose: emergency room now.', []],
    tank: ['color', 'Test the water before you add anything', ['Test for ammonia, nitrite and nitrate. A strip is enough to start.', 'Change about a quarter of the water, and use water conditioner.', 'Feed less, and give it fewer hours of light.', 'Fish gasping at the top? Change water now, and add air.', 'Take a photo and a cup of water to the fish shop.'], null, []],
  },
};

/** Typed words that plainly mean one of the choices get that choice's own steps, not the general ones. */
const MEANS = {
  'L04/clicked': [[/gift ?cards?|\bwire[ds]?\b|zelle|venmo|cash ?app|paypal|bitcoin|crypto|\bpaid\b|sent (?:him|her|them|a|the|my|some)?\s*(?:money|cash|\$)|gave (?:him|her|them)? ?(?:money|cash|\$)/i, 'Sent money'], [/remote|any ?desk|team ?viewer|(?:got|let|getting) (?:him |her |them |someone )?(?:in|into|on) my (?:computer|phone|laptop)/i, 'Gave remote access'], [/\bcode\b/i, 'Shared a code'], [/password|\bpin\b/i, 'Shared a password'], [/social security|\bssn\b|(?:my|his|her) identity/i, 'Identity used'], [/attach|opened|download/i, 'Opened a file'], [/click|link/i, 'Clicked a link']],
  'J03/bite': [[/\bbats?\b/i, 'Bat contact'], [/snake|rattler|copperhead|cobra|viper/i, 'Snake bite'], [/\bticks?\b/i, 'Tick bite'], [/\b(?:bees?|wasps?|hornets?|yellow ?jackets?|sting|stung|scorpion|fire ants?)\b/i, 'Sting'], [/\b(?:monkey|dog|puppy|cat|kitten|raccoon|squirrel|chipmunk|rat|mouse|fox|skunk|coyote|wolf|bear|horse|pig|cow|ferret|rabbit|groundhog|beaver|otter|opossum|possum|hamster|animal|person|kid|child|human)\b/i, 'Animal bite or scratch'], [/spider|mosquito|flea|bed ?bug|\bbugs?\b|\bants?\b/i, 'Insect or spider bite']],
  'L01/fix': [[/./, (w) => TECH_FIX(w)]],
};
const meant = (id, said, l) => { for (const [re, to] of MEANS[id] ?? []) if (re.test(said)) { const x = typeof to === 'function' ? to(said) : to; if (x && l.some((o) => (o?.value ?? o) === x)) return x; } return null; };

/** Puts Something else at the end of a module's lists. Call it on the module before the page is laid out. */
export function elseFor(m) {
  const mine = GENERAL[m.code]; if (!mine) return m;
  for (const t of m.tools ?? []) {
    const g = mine[t.key]; const f = g && Array.isArray(t.fields) && t.fields.find((x) => x.key === g[0]); if (!f || f.elsed) continue; const [k, headline, steps, warn, links] = g; const was = t.run; const list = f.options; const get = (ctx) => (typeof list === 'function' ? list(ctx) : list) ?? [];
    const next = { ...f, elsed: true, options: (ctx) => { const l = get(ctx); return l.some((o) => (o?.value ?? o) === ELSE) ? l : [...l, ELSE]; } };
    t.fields = t.fields.flatMap((x) => (x === f ? [next, { key: 'elseText', label: 'Say what it is', type: 'text', default: '', deaf: true, when: (v) => v[k] === ELSE }] : [x]));
    t.run = (v, ctx) => {
      if (v[k] !== ELSE) return was(v, ctx); const said = String(v.elseText ?? '').trim(); const l = get(ctx); const way = said ? meant(`${m.code}/${t.key}`, said, l) : null; if (way !== null) { const r = was({ ...v, [k]: way }, ctx); const danger = dangerIn(said); if (!r || typeof r.then === 'function') return r; if (r && m.code === 'L01' && /swoll|bulg|puffed|smok(?:e|ing)|burn|on fire|spark/i.test(said)) return { headline: 'Stop using it. Do not charge it', warn: [danger?.line, 'Smoke, flames, hissing or getting hotter: get everyone out and call 911 from outside.'].filter(Boolean).join(' '), lines: [{ label: 'You said', value: said.slice(0, 120) }], steps: ['Don\'t press on it, open it or poke it.', 'If you can do it safely, unplug it, turn it off and set it away from anything that burns.', 'Don\'t put it in the trash. Ask a battery recycling place or the maker how to hand it in.', 'It has files you need? Ask a repair shop first. Don\'t turn it back on to copy them.'], links: [site('Battery fire safety, U.S. Fire Administration', 'https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/batteries/')] }; const label = l.map((o) => (o !== null && typeof o === 'object' ? o : { value: o, label: o })).find((o) => o.value === way)?.label ?? way; return { ...r, warn: [danger?.line, r.warn].filter((x, i, a) => x && a.indexOf(x) === i).join(' ') || null, lines: [{ label: 'You said', value: said.slice(0, 120) }, { label: 'Read as', value: label, note: 'Pick another above if that is wrong' }, ...(r.lines ?? [])] }; } const hit = said ? choiceIn(l.filter((o) => (o?.value ?? o)), said) : undefined; const name = hit === undefined ? null : l.map((o) => (o !== null && typeof o === 'object' ? o : { value: o, label: o })).find((o) => o.value === hit)?.label; const bad = said ? dangerIn(said) : null;
      return { warn: [bad?.line, warn].filter(Boolean).join(' ') || null, headline: bad ? 'Do this first' : headline, lines: [...(said ? [{ label: 'You said', value: said.slice(0, 120) }] : []), ...(name ? [{ label: 'This may be in the list', value: name, note: 'Pick it above for the exact steps' }] : []), SOURCE], steps: !bad ? steps : /gas|smoke|smok|fire|carbon|\bwire\b|spark/i.test(said) ? ['The rest can wait until everyone is safe.'] : ['Do that first. The rest can wait.', ...steps], links };
    };
  }
  return m;
}

const ONE = { hours: 'hour', minutes: 'minute', days: 'day', weeks: 'week', months: 'month', years: 'year', miles: 'mile', pounds: 'pound', feet: 'foot', inches: 'inch', pieces: 'piece', plants: 'plant', tickets: 'ticket', books: 'book', pages: 'page', steps: 'step', songs: 'song', games: 'game', people: 'person', cups: 'cup' };
const ONES = new RegExp(`(^|[^\\d.,:$/-])(?<!\\b(?:to|by) )1 (${Object.keys(ONE).join('|')})\\b`, 'g');
const one = (x) => (typeof x === 'string' ? x.replace(ONES, (_, a, w) => `${a}1 ${ONE[w]}`) : x);
const SIGNED = /°|temp|degree|\blow\b|altitude|elevation|time zone|move everything|add to the total|minutes late|octave|key|transpose|capo/i;
/** Every tool here: a number below zero is refused where it makes no sense, a count of people is whole, and one of a thing is said as one. */
export function wellSaid(m) {
  elseFor(m);
  for (const t of m.tools ?? []) {
    if (t.said1 || typeof t.run !== 'function') continue; t.said1 = true; const was = t.run; const nums = (Array.isArray(t.fields) ? t.fields : []).filter((f) => ['number', 'money'].includes(f.type) && !SIGNED.test(`${f.key} ${f.label} ${f.help ?? ''}`));
    t.run = (v, ctx) => {
      const low = nums.find((f) => typeof v?.[f.key] === 'number' && v[f.key] < 0); if (low) return { headline: `${low.label}: type zero or more` };
      const r = was(v, ctx); if (!r || typeof r !== 'object' || typeof r.then === 'function') return r;
      return { ...r, ...('headline' in r ? { headline: one(r.headline) } : {}), ...(r.warn ? { warn: one(r.warn) } : {}), ...(r.steps ? { steps: r.steps.map(one) } : {}), ...(r.lines ? { lines: r.lines.map((l) => (l ? { ...l, value: one(l.value), note: one(l.note) } : l)) } : {}), ...(r.table?.rows ? { table: { ...r.table, rows: r.table.rows.map((x) => (Array.isArray(x) ? x.map(one) : x)) } } : {}) };
    };
  }
  return m;
}
