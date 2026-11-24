// A page's HTML as an inert document (never attached, scripts never run), through the one
// `seymour-inert` Trusted Types policy the page may make (security/csp.js). The full-text
// extractor and Add's episode reader both read pages this way.

/** @type {{ createHTML: (s: string) => any } | null} */ let inert = null;
function inertPolicy() {
  if (inert) return inert;
  const tt = /** @type {any} */ (globalThis).trustedTypes;
  inert = tt?.createPolicy ? tt.createPolicy('seymour-inert', { createHTML: (/** @type {string} */ s) => s }) : { createHTML: (/** @type {string} */ s) => s };
  return /** @type {{ createHTML: (s: string) => any }} */ (inert);
}

/** HTML that will only ever be read as an inert document (the map's attribution, app/EventMap.jsx). @param {string} html */
export const inertHTML = (html) => inertPolicy().createHTML(html);

/** The HTML as a document to read from. @param {string} html */
export const inertDocument = (html) => new DOMParser().parseFromString(inertPolicy().createHTML(html), 'text/html');
