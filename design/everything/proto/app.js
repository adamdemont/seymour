// Seymour in-depth prototype. Everything on screen comes from the design specs (specs/*.js):
// groups, modules, tabs, columns, sample rows, tools, rules, See more resources and datasets.
// Records you add are kept in this browser only (localStorage). No outside calls are made.
(function () {
  'use strict';
  const SEY = window.SEY;
  const KEY = 'seymour-in-depth-1';
  const fresh = () => ({ theme: null, added: {}, keys: {}, open: {}, notes: false, unlocked: false, dismissed: {}, done: {} });
  let S; try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = fresh(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS['circle-dot']}</svg>`;
  const ext = (url, label, cls) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${cls || ''}">${label} ${ic('external-link', 'sm')}<span class="sr"> (opens in a new tab)</span></a>`;
  const today = new Date().toISOString().slice(0, 10);

  // ---------------------------------------------------------------- the design as lookups
  const GROUPS = SEY.groups.slice().sort((a, b) => a.name.localeCompare(b.name));
  const MOD = {}; const TABS = [];
  for (const g of GROUPS) for (const m of g.modules) { MOD[g.id + '.' + m.id] = { g, m }; for (const t of m.tabs) TABS.push({ g, m, t, path: `${g.id}.${m.id}.${t.id}` }); }
  const findMod = (ref, g) => { const p = ref.split('.'); if (MOD[ref]) return MOD[ref]; if (p.length >= 2 && MOD[p[0] + '.' + p[1]]) return MOD[p[0] + '.' + p[1]]; if (g && MOD[g.id + '.' + p[0]]) return MOD[g.id + '.' + p[0]]; for (const k in MOD) if (k.endsWith('.' + p[0])) return MOD[k]; return null; };
  const findTab = (ref, g, m) => { const p = ref.split('.'); if (p.length === 3) return TABS.find((x) => x.path === ref); if (p.length === 2) { const mm = findMod(p[0], g); return mm && TABS.find((x) => x.m === mm.m && x.t.id === p[1]); } return m ? TABS.find((x) => x.m === m && x.t.id === ref) : null; };
  const rowsOf = (path) => { const x = TABS.find((y) => y.path === path); return (x.t.rows || []).concat(S.added[path] || []); };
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
    h += '<div class="lbl">Groups</div>';
    for (const g of GROUPS) {
      const open = S.open[g.id] || (cur || '').startsWith('#g--' + g.id) || (cur || '').startsWith('#m--' + g.id + '--');
      h += `<div class="${open ? 'open' : ''}"><button class="grp" data-act="toggle" data-arg="${g.id}" aria-expanded="${open}">${ic(g.icon)}<span>${esc(g.name)}</span>${ic('chevron-right', 'chev')}</button>`;
      if (open) { h += link('#g--' + g.id, 'layout-grid', 'Overview', 'class="sub"'); for (const m of g.modules) h += link(`#m--${g.id}--${m.id}`, m.icon, m.name, 'class="sub"'); }
      h += '</div>';
    }
    h += '<div class="sep"></div>' + link('#help', 'hand-heart', 'Free help') + link('#connections', 'plug', 'Connections') + link('#design', 'lightbulb', 'How it was designed');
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
        <a href="#connections" ${cur === '#connections' ? 'aria-current="page"' : ''}>${ic('plug')}Connections</a>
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
  function tabView(x) {
    const t = x.t; const rows = rowsOf(x.path);
    if (!rows.length) return `<div class="empty">${esc(t.empty || 'Nothing here yet.')}<br><br><button class="btn pri" data-act="add" data-arg="${x.path}">${ic('plus')}Add ${esc(aAn(thingName(t)))}</button></div>`;
    const view = (t.view || 'table');
    if (view === 'cards' || view === 'form') return `<div class="grid">${rows.map((r, i) => cardHtml(x, r, i)).join('')}</div>`;
    if (view.startsWith('board:')) {
      const ci = t.cols.findIndex((c) => c[0] === view.slice(6)); const vals = ci >= 0 && t.cols[ci][1].startsWith('pick:') ? t.cols[ci][1].slice(5).split('|') : [];
      const seen = [...new Set(vals.concat(rows.map((r) => r[ci] || '(none)')))].filter((v) => rows.some((r) => (r[ci] || '(none)') === v));
      return `<div class="board">${seen.map((v) => `<div class="colm"><h4>${esc(v)}</h4>${rows.map((r, i) => ((r[ci] || '(none)') === v ? cardHtml(x, r, i, ci) : '')).join('')}</div>`).join('')}</div>`;
    }
    if (view === 'timeline' || view === 'calendar') {
      const di = dateCol(t); const order = rows.map((r, i) => [r, i]).sort((a, b) => String(view === 'calendar' ? a[0][di] : b[0][di]).localeCompare(String(view === 'calendar' ? b[0][di] : a[0][di])));
      return `<div class="tl">${order.map(([r, i]) => `<div><div class="when">${esc(di >= 0 ? r[di] || 'No date' : '')}</div>${cardHtml(x, r, i)}</div>`).join('')}</div>`;
    }
    const li = listCols(t);
    return `<div class="tbl-wrap cardify"><table><thead><tr>${li.map((k) => `<th scope="col">${esc(t.cols[k][2])}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr data-rec="${x.path}|${i}" tabindex="0">${li.map((k) => `<td data-l="${esc(t.cols[k][2])}">${cell(t, r, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // ---------------------------------------------------------------- pages
  function pageToday() {
    const A = SEY.app; let h = `<h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, Jordan</h1><p class="lead">Today pulls the few things that matter from every part of Seymour. Every card says where it came from. (Sample person: Jordan Ellis, made up.)</p>`;
    h += `<div class="crisis">${ic('life-buoy', 'lg')}<div><b>988 Suicide and Crisis Lifeline:</b> call or text 988, any time. Veterans press 1. ${ext('https://988lifeline.org/', 'More')}</div></div>`;
    h += `<h2>Your day</h2><div class="today">${A.today.cards.filter((c) => c.name !== 'Crisis line').map((c) => { const mm = findMod(c.from.split(',')[0].trim()); const href = mm ? `#m--${mm.g.id}--${mm.m.id}` : `#g--${c.from.split(/[ ,.]/)[0]}`; return `<a class="card" href="${href}"><div class="t">${esc(c.name)}</div><div class="ex">${esc(c.example)}</div><div class="kv muted small">From ${esc(c.from.split(',').map((f) => { const x = findMod(f.trim()); return x ? x.g.name + ' > ' + x.m.name : (GROUPS.find((g) => g.id === f.trim()) || {}).name || f.trim(); }).join(', '))}</div></a>`; }).join('')}</div>`;
    const sugg = []; for (const g of GROUPS) (g.rules || []).slice(0, 2).forEach((r, i) => sugg.push({ id: g.id + i, g, r }));
    const open = sugg.filter((s) => !S.dismissed[s.id]).slice(0, 6);
    h += `<h2>Suggested by Seymour</h2><p class="muted small">From each group's rules. Accept adds a task; nothing happens on its own.</p><div class="panel"><ul class="list">${open.map((s) => `<li><div><b>${esc(s.r.when)}</b></div><div class="muted small">${esc(s.r.then.join('; '))} · ${esc(s.g.name)}</div><div style="margin-top:6px;display:flex;gap:8px"><button class="btn sm pri" data-act="accept" data-arg="${s.id}">${ic('check')}${S.done[s.id] ? 'Task added' : 'Accept'}</button><button class="btn sm ghost" data-act="dismiss" data-arg="${s.id}">Dismiss</button></div></li>`).join('') || '<li class="muted">All caught up.</li>'}</ul></div>`;
    h += `<h2>Groups</h2><div class="grid">${GROUPS.map((g) => `<a class="card mcard" href="#g--${g.id}"><div class="t"><span class="ic">${ic(g.icon)}</span>${esc(g.name)}</div><div class="kv">${esc(g.pitch)}</div><div class="kv muted small">${g.modules.length} modules</div></a>`).join('')}</div>`;
    return h;
  }
  function pageGroup(gid) {
    const g = GROUPS.find((x) => x.id === gid); if (!g) return notFound();
    let h = `<div class="crumb"><a href="#today">Today</a> / ${esc(g.name)}</div><div class="head"><div class="grow"><h1>${ic(g.icon, 'lg')} ${esc(g.name)}</h1><p class="lead">${esc(g.pitch)}</p></div></div>`;
    h += `<div class="grid">${g.modules.map((m) => `<a class="card mcard" href="#m--${g.id}--${m.id}"><div class="t"><span class="ic">${ic(m.icon)}</span>${esc(m.name)}</div><div class="kv">${esc(m.pitch)}</div><div class="kv muted small">${m.tabs.length} tabs · ${(m.tools || []).length} tools · ${(m.data || []).length} data sources</div></a>`).join('')}</div>`;
    h += `<h2>What Seymour does on its own here</h2><div class="panel"><ul class="list">${(g.rules || []).map((r) => `<li><b>When</b> ${esc(r.when)}: ${esc(r.then.join('; '))}<div class="muted small">Shows in ${r.to.map((x) => { const mm = findMod(x, g); return mm ? `<a href="#m--${mm.g.id}--${mm.m.id}">${esc(mm.g.name)} &gt; ${esc(mm.m.name)}</a>` : esc(x); }).join(', ')}</div></li>`).join('')}</ul></div>`;
    h += `<h2>Who designed it</h2><p class="muted">The experts Adam named for ${esc(g.name)}, plus expert developers. What each insisted on, and what changed because of it.</p><div class="panel"><ul class="list team">${g.team.map((e) => `<li><div class="who">${esc(e.who)}</div><ul>${e.says.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>${(e.changed || []).length ? `<div class="small" style="margin-top:4px"><b>Changed:</b> ${esc(e.changed.join(' '))}</div>` : ''}</li>`).join('')}</ul></div>`;
    return h;
  }
  function pageModule(gid, mid, tid) {
    const mm = MOD[gid + '.' + mid]; if (!mm) return notFound(); const { g, m } = mm;
    const t = m.tabs.find((x) => x.id === tid) || m.tabs[0]; const x = TABS.find((y) => y.m === m && y.t === t);
    let h = `<div class="crumb"><a href="#today">Today</a> / <a href="#g--${g.id}">${esc(g.name)}</a> / ${esc(m.name)}</div>`;
    h += `<div class="head"><div class="grow"><h1>${ic(m.icon, 'lg')} ${esc(m.name)}</h1><p class="lead">${esc(m.pitch)}</p></div><div class="acts"><button class="btn pri" data-act="add" data-arg="${x.path}">${ic('plus')}Add ${esc(aAn(thingName(t)))}</button></div></div>`;
    h += `<nav class="tabs" aria-label="${esc(m.name)} tabs">${m.tabs.map((y) => `<a href="#m--${g.id}--${m.id}--${y.id}" ${y === t ? 'aria-current="page"' : ''}>${esc(y.name)}</a>`).join('')}</nav>`;
    h += `<div class="layout"><div><p class="muted" style="margin-top:0">${esc(t.about || '')}</p>`;
    if (S.notes) h += `<div class="note small" style="margin-bottom:12px">${ic('database')} Table <b>${esc(t.table)}</b> (${t.from === 'commons' ? 'from commons' : t.from === 'view' ? 'a view built from other tables' : 'new: a gap for commons'})${t.filter ? ` · ${esc(t.filter)}` : ''} · ${t.cols.length} columns${t.cols.some((c) => hasF(c, 'new')) ? ` · new columns: ${t.cols.filter((c) => hasF(c, 'new')).map((c) => esc(c[0])).join(', ')}` : ''}</div>`;
    h += tabView(x) + '</div><div>';
    h += `<section class="panel"><h3>${ic('wrench')}Tools</h3><ul class="list">${(m.tools || []).map((tl) => `<li><button class="card" style="border:0;padding:0;background:none" data-act="tool" data-arg="${g.id}.${m.id}.${tl.id}"><div class="t">${esc(tl.name)} ${statusBadge(tl.status)}</div><div class="kv">${esc(tl.about)}</div></button></li>`).join('')}</ul></section>`;
    if ((m.see || []).length) h += `<section class="panel"><h3>${ic('hand-heart')}Free help</h3><ul class="list">${m.see.map((id) => { const p = SEY.P[id]; return p ? `<li>${ext(p.url, esc(p.name))}<div class="muted small">${esc(p.why || '')}</div></li>` : ''; }).join('')}</ul></section>`;
    if ((m.data || []).length) h += `<section class="panel"><h3>${ic('database')}Data it uses</h3><ul class="list">${m.data.map((id) => { const d = SEY.D[id]; const st = dataStatus(id); return d ? `<li>${esc(d.name)} <span class="badge ${st.cls}">${esc(st.label)}</span><div class="muted small">${esc(d.by || '')}${d.cost ? ' · ' + esc(d.cost) : ''}</div></li>` : ''; }).join('')}</ul><a class="small" href="#connections">Manage connections</a></section>`;
    if ((m.links || []).length) h += `<section class="panel"><h3>${ic('link')}Connected to</h3><div class="chips">${m.links.map((l) => { const t2 = findMod(l.to, g); return t2 ? `<a class="chip" href="#m--${t2.g.id}--${t2.m.id}" title="${esc(l.how)}">${ic(t2.m.icon)}${esc(t2.m.name)}</a>` : ''; }).join('')}</div><ul class="list small" style="margin-top:8px">${m.links.map((l) => { const t2 = findMod(l.to, g); return t2 ? `<li><b>${esc(t2.m.name)}:</b> ${esc(l.how)}</li>` : ''; }).join('')}</ul></section>`;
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
    const sec = (title, ids, about) => `<h2>${title} (${ids.length})</h2><p class="muted">${about}</p><div class="tbl-wrap cardify"><table><thead><tr><th>Source</th><th>How</th><th>License</th><th>Where</th></tr></thead><tbody>${ids.map((id) => { const d = SEY.D[id]; return `<tr><td data-l="Source">${ext(d.url, esc(d.name))}<div class="muted small">${esc(d.by || '')}</div></td><td data-l="How">${esc({ device: 'On your device', relay: 'Seymour relay (cached)', action: 'GitHub Action builds a file', bundle: 'Bundled file', link: 'Link' }[d.how] || d.how || '')}${d.refresh ? '<div class="muted small">' + esc(d.refresh) + '</div>' : ''}</td><td data-l="License">${esc(d.license || '')}</td><td data-l="Where">${where(id)}</td></tr>`; }).join('')}</tbody></table></div>`;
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
    for (const k in MOD) { const { g, m } = MOD[k]; if ((m.name + ' ' + m.pitch).toLowerCase().includes(term)) hits.Modules.push(`<a href="#m--${g.id}--${m.id}">${esc(g.name)} &gt; ${esc(m.name)}</a>`); for (const tl of m.tools || []) if ((tl.name + ' ' + tl.about).toLowerCase().includes(term)) hits.Tools.push(`<button class="chip" data-act="tool" data-arg="${g.id}.${m.id}.${tl.id}">${esc(tl.name)}</button> <span class="muted small">${esc(m.name)}</span>`); }
    for (const x of TABS) rowsOf(x.path).forEach((r, i) => { if (r.some((v, k) => !(hasF(x.t.cols[k], 'priv') && !S.unlocked) && String(v).toLowerCase().includes(term))) hits.Records.push(`<button class="chip" data-rec="${x.path}|${i}">${esc(titleOf(x.t, r))}</button> <span class="muted small">${esc(x.m.name)} &gt; ${esc(x.t.name)}</span>`); });
    for (const p of Object.values(SEY.P)) if ((p.name + ' ' + (p.why || '')).toLowerCase().includes(term)) hits['Free help'].push(ext(p.url, esc(p.name)));
    for (const d of Object.values(SEY.D)) if ((d.name + ' ' + (d.by || '')).toLowerCase().includes(term)) hits['Data sources'].push(esc(d.name));
    const total = Object.values(hits).reduce((a, b) => a + b.length, 0);
    h += `<p class="muted">${total} results for “${esc(q.get('q'))}”.</p>`;
    for (const [k, v] of Object.entries(hits)) if (v.length) h += `<h2>${k} (${v.length})</h2><div class="panel"><ul class="list">${v.slice(0, 60).map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
    return h;
  }
  const notFound = () => '<h1>Not found</h1><p><a href="#today">Back to Today</a></p>';

  // ---------------------------------------------------------------- sheets: record, add, tool
  function sheet(title, body, icon) { $('#layer').innerHTML = `<div class="scrim" data-act="close-bg"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sh">${icon ? ic(icon) : ''}<h2>${esc(title)}</h2><button class="ib" data-act="close" aria-label="Close">${ic('x')}</button></div>${body}</div></div>`; const f = $('#layer .sheet input, #layer .sheet select, #layer .sheet textarea, #layer .sheet button'); if (f) f.focus(); }
  function closeSheet() { $('#layer').innerHTML = ''; }
  function recordSheet(path, i) {
    const x = TABS.find((y) => y.path === path); const r = rowsOf(path)[i]; if (!r) return; const { g, m, t } = x;
    let b = `<p class="muted small">${esc(g.name)} &gt; ${esc(m.name)} &gt; ${esc(t.name)}</p><dl class="kvs">`;
    t.cols.forEach((c, k) => { if (r[k] === '' || r[k] == null) return; b += `<dt>${esc(c[2])}${hasF(c, 'priv') ? ' ' + ic('lock') : ''}${S.notes && hasF(c, 'new') ? ' <span class="badge warn">new</span>' : ''}</dt><dd>${show(c, r[k])}</dd>`; });
    b += '</dl>';
    // backlinks: other records that mention this one
    const name = String(titleOf(t, r)); const words = [name].concat(r.filter((v, k) => typeof v === 'string' && v.length >= 5 && v.length <= 40 && t.cols[k][1] !== 'long' && !/^\d|^\$|^(Yes|No)$/.test(v) && !hasF(t.cols[k], 'priv'))).slice(0, 4);
    const back = []; for (const y of TABS) rowsOf(y.path).forEach((rr, j) => { if (y.path === path && j === i) return; if (back.length > 14) return; if (rr.some((v) => typeof v === 'string' && words.some((w) => w.length >= 4 && v.includes(w)))) back.push(`<button class="chip" data-rec="${y.path}|${j}">${ic(y.m.icon)}${esc(titleOf(y.t, rr))} <span class="muted">· ${esc(y.t.name)}</span></button>`); });
    b += `<div class="see"><h3>${ic('link')} Linked in Seymour</h3>${back.length ? `<div class="chips">${back.join('')}</div>` : '<p class="muted small">Nothing else mentions this yet.</p>'}`;
    if ((m.links || []).length) b += `<p class="small muted" style="margin-top:8px">${m.name} connects to ${m.links.map((l) => { const t2 = findMod(l.to, g); return t2 ? `<a href="#m--${t2.g.id}--${t2.m.id}" data-act="close">${esc(t2.m.name)}</a>` : ''; }).filter(Boolean).join(', ')}.</p>`;
    if ((m.data || []).length) b += `<h3>${ic('database')} Facts from free sources</h3><ul class="list small">${m.data.slice(0, 6).map((id) => { const d = SEY.D[id]; const st = dataStatus(id); return d ? `<li>${esc(d.name)} <span class="badge ${st.cls}">${esc(st.label)}</span></li>` : ''; }).join('')}</ul>`;
    if ((m.see || []).length) b += `<h3>${ic('hand-heart')} Free help</h3><ul class="list small">${m.see.slice(0, 5).map((id) => { const p = SEY.P[id]; return p ? `<li>${ext(p.url, esc(p.name))} <span class="muted">${esc(p.why || '')}</span></li>` : ''; }).join('')}</ul>`;
    b += `<h3>${ic('sparkles')} Do next</h3><div class="chips"><button class="chip" data-act="follow" data-arg="${esc(path)}|${i}">${ic('square-check')}Add a task about this</button><button class="chip" data-act="note" data-arg="${esc(path)}|${i}">${ic('sticky-note')}Add a note</button>${(m.tools || []).slice(0, 4).map((tl) => `<button class="chip" data-act="tool" data-arg="${g.id}.${m.id}.${tl.id}">${ic('wrench')}${esc(tl.name)}</button>`).join('')}</div></div>`;
    sheet(name, b, m.icon);
  }
  function suggestionsFor(x, c) {
    const out = new Set(); const sources = [];
    for (const a of autoOf(c)) { const tx = findTab(a, x.g, x.m); if (tx) { rowsOf(tx.path).forEach((r) => r[0] && out.add(r[0])); sources.push(`${tx.m.name} > ${tx.t.name}`); continue; } const mm = findMod(a, x.g); if (mm) { mm.m.tabs.forEach((tt) => (tt.rows || []).forEach((r) => r[0] && out.add(r[0]))); sources.push(mm.m.name); continue; } if (SEY.D[a]) sources.push(SEY.D[a].name + ` (${dataStatus(a).label.toLowerCase()})`); else if (a === 'contacts') { rowsOf('personal.contacts.people').forEach((r) => out.add(r[0])); sources.push('Contacts'); } else if (a === 'places') { ['Columbus, OH', 'Dayton, OH', 'Hocking Hills State Park, OH', 'Gatlinburg, TN'].forEach((p) => out.add(p)); sources.push('Places (data.adamdemont.com)'); } }
    if (c[1].startsWith('ref:')) { const tb = c[1].slice(4); for (const y of TABS) if (y.t.table === tb) rowsOf(y.path).forEach((r) => r[0] && out.add(r[0])); for (const y of TABS) y.t.cols.forEach((cc, k) => { if (cc[1] === c[1]) (y.t.rows || []).forEach((r) => r[k] && out.add(r[k])); }); }
    return { list: [...out].filter((v) => typeof v === 'string' && v.length < 80).slice(0, 40), sources };
  }
  function addSheet(path) {
    const x = TABS.find((y) => y.path === path); const { t } = x; let filled = 0;
    const field = (c, k) => {
      const [name, type, label, help] = c; const id = 'f' + k; const req = hasF(c, 'req'); let val = PROFILE[name] || ''; if (!val && req && /^(date|datetime)$/.test(type) && isDateName(name)) val = type === 'date' ? today : today + 'T09:00'; if (val) filled++;
      const sug = suggestionsFor(x, c); let input;
      if (type === 'calc') return `<div class="field"><div class="l">${esc(label)}</div><div class="h">${ic('sparkles')} Seymour fills this in${help ? ': ' + esc(help) : '.'}</div></div>`;
      if (type.startsWith('pick:')) input = `<select class="input" id="${id}" name="${k}" ${req ? 'required' : ''}><option value=""></option>${type.slice(5).split('|').map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
      else if (type.startsWith('checks:')) input = type.slice(7).split('|').map((o, j) => `<label style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" name="${k}" value="${esc(o)}" id="${id}_${j}"> ${esc(o)}</label>`).join('');
      else if (type === 'bool') input = `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="${id}" name="${k}" value="Yes"> Yes</label>`;
      else if (type === 'long') input = `<textarea class="input" id="${id}" name="${k}" ${req ? 'required' : ''}>${esc(val)}</textarea>`;
      else if (type === 'rating') input = `<select class="input" id="${id}" name="${k}"><option value=""></option>${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join('')}</select>`;
      else { const it = { date: 'date', datetime: 'datetime-local', time: 'time', month: 'month', url: 'url', email: 'email', phone: 'tel', money: 'number', num: 'number', int: 'number', pct: 'number', year: 'number' }[type] || 'text'; input = `<input class="input" id="${id}" name="${k}" type="${it}" ${it === 'number' ? 'step="any" inputmode="decimal"' : ''} ${type === 'last4' ? 'maxlength="4" inputmode="numeric" pattern="[0-9A-Za-z]{4}"' : ''} ${req ? 'required' : ''} value="${esc(val)}" ${sug.list.length ? `list="dl${k}"` : ''} autocomplete="off">${sug.list.length ? `<datalist id="dl${k}">${sug.list.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}`; }
      return `<div class="field"><label class="l" for="${id}">${esc(label)}${req ? ' <span class="muted small">(needed)</span>' : ''}${hasF(c, 'priv') ? ' ' + ic('lock') : ''}${S.notes && hasF(c, 'new') ? ' <span class="badge warn">new</span>' : ''}</label>${input}${help ? `<div class="h">${esc(help)}</div>` : ''}${val && PROFILE[name] ? `<div class="fill">${ic('sparkles')} Filled from your profile</div>` : ''}${sug.sources.length ? `<div class="fill">${ic('sparkles')} Suggestions from ${esc(sug.sources.join(', '))}</div>` : ''}${type === 'last4' || /LastFour/.test(name) ? '<div class="h">Last four characters only. Seymour never keeps full numbers.</div>' : ''}</div>`;
    };
    const main = t.cols.map((c, k) => (hasF(c, 'adv') ? '' : field(c, k))).join(''); const more = t.cols.map((c, k) => (hasF(c, 'adv') ? field(c, k) : '')).join('');
    sheet(`Add ${aAn(thingName(t))}`, `<form data-form="add" data-arg="${esc(path)}"><p class="muted small">${esc(x.m.name)} &gt; ${esc(t.name)}. ${filled ? 'Some fields are already filled from what Seymour knows.' : ''}</p>${main}${more ? `<details class="more"><summary>More details</summary>${more}</details>` : ''}<div style="display:flex;gap:8px;margin-top:16px"><button class="btn pri">${ic('check')}Save</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>`, 'plus');
  }
  // tools that run on the sample data in the prototype
  const val = (path, col) => { const x = TABS.find((y) => y.path === path); const k = x.t.cols.findIndex((c) => c[0] === col); return rowsOf(path).map((r) => r[k] || ''); };
  const byCols = (path) => { const x = TABS.find((y) => y.path === path); return rowsOf(path).map((r) => Object.fromEntries(x.t.cols.map((c, k) => [c[0], r[k] || '']))); };
  const RUN = {
    'career.resume.build-resume': () => {
      const p = byCols('career.resume.contact')[0] || {}; const obj = byCols('career.resume.objectives').find((o) => o.IsDefault === 'Yes') || byCols('career.resume.objectives')[0] || {};
      const exp = byCols('career.resume.experience'); const acc = byCols('career.resume.accomplishments'); const cert = byCols('career.resume.certifications'); const sk = byCols('career.resume.skills');
      return `<div class="resume"><h1>${esc(p.FirstName)} ${esc(p.LastName)}</h1><div>${esc(p.PlaceKey)} · ${esc(p.Email)} · ${esc(p.Phone)}</div><h4>Summary</h4><div>${esc(obj.Summary || '')}</div><h4>Experience</h4>${exp.map((e) => `<div style="margin-bottom:8px"><b>${esc(e.JobTitle)}</b>, ${esc(e.OrganizationID)} · ${esc(e.PlaceKey)} · ${esc(e.StartDate)} to ${esc(e.EndDate || 'present')}<div>${esc(e.Description)}</div><ul style="margin:4px 0 0 18px;padding:0">${acc.filter((a) => a.PersonOrganizationID && a.PersonOrganizationID.includes(String(e.OrganizationID).split(' ')[0])).map((a) => `<li>${esc(a.Name)}</li>`).join('')}</ul></div>`).join('')}${cert.length ? `<h4>Certifications</h4>${cert.map((c) => `<div>${esc(Object.values(c).filter(Boolean).slice(0, 3).join(' · '))}</div>`).join('')}` : ''}${sk.length ? `<h4>Skills</h4><div>${sk.map((s) => esc(Object.values(s)[0])).join(', ')}</div>` : ''}</div><p style="margin-top:12px"><button class="btn" data-act="copy-resume">${ic('copy')}Copy as plain text</button> <span class="muted small">The real app also saves PDF and Word.</span></p>`;
    },
    'technology.apps.checkup': () => { const a = byCols('technology.apps.accounts'); const no = a.filter((x) => x.MFAEnabled !== 'Yes'); const sms = a.filter((x) => x.MFAMethod === 'SMS'); const br = a.filter((x) => x.Breached); return `<div class="out"><b>${a.length} accounts checked.</b>\n\nNo two-step sign-in: ${no.map((x) => x.OrganizationID).join(', ') || 'none'}\nText-message codes (switch to an app or passkey if offered): ${sms.map((x) => x.OrganizationID + ' (supports ' + x.Supports + ')').join(', ') || 'none'}\nIn a known breach: ${br.map((x) => x.OrganizationID + ': ' + x.Breached).join('; ') || 'none'}\n\nNext: change the breached password in your password manager, then turn on two-step sign-in. Seymour never sees the password; the Pwned Passwords check sends only 5 characters of a hash.</div>`; },
    'technology.systems.eol': () => `<div class="out">${byCols('technology.systems.systems').map((s) => `${s.HardwareItemID}: ${s.SoftwareVersionID}, security updates ${/Ended/.test(s.SupportEnds) ? 'ENDED ' : 'until '}${s.SupportEnds.replace('Ended ', '')}${s.UpgradeTo ? '\n   Next: ' + s.UpgradeTo : ''}`).join('\n')}</div>`,
    'personal.contacts.reach-out': () => { const p = byCols('personal.contacts.people').filter((x) => x.ReachOutEveryDays); return `<div class="out">${p.map((x) => { const days = Math.round((Date.now() - Date.parse(x.LastContact)) / 864e5); return `${x.PersonID}: last contact ${days} days ago (every ${x.ReachOutEveryDays} days) ${days >= +x.ReachOutEveryDays ? '→ due now' : '→ not yet'}`; }).join('\n')}</div>`; },
    'personal.tasks.suggested': () => { const s = []; for (const g of GROUPS) (g.rules || []).forEach((r) => s.push(`${g.name}: when ${r.when} → ${r.then[0]}`)); return `<div class="out">${esc(s.slice(0, 25).join('\n'))}\n… and ${Math.max(0, s.length - 25)} more rules.</div>`; },
    'finances.expenses.budget': null,
  };
  function toolSheet(ref) {
    const [gid, mid, tid] = ref.split('.'); const mm = MOD[gid + '.' + mid]; const tl = mm && (mm.m.tools || []).find((x) => x.id === tid); if (!tl) return;
    const uses = (tl.uses || []).map((u) => { const tx = findTab(u, mm.g, mm.m); if (tx) return `<a class="chip" href="#m--${tx.g.id}--${tx.m.id}--${tx.t.id}" data-act="close">${ic(tx.m.icon)}${esc(tx.m.name)} &gt; ${esc(tx.t.name)}</a>`; const m2 = findMod(u, mm.g); if (m2) return `<a class="chip" href="#m--${m2.g.id}--${m2.m.id}" data-act="close">${ic(m2.m.icon)}${esc(m2.m.name)}</a>`; const d = SEY.D[u]; return d ? `<span class="chip">${ic('database')}${esc(d.name)} <span class="badge ${dataStatus(u).cls}">${esc(dataStatus(u).label)}</span></span>` : ''; }).join('');
    const run = RUN[ref];
    let b = `<p>${esc(tl.about)}</p><p>${statusBadge(tl.status)}</p>${uses ? `<h3>Uses</h3><div class="chips">${uses}</div>` : ''}`;
    b += run ? `<h3 style="margin-top:16px">Result from your sample data</h3>${run()}` : `<div class="note small" style="margin-top:16px">${ic('info')} In the prototype this tool shows what it will do. ${tl.status === 'key' ? 'It works once its key is added on the Connections page.' : tl.status === 'premium' ? 'It is a Premium idea.' : 'It runs on your own records in the real app.'}</div>`;
    sheet(tl.name, b, 'wrench');
  }
  function quickAdd() {
    const picks = ['personal.tasks.all', 'personal.notes.notes', 'personal.calendar.agenda', 'personal.contacts.people', 'finances.expenses.bills', 'health.medical.appointments', 'food.nutrition.log', 'career.jobs.applications', 'technology.devices.devices', 'nature.fauna.sightings', 'personal.journal.entries'].filter((p) => TABS.find((x) => x.path === p));
    sheet('Add', `<div class="grid">${picks.map((p) => { const x = TABS.find((y) => y.path === p); return `<button class="card" data-act="add" data-arg="${p}"><div class="t">${ic(x.m.icon)} ${esc(x.t.name === x.m.name ? x.m.name : x.m.name + ': ' + x.t.name)}</div></button>`; }).join('')}</div>`, 'plus');
  }

  // ---------------------------------------------------------------- render + events
  function render() {
    const { parts, q } = route(); const [a, b, c, d] = parts; const cur = a === 'm' ? `#m--${b}--${c}` : a === 'g' ? `#g--${b}` : a ? '#' + a : '#today'; LASTCUR = cur;
    let body;
    if (!a) body = pageToday(); else if (a === 'g') body = pageGroup(b); else if (a === 'm') body = pageModule(b, c, d); else if (a === 'connections') body = pageConnections(); else if (a === 'help') body = pageHelp(q); else if (a === 'design') body = pageDesign(); else if (a === 'search') body = pageSearch(q); else body = notFound();
    const title = a === 'm' && MOD[b + '.' + c] ? MOD[b + '.' + c].m.name : a === 'g' ? (GROUPS.find((x) => x.id === b) || {}).name : { connections: 'Connections', help: 'Free help', design: 'How it was designed', search: 'Search' }[a] || 'Today';
    frame(cur, body, title);
  }
  function toast(msg) { const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }
  function addRow(path, row) { (S.added[path] ||= []).push(row); save(); }
  document.addEventListener('click', (e) => {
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
    if (act === 'quickadd') { quickAdd(); return; }
    if (act === 'tool') { toolSheet(arg); return; }
    if (act === 'copy-resume') { const txt = $('.resume').innerText; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Résumé copied as plain text'), () => toast('Copy is blocked here; select the text instead')); return; }
    if (act === 'accept' || act === 'dismiss') { const sg = []; for (const g of GROUPS) (g.rules || []).slice(0, 2).forEach((r, i) => sg.push({ id: g.id + i, r })); const s = sg.find((x) => x.id === arg); if (act === 'accept' && s && !S.done[arg]) { S.done[arg] = 1; addRow('personal.tasks.all', [s.r.then[0], '', today, '', 'Medium', '', '', '', '', 'Not Started', '']); toast('Task added to Tasks'); } else { S.dismissed[arg] = 1; } save(); render(); return; }
    if (act === 'follow' || act === 'note') { const [p, i] = arg.split('|'); const x = TABS.find((y) => y.path === p); const r = rowsOf(p)[+i]; const name = titleOf(x.t, r); if (act === 'follow') addRow('personal.tasks.all', ['Follow up: ' + name, '', today, '', 'Medium', '', '', '', '', 'Not Started', '']); else addRow('personal.notes.notes', ['About ' + name, '', `${x.m.name} > ${x.t.name}: ${name}`, '', '', 'Markdown', '']); closeSheet(); toast(act === 'follow' ? 'Task added to Tasks' : 'Note added to Notes'); return; }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#layer').innerHTML) closeSheet(); if (e.key === 'Enter' && e.target.matches('tr[data-rec]')) { const [p, i] = e.target.dataset.rec.split('|'); recordSheet(p, +i); } });
  document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.key; if (k) { S.keys[k] = e.target.checked; save(); toast(e.target.checked ? k + ' marked added' : k + ' marked missing'); } });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
    if (f.dataset.form === 'search') { Q = String(new FormData(f).get('q') || ''); if (location.hash === '#search') render(); else location.hash = '#search'; return; }
    if (f.dataset.form === 'add') { const path = f.dataset.arg; const x = TABS.find((y) => y.path === path); const fd = new FormData(f); const row = x.t.cols.map((c, k) => (c[1] === 'calc' ? '' : fd.getAll(String(k)).filter(Boolean).join(', ').replace('T', ' '))); addRow(path, row); closeSheet(); location.hash = `#m--${x.g.id}--${x.m.id}--${x.t.id}`; render(); toast(`Saved to ${x.m.name} > ${x.t.name}`); }
  });
  window.addEventListener('hashchange', () => { closeSheet(); document.querySelectorAll('.side-scrim').forEach((n) => n.remove()); render(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!S.theme) render(); });
  render();
})();
