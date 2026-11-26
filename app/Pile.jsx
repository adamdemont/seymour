// Clear the pile (round 12; docs/r19-plan.md): a section's unread, one at a time, to deal
// with quickly when there's more than you'll read: Read (it's done), Keep (a favorite, in
// Saved for later, and out of the pile), Skip (left as it is), or Open it. Undo steps back.
// Keys: → or d read, k keep, ↓ or s skip, o or Enter open, z undo. On a touch screen, a
// card swiped right is read and left is kept, as a row is. Muted words leave an item out,
// as do muted sources and Shorts. Ends with what was done, and Mark the rest read.
// For Podcasts and Videos it's Sort the new ones (the module research, Feed: media top idea
// 2, as Castro's and Unwatched's inbox): Up next (Q) as well, so each new one is queued,
// played, kept or skipped, and what's in Up next is out of the pile; ends "All caught up".

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { compileMutes, mutedFor } from '@db/v2/muted.js';
import { library, useQuery } from './library.js';
import { navigate } from './router.js';
import { useWords } from './words.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { pileOpen } from './pile-open.js';
import { minutesWords } from './tasks.js';
import { singleKeys } from './rows.js';
import { enqueue, dequeue } from './player.js';

/** An item's page. @param {{ section: string, key: string }} x */
const pathOf = (x) => `/${x.section}/item/${encodeURIComponent(x.key)}`;
const SECTION = /** @type {Record<string, string>} */ ({ articles: 'Articles', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' });
const LOADED = 300; // cards loaded at once; the count and Mark the rest read cover the whole pile
/** Sections sorted into Up next. */
const MEDIA = new Set(['podcasts', 'videos']);

/** @typedef {{ key: string, did: 'read' | 'keep' | 'skip' | 'queue', was: { readAt: number | null, favoritedAt: number | null } }} Step */

export function PileSheet() {
  if (!useWords('pile') || !pileOpen.value) return null;
  return <Pile section={pileOpen.value} />;
}

/** @param {{ section: string }} props */
function Pile({ section }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const media = MEDIA.has(section);
  const [order, setOrder] = useState(/** @type {'newest' | 'oldest'} */ ('newest'));
  // The pile as it was when opened (or reordered): reading it doesn't reshuffle it.
  const [list, setList] = useState(/** @type {any[] | null} */ (null));
  // Past the 300 loaded at once, how many the whole pile holds (glitch hunt 2, November 24).
  const [whole, setWhole] = useState(/** @type {number | null} */ (null));
  const beyond = useRef(0); // marked read by Mark the rest read past the cards loaded
  // Where you are and what you did, kept in refs so two quick keys never act on the same
  // card or undo the same step; a render follows each change.
  const atRef = useRef(0);
  const stepsRef = useRef(/** @type {Step[]} */ ([]));
  const [, render] = useState(0);
  const at = atRef.current;
  const steps = stepsRef.current;
  const moveTo = (/** @type {number} */ n, /** @type {Step[]} */ next) => { atRef.current = n; stepsRef.current = next; render((r) => r + 1); };
  const [now] = useState(() => Date.now());
  const wordsQuery = useQuery('muted.active', { now: Math.floor(now / 3_600_000) * 3_600_000 });
  const words = /** @type {any[] | undefined} */ (wordsQuery.result.value);
  // Built once the muted words are in, so muted cards never show for a moment (or count).
  const failed = Boolean(wordsQuery.error.value);
  // Kept while the words are the same: asking again after each change mustn't start the pile over.
  const same = words ? JSON.stringify(words) : failed ? '[]' : null;
  const mutes = useMemo(() => (same == null ? null : compileMutes(JSON.parse(same))), [same]);
  /** Every key still in the pile but those handled, muted words checking titles and authors. @param {string[]} handled */
  const everything = async (handled) => {
    const skip = new Set(handled);
    const rows = /** @type {{ id: number, key: string, title: string | null, author: string | null }[]} */ (await library.query('pile.keys', { section: SECTION[section] }));
    const muted = mutedFor(mutes ?? [], rows.map((r) => ({ id: r.id, section: SECTION[section], title: r.title ?? '', author: r.author, summary: null })));
    return rows.filter((r) => !muted.has(r.id) && !skip.has(r.key)).map((r) => r.key);
  };
  useEffect(() => {
    if (!mutes) return;
    let alive = true;
    library.query('pile.list', { section: SECTION[section], order, limit: LOADED }).then(async (rows) => {
      if (!alive) return;
      const all = /** @type {any[]} */ (rows);
      const muted = mutedFor(mutes, all.map((x) => ({ id: x.id, section: SECTION[section], title: x.title, author: x.author, summary: x.excerpt })));
      const n = all.length < LOADED ? null : await everything([]).then((keys) => keys.length).catch(() => null);
      if (!alive) return;
      // Muted words read the first lines of the cards loaded, and only titles and authors past them.
      const light = n == null ? 0 : mutedFor(mutes, all.map((x) => ({ id: x.id, section: SECTION[section], title: x.title ?? '', author: x.author, summary: null }))).size;
      setWhole(n != null && n - (muted.size - light) > all.length - muted.size ? n - (muted.size - light) : null);
      setList(all.filter((x) => !muted.has(x.id)));
      beyond.current = 0;
      moveTo(0, []);
    }).catch(() => setList([]));
    return () => { alive = false; };
  }, [section, order, mutes]);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => { pileOpen.value = null; };
  const x = list?.[at] ?? null;
  const total = list?.length ?? 0;
  // The pile loads 300 at once; past that, the count and Mark the rest read are about all of it.
  const size = whole ? Math.max(total, whole) : total;
  const left = size - at;
  const done = Boolean(list) && at >= total;
  // At the end of the cards loaded, with more in the pile: the next ones, after the last.
  useEffect(() => {
    if (!done || whole == null) return;
    let alive = true;
    const handled = new Set(stepsRef.current.map((st) => st.key));
    library.query('pile.list', { section: SECTION[section], order, limit: LOADED + handled.size }).then((rows) => {
      if (!alive) return;
      const all = /** @type {any[]} */ (rows);
      const muted = mutedFor(mutes ?? [], all.map((r) => ({ id: r.id, section: SECTION[section], title: r.title, author: r.author, summary: r.excerpt })));
      const next = all.filter((r) => !muted.has(r.id) && !handled.has(r.key));
      if (!next.length) { setWhole(null); return; }
      setList((l) => [...(l ?? []), ...next]);
    }).catch(() => setWhole(null));
    return () => { alive = false; };
  }, [done, whole != null]);

  const act = async (/** @type {Step['did']} */ did) => {
    const card = list?.[atRef.current];
    if (!card || (did === 'queue' && !media)) return;
    // Moved on at once, so the next key is about the next card; the change follows.
    const step = /** @type {Step} */ ({ key: card.key, did, was: { readAt: null, favoritedAt: null } });
    moveTo(atRef.current + 1, [...stepsRef.current, step]);
    if (did === 'skip') return;
    // Up next, at the end; still new until played, but sorted, so out of the pile.
    if (did === 'queue') { await enqueue(card.key, 'end'); return; }
    step.was = /** @type {any} */ (await library.query('swipe.item', { key: card.key })) ?? step.was;
    const now2 = Date.now();
    if (did === 'read') await library.change(store.markRead(card.key, now2));
    else await library.change([...store.favorite(card.key, step.was.favoritedAt ?? now2), ...store.markRead(card.key, now2)]);
  };
  const undo = async () => {
    const last = stepsRef.current[stepsRef.current.length - 1];
    if (!last) return;
    moveTo(Math.max(0, atRef.current - 1), stepsRef.current.slice(0, -1));
    if (last.did === 'queue') await dequeue(last.key);
    else if (last.did !== 'skip') await library.change([...store.markRead(last.key, last.was.readAt), ...store.favorite(last.key, last.was.favoritedAt)]);
  };
  const open = () => { if (!x) return; close(); navigate(pathOf(x)); };
  const rest = async () => {
    // Everything still unread in the pile, but what you skipped (which stays unread).
    const keys = whole != null ? await everything(stepsRef.current.map((st) => st.key)) : (list ?? []).slice(atRef.current).map((r) => r.key);
    if (!keys.length) return;
    // Steps for the cards loaded (Undo goes back through them); the rest are counted.
    const shown = new Set((list ?? []).slice(atRef.current).map((r) => r.key));
    beyond.current += keys.filter((k) => !shown.has(k)).length;
    setWhole(null);
    moveTo(total, [...stepsRef.current, ...keys.filter((k) => shown.has(k)).map((key) => /** @type {Step} */ ({ key, did: 'read', was: { readAt: null, favoritedAt: null } }))]);
    await library.change(store.markRead(keys, Date.now()));
    say(t('frame.pile.restDone', { n: keys.length }), () => library.change(store.markRead(keys, null)), t('frame.undo'));
  };

  // Keys, while the sheet is open: always this render's, as the card on screen is (an effect
  // set up after the paint could still hold the last render's pile for a moment).
  const onKey = useRef(/** @type {(e: KeyboardEvent) => void} */ (() => {}));
  onKey.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(/** @type {HTMLElement} */ (e.target)?.tagName ?? '') || (e.key.length === 1 && !singleKeys())) return;
    const k = e.key;
    const run = k === 'ArrowRight' || k === 'd' ? () => act('read') : k === 'k' ? () => act('keep') : k === 'ArrowDown' || k === 's' ? () => act('skip') : k === 'q' && media ? () => act('queue')
      : k === 'o' || (k === 'Enter' && !(/** @type {HTMLElement} */ (e.target)?.closest?.('button'))) ? open : k === 'z' || k === 'u' ? undo : null;
    if (!run) return;
    e.preventDefault();
    run();
  };
  useEffect(() => {
    const key = (/** @type {KeyboardEvent} */ e) => onKey.current(e);
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // A card swiped on a touch screen: right reads it, left keeps it.
  const card = useRef(/** @type {HTMLElement | null} */ (null));
  const touch = useRef({ x: 0, y: 0, dx: 0, across: /** @type {boolean | null} */ (null) });
  const onStart = (/** @type {TouchEvent} */ e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, across: null }; };
  const onMove = (/** @type {TouchEvent} */ e) => {
    const tc = touch.current;
    const dx = e.touches[0].clientX - tc.x;
    const dy = e.touches[0].clientY - tc.y;
    if (tc.across === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) tc.across = Math.abs(dx) > Math.abs(dy) * 1.5;
    if (!tc.across) return;
    tc.dx = dx;
    if (card.current) { card.current.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`; card.current.dataset.side = dx > 0 ? 'read' : 'keep'; }
  };
  const onEnd = () => {
    const tc = touch.current;
    if (card.current) { card.current.style.transform = ''; delete card.current.dataset.side; }
    if (tc.across && Math.abs(tc.dx) >= 90) act(tc.dx > 0 ? 'read' : 'keep');
    touch.current = { x: 0, y: 0, dx: 0, across: null };
  };

  const count = (/** @type {Step['did']} */ d) => steps.filter((s) => s.did === d).length;
  const view = !list ? null : !total ? 'empty' : done ? (whole ? null : 'done') : 'card';
  const meta = x ? [x.sourceName, when(x.publishedAt, now), x.duration ? minutesWords(Math.round(x.duration / 60)) : x.words ? minutesWords(Math.max(1, Math.round(x.words / 230))) : '',
    x.replies != null ? t('frame.pile.replies', { n: x.replies }) : ''].filter(Boolean).join(' · ') : '';
  return (
    <dialog ref={ref} class="fr-sheet fr-pile" aria-labelledby="fr-pile-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-pile-title">{media ? t(`frame.pile.sortTitle.${section}`) : t('frame.pile.title', { section: t(`frame.section.${section}`) })}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {view === 'empty' && <p class="fr-sheet__lead" role="status">{media ? t('frame.pile.emptyMedia') : t('frame.pile.empty')}</p>}
        {view === 'done' && (
          <div role="status">
            <p class="fr-sheet__lead">{media ? t('frame.pile.caughtUp') : t('frame.pile.done')}</p>
            <p>{media
              ? t(`frame.pile.summary.${section}`, { queued: count('queue'), read: count('read') + beyond.current, kept: count('keep'), skipped: count('skip') })
              : t('frame.pile.summary', { read: count('read') + beyond.current, kept: count('keep'), skipped: count('skip') })}</p>
            <div class="fr-toolbar">
              <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.pile.close')}</button>
              {steps.length > 0 && <button type="button" class="fr-btn fr-btn--quiet" onClick={undo}>{t('frame.pile.undo')}</button>}
            </div>
          </div>
        )}
        {view === 'card' && (
          <>
            <div class="fr-pile__top">
              <span class="fr-pile__count" aria-live="polite">{t('frame.pile.at', { n: at + 1, of: size })}</span>
              <select class="fr-select" value={order} aria-label={t('frame.pile.order')} onChange={(e) => setOrder(/** @type {any} */ (/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
                <option value="newest">{t('frame.pile.newest')}</option>
                <option value="oldest">{t('frame.pile.oldest')}</option>
              </select>
            </div>
            <div class="fr-pile__bar" aria-hidden="true"><i style={{ width: `${Math.round((at / size) * 100)}%` }} /></div>
            {x && (
              <article class="fr-pile__card" ref={card} key={x.key} onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} aria-labelledby="fr-pile-item">
                {x.imageUrl && (x.section === 'videos' || x.section === 'podcasts') && <img class={`fr-pile__art fr-pile__art--${x.section}`} src={x.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                <p class="fr-rows__meta">{meta}</p>
                <h3 class="fr-pile__title" id="fr-pile-item">{x.title}</h3>
                {x.excerpt && x.excerpt !== x.title && <p class="fr-pile__text">{x.excerpt}</p>}
              </article>
            )}
            <div class="fr-pile__acts">
              {media && <button type="button" class="fr-btn" onClick={() => act('queue')}><Icon name="rows" />{t('frame.pile.queue')}</button>}
              <button type="button" class="fr-btn" onClick={() => act('keep')}><Icon name="saved" />{t('frame.pile.keep')}</button>
              <button type="button" class="fr-btn" onClick={() => act('skip')}><Icon name="down" />{t('frame.pile.skip')}</button>
              <button type="button" class="fr-btn fr-btn--primary" onClick={() => act('read')}><Icon name="check" />{t(`frame.pile.read.${section}`)}</button>
            </div>
            <div class="fr-toolbar fr-pile__more">
              <button type="button" class="fr-btn fr-btn--quiet" onClick={open}><Icon name="ext" />{t('frame.pile.open')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" disabled={!steps.length} onClick={undo}>{t('frame.pile.undo')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={rest}>{t('frame.pile.rest', { n: left })}</button>
            </div>
            <p class="fr-hint">{media ? t(`frame.pile.keys.${section}`) : t('frame.pile.keys')}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
