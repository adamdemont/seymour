// Moving things by hand: an event to another day, a task onto an hour, the lines of a list, and the clock for one task. Everything here also works from the keyboard and by tapping.
import { app, html, useEffect, useRef, useState, Icon, toast } from '../ui/base.js';
import { saveFrom } from '../core/query.js';
import { addTo, asDay, at, clock, daysBetween, dow, minutesOf, niceTime, occurrences } from './events.js';

/** The rows that move an event from one day to another, at the same time. Only that date of a repeating one moves. Null when it isn't on that day. */
export function moveRows(s, id, from, to) {
  const e = s.get('CalendarEvents', id); if (!e || from === to || !/^\d{4}-\d\d-\d\d$/.test(to ?? '')) return null; const n = daysBetween(from, to); const shift = (ms) => (ms ? at(addTo(asDay(ms), n, 'day'), minutesOf(ms)) : null);
  if (!e.RecurrenceRule) return [{ table: 'CalendarEvents', id: e.ID, set: { StartAt: e.IsAllDay ? e.StartAt + n * 864e5 : shift(e.StartAt), EndAt: e.EndAt ? (e.IsAllDay ? e.EndAt + n * 864e5 : shift(e.EndAt)) : null, FileVersion: (e.FileVersion ?? 0) + 1 } }];
  const x = occurrences(s, from, from).find((o) => o.e.ID === e.ID && o.day === from); if (!x) return null; const start = at(to, minutesOf(x.at ?? e.StartAt)); return [{ table: 'CalendarEventChanges', id: x.change?.ID ?? null, set: { CalendarEventID: e.ID, ...(x.change ? {} : { OriginalStartAt: at(x.orig, minutesOf(e.StartAt)) }), ChangeType: 'Moved', NewStartAt: start, NewEndAt: e.EndAt ? start + (e.EndAt - e.StartAt) : null } }];
}
/** May it be dragged? Events of a calendar you follow come back on their own day, so they stay put. */
export const canMove = (s, e) => s.get('Calendars', e?.CalendarID)?.CalendarKind !== 'Subscribed' && !s.isShut('CalendarEvents', e);
export function moveDay(id, from, to) { const s = app.store; const rows = moveRows(s, id, from, to); if (!rows) return; const e = s.get('CalendarEvents', id); try { saveFrom(s, { name: 'Move an event' }, rows); toast(`${s.title('CalendarEvents', e)} is now on ${dow(to)}.${e.RecurrenceRule ? ' The other dates stay.' : ''}`, { undo: true }); } catch (x) { toast(x.message); } }
const KIND = 'text/x-seymour-event';
/** Props for an event line, and for a day it can land on. */
export const dragEvent = (x, day) => (x.move && day === x.days[0] ? { draggable: true, onDragStart: (e) => { e.dataTransfer.setData(KIND, JSON.stringify([x.move, day])); e.dataTransfer.setData('text/plain', x.title); e.dataTransfer.effectAllowed = 'move'; } } : {});
export const dropDay = (day) => ({ onDragOver: (e) => { if ([...e.dataTransfer.types].includes(KIND)) { e.preventDefault(); e.currentTarget.classList.add('dropin'); } }, onDragLeave: (e) => e.currentTarget.classList.remove('dropin'), onDrop: (e) => { e.currentTarget.classList.remove('dropin'); const d = e.dataTransfer.getData(KIND); if (!d) return; e.preventDefault(); try { const [id, from] = JSON.parse(d); moveDay(Number(id), from, day); } catch { /* something else was dropped */ } } });

