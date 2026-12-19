import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruleFor, leadFor, variantsOf } from './renewal.js';

const rule = (/** @type {Partial<import('./renewal.js').RenewalRule>} */ r) => /** @type {import('./renewal.js').RenewalRule} */ ({
  id: 1, type: 'Passport', place: 'country:US', variant: 'Standard', years: null, earliestMonths: null, leadDays: null, online: null, url: null, source: 'https://x.gov', checked: '2026-12-15', notes: null, ...r });
const RULES = [
  rule({ id: 1, leadDays: 56 }),
  rule({ id: 2, type: 'Trusted Traveler', variant: 'Global Entry', earliestMonths: 12 }),
  rule({ id: 6, type: 'Trusted Traveler', variant: 'TSA PreCheck', earliestMonths: 6 }),
  rule({ id: 7, type: "Driver's License", place: 'state:US-FL', earliestMonths: 18 }),
];

test('a rule is matched on type and issuer; Trusted Traveler needs the program you pick', () => {
  assert.equal(ruleFor(RULES, 'Passport', 'country:US')?.id, 1);
  assert.equal(ruleFor(RULES, 'Passport', 'state:US-FL'), null);
  assert.equal(ruleFor(RULES, "Driver's License", 'state:US-GA'), null, 'no rule, no guess');
  assert.deepEqual(variantsOf(RULES, 'Trusted Traveler', 'country:US'), ['Global Entry', 'TSA PreCheck']);
  assert.equal(ruleFor(RULES, 'Trusted Traveler', 'country:US', 'TSA PreCheck')?.id, 6);
  assert.equal(ruleFor(RULES, 'Trusted Traveler', 'country:US'), null, 'no program picked, no rule');
});

test('the lead is the processing time, else the earliest renewal as days, else unknown', () => {
  assert.equal(leadFor(RULES[0]), 56);
  assert.equal(leadFor(RULES[3]), 548);
  assert.equal(leadFor(RULES[2]), 183);
  assert.equal(leadFor(rule({})), null);
  assert.equal(leadFor(null), null);
});
