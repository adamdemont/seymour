// Jobs (December 11; docs/modules/jobs.md): a section you turn on. Find jobs: the open jobs
// of the companies you follow, from the public board each publishes (Greenhouse, Lever or
// Ashby, through the relay, relay/src/jobs.js), searched by words, place, remote, how new and
// company. My applications: the jobs you track (from a board or typed in) and where each
// stands, with your next step, notes and its history; export as CSV. Synced tables
// JobBoards and JobApplications. Pages open in a new tab.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { route, navigate, href } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { download } from '../reading.js';
import { boardOf, nameOf, matching, csvOf, STAGES, ACTIVE, isStage } from '../jobs-math.js';
import { boardJobs, boardJobId } from '../job-boards.js';
import { permission, allow } from '../notify.js';
import '../jobs.css';

/** @typedef {{ key: string, company: string, ats: string, org: string }} Board */
/** @typedef {import('../jobs-math.js').Job} Job */
/** @typedef {import('../job-watch.js').SearchRow} Search */
/** @typedef {{ key: string, title: string, company: string | null, location: string | null, url: string | null, pay: string | null, boardJob: string | null, stage: string,
 *   stageAt: number | null, appliedAt: number | null, history: string | null, nextStep: string | null, nextAt: number | null, contact: string | null, notes: string | null, createdAt: number, statuses: string | null, statusRows: number }} Tracked */

const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
const dayOf = (/** @type {number | null} */ at) => (at ? new Intl.DateTimeFormat(getFormatLocale(), { month: 'short', day: 'numeric', year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).format(new Date(at)) : '');
const inputDay = (/** @type {number | null} */ at) => { if (!at) return ''; const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fromInputDay = (/** @type {string} */ s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 9).getTime() : null; };
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
/** When you last looked at Find jobs on this device, so newer jobs say New. */
const SEEN = 'seymour.jobs.seen';

export function JobsScreen() {
  const ready = useWords('jobs');
  const boards = /** @type {Board[] | null} */ (useQuery('jobs.boards').result.value ?? null);
  const tracked = /** @type {Tracked[] | null} */ (useQuery('jobs.tracked').result.value ?? null);
  if (!ready || boards === null || tracked === null) return <div class="fr-screen fr-jobs" />;
  const id = route.value.params.id ?? '';
  const tab = id === 'tracker' || tracked.some((j) => j.key === id) ? 'applications' : id === 'organizations' || id === 'searches' ? id : 'openings';
  const active = tracked.filter((j) => ACTIVE.includes(j.stage)).length;
  return (
    <div class="fr-screen fr-jobs">
      <ScreenHead title={t('frame.section.jobs')} sub={t('frame.jobs.sub')} />
      <ModuleTabs base="/jobs" module="jobs" label={t('frame.section.jobs')} current={tab}
        tabs={[{ id: 'applications', label: t('frame.jobs.tab.applications'), n: active, to: '/jobs/tracker' }, { id: 'openings', label: t('frame.jobs.tab.openings'), to: '/jobs' },
          { id: 'organizations', label: t('frame.jobs.tab.organizations'), n: boards.length, to: '/jobs/organizations' }, { id: 'searches', label: t('frame.jobs.tab.searches'), to: '/jobs/searches' }]} />
      {tab === 'openings' ? <Find boards={boards} tracked={tracked} />
        : tab === 'organizations' ? <Organizations boards={boards} />
        : tab === 'searches' ? <SearchesTab />
        : <Tracker tracked={tracked} open={id !== 'tracker' ? id : null} />}
    </div>
  );
}

/** A saved search chosen on Searches, for Openings to start with. */
let startWith = /** @type {Search | null} */ (null);

/** Organizations: the companies whose job boards you follow, renamed or unfollowed; follow another. @param {{ boards: Board[] }} props */
function Organizations({ boards }) {
  const [following, setFollowing] = useState(false);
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
      <div class="fr-toolbar">
        <button type="button" class="fr-btn" aria-expanded={following} onClick={() => setFollowing(!following)}><Icon name="plus" />{t('frame.jobs.follow')}</button>
      </div>
      {following && <Follow boards={boards} onDone={() => setFollowing(false)} onCancel={() => setFollowing(false)} />}
      <Manage boards={boards} />
    </>
  );
}

