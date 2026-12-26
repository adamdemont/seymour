// The feed reader's own screen: sources with counts on the left, posts in the middle, the post itself on the right. Not a module.
import { app, html, useState, useEffect, useMemo, useRef, Icon, link, go, toast } from '../ui/base.js';
import { saveFrom } from '../core/query.js';
import { clock, nice } from '../core/dates.js';
import { GROUPS, ago, bodyOf, byline, cut, factsOf, folderOf, isUnread, lengthOf, linksOf, markRead, mins, newest, pl, readable, reasons, score, sourceName, sourceOf, textOf, unread, visible } from './feeds.js';


const VIEWS = [['new', 'Everything new'], ['best', 'Best first'], ['saved', 'Saved to read'], ['started', 'Started, not finished'], ['all', 'Read ones too']];
/** The posts one choice on the left shows. */
export function postsFor(s, pick) {
  const [k, x] = String(pick).split('|'); const id = Number(x);
  if (k === 'saved') return s.where('Posts', (p) => p.SavedAt && !p.DoneAt).sort((a, b) => b.SavedAt - a.SavedAt);
  if (k === 'started') return s.where('Posts', (p) => p.ProgressValue && !p.ReadAt && !p.DoneAt).sort(newest);
  if (k === 'all') return visible(s);
  const l = unread(s); if (k === 'best') { const n = new Map(l.map((p) => [p.ID, score(s, p)])); return l.sort((a, b) => n.get(b.ID) - n.get(a.ID)); }
  return k === 'folder' ? l.filter((p) => (folderOf(s, p)?.ID ?? 0) === id) : k === 'src' ? l.filter((p) => (sourceOf(s, p)?.ID ?? 0) === id) : k === 'kind' ? l.filter((p) => GROUPS[x]?.includes(p.PostType)) : l;
}
function rail(s) {
  const l = unread(s); const by = new Map(); for (const p of l) { const f = folderOf(s, p); const q = sourceOf(s, p); const F = by.get(f?.ID ?? 0) ?? { id: f?.ID ?? 0, name: f?.Name ?? 'No folder', n: 0, src: new Map() }; by.set(F.id, F); F.n++; const S = F.src.get(q?.ID ?? 0) ?? { id: q?.ID ?? 0, name: q?.Name ?? 'Saved by you', n: 0 }; F.src.set(S.id, S); S.n++; }
  return { total: l.length, folders: [...by.values()].sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || (a.name < b.name ? -1 : 1)), kinds: Object.keys(GROUPS).slice(1).map((k) => [k, l.filter((p) => GROUPS[k].includes(p.PostType)).length]).filter(([, n]) => n) };
}
/** The words on the page, without the title and byline the screen already shows, and with what you marked in color. */
function Body({ s, p, open }) {
  const all = readable(s, p, { open }).split('\n').slice(3).join('\n').replace(/\n\nYou marked:[\s\S]*$/, ''); const marks = s.where('Highlights', { EntityType: 'Posts', EntityKey: p.Key }).map((h) => h.Quote).filter(Boolean);
  const paint = (t) => { for (const m of marks) { const i = t.indexOf(m); if (i >= 0) return [...paint(t.slice(0, i)), html`<mark>${m}</mark>`, ...paint(t.slice(i + m.length))]; } return [t]; };
  return html`<div class="body">${all.split(/\n\n+/).map((x) => html`<p>${paint(x)}</p>`)}</div>`;
}
let voice = null; const hush = () => { voice = null; globalThis.speechSynthesis?.cancel(); };

