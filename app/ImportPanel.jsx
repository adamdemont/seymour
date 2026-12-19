// Import a spreadsheet into a records tab (December 16): a file (.xlsx, .csv, .tsv) or rows
// pasted from Excel, Numbers or Google Sheets, read on this device (app/sheet-read.js). Each of
// the tab's fields takes a column, matched by name at first; a preview shows the first rows as
// they'll be added and which rows will be skipped and why; then every row is saved the way its
// form would save it (app/record-save.js), with one Undo for all of them. Nothing is sent
// anywhere, and nothing is guessed: a cell that can't be read leaves its field empty, or skips
// the row when the field is needed.

import { useState, useMemo } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { TABLES, cleanValue, trashRecord } from '@db/v2/records.js';
import { library } from './library.js';
import { FormSheet, Field } from './FormSheet.jsx';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { recordChanges } from './record-save.js';
import { readFile, parseDelimited, sheetOf, matchable, readDate, readYes } from './sheet-read.js';

/** @typedef {import('./RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('./RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('./RecordsScreen.jsx').FormField} FormField */
/** @typedef {import('@db/v2/records.js').FieldSpec} FieldSpec */
/** @typedef {import('./sheet-read.js').Sheet} Sheet */
/** @typedef {{ [query: string]: { key: string, name: string }[] }} Picks */

/** Rows saved per write, so a long sheet shows how far along it is. */
const BATCH = 200;
/** Rows shown in the preview. */
const SHOWN = 5;

/**
 * A cell as a field's value: { value } (null when empty), or { value: null, unread: true }
 * when something was there that couldn't be read.
 * @param {RecordModule} m @param {FormField} f @param {FieldSpec} spec @param {string} cell @param {Picks} picks
 * @returns {{ value: any, unread?: boolean }}
 */
