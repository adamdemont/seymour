// Opens Seymour: the plan, the look and the password box come first and are small. The app itself, the lists and every module load behind it. The app opens before the last modules are here.
import './cover.js';
import './safe-links.js';
import { html, render, app, redraw } from './base.js';
import * as vault from './vault.js';
import { isSample } from '../core/starter.js';
import { joinHelp } from '../core/fieldhelp.js';
import { Lock } from './lock.js';
import { startOffline } from './update.js';
import { applyTheme } from './theme.js';
import { refetch } from './refetch.js';

const SAMPLE = isSample(); const LIST = SAMPLE ? 'sample' : 'starter';
const step = (t, n) => { const el = document.getElementById('loading'); if (el) { el.querySelector('p').textContent = t; el.querySelector('i').style.width = `${n}%`; } };
async function load(name, onBytes) { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`Couldn't load ${name}.`); const rd = r.body?.getReader(); if (!rd) return r.json(); const read = new TextDecoder(); let text = ''; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; text += read.decode(value, { stream: true }); n += value.length; onBytes?.(n); } return JSON.parse(text + read.decode()); }
/** A dropped file gets a second try, which helps in Firefox and the newest Chrome. */
const bring = (c) => import(`../modules/${c}.js`); const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Files that never came. Safari and most Chromes won't ask twice for one file while a page is open, so only opening the page again gets it. That
 * happens by itself, once, and never over a password being typed; otherwise a line at the top offers it. Safari remembers the miss even then, until
 * the file is asked for outside a script, so `refetch` asks for them all first (the ones already here come from the browser's own cache). */
const LOST = 'seymour-lost'; const lost = new Set(); let entered = false; let again = null; const lostBefore = () => { try { return Number(sessionStorage.getItem(LOST)) || 0; } catch { return 1; } }; const tellLost = (n) => { try { if (n) sessionStorage.setItem(LOST, String(n)); else sessionStorage.removeItem(LOST); } catch { /* then it isn't tried by itself */ } };
const idle = (root) => { const l = [...root.querySelectorAll('input[type=password]')]; return !entered && (!root.firstChild || (l.length > 0 && l.every((x) => !x.value))); };
function missed(c, e, root) {
  lost.add(c); again ??= (async () => { const before = lostBefore(); tellLost(before + 1); if (before) { console.error(c, e); return; } console.warn(`A file did not load (${c}).`);
    if ((await refetch()) && idle(root)) { console.info('Opening again: a file did not load.'); location.reload(); await new Promise(() => {}); } })();
}
async function start(settled) {
  const root = document.getElementById('app'); const [plan, icons] = await Promise.all([load('plan'), load('icons')]); app.plan = plan; app.icons = Object.fromEntries(icons.map((x) => [x.n, x.d])); applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // The ready-made lists load while you type the password, so opening is quick.
  const size = plan.sizes; let a = 0; let b = 0; const bytes = () => step(`Loading ${Math.min(size.tables + size[LIST], a + b) >= size.tables + size[LIST] ? 'done' : `${((a + b) / 1e6).toFixed(1)} of ${((size.tables + size[LIST]) / 1e6).toFixed(1)} MB`}`, Math.min(80, ((a + b) / (size.tables + size[LIST])) * 80));
  const coming = Promise.all([load('tables', (n) => { a = n; bytes(); }), load(LIST, (n) => { b = n; bytes(); })]); coming.catch(() => {});
  // The rest of the app comes behind the password box, so a slow phone can start typing early.
  const whole = () => import('./main.js'); const rested = whole().catch(() => rest(1500).then(whole)).catch((e) => { missed('main', e, root); return null; });
  // The modules come last, a few at a time, and the app opens without waiting for them all. One that somebody opens goes to the front of the line.
  const codes = [...Object.keys(plan.mods), 'X']; const here = {}; const line = ['X', ...codes.slice(0, -1)]; const asked = new Map(); app.coming = new Set(codes);
  const fetchOne = (c) => { if (!asked.has(c)) asked.set(c, bring(c).catch(() => rest(1500).then(() => bring(c))).then((m) => { here[c] = m.default; app.mods = Object.fromEntries(codes.filter((x) => here[x]).map((x) => [x, here[x]])); }, (e) => missed(c, e, root)).then(() => { app.coming.delete(c); })); return asked.get(c); };
  app.want = (c) => { if (app.coming.has(c)) fetchOne(c).then(redraw); }; const worker = async () => { while (line.length) await fetchOne(line.shift()); };
  const notes = async () => { const get = () => load('help'); const [[tables], help] = await Promise.all([coming, get().catch(() => rest(1500).then(get))]); joinHelp(tables, help); redraw(); };
  const arrived = Promise.allSettled([coming, rested]).then(() => Promise.all(Array.from({ length: 6 }, worker))).then(() => notes().catch((e) => { console.warn('The help under each field did not load.', e); })).then(async () => { if (lost.size) { await again; app.ui.lost = [...lost].map((c) => plan.mods[c]?.name).filter(Boolean); } else tellLost(0); }); arrived.then(settled, settled);
  const pace = { hurry: false }; const need = async () => { const m = await rested; if (!m) { await again; throw new Error('a file did not arrive. Check your connection and open it again.'); } return m; };
  const prepare = async () => (await need()).prepare(await coming, pace);
  const ready = prepare(); ready.catch(() => {});
  let fresh = false; app.ui.stay = true; if (!SAMPLE && !(await vault.stayed())) { app.ui.stay = false; document.getElementById('loading').hidden = true; await new Promise((ok) => { render(html`<${Lock} done=${(f) => { fresh = !!f; ok(); }} />`, root); }); entered = true; render(null, root); document.getElementById('loading').hidden = false; }
  pace.hurry = true; const main = await need(); await coming; if (app.coming.size < 12) await Promise.race([arrived, rest(1200)]); // nearly everything is there on a quick connection, and then nothing moves afterwards; on a slow one, waiting would not help
  await main.open({ root, arrived, ready, again: prepare, fresh, step });
}
let allHere; startOffline(new Promise((r) => { allHere = r; }));
start(allHere).catch((e) => { console.error(e); const el = document.getElementById('loading'); if (el) { el.hidden = false; el.querySelector('p').textContent = `Seymour couldn't start: ${e.message}`; } });
