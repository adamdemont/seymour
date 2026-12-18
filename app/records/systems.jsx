// Systems (Technology; Round 3, December 17, Adam’s notes): operating systems you use (commons
// SoftwareProducts and SoftwareVersions, with end of support looked up in endoflife.date) and
// which device runs which (SoftwareInstallations).

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { findSystems } from '../tech-checks.js';
import { updatesState } from '@db/v2/devices.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Known exploited vulnerabilities (CISA)', url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', about: 'Security holes attackers are using right now, with the fix for each, from the US Cybersecurity and Infrastructure Security Agency.' },
  { name: 'endoflife.date', url: 'https://endoflife.date/', about: 'When every version of Windows, macOS, iOS, Android, Linux and more stops getting updates.' },
  { name: 'Windows release health', url: 'https://learn.microsoft.com/windows/release-health/', about: 'Microsoft’s list of Windows versions, known issues and when support ends.' },
  { name: 'Apple security releases', url: 'https://support.apple.com/en-us/100100', about: 'Every Apple update that fixes security problems.' },
  { name: 'Android security bulletins', url: 'https://source.android.com/docs/security/bulletin', about: 'Google’s monthly list of Android security fixes.' },
  { name: 'Secure Our World (CISA)', url: 'https://www.cisa.gov/secure-our-world', about: 'Four free, plain steps to stay safe online: strong passwords, 2-step sign-in, updates, and spotting scams.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

/** @type {RecordModule} */
export const SYSTEMS = {
  id: 'systems', group: 'technology', icon: 'monitor-cog', picks: ['r3.softwareProductsNames', 'r3.hardwareItemsNames', 'r3.softwareVersionsNames'],
  sub: (all) => { const n = all.systems.length; return n ? t('frame.systems.sub', { n }) : t('frame.systems.subEmpty'); },
  tabs: [
    {
      id: 'systems', table: 'SoftwareVersions', query: 'systems.systems', icon: 'monitor-cog',
      fields: [{ col: 'SoftwareProductID', hint: true, pick: 'r3.softwareProductsNames', create: { table: 'SoftwareProducts', col: 'Name', prefix: 'software', extra: { SoftwareType: 'Operating System' } } }, { col: 'VersionNumber', hint: true }, { col: 'ReleaseChannel', words: true }, { col: 'ReleaseDate' }, { col: 'EndOfSupportDate', hint: true }, { col: 'IsLTS', hint: true }, { col: 'ReleaseNotesURL', loose: true }],
      defaults: () => ({ ReleaseChannel: 'Stable' }),
      title: (r, typed) => (r.SoftwareProductName ?? typed?.SoftwareProductID ?? '') + ' ' + String(r.VersionNumber ?? ''),
      meta: (r) => [(r.EndOfSupportDate ? t('frame.systems.m.EndOfSupportDate', { v: day(r.EndOfSupportDate) }) : null), (r.ReleaseDate ? t('frame.systems.m.ReleaseDate', { v: day(r.ReleaseDate) }) : null), (r.ReleaseChannel ? t(`frame.systems.o.ReleaseChannel.${r.ReleaseChannel}`) : null), (r.IsLTS ? t('frame.systems.m.IsLTS') : null)],
      links: (r) => [r.ReleaseNotesURL && { href: r.ReleaseNotesURL, text: t('frame.systems.open.ReleaseNotesURL'), icon: 'link' }],
    },
    {
      id: 'devices', table: 'SoftwareInstallations', query: 'systems.devices', icon: 'laptop',
      fields: [{ col: 'HardwareItemID', hint: true, pick: 'r3.hardwareItemsNames' }, { col: 'SoftwareVersionID', hint: true, pick: 'r3.softwareVersionsNames' }, { col: 'InstalledDate' }, { col: 'IsAutoUpdate', hint: true }],
      title: (r, typed) => (r.HardwareItemName ?? typed?.HardwareItemID ?? ''),
      meta: (r) => [r.SoftwareVersionName, (r.InstalledDate ? t('frame.systems.m.InstalledDate', { v: day(r.InstalledDate) }) : null), (r.IsAutoUpdate ? t('frame.systems.m.IsAutoUpdate') : null)],
    },
    {
      id: 'help', table: 'SoftwareVersions', query: 'systems.systems', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

// Look up when a system's security updates end, from endoflife.date, from this device
// (app/tech-checks.js); a system whose support has ended, or ends within six months, says so.
/** @param {string | null | undefined} end */
const supportBadges = (end) => {
  const u = updatesState(end ?? null);
  return [u === 'ended' && { text: t('frame.systems.noUpdates'), tone: /** @type {const} */ ('bad') }, u === 'soon' && { text: t('frame.systems.updatesSoon'), tone: /** @type {const} */ ('warn') }];
};
/** @param {string} d */
const endWords = (d) => (d === 'eol:none' ? t('frame.systems.endNone') : d === 'eol:past' ? t('frame.systems.endPast')
  : t(updatesState(d.slice(4)) === 'ended' ? 'frame.systems.endedOn' : 'frame.systems.endOn', { date: day(d.slice(4)) }));
Object.assign(/** @type {import('../RecordsScreen.jsx').RecordTab} */ (SYSTEMS.tabs[0]), {
  lookup: { after: 'VersionNumber', words: 'frame.systems.lookup', credit: 'frame.systems.lookupCredit', query: (/** @type {any} */ v) => [v.SoftwareProductID, v.VersionNumber].filter((x) => typeof x === 'string').join(' ').trim(),
    find: async (/** @type {string} */ q, /** @type {AbortSignal} */ signal) => (await findSystems(q, signal)).map((h) => ({ ...h, detail: endWords(h.detail) })) },
  badges: (/** @type {any} */ r) => supportBadges(r.EndOfSupportDate),
});
Object.assign(/** @type {import('../RecordsScreen.jsx').RecordTab} */ (SYSTEMS.tabs[1]), { badges: (/** @type {any} */ r) => supportBadges(r.EndOfSupportDate) });

export function SystemsScreen() {
  useWords('systems');
  return <RecordsScreen m={SYSTEMS} />;
}
