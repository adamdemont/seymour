// Favorites and Done everywhere (R9 step 1; modules/saved.md 3.2, 3.3, 3.5.1). Favorite is
// the one verb; a favorite you finished is Done, which takes it out of the default
// Favorites filter and keeps it a favorite. On an item's own page, beside Favorite: Done,
// its tags, and Why I saved it (a Moment, so it shows under Notes and in Search).

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { route } from './router.js';
import { effect } from '@preact/signals';
import { pref, loaded } from './prefs.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

const WHY = 'Why I saved it';

/** Whether a list's Favorites filter shows the Done ones too: as chosen, or the setting. @param {any} f */
export const doneOf = (f) => f.done ?? Boolean(pref('saved.showDone'));

/** Show done: beside the Favorites chip, while it's on. @param {{ f: any, set: (v: any) => void }} props */
export function ShowDone({ f, set }) {
  if (!f.favorites) return null;
  const on = doneOf(f);
  return (
    <button type="button" class={`fr-chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => set({ done: !on })}>
      {on && <Icon name="check" />}
      {t('frame.saved.showDone')}
    </button>
  );
}

/** A Done favorite's mark in a list. @param {{ x: any }} props */
export function DoneMark({ x }) {
  return x?.favoritedAt && x?.doneAt ? <span class="fr-badge">{t('frame.saved.doneMark')}</span> : null;
}

/**
 * Arriving from Saved (`?favorites=1`): the list opens at its Favorites filter, with what
 * would hide a favorite turned off (Unread only, Upcoming only).
 * @param {(v: any) => void} set @param {Record<string, any>} [also]
 */
export function useFromSaved(set, also = {}) {
  const q = route.value.query;
  const asked = q?.get('favorites') === '1';
  useEffect(() => { if (asked) set({ favorites: true, ...also }); }, [route.value.path, asked]);
}

/**
 * Tags typed as names, comma between: a new name becomes a tag. Shared by tasks and items;
 * the label is the caller's, named by id.
 * @param {{ query: string, itemKey: string, tag: (item: string, tag: string, on: boolean, now: number) => any[], id: string, placeholder: string }} props
 */
export function TagsField({ query, itemKey, tag, id, placeholder }) {
  const got = /** @type {any[] | undefined} */ (useQuery(query, { key: itemKey }).result.value);
  const mine = got ?? [];
  const [text, setText] = useState('');
  // What was last saved: Enter then leaving the field would otherwise save twice, making a new tag twice.
  const saved = useRef('');
  // What you're typing isn't overwritten by the tags arriving from the library.
  const typing = useRef(false);
  // Enabled only once its tags are in the box: typed into before then, the tags would land after the caret.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (got === undefined) return;
    const now = mine.map((g) => g.name).join(', ');
    saved.current = now;
    if (!typing.current) setText(now);
    setReady(true);
  }, [itemKey, got === undefined, mine.map((g) => g.key).join()]);
  const save = async () => {
    typing.current = false;
    if (text.trim() === saved.current.trim()) return;
    saved.current = text;
    const names = [...new Set(text.split(',').map((n) => n.trim().replace(/^#/, '')).filter(Boolean))];
    const now = Date.now();
    // Read fresh: typed before the lists arrived, a tag that exists would otherwise be made again.
    const all = /** @type {any[]} */ (await library.query('panel.tags'));
    const mine = /** @type {any[]} */ (await library.query(query, { key: itemKey }));
    /** @type {any[]} */ const changes = [];
    const want = new Set();
    for (const name of names) {
      let found = all.find((g) => g.name.toLowerCase() === name.toLowerCase());
      if (!found) { const made = store.addTag({ name, now }); changes.push(...made.changes); found = { key: made.key }; }
      want.add(found.key);
      if (!mine.some((g) => g.key === found.key)) changes.push(...tag(itemKey, found.key, true, now));
    }
    for (const g of mine) if (!want.has(g.key)) changes.push(...tag(itemKey, g.key, false, now));
    if (changes.length) await library.change(changes);
  };
  return (
    <input class="fr-input" type="text" value={text} placeholder={placeholder} aria-labelledby={id} disabled={!ready}
      onInput={(e) => { typing.current = true; setText(/** @type {HTMLInputElement} */ (e.currentTarget).value); }} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
  );
}

/** Why I saved it: one line, kept as a Moment. @param {{ itemKey: string }} props */
function WhyNote({ itemKey }) {
  const why = /** @type {any} */ (useQuery('items.why', { key: itemKey }).result.value);
  const [text, setText] = useState('');
  const saved = useRef('');
  const typing = useRef(false);
  useEffect(() => { saved.current = why?.note ?? ''; if (!typing.current) setText(saved.current); }, [itemKey, why?.key, why?.note]);
  const save = () => {
    typing.current = false;
    const note = text.trim();
    if (note === saved.current) return;
    saved.current = note;
    const now = Date.now();
    if (!note && why) library.change(store.trash('Highlights', why.key, now));
    else if (why) library.change(store.noteMoment(why.key, null, note));
    else if (note) library.change(store.addMoment({ kind: WHY, itemKey, note, now }).changes);
  };
  return (
    <span class="fr-tagsfield">
      <span class="fr-tagsfield__label" id={`fr-why-${itemKey}`}>{t('frame.saved.why')}</span>
      <input class="fr-input" type="text" value={text} placeholder={t('frame.saved.whyPlaceholder')} aria-labelledby={`fr-why-${itemKey}`}
        onInput={(e) => { typing.current = true; setText(/** @type {HTMLInputElement} */ (e.currentTarget).value); }} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
    </span>
  );
}

/**
 * Favorite on an item's page, and once it's a favorite: Done, and Tags and note (its tags
 * and Why I saved it, opened below the buttons).
 * reader: the reader's toolbar, whose labels fold away on a phone. words: Favorite's own
 * words, off and on, where a section has them (an event's Favorited).
 * @param {{ x: any, change?: (c: any[]) => any, reader?: boolean, words?: [string, string], onFavorite?: () => void }} props
 */
export function FavoriteBar({ x, change = (c) => library.change(c), reader = false, words, onFavorite }) {
  const [open, setOpen] = useState(false);
  const fav = Boolean(x.favoritedAt);
  /** @param {string} text */
  function label(text) {
    if (!reader) return text;
    return <span class="fr-reader__label">{text}</span>;
  }
  const cls = (/** @type {boolean} */ on) => `fr-btn fr-btn--quiet ${reader && on ? 'is-on' : ''}`;
  return (
    <>
      <button type="button" class={cls(fav)} aria-pressed={fav} onClick={onFavorite ?? (() => change(store.favorite(x.key, fav ? null : Date.now())))}>
        <Icon name="saved" />{label(words ? words[fav ? 1 : 0] : t('frame.reader.favorite'))}
      </button>
      {fav && (
        <button type="button" class={cls(Boolean(x.doneAt))} aria-pressed={Boolean(x.doneAt)} onClick={() => change(store.done(x.key, x.doneAt ? null : Date.now()))}>
          <Icon name="check" />{label(t('frame.saved.done'))}
        </button>
      )}
      {fav && (
        <button type="button" class={cls(open)} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="tag" />{label(t('frame.saved.tagsAndNote'))}
        </button>
      )}
      {fav && open && (
        <div class="fr-favmore">
          <span class="fr-tagsfield">
            <span class="fr-tagsfield__label" id={`fr-tags-${x.key}`}>{t('frame.saved.tags')}</span>
            <TagsField query="items.tagsOf" itemKey={x.key} tag={store.tagItem} id={`fr-tags-${x.key}`} placeholder={t('frame.tasks.tagsPlaceholder')} />
          </span>
          <WhyNote itemKey={x.key} />
        </div>
      )}
    </>
  );
}

const offered = new Set();
/**
 * Finishing a favorite (read to the end, played or watched through) offers Done, once,
 * when Settings, Sections, Saved says to.
 * @param {string} key
 */
export async function offerDone(key) {
  if (offered.has(key) || !pref('saved.offerDone')) return;
  offered.add(key);
  const x = /** @type {any} */ (await library.query('items.favoriteState', { key }).catch(() => null));
  if (!x?.favoritedAt || x.doneAt) return;
  say(t('frame.saved.offerDone', { title: x.title ?? '' }), () => library.change(store.done(key, Date.now())), t('frame.saved.done'));
}

/**
 * A tag's Clear Done items after 30 days (3.4.2): its favorites Done that long ago lose the
 * tag and stay favorites. Now, and every six hours.
 */
export function startTagClearing() {
  let timer = 0;
  const run = async () => {
    const rows = /** @type {{ itemKey: string, tagKey: string }[]} */ (await library.query('saved.tagsToClear', { now: Date.now() }).catch(() => []));
    if (rows.length) await library.change(rows.flatMap((r) => store.tagItem(r.itemKey, r.tagKey, false))).catch((e) => console.error('Clearing Done favorites from tags', e));
  };
  let started = false;
  const stop = effect(() => {
    if (!loaded.value || started) return;
    started = true;
    run();
    timer = window.setInterval(run, 6 * 3600_000);
  });
  return () => { stop(); clearInterval(timer); };
}

const ITEM_LINK = /\/(articles|events|forums|social|podcasts|videos)\/item\/([^/?#]+)/;
/**
 * The item a drop carries: one of Seymour's own item links (a row's title, dragged), as a
 * key; else null.
 * @param {DragEvent} e
 */
export function droppedItem(e) {
  const text = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '';
  for (const line of text.split(/\r?\n/)) {
    try {
      const u = new URL(line.trim(), location.href);
      if (u.origin !== location.origin) continue;
      const m = ITEM_LINK.exec(u.pathname);
      if (m) return decodeURIComponent(m[2]);
    } catch { /* not a link */ }
  }
  return null;
}
/** Whether a drag over carries a link (so a drop target lights up). @param {DragEvent} e */
export const carriesLink = (e) => Boolean(e.dataTransfer?.types?.includes('text/uri-list') || e.dataTransfer?.types?.includes('text/plain'));

/**
 * What makes a drop target of an element: it lights up while a row is over it, and gets the
 * item's key on the drop.
 * @param {(key: string) => void} onItem @param {(on: boolean) => void} light
 */
export function dropProps(onItem, light) {
  return {
    onDragOver: (/** @type {DragEvent} */ e) => { if (carriesLink(e)) { e.preventDefault(); light(true); } },
    onDragLeave: () => light(false),
    onDrop: (/** @type {DragEvent} */ e) => { const key = droppedItem(e); light(false); if (key) { e.preventDefault(); onItem(key); } },
  };
}
