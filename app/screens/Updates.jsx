// Updates (Technology; modules redesign, December 16; prototype "Updates"): the status pages of
// services you rely on and the releases of software you use. Tabs Status (each service's
// latest incident and whether it's still open) and Releases (each project's newest version,
// with what kind it is). Both are feeds in Articles with their own kind, so their notes are in
// your reading, What changed and search too; this screen reads them as states and versions.
// Status pages are checked every 30 minutes while Seymour is open.

import { useState, useEffect } from 'preact/hooks';
import { startAdd, takeStart } from '../start-add.js';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route, href } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { releasesAddress, statusAddresses, cleanName, statusOf, releaseKind, plain, latestText } from '../updates.js';

/**
 * @typedef {{ post: string, title: string, url: string | null, at: number, unread: number, body: string }} Post
 * @typedef {{ key: string, name: string, kind: 'Releases' | 'Status page', website: string | null, address: string, status: string, health: string, checkedAt: number | null, posts: Post[] }} Watched
 */

const TABS = /** @type {const} */ (['status', 'releases']);
const STATUS_MINUTES = 30;
const ORDER = { problem: 0, planned: 1, notice: 2, fine: 3, quiet: 4 };
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
/** "8:20 AM" today, "Dec 10" this year, else "Dec 10, 2025". @param {number} at */
const stamp = (at) => {
  const d = new Date(at), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString(undefined, d.getFullYear() === now.getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
};
const itemHref = (/** @type {string} */ key) => href(`/articles/item/${encodeURIComponent(key)}`);

/** The query's rows, one per post, as one entry per feed. @param {any[]} rows @returns {Watched[]} */
function grouped(rows) {
  /** @type {Map<string, Watched>} */ const by = new Map();
  for (const r of rows) {
    let w = by.get(r.key);
    if (!w) by.set(r.key, (w = { key: r.key, name: r.name, kind: r.kind, website: r.website, address: r.address, status: r.status, health: r.health, checkedAt: r.checkedAt, posts: [] }));
    if (r.post) w.posts.push({ post: r.post, title: r.title, url: r.url, at: r.at, unread: r.unread, body: r.body ?? '' });
  }
  return [...by.values()];
}

/** @param {Watched} w */
const stateOf = (w) => (w.posts[0] ? statusOf(w.posts[0].body, w.posts[0].at) : { state: /** @type {const} */ ('quiet'), word: null });

export function UpdatesScreen() {
  const ready = useWords('updates');
  const rows = /** @type {any[] | null} */ (useQuery('updates.list').result.value ?? null);
  const [adding, setAdding] = useState(/** @type {null | 'Status page' | 'Releases'} */ (null));
  const [typed, setTyped] = useState('');
  const tab = /** @type {typeof TABS[number]} */ (TABS.find((x) => x === route.value.params.tab) ?? 'status');
  // Follow anything (app/start-add.js): a project or a status page typed in Add.
  const asked = startAdd.value;
  useEffect(() => {
    if (!ready || !rows || asked?.module !== 'updates') return;
    const s = takeStart('updates');
    if (s) { setTyped(String(s.values.address ?? '')); setAdding(s.tab === 'releases' ? 'Releases' : 'Status page'); }
  }, [ready, Boolean(rows), asked]);
  if (!ready || !rows) return <div class="fr-screen fr-resume fr-g-technology" />;
  const all = grouped(rows);
  const services = all.filter((w) => w.kind === 'Status page').map((w) => ({ w, s: stateOf(w) }))
    .sort((a, b) => ORDER[a.s.state] - ORDER[b.s.state] || a.w.name.localeCompare(b.w.name));
  const projects = all.filter((w) => w.kind === 'Releases').sort((a, b) => (b.posts[0]?.at ?? 0) - (a.posts[0]?.at ?? 0) || a.name.localeCompare(b.name));
  const problems = services.filter((x) => x.s.state === 'problem');
  const counts = { services: t('frame.updates.nServices', { n: services.length }), projects: t('frame.updates.nProjects', { n: projects.length }) };
  return (
    <div class="fr-screen fr-resume fr-g-technology">
      <ScreenHead title={t('frame.section.updates')}
        sub={all.length ? (problems.length ? t('frame.updates.subProblem', { ...counts, n: problems.length }) : t('frame.updates.sub', counts)) : t('frame.updates.subEmpty')}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(tab === 'releases' ? 'Releases' : 'Status page')}><Icon name="plus" />{t('frame.updates.add')}</button>} />
      <ModuleTabs base="/updates" module="updates" label={t('frame.section.updates')} current={tab}
        tabs={[{ id: 'status', label: t('frame.updates.tab.status'), n: services.length }, { id: 'releases', label: t('frame.updates.tab.releases'), n: projects.length }]} />
      {adding && <WatchForm kind={adding} start={typed} onClose={() => { setAdding(null); setTyped(''); }} />}
      {tab === 'status' && <StatusTab services={services} problems={problems.map((x) => x.w.name)} onAdd={() => setAdding('Status page')} />}
      {tab === 'releases' && <ReleasesTab projects={projects} onAdd={() => setAdding('Releases')} />}
      {all.length > 0 && <p class="fr-recalls__note"><Icon name="lock" />{t('frame.updates.privacy')}</p>}
    </div>
  );
}

