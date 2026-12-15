// What changed (modules redesign, December 15; design round 1, screen 2): everything every
// module noticed, newest first, in one list: what your watches found, prices at a new low,
// job applications that moved, and new posts by section. Chips narrow it to one module
// group; Mark all seen starts it afresh on every device (app/changed.js).

import { useState } from 'preact/hooks';
import { t, num, getFormatLocale } from '@core/catalog.js';
import { when, formatDate } from '@core/time.js';
import { useQuery } from '../library.js';
import { href } from '../router.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { GROUPS, moduleOfSection } from '../modules/registry.js';
import { changedSince, useChanged, markSeen } from '../changed.js';
import { money } from '../product-price.js';
import { useWords } from '../words.js';
import '../modules.css';

/**
 * One thing that changed, whatever module noticed it.
 * @typedef {{ key: string, at: number, group: string, icon: string, module: string, title: string, meta: string, to: string, open: string }} Change
 */

/** What a watch of each kind belongs to: its group, icon and module name. */
const KIND = /** @type {Record<string, { group: string, icon: string, module: string }>} */ ({
  Weather: { group: 'local', icon: 'weather', module: 'frame.section.weather' },
  Words: { group: 'news', icon: 'bell', module: 'frame.screen.watches' },
  Recall: { group: 'government', icon: 'warn', module: 'frame.mod.recalls.name' },
  Status: { group: 'technology', icon: 'bell', module: 'frame.mod.releases.name' },
  Schedule: { group: 'planning', icon: 'events', module: 'frame.section.events' },
});

/** Everything since `since`, as one list, newest first. @param {number} since */
export function useChanges(since) {
  const { hits, prices, jobs } = useChanged(since);
  const posts = /** @type {{ section: string, n: number, at: number }[]} */ (useQuery('changed.posts', { since }).result.value ?? []);
  /** @type {Change[]} */
  const all = [
    ...hits.map((h) => {
      const k = KIND[h.kind] ?? KIND.Words;
      return { key: `hit:${h.key}`, at: h.at, group: k.group, icon: k.icon, module: t(k.module), title: h.title, meta: t('frame.mod.changed.watch', { name: h.watch }), to: h.path ?? '', open: t('frame.mod.open') };
    }),
    ...prices.map((p) => ({
      key: `price:${p.key}`, at: p.at, group: 'finances', icon: 'products', module: t('frame.section.products'),
      title: t('frame.mod.changed.price', { title: p.title, price: money(p.price, p.currency, getFormatLocale()) }),
      meta: [p.store, p.target != null && p.price <= p.target ? t('frame.mod.changed.under') : ''].filter(Boolean).join(' · '), to: '/products', open: t('frame.mod.open'),
    })),
    ...jobs.map((j) => ({
      key: `job:${j.key}`, at: j.at, group: 'career', icon: 'jobs', module: t('frame.section.jobs'),
      title: t('frame.mod.changed.job', { title: j.title, company: j.company || '…', stage: t(`frame.jobs.stage.${j.stage}`) }), meta: '', to: `/jobs/${j.key}`, open: t('frame.mod.open'),
    })),
    ...posts.map((p) => ({
      key: `posts:${p.section}`, at: p.at, group: moduleOfSection(p.section)?.group ?? 'news', icon: p.section, module: t(`frame.section.${p.section}`),
      title: t('frame.mod.changed.posts', { n: p.n, section: t(`frame.section.${p.section}`) }), meta: '', to: `/${p.section}`, open: t('frame.mod.open'),
    })),
  ];
  return all.sort((a, b) => b.at - a.at);
}

/** A change's link: Seymour's own screens in place, anything else in a new tab. @param {{ c: Change, class?: string, children: any }} props */
function ChangeLink({ c, class: cls = '', children }) {
  if (!c.to) return <span class={cls}>{children}</span>;
  return c.to.startsWith('/') ? <a class={cls} href={href(c.to)}>{children}</a> : <a class={cls} href={c.to} target="_blank" rel="noopener noreferrer">{children}</a>;
}

