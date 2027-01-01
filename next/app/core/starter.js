// What a new library starts with: the ready-made lists (letters, checklists, rules, facts), and nobody's records.
// The sample family is only for looking around: it opens without a password, and nothing done there is kept.
const FLAG = 'seymour-sample';
export const isSample = () => { try { return sessionStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const setSample = (on) => { try { if (on) sessionStorage.setItem(FLAG, '1'); else sessionStorage.removeItem(FLAG); } catch { /* private window */ } };
/** /next/?family opens the made-up family at once, so a page can link to it. The word leaves the address, and only this tab changes. */
export const fromLink = (at = globalThis.location, past = globalThis.history) => { if (!at || !new URLSearchParams(at.search).has('family')) return false; setSample(true); past.replaceState(null, '', at.pathname + at.hash); return true; };
fromLink();
export const KEEP = new Set('OutsideServices DateRules Rules RuleActions TemplateFields TemplateFieldSources TemplateParts GapQuestions ImportFormats CaptureHints TaskTemplates TaskTemplateItems JournalPrompts EventDefaults Categories Species SpeciesHazards SpeciesLookAlikes SpeciesPlaces SpeciesRelations PlantSpecies PlantCompanions'.split(' '));
/** A date that moves with today is the sample family's, not a real check, so nothing ready-made carries one. */
const honest = (r) => (Object.entries(r).some(([k, v]) => /CheckedDate$/.test(k) && /^today/.test(v)) ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, /CheckedDate$/.test(k) && /^today/.test(v) ? null : v])) : r);
/** The field guide comes along, but nobody's wishes do. */
const GUIDE = /^(?:Species|PlantSpecies|PlantCompanions)/; const guide = (r) => ({ ...r, ...(r.IsWanted ? { IsWanted: false } : {}), ...(/sample copy|club card|class handout/i.test(r.SourceName ?? '') ? { SourceName: "Seymour's draft, not yet compared with a source" } : {}) });
const PARTS = { ArticleSteps: ['Articles', 'ArticleID'], LearningPathSteps: ['LearningPaths', 'LearningPathID'], ListItems: ['Lists', 'ListID'], DietRules: ['Diets', 'DietID'], ProgramDays: ['FitnessPrograms', 'FitnessProgramID'] }; const DONE = new Set(['Status', 'IsChecked', 'EntityType', 'EntityKey', 'ForPersonID', 'PersonCourseID', 'AttachmentID', 'CalendarEventID', 'Notes']);
/** Rows that name the sample family's own town, bank or habits, so they are nobody else's. */
const THEIRS = new Set('d1-fi-bedford e6-prog-fence k-sp-fix x-tt-boxes h1-cf-mine x-cd-hall x-cd-lib-eve x-cd-lib-nye x-cd-trash-ny k-ed-mom f-snd-newt-fan i-phr-nuts c1-aw-worm d1-dl-ret25 d1-dl-q4 c2-rule-u10-fair c2-rule-u10-kickoff e7-cov-3 e7-cov-4 e7-cov-8 e7-pg-shed-city j-ph-6'.split(' '));
/** Rights, forms, benefits, what to bring, who to tell, court steps, food and dive limits somebody could act on. One nobody has checked stays out of a new library. */
export const PROVEN = new Set('ImmigrationForms PassengerRights BenefitPrograms LegalHelpSites WorkComplaintRoutes TravelRules FermentGuides OutdoorLimits WhoToTellGuides ServiceRequirements LegalPathSteps PermitGuides LabTests MaterialSafety CommonClaims PlanComparePoints PrivacyPlaces'.split(' ')); const unproven = (n, r) => PROVEN.has(n) && !/^\d{4}-\d\d-\d\d/.test(r.CheckedDate ?? '');
const PRETEND = /(^|[/.@])example\.(com|org|net|edu|gov)\b|\(made up\)/i;
/** Only the rows a new library comes with. tables: the parsed table list; sample: [[table, row]]. */
export function starter(tables, sample) {
  const ref = new Set(tables.filter((t) => t.meta?.reference || t.reference).map((t) => t.name)); const own = new Set(sample.filter(([n, r]) => n === 'Rules' && (!r.IsBuiltIn || r.RuleKey?.startsWith('own-'))).map(([, r]) => r.Key));
  const first = sample.filter(([n, r]) => (ref.has(n) || KEEP.has(n) || (n === 'Templates' && r.LibraryKey)) && !(n === 'Rules' && own.has(r.Key)) && !(n === 'RuleActions' && own.has(String(r.RuleID ?? '').slice(1))));
  // Ready-made rows in lists of your own come too, unless they lean on something that is the sample family's.
  const had = new Set(first.map(([, r]) => `@${r.Key}`)); const names = new Set(first.map(([n]) => n)); const rows = [...first, ...sample.filter(([n, r]) => r.IsBuiltIn && n !== 'Templates' && n !== 'Rules' && !names.has(n) && Object.values(r).every((v) => typeof v !== 'string' || v[0] !== '@' || had.has(v)))];
  // The two sides of a ready-made issue come with it.
  const issues = new Set(rows.filter(([n]) => n === 'Issues').map(([, r]) => r.Key)); rows.push(...sample.filter(([n, r]) => n === 'IssuePoints' && issues.has(String(r.IssueID).replace(/^@/, '')) && !r.LawID));
  // So do the steps, items and rules inside a ready-made list, article or plan, without anyone's check marks or dates.
  const ready = new Set(rows.filter(([, r]) => r.IsBuiltIn).map(([n, r]) => `${n}|${r.Key}`)); for (const [n, r] of sample) if (PARTS[n] && !names.has(n) && ready.has(`${PARTS[n][0]}|${String(r[PARTS[n][1]]).replace(/^@/, '')}`)) rows.push([n, Object.fromEntries(Object.entries(r).filter(([k, v]) => !DONE.has(k) && !/^(?:today|now)/.test(v)))]);
  // Pretend companies, prices and flaws belong to the sample family only. Anything that leans on one goes too.
  const gone = new Set(rows.filter(([n, r]) => THEIRS.has(r.Key) || unproven(n, r) || r.IsTypedByMe || n !== 'TechGuideSteps' && n !== 'ScamSigns' && Object.values(r).some((v) => typeof v === 'string' && PRETEND.test(v))).map(([, r]) => `@${r.Key}`)); for (let n = -1; n !== gone.size;) { n = gone.size; for (const [, r] of rows) if (Object.entries(r).some(([k, v]) => gone.has(v) || (/ID$/.test(k) && gone.has(`@${v}`)))) gone.add(`@${r.Key}`); } const real = rows.filter(([, r]) => !gone.has(`@${r.Key}`)).map(([n, r]) => (n === 'TechGuideSteps' && Object.values(r).some((v) => PRETEND.test(v)) ? [n, Object.fromEntries(Object.entries(r).filter(([, v]) => !PRETEND.test(v)))] : [n, r]));
  return [['People', { Key: 'me', FirstName: 'You', IsMe: 1 }], ['Calendars', { Key: 'my-calendar', Name: 'My calendar' }], ...sample.filter(([n, r]) => n === 'Settings' && r.SettingKey === 'simple' && !ref.has('Settings') && !KEEP.has('Settings')).map(([n, r]) => [n, { ...r, SettingValue: '1' }]), ['Journals', { Key: 'my-journal', Name: 'My journal' }], ['Lists', { Key: 'my-groceries', Name: 'Groceries', ListType: 'Groceries' }], ...real.map(([n, r]) => [n, honest(GUIDE.test(n) ? guide(r) : r)])];
}
