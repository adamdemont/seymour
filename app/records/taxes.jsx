// Taxes (Finances; modules redesign, December 16; prototype "Taxes"): gather each tax year's
// documents as they arrive instead of in April, keep deductible expenses together, and see the
// federal dates (core/tax-dates.js). Commons TaxDocuments and TaxReturns, your own rows; the
// documents themselves stay wherever you keep them (a link is all Seymour holds). Deductions are
// Budget's transactions marked Tax deductible. Seymour gives no tax advice.

import { t } from '@core/catalog.js';
import { taxDates, workingYear, businessDay } from '@core/tax-dates.js';
import { today, daysBetween } from '@db/v2/records.js';
import { orgKey } from '@db/v2/store-career.js';
import { RecordsScreen, SummaryList, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { BUDGET } from './budget.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('@db/v2/store.js').Change} Change */

/** A date with its weekday: "Thu, Apr 15, 2027". @param {string} d */
const longDay = (d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
/** The next federal date from today for the year being gathered (or the one after). */
export function nextDate(now = today()) {
  const y = workingYear(now);
  return [...taxDates(y - 1), ...taxDates(y), ...taxDates(y + 1)].find((d) => d.date >= now) ?? null;
}
/** The filing deadline for a tax year. @param {number} y */
const filingDay = (y) => /** @type {string} */ (taxDates(y).find((d) => d.id === 'file')?.date);

/** A form's amount as a number, or what was typed. @param {unknown} x */
const num = (x) => {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && String(x ?? '').trim() !== '' ? n : x;
};
/** The keys the last "Copy last year's list" made, for Undo. @type {string[]} */
let copied = [];

/** The documents of the latest year before this one that has any, as this year's list, still to arrive. @param {any[]} rows @param {number} year */
export function copyList(rows, year) {
  const before = rows.filter((r) => year > r.TaxYear);
  if (!before.length) return [];
  const last = Math.max(...before.map((r) => r.TaxYear));
  const have = new Set(rows.filter((r) => r.TaxYear === year).map((r) => `${r.DocumentType}|${r.IssuerOrganizationID ?? ''}`));
  return before.filter((r) => r.TaxYear === last && !have.has(`${r.DocumentType}|${r.IssuerOrganizationID ?? ''}`));
}

const txTab = /** @type {RecordTab} */ (BUDGET.tabs.find((x) => x.id === 'tx'));

/**
 * The federal dates in the year ahead (prototype "Deadlines"), worked out on this device: the
 * estimated payments, the day employers and banks must send W-2s and 1099s (January 31, or the
 * next business day), the filing deadline and the one with an extension. A filing deadline
 * whose federal return is filed says so.
 * @param {any[]} returns @param {string} [now]
 */
export function deadlines(returns, now = today()) {
  const y = workingYear(now);
  const until = `${Number(now.slice(0, 4)) + 1}${now.slice(4)}`;
  /** @type {{ id: string, date: string, year: number }[]} */ const out = [];
  for (const yy of [y - 1, y, y + 1]) {
    for (const d of taxDates(yy)) out.push({ ...d, year: yy });
    out.push({ id: 'forms', date: businessDay(`${yy + 1}-01-31`), year: yy });
  }
  const filed = new Set(returns.filter((r) => r.Jurisdiction === 'Federal' && !['Not Started', 'In Progress'].includes(r.Status)).map((r) => r.TaxYear));
  return out.filter((d) => d.date >= now && until >= d.date)
    .filter((d) => !(d.id === 'extended' && filed.has(d.year)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((d) => ({ ...d, filed: d.id === 'file' && filed.has(d.year), left: daysBetween(now, d.date) }));
}

/** @param {any[]} returns */
const Deadlines = (returns) => (
  <>
    <SummaryList label={t('frame.taxes.tab.deadlines')} items={deadlines(returns).map((d) => ({
      key: `${d.id}-${d.year}`, title: t(`frame.taxes.date.${d.id}`),
      meta: [longDay(d.date), t('frame.taxes.forYear', { year: String(d.year) }), ['q1', 'q2', 'q3', 'q4'].includes(d.id) ? t('frame.taxes.ifEstimated') : null],
      badge: d.filed ? { text: t('frame.taxes.o.Status.Filed'), tone: 'ok' } : 30 >= d.left ? { text: t('frame.taxes.dueIn', { n: d.left }), tone: d.left === 0 ? 'bad' : 'warn' } : null,
    }))} />
    <p class="fr-hint fr-records__none">{t('frame.taxes.datesNote')}</p>
  </>
);

/** @type {RecordModule} */
export const TAXES = {
  id: 'taxes', group: 'finances', icon: 'taxes', picks: ['career.orgs', 'budget.lineNames', 'budget.accountNames'], note: 'frame.taxes.note',
  sub: (all) => {
    const y = workingYear(today());
    const docs = all.docs.filter((r) => r.TaxYear === y);
    const file = longDay(filingDay(y));
    return docs.length ? t('frame.taxes.sub', { year: String(y), n: docs.filter((r) => r.ReceivedDate).length, of: docs.length, file }) : t('frame.taxes.subEmpty', { year: String(y), file });
  },
  tabs: [
    {
      id: 'docs', table: 'TaxDocuments', query: 'taxes.docs', icon: 'file-check',
      fields: [
        { col: 'DocumentType', words: true, hint: true }, { col: 'TaxYear' },
        { col: 'IssuerOrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey } },
        { col: 'Amount', hint: true }, { col: 'ReceivedDate', hint: true }, { col: 'FileURL', hint: true, table: false },
      ],
      defaults: () => ({ TaxYear: workingYear(today()), DocumentType: 'W-2' }),
      sort: (a, b) => b.TaxYear - a.TaxYear || Number(Boolean(a.ReceivedDate)) - Number(Boolean(b.ReceivedDate)) || a.DocumentType.localeCompare(b.DocumentType),
      title: (r, typed) => {
        const issuer = r.IssuerName ?? typed?.IssuerOrganizationID;
        const type = t(`frame.taxes.o.DocumentType.${r.DocumentType}`);
        return issuer ? t('frame.taxes.docFrom', { type, issuer }) : type;
      },
      meta: (r) => [t('frame.taxes.taxYear', { year: String(r.TaxYear) }), r.ReceivedDate ? t('frame.taxes.arrived', { date: day(r.ReceivedDate) }) : t('frame.taxes.waiting'),
        r.Amount != null ? dollars(r.Amount) : null],
      badges: (r) => [r.ReceivedDate ? { text: t('frame.taxes.in'), tone: /** @type {const} */ ('ok') } : today() > `${r.TaxYear + 1}-02-15` && r.TaxYear === workingYear(today()) && { text: t('frame.taxes.late'), tone: /** @type {const} */ ('warn') }],
      actions: [{
        id: 'got', icon: 'done', label: 'frame.taxes.gotIt', primary: true, when: (r) => !r.ReceivedDate,
        run: (r) => [{ o: 'set', t: 'TaxDocuments', k: r.key, v: { ReceivedDate: today() } }],
        said: (r) => t('frame.taxes.gotSaid', { name: t(`frame.taxes.o.DocumentType.${r.DocumentType}`) }),
        undo: (r) => [{ o: 'set', t: 'TaxDocuments', k: r.key, v: { ReceivedDate: null } }],
      }],
      stats: (rows) => {
        const y = workingYear(today());
        const docs = rows.filter((r) => r.TaxYear === y);
        const next = nextDate();
        return [
          { label: t('frame.taxes.stat.in', { year: String(y) }), value: t('frame.taxes.stat.of', { n: docs.filter((r) => r.ReceivedDate).length, of: docs.length }) },
          ...(next ? [{ label: t('frame.taxes.stat.next'), value: day(next.date), note: t(`frame.taxes.date.${next.id}`) }] : []),
        ];
      },
      tools: [{
        id: 'copy', icon: 'copy', label: 'frame.taxes.copyList', when: (rows) => copyList(rows, workingYear(today())).length > 0,
        run: (rows) => {
          const y = workingYear(today()), now = Date.now();
          const list = copyList(rows, y);
          copied = list.map((r) => `${r.key}>${y}`);
          return list.flatMap((r) => /** @type {Change[]} */ ([
            { o: 'put', t: 'TaxDocuments', k: `${r.key}>${y}`, v: { TaxYear: y, DocumentType: r.DocumentType, IssuerOrganizationID: r.IssuerOrganizationID, ReceivedDate: null, TrashedAt: null, CreatedAt: now } },
            { o: 'set', t: 'TaxDocuments', k: `${r.key}>${y}`, v: { TrashedAt: null } },
          ]));
        },
        said: () => t('frame.taxes.copied', { n: copied.length, year: String(workingYear(today())) }),
        undo: () => copied.map((k) => /** @type {Change} */ ({ o: 'set', t: 'TaxDocuments', k, v: { TrashedAt: Date.now() } })),
      }],
    },
    {
      ...txTab, id: 'deductions', query: 'taxes.deductions', icon: 'receipt', tools: [],
      defaults: (rows) => ({ ...(txTab.defaults?.(rows, {}) ?? {}), IsTaxDeductible: 1 }),
      stats: (rows) => {
        const y = workingYear(today());
        const sum = (/** @type {number} */ yy) => rows.filter((r) => r.TransactionDate.startsWith(String(yy))).reduce((s, r) => s - r.Amount, 0);
        return [
          { label: t('frame.taxes.stat.deductions', { year: String(y) }), value: dollars(sum(y)), note: t('frame.taxes.stat.nItems', { n: rows.filter((r) => r.TransactionDate.startsWith(String(y))).length }) },
          { label: t('frame.taxes.stat.deductions', { year: String(y - 1) }), value: dollars(sum(y - 1)) },
        ];
      },
      badges: () => [],
    },
    {
      id: 'deadlines', table: 'TaxReturns', query: 'taxes.returns', icon: 'calendar', fields: [], title: () => '',
      view: Deadlines, always: true, addTo: 'returns', count: (rows) => deadlines(rows).filter((d) => 30 >= d.left && !d.filed).length || /** @type {any} */ (undefined),
    },
    {
      id: 'returns', table: 'TaxReturns', query: 'taxes.returns', icon: 'scale',
      fields: [
        { col: 'TaxYear' }, { col: 'Jurisdiction', words: true }, { col: 'Status', words: true }, { col: 'FilingStatus', words: true },
        { col: 'FiledDate' }, { col: 'Outcome', virtual: { type: 'choice', options: ['refund', 'owed'] }, words: true, table: false },
        { col: 'RefundOrAmountOwed', hint: true }, { col: 'FileURL', hint: true, table: false },
      ],
      defaults: (rows) => ({ TaxYear: workingYear(today()), Jurisdiction: rows.some((r) => r.TaxYear === workingYear(today()) && r.Jurisdiction === 'Federal') ? 'State' : 'Federal', Status: 'Not Started' }),
      toForm: (row) => (row.RefundOrAmountOwed == null ? {} : { Outcome: 0 > row.RefundOrAmountOwed ? 'owed' : 'refund', RefundOrAmountOwed: Math.abs(row.RefundOrAmountOwed) }),
      before: (v) => {
        const a = num(v.RefundOrAmountOwed);
        return { ...v, RefundOrAmountOwed: typeof a === 'number' ? (v.Outcome === 'owed' ? -Math.abs(a) : Math.abs(a)) : a };
      },
      title: (r) => t(`frame.taxes.returnTitle.${r.Jurisdiction}`, { year: String(r.TaxYear) }),
      meta: (r) => [
        t(`frame.taxes.o.Status.${r.Status}`), r.FilingStatus ? t(`frame.taxes.o.FilingStatus.${r.FilingStatus}`) : null,
        r.FiledDate ? t('frame.taxes.filed', { date: day(r.FiledDate) }) : r.Jurisdiction === 'Federal' ? t('frame.taxes.due', { date: longDay(filingDay(r.TaxYear)) }) : null,
        r.RefundOrAmountOwed != null ? t(0 > r.RefundOrAmountOwed ? 'frame.taxes.owed' : 'frame.taxes.refund', { amount: dollars(Math.abs(r.RefundOrAmountOwed)) }) : null,
        r.Docs ? t('frame.taxes.docsIn', { n: r.DocsIn, of: r.Docs }) : null,
      ],
      badges: (r) => {
        const open = r.Status === 'Not Started' || r.Status === 'In Progress';
        const left = daysBetween(today(), filingDay(r.TaxYear));
        return [
          r.Status === 'Accepted' && { text: t('frame.taxes.o.Status.Accepted'), tone: /** @type {const} */ ('ok') },
          r.Status === 'Rejected' && { text: t('frame.taxes.o.Status.Rejected'), tone: /** @type {const} */ ('bad') },
          open && r.Jurisdiction === 'Federal' && left >= 0 && 30 >= left && { text: t('frame.taxes.dueIn', { n: left }), tone: /** @type {const} */ ('warn') },
        ];
      },
      actions: [{
        id: 'filed', icon: 'done', label: 'frame.taxes.filedIt', when: (r) => r.Status === 'Not Started' || r.Status === 'In Progress',
        run: (r) => [{ o: 'set', t: 'TaxReturns', k: r.key, v: { Status: 'Filed', FiledDate: today() } }],
        said: (r) => t('frame.taxes.filedSaid', { name: t(`frame.taxes.returnTitle.${r.Jurisdiction}`, { year: String(r.TaxYear) }) }),
        undo: (r) => [{ o: 'set', t: 'TaxReturns', k: r.key, v: { Status: r.Status, FiledDate: r.FiledDate } }],
      }],
      stats: () => {
        const y = workingYear(today());
        const d = taxDates(y);
        return [
          { label: t('frame.taxes.stat.file', { year: String(y) }), value: day(/** @type {string} */ (d.find((x) => x.id === 'file')?.date)) },
          { label: t('frame.taxes.stat.extended'), value: day(/** @type {string} */ (d.find((x) => x.id === 'extended')?.date)) },
        ];
      },
    },
  ],
};

export function TaxesScreen() {
  // Deductions are Budget's transactions, and read with its words.
  const ours = useWords('taxes');
  const ready = useWords('budget') && ours;
  return ready ? <RecordsScreen m={TAXES} /> : <div class="fr-screen fr-g-finances" />;
}
