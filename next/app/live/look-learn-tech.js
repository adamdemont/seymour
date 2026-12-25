// Outside facts for the technology modules: breaches, leaked passwords, flaws under attack, end of support, two-step choices, scam alerts, releases, domains and manuals.
// Whole public lists are read and compared here, so no site learns which accounts, devices or apps you have.
import { addTo, asDay, clock, today } from '../core/dates.js';
import { feedLinks, keepPosts, parseFeed } from './feeds.js';
import { https, num, plain, str } from './keep.js';
import { NoAnswer } from './net.js';
import { base, findLinks, hostOf, sha1 } from '../modules/security.js';

const DAY = 24 * 60; const enc = encodeURIComponent; const list = (x) => (Array.isArray(x) ? x : []);
const day = (v) => { const m = /^(\d{4}-\d\d-\d\d)/.exec(typeof v === 'string' ? v : ''); return m && Number.isFinite(Date.parse(m[1])) ? m[1] : null; };
const shown = (d) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : null);
const PRETEND = /(^|\.)(example\.(com|org|net|edu|gov)|example|test|invalid|localhost)$/i;
/** The part of a web address someone registers, or null for pretend and numeric ones. */
export const siteOf = (v) => { const h = hostOf(v)?.host?.replace(/^www\./, ''); if (!h || /^\d+(\.\d+){3}$/.test(h) || PRETEND.test(h)) return null; return base(h); };
const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const numbers = (t) => (String(t ?? '').match(/\d+/g) ?? []).map(Number);
const orNone = async (f, none = null) => { try { return await f(); } catch (e) { if (e instanceof NoAnswer && e.kind === 'none') return none; throw e; } };

/* ---- Breaches (Have I Been Pwned) ---- */
const open = (s) => s.all('OnlineAccounts').filter((a) => !['Closed', 'Service shut down'].includes(a.Status)); const domainOf = (a) => siteOf(a.DomainName ?? a.WebsiteURL);
const TOOK = { TookPasswords: /password/i, TookIDNumbers: /social security|government issued id|passport|driver|tax(payer)? id|national id/i, TookPaymentDetails: /credit card|bank account|payment (method|detail|card)|card (cvv|data)/i, TookBirthdates: /dates? of birth/i, TookPhoneNumbers: /phone number/i, TookHealthInfo: /health|medical|diagnos/i, TookSecurityAnswers: /security question/i };
export const breachRow = (b) => { const kinds = list(b.DataClasses).map((x) => str(x, 60)).filter(Boolean); return { BreachKey: str(b.Name, 100), Name: str(b.Title, 200) ?? str(b.Name, 100), DomainName: str(b.Domain, 200)?.toLowerCase() ?? null, BreachDate: day(b.BreachDate), ListedDate: day(b.AddedDate), PeopleAffected: num(b.PwnCount), TakenText: str(kinds.join(', '), 900), ...Object.fromEntries(Object.entries(TOOK).map(([k, re]) => [k, kinds.some((x) => re.test(x)) ? 1 : 0])), IsConfirmed: b.IsVerified ? 1 : 0, IsSensitive: b.IsSensitive ? 1 : 0, Summary: str(plain(b.Description), 1500), SourceName: 'Have I Been Pwned', SourceURL: `https://haveibeenpwned.com/Breach/${enc(b.Name)}` }; };
export const breaches = {
  id: 'breach-list', service: 'hibp-breaches', name: 'Data breaches', every: 7 * DAY, tools: ['L04/breach'],
  needs: (s) => (open(s).some(domainOf) ? [{ key: 'all', label: 'The public list' }] : []), missing: () => 'Add an account with its web address first. Then new breaches there show here.',
  get: (net) => net.json('hibp-breaches', 'The whole list of known breaches', 'https://haveibeenpwned.com/api/v3/breaches'),
  keep(s, x, a, w) {
    const real = list(a).filter((b) => str(b?.Name) && !b.IsFabricated && !b.IsSpamList && !b.IsRetired && !b.IsMalware && !b.IsStealerLog); const keys = new Set(); const by = new Map();
    for (const c of open(s)) { const d = domainOf(c); if (d) by.set(d, [...(by.get(d) ?? []), c]); }
    const put = (b) => { const key = `hibp:${str(b.Name, 100)}`; keys.add(key); return w.put('DataBreaches', key, breachRow(b)); };
    for (const b of real) {
      const mine = by.get(siteOf(b.Domain)) ?? []; const when1 = day(b.BreachDate); const added = day(b.AddedDate) ?? when1; if (!when1) continue;
      // An account opened later, or with a password changed since, was not caught in it.
      const hit = mine.filter((c) => !(c.OpenedDate && c.OpenedDate > when1) && !(c.LastPasswordChangeDate && c.LastPasswordChangeDate > when1)); if (!hit.length) continue; const row = put(b);
      for (const c of hit) if (!s.one('BreachMatches', { DataBreachID: row.ID, OnlineAccountID: c.ID })) w.put('BreachMatches', `${row.Key}:${c.Key}`, { DataBreachID: row.ID, OnlineAccountID: c.ID, MatchedOn: 'Website', NoticeDate: added }, { first: { Status: 'New', ActByDate: addTo(today(), 3, 'day') } });
    }
    for (const b of real.filter((b) => b.IsVerified && !b.IsSensitive).sort((p, q) => (String(p.AddedDate) < String(q.AddedDate) ? 1 : -1)).slice(0, 12)) put(b);
    const used = new Set(s.all('BreachMatches').map((m) => m.DataBreachID)); w.sweep('DataBreaches', (b) => b.Key.startsWith('hibp:') && !used.has(b.ID), keys);
  },
};

