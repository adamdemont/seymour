// The one place a script address is made, for the browser's Trusted Types rule (security/csp.js). It only ever names Seymour's own files.
let policy = null;
const own = (u) => { const x = new URL(u, document.baseURI); const home = new URL('./', document.baseURI).pathname; if (x.origin !== location.origin || !x.pathname.startsWith(home)) throw new TypeError('Not a Seymour script.'); return x.pathname; };
/** The address of a worker or script, checked to be Seymour's own. */
export const scriptURL = (u) => { policy ??= globalThis.trustedTypes?.createPolicy ? trustedTypes.createPolicy('seymour-url', { createScriptURL: own }) : { createScriptURL: own }; return policy.createScriptURL(String(u)); };
