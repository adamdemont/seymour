// Demo Mode's values for any column (docs/demo.md): what a column of a kind and a name would hold, so a
// table or column added later gets sample data with nothing written for it. Pop culture throughout (Adam,
// December 20): science fiction, horror and fantasy, from the popular to the obscure, with The Twilight
// Zone everywhere. Fictional people, places and companies only (scripts/demo.test.js checks the words); links on example
// domains, phone numbers in the 555-01xx range kept for fiction, last fours only. Pure, so it's tested in
// Node (app/demo/values.test.js): every field of every table gets a value its own check accepts.

/** @typedef {import('@db/v2/records.js').FieldSpec} FieldSpec */

const pick = (/** @type {readonly any[]} */ xs, /** @type {number} */ i) => xs[((i % xs.length) + xs.length) % xs.length];

export const PEOPLE = ['Henry Bemis', 'Martin Sloan', 'Nan Adams', 'Gart Williams', 'Janet Tyler', 'Bob Wilson', 'Anthony Fremont', 'Ellen Ripley', 'Dana Scully',
  'Fox Mulder', 'Sarah Connor', 'Rick Deckard', 'Arthur Dent', 'Ford Prefect', 'Dale Cooper', 'Buffy Summers', 'Rupert Giles', 'Willow Rosenberg', 'Carl Kolchak',
  'Barnabas Collins', 'Bernard Quatermass', 'Joyce Byers', 'Jim Hopper', 'Nyota Uhura', 'Hiro Protagonist', 'Molly Millions', 'Granny Weatherwax', 'Moist von Lipwig',
  'Morticia Addams', 'Ash Williams', 'Lyra Belacqua', 'Ged Sparrowhawk', 'Paul Atreides', 'Ender Wiggin', 'Mr. Bevis', 'Talky Tina', 'Mr. Dingle', 'Agnes Grep'];
export const ORGS = ['Weyland-Yutani', 'Tyrell Corporation', 'Cyberdyne Systems', 'Massive Dynamic', 'Aperture Science', 'Rekall Incorporated', 'Yoyodyne Propulsion Systems',
  'Soylent Corporation', 'Tessier-Ashpool', 'Omni Consumer Products', 'Buy n Large', 'Monarch Solutions', 'Willoughby Savings and Loan', 'Gringotts Bank', 'Miskatonic University',
  'Sunnydale Public Library', 'Twin Peaks Sheriff Department', 'Hawkins Power and Light', 'Bates Motel', 'Overlook Hotel', 'Double R Diner', 'Castle Rock Gazette', 'Derry Water Company',
  'Collinsport Cannery', 'Arkham Free Clinic', 'Ankh-Morpork Post Office', 'Night Vale Community Radio', 'Peaksville General Store', 'Maple Street Hardware'];
export const PLACES = ['Willoughby', 'Peaksville', 'Homewood', 'Maple Street', 'Castle Rock', 'Derry', 'Sunnydale', 'Hawkins', 'Twin Peaks', 'Hill Valley', 'Haddonfield',
  'Collinsport', 'Arkham', 'Innsmouth', 'Dunwich', 'Santa Mira', 'Night Vale', 'Ankh-Morpork', 'Rivendell', 'Bree', 'Hogsmeade', 'Mos Eisley', 'Arrakeen', 'Lilliput'];
export const TITLES = ['Time Enough at Last', 'Nightmare at 20,000 Feet', 'To Serve Man', 'The Monsters Are Due on Maple Street', 'Eye of the Beholder', 'Living Doll',
  'It\'s a Good Life', 'Walking Distance', 'A Stop at Willoughby', 'Five Characters in Search of an Exit', 'The Hitch-Hiker', 'Kick the Can', 
  'Nick of Time', 'Will the Real Martian Please Stand Up?', 'Third from the Sun', 'The After Hours', 'Little Girl Lost', 'The Invaders', 'Long Distance Call',
  'The Lonely', 'Mirror Image', 'The Shelter', 'The Masks', 'The Odyssey of Flight 33', 'A Game of Pool'];
export const BOOKS = ['Fahrenheit 451', 'The Left Hand of Darkness', 'Kindred', 'Dune', 'Neuromancer', 'The Haunting of Hill House', 'I Am Legend', 'Something Wicked This Way Comes',
  'A Wizard of Earthsea', 'Solaris', 'Roadside Picnic', 'Piranesi', 'The Shining', 'Frankenstein', 'The King in Yellow', 'Annihilation', 'The Martian Chronicles',
  'Ubik', 'The Dispossessed', 'Jonathan Strange & Mr Norrell', 'The Hitchhiker\'s Guide to the Galaxy', 'Mort', 'The Body Snatchers'];
