// Civic (Government; modules redesign, December 16; prototype "Civic"): who represents you in
// Congress. You pick your state and congressional district once (it follows you to every
// device); your two senators and your representative come from commons' places data through
// the relay (members of Congress from the @unitedstates project, CC0), with how to reach each
// and their news to follow. The question carries only a state and a district number. Elections
// and local meetings aren't here yet: commons has no source for them that Seymour can use.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { addOpen } from '../add-open.js';
import { ISSUERS } from '../us-places.js';

/**
 * @typedef {{ name: string, title: string | null, chamber: 'Senate' | 'House' | null, party: string | null, termEnd: string | null, rank: 'senior' | 'junior' | null,
 *   website: string | null, pressFeed: string | null, contactForm: string | null, phone: string | null, office: string | null }} Member
 * @typedef {{ state: string | null, senators: Member[], district: { asked: string, name: string | null, found: boolean, representative: Member | null } | null, delegates: Member[], credit: string }} Officials
 * @typedef {{ state: string, district: string }} Where
 */

const STATES = ISSUERS.filter((p) => p.key.startsWith('state:')).map((p) => ({ code: p.key.slice('state:US-'.length), name: p.name }));
const DAY = 86_400_000;
const KEPT = 'seymour.civic';
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
/** "January 3, 2029". @param {string} d */
const longDate = (d) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
/** @param {unknown} w @returns {Where | null} */
const whereOf = (w) => (w && typeof w === 'object' && typeof (/** @type {any} */ (w).state) === 'string' && /^[A-Z]{2}$/.test(/** @type {any} */ (w).state) ? { state: /** @type {any} */ (w).state, district: String(/** @type {any} */ (w).district ?? '') } : null);
const stateName = (/** @type {string} */ code) => STATES.find((s) => s.code === code)?.name ?? code;
/** A state's or territory's page on vote.gov: its name in lowercase, dots dropped, spaces as hyphens (vote.gov/register/new-york, /us-virgin-islands). @param {string} code */
export const voteGovPage = (code) => {
  const name = STATES.find((s) => s.code === code)?.name;
  return name ? `https://vote.gov/register/${name.toLowerCase().replace(/\./g, '').replace(/\s+/g, '-')}` : 'https://vote.gov/';
};

/** What the relay answered for a place, kept on this device for a day. @param {Where} w @returns {{ at: number, body: Officials } | null} */
function kept(w) {
  try {
    const v = JSON.parse(localStorage.getItem(KEPT) ?? 'null');
    return v && v.state === w.state && v.district === w.district && typeof v.at === 'number' && v.body ? v : null;
  } catch { return null; }
}

