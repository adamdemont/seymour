// Fills a letter, card or packet from your records. Every blank says where it was filled from, and every rule about which
// rows belong comes from the Templates tables, never from code.
import { MINE } from './fieldhelp.js';
import { stem } from './find.js';
import { nice, today, addTo, asDay, daysBetween } from './dates.js';
import { isPlaceKey, placeName } from './places.js';
import { moneyColumn } from './registry.js';

/** Dollars the way a letter writes them: $65.00, $1,204.50, $61,000. Never with a minus sign. */
const usd = (n) => { const v = Math.abs(Number(n)); return `$${v.toLocaleString('en-US', v >= 10000 && Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };
const plainNumber = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });
const clock12 = (s) => { const [h, m] = s.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const byOrder = (a, b) => (a.SortOrder ?? 0) - (b.SortOrder ?? 0);
const json = (s) => { try { return JSON.parse(s || '{}') ?? {}; } catch { return {}; } };
/** Choices that say nothing yet. In a letter they count as empty. */
const NOTHING = /^(Not asked|Not asked yet|Not sure|Not sure yet|Unknown|Not checked|Not set|Not decided|None yet)$/;
const forPet = (r) => !!(r.PetID ?? r.ForPetID);
const current = (r) => !r.ValidUntilDate || r.ValidUntilDate >= today();

// ---- Reading a value -----------------------------------------------------------------------------------------------------
/** An address the way an envelope needs it. An address someone marked secret is never written. */
export function mailing(store, id) {
  const a = store.get('Addresses', id); if (!a) return null; const who = store.where('PersonAddresses', { AddressID: a.ID }); if (who.some((x) => x.IsSecret)) return null; if (a.WrittenOutText) return a.WrittenOutText;
  const st = a.StateKey?.split('-').at(-1);
  return [a.AddressLine1, a.AddressLine2, [a.CityText, [st, a.PostalCodeText].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join('\n') || null;
}
const phoneNow = (store, personId) => { const p = store.where('PersonPhones', (x) => x.PersonID === personId && !x.IsOld && x.PhoneType !== 'Fax').sort((a, b) => (b.IsPrimary ?? 0) - (a.IsPrimary ?? 0))[0]; return p ? `${p.Phone}${p.Extension ? `, ext. ${p.Extension}` : ''}` : null; };
const homeAddress = (store, personId) => store.where('PersonAddresses', (x) => x.PersonID === personId && !x.IsSecret && current(x)).sort((a, b) => (b.IsPrimary ?? 0) - (a.IsPrimary ?? 0))[0]?.AddressID ?? null;
/** What one value of your own field says, in words: a day, a person, an amount, a choice, a linked record. */
function customText(store, f, v) {
  const when = v.ValueDate ?? v.ValueDueDate ?? v.ValueYearlyDate ?? v.ValueAt; if (when) return nice(when); if (v.ValuePersonID) return store.title('People', store.get('People', v.ValuePersonID)); const m = v.MoneySpent ?? v.MoneyEarned ?? v.MoneyOwned ?? v.MoneyOwed ?? v.MoneyOwedToYou; if (m !== null && m !== undefined) return usd(m);
  if (v.CustomFieldOptionID) { const o = store.get('CustomFieldOptions', v.CustomFieldOptionID); return o ? store.title('CustomFieldOptions', o) : null; } if (v.ValueEntityKey) return store.titleByKey(v.ValueEntityType, v.ValueEntityKey); if (v.AttachmentID) { const a = store.get('Attachments', v.AttachmentID); return a && store.title('Attachments', a); }
  return v.ValueText ?? (v.ValueNumber === null ? null : f.FieldType === 'Yes or no' ? (v.ValueNumber ? 'Yes' : 'No') : `${plainNumber(v.ValueNumber)}${f.Unit ? ` ${f.Unit}` : f.FieldType === 'Rating' ? ' of 5' : ''}`);
}
/** Your own fields on one record, in their order: [{ field, text }]. A field that takes several is joined. */
export function customOf(store, table, row) {
  const by = new Map(); for (const v of store.where('CustomValues', { EntityType: table, EntityKey: row.Key }).sort(byOrder)) { const f = store.get('CustomFields', v.CustomFieldID); const t = f && customText(store, f, v); if (t) by.set(f, [...(by.get(f) ?? []), t]); }
  return [...by].sort(([a], [b]) => (a.SortOrder ?? 99) - (b.SortOrder ?? 99)).map(([field, l]) => ({ field, text: l.join(', ') }));
}
/** One of your own fields: "Custom.Condition". */
function customValue(store, table, row, name) { return customOf(store, table, row).find((x) => x.field.FieldName === name)?.text ?? null; }
/**
 * Follows a path such as "AccountID.OrganizationID.title" from a row and says what it found: the words, the stored value and
 * whether it came from a list of choices. A path may end in .title, .mailing (an address for an envelope) or .phone.
 */
export function readField(store, table, row, path, type = null) {
  let v = row; let t = store.t(table); const parts = path.split('.'); const said = (text, raw = text, more = {}) => (text === null || text === undefined || text === '' ? null : { text: String(text), raw, ...more });
  for (const [i, p] of parts.entries()) {
    if (v === null || v === undefined) return null;
    if (p === 'title') return said(store.title(t.name, v));
    if (p === 'mailing') return said(mailing(store, t.name === 'Addresses' ? v.ID : t.name === 'People' ? homeAddress(store, v.ID) : v.AddressID), undefined, { address: true });
    if (p === 'phone') return said(t.name === 'People' ? phoneNow(store, v.ID) : v.Phone);
    if (p === 'Custom') return said(customValue(store, t.name, v, parts[i + 1]));
    const c = t.byName.get(p); if (!c) return null; const raw = v[p];
    if (c.references) { const you = (raw === null || raw === undefined) && /^(For)?PersonID$/.test(p) && !forPet(v) && !v.PersonText && !v.NameText && !MINE.test(c.note ?? ''); v = you ? store.me() : store.get(c.references, raw); t = store.t(c.references); if (i === parts.length - 1) return v ? said(store.title(t.name, v), v.ID) : null; continue; }
    if (raw === null || raw === undefined || raw === '') return null;
    if (c.type === 'DATE' || c.type === 'DATETIME') return said(nice(raw), asDay(raw), { date: true });
    if (type === 'Money' || moneyColumn(t, c)) return said(usd(raw), Math.abs(raw), { money: true });
    if (c.type === 'BOOLEAN') return said(raw ? 'Yes' : 'No', raw);
    if (/^(DECIMAL|REAL|INTEGER)/.test(c.type)) return said(/^Year|Year$/.test(p) ? raw : plainNumber(raw), raw);
    if (isPlaceKey(raw)) return said(placeName(raw)); if (/^\d\d:\d\d$/.test(raw)) return said(clock12(raw), raw); if (/Times?Text$/.test(p)) return said(raw.replace(/\b([01]?\d|2[0-3]):[0-5]\d\b(?! ?[AaPp][Mm])/g, clock12), raw); if (c.options && NOTHING.test(raw)) return null;
    return said(raw, raw, { choice: !!c.options });
  }
  return null;
}
export const readPath = (store, table, row, path) => readField(store, table, row, path)?.text ?? null;

// ---- Which rows belong ---------------------------------------------------------------------------------------------------
const rawAt = (store, table, row, path) => { let v = row; let t = table; const ps = path.split('.'); for (const [i, p] of ps.entries()) { if (!v) return null; if (i === ps.length - 1) return v[p]; const c = store.t(t).byName.get(p); if (!c?.references) return null; v = store.get(c.references, v[p]); t = c.references; } return null; };
const colAt = (store, table, path) => { let t = store.tables.get(table); let c = null; for (const p of path.split('.')) { c = t?.byName.get(p); t = c?.references ? store.tables.get(c.references) : null; } return c ?? null; };
/** The home you live in now. */
export const myHome = (store) => { const l = store.where('Homes', (h) => !h.MoveOutDate); return l.find((h) => h.HomeUse === 'Main home') ?? l[0] ?? null; };
const family = (store) => [store.me()?.ID, ...store.where('FamilyMembers', (f) => f.IsActive !== 0).map((f) => f.PersonID)];
/** "PersonID = PersonID, PetID = PetID": a field of the list, then a field of the record it starts from. */
export function belongs(store, rule, table, r, start, row, filters = {}) {
  if (!rule) return true; const me = store.me()?.ID;
  return rule.split(',').every((one) => {
    const [a, b] = one.split('=').map((x) => x.trim()); const ca = a === 'ID' ? null : colAt(store, table, a); let got = a === 'ID' ? r.ID : rawAt(store, table, r, a) ?? null;
    if (/EntityKey$/.test(a)) {
      const type = rawAt(store, table, r, a.replace(/Key$/, 'Type')); let want = null;
      if (b === 'ID') want = row && [start, row.Key]; else if (b === 'My home') want = ['Homes', myHome(store)?.Key]; else if (b === 'Me') want = ['People', store.me()?.Key]; else if (/EntityKey$/.test(b)) want = row && [row[b.replace(/Key$/, 'Type')], row[b]]; else { const c = row && colAt(store, start, b); want = c?.references ? [c.references, store.get(c.references, row[b])?.Key] : null; }
      return !!want?.[1] && got === want[1] && (filters[a.replace(/Key$/, 'Type')] ? true : type === want[0]);
    }
    if (b === 'My home') return got === (myHome(store)?.ID ?? 0); if (got === null && ca?.references === 'People' && !forPet(r)) got = me;
    if (b === 'Me') return got === me; if (b === 'My family') return family(store).includes(got); if (!row) return false; if (b === 'ID') return got === row.ID;
    const cb = colAt(store, start, b); let want = row[b] ?? null; if (want === null && cb?.references === 'People' && !forPet(row)) want = me; const who = ['People', 'Pets'].includes(ca?.references); return want === null ? who && got === null : String(got ?? '') === String(want);
  });
}
/** {"Status": ["Active", "As needed"], "AnsweredAt": null, "TaxYear": "{year}"} */
export function passes(store, filters, table, r, year = null) {
  return Object.entries(filters).every(([path, want0]) => {
    const c = colAt(store, table, path); if (!c) return false; let x = rawAt(store, table, r, path) ?? null; if (c.type === 'BOOLEAN') x = x ? 1 : 0; const day = c.type === 'DATE' || c.type === 'DATETIME';
    const is = (w0) => { const w = w0 === '{year}' ? year : w0; if (w === null) return x === null || x === ''; if (w === true || w === false) return c.type === 'BOOLEAN' ? x === Number(w) : (x !== null) === w; return day && /^\d{4}$/.test(w) ? String(asDay(x) ?? '').startsWith(w) : x !== null && String(x) === String(w); };
    return Array.isArray(want0) ? want0.some(is) : is(want0);
  });
}
const ORDERS = ['SortOrder', 'CallOrder', 'ChoiceOrder']; const orderOf = (t) => ORDERS.find((c) => t.byName.has(c)) ?? null;
const happened = (t) => (t.byName.has('DocumentDate') ? 'DocumentDate' : t.byName.has('EndDate') && t.byName.has('StartDate') ? 'EndDate' : t.meta.dates.find((d) => d.kind === 'Happened' && d.col !== 'ClosedDate')?.col ?? null);
/** Oldest first, or in the order the list keeps for itself. HowMany keeps the newest, or the first ones of an ordered list. */
function sorted(store, table, rows, howMany) {
  const t = store.t(table); const own = orderOf(t); const d = t.meta.dates.find((x) => x.kind === 'Happened')?.col ?? t.meta.dates[0]?.col; const l = rows.slice();
  if (own && l.some((r) => r[own] !== null)) l.sort((a, b) => (a[own] ?? 999) - (b[own] ?? 999)); else if (d) l.sort((a, b) => String(asDay(a[d]) ?? '').localeCompare(String(asDay(b[d]) ?? '')));
  if (!howMany) return l; return own ? l.slice(0, howMany) : l.slice(-howMany);
}
/** One row as a line. A piece whose blanks are all empty is left out with the mark before it. {A|B} uses B when A is empty. */
export function lineOf(store, table, row, text) {
  if (!text) return store.title(table, row); const value = (path) => { for (const p of path.split('|')) { const x = readField(store, table, row, p.trim()); if (x) return x; } return null; }; const only = /^\{([\w.| ]+)\}$/.exec(text); if (only) return value(only[1])?.text ?? '';
  const flat = (path, before = '') => { const x = value(path); return x ? (x.choice && /[a-z] $/.test(before) ? small(x.text) : x.text).replace(/\s*\n\s*/g, x.address ? ', ' : ' ') : ''; }; const dash = text.startsWith('- ') ? '- ' : ''; const hide = (x) => x.replace(/\{[^}]+\}/g, (m) => m.replaceAll('.', '\u0001')); const pieces = hide(text.slice(dash.length)).split(/(?=[,.;:](?:\s|$))/).map((x) => x.replaceAll('\u0001', '.'));
  for (let i = pieces.length - 1; i > 0; i--) if (pieces[i][0] === ':' && !pieces[i - 1].includes('{')) { pieces[i - 1] += pieces[i]; pieces.splice(i, 1); }
  let out = ''; let any = false; for (const p of pieces) { const names = [...p.matchAll(/\{([\w.| ]+)\}/g)].map((m) => m[1]); const got = Object.fromEntries(names.map((n) => [n, flat(n, p.slice(0, p.indexOf(`{${n}}`)))])); if (names.length) { if (names.every((n) => !got[n])) continue; any = true; } out += p.replace(/\{([\w.| ]+)\}/g, (_, n) => got[n]); }
  return any ? dash + out.replace(/^[,.;:]\s*/, '').replace(/([.!?])\.(?=\s|$)/g, '$1').replace(/ {2,}/g, ' ').trim() : '';
}
function rowsAbout(store, f, start, row) {
  const table = store.tables.get(f.SourceTable)?.name; if (!table) return ''; const filters = json(f.Filters); const l = store.where(table, (r) => belongs(store, f.MatchesRecord, table, r, start, row, filters) && passes(store, filters, table, r));
  const lines = sorted(store, table, l, f.HowMany).map((r) => lineOf(store, table, r, f.LineText)).filter(Boolean); return [...new Set(lines)].join(f.LineText?.startsWith('- ') ? '\n' : ', ');
}
/** Your own row in a table: your name, your address now, your main number. Old and secret ones are passed over. */
function mineOf(store, table) {
  const me = store.me(); if (table === 'People') return me; if (table === 'Homes') return myHome(store); const c = store.t(table).columns.find((x) => x.references === 'People');
  return store.where(table, (r) => (!c || r[c.name] === me?.ID || (r[c.name] === null && !forPet(r))) && !r.IsSecret && !r.IsOld && current(r) && r.PhoneType !== 'Fax').sort((a, b) => (b.IsPrimary ?? 0) - (a.IsPrimary ?? 0) || (a.EndDate ? 1 : 0) - (b.EndDate ? 1 : 0))[0] ?? null;
}

// ---- The blanks of a template --------------------------------------------------------------------------------------------
const double = (body) => (body ?? '').replace(/(^|[^{])\{(\w+)\}(?!\})/g, '$1{{$2}}');
const LONG = /Text|Description|Outcome|List$/; const amount = (b) => { const x = b?.raw ?? b?.value ?? b; const n = Number(String(x ?? '').replace(/[$,\s]/g, '')); return x === null || x === undefined || x === '' || !Number.isFinite(n) ? null : n; };
/** Sums and dates: {today + 14 days}, {AmountCharged}, {AmountCharged - AmountAgreed}. */
function workOut(f, list, row, store, table) {
  const e = (f.FormulaText ?? '').replace(/[{}]/g, '').trim(); const find = (n) => list.find((b) => b.key === n && b.value) ?? (row && store.t(table).byName.has(n) ? readField(store, table, row, n) : null); let m;
  if ((m = /^(\w+)\s*([+-])\s*(\d+)\s*(day|week|month|year)s?$/i.exec(e))) { const base = /^today$/i.test(m[1]) ? today() : find(m[1])?.raw; const from = asDay(base); return /^\d{4}-\d\d-\d\d$/.test(from ?? '') ? { raw: addTo(from, (m[2] === '-' ? -1 : 1) * Number(m[3]), m[4].toLowerCase()) } : null; }
  if ((m = /^(\w+)$/.exec(e))) { const b = /^today$/i.test(e) ? { raw: today() } : find(m[1]); return b ? { raw: b.raw ?? b.value, text: b.value ?? b.text } : null; }
  const parts = e.split(/\s*([+\-*/])\s*/); let sum = null; let op = '+';
  for (const p of parts) { if (/^[+\-*/]$/.test(p)) { op = p; continue; } const n = /^[\d.]+$/.test(p) ? Number(p) : amount(find(p)); if (n === null) return null; sum = sum === null ? n : op === '+' ? sum + n : op === '-' ? sum - n : op === '*' ? sum * n : n ? sum / n : sum; }
  return sum === null ? null : { raw: Math.round(sum * 100) / 100 };
}
const written = (type, x) => (x.text ?? (/^\d{4}-\d\d/.test(String(x.raw)) ? nice(x.raw) : type === 'Money' ? usd(x.raw) : String(x.raw)));
// ---- When the letter goes to someone else -------------------------------------------------------------------------------
/** The blank that says who a letter goes to. */
const WHO = ['RecipientName', 'CompanyName', 'LenderName', 'CharityName', 'AgencyName', 'FriendName'];
/** A desk at the same place, such as "Billing department", is not somebody else. */
const DESK = /\b(?:department|dept|office|desk|manager|billing|claims|appeals|customer|service|support|records|accounts?|payable|payroll|human resources|hr|principal|clerk|attn|attention|whom|landlord|owner|sir|madam|team|director)\b/i;
const COMMON = new Set('the and of for inc llc ltd co corp company group services service bank city county state store shop home house new north south east west general national american first'.split(' '));
const nameWords = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/['\u2019]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 1);
/** Do two names mean the same party? "Usher and Sons" is "Usher & Sons Roofing"; "City Bank" is not "City Hall". */
export function sameParty(a, b) {
  const x = nameWords(a); const y = nameWords(b); if (!x.length || !y.length) return false; const j = (l) => l.filter((w) => w !== 'and').join(' '); if (j(x) === j(y)) return true;
  const tell = x.filter((w) => !COMMON.has(w)); return tell.some((w) => y.includes(w)) || (!tell.length && x.every((w) => y.includes(w)));
}
/** The company or person on file with this name, and how to write to them. */
export function partyNamed(store, name) {
  const n = nameWords(name).join(' '); if (!n) return null; const is = (x) => nameWords(x).join(' ') === n; const org = store.all('Organizations').find((o) => is(o.Name)); if (org) { const at = org.NoticeAddressID ?? store.where('Establishments', { OrganizationID: org.ID }).find((e) => e.AddressID)?.AddressID; return { table: 'Organizations', row: org, address: at ? mailing(store, at) : null, phone: org.Phone ?? null, email: org.Email ?? null }; }
  const p = store.all('People').find((q) => q.ID !== store.me()?.ID && is(store.title('People', q))); return p ? { table: 'People', row: p, address: mailing(store, homeAddress(store, p.ID)), phone: phoneNow(store, p.ID), email: null } : null;
}
/** What a tool already filled in belongs to the record it was about. Pick another record and it goes; what you typed since stays. */
function stillTrue(typed, table, row) {
  const from = typed.__from; if (!from?.at || from.at === `${table}-${row?.ID ?? ''}`) return typed; return Object.fromEntries(Object.entries(typed).filter(([k, v]) => k === '__from' || !(k in from.was) || String(from.was[k]) !== String(v)));
}
/** The letter now goes to somebody else: their address comes from their own page, and nothing about the old party stays. What you typed yourself is never touched. */
function otherParty(store, list) {
  const to = WHO.map((k) => list.find((b) => b.key === k)).find(Boolean); if (!to?.mine || !to.value.trim() || !to.had || DESK.test(to.value) || sameParty(to.value, to.had)) return; const p = partyNamed(store, to.value); const apart = to.key !== 'AgencyName' && list.some((b) => b.key === 'AgencyName'); // The case is with an agency; the letter only asks someone to help.
  for (const b of list) {
    if (b === to || b.mine || !b.fromRow || /^(?:My|Home)/.test(b.key) || (apart && !/^Recipient/.test(b.key))) continue; const v = /Address$/.test(b.key) ? p?.address : /Phone$/.test(b.key) ? p?.phone : /Email$/.test(b.key) ? p?.email : null;
    Object.assign(b, { value: v ?? '', raw: v ?? null, from: v ? store.title(p.table, p.row) : null, help: v ? b.help : `Empty, because the letter now goes to ${to.value.trim()}. ${b.help ?? ''}`.trim() });
  }
}

/** The blanks of a template, each with its first answer from the record you picked. typed: what you wrote yourself, by blank. */
export function blanks(store, tpl, table = null, row = null, typed0 = {}) {
  const typed = stillTrue(typed0 ?? {}, table, row);
  const fields = store.where('TemplateFields', { TemplateID: tpl.ID }).sort(byOrder); const list = []; const mine = (k) => typed[k] !== undefined && typed[k] !== null;
  for (const f of fields) {
    let got = null; let from = null; let pick = f.OptionsText?.split(/\s*[\n|]\s*/).filter(Boolean) ?? null; const type = f.FieldType === 'Money' ? 'Money' : null;
    if (f.FillFrom === 'Today') { got = { text: nice(today()), raw: today() }; from = 'today'; } else if (f.FillFrom === 'Rows about it') { const v = rowsAbout(store, f, table, row); if (v) { got = { text: v, raw: v }; from = 'your lists'; } } else if ((f.FillFrom === 'Me' || f.FillFrom === 'My home') && f.SourceTable) {
      const r = f.FillFrom === 'My home' ? (f.SourceTable === 'Homes' ? myHome(store) : null) : mineOf(store, f.SourceTable); if (r && f.SourceField) { got = readField(store, f.SourceTable, r, f.SourceField, type); from = 'your details'; }
    } else if (f.FillFrom === 'A person on the record' && row) {
      const people = store.where('RecordPeople', { EntityType: table, EntityKey: row.Key }).map((r) => readField(store, 'RecordPeople', r, f.SourceField ?? 'PersonID.title')).filter(Boolean); got = people[0] ?? null; from = store.title(table, row); if (people.length > 1) pick = people.map((p) => p.text);
    }
    if (!got && row && !['Today', 'Rows about it', 'Worked out', 'Me', 'My home'].includes(f.FillFrom)) {
      const src = [...(f.SourceTable === table && f.SourceField ? [f] : []), ...store.where('TemplateFieldSources', { TemplateFieldID: f.ID }).filter((x) => x.SourceTable === table).sort(byOrder)];
      for (const x of src) { got = readField(store, table, row, x.SourceField, type); if (got) { from = store.title(table, row); break; } }
    }
    const b = { key: f.FieldName, label: f.Label, value: got?.text ?? f.DefaultText ?? '', raw: got?.raw ?? f.DefaultText ?? null, from: got ? from : f.DefaultText ? 'the template' : null, help: f.Question ?? f.HelpText, hint: f.Question ? f.HelpText : null, type: f.FieldType, long: ['Long text', 'Address', 'List'].includes(f.FieldType), needed: !!f.IsRequired, empty: f.WhenEmpty, options: pick, choice: !!got?.choice || !!f.OptionsText, address: f.FieldType === 'Address' || !!got?.address, isPrivate: !!f.IsPrivate, formula: f.FillFrom === 'Worked out' ? f : null, had: got?.text ?? null, fromRow: !!got && !['Today', 'Me', 'My home'].includes(f.FillFrom) };
    if (mine(f.FieldName)) Object.assign(b, { value: String(typed[f.FieldName]), raw: /^\d{4}-\d\d-\d\d$/.test(typed[f.FieldName]) ? typed[f.FieldName] : null, from: null, mine: true, choice: b.options?.includes(String(typed[f.FieldName])) ?? false }); if (b.type === 'Date' && /^\d{4}-\d\d-\d\d$/.test(b.value)) b.value = nice(b.value); if (b.type === 'Money' && b.mine && /^[\d,.]+$/.test(b.value) && amount(b.value) !== null) { b.raw = amount(b.value); b.value = usd(b.raw); }
    list.push(b);
  }
  otherParty(store, list);
  for (const b of list) if (b.formula && !b.mine) { const x = workOut(b.formula, list, row, store, table); if (x) Object.assign(b, { value: written(b.type, x), raw: x.raw, from: 'worked out' }); }
  // Words between braces that no blank explains: a template you wrote yourself. A field with the same name fills it.
  const have = new Set(list.map((b) => b.key));
  for (const [, k] of double(`${tpl.SubjectText ?? ''}\n${tpl.Body ?? ''}`).matchAll(/\{\{#?(\w+)\}\}/g)) {
    if (have.has(k)) continue; have.add(k); const name = k === 'MyName' && store.me() ? store.title('People', store.me()) : null; const v = name ?? (table && row && store.t(table).byName.has(k) ? readPath(store, table, row, k) : null);
    list.push({ key: k, label: k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ ([A-Z])/g, (x) => x.toLowerCase()), value: mine(k) ? String(typed[k]) : v ?? '', from: mine(k) ? null : v ? (name ? 'your details' : store.title(table, row)) : null, help: null, hint: null, type: 'Text', long: LONG.test(k), needed: true, empty: null, options: null });
  }
  return list;
}

// ---- Putting the words together ------------------------------------------------------------------------------------------
const LINE = '____________________'; const STARTERS = /^(The|They|Their|There|This|That|These|Those|My|Our|His|Her|Its|It|We|He|She|You|Your|A|An|No|Not|Nothing|Nobody|Someone|When|After|Before|Because|One|Two|Three|All|Every|Some|Please)\b/;
const NAMES = /^(Medicaid|Medicare|English|Spanish|French|Social Security|(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const small = (s) => (/^[A-Z][a-z']*(\s|$|[,.;-])/.test(s) && !NAMES.test(s) && !/^\S+ [A-Z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const midSentence = (before) => { const b = before.replace(/[*_#]/g, '').trimEnd(); return !!b && !/[.:?!"(}\u0003-]$/.test(b) && !/^\d+\.?$/.test(b); };
/** The finished words. show: marks each blank, so the page can color it (key, then what stands there). */
export function fill(body, list, { show = false } = {}) {
  const by = new Map(list.map((b) => [b.key, b])); let t = double(body);
  // A part in {{#Name}}...{{/Name}} is left out when that blank is empty. \u0000 marks a line that had nothing else on it.
  t = t.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k, x) => (by.get(k)?.value && !(by.get(k).type === 'Money' && by.get(k).raw === 0) ? x : /\n$/.test(x) ? '' : '\u0000')).split('\n').filter((l) => !(l.includes('\u0000') && !l.replaceAll('\u0000', '').trim())).join('\n').replace(/(\s)\u0000+(?=\s|$)/g, '$1').replaceAll('\u0000', '');
  t = t.replace(/\{\{(\w+)\}\}/g, (all, k, at, whole) => {
    const b = by.get(k); const s = whole.lastIndexOf('\n', at - 1) + 1; const e = whole.indexOf('\n', at); const before = whole.slice(s, at); const after = whole.slice(at + all.length, e < 0 ? undefined : e); let v = b?.value ?? '';
    if (!v) v = b?.empty === 'Leave it out' ? '' : b?.empty === 'Leave a line to write on' ? LINE : `[${b?.label ?? k}]`; else {
      if (b.address && /\S/.test(before + after)) v = v.replace(/\s*\n\s*/g, ', '); if (midSentence(before) && (b.choice || STARTERS.test(v))) v = small(v);
      if (/[.!?]$/.test(v) && /^["']?[.?!]/.test(after)) v = v.slice(0, -1); else if (/\.$/.test(v) && /^[,;:)]/.test(after)) v = v.slice(0, -1);
    }
    return show ? `\u0001${k}\u0002${v}\u0003` : v;
  });
  return t.split('\n').map((l) => (l.includes('__') ? l : l.replace(/(\S) {2,}(?=\S)/g, '$1 ')).trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** The same words without the marks for headings and bold, ready to paste anywhere. */
export const plain = (s) => (s ?? '').replace(/[\u0001]\w+\u0002|\u0003/g, '').replace(/^#{1,4} +/gm, '').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,;:)]|$)/gm, '$1$2').replace(/^-{3,}\n+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
/** Blanks a reader would still see as [something]. */
export function stillBlank(tpl, list) { const out = new Set([...fill(`${tpl.SubjectText ?? ''}\n${tpl.Body ?? ''}`, list, { show: true }).matchAll(/\u0001(\w+)\u0002\[/g)].map((m) => m[1])); return list.filter((b) => !b.value && (out.has(b.key) || b.needed)); }

// ---- Where a letter starts from ------------------------------------------------------------------------------------------
/** The kinds of record a template can start from, the usual one first. */
let starts = null;
export function startTables(store, tpl) {
  // Both lists are read once per change: a record's page asks this for every template.
  if (starts?.rev !== store.rev || starts.store !== store) { const of = new Map(); for (const f of store.all('TemplateFields')) of.set(f.ID, f.TemplateID); const by = new Map(); for (const x of store.all('TemplateFieldSources')) { const t = of.get(x.TemplateFieldID); if (t === undefined) continue; if (!by.has(t)) by.set(t, []); by.get(t).push(x.SourceTable); } starts = { rev: store.rev, store, by }; }
  return [...new Set([tpl.AppliesToTable, ...(starts.by.get(tpl.ID) ?? [])].filter((t) => t && store.tables.has(t)))];
}
const OVER = /^(Lost|Rejected|Replaced|Done|Closed|Canceled|Cancelled|Ended|Resolved|Withdrawn|Finished|Paid|Expired|Denied by me|Archived|Told|Not needed)$/;
const wordsOf = (store, table, row) => ` ${store.title(table, row)} ${store.t(table).columns.filter((c) => c.type === 'TEXT' && !/Key$|EntityType$|URL$/.test(c.name) && row[c.name]).map((c) => row[c.name]).join(' ')} `.toLowerCase();
const hits = (tpl, text) => (tpl.MatchWords ?? '').toLowerCase().split(/\s*,\s*/).filter((w) => w.length > 2 && text.includes(w)).length;
const notNow = (store, id) => { const c = store.one('Contacts', { PersonID: id }); const p = store.get('People', id); return !p || p.PersonKind === 'Public figure' || p.DeathDate || p.IsDeceased || p.RemembranceMode === 'Quiet' || c?.IsNoContact || c?.ArchivedAt; };
const FOR_ME = new Set(['Emergency', 'Handover']); const PAST = new Set(['Dispute', 'Complaint', 'Refund', 'Report', 'Thank you']);
/** Does it make sense to offer this one here? People and money need more than a matching table. */
function suits(store, tpl, table, row) {
  if (tpl.IsArchived) return false;
  if (table === 'People') { if (FOR_ME.has(tpl.Purpose)) return family(store).includes(row.ID); return row.ID !== store.me()?.ID && !notNow(store, row.ID); }
  if (table === 'Transactions') return row.Amount < 0; if (table === 'Problems' && tpl.Purpose === 'Repair request') return !(row.PlantingID ?? row.GardenBedID ?? row.LawnID ?? row.MushroomGrowID ?? row.CompostPileID ?? row.VehicleID); if (table === 'Pets') return row.Status !== 'Died'; return true;
}
/**
 * The letters, cards and packets that fit one record, best first: [{ tpl, to, fits }]. to is the address of the page with the record
 * already picked; fits is true when the record's own words call for it.
 */
export function templatesFor(store, table, row) {
  if (!row || !store.tables.has(table)) return []; const text = wordsOf(store, table, row); const state = store.get('Addresses', myHome(store)?.AddressID)?.StateKey;
  return store.where('Templates', (t) => suits(store, t, table, row)).map((tpl) => { const from = startTables(store, tpl); if (!from.includes(table)) return null; const n = hits(tpl, text); return { tpl, to: letterTo(tpl, table, row), fits: n > 0, score: (from[0] === table ? 2 : 0) + Math.min(2, n) * 3 + fitOf(store, tpl, table, row) + (tpl.StateKey ? (tpl.StateKey === state ? 1 : -3) : 0) }; }).filter(Boolean).sort((a, b) => b.score - a.score || (a.tpl.Name < b.tpl.Name ? -1 : 1));
}
export const letterTo = (tpl, table = null, row = null) => `x-letters-${tpl.ID}${row ? `--${table}-${row.ID}` : ''}`;
/** How well a record fills a template: the blanks it answers, less the ones it leaves open. */
const fitOf = (store, tpl, table, row) => { const l = blanks(store, tpl, table, row); const mine = store.title(table, row); return l.filter((b) => b.value && b.from && !['today', 'your details', 'the template', 'worked out'].includes(b.from) && (b.from === mine || b.from === 'your lists')).length * 0.4 - stillBlank(tpl, l).length; };
const gone = (t, r, purpose) => { const c = ['EndDate', 'MoveOutDate', 'ClosedDate'].find((x) => t.byName.has(x)); return !!(c && r[c] && r[c] < today()) || (OVER.test(r.Status ?? '') && !(r.Status === 'Paid' && (PAST.has(purpose) || purpose === 'Appeal'))); };
/** Your own "Mom's specialist visits" is about Mom. */
const namedIn = (store, name) => { const me = store.me()?.ID; if (/\b(mom|mother|dad|father)('s)?\b/i.test(name)) { const x = store.where('PersonRelationships', (r) => r.PersonID === me && r.RelationshipType === 'Parent')[0]; if (x) return store.get('People', x.RelatedPersonID); } return family(store).map((id) => store.get('People', id)).find((p) => [p?.KnownBy, p?.FirstName].some((n) => n && new RegExp(`\\b${n.replace(/\W/g, '.')}\\b`, 'i').test(name))) ?? null; };
/** Nothing left to ask: it ended, was fixed, came back or was paid. */
const SETTLED = /^(?:Ended|Canceled|Cancelled|Closed|Fixed|Returned|Granted|Answered|Thanked|Resolved|Withdrawn|Replaced|Rejected|Expired|Lost it|Gone|Archived|Told|Not needed|No longer needed|Paid|Approved|Handled|Not mine|Accepted)$/;
/** What some letters need to be true before they open on a record by themselves. A letter that says "I rent" never starts on a home somebody owns. */
const NEEDS = {
  'x-tpl-repair': (s, t, r) => rents(s, t === 'Homes' ? r.ID : r.HomeID, t === 'Leases' ? r : null), 'x-tpl-landlord': (s, t, r) => rents(s, t === 'Homes' ? r.ID : r.HomeID, t === 'Leases' ? r : null), 'x-tpl-landlord-oh': (s, t, r) => rents(s, t === 'Homes' ? r.ID : r.HomeID, t === 'Leases' ? r : null),
  'tp-tpl-depositback': (s, t, r) => r.MyRole !== 'Landlord' && !!r.EndDate && !r.DepositReturnedDate, 'x-tpl-appeal': (s, t, r) => /denied|partly/i.test(r.Status ?? '') && !/\b(?:auto|home|pet|mover|travel)\b/i.test(s.title(t, r)), 'tp-tpl-closeaccount': () => false,
  'tp-tpl-movein': (s, t, r) => rents(s, r.HomeID, s.where('Leases', { HomeID: r.HomeID }).at(-1)),
  'tp-tpl-payoff': (s, t, r) => /mortgage|car loan|auto|home|truck|line/i.test(s.title(t, r)), 'tp-tpl-absence': (s, t, r) => daysBetween(asDay(r.AttendanceDate ?? r.Date ?? today()), today()) < 15,
};
const rents = (s, homeId, lease) => { const live = (l) => l && l.MyRole !== 'Landlord' && !(l.EndDate && l.EndDate < today()) && !/^Ended$/.test(l.Status ?? ''); if (lease) return live(lease); const h = s.get('Homes', homeId); return !!h && (live(s.where('Leases', { HomeID: h.ID }).find(live)) || (h.Ownership === 'Rent' && !h.MoveOutDate)); };
/** Is it fair to open the letter on this record without being asked? You can still pick any record yourself. */
export function opensOn(store, tpl, table, row) {
  const need = NEEDS[tpl.Key]; if (need) return !!need(store, table, row); if (tpl.TemplateType === 'Packet' || PAST.has(tpl.Purpose) || tpl.Purpose === 'Appeal' || table === 'Moves' || table === 'TaxReturns' || table === 'SentDocuments') return true;
  return !(SETTLED.test(row.Status ?? '') || (row.ReturnedDate && table === 'BelongingLoans'));
}
/** The record a letter most likely starts from: open, recent, named in the template's own words, and with the most to fill in. */
export function bestRow(store, tpl, table, score = null) {
  if (!table) return null; const me = store.me(); if (table === 'People' && FOR_ME.has(tpl.Purpose)) { if (score) score.n = 9; return namedIn(store, tpl.Name) ?? me; } const all = store.where(table, (r) => suits(store, tpl, table, r) && opensOn(store, tpl, table, r)); const t = store.t(table);
  const d = t.meta.dates.find((x) => x.kind === 'Happened')?.col; const next = t.meta.dates.find((x) => x.kind !== 'Happened' && !/Reply|Follow|Appeal|Dispute/.test(x.col))?.col; const sent = new Set(store.where('SentDocuments', { TemplateID: tpl.ID }).filter((x) => x.EntityType === table).map((x) => x.EntityKey)); const talked = table === 'People' ? new Set(store.all('Interactions').map((x) => x.ContactPersonID)) : null; const known = talked && new Set(store.all('Contacts').map((c) => c.PersonID));
  const l = all.map((r) => { const age = d && r[d] ? daysBetween(asDay(r[d]), today()) : null; return { r, n: Math.min(3, hits(tpl, wordsOf(store, table, r))) * (talked ? 1 : 3) - (gone(t, r, tpl.Purpose) ? 4 : 0) - (PAST.has(tpl.Purpose) && next && asDay(r[next]) > today() ? 3 : 0) + (sent.has(r.Key) ? 4 : 0) + (r.PersonID === me?.ID ? 1 : 0) + (talked?.has(r.ID) ? 2 : 0) + (known?.has(r.ID) ? 1 : 0) + (table === 'Allergies' ? ({ 'Life-threatening': 9, Severe: 6, Moderate: 3 }[r.Severity] ?? 0) + (r.PersonID ? 0 : 1) : 0) + (age === null ? 0 : age < 0 ? -1 : Math.max(0, 2 - age / 60)) }; }).sort((a, b) => b.n - a.n || b.r.ID - a.r.ID).slice(0, 30);
  // A packet starts where the most papers are.
  const packet = tpl.TemplateType === 'Packet';
  for (const x of l) x.n += packet ? packetParts(store, tpl, table, x.r).filter((p) => ['have', 'partly'].includes(p.state)).length : fitOf(store, tpl, table, x.r); l.sort((a, b) => b.n - a.n); if (score) Object.assign(score, { n: l[0]?.n ?? -99 }); return l[0]?.r ?? null;
}
/** Where a letter opens when you came from the list: the kind of record and the record with the most to say. */
export function bestStart(store, tpl) {
  let best = null; for (const [i, table] of startTables(store, tpl).entries()) { const score = {}; const row = bestRow(store, tpl, table, score); if (row && (!best || score.n > best.n + 4)) best = { table, row, n: score.n - (i ? 1 : 0) }; } return { table: best?.table ?? startTables(store, tpl)[0] ?? null, row: best?.row ?? null };
}
/**
 * For tools: the ready-made letter with this key, filled from a record and from what the tool already knows (typed, by blank).
 * Gives { text, letter }: the words to copy, and the address that opens the same letter in Letters.
 */
export function writeLetter(store, key, table = null, row = null, typed = {}) {
  const tpl = typeof key === 'string' ? store.byKey('Templates', key) ?? store.one('Templates', { LibraryKey: key }) : key; if (!tpl) return { text: null, letter: null, left: [] }; const own = Object.fromEntries(Object.entries(typed).filter(([, v]) => v !== null && v !== undefined && v !== '')); const list = blanks(store, tpl, table, row, own); const subject = tpl.SubjectText && tpl.TemplateType === 'Email' ? `Subject: ${fill(tpl.SubjectText, list)}\n\n` : ''; return { text: `${subject}${plain(fill(tpl.Body, list))}`, letter: { to: letterTo(tpl, table, row), typed: { ...own, __from: { at: row ? `${table}-${row.ID}` : null, was: own } }, name: tpl.Name }, left: stillBlank(tpl, list) };
}
/** The same, as the two parts of a tool's answer: ...letterFor(store, 'tp-tpl-resign', 'PersonOrganizations', job, { LastDay }). */
export function letterFor(store, key, table, row, typed) { const { text, letter } = writeLetter(store, key, table, row, typed); return { text, letter }; }

// ---- What you are trying to do -------------------------------------------------------------------------------------------
/** Everyday words for a problem, and the words the right letter uses. */
const SAID = [[/\babsen(?:t|ce|ces)\b|\b(?:missed|missing|out of|home from) school\b|\babsence note\b/, 'excuse child school excuse'], [/\bover ?charged|\bcharged (?:me )?(?:too much|twice)\b/, 'complain refund complain itemized'], [/\b(?:shut ?offs?|shutting (?:me |us )?off|disconnect\w*|cut (?:me |us )?off)\b/, 'more time pay bill more time'], [/\b(?:condolence|sympathy|sorry for (?:your|her|his|their) loss|someone died|(?:mom|mother|dad|father|husband|wife|son|daughter|dog|cat) (?:died|passed))\b/, 'condolence sympathy'], [/\b(?:nois[ey]|loud|barking|stomping)\b/, 'neighbor noise'], [/\b(?:medical|hospital|doctors?|dentist|er|ambulance) bills?\b/, 'itemized bill hospital lower'], [/\bbill\b.*\b(?:wrong|mistake|error|too (?:high|much)|crazy|huge)\b|\b(?:wrong|mistake|too high)\b.*\bbill\b/, 'itemized bill'], [/\b(?:gym|fitness|yoga|lessons)\b/, 'cancel gym'], [/\b(?:wont|cant|let me|trying to|how to) (?:\w+ )?(?:quit|cancel|leave)\b/, 'cancel'], [/\b(?:casserole|meal|food|dinner|flowers|gift|present|party|help(?:ed|ing)|kindness|visit(?:ing|ed)?)\b.*\bthank|\bthank\w*\b.*\b(?:casserole|meal|food|dinner|flowers|gift|present|party|help\w*|kindness|visit\w*|card)\b/, 'thank someone'], [/\bbull(?:y|ied|ies|ying)\b|\bpick(?:ed|ing) on\b/, 'bullying'], [/\b(?:evict\w*|landlord|apartment)\b.*\b(?:fix|broke\w*|heat|leak\w*|mold|repair)\b/, 'landlord repair'], [/\bdeposit\b/, 'security deposit back'], [/\b(?:scammed|ripped off|broken|defective|refund|money back)\b/, 'refund'], [/\b(?:sick|absent|miss(?:ed|ing)?) (?:from )?school\b/, 'excuse child school'], [/\b(?:quit|quitting|leaving) (?:my )?job\b|\btwo weeks\b/, 'resign'], [/\b(?:insurance|claim)\b.*\b(?:denied|deny|no|refus\w*|wont)\b|\bdenied\b/, 'appeal denied claim'], [/\bcollect(?:or|ors|ions?)\b/, 'debt collector prove'], [/\b(?:sorry|condolence|died|passed away)\b/, 'company death']];
const LEAVE = new Set('the for and my to of an in is it on a i me with that this was are have has wont cant not from about letter write email send need want let do does did how our his her their they we you your please'.split(' '));
/** Letters for these words, closest first: every word when one letter has them all, else what fits the problem best. all: [{ t, w: every word it goes by, n: its name }]. Gives { list, exact }. */
export function findLetters(all, q) {
  const flat = q.toLowerCase().replace(/['’]/g, ''); const cut = (x) => new Set(String(x).toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem)); const typed = flat.split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1 && !LEAVE.has(x)); if (!typed.length) return { list: [], exact: true };
  const pool = all.map((x) => ({ x, name: cut(x.n), body: cut(x.w) })); const df = (k) => pool.filter((p) => p.body.has(k)).length; const near = (set, k, w) => set.has(k) || (w.length > 2 && [...set].some((y) => y.startsWith(w)));
  const score = (p, ws) => ws.reduce((n, w) => { const k = stem(w); const rare = Math.log(1 + pool.length / (1 + df(k))); return n + (near(p.name, k, w) ? rare * 2 : near(p.body, k, w) ? rare : 0); }, 0) * (1 - Math.min(p.name.size, 12) * 0.02);
  const lead = SAID.filter(([re]) => re.test(flat)).flatMap(([, w]) => w.split(' ')); const every = pool.filter((p) => typed.every((w) => near(p.body, stem(w), w) || near(p.name, stem(w), w))); const rank = (l, ws) => l.map((p) => ({ p, s: score(p, ws) })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s);
  if (every.length && !lead.length) return { list: rank(every, typed).map((y) => y.p.x), exact: true };
  const l = rank(pool, [...lead, ...lead, ...typed]); const top = l[0]?.s ?? 0; const list = l.filter((y) => y.s >= top * 0.45 || every.includes(y.p)).slice(0, 12).map((y) => y.p.x); return { list, exact: every.length > 0 };
}
export const GOALS = [
  { id: 'money', name: 'Get money back or fix a bill', icon: 'receipt', has: ['Dispute', 'Refund', 'Complaint', 'Itemized bill'] },
  { id: 'again', name: 'Ask them to change a decision', icon: 'scale', has: ['Appeal'] },
  { id: 'fixed', name: 'Get something repaired', icon: 'wrench', has: ['Repair request', 'Estimate request'] },
  { id: 'stop', name: 'Cancel, leave or give notice', icon: 'log-out', has: ['Cancel', 'Resignation', 'Notice'] },
  { id: 'records', name: 'Get my records', icon: 'file-search', has: ['Records request'] },
  { id: 'ask', name: 'Ask for something', icon: 'message-circle-question', has: ['Request', 'Reference'] },
  { id: 'apply', name: 'Apply for something', icon: 'file-pen-line', has: ['Application'] },
  { id: 'kind', name: 'Say thank you or stay in touch', icon: 'heart-handshake', has: ['Thank you', 'Introduction', 'Congratulations', 'Condolence'] },
  { id: 'agree', name: 'Sell, lend or agree in writing', icon: 'handshake', has: ['Agreement', 'Sale', 'Permission'] },
  { id: 'hand', name: 'Leave instructions or report what happened', icon: 'clipboard-list', has: ['Handover', 'Emergency', 'Report'] },
  { id: 'notes', name: 'Notes and talks', icon: 'notebook-pen', has: ['Other'] },
];
export const goalOf = (tpl) => (tpl.TemplateType === 'Packet' ? 'packet' : GOALS.find((g) => g.has.includes(tpl.Purpose))?.id ?? 'notes');

// ---- Packets -------------------------------------------------------------------------------------------------------------
/** "Only if it fits you" questions, answered from your own records. null = nobody has said. */
export function fitsYou(store, when) {
  let sure = true; for (const [k, want] of Object.entries(json(when))) { const q = store.one('FitQuestions', { FitKey: k }); const t = q?.ReadFromTable && store.tables.get(q.ReadFromTable); if (!t) { sure = null; continue; } if (store.all(t.name).some((r) => passes(store, json(q.ReadFromFilters), t.name, r)) !== !!want) return false; } return sure;
}
/** The files saved on one row: the kind the packet asks for first, and a copy that is safe to share in place of a private one. */
function filesOf(store, part, table, row, since) {
  const t = store.t(table); const named = (part.ColumnsText ?? '').split(',').map((x) => t.byName.get(x.trim())).filter((c) => c?.references === 'Attachments'); if (named.length) return named.map((c) => store.get('Attachments', row[c.name])).filter((a) => a && !a.TrashedAt);
  const on = store.where('Attachments', (a) => a.EntityType === table && a.EntityKey === row.Key && !a.IsReplaced && (!since || !a.DocumentDate || a.DocumentDate >= since)); const kind = on.filter((a) => a.DocumentType === part.DocumentType);
  const linked = t.columns.filter((c) => c.references === 'Attachments' && row[c.name]).map((c) => store.get('Attachments', row[c.name])).filter((a) => a && !a.TrashedAt && !a.IsReplaced); const l = [...new Set([...(kind.length ? kind : part.PartType === 'Photo set' ? [] : on), ...linked])];
  return l.map((a) => (a.IsSensitive && store.one('Attachments', { RedactedFromAttachmentID: a.ID })) || a);
}
/**
 * What a packet needs and which of it you already have, for the record it starts from. Each part: rows (null when Seymour makes the page),
 * files by row, and state: made, have, partly, missing, instead (another paper in its group does the job) or skip (it doesn't fit you).
 */
export function packetParts(store, tpl, start = null, row = null, { year = String(Number(today().slice(0, 4)) - 1) } = {}) {
  const out = store.where('TemplateParts', { TemplateID: tpl.ID }).sort(byOrder).map((p) => {
    const table = p.SourceTable ?? (['File', 'Photo set'].includes(p.PartType) ? 'Attachments' : null); const t = table && store.tables.get(table); const include = p.IncludesTemplateID ? store.get('Templates', p.IncludesTemplateID) : null; const isFile = ['File', 'Photo set'].includes(p.PartType);
    const cols = (p.ColumnsText ?? '').split(',').map((x) => x.trim()).filter((k) => t?.byName.has(k)); const base = { part: p, table: t ? table : null, rows: null, cols, files: new Map(), include, old: 0, state: 'made' }; if (p.AppliesWhen && fitsYou(store, p.AppliesWhen) === false) return { ...base, state: 'skip' }; if (!t || include) return base;
    const filters = json(p.Filters); const words = (p.MatchWords ?? '').toLowerCase().split(/\s*,\s*/).filter(Boolean); const since = p.MonthsBack ? addTo(today(), -p.MonthsBack, 'months') : null; const when = happened(t); const own = t.name === 'Attachments';
    let rows = store.where(table, (r) => belongs(store, p.MatchesRecord, table, r, start, row, filters) && passes(store, filters, table, r, year) && (!own || ((!p.DocumentType || r.DocumentType === p.DocumentType) && !r.IsReplaced && !r.ShreddedDate && (!words.length || words.some((w) => `${r.Name ?? ''} ${r.FileName ?? ''} ${r.Description ?? ''}`.toLowerCase().includes(w))))));
    const all = rows.length; if (since && when) rows = rows.filter((r) => !r[when] || asDay(r[when]) >= since); const files = new Map(rows.map((r) => [r.ID, own ? [r] : isFile ? filesOf(store, p, table, r, when ? null : since) : []]));
    // "The last two" means two rows, or, for an account or another lasting thing, two files on each.
    if (p.HowMany && since && !when) for (const [k, l] of files) files.set(k, l.slice(-p.HowMany)); if (isFile && p.HowMany && !own) rows = rows.slice().sort((a, b) => (files.get(b.ID).length ? 1 : 0) - (files.get(a.ID).length ? 1 : 0)); rows = p.HowMany && since && !when ? sorted(store, table, rows) : isFile && p.HowMany && !own && !when ? rows.slice(0, p.HowMany) : sorted(store, table, rows, p.HowMany);
    const got = isFile ? rows.filter((r) => files.get(r.ID)?.length).length : rows.length; return { ...base, rows, files, old: all - rows.length > 0 && !rows.length ? all : 0, state: !got ? 'missing' : got < rows.length ? 'partly' : 'have' };
  });
  for (const x of out) if (x.part.OneOfGroup && x.state === 'missing' && out.some((y) => y.part.OneOfGroup === x.part.OneOfGroup && ['have', 'partly'].includes(y.state))) x.state = 'instead'; return out;
}
/** What is still to find. Papers that can stand in for each other are asked for once, by the name of their group. */
export function packetNeeds(parts) { const out = new Map(); for (const x of parts) if (x.state === 'missing' && x.part.IsRequired) out.set(x.part.OneOfGroup ?? x.part.ID, { label: x.part.OneOfGroup ?? x.part.Label, part: x.part }); return [...out.values()]; }
/** The cover page: whose it is, the date, and what is inside. */
export function coverPage(store, tpl, start, row, parts) { const inside = parts.filter((x) => x.part.PartType !== 'Cover page' && ['have', 'partly', 'made'].includes(x.state)); return [tpl.Name, row ? store.title(start, row) : null, `From ${store.title('People', store.me())}, ${nice(today())}`, '', 'Inside:', ...inside.map((x, i) => `${i + 1}. ${x.part.Label}`)].filter((x) => x !== null).join('\n'); }
