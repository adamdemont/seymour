// A discussion's part of the reader (2.2.1, 2.2.6): its whole conversation, read from the
// site it's on when it opens (Hacker News, Lobsters, Lemmy and PieFed, Discourse) and kept
// with the item, so it reads offline and downloads whole; read again when it's older than
// a few minutes, or with Refresh. Each reply sits under the message it answers, a step
// deeper; replies deeper than Collapse replies deeper than are folded under a button that
// says how many; siblings oldest or newest first. With Group messages into conversations
// off, every message in the order it was written.

import { useEffect, useState } from 'preact/hooks';
import { t, num } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { imageProxyOn } from '../../core/services.js';
import { when, exact } from '../../core/time.js';
import { ItemText } from '../../app/components/ItemText.jsx';
import { Icon } from '../../app/components/Icon.jsx';
import { detailsOf, keepThread } from './kept.js';
import { conversation, foldDepth } from './tree.js';

const FRESH_FOR = 10 * 60_000;

/** @param {{ item: any }} props */
export default function ConversationPart({ item }) {
  const details = detailsOf(item);
  // The whole thread as just read, else what's kept (a long one in part).
  const [whole, setWhole] = useState(/** @type {{ key: string, thread: any } | null} */ (null));
  const kept = (whole && whole.key === item.key ? whole.thread : null) ?? details.thread ?? null;
  const [state, setState] = useState(/** @type {{ kind: 'idle' | 'reading' | 'failed' | 'gone', text?: string }} */ ({ kind: 'idle' }));
  const [open, setOpen] = useState(/** @type {Set<string>} */ (new Set()));
  const read = () => {
    setState({ kind: 'reading' });
    const key = item.key;
    keepThread(item).then((th) => { if (th) setWhole({ key, thread: th }); setState(th ? { kind: 'idle' } : { kind: 'gone' }); }, (e) => setState({ kind: 'failed', text: String(e?.message ?? e) }));
  };
  useEffect(() => {
    setOpen(new Set());
    if (details.forum && (!kept || Date.now() - (kept.at ?? 0) > FRESH_FOR) && navigator.onLine !== false) read();
  }, [item.key]);
  if (!details.forum) return null;
  const grouped = setting('forums_grouped') !== false;
  const shown = kept ? conversation(kept.messages ?? [], { grouped, newestFirst: setting('forums_order') === 'newest' }) : [];
  const fold = grouped ? foldDepth(setting('forums_fold')) : Infinity;
  const exactDates = setting('dates') === 'exact';
  // Depth first: a message past the fold shows only when the reply above it at the fold is opened.
  /** @type {string | null} */ let foldedUnder = null;
  return (
    <section class="conversation" aria-labelledby="conversation-title">
      <div class="conversation__bar">
        <h2 class="label conversation__title" id="conversation-title">{kept ? t('forums.conversation', { n: num(kept.count ?? 0) }) : t('forums.conversationTitle')}</h2>
        <span class="toolbar__gap" />
        {state.kind === 'reading' && <span class="caption muted" role="status">{t('forums.reading')}</span>}
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('forums.refresh')} title={t('forums.refresh')} disabled={state.kind === 'reading'} onClick={read}><Icon name="refresh" /></button>
      </div>
      {state.kind === 'failed' && <p class="caption conversation__problem" role="status">{t('forums.couldNot', { reason: state.text ?? '' })}</p>}
      {state.kind === 'gone' && <p class="caption muted" role="status">{t('forums.gone')}</p>}
      {kept && !shown.length && <p class="caption muted">{t('forums.noReplies')}</p>}
      {kept?.partial && <p class="caption muted" role="status">{t('forums.partial', { n: num(kept.messages.length) })}</p>}
      <ol class="conversation__list">
        {shown.map(({ message: m, depth, replies }) => {
          if (foldedUnder !== null && depth >= fold) return null;
          foldedUnder = null;
          const folds = depth === fold - 1 && replies > 0 && !open.has(m.id);
          if (folds) foldedUnder = m.id;
          return (
            <li key={m.id} class="conversation__message" style={`--depth:${Math.min(depth, 12)}`} data-depth={depth}>
              <p class="caption conversation__who">
                <span class="label">{m.author ?? t('forums.someone')}</span>
                {m.at && <time class="muted" dateTime={new Date(m.at).toISOString()} title={exact(m.at)}>{exactDates ? exact(m.at) : when(m.at)}</time>}
              </p>
              <ItemText html={m.html} base={item.url ?? null} proxy={imageProxyOn()} class="body conversation__text" />
              {depth === fold - 1 && replies > 0 && (
                <button class="sy-btn sy-btn--quiet caption conversation__more" type="button" aria-expanded={open.has(m.id) ? 'true' : 'false'}
                  onClick={() => { const next = new Set(open); if (next.has(m.id)) next.delete(m.id); else next.add(m.id); setOpen(next); }}>
                  {open.has(m.id) ? t('forums.hideReplies') : t('forums.showReplies', { n: replies })}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
