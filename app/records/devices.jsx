// Devices (Technology; modules redesign, December 16; prototype "Devices"): the devices you
// have, when their makers stop sending updates, their warranties, and your online accounts with
// whether each has 2-step sign-in. Commons HardwareItems (a device) on HardwareModels (its maker,
// model, kind and end of updates, shared by every device of that model) and OnlineAccounts.
// Typing a maker and model is all a device needs; a release feed you follow in Updates can be
// linked to it (RecordLinks), and its newest release shows on the card. An account never holds
// a password: only the name of its entry in your password manager.

import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { orgKey } from '@db/v2/store-career.js';
import { linkRecords } from '@db/v2/store-more.js';
import { KINDS, kindID, updatesState } from '@db/v2/devices.js';
import { RecordsScreen, createdKey, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */
/** @typedef {import('@db/v2/store.js').Change} Change */

const HAVE = ['In Use', 'In Storage', 'In Repair'];
const has = (/** @type {any} */ r) => HAVE.includes(r.Status);

/** A model's key from its maker and name: the same phone typed on two devices is one row. @param {string} maker @param {string} model */
export const modelKey = (maker, model) => createdKey(createdKey('model', maker), model);
/** The key of a link from a device to a release feed. @param {string} device @param {string} feed */
const feedLink = (device, feed) => linkRecords({ table: 'HardwareItems', key: device }, 'Related', { table: 'Feeds', key: feed }, Date.now());
/** Days until a full date, or null. @param {string | null} d */
const daysTo = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? daysBetween(today(), d) : null);
const name = (/** @type {any} */ r) => r.Name || [r.Maker, r.Model].filter(Boolean).join(' ');
/** Release dates in Posts are milliseconds. @param {number} ms */
const released = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });

/** @param {any} r */
function deviceMeta(r) {
  const u = updatesState(r.UpdatesEnd);
  const w = daysTo(r.WarrantyEndDate);
  return [
    r.Name ? [r.Maker, r.Model].join(' ') : null,
    r.Kind ? t(`frame.devices.o.Kind.${r.Kind}`) : null,
    u === 'ended' ? t('frame.devices.updatesEnded', { date: day(r.UpdatesEnd) }) : u ? t('frame.devices.updatesUntil', { date: day(r.UpdatesEnd) }) : null,
    r.Release ? t('frame.devices.latest', { name: r.Release, date: released(r.ReleaseAt) }) : null,
    w != null ? t(w >= 0 ? 'frame.devices.warrantyUntil' : 'frame.devices.warrantyEnded', { date: day(r.WarrantyEndDate) }) : null,
    r.PurchaseDate ? t('frame.devices.bought', { date: day(r.PurchaseDate) }) + (r.VendorName ? ` ${t('frame.devices.from', { where: r.VendorName })}` : '') : null,
  ];
}

