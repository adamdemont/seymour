// Opens Seymour: the plan, the look and the password box come first and are small. The app itself, the lists and every module load behind it.
import './cover.js';
import './safe-links.js';
import { html, render, app } from './base.js';
import * as vault from './vault.js';
import { isSample } from '../core/starter.js';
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
async function start() {
  const root = document.getElementById('app'); const [plan, icons] = await Promise.all([load('plan'), load('icons')]); app.plan = plan; app.icons = Object.fromEntries(icons.map((x) => [x.n, x.d])); applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // The ready-made lists load while you type the password, so opening is quick.
  const size = plan.sizes; let a = 0; let b = 0; const bytes = () => step(`Loading ${Math.min(size.tables + size[LIST], a + b) >= size.tables + size[LIST] ? 'done' : `${((a + b) / 1e6).toFixed(1)} of ${((size.tables + size[LIST]) / 1e6).toFixed(1)} MB`}`, Math.min(80, ((a + b) / (size.tables + size[LIST])) * 80));
  const coming = Promise.all([load('tables', (n) => { a = n; bytes(); }), load(LIST, (n) => { b = n; bytes(); }), ...[...Object.keys(plan.mods), 'X'].map((c) => bring(c).catch(() => rest(1500).then(() => bring(c))).then((m) => m.default).catch((e) => { missed(c, e, root); return null; }))]); coming.catch(() => {});
  // The rest of the app comes behind the password box, so a slow phone can start typing early.
  const whole = () => import('./main.js'); const rested = whole().catch(() => rest(1500).then(whole)).catch((e) => { missed('main', e, root); return null; });
  const pace = { hurry: false }; const need = async () => { const m = await rested; if (!m) { await again; throw new Error('a file did not arrive. Check your connection and open it again.'); } return m; };
  const prepare = async () => (await need()).prepare(await coming, pace);
  const ready = prepare(); ready.catch(() => {});
  let fresh = false; app.ui.stay = true; if (!SAMPLE && !(await vault.stayed())) { app.ui.stay = false; document.getElementById('loading').hidden = true; await new Promise((ok) => { render(html`<${Lock} done=${(f) => { fresh = !!f; ok(); }} />`, root); }); entered = true; render(null, root); document.getElementById('loading').hidden = false; }
  pace.hurry = true; const main = await need(); const [, , ...mods] = await coming; if (lost.size) { await again; app.ui.lost = [...lost].map((c) => plan.mods[c]?.name).filter(Boolean); } else tellLost(0);
  await main.open({ root, mods, ready, again: prepare, fresh, step });
}
startOffline();
start().catch((e) => { console.error(e); const el = document.getElementById('loading'); if (el) { el.hidden = false; el.querySelector('p').textContent = `Seymour couldn't start: ${e.message}`; } });
