// People (R10 step 5; modules/core.md, People; prototype round 3): one person across
// sites, shows, forums, networks and channels. Seymour asks "Same person?" when a name
// turns up in two places; nothing is linked until you say yes. A person's page has where
// they appear and what of theirs is in your library; Follow brings their new work to Home.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { PersonDates } from '../PersonDates.jsx';

/** A person's initials, for their mark. @param {string} name */
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
/** A steady color for a name. @param {string} name */
const hue = (name) => [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
/** @param {{ name: string, big?: boolean }} props */
export function Avatar({ name, big = false }) {
  return <span class={`fr-avatar ${big ? 'fr-avatar--big' : ''}`} style={{ background: `hsl(${hue(name)} 45% 35%)` }} aria-hidden="true">{initials(name)}</span>;
}

/** Where a name turns up, in words. @param {{ kind: string, sourceName?: string | null }} x */
export const placeWords = (x) => (x.sourceName ? t(`frame.people.kind.${x.kind}At`, { where: x.sourceName }) : t(`frame.people.kind.${x.kind}`));

/** Follow or Following. @param {{ p: any }} props */
export function FollowPerson({ p }) {
  const on = Boolean(p.followedAt);
  return (
    <button type="button" class={`fr-btn ${on ? '' : 'fr-btn--primary'}`} aria-pressed={on} onClick={() => library.change(store.followPerson(p.key, on ? null : Date.now()))}>
      {on ? <><Icon name="check" />{t('frame.people.following')}</> : t('frame.people.follow')}
    </button>
  );
}

/** Same person? About a person you have, or about a name in two places. */
function Questions() {
  const asks = /** @type {any[]} */ (useQuery('people.questions').result.value ?? []);
  const names = /** @type {any[]} */ (useQuery('people.candidates').result.value ?? []);
  const answer = async (/** @type {any} */ q, /** @type {'Yes' | 'No'} */ yes) => {
    const r = await store.answerPerson({ personKey: q.personKey, kind: q.kind, value: q.value, sourceKey: q.sourceKey ?? null, answer: yes, now: Date.now() });
    await library.change(r.changes);
  };
  const decide = async (/** @type {any} */ c, /** @type {'Yes' | 'No'} */ yes) => {
    const seen = /** @type {any[]} */ (JSON.parse(c.seen ?? '[]'));
    const now = Date.now();
    /** @type {any[]} */ const changes = [];
    let personKey = /** @type {string | null} */ (null);
    for (const x of seen) {
      const r = await store.answerPerson({ personKey: personKey ?? undefined, newPersonName: personKey ? undefined : c.name, kind: x.kind, value: c.value, sourceKey: x.sourceKey ?? null, answer: yes, now });
      if (yes === 'Yes') personKey = r.personKey;
      changes.push(...r.changes);
    }
    await library.change(changes);
    if (yes === 'Yes') say(t('frame.people.linked', { name: c.name }));
  };
  if (!asks.length && !names.length) return null;
  return (
    <section class="fr-setcard fr-people__asks" aria-labelledby="fr-people-asks">
      <h2 class="fr-label" id="fr-people-asks">{t('frame.people.same')} <span class="fr-muted">{asks.length + names.length}</span></h2>
      <ul class="fr-rows">
        {names.map((c) => {
          const seen = /** @type {any[]} */ (JSON.parse(c.seen ?? '[]'));
          return (
            <li key={`n:${c.value}`} class="fr-rows__row fr-people__ask">
              <Avatar name={c.name} />
              <span class="fr-saved-row__body">
                <span class="fr-saved-row__title">{t('frame.people.oneOrTwo', { name: c.name })}</span>
                <span class="fr-rows__meta">{seen.map(placeWords).join(' · ')}</span>
              </span>
              <button type="button" class="fr-btn fr-btn--primary" onClick={() => decide(c, 'Yes')}>{t('frame.people.yesSame')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => decide(c, 'No')}>{t('frame.people.notSame')}</button>
            </li>
          );
        })}
        {asks.map((q) => (
          <li key={`a:${q.personKey}:${q.kind}:${q.value}:${q.sourceKey ?? ''}`} class="fr-rows__row fr-people__ask">
            <Avatar name={q.name} />
            <span class="fr-saved-row__body">
              <span class="fr-saved-row__title">{t('frame.people.isThem', { name: q.name })}</span>
              <span class="fr-rows__meta">{placeWords(q)}</span>
            </span>
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => answer(q, 'Yes')}>{t('frame.people.yes')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => answer(q, 'No')}>{t('frame.people.no')}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Add a person yourself: a name, and a note if you like; their page opens. Seymour asks when their name turns up. */
/** @param {{ onDone: () => void }} props */
function AddPerson({ onDone }) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const made = store.addPerson({ name, note, now: Date.now() });
    await library.change(made.changes);
    say(t('frame.people.added', { name: name.trim() }));
    onDone();
    navigate(`/people/${encodeURIComponent(made.key)}`);
  };
  return (
    <form class="fr-addform fr-people__add" onSubmit={add}>
      <input class="fr-input" value={name} placeholder={t('frame.people.addName')} aria-label={t('frame.people.addName')} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <input class="fr-input" value={note} placeholder={t('frame.people.addNote')} aria-label={t('frame.people.addNote')} onInput={(e) => setNote(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <button type="submit" class="fr-btn fr-btn--primary" disabled={!name.trim()}>{t('frame.people.addSave')}</button>
    </form>
  );
}

export function PeopleScreen() {
  const people = /** @type {any[] | undefined} */ (useQuery('people.list').result.value);
  const [adding, setAdding] = useState(false);
  // While Seymour is asking about a name, the empty box would only repeat the intro above it.
  const asking = Boolean(useQuery('people.questions').result.value?.length || useQuery('people.candidates').result.value?.length);
  return (
    <div class="fr-screen fr-people">
      <ScreenHead title={t('frame.people.title')} sub={t('frame.people.sub')} actions={(
        <button type="button" class="fr-btn" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.people.add')}</button>
      )} />
      {adding && <AddPerson onDone={() => setAdding(false)} />}
      <Questions />
      {people && !people.length && !asking && <Empty title={t('frame.people.empty')} text={t('frame.people.emptyText')} />}
      {people && people.length > 0 && (
        <ul class="fr-people__grid">
          {people.map((p) => (
            <li key={p.key} class="fr-card fr-person-card">
              <a class="fr-person-card__head" href={href(`/people/${encodeURIComponent(p.key)}`)}>
                <Avatar name={p.name} />
                <span><b>{p.name}</b><span class="fr-rows__meta">{[...new Set(String(p.kinds ?? '').split(',').filter(Boolean))].map((k) => t(`frame.people.kind.${k}`)).join(' · ')}</span></span>
              </a>
              <span class="fr-rows__meta">{p.items ? t('frame.people.inLibrary', { n: p.items }) : t('frame.people.nothingYet')}{p.sections ? ` · ${String(p.sections).split(',').map((s) => t(`frame.section.${s}`)).join(', ')}` : ''}</span>
              <FollowPerson p={p} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PersonScreen() {
  const key = route.value.params.id;
  const p = /** @type {any} */ (useQuery('people.item', { key }).result.value);
  const ids = /** @type {any[]} */ (useQuery('people.identities', { key }).result.value ?? []);
  const items = /** @type {any[]} */ (useQuery('people.items', { key, limit: 30 }).result.value ?? []);
  const [note, setNote] = useState(/** @type {string | null} */ (null));
  if (p === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (!p) return <div class="fr-screen"><Empty title={t('frame.people.gone')}><a class="fr-btn" href={href('/people')}>{t('frame.people.title')}</a></Empty></div>;
  const flip = async (/** @type {any} */ x) => {
    const r = await store.answerPerson({ personKey: key, kind: x.kind, value: x.value, sourceKey: x.sourceKey ?? null, answer: x.answer === 'Yes' ? 'No' : 'Yes', now: Date.now() });
    await library.change(r.changes);
  };
  const now = Date.now();
  return (
    <div class="fr-screen fr-person">
      <div class="fr-head">
        <div>
          <h1 class="fr-head__title fr-person__name" id="fr-title" tabIndex={-1}><Avatar name={p.name} big />{p.name}</h1>
          <p class="fr-head__sub">{ids.filter((x) => x.answer === 'Yes').map(placeWords).join(' · ')}</p>
        </div>
        <div class="fr-toolbar"><FollowPerson p={p} /></div>
      </div>
      <p class="fr-hint">{t('frame.people.followHint')}</p>
      <label class="fr-person__note">
        <span class="fr-tagsfield__label">{t('frame.people.note')}</span>
        <textarea class="fr-input" rows={2} value={note ?? p.note ?? ''} placeholder={t('frame.people.notePlaceholder')}
          onInput={(e) => setNote(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)}
          onBlur={() => { if (note != null && note !== (p.note ?? '')) library.change([{ o: 'set', t: 'People', k: key, v: { Note: note.trim() || null } }]); }} />
      </label>
      <PersonDates p={p} />
      <section class="fr-saved__part" aria-labelledby="fr-person-where">
        <h2 class="fr-label" id="fr-person-where">{t('frame.people.where')}</h2>
        <ul class="fr-rows">
          {ids.map((x) => (
            <li key={x.key} class="fr-rows__row">
              <span class="fr-saved-row__body">
                {x.kind === 'TMDB' && x.answer === 'Yes'
                  ? <a href={href(`/videos/person/${encodeURIComponent(x.value)}`)}>{placeWords(x)}</a>
                  : <span class={x.answer === 'Yes' ? '' : 'fr-muted'}>{placeWords(x)}</span>}
              </span>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => flip(x)}>{x.answer === 'Yes' ? t('frame.people.unlink') : t('frame.people.link')}</button>
            </li>
          ))}
        </ul>
      </section>
      <section class="fr-saved__part" aria-labelledby="fr-person-items">
        <h2 class="fr-label" id="fr-person-items">{t('frame.people.theirs')} <span class="fr-muted">{items.length}</span></h2>
        {items.length ? (
          <ul class="fr-rows">
            {items.map((x) => (
              <li key={x.key} class={`fr-rows__row ${x.readAt ? 'is-read' : ''}`}>
                <a class="fr-sres__link" href={href(`/${x.section}/item/${encodeURIComponent(x.key)}`)}>
                  <span class="fr-sres__title">{x.title}</span>
                  <span class="fr-rows__meta"><Icon name={x.section} /> {t(`frame.section.${x.section}`)}{x.sourceName ? ` · ${x.sourceName}` : ''} · {when(x.publishedAt, now)}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : <p class="fr-muted">{t('frame.people.noneYet')}</p>}
      </section>
    </div>
  );
}
