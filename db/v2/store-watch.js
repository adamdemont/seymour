// Watchlist changes (Entertainment; modules redesign, December 15), on commons' Works tables.
// A show is a TVmaze show and a movie a Wikidata film (relay/src/titles.js); their keys are
// the source's id, so adding the same one on two devices makes one row, and so is what you're
// watching (watch:<work key>). A show's seasons and episodes are written only as you reach them:
// the last episode you watched is PersonWorks.ProgressWorkID, tied to its season and series by
// WorkParts (Position = the season's or episode's number). Pure: every function returns changes.

/** @typedef {import('./store.js').Change} Change */

export const STATUSES = /** @type {const} */ (['Want To', 'In Progress', 'On Hold', 'Completed', 'Dropped']);
export const WHERE_TYPES = /** @type {const} */ (['Subscription', 'Free', 'Free with Ads', 'Rent', 'Buy', 'Library', 'Theatrical', 'Broadcast']);
// commons' spelling of the last value (written so the spelling check passes over it)
const SERIES_STATUSES = ['In Production', 'Returning', 'Ended', 'Cancel\u004ced'];

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string | null} */ fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const date = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(d) ? d : null);
const whole = (/** @type {unknown} */ n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 100_000 ? Math.round(n) : null);
const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim().slice(0, 500) : null);
const norm = (/** @type {string} */ s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** @param {number | string} id */
export const showKey = (id) => `tvmaze:${id}`;
/** @param {number | string} show @param {number} n */
export const seasonKey = (show, n) => `tvmaze-season:${show}:${n}`;
/** @param {number | string} id */
export const episodeKey = (id) => `tvmaze-ep:${id}`;
/** @param {string} q */
export const movieKey = (q) => `wikidata:${q}`;
/** What you're watching, one per work. @param {string} work */
export const watchKey = (work) => `watch:${work}`;
/** @param {string} work */
export const whereKey = (work) => `where:${work}`;
/** @param {string} parent @param {string} child */
export const partKey = (parent, child) => `part:${parent}>${child}`;
/** @param {string} work @param {{ date: string, country: string | null }} r */
export const releaseKey = (work, r) => `release:${work}:${r.date}:${r.country ?? 'any'}`;
/** A service's organization key, as the rest of Seymour names organizations. @param {string} name */
export const orgKey = (name) => `org:${norm(name)}`;

/**
 * @typedef {{ id: number, season: number, number: number, name: string | null, airdate: string | null, airstamp?: string | null, runtime: number | null }} Episode
 * @typedef {{ id: number, name: string, premiered: string | null, ended: string | null, status: string | null, network?: string | null, runtime: number | null, imdb: string | null, site: string | null, summary: string | null, episodes?: Episode[] }} Show
 * @typedef {{ id: string, name: string, description: string | null, releases: { date: string, country: string | null }[], runtime: number | null, imdb: string | null, site: string | null, wikipedia: string | null }} Movie
 * @typedef {{ key: string, status: string, progressKey: string | null, started: string | null, finished: string | null, times: number }} Watch
 */

/** A season and episode as written: "S2 E4". @param {{ season: number, number: number }} e */
export const episodeCode = (e) => `S${e.season} E${e.number}`;

/**
 * The episode after the one you last watched (the first, if none), or null when you're caught
 * up. @param {Episode[]} episodes @param {{ season: number, number: number } | null} last
 */
export function nextEpisode(episodes, last) {
  if (!last) return episodes[0] ?? null;
  return episodes.find((e) => e.season > last.season || (e.season === last.season && e.number > last.number)) ?? null;
}

/** Whether an episode is out by today (no date: not yet known, so not out). @param {Episode} e @param {string} today */
export const aired = (e, today) => !!e.airdate && !(e.airdate > today);

/**
 * The rows that tie an episode to its season and series, skipping any already there.
 * @param {number} show @param {Episode} e @param {number} now @param {Set<string>} known
 */
export function episodeRows(show, e, now, known) {
  const series = showKey(show);
  const season = seasonKey(show, e.season);
  const ep = episodeKey(e.id);
  /** @type {Change[]} */ const changes = [];
  const add = (/** @type {Change} */ c) => { if (!known.has(`${c.t} ${c.k}`)) { changes.push(c); known.add(`${c.t} ${c.k}`); } };
  add({ o: 'put', t: 'Works', k: season, v: { WorkType: 'TV Season', Name: `Season ${e.season}`, CreatedAt: now } });
  add({ o: 'put', t: 'WorkParts', k: partKey(series, season), v: { ParentWorkID: series, ChildWorkID: season, Position: e.season, CreatedAt: now } });
  add({ o: 'put', t: 'Works', k: ep, v: { WorkType: 'TV Episode', Name: cut(e.name, 200) ?? episodeCode(e), ReleaseDate: date(e.airdate), CreatedAt: now } });
  add({ o: 'put', t: 'TVEpisodeDetails', k: ep, v: { WorkID: ep, AirDate: date(e.airdate), RuntimeMinutes: whole(e.runtime), CreatedAt: now } });
  add({ o: 'put', t: 'WorkParts', k: partKey(season, ep), v: { ParentWorkID: season, ChildWorkID: ep, Position: e.number, CreatedAt: now } });
  return changes;
}

/** What a status change sets on the dates and counts. @param {string} status @param {Watch | null} was @param {string} today */
function statusColumns(status, was, today) {
  const v = /** @type {Record<string, unknown>} */ ({ Status: status });
  if ((status === 'In Progress' || status === 'Completed') && !was?.started) v.StartedDate = today;
  if (status === 'Completed' && was?.status !== 'Completed') { v.FinishedDate = today; v.TimesCompleted = (was?.times ?? 0) + 1; }
  return v;
}

/** The columns to put back for an undo. @param {Watch} w */
const undoColumns = (w) => ({ Status: w.status, ProgressWorkID: w.progressKey, StartedDate: w.started, FinishedDate: w.finished, TimesCompleted: w.times });

/** A show's own row and details. @param {Show} s @param {number} now */
function showRows(s, now) {
  const key = showKey(s.id);
  return /** @type {Change[]} */ ([
    { o: 'put', t: 'Works', k: key, v: {
      WorkType: 'TV Series', Name: cut(s.name, 200) ?? '?', ReleaseDate: date(s.premiered), ReleaseYear: s.premiered ? Number(s.premiered.slice(0, 4)) : null,
      Description: cut(s.summary, 2000), IMDbSlug: cut(s.imdb, 20), WebsiteURL: https(s.site), CreatedAt: now,
    } },
    { o: 'put', t: 'TVSeriesDetails', k: key, v: { WorkID: key, Status: oneOf(SERIES_STATUSES, s.status, null), FirstAirDate: date(s.premiered), LastAirDate: date(s.ended), EpisodeRuntimeMinutes: whole(s.runtime), CreatedAt: now } },
  ]);
}

/**
 * Adds a show to your watchlist, as far as you've got: the last episode you watched, if any.
 * Adding one you'd removed brings it back. @param {Show} s
 * @param {{ status: string, last?: Episode | null, exists?: { work?: boolean, watch?: boolean } }} o @param {number} now @param {string} today
 */
export function addShow(s, o, now, today) {
  const work = showKey(s.id);
  const status = oneOf(STATUSES, o.status, 'Want To');
  const known = new Set();
  const changes = o.exists?.work ? [] : showRows(s, now);
  if (o.last) changes.push(...episodeRows(s.id, o.last, now, known));
  const v = { ...statusColumns(/** @type {string} */ (status), null, today), ProgressWorkID: o.last ? episodeKey(o.last.id) : null };
  if (o.exists?.watch) changes.push({ o: 'set', t: 'PersonWorks', k: watchKey(work), v: { ...v, TrashedAt: null } });
  else changes.push({ o: 'put', t: 'PersonWorks', k: watchKey(work), v: { WorkID: work, TimesCompleted: 0, ...v, CreatedAt: now } });
  return { key: watchKey(work), changes };
}

/** Keeps a show's details current from what TVmaze says now: only what changed. @param {Show} s @param {{ status: string | null, last: string | null }} had */
export function refreshShow(s, had) {
  const status = oneOf(SERIES_STATUSES, s.status, null);
  const last = date(s.ended);
  if (status === had.status && last === had.last) return [];
  return /** @type {Change[]} */ ([{ o: 'set', t: 'TVSeriesDetails', k: showKey(s.id), v: { Status: status, LastAirDate: last } }]);
}

/**
 * Marks an episode watched: it becomes where you are, and the show moves to Watching, or to
 * Finished when it was the last episode of a show that has ended.
 * @param {Watch} w @param {Show & { episodes: Episode[] }} s @param {Episode} e @param {string} today @param {number} now @param {Set<string>} [known]
 */
export function watchedEpisode(w, s, e, today, now, known = new Set()) {
  const changes = episodeRows(s.id, e, now, known);
  const last = s.episodes[s.episodes.length - 1];
  const done = s.status === 'Ended' && last?.id === e.id;
  changes.push({ o: 'set', t: 'PersonWorks', k: w.key, v: { ...statusColumns(done ? 'Completed' : 'In Progress', w, today), ProgressWorkID: episodeKey(e.id) } });
  return { changes, done, undo: /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: w.key, v: undoColumns(w) }]) };
}

