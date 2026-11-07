// The module registry (docs/architecture.md, "What a module is"). Every module's manifest
// loads with the app; its parts load when first needed. The core asks the registry
// questions ("which type is this feed?", "how does an Episode play?") and never
// imports a module itself; modules never import each other (scripts/rules.test.js).

import { signal } from '@preact/signals';
import { addQueries } from './queries.js';

/**
 * @typedef {object} FeedTypePlug
 * @property {string} type a Feeds.FeedType: Blogs, Podcasts...
 * @property {string} itemType the type its items take: Article, Episode...
 * @property {number} [priority] higher runs first when detecting; the fallback is 0
 * @property {(about: DetectAbout) => string | null} detect the reason it's this type, in plain words, or null
 * @property {() => Promise<{ default: any }>} [feedSettings] its part of a feed's settings (a component given { feed })
 *
 * @typedef {object} RefineAbout what a refinement is told about the feed an item came in
 * @property {string} itemType the type the feed's items take: Article, Release...
 * @property {string | null} platform the feed's platform (Feeds.Platform), if it has one
 * @property {string} [feedType] the feed's type, where two share an item type (Alerts and Status, both Alert)
 *
 * @typedef {object} DetectAbout
 * @property {string} url the feed's address
 * @property {import('./feed-parse.js').ParsedFeed} feed
 *
 * @typedef {object} ItemTypePlug
 * @property {string} type
 * @property {string} later the catalog key of its "later" wording: Read later, Listen later...
 * @property {() => Promise<{ default: any }>} [reader] its part of the reader, above the text (a component given { item })
 * @property {() => Promise<{ default: PlayerPlug }>} [player] how its items play in the core's player (core/player.js)
 * @property {string[]} [downloads] the formats its items download as, the default first (core/formats.js, FORMATS); the core's own choice when not given
 * @property {string} [downloadSetting] its Default download format setting, whose format the Download dialog offers first
 * @property {() => Promise<{ default: (item: any) => Promise<any> }>} [downloadAs] what its download holds, when that's more than
 *   the item's own words (2.1.1: a post's whole thread): the item (items.one) with its words replaced, loaded when one's made
 * @property {string} [snippetSetting] its setting for how much of its summary a card shows: hidden, two (lines) or whole (a paper's abstract)
 * @property {boolean} [timed] its items carry a start and end of their own (an alert's onset and expiry), so a start time doesn't make one an Event
 * @property {string} [bandSetting] its setting for a color band by severity on its rows and cards (Items.Severity)
 * @property {string} [openFirstSetting] its setting for listing open items (no end yet, or an end still ahead) before the rest
 * @property {boolean} [gallery] its list can be a gallery, pictures only (2.3.1: Images)
 * @property {string} [layoutSetting] its setting for the layout its list opens in, until you pick one for it
 * @property {string} [gallerySizeSetting] its setting for the gallery's tile size: small, medium or large
 * @property {{ id: string, part: () => Promise<{ default: any }> }} [ownLayout] a layout of its own its list offers beside
 *   the core's (2.1.1: Social's timeline), drawn by its part: a component given { rows, hrefOf, selected, label }
 * @property {boolean} [ownText] its reader part shows the item's words itself (a post, with its thread): the core's title is
 *   for screen readers only, and it fetches no full article
 * @property {boolean} [thumbnails] its rows show their picture in the Table and List layouts too (a video's thumbnail)
 * @property {string} [layout] the layout its list opens in until you pick one for it (0.7.2: Cards for videos)
 * @property {boolean} [ownImage] its reader part shows the item's picture itself, so the core leaves out its lead picture
 * @property {(row: any) => string | null} [external] where a Ctrl, Cmd or Shift-click on its row goes instead of a new Seymour tab (a video's page on YouTube)
 * @property {() => Promise<{ default: (rows: any[]) => unknown }>} [lists] told which of its items a list is showing (DeArrow's titles, core/shown.js), loaded when one first shows
 *
 * @typedef {object} PlayOptions
 * @property {number} speed percent: 100 is as recorded
 * @property {number} skipStart seconds left out at the start
 * @property {number} skipEnd seconds left out at the end
 * @property {boolean} playNext play what comes next when this ends
 * @property {boolean} autoplay start as soon as the reader opens it
 * @property {'large' | 'small'} size the docked player's size
 *
 * @typedef {{ start: number, title: string, url?: string | null, image?: string | null }} Chapter
 *
 * @typedef {object} PlayerPlug what a type's player part answers (all optional)
 * @property {(item: any, settings: (key: string) => unknown) => Partial<PlayOptions>} [options]
 * @property {(url: string, item: any) => string} [address] the address to play from
 * @property {(item: any) => Promise<string | null | false>} [next] the next item's key; null lets the core choose; false stops
 * @property {(item: any) => unknown} [started] it began playing (not on resuming after a pause)
 * @property {(item: any) => unknown} [finished] it played to its end
 * @property {(item: any) => Promise<Chapter[]>} [chapters]
 * @property {(item: any, percent: number) => Promise<boolean>} [setSpeed] keeps a new speed as the podcast's own, if it has one; false lets the core keep it in Playback
 * @property {any} [Extras] its controls in the docked player (a component given { item })
 *
 * @typedef {{ name: string, by: string | null, feedUrl: string, image: string | null, count: number | null, detail?: string | null }} SearchResult
 *   count: a podcast's episodes; detail: anything else worth a line (a project's stars, a package's registry and latest version)
 *
 * @typedef {object} SearchPlug a "find by name" source in Add (0.4.5)
 * @property {string} id
 * @property {() => string} label its tab's name, from its catalog
 * @property {string} [service] the service it needs (Connections): shown only when that's on, not paused, and has its key if it needs one
 * @property {boolean} [lazy] asked only once its tab is chosen, so the words go only to the sites looked at (5.1.2)
 * @property {() => string} [credit] a line under its results, for data that asks to be credited (ecosyste.ms)
 * @property {() => Promise<{ default: { search: (words: string) => Promise<SearchResult[]> } }>} run its search, loaded when first used
 *
 * @typedef {'want' | 'doing' | 'paused' | 'done' | 'dropped'} ListId a list in the Entertainment tab (3.0.3)
 *
 * @typedef {{ sourceId: string, kind: string, name: string, creator: string | null, releaseDate: string | null, description: string | null,
 *   imageUrl: string | null, url: string | null, externalIds?: Record<string, string>, details?: Record<string, unknown>, line?: string | null }} FoundTitle
 *   a title as a source gives it (3.0.2); kind is Titles.TitleKind: Book, Audiobook...; url its page at the source;
 *   details what only its section has (Titles.Details: pages, subjects...); line a line for its result in Find a title
 *
 * @typedef {object} TitleSourcePlug where a section's titles are found (3.0.2): Open Library, TMDB...
 * @property {string} id Titles.Source, as the library keeps it: 'Open Library'
 * @property {() => string} label its tab's name in Find a title, from its catalog
 * @property {string} [service] the Connections service it uses: off, its tab goes
 * @property {() => Promise<{ default: { search: (words: string) => Promise<FoundTitle[]>, refresh?: (sourceId: string) => Promise<FoundTitle | null> } }>} run
 *   its search (and a title's details again), loaded when first used
 * @property {boolean} [feeds] what it finds are feeds to follow (3.5: podcasts): a result's url is its feed's address, and adding
 *   one subscribes to it, the title being the feed's
 * @property {(sourceId: string) => string | null} [follow] the address of the feed a title's new releases arrive in (3.0.5): a
 *   fileless platform's page (an artist's at MusicBrainz); null for a title that can't be followed
 *
 * @typedef {(found: FoundTitle, list: ListId | null) => Promise<string>} AddTitle puts a title a source found on a list, as Find a
 *   title does, and answers its key: given to a section's part of a title's page
 *
 * @typedef {object} TitleSectionPlug a section of the Entertainment tab (3.0.1): Books, Movies...
 * @property {string} section Titles.Section: 'Books'
 * @property {string} slug its address, /entertainment/<slug>: 'books'
 * @property {string} icon its icon: 'type-books'
 * @property {() => string} label its name, from its catalog
 * @property {Record<ListId, () => string>} lists its lists' names: Want to Read, Reading, On hold, Read, Dropped (3.0.3)
 * @property {string} [feedType] its titles are the feeds of this type you follow (3.5, 3.10: podcasts, channels), each a title
 *   from its feed (Titles.Source Feed), made when the tab opens, to give a list, a rating and notes
 * @property {string} [kind] the Titles.TitleKind those feeds' titles take: Podcast, Channel
 * @property {() => string} [empty] what its empty section says, when it has more to say than Find a title (Follow a channel in Add)
 * @property {() => string} [hint] what Find a title takes, in its box: "Title, author or ISBN"
 * @property {TitleSourcePlug[]} sources where its titles are found, in Find a title's order
 * @property {() => Promise<{ default: any }>} [titlePart] its part of a title's page, below its details (a component given
 *   { title, add }: add(found, list) puts a title its source found on a list, as Find a title does, and answers its key)
 *
 * @typedef {object} FindResult what a finder found for what was typed in Add
 * @property {string[]} [feeds] feed addresses, the likeliest first
 * @property {'notFound' | 'unavailable'} [error] nothing there, or the service that would know didn't answer
 *
 * @typedef {object} FinderPlug something Add's box recognizes before searching by name (3.10.2: a YouTube handle, ID or address)
 * @property {string} id
 * @property {(text: string) => boolean} recognize cheap, and true only for what it can turn into feeds
 * @property {() => Promise<{ default: { find: (text: string) => Promise<FindResult> } }>} find loaded the first time something is recognized
 *
 * @typedef {object} PlatformPart what a platform fetches beyond the feed file (docs/architecture.md, "Platforms")
 * @property {(items: import('./feed-parse.js').ParsedItem[], platformId: string) => Promise<unknown>} [fill]
 *   fills in, in place, what the feed leaves out of new items (a video's length) before they're written; a failure leaves them as they are
 * @property {(platformId: string) => Promise<{ items: import('./feed-parse.js').ParsedItem[], via: 'Direct' | 'Relay', only?: boolean, feed?: FilelessFeed } | null>} [latest]
 *   the feed's newest items, when the platform reads them better than its file does (2.1.1: Bluesky's and Mastodon's reposts,
 *   replies and pictures): the checker uses them instead of the file, and reads the file when this answers null or fails;
 *   only: they're all the feed's items, named differently from the file's (4.1.3: a site's calendar file for its RSS feed),
 *   so a new feed's first items leave the file's out; feed: the feed's own name and page, for a platform whose feeds have no file
 * @property {(platformId: string, cursor: string | null) => Promise<{ items: import('./feed-parse.js').ParsedItem[], next: string | null, total?: number | null }>} [older]
 *   a page of older items (10.1.1), from the cursor the last page gave (null: the first); next is null on the last page
 * @property {(items: import('./platform-refresh.js').DueItem[]) => Promise<import('./platform-refresh.js').Refreshed[]>} [refresh]
 *   what it filled in or gave, fetched again before the platform's rules say it's too old to keep (core/platform-refresh.js):
 *   the new values of each item it could ask about (columns as a put names them), or gone: true and its details emptied;
 *   an item it couldn't ask about is left out, to be asked about the next day
 *
 * @typedef {{ title: string, link?: string | null, image?: string | null, description?: string | null }} FilelessFeed
 *
 * @typedef {object} PlatformPlug a platform a feed's address names (Feeds.Platform, Feeds.PlatformID)
 * @property {string} id Feeds.Platform: 'YouTube'
 * @property {(url: string) => string | null} recognize the platform's id for a feed address, or null if it isn't one of its feeds
 * @property {boolean} [fileless] its feeds have no file (Feeds.FeedFormat API): the address names the platform's page, and only
 *   `latest` reads them, with no file to fall back on (3.0.5: an artist followed for new releases)
 * @property {() => Promise<{ default: PlatformPart }>} part loaded the first time one of its feeds needs it
 *
 * @typedef {object} ConnectionPlug an outside service on the Connections screen (0.11.1)
 * @property {string} id the service as /api/config and the relay name it: youtube, podcastIndex
 * @property {() => string} name its name, from the catalog
 * @property {() => string} about what Seymour uses it for, in a line
 * @property {() => string} [paused] what waits while it's paused or used up: "Video lengths and channel history"
 * @property {string} [setting] the switch setting that turns it on or off
 * @property {boolean} [keyed] it needs a key: Seymour's on the relay (/api/config says ready), or your own
 * @property {{ secret?: boolean, where: string }} [ownKey] it takes your own key (0.11.2): with a secret too, and the page where you get one
 * @property {() => Promise<{ default: () => Promise<ConnectionResult> }>} [test] what Test asks it, loaded when pressed
 * @property {() => string} [soon] listed but not yet available, and why (Connect your YouTube account, 3.10.9)
 *
 * @typedef {{ code: 'ok' | 'off' | 'paused' | 'notSetUp' | 'rejected' | 'limit' | 'failed', ms: number }} ConnectionResult what a Test found
 *
 * @typedef {object} LinkPlayer a kind of link in an item's text that plays in a module's player (0.7.25)
 * @property {string} attribute the attribute the sanitizer marks those links with (security/sanitize.js): data-seymour-video
 * @property {() => Promise<{ default: (value: string, link: { href: string, text: string }) => Promise<boolean> }>} open
 *   plays it, loaded the first time one is clicked; false when it can't, and the link opens as any other
 *
 * @typedef {object} Module
 * @property {string} id the module's number on the Features tab: '1.1'
 * @property {string} name
 * @property {string[]} reliesOn other modules it needs, by number
 * @property {string[]} services relay routes it calls (Services tab)
 * @property {boolean} premium
 * @property {boolean} [base] the base type every other one falls back to (Blogs): always on
 * @property {() => string} [label] its name on the Modules screen, from its catalog
 * @property {() => string} [about] what it adds, in a line, for the Modules screen
 * @property {ConnectionPlug[]} [connections] the outside services it uses, on the Connections screen
 * @property {FeedTypePlug[]} feedTypes
 * @property {ItemTypePlug[]} itemTypes
 * @property {import('./settings.js').SettingDef[]} [settings] its settings with their defaults, in its own sections or the core's
 * @property {string[]} [sections] Settings sections of its own, after the core's
 * @property {LinkPlayer[]} [linkPlayers] links in an item's text it plays in Seymour rather than opening (0.7.25)
 * @property {Record<string, { label: () => string, href: string }[]>} [links] outside pages a Settings section links to, by section: a service's terms, say
 * @property {SearchPlug[]} [search]
 * @property {TitleSectionPlug[]} [titleSections] its sections of the Entertainment tab (3.0.1)
 * @property {Record<string, () => Promise<{ default: any }>>} [screens] screens of its own, by the route's screen name
 *   (3.0: entertainment, title), each loaded the first time it opens; its tab on the rail shows while it's on
 * @property {FinderPlug[]} [finders]
 * @property {PlatformPlug[]} [platforms]
 * @property {() => Promise<{ default: (item: import('./feed-parse.js').ParsedItem, feed: import('./feed-parse.js').ParsedFeed, about: RefineAbout) => Partial<import('./feed-parse.js').ParsedItem> | null }>} [refine]
 *   what it reads from a format the core already reads (an episode's transcript and chapters, a release's version)
 * @property {Record<string, any>} [queries] its named queries (core/queries.js), run by the library worker
 * @property {() => Promise<{ default: (run: { now: number }) => Promise<unknown> }>} [afterCheck]
 *   what it does after each round of checks, in the tab in charge (expired alerts read and put away, notices for severe ones)
 * @property {Record<string, import('./catalog.js').Entry>} [catalog] its words
 */

