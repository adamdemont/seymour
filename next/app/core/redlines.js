// One set of red lines for body readings. Every tool that judges a reading asks here, so two pages can never disagree.
// judge(kind, value, more) answers null (no line crossed) or { level, head, warn, steps, at, url, name }.
// level: 'emergency' (911 or the emergency room), 'now' (call the doctor right away), 'today', 'note' (worth knowing), 'ask' (the number is odd: check it, and don't save it).
const MP = 'https://medlineplus.gov'; const DAY = '2026-12-25';
/** Where each line comes from. CheckedDate null means nobody has compared it to the page yet, and the tool says so. */
export const LINES = {
  sugarLow: { Value: 70, Severe: 55, SourceName: 'Low blood sugar, self-care (MedlinePlus)', SourceURL: `${MP}/ency/patientinstructions/000085.htm`, CheckedDate: DAY },
  sugarHigh: { Ketones: 250, Emergency: 300, SourceName: 'Diabetic ketoacidosis (CDC)', SourceURL: 'https://www.cdc.gov/diabetes/about/diabetic-ketoacidosis.html', CheckedDate: '2026-12-24' },
  pressureHigh: { Top: 180, Bottom: 120, SourceName: 'About high blood pressure (CDC)', SourceURL: 'https://www.cdc.gov/high-blood-pressure/about/index.html', CheckedDate: DAY },
  pressureStage: { Top: 140, Bottom: 90, SourceName: 'High blood pressure in adults (MedlinePlus)', SourceURL: `${MP}/ency/article/000468.htm`, CheckedDate: DAY },
  pregnancyPressure: { Top: 140, Bottom: 90, SourceName: 'Preeclampsia (MedlinePlus)', SourceURL: `${MP}/ency/article/000898.htm`, CheckedDate: DAY },
  pressureLow: { Top: 90, Bottom: 60, SourceName: 'Low blood pressure (MedlinePlus)', SourceURL: `${MP}/ency/article/007278.htm`, CheckedDate: DAY },
  oxygen: { Call: 92, Emergency: 88, SourceName: 'Pulse oximetry (MedlinePlus)', SourceURL: `${MP}/lab-tests/pulse-oximetry/`, CheckedDate: DAY },
  pulse: { SourceName: 'Pulse, by age (MedlinePlus)', SourceURL: `${MP}/ency/article/003399.htm`, CheckedDate: DAY },
  fever: { Fever: 100.4, Baby: 102.2, Stays: 103, High: 104, VeryHigh: 105, SourceName: 'Fever: when to call (MedlinePlus)', SourceURL: `${MP}/ency/article/003090.htm`, CheckedDate: DAY },
  cold: { Below: 95, SourceName: 'Hypothermia (MedlinePlus)', SourceURL: `${MP}/ency/article/000038.htm`, CheckedDate: DAY },
  babyCold: { Below: 97.7, SourceName: 'Fever: when to call (MedlinePlus)', SourceURL: `${MP}/ency/article/003090.htm`, CheckedDate: null },
  peakFlow: { Yellow: 0.8, Red: 0.5, SourceName: 'Asthma: when to call (MedlinePlus)', SourceURL: `${MP}/ency/article/000141.htm`, CheckedDate: DAY },
  heartWeight: { Day: 3, Week: 5, SourceName: 'Heart failure, home monitoring (MedlinePlus)', SourceURL: `${MP}/ency/patientinstructions/000113.htm`, CheckedDate: DAY },
};
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const from = (k) => { const l = LINES[k]; const [, m, d] = (l.CheckedDate ?? '').split('-'); return { name: l.SourceName, url: l.SourceURL, at: `${l.SourceName}. ${l.CheckedDate ? `Checked ${MONTH[m - 1]} ${Number(d)}` : 'Not checked yet'}` }; };
const out = (level, k, head, warn, steps = []) => ({ level, head, warn, steps, ...from(k) });
/** Signs that outrank any number. */
export const BP_SIGNS = 'chest pain, trouble breathing, back pain, weakness, numbness, fainting, confusion, or trouble seeing or speaking';
export const FEVER_911 = 'Hard to wake, confused, a stiff neck, a seizure, blue lips or trouble breathing: call 911.';
const has = (x) => x !== null && x !== undefined && x !== '' && Number.isFinite(Number(x)); const n = (x) => (has(x) ? Number(x) : null); const r1 = (x) => Math.round(x * 10) / 10;

