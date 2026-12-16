# Prompt 66: a Super admin can always Go live; guests and QR codes before going live; settings editable before and after live

Branch `claude/prompt-66-golive-qr-settings`, from `claude/prompt-65-setup-access-management` (9ce7f05, not merged). Schema version 12, unchanged.
No new dependency. Not pushed. The rules to keep are in [RULES.md](RULES.md#rules-from-prompt-66-go-live-guests-before-live-settings-while-live-keep-them-holding),
the decisions in [DECISIONS.md](DECISIONS.md#go-live-guests-before-live-settings-while-live-prompt-66).

## Phase 0: what was found before anything changed

1. **The refused request, reproduced** on the mocked SharePoint at schema 12 (`scripts/test-golive-access.js`, Part 1), as the Super admin and
   as the site owner with no Super admin row, with `AccessOverrides` empty (null, as SharePoint returns it) and with a stored grid:

   ```
   MERGE /web/lists/getbytitle('PMSAppSettings')/items(100000)
     [AppId, ActiveSessionId, ActiveClientId, ActivatedAt, SchemaVersion, FiscalYearStartMonth, MinSample, AccessOverrides]
     refused by access.configure
   ```

   Go live (`activateClient`) and Start (`startSession`) both write the settings item through `updateAppSettings`, which went through
   `core.js`'s PATCH path, `spMutate`. `spMutate` read the item and MERGEd **the whole item back** with the changes on top, so every settings
   write named every column the read returned, `AccessOverrides` among them, and Prompt 65's guard refuses that column for every role. 7 of 18
   journeys passed before the fix, 18 of 18 after. The same path also made a Producer's settings writes name `FiscalYearStartMonth` and
   `MinSample` (refused by `settings.manage`, since Prompt 22) and a Designer's brand save name `Industry` (refused by `clients.manage`).
2. **Full-item writes.** Only `spMutate` (`updateItem` on SharePoint) sent whole items. `updateItemIfUnchanged` (`updateSessionPlan`),
   `updateClientWith`, `spWrite` (`common.js`), the answers' and tracks' fast paths and every create already sent only their fields. So the
   writes of `appsettings.fiscalYearStartMonth`, `minSample`, `accessOverrides` and `clients.industry`, `region` that went through `updateItem`
   (Go live, Start, End, `setSessionParticipationMode`'s settings neighbours, Brand saves) all named those columns; after the fix none does
   unless it changes them.
3. **What enforced "live only" for guests and codes**: `records.js` `provisionQrToken` (`session-not-active`, "Choose the active session in
   User Setup before creating a check-in code."), `guests.js`'s own `guestSession` (`addGuests`, `provisionGuestCodes`: "This session is no
   longer the live one. Go live with it on Today first."), and on the screen `AdminGuests.svelte` (the "Another client is live" and "Nothing is
   live" dead ends, `explain()` mapping `session-not-active`) and `PrintSheet.svelte` ("Nothing is live, so there is nothing to print").
   `createVisitor`, `updateVisitor` and `setVisitorEnabled` checked nothing.
4. **What locked the settings while live**: `lib/admin/today-day.js` `settingsState` (editable only in phase `prepare`), the guards in
   `today-state.svelte.ts` (`setMode`, `setFlow`, `setCheck` return unless `settingsView.editable`) and `TodayControls.svelte`'s read-only
   branch. **The data layer had no lock**: `setSessionParticipationMode`, `updateSession` and the client's theme write never refused a live session.
5. **A participant scanning a code before its session is live**: `qr-scan.js` refused it as `session-not-active` before any claim, track or
   visit write, with "This code is for a different session. Ask your facilitator for the current check-in code."
6. **The participant page's checks** (`lib/common/poll-schedule.js`): every 20 s while waiting (3 a minute) and every 60 s with a question on
   screen, each up to 20% longer or shorter at random; 3 s on the local server. Animations (the client's theme) reach an open page only when it
   next loads.

## What changed

- **Part A.** `spMutate` MERGEs only the changes (`core.js`). The guard lets `AccessOverrides` through when its value is the one the page last
  read (`storedOverrides()` in `can.js`) or empty with nothing stored; a real change is refused for every role. The refusal says "Only the
  site owner can change the access grid, on Setup." No role was given `access.configure`; no default cell changed.
- **Part B.** Guests and personal codes for any upcoming or live session (`guestSession` in `records.js`, used by `createVisitor`,
  `addGuests`, `provisionGuestCodes`, `provisionQrToken`); ended sessions (`session-ended`) and archived clients (`client-archived`) refused.
  Guests & QR has a Session picker (live, upcoming soonest first, latest ended), kept in `#clients/<id>/guests?session=<id>` and remembered per
  client; Today's "Open Guests & QR" lands on its session; the Print sheet prints the picked session.
- **Part C.** The four settings change while upcoming and live (`settingsState`); ended and missed stay read only. Two confirmations say what
  happens to guests already in and to printed codes. Nothing is deleted by any setting.

## Tests that failed first, then passed

| Test | Failed with | Passes |
|---|---|---|
| `scripts/test-golive-access.js` Part 1 | 11 of 18: the MERGE above, refused by `access.configure` (Super admin, owner) | 18 of 18 |
| `scripts/test-guests-before-live.js` Parts 1 to 3 | 10 of 10: "This session is no longer the live one. Go live with it on Today first." (8), "Missing expected rejection" (2) | 17 of 17 |
| `scripts/test-today-day.js` (settings, rewritten on purpose) | the lock's lines and `editable: false` while live | passes |
| `scripts/test-today-view.js` (`STAFF_SWITCH_CONFIRM`, `QR_SWITCH_CONFIRM`) | the old words; no `QR_SWITCH_CONFIRM` | passes |
| `scripts/test-settings-live.js` | no `QR_SWITCH_CONFIRM`; then the readiness fix text | 8 of 8 |
| `scripts/test-admin-content.js`, `test-sharepoint.js`, `participant-storage/adapters.js` (pinned on purpose) | the old live-only refusal and words | pass |

The pinned tests changed are listed in the commit; each says what it was. The browser specs (`today-settings`, `admin-today`, `admin-wide`,
`admin-guests`' two new tests) were changed or written after the code and run green; they were not run red first.

## User-visible words (rule 10)

| Where | Was | Now |
|---|---|---|
| Refusal of `access.configure` | (the generic access words) | Only the site owner can change the access grid, on Setup. |
| Participant, a code before its session is live | This code is for a different session. Ask your facilitator for the current check-in code. | This session has not started yet. Please try again when your host says it is time. |
| Data refusals | This session is no longer the live one. Go live with it on Today first. / Choose the active session in User Setup before creating a check-in code. | (gone) / new: "<Client> is archived. Restore it before adding guests or codes." |
| Guests & QR, nothing live or another client live | Another client is live. Guests and their QR codes belong to the live session: go live with this client on Today first. / Nothing is live, so there is no session to add guests to. Go live on Today first. (button Open Today) | the Session picker; with no session: "Kroger has no upcoming session. Add one under Sessions & team." (button Open Sessions & team) |
| Guests & QR head | Live session Kroger · date | chip Upcoming session / Live session / Ended session; Kroger · 18 Dec 2026 · 3:00 PM; line for upcoming "Guests and codes made now work once this session goes live." |
| Picker | (none) | label "Session"; options "18 Dec 2026 · 3:00 PM · Upcoming" |
| Guests & QR, a session not given | A session you have not been given is live. Guests & QR works on the live session of the clients and sessions you hold. | You have not been given this session. Guests & QR shows the sessions of the clients and sessions you hold. |
| Print sheet with nothing to print | Nothing is live, so there is nothing to print. Go live on Today first. | Pick a session on Guests & QR, then print its QR sheet. |
| Session settings line | Changes save automatically. Settings lock when this session goes live. / Settings are locked while this session is live. | Changes save automatically. / Changes save automatically and reach guests within about 25 seconds, or about 75 seconds for someone on a question. Animations change when a page next loads. / (no events.run) Review the settings for this live session. |
| Switch to Staff sign-in | Switch to staff sign-in? Guest QR codes that nobody has scanned yet will stop working. | Switch to staff sign-in? Guests already in keep their visit and answers. QR codes nobody has scanned yet, printed ones too, stop working, and switching back does not bring them back: you would generate new ones. Nothing is deleted. |
| Switch to personal codes while live | (no question) | Switch to personal QR codes while the session is live? People already in keep their visit and answers. Anyone who joins from now on needs their own code from Guests & QR. Nothing is deleted. |
| Readiness, Staff mode fix | … switch to Personal QR code under Session settings once the session is live. | … switch to Personal QR code under Session settings. |

## Bytes (gzip -9, `npm run test:bundle`)

| Page | Before (Prompt 65) | After | Change |
|---|---|---|---|
| Participant | 197,408 B | 197,397 B | −11 B |
| Admin | 890,338 B | 892,147 B | +1,809 B; 1,096 B past the 891,051 B budget, raised to **892,860 B**, which the owner confirmed on 16 Dec 2026 (`PHASE_66`) |
| Setup | 955,758 B | 955,788 B | +30 B (no budget) |

## Requests

- Go live, Start, End and the settings: the same number of requests; each MERGE names fewer columns.
- `createVisitor`: two reads more (the session, then its client). `addGuests`: the session and client reads replace the settings-and-session
  batch (one more). `provisionQrToken`: the settings read for the live check is gone; the client read is kept.
- Guests & QR's load and refresh: no request more in `scripts/test-admin-today.js` and the `*-sharepoint` specs (unchanged and green).
- Seven request baselines amended with `--amend --code` for exactly these: `test-sharepoint`, `test-participant-storage`, `test-admin-content`,
  `test-participant-names`, `test-leader-report-pdf`, `test-named-reads`, `test-session-delete`.

## Assumptions and deviations

1. An ended or missed session's settings stay read only.
2. `updateVisitor` and `setVisitorEnabled` were left without a session check: they make no guest and no code (renaming, or switching off, a
   guest of an ended session is as before).
3. Animations is the client's brand (`brand.edit`): a Producer (View there by default) cannot flip it, before or while live, as before.
4. Back to In order while live: finished activities stay finished; a started later activity waits its turn with its answers kept.
5. No audit line is written for settings changes; the code wrote none before.
6. A page-entry visit log is still written by the participant page when another session is live (App.svelte `logEntry`); it is not tied to
   the code scanned, and no code is used up.

## Checks run

`npm run check:svelte` (0 errors), `npm test` (3,141 pass, 0 fail), `npm run test:bundle` (80 pass), `npm run docs:modules`, `npm run docs:check`,
`npm run build`, Chromium specs `today-settings`, `admin-today`, `admin-guests`, `admin-wide`, `today-pickers`, `today-calendar-counts`,
`access-management`, `role-scoping`, `access-email` (all pass). `npm run test:refactor`: Today's three pictures differ on purpose (a live session's
settings are now controls, so the page is taller); Setup at 1440 fails the same way on the base build (its height varies between runs).
`npm run test:a11y`: Firefox does not start on this machine (its tests all fail to launch); Chromium and WebKit: 227 pass, 5 fail, all in WebKit (`keyboard.spec.ts` "PIN, the tab row, and Today -> Go live", three `template-use.spec.ts` tests, one `templates.spec.ts` test), and the same 5 fail on the base commit 9ce7f05. `npm run test:migration` (1.6 h): 1,544 passed, 43 skipped; Firefox does not start here (814 of its tests fail to launch). Of the Chromium and
WebKit failures, two were this change's and are fixed: `participant.spec.ts` "Admin Today and Guests and QR" still expected the settings locked
after Go live (now expects the controls), and `devices.spec.ts` found Today's switches 48 by 24 px on a touch screen once they show while live
(now 32 px under `pointer: coarse`; that spec passes for four profiles in Chromium and WebKit). The others fail the same way on the base commit
9ce7f05 when run on their own: `devices.spec.ts` iPhone landscape (Clients' buttons in the right safe area), `identity-chip.spec.ts` (5),
`line-endings.spec.ts` "Clients and the client's four tabs", `participant.spec.ts` "end/reopen failures" and "ignores action completions",
`performance.spec.ts`, `results-design.spec.ts` "People: a guest a row", `sharepoint.spec.ts` (2), and the refactor pictures, which
`test:migration` runs without their files (expected). `results-speed.spec.ts` "coming back to Results" failed in the full run and passed alone on
both. The WebKit list (103) is the known Windows WebKit faults (effects-audio, clients-empty-read, admin-related, brand-smoke and others in
`docs/TESTING.md`) and the same specs as above; it was not rerun test by test on the base commit.

## Pictures

`test-results/admin/guests-upcoming-1440.png` (Guests & QR on an upcoming session, nothing live),
`test-results/admin/session-settings/live-editable-1440.png` (the settings while live),
`test-results/admin/session-settings/ended-read-only-1440.png` (after End session).

## Open items

- The admin budget (892,860 B): confirmed by the owner on 16 Dec 2026.
- QA items 567 to 572 on the real site.
