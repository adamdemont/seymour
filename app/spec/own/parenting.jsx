// Family > Parenting's own code (expert pass, December 19): a one-tap newborn log (feeds, sleep,
// diapers) kept on this device with totals for the pediatrician, a car seat check, and (December 20)
// growth chart percentiles worked out on the device from CDC's WHO and CDC tables (app/spec/growth.js).

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { addRecord } from '@db/v2/records.js';
import { library, useQuery } from '../../library.js';
import { createdKey } from '../../record-save.js';
import { download } from '../../reading.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, longDate, today } from '../Tools.jsx';
import { dayTotals } from '../tool-math.js';
import { ageMonths, growthAt, pctText } from '../growth.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */
/** @typedef {import('../tool-math.js').Entry} Entry */

const KEY = 'seymour.parenting.newborn';
/** @returns {Entry[]} */
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };


// One tap a feed, bottle, diaper or nap, kept on this device.
function Newborn() {
  useWords('parenting');
  const [log, setLog] = useState(read);
  const [oz, setOz] = useState('');
  const now = Date.now();
  const sum = dayTotals(log, now);
  const lastFeed = [...log].reverse().find((e) => e.kind === 'feed' || e.kind === 'bottle');
  const add = (/** @type {Entry} */ e) => {
    const next = [...log, e].slice(-2000);
    setLog(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: kept while the sheet is open */ }
  };
  const ago = (/** @type {number} */ at) => {
    const m = Math.round((now - at) / 60_000);
    return m < 60 ? t('frame.parenting.nb.minAgo', { n: m }) : t('frame.parenting.nb.hAgo', { h: Math.floor(m / 60), m: m % 60 });
  };
  const csv = () => download('newborn-log.csv', ['Time,What,Ounces', ...log.map((e) => `${new Date(e.at).toISOString()},${e.kind},${e.oz ?? ''}`)].join('\n'), 'text/csv');
  return (
    <>
      <div class="fr-toolbtns">
        <button type="button" class="fr-btn" onClick={() => add({ at: Date.now(), kind: 'feed' })}>{t('frame.parenting.nb.feed')}</button>
        <span class="fr-toolbtns__group">
          <label class="sy-visually-hidden" for="fr-nb-oz">{t('frame.parenting.nb.oz')}</label>
          <input id="fr-nb-oz" class="fr-input fr-input--short" inputMode="decimal" placeholder={t('frame.parenting.nb.ozShort')} value={oz} onInput={(e) => setOz(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, ''))} />
          <button type="button" class="fr-btn" onClick={() => { add({ at: Date.now(), kind: 'bottle', oz: Number(oz) || 0 }); setOz(''); }}>{t('frame.parenting.nb.bottle')}</button>
        </span>
        <button type="button" class="fr-btn" onClick={() => add({ at: Date.now(), kind: 'wet' })}>{t('frame.parenting.nb.wet')}</button>
        <button type="button" class="fr-btn" onClick={() => add({ at: Date.now(), kind: 'dirty' })}>{t('frame.parenting.nb.dirty')}</button>
        <button type="button" class="fr-btn" aria-pressed={sum.sleeping} onClick={() => add({ at: Date.now(), kind: sum.sleeping ? 'wake' : 'sleep' })}>{sum.sleeping ? t('frame.parenting.nb.woke') : t('frame.parenting.nb.asleep')}</button>
      </div>
      <Facts heading={t('frame.parenting.nb.day')} rows={[
        [t('frame.parenting.nb.feeds'), sum.feeds],
        sum.oz > 0 && [t('frame.parenting.nb.ozDay'), sum.oz],
        [t('frame.parenting.nb.wets'), sum.wet],
        [t('frame.parenting.nb.dirties'), sum.dirty],
        [t('frame.parenting.nb.sleep'), t('frame.parenting.nb.hours', { n: sum.hours })],
        lastFeed ? [t('frame.parenting.nb.lastFeed'), ago(lastFeed.at)] : null,
      ]} />
      <p class="fr-hint">{t('frame.parenting.nb.hint')}</p>
      {log.length > 0 && (
        <p class="fr-toolletter__actions">
          <button type="button" class="fr-btn" onClick={csv}><Icon name="download" />{t('frame.parenting.nb.csv')}</button>
          <button type="button" class="fr-btn" onClick={() => { const next = log.slice(0, -1); setLog(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* as above */ } }}><Icon name="undo" />{t('frame.parenting.nb.undo')}</button>
        </p>
      )}
    </>
  );
}