export function FeedReader({ start }) {
  const s = app.store; const [pick, setPick] = useState('new'); const first = useMemo(() => postsFor(s, 'new').map((p) => p.ID), []); const [ids, setIds] = useState(first); const [cur, setCur] = useState(start ?? null); const [open, setOpen] = useState(!!start); const [cw, setCw] = useState(false); const [say, setSay] = useState(false); const [sel, setSel] = useState(''); const pane = useRef(); const listEl = useRef();
  const side = useMemo(() => rail(s), [app.ver, s.rev]); const l = ids.map((i) => s.get('Posts', i)).filter((p) => p && !p.TrashedAt); const p = cur ? s.get('Posts', cur) : null; const at = l.findIndex((x) => x.ID === cur);
  const put = (label, rows) => { saveFrom(s, { name: label }, rows); };
  const choose = (k) => { setPick(k); setIds(postsFor(s, k).map((x) => x.ID)); setCur(null); setOpen(false); listEl.current?.scrollTo?.(0, 0); };
  const show = (x) => { if (!x) return; hush(); setSay(false); setCw(false); setSel(''); setCur(x.ID); setOpen(true); pane.current?.scrollTo?.(0, 0); if (globalThis.innerWidth < 821) globalThis.scrollTo?.(0, 0); if (isUnread(x) && !(x.SavedAt && !x.DoneAt)) put(`Read ${cut(x.Name, 40)}`, markRead(s, x)); else if (!x.OpenedAt) put('Opened a post', [{ table: 'Posts', id: x.ID, set: { OpenedAt: clock.now() } }]); };
  const step = (d) => show(l[at < 0 ? (d > 0 ? 0 : l.length - 1) : at + d]);
  const nextNew = () => { const n = [...l.slice(at + 1), ...l.slice(0, Math.max(0, at))].find((x) => isUnread(x)); if (n) show(n); else { toast('That was the last one here. You are caught up.'); } };
  const keep = () => { if (!p) return; const on = p.SavedAt && !p.DoneAt; put(on ? 'Finished a saved post' : 'Saved a post', [{ table: 'Posts', id: p.ID, set: on ? { DoneAt: clock.now(), ReadAt: p.ReadAt ?? clock.now() } : { SavedAt: clock.now(), SavedBy: 'You', DoneAt: null } }]); toast(on ? 'Finished. It left your saved list.' : 'Saved to read.', { undo: true }); };
  const unreadIt = () => { if (!p) return; const u = isUnread(p); put(u ? 'Marked read' : 'Kept a post new', [{ table: 'Posts', id: p.ID, set: u ? { ReadAt: clock.now(), KeepUnread: 0 } : { KeepUnread: 1 } }]); };
  const allRead = () => { const x = l.filter((q) => isUnread(q)); if (!x.length) return; put(`Marked ${pl(x.length, 'post')} read`, x.map((q) => ({ table: 'Posts', id: q.ID, set: { ReadAt: clock.now(), KeepUnread: 0 } }))); toast(`${pl(x.length, 'post')} marked read.`, { undo: true }); };
  const less = () => { const src = sourceOf(s, p); if (!src) return; put(`Less from ${src.Name}`, [{ table: 'Sources', id: src.ID, set: { Priority: 'Less' } }]); toast(`Less from ${src.Name} from now on.`, { undo: true }); };
  const aloud = () => { if (say) { hush(); setSay(false); return; } const sp = globalThis.speechSynthesis; if (!sp || !globalThis.SpeechSynthesisUtterance) { toast('This browser cannot read aloud.'); return; } voice = new SpeechSynthesisUtterance(`${p.Name}. ${textOf(s, p)}`); voice.rate = 1.05; voice.onend = () => setSay(false); sp.cancel(); sp.speak(voice); setSay(true); };
  const markIt = () => { put('Marked a passage', [{ table: 'Highlights', set: { EntityType: 'Posts', EntityKey: p.Key, Quote: sel } }]); toast('Marked. It is with your highlights.', { undo: true }); setSel(''); globalThis.getSelection?.().removeAllRanges(); };
  useEffect(() => hush, []);
  useEffect(() => { const f = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open],.sheet')) return; const k = { j: () => step(1), k: () => step(-1), n: nextNew, s: keep, u: unreadIt, o: () => p?.PostURL && globalThis.open(p.PostURL, '_blank', 'noopener') }[e.key]; if (k) { e.preventDefault(); k(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  useEffect(() => { listEl.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  const tool = (k, set) => ({ href: `#${link.tool('K01', k)}`, onClick: () => { app.ui.preTool = { key: `K01/${k}`, set }; } });
  const Rail = (k, name, n, kid) => html`<button key=${k} class=${kid ? 'kid' : ''} aria-pressed=${pick === k} onClick=${() => choose(k)}><span>${name}</span>${n > 0 && html`<b>${n}</b>`}</button>`;
  const counts = { new: side.total, saved: postsFor(s, 'saved').length, started: postsFor(s, 'started').length }; const newHere = l.filter((x) => isUnread(x)).length; const d = p && s.one('SocialPostDetails', { PostID: p.ID });
  return html`<div class=${`rd ${open && p ? 'open' : ''}`}>
    <nav aria-label="What to read">${VIEWS.map(([k, n]) => Rail(k, n, counts[k]))}<h2>Folders and sources</h2>${side.folders.map((f) => [Rail(`folder|${f.id}`, f.name, f.n), ...(pick === `folder|${f.id}` || [...f.src.values()].some((q) => pick === `src|${q.id}`) || (f.id && f.src.size > 1) ? [...f.src.values()].sort((a, b) => b.n - a.n).map((q) => Rail(`src|${q.id}`, q.name, q.n, true)) : [])])}<h2>By kind</h2>${side.kinds.map(([k, n]) => Rail(`kind|${k}`, k, n))}</nav>
    <div class="rdl" ref=${listEl}><header><strong>${newHere ? `${pl(newHere, 'new post')}` : l.length ? 'All read' : 'Nothing here'}</strong><button onClick=${() => choose(pick)}><${Icon} name="refresh-cw" size=${15} />Refresh</button>${newHere > 0 && html`<button onClick=${allRead}><${Icon} name="check-check" size=${15} />Mark all read</button>`}</header>
      ${l.length ? html`<ol>${l.map((x) => { const len = lengthOf(s, x); return html`<li key=${x.ID} class=${isUnread(x) ? 'new' : ''}><button aria-current=${x.ID === cur} onClick=${() => show(x)}><i aria-hidden="true" /><div><small>${sourceName(s, x)}, ${ago(x.PublishedAt)}</small><strong>${x.Name}${isUnread(x) && html`<span class="sr"> (new)</span>`}</strong><span>${cut(x.Summary ?? textOf(s, x), 130)}</span><small>${x.PostType}${len ? `, ${mins(len)}` : ''}${x.SavedAt && !x.DoneAt ? ', saved' : ''}</small></div></button></li>`; })}</ol>` : (s.all('Feeds').length ? html`<p class="none">You are all caught up. Nothing else will load.</p>` : html`<div class="none"><p>You follow nothing yet.</p><p><a class="btn primary" href="#t-K01--packs">Pick a starter pack</a></p><p>Or <a href="#t-K01--follow">follow one site</a>, or <a href="#t-K01--bring">bring your feeds from another reader</a>.</p></div>`)}</div>
    <article class="rda" ref=${pane} aria-live="off" onMouseUp=${() => { const t = String(globalThis.getSelection?.() ?? '').trim(); setSel(t.length > 3 && t.length < 900 ? t : ''); }}>${!p ? html`<div class="none"><h2>Pick a post, or start at the top</h2><p>Opening one marks it read. Press <b>Next new one</b> to go straight through.</p><button class="primary" onClick=${nextNew}>Start reading</button></div>` : html`
      <div class="acts"><button class="rback" onClick=${() => setOpen(false)}><${Icon} name="chevron-left" size=${16} />Back</button>${sel && html`<button class="primary" onClick=${markIt}><${Icon} name="highlighter" size=${16} />Mark these words</button>`}<button onClick=${nextNew}><${Icon} name="arrow-right" size=${16} />Next new one</button><button aria-pressed=${!!(p.SavedAt && !p.DoneAt)} onClick=${keep}><${Icon} name="bookmark-plus" size=${16} />${p.SavedAt && !p.DoneAt ? 'Finished with it' : 'Save'}</button><button onClick=${unreadIt}>${isUnread(p) ? 'Mark read' : 'Keep new'}</button><button aria-pressed=${say} onClick=${aloud}><${Icon} name="volume-2" size=${16} />${say ? 'Stop' : 'Read aloud'}</button><a class="btn" ...${tool('make', { post: p.ID })}><${Icon} name="wand-sparkles" size=${16} />Make it a task</a></div>
      <h2>${p.Name}</h2><p class="by">${[sourceName(s, p), byline(s, p) === sourceName(s, p) ? null : byline(s, p), nice(p.PublishedAt, { short: true }), lengthOf(s, p) && mins(lengthOf(s, p))].filter(Boolean).join(', ')}</p>
      ${d?.ContentWarning && !cw ? html`<p class="warn"><${Icon} name="triangle-alert" size=${18} />Content warning: ${d.ContentWarning}. <button onClick=${() => setCw(true)}>Show it</button></p>` : html`<${Body} s=${s} p=${p} open=${true} />`}
      ${linksOf(s, p).length > 0 && html`<ul class="links">${linksOf(s, p).map((x) => html`<li><a href=${x.url} target="_blank" rel="noopener"><${Icon} name="external-link" size=${15} />${x.label}</a></li>`)}</ul>`}
      <details><summary>Why this post is here</summary><ul class="why">${reasons(s, p).slice(0, 5).map((r) => html`<li>${r.why}</li>`)}</ul><div class="acts" style="position:static;border:0">${sourceOf(s, p) && html`<button onClick=${less}>Less from ${sourceName(s, p)}</button>`}<a class="btn" ...${tool('mute', {})}>Mute a word</a><a class="btn" ...${tool('why', { post: p.ID })}>Change what counts</a></div></details>
      <details><summary>Details and who it is about</summary><dl>${factsOf(s, p).filter((x) => x.label !== 'From').map((x) => html`<dt>${x.label}</dt><dd>${x.value}${x.note && html`<br /><small>${x.note}</small>`}</dd>`)}</dl><div class="acts" style="position:static;border:0"><a class="btn" ...${tool('around', { post: p.ID })}>See more around it</a><a class="btn" ...${tool('share', { post: p.ID })}>Send it to someone</a><button onClick=${() => go(link.row('Posts', p))}>Notes, tags and files</button></div></details>`}</article></div>
    <p class="rdkeys">Keys: <kbd>j</kbd> next, <kbd>k</kbd> back, <kbd>n</kbd> next new one, <kbd>s</kbd> save, <kbd>u</kbd> keep new, <kbd>o</kbd> open the page.${' '}Select any words to mark them.</p>`;
}
