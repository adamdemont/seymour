// One home for every list (layout pass, December 20; Adam: "It's confusing when the same tabs
// appear in multiple places with no indication as to why or whether or not they carry the same
// data"). Two rules, checked by app/modules/one-home.test.js:
//
// 1. A list lives in one module. A tab that showed exactly another module's list is gone from the
//    strip while that module is on (HOMES); its address opens the home instead, so old links work.
//    Its rows and forms are unchanged: only where you find them moved.
// 2. A tab that shows part of another module's list (your current job, out of all your jobs; the
//    gear in Photography, out of everything you own) says so in one line under the tabs, with a
//    link to the whole list (SHARED); the home tab names the modules that show parts of it.
//
// Keys are "<section>/<tab id>", the tab's address without the leading slash (the first tab's
// address is its module's own, but its key still names the tab). Homes are real addresses.

/** Whether a module is on; the app passes app/sections-on.js isOn (kept out of here so tests can load this file). @typedef {(section: string) => boolean} IsOn */
const ALL = () => true;

/**
 * Tabs that repeated another module's whole list, by the home that keeps it.
 * @type {Record<string, string>}
 */
export const HOMES = {
  // Career: Profile was Résumés' experience, skills and certifications again (the same rows).
  'profile/experience': '/resume',
  'profile/skills': '/resume/skills',
  'profile/certifications': '/resume/certifications',
  // Health: Medicines listed Care's medicines and conditions again (the same rows). Care keeps them, with
  // its lookups, refills and Took it; Medicines is now part of Care, for doses, vaccines and pharmacies.
  'medicines/medicines': '/medical',
  'medicines/conditions': '/medical/conditions',
  // Government: Politics' Rights were Laws' Your rights.
  'politics/rights': '/laws/rights',
  // Technology: Security and privacy's Accounts were Devices' Accounts (which check breaches and passwords).
  'security/accounts': '/devices/accounts',
  // Links to another module's tab that a second module also linked to.
  'knowledge/textbooks': '/courses/textbooks',
  'notebook/highlights': '/saved/notes',
};

/**
 * part: the tab shows some of the home's rows (it narrows them, or adds its own beside them).
 * same: the very same rows, shown for another job (Digital legacy reads your accounts for your estate).
 * from: a summary built from the home's rows.
 * @typedef {{ home: string, how: 'part' | 'same' | 'from' }} Shared
 */

