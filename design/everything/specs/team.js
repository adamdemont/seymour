// The experts who sit on every group's team, and the app-wide rules they set before any group
// started. Each group file adds what these same experts found for that group.
SEY.allTeam([
  { who: 'UX researcher and information architect', on: 'all', says: [
    'Enter a fact once. A job, a school, a doctor or a dog is one record that every module can point to; no module keeps its own copy.',
    'Every tab answers one plain question ("Where have I worked?"), shows the 4 to 6 columns people scan, and keeps the rest under "More details".',
    'Import before typing: every module offers the free export it can read (LinkedIn, bank files, Goodreads, vCard, calendar files, CSV) before an empty form.',
    'Every record shows "Linked" (what else in Seymour points to it) and "See more" (free help, reference and live data about it).',
    'Today is the one place that gathers what needs attention: deadlines, renewals, new matches, recalls, weather that changes plans.'] },
  { who: 'Accessibility specialist (WCAG 2.2 AA)', on: 'all', says: [
    'Every board and drag action has a "Move to" menu; every chart has a table beside it; no meaning carried by color alone.',
    'Targets at least 24 by 24 pixels, visible focus, forms with real labels and error text tied to the field.',
    'No time limits unless the person sets them (practice timers, quizzes); motion respects "reduce motion".',
    'Printed and saved files (résumés, letters, reports) are real text with headings, never pictures of text.'] },
  { who: 'Application security engineer and privacy engineer', on: 'all', says: [
    'Data stays on the device by default; sync is end-to-end encrypted; Seymour\'s servers never see a library.',
    'Sensitive tabs (health, money, documents, legal) sit behind App lock and are always in encrypted backups.',
    'Never store secrets: no passwords, full Social Security, account, card, license or ID numbers. Last four only, always.',
    'Lookups send the least possible: a search word or a ZIP code, never a name or a record. Every outside host is listed in Privacy.',
    'Keys for paid or limited APIs live as Worker secrets, never in the app; the relay strips anything personal before calling out.'] },
  { who: 'Data and API integration engineer', on: 'all', says: [
    'Prefer, in order: data bundled with the app (static files), free no-key APIs called from the device, free-key APIs through the relay with an edge cache, scheduled GitHub Actions that turn big public files into small static ones. Paid APIs only for Premium.',
    'Every source has a refresh rhythm written down and a "last checked" date shown to the person.',
    'Rate limits are respected with caching per key (for example, one ZIP code\'s forecast is shared by everyone for 15 minutes).',
    'A source that is down never breaks a screen: show the last good copy and say how old it is.'] },
  { who: 'Open-data licensing specialist', on: 'all', says: [
    'Public domain (US federal) data is used freely; CC BY data shows its credit line wherever it appears; share-alike (ODbL, CC BY-SA) data stays in its own files and is never mixed into Seymour\'s own lists.',
    '"Non-commercial only" sources are not used once Seymour has paid plans, unless the provider grants permission.',
    'Every source is recorded with its license, credit line and terms link (the Sources page in Help).'] },
  { who: 'Product and monetization strategist', on: 'all', says: [
    'Everything that keeps a person\'s own records is free forever. Premium pays only for things that cost Seymour money to run (cloud alerts, AI, paid data).',
    'Affiliate links only when the free option is shown first and the link is labeled "Seymour may earn a commission" next to it (FTC Endorsement Guides, 16 CFR Part 255).',
    'No ads, no selling data, no paid placement in lists of programs, jobs or products.'] },
  { who: 'Plain-language writer', on: 'all', says: [
    'Tab names are clear nouns a stranger understands; no jargon without a one-line explanation.',
    'Help text says what to type and why it helps, in one sentence, at about an 8th-grade reading level.'] },
  { who: 'Social services navigator', on: 'all', says: [
    'Every module\'s "See more" starts with free help: public programs, nonprofits, hotlines and library services that fit that topic.',
    'Programs show who qualifies in plain words, how to apply, and a "Track this" button that keeps the application and renewal dates in Finances > Free Stuff > Benefits.',
    'Nothing in Seymour asks someone to prove they are poor; help is shown to everyone.'] },
  { who: 'Expert developers (front end, data, platform)', on: 'all', says: [
    'One records engine draws every tab from its column list (types, labels, autofill), so new tables cost a spec, not a screen.',
    'Links between modules are real references (RecordLinks plus ID columns), so "Linked" and the rules below can follow them.',
    'Rules ("when this, Seymour does that") run on the device after each save and on opening Today; none needs a server.',
    'Generators (résumés, letters, reports) work on the device from templates; Premium AI only rewrites what the templates produce.'] },
]);
