// The sums the design's tools work out (app/spec/own/*.jsx), kept apart so they can be tested.

/** A tap in the newborn log. @typedef {{ at: number, kind: 'feed' | 'bottle' | 'wet' | 'dirty' | 'sleep' | 'wake', oz?: number }} Entry */

/**
 * A match as people write it: "50% up to 6%", "100% of the first 4%", "dollar for dollar up to 5%",
 * "up to 3%". Returns the share matched (1 = dollar for dollar) and the share of pay it stops at.
 * @param {unknown} text
 */
export function parseMatch(text) {
  const s = String(text ?? '').toLowerCase();
  const pcts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]));
  if (!pcts.length) return null;
  const upTo = pcts[pcts.length - 1];
  const rate = pcts.length > 1 ? pcts[0] / 100 : 1;
  return { rate, upTo };
}

/**
 * Full retirement age (Social Security Administration): 66 for 1943 to 1954, two months more for each
 * year from 1955, and 67 from 1960. In months.
 * @param {number} born
 */
export function fullAgeMonths(born) {
  if (born <= 1954) return 66 * 12;
  if (born >= 1960) return 67 * 12;
  return 66 * 12 + (born - 1954) * 2;
}

/**
 * A monthly benefit claimed at an age (in months), from the benefit at full retirement age: 5/9 of 1%
 * less a month for the first 36 months early and 5/12 of 1% for each month before that; 2/3 of 1%
 * more a month after it, up to 70.
 * @param {number} atFull @param {number} age @param {number} full
 */
export function benefitAt(atFull, age, full) {
  if (age < full) {
    const early = full - age;
    const cut = Math.min(early, 36) * (5 / 9) / 100 + Math.max(early - 36, 0) * (5 / 12) / 100;
    return atFull * (1 - cut);
  }
  return atFull * (1 + (Math.min(age, 70 * 12) - full) * (2 / 3) / 100);
}

/**
 * The last day's totals from a log: feeds, ounces from bottles, wet and dirty diapers, and hours
 * asleep (a sleep with no wake yet counts up to now).
 * @param {Entry[]} log @param {number} now
 */
export function dayTotals(log, now) {
  const day = log.filter((e) => e.at > now - 86_400_000);
  let asleep = 0; let from = 0;
  for (const e of [...log].sort((a, b) => a.at - b.at)) {
    if (e.kind === 'sleep') from = e.at;
    if (e.kind === 'wake' && from) { asleep += Math.max(0, e.at - Math.max(from, now - 86_400_000)); from = 0; }
  }
  if (from) asleep += now - Math.max(from, now - 86_400_000);
  return {
    feeds: day.filter((e) => e.kind === 'feed' || e.kind === 'bottle').length,
    oz: day.filter((e) => e.kind === 'bottle').reduce((s, e) => s + (Number(e.oz) || 0), 0),
    wet: day.filter((e) => e.kind === 'wet').length,
    dirty: day.filter((e) => e.kind === 'dirty').length,
    hours: Math.round((asleep / 3_600_000) * 10) / 10,
    sleeping: Boolean(from),
  };
}

/**
 * Each chore moves to the next person, in name order, so everyone takes a turn at every chore.
 * Returns the chore's key and who it goes to.
 * @param {{ key: string, AssignedPersonID?: string | null }[]} chores @param {string[]} people
 */
export function rotated(chores, people) {
  if (people.length < 2) return [];
  return chores.filter((c) => c.AssignedPersonID).map((c) => {
    const at = people.indexOf(/** @type {string} */ (c.AssignedPersonID));
    return { key: c.key, to: people[(at + 1) % people.length] };
  });
}

/**
 * What something handmade cost, and prices from a common maker's rule of thumb: materials, plus
 * hours at your rate, plus a share of both for tools, wear and fees, is the cost; wholesale is
 * twice that and retail twice wholesale. Rounded to cents.
 * @param {number[]} materials @param {number} hours @param {number} rate per hour @param {number} overheadPct
 */
