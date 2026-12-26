// The contract reader: clauses from leases, gyms, jobs, phones and waivers, each with what must be said and what must not be.
import test from 'node:test'; import assert from 'node:assert/strict'; import { kindOf, readContract, sentences, times, noticeTimes, say, wordNumber } from '../app/core/contractread.js';
const L = 'Lease or rental'; const G = 'Gym or club'; const J = 'Employment'; const P = 'Phone or internet'; const W = 'Waiver or permission slip'; const F = 'Freelance or side work'; const R = 'Red flag'; const A = 'Ask about it'; const O = 'Fine';
const show = (r) => r.clauses.map((c) => `[${c.concern}] ${c.type}: ${c.name}${c.count ? ` (${say(c.count)})` : ''}${c.amount ? ` $${c.amount}` : ''}${c.by ? ` by ${c.by}` : ''}`).join('\n  ') || (r.unsorted.length ? 'unsorted' : 'nothing');
// [kind, the clause, [[words in the name, mark, "30 days" or 59 or null]...], [names that must not show]]
export const CASES = [
  // Leases
  [L, 'Landlord may enter the premises at any time without notice.', [['no notice', R]]],
  [L, 'Landlord may enter the unit upon twenty-four (24) hours written notice, except in an emergency.', [['Coming into', O, '24 hours']], ['Notice you']],
  [L, 'Landlord shall not enter the apartment without giving Tenant at least 48 hours notice.', [['Coming into', O, '48 hours']], ['no notice']],
  [L, 'In case of emergency, Landlord may enter the premises without notice.', [['emergency', O]], ['no notice']],
  [L, 'Owner may inspect the premises at reasonable times upon reasonable notice.', [['Coming into', A]]],
  [L, 'Tenant is responsible for all repairs.', [['all repairs', R]]],
  [L, 'Tenant shall, at Tenant\'s sole cost and expense, repair and maintain the furnace, plumbing and roof.', [['all repairs', R]]],
  [L, 'Tenant shall pay for any repairs caused by the negligence of Tenant or Tenant\'s guests.', [['damage you cause', O]], ['all repairs']],
  [L, 'Tenant shall promptly notify Landlord of any needed repairs.', [['Tell them', O]], ['all repairs', 'Notice you']],
  [L, 'Landlord shall maintain the premises in good repair and keep the heating in working order.', [['What they fix', O]], ['all repairs']],
  [L, 'Landlord is not responsible for repairs to appliances.', [['not their job', R]]],
  [L, 'Tenant must give Landlord sixty (60) days written notice before the end of the term or the lease renews for one year.', [['Notice you', A, '60 days'], ['Renews by itself for 1 year', R, '1 year']]],
  [L, 'Unless either party gives notice at least 30 days before the expiration date, this Lease shall continue on a month-to-month basis.', [['either side', A, '30 days'], ['month to month', A]]],
  [L, 'This Lease shall not automatically renew.', [['does not renew', O]], ['Renews by itself']],
  [L, 'The security deposit of $1,200 is non-refundable.', [['never get the deposit', R, 1200]]],
  [L, 'Landlord shall return the security deposit, less any lawful deductions, within thirty (30) days after Tenant moves out.', [['deposit back', O, '30 days']], ['Notice', 'never get']],
  [L, 'A late fee of $50 plus $10 per day will be charged if rent is not received by the 5th.', [['Paying late', R, 50]]],
  [L, 'Tenant waives the right to any notice to quit.', [['give up a right', R]]],
  [L, 'If Tenant fails to pay rent, Landlord may change the locks and remove Tenant\'s belongings.', [['without a court', R]]],
  [L, 'Landlord may terminate this Lease at any time for any reason upon ten (10) days notice, and Tenant may terminate this Lease upon ninety (90) days notice.', [['they give you', R, '10 days'], ['Notice you', R, '90 days']]],
  [L, 'Tenants are jointly and severally liable for the full rent.', [['owes all', R]]],
  [L, 'Tenant may not sublet the apartment without the written consent of Landlord.', [['subletting', A]]],
  [L, 'If Tenant vacates before the end of the term, all rent for the remainder of the term becomes due.', [['owe the rest', R]]],
  [L, 'Landlord may increase the rent at any time without notice.', [['price can go up', R]]],
  [L, 'The rent is $1,150 per month, due on the first day of each month.', [['Rent: $1,150', O, 1150]], ['Notice', 'Renews']],
  [L, 'Tenant shall pay all of Landlord\'s attorney\'s fees in any action to enforce this Lease.', [['pay their lawyer', R]]],
  // Gyms
  [G, 'Member must provide written notice of cancellation at least 45 days before the end of the 12 month term.', [['Notice you', A, '45 days']], ['12 months']],
  [G, 'The initial term is 12 months and requires written notice received no fewer than thirty days prior to cancel.', [['Notice you', A, '30 days']]],
  [G, 'An annual maintenance fee of $59 will be billed each January.', [['Annual maintenance fee: $59 a year', A, 59]]],
  [G, 'Membership automatically renews for successive one-year terms unless canceled.', [['Renews by itself for 1 year', R, '1 year']]],
  [G, 'Member may cancel at any time by email without penalty.', [['leave when you want|No fee', O]], ['Fee to leave']],
  [G, 'If you cancel before the term ends, you will pay a cancellation fee of $150.', [['Fee to leave early', R, 150]]],
  [G, 'The Club reserves the right to change its hours, classes and rules at any time without notice.', [['change the deal', R]]],
  [G, 'Dues are $24.99 per month, charged automatically to your credit card.', [['24.99', O, 24.99], ['take the money', A]]],
  [G, 'All fees are non-refundable.', [['don\'t get back', R]]],
  [G, 'Member uses the facility at his or her own risk and the Club is not liable for any injury.', [['give up claims', R]], ['private judge']],
  // Jobs
  [J, 'Employee\'s employment is at will and may be terminated by either party at any time, with or without cause.', [['at will', A]]],
  [J, 'For twelve (12) months after leaving, Employee shall not work for any competing business within 25 miles.', [['where you can work', R, '12 months']], ['Notice']],
  [J, 'Employee must repay $3,000 in training costs if Employee leaves within two years.', [['pay them back', R, 3000]]],
  [J, 'All inventions made by Employee during employment, whether or not on company time, are the exclusive property of the Company.', [['owns what you make', R]]],
  [J, 'Employee shall not discuss wages with other employees.', [['talk about your pay', R]]],
  [J, 'Employee shall give two weeks notice before resigning.', [['Notice you', A, '2 weeks']]],
  [J, 'Employee is not entitled to overtime pay.', [['No overtime', R]]],
  // Phones
  [P, 'After the promotional period the then-current rate of $155.00 a month applies.', [['price can go up', R, 155]]],
  [P, 'Customer shall pay an early termination fee of $240 for each line.', [['Fee to leave early', R, 240]]],
  [P, 'Any dispute shall be resolved by binding arbitration.', [['private judge', R]]],
  [P, 'You may opt out of arbitration by writing to us within 30 days of activation.', [['say no to arbitration', A, '30 days']], ['Notice you']],
  [P, 'You waive any right to a class action.', [['joining with others', A]]],
  [P, 'We may share your information with affiliates for marketing purposes.', [['your information', A]]],
  [P, 'We will never sell your personal information.', [['private', O]], ['do with your information']],
  [P, 'We may modify these terms at any time.', [['change the deal', R]]],
  [P, 'This Agreement may be amended only in a writing signed by both parties.', [['both of you', O]], ['change the deal']],
  [P, 'We may increase your monthly rate upon thirty (30) days notice.', [['price can go up', A, '30 days']], ['Notice you']],
  // Waivers
  [W, 'I release and hold harmless the Company from any and all claims for injury, including those caused by its negligence.', [['give up claims', R]], ['private judge', 'joining']],
  [W, 'Participant waives any and all claims against Releasees arising from participation.', [['give up claims', R]], ['private judge']],
  [W, 'I assume all risks of injury to my child.', [['give up claims', R]]],
  [W, 'I agree to indemnify and defend the School against any claims made by third parties.', [['someone makes a claim', R]]],
  [W, 'I give permission to use photographs of my child for promotional purposes.', [['use your picture', A]]],
  [W, 'I will be financially responsible for any medical treatment.', [['Medical bills', A]]],
  // Worded in ways the reader had not seen when it was written
  [L, 'Management and its agents have the right to come into the unit whenever they see fit.', [['at any time', R]]],
  [L, 'Owner need not give notice before entering.', [['no notice', R]]],
  [L, 'Lessor shall have the right to access the dwelling, without prior notification, to make repairs.', [['no notice', R]]],
  [L, 'Renter agrees that Owner may show the unit to buyers with 12 hours notice.', [['Coming into', R, '12 hours']], ['Notice they', 'Notice you']],
  [L, 'Tenant accepts the Premises "as is" and will be responsible for the upkeep of all plumbing, heating and appliances.', [['all repairs', R]]],
  [L, 'Any repair costing less than $100 shall be paid by Renter.', [['repairs up to $100', A, 100]]],
  [L, 'Renter shall keep the yard mowed and replace light bulbs and smoke detector batteries.', [['Upkeep', A]], ['all repairs']],
  [L, 'Landlord may keep the whole deposit for cleaning, painting and carpet replacement.', [['keep the deposit', R]]],
  [L, 'Within 21 days after move-out Owner shall mail the deposit or a list of deductions.', [['deposit back', O, '21 days']]],
  [L, 'Owner agrees to give sixty (60) days notice before raising the rent.', [['price can go up', A, '60 days']], ['Notice they', 'Notice you']],
  [L, 'The Owner will not raise the rent during the first year.', [['stays the same', O]], ['can go up']],
  [L, 'If rent is ten days late Landlord can terminate this Lease immediately and take possession without going to court.', [['One slip', R], ['without a court', R]], ['Notice']],
  [L, 'Failure to do so results in an extension of the lease for 6 months.', [['Renews by itself for 6 months', R, '6 months']]],
  [L, 'The Lessor shall not be obligated to give the Lessee notice of termination.', [['need not warn', R]]],
  [L, 'Renter may end this lease early by paying two months\' rent.', [['Fee to leave early', R, '2 months']]],
  [L, 'There is no early termination fee.', [['No fee to leave', O]], ['^Fee to leave']],
  [L, 'Nothing in this lease waives the Lessee\'s rights under state law.', [['keep your legal rights', O]], ['give up a right']],
  [L, 'Subletting: not permitted.', [['subletting', A]]],
  [G, 'To cancel, you must mail a certified letter to the club; cancellation takes effect 60 days after we receive it.', [['Notice you', A, '60 days']]],
  [G, 'The club may cancel your membership with 5 days notice; you must give us two full billing cycles.', [['Notice they', R, '5 days'], ['Notice you', A, '2 billing cycles']]],
  [G, 'If you stop paying, the entire unpaid balance of your membership is due at once and may be sent to collections.', [['owe it all', R]], ['leave when you want']],
  [G, 'By signing you agree to a minimum commitment of 18 months.', [['in for 18 months', A, '18 months']], ['Notice']],
  [G, 'Dues will not increase for 24 months.', [['stays the same', O]], ['can go up']],
  [G, 'You may freeze your membership for up to three months for $10 a month.', [['Pausing costs', O, 10]], ['Regular payment']],
  [J, 'You will be classified as exempt and will not receive overtime.', [['No overtime', R]]],
  [J, 'If you resign before completing twelve months, you agree to pay back the $2,500 signing bonus.', [['pay them back', R, 2500]], ['Regular payment']],
  [J, 'The Company may assign you to a different location or shift at its discretion.', [['move your job', A]], ['another company']],
  [J, 'There is no non-compete.', [['No limit', O]], ['Limits where']],
  [J, 'Employer may withhold final wages until equipment is returned.', [['taken from your pay', R]]],
  [P, 'Your monthly charge is $65 for the first 12 months and $90 after that.', [['changes to $90', R, 90]], ['Notice']],
  [P, 'If you cancel service, the remaining device balance is due immediately and bill credits stop.', [['owe the rest', R]], ['leave when you want']],
  [P, 'We may suspend your service without notice if your payment is late.', [['stop your service', R]], ['when they want']],
  [P, 'You\'re responsible for all charges on your account, including those you did not authorize.', [['didn\'t make', R]]],
  [P, 'We do not require arbitration.', [['right to go to court', O]], ['private judge']],
  [W, 'This release does not apply to gross negligence.', [['leaves out', O]], ['give up claims']],
  [W, 'I do not consent to photographs.', [['No pictures', O]], ['use your picture']],
  [W, 'If any dispute goes to court, it must be filed in Los Angeles County, California.', [['Where a dispute', A]]],
  [F, 'Client may cancel this project at any time with no further payment.', [['when they want', R]], ['leave when you want']],
  [F, 'Designer shall not work for any other media company during the project.', [['No other work', A]]],
  // Side work and more
  [F, 'Client shall pay Contractor within sixty (60) days of receipt of invoice.', [['get paid', R, '60 days']]],
  [F, 'Rights transfer to Client upon full payment.', [['owns what you make', O]]],
  [null, 'Borrower authorizes any attorney to confess judgment against Borrower.', [['win in court', R]]],
  [null, 'You may cancel this transaction before midnight of the third business day.', [['change your mind', O, '3 business days']]],
];
for (const [kind, text, want, not = []] of CASES) test(`contract: ${text.slice(0, 90)}`, () => {
  const r = readContract(text, { kind }); const all = show(r); for (const [name, mark, what] of want) { const c = r.clauses.find((x) => new RegExp(name.replaceAll('$', '\\$'), 'i').test(x.name)); assert.ok(c, `wanted "${name}"\n  ${all}`); assert.equal(c.concern, mark, `${c.name}\n  ${all}`); if (typeof what === 'number') assert.equal(c.amount, what, all); else if (what) assert.equal(c.count && say(c.count), what, all); } for (const n of not) assert.ok(!r.clauses.some((x) => new RegExp(n, 'i').test(`${x.name} ${x.count && !/Annual/.test(x.name) ? say(x.count) : ''}`)), `should not say "${n}"\n  ${all}`);
});
test('over 40 clauses, from every kind of paper', () => { for (const k of [L, G, J, P, W]) assert.ok(CASES.filter((c) => c[0] === k).length >= 8, k); assert.ok(CASES.length > 90); });
test('a whole gym paper: 45 days, not 12 months, and the yearly fee is there', () => {
  const r = readContract('FITNESS CLUB MEMBERSHIP AGREEMENT\nThe initial term is 12 months. Dues are $24.99 per month. An annual fee of $59 is billed each March.\nMember must give the Club written notice at least 45 days before\nthe end of the term, or the membership renews for another 12 months.\nThe Club may end any membership at any time for any reason.'); const n = r.clauses.find((c) => c.type === 'Notice to cancel');
  assert.equal(r.kind, G); assert.equal(say(n.count), '45 days'); assert.equal(n.by, 'you'); assert.ok(r.clauses.some((c) => c.amount === 59)); assert.ok(r.clauses.some((c) => /Renews by itself for 12 months/.test(c.name))); assert.ok(r.uneven.some((x) => /45 days/.test(x)), 'one-sided ending is said'); assert.ok(!r.clauses.some((c) => c.type === 'Arbitration'));
});
test('the reader says what it could not sort and what is not there', () => { const r = readContract('Tenant shall pay rent of $900 per month to Landlord. Tenant shall not keep a waterbed in the premises.', { kind: L }); assert.ok(r.unsorted.some((x) => /waterbed/.test(x.quote))); assert.ok(r.missing.some((x) => /deposit/.test(x))); assert.ok(r.missing.some((x) => /come in/.test(x))); });
test('a paper that disagrees with itself is flagged', () => { assert.match(readContract('Tenant shall give Landlord thirty (60) days written notice to vacate.', { kind: L }).twice[0], /30 in words and 60 in numbers/); assert.match(readContract('Tenant must give 30 days notice to end the lease. Tenant must give 60 days written notice before moving out.', { kind: L }).twice[0], /60 days/); });
test('not a contract, not English', () => { assert.equal(readContract('Two cups of flour, one egg, and a pinch of salt. Mix well and bake at 350 for thirty minutes.').contract, false); assert.equal(readContract('El propietario puede entrar en la vivienda en cualquier momento sin aviso y el contrato se renueva por un ano.').english, false); });
test('lines broken by a PDF are one sentence, and numbers in words are read', () => { assert.equal(sentences('The Lessee shall notify the Lessor in writing of the intention to\nvacate at least 60 days prior to the end of the\nlease term. Rent is due.').length, 2); assert.equal(sentences('Rent for Apt. 3 at 14 Elm St. is $1,425.00 per month. Pay by 5 p.m. daily.').length, 2); assert.deepEqual(['forty-five', 'one hundred eighty', 'ninety', '30'].map(wordNumber), [45, 180, 90, 30]); assert.deepEqual(times('a 12-month term, thirty (30) days, 24 hours and one full billing cycle').map(say), ['12 months', '30 days', '24 hours', '1 billing cycle']); assert.deepEqual(noticeTimes('written notice at least 45 days before the end of the 12 month term').map(say), ['45 days']); });
test('which side you are on flips who is who', () => { const c = (side) => readContract('Landlord may enter the premises at any time without notice. Tenant must give 60 days notice to vacate.', { kind: L, side }).clauses.find((x) => x.type === 'Notice to cancel').by; assert.equal(c(null), 'you'); assert.equal(c('them'), 'them'); });
test('the kind is worked out from the words', () => { assert.equal(kindOf('Employee agrees that employment with Employer is at will. Salary and overtime follow the handbook.').kind, J); assert.equal(kindOf('The participant assumes all risks. The parent gives permission. Releasees are held harmless for injury.').kind, W); });
test('start and end dates come from the agreement, not from a price or a notice line', async () => {
  const { findDates } = await import('../app/modules/contracts.js'); const d = (t) => findDates(t).map((x) => `${x.field[0]} ${x.date}`);
  assert.deepEqual(d('Notice is due 60 days before the end. Rent rises on March 1, 2027. The lease ends March 31, 2028.'), ['E 2028-03-31'].map((x) => x)); assert.deepEqual(d('Owner rents Unit 4 to Renter from June 1, 2027 to May 31, 2028 for $980 a month.'), ['E 2027-06-01', 'E 2028-05-31']); assert.deepEqual(d('The promotional price ends May 1, 2027.'), []); assert.deepEqual(d('The term begins 4/1/2027 and ends 3/31/2028.'), ['E 2027-04-01', 'E 2028-03-31']);
});
