// How fast to ask a landlord for a repair. One answer for every tool that asks. Not a module.
// The first test must stay the same as howBad in app/modules/house-money.js (tests/verdicts-money-law.test.mjs compares the two).
const UNSAFE = /\bgas\b(?! (?:stove|range|grill|dryer|bill))|spark|smok(?:e|ing)|burning smell|shock|exposed wir|bare wir|carbon monoxide|won'?t lock|broken lock|no lock|collaps|sewage/i;
const NONE = /\bno (?:heat|hot water|water|power|electric\w*)\b|\b(?:heat|heater|furnace|boiler|radiator)\b.*\b(?:out|off|cold|dead|broken|broke|stopped|not work\w*|isn'?t work\w*|won'?t|doesn'?t)\b|without (?:heat|water|power)|water (?:is )?(?:shut )?off/i;
export const howBad = (t) => (UNSAFE.test(t ?? '') ? 'Unsafe' : NONE.test(t ?? '') ? 'No heat or water' : 'Everything else');
export const REPAIR_DAYS = { Unsafe: 1, 'No heat or water': 3, 'Everything else': 14 };
