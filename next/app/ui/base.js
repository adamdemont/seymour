// Shared pieces: drawing (preact + htm), icons, wording, moving between screens, messages and small controls.
import { options, html, render, Component, createContext, useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from '../vendor/preact.js';
import { nice, niceTime, asDay, today, daysBetween, isDayOnly, utcDay } from '../core/dates.js';
import { isPlaceKey, placeName } from '../core/places.js';
import { fieldLabel, moneyColumn, abroad, neverSafe, plainText } from '../core/registry.js';
import { tableName, oneOf, aOne } from '../core/names.js';
import { scoreCover } from '../core/spoilers.js';
import { tabsKey } from '../core/tabs.js';
import { together, unitLabel } from '../core/units.js';
// A button only sends its form when it says so (type="submit"). A browser takes the first button of a form for its send button otherwise, so Enter would press the X.
const drawn = options.vnode; options.vnode = (v) => { if (v.type === 'button' && v.props && !v.props.type) v.props.type = 'button'; drawn?.(v); };
export { html, render, Component, createContext, useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect };

/** Everything the screens share. main.js fills it in. */
export const app = { store: null, engine: null, mods: {}, plan: null, icons: {}, coming: new Set(), want: () => {}, ui: { privacy: false }, ver: 0 };
const watchers = new Set();
// What runs by itself (timers, listeners, checks) belongs to the open library, and stops with it.
const stops = new Set();
export const onClose = (f) => { stops.add(f); return () => stops.delete(f); };
export const every = (ms, f) => { const t = setInterval(f, ms); onClose(() => clearInterval(t)); };
export const listen = (on, type, f, o) => { on.addEventListener(type, f, o); onClose(() => on.removeEventListener(type, f, o)); };
/** The library is closing: stops everything of the kind above, and takes the screen down so nothing draws from what is gone. */
export function closeDown() { for (const f of [...stops]) { try { f(); } catch (e) { console.error(e); } } stops.clear(); clearTimeout(toastTimer); toastSet = null; const el = document.getElementById('app'); if (el) render(null, el); watchers.clear(); sheets = []; }
app.redraw = () => redraw();
export const redraw = () => { app.ver++; for (const f of [...watchers]) f(app.ver); };
export function useApp() { const [, set] = useState(0); useEffect(() => { watchers.add(set); return () => watchers.delete(set); }, []); return app; }

export function Icon({ name, size = 20, cls = '' }) {
  const d = app.icons[name] ?? app.icons.circle;
  return html`<svg class=${`ic ${cls}`} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(d ?? []).map(([tag, a]) => html`<${tag} ...${a} />`)}</svg>`;
}

// Where you are: #home, #x-calendar, #m-D01--tab, #t-D01--tool, #r-Vehicles-3, #l-Vehicles
// A private page (safety, abuse, health, legal) shows as #page, so its name is never in the browser's history or its address bar. Where it is goes along with the entry, so Back, Forward and Reload work as ever.
export const hides = { is: () => false }; const COVER = 'page';
/** The page you are on, whatever the address bar says. */
export const placeNow = () => { const h = location.hash.slice(1); return h === COVER ? history.state?.at ?? 'home' : h || 'home'; };
const moved = () => dispatchEvent(new Event('hashchange'));
export const go = (h) => { if (placeNow() === h) redraw(); else if (hides.is(h)) { history.pushState({ at: h }, '', `#${COVER}`); moved(); } else location.hash = h; };
/** An address typed, or opened from outside, is covered as soon as it is read. */
const coverUp = () => { const h = location.hash.slice(1); if (h && h !== COVER && hides.is(h)) history.replaceState({ at: h }, '', `#${COVER}`); };
globalThis.document?.addEventListener?.('click', (e) => { if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const a = e.target.closest?.('a[href^="#"]'); if (!a || a.target || a.hasAttribute('download')) return; const h = a.getAttribute('href').slice(1); if (hides.is(h)) { e.preventDefault(); go(h); } });
globalThis.addEventListener?.('popstate', () => setTimeout(() => { if (placeNow() !== lastAt) moved(); }, 0));
export const link = {
  mod: (c, tab) => `m-${c}${tab ? `--${tab}` : ''}`, tool: (c, k) => `t-${c}--${k}`, row: (t, r) => `r-${t}-${r.ID}`, table: (t, code) => `l-${t}${code ? `--${code}` : ''}`, x: (s) => (s === 'home' ? 'home' : `x-${s}`),
};
/** A printed label names its record by Key, which is the same on every device. On this one the page goes by number. */
const byLabel = (h) => { const m = /^r-([A-Za-z0-9]+)-(?!\d+$)(.+)$/.exec(h); if (!m || !app.store?.tables.has(m[1])) return h; let k = m[2]; try { k = decodeURIComponent(k); } catch { /* as it is */ } const r = app.store.byKey(m[1], k); return r ? link.row(m[1], r) : h; };
export function useRoute() { const [h, set] = useState(placeNow); useEffect(() => { const f = () => { coverUp(); set(placeNow()); }; addEventListener('hashchange', f); f(); /* the address may have changed before this began to listen */ return () => removeEventListener('hashchange', f); }, []); return byLabel(h); }
// What was searched for goes along to the page opened from Search or Add, and is forgotten on the next move.
let lastAt = globalThis.location ? placeNow() : 'home'; globalThis.addEventListener?.('hashchange', () => { const to = placeNow(); const h = app.ui.hand; if (h?.to === to && !h.used) h.used = true; else app.ui.hand = lastAt === 'x-search' && String(app.ui.q ?? '').trim().length > 2 ? { q: app.ui.q, to, used: true } : null; lastAt = to; });
/** The words that led to this page, or nothing. */
export const askedHere = () => { const h = app.ui.hand; return h && h.to === placeNow() ? h.q : ''; };
export const A = ({ to, children, cls = '', ...r }) => html`<a href=${`#${to}`} class=${cls} ...${r}>${children}</a>`;

/** Every date in the library, flat, once per change. */
let flat = null; let flatRev = -1;
export function allDates() { if (flatRev !== app.store.rev || !flat) { flat = []; const hid = app.store.hidden(); for (const l of app.store.dates.values()) for (const d of l) if (!hid.has(`${d.EntityType}|${d.EntityKey}`)) flat.push(d); flatRev = app.store.rev; } return flat; }
export const modName = (c) => app.plan.mods[c]?.name ?? 'Everywhere';
export const groupOf = (code) => app.plan.mods[code]?.group;
/** A grouping's name as people see it. The one called Home in the plan is Household, so it is never mistaken for the Home page. */
export const groupName = (g) => (g === 'Home' ? 'Household' : g);
export const colorVar = (code) => `var(--g-${(groupOf(code) ?? 'Productivity').toLowerCase()})`;
/** True while a module with its own lock is shut: nothing from it may show anywhere else. */
export const modLocked = (code) => { const m = app.store.one('ModuleSettings', { ModuleCode: code }); return !!m?.LockLevel && m.LockLevel !== 'None' && !(app.ui.opened?.[code] > Date.now()); };
export const modIcon = (code) => app.mods[code]?.icon ?? 'circle';
export const homeOf = (table) => app.store.t(table).meta.home;
export const Badge = ({ code, size = 34 }) => html`<span class="mbadge" style=${{ '--c': colorVar(code), width: `${size}px`, height: `${size}px` }}><${Icon} name=${modIcon(code)} size=${Math.round(size * 0.56)} /></span>`;

export { tableName, oneOf, aOne, plainText };
export const label = (t, c) => fieldLabel(typeof t === 'string' ? app.store.t(t) : t, c);
/** A label beside a value that already says its unit: "Takes: 10 min". */
// What a number is measured in, read from the column's name. The label gives up the unit when the value carries it: "Weight 8.4 lb", not "Weight pounds 8.4".
const UNITS = [[/SquareFeet$/, 'sq ft', 'square feet'], [/CubicFeet$/, 'cu ft', 'cubic feet'], [/Feet$/, 'ft', 'feet'], [/Inches$/, 'in', 'inches'], [/FluidOunces$/, 'fl oz', 'fluid ounces'], [/Ounces$/, 'oz', 'ounces'], [/Pounds$/, 'lb', 'pounds'], [/Grams$/, 'g', 'grams'], [/Mg$/, 'mg', 'mg'], [/Gallons$/, 'gal', 'gallons'], [/(?:Temperature|Temp\w*)F$/, '°F', 'f'], [/Mph$/, 'mph', 'mph'], [/Watts$/, 'W', 'watts'], [/Amps$/, 'A', 'amps'], [/Volts$/, 'V', 'volts'], [/KWh$/, 'kWh', 'k ?wh'], [/PSI$/, 'PSI', 'psi'], [/BPM$/, 'BPM', 'bpm'], [/Mbps$/, 'Mbps', 'mbps'], [/HeartRate$|^PulseRate$/, 'a minute', null], [/^(?!.*(?:Per|Tax))\w*(?:Odometer\w*|Mileage)$/, 'miles', null]];
// Percents whose names don't say so.
const PERCENTS = new Set('Accounts.InterestRate StudentAid.InterestRate Securities.ExpenseRatio InstrumentDetails.HumidityMin InstrumentDetails.HumidityMax MushroomGrows.TargetHumidityLow MushroomGrows.TargetHumidityHigh MushroomGrowGuides.HumidityLow MushroomGrowGuides.HumidityHigh FermentReadings.Brix'.split(' '));
export const isPercent = (t, c, row = null) => /Percent/.test(c) || PERCENTS.has(`${t.name}.${c}`) || (t.name === 'Discounts' && c === 'Value' && /Percent/i.test(row?.DiscountType ?? '')) || (t.name === 'FreelanceTerms' && c === 'Rate' && row?.RateType === 'Percent');
/** "How sure, 1 to 5": the label keeps the name, and the value says how far up it is: "3 of 5". */
const OUT_OF = /,? \(?(?:[01] to|out of) (\d+)\)?$/;
const isPercentName = (c) => /Percent$/.test(c); const unitMemo = new Map();
const unitOf = (t, c) => {
  const k = `${t.name}.${c}`; if (unitMemo.has(k)) return unitMemo.get(k); let l = (isPercentName(c) ? label(t, c).replace(/(?<=\w{3}) percent$/i, '') : label(t, c)).replace(/ ?\((?:in )?(?:minutes|miles|percent|%)\)$/i, ''); let unit = null; const col = t.byName.get(c);
  if (col && /^(DECIMAL|REAL|INTEGER)/.test(col.type) && !col.references && !/^Is|Year/.test(c)) for (const [re, u, word] of UNITS) if (re.test(c)) { const cut = word ? l.replace(new RegExp(`(?:,? ?\\((?:in )?${word}\\)|,? (?:in )?${word})$`, 'i'), '') : l; if (!word || cut === l ? !(u === 'miles' && /\bmiles?\b/i.test(l)) && !(word && new RegExp(`\\b${word}\\b`, 'i').test(l)) : cut.length > 2 && !/\b(how many|max|min|most|least|over|above|left|right|top|rain|snow|ice|hail|the|of|in|per)$/i.test(cut)) { unit = u; l = cut; } else if (cut !== l && /\b(max|min|most|least|over|above|left|right|top)$/i.test(cut)) unit = null; break; }
  const m = OUT_OF.exec(l); const top = m && col && !/month/i.test(l) && c !== 'StrokeIndex' ? Number(m[1]) : null; const out = { unit, label: top ? l.slice(0, m.index) : l, top }; unitMemo.set(k, out); return out;
};
export const shown = (t, c) => unitLabel(t, c, unitOf(t, c).label);
/** A field's value with everything that belongs to it: "3 lb", "page 188", "$20 to $22 an hour". */
export const fact = (t, col, row) => { const s = text(t, col, row); if (s === '' || scoreCover(app.store, t.name, col, row)) return s; const { top } = t.byName.has(col) ? unitOf(t, col) : {}; if (top && /^[\d.]+$/.test(s)) return `${s} of ${top}`; return together(t, col, row, (c) => (c === col ? s : text(t, c, row))) ?? s; };
/** Is this a phone-sized window? Lower blocks fold and lists start shorter there. */
export const isPhone = () => innerWidth < 700;
/** One line that opens to more. body is a function, so nothing inside is drawn until it is opened; it stays as you left it while Seymour is open. */
export function Fold({ k, name, count = null, hint = null, open = false, icon = null, side = null, keep = false, body }) {
  const [on, set] = useState(app.ui.folds?.[k] ?? open);
  return html`<section class=${`fold ${on ? 'on' : ''}`}><div class="foldh"><h2 class="foldt"><button type="button" class="foldb" aria-expanded=${on} onClick=${() => { app.ui.folds = { ...app.ui.folds, [k]: !on }; set(!on); }}>${icon && html`<${Icon} name=${icon} size=${19} />`}<span><b>${name}</b>${!on && hint && html`<small>${hint}</small>`}</span>${count !== null && html`<span class="count">${count}</span>`}<${Icon} name=${on ? 'chevron-up' : 'chevron-down'} size=${18} /></button></h2>${(!on || keep) && side}</div>${on && html`<div class="foldin">${body()}</div>`}</section>`;
}

export const isMoney = moneyColumn;
export const money = (n, cents = null) => { const v = Number(n); const c = cents ?? (Math.abs(v) < 1000 && !Number.isInteger(v)); return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 })}`; };
export const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });
export const when = (v) => { const s = asDay(v); if (!s || s.length < 10) return s ? nice(s) : ''; const n = daysBetween(today(), s); if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday'; if (n > 1 && n <= 14) return `In ${n} days`; if (n < -1 && n >= -14) return `${-n} days ago`; return nice(s, { short: true }); };
/** A value as text, for lists, search, copies and tooltips. */
/** Food and weight numbers the person asked not to see (Dietary: Food without numbers, Hide my weight). They stay saved. */
const NUTRIENT = /^(Calories|ProteinGrams|CarbGrams|FatGrams|FiberGrams|SugarGrams|SodiumMg|Grams|AmountPerServing)$/; const SCALE = new Set(['Weight', 'Body fat', 'Lean mass']);
export const numberOff = (t, col, row) => { const food = (t.name === 'FoodLog' || t.name === 'FoodNutrients') && NUTRIENT.test(col); const body = t.name === 'HealthMeasurements' && (col === 'Value' || col === 'ValueText') && SCALE.has(row?.MeasurementType) && !row.PetID; return (food || body) && (setting('food-no-numbers') === 'true' || (body && setting('hide-weight') === 'true')); };
export function text(t, col, row) {
  const c = t.byName.get(col); const v = row[col]; if (!c) return col === 'title' ? app.store.title(t.name, row) : String(v ?? '');
  if (v === null || v === undefined || v === '') return ''; if (numberOff(t, col, row)) return 'Hidden'; const shh = scoreCover(app.store, t.name, col, row); if (shh) return shh;
  if (t.name === 'LaterLetters' && c.type === 'TEXT' && /^(Content|Body|Text|LetterText)$/.test(col) && !row.OpenedAt && (row.OpenOnDate > today() || row.SealedAt)) return row.OpenOnDate > today() ? `Sealed until ${nice(row.OpenOnDate)}` : 'Sealed. Press Open it to read it.';
  if (c.references) return app.store.title(c.references, app.store.get(c.references, v));
  if (c.type === 'BOOLEAN') return v ? 'Yes' : 'No';
  if (c.type === 'DATE') return nice(col === 'Birthdate' && row.IsBirthYearKnown === 0 && String(v).length === 10 ? `0000${String(v).slice(4)}` : v, { short: true });
  if (c.type === 'DATETIME') return isDayOnly(t.name, col, row) ? nice(utcDay(v), { short: true }) : `${nice(v, { short: true })}, ${niceTime(v)}`;
  if (/ModuleCodes$/.test(col)) return String(v).split(/\s*,\s*/).map((x) => app.plan.mods[x]?.name ?? x).join(', ');
  if (isMoney(t, c, row)) return abroad(t, c, row) ? `${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${abroad(t, c, row)}` : money(v, !Number.isInteger(Number(v))); if (/Seconds$/.test(col) && !/ThirtySeconds$/.test(col)) { const n = Math.round(Number(v)); const p = (x) => String(x).padStart(2, '0'); return n >= 3600 ? `${Math.floor(n / 3600)}:${p(Math.floor(n / 60) % 60)}:${p(n % 60)}` : `${Math.floor(n / 60)}:${p(n % 60)}`; } if (/Bytes$/.test(col)) return v > 1e9 ? `${num((v / 1e9).toFixed(1))} GB` : v > 1e6 ? `${num((v / 1e6).toFixed(1))} MB` : `${Math.ceil(v / 1e3)} KB`; if (isPercent(t, col, row)) return `${num(v)}%`; const u = unitOf(t, col).unit; if (u) return `${num(v)}${u === '°F' ? '' : ' '}${u === 'miles' && Number(v) === 1 ? 'mile' : u}`;
  if (/Minutes?$|Miles$/.test(col) && /^(DECIMAL|REAL|INTEGER)/.test(c.type)) return /Miles$/.test(col) ? `${num(v)} ${Number(v) === 1 ? 'mile' : 'miles'}` : v >= 120 && v % 60 === 0 ? `${v / 60} hours` : `${num(v)} min`;
  if (/^(DECIMAL|REAL|INTEGER)/.test(c.type)) return /^Year|Year$/.test(col) ? String(v) : num(v);
  if (/EntityType$/.test(col)) return app.store.tables.has(v) ? tableName(v) : v;
  if (/EntityKey$/.test(col)) { const ty = row[col.replace(/Key$/, 'Type')]; return ty ? app.store.titleByKey(ty, v) ?? '' : v; }
  if (col === 'ModuleCode') return app.plan.mods[v]?.name ?? v;
  if (/Key$/.test(col) && !isPlaceKey(v)) return keyName(t, col, row) ?? v;
  return isPlaceKey(v) ? placeName(v) : plainText(String(neverSafe(col, v)));
}
/** A stored short name in words: where a case stands ("demand-sent") reads as that step's own name. */
export function keyName(t, col, row) {
  const s = app.store; const v = row[col]; let hit = null;
  if (t.name === 'LegalMatters' && col === 'StageKey') { hit = s.one('LegalPathSteps', { LegalPathID: row.LegalPathID, StepKey: v }) ?? s.one('LegalPathSteps', { StepKey: v }); return hit?.Name ?? sentence(v); }
  if (/^(Guide|Symptom|IfYesStep|IfNoStep|Step)Key$/.test(col)) for (const n of ['TechGuides', 'NatureGuides', 'FirstAidGuides', 'CareGuides', 'VehicleTroubleGuides', 'TechGuideSteps', 'NatureGuideSteps']) { const g = s.tables.get(n)?.byName; const k = g?.has('GuideKey') && !/Step/.test(col) ? 'GuideKey' : g?.has('StepKey') && /Step/.test(col) ? 'StepKey' : null; hit = k && s.one(n, { [k]: v }); if (hit) return s.title(n, hit); }
  return /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/.test(v) || /^[a-z]+$/.test(v) ? sentence(v) : null;
}
const sentence = (v) => { const w = String(v).replace(/-/g, ' '); return w[0].toUpperCase() + w.slice(1); };
// Public facts (guides, rules, prices anyone can look up) have nothing of yours in them, so Privacy mode leaves them alone. Where such a table also has a place for your own notes, only those are covered.
const PUBLIC = new Set('SchoolDetails Courses Exams WorkReleases WorkAvailability LibraryLoanRules CinemaDetails EventBroadcasts VenueDetails TheaterProductions TicketDeals TicketTypes SecurityMixes SecuritySplits SecurityPrices ProductPrices MembershipPlans MemberBenefits StorePolicies CharityProfiles EmployerMatchPrograms CollegeOutcomes Offices OfficeHolders OfficialDisclosures CampaignFinanceSummaries BallotContests Candidacies Endorsements PoliticalMessages LobbyingEngagements GovernmentServices Laws LocalRules HouseRuleIdeas UtilityRates BagRules TransitFares OpeningHours NatureSeasons Trails TakingRules WaterStations PlantSpecies ServicePlanOptions MovieDetails MagazineDetails ComicDetails CollectionSetItems HardwareModels CardPerks'.split(' '));
export const isPublic = (t, row = null) => !!t.meta.reference || PUBLIC.has(t.name) || (t.name === 'Templates' && !!row?.LibraryKey);
/** Should this be covered? Fields marked private always are while Privacy mode is on; a module can ask for more. */
export function isBlurred(t, col, row) {
  const mark = row?.Key ? markOf(t.name, row.Key) : null; if (mark?.BlurChoice === 'Always') return true;
  if (!app.ui.privacy || mark?.BlurChoice === 'Never') return false;
  if (isPublic(t, row)) return !t.meta.reference && t.name !== 'Templates' && t.meta.blur.includes(col);
  const level = levelOf(t.meta.home); const c = t.byName.get(col);
  if (level === 'Nothing') return false; if (level === 'Everything') return true;
  return t.meta.blur.includes(col) || (c && isMoney(t, c, row)) || /\$\s?\d/.test(String(row?.[col] ?? '')) || (level === 'Amounts and names' && (c?.references === 'People' || t.meta.title?.includes(col)));
}
export const markOf = (table, key) => app.store.marks().by.get(`${table}|${key}`) ?? null;
let levels = null; const levelOf = (code) => { if (levels?.rev !== app.store.rev) levels = { rev: app.store.rev, by: new Map(app.store.all('ModuleSettings').map((m) => [m.ModuleCode, m.BlurLevel])) }; return levels.by.get(code); };
export function Blur({ on, children }) {
  const [open, set] = useState(false); useEffect(() => { if (!open) return undefined; const k = setTimeout(() => set(false), 6000); return () => clearTimeout(k); }, [open]);
  if (!on) return children; return html`<span class=${`blur ${open ? 'open' : ''}`} role="button" tabindex="0" aria-label=${open ? undefined : 'Private. Press to show for a few seconds.'} title="Press to show" onClick=${(e) => { e.preventDefault(); e.stopPropagation(); set(!open); }} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(!open); } }}>${children}</span>`;
}
/** Words a tool wrote: while Privacy mode is on, anything with a dollar amount in it is covered, or all of it when the module asks for that. */
export const veiled = (x, code = null) => { if (!app.ui.privacy || x === null || x === undefined || typeof x === 'object' || x === '') return false; const level = levelOf(code); return level === 'Everything' || (level !== 'Nothing' && /\$\s?\d/.test(String(x))); };
export const Veil = ({ x, code }) => html`<${Blur} on=${veiled(x, code)}>${typeof x === 'string' ? plainText(x) : x}<//>`;
/** Only a state that needs someone to act gets a colored chip. Everything else is plain words. */
const ACT = /^(?:Overdue|Past due|Late|Failed|Expired|Lapsed|Broken|Problem|Disputed|Severe|Life-threatening|Urgent|Bounced|Suspended|Action needed)$/i;
/** A phone number, an email address or a street address opens the thing you use it with. */
export const dial = (x) => { const m = /(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}/.exec(String(x)); return m ? `tel:${m[0].replace(/[^\d+]/g, '')}` : null; };
export const mapTo = (x) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(x)}`;
const reach = (t, c, s) => { if (c?.references === 'Addresses') return { href: mapTo(s), target: '_blank', rel: 'noopener', title: 'Open a map' }; if (c?.type !== 'TEXT' || c.options) return null; if (/(?:Phone|PhoneNumber)$/.test(c.name)) { const h = dial(s); return h ? { href: h } : null; } if (/Email$/.test(c.name) && /^\S+@\S+\.\S+$/.test(s)) return { href: `mailto:${s}` }; if (c.name === 'AddressText' && /\d/.test(s)) return { href: mapTo(s), target: '_blank', rel: 'noopener', title: 'Open a map' }; return null; };
/** A field's value on screen: links go to the record, web addresses open, private ones are covered. */
export function Val({ t, col, row, plain = false }) {
  const c = t.byName.get(col); const s = fact(t, col, row); if (s === '') return html`<span class="none">Not set</span>`;
  let inner = s;
  if (!plain) {
    const to = reach(t, c, s); if (to) inner = html`<a ...${to}>${s}</a>`; else if (c?.references) inner = html`<${A} to=${link.row(c.references, { ID: row[col] })}>${s}<//>`;
    else if (/EntityKey$/.test(col)) { const x = app.store.byKey(row[col.replace(/Key$/, 'Type')], row[col]); if (x) inner = html`<${A} to=${link.row(row[col.replace(/Key$/, 'Type')], x)}>${s}<//>`; } else if (/^https:\/\//.test(s)) inner = html`<a href=${s} target="_blank" rel="noopener">${s.replace(/^https:\/\/(www\.)?/, '').slice(0, 60)}</a>`;
  }
  const chip = c?.options && ACT.test(s); return html`<${Blur} on=${isBlurred(t, col, row)}>${chip ? html`<span class=${`chip s-${tone(s)}`}>${s}</span>` : inner}<//>`;
}
const GOOD = /^(Done|Completed|Paid|Active|Yes|Received|Went|Watched|Read|Finished|Current|Good|Excellent|Approved|Resolved|Kept|Have it|Using|In use|Owned|Reconciled|Accepted|Passed|Works|Bought)/i; const BAD = /^(Overdue|Late|Failed|Denied|Expired|Refused|Broken|Lost|Declined|Poor|Problem|Disputed|Severe|Urgent|High|Canceled|Bounced)/i; const WAIT = /^(Waiting|Pending|Open|Asked|On hold|Applied|Submitted|Medium|Partly|Fair|Due|Promised|To |Not yet|In progress)/i;
export const tone = (s) => (BAD.test(s) ? 'bad' : WAIT.test(s) ? 'wait' : GOOD.test(s) ? 'good' : 'plain');