/* ---- One password, asked with five characters of its scramble ---- */
const leakedPassword = {
  id: 'password-leaked', service: 'hibp-passwords', label: 'Ask the full list', sends: 'five characters of its scramble. Never the password, and nothing is saved.', tools: ['L04/leaked'],
  ask: (v) => { const p = typeof v.pw === 'string' ? v.pw : ''; if (!p) return { say: 'Type a password above first.' }; const h = sha1(p).toUpperCase(); return { key: h, start: h.slice(0, 5), rest: h.slice(5) }; },
  async get(net, { start, rest }) { const t = await net.text('hibp-passwords', 'Leaked passwords that share five characters of a scramble', `https://api.pwnedpasswords.com/range/${start}`); if (!/^[0-9A-F]{35}:\d+/m.test(t)) throw new NoAnswer('failed', 'The list sent something Seymour could not read.'); const m = new RegExp(`^${rest}:(\\d+)`, 'm').exec(t); return { times: m ? Number(m[1]) : 0 }; },
  show: ({ times }) => ({ headline: times ? `Yes. It was in known leaks ${times.toLocaleString('en-US')} ${times === 1 ? 'time' : 'times'}` : 'Not on the list of known leaks', lines: [times ? { label: 'What to do', value: 'Stop using it everywhere', note: 'Thieves try every password on this list. Make a new one for each account, in a password manager.' } : { label: 'What that means', value: 'Good, but not proof', note: 'A short or guessable password is still weak, and a new leak can happen tomorrow.' }], credit: 'Checked with Pwned Passwords from Have I Been Pwned.' }),
};

