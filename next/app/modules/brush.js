// Two small helpers with no table of their own: caring for a pet's coat, and using two skin products together. Not a module.
import { addTo, nice } from '../core/dates.js';
import { meId, mine } from './health.js';

const UNCHECKED = 'Written from general knowledge. Not checked yet against a source.';
const COATS = {
  'Short and smooth': ['A rubber brush or mitt', 7, 'Once a week is plenty. Rub in circles, then wipe with a damp cloth.'],
  'Thick, sheds a lot': ['A slicker brush, then a wide comb', 3, 'Every few days, and daily in spring and fall. Never shave it: that coat also keeps heat out.'],
  'Long or silky': ['A pin brush, then a comb', 1, 'Every day. Mats start behind the ears, in the armpits and under the collar.'],
  'Curly or wavy': ['A slicker brush, then a metal comb', 1, 'Every day, down to the skin, and a trim every 4 to 8 weeks.'],
  'Wiry': ['A slicker brush, then a comb', 4, 'Twice a week. Ask the groomer about hand stripping.'],
};
const JOBS = {
  'Brush the coat': { type: 'Brush', head: (c) => `${c[0]}, ${c[1] === 1 ? 'every day' : `about every ${c[1]} days`}`, steps: (c) => ['Start when they are calm, with a treat every few strokes.', 'Work in small parts, the way the hair grows. Hold the hair near the skin so it doesn\'t pull.', c[2], 'Run a comb through last. If it stops, there is still a tangle.'] },
  'Matted fur': { type: 'Brush', head: () => 'Fingers and a comb first. Never scissors', warn: 'Don\'t cut a mat with scissors. The skin folds up inside it and is very easy to cut.', steps: () => ['Don\'t wash it first. Water makes a mat tighter.', 'Hold the mat close to the skin, so you don\'t pull.', 'Work the edges loose with your fingers, then comb from the tips toward the skin.', 'Stop after a few minutes and go on tomorrow. A sore pet remembers.', 'Tight to the skin, bigger than a coin, or many of them? A groomer clips them safely.', 'Red, wet, smelly or painful skin under it? Call the vet.', 'An older cat that stops grooming itself may be sore or sick. Tell the vet.'] },
  'Long nails': { type: 'Nails', head: () => 'A little off the tip, every 3 to 4 weeks', steps: () => ['Press the paw gently so the nail comes out.', 'Cut only the tip, before the curve. On dark nails take thin slices and stop at a dark dot in the middle.', 'It bled? Press cornstarch or styptic powder on it for a few minutes. Still bleeding after 20 minutes: call the vet.', 'One paw a day is fine.'] },
  Bath: { type: 'Bath', head: () => 'Lukewarm water, and soap made for that animal', steps: () => ['Brush first. Mats tighten when wet.', 'Never use people shampoo, and never dog flea products on a cat. Some can kill a cat.', 'Keep water out of the ears and eyes. Rinse until the water runs clear.', 'Dry with a towel. A dryer only on cool, held far away.', 'Most cats never need one.'] },
};
/** Brushing, mats, nails and baths, in steps. */
export const coatTool = (pet) => ({
  key: 'coat', resultFirst: true, name: 'Brush, mats, nails and baths', icon: 'scissors', about: 'What to do at home, and when to leave it to a groomer or the vet.', features: ['G05-23'],
  words: 'matted fur, mats in fur, brush coat, brush my dog, brush my cat, dog hair is tangled, tangled fur, shedding, trim nails, cut dog nails, bathe the dog, groom my dog, grooming at home, dematting',
  fields: [pet(null), { key: 'job', label: 'What is the job', type: 'select', options: Object.keys(JOBS), default: 'Brush the coat', buttons: true, hears: (w) => { const t = String(w ?? '').toLowerCase(); return /\bmat(s|ted)?\b|tangl|knot/.test(t) ? 'Matted fur' : /nail|claw/.test(t) ? 'Long nails' : /bath|wash|shampoo/.test(t) ? 'Bath' : /brush|shed|comb|coat/.test(t) ? 'Brush the coat' : null; } }, { key: 'coat', label: 'Their coat', type: 'select', options: Object.keys(COATS), default: 'Short and smooth', when: (v) => v.job === 'Brush the coat' }],
  run(v, { store: s, today: t }) {
    const p = s.get('Pets', v.pet); const j = JOBS[v.job] ?? JOBS['Brush the coat']; const c = COATS[v.coat] ?? COATS['Short and smooth']; const n = p?.Name ?? 'your pet'; const every = j.type === 'Nails' ? 28 : v.job === 'Brush the coat' ? c[1] : v.job === 'Matted fur' ? 1 : null; const have = p ? s.where('PetCareSchedules', (x) => x.PetID === p.ID && x.CareType === j.type && x.IsActive !== 0)[0] : null;
    return { headline: `${n[0].toUpperCase()}${n.slice(1)}: ${j.head(c).replace(/^A /, 'a ')}`, warn: j.warn ?? null, steps: [...j.steps(c), UNCHECKED], lines: have ? [{ label: 'Already on the list', value: have.EveryDays ? `Every ${have.EveryDays} days` : 'Yes', note: have.NextDueDate ? `Next ${nice(have.NextDueDate, { short: true })}` : null }] : [], links: [{ label: 'Groomers and past visits', to: 't-G05--visits' }],
      ...(p && every && !have ? { save: { label: `Remind me: ${j.type.toLowerCase()} ${n}`, rows: [{ table: 'PetCareSchedules', set: { PetID: p.ID, CareType: j.type, EveryDays: every, NextDueDate: addTo(t, every, 'day'), IsActive: 1 } }] } } : {}) };
  },
});

