// The developer pass: what ties the 68 modules into one app ("feed me, see more").
// Expert developers (full-stack, data, security, accessibility, performance) reviewed every group
// spec together and set these app-wide rules. The prototype renders them; the build follows them.
SEY.setApp({
  spine: [
    { name: 'One person, one library', about: 'Everything lives in the person\'s own SQLite library on each device (Seymour has no server database). Devices sync changed rows by table and column. Commons tables keep the same names everywhere, so a record made in one module is the same record in every other.' },
    { name: 'Shared things', about: 'People, Organizations, Places (from the places API), Categories and Topics are shared by every module. A doctor, an employer, a store and a senator are all Organizations or People rows; each module only adds its own link table. Type a name once, it is offered everywhere after.' },
    { name: 'Attach anything to anything', about: 'Notes, Tasks, calendar dates, list items, files and photos can be attached to any record (commons EntityType + EntityKey). Every record page shows its attachments and its backlinks.' },
    { name: 'Rules', about: 'Each group\'s rules ("when X, Seymour does Y") run on the device when records change and once a day. Results land on Today as suggestions with Accept and Dismiss; nothing acts on its own except reminders.' },
    { name: 'Keys are forever', about: 'Records match across devices by a key made from what they are (place:, food:, asset:, etc.), never by a random ID, so imports and sync never duplicate.' },
  ],
  today: {
    about: 'The home screen. Short, ranked, and every card says why it\'s here and where it came from.',
    cards: [
      { name: 'Needs attention', from: 'Rules across all groups', example: 'Pay AEP Ohio electric ($94) by Jan 8 · Refreeze TransUnion by Dec 31 · Biscuit\'s rabies shot due Feb 2' },
      { name: 'Today\'s schedule', from: 'personal.calendar', example: 'Board game night 7 PM (Sam Ortiz) · Weather: 31°F, snow after 9 PM' },
      { name: 'Weather-aware', from: 'local.weather', example: 'Freeze tonight: cover the outdoor faucet (task added for 5 PM)' },
      { name: 'Your digest', from: 'personal.posts', example: '23 new in Technology, 8 in Local, 2 in Career · See more' },
      { name: 'Money this week', from: 'finances', example: '$412 spent of $600 · 2 bills due · Google One renews Jan 5' },
      { name: 'Health', from: 'health', example: 'Lisinopril 10 mg at 8 AM (taken) · 6,200 steps · Check-in: Good' },
      { name: 'Opportunities', from: 'finances.freestuff, career.jobs', example: '2 new Help Desk jobs match · Ohio unclaimed funds: possible match' },
      { name: 'People', from: 'personal.contacts', example: 'Mom\'s birthday in 10 days (gift idea saved) · Reach out to Sam: due' },
      { name: 'On this day', from: 'personal.journal', example: '2025: first snow hike with Biscuit' },
      { name: 'Crisis line', from: 'health.mental', example: '988 Call or text, always one tap away (Health and the app menu).' },
    ],
  },
  seeMore: {
    about: 'Every record has a See more panel. It never leaves the person stranded: it answers "what else do I have about this, what else should I know, and what can I do next".',
    sections: [
      { name: 'Linked in Seymour', about: 'Every record that mentions or links this one, grouped by module (backlinks).' },
      { name: 'Facts', about: 'Reference data for this exact thing from free sources: specs, support dates, nutrition, recalls, ratings, voting records, species info, with the source named.' },
      { name: 'From your sources', about: 'Recent posts from feeds you follow that mention it.' },
      { name: 'Free help', about: 'Programs, hotlines and guides that fit (from programs.js), filtered by the person\'s state and situation.' },
      { name: 'Do next', about: 'One-tap actions: add a task, a date, a note, add to a list, compare, share, export.' },
    ],
  },
  autofill: {
    about: 'Forms fill from what Seymour already knows. The person is always shown what was filled and can change it. Sensitive values (ID last four, medical, money) fill only after app unlock.',
    sources: [
      { from: 'My profile (People row for the person, PersonAddresses, PersonPhones, PersonEmails)', fills: 'Name, address, phone, email, birth date, veteran status, preferred contact' },
      { from: 'Address history (local.localities.homes)', fills: 'Seven-year address history for federal forms, background checks and leases' },
      { from: 'Work history (career.resume)', fills: 'Applications, USAJOBS résumé (hours per week, grade, supervisor), insurance and loan forms' },
      { from: 'Education (education.schools)', fills: 'Applications, financial aid, licensing' },
      { from: 'Health (health.medical)', fills: 'New-patient forms, medication lists, allergies, emergency card' },
      { from: 'Household (personal.contacts relationships, health.pets)', fills: 'Dependents on tax and benefit forms, emergency contacts, pet records for sitters and boarding' },
      { from: 'Typing a name', fills: 'Any Organization, Person, Place, Product, Food, Book, Movie, Species or Device lookup fills the rest of the row from the free datasets listed on that column' },
      { from: 'Documents (government.documents)', fills: 'Document type, issuing state and expiration (last four only)' },
    ],
    exports: ['Printable forms (résumé, SF-86 address history list, new-patient sheet, emergency card, pet sitter sheet)', 'Copy as plain text for any web form', 'vCard, .ics, OPML, CSV and Markdown exports for everything'],
  },
  search: { about: 'One search box finds anything in the library (on the device, nothing sent) and offers to look up outside data when nothing local matches.' },
  connections: {
    about: 'Settings > Connections lists every outside service Seymour uses, what it sends, whether it needs a key, and its status. Keys Adam creates are stored as Cloudflare Worker secrets on the relay; the person\'s own tokens (SimpleFIN, Discogs, BoardGameGeek) stay encrypted on their device. No key ever reaches the browser.',
    statuses: ['Works now (no key)', 'Needs Adam\'s key', 'Person\'s own token (optional)', 'Premium (paid, optional)', 'Link only'],
  },
  security: [
    'No passwords, recovery codes, full card, account, Social Security or license numbers anywhere: last four only. check.mjs fails on secret-looking columns.',
    'App lock (passkey or PIN on the device) guards sensitive modules: Health, Finances, Government documents, Journal.',
    'Library and backups are encrypted on the device; the relay never stores personal data, only caches public data keyed by what was asked.',
    'Health and Journal send no analytics. The FTC Health Breach Notification Rule applies to Health; nothing in Health leaves the device except lookups of public reference data.',
    'Outside lookups send only what the lookup needs (a barcode, a ZIP, a model name), never the person\'s name.',
    'Every external link opens in a new tab; every data source is credited where its data shows.',
  ],
  costs: [
    'Cloudflare free plan only: Worker relay with edge cache, static files for reference data. No D1, no paid products.',
    'GitHub Actions (public repo, free runners) build the bundled reference files on a schedule: about 58 datasets, most monthly, a few daily (CISA KEV, alerts), each a small file.',
    'Every key in the task list is free except the optional Premium ones; Premium keys are only added if Adam turns Premium on.',
  ],
  accessibility: ['WCAG 2.2 AA: keyboard, screen reader labels, 4.5:1 contrast, 44 px touch targets, reduced motion, text resizes to 200%.', 'Plain language everywhere (grade 8 or lower), US dates and imperial units, Spanish later.'],
});
