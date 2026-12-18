# Many sessions live at the same time (Prompt 72)

The owner's request and decisions of 18 Dec 2026 (D1 to D8): any number of sessions can be live together, up to a limit set in Setup (default 10),
proved for 10 sessions of 50 iPads; the same client may have several; each live session has its own link and QR code; a session left live
overnight stops taking guests after its day and says "Left open" until a person presses End; Go live adds and replaces nothing; who may do what is
unchanged; the plain participant link opens the one live session, waits when there is none, and says so (with no list) when there are several;
nothing is ended or cleaned up automatically.

This document is the plan (Phase 0, written before any code), then the record of each phase, then the limits, the rollout and the rollback.
**State of the code: all seven phases are built and recorded under "The record".** The decision is in
[DECISIONS.md](DECISIONS.md#many-sessions-live-at-the-same-time-prompt-72), the rules to keep in
[RULES.md](RULES.md#rules-from-prompt-72-many-sessions-live-at-the-same-time-keep-them-holding), what it costs in
[perf/MULTI-LIVE.md](perf/MULTI-LIVE.md).

## Phase 0: what the code does today (read on `main` at a3c63f6, schema version 13)

### Findings that contradict the prompt, and the default taken

| # | The prompt says | The code says | Default taken (the one that writes less and refuses more) |
|---|---|---|---|
| 1 | The participant page reads no settings row at all (4.4, 4.6). | The lists' version check (`PMS-LST-010` to `012`) rides on the settings item: `versioned()` in `lib/data/records.js` is asked by `getAppSettings`, `readLists` and `readParticipantWatch`. A page that never reads the item never stops on lists of another version (`scripts/test-schema-version.js` pins the stop). | The participant page reads the settings item **once, as it opens** (the same request it makes today, so the boot's count does not change), for the version only. Its **timer never reads it**, and nothing on the page reads the pointer. A page left open across an Apply stops at its next reload, not at its next look. |
| 2 | Go live "writes one audit line as today" (4.3). | No Go live writes an audit line today: none of `activateClient`, `activateSession`, `startSession` or Today's screen calls `writeAudit`. | No audit line is added (it would be a new write on every Go live). For the owner: say if one is wanted. |
| 3 | The cap is counted with one indexed read, `isLive eq 1`, top limit+1 (4.3). | A session left open keeps `IsLive` until a person ends it (D4, D8), so the rows that read returns are live and left-open ones mixed, and the first limit+1 of them say nothing certain about how many are live. | The read is the same indexed filter with one page (200 rows), and the cap counts the sessions that are **live by the one rule** (not ended, not past their day). Left-open sessions do not use up the limit: they take no guests. |
| 4 | `goLive({ sessionId })` replaces the three copies. | `activateClient(clientId, date)` also **makes** the day's session when there is none (with its copy of the template; two admins at once end with one session). Tests pin that, and `npm run go-live` uses it; Today has not made a session since Prompt 47. | `activateClient` stays as "find or make the day's session, then the one `goLive`"; it writes no pointer. `activateSession` and `startSession`, which only made an existing session live, are removed for `goLive`. |
| 5 | Filter `isLive eq 1` on a Yes/No column. | No request has filtered on a Yes/No column since Phase 10c-2a ("nothing rests on how SharePoint compares a Yes/No column with a quoted word", `lib/data/records.js`). | The filter is written as SharePoint's REST documents it for a Yes/No column, `IsLive eq 1`, unquoted; the fake answers exactly that form. **Unproven on the PCOE farm until Apply and one Go live are tried there** (QA-TESTING.md). |
| 6 | Results refreshes the live sessions' counts "without a request per session", inside the 15 s cadence. | Results' timer is one request today: the live session's feed (`readLiveFeed`). | The selected live session keeps its one feed request; the list's counts are **one more batched request** for all live sessions together. Two requests a tick with 1 live session and with 10: flat, but one more than today. |
| 7 | The base is `main` with green tests. | On `main` `npm test` has 39 failing entries before any change: the bundle tests (`PHASE_69` is still unmeasured, and the admin page stands at 899,651 B against its 895,005 B budget), `docs/MODULES.md` stale, `scripts/test-mail-send.js` (one request more than it pins, and through it `scripts/test-list-namespace.js`), and `scripts/test-activities-view.js` (a fixture dated 4 Dec 2026, now in the past). | Not touched by this prompt, except `docs/MODULES.md` (regenerated in Phase 7, as the prompt asks). Listed in the pull request so that they are not read as this work's. |

### The "Phase 0:" questions

- **Can `core.js` expose the server's time cheaply?** Yes. `spHttp` and the batch already hold each `Response`; its `Date` header is readable on a
  same-origin request. One number (the difference between that header and the device's clock, taken on every answer) is kept in `core.js`, where
  all the data layer's state lives, and one function gives "now by the server". Tolerance: the header has whole seconds and the answer's travel
  time is not subtracted, so the server's now is right to about a second plus the network delay (a few seconds on a slow venue network). Where the
  header is missing or unreadable the device's own clock is used. A session's day ends at the facilitator's local midnight, when nobody is in a
  session, so a few seconds either way matter to nobody.
- **The session id in a link.** Ids are `<slug>-<yyyy-mm-dd>` (the day's session), `<slug>-<yyyy-mm-dd>-<hhmm>` (a planned one), `-2` to `-9` on a
  clash, where the slug is `[a-z0-9-]` (`slugify`, `lib/data/today.js`); none of that needs escaping in a query. Older and hand-made ids exist
  (the seed's is `s-kroger-kickoff`) and an id is opaque by decision (Prompt 21), so the link is written with `encodeURIComponent` and read with
  `URLSearchParams`, whatever the id holds.
- **The Live display's address.** `admin.html#live-display/<sessionId>` (and `/wall`), `lib/admin/router.ts`; `#live-display` with no id asks the
  settings item for "the" live session (`lib/admin/live-state.svelte.ts`). Each window is its own page with its own data-layer state, and the admin
  page keeps nothing about a session in browser storage (only the person's Today pick, `pms.prefs`), so two windows for two sessions share nothing.
  Opened with no session it will list the live sessions the person may open.
- **Request counts now** (SharePoint, where the site can batch):

  | Journey | Requests today | What they carry |
  |---|---|---|
  | The participant page's look, waiting or on a question | 1 | one `$batch`: the settings item, the session, the track (and on the hub the activities' stamps) |
  | The participant page opening on the plain link | 5 or 6 in two rounds | the settings item and the signed-in user; then the client, the session, the client's activities and the session's visits |
  | The participant page opening on `?t=` | 6 | the settings item, the visit and its answers; then the client, the session, the activities |
  | A first QR scan | 8 (9 for a session's first device) | `lib/participant/boot.js`'s header |
  | Today's refresh (every 10 s) | 1 (2 when what is live changed) | one `$batch`: the settings item, the live session, its visits |
  | Results' refresh (every 15 s) | 1 | the live session's feed |

- **What 500 devices opening within one minute cost.** Each opens with one page download (about 197 kB gzip) and at most 8 API requests
  (`scripts/test-participant-waits.js`): 500 downloads (about 99 MB) and up to 4,000 requests in the minute, about 67 a second if they are spread
  evenly and more at the peak. Once open, 500 waiting pages make about 25 requests a second (3 a minute each); with a question on screen about 8 a
  second plus the answers they save.

### The design, corrected by what the code says

1. **Live is on the session's row** (schema version 14): `PMSClientSessions.IsLive` (Yes/No, indexed), `LiveSince`, `LiveUntil`;
   `PMSAppSettings.MaxLiveSessions` (1 to 30; empty reads as 10). `ActiveSessionId`, `ActiveClientId` and `ActivatedAt` stay in the schema, read
   only by Setup's one-time stamp and its health check, written by nothing; they are not retired yet.
2. **One rule**: a session is live now when it is not `completed`, `IsLive` is Yes and now is before `LiveUntil`. `sessionStatus(session,
   { now, today })` says, in order: ended; live; left open (`IsLive` and past `LiveUntil`); left open (stored in-progress on an earlier day,
   Prompt 71); in progress; not held; upcoming. `LiveUntil` is the end of the facilitator's local day when Go live was pressed.
3. **Go live** is one write to the session's own row with its ETag (finding 3 for the cap, finding 2 for the audit line); it touches no other
   session, no other session's QR codes and not the settings item. **End** also sets `IsLive` No and expires only its own unscanned codes. **Stop
   live** (Setup) sets `IsLive` No and ends nothing.
4. **The participant page** is bound to one session: the one its link names (`?s=`), its personal QR code's, or its visit's. The plain link opens
   the one live session, waits when none is live, and says "Several sessions are live. Use the link or QR code your facilitator gave you." when
   several are. Its look is the session, the visit and the stamps: one request, one read fewer (finding 1).
5. **The admin page and Setup** take live from the sessions they already read, and refresh every live session in one batch.

### Every reader and writer of the pointer, and what changes

`activeSessionId`, `activeClientId`, `activatedAt`, `liveId` and `liveSessionId` under `migration/src` (file, how many lines, which lines on `main`):

| File | Lines | Where |
|---|---|---|
| `migration/src/App.svelte` | 1 | 342 |
| `migration/src/admin/AdminClients.svelte` | 1 | 144 |
| `migration/src/admin/AdminContent.svelte` | 5 | 20, 58, 123, 127, 173 |
| `migration/src/admin/AdminGuests.svelte` | 7 | 41, 52, 73, 75, 79, 156, 177 |
| `migration/src/admin/AdminResults.svelte` | 4 | 82, 87, 131, 140 |
| `migration/src/admin/ContentActivities.svelte` | 4 | 37, 60, 64, 522 |
| `migration/src/admin/CopyActivitiesDialog.svelte` | 3 | 29, 42, 51 |
| `migration/src/lib/admin/admin-clients.js` | 4 | 179, 180, 181, 206 |
| `migration/src/lib/admin/admin-results.js` | 3 | 271, 273, 275 |
| `migration/src/lib/admin/admin-today.js` | 16 | 79, 81, 84, 107, 110, 113, 182, 207, 217, 219, 228, 229, 233, 256, 276, 295 |
| `migration/src/lib/admin/adminData.ts` | 8 | 128, 140, 156, 157, 161, 174, 192, 193 |
| `migration/src/lib/admin/clients-state.svelte.ts` | 2 | 37, 249 |
| `migration/src/lib/admin/copy-into.js` | 1 | 93 |
| `migration/src/lib/admin/guests-view.js` | 4 | 57, 60, 62, 68 |
| `migration/src/lib/admin/live-state.svelte.ts` | 1 | 156 |
| `migration/src/lib/admin/results-state.svelte.ts` | 9 | 55, 118, 397, 399, 442, 468, 484, 504, 539 |
| `migration/src/lib/admin/session-delete.js` | 2 | 35, 121 |
| `migration/src/lib/admin/session-plan.js` | 3 | 59, 62, 235 |
| `migration/src/lib/admin/today-day.js` | 18 | 105, 108, 109, 113, 129, 131, 132, 140, 176, 179, 182, 191, 194, 196, 201, 208, 210, 211 |
| `migration/src/lib/admin/today-sessions.js` | 18 | 41, 43, 46, 57, 59, 68, 72, 74, 79, 80, 88, 90, 91, 109, 111, 112, 118, 132 |
| `migration/src/lib/admin/today-state.svelte.ts` | 18 | 32, 116, 117, 120, 123, 145, 160, 162, 163, 234, 243, 287, 296, 317, 439, 533, 558, 609 |
| `migration/src/lib/admin/today-view.js` | 6 | 65, 67, 68, 69, 89, 91 |
| `migration/src/lib/data/content-copy.js` | 1 | 324 |
| `migration/src/lib/data/planning.js` | 5 | 67, 77, 89, 90, 94 |
| `migration/src/lib/data/qr-scan.js` | 4 | 159, 160, 189, 268 |
| `migration/src/lib/data/records.js` | 2 | 280, 350 |
| `migration/src/lib/data/today-clients.js` | 3 | 80, 81, 85 |
| `migration/src/lib/data/today.js` | 9 | 103, 105, 109, 130, 133, 135, 136, 137, 147 |
| `migration/src/lib/participant/boot.js` | 4 | 114, 117, 129, 153 |
| `migration/src/lib/participant/experience.svelte.ts` | 3 | 41, 89, 136 |
| `migration/src/lib/schema/pms-schema-meta.js` | 3 | 163, 164, 165 |
| `migration/src/lib/schema/pms-schema.js` | 1 | 119 |
| `migration/src/lib/setup/cleanup-tools.js` | 2 | 39, 40 |
| `migration/src/lib/setup/client-tools.js` | 2 | 21, 22 |
| `migration/src/lib/setup/orphans.js` | 5 | 32, 43, 46, 56, 57 |
| `migration/src/lib/setup/overview.js` | 4 | 154, 159, 160, 161 |
| `migration/src/lib/setup/own-activities.js` | 4 | 45, 49, 51, 116 |
| `migration/src/lib/setup/session-tools.js` | 5 | 32, 126, 127, 139, 140 |
| `migration/src/lib/setup/sessions-browser.js` | 6 | 10, 13, 14, 26, 29, 32 |
| `migration/src/lib/setup/setupData.ts` | 5 | 66, 91, 93, 96, 97 |
| `migration/src/setup/LiveFixes.svelte` | 2 | 21, 27 |
| `migration/src/setup/SessionsCard.svelte` | 1 | 61 |

What changes, by group:

- **Writers** (`lib/data/today.js` `activateClient`, `lib/data/today-clients.js` `activateSession`, `lib/data/planning.js` `startSession`,
  `lib/setup/session-tools.js` `clearLiveSession`): no pointer write is left. The three blocks that expired the replaced session's unscanned QR
  codes go.
- **The participant's readers** (`lib/data/today.js` `getLiveExperience`, `lib/data/watch.js`, `lib/data/qr-scan.js`, `lib/data/records.js`,
  `lib/participant/boot.js`, `lib/participant/experience.svelte.ts`, `App.svelte`): the session and the one rule, never the pointer.
- **The admin's readers** (`lib/admin/*`, `admin/*.svelte`): `liveId` becomes the clock (`{ now, today }`) wherever a status is said, and "the live
  session" becomes "the live sessions" (Today's panel and refresh, Clients' banner, Guests & QR's picker, Results' list, the Live display's picker,
  Delete session's refusal, Copy activities' refusal).
- **Setup's readers** (`lib/setup/*`, `setup/*.svelte`): the Live sessions card, Stop live for one session, the health checks; the one-time stamp
  and the health check are the only code that reads the pointer.

### Every test and script that pins one live session

Files under `scripts/` and `server/` that name the pointer, a Go live call that is replaced, or the words of "one live at a time" (file, how many
lines, which lines on `main`; the request and schema baselines are left out: they are amended with the tool, never by hand). The pull request
lists each test that changed with its reason.

| File | Lines | Where |
|---|---|---|
| `scripts/admin-today/fixtures.js` | 4 | 40, 42, 46, 55 |
| `scripts/admin-today/local-server.js` | 3 | 12, 73, 122 |
| `scripts/admin-today/rules.js` | 10 | 46, 52, 53, 54, 55, 56, 57, 59, 60, 234 |
| `scripts/admin-today/sharepoint.js` | 21 | 6, 40, 67, 88, 105, 123, 130, 150, 170, 180, 181, 182, 187, 195, 203, 206, 208, 211, 213, 390, 454 |
| `scripts/data-surface.json` | 2 | 15, 20 |
| `scripts/go-live.js` | 1 | 24 |
| `scripts/leader-report-fixtures.js` | 1 | 131 |
| `scripts/local-site/results-design.js` | 1 | 85 |
| `scripts/local-site/scenarios.js` | 10 | 4, 178, 256, 272, 285, 371, 422, 456, 464, 495 |
| `scripts/local-site/shoot.js` | 2 | 384, 553 |
| `scripts/migration-tests/a11y-support.ts` | 1 | 91 |
| `scripts/migration-tests/a11y.spec.ts` | 1 | 262 |
| `scripts/migration-tests/admin-content.spec.ts` | 9 | 84, 89, 98, 108, 195, 198, 240, 634, 668 |
| `scripts/migration-tests/admin-full-width.spec.ts` | 2 | 38, 39 |
| `scripts/migration-tests/admin-guests.spec.ts` | 2 | 21, 528 |
| `scripts/migration-tests/admin-related.spec.ts` | 1 | 33 |
| `scripts/migration-tests/admin-sharepoint.spec.ts` | 2 | 111, 146 |
| `scripts/migration-tests/admin-today.spec.ts` | 18 | 241, 264, 297, 347, 470, 492, 501, 566, 628, 664, 704, 799, 854, 872, 929, 930, 936, 944 |
| `scripts/migration-tests/admin-wide.spec.ts` | 4 | 257, 299, 317, 328 |
| `scripts/migration-tests/alignment.spec.ts` | 1 | 65 |
| `scripts/migration-tests/aop-calm-screen.spec.ts` | 1 | 38 |
| `scripts/migration-tests/aop-tap-menu.spec.ts` | 1 | 36 |
| `scripts/migration-tests/art-of-the-possible.spec.ts` | 1 | 34 |
| `scripts/migration-tests/brand-smoke.spec.ts` | 1 | 98 |
| `scripts/migration-tests/brand-studio.spec.ts` | 5 | 557, 859, 950, 987, 1009 |
| `scripts/migration-tests/client-sessions.spec.ts` | 4 | 172, 174, 179, 286 |
| `scripts/migration-tests/clients.spec.ts` | 7 | 122, 220, 305, 311, 317, 321, 328 |
| `scripts/migration-tests/content-brand.spec.ts` | 2 | 18, 60 |
| `scripts/migration-tests/contrast.spec.ts` | 1 | 273 |
| `scripts/migration-tests/design-compare-56.spec.ts` | 1 | 102 |
| `scripts/migration-tests/design-compare.spec.ts` | 1 | 55 |
| `scripts/migration-tests/devices.spec.ts` | 1 | 93 |
| `scripts/migration-tests/explain-support.ts` | 1 | 25 |
| `scripts/migration-tests/fixtures.ts` | 1 | 24 |
| `scripts/migration-tests/foundation.spec.ts` | 1 | 21 |
| `scripts/migration-tests/live-display-smoke.spec.ts` | 2 | 18, 74 |
| `scripts/migration-tests/live-display.spec.ts` | 4 | 31, 341, 638, 703 |
| `scripts/migration-tests/motion-perf.spec.ts` | 1 | 31 |
| `scripts/migration-tests/motion.spec.ts` | 1 | 100 |
| `scripts/migration-tests/participant.spec.ts` | 3 | 135, 609, 614 |
| `scripts/migration-tests/refactor-baseline.spec.ts` | 1 | 148 |
| `scripts/migration-tests/refactor-site.ts` | 2 | 28, 29 |
| `scripts/migration-tests/results-order.spec.ts` | 3 | 24, 25, 26 |
| `scripts/migration-tests/sample-pictures.spec.ts` | 2 | 42, 120 |
| `scripts/migration-tests/session-delete.spec.ts` | 5 | 32, 34, 40, 227, 228 |
| `scripts/migration-tests/settings-file.spec.ts` | 1 | 265 |
| `scripts/migration-tests/setup-manage-activity.spec.ts` | 1 | 21 |
| `scripts/migration-tests/setup-manage-backup.spec.ts` | 1 | 26 |
| `scripts/migration-tests/setup-manage-clients.spec.ts` | 1 | 25 |
| `scripts/migration-tests/setup-manage.spec.ts` | 4 | 27, 29, 164, 165 |
| `scripts/migration-tests/setup-provision.spec.ts` | 1 | 280 |
| `scripts/migration-tests/setup.spec.ts` | 2 | 70, 71 |
| `scripts/migration-tests/sharepoint.spec.ts` | 1 | 427 |
| `scripts/migration-tests/sharepoint.ts` | 1 | 51 |
| `scripts/migration-tests/template-use.spec.ts` | 1 | 29 |
| `scripts/migration-tests/today-pickers.spec.ts` | 3 | 34, 117, 194 |
| `scripts/participant-storage/adapters.js` | 24 | 2, 122, 125, 155, 202, 209, 237, 239, 255, 321, 325, 326, 327, 334, 335, 337, 345, 354, 355, 357, 365, 368, 381, 388 |
| `scripts/participant-storage/budgets.js` | 3 | 108, 125, 127 |
| `scripts/participant-storage/fixtures.js` | 1 | 37 |
| `scripts/participant-storage/phase-9a.js` | 7 | 32, 72, 73, 75, 126, 156, 180 |
| `scripts/participant-storage/phase-9b-10c.js` | 5 | 87, 122, 250, 278, 282 |
| `scripts/participant-storage/races.js` | 1 | 205 |
| `scripts/participant-storage/site-checks.js` | 3 | 55, 56, 356 |
| `scripts/perf-journeys.js` | 1 | 56 |
| `scripts/rehearsal-tests/runbook.spec.ts` | 3 | 417, 540, 655 |
| `scripts/sharepoint-fake.js` | 1 | 159 |
| `scripts/test-access-overrides.js` | 3 | 206, 252, 444 |
| `scripts/test-activities-view.js` | 1 | 17 |
| `scripts/test-admin-content.js` | 5 | 469, 498, 528, 560, 677 |
| `scripts/test-brand.js` | 2 | 823, 825 |
| `scripts/test-column-names.js` | 1 | 43 |
| `scripts/test-confidence-check.js` | 4 | 40, 458, 567, 592 |
| `scripts/test-copy-into.js` | 5 | 61, 137, 138, 139, 154 |
| `scripts/test-duplicates.js` | 4 | 108, 128, 156, 168 |
| `scripts/test-fewer-calls.js` | 1 | 26 |
| `scripts/test-golive-access.js` | 12 | 57, 90, 95, 103, 106, 117, 120, 148, 149, 154, 169, 218 |
| `scripts/test-guest-group.js` | 1 | 53 |
| `scripts/test-guests-before-live.js` | 13 | 50, 109, 134, 138, 148, 168, 173, 175, 195, 199, 204, 206, 208 |
| `scripts/test-list-namespace.js` | 5 | 42, 77, 80, 109, 166 |
| `scripts/test-live-display.js` | 9 | 65, 74, 281, 344, 345, 368, 377, 390, 450 |
| `scripts/test-named-reads.js` | 1 | 324 |
| `scripts/test-participant-waits.js` | 4 | 117, 804, 808, 895 |
| `scripts/test-plan-limits.js` | 1 | 176 |
| `scripts/test-provision.js` | 1 | 412 |
| `scripts/test-reporting-settings.js` | 3 | 51, 53, 58 |
| `scripts/test-review-9a.js` | 1 | 251 |
| `scripts/test-schema-10.js` | 1 | 121 |
| `scripts/test-schema-upgrade.js` | 2 | 51, 161 |
| `scripts/test-schema-version.js` | 5 | 122, 127, 128, 139, 140 |
| `scripts/test-scope.js` | 2 | 366, 369 |
| `scripts/test-session-activities.js` | 10 | 222, 225, 227, 234, 237, 239, 249, 262, 279, 332 |
| `scripts/test-session-delete.js` | 3 | 111, 126, 223 |
| `scripts/test-session-edit.js` | 4 | 132, 140, 153, 175 |
| `scripts/test-session-end.js` | 3 | 89, 93, 95 |
| `scripts/test-session-status.js` | 15 | 39, 40, 42, 44, 46, 47, 49, 93, 96, 98, 108, 125, 128, 141, 156 |
| `scripts/test-sessions-plan.js` | 17 | 22, 25, 136, 138, 171, 175, 196, 200, 201, 226, 246, 255, 256, 257, 329, 332, 334 |
| `scripts/test-settings-live.js` | 2 | 40, 85 |
| `scripts/test-setup-backup.js` | 1 | 64 |
| `scripts/test-setup-clients.js` | 3 | 75, 91, 192 |
| `scripts/test-setup-orphans.js` | 4 | 69, 80, 84, 104 |
| `scripts/test-setup-overview.js` | 3 | 130, 131, 132 |
| `scripts/test-setup-sessions.js` | 8 | 18, 123, 124, 135, 168, 250, 252, 253 |
| `scripts/test-sharepoint.js` | 9 | 69, 70, 71, 90, 96, 97, 99, 100, 119 |
| `scripts/test-site-ready.js` | 2 | 61, 68 |
| `scripts/test-today-day.js` | 26 | 59, 68, 71, 78, 80, 85, 88, 100, 102, 103, 104, 113, 114, 120, 121, 122, 126, 133, 142, 143, 144, 145, 146, 147, 251, 253 |
| `scripts/test-today-sessions.js` | 6 | 32, 93, 154, 162, 169, 174 |
| `scripts/test-today-view.js` | 4 | 7, 131, 132, 133 |
| `scripts/validate-data.js` | 7 | 268, 269, 270, 272, 273, 276, 277 |

What changes, by kind:

- **A fixture that says "this session is live" by seeding the pointer**: the session's own row says it (`IsLive`, `LiveSince`, `LiveUntil`).
- **A test that pins "Go live replaces the live session"** (the old session's codes expire, the other session stops being live, the words "takes
  the place of"): it pins behaviour D5 removes, and is changed in the same commit as the code to pin the new behaviour.
- **A test that calls `activateSession` or `startSession`**: it calls `goLive({ sessionId })`.
- **A test that reads the pointer back to prove a Go live**: it reads the session's row.
- **A test of `sessionStatus(session, liveId, today)`** (Prompt 71's): the same cases with the new signature.

## The record

(Each phase adds its part here when it is built.)

### Phase 1: schema version 14 and the one rule

- **Columns** (`migration/src/lib/schema/pms-schema.js`, described in `pms-schema-meta.js` in the same order, `since: 14`): `PMSClientSessions.IsLive`
  (Yes/No, indexed), `LiveSince`, `LiveUntil` (dates); `PMSAppSettings.MaxLiveSessions` (a number, staff pages only). `VERSION` is 14. The pointer
  columns stay in the schema and are not in `RETIRED`.
- **The rule**: `isLiveNow(session, now)` and `dayEnd(now)` in `migration/src/lib/schema/live-rule.js`. `sessionStatus(session, { now, today })`
  (`migration/src/lib/admin/today-sessions.js`) asks it; a session with `IsLive` past its `LiveUntil` is "Left open".
- **A bridge, for this phase and the next two only**: the screens that still hold the settings item's pointer ask the rule through
  `pointerStatus` and `pointerWord` (same file), which give the pointed session a live row in memory. They go with the last reader of the
  pointer (Phases 4 and 5). No screen's words changed in this phase.
- **The server's clock**: `serverNow()` (`migration/src/lib/data/core.js`, passed on by `dataService.js`; the surface is 137 names). It is the
  device's clock plus the difference the last answer's `Date` header showed, so it costs no request. The header's grain is one second.
- **A Yes/No filter** is written `IsLive eq 1`, unquoted (`spEq` in `migration/src/lib/data/encoding.js`); the mock answers it and refuses it
  without the index, as it does every other filter.
- **Setup** (`markReady` in `migration/src/lib/setup/provision.js`): on a site below version 14, before the version is raised, the session the old
  pointer names is marked live on its own row (`LiveSince` the pointer's `ActivatedAt`, `LiveUntil` the end of today) when it exists, has not
  ended and is of today or later. One read and at most one write, with the item's ETag. A site that already says 14 is not touched again, so a
  session a person stopped is never made live a second time. The pointer is left as it is.
- **Tests, failing first**: `scripts/test-multi-live.js` (15 tests; at first run 0 passed: the rule's module and the mock's column list did not
  exist). It is a recorded suite (`scripts/request-baseline/test-multi-live.txt`), which is what lets the index on `IsLive` pass the rule
  "every indexed column is filtered on by a recorded request".
- **Tests adapted for the new signature only** (Prompt 71's, each still asserts the same words): `scripts/test-session-status.js` (the rule's own
  calls take the clock and the live case carries `IsLive` on its row; the source scan holds `sessionStatus` to two arguments and `pointerStatus`
  to three; `lib/schema/live-rule.js` joins the list of data rules), `scripts/test-today-sessions.js` and `scripts/test-plan-limits.js` (the
  direct calls).
- **Pins moved by the version and the four columns** (numbers only): the version in `scripts/test-schema-version.js`, `test-schema-10.js`,
  `test-schema-11.js`, `test-schema-13.js`, `test-access.js`, `test-guest-group.js`, `test-column-names.js`, `test-sessions-plan.js`,
  `test-confidence-check.js`, `test-schema-upgrade.js`, `test-site-ready.js`; Setup's counts in `scripts/test-provision.js` (173 columns, 72
  settings, 264 writes); the longest `$select` in `scripts/test-named-reads.js` (206 characters, 27 more); the schema's shape in
  `scripts/test-schema.js`; the surface count in `scripts/test-data-surface.js` and `scripts/participant-storage/site-checks.js`.
- **Request baselines**: translated, not recorded again, by `scripts/schema-baseline/live-baselines.js`. Its proof, on all 19 recorded suites: the
  same requests in the same order as the last commit, each read of a session naming three columns more and each read of the settings item one
  more, plus only the requests with which Setup makes the new columns (56 in `test-provision`, 54 in `test-site-ready`); then a fresh recording
  equal to the translation, entry for entry. Twelve files changed. An increase, not a reduction: it is the cost of the columns, as in every
  earlier schema version, and it is listed in the pull request for the owner.


### Phase 2: the data layer

- **Go live** is `goLive({ sessionId })` (`makeLive` in `migration/src/lib/data/records.js`): the settings item (the limit), the session with
  its version and its client, the access ask, one indexed read of the sessions that are live (`IsLive eq 1`, counted by `isLiveNow`), and one
  conditional write of the session's own row (`IsLive`, `LiveSince`, `LiveUntil` the end of the day by the server's clock). A 412 is read
  again, three times at most. A session that is live already is answered as it is, with no write. Over the limit it throws `live-cap` with
  the limit. No other session is touched, no code is retired and the settings item is not written. `activateClient(clientId, date)` still
  finds or makes the day's session with its copy of the template, then calls the same function. `activateSession` and `startSession` are
  gone; `stopLive(sessionId)`, `listLiveSessions(where)` and `liveLimit(settings)` are new (the surface is 139 names).
- **Stop and End**: `stopLive` writes `IsLive` false and nothing else; `endSession` also writes it. **Reopen does not put a session back
  live**: a person presses Go live again (a question for the owner in the pull request).
- **Access**: the matrix is as it was. On SharePoint a write to a session names no client, so the guard is asked before it
  (`guard.live(sessionId, clientId)` in `migration/src/lib/access/guard.js`, `events.run` for that client); the three live columns and the
  limit have their own rows in `FIELD_WRITES` and their value rules in `field-values.js`. A scoped role's read of the live sessions is
  narrowed to its own places (`scopedReader` in `lib/access/scope.js`).
- **The participant page** reads by the session: `getLiveExperience({ sessionId, clientId })` for a visit, `getLiveExperience({ sessionId })`
  for a link, and the plain link's rule (`getLiveExperience()` or `{ live, visits }`): one live session is opened, none is `no-session`,
  several are `several-live` and nothing of any of them is handed on. `readParticipantWatch` reads no settings item; with `live: true` it adds
  the one indexed read. `beginVisit`, `openQrScan` and `resumeClientTrack` judge by the session's own row (`liveProblem`): `session-not-live`
  or `session-ended` (ended, or live past its day). The boot (`lib/participant/boot.js`) is two rounds as before: the live sessions are read
  beside the settings item, which the page still reads once, for the lists' version alone (a question in the pull request).
- **The server's clock** keeps the largest reading (the header drops the milliseconds), so it no longer steps back by up to a second.
- **The rule** gained `isHeldLive(session)` (live now or left open): what refuses a delete. `session-delete.js` and Setup's client delete ask it.
- **Bridges, until Phases 4 and 5**: `livePointer(settings, sessions, now)` (`lib/admin/today-sessions.js`) gives the admin screens and Setup's
  delete and clean-up tools the shape the pointer had, from the session that went live last. Today's switch confirmation, Setup's "live
  session" line, `LiveFixes` and `clearLiveSession` still speak of one live session; they are rebuilt in those phases.
- **Tests, failing first**: `scripts/test-go-live.js` (31 tests; at first run none passed: `goLive`, `stopLive`, `listLiveSessions` and
  `liveLimit` did not exist). Recorded as `scripts/request-baseline/test-go-live.txt`.
- **Tests that pinned one live session, changed with the code** (the owner's decision of 18 Dec 2026; each says so where it changed):
  `scripts/test-golive-access.js` (Go live writes the session's row, not the settings item), `test-guests-before-live.js` and
  `participant-storage/phase-9b-10c.js` (codes are retired three ways, not five: another Go live retires none), `test-sessions-plan.js`,
  `test-session-edit.js`, `test-session-activities.js`, `test-sessions.js`, `test-copy-into.js`, `test-session-delete.js` and
  `test-setup-clients.js` (live by the row; a scene stops a session where it used to be replaced), `test-schema-version.js` and
  `test-site-ready.js` (the timer no longer checks the version; the boot does), `test-schema-upgrade.js` (the old pointer is put by hand; Go
  live after the upgrade), `test-sharepoint.js`, `test-named-reads.js`, `test-live-display.js` and `test-list-namespace.js` (the watch's parts,
  the new refusal), `test-participant-waits.js` (the live sessions in round 1; beginning a visit reads the session alone; the order-of-checks
  test became the row's own checks), `test-review-9a.js` (the boot's stand-in), `admin-today/sharepoint.js`, `rules.js`, `local-server.js` and
  `fixtures.js` (no read-back; a second Go live takes nothing away; the source scan follows the page), `participant-storage/adapters.js`,
  `budgets.js`, `phase-9a.js` and `fixtures.js` (the refusals; a page with nothing live sends 3 requests where it sent 2; the local data
  folder's limit is 30), `test-reporting-settings.js`, `test-brand.js`, `test-session-status.js`, `test-data-surface.js` and
  `participant-storage/site-checks.js` (lists of names and counts).
- **Request baselines**: amended with `--amend --code`, test by test (the tests whose requests differ from the last commit, found with
  `--explain`; every other test proved to send what it sent). Requests in the changed entries, before and after: `test-participant-storage`
  2307 to 2212, `test-admin-today` 913 to 865, `test-live-display` 631 to 586, `test-session-delete` 545 to 506, `test-participant-names` 151
  to 142, `test-leader-report-pdf` 150 to 141, `test-admin-content` 144 to 140, `test-named-reads` 67 to 57, `test-review-9a` 4 to 0,
  `test-sharepoint` 16 to 16 (other addresses). One grew: `test-site-ready` 0 to 4, because its test now opens the participant page's boot
  where it called the timer's read. Nine suites are unchanged.

### Phase 3: the participant page

- **A session's link** is `index.html?s=<sessionId>` (`sessionLink` and `sessionFromSearch` in `migration/src/lib/participant/session-link.js`).
  The page (`migration/src/App.svelte`) hands the id to its boot, to the look after a change and to the timer, so a page opened from a link
  shows that session and reads no other: with three sessions live, nothing of another session or client is asked for.
- **The boot** (`migration/src/lib/participant/boot.js`) is two rounds of requests on every link: the settings item (the lists' version)
  beside the signed-in user and the session (the one the link names, else the sessions that are live); then that session's client and
  activities, with a staff session's visits (`getLiveExperience({ sessionId, visits: true })`). A visit (`?t=`) and a personal code go by their
  own session, whatever the link says.
- **The plain link** (decision D7): one live session is opened, none waits, several show "Several sessions are live." and "Use the link or QR
  code your facilitator gave you." No client, activity or visit is read then, and no client or session is named.
- **The words of a page that shows no session** are `notLiveWords(reason)` in the same module; `migration/src/routes/NotLive.svelte` draws them
  (the styleguide shows the three).
- **After its day** (`dayIsOver`): a session left live past `LiveUntil` has ended to a guest ("This session has ended."). The look that finds
  it is the last one that asks the server about it; after that the timer only sends on answers still waiting to be saved. Nothing is written
  when the day passes. A session a person ended is still watched for a Reopen, as before.
- **Bytes**: the participant page is 198,203 B gzip at the end of the prompt; `main` builds to 197,397 B in the same session
  (`npm run build:svelte:release`, gzip level 9): **+806 B** (+752 B for Phases 1 to 3, +54 B for Phase 7's fix to the page's watch). `PHASE_72` in `scripts/bundle-budget.js` allows exactly that, and `scripts/test-bundle-budget.js` holds the
  page to it; the ceiling is not raised. The number is at the top of the pull request for the owner. (The bundle suite was red on `main`
  before this prompt: Prompt 69 left its numbers for the owner to measure, and the admin page stands over its budget there.)
- **Tests, failing first**: `scripts/test-participant-live.js` (10 tests; at first run 8 failed, the two that passed being Phase 2's data
  layer). No request baseline moved in this phase.

### Phase 4: the admin screens

- **No screen is handed "the live session".** Every rule that took the settings item or a live id (`liveId`, `settings`, `liveClientId`) now reads
  the session's own row through `statusOf` and `wordOf` (`migration/src/lib/admin/today-sessions.js`), which are `sessionStatus` and `statusWord`
  by this device's clock; `heldLive(sessions)` is every session that is live or was left open, the latest started first, and `liveClientOf` the
  client Clients and Content open on by default. `livePointer`, `pointerStatus`, `pointerWord`, `liveStatus`, `notLiveText`,
  `needsSwitchConfirmation`, `switchDialog`, `ONE_LIVE_LIMIT` and `oneLiveWords` are gone.
- **Today** (`migration/src/admin/AdminToday.svelte`, `migration/src/lib/admin/today-state.svelte.ts`): the Live now panel
  (`migration/src/admin/TodayLive.svelte`, its rules `migration/src/lib/admin/live-now.js`) has a card for every live session the person may
  see, whatever day is shown: client, title, "since 9:30", "N participants", Open, Live display, and End for a person who may run it; a session
  left open says so and offers End; more than six draws six and "Show all (N)". The strip's Live now counts them all. Go live starts the
  selected session and replaces nothing: the switch question is gone. At the limit Go live is disabled and says the limit's words
  (`atCap`, `capWords`); the data layer refuses with the same sentence when this page could not see every live session.
- **Today's requests**: the load is four requests as before, with the tracks of every live session in the round it already made
  (`liveTrackQueries`: the SessionId column alone, fifteen sessions to a read, all in the one batch). The refresh (`pollToday`) is ONE request,
  the sessions marked live and those tracks, whether one session is live or thirty; when the set of live sessions changed the screen loads
  again. Before: one request, and a second when the pointer moved. `scripts/test-live-now.js` counts one request with one live and with ten.
- **A session's own link**: Today's Share session and the Previous sessions links are `index.html?s=<id>` (`sessionPageUrl` in
  `migration/src/lib/admin/admin-links.ts`), for any chosen session.
- **Clients**: the list marks every client with a session live now (`clientRows`); the workspace's line is "Live now: {n} sessions." with this
  client's own, or "Nothing is live. A Producer starts sessions from Today." (`liveLine`); each live row of Sessions says "Live | N
  participants", the counts read in the batch the page already sent. Content no longer reads the settings item.
- **Guests & QR** works on any picked session; whether it is live is the row the screen's own reads return (`loadGuestState` no longer reads
  the settings item; with no session named it opens the one that went live last).
- **Results**: every live session is marked "Live | N" (`liveWord`). The settings item is no longer read. On the 15 second timer the shown
  session's card is read the lean way while it is live (one request, as before) and, when other sessions are live too, ONE more request
  carries the sessions marked live and how many joined each: one request with one session live, two with two or with thirty, never one per
  session. Of the sessions on a page, the one that went live last opens by itself; the others open on a click.
- **Live display** with no session named: one live session opens by itself; several are listed to choose from ("Several sessions are live.
  Choose one."); none lists every session, as before. A role that holds only some places chooses from the sessions it holds.
- **Setup** still asks "which session is live" in four tools; until Phase 5 they take the one that went live last, through a small
  bridge module of Setup's that Phase 5 removes.
- **Tests, failing first**: `scripts/test-live-now.js` (16 tests). On the commit before, it cannot load (`heldLive`, `live-now.js` and the
  rest do not exist): 0 of 16 pass.
- **Tests that pinned one live session, changed with the code** (each says why in a comment beside it):
  `scripts/admin-today/rules.js` (liveStatus and notLiveText's tests are now the rows' test; needsSwitchConfirmation and switchDialog's two
  tests went with the switch question, decision D4; clientRows reads live from the rows), `scripts/admin-today/local-server.js` and
  `scripts/admin-today/sharepoint.js` (the load's and the poll's `status` and `participants` are every live session and its count; the poll
  is one request, never two), `scripts/test-today-day.js`, `scripts/test-today-sessions.js`, `scripts/test-today-view.js`,
  `scripts/test-session-status.js`, `scripts/test-sessions-plan.js`, `scripts/test-plan-limits.js`, `scripts/test-session-end.js`,
  `scripts/test-guests-before-live.js`, `scripts/test-activities-view.js`, `scripts/test-copy-into.js`, `scripts/test-admin-results.js`,
  `scripts/test-session-activities.js`, `scripts/test-named-reads.js` (a fixture's `liveId` or settings item became a row marked live,
  `scripts/live-fixture.js`; the words "Only one session can be live at a time" and "takes the place of" became the Live now line and went),
  and `scripts/test-scope.js` (Today no longer says "A session you have not been given is live": a session a person does not hold is not on
  their panel, and nothing is said of it).
- **Request baselines**: amended with `--amend --code`, test by test. Requests in the changed entries: `test-admin-today` 204 to 202,
  `test-named-reads` 5 to 3. No other suite moved.
- **The browser specs** (`scripts/migration-tests/`) still hold the pointer in their fixtures and words; they are brought over after Phase 5.

### Phase 5: Setup

- **Live sessions** (Manage, under Sessions; a site owner's; `migration/src/setup/LiveSessionsCard.svelte`, rules and reads in
  `migration/src/lib/setup/live-sessions.js`). The limit's field (1 to 30; "The most sessions that can be live at once."), saved to
  `MaxLiveSessions` of the settings item. **Show live sessions** reads every session marked live in two requests however many there are
  (the sessions marked live with the clients' names and the settings item; then every live session's iPads together), one when nothing is
  live. Each row: client and title, Live or Left open, since, until, participants, **Stop live** and **End**. Both ask first.
- **Stop live** writes one column of that session (`IsLive` false) and ends nothing; **End** is the data layer's End session. This is what
  `clearLiveSession` is now: it was "Clear the live session", which emptied the settings item's pointer after a typed phrase. The phrase and
  the tool are gone; the settings item is not written by either button.
- **Health checks**, shown above the rows, each a sentence: a session marked live after its day ("Left open: ... End it, or stop it."), a
  session that has ended but is still marked live ("... Stop it."), and the setting older versions used naming a session that is not marked
  live, has not ended and is of today or a later day ("... go live with it from Today."). The last is the only place outside Apply's
  one-time move that reads `ActiveSessionId`; nothing writes it.
- **Overview**: the line is "Live sessions": "None", one session with when it went live, or "2 sessions live: ...", with "1 left open: ..."
  and "1 ended but still marked live: ..." after it. It says "Not read yet. Press Refresh." until Refresh or the card reads the sessions:
  the settings item the page reads as it opens no longer says which session is live, and the page asks nothing more as it opens.
- **Sessions browser**: a session's stage is by its own row; a new stage, "Left open", which like Live cannot be ticked or deleted.
  Clients: a client is live while any session of its own is marked live; several can be. Its refusal now reads "{name} has a live session.
  End it in Today, or stop it in Setup's Live sessions, before deleting the client." Orphans: every session marked live, and what is its, is
  left alone. Expire unused guest codes: of every ended session.
- The reads of the settings item that only served "which session is live" are gone from the sessions index, the clients index, the client
  delete's preview, the orphan scan and the codes' preview (each was one part of a batch: the same number of requests).
- **Tests, failing first**: `scripts/test-setup-live.js` (11 tests). Before the code it cannot load (`lib/setup/live-sessions.js` does not
  exist): 0 pass.
- **Tests that pinned one live session, changed with the code**: `scripts/test-setup-sessions.js` (the stage by the row, not by the
  settings item's id; the index no longer returns `liveId`; "Clear the live session: both ids empty" became "Stop this session: its own row,
  the settings item not written"; the scene's session that an older build ended is not marked live), `scripts/test-setup-destructive.js`
  (the phrase CLEAR LIVE SESSION is gone with the tool), `scripts/test-setup-overview.js` (the live line moved to
  `scripts/test-setup-live.js`, of every live session), `scripts/test-setup-clients.js` (several live clients; the refusal's words),
  `scripts/test-setup-orphans.js` (several live sessions).

### Phase 6: the scale proof

- **The load rehearsal**: `npm run load:multilive` (`scripts/load-multilive.js`; plain Node, no dependency, the mocked SharePoint). 10
  sessions live, 500 iPads, each a page of its own; it asserts what the prompt asks and prints a table. A run's figures, the arithmetic
  (25 requests a second waiting, about 8 looks and 8 saves a second answering, about 5,500 requests for 500 iPads to open) and the before
  and after of `npm run perf` are in [docs/perf/MULTI-LIVE.md](perf/MULTI-LIVE.md); how to read it is in [docs/TESTING.md](TESTING.md).
- **The query audit**: the same document lists every query made on a timer or as a page opens, with its filter and index. Every filter
  is on the key or an indexed column; `IsLive` is the new one. Found and left as it was: Today's load and Clients read the clients, the
  sessions and the activities whole, in pages, which grows with every session made (an open item for the owner).
- **`npm run perf -- --check`** exits 1 on `main` and on this branch. This branch misses no target `main` meets and meets two `main` misses
  (Welcome's first minute: 12 requests, 13.8 kB). No target of [docs/perf/TARGETS.md](perf/TARGETS.md) was changed.
- **The admin's cost is flat**: `scripts/test-live-now.js` holds Today's refresh to one request with one session live and with ten, and
  the load to no request more; `scripts/test-setup-live.js` holds Setup's card to two with two live and with ten; the rehearsal checks both
  again with nine live and 450 participants.
- Starting a visit writes the session's row once, for the first iPad of a session (not started to in progress): as before this work.
  It is on the session's own row, so ten sessions starting together do not meet.

### Phase 7: the words, the documents, the rollout

- **The source scan** (`scripts/test-multi-live.js`, part 7; it failed first on the two "not scanned" notes): the old pointer is named only
  by the schema, Setup's one-time move, Setup's check and two notes of lists a delete does not scan; it is read as a value in the move and
  the check only; nothing sets it.
- **The quota's words** (`migration/src/lib/common/poll-schedule.js`): the 3,000 requests in 5 minutes were SharePoint Online's figure. The
  site is SharePoint Server, which has no fixed quota for a user; the header now says so and names the farm's two settings. No timing changed.
- **The documents**: README, CLAUDE.md, [DECISIONS.md](DECISIONS.md), [RULES.md](RULES.md), [SHAREPOINT.md](SHAREPOINT.md),
  [DATA-FLOW.md](DATA-FLOW.md), [ONBOARDING.md](ONBOARDING.md), [TESTING.md](TESTING.md), QA-TESTING.md (items 612 to 626), MODULES.md
  (generated). The records of earlier prompts (the REFACTOR documents, `docs/history/`) are left as they were written.
- **The browser specs** (`scripts/migration-tests/`, run on Chromium in the prompt's session; the pages were built first). Before any spec
  was touched `main` failed 26 of 887 and the branch 195: the specs still pinned one live session. Each spec that did was brought over in
  this phase, with a note at the place saying what it was: `admin-today`, `participant`, `clients`, `client-sessions`, `end-session`,
  `session-delete`, `polling` (and `polling-support.ts`), `admin-sharepoint`, `admin-content`, `admin-guests`, `today-pickers`,
  `results-design`, `live-display`, `live-display-smoke`, `motion`, `schema-upgrade`, `setup-manage`, `setup-manage-clients`,
  `setup-overview`, `setup-provision`, `settings-file`, `sharepoint`, `brand-studio`, `foundation`, `refactor-baseline`, and the local
  server's fixture (`fixtures.ts`). What changed in them: "going live for a second client asks to switch" is now "both are live, each with its
  own link"; "a page left open follows the facilitator" is now "it stays with its own session, and moves only when its own stops";
  Reopen is followed by Go live where the test goes on answering; the look's batch is `sessions` + `tracks` with no settings item; Setup's
  "Clear live" is the Live sessions card.
- **Three faults the specs found, fixed here** (tests in `scripts/test-participant-live.js`, failing first):
  a page that shows "This session has ended." or a session taken off live kept no session to watch, so a guest's page reloaded after End did
  not come back when the session was reopened and went live (`liveExperienceOf` now names the session in those two answers, and the page
  watches it); the first screen on the local server read the visit log it does not need (`lib/participant/boot.js`); and the Live now cards'
  buttons carried their client's name as hidden text, which the line-endings spec counts as wrapped words (they are `aria-label`s now).
- **The browsers' start-up baselines** (`scripts/request-baseline/browser-participant-start.*.txt`) were amended by hand, not re-recorded:
  each read of a session names the three new columns, and the plain link's first read of "the pointed session by its id" is the read of the
  sessions that are live. The same number of requests. Chromium was run against it; the Firefox and WebKit files follow the same rule and
  were not run.
- **Not run in the prompt's session**: WebKit and Firefox (only Chromium is installed), `npm run test:a11y` beyond Chromium, and
  `npm run test:refactor` (its pictures were recorded on Windows). They are the owner's checks, at the top of the pull request.

## The limits

- **The limit of live sessions is soft.** It is counted in one indexed read just before the write, so two people going live at the same
  moment with different sessions can pass it by one. A session left open is not counted.
- **A page left open does not notice a new version of the lists.** The participant's timer no longer reads the settings item; the page reads
  it once as it opens. After an upgrade, refresh the iPads.
- **`IsLive eq 1`** is how a Yes/No column is filtered. The mocked SharePoint answers it; the real farm has not been asked yet (QA-TESTING.md
  item 613).
- **Results' live refresh** finds a new live session when more than one is already known or on Refresh; with exactly one known and shown, a
  second that goes live is found on the next Refresh or reload, as a new session was before.
- **The Live display for a role that holds only some clients** chooses among the sessions the role holds, not among every live session.
- **Reopen does not put a session back live**; Go live does.
- **Today's load and Clients read the clients, sessions and activities whole**, in pages: it grows with every session made (not changed here).
- **The farm's throttling is not known.** The rehearsal counts requests; it cannot say how the farm answers 25 a second. Ask the farm
  administrator for the web application's Resource Throttling: "HTTP Request Monitoring and Throttling" and the "List View Threshold".

## The rollout

1. Choose a time when no session is live or about to be: an iPad of the previous release reads the old pointer and will look stale.
2. Take a backup (Setup, Backup).
3. Upload `index.html`, `admin.html`, `setup.html` and `pms-config.txt` (`npm run build`, the folder `build-svelte/upload/`).
4. Open Setup as a site owner: Lists, **Show the plan** (four columns: `IsLive`, `LiveSince`, `LiveUntil` of PMSClientSessions and
   `MaxLiveSessions` of PMSAppSettings), **Create**, then **Mark the site as ready**: "Raised the lists from version 13 to version 14.", and,
   when the old pointer named a session of today that had not ended, that the session is still live until the end of the day. Pressing it
   again changes nothing.
5. Refresh every iPad and every open admin page.
6. In Setup, Manage, Sessions, **Live sessions**: set the limit if 10 is not wanted, and press Show live sessions to see what is live.
7. Give each room the link or QR code of its own session (Today, the session chosen, the share panel).

## The rollback

The previous release works with one live session and reads the pointer, which this release does not write. Its pages also stop on lists of
version 14 (`PMS-LST`), and Setup never lowers a version. So, to go back:

1. In this release, End (or Stop live in Setup) every live session.
2. Upload the previous release's four files.
3. In SharePoint, open the list PMSAppSettings, the item `default`, and set `SchemaVersion` back to 13 by hand. The four new columns stay;
   the previous release does not read them.
4. Go live from the previous release's Today, which writes the pointer again. A pointer left from before the upgrade may name an old
   session: the previous release's Setup, Manage, Sessions, Clear the live session empties it.

Nothing of a session's answers, guests or codes is changed by going back.

## The words that are new or changed

- Participant: "Several sessions are live." / "Use the link or QR code your facilitator gave you."; "This session has ended." / "Thank you.
  Your answers are saved." (also for a session left live past its day); a link naming a session that is not live or does not exist shows
  the existing "Today's experience isn't live yet".
- Go live at the limit: "The limit of {n} live sessions is reached. End one first, or ask a Super admin to raise the limit in Setup."
  A wrong limit: "The limit of live sessions is a whole number from 1 to 30."
- Today: the **Live now** panel ("{n} live"; a card's "Live since {time} · {n} participants" or "Left open"; Open, Live display, End;
  "Show all ({n})"). Readiness, two sessions on one date: "Both can be live at once: each session has its own link and QR code."; a date
  that is not today: "Check the date. People with this session's link see it as soon as you go live, whatever the date." After Go live that
  the site does not confirm: "Not verified: {list} does not show the {name} session as live. Another admin may have stopped or ended it.
  Check the status above." Gone: "One session can be live at a time. Going live with this one takes the place of ...", the switch dialog,
  "A session you have not been given is live".
- A client's page: "Live now: {n} session(s). {client}: {day · time, ...}." or "Nothing is live. A Producer starts sessions from Today."
  (it was "Only one session can be live at a time. A Producer starts sessions from Today."); a live row's "Live | {n} participants".
- Results: a live session's chip "Live | {n}". Live display with no session named and several live: "Several sessions are live. Choose one."
- Setup: **Live sessions** ("Several sessions can be live at once, each with its own link and QR code. Stop live and End change one session
  and delete nothing."; "Limit"; "The most sessions that can be live at once."; "Save the limit"; "Show live sessions" / "Read again";
  "{n} of {limit} live now."; a row's "Live" / "Left open" / "Ended, still marked live", "since ...", "until ...", "{n} participants";
  "Stop live", "End"; the questions "Stop this session being live?" and "End this session?"; "No session is live."). The checks: "Left
  open: {name} was live until {when} and takes no guests now. End it, or stop it."; "{name} has ended but is still marked live. Stop it.";
  "The setting older versions used names {name} as live, but that session is not live. If guests should be in it, go live with it from
  Today." Overview: "Live sessions" with "None", "{n} sessions live: ...", "{n} left open: ...", "Not read yet. Press Refresh." Sessions: the
  stage "Left open" and "Left open: end or stop it first". Clients: "{name} has a live session. End it in Today, or stop it in Setup's Live
  sessions, before deleting the client." Gone: "Clear the live session" and its phrase CLEAR LIVE SESSION.
