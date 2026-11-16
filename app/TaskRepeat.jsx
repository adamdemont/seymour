// A task's repeat and reminders, on its page (5.3.1, 5.3.2; R8 step 2). The repeats by
// name, or Custom: every N days, weeks, months or years, on chosen weekdays, a month by its
// date or by a weekday ("the second Tuesday"), ending never, after a number of times or on
// a date; from its due date or from when it's done. Read back as a sentence, with its next
// five dates. Reminders at the due time or before it, several to a task.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import { parseRule } from '@core/recurrence.js';
import { REPEATS, repeatSentence, nextDates, fromCompletion, withFromCompletion, WEEKDAY_CODES } from '@core/task-repeat.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { askToNotify } from './event-reminders.js';
import { dayStart, dayValue } from './tasks.js';
import { Icon } from './Icon.jsx';

const FREQS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];
const REMINDERS = [0, 10, 30, 60, 1440];

/** Which named repeat a rule is, or custom. @param {string | null} rule */
function named(rule) {
  if (!rule) return '';
  const bare = withFromCompletion(rule, false);
  return Object.entries(REPEATS).find(([, r]) => r === bare)?.[0] ?? 'custom';
}

/** A custom rule as the form holds it, and back. @param {string | null} rule @param {number | null} due */
function partsOf(rule, due) {
  const r = rule ? parseRule(rule) : null;
  const wd = new Date(due ?? Date.now()).getDay();
  const named_ = r?.byDay.filter((d) => !d.n).map((d) => d.wd) ?? [];
  return {
    freq: r?.freq ?? 'WEEKLY', interval: r?.interval ?? 1, days: named_.length ? named_ : [wd],
    monthBy: r?.byDay.some((d) => d.n) ? 'weekday' : 'date', ends: r?.count ? 'count' : r?.until ? 'date' : 'never', count: r?.count ?? 5,
    until: r?.until ? `${r.until.slice(0, 4)}-${r.until.slice(4, 6)}-${r.until.slice(6, 8)}` : '',
  };
}
/** @param {ReturnType<typeof partsOf>} p @param {number | null} due */
function ruleOf(p, due) {
  const parts = [`FREQ=${p.freq}`];
  if (p.interval > 1) parts.push(`INTERVAL=${p.interval}`);
  if (p.freq === 'WEEKLY' && p.days.length) parts.push(`BYDAY=${MONDAY_FIRST.filter((d) => p.days.includes(d)).map((d) => WEEKDAY_CODES[d]).join(',')}`);
  if (p.freq === 'MONTHLY' && p.monthBy === 'weekday' && due != null) {
    const d = new Date(due);
    const n = Math.ceil(d.getDate() / 7);
    parts.push(`BYDAY=${n === 5 ? -1 : n}${WEEKDAY_CODES[d.getDay()]}`);
  }
  if (p.ends === 'count') parts.push(`COUNT=${Math.max(1, p.count)}`);
  if (p.ends === 'date' && p.until) parts.push(`UNTIL=${p.until.replace(/-/g, '')}`);
  return parts.join(';');
}

