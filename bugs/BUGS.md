# Bug log

<!-- One entry per bug: BUG-<n>, date, linked task, severity (critical/major/minor), steps to reproduce, expected, actual, status (open/fixed/verified). -->

## BUG: task-9 accessibility test failed once on desktop (flaky)
- Severity: minor (test only)
- Linked task: TASK-9 (seen during the site-v1 full run after merging TASK-10)
- Found: 2026-11-19 by the main session
- What happened: the full suite on site-v1 (5442abf) had 93 passed, 1 failed, 2 skipped. The failure was `[desktop] tests/task-9.spec.js:23 no images without alt, no unnamed buttons, no skipped heading levels`. Re-running tests/task-9.spec.js on desktop with --repeat-each 3 passed 12/12, so it is intermittent. The error text was not captured.
- Status: verified (QA 2026-11-19: 2 full runs on 0732ddb, 137 passed, 3 skipped, 0 failed each)
- Cause: tests that did not block Google Fonts waited on fonts.googleapis.com / fonts.gstatic.com over the real network, which stalled `load` / `networkidle` under full-suite load; the default worker count (half the CPUs) on WSL added to the load.
- Fix: playwright.config.js now starts Chromium with `--host-resolver-rules` that make both Google Fonts hosts fail DNS at once, for every test in both projects (no spec edits; page.route mocks such as tests/github-mock.js are unaffected). `workers` capped at 4 (2 on CI), `retries: 0`. Verified with 3 full-suite runs in a row: 137 passed, 3 skipped, 0 failed each (3.1m, 3.4m, 2.4m).

## BUG-1: Admin page scrolls sideways at 375px (header "View site" button runs off screen)
- Found by: QA
- Task: TASK-6 (found while testing TASK-11; the header is unchanged by TASK-11, the GitHub panel itself fits)
- Severity: minor
- Steps to reproduce: 1. Open /admin/index.html at a 375px wide viewport. 2. Check `document.documentElement.scrollWidth`.
- Expected: no horizontal scroll (scrollWidth 375).
- Actual: scrollWidth is 393. The `View site` link in `.site-header-inner` ends at x=393, because the PUZZ KEZZ wordmark plus the EVENT MANAGER badge leave too little room.
- Status: verified (QA 2026-11-19: 2 full runs on 0732ddb, 137 passed, 3 skipped, 0 failed each)
- Cause: the wordmark (nowrap) plus the inline EVENT MANAGER badge and the View site button need more than 375px on one row.
- Fix: css/admin.css - below 480px the badge drops under the wordmark (display block, margin var(--space-1)), so the header stays one row with View site on screen like the storyboard. New test in tests/task-6.spec.js checks scrollWidth <= clientWidth and the button edge at 375px.

## BUG-2: Several older tests failed under full-suite load on TASK-11 QA run (flaky)
- Found by: QA
- Task: TASK-1, TASK-6, TASK-9, TASK-10, TASK-11 (tests only)
- Severity: minor (test only)
- Steps to reproduce: 1. Run the whole suite with default workers (5.9 min, heavy load). 2. 5 desktop tests fail: task-1.spec.js:81 (no horizontal scroll), task-6.spec.js:52, task-9.spec.js:5, task-10.spec.js:200, task-11.spec.js:174.
- Expected: pass.
- Actual: timeouts / detached frame / attribute not set in time. All five pass when re-run with --workers=2. The product code is not at fault. The tests that do not block Google Fonts are the likely cause.
- Status: verified (QA 2026-11-19: 2 full runs on 0732ddb, 137 passed, 3 skipped, 0 failed each)
- Cause: tests that did not block Google Fonts waited on fonts.googleapis.com / fonts.gstatic.com over the real network, which stalled `load` / `networkidle` under full-suite load; the default worker count (half the CPUs) on WSL added to the load.
- Fix: playwright.config.js now starts Chromium with `--host-resolver-rules` that make both Google Fonts hosts fail DNS at once, for every test in both projects (no spec edits; page.route mocks such as tests/github-mock.js are unaffected). `workers` capped at 4 (2 on CI), `retries: 0`. Verified with 3 full-suite runs in a row: 137 passed, 3 skipped, 0 failed each (3.1m, 3.4m, 2.4m).

## BUG-3: TASK-12 tests miss under load (double-click "Step 1 of 7" wait, addEvent "Saved" wait) (flaky)
- Found by: QA
- Task: TASK-12 (tests only; also seen once in tests/task-10.spec.js:103 under the same load)
- Severity: minor (test only)
- Steps to reproduce: 1. Run `npx playwright test` while the machine is busy (other sessions running Playwright). 2. The "double-clicking Publish" test (tests/task-12.spec.js:474, delay at :463) waits for `Step 1 of 7`, which shows only during a 600ms delay, so it can miss. Also seen once: `[phone] task-12.spec.js:71` timed out in `addEvent` waiting 5s for "Saved PUB", and `[desktop] task-10.spec.js:103` timed out on the full-size swap.
- Expected: pass every time.
- Actual: intermittent timeout. Each passed on immediate re-run (task-12:71 phone 8/8, task-10:103 desktop 5/5). The product behaves correctly (QA checked the double-click and lock behaviour by hand).
- Status: verified (QA 2026-11-19: task-10/11/12 --repeat-each=3 261 passed 3 skipped 0 failed; full suite 189 passed 3 skipped 0 failed; mock still strict; 10 of 10 real phone taps on Save event and Publish worked with smooth scrolling)
- Cause: (1) the lock/busy checks raced fixed mock delays (600ms Publish, and the same pattern in the Discard lock test's 1200ms and task-11's 400ms "Testing..."), so under load the request finished before the checks ran; (2) `addEvent` lost its Save click: on the phone layout the page smooth-scrolls (`scroll-behavior: smooth`) to the far-down Save button, and under load mouse-up landed after the scroll moved it (Save stayed focused, no submit, status empty for 30s) - a race, not slowness; (3) the task-10 full-size swap (fetch + decode a 2400x1600 PNG, cross-fade, then src swap) can take over the default 5s under load. No product bug.
- Fix: tests/github-mock.js - new strict `github.hold(match)` that keeps one matching request open until the test calls `release()` (`arrived` resolves when it reaches the mock; an unreleased hold fails the test). tests/task-12.spec.js - double-click Publish and Discard-lock tests hold the GitHub read until the locked state (and the forced click) is checked, then release; `addEvent` uses the keyboard (Enter on New event, Enter in the name field) and the 15s result wait. tests/task-11.spec.js - Test connection holds the request until "Testing..." is checked. tests/task-10.spec.js - the swap wait after release() is 15s. Runs: task-12 + task-10 --repeat-each=3: 198 passed, 0 failed; full suite twice: 189 passed, 3 skipped, 0 failed each (4.3m, 4.6m).

## BUG-4: A reload loses the pending site photo but keeps the draft choice (Publish can send a portrait path with no file)
- Found by: QA
- Task: TASK-14
- Severity: minor (already noted by the reviewer as a nice-to-have)
- Steps to reproduce: 1. In /admin/ Site photos, make a Portrait and click "Use for Portrait". 2. Reload the page. 3. Look at the Publish panel.
- Expected: the pending list and the draft agree (either the photo is still pending, or the draft choice is reset).
- Actual: the pending file is gone (in memory only), but `puzzkezz.site.draft` still has `portrait: "media/site/portrait.webp"`. The Publish panel shows "~ data/site.json changed" and the Publish button is enabled, so a publish would point `data/site.json` at a file that is not in the repo (the public page then falls back to the placeholder). Not reproduced: "a pending share image survives Discard" was not separately checked.
- Status: verified (TASK-16, QA 2026-11-19: repro by hand now stops with the message naming media/site/portrait.webp, no write)
- Fix: Publish now checks the `portrait` in the data/site.json and every reel `thumb` in the data/reels.json of the commit against the repo tree (after the tree read, before the removal dialog and any write; also on Try again). A path that is neither a file on GitHub nor a file of this publish stops the publish with "Portrait points at a photo that is not on GitHub and not in this publish: media/site/portrait.webp." (reels: "Reel cover <kana> (<id>) ..."), with no POST or PATCH (`brokenSitePhotoLinks` in js/admin/publish.js). Repro test: tests/task-16.spec.js "BUG-4 repro" (Use for Portrait, reload, Publish).

