// Highlights and notes in the reader (modules/articles.md, The reader; 6.2): select words
// and a bar offers Highlight, Note and Copy quote (h highlights too). Each is a Moment on
// the article, synced; its words are painted in the text without changing it
// (app/reading.js), and listed under the article, where a note can be written or changed
// and either removed.

import { keyOf } from './keymap.js';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { TaskFromMoment } from './AddTask.jsx';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { paintHighlights, selectionIn, rangeOf } from './reading.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { singleKeys } from './rows.js';

const typing = (/** @type {EventTarget | null} */ el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** Copies words as a quote, with where they came from. @param {string} quote @param {{ title: string, url: string | null }} a */
export async function copyQuote(quote, a) {
  const text = `“${quote.trim()}”\n— ${a.title}${a.url ? `, ${a.url}` : ''}`;
  try { await navigator.clipboard.writeText(text); say(t('frame.moments.copied')); } catch { say(t('frame.moments.copyFailed')); }
}

/**
 * The bar over a selection, and the list under the article.
 * @param {{ a: any, moments: any[], text: () => Element | null, html: string | null, focusNote: string | null, setFocusNote: (k: string | null) => void }} props
 */
export function ArticleMoments({ a, moments, text, html, focusNote, setFocusNote }) {
  const [sel, setSel] = useState(/** @type {ReturnType<typeof selectionIn>} */ (null));

  // Painted again whenever the highlights or the text change.
  useEffect(() => { paintHighlights(text(), moments); }, [moments, html]);
  useEffect(() => () => { paintHighlights(null, []); }, []);
  // From Notes (#moment-<key>): the highlight brought into view, once its words are there.
  useEffect(() => {
    const want = /^#moment-(.+)$/.exec(location.hash)?.[1];
    const m = want ? moments.find((x) => x.key === decodeURIComponent(want)) : null;
    const r = m ? rangeOf(text(), m) : null;
    const el = r?.startContainer.parentElement;
    if (el) el.scrollIntoView({ block: 'center' });
  }, [moments, html]);

  // The bar follows the selection.
  useEffect(() => {
    const onSel = () => setSel(selectionIn(text()));
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  const highlight = async (/** @type {boolean} */ withNote) => {
    const s = selectionIn(text());
    if (!s) return;
    const m = store.addMoment({ kind: withNote ? 'Note' : 'Highlight', itemKey: a.key, quote: s.quote, anchor: s.anchor, now: Date.now() });
    await library.change(m.changes);
    getSelection()?.removeAllRanges();
    setSel(null);
    if (withNote) setFocusNote(m.key);
  };

  // h highlights what's selected.
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== keyOf('reader.highlight') || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || !singleKeys()) return;
      if (selectionIn(text())) { e.preventDefault(); highlight(false); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [a.key]);

  const top = sel ? Math.max(8, sel.rect.top - 52) : 0;
  const left = sel ? Math.min(Math.max(8, sel.rect.left + sel.rect.width / 2 - 150), innerWidth - 308) : 0;
  return (
    <>
      {sel && (
        <div class="fr-selbar" role="toolbar" aria-label={t('frame.moments.bar')} style={{ top: `${top}px`, left: `${left}px` }}
          onPointerDown={(e) => e.preventDefault()}>
          <button type="button" onClick={() => highlight(false)}>{t('frame.moments.highlight')}</button>
          <button type="button" onClick={() => highlight(true)}>{t('frame.moments.note')}</button>
          <button type="button" onClick={() => copyQuote(sel.quote, a)}>{t('frame.moments.copy')}</button>
        </div>
      )}
      {moments.length > 0 && (
        <section class="fr-moments" aria-labelledby="fr-moments-title">
          <h2 class="fr-label" id="fr-moments-title">{t('frame.moments.title')}</h2>
          <ul class="fr-moments__list">
            {moments.map((m) => <MomentRow key={m.key} m={m} a={a} focus={focusNote === m.key} onFocused={() => setFocusNote(null)} />)}
          </ul>
        </section>
      )}
    </>
  );
}

/** One highlight or note: its words, your note (saved as you leave the box), Copy and Remove. @param {{ m: any, a: any, focus: boolean, onFocused: () => void }} props */
function MomentRow({ m, a, focus, onFocused }) {
  const [note, setNote] = useState(m.note ?? '');
  useEffect(() => { setNote(m.note ?? ''); }, [m.note]);
  const save = () => { if ((note.trim() || null) !== (m.note ?? null)) library.change(store.noteMoment(m.key, m.quote, note)); };
  const remove = async () => {
    await library.change(store.trash('Highlights', m.key, Date.now()));
    say(t('frame.moments.removed'), () => library.change(store.restored({ Highlights: [m.key] })));
  };
  return (
    <li class="fr-moment">
      {m.quote && <blockquote class="fr-moment__quote">{m.quote}</blockquote>}
      <textarea class="fr-moment__note" rows={2} value={note} placeholder={t('frame.moments.addNote')} aria-label={m.quote ? t('frame.moments.noteOn', { quote: m.quote.slice(0, 60) }) : t('frame.moments.noteLabel')}
        ref={(el) => { if (focus && el) { el.focus(); onFocused(); } }}
        onInput={(e) => setNote(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} onBlur={save} />
      <div class="fr-toolbar fr-moment__tools">
        {m.quote && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => copyQuote(m.quote, a)}>{t('frame.moments.copy')}</button>}
        <TaskFromMoment item={{ key: a.key, title: a.title, section: 'articles' }} moment={m} label={t('frame.addTask.fromHighlight')} />
        <button type="button" class="fr-iconbtn" aria-label={t('frame.moments.remove')} onClick={remove}><Icon name="close" /></button>
      </div>
    </li>
  );
}
