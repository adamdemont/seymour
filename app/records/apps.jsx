// Apps (Technology; Round 3, December 17, Adam’s notes: Apps takes in Updates and Websites): apps
// you use (commons SoftwareProducts), licenses and subscriptions (SoftwareLicenses, key’s last
// four only), with Updates and Websites as tabs.

import { t } from '@core/catalog.js';
import { RecordsScreen, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'AlternativeTo', url: 'https://alternativeto.net/', about: 'Free and open source alternatives to any app, rated by the people who use them.' },
  { name: 'Privacy Guides', url: 'https://www.privacyguides.org/', about: 'Apps that respect your privacy, picked by a nonprofit with no ads or affiliate links.' },
  { name: 'F-Droid', url: 'https://f-droid.org/', about: 'Free and open source Android apps, with no tracking.' },
  { name: 'Flathub', url: 'https://flathub.org/', about: 'Apps for Linux, free.' },
  { name: 'winget.run', url: 'https://winget.run/', about: 'Install Windows apps with one command, from Microsoft’s own app list.' },
  { name: 'Have I Been Pwned', url: 'https://haveibeenpwned.com/', about: 'Whether an app or site you use has leaked your email in a breach.' },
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
export const APPS = {
  id: 'apps', group: 'technology', icon: 'app-window', picks: ['r3.organizationsNames', 'r3.softwareProductsNames'],
  sub: (all) => { const n = all.apps.length + all.licenses.length; return n ? t('frame.apps.sub', { n }) : t('frame.apps.subEmpty'); },
  tabs: [
    {
      id: 'apps', table: 'SoftwareProducts', query: 'apps.apps', icon: 'app-window',
      fields: [{ col: 'Name', hint: true }, { col: 'SoftwareType', words: true }, { col: 'DeveloperOrganizationID', hint: true, pick: 'r3.organizationsNames', create: { table: 'Organizations', col: 'Name', prefix: 'org' } }, { col: 'LicenseModel', words: true }, { col: 'OpenSourceLicense', hint: true, show: (v) => v.LicenseModel === 'Open Source' }, { col: 'WebsiteURL', hint: true, loose: true }, { col: 'RepositoryURL', hint: true, loose: true }, { col: 'Description', wide: true, table: false }],
      defaults: () => ({ SoftwareType: 'Application' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.SoftwareType ? t(`frame.apps.o.SoftwareType.${r.SoftwareType}`) : null), r.DeveloperOrganizationName, (r.LicenseModel ? t(`frame.apps.o.LicenseModel.${r.LicenseModel}`) : null), r.OpenSourceLicense],
      text: (r) => r.Description,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.apps.open.WebsiteURL'), icon: 'link' }, r.RepositoryURL && { href: r.RepositoryURL, text: t('frame.apps.open.RepositoryURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'free', test: (r) => r.LicenseModel === 'Open Source' || r.LicenseModel === 'Freeware' || r.LicenseModel === 'Freemium' }, { id: 'paid', test: (r) => r.LicenseModel === 'Subscription' || r.LicenseModel === 'Proprietary' }],
    },
    {
      id: 'licenses', table: 'SoftwareLicenses', query: 'apps.licenses', icon: 'key',
      fields: [{ col: 'SoftwareProductID', hint: true, pick: 'r3.softwareProductsNames', create: { table: 'SoftwareProducts', col: 'Name', prefix: 'software', extra: { SoftwareType: 'Application' } } }, { col: 'LicenseType', words: true }, { col: 'LicenseKeyLastFour', hint: true }, { col: 'Seats' }, { col: 'PurchaseDate' }, { col: 'ExpirationDate', hint: true }, { col: 'Cost' }, { col: 'BillingFrequency', words: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ LicenseType: 'Subscription' }),
      title: (r, typed) => (r.SoftwareProductName ?? typed?.SoftwareProductID ?? ''),
      meta: (r) => [(r.LicenseType ? t(`frame.apps.o.LicenseType.${r.LicenseType}`) : null), (r.Cost != null ? dollars(r.Cost) : null), (r.BillingFrequency ? t(`frame.apps.o.BillingFrequency.${r.BillingFrequency}`) : null), (r.ExpirationDate ? t('frame.apps.m.ExpirationDate', { v: day(r.ExpirationDate) }) : null), (r.LicenseKeyLastFour ? `…${r.LicenseKeyLastFour}` : null), r.Seats],
      text: (r) => r.Notes,
    },
    {
      id: 'help', table: 'SoftwareProducts', query: 'apps.apps', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
  links: [{ id: 'updates', to: '/updates' }, { id: 'websites', to: '/websites' }],
};

export function AppsScreen() {
  useWords('apps');
  return <RecordsScreen m={APPS} />;
}
