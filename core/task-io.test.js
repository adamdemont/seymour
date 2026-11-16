// Tasks out as CSV, JSON, Markdown and iCalendar, and back in from other apps' exports (5.2.5, 5.6.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tasksCsv, tasksJson, tasksMarkdown, tasksIcs, readTaskExport, readCsv } from './task-io.js';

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