export function makerPrice(materials, hours, rate, overheadPct) {
  const c = (/** @type {number} */ x) => Math.round(x * 100) / 100;
  const m = materials.reduce((s, x) => s + (Number(x) || 0), 0);
  const labor = hours * rate;
  const overhead = (m + labor) * (overheadPct / 100);
  const cost = m + labor + overhead;
  return { materials: c(m), labor: c(labor), overhead: c(overhead), cost: c(cost), wholesale: c(cost * 2), retail: c(cost * 4) };
}

/**
 * Practice by skill this week (from Monday) and the days in a row with any practice, up to today.
 * @param {{ PracticeDate?: string | null, Skill?: string | null, Minutes?: number | null }[]} rows @param {string} today YYYY-MM-DD
 */
export function practiceWeek(rows, today) {
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
  /** @type {Map<string, number>} */ const bySkill = new Map();
  for (const r of rows) if (r.PracticeDate && r.PracticeDate >= monday && today >= r.PracticeDate) bySkill.set(String(r.Skill ?? ''), (bySkill.get(String(r.Skill ?? '')) ?? 0) + (Number(r.Minutes) || 0));
  const days = new Set(rows.map((r) => r.PracticeDate).filter(Boolean));
  let streak = 0;
  for (let x = d.getTime(); days.has(new Date(x).toISOString().slice(0, 10)); x -= 86_400_000) streak++;
  return { bySkill: [...bySkill].sort((a, b) => b[1] - a[1]), streak };
}

/**
 * Homes newest first, the way federal forms ask, with the months no home covers between them
 * (a gap to explain or fill). Dates are YYYY-MM; a home with no move-out date is "to now".
 * @template {{ MoveInDate?: unknown, MoveOutDate?: unknown }} H
 * @param {H[]} homes @param {string} now YYYY-MM
 * @returns {{ list: H[], gaps: { from: string, to: string }[] }}
 */
export function addressHistory(homes, now) {
  const m = (/** @type {string} */ s) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1;
  const list = homes.filter((h) => /^\d{4}-\d{2}/.test(String(h.MoveInDate ?? ''))).sort((a, b) => String(b.MoveInDate).localeCompare(String(a.MoveInDate)));
  /** @type {{ from: string, to: string }[]} */ const gaps = [];
  for (let i = 0; i + 1 < list.length; i++) {
    const newer = m(String(list[i].MoveInDate).slice(0, 7));
    const olderOut = list[i + 1].MoveOutDate ? m(String(list[i + 1].MoveOutDate).slice(0, 7)) : m(now);
    if (newer - olderOut > 1) {
      const f = olderOut + 1, tt = newer - 1;
      const s = (/** @type {number} */ x) => `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, '0')}`;
      gaps.push({ from: s(f), to: s(tt) });
    }
  }
  return { list, gaps };
}

/**
 * Which carrier a tracking number probably belongs to, from its shape (UPS 1Z…, USPS 20 to 22
 * digits starting with 9 or an international S10 code ending US, FedEx 12 or 15 digits, DHL Express
 * 10 digits). Shapes overlap, so this is a guess the person can change.
 * @param {string} raw @returns {'UPS' | 'USPS' | 'FedEx' | 'DHL' | null}
 */
export function carrierOf(raw) {
  const n = raw.replace(/[\s-]/g, '').toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return 'UPS';
  if (/^9\d{19,21}$/.test(n) || /^[A-Z]{2}\d{9}US$/.test(n)) return 'USPS';
  if (/^(\d{12}|\d{15})$/.test(n)) return 'FedEx';
  if (/^\d{10}$/.test(n)) return 'DHL';
  return null;
}

/**
 * Monthly use from a Green Button (ESPI) XML file: its interval readings added up by the month they
 * start in (local time from the file's own offset when it has one). Only electricity in watt-hours
 * (ESPI unit 72) is read; anything else says so.
 * @param {string} xml @returns {{ months: { month: string, kWh: number }[], unit: string | null, readings: number }}
 */
