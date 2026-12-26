// The training plan keeps every promise it prints: checked for every length from 4 to 30 weeks, 5K to marathon, on the plan itself and on the page and saved rows.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { racePlan, weeksNeeded, SHARE, LEAST } from '../app/modules/race.js'; import { Store, loadSample } from '../app/core/store.js'; import { runTool, toolFields } from '../app/core/query.js'; import { addTo, today } from '../app/core/dates.js';
const EVENTS = [3.1, 6.2, 10, 13.1, 20, 26.2]; const LONG = [0.5, 1, 2, 3.1, 5, 7.3, 10, 14, 16, 20, 26];
const near = (a, b) => a <= b + 1e-6;
/** The printed limits, written out again here on purpose: 10 percent, or half a mile (half a mile for each day out, over a week). */
const limits = (weeks, per, id) => {
  let far = null; let big = null; let streak = 0;
  weeks.forEach((w, i) => {
    if (w.kind === 'Event') return; const total = w.easy.reduce((a, b) => a + b, 0) + w.long;
    assert.equal(w.easy.length, per - 1, id); assert.ok(near(total, w.total) && near(w.total, total), `${id} adds up`); assert.ok(Math.min(w.long, ...w.easy) >= 0.5, `${id} no empty day`); assert.ok(Math.max(...w.easy) <= w.long, `${id} week ${i + 1}: the long day is the longest`);
    if (far !== null) { assert.ok(near(w.long, Math.max(far * 1.1, far + 0.5)), `${id} week ${i + 1}: long day ${far} to ${w.long}`); assert.ok(near(total, Math.max(big * 1.1, big + 0.5 * per)), `${id} week ${i + 1}: week ${big} to ${total}`); if (weeks[i - 1].kind === 'Lighter') assert.ok(near(w.long, far) && near(total, big), `${id} week ${i + 1}: back, not past`); }
    assert.ok(near(w.long / total, SHARE[per]), `${id} week ${i + 1}: share ${w.long / total}`);
    if (w.kind === 'Lighter') { assert.ok(w.long < far || far === 0.5, `${id} week ${i + 1}: lighter`); assert.ok(total <= big * 0.9 || big <= 4, `${id} week ${i + 1}: week lighter, ${big} to ${total}`); }
    streak = ['Lighter', 'Ease'].includes(w.kind) ? 0 : streak + 1; assert.ok(streak <= 4, `${id} week ${i + 1}: ${streak} weeks without a lighter one`);
    far = Math.max(far ?? 0, w.long); big = Math.max(big ?? 0, total);
  });
};
test('every plan from 4 to 30 weeks keeps its limits, lighter weeks, share and taper', () => {
  let n = 0;
  for (const goal of EVENTS) for (const now of LONG) for (const per of goal >= 10 ? [3, 4, 5] : [2, 3, 4, 5]) for (const usual of [null, 6, 15, 30]) for (let weeks = 4; weeks <= 30; weeks++) {
    const p = racePlan({ goal, now, per, weeks, usual }); const id = `${goal} mi from ${now}, ${per} days, ${weeks} weeks, usual ${usual}`; const w = p.weeks; n++;
    assert.equal(w.length, weeks, id); limits(w, per, id); assert.ok(w[0].long <= Math.max(0.5, now), `${id} starts within reach`); if (usual) assert.ok(near(w[0].total, Math.max(usual * 1.1, usual + 0.5 * per)) || w[0].long === 0.5, `${id} week 1 fits the usual week`);
    const ease = goal >= 14 ? 2 : 1; assert.deepEqual(w.slice(-ease - 1).map((x) => x.kind), [...Array(ease).fill('Ease'), 'Event'], id); const peak = w.at(-ease - 2); assert.equal(peak.long, p.peak, `${id}: the longest day is right before the taper`);
    for (let i = weeks - ease - 1; i < weeks - 1; i++) assert.ok(w[i].long < w[i - 1].long || w[i - 1].long === 0.5, `${id}: eases every week`); assert.ok(near(w.at(-1).before, w.at(-2).total), `${id}: race week is the lightest`);
  }
  assert.ok(n > 20000);
});
test('time to spare gets a runner far enough, and too little time is called that', () => {
  assert.equal(racePlan({ goal: 26.2, now: 14, per: 4, weeks: 16 }).peak, 20); assert.equal(racePlan({ goal: 13.1, now: 6, per: 3, weeks: 24 }).peak >= 10.5, true); assert.ok(racePlan({ goal: 26.2, now: 3, per: 4, weeks: 16 }).peak < LEAST(26.2)); assert.ok(weeksNeeded({ goal: 26.2, now: 3, per: 4 }) > 30);
});
const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url)));
test('the page and the saved plan say the same as the plan', async () => {
  const store = new Store(json('data/tables.json')); loadSample(store, readdirSync(new URL('../sample/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
  const t = (await import('../app/modules/F03.js')).default.tools.find((x) => x.key === 'plan-to-event'); const base = Object.fromEntries(toolFields(store, t).map((f) => [f.key, f.default ?? f.sample ?? null]));
  for (const [miles, long, per] of [[3.1, 1, '2'], [3.1, 3.1, '3'], [6.2, 4, '3'], [13.1, 8, '4'], [26.2, 14, '3'], [26.2, 20, '5']]) for (let weeks = 4; weeks <= 30; weeks++) {
    const day = addTo(today(), weeks * 7, 'days'); const r = runTool(store, t, { ...base, miles, long, per, day }); const id = `${miles} from ${long}, ${weeks} weeks`; assert.ok(!/undefined|NaN/.test(JSON.stringify([r.headline, r.table, r.lines, r.steps])), id);
    if (/^Not enough time/.test(r.headline)) { assert.ok(!r.table && !r.save, id); continue; }
    assert.equal(r.table.rows.length, weeks, id); const days = r.save.rows.filter((x) => x.table === 'ProgramDays').map((x) => x.set);
    r.table.rows.forEach((row, i) => { const w = days.filter((d) => d.WeekNumber === i + 1); const sum = w.filter((d) => d.SessionType !== 'Race').reduce((a, d) => a + d.TargetMiles, 0); assert.equal(parseFloat(row[3]), sum, `${id} week ${i + 1} adds up`); assert.equal(parseFloat(row[2]), w.at(-1).TargetMiles, id); });
    assert.equal(days.at(-1).PlannedDate, day, id); assert.equal(new Set(days.map((d) => d.PlannedDate)).size, days.length, `${id}: one run a day`); assert.ok(days.every((d) => d.PlannedDate > today()), id);
  }
  assert.match(runTool(store, t, { ...base, miles: 26.2, per: '2' }).headline, /isn't enough/);
});
