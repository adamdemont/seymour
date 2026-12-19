// Technology's free checks (Round 2, December 16; Adam: "from general user to tech geek"), all
// asked straight from this device with no key, no cookies and no referrer:
// - endoflife.date (MIT-licensed, community kept): when a phone, tablet, watch or computer, or
//   Windows or macOS, stops getting updates. Only the maker and model typed go there.
// - Pwned Passwords (Have I Been Pwned): whether a password is in known leaks, by k-anonymity:
//   the password is hashed (SHA-1) on this device and only the first 5 of the hash's 40
//   characters are sent; the answer lists every leaked hash starting with them, and the match is
//   found here. The password is never kept, shown or sent.
// - Have I Been Pwned's list of breached sites (CC BY 4.0, credited where shown): which of your
//   accounts' sites had a data breach, and whether it came after your last password change. The
//   list is public; nothing about you goes there. Fetched at most once a week, kept trimmed.

const EOL = 'https://endoflife.date/api/v1/products';
const RANGE = 'https://api.pwnedpasswords.com/range/';
const BREACHES = 'https://haveibeenpwned.com/api/v3/breaches';
const BREACH_KEEP = 'seymour.tech.breaches';
const WEEK = 7 * 86_400_000;
const NO = /** @type {const} */ ({ credentials: 'omit', referrerPolicy: 'no-referrer' });
/** Operating systems whose end of updates is a device's too. */
const SYSTEMS = ['windows', 'macos'];
/** A product's tags as a device kind (db/v2/devices.js KINDS). */
const KIND_OF = /** @type {Record<string, string>} */ ({ 'mobile-phone': 'Phone', tablet: 'Tablet', watch: 'Watch', laptop: 'Laptop', 'e-reader': 'Tablet' });

/** Lowercase words of a name: "iPhone 13 mini" is iphone, 13, mini. @param {string} s */
const words = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

/** @typedef {{ name: string, label: string, category: string, tags: string[] }} Product */
/** @typedef {{ name: string, label: string, releaseDate?: string | null, isEol?: boolean, eolFrom?: string | null, isDiscontinued?: boolean }} Release */

/**
 * The products a typed maker and model may be (devices, and Windows and macOS), best first.
 * @param {Product[]} all @param {string} q
 */
