// Shared by the three Legal modules and by Laws and rights: day counts, rules with their sources, letters from Templates, and safety lines.
import { addTo, asDay, by, daysBetween, flat, holidayOn, homeState, isOpenDay, key, link, list, low, nice, num, org, person, stateName, trim, usd, weekdayOf } from './civic.js';
import { blanks, fill } from '../core/letters.js';

export const full = (d) => /^\d{4}-\d\d-\d\d$/.test(String(d ?? ''));
export const first = (store, id) => { const p = store.get('People', id); return p ? p.KnownBy || p.FirstName || p.LastName : ''; };
export const checked = (d) => (d ? `Checked ${nice(d)}` : 'Not checked yet. Open the page before you count on it');
export const day = (d, today) => (!d ? 'No date yet' : full(d) ? nice(d, { weekday: Math.abs(daysBetween(today, d)) < 60 }) : nice(d));
export const until = (d, today) => { const n = daysBetween(today, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`; };
export const both = (d, today) => `${day(d, today)}, ${until(d, today)}`;
export const other = (store, r) => org(store, r?.OtherPartyOrganizationID ?? r?.WithOrganizationID) || person(store, r?.OtherPartyPersonID ?? r?.WithPersonID) || r?.OtherPartyText || '';
export const amount = (n) => usd(n);

// ---- Counting days ---------------------------------------------------------------------------------------------
/** The federal cooling-off rule counts Saturday as a business day; most other counts don't. The rule's own row says which. */
export const satCounts = (rule) => /saturday counts/i.test(rule?.CountsFrom ?? '');
const counts = (d, sat) => (sat ? weekdayOf(d) !== 0 && !holidayOn(d) : isOpenDay(d));
export const stepDays = (d, n, sat = false) => { let x = d; const way = n < 0 ? -1 : 1; for (let left = Math.abs(n), i = 0; left > 0 && i < 4000; i++) { x = addTo(x, way, 'days'); if (counts(x, sat)) left--; } return x; };
export const shift = (d, n, unit, sat = false) => (/business/i.test(unit ?? '') ? stepDays(d, n, sat) : /hour/i.test(unit ?? '') ? addTo(d, Math.trunc(n / 24), 'days') : addTo(d, n, /week/i.test(unit ?? '') ? 'weeks' : /month/i.test(unit ?? '') ? 'months' : /year/i.test(unit ?? '') ? 'years' : 'days'));
export const span = (n, unit) => `${n} ${low(n === 1 ? String(unit).replace(/s$/, '') : unit)}`;
/** The last day a limit row gives, from the day it counts from. */
export const limitDay = (l, from) => (l && full(from) && l.LimitNumber ? shift(from, num(l.LimitNumber), l.LimitUnit) : null);

/** When you have to speak up by, from the end date and the notice the contract asks for. */
export function cancelBy(store, c) {
  if (!c) return null; const lease = store.where('Leases', { ContractID: c.ID }).find((l) => l.NoticeByDate && l.Status !== 'Ended');
  if (lease) return { date: lease.NoticeByDate, sendBy: lease.NoticeByDate, why: 'The lease has its own notice date.' };
  const must = /receive/i.test(c.NoticeRule ?? ''); const mail = /mail/i.test(c.NoticeMethod ?? '') && c.NoticeMethod !== 'Email'; const n = num(c.NoticeCount);
  if (!full(c.ExpirationDate)) return c.CancelByDate ? { date: c.CancelByDate, sendBy: c.CancelByDate, why: 'You typed this date.' } : { date: null, sendBy: null, open: n > 0, why: n ? `No end date. You can leave any time with ${span(n, c.NoticeUnit)} of notice.` : 'No end date and no notice term is written down.' };
  const date = c.IsCancelByTyped && c.CancelByDate ? c.CancelByDate : n ? shift(c.ExpirationDate, -n, c.NoticeUnit) : c.CancelByDate ?? c.ExpirationDate; const sendBy = must && mail ? addTo(date, -7, 'days') : date;
  return { date, sendBy, must, mail, why: c.IsCancelByTyped && c.CancelByDate ? 'You typed this date.' : n ? `The end date, ${nice(c.ExpirationDate)}, minus ${span(n, c.NoticeUnit)}${/business/i.test(c.NoticeUnit ?? '') ? ', skipping weekends and holidays' : ''}.` : 'The end date. No notice term is written down.' };
}

// ---- Rules for changing your mind ------------------------------------------------------------------------------
/** Every rule row that may fit how, where and what you signed. A "no such right" row is an answer, too. */
export function cancelRules(store, { where, kind, state, price }) {
  const spot = ['Online', 'Phone', 'Mail'].includes(where) ? 'Online' : where; const l = [];
  for (const r of store.all('CancelRules')) {
    if (r.PlaceKey !== 'country:US' && r.PlaceKey !== state) continue; if (r.ForSignedWhere && r.ForSignedWhere !== spot) continue; if (r.ForContractType && r.ForContractType !== kind) continue;
    const left = String(r.NotForContractTypes ?? '').split('\n').includes(kind); const small = r.MinimumPrice && price !== null && price !== undefined && price !== '' && num(price) < num(r.MinimumPrice);
    l.push({ r, fits: r.Allows === 'Yes' && !left && !small, why: left ? `This rule leaves out: ${low(kind)}.` : small ? `This rule starts at ${usd(r.MinimumPrice)}.` : r.Allows === 'Yes' ? '' : r.SaleKindText });
  }
  return l.sort((a, b) => Number(b.fits) - Number(a.fits) || Number(!!b.r.ForContractType) - Number(!!a.r.ForContractType));
}
export const ruleEnd = (r, from) => (r && full(from) && r.CancelCount ? shift(from, num(r.CancelCount), r.CancelUnit, satCounts(r)) : null);
export const ruleMoney = (r, from) => (r && full(from) && r.RefundDays ? shift(from, num(r.RefundDays), r.RefundUnit ?? 'Days', satCounts(r)) : null);

// ---- Letters come from Templates -------------------------------------------------------------------------------
/** Fills a template from a record. What you pass in wins over what the record says. Returns the text and what is still blank. */
export function made(store, tplKey, table, row, set = {}) {
  const tpl = key(store, 'Templates', tplKey); if (!tpl) return { text: '', missing: [], tpl: null };
  const l = blanks(store, tpl, table, row).map((b) => (set[b.key] !== undefined && set[b.key] !== null && set[b.key] !== '' ? { ...b, value: String(set[b.key]) } : b));
  const text = fill(tpl.Body, l).replace(/\*\*/g, '').replace(/^#+ /gm, ''); return { text, tpl, missing: l.filter((b) => !b.value && b.needed).map((b) => low(b.label)), name: tpl.Name };
}
export const stillBlank = (m) => (m.missing.length ? [{ label: 'Still to fill in', value: String(m.missing.length), note: `${list(m.missing.slice(0, 5))}. They are in square brackets in the letter.` }] : []);
export const keepLetter = (m, { table, row, name, to = {}, status = 'Sent', today, replyBy = null, method = null }) => ({ table: 'SentDocuments', set: { Name: name, TemplateID: m.tpl?.ID ?? null, EntityType: table, EntityKey: row?.Key ?? null, FinalText: m.text, Status: status, ...(status === 'Sent' ? { SentDate: today, SentMethod: method ?? 'Certified mail' } : {}), ...(replyBy ? { ReplyDueDate: replyBy } : {}), ...to } });

// ---- Safety ----------------------------------------------------------------------------------------------------
export const hotline = (store) => key(store, 'LegalHelpSites', 'h2-site-hotline');
export const SAFE = 'If you are in danger now, call 911.';
export const safeLines = (store) => { const h = hotline(store); return flat({ label: 'In danger now', value: '911', note: 'Call, or text 911 where your area allows it.' }, h && { label: h.Name, value: h.Phone, note: [h.HoursText, h.CostText].filter(Boolean).join(' ') }); };
export const LEAVE = { label: 'Leave this page: open the weather', url: 'https://www.weather.gov/' };
export const helpSites = (store, types, state = homeState(store)) => store.where('LegalHelpSites', (s) => types.includes(s.HelpType) && ['country:US', state].includes(s.PlaceKey)).sort(by((s) => (s.PlaceKey === state ? 0 : 1)));
export const siteLinks = (l) => l.map((s) => link(s.Name, s.URL)).filter(Boolean);
export const LAWYER = 'This shows what your own records and the listed sources say. It is not legal advice. A legal aid office or a lawyer can tell you what it means for you.';

// ---- Hidden matters --------------------------------------------------------------------------------------------
const HID = (k) => ({ missing: { table: 'RecordMarks', where: [['EntityType', 'is', 'LegalMatters'], ['EntityKey', 'is', k], ['IsHiddenFromHome', 'is', 1]] } });
export const OPENLY = HID('{Key}');
export const OPENLY_OF = HID('{LegalMatterID.Key}');
export const markOf = (store, table, r) => (r ? store.where('RecordMarks', { EntityType: table, EntityKey: r.Key })[0] ?? null : null);
export const matterName = (store, m) => { if (!m) return ''; const k = markOf(store, 'LegalMatters', m); return k?.IsHiddenFromHome ? m.CoverName || 'A private matter' : m.Name; };
export const isHidden = (store, m) => !!markOf(store, 'LegalMatters', m)?.IsHiddenFromHome;

export const sentence = (s) => { const t = trim(s); return t ? `${t}.` : ''; };
export const stateRule = (store, k) => `${stateName(k ?? homeState(store))}`;
export const dated = (l, f) => l.filter((x) => full(f(x))).sort(by((x) => f(x)));
export { asDay };
