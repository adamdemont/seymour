// Translate on request (0.14.5, 9.9): with the browser's own translator, on the device
// (Chrome and Edge on a computer have one), never through Seymour's servers or anyone
// else's. Where the browser has none, there's no Translate button. The words are translated
// where they're shown, one paragraph at a time, and Show the original puts them back.

import { getFormatLocale } from '@core/catalog.js';

const api = () => /** @type {any} */ (globalThis).Translator;
const detector = () => /** @type {any} */ (globalThis).LanguageDetector;

/** Whether this browser can translate on the device. */
export const canTranslate = () => typeof api()?.create === 'function';

/** The language this device reads, as a short code ('en'). */
export const myLanguage = () => String(navigator.language || 'en').split('-')[0].toLowerCase();

/** A language's name in the app's words: 'fr' → 'French'. @param {string} code */
export function languageName(code) {
  try { return new Intl.DisplayNames([getFormatLocale()], { type: 'language' }).of(code) ?? code; } catch { return code; }
}

/** A short code from what a feed says ('fr-CA' → 'fr'), or null. @param {string | null | undefined} said */
export const codeOf = (said) => (said ? String(said).split(/[-_]/)[0].toLowerCase() || null : null);

/** The language of some words: as the feed says, else the browser's guess when it's sure. @param {string} text @param {string | null | undefined} said */
export async function languageOf(text, said) {
  const code = codeOf(said);
  if (code) return code;
  const D = detector();
  if (typeof D?.create !== 'function') return null;
  try {
    const d = await D.create();
    const [best] = await d.detect(text.slice(0, 3000));
    d.destroy?.();
    return best && best.confidence >= 0.6 && best.detectedLanguage !== 'und' ? codeOf(best.detectedLanguage) : null;
  } catch { return null; }
}

const BLOCKS = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption, td, th, dd, dt, pre';
const MEDIA = 'img, picture, video, audio, iframe, svg, figure';

/**
 * Translates the words shown in a part of the page, in place. A paragraph is translated
 * whole, so it reads as a sentence; one holding a picture keeps it, its words translated
 * piece by piece around it.
 * @param {HTMLElement} root
 * @param {string} from
 * @param {string} to
 * @returns {Promise<'done' | 'unavailable'>}
 */
export async function translateIn(root, from, to) {
  const T = api();
  const options = { sourceLanguage: from, targetLanguage: to };
  if ((await T.availability(options)) === 'unavailable') return 'unavailable';
  const tr = await T.create(options);
  try {
    let blocks = /** @type {HTMLElement[]} */ ([...root.querySelectorAll(BLOCKS)]).filter((el) => !el.querySelector(BLOCKS));
    if (!blocks.length) blocks = [root];
    for (const el of blocks) {
      if (el.querySelector(MEDIA)) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        /** @type {Text[]} */ const texts = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent?.trim()) texts.push(/** @type {Text} */ (n));
        for (const n of texts) n.textContent = await tr.translate(n.textContent ?? '');
      } else if (el.textContent?.trim()) {
        el.textContent = await tr.translate(el.textContent.trim());
      }
    }
  } finally {
    tr.destroy?.();
  }
  return 'done';
}