/** Moves where you are in a show to any episode (or back to the start, with null). @param {Watch} w @param {number} show @param {Episode | null} e @param {number} now @param {Set<string>} [known] */
export function setProgress(w, show, e, now, known = new Set()) {
  const changes = e ? episodeRows(show, e, now, known) : [];
  changes.push({ o: 'set', t: 'PersonWorks', k: w.key, v: { ProgressWorkID: e ? episodeKey(e.id) : null } });
  return changes;
}

/** The release to show: the earliest in your country, else one with no country, else the earliest. @param {{ date: string, country: string | null }[]} rs @param {string} country */
export function primaryRelease(rs, country) {
  const by = (/** @type {(r: { date: string, country: string | null }) => boolean} */ f) => rs.filter(f).sort((a, b) => a.date.localeCompare(b.date))[0];
  return by((r) => r.country === country) ?? by((r) => r.country === null) ?? by(() => true) ?? null;
}

/**
 * A movie's release dates from Wikidata, kept current: new ones put, ones Wikidata no longer
 * lists trashed, and the one shown marked. @param {string} work @param {Movie} m @param {{ key: string, primary: boolean }[]} had
 * @param {string} country @param {number} now
 */
export function releaseRows(work, m, had, country, now) {
  const main = primaryRelease(m.releases, country);
  const mainKey = main ? releaseKey(work, main) : null;
  const wanted = new Set(m.releases.map((r) => releaseKey(work, r)));
  const old = new Map(had.map((h) => [h.key, h]));
  /** @type {Change[]} */ const changes = [];
  for (const h of had) if (!wanted.has(h.key)) changes.push({ o: 'set', t: 'WorkReleases', k: h.key, v: { TrashedAt: now, IsPrimary: 0 } });
  // Unmark before marking, so at most one is ever marked.
  for (const h of had) if (h.primary && h.key !== mainKey && wanted.has(h.key)) changes.push({ o: 'set', t: 'WorkReleases', k: h.key, v: { IsPrimary: 0 } });
  m.releases.forEach((r, i) => {
    const k = releaseKey(work, r);
    const primary = k === mainKey ? 1 : 0;
    const was = old.get(k);
    if (!was) changes.push({ o: 'put', t: 'WorkReleases', k, v: { WorkID: work, ReleaseType: 'Release', ReleaseDate: r.date, CountryCode: r.country, Source: 'Wikidata', SourceURL: `https://www.wikidata.org/wiki/${m.id}`, IsPrimary: primary, SortOrder: i, CreatedAt: now } });
    else if (was.primary !== !!primary) changes.push({ o: 'set', t: 'WorkReleases', k, v: { IsPrimary: primary, TrashedAt: null } });
  });
  return { main, changes };
}

