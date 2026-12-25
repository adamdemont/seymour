// The guide engine the four Technology modules share. Not a module.
// A guide is a TechGuides row with TechGuideSteps. A step ticks itself when its DoneWhen test is true of the family's
// records; a step you do by hand is ticked in GuideProgress. Records win over ticks when the two disagree.
import { test, pick } from '../core/rules.js';
import { addTo, asDay, clock, daysBetween, nice, toDay, today } from '../core/dates.js';
import { list, meId, plural } from './health.js';
import { html } from '../vendor/preact.js';
import { Steps } from './steps.js';

export { list, plural };
export const sh = (v) => nice(v, { short: true });
export const low = (t) => (t && !/^([A-Z][A-Z0-9]|I\b|Wi-Fi)/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
export const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
/** "Kitchen table" goes in the middle of a sentence without its capital, but "HDMI" and "Slab" keep theirs. */
export const n1 = (x, d = 0) => (Number(x) || 0).toLocaleString('en-US', { maximumFractionDigits: d });
/** Joins notes into sentences, each with its own period. */
export const say = (...p) => p.filter(Boolean).map((x) => String(x).trim()).map((x) => (/[.?!"]$/.test(x) ? x : `${x}.`)).join(' ') || null;
export const checked = (row) => (row?.CheckedDate ? `Checked ${sh(row.CheckedDate)}` : 'Not checked yet');
export const ago = (v, now = today()) => { const d = daysBetween(v, now); return d < 0 ? `in ${plural(-d, 'day')}` : d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : d < 730 ? `${Math.round(d / 30.4)} months ago` : `${Math.floor(d / 365.25)} years ago`; };
export const until = (v, now = today()) => { const d = daysBetween(now, v); return d < 0 ? ago(v, now) : d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < 60 ? `in ${d} days` : d < 730 ? `in ${Math.round(d / 30.4)} months` : `in ${Math.floor(d / 365.25)} years`; };
export const byKey = (table, k) => ({ store }) => store.byKey(table, k)?.ID ?? null;
export const kindOf = (s, item) => s.get('HardwareCategories', item?.HardwareCategoryID)?.KindGroup ?? null;
export const nameOf = (s, id) => { const p = s.get('People', id); return p ? p.KnownBy ?? p.FirstName : null; };
export const whose = (s, id) => (!id || id === meId(s) ? 'You' : nameOf(s, id) ?? 'You');
/** Whose device it is, by the person who uses it. */
export const user = (s, item) => item?.AssignedPersonID ?? item?.OwnerPersonID ?? null;
export const live = (s) => s.all('HardwareItems').filter((h) => !['Gone', 'Lost', 'Stolen'].includes(h.Status));
export const installs = (s, item) => (item ? s.where('SoftwareInstallations', { HardwareItemID: item.ID }).filter((i) => i.Status !== 'Removed') : []);
export const osOf = (s, item) => installs(s, item).map((i) => ({ i, p: s.get('SoftwareProducts', i.SoftwareProductID), v: s.get('SoftwareVersions', i.SoftwareVersionID) })).find((x) => x.p?.SoftwareType === 'Operating system') ?? null;
/** The systems whose menus a device follows: its own, and the one that is based on. */
export function systems(s, item) { const out = new Set(); for (const i of installs(s, item)) { let p = s.get('SoftwareProducts', i.SoftwareProductID); if (p?.SoftwareType !== 'Operating system') continue; for (let n = 0; p && n < 4; n++) { out.add(p.ID); p = s.get('SoftwareProducts', p.BasedOnProductID); } } return out; }

/** Where a step happens inside Seymour, in words a person can follow. */
const OPENS = {
  accounts: 'Security, Accounts', access: 'Security, Who can get in', locks: 'Security, Locks and freezes', reused: 'Security, Accounts', number: 'Security, Protect a phone number', recovery: 'Security, Ways back in', close: 'Security, Close an account', 'family-plan': 'Security, Family safety plan',
  backups: 'Hardware, Backups', devices: 'Hardware, Devices', readings: 'Hardware, Health', fit: 'Hardware, Will it fit', cables: 'Hardware, Cables',
  unused: 'Software, Apps', platforms: 'Software, Move to a different system', reinstall: 'Software, Set up a new device in order', settings: 'Software, Settings I changed', licenses: 'Software, Licenses', permissions: 'Software, What each app can use', 'can-it': 'Software, Can it take the update', tickets: 'Software, Problems and bugs',
  outages: 'Networks, The internet is out', tests: 'Networks, Your speed', networks: 'Networks, Your networks', who: "Networks, Who is on my Wi-Fi", kids: 'Networks, Kids', data: 'Networks, Phones', credit: 'Networks, Getting what I pay for',
};
const GOES = {
  accounts: 'm-L04--accounts', access: 't-L04--access', locks: 't-L04--freeze', reused: 't-L04--weakest', number: 't-L04--number', recovery: 't-L04--recovery', close: 't-L04--close', 'family-plan': 't-L04--family',
  backups: 'm-L01--backups', devices: 'm-L01--devices', readings: 't-L01--health', fit: 't-L01--fit', cables: 't-L01--cables', unused: 'm-L02--apps', platforms: 't-L02--switch', reinstall: 't-L02--reinstall', settings: 't-L02--settings', licenses: 't-L02--licenses', permissions: 't-L02--permissions', 'can-it': 't-L02--can-it', tickets: 't-L02--bug',
  outages: 't-L03--outage', tests: 't-L03--speed', networks: 'm-L03--networks', who: 't-L03--who', kids: 't-L03--kids', data: 'm-L03--phones', credit: 't-L03--credit',
};
/** The Seymour screen a step opens: its address and the last part of its name. */
const screenOf = (s, key) => { const g = /^guide:(.+)$/.exec(key ?? ''); if (g) return { to: 't-L01--how-to', name: s.one('TechGuides', { GuideKey: g[1] })?.Name ?? 'Open the guide' }; return GOES[key] ? { to: GOES[key], name: `Open ${OPENS[key].split(', ').slice(1).join(', ')}` } : null; };
export const opens = (s, key) => { if (!key) return null; const m = /^guide:(.+)$/.exec(key); if (m) return `the guide "${s.one('TechGuides', { GuideKey: m[1] })?.Name ?? m[1]}"`; return OPENS[key] ?? null; };

const parse = (t) => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
const holds = (ctx, conds) => { try { return test(ctx, conds); } catch { return false; } };
export const guide = (s, key) => s.one('TechGuides', { GuideKey: key });
const sameAbout = (r, about) => (about ? r.EntityType === about.table && r.EntityKey === about.row.Key : !r.EntityKey);
export const progress = (s, key, about) => s.where('GuideProgress', (r) => r.GuideKey === key && sameAbout(r, about));

/**
 * Every step of a guide for one record, each with a state: done, now, next, later, never (a "don't") or stop.
 * about = { table, row } the record the guide is for; item = the device whose menus to follow.
 */
export function walk(s, key, { about = null, item = null } = {}) {
  const g = guide(s, key); if (!g) return { g: null, steps: [], left: 0, done: 0, total: 0, now: null, other: 0 };
  const row = about?.row ?? null; const on = item ?? (about?.table === 'HardwareItems' ? row : row?.HardwareItemID ? s.get('HardwareItems', row.HardwareItemID) : null);
  const sys = on ? systems(s, on) : new Set(); const ctx = { store: s, vars: { row: { table: about?.table ?? null, row } }, old: null };
  const orgs = new Set([row?.OrganizationID, s.get('PhoneLines', row?.PhoneLineID)?.CarrierOrganizationID, on && s.where('PhoneLines', { HardwareItemID: on.ID })[0]?.CarrierOrganizationID].filter(Boolean));
  const ticks = new Map(progress(s, key, about).map((r) => [r.StepKey, r])); const all = s.where('TechGuideSteps', { TechGuideID: g.ID }).sort((a, b) => a.SortOrder - b.SortOrder);
  const targets = new Set(all.flatMap((x) => [x.IfYesStepKey, x.IfNoStepKey]).filter(Boolean)); const out = []; let other = 0; let skipTo = null; let open = false; let ended = false;
  for (const t of all) {
    if (ended) break; if (skipTo) { if (t.StepKey !== skipTo) continue; skipTo = null; }
    if (t.HardwareCategoryID && on && t.HardwareCategoryID !== on.HardwareCategoryID) continue;
    if (t.SoftwareProductID && on && sys.size && !sys.has(t.SoftwareProductID)) { other++; continue; }
    if (t.SoftwareProductID && on && !sys.size && !['Computer', 'Phone or tablet'].includes(kindOf(s, on))) { other++; continue; }
    if (t.ITServiceID && t.ITServiceID !== row?.ITServiceID) { other++; continue; }
    if (t.OrganizationID && !orgs.has(t.OrganizationID)) continue;
    const only = parse(t.OnlyWhen); if (only && (!row || !holds(ctx, only))) continue;
    const x = { t, key: t.StepKey, state: 'later', proof: null, still: [] }; out.push(x);
    if (t.StepKind === "Don't") { x.state = 'never'; continue; }
    if (t.StepKind === 'Stop and get help' && !targets.has(t.StepKey)) { x.state = 'stop'; continue; }
    const tick0 = ticks.get(t.StepKey); const tick = key === 'hacked' && tick0?.DoneAt && daysBetween(asDay(tick0.DoneAt), today()) > 14 ? undefined : tick0; const now14 = key === 'hacked'; /* a break-in is new: only steps ticked these two weeks count, never what was true before it */ const when = now14 ? null : parse(t.DoneWhen); const world = when?.some((c) => !Array.isArray(c)); const alone = world && !/\{(?!today)[A-Za-z]/.test(t.DoneWhen); const fresh = tick && ['Done', 'Skipped', 'Not for me'].includes(tick.Status) && !(t.LookAgainMonths && tick.DoneAt && daysBetween(asDay(addTo(tick.DoneAt, t.LookAgainMonths, 'month')), today()) > 0);
    x.tick = tick ?? null; x.expired = !!(tick && ['Done'].includes(tick.Status) && !fresh);
    const unknown = when?.some((c) => c.missing && !s.all(c.missing.table).length); // nothing written down proves nothing
    if (when && !unknown && (alone || row) && holds(ctx, when)) { x.state = 'done'; x.proof = 'Your records show it'; } else if (fresh && tick.Status !== 'Done') { x.state = 'done'; x.proof = tick.Status === 'Skipped' ? 'Skipped' : 'Not for me'; } else if (fresh && !world) { x.state = 'done'; x.proof = tick.DoneAt ? `You ticked it ${sh(tick.DoneAt)}` : 'You ticked it'; } else {
      for (const c of when ?? []) if (c.missing && (alone || row)) try { x.still.push(...pick(ctx, c.missing).map((r) => s.title(c.missing.table, r))); } catch { /* a test on a record we don't have */ }
      if (fresh) x.ticked = true; x.state = open ? 'later' : 'now'; open = true;
    }
    if (t.StepKind === 'Ask' && x.state === 'done') { const yes = tick?.Notes !== 'No'; x.proof = `You said ${yes ? 'yes' : 'no'}`; skipTo = yes ? t.IfYesStepKey : t.IfNoStepKey; if (skipTo && !all.some((q) => q.StepKey === skipTo && q.SortOrder > t.SortOrder)) skipTo = null; }
    if (t.EndsHere && (x.state === 'now' || (x.state === 'done' && !open))) ended = true;
  }
  for (const [i, x] of out.entries()) if (x.t.StepKind === 'Ask' && x.state !== 'done') { const at = (k) => { const o = all.find((q) => q.StepKey === k)?.SortOrder ?? 999; const n = out.findIndex((q, j) => j > i && q.t.SortOrder >= o); return n < 0 ? out.length : n; }; const y = at(x.t.IfYesStepKey); const n = at(x.t.IfNoStepKey); for (let j = Math.min(y, n); j < Math.max(y, n); j++) if (out[j].state === 'later') out[j].branch ??= y < n ? 'If yes' : 'If no'; }
  const count = out.filter((x) => ['done', 'now', 'later'].includes(x.state)); const done = count.filter((x) => x.state === 'done');
  return { g, on, about, steps: out, now: out.find((x) => x.state === 'now') ?? null, done: done.length, total: count.length, left: count.length - done.length, minutes: count.filter((x) => x.state !== 'done').reduce((a, x) => a + (x.t.Minutes ?? 0), 0), other, noSystem: other > 0 && on && !out.some((x) => x.t.SoftwareProductID), ended };
}
const setIt = (t) => (t.SuggestedValue ? `Set it to: ${t.SuggestedValue}.` : null);
export const verName = (s, v) => { if (!v) return null; const p = s.get('SoftwareProducts', v.SoftwareProductID)?.Name ?? ''; return v.CodeName?.startsWith(p) ? v.CodeName : `${p} ${v.VersionNumber}`; };

/** What ticking a step changes in the record itself, when the step's test is a simple one. */
export function stamp(s, w, x) {
  const { about, g } = w; const when = parse(x.t.DoneWhen); if (!about || !when || when.some((c) => !Array.isArray(c))) return null; const t = s.t(about.table); const set = {};
  for (const [col, op, v] of when) { const c = t.byName.get(col); if (!c) return null; if (op === 'is' && (typeof v !== 'string' || !v.includes('{'))) set[col] = v; else if (op === 'filled' && c.type === 'DATE') set[col] = today(); else if (op === 'filled' && c.type === 'DATETIME') set[col] = clock.now(); else return null; }
  if (g.GuideKey === 'erase-phone' || g.GuideKey === 'erase-computer') if (set.ErasedDate) set.EraseMethod = 'Factory reset';
  return Object.keys(set).length ? { table: about.table, id: about.row.ID, set } : null;
}

/** The rows one press writes: the tick, and the date or setting on the record when the step says so. */
export function tickRows(s, w, did, extra = () => []) {
  const { g, about } = w; const place = about ? { EntityType: about.table, EntityKey: about.row.Key } : {};
  if (did === 'over') { const l = progress(s, g.GuideKey, about).filter((r) => r.Status !== 'Doing'); return l.map((r) => ({ table: 'GuideProgress', id: r.ID, set: { Status: 'Doing', DoneAt: null, Notes: null } })); }
  const x = w.now; if (!x || !did) return []; const ask = x.t.StepKind === 'Ask'; if (did === 'no' && !ask) return [];
  const old = x.tick; const set = { GuideKey: g.GuideKey, StepKey: x.key, StepText: x.t.StepText, Status: did === 'skip' ? 'Skipped' : 'Done', DoneAt: clock.now(), Notes: ask ? (did === 'no' ? 'No' : 'Yes') : old?.Notes ?? null, ...place };
  const st = did === 'yes' && !ask ? stamp(s, w, x) : null; return [{ table: 'GuideProgress', set, id: old?.ID }, ...(st ? [st] : []), ...(did === 'yes' ? extra(x) : [])];
}
/** A guide as a tool's answer: the step you're on in big letters, then all of them, ticked where the records prove it. */
export function guideView(s, key, { about = null, item = null, extra, save = true } = {}) {
  const w = walk(s, key, { about, item }); const { g } = w; if (!g) return { headline: 'That guide is not here.' }; const x = w.now; const ask = x?.t.StepKind === 'Ask';
  const lines = []; const src = w.steps.find((q) => q.t.SourceURL)?.t; const from = g.CheckedDate ? g : src?.CheckedDate ? src : null;
  const sys = w.on ? osOf(s, w.on) : null;
  if (w.noSystem) lines.push({ label: `The exact clicks on ${sys?.p.Name ?? 'this device'}`, value: 'Not here yet', note: 'The steps below still fit. For the clicks, use the help page of its maker.' });
  const stops = w.steps.filter((q) => q.state === 'stop').map((q) => q.t.StepText + (q.t.WarningText ? ` ${q.t.WarningText}` : ''));
  const links = g.SourceURL ? [{ label: g.SourceName ?? 'Where these steps come from', url: g.SourceURL }] : []; const said = (q) => [q.t.DetailText, setIt(q.t), q.still.length ? `Still open: ${list(q.still.slice(0, 3))}${q.still.length > 3 ? ` and ${q.still.length - 3} more` : ''}.` : null, q.ticked ? 'You ticked this, but your records still show it open.' : null, q.t.Minutes && q === x ? `About ${plural(q.t.Minutes, 'minute')}.` : null].filter(Boolean).join(' ') || null;
  const source = from ? `${g.SourceName ? `From ${g.SourceName}. ` : ''}${checked(from)}.` : 'Our own steps, not checked against an official page yet. Menus move, so words may differ.';
  const picture = html`<${Steps} key=${`${key}|${about?.row?.Key ?? ''}|${item?.Key ?? ''}`} w=${w} look=${!save} source=${source} say=${said} where=${(k) => screenOf(s, k)} rows=${(did2, q) => tickRows(s, { ...w, now: q }, did2, extra)} undo=${(q) => [{ table: 'GuideProgress', id: q.tick.ID, set: { Status: 'Doing', DoneAt: null, Notes: null } }]} />`;
  return { w, headline: !w.total ? g.FirstLine : !x ? 'All done. Nice work.' : `${g.Name}: ${w.done ? `${w.done} of ${w.total} done` : plural(w.total, 'step')}${w.minutes > 1 ? `, about ${w.minutes} min${w.done ? ' left' : ''}` : ''}`, warn: [x?.t.StepKind === 'Stop and get help' ? 'Stop here and get help.' : null, ...stops].filter(Boolean).join(' ') || null, lines, links, picture, pictureName: 'Steps' };
}
/** Guides that match a word, best first. */
const SAME = [[/\b(?:attach|add|include|put|email|e-mail|forward|share|mail)(?:ing)?\b(?=.*\b(?:photos?|pictures?|pics?|images?)\b)/gi, 'send'], [/\b(?:pics?|images?|snapshots?)\b/gi, 'photo'], [/\bscreen ?sh?oo?t\w*\b/gi, 'screenshot'], [/\b(?:uninstall|get rid of|erase)\b/gi, 'delete']];
/** The same job in other words: "attach a photo to an email" is "send a photo". */
const alikeWords = (q) => SAME.reduce((t, [re, to]) => t.replace(re, to), String(q ?? ''));
export function findGuides(s, q0, kinds = null) {
  const q = alikeWords(q0);
  const words = String(q ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []; const SKIP = new Set(['my', 'the', 'is', 'it', 'a', 'an', 'to', 'i', 'on', 'in', 'of', 'how', 'do', 'and', 'or', 'me', 'can', 'not', 'wont', 'won', 't', 'for']);
  const keep = words.filter((x) => !SKIP.has(x)); return s.all('TechGuides').filter((g) => !kinds || kinds.includes(g.GuideKind)).map((g) => { const name = g.Name.toLowerCase(); const more = `${g.SearchWords ?? ''} ${g.FirstLine}`.toLowerCase(); const n = keep.reduce((a, x) => a + (name.includes(x) ? 3 : 0) + (more.includes(x) ? 2 : 0), 0); return { g, n }; }).filter((x) => !keep.length || x.n > 0).sort((a, b) => b.n - a.n || a.g.SortOrder - b.g.SortOrder).map((x) => x.g);
}
/** Do the guide's own words cover most of what was asked? One shared word such as "phone" is not enough to answer. */
export function fitsGuide(g, q0) {
  const q = alikeWords(q0).replace(/\b(?:to|in|into|on|with|by) (?:an? |my |the )?(?:e-?mail|message|text)\b/gi, '');
  const root = (w) => w.replace(/(ing|ed|es|s)$/, ''); const SKIP = new Set('my the is it a an to i on in of how do and or me can not for with from make get put use want new wont won t isn doesn don phone computer tablet laptop device iphone android please help this that all up off out'.split(' '));
  const said = String(q ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []; const keep = said.filter((w) => !SKIP.has(w)).map(root); const t = new Set(`${g.Name} ${g.SearchWords ?? ''}`.toLowerCase().match(/[a-z0-9]+/g).map(root)); const phrases = [g.Name, ...String(g.SearchWords ?? '').split('\n')].map((x) => x.toLowerCase().trim()); const whole = said.join(' ');
  return phrases.some((x) => (x.includes(' ') || x.length > 8) && whole.includes(x)) || (keep.length > 0 && keep.filter((w) => t.has(w)).length >= Math.max(1, Math.ceil(keep.length * 0.67)));
}
/** Text that looks like a password, a key or a full card number. Never let it be saved. */
export function secretIn(t) {
  const x = String(t ?? ''); if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(x)) return 'a private key'; if (/\b(sk|pk|ghp|gho|xox[bp]|AKIA|AIza)[-_A-Za-z0-9]{14,}/.test(x)) return 'an access key';
  if (/\b(pass(word|wd|code)?|pwd|pw|secret|token|api[_ -]?key|pin)\b\s*(is\b|[:=])\s*(?![{<[(*])\S{4,}/i.test(x)) return 'a password or key';
  if (/\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{4,6}(?:-[A-Z0-9]{4,6}){3,}\b/.test(x)) return 'a license key';
  for (const m of x.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) { const d = m[0].replace(/\D/g, ''); let sum = 0; for (let i = 0; i < d.length; i++) { let n = Number(d[d.length - 1 - i]); if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } if (sum % 10 === 0) return 'a full card number'; }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(x)) return 'a Social Security number'; return null;
}
export { addTo, asDay, clock, daysBetween, nice, toDay, today, meId };
