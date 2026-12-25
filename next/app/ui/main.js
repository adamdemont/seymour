// Starts Seymour: loads the plan and the sample family, asks for the password, then draws the frame around every screen.
import './cover.js';
import { html, render, Component, useState, useEffect, useRef, app, redraw, useApp, useRoute, Icon, A, Badge, Toast, Sheets, openSheet, closeSheets, toast, link, go, isOn, setting, saveSetting, colorVar, Empty, SheetHead, SimplePick,  copy, modSet, groupOf } from './base.js';
import { Store, sampleSteps } from '../core/store.js';
import { RuleEngine } from '../core/rules.js';
import { rules } from '../rules/rules.js';
import { seedChecklists } from '../content/checklists.js';
import { today } from '../core/dates.js';
import { watchDates } from '../core/reminders.js';
import { watchBills, billsAhead } from '../core/bills.js';
import * as vault from './vault.js';
import { isSample, setSample } from '../core/starter.js';
import { Lock } from './lock.js';
import { startOffline, takeUpdate } from './update.js';
import { Welcome } from './welcome.js';
import { restWait } from './screens2.js';
import { Live } from '../live/engine.js';
import { JOBS } from '../live/jobs.js';
import { Gate, canLeave, LeaveButton } from './gate.js';
import { applyTheme, THEMES, themeNow } from './theme.js';
import { ModulePage, ToolPage, ToolsScreen, TablePage } from './module.js';
import { RecordPage, Menu } from './record.js';
import * as S from './screens.js';
import * as S2 from './screens2.js';
import * as H from './home.js';
import { LettersScreen } from './letters.js';
import { SharingScreen } from './sharing.js';

const step = (t, n) => { const el = document.getElementById('loading'); if (el) { el.querySelector('p').textContent = t; el.querySelector('i').style.width = `${n}%`; } };
async function load(name, onBytes) { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`Couldn't load ${name}.`); const rd = r.body?.getReader(); if (!rd) return r.json(); const parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes?.(n); } return JSON.parse(await new Blob(parts).text()); }

