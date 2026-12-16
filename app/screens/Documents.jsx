// Documents (Government; modules redesign, December 15; prototype "Documents"): your
// government-issued IDs, licenses and permits, and records, in three tabs. Each shows who
// issued it, when it expires (with a "Renew soon" note 200 days ahead, or its own lead time),
// the last four characters of its number and where the paper is kept. Never a whole number:
// the store keeps the last four of whatever is typed. Synced table PersonDocuments (commons 1.17.0).

import { useState, useEffect } from 'preact/hooks';
import { startAdd, takeStart } from '../start-add.js';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { EditTable, useView } from '../EditTable.jsx';
import { ISSUERS, issuerName } from '../us-places.js';
import { ruleFor, leadFor, variantsOf, SHOW_SOON_DAYS } from '@core/renewal.js';

/** @typedef {{ key: string, category: string, type: string, name: string | null, place: string | null, last: string | null, issued: string | null, expires: string | null, lead: number | null, url: string | null, ruleId: number | null, keptAt: string | null, status: string | null, notes: string | null }} Doc */

const DAY = 86_400_000;
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
/** Days from today to a date (YYYY-MM-DD, or a year or month, read as its first day). @param {string} d */
export function daysTo(d, now = Date.now()) {
  const [y, m = '01', day = '01'] = d.split('-');
  const at = new Date(Number(y), Number(m) - 1, Number(day)).getTime();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return Math.round((at - today.getTime()) / DAY);
}
const dateWords = (/** @type {string} */ d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Intl.DateTimeFormat(getFormatLocale(), { year: 'numeric', month: 'short', day: day ? 'numeric' : undefined }).format(new Date(y, (m || 1) - 1, day || 1));
};
const nameOf = (/** @type {Doc} */ d) => d.name || t(`frame.docs.types.${d.type}`);
/** Whether it's time to start renewing: inside its lead time, or six months when none is known. @param {Doc} d */
const dueSoon = (d) => d.expires != null && (d.lead ?? SHOW_SOON_DAYS) >= daysTo(d.expires);
/** @typedef {import('@core/renewal.js').RenewalRule} Rule */
const useRules = () => /** @type {Rule[]} */ (useQuery('documents.rules').result.value ?? []);
const dayWords = (/** @type {string} */ d) => dateWords(d);

/** What commons' rule says about renewing it: online or not, its notes, and when its source was last confirmed. @param {{ rule: Rule }} props */
function RuleNote({ rule }) {
  return (
    <div class="fr-docs__rule">
      {rule.online === 1 && <b>{t('frame.docs.rule.online')} </b>}
      {rule.years != null && <span>{t('frame.docs.rule.years', { n: rule.years })} </span>}
      {rule.notes && <span>{rule.notes} </span>}
      <span class="fr-docs__meta">{t('frame.docs.rule.confirmed', { date: dayWords(rule.checked) })} <a href={rule.source} target="_blank" rel="noopener noreferrer">{t('frame.docs.rule.source')}<Icon name="ext" /></a></span>
    </div>
  );
}

/** Each kind's address under /documents: plain words, not the stored category. */
const SLUG = /** @type {Record<typeof store.DOC_CATEGORIES[number], string>} */ ({ ID: 'ids', 'License or Permit': 'licenses', Record: 'records' });
const CATEGORY_OF = /** @type {Record<string, typeof store.DOC_CATEGORIES[number]>} */ (Object.fromEntries(Object.entries(SLUG).map(([c, slug]) => [slug, c])));

