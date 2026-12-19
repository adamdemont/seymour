// Technology's free checks (app/tech-checks.js), on synthetic answers shaped like each service's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { breachesFrom, breachesOf, countIn, domainOf, productsFor, releaseName, releasesFor, sha1, systemsFor, systemReleasesFor } from './tech-checks.js';

const PRODUCTS = [
  { name: 'iphone', label: 'Apple iPhone', category: 'device', tags: ['apple', 'device', 'mobile-phone'] },
  { name: 'pixel', label: 'Google Pixel', category: 'device', tags: ['device', 'google', 'mobile-phone'] },
  { name: 'windows', label: 'Microsoft Windows', category: 'os', tags: ['microsoft', 'os', 'windows'] },
  { name: 'ubuntu', label: 'Ubuntu', category: 'os', tags: ['os'] },
  { name: 'python', label: 'Python', category: 'lang', tags: ['lang'] },
];

test('a maker and model find their product, devices and Windows or macOS only', () => {
  assert.deepEqual(productsFor(PRODUCTS, 'Apple iPhone 13').map((p) => p.name), ['iphone']);
  assert.deepEqual(productsFor(PRODUCTS, 'Dell laptop windows 10').map((p) => p.name), ['windows']);
  assert.deepEqual(productsFor(PRODUCTS, 'ubuntu python'), []);
});

test("a release's name and values: the end of updates only when it's published", () => {
  const [iphone, pixel, windows] = PRODUCTS;
  assert.equal(releaseName(iphone, { name: '16', label: '16' }), 'Apple iPhone 16');
  assert.equal(releaseName(pixel, { name: '9pro', label: 'Pixel 9 Pro' }), 'Google Pixel 9 Pro');
  assert.equal(releaseName(windows, { name: '10-22h2', label: '10 22H2' }), 'Microsoft Windows 10 22H2');
  const hits = releasesFor(iphone, [
    { name: '13-mini', label: '13 Mini', isEol: false, eolFrom: null },
    { name: '13', label: '13', isEol: false, eolFrom: null },
    { name: 'x', label: 'X', isEol: true, eolFrom: '2023-09-18' },
  ], 'apple iphone 13');
  assert.deepEqual(hits.map((h) => h.name), ['Apple iPhone 13', 'Apple iPhone 13 Mini']);
  assert.deepEqual(hits[0].values, { UpdatesEnd: null, Maker: 'Apple', Model: 'iPhone 13', Kind: 'Phone' });
  assert.equal(hits[0].detail, 'eol:none');
  const [x] = releasesFor(iphone, [{ name: 'x', label: 'X', isEol: true, eolFrom: '2023-09-18' }], 'iphone x');
  assert.deepEqual([x.detail, x.values.UpdatesEnd], ['eol:2023-09-18', '2023-09-18']);
  const [w] = releasesFor(windows, [{ name: '10', label: '10 22H2', isEol: true, eolFrom: '2025-10-14' }], 'windows 10');
  assert.deepEqual(w.values, { UpdatesEnd: '2025-10-14' }, "a system's end doesn't change the device's maker or model");
});

test('a password is checked by its hash: only the first 5 characters would leave', async () => {
  const hash = await sha1('password');
  assert.equal(hash, '5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8');
  const body = `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${hash.slice(5)}:52256179\r\n011053FD0102E94D6AE2F8B83D76FAF94F6:3`;
  assert.equal(countIn(body, hash.slice(5)), 52256179);
  assert.equal(countIn(body, 'F'.repeat(35)), 0);
});

