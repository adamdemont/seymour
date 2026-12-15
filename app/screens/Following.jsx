// Following (/following; prototype round 1, "Manage all sources"): every source in one
// table with its health, so the panel's Feeds tab can stay short. Search, a section and
// health filter, three quick filters, and Pause, Mute or Unfollow for the ones you tick.

import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { when } from '@core/time.js';
import { library, useQuery } from '../library.js';
import { SourceMark } from '../Brand.jsx';
import { href } from '../router.js';
import { CONTENT } from '../sections.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { addOpen } from '../add-open.js';
import { pref, setPref } from '../prefs.js';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { Filters } from '../Filters.jsx';
import * as store from '@db/v2/store.js';

const DAY = 86_400_000;
const HEALTH = ['fine', 'slow', 'broken', 'moved', 'service', 'quiet', 'paused', 'muted'];
const NEEDS_YOU = new Set(['broken', 'moved', 'service']);

/** One word for a source's state, from your status, this device's checks and how quiet it's been. @param {any} s @param {number} now */
export function healthOf(s, now) {
  if (s.status === 'Paused') return 'paused';
  if (s.status === 'Muted') return 'muted';
  if (s.health === 'Broken') return 'broken';
  if (s.health === 'Moved') return 'moved';
  if (s.health === 'Paused by its service') return 'service';
  if (s.health === 'Slow') return 'slow';
  if (s.health === 'Quiet' || now - (s.lastItemAt ?? s.followedAt) > 90 * DAY) return 'quiet';
  return 'fine';
}

/**
 * Busy sources you rarely open (round 13): the ones filling your unread that you almost
 * never open, with what to do: count what they send as read when it arrives (they stay,
 * quieter), mute, unfollow, or leave them be for two months.
 */
