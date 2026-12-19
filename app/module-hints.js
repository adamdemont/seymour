// Follow anything (modules redesign, December 16; prototype "Follow anything"): what you type
// in Add is also read for the modules that could keep it. "Mom's birthday Jan 9" is an
// occasion in Gifts, "passport" a document, "owner/name" a project's releases in Updates, a
// ZIP code a place for Weather, an ISBN a book. Worked out on this device as you type, from
// the words alone: nothing is looked up until you choose one, and then only by that module.

/** @typedef {{ module: string, tab: string | null, why: string, values?: { [col: string]: any } }} Hint */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A month and day named in words or numbers ("Jan 9", "January 9th", "1/9"), or null. @param {string} s */
export function monthDayOf(s) {
  const named = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i);
  const m = named ? MONTHS.indexOf(named[1].slice(0, 3).toLowerCase()) + 1 : 0;
  const numbered = named ? null : s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/);
  const month = named ? m : numbered ? Number(numbered[1]) : 0;
  const day = named ? Number(named[2]) : numbered ? Number(numbered[2]) : 0;
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(2024, month, 0)).getUTCDate()) return null;
  return { Month: String(month).padStart(2, '0'), Day: day };
}

/** An ISBN-10 or ISBN-13 with a right check digit, without its hyphens, or null. @param {string} s */
export function isbnOf(s) {
  const d = s.replace(/^isbn[:\s]*/i, '').replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(d)) {
    const sum = [...d].reduce((a, c, i) => a + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
    return sum % 11 === 0 ? d : null;
  }
  if (/^97[89]\d{10}$/.test(d)) {
    const sum = [...d].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0 ? d : null;
  }
  return null;
}