/** A thermometer reading in °F. A number that can only be Celsius is turned over, and `said` tells the person so. */
export function readTemp(x) { const v = n(x); if (v === null) return null; if (v >= 30 && v <= 45) { const f = r1(v * 1.8 + 32); return { f, said: `Read as ${v} °C, which is ${f} °F.` }; } return { f: v, said: null }; }

function sugar(a) {
  if (a <= 0 || a > 2000) return out('ask', 'sugarLow', 'Check that number', 'That can\'t be a blood sugar. Take it again. A meter that shows LO means very low, and HI means very high: follow the plan for that, and call 911 if the person is very sleepy, confused or passed out.');
  if (a < 34) return out('ask', 'sugarLow', 'Which kind of meter is it?', `This box takes mg/dL. In mg/dL, ${a} is dangerously low: act now, and call 911. In mmol/L, ${a} is about ${Math.round(a * 18)} mg/dL${a < 3.9 ? ', which is low' : a >= 13.9 ? ', which is very high, and sugar would make it worse' : ''}. Look at the unit on the meter first. Passed out, having a seizure or can't swallow: call 911, and put nothing in the mouth.`);
  if (a < LINES.sugarLow.Severe) return out('emergency', 'sugarLow', 'Severely low. Act now', 'Severely low. Passed out, having a seizure or can\'t swallow: call 911, give glucagon if you have it, and put nothing in the mouth. Awake and able to swallow: take 15 grams of fast sugar now, and don\'t stay alone. Not better after that: call 911.', ['Take 15 grams of fast sugar: half a cup of juice or regular soda, or glucose tablets.', 'Wait 15 minutes and check again. Still under 70? Do it again.', 'Back in range: eat something with protein and carbs.', 'Don\'t drive or run a machine until you are back in range.', 'Tell the doctor about any number this low.']);
  if (a < LINES.sugarLow.Value) return out('now', 'sugarLow', 'Low. Treat it now', 'Under 70 is low. Take 15 grams of fast sugar now and check again in 15 minutes. Confused, passed out or can\'t swallow: call 911, and put nothing in the mouth.', ['Fast sugar: half a cup of juice or regular soda, or glucose tablets.', 'Still under 70 after 15 minutes? Do it again.', 'Back in range: eat something with protein and carbs.', 'Don\'t drive or run a machine until you are back in range.']);
  if (a >= LINES.sugarHigh.Emergency) return out('emergency', 'sugarHigh', 'Very high', 'If it stays at 300 or more, go to the emergency room or call 911. Go right away for fruity breath, vomiting, trouble breathing, unusual sleepiness or high ketones.', ['Check ketones now if you have strips.', 'Wash your hands and check again.', 'Follow the sick day or high number plan from your doctor. No plan? Call them today.', 'Don\'t take extra insulin because of this page. Only your own plan or your doctor says how much.']);
  if (a >= LINES.sugarHigh.Ketones) return out('today', 'sugarHigh', 'High. Check ketones', '250 or more: check ketones, and check your blood sugar again every 4 to 6 hours. High ketones, vomiting, fruity breath or trouble breathing are an emergency: call 911.', ['Follow your doctor\'s plan for high numbers. No plan? Call the office.', 'Don\'t take extra insulin because of this page. Only your own plan or your doctor says how much.', 'Never been told you have diabetes? Be seen today.']);
  return null;
}
function temperature(a, { months = null } = {}) {
  const t = readTemp(a); const f = t.f; const say = (x) => (t.said ? `${t.said} ${x}` : x);
  if (f < 77 || f > 113) return out('ask', 'fever', 'Check that number', `${f} °F can't be right. Take it again. 38 °C is 100.4 °F. ${FEVER_911}`);
  if (f < LINES.cold.Below) return out('emergency', 'cold', 'Dangerously low', say('Under 95 °F is dangerously low if it is right. Cold, confused, very sleepy, or a baby: call 911 now, and warm them with blankets. Feeling well? Take it again right away with the thermometer placed well.'), ['Dry clothes and warm blankets. No hot bath or heating pad.']);
  if (months !== null && months < 12 && f < LINES.babyCold.Below) return out('now', 'babyCold', 'Low for a baby', say(`${f} °F is low for a baby. Warm the baby against your skin and take it again. Still under 97.7, or limp, very sleepy or not feeding: call the doctor right now. Hard to wake or trouble breathing: call 911.`));
  if (f < LINES.fever.Fever) return t.said ? out('note', 'fever', 'Not a fever', t.said) : null;
  if (months !== null && months < 4) return out('now', 'fever', 'A fever in a young baby', say(`3 months old or younger with 100.4 or more: call the doctor right now, day or night, or go to the emergency room. Don't give medicine first. ${FEVER_911}`));
  if (months !== null && months < 12 && f >= LINES.fever.Baby) return out('now', 'fever', 'A high fever in a baby', say(`A baby with 102.2 or more needs a call to the doctor right away. ${FEVER_911}`));
  if (f >= LINES.fever.VeryHigh) return out('now', 'fever', 'A very high fever', say(`105 or more: call the doctor right away. Been in the heat, or ${FEVER_911[0].toLowerCase()}${FEVER_911.slice(1)}`), ['Out in the heat? Move to a cool place and wet the skin while you wait for help.']);
  if (f >= LINES.fever.High) return out('now', 'fever', 'A high fever', say(`104 or more: call the doctor now. Been in the heat, or ${FEVER_911[0].toLowerCase()}${FEVER_911.slice(1)}`));
  const kid = months !== null && months < 216; const lasts = months === null ? 'Call the doctor if it stays at 103 or more, or lasts more than two days (one day at age 2 or younger). A baby under 1 needs a call sooner: 3 months or younger, at any fever.' : months < 36 ? 'Call the doctor if it lasts more than a day.' : kid ? 'Call the doctor if it lasts more than two days.' : 'Call the doctor if it stays at 103 or more, keeps rising, or lasts more than two days.';
  return out(f >= LINES.fever.Stays && !kid ? 'today' : 'note', 'fever', 'A fever', say(FEVER_911), [lasts, `Rest and drink.${kid ? ' Ask a pharmacist before giving a fever medicine to a child, and go by weight.' : ''}`]);
}
function oxygen(a) {
  if (a > 100 || a < 40) return out('ask', 'oxygen', 'Check that number', 'That can\'t be right for oxygen. Warm the finger, take off nail polish and try again. Trouble breathing, blue lips or confusion: call 911, whatever it says.');
  if (a <= LINES.oxygen.Emergency) return out('emergency', 'oxygen', 'Dangerously low', '88 or lower: get medical help right away, even if you feel fine. Call 911 for trouble breathing, blue lips, chest pain or confusion. Warm the finger and take it again while you get help.', ['On home oxygen, or told that a lower number is normal for you? Follow your written plan, and call the doctor now if it is below your number.']);
  if (a <= LINES.oxygen.Call) return out('today', 'oxygen', 'Low', '92 or lower: call the doctor today. Trouble breathing, blue lips, chest pain or confusion: call 911.', ['Warm the finger, take off nail polish, sit still and try again.', 'Home meters can read too high on darker skin, so how you feel counts more.']);
  if (a < 95) return out('note', 'oxygen', 'A little under usual', null, ['95 to 100 is usual. It can run lower with lung disease or high in the mountains. Take it again, and tell the doctor if it stays there.']);
  return null;
}
const PULSE = [[1, 70, 190], [12, 80, 160], [36, 80, 130], [60, 80, 120], [84, 75, 115], [120, 70, 110], [Infinity, 60, 100]];
function pulse(a, { months = null } = {}) {
  if (a < 20 || a > 300) return out('ask', 'pulse', 'Check that number', 'That can\'t be right for a heart rate. Count again for 30 seconds and double it. Passed out, chest pain or trouble breathing: call 911, whatever it says.');
  const [, lo, hi] = PULSE.find(([m]) => (months ?? 999) < m); const SIGNS = 'With chest pain, trouble breathing, fainting, dizziness or unusual sweating: call 911 now.'; const who = months !== null && months < 120 ? ' for this age' : '';
  if (a > hi) return out(a >= hi + 50 ? 'now' : 'today', 'pulse', a >= hi + 50 ? 'Very fast' : `Fast${who}`, `${SIGNS} Over ${hi} at rest, without exercise, worry or a fever: call the doctor ${a >= hi + 50 ? 'right now' : 'today'}.`, ['Sit quietly for five minutes and count again.']);
  if (a < 40 || (months !== null && months < 120 && a < lo)) return out('now', 'pulse', `Very slow${who}`, `${SIGNS} No signs like those? Count again, and call the doctor now unless they already know it runs this low.`);
  if (a < lo) return out('note', 'pulse', 'Slower than usual', null, [`${lo} to ${hi} at rest is usual. Fit people and some heart medicines run lower. ${SIGNS}`]);
  return null;
}
/** Blood pressure. Either number may be missing. pregnant: true when a pregnancy, or a birth in the last six weeks, is on file. */
export function pressure(top, bottom, { pregnant = false, months = null } = {}) {
  const a = n(top); const b = n(bottom); if (a === null && b === null) return null; const ask = (warn) => out('ask', 'pressureHigh', 'Check those numbers', `${warn} Don't wait for a number with ${BP_SIGNS}: call 911.`);
  if ((a !== null && (a < 40 || a > 300)) || (b !== null && (b < 20 || b > 200))) return ask('A cuff reads about 60 to 250 on top and 30 to 150 below. Take it again.');
  if (a !== null && b !== null && b >= a) return ask('The top number should be the larger one. Look at the cuff again.');
  if ((a ?? 0) >= LINES.pressureHigh.Top || (b ?? 0) >= LINES.pressureHigh.Bottom) return out('emergency', 'pressureHigh', 'Very high', `180 or more on top, or 120 or more below. With ${BP_SIGNS}: call 911 now. With no symptoms: rest five minutes and take it again. Still that high? Call the doctor right away${pregnant ? '. Pregnant or a new mother: go to the hospital now' : ''}.`, ['Sit still, feet flat, arm at heart height, no talking. Take it again in five minutes.', 'Don\'t take an extra pill unless your doctor has told you to.']);
  if (pregnant && ((a ?? 0) >= LINES.pregnancyPressure.Top || (b ?? 0) >= LINES.pregnancyPressure.Bottom)) return out('now', 'pregnancyPressure', 'High in pregnancy', '140 over 90 or more in pregnancy, or in the six weeks after a birth, needs a call to the maternity team right now. A bad headache, changes in sight, pain under the ribs or 160 over 110: go to the hospital.');
  if ((a !== null && a < LINES.pressureLow.Top) || (b !== null && b < LINES.pressureLow.Bottom)) { if (months !== null && months < 156) return out('note', 'pressureLow', 'Low for a grown-up', null, ['Children run lower. Ask the child\'s doctor what is usual.']); const top1 = a !== null && a < LINES.pressureLow.Top; return out(top1 ? 'today' : 'note', 'pressureLow', 'Low', `Under 90 on top or 60 below is low. Passed out, confused, chest pain or trouble breathing: call 911. Dizzy or lightheaded: sit or lie down, and call the doctor right away.`, ['Take it again in five minutes. Some people always run low, and feel well.']); }
  if ((a ?? 0) >= LINES.pressureStage.Top || (b ?? 0) >= LINES.pressureStage.Bottom) return out('note', 'pressureStage', 'High', null, ['Take it again in five minutes. One high number isn\'t a diagnosis. Most readings at 130 over 80 or more: talk to the doctor about it.', `With ${BP_SIGNS}: call 911, whatever the number.`, 'Pregnant, or gave birth in the last six weeks? Call the maternity team now.']);
  return null;
}
function peakFlow(a, { best = null } = {}) {
  if (a < 30 || a > 900) return out('ask', 'peakFlow', 'Check that number', 'That can\'t be right for a peak flow. Blow again. Struggling to breathe or to talk: use the rescue inhaler and call 911, whatever it says.'); if (!best) return null; const p = Math.round((a / best) * 100);
  if (a < best * LINES.peakFlow.Red) return out('emergency', 'peakFlow', 'Red zone', `${p}% of the personal best. Under half means trouble: use the rescue medicine now as the plan says. Hard to talk or walk, blue lips, or no better soon: call 911.`);
  if (a < best * LINES.peakFlow.Yellow) return out('today', 'peakFlow', 'Yellow zone', `${p}% of the personal best. Follow the yellow steps of the plan. No plan? Call the doctor today.`); return null;
}
/** kind is a HealthMeasurements.MeasurementType. more: { months, low, pregnant, best, last }. */
export function judge(kind, value, more = {}) {
  const a = n(value); if (/^Blood pressure/.test(kind)) return kind.endsWith('diastolic') ? pressure(null, a, more) : pressure(a, more.low, more); if (a === null) return null;
  if (kind === 'Blood glucose') return sugar(a); if (kind === 'Temperature') return temperature(a, more); if (kind === 'Oxygen saturation') return oxygen(a); if (kind === 'Heart rate') return pulse(a, more); if (kind === 'Peak flow') return peakFlow(a, more);
  if (kind === 'Weight') { if (a < 1 || a > 1000) return out('ask', 'heartWeight', 'Check that number', 'That can\'t be right. This box takes pounds.'); if (more.last && Math.abs(a - more.last) > Math.max(10, more.last * 0.12)) return out('ask', 'heartWeight', 'Check that number', `The last one was ${more.last} lb. Pounds or kilograms? ${a} kg is ${Math.round(a * 2.2046)} lb.`); }
  return null;
}
/** The worse of several answers. */
export const RANK = ['note', 'today', 'now', 'emergency']; export const worst = (...l) => l.filter(Boolean).sort((x, y) => RANK.indexOf(y.level) - RANK.indexOf(x.level))[0] ?? null;