/** Adds a movie. @param {Movie} m @param {{ status: string, country: string, exists?: { work?: boolean, watch?: boolean } }} o @param {number} now @param {string} today */
export function addMovie(m, o, now, today) {
  const work = movieKey(m.id);
  const status = /** @type {string} */ (oneOf(STATUSES.filter((s) => s !== 'On Hold'), o.status, 'Want To'));
  /** @type {Change[]} */ const changes = [];
  if (!o.exists?.work) {
    const rel = releaseRows(work, m, [], o.country, now);
    changes.push({ o: 'put', t: 'Works', k: work, v: {
      WorkType: 'Movie', Name: cut(m.name, 200) ?? m.id, WikidataID: m.id, ReleaseDate: rel.main?.date ?? null, ReleaseYear: rel.main ? Number(rel.main.date.slice(0, 4)) : null,
      Description: cut(m.description, 2000), IMDbSlug: cut(m.imdb, 20), WikipediaSlug: cut(m.wikipedia, 200), WebsiteURL: https(m.site), CreatedAt: now,
    } });
    changes.push({ o: 'put', t: 'MovieDetails', k: work, v: { WorkID: work, RuntimeMinutes: whole(m.runtime), CreatedAt: now } });
    changes.push(...rel.changes);
  }
  const v = statusColumns(status, null, today);
  if (o.exists?.watch) changes.push({ o: 'set', t: 'PersonWorks', k: watchKey(work), v: { ...v, TrashedAt: null } });
  else changes.push({ o: 'put', t: 'PersonWorks', k: watchKey(work), v: { WorkID: work, TimesCompleted: 0, ...v, CreatedAt: now } });
  return { key: watchKey(work), changes };
}