## BUG-5: Undoing an attach on a published SAMPLE event does not bring back its "Sample" tag
- Found by: QA
- Task: TASK-16
- Severity: minor (known nice-to-have from the reviewer; reproduced)
- Steps to reproduce: 1. Published event X has `sample: true` (all 8 live events do). 2. In /admin/ attach a new photo pair to X (this drops `sample` from the draft). 3. Press "Remove from publish" on the pair.
- Expected: X is back to what is live, including its SAMPLE tag; the button reads "Nothing to publish".
- Actual: the note says "Photo for CF 2026 set back to the published photo." and the photo is back, but the event row no longer shows "SAMPLE" and the Publish button stays enabled ("Publish to GitHub"). The next publish drops `sample` from the live event.
- Status: verified (QA 2026-11-19)
- Cause: `revertPhoto` only put back `photo` / `photoFull`; the `sample` flag that `attachPhoto` deletes was never restored from the published events.json.
- Fix: `revertPair` (js/admin/publish.js) passes the published event's `sample` value (looked up in the same base events.json as the photo, both the "published photo" and "no published photo" branches) and `revertPhoto` (js/admin/manager.js) sets it back. Tests in tests/task-16.spec.js.

## BUG-6: "Remove from publish" overwrites an unsaved typed photo path in the open form
- Found by: QA
- Task: TASK-16
- Severity: minor (known nice-to-have from the reviewer; reproduced)
- Steps to reproduce: 1. Attach a pair to published event X (form open). 2. Type another path into Display photo without saving. 3. Press "Remove from publish".
- Expected: the unsaved typed path is kept (or at least the user is warned).
- Actual: the draft matched the pair so it is reverted, and the form field is replaced by the published path; the typed text is lost. The note is shown.
- Status: verified (QA 2026-11-19). Note: if the user then saves the form, the typed path is saved with the pair's old full-size path (file no longer pending), and the Sample tag is not restored; Publish then stops with the TASK-16 "not on GitHub" message, no write. Safe, minor.
- Cause: `revertPhoto` always wrote the reverted paths into the open form's Display / Full-size photo fields, whatever they held.
- Fix: `revertPair` passes the pair's own paths; `revertPhoto` only updates the form fields (and preview) while both still hold exactly those paths. Otherwise the typed text is left alone and the saved draft is still set back (the note is shown as before). Files: js/admin/manager.js, js/admin/publish.js; test in tests/task-16.spec.js.

## BUG-7: /admin/ Publish targets branch `main`, but GitHub Pages serves `site-v1`
- Found by: release-manager (release check for v1.0.0, 2026-11-19)
- Task: TASK-11, TASK-12
- Severity: major (release blocker)
- Steps to reproduce: 1. Open js/admin/github-config.js: `branch: 'main'`. 2. On origin the only branch is `site-v1` (the default branch, served by GitHub Pages). 3. In /admin/ with a real token press "Publish to GitHub".
- Expected: Publish reads `git/ref/heads/site-v1` and moves `refs/heads/site-v1`, so the live site updates; Test connection says "(site-v1)".
- Actual: Publish reads `git/ref/heads/main`, which does not exist on origin (404), so it fails; if a `main` branch existed, the commit would go to a branch the live site does not serve. Discard / Test connection also read `?ref=main`.
- Status: verified
- Cause: the publish branch in js/admin/github-config.js was set to `main` while the repo's default and Pages branch is `site-v1`; the tests hard-coded `main` too, so they could not catch it.
- Fix: js/admin/github-config.js now has `branch: 'site-v1'` with a comment that it must match the branch GitHub Pages serves (all API paths and the UI text already read `GITHUB.branch`). tests/github-mock.js reads the branch from that config file and exports `BRANCH`; tests/task-11..16 specs use `BRANCH` for `heads/...`, `ref=...` and the "Connected to ... (branch)" text, so they cannot drift again. Wording updated in docs/plan.md, docs/style-guide.md and storyboard/admin/index.html.
- QA re-test (2026-11-19): verified. Full publish (events + photo pair + portrait) only requested git/ref/heads/site-v1 and PATCH git/refs/heads/site-v1; "Connected to ... (site-v1)" and the Publish hint name site-v1; no heads/main or ref=main in js/admin/tests/storyboard; with the app set to main and the tests expecting site-v1, task-11/12 tests fail; full suite 359 passed, 3 skipped.

