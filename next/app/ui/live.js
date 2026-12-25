// The line under a tool that says where its outside facts come from and how old they are, with a way to ask again; and the box that looks something up when asked.
import { html, useState, useEffect, app, A, Icon, Empty, toast, go, link } from './base.js';
import { saveFrom } from '../core/query.js';
import { clock } from '../core/dates.js';
import { NoAnswer, online, quietly, serviceOf } from '../live/net.js';
import { keeper } from '../live/keep.js';
import { LOOKUPS } from '../live/lookups.js';
import { isSample } from '../core/starter.js';

export const ago = (at) => { const m = Math.round((clock.now() - at) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} ${m === 1 ? 'minute' : 'minutes'} ago` : m < 48 * 60 ? `${Math.round(m / 60)} ${Math.round(m / 60) === 1 ? 'hour' : 'hours'} ago` : `${Math.round(m / 1440)} days ago`; };
const names = (l) => [...new Set(l.map((j) => serviceOf(app.store, j.service)?.Name).filter(Boolean))].join(' and ');

const WHAT = { about: 'your county', forecast: 'your forecast', station: 'the weather near you', warnings: 'weather warnings' };
/** What it is getting, in a few words: "Getting your forecast..." while nothing has come yet, so an empty answer is never taken for "none". */
export const getting = (jobs, at) => (at ? 'Checking again...' : `Getting ${WHAT[jobs[0].id] ?? (jobs[0].name ? jobs[0].name.replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase()) : 'the answer')}...`);
/** What a tool is still waiting for, or null: true facts have been asked for and none have come. Its "none" would mean nothing yet. */
export function useWaiting(code, tool) {
  const live = app.live; const [, again] = useState(0); const jobs = live?.byTool.get(`${code}/${tool.key}`); useEffect(() => { if (!live || !jobs) return undefined; const f = () => again((n) => n + 1); live.listeners.add(f); return () => live.listeners.delete(f); }, [live, jobs]);
  if (isSample() || !jobs) return null; const on = jobs.filter((j) => live.isOn(j)); const all = on.flatMap((j) => j.needs(app.store).map((x) => live.last(j, x))); if (!all.length || all.some(Boolean)) return null;
  return !online() ? 'Not checked yet. There is no connection right now.' : live.going || on.some((j) => [...live.busy].some((k) => k.startsWith(`${j.id}|`))) ? getting(on, null) : 'Not checked yet.';
}
/** Automatic facts: "From the National Weather Service, 5 minutes ago." */
export function LiveLine({ code, tool }) {
  const live = app.live; const jobs = live?.byTool.get(`${code}/${tool.key}`); const [, again] = useState(0); useEffect(() => { if (!live) return undefined; const f = () => again((n) => n + 1); live.listeners.add(f); return () => live.listeners.delete(f); }, [live]);
  if (isSample() || !jobs) return null; const s = app.store; const on = jobs.filter((j) => live.isOn(j)); if (!on.length) return html`<p class="live"><${Icon} name="cloud-off" size=${16} /><span>${names(jobs)} is turned off. <${A} to="x-privacy">Turn it on in Privacy<//></span></p>`;
  const all = on.flatMap((j) => j.needs(s).map((x) => ({ j, x, l: live.last(j, x) }))); const miss = on.map((j) => (j.needs(s).length ? null : j.missing?.(s))).find(Boolean); if (!all.length) return miss ? html`<p class="live"><${Icon} name="info" size=${16} /><span>${miss}</span></p>` : null;
  const busy = [...live.busy].some((k) => on.some((j) => k.startsWith(`${j.id}|`))); const good = all.filter((q) => q.l?.ok); const bad = all.find((q) => q.l && !q.l.ok); const at = good.length ? Math.min(...good.map((q) => q.l.at)) : null;
  return html`<p class="live"><${Icon} name=${bad && !at ? 'cloud-off' : 'cloud-download'} size=${16} /><span role="status">${!online() ? `No connection right now.${at ? ` Last checked ${ago(at)}.` : ''}` : busy || (!at && !bad && live.going) ? getting(on, at) : !at && !bad ? 'Not checked yet.' : at ? `From ${names(on)}, ${ago(at)}.${bad ? ` ${bad.l.why}` : ''}` : bad.l.why}</span><button type="button" class="tiny" disabled=${busy || !online()} onClick=${() => live.now(on)}>Update</button></p>`;
}
/** Asked for by hand: one button, then a short list to pick from. */
export function LookUp({ code, tool, v, setV }) {
  const l = LOOKUPS.filter((q) => q.tools.includes(`${code}/${tool.key}`)); return l.length ? l.map((q) => html`<${One} key=${q.id} q=${q} tool=${tool} v=${v} setV=${setV} />`) : null;
}
function One({ q, tool, v, setV }) {
  const s = app.store; const [r, setR] = useState(null); const [busy, setBusy] = useState(false); let x; try { x = q.ask(v, s); } catch { x = null; } if (!x) return null; const service = serviceOf(s, q.service); const wait = x.say ?? (isSample() ? 'Looking things up is off in the sample family.' : !service?.IsOn ? `${service?.Name ?? 'This service'} is turned off in Privacy.` : !online() ? 'No connection right now.' : null); const fresh = !!r && r.key === x.key;
  const run = async () => {
    setBusy(true); try { const a = await q.get(app.live.ask, x, s); if (q.keep) quietly(s, () => q.keep(s, x, a, keeper(s))); setR({ key: x.key, at: clock.now(), ...(q.show ? q.show(a, s, x) : {}) }); } catch (e) { if (!(e instanceof NoAnswer)) console.error(q.id, e); setR({ key: x.key, why: e instanceof NoAnswer ? e.message : 'Seymour could not read the answer.' }); } setBusy(false);
  };
  const add = (i) => { try { if (i.set) { setV((o) => ({ ...o, ...i.set })); toast('Filled in above.'); return; } const rows = typeof i.rows === 'function' ? i.rows(s) : i.rows; const out = saveFrom(s, tool, rows); toast(`Saved ${s.title(out[0].table, out[0].row)}.`, { undo: true, action: { label: 'Open', run: () => go(link.row(out[0].table, out[0].row)) } }); setR((o) => ({ ...o, items: o.items.map((y) => (y === i ? { ...y, done: true } : y)) })); } catch (e) { toast(e.message); } };
  return html`<section class="lookup"><div class="saves"><button type="button" onClick=${run} disabled=${busy || !!wait}><${Icon} name="search" size=${17} />${busy ? 'Looking...' : q.label}</button><small>${wait ?? `From ${service.Name}. Sends ${(q.sends ?? service.WhatIsSent).replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase())}`}</small></div>
    <div aria-live="polite">${fresh && r.why && html`<p class="warn"><${Icon} name="cloud-off" size=${18} /><span>${r.why}</span></p>`}${fresh && !r.why && html`${r.headline && html`<p class="hl">${r.headline}</p>`}${r.lines?.length > 0 && html`<dl class="tl2">${r.lines.map((l) => html`<div><dt>${l.label}</dt><dd>${l.value}</dd>${l.note && html`<dd class="nt">${l.note}</dd>`}</div>`)}</dl>`}${(r.items || (r.none && !r.headline)) && (r.items?.length ? html`<ul class="rows">${r.items.map((i) => html`<li class="row"><span class="rmain"><span class="rt">${i.url ? html`<a href=${i.url} target="_blank" rel="noopener">${i.title}</a>` : i.title}</span>${i.sub && html`<span class="rs">${i.sub}</span>`}${i.note && html`<span class="rs">${i.note}</span>`}</span>${(i.rows || i.set) && (i.done ? html`<span class="okline"><${Icon} name="check" size=${16} />Saved</span>` : html`<button type="button" class="tiny" aria-label=${`${i.label ?? 'Save'}: ${i.title}`} onClick=${() => add(i)}>${i.label ?? 'Save'}</button>`)}</li>`)}</ul>` : html`<${Empty} icon="search-x">${r.none ?? 'Nothing found. Try fewer words.'}<//>`)}${(r.credit || q.credit) && html`<p class="bnote">${r.credit ?? q.credit}</p>`}`}</div></section>`;
}
