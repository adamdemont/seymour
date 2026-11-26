// Tasks in and out (modules/projects-tasks.md, 5.2.5 and 5.6.2; R8 step 4; R15 step 3):
// your tasks as CSV, JSON, Markdown or an iCalendar file (VTODO), and tasks read from
// another app's export: Todoist's CSV, TickTick's CSV, Google Tasks (Takeout's JSON),
// Trello (a board's JSON: lists as sections, checklists as subtasks, labels as tags,
// comments in the notes, archived cards marked so), Asana's, ClickUp's and Jira's CSV,
// Notion's database CSV, any CSV with a title column, an iCalendar file of to-dos (what
// Things, Microsoft To Do by way of Outlook, Apple Reminders and most apps can make), or
// Seymour's own JSON. Read from the file only: Seymour signs in to none of them. Pure.

/**
 * @typedef {{ key: string, title: string, notes: string | null, status: string, dueAt: number | null, dueHasTime: number | boolean, priority: number,
 *   estimate: number | null, project: string | null, section: string | null, tags: string | null, repeat: string | null, completedAt: number | null,
 *   createdAt: number, parentKey: string | null }} Row
 * @typedef {{ title: string, notes?: string | null, done?: boolean, doneAt?: number | null, dropped?: boolean, archived?: boolean, dueAt?: number | null,
 *   dueHasTime?: boolean, priority?: number, estimate?: number | null, project?: string | null, section?: string | null, tags?: string[],
 *   repeat?: string | null, parent?: number | null }} Imported parent: the index of the task it's a subtask of, always earlier in the list;
 *   archived: put away in the other app (a Trello card archived), which comes in only if asked; dropped: given up on there
 * @typedef {'todoist' | 'ticktick' | 'google' | 'trello' | 'asana' | 'clickup' | 'jira' | 'notion' | 'csv' | 'ics' | 'seymour'} From
 */

const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const csvCell = (/** @type {unknown} */ v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const PRIORITY_WORDS = ['None', 'Low', 'Medium', 'High', 'Urgent'];

/** Your tasks as CSV, one row each. @param {Row[]} rows */
export function tasksCsv(rows) {
  const head = ['Title', 'Status', 'Due', 'Priority', 'Project', 'Section', 'Tags', 'Estimate (minutes)', 'Repeat', 'Notes', 'Completed', 'Part of'];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const lines = rows.map((r) => [r.title, r.status, r.dueAt != null ? (r.dueHasTime ? new Date(r.dueAt).toISOString() : day(r.dueAt)) : '', PRIORITY_WORDS[r.priority] ?? 'None',
    r.project ?? '', r.section ?? '', (r.tags ?? '').split(', ').filter(Boolean).join(' '), r.estimate ?? '', r.repeat ?? '', r.notes ?? '',
    r.completedAt ? new Date(r.completedAt).toISOString() : '', r.parentKey ? byKey.get(r.parentKey)?.title ?? '' : ''].map(csvCell).join(','));
  return `${[head.join(','), ...lines].join('\r\n')}\r\n`;
}

/** Your tasks as JSON, which Seymour reads back whole. @param {Row[]} rows */
export function tasksJson(rows) {
  return `${JSON.stringify({ seymour: 'tasks', version: 1, tasks: rows.map((r) => ({ ...r, tags: (r.tags ?? '').split(', ').filter(Boolean), dueHasTime: Boolean(r.dueHasTime) })) }, null, 2)}\n`;
}

/** Your tasks as a Markdown checklist, by project, subtasks under their task. @param {Row[]} rows */
export function tasksMarkdown(rows, title = 'Tasks') {
  const top = rows.filter((r) => !r.parentKey);
  /** @type {Map<string, Row[]>} */ const byProject = new Map();
  for (const r of top) { const k = r.project ?? ''; if (!byProject.has(k)) byProject.set(k, []); byProject.get(k)?.push(r); }
  const line = (/** @type {Row} */ r, indent = '') => `${indent}- [${r.status === 'Done' ? 'x' : ' '}] ${r.title}${r.dueAt != null ? ` (due ${day(r.dueAt)})` : ''}${r.tags ? ` ${r.tags.split(', ').map((g) => `#${g}`).join(' ')}` : ''}`;
  const out = [`# ${title}`, ''];
  for (const [project, list] of [...byProject].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))) {
    out.push(`## ${project || 'No project'}`, '');
    for (const r of list) {
      out.push(line(r));
      for (const s of rows.filter((x) => x.parentKey === r.key)) out.push(line(s, '  '));
    }
    out.push('');
  }
  return `${out.join('\n').trim()}\n`;
}

