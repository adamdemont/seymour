// Websites (Technology; modules redesign, December 16; prototype "Websites"): the sites you run,
// whether they answer, and when their domains renew. Commons Websites and Domains. Live sites
// are checked from this device while this screen is open (app/site-checks.js): nothing runs on
// a server, so it costs nothing, and the results stay on this device. A browser can't read a
// site's certificate, so certificate dates aren't shown. A domain's dates and registrar can be
// filled in from RDAP, the public registry lookup (app/rdap.js; December 16).

import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { orgKey } from '@db/v2/store-career.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { Icon } from '../Icon.jsx';
import { checks, checking, checkAll, checkable, summary, lastAt, EVERY } from '../site-checks.js';
import { findDomain } from '../rdap.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

/** A domain's key from its name. @param {string} name */
export const domainKey = (name) => `domain:${name.toLowerCase()}`;
/** A typed domain as a bare lowercase name: "https://Example.com/shop" is example.com. @param {unknown} s */
export function bareDomain(s) {
  const x = String(s ?? '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  return x || null;
}
/** A typed address with https:// when it has no scheme. @param {unknown} s */
export function siteAddress(s) {
  const x = String(s ?? '').trim();
  if (!x) return x;
  return /^[a-z][a-z0-9+.-]*:/i.test(x) ? x : `https://${x}`;
}
/** @param {string} url */
const host = (url) => { try { return new URL(url).hostname; } catch { return url; } };
const live = (/** @type {any} */ r) => r.Status === 'Live';
/** Days until a full date, or null. @param {string | null} d */
const daysTo = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? daysBetween(today(), d) : null);
const clock = (/** @type {number} */ at) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** A year after a date, the same day. @param {string} d */
const nextYear = (d) => `${+d.slice(0, 4) + 1}${d.slice(4)}`.replace(/-02-29$/, '-02-28');

/** What this device's checks say about a site, in words. @param {any} r */
function checkWords(r) {
  if (!live(r)) return [];
  if (!checkable(r.URL)) return [t('frame.websites.httpsOnly')];
  const s = summary(r.URL, checks.value);
  if (!s.last) return [t('frame.websites.notYet')];
  return [
    s.last.ok ? t('frame.websites.answered', { ms: String(s.last.ms), time: clock(s.last.at) }) : t('frame.websites.silent', { time: clock(s.last.at) }),
    s.n > 1 ? t('frame.websites.week', { percent: String(s.percent), n: s.n }) : null,
  ];
}

/**
 * A domain's renewal in words, on its own card or (onSite) a site's. A date that has passed on a
 * domain that renews itself most likely moved on: it asks for the new date instead of saying expired.
 * @param {string | null} end @param {number} auto @param {boolean} [onSite]
 */
function renewWords(end, auto, onSite = false) {
  if (!end) return null;
  const d = daysTo(end);
  const k = d != null && 0 > d ? (auto ? 'wasDue' : 'expired') : auto ? 'renews' : 'expires';
  return t(`frame.websites.${onSite ? 'site' : 'own'}.${k}`, { date: day(end) });
}
/** A domain's renewal as a badge, on its own card or (onSite) a site's. @param {string | null} end @param {number} auto @param {boolean} [onSite] */
function domainBadges(end, auto, onSite = false) {
  const d = daysTo(end);
  const w = (/** @type {string} */ k) => t(`frame.websites.${onSite ? 'domain' : ''}${k}`);
  if (d == null) return [];
  if (0 > d && auto) return [{ text: t('frame.websites.newDate'), tone: /** @type {const} */ ('warn') }];
  if (0 > d) return [{ text: w(onSite ? 'Expired' : 'expired'), tone: /** @type {const} */ ('bad') }];
  if (30 >= d) return [{ text: w(onSite ? (auto ? 'RenewsSoon' : 'ExpiresSoon') : (auto ? 'renewsSoon' : 'expiresSoon')), tone: auto ? /** @type {const} */ ('going') : /** @type {const} */ ('warn') }];
  return [];
}

