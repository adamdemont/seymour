// Only what you use: pages turned off by hand, pages that don't fit the household, and Simple. Nothing with records in it goes missing by itself.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { pagesOf, toolsOf, choices, turned, showEvery, hiddenPages, findPages, tabsKey, yours } from '../app/core/tabs.js'; import { starter } from '../app/core/starter.js'; import { toolsFor } from '../app/core/goals.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); const tables = () => json('data/tables.json'); const files = readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`));
const mods = {}; for (const f of readdirSync(new URL('app/modules/', dir))) if (/^([A-Z]\d\d|X)\.js$/.test(f)) { const m = (await import(new URL(`app/modules/${f}`, dir))).default; mods[m.code ?? 'X'] = m; }
const family = () => { const s = new Store(tables()); loadSample(s, files, () => {}); return s; };
const fresh = () => { const s = new Store(tables()); const rows = {}; for (const [n, r] of starter(tables(), files.flatMap((f) => Object.entries(f).filter(([, l]) => Array.isArray(l)).flatMap(([n2, l]) => l.map((x) => [n2, x]))))) (rows[n] ??= []).push(r); loadSample(s, [rows], () => {}); return s; };
const put = (s, code, x) => { const r = s.one('Settings', { SettingKey: tabsKey(code) }); s.save('Settings', { SettingKey: tabsKey(code), SettingLabel: 'Pages', Description: 'Pages', SettingValue: JSON.stringify(x) }, { id: r?.ID ?? null }); }; const on = (s, code, o) => pagesOf(s, mods[code], o).filter((x) => x.on).map((x) => x.tab.id);
test('the sample family sees every page and tool', () => { const s = family(); assert.deepEqual(hiddenPages(s, mods), []); for (const m of Object.values(mods)) assert.equal(toolsOf(s, m).length, m.tools.length); });
test('turning pages off and on, and Show all', () => {
  const s = family(); put(s, 'D02', turned(s, 'D02', 'challenges', false)); assert.ok(!on(s, 'D02').includes('challenges')); assert.equal(pagesOf(s, mods.D02).find((x) => x.tab.id === 'challenges').why, 'you'); assert.deepEqual(hiddenPages(s, mods).map((x) => x.code), ['D02']);
  put(s, 'D02', turned(s, 'D02', 'challenges', true)); assert.ok(on(s, 'D02').includes('challenges')); for (const t of mods.D02.tabs) put(s, 'D02', turned(s, 'D02', t.id, false)); assert.equal(on(s, 'D02').length, 1); put(s, 'D02', showEvery(mods.D02)); assert.equal(on(s, 'D02').length, mods.D02.tabs.length);
  s.save('Settings', { SettingValue: 'not json' }, { id: s.one('Settings', { SettingKey: 'tabs-D02' }).ID }); assert.deepEqual(choices(s, 'D02'), {});
});
test('a page that does not fit starts off, and comes back by itself', () => {
  const s = fresh(); assert.ok(!on(s, 'G02', { simple: false }).includes('kids')); assert.ok(!on(s, 'C11', { simple: false }).includes('auditions'));
  s.save('People', { FirstName: 'Pip', Birthdate: '2020-05-05' }); assert.ok(on(s, 'G02', { simple: false }).includes('kids')); assert.ok(on(s, 'B01', { simple: false }).includes('support'));
  const h = s.save('Homes', { Name: 'Flat', HomeType: 'Apartment', Ownership: 'Rent', HasYard: 0 }); assert.ok(!on(s, 'J04', { simple: false }).includes('yard')); assert.ok(on(s, 'G01', { simple: false }).includes('lease')); assert.ok(!on(s, 'D09', { simple: false }).includes('property'));
  s.save('Homes', { HomeType: 'House', Ownership: 'Own', HasYard: 1 }, { id: h.ID }); assert.ok(on(s, 'J04', { simple: false }).includes('yard')); assert.ok(!on(s, 'G01', { simple: false }).includes('lease'));
});
test('no page with records in it is hidden for not fitting', () => { for (const s of [family(), fresh()]) for (const m of Object.values(mods)) for (const x of m.tabs ? pagesOf(s, m, { simple: false }) : []) if (!x.on) assert.equal(yours(s, x.tab), 0, `${m.code} ${x.tab.id}`); });
test('a new library starts on Simple with a few pages and tools in every module', () => {
  const s = fresh(); assert.equal(s.one('Settings', { SettingKey: 'simple' })?.SettingValue, '1');
  for (const m of Object.values(mods)) if (m.tabs?.length) { const n = on(s, m.code).length; assert.ok(n >= 1 && n <= 4, `${m.code} shows ${n} pages`); assert.ok(toolsOf(s, m).length <= 6, `${m.code} shows ${toolsOf(s, m).length} tools`); }
  put(s, 'D02', { '*': 1 }); assert.equal(toolsOf(s, mods.D02).length, mods.D02.tools.length); assert.ok(on(s, 'D02').length > 4);
});
test('every page can be found by its name', () => { assert.equal(findPages(Object.values(mods), 'garage')[0].tab.id, 'garage'); assert.equal(findPages(Object.values(mods), 'price changes')[0].code, 'D02'); });
test('a whole phrase beats a single word', () => { const l = Object.entries(mods); for (const [q, to] of [['date night', /together|two-of-us/], ['is this a scam', /L04--scam/], ['overdraft fee', /D01--fees/]]) assert.match(toolsFor(q, l, 1)[0].to, to, q); });
