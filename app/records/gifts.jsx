// Gifts (Personal; modules redesign, December 16; prototype "Gifts"): the occasions coming up,
// gift ideas for each person, and what you gave and received. Commons Occasions, GiftIdeas and
// Gifts. A yearly occasion keeps its month and day (and the year it began, when known, for
// "turns 40"); its next date is worked out. Gave it turns an idea into a gift given today.

import { t } from '@core/catalog.js';
import { today, daysBetween, nextYearly } from '@db/v2/records.js';
import { RecordsScreen, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

const MONTHS = /** @type {const} */ (['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);
const OPEN = ['Idea', 'Purchased'];
const REMIND = 14;
const person = { table: 'People', col: 'Name', prefix: 'person' };

/**
 * An occasion's next date and how far off it is; a one-time occasion that has passed has none.
 * @param {any} r @param {string} [now]
 * @returns {{ date: string, days: number, years: number | null } | null}
 */
export function nextOf(r, now = today()) {
  if (r.MonthDay) {
    const date = nextYearly(r.MonthDay, now);
    const since = /^\d{4}/.test(r.OccasionDate ?? '') ? Number(date.slice(0, 4)) - Number(r.OccasionDate.slice(0, 4)) : null;
    return { date, days: daysBetween(now, date), years: since != null && since > 0 ? since : null };
  }
  if (r.OccasionDate && /^\d{4}-\d{2}-\d{2}$/.test(r.OccasionDate) && r.OccasionDate >= now) return { date: r.OccasionDate, days: daysBetween(now, r.OccasionDate), years: null };
  return null;
}
/** "Sat, Mar 14". @param {string} d */
const weekday = (d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
/** "in 12 days", "tomorrow", "today". @param {number} n */
const inDays = (n) => (n === 0 ? t('frame.gifts.today') : t('frame.gifts.inDays', { n }));
/** 40th, 1st, 22nd. @param {number} n */
const nth = (n) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[/** @type {1 | 2 | 3} */ (n % 10)] ?? 'th';
  return `${n}${s}`;
};
/** The key of the gift an idea became. @param {string} idea */
const givenKey = (idea) => `${idea}@given`;

/** @type {RecordModule} */
export const GIFTS = {
  id: 'gifts', group: 'personal', icon: 'gift', picks: ['contacts.people', 'gifts.occasionNames'],
  sub: (all) => {
    const next = all.occasions.map((r) => ({ r, n: nextOf(r) })).filter((x) => x.n).sort((a, b) => /** @type {any} */ (a.n).days - /** @type {any} */ (b.n).days)[0];
    if (!next?.n) return all.ideas.length ? t('frame.gifts.subIdeas', { n: all.ideas.length }) : t('frame.gifts.subEmpty');
    return t('frame.gifts.sub', { name: next.r.Name, date: weekday(next.n.date), when: inDays(next.n.days) });
  },
  tabs: [
    {
      id: 'occasions', table: 'Occasions', query: 'gifts.occasions', icon: 'cake',
      fields: [
        { col: 'Name', hint: true }, { col: 'OccasionType', words: true },
        { col: 'PersonID', pick: 'contacts.people', hint: true, create: person },
        { col: 'Month', virtual: { type: 'choice', options: MONTHS, required: true }, words: true, table: false },
        { col: 'Day', virtual: { type: 'whole', min: 1, max: 31, required: true }, table: false },
        { col: 'Year', virtual: { type: 'whole', min: 1900, max: 2200 }, hint: true, table: false },
        { col: 'Yearly', virtual: { type: 'check' }, hint: true, table: false },
        { col: 'RemindDaysBefore', hint: true, table: false },
      ],
      defaults: () => ({ OccasionType: 'Birthday', Yearly: 1, RemindDaysBefore: REMIND }),
      toForm: (r) => {
        const md = r.MonthDay ?? (r.OccasionDate ?? '').slice(5, 10);
        return { Month: md.slice(0, 2) || null, Day: md ? Number(md.slice(3, 5)) : null, Year: /^\d{4}/.test(r.OccasionDate ?? '') ? Number(r.OccasionDate.slice(0, 4)) : null, Yearly: r.MonthDay ? 1 : 0 };
      },
      // The month and day make the yearly MonthDay; with a year they make the date it began
      // (a one-time occasion needs its year: it's its only date).
      before: (v) => {
        const m = String(v.Month ?? ''), d = Number(v.Day), y = Number(v.Year);
        const ok = MONTHS.includes(/** @type {any} */ (m)) && Number.isInteger(d) && d >= 1 && d <= 31;
        const md = ok ? `${m}-${String(d).padStart(2, '0')}` : null;
        const full = md && Number.isInteger(y) && y >= 1900 ? `${y}-${md}` : null;
        return { ...v, MonthDay: v.Yearly ? md : null, OccasionDate: full ?? (v.Yearly ? null : 'bad') };
      },
      sort: (a, b) => (nextOf(a)?.days ?? 1e6) - (nextOf(b)?.days ?? 1e6) || String(a.Name).localeCompare(String(b.Name)),
      title: (r) => r.Name,
      meta: (r) => {
        const n = nextOf(r);
        return [
          n ? `${weekday(n.date)} (${inDays(n.days)})` : t('frame.gifts.passed'),
          n?.years && r.OccasionType === 'Birthday' ? t('frame.gifts.turns', { n: n.years }) : n?.years && r.OccasionType === 'Anniversary' ? t('frame.gifts.nth', { nth: nth(n.years) }) : null,
          r.PersonName,
          r.Bought ? t('frame.gifts.nBought', { n: r.Bought }) : r.Ideas ? t('frame.gifts.nIdeas', { n: r.Ideas }) : r.PersonName ? t('frame.gifts.noIdeas') : null,
        ];
      },
      badges: (r) => {
        const n = nextOf(r);
        return [
          n?.days === 0 && { text: t('frame.gifts.today'), tone: /** @type {const} */ ('ok') },
          n && n.days > 0 && (r.RemindDaysBefore ?? REMIND) >= n.days && { text: inDays(n.days), tone: /** @type {const} */ ('warn') },
        ];
      },
      stats: (rows, all) => {
        const soon = rows.map((r) => nextOf(r)).filter((n) => n && 30 >= n.days);
        return [
          { label: t('frame.gifts.stat.soon'), value: soon.length, note: t('frame.gifts.stat.in30') },
          { label: t('frame.gifts.stat.ideas'), value: all.ideas.filter((r) => r.Status === 'Idea').length },
          { label: t('frame.gifts.stat.bought'), value: all.ideas.filter((r) => r.Status === 'Purchased').length },
        ];
      },
    },
    {
      id: 'ideas', table: 'GiftIdeas', query: 'gifts.ideas', icon: 'gift', filter: (r) => OPEN.includes(r.Status),
      fields: [
        { col: 'Name', hint: true }, { col: 'ForPersonID', pick: 'contacts.people', hint: true, create: person },
        { col: 'EstimatedPrice' }, { col: 'Priority', words: true }, { col: 'Status', words: true, options: ['Idea', 'Purchased', 'Dropped'] },
        { col: 'URL', hint: true, table: false }, { col: 'Notes', table: false },
      ],
      defaults: (rows) => ({ Status: 'Idea', ForPersonID: rows[0]?.PersonName ?? null }),
      title: (r) => r.Name,
      meta: (r) => [
        r.PersonName ? t('frame.gifts.for', { name: r.PersonName }) : null,
        r.EstimatedPrice != null ? dollars(r.EstimatedPrice) : null,
        r.URL ? (() => { try { return new URL(r.URL).hostname.replace(/^www\./, ''); } catch { return null; } })() : null,
      ],
      badges: (r) => [
        r.Status === 'Purchased' && { text: t('frame.gifts.o.Status.Purchased'), tone: /** @type {const} */ ('ok') },
        r.Priority === 'High' && { text: t('frame.gifts.top'), tone: /** @type {const} */ ('going') },
      ],
      text: (r) => r.Notes,
      stats: (rows) => [
        { label: t('frame.gifts.stat.ideas'), value: rows.filter((r) => r.Status === 'Idea').length },
        { label: t('frame.gifts.stat.bought'), value: rows.filter((r) => r.Status === 'Purchased').length },
        { label: t('frame.gifts.stat.boughtCost'), value: dollars(rows.filter((r) => r.Status === 'Purchased').reduce((s, r) => s + (r.EstimatedPrice ?? 0), 0)) },
      ],
      actions: [
        {
          id: 'bought', icon: 'cart', label: 'frame.gifts.boughtIt', when: (r) => r.Status === 'Idea',
          run: (r) => [{ o: 'set', t: 'GiftIdeas', k: r.key, v: { Status: 'Purchased' } }],
          said: (r) => t('frame.gifts.boughtSaid', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'GiftIdeas', k: r.key, v: { Status: r.Status } }],
        },
        {
          id: 'gave', icon: 'gift', label: 'frame.gifts.gaveIt',
          run: (r) => [
            { o: 'set', t: 'GiftIdeas', k: r.key, v: { Status: 'Given' } },
            { o: 'put', t: 'Gifts', k: givenKey(r.key), v: { Direction: 'Given', PersonID: r.ForPersonID, GiftIdeaID: r.key, Description: r.Name, GiftDate: today(), Cost: r.EstimatedPrice, TrashedAt: null, CreatedAt: Date.now() } },
            { o: 'set', t: 'Gifts', k: givenKey(r.key), v: { TrashedAt: null } },
          ],
          said: (r) => t('frame.gifts.gaveSaid', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'GiftIdeas', k: r.key, v: { Status: r.Status } }, { o: 'set', t: 'Gifts', k: givenKey(r.key), v: { TrashedAt: Date.now() } }],
        },
      ],
    },
    {
      id: 'given', table: 'Gifts', query: 'gifts.given', icon: 'history',
      fields: [
        { col: 'Direction', words: true }, { col: 'Description' }, { col: 'PersonID', pick: 'contacts.people', hint: true, create: person },
        { col: 'OccasionID', pick: 'gifts.occasionNames', table: false }, { col: 'GiftDate' }, { col: 'Cost' },
      ],
      defaults: () => ({ Direction: 'Given', GiftDate: today() }),
      title: (r) => r.Description,
      meta: (r) => [
        r.PersonName ? t(r.Direction === 'Given' ? 'frame.gifts.to' : 'frame.gifts.from', { name: r.PersonName }) : t(`frame.gifts.o.Direction.${r.Direction}`),
        day(r.GiftDate), r.OccasionName, r.Cost != null ? dollars(r.Cost) : null,
        r.ThankYouSentAt ? t('frame.gifts.thanked') : null,
      ],
      badges: (r) => [r.Direction === 'Received' && !r.ThankYouSentAt && { text: t('frame.gifts.thankYou'), tone: /** @type {const} */ ('warn') }],
      stats: (rows) => {
        const y = today().slice(0, 4);
        const given = rows.filter((r) => r.Direction === 'Given' && String(r.GiftDate ?? '').startsWith(y));
        return [
          { label: t('frame.gifts.stat.given'), value: given.length, note: y },
          { label: t('frame.gifts.stat.spent'), value: dollars(given.reduce((s, r) => s + (r.Cost ?? 0), 0)), note: y },
          { label: t('frame.gifts.stat.thanks'), value: rows.filter((r) => r.Direction === 'Received' && !r.ThankYouSentAt).length },
        ];
      },
      actions: [{
        id: 'thanked', icon: 'mail', label: 'frame.gifts.sentThanks', when: (r) => r.Direction === 'Received' && !r.ThankYouSentAt,
        run: (r) => [{ o: 'set', t: 'Gifts', k: r.key, v: { ThankYouSentAt: Date.now() } }],
        said: (r) => t('frame.gifts.thankedSaid', { name: r.PersonName ?? r.Description }),
        undo: (r) => [{ o: 'set', t: 'Gifts', k: r.key, v: { ThankYouSentAt: null } }],
      }],
    },
  ],
};

export function GiftsScreen() {
  useWords('gifts');
  return <RecordsScreen m={GIFTS} />;
}
