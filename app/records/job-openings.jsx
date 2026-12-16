// Jobs > Openings and Searches (December 11, redesigned December 16; docs/modules/jobs.md).
// Openings: the open jobs of the companies you follow, from the public board each publishes
// (Greenhouse, Lever, Ashby, SmartRecruiters or Workable, through the relay, relay/src/jobs.js),
// searched by words, place, remote, how new and company; Track one to add it to Applications.
// Searches: the searches you watch, what's new in each, and the same words searched on the big
// job sites, each opened in a new tab (app/job-sites.js). Pages open in a new tab.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { href, navigate } from '../router.js';
import { Empty, ConfirmButton } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { boardOf, nameOf, matching } from '../jobs-math.js';
import { boardJobs, boardJobId } from '../job-boards.js';
import { searchRemote } from '../remote-jobs.js';
import { openTo } from '../jobs-math.js';
import { permission, allow } from '../notify.js';
import { JOB_SITES, siteSearch } from '../job-sites.js';
import { useWords } from '../words.js';
import '../jobs.css';

/** @typedef {{ key: string, company: string, ats: string, org: string }} Board */
/** @typedef {import('../jobs-math.js').Job} Job */
/** @typedef {import('../job-watch.js').SearchRow} Search */
/** @typedef {{ key: string, JobTitle: string, OrgName: string, Status: string, BoardJob: string | null }} Tracked */

const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
const dayOf = (/** @type {number | null} */ at) => (at ? new Intl.DateTimeFormat(getFormatLocale(), { month: 'short', day: 'numeric', year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).format(new Date(at)) : '');
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
/** When you last looked at Openings on this device, so newer jobs say New. */
const SEEN = 'seymour.jobs.seen';

/** A saved search chosen on Searches, for Openings to start with. */
let startWith = /** @type {Search | null} */ (null);

/** Openings: the open jobs at the companies you follow. @param {{ tracked: Tracked[] }} props */
export function Openings({ tracked }) {
  useWords('jobs');
  const boards = /** @type {Board[] | null} */ (useQuery('jobs.boards').result.value ?? null);
  if (!boards) return <div aria-busy="true" />;
  return (
    <>
      <RemoteFind tracked={tracked} />
      <h2 class="fr-jobs__section">{t('frame.jobs.companiesTitle')}</h2>
      <Find boards={boards} tracked={tracked} />
    </>
  );
}

/** Where you last said you live, for remote jobs open only to some countries. */
const WHERE = 'seymour.jobs.remoteWhere';

/**
 * Remote job boards (Round 2): one search on Remotive, Remote OK, Jobicy, Himalayas and
 * Arbeitnow, merged, narrowed to jobs open to people where you live; Track one to add it.
 * @param {{ tracked: Tracked[] }} props
 */
function RemoteFind({ tracked }) {
  const [q, setQ] = useState('');
  const [where, setWhere] = useState(() => { try { return localStorage.getItem(WHERE) ?? ''; } catch { return ''; } });
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(/** @type {import('../jobs-math.js').RemoteJob[] | null} */ (null));
  const [failed, setFailed] = useState(/** @type {string[]} */ ([]));
  const [shown, setShown] = useState(25);
  const search = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const words = q.trim();
    if (!words) return;
    try { localStorage.setItem(WHERE, where.trim()); } catch { /* private mode */ }
    setBusy(true); setAsked(words); setShown(25);
    const r = await searchRemote(words);
    setFound(r.jobs); setFailed(r.failed); setBusy(false);
  };
  const byJob = new Map(tracked.filter((j) => j.BoardJob).map((j) => [j.BoardJob, j]));
  const open = found ? found.filter((j) => openTo(j, where)) : [];
  return (
    <section class="fr-setcard fr-jobs__remoteboards" aria-labelledby="jobs-remote">
      <h2 class="fr-setcard__title" id="jobs-remote">{t('frame.jobs.remote.title')}</h2>
      <p class="fr-setrow__help">{t('frame.jobs.remote.help')}</p>
      <form class="fr-jobs__filters" role="search" aria-labelledby="jobs-remote" onSubmit={search}>
        <div class="fr-jobs__row">
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.remote.q')}</span>
            <input class="fr-input" type="search" value={q} maxLength={80} placeholder={t('frame.jobs.remote.qPlaceholder')} onInput={(e) => setQ(val(e))} />
          </label>
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.remote.where')}</span>
            <input class="fr-input" type="search" value={where} maxLength={60} placeholder={t('frame.jobs.remote.wherePlaceholder')} onInput={(e) => setWhere(val(e))} />
          </label>
          <button type="submit" class="fr-btn fr-btn--primary fr-jobs__go" disabled={busy || !q.trim()}><Icon name="search" />{t('frame.jobs.remote.go')}</button>
        </div>
      </form>
      {busy && <p class="fr-hint" role="status">{t('frame.jobs.remote.loading')}</p>}
      {!busy && found && (
        <>
          <p class="fr-hint" role="status">{where.trim() ? t('frame.jobs.remote.countWhere', { n: open.length, all: found.length, q: asked, where: where.trim() }) : t('frame.jobs.remote.count', { n: open.length, q: asked })}</p>
          {failed.length > 0 && <p class="fr-hint">{t('frame.jobs.remote.failed', { boards: failed.map((f) => t(`frame.jobs.remote.board.${f}`)).join(', ') })}</p>}
          <ul class="fr-jobs__list">
            {open.slice(0, shown).map((j) => {
              const bj = `remote:${j.source}:${j.id}`;
              return <JobRow key={bj} j={j} boardJob={bj} mine={byJob.get(bj) ?? null} isNew={false} via={{ name: j.via, url: j.viaUrl }} />;
            })}
          </ul>
          {shown < open.length && <button type="button" class="fr-btn" onClick={() => setShown(shown + 25)}>{t('frame.jobs.more', { n: Math.min(25, open.length - shown) })}</button>}
          {open.length === 0 && <p class="fr-hint">{t('frame.jobs.remote.none')}</p>}
        </>
      )}
    </section>
  );
}

