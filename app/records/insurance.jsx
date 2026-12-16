// Insurance (Finances; Round 2, December 16): every policy you have, what it costs a year, when
// it renews, and who and what it covers, on commons InsurancePolicies, InsuredPeople,
// InsuredPets and InsuredAssets. Only a policy number's last four characters are kept.
// Coverage connects the rest of Seymour: a policy covers your pets (Pets), the vehicles and
// homes you own (each becomes an asset the first time, shared with Net worth), and family from
// Contacts; Medical's visits say which health plan they were billed to. Coverage looks at what
// you have and says what has no policy yet (a car with no auto policy, a home with none).

import { t } from '@core/catalog.js';
import { daysBetween, today } from '@db/v2/records.js';
import { addMonths } from '@db/v2/store-vehicles.js';
import { orgKey } from '@db/v2/store-career.js';
import { RecordsScreen, SummaryList, day, dollars } from '../RecordsScreen.jsx';
import { startAdd } from '../start-add.js';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

/** How many premiums a year. */
const PER_YEAR = /** @type {Record<string, number>} */ ({ Monthly: 12, Quarterly: 4, Semiannually: 2, Annually: 1 });
/** Policies that cover people, pets, or things you own. */
const FOR_PEOPLE = ['Health', 'Dental', 'Vision', 'Life', 'Disability', 'Travel', 'Other'];
const FOR_THINGS = ['Auto', 'Homeowners', 'Other'];
const HEALTH = ['Health', 'Dental', 'Vision'];
/** Days before a renewal that it shows as coming up: time to compare quotes. */
export const RENEW_SOON = 45;

/** A policy's premiums over a year, when its premium and how often it's paid are known. @param {{ Premium?: number | null, PremiumFrequency?: string | null }} r */
export const yearly = (r) => (typeof r.Premium === 'number' && r.PremiumFrequency && PER_YEAR[r.PremiumFrequency] ? r.Premium * PER_YEAR[r.PremiumFrequency] : null);
/** Whether a policy is in force (or about to be). @param {{ Status: string }} r */
export const inForce = (r) => r.Status === 'Active' || r.Status === 'Pending';
/** The next renewal on or after today: a renewal date that has passed moves on a term at a time (six months when paid twice a year, else a year). @param {string} renewal @param {string | null} freq @param {string} now */
export function nextRenewal(renewal, freq, now) {
  const term = freq === 'Semiannually' ? 6 : 12;
  let d = renewal.length === 10 ? renewal : null;
  if (!d) return null;
  for (let i = 0; i < 40 && now > d; i += 1) d = addMonths(d, term);
  return d;
}
/** @param {string | null | undefined} s */
const json = (s) => { try { const v = JSON.parse(s ?? '[]'); return Array.isArray(v) ? v.filter(Boolean) : []; } catch { return []; } };
const whole = (/** @type {number} */ n) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/**
 * The rows that say what a policy covers ("<policy>><person, pet or asset>"): new ones put (and
 * brought back if they were taken off), ones no longer picked taken off.
 * @param {string} table @param {string} policy @param {string} col @param {string[] | null} now @param {string[]} was @param {number} at @param {{ [col: string]: unknown }} [extra]
 * @returns {Change[]}
 */
export function coverRows(table, policy, col, now, was, at, extra = {}) {
  if (now == null) return [];
  /** @type {Change[]} */ const out = [];
  for (const k of now) if (!was.includes(k)) out.push({ o: 'put', t: table, k: `${policy}>${k}`, v: { PolicyID: policy, [col]: k, ...extra, CreatedAt: at } }, { o: 'set', t: table, k: `${policy}>${k}`, v: { TrashedAt: null } });
  for (const k of was) if (!now.includes(k)) out.push({ o: 'set', t: table, k: `${policy}>${k}`, v: { TrashedAt: at } });
  return out;
}

/**
 * The assets a pick names that aren't assets yet (a vehicle or home picked for the first time):
 * each made, named and typed as it is, and its vehicle or home pointed to it.
 * @param {string[]} keys @param {{ key: string, name: string, src?: string | null, srcKey?: string | null, type?: string }[]} picks @param {number} at
 * @returns {Change[]}
 */