/* ---- Lines in any order ---- */
/** The new order after one line moves. */
export const reorder = (l, from, to) => { const out = [...l]; const [x] = out.splice(from, 1); out.splice(Math.max(0, Math.min(out.length, to)), 0, x); return out; };
/** Drag by the handle, or use the two buttons. items: [{ id, label, note }]; onOrder(ids) saves. */
export function Sorter({ items, onOrder, name }) {
  const [drag, setDrag] = useState(null); const box = useRef(); const l = drag ? reorder(items, drag.from, drag.to) : items; const say = (ids) => onOrder(ids.map((x) => x.id));
  const over = (y) => { const rows = [...box.current.children]; let n = 0; for (const r of rows) { const b = r.getBoundingClientRect(); if (y > b.top + b.height / 2) n++; } return Math.min(items.length - 1, Math.max(0, n > drag.to ? n - 1 : n)); };
  const step = (i, d) => { const to = i + d; if (to < 0 || to >= items.length) return; say(reorder(items, i, to)); setTimeout(() => { const b = box.current?.children[to]?.querySelectorAll('button')[d < 0 ? 1 : 2]; (b?.disabled ? box.current?.children[to]?.querySelectorAll('button')[d < 0 ? 2 : 1] : b)?.focus(); }, 60); };
  return html`<ol class="sorter" ref=${box} aria-label=${name}>${l.map((x, i) => html`<li key=${x.id} class=${drag && items[drag.from].id === x.id ? 'held' : ''}><button type="button" class="grip" tabindex="-1" aria-hidden="true" onPointerDown=${(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag({ from: i, to: i }); }} onPointerMove=${(e) => { if (drag) { const to = over(e.clientY); if (to !== drag.to) setDrag({ ...drag, to }); } }} onPointerUp=${() => { if (drag && drag.to !== drag.from) say(reorder(items, drag.from, drag.to)); setDrag(null); }} onPointerCancel=${() => setDrag(null)}><${Icon} name="grip-vertical" size=${18} /></button><span>${x.label}${x.note && html`<small>${x.note}</small>`}</span><button type="button" class="iconb" aria-label=${`Move ${x.label} up`} disabled=${i === 0} onClick=${() => step(i, -1)}><${Icon} name="chevron-up" size=${18} /></button><button type="button" class="iconb" aria-label=${`Move ${x.label} down`} disabled=${i === l.length - 1} onClick=${() => step(i, 1)}><${Icon} name="chevron-down" size=${18} /></button></li>`)}</ol>`;
}
/** The lines of one list, saved as they are moved. */
export const ListOrder = ({ items, name }) => html`<${Sorter} items=${items} name=${name} onOrder=${(ids) => { const s = app.store; const rows = ids.map((id, i) => ({ table: 'ListItems', id, set: { SortOrder: i + 1 } })).filter((r) => s.get('ListItems', r.id).SortOrder !== r.set.SortOrder); if (rows.length) { saveFrom(s, { name: 'Put a list in order' }, rows); toast('Moved.', { undo: true }); } }} />`;

