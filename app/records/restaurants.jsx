// Restaurants (Food, Round 2, December 16): places to eat you like or want to try, each with its
// cuisine, every visit with what you had and how it was, and each cuisine with the restaurants and
// recipes (from Recipes) that share it. Places are Establishments of the kind Restaurant, run by
// an Organization (a chain's or the place's own name), so the same place can show up in Places and
// Shopping later. Visits are Reviews of the restaurant. Nothing is looked up: maps, menus and
// hours open on the restaurant's own site or a map search, in a new tab, only when you ask.

import { t } from '@core/catalog.js';
import { createdKey } from '../record-save.js';
import { RecordsScreen, SummaryList, moment } from '../RecordsScreen.jsx';
import { startAdd } from '../start-add.js';
import { useWords } from '../words.js';
import { directions } from '../npi.js';
import { runBy } from './medical.jsx';
import { CUISINES, cuisineKey, cuisineSuggest } from '../cuisines.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */
/** @typedef {{ [query: string]: { key: string, name: string }[] }} Picks */

const STARS = /** @type {const} */ (['5', '4', '3', '2', '1']);
/** Names that mean the same place or cuisine, whatever their case and spacing. @param {unknown} a @param {unknown} b */
const same = (a, b) => String(a ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === String(b ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/** A name as typed, tidied. @param {unknown} s @param {number} max */
const tidy = (s, max) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
/** "https://" before a site typed without it. @param {unknown} u */
const site = (u) => (typeof u === 'string' && u.trim() && !/^https?:\/\//i.test(u.trim()) ? `https://${u.trim()}` : u || null);
/** A tel: link's number. @param {string} p */
const tel = (p) => `tel:${p.replace(/[^\d+]/g, '')}`;
/** A day in words: "Dec 16" ("Dec 16, 2025" in another year). @param {unknown} ms */
const onDay = (ms) => (typeof ms === 'number' ? new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : '');
/** "★ 4.5". @param {number | null | undefined} n */
const stars = (n) => (n ? t('frame.restaurants.stars', { n: Math.round(n * 10) / 10 }) : null);

/** The restaurant a typed name means: one you have by that name, or a new one's key. @param {string} name @param {Picks} picks */
export const placeFor = (name, picks) => (picks['restaurants.names'] ?? []).find((p) => same(p.name, name))?.key ?? createdKey('place', name);

/**
 * The rows a restaurant first named here needs: the organization that runs it (unless you have
 * it) and the restaurant itself.
 * @param {string} name @param {Picks} picks @param {number} now @returns {Change[]}
 */
export function newPlace(name, picks, now) {
  if ((picks['restaurants.names'] ?? []).some((p) => same(p.name, name))) return [];
  const org = runBy(name);
  return [
    ...((picks['career.orgs'] ?? []).some((p) => p.key === org.key) ? [] : [{ o: /** @type {const} */ ('put'), t: 'Organizations', k: org.key, v: { Name: org.name, TrashedAt: null, CreatedAt: now } }]),
    { o: 'put', t: 'Establishments', k: createdKey('place', name), v: { Name: name, OrganizationID: org.key, EstablishmentType: 'Restaurant', TrashedAt: null, CreatedAt: now } },
  ];
}

/**
 * A restaurant's cuisine, linked: the cuisine (unless you have it), the link, and the old link
 * to the Trash when the cuisine changed.
 * @param {string} place @param {unknown} typed @param {string | null | undefined} was @param {Picks} picks @param {number} now
 * @returns {Change[]}
 */
export function cuisineRows(place, typed, was, picks, now) {
  const name = tidy(typed, 80);
  const have = (picks['restaurants.cuisines'] ?? []).find((c) => same(c.name, name));
  const key = name ? have?.key ?? cuisineKey(name) : null;
  /** @type {Change[]} */ const out = [];
  if (was && was !== key) out.push({ o: 'set', t: 'EstablishmentCuisines', k: `${place}>${was}`, v: { TrashedAt: now } });
  if (!name || !key) return out;
  if (!have) out.push({ o: 'put', t: 'Cuisines', k: key, v: { Name: CUISINES.find((c) => same(c, name)) ?? name, TrashedAt: null, CreatedAt: now } });
  out.push({ o: 'put', t: 'EstablishmentCuisines', k: `${place}>${key}`, v: { EstablishmentID: place, CuisineID: key, TrashedAt: null, CreatedAt: now } });
  out.push({ o: 'set', t: 'EstablishmentCuisines', k: `${place}>${key}`, v: { TrashedAt: null } });
  return out;
}

/** A search for a cuisine near you, on a map, in a new tab. @param {string} cuisine */
const nearMe = (cuisine) => directions(`${cuisine} restaurants near me`);

/** Each cuisine: its restaurants and visits, and the recipes that share it. @param {{ rows: any[] }} props */
function Cuisines({ rows }) {
  const add = (/** @type {string} */ name) => { startAdd.value = { module: 'restaurants', tab: 'places', values: { Cuisine: name } }; };
  return (
    <>
      <h2 class="fr-records__h">{t('frame.restaurants.cuisines.h')}</h2>
      <SummaryList label={t('frame.restaurants.cuisines.h')} items={rows.map((c) => ({
        key: c.key, title: c.name,
        meta: [
          t('frame.restaurants.nPlaces', { n: c.Places }),
          c.Visits ? t('frame.restaurants.nVisits', { n: c.Visits }) : null,
          c.Recipes ? t('frame.restaurants.recipesToo', { names: c.RecipeNames, n: c.Recipes }) : null,
        ],
        link: { href: nearMe(c.name), text: t('frame.restaurants.nearMe') },
        action: { text: t('frame.restaurants.addHere'), icon: 'plus', run: () => add(c.name) },
      }))} />
    </>
  );
}

/** @type {RecordModule} */
export const RESTAURANTS = {
  id: 'restaurants', group: 'food', icon: 'utensils', picks: ['restaurants.names', 'restaurants.cuisines', 'career.orgs'],
  sub: (all) => {
    if (!all.places.length) return t('frame.restaurants.subEmpty');
    const want = all.places.filter((p) => !p.Visits).length;
    return [t('frame.restaurants.nPlaces', { n: all.places.length }), want ? t('frame.restaurants.nWant', { n: want }) : null].filter(Boolean).join(' · ');
  },
  tabs: [
    {
      id: 'places', table: 'Establishments', query: 'restaurants.places', icon: 'utensils',
      fields: [
        { col: 'Name', hint: true, aka: ['Restaurant', 'Restaurant Name'] },
        { col: 'Cuisine', virtual: { type: 'text', max: 80 }, pick: 'restaurants.cuisines', suggest: cuisineSuggest, hint: true, aka: ['Cuisine Type', 'Food'] },
        { col: 'AddressText', wide: true, hint: true, aka: ['Street Address', 'Location'] },
        { col: 'Phone', aka: ['Phone Number'] },
        { col: 'WebsiteURL', table: false, aka: ['Website', 'URL'] },
      ],
      keyOf: (v) => (tidy(v.Name, 200) ? createdKey('place', tidy(v.Name, 200)) : null),
      toForm: (row) => ({ Cuisine: row.Cuisine ?? null }),
      before: (v, row) => {
        const name = tidy(v.Name, 200);
        /** @type {{ [col: string]: any }} */ const out = { ...v, Name: name, WebsiteURL: site(v.WebsiteURL), EstablishmentType: 'Restaurant' };
        if (!row) out.OrganizationID = runBy(name).key;
        return out;
      },
      first: (v, row, picks) => {
        if (row) return [];
        const org = runBy(tidy(v.Name, 200));
        return (picks['career.orgs'] ?? []).some((p) => p.key === org.key) ? [] : [{ o: 'put', t: 'Organizations', k: org.key, v: { Name: org.name, TrashedAt: null, CreatedAt: Date.now() } }];
      },
      after: (key, v, row, picks) => cuisineRows(key, v.Cuisine, row?.CuisineKey, picks, Date.now()),
      title: (r) => r.Name,
      badges: (r) => [
        r.Cuisine && { text: r.Cuisine },
        r.Visits ? r.Stars && { text: stars(r.Stars) ?? '', tone: r.Stars >= 4 ? /** @type {const} */ ('ok') : null } : { text: t('frame.restaurants.want'), tone: /** @type {const} */ ('going') },
      ],
      meta: (r) => [
        r.AddressText,
        r.Visits ? t('frame.restaurants.lastVisit', { n: r.Visits, when: onDay(r.LastVisit) }) : null,
        r.LastHad ? t('frame.restaurants.lastHad', { what: r.LastHad }) : null,
      ],
      links: (r) => [
        r.Phone && { href: tel(r.Phone), text: t('frame.restaurants.call'), icon: 'call' },
        { href: directions([r.Name, r.AddressText].filter(Boolean).join(', ')), text: t('frame.restaurants.map'), icon: 'pin' },
        r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.restaurants.website'), icon: 'globe' },
      ],
      actions: [{ id: 'visit', icon: 'plus', label: 'frame.restaurants.logVisit', primary: true, open: (r) => ({ tab: 'visits', values: { Restaurant: r.Name, ReviewedAt: Date.now() } }) }],
      chips: [
        { id: 'all', test: () => true },
        { id: 'want', test: (r) => !r.Visits },
        { id: 'been', test: (r) => r.Visits > 0 },
        { id: 'favorites', test: (r) => r.Stars >= 4 },
      ],
      stats: (rows) => [
        { label: t('frame.restaurants.stat.places'), value: rows.length },
        { label: t('frame.restaurants.stat.want'), value: rows.filter((r) => !r.Visits).length },
        { label: t('frame.restaurants.stat.favorites'), value: rows.filter((r) => r.Stars >= 4).length },
      ],
    },
    {
      id: 'visits', table: 'Reviews', query: 'restaurants.visits', icon: 'calendar',
      fields: [
        { col: 'Restaurant', virtual: { type: 'text', max: 200, required: true }, pick: 'restaurants.names', hint: true, aka: ['Restaurant Name', 'Place'] },
        { col: 'ReviewedAt', aka: ['Date', 'Visited'] },
        { col: 'Stars', virtual: { type: 'choice', options: STARS, required: true }, words: true, aka: ['Rating', 'My Rating'] },
        { col: 'Title', hint: true, aka: ['What I had', 'Order', 'Dishes'] },
        { col: 'Body', table: false, aka: ['Notes', 'Review'] },
      ],
      defaults: () => ({ ReviewedAt: Date.now() }),
      toForm: (row) => ({ Restaurant: row.PlaceName, Stars: row.Rating ? String(row.Rating) : null }),
      before: (v, _row, picks) => ({ ...v, EntityType: 'Establishments', EntityKey: placeFor(tidy(v.Restaurant, 200), picks), Rating: Number(v.Stars) || null }),
      first: (v, _row, picks) => newPlace(tidy(v.Restaurant, 200), picks, Date.now()),
      // A listed visit has its restaurant's name; a visit just saved, the name as typed.
      title: (r, typed) => r.PlaceName ?? typed?.Restaurant ?? r.Restaurant ?? '',
      badges: (r) => [r.Rating && { text: stars(r.Rating) ?? '', tone: r.Rating >= 4 ? /** @type {const} */ ('ok') : r.Rating <= 2 ? /** @type {const} */ ('warn') : null }],
      meta: (r) => [moment(r.ReviewedAt), r.Cuisine, r.Title ? t('frame.restaurants.had', { what: r.Title }) : null],
      text: (r) => r.Body,
      actions: [{ id: 'again', icon: 'plus', label: 'frame.restaurants.again', open: (r) => ({ tab: 'visits', values: { Restaurant: r.PlaceName, ReviewedAt: Date.now() } }) }],
      stats: (rows) => {
        const year = new Date().getFullYear();
        const rated = rows.filter((r) => r.Rating);
        return [
          { label: t('frame.restaurants.stat.visits'), value: rows.filter((r) => new Date(r.ReviewedAt).getFullYear() === year).length, note: t('frame.restaurants.stat.thisYear') },
          { label: t('frame.restaurants.stat.average'), value: rated.length ? stars(rated.reduce((s, r) => s + r.Rating, 0) / rated.length) ?? '' : '—' },
        ];
      },
    },
    {
      id: 'cuisines', table: 'Cuisines', query: 'restaurants.cuisines', icon: 'globe', fields: [], title: (r) => r.name,
      addTo: 'places', count: (rows) => rows.length || null,
      view: (rows) => <Cuisines rows={rows} />,
    },
  ],
};

export function RestaurantsScreen() {
  useWords('restaurants');
  return <RecordsScreen m={RESTAURANTS} />;
}