const OCCASIONS = /** @type {[RegExp, string][]} */ ([[/\bbirthday\b|\bbday\b/i, 'Birthday'], [/\banniversary\b/i, 'Anniversary'], [/\bgraduation\b/i, 'Graduation'], [/\bwedding\b/i, 'Wedding'], [/\bbaby shower\b|\bdue date\b/i, 'Baby']]);
const DOCUMENT = /\b(passports?|driver'?s?\s+licen[cs]e|real\s?id|state\s+id|global\s+entry|tsa\s+pre-?check|nexus|sentri|green\s+card|visa|permit|licen[cs]e|certificate)\b/i;
const GITHUB = /^(?:https?:\/\/(?:www\.)?github\.com\/)?([a-z\d](?:[a-z\d-]{0,38}))\/([\w.-]{1,100})\/?$/i;
const STATUS = /^(?:https?:\/\/)?status\.[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}\/?$|statuspage\.io|\bstatus page\b/i;
const ZIP = /^\d{5}(?:-\d{4})?$/;
const CITY = /^[a-z][a-z .'-]{1,60},\s*[a-z]{2}$/i;
const BARE_DOMAIN = /^(?!-)[a-z\d-]{1,63}(?:\.[a-z\d-]{1,63})*\.[a-z]{2,24}$/i;
const VACCINE = /\b(rabies|distemper|parvo|bordetella|lepto(?:spirosis)?|lyme|dhpp|fvrcp|feline leukemia|vaccines?|booster)\b/i;
const MEDICINE = /\b(refill|prescription|rx|\d+(?:\.\d+)?\s?(?:mg|mcg|ml))\b/i;
const RECALL = /\brecalls?\b|\bcar seat\b|\bcrib\b|\bstroller\b/i;
const VEHICLE = /\b(oil change|tire rotation|tag renewal|car registration|smog check|emissions test)\b/i;
const DEVICE = /\b(warranty|serial number|firmware)\b/i;
const TRIP = /^(?:(?:a|my|our)\s+)?(?:trip|vacation|getaway|weekend)\s+(?:to|in)\s+(.{2,80})$/i;
const TRAVEL = /\b(trip|vacation|itinerary|hotel|airbnb|rental car|check-?in)\b/i;
const FLIGHT = /^(?:flight\s+)?([a-z\d]{2})\s?(\d{1,4})$/i;
const PACK = /\bpack(?:ing)?\b/i;
const PRODUCT = /^(?:https?:\/\/)?[\w.-]+\.[a-z]{2,}\/(?:.*\/)?(?:dp|gp\/product|products?|p|ip|item|itm|shop|buy|sku)(?:[\/.-]|$)|^(?:https?:\/\/)?(?:store|shop)\.[\w.-]+\/\S+/i;
const TEAM = /\b(nfl|nba|mlb|nhl|mls|wnba|nwsl|team|game schedule|season schedule)\b/i;
const TEAM_WORDS = /\b(nfl|nba|mlb|nhl|mls|wnba|nwsl|team|(?:game |season )?schedule)\b/gi;

/**
 * The modules that could keep what was typed, best first. Empty when nothing fits: Add's feed
 * search goes on as before either way.
 * @param {string} raw @returns {Hint[]}
 */
export function hintsFor(raw) {
  const s = String(raw ?? '').trim().slice(0, 200);
  if (s.length < 3) return [];
  /** @type {Hint[]} */ const out = [];
  const occasion = OCCASIONS.find(([re]) => re.test(s));
  if (occasion) {
    const md = monthDayOf(s);
    // The name without its date: "Mom's birthday Jan 9" is "Mom's birthday".
    const name = s.replace(/\b(on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(st|nd|rd|th)?\b|\b(on\s+)?\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/gi, '').replace(/\s{2,}/g, ' ').replace(/[\s,]+$/, '').trim();
    out.push({ module: 'gifts', tab: 'occasions', why: 'occasion', values: { Name: name || s, OccasionType: occasion[1], ...(md ?? {}) } });
  }
  if (DOCUMENT.test(s)) out.push({ module: 'documents', tab: /licen[cs]e|permit|certificate/i.test(s) && !/driver/i.test(s) ? 'licenses' : 'ids', why: 'document' });
  const gh = s.match(GITHUB);
  if (gh && !/\s/.test(s) && !/^\d+\/\d+/.test(s)) out.push({ module: 'updates', tab: 'releases', why: 'releases', values: { address: s } });
  if (STATUS.test(s) && !/\s/.test(s)) out.push({ module: 'updates', tab: 'status', why: 'status', values: { address: s } });
  if (ZIP.test(s) || (CITY.test(s) && !TRIP.test(s))) out.push({ module: 'places', tab: null, why: 'place', values: { q: s } });
  if (PRODUCT.test(s) && !/\s/.test(s)) out.push({ module: 'products', tab: null, why: 'product', values: { link: s } });
  if (TEAM.test(s)) out.push({ module: 'sports', tab: null, why: 'team', values: { name: s.replace(TEAM_WORDS, '').replace(/\s{2,}/g, ' ').trim() } });
  const isbn = isbnOf(s);
  if (isbn) out.push({ module: 'books', tab: 'toread', why: 'book', values: { Title: isbn } });
  const vaccine = s.match(VACCINE);
  if (vaccine) {
    const named = /^(vaccines?|booster)$/i.test(vaccine[1]) ? null : vaccine[1].replace(/^\w/, (c) => c.toUpperCase());
    out.push({ module: 'pets', tab: 'vaccines', why: 'vaccine', ...(named ? { values: { VaccineName: named } } : {}) });
  }
  if (MEDICINE.test(s)) out.push({ module: 'medical', tab: 'medicines', why: 'medicine' });
  if (RECALL.test(s)) out.push({ module: 'recalls', tab: null, why: 'recall' });
  if (VEHICLE.test(s)) out.push({ module: 'vehicles', tab: null, why: 'vehicle' });
  if (DEVICE.test(s)) out.push({ module: 'devices', tab: 'devices', why: 'device' });
  // "Trip to Asheville": a trip of that name. A flight number ("G4 1215", "flight UA 123"): a flight.
  const trip = s.match(TRIP);
  if (trip) out.push({ module: 'trips', tab: 'upcoming', why: 'trip', values: { Name: trip[1].trim() } });
  else if (TRAVEL.test(s)) out.push({ module: 'trips', tab: /hotel|airbnb|rental car|check-?in/i.test(s) ? 'bookings' : 'upcoming', why: 'trip' });
  const flight = s.match(FLIGHT);
  if (flight && /[a-z]/i.test(flight[1]) && !ZIP.test(s)) out.push({ module: 'flights', tab: 'upcoming', why: 'flight', values: { FlightNumber: `${flight[1].toUpperCase()} ${flight[2]}` } });
  else if (/\b(flight|airport|boarding pass)\b/i.test(s)) out.push({ module: 'flights', tab: 'upcoming', why: 'flight' });
  if (PACK.test(s) && !/\bpackage\b/i.test(s)) out.push({ module: 'trips', tab: 'packing', why: 'pack', values: { Name: s.replace(/^pack(?:ing)?\s+/i, '').replace(/^\w/, (c) => c.toUpperCase()) } });
  // A bare domain ("example.com"): its feed is looked for as always; keeping its renewal is offered too.
  if (BARE_DOMAIN.test(s) && !STATUS.test(s)) out.push({ module: 'websites', tab: 'domains', why: 'domain', values: { Name: s.toLowerCase() } });
  const seen = new Set();
  return out.filter((h) => !seen.has(`${h.module}:${h.tab}`) && seen.add(`${h.module}:${h.tab}`)).slice(0, 4);
}
