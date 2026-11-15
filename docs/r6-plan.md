# R6: Forums (plan)

Written November 15, 2026, after device checkpoint 4. R6 builds Forums from the approved
prototype (round 1) and [modules/forums.md](modules/forums.md), on what the engine has:
`ThreadDetails` and `ThreadPosts`, the feed mapping for threads (`db/v2/from-feed.js`), and
the first build's forum readers (Discourse, Lemmy, Hacker News, Lobsters, Stack Exchange,
and platform detection), which R2 removed with the old screens and this slice brings back
from history into the new library. Each step is one pull request, merged at Adam's
go-ahead; device checkpoint 5 comes after step 5, and nothing else merges while he tests.

## Steps

1. **The Forums list.** `/forums`: one row per thread, unread first by last activity.
   Table (Title, Forum, Replies as "42 · 7 new", Last activity by default; Started by,
   Category, Board, Tags, Favorite, Following, Solved, You're in it, Muted under Columns),
   List (the phone's default) and By forum with unread totals and Mark all read; sort by
   last activity, most new replies, newest, most replies; filters: Unread, Following,
   threads I'm in, Solved or unsolved, a forum, a board. The panel counts unread threads.
2. **A thread's page.** `/forums/item/:key`: the first post, then the replies in order from
   `ThreadPosts`, read from the platform (Discourse topic, Lemmy comments, Hacker News
   through Algolia, Lobsters, Stack Exchange answers) or the thread's own feed; "New
   replies start here" at the last-read point with read replies folded into one bar; the
   original poster marked; long quotes collapsed; nested replies as an indented tree that
   folds per branch; an accepted answer copied to the top with Jump to solution. Follow,
   Favorite, Mute, Mark read (when the last reply is reached, by default), Reply on the
   forum (opens the site at that post).
3. **Add for Forums, and a forum's page.** Follow a forum from any address: the platform is
   detected and named ("Example Forum (Discourse) · 14 boards"), with its boards to pick
   and the latest five threads as a preview; add one thread from a link, tracked without
   following the forum; a site with no feed, and Reddit, say why Seymour can't follow
   them. Forums by name: Stack Exchange sites, Lemmy communities, and forums the name
   search finds. A forum's page: its boards with follow toggles, the platform and what it
   gives, and Search this forum where the platform allows, each result to follow.
4. **Keeping threads current.** Followed and open threads checked more often, quiet ones
   less; new replies on a followed thread float it up; Mute keeps a thread and stops its
   counts; a forum whose feed mixes new posts from many threads has them grouped back into
   their threads, which say "Earlier replies are on the forum"; a forum's whole history
   where its platform gives one. Settings, Sections, Forums: the panel counts unread or
   followed only, mark read at the last reply or on opening, hide quiet threads.
5. **Forums' depth.** Most new replies and the activity column; "replied to by N" on a
   post; Add Task from the thread waits for Tasks (R8) but the button's place is kept;
   cross-posts shown once, "also in" (8.3.4); muted words fold threads as in Articles.

Device checkpoint 5 comes after step 5.

## Decided here (Adam reviews later)

- A reply is never a row; the thread is the unit everywhere (modules/forums.md).
- A thread's conversation is kept on the device (`ThreadPosts`, never synced, as the data
  model says): each device reads it from the forum. Your place in it (`RepliesRead`,
  `LastReadPostID`), Following and Muted sync.
- Seymour reads; it never posts. Reply on the forum opens the forum.
- Reddit stays out ([decision 6](decisions/0006-outside-services.md)); the Add sheet says
  why in a sentence.
- Summarize new replies (8.2.2) waits: a summary made on the device needs a model the app
  doesn't carry yet. The setting isn't shown until it works.
- People you follow across a forum (8.4.1) come with People; right-click menus (8.7) with
  the rest of them, after R11.

## Decided while building (Adam reviews later)

- Picking boards keeps one source for the forum with the boards chosen in its options;
  its feed's threads from other boards don't come in. A forum's page turns boards on and
  off the same way. (Not one source a board: one forum stays one row in Following.)
- A thread you add from a link is followed, so it floats up and is kept current; it has
  no forum source, and a forum you follow later doesn't bring it in a second time.
- What a forum says when a thread is read whole (its reply count, accepted answer, last
  activity) is stored with a put of the thread, because those are the columns its source
  sends; a set can't change them.
- Followed threads are read whole every 15 minutes while busy, hourly once quiet for a
  day, every six hours once quiet for a week, at most ten a round; an open thread every
  two minutes. Threads you don't follow keep up through their forum's feed.
- A feed of a forum's newest posts is grouped back into threads by address; new posts are
  counted by the posts this device already has, not by date.
- Hide quiet threads defaults to a month. Followed threads always stay, and search finds
  quiet ones.
- Cross-posts: the same thread in two feeds (the same id), or the same link posted in two
  communities on one platform, shows once, "also in" the others. The same link on two
  platforms (Hacker News and Lobsters) is two conversations and stays two rows.
- Add Task on a thread is shown, turned off, until Tasks (R8).
- Activity counts replies by day from the posts this device read, so a thread you haven't
  opened (or whose forum gives no posts) shows no bars.