/* ---- Flaws under attack (CISA) ---- */
const parts = (t) => String(t ?? '').split(/,|\/| and | or |&/).map(norm).filter(Boolean); const makerOf = (s, m) => s.get('Brands', m?.BrandID)?.Name ?? s.get('Organizations', m?.ManufacturerOrganizationID)?.Name ?? null;
/** What you have that a flaw names: [{ HardwareItemID, SoftwareProductID, MatchedOn, Confidence, key }]. */
export function flawHits(s, v, since) {
  const out = []; const vendor = norm(v.vendorProject); const names = parts(v.product); const whole = norm(v.product);
  const devices = s.all('HardwareItems').filter((h) => ['In use', 'Stored', 'Lent out', 'Being repaired'].includes(h.Status));
  for (const h of devices) { const m = s.get('HardwareModels', h.HardwareModelID); const maker = norm(makerOf(s, m)); if (!m || !maker || !(maker.startsWith(vendor) || vendor.startsWith(maker))) continue; const ids = [m.ModelNumber, m.Name].map((x) => norm(x).replace(/ /g, '')).filter((x) => x.length >= 4 && /\d/.test(x)); if (ids.some((id) => whole.replace(/ /g, '').includes(id))) out.push({ HardwareItemID: h.ID, MatchedOn: 'Model', Confidence: 'Likely', key: h.Key }); }
  if (day(v.dateAdded) < since) return out;
  const used = new Set(s.where('SoftwareInstallations', (i) => i.Status !== 'Removed' && devices.some((h) => h.ID === i.HardwareItemID)).map((i) => i.SoftwareProductID));
  for (const id of used) {
    const p = s.get('SoftwareProducts', id); const n = norm(p?.Name); if (!n) continue; const same = names.includes(n) || whole === n || `${vendor} ${whole}` === n || (n === vendor && !/plug ?in|theme|extension/i.test(v.product ?? '')) || (/^google chrome$|^chrome$/.test(n) && /chromium/.test(whole)); if (!same) continue;
    // A system that updated itself after the flaw was listed already has the fix.
for (const i of s.where('SoftwareInstallations', (x) => x.SoftwareProductID === id && x.Status !== 'Removed' && devices.some((h) => h.ID === x.HardwareItemID))) if (!(i.UpdatedDate && i.UpdatedDate > day(v.dateAdded))) out.push({ HardwareItemID: i.HardwareItemID, SoftwareProductID: id, MatchedOn: 'Product name', Confidence: 'Possible', key: `${s.get('HardwareItems', i.HardwareItemID).Key}:${p.Key}` });
  }
  return out;
}
export const flaws = {
  id: 'attacked-flaws', service: 'cisa-kev', name: 'Flaws under attack', every: 3 * DAY, tools: ['L04/urgent'],
  needs: (s) => (s.all('SoftwareInstallations').length || s.all('HardwareItems').some((h) => h.HardwareModelID) ? [{ key: 'all', label: 'The public list' }] : []), missing: () => 'Add your devices and the systems they run first. Then flaws that touch them show here.',
  get: (net) => net.json('cisa-kev', 'The whole list of flaws under attack', 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'),
  keep(s, x, a, w) {
    const since = addTo(today(), -120, 'day'); const per = new Map(); const all = list(a?.vulnerabilities).filter((v) => /^CVE-\d{4}-\d+$/.test(v?.cveID ?? '') && day(v.dateAdded)).sort((p, q) => (p.dateAdded < q.dateAdded ? 1 : -1)); if (!all.length) throw new NoAnswer('failed', 'The list came back empty.');
    for (const v of all) {
      const hits = flawHits(s, v, since).filter((h) => (per.get(h.key) ?? 0) < 3); if (!hits.length) continue; for (const h of hits) per.set(h.key, (per.get(h.key) ?? 0) + 1); const link = https(/https?:\/\/[^\s;]+/.exec(v.notes ?? '')?.[0]);
      const old = s.where('SecurityAdvisories', (r) => r.CVEID === v.cveID)[0];
      const row = w.put('SecurityAdvisories', old?.Key ?? `kev:${v.cveID}`, { CVEID: v.cveID, Name: str(v.vulnerabilityName, 200) ?? v.cveID, Description: str(v.shortDescription, 1500), AdvisoryURL: link ?? `https://nvd.nist.gov/vuln/detail/${v.cveID}`, IsUnderAttack: 1, AddedToAttackListDate: day(v.dateAdded), VendorName: str(v.vendorProject, 120), ProductName: str(v.product, 160), WhatToDo: 'Install the newest update from the maker. If there is none, stop using it.', UsedByRansomware: /^known$/i.test(v.knownRansomwareCampaignUse ?? '') ? 1 : 0, FixByDate: day(v.dueDate) });
      for (const { key, ...h } of hits) if (!s.where('AdvisoryMatches', (m) => m.SecurityAdvisoryID === row.ID && m.HardwareItemID === h.HardwareItemID && (m.SoftwareProductID ?? null) === (h.SoftwareProductID ?? null)).length) w.put('AdvisoryMatches', `${row.Key}:${key}`, { SecurityAdvisoryID: row.ID, ...h, Status: 'New', UpdateByDate: addTo(today(), 7, 'day') });
    }
  },
};

/* ---- Versions and the day updates stop (endoflife.date) ---- */
const LIFE = 'https://endoflife.date/api/v1/products'; const ALSO = { 'windows 10': 'windows', 'windows 11': 'windows', 'microsoft windows': 'windows', 'mac os': 'macos', 'google chrome': 'chrome', 'mozilla firefox': 'firefox', 'raspberry pi os': 'raspbian', 'node js': 'nodejs', 'microsoft office': 'office', chromeos: 'chrome-os' };
const following = (s) => { const on = new Set(s.where('SoftwareInstallations', (i) => i.Status !== 'Removed').map((i) => i.SoftwareProductID)); return s.all('SoftwareProducts').filter((p) => on.has(p.ID) && siteOf(p.WebsiteURL ?? 'none.org')); };
/** A version the way people say it: 11 (25H2), 15, 3.13. The Windows editions for companies are left out. */
export function versionName(slug, r) { const n = str(r?.name, 60); if (!n) return null; if (slug !== 'windows') return n.replace(/-lts$/i, ''); const m = /^(\d+)-(\w+?)(?:-(w|e|lts|iot-lts))?$/i.exec(n); return m ? (m[3] && m[3].toLowerCase() !== 'w' ? null : `${m[1]} (${m[2].toUpperCase()})`) : n; }
export const support = {
  id: 'support-dates', service: 'endoflife', name: 'Versions and end of support', every: 7 * DAY, tools: ['L02/updates', 'L02/systems'],
  needs: (s) => (following(s).length ? [{ key: 'all', label: 'Your systems and apps' }] : []), missing: () => 'Add a device and the system it runs first.',
  async get(net, x, s) {
    const a = await net.json('endoflife', 'The names on the list', `${LIFE}/`); const names = new Map(); for (const p of list(a?.result ?? a)) { const slug = str(p?.name, 80); if (!slug || !/^[a-z0-9.-]+$/.test(slug)) continue; for (const n of [slug, p.label, ...list(p.aliases)]) { const k = norm(n); if (k && !names.has(k)) names.set(k, slug); } } if (!names.size) throw new NoAnswer('failed', 'The list came back empty.');
    const out = new Map(); for (const p of following(s)) { const n = norm(p.Name); const slug = ALSO[n] ?? names.get(n); if (!slug || out.has(slug) || out.size >= 12) continue; const r = await orNone(() => net.json('endoflife', `Versions of ${p.Name}`, `${LIFE}/${slug}/`)); if (r) out.set(slug, r.result ?? r); }
    return { products: [...out], names: Object.fromEntries(following(s).map((p) => [p.Key, ALSO[norm(p.Name)] ?? names.get(norm(p.Name)) ?? null])) };
  },
  keep(s, x, a, w) {
    const got = new Map(a.products); for (const p of following(s)) {
      const slug = a.names[p.Key]; const d = got.get(slug); if (!d) continue; const page = https(d.links?.html) ?? `https://endoflife.date/${slug}`; const mine = s.where('SoftwareVersions', { SoftwareProductID: p.ID }); const inUse = new Set(s.where('SoftwareInstallations', { SoftwareProductID: p.ID }).map((i) => i.SoftwareVersionID)); let n = 0;
      for (const r of list(d.releases)) {
        const name = versionName(slug, r); if (!name) continue; const at = numbers(name); const ends = day(r.eolFrom); const released = day(r.releaseDate); if (released && released > today()) continue; const facts = { EndOfSupportDate: ends, IsLTS: r.isLts ? 1 : 0, SupportSourceURL: page, SupportCheckedDate: today() }; const key = `eol:${slug}:${name}`.slice(0, 120);
        const same = mine.filter((v) => { const b = numbers(v.VersionNumber); return b.length && b.every((q, i) => i >= at.length || q === at[i]) && b.length >= at.length; });
        for (const v of same) if (v.Key !== key && ends && (v.SupportSourceURL?.includes('endoflife.date') || !v.EndOfSupportDate)) w.put('SoftwareVersions', v.Key, { EndOfSupportDate: ends, SupportSourceURL: page, SupportCheckedDate: today() });
        const had = same.some((v) => v.Key !== key && numbers(v.VersionNumber).join() === at.join()); if (had || (n >= 6 && !same.some((v) => inUse.has(v.ID)))) continue; n++;
        w.put('SoftwareVersions', key, { SoftwareProductID: p.ID, VersionNumber: name, ReleaseChannel: 'Stable', ReleaseDate: released, CodeName: str(r.codename, 80), ExtendedSupportEndDate: day(r.eoesFrom), ReleaseNotesURL: https(r.latest?.link), ChangesText: str(r.latest?.name) && norm(r.latest.name) !== norm(name) ? `Its newest update is ${str(r.latest.name, 40)}${day(r.latest.date) ? `, from ${shown(day(r.latest.date))}` : ''}.` : null, ...facts });
      }
    }
  },
};

/* ---- What each site offers for signing in (2FA Directory) ---- */
export const directory = (a) => { const by = new Map(); for (const [name, x] of Array.isArray(a) ? a : Object.entries(a ?? {}).map(([k, v]) => [v?.name ?? k, { domain: k, ...v }])) { if (!x || typeof x !== 'object') continue; const kinds = list(x.tfa ?? x.methods).map(String); const row = { name: str(name, 120), offers: kinds.some((k) => /totp|u2f|custom/i.test(k)) ? 'Yes' : kinds.length ? 'Text codes only' : 'No', url: https(x.documentation) }; for (const d of [x.domain, ...list(x['additional-domains'])]) if (typeof d === 'string') by.set(d.toLowerCase(), row); } return by; };
export const signIns = {
  id: 'sign-in-choices', service: 'twofactor-directory', name: 'Two-step choices', every: 30 * DAY, tools: ['L04/two-step'],
  needs: (s) => (open(s).some(domainOf) ? [{ key: 'all', label: 'The public directory' }] : []), missing: () => 'Add an account with its web address first.',
  get: (net) => net.json('twofactor-directory', 'The whole directory of sites with a second step', 'https://api.2fa.directory/v3/tfa.json'),
  keep(s, x, a, w) { const by = directory(a); if (by.size < 50) throw new NoAnswer('failed', 'The directory came back empty.'); for (const c of open(s)) { const d = domainOf(c); const r = d && (by.get(hostOf(c.DomainName ?? c.WebsiteURL).host.replace(/^www\./, '')) ?? by.get(d)); if (!r || (c.OffersTwoStep && c.OffersTwoStep === r.offers && c.OfferCheckedDate > addTo(today(), -25, 'day'))) continue; if (c.OffersTwoStep && !c.OfferCheckedDate) continue; w.put('OnlineAccounts', c.Key, { OffersTwoStep: r.offers, OfferCheckedDate: today() }); w.fill('OnlineAccounts', s.get('OnlineAccounts', c.ID), { SignInHelpURL: r.url }); } },
};

/* ---- Scam alerts (Federal Trade Commission) ---- */
const ALERTS = 'https://consumer.ftc.gov/blog/gd-rss.xml';
export const alerts = {
  id: 'scam-alerts', service: 'ftc-alerts', name: 'Scam alerts', every: DAY, tools: ['L04/current'], needs: () => [{ key: 'all', label: 'New alerts' }],
  async get(net) { const t = await net.text('ftc-alerts', 'The newest consumer alerts', ALERTS); if (/<(rss|feed|rdf)/i.test(t.slice(0, 2000))) return parseFeed(t, { url: ALERTS, most: 40 }); const next = feedLinks(t, ALERTS)[0]; if (!next) throw new NoAnswer('failed', 'The alerts page sent something Seymour could not read.'); return parseFeed(await net.text('ftc-alerts', 'The newest consumer alerts', next.url), { url: next.url, most: 40 }); },
  // Marked as offered, so the general feed reader leaves it alone until someone follows it.
  keep(s, x, a, w) { const src = w.put('Sources', 'ftc-alerts', { Name: 'Federal Trade Commission' }, { first: { SourceKind: 'Government office', WebsiteURL: 'https://consumer.ftc.gov/consumer-alerts' } }); const feed = w.put('Feeds', 'ftc-alerts', { SourceID: src.ID, FeedURL: ALERTS }, { first: { Name: 'FTC consumer and scam alerts', FeedType: 'Government', FeedFormat: 'RSS', Status: 'Offered', WebsiteURL: 'https://consumer.ftc.gov/consumer-alerts' } }); keepPosts(s, w, feed, a, { type: 'Official notice', most: 25 }); },
};

/* ---- Releases of projects you follow, from their public feeds ---- */
/** The release feed of a project page on GitHub, GitLab or Codeberg. */
export function releaseFeed(url) { const m = /^https:\/\/(?:www\.)?(github\.com|gitlab\.com|codeberg\.org)\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(String(url ?? '').trim()); if (!m) return null; const [, host, who, what] = m; const home = `https://${host.toLowerCase()}/${who}/${what}`; return { home, name: what, feed: host.toLowerCase() === 'github.com' ? `${home}/releases.atom` : host.toLowerCase() === 'gitlab.com' ? `${home}/-/tags?format=atom` : `${home}/releases.rss` }; }
const TRIAL = /\b(alpha|beta|rc|preview|nightly|dev|pre)[\s.\d-]*\b/i;
export const releasesOf = (feed) => feed.items.map((i) => { const tag = decodeURIComponent(/\/(?:tag|tags)\/([^/?#]+)$/.exec(i.url ?? '')?.[1] ?? ''); const v = /\d+(?:\.\d+)*/.exec(tag || i.title)?.[0]; return { title: i.title, tag, version: v, at: i.at ?? i.updated, url: i.url, trial: TRIAL.test(tag.replace(/[-_]/g, ' ')) || TRIAL.test(i.title.replace(/[-_]/g, ' ')), text: i.summary }; }).filter((r) => r.version || r.title);
const askReleases = async (net, r) => { const f = parseFeed(await net.text('project-releases', `Releases of ${r.name}`, r.feed), { url: r.feed, most: 20 }); return { releases: releasesOf(f) }; };
export const releases = {
  id: 'project-releases', service: 'project-releases', name: 'New releases', every: 7 * DAY, atMost: 15, tools: ['L02/project'],
  needs: (s) => s.where('Repositories', (r) => !r.IsArchived && r.Visibility !== 'Private' && releaseFeed(r.URL)).map((r) => ({ key: r.Key, row: r, label: r.Name })), missing: () => 'Add a project with its page on GitHub, GitLab or Codeberg first.',
  get: (net, { row }) => orNone(() => askReleases(net, releaseFeed(row.URL)), { releases: [] }),
  keep(s, { row }, a, w) { const top = a.releases.find((r) => !r.trial && r.at) ?? a.releases.find((r) => r.at); if (!top) return; let v = null; if (row.SoftwareProductID && top.version) { const had = s.where('SoftwareVersions', { SoftwareProductID: row.SoftwareProductID, VersionNumber: top.version })[0]; v = w.put('SoftwareVersions', had?.Key ?? `release:${row.Key}:${top.version}`.slice(0, 120), { SoftwareProductID: row.SoftwareProductID, VersionNumber: top.version, ReleaseChannel: top.trial ? 'Preview' : 'Stable', ReleaseDate: asDay(top.at), ReleaseNotesURL: https(top.url) }); } w.put('Repositories', row.Key, { LastReleaseDate: asDay(top.at), ...(v ? { LatestVersionID: v.ID } : {}) }); },
};
const project = {
  id: 'project-look', service: 'project-releases', label: 'Read its releases', sends: 'the address of the project.', tools: ['L02/project'],
  ask: (v) => { const r = releaseFeed(v.url); return r ? { key: r.home, ...r } : v.url ? { say: 'That works for a project page on GitHub, GitLab or Codeberg.' } : { say: 'Paste the project\'s page above first.' }; },
  get: (net, x) => orNone(() => askReleases(net, x), { releases: [] }),
  show: (a, s, x) => ({ headline: a.releases[0]?.at ? `${x.name}: last release ${shown(asDay(a.releases[0].at))}` : null, items: [...a.releases.slice(0, 6).map((r) => ({ title: r.title, sub: [r.at && shown(asDay(r.at)), r.trial && 'A test version'].filter(Boolean).join('. '), url: r.url })), ...(s.where('Repositories', (r) => releaseFeed(r.URL)?.home === x.home).length ? [] : [{ title: `Follow ${x.name}`, sub: 'New releases are checked once a week.', label: 'Follow', rows: [{ table: 'Repositories', set: { Name: x.name, URL: x.home, Relationship: 'Following', Visibility: 'Public', ...(a.releases[0]?.at ? { LastReleaseDate: asDay(a.releases[0].at) } : {}) } }] }])], none: 'It has no releases yet, or it is private.', credit: 'From the project\'s own release feed.' }),
};

/* ---- Domains: who has one, since when, and what its records say ---- */
const rdap = async (net, service, d) => { const a = await orNone(() => net.json(service, `When ${d} was registered`, `https://rdap.org/domain/${d}`)); if (!a) return null; const on = (k) => day(list(a.events).find((e) => e?.eventAction === k)?.eventDate); const who = list(a.entities).find((e) => list(e?.roles).includes('registrar')); return { registered: on('registration'), expires: on('expiration'), changed: on('last changed'), registrar: str(list(who?.vcardArray?.[1]).find((q) => q?.[0] === 'fn')?.[3], 120), locked: list(a.status).some((q) => /transfer prohibited/i.test(q)), signed: a.secureDNS?.delegationSigned === true }; };
const siteAge = {
  id: 'link-age', service: 'rdap', label: 'See how old the site is', sends: 'only the site\'s name, never the whole link. The link is not opened.', tools: ['L04/link'],
  ask: (v) => { const t = String(v.t ?? '').trim(); if (!t) return { say: 'Paste a link above first.' }; const link = findLinks(t)[0] ?? t; const d = siteOf(link); return d ? { key: d, d, link } : { say: 'There is no site name in that to look up.' }; },
  get: (net, { d }) => rdap(net, 'rdap', d),
  show(a, s, { d, link }) {
    if (!a?.registered) return { headline: `No date is published for ${d}`, lines: [{ label: 'What to do', value: 'Do not count that as a good sign', note: 'Some countries do not publish it.' }] }; const n = Math.round((Date.parse(today()) - Date.parse(a.registered)) / 864e5); const old = s.where('ScamChecks', (x) => x.WebsiteDomain && siteOf(x.WebsiteDomain) === d)[0];
    return { headline: n < 90 ? `Careful. ${d} is only ${n} ${n === 1 ? 'day' : 'days'} old` : n < 365 ? `${d} is less than a year old` : `${d} has been registered since ${shown(a.registered)}`, lines: [{ label: 'Registered', value: shown(a.registered) }, ...(a.registrar ? [{ label: 'Sold by', value: a.registrar }] : []), { label: 'What that proves', value: n < 90 ? 'A bad sign' : 'Not much by itself', note: n < 90 ? 'Fake shops and banks are often only days old.' : 'An old site can be sold or broken into. Look at the name too.' }], items: [{ title: 'Keep the date', sub: 'The tool above uses it the next time you paste this site.', label: 'Save', rows: [old ? { table: 'ScamChecks', id: old.ID, set: { DomainRegisteredDate: a.registered } } : { table: 'ScamChecks', set: { ReceivedAt: clock.now(), Channel: 'Website', Summary: `Checked a link to ${d}`, WebsiteDomain: d, LinkURL: str(link, 400), DomainRegisteredDate: a.registered } }] }], credit: 'From the public registry of site names.' };
  },
};
const mineOnly = (s, id) => { const row = s.get('Domains', id); const d = siteOf(row?.Name); return !row ? { say: 'Pick a domain above first.' } : d ? { key: d, d, row } : { say: 'That is a pretend address, so there is nothing to look up.' }; };
const domain = {
  id: 'domain-dates', service: 'rdap', label: 'Look up its dates', sends: 'only the domain name.', tools: ['L02/site', 'L03/records'], ask: (v, s) => mineOnly(s, v.domain), get: (net, { d }) => rdap(net, 'rdap', d),
  show: (a, s, { d, row }) => (!a ? { none: 'Nobody has registered that name, or its registry does not publish it.' } : { headline: a.expires ? `${d} is paid until ${shown(a.expires)}` : `${d} has no end date published`, lines: [['Registered', shown(a.registered)], ['Sold by', a.registrar], ['Transfer lock', a.locked ? 'On' : 'Off'], ['Signed records (DNSSEC)', a.signed ? 'Yes' : 'No']].filter(([, v]) => v).map(([label, value]) => ({ label, value })), items: [{ title: `Save these on ${row.Name}`, label: 'Save', rows: [{ table: 'Domains', id: row.ID, set: { ...(a.registered ? { RegisteredDate: a.registered } : {}), ...(a.expires ? { ExpirationDate: a.expires } : {}), IsTransferLocked: a.locked ? 1 : 0, HasDNSSEC: a.signed ? 1 : 0, CheckedAt: clock.now() } }] }], credit: 'From the public registry of site names.' }),
};
const certificate = {
  id: 'domain-certificate', service: 'cert-log', label: 'Look up its certificate', sends: 'only the domain name.', tools: ['L02/site', 'L03/records'], ask: (v, s) => mineOnly(s, v.domain), get: (net, { d }) => net.json('cert-log', `Certificates for ${d}`, `https://crt.sh/?Identity=${enc(d)}&match==&output=json&exclude=expired&deduplicate=Y`),
  show(a, s, { d, row }) {
    const l = list(a).map((c) => ({ names: String(c.name_value ?? '').split('\n').map((x) => str(x, 200)).filter(Boolean), from: day(c.not_before), to: day(c.not_after), by: str(/O="?([^",]+)/.exec(c.issuer_name ?? '')?.[1], 120) })).filter((c) => c.to && c.to >= today()).sort((p, q) => (p.to < q.to ? 1 : -1)); const main = l.find((c) => c.names.includes(d) || c.names.includes(`www.${d}`)); const others = [...new Set(l.flatMap((c) => c.names))].filter((n) => n !== d && n !== `www.${d}`).slice(0, 12);
    return { headline: main ? `The certificate for ${d} is good until ${shown(main.to)}` : null, lines: [...(main?.by ? [{ label: 'Given by', value: main.by }] : []), ...(others.length ? [{ label: 'Other names with a certificate', value: String(others.length), note: `${others.join(', ')}. Anyone can see these.` }] : [])], items: main ? [{ title: `Save the date on ${row.Name}`, label: 'Save', rows: [{ table: 'Domains', id: row.ID, set: { WebsiteCertificateEndDate: main.to, CheckedAt: clock.now() } }] }] : [], none: 'No certificate that still works is on the public log.', credit: 'From crt.sh, the public log of certificates.' };
  },
};
const TYPES = { 1: 'A', 2: 'NS', 5: 'CNAME', 15: 'MX', 16: 'TXT', 28: 'AAAA', 257: 'CAA' }; const usedFor = (type, host, v) => (type === 'MX' ? 'Receiving mail' : /^v=spf1/i.test(v) ? 'Allowed mail senders (SPF)' : /^v=DMARC1/i.test(v) ? 'Mail policy (DMARC)' : /_domainkey/.test(host) ? 'Mail signature (DKIM)' : type === 'TXT' ? 'Ownership check' : type === 'CAA' ? 'Security' : ['A', 'AAAA', 'CNAME'].includes(type) ? 'Website' : 'Other');
/** The answer of a name server as plain rows. */
export const dnsRows = (d, answers) => { const out = []; for (const a of answers) for (const r of list(a?.Answer)) { const type = TYPES[r?.type]; if (!type) continue; const host = String(r.name ?? '').replace(/\.$/, '').toLowerCase(); if (host !== d && !host.endsWith(`.${d}`)) continue; let v = str(String(r.data ?? '').replace(/^"|"$/g, '').replace(/"\s*"/g, ''), 900); if (!v) continue; let priority = null; if (type === 'MX') { const m = /^(\d+)\s+(.+)$/.exec(v); if (m) { priority = Number(m[1]); v = m[2]; } } if (['MX', 'NS', 'CNAME'].includes(type)) v = v.replace(/\.$/, '') || '.'; const name = host === d ? '@' : host.slice(0, -d.length - 1); if (!out.some((x) => x.RecordType === type && x.HostName === name && x.RecordValue === v)) out.push({ RecordType: type, HostName: name, RecordValue: v, Priority: priority, SecondsToLive: num(r.TTL), UsedFor: usedFor(type, name, v) }); } return out; };
const records = {
  id: 'domain-records', service: 'dns-lookup', label: 'Read its records now', sends: 'only the domain name.', tools: ['L03/records'], ask: (v, s) => mineOnly(s, v.domain),
  async get(net, { d }) { const out = []; for (const [n, t] of [[d, 'A'], [d, 'AAAA'], [d, 'MX'], [d, 'TXT'], [d, 'NS'], [d, 'CAA'], [`www.${d}`, 'CNAME'], [`_dmarc.${d}`, 'TXT']]) out.push(await net.json('dns-lookup', `The ${t} records of ${n}`, `https://dns.google/resolve?name=${enc(n)}&type=${t}`)); return dnsRows(d, out); },
  keep(s, { row }, l, w) {
    if (!l.length) return; const now = clock.now(); const had = s.where('DomainRecords', { DomainID: row.ID }); const firstTime = !had.length; const seen = new Set();
    for (const r of l) { const old = had.find((x) => x.RecordType === r.RecordType && x.HostName === r.HostName && x.RecordValue === r.RecordValue); const saved = w.put('DomainRecords', old?.Key ?? `dns:${row.Key}:${r.RecordType}:${sha1(`${r.HostName} ${r.RecordValue}`).slice(0, 12)}`, { DomainID: row.ID, RecordType: r.RecordType, HostName: r.HostName, RecordValue: r.RecordValue, Priority: r.Priority, SecondsToLive: r.SecondsToLive, LastSeenAt: now, GoneAt: null }, { first: { FirstSeenAt: now, UsedFor: r.UsedFor, WasExpected: firstTime ? 'Yes' : 'Not reviewed' } }); seen.add(saved.ID); }
    const asked = (x) => x.HostName === '@' || (x.HostName === 'www' && x.RecordType === 'CNAME') || (x.HostName === '_dmarc' && x.RecordType === 'TXT'); for (const x of had) if (!seen.has(x.ID) && !x.GoneAt && asked(x) && Object.values(TYPES).includes(x.RecordType)) w.put('DomainRecords', x.Key, { GoneAt: now }); w.put('Domains', row.Key, { CheckedAt: now });
  },
  show: (l, s, { d }) => ({ headline: l.length ? `${d} has ${l.length} ${l.length === 1 ? 'record' : 'records'}` : null, lines: l.slice(0, 25).map((r) => ({ label: `${r.RecordType}: ${r.HostName === '@' ? 'main name' : r.HostName}`, value: r.UsedFor, note: r.RecordValue.slice(0, 200) })), none: 'It has no records, so nothing answers at that name.', credit: 'From Google Public DNS. They are saved, and the tool above says what is missing.' }),
};

/* ---- Free apps and manuals ---- */
const wd = (q) => `https://www.wikidata.org/w/api.php?format=json&${q}`; const GENERIC = ['Q7397', 'Q166142', 'Q341', 'Q218616', 'Q506883', 'Q1130645', 'Q20825628', 'Q620615', 'Q193424', 'Q35127'];
const appRows = (a) => list(a?.results?.bindings).map((b) => ({ id: str(b.i?.value?.split('/').pop(), 20), name: str(b.iLabel?.value, 120), about: str(b.iDescription?.value, 200), site: https(b.site?.value) })).filter((x, i, l) => x.name && !/^Q\d+$/.test(x.name) && l.findIndex((y) => y.id === x.id) === i);
const alternatives = {
  id: 'free-apps', service: 'wikidata', label: 'Look for free ones', sends: 'only the app\'s name.', tools: ['L02/overlap'],
  ask: (v, s) => { const p = s.get('SoftwareProducts', v.app); return p ? { key: p.Key, p, name: p.Name } : { say: 'Pick an app above first.' }; },
  async get(net, { name }) {
    const a = await net.json('wikidata', `Which app is ${name}`, wd(`action=wbsearchentities&search=${enc(name)}&language=en&uselang=en&type=item&limit=6`)); const it = list(a?.search).find((x) => /software|app|editor|program|service|player|browser|suite|system|client|game|platform/i.test(x?.description ?? '')) ?? null; if (!it || !/^Q\d+$/.test(it.id)) return { it: null, apps: [] };
    const q = `SELECT ?i ?iLabel ?iDescription (SAMPLE(?s) AS ?site) (MAX(?n) AS ?links) WHERE { wd:${it.id} wdt:P31 ?t. FILTER(?t NOT IN (${GENERIC.map((x) => `wd:${x}`).join(', ')})) ?i wdt:P31 ?t; wdt:P1324 ?code; wdt:P856 ?s; wikibase:sitelinks ?n. FILTER(?i != wd:${it.id}) FILTER NOT EXISTS { ?i wdt:P2669 ?gone } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } GROUP BY ?i ?iLabel ?iDescription ORDER BY DESC(?links) LIMIT 10`;
    return { it: { id: it.id, about: str(it.description, 200) }, apps: appRows(await net.json('wikidata', `Open-source apps of the same kind as ${name}`, `https://query.wikidata.org/sparql?format=json&query=${enc(q)}`)) };
  },
  show: (a, s, { p }) => ({ headline: a.apps.length ? `${a.apps.length} open-source apps of the same kind as ${p.Name}` : null, items: a.apps.map((x) => { const had = s.where('SoftwareProducts', (q) => norm(q.Name) === norm(x.name))[0]; const linked = had && s.one('SoftwareAlternatives', { SoftwareProductID: p.ID, AlternativeProductID: had.ID }); return { title: x.name, sub: x.about, url: x.site, ...(linked ? {} : { label: 'Try it instead', rows: [...(had ? [] : [{ table: 'SoftwareProducts', set: { Name: x.name, SoftwareType: 'Application', LicenseModel: 'Open source', MyStatus: 'Considering', Description: x.about, WebsiteURL: x.site, ForWhat: p.ForWhat, FactsSourceURL: `https://www.wikidata.org/wiki/${x.id}`, FactsCheckedDate: today() } }]), { table: 'SoftwareAlternatives', set: { SoftwareProductID: p.ID, AlternativeProductID: had ? had.ID : '@0', IsOpenSource: 1, MyVerdict: 'Try it', SourceURL: `https://www.wikidata.org/wiki/${x.id}`, CheckedDate: today() } }] }) }; }), none: a.it ? 'Wikidata lists no open-source app of the same kind.' : 'Wikidata does not know that app by this name.', credit: 'From Wikidata, written by volunteers. Read the app\'s own page before you install it.' }),
};
const SMALL = new Set('the and for some with want app apps make need something program free good can how use from our this that home a an my to i of on in it best which edit'.split(' '));
const appSearch = {
  id: 'app-finder', service: 'wikidata', label: 'Look in the bigger list', sends: 'the words you typed.', tools: ['L02/which-app'],
  ask: (v) => { const w = norm(v.job).split(' ').filter((x) => x.length > 1 && !SMALL.has(x)).slice(0, 5); return w.length ? { key: w.join(' '), q: w.join(' ') } : { say: 'Say what you want to do above first.' }; },
  get: (net, { q }) => net.json('wikidata', `Open-source apps for ${q}`, wd(`action=query&generator=search&gsrlimit=12&prop=entityterms&wbetterms=label%7Cdescription&wbetlanguage=en&gsrsearch=${enc(`${q} haswbstatement:P1324 haswbstatement:P856`)}`)),
  show(a, s, { q }) { const l = Object.values(a?.query?.pages ?? {}).sort((x, y) => (x.index ?? 99) - (y.index ?? 99)).map((x) => ({ id: str(x.title, 20), name: str(x.entityterms?.label?.[0], 120), about: str(x.entityterms?.description?.[0], 200) })).filter((x) => x.name && /^Q\d+$/.test(x.id ?? '') && !/library|framework|programming language|file format|protocol/i.test(x.about ?? '')).slice(0, 8); return { headline: l.length ? `Open-source apps that fit "${q}"` : null, items: l.map((x) => { const had = s.where('SoftwareProducts', (p) => norm(p.Name) === norm(x.name))[0]; return { title: x.name, sub: x.about, note: had ? `On your list: ${String(had.MyStatus ?? 'saved').toLowerCase()}` : null, url: `https://www.wikidata.org/wiki/${x.id}`, ...(had ? {} : { label: 'Add to look at', rows: [{ table: 'SoftwareProducts', set: { Name: x.name, SoftwareType: 'Application', LicenseModel: 'Open source', MyStatus: 'Considering', Description: x.about, ForWhat: q, FactsSourceURL: `https://www.wikidata.org/wiki/${x.id}`, FactsCheckedDate: today() } }] }) }; }), none: 'Nothing matches those words. Try one or two plain ones, such as photo editor.', credit: 'From Wikidata, written by volunteers. Get an app only from its maker\'s own site.' }; },
};
const manuals = {
  id: 'manual-find', service: 'archive-org', label: 'Look for the manual', sends: 'only the maker and model.', tools: ['L01/manual'],
  ask: (v, s) => { const h = s.get('HardwareItems', v.item); if (!h) return { say: 'Pick a device above first.' }; const m = s.get('HardwareModels', h.HardwareModelID); if (!m) return { say: 'Add the model of that device first.' }; const maker = makerOf(s, m); const q = norm([maker && !norm(m.Name).includes(norm(maker)) ? maker : '', m.Name].join(' ')); return q ? { key: `${h.Key} ${q}`, q, h, m } : null; },
  get: (net, { q }) => net.json('archive-org', `Manuals for ${q}`, `https://archive.org/advancedsearch.php?q=${enc(`title:(${q.split(' ').join(' AND ')}) AND mediatype:texts`)}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&rows=10&output=json`),
  show(a, s, { q, h, m }) { const l = list(a?.response?.docs).map((d) => ({ id: str(d.identifier, 160), name: str([d.title].flat()[0], 200), year: str(String(d.year ?? ''), 4) })).filter((d) => d.id && d.name); return { headline: l.length ? `${l.length} ${l.length === 1 ? 'scan' : 'scans'} for ${q}` : null, items: l.map((d) => ({ title: d.name, sub: d.year, url: `https://archive.org/details/${enc(d.id)}`, label: 'Save as its guide', rows: [{ table: 'UserGuides', set: { Name: d.name, GuideType: 'User guide', HardwareModelID: m.ID, GuideURL: `https://archive.org/details/${enc(d.id)}`, IsOfficial: 0, CheckedDate: today(), LinkStatus: 'Works' } }] })), none: 'The Internet Archive has no manual with that name. Look on the maker\'s own support page.', credit: `From the Internet Archive. Make sure the model matches ${h.Name}.` }; },
};

export const jobs = [breaches, flaws, support, signIns, alerts, releases];
export const lookups = [leakedPassword, siteAge, domain, certificate, records, project, alternatives, appSearch, manuals];