/** @param {{ services: { w: Watched, s: ReturnType<typeof stateOf> }[], problems: string[], onAdd: () => void }} props */
function StatusTab({ services, problems, onAdd }) {
  if (!services.length) {
    return (
      <Empty title={t('frame.updates.empty.status.title')} text={t('frame.updates.empty.status.text')}>
        <p class="fr-empty__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={onAdd}><Icon name="server" />{t('frame.updates.add')}</button></p>
      </Empty>
    );
  }
  return (
    <>
      <dl class="fr-stats fr-recalls__stats fr-updates__stats">
        <div class="fr-stat"><dt>{t('frame.updates.stat.services')}</dt><dd class="fr-num">{services.length}</dd></div>
        <div class="fr-stat"><dt>{t('frame.updates.stat.problems')}</dt>
          <dd class={`fr-num ${problems.length ? 'fr-recalls__bad' : ''}`}>{problems.length}{problems.length > 0 && <span class="fr-updates__who">{problems.join(', ')}</span>}</dd></div>
        <div class="fr-stat"><dt>{t('frame.updates.stat.checked')}</dt><dd class="fr-updates__dd">{t('frame.updates.stat.every')}<span class="fr-updates__who">{t('frame.updates.stat.whileOpen')}</span></dd></div>
      </dl>
      <ul class="fr-resume__list">{services.map(({ w, s }) => <ServiceCard key={w.key} w={w} s={s} />)}</ul>
    </>
  );
}

/** @param {{ w: Watched, s: ReturnType<typeof stateOf> }} props */
function ServiceCard({ w, s }) {
  const p = w.posts[0];
  const showText = p && (s.state === 'problem' || s.state === 'planned');
  return (
    <li class={`fr-resume__row fr-recalls__card fr-updates__card fr-updates__card--${s.state}`}>
      <div class="fr-recalls__main">
        <div class="fr-resume__name">
          <Icon name="server" />{w.name}
          <span class={`fr-badge fr-recalls__badge fr-updates__state--${s.state}`}>{t(`frame.updates.state.${s.state}`)}</span>
          {p?.unread ? <span class="fr-badge fr-badge--going fr-recalls__badge">{t('frame.updates.new')}</span> : null}
        </div>
        {p && <div class="fr-resume__meta">{[s.word ? t('frame.updates.latest', { word: s.word, title: p.title }) : p.title, stamp(p.at)].join(' · ')}</div>}
        {showText && <p class="fr-recalls__p">{latestText(p.body)}</p>}
        <Broken w={w} />
        <div class="fr-resume__actions">
          {p && <a class="fr-btn" href={itemHref(p.post)}><Icon name="file" />{t('frame.updates.read')}</a>}
          {w.website && <a class="fr-btn fr-btn--quiet" href={w.website} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{t('frame.updates.statusPage')}</a>}
          <Unwatch w={w} />
        </div>
      </div>
    </li>
  );
}

/** @param {{ projects: Watched[], onAdd: () => void }} props */
function ReleasesTab({ projects, onAdd }) {
  if (!projects.length) {
    return (
      <Empty title={t('frame.updates.empty.releases.title')} text={t('frame.updates.empty.releases.text')}>
        <p class="fr-empty__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={onAdd}><Icon name="box" />{t('frame.updates.add')}</button></p>
      </Empty>
    );
  }
  return <ul class="fr-resume__list">{projects.map((w) => <ProjectCard key={w.key} w={w} />)}</ul>;
}

/** @param {{ w: Watched }} props */
function ProjectCard({ w }) {
  const [p, ...earlier] = w.posts;
  const kind = p ? releaseKind(p.title, p.body) : null;
  const notes = p ? plain(p.body, 240) : '';
  return (
    <li class={`fr-resume__row fr-recalls__card fr-updates__card fr-updates__card--${kind ?? 'quiet'}`}>
      <div class="fr-recalls__main">
        <div class="fr-resume__name">
          <Icon name="box" />{w.name}
          {kind && <span class={`fr-badge fr-recalls__badge fr-updates__kind--${kind}`}>{t(`frame.updates.kind.${kind}`)}</span>}
          {p?.unread ? <span class="fr-badge fr-badge--going fr-recalls__badge">{t('frame.updates.new')}</span> : null}
        </div>
        {p && <div class="fr-resume__meta">{[p.title, stamp(p.at)].join(' · ')}</div>}
        {!p && <div class="fr-resume__meta">{t('frame.updates.noReleases')}</div>}
        {notes && <p class="fr-recalls__p">{notes}</p>}
        {earlier.length > 0 && <div class="fr-resume__meta">{t('frame.updates.earlier', { list: earlier.map((e) => `${e.title} (${stamp(e.at)})`).join(', ') })}</div>}
        <Broken w={w} />
        <div class="fr-resume__actions">
          {p && <a class="fr-btn" href={itemHref(p.post)}><Icon name="file" />{t('frame.updates.read')}</a>}
          {w.website && <a class="fr-btn fr-btn--quiet" href={w.website} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{t('frame.updates.project')}</a>}
          <Unwatch w={w} />
        </div>
      </div>
    </li>
  );
}

