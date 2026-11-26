// Look again (3.5.3; docs/modules/saved.md): a few of your older highlights and notes, one
// at a time, a different few each day: Next and Back, Go to it (the paragraph or the time),
// Add Task, Write about this. It ends with "That's all for today" rather than a count of
// what's left, and keeps nothing about you: no streak, no missed days, no reminders.
// Keys: → or N next, ← or P back, O go to it.
// Remember this (3.5.4; added November 26): any of them can be remembered. Those come back
// first, on their own day (core/recall.js), as a question: Show it, then Forgot, Hard, Got
// it or Easy, each saying when it'll be back; Stop remembering this. At most so many a day
// (Settings), the rest another day; no due count anywhere. Keys: Space show it, 1 to 4.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { nextReview, dayAfter, gapFor, GRADES } from '@core/recall.js';
import { library } from './library.js';
import { say } from './toast.jsx';
import { navigate } from './router.js';
import { useWords } from './words.js';
import { pref } from './prefs.js';
import { Icon } from './Icon.jsx';
import { TaskFromMoment } from './AddTask.jsx';
import { writeAbout } from './journal.js';
import { singleKeys } from './rows.js';
import { momentPath, momentText, kindWord, clock } from './notes.jsx';
import { lookOpen, lookDay, LOOK_COUNT } from './look.js';

export function LookSheet() {
  if (!useWords('look') || !lookOpen.value) return null;
  return <Look />;
}

