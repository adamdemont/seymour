// Money facts from the government: the national savings rate and the official bank list (FDIC), the price index (BLS), refunds the FTC is paying, and how old a website is (the public domain registry).
import { asDay, daysBetween, nice, today } from '../core/dates.js';
import { https, num, plain, round, str, asIs, when } from './keep.js';
import { NoAnswer, serviceOf } from './net.js';

const DAY = 24 * 60; const enc = encodeURIComponent; const list = (x) => (Array.isArray(x) ? x : x ? [x] : []); const many = (n, w) => `${n} ${n === 1 ? w : `${w}s`}`;
/** The rows of every table on a page, as plain words. */
export const tableRows = (html) => [...String(html ?? '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(0, 600).map(([, r]) => [...r.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(([, c]) => (plain(c, 400) ?? '').replace(/\s+/g, ' ').trim()));
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
/** The national averages on the FDIC's page: { day, rates: { Savings: 0.38, ... } }. */
export function readRates(html) {
  const rates = {}; for (const r of tableRows(html)) { const name = r[0]?.replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); const n = num(String(r[1] ?? '').replace('%', '')); if (name && /^(savings|interest checking|money market|\d+ month cd)/i.test(name) && n !== null && n >= 0 && n < 25) rates[name] ??= n; }
  const words = plain(html, 200000) ?? ''; const d = new RegExp(`(?:as of|effective|updated|rates? for|week of|revised)[^.]{0,60}?((?:${MONTHS}) \\d{1,2}, 20\\d\\d)`, 'i').exec(words)?.[1] ?? new RegExp(`((?:${MONTHS}) \\d{1,2}, 20\\d\\d)`).exec(words)?.[1]; return { day: d ? asDay(when(`${d} 12:00`)) : null, rates };
}
const RATE = [[/^savings/i, 'savings', 'National average savings rate'], [/^interest checking/i, 'checking', 'National average interest checking rate'], [/^money market/i, 'money-market', 'National average money market rate'], [/^12 month cd/i, 'cd-12', 'National average rate, 12-month CD']];
const savers = (s) => s.where('Accounts', (a) => ['Savings', 'Money market', 'CD', 'Checking'].includes(a.AccountType) && !a.IsClosed);
export const rate = {
  id: 'fdic-rate', service: 'fdic', name: 'National savings rate', every: 14 * DAY, tools: ['D01/better-rate'], needs: (s) => (savers(s).length ? [{ key: 'national', label: 'The national average' }] : []), missing: () => 'Add a savings account first.', get: (net) => net.text('fdic', 'The national average deposit rates', 'https://www.fdic.gov/national-rates-and-rate-caps'),
  keep(s, x, a, w) { const r = readRates(a); for (const [re, k, label] of RATE) { const n = Object.entries(r.rates).find(([name]) => re.test(name))?.[1]; if (n !== undefined) putFact(s, w, `national-rate-${k}`, { FactKey: `national-rate-${k}`, Label: label, ValueNumber: n, Unit: 'percent', AsOfDate: r.day ?? today(), SourceName: 'FDIC', SourceURL: 'https://www.fdic.gov/national-rates-and-rate-caps' }, 'fdic'); } if (!Object.keys(r.rates).length) throw new Error('No rates on the page.'); },
};
/** One fact, in the row already kept for it. */
function putFact(s, w, key, set, service, same = {}) { const old = s.where('Facts', (f) => f.FactKey === set.FactKey && Object.entries(same).every(([k, v]) => String(f[k]) === v))[0]; const now = { ...set, OutsideServiceID: serviceOf(s, service)?.ID ?? null }; const e = old && Object.entries(now).every(([k, v]) => String(old[k] ?? '') === String(v ?? '')); if (!e) w.put('Facts', old?.Key ?? `live:${key}`, { ...now, FetchedAt: Date.now() }); }

const SERIES = [['CUUR0000SA0', 'all items'], ['CUUR0000SAF11', 'food at home']]; const VOUCH = 'BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.';
/** One year of the index: the yearly average the Bureau gives, else the average of its months once the year is over. */
export function yearAverage(data, year) { const l = data.filter((d) => d.year === String(year)); const m13 = num(l.find((d) => d.period === 'M13')?.value); if (m13) return m13; const m = l.filter((d) => /^M(0\d|1[0-2])$/.test(d.period)).map((d) => num(d.value)).filter((n) => n !== null); return m.length >= 11 && l.some((d) => d.period === 'M12') ? round(m.reduce((a, b) => a + b, 0) / m.length, 1) : null; }
export const prices = {
  id: 'bls-prices', service: 'bls-prices', name: 'The national price index', every: 30 * DAY, tools: ['D02/trends'], needs: (s) => (s.where('CategoryTotals', (c) => String(c.PeriodDate).length === 4).length ? SERIES.map(([key, label]) => ({ key, label })) : []), missing: () => 'Add what your categories cost in two years first.',
  get: (net, { key, label }) => net.json('bls-prices', `The national price index, ${label}`, `https://api.bls.gov/publicAPI/v1/timeseries/data/${key}`),
  keep(s, { key }, a, w) {
    if (a?.status !== 'REQUEST_SUCCEEDED' && /threshold/i.test(String(list(a?.message)[0]))) throw new NoAnswer('failed', 'The Bureau of Labor Statistics has answered all it will today. Try again tomorrow.'); // failed, not busy: the other sites still get asked
    const data = list(a?.Results?.series ?? a?.Results?.[0]?.series)[0]?.data; if (a?.status !== 'REQUEST_SUCCEEDED' || !data?.length) throw new Error(`The Bureau of Labor Statistics said: ${str(list(a?.message)[0], 120) ?? 'nothing'}`); const src = { SourceName: 'Bureau of Labor Statistics', SourceURL: 'https://www.bls.gov/cpi/' }; const years = [...new Set(data.map((d) => d.year))].filter((y) => /^20\d\d$/.test(y)).sort();
    if (key === 'CUUR0000SA0') { for (const y of years) { const n = yearAverage(data, y); if (n) putFact(s, w, `cpi-u:${y}`, { FactKey: 'cpi-u', Label: `National price index, ${y} average`, ValueNumber: n, Unit: '1982-84 = 100', AsOfDate: y, ...src }, 'bls-prices', { AsOfDate: y }); } return; }
    const dec = (y) => num(data.find((d) => d.year === String(y) && d.period === 'M12')?.value); const y = years.filter((q) => dec(q) && dec(q - 1)).at(-1); if (y) putFact(s, w, 'cpi-food', { FactKey: 'cpi-food-at-home-change', Label: 'Food at home, change in the year to December', ValueNumber: round((dec(y) / dec(y - 1) - 1) * 100, 1), Unit: 'percent', AsOfDate: y, ...src }, 'bls-prices');
  },
};
export const VOUCHED = VOUCH;

const orgOf = (s, a) => (a ? s.get('Organizations', a.OrganizationID) : null); const PLAIN = /\b(?:the|bank|n\.?a\.?|national association|fsb|savings|trust|company|co|inc|corp|of)\b|[^a-z0-9 ]/gi;
/** The bank to look for: the one picked, else the first of yours not matched to the list. */
const bankAsked = (v, s) => { const l = s.where('Accounts', (a) => !a.IsClosed && ['Checking', 'Savings', 'Money market', 'CD'].includes(a.AccountType) && a.InsuredBy !== 'NCUA').map((a) => orgOf(s, a)).filter((o) => o && !o.FinancialInstitutionID); return orgOf(s, s.get('Accounts', v.where)) ?? l[0] ?? null; };
const banks = {
  id: 'fdic-bank', service: 'fdic', label: 'Look for your bank on the FDIC list', sends: 'the bank’s name, and nothing about you.', tools: ['D01/insured'],
  ask: (v, s) => { const o = bankAsked(v, s); const name = str(o?.Name, 80); return name ? { key: o.Key, name, org: o.ID } : { say: 'Every bank here is matched. For a credit union, use the NCUA link.' }; },
  get: (net, { name }) => { const w = name.replace(/["\\:()[\]{}*?]/g, ' ').replace(PLAIN, ' ').replace(/\s+/g, ' ').trim() || name; return net.json('fdic', `Insured banks called ${name}`, `https://api.fdic.gov/banks/institutions?search=${enc(`NAME:"${w.toUpperCase()}"`)}&filters=${enc('ACTIVE:1')}&fields=NAME,CERT,CITY,STALP,ZIP,WEBADDR,ACTIVE,ESTYMD&limit=10&format=json`); },
  show(a, s, { org, name }) {
    const l = list(a?.data).map((x) => x?.data ?? x).filter((x) => num(x?.CERT) && str(x.NAME)); return { headline: l.length ? `${l.length === 1 ? 'One insured bank fits' : `${l.length} insured banks fit`} "${name}"` : null, items: l.map((x) => { const cert = String(num(x.CERT)); const fi = s.where('FinancialInstitutions', (f) => f.InstitutionType === 'Bank' && String(f.FDICCertNumber ?? '').replace(/^0+/, '') === cert)[0]; const web = str(x.WEBADDR, 200); return { title: str(x.NAME, 120), sub: [[str(x.CITY, 60), str(x.STALP, 2)].filter(Boolean).join(', '), `Certificate ${cert}`].filter(Boolean).join('. '), note: web ? `Its website on the list: ${web.replace(/^https?:\/\//i, '')}` : '', label: 'It is this one', rows: [...(fi ? [] : [{ table: 'FinancialInstitutions', set: { InstitutionType: 'Bank', FDICCertNumber: cert, Name: str(x.NAME, 120), City: str(x.CITY, 60), StateCode: asIs(x.STALP, 2), ZIPCode: asIs(String(x.ZIP ?? ''), 10), WebsiteURL: web ? https(/^http/i.test(web) ? web : `https://${web}`) : null } }]), { table: 'Organizations', id: org, set: { FinancialInstitutionID: fi ? fi.ID : '@0' } }] }; }), none: `No insured bank has "${name}" in its legal name. An app is not a bank: its site names the bank that holds the money. Look for that name.`, credit: 'From the FDIC’s list of insured banks.' };
  },
};

const domain = (x) => { const m = /^(?:https?:\/\/)?(?:[^@/]*@)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i.exec(String(x ?? '').trim()); if (!m) return null; const p = m[1].toLowerCase().split('.'); return p.slice(p.length > 2 && p.at(-1).length === 2 && /^(co|com|org|net|gov|ac|edu)$/.test(p.at(-2)) ? -3 : -2).join('.'); };
const ago = (d) => { const n = daysBetween(d, today()); return n < 60 ? `${many(n, 'day')} ago` : n < 730 ? `about ${Math.round(n / 30.4)} months ago` : `about ${Math.floor(n / 365.25)} years ago`; };
/** The registries of the most common endings answer faster than the finder at rdap.org, which only points to them. */
const REGISTRY = { com: 'https://rdap.verisign.com/com/v1/domain/', net: 'https://rdap.verisign.com/net/v1/domain/', org: 'https://rdap.publicinterestregistry.org/rdap/domain/' };
/** A domain's public record: its own registry first, then the finder, which turns people away when it is busy. */
export async function domainRecord(net, service, d) { const own = REGISTRY[d.split('.').pop()]; const words = `When ${d} was registered`; if (own) try { return await net.json(service, words, `${own}${enc(d)}`); } catch (e) { if (!(e instanceof NoAnswer) || e.kind !== 'failed') throw e; } return net.json(service, words, `https://rdap.org/domain/${enc(d)}`); }
const age = {
  id: 'site-age', service: 'rdap', label: 'How old is that website?', sends: 'only the name of the website.', tools: ['D04/too-good'], ask: (v, s) => { const d = domain(v.site ?? s.get('FreeOpportunities', v.offer)?.URL); return d ? { key: d, domain: d, what: v.what ?? null } : v.site ? { say: 'That is not a website name yet.' } : null; },
  get: (net, { domain: d }) => domainRecord(net, 'rdap', d),
  show(a, s, { domain: d, what }) {
    const on = (k) => { const e = list(a.events).find((x) => x?.eventAction === k); const t = when(e?.eventDate); return t ? asDay(t) : null; }; const reg = on('registration'); const seller = list(a.entities).find((x) => list(x?.roles).includes('registrar'))?.vcardArray?.[1]; const who = str(list(seller).find((x) => x?.[0] === 'fn')?.[3], 80); const young = reg && daysBetween(reg, today()) < 180;
    return { headline: reg ? `${d} was registered ${ago(reg)}.` : `The registry does not say when ${d} began.`, lines: reg ? [{ label: 'Registered', value: nice(reg), note: young ? 'That is new. Shops and prizes on a new site are a common scam.' : 'An old name is a good sign, not proof. Old names get sold and copied.' }, ...(who ? [{ label: 'Sold by', value: who, note: 'The company that registered the name, not who runs the site' }] : [])] : [], ...(reg ? { items: [{ title: 'Keep this with a scam check', rows: [{ table: 'ScamChecks', set: { Summary: what || `A look at ${d}`, WebsiteDomain: d, DomainRegisteredDate: reg, Verdict: 'Not sure', Channel: 'Website', ReceivedAt: Date.now(), WarningSigns: young ? 'The website is less than six months old' : null } }] }] } : {}), credit: 'From the public registry of website names (RDAP).' };
  },
};

/** The FTC's table of refunds: [{ name, url, month, phone }]. */
export function readRefunds(html) {
  const out = []; for (const [, r] of String(html ?? '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) { const m = /<a\b[^>]*href=["']([^"']*\/enforcement\/refunds\/[^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(r); if (!m) continue; const words = plain(r.replace(/<\/t[dh]>/gi, '. '), 600) ?? ''; const mo = new RegExp(`\\b(${MONTHS}|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\\.? (20\\d\\d)\\b`, 'i').exec(words); const iso = /datetime=["'](20\d\d-\d\d)/.exec(r)?.[1] ?? /\b(20\d\d-\d\d)-\d\d\b/.exec(words)?.[1]; const t = iso ? null : mo && when(`${mo[1].slice(0, 3)} 15, ${mo[2]} 12:00`);
    const url = https(m[1].startsWith('/') ? `https://www.ftc.gov${m[1]}` : m[1]); const name = str(plain(m[2]), 160); if (url && name && !out.some((x) => x.url === url)) out.push({ name, url, month: iso ?? (t ? asDay(t).slice(0, 7) : null), phone: /\b(?:1-)?\d{3}-\d{3}-\d{4}\b/.exec(words)?.[0] ?? null }); } return out;
}
const GENERIC = new Set('settlement settlements company group inc llc america american national financial services health home homes credit data the and refund refunds media auto motor'.split(' ')); const names = (s) => new Set([...s.all('Organizations'), ...s.all('Brands')].map((o) => o.Name).concat(s.all('Transactions').map((t) => t.PayeeName)).filter(Boolean).flatMap((n) => n.toLowerCase().match(/[a-z&]{4,}/g) ?? []).filter((w) => !GENERIC.has(w)));
const refunds = {
  id: 'ftc-refunds', service: 'ftc-refunds', label: 'See the refunds the FTC is paying', sends: 'nothing about you. The names are compared here.', tools: ['D04/settle'], ask: () => ({ key: 'all' }), get: async (net) => { const l = readRefunds(await net.text('ftc-refunds', 'The refunds the FTC is paying', 'https://www.ftc.gov/enforcement/refunds')); if (!l.length) throw new Error('No refunds on the page.'); return l; },
  show(l, s) {
    const mine = names(s); const fits = (r) => (r.name.toLowerCase().match(/[a-z&]{4,}/g) ?? []).some((w) => mine.has(w)); const all = l.map((r) => ({ ...r, fit: fits(r) })).sort((a, b) => Number(b.fit) - Number(a.fit) || (a.month < b.month ? 1 : a.month > b.month ? -1 : 0)); const n = all.filter((r) => r.fit).length; const had = new Set(s.where('FreeOpportunities', (o) => o.URL).map((o) => o.URL));
    return { headline: n ? `${n === 1 ? 'One name looks' : `${n} names look`} like something you have dealt with` : `${l.length} refund programs, and none has a name you know`, items: all.slice(0, 30).map((r) => ({ title: r.name, url: r.url, sub: [r.fit ? 'You have dealt with a name like this' : null, r.month ? `Last news ${nice(r.month)}` : null, r.phone].filter(Boolean).join('. '), ...(had.has(r.url) ? { done: true, rows: [] } : { rows: [{ table: 'FreeOpportunities', set: { Name: `FTC refund: ${r.name}`, OpportunityType: 'Refund', URL: r.url, Phone: r.phone, Status: 'Found', FoundThrough: 'Federal Trade Commission', CheckedDate: today() } }] }) })), credit: 'From the Federal Trade Commission. It never asks for money or your account number to send a refund.' };
  },
};
export const jobs = [rate, prices];
export const lookups = [banks, age, refunds];