/** @type {Map<string, Module>} */
const modules = new Map();

/** @param {Module} m */
export function registerModule(m) {
  if (modules.has(m.id)) throw new Error(`module ${m.id} registered twice`);
  for (const dep of m.reliesOn) if (!modules.has(dep)) throw new Error(`module ${m.id} relies on ${dep}, which isn't registered`);
  if (m.queries) addQueries(m.queries);
  modules.set(m.id, m);
  return m;
}

/* ------------------------------------------------------------------ switching modules off (0.13.1) */

// The modules switched off, from the synced modules_off setting (core/module-switch.js
// keeps this in step with it). Everything the registry answers below comes from the
// modules that are on, so a module that's off takes its types, sidebar entries, settings
// sections, Add sources, platforms and parts with it; its words, queries and settings'
// definitions stay, so its data reads correctly and comes back as it was.
export const modulesOff = signal(/** @type {ReadonlySet<string>} */ (new Set()));

/** Every module Seymour has, on or off. */
export const registeredModules = () => [...modules.values()];

/** The modules that are on. Reading it in a component redraws it when one is switched. */
export const allModules = () => { const off = modulesOff.value; return registeredModules().filter((m) => !off.has(m.id)); };

export const isModuleOn = (/** @type {string} */ id) => modules.has(id) && !modulesOff.value.has(id);

