// The Context panel (R10 step 5; docs/data-model.md, Context; prototype round 3): what
// connects one item to the rest of your library, from facts already in it. People (from
// identities you confirmed, and Maybe by: suggestions to answer), Also in (the same story
// elsewhere), Mentions (links to and from it), the same subject in other sections, and
// Yours (tasks made from it, your notes on it). Beside the item on a wide screen; behind a
// Context button on a narrower one. Nothing comes from outside the library.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { WriteAboutButton } from './WriteAbout.jsx';
import { dayWords, entryTitle, entryPath } from './journal.js';

const wide = typeof matchMedia === 'function' ? matchMedia('(min-width: 1280px)') : null;

/** The panel's data for an item, read again as the library changes. @param {string} key */
function useContext(key) {
  const [c, setC] = useState(/** @type {any} */ (undefined));
  useEffect(() => {
    let alive = true;
    const run = () => library.call('context', { key }).then((r) => { if (alive) setC(r); }).catch(() => { if (alive) setC(null); });
    run();
    let soon = 0;
    const off = library.onChange((tables) => {
      if (['People', 'PersonIdentities', 'Tasks', 'Highlights', 'ItemTags', 'Items', 'JournalEntries', 'JournalLinks'].some((x) => tables.includes(x))) { clearTimeout(soon); soon = window.setTimeout(run, 400); }
    });
    return () => { alive = false; off(); clearTimeout(soon); };
  }, [key]);
  return c;
}

/** One item in the panel. @param {{ x: any, why?: string }} props */
function Row({ x, why }) {
  const section = String(x.section).toLowerCase();
  return (
    <li class="fr-ctx__row">
      <a href={href(`/${section}/item/${encodeURIComponent(x.key)}`)}>
        <span class="fr-ctx__title">{x.title}</span>
        <span class="fr-rows__meta"><Icon name={section} /> {t(`frame.section.${section}`)}{x.publishedAt ? ` · ${when(x.publishedAt, Date.now())}` : ''}{why ? ` · ${why}` : ''}</span>
      </a>
    </li>
  );
}

/** A group with its heading, when it has anything. @param {{ id: string, title: string, children: any, n: number }} props */
function Group({ id, title, children, n }) {
  if (!n) return null;
  return (
    <section class="fr-ctx__group" aria-labelledby={`fr-ctx-${id}`}>
      <h3 class="fr-label" id={`fr-ctx-${id}`}>{title}</h3>
      {children}
    </section>
  );
}

