// Send feedback (beta; /beta, "Tell us what you find"): a note, with what helps to
// understand it filled in: when this build was made, the browser, and the screen they were
// on. Nothing about the library goes in it, and nothing is sent until they send it, after
// reading and changing what they like. The Send feedback sheet (app/FeedbackSheet.jsx)
// sends it through the relay when the relay is set up to pass it on by email
// (relay/src/feedback.js); otherwise, and from a link, it's an email from the person's own
// email app to dev@seymourfeeds.com.
// The version is package.json's (1.0.0 from beta, review of November 20), and the build's
// date tells two builds of one version apart.

/** This build, in words: its version and when it was made. @param {string} version @param {number} builtAt */
export const versionWords = (version, builtAt) => t('frame.about.version', { version, built: new Date(builtAt).toISOString().slice(0, 10) });

import { t } from './catalog.js';

export const FEEDBACK_ADDRESS = 'dev@seymourfeeds.com';

/** The browser in a few words, from what it says about itself. @param {string} ua */
export function browserWords(ua) {
  const name = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Another browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const v = (ua.match(/(?:Edg|SamsungBrowser|Firefox|Chrome|Version)\/(\d+)/) ?? [])[1];
  return [name + (v ? ` ${v}` : ''), os].filter(Boolean).join(' on ');
}

/**
 * The mailto: address that starts the email.
 * @param {{ screen: string, ua?: string, version?: string, builtAt?: number, installed?: boolean }} o
 */
export function feedbackHref({ screen, ua = globalThis.navigator?.userAgent ?? '', version = __APP_VERSION__, builtAt = __BUILT_AT__, installed = false }) {
  const body = t('frame.feedback.body', { version, built: builtWords(builtAt), browser: browserWords(ua) + (installed ? t('frame.feedback.installed') : ''), screen });
  return `mailto:${FEEDBACK_ADDRESS}?subject=${encodeURIComponent(t('frame.feedback.subject'))}&body=${encodeURIComponent(body)}`;
}

export const builtWords = (/** @type {number} */ builtAt) => `${new Date(builtAt).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/** Whether Seymour runs as an installed app here. */
export const installed = () => Boolean(globalThis.matchMedia?.('(display-mode: standalone)').matches || /** @type {any} */ (globalThis.navigator)?.standalone);