// Messages at the bottom of the screen, with Undo when there is something to undo.
let toastSet = null; let toastTimer = null;
/** It stays while the pointer or the focus is on it. */
const letGo = () => { if (document.querySelector('.toast')?.matches(':hover,:focus-within')) toastTimer = setTimeout(letGo, 1500); else toastSet?.(null); };
export function toast(message, { undo = false, action = null } = {}) { const b = undo === true ? app.store.lastBatch : undo; toastSet?.({ message, undo: b, action }); clearTimeout(toastTimer); toastTimer = setTimeout(letGo, undo || action ? 7000 : 4000); toastAt = Date.now(); }
/** Takes the message away at once, for what would open under it. */
export const hush = () => toastSet?.(null);
// A message belongs to the page it was made on. The Undo button at the top still works after it goes.
let toastAt = 0; globalThis.addEventListener?.('hashchange', () => { if (Date.now() - toastAt > 900) toastSet?.(null); });
export function Toast() {
  const [t, set] = useState(null); toastSet = set;
  return html`<div class="toastbox" role="status" aria-live="polite">${t && html`<div class="toast"><span>${t.message}</span>${t.undo && html`<button onClick=${() => { const what = app.store.get('ChangeBatches', t.undo)?.Label; const ok = app.store.undo(t.undo); set(null); toast(ok ? (what ? `Undone. ${what}` : 'Undone.') : 'That was already undone.'); }}>Undo</button>`}${t.action && html`<button onClick=${() => { set(null); t.action.run(); }}>${t.action.label}</button>`}<button class="x" aria-label="Close" onClick=${() => set(null)}><${Icon} name="x" size=${18} /></button></div>`}</div>`;
}
// Sheets: forms and pickers slide over the page. Several can stack.
let sheets = []; let sheetSet = null; let last = null; // the button that opened a sheet that closed a moment ago, for the next sheet it leads to
export const openSheet = (draw) => { toastSet?.(null); sheets = [...sheets, { id: Math.random(), draw, from: last ?? document.activeElement }]; sheetSet?.(sheets); };
/** Back to where you were: the button that opened the sheet, else the sheet under it, else the page. */
const goBackTo = (from) => { const under = sheets.at(-1)?.id; last = from; setTimeout(() => { last = null; if (sheets.at(-1)?.id !== under) return; if (from?.isConnected && from !== document.body) from.focus(); else if (!document.activeElement || document.activeElement === document.body) (sheets.length ? [...document.querySelectorAll('.sheet')].at(-1)?.querySelector('input,select,textarea,button') : document.getElementById('main'))?.focus({ preventScroll: true }); }, 0); };
/** Closes the sheet on top, saved or thrown away. The X, Escape and a press outside use leaveSheet. */
export const closeSheet = () => { const s = sheets.at(-1); sheets = sheets.slice(0, -1); sheetSet?.(sheets); if (s) goBackTo(s.from); };
const clear = () => { sheets = []; sheetSet?.(sheets); }; export const closeSheets = () => { const from = sheets[0]?.from; const some = sheets.length; clear(); if (some) goBackTo(from); };
/** What a form holds, box by box, noticed just before each press or key. A box that reads differently later was typed in. */
const boxesOf = (el) => [...(el?.querySelectorAll('input:not([type=search]):not([data-quiet]),textarea:not([readonly]),select,form [aria-pressed]') ?? [])];
const reads = (b) => (b.type === 'checkbox' || b.type === 'radio' ? String(b.checked) : 'value' in b && b.tagName !== 'BUTTON' ? b.value : b.getAttribute('aria-pressed'));
const notice = (s, el) => { s.was ??= new Map(); if (el?.querySelector('form,.sfoot .primary,[data-typed]')) for (const b of boxesOf(el)) if (!s.was.has(b)) s.was.set(b, reads(b)); };
/** Has something been typed or picked in this sheet that is not saved? */
const typedIn = (s) => !!s && (!!s.el?.querySelector('[data-unsaved]') || [...(s.was ?? [])].some(([b, x]) => reads(b) !== x));
const wrote = () => sheets.some(typedIn);
/** Closes the sheet, but asks first when something typed in it would be lost. */
export const leaveSheet = () => { const s = sheets.at(-1); if (typedIn(s)) keepAsk(() => closeSheet()); else closeSheet(); };
const keepAsk = (go) => { if (sheets.at(-1)?.asks) return; openSheet(() => html`<${SheetHead} title="Keep what you wrote?" /><div class="sbody"><p>It is not saved yet.</p></div><footer class="sfoot"><button class="danger" onClick=${() => { closeSheet(); go(); }}>Throw away</button><button class="primary" data-first onClick=${closeSheet}>Keep writing</button></footer>`); sheets.at(-1).asks = true; };
/** The page behind is changing (Back was pressed). True when a form with typed words stays open over it, and asks. */
export const holdSheets = () => { if (!wrote()) { clear(); return false; } keepAsk(closeSheets); return true; };
globalThis.addEventListener?.('beforeunload', (e) => { if (wrote()) e.preventDefault(); });
export function Sheets() {
  const [l, set] = useState(sheets); sheetSet = set;
  useEffect(() => { const f = (e) => { if (e.key === 'Escape' && sheets.length) { e.preventDefault(); leaveSheet(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return l.map((s) => html`<${SheetBox} key=${s.id} s=${s} />`);
}
const SEE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex="0"]';
function SheetBox({ s }) {
  const ref = useRef(); useLayoutEffect(() => { const el = ref.current; s.el = el; const h = el.querySelector('.shead h2'); if (h) { h.id = `sheet-${String(s.id).slice(2)}`; el.setAttribute('aria-labelledby', h.id); } (el.querySelector('[data-first]') ?? el.querySelector('.sbody :is(input:not([type=checkbox]),select,textarea)') ?? el.querySelector('input:not([type=checkbox]),select,textarea,button'))?.focus({ preventScroll: true }); notice(s, el); }, []);
  const look = () => notice(s, ref.current);
  const keys = (e) => {
    // Enter in a one-line box is the main button, in a sheet that isn't a form too.
    if (e.key === 'Enter' && !e.isComposing && !e.defaultPrevented && e.target.matches('input:not([type=checkbox]):not([type=file])') && !e.target.form) { const b = ref.current.querySelector('[data-enter],.sfoot .primary'); if (b) { e.preventDefault(); if (!b.disabled) b.click(); } return; }
    if (e.key !== 'Tab') return; const f = [...ref.current.querySelectorAll(SEE)].filter((x) => x.offsetParent && x.tabIndex >= 0); if (!f.length) return; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  };
  return html`<div class="scrim" onMouseDown=${(e) => { if (e.target === e.currentTarget) { e.preventDefault(); leaveSheet(); } }}><div class="sheet" ref=${ref} role="dialog" aria-modal="true" tabindex="-1" onPointerDownCapture=${look} onKeyDownCapture=${look} onKeyDown=${keys}>${s.draw()}</div></div>`;
}
export const SheetHead = ({ title, sub, code }) => html`<header class="shead">${code && html`<${Badge} code=${code} size=${36} />`}<div><h2>${title}</h2>${sub && html`<p>${sub}</p>`}</div><button class="iconb" aria-label="Close" onClick=${leaveSheet}><${Icon} name="x" /></button></header>`;
/** Asks before something that can't be taken back. */
export const ask = (title, body, yes, f) => openSheet(() => html`<${SheetHead} title=${title} /><div class="sbody"><p>${body}</p></div><footer class="sfoot"><button onClick=${closeSheet}>Cancel</button><button class="danger" data-first onClick=${() => { closeSheet(); f(); }}>${yes}</button></footer>`);

export async function copy(s, what = 'Copied.') { try { await navigator.clipboard.writeText(s); toast(what); return true; } catch { openSheet(() => html`<${SheetHead} title="Copy this" sub="Your browser blocked the copy button. Select the text and copy it." /><div class="sbody"><textarea readonly rows="14" class="wide" onFocus=${(e) => e.target.select()}>${s}</textarea></div>`); return false; } }
/** Offers a file. Inside another page, that page asks first. */
export async function saveFile(name, data) { if (!window.claude && window.top === window) { try { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'application/octet-stream' })); const a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true; } catch { toast('The file was not saved.'); return false; } } const d = await Promise.race([window.claude?.use?.('downloads') ?? null, new Promise((r) => { setTimeout(() => r(null), 4000); })]); if (!d && typeof data === 'string' && data.length > 200000) { toast("This window can't save files, so nothing was saved. Open Seymour in a browser tab and try again."); return false; } if (!d) return typeof data === 'string' ? copy(data, 'Saving files is not available here, so the text was copied instead.') : (toast('Saving files is not available in this window.'), false); try { await d.save({ filename: name, data }); return true; } catch { toast('The file was not saved.'); return false; } }
export const Seg = ({ value, options, onChange, name }) => html`<div class="seg" role="group" aria-label=${name}>${options.map((o) => { const v = o.value ?? o; return html`<button type="button" aria-pressed=${v === value} onClick=${() => onChange(v)}>${o.icon && html`<${Icon} name=${o.icon} size=${17} />`}<span>${o.label ?? o}</span></button>`; })}</div>`;
export const Switch = ({ on, onChange, label: l, id }) => html`<button type="button" role="switch" aria-checked=${on ? 'true' : 'false'} aria-label=${l} id=${id} class="switch" onClick=${() => onChange(!on)}><i /></button>`;
export const Empty = ({ icon = 'inbox', children }) => html`<div class="empty"><${Icon} name=${icon} size=${30} /><p>${children}</p></div>`;
export const PageHead = ({ title, sub, code, icon, children, crumb, beside }) => html`<header class="phead">${code ? html`<${Badge} code=${code} size=${48} />` : icon && html`<span class="mbadge neutral" style=${{ width: '48px', height: '48px' }}><${Icon} name=${icon} size=${26} /></span>`}<div class="ptitle">${crumb && html`<div class="crumb">${crumb}</div>`}${beside ? html`<div class="titleline"><h1>${title}</h1>${beside}</div>` : html`<h1>${title}</h1>`}${sub && html`<p>${sub}</p>`}</div>${children && html`<div class="pact">${children}</div>`}</header>`;
/** Bars that open the records behind them. */
export function Bars({ items, money: m = false, onPick, unit = '' }) {
  const max = Math.max(1e-9, ...items.map((i) => Math.abs(i.value)));
  return html`<div class="bars">${items.map((i) => { const B = onPick ? 'button' : 'div'; return html`<${B} class="bar" onClick=${onPick && (() => onPick(i))} style=${i.color ? { '--c': i.color } : {}}><span class="bl">${i.label}</span><span class="bt"><i class=${i.value < 0 ? 'neg' : ''} style=${{ width: `${(Math.abs(i.value) / max) * 100}%` }} /></span><span class="bv"><${Blur} on=${m && app.ui.privacy}>${m ? money(i.value) : `${num(i.value)}${unit}`}<//></span><//>`; })}</div>`;
}
export function Line({ items, money: m = false }) {
  const w = 640; const h = 200; const vals = items.map((i) => i.value); const low = Math.min(...vals); const top = Math.max(...vals); const lo = low > 0 && low > top * 0.5 ? low - Math.max((top - low) * 0.4, top * 0.02) : Math.min(0, low); const hi = Math.max(...vals, lo + 1); const x = (i) => 8 + (i / Math.max(1, items.length - 1)) * (w - 16); const y = (v) => h - 26 - ((v - lo) / (hi - lo)) * (h - 50); const f = (v) => (m ? money(v) : num(v)); const [at, set] = useState(items.length - 1); const cur = items[Math.min(at, items.length - 1)]; const every = Math.ceil(items.length / 8);
  if (!items.length) return null;
  return html`<figure class="line"><figcaption><b><${Blur} on=${m && app.ui.privacy}>${f(cur.value)}<//></b> ${cur.label}</figcaption><svg viewBox=${`0 0 ${w} ${h}`} role="img" aria-label=${m && app.ui.privacy ? 'Private amounts' : items.map((i) => `${i.label} ${f(i.value)}`).join(', ')} onPointerMove=${(e) => { const r = e.currentTarget.getBoundingClientRect(); set(Math.max(0, Math.min(items.length - 1, Math.round(((e.clientX - r.left) / r.width) * (items.length - 1))))); }}><line x1="8" x2=${w - 8} y1=${y(lo)} y2=${y(lo)} class="axis" /><polyline points=${items.map((i, k) => `${x(k)},${y(i.value)}`).join(' ')} />${items.map((i, k) => html`<circle cx=${x(k)} cy=${y(i.value)} r=${k === at ? 6 : 3} />${k % every === 0 && html`<text x=${x(k)} y=${h - 6} text-anchor=${k === 0 ? 'start' : k === items.length - 1 ? 'end' : 'middle'}>${i.label}</text>`}`)}</svg></figure>`;
}
let qrMaker = null;
/** A code a phone camera can read: a contact card, a guest Wi-Fi login. Made on the device. */
export function QR({ text: q }) {
  const [ok, set] = useState(!!qrMaker); useEffect(() => { if (qrMaker) set(true); else import('../vendor/qrcode.js').then((m) => { m.qrcode.stringToBytes = (x) => [...new TextEncoder().encode(x)]; qrMaker = m.qrcode; set(true); }); }, []); if (!ok) return null;
  const c = qrMaker(0, 'M'); c.addData(q); c.make(); const n = c.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return html`<svg class="qr" role="img" aria-label="A code to scan with a phone camera" viewBox=${`0 0 ${n + 8} ${n + 8}`} shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d=${d} fill="#000" /></svg>`;
}
export const isOn = (code) => app.store.one('ModuleSettings', { ModuleCode: code })?.IsOn !== 0;
export const setting = (k, d = null) => app.store?.one('Settings', { SettingKey: k })?.SettingValue ?? d;
export function saveSetting(k, v, l = k) { const s = app.store; const r = s.one('Settings', { SettingKey: k }); const rec = s.recording; s.recording = false; s.save('Settings', { SettingKey: k, SettingLabel: r?.SettingLabel ?? l, SettingValue: String(v), Description: r?.Description ?? l }, { id: r?.ID ?? null }); s.recording = rec; redraw(); }
/** Saves a row without a line in the history: opens, switches, layout. */
export function quietSave(table, find, set) { const s = app.store; const rec = s.recording; s.recording = false; try { const r = s.one(table, find); return s.save(table, r ? set : { ...find, ...set }, { id: r?.ID ?? null }); } finally { s.recording = rec; redraw(); } }
export const modSet = (code, set) => quietSave('ModuleSettings', { ModuleCode: code }, set);
/** Your own choice of pages for one module. It stays on this device with the other settings. */
export const saveTabs = (code, x) => saveSetting(tabsKey(code), JSON.stringify(x), `Pages of ${modName(code)}`);
/** Simple or Everything: one switch, the same wherever it shows. */
export const setSimple = (on) => { saveSetting('simple', on ? '1' : '0', 'Simple or Everything'); app.restyle?.(); toast(on ? 'Simple: the few most useful pages and tools in each module.' : 'Everything is showing.'); };
/** The same choice as one press, for places where people look for it. */
export const SimpleFlip = ({ cls = '' }) => { const on = setting('simple', '0') === '1'; return html`<button type="button" class=${cls} onClick=${() => { setSimple(!on); }}><${Icon} name=${on ? 'layout-grid' : 'feather'} size=${17} /><span>${on ? 'Show everything' : 'Simple view'}</span></button>`; };
export const SimplePick = () => html`<${Seg} name="How much to show" value=${setting('simple', '0')} onChange=${(v) => setSimple(v === '1')} options=${[{ value: '1', label: 'Simple', icon: 'feather' }, { value: '0', label: 'Everything', icon: 'layout-grid' }]} />`;
export const mark = (table, key, set) => quietSave('RecordMarks', { EntityType: table, EntityKey: key }, set);

/** Keeps one broken part from taking the page with it. It says so in plain words, and tries again when what it shows changes or the page does. */
export class Safe extends Component {
  constructor() { super(); this.state = { e: null, at: null }; }
  componentDidCatch(e) { console.error(e); this.setState({ e, at: `${placeNow()}|${app.ver}|${this.props.on ?? ''}` }); }
  componentDidUpdate() { if (this.state.e && this.state.at !== `${placeNow()}|${app.ver}|${this.props.on ?? ''}`) this.setState({ e: null, at: null }); }
  render() { if (!this.state.e) return this.props.children; const words = `${this.props.what ?? 'This part'} couldn't be shown. Nothing was lost, and the rest of the page still works.`; return this.props.row ? html`<li class="row"><span class="rmain"><span class="rs">${words}</span></span></li>` : html`<p class="warn" role="status"><span>${words}</span> <button type="button" onClick=${() => this.setState({ e: null, at: null })}>Try again</button></p>`; }
}
/** What f gives, or `or` when it fails. */
export const tried = (f, or) => { try { return f(); } catch (e) { console.error(e); return or; } };