function Look() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  // Today's few as they were when it opened: adding a task or a note doesn't reshuffle them.
  const [list, setList] = useState(/** @type {any[] | null} */ (null));
  const [at, setAt] = useState(0);
  const [now] = useState(() => Date.now());
  // A card shown (its answer showing), and what's been done to each, by key.
  const [shown, setShown] = useState(false);
  const [did, setDid] = useState(/** @type {Record<string, string>} */ ({}));
  useEffect(() => {
    let alive = true;
    const n = Number(pref('notes.lookAgain')) || LOOK_COUNT;
    const cap = Number(pref('notes.cardsPerDay')) || 10;
    const day = lookDay(now);
    Promise.all([library.query('cards.due', { before: dayAfter(now, 1), limit: cap }), library.query('notes.lookAgain', { ...day, limit: n })])
      .then(([due, few]) => { if (alive) setList([.../** @type {any[]} */ (due), .../** @type {any[]} */ (few)]); })
      .catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => { lookOpen.value = false; };
  const total = list?.length ?? 0;
  const m = list?.[at] ?? null;
  const next = () => { setShown(false); setAt((n) => Math.min(n + 1, total)); };
  const back = () => { setShown(false); setAt((n) => Math.max(n - 1, 0)); };
  // A card you're remembering, answered: when it comes back, then the next one.
  const answer = async (/** @type {typeof GRADES[number]} */ g) => {
    if (!m?.card || did[m.key]) return;
    const key = m.key;
    setDid((d) => ({ ...d, [key]: g }));
    next();
    await library.change(store.reviewMoment(key, nextReview(m, g, Date.now())));
  };
  const remember = async () => {
    if (!m || m.card || did[m.key]) return;
    const key = m.key;
    setDid((d) => ({ ...d, [key]: 'remember' }));
    await library.change(store.rememberMoment(key, dayAfter(Date.now(), 1), Date.now()));
    say(t('frame.look.rememberSaid'));
  };
  const stop = async () => {
    if (!m?.card) return;
    const key = m.key;
    setDid((d) => ({ ...d, [key]: 'stop' }));
    next();
    await library.change(store.pauseMoment(key, Date.now()));
    say(t('frame.look.stopped'), () => library.change(store.pauseMoment(key, null)), t('frame.undo'));
  };
  const asking = Boolean(m?.card && !did[m.key] && !shown);
  const answering = Boolean(m?.card && !did[m.key] && shown);
  const go = () => { if (!m) return; close(); navigate(momentPath(m)); };
  const write = () => { if (!m?.itemKey) return; close(); writeAbout({ key: m.itemKey, title: m.itemTitle ?? '' }, m.quote || null); };

  // Keys, while the sheet is open: always this render's, as the moment on screen is.
  const onKey = useRef(/** @type {(e: KeyboardEvent) => void} */ (() => {}));
  onKey.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(/** @type {HTMLElement} */ (e.target)?.tagName ?? '') || (e.key.length === 1 && !singleKeys())) return;
    const k = e.key;
    const grade = answering && /^[1-4]$/.test(k) ? GRADES[Number(k) - 1] : null;
    const run = asking && (k === ' ' || k === 'Enter') ? () => setShown(true) : grade ? () => answer(grade)
      : k === 'ArrowRight' || k === 'n' ? next : k === 'ArrowLeft' || k === 'p' ? back : k === 'o' && m ? go : null;
    if (!run) return;
    e.preventDefault();
    run();
  };
  useEffect(() => {
    const key = (/** @type {KeyboardEvent} */ e) => onKey.current(e);
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const view = !list ? null : !total ? 'empty' : at >= total ? 'done' : 'card';
  const on = m ? m.itemTitle ?? m.sourceName ?? '' : '';
  return (
    <dialog ref={ref} class="fr-sheet fr-pile fr-look" aria-labelledby="fr-look-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-look-title">{t('frame.look.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {view === 'empty' && (
          <div role="status">
            <p class="fr-sheet__lead">{t('frame.look.empty')}</p>
            <p>{t('frame.look.emptyText')}</p>
            <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.look.close')}</button></div>
          </div>
        )}
        {view === 'done' && (
          <div role="status" class="fr-look__done">
            <p class="fr-sheet__lead">{t('frame.look.done')}</p>
            <p>{t('frame.look.doneText')}</p>
            <div class="fr-toolbar">
              <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.look.close')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={back}>{t('frame.look.back')}</button>
            </div>
          </div>
        )}
        {view === 'card' && m && (
          <>
            <div class="fr-pile__top">
              <span class="fr-pile__count" aria-live="polite">{t('frame.look.at', { n: at + 1, of: total })}</span>
            </div>
            <div class="fr-pile__bar" aria-hidden="true"><i style={{ width: `${Math.round((at / total) * 100)}%` }} /></div>
            <article class="fr-pile__card fr-look__card" key={m.key} aria-labelledby="fr-look-on">
              <p class="fr-rows__meta" id="fr-look-on">
                {m.card ? <span class="fr-badge fr-look__card-badge">{t('frame.look.cardBadge')}</span> : null}
                <span class="fr-badge">{kindWord(m.kind)}</span>
                {' '}{on ? t('frame.notes.on', { what: on }) : ''}
                {m.section ? ` · ${t(`frame.section.${m.section}`)}` : ''}
                {m.atSeconds != null ? ` · ${clock(m.atSeconds)}` : ''}
                {' · '}<time dateTime={new Date(m.createdAt).toISOString()} title={exact(m.createdAt)}>{when(m.createdAt, now)}</time>
              </p>
              {asking
                ? (
                  <>
                    <p class="fr-sheet__lead">{t('frame.look.recall')}</p>
                    {/* A highlight's own note is the hint; the words themselves wait. */}
                    {m.quote && m.note ? <p class="fr-look__note">{m.note}</p> : <p class="fr-hint">{t('frame.look.hidden')}</p>}
                  </>
                )
                : (
                  <>
                    <p class="fr-look__text"><span class={`fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{momentText(m)}</span></p>
                    {m.quote && m.note ? <p class="fr-look__note">{m.note}</p> : null}
                  </>
                )}
            </article>
            {asking && (
              <div class="fr-pile__acts">
                <button type="button" class="fr-btn" disabled={!at} onClick={back}><Icon name="prev" />{t('frame.look.back')}</button>
                <button type="button" class="fr-btn fr-btn--primary" onClick={() => setShown(true)}>{t('frame.look.show')}</button>
              </div>
            )}
            {answering && (
              <div class="fr-pile__acts fr-look__answers" role="group" aria-label={t('frame.look.howWell')}>
                {GRADES.map((g) => {
                  const days = gapFor(m, g);
                  const when = t('frame.look.inDays', { n: days });
                  return (
                    <button key={g} type="button" class={`fr-btn ${g === 'good' ? 'fr-btn--primary' : ''}`} aria-label={t('frame.look.answerLabel', { answer: t(`frame.look.answer.${g}`), when })} onClick={() => answer(g)}>
                      <span>{t(`frame.look.answer.${g}`)}</span><span class="fr-hint">{when}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {!m.card || did[m.key] ? (
              <div class="fr-pile__acts">
                <button type="button" class="fr-btn" disabled={!at} onClick={back}><Icon name="prev" />{t('frame.look.back')}</button>
                <button type="button" class="fr-btn" onClick={go}><Icon name="ext" />{t('frame.look.go')}</button>
                <button type="button" class="fr-btn fr-btn--primary" onClick={next}><Icon name="next" />{t('frame.look.next')}</button>
              </div>
            ) : null}
            <div class="fr-toolbar fr-pile__more">
              {!m.card && (did[m.key] === 'remember'
                ? <span class="fr-hint">{t('frame.look.remembering')}</span>
                : <button type="button" class="fr-btn fr-btn--quiet" onClick={remember}>{t('frame.look.remember')}</button>)}
              {m.card && !did[m.key] && <button type="button" class="fr-btn fr-btn--quiet" onClick={stop}>{t('frame.look.stop')}</button>}
              {answering && <button type="button" class="fr-btn fr-btn--quiet" onClick={go}><Icon name="ext" />{t('frame.look.go')}</button>}
            </div>
            {m.itemKey && (
              <div class="fr-toolbar fr-pile__more">
                <TaskFromMoment item={{ key: m.itemKey, title: m.itemTitle ?? '', section: m.section }} moment={{ key: m.key, quote: m.quote, note: m.note, at: m.atSeconds }}
                  label={t('frame.notes.task', { what: momentText(m).slice(0, 60) })} />
                <button type="button" class="fr-btn fr-btn--quiet" onClick={write}><Icon name="journal" />{t('frame.journal.writeAbout')}</button>
              </div>
            )}
            <p class="fr-hint">{m.card && !did[m.key] ? t('frame.look.keysCard') : t('frame.look.keys')}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