export function newAssets(keys, picks, at) {
  /** @type {Change[]} */ const out = [];
  for (const k of keys) {
    const p = picks.find((x) => x.key === k);
    if (!p?.src || !p.srcKey) continue;
    out.push({ o: 'put', t: 'Assets', k, v: { Name: p.name, AssetType: p.type ?? 'Other', IsSold: 0, TrashedAt: null, CreatedAt: at } },
      { o: 'set', t: p.src, k: p.srcKey, v: { AssetID: k } });
  }
  return out;
}

/** What a thing with no policy needs, for Coverage. */
const NEEDS = /** @type {Record<string, string>} */ ({ vehicle: 'Auto', home: 'Homeowners', rental: 'Renters', pet: 'Pet' });

/**
 * Coverage: what you have that a policy should cover, and the policy that does, gaps first; then
 * free places to check an insurer or shop for a plan.
 * @param {{ rows: any[] }} props
 */
function Coverage({ rows }) {
  const add = (/** @type {any} */ x) => {
    /** @type {{ [col: string]: any }} */ const values = { PolicyType: NEEDS[x.kind] };
    if (x.kind === 'pet') values.Pets = [x.key];
    if (x.asset) values.Assets = [x.asset];
    startAdd.value = { module: 'insurance', tab: 'policies', values };
  };
  return (
    <>
      {rows.length > 0 && (
        <>
          <h2 class="fr-records__h">{t('frame.insurance.coverage.h')}</h2>
          <SummaryList label={t('frame.insurance.coverage.h')} items={rows.map((x) => ({
            key: `${x.kind}:${x.key}`, title: x.name, tone: !x.policies && x.kind !== 'pet' ? 'warn' : null,
            meta: [t(`frame.insurance.coverage.kind.${x.kind}`), x.policies ? t('frame.insurance.coverage.by', { names: x.policies }) : null],
            badge: x.policies ? { text: t('frame.insurance.coverage.covered'), tone: 'ok' } : { text: t(`frame.insurance.coverage.none.${x.kind}`), tone: x.kind === 'pet' ? 'plain' : 'warn' },
            action: x.policies ? null : { text: t(`frame.insurance.coverage.add.${x.kind}`), icon: 'plus', run: () => add(x) },
          }))} />
        </>
      )}
      <h2 class="fr-records__h">{t('frame.insurance.free.h')}</h2>
      <SummaryList label={t('frame.insurance.free.h')} items={FREE.map((x) => ({
        key: x.id, title: t(`frame.insurance.free.${x.id}`), meta: [t(`frame.insurance.free.${x.id}.what`)], link: { href: x.href, text: t('frame.insurance.free.open') },
      }))} />
    </>
  );
}
/** Free public places to check an insurer, find your regulator, or shop (no sign-in, nothing sent from Seymour). */
const FREE = [
  { id: 'naic', href: 'https://content.naic.org/cis_consumer_information.htm' },
  { id: 'state', href: 'https://content.naic.org/state-insurance-departments' },
  { id: 'health', href: 'https://www.healthcare.gov/see-plans/' },
  { id: 'flood', href: 'https://msc.fema.gov/portal/home' },
];

