// Pet safety facts (the PetSafetyFacts content file). Not a module. Facts follow the ASPCA, FDA and Merck Veterinary Manual pages.
// Each: names, kind, level by animal (d dog, c cat, b bird, x any other), signs, what to do first, source.
const A = ['ASPCA Animal Poison Control', 'https://www.aspca.org/pet-care/aspca-poison-control']; const F = ['U.S. Food and Drug Administration', 'https://www.fda.gov/animal-veterinary']; const M = ['Merck Veterinary Manual', 'https://www.merckvetmanual.com'];
const NOW = 'Call a poison line or the vet now, before there are signs. Have the package in your hand.'; const VET = 'Go to the vet or the emergency vet now.'; const CALL = 'Call the vet with the weight, the amount and the time.'; const H = 'Harmful'; const D = 'Deadly'; const S = 'Small amounts only'; const O = 'Safe';
export const SAFETY = [
  ['chocolate|cocoa|brownie|chocolate cake', 'Food', { d: D, c: D, x: H }, 'Vomiting, restless, racing heart, shaking, seizures. Often 6 to 12 hours later.', NOW, A],
  ['xylitol|birch sugar|sugar-free gum|sugar free gum|sugarless candy', 'Food', { d: D, c: H, x: H }, 'Weak, stumbling, collapse, seizures, sometimes within 30 minutes. Liver failure later.', 'Go to the emergency vet now. Call a poison line on the way.', F],
  ['grapes|grape|raisins|raisin|currants|trail mix', 'Food', { d: D, c: H, x: H }, 'Vomiting, tired, not eating, then kidney failure over one to three days. Even a few can hurt some dogs.', NOW, A],
  ['onion|onions|onion powder|garlic|chives|leeks|garlic powder', 'Food', { d: H, c: D, x: H }, 'Weak, pale gums, dark urine, often days later. Powder is stronger than fresh.', CALL, A],
  ['macadamia nuts|macadamia', 'Food', { d: H, c: 'Unknown', x: 'Unknown' }, 'Weak back legs, shaking, vomiting, within 12 hours.', CALL, A],
  ['alcohol|beer|wine|liquor|rum cake', 'Food', { d: D, c: D, b: D, x: D }, 'Stumbling, cold, slow breathing, passing out.', VET, A],
  ['bread dough|raw dough|yeast dough|pizza dough', 'Food', { d: D, c: D, x: H }, 'Swollen belly, trying to vomit, stumbling. It rises inside and makes alcohol.', VET, A],
  ['coffee|coffee grounds|tea bags|energy drink|caffeine|caffeine pills', 'Food', { d: D, c: D, b: D, x: H }, 'Restless, panting, fast heart, shaking, seizures.', NOW, A],
  ['avocado|guacamole', 'Food', { d: S, c: S, b: D, x: D }, 'Birds, horses and rabbits: trouble breathing, swelling. Dogs: the pit can block the gut.', 'A bird, horse or rabbit goes to the vet now. For a dog that ate the pit, call the vet.', A],
  ['cooked bones|chicken bones|ham bone|turkey bones|pork chop bone', 'Food', { d: H, c: H, x: H }, 'Choking, gagging, vomiting, straining, blood.', 'Choking: go now. If it was swallowed, call the vet, and do not make them vomit.', F],
  ['fatty meat|ham|bacon|turkey skin|gravy|grease', 'Food', { d: H, c: H, x: 'Unknown' }, 'Vomiting, a sore belly, hunched up. It can set off pancreatitis.', CALL, F],
  ['milk|cheese|ice cream|dairy', 'Food', { d: S, c: S, x: H }, 'Gas or loose stool.', 'Offer water. Call if vomiting or loose stool lasts a day.', A],
  ['peanut butter', 'Food', { d: S, c: S, x: 'Unknown' }, 'Fine in a spoonful, unless it has xylitol.', 'Read the label for xylitol or birch sugar. If it is there, this is an emergency.', F],
  ['carrots|carrot', 'Food', { d: O, c: O, b: O, x: S }, 'Cut to a size they cannot choke on.', 'Nothing to do.', A], ['apple|apple slices', 'Food', { d: O, c: S, b: S, x: S }, 'Take out the seeds and core first.', 'Nothing to do for the flesh.', A], ['pumpkin|canned pumpkin', 'Food', { d: O, c: O, x: 'Unknown' }, 'Plain only, not pie filling.', 'Nothing to do.', A], ['cooked chicken|plain chicken|cooked turkey', 'Food', { d: O, c: O, x: 'Unknown' }, 'Plain, no bones, no skin, no onion or garlic.', 'Nothing to do.', A], ['white rice|rice|cooked rice', 'Food', { d: O, c: O, b: O, x: S }, 'Plain and cooked.', 'Nothing to do.', A], ['banana', 'Food', { d: S, c: S, b: O, x: S }, 'Sweet. A few pieces.', 'Nothing to do.', A], ['watermelon|blueberries|strawberries', 'Food', { d: S, c: S, b: O, x: S }, 'No seeds or rind.', 'Nothing to do.', A], ['popcorn', 'Food', { d: S, c: S, b: S, x: 'Unknown' }, 'Plain. Butter and salt are the trouble.', 'Offer water.', A], ['eggs|cooked egg|egg', 'Food', { d: O, c: O, x: 'Unknown' }, 'Cooked and plain.', 'Nothing to do.', A],
  ['raw meat|raw chicken|raw food', 'Food', { d: H, c: H, x: H }, 'Germs that can make pets and people sick, including bird flu in cats.', 'Call the vet if they vomit, stop eating or seem weak.', F],
  ['salt|play dough|homemade dough ornament', 'Household item', { d: D, c: D, b: D, x: H }, 'Vomiting, very thirsty, shaking, seizures.', VET, A],
  ['tylenol|acetaminophen|paracetamol|cold medicine|nyquil|dayquil', 'Medicine', { d: D, c: D, x: D }, 'Cats: brown gums, swollen face, trouble breathing. One tablet can kill a cat.', 'Go to the emergency vet now, even if they look fine.', F],
  ['advil|ibuprofen|motrin|aleve|naproxen', 'Medicine', { d: D, c: D, x: D }, 'Vomiting, black stool, then kidney failure.', NOW, F],
  ['aspirin|baby aspirin', 'Medicine', { d: H, c: D, x: H }, 'Vomiting, fast breathing, bleeding in the stomach.', NOW, M],
  ['antidepressant|adderall|ritalin|adhd medicine|sleeping pill', 'Medicine', { d: D, c: D, x: D }, 'Restless or very sleepy, shaking, fast heart, seizures.', NOW, A],
  ['blood pressure pill|heart medicine|beta blocker', 'Medicine', { d: D, c: D, x: D }, 'Weak, slow or racing heart, collapse.', NOW, A],
  ['vitamin d|psoriasis cream|calcipotriene|minoxidil|rogaine', 'Medicine', { d: D, c: D, x: H }, 'Vomiting, thirsty, weak. Minoxidil can kill a cat from a drop.', VET, A],
  ['pseudoephedrine|sudafed|decongestant', 'Medicine', { d: D, c: D, x: D }, 'Pacing, fast heart, shaking, seizures.', VET, A],
  ['dog flea medicine|permethrin|dog flea drops|flea spray', 'Medicine', { d: S, c: D, x: H }, 'Cats: twitching, shaking, seizures.', 'On a cat: go to the emergency vet now. Call on the way and ask if you should wash it off.', F],
  ['marijuana|weed|edibles|thc|gummies', 'Medicine', { d: H, c: H, x: H }, 'Wobbly, sleepy, dribbling urine, startles easily. Worse with chocolate or xylitol in it.', 'Call the vet and say exactly what it was. They only need to know to treat it.', A],
  ['nicotine|cigarettes|vape|vape juice|nicotine gum', 'Household item', { d: D, c: D, b: D, x: D }, 'Drooling, vomiting, fast heart, shaking, collapse within an hour.', VET, A],
  ['antifreeze|coolant|ethylene glycol|snow globe', 'Household item', { d: D, c: D, x: D }, 'Acts drunk, then seems better, then kidney failure. A teaspoon can kill a cat.', 'Go to the emergency vet now. The cure only works in the first hours.', A],
  ['rat poison|mouse poison|rodenticide|bait', 'Pest poison', { d: D, c: D, b: D, x: D }, 'None for days, then bleeding, weakness, seizures or belly pain. It depends on the kind.', 'Go now and bring the box. The name on it decides the treatment.', A],
  ['slug bait|snail bait|metaldehyde', 'Pest poison', { d: D, c: D, x: D }, 'Shaking, fever, seizures within hours.', VET, A],
  ['ant bait|roach bait', 'Pest poison', { d: S, c: S, x: H }, 'The dose is small. The plastic can choke.', CALL, A],
  ['bleach|drain cleaner|toilet cleaner|oven cleaner', 'Cleaner', { d: H, c: H, b: H, x: H }, 'Drooling, burns in the mouth, not eating.', 'Do not make them vomit. Rinse the mouth with water, then call.', A],
  ['laundry pods|dishwasher pods|detergent pods', 'Cleaner', { d: H, c: H, x: H }, 'Vomiting, coughing, trouble breathing.', 'Do not make them vomit. Rinse the mouth and call now.', A],
  ['essential oils|tea tree oil|diffuser|pine cleaner|pine-sol', 'Cleaner', { d: H, c: D, b: D, x: H }, 'Drooling, wobbling, weak, trouble breathing.', 'Move them to fresh air and call now.', A],
  ['nonstick pan fumes|teflon fumes|burnt pan|smoke', 'Household item', { d: S, c: S, b: D, x: S }, 'Birds: trouble breathing, then sudden death.', 'Get the bird to fresh air and to a vet now.', M],
  ['batteries|button battery', 'Household item', { d: D, c: D, x: D }, 'Drooling, pawing at the mouth, black marks, belly pain. It burns fast.', 'Go now. Do not make them vomit.', A],
  ['string|yarn|thread|tinsel|dental floss|hair tie|ribbon', 'Household item', { d: H, c: D, x: H }, 'Vomiting, not eating, hiding. It can cut the gut.', 'Go now. If you see string at either end, do not pull it.', M],
  ['christmas tree water|tree water', 'Household item', { d: S, c: S, x: 'Unknown' }, 'Mild stomach upset. Check what was added to it.', CALL, A],
  ['ice melt|rock salt|road salt', 'Household item', { d: H, c: H, x: H }, 'Sore paws, drooling, vomiting, thirst.', 'Wipe the paws. If they ate some, call with the amount.', A],
  ['fertilizer|bone meal|blood meal|compost', 'Household item', { d: H, c: H, x: H }, 'Vomiting, belly pain, shaking.', CALL, A],
  ['sock|socks|toy|corn cob|underwear', 'Household item', { d: H, c: H, x: H }, 'Vomiting, not eating, no stool, sore belly. It can block the gut.', 'Call the vet now. It is far easier in the first two hours.', M],
  ['lily|lilies|easter lily|tiger lily|daylily', 'Plant', { d: H, c: D, x: 'Unknown' }, 'Cats: vomiting and drooling, then kidney failure. Pollen or vase water is enough.', 'A cat goes to the vet now. Do not wait for signs.', A],
  ['sago palm|cycad', 'Plant', { d: D, c: D, x: D }, 'Vomiting, then liver failure and bleeding.', VET, A], ['poinsettia', 'Plant', { d: S, c: S, x: S }, 'A sore mouth or a little vomiting. Its bad name is mostly undeserved.', 'Offer water. Call if vomiting goes on.', A], ['azalea|rhododendron|oleander|foxglove|lily of the valley', 'Plant', { d: D, c: D, x: D }, 'Drooling, vomiting, weak, slow or uneven heart.', VET, A], ['tulip bulb|daffodil bulb|daffodil|tulip', 'Plant', { d: H, c: H, x: H }, 'Drooling, vomiting. Bulbs are the worst part.', CALL, A], ['philodendron|pothos|peace lily|dieffenbachia', 'Plant', { d: H, c: H, x: H }, 'Sore mouth, drooling, vomiting.', 'Rinse the mouth, offer a little water, and call the vet.', A], ['spider plant|african violet|christmas cactus|boston fern', 'Plant', { d: O, c: O, x: 'Unknown' }, 'Not listed as poisonous. A big meal of leaves can still upset a stomach.', 'Nothing to do.', A],
  ['mushroom|wild mushroom', 'Plant', { d: D, c: D, x: D }, 'Some do nothing for 6 to 12 hours, then the liver fails.', 'Go now, and bring a piece in a paper bag.', A], ['blue-green algae|pond scum|algae', 'Plant', { d: D, c: D, x: D }, 'Vomiting, stumbling, seizures, within an hour.', 'Rinse with clean water and go now.', A],
].map(([n, kind, level, signs, first, src]) => ({ names: n.split('|'), kind, level, signs, first, src }));
const SP = { Dog: 'd', Cat: 'c', Bird: 'b', Chicken: 'b', Duck: 'b' };
export const levelFor = (f, species) => f.level[SP[species] ?? 'x'] ?? f.level.x ?? 'Unknown';
/** Best match for what was typed: whole name, then a word, then a part. */
export function findFact(q) {
  const t = String(q ?? '').toLowerCase().trim(); if (t.length < 3) return null; const one = t.replace(/s$/, '');
  const score = (n) => (n === t || n === one ? 100 : n.split(/[\s-]/).includes(one) || n.split(/[\s-]/).includes(t) ? 60 : t.split(/\s/).some((w) => w.length > 3 && (n === w || n === w.replace(/s$/, ''))) ? 50 : n.startsWith(t) ? 40 : t.includes(n) && n.length > 3 ? 45 + n.length : 0);
  let best = null; let top = 0; for (const f of SAFETY) for (const n of f.names) { const k = score(n); if (k > top) { top = k; best = f; } } return best;
}
/** Stimulants in chocolate, milligrams an ounce, and the doses where trouble starts (Merck Veterinary Manual). */
export const CHOCOLATE = { 'White': 1, 'Milk': 64, 'Dark or semisweet': 150, Baking: 440, 'Cocoa powder': 800 };
