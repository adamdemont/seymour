// Core > Organizations' own code (expert pass, December 19): an organization's page (everything in
// Seymour that names it, with a way to open each in its module) and a call log that keeps who you
// spoke to, what they promised and the reference number, with a follow-up task.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { addTask } from '@db/v2/store.js';
import { createdKey } from '../../record-save.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { TABLE_HOME } from '../homes.js';
import { Facts, Links, Nothing, longDate, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** The organization a sheet is about: picked from the module's rows. @param {{ rows: any[], value: string, onChange: (k: string) => void, id: string }} props */
function OrgPick({ rows, value, onChange, id }) {
  return (
    <div class="fr-formfield">
      <label class="fr-label" for={id}>{t('frame.organizations.pick')}</label>
      <select id={id} class="fr-input" value={value} onChange={(e) => onChange(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {rows.map((r) => <option key={r.key} value={r.key}>{r.Name}</option>)}
      </select>
    </div>
  );
}

/** Everything that names one organization, by where it's kept. @param {{ org: any }} props */
function Linked({ org }) {
  const rows = /** @type {any[] | null} */ (useQuery('links.Organizations', { key: org.key }).result.value ?? null);
  if (!rows) return <div aria-busy="true" />;
  /** @type {Map<string, any[]>} */ const by = new Map();
  for (const r of rows) (by.get(r.tbl) ?? by.set(r.tbl, []).get(r.tbl))?.push(r);
  return (
    <div class="fr-toollinks">
      <h3 class="fr-toolsheet__h">{t('frame.organizations.youHave', { n: rows.length })}</h3>
      {rows.length === 0 && <Nothing text={t('frame.organizations.nothingLinked')} />}
      <ul class="fr-toollinks__list">
        {[...by].map(([tbl, list]) => {
          const home = TABLE_HOME[tbl];
          const label = t('frame.organizations.kept', { table: tbl.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase(), n: list.length });
          return (
            <li key={tbl}>
              {home ? <a href={`/${home}`}><Icon name="next" />{label}</a> : <span>{label}</span>}
              <span class="fr-hint"> {list.slice(0, 4).map((r) => r.name).filter(Boolean).join(', ')}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** @param {ToolProps} p */
function Dossier({ all }) {
  useWords('organizations'); // loaded with the module already; named here for the code rules
  const orgs = all.all ?? [];
  const [key, setKey] = useState(orgs[0]?.key ?? '');
  const org = orgs.find((r) => r.key === key) ?? orgs[0];
  if (!org) return <Nothing text={t('frame.organizations.addFirst')} />;
  const q = encodeURIComponent(org.Name);
  return (
    <>
      <OrgPick rows={orgs} value={org.key} onChange={setKey} id="fr-org-dossier" />
      <Facts rows={[Boolean(org.OrganizationType) && [t('frame.organizations.f.OrganizationType'), t(`frame.organizations.o.OrganizationType.${org.OrganizationType}`)]]} />
      <Links items={[
        ...(org.WebsiteURL ? [{ href: org.WebsiteURL, text: t('frame.organizations.f.WebsiteURL') }] : []),
        ...(org.SupportURL ? [{ href: org.SupportURL, text: t('frame.organizations.f.SupportURL') }] : []),
        // Wikidata's own search (CC0 facts: founded, headquarters, official site), opened by the person.
        { href: `https://www.wikidata.org/w/index.php?search=${q}`, text: t('frame.organizations.wikidata') },
      ]} />
      <Linked org={org} />
    </>
  );
}

/** @param {ToolProps} p */
function CallLog({ all, close }) {
  useWords('organizations');
  const orgs = all.all ?? [];
  const [v, setV] = useState({ org: orgs[0]?.key ?? '', who: '', promised: '', reference: '', follow: '' });
  const [busy, setBusy] = useState(false);
  const people = /** @type {{ key: string, name: string }[]} */ (useQuery('spec.names.People').result.value ?? []);
  if (!orgs.length) return <Nothing text={t('frame.organizations.addFirst')} />;
  const set = (/** @type {string} */ k) => (/** @type {Event} */ e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value });
  const org = orgs.find((r) => r.key === v.org) ?? orgs[0];
  const save = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const who = v.who.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!who || busy) return;
    setBusy(true);
    const now = Date.now();
    // The person spoken to: the row of that name, or a new one (the same name gives the same key on every device).
    const known = people.find((p) => p.name.toLowerCase() === who.toLowerCase())?.key;
    const person = known ?? createdKey('person', who);
    const notes = [v.promised.trim() && t('frame.organizations.promised', { what: v.promised.trim() }), v.reference.trim() && t('frame.organizations.reference', { ref: v.reference.trim() })].filter(Boolean).join('\n');
    const call = addRecord('Interactions', { ContactPersonID: person, OrganizationID: org.key, InteractionType: 'Call', InteractionDate: today(), Notes: notes || null }, now);
    /** @type {import('@db/v2/store.js').Change[]} */ const changes = [...(known ? [] : [{ o: /** @type {const} */ ('put'), t: 'People', k: person, v: { Name: who, CreatedAt: now } }]), ...call.changes];
    if (v.follow) changes.push(...addTask({ title: t('frame.organizations.followTask', { org: org.Name }), notes: notes || null, dueAt: new Date(`${v.follow}T09:00:00`).getTime(), now }).changes);
    await library.change(changes);
    say(t('frame.organizations.logged', { org: org.Name }));
    close();
  };
  return (
    <form class="fr-toolform" onSubmit={save}>
      <OrgPick rows={orgs} value={org.key} onChange={(k) => setV({ ...v, org: k })} id="fr-org-call" />
      <div class="fr-formfield"><label class="fr-label" for="fr-call-who">{t('frame.organizations.who')}</label><input id="fr-call-who" class="fr-input" required maxLength={120} value={v.who} onInput={set('who')} /></div>
      <div class="fr-formfield"><label class="fr-label" for="fr-call-promised">{t('frame.organizations.whatPromised')}</label><textarea id="fr-call-promised" class="fr-input" rows={3} maxLength={1500} value={v.promised} onInput={set('promised')} /></div>
      <div class="fr-formfield"><label class="fr-label" for="fr-call-ref">{t('frame.organizations.refNumber')}</label><input id="fr-call-ref" class="fr-input" maxLength={60} value={v.reference} onInput={set('reference')} /></div>
      <div class="fr-formfield"><label class="fr-label" for="fr-call-follow">{t('frame.organizations.followUp')}</label><input id="fr-call-follow" class="fr-input" type="date" value={v.follow} onInput={set('follow')} /></div>
      <p class="fr-toolletter__actions"><button type="submit" class="fr-btn fr-btn--primary" disabled={busy}><Icon name="save" />{t('frame.organizations.saveCall')}</button></p>
    </form>
  );
}

// The organizations you've been in touch with: the latest contact, who, and what was noted (the call log).
function Contacts() {
  useWords('organizations');
  const rows = /** @type {any[]} */ (useQuery('organizations.calls').result.value ?? []);
  if (!rows.length) return <Nothing text={t('frame.organizations.ct.first')} />;
  return (
    <section class="fr-toolsheet" aria-labelledby="fr-ct-h">
      <h2 class="fr-toolsheet__h" id="fr-ct-h">{t('frame.organizations.ct.h')}</h2>
      <ul class="fr-toollinks__list">
        {rows.map((r) => (
          <li key={r.org}>
            {r.support && /^https:\/\//.test(r.support) ? <a href={r.support} target="_blank" rel="noopener noreferrer">{r.name}</a> : <strong>{r.name}</strong>}
            <span class="fr-hint"> {t('frame.organizations.ct.last', { date: longDate(r.last), n: r.n })}{r.who ? ` · ${t('frame.organizations.ct.who', { who: r.who })}` : ''}</span>
            {r.notes && <p class="fr-hint">{String(r.notes).slice(0, 400)}</p>}
          </li>
        ))}
      </ul>
      <p class="fr-hint">{t('frame.organizations.ct.how')}</p>
    </section>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    contacts: {
      at: 1,
      tab: () => ({ id: 'contacts', table: 'Organizations', query: 'organizations.calls', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: () => <Contacts />, count: () => null }),
    },
  },
  tools: {
    dossier: { Sheet: Dossier, icon: 'building', uses: ['cfpb_complaint', 'bbb'] },
    'call-log': { Sheet: CallLog, icon: 'call' },
  },
};