/** A feed Seymour couldn't read lately, with the way to its settings. @param {{ w: Watched }} props */
function Broken({ w }) {
  if (w.health !== 'Broken' && w.health !== 'Moved') return null;
  return <p class="fr-recalls__note" role="status"><Icon name="warn" /><span>{t('frame.updates.broken')} <a href={href(`/articles/source/${encodeURIComponent(w.key)}`)}>{t('frame.updates.settings')}</a></span></p>;
}

/** @param {{ w: Watched }} props */
function Unwatch({ w }) {
  return (
    <ConfirmButton icon="trash" class="fr-btn--quiet" label={t('frame.updates.unfollow')} confirm={t('frame.updates.unfollowConfirm')} onConfirm={async () => {
      await library.change(store.unfollow(w.key, Date.now()));
      say(t('frame.updates.unfollowed', { name: w.name }), () => library.change(store.restored({ Feeds: [w.key] })), t('frame.undo'));
    }} />
  );
}

/** Watch a status page or a project's releases: find its feed, and follow it into Articles with its kind. @param {{ kind: 'Status page' | 'Releases', start?: string, onClose: () => void }} props */
function WatchForm({ kind: first, start = '', onClose }) {
  const [kind, setKind] = useState(first);
  const [address, setAddress] = useState(start);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tries = kind === 'Releases' ? [releasesAddress(address)?.url].filter(Boolean) : statusAddresses(address);
  const save = async () => {
    if (!tries.length || busy) return;
    setBusy(true);
    setError('');
    const { find, followFound } = await import('../Add.jsx');
    let reason = 'none';
    for (const url of /** @type {string[]} */ (tries)) {
      const r = await find(url, 'articles').catch(() => ({ error: 'unreachable', found: [] }));
      const f = r.found[0];
      if (!f) { if (r.error === 'unreachable' && reason === 'none') reason = 'unreachable'; continue; }
      if (f.following) {
        setBusy(false);
        setError(t('frame.updates.form.already', { section: t(`frame.section.${f.following.section}`) }));
        return;
      }
      const given = name.trim() || (kind === 'Releases' ? releasesAddress(address)?.name : null) || cleanName(f.feed.title ?? '') || new URL(f.url).hostname;
      const done = await followFound({ ...f, section: 'articles', kind, name: given });
      if (kind === 'Status page') await library.change(store.editSource(done.key, { checkEvery: STATUS_MINUTES }));
      setBusy(false);
      say(t('frame.updates.form.done', { name: given }));
      onClose();
      return;
    }
    setBusy(false);
    setError(t(reason === 'unreachable' ? 'frame.updates.form.unreachable' : 'frame.updates.form.none'));
  };
  return (
    <FormSheet open onClose={onClose} id="fr-updates-watch" title={t('frame.updates.form.title')} onSubmit={save} busy={busy}
      onClear={() => { setAddress(''); setName(''); setError(''); }} submit={busy ? t('frame.updates.form.looking') : t('frame.updates.form.watch')} canSubmit={tries.length > 0 && !busy}>
      <fieldset class="fr-formfield is-wide fr-updates__what">
        <legend class="fr-label">{t('frame.updates.form.what')}</legend>
        {/** @type {const} */ (['Status page', 'Releases']).map((k) => (
          <label key={k} class="fr-check">
            <input type="radio" name="fr-updates-kind" checked={kind === k} onChange={() => { setKind(k); setError(''); }} />
            <span>{t(k === 'Releases' ? 'frame.updates.form.releases' : 'frame.updates.form.status')}</span>
          </label>
        ))}
      </fieldset>
      <Field wide label={t(kind === 'Releases' ? 'frame.updates.form.releasesAddress' : 'frame.updates.form.statusAddress')} hint={t(kind === 'Releases' ? 'frame.updates.form.releasesHint' : 'frame.updates.form.statusHint')}>
        <input class="fr-input" type="text" inputMode="url" autoComplete="off" spellcheck={false} value={address} placeholder={kind === 'Releases' ? 'nodejs/node' : 'status.example.com'}
          onInput={(e) => { setAddress(val(e)); setError(''); }} />
      </Field>
      <Field wide label={t('frame.updates.form.name')} hint={t('frame.updates.form.nameHint')}>
        <input class="fr-input" type="text" autoComplete="off" value={name} maxLength={80} onInput={(e) => setName(val(e))} />
      </Field>
      {error && <p class="fr-hint fr-updates__error" role="alert">{error}</p>}
    </FormSheet>
  );
}
