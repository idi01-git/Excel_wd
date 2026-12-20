# Page loading checks

Run `npm run test:performance` offline. With the app running on localhost port 3000 and the database connected, run `npm run test:pages`. The latter uses anonymous GET requests and picks examples from the public lists. To compare releases, use the same content, server mode, and network. Run a production build separately from the dev server.

## Local development measurements

Milliseconds from request start until the first h1 arrives in the HTML stream. Repeat values are medians of three additional requests. The first request may include development compilation. These are not browser paint, image completion or interaction timings.

| Page | Before repeat | After first | After repeat |
| --- | ---: | ---: | ---: |
| Public profile | 2272 | 1654 | 1109 |
| Book | Client fetch | 1118 | 238 |
| Event | Client fetch | 3710 | 1311 |
| Activity | Client fetch | 1462 | 340 |
| Article | Client fetch | 1016 | 256 |

The four client-fetched headings previously required browser JavaScript. No comparable baseline was recorded for them. All five passed in the final run. An earlier run failed for Profile and Event when Prisma could not reach Supabase. Repeat results vary with the database connection and cache state.

## Browser checks before release

1. In a desktop browser and a narrow mobile viewport, test a fresh visit and a repeat navigation. In DevTools repeat with Slow 4G, 4x CPU slowdown and Data Saver if supported. Record LCP, layout shifts and time to the first successful interaction.
2. Compare the same profile signed out, as the owner and as a different member. Check tab order, dates, follow status and counts. Only the owner should see private drafts and bookmarks.
3. Open the workspace with a long test draft. Confirm the list response excludes article bodies. Open two different drafts in turn and check title, body, cover and byline. In a disposable draft type immediately, wait for saved status and reload. Test offline recovery and confirm a different ordinary account cannot load the draft.
4. Check notification filters under rapid switching, issue requests, registration status, book availability and article interactions. Verify sign-out clears personal state. Use staging for writes.
5. Compare admin totals with their filtered lists. Check the moderator queue and thumbnails at mobile and desktop widths.
