// Tasks out as CSV, JSON, Markdown and iCalendar, and back in from other apps' exports (5.2.5, 5.6.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tasksCsv, tasksJson, tasksMarkdown, tasksIcs, readTaskExport, readTaskFiles, readCsv } from './task-io.js';
import { readZip } from './zip.js';
import { zipOf } from '../scripts/zip-testing.js';

const due = new Date(2026, 10, 20, 17, 0).getTime();
/** @type {any[]} */
const rows = [
  { key: 'a', title: 'Order stones, the 1000 grit', notes: 'From "Lee"', status: 'Open', dueAt: due, dueHasTime: 1, priority: 3, estimate: 20, project: 'Workshop', section: null, tags: 'shop', repeat: 'FREQ=MONTHLY;X-FROM=COMPLETION', completedAt: null, createdAt: 1, parentKey: null },
  { key: 'b', title: 'Measure the bench', notes: null, status: 'Done', dueAt: null, dueHasTime: 0, priority: 0, estimate: null, project: 'Workshop', section: null, tags: null, repeat: null, completedAt: due, createdAt: 2, parentKey: 'a' },
  { key: 'c', title: 'Call the plumber', notes: null, status: 'Open', dueAt: new Date(2026, 10, 18).getTime(), dueHasTime: 0, priority: 0, estimate: null, project: null, section: null, tags: null, repeat: null, completedAt: null, createdAt: 3, parentKey: null },
];

test('out: CSV quotes what needs it; Markdown nests subtasks by project; iCalendar to-dos with their due dates, priority and repeat', () => {
  const csv = tasksCsv(rows);
  assert.match(csv, /^Title,Status,Due,Priority,Project/);
  assert.match(csv, /"Order stones, the 1000 grit",Open,2026-11-\d{2}T\d{2}:00:00\.000Z,High,Workshop,,shop,20,FREQ=MONTHLY;X-FROM=COMPLETION,"From ""Lee""",,/);
  assert.match(csv, /Measure the bench,Done,,None,Workshop,,,,,,[^,]+,"Order stones, the 1000 grit"/);
  assert.equal(readCsv(csv)[1][0], 'Order stones, the 1000 grit');
  assert.equal(tasksMarkdown(rows), '# Tasks\n\n## Workshop\n\n- [ ] Order stones, the 1000 grit (due 2026-11-20) #shop\n  - [x] Measure the bench\n\n## No project\n\n- [ ] Call the plumber (due 2026-11-18)\n');
  const ics = tasksIcs(rows, 0);
  assert.match(ics, /BEGIN:VTODO\r\nUID:a@seymourfeeds\.com/);
  assert.match(ics, /SUMMARY:Order stones\\, the 1000 grit/);
  assert.match(ics, /PRIORITY:2/);
  assert.match(ics, /RRULE:FREQ=MONTHLY\r\n/, 'Seymour\'s own part of the rule stays home');
  assert.match(ics, /DUE;VALUE=DATE:20261118/);
  assert.match(ics, /STATUS:COMPLETED/);
  assert.match(ics, /RELATED-TO:a@seymourfeeds\.com/);
  const back = readTaskExport(tasksJson(rows));
  assert.equal(back.from, 'seymour');
  assert.deepEqual(back.tasks.map((x) => [x.title, x.parent, x.done]), [['Order stones, the 1000 grit', null, false], ['Measure the bench', 0, true], ['Call the plumber', null, false]]);
});