/** @type {RecordModule} */
export const WEBSITES = {
  id: 'websites', group: 'technology', icon: 'globe', picks: ['websites.domainNames', 'career.orgs'], note: 'frame.websites.note',
  sub: (all) => {
    if (!all.sites.length) return t('frame.websites.subEmpty');
    const n = all.sites.filter(live).length;
    return n ? t('frame.websites.sub', { n }) : t('frame.websites.subNoneLive', { n: all.sites.length });
  },
  intro: (all) => ((route.value.params.tab ?? 'sites') === 'sites' ? <SiteChecks urls={all.sites.filter(live).map((r) => r.URL).filter(checkable)} /> : null),
  tabs: [
    {
      id: 'sites', table: 'Websites', query: 'websites.sites', icon: 'globe',
      fields: [
        { col: 'URL', hint: true, loose: true }, { col: 'Name', hint: true, optional: true }, { col: 'Status', words: true },
        { col: 'DomainID', pick: 'websites.domainNames', hint: true, create: { table: 'Domains', col: 'Name', prefix: 'domain', key: domainKey, extra: { IsAutoRenew: 1 } } },
        { col: 'LaunchedDate', table: false }, { col: 'Notes', table: false },
      ],
      defaults: () => ({ Status: 'Live' }),
      before: (v) => {
        const url = siteAddress(v.URL);
        return { ...v, URL: url, Name: String(v.Name ?? '').trim() || (url ? host(url) : v.Name), DomainID: bareDomain(v.DomainID) };
      },
      title: (r) => r.Name,
      meta: (r) => [host(r.URL), ...checkWords(r), renewWords(r.DomainEnds, r.DomainAuto, true)],
      badges: (r) => {
        const s = live(r) && checkable(r.URL) ? summary(r.URL, checks.value) : null;
        return [
          !live(r) && { text: t(`frame.websites.o.Status.${r.Status}`) },
          Boolean(s?.last && !s.last.ok) && { text: t('frame.websites.notAnswering'), tone: /** @type {const} */ ('bad') },
          ...domainBadges(r.DomainEnds, r.DomainAuto, true),
        ];
      },
      text: (r) => r.Notes,
      stats: (rows) => {
        const on = rows.filter((r) => live(r) && checkable(r.URL)).map((r) => summary(r.URL, checks.value));
        const n = on.reduce((s, x) => s + x.n, 0), yes = on.reduce((s, x) => s + x.answered, 0);
        const times = on.map((x) => x.ms).filter((x) => x != null).sort((a, b) => /** @type {number} */ (a) - /** @type {number} */ (b));
        return [
          { label: t('frame.websites.stat.live'), value: rows.filter(live).length },
          { label: t('frame.websites.stat.answered'), value: n ? `${Math.round((yes / n) * 1000) / 10}%` : '–', note: t('frame.websites.stat.thisWeek') },
          { label: t('frame.websites.stat.time'), value: times.length ? t('frame.websites.ms', { ms: String(times[Math.floor(times.length / 2)]) }) : '–' },
        ];
      },
    },
    {
      id: 'domains', table: 'Domains', query: 'websites.domains', icon: 'link',
      fields: [
        { col: 'Name', as: 'DomainName', hint: true, wide: true }, { col: 'ExpirationDate', hint: true }, { col: 'IsAutoRenew', hint: true },
        { col: 'RegistrarOrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey } },
        { col: 'DNSProviderOrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey }, table: false },
        { col: 'RegisteredDate', table: false }, { col: 'Notes', table: false },
      ],
      defaults: () => ({ IsAutoRenew: 1 }),
      // RDAP, the public registry lookup, fills in its dates and registrar (app/rdap.js).
      lookup: { after: 'Name', query: (v) => bareDomain(v.Name) ?? '', find: (q, signal) => findDomain(q, signal, (d) => [d.registrar, d.expires ? t('frame.websites.lookupExpires', { date: day(d.expires) }) : null].filter(Boolean).join(' · ')) },
      before: (v) => ({ ...v, Name: bareDomain(v.Name) }),
      title: (r) => r.Name,
      meta: (r) => [renewWords(r.ExpirationDate, r.IsAutoRenew), r.RegistrarName ? t('frame.websites.at', { where: r.RegistrarName }) : null, r.Sites ? t('frame.websites.nSites', { n: r.Sites }) : null],
      badges: (r) => domainBadges(r.ExpirationDate, r.IsAutoRenew),
      text: (r) => r.Notes,
      stats: (rows) => {
        const soon = rows.filter((r) => { const d = daysTo(r.ExpirationDate); return d != null && d >= 0 && 60 >= d; });
        return [
          { label: t('frame.websites.stat.domains'), value: rows.length },
          { label: t('frame.websites.stat.soon'), value: soon.length, note: t('frame.websites.stat.days60') },
          { label: t('frame.websites.stat.manual'), value: rows.filter((r) => !r.IsAutoRenew).length },
        ];
      },
      actions: [{
        id: 'renewed', icon: 'done', label: 'frame.websites.renewed', when: (r) => { const d = daysTo(r.ExpirationDate); return d != null && 60 >= d; },
        run: (r) => [{ o: 'set', t: 'Domains', k: r.key, v: { ExpirationDate: nextYear(r.ExpirationDate) } }],
        said: (r) => t('frame.websites.renewedSaid', { name: r.Name, date: day(nextYear(r.ExpirationDate)) }),
        undo: (r) => [{ o: 'set', t: 'Domains', k: r.key, v: { ExpirationDate: r.ExpirationDate } }],
      }],
    },
  ],
};

/**
 * The line above the sites: when they were last checked, and Check now. Checks run when the
 * screen opens (unless they ran in the last 15 minutes) and every 15 minutes while it's open
 * and showing.
 * @param {{ urls: string[] }} props
 */
function SiteChecks({ urls }) {
  const now = useRef(urls);
  now.current = urls;
  const sig = urls.slice().sort().join(' ');
  useEffect(() => {
    if (!urls.length) return undefined;
    const known = urls.every((u) => (checks.value[u] ?? []).length);
    if (!known || Date.now() - lastAt() >= EVERY) checkAll(urls);
    const timer = setInterval(() => { if (!document.hidden) checkAll(now.current); }, EVERY);
    return () => clearInterval(timer);
  }, [sig]);
  if (!urls.length) return null;
  const at = lastAt();
  return (
    <p class="fr-websites__checks" aria-live="polite">
      <Icon name="refresh" />
      <span>{checking.value ? t('frame.websites.checking') : at ? t('frame.websites.checkedAt', { time: clock(at) }) : t('frame.websites.notYet')} {t('frame.websites.every')}</span>
      <button type="button" class="fr-btn fr-btn--quiet" disabled={checking.value} onClick={() => checkAll(urls)}>{t('frame.websites.checkNow')}</button>
    </p>
  );
}

export function WebsitesScreen() {
  useWords('websites');
  return <RecordsScreen m={WEBSITES} />;
}
