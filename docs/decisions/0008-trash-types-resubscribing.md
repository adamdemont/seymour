# 8. The Trash, item types and resubscribing in the data model

> **Amended November 8, 2026** by [decision 11](0011-new-direction.md): an item's type becomes its section (Articles, Events, Forums, Social, Podcasts, Videos) plus a kind within the section (post, newsletter issue, liveblog; boost, reply; trailer, bonus; short, live, premiere), still taken from the feed unless the content or the person says otherwise. The Trash, deleted-stays-deleted and resubscribing rules stand; the data model is rewritten in slice R1.


Decided October 27, 2026. It updates [decision 4](0004-sync.md) for the Features tab's
Trash (0.1.1), deleted items staying deleted (0.1.2), resubscribing (0.4.17), per-item
types (0.4.6, 0.4.18) and the new modules. The full design is in
[docs/data-model.md](../data-model.md) and [docs/sync.md](../sync.md).

## Decision

- **Posts are now items.** Everything a feed brings is an item, whatever its type; "post"
  is the Social type's items. The tables are `Items`, `ItemBodies`, `ItemTags` and
  `ItemSearch`.
- **Deleting moves things to the Trash.** Items, feeds, categories, tags, rules, titles
  and offline copies get a `TrashedAt` time (and `TrashedWith`, the key of what they went
  in with). It syncs as an ordinary change, so restoring is just another change. Only
  deleting from the Trash, or emptying it, is a delete, and decision 4's rule stands for
  that: deletes are for good.
- **A feed's items follow it into the Trash** on each device (`Items.FeedTrashed`), so
  trashing a feed is one change. Lists, counts and search leave the Trash out, and every
  list index skips it.
- **An item's type is worked out on each device:** the type you gave it, else what it
  holds (an audio file, a video, a start time), else its feed's. This replaces decision
  4's rule that a post's type follows its feed. Changing a feed's type is one change;
  "only new items" gives the existing ones their old type as their own.
- **Resubscribing can bring deleted items back** without changing the merge rules. The
  feed records when you resubscribed (`ForgiveDeletesBefore`); an item deleted before
  then comes back under the next key after its old one, a key every device works out the
  same way. The old key stays deleted. A row's delete stamp is now the oldest delete that
  reached it, so every device agrees on what was deleted before the resubscribe.
- **Starting fresh makes a new copy of the feed,** with a random key, fetched in full;
  the old one and its items go to the Trash. You chose this on October 27 over marking
  the same feed's items unread.
- **A feed deleted for good and subscribed to again** gets the next key after the old
  one, so it starts empty and two devices that do it make one feed.
- **An item a feed changes is sent again** (an event moved, an alert updated, an incident
  resolved). The newest put's fixed columns win, and your own changes stay.
- **Titles you track get their own table,** `Titles`, with `TitleTags` and `TitleSearch`,
  for the Entertainment tab.
- **The schema stays version 1,** since nothing has shipped.

## Why

- **The Trash can't be a delete.** Deletes are for good, so a Trash built on them couldn't
  restore anything once another device had the delete. A synced time can be undone.
- **One change per feed, not per item.** Working out an item's type and its feed's place
  in the Trash on each device keeps a feed with 30,000 items to one change, as decision 4
  did for deleting a feed. In a 100,000-item library, moving the busiest feed to the Trash
  with its 450 items took 9 ms, and changing its type 6 ms.
- **Keys move on instead of deletes being undone.** Letting a put undo a delete would need
  new merge rules, and a set that arrived before the put could be lost on one device and
  kept on another. A new key is an ordinary new row, so the existing rules, tests and
  simulation all still hold.
- **It's proven.** New tests cover each part, and the randomized simulation now includes
  the Trash, emptying it, every way of resubscribing, items' own types, feeds changing
  items and titles; every device still ends identical, and the running totals match a
  recount.

## Set aside

| Option | Why not |
| --- | --- |
| The Trash as a separate table rows move into | Every link, tag and total would have to move with them, on every device, for something you may undo a moment later |
| Undoing a delete when an item is fetched after you resubscribe | Needs new merge rules, and a change made before the item came back could be lost on one device but not another |
| Starting fresh by marking the same feed's items unread | Your choice on October 27: a new copy is simpler and keeps the old items restorable from the Trash |
| Storing each item's type and syncing it | Changing a feed's type would be one change per item, and devices could disagree |
| The Entertainment template's Works and detail tables | Seymour follows titles rather than cataloging them; details come from each source and are refreshed from it |
