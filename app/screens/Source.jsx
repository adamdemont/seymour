// A source's page (/<section>/source/:key; modules/articles.md, A source page; 6.5): its
// name (rename it here), health and how often it posts, then what you set for it: how
// often Seymour checks it, whole articles or the feed's summary, its category, and its
// rules (mark read on arrival; words that fold its posts to one line). Mark all as read,
// Pause, Mute and Unfollow (with Undo). Its latest items at the foot.

import { HeadMore } from '../HeadMore.jsx';
import { useWords } from '../words.js';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { suggestCategory } from '@core/category-suggest.js';
import { when, exact, hourLabel } from '@core/time.js';
import { learnSchedule } from '@core/schedule.js';
import { getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref } from '../prefs.js';
import { route, href, navigate } from '../router.js';
import { setFilters, FILTERS_START, readMinutes, minutesWords } from '../articles.js';
import { healthOf } from './Following.jsx';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { checkFromPage } from '../checker.js';
import { SPEEDS, clock } from '../player.js';
import { skipsOf } from '../ad-skip.js';
import { CalendarFacts, ComingUp } from '../CalendarPage.jsx';
import { ForumFacts } from '../ForumPage.jsx';
import { AccountFacts } from '../AccountPage.jsx';
import { youtubePlaylistOf, loadYouTubeVideos, END } from '../youtube-history.js';
import { loadOlderPosts } from '../feed-history.js';
import { SourceMark } from '../Brand.jsx';
import { moveSource } from '../move-source.js';
import { CONTENT } from '../sections.js';
import { ClashNote } from '../Clashes.jsx';
import { permission, allow } from '../notify.js';

/** The category picker's New category… choice. */
const NEW = '\u0000new';

const CHECK_EVERY = [0, 30, 60, 360, 1440];
/** Mark all, and what it says after, where a section has its own words (else read, as Articles). */
const MARK = /** @type {Record<string, [string, string]>} */ ({ articles: ['frame.articles.markAll', 'frame.articles.markedRead'], podcasts: ['frame.podcasts.markAll', 'frame.podcasts.markedPlayed'], videos: ['frame.videos.markAll', 'frame.videos.markedWatched'] });
const SKIPS = [0, 5, 10, 15, 20, 30, 45, 60, 90];
const parse = (/** @type {string | null} */ v) => { try { return v ? JSON.parse(v) : {}; } catch { return {}; } };

/**
 * Its schedule in words (11.6): "usually Tue and Fri, around 3 PM", "most days", or nothing.
 * @param {ReturnType<typeof learnSchedule>} sch
 */
function scheduleWords(sch) {
  if (!sch) return null;
  const short = new Intl.DateTimeFormat(getFormatLocale(), { weekday: 'short' });
  const days = sch.mostDays ? t('frame.source.mostDays') : new Intl.ListFormat(getFormatLocale(), { type: 'conjunction' }).format(sch.days.map((d) => short.format(new Date(2026, 0, 4 + d))));
  return sch.hour == null ? t('frame.source.usually', { days }) : t('frame.source.usuallyAt', { days, hour: hourLabel(sch.hour) });
}

/** A suggestion for how often to check, from how often it posts. @param {number} perWeek */
function cadenceHint(perWeek) {
  if (perWeek >= 14) return 'often';
  if (perWeek >= 1) return 'weekly';
  return 'rarely';
}

/**
 * Its section, and moving it to another (a podcast followed as Articles by mistake): the
 * feed is read again into the new section, keeping what you did with its items.
 * @param {{ s: any, section: string }} props
 */