## BUG-8: 18 older admin/data tests still expect the old 8 sample events (fail since the 21 real events went in)
- Found by: programmer (full-suite runs while building TASK-21 / TASK-22, 2026-11-23, system Chrome)
- Task: TASK-2, TASK-6, TASK-10, TASK-11 (tests only); caused by the 2026-11-23 change "replaced sample events with the 21 real events"
- Severity: major (the full suite cannot pass, so no task can meet "earlier tests still passing")
- Steps to reproduce: on `task/TASK-20-events-hall-bangai` (and the TASK-21 / TASK-22 branches) run the full suite: `npx playwright test` (desktop + phone).
- Expected: the full suite passes.
- Actual: the same 9 tests fail in both projects (18 failures): tests/task-2.spec.js:6 "sample events.json follows the format" (expects `sample: true`), tests/task-6.spec.js:11, :23, :32, :53, :65, :74, tests/task-10.spec.js:202 and tests/task-11.spec.js:135. They count `.event-row` (expect 8 or 9, get 21 or 22) or look for the old SAMPLE events. The app itself is fine: data/events.json now holds the 21 real events with no `sample` flag.
- Also seen once under full-suite load (passed in the next full run and in 3 repeated runs on their own): tests/task-12.spec.js:266 (desktop) and tests/task-19.spec.js:295 (phone). Same kind of load flake as BUG-2 / BUG-3.
- Status: verified (QA 2026-11-23 19:30 run on site-v1 702876d, system Chrome: full suite 494 passed, 4 skipped; only task-19.spec.js:253 and qa-idea-12.spec.js:158 failed because this sandbox's proxy/DNS adds a Google Fonts console error; with fonts stubbed the task-19 test passes, qa-idea-12 passes with proxy bypassed)
- Cause: commit 8b057d5 replaced the 8 SAMPLE events in data/events.json with the 21 real events, but the tests read the real file (counts 8/9, Omatsuri first, `sample: true`). The load flakes are real test races: task-3 "first two polaroids load eagerly" read `.polaroid img` with `evaluateAll` (does not wait) right after `goto`, before the hall rendered; task-12 "Reload alone does not re-base" clicked Reload and then waited for `data-publish-ready="true"`, which the old page already had, so the next click could race the reload.
- Fix (tests only, no product code): the old 8 samples are kept as tests/fixtures/sample-events.json, exported from tests/helpers.js as `SAMPLE_EVENTS`. tests/task-6.spec.js mocks data/events.json with them in beforeEach (all checks unchanged: 8 rows, 9 after add, 7 after delete, sample flag removed on edit, export 8, import/discard). tests/task-10.spec.js:202 mocks them for that test (the new 2026-09-12 event must be first; with real data a 2026-11-07 event sorts above it). tests/task-11.spec.js:135 counts rows before adding and expects one more (works with any data). tests/task-2.spec.js: the old file check now runs on the fixture (8+ samples, 2024-2026, all `sample: true`), plus a new test that the real data/events.json has version 1, 8+ events across 2024-2026, unique ids, every event passing `validateEvent`, and no `sample` flag. Flakes: tests/task-3.spec.js waits for the 4 polaroid images before reading `loading`, and the reduced-motion test waits for the 4 stations before reading transforms (and checks it read 4, so an empty list cannot pass); tests/task-12.spec.js waits for the reloaded page's `load` event before the ready check.
- Not fixed here: tests/task-19.spec.js:295 is only on the TASK-19..22 branches (not touched). It calls `noHorizontalScroll` right after `goto`, before the hall / Hall ??? section has rendered, so the scroll check can run on an unfinished page. Suggested fix on that branch: wait for `#hall-bangai` (or the station count) to be visible before `noHorizontalScroll`. Also note tests/task-3.spec.js on TASK-22 expects 5 stations in the reduced-motion test; the merge of this branch will need that number kept at 5 there.
- How verified (system Chrome, /tmp/pwconf config): task-2/6/10/11 specs 57 passed, 1 skipped; task-6 + task-10:204 + task-11:135 --repeat-each=3 48 passed; task-3 + task-12:266 --repeat-each=3 54 passed; full suite twice: 369 passed, 3 skipped, 0 failed (5.7m, 5.8m).

## BUG-9: gallery.html renders an image without alt text (exists on site-v1, found during TASK-24 QA)
- Found by: QA
- Task: none (public Gallery, TASK-8 area; not caused by TASK-24, which only changes /admin/)
- Severity: major (accessibility: the missing alt breaks the "every image has alt" rule)
- Steps to reproduce: 1. Open gallery.html with the real data/events.json (22 events). 2. Run `document.images` filtered by `!hasAttribute('alt')`, or run tests/task-9.spec.js:23 and tests/qa-idea-12.spec.js:158.
- Expected: every img has an alt attribute (empty alt only for decorative images).
- Actual: one img has no alt attribute; both tests fail on site-v1 and on the TASK-24 branch (same result, both projects).
- Status: verified (QA 2026-11-25)
- Cause: js/gallery.js buildViewer() creates the viewer's main photo `<img class="lightbox-img v-img">` inside the closed dialog with no alt; alt was only set in show() when a photo is opened, so with any photo in the data the page had one alt-less img.
- Fix: the viewer img gets a default alt "Selected gallery photo" at creation (show() still replaces it with the photo's own "<event> <year>" alt). File: js/gallery.js. tests/task-9.spec.js:23 and tests/qa-idea-12.spec.js:158 pass (desktop + phone).

## BUG-10: stale public-page tests expect old data (21 events / empty Gallery) after the data now has 22 events with photos (site-v1, found during TASK-24 QA)
- Found by: QA
- Task: none (tests only; exists on site-v1)
- Severity: minor
- Steps to reproduce: run tests/qa-idea-12.spec.js:175 (expects "21 events") and tests/task-8.spec.js:5 (expects "Photos coming soon" when the real data now has photos).
- Expected: tests follow the real data (or mock their own events).
- Actual: both fail in desktop and phone on site-v1 and on the TASK-24 branch. The app is fine.
- Status: verified (QA 2026-11-25)
- Cause: the two tests read the real data/events.json but hard-coded its old state (21 events, no photos).
- Fix: tests/task-8.spec.js:5 now mocks its own photo-less events (mockEvents); tests/qa-idea-12.spec.js:175 gets the count from the real data through the app's own loadEvents() and checks "<count> events" instead of a fixed number. Tests only, no app change. Both pass desktop + phone.

## BUG-11 - 2026-11-26 - stale tests after the first portrait publish (release check)
- Linked task: none (found by the release manager on the v1.1.0 full run)
- Severity: minor (tests only, the app is fine)
- Steps: publish a portrait from /admin (data/site.json now has `"portrait": "media/site/portrait.webp"`), run the full suite.
- Expected: tests mock their own site data or follow the real one.
- Actual: 18 failures (9 tests x desktop + phone): task-14 lines 133, 151, 245, 432; task-16 lines 484, 505, 515, 553; task-8 line 34 (About `.portrait` is a photo now, no "Portrait" aria-label). They assumed `portrait: null` in the real data/site.json.
- Status: verified (QA 2026-11-26)
- Cause: task-8/14/16 read the real data/site.json and assumed `portrait: null`; once a portrait was published, the About page shows a photo and the admin draft starts from a set portrait.
- Fix (tests only, already on the TASK-25..29 branches, commits a1e087a and 7f6ad13, so no new edits were needed): new tests/fixtures/site-null.json (`portrait: null`); tests/task-14.spec.js and tests/task-16.spec.js serve that fixture and seed the fake repo with it, and the "portrait null" check reads the fixture, not the real file; tests/task-8.spec.js:34 mocks data/site.json with `portrait: null`. Real data/site.json and data/events.json untouched.
- How verified (bugfixer 2026-11-26 19:30 run, system Chrome 153 at /usr/bin/google-chrome through an uncommitted config): on origin/site-v1, task-8/14/16 give exactly the 18 failures above. On bugfix/BUG-11 (TASK-29 + TASK-27) every task-8/14/16 test passes on desktop and phone, both in the full suite and on its own. Full suite: 709 passed, 40 skipped, 31 failed, none in task-8/14/16. 24 of the failures come from this sandbox's Google Fonts console error (same as noted in the earlier QA runs); 7 are load flakes in task-12/13 that pass when run again.
- QA re-test 2026-11-26 (fix/review-qa-v1.2.0, same fix as the released v1.2.0): full suite, desktop + phone, every task-8 / task-14 / task-16 test passed (76 passed, 0 failed, 0 skipped) while the real data/site.json still has `portrait: "media/site/portrait.webp"`.

## BUG-12: Hall PC spread pile: D1 covers part of D2's photo and hides the D2 / D3 day labels
- Found by: QA
- Task: TASK-28
- Severity: minor
- Steps to reproduce: 1. Open Home at 1100px or wider (checked 1100, 1280, 1440, 1920) with an event that has 3 photos at the widest polaroid size (hall depth "near"). 2. Scroll until the pile spreads.
- Expected: the spread photos sit side by side "not overlapping their photo area" (TASK-28 spread state), and each polaroid's day label can be read.
- Actual: D1 covers about 19% of D2's photo (D1's frame reaches about 75px past the left edge of D2's photo, measured on bounding boxes) and the D2 label; D2 covers about 7% of D3's photo and the D3 label. The other depths: about 17-19% / 5-6%. At 900-1099px D2 is about 9-11% covered; at 768-899px the photos are not covered.
- Status: open
- Notes: Same numbers in the approved storyboard (storyboard/index.html at 1280: D2 19.3%, D3 6.8% covered), so the build matches the storyboard but not the plan criterion. The review noted about 20px; it is more once the rotation is counted. The user / planner may prefer to keep the storyboard look and change the criterion. tests/task-28.spec.js allows 80px of overlap. On live v1.2.0 too.
- Bugfixer 2026-11-26: not fixed, waiting for user decision (keep the approved storyboard layout and change the TASK-28 criterion, or change the layout; changing the layout would be a storyboard / plan change, so it goes to the user / planner).
- QA 2026-11-26 re-test round: still open (user decision pending); TASK-28 is not marked QA passed while it is open.

## BUG-13: Hall PC with reduced motion: a pile stacked by hand spreads again after scrolling away
- Found by: QA
- Task: TASK-28
- Severity: minor
- Steps to reproduce: 1. Turn on reduced motion. 2. Open Home at 1280 with a multi-photo event, go to its hall. 3. Focus the pile button and press Enter (it stacks, aria-expanded="false"). 4. Scroll to the top of the page.
- Expected: no scroll automation under reduced motion (TASK-28): the pile stays as the visitor left it.
- Actual: as soon as the station leaves the viewport it spreads again (aria-expanded back to "true").
- Status: verified (QA re-test 2026-11-26 on fix/review-qa-v1.2.0, fix 214e425; headless shell 1243; repro at 1280: a pile stacked by hand stays stacked through two scroll-away-and-back rounds and a resize to 375 and back; without reduced motion it still spreads again on return; regression test passes)
- Notes: js/hall-pile.js: the observer resets `manual`, then applyWide() calls setOpen(true) when reduced motion is on. On live v1.2.0 too.
- Cause: js/hall-pile.js: the observer reset `manual` whenever the station left the viewport, and applyWide() then spread the pile again (reduced motion = always spread unless manual).
- Fix (bugfixer 2026-11-26, branch fix/review-qa-v1.2.0): with reduced motion `manual` is no longer reset when the station leaves the viewport, so a hand-stacked pile stays stacked; without reduced motion nothing changes (js/hall-pile.js). Regression test: tests/qa-bug-13-18.spec.js (BUG-13, desktop).
- QA re-test 2026-11-29 (merged branch fix/review-qa-2026-11-29): still fixed. Regression test in tests/qa-bug-13-18.spec.js passed in the full suite and in `--repeat-each=3`. Stays verified.

## BUG-14: Admin: the slot Remove (X) stays enabled during a publish, so a photo the user removes is still published
- Found by: QA
- Task: TASK-27
- Severity: minor
- Steps to reproduce: 1. In /admin/ attach a photo to a saved event. 2. Press "Publish to GitHub". 3. While the progress bar runs, press the X of that slot in the Event form and confirm.
- Expected: like the uploader card X and "Remove from publish" (both disabled while a publish runs, TASK-23), the slot X is disabled, so nothing can claim to take a photo out of a running publish.
- Actual: the slot X is enabled; the dialog says the photo "will be taken out of the publish" and the draft drops it, but the running publish still commits the photo and events.json with it, so it goes live. Afterwards the Publish panel shows events.json changed and the 2 files to be removed (a second publish removes them from the site; they stay in git history).
- Status: verified (QA re-test 2026-11-26 on fix/review-qa-v1.2.0, fix 214e425; headless shell 1243; slot up / down / X all disabled while the publish is held, also after switching the edited event; forced clicks open no dialog and change no path; enabled again after a successful and after a failed publish; 3 photos committed; regression test passes on desktop + phone)
- Notes: Reproduced with the fake GitHub (ref read held open). Move up / down are in the same form and are worth checking in the same fix. On live v1.2.0 too.
- Cause: js/admin/manager.js syncSlots() never looked at the publish state, so the slot Move up / Move down / Remove buttons stayed enabled during a publish.
- Fix (bugfixer 2026-11-26, branch fix/review-qa-v1.2.0): manager.js listens to 'publish-busy-change' (like the uploader X) and disables the slot up / down / X buttons while a publish runs; moveSlot() / removeSlot() also return when a publish is running (also after the confirm dialog). Files: js/admin/manager.js. Regression test: tests/qa-bug-13-18.spec.js (BUG-14, desktop + phone).
- QA re-test 2026-11-29 (merged branch fix/review-qa-2026-11-29): still fixed. Regression test in tests/qa-bug-13-18.spec.js passed in the full suite and in `--repeat-each=3`. With the TASK-36/37 admin. Stays verified.

## BUG-15: Admin: an invalid D2 / D3 photo path moves focus to D1 and does not mark the wrong field
- Found by: QA
- Task: TASK-27
- Severity: minor
- Steps to reproduce: 1. Edit an event with one photo. 2. Type `/abs.webp` into "Photo D2 display copy". 3. Press Save.
- Expected: focus goes to the D2 input, which has aria-invalid="true" and is linked to the error text (as the other form fields do).
- Actual: nothing is saved and the message "Photo 2 display photo must be a relative path (no leading /)." shows, but focus jumps to #f-photo (D1), D1 has aria-invalid="false" and D2 has no aria-invalid.
- Status: verified (QA re-test 2026-11-26 on fix/review-qa-v1.2.0, fix 214e425; headless shell 1243; bad, absolute, web-address and duplicate paths in D2 / D3 (also with an empty D1 or D2) focus and mark their own field, linked to the error text; D2 full-size errors use that field's box; marks clear on switching events; nothing saved; regression test passes on desktop + phone. Cosmetic only, not reopened: with an empty slot above it the message numbers by position after the gap closes, e.g. a bad D3 path with D2 empty says "Photo 2 ...", and a bad D2 path with D1 empty names no number)
- Notes: js/admin/manager.js showErrors() maps the `photos` field to #f-photo. On live v1.2.0 too.
- Cause: validateEvent() reports D2 / D3 errors on the `photos` field (numbered by place in the compacted list), and showErrors() mapped `photos` to #f-photo.
- Fix (bugfixer 2026-11-26, branch fix/review-qa-v1.2.0): new slotFieldErrors() in js/admin/manager.js points each photo error at the slot that holds the path: D2 / D3 display paths focus and mark that input (message stays in #err-photos, now linked by aria-describedby on #f-photo-2 / #f-photo-3 in admin/index.html); full-size paths use that slot's own error box; also right when D1 is empty and D2 moves up to D1 in the data. Regression test: tests/qa-bug-13-18.spec.js (BUG-15, desktop + phone).
- QA re-test 2026-11-29 (merged branch fix/review-qa-2026-11-29): still fixed. Regression test in tests/qa-bug-13-18.spec.js passed in the full suite and in `--repeat-each=3`. With the TASK-36/37 admin. Stays verified.

## BUG-16: Admin: a full-size path typed in D1 with an empty D1 display path is dropped without a message
- Found by: QA
- Task: TASK-27
- Severity: minor
- Steps to reproduce: 1. Edit an event with one photo. 2. Clear D1 "Display photo", type a path into D1 "Full-size photo", type a display path into D2. 3. Press Save.
- Expected: an error that the D1 full-size path needs a display photo (as for D2 / D3, and as for D1 alone), or at least the typed path is not lost silently.
- Actual: "Saved ... to the draft."; D2 moves up to D1 and the typed full-size path is discarded.
- Status: verified (QA re-test 2026-11-26 on fix/review-qa-v1.2.0, fix 214e425; headless shell 1243; D1 full-size path with an empty D1 display path and a photo in D2 or only D3: error on #f-photo-full, focused and marked, typed path kept, nothing saved; D1 alone keeps the old message; regression test passes on desktop + phone)
- Notes: js/admin/manager.js readForm() / slotErrors(). Only reachable by typing paths. On live v1.2.0 too.
- Cause: readForm() only kept a D1 full-size path when no slot had a display photo, and slotErrors() skipped D1, so the path was dropped without an error.
- Fix (bugfixer 2026-11-26, branch fix/review-qa-v1.2.0): slotErrors() in js/admin/manager.js now also reports 'Full-size photo D1 needs a Display photo D1 too.' on #f-photo-full when D1 has only a full-size path and another slot has a photo (nothing is saved, the typed path stays). D1 alone keeps the old validateEvent message. Regression test: tests/qa-bug-13-18.spec.js (BUG-16, desktop + phone).
- QA re-test 2026-11-29 (merged branch fix/review-qa-2026-11-29): still fixed. Regression test in tests/qa-bug-13-18.spec.js passed in the full suite and in `--repeat-each=3`. With the TASK-36/37 admin. Stays verified.

## BUG-17: Public pages scroll sideways by up to 21px between 900px and 920px (header Instagram button)
- Found by: QA
- Task: TASK-1
- Severity: minor
- Steps to reproduce: 1. Open any public page at a 900px wide viewport. 2. Compare document.documentElement.scrollWidth with clientWidth.
- Expected: no horizontal scroll.
- Actual: scrollWidth is 921 on index, gallery, reels, events, about and contact at 900px (1px over at 920, none at 899 or 940). The header's Instagram button (`.header-insta`) ends at x=921.
- Status: verified (QA re-test 2026-11-26 on fix/review-qa-v1.2.0, fix 214e425; headless shell 1243; fallback fonts: the 6 public pages and 404.html have no sideways scroll at 375-1280 including 900-1099, Instagram button ends 32px inside, header on one row, tabs 64 x 50px. Real fonts: Google Fonts is blocked here (proxy 403), so checked with the Fontsource npm copies of Zen Kaku Gothic New 500/700/900 and Space Mono 400/700 served in place of Google Fonts: no overflow at any width on all 7 pages. With those fonts the old code did not scroll sideways either (the button only sat about 13px into the right margin at 900-910), so the 21px overflow was seen with fallback fonts. Not checked with the Google-served files or on a live site)
- Notes: Older than IDEA-16 (not caused by TASK-25 to 29; same with 1-photo halls). Measured with Google Fonts unavailable in this sandbox (fallback fonts); re-check with the real fonts. The header is the same on live v1.2.0.
- Cause: from 900px (tabs + Instagram button shown) to about 950px the wordmark, six tabs (16px side padding each) and the Instagram button are wider than the header row, so the button ran past the right edge.
- Fix (bugfixer 2026-11-26, branch fix/review-qa-v1.2.0): css/base.css: between 900px and 1099px the header tabs use 8px side padding (--space-2) instead of 16px; 1100px and wider are unchanged. With fallback fonts there is now about 40px spare at 900px. Re-check with the real Google Fonts on the live site. Regression test: tests/qa-bug-13-18.spec.js (BUG-17, desktop: all 6 public pages at 900-1100px).
- QA re-test 2026-11-29 (merged branch fix/review-qa-2026-11-29): still fixed. Regression test in tests/qa-bug-13-18.spec.js passed in the full suite and in `--repeat-each=3`. Fallback fonts only this time (Google Fonts stubbed). Stays verified.

## BUG-18: Admin: right after Attach the link / photo preview says "Preview photo (none yet)" and logs a 404
- Found by: QA
- Task: TASK-7
- Severity: minor
- Steps to reproduce: 1. In /admin/ edit a saved event without a social link, upload a photo and press "Attach to selected event". 2. Look at the preview in the Event form and the console.
- Expected: the preview shows the attached (pending) photo, with no console error.
- Actual: it requests media/events/<id>/<name>.webp, which is not published yet (404 in the console), and shows the "Preview photo (none yet)" placeholder. The D1 slot thumbnail next to it does show the pending photo.
- Status: verified (QA re-test 2026-11-26 on fix/review-qa-v1.2.0, fix 214e425; headless shell 1243; after Attach the preview shows the pending blob, also with a social link, after swapping D1 / D2, after re-editing the event and after removing D1; no response of 400 or higher and no console error apart from blocked fonts; regression test passes on desktop + phone)
- Notes: updatePreview() in js/admin/manager.js is older than IDEA-16. On live v1.2.0 too.
- Cause: updatePreview() always built the photo URL from the repo path, which does not exist until the pending photo is published.
- Fix (bugfixer 2026-11-26, branch fix/review-qa-v1.2.0): updatePreview() in js/admin/manager.js uses the pending pair's display blob URL when the D1 path belongs to a pending photo (as the slot thumbnail does), else the repo path as before. Regression test: tests/qa-bug-13-18.spec.js (BUG-18, desktop + phone).
- QA re-test 2026-11-29 (merged branch fix/review-qa-2026-11-29): still fixed. Regression test in tests/qa-bug-13-18.spec.js passed in the full suite and in `--repeat-each=3`. With the TASK-36/37 admin. Stays verified.

## BUG-19: Worker "not-configured" answers have no CORS headers, so the admin cannot read them
- Found by: QA
- Task: TASK-31
- Severity: minor
- Steps to reproduce: 1. Call the Worker with a valid ALLOWED_ORIGIN, the matching Origin header and a PASSCODE shorter than 24 characters (GET or OPTIONS). 2. Look at the response headers (test: tests/qa-task-31.spec.js, "BUG-19").
- Expected: for the allowed origin, `Access-Control-Allow-Origin: <that origin>` and `Vary: Origin` (TASK-31 CORS criterion), and a preflight that passes, so the browser can read `503 {"error":"not-configured"}`. When ALLOWED_ORIGIN itself is missing or malformed, no CORS headers is correct.
- Actual: 503 without any CORS header (worker/src/index.js, `if (bad)` in `handle`, runs before the origin check). In a browser the admin would only see a network error. Also noted by the reviewer (round 1, nice-to-have).
- Status: verified
- Cause: `handle` returned the 503 for any config problem before looking at the origin, and without passing the origin to `json()`.
- Fix: worker/src/index.js `handle`: when ALLOWED_ORIGIN itself is valid and the Origin header matches it, the 503 `not-configured` now carries `Access-Control-Allow-Origin` + `Vary: Origin`, and an OPTIONS preflight from that origin gets the normal 204 preflight (so the browser goes on to read the 503). A missing / malformed ALLOWED_ORIGIN or another origin still gets 503 with no CORS headers. test.fail mark removed in tests/qa-task-31.spec.js.
- QA re-test (2026-11-27): verified in Node (stubbed Cloudflare). Each missing setting or short PASSCODE: allowed origin gets 503 with CORS + Vary and a 204 preflight; other / no origin and a missing or malformed ALLOWED_ORIGIN get 503 with no CORS headers. Not checked in a real browser against a deployed Worker.

## BUG-20: Worker answers 200 with all zeros (and caches it) when Cloudflare's answer lacks the expected rows
- Found by: QA
- Task: TASK-31
- Severity: minor
- Steps to reproduce: 1. Stub the data query to answer `{"data":{"viewer":{"accounts":[{"somethingElse":1}]}},"errors":null}`. 2. Request any tab (test: tests/qa-task-31.spec.js, "BUG-20").
- Expected: `502 upstream` ("unexpected shape -> 502 upstream", TASK-31 Errors criterion).
- Actual: 200 with zero / empty data for every tab, then cached for 10 minutes. `list(v)` in worker/src/index.js turns a missing or non-array dataset into `[]`.
- Status: verified
- Cause: `list(v)` turned a missing or non-array alias in Cloudflare's answer into `[]`, so the tab shaped (and cached) all zeros.
- Fix: worker/src/index.js: `list(v)` now throws `UpstreamError('bad-shape')` when the alias is missing or not an array, which `handle` answers as 502 `upstream` (not cached). test.fail mark removed in tests/qa-task-31.spec.js.
- QA re-test (2026-11-27): verified in Node (stubbed Cloudflare). A missing or non-array dataset (also only in the previous period) is 502 upstream on every tab and is not cached; empty arrays are still 200.

## BUG-21: Worker's 10 s timeout stops at the response headers; a stalled body hangs the request
- Found by: QA
- Task: TASK-31
- Severity: minor
- Steps to reproduce: 1. Point the Worker's fetch at a server that sends the status and headers, part of the body, then nothing. 2. Set UPSTREAM_TIMEOUT_MS=100 and request a tab (test: tests/qa-task-31.spec.js, "BUG-21"; reproduced with Node's fetch against a local server).
- Expected: `502 upstream` after the timeout.
- Actual: no answer (still waiting after 3 s). `clearTimeout(timer)` runs as soon as `fetch` resolves, before `await res.json()` in `graphql()`.
- Status: verified
- Cause: `graphql()` cleared the abort timer in the `finally` of the `fetch` call, i.e. once the headers arrived, before `await res.json()`.
- Fix: worker/src/index.js `graphql()`: the whole function body (fetch, status checks, `res.json()`, shape checks) is inside one try / finally, so the timer is cleared only after the body is read; a stalled body is aborted and gives `bad-json` -> 502 `upstream`. test.fail mark removed in tests/qa-task-31.spec.js.
- QA re-test (2026-11-27): verified with Node's real fetch against a local server whose body stalls: 502 after the timeout. Not checked in the Workers runtime.

## BUG-22: Entry module exports plain numbers / strings, which the Workers runtime may refuse (NOT reproduced)
- Found by: QA (from reading the code; the Workers runtime was not run, so this is unconfirmed)
- Task: TASK-31
- Severity: critical if confirmed (the Worker would not start or deploy)
- Steps to reproduce (not yet done): 1. Run worker/src/index.js in the real Workers runtime (`wrangler dev` or `wrangler deploy`). 2. Watch for a startup error such as "Incorrect type for map entry ... is not of type 'function or ExportedHandler'".
- Expected: the Worker starts.
- Actual: unknown. `TZ_OFFSET_MIN` (number), `TZ_LABEL` and `NOT_FOUND_PATH` (strings) are named exports of the Worker's main module; from QA's knowledge of workerd, every named export of the main module must be a function, class or handler object. The Node tests cannot show this. No test and no script imports these three, so dropping the `export` keyword is a safe change either way; it still needs one real-runtime check.
- Status: verified (real runtime) - evidence provided by the user (see the last line); QA to confirm the final TASK-31 QA status.
- Cause: (unconfirmed) `TZ_OFFSET_MIN`, `TZ_LABEL` and `NOT_FOUND_PATH` were exported from the main module as a number and strings, which workerd may refuse.
- Fix: worker/src/index.js: dropped the `export` keyword from those three constants (nothing imported them). Safe change only: NOT reproduced and NOT checked in the real Workers runtime (no workerd / wrangler in this environment; installing one was not allowed). Still needed: one real-runtime check (`wrangler dev` or a deploy) that the Worker starts. The other named exports are functions or plain objects (`EXPECTED_FIELDS`, `QUERIES`); that check should confirm those are accepted too.
- QA re-test (2026-11-27): NOT verified, so set back to open. This is not a failed fix: the three `export` keywords are gone, and in Node every export of the entry module is a function or object (guard test in tests/qa-task-31.spec.js; all other TASK-31 tests pass). Node cannot show what the Workers runtime accepts, and neither the problem nor the fix has been run there (workerd / wrangler not installed; install not permitted). No further code change is requested. To close: start the Worker once with `wrangler dev` or `wrangler deploy` on a machine where that is allowed (for example the user's, during setup) and confirm it starts.
- Real-runtime evidence (from the user, 2026-11-27/28): `wrangler deploy` of the Worker from this code (with the QA fixes) succeeded on the real Cloudflare Workers platform (Version ID b1c93d0e-bc07-4f03-9835-d15c8a54f480), and the live Worker answered `/v1/stats?tab=overview&days=7` with the expected JSON (Malaysia-day dates, `previousDaily` included). So the Worker starts and the remaining named exports are accepted.

## BUG-23: Performance tab says "1 page loads" (and "from 1 page loads") for a count of 1
- Found by: QA
- Task: TASK-35
- Severity: minor
- Steps to reproduce: 1. Open the fake-Worker admin, Analytics, Performance tab. 2. Use a fixture with a rating bucket of 1 (the default performance fixture, CLS Poor = 1) or `samples: 1`.
- Expected: "1 page load".
- Actual: "1 page loads" (js/admin/analytics-panel.js:541 and the bar valueLabel 'page loads' at :608 never singularise).
- Status: verified
- Cause: count texts were built as number + a fixed plural word ('page loads', and the same for 'visits' / 'page views' in bar values, stacked-bar counts and chart summaries), so a count of 1 was never singular.
- Fix: one helper `countWord(n, plural)` in js/admin/charts.js (visit/visits, page view/page views, page load/page loads, sample/samples) used by barChart values, stackedBar counts, and in js/admin/analytics-panel.js by the "from N page loads" line, the Overview and Sources chart summaries and the Other sites list. Table headers stay plural ("Visits", "Page views", "Page loads"); tile labels and tooltips print "Visits 1" / "Page views 1" style labels, unchanged per docs/style-guide.md; the few-samples line "Few samples (n)" has no count word, unchanged. Regression test tests/bug-23.spec.js (0 / 1 / 2 for each word, Performance, Sources, Pages; fails without the fix).
- QA re-test (2026-11-28): verified. Real admin page with the fake Worker at 390 and 1280px, counts 0 / 1 / 2 on Overview, Sources, Pages, Performance: "1 visit", "1 page view", "1 page load", "from 1 page load"; 0 and 2 stay plural; no "1 visits" style text anywhere. tests/qa-bug-23-shots.spec.js + tests/bug-23.spec.js pass; screenshots /tmp/qa-shots/bug23-*.png.

## BUG-24: Older specs fail on the blocked Google Fonts console error (test-only)
- Found by: QA (first reported by the reviewer, 2026-11-28)
- Task: TASK-19, TASK-23, TASK-24, IDEA-12 specs (found during TASK-38 QA; not caused by TASK-38)
- Severity: minor (tests only, no product fault seen; it does keep the full suite red, which blocks "earlier tests still passing")
- Steps to reproduce: 1. Run the full suite with playwright.config.js (it blocks fonts.googleapis.com / fonts.gstatic.com). 2. Look at tests/task-19.spec.js:253, tests/task-23.spec.js:203, tests/task-24.spec.js:231, tests/qa-task-24.spec.js (lines 24, 47, 59 at three widths) and tests/qa-idea-12.spec.js:158.
- Expected: they pass; the fonts block made by the test setup is not counted as a page error.
- Actual: 26 failures (desktop + phone: 2 + 2 + 2 + 18 + 2). Each requires zero console errors and gets "Failed to load resource" for the fonts stylesheet: net::ERR_TUNNEL_CONNECTION_FAILED here (sandbox proxy, which refuses fonts.googleapis.com with 403); net::ERR_NAME_NOT_RESOLVED with the proxy variables removed (the repo's own --host-resolver-rules block). qa-idea-12 filters only /fonts\.g|ERR_NAME_NOT_RESOLVED/ against the message text, which has no URL, so the tunnel error gets through (the reviewer saw it pass without a proxy).
- Evidence it is test-only: on all 7 public pages, 404.html and /admin/ the fonts stylesheet was the only console error; with the two fonts hosts answered by an empty stub there was none. Temporary copies of the five specs with that stub: the 26 selected tests passed. The same tests fail on site-v1: 6 of 6 at 4b88fb5 (the task-19, task-23 and qa-idea-12 ones present there) and 26 of 26 at origin/site-v1 6b1574a.
- Suggested fix: the stub now in tests/qa-task-38.spec.js (page.route for https://fonts.(googleapis|gstatic).com/ only, empty 200), in each spec or once in a shared fixture. Do not filter all "Failed to load resource" lines.
- Status: verified
- Cause: the five specs count every console error, and the Google Fonts stylesheet request (blocked by playwright.config.js, refused by the sandbox proxy) always logs "Failed to load resource"; only qa-task-38 stubbed those hosts.
- Fix: new shared helper `stubGoogleFonts(page)` in tests/helpers.js (page.route for ^https://fonts.(googleapis|gstatic).com/ only, empty 200 text/css), called in one top-level test.beforeEach in tests/task-19.spec.js, tests/task-23.spec.js, tests/task-24.spec.js, tests/qa-task-24.spec.js and tests/qa-idea-12.spec.js. No assertion, skip or filter changed; no product code changed. Run of the five specs (desktop + phone): 203 passed, 7 skipped (existing project-only skips), 0 failed; before the fix 177 passed, 7 skipped, 26 failed. Check with a throwaway spec: with the stub on, a failed script from another host and a stylesheet from a lookalike host (fonts.googleapis.com.evil.example) are still logged as console errors.
- QA re-test (2026-11-28 GMT+8, at 35a12bc): verified. The diff since ba8b00f touches only tests/helpers.js, the five specs (import + one beforeEach each), docs/changelog.md and this log: no assertion, skip or filter changed, no product code. Throwaway spec outside the repo, desktop + phone, with the stub on: the two fonts hosts log nothing; console errors are still logged for another host, a lookalike host, a fonts URL in another host's query string, a local 404, console.error and a CSP block of the fonts stylesheet. (An uncaught page error is a `pageerror` event, not a console message; the stub does not affect it.) Full suite: 1198 tests, 1154 passed, 42 skipped, 2 failed; none of the 26 BUG-24 failures remain. The 2 failures are outside the five specs, see BUG-25.

## BUG-25: Two admin publish tests fail now and then; after Import, focus is pulled back to Backup 50 ms later
- Found by: QA
- Task: TASK-36
- Severity: minor (intermittent test failures; no realistic effect on a person using the page was seen)
- Steps to reproduce: 1. Run tests/task-16.spec.js:418 (desktop) many times in parallel (`--repeat-each=15 --workers=4`, together with tests/task-13.spec.js:682) or in the full suite. 2. For the focus behaviour alone: on /admin/, import an events.json and move focus to another control within 50 ms of the import ending.
- Expected: focus stays where it was put; pressing Enter on "Publish to GitHub" starts the publish.
- Actual: js/admin/backup-menu.js handles `backup:done` with `setTimeout(() => summary.focus(), 50)`, whatever has focus by then. task-16:418 failed 2 times (once in the full run, once in 15 parallel repeats): `#pub-err` still hidden after 15 s. The page snapshot of the second failure shows focus on "Backup", the Backup menu open and Publish never started, which fits the Enter key landing on Backup after the delayed focus. A throwaway probe (desktop + phone) confirmed that focus moved elsewhere right after `backup:done` is taken back to the Backup summary, and Enter then opens the menu. It passed 10 of 10 re-runs alone.
- Also seen, cause NOT known: tests/task-13.spec.js:682 (desktop, path ".../old.webp/") failed once in the full run with the same symptom (`#pub-err` hidden after 15 s). That test does not import a file and clicks Publish with the mouse, so the explanation above may not cover it. It passed in 10 of 10 re-runs alone and in all 15 parallel repeats.
- Status: verified (focus steal and task-16:418 only; task-13:682 is not covered by this fix and is tracked in BUG-26)
- Cause: the `backup:done` handler in js/admin/backup-menu.js always focused the Backup summary 50 ms later, even if focus had moved outside the menu by then (task-16:418 imports, then `press('Enter')` on Publish focuses it first; the delayed focus could land between the focus and the key).
- Fix: js/admin/backup-menu.js - the delayed focus now runs only if focus is still nowhere (body / none) or inside the Backup menu; otherwise it is left where it is. The menu still closes at once, and Export / Import / Discard still focus the summary when nothing else took focus (TASK-36 tests unchanged and passing). Regression test in tests/task-36.spec.js "BUG-25: focus moved elsewhere right after Import / Export stays there" (moves focus to New event inside the `backup:done` event, checks it 300 ms later; fails without the fix on desktop and phone, received the summary). Stress run task-16:418 + task-13:682, `--repeat-each=8 --workers=4`: 304 of 304 passed.
- task-13:682: not linked. That test never imports, exports or discards, so `backup:done` never fires there and this fix cannot change it. It passed in the stress run above, but it was already rare (1 failure in the full run), so that is not proof. Cause still unknown; if it fails again, log it as its own bug with the trace.
- QA re-test (2026-11-28 GMT+8, at 517be08): verified. The diff changes only the delayed focus in js/admin/backup-menu.js plus the test, changelog and this log. The regression test fails on desktop and phone with the 517be08~1 version of backup-menu.js (received the summary, expected new-event) and passes 10 of 10 per project with the fix; tests/task-36.spec.js 44 passed, 2 skipped. Throwaway probe, desktop + phone (click / tap and keyboard, 3 runs each): after Export, Import (good and bad file) and Discard (cancel and accept) the menu closes and focus is on the Backup summary; focus moved to New event inside `backup:done` stays there and Enter opens the form, not the menu; Esc focuses the summary; an outside click closes the menu; no console errors (Google Fonts stubbed), no horizontal scroll, also at 375px. Stress run task-13:682 + task-16:418, `--repeat-each=5 --workers=4`: 190 passed. Full suite: 1200 tests, 1157 passed, 42 skipped, 1 failed (task-10:202 phone, not caused by this fix, see BUG-26).

## BUG-26: Intermittent test failures under repeated or full-suite runs, causes not known (task-10:202, task-4:94, task-13:682)
- Found by: QA
- Task: TASK-10 (also tests of TASK-4 and TASK-13)
- Severity: minor (rare; each passes when run again; no effect on a person using the page has been shown)
- Steps to reproduce: 1. Run the full suite, or `npx playwright test tests/task-10.spec.js:202 --project=phone --repeat-each=40 --workers=4`.
- Expected: the tests pass every time.
- Actual:
  - tests/task-10.spec.js:202 (phone), seen by QA at 517be08: failed once in the full suite and once in 40 phone repeats. Line 218: `#err-photoFull` still hidden 5 s after clicking "Save event". Page snapshot (both failures checked for the Save button state): the Full-size path is filled in, "Save event" has focus, no error is shown; in the full-run snapshot the event count is still 8. This looks as if the click did not submit the form, but that is NOT confirmed. It passed 10 of 10 per project in an earlier repeat run, and a throwaway probe of the same steps with event logging passed 150 of 150 on phone, so the cause was not captured. No Backup action happens before line 218, so BUG-25's `backup:done` code is not involved.
  - tests/task-4.spec.js:94 (desktop): reported by the bugfixer as one failure under load. QA did not see it: passed in the full suite and 40 of 40 desktop repeats.
  - tests/task-13.spec.js:682 (desktop): one failure in an earlier full run (see BUG-25: `#pub-err` hidden after 15 s). Passed in the full suite and in the repeat runs since.
  - tests/task-11.spec.js:75 [phone] (reviewer, 2026-11-29): failed once when run together with task-30, qa-bug-13-18, task-36 and task-37; passed alone and 4 of 4 repeats.
  - Bugfixer 2026-11-29, run of task-30 + qa-bug-13-18 + task-36 + task-37 + task-11, `--repeat-each=2`, 4 workers: 324 passed, 10 skipped, 2 failed: tests/task-11.spec.js:146 [desktop] (test timeout, 30.2 s) and tests/qa-bug-13-18.spec.js:81 [phone] (BUG-15 test, failed after 10.3 s). Traces not analysed (time box); causes not known.
  - Learned 2026-11-29 (not a proven cause of the entries above): this machine has 2 CPUs and the config runs 4 workers; load average was about 10 during repeat runs, and a 42-load test took 7 s alone but 23-28 s with 4 workers. Also, here the Google Fonts request goes through the sandbox proxy (so the config's `--host-resolver-rules` block does not apply) and each page load waits about 200-300 ms for net::ERR_TUNNEL_CONNECTION_FAILED; task-4, task-10, task-11 and task-13 do not stub Google Fonts. Both make timing tighter under load. One split-off case with a shown cause is BUG-27.
  - QA 2026-11-29 19:30 run (c962bb4 plus tests/qa-task-30.spec.js): full suite with 2 workers, 1276 tests, 1232 passed, 44 skipped, 0 failed; none of the failures listed here appeared. Not proof they are gone (fewer workers than before), so this stays open. Second run at c47d9e9 (TASK-39 merged, 2 workers): 1308 tests, 1264 passed, 44 skipped, 0 failed; the task-37:177 desktop load flake noted in the TASK-39 QA line did not appear either.
- Status: verified (lost-click cause only; the other failures listed here did not recur but are not shown to be fixed, see the QA re-test below)
- Cause: css/base.css sets `html { scroll-behavior: smooth }` (prefers-reduced-motion: no-preference), so the scroll Playwright does before an action, and focus() scrolls in the page, are animated; under load the page was still scrolling between Playwright's mousedown and mouseup, they hit different elements, and the click went to a common parent (no submit, no menu open) while focus stayed on the button.
- Evidence (2026-11-30, at 4602553): `task-10.spec.js:202 --project=phone --repeat-each=60 --workers=4 --trace=retain-on-failure`: 2 failed (line 223 "8 events" after Save; and openBackup: `#export-events` hidden). Both traces show "element is not stable" several times and "done scrolling" followed at once by "element is outside of the viewport" before each lost click. An instrumented probe (same steps, logs mousedown / mouseup / click / submit with scrollY) failed 2 of 60 on phone, both with the page moving during the click: `mousedown:save-event@y=2707 mouseup:DIV@y=2868 click:DIV`, and `mousedown:save-event@y=2787 mouseup:H3@y=2868 click:form-body`; the 58 passes had mousedown and mouseup on save-event at the same scrollY. The page snapshot QA saw (Full-size path filled, Save focused, no error, 8 events) is exactly this.
- Fix: playwright.config.js only - Chromium launch flag `--disable-smooth-scrolling` added next to the fonts block, for every project. Checked with a probe: without it `scrollTo({ top: 5000 })` reads 0 right after the call; with it 5000 at once; computed `scroll-behavior` stays `smooth` (site CSS untouched, no product code changed). No test, assertion, timeout, skip or retry changed. (tests/task-28 and task-29 already turned smooth scroll off for themselves the same way, via an init script.)
- Results with the fix: probe 60 of 60 on phone, every mousedown / mouseup on save-event at the same scrollY; `task-10.spec.js:202 --project=phone --repeat-each=60 --workers=4` 60 passed (1.2 min; without the flag and no trace it took 2.8 min, mostly Playwright waiting for the scroll to stop; that baseline run had no failure, it is rare); task-30 + qa-bug-13-18 + task-36 + task-37 + task-11 + task-13 + task-10 + task-4, `--repeat-each=2 --workers=4`: 546 passed, 10 skipped, 0 failed. Full suite with the fix, 2 workers: 1308 tests, 1264 passed, 44 skipped (existing project skips), 0 failed (12.3 min).
- Not proven: task-13:682, task-4:94, task-11:75 / :146 and qa-bug-13-18:81 were not reproduced this run, so it is not shown that they had the same cause. task-13:682 has the same symptom (a click on Publish with no effect after a form save that focuses `#f-date`), which fits, but its trace was never captured. If any of them fails again with the flag on, reopen this bug (or log a new one) with the trace.
- QA re-test (2026-11-30 19:30 GMT+8 run, at 4461454): verified for the lost-click cause.
  - Diff against origin/fix/review-qa-2026-11-29: playwright.config.js (one launch flag), this log and the changelog. No file in tests/ or product code changed; no assertion, timeout, skip, retry or worker count changed. The temporary config used here keeps both launch args.
  - Cause reproduced independently (throwaway probe of the task-10:202 save steps, phone, `--repeat-each=60 --workers=4`): without the flag 59 passed, 1 failed with `mousedown:save-event@3181 mouseup:form-body@3262 click:form-body` (no submit); with the flag 60 of 60 passed.
  - Real users: with smooth scrolling on (no flag), a probe that waits for the page to rest and presses for 120 ms passed 12 of 12 (desktop and phone, 3 runs each: refused Save, Save, Edit, Backup, Export, reel dot on phone, Home timeline jump; no page errors). In the one logged admin run (phone) the page scrolled by itself for about 0.4-0.6 s after Save / Edit. A press made while it moves can miss, which is normal for smooth scrolling; no product bug logged.
  - Limit of the fix: the flag also makes explicit `behavior: 'smooth'` calls (js/reels.js, js/hall.js) instant in tests (checked: scrollY 3000 at once with the flag, 0 without), so the suite no longer runs the animated paths. A future bug that only happens during a smooth scroll would not be caught by it.
  - Repeats: task-10:202 phone `--repeat-each=40 --workers=4` 40 passed; task-4:94, task-13:682 (all cases), task-11:75, task-11:146 and qa-bug-13-18:81, desktop and phone, `--repeat-each=8 --workers=4`: 352 passed. Full suite, 2 workers: 1308 tests, 1264 passed, 44 skipped, 0 failed (18.0 min).
  - Not proven: task-13:682, task-4:94, task-11:75 / :146 and qa-bug-13-18:81 still have no captured cause. They passing now is not proof: they were rare before the fix. The desktop path of task-4:94 has no click or focus, so the lost-click cause cannot explain that one. "Verified" does not cover them; if any fails again, log it as a new bug with the trace.


## BUG-27: BUG-17 test (tests/qa-bug-13-18.spec.js:158, desktop) times out under load
- Found by: Reviewer (2026-11-29, docs/reviews.md "Review TASK-30 - 2026-11-29 (round 3)")
- Task: TASK-1 (BUG-17 regression test)
- Severity: minor (test only)
- Steps to reproduce: `npx playwright test tests/qa-bug-13-18.spec.js:155 --project=desktop --repeat-each=8 --workers=4`.
- Expected: passes every time.
- Actual: failed 1 of 4 repeats for the reviewer (`page.goto` timeout); for the bugfixer 1 of 12 and 1 of 8 (test timeout of 30000 ms, line 165) even with Google Fonts stubbed.
- Status: verified (QA 2026-11-29 on fix/review-qa-2026-11-29 at c962bb4)
- Cause: the test does 42 page loads (7 widths x 6 pages) in the default 30 s budget, and each load also waited about 200-300 ms on the Google Fonts request failing through the sandbox proxy; measured 17.0 s alone, and 23-28 s per run with 4 workers on this 2-CPU machine, so slow runs crossed 30 s.
- Fix: tests/qa-bug-13-18.spec.js only - top-level `test.beforeEach` calls `stubGoogleFonts(page)` (BUG-24 helper, only the two fonts hosts), and the BUG-17 test sets `test.setTimeout(90000)`. No assertion, width or page removed; no product code changed. Results: the test alone 17.0 s -> 7.0 s; `--repeat-each=12 --workers=4` 12 of 12 passed (with the stub alone it was 11 of 12); whole spec desktop + phone 10 passed, 2 skipped (existing project skips).
- QA re-test 2026-11-29: verified. The diff changes only tests/qa-bug-13-18.spec.js (fonts stub and a 90 s budget; no assertion, width or page removed). The test passed 12 of 12 with `--repeat-each=12 --workers=4` on desktop (line 158 after the fix), the spec passed `--repeat-each=3 --workers=2` (30 passed, 6 project skips), and it passed in the full suite. With the stub the widths are checked with fallback fonts.

## PENDING 1ST SERIOUS BUG
- Found by: the user (2026-11-28)
- Severity: critical/major
- Status: CLOSED - WON'T FIX (user decision 2026-11-29: the non-www address is not needed; https://www.puzzkezz-testing.loc.cc is the official address. Cause: the non-www custom domain on Cloudflare Pages stays Inactive; DNS at DNSHE is correct, an `@` CNAME to mycosplaywebsite.pages.dev. The beacon host and the Worker origin were set to the www address in TASK-39.)
- History: was OPEN (do NOT fix now, user decision 2026-11-28).
- Description: Without www (https://puzzkezz-testing.loc.cc) the site/admin cannot be accessed. With www (https://www.puzzkezz-testing.loc.cc) works. Admin analytics Worker ALLOWED_ORIGIN was changed to the www address on 2026-11-28 so only www works in the admin; Worker accepts a single origin. User wants both addresses to work. Needs investigation of non-www access (DNS/redirect/GitHub Pages custom domain) and, if needed, a Worker origin allow-list. Blocks nothing until the user decides; release-manager must list it in the release checklist.
- Note (bugfixer 2026-11-29, from the reviewer's TASK-30 round 3 review; no code changed): js/analytics.js adds the Cloudflare beacon only when `location.hostname` equals `siteHost` in js/site-config.js (`puzzkezz-testing.loc.cc`, the bare host). On `www.puzzkezz-testing.loc.cc`, the only address that works now, the beacon is not added, so Cloudflare records no visits until the bare host works or the loader also accepts www. The release-manager's live check should look at www too.
- QA note 2026-11-29 (updated after TASK-39): tests/qa-task-30.spec.js now serves the pages as `www.puzzkezz-testing.loc.cc` (stubbed, nothing leaves the machine) and gets one beacon per page; tests/qa-task-39.spec.js checks that the non-www and lookalike hosts get none. The live site, DNS and the Cloudflare dashboard were not checked.
- Update 2026-11-29 (scheduled run, after merging TASK-39): the two notes above describe the code before TASK-39. The beacon host is now the www address; this entry stays closed.