test('in: Todoist, TickTick, any CSV with a title, and iCalendar to-dos', () => {
  const todoist = readTaskExport('TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\ntask,Buy lumber @shop,,4,1,Me,,2026-11-20,en,\ntask,Cut to size,,1,2,Me,,,en,\nsection,Later,,,,,,,,\n', 'Weekend_project.csv');
  assert.equal(todoist.from, 'todoist');
  assert.deepEqual(todoist.tasks.map((x) => [x.title, x.priority, x.project, x.tags, x.parent]), [['Buy lumber', 3, 'Weekend project', ['shop'], null], ['Cut to size', 0, 'Weekend project', [], 0]]);
  const tick = readTaskExport('"Date: 2026-11-15"\n"Version: 7.1"\n"Folder Name","List Name","Title","Kind","Tags","Content","Is Check list","Start Date","Due Date","Reminder","Repeat","Priority","Status","Created Time","Completed Time","Order","Timezone","Is All Day","Is Floating","Column Name","Column Order","View Mode","taskId","parentId"\n"","Home","Fix the gate","TEXT","diy","Hinges","N","","2026-11-21T00:00:00+0000","","","5","0","","","","America/New_York","true","false","","","list","1",""\n"","Home","Buy hinges","TEXT","","","N","","","","","1","2","","","","","","","","","list","2","1"\n');
  assert.equal(tick.from, 'ticktick');
  assert.deepEqual(tick.tasks.map((x) => [x.title, x.priority, x.project, x.tags, x.done, x.parent]), [['Fix the gate', 3, 'Home', ['diy'], false, null], ['Buy hinges', 1, 'Home', [], true, 0]]);
  const any = readTaskExport('Task,Due Date,Priority,List,Notes,Completed\nRenew passport,11/30/2026,High,Errands,Photos first,no\nPay rent,2026-12-01,,Home,,yes\n');
  assert.equal(any.from, 'csv');
  assert.deepEqual(any.tasks.map((x) => [x.title, x.priority, x.project, x.done]), [['Renew passport', 3, 'Errands', false], ['Pay rent', 0, 'Home', true]]);
  assert.equal(any.tasks[0].dueAt, new Date(2026, 10, 30).getTime());
  const ics = readTaskExport('BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nSUMMARY:Water the plants\r\nDUE;VALUE=DATE:20261122\r\nPRIORITY:1\r\nCATEGORIES:Home,Plants\r\nRRULE:FREQ=WEEKLY\r\nEND:VTODO\r\nBEGIN:VTODO\r\nSUMMARY:Old one\r\nSTATUS:COMPLETED\r\nEND:VTODO\r\nEND:VCALENDAR\r\n');
  assert.equal(ics.from, 'ics');
  assert.deepEqual(ics.tasks.map((x) => [x.title, x.priority, x.tags, x.repeat, x.done]), [['Water the plants', 4, ['Home', 'Plants'], 'FREQ=WEEKLY', false], ['Old one', 0, [], null, true]]);
  assert.equal(ics.tasks[0].dueAt, new Date(2026, 10, 22).getTime());
  assert.deepEqual(readTaskExport('nothing here'), { from: null, tasks: [] });
});

test('in: Google Tasks (Takeout\'s JSON): each list a project, subtasks under their task, completed ones with their day', () => {
  const takeout = JSON.stringify({ kind: 'tasks#taskLists', items: [
    { kind: 'tasks#tasks', id: 'L1', title: 'Errands', items: [
      { kind: 'tasks#task', id: 'b', title: 'Pick up the frames', parent: 'a', position: '00000000000000000000', status: 'needsAction' },
      { kind: 'tasks#task', id: 'a', title: 'Framing shop', notes: 'Ask about glass', position: '00000000000000000001', status: 'needsAction', due: '2026-11-20T00:00:00.000Z',
        links: [{ type: 'email', description: 'Order', link: 'https://mail.google.com/mail/#all/1' }] },
      { kind: 'tasks#task', id: 'c', title: 'Return the drill', position: '00000000000000000002', status: 'completed', completed: '2026-11-02T15:04:05.000Z', hidden: true },
      { kind: 'tasks#task', id: 'd', title: 'Gone', position: '00000000000000000003', status: 'needsAction', deleted: true },
    ] },
    { kind: 'tasks#tasks', id: 'L2', title: 'My Tasks', items: [{ kind: 'tasks#task', id: 'e', title: '  Call Mom ', status: 'needsAction' }] },
  ] });
  const r = readTaskExport(takeout, 'Takeout/Tasks/Tasks.json');
  assert.equal(r.from, 'google');
  assert.deepEqual(r.tasks.map((x) => [x.title, x.project, x.parent, x.done]), [['Framing shop', 'Errands', null, false], ['Pick up the frames', 'Errands', 0, false],
    ['Return the drill', 'Errands', null, true], ['Call Mom', 'My Tasks', null, false]]);
  assert.equal(r.tasks[0].dueAt, new Date(2026, 10, 20).getTime(), 'the due day stays the day, wherever you are');
  assert.equal(r.tasks[0].notes, 'Ask about glass\n\nOrder: https://mail.google.com/mail/#all/1');
  assert.equal(r.tasks[2].doneAt, Date.parse('2026-11-02T15:04:05.000Z'));
});