function BusySources() {
  const [now] = useState(() => Math.floor(Date.now() / 3_600_000) * 3_600_000);
  const ok = /** @type {Record<string, number>} */ (pref('following.busyOk') ?? {});
  const rows = (/** @type {any[]} */ (useQuery('following.busy', { since: now - 14 * DAY, followedBefore: now - 7 * DAY }).result.value ?? []))
    .filter((s) => !(ok[s.key] > now)).slice(0, 5);
  if (!rows.length) return null;
  const rulesOf = (/** @type {any} */ s) => { try { return JSON.parse(s.rules ?? '{}') ?? {}; } catch { return {}; } };
  const quieter = async (/** @type {any} */ s) => {
    const rules = rulesOf(s);
    await library.change(store.editSource(s.key, { rules: { ...rules, readOnArrival: true } }));
    say(t('frame.following.busy.quieter', { name: s.name }), () => library.change(store.editSource(s.key, { rules })), t('frame.undo'));
  };
  const mute = async (/** @type {any} */ s) => {
    await library.change(store.sourceStatus(s.key, 'Muted'));
    say(t('frame.following.busy.muted', { name: s.name }), () => library.change(store.sourceStatus(s.key, 'Following')), t('frame.undo'));
  };
  const drop = async (/** @type {any} */ s) => {
    await library.change(store.unfollow(s.key, Date.now()));
    say(t('frame.following.busy.unfollowed', { name: s.name }), () => library.change(store.restored({ Feeds: [s.key] })), t('frame.undo'));
  };
  const fine = (/** @type {any} */ s) => setPref('following.busyOk', { ...Object.fromEntries(Object.entries(ok).filter(([, until]) => until > now)), [s.key]: now + 60 * DAY });
  return (
    <section class="fr-setcard fr-busy" aria-labelledby="fr-busy">
      <h2 class="fr-label" id="fr-busy">{t('frame.following.busy.title')}</h2>
      <p class="fr-hint">{t('frame.following.busy.lead')}</p>
      <ul class="fr-rows">
        {rows.map((s) => (
          <li key={s.key} class="fr-rows__row fr-busy__row">
            <div class="fr-rows__body">
              <a class="fr-rows__title" href={href(`/${s.section}/source/${encodeURIComponent(s.key)}`)}>{s.name}</a>
              <p class="fr-rows__meta">{t(`frame.section.${s.section}`)} · {t('frame.following.busy.counts', { got: s.got, opened: s.opened })}</p>
            </div>
            <div class="fr-toolbar">
              <button type="button" class="fr-btn" onClick={() => quieter(s)}>{t('frame.following.busy.readOnArrival')}</button>
              <button type="button" class="fr-btn" onClick={() => mute(s)}>{t('frame.following.busy.mute')}</button>
              <button type="button" class="fr-btn" onClick={() => drop(s)}>{t('frame.following.busy.unfollow')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => fine(s)}>{t('frame.following.busy.fine')}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FollowingScreen() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const result = /** @type {any[] | undefined} */ (useQuery('frame.following', { now }).result.value);
  const rows = result ?? [];
  // Nothing followed: no count, search or filters to show over nothing (December 10, empty-state pass).
  const none = result !== undefined && rows.length === 0;
  const [q, setQ] = useState('');
  const [section, setSection] = useState('');
  const [health, setHealth] = useState('');
  const [quick, setQuick] = useState('');
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]));
  const shown = rows.filter((s) => {
    const h = healthOf(s, now);
    if (q && !s.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (section && s.section !== section) return false;
    if (health && h !== health) return false;
    if (quick === 'quiet' && h !== 'quiet') return false;
    if (quick === 'never' && s.opened) return false;
    if (quick === 'broken' && !NEEDS_YOU.has(h)) return false;
    return true;
  });
  const keys = shown.map((s) => s.key);
  const chosen = picked.filter((k) => keys.includes(k));
  const all = chosen.length > 0 && chosen.length === keys.length;
  const pick = (/** @type {string} */ key, /** @type {boolean} */ on) => setPicked(on ? [...new Set([...picked, key])] : picked.filter((k) => k !== key));
  const of = rows.filter((s) => chosen.includes(s.key));
  const allPaused = of.length > 0 && of.every((s) => s.status === 'Paused');
  const allMuted = of.length > 0 && of.every((s) => s.status === 'Muted');
  const act = async (/** @type {any[]} */ changes) => { await library.change(changes); setPicked([]); };
  const quickChip = (/** @type {string} */ id) => (
    <button type="button" class={`fr-chip ${quick === id ? 'is-on' : ''}`} aria-pressed={quick === id} onClick={() => setQuick(quick === id ? '' : id)}>{t(`frame.following.quick.${id}`)}</button>
  );
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.screen.following')} sub={rows.length ? t('frame.following.sub', { n: shown.length, of: rows.length }) : undefined} />
      <BusySources />
      {!none && <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.following.search')} aria-label={t('frame.following.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        {/* On a phone these fold behind one Filters button, as in every section. */}
        <Filters id="fr-following-filters" on={[section, health, quick].filter(Boolean).length}>
        <select class="fr-select" value={section} aria-label={t('frame.following.section')} onChange={(e) => setSection(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.following.everySection')}</option>
          {CONTENT.map((id) => <option key={id} value={id}>{t(`frame.section.${id}`)}</option>)}
        </select>
        <select class="fr-select" value={health} aria-label={t('frame.following.health')} onChange={(e) => setHealth(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.following.anyHealth')}</option>
          {HEALTH.map((h) => <option key={h} value={h}>{t(`frame.following.h.${h}`)}</option>)}
        </select>
        {quickChip('quiet')}
        {quickChip('never')}
        {quickChip('broken')}
        </Filters>
      </div>}
      {chosen.length > 0 && (
        <div class="fr-toolbar fr-picked" role="group" aria-label={t('frame.following.picked', { n: chosen.length })}>
          <span>{t('frame.following.picked', { n: chosen.length })}</span>
          <button type="button" class="fr-btn" onClick={() => act(store.sourceStatus(chosen, allPaused ? 'Following' : 'Paused'))}>{allPaused ? t('frame.following.resume') : t('frame.following.pause')}</button>
          <button type="button" class="fr-btn" onClick={() => act(store.sourceStatus(chosen, allMuted ? 'Following' : 'Muted'))}>{allMuted ? t('frame.following.unmute') : t('frame.following.mute')}</button>
          <button type="button" class="fr-btn" onClick={() => act(chosen.flatMap((k) => store.unfollow(k, Date.now())))}>{t('frame.following.unfollow')}</button>
        </div>
      )}
      {none && (
        <Empty title={t('frame.following.none')} text={t('frame.following.noneText')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = {}; }}><Icon name="plus" />{t('frame.add.anything')}</button>
          {' '}<button type="button" class="fr-btn" onClick={() => { addOpen.value = { mode: 'starters' }; }}>{t('frame.add.starters')}</button>
        </Empty>
      )}
      {Boolean(rows.length) && !shown.length && <Empty title={t('frame.following.noMatch')} />}
      {shown.length > 0 && (
        <div class="fr-tablewrap">
          <table class="fr-table fr-following-table">
            <caption class="sy-visually-hidden">{t('frame.screen.following')}</caption>
            <thead>
              <tr>
                <th scope="col" class="fr-table__pick">
                  <input type="checkbox" checked={all} aria-label={t('frame.following.pickAll')} onChange={(e) => setPicked(/** @type {HTMLInputElement} */ (e.currentTarget).checked ? keys : [])} />
                </th>
                <th scope="col">{t('frame.following.col.source')}</th>
                <th scope="col">{t('frame.following.col.section')}</th>
                <th scope="col">{t('frame.following.col.category')}</th>
                <th scope="col">{t('frame.following.col.health')}</th>
                <th scope="col">{t('frame.following.col.checked')}</th>
                <th scope="col">{t('frame.following.col.latest')}</th>
                <th scope="col" class="fr-num">{t('frame.following.col.perWeek')}</th>
                <th scope="col" class="fr-num">{t('frame.following.col.unread')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const h = healthOf(s, now);
                return (
                  <tr key={s.key} class={chosen.includes(s.key) ? 'is-picked' : undefined}>
                    <td class="fr-table__pick"><input type="checkbox" checked={chosen.includes(s.key)} aria-label={t('frame.following.pickOne', { name: s.name })} onChange={(e) => pick(s.key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} /></td>
                    <th scope="row" class="fr-table__title"><a class="fr-marked" href={href(`/${s.section}/source/${encodeURIComponent(s.key)}`)}><SourceMark source={s} />{s.name}</a></th>
                    <td class="fr-muted">{t(`frame.section.${s.section}`)}</td>
                    <td class="fr-muted">{s.categoryName ?? ''}</td>
                    {/* Fine is the usual case, so it's quiet text; only a source that needs a look gets a chip, and stands out. */}
                    <td>{h === 'fine' ? <span class="fr-muted">{t(`frame.following.h.${h}`)}</span> : <span class={`fr-chip fr-chip--static ${NEEDS_YOU.has(h) ? 'is-warn' : ''}`}>{t(`frame.following.h.${h}`)}</span>}</td>
                    <td class="fr-muted">{s.status === 'Paused' || !s.lastFetchedAt ? t('frame.following.never') : when(s.lastFetchedAt, now)}</td>
                    <td class="fr-muted">{s.lastItemAt ? when(s.lastItemAt, now) : t('frame.following.never')}</td>
                    <td class="fr-num fr-muted">{num(Math.round((s.lastEightWeeks / 8) * 10) / 10)}</td>
                    <td class="fr-num">{s.status === 'Muted' ? '' : num(s.unread)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
