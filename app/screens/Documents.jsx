// Documents (Government; modules redesign, December 15; prototype "Documents"): your
// government-issued IDs, licenses and permits, and records, in three tabs. Each shows who
// issued it, when it expires (with a "Renew soon" note 200 days ahead, or its own lead time),
// the last four characters of its number and where the paper is kept. Never a whole number:
// the store keeps the last four of whatever is typed. Synced table PersonDocuments (commons 1.17.0).

import { useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { ISSUERS, issuerName } from '../us-places.js';

/** @typedef {{ key: string, category: string, type: string, name: string | null, place: string | null, last: string | null, issued: string | null, expires: string | null, lead: number | null, url: string | null, keptAt: string | null, status: string | null, notes: string | null }} Doc */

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
/** Whether it's time to start renewing: inside its own lead time, or 200 days (passports need months). @param {Doc} d */
const dueSoon = (d) => d.expires != null && (d.lead ?? 200) >= daysTo(d.expires);

/** Each kind's address under /documents: plain words, not the stored category. */
const SLUG = /** @type {Record<typeof store.DOC_CATEGORIES[number], string>} */ ({ ID: 'ids', 'License or Permit': 'licenses', Record: 'records' });
const CATEGORY_OF = /** @type {Record<string, typeof store.DOC_CATEGORIES[number]>} */ (Object.fromEntries(Object.entries(SLUG).map(([c, slug]) => [slug, c])));

export function DocumentsScreen() {
  const ready = useWords('documents');
  const rows = /** @type {Doc[] | null} */ (useQuery('documents.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const tab = CATEGORY_OF[route.value.params.tab ?? ''] ?? 'ID';
  if (!ready || rows === null) return <div class="fr-screen fr-docs fr-g-government" />;
  const shown = rows.filter((d) => d.category === tab);
  const soon = rows.filter(dueSoon);
  return (
    <div class="fr-screen fr-docs fr-g-government">
      <ScreenHead title={t('frame.section.documents')} sub={t('frame.docs.sub')}
        actions={<button type="button" class="fr-btn fr-btn--primary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.docs.add')}</button>} />
      <ModuleTabs base="/documents" module="expirations" label={t('frame.section.documents')} current={SLUG[tab]}
        tabs={store.DOC_CATEGORIES.map((c) => ({ id: SLUG[c], label: t(`frame.docs.tab.${c}`), n: rows.filter((d) => d.category === c).length }))} />
      <AddDocument key={tab} open={adding} category={tab} onClose={() => setAdding(false)} />
      {soon.length > 0 && (
        <div class="fr-docs__soon" role="status">
          <Icon name="warn" />
          <div><b>{t('frame.docs.soon', { names: soon.map(nameOf).join(', ') })}</b>
            <div class="fr-docs__meta">{soon.map((d) => `${dateWords(/** @type {string} */ (d.expires))} (${inDays(/** @type {string} */ (d.expires))})`).join(' · ')}</div></div>
        </div>
      )}
      {shown.length ? <ul class="fr-docs__list">{shown.map((d) => <DocRow key={d.key} d={d} />)}</ul>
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
  const [renewing, setRenewing] = useState(false);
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
      </div>
      <div class={`fr-docs__when ${cls}`}>
        {d.expires ? <><b>{dateWords(d.expires)}</b>{n != null && n < 0 ? t('frame.docs.expired') : inDays(d.expires)}</> : t('frame.docs.noExpiry')}
      </div>
      <div class="fr-docs__acts">
        {d.expires && <button type="button" class="fr-btn" aria-expanded={renewing} onClick={() => setRenewing(!renewing)}>{t('frame.docs.renewed')}</button>}
        {d.url && <a class="fr-btn" href={d.url} target="_blank" rel="noopener noreferrer">{t('frame.docs.renewLink')}<Icon name="ext" /></a>}
        <ConfirmButton label={t('frame.docs.remove')} confirm={t('frame.docs.removeConfirm')}
          onConfirm={() => { library.change(store.removeDocument(d.key)); say(t('frame.docs.removed', { name: nameOf(d) })); }} />
        {renewing && (
          <form class="fr-toolbar" onSubmit={renew}>
            <label>{t('frame.docs.newDate')} <input type="date" class="fr-input" required value={date} onInput={(e) => setDate(val(e))} /></label>
            <button type="submit" class="fr-btn fr-btn--primary">{t('frame.docs.renewSave')}</button>
          </form>
        )}
      </div>
    </li>
  );
}

/** The add form, in the app's form sheet. @param {{ open: boolean, category: typeof store.DOC_CATEGORIES[number], onClose: () => void }} props */
function AddDocument({ open, category, onClose }) {
  const [cat, setCat] = useState(category);
  const [type, setType] = useState(store.DOC_TYPES[category][0]);
  const [name, setName] = useState('');
  const [place, setPlace] = useState(category === 'ID' ? 'country:US' : 'state:US-FL');
  const [number, setNumber] = useState('');
  const [expires, setExpires] = useState('');
  const [keptAt, setKeptAt] = useState('');
  const [url, setUrl] = useState('');
  const reset = () => { setCat(category); setType(store.DOC_TYPES[category][0]); setName(''); setNumber(''); setExpires(''); setKeptAt(''); setUrl(''); };
  const add = () => {
    library.change(store.addDocument({ category: cat, type, name, placeKey: place, number, expires: expires || null, keptAt, renewalUrl: url, now: Date.now() }).changes);
    say(t('frame.docs.added', { name: name.trim() || t(`frame.docs.types.${type}`) }));
    reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-docform" title={t('frame.docs.addTitle')} onSubmit={add} onClear={reset} submit={t('frame.docs.save')}>
      <Field label={t('frame.docs.category')}>
        <select class="fr-select" value={cat} onChange={(e) => { const c = /** @type {typeof store.DOC_CATEGORIES[number]} */ (val(e)); setCat(c); setType(store.DOC_TYPES[c][0]); }}>
          {store.DOC_CATEGORIES.map((c) => <option key={c} value={c}>{t(`frame.docs.tab.${c}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.docs.type')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>
          {store.DOC_TYPES[cat].map((x) => <option key={x} value={x}>{t(`frame.docs.types.${x}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.docs.name')} wide>
        <input class="fr-input" type="text" value={name} maxLength={200} autoComplete="off" placeholder={t('frame.docs.namePlaceholder')} onInput={(e) => setName(val(e))} />
      </Field>
      <Field label={t('frame.docs.issuer')}>
        <select class="fr-select" value={place} onChange={(e) => setPlace(val(e))}>
          {ISSUERS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
      </Field>
      <Field label={t('frame.docs.expires')}>
        <input class="fr-input" type="date" value={expires} onInput={(e) => setExpires(val(e))} />
      </Field>
      <Field label={t('frame.docs.number')} hint={t('frame.docs.numberHelp')}>
        <input class="fr-input" type="text" value={number} autoComplete="off" spellcheck={false} onInput={(e) => setNumber(val(e))} />
      </Field>
      <Field label={t('frame.docs.keptAt')}>
        <input class="fr-input" type="text" value={keptAt} maxLength={200} autoComplete="off" placeholder={t('frame.docs.keptPlaceholder')} onInput={(e) => setKeptAt(val(e))} />
      </Field>
      <Field label={t('frame.docs.renewal')} wide>
        <input class="fr-input" type="url" value={url} placeholder="https://" onInput={(e) => setUrl(val(e))} />
      </Field>
    </FormSheet>
  );
}
