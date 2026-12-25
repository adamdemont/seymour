// A library with nothing of yours in it: the ready-made lists stay (letters, checklists, rules, facts), the sample family goes. For looking around only.
const FLAG = 'seymour-empty';
export const isEmpty = () => { try { return sessionStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const setEmpty = (on) => { try { if (on) sessionStorage.setItem(FLAG, '1'); else sessionStorage.removeItem(FLAG); } catch { /* private window */ } };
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