test('in: a Trello board: lists as sections in order, checklists as subtasks, labels as tags, comments in the notes, archived cards marked', () => {
  const board = JSON.stringify({ name: 'Kitchen remodel', labels: [{ id: 'g1', name: 'Plumbing', color: 'blue' }, { id: 'g2', name: '', color: 'red' }],
    lists: [{ id: 'l2', name: 'Doing', pos: 2, closed: false }, { id: 'l1', name: 'To do', pos: 1, closed: false }, { id: 'l3', name: 'Done', pos: 3, closed: false }, { id: 'l4', name: 'Old ideas', pos: 4, closed: true }],
    cards: [
      { id: 'c1', name: 'Pick a sink', desc: 'Undermount', idList: 'l1', pos: 2, idLabels: ['g1', 'g2'], due: '2026-11-25T17:00:00.000Z', dueComplete: false, closed: false, dateLastActivity: '2026-11-10T00:00:00.000Z' },
      { id: 'c2', name: 'Measure cabinets', idList: 'l1', pos: 1, idLabels: [], due: null, closed: false },
      { id: 'c3', name: 'Order tile', idList: 'l3', pos: 1, idLabels: [], closed: false, dateLastActivity: '2026-11-05T12:00:00.000Z' },
      { id: 'c4', name: 'Paint', idList: 'l2', pos: 1, idLabels: [], closed: true },
      { id: 'c5', name: 'Skylight', idList: 'l4', pos: 1, idLabels: [], closed: false },
    ],
    checklists: [{ id: 'k1', idCard: 'c1', pos: 1, checkItems: [{ name: 'Faucet holes', state: 'complete', pos: 2 }, { name: 'Width', state: 'incomplete', pos: 1 }] }],
    actions: [{ type: 'commentCard', date: '2026-11-09T10:00:00.000Z', data: { card: { id: 'c1' }, text: 'Lee likes the steel one' } }, { type: 'updateCard', data: { card: { id: 'c1' } } }] });
  const r = readTaskExport(board, 'kitchen.json');
  assert.equal(r.from, 'trello');
  assert.deepEqual(r.tasks.map((x) => [x.title, x.section, x.parent, x.done, Boolean(x.archived), Boolean(x.dropped)]), [
    ['Measure cabinets', 'To do', null, false, false, false], ['Pick a sink', 'To do', null, false, false, false], ['Width', 'To do', 1, false, false, false], ['Faucet holes', 'To do', 1, true, false, false],
    ['Paint', 'Doing', null, false, true, true], ['Order tile', 'Done', null, true, false, false], ['Skylight', 'Old ideas', null, false, true, true]]);
  assert.ok(r.tasks.every((x) => x.project === 'Kitchen remodel'));
  assert.deepEqual(r.tasks[1].tags, ['Plumbing'], 'a label with no name stays out');
  assert.equal(r.tasks[1].notes, `Undermount\n\n${new Date(Date.parse('2026-11-09T10:00:00.000Z')).getFullYear()}-11-09: Lee likes the steel one`);
  assert.equal(r.tasks[1].dueAt, Date.parse('2026-11-25T17:00:00.000Z'));
  assert.equal(r.tasks[5].doneAt, Date.parse('2026-11-05T12:00:00.000Z'));
});

test('in: Asana\'s CSV, with a Section/Column or with sections as rows; subtasks by their parent', () => {
  const now = readTaskExport('Task ID,Created At,Completed At,Last Modified,Name,Section/Column,Assignee,Assignee Email,Start Date,Due Date,Tags,Notes,Projects,Parent task,Priority\n'
    + '1201,2026-10-01,,2026-11-01,Draft the newsletter,Writing,,,,2026-11-21,"blog, monthly",Two pages,Newsletter,,High\n'
    + '1202,2026-10-01,2026-11-03,2026-11-03,Pick photos,Writing,,,,,,,Newsletter,1201,\n'
    + '1203,2026-10-02,2026-11-04,2026-11-04,Send it,Sending,,,,,,,Newsletter,,Low\n', 'Newsletter.csv');
  assert.equal(now.from, 'asana');
  assert.deepEqual(now.tasks.map((x) => [x.title, x.section, x.parent, x.done, x.priority, x.project]), [['Draft the newsletter', 'Writing', null, false, 3, 'Newsletter'],
    ['Pick photos', 'Writing', 0, true, 0, 'Newsletter'], ['Send it', 'Sending', null, true, 1, 'Newsletter']]);
  assert.deepEqual(now.tasks[0].tags, ['blog', 'monthly']);
  assert.equal(now.tasks[1].doneAt, new Date(2026, 10, 3).getTime());
  const old = readTaskExport('Task ID,Created At,Completed At,Last Modified,Name,Assignee,Due Date,Tags,Notes,Projects,Parent Task\n'
    + '1,2026-10-01,,,Ideas:,,,,,Blog,\n2,2026-10-01,,,Write about bread,,2026-12-01,,,Blog,\n3,2026-10-01,,,Crumb photos,,,,,Blog,Write about bread\n', 'Blog.csv');
  assert.deepEqual(old.tasks.map((x) => [x.title, x.section, x.parent]), [['Write about bread', 'Ideas', null], ['Crumb photos', 'Ideas', 0]]);
});

