// CORE (framework F-01, F-02): the shared layer every module stands on. Inbox, Calendar, People,
// Tasks, Notes and Lists move here from Personal (framework.js); this file adds the shared things
// that had no home: Places (yours and the ones you go to), Organizations (every company, agency,
// school, clinic and store, once), Things (everything you own, across modules) and Files (the
// documents vault). Core is always on and owned by no module; modules add their own details to
// these rows through link tables, so turning a module off never hides a shared row.
SEY.group({
  id: 'core', name: 'Core', icon: 'layers', core: true, pitch: 'The shared things every part of life has: your inbox, calendar, tasks, people, places, organizations, things, files, notes and lists. Always on; every module reads and writes them; no module owns them.',
  team: [
    { who: 'Personal information management researcher', on: 'core', says: ['People find things by who, where, when and what it is about, not by which app they put it in. Shared People, Places, Organizations, Things and dates are what make an "everything manager" feel like one place.', 'Re-finding beats filing: search, recent items and backlinks matter more than folders.'],
      changed: ['Core holds the shared tables; every record page shows its people, place, organization, dates, files and backlinks; search covers everything.'] },
    { who: 'Information architect', on: 'core', says: ['Core sits above the groups in the menu, always on, with the same ten items for everyone; groups below are the person\'s own life areas.'], changed: ['Menu: Today, Search, then Core (10), then the groups the person turned on.'] },
    { who: 'Records manager and digital archivist', on: 'files', says: ['One vault with types, owners, dates and retention beats documents scattered across modules; every document shows where the original is.', 'Scans must be searchable (text recognized on the device) and exportable as plain PDFs.'],
      changed: ['Files is the vault: every document, scan, receipt and photo attached anywhere, with type, person, date, where the original is, and a keep-until date.'] },
    { who: 'Data architect', on: 'core', says: ['One row per real thing with a stable key (person:, org:, place:, asset:), and link tables per module; never a second copy.'], changed: ['Organizations and Things are views over commons tables with stable keys; modules add link rows.'] },
    { who: 'Expert developers (Seymour team)', on: 'core', says: ['Core modules can\'t be turned off; their tabs are the "lenses" other modules open. Things is a read view over Belongings, Vehicles, HardwareItems, CollectibleItems and Pets\' gear, never a new table.'] },
  ],
  modules: [
    // ---------------------------------------------------------------------------------- Places
    { id: 'places', name: 'Places', icon: 'map-pin', pitch: 'Your places (home, work, family, favorites) and every place you go (stores, restaurants, venues, parks, clinics), on one map, with facts and alerts for each.',
      tabs: [
        { id: 'go', name: 'Places I go', table: 'PersonEstablishments', from: 'commons', view: 'cards', about: 'Every establishment you\'ve been to or want to try, from every module (restaurants, stores, venues, museums, clinics), with type chips and a map.',
          cols: [['EstablishmentID', 'ref:Establishments', 'Place', '', 'req list auto=overture_places'], ['Kind', 'calc', 'Kind', 'Restaurant, store, venue, museum, clinic…', 'list'], ['Status', 'text', 'Status', 'Been, want to go, favorite.', 'list'], ['LastVisit', 'calc', 'Last visit', 'From Reviews and visits in each module.', 'list'], ['FromModule', 'calc', 'From', 'The module that added it.', 'list']],
          rows: [['Lower.com Field', 'Stadium', 'Favorite', '2026-10-12', 'Entertainment > Sports'], ['Kroger (Grandview)', 'Grocery store', 'Regular', '2026-12-15', 'Food > Groceries'], ['Columbus Metropolitan Library (Main)', 'Library', 'Regular', '2026-12-02', 'Education > Knowledge']] },
      ],
      tools: [
        { id: 'map', name: 'Map of everything', status: 'works', about: 'All your places and places you go on one map, filtered by kind or module.', uses: ['places', 'go'] },
        { id: 'near', name: 'Near here', status: 'works', about: 'What you have near a place: favorite spots, open tasks with an address, friends, alerts.', uses: ['places', 'go', 'core.tasks', 'safety.alerts'] },
      ],
      see: [], data: ['places', 'census_geocoder', 'overture_places'],
      links: [{ to: 'local.weather', how: 'Weather for each saved place.' }, { to: 'safety.alerts', how: 'Alerts per place.' }, { to: 'home.homes', how: 'Homes are places.' }, { to: 'local.travel', how: 'Trips go to places.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Organizations
    { id: 'organizations', name: 'Organizations', icon: 'building-2', pitch: 'Every company, agency, school, clinic, bank and club in your life, once: what you have with each (accounts, policies, jobs, appointments), how to reach them, and facts about them.',
      tabs: [
        { id: 'all', name: 'All', table: 'Organizations', from: 'commons', view: 'cards', about: 'Each organization with type, website, support link and everything in Seymour that points to it.',
          cols: [['Name', 'text', 'Organization', '', 'req list auto=wikidata,irs_eo,fdic_bankfind,npi'], ['OrganizationType', 'pick:Company|Studio|Production Company|TV Network|Streaming Service|Record Label|Band|Publisher|Sports Team|Sports League|School|University|Government Agency|Nonprofit|Other', 'Kind', '', 'list'], ['WebsiteURL', 'url', 'Website', '', 'list'], ['SupportURL', 'url', 'Support', '', 'list'], ['YouHave', 'calc', 'You have', 'Accounts, policies, jobs, appointments, subscriptions.', 'list']],
          rows: [['Riverbend Health (example)', 'Company', 'riverbendhealth.example', '', 'Job (current), health insurance, 401(k)'], ['Chase', 'Company', 'chase.com', 'chase.com/support', 'Credit card (…1234)'], ['Ohio BMV', 'Government Agency', 'bmv.ohio.gov', '', 'Driver\'s license, registration']] },
        { id: 'contacts', name: 'How to reach', table: 'Interactions', from: 'view', about: 'Phone numbers, hours and the best way to get a human, plus your call log with each (date, who, reference number).',
          cols: [['Organization', 'text', 'Organization', '', 'list'], ['BestWay', 'text', 'Best way', '', 'list'], ['LastCall', 'calc', 'Last contact', '', 'list'], ['Reference', 'text', 'Reference number', '', 'list']],
          rows: [['Spectrum', 'Chat at spectrum.net; say "cancel" for retention', '2026-11-03', 'Ticket 7781 (example)']] },
      ],
      tools: [
        { id: 'dossier', name: 'Organization page', status: 'works', about: 'Everything you have with an organization, their news from your Inbox, recalls, complaints (CFPB), ratings and how to cancel.', uses: ['all', 'core.inbox', 'wikidata'] },
        { id: 'call-log', name: 'Log a call', status: 'works', about: 'Date, who you spoke to, what they promised and a reference number; a follow-up task if needed.', uses: ['contacts', 'core.tasks'] },
      ],
      see: ['cfpb_complaint', 'bbb'], data: ['wikidata', 'irs_eo', 'propublica_np', 'fdic_bankfind', 'npi', 'sec_edgar', 'gleif'],
      links: [{ to: 'core.people', how: 'People who work there.' }, { to: 'finances.banking', how: 'Accounts.' }, { to: 'career.jobs', how: 'Employers and openings.' }, { to: 'home.moving', how: 'Who has your address.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Things
    { id: 'things', name: 'Things', icon: 'package-search', pitch: 'Everything you own in one list, whichever module added it: belongings, devices, vehicles, collections and gear, with value, warranty, recalls and where it is.',
      tabs: [
        { id: 'all', name: 'Everything', table: 'Belongings', from: 'view', about: 'One list across Home > Belongings, Technology > Devices, Home > Vehicles and Hobbies > Collections; opens the owner module\'s record.',
          cols: [['Name', 'text', 'Thing', '', 'list'], ['Kind', 'calc', 'Kind', '', 'list'], ['Where', 'calc', 'Where', 'Room or place.', 'list'], ['Value', 'calc', 'Value', '', 'list'], ['Alerts', 'calc', 'Alerts', 'Recall, warranty ending, support ending.', 'list'], ['Module', 'calc', 'From', '', 'list']],
          rows: [['Home laptop', 'Laptop', 'Bedroom', '$250', 'Support ends 2027-10', 'Technology > Devices'], ['2016 Honda Civic', 'Car', 'Parking lot', '$9,800', 'Oil change due', 'Home > Vehicles'], ['Stand mixer', 'Kitchenware', 'Kitchen', '$220', '', 'Home > Belongings']] },
      ],
      tools: [
        { id: 'total', name: 'What I own is worth', status: 'works', about: 'Total value by kind and room, for insurance and net worth.', uses: ['all', 'finances.insurance', 'finances.investments'] },
      ],
      see: ['cpsc_p'], data: ['cpsc_recalls', 'nhtsa_recalls'],
      links: [{ to: 'home.belongings', how: 'Most things live there.' }, { to: 'technology.devices', how: 'Devices.' }, { to: 'home.vehicles', how: 'Vehicles.' }, { to: 'hobbies.collections', how: 'Collections.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Files
    { id: 'files', name: 'Files', icon: 'folder-lock', pitch: 'The documents vault: every scan, receipt, record, policy and photo attached anywhere in Seymour, searchable, with where the original is and how long to keep it.',
      tabs: [
        { id: 'vault', name: 'Vault', table: 'Attachments', from: 'commons', view: 'cards', about: 'Every file in one place with type, person, date and what it\'s attached to; text in scans is searchable (read on the device).',
          cols: [['FileName', 'text', 'File', '', 'req list'], ['DocType', 'pick:ID|Record|Receipt|Statement|Tax form|Policy|Contract|Medical|School|Manual|Photo|Letter|Other', 'Kind', '', 'list new'], ['PersonID', 'ref:People', 'Whose', '', 'list new'], ['DocDate', 'date', 'Date', '', 'list new'], ['EntityType', 'text', 'Attached to', 'The record it belongs to.', 'list'], ['OriginalWhere', 'text', 'Original kept', '', 'list new'], ['KeepUntil', 'date', 'Keep until', 'Suggested from IRS and records rules.', 'list new']],
          rows: [['2025 W-2 Riverbend Health.pdf', 'Tax form', 'Jordan Ellis', '2026-01-28', 'Taxes > Documents', 'Fire safe', '2032-04-15'], ['Lease Apartment 3B.pdf', 'Contract', 'Jordan Ellis', '2025-08-01', 'Home > Homes', 'Fire safe', '2029-08-01'], ['Biscuit rabies certificate.jpg', 'Medical', '', '2026-02-02', 'Family > Pets', '', '2027-02-02']] },
      ],
      tools: [
        { id: 'scan', name: 'Scan a document', status: 'works', about: 'Camera scan with edge detection and text recognition on the device; Seymour suggests the kind, person, date and where to attach it.', uses: ['vault'] },
        { id: 'keep', name: 'What can I shred?', status: 'works', about: 'Files past their keep-until date (tax records 3 to 7 years, pay stubs until the W-2 matches), with the IRS or warranty rule shown. Nothing is deleted without your OK; Trash keeps it 30 days.', uses: ['vault', 'irs_recordkeeping'] },
        { id: 'find', name: 'Find words in your files', status: 'works', about: 'Search the names of your files and the text read from your scans, on the device.', uses: ['vault'] },
        { id: 'export', name: 'Export everything', status: 'works', about: 'All files with a folder per module and an index, as a zip, any time.', uses: ['vault'] },
      ],
      see: ['irs_recordkeeping'], data: [],
      links: [{ to: 'legal.documents', how: 'IDs and vital records.' }, { to: 'finances.taxes', how: 'Tax documents.' }, { to: 'health.care', how: 'Medical records.' }, { to: 'home.belongings', how: 'Receipts and manuals.' }],
      premium: ['Encrypted cloud backup of files beyond the free allowance.'], income: [] },
  ],
  rules: [
    { when: 'a file\'s keep-until date passes', then: ['Suggest shredding the paper original and deleting the scan (both optional).'], to: ['core.files'] },
    { when: 'a new organization is added in any module', then: ['Fill its type, website and support link from Wikidata and the IRS or FDIC lists.'], to: ['core.organizations'] },
    { when: 'a place you go appears in two modules', then: ['Keep one place row and show both modules\' details.'], to: ['core.places'] },
  ],
});
