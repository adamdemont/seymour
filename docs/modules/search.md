# Search

One box that searches everything in Seymour and, at the same time, finds things you
could add (Features group 2). Results are grouped, so it is always clear whether a result
is something you have or something you could follow. Built in slice R10 on the search
engine the first build proved.

## The box (2.1)

One field, large on the Search screen and in every header (/ focuses it), searching as
you type; recent searches under the empty box, each removable, kept on the device with a
Privacy switch; suggestions as you type for matching sources, categories and tags.

## Results (2.2)

In your library: every section, newest first, grouped by section with counts and filter
chips, matching words highlighted with a line of context (2.2.1). Your things: sources,
categories, tags, views, Saved and Tasks that match, as chips (2.2.2). Things you could
add: feeds found by name through the relay (Wikidata, Marginalia, the Kagi Small Web
list, the open podcast index, the YouTube API once granted), each with Follow and its
section; a pasted link recognized at once; a link to one article or video saved without
following its source; a feed already followed says so (2.2.3). Add Task from the words
typed, Shift+Enter too, parsed like quick add (2.2.4).

## Power (2.3)

Operators: source:, tag:, in:videos (or in:notes, in:tasks, in:journal for that group
alone), is:highlight, is:note and is:bookmark (that kind of note, with words or without;
the module research, Knowledge Manager quick wins), before:, after:, is:unread, is:saved and quotes, with
a Help link; dates in words (2.3.1). Whole posts: text, show notes, descriptions,
transcripts, captions, chapter titles and your notes, offline for what is on the device;
hits in audio and video jump to the moment (2.3.2). Typo tolerance and stems with Did
you mean (2.3.3). Save a search as a view, which is also Open as a table (2.3.4). A
table's own search stays in that table, with Search everything for this beneath it; find
in page inside an open post (2.3.5).

## Behavior (2.4)

Enter opens the first result, arrows move, results open in place and Back returns to the
spot; results are the tables' rows, so drag and right-click work; an empty result offers
the next step.

## Uses from the core

The full-text index over Items, detail tables and Moments; Views; the Add sheet's
detection for pasted links; the relay's name-search routes; Tasks' quick-add parser.

## Checks

- Results appear within 300 ms in a library of 50,000 items including transcripts and
  notes (Requirements).
- Each operator narrows correctly, alone and combined; "last week" and "in October" parse
  (2.3.1).
- A transcript hit jumps the player to the moment (2.3.2).
- A followed feed in the "could add" group says so instead of offering Follow (2.2.3).
- Saving a search puts it in Search's Views menu with its count and opens it as a table
  (2.3.4).
- A table's own search never leaves the table until Search everything is chosen (2.3.5).
- Recent searches clear from the Privacy switch and never sync (2.1).
