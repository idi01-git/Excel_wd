# Backend measurements

Measured on the local Next.js development server with the configured remote PostgreSQL database. These are guest GET requests, with no account cookies or writes. They measure time to receive the entire API body, including network and development overhead. They do not measure browser rendering, production traffic or signed-in performance.

Run `npm run dev`, then `npm run test:backend` in a second terminal. Each row uses a first request followed by five serial samples. The benchmark first looks up a public article slug using the publications list, so even the first timed list request can be warm. A first request is not a guaranteed cache miss.

| Route | Before median (ms) | After run 1 median (ms) | After run 2 median (ms) | Run 2 samples (ms) |
| --- | ---: | ---: | ---: | --- |
| Publications | 1089 | 29 | 46 | 63, 54, 44, 46, 41 |
| Poems | 1204 | 42 | 51 | 63, 65, 49, 51, 49 |
| Events | 520 | 29 | 40 | 47, 36, 39, 40, 47 |
| Activities | 471 | 26 | 24 | 55, 68, 24, 18, 24 |
| Article | 1411 | 1029 | 1283 | 1792, 1184, 1380, 1189, 1283 |
| Search for life | 599 | 3421 | 668 | 396, 731, 2423, 668, 461 |
| Members (experimental join, reverted) | 657 | 9540 | 1056 | 1056, 876, 1207, 1878, 813 |
| Alumni | 628 | 485 | 875 | 408, 875, 998, 1381, 706 |

The first four routes can reuse public data. All eight response fingerprints matched before and after, including array order and field values. A repeat Members request took 21,720 ms in run 1 and the first Poems request took 13,755 ms. The live database path is still highly variable. Search, Members and Alumni did not demonstrate a reliable improvement. These small samples cannot separate network variance from application changes.

## Paired query checks and final Members retest

After a failed connection attempt, the read-only comparison completed. Each pair used the same Prisma client and remote database with a warmup and six timed calls per variant, alternating which ran first. No test results or account data were written to the database. The guest directory comparison used stubbed session and presentation helpers to isolate data retrieval. The new search path also serialized its response.

| Operation | Original median (ms) | Candidate median (ms) | Decision |
| --- | ---: | ---: | --- |
| Search | 508 | 365.5 | Keep single statement |
| Alumni | 654.5 | 414.5 | Keep single statement |
| Members | 610 | 673.5 | Restore original Prisma query |

The final Members endpoint retains the read retry. A separate HTTP retest gave 804 ms for the first request and 565, 532, 515, 597 and 540 ms on repeats, for a median of 540 ms. The original response fingerprint matched. The underlying query was restored, so the difference from the 657 ms baseline may simply reflect connection variability.

## Database checks

Read-only PostgreSQL EXPLAIN ANALYZE checks of five representative operations (latest publications, interaction grouping, notifications, book ordering and gallery ordering) showed 0.070 to 0.186 ms inside PostgreSQL. These are individual plan execution times, not full API times. No new indexes, pool settings, migrations or shortened deadlines were applied. The latest nine published documents had 119,493 bytes of JSON text, versus 46,182 bytes for their first four blocks. The preview query now selects those blocks in PostgreSQL. This comparison excludes metadata and wire encoding.

## Reliability checks

Run `npm run test:performance` for offline tests. The suite uses mocked failure and concurrency cases. It does not publish or change live content. For server-side timing logs set `DB_TIMINGS=true` before starting development. Read labels, elapsed milliseconds and retry flags are logged without query parameters. A retry can extend waiting time if the database is unavailable.

On a staging account, check a guest list followed by a signed-in visit, likes, bookmarks, edits and unpublishing. Confirm guest flags stay false, signed-in flags match the account, and changes appear after invalidation. In a disposable draft, type during a slow save, interrupt connectivity, reconnect and save again. Confirm the newest text and images survive a reload. A tab warning is not an offline backup.