export function greenButton(xml) {
  const tag = (/** @type {string} */ name) => new RegExp(`<(?:\\w+:)?${name}>\\s*(-?\\d+)\\s*</(?:\\w+:)?${name}>`);
  const uom = xml.match(tag('uom'))?.[1] ?? null;
  const power = Number(xml.match(tag('powerOfTenMultiplier'))?.[1] ?? 0);
  const offset = Number(xml.match(tag('tzOffset'))?.[1] ?? 0);
  if (uom !== '72') return { months: [], unit: uom, readings: 0 };
  /** @type {Map<string, number>} */ const by = new Map();
  let readings = 0;
  for (const m of xml.matchAll(/<(?:\w+:)?IntervalReading>([\s\S]*?)<\/(?:\w+:)?IntervalReading>/g)) {
    const start = Number(m[1].match(tag('start'))?.[1]);
    const value = Number(m[1].match(tag('value'))?.[1]);
    if (!Number.isFinite(start) || !Number.isFinite(value)) continue;
    const month = new Date((start + offset) * 1000).toISOString().slice(0, 7);
    by.set(month, (by.get(month) ?? 0) + (value * 10 ** power) / 1000);
    readings++;
  }
  return { months: [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([month, kWh]) => ({ month, kWh: Math.round(kWh * 10) / 10 })), unit: 'kWh', readings };
}

/**
 * The last day to cancel under the FTC Cooling-Off Rule: midnight of the third business day after
 * the sale, where business days are Monday through Saturday (Sundays don't count). Federal holidays
 * don't count either; the sheet says to add a day for one.
 * @param {string} sale YYYY-MM-DD @returns {string}
 */
export function coolingOffEnds(sale) {
  const d = new Date(`${sale}T12:00:00Z`);
  for (let n = 0; n < 3;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 0) n++; }
  return d.toISOString().slice(0, 10);
}

/**
 * Free evenings (6 to 10 PM on weekdays) and free weekend days (10 AM to 10 PM) in the days after
 * `from`, in the device's local time, given events as start and end in UTC ms. An event with no end
 * takes an hour.
 * @param {{ StartAt?: number | null, EndAt?: number | null }[]} events @param {Date} from @param {number} days
 * @returns {{ day: string, part: 'evening' | 'day' }[]}
 */
export function freeTimes(events, from, days) {
  const busy = events.filter((e) => Number(e.StartAt)).map((e) => [Number(e.StartAt), Number(e.EndAt) || Number(e.StartAt) + 3_600_000]);
  /** @type {{ day: string, part: 'evening' | 'day' }[]} */ const out = [];
  for (let i = 1; i <= days; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), weekend ? 10 : 18).getTime();
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 22).getTime();
    if (busy.some(([s, e]) => s < end && start < e)) continue;
    out.push({ day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, part: weekend ? 'day' : 'evening' });
  }
  return out;
}

/**
 * Friends past their touch-base time, most overdue first: days since the last contact beyond
 * how often you meant to reach out (never contacted counts as most overdue).
 * @template {{ every?: number | null, lastDate?: string | null }} C
 * @param {C[]} contacts @param {string} today YYYY-MM-DD @returns {(C & { over: number })[]}
 */
export function overdue(contacts, today) {
  const t0 = Date.parse(`${today}T12:00:00Z`);
  return contacts.filter((c) => Number(c.every) > 0).map((c) => {
    const since = c.lastDate ? Math.floor((t0 - Date.parse(`${String(c.lastDate).slice(0, 10)}T12:00:00Z`)) / 86_400_000) : Infinity;
    return { ...c, over: since - Number(c.every) };
  }).filter((c) => c.over > 0).sort((a, b) => b.over - a.over);
}