/** The modules that rely on this one, directly or through another, in the order they registered. */
export function dependentsOf(/** @type {string} */ id) {
  const found = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const m of modules.values()) if (!found.has(m.id) && m.reliesOn.some((d) => found.has(d))) { found.add(m.id); grew = true; }
  }
  found.delete(id);
  return registeredModules().filter((m) => found.has(m.id));
}

/** The modules this one relies on, directly or through another. */
export function reliedOnBy(/** @type {string} */ id) {
  const out = new Set();
  const walk = (/** @type {string} */ x) => { for (const d of modules.get(x)?.reliesOn ?? []) if (!out.has(d)) { out.add(d); walk(d); } };
  walk(id);
  return registeredModules().filter((m) => out.has(m.id));
}

/**
 * Which modules are off, as a setting's value says: unknown numbers and the base type are
 * dropped, and a module that relies on one that's off is off too.
 * @param {unknown} value
 * @returns {Set<string>}
 */
export function offFrom(value) {
  const off = new Set((Array.isArray(value) ? value : []).filter((id) => typeof id === 'string' && modules.has(id) && !modules.get(id)?.base));
  for (const id of [...off]) for (const d of dependentsOf(id)) off.add(d.id);
  return off;
}

/** Whether a feed type belongs only to modules that are off (its feeds aren't checked). */
export const feedTypeOff = (/** @type {string} */ type) => registeredModules().some((m) => m.feedTypes.some((f) => f.type === type)) && !allModules().some((m) => m.feedTypes.some((f) => f.type === type));