test("breached sites are matched by the account's domain, or by its exact name", () => {
  const list = breachesFrom([
    { Name: 'Adobe', Title: 'Adobe', Domain: 'adobe.com', BreachDate: '2013-10-04', IsVerified: true, DataClasses: ['Email addresses', 'Passwords'] },
    { Name: 'Spammy', Title: 'Spammy', Domain: 'spam.example', BreachDate: '2020-01-01', IsVerified: true, IsSpamList: true, DataClasses: [] },
    { Name: 'Unverified', Title: 'Unverified', Domain: 'u.example', BreachDate: '2020-01-01', IsVerified: false, DataClasses: [] },
    { Name: 'ExampleShop', Title: 'Example Shop', Domain: 'shop.example', BreachDate: '2019-05-01', IsVerified: true, DataClasses: ['Email addresses'] },
  ]);
  assert.deepEqual(list.map((b) => b.name), ['Adobe', 'ExampleShop']);
  assert.equal(list[0].passwords, true);
  assert.equal(domainOf('https://www.Adobe.com/account'), 'adobe.com');
  assert.equal(domainOf('accounts.shop.example'), 'accounts.shop.example');
  assert.deepEqual(breachesOf({ OrgName: 'Anything', OrgWebsite: 'https://account.adobe.com' }, list).map((b) => b.name), ['Adobe']);
  assert.deepEqual(breachesOf({ OrgName: 'Example Shop', OrgWebsite: null }, list).map((b) => b.name), ['ExampleShop']);
  assert.deepEqual(breachesOf({ OrgName: 'Example', OrgWebsite: null }, list), [], 'a part of a name is never a match');
  assert.deepEqual(breachesFrom('nope'), []);
});

test('Systems (Round 3): a typed system finds endoflife.date operating systems only, with Windows editions in words', () => {
  const all = [
    { name: 'windows-embedded', label: 'Microsoft Windows Embedded', category: 'os', tags: ['os'] },
    { name: 'windows-server-core', label: 'Microsoft Windows Server Core', category: 'os', tags: ['os'] },
    { name: 'windows', label: 'Microsoft Windows', category: 'os', tags: ['os'] },
    { name: 'windows-server', label: 'Microsoft Windows Server', category: 'os', tags: ['os'] },
    { name: 'iphone', label: 'Apple iPhone', category: 'device', tags: ['mobile-phone'] },
    { name: 'python', label: 'Python', category: 'lang', tags: [] },
  ];
  assert.equal(systemsFor(all, 'Windows 11')[0].name, 'windows', 'the plainest name first, as endoflife.date lists Embedded and Server Core before it');
  assert.deepEqual(systemsFor(all, 'windows server').map((p) => p.name), ['windows-server', 'windows-server-core']);
  assert.deepEqual(systemsFor(all, 'iphone'), []);
  const releases = [
    { name: '11-26h2-w', label: '11 26H2 (W)', releaseDate: '2026-09-29', isLts: false, eolFrom: '2028-10-10', isEol: false, latest: { name: '10.0.26300', link: 'https://learn.microsoft.com/windows/release-health/windows11-release-information' } },
    { name: '11-26h2-e', label: '11 26H2 (E)', releaseDate: '2026-09-29', isLts: false, eolFrom: '2029-10-09', isEol: false, latest: { name: '10.0.26300', link: 'http://insecure.example/' } },
    { name: '10-22h2', label: '10 22H2', releaseDate: '2022-10-18', isLts: false, eolFrom: '2025-10-14', isEol: true },
  ];
  const win = all[2];
  const hits = systemReleasesFor(win, releases, 'windows 11 26h2');
  assert.deepEqual(hits.map((h) => h.name), ['Microsoft Windows 11 26H2 (Home and Pro)', 'Microsoft Windows 11 26H2 (Enterprise and Education)'], 'a release must match a word typed');
  assert.deepEqual(hits[0].values, { SoftwareProductID: 'Microsoft Windows', VersionNumber: '11 26H2 (Home and Pro)', ReleaseDate: '2026-09-29', EndOfSupportDate: '2028-10-10', IsLTS: 0,
    ReleaseNotesURL: 'https://learn.microsoft.com/windows/release-health/windows11-release-information' });
  assert.equal(hits[1].values.ReleaseNotesURL, null, 'only https links are kept');
  assert.equal(hits[0].detail, 'eol:2028-10-10');
  const ten = systemReleasesFor(win, releases, 'windows 10');
  assert.deepEqual(ten.map((h) => [h.name, h.detail, h.values.ReleaseNotesURL]), [['Microsoft Windows 10 22H2', 'eol:2025-10-14', null]]);
});