test('in: ClickUp\'s CSV: closed statuses done, Unix dates, tags in brackets, checklists as subtasks, comments in the notes', () => {
  const due = new Date(2026, 10, 22, 15, 30).getTime();
  const r = readTaskExport('Task ID,Task Link,Task Custom ID,Task Name,Task Content,Status,Date created,Date created Text,Due date,Due date Text,Start date,Start date Text,Parent ID,Subtask IDs,Attachments,Assignees,Tags,Priority,List Name,Folder Name/Path,Space Name,Time Estimated,Time Estimated Text,Checklists,Comments\n'
    + `86a1,https://app.clickup.com/t/86a1,,Plan the trip,Book early,in progress,1762000000000,,${due},,,,,[86a2],[],[],"[travel,family]",urgent,Trips,Personal,Home,5400000,1h 30m,"{""Packing"":[{""name"":""Passports"",""resolved"":true},{""name"":""Chargers"",""resolved"":false}]}","[{""text"":""Ask about seats"",""date"":""2026-11-01T10:00:00Z""}]"\n`
    + '86a2,,,Book flights,,complete,1762000000000,,,,,,86a1,[],[],[],[],normal,Trips,Personal,Home,,,[],[]\n');
  assert.equal(r.from, 'clickup');
  assert.deepEqual(r.tasks.map((x) => [x.title, x.parent, x.done, x.priority ?? 0, x.project]), [['Plan the trip', null, false, 4, 'Trips'], ['Passports', 0, true, 0, 'Trips'],
    ['Chargers', 0, false, 0, 'Trips'], ['Book flights', 0, true, 2, 'Trips']]);
  assert.equal(r.tasks[0].dueAt, due);
  assert.equal(r.tasks[0].dueHasTime, true);
  assert.equal(r.tasks[0].estimate, 90);
  assert.deepEqual(r.tasks[0].tags, ['travel', 'family']);
  assert.match(String(r.tasks[0].notes), /^Book early\n\n2026-11-0\d: Ask about seats$/);
});

test('in: Jira\'s CSV: resolved issues done on their day, Won\'t Do given up, labels in their own columns, subtasks by parent id', () => {
  const r = readTaskExport('Summary,Issue key,Issue id,Issue Type,Status,Project key,Project name,Priority,Resolution,Created,Resolved,Due date,Labels,Labels,Description,Parent,Comment\n'
    + 'Fix the login page,WEB-12,10012,Story,Done,WEB,Website,High,Done,01/Nov/26 9:00 AM,05/Nov/26 4:15 PM,,frontend,urgent,Users see a blank page,,"03/Nov/26 2:00 PM;5b10ac;Seen on Safari only"\n'
    + 'Check Safari,WEB-13,10013,Sub-task,To Do,WEB,Website,Medium,,02/Nov/26 9:00 AM,,20/Nov/26,,,,10012,\n'
    + 'Old idea,WEB-14,10014,Task,Closed,WEB,Website,Low,Won\'t Do,02/Nov/26 9:00 AM,06/Nov/26 9:00 AM,,,,,,\n');
  assert.equal(r.from, 'jira');
  assert.deepEqual(r.tasks.map((x) => [x.title, x.parent, x.done, Boolean(x.dropped), x.priority, x.project]), [['Fix the login page', null, true, false, 3, 'Website'],
    ['Check Safari', 0, false, false, 2, 'Website'], ['Old idea', null, false, true, 1, 'Website']]);
  assert.equal(r.tasks[0].doneAt, new Date(2026, 10, 5, 16, 15).getTime());
  assert.deepEqual(r.tasks[0].tags, ['frontend', 'urgent']);
  assert.equal(r.tasks[0].notes, 'Users see a blank page\n\n2026-11-03: Seen on Safari only');
  assert.equal(r.tasks[1].dueAt, new Date(2026, 10, 20).getTime());
  assert.equal(r.tasks[1].dueHasTime, false);
});

