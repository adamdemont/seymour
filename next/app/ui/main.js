// The open app: the library put together, and the frame around every screen. first.js shows the password box and loads this behind it.
import './cover.js';
import './safe-links.js';
import { html, render, Component, useState, useEffect, useRef, app, redraw, useApp, useRoute, Icon, A, Badge, Toast, Sheets, openSheet, holdSheets, hush, every, listen, onClose, toast, link, go, isOn, setting, saveSetting, colorVar, Empty, PageHead } from './base.js';
import { Store, sampleSteps } from '../core/store.js';
import { RuleEngine } from '../core/rules.js';
import { rules } from '../rules/rules.js';
import { seedChecklists } from '../content/checklists.js';
import { today } from '../core/dates.js';
import { watchDates } from '../core/reminders.js';
import { watchBills, billsAhead } from '../core/bills.js';
import { foldHistory } from '../core/history.js';
import { empty } from '../core/emptying.js';
import * as sharing from './devices.js';
import * as vault from './vault.js';
import { tidyFiles } from './files.js';
import { startPopups } from './popups.js';
import { keepFocus } from './focus.js';
import { isSample, setSample } from '../core/starter.js';
import { takeUpdate } from './update.js';
import { Welcome } from './welcome.js';
import { restWait } from './screens2.js';
import { Live } from '../live/engine.js';
import { JOBS } from '../live/jobs.js';
import { tableName } from '../core/names.js';
import { Gate, canLeave, isHidden, LeaveButton } from './gate.js';
import { applyTheme } from './theme.js';
import { refetch } from './refetch.js';
import { ModulePage, ToolPage, ToolsScreen, TablePage } from './module.js';
import { RecordPage } from './record.js';
import * as S from './screens.js';
import * as S2 from './screens2.js';
import * as H from './home.js';
import { DayScreen } from './day.js';
import { LettersScreen } from './letters.js';
import { SharingScreen } from './sharing.js';