/* ---- A task onto an hour ---- */
const BLOCK = 'text/x-seymour-task';
/** The rows that block time for one task. */
export const blockRows = (s, task, day, minutes, cal) => { const start = at(day, minutes); const old = s.where('CalendarEvents', (e) => e.IsTimeBlock && e.EntityType === 'Tasks' && e.EntityKey === task.Key && asDay(e.StartAt) === day)[0]; return [{ table: 'CalendarEvents', id: old?.ID ?? null, set: { ...(old ? {} : { CalendarID: cal, Title: `Time for: ${task.Name}`, EventKind: 'Work', IsTimeBlock: 1, IsFlexible: 1, EntityType: 'Tasks', EntityKey: task.Key, LifeArea: task.LifeArea ?? null }), StartAt: start, EndAt: start + (old?.EndAt ? old.EndAt - old.StartAt : Math.max(15, Math.min(240, task.EstimateMinutes ?? 30)) * 6e4) } }, { table: 'Tasks', id: task.ID, set: { DoOnDate: day } }]; };
export function HourPlan({ day, tasks, from, to, cal }) {
  const s = app.store; const plans = occurrences(s, day, day).filter((x) => x.at && x.day === day); const hours = Array.from({ length: Math.max(1, Math.ceil((to - from) / 60)) }, (_, i) => Math.floor(from / 60) * 60 + i * 60).filter((m) => m < 1440); const put = (id, m) => { const k = s.get('Tasks', Number(id)); if (!k || !Number.isFinite(m)) return; try { saveFrom(s, { name: 'Block time' }, blockRows(s, k, day, m, cal)); toast(`${k.Name}: ${niceTime(at(day, m))}.`, { undo: true }); } catch (e) { toast(e.message); } };
  const drop = (m) => ({ onDragOver: (e) => { if ([...e.dataTransfer.types].includes(BLOCK)) { e.preventDefault(); e.currentTarget.classList.add('dropin'); } }, onDragLeave: (e) => e.currentTarget.classList.remove('dropin'), onDrop: (e) => { e.currentTarget.classList.remove('dropin'); const id = e.dataTransfer.getData(BLOCK); if (id) { e.preventDefault(); put(id, m); } } }); const hold = (id) => ({ draggable: true, onDragStart: (e) => { e.dataTransfer.setData(BLOCK, String(id)); e.dataTransfer.effectAllowed = 'move'; } });
  const left = tasks.filter((k) => !plans.some((x) => x.e.IsTimeBlock && x.e.EntityKey === k.Key));
  return html`<div class="hplan"><ul class="htasks" aria-label="Tasks to place">${left.length ? left.map((k) => html`<li key=${k.ID} ...${hold(k.ID)}><span>${k.Name}<small>${k.EstimateMinutes ?? 30} min</small></span><label><span class="sr">When to do ${k.Name}</span><select value="" onChange=${(e) => { if (e.target.value) put(k.ID, Number(e.target.value)); }}><option value="">Pick an hour</option>${hours.flatMap((m) => [m, m + 30]).map((m) => html`<option value=${m}>${niceTime(at(day, m))}</option>`)}</select></label></li>`) : html`<li>Every task has its time.</li>`}</ul>
    <ol class="hours" aria-label=${`Hours of ${dow(day)}`}>${hours.map((m) => html`<li key=${m} ...${drop(m)}><time>${niceTime(at(day, m))}</time><div>${plans.filter((x) => minutesOf(x.at) >= m && minutesOf(x.at) < m + 60).map((x) => { const k = x.e.IsTimeBlock && s.byKey('Tasks', x.e.EntityKey); return html`<span class=${k ? 'mine' : ''} ...${k ? hold(k.ID) : {}}>${x.title}<small>${niceTime(x.at)}${x.end ? ` to ${niceTime(x.end)}` : ''}</small></span>`; })}</div></li>`)}</ol></div>`;
}

/* ---- The clock for one task ---- */
const run = { task: null, from: 0, held: 0, began: 0 };
/** When this sitting began, or null. A sitting saved after that has used up the clock. */
export const beganAt = (id) => (run.task === id && run.began ? run.began : null);
/** Whole minutes on the clock for a task, or 0. */
export const minutesOn = (id) => (run.task === id ? Math.round((run.held + (run.from ? clock.now() - run.from : 0)) / 6e4) : 0);
export const secondsOn = (id) => (run.task === id ? Math.floor((run.held + (run.from ? clock.now() - run.from : 0)) / 1000) : 0);
export function setClock(id, on) { if (run.task !== id) Object.assign(run, { task: id, from: 0, held: 0, began: 0 }); if (on && !run.from) { run.from = clock.now(); run.began ||= run.from; } if (!on && run.from) { run.held += clock.now() - run.from; run.from = 0; } }
export const clearClock = () => Object.assign(run, { task: null, from: 0, held: 0, began: 0 });
export function TaskClock({ task, guess }) {
  const [, tick] = useState(0); const on = run.task === task && !!run.from; useEffect(() => { if (!on) return undefined; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [on, task]); const n = secondsOn(task); const flip = (x) => { setClock(task, x); app.redraw?.(); tick((y) => y + 1); }; const other = run.task && run.task !== task && run.from ? app.store.get('Tasks', run.task) : null;
  return html`<div class="tclock"><span class="big" role="timer" aria-label="Time on this task">${Math.floor(n / 3600) ? `${Math.floor(n / 3600)}:` : ''}${String(Math.floor(n / 60) % 60).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}</span><button type="button" onClick=${() => flip(!on)}><${Icon} name=${on ? 'pause' : 'play'} size=${17} />${on ? 'Pause' : n ? 'Go on' : 'Start the clock'}</button>${n > 0 && !on && html`<button type="button" class="tiny" onClick=${() => { clearClock(); app.redraw?.(); tick((y) => y + 1); }}>Start over</button>`}${on && guess > 0 && n > guess * 60 && html`<small>Past your ${guess} minute guess. Stop, or go on.</small>`}${other && html`<small>The clock is running on ${other.Name}. Starting here ends it.</small>`}</div>`;
}