test('in: a Notion database\'s CSV: the database the project, relations without their addresses, Notion\'s dates; a zip\'s files together, the _all file over its view', () => {
  const csv = 'Name,Status,Due,Tags,Priority,Parent item,Completed on\n'
    + 'Write the talk,In progress,"November 20, 2026 5:00 PM","Deep work, Talks",High,,\n'
    + 'Slides,Done,"November 18, 2026 → November 19, 2026",,,Write the talk (https://www.notion.so/Write-the-talk-0123456789abcdef0123456789abcdef),"November 17, 2026"\n'
    + 'Skip the intro,Canceled,,,,,\n';
  const r = readTaskExport(csv, 'Export/Tasks 0123456789abcdef0123456789abcdef_all.csv');
  assert.equal(r.from, 'notion');
  assert.deepEqual(r.tasks.map((x) => [x.title, x.project, x.parent, x.done, Boolean(x.dropped)]), [['Write the talk', 'Tasks', null, false, false], ['Slides', 'Tasks', 0, true, false], ['Skip the intro', 'Tasks', null, false, true]]);
  assert.deepEqual(r.tasks[0].tags, ['Deep work', 'Talks']);
  assert.equal(r.tasks[0].dueAt, new Date(2026, 10, 20, 17, 0).getTime());
  assert.equal(r.tasks[1].dueAt, new Date(2026, 10, 19).getTime(), 'a range is due at its end');
  assert.equal(r.tasks[1].doneAt, new Date(2026, 10, 17).getTime());
  const both = readTaskFiles([{ name: 'Export/Tasks 0123456789abcdef0123456789abcdef.csv', text: csv.split('\n').slice(0, 2).join('\n') },
    { name: 'Export/Tasks 0123456789abcdef0123456789abcdef_all.csv', text: csv }, { name: 'Export/Notes 0123456789abcdef0123456789abcdef.md', text: '# Notes' },
    { name: 'Export/Reading 0123456789abcdef0123456789abcdef.csv', text: 'Name,Done\nDune,Yes\n' }]);
  assert.equal(both.from, 'notion');
  assert.deepEqual(both.tasks.map((x) => [x.title, x.project, x.parent, x.done]), [['Write the talk', 'Tasks', null, false], ['Slides', 'Tasks', 0, true], ['Skip the intro', 'Tasks', null, false], ['Dune', 'Reading', null, true]]);
});

test('a zip inside a zip is read, as Notion splits a big export into parts', async () => {
  const inner = zipOf({ 'Tasks 0123456789abcdef0123456789abcdef_all.csv': 'Name,Done\nShip it,Yes\n' });
  const files = readZip(zipOf({ 'Export-Part-1.zip': inner, 'README.txt': 'hi' }));
  assert.deepEqual(files.map((f) => f.name), ['Export-Part-1.zip', 'README.txt']);
  const parts = readZip(await files[0].bytes());
  assert.equal(await parts[0].text(), 'Name,Done\nShip it,Yes\n');
});

test('a zip entry says when it was last changed', () => {
  assert.equal(readZip(zipOf({ 'a.md': 'x' }))[0].modified, new Date(2026, 10, 1, 9, 0).getTime());
});

test('in: a Todoist backup zip: each project file, its sections, the number in its name left off', () => {
  const r = readTaskFiles([{ name: 'Home [2203306141].csv', text: 'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\ntask,Fix the gate,,1,1,,,,en,\nsection,Garden,,,,,,,,\ntask,Plant garlic,,1,1,,,,en,\n' },
    { name: 'Work [2203306142].csv', text: 'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\ntask,Send the report,,4,1,,,,en,\n' }]);
  assert.equal(r.from, 'todoist');
  assert.deepEqual(r.tasks.map((x) => [x.title, x.project, x.section ?? null]), [['Fix the gate', 'Home', null], ['Plant garlic', 'Home', 'Garden'], ['Send the report', 'Work', null]]);
});
