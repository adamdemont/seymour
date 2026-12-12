// Watches (December 11; docs/modules/watches.md): everything Seymour is watching for you,
// with what each found lately. Add one for new titles with some words; Weather adds one for
// a place's warnings. Pause, resume or remove each. Checked while Seymour is open
// (app/watches.js); notifications need this device's permission, asked here.

import { useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { href } from '../router.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { myContent } from '../sections-on.js';
import { permission, allow } from '../notify.js';
import { checkWatches } from '../watches.js';
import '../weather.css';

/** @typedef {import('../watches.js').WatchRow} WatchRow */
const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };

export function WatchesScreen() {
  const ready = useWords('watches');
  const watches = /** @type {WatchRow[] | null} */ (useQuery('watches.list').result.value ?? null);
  const places = /** @type {{ key: string, name: string }[]} */ (useQuery('places.list').result.value ?? []);
  const [adding, setAdding] = useState(false);
  const [perm, setPerm] = useState(permission());
  if (!ready || watches === null) return <div class="fr-screen fr-wx" />;
  const head = <ScreenHead title={t('frame.screen.watches')} sub={t('frame.watches.sub')}
    actions={<button type="button" class="fr-btn" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.watches.add')}</button>} />;
  const ask = perm === 'default' && watches.length > 0 && (
    <div class="fr-setcard fr-toolbar">
      <span>{t('frame.watches.allowText')}</span>
      <button type="button" class="fr-btn fr-btn--primary" onClick={async () => setPerm(await allow())}>{t('frame.watches.allow')}</button>
    </div>
  );
  return (
    <div class="fr-screen fr-wx">
      {head}
      {adding && <AddWords onDone={() => setAdding(false)} />}
      {!watches.length && !adding && (
        <Empty title={t('frame.watches.empty.title')} text={t('frame.watches.empty.text')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(true)}>{t('frame.watches.add')}</button>
          {' '}<a class="fr-btn" href={href('/weather')}>{t('frame.watches.empty.weather')}</a>
        </Empty>
      )}
      {ask}
      {perm === 'denied' && watches.length > 0 && <p class="fr-hint">{t('frame.watches.denied')}</p>}
      {watches.length > 0 && (
        <ul class="fr-wx__list fr-watches">
          {watches.map((w) => <WatchCard key={w.key} w={w} places={places} />)}
        </ul>
      )}
    </div>
  );
}

/** What a watch looks for, in words. @param {WatchRow} w @param {{ key: string, name: string }[]} places */
export function watchLine(w, places) {
  const target = json(w.target, {});
  if (w.kind === 'Weather') return t('frame.watches.line.weather', { place: places.find((p) => p.key === target.place)?.name ?? t('frame.watches.gonePlace') });
  const where = Array.isArray(target.sections) && target.sections.length ? target.sections.map((/** @type {string} */ s) => t(`frame.section.${s}`)).join(', ') : t('frame.watches.everywhere');
  return t('frame.watches.line.words', { words: target.words ?? '', where });
}

/** One watch: its name, what it looks for, what it found, and its buttons. @param {{ w: WatchRow, places: { key: string, name: string }[] }} props */
function WatchCard({ w, places }) {
  const hits = /** @type {{ at: number, title: string, path: string }[]} */ (json(w.hits, []));
  const when = (/** @type {number} */ at) => new Intl.DateTimeFormat(getFormatLocale(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  return (
    <li class="fr-setcard">
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <h2 class="fr-setrow__label">{w.name}{w.pausedAt ? <span class="fr-chip fr-chip--static">{t('frame.watches.paused')}</span> : null}</h2>
          <p class="fr-setrow__help">{watchLine(w, places)}</p>
        </div>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn" onClick={() => library.change(store.pauseWatch(w.key, w.pausedAt ? null : Date.now()))}>{t(w.pausedAt ? 'frame.watches.resume' : 'frame.watches.pause')}</button>
          <ConfirmButton label={t('frame.watches.remove')} confirm={t('frame.watches.removeConfirm', { name: w.name })}
            onConfirm={() => { library.change(store.removeWatch(w.key)); say(t('frame.watches.removed', { name: w.name })); }} />
        </div>
      </div>
      {hits.length ? (
        <ul class="fr-watches__hits" aria-label={t('frame.watches.found', { name: w.name })}>
          {hits.slice(0, 5).map((h) => <li key={`${h.at}${h.title}`}><a href={href(h.path)}>{h.title}</a> <span class="fr-hint">{when(h.at)}</span></li>)}
        </ul>
      ) : <p class="fr-hint">{t('frame.watches.nothingYet')}</p>}
    </li>
  );
}

/** A words watch: the words, and which sections to look in (all of yours when none is picked). @param {{ onDone: () => void }} props */
function AddWords({ onDone }) {
  const [words, setWords] = useState('');
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]));
  const sections = myContent();
  const add = (/** @type {Event} */ e) => {
    e.preventDefault();
    const w = words.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!w) return;
    library.change(store.addWatch({ kind: 'Words', name: t('frame.watches.wordsName', { words: w }), target: { words: w, sections: picked }, now: Date.now() }).changes);
    say(t('frame.watches.added', { words: w }));
    onDone();
    setTimeout(() => { checkWatches().catch(() => {}); }, 300);
  };
  return (
    <form class="fr-setcard fr-wx__find" onSubmit={add} aria-labelledby="watch-add">
      <h2 class="fr-setcard__title" id="watch-add">{t('frame.watches.addTitle')}</h2>
      <p class="fr-setrow__help">{t('frame.watches.addHelp')}</p>
      <div class="fr-toolbar">
        <label class="sy-visually-hidden" for="watch-words">{t('frame.watches.wordsLabel')}</label>
        <input id="watch-words" class="fr-input fr-wx__q" autoComplete="off" maxLength={80} value={words} placeholder={t('frame.watches.wordsPlaceholder')} autoFocus
          onInput={(e) => setWords(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <fieldset class="fr-wx__units">
        <legend class="fr-setrow__label">{t('frame.watches.where')}</legend>
        {sections.map((s) => (
          <label key={s} class="fr-check">
            <input type="checkbox" checked={picked.includes(s)} onChange={(e) => setPicked((/** @type {HTMLInputElement} */ (e.currentTarget)).checked ? [...picked, s] : picked.filter((x) => x !== s))} />
            <span>{t(`frame.section.${s}`)}</span>
          </label>
        ))}
      </fieldset>
      <div class="fr-toolbar">
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!words.trim()}>{t('frame.watches.save')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={onDone}>{t('frame.watches.cancel')}</button>
      </div>
    </form>
  );
}
