// A library with nothing of yours in it: the ready-made lists stay (letters, checklists, rules, facts), the sample family goes. For looking around only.
const FLAG = 'seymour-empty';
export const isEmpty = () => { try { return sessionStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const setEmpty = (on) => { try { if (on) sessionStorage.setItem(FLAG, '1'); else sessionStorage.removeItem(FLAG); } catch { /* private window */ } };
const KEEP = new Set('OutsideServices DateRules Rules RuleActions TemplateFields TemplateFieldSources TemplateParts GapQuestions ImportFormats CaptureHints TaskTemplates TaskTemplateItems JournalPrompts EventDefaults Categories'.split(' '));
/** Only the rows a new library comes with. tables: the parsed table list; sample: [[table, row]]. */
export function starter(tables, sample) {
  const ref = new Set(tables.filter((t) => t.meta?.reference || t.reference).map((t) => t.name)); const rows = sample.filter(([n, r]) => ref.has(n) || KEEP.has(n) || (n === 'Templates' && r.LibraryKey));
  return [['People', { Key: 'me', FirstName: 'You', IsMe: 1 }], ['Calendars', { Key: 'my-calendar', Name: 'My calendar' }], ['Journals', { Key: 'my-journal', Name: 'My journal' }], ['Lists', { Key: 'my-groceries', Name: 'Groceries', ListType: 'Groceries' }], ...rows];
}
