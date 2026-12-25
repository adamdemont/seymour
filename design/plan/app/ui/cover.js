// Privacy mode covers every dollar amount on every screen. Screens cover their own with Blur; this catches any amount a screen forgot, as each piece is drawn.
import { h, options } from '../vendor/preact.js';
import { app, markOf, veiled } from './base.js';

const CASH = /\$\s?\d/; const HIDE = /\$\s?\d[\d,.]*(?:\s?(?:k|million|billion)\b)?/gi; const PLAIN = new Set(['option', 'title', 'desc']); const LEAVE = new Set(['script', 'style', 'textarea', 'input', 'select', 'pre']); const DRAWN = new Set(['text', 'tspan']); const PRESSED = '.blur,a,button,label,summary,[role=button]';
/** Which module's own cover setting counts here, and a record the person marked "never cover". */
const code = () => /^[mt]-([A-Z]\d\d)/.exec(location.hash.slice(1))?.[1] ?? null;
const shown = () => { const m = /^#r-([A-Za-z0-9]+)-(\d+)$/.exec(location.hash); if (!m || !app.store?.tables.has(m[1])) return false; const r = app.store.get(m[1], Number(m[2])); return !!r?.Key && markOf(m[1], r.Key)?.BlurChoice === 'Never'; };
const on = (x) => CASH.test(x) && veiled(x, code()) && !shown();
const press = (e) => { const el = e.currentTarget; if (el.parentElement?.closest(PRESSED)) return; if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopPropagation(); el.classList.toggle('open'); clearTimeout(el.shut); el.shut = setTimeout(() => el.classList.remove('open'), 6000); };
/** Inside a link or a button the press belongs to that; anywhere else it shows the amount for a few seconds. */
const reach = (el) => { if (!el || el.parentElement?.closest(PRESSED)) return; el.setAttribute('role', 'button'); el.tabIndex = 0; el.title = 'Press to show'; el.setAttribute('aria-label', 'Private. Press to show for a few seconds.'); };
function Cover({ children }) { return h('span', { class: 'blur', ref: reach, onClick: press, onKeyDown: press }, children); }
const text = (x) => typeof x === 'string' || typeof x === 'number'; const flat = (c) => [c].flat(9);

/** Children of one piece, with each run of words that holds an amount covered. "$" and the number after it can be two children. */
export function coverKids(kids, hide) {
  if (!Array.isArray(kids)) return text(kids) && hide(String(kids)) ? h(Cover, null, kids) : kids;
  const out = []; let hit = false;
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i]; if (Array.isArray(k)) { const n = coverKids(k, hide); hit = hit || n !== k; out.push(n); continue; }
    if (text(k) && /\$\s?$/.test(String(k)) && text(kids[i + 1]) && hide(`$${kids[i + 1]}`)) { out.push(h(Cover, null, `${k}${kids[i + 1]}`), null); i++; hit = true; continue; }
    if (text(k) && hide(String(k))) { out.push(h(Cover, null, k)); hit = true; } else out.push(k);
  }
  return hit ? out : kids;
}
const before = options.vnode;
options.vnode = (v) => {
  before?.(v); const p = v.props; if (!app.ui?.privacy || typeof v.type !== 'string' || !p) return;
  for (const a of ['title', 'aria-label', 'placeholder', 'alt']) if (typeof p[a] === 'string' && on(p[a])) p[a] = p[a].replace(HIDE, 'an amount');
  if ((v.type === 'input' || v.type === 'textarea') && typeof p.value === 'string' && on(p.value)) p.class = `${p.class ?? ''} cash`;
  if (LEAVE.has(v.type) || /(?:^|\s)blur(?:\s|$)/.test(p.class ?? '') || p.children === undefined || p.children === null) return;
  if (PLAIN.has(v.type)) { const t = flat(p.children).filter(text).join(''); if (on(t)) p.children = t.replace(HIDE, 'an amount'); return; }
  if (DRAWN.has(v.type)) { if (on(flat(p.children).filter(text).join(''))) p.class = `${p.class ?? ''} blur`; return; }
  p.children = coverKids(p.children, on);
};