/** @param {Where} w @returns {Promise<Officials | { error: string }>} */
async function ask(w) {
  try {
    const r = await fetch(`/api/svc/places/officials?${new URLSearchParams({ state: w.state, district: w.district })}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
    const body = await r.json().catch(() => null);
    if (!r.ok) return { error: body?.error ?? 'unavailable' };
    try { localStorage.setItem(KEPT, JSON.stringify({ ...w, at: Date.now(), body })); } catch { /* kept for this visit only */ }
    return body;
  } catch {
    return { error: 'offline' };
  }
}

export function CivicScreen() {
  const ready = useWords('civic');
  const where = whereOf(pref('civic.where'));
  const [editing, setEditing] = useState(false);
  const [found, setFound] = useState(/** @type {Officials | null} */ (null));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = where ? `${where.state}-${where.district}` : '';
  useEffect(() => {
    if (!where) return;
    const k = kept(where);
    setFailed(false);
    if (k) setFound(k.body);
    if (k && Date.now() - k.at < DAY) return;
    if (!k) setFound(null);
    setBusy(true);
    ask(where).then((r) => {
      setBusy(false);
      if ('error' in r) setFailed(true);
      else setFound(r);
    });
  }, [key]);
  if (!ready) return <div class="fr-screen fr-resume fr-g-government" />;
  const place = where ? (where.district === 'AL' ? t('frame.civic.whereAtLarge', { state: stateName(where.state) }) : where.district ? t('frame.civic.whereDistrict', { state: stateName(where.state), code: `${where.state}-${where.district}` }) : stateName(where.state)) : '';
  return (
    <div class="fr-screen fr-resume fr-g-government">
      <ScreenHead title={t('frame.section.civic')} sub={where ? t('frame.civic.sub', { place }) : t('frame.civic.subEmpty')}
        actions={<button type="button" class={`fr-btn ${where ? '' : 'fr-btn--primary'}`} onClick={() => setEditing(true)}><Icon name={where ? 'edit' : 'pin'} />{where ? t('frame.civic.change') : t('frame.civic.set')}</button>} />
      <ModuleTabs base="/civic" module="civic" label={t('frame.section.civic')} current="officials" tabs={[{ id: 'officials', label: t('frame.civic.tab.officials') }]} />
      {editing && <WhereForm where={where} onClose={() => setEditing(false)} />}
      {!where && (
        <Empty title={t('frame.civic.empty.title')} text={t('frame.civic.empty.text')}>
          <p class="fr-empty__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={() => setEditing(true)}><Icon name="pin" />{t('frame.civic.set')}</button></p>
        </Empty>
      )}
      {where && !found && <p class="fr-resume__meta" role="status">{busy ? t('frame.civic.loading') : failed ? t('frame.civic.failed') : ''}</p>}
      {where && found && (
        <>
          {failed && <p class="fr-recalls__note" role="status">{t('frame.civic.stale')}</p>}
          <h2 class="fr-recalls__h">{t('frame.civic.senate', { state: found.state ?? stateName(where.state) })}</h2>
          {found.senators.length ? <ul class="fr-civic__grid">{found.senators.map((m) => <MemberCard key={m.name} m={m} />)}</ul>
            : <p class="fr-resume__meta">{t('frame.civic.noSenators')}</p>}
          <h2 class="fr-recalls__h">{t('frame.civic.house')}</h2>
          <House found={found} onChange={() => setEditing(true)} />
          <section class="fr-civic__vote" aria-labelledby="fr-civic-vote">
            <h2 class="fr-recalls__h" id="fr-civic-vote">{t('frame.civic.voting')}</h2>
            <p class="fr-resume__meta">{t('frame.civic.votingText')}</p>
            <p><a class="fr-btn" href={voteGovPage(where.state)} target="_blank" rel="noopener noreferrer"><Icon name="vote" />{t('frame.civic.voteGovState', { state: stateName(where.state) })}</a></p>
          </section>
          <p class="fr-recalls__note"><Icon name="lock" />{t('frame.civic.privacy')}</p>
          <p class="fr-resume__meta fr-recalls__credit">{t('frame.civic.credit')}</p>
        </>
      )}
    </div>
  );
}

/** Your representative, a territory's delegate, or why there's none. @param {{ found: Officials, onChange: () => void }} props */
function House({ found, onChange }) {
  const d = found.district;
  if (d?.representative) return <ul class="fr-civic__grid"><MemberCard m={d.representative} /></ul>;
  if (found.delegates.length) return <ul class="fr-civic__grid">{found.delegates.map((m) => <MemberCard key={m.name} m={m} />)}</ul>;
  if (d?.found) return <p class="fr-resume__meta">{t('frame.civic.vacant', { name: d.name ?? d.asked })}</p>;
  if (d) return <p class="fr-resume__meta">{t('frame.civic.noDistrict', { code: d.asked })}</p>;
  return <p class="fr-resume__meta">{t('frame.civic.addDistrict')} <button type="button" class="fr-btn fr-btn--quiet" onClick={onChange}>{t('frame.civic.change')}</button></p>;
}

/** One member of Congress, with how to reach them. @param {{ m: Member }} props */
export function MemberCard({ m }) {
  const role = m.chamber === 'Senate' ? (m.rank ? t(`frame.civic.rank.${m.rank}`) : t('frame.civic.senator')) : m.title ?? t('frame.civic.representative');
  return (
    <li class="fr-resume__row fr-civic__card">
      <div class="fr-recalls__main">
        <div class="fr-resume__name">{m.name}</div>
        <div class="fr-resume__meta">{[role, m.party, m.termEnd ? t('frame.civic.termEnds', { date: longDate(m.termEnd) }) : ''].filter(Boolean).join(' · ')}</div>
        {m.office && <div class="fr-resume__meta">{m.office}</div>}
        <div class="fr-resume__actions">
          {m.contactForm && <a class="fr-btn fr-btn--primary" href={m.contactForm} target="_blank" rel="noopener noreferrer"><Icon name="mail" />{t('frame.civic.contact')}</a>}
          {m.phone && <a class="fr-btn" href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}><Icon name="call" />{t('frame.civic.call', { phone: m.phone })}</a>}
          {m.website && <a class="fr-btn fr-btn--quiet" href={m.website} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{t('frame.civic.website')}</a>}
          {m.pressFeed && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { addOpen.value = { text: /** @type {string} */ (m.pressFeed) }; }}><Icon name="rss" />{t('frame.civic.follow')}</button>}
        </div>
      </div>
    </li>
  );
}

/**
 * The congressional districts a ZIP code reaches, from commons' places data through Seymour's
 * relay (the place's page answer): the one with most of the ZIP's people first. A ZIP that is
 * only post office boxes has none, and house.gov is the way then.
 * @param {string} zip @returns {Promise<{ state: string, district: string, name: string, share: number }[] | null>}
 */
async function districtsOf(zip) {
  try {
    const r = await fetch(`/api/svc/places/about?${new URLSearchParams({ ref: `postal:US-${zip}` })}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
    if (r.status === 404) return [];
    if (!r.ok) return null;
    const body = await r.json();
    return (Array.isArray(body?.districts) ? body.districts : []).map((/** @type {any} */ d) => {
      const m = /^([A-Z]{2})-(\d{1,2}|AL|00)$/i.exec(String(d?.shortName ?? ''));
      if (!m) return null;
      const n = m[2].toUpperCase();
      return { state: m[1].toUpperCase(), district: n === 'AL' || n === '00' ? 'AL' : String(Number(n)), name: String(d?.name ?? d.shortName), share: Number(d?.share) || 0 };
    }).filter(Boolean);
  } catch { return null; }
}

/** Your state and district. @param {{ where: Where | null, onClose: () => void }} props */
function WhereForm({ where, onClose }) {
  const [state, setState] = useState(where?.state ?? '');
  const [district, setDistrict] = useState(where?.district === 'AL' ? '' : where?.district ?? '');
  const [atLarge, setAtLarge] = useState(where?.district === 'AL');
  const [zip, setZip] = useState('');
  const [found, setFound] = useState(/** @type {{ busy?: boolean, list?: { state: string, district: string, name: string, share: number }[], failed?: boolean } | null} */ (null));
  const pick = (/** @type {{ state: string, district: string }} */ d) => { setState(d.state); setAtLarge(d.district === 'AL'); setDistrict(d.district === 'AL' ? '' : d.district); };
  const find = async () => {
    if (!/^\d{5}$/.test(zip)) return;
    setFound({ busy: true });
    const list = await districtsOf(zip);
    if (!list) { setFound({ failed: true }); return; }
    setFound({ list });
    if (list[0]) pick(list[0]);
  };
  const ok = /^[A-Z]{2}$/.test(state) && (atLarge || !district || (/^\d{1,2}$/.test(district) && Number(district) > 0));
  const save = () => {
    if (!ok) return;
    setPref('civic.where', { state, district: atLarge ? 'AL' : district ? String(Number(district)) : '' });
    say(t('frame.civic.saved'));
    onClose();
  };
  return (
    <FormSheet open onClose={onClose} id="fr-civic-where" title={t('frame.civic.whereTitle')} onSubmit={save} onClear={() => { setState(''); setDistrict(''); setAtLarge(false); }} submit={t('frame.civic.save')} canSubmit={ok}>
      <div class="fr-civic__zip">
        <Field label={t('frame.civic.zip')} hint={t('frame.civic.zipHint')}>
          <input class="fr-input" type="text" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={zip} placeholder="33901"
            onInput={(e) => setZip(val(e).replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } }} />
        </Field>
        <button type="button" class="fr-btn" disabled={!/^\d{5}$/.test(zip) || found?.busy} onClick={find}><Icon name="search" />{t('frame.civic.findByZip')}</button>
        <p class="fr-hint" role="status">
          {found?.busy ? t('frame.civic.finding')
            : found?.failed ? t('frame.civic.findFailed')
            : found?.list && !found.list.length ? t('frame.civic.zipNone')
            : found?.list && found.list.length === 1 ? t('frame.civic.foundOne', { name: found.list[0].name })
            : found?.list ? t('frame.civic.foundMany', { n: found.list.length }) : ''}
        </p>
        {found?.list && found.list.length > 1 && (
          <div class="fr-chips" role="group" aria-label={t('frame.civic.zipDistricts')}>
            {found.list.map((d) => {
              const on = d.state === state && (d.district === 'AL' ? atLarge : !atLarge && d.district === district);
              return <button key={`${d.state}-${d.district}`} type="button" class={`fr-chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => pick(d)}>
                {t('frame.civic.share', { name: d.name, n: String(Math.round(d.share * 100)) })}</button>;
            })}
          </div>
        )}
      </div>
      <Field label={t('frame.civic.state')}>
        <select class="fr-select" value={state} onChange={(e) => setState(val(e))}>
          <option value="">{t('frame.civic.pickState')}</option>
          {STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
      </Field>
      <Field label={t('frame.civic.district')} hint={t('frame.civic.districtHelp')}>
        <input class="fr-input" type="text" inputMode="numeric" value={district} maxLength={2} disabled={atLarge} autoComplete="off" placeholder="14" onInput={(e) => setDistrict(val(e).replace(/\D/g, ''))} />
      </Field>
      <label class="fr-check fr-formfield is-wide"><input type="checkbox" checked={atLarge} onChange={(e) => setAtLarge(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} /> {t('frame.civic.atLarge')}</label>
      <p class="fr-hint fr-recalls__formnote">
        <a href="https://www.house.gov/representatives/find-your-representative" target="_blank" rel="noopener noreferrer">{t('frame.civic.findDistrict')}</a>
      </p>
    </FormSheet>
  );
}