// The checks that keep a car seat safe, with NHTSA's page for recalls, registration and fitting help.
function CarSeat() {
  useWords('parenting');
  const page = help('nhtsa_car_seats');
  return (
    <>
      <Steps id="parenting.carSeat" items={[
        { id: 'register', text: t('frame.parenting.cs.register') },
        { id: 'recall', text: t('frame.parenting.cs.recall'), href: page.href, link: page.text },
        { id: 'expires', text: t('frame.parenting.cs.expires') },
        { id: 'fit', text: t('frame.parenting.cs.fit') },
        { id: 'rear', text: t('frame.parenting.cs.rear') },
        { id: 'check', text: t('frame.parenting.cs.check'), href: page.href, link: page.text },
        { id: 'crash', text: t('frame.parenting.cs.crash') },
      ]} />
      <Links items={[page]} />
    </>
  );
}

/** @typedef {import('../growth.js').Tables} Tables */
/** @typedef {import('../growth.js').Score} Score */

/** Which chart (boys or girls) each child uses, kept on this device: Seymour doesn't store sex. */
const SEX_KEY = 'seymour.parenting.growthChart';
/** @returns {Record<string, 1 | 2>} */
const readSex = () => { try { return JSON.parse(localStorage.getItem(SEX_KEY) ?? '{}'); } catch { return {}; } };
const HEAD = 'Head circumference';
const FULL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "45th", "99.4th", "0.1st": the percentile as an ordinal. @param {string} n */
const ordinal = (n) => {
  const two = n.replace(/\..*/, '').slice(-2);
  const last = n.slice(-1);
  return `${n}${two === '11' || two === '12' || two === '13' ? 'th' : last === '1' ? 'st' : last === '2' ? 'nd' : last === '3' ? 'rd' : 'th'}`;
};
/** @param {Score | undefined} s */
const pctWords = (s) => {
  if (!s) return '';
  const p = pctText(s.pct);
  if (p === '<0.1') return t('frame.parenting.gr.under');
  if (p === '>99.9') return t('frame.parenting.gr.over');
  return t('frame.parenting.gr.pct', { p: ordinal(p) });
};
/** 22.25 -> "22 lb 4 oz". @param {number} lb */
const lbOz = (lb) => {
  let whole = Math.floor(lb);
  let oz = Math.round((lb - whole) * 16);
  if (oz === 16) { whole += 1; oz = 0; }
  return t('frame.parenting.gr.lbOz', { lb: String(whole), oz: String(oz) });
};
/** @param {number} n */
const inches = (n) => t('frame.parenting.gr.in', { n: String(Math.round(n * 10) / 10) });
/** A child's age in words: "9 months", "3 years 2 months". @param {number} months */
const ageWords = (months) => {
  const m = Math.floor(months + 1e-9);
  if (m < 1) return t('frame.parenting.gr.weeks', { n: String(Math.floor((months * 30.4375) / 7)) });
  if (m < 24) return t('frame.parenting.gr.months', { n: String(m) });
  return m % 12 ? t('frame.parenting.gr.yearsMonths', { y: String(Math.floor(m / 12)), m: String(m % 12) }) : t('frame.parenting.gr.years', { y: String(m / 12) });
};
/** Local noon of a date, so a measurement stays on its day in any time zone nearby. @param {string} d */
const noon = (d) => new Date(`${d}T12:00:00`).getTime();
/** @param {number} at */
const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** @param {string} v */
const num = (v) => { const n = Number(v); return v.trim() && Number.isFinite(n) && n > 0 ? n : null; };

