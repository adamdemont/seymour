// A module's rows as a table you edit in place (December 16; Adam: "bulk editing by clicking
// into values, then clicking anywhere outside the table"). Click a value (or focus it and press
// Enter) to change it; change as many as you like; a click or Tab outside the table saves them
// all at once, with Undo. Escape puts back the value you're changing, and Escape again
// discards every change not saved yet. A bar under the table says how many are waiting, with
// Save and Discard, for anyone who'd rather press a button. Headers sort. On a phone the table
// scrolls sideways with its first column kept in view.
//
// A screen gives its columns (how to read and show each value, its kind of input) and save(row,
// patch): the changes for one row's new values. Undo is the same save with the old values and
// undo true (the row as it was before), so a screen whose writes work things out (a status that
// dates itself) can put the row's own columns back instead.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from './library.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

/**
 * @template R
 * @typedef {{
 *   id: string, label: string, type: 'text' | 'number' | 'money' | 'date' | 'select' | 'check',
 *   get: (row: R) => unknown, show?: (row: R, value: unknown) => string,
 *   options?: [string, string][], min?: number, max?: number, step?: number, maxLength?: number,
 *   required?: boolean, readOnly?: (row: R) => boolean, num?: boolean, valid?: (text: string) => boolean,
 * }} Column
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A typed value checked against its column: { ok, value }. Empty is null unless required.
 * @param {Column<any>} c @param {unknown} raw
 */
export function parseCell(c, raw) {
  if (c.type === 'check') return { ok: true, value: raw ? 1 : 0 };
  const s = String(raw ?? '').trim();
  if (!s) return c.required ? { ok: false, value: null } : { ok: true, value: null };
  if (c.type === 'number' || c.type === 'money') {
    const n = Number(s.replace(/[$,\s]/g, ''));
    if (!Number.isFinite(n)) return { ok: false, value: null };
    if (c.min != null && n < c.min) return { ok: false, value: null };
    if (c.max != null && n > c.max) return { ok: false, value: null };
    return { ok: true, value: c.type === 'money' ? Math.round(n * 100) / 100 : n };
  }
  if (c.type === 'date') return DATE.test(s) ? { ok: true, value: s } : { ok: false, value: null };
  if (c.type === 'select') return (c.options ?? []).some(([v]) => v === s) ? { ok: true, value: s } : { ok: false, value: null };
  if (c.valid && !c.valid(s)) return { ok: false, value: null };
  return { ok: true, value: c.maxLength ? s.slice(0, c.maxLength) : s };
}

/** The same value, whatever its type, for "did it change". @param {unknown} a @param {unknown} b */
const same = (a, b) => (a ?? null) === (b ?? null) || (a != null && b != null && String(a) === String(b));

/**
 * @template R
 * @param {{ columns: Column<R>[], label: string, rows: R[], rowKey: (row: R) => string, rowName: (row: R) => string,
 *   save: (row: R, patch: Record<string, unknown>, undo?: boolean) => import('@db/v2/store.js').Change[], class?: string }} props
 */
