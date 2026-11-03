// The module registry (docs/architecture.md, "What a module is"). Every module's manifest
// loads with the app; its parts load when first needed. The core asks the registry
// questions ("which type is this feed?", "how does an Episode row look?") and never
// imports a module itself; modules never import each other (scripts/rules.test.js).

/**
 * @typedef {object} FeedTypePlug
 * @property {string} type a Feeds.FeedType: Blogs, Podcasts...
 * @property {string} itemType the type its items take: Article, Episode...
 * @property {number} [priority] higher runs first when detecting; the fallback is 0
 * @property {(about: DetectAbout) => string | null} detect the reason it's this type, in plain words, or null
 *
 * @typedef {object} DetectAbout
 * @property {string} url the feed's address
 * @property {import('./feed-parse.js').ParsedFeed} feed
 *
 * @typedef {object} ItemTypePlug
 * @property {string} type
 * @property {string} later the catalog key of its "later" wording: Read later, Listen later...
 *
 * @typedef {object} Module
 * @property {string} id the module's number on the Features tab: '1.1'
 * @property {string} name
 * @property {string[]} reliesOn other modules it needs, by number
 * @property {string[]} services relay routes it calls (Services tab)
 * @property {boolean} premium
 * @property {FeedTypePlug[]} feedTypes
 * @property {ItemTypePlug[]} itemTypes
 * @property {Record<string, import('./catalog.js').Entry>} [catalog] its words
 */

/** @type {Map<string, Module>} */
const modules = new Map();

/** @param {Module} m */
export function registerModule(m) {
  if (modules.has(m.id)) throw new Error(`module ${m.id} registered twice`);
  for (const dep of m.reliesOn) if (!modules.has(dep)) throw new Error(`module ${m.id} relies on ${dep}, which isn't registered`);
  modules.set(m.id, m);
  return m;
}

export const allModules = () => [...modules.values()];

/** Every feed type a module adds, most specific first. */
export function feedTypes() {
  return allModules().flatMap((m) => m.feedTypes).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

export const feedType = (/** @type {string} */ type) => feedTypes().find((f) => f.type === type) ?? null;

/**
 * Which type a feed looks like (0.4.7, 0.4.8): the first module that recognizes it, with
 * its reason in plain words. Detection only suggests; the person confirms.
 * @param {DetectAbout} about
 * @returns {{ type: string, itemType: string, reason: string }}
 */
export function detectType(about) {
  for (const f of feedTypes()) {
    const reason = f.detect(about);
    if (reason) return { type: f.type, itemType: f.itemType, reason };
  }
  const first = feedTypes()[0];
  if (!first) throw new Error('no modules registered');
  return { type: first.type, itemType: first.itemType, reason: '' };
}

/** The words every registered module adds, for the catalog. */
export function moduleWords() {
  return Object.assign({}, ...allModules().map((m) => m.catalog ?? {}));
}

/** For tests: forget every module. */
export function resetModules() { modules.clear(); }
