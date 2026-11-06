// The Posts list as a timeline (2.1.1): each post whole, one under the other, compact or
// comfortable (Timeline layout), the list's own layout for posts (core/modules.js,
// ItemTypePlug.ownLayout). A post opens in the reader with a click or Enter anywhere but
// its links and buttons; one scrolled up past the top of the list is marked read (Mark
// posts read when scrolled past). It's a feed for screen readers: each post an article in
// the list, its position and the list's size said.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { navigate } from '../../core/router.js';
import { useQuery } from '../../core/use-query.js';
import { markRead } from '../../core/actions.js';
import { Post } from './Post.jsx';

const READ_AFTER_MS = 400;

/**
 * Marks posts read as they're scrolled up past the top of the list. Only what was seen
 * counts: a post has to have been on screen first, and be unread.
 * @param {{ current: HTMLElement | null }} box
 * @param {string} keys the posts on screen
 */
function useReadWhenScrolledPast(box, keys) {
  useEffect(() => {
    const el = box.current;
    if (!el || setting('social_scroll_read') === false || typeof IntersectionObserver === 'undefined') return;
    const root = /** @type {HTMLElement | null} */ (el.closest('.list'));
    const seen = new Set();
    /** @type {Set<string>} */ const due = new Set();
    /** @type {ReturnType<typeof setTimeout> | null} */ let timer = null;
    const flush = () => { timer = null; const list = [...due]; due.clear(); if (list.length) markRead(list, true); };
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const node = /** @type {HTMLElement} */ (e.target);
        const key = node.dataset.key ?? '';
        if (e.isIntersecting) { seen.add(key); continue; }
        const top = e.rootBounds?.top ?? 0;
        if (seen.has(key) && node.dataset.unread === 'true' && e.boundingClientRect.bottom <= top) {
          due.add(key);
          timer ??= setTimeout(flush, READ_AFTER_MS);
        }
      }
    }, { root, threshold: 0 });
    for (const node of el.querySelectorAll('[data-key]')) watch.observe(node);
    return () => { watch.disconnect(); if (timer) clearTimeout(timer); flush(); };
  }, [keys, setting('social_scroll_read')]);
}

/** @param {{ rows: any[], hrefOf: (row: any) => string, selected: string | null, label: string }} props */
export default function Timeline({ rows, hrefOf, selected, label }) {
  const keys = rows.map((r) => r.key);
  const joined = keys.join(' ');
  const q = useQuery('social.posts', { keys });
  const bodies = new Map(/** @type {any[]} */ (q.result.value ?? []).map((b) => [b.key, b]));
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  useReadWhenScrolledPast(box, joined);
  const roomy = setting('social_timeline') === 'comfortable';
  const open = (/** @type {Event} */ e, /** @type {any} */ row) => {
    if (e.target instanceof Element && e.target.closest('a, button, input, summary')) return;
    navigate(hrefOf(row));
  };
  return (
    <div class={`timeline timeline--${roomy ? 'comfortable' : 'compact'}`} role="feed" aria-label={label} aria-busy={q.loading.value ? 'true' : 'false'} ref={box}>
      {rows.map((row, i) => {
        const body = bodies.get(row.key);
        return (
          <article key={row.key} class={`timeline__post${row.unread ? ' is-unread' : ''}${row.key === selected ? ' is-selected' : ''}`} data-type="social" data-key={row.key} data-unread={row.unread ? 'true' : 'false'}
            tabIndex={0} aria-posinset={i + 1} aria-setsize={rows.length} aria-labelledby={`post-${i}`} aria-current={row.key === selected ? 'true' : undefined}
            onClick={(e) => open(e, row)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(e, row); }}>
            <span class="sy-unread" role="img" aria-label={row.unread ? t('items.unreadMark') : t('items.readMark')} />
            <Post row={{ ...row, ...(body ?? { content: row.snippet }) }} href={hrefOf(row)} headingId={`post-${i}`} />
          </article>
        );
      })}
    </div>
  );
}