const KIND = ['Retinol', 'Vitamin C', 'Exfoliating acid (glycolic, lactic, salicylic)', 'Benzoyl peroxide', 'Niacinamide', 'Hyaluronic acid', 'Sunscreen'];
const short = (k) => String(k).replace(/ \(.*/, ''); const pairKey = (a, b) => [a, b].map(short).sort().join(' + ');
const PAIRS = {
  'Retinol + Vitamin C': ['At different times', 'Vitamin C in the morning under sunscreen, retinol at night. Together they sting many people.'],
  'Exfoliating acid + Retinol': ['On different nights', 'Both can dry and burn. Take turns, and leave a night with neither.'],
  'Benzoyl peroxide + Retinol': ['At different times', 'Both dry the skin, and it can weaken some retinoids. Morning for one, night for the other, unless the prescriber said otherwise.'],
  'Benzoyl peroxide + Vitamin C': ['At different times', 'Benzoyl peroxide can make vitamin C work less.'],
  'Exfoliating acid + Vitamin C': ['At different times', 'Both are sour, and the two at once can sting.'],
  'Benzoyl peroxide + Exfoliating acid': ['Slowly', 'Common for acne, and drying. Start with one, then add the other every few days.'],
};
/** Two skin products: together, apart, or one at a time. */
export const togetherTool = {
  key: 'together', name: 'Can I use these two together?', icon: 'flask-conical', about: 'Two skin care ingredients: at once, morning and night, or on different days.', features: ['F04-11'],
  words: 'retinol with vitamin c, retinol and vitamin c, mix skin care, layer serums, can i use retinol with, niacinamide and vitamin c, benzoyl peroxide with retinol, which serum first, skin care order',
  fields: [{ key: 'a', label: 'First', type: 'select', options: KIND, default: 'Retinol' }, { key: 'b', label: 'Second', type: 'select', options: KIND, default: 'Vitamin C' }],
  run(v, { store: s }) {
    const a = v.a ?? KIND[0]; const b = v.b ?? KIND[1]; if (a === b) return { headline: 'Pick two different ones', steps: ['Two products with the same ingredient add up. Use one of them.'] };
    const hit = PAIRS[pairKey(a, b)]; const sun = [a, b].includes('Sunscreen'); const strong = [a, b].some((x) => ['Retinol', KIND[2], 'Benzoyl peroxide'].includes(x)); const baby = [a, b].includes('Retinol'); const due = s.where('Pregnancies', (x) => mine(s, meId(s))(x) && x.Status === 'Expecting').length > 0;
    const [when, why] = sun ? ['Yes, sunscreen last', `Put on ${short(a === 'Sunscreen' ? b : a).toLowerCase()}, let it dry, then sunscreen on top.${baby ? ' Retinol is better kept for night.' : ''}`] : hit ?? ['Yes, for most people', 'Thinner one first, thicker one last. Add one new product at a time, so you know which one bothers you.'];
    return { headline: `${short(a)} and ${short(b).toLowerCase().replace('vitamin c', 'vitamin C')}: ${when[0].toLowerCase()}${when.slice(1)}`, warn: baby ? `Retinol is not for use in pregnancy.${due ? ' Your records say you are expecting, so leave it out and ask your doctor.' : ' Expecting or trying? Leave it out and ask your doctor.'}` : null, lines: [{ label: 'Why', value: why }], steps: [...(strong ? ['Wear sunscreen every day. These make skin burn faster or feel raw.'] : []), 'Try it on a small patch first.', 'Stinging, peeling or a rash? Stop both, then bring back one at a time.', UNCHECKED], links: [{ label: 'Patch test', to: 't-F04--patch-test' }, { label: 'Check a label', to: 't-F04--check-a-label' }] };
  },
};