const icsEsc = (/** @type {string} */ s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const fold = (/** @type {string} */ line) => { const out = []; let rest = line; while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ` ${rest.slice(74)}`; } out.push(rest); return out.join('\r\n'); };
const icsTime = (/** @type {number} */ ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** iCalendar's priority: 1 the highest, 9 the lowest, 0 none. */
const ICS_PRIORITY = [0, 9, 5, 2, 1];

/** Your open and done tasks as to-dos (VTODO), for a calendar or another task app. @param {Row[]} rows @param {number} now */
export function tasksIcs(rows, now = Date.now()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seymour//Tasks//EN', 'CALSCALE:GREGORIAN'];
  for (const r of rows) {
    lines.push('BEGIN:VTODO', `UID:${r.key}@seymourfeeds.com`, `DTSTAMP:${icsTime(now)}`, `SUMMARY:${icsEsc(r.title)}`);
    if (r.dueAt != null) lines.push(r.dueHasTime ? `DUE:${icsTime(r.dueAt)}` : `DUE;VALUE=DATE:${day(r.dueAt).replace(/-/g, '')}`);
    if (r.priority) lines.push(`PRIORITY:${ICS_PRIORITY[r.priority]}`);
    lines.push(`STATUS:${r.status === 'Done' ? 'COMPLETED' : r.status === 'Dropped' ? 'CANCELLED' : r.status === 'Doing' ? 'IN-PROCESS' : 'NEEDS-ACTION'}`); // iCalendar's words (its API's spelling)
    if (r.completedAt) lines.push(`COMPLETED:${icsTime(r.completedAt)}`);
    if (r.notes) lines.push(`DESCRIPTION:${icsEsc(r.notes)}`);
    const cats = [r.project, ...(r.tags ?? '').split(', ')].filter(Boolean);
    if (cats.length) lines.push(`CATEGORIES:${cats.map((c) => icsEsc(String(c))).join(',')}`);
    if (r.repeat) lines.push(`RRULE:${r.repeat.split(';').filter((p) => !/^X-/i.test(p)).join(';')}`);
    if (r.parentKey) lines.push(`RELATED-TO:${r.parentKey}@seymourfeeds.com`);
    lines.push('END:VTODO');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/* ------------------------------------------------------------------ reading another app's export */

/** A CSV's rows, its quoted cells and line breaks inside them kept. @param {string} text */
export function readCsv(text) {
  /** @type {string[][]} */ const rows = [];
  let row = /** @type {string[]} */ ([]);
  let cell = '';
  let quoted = false;
  const s = String(text ?? '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** A local time on a day: 5:00 PM, 17:00, or none. @param {number} y @param {number} mo @param {number} d @param {string | undefined} h @param {string | undefined} mi @param {string | undefined} ap */
const at = (y, mo, d, h, mi, ap) => {
  if (h == null) return { at: new Date(y, mo, d).getTime(), time: false };
  let hour = +h % (ap ? 12 : 24);
  if (ap && /p/i.test(ap)) hour += 12;
  return { at: new Date(y, mo, d, hour, +(mi ?? 0)).getTime(), time: true };
};
const TIME = String.raw`(?:,?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?`;

/**
 * A date as apps write it: 2026-11-20, 2026-11-20T17:00:00+0000, 11/20/2026 (and a time),
 * Jira's 20/Nov/26 5:00 PM, Notion's November 20, 2026 5:00 PM (a range's end: when it's
 * due), or a Unix time in milliseconds or seconds (ClickUp's).
 * @param {string} v
 */
function dateOf(v) {
  let s = String(v ?? '').trim();
  if (!s) return null;
  if (s.includes('→')) s = s.split('→').at(-1)?.trim() ?? '';
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return at(+m[1], +m[2] - 1, +m[3], undefined, undefined, undefined);
  m = new RegExp(String.raw`^(\d{1,2})\/(\d{1,2})\/(\d{4})${TIME}$`).exec(s);
  if (m) return at(+m[3], +m[1] - 1, +m[2], m[4], m[5], m[6]);
  m = new RegExp(String.raw`^(\d{1,2})[/ -]([A-Za-z]{3})[a-z]*[/ -](\d{2}|\d{4})${TIME}$`).exec(s);
  if (m && MONTHS.includes(m[2].toLowerCase())) return at(m[3].length === 2 ? 2000 + +m[3] : +m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1], m[4], m[5], m[6]);
  m = new RegExp(String.raw`^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})${TIME}$`).exec(s);
  if (m && MONTHS.includes(m[1].toLowerCase())) return at(+m[3], MONTHS.indexOf(m[1].toLowerCase()), +m[2], m[4], m[5], m[6]);
  if (/^\d{10}(\d{3})?$/.test(s)) return { at: s.length === 10 ? +s * 1000 : +s, time: true };
  const t = Date.parse(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isFinite(t) ? { at: t, time: true } : null;
}
/** A date-only day as an API writes it (Google's due: 2026-11-20T00:00:00.000Z), on that day here. @param {unknown} v */
const dayOf = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null; };
const msOf = (/** @type {unknown} */ v) => { const n = Date.parse(String(v ?? '')); return Number.isFinite(n) ? n : null; };

/** What a status or checkbox says when a task is done, and when it was given up on. */
const DONE_WORDS = /^(done|complete|completed|closed|resolved|finished|shipped|true|yes|1|x|checked|✓|✔)$/i;
const DROPPED_WORDS = /^(cancel+ed|dropped|won[’']t do|declined|abandoned|obsolete)$/i;
/** How a word for a priority reads: Urgent and Highest at the top, Lowest at the bottom; a number as it is (0 to 4). @param {string} v */
function priorityOf(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/^p(\d)$/, '$1');
  const words = /** @type {Record<string, number>} */ ({ none: 0, lowest: 1, low: 1, normal: 2, medium: 2, high: 3, highest: 4, urgent: 4, critical: 4, blocker: 4 });
  if (s in words) return words[s];
  return Math.min(4, Math.max(0, Number(s) || 0));
}
/** A list as a cell holds it: a, b, c or [a,b,c]. @param {string | undefined} v */
const listOf = (v) => String(v ?? '').replace(/^\[|\]$/g, '').split(/\s*,\s*/).map((x) => x.trim().replace(/^#/, '')).filter(Boolean);

/**
 * A table's columns by their names in lower case, each with every place it's in (Jira
 * repeats Labels and Comment once a value).
 * @param {string[]} head
 */
function columns(head) {
  /** @type {Map<string, number[]>} */ const byName = new Map();
  head.forEach((h, i) => { const k = h.trim().toLowerCase(); byName.set(k, [...(byName.get(k) ?? []), i]); });
  const where = (/** @type {string[]} */ names) => { for (const n of names) if (byName.has(n)) return /** @type {number[]} */ (byName.get(n)); return []; };
  return {
    has: (/** @type {string} */ n) => byName.has(n),
    /** The first of these columns there is, its value trimmed. @param {string[]} r @param {string[]} names */
    one: (r, ...names) => { const i = where(names)[0]; return i == null ? '' : (r[i] ?? '').trim(); },
    /** Every value of a repeated column. @param {string[]} r @param {string[]} names */
    all: (r, ...names) => where(names).map((i) => (r[i] ?? '').trim()).filter(Boolean),
  };
}

/**
 * Subtasks found by their parent's id or title, then put after their parents: Imported's
 * parent is an index of a task earlier in the list.
 * @param {(Imported & { _id?: string, _parent?: string })[]} rows
 * @returns {Imported[]}
 */
function linkParents(rows) {
  const byId = new Map(rows.filter((x) => x._id).map((x) => [x._id, x]));
  const byTitle = new Map(rows.map((x) => [x.title.toLowerCase(), x]));
  /** @type {Map<object, object | null>} */ const parentOf = new Map();
  for (const x of rows) {
    const p = x._parent ? byId.get(x._parent) ?? byTitle.get(x._parent.toLowerCase()) ?? null : null;
    parentOf.set(x, p && p !== x ? p : null);
  }
  /** @type {Imported[]} */ const out = [];
  const placed = new Map();
  const place = (/** @type {any} */ x, depth = 0) => {
    if (placed.has(x)) return placed.get(x);
    const p = parentOf.get(x);
    const pi = p && depth < 20 ? place(p, depth + 1) : null;
    if (placed.has(x)) return placed.get(x); // placed while its parent was
    const { _id, _parent, ...task } = x;
    placed.set(x, out.length);
    out.push({ ...task, parent: pi ?? null });
    return out.length - 1;
  };
  for (const x of rows) place(x);
  return out;
}

/** Comments under a task's notes, oldest first. @param {string | null | undefined} notes @param {{ text: string, at?: number | null }[]} comments */
function withComments(notes, comments) {
  const parts = [String(notes ?? '').trim(), ...comments.filter((c) => c.text.trim()).map((c) => `${c.at ? `${day(c.at)}: ` : ''}${c.text.trim()}`)].filter(Boolean);
  return parts.length ? parts.join('\n\n') : null;
}

/**
 * Tasks from Todoist's CSV (a project's Export as CSV, or each file of a backup's zip): TYPE,
 * CONTENT, DESCRIPTION, PRIORITY (4 the highest), INDENT (2 a subtask), DATE; a section's
 * row puts the tasks after it in that section. The project is the file's name (a backup's
 * "Inbox [2203306141].csv" without its number).
 * @param {string[][]} rows @param {string | null} project
 */
function fromTodoist(rows, project) {
  const head = rows[0].map((h) => h.trim().toUpperCase());
  const col = (/** @type {string} */ n) => head.indexOf(n);
  /** @type {Imported[]} */ const out = [];
  let lastTop = -1;
  let section = /** @type {string | null} */ (null);
  for (const r of rows.slice(1)) {
    const type = (r[col('TYPE')] ?? '').trim().toLowerCase();
    if (type === 'section') { section = (r[col('CONTENT')] ?? '').trim() || null; continue; }
    if (type !== 'task') continue;
    const words = (r[col('CONTENT')] ?? '').trim();
    if (!words) continue;
    const tags = [...words.matchAll(/(?:^|\s)@([\w-]+)/g)].map((m) => m[1]);
    const title = words.replace(/(?:^|\s)@[\w-]+/g, '').trim();
    const p = Number(r[col('PRIORITY')]) || 1;
    const indent = Number(r[col('INDENT')]) || 1;
    const d = dateOf(r[col('DATE')] ?? '');
    const task = { title, notes: (r[col('DESCRIPTION')] ?? '').trim() || null, priority: Math.max(0, p - 1), dueAt: d?.at ?? null, dueHasTime: d?.time ?? false,
      project, section, tags, parent: indent > 1 && lastTop >= 0 ? lastTop : null };
    if (indent <= 1) lastTop = out.length;
    out.push(task);
  }
  return out;
}

/**
 * Tasks from TickTick's CSV backup: some lines about the backup, then a header with
 * "List Name", "Title", "Content", "Tags", "Due Date", "Priority" (0, 1, 3, 5), "Status"
 * (0 open), "taskId" and "parentId".
 * @param {string[][]} rows
 */
function fromTickTick(rows) {
  const at = rows.findIndex((r) => r.includes('Title') && r.includes('List Name'));
  const head = rows[at];
  const col = (/** @type {string} */ n) => head.indexOf(n);
  const body = rows.slice(at + 1);
  /** @type {Map<string, number>} */ const index = new Map();
  /** @type {Imported[]} */ const out = [];
  const PRI = /** @type {Record<string, number>} */ ({ '0': 0, '1': 1, '3': 2, '5': 3 });
  for (const r of body) {
    const title = (r[col('Title')] ?? '').trim();
    if (!title) continue;
    const d = dateOf(r[col('Due Date')] ?? '');
    index.set(r[col('taskId')] ?? '', out.length);
    out.push(/** @type {Imported} */ ({ title, notes: (r[col('Content')] ?? '').trim() || null, done: (r[col('Status')] ?? '0').trim() !== '0', dueAt: d?.at ?? null, dueHasTime: d?.time ?? false,
      priority: PRI[(r[col('Priority')] ?? '0').trim()] ?? 0, project: (r[col('List Name')] ?? '').trim() || null,
      tags: (r[col('Tags')] ?? '').split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean), parent: null, _parent: (r[col('parentId')] ?? '').trim() }));
  }
  for (const x of out) { const p = /** @type {any} */ (x)._parent; delete /** @type {any} */ (x)._parent; if (p && index.has(p)) x.parent = index.get(p) ?? null; }
  return out;
}

/** A relation as Notion writes it, its page's address taken off: Website redesign (https://www.notion.so/…). @param {string} v */
const unlink = (v) => v.replace(/\s*\(https?:\/\/[^)]*\)/g, '').trim();
const TITLE_COLUMNS = ['title', 'task', 'name', 'task name', 'subject', 'content', 'summary', 'item'];

/**
 * Tasks from any CSV with a title column (Title, Task, Name…) and what else it has: a due
 * date, priority, project or list, section, tags, notes, a status or Done checkbox, when it
 * was completed, an estimate, and the task it's part of. Notion's database CSV reads this
 * way too, its relations without their addresses, with the database as the project when no
 * column says one.
 * @param {string[][]} rows @param {string | null} [project] the project when no column says one
 * @param {boolean} [notion] Notion's: tags apart by commas only (a tag can have a space in it)
 */
function fromCsv(rows, project = null, notion = false) {
  const c = columns(rows[0]);
  if (!TITLE_COLUMNS.some((n) => c.has(n))) return [];
  return linkParents(rows.slice(1).map((r) => {
    const d = dateOf(c.one(r, 'due', 'due date', 'deadline', 'due on', 'date'));
    const status = c.one(r, 'status', 'state', 'done', 'complete', 'completed', 'is completed', 'checked').toLowerCase();
    const doneOn = dateOf(c.one(r, 'completed at', 'completed on', 'completed time', 'completion date', 'date completed', 'done at', 'done on', 'date done')) ?? (DONE_WORDS.test(status) ? null : dateOf(status));
    const done = DONE_WORDS.test(status) || Boolean(doneOn);
    const parent = unlink(c.one(r, 'parent item', 'parent task', 'parent', 'part of', 'subtask of'));
    return { title: unlink(c.one(r, ...TITLE_COLUMNS)), notes: c.one(r, 'notes', 'description', 'note', 'body', 'details') || null, dueAt: d?.at ?? null, dueHasTime: d?.time ?? false,
      priority: priorityOf(c.one(r, 'priority', 'importance')), project: unlink(c.one(r, 'project', 'projects', 'list', 'list name', 'folder', 'area')).split(/,\s+/)[0] || project,
      section: c.one(r, 'section', 'section/column', 'column', 'heading') || null,
      tags: c.one(r, 'tags', 'labels', 'tag', 'categories', 'contexts').split(notion ? /,\s*/ : /[,;\s]+/).map((x) => unlink(x).replace(/^#/, '').trim()).filter(Boolean),
      done, doneAt: doneOn?.at ?? null, dropped: !done && DROPPED_WORDS.test(status), estimate: Number(c.one(r, 'estimate (minutes)', 'estimate', 'minutes')) || null,
      _parent: parent || undefined };
  }).filter((x) => x.title));
}

/** Tasks from Google Tasks (Takeout's Tasks.json: every list, or one file a list). Each list a project; subtasks under their task; links in the notes. @param {any} data */
function fromGoogle(data) {
  const lists = /** @type {any[]} */ (data.kind === 'tasks#taskLists' ? data.items ?? [] : [data]);
  /** @type {(Imported & { _id?: string, _parent?: string })[]} */ const rows = [];
  for (const list of lists) {
    const project = String(list.title ?? '').trim() || null;
    const items = /** @type {any[]} */ (list.items ?? []).filter((x) => !x.deleted && String(x.title ?? '').trim());
    items.sort((a, b) => String(a.position ?? '').localeCompare(String(b.position ?? '')));
    for (const x of items) {
      const links = /** @type {any[]} */ (x.links ?? []).map((l) => [l.description, l.link].filter(Boolean).join(': ')).filter(Boolean);
      const done = x.status === 'completed';
      rows.push({ title: String(x.title).trim(), notes: [String(x.notes ?? '').trim(), ...links].filter(Boolean).join('\n\n') || null, dueAt: dayOf(x.due), dueHasTime: false,
        done, doneAt: done ? msOf(x.completed) : null, project, tags: [], _id: x.id, _parent: x.parent || undefined });
    }
  }
  return linkParents(rows);
}

/**
 * Tasks from a Trello board's JSON (Print, export and share → Export as JSON, which any
 * member can do): the board a project, its lists its sections in their order, each card a
 * task with its checklist items as subtasks, its labels as tags and its comments in its
 * notes. A card is done when its due date is marked complete or it's in a list called Done;
 * an archived card, or one in an archived list, comes marked archived (dropped if it wasn't
 * done). The export holds the board's last 1,000 actions, so a busy board's oldest
 * comments aren't in it.
 * @param {any} data
 */
function fromTrello(data) {
  const project = String(data.name ?? '').trim() || null;
  const lists = /** @type {any[]} */ ([...(data.lists ?? [])]).sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
  const listAt = new Map(lists.map((l, i) => [l.id, i]));
  const listOfCard = new Map(lists.map((l) => [l.id, l]));
  const labels = new Map(/** @type {any[]} */ (data.labels ?? []).map((l) => [l.id, l]));
  /** @type {Map<string, { text: string, at: number | null }[]>} */ const comments = new Map();
  for (const a of /** @type {any[]} */ (data.actions ?? [])) {
    if (a.type !== 'commentCard' || !a.data?.card?.id) continue;
    comments.set(a.data.card.id, [...(comments.get(a.data.card.id) ?? []), { text: String(a.data.text ?? ''), at: msOf(a.date) }]);
  }
  const checklists = /** @type {any[]} */ ([...(data.checklists ?? [])]).sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
  const cards = /** @type {any[]} */ ([...(data.cards ?? [])]).filter((c) => String(c.name ?? '').trim())
    .sort((a, b) => ((listAt.get(a.idList) ?? 1e9) - (listAt.get(b.idList) ?? 1e9)) || ((a.pos ?? 0) - (b.pos ?? 0)));
  /** @type {Imported[]} */ const out = [];
  for (const card of cards) {
    const list = listOfCard.get(card.idList);
    const section = list ? String(list.name ?? '').trim() || null : null;
    const archived = Boolean(card.closed || list?.closed);
    const done = Boolean(card.dueComplete) || /^(done|complete|completed|finished|closed)$/i.test(section ?? '');
    const doneAt = done ? msOf(card.dateCompleted) ?? msOf(card.dateLastActivity) : null;
    const names = /** @type {any[]} */ (card.labels ?? (card.idLabels ?? []).map((/** @type {string} */ id) => labels.get(id)).filter(Boolean))
      .map((l) => String(l.name ?? '').trim()).filter(Boolean);
    const said = (comments.get(card.id) ?? []).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    const index = out.length;
    out.push({ title: String(card.name).trim(), notes: withComments(card.desc, said), dueAt: msOf(card.due), dueHasTime: Boolean(card.due), done, doneAt,
      archived, dropped: archived && !done, project, section, tags: [...new Set(names)], parent: null });
    for (const list2 of checklists.filter((k) => k.idCard === card.id)) {
      for (const item of /** @type {any[]} */ ([...(list2.checkItems ?? [])]).sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0))) {
        const name = String(item.name ?? '').trim();
        if (!name) continue;
        const itemDone = item.state === 'complete';
        out.push({ title: name, dueAt: msOf(item.due), dueHasTime: Boolean(item.due), done: itemDone, doneAt: itemDone ? msOf(item.dateCompleted) ?? doneAt : null,
          archived, dropped: archived && !itemDone, project, section, tags: [], parent: index });
      }
    }
  }
  return out;
}

/**
 * Tasks from an Asana project's CSV (Export / Print → CSV): Name, Section/Column (or, in
 * older exports, a section's row: its name ending in a colon), Completed At, Due Date,
 * Tags, Notes, Projects and Parent task. The project is its column, or the file's name.
 * @param {string[][]} rows @param {string | null} fileProject
 */
function fromAsana(rows, fileProject) {
  const c = columns(rows[0]);
  /** @type {(Imported & { _id?: string, _parent?: string })[]} */ const out = [];
  let section = /** @type {string | null} */ (null);
  for (const r of rows.slice(1)) {
    const name = c.one(r, 'name');
    if (!name) continue;
    const rest = ['completed at', 'due date', 'notes', 'parent task', 'tags', 'assignee'].some((n) => c.one(r, n));
    if (/:$/.test(name) && !rest) { section = name.replace(/:$/, '').trim(); continue; }
    const doneOn = dateOf(c.one(r, 'completed at'));
    const d = dateOf(c.one(r, 'due date'));
    const projects = c.one(r, 'projects');
    out.push({ title: name, notes: c.one(r, 'notes') || null, dueAt: d?.at ?? null, dueHasTime: d?.time ?? false, done: Boolean(doneOn), doneAt: doneOn?.at ?? null,
      priority: priorityOf(c.one(r, 'priority')), project: (fileProject && projects.includes(fileProject) ? fileProject : projects) || fileProject,
      section: c.one(r, 'section/column', 'section') || section, tags: listOf(c.one(r, 'tags')), _id: c.one(r, 'task id') || undefined,
      _parent: c.one(r, 'parent task', 'parent task id') || undefined });
  }
  return linkParents(out);
}

/** A checklist as ClickUp's CSV might hold it, its items and whether each is done. @param {string} v @returns {{ title: string, done: boolean }[]} */
function checklistOf(v) {
  const s = String(v ?? '').trim();
  if (!s || s === '[]' || s === '{}') return [];
  /** @type {{ title: string, done: boolean }[]} */ const items = [];
  const walk = (/** @type {any} */ x) => {
    if (Array.isArray(x)) { for (const y of x) typeof y === 'string' ? (y.trim() && items.push({ title: y.trim(), done: false })) : walk(y); return; }
    if (!x || typeof x !== 'object') return;
    const name = x.name ?? x.title;
    if (typeof name === 'string' && ('resolved' in x || 'checked' in x || 'state' in x || 'done' in x)) {
      items.push({ title: name.trim(), done: Boolean(x.resolved ?? x.checked ?? x.done) || x.state === 'complete' });
      return;
    }
    for (const y of Object.values(x)) walk(y);
  };
  try { walk(JSON.parse(s)); } catch { for (const t of listOf(s)) items.push({ title: t, done: false }); }
  return items.filter((x) => x.title);
}

/** Comments as ClickUp's CSV might hold them: JSON, or plain text. @param {string} v @returns {{ text: string, at?: number | null }[]} */
function clickUpComments(v) {
  const s = String(v ?? '').trim();
  if (!s || s === '[]') return [];
  try {
    const data = JSON.parse(s);
    return (Array.isArray(data) ? data : [data]).map((x) => (typeof x === 'string' ? { text: x } : { text: String(x?.text ?? x?.comment_text ?? x?.comment ?? ''), at: msOf(x?.date) }));
  } catch { return [{ text: s }]; }
}

/**
 * Tasks from ClickUp's CSV (Settings → Export, or a List or Table view's Export → All
 * columns): Task Name, Task Content, Status (done when it's Complete, Closed or Done),
 * Due date (a Unix time), Date Closed when it's there, Parent ID, Tags, Priority, List
 * Name, Time Estimated (milliseconds), Checklists as subtasks and Comments in the notes.
 * @param {string[][]} rows
 */
function fromClickUp(rows) {
  const c = columns(rows[0]);
  /** @type {(Imported & { _id?: string, _parent?: string })[]} */ const out = [];
  for (const r of rows.slice(1)) {
    const title = c.one(r, 'task name');
    if (!title) continue;
    const status = c.one(r, 'status');
    const doneOn = dateOf(c.one(r, 'date closed', 'date done'));
    const done = DONE_WORDS.test(status) || Boolean(doneOn);
    const d = dateOf(c.one(r, 'due date'));
    const ms = Number(c.one(r, 'time estimated'));
    const project = c.one(r, 'list name') || c.one(r, 'folder name/path').split('/').at(-1) || c.one(r, 'space name') || null;
    const id = c.one(r, 'task id');
    out.push({ title, notes: withComments(c.one(r, 'task content', 'task description', 'description'), clickUpComments(c.one(r, 'comments'))),
      dueAt: d?.at ?? null, dueHasTime: Boolean(d?.time && new Date(d.at).getHours() + new Date(d.at).getMinutes()), done, doneAt: doneOn?.at ?? null,
      dropped: !done && DROPPED_WORDS.test(status), priority: priorityOf(c.one(r, 'priority')), estimate: ms > 0 ? Math.round(ms / 60_000) : null, project,
      tags: listOf(c.one(r, 'tags')), _id: id || undefined, _parent: c.one(r, 'parent id') || undefined });
    checklistOf(c.one(r, 'checklists')).forEach((x, i) => out.push({ title: x.title, done: x.done, doneAt: null, project, tags: [], _id: `${id}#${i}`, _parent: id || title }));
  }
  return linkParents(out);
}

/**
 * Tasks from Jira's CSV (a search's Export → Export Excel CSV, all or current fields):
 * Summary, Issue key and id, Status and Resolved (done when it's resolved, or its status
 * says so; Won't Do and the like given up on), Due date, Priority, Labels (one column a
 * label), Description, Project name, Parent, and each Comment in the notes. Jira's dates
 * read as it writes them: 20/Nov/26 5:00 PM.
 * @param {string[][]} rows
 */
function fromJira(rows) {
  const c = columns(rows[0]);
  /** @type {(Imported & { _id?: string, _parent?: string })[]} */ const out = [];
  for (const r of rows.slice(1)) {
    const title = c.one(r, 'summary');
    if (!title) continue;
    const status = c.one(r, 'status');
    const resolution = c.one(r, 'resolution');
    const resolved = dateOf(c.one(r, 'resolved'));
    const finished = Boolean(resolved) || DONE_WORDS.test(status) || /^done$/i.test(c.one(r, 'status category'));
    const dropped = DROPPED_WORDS.test(resolution) || DROPPED_WORDS.test(status);
    const d = dateOf(c.one(r, 'due date', 'due'));
    const comments = c.all(r, 'comment', 'comment body').map((x) => { const p = x.split(';'); return p.length >= 3 ? { text: p.slice(2).join(';'), at: dateOf(p[0])?.at ?? null } : { text: x }; });
    out.push({ title, notes: withComments(c.one(r, 'description'), comments), dueAt: d?.at ?? null, dueHasTime: Boolean(d?.time && new Date(d.at).getHours() + new Date(d.at).getMinutes()),
      done: finished && !dropped, doneAt: finished && !dropped ? resolved?.at ?? null : null, dropped, priority: priorityOf(c.one(r, 'priority')),
      project: c.one(r, 'project name') || null, tags: [...new Set(c.all(r, 'labels', 'label'))], _id: c.one(r, 'issue id') || c.one(r, 'issue key') || undefined,
      _parent: c.one(r, 'parent', 'parent id') || c.one(r, 'parent summary') || undefined });
  }
  return linkParents(out);
}

/** Notion names a database's file after it, then its page's id; _all is every row, not just a view's. @param {string} name */
const notionDatabase = (name) => {
  const m = /(?:^|\/)([^/]*?)\s+[0-9a-f]{32}(_all)?\.csv$/i.exec(name) ?? /(?:^|\/)([^/]*?)_all\.csv$/i.exec(name);
  return m ? m[1].trim() || null : null;
};

/** Tasks from an iCalendar file's to-dos (VTODO). @param {string} text */
function fromIcs(text) {
  const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  /** @type {Imported[]} */ const out = [];
  /** @type {Record<string, string> | null} */ let cur = null;
  const un = (/** @type {string} */ s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  for (const line of lines) {
    if (line === 'BEGIN:VTODO') { cur = {}; continue; }
    if (line === 'END:VTODO' && cur) {
      const due = cur.DUE ? /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(cur.DUE) : null;
      const dueAt = due ? (due[4] ? (due[7] ? Date.UTC(+due[1], +due[2] - 1, +due[3], +due[4], +due[5]) : new Date(+due[1], +due[2] - 1, +due[3], +due[4], +due[5]).getTime()) : new Date(+due[1], +due[2] - 1, +due[3]).getTime()) : null;
      const p = Number(cur.PRIORITY) || 0;
      out.push({ title: un(cur.SUMMARY ?? '').trim(), notes: cur.DESCRIPTION ? un(cur.DESCRIPTION) : null, dueAt, dueHasTime: Boolean(due?.[4]),
        priority: p === 0 ? 0 : p <= 1 ? 4 : p <= 4 ? 3 : p <= 5 ? 2 : 1, done: cur.STATUS === 'COMPLETED' || Boolean(cur.COMPLETED),
        tags: cur.CATEGORIES ? un(cur.CATEGORIES).split(',').map((x) => x.trim()).filter(Boolean) : [], repeat: cur.RRULE ?? null, parent: null });
      cur = null;
      continue;
    }
    if (!cur) continue;
    const m = /^([A-Z-]+)(?:;[^:]*)?:(.*)$/.exec(line);
    if (m && !(m[1] in cur)) cur[m[1]] = m[2];
  }
  return out.filter((x) => x.title);
}

/** Tasks from Seymour's own JSON. @param {any} data */
function fromSeymour(data) {
  const rows = /** @type {any[]} */ (data.tasks ?? []);
  const index = new Map(rows.map((r, i) => [r.key, i]));
  return rows.map((r) => ({ title: String(r.title ?? ''), notes: r.notes ?? null, done: r.status === 'Done', dueAt: r.dueAt ?? null, dueHasTime: Boolean(r.dueHasTime), priority: r.priority ?? 0,
    estimate: r.estimate ?? null, project: r.project ?? null, tags: r.tags ?? [], repeat: r.repeat ?? null, parent: r.parentKey && index.has(r.parentKey) ? index.get(r.parentKey) ?? null : null }))
    .filter((x) => x.title);
}

/** A file's name as a project's: Weekend_project.csv → Weekend project. @param {string} name */
const nameAsProject = (name) => name.split('/').at(-1)?.replace(/\.[a-z]+$/i, '').replace(/\s*\[\d+\]$/, '').replace(/[_-]+/g, ' ').trim() || null;

/**
 * Another app's export, read: which app made it, and its tasks.
 * @param {string} text @param {string} [fileName]
 * @returns {{ from: From | null, tasks: Imported[] }}
 */
export function readTaskExport(text, fileName = '') {
  const s = String(text ?? '').replace(/^﻿/, '');
  /** @type {{ from: null, tasks: Imported[] }} */ const none = { from: null, tasks: [] };
  if (/BEGIN:VCALENDAR/.test(s)) return { from: 'ics', tasks: fromIcs(s) };
  if (/^\s*[{[]/.test(s)) {
    let data;
    try { data = JSON.parse(s); } catch { return none; }
    if (data?.seymour === 'tasks') return { from: 'seymour', tasks: fromSeymour(data) };
    if (data?.kind === 'tasks#taskLists' || data?.kind === 'tasks#tasks') return { from: 'google', tasks: fromGoogle(data) };
    if (Array.isArray(data?.cards) && Array.isArray(data?.lists)) return { from: 'trello', tasks: fromTrello(data) };
    return none;
  }
  const rows = readCsv(s);
  if (!rows.length) return none;
  const head = rows[0].map((h) => h.trim().toUpperCase());
  const has = (/** @type {string} */ n) => head.includes(n);
  if (has('TYPE') && has('CONTENT')) return { from: 'todoist', tasks: fromTodoist(rows, nameAsProject(fileName)) };
  if (rows.some((r) => r.includes('Title') && r.includes('List Name'))) return { from: 'ticktick', tasks: fromTickTick(rows) };
  if (has('SUMMARY') && (has('ISSUE KEY') || has('ISSUE ID'))) return { from: 'jira', tasks: fromJira(rows) };
  if (has('TASK ID') && has('TASK NAME')) return { from: 'clickup', tasks: fromClickUp(rows) };
  if (has('TASK ID') && has('NAME') && (has('COMPLETED AT') || has('PARENT TASK') || has('SECTION/COLUMN'))) return { from: 'asana', tasks: fromAsana(rows, nameAsProject(fileName)) };
  const database = notionDatabase(fileName);
  if (database) { const tasks = fromCsv(rows, database, true); return { from: tasks.length ? 'notion' : null, tasks }; }
  const tasks = fromCsv(rows);
  return { from: tasks.length ? 'csv' : null, tasks };
}

/**
 * Several files' tasks at once, as a zip holds them (Google Takeout's Tasks folder, a
 * Notion export's databases): each read as above, together. A Notion database's view file
 * is skipped when its _all file, with every row, is there too; files no reader knows are
 * passed over.
 * @param {{ name: string, text: string }[]} files
 * @returns {{ from: From | null, tasks: Imported[] }}
 */
export function readTaskFiles(files) {
  const names = new Set(files.map((f) => f.name));
  /** @type {From | null} */ let from = null;
  /** @type {Imported[]} */ const tasks = [];
  for (const f of files) {
    if (!/\.(csv|json|ics)$/i.test(f.name) || /(^|\/)(__MACOSX|\.)/.test(f.name)) continue;
    if (/\.csv$/i.test(f.name) && !/_all\.csv$/i.test(f.name) && names.has(f.name.replace(/\.csv$/i, '_all.csv'))) continue;
    const r = readTaskExport(f.text, f.name);
    if (!r.from || !r.tasks.length) continue;
    from ??= r.from;
    const offset = tasks.length;
    tasks.push(...r.tasks.map((x) => ({ ...x, parent: x.parent != null ? x.parent + offset : null })));
  }
  return { from, tasks };
}