/** Miles between two points on the earth (great circle). @param {number} lat1 @param {number} lon1 @param {number} lat2 @param {number} lon2 */
export function milesBetween(lat1, lon1, lat2, lon2) {
  const r = (/** @type {number} */ d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * When each medicine needs refilling: its Refill by date, or the day its last fill runs out
 * (filled date plus days' supply). Medicines stopped, or with neither, are left out. Soonest first.
 * @template {{ Status?: unknown, NextRefillDate?: unknown, LastFilledDate?: unknown, DaysSupply?: unknown }} M
 * @param {M[]} meds @returns {{ med: M, by: string }[]}
 */
export function refillsDue(meds) {
  /** @type {{ med: M, by: string }[]} */ const out = [];
  for (const med of meds) {
    if (med.Status === 'Stopped') continue;
    let by = typeof med.NextRefillDate === 'string' && med.NextRefillDate.length >= 10 ? med.NextRefillDate.slice(0, 10) : '';
    const days = Number(med.DaysSupply);
    if (!by && typeof med.LastFilledDate === 'string' && med.LastFilledDate.length >= 10 && 0 < days) {
      const d = new Date(`${med.LastFilledDate.slice(0, 10)}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + days);
      by = d.toISOString().slice(0, 10);
    }
    if (by) out.push({ med, by });
  }
  return out.sort((a, b) => a.by.localeCompare(b.by));
}

/**
 * Earthquakes in a USGS GeoJSON feed within `miles` of any of your places, nearest place named,
 * newest first. @param {any} feed @param {{ name: string, lat: number, lon: number }[]} places @param {number} miles
 * @returns {{ id: string, mag: number, where: string, at: number, url: string, near: string, miles: number }[]}
 */
export function quakesNear(feed, places, miles) {
  const out = [];
  for (const f of Array.isArray(feed?.features) ? feed.features : []) {
    const [lon, lat] = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
    const p = f?.properties ?? {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(p.mag) || !Number.isFinite(p.time)) continue;
    let best = null;
    for (const pl of places) {
      const d = milesBetween(pl.lat, pl.lon, lat, lon);
      if (miles >= d && (!best || best.miles > d)) best = { near: pl.name, miles: d };
    }
    if (!best) continue;
    const url = typeof p.url === 'string' && p.url.startsWith('https://earthquake.usgs.gov/') ? p.url : '';
    out.push({ id: String(f.id ?? `${lat},${lon},${p.time}`), mag: p.mag, where: typeof p.place === 'string' ? p.place.slice(0, 200) : '', at: p.time, url, near: best.near, miles: Math.round(best.miles) });
  }
  return out.sort((a, b) => b.at - a.at);
}

/** The kinds of clause worth a second look in a contract, each with what marks it. */
export const CLAUSES = /** @type {const} */ ([
  ['renew', /\b(auto(matic(ally)?)?[- ]?renew\w*|renew\w* automatically|evergreen|successive (terms|periods))\b/i],
  ['cancel', /\b(cancel\w*|terminat\w*|notice of non-?renewal)\b/i],
  ['fees', /(\$\s?\d[\d,]*(\.\d\d)?|\b(fee|fees|penalt\w*|late charge|interest at)\b)/i],
  ['disputes', /\b(arbitrat\w*|class[- ]action|jury trial|waive\w*|governing law|venue)\b/i],
  ['dates', /\b(within \d+ (business |calendar )?days|\d+ days'? (prior |written )?notice|(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}|\d{1,2}\/\d{1,2}\/\d{2,4}|term of \d+ (months?|years?))\b/i],
  ['data', /\b(personal (data|information)|third[- ]part(y|ies)|share your|sell your)\b/i],
]);

/**
 * The sentences of a contract worth a second look, by kind (a sentence can be more than one kind).
 * @param {string} text @returns {Record<'renew' | 'cancel' | 'fees' | 'disputes' | 'dates' | 'data', string[]>}
 */
export function clauses(text) {
  const sentences = String(text).replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+(?=[A-Z0-9("])/).map((s) => s.trim()).filter((s) => s.length > 3).slice(0, 4000);
  /** @type {Record<string, string[]>} */ const out = Object.fromEntries(CLAUSES.map(([k]) => [k, []]));
  for (const s of sentences) for (const [k, re] of CLAUSES) if (re.test(s) && out[k].length < 25) out[k].push(s.slice(0, 600));
  return /** @type {any} */ (out);
}

/** A loan's monthly principal and interest. @param {number} amount @param {number} ratePct a year @param {number} years */
export function monthlyPayment(amount, ratePct, years) {
  const n = Math.round(years * 12);
  if (!(amount > 0) || !(n > 0)) return 0;
  const r = ratePct / 100 / 12;
  return r > 0 ? (amount * r) / (1 - (1 + r) ** -n) : amount / n;
}

/**
 * A mover's public record on FMCSA's SAFER site, by the number typed in Check a mover: "MC 123456" (or
 * "MC-123456") opens it by MC number, anything else by USDOT number. Needs no key. The address is SAFER's
 * own Company Snapshot search (safer.fmcsa.dot.gov/CompanySnapshot.aspx posts to query.asp, which also
 * answers these fields in the address; checked December 19, 2026, for a USDOT and an MC number).
 * Null when no digits were typed.
 * @param {string} typed @returns {string | null}
 */
export function saferLink(typed) {
  const digits = String(typed ?? '').replace(/\D/g, '').slice(0, 8);
  if (!digits) return null;
  const by = /^\s*mc\b|^\s*mc[-\s]?\d/i.test(String(typed)) ? 'MC_MX' : 'USDOT';
  return `https://safer.fmcsa.dot.gov/query.asp?searchtype=ANY&query_type=queryCarrierSnapshot&query_param=${by}&query_string=${digits}`;
}

/**
 * Clothes for a trip (Wardrobe > Pack for a trip): the trip's days and season (by the month it starts, as
 * seasons fall in the United States), and from the closet the items for that season (or any season) of
 * each kind, as many as the trip needs: a top a day and a bottom for every two days up to a week (then
 * laundry), sleepwear, a second pair of shoes, a jacket outside summer, and workout clothes if you have any.
 * @param {any[]} closet @param {string} start @param {string | null} end
 */
export function packFor(closet, start, end) {
  const a = new Date(`${start.slice(0, 10)}T12:00:00Z`);
  const b = new Date(`${String(end ?? start).slice(0, 10)}T12:00:00Z`);
  const days = Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1);
  const month = a.getUTCMonth();
  const season = month <= 1 || month === 11 ? 'Winter' : month <= 4 ? 'Spring' : month <= 7 ? 'Summer' : 'Fall';
  const fits = (/** @type {any} */ c) => { const s = String(c.Seasons ?? ''); return !s || s.split(/[,;|\n]/).map((x) => x.replace(/[[\]"]/g, '').trim()).includes(season); };
  const week = Math.min(days, 7);
  const want = /** @type {[string, number][]} */ ([
    ['Top', week], ['Bottom', Math.ceil(week / 2)], ['Sleepwear', 1], ['Shoes', days > 2 ? 2 : 1],
    ...(/** @type {[string, number][]} */ (season === 'Summer' ? [] : [['Outerwear', 1]])),
  ]);
  if (closet.some((c) => c.ClothingType === 'Activewear')) want.push(['Activewear', Math.min(2, Math.ceil(days / 3))]);
  const lines = want.map(([type, count]) => {
    const items = closet.filter((c) => c.ClothingType === type && fits(c)).sort((x, y) => String(y.LastWornDate ?? '').localeCompare(String(x.LastWornDate ?? ''))).slice(0, count);
    return { type, count, items };
  });
  return { days, season, lines };
}

/**
 * How home prices moved in a ZIP code, from FHFA's annual index (app/public/data/hpi): the latest
 * reported year and the percent change over one, five and ten years to it (null where a year is missing).
 * @param {(number | null)[]} values index for each year from start @param {number} start
 * @returns {{ year: number, y1: number | null, y5: number | null, y10: number | null } | null}
 */
export function priceTrend(values, start) {
  let i = values.length - 1;
  while (i >= 0 && values[i] == null) i--;
  if (i < 0) return null;
  const now = /** @type {number} */ (values[i]);
  const back = (/** @type {number} */ n) => { const v = values[i - n]; return i - n >= 0 && v != null && v > 0 ? Math.round(((now / v) - 1) * 1000) / 10 : null; };
  return { year: start + i, y1: back(1), y5: back(5), y10: back(10) };
}
