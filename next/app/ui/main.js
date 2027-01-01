// Starts Seymour: loads the plan and the sample family, asks for the password, then draws the frame around every screen.
import './cover.js';
import './safe-links.js';
import { html, render, Component, useState, useEffect, useRef, app, redraw, useApp, useRoute, Icon, A, Badge, Toast, Sheets, openSheet, holdSheets, hush, every, listen, onClose, toast, link, go, isOn, setting, saveSetting, colorVar, Empty } from './base.js';
import { Store, sampleSteps } from '../core/store.js';
import { RuleEngine } from '../core/rules.js';
import { rules } from '../rules/rules.js';
import { seedChecklists } from '../content/checklists.js';
import { today } from '../core/dates.js';
import { watchDates } from '../core/reminders.js';
import { watchBills, billsAhead } from '../core/bills.js';
import { foldHistory } from '../core/history.js';
import * as vault from './vault.js';
import { tidyFiles } from './files.js';
import { startPopups } from './popups.js';
import { keepFocus } from './focus.js';
import { isSample, setSample } from '../core/starter.js';
import { Lock } from './lock.js';
import { startOffline, takeUpdate } from './update.js';
import { Welcome } from './welcome.js';
import { restWait } from './screens2.js';
import { Live } from '../live/engine.js';
import { JOBS } from '../live/jobs.js';
import { tableName } from '../core/names.js';
import { Gate, canLeave, isHidden, LeaveButton } from './gate.js';
import { applyTheme } from './theme.js';
import { ModulePage, ToolPage, ToolsScreen, TablePage } from './module.js';
import { RecordPage } from './record.js';
import * as S from './screens.js';
import * as S2 from './screens2.js';
import * as H from './home.js';
import { DayScreen } from './day.js';
import { LettersScreen } from './letters.js';
import { SharingScreen } from './sharing.js';

const step = (t, n) => { const el = document.getElementById('loading'); if (el) { el.querySelector('p').textContent = t; el.querySelector('i').style.width = `${n}%`; } };
async function load(name, onBytes) { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`Couldn't load ${name}.`); const rd = r.body?.getReader(); if (!rd) return r.json(); const read = new TextDecoder(); let text = ''; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; text += read.decode(value, { stream: true }); n += value.length; onBytes?.(n); } return JSON.parse(text + read.decode()); }

