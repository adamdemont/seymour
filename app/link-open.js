// Links inside what you read (0.14.3): to the site in a new tab, as before; in Seymour's
// preview (the page's article in a sheet, nothing kept until you say); or in the reader
// (the page kept under Added by you and opened). Settings, Reading picks the way, and a site
// can have its own (reading.linkSites, by host). Ctrl- or Cmd-click, a middle click, and
// pictures always do what they do.

import { signal } from '@preact/signals';
import { pref } from './prefs.js';

/** The link being previewed, or null. */
export const linkPreview = signal(/** @type {{ url: string } | null} */ (null));

/** A link's host without www., or ''. @param {string} url */
export function hostOf(url) {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return ''; }
}

/** How a link opens: 'browser', 'preview' or 'reader'. @param {string} url */
export function linkMode(url) {
  const sites = /** @type {Record<string, string>} */ (pref('reading.linkSites') ?? {});
  const way = sites[hostOf(url)] ?? pref('reading.links') ?? 'browser';
  return way === 'preview' || way === 'reader' ? way : 'browser';
}

/**
 * A click or Enter on a link in what you read: handled here, unless it goes to the site.
 * @param {MouseEvent | KeyboardEvent} e @param {HTMLAnchorElement} a
 * @returns {boolean} whether it was handled
 */
export function openLink(e, a) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || (e instanceof MouseEvent && e.button !== 0)) return false;
  const url = a.href;
  if (!/^https?:/i.test(url) || new URL(url).origin === location.origin) return false;
  const way = linkMode(url);
  if (way === 'browser') return false;
  e.preventDefault();
  if (way === 'preview') linkPreview.value = { url };
  else import('./LinkPreview.jsx').then((m) => m.readHere(url)).catch(() => window.open(url, '_blank', 'noopener,noreferrer'));
  return true;
}
