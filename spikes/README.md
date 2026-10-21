# Phase 1 spikes

Throwaway prototypes that prove the riskiest parts of Seymour work before the real app
is built in Phase 3. Nothing here is production code; findings feed the architecture
document and decision records.

| Spike | Question it answers | Status |
| --- | --- | --- |
| [01-database](01-database/) | Can SQLite with full-text search run fast enough, and keep its data, inside a phone's browser? | Passing in desktop Chromium; awaiting iPhone and Android results |

## Running locally

Any static server on `localhost` works, since the browser's private file storage needs
a secure context:

```sh
cd spikes
python3 -m http.server 8765
# open http://localhost:8765/01-database/
```

## Spike 1 findings so far (headless Chromium, 50,000 posts)

- Storage mode: `opfs-sahpool`, which needs no special server headers.
- Write-ahead journaling with exclusive locking works, and makes single changes about
  3x faster.
- **Post state and post text live in separate tables.** With them combined, marking 500
  posts read took 1.4 s at 10,000 posts; split, it takes 21 ms at 50,000.
- An index on unread posts only (`WHERE is_read = 0`) keeps marking posts read cheap.
- Bulk imports drop the per-post search trigger and rebuild the search index once at
  the end.
- Every read check (search, lists, counts, opening a post) is under 50 ms.
- The screen never froze longer than 33 ms, because all database work runs in a worker.
- A large import runs at about 650 posts a second, so a new device should download a
  database snapshot rather than replay every change.