export function productsFor(all, q) {
  const want = new Set(words(q));
  return all
    .filter((p) => p && typeof p.name === 'string' && (p.category === 'device' || SYSTEMS.includes(p.name)))
    .map((p) => ({ p, score: words(`${p.label} ${p.name.replace(/-/g, ' ')}`).filter((w) => want.has(w)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.p);
}

/** A release's full name: "Apple iPhone 16", "Google Pixel 9 Pro", "Microsoft Windows 10 22H2". @param {Product} p @param {Release} r */
export function releaseName(p, r) {
  const brand = p.label.split(' ')[0];
  return /^\d/.test(r.label) || !/[a-z]{3,}/i.test(r.label) ? `${p.label} ${r.label}` : r.label.toLowerCase().startsWith(brand.toLowerCase()) ? r.label : `${brand} ${r.label}`;
}

/**
 * A product's releases that match what was typed, as Devices' form values: the maker, model and
 * kind for a device, and the end of updates when the product publishes one (an unknown end stays
 * empty: Apple never says).
 * @param {Product} p @param {Release[]} releases @param {string} q
 * @returns {import('./RecordsScreen.jsx').LookupHit[]}
 */
export function releasesFor(p, releases, q) {
  const want = words(q);
  const own = new Set(words(`${p.label} ${p.name}`));
  const asked = want.filter((w) => !own.has(w));
  const brand = p.label.split(' ')[0];
  const kind = p.category === 'device' ? Object.entries(KIND_OF).find(([tag]) => p.tags?.includes(tag))?.[1] ?? null : null;
  return releases
    .filter((r) => r && typeof r.label === 'string')
    .map((r) => {
      const have = new Set(words(r.label));
      return { r, score: asked.filter((w) => have.has(w)).length - (asked.length ? 0 : 1), extra: [...have].filter((w) => !asked.includes(w) && !own.has(w)).length };
    })
    .filter((x) => !asked.length || x.score > 0)
    .sort((a, b) => b.score - a.score || a.extra - b.extra)
    .slice(0, 12)
    .map(({ r }) => {
      const name = releaseName(p, r).slice(0, 120);
      const end = typeof r.eolFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.eolFrom) ? r.eolFrom : null;
      /** @type {{ [col: string]: any }} */ const values = { UpdatesEnd: end };
      if (p.category === 'device') Object.assign(values, { Maker: brand, Model: name.slice(brand.length).trim() || name, ...(kind ? { Kind: kind } : {}) });
      return { id: `${p.name}/${r.name}`, name, detail: end ? `eol:${end}` : r.isEol ? 'eol:past' : 'eol:none', values };
    });
}

/**
 * Devices and systems that match a maker and model, from endoflife.date.
 * @param {string} q @param {AbortSignal} signal
 */
export async function findEndOfUpdates(q, signal) {
  const r = await fetch(EOL, { ...NO, signal });
  if (!r.ok) throw new Error(`endoflife.date answered ${r.status}`);
  const all = (await r.json())?.result;
  if (!Array.isArray(all)) return [];
  const out = [];
  for (const p of productsFor(all, q)) {
    const one = await fetch(`${EOL}/${encodeURIComponent(p.name)}`, { ...NO, signal });
    if (!one.ok) continue;
    const releases = (await one.json())?.result?.releases;
    if (Array.isArray(releases)) out.push(...releasesFor(p, releases, q));
  }
  return out.slice(0, 12);
}

/** Windows editions as endoflife.date marks them: W is Home and Pro, E is Enterprise and Education, IoT is IoT. */
const EDITION = /** @type {Record<string, string>} */ ({ W: 'Home and Pro', E: 'Enterprise and Education', IOT: 'IoT', LTSC: 'LTSC' });

/**
 * Operating systems a typed name may be (Systems, Round 3): endoflife.date's "os" products, best first.
 * @param {Product[]} all @param {string} q
 */
export function systemsFor(all, q) {
  const want = new Set(words(q));
  return all
    .filter((p) => p && typeof p.name === 'string' && p.category === 'os')
    .map((p) => {
      const own = [...new Set(words(`${p.label} ${p.name.replace(/-/g, ' ')}`))];
      // More of the typed words first; then the plainest name: "Windows" is Microsoft Windows, not Windows Embedded.
      return { p, score: own.filter((w) => want.has(w)).length, extra: own.filter((w) => !want.has(w)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.extra - b.extra)
    .slice(0, 2)
    .map((x) => x.p);
}

/** A full date or null. @param {unknown} d */
const fullDate = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

/**
 * A system's releases that match what was typed, as Systems' form values: the system, its version
 * (Windows editions in words), when it came out and when its support ends (empty when the maker
 * never says: Apple doesn't), whether it's long-term support, and its release notes.
 * @param {Product & { releases?: any }} p @param {(Release & { isLts?: boolean, latest?: { name?: string, link?: string } | null })[]} releases @param {string} q
 * @returns {import('./RecordsScreen.jsx').LookupHit[]}
 */
export function systemReleasesFor(p, releases, q) {
  const own = new Set(words(`${p.label} ${p.name}`));
  const asked = words(q).filter((w) => !own.has(w));
  return releases
    .filter((r) => r && typeof r.label === 'string' && typeof r.name === 'string')
    .map((r) => {
      const have = new Set(words(r.label));
      return { r, score: asked.filter((w) => have.has(w)).length };
    })
    .filter((x) => !asked.length || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ r }) => {
      const version = r.label.replace(/\(([A-Za-z]+)\)/, (all, e) => (EDITION[e.toUpperCase()] ? `(${EDITION[e.toUpperCase()]})` : all)).slice(0, 60);
      const end = fullDate(r.eolFrom);
      const link = typeof r.latest?.link === 'string' && r.latest.link.startsWith('https://') ? r.latest.link.slice(0, 500) : null;
      return {
        id: `${p.name}/${r.name}`, name: `${p.label} ${version}`.slice(0, 160), detail: end ? `eol:${end}` : r.isEol ? 'eol:past' : 'eol:none',
        values: { SoftwareProductID: p.label.slice(0, 200), VersionNumber: version, ReleaseDate: fullDate(r.releaseDate), EndOfSupportDate: end, IsLTS: r.isLts ? 1 : 0, ReleaseNotesURL: link },
      };
    });
}

/**
 * Operating system versions that match what was typed, from endoflife.date, asked from this
 * device: only the words typed (such as "windows 11") go there.
 * @param {string} q @param {AbortSignal} signal
 */
export async function findSystems(q, signal) {
  const r = await fetch(EOL, { ...NO, signal });
  if (!r.ok) throw new Error(`endoflife.date answered ${r.status}`);
  const all = (await r.json())?.result;
  if (!Array.isArray(all)) return [];
  const out = [];
  for (const p of systemsFor(all, q)) {
    const one = await fetch(`${EOL}/${encodeURIComponent(p.name)}`, { ...NO, signal });
    if (!one.ok) continue;
    const releases = (await one.json())?.result?.releases;
    if (Array.isArray(releases)) out.push(...systemReleasesFor(p, releases, q));
  }
  return out.slice(0, 12);
}

/** A string's SHA-1, as 40 uppercase hex characters (Web Crypto, on this device). @param {string} s */
export async function sha1(s) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** How many times a hash's rest is in a range answer ("SUFFIX:COUNT" lines), 0 when it isn't. @param {string} body @param {string} rest */
export function countIn(body, rest) {
  for (const line of String(body).split('\n')) {
    const [suffix, n] = line.trim().split(':');
    if (suffix?.toUpperCase() === rest) return Number(n) || 0;
  }
  return 0;
}

/**
 * How many times a password is in known leaks (0: not found). Only the first 5 characters of its
 * hash leave the device; the answer is padded (Add-Padding) so even its size says nothing.
 * @param {string} password @param {AbortSignal} [signal]
 */
export async function timesLeaked(password, signal) {
  const hash = await sha1(password);
  const r = await fetch(RANGE + hash.slice(0, 5), { ...NO, signal, headers: { 'Add-Padding': 'true' } });
  if (!r.ok) throw new Error(`Pwned Passwords answered ${r.status}`);
  return countIn(await r.text(), hash.slice(5));
}

/** @typedef {{ name: string, title: string, domain: string, date: string, passwords: boolean }} Breach */

/** The breach list trimmed to what Seymour shows (verified, not spam lists). @param {any} body @returns {Breach[]} */
export function breachesFrom(body) {
  if (!Array.isArray(body)) return [];
  return body
    .filter((b) => b && typeof b.Name === 'string' && b.IsVerified !== false && !b.IsSpamList && !b.IsFabricated && typeof b.BreachDate === 'string')
    .map((b) => ({ name: b.Name.slice(0, 80), title: String(b.Title ?? b.Name).slice(0, 120), domain: String(b.Domain ?? '').toLowerCase().slice(0, 120), date: b.BreachDate.slice(0, 10),
      passwords: Array.isArray(b.DataClasses) && b.DataClasses.includes('Passwords') }));
}

/** The breach list: kept for a week on this device, then asked again. @param {AbortSignal} [signal] @returns {Promise<Breach[]>} */
export async function breaches(signal) {
  try {
    const kept = JSON.parse(localStorage.getItem(BREACH_KEEP) ?? 'null');
    if (kept && Date.now() - kept.at < WEEK && Array.isArray(kept.list)) return kept.list;
  } catch { /* asked again below */ }
  const r = await fetch(BREACHES, { ...NO, signal });
  if (!r.ok) throw new Error(`Have I Been Pwned answered ${r.status}`);
  const list = breachesFrom(await r.json());
  try { localStorage.setItem(BREACH_KEEP, JSON.stringify({ at: Date.now(), list })); } catch { /* storage full: shown, not kept */ }
  return list;
}

/** A site's domain from a link or a bare name: https://www.example.com/x is example.com. @param {unknown} u */
export const domainOf = (u) => {
  const s = String(u ?? '').trim().toLowerCase();
  if (!s) return '';
  const host = /^[a-z][a-z0-9+.-]*:\/\//.test(s) ? (() => { try { return new URL(s).hostname; } catch { return ''; } })() : s.split('/')[0];
  return host.replace(/^www\./, '');
};

/**
 * The breaches of an account's site: by its website's domain, else by the site's exact name (a
 * name alone is matched only when it's the breach's own title or name, never a part of one).
 * @param {{ OrgName?: string | null, OrgWebsite?: string | null }} account @param {Breach[]} list
 */
export function breachesOf(account, list) {
  const domain = domainOf(account.OrgWebsite);
  const name = String(account.OrgName ?? '').trim().toLowerCase();
  return list.filter((b) => (domain ? !!b.domain && (b.domain === domain || domain.endsWith(`.${b.domain}`)) : !!name && (b.title.toLowerCase() === name || b.name.toLowerCase() === name)))
    .sort((a, b) => b.date.localeCompare(a.date));
}
