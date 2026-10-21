# Phase 1 spikes

Throwaway prototypes that prove the riskiest parts of Seymour work before the real app
is built in Phase 3. Nothing here is production code; findings feed the architecture
document and decision records.

| Spike | Question it answers | Status |
| --- | --- | --- |
| [01-database](01-database/) | Can SQLite with full-text search run fast enough, and keep its data, inside a phone's browser? | Passing on Windows and Android; iPhone checked at the end of Phase 1 |

## Running locally

Any static server on `localhost` works, since the browser's private file storage needs
a secure context:

```sh
cd spikes
python3 -m http.server 8765
# open http://localhost:8765/01-database/
```

## Spike 1 results on real devices (50,000 posts)

| | Edge, Windows desktop | Chrome, Galaxy S21 | Samsung Internet, Galaxy S21 | Chrome, Pixel 3a |
| --- | --- | --- | --- | --- |
| Checks passed (version 1) | 16 of 16 | 16 of 16 | 16 of 16 | 15 of 16 |
| Import 50,000 posts | 8.9 s | 9.4 s | 9.6 s | 24.5 s |
| Searches | 0.6–4.5 ms | 0.9–8.2 ms | 1.0–6.2 ms | 3.3–16.8 ms |
| Lists of 200 posts | ≤ 33.8 ms, all lists | ≤ 1.3 ms | ≤ 1.4 ms | ≤ 4.4 ms |
| Unread counts by category, recounted | ≤ 33.8 ms | 25.1 ms | 25.2 ms | 98.7 ms |
| Posts per month, recounted | ≤ 33.8 ms | 46.9 ms | 48.2 ms | **134 ms (target 100)** |
| Mark one post read | 9.7 ms | 3.9 ms | 3.4 ms | 13.7 ms |
| Mark 500 posts read | 1.6 ms | 5.6 ms | 5.2 ms | 10.9 ms |
| Mark a whole category read | 15.7 ms | 54.2 ms | 59.4 ms | 108 ms |
| Longest screen freeze | 31.6 ms | 17.7 ms | 19.4 ms | 33.5 ms |
| Space the browser allows | 11.3 GB | 11.1 GB | 67.6 GB | 11.1 GB |
| Space the browser reports as used | Not recorded | 352 MB | 352 MB | 352 MB |

Only the summary of the Edge run was kept, so its list timings show the slowest list.
The iPhone check waits for a borrowed iPhone or a cloud device service at the end of
Phase 1.

## Spike 1 findings

- Storage mode: `opfs-sahpool`, which needs no special server headers.
- Write-ahead journaling with exclusive locking works, and makes single changes about
  3x faster.
- **Post state and post text live in separate tables.** With them combined, marking 500
  posts read took 1.4 s at 10,000 posts; split, it takes 2–21 ms at 50,000.
- An index on unread posts only (`WHERE is_read = 0`) keeps marking posts read cheap.
- Bulk imports drop the per-post triggers, then rebuild the search index and running
  totals once at the end.
- **Counts come from running totals, not recounts (version 2).** Posts are never
  deleted automatically, so libraries only grow. Recounting unread posts by category
  and posts per month took 99 ms and 134 ms on the Pixel 3a at 50,000 posts and would
  keep growing. Small totals tables kept exact by triggers answer the same questions in
  about 1 ms at any size; the triggers add a few milliseconds to marking posts read.
  Month totals use the device's time zone and are rebuilt once if it changes.
- The screen never froze longer than 34 ms on any device, because all database work
  runs in a worker.
- **The browser's "space used" figure can't be trusted for Seymour's own usage.** For
  the same 137 MB database, Chrome and Samsung Internet on Android reported 352 MB on
  both phones, to within a few bytes, while desktop Chromium matched the real file size
  exactly. Seymour adds up its own files for the storage
  meter and uses the browser only for the space allowed. Spike 4 checks the real file
  sizes on a phone.
- Even the Pixel 3a imports about 2,000 posts a second, but a new device should still
  download a database snapshot rather than replay every change.
