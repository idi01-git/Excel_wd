# Excelsior performance checks

Run **npm run test:performance** in the project root. It uses the installed TypeScript tooling and Node's test runner. It makes no network requests and needs no login. Run **npx tsc --noEmit** for the application type check.

## Five-minute visual check

Open the local app with **npm run dev** if it is not already running. Use Chrome at 1366 x 768 and at 390 x 844 with touch enabled. Repeat the shelf checks in dark mode and on a real phone if available. Compare the same five books before and after, with the same browser, zoom, theme and device pixel ratio.

| Action | Expected result |
| --- | --- |
| Scroll slowly to the homepage shelf, then quickly past it and back. | Correct covers and angles. No blank flash, black rectangles, double images or missing shadows. |
| Hover over each book, then move away. On mobile, scroll through the books. | Desktop sheen and return motion stay smooth. The centered mobile book comes forward. |
| Switch tabs for 10 seconds while the shelf is visible. Return and scroll immediately. | The shelf resumes without a frozen frame or a jump. |
| On /editors-shelf, open the first, middle and last book. Close each, including once with Escape on desktop. | Correct text and artwork. Desk shadows are present when the shelf returns. |
| On your profile, use Load More by mouse and keyboard. Open Edit Profile, select an image, cancel, then reopen. | Same button motion and count. Cropper opens with the selected image. No form state is lost unexpectedly. |
| Open login, registration and forgot-password. Choose a photo on registration. | Same wordmark and hover. Cropper opens on the first selection. |
| Open a temporary draft, edit text, wait for save, reload, and open the cover cropper. | Saved content survives. The editor is ready when the loading view clears. |

## Fallback and performance checks

- In DevTools Network, block only a saved shelf snapshot URL, leaving the original cover available. Reload the homepage. Live books should still render. Remove the block afterward.
- In a development database, open the admin shelf. The first visit can regenerate older snapshots. After synchronization finishes, reopen with the same books. No redundant snapshot uploads should occur. Reorder two test books and verify the correct covers and angles on the homepage.
- For timing measurements use the same production build settings before and after. In DevTools Performance, record the same scroll path and a 10-second idle period well away from the shelf. Look for shelf draw calls and long tasks. The homepage shelf should skip offscreen draws and synchronous WebP encoding.
- In Chrome Task Manager, watch memory while navigating between the homepage and Editor's Shelf ten times. Allow idle time after each cycle. Look for continued growth after warm-up, missing textures, or WebGL context errors. A retained cache alone is expected. Browser process memory is not a precise measure of GPU allocations.
- Use Network with cache disabled to confirm the editor and cropper are absent on unrelated routes. On a slow connection check the first upload, keyboard navigation and first profile edit. Check Console for failed chunks.

The automated tests cover decisions in isolation. They do not measure GPU memory, frame rate, actual network transfer, or visual parity.


## Image and page loading

Use a fresh tab for each cold run. In Chrome DevTools, select Fast 4G and 4x CPU slowdown, disable cache, and record a reload at both viewport sizes above. Then enable caching and revisit the same page. Compare three runs against the previous deployment on the same device. Compare the median time until the main image appears, image bytes transferred, and any layout jumps. Development compilation time can distort the first run.

| Action | Expected result |
| --- | --- |
| Open the homepage, then scroll to the shelf. | The entrance does not wait for shelf covers. Card fronts and the settled mobile ribbon show the same artwork. Check Network for duplicate transferred covers, ignoring memory cache hits. |
| Visit Library, Gallery, Members, Alumni, Events, Activities, Achievements and Publications. | With a healthy database, initial records arrive in the page response. No second browser request for the same list on mount. Inspect currentSrc on covers and posters at both widths. |
| Search the library, filter by genre and open a book. | Correct cover, availability, rating and description. The banner keeps its original crop. |
| Change publication categories quickly, search, paginate and reload. | The last selection wins. No automatic fetch of every category. Check likes and bookmarks after signing in and signing out. |
| Switch Events between past and upcoming. Open a past event, then open and close its gallery twice. | No full gallery download before opening. Thumbnails and full-size lightbox images retain their crops. Check keyboard controls and the correct download link for the current role. |
| View Alumni as a guest and as a permitted staff member in separate sessions. | Guest responses contain no restricted contact details. Staff retain their existing access. |