export const FILMS = ['Alien', 'Blade Runner', 'The Thing', 'Forbidden Planet', 'The Day the Earth Stood Still', 'Invasion of the Body Snatchers', 'Them!', 'Pan\'s Labyrinth',
  'The Dark Crystal', 'Labyrinth', 'Brazil', 'Silent Running', 'Phase IV', 'The Quiet Earth', 'Repo Man', 'Twilight Zone: The Movie', 'Arrival', 'Ex Machina', 'Carnival of Souls', 'Zardoz'];
export const SHOWS = ['The Twilight Zone (1959)', 'The Twilight Zone (1985)', 'The Twilight Zone (2019)', 'The Outer Limits', 'Night Gallery', 'Kolchak: The Night Stalker', 'Twin Peaks',
  'The X-Files', 'Doctor Who', 'Blake\'s 7', 'Sapphire & Steel', 'Tales from the Darkside', 'Amazing Stories', 'Dark Shadows', 'Babylon 5', 'Farscape', 'Buffy the Vampire Slayer', 'Stranger Things'];
export const GAMES = ['Arkham Horror', 'Betrayal at House on the Hill', 'Twilight Imperium', 'Cosmic Encounter', 'Dune: Imperium', 'Mysterium', 'System Shock', 'Myst', 'Planescape: Torment', 'Half-Life'];
export const FOODS = ['Lembas bread', 'Damn fine cherry pie', 'Butterbeer floats', 'Blue milk pancakes', 'Pan Galactic Gargle Blaster mocktail', 'Romulan ale punch', 'Soylent Green crackers',
  'Elevenses scones', 'Second breakfast hash', 'Spice melange cookies', 'Turkish delight', 'Willoughby lemonade'];
export const THINGS = ['Talky Tina doll', 'Bemis\'s spare reading glasses', 'Mystic Seer napkin holder', 'Flux capacitor', 'Sonic screwdriver', 'Tricorder', 'Gremlin-proof wing bolts',
  'Unsolved Rubik\'s Cube', 'Voight-Kampff kit', 'Proton pack', 'Pocket watch that stops time', 'Ray-gun replica', 'Kolchak\'s straw hat', 'Monolith bookend'];
const LINES = ['Next stop, Willoughby.', 'Check the wing before every flight.', 'It\'s a cookbook!', 'There\'s time enough, at last.', 'Keep the doll on the high shelf.',
  'The power always goes out on Maple Street first.', 'Damn fine coffee, and hot.', 'Don\'t panic, and bring a towel.', 'The truth is out there, probably in the attic.',
  'Signpost up ahead: the next stop.', 'Nothing here is real, which is the point of a demo.', 'Ask Mr. Dingle; he has the strength of ten men.'];
export const PETS = ['Jonesy', 'Fang', 'Hedwig', 'K-9', 'Mr. Jinx', 'Gromit', 'Toto', 'Falkor'];
const VEHICLES = ['1958 Plymouth Fury', '1981 DeLorean DMC-12', '1959 Cadillac Miller-Meteor', '1963 Volkswagen Beetle', '1973 Ford Falcon XB'];
const WORDS_BY_TABLE = /** @type {[RegExp, readonly string[]][]} */ ([
  [/People|Person|Contact|Doctor|Guest|Kid|Child|Patient|Member|Candidate|Official|Reference|Recipient|Date/, PEOPLE],
  [/Organization|Compan|Employer|Insurer|Provider|Bank|Business|Client|Vendor|Agency|Institution|School|Lender|Carrier|Union|Club|Group|Charit|Brand|Store|Shop|Utilit/, ORGS],
  [/Book|Read|Author|Literat|Comic|Poem|Magazine/, BOOKS],
  [/Movie|Film|Theater|Play|Standup/, FILMS],
  [/Show|Episode|Television|Series|Podcast|Radio|Channel/, SHOWS],
  [/Game/, GAMES],
  [/Recipe|Meal|Food|Grocer|Snack|Side|Pantry|Nutrition|Restaurant|Dish|Beverage|Drink/, FOODS],
  [/Pet|Animal|Fauna/, PETS],
  [/Vehicle|Car/, VEHICLES],
  [/Place|Attraction|Trip|Travel|Location|Heritage|Spot|Park|Venue|Establishment|Home|Room|Neighborhood|City/, PLACES],
  [/Belonging|Thing|Item|Device|Appliance|Gear|Collect|Inventory|Equipment|Stash|Supply|Product/, THINGS],
]);