/** The panel's groups. @param {{ c: any, itemKey: string }} props */
function Groups({ c, itemKey }) {
  const answer = async (/** @type {any} */ s, /** @type {'Yes' | 'No'} */ yes) => {
    const r = await store.answerPerson({ personKey: s.key, kind: s.kind, value: s.value, sourceKey: s.sourceKey ?? null, answer: yes, now: Date.now() });
    await library.change(r.changes);
  };
  const why = (/** @type {any} */ x) => (x.why === 'tag' && x.tag ? t('frame.context.tagged', { tag: x.tag }) : x.why === 'parent' ? t('frame.context.sameCategory') : x.why === 'category' ? t('frame.context.sameSub') : '');
  const write = <div class="fr-toolbar fr-ctx__write"><WriteAboutButton item={{ key: itemKey, title: c.title ?? '' }} /></div>;
  if (!c.count) return <><p class="fr-muted fr-ctx__none">{t('frame.context.none')}</p>{write}</>;
  return (
    <>
      <Group id="people" title={t('frame.context.people')} n={c.people.length}>
        {c.people.map((/** @type {any} */ p) => (
          <div key={p.key} class="fr-ctx__person">
            <a class="fr-link" href={href(`/people/${encodeURIComponent(p.key)}`)}><b>{p.name}</b></a>
            <span class="fr-rows__meta">{Object.entries(p.bySection ?? {}).map(([s, n]) => t('frame.context.inSection', { n: Number(n), section: t(`frame.section.${s.toLowerCase()}`) })).join(' · ')}</span>
            {p.items.length > 0 && <ul class="fr-ctx__list">{p.items.map((/** @type {any} */ x) => <Row key={x.key} x={x} />)}</ul>}
          </div>
        ))}
      </Group>
      <Group id="maybe" title={t('frame.context.maybeBy')} n={c.suggested.length}>
        {c.suggested.map((/** @type {any} */ s) => (
          <div key={`${s.key}:${s.kind}`} class="fr-ctx__person">
            <span>{t('frame.context.isIt', { name: s.name })}</span>
            <span class="fr-toolbar">
              <button type="button" class="fr-btn fr-btn--primary" onClick={() => answer(s, 'Yes')}>{t('frame.people.yes')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => answer(s, 'No')}>{t('frame.people.no')}</button>
            </span>
          </div>
        ))}
      </Group>
      <Group id="also" title={t('frame.context.alsoIn')} n={c.alsoIn.length}>
        <ul class="fr-ctx__list">{c.alsoIn.map((/** @type {any} */ x) => <Row key={x.key} x={x} />)}</ul>
      </Group>
      <Group id="mentions" title={t('frame.context.mentions')} n={c.mentions.out.length + c.mentions.in.length}>
        <ul class="fr-ctx__list">
          {c.mentions.out.map((/** @type {any} */ x) => <Row key={`o:${x.key}`} x={x} why={t('frame.context.linksTo')} />)}
          {c.mentions.in.map((/** @type {any} */ x) => <Row key={`i:${x.key}`} x={x} why={t('frame.context.linksHere')} />)}
        </ul>
      </Group>
      <Group id="subject" title={t('frame.context.subject')} n={c.sameSubject.length}>
        <ul class="fr-ctx__list">{c.sameSubject.map((/** @type {any} */ x) => <Row key={x.key} x={x} why={why(x)} />)}</ul>
      </Group>
      <Group id="yours" title={t('frame.context.yours')} n={c.yours.tasks.length + (c.yours.moments ? 1 : 0) + c.yours.journal.length}>
        <ul class="fr-ctx__list">
          {c.yours.journal.map((/** @type {any} */ e) => (
            <li key={e.key} class="fr-ctx__row"><a href={href(entryPath(e.key))}><span class="fr-ctx__title"><Icon name="journal" /> {entryTitle({ title: e.title, excerpt: e.excerpt })}</span><span class="fr-rows__meta">{dayWords(e.date)}{e.status === 'Draft' ? ` · ${t('frame.journal.draft')}` : ''}</span></a></li>
          ))}
          {c.yours.tasks.map((/** @type {any} */ x) => (
            <li key={x.key} class="fr-ctx__row"><a href={href(`/tasks/${encodeURIComponent(x.key)}`)}><span class="fr-ctx__title"><Icon name="tasks" /> {x.title}</span><span class="fr-rows__meta">{t(`frame.tasks.status.${x.status}`)}</span></a></li>
          ))}
          {c.yours.moments > 0 && <li class="fr-ctx__row"><a href={href(`/saved/notes`)}><span class="fr-ctx__title"><Icon name="articles" /> {t('frame.context.notes', { n: c.yours.moments })}</span></a></li>}
        </ul>
      </Group>
      {write}
      <p class="fr-hint fr-ctx__foot">{t('frame.context.from')} <a class="fr-link" href={href('/people')}>{t('frame.people.title')}</a></p>
    </>
  );
}

/** The panel beside an item, or its button and sheet. @param {{ itemKey: string }} props */
export function ContextPanel({ itemKey }) {
  const c = useContext(itemKey);
  const [isWide, setWide] = useState(Boolean(wide?.matches));
  useEffect(() => { const on = () => setWide(Boolean(wide?.matches)); wide?.addEventListener('change', on); return () => wide?.removeEventListener('change', on); }, []);
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  if (c === undefined || c === null) return null;
  if (isWide) {
    return (
      <aside class="fr-ctx" aria-labelledby="fr-ctx-title">
        <h2 class="fr-ctx__head" id="fr-ctx-title">{t('frame.context.title')} {c.count ? <span class="fr-muted fr-num">{c.count}</span> : null}</h2>
        <Groups c={c} itemKey={itemKey} />
      </aside>
    );
  }
  return (
    <>
      <button type="button" class="fr-btn fr-ctx__open" onClick={() => setOpen(true)} aria-haspopup="dialog">{t('frame.context.title')}{c.count ? <span class="fr-badge fr-num">{c.count}</span> : null}</button>
      <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-ctx-sheet" onClose={() => setOpen(false)} onCancel={() => setOpen(false)}>
        <div class="fr-sheet__head">
          <h2 class="fr-sheet__title" id="fr-ctx-sheet">{t('frame.context.title')}</h2>
          <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={() => setOpen(false)}><Icon name="close" /></button>
        </div>
        <div class="fr-sheet__body"><Groups c={c} itemKey={itemKey} /></div>
      </dialog>
    </>
  );
}