/**
 * Searches: each saved search on the job sites, and what's new in the ones you watch; a search
 * typed here opens on any of the sites too.
 * @param {{ searches: Search[] }} props
 */
export function SearchesView({ searches }) {
  useWords('jobs');
  const [perm, setPerm] = useState(permission());
  const [q, setQ] = useState('');
  const [where, setWhere] = useState('');
  const [remote, setRemote] = useState(false);
  return (
    <>
      <form class="fr-setcard fr-jobs__filters" role="search" aria-labelledby="jobs-sites" onSubmit={(e) => e.preventDefault()}>
        <h2 class="fr-setcard__title" id="jobs-sites">{t('frame.jobs.sites.title')}</h2>
        <p class="fr-setrow__help">{t('frame.jobs.sites.help')}</p>
        <div class="fr-jobs__row">
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.q')}</span>
            <input class="fr-input" type="search" value={q} placeholder={t('frame.jobs.qPlaceholder')} onInput={(e) => setQ(val(e))} />
          </label>
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.where')}</span>
            <input class="fr-input" type="search" value={where} disabled={remote} placeholder={t('frame.jobs.wherePlaceholder')} onInput={(e) => setWhere(val(e))} />
          </label>
        </div>
        <label class="fr-check fr-jobs__remote">
          <input type="checkbox" checked={remote} onChange={(e) => setRemote(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          <span>{t('frame.jobs.remoteOnly')}</span>
        </label>
        <SiteLinks q={q} where={where} remote={remote} />
      </form>
      {searches.length === 0 && <Empty title={t('frame.jobs.searchesEmpty.title')} text={t('frame.jobs.searchesEmpty.text')}><a class="fr-btn fr-btn--primary" href={href('/jobs/openings')}>{t('frame.jobs.tab.openings')}</a></Empty>}
      {searches.length > 0 && (
        <div class="fr-setcard fr-jobs__watch">
          {perm === 'default' && (
            <p class="fr-toolbar"><span>{t('frame.jobs.allowText')}</span>
              <button type="button" class="fr-btn fr-btn--primary" onClick={async () => setPerm(await allow())}>{t('frame.jobs.allow')}</button></p>
          )}
          <Searches searches={searches} sites onApply={(s) => { startWith = s; navigate('/jobs/openings'); }} />
        </div>
      )}
    </>
  );
}

/** A search on each job site, as links that open in a new tab. @param {{ q: string, where?: string, remote?: boolean }} props */
function SiteLinks({ q, where, remote }) {
  if (!q.trim()) return <p class="fr-hint">{t('frame.jobs.sites.typeFirst')}</p>;
  return (
    <ul class="fr-jobs__sites" aria-label={t('frame.jobs.sites.list', { q: q.trim() })}>
      {JOB_SITES.map((s) => (
        <li key={s.id}><a class="fr-btn fr-btn--quiet" href={siteSearch(s, { q, where, remote })} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{s.name}</a></li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ Find jobs */

/** @param {{ boards: Board[], tracked: Tracked[] }} props */
function Find({ boards, tracked }) {
  const first = useMemo(() => { const x = startWith ? json(startWith.query, {}) : {}; startWith = null; return x; }, []);
  const [following, setFollowing] = useState(false);
  const [managing, setManaging] = useState(false);
  const [jobs, setJobs] = useState(/** @type {Job[] | null} */ (null));
  const [failed, setFailed] = useState(/** @type {string[]} */ ([]));
  const [q, setQ] = useState(String(first.q ?? ''));
  const [where, setWhere] = useState(String(first.where ?? ''));
  const [remote, setRemote] = useState(!!first.remote);
  const [days, setDays] = useState(0);
  const [board, setBoard] = useState(String(first.board ?? ''));
  const [shown, setShown] = useState(50);
  const [perm, setPerm] = useState(permission());
  const seen = useMemo(() => Number(localStorage.getItem(SEEN)) || 0, []);
  useEffect(() => () => { try { localStorage.setItem(SEEN, String(Date.now())); } catch { /* private mode */ } }, []);
  const ids = boards.map((b) => b.key).join(',');
  useEffect(() => {
    let live = true;
    setJobs(boards.length ? null : []); setFailed([]);
    Promise.all(boards.map((b) => boardJobs(b.ats, b.org)
      .then((r) => (r.jobs ?? []).map((j) => ({ ...j, company: b.company, board: b.key })))
      .catch(() => { if (live) setFailed((f) => [...f, b.company]); return []; })))
      .then((all) => { if (live) setJobs(all.flat().sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0))); });
    return () => { live = false; };
  }, [ids]);
  const byJob = new Map(tracked.filter((j) => j.BoardJob).map((j) => [j.BoardJob, j]));
  const found = jobs ? matching(jobs, { q, where, remote, days, board: board || null }) : [];
  const searches = /** @type {Search[]} */ (useQuery('jobs.searches').result.value ?? []);
  const filtered = !!(q.trim() || where.trim() || remote || board);
  const query = { q: q.trim(), where: where.trim(), remote, board: board || null };
  const saved = searches.find((s) => s.query === JSON.stringify(query));
  const apply = (/** @type {Search} */ s) => { const x = json(s.query, {}); setQ(x.q ?? ''); setWhere(x.where ?? ''); setRemote(!!x.remote); setBoard(x.board ?? ''); setDays(0); setShown(50); };
  const watch = async () => {
    const name = [query.q, query.where, remote ? t('frame.jobs.kind.remote') : '', boards.find((b) => b.key === board)?.company ?? ''].filter(Boolean).join(', ');
    const all = jobs ? matching(jobs, { ...query, days: 0 }) : [];
    const ids = all.map((j) => { const b = boards.find((x) => x.key === j.board); return b ? boardJobId(b, j) : ''; }).filter(Boolean);
    await library.change(store.addJobSearch({ name, query, seen: ids, now: Date.now() }).changes);
    say(t('frame.jobs.watching', { name }));
  };
  const actions = (
    <div class="fr-toolbar">
      <button type="button" class="fr-btn" aria-expanded={following} onClick={() => setFollowing(!following)}><Icon name="plus" />{t('frame.jobs.follow')}</button>
      {boards.length > 0 && <button type="button" class="fr-btn" aria-expanded={managing} onClick={() => setManaging(!managing)}>{t('frame.jobs.companies')}</button>}
    </div>
  );
  if (!boards.length) {
    return (
      <>
        <Empty title={t('frame.jobs.empty.title')} text={t('frame.jobs.empty.text')} />
        <Follow boards={boards} onDone={() => {}} />
      </>
    );
  }
  return (
    <>
      {actions}
      {following && <Follow boards={boards} onDone={() => setFollowing(false)} onCancel={() => setFollowing(false)} />}
      {managing && <Manage boards={boards} />}
      <form class="fr-setcard fr-jobs__filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <div class="fr-jobs__row">
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.q')}</span>
            <input class="fr-input" type="search" value={q} placeholder={t('frame.jobs.qPlaceholder')} onInput={(e) => { setQ(val(e)); setShown(50); }} />
          </label>
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.where')}</span>
            <input class="fr-input" type="search" value={where} placeholder={t('frame.jobs.wherePlaceholder')} onInput={(e) => { setWhere(val(e)); setShown(50); }} />
          </label>
        </div>
        <div class="fr-jobs__row">
          <label class="fr-jobs__field">
            <span class="fr-jobs__label">{t('frame.jobs.posted')}</span>
            <select class="fr-select" value={String(days)} onChange={(e) => setDays(Number(val(e)))}>
              {[0, 1, 7, 30].map((d) => <option key={d} value={String(d)}>{t(`frame.jobs.posted.${d}`)}</option>)}
            </select>
          </label>
          {boards.length > 1 && (
            <label class="fr-jobs__field">
              <span class="fr-jobs__label">{t('frame.jobs.company')}</span>
              <select class="fr-select" value={board} onChange={(e) => setBoard(val(e))}>
                <option value="">{t('frame.jobs.allCompanies')}</option>
                {boards.map((b) => <option key={b.key} value={b.key}>{b.company}</option>)}
              </select>
            </label>
          )}
          <label class="fr-check fr-jobs__remote">
            <input type="checkbox" checked={remote} onChange={(e) => setRemote(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            <span>{t('frame.jobs.remoteOnly')}</span>
          </label>
        </div>
      </form>
      {(filtered || searches.length > 0) && (
        <div class="fr-setcard fr-jobs__watch">
          {filtered && jobs !== null && (saved
            ? <p class="fr-hint">{t('frame.jobs.watchingThis')}</p>
            : <button type="button" class="fr-btn" onClick={watch}><Icon name="bell" />{t('frame.jobs.watch')}</button>)}
          {searches.length > 0 && perm === 'default' && (
            <p class="fr-toolbar"><span>{t('frame.jobs.allowText')}</span>
              <button type="button" class="fr-btn fr-btn--primary" onClick={async () => setPerm(await allow())}>{t('frame.jobs.allow')}</button></p>
          )}
          {searches.length > 0 && <Searches searches={searches} onApply={apply} />}
        </div>
      )}
      {failed.length > 0 && <p class="fr-hint" role="status">{t('frame.jobs.failed', { companies: failed.join(', ') })}</p>}
      {jobs === null ? <p class="fr-hint" role="status">{t('frame.jobs.loading')}</p> : (
        <>
          <p class="fr-hint" role="status">{t('frame.jobs.count', { n: found.length, all: jobs.length })}</p>
          <ul class="fr-jobs__list fr-jobs__list--boards">
            {found.slice(0, shown).map((j) => {
              const b = boards.find((x) => x.key === j.board);
              const bj = b ? `${b.ats}:${b.org}:${j.id}` : '';
              return <JobRow key={bj || j.id} j={j} boardJob={bj} mine={byJob.get(bj) ?? null} isNew={!!seen && (j.posted ?? 0) > seen} />;
            })}
          </ul>
          {shown < found.length && <button type="button" class="fr-btn" onClick={() => setShown(shown + 50)}>{t('frame.jobs.more', { n: Math.min(50, found.length - shown) })}</button>}
          <p class="fr-hint">{t('frame.jobs.credit')}</p>
        </>
      )}
    </>
  );
}

/** Saved searches: apply one, see what's new since you saved it, search it on the job sites, or stop. @param {{ searches: Search[], onApply: (s: Search) => void, sites?: boolean }} props */
function Searches({ searches, onApply, sites = false }) {
  return (
    <section aria-label={t('frame.jobs.searches')}>
      <h2 class="fr-jobs__label">{t('frame.jobs.searches')}</h2>
      <ul class="fr-jobs__searches">
        {searches.map((s) => {
          const hits = /** @type {{ at: number, title: string, company: string | null, url: string }[]} */ (json(s.hits, []));
          return (
            <li key={s.key}>
              <button type="button" class="fr-link" onClick={() => onApply(s)}>{s.name || t('frame.jobs.allJobs')}</button>
              <span class="fr-hint"> {hits.length ? t('frame.jobs.hits', { n: hits.length }) : t('frame.jobs.noHits')}</span>
              {' '}<ConfirmButton class="fr-btn--quiet" label={t('frame.jobs.unwatch')} confirm={t('frame.jobs.unwatchConfirm', { name: s.name })}
                onConfirm={() => library.change(store.removeJobSearch(s.key))} />
              {sites && (() => { const x = json(s.query, {}); return x.q ? <details class="fr-jobs__sitesmore"><summary>{t('frame.jobs.sites.onSites')}</summary><SiteLinks q={String(x.q)} where={String(x.where ?? '')} remote={!!x.remote} /></details> : null; })()}
              {hits.length > 0 && (
                <ul class="fr-jobs__hits">
                  {hits.slice(0, 5).map((h) => <li key={h.url}><a href={h.url} target="_blank" rel="noopener noreferrer">{h.title}</a>{h.company ? `, ${h.company}` : ''} <span class="fr-hint">{dayOf(h.at)}</span></li>)}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * One open job: its page, company, where, remote, team, pay and when; Track it. A job from a
 * remote job board names the board it came from (via), with a link to it.
 * @param {{ j: Job, boardJob: string, mine: Tracked | null, isNew: boolean, via?: { name: string, url: string } }} props
 */
function JobRow({ j, boardJob, mine, isNew, via }) {
  const track = () => {
    const { changes } = store.addJobApplication({ title: j.title, company: j.company ?? null, location: via ? (j.where ? t('frame.jobs.remote.location', { where: j.where }) : t('frame.jobs.kind.remote')) : j.where, url: j.url, pay: j.pay ?? null, boardJob,
      source: via ? 'Job Board' : undefined, arrangement: via && j.kind === 'remote' ? 'Remote' : undefined, now: Date.now() });
    library.change(changes);
    say(t('frame.jobs.tracked', { title: j.title }));
  };
  const bits = [j.company, j.where, j.team, j.type, j.pay].filter(Boolean);
  return (
    <li class="fr-setcard fr-jobs__job">
      <div class="fr-jobs__main">
        <h3 class="fr-jobs__title">
          {j.url ? <a href={j.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{j.title}</a> : j.title}
          {isNew && <span class="fr-chip fr-chip--static fr-jobs__new">{t('frame.jobs.new')}</span>}
          {j.kind && <span class="fr-chip fr-chip--static">{t(`frame.jobs.kind.${j.kind}`)}</span>}
        </h3>
        <p class="fr-setrow__help">{bits.join(' · ')}{j.posted ? ` · ${t('frame.jobs.postedOn', { day: dayOf(j.posted) })}` : ''}
          {via && <>{' · '}<a href={via.url} target="_blank" rel="noopener noreferrer">{t('frame.jobs.remote.via', { board: via.name })}</a></>}</p>
      </div>
      {mine ? <a class="fr-chip fr-chip--static" href={href('/jobs/applications')}>{t(`frame.jobs.stage.${mine.Status}`)}</a>
        : <button type="button" class="fr-btn" onClick={track} aria-label={t('frame.jobs.trackLabel', { title: j.title })}><Icon name="plus" />{t('frame.jobs.track')}</button>}
    </li>
  );
}

/** Following a company: its careers link, checked with its board before it's kept. @param {{ boards: Board[], onDone: () => void, onCancel?: () => void }} props */
function Follow({ boards, onDone, onCancel }) {
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { if (onCancel) input.current?.focus(); }, []);
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const b = boardOf(link);
    if (!b) { setNote(t('frame.jobs.follow.notBoard')); return; }
    if (boards.some((x) => x.ats === b.ats && x.org === b.org)) { setNote(t('frame.jobs.follow.already')); return; }
    setBusy(true); setNote('');
    try {
      const r = await boardJobs(b.ats, b.org);
      const company = r.company || nameOf(b.org);
      library.change(store.addJobBoard({ company, ats: b.ats, org: b.org, now: Date.now() }).changes);
      say(t('frame.jobs.follow.added', { company, n: r.jobs?.length ?? 0 }));
      setLink('');
      onDone();
    } catch (err) {
      setNote(t(/** @type {any} */ (err)?.status === 404 ? 'frame.jobs.follow.notFound' : 'frame.jobs.follow.failed'));
    }
    setBusy(false);
  };
  return (
    <form class="fr-setcard fr-jobs__follow" onSubmit={add} aria-labelledby="jobs-follow">
      <h2 class="fr-setcard__title" id="jobs-follow">{t('frame.jobs.follow.title')}</h2>
      <p class="fr-setrow__help" id="jobs-follow-help">{t('frame.jobs.follow.help')}</p>
      <div class="fr-toolbar">
        <label class="sy-visually-hidden" for="jobs-link">{t('frame.jobs.follow.label')}</label>
        <input id="jobs-link" ref={input} class="fr-input fr-jobs__link" autoComplete="off" value={link} placeholder="job-boards.greenhouse.io/…" aria-describedby="jobs-follow-help"
          onInput={(e) => setLink(val(e))} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy || !link.trim()}>{t('frame.jobs.follow.go')}</button>
        {onCancel && <button type="button" class="fr-btn fr-btn--quiet" onClick={onCancel}>{t('frame.jobs.cancel')}</button>}
      </div>
      {note && <p class="fr-wx__note" role="status">{note}</p>}
    </form>
  );
}

/** The companies you follow: rename or stop following. @param {{ boards: Board[] }} props */
function Manage({ boards }) {
  const [editing, setEditing] = useState(/** @type {string | null} */ (null));
  const [name, setName] = useState('');
  return (
    <section class="fr-setcard" aria-labelledby="jobs-manage">
      <h2 class="fr-setcard__title" id="jobs-manage">{t('frame.jobs.companies')}</h2>
      <ul class="fr-wx__list">
        {boards.map((b) => (
          <li key={b.key} class="fr-setrow">
            {editing === b.key ? (
              <form class="fr-toolbar" onSubmit={(e) => { e.preventDefault(); if (name.trim()) library.change(store.renameJobBoard(b.key, name)); setEditing(null); }}>
                <label class="sy-visually-hidden" for={`jobs-name-${b.key}`}>{t('frame.jobs.renameLabel', { company: b.company })}</label>
                <input id={`jobs-name-${b.key}`} class="fr-input" value={name} maxLength={120} autoFocus onInput={(e) => setName(val(e))} />
                <button type="submit" class="fr-btn fr-btn--primary">{t('frame.jobs.save')}</button>
                <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setEditing(null)}>{t('frame.jobs.cancel')}</button>
              </form>
            ) : (
              <>
                <div class="fr-setrow__text">
                  <span class="fr-setrow__label">{b.company}</span>
                  <p class="fr-setrow__help">{t(`frame.jobs.ats.${b.ats}`, { org: b.org })}</p>
                </div>
                <div class="fr-toolbar">
                  <button type="button" class="fr-btn" onClick={() => { setEditing(b.key); setName(b.company); }}>{t('frame.jobs.rename')}</button>
                  <ConfirmButton label={t('frame.jobs.unfollow')} confirm={t('frame.jobs.unfollowConfirm', { company: b.company })}
                    onConfirm={() => { library.change(store.removeJobBoard(b.key)); say(t('frame.jobs.unfollowed', { company: b.company })); }} />
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
