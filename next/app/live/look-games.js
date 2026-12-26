// Outside facts for games, art, books, movies, music. This file has games and shows; the rest is in look-games-2.js (films, music and release dates), -3 (books) and -4 (making things).
import { asDay, clock } from '../core/dates.js';
import { NoAnswer } from './net.js';
import { feedJobs, followRows, isFollowed, readFeed, showUnder } from './feeds.js';
import { https, num, plain, str, when } from './keep.js';
import { flat, jobs as open, lookups as openAsks, platformOf, shelf } from './look-games-2.js';
import { jobs as books, lookups as bookAsks, orgFor } from './look-games-3.js';
import { jobs as making, lookups as makingAsks } from './look-games-4.js';

const DAY = 24 * 60; const now = () => asDay(clock.now()); const list = (v) => (Array.isArray(v) ? v : []); const enc = encodeURIComponent; const SHARK = 'https://www.cheapshark.com/api/1.0';
if (feedJobs.some((j) => j.id === 'feed-events')) showUnder('feed-events', ['C05/shows']);

/* ---- Prices for downloads on a computer ---- */
const onPC = (s, p) => { if (p.WantedForm === 'Physical') return false; const g = s.get('GamingPlatforms', p.GamingPlatformID); return !g || /\b(pc|windows|steam|computer)\b/i.test(g.Name); };
const wanted = (s) => { const seen = new Set(); return s.where('PersonWorks', (p) => p.Status === 'Want to' && !p.PeopleGroupID && onPC(s, p)).map((p) => s.get('Works', p.WorkID)).filter((w) => w?.WorkType === 'Video game' && !seen.has(w.ID) && seen.add(w.ID)); };
const steamOf = (s, w) => { const v = s.one('ExternalIDs', { EntityType: 'Works', EntityKey: w.Key, Scheme: 'Steam' })?.Value; return /^\d{1,9}$/.test(v ?? '') ? v : null; };
const bare = (t) => flat(String(t ?? '').replace(/[™®©]/g, ''));
const price = {
  id: 'game-prices', service: 'cheapshark', name: 'Game prices', every: DAY, atMost: 6, tools: ['C01/prices'], needs: (s) => wanted(s).map((w) => ({ key: w.Key, row: w, label: w.Name, steam: steamOf(s, w) })), missing: () => 'Add a game you want to play on a computer, and its price is checked once a day.',
  async get(net, { row, steam }) {
    const l = list(await net.json('cheapshark', `The game ${row.Name}`, `${SHARK}/games?${steam ? `steamAppID=${steam}` : `title=${enc(row.Name.slice(0, 80))}&limit=20`}`)); const g = steam ? l[0] : l.find((x) => bare(x.external) === bare(row.Name)); if (!num(g?.gameID)) throw new NoAnswer('none', `No computer store it follows sells ${row.Name}.`);
    const stores = list(await net.json('cheapshark', 'The list of game stores', `${SHARK}/stores`)); const a = await net.json('cheapshark', `Prices for ${row.Name}`, `${SHARK}/games?id=${num(g.gameID)}`); return { a, id: num(g.gameID), stores: new Map(stores.filter((x) => str(x.storeName, 80)).map((x) => [String(x.storeID), { name: str(x.storeName, 80), on: x.isActive !== 0 }])) };
  },
  keep(s, { row }, { a, stores }, w) {
    const low = num(a?.cheapestPriceEver?.price); const lowDay = num(a?.cheapestPriceEver?.date) ? asDay(num(a.cheapestPriceEver.date) * 1000) : null; const pc = platformOf(s, w, 'PC'); const mine = new Set(); const best = list(a?.deals).filter((d) => stores.get(String(d.storeID))?.on && num(d.price) !== null).sort((x, y) => num(x.price) - num(y.price)).slice(0, 4);
    for (const d of best) { const st = stores.get(String(d.storeID)); const o = orgFor(s, w, st.name, 'Company'); const key = `shark:${row.Key}:${d.storeID}`; mine.add(key); w.put('WorkAvailability', key, { WorkID: row.ID, OrganizationID: o.ID, AvailabilityType: 'Buy new', Format: 'Download', Price: num(d.price), RegularPrice: num(d.retailPrice), LowestPrice: low, LowestPriceDate: lowDay, CurrencyCode: 'USD', GamingPlatformID: pc.ID, CheckedDate: now(), CheckedBy: 'Free lookup' }); }
    w.sweep('WorkAvailability', (r) => r.WorkID === row.ID && r.Key.startsWith('shark:') && !r.IsWrong, mine); const steam = String(a?.info?.steamAppID ?? ''); if (/^\d{1,9}$/.test(steam) && !steamOf(s, row)) w.put('ExternalIDs', `steam:${row.Key}`, { EntityType: 'Works', EntityKey: row.Key, Scheme: 'Steam', Value: steam });
    for (const p of s.where('PersonWorks', { WorkID: row.ID, Status: 'Want to' })) for (const x of s.where('Watches', { EntityType: 'PersonWorks', EntityKey: p.Key, WatchType: 'Price' })) { const top = best[0]; if (!top || !x.IsActive) continue; const cost = num(top.price); w.put('Watches', x.Key, { LastCheckedAt: clock.now(), LastValue: String(cost) }); if (p.TargetPrice && cost <= p.TargetPrice) w.put('WatchHits', `shark:${x.Key}:${cost}`, { WatchID: x.ID, Summary: `${row.Name} is $${cost.toFixed(2)} at ${stores.get(String(top.storeID)).name}`, Value: String(cost) }, { first: { FoundAt: clock.now() } }); }
    return best.length;
  },
};
/* ---- Games given away right now ---- */
const FREEBIE = /^(PC|Steam|Epic Games Store|GOG|DRM-Free|Itch\.?io|Ubisoft|Origin|Playstation \d|Xbox [\w|]+( [\w|]+)?|Nintendo Switch|Android|iOS|VR)$/i;
const giveaways = {
  id: 'game-giveaways', service: 'gamerpower', name: 'Free game giveaways', every: DAY, tools: ['C01/prices'], needs: (s) => (shelf(s, ['Video game'], ['Want to', 'In progress', 'On hold', 'Completed', 'Repeating']).length ? [{ key: 'now', label: 'Free right now' }] : []), missing: () => null,
  get: (net) => net.json('gamerpower', 'Games given away right now', 'https://www.gamerpower.com/api/giveaways?type=game&sort-by=date'),
  keep(s, x, a, w) {
    const mine = new Set(); const games = s.where('Works', { WorkType: 'Video game' });
    for (const g of list(a).filter((r) => num(r.id) && /^active$/i.test(r.status ?? 'Active')).slice(0, 25)) {
      const name = str(plain(String(g.title ?? '')), 200); if (!name) continue; const title = name.replace(/\s*\([^)]*\)/g, '').replace(/\s*(giveaway|key giveaway|free|download)\s*$/gi, '').trim(); const work = games.find((r) => bare(r.Name) === bare(title)) ?? null; const plats = String(g.platforms ?? '').split(',').map((p) => p.trim()).filter((p) => FREEBIE.test(p)); const pc = plats.some((p) => /^(pc|steam|epic|gog|drm|itch|ubisoft|origin)/i.test(p)); const end = when(String(g.end_date ?? '').replace(' ', 'T')); const key = `gp:${num(g.id)}`; mine.add(key);
      w.put('FreeOpportunities', key, { Name: title || name, OpportunityType: 'Giveaway', URL: https(g.gamerpower_url) ?? https(g.open_giveaway_url), EstimatedValue: num(String(g.worth ?? '').replace('$', '')), EndDate: end ? asDay(end) : null, FoundThrough: 'GamerPower', CheckedDate: now(), WorkID: work?.ID ?? null, Eligibility: plats.join(', ') || null, ...(work && pc ? { GamingPlatformID: platformOf(s, w, 'PC').ID } : {}) }, { first: { Status: 'Found' } });
    }
    w.sweep('FreeOpportunities', (r) => r.Key.startsWith('gp:') && r.Status === 'Found' && !r.Notes, mine); return mine.size;
  },
};
/* ---- Your Steam library, when you ask ---- */
const steamID = (t) => { const x = String(t ?? '').trim(); const n = /(?:^|\/profiles\/)(7656119\d{10})\b/.exec(x)?.[1]; if (n) return { id: n }; const v = /\/id\/([\w-]{2,40})/.exec(x)?.[1] ?? (/^[\w-]{2,40}$/.test(x) ? x : null); return v ? { name: v } : null; };
const who = async (net, x) => { if (x.id) return x.id; const a = await net.keyed('steam', 'The number of a Steam profile', 'steam', `/ISteamUser/ResolveVanityURL/v1/?vanityurl=${enc(x.name)}`); const id = /^7656119\d{10}$/.exec(String(a?.response?.steamid ?? ''))?.[0]; if (!id) throw new NoAnswer('none', 'Steam knows no profile by that name. Copy the address of your profile page.'); return id; };
const steamAsk = (v) => { const x = steamID(v.steam); return x ? { key: x.id ?? x.name, x } : { say: v.steam ? 'That is not a Steam profile address or number.' : 'Type the address of your Steam profile first.' }; }; const HIDDEN = 'Steam shows no games for that profile. In Steam, open Edit profile, Privacy, and set Game details to Public. You can set it back after.';
const library = {
  id: 'steam-library', service: 'steam', label: 'Read my Steam library', tools: ['C01/import'], sends: 'your public Steam profile name or number, only now.', credit: 'From Steam. Seymour is not made or backed by Valve.', ask: steamAsk,
  async get(net, { x }) { const id = await who(net, x); const a = await net.keyed('steam', 'The games on your Steam profile', 'steam', `/IPlayerService/GetOwnedGames/v1/?steamid=${id}&include_appinfo=1&include_played_free_games=1&format=json`); const l = list(a?.response?.games).filter((g) => num(g.appid) && str(g.name)); if (!l.length) throw new NoAnswer('none', HIDDEN); return l; },
  show: (l) => ({ headline: `${l.length} games on Steam`, items: [{ title: 'Look them over below, then press Bring these in', label: 'Use this list', set: { text: JSON.stringify({ response: { games: l.map((g) => ({ appid: num(g.appid), name: str(g.name, 200), playtime_forever: Math.max(0, num(g.playtime_forever) ?? 0) })) } }) } }] }),
};
const goals = {
  id: 'steam-goals', service: 'steam', label: 'Bring in achievements', tools: ['C01/import'], sends: 'your public Steam profile and the numbers of five games.', credit: 'From Steam. Seymour is not made or backed by Valve.',
  ask(v, s) { if (!v.steam) return null; const a = steamAsk(v); if (a.say) return a; const l = s.where('PersonWorks', (p) => p.ImportedMinutes && (!p.PersonID || p.PersonID === s.me()?.ID)).sort((p, q) => (p.Status === 'In progress' ? 0 : 1) - (q.Status === 'In progress' ? 0 : 1) || q.ImportedMinutes - p.ImportedMinutes).map((p) => s.get('Works', p.WorkID)).filter((w) => w && steamOf(s, w)).slice(0, 5); return l.length ? { key: `${a.key}:goals`, x: a.x, l: l.map((w) => ({ w, app: steamOf(s, w) })) } : { say: 'Bring in your Steam games first. Then the achievements of the five you play most can follow.' }; },
  async get(net, { x, l }) { const id = await who(net, x); const out = []; for (const g of l) { try { const a = await net.keyed('steam', `Achievements in ${g.w.Name}`, 'steam', `/ISteamUserStats/GetPlayerAchievements/v1/?steamid=${id}&appid=${g.app}&l=english`); out.push({ ...g, a: list(a?.playerstats?.achievements) }); } catch (e) { if (!['none', 'failed'].includes(e.kind)) throw e; } } if (!out.some((g) => g.a.length)) throw new NoAnswer('none', 'Steam shows no achievements for those games. Some have none, and a private profile hides them.'); return out; },
  keep(s, x, out, w) { const pc = platformOf(s, w, 'PC'); for (const g of out) for (const a of g.a.slice(0, 150)) { const k = str(a.apiname, 100); if (!k) continue; const got = a.achieved === 1; const key = `steam:${g.app}:${k}`.slice(0, 190); const old = s.byKey('GameAchievements', key); w.put('GameAchievements', key, { WorkID: g.w.ID, GamingPlatformID: pc.ID, SourceKey: k, ...(got ? { Status: 'Earned', EarnedDate: num(a.unlocktime) ? asDay(num(a.unlocktime) * 1000) : old?.EarnedDate ?? null } : {}) }, { first: { Name: str(a.name, 150) ?? k, HowText: str(a.description, 400), GoalKind: 'Achievement', Status: got ? 'Earned' : 'Not yet' } }); } },
  show: (out) => ({ headline: `${out.reduce((n, g) => n + g.a.filter((a) => a.achieved === 1).length, 0)} earned, now under Saves and goals`, lines: out.filter((g) => g.a.length).map((g) => ({ label: g.w.Name, value: `${g.a.filter((a) => a.achieved === 1).length} of ${g.a.length}` })) }),
};
/* ---- A venue, park or library calendar for shows ---- */
export const MUSICAL = /\b(concerts?|music(al|ians?)?|bands?|orchestra|symphony|jazz|blues|bluegrass|folk|choir|chorus|choral|recital|songs?|singers?|opera|open mic|acoustic|dj|quartet|trio|philharmonic|karaoke|gig|live at)\b/i;
export const saysFree = (t) => /\bfree\b(?! (parking|wi-?fi|shipping|gift|drink))|no (cover|charge)|admission is free|pay what you/i.test(t ?? '') && !/\b(gluten|smoke|sugar|scent|alcohol|dairy|nut|toll)[- ]free\b/i.test(t ?? '');
const venue = {
  id: 'show-calendar', service: 'feeds', label: 'Read this calendar', tools: ['C05/shows'], sends: 'the calendar address you typed.', credit: 'From the calendar you named. Check the venue\'s own page before you go.',
  ask: (v) => { const u = str(v.cal, 480); if (!u) return null; const url = https(u.replace(/^webcals?:/i, 'https:')) ?? https(`https://${u}`); return url && /\./.test(new URL(url).hostname) ? { key: url, url } : { say: 'That is not a web address.' }; }, get: (net, { url }) => readFeed(net, 'The calendar of a venue you named', url, { most: 400 }),
  show(p, s, { url }) {
    const ev = list(p.events).filter((e) => !e.canceled && e.day >= now()).sort((a, b) => (a.day < b.day ? -1 : 1)); const l = ev.filter((e) => MUSICAL.test(`${e.title} ${e.text ?? ''} ${list(e.tags).join(' ')}`)); const name = str(p.title, 120) ?? new URL(url).hostname.replace(/^www\./, ''); if (p.kind !== 'Calendar') return { headline: 'That page has news, not a calendar', lines: [{ label: 'Look for', value: 'Subscribe, Export or iCal', note: 'Many parks, libraries and colleges have that link under their events list. Copy its address.' }], items: [] };
    return { headline: `${name}: ${ev.length} dates ahead, ${l.length} with music`, items: [...(isFollowed(s, url) ? [] : [{ title: `Check ${name} every day`, sub: 'New dates show up here by themselves. You can stop it under Feeds.', label: 'Follow it', rows: followRows({ url, name, kind: 'Calendar', sourceKind: 'Venue', format: 'iCal' }) }]), ...l.slice(0, 20).map((e) => ({ title: e.title, sub: [new Date(e.at ?? Date.parse(`${e.day}T12:00:00`)).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(e.at ? { hour: 'numeric', minute: '2-digit' } : {}) }), e.place].filter(Boolean).join('. '), note: saysFree(`${e.title} ${e.text ?? ''}`) ? 'It says it is free.' : null, url: e.url, label: 'Add', rows: [{ table: 'Events', set: { EventType: 'Concert', Name: e.title, StartTime: e.at, EndTime: e.end ?? null, EventDate: e.day, IsTimeSet: e.at ? 1 : 0, PlaceName: str(e.place, 200) ?? name, Description: str(e.text, 1500), InfoURL: e.url, HostName: name, IsFree: saysFree(`${e.title} ${e.text ?? ''}`) ? 1 : null } }] }))], none: 'No dates ahead in that calendar.' };
  },
};
export const jobs = [price, giveaways, ...open, ...books, ...making];
export const lookups = [library, goals, venue, ...openAsks, ...bookAsks, ...makingAsks];