/** Whether an item type belongs only to modules that are off (its sidebar entry goes). */
export const itemTypeOff = (/** @type {string} */ type) => registeredModules().some((m) => m.itemTypes.some((it) => it.type === type)) && !allModules().some((m) => m.itemTypes.some((it) => it.type === type));

/** Every feed type a module adds, most specific first. */
export function feedTypes() {
  return allModules().flatMap((m) => m.feedTypes).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

export const feedType = (/** @type {string} */ type) => feedTypes().find((f) => f.type === type) ?? null;

/** The item type a module adds by that name, or null. */
export const itemType = (/** @type {string} */ type) => allModules().flatMap((m) => m.itemTypes).find((it) => it.type === type) ?? null;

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

/** The words every registered module adds, for the catalog, on or off. */
export function moduleWords() {
  return Object.assign({}, ...registeredModules().map((m) => m.catalog ?? {}));
}

/** Every setting the modules add, on or off: a module that's off keeps its values. */
export const moduleSettings = () => registeredModules().flatMap((m) => m.settings ?? []);

/** Settings sections of the modules' own, in the order they registered. */
export const moduleSections = () => allModules().flatMap((m) => m.sections ?? []);
/** The kinds of link in an item's text that play in Seymour (0.7.25). */
export const linkPlayers = () => allModules().flatMap((m) => m.linkPlayers ?? []);
/** The outside pages a Settings section links to (a service's terms and privacy policy). */
export const sectionLinks = (/** @type {string} */ section) => allModules().flatMap((m) => m.links?.[section] ?? []);

/** Every "find by name" source, in the order the modules registered. */
export const searchSources = () => allModules().flatMap((m) => m.search ?? []);

/** A module's number as parts to sort by: 3.10 after 3.5. */
const numberOf = (/** @type {string} */ id) => id.split('.').map(Number);
const byNumber = (/** @type {Module} */ a, /** @type {Module} */ b) => { const [x, y] = [numberOf(a.id), numberOf(b.id)]; return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0); };