/** @type {Record<string, Shared>} */
export const SHARED = {
  'work/job': { home: '/resume', how: 'part' },
  'goals/money': { home: '/investments/goals', how: 'from' },
  'work/wins': { home: '/resume/achievements', how: 'part' },
  'work/oneonones': { home: '/notebook', how: 'part' },
  'profile/licenses': { home: '/resume/certifications', how: 'part' },
  'profile/contact': { home: '/contacts', how: 'part' },
  'estate/digital': { home: '/devices/accounts', how: 'same' },
  'digitallife/social': { home: '/devices/accounts', how: 'part' },
  'organizations/contacts': { home: '/network/log', how: 'from' },
  'jobs/organizations': { home: '/organizations', how: 'part' },
  'giving/charities': { home: '/organizations', how: 'part' },
  'moving/notify': { home: '/organizations', how: 'from' },
  'retirement/retirement': { home: '/budget/accounts', how: 'part' },
  'retirement/readiness': { home: '/budget/accounts', how: 'from' },
  'retirement/ssa': { home: '/income', how: 'part' },
  'retirement/pensions': { home: '/income', how: 'part' },
  'operations/insurance': { home: '/insurance', how: 'part' },
  'invoices/expenses': { home: '/budget/tx', how: 'part' },
  'photography/gear': { home: '/belongings', how: 'part' },
  'outdoors/gear': { home: '/belongings', how: 'part' },
  'wardrobe/closet': { home: '/belongings', how: 'part' },
  'preparedness/alarms': { home: '/belongings', how: 'part' },
  'vision/aids': { home: '/belongings', how: 'part' },
  'access/equipment': { home: '/belongings', how: 'part' },
  'preparedness/kits': { home: '/groceries/pantry', how: 'part' },
  'preparedness/prepare': { home: '/groceries/pantry', how: 'part' },
  'dental/doctors': { home: '/medical/doctors', how: 'part' },
  'dental/appointments': { home: '/medical/appointments', how: 'part' },
  'mental/doctors': { home: '/medical/doctors', how: 'part' },
  'mental/appointments': { home: '/medical/appointments', how: 'part' },
  'mental/conditions': { home: '/medical/conditions', how: 'part' },
  'parenting/checkups': { home: '/medical/appointments', how: 'part' },
  'vision/exams': { home: '/medical/appointments', how: 'part' },
  'reproductive/screenings': { home: '/medical/appointments', how: 'part' },
  'reproductive/contraception': { home: '/medical', how: 'part' },
  'recovery/meetings': { home: '/locals/groups', how: 'part' },
  'recovery/days': { home: '/habits', how: 'part' },
  'moving/movers': { home: '/locals', how: 'part' },
  'outdoors/plans': { home: '/trips', how: 'part' },
  'operations/dates': { home: '/events', how: 'part' },
  'caregiving/schedule': { home: '/events', how: 'part' },
  'photography/shoots': { home: '/events', how: 'part' },
  'friends/plans': { home: '/events', how: 'part' },
  'politics/debates': { home: '/events', how: 'part' },
  'gatherings/events': { home: '/events', how: 'part' },
  'benefits/papers': { home: '/tasks', how: 'part' },
  'access/requests': { home: '/tasks', how: 'part' },
  'scams/recovery': { home: '/tasks', how: 'part' },
  'neighborhood/checklist': { home: '/tasks', how: 'part' },
  'gatherings/timeline': { home: '/tasks', how: 'part' },
  'parenting/kids': { home: '/contacts', how: 'part' },
  'caregiving/recipients': { home: '/contacts', how: 'part' },
  'friends/circles': { home: '/contacts/friends', how: 'part' },
  'network/people': { home: '/contacts/work', how: 'part' },
  'network/recruiters': { home: '/contacts/work', how: 'part' },
  'household/members': { home: '/familytree', how: 'from' },
  'memories/stories': { home: '/files', how: 'part' },
  'photography/spots': { home: '/places', how: 'part' },
  'parenting/activities': { home: '/schools', how: 'part' },
};

/** The section an address is in: "/resume/skills" is Résumés'. @param {string} path */
export const sectionOf = (path) => path.split(/[/?#]/)[1] ?? '';

/** Where a tab's list lives now, while its home module is on; null keeps the tab. @param {string} section @param {string} tab @param {IsOn} [isOn] */
export function homeOf(section, tab, isOn = ALL) {
  const to = HOMES[`${section}/${tab}`];
  return to && isOn(sectionOf(to)) ? to : null;
}

/** The tabs a module shows: its own, less the ones whose list lives in another module. @template {{ id: string }} T @param {string} section @param {T[]} tabs @param {IsOn} [isOn] */
export const shownTabs = (section, tabs, isOn = ALL) => tabs.filter((x) => !homeOf(section, x.id, isOn));

/** What a tab shares with another module's list, if that module is on. @param {string} section @param {string} tab @param {IsOn} [isOn] */
export function sharedOf(section, tab, isOn = ALL) {
  const s = SHARED[`${section}/${tab}`];
  return s && isOn(sectionOf(s.home)) ? s : null;
}

/**
 * The modules that show part of this tab's list, by section, A to Z by address; only those that are on.
 * A home tab is the module's first when its address is the module's own ("/belongings").
 * @param {string} section @param {string} tab @param {boolean} first @param {IsOn} [isOn]
 */
export function partsOf(section, tab, first, isOn = ALL) {
  const here = new Set([`/${section}/${tab}`, ...(first ? [`/${section}`] : [])]);
  const out = new Set();
  for (const [key, s] of Object.entries(SHARED)) {
    const from = key.split('/')[0];
    if (here.has(s.home.split('?')[0]) && from !== section && isOn(from)) out.add(from);
  }
  return [...out];
}
