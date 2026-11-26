// Something that expires (5.3.7; the module research, Asset top idea 2, added November 26):
// a passport, a license, a registration, insurance, a warranty, a domain or a membership.
// Its day goes in Events as an occasion and a task to deal with it arrives early enough for
// its kind (core/expiry.js). No new section: it's a task and an event you already have.

import { useState } from 'preact/hooks';
import { formatDate } from '@core/time.js';
import { t } from '@core/catalog.js';
import { KINDS, LEADS, NAMED, leadFor, expiryPlan } from '@core/expiry.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { useWords } from './words.js';
import { days, dueWords, taskPath, dayStart, defaultReminders } from './tasks.js';
import { refreshEventDates } from './event-dates.js';
import { say } from './toast.jsx';
import { FormSheet, Field } from './FormSheet.jsx';
import { Icon } from './Icon.jsx';

/** @param {{ open: boolean, onClose: () => void }} props */
export function ExpiringForm({ open, onClose }) {
  const ready = useWords('expire');
  const [kind, setKind] = useState('passport');
  const [name, setName] = useState('');
  const [expires, setExpires] = useState('');
  const [lead, setLead] = useState(leadFor('passport'));
  const [inEvents, setInEvents] = useState(true);
  const [busy, setBusy] = useState(false);
  if (!ready) return null;
  const needsName = !NAMED.includes(/** @type {any} */ (kind));
  const can = Boolean(/^\d{4}-\d{2}-\d{2}$/.test(expires) && (!needsName || name.trim()));
  const reset = () => { setKind('passport'); setName(''); setExpires(''); setLead(leadFor('passport')); setInEvents(true); };
  const add = async () => {
    if (!can) return;
    setBusy(true);
    const now = Date.now();
    const at = days();
    const day = dayStart(expires) ?? at.today;
    const plan = expiryPlan({ kind, name, expires: day, lead, today: at.today, words: (k, v) => t(`frame.expire.${k}`, v), expiresWords: formatDate({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }, new Date(day)) });
    const made = store.addTask({ title: plan.title, notes: plan.notes, dueAt: plan.dueAt, now });
    const changes = [...made.changes];
    if (defaultReminders()) changes.push(...store.editTask(made.key, { reminders: defaultReminders() }, now));
    // The day itself in Events, as one you typed in: you can change or delete it there. All
    // day, so kept as midnight UTC of its day, as the event form does (core/event-form.js).
    const [y, m, d] = expires.split('-').map(Number);
    const ev = inEvents ? await store.addEvent({ title: plan.occasion.title, startsAt: Date.UTC(y, m - 1, d), allDay: true, summary: t('frame.expire.eventNote', { title: plan.title }), now }) : null;
    if (ev) changes.push(...ev.changes);
    await library.change(changes);
    if (ev) await refreshEventDates([ev.key]).catch(() => 0);
    setBusy(false);
    reset();
    onClose();
    say(t('frame.expire.added', { when: dueWords({ dueAt: plan.dueAt }, at) }), () => navigate(taskPath(made.key)), t('frame.expire.open'));
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-expireform" title={t('frame.expire.title')} onSubmit={add} onClear={reset}
      submit={t('frame.expire.submit')} canSubmit={can} busy={busy}>
      <Field label={t('frame.expire.kind')}>
        <select class="fr-select" value={kind} onChange={(e) => { const k = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setKind(k); setLead(leadFor(k)); }}>
          {KINDS.map((k) => <option key={k} value={k}>{t(`frame.expire.kinds.${k}`)}</option>)}
        </select>
      </Field>
      <Field label={t(needsName ? 'frame.expire.name' : 'frame.expire.whose')} hint={needsName ? undefined : t('frame.expire.whoseHint')}>
        <input class="fr-input" type="text" value={name} autoComplete="off" placeholder={t(`frame.expire.placeholder.${kind}`)} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </Field>
      <Field label={t(kind === 'warranty' ? 'frame.expire.ends' : 'frame.expire.expires')}>
        <input class="fr-input" type="date" value={expires} onInput={(e) => setExpires(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </Field>
      <Field label={t('frame.expire.lead')} hint={kind === 'passport' ? t('frame.expire.passportHint') : undefined}>
        <select class="fr-select" value={lead} onChange={(e) => setLead(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {LEADS.map((l) => <option key={l} value={l}>{t(`frame.expire.leads.${l}`)}</option>)}
        </select>
      </Field>
      <label class="fr-check fr-formfield is-wide">
        <input type="checkbox" checked={inEvents} onChange={(e) => setInEvents(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        {t('frame.expire.inEvents')}
      </label>
      <p class="fr-hint fr-formfield is-wide">{t('frame.expire.how')}</p>
    </FormSheet>
  );
}

/** The button that opens it, with the form. @param {{ quiet?: boolean }} props */
export function AddExpiring({ quiet = false }) {
  const ready = useWords('expire');
  const [open, setOpen] = useState(false);
  if (!ready) return null;
  return (
    <>
      <button type="button" class={`fr-btn ${quiet ? 'fr-btn--quiet' : ''}`} onClick={() => setOpen(true)}><Icon name="plus" />{t('frame.expire.add')}</button>
      <ExpiringForm open={open} onClose={() => setOpen(false)} />
    </>
  );
}