function MoveSection({ s, section }) {
  const [to, setTo] = useState(section);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const move = async () => {
    setBusy(true); setProblem('');
    const r = await moveSource(s, to);
    setBusy(false);
    if (!r.ok) { setProblem(t('frame.source.moveFailed', { section: t(`frame.section.${to}`) })); return; }
    say([t('frame.source.moved', { name: s.name, section: t(`frame.section.${to}`), n: r.moved }), r.kept ? t('frame.source.movedKept', { n: r.kept, from: t(`frame.section.${section}`) }) : '',
      r.trashed ? t('frame.source.movedTrashed', { n: r.trashed }) : ''].filter(Boolean).join(' '));
    navigate(`/${to}/source/${encodeURIComponent(s.key)}`, { replace: true });
  };
  return (
    <div class="fr-setrow">
      <span class="fr-setrow__text">
        <span class="fr-setrow__label" id="src-section">{t('frame.source.section')}</span>
        <span class="fr-setrow__help">{t('frame.source.sectionHelp')}</span>
        {problem && <span class="fr-error" role="alert">{problem}</span>}
      </span>
      <span class="fr-toolbar">
        <select class="fr-select" value={to} aria-labelledby="src-section" onChange={(e) => setTo(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {CONTENT.map((id) => <option key={id} value={id}>{t(`frame.section.${id}`)}</option>)}
        </select>
        {to !== section && <button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={move}>{busy ? t('frame.source.moving') : t('frame.source.move', { section: t(`frame.section.${to}`) })}</button>}
      </span>
    </div>
  );
}

/** Rules a section has a default for (Settings, Sections). */
const HAS_DEFAULT = new Set(['notify', 'queue']);
/** The setting that queues a section's new arrivals: the sections that have the rule. @type {Record<string, string>} */
const QUEUE_DEFAULT = { podcasts: 'podcasts.autoQueue', videos: 'videos.autoQueue' };

/** A source's page, once its words are in (app/catalog/en-source.js). */
export function SourceScreen() {
  return useWords('source') ? <SourceScreenHere /> : null;
}

function SourceScreenHere() {
  const key = route.value.params.id;
  const section = route.value.path.split('/')[1];
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const s = /** @type {any} */ (useQuery('source.page', { key, now }).result.value);
  const times = (/** @type {{ at: number }[]} */ (useQuery('source.times', { key, since: now - 120 * 86_400_000 }).result.value ?? [])).map((r) => r.at);
  const latest = /** @type {any[]} */ (useQuery('source.latest', { key, limit: 10 }).result.value ?? []);
  const cats = /** @type {{ key: string, parentKey: string | null, name: string }[]} */ (useQuery('panel.categories').result.value ?? []);
  const [name, setName] = useState('');
  const [skip, setSkip] = useState('');
  const [checking, setChecking] = useState(false);
  const [older, setOlder] = useState(/** @type {{ busy?: boolean, said?: string } | null} */ (null));
  // Each box follows its own field only, so one saved doesn't put back what's being typed in the other.
  useEffect(() => { if (s) setName(s.name); }, [s?.key, s?.name]);
  useEffect(() => { if (s) setSkip((parse(s.rules).skip ?? []).join(', ')); }, [s?.key, s?.rules]);
  // A show you follow (R13) has its own page.
  useEffect(() => { if (s?.platform === 'TMDB' && s.kind === 'Series') navigate(`/videos/show/${encodeURIComponent(s.key)}`, { replace: true }); }, [s?.key]);

  if (s === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (s === null || s.trashedAt) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.source.gone')}</h1>
        <Empty title={t('frame.source.gone')} text={t('frame.source.goneText')}>
          <a class="fr-btn" href={href('/following')}>{t('frame.screen.following')}</a>
        </Empty>
      </div>
    );
  }
  const options = parse(s.options);
  // Stretches this show skips (ad-skip memory, 10.2.3), each with Remove.
  const skips = skipsOf(options);
  const unskip = (/** @type {import('../ad-skip.js').Stretch} */ x) => change(store.editSource(s.key, { options: { ...options, skips: skips.filter((y) => y !== x).length ? skips.filter((y) => y !== x) : undefined } }));
  // Its own, or as Settings, General says for the rest (12.2).
  const usualEvery = t('frame.source.every.0', { every: t(`frame.source.every.${Number(pref('general.checkEvery')) || 60}`) });
  const rules = parse(s.rules);
  const perWeek = Math.round((s.lastEightWeeks / 8) * 10) / 10;
  const schedule = scheduleWords(learnSchedule(times));
  const health = healthOf(s, now);
  const change = (/** @type {any[]} */ c) => library.change(c);
  const rename = () => { if (name.trim() && name.trim() !== s.name) change(store.editSource(s.key, { name })); else setName(s.name); };
  // A rule its section has a default for keeps a no as well as a yes (Settings, Sections).
  const setRule = (/** @type {string} */ k, /** @type {any} */ v) => change(store.editSource(s.key, { rules: { ...rules, [k]: HAS_DEFAULT.has(k) && typeof v === 'boolean' ? v : v || undefined } }));
  const notifyOn = rules.notify ?? Boolean(section === 'podcasts' && pref('podcasts.notify'));
  const queueOn = rules.queue ?? Boolean(QUEUE_DEFAULT[section] && pref(QUEUE_DEFAULT[section]));
  const saveSkip = () => {
    const words = skip.split(',').map((w) => w.trim()).filter(Boolean);
    if (JSON.stringify(words) !== JSON.stringify(rules.skip ?? [])) setRule('skip', words.length ? words : null);
  };
  // Its posts, read or not, in its section's list (app/source-link.js).
  const showAll = () => {
    if (section === 'articles') { setFilters({ ...FILTERS_START, unread: false, source: s.key }); navigate('/articles'); return; }
    navigate(`/${section}?source=${encodeURIComponent(s.key)}`);
  };
  const markAll = async () => {
    const keys = /** @type {{ key: string }[]} */ (await library.query('source.unreadKeys', { key: s.key })).map((r) => r.key);
    if (!keys.length) return;
    await change(store.markRead(keys, Date.now()));
    say(t(MARK[section]?.[1] ?? 'frame.source.markedRead', { n: keys.length }), () => change(store.markRead(keys, null)));
  };
  const unfollow = async () => {
    await change(store.unfollow(s.key, Date.now()));
    say(t('frame.source.unfollowed', { name: s.name }), () => restoreRow('Sources', s.key));
    navigate(`/${section}`);
  };
  const checkNow = async () => {
    setChecking(true);
    await checkFromPage({ ...s, section }).catch(() => null);
    setChecking(false);
  };
  const loadOlder = async () => {
    setOlder({ busy: true });
    if (!youtube) {
      const p = await loadOlderPosts({ key: s.key, section, kind: s.kind, name: s.name, address: s.address, platform: s.platform ?? null, platformId: s.platformId ?? null, cursor: s.cursor });
      setOlder({ said: !p.ok ? t('frame.source.olderPosts.error') : [p.added ? t('frame.source.olderPosts.added', { n: p.added }) : '', p.more ? '' : t('frame.source.olderPosts.all')].filter(Boolean).join(' ') || t('frame.source.olderPosts.none') });
      return;
    }
    const r = await loadYouTubeVideos({ key: s.key, name: s.name, address: s.address, cursor: s.cursor }, { older: true });
    setOlder({ said: !r.ok ? t(`frame.source.olderError.${r.error ?? 'unavailable'}`) : r.added ? `${t('frame.source.olderAdded', { n: r.added })}${r.more ? '' : ` ${t('frame.source.olderAll')}`}` : t('frame.source.olderAll') });
  };
  const youtube = section === 'videos' && Boolean(youtubePlaylistOf(s.address));
  // A plain feed's older posts (Articles, Podcasts): what the feed names, or its pages.
  const paged = (section === 'articles' || section === 'podcasts') && !parse(s.options).watchPage && /^https?:/.test(String(s.address ?? ''));
  const tops = cats.filter((c) => !c.parentKey).sort((a, b) => a.name.localeCompare(b.name));
  const sub = [
    t(`frame.following.h.${health}`),
    s.lastSuccessAt ? t('frame.source.checked', { when: when(s.lastSuccessAt, now) }) : null,
    // Under one a week reads better by the month ("about 1 post a month", not "0.3 a week").
    perWeek >= 1 ? t(`frame.source.perWeek.${section}`, { n: perWeek })
      : s.lastEightWeeks ? t(`frame.source.perMonth.${section}`, { n: Math.max(1, Math.round((s.lastEightWeeks * 30.4) / 56)) })
      : t('frame.source.quietEight'),
    schedule,
    t(section === 'podcasts' ? 'frame.source.unplayedOf' : section === 'videos' ? 'frame.source.unwatchedOf' : 'frame.source.unreadOf', { n: s.unread, of: s.items }),
  ].filter(Boolean).join(' · ');
  return (
    <div class="fr-screen fr-source">
      <div class="fr-head">
        <div class="fr-source__name">
          <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{s.name}</h1>
          <span class="fr-source__title">
            <SourceMark source={{ ...s, section }} class="fr-mark--lg" />
            <input class="fr-source__input" value={name} aria-label={t('frame.source.name')}
              onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={rename}
              onKeyDown={(e) => { if (e.key === 'Enter') /** @type {HTMLInputElement} */ (e.currentTarget).blur(); if (e.key === 'Escape') setName(s.name); }} />
          </span>
          <p class="fr-head__sub">{sub}</p>
        </div>
        <div class="fr-toolbar">
          {Boolean(s.unread) && <button type="button" class="fr-btn" onClick={markAll}>{t(MARK[section]?.[0] ?? 'frame.articles.markAll')}</button>}
          <button type="button" class="fr-btn" disabled={checking} onClick={checkNow}>{checking ? t('frame.source.checking') : t('frame.source.checkNow')}</button>
        </div>
      </div>
      <ClashNote table="Sources" rowKey={s.key} />
      <div class="fr-toolbar">
        <button type="button" class="fr-btn fr-btn--quiet" onClick={showAll}><Icon name={section} />{t(`frame.source.showAll.${section}`)}</button>
        <HeadMore>
          {s.website && <a class="fr-btn fr-btn--quiet" href={s.website} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.source.site')}</a>}
          <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={s.status === 'Paused'} onClick={() => change(store.sourceStatus(s.key, s.status === 'Paused' ? 'Following' : 'Paused'))}>{s.status === 'Paused' ? t('frame.following.resume') : t('frame.following.pause')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={s.status === 'Muted'} onClick={() => change(store.sourceStatus(s.key, s.status === 'Muted' ? 'Following' : 'Muted'))}>{s.status === 'Muted' ? t('frame.following.unmute') : t('frame.following.mute')}</button>
          <button type="button" class="fr-btn fr-btn--quiet fr-btn--dangerText" onClick={unfollow}>{t('frame.following.unfollow')}</button>
        </HeadMore>
      </div>
      {health === 'broken' && <p class="fr-reader__note">{t('frame.source.broken', { when: s.lastSuccessAt ? exact(s.lastSuccessAt) : t('frame.following.never') })}</p>}
      <section class="fr-setcard" aria-labelledby="src-settings">
        <h2 class="fr-setcard__title" id="src-settings">{t('frame.source.settings')}</h2>
        {s.format !== 'API' && <MoveSection s={s} section={section} />}
        <label class="fr-setrow">
          <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.checkEvery')}</span><span class="fr-setrow__help">{t(`frame.source.hint.${cadenceHint(perWeek)}`)}</span></span>
          <select class="fr-select" value={s.checkEvery ?? 0} onChange={(e) => change(store.editSource(s.key, { checkEvery: Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value) || null }))}>
            {CHECK_EVERY.map((m) => <option key={m} value={m}>{m ? t(`frame.source.every.${m}`) : usualEvery}</option>)}
          </select>
        </label>
        {options.watchPage && (
          // A page with no feed (6.10): its changes, or its list of links. Switched, it's checked at once:
          // the list's newest links come, or the page as it is now.
          <label class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.watch')}</span><span class="fr-setrow__help">{t('frame.source.watchHelp')}</span></span>
            <select class="fr-select" value={options.links ? 'links' : 'page'} onChange={async (e) => {
              const links = /** @type {HTMLSelectElement} */ (e.currentTarget).value === 'links';
              const { links: _was, ...rest } = options;
              await change(store.editSource(s.key, { options: links ? { ...rest, links: {} } : rest }));
              checkNow();
            }}>
              <option value="page">{t('frame.source.watch.page')}</option>
              <option value="links">{t('frame.source.watch.links')}</option>
            </select>
          </label>
        )}
        {section === 'articles' && (
          <label class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.text')}</span><span class="fr-setrow__help">{t('frame.source.textHelp')}</span></span>
            <select class="fr-select" value={options.fullText ?? ''} onChange={(e) => change(store.editSource(s.key, { options: { ...options, fullText: /** @type {HTMLSelectElement} */ (e.currentTarget).value || undefined } }))}>
              <option value="">{t('frame.source.text.setting')}</option>
              <option value="Full text">{t('frame.source.text.full')}</option>
              <option value="Summary">{t('frame.source.text.summary')}</option>
            </select>
          </label>
        )}
        {section === 'podcasts' && (
          <>
            <label class="fr-setrow">
              <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.speed')}</span><span class="fr-setrow__help">{t('frame.source.speedHelp')}</span></span>
              <select class="fr-select" value={String(options.speed ?? '')} onChange={(e) => change(store.editSource(s.key, { options: { ...options, speed: Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value) || undefined } }))}>
                <option value="">{t('frame.source.speed.defaultIs', { n: Number(pref('playback.speed')) || 1 })}</option>
                {SPEEDS.map((x) => <option key={x} value={String(x)}>{t('frame.player.times', { n: x })}</option>)}
              </select>
            </label>
            {options.speed ? <button type="button" class="fr-link fr-source__reset" onClick={() => change(store.editSource(s.key, { options: { ...options, speed: undefined } }))}>{t('frame.source.speed.reset')}</button> : null}
            {(/** @type {const} */ (['skipIntro', 'skipOutro'])).map((k) => (
              <label key={k} class="fr-setrow">
                <span class="fr-setrow__text"><span class="fr-setrow__label">{t(`frame.source.${k}`)}</span><span class="fr-setrow__help">{t('frame.source.skipHelp2')}</span></span>
                <select class="fr-select" value={String(options[k] ?? 0)} onChange={(e) => change(store.editSource(s.key, { options: { ...options, [k]: Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value) || undefined } }))}>
                  {SKIPS.map((n) => <option key={n} value={String(n)}>{n ? t('frame.source.skip.n', { n }) : t('frame.source.skip.0')}</option>)}
                </select>
              </label>
            ))}
            <div class="fr-setrow">
              <span class="fr-setrow__text"><span class="fr-setrow__label" id="fr-skips-label">{t('frame.source.skips')}</span><span class="fr-setrow__help">{t('frame.source.skipsHelp')}</span></span>
              {skips.length ? (
                <ul class="fr-skips" aria-labelledby="fr-skips-label">
                  {skips.map((x) => (
                    <li key={`${x.from}-${x.to}`}>
                      <span class="fr-num">{t('frame.source.skipsRange', { from: clock(x.from), to: clock(x.to) })}</span>
                      <button type="button" class="fr-btn fr-btn--quiet" aria-label={t('frame.source.skipsRemove', { from: clock(x.from), to: clock(x.to) })} onClick={() => unskip(x)}>{t('frame.source.skipsRemoveShort')}</button>
                    </li>
                  ))}
                </ul>
              ) : <span class="fr-muted">{t('frame.source.skipsNone')}</span>}
            </div>
          </>
        )}
        <label class="fr-setrow">
          <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.addArticle.category')}</span><span class="fr-setrow__help">{t('frame.source.categoryHelp')}</span></span>
          <select class="fr-select" value={s.categoryKey ?? ''} onChange={async (e) => {
            const el = /** @type {HTMLSelectElement} */ (e.currentTarget);
            // New category… (round 18): named in the sheet, then this source filed there.
            if (el.value === NEW) {
              el.value = s.categoryKey ?? '';
              const made = await import('../PanelMenu.jsx').then((m) => m.newCategory()).catch(() => null);
              if (made) change(store.fileSource(s.key, made));
              return;
            }
            change(store.fileSource(s.key, el.value || null));
          }}>
            <option value="">{t('frame.addArticle.unfiled')}</option>
            <option value={NEW}>{t('frame.source.newCategory')}</option>
            {tops.flatMap((c) => [
              <option key={c.key} value={c.key}>{c.name}</option>,
              ...cats.filter((x) => x.parentKey === c.key).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.key} value={x.key}>{t('frame.addArticle.sub', { parent: c.name, name: x.name })}</option>),
            ])}
          </select>
        </label>
        {!s.categoryKey && <SuggestedCategory sourceKey={s.key} cats={cats} file={(k) => change(store.fileSource(s.key, k))} />}
      </section>
      {section === 'events' && <CalendarFacts s={s} options={options} now={now} change={change} />}
      {section === 'social' && <AccountFacts s={s} options={options} change={(o) => change(store.editSource(s.key, { options: o }))} />}
      {section === 'forums' && <ForumFacts s={s} options={options} change={(o) => change(store.editSource(s.key, { options: o }))} />}
      <section class="fr-setcard" aria-labelledby="src-rules">
        <h2 class="fr-setcard__title" id="src-rules">{t('frame.source.rules')}</h2>
        <label class="fr-setrow">
          <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.readOnArrival')}</span><span class="fr-setrow__help">{t('frame.source.readOnArrivalHelp')}</span></span>
          <input type="checkbox" role="switch" class="fr-switch" checked={!!rules.readOnArrival} onChange={(e) => setRule('readOnArrival', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        </label>
        <label class="fr-setrow">
          <span class="fr-setrow__text"><span class="fr-setrow__label">{t(`frame.notify.on.${section}`)}</span><span class="fr-setrow__help">{t('frame.notify.onHelp')}</span></span>
          <input type="checkbox" role="switch" class="fr-switch" checked={!!notifyOn} onChange={(e) => { const on = /** @type {HTMLInputElement} */ (e.currentTarget).checked; setRule('notify', on); if (on && permission() === 'default') allow(); }} />
        </label>
        {QUEUE_DEFAULT[section] && (
          <label class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{t(`frame.source.queue.${section}`)}</span><span class="fr-setrow__help">{t('frame.source.queueHelp')}</span></span>
            <input type="checkbox" role="switch" class="fr-switch" checked={!!queueOn} onChange={(e) => setRule('queue', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          </label>
        )}
        <label class="fr-setrow">
          <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.taskEach')}</span><span class="fr-setrow__help">{t('frame.source.taskEachHelp')}</span></span>
          <input type="checkbox" role="switch" class="fr-switch" checked={!!rules.taskEach} onChange={(e) => setRule('taskEach', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        </label>
        <label class="fr-setrow">
          <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.source.skip')}</span><span class="fr-setrow__help">{t('frame.source.skipHelp')}</span></span>
          <input class="fr-input fr-source__skip" value={skip} placeholder={t('frame.source.skipPlaceholder')} onInput={(e) => setSkip(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={saveSkip}
            onKeyDown={(e) => { if (e.key === 'Enter') saveSkip(); }} />
        </label>
      </section>
      {section === 'events' && <ComingUp sourceKey={s.key} now={now} />}
      {section !== 'events' && <section aria-labelledby="src-latest">
        <h2 class="fr-label fr-source__label" id="src-latest">{t('frame.source.latest')}</h2>
        {latest.length ? (
          <ul class="fr-rows">
            {latest.map((i) => {
              const m = readMinutes(i.words);
              return (
                <li key={i.key} class={`fr-rows__row ${i.readAt ? 'is-read' : 'is-unread'}`}>
                  <div class="fr-rows__body">
                    <p class="fr-rows__title"><a href={href(`/${section}/item/${encodeURIComponent(i.key)}`)}>{i.title}</a></p>
                    <p class="fr-rows__meta">{[when(i.publishedAt, now), m ? minutesWords(m) : null, i.readAt ? t('frame.articles.state.read') : null].filter(Boolean).join(' · ')}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p class="fr-hint">{t('frame.source.nothingYet')}</p>}
      </section>}
      {(youtube || paged) && (
        <section class="fr-source__older" aria-labelledby="src-older">
          <p class="fr-hint" id="src-older">{t(youtube ? 'frame.source.olderHelp' : `frame.source.olderPosts.help.${section}`)}</p>
          <div class="fr-toolbar">
            {s.cursor !== END && <button type="button" class="fr-btn" disabled={Boolean(older?.busy)} onClick={loadOlder}>{older?.busy ? t(youtube ? 'frame.source.olderBusy' : 'frame.source.olderPosts.busy') : t(youtube ? 'frame.source.older' : `frame.source.olderPosts.button.${section}`)}</button>}
            {Boolean(older?.said) && <p class="fr-hint" role="status">{older?.said}</p>}
            {s.cursor === END && !older?.said && <p class="fr-hint">{t(youtube ? 'frame.source.olderAll' : 'frame.source.olderPosts.all')}</p>}
          </div>
        </section>
      )}
    </div>
  );
}

/** @type {Record<string, string[]> | null} */
let topicWordsLoaded = null;
const loadTopicWords = async () => (topicWordsLoaded ??= (await import('@core/topic-words.json')).default.words);

/**
 * Category suggestions (0.21): for a source not filed yet, the category its words share most
 * with the sources you filed, learned on this device, and, since December 15, with commons'
 * standard topics of the same name, so a new library gets suggestions too (core/category-suggest.js).
 * @param {{ sourceKey: string, cats: { key: string, parentKey: string | null, name: string }[], file: (key: string) => void }} props
 */
function SuggestedCategory({ sourceKey, cats, file }) {
  const me = /** @type {any} */ (useQuery('source.words', { key: sourceKey }).result.value ?? null);
  const filed = /** @type {any[]} */ (useQuery('categories.filedWords', { key: sourceKey }).result.value ?? []);
  const named = cats.map((c) => ({ key: c.key, plain: c.name, name: c.parentKey ? t('frame.addArticle.sub', { parent: cats.find((x) => x.key === c.parentKey)?.name ?? '', name: c.name }) : c.name }));
  // commons' standard topics (December 15): loaded only here, kept for the session.
  const [topics, setTopics] = useState(/** @type {Record<string, string[]> | null} */ (topicWordsLoaded));
  useEffect(() => { if (!topics) loadTopicWords().then(setTopics, () => setTopics({})); }, []);
  const got = useMemo(() => (me && topics ? suggestCategory(me, filed, named, topics) : null), [me, filed, cats, topics]);
  if (!got) return null;
  return (
    <p class="fr-setrow__help fr-source__suggest">
      {t('frame.source.suggested')}{' '}
      <button type="button" class="fr-chip" onClick={() => file(got.key)}>{t('frame.source.fileUnder', { name: got.name })}</button>
    </p>
  );
}
