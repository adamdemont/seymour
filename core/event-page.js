// One event from its web page (modules/events.md, Add one event from a link; 7.3): the
// schema.org Event a page describes for search engines (JSON-LD), as Seymour stores an
// event. Read as text, not through the browser's HTML parser, so it runs anywhere.

const EVENT_TYPE = /(^|:)(Event|\w+Event)$/;

/** Every JSON-LD object on a page, nested graphs and lists flattened. @param {string} html */
function jsonLd(html) {
  /** @type {any[]} */ const out = [];
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const walk = (/** @type {any} */ x) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') { out.push(x); if (x['@graph']) walk(x['@graph']); }
    };
    walk(data);
  }
  return out;
}

/** @type {(v: any) => string} */
const text = (v) => (typeof v === 'string' ? v.trim() : Array.isArray(v) ? text(v[0]) : v && typeof v === 'object' ? text(v.name ?? v['@value'] ?? '') : '');
const types = (/** @type {any} */ x) => /** @type {any[]} */ ([]).concat(x?.['@type'] ?? []).map(String);

/** A schema.org date: a moment, or a whole day (kept as midnight UTC). @param {string} v */
function moment(v) {
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ms: Date.parse(`${s}T00:00:00Z`), allDay: true };
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? { ms, allDay: false } : null;
}

/** A place's name and address. @param {any} loc */
function placeOf(loc) {
  /** @type {any[]} */ const list = [].concat(loc ?? []);
  const physical = list.find((l) => l && typeof l === 'object' && !types(l).includes('VirtualLocation')) ?? (typeof list[0] === 'string' ? { name: list[0] } : null);
  const virtual = list.find((l) => l && typeof l === 'object' && types(l).includes('VirtualLocation'));
  const a = physical?.address;
  const address = typeof a === 'string' ? a.trim()
    : a && typeof a === 'object' ? [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode].map(text).filter(Boolean).join(', ') : '';
  return { place: text(physical?.name) || null, address: address || null, online: text(virtual?.url) || null };
}

/** What it costs, as the page says: Free, $10, $5 to $20. @param {any} e */
function costOf(e) {
  if (e.isAccessibleForFree === true || e.isAccessibleForFree === 'True') return 'Free';
  /** @type {any[]} */ const offers = /** @type {any[]} */ ([]).concat(e.offers ?? []).filter((o) => o && typeof o === 'object');
  const prices = offers.flatMap((o) => [o.price, o.lowPrice, o.highPrice]).map(Number).filter(Number.isFinite);
  if (!prices.length) return null;
  const cur = text(offers[0].priceCurrency) || 'USD';
  const fmt = (/** @type {number} */ n) => (n === 0 ? 'Free' : new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n));
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return lo === hi ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`;
}

/**
 * The first event a page describes, or null.
 * @param {string} html @param {string} pageUrl
 * @returns {{ title: string, startsAt: number, endsAt: number | null, allDay: boolean, place: string | null, address: string | null, onlineUrl: string | null,
 *   organizer: string | null, cost: string | null, summary: string | null, url: string, imageUrl: string | null, status: string | null } | null}
 */
export function eventOnPage(html, pageUrl) {
  const e = jsonLd(html).find((x) => types(x).some((tp) => EVENT_TYPE.test(tp)) && x.startDate);
  if (!e) return null;
  const start = moment(e.startDate);
  if (!start) return null;
  const end = e.endDate ? moment(e.endDate) : null;
  const where = placeOf(e.location);
  const mode = String(e.eventAttendanceMode ?? '');
  const status = String(e.eventStatus ?? '');
  const abs = (/** @type {string} */ u) => { try { return new URL(u, pageUrl).href; } catch { return null; } };
  return {
    title: text(e.name) || pageUrl,
    startsAt: start.ms,
    endsAt: end ? (end.allDay && start.allDay ? end.ms + 86_400_000 : end.ms) : null,
    allDay: start.allDay,
    place: where.place,
    address: where.address,
    onlineUrl: where.online ?? (/Online/.test(mode) ? abs(text(e.url) || pageUrl) : null),
    organizer: text(e.organizer) || null,
    cost: costOf(e),
    summary: text(e.description) || null,
    url: abs(text(e.url) || pageUrl) ?? pageUrl,
    imageUrl: abs(text(e.image?.url ?? e.image)) || null,
    status: /Cancel/.test(status) ? 'Canceled' : /Rescheduled|Postponed/.test(status) ? 'Rescheduled' : /MovedOnline/.test(status) ? 'Moved online' : null,
  };
}