/** The Entertainment tab's sections (3.0.1), in their modules' order on the Features tab: Books, Music, Podcasts, Video. */
export const titleSections = () => allModules().slice().sort(byNumber).flatMap((m) => m.titleSections ?? []);

/** A module's screen by the route's screen name (3.0: the Entertainment tab), or null when no module that's on has it. */
export const moduleScreen = (/** @type {string} */ name) => allModules().find((m) => m.screens?.[name])?.screens?.[name] ?? null;

/** The finder that recognizes what was typed in Add (3.10.2), or null. */
export const finderFor = (/** @type {string} */ text) => allModules().flatMap((m) => m.finders ?? []).find((f) => { try { return f.recognize(text); } catch { return false; } }) ?? null;

/** The platform a feed's address names, with its id there (Feeds.Platform, Feeds.PlatformID), or null. */
export function platformOf(/** @type {string} */ url) {
  for (const p of allModules().flatMap((m) => m.platforms ?? [])) {
    try { const id = p.recognize(url); if (id) return { platform: p.id, platformId: id }; } catch { /* not its address */ }
  }
  return null;
}

/** The platform a module adds by its Feeds.Platform name, or null (its module is off, or there's none). */
export const platformNamed = (/** @type {string | null | undefined} */ id) => allModules().flatMap((m) => m.platforms ?? []).find((p) => p.id === id) ?? null;

