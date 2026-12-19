// SECOND EXPERT PASS (Dec 18, framework pass): the modules that came out thinnest (no or one data
// source, few findings) got their own experts again. Each finding below changed something real: a
// data source, a tool, a rule (feed me, see more) or a column. Facts are from the cited public pages.
SEY.data({
  usda_food_plans: { name: 'USDA Food Plans: Cost of Food at Home (monthly)', by: 'USDA Food and Nutrition Service', url: 'https://www.fns.usda.gov/research/cnpp/usda-food-plans/cost-food-monthly-reports', access: 'none', cost: 'Free', license: 'Public domain', how: 'action', refresh: 'Monthly', note: 'Thrifty, low-cost, moderate and liberal food budgets by age and household size, so a grocery budget can be checked against a national yardstick.' },
  medicare_suppliers: { name: 'Medicare Supplier Directory (medical equipment suppliers)', by: 'Centers for Medicare & Medicaid Services', url: 'https://medicare.gov/medical-equipment-suppliers/access-the-data', access: 'none', cost: 'Free', license: 'Public domain', how: 'action', refresh: 'Monthly', note: 'Suppliers that take Medicare for wheelchairs, oxygen, CPAP and other equipment, near a rounded location.' },
  at_programs: { name: 'State Assistive Technology Act programs', by: 'AT3 Center and the Administration for Community Living', url: 'https://acl.gov/programs/assistive-technology/assistive-technology', access: 'link', cost: 'Free', license: 'Links only', how: 'link', note: 'Every state has one: try-before-you-buy device loans, reuse programs and low-interest loans for equipment.' },
  ada_network: { name: 'ADA National Network', by: 'ADA National Network (ADA centers)', url: 'https://adata.org/', access: 'link', cost: 'Free', license: 'Links only', how: 'link', note: 'Free answers about accommodations at work, school and in public places (1-800-949-4232).' },
  informed_delivery: { name: 'USPS Informed Delivery', by: 'U.S. Postal Service', url: 'https://informeddelivery.usps.com/', access: 'link', cost: 'Free', license: 'Links only', how: 'link', note: 'Scans of letter mail arriving today; also a safeguard against mail theft. No public API, so Seymour links to it.' },
  usps_movers: { name: 'USPS change of address', by: 'U.S. Postal Service', url: 'https://moversguide.usps.com/', access: 'link', cost: '$1.10 identity check', license: 'Links only', how: 'link', note: 'The official page; look-alike sites charge more.' },
  dmachoice: { name: 'DMAchoice (fewer catalogs and junk mail)', by: 'Association of National Advertisers', url: 'https://www.dmachoice.org/', access: 'link', cost: 'Small fee', license: 'Links only', how: 'link' },
  optoutprescreen: { name: 'OptOutPrescreen (stop prescreened credit offers)', by: 'The nationwide credit bureaus (official site named by the FTC)', url: 'https://www.optoutprescreen.com/', access: 'link', cost: 'Free', license: 'Links only', how: 'link', note: 'Five years by phone or online, or permanently by mail.' },
  google_takeout: { name: 'Google Takeout', by: 'Google', url: 'https://takeout.google.com/', access: 'export', cost: 'Free', license: 'Your own data', how: 'device', note: 'Your own export; Seymour reads Keep notes, Contacts and Calendar from it on the device.' },
  meta_dyi: { name: 'Meta "Download your information" (Facebook, Instagram)', by: 'Meta', url: 'https://accountscenter.facebook.com/info_and_permissions/dyi', access: 'export', cost: 'Free', license: 'Your own data', how: 'device', note: 'Your own export, read on the device for memories, friends and a checkup of what is shared.' },
  apple_privacy: { name: 'Apple Data and Privacy (get a copy of your data)', by: 'Apple', url: 'https://privacy.apple.com/', access: 'export', cost: 'Free', license: 'Your own data', how: 'device' },
  markdown_files: { name: 'Markdown and plain text notes (Obsidian, Bear, Notes exports)', by: 'Open format', url: 'https://commonmark.org/', access: 'export', cost: 'Free', license: 'Your own data', how: 'device', note: 'Import and export notes as plain files you can read without Seymour.' },
  enex: { name: 'Evernote export (.enex)', by: 'Evernote', url: 'https://help.evernote.com/hc/en-us/articles/209005557', access: 'export', cost: 'Free', license: 'Your own data', how: 'device' },
  todoist_csv: { name: 'Todoist and other task app CSV exports', by: 'Each app', url: 'https://www.todoist.com/help/articles/how-to-format-your-csv-file-so-you-can-import-it-into-todoist-tRaeZRXA', access: 'export', cost: 'Free', license: 'Your own data', how: 'device' },
  loop_habits: { name: 'Loop Habit Tracker export (CSV)', by: 'Loop Habit Tracker (open source)', url: 'https://github.com/iSoron/uhabits', access: 'export', cost: 'Free', license: 'Your own data', how: 'device', note: 'Bring your streaks with you.' },
  dayone_json: { name: 'Day One journal export (JSON)', by: 'Day One', url: 'https://dayoneapp.com/', access: 'export', cost: 'Free', license: 'Your own data', how: 'device', note: 'Entries, dates, places and photos come in on the device.' },
  ftc_cooling_off: { name: 'FTC Cooling-Off Rule', by: 'Federal Trade Commission', url: 'https://consumer.ftc.gov/articles/buyers-remorse-ftcs-cooling-rule-may-help', access: 'link', cost: 'Free', license: 'Public domain', how: 'link', note: 'Three days to cancel sales of $25 or more at your home, or $130 or more at a temporary location.' },
  irs_recordkeeping: { name: 'IRS: how long to keep records', by: 'Internal Revenue Service', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records', access: 'link', cost: 'Free', license: 'Public domain', how: 'bundle', refresh: 'Yearly check', note: 'Generally 3 years; 6 if income was underreported by more than 25%; 7 for a worthless security or bad debt; employment tax records 4 years.' },
  irs_estimated: { name: 'IRS estimated tax (Form 1040-ES due dates)', by: 'Internal Revenue Service', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/estimated-taxes', access: 'link', cost: 'Free', license: 'Public domain', how: 'bundle', refresh: 'Yearly' },
});

SEY.deepen([
  // ------------------------------------------------------------------ Core
  { to: 'core.files', data: ['exif', 'irs_recordkeeping', 'google_takeout'],
    team: [{ who: 'Certified records manager', says: ['People keep everything or shred too soon. A retention date on each document ends both problems.', 'Tax records: generally 3 years, longer in the cases the IRS lists.'], changed: ['Files: a "Keep until" date filled from the document type (tax, medical, warranty, legal), and a "What can I shred?" tool.'] }],
    tools: [{ id: 'shred', name: 'What can I shred?', status: 'works', about: 'Documents past their keep-until date, with the IRS and warranty rules that set it. Nothing is deleted without your OK; Trash keeps it 30 days.', uses: ['core.files.vault', 'irs_recordkeeping'] }],
    cols: { vault: [['KeepUntil', 'date', 'Keep until', 'Filled from the document type and the IRS record-keeping rules.', 'list new']] } },
  { to: 'core.notes', data: ['markdown_files', 'enex', 'google_takeout'],
    team: [{ who: 'Knowledge management librarian', says: ['Notes die in silos. One tag list for the whole app, and notes that can link to any record, make them findable years later.', 'Plain-file export is the promise that your notes outlive any app.'], changed: ['Notes: link to any record (a person, a car, a trip), Seymour-wide tags, import from Evernote, Google Keep (Takeout) and Markdown, export to Markdown.'] }],
    tools: [{ id: 'import-notes', name: 'Bring your notes', status: 'works', about: 'Evernote .enex, Google Keep from Takeout, or a folder of Markdown files, read on your device.', uses: ['markdown_files', 'enex', 'google_takeout'] }] },
  { to: 'core.tasks', data: ['todoist_csv', 'ics'],
    team: [{ who: 'Productivity coach (Getting Things Done)', says: ['A weekly review is what keeps a task list trusted: empty the inbox, look at what is waiting on others, and scan the next two weeks.'], changed: ['Tasks: a "Waiting on" person field and a Weekly review tool.'] }],
    tools: [{ id: 'weekly-review', name: 'Weekly review', status: 'works', about: 'Inbox to sort, overdue tasks, what you are waiting on (and from whom), and the next two weeks of calendar, on one page.', uses: ['core.tasks.all', 'core.calendar.agenda', 'core.inbox.today'] }],
    cols: { all: [['WaitingOnPersonID', 'ref:People', 'Waiting on', 'Someone else has the next step.', 'new auto=core.people']] } },
  { to: 'core.lists', data: ['open_food_facts', 'todoist_csv'],
    team: [{ who: 'Grocery and household logistics planner', says: ['Shopping lists work best sorted by store aisle and filled from what is running low.'], changed: ['Lists: scan a barcode to add an item (Open Food Facts), and grocery lists fed by Pantry items marked low.'] }] },
  // ------------------------------------------------------------------ Social
  { to: 'social.friends', data: ['vcard', 'ics'],
    team: [{ who: 'Grief counselor (bereavement)', says: ['After a loss, friends show up the first week and then disappear. Check-ins at one week, one month and the first anniversary matter most.'], changed: ['A rule: when someone in your life loses a person, Seymour suggests check-ins at 1 week, 1 month and the anniversary, and adds the date to Occasions privately.'] }],
    rules: [{ when: 'A friend\'s interaction note says they lost someone (you mark it "Loss")', then: ['Suggest check-ins at 1 week, 1 month and 1 year', 'Add the anniversary to Occasions (private, never shared)'], to: ['social.friends', 'core.calendar'] }] },
  { to: 'social.dating', data: ['ftc_alerts', 'ic3_psa'],
    team: [{ who: 'Trust and safety investigator (romance scams)', says: ['Scammers move you off the dating app fast, avoid video, and ask for money, gift cards or crypto. A reverse image search often finds a stolen photo.'], changed: ['Dating: a "Check a profile" tool with the FTC warning signs and a reverse image search link.'] }],
    tools: [{ id: 'check-profile', name: 'Check a profile', status: 'works', about: 'The FTC\'s romance scam warning signs as a checklist, a reverse image search link for a profile photo, and where to report (ReportFraud.ftc.gov, IC3).', uses: ['ftc_alerts', 'ic3_psa'] }] },
  { to: 'social.gatherings', data: ['usda_food_plans'],
    team: [{ who: 'Disability inclusion consultant (events)', says: ['Ask every guest the same question: "Anything that would make it easier for you to come?" Step-free entry, a quiet room, captions or an interpreter.'], changed: ['Guests: an access needs field next to diet, shown to the host only.'] }],
    cols: { guests: [['AccessNeeds', 'text', 'Access needs', 'Step-free entry, seating, quiet room, interpreter. Seen by the host only.', 'priv new']] } },
  { to: 'social.gifts', data: ['cpsc_recalls', 'ftc_alerts'],
    team: [{ who: 'Child product safety specialist', says: ['Toy and baby product recalls are common, and secondhand gifts are where recalled items resurface.'], changed: ['Gifts for children are checked against CPSC recalls before you buy, and again if a recall comes out later.'] }],
    rules: [{ when: 'A gift idea or a given gift matches a CPSC recall', then: ['Show the recall and the remedy on the gift', 'Tell the giver, never the recipient\'s family automatically'], to: ['social.gifts', 'finances.shopping'] }] },
  // ------------------------------------------------------------------ Personal
  { to: 'personal.habits', data: ['loop_habits', 'activity_guidelines'],
    team: [{ who: 'Behavioral scientist (habit formation)', says: ['Habits stick when tied to a cue you already have ("after coffee") and kept tiny at first; missing once does not break a habit, missing twice starts a new one.'], changed: ['Habits: an "after I..." cue field, a "never miss twice" nudge instead of streak shaming, and Loop Habit Tracker import.'] }],
    tools: [{ id: 'import-habits', name: 'Bring your habits', status: 'works', about: 'Loop Habit Tracker CSV export, with its history.', uses: ['loop_habits'] }] },
  { to: 'personal.journal', data: ['dayone_json', 'markdown_files'],
    team: [{ who: 'Expressive writing researcher', says: ['Short, regular writing about what matters helps; prompts beat a blank page.'], changed: ['Journal: Day One import, gentle prompts that rotate, and "on this day" entries on Today if you want them.'] }] },
  { to: 'personal.goals', data: ['activity_guidelines', 'irs_limits'],
    team: [{ who: 'Certified financial planner and health coach (goals)', says: ['A goal needs a number, a date and the next action. Many goals have a known yardstick: 150 minutes of activity a week, the yearly IRA limit.'], changed: ['Goals offers the official yardstick when one exists (activity guidelines, IRS contribution limits) as the target.'] }] },
  // ------------------------------------------------------------------ Technology and home
  { to: 'technology.digitallife', data: ['google_takeout', 'meta_dyi', 'apple_privacy', 'broker_list'],
    team: [{ who: 'Digital archivist', says: ['Download a copy of your accounts once a year; services close and accounts get locked.'], changed: ['Digital life: a yearly "export your accounts" task with links to Google Takeout, Meta and Apple, and a place to note where each export is kept.'] }] },
  { to: 'home.mail', data: ['informed_delivery', 'usps_movers', 'dmachoice', 'optoutprescreen'],
    team: [{ who: 'Postal inspector (mail theft)', says: ['Informed Delivery shows what should arrive today, so missing checks or cards are noticed the same day.'], changed: ['Mail: links to Informed Delivery and the official change-of-address page (look-alike sites charge more), and a junk-mail opt-out checklist.'] }],
    tools: [{ id: 'less-mail', name: 'Less junk mail', status: 'works', about: 'Stop prescreened credit offers (OptOutPrescreen, free), catalogs (DMAchoice) and each sender you list.', uses: ['optoutprescreen', 'dmachoice'] }] },
  { to: 'family.household', data: ['usda_food_plans', 'irs_limits'],
    team: [{ who: 'Family economist', says: ['The USDA monthly food plans are the best free yardstick for a family grocery budget by ages.'], changed: ['Household: your grocery spending next to the USDA thrifty, low-cost and moderate plans for your household.'] }] },
  // ------------------------------------------------------------------ Health access
  { to: 'health.access', data: ['medicare_suppliers', 'at_programs', 'ada_network', 'openfda'],
    team: [{ who: 'Assistive technology professional (RESNA ATP)', says: ['Every state has an AT Act program that lends devices to try before buying and runs reuse programs.', 'Device recalls (wheelchairs, CPAP, hearing aids) need to reach the person who uses the device.'], changed: ['Access: state AT program and ADA Network links, Medicare supplier search for equipment, and FDA device recalls checked against your equipment.'] }],
    rules: [{ when: 'An FDA device recall matches equipment you listed', then: ['Show the recall and the fix on the equipment', 'Add a task to call the supplier'], to: ['health.access', 'core.tasks'] }] },
  // ------------------------------------------------------------------ Business
  { to: 'business.clients', data: ['sba_links'],
    team: [{ who: 'Privacy officer (client data)', says: ['Collect only what you need from clients. A tax ID for a 1099 is the client\'s to keep; store its last four for matching.'], changed: ['Clients: tax ID kept as last four only, and an export of everything held about a client if they ask.'] }],
    cols: { clients: [['TaxIdLast4', 'last4', 'Tax ID (last 4)', 'For matching 1099s. Never the full number.', 'adv new']] } },
  { to: 'business.invoices', data: ['irs_estimated'],
    team: [{ who: 'CPA for the self-employed', says: ['Set aside part of every payment for taxes and pay estimated tax four times a year; the penalty sneaks up on new freelancers.'], changed: ['A rule: each invoice payment suggests a tax set-aside and the next estimated tax due date.'] }],
    rules: [{ when: 'An invoice is paid', then: ['Suggest moving a set-aside percent to savings', 'Show the next estimated tax due date'], to: ['business.invoices', 'finances.taxes'] }] },
  { to: 'business.inventory', data: ['upc_lookup', 'cpsc_recalls'],
    team: [{ who: 'Resale and marketplace compliance specialist', says: ['Selling a recalled product is illegal even secondhand. Check before you list.'], changed: ['Inventory: items checked against CPSC recalls before they are listed for sale.'] }] },
  // ------------------------------------------------------------------ Legal
  { to: 'legal.contracts', data: ['ftc_cooling_off', 'ftc_alerts'],
    team: [{ who: 'Consumer protection attorney', says: ['Many people don\'t know about the FTC Cooling-Off Rule: three days to cancel a sale of $25 or more made at home, or $130 or more at a temporary location.'], changed: ['Contracts: a "Can I cancel?" tool with the Cooling-Off Rule and the cancel-by date filled from where and when you signed.'] }],
    tools: [{ id: 'can-cancel', name: 'Can I cancel?', status: 'works', about: 'For a contract signed at home or at a temporary location, the FTC three-day cancel-by date; for subscriptions, the cancel steps and date.', uses: ['legal.contracts.contracts', 'ftc_cooling_off'] }] },
  { to: 'legal.estate', team: [{ who: 'Elder law and estate planning attorney', says: ['When a child turns 18, parents lose access to their medical and school records. A health care proxy and HIPAA release fix that before college.'], changed: ['A rule: a child turning 18 prompts the young adult\'s own health care proxy, HIPAA release and power of attorney.'] }],
    rules: [{ when: 'A child in Family turns 18 within 60 days', then: ['Suggest a health care proxy, HIPAA release and durable power of attorney for them (their choice)', 'Link the state forms and free legal help'], to: ['legal.estate', 'family.parenting'] }] },
  { to: 'legal.immigration', data: ['uscis_links', 'visa_bulletin'],
    team: [{ who: 'Immigration attorney', says: ['A 10-year green card is renewed with Form I-90 within 6 months before it expires; let a document lapse and travel and work get hard.'], changed: ['A rule: a green card or travel document expiring within 6 months adds a renewal task with the official USCIS link.'] }],
    rules: [{ when: 'A green card, visa or travel document expires within 6 months', then: ['Add a renewal task with the official USCIS form link', 'Warn before booking travel past the date'], to: ['legal.immigration', 'core.tasks'] }] },
  // ------------------------------------------------------------------ Safety
  { to: 'safety.preparedness', team: [{ who: 'Fire marshal (NFPA)', says: ['Test smoke alarms monthly and replace each alarm 10 years after it was made.'], changed: ['Alarms: a made-on date and a replace-by date 10 years later; a monthly test reminder.'] }],
    rules: [{ when: 'A smoke alarm\'s made-on date is 10 years old', then: ['Add a task to replace it', 'Link the NFPA guidance'], to: ['safety.preparedness', 'home.upkeep'] }],
    cols: { alarms: [['MadeOn', 'month', 'Made on', 'Printed on the back of the alarm.', 'new'], ['ReplaceBy', 'calc', 'Replace by', '10 years after it was made (smoke alarms).', 'list new']] } },
  { to: 'safety.neighborhood', data: ['fbi_cde', 'fema_nri'],
    team: [{ who: 'Crime prevention through environmental design (CPTED) specialist', says: ['Lighting, sight lines and locks matter more than cameras. Crime data by area is noisy; trends beat single incidents.'], changed: ['Neighborhood: a home security walk-through checklist, and area trends from FBI data instead of incident maps.'] }] },
  { to: 'safety.scams', team: [{ who: 'Certified fraud examiner', says: ['After identity theft, freeze credit at all three bureaus and also ChexSystems; report at IdentityTheft.gov for a recovery plan.'], changed: ['Scam recovery: a step list from IdentityTheft.gov, with the freezes tracked in Finances > Debt > Freezes.'] }] },
  // ------------------------------------------------------------------ Hobbies
  { to: 'hobbies.photography', data: ['exif'],
    team: [{ who: 'Photo archivist', says: ['Keep three copies on two kinds of storage, one off site. Keep location in your own archive, but strip it before sharing.'], changed: ['Photography: a "strip location before sharing" tool that runs on the device, and a backup check.'] }],
    tools: [{ id: 'strip-gps', name: 'Remove location before sharing', status: 'works', about: 'Makes a copy of a photo without its GPS and camera details, on your device.', uses: ['exif'] }] },
  { to: 'hobbies.crafts', data: ['cpsc_recalls'],
    team: [{ who: 'Makerspace safety officer', says: ['Power tools and heat tools get recalled; register them and check.'], changed: ['Crafts: tools in your stash are checked against CPSC recalls.'] }] },
  { to: 'hobbies.collections', team: [{ who: 'Certified personal property appraiser (USPAP)', says: ['Home policies often cap jewelry, art and collectibles at a low special limit. Valuable items need an appraisal and their own coverage.'], changed: ['A rule: an item valued above your policy\'s special limit suggests scheduling it on insurance, with the appraisal attached.'] }],
    rules: [{ when: 'A collectible\'s value goes above the special limit on your home or renters policy', then: ['Suggest scheduling it on the policy', 'Attach the appraisal from Files'], to: ['hobbies.collections', 'finances.insurance'] }] },
  // ------------------------------------------------------------------ Family
  { to: 'family.parenting', see: ['nhtsa_car_seats'], data: ['nhtsa_recalls'],
    team: [{ who: 'Pediatric dentist', says: ['First dental visit by the first birthday or within six months of the first tooth.'], changed: ['A rule: a child\'s first birthday adds a first dental visit to Health > Dental.'] },
      { who: 'Child passenger safety technician', says: ['Register every car seat for recall notices, and note its expiration date (printed on the seat).'], changed: ['Kids: car seats as things with an expires-on date, checked against NHTSA recalls.'] }],
    rules: [{ when: 'A child turns 1 and has no dental visit', then: ['Suggest a first dental visit', 'Link dental schools and free clinics'], to: ['family.parenting', 'health.dental'] }] },
]);

// Third round (same pass): modules with a single data source.
SEY.data({
  ftc_eyeglass_rule: { name: 'FTC Eyeglass Rule (updated 2024)', by: 'Federal Trade Commission', url: 'https://ftc.gov/news-events/news/press-releases/2024/06/ftc-announces-final-eyeglass-rule-implementing-updates-promote-competition-expand-consumer-choice', access: 'link', cost: 'Free', license: 'Public domain', how: 'link', note: 'Eye doctors must give you a copy of your glasses prescription after a refraction, free and without being asked, and now keep a signed confirmation that you got it.' },
  cdc_naloxone: { name: 'CDC: reverse an opioid overdose (naloxone)', by: 'Centers for Disease Control and Prevention', url: 'https://www.cdc.gov/overdose-prevention/reversing-overdose/index.html', access: 'link', cost: 'Free', license: 'Public domain', how: 'link', note: 'Naloxone nasal spray is sold over the counter; anyone with opioids in the home should keep it.' },
  naic_cis: { name: 'NAIC Consumer Insurance Search (complaints and company facts)', by: 'National Association of Insurance Commissioners', url: 'https://content.naic.org/cis_consumer_information.htm', access: 'link', cost: 'Free', license: 'Links only', how: 'link', note: 'Look up an insurer\'s complaint record before you buy or renew.' },
  irs_withholding: { name: 'IRS Tax Withholding Estimator', by: 'Internal Revenue Service', url: 'https://www.irs.gov/individuals/tax-withholding-estimator', access: 'link', cost: 'Free', license: 'Public domain', how: 'link', note: 'Check withholding after a new job, marriage, a child or a big raise.' },
});
SEY.deepen([
  { to: 'health.vision', data: ['ftc_eyeglass_rule'],
    team: [{ who: 'Optometrist and consumer advocate', says: ['Your glasses prescription is yours: the FTC Eyeglass Rule (updated 2024) requires a free copy after every refraction, without asking, so you can buy glasses anywhere.'], changed: ['Vision: a "Got my copy" check on each exam, the prescription saved to Files, and an expiry reminder before the next exam.'] }],
    cols: { exams: [['RxCopyReceived', 'bool', 'Got my prescription copy', 'Yours by law after a glasses exam (FTC Eyeglass Rule).', 'new']] },
    rules: [{ when: 'An eye exam is logged without a prescription copy', then: ['Remind you the copy is yours by law', 'Offer to scan it into Files'], to: ['health.vision', 'core.files'] }] },
  { to: 'health.recovery', data: ['cdc_naloxone', 'standard_drinks'],
    team: [{ who: 'Addiction medicine physician', says: ['Keep naloxone where opioids are, including prescribed ones; it is sold over the counter. Relapse is part of recovery for many people, so the app should never shame a reset.'], changed: ['Recovery: day counts that restart without judgment, and a naloxone reminder.'] }] },
  { to: 'health.medicines', data: ['cdc_naloxone'],
    rules: [{ when: 'An opioid is added to your medicines', then: ['Suggest keeping naloxone at home (over the counter) and noting where it is', 'Link the CDC how-to'], to: ['health.medicines', 'safety.preparedness'] }] },
  { to: 'finances.insurance', data: ['naic_cis'],
    team: [{ who: 'Independent insurance agent and consumer advocate', says: ['Shop when a renewal jumps, and check the company\'s complaint record first; price alone hides claim service.'], changed: ['Insurance: a renewal jump of 15% or more suggests comparing quotes, with the NAIC complaint lookup.'] }],
    rules: [{ when: 'A policy renews 15% or more above last year', then: ['Suggest comparing quotes before the renewal date', 'Link the NAIC complaint lookup for each company'], to: ['finances.insurance', 'core.tasks'] }] },
  { to: 'finances.income', data: ['irs_withholding'],
    team: [{ who: 'Payroll specialist (CPP)', says: ['Withholding drifts after life changes; the IRS estimator takes ten minutes and prevents a surprise bill.'], changed: ['A rule: a new job, marriage or child prompts a withholding check with the IRS estimator.'] }],
    rules: [{ when: 'A new job, marriage or child is recorded', then: ['Suggest checking withholding with the IRS estimator', 'Add a task to update the W-4 if needed'], to: ['finances.income', 'finances.taxes'] }] },
  { to: 'personal.memories', data: ['google_takeout', 'meta_dyi', 'exif'],
    team: [{ who: 'Oral historian', says: ['Record the stories of older relatives now; good questions ("What was your first job?") get stories that photos alone don\'t.'], changed: ['Memories: story prompts to ask a relative, recordings and transcripts kept with the person, and photos brought in from Google and Meta exports.'] }] },
]);

// Fourth round: modules where no expert finding named the module itself.
SEY.data({
  fincen_boi: { name: 'FinCEN beneficial ownership (BOI) reporting', by: 'Financial Crimes Enforcement Network', url: 'https://www.fincen.gov/boi', access: 'link', cost: 'Free', license: 'Public domain', how: 'link', note: 'Since FinCEN\'s March 2025 interim final rule, companies created in the United States and their U.S. owners do not file BOI reports. Seymour links to the page and does not ask for owner details.' },
});
SEY.deepen([
  { to: 'core.people', data: ['vcard'],
    team: [{ who: 'Privacy engineer (other people\'s data)', says: ['Most of what Seymour holds is about other people who never agreed to it. Keep it on the device, never send it to a service, and make it easy to delete a person everywhere at once.'], changed: ['People: "Forget this person" removes them from every module (to Trash, with Undo), and no person data ever goes to the relay or an AI without you choosing it.'] }],
    tools: [{ id: 'forget', name: 'Forget this person', status: 'works', about: 'Every place a person appears (gifts, dates, care logs, notes), shown first, then moved to Trash together.', uses: ['core.people.people'] }] },
  { to: 'finances.debt', see: ['annualcreditreport', 'cfpb_debt_collection'],
    team: [{ who: 'Nonprofit credit counselor (NFCC)', says: ['Free credit reports are available weekly from all three bureaus at AnnualCreditReport.com. Look for accounts you don\'t recognize, and dispute errors in writing.', 'A collector must send a validation notice; ask for it before paying.'], changed: ['Debt: a monthly report check rotating through the three bureaus, and a "Validate this debt" letter from the CFPB template for collections.'] }] },
  { to: 'core.things', data: ['cpsc_recalls', 'nhtsa_recalls', 'manualslib'],
    team: [{ who: 'Insurance claims adjuster (home inventory)', says: ['After a fire or theft, people can\'t remember what they owned. A room-by-room list with photos, serial numbers and receipts speeds a claim.'], changed: ['Things: a room-by-room walk-through that adds photos and serial numbers, and an inventory report for your insurer.'] }] },
  { to: 'core.calendar', data: ['hebcal', 'ics'],
    team: [{ who: 'Calendar systems engineer', says: ['Store times in UTC with the IANA time zone of the place, or recurring events drift at daylight saving changes and on trips.'], changed: ['Calendar: every event keeps its own time zone, and trips show times in the place you will be.'] }] },
  { to: 'business.operations', data: ['fincen_boi', 'sba_links'],
    team: [{ who: 'Small business attorney', says: ['Most single-owner businesses miss an annual report or a license renewal, not a big filing. The state annual report date is the one that dissolves a company if missed.'], changed: ['Operations: annual report and license renewal dates with the state\'s own link; beneficial ownership is noted as not required for U.S. companies since March 2025.'] }] },
  { to: 'core.places', data: ['census_geocoder'],
    team: [{ who: 'Location privacy researcher', says: ['Exact home coordinates are the most sensitive location data. Services need only a rounded location.'], changed: ['Places: your home is stored exactly on the device only; every outside lookup gets a location rounded to about a mile.'] }] },
  { to: 'career.profile', data: ['json_resume', 'linkedin_export'],
    team: [{ who: 'Career coach (certified résumé writer)', says: ['Keep one master list of everything you did, with numbers, and tailor from it; never start a résumé from a blank page.'], changed: ['Profile is the master list that the résumé builder, cover letters and applications draw from.'] }] },
  { to: 'core.inbox', data: ['feed_discovery', 'opml'],
    team: [{ who: 'Information overload researcher', says: ['A feed reader fails when it becomes a second to-do list. Group, summarize and let old items expire.'], changed: ['Inbox: unread items older than 30 days fold into a "you missed" digest instead of piling up.'] }] },
  { to: 'core.organizations', data: ['irs_eo', 'gleif', 'sec_edgar'],
    team: [{ who: 'Due diligence analyst', says: ['Before you pay or donate, check that a company or charity is who it says: registration, status, filings.'], changed: ['Organizations: a "Check this organization" lookup across IRS charity status, LEI and SEC filings.'] }] },
  { to: 'health.care', see: ['no_surprises'],
    team: [{ who: 'Medical billing advocate', says: ['If you are uninsured or paying yourself, you are entitled to a Good Faith Estimate; a bill $400 or more above it can be disputed (No Surprises Act).'], changed: ['Bills: the Good Faith Estimate saved with the appointment, and a dispute task when the bill is $400 or more above it.'] }],
    rules: [{ when: 'A self-pay medical bill is $400 or more above its Good Faith Estimate', then: ['Add a dispute task with the deadline', 'Link the No Surprises Act help page'], to: ['health.care', 'core.tasks'] }] },
]);

// Security additions from the second pass (a domestic violence technology-safety advocate and the
// security team); the plans doc's threat table lists the same items.
SEY.app.security.push(
  'Hide from menu per module, a quick-exit gesture to Today, lock-screen reminders without private details, and no "last opened" history (for people whose device may be checked by someone else).',
  'The sync passphrase can\'t be recovered by design: setup makes a recovery kit the person keeps (printed or in their own password manager); Seymour never stores it.',
  'AI connectors get only the records the person picks; sensitive modules are never offered.',
  'A weekly GitHub Action checks every data source link, and the license check runs on every design change; a failing source turns off and Connections says why.'
);

// Fifth round: sources that already exist elsewhere in Seymour, connected to the modules whose experts
// asked for them (no new sign-ups, no new cost).
SEY.deepen([
  { to: 'finances.expenses', data: ['ofx_files', 'simplefin', 'green_button', 'eia'] },
  { to: 'finances.debt', data: ['treasury_rates', 'fdic_bankfind', 'ncua_list', 'ofx_files'] },
  { to: 'finances.investments', data: ['sec_edgar', 'treasury_rates', 'gleif'] },
  { to: 'finances.taxes', data: ['irs_estimated', 'irs_recordkeeping', 'irs_withholding', 'irs_eo'] },
  { to: 'finances.insurance', data: ['fema_nfhl', 'fema_nri'] },
  { to: 'finances.income', data: ['bls_oews', 'pay_transparency'] },
  { to: 'home.wardrobe', data: ['cpsc_recalls', 'upc_lookup'] },
  { to: 'legal.estate', data: ['irs_eo', 'everyorg', 'state_court_links'] },
  { to: 'health.dental', data: ['medlineplus'] },
  { to: 'health.vision', data: ['medlineplus', 'openfda'] },
  { to: 'health.reproductive', data: ['rxnorm', 'dailymed'] },
  { to: 'career.work', data: ['onet_ws', 'pay_transparency', 'c1s'] },
  { to: 'business.clients', data: ['gleif', 'sec_edgar'] },
  { to: 'government.benefits', data: ['findhelp', 'healthcare_gov', 'snap_retailers', 'hud_fmr'] },
  { to: 'government.service', data: ['usagov_benefits'] },
]);

SEY.deepen([
  { to: 'core.tasks', team: [{ who: 'Service designer (USAGov life experiences) and financial social worker', says: ['Big moments (a move, a baby, a job loss, a death) touch a dozen agencies and accounts at once, and people miss steps because each lives somewhere else. One checklist that spans them, with only official links, prevents the costly misses.'], changed: ['Tasks: "Something big is happening" turns one choice into tasks in the right modules, offers to turn on any that are off, and links only official pages (specs/lifeevents.js).'] }],
    tools: [{ id: 'life-event', name: 'Something big is happening', status: 'works', about: 'Pick a life event (moving, a new child, losing a job, marriage, a death, retiring, caregiving, buying a home, and every other one on the life checklist). Seymour lists the steps across your modules with official links, and adds them as tasks if you want.', uses: ['core.tasks.all'] }] },
]);