/** One measurement's results as Facts rows. @param {ReturnType<typeof growthAt>} r @param {{ lb: number | null, inches: number | null, head: number | null }} m */
function resultRows(r, m) {
  const under2 = r.chart === 'who';
  return [
    m.lb != null && r.weight ? [t('frame.parenting.gr.weight'), `${lbOz(m.lb)}, ${pctWords(r.weight)}`] : null,
    m.inches != null && r.length ? [under2 ? t('frame.parenting.gr.length') : t('frame.parenting.gr.height'), `${inches(m.inches)}, ${pctWords(r.length)}`] : null,
    m.head != null && r.head ? [t('frame.parenting.gr.head'), `${inches(m.head)}, ${pctWords(r.head)}`] : null,
    r.weightForLength ? [t('frame.parenting.gr.wfl'), pctWords(r.weightForLength)] : null,
    r.bmi ? [t('frame.parenting.gr.bmi'), `${r.bmi.value.toFixed(1)}, ${pctWords(r.bmi)}`] : null,
    r.bmi ? [t('frame.parenting.gr.category'), t(`frame.parenting.gr.cat.${r.bmi.category}`)] : null,
  ];
}

// Weight, length or height and head size as percentiles on WHO charts (under 2) or CDC charts
// (2 to 20), saved to the child's health measurements so they sync like the rest of the library.
/** @param {ToolProps} p */
function Growth({ all }) {
  useWords('parenting');
  const kids = (all.kids ?? []).filter((k) => k.key);
  const [kid, setKid] = useState(/** @type {string} */ (kids[0]?.key ?? ''));
  const child = kids.find((k) => k.key === kid);
  const [born, setBorn] = useState(/** @type {string} */ (child?.Birthdate ?? ''));
  const [sexes, setSexes] = useState(readSex);
  const [sexHere, setSexHere] = useState(/** @type {1 | 2 | 0} */ (0));
  const sex = kid ? (sexes[kid] ?? 0) : sexHere;
  const [on, setOn] = useState(today);
  const [v, setV] = useState({ lb: '', oz: '', inches: '', head: '' });
  const [T, setT] = useState(/** @type {Tables | null} */ (null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import('../growth-lms.js').then((m) => { if (live) setT(m.default); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const saved = /** @type {any[]} */ (useQuery('parenting.growth', { key: kid }).result.value ?? []);

  const pickKid = (/** @type {string} */ k) => { setKid(k); setBorn(kids.find((x) => x.key === k)?.Birthdate ?? ''); };
  const pickSex = (/** @type {1 | 2 | 0} */ s) => {
    if (!kid) { setSexHere(s); return; }
    const next = { ...sexes };
    if (s) next[kid] = s; else delete next[kid];
    setSexes(next);
    try { localStorage.setItem(SEX_KEY, JSON.stringify(next)); } catch { /* private mode: kept while the sheet is open */ }
  };
  const lb = num(v.lb) != null || num(v.oz) != null ? (num(v.lb) ?? 0) + (num(v.oz) ?? 0) / 16 : null;
  const m = { lb, inches: num(v.inches), head: num(v.head) };
  const months = ageMonths(born, on);
  const r = T && sex && months != null ? growthAt(T, { sex, months, lb: m.lb, inches: m.inches, headIn: m.head }) : null;
  const under2 = months != null && months < 24;
  // What's still needed before a percentile can show.
  const wait = !born ? 'frame.parenting.gr.needBorn' : months == null ? 'frame.parenting.gr.badDates' : months > 240 ? 'frame.parenting.gr.past20' : !sex ? 'frame.parenting.gr.needChart' : '';

  const save = async () => {
    if (!kid || !r?.chart) return;
    const at = noon(on);
    const group = `growth:${kid}:${on}`;
    /** @type {any[]} */ const changes = [];
    /** @param {Record<string, unknown>} row */
    const add = (row) => {
      const made = addRecord('HealthMeasurements', { ...row, MeasuredAt: at }, Date.now());
      if (made.bad.length) return;
      for (const c of made.changes) if (c.o === 'put' && c.v) Object.assign(c.v, { PersonID: kid, ReadingGroupKey: group });
      changes.push(...made.changes);
    };
    if (m.lb != null) add({ MeasurementType: 'Weight', Value: Math.round(m.lb * 1000) / 1000, Unit: 'lb' });
    if (m.inches != null) add({ MeasurementType: 'Height', Value: m.inches, Unit: 'in' });
    if (m.head != null && under2) add({ MeasurementType: 'Other', Name: HEAD, Value: m.head, Unit: 'in' });
    if (!changes.length) return;
    // A birth date typed here for a child who has none becomes theirs.
    if (!FULL_DATE.test(child?.Birthdate ?? '') && FULL_DATE.test(born)) changes.push({ o: 'set', t: 'People', k: kid, v: { Birthdate: born } });
    await library.change(changes);
    setV({ lb: '', oz: '', inches: '', head: '' });
    say(t('frame.parenting.gr.saved', { name: child?.Name ?? '' }));
  };

  // Saved measurements, one line a day, newest first, scored from the child's own birth date (a
  // date tried out above doesn't change them).
  const savedBorn = FULL_DATE.test(child?.Birthdate ?? '') ? String(child?.Birthdate) : born;
  /** @type {Map<string, { lb: number | null, inches: number | null, head: number | null }>} */
  const days = new Map();
  for (const x of saved) {
    const d = dayOf(Number(x.at));
    const day = days.get(d) ?? { lb: null, inches: null, head: null };
    if (x.type === 'Weight' && day.lb == null) day.lb = x.unit === 'kg' ? Number(x.value) / 0.45359237 : Number(x.value);
    else if (x.type === 'Height' && day.inches == null) day.inches = x.unit === 'cm' ? Number(x.value) / 2.54 : Number(x.value);
    else if (x.type === 'Other' && day.head == null) day.head = x.unit === 'cm' ? Number(x.value) / 2.54 : Number(x.value);
    days.set(d, day);
  }
  const history = [...days].map(([d, x]) => {
    const mo = ageMonths(savedBorn, d);
    const g = T && sex && mo != null ? growthAt(T, { sex, months: mo, lb: x.lb, inches: x.inches, headIn: x.head }) : null;
    const parts = [
      x.lb != null ? `${lbOz(x.lb)}${g?.weight ? ` (${pctWords(g.weight)})` : ''}` : '',
      x.inches != null ? `${inches(x.inches)}${g?.length ? ` (${pctWords(g.length)})` : ''}` : '',
      x.head != null ? t('frame.parenting.gr.headShort', { v: `${inches(x.head)}${g?.head ? ` (${pctWords(g.head)})` : ''}` }) : '',
      g?.bmi ? t('frame.parenting.gr.bmiShort', { v: `${g.bmi.value.toFixed(1)} (${pctWords(g.bmi)})` }) : '',
    ].filter(Boolean);
    return { d, mo, x, g, text: parts.join(' · ') };
  });
  const csv = () => download(`growth-${(child?.Name ?? 'child').replace(/[^\w-]+/g, '-').toLowerCase()}.csv`, [
    'Date,Age in months,Weight (lb),Weight percentile,Length or height (in),Length or height percentile,Head (in),Head percentile,BMI,BMI percentile',
    ...history.map(({ d, mo, x, g }) => [d, mo == null ? '' : mo.toFixed(1), x.lb?.toFixed(2) ?? '', g?.weight ? pctText(g.weight.pct) : '', x.inches ?? '', g?.length ? pctText(g.length.pct) : '',
      x.head ?? '', g?.head ? pctText(g.head.pct) : '', g?.bmi ? g.bmi.value.toFixed(1) : '', g?.bmi ? pctText(g.bmi.pct) : ''].join(',')),
  ].join('\n'), 'text/csv');

  /** @param {keyof typeof v} k @param {string} label @param {string} [hint] */
  const field = (k, label, hint) => (
    <div class="fr-formfield">
      <label class="fr-label" for={`fr-gr-${k}`}>{label}</label>
      <input id={`fr-gr-${k}`} class="fr-input fr-input--short" inputMode="decimal" autoComplete="off" value={v[k]} aria-describedby={hint ? `fr-gr-${k}-hint` : undefined}
        onInput={(e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, '') })} />
      {hint && <span class="fr-hint" id={`fr-gr-${k}-hint`}>{hint}</span>}
    </div>
  );
  return (
    <>
      <div class="fr-toolform">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-gr-kid">{t('frame.parenting.gr.child')}</label>
          <select id="fr-gr-kid" class="fr-input" value={kid} onChange={(e) => pickKid(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {kids.map((k) => <option key={k.key} value={k.key}>{k.Name}</option>)}
            <option value="">{t('frame.parenting.gr.notSaved')}</option>
          </select>
        </div>
        <div class="fr-toolgrid">
          <div class="fr-formfield">
            <label class="fr-label" for="fr-gr-born">{t('frame.parenting.gr.born')}</label>
            <input id="fr-gr-born" class="fr-input" type="date" value={born} max={on} onInput={(e) => setBorn(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </div>
          <div class="fr-formfield">
            <label class="fr-label" for="fr-gr-sex">{t('frame.parenting.gr.chart')}</label>
            <select id="fr-gr-sex" class="fr-input" value={String(sex)} aria-describedby="fr-gr-sex-hint" onChange={(e) => pickSex(/** @type {1 | 2 | 0} */ (Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value)))}>
              <option value="0">{t('frame.parenting.gr.pick')}</option>
              <option value="1">{t('frame.parenting.gr.boys')}</option>
              <option value="2">{t('frame.parenting.gr.girls')}</option>
            </select>
            <span class="fr-hint" id="fr-gr-sex-hint">{t('frame.parenting.gr.chartHint')}</span>
          </div>
          <div class="fr-formfield">
            <label class="fr-label" for="fr-gr-on">{t('frame.parenting.gr.on')}</label>
            <input id="fr-gr-on" class="fr-input" type="date" value={on} max={today()} onInput={(e) => setOn(/** @type {HTMLInputElement} */ (e.currentTarget).value || today())} />
          </div>
        </div>
        <div class="fr-toolbtns">
          {field('lb', t('frame.parenting.gr.lb'))}
          {field('oz', t('frame.parenting.gr.oz'))}
          {field('inches', under2 ? t('frame.parenting.gr.lengthIn') : t('frame.parenting.gr.heightIn'), under2 ? t('frame.parenting.gr.lyingDown') : undefined)}
          {under2 && field('head', t('frame.parenting.gr.headIn'))}
        </div>
      </div>
      {failed && <Nothing text={t('frame.parenting.gr.failed')} />}
      {wait && <p class="fr-hint">{t(wait)}</p>}
      {!wait && r && months != null && (
        <Facts heading={t(r.chart === 'who' ? 'frame.parenting.gr.whoH' : 'frame.parenting.gr.cdcH', { age: ageWords(months) })} rows={/** @type {any} */ (resultRows(r, m))} />
      )}
      {kid && r?.chart && (m.lb != null || m.inches != null || (m.head != null && under2)) && (
        <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="save" />{t('frame.parenting.gr.save', { name: child?.Name ?? '' })}</button></p>
      )}
      {kid && history.length > 0 && (
        <>
          <Facts heading={t('frame.parenting.gr.history', { name: child?.Name ?? '' })} rows={history.map(({ d, mo, text }) => /** @type {const} */ ([`${longDate(d)}${mo != null ? ` (${ageWords(mo)})` : ''}`, text || '—']))} />
          <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={csv}><Icon name="download" />{t('frame.parenting.gr.csv')}</button></p>
        </>
      )}
      <p class="fr-hint">{t('frame.parenting.gr.hint')}</p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tabs: {
    // A person here is the same People row a name typed elsewhere makes (a checkup's child, a care log's person).
    kids: { tab: { keyOf: (v) => (typeof v.Name === 'string' && v.Name.trim() ? createdKey('person', v.Name.trim()) : null) } },
  },
  tools: {
    growth: { Sheet: Growth, icon: 'ruler', uses: ['cdc_growth'] },
    newborn: { Sheet: Newborn, icon: 'clock', uses: [] },
    'car-seat': { Sheet: CarSeat, icon: 'car', uses: [] },
  },
};
