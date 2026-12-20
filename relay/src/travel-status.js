// Travel's public U.S. government feeds (Round 2, December 16), neither of which a page may read
// straight from a browser (no CORS), so the relay reads them once for everyone and keeps them in
// Cloudflare's cache: no key, nothing about who asked is sent, and nothing is stored.
// - The State Department's travel advisories (cadataapi.state.gov, XML; public domain): each
//   country's level 1 to 4, its words and when it changed. Kept six hours.
// - The FAA's National Airspace System status (nasstatus.faa.gov, XML; public domain): ground
//   stops, ground delay programs, arrival and departure delays, and full airport closures.
//   Kept five minutes (it changes all day).
//
//   GET /api/svc/travel/advisories  →  { advisories: [{ country, level, words, updated, link }], credit }
//   GET /api/svc/travel/delays      →  { delays: [{ airport, kind, reason, avg?, max?, min?, trend?, until? }], updated, credit }

import { USER_AGENT } from './fetcher.js';

const ADVISORIES = 'https://cadataapi.state.gov/api/TravelAdvisories';
const NAS = 'https://nasstatus.faa.gov/api/airport-status-information';
const TIMEOUT = 20_000;
export const KEEP = { advisories: 6 * 3600, delays: 300 };

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
/** XML text as plain words: entities read, tags dropped, spaces tidied. @param {string | null | undefined} s @param {number} [max] */
const plain = (s, max = 300) => {
  const x = String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return x ? x.slice(0, max) : null;
};
/** Each element of a name in an XML text, as its inner text. @param {string} xml @param {string} tag */
const all = (xml, tag) => [...String(xml).matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]);
/** The first element of a name's inner text, or null. @param {string} xml @param {string} tag */
const one = (xml, tag) => all(xml, tag)[0] ?? null;

/**
 * The advisories in the State Department's answer: "Oman - Level 3: Reconsider Travel" is Oman,
 * level 3, Reconsider travel; its page on travel.state.gov.
 * @param {string} xml
 * @returns {{ country: string, level: number, words: string, updated: string | null, link: string | null }[]}
 */
export function advisoriesFrom(xml) {
  const out = [];
  for (const item of all(xml, 'Rss')) {
    const title = plain(one(item, 'Title'), 200) ?? '';
    const m = /^(.+?)\s+-\s+Level\s+([1-4])\s*:\s*(.+)$/i.exec(title);
    if (!m) continue;
    const link = plain(one(item, 'Link'), 400);
    const updated = plain(one(item, 'Updated'), 40) ?? plain(one(item, 'Published'), 40);
    out.push({ country: m[1].trim(), level: Number(m[2]), words: m[3].trim(), updated: updated && /^\d{4}-\d{2}-\d{2}/.test(updated) ? updated.slice(0, 10) : null, // the day as Washington wrote it
      link: link && /^https:\/\/travel\.state\.gov\//.test(link) ? link : null });
  }
  return out.sort((a, b) => a.country.localeCompare(b.country));
}

/** A full closure of an airport, not a notice that only closes it to some flights. @param {string} reason */
const fullClosure = (reason) => /\bAD AP CLSD\b/.test(reason) && !/\b(EXC|EXCEPT|NON SKED|TRANSIENT|GA ACFT|PPR|TO ARR|TO DEP)\b/.test(reason);

/**
 * The FAA's airport status as delays at each airport: ground stops, ground delay programs,
 * arrival and departure delays, and full closures.
 * @param {string} xml
 */
export function delaysFrom(xml) {
  /** @type {{ airport: string, kind: string, reason: string | null, avg?: string | null, max?: string | null, min?: string | null, trend?: string | null, until?: string | null }[]} */
  const out = [];
  const code = (/** @type {string} */ s) => { const c = plain(one(s, 'ARPT'), 8)?.toUpperCase() ?? ''; return /^[A-Z0-9]{3,4}$/.test(c) ? c : null; };
  for (const g of all(xml, 'Ground_Delay')) {
    const a = code(g);
    if (a) out.push({ airport: a, kind: 'groundDelay', reason: plain(one(g, 'Reason'), 120), avg: plain(one(g, 'Avg'), 60), max: plain(one(g, 'Max'), 60) });
  }
  for (const g of all(xml, 'Program')) {
    const a = code(g);
    if (a) out.push({ airport: a, kind: 'groundStop', reason: plain(one(g, 'Reason'), 120), until: plain(one(g, 'End_Time'), 60) });
  }
  for (const d of all(xml, 'Delay')) {
    const a = code(d);
    if (!a) continue;
    for (const m of String(d).matchAll(/<Arrival_Departure\s+Type="(Arrival|Departure)"\s*>([\s\S]*?)<\/Arrival_Departure>/g)) {
      out.push({ airport: a, kind: m[1] === 'Arrival' ? 'arrivals' : 'departures', reason: plain(one(d, 'Reason'), 120), min: plain(one(m[2], 'Min'), 60), max: plain(one(m[2], 'Max'), 60), trend: plain(one(m[2], 'Trend'), 30) });
    }
  }
  for (const c of all(xml, 'Airport')) {
    const a = code(c), reason = plain(one(c, 'Reason'), 300) ?? '';
    if (a && fullClosure(reason)) out.push({ airport: a, kind: 'closed', reason: null, until: plain(one(c, 'Reopen'), 60) });
  }
  return out;
}

/** A feed's trimmed answer, from Cloudflare's cache or the feed itself. */
async function kept(which, origin, ctx) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${origin}/api/svc/travel/${which}?v=1`);
  const hit = cache ? await cache.match(key) : null;
  if (hit) return hit.json();
  const r = await fetch(which === 'advisories' ? ADVISORIES : NAS, { headers: { 'user-agent': USER_AGENT, accept: 'application/xml, text/xml' }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) { r.body?.cancel(); const e = new Error(String(r.status)); /** @type {any} */ (e).status = r.status; throw e; }
  const xml = (await r.text()).slice(0, 5_000_000);
  const body = which === 'advisories'
    ? { advisories: advisoriesFrom(xml), credit: { name: 'U.S. Department of State', url: 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html' } }
    : { delays: delaysFrom(xml), updated: Date.now(), credit: { name: 'FAA National Airspace System Status', url: 'https://nasstatus.faa.gov/' } };
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${KEEP[which]}`)));
  return body;
}

/** GET /api/svc/travel/advisories or /api/svc/travel/delays. */
export async function travelStatus(request, env, ctx, url) {
  const which = url.pathname.endsWith('/advisories') ? 'advisories' : 'delays';
  try {
    // The browser keeps it a while too: the same screen opened again asks nobody.
    return answer(await kept(which, url.origin, ctx), 200, `private, max-age=${which === 'advisories' ? 3600 : 120}`);
  } catch (e) {
    return answer({ error: 'unavailable', error_description: `${which === 'advisories' ? 'The State Department' : 'The FAA'} didn’t answer${/** @type {any} */ (e)?.status ? ` (${/** @type {any} */ (e).status})` : ''}.` }, 502);
  }
}
