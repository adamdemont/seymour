# R12: Journal (plan)

Written November 16, 2026, the day Adam approved prototype round 4. R12 builds the Journal,
the thirteenth section, from the prototype and [modules/journal.md](modules/journal.md)
(Features group 14). The engine already has it: `JournalEntries`, `JournalTags`,
`JournalLinks` and `JournalSearch` in schema version 2, their sync rules, the Trash, the
writes in db/v2/store.js (`addJournalEntry`, `editJournalEntry`, `linkJournal`,
`tagJournal`, `writeAbout`) and the Context panel's query for entries linked to an item.
Each step is one pull request, merged at Adam's go-ahead; device checkpoint 10 follows.

## Steps

1. **The journal and an entry.**
   - Journal: Timeline by day, newest first, each day a heading (Today first), with On this
     day from earlier years at the top; Calendar, a month with a dot on each day you wrote
     (Previous and Next months; a day opens its entries); Table with Title, Day, Status,
     Category, Tags, Links and Words, sortable. Search inside the journal; Drafts and
     Final; a tag. The empty state with Write your first entry. No count in the panel.
   - An entry (`/journal/<key>`): an optional title, the day (pick another to write about
     a past one), Draft or Final, the text with Markdown and a preview, a category and
     tags, Linked to with Link (search your library: items, people, tasks, projects,
     sources) and each link removable, Move to Trash with Undo. Saved as you type.
   - New entry starts today, as Draft or Final as the setting says.
2. **Everywhere else.**
   - Write about this: in the reader's toolbar (starting with the words you selected as a
     quote), at the end of the Context panel on every item, on an event's page and in the
     full player; the draft opens, linked to the item.
   - The Context panel's Yours lists the entries linked to an item, newest day first.
   - Search shows a Journal group.
   - Home: Today's entry (off by default) and On this day (on, hidden when empty).
   - Settings, Sections, Journal: the status new entries start as, On this day on or off,
     and whether Journal opens at today or at the newest entry.
   - Export all or ticked entries as Markdown, with their links.

## Decided here (Adam reviews later)

- **An entry is a page, not a sheet**, at `/journal/<key>`: the same form the prototype's
  sheet has, but it can be linked to from Context, Search and Home, and Back returns.
- **Markdown shows as you'd write it**, with Preview beside Write; nothing is converted
  when saved, so the text stays yours.
- **On this day compares the month and day** of the day an entry is about, so February 29
  shows only in leap years.

## As built

- **Step 1**: the Journal screen (app/screens/Journal.jsx) and an entry's page
  (app/screens/JournalEntry.jsx), read through `journal.*` queries; the view is kept per
  device (`journal.view`). Journal's three settings came with this step, since New entry
  reads one. New entries start as Final unless the setting says Draft (the prototype's
  New entry made a draft; Write about this always does). A new entry left with nothing in
  it is removed when you leave it, so a stray tap doesn't leave an empty day.
- **Step 2**: Write about this sits beside Add Task on every item's page (the reader's
  toolbar, an episode, a video, an event, a thread, a post) and at the end of the Context
  panel; the full player's own button waits for the player's next pass, since its
  episode's page has one. Export is Markdown, oldest day first, each link as an address
  on seymourfeeds.com (core/journal-io.js).