/** @type {RecordModule} */
export const INSURANCE = {
  id: 'insurance', group: 'finances', icon: 'shield', picks: ['career.orgs', 'insurance.people', 'pets.names', 'insurance.assetPicks'], note: 'frame.insurance.note',
  sub: (all) => {
    const on = all.policies.filter(inForce);
    if (!on.length) return t('frame.insurance.subEmpty');
    const year = on.reduce((s, r) => s + (yearly(r) ?? 0), 0);
    const gaps = all.coverage.filter((x) => !x.policies && x.kind !== 'pet').length;
    const base = year > 0 ? t('frame.insurance.sub', { policies: t('frame.insurance.nPolicies', { n: on.length }), amount: whole(year) }) : t('frame.insurance.subNoCost', { policies: t('frame.insurance.nPolicies', { n: on.length }) });
    return gaps ? `${base} ${t('frame.insurance.subGaps', { n: gaps })}` : base;
  },
  tabs: [
    {
      id: 'policies', table: 'InsurancePolicies', query: 'insurance.policies', icon: 'shield',
      fields: [
        { col: 'PolicyType', words: true },
        { col: 'ProviderOrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey }, aka: ['Insurer', 'Company', 'Carrier', 'Provider'] },
        { col: 'Name', hint: true, aka: ['Plan', 'Policy'] },
        { col: 'Status', words: true },
        { col: 'Premium', hint: true }, { col: 'PremiumFrequency', words: true },
        { col: 'Deductible', show: (v) => v.PolicyType !== 'Life' },
        { col: 'OutOfPocketMax', hint: true, show: (v) => HEALTH.includes(v.PolicyType), table: false },
        { col: 'CoverageAmount', hint: true, show: (v) => !HEALTH.includes(v.PolicyType), table: false },
        { col: 'RenewalDate', hint: true },
        { col: 'People', pick: 'insurance.people', virtual: { type: 'multi' }, hint: true, show: (v) => FOR_PEOPLE.includes(v.PolicyType), table: false },
        { col: 'Pets', pick: 'pets.names', virtual: { type: 'multi' }, show: (v) => v.PolicyType === 'Pet', table: false },
        { col: 'Assets', pick: 'insurance.assetPicks', virtual: { type: 'multi' }, hint: true, show: (v) => FOR_THINGS.includes(v.PolicyType), table: false },
        { col: 'LastFour', hint: true, typeMax: 40, table: false },
        { col: 'StartDate', table: false }, { col: 'EndDate', table: false, show: (v) => !inForce(/** @type {{ Status: string }} */ (v)) },
        { col: 'DocumentURL', hint: true, table: false }, { col: 'Notes', table: false },
      ],
      defaults: () => ({ PolicyType: 'Health', Status: 'Active', PremiumFrequency: 'Monthly' }),
      toForm: (row) => ({ People: json(row.People_), Pets: json(row.Pets_), Assets: json(row.Assets_) }),
      // Only the last four letters or digits of a policy number are kept, whatever is typed.
      before: (v) => ({ ...v, LastFour: String(v.LastFour ?? '').replace(/[^0-9a-z]/gi, '').slice(-4).toUpperCase() || null }),
      after: (key, v, row, picks) => {
        const at = Date.now();
        const assets = /** @type {string[] | null} */ (v.Assets ?? null);
        return [
          ...coverRows('InsuredPeople', key, 'PersonID', v.People ?? null, row ? json(row.People_) : [], at, { Role: 'Insured' }),
          ...coverRows('InsuredPets', key, 'PetID', v.Pets ?? null, row ? json(row.Pets_) : [], at),
          ...(assets ? newAssets(assets, /** @type {any[]} */ (picks['insurance.assetPicks'] ?? []), at) : []),
          ...coverRows('InsuredAssets', key, 'AssetID', assets, row ? json(row.Assets_) : [], at),
        ];
      },
      title: (r) => r.Name || t('frame.insurance.title', { type: t(`frame.insurance.o.PolicyType.${r.PolicyType}`), provider: r.Provider ?? '' }),
      meta: (r) => {
        const y = yearly(r);
        const covers = [r.PeopleNames, r.PetNames, r.AssetNames].filter(Boolean).join(', ');
        const next = r.RenewalDate && inForce(r) ? nextRenewal(r.RenewalDate, r.PremiumFrequency, today()) : null;
        return [
          r.Name ? t('frame.insurance.title', { type: t(`frame.insurance.o.PolicyType.${r.PolicyType}`), provider: r.Provider ?? '' }) : null,
          typeof r.Premium === 'number' ? (r.PremiumFrequency ? t(`frame.insurance.premium.${r.PremiumFrequency}`, { amount: dollars(r.Premium) }) + (y && r.PremiumFrequency !== 'Annually' ? ` (${t('frame.insurance.perYear', { amount: whole(y) })})` : '') : dollars(r.Premium)) : null,
          typeof r.Deductible === 'number' ? t('frame.insurance.deductible', { amount: whole(r.Deductible) }) : null,
          typeof r.OutOfPocketMax === 'number' ? t('frame.insurance.oop', { amount: whole(r.OutOfPocketMax) }) : null,
          typeof r.CoverageAmount === 'number' ? t('frame.insurance.coverageAmount', { amount: whole(r.CoverageAmount) }) : null,
          covers ? t('frame.insurance.covers', { names: covers }) : null,
          r.Visits ? t('frame.insurance.visits', { n: r.Visits }) : null,
          next ? t('frame.insurance.renews', { date: day(next) }) : null,
          !inForce(r) && r.EndDate ? t('frame.insurance.ended', { date: day(r.EndDate) }) : null,
          r.LastFour ? t('frame.insurance.ending', { four: r.LastFour }) : null,
        ];
      },
      badges: (r) => {
        const next = r.RenewalDate && inForce(r) ? nextRenewal(r.RenewalDate, r.PremiumFrequency, today()) : null;
        const left = next ? daysBetween(today(), next) : null;
        return [
          r.Status === 'Lapsed' && { text: t('frame.insurance.o.Status.Lapsed'), tone: /** @type {const} */ ('bad') },
          r.Status === 'Pending' && { text: t('frame.insurance.o.Status.Pending'), tone: /** @type {const} */ ('going') },
          r.Status === 'Cancelled' && { text: t('frame.insurance.o.Status.Cancelled') }, // (its API's spelling)
          left !== null && RENEW_SOON >= left && { text: left === 0 ? t('frame.insurance.renewsToday') : t('frame.insurance.renewsIn', { n: left }), tone: /** @type {const} */ ('warn') },
        ];
      },
      text: (r) => r.Notes,
      actions: [
        {
          id: 'renewed', icon: 'refresh', label: 'frame.insurance.act.renewed',
          when: (r) => inForce(r) && typeof r.RenewalDate === 'string' && r.RenewalDate.length === 10 && RENEW_SOON >= daysBetween(today(), nextRenewal(r.RenewalDate, r.PremiumFrequency, today()) ?? r.RenewalDate),
          run: (r) => [{ o: 'set', t: 'InsurancePolicies', k: r.key, v: { RenewalDate: addMonths(/** @type {string} */ (nextRenewal(r.RenewalDate, r.PremiumFrequency, today())), r.PremiumFrequency === 'Semiannually' ? 6 : 12) } }],
          said: () => t('frame.insurance.saidRenewed'),
          undo: (r) => [{ o: 'set', t: 'InsurancePolicies', k: r.key, v: { RenewalDate: r.RenewalDate } }],
        },
      ],
      links: (r) => [
        r.DocumentURL && { href: r.DocumentURL, text: t('frame.insurance.document'), icon: 'file' },
        r.ProviderSite && { href: r.ProviderSite, text: t('frame.insurance.site', { provider: r.Provider }), icon: 'ext' },
      ],
      chips: [{ id: 'current', test: inForce }, { id: 'ended', test: (r) => !inForce(r) }],
      stats: (rows) => {
        const on = rows.filter(inForce);
        const year = on.reduce((s, r) => s + (yearly(r) ?? 0), 0);
        const now = today();
        const soon = on.map((r) => (r.RenewalDate ? nextRenewal(r.RenewalDate, r.PremiumFrequency, now) : null)).filter(Boolean).sort()[0];
        return [
          { label: t('frame.insurance.stat.year'), value: whole(year), note: year > 0 ? t('frame.insurance.stat.month', { amount: whole(year / 12) }) : undefined },
          { label: t('frame.insurance.stat.policies'), value: on.length },
          ...(soon ? [{ label: t('frame.insurance.stat.next'), value: day(soon) }] : []),
        ];
      },
    },
    {
      id: 'coverage', table: 'InsurancePolicies', query: 'insurance.things', icon: 'shield-check', fields: [], title: (r) => r.name,
      addTo: 'policies', always: true, count: (rows) => rows.filter((x) => !x.policies && x.kind !== 'pet').length || null,
      view: (rows) => <Coverage rows={rows} />,
    },
  ],
};

export function InsuranceScreen() {
  useWords('insurance');
  return <RecordsScreen m={INSURANCE} />;
}