export function DocumentsScreen() {
  const ready = useWords('documents');
  const rows = /** @type {Doc[] | null} */ (useQuery('documents.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useView('documents');
  const tab = CATEGORY_OF[route.value.params.tab ?? ''] ?? 'ID';
  // Follow anything (app/start-add.js): a document named in Add opens the form on its tab.
  const asked = startAdd.value;
  useEffect(() => {
    if (!ready || rows === null || asked?.module !== 'documents') return;
    if (takeStart('documents')) setAdding(true);
  }, [ready, rows === null, asked]);
  if (!ready || rows === null) return <div class="fr-screen fr-docs fr-g-government" />;
  const shown = rows.filter((d) => d.category === tab);
  const soon = rows.filter(dueSoon);
  return (
    <div class="fr-screen fr-docs fr-g-government">
      <ScreenHead title={t('frame.section.documents')} sub={t('frame.docs.sub')}
        actions={<button type="button" class="fr-btn fr-btn--primary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.docs.add')}</button>} />
      <ModuleTabs base="/documents" module="expirations" label={t('frame.section.documents')} current={SLUG[tab]}
        tabs={store.DOC_CATEGORIES.map((c) => ({ id: SLUG[c], label: t(`frame.docs.tab.${c}`), n: rows.filter((d) => d.category === c).length }))}
        view={{ value: view, onChange: setView }} />
      <DocumentForm key={tab} open={adding} category={tab} doc={null} onClose={() => setAdding(false)} />
      {soon.length > 0 && (
        <div class="fr-docs__soon" role="status">
          <Icon name="warn" />
          <div><b>{t('frame.docs.soon', { names: soon.map(nameOf).join(', ') })}</b>
            <div class="fr-docs__meta">{soon.map((d) => `${dateWords(/** @type {string} */ (d.expires))} (${inDays(/** @type {string} */ (d.expires))})`).join(' · ')}</div></div>
        </div>
      )}
      {shown.length ? view === 'table' ? <DocumentsTable rows={shown} category={tab} /> : <ul class="fr-docs__list">{shown.map((d) => <DocRow key={d.key} d={d} />)}</ul>
         : <Empty title={t(`frame.docs.empty.${tab}.title`)} text={t(`frame.docs.empty.${tab}.text`)} />}
    </div>
  );
}

/** How far off, in words a person uses: days up to two months, then months up to two years, then years. */
const inDays = (/** @type {string} */ d) => {
  const n = daysTo(d), a = Math.abs(n);
  const [unit, v] = a < 60 ? ['', a] : a < 730 ? ['Months', Math.round(a / 30.44)] : ['Years', Math.round(a / 365.25)];
  return t(`frame.docs.${n >= 0 ? 'in' : 'ago'}${unit}`, { n: v });
};

/** One document. @param {{ d: Doc }} props */
function DocRow({ d }) {
  const rule = useRules().find((r) => r.id === d.ruleId) ?? null;
  const [renewing, setRenewing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState('');
  const n = d.expires ? daysTo(d.expires) : null;
  const cls = n == null ? '' : n < 0 ? 'fr-docs__late' : dueSoon(d) ? 'fr-docs__soonish' : '';
  const renew = (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    library.change(store.renewDocument(d.key, date));
    say(t('frame.docs.renewDone', { name: nameOf(d), date: dateWords(date) }));
    setRenewing(false);
  };
  return (
    <li class="fr-docs__row">
      <div>
        <div class="fr-docs__name">{nameOf(d)}</div>
        <div class="fr-docs__meta">{[issuerName(d.place), d.last ? t('frame.docs.endsIn', { last: d.last }) : '', d.keptAt ? t('frame.docs.kept', { where: d.keptAt }) : ''].filter(Boolean).join(' · ')}</div>
        {rule && <details class="fr-docs__about"><summary>{t('frame.docs.rule.about')}</summary><RuleNote rule={rule} /></details>}
      </div>
      <div class={`fr-docs__when ${cls}`}>
        {d.expires ? <><b>{dateWords(d.expires)}</b>{n != null && n < 0 ? t('frame.docs.expired') : inDays(d.expires)}</> : t('frame.docs.noExpiry')}
      </div>
      <div class="fr-docs__acts">
        {d.expires && <button type="button" class="fr-btn" aria-expanded={renewing} onClick={() => setRenewing(!renewing)}><Icon name="refresh" />{t('frame.docs.renewed')}</button>}
        {d.url && <a class="fr-btn" href={d.url} target="_blank" rel="noopener noreferrer">{t('frame.docs.renewLink')}<Icon name="ext" /></a>}
        <button type="button" class="fr-btn" onClick={() => setEditing(true)} aria-label={t('frame.docs.changeLabel', { name: nameOf(d) })}><Icon name="edit" />{t('frame.docs.change')}</button>
        <ConfirmButton icon="trash" label={t('frame.docs.remove')} confirm={t('frame.docs.removeConfirm')}
          onConfirm={() => { library.change(store.removeDocument(d.key, Date.now())); say(t('frame.docs.removed', { name: nameOf(d) }), () => restoreRow('PersonDocuments', d.key), t('frame.undo')); }} />
        {renewing && (
          <form class="fr-toolbar" onSubmit={renew}>
            <label>{t('frame.docs.newDate')} <input type="date" class="fr-input" required value={date} onInput={(e) => setDate(val(e))} /></label>
            <button type="submit" class="fr-btn fr-btn--primary">{t('frame.docs.renewSave')}</button>
          </form>
        )}
      </div>
      {editing && <DocumentForm open category={/** @type {typeof store.DOC_CATEGORIES[number]} */ (d.category)} doc={d} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** The add or change form, in the app's form sheet. @param {{ open: boolean, category: typeof store.DOC_CATEGORIES[number], doc: Doc | null, onClose: () => void }} props */
function DocumentForm({ open, category, doc, onClose }) {
  const [cat, setCat] = useState(category);
  const [type, setType] = useState(doc?.type ?? store.DOC_TYPES[category][0]);
  const [name, setName] = useState(doc?.name ?? '');
  const [place, setPlace] = useState(doc ? doc.place ?? '' : category === 'ID' ? 'country:US' : 'state:US-FL');
  const [number, setNumber] = useState('');
  const [clearNumber, setClearNumber] = useState(false);
  const [expires, setExpires] = useState(doc?.expires ?? '');
  const [keptAt, setKeptAt] = useState(doc?.keptAt ?? '');
  const [ownUrl, setUrl] = useState(/** @type {string | null} */ (doc ? doc.url ?? '' : null));
  const [ownLead, setLead] = useState(/** @type {string | null} */ (doc ? (doc.lead == null ? '' : String(doc.lead)) : null));
  const [variant, setVariant] = useState('');
  const rules = useRules();
  const variants = variantsOf(rules, type, place);
  const rule = ruleFor(rules, type, place, variant);
  // A matched rule fills in the renewal page and lead time until you type your own.
  const url = ownUrl ?? rule?.url ?? '';
  const lead = ownLead ?? String(leadFor(rule) ?? '');
  const reset = () => { setCat(category); setType(store.DOC_TYPES[category][0]); setName(''); setNumber(''); setClearNumber(false); setExpires(''); setKeptAt(''); setUrl(null); setLead(null); setVariant(''); };
  const add = () => {
    const days = /^\d+$/.test(lead.trim()) ? Number(lead.trim()) : null;
    const named = name.trim() || (variants.length ? variant : '');
    const shown = named || t(`frame.docs.types.${type}`);
    if (doc) {
      library.change(store.editDocument(doc.key, { type, name: named || null, placeKey: place || null, number: number || null, clearNumber, expires: expires || null, keptAt,
        renewalUrl: url || null, leadDays: days, ruleId: rule?.id ?? (type === doc.type && place === doc.place ? doc.ruleId : null) }));
      say(t('frame.docs.saved', { name: shown }));
    } else {
      library.change(store.addDocument({ category: cat, type, name: named, placeKey: place, number, expires: expires || null, keptAt, renewalUrl: url, leadDays: days, ruleId: rule?.id ?? null, now: Date.now() }).changes);
      say(t('frame.docs.added', { name: shown }));
      reset();
    }
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={doc ? `fr-doc-${doc.key}` : 'fr-docform'} title={doc ? t('frame.docs.changeTitle', { name: nameOf(doc) }) : t('frame.docs.addTitle')}
      onSubmit={add} onClear={reset} submit={t(doc ? 'frame.docs.saveChanges' : 'frame.docs.save')}>
      {!doc && <Field label={t('frame.docs.category')}>
        <select class="fr-select" value={cat} onChange={(e) => { const c = /** @type {typeof store.DOC_CATEGORIES[number]} */ (val(e)); setCat(c); setType(store.DOC_TYPES[c][0]); }}>
          {store.DOC_CATEGORIES.map((c) => <option key={c} value={c}>{t(`frame.docs.tab.${c}`)}</option>)}
        </select>
      </Field>}
      <Field label={t('frame.docs.type')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>
          {store.DOC_TYPES[cat].map((x) => <option key={x} value={x}>{t(`frame.docs.types.${x}`)}</option>)}
        </select>
      </Field>
      {variants.length > 0 && (
        <Field label={t('frame.docs.program')}>
          <select class="fr-select" value={variant} onChange={(e) => setVariant(val(e))}>
            <option value="">{t('frame.docs.programPick')}</option>
            {variants.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </Field>
      )}
      <Field label={t('frame.docs.name')} wide>
        <input class="fr-input" type="text" value={name} maxLength={200} autoComplete="off" placeholder={t(`frame.docs.namePlaceholder.${cat}`)} onInput={(e) => setName(val(e))} />
      </Field>
      <Field label={t('frame.docs.issuer')}>
        <select class="fr-select" value={place} onChange={(e) => setPlace(val(e))}>
          {ISSUERS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
      </Field>
      {rule && <div class="fr-formfield is-wide"><RuleNote rule={rule} /></div>}
      <Field label={t('frame.docs.expires')}>
        <input class="fr-input" type="date" value={expires} onInput={(e) => setExpires(val(e))} />
      </Field>
      <Field label={t('frame.docs.number')} hint={doc?.last && !clearNumber ? t('frame.docs.numberKept', { last: doc.last }) : t('frame.docs.numberHelp')}>
        <input class="fr-input" type="text" value={number} autoComplete="off" spellcheck={false} disabled={clearNumber} onInput={(e) => setNumber(val(e))} />
      </Field>
      {doc?.last && <label class="fr-check"><input type="checkbox" checked={clearNumber} onChange={(e) => setClearNumber(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} /> {t('frame.docs.clearNumber')}</label>}
      <Field label={t('frame.docs.keptAt')}>
        <input class="fr-input" type="text" value={keptAt} maxLength={200} autoComplete="off" placeholder={t('frame.docs.keptPlaceholder')} onInput={(e) => setKeptAt(val(e))} />
      </Field>
      <Field label={t('frame.docs.renewal')} wide>
        <input class="fr-input" type="url" value={url} placeholder="https://" onInput={(e) => setUrl(val(e))} />
      </Field>
      <Field label={t('frame.docs.lead')} hint={rule ? '' : t('frame.docs.leadHelp')}>
        <input class="fr-input" type="number" inputMode="numeric" min="0" max="3650" value={lead} onInput={(e) => setLead(val(e))} />
      </Field>
    </FormSheet>
  );
}

/** Documents as a table you change in place (app/EditTable.jsx). @param {{ rows: Doc[], category: typeof store.DOC_CATEGORIES[number] }} props */
function DocumentsTable({ rows, category }) {
  const rules = useRules();
  /** @type {import('../EditTable.jsx').Column<Doc>[]} */
  const columns = [
    { id: 'name', label: t('frame.docs.col.name'), type: 'text', get: (d) => d.name, maxLength: 200, show: (d, v) => (typeof v === 'string' && v ? v : nameOf(d)) },
    { id: 'type', label: t('frame.docs.col.type'), type: 'select', get: (d) => d.type, required: true,
      options: store.DOC_TYPES[category].map((x) => /** @type {[string, string]} */ ([x, t(`frame.docs.types.${x}`)])), show: (_, v) => t(`frame.docs.types.${v}`) },
    { id: 'expires', label: t('frame.docs.col.expires'), type: 'date', get: (d) => d.expires, show: (_, v) => (typeof v === 'string' ? dateWords(v) : t('frame.docs.noExpiry')) },
    { id: 'last', label: t('frame.docs.col.last'), type: 'text', get: (d) => d.last, valid: (s) => /^[A-Za-z0-9 -]{1,40}$/.test(s), show: (_, v) => (typeof v === 'string' && v ? v.replace(/[\s-]/g, '').slice(-4) : '') },
    { id: 'keptAt', label: t('frame.docs.col.kept'), type: 'text', get: (d) => d.keptAt, maxLength: 200 },
  ];
  return <EditTable label={t(`frame.docs.tab.${category}`)} rows={rows} rowKey={(d) => d.key} rowName={nameOf} columns={columns}
    save={(d, p) => store.editDocument(d.key, {
      ...('name' in p ? { name: /** @type {string | null} */ (p.name) } : {}),
      ...('type' in p ? { type: String(p.type), ruleId: ruleFor(rules, String(p.type), d.place ?? '', '')?.id ?? null } : {}),
      ...('expires' in p ? { expires: /** @type {string | null} */ (p.expires) } : {}),
      ...('last' in p ? (p.last ? { number: String(p.last) } : { clearNumber: true }) : {}),
      ...('keptAt' in p ? { keptAt: /** @type {string | null} */ (p.keptAt) } : {}),
    })} />;
}
