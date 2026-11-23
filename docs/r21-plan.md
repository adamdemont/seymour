# Round 14: pictures (plan)

Written November 23, 2026, after the section polish. The Features tab promised, under the
reader (0.14.2), three things about pictures that weren't built: seeing one whole, its
description as a caption, and a choice of when pictures load. This builds them.

## Decided (prototype round 14, approved by me November 23)

- **See a picture whole.** Click or tap any picture in an article, a forum thread, an
  episode's or video's notes, or a post (in the timeline or on its page). It fills the
  screen on a dark ground with its description under it and "2 of 5" when the item has
  more; ← → or the side arrows, or a swipe, move between them. Double-click, double-tap,
  pinch or the wheel zooms, and a drag then looks around; 0 zooms out. Esc, ✕, a click
  beside the picture or a swipe down closes it. Open the picture takes it to a new tab.
  A Mastodon video plays there; a Bluesky one (a stream only Safari plays) opens on its
  site.
- **What opens.** A picture inside a link to another page keeps the link. One inside a
  link to a picture opens the linked one, usually bigger. Icons and emoji (under 64
  pixels) don't open. Each picture that opens is a button, for the keyboard (Enter) and
  screen readers.
- **Descriptions as captions.** In an item's text, a picture's description shows under it
  in small type when it says something: not a file name (IMG_2041.JPG), not a placeholder
  ("image", "photo"), not a custom emoji's :name:, and not words already beside it (its
  figure's caption, the line after it). Screen readers skip the caption, since they read
  the description already.
- **When pictures load** (Settings, Reading, Load pictures, per device): Always (the
  default), Not on mobile data, or When I tap. A held picture is a Show picture box
  (named by its description for a screen reader); a held icon shows its description as a
  word; a post's held pictures are one Show N pictures button. Until then the picture's
  site doesn't see you. Not on mobile data works where the browser can tell (Chrome on
  Android, or any browser's data saver); elsewhere pictures load. Lists' small pictures
  and Social's Media view are not held: they're small, or you chose to see pictures.
- **No cost to the first download beyond 1.6 KB.** The viewer loads the first time a
  picture opens, and the captions and buttons with the first text shown.

## Steps

1. All of it, in one pull request.