export function EditTable({ label, rows, rowKey, rowName, columns, save, class: cls = '' }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [drafts, setDrafts] = useState(/** @type {Record<string, Record<string, unknown>>} */ ({}));
  const [editing, setEditing] = useState(/** @type {{ k: string, c: string } | null} */ (null));
  const [sort, setSort] = useState(/** @type {{ c: string, dir: 1 | -1 } | null} */ (null));
  const [flash, setFlash] = useState(/** @type {Set<string>} */ (new Set()));
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const waiting = Object.values(drafts).reduce((n, d) => n + Object.keys(d).length, 0);

  const byKey = new Map(rows.map((r) => [rowKey(r), r]));
  /** Saves every change waiting: valid ones in one go, with Undo; the rest are named. */
  const commit = () => {
    const all = draftsRef.current;
    if (!Object.keys(all).length) return;
    /** @type {import('@db/v2/store.js').Change[]} */ const changes = [];
    /** @type {import('@db/v2/store.js').Change[]} */ const undo = [];
    let saved = 0;
    let refused = 0;
    const done = new Set();
    for (const [k, d] of Object.entries(all)) {
      const row = byKey.get(k);
      if (!row) continue;
      /** @type {Record<string, unknown>} */ const patch = {};
      /** @type {Record<string, unknown>} */ const was = {};
      for (const [cid, raw] of Object.entries(d)) {
        const c = columns.find((x) => x.id === cid);
        if (!c) continue;
        const p = parseCell(c, raw);
        if (!p.ok) { refused += 1; continue; }
        if (same(p.value, c.get(row))) continue;
        patch[cid] = p.value;
        was[cid] = c.get(row);
        done.add(`${k} ${cid}`);
      }
      if (!Object.keys(patch).length) continue;
      changes.push(...save(row, patch));
      undo.unshift(...save(row, was, true));
      saved += Object.keys(patch).length;
    }
    draftsRef.current = {};
    setDrafts({});
    setEditing(null);
    if (changes.length) {
      library.change(changes);
      setFlash(done);
      setTimeout(() => setFlash(new Set()), 900);
    }
    if (saved && refused) say(t('frame.table.savedSome', { n: saved }), () => library.change(undo), t('frame.undo'));
    else if (saved) say(t('frame.table.saved', { n: saved }), () => library.change(undo), t('frame.undo'));
    else if (refused) say(t('frame.table.refused', { n: refused }));
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const discard = () => { draftsRef.current = {}; setDrafts({}); setEditing(null); say(t('frame.table.discarded')); };

  // A press or focus anywhere outside the table saves what's waiting; so does leaving the page.
  useEffect(() => {
    if (!waiting) return undefined;
    const outside = (/** @type {Event} */ e) => { if (box.current && e.target instanceof Node && !box.current.contains(e.target)) commitRef.current(); };
    const hidden = () => { if (document.visibilityState === 'hidden') commitRef.current(); };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [waiting > 0]);
  // Leaving the screen with changes waiting saves them too.
  useEffect(() => () => commitRef.current(), []);

  /** @param {string} k @param {string} c @param {unknown} v */
  const setDraft = (k, c, v) => {
    const next = { ...draftsRef.current, [k]: { ...(draftsRef.current[k] ?? {}), [c]: v } };
    draftsRef.current = next;
    setDrafts(next);
  };
  /** @param {string} k @param {string} c */
  const dropDraft = (k, c) => {
    const row = { ...(draftsRef.current[k] ?? {}) };
    delete row[c];
    const next = { ...draftsRef.current };
    if (Object.keys(row).length) next[k] = row; else delete next[k];
    draftsRef.current = next;
    setDrafts(next);
  };
  /** Focus a cell's button by row and column. @param {string} k @param {string} c */
  const focusCell = (k, c) => requestAnimationFrame(() => {
    /** @type {HTMLElement | null | undefined} */ (box.current?.querySelector(`[data-cell="${CSS.escape(`${k} ${c}`)}"]`))?.focus();
  });

  const sorted = sort ? [...rows].sort((a, b) => {
    const c = /** @type {Column<R>} */ (columns.find((x) => x.id === sort.c));
    const x = c.get(a);
    const y = c.get(b);
    if (x == null) return y == null ? 0 : 1;
    if (y == null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
  }) : rows;
  const order = sorted.map(rowKey);

  /** The keys that move between cells, as a spreadsheet does. @param {KeyboardEvent} e @param {string} k @param {Column<R>} c */
  const keys = (e, k, c) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dropDraft(k, c.id);
      setEditing(null);
      focusCell(k, c.id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setEditing(null);
      const next = order[order.indexOf(k) + (e.shiftKey ? -1 : 1)];
      focusCell(next ?? k, c.id);
    }
  };

  return (
    <div ref={box} class={`fr-edittable ${cls}`} onKeyDown={(e) => {
      if (e.key === 'Escape' && !editing && waiting) { e.preventDefault(); e.stopPropagation(); discard(); }
    }}>
      <div class="fr-edittable__scroll">
        <table class="fr-edittable__table">
          <caption class="sy-visually-hidden">{t('frame.table.caption', { name: label })}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const on = sort?.c === c.id;
                return (
                  <th key={c.id} scope="col" class={c.num || c.type === 'money' || c.type === 'number' ? 'is-num' : ''} aria-sort={on ? (sort?.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    <button type="button" class="fr-edittable__sort" onClick={() => setSort(on && sort?.dir === 1 ? { c: c.id, dir: -1 } : on ? null : { c: c.id, dir: 1 })}>
                      {c.label}<Icon name={on ? (sort?.dir === 1 ? 'up' : 'down') : 'sort'} class={on ? '' : 'is-faint'} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const k = rowKey(row);
              const name = rowName(row);
              return (
                <tr key={k}>
                  {columns.map((c, i) => {
                    const drafted = drafts[k] && c.id in drafts[k];
                    const value = drafted ? drafts[k][c.id] : c.get(row);
                    const parsed = drafted ? parseCell(c, value) : { ok: true, value };
                    const shown = !drafted || !parsed.ok ? (drafted ? String(value ?? '') : c.show ? c.show(row, value) : value == null ? '' : String(value))
                      : c.show ? c.show(row, parsed.value) : parsed.value == null ? '' : String(parsed.value);
                    const isEditing = editing?.k === k && editing.c === c.id;
                    const locked = c.readOnly?.(row) ?? false;
                    const Cell = i === 0 ? 'th' : 'td';
                    const cellCls = `${c.num || c.type === 'money' || c.type === 'number' ? 'is-num ' : ''}${drafted ? 'is-changed ' : ''}${flash.has(`${k} ${c.id}`) ? 'is-saved ' : ''}${drafted && !parsed.ok ? 'is-bad' : ''}`;
                    const aria = t(drafted ? 'frame.table.cellChanged' : 'frame.table.cell', { column: c.label, row: name, value: shown || t('frame.table.empty') });
                    if (c.type === 'check') {
                      return (
                        <Cell key={c.id} class={cellCls} scope={i === 0 ? 'row' : undefined}>
                          <input type="checkbox" class="fr-edittable__check" data-cell={`${k} ${c.id}`} checked={!!value} disabled={locked} aria-label={aria}
                            onChange={(e) => { const v = /** @type {HTMLInputElement} */ (e.currentTarget).checked ? 1 : 0; if (same(v, c.get(row) ? 1 : 0)) dropDraft(k, c.id); else setDraft(k, c.id, v); }} />
                        </Cell>
                      );
                    }
                    if (isEditing) {
                      const common = {
                        class: c.type === 'select' ? 'fr-select fr-edittable__input' : 'fr-input fr-edittable__input',
                        'aria-label': t('frame.table.editing', { column: c.label, row: name }),
                        'aria-invalid': drafted && !parsed.ok ? /** @type {const} */ (true) : undefined,
                        autoFocus: true,
                        onKeyDown: (/** @type {KeyboardEvent} */ e) => keys(e, k, c),
                        onBlur: () => setEditing((x) => (x?.k === k && x.c === c.id ? null : x)),
                      };
                      const raw = drafted ? value : c.get(row);
                      return (
                        <Cell key={c.id} class={`${cellCls} is-editing`} scope={i === 0 ? 'row' : undefined}>
                          {c.type === 'select'
                            ? <select {...common} value={String(raw ?? '')} onChange={(e) => setDraft(k, c.id, /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                              {!c.required && <option value="">{t('frame.table.none')}</option>}
                              {(c.options ?? []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                            : c.type === 'date'
                              ? <input {...common} type="date" value={String(raw ?? '')} onInput={(e) => setDraft(k, c.id, /** @type {HTMLInputElement} */ (e.currentTarget).value)} />
                              : <input {...common} type="text" inputMode={c.type === 'money' || c.type === 'number' ? 'decimal' : 'text'}
                                value={String(raw ?? '')} maxLength={c.maxLength} autoComplete="off"
                                onFocus={(e) => /** @type {HTMLInputElement} */ (e.currentTarget).select()}
                                onInput={(e) => setDraft(k, c.id, /** @type {HTMLInputElement} */ (e.currentTarget).value)} />}
                        </Cell>
                      );
                    }
                    return (
                      <Cell key={c.id} class={cellCls} scope={i === 0 ? 'row' : undefined}>
                        {locked
                          ? <span class="fr-edittable__value">{shown}</span>
                          : <button type="button" class="fr-edittable__cell" data-cell={`${k} ${c.id}`} aria-label={aria} onClick={() => setEditing({ k, c: c.id })}>
                            <span class="fr-edittable__value">{shown || ' '}</span>
                            {drafted && <span class="fr-edittable__dot" aria-hidden="true" />}
                          </button>}
                      </Cell>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div class={`fr-edittable__bar ${waiting ? 'is-on' : ''}`} role="status">
        {waiting ? <>
          <span>{t('frame.table.waiting', { n: waiting })}</span>
          <span class="fr-edittable__grow" />
          <button type="button" class="fr-btn fr-btn--quiet" onClick={discard}><Icon name="undo" />{t('frame.table.discard')}</button>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => commitRef.current()}><Icon name="save" />{t('frame.table.save')}</button>
        </> : <span class="fr-edittable__tip">{t('frame.table.tip')}</span>}
      </div>
    </div>
  );
}

/** List or Table for a module, kept on this device. @param {string} module @returns {['list' | 'table', (v: 'list' | 'table') => void]} */
export function useView(module) {
  const key = `seymour.view.${module}`;
  const [v, setV] = useState(/** @returns {'list' | 'table'} */ () => { try { return localStorage.getItem(key) === 'table' ? 'table' : 'list'; } catch { return 'list'; } });
  return [v, (x) => { setV(x); try { localStorage.setItem(key, x); } catch { /* private mode: this visit only */ } }];
}

/** The List and Table switch beside a module's tabs. @param {{ value: 'list' | 'table', onChange: (v: 'list' | 'table') => void }} props */
export function ViewSwitch({ value, onChange }) {
  return (
    <div class="fr-viewswitch" role="group" aria-label={t('frame.table.view')}>
      <button type="button" class={`fr-viewswitch__btn ${value === 'list' ? 'is-on' : ''}`} aria-pressed={value === 'list'} onClick={() => onChange('list')}>
        <Icon name="view-list" /><span>{t('frame.table.list')}</span>
      </button>
      <button type="button" class={`fr-viewswitch__btn ${value === 'table' ? 'is-on' : ''}`} aria-pressed={value === 'table'} onClick={() => onChange('table')}>
        <Icon name="view-table" /><span>{t('frame.table.table')}</span>
      </button>
    </div>
  );
}