export function fromCell(m, f, spec, cell, picks) {
  const s = (cell ?? '').trim();
  // A field's own reading of what another app's export writes (Goodreads' "to-read" shelf).
  const own = s && f.sheet ? f.sheet(s) : undefined;
  if (own !== undefined) return { value: own };
  if (spec.type === 'check') return { value: readYes(s) ? 1 : 0 };
  if (!s) return { value: null };
  const fail = { value: null, unread: true };
  /** @param {any} x */
  const checked = (x) => { const c = cleanValue(spec, x); return c.ok && c.value != null ? { value: c.value } : fail; };
  switch (spec.type) {
    case 'date': { const d = readDate(s); return d && d.length === 10 ? { value: d } : fail; }
    case 'partial': { const d = readDate(s); return d ? { value: d } : fail; }
    case 'month': { const d = readDate(s); return d && d.length >= 7 ? { value: d.slice(0, 7) } : fail; }
    case 'datetime': {
      // A day and a time; a day alone isn't a moment, so it's left empty rather than guessed.
      // Excel keeps a moment as days and a fraction of a day (45356.4375 is 10:30 AM).
      if (/^\d{5}\.\d+$/.test(s)) {
        const ms = Math.round((Number(s) - 25569) * 86_400_000);
        const d = new Date(ms);
        const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
        return checked(`${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`);
      }
      const mt = /^(.+?)[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i.exec(s);
      const d = mt && readDate(mt[1]);
      if (!mt || !d || d.length !== 10) return fail;
      let h = Number(mt[2]);
      const pm = mt[4]?.[0].toLowerCase();
      if (pm && (h < 1 || h > 12)) return fail;
      if (pm) h = (h % 12) + (pm === 'p' ? 12 : 0);
      return checked(`${d}T${String(h).padStart(2, '0')}:${mt[3]}`);
    }
    case 'time': {
      const mt = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i.exec(s);
      if (!mt) return fail;
      let h = Number(mt[1]);
      const pm = mt[3]?.[0].toLowerCase();
      if (pm) h = (h % 12) + (pm === 'p' ? 12 : 0);
      return checked(`${String(h).padStart(2, '0')}:${mt[2]}`);
    }
    case 'url': {
      // example.com and http:// links are kept as https links, the only kind Seymour opens.
      const u = /^https?:\/\//i.test(s) ? s.replace(/^http:/i, 'https:') : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : s;
      return checked(u);
    }
    case 'choice': {
      const options = f.options ?? spec.options ?? [];
      const k = matchable(s);
      const o = options.find((x) => matchable(x) === k || (f.words && matchable(t(`frame.${m.id}.o.${f.col}.${x}`)) === k));
      return o ? { value: o } : fail;
    }
    case 'ref': {
      if (f.create) {
        const name = s.replace(/\s+/g, ' ').slice(0, 120);
        // A row from a list (an industry): a name not on it is left empty, not a reason to skip the row.
        if (f.create.values && !(picks[f.pick ?? ''] ?? []).some((p) => p.name.toLowerCase() === name.toLowerCase()) && !f.create.values(name)) return fail;
        return { value: name };
      }
      const p = (picks[f.pick ?? ''] ?? []).find((x) => x.name.toLowerCase() === s.toLowerCase());
      return p ? { value: p.key } : fail;
    }
    case 'multi': return { value: null };
    default: return checked(s);
  }
}

/**
 * Each field's column, by name: the field's words, its column's name, or a name it's also known
 * by (f.aka: a LinkedIn export's "Company Name"). A column goes to one field at most. A moment's
 * field (isMoment) also takes a time column beside its day's.
 * @param {RecordModule} m @param {FormField[]} fields @param {string[]} headers @param {(f: FormField) => boolean} [isMoment] @returns {{ [col: string]: number }}
 */
export function matchColumns(m, fields, headers, isMoment = (/** @type {FormField} */ _) => false) {
  const hs = headers.map(matchable);
  /** @type {{ [col: string]: number }} */ const out = {};
  const used = new Set();
  const names = (/** @type {FormField} */ f) => [t(`frame.${m.id}.f.${f.as ?? f.col}`), f.col, f.col.replace(/ID$/, ''), ...(f.aka ?? [])].map(matchable).filter(Boolean);
  // Exact names first, then a header that holds a field's whole name (Job Title Name).
  for (const exact of [true, false]) {
    for (const f of fields) {
      if (out[f.col] != null) continue;
      const ns = names(f);
      const i = hs.findIndex((h, j) => !used.has(j) && ns.some((n) => (exact ? h === n : n.length >= 4 && h.includes(n))));
      if (i >= 0) { out[f.col] = i; used.add(i); }
    }
  }
  // A moment's time in a column of its own beside its day's ("Interview Date", "Interview Time").
  for (const f of fields) {
    if (out[f.col] == null || !isMoment(f)) continue;
    const day = hs[out[f.col]];
    const i = hs.findIndex((h, j) => !used.has(j) && h.includes('time') && (h.replace('time', '') === day.replace('date', '') || h === 'time'));
    if (i >= 0) { out[`${f.col}@time`] = i; used.add(i); }
  }
  return out;
}

/**
 * A day and a time from two cells, as one: "3/5/2024" and "2:30 PM" (or Excel's 0.604 of a
 * day) make "3/5/2024 2:30 PM". A time alone or a day alone is passed on as it is.
 * @param {string} dayCell @param {string} timeCell
 */
export function joinTime(dayCell, timeCell) {
  const d = dayCell.trim(), x = timeCell.trim();
  if (!d || !x) return d;
  let time = x;
  if (/^0?\.\d+$/.test(x)) {
    const mins = Math.round(Number(x) * 1440);
    time = `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  const day = /^\d{5}(\.\d+)?$/.test(d) ? readDate(d.split('.')[0]) ?? d : d;
  return `${day} ${time}`;
}

/** @typedef {{ n: number, v: { [col: string]: any }, unread: string[], title: string, bad: string[], dup: boolean, changes: import('@db/v2/store.js').Change[], key: string, created: string[] }} Planned */

/**
 * A sheet's rows as they'd be saved into a tab: each row's values (by the columns picked for
 * its fields), the changes that save it, and why it would be skipped (a field it needs, or a row
 * of the same name here already). `made` carries rows typed names make across several tabs.
 * @param {RecordModule} m @param {RecordTab} tab @param {Sheet} sheet @param {{ [col: string]: number }} cols
 * @param {any[]} rows the tab's rows now @param {Picks} picks @param {Map<string, string>} [made] @returns {Planned[]}
 */
export function planRows(m, tab, sheet, cols, rows, picks, made = new Map()) {
  const spec = TABLES[tab.table];
  const now = Date.now();
  const have = new Set(rows.map((r) => String(tab.title(r) ?? '').toLowerCase()));
  /** @type {Planned[]} */ const out = [];
  const mapped = tab.fields.filter((f) => cols[f.col] != null && (f.virtual ?? spec.fields[f.col]));
  for (const [i, cells] of sheet.rows.entries()) {
    /** @type {{ [col: string]: any }} */ const v = { ...(tab.defaults?.(rows, picks) ?? {}) };
    /** @type {string[]} */ const unread = [];
    for (const f of mapped) {
      const fs = f.virtual ?? spec.fields[f.col];
      let cell = cells[cols[f.col]] ?? '';
      // A moment kept as a day in one column and a time in another (Interview Date, Interview Time).
      if (fs.type === 'datetime' && cols[`${f.col}@time`] != null) cell = joinTime(cell, cells[cols[`${f.col}@time`]] ?? '');
      const c = fromCell(m, f, fs, cell, picks);
      if (c.unread) unread.push(f.col);
      if (c.value != null || c.unread) v[f.col] = c.value;
    }
    const r = recordChanges(tab, v, null, picks, now, made);
    const title = r.bad.length ? '' : String(tab.title({ ...v, ...r.values, key: r.key }, r.typed) ?? '');
    const dup = !r.bad.length && title !== '' && have.has(title.toLowerCase());
    if (!r.bad.length && !dup && title) have.add(title.toLowerCase());
    out.push({ n: i + 2, v, unread, title, bad: r.bad, dup, changes: r.changes, key: r.key, created: r.created });
  }
  return out;
}

/** @param {{ m: RecordModule, tab: RecordTab, rows: any[], picks: Picks, onClose: () => void }} props */
export function ImportPanel({ m, tab, rows, picks, onClose }) {
  const spec = TABLES[tab.table];
  const fields = tab.fields.filter((f) => (f.virtual ?? spec.fields[f.col]) && (f.virtual ?? spec.fields[f.col]).type !== 'multi');
  const [sheets, setSheets] = useState(/** @type {Sheet[] | null} */ (null));
  const [which, setWhich] = useState(0);
  const [paste, setPaste] = useState('');
  const [failed, setFailed] = useState('');
  const [cols, setCols] = useState(/** @type {{ [col: string]: number }} */ ({}));
  const [same, setSame] = useState(true);
  const [busy, setBusy] = useState(/** @type {number | null} */ (null));
  const sheet = sheets?.[which] ?? null;
  const tabName = t(`frame.${m.id}.tab.${tab.id}`);
  const label = (/** @type {FormField} */ f) => t(`frame.${m.id}.f.${f.as ?? f.col}`);
  const moment = (/** @type {FormField} */ f) => (f.virtual ?? spec.fields[f.col])?.type === 'datetime';

  const open = (/** @type {Sheet[]} */ list) => {
    if (!list.length || !list.some((x) => x.rows.length)) { setFailed(t('frame.records.imp.empty')); return; }
    const first = Math.max(0, list.findIndex((x) => x.rows.length));
    setSheets(list); setWhich(first); setFailed('');
    setCols(matchColumns(m, fields, list[first].headers, moment));
  };
  const pick = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (!file) return;
    try { open(await readFile(file)); } catch { setFailed(t('frame.records.imp.failed')); }
  };

  // Every row as the values it'll be saved with, and why a row is skipped.
  const plan = useMemo(() => (sheet ? planRows(m, tab, sheet, cols, rows, picks) : null), [sheet, cols, rows, picks]);
  const going = plan?.filter((x) => !x.bad.length && !(same && x.dup)) ?? [];
  const skipped = plan?.filter((x) => x.bad.length) ?? [];
  const dups = plan?.filter((x) => !x.bad.length && x.dup) ?? [];
  const unreadN = going.reduce((n, x) => n + x.unread.length, 0);

  const run = async () => {
    if (!sheet) {
      // The pasted rows.
      open(paste.trim() ? [sheetOf(tabName, parseDelimited(paste))] : []);
      return;
    }
    if (!going.length) return;
    setBusy(0);
    const now = Date.now();
    for (let i = 0; i < going.length; i += BATCH) {
      await library.change(going.slice(i, i + BATCH).flatMap((x) => x.changes));
      setBusy(Math.min(going.length, i + BATCH));
    }
    const keys = going.map((x) => x.key);
    const created = going.flatMap((x) => x.created);
    say(t('frame.records.imp.done', { n: going.length, tab: tabName }), () => library.change([
      ...trashRecord(tab.table, keys, Date.now()),
      ...created.map((c) => { const [table, key] = c.split(' '); return { o: /** @type {const} */ ('set'), t: table, k: key, v: { TrashedAt: now } }; }),
    ]), t('frame.undo'));
    onClose();
  };

  /** A value as the preview shows it. @param {FormField} f @param {any} x */
  const shown = (f, x) => {
    const fs = f.virtual ?? spec.fields[f.col];
    if (x == null) return '';
    if (fs.type === 'check') return x ? t('frame.records.imp.yes') : '';
    if (fs.type === 'choice' && f.words) return t(`frame.${m.id}.o.${f.col}.${x}`);
    if (fs.type === 'ref' && !f.create) return (picks[f.pick ?? ''] ?? []).find((p) => p.key === x)?.name ?? '';
    if (fs.type === 'datetime') return new Date(x).toLocaleString();
    return String(x);
  };
  const mapped = fields.filter((f) => cols[f.col] != null);
  const why = (/** @type {{ n: number, bad: string[] }} */ x) => t('frame.records.imp.row', { row: x.n, fields: x.bad.map((c) => label(fields.find((f) => f.col === c) ?? tab.fields.find((f) => f.col === c) ?? { col: c })).join(', ') });

  return (
    <FormSheet open onClose={onClose} id={`fr-imp-${m.id}-${tab.id}`} title={t('frame.records.imp.title', { tab: tabName })} onSubmit={run}
      onClear={() => { setSheets(null); setPaste(''); setFailed(''); setCols({}); }}
      submit={busy != null ? t('frame.records.imp.busy', { done: busy, n: going.length }) : sheet ? t('frame.records.imp.submit', { n: going.length }) : t('frame.records.imp.read')}
      canSubmit={sheet ? going.length > 0 : paste.trim().length > 0} busy={busy != null}>
      {!sheet && (
        <>
          <p class="fr-hint is-wide fr-imp__intro"><Icon name="lock" />{t('frame.records.imp.private')}</p>
          <Field label={t('frame.records.imp.file')} hint={t('frame.records.imp.fileHint')} wide>
            <input class="fr-input" type="file" accept=".xlsx,.csv,.tsv,.txt,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={pick} />
          </Field>
          <Field label={t('frame.records.imp.paste')} hint={t('frame.records.imp.pasteHint')} wide>
            <textarea class="fr-input fr-imp__paste" rows={5} value={paste} spellcheck={false} onInput={(e) => setPaste(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
          </Field>
          {failed && <p class="fr-hint fr-records__error" role="alert">{failed}</p>}
        </>
      )}
      {sheet && plan && (
        <>
          {sheets && sheets.length > 1 && (
            <Field label={t('frame.records.imp.sheet')} wide>
              <select class="fr-select" value={String(which)} onChange={(e) => { const i = Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value); setWhich(i); setCols(matchColumns(m, fields, sheets[i].headers, moment)); }}>
                {sheets.map((x, i) => <option key={x.name} value={String(i)}>{x.name}</option>)}
              </select>
            </Field>
          )}
          <fieldset class="fr-formfield is-wide fr-imp__match">
            <legend class="fr-label">{t('frame.records.imp.match')}</legend>
            <p class="fr-hint">{t('frame.records.imp.matchHint', { n: sheet.rows.length })}</p>
            <div class="fr-imp__grid">
              {fields.map((f) => (
                <label key={f.col} class="fr-imp__pair">
                  <span class="fr-imp__field">{label(f)}{(f.virtual ?? spec.fields[f.col]).required && !f.optional && <span class="fr-imp__need">{t('frame.records.imp.needed')}</span>}</span>
                  <select class="fr-select" value={cols[f.col] == null ? '' : String(cols[f.col])} onChange={(e) => {
                    const x = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
                    setCols((was) => { const next = { ...was }; if (x === '') delete next[f.col]; else next[f.col] = Number(x); return next; });
                  }}>
                    <option value="">{t('frame.records.imp.leave')}</option>
                    {sheet.headers.map((h, i) => <option key={i} value={String(i)}>{h}</option>)}
                  </select>
                  {moment(f) && cols[f.col] != null && (
                    <select class="fr-select" aria-label={t('frame.records.imp.timeOf', { field: label(f) })} value={cols[`${f.col}@time`] == null ? '' : String(cols[`${f.col}@time`])} onChange={(e) => {
                      const x = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
                      setCols((was) => { const next = { ...was }; if (x === '') delete next[`${f.col}@time`]; else next[`${f.col}@time`] = Number(x); return next; });
                    }}>
                      <option value="">{t('frame.records.imp.timeSame')}</option>
                      {sheet.headers.map((h, i) => <option key={i} value={String(i)}>{t('frame.records.imp.timeIn', { column: h })}</option>)}
                    </select>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
          {mapped.length > 0 && (
            <div class="is-wide fr-imp__preview">
              <p class="fr-label">{t('frame.records.imp.preview')}</p>
              <div class="fr-tablewrap">
                <table class="fr-table fr-imp__table">
                  <thead><tr><th scope="col">{t('frame.records.imp.rowHead')}</th>{mapped.map((f) => <th key={f.col} scope="col">{label(f)}</th>)}</tr></thead>
                  <tbody>
                    {plan.slice(0, SHOWN).map((x) => (
                      <tr key={x.n} class={x.bad.length ? 'fr-imp__bad' : x.dup && same ? 'fr-imp__dup' : ''}>
                        <th scope="row">{x.n}</th>
                        {mapped.map((f) => <td key={f.col}>{x.unread.includes(f.col) ? <em class="fr-imp__unread">{t('frame.records.imp.unread')}</em> : shown(f, x.v[f.col])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {SHOWN < plan.length && <p class="fr-hint">{t('frame.records.imp.moreRows', { n: plan.length - SHOWN })}</p>}
            </div>
          )}
          <div class="is-wide fr-imp__sum" role="status">
            <p class="fr-imp__ready"><Icon name="done" />{t('frame.records.imp.ready', { n: going.length })}</p>
            {unreadN > 0 && <p class="fr-hint">{t('frame.records.imp.unreadNote', { n: unreadN })}</p>}
            {skipped.length > 0 && (
              <details class="fr-imp__skipped">
                <summary>{t('frame.records.imp.skipped', { n: skipped.length })}</summary>
                <ul>{skipped.slice(0, 50).map((x) => <li key={x.n}>{why(x)}</li>)}</ul>
              </details>
            )}
          </div>
          {dups.length > 0 && (
            <label class="fr-check fr-formfield is-wide">
              <input type="checkbox" checked={same} onChange={(e) => setSame(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              <span>{t('frame.records.imp.same', { n: dups.length })}</span>
            </label>
          )}
        </>
      )}
    </FormSheet>
  );
}

/** A cell for a .csv file: quoted when it needs to be, and a leading = + - @ made plain text so a spreadsheet never runs it. @param {unknown} x */
export const csvCell = (x) => {
  let s = x == null ? '' : String(x);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * A tab's rows as a .csv file, with the form's words as the headers and values as the cards
 * show them (a picked row's name, a choice's words), so it imports back the same way.
 * @param {RecordModule} m @param {RecordTab} tab @param {any[]} rows @param {Picks} picks
 */
export function csvOfRows(m, tab, rows, picks) {
  const spec = TABLES[tab.table];
  const fields = tab.fields.filter((f) => !f.virtual && !f.importOnly && spec.fields[f.col]);
  const head = fields.map((f) => csvCell(t(`frame.${m.id}.f.${f.as ?? f.col}`))).join(',');
  const cell = (/** @type {FormField} */ f, /** @type {any} */ r) => {
    const fs = spec.fields[f.col], x = r[f.col];
    if (x == null) return '';
    if (fs.type === 'ref') return (picks[f.pick ?? ''] ?? []).find((p) => p.key === x)?.name ?? '';
    if (fs.type === 'choice' && f.words) return t(`frame.${m.id}.o.${f.col}.${x}`);
    if (fs.type === 'check') return x ? t('frame.records.imp.yes') : '';
    if (fs.type === 'datetime' && typeof x === 'number') { const d = new Date(x); const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; }
    return x;
  };
  return `${[head, ...rows.map((r) => fields.map((f) => csvCell(cell(f, r))).join(','))].join('\r\n')}\r\n`;
}
