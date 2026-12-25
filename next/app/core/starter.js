// What a new library starts with: the ready-made lists (letters, checklists, rules, facts), and nobody's records.
// The sample family is only for looking around: it opens without a password, and nothing done there is kept.
const FLAG = 'seymour-sample';
export const isSample = () => { try { return sessionStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const setSample = (on) => { try { if (on) sessionStorage.setItem(FLAG, '1'); else sessionStorage.removeItem(FLAG); } catch { /* private window */ } };
const KEEP = new Set('OutsideServices DateRules Rules RuleActions TemplateFields TemplateFieldSources TemplateParts GapQuestions ImportFormats CaptureHints TaskTemplates TaskTemplateItems JournalPrompts EventDefaults Categories'.split(' '));
/** Only the rows a new library comes with. tables: the parsed table list; sample: [[table, row]]. */
export function starter(tables, sample) {
  const ref = new Set(tables.filter((t) => t.meta?.reference || t.reference).map((t) => t.name)); const own = new Set(sample.filter(([n, r]) => n === 'Rules' && (!r.IsBuiltIn || r.RuleKey?.startsWith('own-'))).map(([, r]) => r.Key));
  const first = sample.filter(([n, r]) => (ref.has(n) || KEEP.has(n) || (n === 'Templates' && r.LibraryKey)) && !(n === 'Rules' && own.has(r.Key)) && !(n === 'RuleActions' && own.has(String(r.RuleID ?? '').slice(1))));
  // Ready-made rows in lists of your own come too, unless they lean on something that is the sample family's.
  const had = new Set(first.map(([, r]) => `@${r.Key}`)); const names = new Set(first.map(([n]) => n)); const rows = [...first, ...sample.filter(([n, r]) => r.IsBuiltIn && n !== 'Templates' && n !== 'Rules' && !names.has(n) && Object.values(r).every((v) => typeof v !== 'string' || v[0] !== '@' || had.has(v)))];
  // Someone starting from nothing sees the few most useful pages and tools first.
  return [['People', { Key: 'me', FirstName: 'You', IsMe: 1 }], ['Calendars', { Key: 'my-calendar', Name: 'My calendar' }], ...sample.filter(([n, r]) => n === 'Settings' && r.SettingKey === 'simple' && !ref.has('Settings') && !KEEP.has('Settings')).map(([n, r]) => [n, { ...r, SettingValue: '1' }]), ['Journals', { Key: 'my-journal', Name: 'My journal' }], ['Lists', { Key: 'my-groceries', Name: 'Groceries', ListType: 'Groceries' }], ...rows];
}