/** Words for a name or title in a table: its kind of row's bank, else The Twilight Zone's episodes. @param {string} table */
export const bankFor = (table) => WORDS_BY_TABLE.find(([re]) => re.test(table))?.[1] ?? TITLES;

const slug = (/** @type {string} */ s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'demo';
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
const isoDay = (/** @type {Date} */ d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

const ENDED = /(Death|Died|Deceased|Passed|Stolen|Disposed|Sold(At|On|Date)|Ended|EndDate|EndedOn|Closed|Cancel|Archiv|Trashed|Retired|Left(At|On|Date)|Divorce|Lost)/;
/** Yes-or-no columns that hide or quiet a row: only the third demo row says yes (Archive, Muted). */
const QUIET = /(Archiv|Hidden|Muted|Paused|Disabled|Deleted|Inactive|Private|Sensitive|Ignored|Dismiss|Spoiler)/;
/** Living things by kingdom, for a species typed in Flora, Fauna, Fungi or Microbes. */
export const KINGDOMS = /** @type {Record<string, string[]>} */ ({
  Plantae: ['Audrey II', 'Triffid', 'Mandrake root', 'Whomping Willow', 'Ent sapling', 'Night-blooming moonflower'],
  Animalia: ['Mothman (probably an owl)', 'Gremlin on the wing', 'Bigfoot (a bear, probably)', 'Shoggoth (a very large slug)', 'Mogwai', 'Fenrir the beagle'],
  Fungi: ['Cordyceps (The Last of Us)', 'Matango mushroom', 'Shimmer lichen (Annihilation)', 'Fairy ring mushroom', 'Glowing honey mushroom'],
  Bacteria: ['Andromeda Strain', 'Captain Trips (a cold, really)', 'Yogurt culture from Arrakeen', 'Sourdough starter named Seymour'],
});

/** Columns whose date is ahead (renewals, due dates), behind (paid, born), or long ago (born, founded). */
const AHEAD = /(Due|Expir|Renew|Next|Until|Deadline|Ends|EndDate|Review|FollowUp|Start(s)?(Date|At|On)|Scheduled|Departure|Arrival|Target|Goal|Planned|KeepUntil|Refill|Appointment|Event|Check(In|Out))/;
const LONG_AGO = /(Birth|Born|Founded|Built|Since|Hire|Graduat|Married|Adopt|Acquired|Purchase|Bought|Issued|Issue|Opened|Joined|Start)/;

/**
 * A value for one column of a demo row: valid for the field's own check (db/v2/records.js cleanValue), or
 * null where it can't make one (a ref, which the builder fills from rows it made).
 * @param {string} table @param {string} col @param {FieldSpec} f @param {number} i which demo row (0, 1, 2…)
 * @param {{ today: Date, choices?: readonly (readonly [string, string])[], checks?: readonly string[] }} at
 * @returns {string | number | null}
 */
export function demoValue(table, col, f, i, { today, choices, checks }) {
  const day = (/** @type {number} */ days) => isoDay(new Date(today.getTime() + days * 86_400_000));
  // An ending (a pet's death, a job left, a thing sold) stays empty unless the table needs one: the rows are alive and current.
  if (!f.required && ENDED.test(col) && ['date', 'datetime', 'partial', 'month'].includes(f.type)) return null;
  if (checks?.length) return checks.slice(0, 1 + (i % Math.min(2, checks.length))).join(', ');
  if (choices?.length) return pick(choices, i * 7 + 3)[0];
  switch (f.type) {
    case 'check': return QUIET.test(col) ? (i === 2 ? 1 : 0) : i % 2 === 0 ? 1 : 0;
    case 'choice': return f.options?.length ? pick(f.options, i) : null;
    case 'ref': case 'multi': return null;
    case 'date': {
      if (LONG_AGO.test(col) && !AHEAD.test(col)) return day(-(400 + 1210 * i));
      return AHEAD.test(col) ? day(9 + 23 * i) : day(-(3 + 17 * i));
    }
    case 'partial': return pick(['1959-10-02', '1985-09-27', '2002-09-18', '2019-04-01'], i);
    case 'month': return day(-(30 + 60 * i)).slice(0, 7);
    case 'datetime': {
      const ms = today.getTime() + (AHEAD.test(col) ? (2 + 5 * i) : -(1 + 6 * i)) * 86_400_000;
      const d = new Date(ms); d.setUTCHours(23 + (i % 3), 30, 0, 0); // evening, Eastern
      return d.getTime();
    }
    case 'time': return pick(['19:30', '22:00', '06:45', '12:15'], i);
    case 'url': return `https://${slug(String(pick(bankFor(table), i)))}.example.com/`;
    case 'whole': case 'number': case 'money': {
      const lo = f.min ?? (f.type === 'money' ? 0 : -1e9);
      const hi = f.max ?? 1e9;
      let n;
      if (/Year/.test(col)) n = pick([1959, 1985, 2002, 2019, 2026], i);
      else if (/Rating|Stars|Score|Level|Priority|Rank/.test(col)) n = 3 + (i % 3);
      else if (/P(er)?c(en)?t|Percent|Rate$/.test(col)) n = pick([4, 12.5, 25, 50], i);
      else if (/Hours|Minutes|Duration|Days|Weeks|Months|Count|Quantity|Qty|Number|Seats|Size|Servings|Reps|Sets|Pages|Episodes|Season/.test(col)) n = pick([3, 7, 12, 1, 24], i);
      else if (/Miles|Mileage|Odometer|Distance/.test(col)) n = pick([1959, 42000, 86500], i);
      else if (f.type === 'money' || /Amount|Price|Cost|Paid|Value|Balance|Fee|Premium|Salary|Income|Total|Budget|Limit|Payment/.test(col)) n = pick([19.59, 451, 1138, 2001, 85.5, 13], i);
      else n = pick([2, 5, 9, 13, 42], i);
      if (n < lo || n > hi) n = Math.min(hi, Math.max(lo, f.type === 'whole' ? Math.round((lo + Math.min(hi, lo + 10)) / 2) : lo));
      return f.type === 'whole' ? Math.round(n) : n;
    }
    case 'long': return `${pick(LINES, i)} ${pick(LINES, i + 5)}`;
    case 'text': {
      if (f.digits) return '1'.repeat(f.digits - 4) + pick(['1138', '2001', '1959', '0451'], i);
      if (f.last4 || /LastFour|Last4/.test(col)) return pick(['1138', '2001', '1959', '0451'], i);
      let s;
      if (/Email/.test(col)) s = `${slug(pick(PEOPLE, i)).replace(/-/g, '.')}@example.com`;
      else if (/Phone|Fax|Mobile/.test(col)) s = `(614) 555-01${pad(10 + (i * 13) % 90)}`;
      else if (/Zip|ZIP|Postal/.test(col)) s = pick(['43215', '43085', '43201'], i);
      else if (/Address|Street/.test(col)) s = `${1959 + i} Maple Street, ${pick(PLACES, i)}`;
      else if (/City|Town|PlaceName|Where|Location|Place$|Venue|Region/.test(col)) s = pick(PLACES, i);
      else if (/State$|StateCode/.test(col)) s = 'OH';
      else if (/Country/.test(col)) s = 'US';
      else if (/Currency/.test(col)) s = 'USD';
      else if (/Language/.test(col)) s = 'en';
      else if (/Color|Colour/.test(col)) s = pick(['Midnight black', 'Twilight purple', 'Silver screen gray'], i);
      else if (/Unit$/.test(col)) s = pick(['each', 'box', 'pack'], i);
      else if (/Code|Number|ID$|Id$|SKU|UPC|Serial|Reference|Receipt|Confirmation|Model|Version/.test(col)) s = `TZ-${1959 + i * 26}`;
      else if (/Note|Reason|Description|Summary|About|Details|Comment|Why|What|Step|Plan|Tip|Lesson|Feedback|Goal|Result|Outcome|Symptom|Task/.test(col)) s = pick(LINES, i);
      else if (/Person|Owner|Author|Artist|By$|Name/.test(col) && !/Name$/.test(table) && /Person|Owner|Author|Artist|Contact|Doctor|Teacher|Guest|Host|With/.test(col)) s = pick(PEOPLE, i);
      else if (/Organization|Company|Employer|Issuer|Provider|Insurer|Lender|Bank|Store|Merchant|Payee|Vendor|School/.test(col)) s = pick(ORGS, i);
      else s = String(pick(bankFor(table), i + col.length));
      return s.slice(0, f.max ?? 200);
    }
    default: return null;
  }
}
