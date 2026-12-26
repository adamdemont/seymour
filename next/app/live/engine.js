// Keeps the saved copies of outside facts fresh: on opening, every few minutes while Seymour is on screen, and when someone presses Update.
// A job says what it needs (one subject at a time), how often, how to ask, and where the answer goes. Nothing runs in the sample family, offline, or for a service switched off.
import { clock } from '../core/dates.js';
import { keeper } from './keep.js';
import { net, NoAnswer, online, quietly, serviceOf } from './net.js';

export const SETTING = 'live-checked'; const MIN = 6e4;
export class Live {
  constructor(store, jobs, { ask = net(store), wait = (ms) => new Promise((r) => { setTimeout(r, ms); }) } = {}) { this.s = store; this.jobs = jobs; this.ask = ask; this.wait = wait; this.busy = new Set(); this.listeners = new Set(); this.byTool = new Map(); for (const j of jobs) for (const t of j.tools ?? []) this.byTool.set(t, [...(this.byTool.get(t) ?? []), j]); try { this.log = JSON.parse(store.one('Settings', { SettingKey: SETTING })?.SettingValue ?? '{}'); } catch { this.log = {}; } }
  tell() { for (const f of this.listeners) f(); }
  /** { at, ok, why, kind } of the last try. */
  last(j, x) { return this.log[`${j.id}|${x.key}`] ?? null; }
  /** Due when never asked, when the answer is old, or 15 minutes after a try that failed. */
  due(j, x) { const l = this.last(j, x); if (!l) return true; const age = clock.now() - l.at; return age < 0 || age >= (l.ok || l.kind === 'none' ? j.every : Math.min(j.every, l.kind === 'key' ? 1440 : 15)) * MIN; }
  isOn(j) { return !!serviceOf(this.s, j.service)?.IsOn; }
  remember() {
    const known = new Set(this.jobs.flatMap((j) => j.needs(this.s).map((x) => `${j.id}|${x.key}`))); for (const k of Object.keys(this.log)) if (!known.has(k) && this.log[k].at < clock.now() - 60 * 864e5) delete this.log[k];
    const kept = this.s.where('Settings', { SettingKey: SETTING }, { trashed: true }); const old = kept.find((r) => r.Key === SETTING) ?? kept[0]; const set = { SettingValue: JSON.stringify(this.log) }; quietly(this.s, () => { for (const r of kept) if (r !== old) this.s.drop('Settings', r.ID); this.s.save('Settings', old ? set : { SettingKey: SETTING, SettingLabel: 'When outside facts were last checked', DataType: 'Text', Description: 'Kept by Seymour, so it asks no more than it needs to.', Scope: 'This device', ...set }, old ? { id: old.ID } : { key: SETTING }); });
  }
  async run(j, x) {
    const k = `${j.id}|${x.key}`; if (this.busy.has(k)) return null; this.busy.add(k); this.tell(); let out;
    try { const a = await j.get(this.ask, x, this.s); if (this.stopped) return null; quietly(this.s, () => { const now = j.needs(this.s).find((y) => y.key === x.key) ?? null; if (now) j.keep(this.s, now, a, keeper(this.s)); }); out = { at: clock.now(), ok: 1 }; } catch (e) { if (this.stopped) return null; if (!(e instanceof NoAnswer)) console.error(j.id, e); out = { at: clock.now(), ok: 0, kind: e.kind ?? 'failed', why: e instanceof NoAnswer ? e.message : 'Seymour could not read the answer.' }; }
    if (out.kind !== 'offline' && out.kind !== 'off') { this.log[k] = out; this.remember(); } this.busy.delete(k); this.tell(); return out;
  }
  /** Everything that is due, one question at a time, so nothing else has to wait. */
  async round() {
    if (this.going || !online()) return; this.going = true;
    try { for (const j of this.jobs) { if (j.onlyAsked || !this.isOn(j)) continue; let n = 0; for (const x of j.needs(this.s)) { if (!online() || this.stopped) return; if (!this.due(j, x)) continue; if (++n > (j.atMost ?? 20)) break; const r = await this.run(j, x); if (r?.kind === 'busy' || r?.kind === 'offline') return; await this.wait(150); } } } finally { this.going = false; }
  }
  /** The Update button: these jobs now, whatever their age. */
  async now(jobs, only = null) { const out = []; for (const j of jobs) for (const x of j.needs(this.s).filter((y) => !only || y.row?.ID === only || y.key === only).slice(0, 8)) out.push(await this.run(j, x)); return out; }
  start() {
    // Something saved while a round is on its way may belong to a job the round has already passed, so another round follows. Seymour's own saves say null and don't count.
    let missed = false; const tick = () => { if (!document.hidden && !this.stopped) this.round().catch((e) => console.error(e)).finally(() => { if (missed && !this.going) { missed = false; heard(); } }); }; let soon = setTimeout(tick, 1200); const each = setInterval(tick, 5 * MIN); const heard = (...a) => { if (this.stopped) return; if (this.going) { if (a[0] !== null) missed = true; return; } clearTimeout(soon); soon = setTimeout(tick, 1500); }; this.s.listeners.add(heard); document.addEventListener('visibilitychange', tick); addEventListener('online', tick);
    /** Nothing is asked or saved once the library is closed, even when an answer was on its way. */
    this.stop = () => { this.stopped = true; clearTimeout(soon); clearInterval(each); this.s.listeners.delete(heard); this.listeners.clear(); document.removeEventListener('visibilitychange', tick); removeEventListener('online', tick); };
  }
}