/** What the tab says. The browser keeps every title in its history, unlocked, and may send it to the person's other devices, so a record shows as its kind, never its name, and a private page as Seymour alone. */
export const titled = (route, h) => { if (app.ui.privacy || isHidden(route)) return null; const m = /^r-(\w+)-/.exec(route); return m ? (app.store.tables.has(m[1]) ? tableName(m[1]) : null) : h; };
const SCREENS = { home: H.Home, day: DayScreen, search: S.Search, calendar: H.CalendarScreen, reminders: H.Reminders, money: S.MoneyScreen, year: S.YearScreen, timeline: S.TimelineScreen, people: S.PeopleScreen, places: S.PlacesScreen, life: S.LifeScreen, rules: S2.RulesScreen, letters: LettersScreen, tools: ToolsScreen, files: S2.FilesScreen, tags: S2.TagsScreen, trash: S2.TrashScreen, history: S2.HistoryScreen, modules: S2.ModulesScreen, settings: S2.SettingsScreen, themes: S2.ThemesScreen, privacy: S2.PrivacyScreen, backup: S2.BackupScreen, import: S2.ImportScreen, inbox: S2.InboxScreen, gaps: S2.GapsScreen, emergency: S2.EmergencyScreen, details: S2.DetailsScreen, sharing: SharingScreen, ai: S2.AIScreen, fields: S2.FieldsScreen };
/** Pages with first steps in an emergency. They open even when their module is locked: nobody should have to type a password first. */
const URGENT = new Set(['F06/help-now', 'F05/first-aid', 'G05/emergency', 'G05/safe', 'G05/chocolate', 'G01/trouble', 'L04/unsafe']);
function Screen({ route }) {
  let m;
  if ((m = /^m-([A-Z]\d\d)(?:--(.+))?$/.exec(route))) return html`<${Gate} code=${m[1]} open=${m[2] === 'help'}><${ModulePage} key=${m[1]} code=${m[1]} tab=${m[2]} /><//>`;
  if ((m = /^t-([A-Z]\d\d|X)--(.+)$/.exec(route))) return html`<${Gate} code=${m[1]} open=${/^help-/.test(m[2]) || URGENT.has(`${m[1]}/${m[2]}`)}><${ToolPage} key=${route} code=${m[1]} k=${m[2]} /><//>`;
  if ((m = /^r-([A-Za-z0-9]+)-(\d+)$/.exec(route)) && app.store.tables.has(m[1])) return html`<${Gate} key=${route} code=${app.store.t(m[1]).meta.home} table=${m[1]} id=${Number(m[2])}><${RecordPage} key=${route} table=${m[1]} id=${Number(m[2])} /><//>`;
  if ((m = /^l-([A-Za-z0-9]+)(?:--([A-Z]\d\d))?$/.exec(route)) && app.store.tables.has(m[1])) return html`<${Gate} code=${m[2] ?? app.store.t(m[1]).meta.home}><${TablePage} key=${route} table=${m[1]} of=${m[2]} /><//>`;
  if ((m = /^x-money-([A-Za-z0-9]+)-(\d+)$/.exec(route))) return html`<${S.MoneyScreen} key=${route} table=${m[1]} id=${Number(m[2])} />`;
  if ((m = /^x-rules-(R-\d\d)$/.exec(route))) return html`<${S2.RulesScreen} pick=${m[1]} />`;
  if ((m = /^x-letters-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?:--([A-Za-z0-9]+)-(\d+))?$/.exec(route))) return html`<${LettersScreen} key=${route} id=${m[1]} table=${m[2]} row=${Number(m[3])} />`;
  if ((m = /^x-life-([a-z-]+)$/.exec(route))) return html`<${S.LifeScreen} key=${route} q0=${m[1].replace(/-/g, ' ')} />`;
  if ((m = /^x-modules-([a-z]+)$/.exec(route))) return html`<${S2.ModulesScreen} key=${route} at=${m[1]} />`;
  if ((m = /^x-(tags)-(\d+)$/.exec(route))) { const C = SCREENS[m[1]]; return html`<${C} key=${route} id=${Number(m[2])} />`; }
  const C = SCREENS[route.replace(/^x-/, '')] ?? (route === 'home' ? H.Home : null); return C ? html`<${C} key=${route} />` : html`<${Empty} icon="map-pin-off">There is nothing at this address. <${A} to="home">Go home<//>.<//>`;
}
class Guard extends Component { constructor() { super(); this.state = { e: null }; } componentDidCatch(e) { console.error(e); if (this.props.route === 'x-search') app.ui.q = ''; app.ui.preTool = null; app.ui.hand = null; this.setState({ e }); } componentDidUpdate(p) { if (p.route !== this.props.route && this.state.e) this.setState({ e: null }); } render() { return this.state.e ? html`<${Empty} icon="triangle-alert">This page couldn't be shown. Nothing you saved was lost. <button type="button" onClick=${() => this.setState({ e: null })}>Try again</button> <a href="#home">Go home</a><//>` : this.props.children; } }
const MAIN = [['home', 'house', 'Home'], ['x-calendar', 'calendar-days', 'Calendar'], ['x-reminders', 'bell', 'Reminders'], ['x-people', 'users', 'People']]; const MORE = [['x-modules', 'layout-grid', 'All modules'], ['x-tools', 'wrench', 'Tools'], ['x-settings', 'settings', 'Settings']];
const here = (route, h) => route === h || route.startsWith(`${h}-`) || (h === 'home' && route === '');
/** Covers amounts, health details and other private fields until each is pressed. */
const flipCover = () => { app.ui.privacy = !app.ui.privacy; saveSetting('privacy', app.ui.privacy ? '1' : '0', 'Cover private things'); toast(app.ui.privacy ? 'Private things are covered. Press one to see it.' : 'Private things are showing again.'); };
/** The same short list everywhere: the main pages, your favorites, then the ways to the rest. */
function Side({ route, close }) {
  const cur = /^[mt]-([A-Z]\d\d)/.exec(route)?.[1] ?? (() => { const m = /^[rl]-([A-Za-z0-9]+)/.exec(route); return m && app.store.tables.has(m[1]) ? app.store.t(m[1]).meta.home : null; })(); const favs = app.store.all('ModuleSettings').filter((m) => m.IsFavorite && app.mods[m.ModuleCode] && isOn(m.ModuleCode)).slice(0, 8);
  const I = ([h, i, n]) => html`<a href=${`#${h}`} aria-current=${here(route, h) ? 'page' : undefined} onClick=${close}><${Icon} name=${i} size=${19} />${n}</a>`; const M = (c) => html`<a class="sm" href=${`#${link.mod(c)}`} style=${{ '--c': colorVar(c) }} aria-current=${cur === c ? 'page' : undefined} onClick=${close}><${Icon} name=${app.mods[c]?.icon ?? 'circle'} size=${19} />${app.plan.mods[c].name}</a>`;
  return html`<nav class="side" aria-label="Seymour"><a class="brand" href="#home" onClick=${close}><img src="logo.svg" alt="" width="34" height="34" /><span>Seymour${SAMPLE && html`<small>Sample family</small>`}</span></a><div class="sscroll">${MAIN.map(I)}${favs.length > 0 && html`<h2>Favorites</h2>${favs.map((m) => M(m.ModuleCode))}`}<div class="sgap">${MORE.map(I)}</div></div>
    <div class="sfix">${I(['x-emergency', 'siren', 'Emergency page'])}<button type="button" role="switch" aria-checked=${app.ui.privacy ? 'true' : 'false'} onClick=${flipCover}><${Icon} name=${app.ui.privacy ? 'eye-off' : 'eye'} size=${19} /><span>Cover private things</span><small>${app.ui.privacy ? 'On' : 'Off'}</small></button>${I(['x-themes', 'palette', 'Text size and colors'])}<button type="button" class="lockb" onClick=${() => { close(); vault.lock(); }}><${Icon} name="lock" size=${19} />Lock</button></div></nav>`;
}
/** Opens Search. Letters typed before the page is there are kept (app.ui.keys) and end up in its box. */
const openSearch = () => { app.ui.q = ''; const el = document.getElementById('bigsearch'); if (el) { el.focus(); el.select(); return; } app.ui.keys = { text: '', at: Date.now() }; go('x-search'); };
const catchKey = (e) => { const k = app.ui.keys; if (!k) return false; if (Date.now() - k.at > 3000) { app.ui.keys = null; return false; } if (e.metaKey || e.ctrlKey || e.altKey) return false; if (e.key === 'Backspace') k.text = k.text.slice(0, -1); else if (e.key.length === 1) k.text += e.key; else return false; e.preventDefault(); return true; };
/** On a computer: search and Add. A phone has both in the bar at the bottom, so it has no bar at the top. */
const Top = () => html`<header class="top"><a class="find" href="#x-search" onClick=${(e) => { e.preventDefault(); openSearch(); }}><${Icon} name="search" size=${18} /><span>Search</span><kbd>/</kbd></a><button class="primary addany" onClick=${addAny}><${Icon} name="plus" size=${19} /><span>Add</span></button></header>`;
/** Ctrl+Z or Command+Z takes back the last change, when nothing is being typed. */
const undoLast = () => { const l = app.store.get('ChangeBatches', app.store.lastBatch); if (!l || l.UndoneAt || !app.store.undoable?.has(l.ID)) { toast('There is nothing to undo.'); return; } app.store.undo(l.ID); toast(`Undone: ${String(l.Label).replace(/^Done: |\.$/g, '')}.`); };
const addAny = () => openSheet(() => html`<${S.AddSheet} />`);
function Frame() {
  useApp(); document.documentElement.classList.toggle('private', !!app.ui.privacy); const route = useRoute(); const [menu, setMenu] = useState(false); const main = useRef(); const first = useRef(true); const drawer = useRef();
  useEffect(() => { if (menu) drawer.current?.querySelector('.sscroll a')?.focus({ preventScroll: true }); }, [menu]);
  const inMenu = (e) => { if (e.key === 'Escape') { setMenu(false); setTimeout(() => document.querySelector('.phone button:last-child')?.focus(), 0); } if (e.key === 'Tab') { const f = [...drawer.current.querySelectorAll('a[href],button')]; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } } };
  useEffect(() => { if (first.current) { first.current = false; return; } const held = holdSheets(); setMenu(false); if (!/^x-rules-/.test(route)) scrollTo(0, 0); /* Never out of a box someone already pressed on the new page. */ if (!held && !(document.activeElement !== main.current && main.current?.contains(document.activeElement))) main.current?.focus({ preventScroll: true }); const h = titled(route, main.current?.querySelector('h1')?.textContent); document.title = h ? `${h} · Seymour` : 'Seymour'; }, [route]);
  useEffect(() => { const f = (e) => { if (catchKey(e)) return; if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !document.querySelector('.sheet')) { e.preventDefault(); undoLast(); return; } if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.sheet')) return; if (e.key === '/') { e.preventDefault(); openSearch(); return; } const box = document.getElementById('bigsearch'); if (box && e.key.length === 1 && e.key !== ' ') { box.focus(); return; } if (e.key === 'n') { e.preventDefault(); addAny(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return html`<a class="skip" href=${`#${route}`} onClick=${(e) => { e.preventDefault(); main.current.focus(); }}>Skip to the page</a><div class="frame"><${Side} route=${route} close=${() => setMenu(false)} />${menu && html`<div class="drawer" ref=${drawer} role="dialog" aria-modal="true" aria-label="Menu" onKeyDown=${inMenu} onClick=${(e) => { if (e.target === e.currentTarget) setMenu(false); }}><${Side} route=${route} close=${() => setMenu(false)} /></div>`}<div class="body"><${Top} />${SAMPLE && html`<p class="okline emptyb">You are looking around a made-up family. Nothing you change here is kept.<button onClick=${leaveSample}>${'Start my own'}</button></p>`}${app.ui.unsaved && html`<div class="warn emptyb" role="alert"><span><b>Your last change is not saved yet.</b> ${app.ui.unsaved} Keep this window open. Seymour keeps trying.</span><button onClick=${() => vault.flush()}>Try now</button><a class="btn" href="#x-backup">Save a copy</a></div>`}${app.ui.newer && html`<p class="okline emptyb"><span>A new version of Seymour is ready.</span><button onClick=${async () => { await vault.flush(); if (!app.ui.unsaved) takeUpdate(); }}>Reload</button></p>`}${app.ui.lost && html`<div class="warn emptyb" role="alert"><span><b>Part of Seymour did not load${app.ui.lost.length ? `: ${app.ui.lost.join(', ')}` : ''}.</b> Your records are safe. Open Seymour again to get the rest.</span><button onClick=${async () => { await vault.flush(); await refetch(); if (!app.ui.unsaved) location.reload(); }}>Open again</button></div>`}${app.ui.damaged && html`<div class="warn emptyb" role="alert"><span><b>Part of your library could not be read.</b> The rest is here, and nothing was written over it. If you have a saved copy, open it to bring back what is missing.</span><a class="btn" href="#x-backup" onClick=${() => { app.ui.openCopy = true; }}>Open a copy</a><button onClick=${() => { app.ui.damaged = null; redraw(); }}>Hide</button></div>`}${canLeave(route) && html`<${LeaveButton} />`}<main ref=${main} tabindex="-1" id="main"><${Guard} route=${route}><${Screen} route=${route} /><//></main></div></div>
    <nav class="phone" aria-label="Main">${[['home', 'house', 'Home'], ['x-calendar', 'calendar-days', 'Calendar']].map(([h, i, n]) => html`<a href=${`#${h}`} aria-current=${here(route, h) ? 'page' : undefined}><${Icon} name=${i} /><span>${n}</span></a>`)}<button class="padd" aria-label="Add anything" onClick=${addAny}><${Icon} name="plus" size=${26} /></button><a href="#x-search" onClick=${() => { app.ui.q = ''; }} aria-current=${here(route, 'x-search') ? 'page' : undefined}><${Icon} name="search" /><span>Search</span></a><button aria-haspopup="dialog" aria-expanded=${menu} onClick=${() => { hush(); setMenu(true); }}><${Icon} name="menu" /><span>Menu</span></button></nav><${Sheets} /><${Toast} />`;
}

/** Locks after nobody has touched the app for as long as you chose. Someone who did not ask to stay open gets 15 minutes, and so does everyone once their 8 hours are up. */
function quietLock() {
  if (SAMPLE) return;
  // Another window in use keeps this one open too.
  const SEEN = 'seymour-seen'; let at = Date.now(); let told = 0; const touch = () => { at = Date.now(); if (at - told > 5000) { told = at; try { localStorage.setItem(SEEN, String(at)); } catch { /* one window then */ } } }; const lately = () => { try { return Math.max(at, Number(localStorage.getItem(SEEN)) || 0); } catch { return at; } }; for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) listen(window, e, touch, { passive: true, capture: true });
  const look = async () => { if (!app.store) return; if (app.ui.stay && (await vault.stayUntil()) < Date.now()) { app.ui.stay = false; redraw(); } if (!app.store) return; const m = Number(setting('lock-after', restWait())); if (m > 0 && Date.now() - lately() > m * 6e4) await vault.lock(); }; every(20000, look); listen(document, 'visibilitychange', () => { if (!document.hidden) look(); });
}
const SAMPLE = isSample(); const LIST = SAMPLE ? 'sample' : 'starter'; const leaveSample = () => { setSample(false); location.hash = ''; location.reload(); };
/** Your own records are numbered from here up, so a longer ready-made list in a later version never moves them. */
const OWN_FROM = 100001;
/** One module's code. A dropped file gets a second try, which helps in Firefox and the newest Chrome. */
const bring = (c) => import(`../modules/${c}.js`); const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Files that never came. Safari and most Chromes won't ask twice for one file while a page is open, so only opening the page again gets it. That
 * happens by itself, once, and never over a password being typed; otherwise a line at the top offers it. Safari remembers the miss even then, until
 * the file is asked for outside a script, so `refetch` asks for them all first (the ones already here come from the browser's own cache). */
const LOST = 'seymour-lost'; const lost = new Set(); let entered = false; let again = null; const lostBefore = () => { try { return Number(sessionStorage.getItem(LOST)) || 0; } catch { return 1; } }; const tellLost = (n) => { try { if (n) sessionStorage.setItem(LOST, String(n)); else sessionStorage.removeItem(LOST); } catch { /* then it isn't tried by itself */ } };
const refetch = async () => {
  try {
    const signal = AbortSignal.timeout(20000); const list = [...new Set((await (await fetch('sw.js', { cache: 'no-cache', signal })).text()).match(/\/next\/assets\/[^"]+\.js/g) ?? [])];
    return list.length > 0 && (await Promise.all(list.map(async (f) => { const r = await fetch(f, { signal }); await r.arrayBuffer(); return r.ok; }))).every(Boolean);
  } catch { return false; }
};
const idle = (root) => { const l = [...root.querySelectorAll('input[type=password]')]; return !entered && (!root.firstChild || (l.length > 0 && l.every((x) => !x.value))); };
function missed(c, e, root) {
  lost.add(c); again ??= (async () => { const before = lostBefore(); tellLost(before + 1); if (before) { console.error(c, e); return; } console.warn(`A file did not load (${c}).`);
    if ((await refetch()) && idle(root)) { console.info('Opening again: a file did not load.'); location.reload(); await new Promise(() => {}); } })();
}
async function start() {
  const root = document.getElementById('app'); const [plan, icons] = await Promise.all([load('plan'), load('icons')]); app.plan = plan; app.icons = Object.fromEntries(icons.map((x) => [x.n, x.d])); applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // The ready-made lists load while you type the password, so opening is quick.
  const size = plan.sizes; let a = 0; let b = 0; const bytes = () => step(`Loading ${Math.min(size.tables + size[LIST], a + b) >= size.tables + size[LIST] ? 'done' : `${((a + b) / 1e6).toFixed(1)} of ${((size.tables + size[LIST]) / 1e6).toFixed(1)} MB`}`, Math.min(80, ((a + b) / (size.tables + size[LIST])) * 80));
  const coming = Promise.all([load('tables', (n) => { a = n; bytes(); }), load(LIST, (n) => { b = n; bytes(); }), ...[...Object.keys(plan.mods), 'X'].map((c) => bring(c).catch(() => rest(1500).then(() => bring(c))).then((m) => m.default).catch((e) => { missed(c, e, root); return null; }))]); coming.catch(() => {});
  let hurry = false; const breathe = () => new Promise((r) => { setTimeout(r, 0); });
  const prepare = async () => { const [tables, rows] = await coming; const day = today(); const store = new Store(tables); store.hideLocked = true; const files = {}; for (const [n, r] of rows) (files[n] ??= []).push(r); let t = performance.now(); for (const _ of sampleSteps(store, [files], (m) => { if (SAMPLE) console.warn(m); })) if (!hurry && performance.now() - t > 8) { await breathe(); t = performance.now(); } return { store, day }; };
  const ready = prepare(); ready.catch(() => {});
  let fresh = false; app.ui.stay = true; if (!SAMPLE && !(await vault.stayed())) { app.ui.stay = false; document.getElementById('loading').hidden = true; await new Promise((ok) => { render(html`<${Lock} done=${(f) => { fresh = !!f; ok(); }} />`, root); }); entered = true; render(null, root); document.getElementById('loading').hidden = false; }
  hurry = true; const [, , ...mods] = await coming; if (lost.size) { await again; app.ui.lost = [...lost].map((c) => plan.mods[c]?.name).filter(Boolean); } else tellLost(0);
  step('Opening your library', 88); await new Promise((r) => { setTimeout(r, 20); }); for (const m of mods) if (m) app.mods[m.code] = m; let got = await ready; if (got.day !== today()) got = await prepare(); const { store } = got; app.store = store; store.recording = false; store.quiet = true; seedChecklists(store); watchDates(store); watchBills(store); app.engine = new RuleEngine(store, [...rules]); if (!SAMPLE) for (const d of store.data.values()) d.next = Math.max(d.next, OWN_FROM); vault.watch(); const had = await vault.restore(); if (had.damaged.length) app.ui.damaged = had.damaged;
  store.recording = true; app.ui.privacy = setting('privacy') === '1' || !!store.where('AppDevices', (d) => d.IsThisDevice && d.OpensBlurred).length; step('Checking today', 95); app.engine.daily(); billsAhead(store); store.quiet = false; store.listeners.add(redraw); onClose(() => store.listeners.delete(redraw)); app.ui.openedAt = Date.now(); listen(window, 'pagehide', () => vault.flush()); listen(document, 'visibilitychange', () => { if (document.hidden) vault.flush(); });
  applyTheme(); document.getElementById('loading').remove(); render(html`<${Frame} />`, root); if (fresh) openSheet(() => html`<${Welcome} />`); app.live = new Live(store, JOBS); if (SAMPLE) window.seymour = app; else { app.live.start(); onClose(() => app.live.stop()); } quietLock(); startPopups(); keepFocus(root); S.warmSearch(); if (!SAMPLE && !had.damaged.length) setTimeout(() => { if (app.store === store) { foldHistory(store); tidyFiles().catch(() => {}); } }, 30000);
}
startOffline();
start().catch((e) => { console.error(e); const el = document.getElementById('loading'); if (el) { el.hidden = false; el.querySelector('p').textContent = `Seymour couldn't start: ${e.message}`; } });
