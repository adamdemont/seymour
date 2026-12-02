// The Send feedback sheet's note (app/FeedbackSheet.jsx): the details shown before it goes,
// and the email from the person's own email app when the relay doesn't pass notes on.
// Apart from core/feedback.js so the first download doesn't carry them.

import { t } from './catalog.js';
import { browserWords, builtWords, FEEDBACK_ADDRESS } from './feedback.js';

/**
 * What goes with a note when the person leaves "Include these details" on, line by line,
 * shown to them in the sheet before anything is sent. No library, no device number.
 * @param {{ screen: string, ua?: string, version?: string, builtAt?: number, installed?: boolean, size?: string }} o
 */
export function feedbackDetails({ screen, ua = globalThis.navigator?.userAgent ?? '', version = __APP_VERSION__, builtAt = __BUILT_AT__, installed = false, size = '' }) {
  return [
    `Seymour ${version}, built ${builtWords(builtAt)}`,
    browserWords(ua) + (installed ? ', installed as an app' : ''),
    size && `Screen size: ${size}`,
    `Screen: ${screen}`,
  ].filter(Boolean);
}

/** The email from the person's own email app: their note, then the details they kept. @param {string} note @param {string[]} details */
export function feedbackMailto(note, details) {
  const body = [note.trim(), details.length ? `--\n${details.join('\n')}` : ''].filter(Boolean).join('\n\n') + '\n';
  return `mailto:${FEEDBACK_ADDRESS}?subject=${encodeURIComponent(t('frame.feedback.subject'))}&body=${encodeURIComponent(body)}`;
}

