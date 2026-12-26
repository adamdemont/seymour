// Opens everything in a real browser and presses the safe buttons: node next/browser/crawl.mjs [phone] [new] [part/parts] [only=words]
//   the sample family: every page, module, tab and tool, every table's list, one record and its form. With new: a new library's pages, tabs and tools.
//   part/parts splits the work (1/8 is the first eighth), so several can run at once; only=G06 or only=l- keeps the addresses with those words.
// Runs on the built site (DIST=<folder> for another one). Every line it prints is something to look at; it ends with an error if there is one.
import { createRequire } from 'node:module'; import { serve } from './serve.mjs'; import { fake } from './fake-sites.mjs';
let pw; try { pw = createRequire('/')('playwright'); } catch { pw = createRequire(import.meta.url)('playwright-core'); }
const args = process.argv.slice(2); const phone = args.includes('phone'); const fresh = args.includes('new'); const [part, parts] = (args.find((a) => /^\d+\/\d+$/.test(a)) ?? '1/1').split('/').map(Number); const only = args.find((a) => a.startsWith('only='))?.slice(5);
const { url, close } = await serve(undefined, 0, fake); const HOME = `${url}/next/`; const b = await pw.chromium.launch(); const t0 = Date.now();
const look = phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 850 } }; const c = await b.newContext({ ...look, timezoneId: 'America/New_York', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
// Nothing may leave the page, print, or ask for a camera.
await c.addInitScript(() => { window.open = () => null; window.print = () => {}; const no = async () => { throw new DOMException('no', 'NotAllowedError'); }; if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = no; });
const p = await c.newPage(); let errs = []; p.on('pageerror', (e) => errs.push(`page error: ${e.message} ${(e.stack ?? '').split('\n')[1]?.trim() ?? ''}`));
p.on('console', (m) => { if (m.type() !== 'error' || /Permissions-Policy|Unrecognized feature|downloadable font|Failed to load resource/.test(m.text()) || /^[a-z-]+ Error: /.test(m.text())) return; /* a pretend site with no such answer; a TypeError still counts */ errs.push(`console: ${m.text()}`); });
p.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/')) errs.push(`${r.status()} ${r.url()}`); });

/** Everything that runs inside the page. */
const inside = () => {
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }); const seen = (e) => !!e.offsetParent && e.checkVisibility({ visibilityProperty: true }); const nameOf = (e) => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || '').trim(); const tag = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/).join('.')}` : ''} "${nameOf(e).slice(0, 40)}"`;
  const BAD = /.{0,40}(\bundefined\b|\bNaN\b|\[object|Invalid Date|\bInfinity\b(?! (?:war|pool))|\$-|FREQ=|stopped working|could not work that out|couldn't be shown|no module called|nothing at this address|That tool isn't here|NOT NULL|CHECK constraint).{0,50}/; const WORDS = window.seymour ? /.{0,30}\b(prototype|real app|finished app)\b.{0,30}/i : /.{0,30}\b(prototype|real app|finished app|sample copy|sample data|made-up example|sample family)\b.{0,30}/i; /* the sample family says of its own facts that they are made up */
  /** What is wrong on the screen right now. */
  const check = (small) => {
    const out = []; const main = document.getElementById('main'); if (!main) return [`the page is gone: ${document.title}, ${document.body.innerText.slice(0, 150)}`]; const sheet = [...document.querySelectorAll('.sheet')].at(-1); const root = sheet ?? main; const w = root.innerText;
    for (const re of [BAD, WORDS, ...(/^#[lr]-/.test(location.hash) ? [] : [/.{0,40}\{\{(?! \}\}).{0,40}/])]) { const x = re.exec(w); if (x) out.push(`says: ${x[0].trim()}`); } if (!sheet && w.trim().length < 40) out.push(`nearly empty: ${w.trim()}`);
    const over = document.documentElement.scrollWidth - innerWidth; if (over > 1) out.push(`scrolls sideways by ${over}`);
    const rolls = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) return true; return false; }; const wide = [...root.querySelectorAll('*')].find((e) => seen(e) && e.getBoundingClientRect().right > innerWidth + 2 && e.getBoundingClientRect().width > 1 && !rolls(e)); if (wide) out.push(`sticks out to the right: ${tag(wide)}`);
    const press = [...root.querySelectorAll('button,a[href],[role=button],[role=switch],summary')].filter((e) => seen(e) && !e.closest('[aria-hidden=true]')); for (const e of press) if (!nameOf(e) && ![...e.querySelectorAll('img[alt]')].some((i) => i.alt)) out.push(`no name: ${e.outerHTML.slice(0, 90)}`);
    for (const e of root.querySelectorAll('input:not([type=hidden]),select,textarea')) if (seen(e) && !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')) out.push(`field without a label: ${e.outerHTML.slice(0, 90)}`);
    const smalls = new Map(); if (small) for (const e of [...press, ...root.querySelectorAll('input:not([type=hidden]),select,textarea')]) { if (!seen(e)) continue; let r = e.getBoundingClientRect(); if (e.matches('input') && e.closest('label')) r = e.closest('label').getBoundingClientRect(); if (r.width < 1 || (r.width >= 23.5 && r.height >= 23.5)) continue; const cs = getComputedStyle(e); if (cs.display === 'inline' && e.parentElement.innerText.trim().length > e.innerText.trim().length + 3) continue; /* a link in a sentence */ smalls.set(`${e.parentElement.tagName.toLowerCase()} in ${e.parentElement.closest('[class]')?.className ?? ''}, ${tag(e).split(' "')[0]}`, `${Math.round(r.width)}x${Math.round(r.height)} ${tag(e)}`); } for (const [k, v] of smalls) out.push(`small ${k}: ${v}`);
    const ids = new Map(); for (const e of document.querySelectorAll('[id]')) ids.set(e.id, (ids.get(e.id) ?? 0) + 1); for (const [i, n] of ids) if (n > 1) out.push(`id used ${n} times: ${i || document.querySelector('[id=""]').outerHTML.slice(0, 160)}`);
    let last = sheet ? 1 : 0; const hs = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(seen); for (const h of hs) { const n = Number(h.tagName[1]); if (n > last + 1) out.push(`heading skips to h${n}: ${h.innerText.slice(0, 40)}`); last = n; } if (!sheet && hs.filter((h) => h.tagName === 'H1').length !== 1) out.push(`${hs.filter((h) => h.tagName === 'H1').length} main headings`);
    return out;
  };
  /* Escape twice leaves a private page on purpose, so sheets close by their button. */ const shut = async () => { for (let i = 0; i < 5 && document.querySelector('.sheet'); i++) { ([...document.querySelectorAll('.sheet')].at(-1).querySelector('.shead [aria-label=Close]') ?? { click() { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })); } }).click(); await wait(15); } }; const go = async (h) => { if (location.hash !== `#${h}`) { location.hash = h; await wait(35); await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 20))); }); /* moving closes sheets a moment after the page is drawn */ } };
  const counts = { pressed: 0, forms: 0, folds: 0, filled: 0 };
  const SAFE = /^(save|add|make|keep|put|log|record|create|mark|set|write|start|turn|file it|remind|note|plan|use|show|pick|choose|find|look|check|work|try|next|another|new|roll|draw|shuffle|copy|open|see|get|change|edit|count|pause|done)\b/i; const NEVER = /delete|remove|erase|download|print|leave|lock|start my own|save (?:the |a |this |as )?(?:file|copy|picture|pdf|spreadsheet)|\.(?:csv|ics|txt|pdf|xlsx)\b|call |text \d|email |switch it off|everything out/i;
  /** Opens every folded part, twice for parts inside parts. */
  const unfold = async () => { for (let i = 0; i < 2; i++) { const l = [...document.querySelectorAll('#main .foldb[aria-expanded=false]')]; for (const x of l) { if (!x.isConnected) continue; x.click(); counts.folds++; } if (!l.length) break; await wait(30); } };
  /** Presses the buttons a tool offers, each one once, and looks after each. */
  const pressAll = async (h, most, small) => {
    const out = []; const done = new Set();
    for (let i = 0; i < most; i++) {
      const e = [...document.querySelectorAll('#main button')].find((x) => seen(x) && !x.disabled && !x.matches('.foldb,[aria-haspopup],[role=switch],[aria-pressed]') && !x.closest('.tabs,.gate') && !done.has(nameOf(x)) && (x.matches('.primary') || SAFE.test(nameOf(x))) && !NEVER.test(nameOf(x))); if (!e) break;
      const n = nameOf(e); done.add(n); e.click(); counts.pressed++; await wait(35); out.push(...check(small).map((x) => `[${n.slice(0, 30)}] ${x}`)); if (document.querySelector('.sheet')) await shut(); if (location.hash !== `#${h}`) await go(h);
    } return out;
  };
  /** Fills a tool's fields with something plain, then looks again. */
  const fill = async (small) => {
    const put = (e, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; const box = document.querySelector('#main .tool .tf'); if (!box) return [];
    for (const g of box.querySelectorAll('.pills')) { const l = [...g.querySelectorAll('button')]; (l.find((x) => x.getAttribute('aria-pressed') !== 'true') ?? l[0])?.click(); counts.filled++; } await wait(20);
    for (const e of box.querySelectorAll('select')) { const o = [...e.options].find((x) => x.value && x.value !== e.value); if (o) { put(e, o.value); counts.filled++; } }
    for (const e of box.querySelectorAll('input,textarea')) { if (e.value || e.getAttribute('role') === 'combobox' || e.disabled) continue; const v = { number: '7', date: '2026-10-02', time: '09:30', month: '2026-10', checkbox: null, file: null, color: null, range: null, search: null }[e.type]; if (v === null) continue; put(e, v ?? (e.inputMode === 'decimal' || e.inputMode === 'numeric' ? '7' : 'Willoughby')); counts.filled++; } await wait(40); return check(small).map((x) => `[filled in] ${x}`);
  };
  window.crawl = { go, check, shut, unfold, pressAll, fill, counts, wait };
};
const ONE = async ({ h, small }) => {
  const k = window.crawl; const a = window.seymour; if (a) { const far = Date.now() + 9e6; a.ui.opened = Object.fromEntries(Object.keys(a.mods).map((x) => [x, far])); a.store.opened = new Proxy({}, { get: () => far }); }
  await k.shut(); await k.go(h); const out = k.check(small); if (/^x-|^home/.test(h) || /^[mr]-/.test(h)) { await k.unfold(); out.push(...k.check(small)); }
  if (/^t-/.test(h)) { out.push(...await k.pressAll(h, 5, small)); out.push(...await k.fill(small)); out.push(...await k.pressAll(h, 4, small)); }
  if (/^r-/.test(h)) { const e = [...document.querySelectorAll('#main button')].find((x) => /^(Change|Edit)\b/.test((x.innerText || x.getAttribute('aria-label') || '').trim())); if (e) { e.click(); for (let i = 0; i < 20 && !document.querySelector('.sheet'); i++) await k.wait(40); if (!document.querySelector('.sheet')) out.push('Change opened no form'); else { k.counts.forms++; out.push(...k.check(small).map((x) => `[form] ${x}`)); const m = [...document.querySelectorAll('.sheet button')].find((x) => /^More (fields|about)/i.test(x.innerText.trim())); if (m) { m.click(); await k.wait(40); out.push(...k.check(small).map((x) => `[whole form] ${x}`)); } } await k.shut(); } }
  if (/^l-/.test(h)) { const e = [...document.querySelectorAll('#main button')].find((x) => /^Add\b/.test(x.innerText.trim()) && !x.disabled); if (e) { e.click(); await k.wait(40); if (document.querySelector('.sheet')) { k.counts.forms++; out.push(...k.check(small).map((x) => `[add] ${x}`)); } await k.shut(); } }
  return out;
};
await p.goto(`${HOME}logo.svg`); await p.evaluate(() => sessionStorage.setItem('seymour-sample', '1')); await p.goto(HOME); await p.waitForSelector('#main h1', { timeout: 60000 });
let list = await p.evaluate(async (own) => {
  const a = window.seymour; const l = ['home', ...['search', 'calendar', 'reminders', 'money', 'year', 'timeline', 'people', 'places', 'life', 'rules', 'letters', 'tools', 'files', 'tags', 'trash', 'history', 'modules', 'settings', 'themes', 'privacy', 'backup', 'import', 'inbox', 'gaps', 'emergency', 'details', 'sharing', 'ai', 'fields'].map((x) => `x-${x}`), ...[...new Set(Object.values(a.plan.mods).map((m) => m.group.toLowerCase()))].map((g) => `x-modules-${g}`)];
  for (const [c, m] of Object.entries(a.mods)) { if (c !== 'X') { l.push(`m-${c}`, ...(m.tabs ?? []).map((t) => `m-${c}--${t.id}`)); if (m.tools?.length) l.push(`m-${c}--tools`); } l.push(...(m.tools ?? []).map((t) => `t-${c}--${t.key}`)); }
  if (!own) for (const [n] of a.store.tables) { l.push(`l-${n}`); const r = a.store.all(n)[0]; if (r) l.push(`r-${n}-${r.ID}`); } return l;
}, fresh);
list = list.filter((h) => !only || new RegExp(only).test(h)).filter((_, i) => i % parts === part - 1);
if (fresh) {
  await p.evaluate(() => sessionStorage.clear()); const q = 'a dimension of sound'; await p.goto(`${HOME}logo.svg`); await p.goto(HOME); await p.fill('#pw', q); await p.fill('#pw2', q); await p.click('button.primary'); await p.check('#kept'); await p.click('#openit'); await p.waitForSelector('#wname', { timeout: 60000 }); await p.fill('#wname', 'Rod Serling'); await p.click('.sfoot button.primary');
  await p.fill('.sheet input >> nth=0', 'Binghamton'); await p.selectOption('.sheet select >> nth=0', 'state:US-NY'); await p.fill('.sheet input >> nth=1', '13901'); await p.click('.sfoot button.primary'); await p.waitForSelector('.sheet', { state: 'detached' });
}
errs = []; await p.evaluate(inside); let bad = 0; const kinds = {}; const found = new Map();
for (const h of list) {
  const k = /^x-|^home/.test(h) ? 'pages' : { m: 'tabs', t: 'tools', l: 'lists', r: 'records' }[h[0]]; kinds[k] = (kinds[k] ?? 0) + 1; let out;
  try { out = await Promise.race([p.evaluate(ONE, { h, small: true }), new Promise((_, no) => { setTimeout(() => no(new Error('took over 20 seconds')), 20000); })]); } catch (e) { out = [`stopped: ${e.message.split('\n')[0]}`]; }
  if (out.some((x) => /^stopped|the page is gone/.test(x))) { if (!(await p.locator('#main h1').count()) || out[0].startsWith('stopped')) { await p.goto(HOME); await p.waitForSelector('#main h1, #pw', { timeout: 60000 }); if (await p.locator('#pw').count()) { await p.fill('#pw', 'a dimension of sound'); await p.click('button.primary'); await p.waitForSelector('#main h1'); } await p.evaluate(inside); } }
  const seen = new Set(); for (const x of [...out, ...errs.splice(0)]) { const [, press = '', what] = /^(\[[^\]]*\] )?(.*)$/.exec(x.replace(/\s+/g, ' ').slice(0, 280)); if (!seen.has(what)) { seen.add(what); const same = what.replace(/^(small [^:]*):.*/, '$1'); const l = found.get(same) ?? found.set(same, { what, at: [] }).get(same); l.at.push(`${h} ${press}`.trim()); } } if (seen.size) bad++;
}
// The same thing on many addresses is one line.
for (const { what, at } of found.values()) console.log(`${at.length > 1 ? `${at.length}x ` : ''}${at.slice(0, 3).join('; ')} | ${what}`);
const n = await p.evaluate(() => window.crawl.counts).catch(() => ({})); console.log(`${bad ? 'LOOK' : 'ok'}  ${fresh ? 'new library' : 'sample family'}, ${phone ? 'phone' : 'computer'}, ${part}/${parts}: ${Object.entries(kinds).map(([k, v]) => `${v} ${k}`).join(', ')}; ${Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', ')}; ${bad} addresses to look at; ${Math.round((Date.now() - t0) / 1000)} s`);
await b.close(); close(); process.exit(bad ? 1 : 0);
