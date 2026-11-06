// Announcements for screen readers (0.8.17, Accessibility → Announce changes): what
// changes out of sight, said in a polite live region (app/App.jsx draws it). New items
// already have their notice, which is read as it appears; Brief adds sync and downloads
// in a few words, Detailed with what they were. Off by default.

import { signal, effect } from '@preact/signals';
import { t } from './catalog.js';
import { setting } from './settings.js';
import { kept, offlineState } from './offline.js';
import { library } from './library.js';

/** What the live region says now. */
export const spoken = signal('');
const unread = kept.value;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;

/** Says something, unless announcements are off. The same words twice are said twice. */
export function announce(/** @type {string} */ text) {
  if (!text || setting('announce') === 'off') return;
  spoken.value = '';
  clearTimeout(timer);
  timer = setTimeout(() => { spoken.value = text; }, 60);
}
const detailed = () => setting('announce') === 'detailed';

async function nameOf(/** @type {string} */ key) {
  const row = await library.query('items.one', { key }).catch(() => null);
  return row?.name ?? '';
}

let started = false;
export function startAnnouncing() {
  if (started || !library) return;
  started = true;
  // Downloads: a copy that finishes saving, or fails.
  /** @type {Map<string, string | null> | null} */ let before = null;
  effect(() => {
    if (kept.value === unread) return; // not read from the library yet: what's there then isn't news
    const now = new Map([...kept.value.keys()].map((k) => [k, offlineState(k)]));
    const was = before;
    before = now;
    if (!was) return;
    for (const [key, state] of now) {
      const prev = was.get(key);
      if (state === prev || (state !== 'kept' && state !== 'failed')) continue;
      if (prev !== 'saving' && prev !== undefined) continue;
      const say = state === 'kept' ? 'saved' : 'saveFailed';
      if (detailed()) nameOf(key).then((name) => announce(name ? t(`announce.${say}Named`, { name }) : t(`announce.${say}`)));
      else announce(t(`announce.${say}`));
    }
  });
  // Sync: each time it finishes, and when it stops with a problem.
  /** @type {{ at: unknown, error: unknown } | null} */ let last = null;
  const read = async () => {
    const s = await library.query('sync.status').catch(() => null);
    if (!s) return;
    const was = last;
    last = { at: s.syncedAt, error: s.error };
    if (!was || !s.folder) return;
    if (s.error && s.error !== was.error) announce(t('announce.syncProblem'));
    else if (!s.error && s.syncedAt !== was.at) announce(detailed() && s.outbox ? t('announce.syncedWaiting', { n: s.outbox }) : t('announce.synced'));
  };
  library.onChange((tables) => { if (tables.includes('SyncState')) read(); });
  effect(() => { if (library.state.value.open) read(); });
}
