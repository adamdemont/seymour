# Watches

Added December 11, 2026 (the "See More" plan's engine for "tell me when"). Rows in the
synced `Watches` table ([data-model.md](../data-model.md)); checked by
[app/watches.js](../../app/watches.js) in the tab in charge, when Seymour opens and every
five minutes while it's open. Adam decided (December 11) there is no server-side checking
yet: nothing about what a person watches leaves their devices.

| Kind | Target | Finds |
| --- | --- | --- |
| Words | `{ words, sections }` | Items that arrived since the last check whose title holds the words (case folded, `watches.words`), in those sections or all that are on; never a private category's |
| Weather | `{ place }` | New National Weather Service warnings for a US place in My places (`/api/svc/weather/alerts`), while Weather is on |

What a watch found is kept on it (`Hits`, the latest 20) and the ids it has told
(`Seen`, the latest 200) sync, so each thing is told once on every device. A notification
goes out where the device allows them, never in quiet hours (it's found again after).

Next kinds, in the plan's order: job searches (Jobs), price below a target (Products),
and a page changing (today's page watches as sources).
