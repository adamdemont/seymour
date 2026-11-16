# R8: Projects and Tasks, and the Journal (plan)

Written November 15, 2026, after device checkpoint 6. R8 builds Projects and Tasks from the
approved prototype (rounds 1 to 3) and [modules/projects-tasks.md](modules/projects-tasks.md),
then the Journal from [modules/journal.md](modules/journal.md) once Adam approves its
prototype (round 4). It builds on what the engine has: the `Projects`, `Tasks`, `TaskTags`,
`TaskBlockers` and `TaskSearch` tables, the `JournalEntries`, `JournalTags`,
`JournalLinks` and `JournalSearch` tables, the shared taxonomy, Moments, the Trash with
undo, the reminder notices Events already shows, and the store's `addTask`, `taskStatus`,
`blockTask`, `tagTask`, `addJournalEntry` and `linkJournal`. Tasks are new: nothing comes
from the first build. Each step is one pull request, merged at Adam's go-ahead. Device
checkpoint 7 comes after step 5, and nothing else merges while he tests.

## Steps

1. **The Tasks list.** `/tasks`, with open tasks first and then by due date.
   - **Table:** Task, Due, Project, Priority by default; Status, Start, Estimate, Tags,
     From, Repeat, Created and Completed under Columns.
   - **List:** the phone's default, grouped Overdue, Today, Tomorrow, This week, Later
     and No date.
   - **Smart lists** in the panel and the Views menu: All open, Today, Overdue, Upcoming,
     Anytime, Someday, Waiting, Doing, From posts, Favorites, Completed.
   - **Filters:** project, tag, priority, status, has a due date, search.
   - **Status:** checking a task off completes it (Undo in the toast). Doing, Waiting
     (with what it's waiting on) and Dropped are in its menu.
   - **A task's page** (`/tasks/:key`) holds:
     - every field, its notes, and a checklist of subtasks;
     - Blocked by: a blocked task dims, and wakes when its blocker completes;
     - its links back to what it came from, and its history.
   - **The panel count:** tasks due today or overdue.
2. **Quick add, dates, repeats and reminders.**
   - **Quick add in plain words.** This line becomes one task, each part shown as a chip
     before Enter: "Order sharpening stones Friday 5pm !high #shop ~20m @Workshop every
     month" (due Friday at 5, high priority, tagged shop, 20 minutes, in the Workshop
     project, repeating monthly).
   - **Repeats:** daily, weekdays, weekly on chosen days, monthly by date or weekday,
     yearly, and Custom. Each repeat is read back as a sentence with its next five dates.
     It repeats from the due date or from completion, and completing one makes the next
     with its subtasks reset.
   - **Start dates:** a start date hides the task until then. Someday keeps it out of dated
     lists.
   - **Reminders:** several per task, by time or before the due time, with one notice
     each, Snooze (the original due date kept), and quiet hours. This reuses the reminders
     Events already shows.
   - **Overdue:** an overdue task stays where it is, marked, until you move it.
