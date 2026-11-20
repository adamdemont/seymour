// Switching from… (R15 step 5; prototype round 7): for each popular app, how to get your
// things out of it, what comes along into Seymour, and what doesn't yet. Each guide's
// words are in the catalog (frame.sw.<app>.step1…, .brings, .not), checked against the
// app's own help pages on November 20, 2026 (docs/r15-plan.md, As built).

/** @typedef {{ id: string, name: string, steps: number, not?: boolean }} Guide name: the app's own name, never translated */

/** The apps, by kind, in the order the sheet shows them. */
export const GUIDES = /** @type {{ group: string, apps: Guide[] }[]} */ ([
  { group: 'feeds', apps: [
    { id: 'feedly', name: 'Feedly', steps: 2, not: true },
    { id: 'inoreader', name: 'Inoreader', steps: 3, not: true },
    { id: 'feedbin', name: 'Feedbin', steps: 3 },
    { id: 'netnewswire', name: 'NetNewsWire', steps: 2, not: true },
  ] },
  { group: 'podcasts', apps: [
    { id: 'pocketcasts', name: 'Pocket Casts', steps: 2, not: true },
    { id: 'overcast', name: 'Overcast', steps: 2, not: true },
    { id: 'antennapod', name: 'AntennaPod', steps: 2, not: true },
  ] },
  { group: 'tasks', apps: [
    { id: 'todoist', name: 'Todoist', steps: 3, not: true },
    { id: 'ticktick', name: 'TickTick', steps: 2 },
    { id: 'googletasks', name: 'Google Tasks', steps: 2, not: true },
    { id: 'anydo', name: 'Any.do', steps: 2, not: true },
    { id: 'trello', name: 'Trello', steps: 2, not: true },
    { id: 'asana', name: 'Asana', steps: 2, not: true },
    { id: 'notion', name: 'Notion', steps: 2, not: true },
    { id: 'clickup', name: 'ClickUp', steps: 2, not: true },
    { id: 'jira', name: 'Jira', steps: 2, not: true },
  ] },
  { group: 'journals', apps: [
    { id: 'dayone', name: 'Day One', steps: 3, not: true },
    { id: 'journey', name: 'Journey', steps: 2, not: true },
    { id: 'daylio', name: 'Daylio', steps: 2, not: true },
    { id: 'obsidian', name: 'Obsidian or a Markdown folder', steps: 2, not: true },
  ] },
  { group: 'saved', apps: [
    { id: 'instapaper', name: 'Instapaper', steps: 2 },
    { id: 'raindrop', name: 'Raindrop.io', steps: 2 },
    { id: 'browser', name: 'A browser’s bookmarks', steps: 2, not: true },
  ] },
  { group: 'watch', apps: [
    { id: 'letterboxd', name: 'Letterboxd', steps: 2 },
    { id: 'imdb', name: 'IMDb', steps: 2 },
    { id: 'trakt', name: 'Trakt', steps: 2 },
  ] },
]);

/** One guide by its id. @param {string} id */
export const guide = (id) => GUIDES.flatMap((g) => g.apps).find((a) => a.id === id) ?? null;