const DEVICE_FIELDS = /** @type {FormField[]} */ ([
  { col: 'Maker', virtual: { type: 'text', max: 120, required: true }, pick: 'career.orgs', hint: true, table: false },
  { col: 'Model', virtual: { type: 'text', max: 120, required: true }, pick: 'devices.models', hint: true, table: false },
  { col: 'Kind', virtual: { type: 'choice', options: KINDS, required: true }, words: true, table: false },
  { col: 'Name', hint: true }, { col: 'Status', words: true },
  { col: 'UpdatesEnd', virtual: { type: 'partial' }, hint: true, table: false },
  { col: 'Updates', virtual: { type: 'ref' }, pick: 'devices.feeds', hint: true, table: false },
  { col: 'PurchaseDate' }, { col: 'PurchasePrice' },
  { col: 'VendorOrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey }, table: false },
  { col: 'WarrantyEndDate' }, { col: 'SerialNumber', hint: true, table: false }, { col: 'Notes', table: false },
]);

/** @type {import('../RecordsScreen.jsx').RecordTab} */
const DEVICES_TAB = {
  id: 'devices', table: 'HardwareItems', query: 'devices.items', icon: 'laptop', filter: has,
  fields: DEVICE_FIELDS,
  defaults: () => ({ Status: 'In Use' }),
  toForm: (r) => ({ Maker: r.Maker, Model: r.Model, Kind: r.Kind, UpdatesEnd: r.UpdatesEnd, Updates: r.Updates }),
  before: (v) => {
    const maker = String(v.Maker ?? '').trim(), model = String(v.Model ?? '').trim();
    return { ...v, ...(maker && model ? { HardwareModelID: modelKey(maker, model) } : {}) };
  },
  // The maker (an organization) and the model, made when they're new; a known model takes the
  // kind and end of updates given, which then hold for every device of that model.
  first: (v, row, picks) => {
    const now = Date.now();
    const maker = String(v.Maker).trim().replace(/\s+/g, ' '), model = String(v.Model).trim().replace(/\s+/g, ' ');
    /** @type {Change[]} */ const out = [];
    const org = (picks['career.orgs'] ?? []).find((p) => p.name.toLowerCase() === maker.toLowerCase());
    const ok = org?.key ?? orgKey(maker);
    if (!org) out.push({ o: 'put', t: 'Organizations', k: ok, v: { Name: maker, TrashedAt: null, CreatedAt: now } });
    const key = modelKey(maker, model);
    const known = (picks['devices.models'] ?? []).some((p) => p.key === key);
    const kind = kindID(v.Kind);
    if (!known) out.push({ o: 'put', t: 'HardwareModels', k: key, v: { ManufacturerOrganizationID: ok, HardwareCategoryID: kind, Name: model, EndOfSupportDate: v.UpdatesEnd ?? null, TrashedAt: null, CreatedAt: now } });
    else out.push({ o: 'set', t: 'HardwareModels', k: key, v: { HardwareCategoryID: kind, ...(v.UpdatesEnd != null || row ? { EndOfSupportDate: v.UpdatesEnd ?? null } : {}) } });
    return out;
  },
  // The release feed linked to it: the old link goes to the Trash, the new one is made (or
  // brought back: a link's key never changes, so it can't be deleted for good and made again).
  after: (key, v, row) => {
    const was = row?.Updates ?? null, now = v.Updates ?? null;
    if (was === now) return [];
    /** @type {Change[]} */ const out = [];
    if (was) out.push({ o: 'set', t: 'RecordLinks', k: feedLink(key, was).key, v: { TrashedAt: Date.now() } });
    if (now) {
      const l = feedLink(key, now);
      out.push(...l.changes, { o: 'set', t: 'RecordLinks', k: l.key, v: { TrashedAt: null } });
    }
    return out;
  },
  title: (r, typed) => name(r) || [typed?.Maker, typed?.Model].filter(Boolean).join(' '),
  meta: deviceMeta,
  badges: (r) => {
    const u = updatesState(r.UpdatesEnd);
    const w = daysTo(r.WarrantyEndDate);
    return [
      r.Status !== 'In Use' && { text: t(`frame.devices.o.Status.${r.Status}`) },
      u === 'ended' && { text: t('frame.devices.noUpdates'), tone: /** @type {const} */ ('bad') },
      u === 'soon' && { text: t('frame.devices.updatesSoon'), tone: /** @type {const} */ ('warn') },
      w != null && w >= 0 && 60 >= w && { text: t('frame.devices.warrantySoon'), tone: /** @type {const} */ ('warn') },
    ];
  },
  text: (r) => r.Notes,
  stats: (rows) => [
    { label: t('frame.devices.stat.inUse'), value: rows.filter((r) => r.Status === 'In Use').length },
    { label: t('frame.devices.stat.noUpdates'), value: rows.filter((r) => updatesState(r.UpdatesEnd) === 'ended').length, bad: rows.some((r) => updatesState(r.UpdatesEnd) === 'ended') },
    { label: t('frame.devices.stat.warranty'), value: rows.filter((r) => { const w = daysTo(r.WarrantyEndDate); return w != null && w >= 0; }).length },
  ],
  actions: [{
    id: 'retire', icon: 'archive', label: 'frame.devices.retire',
    run: (r) => [{ o: 'set', t: 'HardwareItems', k: r.key, v: { Status: 'Retired' } }],
    said: (r) => t('frame.devices.retiredSaid', { name: name(r) }),
    undo: (r) => [{ o: 'set', t: 'HardwareItems', k: r.key, v: { Status: r.Status } }],
  }],
};

/** @type {RecordModule} */
export const DEVICES = {
  id: 'devices', group: 'technology', icon: 'laptop', picks: ['career.orgs', 'devices.models', 'devices.feeds'], note: 'frame.devices.note',
  sub: (all) => {
    if (!all.devices.length && !all.accounts.length) return t('frame.devices.subEmpty');
    const ended = all.devices.filter((r) => updatesState(r.UpdatesEnd) === 'ended').length;
    const no2 = all.accounts.filter((r) => r.Status === 'Active' && !r.MFAEnabled).length;
    return [t('frame.devices.sub', { n: all.devices.length }), ended ? t('frame.devices.subEnded', { n: ended }) : null, no2 ? t('frame.devices.subNo2', { n: no2 }) : null].filter(Boolean).join(' ');
  },
  tabs: [
    DEVICES_TAB,
    {
      id: 'accounts', table: 'OnlineAccounts', query: 'devices.accounts', icon: 'key',
      fields: [
        { col: 'OrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey } },
        { col: 'Username' }, { col: 'LoginEmail' },
        { col: 'MFAEnabled', hint: true }, { col: 'MFAMethod', words: true, show: (v) => v.MFAEnabled === 1 || v.MFAEnabled === true },
        { col: 'PasswordManagerEntry', hint: true, table: false }, { col: 'RecoveryEmail', table: false },
        { col: 'LastPasswordChangeDate', hint: true }, { col: 'Status', words: true }, { col: 'Notes', hint: true, table: false },
      ],
      defaults: () => ({ Status: 'Active', MFAEnabled: 0 }),
      title: (r, typed) => r.OrgName || typed?.OrganizationID || '',
      meta: (r) => [
        r.Username || r.LoginEmail,
        r.MFAEnabled ? (r.MFAMethod ? t('frame.devices.twoStepBy', { how: t(`frame.devices.o.MFAMethod.${r.MFAMethod}`) }) : t('frame.devices.twoStep')) : null,
        r.PasswordManagerEntry ? t('frame.devices.inManager', { entry: r.PasswordManagerEntry }) : null,
        r.LastPasswordChangeDate ? t('frame.devices.changed', { date: day(r.LastPasswordChangeDate) }) : null,
      ],
      badges: (r) => [
        r.Status === 'Closed' && { text: t('frame.devices.o.Status.Closed') },
        r.Status === 'Active' && !r.MFAEnabled && { text: t('frame.devices.no2'), tone: /** @type {const} */ ('warn') },
      ],
      text: (r) => r.Notes,
      stats: (rows) => {
        const open = rows.filter((r) => r.Status === 'Active');
        return [
          { label: t('frame.devices.stat.accounts'), value: open.length },
          { label: t('frame.devices.stat.twoStep'), value: open.filter((r) => r.MFAEnabled).length },
          { label: t('frame.devices.stat.no2'), value: open.filter((r) => !r.MFAEnabled).length, bad: open.some((r) => !r.MFAEnabled) },
        ];
      },
      actions: [{
        id: 'closed', icon: 'archive', label: 'frame.devices.closeIt', when: (r) => r.Status === 'Active',
        run: (r) => [{ o: 'set', t: 'OnlineAccounts', k: r.key, v: { Status: 'Closed' } }],
        said: (r) => t('frame.devices.closedSaid', { name: r.OrgName }),
        undo: (r) => [{ o: 'set', t: 'OnlineAccounts', k: r.key, v: { Status: 'Active' } }],
      }],
    },
    {
      ...DEVICES_TAB, id: 'past', icon: 'archive', filter: (r) => !has(r), addable: false, stats: undefined,
      badges: (r) => [{ text: t(`frame.devices.o.Status.${r.Status}`) }],
      actions: [{
        id: 'back', icon: 'undo', label: 'frame.devices.useAgain',
        run: (r) => [{ o: 'set', t: 'HardwareItems', k: r.key, v: { Status: 'In Use' } }],
        said: (r) => t('frame.devices.backSaid', { name: name(r) }),
        undo: (r) => [{ o: 'set', t: 'HardwareItems', k: r.key, v: { Status: r.Status } }],
      }],
    },
  ],
};

export function DevicesScreen() {
  useWords('devices');
  return <RecordsScreen m={DEVICES} />;
}