// ---- Skin and wounds. Source: Cuts and puncture wounds, Preventing pressure injuries (MedlinePlus), checked Dec 25.
export const WOUND_LINKS = [{ label: 'Cuts and puncture wounds, MedlinePlus', url: `${MP}/ency/article/000043.htm` }, { label: 'Preventing pressure sores, MedlinePlus', url: `${MP}/ency/patientinstructions/000147.htm` }];
/** What a sore or wound calls for. words: what someone typed. state, infected, pressed: what they picked. Null when nothing said so. */
export function wound({ words = '', state = null, infected = false, pressed = false } = {}) {
  const t = String(words).toLowerCase(); const said = (re) => { const m = re.exec(t); return !!m && !/\b(?:no|not|without|isn'?t|never)\b[^.,;]{0,14}$/.test(t.slice(0, m.index)); };
  if (said(/won'?t stop bleeding|spurt|gushing|bone show|see (?:the )?bone/)) return { level: 'emergency', head: 'Press on it and call 911', warn: 'Heavy bleeding, or a wound down to the bone: press hard with a clean cloth and call 911 now.' };
  if (infected || said(/\bpus\b|fever|spreading|red streak|\bhot\b|infected/)) return { level: 'today', head: 'Call a doctor today', warn: 'Hot, spreading redness, pus, a red streak or a fever can be an infection. Call a doctor today. Go to an emergency room if the redness spreads fast, or with a high fever, a fast heart or confusion.' };
  if (['Open', 'Draining', 'Dark or black'].includes(state) || said(/\bopen\b|black|smell|bleed|blister|drain|purple|ooz|raw\b|deep/)) return { level: 'today', head: 'Call a nurse or doctor today', warn: `${state === 'Dark or black' ? 'Dark or black skin' : state === 'Draining' ? 'A draining wound' : 'Open, blistered, dark, smelly or draining skin'} needs a nurse or doctor today. With diabetes or poor blood flow, don't wait even a day.` };
  if (pressed || said(/\bred\b|sore|heel|hip|tailbone|bottom|bony/)) return { level: 'today', head: 'It may be a pressure sore', warn: 'A red, dark or warm spot that is still there after 30 minutes off it can be the start of a pressure sore. Keep all weight off it, don\'t rub it, and call the nurse or doctor today.' };
  return null;
}

// ---- Animals. Words in any note about a pet that mean the vet now, not at the next visit.
const PET_NOW = /collaps|can'?t (?:breathe|stand|get up|walk)|(?:trouble|hard|struggling|labou?red).{0,8}breath|breath\w* (?:hard|heavy|fast)|(?:blue|white|gr[ae]y|pale) gums|seizure|fits?\b.{0,10}shak|unconscious|won'?t wake|(?:not|hasn'?t|can'?t|won'?t|isn'?t|straining to).{0,12}(?:pee|urinat)|\bno (?:pee|urine)\b|(?:strain|cry|howl|yowl|meow)\w*.{0,24}(?:litter|pee|urin)|(?:litter|pee|urin)\w*.{0,20}(?:strain|crying|yowl|howl)|(?:only|just|a few|tiny|little) (?:a few )?(?:drops?|dribbl\w*)(?: of)?.{0,8}(?:pee|urine|in the (?:litter )?box)|(?:urinary|bladder) block|\bblocked (?:bladder|cat|tom)|(?:keeps? going|back and forth|in and out).{0,16}(?:litter|box).{0,20}(?:nothing|no pee|dry)|won'?t stop bleeding|hit by (?:a )?car|swollen (?:hard )?belly|bloat|(?:tr(?:y|ies|ying)|retch\w*).{0,14}(?:vomit|throw up)|poison|ate (?:chocolate|raisins|grapes|lil(?:y|ies)|pills?|xylitol|antifreeze)|snake ?bit/i;
/** A cat or dog that can't pass urine. Source: Feline Lower Urinary Tract Disease (Cornell Feline Health Center), checked Dec 25. */
export const PEE_BLOCKED = { warn: 'Straining, crying or only drops: go to an emergency vet now, day or night. It may be a blocked bladder. A blocked cat can die in less than a day or two. Male cats block most.', name: 'Cat bladder trouble, Cornell Feline Health Center', url: 'https://vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/feline-lower-urinary-tract-disease' };
export const petNow = (...words) => { const t = words.filter((x) => typeof x === 'string').join('. ').replace(/[’‘]/g, "'"); const m = PET_NOW.exec(t); return m && !/\b(?:no|never|without)\b[^.,;]{0,16}$/i.test(t.slice(0, m.index)) ? m[0] : null; };

// ---- The most a box can sensibly hold, by module and tool: past it the tool asks instead of answering. [most, what to say instead, a warning that must still show]
export const MOST = {
  'F01/tooth-pain': { bad: [10, 'Pain runs from 0 to 10.', 'Trouble breathing or swallowing, or swelling that spreads to the eye or neck: call 911.'] }, 'F01/denture': { bad: [10, 'Pain runs from 0 to 10.'] },
  'F03/therapy-round': { pain: [10, 'Pain runs from 0 to 10.'], later: [10, 'Pain runs from 0 to 10.'] }, 'F04/sunscreen': { uv: [20, 'The UV index almost never passes 16.'] }, 'F04/spot-check': { mm: [300, 'Type millimeters. A pencil eraser is about 6.'], long: [600, 'Type millimeters. An inch is about 25.'] },
  'F06/craving': { strength: [10, 'It runs from 0 to 10.'] }, 'F06/thought-record': { b: [100, 'It runs from 0 to 100.'], a: [100, 'It runs from 0 to 100.'] }, 'F05/cycle': { hot: [60, 'Type how many hot flashes you had today, not a temperature.'] }, 'F03/log-it': { min: [1440, 'A day has 1,440 minutes.'] }, 'F07/night-feeds': { min: [180, 'Type the minutes for one feed.'], slept: [24, 'A night has fewer hours than that.'] },
  'F07/tired-today': { h: [24, 'A night has fewer hours than that.'] }, 'F07/bedroom': { temp: [104, 'Type the room in degrees Fahrenheit.', 'Really that hot? Cool the room and drink water. Confused, or hot skin and very sleepy: call 911.'] }, 'F07/machine': { h: [24, 'A night has fewer hours than that.'], e: [150, 'Events an hour are the AHI on the machine screen, often under 5.'] }, 'F07/snoring-check': { score: [8, 'This screener runs from 0 to 8. Look at the score again.', 'Struggling to stay awake at the wheel? Don\'t drive.'] },
  'G02/baby': { amount: [60, 'Type ounces for a bottle, or minutes for nursing.'] }, 'G05/wellbeing': { moving: [10, 'Each one runs from 0 to 10.'], eating: [10, 'Each one runs from 0 to 10.'], comfort: [10, 'Each one runs from 0 to 10.'], joy: [10, 'Each one runs from 0 to 10.'] },
  'G05/chocolate': { oz: [200, 'Type ounces of chocolate. A bar is about 1.5.', 'If a pet ate chocolate, call a poison line or the vet now. Don\'t wait to get the number right.'], lb: [300, 'Type the pet\'s weight in pounds.', 'If a pet ate chocolate, call a poison line or the vet now. Don\'t wait to get the number right.'] },
  'G05/hive': { mites: [300, 'That is as many mites as bees in the sample. Count again.'] }, 'G05/tank': { temp: [115, 'Type degrees Fahrenheit.'], ammonia: [20, 'Test kits stop near 8 ppm.'], nitrite: [50, 'Test kits stop near 5 ppm.'], hum: [100, 'Humidity runs from 0 to 100 percent.'], bask: [140, 'Type degrees Fahrenheit. That would burn them.'] }, 'G05/flock': { hens: [5000, 'Type how many hens you have.'], eggs: [5000, 'Type the eggs from today.'] },
  'G06/tires': { tread: [24, 'New car tires have about 10 to 12, in 32nds of an inch. Measure again before you count on it.'], psi: [130, 'Car tires run near 30 to 40 PSI, and some trucks up to 80. Read the gauge again.'] }, 'G06/car-seat': { lb: [200, 'Type the child\'s weight in pounds.'], inch: [80, 'Type the child\'s height in inches.'] },
};
/** The first box past its most, or null: { label, say, warn }. */
export function beyond(code, tool, v) { const l = MOST[`${code}/${tool.key}`]; if (!l) return null; const k = Object.keys(l).find((x) => typeof v[x] === 'number' && v[x] > l[x][0]); return k ? { key: k, label: tool.fields.find((f) => f.key === k)?.label ?? k, value: v[k], say: l[k][1], warn: l[k][2] } : null; }
