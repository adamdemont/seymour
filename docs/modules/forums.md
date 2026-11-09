# Forums

Threads from the forums you follow, plus single threads added from a link (Features
group 8). One row is one thread, never a reply; unread by default, last activity first;
the panel counts unread threads, or only followed ones by setting. Seymour reads; it
never posts. Built in slice R6.

## Table

Columns (default in bold): **Title, Forum, Replies** (total and new since you read, as
42 · 7 new), **Last activity**, Started by, Category, Board, Tags, Favorite, Following,
Solved, You're in it, Activity (a seven-day sparkline), Muted, Tasks (8.1). Views: Table,
List (the phone default), By forum with unread totals and Mark all read inline; sort by
last activity, most new replies, newest thread, most replies (8.1.1). Filters: Unread,
followed, threads I'm in, solved or unsolved, forum, board, started by, category, tag,
date range, muted, quiet threads hidden per forum (8.1.2).

## Pages

- **A thread's page** (8.2): the first post, replies in order, "New replies start here"
  at the last-read point, read replies folded into one bar, OP marked, quotes collapsed
  with a jump and a "replied to by N" marker, nested replies as an indented tree with
  collapse per branch, the accepted answer copied to the top with Jump to solution;
  Follow, Favorite, Mute, Mark read, Add Task from the thread or one reply, Reply on the
  forum opens the site at the right post (8.2.1); Summarize new replies on the device
  (8.2.2).
- **A forum's page** (8.5): boards with per-board follow toggles, your member name, an
  activity graph, the platform and what it exposes, Search this forum where the platform
  allows.

## Add

Follow a forum: paste any address; the platform is detected and shown ("Example Forum
(Discourse) · 14 boards") with all boards, pick boards, or a tag or flair, and a preview
of the latest five threads. Add one thread: paste a link; it keeps tracking new replies
without following the forum. A site with no feed, and Reddit, get "Seymour can't follow
this one" with the reason (8.6).

## Uses from the core

Items plus `ThreadDetails` (forum, board, starter, reply count, new since read, last
activity, solved, your participation, following, muted) and a `ThreadPosts` table for the
conversation; the table pattern and Views; Favorite; People for members followed across
a forum (8.4.1); Also in for cross-posts (8.3.4); muted words. Relay: board and thread
feeds, the platform APIs (Discourse, Lemmy, PieFed, Mbin, Lobsters, Hacker News through
Algolia, Stack Exchange) and the forum's own search. Settings → Sections → Forums (8.9).

## How threads stay current (8.3)

The board feed discovers threads and shows the first post and reply count; the
per-thread feed or endpoint is polled for threads you open, follow or add; followed and
open threads are checked more often, quiet ones taper off; where a forum has only a board
feed with new posts mixed in, posts are grouped back into their thread by its link and
the page says "Earlier replies are on the forum" (8.3.3). Platforms recognized by
fingerprint: Discourse, XenForo, phpBB, NodeBB, Flarum, Lemmy, PieFed, Mbin, Invision
Community, vBulletin, Vanilla, MyBB, Simple Machines, Khoros, Hacker News, Lobsters,
Stack Exchange (8.3.1); full history where an API gives it (8.3.2).

## Checks

- A Discourse topic opened from its board feed fills in its whole conversation and keeps
  growing on the next poll; "New replies start here" sits at the last-read point (8.2,
  8.3).
- A board-feed-only forum groups posts back into threads and says earlier replies are on
  the forum (8.3.3).
- Following a thread floats it to the top on new replies and counts them first; mute
  keeps it and stops counting (8.4).
- A followed member's posts appear under People you follow and as a child row under the
  forum in Sources (8.4.1).
- Mark read happens when the last reply is reached, by default (8.4.2).
- The Add sheet detects each platform in the list and previews five threads before
  following; a Reddit address is refused with the reason (8.6).
- Search this forum runs the forum's own search and its results can be followed without
  following the forum (8.5).
- Every right-click item in 8.7 works; Mark everything here read and Hide quiet threads
  act on a forum (8.7).
- The panel count switches between unread threads and followed only (8.8).

## Decided here

- A reply is never a row; the thread is the unit everywhere, including Search and Saved.
- Reddit is not a platform ([decision 6](../decisions/0006-outside-services.md)).
