// LIFE EVENTS (second pass, from a USAGov "life experiences" service designer and a financial
// social worker): big moments touch many modules at once, and people miss steps because each agency
// and account lives in a different place. Core > Tasks > "Something big is happening" turns one
// choice into tasks in the right modules, offers to turn on any module that is off, and links only
// official pages. Every life event on the checklist (coverage.js LIFE) works; the ones below have
// steps written by that event's experts, each with official links only.
SEY.lifeEvents = [
  { id: 'moving', name: 'Moving', steps: [
    ['Change your address with USPS (the official site; look-alikes charge more)', 'home.mail', 'https://moversguide.usps.com/'],
    ['See every agency to tell about a new address', 'home.moving', 'https://www.usa.gov/change-address'],
    ['Update your voter registration', 'government.elections', 'https://vote.gov/'],
    ['Driver\'s license and car registration in a new state (each state sets its own deadline)', 'legal.documents', 'https://www.usa.gov/state-motor-vehicle-services'],
    ['Tell the IRS (Form 8822)', 'finances.taxes', 'https://www.irs.gov/forms-pubs/about-form-8822'],
    ['Move or start utilities and internet', 'home.utilities', ''],
    ['Update renters or home and auto insurance', 'finances.insurance', ''],
    ['Update your address at banks and cards', 'finances.banking', ''],
  ] },
  { id: 'child', name: 'A new child', steps: [
    ['Add the child to your health plan (usually within 30 days for job-based plans, 60 days on the Marketplace)', 'finances.insurance', 'https://www.healthcare.gov/coverage-outside-open-enrollment/special-enrollment-period/'],
    ['Get a Social Security number (usually requested at the hospital)', 'legal.documents', 'https://www.ssa.gov/number-card'],
    ['Check your tax withholding', 'finances.income', 'https://www.irs.gov/individuals/tax-withholding-estimator'],
    ['Name a guardian and update beneficiaries', 'legal.estate', ''],
    ['Choose a pediatrician and book the first checkups', 'family.parenting', ''],
  ] },
  { id: 'jobloss', name: 'Losing a job', steps: [
    ['Apply for unemployment in your state right away', 'government.benefits', 'https://www.usa.gov/unemployment-benefits'],
    ['Keep health coverage: COBRA or a Marketplace plan (60 days to enroll after losing coverage)', 'finances.insurance', 'https://www.healthcare.gov/coverage-outside-open-enrollment/special-enrollment-period/'],
    ['Decide what to do with your 401(k): leave it, roll it over, never cash out in a hurry', 'finances.retirement', ''],
    ['Trim the budget and pause subscriptions', 'finances.expenses', ''],
    ['Update your profile and start the search', 'career.jobs', ''],
  ] },
  { id: 'marriage', name: 'Getting married', steps: [
    ['Changing your name: Social Security first, then license and passport', 'legal.documents', 'https://www.usa.gov/name-change'],
    ['Add your spouse to your health plan (special enrollment window)', 'finances.insurance', 'https://www.healthcare.gov/coverage-outside-open-enrollment/special-enrollment-period/'],
    ['Check your tax withholding', 'finances.income', 'https://www.irs.gov/individuals/tax-withholding-estimator'],
    ['Update beneficiaries and your will', 'legal.estate', ''],
    ['Decide how you will share money and accounts', 'finances.banking', ''],
  ] },
  { id: 'death', name: 'A death in the family', steps: [
    ['See which agencies to notify', 'legal.estate', 'https://www.usa.gov/report-a-death'],
    ['Ask about Social Security survivors benefits', 'government.benefits', 'https://www.ssa.gov/benefits/survivors/'],
    ['Order several certified death certificates', 'legal.documents', ''],
    ['Cancel or memorialize accounts and subscriptions', 'technology.digitallife', ''],
    ['Keep their stories and photos together', 'personal.memories', ''],
    ['Let friends check in with you', 'social.friends', ''],
  ] },
  { id: 'retiring', name: 'Retiring', steps: [
    ['Choose when to start Social Security', 'finances.retirement', 'https://www.ssa.gov/benefits/retirement/'],
    ['Sign up for Medicare in the 7 months around your 65th birthday', 'health.care', 'https://www.medicare.gov/basics/get-started-with-medicare/sign-up/when-does-medicare-coverage-start'],
    ['Plan withdrawals and required minimum distributions', 'finances.retirement', ''],
    ['Review insurance you no longer need, and coverage you will', 'finances.insurance', ''],
  ] },
  { id: 'caregiver', name: 'Becoming a caregiver', steps: [
    ['Find local help (Eldercare Locator)', 'family.caregiving', 'https://eldercare.acl.gov/'],
    ['Job-protected leave (FMLA)', 'career.work', 'https://www.dol.gov/agencies/whd/fmla'],
    ['Power of attorney and a HIPAA release, signed while they can', 'legal.estate', ''],
    ['One medicine list for every doctor', 'health.medicines', ''],
  ] },
  { id: 'home', name: 'Buying a home', steps: [
    ['Step-by-step guide from the CFPB', 'home.househunting', 'https://www.consumerfinance.gov/owning-a-home/'],
    ['Check the flood zone before you make an offer', 'home.househunting', 'https://msc.fema.gov/portal/home'],
    ['Get insurance quotes before closing', 'finances.insurance', ''],
    ['Apply for your county\'s homestead exemption if your state has one', 'home.homes', ''],
  ] },
  { id: 'college', name: 'Going to college or training', steps: [
    ['File the FAFSA (every year you want aid)', 'education.schools', 'https://studentaid.gov/'],
    ['Compare cost and results by school', 'education.schools', 'https://collegescorecard.ed.gov/'],
    ['Look for scholarships and free money', 'finances.freestuff', ''],
    ['At 18: their own health care proxy and HIPAA release, so you can help in an emergency', 'legal.estate', ''],
  ] },
  { id: 'disaster', name: 'A disaster, accident or identity theft', steps: [
    ['Apply for federal disaster help', 'safety.alerts', 'https://www.disasterassistance.gov/'],
    ['Start the insurance claim and photograph everything', 'finances.insurance', ''],
    ['If your identity was stolen: report it and get a recovery plan', 'safety.scams', 'https://www.identitytheft.gov/'],
    ['Restock your kit and update your plan', 'safety.preparedness', 'https://www.ready.gov/'],
  ] },
  { id: 'business', name: 'Starting a business or side gig', steps: [
    ['Plan, register and license your business', 'business.operations', 'https://www.sba.gov/business-guide'],
    ['Get an EIN from the IRS (free; never pay a site for it)', 'business.operations', 'https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number'],
    ['Set up estimated tax payments', 'finances.taxes', 'https://www.irs.gov/businesses/small-businesses-self-employed/estimated-taxes'],
    ['Free mentoring', 'business.clients', 'https://www.score.org/'],
  ] },
  { id: 'disability', name: 'Disability', steps: [
    ['Social Security disability benefits', 'government.benefits', 'https://www.ssa.gov/benefits/disability/'],
    ['Accommodations at work, school and in public', 'health.access', 'https://adata.org/'],
    ['Try equipment before you buy (your state AT program)', 'health.access', 'https://acl.gov/programs/assistive-technology/assistive-technology'],
    ['Job-protected leave (FMLA)', 'career.work', 'https://www.dol.gov/agencies/whd/fmla'],
  ] },
  { id: 'military', name: 'Military service', steps: [
    ['VA benefits, health care and education', 'government.service', 'https://www.va.gov/'],
    ['Translate your military experience for civilian jobs', 'career.profile', ''],
    ['Keep your DD214 and service records together', 'legal.documents', ''],
  ] },
  { id: 'immigration', name: 'Immigration', steps: [
    ['Official forms and fees (only on uscis.gov)', 'legal.immigration', 'https://www.uscis.gov/'],
    ['Check a case status', 'legal.immigration', 'https://egov.uscis.gov/'],
    ['Find real legal help and avoid scams', 'legal.immigration', 'https://www.uscis.gov/scams-fraud-and-misconduct/avoid-scams/avoid-scams-resource-center'],
    ['Keep every notice and document in one place', 'legal.documents', ''],
  ] },
  { id: 'pet', name: 'A new pet', steps: [
    ['First vet visit and vaccines', 'family.pets', ''],
    ['Register the microchip with your contact details', 'family.pets', ''],
    ['Save the ASPCA poison control number', 'family.pets', 'https://www.aspca.org/pet-care/aspca-poison-control'],
    ['Watch for pet food recalls', 'family.pets', 'https://www.fda.gov/animal-veterinary/safety-health/recalls-withdrawals'],
  ] },
  { id: 'recovery', name: 'Quitting or cutting back', steps: [
    ['Find treatment near you (free, confidential)', 'health.recovery', 'https://findtreatment.gov/'],
    ['Call or text 988 any time', 'health.mental', 'https://988lifeline.org/'],
    ['Keep naloxone if opioids are involved', 'health.medicines', 'https://www.cdc.gov/overdose-prevention/reversing-overdose/index.html'],
    ['Tell one friend you trust', 'social.friends', ''],
  ] },
];
