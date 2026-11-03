// The page's sanitizer (security/sanitize.js) made once, with DOMPurify on this window.
// Items are cleaned here when they arrive, so the library holds sanitized HTML with the
// original image addresses, and cleaned again by ItemText when shown (the backstop, and
// where the image proxy is applied).

import DOMPurify from 'dompurify';
import { createSanitizer } from '../security/sanitize.js';

/** @type {ReturnType<typeof createSanitizer> | null} */
let sanitizer = null;

export function sanitizer$() {
  if (!sanitizer) sanitizer = createSanitizer(DOMPurify, window);
  return sanitizer;
}

/**
 * Sanitized HTML as a string, for the library. Returns null for nothing.
 * @param {string | null | undefined} html
 * @param {string | null} base the item's link, for relative addresses
 * @returns {{ html: string | null, trackers: number, text: string }}
 */
export function cleanForLibrary(html, base) {
  if (!html || !html.trim()) return { html: null, trackers: 0, text: '' };
  const r = sanitizer$().item(html, { base, image: (/** @type {string} */ u) => u });
  const out = String(r.html);
  const text = out.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  return { html: out || null, trackers: r.trackers, text };
}

/** Words in a text, for reading time. */
export const wordCount = (/** @type {string} */ text) => (text ? text.split(/\s+/).filter(Boolean).length : 0);
