// Contacts (Personal; modules redesign, December 15; prototype "Contacts", round 2): the
// people you keep in touch with, on commons Contacts and Interactions. Tabs Everyone, Family,
// Friends and Work (coworkers and clients). "Reach out this week" lists whoever is due, from
// how often you'd like to be in touch and the last time you were; one tap logs a call or a
// message. A contact is a People row, so their page (birthdays, notes) is one tap away.
// Import (December 16) reads a phone's or mail app's contacts file (vCard) on the device:
// names become contacts, and birthdays and anniversaries become Occasions in Gifts.

import { useState } from 'preact/hooks';
import { readVcards, isVcard } from '@core/vcard.js';
import { t } from '@core/catalog.js';
import * as contacts from '@db/v2/store-contacts.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route, href } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { EditTable, useView } from '../EditTable.jsx';
import { Avatar } from './People.jsx';

/** @typedef {{ key: string, personKey: string, name: string, relationship: string, every: number | null, lastDate: string | null, lastType: string | null, times: number }} Contact */

const TABS = /** @type {const} */ ({ everyone: null, family: ['Family'], friends: ['Friend'], work: ['Coworker', 'Client'] });
/** The relationship a new contact starts with on each tab. */
const START = /** @type {const} */ ({ everyone: 'Friend', family: 'Family', friends: 'Friend', work: 'Coworker' });
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Due within the week (or overdue). @param {number | null} d */
const thisWeek = (d) => d !== null && !(d > 7);
/** "Dec 3", or "Dec 3, 2025" for another year. @param {string} d YYYY-MM-DD */
const shortDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, (m || 1) - 1, day || 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
/** How often, in words. @param {number | null} n */
const cadence = (n) => (!n ? '' : /** @type {readonly number[]} */ (contacts.CADENCES).includes(n) ? t(`frame.contacts.every.${n}`) : t('frame.contacts.everyDays', { n }));

