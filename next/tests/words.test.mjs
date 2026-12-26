// Everyday words: the right answers were written first. It is Thursday, December 24, 2026, 10:00 in the morning.
import test from 'node:test'; import assert from 'node:assert/strict'; import { clock } from '../app/core/dates.js';
const real = clock.now; clock.now = () => new Date(2026, 11, 24, 10, 0).getTime(); test.after(() => { clock.now = real; });
const { readSay, groceries } = await import('../app/core/words.js'); const h = (x) => (x === null ? null : `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`);
// words | title | day | time | minutes | rule | until | flags (by, past, $amount, earned, guess)
const SAY = `
Night shift 7pm to 7am Dec 30 | Night shift | 2026-12-30 | 19:00 | 720
Work 11pm-7am Friday | Work | 2026-12-25 | 23:00 | 480
worked 7pm to 7am friday | Worked | 2026-12-18 | 19:00 | 720 | | | past
worked 9 to 5 yesterday | Worked | 2026-12-23 | 9:00 | 480 | | | past guess
work 7p-7a saturday | Work | 2026-12-26 | 19:00 | 720
night shift 7 to 7 tomorrow | Night shift | 2026-12-25 | 19:00 | 720 | | | guess
shift 11-2pm monday | Shift | 2026-12-28 | 11:00 | 180
on call 10 to 6am Sunday | On call | 2026-12-27 | 22:00 | 480
Shift Saturday 8:30-4:30 | Shift | 2026-12-26 | 8:30 | 480 | | | guess
party from 6 to 9 on Jan 3 | Party | 2027-01-03 | 18:00 | 180 | | | guess
conference noon to 3pm tuesday | Conference | 2026-12-29 | 12:00 | 180
class 7-9pm wednesday | Class | 2026-12-30 | 19:00 | 120
Swim practice every Tuesday 5:30pm until March 4 | Swim practice | 2026-12-29 | 17:30 | | FREQ=WEEKLY;BYDAY=TU | 2027-03-04
Swim practice every Tuesday and Thursday 5:30pm until March 4 | Swim practice | 2026-12-24 | 17:30 | | FREQ=WEEKLY;BYDAY=TU,TH | 2027-03-04
piano lesson every wednesday at 4 through may | Piano lesson | 2026-12-30 | 16:00 | | FREQ=WEEKLY;BYDAY=WE | 2027-05-31 | guess
physical therapy every monday at 9am for 6 weeks | Physical therapy | 2026-12-28 | 9:00 | | FREQ=WEEKLY;BYDAY=MO | 2027-02-07
trash out every other thursday | Trash out | 2026-12-24 | | | FREQ=WEEKLY;INTERVAL=2;BYDAY=TH
Book club every last Friday of the month at 7pm | Book club | 2026-12-25 | 19:00 | | FREQ=MONTHLY;BYDAY=-1FR
take pills every day at 8am | Take pills | 2026-12-25 | 8:00 | | FREQ=DAILY
Water the ficus every 10 days | Water the ficus | 2026-12-24 | | | FREQ=DAILY;INTERVAL=10
rent due on the 1st of every month | Rent | 2027-01-01 | | | FREQ=MONTHLY;BYMONTHDAY=1
choir practice Sundays at 5pm | Choir practice | 2026-12-27 | 17:00 | | FREQ=WEEKLY;BYDAY=SU
Call Mom every Sunday at 4 | Call Mom | 2026-12-27 | 16:00 | | FREQ=WEEKLY;BYDAY=SU | | guess
drop package at 14 Elm St by noon tomorrow | Drop package at 14 Elm St | 2026-12-25 | 12:00 | | | | by
deliver box to 230 Oak Ave by 3pm | Deliver box to 230 Oak Ave | 2026-12-24 | 15:00 | | | | by
call dispatch at 2pm | Call dispatch | 2026-12-24 | 14:00
call dispatch at 8am | Call dispatch | 2026-12-25 | 8:00
pick up Newt at 3:30 | Pick up Newt | 2026-12-24 | 15:30 | | | | guess
meet at 1200 N 5th Street friday at 10am | Meet at 1200 N 5th Street | 2026-12-25 | 10:00
inspection at 55 West Main Road Jan 5 9am | Inspection at 55 West Main Road | 2027-01-05 | 9:00
submit timesheet by friday | Submit timesheet | 2026-12-25 | | | | | by
return library books by the 5th | Return library books | 2027-01-05 | | | | | by
file taxes before April 15 | File taxes | 2027-04-15 | | | | | by
Apply by January 5, 2027 | Apply | 2027-01-05 | | | | | by
pay rent by end of month | Pay rent | 2026-12-31 | | | | | by
finish report by 5 tomorrow | Finish report | 2026-12-25 | 17:00 | | | | by guess
Vet for Jonesy tomorrow at 3pm | Vet for Jonesy | 2026-12-25 | 15:00
Dentist Tuesday at 2 for an hour | Dentist | 2026-12-29 | 14:00 | 60 | | | guess
dinner with Tina at 7 on saturday | Dinner with Tina | 2026-12-26 | 19:00
haircut sat 10:15 | Haircut | 2026-12-26 | 10:15 | | | | guess
lunch at noon friday | Lunch | 2026-12-25 | 12:00
Lunch with Tina Friday noon at the Busy Bee Cafe | Lunch with Tina at the Busy Bee Cafe | 2026-12-25 | 12:00
movie tonight at 8 | Movie | 2026-12-24 | 20:00
doctor in 2 weeks | Doctor | 2027-01-07
take cake out in 20 minutes | Take cake out | 2026-12-24 | 10:20
camping next weekend | Camping | 2027-01-02
Clean the garage this weekend | Clean the garage | 2026-12-26
party new years eve dec 31 at 9 | Party new years eve | 2026-12-31 | 21:00
soccer 1/9 at 10am | Soccer | 2027-01-09 | 10:00
tuesday morning at 9 oil change | Oil change | 2026-12-29 | 9:00
meeting 15:30 monday | Meeting | 2026-12-28 | 15:30
cita con el dentista el martes a las 3 | Cita con el dentista | 2026-12-29 | 15:00 | | | | guess
cita 5 de enero a las 10 | Cita | 2027-01-05 | 10:00 | | | | guess
paid the electric bill 120 | Paid the electric bill 120 | | | | | | past $120
paid the electric bill $120.55 on Dec 1 | Paid the electric bill $120.55 | 2026-12-01 | | | | | past $120.55
spent 45 on gas yesterday | Spent 45 on gas | 2026-12-23 | | | | | past $45
bought 3 lemons for 2.50 | Bought 3 lemons for 2.50 | | | | | | past $2.5
got paid 500 friday | Got paid 500 | 2026-12-18 | | | | | past $500 earned
paid rent 1,150 on the 1st | Paid rent 1,150 | 2026-12-01 | | | | | past $1150
paid the plumber 200 cash last tuesday | Paid the plumber 200 cash | 2026-12-22 | | | | | past $200
$48.20 oil for Ecto | $48.20 oil for Ecto | | | | | | $48.2
paid invoice 1234 | Paid invoice 1234 | | | | | | past
pay the water bill 60 dollars friday | Pay the water bill 60 dollars | 2026-12-25 | | | | | $60
ran 3 miles tuesday | Ran 3 miles | 2026-12-22 | | | | | past
went to the dentist last friday | Went to the dentist | 2026-12-18 | | | | | past
Newt lost a tooth 2 days ago | Newt lost a tooth | 2026-12-22 | | | | | past
Dana threw up last night | Dana threw up | 2026-12-23 | | | | | past
fixed the sink on Nov 3 | Fixed the sink | 2026-11-03 | | | | | past
temperature 101.2 Dana | Temperature 101.2 Dana
bp 128/82 this morning | Bp 128/82 | 2026-12-24
add 1/2 cup flour to the recipe | Add 1/2 cup flour to the recipe
buy mayo | Buy mayo
mark 12 boxes | Mark 12 boxes
2 to 3 cups of rice | 2 to 3 cups of rice
call 555-0134 at 4pm | Call 555-0134 | 2026-12-24 | 16:00
grade 5 science fair Jan 14 | Grade 5 science fair | 2027-01-14
turn the heat on | Turn the heat on
talk to Will about the march on friday | Talk to Will about the march | 2026-12-25
dentist tmrw 3 | Dentist | 2026-12-25 | 15:00 | | | | guess
pd electric 120 | Paid electric 120 | | | | | | past $120
lunch 12.50 | Lunch 12.50 | | | | | | past $12.5
newt practice moved to thursday 6pm | Newt practice | 2026-12-31 | 18:00
lunch w/ Tina friday noon | Lunch with Tina | 2026-12-25 | 12:00
wedding june 12 2027 at 4pm | Wedding | 2027-06-12 | 16:00
`.trim().split('\n');
for (const line of SAY) test(line.split(' | ')[0], () => {
  const [q, title, day = '', at = '', minutes = '', rule = '', until = '', flags = ''] = line.split(' |').map((x) => x.trim()); const o = readSay(q); const f = [o.by && 'by', o.past && 'past', o.money && `$${o.money}`, o.earned && 'earned', o.at !== null && !o.sure && 'guess'].filter(Boolean).join(' ');
  assert.deepEqual([o.title, o.day ?? '', h(o.at) ?? '', String(o.minutes ?? ''), o.rule ?? '', o.until ?? '', f], [title, day, at, minutes, rule, until, flags]);
});
const LIST = `buy lemons = Lemons
Buy cat litter = Cat litter
milk, eggs and bread = Milk, Eggs, Bread
need milk = Milk
we're out of coffee = Coffee
pick up milk and eggs = Milk, Eggs
get some bananas at the store = Bananas
add rice to the grocery list = Rice
pick up Newt =
pick up the kids =
get a haircut =
get flu shot =
pick up prescription =
pick up dry cleaning =
pick up the car =
buy a birthday gift for Mom =
buy tickets for the show =
mow lawn, wash car, call Mom =
get to bed early =
need to call the bank =
get gas =`.split('\n'); for (const l of LIST) test(`list: ${l}`, () => { const [q, want] = l.split('=').map((x) => x.trim()); assert.equal((groceries(q, ['Newt', 'Dana']) ?? []).join(', '), want); });
