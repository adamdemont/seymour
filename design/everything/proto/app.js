// Seymour in-depth prototype. Everything on screen comes from the design specs (specs/*.js):
// groups, modules, tabs, columns, sample rows, tools, rules, See more resources and datasets.
// Records you add are kept in this browser only (localStorage). No outside calls are made.
(function () {
  'use strict';
  const SEY = window.SEY;
  const KEY = 'seymour-in-depth-2';
  const fresh = () => ({ theme: null, added: {}, rows: {}, trash: [], off: {}, view: {}, keys: {}, open: {}, notes: false, unlocked: false, dismissed: {}, done: {}, starter: null });
  let S; try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = fresh(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS['circle-dot']}</svg>`;
  const ext = (url, label, cls) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${cls || ''}">${label} ${ic('external-link', 'sm')}<span class="sr"> (opens in a new tab)</span></a>`;
  const today = new Date().toISOString().slice(0, 10);

  // ---------------------------------------------------------------- the design as lookups
  const GROUPS = SEY.groups.slice(); // framework.js orders them: Core first, then A to Z
  const MOD = {}; const TABS = [];
  for (const g of GROUPS) for (const m of g.modules) { MOD[g.id + '.' + m.id] = { g, m }; for (const t of m.tabs) TABS.push({ g, m, t, path: `${g.id}.${m.id}.${t.id}` }); }
  const findMod = (ref, g) => { const p = ref.split('.'); if (MOD[ref]) return MOD[ref]; if (p.length >= 2 && MOD[p[0] + '.' + p[1]]) return MOD[p[0] + '.' + p[1]]; if (g && MOD[g.id + '.' + p[0]]) return MOD[g.id + '.' + p[0]]; for (const k in MOD) if (k.endsWith('.' + p[0])) return MOD[k]; return null; };
  const findTab = (ref, g, m) => { const p = ref.split('.'); if (p.length === 3) return TABS.find((x) => x.path === ref); if (p.length === 2) { const mm = findMod(p[0], g); return mm && TABS.find((x) => x.m === mm.m && x.t.id === p[1]); } return m ? TABS.find((x) => x.m === m && x.t.id === ref) : null; };
  const rowsOf = (path) => { if (S.rows[path]) return S.rows[path]; const x = TABS.find((y) => y.path === path); return (x.t.rows || []).concat(S.added[path] || []); };
  const setRows = (path, rows) => { S.rows[path] = rows; delete S.added[path]; save(); };
  // ---------------------------------------------------------------- modules on and off (F-05, F-06, F-07)
  const SENS = SEY.sensitive || {};
  const isOn = (key) => { const mm = MOD[key]; if (!mm) return false; if (mm.g.core) return true; if (key in S.off) return !S.off[key]; return !SENS[key]; };
  const onMods = (g) => g.modules.filter((m) => isOn(g.id + '.' + m.id));
  const groupOn = (g) => onMods(g).length > 0;
  function applyStarter(id) {
    const st = (SEY.starters || []).find((x) => x.id === id); if (!st) return; S.off = {}; S.starter = id;
    for (const k in MOD) { const { g } = MOD[k]; if (g.core) continue; const on = st.all ? !SENS[k] : (st.groups || []).includes(g.id) || (st.modules || []).includes(k); if (SENS[k] && !on) continue; S.off[k] = !on; }
    save();
  }
  // ---------------------------------------------------------------- undo (one level, like the real app's Undo bar)
  let UNDO = null;
  const snapshot = (label, paths) => { UNDO = { label, rows: Object.fromEntries(paths.map((p) => [p, S.rows[p] ? JSON.stringify(S.rows[p]) : null])), added: Object.fromEntries(paths.map((p) => [p, S.added[p] ? JSON.stringify(S.added[p]) : null])), trash: JSON.stringify(S.trash), off: JSON.stringify(S.off) }; };
  function undo() { if (!UNDO) return; for (const [p, v] of Object.entries(UNDO.rows)) { if (v) S.rows[p] = JSON.parse(v); else delete S.rows[p]; } for (const [p, v] of Object.entries(UNDO.added)) { if (v) S.added[p] = JSON.parse(v); else delete S.added[p]; } S.trash = JSON.parse(UNDO.trash); S.off = JSON.parse(UNDO.off); const l = UNDO.label; UNDO = null; SEL.clear(); save(); render(); toast('Undone: ' + l); }
  // selection for bulk actions (not kept between visits)
  const SEL = new Set(); let SELPATH = '';
  const flags = (c) => (c[4] || '').split(' ').filter(Boolean);
  const hasF = (c, f) => flags(c).includes(f);
  const autoOf = (c) => { const f = flags(c).find((x) => x.startsWith('auto=')); return f ? f.slice(5).split(',') : []; };
  const usesData = {}; for (const g of GROUPS) for (const m of g.modules) for (const d of m.data || []) (usesData[d] ||= []).push(g.id + '.' + m.id);
  const secretsOf = (d) => (d.secret ? String(d.secret).split(/[ ,]+/).filter((s) => /^[A-Z0-9_]+$/.test(s)) : []);
  const dataStatus = (id) => {
    const d = SEY.D[id]; if (!d) return { label: 'Unknown', cls: '' };
    if (d.premium) return { label: 'Premium (optional)', cls: 'warn' };
    if (d.userKey) return { label: 'Your own token', cls: '' };
    const s = secretsOf(d); if (s.length) return s.every((k) => S.keys[k]) ? { label: 'Key added', cls: 'ok' } : { label: d.optional ? 'Optional key' : 'Needs a key', cls: d.optional ? '' : 'bad' };
    if (d.how === 'link' || d.access === 'link') return { label: 'Link', cls: '' };
    if (d.access === 'export') return { label: 'Your files', cls: 'ok' };
    return { label: 'Works now', cls: 'ok' };
  };
  const PROFILE = { PersonID: 'Jordan Ellis', ForPersonID: 'Jordan Ellis', AssignedPersonID: 'Jordan Ellis', FirstName: 'Jordan', LastName: 'Ellis', Email: 'jordan.ellis@example.com', LoginEmail: 'jordan.ellis@example.com', Phone: '(614) 555-0142', PlaceKey: 'Columbus, OH', LocalityID: 'Columbus, OH', TimeZone: 'America/New_York', CurrencyCode: 'USD' };
  const isDateName = (n) => /(^|[a-z])(Date|On|At)$/.test(n) || /^(When|AsOf)$/.test(n);

  // ---------------------------------------------------------------- value display
  const money = (v) => { const n = Number(String(v).replace(/[$,]/g, '')); return isFinite(n) && String(v).trim() !== '' ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : v; };
  function show(c, v) {
    if (v == null || v === '') return '';
    const type = c[1];
    if (hasF(c, 'priv') && !S.unlocked) return `<span class="muted">${ic('lock')} Locked</span>`;
    if (type === 'money') return esc(money(v));
    if (type === 'bool') return v === 'Yes' || v === true ? `${ic('check')} Yes` : esc(v);
    if (type === 'rating') return esc(v) + ' of 5';
    if (type === 'pct') return esc(v) + '%';
    if (type === 'url' && /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(v) && !/\s/.test(v)) return `<span class="link">${esc(v)}</span>`;
    return esc(v);
  }
  const titleOf = (t, r) => { for (let i = 0; i < t.cols.length; i++) if (r[i] && !(hasF(t.cols[i], 'priv') && !S.unlocked)) return r[i]; return '(no name)'; };
  const aAn = (w) => (/^[aeiou]/i.test(w) && !/^(uni|use|eu|one)/i.test(w) ? 'an ' : 'a ') + w;
  const thingName = (t) => { const n = t.name.toLowerCase(); const map = { people: 'person', entries: 'entry', 'free stuff': 'freebie', supplies: 'supply' }; if (map[n]) return map[n]; return n.replace(/ies$/, 'y').replace(/(ch|sh|x)es$/, '$1').replace(/s$/, ''); };

  // ---------------------------------------------------------------- shell
  let Q = ''; let LASTCUR = '#today';
  const route = () => { const h = location.hash.replace(/^#/, ''); const parts = h.split('--').filter(Boolean); if (parts[0] === 'today') parts.shift(); const q = new URLSearchParams(); if (parts[0] === 'search') q.set('q', Q); if (parts[0] === 'help' && parts[1]) q.set('kind', parts[1]); return { parts, q }; };
  function nav(cur) {
    const link = (href, icon, label, extra) => `<a href="${href}" ${cur === href ? 'aria-current="page"' : ''} ${extra || ''}>${ic(icon)}<span>${esc(label)}</span></a>`;
    let h = `<a class="brand" href="#today">${'<img src="mark.svg" alt="">'}<span>Seymour</span></a><nav class="nav" aria-label="Main">`;
    h += link('#today', 'house', 'Today') + link('#search', 'search', 'Search');
    for (const g of GROUPS) {
      if (!groupOn(g)) continue;
      if (g.core) h += '<div class="lbl">Core</div>'; else if (GROUPS.find((x) => !x.core && groupOn(x)) === g) h += '<div class="lbl">Life areas</div>';
      const open = S.open[g.id] || (cur || '').startsWith('#g--' + g.id) || (cur || '').startsWith('#m--' + g.id + '--');
      h += `<div class="${open ? 'open' : ''}"><button class="grp" data-act="toggle" data-arg="${g.id}" aria-expanded="${open}">${ic(g.icon)}<span>${esc(g.name)}</span>${ic('chevron-right', 'chev')}</button>`;
      if (open) { h += link('#g--' + g.id, 'layout-grid', 'Overview', 'class="sub"'); for (const m of onMods(g)) h += link(`#m--${g.id}--${m.id}`, m.icon, m.name, 'class="sub"'); }
      h += '</div>';
    }
    h += '<div class="sep"></div>' + link('#modules', 'toggle-right', 'Modules') + link('#trash', 'trash-2', 'Trash' + (S.trash.length ? ` (${S.trash.length})` : '')) + link('#help', 'hand-heart', 'Free help') + link('#connections', 'plug', 'Connections');
    h += '<div class="sep"></div>' + link('#coverage', 'list-checks', 'Life checklist') + link('#decisions', 'badge-check', 'Decisions') + link('#design', 'lightbulb', 'How it was designed');
    h += `<div class="sep"></div><button data-act="theme">${ic(theme() === 'night' ? 'sun' : 'moon')}<span>${theme() === 'night' ? 'Light' : 'Dark'} look</span></button>`;
    h += `<button data-act="notes" aria-pressed="${S.notes}">${ic('lightbulb')}<span>${S.notes ? 'Hide' : 'Show'} design notes</span></button>`;
    h += `<button data-act="reset">${ic('trash-2')}<span>Reset sample data</span></button></nav>`;
    return h;
  }
  const theme = () => S.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'daylight');
  function frame(cur, body, title) {
    document.documentElement.setAttribute('data-theme', theme());
    document.title = (title ? title + ' · ' : '') + 'Seymour prototype';
    $('#root').innerHTML = `<div class="app"><aside class="side" id="side">${nav(cur)}</aside><div class="main">
      <header class="top"><button class="ib phone-only" data-act="menu" aria-label="Menu">${ic('menu')}</button>
        <form class="search" role="search" data-form="search">${ic('search')}<label class="sr" for="q">Search everything</label><input id="q" name="q" placeholder="Search everything" value="${esc(route().q.get('q') || '')}"></form>
        <span class="sp"></span>
        <button class="ib" data-act="lock" aria-label="${S.unlocked ? 'Lock private details' : 'Unlock private details'}" title="${S.unlocked ? 'Lock private details' : 'Unlock private details (app lock)'}">${ic(S.unlocked ? 'key-round' : 'lock')}</button>
      </header>
      <main class="page" id="main">${body}</main></div></div>
      <nav class="bottom" aria-label="Quick">
        <a href="#today" ${cur === '#today' ? 'aria-current="page"' : ''}>${ic('house')}Today</a>
        <a href="#search" ${cur === '#search' ? 'aria-current="page"' : ''}>${ic('search')}Search</a>
        <button data-act="quickadd">${ic('plus')}Add</button>
        <a href="#m--core--inbox" ${cur === '#m--core--inbox' ? 'aria-current="page"' : ''}>${ic('inbox')}Inbox</a>
        <button data-act="menu">${ic('menu')}Menu</button>
      </nav><div id="layer"></div>`;
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- views of a tab
  function cell(t, r, i) { return show(t.cols[i], r[i]); }
  const listCols = (t) => { const idx = t.cols.map((c, i) => (hasF(c, 'list') ? i : -1)).filter((i) => i >= 0); return idx.length ? idx : t.cols.map((c, i) => i).slice(0, 5); };
  const dateCol = (t) => t.cols.findIndex((c) => /^(date|datetime|month|year)$/.test(c[1]));
  function cardHtml(x, r, i, skip) {
    const t = x.t; const first = skip === 0 ? 1 : 0; const li = listCols(t).filter((k) => k !== first && k !== skip).slice(0, 4);
    return `<button class="card" data-rec="${x.path}|${i}"><div class="t">${esc(r[first] || titleOf(t, r))}</div>${li.map((k) => (r[k] ? `<div class="kv"><b>${esc(t.cols[k][2])}:</b> ${cell(t, r, k)}</div>` : '')).join('')}</button>`;
  }
  const viewName = (v) => (v.startsWith('board:') ? 'Board' : { cards: 'Cards', form: 'Cards', timeline: 'Timeline', calendar: 'Calendar' }[v] || 'List');
  function tabView(x) {
    const t = x.t; const path = x.path; const rows = rowsOf(path);
    if (SELPATH !== path) { SEL.clear(); SELPATH = path; }
    if (!rows.length) return `<div class="empty">${esc(t.empty || 'Nothing here yet.')}<br><br><button class="btn pri" data-act="add" data-arg="${path}">${ic('plus')}Add ${esc(aAn(thingName(t)))}</button></div>`;
    const def = t.view || 'table'; const view = S.view[path] || def;
    let h = '<div class="tbar">';
    if (def !== 'table') h += `<div class="seg" role="group" aria-label="Show as"><button class="btn sm ${view === 'table' ? 'on' : 'ghost'}" aria-pressed="${view === 'table'}" data-act="view" data-arg="${path}|table">${ic('list')}List</button><button class="btn sm ${view !== 'table' ? 'on' : 'ghost'}" aria-pressed="${view !== 'table'}" data-act="view" data-arg="${path}|${def}">${ic(def.startsWith('board') ? 'columns-3' : def === 'timeline' || def === 'calendar' ? 'calendar-days' : 'layout-grid')}${viewName(def)}</button></div>`;
    h += `<span class="muted small">${rows.length} ${rows.length === 1 ? 'record' : 'records'}</span><span class="sp"></span>${view === 'table' ? `<button class="btn sm ghost phone-only" data-act="selallbtn" data-arg="${path}">${ic('square-check-big')}Select all</button>` : ''}<button class="btn sm ghost" data-act="dupes" data-arg="${path}">${ic('merge')}Find duplicates</button><button class="btn sm ghost" data-act="export" data-arg="${path}">${ic('download')}Export</button></div>`;
    if (SEL.size) h += `<div class="selbar" role="region" aria-label="Selected records"><b>${SEL.size} selected</b><button class="btn sm" data-act="bulkedit" data-arg="${path}">${ic('pencil')}Edit a field</button>${SEL.size >= 2 ? `<button class="btn sm" data-act="merge" data-arg="${path}">${ic('merge')}Merge</button>` : ''}<button class="btn sm" data-act="export" data-arg="${path}|sel">${ic('download')}Export</button><button class="btn sm danger" data-act="bulkdel" data-arg="${path}">${ic('trash-2')}Delete</button><button class="btn sm ghost" data-act="selclear">Clear</button></div>`;
    if (view === 'cards' || view === 'form') return h + `<div class="grid">${rows.map((r, i) => cardHtml(x, r, i)).join('')}</div>`;
    if (view.startsWith('board:')) {
      const ci = t.cols.findIndex((c) => c[0] === view.slice(6)); const vals = ci >= 0 && t.cols[ci][1].startsWith('pick:') ? t.cols[ci][1].slice(5).split('|') : [];
      const seen = [...new Set(vals.concat(rows.map((r) => r[ci] || '(none)')))].filter((v) => rows.some((r) => (r[ci] || '(none)') === v));
      return h + `<div class="board">${seen.map((v) => `<div class="colm"><h4>${esc(v)}</h4>${rows.map((r, i) => ((r[ci] || '(none)') === v ? cardHtml(x, r, i, ci) + (vals.length ? `<label class="small move"><span class="sr">Move ${esc(titleOf(t, r))} to</span><select data-move="${path}|${i}|${ci}">${vals.map((o) => `<option ${o === r[ci] ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>` : '') : '')).join('')}</div>`).join('')}</div>`;
    }
    if (view === 'timeline' || view === 'calendar') {
      const di = dateCol(t); const order = rows.map((r, i) => [r, i]).sort((a, b) => String(view === 'calendar' ? a[0][di] : b[0][di]).localeCompare(String(view === 'calendar' ? b[0][di] : a[0][di])));
      return h + `<div class="tl">${order.map(([r, i]) => `<div><div class="when">${esc(di >= 0 ? r[di] || 'No date' : '')}</div>${cardHtml(x, r, i)}</div>`).join('')}</div>`;
    }
    const li = listCols(t); const all = rows.length && rows.every((r, i) => SEL.has(i));
    return h + `<div class="tbl-wrap cardify"><table><thead><tr><th scope="col" class="ck"><input type="checkbox" id="selall" data-selall="${path}" ${all ? 'checked' : ''} aria-label="Select all ${rows.length}"></th>${li.map((k) => `<th scope="col">${esc(t.cols[k][2])}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr data-rec="${path}|${i}" tabindex="0" ${SEL.has(i) ? 'class="picked"' : ''}><td class="ck" data-l="Select"><input type="checkbox" id="sel${i}" data-sel="${i}" ${SEL.has(i) ? 'checked' : ''} aria-label="Select ${esc(titleOf(t, r))}"></td>${li.map((k) => `<td data-l="${esc(t.cols[k][2])}">${cell(t, r, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // ---------------------------------------------------------------- pages
  function pageToday() {
    const A = SEY.app; let h = `<h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, Jordan</h1><p class="lead">Today pulls the few things that matter from every part of Seymour. Every card says where it came from. (Sample person: Jordan Ellis, made up.)</p>`;
    h += `<div class="crisis">${ic('life-buoy', 'lg')}<div><b>988 Suicide and Crisis Lifeline:</b> call or text 988, any time. Veterans press 1. ${ext('https://988lifeline.org/', 'More')}</div></div>`;
    h += `<h2>Your day</h2><div class="today">${A.today.cards.filter((c) => c.name !== 'Crisis line').map((c) => { const mm = findMod(c.from.split(',')[0].trim()); const href = mm ? `#m--${mm.g.id}--${mm.m.id}` : `#g--${c.from.split(/[ ,.]/)[0]}`; return `<a class="card" href="${href}"><div class="t">${esc(c.name)}</div><div class="ex">${esc(c.example)}</div><div class="kv muted small">From ${esc(c.from.split(',').map((f) => { const x = findMod(f.trim()); return x ? x.g.name + ' > ' + x.m.name : (GROUPS.find((g) => g.id === f.trim()) || {}).name || f.trim(); }).join(', '))}</div></a>`; }).join('')}</div>`;
    const sugg = []; for (const g of GROUPS) (g.rules || []).slice(0, 2).forEach((r, i) => sugg.push({ id: g.id + i, g, r }));
    const open = sugg.filter((s) => !S.dismissed[s.id]).slice(0, 6);
    h += `<h2>Suggested by Seymour</h2><p class="muted small">From each group's rules. Accept adds a task; nothing happens on its own.</p><div class="panel"><ul class="list">${open.map((s) => `<li><div><b>${esc(s.r.when)}</b></div><div class="muted small">${esc(s.r.then.join('; '))} · ${esc(s.g.name)}</div><div style="margin-top:6px;display:flex;gap:8px"><button class="btn sm pri" data-act="accept" data-arg="${s.id}">${ic('check')}${S.done[s.id] ? 'Task added' : 'Accept'}</button><button class="btn sm ghost" data-act="dismiss" data-arg="${s.id}">Dismiss</button></div></li>`).join('') || '<li class="muted">All caught up.</li>'}</ul></div>`;
    if (!S.starter) h += `<div class="panel"><h3>${ic('toggle-right')}Pick what Seymour shows</h3><p class="small muted">Start with a set; switch any module on or off later in Modules. Turning one off hides it and never deletes anything.</p><div class="chips">${(SEY.starters || []).map((st) => `<button class="chip" data-act="starter" data-arg="${st.id}" title="${esc(st.about)}">${esc(st.name)}</button>`).join('')}</div></div>`;
    h += `<h2>Your areas</h2><div class="grid">${GROUPS.filter(groupOn).map((g) => `<a class="card mcard" href="#g--${g.id}"><div class="t"><span class="ic">${ic(g.icon)}</span>${esc(g.name)}</div><div class="kv">${esc(g.pitch)}</div><div class="kv muted small">${onMods(g).length} of ${g.modules.length} modules on</div></a>`).join('')}</div><p class="small"><a href="#modules">${ic('toggle-right')} Turn modules on or off</a></p>`;
    return h;
  }
  function pageGroup(gid) {
    const g = GROUPS.find((x) => x.id === gid); if (!g) return notFound();
    let h = `<div class="crumb"><a href="#today">Today</a> / ${esc(g.name)}</div><div class="head"><div class="grow"><h1>${ic(g.icon, 'lg')} ${esc(g.name)}</h1><p class="lead">${esc(g.pitch)}</p></div></div>`;
    const offs = g.modules.filter((m) => !isOn(g.id + '.' + m.id));
    h += `<div class="grid">${onMods(g).map((m) => `<a class="card mcard" href="#m--${g.id}--${m.id}"><div class="t"><span class="ic">${ic(m.icon)}</span>${esc(m.name)}</div><div class="kv">${esc(m.pitch)}</div><div class="kv muted small">${m.tabs.length} tabs · ${(m.tools || []).length} tools · ${(m.data || []).length} data sources</div></a>`).join('')}</div>`;
    if (offs.length) h += `<div class="panel"><h3>${ic('toggle-right')}Turned off here</h3><ul class="list">${offs.map((m) => `<li><b>${esc(m.name)}</b>${SENS[g.id + '.' + m.id] ? ' <span class="badge">' + ic('lock') + ' Sensitive</span>' : ''}<div class="muted small">${esc(m.pitch)}</div><button class="btn sm" data-act="turnon" data-arg="${g.id}.${m.id}">Turn on ${esc(m.name)}</button></li>`).join('')}</ul></div>`;
    h += `<h2>What Seymour does on its own here</h2><div class="panel"><ul class="list">${(g.rules || []).map((r) => `<li><b>When</b> ${esc(r.when)}: ${esc(r.then.join('; '))}<div class="muted small">Shows in ${r.to.map((x) => { const mm = findMod(x, g); return mm ? `<a href="#m--${mm.g.id}--${mm.m.id}">${esc(mm.g.name)} &gt; ${esc(mm.m.name)}</a>` : esc(x); }).join(', ')}</div></li>`).join('')}</ul></div>`;
    h += `<h2>Who designed it</h2><p class="muted">The experts Adam named for ${esc(g.name)}, plus expert developers. What each insisted on, and what changed because of it.</p><div class="panel"><ul class="list team">${g.team.map((e) => `<li><div class="who">${esc(e.who)}</div><ul>${e.says.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>${(e.changed || []).length ? `<div class="small" style="margin-top:4px"><b>Changed:</b> ${esc(e.changed.join(' '))}</div>` : ''}</li>`).join('')}</ul></div>`;
    return h;
  }
  function pageModule(gid, mid, tid) {
    const mm = MOD[gid + '.' + mid]; if (!mm) return notFound(); const { g, m } = mm;
    if (!isOn(gid + '.' + mid)) return `<div class="crumb"><a href="#today">Today</a> / <a href="#g--${g.id}">${esc(g.name)}</a> / ${esc(m.name)}</div><h1>${ic(m.icon, 'lg')} ${esc(m.name)}</h1><p class="lead">${esc(m.pitch)}</p><div class="panel"><p>${esc(m.name)} is turned off. Nothing in it was deleted.${SENS[gid + '.' + mid] ? ' It is a sensitive module: off until you turn it on, with its own lock' + (SENS[gid + '.' + mid] === 'device' ? ', and kept on this device only' : '') + '.' : ''}</p><button class="btn pri" data-act="turnon" data-arg="${gid}.${mid}">${ic('toggle-right')}Turn on ${esc(m.name)}</button></div>`;
    const t = m.tabs.find((x) => x.id === tid) || m.tabs[0]; const x = TABS.find((y) => y.m === m && y.t === t);
    let h = `<div class="crumb"><a href="#today">Today</a> / <a href="#g--${g.id}">${esc(g.name)}</a> / ${esc(m.name)}</div>`;
    h += `<div class="head"><div class="grow"><h1>${ic(m.icon, 'lg')} ${esc(m.name)}</h1><p class="lead">${esc(m.pitch)}</p></div><div class="acts"><button class="btn pri" data-act="add" data-arg="${x.path}">${ic('plus')}Add ${esc(aAn(thingName(t)))}</button></div></div>`;
    h += `<nav class="tabs" aria-label="${esc(m.name)} tabs">${m.tabs.map((y) => `<a href="#m--${g.id}--${m.id}--${y.id}" ${y === t ? 'aria-current="page"' : ''}>${esc(y.name)}</a>`).join('')}</nav>`;
    h += `<div class="layout"><div><p class="muted" style="margin-top:0">${esc(t.about || '')}</p>`;
    if (t.lensOf) { const lx = TABS.find((y) => y.path === t.lensOf); if (lx) h += `<div class="note small" style="margin-bottom:12px">${ic('link')} This tab is a view of <a href="#m--${lx.g.id}--${lx.m.id}--${lx.t.id}">${esc(lx.g.name)} &gt; ${esc(lx.m.name)} &gt; ${esc(lx.t.name)}</a>: one list, kept in one place, shown here too.</div>`; }
    if (t.goalLink) h += `<div class="note small" style="margin-bottom:12px">${ic('target')} Each of these can link to a goal in <a href="#m--personal--goals">Personal &gt; Goals</a>, which tracks progress across Seymour.</div>`;
    if (SENS[gid + '.' + mid] === 'device') h += `<div class="note small" style="margin-bottom:12px">${ic('lock')} Kept on this device only. It is not synced or backed up unless you turn that on for this module.</div>`;
    if (S.notes) h += `<div class="note small" style="margin-bottom:12px">${ic('database')} Table <b>${esc(t.table)}</b> (${t.from === 'commons' ? 'from commons' : t.from === 'view' ? 'a view built from other tables' : 'new: a gap for commons'})${t.filter ? ` · ${esc(t.filter)}` : ''} · ${t.cols.length} columns${t.cols.some((c) => hasF(c, 'new')) ? ` · new columns: ${t.cols.filter((c) => hasF(c, 'new')).map((c) => esc(c[0])).join(', ')}` : ''}</div>`;
    h += tabView(x) + '</div><div>';
    h += `<section class="panel"><h3>${ic('wrench')}Tools</h3><ul class="list">${(m.tools || []).map((tl) => `<li><button class="card" style="border:0;padding:0;background:none" data-act="tool" data-arg="${g.id}.${m.id}.${tl.id}"><div class="t">${esc(tl.name)} ${statusBadge(tl.status)}</div><div class="kv">${esc(tl.about)}</div></button></li>`).join('')}</ul></section>`;
    if ((m.see || []).length) h += `<section class="panel"><h3>${ic('hand-heart')}Free help</h3><ul class="list">${m.see.map((id) => { const p = SEY.P[id]; return p ? `<li>${ext(p.url, esc(p.name))}<div class="muted small">${esc(p.why || '')}</div></li>` : ''; }).join('')}</ul></section>`;
    if ((m.data || []).length) h += `<section class="panel"><h3>${ic('database')}Data it uses</h3><ul class="list">${m.data.map((id) => { const d = SEY.D[id]; const st = dataStatus(id); return d ? `<li>${esc(d.name)} <span class="badge ${st.cls}">${esc(st.label)}</span><div class="muted small">${esc(d.by || '')}${d.cost ? ' · ' + esc(d.cost) : ''}</div></li>` : ''; }).join('')}</ul><a class="small" href="#connections">Manage connections</a></section>`;
    if ((m.links || []).length) h += `<section class="panel"><h3>${ic('link')}Connected to</h3><div class="chips">${m.links.map((l) => { const t2 = findMod(l.to, g); if (!t2) return ''; const k2 = t2.g.id + '.' + t2.m.id; return isOn(k2) ? `<a class="chip" href="#m--${t2.g.id}--${t2.m.id}" title="${esc(l.how)}">${ic(t2.m.icon)}${esc(t2.m.name)}</a>` : `<button class="chip off" data-act="turnon" data-arg="${k2}" title="${esc(l.how)}">${ic('toggle-right')}Turn on ${esc(t2.m.name)}</button>`; }).join('')}</div><ul class="list small" style="margin-top:8px">${m.links.map((l) => { const t2 = findMod(l.to, g); return t2 ? `<li><b>${esc(t2.m.name)}:</b> ${esc(l.how)}</li>` : ''; }).join('')}</ul></section>`;
    if (S.notes && ((m.premium || []).length || (m.income || []).length)) h += `<section class="panel"><h3>${ic('sparkles')}Premium and income ideas</h3><ul class="list small">${(m.premium || []).map((p) => `<li>Premium: ${esc(p)}</li>`).join('')}${(m.income || []).map((p) => `<li>Income: ${esc(p)}</li>`).join('')}</ul></section>`;
    return h + '</div></div>';
  }
  const statusBadge = (s) => ({ works: '<span class="badge ok">Works</span>', key: '<span class="badge warn">Needs a key</span>', premium: '<span class="badge warn">Premium</span>', later: '<span class="badge">Later</span>' }[s] || '');
  function pageConnections() {
    const secrets = {}; const groups = { now: [], own: [], premium: [], link: [], action: [] };
    for (const [id, d] of Object.entries(SEY.D)) {
      if (d.partOf) continue; const s = secretsOf(d);
      if (d.premium) groups.premium.push(id); else if (d.userKey) groups.own.push(id); else if (s.length) s.forEach((k) => (secrets[k] ||= []).push(id));
      else if (d.how === 'link' || d.access === 'link') groups.link.push(id); else groups.now.push(id);
      if (d.how === 'action' || d.how === 'bundle' || d.access === 'bundle') groups.action.push(id);
    }
    const shared = { CAREERONESTOP_USER_ID: 'CAREERONESTOP_TOKEN', USAJOBS_EMAIL: 'USAJOBS_API_KEY', ADZUNA_APP_ID: 'ADZUNA_APP_KEY', PODCASTINDEX_KEY: 'PODCASTINDEX_SECRET', KROGER_CLIENT_ID: 'KROGER_CLIENT_SECRET' };
    const keyNames = Object.keys(secrets).sort(); const need = keyNames.filter((k) => !secrets[k].every((id) => SEY.D[id].optional));
    const added = keyNames.filter((k) => S.keys[k]).length;
    const where = (id) => (usesData[id] || []).map((p) => { const mm = MOD[p]; return mm ? `<a href="#m--${mm.g.id}--${mm.m.id}">${esc(mm.m.name)}</a>` : ''; }).join(', ');
    let h = `<h1>${ic('plug', 'lg')} Connections</h1><p class="lead">${esc(SEY.app.connections.about)}</p>`;
    h += `<div class="stats"><div class="stat"><b>${groups.now.length}</b>work now, no key</div><div class="stat"><b>${keyNames.length}</b>keys (${need.length} needed, rest optional)</div><div class="stat"><b>${added}</b>keys marked added</div><div class="stat"><b>${groups.action.length}</b>built into files by GitHub Actions</div><div class="stat"><b>${groups.premium.length}</b>Premium (paid, optional)</div></div>`;
    h += `<div class="note warn small">${ic('info')} In the real app, Adam adds each key once as a Cloudflare Worker secret (wrangler secret put NAME). The browser never sees a key. Here, tick "Added" to see how the app changes.</div>`;
    h += `<h2>Keys to sign up for</h2><div class="tbl-wrap cardify"><table><thead><tr><th>Secret name</th><th>Used for</th><th>Cost</th><th>Where in Seymour</th><th>Status</th></tr></thead><tbody>${keyNames.map((k) => { const ids = secrets[k]; const d = SEY.D[ids[0]]; const opt = ids.every((id) => SEY.D[id].optional); return `<tr><td data-l="Secret"><code>${esc(k)}</code>${opt ? ' <span class="badge">Optional</span>' : ''}</td><td data-l="Used for">${ids.map((id) => esc(SEY.D[id].name)).join('; ')}<div class="small">${ext(d.url, 'Sign up or docs')}</div></td><td data-l="Cost">${esc(d.cost || '')}</td><td data-l="Where">${[...new Set(ids.flatMap((id) => (usesData[id] || [])))].map((p) => { const mm = MOD[p]; return mm ? `<a href="#m--${mm.g.id}--${mm.m.id}">${esc(mm.m.name)}</a>` : ''; }).join(', ')}</td><td data-l="Status"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-key="${esc(k)}" ${S.keys[k] ? 'checked' : ''}> Added</label></td></tr>`; }).join('')}</tbody></table></div>`;
    const sec = (title, ids, about) => `<h2>${title} (${ids.length})</h2><p class="muted">${about}</p><div class="tbl-wrap cardify"><table><thead><tr><th>Source</th><th>How</th><th>License</th><th>Where</th></tr></thead><tbody>${ids.map((id) => { const d = SEY.D[id]; return `<tr><td data-l="Source">${ext(d.url, esc(d.name))}<div class="muted small">${esc(d.by || '')}</div></td><td data-l="How">${esc({ device: 'On your device', relay: 'Seymour relay (cached)', action: 'GitHub Action builds a file', bundle: 'Bundled file', link: 'Link' }[d.how] || d.how || '')}${d.refresh ? '<div class="muted small">' + esc(d.refresh) + '</div>' : ''}</td><td data-l="License">${esc(d.license || '')}${d.use ? `<div><span class="badge${d.use === 'nc' || d.use === 'check' ? ' warn' : ''}">${esc((SEY.licenseClasses || {})[d.use] || d.use)}</span></div>` : ''}${d.useNote ? `<div class="muted small">${esc(d.useNote)}</div>` : ''}</td><td data-l="Where">${where(id)}</td></tr>`; }).join('')}</tbody></table></div>`;
    h += sec('Work now, no key', groups.now, 'Free sources Seymour can use today, on the device, through the relay, or as files rebuilt by a scheduled GitHub Action.');
    h += sec('Your own token (optional)', groups.own, 'Each person connects their own account; the token stays encrypted on their device.');
    h += sec('Premium (paid, optional)', groups.premium, 'Only if Adam turns Premium on. Nothing here is needed for the free app.');
    h += sec('Links', groups.link, 'Seymour opens these sites in a new tab with your search filled in.');
    return h;
  }
  function pageHelp(q) {
    const kinds = [...new Set(Object.values(SEY.P).map((p) => p.kind))].sort(); const k = q.get('kind') || '';
    const list = Object.entries(SEY.P).filter(([, p]) => !k || p.kind === k).sort((a, b) => a[1].name.localeCompare(b[1].name));
    return `<h1>${ic('hand-heart', 'lg')} Free help</h1><p class="lead">${Object.keys(SEY.P).length} free programs, hotlines, guides and tools that Seymour suggests in See more, matched to what you're doing.</p><div class="filters"><a class="chip" href="#help">All</a>${kinds.map((x) => `<a class="chip" href="#help--${x}" ${k === x ? 'aria-current="true"' : ''}>${esc(x)}</a>`).join('')}</div><div class="grid">${list.map(([, p]) => `<div class="card"><div class="t">${ext(p.url, esc(p.name))}</div><div class="kv">${esc(p.why || '')}</div><div class="kv muted small">${esc(p.who || '')} · ${esc(p.kind)}</div></div>`).join('')}</div>`;
  }
  function pageDesign() {
    const A = SEY.app; let cols = 0, tabs = 0, tools = 0, rules = 0, experts = 0; const newT = new Set(); const newC = {};
    for (const g of GROUPS) { rules += (g.rules || []).length; experts += g.team.length; for (const m of g.modules) { tools += (m.tools || []).length; for (const t of m.tabs) { tabs++; cols += t.cols.length; if (t.from === 'new') newT.add(t.table); t.cols.forEach((c) => { if (hasF(c, 'new')) (newC[t.table] ||= new Set()).add(c[0]); }); } } }
    let h = `<h1>${ic('lightbulb', 'lg')} How Seymour was designed</h1><p class="lead">One group at a time, A to Z, then module by module, table by table and column by column, by the team of experts Adam named for each group plus expert developers. Then a developer pass tied it all together.</p>`;
    h += `<div class="stats"><div class="stat"><b>${GROUPS.length}</b>groups</div><div class="stat"><b>${Object.keys(MOD).length}</b>modules</div><div class="stat"><b>${tabs}</b>tabs</div><div class="stat"><b>${cols.toLocaleString()}</b>columns</div><div class="stat"><b>${tools}</b>tools</div><div class="stat"><b>${rules}</b>rules</div><div class="stat"><b>${Object.keys(SEY.D).length}</b>data sources</div><div class="stat"><b>${Object.keys(SEY.P).length}</b>free programs</div><div class="stat"><b>${experts + SEY.team.length}</b>expert findings</div></div>`;
    const sect = (title, items) => `<h2>${title}</h2><div class="panel"><ul class="list">${items.map((x) => `<li>${typeof x === 'string' ? esc(x) : `<b>${esc(x.name)}:</b> ${esc(x.about || x.fills || '')}${x.from ? ` <span class="muted small">(${esc(x.from)})</span>` : ''}`}</li>`).join('')}</ul></div>`;
    h += sect('The spine: what ties every module together', A.spine);
    h += sect('See more on every record', A.seeMore.sections);
    h += `<h2>Forms fill themselves</h2><p class="muted">${esc(A.autofill.about)}</p>` + `<div class="panel"><ul class="list">${A.autofill.sources.map((s) => `<li><b>${esc(s.from)}</b><div class="small">${esc(s.fills)}</div></li>`).join('')}</ul></div>`;
    h += sect('Security and privacy', A.security) + sect('Costs', A.costs) + sect('Accessibility', A.accessibility);
    h += sect('Experts on every group', SEY.team.map((e) => ({ name: e.who, about: e.says.join(' ') })));
    h += `<h2>What commons doesn't have yet</h2><p class="muted">${newT.size} new tables and new columns on ${Object.keys(newC).length} commons tables. These go to commons only after Adam approves this design.</p><div class="panel"><ul class="list small"><li><b>New tables:</b> ${[...newT].sort().map(esc).join(', ')}</li>${Object.entries(newC).map(([k, v]) => `<li><b>${esc(k)}:</b> ${[...v].map(esc).join(', ')}</li>`).join('')}</ul></div>`;
    return h;
  }
  function pageSearch(q) {
    const term = (q.get('q') || '').trim().toLowerCase(); let h = `<h1>${ic('search', 'lg')} Search</h1>`;
    h += `<form class="search" data-form="search" style="display:flex;gap:8px;margin-bottom:16px"><label class="sr" for="q2">Search everything</label><input class="input" id="q2" name="q" value="${esc(q.get('q') || '')}" placeholder="Try Biscuit, Security+, recall, 988"><button class="btn pri">Search</button></form>`;
    if (!term) return h + '<p class="muted">Searches every module, record, tool, data source and free program, on this device.</p>';
    const hits = { Modules: [], Records: [], Tools: [], 'Free help': [], 'Data sources': [] };
    for (const k in MOD) { const { g, m } = MOD[k]; if (!isOn(k)) continue; if ((m.name + ' ' + m.pitch).toLowerCase().includes(term)) hits.Modules.push(`<a href="#m--${g.id}--${m.id}">${esc(g.name)} &gt; ${esc(m.name)}</a>`); for (const tl of m.tools || []) if ((tl.name + ' ' + tl.about).toLowerCase().includes(term)) hits.Tools.push(`<button class="chip" data-act="tool" data-arg="${g.id}.${m.id}.${tl.id}">${esc(tl.name)}</button> <span class="muted small">${esc(m.name)}</span>`); }
    for (const x of TABS) if (isOn(x.g.id + '.' + x.m.id)) rowsOf(x.path).forEach((r, i) => { if (r.some((v, k) => !(hasF(x.t.cols[k], 'priv') && !S.unlocked) && String(v).toLowerCase().includes(term))) hits.Records.push(`<button class="chip" data-rec="${x.path}|${i}">${esc(titleOf(x.t, r))}</button> <span class="muted small">${esc(x.m.name)} &gt; ${esc(x.t.name)}</span>`); });
    for (const p of Object.values(SEY.P)) if ((p.name + ' ' + (p.why || '')).toLowerCase().includes(term)) hits['Free help'].push(ext(p.url, esc(p.name)));
    for (const d of Object.values(SEY.D)) if ((d.name + ' ' + (d.by || '')).toLowerCase().includes(term)) hits['Data sources'].push(esc(d.name));
    const total = Object.values(hits).reduce((a, b) => a + b.length, 0);
    h += `<p class="muted">${total} results for “${esc(q.get('q'))}”.</p>`;
    for (const [k, v] of Object.entries(hits)) if (v.length) h += `<h2>${k} (${v.length})</h2><div class="panel"><ul class="list">${v.slice(0, 60).map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
    return h;
  }
  function pageModules() {
    let h = `<h1>${ic('toggle-right', 'lg')} Modules</h1><p class="lead">Switch any module on or off. Off hides it and never deletes anything; links to it offer to turn it back on. Core is always on.</p>`;
    h += `<h2>Start from a set</h2><div class="grid">${(SEY.starters || []).map((st) => `<button class="card ${S.starter === st.id ? 'picked' : ''}" data-act="starter" data-arg="${st.id}" aria-pressed="${S.starter === st.id}"><div class="t">${esc(st.name)}${S.starter === st.id ? ' ' + ic('check') : ''}</div><div class="kv">${esc(st.about)}</div></button>`).join('')}</div>`;
    const total = Object.keys(MOD).length; const on = Object.keys(MOD).filter(isOn).length;
    h += `<p class="muted">${on} of ${total} modules on.</p>`;
    for (const g of GROUPS) {
      h += `<section class="panel"><h3>${ic(g.icon)}${esc(g.name)}${g.core ? ' <span class="badge ok">Always on</span>' : ` <span class="muted small">${onMods(g).length} of ${g.modules.length} on</span>`}</h3>`;
      if (!g.core) h += `<div class="chips" style="margin-bottom:8px"><button class="chip" data-act="grpall" data-arg="${g.id}|on">All on</button><button class="chip" data-act="grpall" data-arg="${g.id}|off">All off</button></div>`;
      h += `<ul class="list mods">${g.modules.map((m) => { const k = g.id + '.' + m.id; const sens = SENS[k]; return `<li><label class="sw"><input type="checkbox" role="switch" data-mod="${k}" ${isOn(k) ? 'checked' : ''} ${g.core ? 'disabled' : ''}><span><b>${ic(m.icon)} ${esc(m.name)}</b>${sens ? ` <span class="badge">${ic('lock')} ${sens === 'device' ? 'Sensitive, this device only' : 'Sensitive, own lock'}</span>` : ''}<span class="muted small d">${esc(m.pitch)}</span></span></label></li>`; }).join('')}</ul></section>`;
    }
    return h;
  }
  function pageTrash() {
    let h = `<h1>${ic('trash-2', 'lg')} Trash</h1><p class="lead">Deleted records wait here for 30 days in the real app, then go for good. Restore puts a record back where it was.</p>`;
    if (!S.trash.length) return h + '<p class="muted">Trash is empty.</p>';
    h += `<p><button class="btn danger" data-act="emptytrash">${ic('trash-2')}Empty Trash</button></p><div class="panel"><ul class="list">`;
    S.trash.forEach((d, i) => { const x = TABS.find((y) => y.path === d.path); if (!x) return; h += `<li><b>${esc(titleOf(x.t, d.row))}</b><div class="muted small">${esc(x.g.name)} &gt; ${esc(x.m.name)} &gt; ${esc(x.t.name)} · deleted ${esc(d.at)}</div><div style="display:flex;gap:8px;margin-top:6px"><button class="btn sm" data-act="restore" data-arg="${i}">${ic('archive-restore')}Restore</button><button class="btn sm ghost" data-act="purge" data-arg="${i}">Delete for good</button></div></li>`; });
    return h + '</ul></div>';
  }
  function pageCoverage() {
    const names = { ATUS: 'What people spend time on (American Time Use Survey)', CE: 'What households spend money on (Consumer Expenditure Survey)', LIFE: 'Life events', ICF: 'What people need to be able to do (WHO ICF)', NEW: 'Areas nobody had asked for yet' };
    let h = `<h1>${ic('list-checks', 'lg')} Does Seymour cover my life?</h1><p class="lead">The expert teams checked Seymour against four public maps of everything in a person's life. Every item has a home. Modules that are off show dimmed.</p>`;
    for (const list of Object.keys(names)) {
      const items = (SEY.cover || []).filter((c) => c.list === list); if (!items.length) continue;
      h += `<h2>${esc(names[list])} (${items.length})</h2><div class="tbl-wrap cardify"><table><thead><tr><th scope="col">Item</th><th scope="col">Where it lives</th></tr></thead><tbody>${items.map((c) => `<tr><td data-l="Item"><b>${esc(c.code)}</b> ${esc(c.area)}${c.note ? `<div class="muted small">${esc(c.note)}</div>` : ''}</td><td data-l="Where"><div class="chips">${c.modules.map((k) => { const mm = MOD[k]; if (!mm) return ''; return isOn(k) ? `<a class="chip" href="#m--${mm.g.id}--${mm.m.id}">${ic(mm.m.icon)}${esc(mm.g.name)} &gt; ${esc(mm.m.name)}</a>` : `<button class="chip off" data-act="turnon" data-arg="${k}" title="Off: turn on">${ic(mm.m.icon)}${esc(mm.m.name)} (off)</button>`; }).join('')}</div></td></tr>`).join('')}</tbody></table></div>`;
    }
    return h;
  }
  function pageDecisions() {
    let h = `<h1>${ic('badge-check', 'lg')} Framework decisions</h1><p class="lead">Each change to the groups and modules carries a decision number. Adam approves or rejects each in the plan document; a rejected item is taken out and the design falls back to the earlier shape.</p>`;
    h += `<div class="panel"><ul class="list">${(SEY.decisions || []).map((d) => `<li><b>${esc(d.id)}</b> ${esc(d.what)}</li>`).join('')}</ul></div>`;
    h += `<p>${ext('https://claude.ai/artifact/FTJZWmLQ7duzn7XqTT5m7b', 'Read the expert plans and decide')}</p>`;
    return h;
  }
  const notFound = () => '<h1>Not found</h1><p><a href="#today">Back to Today</a></p>';

  // ---------------------------------------------------------------- sheets: record, add, tool
  function sheet(title, body, icon) { $('#layer').innerHTML = `<div class="scrim" data-act="close-bg"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sh">${icon ? ic(icon) : ''}<h2>${esc(title)}</h2><button class="ib" data-act="close" aria-label="Close">${ic('x')}</button></div>${body}</div></div>`; const f = $('#layer .sheet input, #layer .sheet select, #layer .sheet textarea, #layer .sheet button'); if (f) f.focus(); }
  function closeSheet() { $('#layer').innerHTML = ''; }
  function recordSheet(path, i) {
    const x = TABS.find((y) => y.path === path); const r = rowsOf(path)[i]; if (!r) return; const { g, m, t } = x;
    let b = `<p class="muted small">${esc(g.name)} &gt; ${esc(m.name)} &gt; ${esc(t.name)}</p><dl class="kvs">`;
    t.cols.forEach((c, k) => { if (c[1] === 'calc') { if (r[k]) b += `<dt>${esc(c[2])}</dt><dd>${show(c, r[k])} <span class="muted small">(Seymour fills this)</span></dd>`; return; } const locked = hasF(c, 'priv') && !S.unlocked; b += `<dt>${esc(c[2])}${hasF(c, 'priv') ? ' ' + ic('lock') : ''}${S.notes && hasF(c, 'new') ? ' <span class="badge warn">new</span>' : ''}</dt><dd id="dd${k}">${locked ? show(c, r[k]) : `<button class="inl" data-act="inline" data-arg="${esc(path)}|${i}|${k}" aria-label="Edit ${esc(c[2])}">${r[k] === '' || r[k] == null ? '<span class="muted">Add</span>' : show(c, r[k])} ${ic('pencil', 'sm')}</button>`}</dd>`; });
    b += '</dl>';
    b += `<div class="acts-row"><button class="btn sm" data-act="edit" data-arg="${esc(path)}|${i}">${ic('pencil')}Edit all</button><button class="btn sm" data-act="dup" data-arg="${esc(path)}|${i}">${ic('copy')}Duplicate</button><button class="btn sm danger" data-act="del" data-arg="${esc(path)}|${i}">${ic('trash-2')}Delete</button></div><p class="muted small">Click any value to change it. Every change can be undone.</p>`;
    // backlinks: other records that mention this one
    const name = String(titleOf(t, r)); const words = [name].concat(r.filter((v, k) => typeof v === 'string' && v.length >= 5 && v.length <= 40 && t.cols[k][1] !== 'long' && !/^\d|^\$|^(Yes|No)$/.test(v) && !hasF(t.cols[k], 'priv'))).slice(0, 4);
    const back = []; for (const y of TABS) if (isOn(y.g.id + '.' + y.m.id)) rowsOf(y.path).forEach((rr, j) => { if (y.path === path && j === i) return; if (back.length > 14) return; if (rr.some((v) => typeof v === 'string' && words.some((w) => w.length >= 4 && v.includes(w)))) back.push(`<button class="chip" data-rec="${y.path}|${j}">${ic(y.m.icon)}${esc(titleOf(y.t, rr))} <span class="muted">· ${esc(y.t.name)}</span></button>`); });
    b += `<div class="see"><h3>${ic('link')} Linked in Seymour</h3>${back.length ? `<div class="chips">${back.join('')}</div>` : '<p class="muted small">Nothing else mentions this yet.</p>'}`;
    if ((m.links || []).length) b += `<p class="small muted" style="margin-top:8px">${m.name} connects to ${m.links.map((l) => { const t2 = findMod(l.to, g); return t2 ? `<a href="#m--${t2.g.id}--${t2.m.id}" data-act="close">${esc(t2.m.name)}</a>` : ''; }).filter(Boolean).join(', ')}.</p>`;
    if ((m.data || []).length) b += `<h3>${ic('database')} Facts from free sources</h3><ul class="list small">${m.data.slice(0, 6).map((id) => { const d = SEY.D[id]; const st = dataStatus(id); return d ? `<li>${esc(d.name)} <span class="badge ${st.cls}">${esc(st.label)}</span></li>` : ''; }).join('')}</ul>`;
    if ((m.see || []).length) b += `<h3>${ic('hand-heart')} Free help</h3><ul class="list small">${m.see.slice(0, 5).map((id) => { const p = SEY.P[id]; return p ? `<li>${ext(p.url, esc(p.name))} <span class="muted">${esc(p.why || '')}</span></li>` : ''; }).join('')}</ul>`;
    b += `<h3>${ic('sparkles')} Do next</h3><div class="chips"><button class="chip" data-act="follow" data-arg="${esc(path)}|${i}">${ic('square-check')}Add a task about this</button><button class="chip" data-act="note" data-arg="${esc(path)}|${i}">${ic('sticky-note')}Add a note</button>${(m.tools || []).slice(0, 4).map((tl) => `<button class="chip" data-act="tool" data-arg="${g.id}.${m.id}.${tl.id}">${ic('wrench')}${esc(tl.name)}</button>`).join('')}</div></div>`;
    sheet(name, b, m.icon);
  }
  function suggestionsFor(x, c) {
    const out = new Set(); const sources = [];
    for (const a of autoOf(c)) { const tx = findTab(a, x.g, x.m); if (tx) { rowsOf(tx.path).forEach((r) => r[0] && out.add(r[0])); sources.push(`${tx.m.name} > ${tx.t.name}`); continue; } const mm = findMod(a, x.g); if (mm) { mm.m.tabs.forEach((tt) => (tt.rows || []).forEach((r) => r[0] && out.add(r[0]))); sources.push(mm.m.name); continue; } if (SEY.D[a]) sources.push(SEY.D[a].name + ` (${dataStatus(a).label.toLowerCase()})`); else if (a === 'contacts') { rowsOf('core.people.people').forEach((r) => out.add(r[0])); sources.push('Contacts'); } else if (a === 'places') { ['Columbus, OH', 'Dayton, OH', 'Hocking Hills State Park, OH', 'Gatlinburg, TN'].forEach((p) => out.add(p)); sources.push('Places (data.adamdemont.com)'); } }
    if (c[1].startsWith('ref:')) { const tb = c[1].slice(4); for (const y of TABS) if (y.t.table === tb) rowsOf(y.path).forEach((r) => r[0] && out.add(r[0])); for (const y of TABS) y.t.cols.forEach((cc, k) => { if (cc[1] === c[1]) (y.t.rows || []).forEach((r) => r[k] && out.add(r[k])); }); }
    return { list: [...out].filter((v) => typeof v === 'string' && v.length < 80).slice(0, 40), sources };
  }
  function addSheet(path, idx) {
    const x = TABS.find((y) => y.path === path);
    // your own name, email and phone fill only forms about you, never a form about someone else
    const aboutMe = x.path.startsWith('career.profile.') || /Profile/.test(x.t.table || '');
    const profileFill = (name) => (/^(FirstName|LastName|Email|LoginEmail|Phone)$/.test(name) && !aboutMe && name !== 'LoginEmail' ? '' : PROFILE[name] || ''); const { t } = x; let filled = 0; const editing = idx != null; const row = editing ? rowsOf(path)[idx] || [] : null;
    const field = (c, k) => {
      const [name, type, label, help] = c; const id = 'f' + k; const req = hasF(c, 'req'); let val = editing ? String(row[k] == null ? '' : row[k]) : profileFill(name); if (editing && type === 'datetime') val = val.replace(' ', 'T'); if (editing && type === 'money') val = val.replace(/[$,]/g, ''); if (!editing && !val && req && /^(date|datetime)$/.test(type) && isDateName(name)) val = type === 'date' ? today : today + 'T09:00'; if (val && !editing) filled++;
      const sug = suggestionsFor(x, c); let input;
      if (type === 'calc') return `<div class="field"><div class="l">${esc(label)}</div><div class="h">${ic('sparkles')} Seymour fills this in${help ? ': ' + esc(help) : '.'}</div></div>`;
      if (type.startsWith('pick:')) { const opts = type.slice(5).split('|'); input = `<select class="input" id="${id}" name="${k}" ${req ? 'required' : ''}><option value=""></option>${(val && !opts.includes(val) ? [val] : []).concat(opts).map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; }
      else if (type.startsWith('checks:')) { const on = val.split(/,\s*/); input = type.slice(7).split('|').map((o, j) => `<label style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" name="${k}" value="${esc(o)}" id="${id}_${j}" ${on.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join(''); }
      else if (type === 'bool') input = `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="${id}" name="${k}" value="Yes" ${val === 'Yes' ? 'checked' : ''}> Yes</label>`;
      else if (type === 'long') input = `<textarea class="input" id="${id}" name="${k}" ${req ? 'required' : ''}>${esc(val)}</textarea>`;
      else if (type === 'rating') input = `<select class="input" id="${id}" name="${k}"><option value=""></option>${[1, 2, 3, 4, 5].map((n) => `<option ${String(n) === val ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      else { const it = { date: 'date', datetime: 'datetime-local', time: 'time', month: 'month', url: 'url', email: 'email', phone: 'tel', money: 'number', num: 'number', int: 'number', pct: 'number', year: 'number' }[type] || 'text'; input = `<input class="input" id="${id}" name="${k}" type="${it}" ${it === 'number' ? 'step="any" inputmode="decimal"' : ''} ${type === 'last4' ? 'maxlength="4" inputmode="numeric" pattern="[0-9A-Za-z]{4}"' : ''} ${req ? 'required' : ''} value="${esc(val)}" ${sug.list.length ? `list="dl${k}"` : ''} autocomplete="off">${sug.list.length ? `<datalist id="dl${k}">${sug.list.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}`; }
      return `<div class="field"><label class="l" for="${id}">${esc(label)}${req ? ' <span class="muted small">(needed)</span>' : ''}${hasF(c, 'priv') ? ' ' + ic('lock') : ''}${S.notes && hasF(c, 'new') ? ' <span class="badge warn">new</span>' : ''}</label>${input}${help ? `<div class="h">${esc(help)}</div>` : ''}${!editing && val && profileFill(name) ? `<div class="fill">${ic('sparkles')} Filled from your profile</div>` : ''}${sug.sources.length ? `<div class="fill">${ic('sparkles')} Suggestions from ${esc(sug.sources.join(', '))}</div>` : ''}${type === 'last4' || /LastFour/.test(name) ? '<div class="h">Last four characters only. Seymour never keeps full numbers.</div>' : ''}</div>`;
    };
    const main = t.cols.map((c, k) => (hasF(c, 'adv') ? '' : field(c, k))).join(''); const more = t.cols.map((c, k) => (hasF(c, 'adv') ? field(c, k) : '')).join('');
    sheet(editing ? `Edit ${titleOf(t, row)}` : `Add ${aAn(thingName(t))}`, `<form data-form="add" data-arg="${esc(path)}" ${editing ? `data-idx="${idx}"` : ''}><p class="muted small">${esc(x.m.name)} &gt; ${esc(t.name)}. ${filled ? 'Some fields are already filled from what Seymour knows.' : ''}</p>${main}${more ? `<details class="more"><summary>More details</summary>${more}</details>` : ''}<div style="display:flex;gap:8px;margin-top:16px"><button class="btn pri">${ic('check')}Save</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>`, 'plus');
  }
  // tools that run on the sample data in the prototype
  const val = (path, col) => { const x = TABS.find((y) => y.path === path); const k = x.t.cols.findIndex((c) => c[0] === col); return rowsOf(path).map((r) => r[k] || ''); };
  const byCols = (path) => { const x = TABS.find((y) => y.path === path); return rowsOf(path).map((r) => Object.fromEntries(x.t.cols.map((c, k) => [c[0], r[k] || '']))); };
  const RUN = {
    'core.tasks.life-event': () => lifeEventsHtml(),
    'career.resume.build-resume': () => {
      const p = byCols('career.profile.contact')[0] || {}; const obj = byCols('career.resume.objectives').find((o) => o.IsDefault === 'Yes') || byCols('career.resume.objectives')[0] || {};
      const exp = byCols('career.profile.experience'); const acc = byCols('career.resume.accomplishments'); const cert = byCols('career.profile.certifications'); const sk = byCols('career.profile.skills');
      return `<div class="resume"><h1>${esc(p.FirstName)} ${esc(p.LastName)}</h1><div>${esc(p.PlaceKey)} · ${esc(p.Email)} · ${esc(p.Phone)}</div><h4>Summary</h4><div>${esc(obj.Summary || '')}</div><h4>Experience</h4>${exp.map((e) => `<div style="margin-bottom:8px"><b>${esc(e.JobTitle)}</b>, ${esc(e.OrganizationID)} · ${esc(e.PlaceKey)} · ${esc(e.StartDate)} to ${esc(e.EndDate || 'present')}<div>${esc(e.Description)}</div><ul style="margin:4px 0 0 18px;padding:0">${acc.filter((a) => a.PersonOrganizationID && a.PersonOrganizationID.includes(String(e.OrganizationID).split(' ')[0])).map((a) => `<li>${esc(a.Name)}</li>`).join('')}</ul></div>`).join('')}${cert.length ? `<h4>Certifications</h4>${cert.map((c) => `<div>${esc(Object.values(c).filter(Boolean).slice(0, 3).join(' · '))}</div>`).join('')}` : ''}${sk.length ? `<h4>Skills</h4><div>${sk.map((s) => esc(Object.values(s)[0])).join(', ')}</div>` : ''}</div><p style="margin-top:12px"><button class="btn" data-act="copy-resume">${ic('copy')}Copy as plain text</button> <span class="muted small">The real app also saves PDF and Word.</span></p>`;
    },
    'technology.security.checkup': () => { const a = byCols('technology.security.accounts'); const no = a.filter((x) => x.MFAEnabled !== 'Yes'); const sms = a.filter((x) => x.MFAMethod === 'SMS'); const br = a.filter((x) => x.Breached); return `<div class="out"><b>${a.length} accounts checked.</b>\n\nNo two-step sign-in: ${no.map((x) => x.OrganizationID).join(', ') || 'none'}\nText-message codes (switch to an app or passkey if offered): ${sms.map((x) => x.OrganizationID + ' (supports ' + x.Supports + ')').join(', ') || 'none'}\nIn a known breach: ${br.map((x) => x.OrganizationID + ': ' + x.Breached).join('; ') || 'none'}\n\nNext: change the breached password in your password manager, then turn on two-step sign-in. Seymour never sees the password; the Pwned Passwords check sends only 5 characters of a hash.</div>`; },
    'technology.systems.eol': () => `<div class="out">${byCols('technology.systems.systems').map((s) => `${s.HardwareItemID}: ${s.SoftwareVersionID}, security updates ${/Ended/.test(s.SupportEnds) ? 'ENDED ' : 'until '}${s.SupportEnds.replace('Ended ', '')}${s.UpgradeTo ? '\n   Next: ' + s.UpgradeTo : ''}`).join('\n')}</div>`,
    'core.people.reach-out': () => { const p = byCols('core.people.people').filter((x) => x.ReachOutEveryDays); return `<div class="out">${p.map((x) => { const days = Math.round((Date.now() - Date.parse(x.LastContact)) / 864e5); return `${x.PersonID}: last contact ${days} days ago (every ${x.ReachOutEveryDays} days) ${days >= +x.ReachOutEveryDays ? '→ due now' : '→ not yet'}`; }).join('\n')}</div>`; },
    'core.tasks.suggested': () => { const s = []; for (const g of GROUPS) (g.rules || []).forEach((r) => s.push(`${g.name}: when ${r.when} → ${r.then[0]}`)); return `<div class="out">${esc(s.slice(0, 25).join('\n'))}\n… and ${Math.max(0, s.length - 25)} more rules.</div>`; },
    'finances.expenses.budget': null,
    'finances.freestuff.unclaimed': () => `<p class="small muted">Three free official searches. Search every state you have lived in, and again each year and after a move. Claiming is always free.</p><ol class="steps"><li><div><b>Unclaimed property</b> (old bank accounts, refunds, deposits, insurance): each state keeps its own list.</div><div class="small">${ext(SEY.D.unclaimed_org.url, 'Find your state\u2019s official search')}</div></li><li><div><b>Matured savings bonds</b> that stopped earning interest.</div><div class="small">${ext(SEY.D.treasury_hunt.url, 'Treasury Hunt')}</div></li><li><div><b>Old retirement plans</b> from past jobs (needs an ID-checked Login.gov account).</div><div class="small">${ext(SEY.D.dol_lost_found.url, 'Retirement Savings Lost and Found')}</div></li></ol><p class="small">Found something? Add it under ${ic('gift')} Free Stuff &gt; Owed to you so Seymour can remind you until it is paid.</p>`,
    'core.files.keep': () => { const f = byCols('core.files.vault'); const due = f.filter((x) => x.KeepUntil && x.KeepUntil < today); return `<div class="out">${due.length ? `Ready to shred (past their keep-until date):\n${due.map((x) => '  ' + x.FileName + ' (kept until ' + x.KeepUntil + ')').join('\n')}` : 'Nothing is ready to shred yet.'}\n\nStill keeping:\n${f.filter((x) => !due.includes(x)).map((x) => `  ${x.FileName}: until ${x.KeepUntil || 'you decide'} (${x.DocType})`).join('\n')}\n\nNothing is deleted without your OK, and Trash keeps it 30 days.</div><p class="small" style="margin-top:8px">${ext(SEY.D.irs_recordkeeping.url, 'IRS: how long to keep records')}</p>`; },
    'core.tasks.review': () => { const t = byCols('core.tasks.all').filter((x) => x.Status !== 'Done'); const over = t.filter((x) => x.DueDate && x.DueDate < today); const wait = t.filter((x) => x.WaitingOnPersonID); const in14 = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10); const cal = byCols('core.calendar.agenda').filter((x) => x.StartAt.slice(0, 10) >= today && x.StartAt.slice(0, 10) <= in14); const inbox = byCols('core.inbox.today'); return `<div class="out">1. Inbox to sort: ${inbox.length} items (${inbox.map((x) => x.Category).join(', ')})\n2. Overdue: ${over.length ? over.map((x) => x.Name + ' (was due ' + x.DueDate + ')').join('; ') : 'nothing'}\n3. Waiting on others: ${wait.length ? wait.map((x) => x.Name + ' (' + x.WaitingOnPersonID + ')').join('; ') : 'nothing'}\n4. Next two weeks: ${cal.length ? cal.map((x) => x.Title + ' ' + x.StartAt.slice(0, 10)).join('; ') : 'nothing on the calendar'}\n5. Open tasks: ${t.length}. Pick the three that matter most this week.</div>`; },
    'legal.contracts.cancel': () => { const c = byCols('legal.contracts.contracts').filter((x) => x.Status === 'Active'); return `<div class="out">${c.map((x) => `${x.Name}: ${x.AutoRenews === 'Yes' ? `renews on its own; give notice ${x.RenewalNoticeDays || 'as the contract says'} days before it renews` : 'does not renew on its own'}${x.ExpirationDate ? ', ends ' + x.ExpirationDate : ''}.`).join('\n')}\n\nBought at your home for $25 or more, or at a temporary location for $130 or more? The FTC Cooling-Off Rule gives you three business days to cancel.</div><p class="small" style="margin-top:8px">${ext(SEY.D.ftc_cooling_off.url, 'FTC Cooling-Off Rule')}</p>`; },
    'home.mail.quiet': () => `<ol class="steps"><li><div><b>Stop prescreened credit and insurance offers.</b> Free; five years online or by phone, or for good by mail.</div><div class="small">${ext(SEY.D.optoutprescreen.url, 'OptOutPrescreen (official)')}</div></li><li><div><b>Fewer catalogs and mail ads</b> from many companies at once. Small fee.</div><div class="small">${ext(SEY.D.dmachoice.url, 'DMAchoice')}</div></li><li><div><b>See your letter mail before it arrives</b>, which also helps catch mail theft.</div><div class="small">${ext(SEY.D.informed_delivery.url, 'USPS Informed Delivery')}</div></li></ol>`,
    'health.medicines.refills': () => { const m = byCols('health.medicines.medicines').filter((x) => x.Status === 'Active' && x.NextRefillDate).sort((a, b) => a.NextRefillDate.localeCompare(b.NextRefillDate)); return `<div class="out">${m.map((x) => { const d = Math.round((Date.parse(x.NextRefillDate) - Date.parse(today)) / 864e5); return `${x.MedicationID} (${x.PersonID}): refill by ${x.NextRefillDate}, in ${d} days${x.RefillsRemaining ? ', ' + x.RefillsRemaining + ' refills left' : ''}${x.PharmacyEstablishmentID ? '\n   ' + x.PharmacyEstablishmentID : ''}${x.RefillsRemaining === '0' ? '\n   No refills left: ask the prescriber now' : ''}`; }).join('\n')}\n\nSeymour reminds you 5 days before each date.</div>`; },
    'home.upkeep.filters': () => { const a = byCols('home.upkeep.appliances').filter((x) => x.FilterSize); const last = byCols('home.upkeep.log').filter((x) => /filter/i.test(x.Description)).sort((p, q) => q.DoneDate.localeCompare(p.DoneDate))[0]; return `<div class="out">${a.map((x) => `${x.ApplianceType} (${x.BrandID} ${x.ModelNumber}): filter ${x.FilterSize}`).join('\n') || 'No filter sizes saved yet.'}${last ? `\nLast changed: ${last.DoneDate}` : ''}\n\nNext: add "${a.map((x) => x.FilterSize + ' filter').join(', ')}" to your shopping list, and a task every 90 days.</div>`; },
    'social.gifts.thanks': () => { const g = byCols('social.gifts.given').filter((x) => x.Direction === 'Received' && !x.ThankYouSentAt); return `<div class="out">${g.length ? g.map((x) => `${x.PersonID}: ${x.Description} (${x.OccasionID})\n   Draft: "Thank you so much for the ${x.Description.toLowerCase()}. It made my day."`).join('\n') : 'Every gift you received has a thank-you. Nice work.'}</div>`; },
    'social.gifts.budget': () => { const g = byCols('social.gifts.gifts'); const per = {}; g.forEach((x) => { const k = x.ForPersonID; per[k] = per[k] || { ideas: 0, bought: 0, est: 0 }; per[k][x.Status === 'Purchased' ? 'bought' : 'ideas']++; per[k].est += +String(x.EstimatedPrice).replace(/[$,]/g, '') || 0; }); return `<div class="out">${Object.entries(per).map(([k, v]) => `${k}: ${v.bought} bought, ${v.ideas} ideas, about $${v.est}`).join('\n')}\n\nSpent so far comes from Finances when you tag a purchase as a gift.</div>`; },
    'business.inventory.profit': () => { const s = byCols('business.inventory.sales'); const n = (v) => +String(v).replace(/[$,]/g, '') || 0; return `<div class="out">${s.map((x) => { const p = n(x.SalePrice) - n(x.MarketplaceFees) - n(x.ShippingCost); return `${x.CollectibleItemID} (${x.SaleDate}): sold $${n(x.SalePrice).toFixed(2)} - fees $${n(x.MarketplaceFees).toFixed(2)} - shipping $${n(x.ShippingCost).toFixed(2)} = $${p.toFixed(2)} before what you paid for it`; }).join('\n')}</div>`; },
    'education.learning.review': () => { const c = byCols('education.learning.flashcards').filter((x) => x.DueOn === 'Today'); return c.length ? `<p class="small muted">${c.length} card${c.length === 1 ? '' : 's'} due today. Think of the answer, then show it.</p>${c.map((x, i) => `<details class="card" style="margin:8px 0"><summary><b>${esc(x.Front)}</b> <span class="muted small">(${esc(x.Deck)})</span></summary><p>${esc(x.Back)}</p><p class="small muted">In the real app: Again, Hard, Good or Easy sets when you see it next.</p></details>`).join('')}` : '<p>No cards due today.</p>'; },
    'entertainment.games.picker': () => { const g = byCols('entertainment.games.tabletop').filter((x) => x.Status !== 'Want To'); const fits = g.filter((x) => { const m = String(x.Players).match(/(\d+) to (\d+)/); return m && +m[1] <= 3 && +m[2] >= 3 && parseInt(x.PlayTime, 10) <= 60; }).sort((a, b) => (+a.Plays || 0) - (+b.Plays || 0)); return `<div class="out">For 3 players and about an hour:\n${fits.map((x) => `  ${x.WorkID} (${x.Players} players, ${x.PlayTime}, played ${x.Plays} times)`).join('\n') || '  Nothing you own fits.'}\n\nLeast played first, so the shelf gets used.</div>`; },
    'family.household.rotate': () => { const c = byCols('family.household.chores'); const who = byCols('family.household.members').filter((x) => !/Dog|Cat|Pet/.test(x.Relationship)).map((x) => x.Person); return `<div class="out">${c.map((x, i) => `${x.Name} (${x.Frequency}): ${who[i % who.length]}, next ${x.NextDueDate}`).join('\n')}\n\nWith more people in the household, chores rotate each week by points so the work stays even.</div>`; },
    'food.groceries.use-soon': () => { const in3 = new Date(Date.parse(today) + 3 * 864e5).toISOString().slice(0, 10); const p = byCols('food.groceries.pantry').filter((x) => x.ExpirationDate && x.ExpirationDate <= in3).sort((a, b) => a.ExpirationDate.localeCompare(b.ExpirationDate)); return `<div class="out">${p.length ? p.map((x) => `${x.Name} (${x.Location}): use by ${x.ExpirationDate}${x.ExpirationDate < today ? ' (past the date: check it first)' : ''}`).join('\n') : 'Nothing expires in the next 3 days.'}\n\nThe real app also lists your recipes that use them.</div>`; },
    'government.elections.reminders': () => { const e = byCols('government.elections.upcoming').filter((x) => x.ElectionDate >= today).sort((a, b) => a.ElectionDate.localeCompare(b.ElectionDate))[0]; return e ? `<div class="out">${e.Name}\n  Register by ${e.RegistrationDeadline}\n  Ask for a mail ballot by ${e.MailBallotRequestDeadline}\n  Early voting ${e.EarlyVotingStart} to ${e.EarlyVotingEnd}\n  Election Day ${e.ElectionDate}\n  Bring: ${e.IDRules}\n\nEach date goes on your Calendar with a reminder a week before.</div><p class="small" style="margin-top:8px">${ext('https://vote.gov/', 'Check your registration (vote.gov)')}</p>` : '<p>No upcoming elections saved.</p>'; },
    'hobbies.collections.value': () => { const v = byCols('hobbies.collections.values'); const n = (x) => +String(x).replace(/[$,]/g, '') || 0; const tot = v.reduce((a, x) => a + n(x.Value), 0); return `<div class="out">${v.map((x) => `${x.CollectibleItemID}: $${n(x.Value).toFixed(0)} (${x.Source}, ${x.ValuationDate})`).join('\n')}\nTotal: $${tot.toFixed(0)}\n\nIf the total is more than your renters or homeowners policy covers for collectibles, ask about a rider (Finances > Insurance).</div>`; },
    'local.attractions.free-today': () => { const b = byCols('local.attractions.bucket').filter((x) => /free/i.test(x.FreeDays) || /^\$0/.test(x.AdmissionCost)); return `<div class="out">Free for you:\n${b.map((x) => `  ${x.EstablishmentID}: ${x.FreeDays || x.AdmissionCost}${x.Notes ? ' (' + x.Notes + ')' : ''}`).join('\n')}\n\nThe real app adds museum free days, library passes and Museums for All discounts that apply to you.</div>`; },
    'nature.fungi.feed': () => { const f = byCols('nature.fungi.ferments').filter((x) => x.Status !== 'Done'); return `<div class="out">${f.map((x) => { const h = Math.round((Date.now() - Date.parse(x.LastFed.replace(' ', 'T'))) / 36e5); return `${x.Name}: last fed or checked ${h} hours ago at ${x.TemperatureF}°F${x.Notes ? ' (' + x.Notes + ')' : ''}`; }).join('\n')}\n\nSeymour reminds you on each one's schedule.</div>`; },
    'personal.goals.review': () => `<div class="out">${byCols('personal.goals.projects').map((x) => `${x.Name} (${x.Status}, ${x.Priority} priority): ${x.Tasks} tasks done, due ${x.DueDate}${x.GoalID ? '\n   Moves your goal: ' + x.GoalID : ''}`).join('\n')}\n\nNext step for each comes from its open tasks in Core > Tasks.</div>`,
    'personal.journal.timeline': () => `<ol class="steps">${byCols('personal.journal.life').sort((a, b) => a.EventDate.localeCompare(b.EventDate)).map((x) => `<li><div><b>${esc(x.EventDate)}</b> ${esc(x.EventType)}: ${esc(x.Description)}</div><div class="small muted">${esc(x.LocalityID)}</div></li>`).join('')}</ol><p class="small muted">Useful for résumés and federal forms that ask for every job and address.</p>`,
    'finances.shopping.returns': () => `<div class="out">${byCols('finances.shopping.purchases').map((x) => `${x.Name} (${x.UnitPrice}): return ${x.ReturnBy < today ? 'window closed ' + x.ReturnBy : 'by ' + x.ReturnBy}; warranty ${x.WarrantyEnds < today ? 'ended ' : 'until '}${x.WarrantyEnds}`).join('\n')}\n\nSeymour reminds you a week before a return window or warranty ends.</div>`,
    'career.jobs.stats': () => { const a = byCols('career.jobs.applications').filter((x) => x.AppliedDate); const heard = a.filter((x) => x.ResponseDays); const src = {}; a.forEach((x) => { src[x.Source] = src[x.Source] || [0, 0]; src[x.Source][0]++; if (x.ResponseDays) src[x.Source][1]++; }); return `<div class="out">${a.length} applications sent, ${heard.length} heard back${heard.length ? ' (average ' + Math.round(heard.reduce((s2, x) => s2 + +x.ResponseDays, 0) / heard.length) + ' days)' : ''}\n\nBy source:\n${Object.entries(src).map(([k, v]) => `  ${k}: ${v[0]} sent, ${v[1]} heard back`).join('\n')}\n\nStill waiting: ${a.filter((x) => !x.ResponseDays).map((x) => x.JobTitle + ' (follow up ' + (x.FollowUpOn || 'soon') + ')').join('; ') || 'none'}</div>`; },
    'health.care.emergency-card': () => { const c = byCols('health.medicines.conditions'); const m = byCols('health.medicines.medicines').filter((x) => x.PersonID === 'Jordan Ellis' && x.Status === 'Active'); const d = byCols('health.care.doctors').filter((x) => x.PersonID === 'Jordan Ellis' && x.Specialty !== 'Pharmacy'); return `<div class="out">EMERGENCY CARD: Jordan Ellis\nAllergies: ${c.filter((x) => x.ConditionType === 'Allergy').map((x) => x.Name + (x.Reaction ? ' (' + x.Reaction + ')' : '')).join(', ') || 'none known'}\nConditions: ${c.filter((x) => x.ConditionType !== 'Allergy').map((x) => x.Name).join(', ')}\nMedicines: ${m.map((x) => x.MedicationID + ', ' + x.Frequency.toLowerCase()).join('; ')}\nDoctors: ${d.map((x) => x.DoctorID + ' (' + x.Specialty + ')').join('; ')}\n\nPrint it, keep it in your wallet, or add it to your phone's Medical ID. Insurance shows the last four only.</div>`; },
    'finances.expenses.trim': () => { const s2 = byCols('finances.expenses.subscriptions'); const old = s2.filter((x) => x.LastUsed && (Date.parse(today) - Date.parse(x.LastUsed)) / 864e5 > 30); return `<div class="out">Not used in over 30 days:\n${old.map((x) => `  ${x.PayeeName}: ${x.YearlyCost} a year, last used ${x.LastUsed}${x.CancelURL ? '\n     Cancel: ' + x.CancelURL : ''}`).join('\n') || '  none'}\n\nEverything else was used this month.</div>`; },
    'entertainment.literature.series': () => `<div class="out">${byCols('entertainment.literature.books').filter((x) => x.Series).map((x) => `${x.Series}: ${x.WorkID} (${x.Status})${x.BorrowFree ? '\n   Free to borrow: ' + x.BorrowFree : ''}`).join('\n')}\n\nThe real app finds the next book in each series from Open Library.</div>`,
    'finances.giving.year': () => { const d = byCols('finances.giving.donations'); const cash = d.reduce((a, x) => a + (+x.Amount || 0), 0); return `<div class="out">${d.map((x) => `${x.DonorOrganizationID}: ${+x.Amount ? '$' + x.Amount : x.InKindDescription} (${x.DonationDate}, ${x.Method})${x.ReceiptURL ? '' : '  needs a receipt'}`).join('\n')}\nCash and card gifts: $${cash}\n\nThe IRS needs a written acknowledgment from the charity for any single gift of $250 or more. Deductions count only if you itemize.</div>`; },
    'finances.taxes.checklist': () => { const t = byCols('finances.taxes.documents'); return `<div class="out">${t.map((x) => `${x.ReceivedDate ? '[x]' : '[ ]'} ${x.DocumentType}${x.IssuerOrganizationID ? ' from ' + x.IssuerOrganizationID : ''}: ${x.Expected}`).join('\n')}\n\n${t.filter((x) => !x.ReceivedDate).length} of ${t.length} still to come. Most arrive by January 31; brokerage forms often come in mid-February.</div>`; },
    'food.beverages.caffeine-cutoff': () => { const l = byCols('food.beverages.log').filter((x) => +x.CaffeineMg); if (!l.length) return '<p>No caffeine logged.</p>'; const day = l[l.length - 1].EatenAt.slice(0, 10); const bed = Date.parse(day + 'T22:00'); const left = l.filter((x) => x.EatenAt.startsWith(day)).reduce((a, x) => { const h = (bed - Date.parse(x.EatenAt.replace(' ', 'T'))) / 36e5; return h > 0 ? a + x.CaffeineMg * Math.pow(0.5, h / 5) : a; }, 0); return `<div class="out">On ${day}: ${l.filter((x) => x.EatenAt.startsWith(day)).map((x) => x.Name + ' ' + x.CaffeineMg + ' mg at ' + x.EatenAt.slice(11)).join(', ')}\nLikely still active at 10 PM: about ${Math.round(left)} mg (caffeine's half-life is about 5 hours, and it varies by person).</div>`; },
    'career.network.reach-out': () => `<div class="out">${byCols('career.network.people').map((x) => { const d = Math.round((Date.parse(today) - Date.parse(x.LastInteraction)) / 864e5); return `${x.PersonID} (${x.Relationship}, ${x.WorksAt}): last talked ${d} days ago, every ${x.ReachOutEveryDays} days ${d >= +x.ReachOutEveryDays ? '→ reach out now' : '→ not yet'}`; }).join('\n')}</div>`,
    'nature.outdoors.leave-plan': () => { const p = byCols('nature.outdoors.plans')[0]; return p ? `<div class="out">To: ${p.EmergencyPersonID}\n\nTrip plan: ${p.Name}, ${p.StartDate} to ${p.EndDate}\nWhere: ${p.Notes}\nIf you have not heard from me by 8 PM on ${p.EndDate}, call me, then call the local sheriff or park rangers with this plan.</div><p class="small muted" style="margin-top:8px">Sent from your own phone as a text or email; Seymour reminds you to check in when you're back.</p>` : '<p>No trip plans yet.</p>'; },
    'home.homes.address-history': () => { const h = byCols('home.homes.homes').sort((a, b) => a.MoveInDate.localeCompare(b.MoveInDate)); const gaps = []; for (let i = 1; i < h.length; i++) { const prev = h[i - 1].MoveOutDate; if (prev && prev < h[i].MoveInDate) { const [py, pm] = prev.split('-').map(Number); const [ny, nm] = h[i].MoveInDate.split('-').map(Number); if ((ny - py) * 12 + (nm - pm) > 1) gaps.push(`${prev} to ${h[i].MoveInDate}`); } } return `<div class="out">${h.slice().reverse().map((x) => `${x.MoveInDate} to ${x.MoveOutDate || 'now'}: ${x.Name}, ${x.PlaceKey} (${x.Ownership})`).join('\n')}\n\n${gaps.length ? 'Gaps to explain: ' + gaps.join('; ') : 'No gaps. Ready for federal forms that ask for every address.'}</div>`; },
    'home.belongings.claim-list': () => { const b = byCols('home.belongings.items'); const rooms = {}; b.forEach((x) => { (rooms[x.RoomID] ||= []).push(x); }); const tot = b.reduce((a, x) => a + (+x.EstimatedValue || 0), 0); return `<div class="out">${Object.entries(rooms).map(([r, xs]) => `${r}:\n${xs.map((x) => `  ${x.Name} (${x.BrandID}), bought ${x.PurchaseDate} for $${x.PurchasePrice}, worth about $${x.EstimatedValue}${x.SerialLastFour ? ', serial ends ' + x.SerialLastFour : ''}${x.ReceiptURL ? '' : ', no receipt yet'}`).join('\n')}`).join('\n')}\nTotal estimated value: $${tot}\n\nCompare the total with your renters or homeowners personal property limit.</div>`; },
    'home.vehicles.mileage-rate': () => { const t = byCols('home.vehicles.trips'); const by = {}; t.forEach((x) => { by[x.Purpose] = (by[x.Purpose] || 0) + (+x.Miles || 0); }); return `<div class="out">${Object.entries(by).map(([k, v]) => `${k}: ${v.toFixed(1)} miles`).join('\n')}\n\nCharity miles count at 14 cents a mile (set by law). Business and medical miles use the IRS standard rates for the year, which Seymour updates each time the IRS announces them.</div>`; },
    'home.wardrobe.give-away': () => { const yr = new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10); const c = byCols('home.wardrobe.closet').filter((x) => x.LastWornDate && x.LastWornDate < yr); return `<div class="out">${c.length ? 'Not worn in a year:\n' + c.map((x) => `  ${x.Name} (${x.Size}), last worn ${x.LastWornDate}`).join('\n') + '\n\nKeep it if you need it for something specific, like interviews. Otherwise, donating gives you a receipt for Finances > Giving.' : 'Everything has been worn this year.'}</div>`; },
    'home.mail.track': () => `<div class="out">${byCols('home.mail.packages').map((x) => { const n = x.TrackingNumber.replace(/\s/g, ''); const c = /^1Z/i.test(n) ? 'UPS' : /^(94|93|92|95)\d{18,20}$/.test(n) ? 'USPS' : x.Carrier; return `${x.Description} from ${x.OrganizationID}: ${c}, ${x.Status}`; }).join('\n')}</div><p class="small" style="margin-top:8px">${byCols('home.mail.packages').map((x) => { const n = x.TrackingNumber.replace(/\s/g, ''); return /^1Z/i.test(n) ? ext('https://www.ups.com/track?tracknum=' + n, 'Track ' + x.Description) : ext('https://tools.usps.com/go/TrackConfirmAction?tLabels=' + n, 'Track ' + x.Description); }).join(' ')}</p>`,
    'family.pets.care-sheet': () => { const p = byCols('family.pets.pets')[0]; if (!p) return '<p>No pets yet.</p>'; const f = byCols('family.pets.food').find((x) => x.PetID === p.Name) || {}; const meds = byCols('health.medicines.medicines').filter((x) => x.PersonID.startsWith(p.Name)); const ppl = byCols('family.pets.sitters').filter((x) => x.PetID === p.Name); return `<div class="out">CARE SHEET: ${p.Name} (${p.Breed}, ${p.Sex.toLowerCase()}, born ${p.Birthdate})\nFood: ${f.DietID || ''}, ${f.Amount || ''}\nNever give: ${f.Avoid || ''}\nMedicines: ${meds.map((x) => x.MedicationID + ', ' + x.Frequency.toLowerCase() + (x.Instructions ? ' (' + x.Instructions.toLowerCase() + ')' : '')).join('; ') || 'none'}\nVet: ${p.Vet}\nMicrochip: ends ${p.MicrochipID} (${p.ChipRegistry})\nPeople: ${ppl.map((x) => x.PersonID + ' (' + x.Role.toLowerCase() + ')').join(', ')}\n\nASPCA Animal Poison Control: (888) 426-4435 (a fee may apply).</div>`; },
    'technology.digitallife.cleanup': () => { const a = byCols('technology.security.accounts'); const old = a.filter((x) => x.LastPasswordChangeDate && x.LastPasswordChangeDate < '2020-01-01' || x.Breached); return `<div class="out">Accounts to close or fix:\n${old.map((x) => `  ${x.OrganizationID} (${x.Username})${x.Breached ? ': in a breach (' + x.Breached + ')' : ''}${x.LastPasswordChangeDate ? ', password from ' + x.LastPasswordChangeDate : ''}`).join('\n') || '  none'}\n\nFor each: download anything you want to keep, delete the account on the site, then remove it from your password manager. Seymour never sees passwords.</div>`; },
    'home.homes.deposit': () => { const l = byCols('home.homes.lease')[0]; return l ? `<div class="out">Lease ends ${l.EndDate}. Give notice by ${l.NoticeBy}.\nSecurity deposit: ${l.SecurityDeposit}\nMove-in photos: ${l.MoveInPhotos ? 'saved' : 'missing, take them now'}\n\nMove-out checklist: clean, take dated photos of every room, return keys, and give your forwarding address in writing. Your state sets how many days the landlord has to return the deposit or list deductions.</div>` : '<p>No lease saved.</p>'; },
    'education.schools.aid-offers': () => { const n = (v) => +String(v).replace(/[$,]/g, '') || 0; const a = byCols('education.schools.aid').filter((x) => x.OrganizationID); const free = a.filter((x) => /Free/.test(x.Kind)).reduce((s2, x) => s2 + n(x.Amount), 0); const loans = a.filter((x) => x.Kind === 'Borrowed'); return `<div class="out">${[...new Set(a.map((x) => x.OrganizationID))].map((o) => `${o}, ${a[0].AidYear}:\n  Free money: $${free.toLocaleString()} (${a.filter((x) => /Free/.test(x.Kind)).map((x) => x.AidType).join(', ')})\n  Borrowed: ${loans.map((x) => `$${n(x.Amount).toLocaleString()} ${x.AidType.toLowerCase()} at ${x.InterestRate}`).join(', ') || 'none'}\n  Net price = the school's cost of attendance minus $${free.toLocaleString()}`).join('\n')}\n\nTake free money first, then subsidized loans, then unsubsidized. A loan is not aid you keep.</div>`; },
    'career.work.benefits-value': () => { const b = byCols('career.work.benefits'); const used = b.filter((x) => x.Election !== 'Not used'); const unused = b.filter((x) => x.Election === 'Not used' && +x.EmployerValue); return `<div class="out">Your employer adds about $${used.reduce((s2, x) => s2 + (+x.EmployerValue || 0), 0).toLocaleString()} a year on top of pay (${used.filter((x) => +x.EmployerValue).map((x) => x.Name).join(', ')}).\n\nLeft on the table:\n${unused.map((x) => `  ${x.Name}: up to $${(+x.EmployerValue).toLocaleString()} (${x.Notes})`).join('\n') || '  nothing'}\n\nAlso included: ${b.filter((x) => !+x.EmployerValue && x.Election === 'Included').map((x) => x.Name + ' (' + x.Notes + ')').join('; ')}</div>`; },
    'finances.banking.payday': () => { const n = (v) => +String(v).replace(/[$,]/g, '') || 0; const chk = byCols('finances.banking.accounts').find((x) => x.AccountType === 'Checking'); const nextPay = new Date(Date.parse(today) + 14 * 864e5).toISOString().slice(0, 10); const due = byCols('finances.expenses.bills').filter((x) => x.AccountID === chk.Name && x.NextDueDate <= nextPay); const left = n(chk.Balance) - due.reduce((s2, x) => s2 + n(x.Amount), 0); return `<div class="out">${chk.Name}: ${chk.Balance}\nBills due before ${nextPay}: ${due.map((x) => x.PayeeName + ' ' + x.Amount).join(', ') || 'none'}\nLeft until payday: $${left.toFixed(2)}${left < 100 ? '\n\nThat is low: move money from savings or call a biller about a later date before it bounces.' : ''}</div>`; },
    'finances.retirement.match': () => { const p = byCols('finances.income.paychecks')[0]; const k = byCols('career.work.benefits').find((x) => /401|403|457/.test(x.Name)); if (!p || !k) return '<p>Add a pay stub and your retirement plan first.</p>'; const n = (v) => +String(v).replace(/[$,]/g, '') || 0; const pct = (n(p.RetirementContribution) / n(p.Gross)) * 100; return `<div class="out">Your contribution: ${pct.toFixed(1)}% of pay (${p.RetirementContribution} of ${p.Gross} on ${p.PayDate})\nYour plan's match (from Career > Work > Benefits): ${k.Notes}\n\n${pct >= 5 ? 'You get the full match. Nice.' : 'Raise it to 5% to get the full match; below that you leave free money behind.'}</div><p class="small muted" style="margin-top:8px">This check reads Finances (pay stubs) and Career (benefits) together.</p>`; },
    'finances.debt.payoff': () => { const n = (v) => +String(v).replace(/[$,%]/g, '') || 0; const debts = byCols('finances.debt.cards').map((x) => ({ name: x.Name + ' (ends ' + x.LastFour + ')', bal: n(x.Balance), rate: n(x.InterestRate) })).concat(byCols('finances.debt.loans').map((x) => ({ name: x.AccountID, bal: n(x.StatementBalance), rate: n(x.InterestRate) }))).sort((a, b) => b.rate - a.rate); return `<div class="out">Avalanche order (highest interest first saves the most):\n${debts.map((d, i) => `  ${i + 1}. ${d.name}: $${d.bal.toLocaleString()} at ${d.rate}%`).join('\n')}\n\nPay the minimum on everything, and every extra dollar on number 1. Snowball (smallest balance first) is the other choice if quick wins keep you going.</div>`; },
    'finances.debt.score-why': () => { const c = byCols('finances.debt.cards'); return `<div class="out">${c.map((x) => `${x.Name} (ends ${x.LastFour}): ${x.Balance} of ${x.CreditLimit} used = ${x.Utilization}${parseInt(x.Utilization, 10) > 30 ? ' (over 30%: paying it down before the statement date helps your score)' : ' (under 30%: good)'}${x.Autopay && x.Autopay !== 'Off' ? '\n   Autopay is on, so payments stay on time' : ''}`).join('\n')}\n\nOn-time payments and how much of your limits you use matter most; the age of your accounts matters too, so keep old cards open if they have no fee.</div>`; },
    'safety.scams.number-check': () => `<div class="out">Sample result (made up for the prototype)\n\n(614) 555-0142\nReported to the FTC 37 times in the last 90 days\nMost common subject: Reducing your debt\nRobocall: yes in most reports\n\nReports are not verified, so Seymour says "reported", never "scam".\nOnly the number is sent; nothing about you.</div><p class="small" style="margin-top:8px">${ext(SEY.D.donotcall.url, 'Report it or join Do Not Call')} ${ext(SEY.D.ftc_scams ? SEY.D.ftc_scams.url : 'https://consumer.ftc.gov/', 'FTC scam warning signs')}</p>`,
  };
  // Life events (specs/lifeevents.js): one choice becomes steps across modules, with official links only.
  const LIFE_MAP = { 'New child': 'child', 'Life partners': 'marriage', 'Home ownership': 'home', Employment: 'jobloss', Retirement: 'retiring', 'Death of a family member': 'death', Moving: 'moving', 'Becoming a caregiver': 'caregiver', 'Higher education': 'college', 'Unplanned events': 'disaster', 'Owning a business': 'business', Disability: 'disability', 'Military service': 'military', Immigration: 'immigration', 'New pet': 'pet', Recovery: 'recovery' };
  function lifeSteps(id) {
    const ev = (SEY.lifeEvents || []).find((x) => x.id === id); if (ev) return { name: ev.name, steps: ev.steps };
    const c = (SEY.cover || []).find((x) => x.list === 'LIFE' && 'life-' + x.code === id); if (!c) return null;
    return { name: c.code, steps: c.modules.map((k) => [`Go through ${MOD[k] ? MOD[k].m.name : k} for this`, k, '']) };
  }
  function lifeEventsHtml(id) {
    const evs = (SEY.cover || []).filter((x) => x.list === 'LIFE').map((c) => ({ id: LIFE_MAP[c.code] || 'life-' + c.code, name: c.code, about: c.area }));
    if (!id) return `<p class="small muted">Pick what is happening. Seymour shows the steps across your modules, with official links only, and can add them as tasks.</p><div class="grid">${evs.map((e) => `<button class="card" data-act="lifeevent" data-arg="${esc(e.id)}"><div class="t">${esc(e.name)}</div><div class="small muted">${esc(e.about)}</div></button>`).join('')}</div>`;
    const L = lifeSteps(id); if (!L) return '';
    return `<p><button class="btn sm ghost" data-act="lifeevent" data-arg="">${ic('arrow-left')}All life events</button></p><h3>${esc(L.name)}</h3><ol class="steps">${L.steps.map(([text, k, url]) => { const mm = MOD[k]; const on = isOn(k); return `<li><div>${esc(text)}</div><div class="small">${mm ? (on ? `<a class="chip" href="#m--${mm.g.id}--${mm.m.id}" data-act="close">${ic(mm.m.icon)}${esc(mm.m.name)}</a>` : `<button class="chip off" data-act="turnon" data-arg="${k}">${ic('toggle-right')}Turn on ${esc(mm.m.name)}</button>`) : ''} ${url ? ext(url, 'Official page') : ''}</div></li>`; }).join('')}</ol><p><button class="btn pri" data-act="lifetasks" data-arg="${esc(id)}">${ic('plus')}Add ${L.steps.length} tasks</button></p>`;
  }
  function toolSheet(ref) {
    const [gid, mid, tid] = ref.split('.'); const mm = MOD[gid + '.' + mid]; const tl = mm && (mm.m.tools || []).find((x) => x.id === tid); if (!tl) return;
    const uses = (tl.uses || []).map((u) => { const tx = findTab(u, mm.g, mm.m); if (tx) return `<a class="chip" href="#m--${tx.g.id}--${tx.m.id}--${tx.t.id}" data-act="close">${ic(tx.m.icon)}${esc(tx.m.name)} &gt; ${esc(tx.t.name)}</a>`; const m2 = findMod(u, mm.g); if (m2) return `<a class="chip" href="#m--${m2.g.id}--${m2.m.id}" data-act="close">${ic(m2.m.icon)}${esc(m2.m.name)}</a>`; const d = SEY.D[u]; return d ? `<span class="chip">${ic('database')}${esc(d.name)} <span class="badge ${dataStatus(u).cls}">${esc(dataStatus(u).label)}</span></span>` : ''; }).join('');
    const run = RUN[ref];
    let b = `<p>${esc(tl.about)}</p><p>${statusBadge(tl.status)}</p>${uses ? `<h3>Uses</h3><div class="chips">${uses}</div>` : ''}`;
    b += run ? `<h3 style="margin-top:16px">Result from your sample data</h3>${run()}` : `<div class="note small" style="margin-top:16px">${ic('info')} In the prototype this tool shows what it will do. ${tl.status === 'key' ? 'It works once its key is added on the Connections page.' : tl.status === 'premium' ? 'It is a Premium idea.' : 'It runs on your own records in the real app.'}</div>`;
    sheet(tl.name, b, 'wrench');
  }
  function quickAdd() {
    const picks = ['core.tasks.all', 'core.files.vault', 'home.belongings.items', 'health.medicines.medicines', 'career.work.wins', 'core.notes.notes', 'core.calendar.agenda', 'core.people.people', 'finances.expenses.bills', 'health.care.appointments', 'food.nutrition.log', 'career.jobs.applications', 'technology.devices.devices', 'nature.fauna.sightings', 'personal.journal.entries'].filter((p) => TABS.find((x) => x.path === p) && isOn(p.split('.').slice(0, 2).join('.')));
    sheet('Add', `<div class="grid">${picks.map((p) => { const x = TABS.find((y) => y.path === p); return `<button class="card" data-act="add" data-arg="${p}"><div class="t">${ic(x.m.icon)} ${esc(x.t.name === x.m.name ? x.m.name : x.m.name + ': ' + x.t.name)}</div></button>`; }).join('')}</div>`, 'plus');
  }

  // ---------------------------------------------------------------- render + events
  function render() {
    const { parts, q } = route(); const [a, b, c, d] = parts; const cur = a === 'm' ? `#m--${b}--${c}` : a === 'g' ? `#g--${b}` : a ? '#' + a : '#today'; LASTCUR = cur;
    let body;
    if (!a) body = pageToday(); else if (a === 'g') body = pageGroup(b); else if (a === 'm') body = pageModule(b, c, d); else if (a === 'connections') body = pageConnections(); else if (a === 'help') body = pageHelp(q); else if (a === 'design') body = pageDesign(); else if (a === 'search') body = pageSearch(q); else if (a === 'modules') body = pageModules(); else if (a === 'trash') body = pageTrash(); else if (a === 'coverage') body = pageCoverage(); else if (a === 'decisions') body = pageDecisions(); else body = notFound();
    const title = a === 'm' && MOD[b + '.' + c] ? MOD[b + '.' + c].m.name : a === 'g' ? (GROUPS.find((x) => x.id === b) || {}).name : { connections: 'Connections', help: 'Free help', design: 'How it was designed', search: 'Search', modules: 'Modules', trash: 'Trash', coverage: 'Life checklist', decisions: 'Decisions' }[a] || 'Today';
    frame(cur, body, title);
  }
  function toast(msg, withUndo) {
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    if (withUndo && UNDO) { const b = document.createElement('button'); b.className = 'btn sm'; b.dataset.act = 'undo'; b.innerHTML = ic('undo-2') + 'Undo'; el.appendChild(b); }
    document.body.appendChild(el); let t = setTimeout(() => el.remove(), withUndo ? 10000 : 2600);
    el.addEventListener('focusin', () => clearTimeout(t)); el.addEventListener('focusout', () => { t = setTimeout(() => el.remove(), 4000); });
  }
  function addRow(path, row) { if (S.rows[path]) S.rows[path].push(row); else (S.added[path] ||= []).push(row); save(); }
  // ---------------------------------------------------------------- editing actions (each can be undone)
  const where = (path) => { const x = TABS.find((y) => y.path === path); return `${x.m.name} > ${x.t.name}`; };
  function deleteRows(path, idxs) {
    snapshot(idxs.length === 1 ? 'delete' : `delete ${idxs.length} records`, [path]); const rows = rowsOf(path).slice(); const at = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    for (const i of [...idxs].sort((a, b) => b - a)) { S.trash.unshift({ path, row: rows[i], at }); rows.splice(i, 1); }
    setRows(path, rows); SEL.clear(); closeSheet(); render(); toast(idxs.length === 1 ? 'Moved to Trash' : `${idxs.length} records moved to Trash`, true);
  }
  function inlineEdit(path, i, k) {
    const x = TABS.find((y) => y.path === path); const c = x.t.cols[k]; const v = rowsOf(path)[i][k] || ''; const dd = $('#dd' + k); if (!dd) return;
    const type = c[1]; let input;
    if (type.startsWith('pick:')) input = `<select class="input" id="inl" data-inl="${esc(path)}|${i}|${k}"><option value=""></option>${type.slice(5).split('|').map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (type === 'long') input = `<textarea class="input" id="inl" data-inl="${esc(path)}|${i}|${k}">${esc(v)}</textarea>`;
    else { const it = { date: 'date', money: 'text', num: 'number', int: 'number', pct: 'number', url: 'url', email: 'email', phone: 'tel' }[type] || 'text'; input = `<input class="input" id="inl" type="${it}" data-inl="${esc(path)}|${i}|${k}" value="${esc(v)}" ${type === 'last4' ? 'maxlength="4"' : ''}>`; }
    dd.innerHTML = `<form data-form="inline" class="inlf"><label class="sr" for="inl">${esc(c[2])}</label>${input}<button class="btn sm pri">${ic('check')}Save</button><button type="button" class="btn sm ghost" data-act="inline-cancel" data-arg="${esc(path)}|${i}">Cancel</button></form>`;
    $('#inl').focus();
  }
  function bulkSheet(path) {
    const x = TABS.find((y) => y.path === path); const cols = x.t.cols.map((c, k) => [c, k]).filter(([c]) => c[1] !== 'calc' && !hasF(c, 'priv'));
    sheet(`Edit ${SEL.size} records`, `<form data-form="bulk" data-arg="${esc(path)}"><p class="muted small">${esc(where(path))}. Sets one field on every selected record.</p><div class="field"><label class="l" for="bk">Field</label><select class="input" id="bk" name="k">${cols.map(([c, k]) => `<option value="${k}">${esc(c[2])}</option>`).join('')}</select></div><div class="field"><label class="l" for="bv">New value</label><input class="input" id="bv" name="v" autocomplete="off"><div class="h">For a pick list, type one of its choices exactly. Leave empty to clear the field.</div></div><div style="display:flex;gap:8px;margin-top:16px"><button class="btn pri">${ic('check')}Apply to ${SEL.size}</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>`, 'pencil');
  }
  function mergeSheet(path) {
    const x = TABS.find((y) => y.path === path); const rows = rowsOf(path); const idxs = [...SEL].sort((a, b) => a - b); const t = x.t;
    let b = `<form data-form="merge" data-arg="${esc(path)}"><p class="muted small">${esc(where(path))}. Pick which value to keep where the records differ. The others go to Trash, and anything linked to them moves to the one you keep.</p>`;
    let diffs = 0;
    t.cols.forEach((c, k) => { if (c[1] === 'calc') return; const vals = [...new Set(idxs.map((i) => rows[i][k] || ''))]; if (vals.length < 2) return; diffs++; b += `<fieldset class="field"><legend class="l">${esc(c[2])}</legend>${vals.map((v, j) => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0"><input type="radio" name="${k}" value="${esc(v)}" ${j === 0 && v ? 'checked' : !vals[0] && j === 1 ? 'checked' : ''}> ${v ? show(c, v) : '<span class="muted">(empty)</span>'}</label>`).join('')}</fieldset>`; });
    if (!diffs) b += '<p>These records are the same in every field.</p>';
    b += `<div style="display:flex;gap:8px;margin-top:16px"><button class="btn pri">${ic('merge')}Merge ${idxs.length} into one</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>`;
    sheet(`Merge ${idxs.length} records`, b, 'merge');
  }
  function exportSheet(path, onlySel) {
    const x = TABS.find((y) => y.path === path); const rows = rowsOf(path).filter((r, i) => !onlySel || SEL.has(i)); const q = (v) => { const s2 = String(v == null ? '' : v); return /[",\n]/.test(s2) ? '"' + s2.replace(/"/g, '""') + '"' : s2; };
    const csv = [x.t.cols.map((c) => q(c[2])).join(',')].concat(rows.map((r) => x.t.cols.map((c, k) => q(hasF(c, 'priv') && !S.unlocked ? '' : r[k])).join(','))).join('\n');
    sheet(`Export ${rows.length} ${rows.length === 1 ? 'record' : 'records'}`, `<p class="muted small">${esc(where(path))} as CSV (opens in Excel, Numbers or Google Sheets). The real app also saves Excel and JSON files, and the whole library as one file.${!S.unlocked && x.t.cols.some((c) => hasF(c, 'priv')) ? ' Private fields are left out while locked.' : ''}</p><label class="sr" for="csv">CSV</label><textarea class="input mono" id="csv" rows="10" readonly>${esc(csv)}</textarea><p style="margin-top:12px"><button class="btn pri" data-act="copy-csv">${ic('copy')}Copy</button></p>`, 'download');
  }
  function findDupes(path) {
    const x = TABS.find((y) => y.path === path); const rows = rowsOf(path); const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const by = {}; rows.forEach((r, i) => { const n = norm(titleOf(x.t, r)); if (n) (by[n] ||= []).push(i); });
    const grp = Object.values(by).find((g) => g.length > 1);
    if (!grp) { toast('No likely duplicates here'); return; }
    S.view[path] = 'table'; SEL.clear(); grp.forEach((i) => SEL.add(i)); SELPATH = path; save(); render(); toast(`${grp.length} likely duplicates selected. Choose Merge to combine them.`);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-sel], [data-selall], td.ck, th.ck, [data-mod], [data-move]')) return;
    const rec = e.target.closest('[data-rec]'); if (rec) { const [p, i] = rec.dataset.rec.split('|'); recordSheet(p, +i); return; }
    const el = e.target.closest('[data-act]'); if (!el) return; const act = el.dataset.act; const arg = el.dataset.arg;
    if (act === 'close-bg' && e.target !== el) return;
    if (act === 'close' || act === 'close-bg') { closeSheet(); return; }
    if (act === 'toggle') { S.open[arg] = !(el.getAttribute('aria-expanded') === 'true'); save(); const side = $('#side'); const wasOpen = side.classList.contains('open'); side.innerHTML = nav(LASTCUR); if (wasOpen) side.classList.add('open'); return; }
    if (act === 'menu') { const s = $('#side'); s.classList.toggle('open'); if (s.classList.contains('open')) { const sc = document.createElement('div'); sc.className = 'side-scrim'; sc.dataset.act = 'menu'; document.body.appendChild(sc); } else document.querySelectorAll('.side-scrim').forEach((n) => n.remove()); return; }
    if (act === 'theme') { S.theme = theme() === 'night' ? 'daylight' : 'night'; save(); render(); return; }
    if (act === 'notes') { S.notes = !S.notes; save(); render(); return; }
    if (act === 'lock') { S.unlocked = !S.unlocked; save(); render(); toast(S.unlocked ? 'Unlocked (in the app this asks for your passkey or PIN)' : 'Private details locked'); return; }
    if (act === 'reset') { S = fresh(); save(); render(); toast('Sample data reset'); return; }
    if (act === 'add') { addSheet(arg); return; }
    if (act === 'lifeevent') { sheet('Something big is happening', lifeEventsHtml(arg), 'sparkles'); return; }
    if (act === 'lifetasks') { const L = lifeSteps(arg); if (!L) return; const p = 'core.tasks.all'; const x = TABS.find((y) => y.path === p); snapshot('add tasks', [p]); const ci = (n) => x.t.cols.findIndex((c) => c[0] === n); for (const [text, , url] of L.steps) { const row = x.t.cols.map(() => ''); row[ci('Name')] = text; if (ci('RelatedURL') >= 0) row[ci('RelatedURL')] = url; if (ci('Status') >= 0) row[ci('Status')] = 'Not Started'; if (ci('Context') >= 0) row[ci('Context')] = L.name; addRow(p, row); } closeSheet(); location.hash = '#m--core--tasks--all'; render(); toast(`${L.steps.length} tasks added for ${L.name}`, true); return; }
    if (act === 'undo') { undo(); document.querySelectorAll('.toast').forEach((n) => n.remove()); return; }
    if (act === 'turnon') { snapshot('turn on', []); S.off[arg] = false; save(); closeSheet(); render(); toast(MOD[arg].m.name + ' is on', true); return; }
    if (act === 'starter') { snapshot('starter set', []); applyStarter(arg); render(); toast((SEY.starters.find((x) => x.id === arg) || {}).name + ': modules switched', true); return; }
    if (act === 'grpall') { const [gid, how] = arg.split('|'); const g = GROUPS.find((x) => x.id === gid); snapshot('switch group', []); g.modules.forEach((m) => { const k = gid + '.' + m.id; if (how === 'on' && SENS[k]) return; S.off[k] = how === 'off'; }); save(); render(); toast(`${g.name}: ${how === 'on' ? 'all on (sensitive modules stay as they were)' : 'all off'}`, true); return; }
    if (act === 'view') { const [p, v] = arg.split('|'); S.view[p] = v; save(); render(); return; }
    if (act === 'dupes') { findDupes(arg); return; }
    if (act === 'export') { const [p, w] = arg.split('|'); exportSheet(p, w === 'sel'); return; }
    if (act === 'copy-csv') { const ta = $('#csv'); ta.select(); (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => toast('Copied'), () => toast('Copy is blocked here; the text is selected, press Ctrl+C')); return; }
    if (act === 'bulkedit') { bulkSheet(arg); return; }
    if (act === 'merge') { mergeSheet(arg); return; }
    if (act === 'bulkdel') { deleteRows(arg, [...SEL]); return; }
    if (act === 'selclear') { SEL.clear(); render(); return; }
    if (act === 'selallbtn') { const n = rowsOf(arg).length; for (let i = 0; i < n; i++) SEL.add(i); render(); return; }
    if (act === 'edit') { const [p, i] = arg.split('|'); addSheet(p, +i); return; }
    if (act === 'dup') { const [p, i] = arg.split('|'); snapshot('duplicate', [p]); const rows = rowsOf(p).slice(); rows.splice(+i + 1, 0, rows[+i].slice()); setRows(p, rows); render(); recordSheet(p, +i + 1); toast('Copy made: change what differs', true); return; }
    if (act === 'del') { const [p, i] = arg.split('|'); deleteRows(p, [+i]); return; }
    if (act === 'inline') { const [p, i, k] = arg.split('|'); inlineEdit(p, +i, +k); return; }
    if (act === 'inline-cancel') { const [p, i] = arg.split('|'); recordSheet(p, +i); return; }
    if (act === 'restore') { const d = S.trash[+arg]; if (!d) return; snapshot('restore', [d.path]); setRows(d.path, rowsOf(d.path).concat([d.row])); S.trash.splice(+arg, 1); save(); render(); toast('Restored to ' + where(d.path), true); return; }
    if (act === 'purge') { snapshot('delete for good', []); S.trash.splice(+arg, 1); save(); render(); toast('Deleted for good (Undo works only right now)', true); return; }
    if (act === 'emptytrash') { snapshot('empty Trash', []); S.trash = []; save(); render(); toast('Trash emptied', true); return; }
    if (act === 'quickadd') { quickAdd(); return; }
    if (act === 'tool') { toolSheet(arg); return; }
    if (act === 'copy-resume') { const txt = $('.resume').innerText; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Résumé copied as plain text'), () => toast('Copy is blocked here; select the text instead')); return; }
    if (act === 'accept' || act === 'dismiss') { const sg = []; for (const g of GROUPS) (g.rules || []).slice(0, 2).forEach((r, i) => sg.push({ id: g.id + i, r })); const s = sg.find((x) => x.id === arg); if (act === 'accept' && s && !S.done[arg]) { S.done[arg] = 1; addRow('core.tasks.all', [s.r.then[0], '', today, '', 'Medium', '', '', '', '', 'Not Started', '']); toast('Task added to Tasks'); } else { S.dismissed[arg] = 1; } save(); render(); return; }
    if (act === 'follow' || act === 'note') { const [p, i] = arg.split('|'); const x = TABS.find((y) => y.path === p); const r = rowsOf(p)[+i]; const name = titleOf(x.t, r); if (act === 'follow') addRow('core.tasks.all', ['Follow up: ' + name, '', today, '', 'Medium', '', '', '', '', 'Not Started', '']); else addRow('core.notes.notes', ['About ' + name, '', `${x.m.name} > ${x.t.name}: ${name}`, '', '', 'Markdown', '']); closeSheet(); toast(act === 'follow' ? 'Task added to Tasks' : 'Note added to Notes'); return; }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#layer').innerHTML) closeSheet(); if (e.key === 'Enter' && e.target.matches('tr[data-rec]')) { const [p, i] = e.target.dataset.rec.split('|'); recordSheet(p, +i); } });
  document.addEventListener('change', (e) => {
    const d = e.target.dataset || {};
    if (d.sel != null) { const i = +d.sel; if (e.target.checked) SEL.add(i); else SEL.delete(i); render(); const f = $('#sel' + i); if (f) f.focus(); return; }
    if (d.selall) { const n = rowsOf(d.selall).length; SEL.clear(); if (e.target.checked) for (let i = 0; i < n; i++) SEL.add(i); render(); const f = $('#selall'); if (f) f.focus(); return; }
    if (d.mod) { snapshot('switch', []); S.off[d.mod] = !e.target.checked; save(); const id = d.mod; render(); const f = document.querySelector(`[data-mod="${id}"]`); if (f) f.focus(); toast(`${MOD[id].m.name} ${e.target.checked ? 'on' : 'off'}${e.target.checked ? '' : ': hidden, nothing deleted'}`, true); return; }
    if (d.move) { const [p, i, ci] = d.move.split('|'); snapshot('move', [p]); const rows = rowsOf(p).map((r) => r.slice()); rows[+i][+ci] = e.target.value; setRows(p, rows); render(); toast('Moved to ' + e.target.value, true); return; }
  });
  document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.key; if (k) { S.keys[k] = e.target.checked; save(); toast(e.target.checked ? k + ' marked added' : k + ' marked missing'); } });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
    if (f.dataset.form === 'search') { Q = String(new FormData(f).get('q') || ''); if (location.hash === '#search') render(); else location.hash = '#search'; return; }
    if (f.dataset.form === 'add') {
      const path = f.dataset.arg; const x = TABS.find((y) => y.path === path); const fd = new FormData(f); const idx = f.dataset.idx;
      const row = x.t.cols.map((c, k) => (c[1] === 'calc' ? '' : fd.getAll(String(k)).filter(Boolean).join(', ').replace(/^(\d{4}-\d\d-\d\d)T/, '$1 ')));
      if (idx != null) { snapshot('edit', [path]); const rows = rowsOf(path).slice(); row.forEach((v, k) => { if (x.t.cols[k][1] === 'calc' || (hasF(x.t.cols[k], 'priv') && !S.unlocked)) row[k] = rows[+idx][k]; }); rows[+idx] = row; setRows(path, rows); closeSheet(); render(); toast('Saved', true); return; }
      snapshot('add', [path]); addRow(path, row); closeSheet(); location.hash = `#m--${x.g.id}--${x.m.id}--${x.t.id}`; render(); toast(`Saved to ${x.m.name} > ${x.t.name}`, true);
    }
    if (f.dataset.form === 'inline') { const el = f.querySelector('[data-inl]'); const [p, i, k] = el.dataset.inl.split('|'); snapshot('edit', [p]); const rows = rowsOf(p).map((r) => r.slice()); rows[+i][+k] = el.value; setRows(p, rows); render(); recordSheet(p, +i); toast('Saved', true); return; }
    if (f.dataset.form === 'bulk') { const p = f.dataset.arg; const fd = new FormData(f); const k = +fd.get('k'); const v = String(fd.get('v') || ''); snapshot('bulk edit', [p]); const rows = rowsOf(p).map((r) => r.slice()); SEL.forEach((i) => { rows[i][k] = v; }); setRows(p, rows); const n = SEL.size; closeSheet(); render(); toast(`${n} records changed`, true); return; }
    if (f.dataset.form === 'merge') { const p = f.dataset.arg; const fd = new FormData(f); const idxs = [...SEL].sort((a, b) => a - b); snapshot('merge', [p]); const rows = rowsOf(p).map((r) => r.slice()); const keep = rows[idxs[0]]; for (const [k, v] of fd.entries()) keep[+k] = v; const at = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }); for (const i of idxs.slice(1).reverse()) { S.trash.unshift({ path: p, row: rows[i], at }); rows.splice(i, 1); } setRows(p, rows); SEL.clear(); closeSheet(); render(); toast(`Merged into one record; ${idxs.length - 1} moved to Trash`, true); return; }
  });
  window.addEventListener('hashchange', () => { closeSheet(); document.querySelectorAll('.side-scrim').forEach((n) => n.remove()); render(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!S.theme) render(); });
  render();
})();