/** A platform's part, by its Feeds.Platform name; null when no module has it. @returns {Promise<PlatformPart | null>} */
export const platformPart = (/** @type {string | null | undefined} */ id) => loadPart(allModules().flatMap((m) => m.platforms ?? []).find((p) => p.id === id)?.part);

/* ------------------------------------------------------------------ parts, loaded when first needed */

/** @type {Map<Function, Promise<any>>} */
const loading = new Map();

/**
 * A module's part, loaded once however often it's asked for. Resolves to the part's
 * default export, or null when there's no such part or it fails to load.
 * @template T
 * @param {(() => Promise<{ default: T }>) | undefined} loader
 * @returns {Promise<T | null>}
 */
export function loadPart(loader) {
  if (!loader) return Promise.resolve(null);
  let p = loading.get(loader);
  if (!p) {
    p = loader().then((m) => m.default ?? null, (e) => { console.error('A module part failed to load', e); loading.delete(loader); return null; });
    loading.set(loader, p);
  }
  return p;
}

/** The player part of an item's type (core/player.js), or null. @returns {Promise<PlayerPlug | null>} */
export const playerPart = (/** @type {string} */ type) => loadPart(itemType(type)?.player);

/**
 * Each module's refinements of freshly read items (an episode's transcript and chapters
 * addresses), applied in place. A module that fails to load or refine changes nothing.
 * @param {import('./feed-parse.js').ParsedItem[]} items
 * @param {import('./feed-parse.js').ParsedFeed} feed
 * @param {RefineAbout} [about] the feed's item type and platform
 */
export async function refineItems(items, feed, about = { itemType: 'Article', platform: null }) {
  const refiners = (await Promise.all(allModules().map((m) => loadPart(m.refine)))).filter(Boolean);
  if (!refiners.length) return items;
  for (const it of items) {
    for (const refine of refiners) {
      try { Object.assign(it, /** @type {any} */ (refine)(it, feed, about) ?? {}); } catch (e) { console.error('refining an item', e); }
    }
  }
  return items;
}

/** For tests: forget every module. */
export function resetModules() { modules.clear(); modulesOff.value = new Set(); }