3. **Projects.** `/projects`:
   - **The list:** Table (Project, Area, Open, Progress, Due, Next task, Status) and Cards.
     Archived projects show on request. A project can sit inside another, with progress
     rolled up.
   - **A project's page:** its sections (tasks grouped and reordered within them), notes,
     a health line (on track, at risk, overdue, from its due dates and open tasks), and
     task defaults (tag, priority, reminder).
   - **Templates** with placeholders, which ask their questions when used ("Trip to
     {where}" → asks where).
   - **Archive rules:** done for 30 days → archived, its tasks still searchable.
   - **Add Project** from Add, and **Convert to project** on a task with subtasks.
   - **Task views:** Board (columns by status, by section in a project) and Calendar
     (tasks on their days beside Events' events), with drag in both.
   - **The panel count:** projects with a task due this week.
4. **Tasks from everything else.** Add Task turns on everywhere it has waited, off, since
   R3:
   - **Where:** an article, an episode, a video, a thread, a post and an event.
   - **Prefilled by kind:**
     - Read, with an estimate from its length;
     - Watch and Listen, from the running time;
     - Read the thread;
     - Look at;
     - Prepare for, due the day before an event.
   - **On the item:** it shows the task's status and Add another.
   - **From a moment:** a highlight, a transcript line, a chapter or a bookmark makes a
     task that keeps the quote and jumps back to the spot.
   - **Completing:** completing Read offers to mark the article read or favorite it.
   - **A rule per source** (off by default): every new post from it becomes a task.
   - **More ways in:** pasted lines (one task each), and imports from CSV, Todoist,
     Things, TickTick and Microsoft To Do exports.
   - **Exports:** CSV, JSON, Markdown and an iCalendar file.
   - **Also:** Timeline and Focus views; Today planning (pick today's tasks, see the time
     they add up to); Weekly review (off by default).
5. **The Journal**, after round 4 is approved. `/journal`:
   - **Views:** Timeline by day (newest first, On this day at the top), Calendar with a
     dot on each day you wrote, and Table (Title, Day, Status, Category, Tags, Links,
     Words).
   - **An entry:** a title, Markdown text, the day it's about (stored as written, so
     travel never moves it), Draft or Final, a category and tags.
   - **Links:** type to link, or press Link: an article, event, thread, post, episode,
     video, task, project or source. A linked entry shows in that item's Context under
     Yours.
   - **Write about this** on any item, which opens today's draft with the words you
     highlighted as a quote.
   - **Everywhere else:** Search covers entries; Markdown export; the Trash keeps an
     entry's links; Settings, Sections, Journal.

   Then Settings, Sections, for Projects and Tasks:
   - the start of the week;
   - the default reminder;
   - the overdue rule;
   - quiet hours (shared with Events);
   - completion sounds (off);
   - Weekly review (off);
   - what the panel counts.

Device checkpoint 7 comes after step 5. If round 4 isn't approved by the time step 4
merges, the checkpoint covers steps 1 to 4, and the Journal gets its own checkpoint.

As built (November 15): round 4 wasn't approved by step 4, so step 5's pull request holds
the settings (the count beside Tasks, the week's first day, a default reminder, the
overdue rule, a sound when done, the weekly review). Quiet hours stay Events' setting,
which task reminders already keep. Device checkpoint 7 covers steps 1 to 5 as built; the
Journal is built after Adam approves round 4, with a checkpoint of its own.

## Decided here (Adam reviews later)

- **People move to R10** (Home and Search). R10 reads from every section anyway; one
  person's accounts across networks and members you follow in Forums come with it.
  (Decided by Adam, November 15.)
- **The Journal is R8's last step**, so steps 1 to 4 don't wait on round 4. (Decided by
  Adam, November 15.)
- **New tables.** The schema can't change a table's columns once it's on devices, so what
  R8 adds that the tables don't hold goes in new tables, each syncing like the rest:
  - `TaskEvents`: a task's history, each completion of a repeating task, and time logged
    with the timer;
  - `ProjectOptions`: the project a project sits inside, and its defaults for new tasks;
  - `ProjectTemplates`;
  - `TaskFavorites`: Favorite is the one verb, so the prototype's Starred list is called
    Favorites.
- **Favorites are kept apart from Saved.** A task favorited is in the Tasks smart list
  Favorites, and in Saved only when Saved gets its Tasks group (R9).
- **A task is not an event.** The Calendar view shows tasks beside events, but a task
  never becomes an event or an occasion, and Add to calendar isn't offered on tasks.
- **Reminders are this device's.** They fire on whichever device has Seymour open, as
  Events' reminders do, and each device reminds once: what a device has shown is its own,
  so a phone and a computer both open may each show it. A task due on a day with no time
  counts its reminders from 9 AM. A reminder's notice offers Snooze (an hour later); the
  first due date is kept and shown.
- **A repeating task done makes the next one**, due on the rule's next date with its
  checklist open again, its tags, reminders and favorite; the repeat moves to the new
  task. From its due date, a task done late comes due after today, not in the past. From
  completion is Seymour's own addition to the rule (X-FROM=COMPLETION), which other apps
  reading an export ignore.
- **The iCalendar subscription address waits.** A link a calendar app polls needs
  something always running to answer it, and Seymour runs nothing that holds your data.
  The iCalendar file export comes now. A subscription through your own cloud folder can
  come after v1 if you want it.
- **Imports read only the export file.** Todoist, Things, TickTick and Microsoft To Do are
  read from the file each app makes. Seymour doesn't sign in to them.
- **Quick add's words are English** for v1, like the rest of the app.

## Waiting

- Time blocking, a drag from a task onto Events' week to block the time, comes with
  Events' dragging.
- The phone's Today widget needs the Android app (Prove).
- Home's Tasks widget comes with R10.
- Completion sounds are built but off by default.