export function ContactsScreen() {
  const ready = useWords('contacts');
  const rows = /** @type {Contact[] | null} */ (useQuery('contacts.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [view, setView] = useView('contacts');
  const tab = /** @type {keyof typeof TABS} */ (Object.keys(TABS).find((x) => x === route.value.params.tab) ?? 'everyone');
  if (!ready || rows === null) return <div class="fr-screen fr-resume fr-g-personal" />;
  const inTab = (/** @type {keyof typeof TABS} */ id) => { const rel = TABS[id]; return rel ? rows.filter((c) => /** @type {readonly string[]} */ (rel).includes(c.relationship)) : rows; };
  const shown = inTab(tab);
  const now = today();
  const due = shown.map((c) => ({ c, d: contacts.dueIn(c.lastDate, c.every, now) })).filter((x) => thisWeek(x.d))
    .sort((a, b) => /** @type {number} */ (a.d) - /** @type {number} */ (b.d));
  return (
    <div class="fr-screen fr-resume fr-g-personal">
      <ScreenHead title={t('frame.section.contacts')} sub={t('frame.contacts.sub', { n: rows.length })}
        actions={<>
          <button type="button" class="fr-btn" onClick={() => setImporting(true)}><Icon name="upload" />{t('frame.contacts.imp.open')}</button>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.contacts.add')}</button>
        </>} />
      <ModuleTabs base="/contacts" module="keepInTouch" label={t('frame.section.contacts')} current={tab}
        tabs={Object.keys(TABS).map((id) => ({ id, label: t(`frame.contacts.tab.${id}`), n: inTab(/** @type {keyof typeof TABS} */ (id)).length }))}
        view={{ value: view, onChange: setView }} />
      <ContactForm key={tab} open={adding} contact={null} start={START[tab]} onClose={() => setAdding(false)} />
      {importing && <ImportSheet start={START[tab]} onClose={() => setImporting(false)} />}
      {due.length > 0 && (
        <section class="fr-contacts__due" aria-labelledby="fr-contacts-due">
          <h2 id="fr-contacts-due" class="fr-contacts__dueTitle">{t('frame.contacts.due.title')}</h2>
          <ul class="fr-contacts__dueList">{due.map(({ c, d }) => <DueRow key={c.key} c={c} d={/** @type {number} */ (d)} />)}</ul>
        </section>
      )}
      {shown.length ? view === 'table' ? <ContactsTable rows={shown} label={t(`frame.contacts.tab.${tab}`)} /> : <ul class="fr-resume__list">{shown.map((c) => <ContactRow key={c.key} c={c} />)}</ul>
        : (
          <Empty title={t(`frame.contacts.empty.${tab}.title`)} text={t(`frame.contacts.empty.${tab}.text`)}>
            {tab === 'everyone' && <button type="button" class="fr-btn" onClick={() => setImporting(true)}><Icon name="upload" />{t('frame.contacts.imp.fromFile')}</button>}
          </Empty>
        )}
    </div>
  );
}

/** Contacts as a table you change in place (app/EditTable.jsx). @param {{ rows: Contact[], label: string }} props */
function ContactsTable({ rows, label }) {
  /** @type {import('../EditTable.jsx').Column<Contact>[]} */
  const columns = [
    { id: 'name', label: t('frame.contacts.name'), type: 'text', get: (c) => c.name, required: true, maxLength: 200 },
    { id: 'relationship', label: t('frame.contacts.relationship'), type: 'select', get: (c) => c.relationship, required: true,
      options: contacts.RELATIONSHIPS.map((x) => /** @type {[string, string]} */ ([x, t(`frame.contacts.rel.${x}`)])), show: (_, v) => t(`frame.contacts.rel.${v}`) },
    { id: 'every', label: t('frame.contacts.col.often'), type: 'select', get: (c) => (c.every ? String(c.every) : null),
      options: contacts.CADENCES.map((n) => /** @type {[string, string]} */ ([String(n), t(`frame.contacts.every.${n}`)])), show: (_, v) => cadence(Number(v)) },
    { id: 'last', label: t('frame.contacts.col.last'), type: 'date', get: (c) => c.lastDate, readOnly: () => true, show: (_, v) => (typeof v === 'string' ? shortDate(v) : '') },
  ];
  return <EditTable label={label} rows={rows} rowKey={(c) => c.key} rowName={(c) => c.name} columns={columns}
    save={(c, p) => [
      ...('name' in p ? [/** @type {import('@db/v2/store.js').Change} */ ({ o: 'set', t: 'People', k: c.personKey, v: { Name: String(p.name).replace(/\s+/g, ' ') } })] : []),
      ...('relationship' in p || 'every' in p ? contacts.editContact(c.key, { relationship: String(p.relationship ?? c.relationship), every: 'every' in p ? (p.every == null ? null : Number(p.every)) : c.every }) : []),
    ]} />;
}

/** One tap: you were in touch today. @param {Contact} c @param {string} type */
function logNow(c, type) {
  const r = contacts.logInteraction({ personKey: c.personKey, type, date: today() }, Date.now());
  library.change(r.changes);
  say(t('frame.contacts.logged', { name: c.name }), () => library.change(contacts.trashRow('Interactions', r.key, Date.now())), t('frame.undo'));
}

/** @param {{ c: Contact, d: number }} props */
function DueRow({ c, d }) {
  const [logging, setLogging] = useState(false);
  const when = !c.lastDate ? t('frame.contacts.due.never') : d < 0 ? t('frame.contacts.due.late', { n: -d }) : d === 0 ? t('frame.contacts.due.today') : t('frame.contacts.due.in', { n: d });
  return (
    <li class="fr-contacts__dueRow">
      <Avatar name={c.name} />
      <div class="fr-contacts__who">
        <a href={href(`/people/${encodeURIComponent(c.personKey)}`)} class="fr-resume__name">{c.name}</a>
        <div class="fr-resume__meta">{when}</div>
      </div>
      <div class="fr-resume__acts">
        <button type="button" class="fr-btn" onClick={() => logNow(c, 'Call')} aria-label={t('frame.contacts.calledLabel', { name: c.name })}><Icon name="call" />{t('frame.contacts.called')}</button>
        <button type="button" class="fr-btn" onClick={() => logNow(c, 'Message')} aria-label={t('frame.contacts.messagedLabel', { name: c.name })}><Icon name="chat" />{t('frame.contacts.messaged')}</button>
        <button type="button" class="fr-btn" onClick={() => setLogging(true)} aria-label={t('frame.contacts.logLabel', { name: c.name })}><Icon name="notebook" />{t('frame.contacts.log')}</button>
      </div>
      <LogForm open={logging} c={c} onClose={() => setLogging(false)} />
    </li>
  );
}

/** @param {{ c: Contact }} props */
function ContactRow({ c }) {
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [past, setPast] = useState(false);
  const meta = [t(`frame.contacts.rel.${c.relationship}`), cadence(c.every),
    c.lastDate ? t('frame.contacts.last', { date: shortDate(c.lastDate), how: t(`frame.contacts.type.${c.lastType ?? 'Other'}`).toLowerCase() }) : t('frame.contacts.notYet')].filter(Boolean);
  return (
    <li class="fr-resume__row fr-contacts__row">
      <div class="fr-contacts__person">
        <Avatar name={c.name} />
        <div class="fr-contacts__who">
          <a href={href(`/people/${encodeURIComponent(c.personKey)}`)} class="fr-resume__name">{c.name}</a>
          <div class="fr-resume__meta">{meta.join(' · ')}</div>
          {c.times > 0 && (
            <details class="fr-contacts__past" open={past} onToggle={(e) => setPast(/** @type {HTMLDetailsElement} */ (e.currentTarget).open)}>
              <summary>{t('frame.contacts.past', { n: c.times })}</summary>
              {past && <History c={c} />}
            </details>
          )}
        </div>
      </div>
      <div class="fr-resume__acts">
        <button type="button" class="fr-btn fr-btn--primary" onClick={() => setLogging(true)} aria-label={t('frame.contacts.logLabel', { name: c.name })}><Icon name="notebook" />{t('frame.contacts.log')}</button>
        <button type="button" class="fr-btn" onClick={() => setEditing(true)} aria-label={t('frame.contacts.changeLabel', { name: c.name })}><Icon name="edit" />{t('frame.contacts.change')}</button>
        <ConfirmButton icon="trash" label={t('frame.contacts.remove')} confirm={t('frame.contacts.removeConfirm')} onConfirm={() => {
          library.change(contacts.trashRow('Contacts', c.key, Date.now()));
          say(t('frame.contacts.removed', { name: c.name }), () => restoreRow('Contacts', c.key), t('frame.undo'));
        }} />
      </div>
      <LogForm open={logging} c={c} onClose={() => setLogging(false)} />
      {editing && <ContactForm open contact={c} start={c.relationship} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** The times you were in touch, newest first. @param {{ c: Contact }} props */
function History({ c }) {
  const rows = /** @type {{ key: string, type: string | null, date: string, notes: string | null }[]} */ (useQuery('contacts.history', { personKey: c.personKey }).result.value ?? []);
  return (
    <ul class="fr-contacts__history">
      {rows.map((i) => (
        <li key={i.key}>
          <span class="fr-num">{shortDate(i.date)}</span> {t(`frame.contacts.type.${i.type ?? 'Other'}`)}{i.notes ? <span class="fr-contacts__notes">: {i.notes}</span> : null}
          <button type="button" class="fr-btn fr-btn--quiet fr-contacts__forget" aria-label={t('frame.contacts.forgetLabel', { date: shortDate(i.date) })} onClick={() => {
            library.change(contacts.trashRow('Interactions', i.key, Date.now()));
            say(t('frame.contacts.forgot'), () => restoreRow('Interactions', i.key), t('frame.undo'));
          }}>{t('frame.contacts.forget')}</button>
        </li>
      ))}
    </ul>
  );
}

/** @param {{ open: boolean, c: Contact, onClose: () => void }} props */
function LogForm({ open, c, onClose }) {
  const [type, setType] = useState('Call');
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const reset = () => { setType('Call'); setDate(today()); setNotes(''); };
  const save = () => {
    library.change(contacts.logInteraction({ personKey: c.personKey, type, date, notes }, Date.now()).changes);
    say(t('frame.contacts.logged', { name: c.name }));
    reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={`fr-log-${c.key}`} title={t('frame.contacts.logTitle', { name: c.name })} onSubmit={save} onClear={reset}
      submit={t('frame.contacts.logIt')} canSubmit={/^\d{4}-\d{2}-\d{2}$/.test(date)}>
      <Field label={t('frame.contacts.how')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{contacts.INTERACTION_TYPES.map((x) => <option key={x} value={x}>{t(`frame.contacts.type.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.contacts.when')}><input class="fr-input" type="date" value={date} max={today()} required onInput={(e) => setDate(val(e))} /></Field>
      <Field label={t('frame.contacts.notes')} wide hint={t('frame.contacts.notesHelp')}><textarea value={notes} maxLength={2000} onInput={(e) => setNotes(val(e))} /></Field>
    </FormSheet>
  );
}

/** Add someone, or change a contact's relationship and how often. @param {{ open: boolean, contact: Contact | null, start: string, onClose: () => void }} props */
function ContactForm({ open, contact, start, onClose }) {
  const people = /** @type {{ key: string, name: string }[]} */ (useQuery('contacts.people').result.value ?? []);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState(start);
  const [every, setEvery] = useState(contact?.every ? String(contact.every) : '');
  const reset = () => { setName(''); setRelationship(start); setEvery(''); };
  const save = () => {
    const n = every ? Number(every) : null;
    if (contact) {
      library.change(contacts.editContact(contact.key, { relationship, every: n }));
      say(t('frame.contacts.saved', { name: contact.name }));
    } else {
      const typed = name.trim().replace(/\s+/g, ' ');
      const known = people.find((p) => p.name.toLowerCase() === typed.toLowerCase());
      library.change(contacts.addContact({ name: typed, personKey: known?.key ?? null, relationship, every: n }, Date.now()).changes);
      say(t('frame.contacts.added', { name: known?.name ?? typed }));
      reset();
    }
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={contact ? `fr-contact-${contact.key}` : 'fr-contactform'} title={contact ? t('frame.contacts.changeTitle', { name: contact.name }) : t('frame.contacts.add')}
      onSubmit={save} onClear={reset} submit={t(contact ? 'frame.contacts.save' : 'frame.contacts.addIt')} canSubmit={!!contact || !!name.trim()}>
      {!contact && (
        <Field label={t('frame.contacts.name')} wide hint={t('frame.contacts.nameHelp')}>
          <input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" list="fr-people" onInput={(e) => setName(val(e))} />
          <datalist id="fr-people">{people.map((p) => <option key={p.key} value={p.name} />)}</datalist>
        </Field>
      )}
      <Field label={t('frame.contacts.relationship')}>
        <select class="fr-select" value={relationship} onChange={(e) => setRelationship(val(e))}>{contacts.RELATIONSHIPS.map((x) => <option key={x} value={x}>{t(`frame.contacts.rel.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.contacts.often')} hint={t('frame.contacts.oftenHelp')}>
        <select class="fr-select" value={every} onChange={(e) => setEvery(val(e))}>
          <option value="">{t('frame.contacts.noReminder')}</option>
          {contacts.CADENCES.map((n) => <option key={n} value={String(n)}>{cadence(n)}</option>)}
        </select>
      </Field>
    </FormSheet>
  );
}

/** Days ahead a birthday is marked, as Gifts' own form starts with. */
const REMIND = 14;

/**
 * Import: a contacts file (.vcf) read on the device. Shows how many people and dates it found
 * and how many you have already, then adds the rest in one go, with Undo.
 * @param {{ start: string, onClose: () => void }} props
 */
function ImportSheet({ start, onClose }) {
  const known = /** @type {{ key: string, name: string, contact: number, birthday: number, anniversary: number }[] | null} */ (useQuery('contacts.known').result.value ?? null);
  const [read, setRead] = useState(/** @type {null | ReturnType<typeof readVcards>} */ (null));
  const [failed, setFailed] = useState('');
  const [relationship, setRelationship] = useState(start);
  const [dates, setDates] = useState(true);
  const plan = read && known ? contacts.importContacts(read.cards, known, { relationship, dates, remind: REMIND, words: WORDS }, 0) : null;
  const pick = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    setRead(null); setFailed('');
    if (!file) return;
    try {
      const text = await file.text();
      if (!isVcard(text)) { setFailed(t('frame.contacts.imp.notVcard')); return; }
      const got = readVcards(text);
      if (!got.cards.length) setFailed(t('frame.contacts.imp.nothing'));
      else setRead(got);
    } catch { setFailed(t('frame.contacts.imp.failed')); }
  };
  const go = async () => {
    if (!read || !known) return;
    const made = contacts.importContacts(read.cards, known, { relationship, dates, remind: REMIND, words: WORDS }, Date.now());
    if (made.changes.length) await library.change(made.changes);
    say(t('frame.contacts.imp.done', { n: made.added, dates: t('frame.contacts.imp.datesN', { n: made.dates }) }),
      made.made.length ? () => library.change(contacts.unimport(made.made, Date.now())) : undefined, t('frame.undo'));
    onClose();
  };
  const people = read?.cards.length ?? 0;
  const withDates = read ? read.cards.filter((c) => c.birthday || c.anniversary).length : 0;
  return (
    <FormSheet open onClose={onClose} id="fr-contactimport" title={t('frame.contacts.imp.title')} onSubmit={go}
      onClear={() => { setRead(null); setFailed(''); }} submit={plan ? t('frame.contacts.imp.go', { n: plan.added }) : t('frame.contacts.imp.go', { n: 0 })}
      canSubmit={!!plan && (plan.added > 0 || plan.dates > 0)}>
      <p class="fr-hint fr-contacts__impnote">{t('frame.contacts.imp.how')}</p>
      <Field label={t('frame.contacts.imp.file')} wide>
        <input class="fr-input" type="file" accept=".vcf,.vcard,text/vcard,text/x-vcard" onChange={pick} />
      </Field>
      {failed && <p class="fr-hint fr-contacts__impnote" role="alert">{failed}</p>}
      {read && plan && (
        <>
          <p class="fr-contacts__impnote" role="status">
            {t('frame.contacts.imp.found', { n: people, dates: t('frame.contacts.imp.withDates', { n: withDates }) })}
            {' '}{people - plan.added ? t('frame.contacts.imp.have', { n: people - plan.added }) : ''}
          </p>
          <Field label={t('frame.contacts.imp.as')}>
            <select class="fr-select" value={relationship} onChange={(e) => setRelationship(val(e))}>{contacts.RELATIONSHIPS.map((x) => <option key={x} value={x}>{t(`frame.contacts.rel.${x}`)}</option>)}</select>
          </Field>
          {withDates > 0 && (
            <label class="fr-check">
              <input type="checkbox" checked={dates} onChange={(e) => setDates(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              <span>{t('frame.contacts.imp.dates', { n: plan.dates })}</span>
            </label>
          )}
        </>
      )}
    </FormSheet>
  );
}

const WORDS = {
  birthday: (/** @type {string} */ name) => t('frame.contacts.imp.birthday', { name }),
  anniversary: (/** @type {string} */ name) => t('frame.contacts.imp.anniversary', { name }),
};
