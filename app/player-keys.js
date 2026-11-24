// The players' keys (0.15.2), as YouTube has them, so the same hands work in both: space or
// k plays and pauses, j and l go back and on by your skip intervals, ← and → by 5 seconds,
// < and > change the speed, and t goes to the transcript; on a video, f is full screen and c
// the captions. Only on the player's own page, so a list's j and k stay the list's.

import { useEffect, useRef } from 'preact/hooks';
import { singleKeys } from './rows.js';

const typing = (/** @type {EventTarget | null} */ el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * What a key does on a player's page, by its name: ' ' is passed as 'k'. One listener for the
 * page's life, reading the latest of what each key does.
 * @param {Record<string, () => void>} acts
 */
export function usePlayerKeys(acts) {
  const latest = useRef(acts);
  latest.current = acts;
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return;
      // Space on a button presses the button.
      if (e.key === ' ' && /** @type {HTMLElement} */ (e.target)?.closest?.('button, a, summary, [role="button"]')) return;
      if (e.key.length === 1 && e.key !== ' ' && !singleKeys()) return;
      const act = latest.current[e.key === ' ' ? 'k' : e.key];
      if (!act) return;
      e.preventDefault();
      act();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

/** The next speed up or down the list, from where you are. @param {number[]} speeds @param {number} now @param {1 | -1} by */
export function nextSpeed(speeds, now, by) {
  const at = speeds.findIndex((s) => s >= now - 0.001);
  const i = at < 0 ? speeds.length - 1 : at;
  return speeds[Math.max(0, Math.min(speeds.length - 1, (speeds[i] > now + 0.001 && by > 0 ? i - 1 : i) + by))];
}
