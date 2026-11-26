# Home

A dashboard of widgets, each answering one question (Features group 1). Nothing is
recommended; everything comes from what you follow, your tasks and your taxonomy. Built
in slice R10, after every section it summarizes.

## Widgets (1.1)

Turn off, drag into your order, size one to three columns on desktop; one column on a
phone, each collapsing to a header with a count; every widget links to the table it
summarizes. Default order: Needs attention (only when something is wrong) 1.1.1;
Continue 1.1.2; Up next 1.1.3; Tasks 1.1.4; Coming up 1.1.5; Section counts 1.1.6;
Newest 1.1.7; Per section (off except Videos and Podcasts) 1.1.8; Recent favorites, By
tag, Notes 1.1.9; By category (off) 1.1.10; Stats (off) 1.1.11; Quick add (off) 1.1.12; I
have N minutes 1.1.13; Car mode 1.1.14; Countdown (off) 1.1.16: the next events you're
going to or favorited, however far off, with In 12 days (the module research, Events quick
wins); Bills due (off) 1.1.17: tasks with an amount due in the next 30 days, the total, and
what the repeating ones come to a month; Today's briefing (off) 1.1.18: what's new and unread
in Articles, Forums and Social since the last one, up to three a category, today's tasks and
events, then an end and Done, which marks them read (the module research, Feed top idea 10: a
daily briefing with an ending; no count of what's left).

## Behavior (1.2)

"Updated 2 min ago" with pull-to-refresh on a phone; an offline marker; a Today line;
an optional order by time of day (1.2.1); Catch up with undo (1.2.2); a pleasant Nothing
new state and empty states per widget (1.2.3); widgets that take a category, tag or
source and can be duplicated, with a right-click menu (1.2.4); Customize here and in
Settings, a layout per device with Copy to my other devices, an Opening screen setting
(1.2.5); j, k, Enter, r (1.2.6).

## Uses from the core

Running totals for every count; Up next and Continue; Tasks and Events for their
widgets; Needs attention; favorites and Moments; Views (any view can be a widget); I have
N minutes (0.8.3). No data of its own beyond the layout per device.

## Checks

- Every widget opens the table it summarizes at the right filter (1.1).
- Needs attention is absent when nothing is wrong (1.1.1).
- Continue shows episodes, videos and long articles you're partway through, and Up next
  what's queued, with time left and totals (1.1.2, 1.1.3). Times for episodes and videos
  are at the speed you'll play them (a show's own, else Settings → Playback's; Videos' own,
  as YouTube allows), saying so ("8 min left at 1.5×"); reading is as before. Settings →
  Playback, Times left at your speed, turns it off (app/speed-time.js; the module research,
  Podcasts quick wins).
- Tasks shows those from earlier days (never in red), then today, then the next few days, with a checkbox that completes
  with undo and Add Task (1.1.4).
- Coming up groups the next seven days by day with conflicts and Going (1.1.5).
- A widget with a filter shows only that category, tag or source, and a duplicate keeps
  its own filter (1.2.4).
- The layout is per device and Copy to my other devices carries it (1.2.5).
- Catch up marks everything new read and Undo brings it back (1.2.2).
- Home is usable within 2.5 seconds on a first visit over 4G and in under a second after
  (Requirements).
