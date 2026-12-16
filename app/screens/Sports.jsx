// Sports (Entertainment; the prototype Adam approved, December 16): the teams you follow and
// their games. A team is its schedule's calendar (most teams publish one: "Add to calendar"
// or "Download schedule" on the team's site), followed like any calendar, so every game is on
// your Calendar too and moves when the team moves it. Scores stay hidden until you choose to
// see one (the spoiler shield, on by default). Standings and live scores need a sports data
// service Seymour doesn't use yet, so they aren't shown rather than guessed.

import { useState, useEffect } from 'preact/hooks';
import { startAdd, takeStart } from '../start-add.js';
import { t, num } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { fetchFeed } from '../checker.js';
import { followFound } from '../Add.jsx';
import { isCalendar } from '../calendar-finder.js';
import { clock } from '../Panel.jsx';

/** @typedef {{ key: string, title: string, at: number, place: string | null, status: string | null, summary?: string | null }} Game */
/** @typedef {{ key: string, name: string, url: string, health: string, league: string | null, next: string | null, last: string | null, week: number }} TeamRow */

export const LEAGUES = ['NFL', 'NBA', 'MLB', 'NHL', 'MLS', 'WNBA', 'NWSL', 'College', 'Other'];

const parse = (/** @type {string | null} */ j) => { try { return j ? /** @type {Game} */ (JSON.parse(j)) : null; } catch { return null; } };
/** The words a calendar gives for a game, without its markup. @param {Game} g */
const said = (g) => [g.title, (g.summary ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ');
const NUMBER = /(?<![\d:./])\b\d{1,3}\b(?![\d:./])/g;
const RECORD = /\b(?:W|L|T)\s*\d{1,3}\s*[-–]\s*\d{1,3}\b/;
/** Whether a game's words carry a score: two numbers in its title ("Herons 4, Otters 2"), or W 4-2. @param {Game} g */
export const hasScore = (g) => (g.title.match(NUMBER) ?? []).length >= 2 || RECORD.test(said(g));
const when = (/** @type {number} */ at) => formatDate({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, new Date(at));
const day = (/** @type {number} */ at) => formatDate({ weekday: 'short', month: 'short', day: 'numeric' }, new Date(at));

export function SportsScreen() {
  const tab = route.value.params.tab === 'schedule' ? 'schedule' : 'teams';
  const { now } = clock();
  const teams = /** @type {TeamRow[] | undefined} */ (useQuery('sports.teams', { now }).result.value);
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  // Follow anything (app/start-add.js): "Tampa Bay Lightning NHL" typed in Add.
  const asked = startAdd.value;
  useEffect(() => {
    if (!teams || asked?.module !== 'sports') return;
    const s = takeStart('sports');
    if (s) { setTyped(String(s.values.name ?? '')); setAdding(true); }
  }, [!teams, asked]);
  const shield = pref('sports.shield') !== false;
  if (!teams) return <div class="fr-screen fr-sports fr-g-entertainment" />;
  const games = teams.reduce((a, x) => a + (x.week || 0), 0);
  const sub = teams.length ? t('frame.sports.sub', { n: teams.length, games: num(games) }) : t('frame.sports.subEmpty');
  return (
    <div class="fr-screen fr-sports fr-g-entertainment">
      <ScreenHead title={t('frame.section.sports')} sub={sub} actions={<>
        <button type="button" class={`fr-btn ${shield ? 'is-on' : ''}`} aria-pressed={shield} onClick={() => { setPref('sports.shield', !shield); say(t(shield ? 'frame.sports.shieldOff' : 'frame.sports.shieldOn')); }}>
          <Icon name="shield" />{t(shield ? 'frame.sports.shieldIsOn' : 'frame.sports.shieldIsOff')}</button>
        <button type="button" class="fr-btn fr-btn--primary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.sports.follow')}</button>
      </>} />
      <ModuleTabs base="/sports" module="sports" label={t('frame.section.sports')} current={tab}
        tabs={[{ id: 'teams', label: t('frame.sports.tab.teams'), n: teams.length }, { id: 'schedule', label: t('frame.sports.tab.schedule') }]} />
      {(adding || !teams.length) && <FollowTeam key={typed} start={typed} onDone={() => setAdding(false)} onCancel={teams.length ? () => setAdding(false) : undefined} />}
      {!teams.length && <Empty title={t('frame.sports.empty.title')} text={t('frame.sports.empty.text')} />}
      {teams.length > 0 && (tab === 'teams'
        ? <ul class="fr-sports__grid">{teams.map((x) => <TeamCard key={x.key} team={x} shield={shield} />)}</ul>
        : <Schedule now={now} shield={shield} />)}
      {teams.length > 0 && <p class="fr-hint fr-sports__note">{t('frame.sports.note')}</p>}
    </div>
  );
}

/** Following a team: its name, its league, and its schedule's calendar link. @param {{ onDone: () => void, onCancel?: () => void, start?: string }} props */
function FollowTeam({ onDone, onCancel, start = '' }) {
  const [name, setName] = useState(start);
  const [league, setLeague] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const address = url.trim().replace(/^webcal:\/\//i, 'https://');
    if (!/^https?:\/\/\S+$/i.test(address)) { setError(t('frame.sports.err.link')); return; }
    setBusy(true); setError('');
    try {
      const r = await fetchFeed({ url: address });
      if (!r?.ok || !isCalendar(r.feed)) { setError(t(r?.ok ? 'frame.sports.err.notCalendar' : 'frame.sports.err.unreachable')); setBusy(false); return; }
      const f = await followFound({ url: r.finalUrl ?? address, section: 'events', kind: 'Team', platform: null, following: /** @type {any} */ (null), name: name.trim() || r.feed.title || undefined, feed: r.feed, result: r });
      if (league) await library.change(store.editSource(f.key, { options: { league } }));
      say(t('frame.sports.followed', { name: f.name, n: f.items }));
      setName(''); setUrl(''); setLeague('');
      onDone();
    } catch (err) {
      console.warn('Following a team:', /** @type {Error} */ (err)?.message);
      setError(t('frame.sports.err.unreachable'));
    }
    setBusy(false);
  };
  return (
    <section class="fr-setcard fr-sports__add" aria-labelledby="sp-add">
      <h2 class="fr-setcard__title" id="sp-add">{t('frame.sports.follow')}</h2>
      <p class="fr-hint">{t('frame.sports.followLead')}</p>
      <form class="fr-sports__form" onSubmit={submit}>
        <label class="fr-sports__f"><span class="fr-label">{t('frame.sports.name')}</span>
          <input class="fr-input" value={name} maxLength={80} placeholder={t('frame.sports.namePh')} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <label class="fr-sports__f"><span class="fr-label">{t('frame.sports.league')}</span>
          <select class="fr-input" value={league} onChange={(e) => setLeague(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            <option value="">{t('frame.sports.leagueNone')}</option>
            {LEAGUES.map((l) => <option key={l} value={l}>{l === 'College' ? t('frame.sports.college') : l === 'Other' ? t('frame.sports.other') : l}</option>)}
          </select></label>
        <label class="fr-sports__f fr-sports__url"><span class="fr-label">{t('frame.sports.link')}</span>
          <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} required value={url} placeholder="https://…/schedule.ics"
            aria-describedby="sp-link-help" onInput={(e) => setUrl(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <p class="fr-hint" id="sp-link-help">{t('frame.sports.linkHelp')}</p>
        {error && <p class="fr-error" role="alert">{error}</p>}
        <div class="fr-toolbar">
          <button type="submit" class="fr-btn fr-btn--primary" disabled={busy}>{busy ? t('frame.add.finding') : t('frame.sports.followGo')}</button>
          {onCancel && <button type="button" class="fr-btn fr-btn--quiet" onClick={onCancel}>{t('frame.sports.cancel')}</button>}
        </div>
      </form>
    </section>
  );
}

/** A finished game: hidden behind Show score while the shield is on. @param {{ g: Game, shield: boolean }} props */
function Result({ g, shield }) {
  const [shown, setShown] = useState(!shield);
  if (!shown) return <button type="button" class="fr-btn fr-btn--quiet fr-sports__show" onClick={() => setShown(true)}><Icon name="eye" />{t('frame.sports.show')}</button>;
  return <span class="fr-sports__result">{hasScore(g) ? said(g) : t('frame.sports.noScore')}</span>;
}

/** @param {{ team: TeamRow, shield: boolean }} props */
function TeamCard({ team, shield }) {
  const next = parse(team.next);
  const last = parse(team.last);
  const initials = team.name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();
  return (
    <li class="fr-setcard fr-sports__team">
      <div class="fr-sports__top">
        <span class="fr-sports__mark" aria-hidden="true">{initials}</span>
        <div><p class="fr-sports__name">{team.name}</p><p class="fr-hint">{[team.league, team.health !== 'Fine' ? t('frame.sports.health', { health: team.health }) : null].filter(Boolean).join(' · ') || t('frame.sports.calendar')}</p></div>
      </div>
      <dl class="fr-kv">
        <div><dt>{t('frame.sports.next')}</dt><dd>{next ? <a href={href(`/events/item/${encodeURIComponent(next.key)}`)}>{when(next.at)} · {next.title}</a> : t('frame.sports.noNext')}</dd></div>
        <div><dt>{t('frame.sports.last')}</dt><dd>{last ? <>{day(last.at)} · <Result g={last} shield={shield} /></> : t('frame.sports.noLast')}</dd></div>
      </dl>
      <a class="fr-btn fr-btn--quiet" href={href(`/events/source/${encodeURIComponent(team.key)}`)}>{t('frame.sports.details')}</a>
    </li>
  );
}

/** Every team's games, coming up and lately. @param {{ now: number, shield: boolean }} props */
function Schedule({ now, shield }) {
  const ahead = /** @type {(Game & { team: string })[]} */ (useQuery('sports.games', { now, past: false }).result.value ?? []);
  const past = /** @type {(Game & { team: string })[]} */ (useQuery('sports.games', { now, past: true }).result.value ?? []);
  return (
    <div class="fr-sports__schedule">
      <section aria-labelledby="sp-ahead">
        <h2 class="fr-places__h" id="sp-ahead">{t('frame.sports.ahead')}</h2>
        {ahead.length ? (
          <ul class="fr-rows">{ahead.map((g) => (
            <li key={g.key + g.at} class="fr-rows__row"><div class="fr-rows__body">
              <p class="fr-rows__title"><a href={href(`/events/item/${encodeURIComponent(g.key)}`)}>{g.title}</a></p>
              <p class="fr-rows__meta">{[when(g.at), g.place, g.team, g.status && g.status !== 'Confirmed' ? g.status : null].filter(Boolean).join(' · ')}</p>
            </div></li>
          ))}</ul>
        ) : <p class="fr-hint">{t('frame.sports.noneAhead')}</p>}
      </section>
      <section aria-labelledby="sp-past">
        <h2 class="fr-places__h" id="sp-past">{t('frame.sports.past')}</h2>
        {past.length ? (
          <ul class="fr-rows">{past.map((g) => (
            <li key={g.key + g.at} class="fr-rows__row"><div class="fr-rows__body">
              <p class="fr-rows__title">{t('frame.sports.gameOf', { team: g.team })}</p>
              <p class="fr-rows__meta">{day(g.at)} · <Result g={g} shield={shield} /></p>
            </div></li>
          ))}</ul>
        ) : <p class="fr-hint">{t('frame.sports.nonePast')}</p>}
      </section>
    </div>
  );
}