const SCREENS = { home: H.Home, search: S.Search, calendar: H.CalendarScreen, reminders: H.Reminders, money: S.MoneyScreen, year: S.YearScreen, timeline: S.TimelineScreen, people: S.PeopleScreen, places: S.PlacesScreen, life: S.LifeScreen, rules: S2.RulesScreen, letters: LettersScreen, tools: ToolsScreen, files: S2.FilesScreen, tags: S2.TagsScreen, trash: S2.TrashScreen, history: S2.HistoryScreen, modules: S2.ModulesScreen, settings: S2.SettingsScreen, themes: S2.ThemesScreen, privacy: S2.PrivacyScreen, backup: S2.BackupScreen, import: S2.ImportScreen, inbox: S2.InboxScreen, gaps: S2.GapsScreen, emergency: S2.EmergencyScreen, details: S2.DetailsScreen, sharing: SharingScreen, ai: S2.AIScreen, fields: S2.FieldsScreen };
/** Pages with first steps in an emergency. They open even when their module is locked: nobody should have to type a password first. */
const URGENT = new Set(['F06/help-now', 'F05/first-aid', 'G05/emergency', 'G05/safe', 'G05/chocolate', 'G01/trouble', 'L04/unsafe']);
function Screen({ route }) {
  let m;
  if ((m = /^m-([A-Z]\d\d)(?:--(.+))?$/.exec(route))) return html`<${Gate} code=${m[1]} open=${m[2] === 'help'}><${ModulePage} key=${m[1]} code=${m[1]} tab=${m[2]} /><//>`;
  if ((m = /^t-([A-Z]\d\d|X)--(.+)$/.exec(route))) return html`<${Gate} code=${m[1]} open=${/^help-/.test(m[2]) || URGENT.has(`${m[1]}/${m[2]}`)}><${ToolPage} key=${route} code=${m[1]} k=${m[2]} /><//>`;
  if ((m = /^r-([A-Za-z0-9]+)-(\d+)$/.exec(route)) && app.store.tables.has(m[1])) return html`<${Gate} key=${route} code=${app.store.t(m[1]).meta.home} table=${m[1]} id=${Number(m[2])}><${RecordPage} key=${route} table=${m[1]} id=${Number(m[2])} /><//>`;
  if ((m = /^l-([A-Za-z0-9]+)$/.exec(route)) && app.store.tables.has(m[1])) return html`<${Gate} code=${app.store.t(m[1]).meta.home}><${TablePage} key=${route} table=${m[1]} /><//>`;
  if ((m = /^x-money-([A-Za-z0-9]+)-(\d+)$/.exec(route))) return html`<${S.MoneyScreen} key=${route} table=${m[1]} id=${Number(m[2])} />`;
  if ((m = /^x-rules-(R-\d\d)$/.exec(route))) return html`<${S2.RulesScreen} pick=${m[1]} />`;
  if ((m = /^x-letters-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?:--([A-Za-z0-9]+)-(\d+))?$/.exec(route))) return html`<${LettersScreen} key=${route} id=${m[1]} table=${m[2]} row=${Number(m[3])} />`;
  if ((m = /^x-life-([a-z-]+)$/.exec(route))) return html`<${S.LifeScreen} key=${route} q0=${m[1].replace(/-/g, ' ')} />`;
  if ((m = /^x-(tags)-(\d+)$/.exec(route))) { const C = SCREENS[m[1]]; return html`<${C} key=${route} id=${Number(m[2])} />`; }
  const C = SCREENS[route.replace(/^x-/, '')] ?? (route === 'home' ? H.Home : null); return C ? html`<${C} key=${route} />` : html`<${Empty} icon="map-pin-off">There is nothing at this address. <${A} to="home">Go home<//>.<//>`;
}
class Guard extends Component { constructor() { super(); this.state = { e: null }; } componentDidCatch(e) { console.error(e); if (this.props.route === 'x-search') app.ui.q = ''; app.ui.preTool = null; app.ui.hand = null; this.setState({ e }); } componentDidUpdate(p) { if (p.route !== this.props.route && this.state.e) this.setState({ e: null }); } render() { return this.state.e ? html`<${Empty} icon="triangle-alert">This page couldn't be shown. Nothing you saved was lost. <button type="button" onClick=${() => this.setState({ e: null })}>Try again</button> <a href="#home">Go home</a><//>` : this.props.children; } }
const MAIN = [['home', 'house', 'Home'], ['x-calendar', 'calendar-days', 'Calendar'], ['x-reminders', 'bell', 'Reminders'], ['x-people', 'users', 'People'], ['x-places', 'map-pin', 'Places'], ['x-money', 'circle-dollar-sign', 'Yearly cost']]; const TOOLS = [['x-tools', 'wrench', 'All tools'], ['x-life', 'route', 'Life events'], ['x-letters', 'mail', 'Letters and packets'], ['x-year', 'party-popper', 'Year in review'], ['x-timeline', 'milestone', 'My timeline'], ['x-emergency', 'siren', 'Emergency page'], ['x-sharing', 'users-round', 'Who can see what'], ['x-settings', 'settings', 'Settings']];
const here = (route, h) => route === h || route.startsWith(`${h}-`) || (h === 'home' && route === '');
function Side({ route, close }) {
  const simple = setting('simple') === '1'; const cur = /^[mt]-([A-Z]\d\d)/.exec(route)?.[1] ?? (() => { const m = /^[rl]-([A-Za-z0-9]+)/.exec(route); return m && app.store.tables.has(m[1]) ? app.store.t(m[1]).meta.home : null; })(); const [open, setOpen] = useState(groupOf(cur)); useEffect(() => { if (cur) setOpen(groupOf(cur)); }, [cur]); const nav = useRef(); useEffect(() => { const t = setTimeout(() => { const el = nav.current?.querySelector('.sscroll [aria-current=page]'); const box = el?.closest('.sscroll'); if (el && box) { const a = el.getBoundingClientRect(); const b = box.getBoundingClientRect(); if (a.top < b.top + 8 || a.bottom > b.bottom - 8) box.scrollTop += a.top - b.top - b.height / 2; } }, 40); return () => clearTimeout(t); }, [route, open]); const favs = app.store.all('ModuleSettings').filter((m) => m.IsFavorite && app.mods[m.ModuleCode] && isOn(m.ModuleCode)).slice(0, 6);
  const I = ([h, i, n]) => html`<a href=${`#${h}`} aria-current=${here(route, h) ? 'page' : undefined} onClick=${close}><${Icon} name=${i} size=${19} />${n}</a>`; const M = (c) => html`<a class="sm" href=${`#${link.mod(c)}`} style=${{ '--c': colorVar(c) }} aria-current=${cur === c ? 'page' : undefined} onClick=${close}><${Icon} name=${app.mods[c]?.icon ?? 'circle'} size=${18} />${app.plan.mods[c].name}</a>`;
  return html`<nav class="side" aria-label="Seymour" ref=${nav}><a class="brand" href="#home" onClick=${close}><img src="logo.svg" alt="" width="34" height="34" /><span>Seymour${SAMPLE && html`<small>Sample family</small>`}</span></a><div class="sscroll">${MAIN.map(I)}${favs.length > 0 && html`<h2>Favorites</h2>${favs.map((m) => M(m.ModuleCode))}`}<h2>${simple ? 'More' : 'Modules'}</h2>${simple ? html`<a href="#x-modules" onClick=${close}><${Icon} name="layout-grid" size=${19} />All modules</a>` : Object.entries(app.plan.groups).map(([g, x]) => { const l = Object.keys(app.plan.mods).filter((c) => app.plan.mods[c].group === g && isOn(c)); if (!l.length) return null; const on = open === g; return html`<div class=${`grp ${on ? 'on' : ''}`} style=${{ '--c': `var(--g-${g.toLowerCase()})` }}><button aria-expanded=${on} onClick=${() => setOpen(on ? null : g)}><${Icon} name=${x.icon} size=${19} />${g}<${Icon} name="chevron-down" size=${16} cls="chev" /></button>${on && html`<div>${l.map(M)}</div>`}</div>`; })}<h2>Tools</h2>${TOOLS.map(I)}</div><div class="howmuch"><small>How much to show</small><${SimplePick} /></div></nav>`;
}
function Top({ setMenu }) {
  const last = app.store.get('ChangeBatches', app.store.lastBatch); const t = themeNow(); const next = Object.keys(THEMES);
  return html`<header class="top"><button class="iconb only-s" aria-label="Menu" onClick=${() => setMenu(true)}><${Icon} name="menu" /></button><a class="find" href="#x-search" onClick=${() => { app.ui.q = ''; setTimeout(() => document.getElementById('bigsearch')?.focus(), 60); }}><${Icon} name="search" size=${18} /><span>Find anything</span><kbd>/</kbd></a><button class="primary addany" onClick=${addAny}><${Icon} name="plus" size=${19} /><span>Add</span></button>
    <button class="iconb" aria-label=${last && !last.UndoneAt ? `Undo: ${last.Label}` : 'Nothing to undo'} title=${last && !last.UndoneAt ? `Undo: ${last.Label}` : 'Nothing to undo'} disabled=${!last || last.UndoneAt || !app.store.undoable?.has(last.ID)} onClick=${() => { app.store.undo(last.ID); toast(`Undone: ${last.Label}`); }}><${Icon} name="undo-2" /></button><button class="iconb" aria-pressed=${app.ui.privacy} aria-label="Privacy mode" title="Privacy mode: cover private things" onClick=${() => { app.ui.privacy = !app.ui.privacy; saveSetting('privacy', app.ui.privacy ? '1' : '0', 'Privacy mode'); toast(app.ui.privacy ? 'Private things are covered. Press one to see it.' : 'Everything is showing.'); }}><${Icon} name=${app.ui.privacy ? 'eye-off' : 'eye'} /></button>
    <${Menu} name="Theme" icon="palette" items=${[['Match my device', 'monitor', () => { saveSetting('theme', 'auto', 'Theme'); applyTheme(); }], ...next.map((k) => [THEMES[k].name, k === t ? 'check' : THEMES[k].set.includes('ark') ? 'moon' : 'sun', () => { saveSetting('theme', k, 'Theme'); applyTheme(); }]), ['More choices', 'settings', () => go('x-themes')]]} /><button class="iconb" aria-label="Lock Seymour" title="Lock" onClick=${() => vault.lock()}><${Icon} name="lock" /></button></header>`;
}
const addAny = () => openSheet(() => html`<${S.AddSheet} />`);
function Frame() {
  useApp(); document.documentElement.classList.toggle('private', !!app.ui.privacy); const route = useRoute(); const [menu, setMenu] = useState(false); const main = useRef(); const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } closeSheets(); setMenu(false); if (!/^x-rules-/.test(route)) scrollTo(0, 0); main.current?.focus({ preventScroll: true }); const h = main.current?.querySelector('h1')?.textContent; document.title = h ? `${h} · Seymour` : 'Seymour'; }, [route]);
  useEffect(() => { const f = (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.sheet')) return; if (e.key === '/') { e.preventDefault(); go('x-search'); setTimeout(() => document.getElementById('bigsearch')?.focus(), 60); } if (e.key === 'n') { e.preventDefault(); addAny(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return html`<a class="skip" href=${`#${route}`} onClick=${(e) => { e.preventDefault(); main.current.focus(); }}>Skip to the page</a><div class="frame"><${Side} route=${route} close=${() => setMenu(false)} />${menu && html`<div class="drawer" onClick=${(e) => { if (e.target === e.currentTarget) setMenu(false); }}><${Side} route=${route} close=${() => setMenu(false)} /></div>`}<div class="body"><${Top} setMenu=${setMenu} />${SAMPLE && html`<p class="okline emptyb">You are looking around a made-up family. Nothing you change here is kept.<button onClick=${leaveSample}>${'Start my own'}</button></p>`}${app.ui.unsaved && html`<div class="warn emptyb" role="alert"><span><b>Your last change is not saved yet.</b> ${app.ui.unsaved} Keep this window open. Seymour keeps trying.</span><button onClick=${() => vault.flush()}>Try now</button><a class="btn" href="#x-backup">Save a copy</a></div>`}${app.ui.newer && html`<p class="okline emptyb"><span>A new version of Seymour is ready.</span><button onClick=${async () => { await vault.flush(); if (!app.ui.unsaved) takeUpdate(); }}>Reload</button></p>`}${app.ui.damaged && html`<div class="warn emptyb" role="alert"><span><b>Part of your library could not be read.</b> The rest is here, and nothing was written over it. If you have a saved copy, open it to bring back what is missing.</span><a class="btn" href="#x-backup">Open a copy</a><button onClick=${() => { app.ui.damaged = null; redraw(); }}>Hide</button></div>`}${canLeave(route) && html`<${LeaveButton} />`}<main ref=${main} tabindex="-1" id="main"><${Guard} route=${route}><${Screen} route=${route} /><//></main></div></div>
    <nav class="phone" aria-label="Main">${[['home', 'house', 'Home'], ['x-calendar', 'calendar-days', 'Calendar']].map(([h, i, n]) => html`<a href=${`#${h}`} aria-current=${here(route, h) ? 'page' : undefined}><${Icon} name=${i} /><span>${n}</span></a>`)}<button class="padd" aria-label="Add anything" onClick=${addAny}><${Icon} name="plus" size=${26} /></button><a href="#x-search" aria-current=${here(route, 'x-search') ? 'page' : undefined}><${Icon} name="search" /><span>Search</span></a><button onClick=${() => setMenu(true)}><${Icon} name="menu" /><span>Menu</span></button></nav><${Sheets} /><${Toast} />`;
}

/** Locks after nobody has touched the app for as long as you chose. Someone who did not ask to stay open gets 15 minutes, and so does everyone once their 8 hours are up. */
function quietLock() {
  if (SAMPLE) return;
  // Another window in use keeps this one open too.
  const SEEN = 'seymour-seen'; let at = Date.now(); let told = 0; const touch = () => { at = Date.now(); if (at - told > 5000) { told = at; try { localStorage.setItem(SEEN, String(at)); } catch { /* one window then */ } } }; const lately = () => { try { return Math.max(at, Number(localStorage.getItem(SEEN)) || 0); } catch { return at; } }; for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(e, touch, { passive: true, capture: true });
  const look = async () => { if (app.ui.stay && (await vault.stayUntil()) < Date.now()) { app.ui.stay = false; redraw(); } const m = Number(setting('lock-after', restWait())); if (m > 0 && Date.now() - lately() > m * 6e4) await vault.lock(); }; setInterval(look, 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
}
const SAMPLE = isSample(); const LIST = SAMPLE ? 'sample' : 'starter'; const leaveSample = () => { setSample(false); location.hash = ''; location.reload(); };
/** Your own records are numbered from here up, so a longer ready-made list in a later version never moves them. */
const OWN_FROM = 100001;
async function start() {
  const root = document.getElementById('app'); const [plan, icons] = await Promise.all([load('plan'), load('icons')]); app.plan = plan; app.icons = Object.fromEntries(icons.map((x) => [x.n, x.d])); applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // The ready-made lists load while you type the password, so opening is quick.
  const size = plan.sizes; let a = 0; let b = 0; const bytes = () => step(`Loading ${Math.min(size.tables + size[LIST], a + b) >= size.tables + size[LIST] ? 'done' : `${((a + b) / 1e6).toFixed(1)} of ${((size.tables + size[LIST]) / 1e6).toFixed(1)} MB`}`, Math.min(80, ((a + b) / (size.tables + size[LIST])) * 80));
  const coming = Promise.all([load('tables', (n) => { a = n; bytes(); }), load(LIST, (n) => { b = n; bytes(); }), ...[...Object.keys(plan.mods), 'X'].map((c) => import(`../modules/${c}.js`).then((m) => m.default).catch((e) => { console.error(c, e); return null; }))]); coming.catch(() => {});
  let hurry = false; const breathe = () => new Promise((r) => { setTimeout(r, 0); });
  const prepare = async () => { const [tables, rows] = await coming; const day = today(); const store = new Store(tables); store.hideLocked = true; const files = {}; for (const [n, r] of rows) (files[n] ??= []).push(r); let t = performance.now(); for (const _ of sampleSteps(store, [files], (m) => { if (SAMPLE) console.warn(m); })) if (!hurry && performance.now() - t > 8) { await breathe(); t = performance.now(); } return { store, day }; };
  const ready = prepare(); ready.catch(() => {});
  let fresh = false; app.ui.stay = true; if (!SAMPLE && !(await vault.stayed())) { app.ui.stay = false; document.getElementById('loading').hidden = true; await new Promise((ok) => { render(html`<${Lock} done=${(f) => { fresh = !!f; ok(); }} />`, root); }); render(null, root); document.getElementById('loading').hidden = false; }
  hurry = true; const [, , ...mods] = await coming;
  step('Opening your library', 88); await new Promise((r) => { setTimeout(r, 20); }); for (const m of mods) if (m) app.mods[m.code] = m; let got = await ready; if (got.day !== today()) got = await prepare(); const { store } = got; app.store = store; store.recording = false; store.quiet = true; seedChecklists(store); watchDates(store); watchBills(store); app.engine = new RuleEngine(store, [...rules]); if (!SAMPLE) for (const d of store.data.values()) d.next = Math.max(d.next, OWN_FROM); vault.watch(); const had = await vault.restore(); if (had.damaged.length) app.ui.damaged = had.damaged;
  store.recording = true; app.ui.privacy = setting('privacy') === '1' || !!store.where('AppDevices', (d) => d.IsThisDevice && d.OpensBlurred).length; step('Checking today', 95); app.engine.daily(); billsAhead(store); store.quiet = false; store.listeners.add(redraw); addEventListener('pagehide', () => vault.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) vault.flush(); });
  applyTheme(); document.getElementById('loading').remove(); render(html`<${Frame} />`, root); if (fresh) openSheet(() => html`<${Welcome} />`); app.live = new Live(store, JOBS); if (SAMPLE) window.seymour = app; else app.live.start(); quietLock(); S.warmSearch();
}
startOffline();
start().catch((e) => { console.error(e); const el = document.getElementById('loading'); if (el) { el.hidden = false; el.querySelector('p').textContent = `Seymour couldn't start: ${e.message}`; } });