/** One row of What changed, also on Today's card. @param {{ c: Change }} props */
export function ChangeRow({ c }) {
  return (
    <li class="fr-change">
      <span class={`fr-modbox fr-g-${c.group}`} aria-hidden="true"><Icon name={c.icon} /></span>
      <div class="fr-change__body">
        <ChangeLink c={c} class="fr-change__title">{c.title}</ChangeLink>
        <p class="fr-change__meta">{[c.module, c.meta].filter(Boolean).join(' · ')}</p>
      </div>
      <time class="fr-change__when" dateTime={new Date(c.at).toISOString()}>{when(c.at)}</time>
    </li>
  );
}

/** The day a change is under: Today, Yesterday or its date. @param {number} at */
function dayLabel(at) {
  const d = new Date(at);
  const today = new Date();
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  return days === 0 ? t('frame.section.home') : days === 1 ? t('frame.mod.changed.day') : formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, d);
}

export function ChangedScreen() {
  const ready = useWords('modules', 'jobs');
  const [since] = useState(() => changedSince());
  const [group, setGroup] = useState(/** @type {string | null} */ (null));
  const all = useChanges(since);
  if (!ready) return <div class="fr-screen fr-changed" aria-busy="true" />;
  const shown = group ? all.filter((c) => c.group === group) : all;
  const groups = GROUPS.map((g) => ({ g, n: all.filter((c) => c.group === g).length })).filter((x) => x.n);
  const seen = () => { markSeen(); say(t('frame.mod.changed.seenDone')); };
  /** @type {{ day: string, list: Change[] }[]} */ const days = [];
  for (const c of shown) {
    const day = dayLabel(c.at);
    if (days.at(-1)?.day !== day) days.push({ day, list: [] });
    /** @type {{ list: Change[] }} */ (days.at(-1)).list.push(c);
  }
  return (
    <div class="fr-screen fr-changed">
      <ScreenHead title={t('frame.screen.changed')} sub={t('frame.mod.changed.sub')}
        actions={<>
          {all.length > 0 && <button type="button" class="fr-btn" onClick={seen}><Icon name="check" />{t('frame.mod.changed.seen')}</button>}
          <a class="fr-btn fr-btn--quiet" href={href('/watches')}><Icon name="bell" />{t('frame.screen.watches')}</a>
        </>} />
      {groups.length > 1 && (
        <div class="fr-chips" role="group" aria-label={t('frame.mod.filter')}>
          <button type="button" class={`fr-chip ${group ? '' : 'is-on'}`} aria-pressed={!group} onClick={() => setGroup(null)}>{t('frame.mod.changed.title')} {num(all.length)}</button>
          {groups.map(({ g, n }) => (
            <button key={g} type="button" class={`fr-chip ${group === g ? 'is-on' : ''}`} aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>{t(`frame.group.${g}`)} {num(n)}</button>
          ))}
        </div>
      )}
      {!all.length && (
        <Empty title={t('frame.mod.changed.empty')} text={t('frame.mod.changed.emptyText')}>
          <a class="fr-btn fr-btn--primary" href={href('/watches')}>{t('frame.mod.changed.addWatch')}</a>
        </Empty>
      )}
      {days.map((d) => (
        <section key={d.day} class="fr-changed__day" aria-label={d.day}>
          <h2 class="fr-label">{d.day}</h2>
          <ul class="fr-changes">{d.list.map((c) => <ChangeRow key={c.key} c={c} />)}</ul>
        </section>
      ))}
    </div>
  );
}

/** What changed on Today: the newest few, and the way to the rest (design round 1, screen 1). */
export function ChangedCard() {
  const ready = useWords('modules', 'jobs');
  const [since] = useState(() => changedSince());
  const all = useChanges(since);
  if (!ready) return null;
  return (
    <section class="fr-setcard fr-changed-card" aria-labelledby="fr-changed-card">
      <h2 class="fr-setcard__title" id="fr-changed-card">
        <Icon name="changed" /> <a href={href('/changed')}>{t('frame.mod.changed.title')}</a>
        {all.length > 0 && <span class="fr-chip fr-chip--static">{num(all.length)}</span>}
      </h2>
      {all.length ? <ul class="fr-changes">{all.slice(0, 4).map((c) => <ChangeRow key={c.key} c={c} />)}</ul> : <p class="fr-hint">{t('frame.mod.changed.nothing')}</p>}
      {all.length > 4 && <p><a class="fr-btn fr-btn--quiet" href={href('/changed')}>{t('frame.mod.changed.all', { n: all.length })}</a></p>}
    </section>
  );
}
