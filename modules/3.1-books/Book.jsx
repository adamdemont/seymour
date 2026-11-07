// A book's part of its page in Entertainment (3.1.1, 3.1.4): its subtitle, pages,
// editions, ISBN and subjects as Open Library gives them, and its free audiobook from
// LibriVox, asked only when you press Look on LibriVox, followed as a feed of its own.

import { useState } from 'preact/hooks';
import { t, num } from '../../core/catalog.js';
import { library } from '../../core/library.js';
import { notify } from '../../core/notices.js';
import { normalizeFeedUrl } from '../../core/checker.js';
import { Icon } from '../../app/components/Icon.jsx';
import { audiobooksOf } from './librivox.js';

/** @typedef {import('../../core/modules.js').SearchResult} SearchResult */

/** @param {{ title: any }} props */
export default function BookPart({ title }) {
  const details = title.details ?? {};
  const ids = (() => { try { return JSON.parse(title.externalIds ?? 'null') ?? {}; } catch { return {}; } })();
  const subjects = /** @type {string[]} */ (Array.isArray(details.subjects) ? details.subjects : []);
  const facts = [
    details.subtitle ? [t('books.page.subtitle'), String(details.subtitle)] : null,
    Number(details.pages) > 0 ? [t('books.page.pages'), t('books.page.pagesValue', { n: Number(details.pages) })] : null,
    Number(details.editions) > 0 ? [t('books.page.editions'), num(Number(details.editions))] : null,
    ids.isbn ? [t('books.page.isbn'), String(ids.isbn)] : null,
  ].filter((f) => f !== null);
  return (
    <section class="book" aria-labelledby="book-about">
      {(facts.length > 0 || subjects.length > 0) && <h2 class="section-title book__head" id="book-about">{t('books.page.about')}</h2>}
      {facts.length > 0 && (
        <dl class="book__facts">
          {facts.map(([k, v]) => <div key={k} class="book__fact"><dt class="caption muted">{k}</dt><dd class="body">{v}</dd></div>)}
        </dl>
      )}
      {subjects.length > 0 && (
        <div class="book__subjects" role="group" aria-label={t('books.page.subjects')}>
          {subjects.map((s) => <span key={s} class="sy-tag label book__subject">{s}</span>)}
        </div>
      )}
      <Audiobook title={title} />
    </section>
  );
}

/** Its free audiobook (3.1.4), looked for when asked. @param {{ title: any }} props */
function Audiobook({ title }) {
  const [state, setState] = useState(/** @type {'idle' | 'looking' | 'done' | 'failed'} */ ('idle'));
  const [found, setFound] = useState(/** @type {SearchResult[]} */ ([]));
  const [following, setFollowing] = useState(/** @type {Record<string, 'busy' | 'yes'>} */ ({}));
  async function look() {
    setState('looking');
    try {
      const rows = await audiobooksOf({ name: title.name, creator: title.creator });
      const had = await Promise.all(rows.map((r) => library.query('feeds.byUrl', { url: normalizeFeedUrl(r.feedUrl) }).catch(() => null)));
      setFollowing(Object.fromEntries(rows.flatMap((r, i) => (had[i] && !had[i].trashedAt && had[i].status !== 'Unsubscribed' ? [[r.feedUrl, /** @type {const} */ ('yes')]] : []))));
      setFound(rows);
      setState('done');
    } catch { setState('failed'); }
  }
  async function follow(/** @type {SearchResult} */ r) {
    setFollowing((f) => ({ ...f, [r.feedUrl]: 'busy' }));
    try {
      // Detected as Books, a LibriVox audiobook, as if it were followed from Add.
      const done = await library.request('subscribe', { url: r.feedUrl }, { write: true });
      if (done?.ok || done?.already) {
        setFollowing((f) => ({ ...f, [r.feedUrl]: 'yes' }));
        if (done.ok) notify(t('books.page.followed', { name: r.name }), { kind: 'ok', href: `/feeds/${encodeURIComponent(done.key)}` });
      } else {
        setFollowing((f) => { const n = { ...f }; delete n[r.feedUrl]; return n; });
        notify(done?.reason ?? t('books.page.audiobookFailed'), { kind: 'warn' });
      }
    } catch {
      setFollowing((f) => { const n = { ...f }; delete n[r.feedUrl]; return n; });
      notify(t('books.page.audiobookFailed'), { kind: 'warn' });
    }
  }
  return (
    <div class="book__audio">
      <h3 class="label book__audioHead">{t('books.page.audiobook')}</h3>
      {state === 'idle' && (
        <>
          <p class="caption muted">{t('books.page.audiobookText')}</p>
          <button class="sy-btn label" type="button" onClick={look}><Icon name="search" />{t('books.page.findAudiobook')}</button>
        </>
      )}
      {state === 'looking' && <p class="caption muted" role="status">{t('books.page.looking')}</p>}
      {state === 'failed' && <p class="caption muted" role="status">{t('books.page.audiobookFailed')} <button class="sy-btn sy-btn--quiet label" type="button" onClick={look}>{t('books.page.findAudiobook')}</button></p>}
      {state === 'done' && !found.length && <p class="caption muted" role="status">{t('books.page.noAudiobook')}</p>}
      {state === 'done' && found.length > 0 && (
        <ul class="book__readings">
          {found.map((r) => (
            <li key={r.feedUrl} class="book__reading">
              {r.image ? <img class="add__art" src={r.image} alt="" width="48" height="48" loading="lazy" referrerpolicy="no-referrer" /> : <span class="add__art" />}
              <div class="add__about">
                <div class="item-title">{r.name}</div>
                <div class="meta add__meta">{r.by && <span>{r.by}</span>}{r.detail && <span>{r.detail}</span>}</div>
              </div>
              {following[r.feedUrl] === 'yes'
                ? <span class="label muted book__following"><Icon name="check" />{t('books.page.following')}</span>
                : <button class="sy-btn label" type="button" disabled={following[r.feedUrl] === 'busy'} aria-label={t('books.page.followOf', { name: r.name })} onClick={() => follow(r)}><Icon name="plus" />{t('books.page.follow')}</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
