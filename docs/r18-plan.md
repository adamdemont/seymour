# Round 11: on the phone (plan)

Written November 21, 2026, after round 10 went live. Adam will test beta on several
Android phones and iPhones; the phone is where a feed reader is used most, a few minutes
at a time. Three habits phone readers have that Seymour doesn't yet answer: pulling a list
down to check for new things, swiping a row to deal with it without opening it, and
reading down a list with what's been scrolled past counted as read.

## Decided (prototype round 11, approved by me November 21)

- **Pull to check.** On a touch screen, pulling Home or a section's list down from the top
  shows "Pull to check for new", then "Release to check now"; letting go reads every
  source now (the same as r on a keyboard), with "Reading your sources now". Only from the
  very top, only with one finger, and never while a sheet is open.
- **Swipe a row.** In Articles' rows and cards, Podcasts' list, Videos' list and Forums'
  list on a touch screen: swipe right to mark it read (played, watched), or unread if it
  is; swipe left to make it a favorite, or not. The row shows what letting go will do as
  it moves; a short swipe springs back and does nothing. A toast says what happened, with
  Undo. Settings, Reading, "Swipe a row", on by default, for each device.
- **Read as I scroll past** (Settings, Reading, off by default, for each device): in
  Articles' rows and cards, an unread article whose bottom goes up past the top of the
  screen is marked read, as the Digest view always has. For people who read down a list
  of headlines and want what they skipped gone.
- **Nothing extra to download** for a computer: the touch code loads only on a touch
  screen, after the app has opened.

## Steps

1. All three, in one pull request (#272).

## As built

In #272: `app/gestures.js` (pull and swipe, loaded on a touch screen), the rows' data-swipe
marks, `useReadWhenPast` in Articles (the Digest's own, shared with rows and cards), two
settings, and the query `swipe.item`. Browser tests: "On the phone: swipe a row…" (with
touches as a phone sends them) and "Read as I scroll past…".