/** Searches: the ones you watch, what's new in each, and notices. @returns {import('preact').JSX.Element} */
function SearchesTab() {
  const searches = /** @type {Search[] | undefined} */ (useQuery('jobs.searches').result.value);
  const [perm, setPerm] = useState(permission());
  if (!searches) return <div aria-busy="true" />;
  if (!searches.length) return <Empty title={t('frame.jobs.searchesEmpty.title')} text={t('frame.jobs.searchesEmpty.text')}><a class="fr-btn fr-btn--primary" href={href('/jobs')}>{t('frame.jobs.tab.openings')}</a></Empty>;
  return (
    <div class="fr-setcard fr-jobs__watch">
      {perm === 'default' && (
        <p class="fr-toolbar"><span>{t('frame.jobs.allowText')}</span>
          <button type="button" class="fr-btn fr-btn--primary" onClick={async () => setPerm(await allow())}>{t('frame.jobs.allow')}</button></p>
      )}
      <Searches searches={searches} onApply={(s) => { startWith = s; navigate('/jobs'); }} />
    </div>
  );
}

/* ------------------------------------------------------------------ Find jobs */

/** @param {{ boards: Board[], tracked: Tracked[] }} props */
function Find({ boards, tracked }) {
  const first = useMemo(() => { const x = startWith ? json(startWith.query, {}) : {}; startWith = null; return x; }, []);
  const [following, setFollowing] = useState(false);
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
  const byJob = new Map(tracked.filter((j) => j.boardJob).map((j) => [j.boardJob, j]));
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
      {boards.length > 0 && <a class="fr-btn" href={href('/jobs/organizations')}>{t('frame.jobs.manage')}</a>}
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
          <ul class="fr-jobs__list">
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

/** Saved searches: apply one, see what's new since you saved it, or stop. @param {{ searches: Search[], onApply: (s: Search) => void }} props */
function Searches({ searches, onApply }) {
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

/** One open job: its page, company, where, remote, team, pay and when; Track it. @param {{ j: Job, boardJob: string, mine: Tracked | null, isNew: boolean }} props */
function JobRow({ j, boardJob, mine, isNew }) {
  const track = () => {
    const { changes } = store.addJobApplication({ title: j.title, company: j.company ?? null, location: j.where, url: j.url, pay: j.pay, boardJob, now: Date.now() });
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
        <p class="fr-setrow__help">{bits.join(' · ')}{j.posted ? ` · ${t('frame.jobs.postedOn', { day: dayOf(j.posted) })}` : ''}</p>
      </div>
      {mine ? <a class="fr-chip fr-chip--static" href={href(`/jobs/${mine.key}`)}>{t(`frame.jobs.stage.${mine.stage}`)}</a>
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

/* ------------------------------------------------------------------ My applications */

/** @param {{ tracked: Tracked[], open: string | null }} props */
function Tracker({ tracked, open }) {
  const [adding, setAdding] = useState(false);
  const [stage, setStage] = useState('active');
  const counts = Object.fromEntries(STAGES.map((s) => [s, tracked.filter((j) => j.stage === s).length]));
  const active = tracked.filter((j) => ACTIVE.includes(j.stage));
  const list = stage === 'all' ? tracked : stage === 'active' ? active : tracked.filter((j) => j.stage === stage);
  const now = Date.now();
  const next = active.filter((j) => j.nextAt).sort((a, b) => (a.nextAt ?? 0) - (b.nextAt ?? 0)).slice(0, 5);
  const exportCsv = () => {
    const header = ['job', 'company', 'location', 'stage', 'since', 'applied', 'next', 'nextOn', 'pay', 'contact', 'notes', 'link'].map((k) => t(`frame.jobs.csv.${k}`));
    download(`seymour-jobs-${inputDay(now)}.csv`, csvOf(tracked, header), 'text/csv');
  };
  return (
    <>
      <div class="fr-toolbar">
        <button type="button" class="fr-btn" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.jobs.add')}</button>
        {tracked.length > 0 && <button type="button" class="fr-btn" onClick={exportCsv}>{t('frame.jobs.export')}</button>}
      </div>
      {adding && <AddJob onDone={() => setAdding(false)} />}
      {!tracked.length && !adding && (
        <Empty title={t('frame.jobs.none.title')} text={t('frame.jobs.none.text')}>
          <a class="fr-btn fr-btn--primary" href={href('/jobs')}>{t('frame.jobs.find')}</a>{' '}
          <button type="button" class="fr-btn" onClick={() => setAdding(true)}>{t('frame.jobs.add')}</button>
        </Empty>
      )}
      {next.length > 0 && (
        <section class="fr-setcard fr-jobs__next" aria-labelledby="jobs-next">
          <h2 class="fr-setcard__title" id="jobs-next">{t('frame.jobs.comingUp')}</h2>
          <ul>
            {next.map((j) => (
              <li key={j.key} class={(j.nextAt ?? 0) < now - 86_400_000 ? 'is-late' : ''}>
                <strong>{dayOf(j.nextAt)}</strong> {j.nextStep || t('frame.jobs.nextStep')} · <a href={href(`/jobs/${j.key}`)}>{j.title}{j.company ? `, ${j.company}` : ''}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tracked.length > 0 && (
        <nav class="fr-toolbar fr-chips fr-jobs__stages" aria-label={t('frame.jobs.stages')}>
          {['active', 'all', ...STAGES].filter((s) => s === 'active' || s === 'all' || counts[s]).map((s) => (
            <button key={s} type="button" class={`fr-chip ${stage === s ? 'is-on' : ''}`} aria-pressed={stage === s} onClick={() => setStage(s)}>
              {t(s === 'active' || s === 'all' ? `frame.jobs.show.${s}` : `frame.jobs.stage.${s}`)} <span class="fr-jobs__count">{s === 'all' ? tracked.length : s === 'active' ? active.length : counts[s]}</span>
            </button>
          ))}
        </nav>
      )}
      {!list.length && tracked.length > 0 && <p class="fr-hint">{t('frame.jobs.noneHere')}</p>}
      <ul class="fr-jobs__list">
        {list.map((j) => <TrackedCard key={j.key} j={j} open={open === j.key} />)}
      </ul>
    </>
  );
}

/** One job you're tracking: its stage, next step, contact, notes and history. @param {{ j: Tracked, open: boolean }} props */
function TrackedCard({ j, open }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState(j.nextStep ?? '');
  const [stepDay, setStepDay] = useState(inputDay(j.nextAt));
  const [contact, setContact] = useState(j.contact ?? '');
  const [notes, setNotes] = useState(j.notes ?? '');
  useEffect(() => { if (open && ref.current) { ref.current.open = true; ref.current.scrollIntoView({ block: 'start' }); } }, [open]);
  const shown = /** @type {{ stage: string, at: number }[]} */ (json(j.statuses, []));
  const move = (/** @type {string} */ s) => {
    if (!isStage(s) || s === j.stage) return;
    library.change(store.jobStage(j.key, { appliedAt: j.appliedAt }, s, Date.now()));
    say(t('frame.jobs.moved', { title: j.title, stage: t(`frame.jobs.stage.${s}`) }));
  };
  const late = j.nextAt && ACTIVE.includes(j.stage) && j.nextAt < Date.now() - 86_400_000;
  return (
    <li class={`fr-setcard fr-jobs__mine fr-jobs__mine--${j.stage.toLowerCase()}`} id={`job-${j.key}`}>
      <div class="fr-jobs__job">
        <div class="fr-jobs__main">
          <h3 class="fr-jobs__title">{j.url ? <a href={j.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{j.title}</a> : j.title}</h3>
          <p class="fr-setrow__help">
            {[j.company, j.location, j.pay].filter(Boolean).join(' · ')}
            {j.appliedAt ? ` · ${t('frame.jobs.appliedOn', { day: dayOf(j.appliedAt) })}` : ''}
          </p>
          {j.nextStep || j.nextAt ? <p class={`fr-jobs__nextline ${late ? 'is-late' : ''}`}>{t('frame.jobs.nextLine', { step: j.nextStep || t('frame.jobs.nextStep'), day: dayOf(j.nextAt) || '—' })}</p> : null}
        </div>
        <label class="fr-jobs__stage">
          <span class="sy-visually-hidden">{t('frame.jobs.stageLabel', { title: j.title })}</span>
          <select class="fr-select" value={j.stage} onChange={(e) => move(val(e))}>
            {STAGES.map((s) => <option key={s} value={s}>{t(`frame.jobs.stage.${s}`)}</option>)}
          </select>
        </label>
      </div>
      <details ref={ref} class="fr-jobs__more">
        <summary>{t('frame.jobs.details')}</summary>
        <form class="fr-jobs__form" onSubmit={(e) => {
          e.preventDefault();
          library.change([...store.jobNext(j.key, step, fromInputDay(stepDay)), ...store.jobNotes(j.key, contact, notes)]);
          say(t('frame.jobs.savedNotes'));
        }}>
          <div class="fr-jobs__row">
            <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.nextStep')}</span>
              <input class="fr-input" value={step} maxLength={300} placeholder={t('frame.jobs.nextPlaceholder')} onInput={(e) => setStep(val(e))} /></label>
            <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.nextOn')}</span>
              <input class="fr-input" type="date" value={stepDay} onInput={(e) => setStepDay(val(e))} /></label>
          </div>
          <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.contact')}</span>
            <input class="fr-input" value={contact} maxLength={300} placeholder={t('frame.jobs.contactPlaceholder')} onInput={(e) => setContact(val(e))} /></label>
          <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.notes')}</span>
            <textarea class="fr-input" rows={3} value={notes} onInput={(e) => setNotes(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} /></label>
          <div class="fr-toolbar">
            <button type="submit" class="fr-btn fr-btn--primary">{t('frame.jobs.save')}</button>
            <button type="button" class="fr-btn" aria-expanded={editing} onClick={() => setEditing(!editing)}>{t('frame.jobs.edit')}</button>
            <ConfirmButton label={t('frame.jobs.remove')} confirm={t('frame.jobs.removeConfirm', { title: j.title })}
              onConfirm={() => { library.change(store.removeJobApplication(j.key)); say(t('frame.jobs.removed', { title: j.title })); if (route.value.params.id === j.key) navigate('/jobs/tracker'); }} />
          </div>
        </form>
        {editing && <AddJob was={j} onDone={() => setEditing(false)} />}
        {shown.length > 0 && (
          <ol class="fr-jobs__history" aria-label={t('frame.jobs.history')}>
            {shown.map((h, i) => <li key={i}>{t('frame.jobs.historyLine', { stage: t(`frame.jobs.stage.${isStage(h.stage) ? h.stage : 'Saved'}`), day: dayOf(h.at) })}</li>)}
          </ol>
        )}
      </details>
    </li>
  );
}

/** A job typed in (found anywhere), or a tracked job's details changed. @param {{ was?: Tracked, onDone: () => void }} props */
function AddJob({ was, onDone }) {
  const [f, setF] = useState({ title: was?.title ?? '', company: was?.company ?? '', location: was?.location ?? '', url: was?.url ?? '', pay: was?.pay ?? '', stage: 'Saved' });
  const set = (/** @type {string} */ k) => (/** @type {Event} */ e) => setF({ ...f, [k]: val(e) });
  const save = (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    const url = /^https?:\/\//i.test(f.url.trim()) ? f.url.trim() : f.url.trim() ? `https://${f.url.trim()}` : null;
    if (was) {
      library.change(store.editJobApplication(was.key, { ...f, url }));
      say(t('frame.jobs.savedNotes'));
    } else {
      const { key, changes } = store.addJobApplication({ ...f, url, stage: isStage(f.stage) ? f.stage : 'Saved', now: Date.now() });
      library.change(changes);
      say(t('frame.jobs.tracked', { title: f.title.trim() }));
      navigate(`/jobs/${key}`);
    }
    onDone();
  };
  const id = was ? `jobs-edit-${was.key}` : 'jobs-add';
  return (
    <form class={was ? 'fr-jobs__form' : 'fr-setcard fr-jobs__form'} onSubmit={save} aria-labelledby={id}>
      <h2 class="fr-setcard__title" id={id}>{t(was ? 'frame.jobs.editTitle' : 'frame.jobs.addTitle')}</h2>
      <div class="fr-jobs__row">
        <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.f.title')}</span>
          <input class="fr-input" value={f.title} maxLength={200} required autoFocus={!was} onInput={set('title')} /></label>
        <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.f.company')}</span>
          <input class="fr-input" value={f.company} maxLength={120} onInput={set('company')} /></label>
      </div>
      <div class="fr-jobs__row">
        <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.f.location')}</span>
          <input class="fr-input" value={f.location} maxLength={200} onInput={set('location')} /></label>
        <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.f.pay')}</span>
          <input class="fr-input" value={f.pay} maxLength={120} onInput={set('pay')} /></label>
      </div>
      <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.f.url')}</span>
        <input class="fr-input" type="url" inputMode="url" value={f.url} maxLength={2000} placeholder="https://" onInput={set('url')} /></label>
      {!was && (
        <label class="fr-jobs__field"><span class="fr-jobs__label">{t('frame.jobs.f.stage')}</span>
          <select class="fr-select" value={f.stage} onChange={set('stage')}>{STAGES.map((s) => <option key={s} value={s}>{t(`frame.jobs.stage.${s}`)}</option>)}</select></label>
      )}
      <div class="fr-toolbar">
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!f.title.trim()}>{t(was ? 'frame.jobs.save' : 'frame.jobs.addGo')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={onDone}>{t('frame.jobs.cancel')}</button>
      </div>
    </form>
  );
}
