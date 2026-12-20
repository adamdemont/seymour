// Reading text in scans (app/ocr.js): the start of Tesseract's worker. Seymour's pages and
// workers run under Trusted Types, so a script address must come through Seymour's own
// policy; this lets Tesseract's worker load its engine, and only from Seymour's own /ocr/.
// @ts-nocheck: a classic worker script, outside the app's modules.
(() => {
  const own = (url) => {
    const u = new URL(url, self.location.href);
    if (u.origin !== self.location.origin || !u.pathname.startsWith('/ocr/')) throw new Error('Seymour only runs its own scripts');
    return u.href;
  };
  const policy = self.trustedTypes && self.trustedTypes.createPolicy ? self.trustedTypes.createPolicy('seymour-url', { createScriptURL: own }) : { createScriptURL: own };
  const load = self.importScripts.bind(self);
  self.importScripts = (...urls) => load(...urls.map((u) => policy.createScriptURL(String(u))));
  self.importScripts('/ocr/worker.min.js');
})();