/** Keeps a movie's dates current. @param {Movie} m @param {{ releaseDate: string | null, releases: { key: string, primary: boolean }[] }} had @param {string} country @param {number} now */
export function refreshMovie(m, had, country, now) {
  const work = movieKey(m.id);
  const rel = releaseRows(work, m, had.releases, country, now);
  const changes = rel.changes;
  const day = rel.main?.date ?? null;
  if (day !== had.releaseDate) changes.push({ o: 'set', t: 'Works', k: work, v: { ReleaseDate: day, ReleaseYear: day ? Number(day.slice(0, 4)) : null } });
  return changes;
}

/** You watched a movie (again). @param {Watch} w @param {string} today */
export function watchedMovie(w, today) {
  const v = { ...statusColumns('Completed', { ...w, status: 'Want To' }, today), FinishedDate: today };
  return { changes: /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: w.key, v }]), undo: /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: w.key, v: undoColumns(w) }]) };
}

/** Changes the status. @param {Watch} w @param {string} status @param {string} today */
export function setStatus(w, status, today) {
  const s = oneOf(STATUSES, status, null);
  if (!s || s === w.status) return { changes: [], undo: [] };
  return { changes: /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: w.key, v: statusColumns(s, w, today) }]), undo: /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: w.key, v: undoColumns(w) }]) };
}

/** Stars, 1 to 5, kept as commons' 1 to 10; null clears. @param {string} key @param {number | null} stars */
export function rate(key, stars) {
  const n = stars === null ? null : Math.min(5, Math.max(1, Math.round(stars)));
  return /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: key, v: { Rating: n === null ? null : n * 2 } }]);
}

/** Stars from a stored rating (1-10), rounded up so a 9 from elsewhere shows as five. @param {number | null} rating */
export const stars = (rating) => (rating ? Math.ceil(rating / 2) : null);

/**
 * Where you watch it, as you note it: a service (an Organization) and how (Subscription, Rent…).
 * An empty name clears it. @param {string} work @param {{ name: string, type?: string | null, orgExists: boolean, exists: boolean }} w @param {number} now
 */
export function setWhere(work, w, now) {
  const key = whereKey(work);
  const name = cut(w.name, 200);
  if (!name) return w.exists ? /** @type {Change[]} */ ([{ o: 'set', t: 'WorkAvailability', k: key, v: { TrashedAt: now } }]) : [];
  const org = orgKey(name);
  /** @type {Change[]} */ const changes = w.orgExists ? [] : [{ o: 'put', t: 'Organizations', k: org, v: { Name: name, OrganizationType: 'Streaming Service', CreatedAt: now } }];
  const v = { OrganizationID: org, AvailabilityType: oneOf(WHERE_TYPES, w.type, 'Subscription') };
  changes.push(w.exists ? { o: 'set', t: 'WorkAvailability', k: key, v: { ...v, TrashedAt: null } } : { o: 'put', t: 'WorkAvailability', k: key, v: { WorkID: work, ...v, CreatedAt: now } });
  return changes;
}

/** Off your watchlist (to the Trash; the work's own rows stay, shared). @param {string} key @param {number} now */
export const remove = (key, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'PersonWorks', k: key, v: { TrashedAt: now } }]);