/** What the tab says. The browser keeps every title in its history, unlocked, and may send it to the person's other devices, so a record shows as its kind, never its name, and a private page as Seymour alone. */
export const titled = (route, h) => { if (app.ui.privacy || isHidden(route) || !route || route === 'home') return null; const m = /^r-(\w+)-/.exec(route); return m ? (app.store.tables.has(m[1]) ? tableName(m[1]) : null) : h; };
const SCREENS = { home: H.Home, day: DayScreen, search: S.Search, calendar: H.CalendarScreen, reminders: H.Reminders, money: S.MoneyScreen, year: S.YearScreen, timeline: S.TimelineScreen, people: S.PeopleScreen, places: S.PlacesScreen, life: S.LifeScreen, rules: S2.RulesScreen, letters: LettersScreen, tools: ToolsScreen, files: S2.FilesScreen, tags: S2.TagsScreen, trash: S2.TrashScreen, history: S2.HistoryScreen, modules: S2.ModulesScreen, settings: S2.SettingsScreen, themes: S2.ThemesScreen, privacy: S2.PrivacyScreen, backup: S2.BackupScreen, import: S2.ImportScreen, inbox: S2.InboxScreen, gaps: S2.GapsScreen, emergency: S2.EmergencyScreen, details: S2.DetailsScreen, sharing: SharingScreen, ai: S2.AIScreen, fields: S2.FieldsScreen };
/** Pages with first steps in an emergency. They open even when their module is locked: nobody should have to type a password first. */
const URGENT = new Set(['F06/help-now', 'F05/first-aid', 'G05/emergency', 'G05/safe', 'G05/chocolate', 'G01/trouble', 'L04/unsafe']);
/** An address that leads nowhere: search for it, or start from a page everybody has. */
function Lost() {
  const [q, setQ] = useState(''); const look = (e) => { e.preventDefault(); app.ui.q = q.trim(); go('x-search'); };
  return html`<div class="lost"><${PageHead} icon="map-pin-off" title="Nothing is here" sub="The link may be old or mistyped. Everything you saved is still where you left it." />
    <form class="ask1" role="search" onSubmit=${look}><label class="fld"><span>Search everything</span><input type="search" placeholder="What were you looking for?" value=${q} onInput=${(e) => setQ(e.currentTarget.value)} /></label><button type="submit" class="primary">Search</button></form>
    <p>Or go to <${A} to="home">Home<//>, <${A} to="x-calendar">Calendar<//>, <${A} to="x-modules">All modules<//>, <${A} to="x-tools">Tools<//> or the <${A} to="x-trash">Trash<//>.</p></div>`;
}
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
  const C = SCREENS[route.replace(/^x-/, '')] ?? (route === 'home' ? H.Home : null); return C ? html`<${C} key=${route} />` : html`<${Lost} />`;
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
  /* The page's name, its tab first, so moving between tabs says where you are. */
  const name = () => { const h = titled(route, main.current?.querySelector('h1')?.textContent); const tab = h && /^m-\w+--/.test(route) ? main.current?.querySelector('nav.tabs [aria-current]')?.textContent.trim() : null; document.title = h ? `${tab ? `${tab} · ` : ''}${h} · Seymour` : 'Seymour'; };
  useEffect(() => { if (first.current) { first.current = false; name(); return; } const held = holdSheets(); setMenu(false); if (!/^x-rules-/.test(route)) scrollTo(0, 0); /* Never out of a box someone already pressed on the new page. */ if (!held && !(document.activeElement !== main.current && main.current?.contains(document.activeElement))) main.current?.focus({ preventScroll: true }); name(); }, [route]);
  useEffect(() => { const f = (e) => { if (catchKey(e)) return; if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !document.querySelector('.sheet')) { e.preventDefault(); undoLast(); return; } if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.sheet')) return; if (e.key === '/') { e.preventDefault(); openSearch(); return; } const box = document.getElementById('bigsearch'); if (box && e.key.length === 1 && e.key !== ' ') { box.focus(); return; } if (e.key === 'n') { e.preventDefault(); addAny(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return html`<a class="skip" href="#main" onClick=${(e) => { e.preventDefault(); main.current.focus(); }}>Skip to the page</a><div class="frame"><${Side} route=${route} close=${() => setMenu(false)} />${menu && html`<div class="drawer" ref=${drawer} role="dialog" aria-modal="true" aria-label="Menu" onKeyDown=${inMenu} onClick=${(e) => { if (e.target === e.currentTarget) setMenu(false); }}><${Side} route=${route} close=${() => setMenu(false)} /></div>`}<div class="body"><${Top} />${SAMPLE && html`<aside class="okline emptyb" aria-label="About this sample">You are looking around a made-up family. Nothing you change here is kept.<button onClick=${leaveSample}>${'Start my own'}</button></aside>`}${app.ui.unsaved && html`<div class="warn emptyb" role="alert"><span><b>Your last change is not saved yet.</b> ${app.ui.unsaved} Keep this window open. Seymour keeps trying.</span><button onClick=${() => vault.flush()}>Try now</button><a class="btn" href="#x-backup">Save a copy</a></div>`}${app.ui.newer && html`<p class="okline emptyb"><span>A new version of Seymour is ready.</span><button onClick=${async () => { await vault.flush(); if (!app.ui.unsaved) takeUpdate(); }}>Reload</button></p>`}${app.ui.lost && html`<div class="warn emptyb" role="alert"><span><b>Part of Seymour did not load${app.ui.lost.length ? `: ${app.ui.lost.join(', ')}` : ''}.</b> Your records are safe. Open Seymour again to get the rest.</span><button onClick=${async () => { await vault.flush(); await refetch(); if (!app.ui.unsaved) location.reload(); }}>Open again</button></div>`}${app.ui.damaged && html`<div class="warn emptyb" role="alert"><span><b>Part of your library could not be read.</b> The rest is here, and nothing was written over it. If you have a saved copy, open it to bring back what is missing.</span><a class="btn" href="#x-backup" onClick=${() => { app.ui.openCopy = true; }}>Open a copy</a><button onClick=${() => { app.ui.damaged = null; redraw(); }}>Hide</button></div>`}${canLeave(route) && html`<${LeaveButton} />`}<main ref=${main} tabindex="-1" id="main"><${Guard} route=${route}><${Screen} route=${route} /><//></main></div></div>
    <nav class="phone" aria-label="Main">${[['home', 'house', 'Home'], ['x-calendar', 'calendar-days', 'Calendar']].map(([h, i, n]) => html`<a href=${`#${h}`} aria-current=${here(route, h) ? 'page' : undefined}><${Icon} name=${i} /><span>${n}</span></a>`)}<button class="padd" aria-label="Add anything" onClick=${addAny}><${Icon} name="plus" size=${26} /></button><a href="#x-search" onClick=${() => { app.ui.q = ''; }} aria-current=${here(route, 'x-search') ? 'page' : undefined}><${Icon} name="search" /><span>Search</span></a><button aria-haspopup="dialog" aria-expanded=${menu} onClick=${() => { hush(); setMenu(true); }}><${Icon} name="menu" /><span>Menu</span></button></nav><${Sheets} /><${Toast} />`;
}

/** Locks after nobody has touched the app for as long as you chose. Someone who did not ask to stay open gets 15 minutes, and so does everyone once their 8 hours are up. */
function quietLock() {
  if (SAMPLE) return;
  // Another window in use keeps this one open too.
  const SEEN = 'seymour-seen'; let at = Date.now(); let told = 0; const touch = () => { at = Date.now(); if (at - told > 5000) { told = at; try { localStorage.setItem(SEEN, String(at)); } catch { /* one window then */ } } }; const lately = () => { try { return Math.max(at, Number(localStorage.getItem(SEEN)) || 0); } catch { return at; } }; for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) listen(window, e, touch, { passive: true, capture: true });
  const look = async () => { if (!app.store) return; if (app.ui.stay && (await vault.stayUntil()) < Date.now()) { app.ui.stay = false; redraw(); } if (!app.store) return; const m = Number(setting('lock-after', restWait())); if (m > 0 && Date.now() - lately() > m * 6e4) await vault.lock(); }; every(20000, look); listen(document, 'visibilitychange', () => { if (!document.hidden) look(); });
}
const SAMPLE = isSample(); const leaveSample = () => { setSample(false); location.hash = ''; location.reload(); };
/** Your own records are numbered from here up, so a longer ready-made list in a later version never moves them. */
const OWN_FROM = 100001;
/** The ready-made lists as an open store. It gives way to typing until pace.hurry says the password is in. */
export async function prepare([tables, rows], pace) {
  const breathe = () => new Promise((r) => { setTimeout(r, 0); }); const day = today(); const store = new Store(tables); store.hideLocked = true; const files = {}; for (const [n, r] of rows) (files[n] ??= []).push(r); let t = performance.now(); for (const _ of sampleSteps(store, [files], (m) => { if (SAMPLE) console.warn(m); })) if (!pace.hurry && performance.now() - t > 8) { await breathe(); t = performance.now(); } return { store, day };
}
/** Puts your records into the prepared store and draws the app. `again` prepares it anew when midnight has passed. */
export async function open({ root, arrived, ready, again, fresh, step }) {
  step('Opening your library', 88); await new Promise((r) => { setTimeout(r, 20); }); let got = await ready; if (got.day !== today()) got = await again(); const { store } = got; app.store = store; store.recording = false; store.quiet = true; seedChecklists(store); watchDates(store); watchBills(store); app.engine = new RuleEngine(store, [...rules]); if (!SAMPLE) for (const d of store.data.values()) d.next = Math.max(d.next, OWN_FROM); vault.watch(); const had = await vault.restore(); if (had.damaged.length) app.ui.damaged = had.damaged;
  store.recording = true; app.ui.privacy = setting('privacy') === '1' || !!store.where('AppDevices', (d) => d.IsThisDevice && d.OpensBlurred).length; step('Checking today', 95); app.engine.daily(); billsAhead(store); store.quiet = false; store.listeners.add(redraw); onClose(() => store.listeners.delete(redraw)); app.ui.openedAt = Date.now(); listen(window, 'pagehide', () => vault.flush()); listen(document, 'visibilitychange', () => { if (document.hidden) vault.flush(); });
  applyTheme(); document.getElementById('loading').remove(); render(html`<${Frame} />`, root); if (fresh) openSheet(() => html`<${Welcome} />`); app.live = new Live(store, JOBS); app.comesWith = async () => { const { store: x } = await again(); x.recording = false; seedChecklists(x); return x; }; if (!SAMPLE && !had.damaged.length) { sharing.begin().catch((e) => console.warn('Keeping in step:', e)); onClose(() => sharing.close()); } if (SAMPLE) window.seymour = app; else { app.live.start(); onClose(() => app.live.stop()); } quietLock(); startPopups(); keepFocus(root); arrived.then(() => { if (app.store !== store) return; redraw(); S.warmSearch(); }); if (!SAMPLE && !had.damaged.length) setTimeout(() => { if (app.store === store) { foldHistory(store); tidyFiles().catch(() => {}); } }, 30000); if (!SAMPLE && !had.damaged.length) setTimeout(function old() { if (app.store !== store) return; if (sharing.devices.on && !sharing.devices.at) { setTimeout(old, 60000); return; } /* your other device may have put something back: hear it first */ if (empty(store, { days: Math.max(1, Number(setting('trash-days', '30')) || 30) }).gone) tidyFiles().catch(() => {}); }, 25000);
}
