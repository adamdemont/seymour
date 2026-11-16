// Tasks in and out (modules/projects-tasks.md, 5.2.5 and 5.6.2; R8 step 4): your tasks as
// CSV, JSON, Markdown or an iCalendar file (VTODO), and tasks read from another app's
// export: Todoist's CSV, TickTick's CSV, any CSV with a title column, an iCalendar file of
// to-dos (what Things, Microsoft To Do by way of Outlook, Apple Reminders and most apps can
// make), or Seymour's own JSON. Read from the file only: Seymour signs in to none of them.
// Pure.

/**
 * @typedef {{ key: string, title: string, notes: string | null, status: string, dueAt: number | null, dueHasTime: number | boolean, priority: number,
 *   estimate: number | null, project: string | null, section: string | null, tags: string | null, repeat: string | null, completedAt: number | null,
 *   createdAt: number, parentKey: string | null }} Row
 * @typedef {{ title: string, notes?: string | null, done?: boolean, dueAt?: number | null, dueHasTime?: boolean, priority?: number, estimate?: number | null,
 *   project?: string | null, tags?: string[], repeat?: string | null, parent?: number | null }} Imported parent: the index of the task it's a subtask of
 */

const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const csvCell = (/** @type {unknown} */ v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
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

/** A date as apps write it: 2026-11-20, 2026-11-20T17:00:00+0000, 11/20/2026. @param {string} v */
function dateOf(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return { at: new Date(+m[1], +m[2] - 1, +m[3]).getTime(), time: false };
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return { at: new Date(+m[3], +m[1] - 1, +m[2]).getTime(), time: false };
  const t = Date.parse(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isFinite(t) ? { at: t, time: true } : null;
}

/**
 * Tasks from Todoist's CSV (a project's Export as a template): TYPE, CONTENT, DESCRIPTION,
 * PRIORITY (4 the highest), INDENT (2 a subtask), DATE. The project is the file's name.
 * @param {string[][]} rows @param {string | null} project
 */
function fromTodoist(rows, project) {
  const head = rows[0].map((h) => h.trim().toUpperCase());
  const col = (/** @type {string} */ n) => head.indexOf(n);
  /** @type {Imported[]} */ const out = [];
  let lastTop = -1;
  for (const r of rows.slice(1)) {
    if ((r[col('TYPE')] ?? '').trim().toLowerCase() !== 'task') continue;
    const words = (r[col('CONTENT')] ?? '').trim();
    if (!words) continue;
    const tags = [...words.matchAll(/(?:^|\s)@([\w-]+)/g)].map((m) => m[1]);
    const title = words.replace(/(?:^|\s)@[\w-]+/g, '').trim();
    const p = Number(r[col('PRIORITY')]) || 1;
    const indent = Number(r[col('INDENT')]) || 1;
    const d = dateOf(r[col('DATE')] ?? '');
    const task = { title, notes: (r[col('DESCRIPTION')] ?? '').trim() || null, priority: Math.max(0, p - 1), dueAt: d?.at ?? null, dueHasTime: d?.time ?? false,
      project, tags, parent: indent > 1 && lastTop >= 0 ? lastTop : null };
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

/** Tasks from any CSV with a title column: Title or Task or Name, and what else it has. @param {string[][]} rows */
function fromCsv(rows) {
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const find = (/** @type {string[]} */ names) => head.findIndex((h) => names.includes(h));
  const ti = find(['title', 'task', 'name', 'subject', 'content']);
  if (ti < 0) return [];
  const di = find(['due', 'due date', 'deadline', 'date']);
  const pi = find(['priority', 'importance']);
  const ji = find(['project', 'list', 'list name', 'folder', 'area']);
  const gi = find(['tags', 'labels', 'tag', 'categories']);
  const ni = find(['notes', 'description', 'note', 'body', 'details']);
  const si = find(['status', 'done', 'completed', 'is completed']);
  const ei = find(['estimate (minutes)', 'estimate', 'minutes']);
  const pr = (/** @type {string} */ v) => { const s = v.trim().toLowerCase(); const n = PRIORITY_WORDS.findIndex((w) => w.toLowerCase() === s); return n >= 0 ? n : s === 'normal' ? 0 : Math.min(4, Math.max(0, Number(s) || 0)); };
  return rows.slice(1).map((r) => {
    const d = di >= 0 ? dateOf(r[di] ?? '') : null;
    const status = si >= 0 ? (r[si] ?? '').trim().toLowerCase() : '';
    return { title: (r[ti] ?? '').trim(), notes: ni >= 0 ? (r[ni] ?? '').trim() || null : null, dueAt: d?.at ?? null, dueHasTime: d?.time ?? false,
      priority: pi >= 0 ? pr(r[pi] ?? '') : 0, project: ji >= 0 ? (r[ji] ?? '').trim() || null : null,
      tags: gi >= 0 ? (r[gi] ?? '').split(/[,;\s]+/).map((x) => x.replace(/^#/, '')).filter(Boolean) : [],
      done: ['done', 'completed', 'true', 'yes', '1', 'x'].includes(status), estimate: ei >= 0 ? Number(r[ei]) || null : null, parent: null };
  }).filter((x) => x.title);
}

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

/**
 * Another app's export, read: which app made it, and its tasks.
 * @param {string} text @param {string} [fileName]
 * @returns {{ from: 'todoist' | 'ticktick' | 'csv' | 'ics' | 'seymour' | null, tasks: Imported[] }}
 */
export function readTaskExport(text, fileName = '') {
  const s = String(text ?? '');
  if (/BEGIN:VCALENDAR/.test(s)) return { from: 'ics', tasks: fromIcs(s) };
  if (/^\s*\{/.test(s)) {
    try { const data = JSON.parse(s); if (data?.seymour === 'tasks') return { from: 'seymour', tasks: fromSeymour(data) }; } catch { /* not JSON */ }
    return { from: null, tasks: [] };
  }
  const rows = readCsv(s);
  if (!rows.length) return { from: null, tasks: [] };
  const head = rows[0].map((h) => h.trim().toUpperCase());
  if (head.includes('TYPE') && head.includes('CONTENT')) return { from: 'todoist', tasks: fromTodoist(rows, fileName.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').trim() || null) };
  if (rows.some((r) => r.includes('Title') && r.includes('List Name'))) return { from: 'ticktick', tasks: fromTickTick(rows) };
  const tasks = fromCsv(rows);
  return { from: tasks.length ? 'csv' : null, tasks };
}

