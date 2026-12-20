// Reading text in scans (Files, December 20): Tesseract (Apache-2.0) reads the words in a photo of
// a page, on this device, in a worker. Its engine and English come from Seymour's own /ocr/ files
// (scripts/build.mjs), so the page never leaves the device and nothing loads from anywhere else.
// The first read downloads about 7 MB once; the browser keeps the language after that.

import { scriptURL } from '@core/trusted.js';

/** @type {Promise<Awaited<ReturnType<typeof import('@ocr-engine').default.createWorker>>> | null} */
let started = null;

/** Tesseract's worker, started once and kept for the next page. */
function engine() {
  return (started ??= (async () => {
    const { createWorker } = (await import('@ocr-engine')).default;
    // Tesseract makes its worker with a plain address; Seymour's Trusted Types want one from
    // its own policy, so the worker is made through it, only for this call.
    const Plain = globalThis.Worker;
    /** @type {any} */ (globalThis).Worker = function Worker(/** @type {string} */ url, /** @type {WorkerOptions} */ o) { return new Plain(scriptURL(url), o); };
    try {
      return await createWorker('eng', 1, {
        workerPath: `${location.origin}/ocr/start.js`, corePath: `${location.origin}/ocr/`, langPath: `${location.origin}/ocr`, workerBlobURL: false,
      });
    } finally {
      /** @type {any} */ (globalThis).Worker = Plain;
    }
  })().catch((e) => { started = null; throw e; }));
}

/**
 * The text on pages, read in order, one page's text after another.
 * @param {Blob[]} pages @param {(done: number) => void} [step] called after each page
 * @returns {Promise<string>}
 */
export async function readText(pages, step) {
  const w = await engine();
  /** @type {string[]} */ const out = [];
  for (const [i, page] of pages.entries()) {
    const { data } = await w.recognize(page);
    out.push(String(data?.text ?? '').trim());
    step?.(i + 1);
  }
  return out.filter(Boolean).join('\n\n');
}

export { firstDate, kindOf } from '@core/scan-words.js';
