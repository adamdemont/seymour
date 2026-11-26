// Look again (3.5.3; docs/modules/saved.md): a few of your older highlights and notes, one
// at a time, a different few each day: Next and Back, Go to it (the paragraph or the time),
// Add Task, Write about this. It ends with "That's all for today" rather than a count of
// what's left, and keeps nothing about you: no streak, no missed days, no reminders.
// Keys: → or N next, ← or P back, O go to it.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { library } from './library.js';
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
  useEffect(() => {
    let alive = true;
    const n = Number(pref('notes.lookAgain')) || LOOK_COUNT;
    library.query('notes.lookAgain', { ...lookDay(now), limit: n })
      .then((rows) => { if (alive) setList(/** @type {any[]} */ (rows)); })
      .catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => { lookOpen.value = false; };
  const total = list?.length ?? 0;
  const m = list?.[at] ?? null;
  const next = () => setAt((n) => Math.min(n + 1, total));
  const back = () => setAt((n) => Math.max(n - 1, 0));
  const go = () => { if (!m) return; close(); navigate(momentPath(m)); };
  const write = () => { if (!m?.itemKey) return; close(); writeAbout({ key: m.itemKey, title: m.itemTitle ?? '' }, m.quote || null); };

  // Keys, while the sheet is open: always this render's, as the moment on screen is.
  const onKey = useRef(/** @type {(e: KeyboardEvent) => void} */ (() => {}));
  onKey.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(/** @type {HTMLElement} */ (e.target)?.tagName ?? '') || (e.key.length === 1 && !singleKeys())) return;
    const k = e.key;
    const run = k === 'ArrowRight' || k === 'n' ? next : k === 'ArrowLeft' || k === 'p' ? back : k === 'o' && m ? go : null;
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
                <span class="fr-badge">{kindWord(m.kind)}</span>
                {' '}{on ? t('frame.notes.on', { what: on }) : ''}
                {m.section ? ` · ${t(`frame.section.${m.section}`)}` : ''}
                {m.atSeconds != null ? ` · ${clock(m.atSeconds)}` : ''}
                {' · '}<time dateTime={new Date(m.createdAt).toISOString()} title={exact(m.createdAt)}>{when(m.createdAt, now)}</time>
              </p>
              <p class="fr-look__text"><span class={`fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{momentText(m)}</span></p>
              {m.quote && m.note ? <p class="fr-look__note">{m.note}</p> : null}
            </article>
            <div class="fr-pile__acts">
              <button type="button" class="fr-btn" disabled={!at} onClick={back}><Icon name="prev" />{t('frame.look.back')}</button>
              <button type="button" class="fr-btn" onClick={go}><Icon name="ext" />{t('frame.look.go')}</button>
              <button type="button" class="fr-btn fr-btn--primary" onClick={next}><Icon name="next" />{t('frame.look.next')}</button>
            </div>
            {m.itemKey && (
              <div class="fr-toolbar fr-pile__more">
                <TaskFromMoment item={{ key: m.itemKey, title: m.itemTitle ?? '', section: m.section }} moment={{ key: m.key, quote: m.quote, note: m.note, at: m.atSeconds }}
                  label={t('frame.notes.task', { what: momentText(m).slice(0, 60) })} />
                <button type="button" class="fr-btn fr-btn--quiet" onClick={write}><Icon name="journal" />{t('frame.journal.writeAbout')}</button>
              </div>
            )}
            <p class="fr-hint">{t('frame.look.keys')}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
