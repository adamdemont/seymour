// Trusted Types (docs/security.md, "What the page may do"): under Seymour's policy a
// script address can only be set through the `seymour-url` policy, and HTML only through
// the sanitizer's `seymour-item` policy (app/components/ItemText.jsx). This is the one
// place a script address is made, and it only ever names Seymour's own files.

/** @type {{ createScriptURL: (s: string) => any } | null} */
let policy = null;

/** @returns {{ createScriptURL: (s: string) => any }} */
function urlPolicy() {
  if (policy) return policy;
  const tt = /** @type {any} */ (globalThis).trustedTypes;
  const create = (/** @type {string} */ url) => {
    const u = new URL(url, location.href);
    if (u.origin !== location.origin) throw new Error(`Seymour only runs its own scripts, not ${u.origin}`);
    return u.href;
  };
  const made = tt?.createPolicy ? tt.createPolicy('seymour-url', { createScriptURL: create }) : { createScriptURL: create };
  policy = made;
  return made;
}

/** A worker or script address, checked to be Seymour's own. */
export const scriptURL = (/** @type {string | URL} */ url) => urlPolicy().createScriptURL(String(url));