/** @param {{ x: any }} props */
export function RepeatRow({ x }) {
  const rule = x.repeat ?? null;
  // Custom stays open once chosen, even while what it makes has a name of its own ("every month").
  const [custom, setCustom] = useState(named(rule) === 'custom');
  useEffect(() => setCustom(named(rule) === 'custom'), [x.key]);
  const which = custom && rule ? 'custom' : named(rule);
  // While Custom is being set, what's on screen is what was chosen last, not the rule read
  // back from the library a moment later (two quick changes would otherwise undo each other).
  const [p, setP] = useState(() => partsOf(rule, x.dueAt));
  const latest = useRef(p);
  useEffect(() => { latest.current = partsOf(rule, x.dueAt); setP(latest.current); }, [x.key]);
  const save = (/** @type {string | null} */ next) => library.change(store.editTask(x.key, {
    repeatRule: next, ...(next && x.dueAt == null && !x.someday ? { dueAt: dayStart(dayValue(Date.now())), dueHasTime: false } : {}),
  }));
  const pick = (/** @type {string} */ v) => {
    setCustom(v === 'custom');
    if (!v) return save(null);
    if (v === 'custom') { latest.current = partsOf(rule, x.dueAt); setP(latest.current); return save(withFromCompletion(ruleOf(latest.current, x.dueAt), fromCompletion(rule))); }
    return save(withFromCompletion(REPEATS[v], fromCompletion(rule)));
  };
  const change = (/** @type {Partial<typeof p>} */ v) => { const n = { ...latest.current, ...v }; latest.current = n; setP(n); save(withFromCompletion(ruleOf(n, x.dueAt), fromCompletion(rule))); };
  const coming = rule && x.dueAt != null ? nextDates(rule, x.dueAt, x.dueAt, 5) : [];
  return (
    <div class="fr-setrow fr-task-field fr-task-repeat">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id="fr-task-repeat">{t('frame.tasks.repeats')}</span>
        {rule && <span class="fr-setrow__help">{repeatSentence(rule)}{coming.length ? `. ${t('frame.tasks.nextDates', { dates: coming.map((d) => formatDate({ weekday: 'short', month: 'short', day: 'numeric' }, new Date(d))).join(', ') })}` : ''}</span>}
      </span>
      <span class="fr-task-field__value">
        <select class="fr-select" value={which} aria-labelledby="fr-task-repeat" onChange={(e) => pick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.tasks.repeat.none')}</option>
          {Object.keys(REPEATS).map((k) => <option key={k} value={k}>{t(`frame.tasks.repeat.${k}`)}</option>)}
          <option value="custom">{t('frame.tasks.repeat.custom')}</option>
        </select>
        {rule && (
          <label class="fr-task-inline"><input type="checkbox" checked={fromCompletion(rule)} onChange={(e) => save(withFromCompletion(rule, /** @type {HTMLInputElement} */ (e.currentTarget).checked))} />{t('frame.tasks.fromCompletion')}</label>
        )}
        {which === 'custom' && (
          <span class="fr-task-custom">
            <label class="fr-task-inline">{t('frame.tasks.every')}
              <input class="fr-input fr-task-num" type="number" min={1} max={99} value={p.interval} onInput={(e) => { const n = Number(/** @type {HTMLInputElement} */ (e.currentTarget).value); if (n >= 1) change({ interval: Math.min(99, Math.round(n)) }); }} />
            </label>
            <select class="fr-select" value={p.freq} aria-label={t('frame.tasks.unit')} onChange={(e) => change({ freq: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
              {FREQS.map((f) => <option key={f} value={f}>{t(`frame.tasks.unit.${f}`, { n: p.interval })}</option>)}
            </select>
            {p.freq === 'WEEKLY' && (
              <span class="fr-seg" role="group" aria-label={t('frame.tasks.onDays')}>
                {MONDAY_FIRST.map((d) => (
                  <button key={d} type="button" aria-pressed={p.days.includes(d)} onClick={() => { const ds = latest.current.days; change({ days: ds.includes(d) ? ds.filter((y) => y !== d) : [...ds, d] }); }}>
                    {formatDate({ weekday: 'short' }, new Date(2026, 0, 4 + d))}
                  </button>
                ))}
              </span>
            )}
            {p.freq === 'MONTHLY' && (
              <select class="fr-select" value={p.monthBy} aria-label={t('frame.tasks.monthBy')} onChange={(e) => change({ monthBy: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
                <option value="date">{t('frame.tasks.monthBy.date')}</option>
                <option value="weekday">{t('frame.tasks.monthBy.weekday')}</option>
              </select>
            )}
            <select class="fr-select" value={p.ends} aria-label={t('frame.tasks.ends')} onChange={(e) => change({ ends: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
              <option value="never">{t('frame.tasks.ends.never')}</option>
              <option value="count">{t('frame.tasks.ends.count')}</option>
              <option value="date">{t('frame.tasks.ends.date')}</option>
            </select>
            {p.ends === 'count' && <input class="fr-input fr-task-num" type="number" min={1} max={999} value={p.count} aria-label={t('frame.tasks.times')} onInput={(e) => { const n = Number(/** @type {HTMLInputElement} */ (e.currentTarget).value); if (n >= 1) change({ count: Math.round(n) }); }} />}
            {p.ends === 'date' && <input class="fr-input" type="date" value={p.until} aria-label={t('frame.tasks.endsOn')} onChange={(e) => change({ until: /** @type {HTMLInputElement} */ (e.currentTarget).value })} />}
          </span>
        )}
      </span>
    </div>
  );
}

/** Reminders: at the due time, or before it. @param {{ x: any }} props */
export function RemindersRow({ x }) {
  /** @type {number[]} */ let list = [];
  try { list = (JSON.parse(x.reminders ?? '[]') ?? []).filter(Number.isFinite); } catch { list = []; }
  const save = (/** @type {number[]} */ next) => library.change(store.editTask(x.key, { reminders: next.length ? [...new Set(next)].sort((a, b) => a - b) : null }));
  const words = (/** @type {number} */ m) => t(`frame.tasks.remind.${m}`);
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id="fr-task-remind">{t('frame.tasks.reminders')}</span>
        {x.dueAt == null && <span class="fr-setrow__help">{t('frame.tasks.remindNeedsDue')}</span>}</span>
      <span class="fr-task-field__value">
        {list.map((m) => (
          <span key={m} class="fr-chip">{words(m)}
            <button type="button" class="fr-iconbtn" aria-label={t('frame.tasks.remindRemove', { when: words(m) })} onClick={() => save(list.filter((y) => y !== m))}><Icon name="close" /></button>
          </span>
        ))}
        <select class="fr-select" value="" aria-labelledby="fr-task-remind" disabled={x.dueAt == null}
          onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; if (v !== '') { askToNotify(); save([...list, Number(v)]); } }}>
          <option value="">{t('frame.tasks.remindAdd')}</option>
          {REMINDERS.filter((m) => !list.includes(m)).map((m) => <option key={m} value={String(m)}>{words(m)}</option>)}
        </select>
      </span>
    </div>
  );
}
