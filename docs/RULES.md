# The rule book

The detailed rules of this codebase, phase by phase: what each part must keep doing, and why. It was `AGENTS.md` until Phase 14. Start with
[CLAUDE.md](../CLAUDE.md) (the short version, and the commands); the decisions that still bind are listed one line each in [DECISIONS.md](DECISIONS.md),
with where each is enforced; what every gate proves is [TESTING.md](TESTING.md). Read the section of the part you are changing here before you change it.

**How to read it.** Each "Rules from Phase ..." section was written when its phase ended and says "keep them holding": they still bind unless a later
section changed them (the later section says so). Where a sentence and the code disagree, the code and its tests win; tell the owner. Every path,
script, link and list title in this file is held to the repository by `scripts/check-docs.js` (in `npm test`). The phase reports are in
[history/](history/), and [HISTORY.md](HISTORY.md) says what each phase left behind.

**Since Phase 14** the modules are in folders under `migration/src/lib/` ([MODULES.md](MODULES.md)), and the shared modules that were in `public/js`
are there too: the data layer is `migration/src/lib/data/` (its door `dataService.js`, its parts behind it since Phase 17), the schema `migration/src/lib/schema/`, the Live display's files
`migration/src/lib/exports/resultsExport.js`, the brand helpers `migration/src/lib/brand/branding.js` and `assets.js`, and the legacy sheets
`migration/src/styles/legacy/`. A rule below that says "`lib/<name>.js`" means the file of that name in its folder.

**There is one app.** The legacy vanilla app left the branch in Phase 10c-1 and is kept only in the local tag `legacy-final` (not in this copy of the
repository, which has no history before `2a84d29`). The reports of the phases before 10f left with `Design-Docs/` in Phase 10f (VJR's history, also not
in this copy): `ARCHITECTURE-10.md`, `REVIEW-9A.md`, `CLEAN-BREAK-10C1.md`, `DROPS-10C2A.md`, `SCHEMA-10C2B.md`, `PROVISION-10C3.md`, in git history at `7347c72`.
A mention of one here says so.

**What has met the real site.** Steps 1 to 9 of the runbook ran on PCOE (`pms-969bf16`, 14 Oct 2026), and later packages each ran a few steps there:
see the note for the PCOE site in the package's RUNBOOK.md and [HISTORY.md](HISTORY.md). Everything else has run against the local server, the mocked
SharePoint REST and the local PCOE site only.

## Commands

The commands and what each test proves are [TESTING.md](TESTING.md); the short list is in [CLAUDE.md](../CLAUDE.md).

## Server conventions (`server/`)

- `server/data/*.json` are the "database" and are **committed seed data**, not
  gitignored — they're read fresh on every request, so hand edits show up live.
- [server/store.js](../server/store.js) is the only file that touches disk: reads
  tolerate a missing file, writes are per-file queued and atomic (temp file + rename).
  Never read/write `server/data/*.json` directly from route handlers or scripts —
  go through `store.js`. Anything a test makes goes in a scratch copy (`DATA_DIR`), **and uploaded logos in a scratch
  folder too (`UPLOAD_DIR`)**: a test run must leave nothing in `server/data/` or `public/`, and `test-seeds.js` fails if a
  fixture client, guest or uploaded logo is there.
- [server/api.js](../server/api.js) implements generic CRUD per list plus ETag/`If-Match`
  optimistic concurrency (`etagOf`, `checkIfMatch`) — reuse these helpers for any new
  endpoint that needs safe concurrent read-check-write instead of inventing new locking.
- `participantresponses.json` is one item per participant (`id` = their track id). It is a list
  like any other (generic CRUD, unique id), plus `GET /api/participantresponses/page` for a
  session's items a page at a time. On SharePoint the same items are the Responses list. (The one item for each
  session that the legacy pages kept there is not read, written or cleared since Phase 10c-2a, and its
  local file, `responses.json`, is gone with its routes.)
- **Pictures** (`POST /api/uploads/logo`): without `?name=` it is exactly what it always was (a generated `upload-<time>-<id>` name, any
  of PNG, JPEG, GIF, WebP or SVG: the legacy admin used it, no page does now, and a test still makes an older-style upload with it). Brand Studio sends `?name=<slug>-<slot>-<10 hex>.<ext>`, the flat name
  SharePoint's ClientLogos library gets (`ASSET_NAME` in `server/api.js`, the same pattern as `lib/data/pictures.js` and
  `lib/brand/asset-names.js`; a test says so): a named upload must be a PNG, JPEG or WebP whose extension is what it really is. `DELETE
  /api/uploads/logo/<name>` removes a file of that shape and nothing else (never a seeded logo or an older upload). Files go to
  `UPLOAD_DIR` when set, and a name with a hash is served `immutable`.
- Errors are thrown as `httpError(status, message)` and surface as `{ error }` JSON via
  the global handler in [server/index.js](../server/index.js) — don't `res.status().json()`
  ad hoc inside route bodies.

## The shared modules (the data layer, the schema, the Live display's files, the brand helpers)

Until Phase 14 these were in `public/` (`js/dataService.js`, `pms-schema.js`, `pms-schema-meta.js`, `assets.js`, `branding.js`, `resultsExport.js`;
`css/app.css`, `vfx.css`, `admin.css`). Phase 14 moved them into `migration/src/lib/data/`, `lib/schema/`, `lib/brand/`, `lib/exports/` and
`migration/src/styles/legacy/` with their code unchanged. `public/` now holds only the pictures the local server serves (`public/assets/images/clients/`)
and the brand files (the Open Sans TTFs the font generators read among them).

- **The data layer is the only code allowed to call `fetch()` or know a backend
  exists, and in it only `lib/data/core.js` sends (Phase 17).** Screens and admin panels import the functions of `lib/data/dataService.js` and never see a URL. Add
  new backend needs as functions in the part of `lib/data/` they belong to, passed on by `dataService.js`, not inline fetches in screens. (One exception, since
  Phase 10b: `migration/src/lib/settings/settings-file.js` reads `pms-config.txt`, which has to happen before the data layer knows
  where to look. A test fails if any other file under `migration/src` fetches.)
- **`dataService.js` is a facade over the parts of `lib/data/` (Phase 17).** It holds no code: it passes on the public names of `encoding.js`, `core.js`,
  `common.js`, `schema-check.js`, `records.js`, `today.js`, `responses.js`, `self-test.js`, `qr-scan.js`, `today-clients.js`, `content-copy.js`, `guests.js`,
  `pictures.js`, `watch.js`, `removal.js` and `list-titles.js` (the ten numbered sections of the file it was, section 3 in three and section 6 in two),
  107 names, `scripts/data-surface.json`. Every file of the app imports `dataService.js`, never a part. All of the data layer's state is `core.js`'s (the
  backend, the write token, the lists' types and columns, whether `$batch` works, the request count, a QR scan not yet known to have landed, which
  `qr-scan.js` writes through `holdScan()`); no other part keeps state or calls `fetch()`. A part imports only the parts before it in that list, nothing
  under `migration/src` imports in a cycle, and no part is over 600 lines (`scripts/test-data-modules.js`, `scripts/test-data-surface.js`). A test that
  opens a fresh page imports `dataService.js?<tag>`; `scripts/fresh-page.js` hands the tag on to every part.
- **`dataService.js` no longer "only grows" (Phase 10c-1).** That rule existed because the legacy pages were built
  from the same file; they are gone, and so are the 16 exports that only they, or nothing, called (`requestCount`,
  `getActiveSessionContext`, `setActiveSession`, `saveResponses`, `uploadClientLogo`, `assignActivitiesToClient`,
  `assignUnownedSections` and nine one-line list calls), with the internals only those reached.
  `scripts/test-participant-storage.js` pins the whole export list (104 names since Phase 10j, which added `prepareWrites`; 103 after 10c-3, 102 after 10c-2b, 104 after 10c-2a, 115 when 10c-1 ended): an export cannot appear or disappear
  without that test being edited on purpose. **All of this file is in the participant page**, so whatever is added
  here is paid for there: logic that only the admin or Setup needs goes in a module under `migration/src/lib` that is
  handed the data service (`picturesStillShown` in `lib/admin/admin-content.js` and `clientUsage` in `lib/admin/admin-clients.js` are the pattern). Since Phase 10c-2b every list and column the
  adapter reads or writes comes from the schema file (`migration/src/lib/schema/pms-schema.js`; see "Rules from Phase 10c-2b") and every column must
  exist: there is no optional column any more. Any new function needs both adapters (the local Express one and SharePoint) and a parity test.
- **The seven exports no page called are gone (Phase 10c-2a):** `joinSession`, `claimQrToken`, `saveResponse`,
  `getSessionResponses`, `getSessionResults`, `listVisitorRoster` and `listUserVisitLogs`, the legacy pages' own, and with
  them `setCurrentTrack`, `restartClientTrack`, `getTheme` and `updateTheme` (eleven exports in all). A test fails if a
  page, a shared module, a test or a helper names one of the seven again. A test sets up a visit with `beginVisit`, a
  scan with `(await openQrScan(id)).claim()`, an answer with `saveParticipantResponses`, and holds a result to numbers
  written out in the test or to the oracle: never to a copy of removed code. (`deleteClientTrack`, which no page called, left in
  Phase 10c-2b: a visit is removed with `removeEmptyVisit`.)
- **Section 5 of the data layer, `lib/data/today-clients.js` (Phase 5), is the admin's:** `readLists([{ list, where }])` answers several list
  reads as ONE `$batch` request on SharePoint (reads only; plain reads where the site cannot batch; plain parallel reads
  locally; an empty `where` array matches nothing and sends nothing), `activateSession(sessionId)` made an existing
  session live until Prompt 72, whose `goLive({ sessionId })` writes the session's own row instead (it set `ActiveClientId` too; the legacy setter that did not, `setActiveSession`, left in Phase 10c-1), and
  `checkSharePointSchema({ batch: true })` reads every list's columns in one request. No new SharePoint column.
- **Section 6, `lib/data/content-copy.js` and `lib/data/guests.js` (Phase 5b), is Content's and Guests':** all of it is built from the generic list calls both
  adapters implement, so the local Express adapter and SharePoint take the same path, and `scripts/test-admin-content.js` runs each
  on both and compares the records. `runPaced(items, worker, { concurrency: 3, gapMs })` is the one way bulk writes are done
  (3 in flight, 120 ms between one lane's writes on SharePoint, a failure recorded not thrown, stop after 3 in a row; the
  adapter already waits out a 429 or 503 for as long as `Retry-After` asks). `readActivityContent(sections)` reads the questions
  and options of activities in one `$batch` (20 ids to a read). `planCopy()` is the whole of what a copy is, with no request: the
  Content screen shows it and `copyActivities()` then does exactly that: new ids (`<source id>~<client id>`, so copying twice meets
  the first copy; `ids: 'random'` and `retitle` make a duplicate), the target's `ClientId`, **not live**, appended after the
  client's last activity in the order given, and a layout, a picture or a description only when it has a value (a list without
  that column is never asked to hold one). An activity is written options, then questions, then its own record, so it appears whole
  or not at all; a failed write deletes what that activity had written, and a re-run skips what is whole and writes the rest (a
  record whose id is taken is written over). An activity is skipped when the client has one with that title, or one copied from it
  before (it may have been renamed). (Prompt 58: the admin's Copy from another client no longer skips by title; `lib/admin/copy-into.js` updates
  such an activity and calls `copyActivities` for the new ones alone. `copyActivities` itself is unchanged.) `deleteActivity` (the activity record first, so participants stop
  seeing it at once; recorded answers are never touched) keeps Results honest: the session that owns the activity stops listing it. (Until Prompt 52, Phase 3,
  `addSectionsToLiveSession` added an activity made while its client was live to the live session; a session now has its own rows, and
  the call is gone: see "Rules from Prompt 52, Phase 3".) `addGuests` and `provisionGuestCodes` check the session once (live, not ended,
  guests scan a personal QR) where `provisionQrToken` checks per guest, and make a code only for an enabled guest with no code that
  has not expired: pressing it twice, or after a failure, makes only what is missing. `guestNameKey` is the roster's comparison
  (`lib/admin/admin-content.js` `guestKey` must agree; a test says so). No new SharePoint column.
- **Section 7, `lib/data/pictures.js` (Phase 6), is the pictures':** `uploadClientAsset(blob, name)` stores a finished PNG, JPEG or WebP under
  its flat content-hashed name (`<slug>-<slot>-<hash>.<ext>`) and resolves `{ url, name }`; `removeClientAsset(url)` removes one of ours,
  best effort, and never throws. On SharePoint the file goes to the ClientLogos library (`Files/add(..., overwrite=true)`, safe to
  repeat because the same name is the same bytes; the library folder is asked for once per page, beside the write token; SVG is refused
  here as well as in the screen) and a removal is `recycle()`, into the recycle bin, and only for a file in that folder whose name is
  ours; locally it is the existing upload endpoint with `?name=`. The legacy `uploadClientLogo()` left in Phase 10c-1; the `uploads` route is untouched.
  No SharePoint column. Both adapters, with a parity test (`scripts/test-brand-storage.js`).
- **Section 8, `lib/data/watch.js` (Phase 7), is what a page that stays open reads on a timer:** `readParticipantWatch({ sessionId, trackId,
  clientId })` (AppSettings, the session, the page's own track and, for the hub, the client's activities) and `readLiveFeed(sessionId,
  { sectionIds })` (the session, its tracks, every participant's answers, merged by the same `combineAnswers` that `readSessionResponses`
  uses, and the session's activities). Each is ONE `$batch` request on SharePoint (plain reads side by side locally), each returns
  `requests`, what it really cost, so a caller on a site that cannot batch can wait longer. **A busy answer (429, 503, 504) and any failure
  that is not "this site cannot batch" (no connection, a timeout, a 500) is thrown after one request, with `retryAfter` in
  milliseconds when SharePoint gave one: never retried here, never turned into plain reads** (the timer backs off; `spReadTogether`, which
  everything else uses, still falls back). A 400 or an unusable batch response turns batching off for the page, as it always did.
  (`readSessionResponses` only had its merge moved into `combineAnswers`.) No SharePoint column.
- **The admin's PIN check is `migration/src/lib/admin/admin-pin.js`** (`login(pin)`; `lib/admin/sha256.js` is its fallback where
  `crypto.subtle` is missing). It moved there from the legacy admin folder in Phase 10c-1 with its code unchanged: the
  same hash, the same comparison, the same answers. It is a mock local PIN: do not add real secrets to
  `adminusers.json`. How a PIN is hashed, stored and compared is left as it is (ARCHITECTURE-10.md, decision 10, in git history at `7347c72`).
- The legacy screens, admin panels, `app.js`, `kiosk.js`, `sfx.js` and `vfx.js` are gone, and so are their conventions
  (`render(container, context)`, `mount(container, ctx)`, `loadTemplate`). Sounds and confetti go through
  `migration/src/lib/effects/effects.ts`; `branding.js` is still how the Live display and the exports read a client's colours.

## Svelte app conventions (`migration/`)

The Svelte app is the app. The participant page still loads `migration/src/styles/legacy/app.css` (the legacy app's sheet, until Phase 10c-1; its motion sheet `vfx.css` left in Phase 15); restyle by overriding
in `migration/src/`, not by editing them, so that what the tests measure stays where it is.

- **Product name**: user-visible text uses `APP_NAME` (`migration/src/lib/common/app-name.ts`); the
  HTML shells use `%APP_NAME%`. Internal identifiers keep their `cec` spelling (`cec.sound`,
  `CEC_SHAREPOINT`, `p_cec_01/02`, file names, package name, storage keys).
- **Colour and type**: use the custom properties in `src/styles/tokens.css`, never raw hex in a
  component. The defaults are the mockup palette and must equal `deriveTheme('#045BCC')`
  (tested). A client palette comes from `deriveTheme(primary, accent?)` and `applyTheme()` in
  `src/lib/brand/theme.js`, which keep white text at 4.5:1 or better. Body and option text is 16px or
  more; sizes use `clamp()`.
- **The accent never drives a control.** Every control fill (`CONTROL_TOKENS`: the CTA, Next, Home,
  Retry, pills, tiles) comes from the client's PRIMARY; `resolveClientTheme` works them out again
  on every load and ignores whatever a stored theme says for them. An accent colours only
  `--accent-rule` (`Divider`) and `--accent-ring` (`HeroPlate`), and each only where it has 3:1
  against what it is drawn on (the whole gradient; the white plate). A red accent on a button reads
  as the fixed red of a wrong answer: `scripts/test-theme.js` and `scripts/test-seeds.js` fail if
  an accent reaches a control, if any seeded client's control fill is within 30 degrees of the
  danger hue, or if another component reads the accent tokens.
- **Components** (`src/components/`): `AppShell`, `PillButton`, `HomeButton`, `OptionPill`,
  `ActivityPill`, `LogoTile`, `Divider`, `ProgressBar`, `DeloitteWordmark`, and (Phase 2) `ActionBar`,
  `CheckBadge`, `HeroPlate`, `SoundToggle`. Tap targets are at
  least 44px, focus is the green ring from `base.css`, and correct/wrong always carry an icon
  and a word. A heading that a screen focuses by script (a new screen, the next question) goes
  through `focusHeading()` in `lib/common/focus.ts` and nowhere else: it draws nothing for a pointer or
  touch user and the ring for a keyboard user, by one rule in `base.css` (never a component's own
  `:focus` rule; `:focus-visible` alone gets this wrong before the first input of a page load). Svelte scopes component CSS but cannot stop a *global* rule matching the markup,
  so avoid generic class names (`.option` and `.divider` already exist globally);
  `scripts/test-foundation.js` fails on a collision.
- **Participant flow** (`src/routes/`, `src/pager/`): Welcome, then the Activities hub (`#/agenda`),
  then the pager (`#/quiz/<id>`, one question per screen; its completion screen is part of the same
  route), then the finale (`#/thank-you`). `#/feedback/<id>` only redirects into the pager. The rules
  (graded Retry and reveal, validation, resume, first-try score, the sequential lock, the greeting)
  live in `lib/participant/pager-logic.js`, which has no DOM and is unit-tested by `scripts/test-pager.js`; the
  screens only render what it says. Route copy is user-visible text, so check it against the mockup
  (`Design-Docs/references/Operate_Experience_Prototype_Mockup.pdf`, in git history at `7347c72`) before changing it.
- **Saving answers goes through `lib/participant/participantData.ts` and nowhere else.** A screen calls
  `recordAnswer(sectionId, ...)` as each answer is given (a graded question at its FIRST pick, so a
  reload cannot hand out a fresh first try) and `flushActivity(sectionId)` once, on the activity's
  last step. The mechanics are `lib/participant/answer-store.js` (no DOM, unit-tested), which only
  `participantData.ts` imports:
  - **One Responses item per participant** (AppId = track id). The first save creates it; every
    later save is ONE request, a blind overwrite of the whole answer list (no read, no `If-Match`
    version), because only that participant's device writes the item. A create that meets an
    existing item (unique AppId) reads it, merges and updates instead.
  - **Next never waits.** `recordAnswer` returns at once and saves in the background: one request
    in flight per device, and answers given meanwhile ride on the next. Completion
    (`flushActivity`) is the one thing that waits for the saves. A failed save is retried with
    backoff and waits at least as long as a `Retry-After` asks; after 3 tries `flushActivity`
    throws `SaveFailedError`, nothing is lost, and the screen offers Retry.
  - **A first answer is never rewritten** (`mergeAnswerRecords`, and the store itself). `correct`
    means the first try was right. A record with `correct === false` and fewer than
    `MAX_WRONG_TRIES` attempts is an open question (`isRecordSettled`), not an answered one.
  - **One read restores a visit.** The boot sequence reads the participant's own item once (indexed
    `TrackId`) and hands it to `restoreAnswers`; no screen reads answers again. Unsaved answers
    alone are mirrored to sessionStorage (`cec-answers:<track>`), so a reload can finish saving them.
  - **A written answer is 1000 characters at most** (`MAX_TEXT_LENGTH`), validated in the pager,
    capped by the store and refused by the adapter, so the whole record fits one SharePoint text
    column; the adapter refuses a record over 60,000 characters rather than cutting it.
  - **A facilitator restart** removes the answers from the participant's item
    (`restartParticipantTrack`), and the device, on seeing it, drops them and rewrites its item
    (`applyRestart`), so a save that was already on its way cannot bring them back.
  - The finale has no "Start over" (a saved record is the participant's for the day); testers get it
    with `?debug=1`. The admin preview has no visit, so it cannot write.
- **The participant page is small, and has no results code (Phase 7).** `index.html` is about 155 KB gzip (153.5 KB when Phase 7c ended; Phase 8 added 1,882 B: the unsupported-browser notice, about 900 B, and the
  accessibility fixes, within a 2,048 B allowance that `test:bundle` holds) against a 400 KB target and a 450 KB
  ceiling (`scripts/test-bundle-budget.js` fails above the ceiling). It must not import `resultsExport.js`, Chart.js, jsPDF, PptxGenJS,
  html2canvas or the Results charts (`admin/charts/`, `lib/results/results-chart-model.js`); all of them are the admin page's (Chart.js is in no page since
  Phase 11a; the admin page is about 550 KB gzip against a 700 KB budget: see "Leader report" below). The leader report, its fonts and its buttons are on that list too. The old `#/master-results/<sessionId>` address is `routes/ResultsMoved.svelte`: a notice, no boot, no request, and a link to
  `admin.html#live-display/<sessionId>` built by `lib/common/admin-address.js` from the address it was opened at (the same folder, wherever it is
  hosted; nothing of the participant's own address is carried over). `migration/src/lib/exports/resultsExport.js` was shared with the legacy app and is kept as
  it was. (`resultsRenderer.js`, the Chart.js renderer of the Live display, left in Phase 11a: the charts are drawn by hand, see "Rules from Phase 11a".)
- **Polling (Phase 7): one timer, one request, the budgets in `lib/common/poll-schedule.js`.** An open participant page looks at what the
  facilitator did through `lib/common/page-watch.ts` (`createPageWatcher`, one `setTimeout` rescheduled after every look, never an interval) and
  `App.svelte`'s `checkServer()`, which makes ONE `readParticipantWatch` read. **While waiting (Welcome, the hub, the finale, "not live yet")
  it looks every 20 s (3 a minute; the budget is 4), with ±20% jitter on every wait; with a question or an activity's completion screen on
  screen it looks every 60 s; a hidden tab sends nothing and, shown again, looks once at once (not within 5 s of the last look);
  the network coming back looks at once.** A look that cost more than one request (a site that cannot batch) makes the next wait that many
  times longer, so the rate holds. A failure doubles the wait up to 5 minutes; a 429 or 503's `Retry-After` is a floor. The local server
  is looked at every 3 s, flat, with no jitter. A change of screen kind (`modeOf(router.location)`) calls `replan()`: leaving a question
  looks within 5 s if a wait has passed. **The hub has no timer of its own:** since Phase 10j it is drawn at once from what the page holds
  (`getKnownProgress`, no read), reads its activities and the enabled ones' questions and options once behind that, on arriving
  (`experience.refreshActivities`: one request where the site can batch), and then redraws from `experience.activitiesVersion`, which the
  page watcher raises (`adoptWatch`) when the activities or the session's flow changed. The facilitator's screens: Today every 10 s (one request), Content and Guests every 15 s, the Live
  display every 12 s (one request, and the structure every 5 minutes: 3 requests), Results every 15 s for the live session only (the
  local server: everything every 2.5 s). Admin polls use the same watcher with `adminDelay`, no jitter. A new timer needs a number in
  the polling table (MIGRATION-PLAN.md, "Phase 7").
- **End session reaches an open participant page (Phase 7).** The look also reads the session, and `Sessions.Status === 'completed'` sets
  `experience.ended` (`adoptWatch`; the field is the one `endSession()` has always written, nothing was added; AppSettings does not change on
  End, which is why the session is read). **While `experience.ended`, Welcome and the hub (`showsEndedNotice`: `/`, `/welcome`, `/agenda`)
  show `NotLive` as "This session has ended. Thank you. Your answers are saved." in place of themselves.** An activity under way (any
  `/quiz/<id>`, its completion screen included) is finished first and its answers still save; the finale is left as it is. Reopen clears
  the flag and the hub comes back with its progress. A page that boots on an ended session shows the same words (`reason:
  'session-ended'`), keeps looking at `experience.watchSessionId`, and starts again by itself when the session is reopened.
  The cost is one more read in the batch the page already sent and no more requests.
- **Today's client decides everything a participant sees.** `lib/participant/boot.js` (no DOM; only `App.svelte`
  imports it) reads AppSettings (and who is signed in), then the Client, Session and Sections(ClientId) side by side with, on the plain
  link, the session's Tracks (Phase 10j): **two rounds and 6 requests to the first screen on the staff link, 8 at most**, measured
  in `scripts/test-participant-waits.js`, `scripts/test-participant-storage.js` and, in a real browser, in
  `scripts/migration-tests/sharepoint.spec.ts`. (Since Phase 10b a page on SharePoint asks for one thing before them: its settings
  file, a small static file in its own folder. **8 list requests plus 1 file**; no file on the local server.) The visit log, the resume stamp and (for a resumed
  staff visit) "who is signed in" are sent only after that screen is drawn. Keep to this: a new
  read at boot must come out of that budget. `lib/participant/experience.svelte.ts` holds the result for the
  screens. With no active client, an archived one, or an ended session, every participant route
  shows `routes/NotLive.svelte`; the page checks AppSettings on its timer and turns live by itself.
  **Nothing is cached between page loads**: browser storage holds only unsaved answers, this tab's
  visit-log keys and the sound choice, and a test fails if that grows.
- **A first QR scan is inside the same budget: 8 requests, 9 for a session's first device.** The
  page calls `openQrScan(tokenId)` (dataService, section 4: `lib/data/qr-scan.js`), (`claimQrToken()`, the
  legacy pages' way in 14 requests, left in Phase 10c-2a). The rounds: the code and AppSettings
  beside the write token; ONE `$batch` request for Session, Client, Sections, the visitor (or the
  signed-in user, for a staff code) and the Tracks item type; the new Track beside the read of every
  enabled activity's questions and options (Phase 10j: held, not waited for); then `claim()`. Rules that must keep holding:
  - **Single use is one write**: a MERGE of the code with `If-Match` on the version it was read at.
    Never `*`, never inside a batch. `$batch` carries reads only, and every batched read falls back
    to a plain GET (a failed part alone; a refused batch altogether, once per page load, or never
    asked with `"batch": false` in the folder's `pms-config.txt`, or `PMS_BATCH=false` on the build): it may cost requests, never a
    failed page.
  - The checks, their order, the seven codes and their words are written out in the storage suite
    ("openQrScan refuses with these codes and these words"), which holds them on both adapters, from the scan and from `claim()`.
  - A device that loses removes the track it wrote. A device that cannot learn whether its claim
    landed asks the code whose it is; if that fails too it throws the connection error and keeps
    the track in memory (`unfinishedScan`, never stored), so "Try again" carries on with it.
  - Each "device" in a race test is its own module instance (`freshPage()` in
    `scripts/test-participant-storage.js`): one module is one page, and holds one write token.
- **The theme is the client's stored one** (`Clients.ThemeJson`: `{ version, primary, accent, tokens,
  assets, copy }`), resolved by `lib/brand/client-theme.js` and applied with `applyTheme` before any client
  colour is painted: `index.html` starts with `data-theme-pending`, under which the shell shows only
  `--bg-top`. Stored tokens pass `applyTheme`'s own checks or are derived again from the stored
  `primary`/`accent`; a client with no stored theme wears the default look. `ThemeVersion` is read on
  every boot, and tokens stored for another version are not trusted. The hub's title and subtitle,
  the Welcome line and the logo-plate text come from `theme.copy`; an activity's subtitle from
  `Sections.Description`; the layout from `Questions.Layout` (`questionLayout` falls back to a list,
  or tiles when every answer has a picture); a tile's picture from `Options.ImageUrl`, with the
  answer as text when there is none; the hub's lock from `Sessions.ActivityFlow`.
- **Never draw or imitate a client's logo.** A client with no logo file shows its name in type on
  the plate (`HeroPlate` `text`, from `theme.copy.logoText`).
- **Results are read through `readSessionResponsesChecked`** (via `lib/admin/adminData.ts` and `lib/results/session-results.js`: since Phase 9b the tolerant form of
  `readSessionResponses`, which reads each participant's own item and names an item it cannot read instead of
  stopping). The Live display's timer reads the same records through
  `readLiveFeed` with `tolerant` (same merge, a parity test); Results and the CSV, PDF and PowerPoint exports call `getSessionResults` from `adminData.ts`, which is
  `readSessionResults` (`lib/results/session-results.js`, built on `buildResults`; `scripts/test-live-display.js` holds it and the Live display's tally to a tally worked out by
  hand, and the oracle holds both to rules of its own). **Nothing reads, writes or clears a session's own item in Responses** (`AppId` = the session's id, no `TrackId`:
  the legacy pages' storage). Since Phase 10c-2a an item with no `TrackId` is nobody's: not read, not counted, not reported.
- **Pictures on the participant page never hold it up** (`HeroPlate.svelte`, `AppShell.svelte`). Welcome shows the hero badge as it is
  (no plate), else the logo on the plate (white, or dark: `ThemeJson.plate`), else the name in type, else initials. The square the hero
  fills is reserved at once; the hero is `decoding="async"` with `fetchpriority="high"` and fades in on load; if it fails or has not
  arrived after 1.5 s the next choice is shown (and the badge takes over if it comes later). The background is an `<img>` that fades in
  after it loads (`object-position` is the focal point); until then, and always if it fails, the gradient is all there is. Alt text
  comes from the client's name; the background is decorative. **The scrim is computed, not chosen** (`lib/brand/scrim.js`): the least flat
  opacity at which white words (on the page, on a translucent pill, and `--text-soft`) keep 4.5:1 over a pure white picture, rounded
  up to a whole percent (63%; the 60-78% gradient the shell had before did not hold under a pill). A test samples the pixels. In an
  effect, key an image's state on a `$derived` of its address, not on the prop: a rebuilt parent object re-runs an effect that reads
  the prop, and an image that is already showing would be put back to "loading".
- **Sample clients** (Kroger, Domino's) are `lib/setup/sample-clients.js`; `lib/setup/seed.js` creates what is
  missing and never changes an existing record, except to fill a field that is empty and did not
  exist before Phase 4 (`FILLABLE`). `server/data` holds the same pack (`scripts/test-seeds.js`
  keeps them in step), and the Setup page's "Seed sample clients" runs the same code on SharePoint.
  Change sample content in `sample-clients.js` and then in `server/data` to match. Each carries `theme.sample` (see "Rules from Phase 9b"). Since Phase 10f each has a
  logo, a hero and a background: VJR's pictures, the logos the clients' real ones, as files (see "Rules from Phase 10f"); `samplePack()` alone has none, which is what
  the tests build their sites from, and `server/data` holds `localSamplePack()` (`lib/setup/sample-seed.js`).
- **Sounds and confetti go through `lib/effects/effects.ts` and nowhere else.** Screens announce what happened with
  `answerFeedback({ correct, firstTry, revealed, anchor })`, `pick()`, `activityComplete()` and `finale()`; the
  switch uses `setSound(on)`, `soundState()` and `onSoundChange()`; Welcome's begin tap calls `unlockAudio()`;
  Phase 5 wires a per-session default through `setSoundDefault(on)`. A screen never names a cue, a note or a
  burst. Which moment makes which effect is `lib/effects/effect-plan.js`; the sounds are DATA in `lib/effects/sound-cues.js`
  (notes, waveform, envelope, a `gain` trim); `lib/effects/sound-engine.ts` turns them into Web Audio and
  `lib/effects/confetti.ts` drives canvas-confetti; the plan and palette are `lib/effects/confetti-plan.js`. Only `effects.ts`
  imports those, and `scripts/test-effects.js` fails if any other file under `migration/src` uses
  `AudioContext`, an audio element or `canvas-confetti` (it also still refuses an import of the legacy `sfx.js`/`vfx.js`, which no longer exist).
  - **Rules that must keep holding.** Sound is off until the person turns it on (key `pms.sound` in
    localStorage). The one shared `AudioContext` is created or resumed only inside a tap (the switch, the
    Welcome begin tap, or the next tap while sound is on) and never at page load; `suspended` and Safari's
    `interrupted` states are resumed on the next tap and when the page becomes visible. Turning sound on plays
    the chime at once and asks for the `playback` audio session (`navigator.audioSession`, iOS 17+) so the
    ringer switch on silent does not mute it; off puts it back to `auto`. The same cue within 80 ms is
    ignored and at most 3 cues sound at once. Next, Back and Home make no sound. Where Web Audio is missing or
    throws, the app works silently and the switch is disabled with "Sound isn't available in this browser".
  - **Confetti** is one fixed, full-viewport canvas with `pointer-events: none` and `aria-hidden`, removed when
    the burst ends, drawn by canvas-confetti (ISC, no Web Worker) loaded by a dynamic `import()`. Small
    (first-try correct only) is about 40 pieces, medium (activity complete) about 120 from both lower corners,
    and the finale's petal shower (Prompt 36, below); the bursts scale by 0.6 below 500 px wide. The palette is Deloitte green,
    white, `--success` and light tints of `--action` and the client primary, and never red. Under
    `prefers-reduced-motion` there is no overlay at all (the cue still plays). No confetti on a wrong answer, a
    right answer after a Retry, or a reveal.
  - **Changing a cue.** Edit its notes in `sound-cues.js`, then run `npm run test:effects` and read the table it
    prints: peak must stay at or below -5 dBFS (the brief asks -6; the finale sits near -6.5), duration within the
    brief, and A-weighted level within 2 dB of the other cues (the finale, the visit's peak, may sit up to 3 dB above them, never under the quietest). Adjust that cue's `gain` from the report. The
    tests measure level, length, pitch order, clicks and brightness; they cannot say whether it sounds good, so
    listen to the WAVs and then on a real iPad (`QA-TESTING.md`, "Sound and confetti on a real iPad").
  - **Auditioning.** `#/styleguide` (dev server only) has a "Sound and confetti" section with a button per cue and
    per confetti size. Those buttons use `auditionCue` / `auditionConfetti` from `effects.ts`, which release
    builds drop (`foundation.spec.ts` checks the section is absent).
- **Admin shell** (`AdminApp.svelte`): five tabs in this order, **Today, Clients, Content, Guests and QR, Results**
  (`#today`, `#clients`... keep the tab through a reload, after the PIN; the old `#sections` lands on Content; `#print-guests` is the
  QR sheet, a view of the page and not a tab; `#live-display` and `#live-display/<sessionId>` are the Live display, a view of Results; the
  page follows a `hashchange` too, so an address pasted into an open tab works). The page imports `styles/tokens.css`, `styles/fonts-admin.css`
  (Open Sans 400, 600 and 700 only: all six faces would add 62 KB gzip, three add 31) and `styles/admin/tokens.css` (the light
  surfaces and status tints, every text pair held to 4.5:1 by `scripts/test-admin-today.js`) over
  `migration/src/styles/legacy/admin.css`, which was the legacy admin's sheet and is left as it is; `styles/admin/index.css` overrides it. The bar is navy because the
  Deloitte wordmark is white. Targets are 44px, focus is the green ring with a navy halo, no page scrolls sideways at 390 wide.
- **Today** (`admin/AdminToday.svelte`, which holds its state and draws its cards through `TodayPicker` (Prompt 47), `TodayReadiness`, `TodayControls`,
  `TodayShare` and `TodaySessions`; logic in `lib/admin/admin-today.js`, `lib/admin/today-view.js` and `lib/admin/today-sessions.js`, no DOM, unit-tested): the
  pill, the Client and Session fields (no date: "Rules from Prompt 47"), Go live, readiness, controls on the live session
  (identification mode, activity flow, End session, Reopen), the participant link and its QR, and "All sessions" (any session
  whose id is not `<slug>-<date>`, made live through `activateSession`). Rules that must keep holding:
  - **Request budgets on SharePoint**: the load is 4 requests (the write token, then one `$batch` of AppSettings, Clients,
    Sessions and Sections, one of every list's columns, and one of the picked client's questions and options with the live
    session's tracks); a poll every 10 s is ONE `$batch` of AppSettings, the live session and its tracks, and two when something
    else became live; a hidden tab sends nothing. Changing the picker costs one request. A new read on Today must come out of these.
  - **Go live is `activateClient(clientId, date)` and one read of AppSettings** (`goLive()`), shown as "Verified: participants
    now see <client>" only if that read names the session and the client. A second call from the same page for the same client and
    date gets the first one's answer; two admins end with one session because the id is `<slug>-<date>` and `AppId` is unique.
    Every action bumps an epoch, and a poll that began before it is dropped, so a slow read can never put back what was just changed.
  - **The confirmation** (`switchDialog()`) appears only when a different session is live with participants, reads the count
    from a fresh poll, and says only what the participant page does: it looks every 20 s while waiting (within about 25 s with the jitter) and every 60 s with a
    question on screen (about a minute and a half), and when a hidden page returns, `followFacilitator` drops the visit and lands on
    Welcome, saved answers stay in the old session, which is not ended, and `activateClient` retires its unscanned codes.
    `scripts/test-admin-today.js` reads `poll-schedule.js`, `page-watch.ts` and `App.svelte`, so changing the participant page's behaviour fails
    the test until the words are changed too.
  - **Readiness** (`evaluateReadiness()`): blockers are an archived client, no live activity, a question with no answer
    options (open text has none by design; a poll with no answer marked right is never one, Phase 12), a session for that date
    that has ended (Reopen beside it), and a SharePoint list or column that is missing or mis-typed; warnings are no logo or
    hero image, guest mode with no guests, one live activity, a live activity with no questions, another client's session the
    same date, a date that is not today, a missing index, and a schema check that could not run. Go live is disabled while any
    blocker exists.
- **Clients** (`admin/AdminClients.svelte`, rules in `lib/admin/admin-clients.js`): a slug is `a-z0-9` words joined by single hyphens, at
  most 40, unique among all clients (archived too; a client with no stored slug uses the one its name makes, as `sessionIdFor`
  does), and locked once any session of the client exists. A new client's id is `c-<slug>`, so two admins adding one slug together
  cannot both succeed. A new client gets `deriveTheme('#045BCC')`; an edit keeps the stored palette, accent and pictures and takes
  the new words, through `reviseClientTheme()` (a stored accent is read in `client-theme.js` only), and sets `ThemeVersion` and
  `theme.version` to the old version plus one. A live client cannot be archived (asked of the server at the click); an archived one
  is hidden from Today and cannot go live. Delete protection (now also by activities) and the check-in QR for iPads are kept; the QR
  needs the client to be live. Delete reads what uses the client through `clientUsage()` (`lib/admin/admin-clients.js`: AppSettings and the client's sessions by `ClientId` in
  one request, then those sessions' visits and codes by `SessionId`, 15 sessions to a read, in one more; the answers of those sessions only; never a whole list), and
  the check-in dialog lists the newest six codes of the session the code joins (`recentCodes()`, one read by `SessionId`). **Colours, the logo, hero art and the background are Brand Studio's** (next bullet): the form has the
  name, slug and words only, and each row has a **Brand** button, which opens Content's Brand view on that client (Phase 18). A new client's older colour fields come from the default palette
  (`legacyColours`).
- **Brand Studio** (`admin/BrandStudio.svelte`, Content's Brand view since Phase 18 (`embedded`), reached from the strip or a client's row on Clients, drawing its Colours card through `BrandColours` and its preview side
  through `BrandPreviewPanel` since Phase 17; rules in `lib/admin/brand-studio-view.js`, `lib/brand/brand-studio.js`, `lib/brand/legacy-colours.js`,
  `lib/asset-*.js`, `lib/brand/crop-math.js`, `lib/brand/image-sniff.js`, `lib/brand/brand-devices.js`, `lib/brand/brand-sample.js`, `lib/brand/scrim.js`, all plain JS
  with unit tests; `lib/brand/asset-image.ts` is the only part that needs a canvas). Rules that must keep holding:
  - **The stored shape** is `ThemeJson { version, primary, accent, plate?, tokens, assets: { hero, logo, background, backgroundFocus?, tile },
    copy }`. `plate` is written only as `'dark'` (absent is the light plate) and `backgroundFocus` ({ x, y } percentages) only with a
    background, so a theme that uses neither is stored exactly as before; `assets.tile` stays reserved and unused. `deriveTheme(primary,
    accent, { plate })` re-derives the tokens at save time; the plate only decides whether the accent ring is drawn (3:1 against the
    plate). Fixed colours (correct, incorrect, the wordmark) are not in the draft at all.
  - **Save order** (`save()`): read the client (someone else saved meanwhile: a confirmation, then "Save mine anyway"), upload each
    newly chosen picture (a picture that fails stops the save before anything changes), write the client once (theme at version + 1,
    `ThemeVersion`, the older `PrimaryColor`/`SecondaryColor` from the theme, and `LogoUrl` if the logo changed), and only then remove the
    pictures it replaced, and only ones whose name is this client's own (`isOwnUpload`). If the write fails, the files just uploaded are
    removed again. **A picture is not uploaded when it is chosen**, so Revert and an abandoned edit leave no file behind and an old file
    is never removed before its replacement is in use. A copy of colours from another client never copies pictures (a file belongs to one
    client). The older logo (`Clients.LogoUrl`, for a client that never had one here) shows as the logo and is not copied into the theme.
  - **Colours**: primary (hex, picker, presets), optional accent, plate. The report (`brandReport`) lists the contrast of every pairing, shows
    "adjusted for readability" with before and after and an Auto-fix that puts the adjusted colour in the field, and warns (never blocks)
    about an accent or a primary within 30 degrees of the wrong-answer red, a very light or dark primary, an accent that fails 3:1 where
    it is used, and a logo whose drawn pixels are mostly very light on the light plate (or very dark on the dark one).
  - **Pictures** (`AssetUploader.svelte`, `CropDialog.svelte`): PNG, JPEG and WebP only, decided by the file's bytes (`inspectFile`), with a
    10 MB input cap; SVG, GIF, animated PNG/WebP, a truncated file and a non-picture are each refused in words. Slots (`lib/brand/asset-specs.js`):
    hero 1200x1200 (300 KB), logo 800x400 (150 KB), background 1536x2048 (350 KB, with a focal point), tile 480x320 (60 KB). A picture
    enlarged more than twice is refused, more than 1x warned. The crop dialog moves and zooms inside a frame locked to the slot's shape
    (pointer, wheel, slider, arrow keys with `+` `-` Home End); the output is drawn at exactly the slot's size, EXIF orientation applied by
    the decoder and everything but pixels dropped by the canvas. `compressToCap` tries WebP first (a browser that answers with a PNG,
    as Safari does, is noticed and not asked again), then PNG, then steps the size down to 75% of the width at the lowest, then
    says what to do. **Safari cannot encode WebP**, so a photographic hero or logo that is over its cap as a PNG is refused there with that
    explanation; flat artwork fits.
  - **The preview** (`BrandPreview.svelte`) is the real participant screens, drawn from the unsaved draft in a same-origin frame of exactly
    the device's size (390x844, 820x1180, 1180x820, 1440x900; scaled down to fit), because the participant page sizes itself from the
    viewport and a shadow root would use the admin window's. The screens are the real `Welcome`, `Agenda`, `ThankYou` and
    `ActivityPager`, each given a `preview` (or `demo`) prop that makes it draw from what it is handed, read nothing, write nothing,
    skip effects and titles, and do nothing when pressed (the root is `inert`). Tailwind's preflight (in a layer, as on the participant
    page), `tokens.css`, `base.css` and Open Sans go into the frame; the three faces the admin page does not use are loaded when Brand
    Studio opens. **The frame is not sandboxed**: WebKit refuses to run the page's own event handlers on elements inside a sandboxed frame
    (the heroes never became "ready"); the only code in it is this page's, on content it built.
  - **After a save, open participant pages keep the old look until reloaded.** A page reads its client and theme when it loads or when
    AppSettings says something else is live (`keyOf`: session, client, activation time); a save changes none of those. `OPEN_PAGES_NOTE`
    says so, and `scripts/test-brand.js` reads `App.svelte` and `experience.svelte.ts` to fail if that stops being true (going live again
    would also send everyone back to Welcome, so Brand Studio does not suggest it).
  - **Unsaved changes**: leaving by tab, Back or Lock asks first (`lib/admin/unsaved.ts`: in memory, no storage), and `beforeunload` covers
    closing and reloading.
  - **The Live display and the exports** read the stored theme when there is one (`masterColours`, through `lib/admin/master-brand.ts`) and the older
    fields otherwise; `legacy-colours.js` is separate from `brand-studio.js`.
  - **`?preview=<clientId>`** (`routes/PreviewRoot.svelte`): that client's Welcome, activities and read-only questions, in its saved look,
    whether or not it is live, marked "Preview", reading the client and its activities and nothing else (no AppSettings, no visit, no
    track, no storage). Brand Studio shows the address, with Copy, Open and a QR code. **It marks no right answer** (Phase 9b, SEC-1: it has no PIN):
    only the PIN-gated Content preview passes `showKey`.
- **Content** (`admin/AdminContent.svelte` with `ContentQuestions`, `ActivityFormDialog`, `CopyActivitiesDialog`;
  rules in `lib/admin/admin-content.js`, no DOM) is the old Activities and Content tabs in one, scoped by a client switcher that opens on
  the live client (a client picked this visit is kept while the live client has not changed). Rules that must keep holding:
  - **Everything on the left is `Sections.ClientId` and `Sections.Order`** (the order field existed; reorder is ▲ ▼ and renumbers
    1, 2, 3... writing only what moved). An activity with no client is shown to nobody and listed nowhere (Phase 10c-2a: the
    Unassigned group, both assign buttons and Setup's assign step are gone; every activity is made for a client). A title is unique within a
    client (copying skips by title).
  - **Request budget on SharePoint**: 4 requests from the PIN (AdminUsers, the write token, one `$batch` of AppSettings, Clients and
    Sections, one of the selected activity's questions and options); selecting an activity or a client is 1; the live switches are one
    read of the activities every 15 s while the tab is shown (none hidden, none while something is being changed). A new read must
    come out of these.
  - **Delete warns with a count**: `answersToQuestions()` (`adminData.ts`) counts recorded answers through `readSessionResponses`,
    over the activity's client's sessions and any session that lists the activity. The confirmation is `window.confirm` (the
    browser tests answer it).
  - **Layout and pictures** (`ContentQuestions.svelte`): Layout applies to single, multiple and true/false; `image-grid` shows an
    address field and a preview on each option, and an option with none is a text tile (the participant pager does that). An address
    is http(s) or a path on this site, at most 255 characters (`imageUrlProblem`). `layout` and `imageUrl` are written only when set
    or to clear a stored one. **Upload** is the same `AssetUploader` (compact) beside the address field with the `tile` spec (480x320,
    3:2, 60 KB): the picture is uploaded when it is chosen (the address field is the draft), stored as `<client slug>-tile-<hash>`,
    and the files this editing session replaced or abandoned are removed after Save or Cancel (`tidy()`); a pasted address is still allowed and is
    never touched. Before it removes a file, `tidy()` asks `picturesStillShown()` (`lib/admin/admin-content.js`) which of them another answer still shows (a duplicate, or a
    copy for another client, shows the same file): the activities and then their answers by question, two requests on SharePoint however many pictures, and never a
    filter on `ImageUrl`, a column with no index. When that cannot be told, no file is removed.
  - **Preview** (`ActivityPreview.svelte`) takes the activity's client and puts its resolved theme on the preview frame
    (custom properties inherit into the shadow root); a client with no stored theme gets the standard look. It reads its callbacks before
    its first `await`: the dialog can close before a write returns, and a prop that reads the screen's selection throws once it is gone.
    `ContentQuestions` likewise keeps the activity id it was opened with (`untrack`), because `section` there follows the selection and
    would send the tail of a slow save to whatever was clicked next.
  - **Dialogs** are real `<dialog>`s opened with `showModal()`; each gives focus back to what opened it, because Svelte removes
    the element and the browser cannot.
- **Guests and QR** (`admin/AdminGuests.svelte`, `PrintSheet.svelte`; data in `adminData.ts` `loadGuestState` and
  `refreshGuestState`) works on the session picked in its Session field, upcoming, live or the latest ended (Prompt 66; it was the live session
  only). Load is 4
  requests on SharePoint; a refresh every 15 s is 1, and 2 or more once a guest has joined (the answers are read to tell Joined
  from Completed). Status is real data: **No code** (no code that has not expired), **Not scanned**, **Joined** (a track exists, or
  the code was used), **Completed** (a settled answer to every question of every live activity: `completedTrackIds`), **Disabled**.
  Paste names: lines and commas separate names, names are cut to 60 letters, repeats and roster names are skipped, and the preview
  says so before anything is saved. The QR address is `qrUrl(token, participantPageUrl())` (the same base as Today's link, the LAN
  address on localhost); `data-qr-url` on each card is what the picture encodes, and a test regenerates the QR from it. **The print
  sheet is a view of the admin page** (hash `#print-guests`, so it survives a reload and works from iPad Safari's Share, Print):
  cards are 61 mm square, 3 by 4, 4 mm apart, 12 to a `.print-page` that has `break-after: page`, which fits inside the 8 mm margins
  of both A4 and US Letter; a card is `break-inside: avoid`. Keep those numbers together if one changes. **Results**
  (`admin/AdminResults.svelte`) is the old Sessions panel without End/Reopen, which are on Today. On SharePoint it reads every session in
  full when it opens, on Refresh and after a restart (5 requests a session since Phase 9b), and keeps only the LIVE session fresh, with the
  Live display's one-request feed every 15 s (`data-session` on each card is the test hook). The local server refreshes everything every 2.5 s.
  **A person's name on this screen is `lib/results/participant-names.js`, the one rule the leader report (PDF and CSV) names people by (Phase 7c):**
  the name on the guest's QR code (the track's `participantName`), else the visit log's name for that visit, else the roster's, else the
  account's sign-in name, else "Unnamed participant N" (never the client's name), and a repeated name as "Name (2)". It used to say
  "Client · Visit 1". The rows are `lib/admin/admin-results.js` `resultRows()` (plain JS; `scripts/test-participant-names.js` holds them equal to the
  report on both adapters). The visit log and the roster are not on a track, so the screen reads them (`readNameSources()`: two lists in ONE
  `$batch`, for up to 20 sessions) only for a session with a track that has no name of its own: **+1 request when Results opens or is
  refreshed, none for a session of guests with QR names**, and, on the live session's timer, one more look for someone who joined in the last two
  minutes and is still unnamed (their sign-in is written a moment after their first screen), twice at most for each person
  (`rowsToLookForAgain`). Status, "joined ... via ...", the QR counts and Restart are as they were.
- **Live display** (`admin/LiveDisplay.svelte`, which holds its state, full screen and the fit and draws through `LiveHead`, `LiveNotices`, `LiveStage`,
  `LiveSections` and `LiveNotReady` since Phase 17, its rules with no DOM in `lib/admin/live-view.js`; the charts in `admin/charts/` since Phase 11a; loading in `lib/admin/live-session.js`, the tally in `lib/results/results-tally.js`,
  both plain JS) is what the participant page's Master screen was, in the admin page: a chart for each question of the session's
  enabled activities, the answer count and the iPad count, the client's colours in its header (`masterColours`, set on the display's own element and
  not on the admin page; since Phase 11a the charts themselves are in Deloitte's colours), **Full screen**, and the CSV, PDF and PowerPoint exports (`adminData.getSessionResults`, which is `readSessionResults`, so `readSessionResponsesChecked`;
  PDF and PowerPoint are loaded by `import()` when first used). Reached from Today's **Live display** button, from each Results card, by
  `#live-display[/<sessionId>]` (no id: the live session, or a picker when none is), and from the old participant address.
  - **Request budget on SharePoint**: opening is 3 requests for the structure (the session; the activities with the client; the
    questions and options) and 1 for the first feed; then ONE request every 12 s (`readLive`: the session, its tracks, every answer,
    its activities) and 3 more every 5 minutes (the structure again), 5.6 a minute in all (budget 6); none while the tab is hidden, one
    when it is shown; a 429 or 503 waits at least `Retry-After`. A change in the activities (one switched off, a question added) is found
    in the feed and re-reads the structure; an edit to a question's words waits for the 5-minute read or Refresh. The tally is
    `lib/results/results-tally.js`, which Results' `readSessionResults` is built on too (`scripts/test-live-display.js` holds both to a tally worked out by hand, on both adapters).
  - **Full screen** covers the window (`position: fixed`, the admin bar and tabs `inert`) and **shows ONE question at a time, sized so the whole
    card is on the screen (Phase 7c)**: a projector has no scroll wheel and the pointer is hidden, and before 7c the 1920x1080 display scrolled
    (the first card's axis labels ran past the bottom). Nothing scrolls now: the card (`ResultCard` `fit`, Phase 11a) takes the height between the
    heading and the controls, the chart takes what the prompt and the count leave and never less than it needs (so a card too tall overflows where the fit can see it),
    and written answers show the comments that fit with "N more written answers are not shown". The type still scales
    with the window (1.2 to 2.4 times, cards and chart text: `--chart-scale`); for a question that cannot fit even so (a very long prompt) it is
    made smaller a step at a time, down to 0.75 (the chart's own text is never drawn below 1), until the card is whole. **Previous and Next and
    the left and right arrow keys** (no modifier) move through the questions and go round at either end; **Auto-advance** (a switch, off by
    default and off again each time full screen is entered) moves to the next every 15 seconds and goes round, starts a fresh 15 seconds after a
    move by hand, and waits while the tab is hidden. None of it reads anything: **the request budget is unchanged** (a test with the clock holds
    six moves to no request, and the SharePoint specs hold the 12-second refresh). The way out and the controls fade together after 3 idle seconds
    (a control reached by the keyboard stays) and the room they take is kept, so the card never moves. The browser's own Fullscreen API is used
    where it is offered and is not needed (the cover alone works, and is all iPad Safari does for an element); Escape, the button, or the
    browser ending its full screen leaves it. Outside full screen the page is the same wall since Prompt 78: one question at a time, with
    Previous, Next and Auto-advance working as in full screen, and as tall as its content needs.
  - A session that no longer exists says so with Try again; a logo that cannot load leaves no empty chip.
- **Leader report and participant CSV (Phase 7b)** (`admin/ReportExports.svelte`: two buttons, **Leader report (PDF)** and **Participant
  answers (CSV)**, under each session card's heading on Results, so for today's session or any past one; the Live display and its
  three exports are as they were). Five plain-JS files with no DOM: `lib/exports/leader-report-data.js` reads, with calls the admin already
  had (the session; one `$batch` of its activities, client, tracks, visit log and roster; the questions and options beside
  `readSessionResponses`: **4 requests on SharePoint, 5 when an answer points outside the session's activities**; nothing was added to
  `dataService.js`); `lib/exports/leader-report.js` counts and makes the CSV; `lib/exports/leader-report-layout.js` (with its frame and four section
  parts, `leader-report-frame.js`, `-glance.js`, `-activities.js`, `-people.js`, `-counting.js`) places everything on A4 pages as rectangles, lines and single lines of text, in millimetres; `lib/exports/leader-report-pdf.js` draws them with jsPDF; `lib/exports/report-fonts.js`
  unpacks the fonts and measures text. The report is made on demand in the page and stored nowhere. Rules that must keep holding:
  - **The counting rules are `COUNTING_RULES` in `leader-report.js`, printed in the report's "About this report" box, which since Phase 7c is the
    last section, "How the numbers are counted"; each has a test and a mutation.** Participants are every visit (track) in the order it joined,
    a repeated name as "Name (2)". The naming rule is `lib/results/participant-names.js` (shared with Admin → Results; the mutation script patches it
    there). A name is what was recorded
    (the guest's QR name on the track, else the roster's, else the sign-in name UserVisitLogs holds for that visit or that account), or
    "Unnamed participant N": never the client's name, never an id, and a guest's visit never takes the iPad account's name. Scores use
    `firstAnswer` only: right first time over the graded questions the person ANSWERED, with "7 of 15 answered" beside it; the average is
    over the people with at least one graded answer. Right or wrong is judged by the option marked correct NOW (an answer whose option
    was removed falls back to what was recorded then, and a key that was changed afterwards is said under the question). Finished = a
    final answer to every question of every activity that is switched on (`isRecordSettled`, the rule behind Guests' "Completed"). A
    restart removed the earlier answers from storage (`restartParticipantTrack`), so only what came after it exists; the person's block
    says when. An activity that is switched off but holds answers is shown, marked, and not needed to finish; one with none is left out.
    Answers to a question in none of the session's activities go under "Questions no longer in the activity" and into no score or total
    (a deleted question's choice is only an id, and an id is never printed). Hardest and easiest compare switched-on activities only; a tie
    goes to the question with more answers, then the earlier one.
  - **How each kind of answer is stored** is written at the top of `leader-report.js` (single-select and true-false: option ids, graded
    when an option is correct; multi-select: an array; confidence: an option whose `value` is its place on the scale; ranking: every
    option id, best first; open text: the words).
  - **Fonts.** A PDF embeds TrueType, and nothing in a browser turns the page's own WOFF2 back into it, so the report carries Open Sans
    Regular and Bold of its own (`scripts/build-report-fonts.py`: Basic Latin, Latin-1 Supplement, Latin Extended-A, common punctuation
    and U+FFFD; no hinting, kerning or layout tables; the two faces deflated as ONE stream and written as base64, 26.1 kB of the gzipped
    page, inflated with `DecompressionStream` only when a report is made). jsPDF subsets them again into each file. A character the faces
    lack (an emoji, another script) is printed as ONE U+FFFD, the notes on the last page then say so, and the CSV keeps it. The layout measures text from
    the same bytes (`readFace`; a test holds it equal to jsPDF's own widths), which is what lets a node test check every line against its box.
  - **Drawn, not rendered.** Rectangles, lines, text, the client's logo as a picture, and two things that are paths: the tick and cross
    beside an answer, and the Deloitte wordmark, whose shapes are read from the mounted `DeloitteWordmark` component (the white letters
    drawn black for a white page, the dot green). Never `doc.html()`, `addSvgAsImage` or html2canvas (the admin build stubs them; a test
    fails), and never a logo file: the report draws the wordmark itself (the folder of logo files was removed from the repository in `c555fef`). The client's colour is an accent only (the title band, the completion bars, rules; since Phase 11b a question's bars are the Results palette's, see "Rules from Phase 11b"):
    `printColours()` darkens it until it has 3:1 on white and puts white or near-black words on it at 4.5:1. Right and wrong are a mark
    and words, never colour alone, so the page prints in greyscale. A logo drawn for the dark plate keeps a dark plate; a client with no
    logo has its name in type and nothing drawn in a logo's place.
  - **The order of the pages (Phase 7c): the answer comes first.** Page 1 is the client's logo and the Deloitte wordmark, the title band, then
    **Summary**: the three tiles, completion by activity, and the hardest and easiest question; then one line, "Made on ... from the answers
    saved for this session. How the numbers are counted is on the last page." If the hardest and easiest (with that line, which is never alone
    on a page) do not fit page 1, they are the top of page 2; the tiles and completion stay on page 1. Then Results by activity, What
    participants said, Participants, Questions no longer in the activity (only when there are any), and last **How the numbers are counted**:
    the "About this report" box with the "Session: ..." line (which says whether the session had ended), every counting rule exactly as
    worded, and the notes (restarts, a switched-off activity, answers with no participant, a character the font lacks). Do not move the
    summary back below the rules: a leader reads the answer first.
  - **Layout.** Rows flow down the page; a block stays whole when it fits a page and otherwise breaks between rows. A comment is one row
    a line, so it carries on overleaf and is never cut: `fit()`, which ends a line with an ellipsis, is for headings and labels and never
    for a comment or an answer. A person's block is not split unless it is longer than a page. Every page has "Confidential – internal",
    the client's name and "Page N of M". The page is A4 (`PAGE` in the layout file).
  - **Progress and Cancel.** The writer says which page it is about to draw (`onProgress`), draws it, and waits on a timer before the
    next, so the line "Preparing page 12 of 40" is painted and Cancel is heard; `signal` stops it and nothing is saved. 60 people and 15
    questions is 38 pages in about 0.3 s in a browser (0.12 s in node).
  - **The CSV** is UTF-8 with a byte-order mark and CRLF line ends: one row for each participant and question (an unanswered one has no
    answer and 0 attempts, so someone who answered nothing is still in the file), then the answers to questions no longer in an activity.
    A cell that starts with `=`, `+`, `-` or `@` (or a tab or carriage return) gets an apostrophe. "Answered at" is the local time of the
    browser that made the file, as `YYYY-MM-DD HH:MM:SS`.
  - **The admin page's budget is 700,000 B (Phase 7c; it was 600,000 B).** It is 600,863 B gzip, raw 1,660,507 (554,299 B before Phase 7b: the two faces are
    26.1 kB and the report's code about 18 kB). Phase 7b left it 1,114 B under 600,000 B, which is inside the noise of measuring gzip (the same
    file is about 599.6 kB with the system gzip and about 601.6 kB with another machine's zlib, so the budget could fail on a teammate's
    machine with no code change); it is a facilitator's page that loads once a session, the participant page (about 153.5 kB against its
    400 kB target) is the one that matters, and Phase 8 needs room for accessibility fixes. Nothing was dropped to make the room: PowerPoint,
    both faces and the jsPDF stubs are as they were, and size is measured as it always was. `npm run test:bundle` prints each page's size and
    its headroom. Past 700,000 B, make room first (MIGRATION-PLAN.md, "Phase 7b", has what each way is worth); do not raise it again to fit.
    (The site owner raised it once more, to 710,000 B, for Prompt 34, when the page stood at 698,147 B, again, to 720,000 B, for Prompt 38, when
    it stood at 714,365 B, and to 730,000 B for Prompt 47, when it stood at 722,668 B: `BUDGET.admin` in `scripts/bundle-budget.js`.)
  - **Tailwind reads every file under `migration/` for class names, comments included.** The words `table`, `absolute` and `invisible`
    in the new files each added a utility rule to BOTH pages (22 bytes on the participant page) until they were reworded. After adding
    a file there, check that the participant page is still the size it was (`npm run test:bundle` prints it).
- **Brand Studio's preview** is a frame, not a shadow root (see Brand Studio above); the Content activity preview below is unchanged.
- **Admin preview** mounts the same pager (`routes/Quiz.svelte` with `preview`) inside a shadow root,
  where the page's stylesheets do not reach, so component CSS is injected (`compilerOptions.css:
  'injected'` in `migration/svelte.config.js`) and `ActivityPreview.svelte` supplies the tokens (the client's own, see Content).
  The preview must stay read-only: no `recordAnswer`, no `flushActivity`, no navigation.
- **Unsupported browsers (Phase 8).** All three pages carry a plain notice, "This page needs a recent browser. Please open it in the latest Safari, Chrome, Edge or
  Firefox.", with the app name and the Deloitte wordmark as text. It is `src/unsupported/page.html` and `support-check.js` (a classic ES5 script: it must run
  in a browser too old for the app), put in by `vite-plugin-unsupported.ts` at `%UNSUPPORTED_PAGE%` in each HTML shell. It is shown (1) by `<script nomodule>`
  in a browser with no module scripts, (2) by the feature test (`AbortSignal.timeout`, `structuredClone`, `Array.at`, `<dialog>`, `CSS.registerProperty`, `color-mix()`:
  the newest things the app really uses, each of which implies the older ones in every engine, not a version number), after which `lib/settings/support.ts`, the FIRST
  import of every entry, throws so that nothing of the app runs over it, (3) by any script `error` before `mounted()` is called after `mount()` (a module
  that cannot be parsed, or that throws at the top), and (4) by a `<noscript>` rule. It is shown with `style.display`, never the `hidden` attribute (Tailwind's
  layered `[hidden]{display:none!important}` beats an unlayered rule), its heading is `role="heading"` and not an `<h1>` (a page-wide `h1` selector in a
  test would find it first), and **it may add at most 2,048 B gzip to the participant page** (`PHASE_8` in `scripts/bundle-budget.js`; it added 1,064 B). Keep
  words like `hidden` and `table` out of files under `migration/` (Tailwind reads them).
- **Accessibility rules that must keep holding (Phase 8).**
  - **The focus ring is a band of dark on each side of the green** (`base.css`, `admin.css`): `outline: 3px solid var(--focus); outline-offset: 3px;
    box-shadow: 0 0 0 3px <dark>, 0 0 0 9px <dark>`. The old 2px halo with a 1px gap left the ring touching the page (2.8:1 on the lighter part of a client's
    gradient, 2.3:1 on the admin's white). `contrast.spec.ts` measures it (3:1 on both sides; it is about 9:1 now). Do not put a gap back.
  - **Every change of screen moves focus to the new heading** through `focusHeading()`: Welcome, the hub, each question, the completion screen, the finale,
    "not live", and in the admin the screen after Unlock (the first panel heading) and the PIN screen after Lock. A wrong PIN puts focus back in the field.
  - **No `aria-describedby` may name an element that is not there** (the error line of a field exists only after a failed submit: set the attribute then).
  - **A `<select>` in the admin is drawn by us** (`appearance: none`, a chevron, 44 px): WebKit draws it natively at 27 px whatever `min-height` says.
  - **Text must reflow** (`reflow.spec.ts`): the answer pill's verdict and the activity pill's dot or lock go under the words when the line is short, the
    participant header wraps (greeting and sound switch on a second row) instead of cutting the greeting, the admin bar and PIN card count their own padding.
    A 200% text size at 390 and 820 px and 320 px at 100% are the tested sizes (320 px at 200% is stricter than WCAG asks and only has to not overflow).
  - **A sticky bar must not cover the focused control**: the admin tab row is sticky, so `html { scroll-padding-top: 5.5rem }`; it scrolls sideways, so its padding
    is the ring's room.
  - **A device turned over keeps what was in view** (`lib/participant/keep-in-view.ts`, used by the pager): if the chosen answer (or what has focus) was on the screen it
    is put back after the resize.
  - **A spoken answer does not end in two full stops** (`gradedAnnouncement`).
  - A contrast swatch in Brand Studio is a picture (a bar of the words' colour on the background colour), never text in a failing pair.
- **Styleguide**: `#/styleguide` exists only under `npm run dev:svelte` (it is behind
  `import.meta.env.DEV` and absent from builds; a test checks). Add each new component and
  state there.
- **Fonts**: `styles/fonts-participant-extra.css` is the three faces (Light, ExtraBold, ExtraBold Italic) that the admin page does not
  use, imported only by Brand Studio's preview frame (the admin page's own three stay as they are). Open Sans is inlined from `src/assets/fonts/*.woff2`. Regenerate with
  `python3 scripts/build-fonts.py` (needs `pip install fonttools brotli`) only when the source
  TTFs or glyph ranges change.
- **Kiosk lock-down** (no pinch zoom, long-press menu, text selection) comes from
  `src/lib/common/kiosk.ts` and applies only in an installed web app or with `?kiosk=1`. (The legacy pages' always-on
  script left in Phase 10c-1; a test fails if it comes back.)
- **Line endings**: the working tree may be CRLF (Windows checkout) while git stores LF. When
  inspecting or staging, use `git -c core.autocrlf=input diff` / `add`, or every line looks changed.

## Rules from the Phase 9a review (keep them holding)

- **"Click here to begin" is `beginVisit(visitId, ...)`, never `joinSession()`** (the legacy pages' own, removed in Phase 10c-2a): the id comes from `lib/participant/visit-id.js`
  (kept for that session until the visit is known to have begun, then forgotten), so a press whose reply was lost finds the visit it made and a later
  "Start a new visit" is a new one; the write that moves the session to in-progress is tried, not required. A test fails if anything
  names `joinSession` again.
- **The device that gets a QR code removes the tracks an earlier, cut-off try of that code left** (`openQrScan`: the `earlier` read rides in the scan's one
  batch and is never required). A scan is still 8 requests (9 for a session's first device); 14 where the site cannot batch, 13 with `batch: false`.
- **An answer to a question that is not graded goes through `ungradedRecord()`** (`lib/participant/pager-logic.js`): a wrong first try whose question then lost its
  answer key is settled by it, instead of staying open for ever.
- **Every look that reaches the server resumes saving** (`resumePendingSaves()` in `App.svelte`'s `checkServer`): the answer store has no timer of its own.
- **An expired sign-in is not a lost connection** (`lib/participant/sign-in.js`): `participant.signedOut` shows its own banner with Reload; a failed load says why in
  words (`loadFailure()` in `participantData.ts`) and "Try again" retries in place, never `location.reload()`. The hub still must not import `dataService`.
- **A page never falls back to the local server because of where it was opened** (FH-3; replaced in Phase 10b). Phase 9a's fix was a message ("This page
  is not set up for ..."); the cause is gone now: a page is not built for one address. `lib/settings/address-check.js` is only `isLocalAddress()` (plain http, or this
  computer, is the local server; every other https address is SharePoint), and a SharePoint page that cannot tell which lists are its own stops before either
  app is mounted (`lib/settings/start.ts`). `scripts/test-review-9a.js` and `review-9a.spec.ts` hold that.
- **Ranking points are counted among the options a question has now.** The Svelte admin reads results through `adminData.getSessionResults`, which since Phase 9b
  is `readSessionResults` (`lib/results/session-results.js`: `buildResults`, which scores among the options that exist; `rescoreRanked` is gone);
  (`dataService.getSessionResults`, the legacy pages' own, left in Phase 10c-2a.)
- **Results' "completed" is a final answer to every question** (`isRecordSettled`), as the participant's hub, Guests and the report have it.
- **A CSV cell cannot start a formula**: at its start after white space, and after a `;` or a tab inside it (`csvCell` in `leader-report.js` and
  `admin-content.js`; `migration/src/lib/exports/resultsExport.js` was the legacy app's too and has only the first-character guard).
- **A tile picture is removed only when no other answer shows it** (`ContentQuestions.tidy` asks `picturesStillShown()` first: see Content), and a tile whose picture fails shows
  its answer in words (`LogoTile`: done on the elements, because that component has a prop called `state` and so cannot hold a `$state` rune).
- **A `Retry-After` is obeyed for 15 minutes at most** (`POLL.maxRetryAfterMs`).
- **The participant page may grow by 2,048 B gzip over where Phase 8 left it** (`PHASE_9A` in `scripts/bundle-budget.js`; it is 156,606 B, +1,212). All of
  the whole data layer (`dataService.js` and its parts) is in that page, so every byte added to it counts there.
- **A `\uXXXX` escape typed into a tool call arrives as the character itself**, in a heredoc as well as in a written file: build such characters with
  `String.fromCharCode` (JS) or `chr()` (a Python patch file), and check new files for invisible characters.
- The leader report's mutation list has 30 entries (`npm run test:report:mutations`).

## Rules from Phase 9b (the decided fixes; keep them holding)

- `npm run test:9b` runs `scripts/test-review-9b.js` (also part of `npm test`): the source guards and plain rules of this phase. The browser side is
  `scripts/migration-tests/review-9b.spec.ts` (damaged items, Remove a visit, sample content) and `review-9b-setup.spec.ts` (Check Lists, by eye).
  Everything of this phase ran against the local server and the mocked SharePoint REST; none of it has met the real tenant or an iPad.
- **A damaged answer item never stops a session's results (DI-6).** The Svelte admin reads answers through `dataService.readSessionResponsesChecked` and
  `readLiveFeed(..., { tolerant: true })`, which return `unreadable: [{ id, reason }]` and leave that item out; `lib/results/unreadable.js` words it
  (`unreadableNotice`), once, for Results, the Live display and the leader report (`records.unreadable` -> `report.unreadable`, `meta.unreadableNotice`, bold on the cover).
  `readSessionResponses` and the participant's own reads still throw as they did; the participant's own item says `code: 'responses-unreadable'`
  in words. The oracle (`scripts/oracle-results.js`) damages items at random and compares the lists and the counts with its own rules. Somebody whose answers
  could not be read is not counted as "answered nothing" (the cover tile) and has no Restart.
- **Removing a visit (DI-9) is `dataService.removeEmptyVisit` and nothing else** (never `deleteClientTrack`, which also unlinks the QR code): it re-reads the visit's own
  item, refuses on an answer, an ended session or an unreadable item, deletes the Tracks item and then an empty Responses item, and never touches a
  QR code or the roster. A participant page that holds a removed visit says `visitGoneNotice` (`lib/participant/visit-notice.js`): staff start again, a guest asks the facilitator.
- **Answers are never marked at `?preview=` (SEC-1).** `showKey` is off by default in `ActivityPager`, `QuestionOptions` and `Quiz`; `ActivityPreview.svelte` alone turns it on
  (`scripts/test-review-9b.js` reads the source for it). Brand Studio's device preview draws `lib/brand/brand-sample.js`, never the client's answers.
- **Staff mode says its rule (DI-1):** `STAFF_MODE_WARNING` in `lib/admin/admin-today.js`, beside "How people are identified" and as the readiness row `staff-signin`
  (a warning: it never blocks Go live). `boot.js` and how a staff device finds its earlier visit are unchanged.
- **Sample content (SAM-1, SAM-2).** `lib/brand/retired-logos.js`: the drawn Kroger address counts as no logo wherever a logo is read (`withoutRetiredLogo` in `client-theme.js`,
  `brand-studio.js`, `admin-today.js`, `master-brand.ts`, `live-view.js` (the Live display), `AdminClients`); the file itself left with the legacy app in Phase 10c-1, and so did the three modules
  that inlined pictures from `public/assets/images` into the pages (`test:bundle` fails if the stand-in is in a built page, and a test fails if a module globs `public/assets` again). `lib/admin/sample-notice.js`: a client is a sample
  when `theme.sample` exists or its id and `createdAt` are the seeds' (`SAMPLE_ORIGINS`); `Mark as confirmed` (`adminData.confirmSampleClient`, on Activities only: since Prompt 55 the Clients list shows no sample notice) writes `theme.sample.confirmedBy`
  and `confirmedAt` into `Clients.ThemeJson` after re-reading the client (no new column, no version bump), and **`buildClientTheme` carries `sample` over, so every writer that
  rebuilds a theme must pass it** (`reviseClientTheme` and Brand Studio's `changesForSave` do). The leader report's cover says "Sample content, not yet confirmed with the client." until then.
- **Check Lists (DEP-1), since Phase 10c-2b strict.** Phase 9b listed apart, "Please check by eye", what the strict check did not compare; since schema v2
  Setup's check (`schemaSpecs` in `lib/setup/setup-checks.js`, from `pms-schema-meta.js`, handed to `checkSharePointSchema({ specs })`) compares every column's type,
  index, uniqueness, required and date format, and there is nothing left to check by eye (see "Rules from Phase 10c-2b").
- **No request address grows with the content (G).** Everything that reads many ids does it in groups of 20 (`lib/data/read-groups.js`, `readActivityContent`, `getSectionQuestions`
  for more than 20 questions, `readLiveFeed`'s activities): at most 1,500 characters at 15 or 60 questions of four options without its `$select`, and 1,700 with it (Phase 10h), on both adapters
  (`scripts/test-live-display.js`). (The legacy `dataService.getSessionResults`, which still made the long address, left in Phase 10c-2a.) A new read by SESSION id is 15 to a read (`clientUsage`): a
  session id is up to 51 characters, longer than the ids 20 was sized for. Setup's Run self-test adds two read-only probes
  (`PROBE_YESNO`, `PROBE_LENGTH` in `lib/setup/setup-checks.js`, run through `probeSharePointRead`); they only report and are not run on the local server. Since Phase 10c-2a
  nothing depends on what the Yes/No probe finds: the app does not filter on a Yes/No column.
- **The participant page may grow by 1,500 B gzip over where Phase 9a left it** (`PHASE_9B` in `scripts/bundle-budget.js`; 156,606 B before). Since the page carries all of
  `dataService.js`, anything only the Setup page needs lives in a Setup-only module (`lib/setup/setup-checks.js`) and `dataService.js` keeps a small primitive.

## Rules from Phase 10b (deployment settings and the list namespace; keep them holding)

Everything of this phase ran against the local server and a mocked SharePoint REST that holds two sets of lists. None of it has met the real tenant or a
real device: whether a document library serves the settings file to a page, what it answers for a missing one, and whether `web/GetList` behaves as the
mock does are QA-TESTING.md items 88 to 96 (the first of these was answered on the real site on 14 Oct 2026: it would not serve the file as `pms-config.json`,
which is why the file has been `pms-config.txt` since Phase 10g; see "Rules from Phase 10g"). The failure this phase exists to prevent is silent: a page that
reads another copy's lists and works.

- **One set of built pages goes anywhere.** A Svelte page finds its settings as it starts (`lib/settings/start.ts`, the SECOND import of every entry, straight after
  the browser check): on an `https` address that is not this computer it reads `pms-config.txt` from its own folder (`lib/settings/settings-file.js`: once per
  load, `cache: 'no-store'`, 8 seconds, never kept in browser storage), resolves (`lib/settings/deploy-settings.js`), calls `configure({ sharePoint })` and only then
  mounts. For each setting the file wins, then the values built into the page (`PMS_` variables), then, for the site alone, the page's own address. There is
  no default list prefix. `public/config.js` was the legacy pages' and left with them in Phase 10c-1 (a test fails if a Svelte file imports it or reads its globals).
- **A missing file is an answer; a failed read is not.** HTTP 404 means "no file" and the built-in values are next. No connection, a time-out, any other
  status, a web page in the file's place and text that is not JSON all STOP the page (`PMS-CFG-002`): never fall through on an error, that is how a page ends
  up on the wrong lists. A key that is not a setting is refused by name, and so are two lists that would end under one title.
- **Three files, on purpose.** `lib/settings/deploy-settings.js` is in every page and only DECIDES (each rule answers yes or no; a problem is a code and a place:
  `{ id: 'PMS-CFG-002', kind: 'invalid', at: 'lists.qrtokens' }`). `lib/settings/deploy-problems.js` (the four problems in six parts each, kept together for
  Phase 10d) and `lib/settings/deploy-rules.js` (which rule was broken, in words; the build checks `PMS_` values with it) are loaded by **Setup alone**: the
  participant page could not carry the wording inside its allowance. `scripts/test-deploy-settings.js` puts every case to both and fails where they
  disagree or name different places; add a rule to both, with a row.
- **The stop screen** of the participant and admin pages is a few plain elements made by `lib/settings/start.ts` ("This page cannot start", the code, **Try again**,
  which reloads), in the page's own colours and its own button class (`.button` on the participant page, `.btn` on the admin's: the older stylesheet the
  participant page loads, `migration/src/styles/legacy/app.css`, gives `.btn` a focus ring that is not the green one). Setup opens anyway, says the problem in full, and switches every action off.
- **`dataService.requireConfiguration()`** (opt-in; the three Svelte entries call it before anything else): until `configure()` is called, anything that
  would send a request, and `isSharePointMode()`, throws `PMS-CFG-003` and sends nothing. A test that configures the service itself never calls it. A new module that asks for data
  as it is imported will meet it in the tests, which is the point.
- **A list's title comes from one function.** In the data layer (`lib/data/core.js`, on `encoding.js`'s `spTitleIn`), `spTitle(list)` is `settings.lists?.[key] ?? (settings.listPrefix ?? '') + <usual title>`;
  every address (`spListPath`) and every message uses it, and the picture library defaults to `<prefix>PMSClientImages` (`spLibraryIn`; `<prefix>ClientLogos` until Phase 10c-2b). Never spell a list
  title in a message or build `getbytitle(` anywhere else (a test counts them). Settings with no prefix give the usual titles, so the requests
  are character for character what they were before Phase 10b: `scripts/request-baseline/` holds them, and **a baseline is never regenerated to make a comparison pass**.
  `getbytitle` is kept; asking by address (`web/GetList`) waits for what a real site reports (Setup's rows).
- **The fake holds two sets of lists** (`scripts/sharepoint-fake.js`): the plain ones and the prefixed ones, whichever is the test's own (`createSharePointFake({
  prefix: 'PMS3' })`; `fake.settings` is what to configure the data layer with). A request to the other set is ANSWERED, as a second copy's lists would
  answer, and recorded (`fake.strays`, `STRAYS`). Every mocked suite ends with "no request of this suite reached a list that is not its own" and is run a
  second time on `PMS3` lists by `scripts/test-list-namespace.js`. Keep that last test in a new mocked suite: with one list made to forget its prefix, the
  Today and Live display suites failed nothing else. `plainTitles()` takes the prefix off what the app said, for an assertion written with plain titles.
- **Build values are one bundler constant** (`__PMS_BUILT__`, `migration/vite-plugin-built-settings.ts`, read only by `lib/settings/built-settings.ts`), validated with
  the rules a page applies. A blank `PMS_LIST_PREFIX` builds nothing in; the empty prefix, on purpose, is two quotation marks (`PMS_LIST_PREFIX='""'`). What is
  built in is a fallback: a settings file still wins, setting by setting. `__PMS_BUILD__` is the build's name (`pms-<commit>`), which only Setup reads.
- **Setup's panel, list rows and probe are Setup's own modules** (`lib/setup/setup-deployment.js`, `src/setup/`): `scripts/test-bundle-budget.js` fails if they, or
  the wording, are in the participant or admin page. "This copy of the app" is made from the resolver's own answer and the data layer's own titles
  (`sharePointListTitles`), so it cannot disagree with what the page does. "Where the lists are" only reads (fourteen GETs since Phase 10c-2a, fifteen before, through `probeSharePointRead(null,
  address)`), and is not shown on the local server. The label of a copy is in the admin bar and nowhere else.
- **The participant page may grow by 1,500 B gzip over where Phase 9b left it** (`PHASE_10B` in `scripts/bundle-budget.js`; 157,359 B before). It ended
  52 B inside that. Phase 10c-1 then made the page 1,347 B smaller and set the next phase's starting point (`PHASE_10C1`, below); anything added to
  `dataService.js`, `lib/settings/start.ts`, `lib/settings/deploy-settings.js` or `lib/settings/settings-file.js` is still paid for by every participant.
- (Until Phase 10c-1 the last rule here was about the legacy pages, which bundled `migration/src/lib/data/dataService.js`. They left the branch; see the next section.)

## Rules from Phase 10c-1 (the clean break; keep them holding)

Everything of this phase ran against the local server and the mocked SharePoint REST. Nothing has met the real tenant or a real device, and the new
site has not been touched. The full account is `CLEAN-BREAK-10C1.md` (in git history at `7347c72`).

- **One app.** No legacy page, screen, build or legacy-only test is on the branch. They are in the local tag `legacy-final` (`2ad1520`), which is never
  moved and never pushed. Do not bring a legacy file back; a test asserts that `public/js/kiosk.js`, `public/config.js` and the Kroger stand-in are gone.
- **It changed no behaviour of the pages.** No list title, column or request of a page changed: the request baselines are the proof, and the only entries
  that moved are those of tests that were removed or (the assign tests) pointed at the new modules, each listed in the report.
- **A baseline follows a removed or changed test only through `--amend`** (see `npm run test:baseline` above): tests first, in a commit that touches no
  code, then the code, in a commit where every baseline is identical.
- **`dataService.js`**: the export list is pinned (115 then; 104 since Phase 10c-2a, which took out the seven exports no page called: see "The shared code left in `public/`").
- **The participant page starts the next phase at 157,460 B gzip** (`PHASE_10C1` in `scripts/bundle-budget.js`: 158,807 B before, no allowance, 1,347 B
  smaller after). The next phase's allowance is counted from the smaller page. (Phase 10c-2a ended at 155,669 B: `PHASE_10C2A`.)
- **No page takes a picture from the repository.** The modules that inlined `public/assets/images/**` into the pages are gone: on a clean checkout they
  embedded nothing, and on a machine with a local upload they would have put that upload inside a release page. A client's pictures are uploaded (Brand Studio).
  (Phase 10f: the one exception is the Setup page, which carries the six sample pictures from `migration/src/assets/sample-pictures/`, each imported by its name, never
  a glob, and never from `public/`; the participant and admin pages carry none, and `npm run test:bundle` holds that.)
- **Found, and still left:** the local admin's participant link points at the local server's port, where no page is served any more
  (`lib/admin/admin-links.ts`). (The other thing found here, the self-test's sentence that named `public/config.js`, was corrected in Phase 10c-2a.)

## Rules from Phase 10c-2a (what the new project no longer has; keep them holding)

Everything of this phase ran against the local server and the mocked SharePoint REST. Nothing has met the real tenant or a real device. The full account
is `DROPS-10C2A.md` (in git history at `7347c72`); every request-baseline entry that moved, with its test, is
`DROPS-10C2A-BASELINES.md` (in git history at `7347c72`). (Its list titles and column names were the old ones; Phase 10c-2b gave them the PMS names.)

- **Twelve lists.** `ThemeConfig` is gone from the data layer, the mocked SharePoint, the local server (`theme.json`, its routes) and Setup. The Live display's
  brand (`migration/src/lib/brand/branding.js` `loadBrand`) is the client it is given, else the client of the session it is given, else `DEFAULT_BRAND`. A seed file that still
  has `theme` is accepted and that key is not read.
- **A session has no answer item of its own.** Nothing reads, writes or clears the item whose `AppId` is a session's id. A restart is
  `restartParticipantTrack` alone: it clears the participant's own item, checks the visit and stamps it (it used to create an empty item for the session on
  SharePoint). The oracle (`scripts/oracle-results.js`) no longer makes such an item; its generator still makes the draws that chose it, so every seed is the
  session it always was. Do not "tidy" those draws away: the seeds would all change.
- **The live client is the one AppSettings names** (`ActiveClientId`), never the one found through the live session. With no client named nothing is live
  (`client-missing`), in the participant's read, a scan, Today, Clients, Content and Guests. A test or a mock that makes a session live sets both, as Go live
  does (`scripts/migration-tests/fixtures.ts` was shaped like older data until this phase, and the participant specs relied on the fallback without saying so).
- **An activity belongs to a client.** One with no client is shown to nobody, costs no read, and no screen lists or assigns it. Copy from another client and
  Duplicate are how an activity reaches another client. `duplicateActivity` still refuses an activity with no client.
- **No request filters on a Yes/No column or on a picture's address.** The five calls that retire a session's unscanned codes (`setVisitorEnabled`,
  `setSessionParticipationMode`, `endSession`, `activateClient`, `activateSession`) read the codes by `SessionId` (and `VisitorId` for one guest) and use
  `unscanned()` in `dataService.js`; a code with no stored `used` counts as unscanned, as `qrTokenStatus` has it. Which pictures are still shown is
  `picturesStillShown()`. Tests fail on `Used eq` in any request of those five and on `where: { imageUrl` anywhere under `migration/src`.
- **Codes and visits are read by session, never as whole lists.** The one exception is Results (`AdminResults.refreshNow`, `listQrTokens()`): that screen shows a
  card for every session with its code counts, so it needs every session's rows, and it changes when the screen does. No page calls `listClientTracks()`
  without a session id.
- **The participant page may not grow**: 155,669 B gzip when this phase ended (`PHASE_10C2A` in `scripts/bundle-budget.js`: 157,460 B before, no allowance,
  1,791 B smaller after). The export list is 104.
- **A failing test first, never a red commit.** For a change of behaviour the test is written and run red (the output is kept), and the test and its fix are
  committed together. To see a new plain function fail for the right reason, give the test a stand-in that does it the old way, run it, and take the stand-in out.
- **Never `git add -A` here.** The untracked brand, Unity and `.claude/` files under `public/assets` and elsewhere must stay untracked: use `git add -u` and name
  new files.
- **Left open:** `deleteClientTrack` (exported, no page calls it); the seeded local session `s-kroger-kickoff` has six visits and no answers since the older-shape
  seed file went; Results' whole-list read of the codes; `readNameSources` reads 20 sessions to a read, which is over 1,500 characters with the longest session
  ids; the local admin's participant link (from Phase 10c-1).

## Rules from Phase 10c-2b (one schema file, the PMS list names, schema v2; keep them holding)

Everything of this phase ran against the local server and the mocked SharePoint REST. Nothing has met the real tenant or a real device. The full account is
`SCHEMA-10C2B.md` (in git history at `7347c72`); the reference to every list and column is [SHAREPOINT-LISTS.md](../SHAREPOINT-LISTS.md).

- **The schema file is the one place a list or a column is named.** `migration/src/lib/schema/pms-schema.js` (`LISTS`, `ID`, `LIBRARY`, `VERSION`; every page carries it,
  so keep it small) says each list's title before any prefix and, for each field of a record, its column, its kind (text, `number`, `yesno`, `date`,
  `array`, `object`) and `indexed` where the data layer filters on it. `migration/src/lib/schema/pms-schema-meta.js` (`META`, `columnsOf`, `LIBRARY_META`, `LOCAL_FILE`) says
  everything else: SharePoint type, unique, required, allowed words, longest value, default, date format, purpose, who reads and writes it, personal data,
  each list's purpose and growth. Only Setup, the tests and the generators import META, and `npm run test:bundle` fails if its words are in the participant
  or the admin page. The data layer, Setup's check (`schemaSpecs`), the mock (`scripts/sharepoint-fake.js`), the stub of `test-sharepoint.js`, the local
  server (`LIST_FILES`) and `scripts/validate-data.js` are built on it; `scripts/test-schema.js` fails if a hand-kept table comes back or a reader spells a title.
- **To add or change a column:** one entry in `pms-schema.js` and its description in `pms-schema-meta.js` (same list, same order: `test-schema.js` holds the
  two together), the code that uses the field, then `npm run build:lists-reference` (SHAREPOINT-LISTS.md is generated; `scripts/test-lists-reference.js`
  fails when it is stale) and `npm run test:schema`. A list: a new key in both files, its functions, a `server/data/<key>.json`. An index is said once, in
  `pms-schema.js` (`indexed`); META derives it. Raise `VERSION` when an older build cannot work with the change. **No column may be named like a SharePoint list-item property**
  (or a column SharePoint puts on every list): the schema test lists them (`LIST_ITEM_PROPERTIES`, `BUILT_IN_COLUMNS` in `scripts/test-schema.js`) and fails on one (Phase 10i).
- **The lists are `PMS` and a meaningful name** (`PMSClients`, `PMSClientSessions`, `PMSActivities`, `PMSActivityQuestions`, `PMSAnswerOptions`,
  `PMSParticipants`, `PMSParticipantAnswers`, `PMSGuestQRCodes`, `PMSGuestList`, `PMSVisitLog`, `PMSAdminUsers`, `PMSAppSettings`; the library
  `PMSClientImages`). The keys (`clients`, `sections`...) did not change. The prefix still goes in front (`"listPrefix": "Test"` gives `TestPMSClients`), and a
  page must be told its prefix (`""` on purpose).
- **Schema v2:** every column must exist (no optional columns; a list that lacks one is refused before anything is written); an order is `SortOrder`
  (SharePoint keeps `Order`); the eight columns of chosen words are single-line text, their words in META; an index on exactly the columns a request filters
  on (11 besides AppId), and `scripts/test-schema.js` holds that against every recorded request while the mock refuses, and records in `UNINDEXED`, a read on a
  column with no index (Setup's `$select=Id` probes aside); AppId required, indexed and unique, no other column required; every date column shown as
  Date & Time; Yes/No columns default to No. Setup's check reads META alone and is strict; Today's check is strict by kind and index, without the words.
- **The lists' version.** `SchemaVersion` (Number) on the PMSAppSettings item `default`, this build `VERSION` 2: read on the reads of that item that already
  happen (`getAppSettings`, `readLists`, `readParticipantWatch`; `listAdminUsers` for a site with no lists), never written (Setup writes it, 10c-3; no item
  is made by hand). A missing item, list or version is PMS-LST-010, lower 011, higher 012: the data layer tells the page (`configure({ onStop })`) and
  throws the code; `lib/settings/start.ts` puts up the stop screen on the participant and admin pages; Setup opens and says the case (`readListsVersion`, the words in
  `lib/settings/deploy-problems.js`). It costs the participant page no request, the admin none, Setup one GET as it opens. Go live reads AppSettings first.
- **Tests name lists by key, never by title** (`fake.item('sections', id)`, `entry.list === 'responses'`, `without: ['clients.Slug']`); a test that quotes
  what the app said writes `${TITLE.<key>}` (`scripts/sharepoint-fake.js`). The mock refuses a name that is not a key, and `scripts/test-list-keys.js` scans
  for a title where a key belongs. A site the mock sets up is provisioned (`schemaVersion: 2`, the AppSettings item under an id outside the test's own
  sequence); `schemaVersion: null` is a site Setup has not run on. `OTHER_PREFIX` is `Test`. `PHASE_4_COLUMNS` is test data: thirteen columns to take away.
- **The request baselines were translated, not re-recorded:** each old title to its PMS name, `ClientLogos` to `PMSClientImages`, `Order` to `SortOrder`
  (`scripts/schema-baseline/translate-baselines.js`), only after a fresh recording equalled the translation exactly in every node suite and the three
  browsers. The rule stands: a baseline follows a change only by `--amend` (and `--code`) or a translation that a fresh recording proves.
- **The snapshot of the schema before this phase** is `scripts/schema-baseline/schema-before-10c2b.json` (`node scripts/schema-snapshot.js --verify` reads it
  again out of `ec31ac9`); `scripts/test-schema.js` regenerates the schema file from it and this phase's named changes, and fails if any one is left out.
- **The participant page may grow by 600 B gzip net over where Phase 10c-2a left it** (`PHASE_10C2B` in `scripts/bundle-budget.js`; it ended at 155,574 B,
  95 B smaller). The export list is 102.
- **Left open then, fixed in Phase 10c-3:** two admin inputs wrote a single-line column with no length limit (an answer's text, `PMSAnswerOptions.Label` and the
  `OptionValue` made from it; a client's name, `PMSClients.Name`). Nothing has met the real site.

## Rules from Phase 10c-3 (Setup creates and completes the lists, and adds the first admin; keep them holding)

Everything of this phase ran against the local server and the mocked SharePoint REST. **Nothing has met the real tenant or a real device**: QA-TESTING.md items 118
to 132 are what only the real site can show. The full account is `PROVISION-10C3.md` (in git history at `7347c72`); the steps for a
deployer are SHAREPOINT-DEPLOYMENT.md, "Preparing a new site".

- **Setup's page is in steps:** 1. This copy of the app; 2. Lists (Show the plan, Create, Check Lists, Mark the site as ready); 3. Admins; 4. Sample clients
  (optional); 5. SharePoint self-test (optional); then "Where the lists are" and, last, "Moving content made on another copy" (the seed-file import; named "Restore a backup" since Prompt 73). The check and
  the import each have their own status line (`lists-status`, `import-status`).
- **The plan reads and never writes** (`migration/src/lib/setup/provision.js`, Setup's alone; `npm run test:bundle` holds it, `setup-admins.js`, `setup-import.js` and
  `src/setup/PlanView.svelte` out of the participant and admin pages): ONE read of the site's lists and ONE of each existing list's columns, the schema's lists
  only, under this copy's titles. The same site gives the same plan (`makePlan` is pure; the version-history choice is worked out again from the same reads).
  SharePoint's own Title is never created (the activities' title is that column).
- **Create only ever adds.** It carries out exactly the plan it is handed: lists, then columns, then indexes and uniqueness (index first, each its own write),
  then the settings of lists Setup made. It never deletes, renames or changes a column's type (a test reads its source; the fake refuses a type change). The only
  change to an existing column is an index or uniqueness the plan named (`FIELD_CHANGES`), and to a list its attachments, content approval, version history and
  description (`LIST_CHANGES`), only on lists Setup made (their description says so until the settings are made: that is how a stopped run is finished). Paced
  with `runPaced` (three lists at a time, each list's writes in turn); the first write goes alone. Every column is read back; a different internal name, type,
  rich text or date-only stops Create at once with the column named. A 403 stops it with "Your account cannot create lists on this site. A site owner must press
  Create, or create the lists by hand from SHAREPOINT-LISTS.md." Every stop lists what was made before it.
- **The version of the lists is written last, and only on a clean check** (`markReady`): Setup's strict check finds nothing and the picture library is there, then
  the PMSAppSettings item `default` gets Title `default` and `SchemaVersion` (a new item) or `SchemaVersion` alone (an item without one). Never over another
  version, never with two items called default, nothing on a second press. A clean Create runs it by itself.
- **The data layer's check leaves SharePoint's built-in Title alone** (it is required on every list SharePoint makes): before this phase the strict check called
  it "Must not be required" on PMSActivities, which would have kept a Setup-made site from being marked ready and blocked Go live on Today.
- **One door for Setup's writes to the site itself:** `dataService.sendToSharePoint(method, resource, body, headers)`, SharePoint only. Setup's reads go through
  `probeSharePointRead(null, address)`. Nothing else under `migration/src` fetches.
- **Admins are added in Setup, and only there** (`lib/setup/setup-admins.js`): a name and a PIN of 6 to 12 digits typed twice, stored as `{ id: admin-<8 hex>, name, pin:
  <hash> }` through `dataService.addAdminUser` with the hash `lib/admin/admin-pin.js` compares (`hashPin`, exported; `login` unchanged: decision 10). The PIN is never
  stored, sent, logged or shown, and a PIN another admin has is refused. Setup lists the admins by name only (one read as it opens on lists of this version).
- **The seed-file import brings no admins**, and it is Setup's alone (`lib/setup/setup-import.js`, built on the data layer's own calls; `importSharePointSeed` left
  `dataService.js`). A file's `adminusers` are left out and the page says so.
- **A single line of text holds 255 characters.** The data layer refuses a longer one before anything is sent, on both adapters (`fits` in `createItem` and
  `updateItem`; text kept in several lines is marked `long` in `pms-schema.js`, and a test holds `long` to META's Note). The admin's inputs take META's limits
  through constants a test holds equal to META (`MAX_OPTION_TEXT`, `MAX_CLIENT_NAME`, and the older `MAX_ACTIVITY_TITLE`, `MAX_GUEST_NAME`, `MAX_IMAGE_URL`,
  `SLUG_MAX`), with a plain message at the limit.
- **The fake can build a site** (`scripts/sharepoint-fake.js`): `GET`/`POST /web/lists`, `fields/createfieldasxml`, a column by id or name, MERGEs of a column's
  index, uniqueness or required and of a list's settings; `traps` (`ALL_TRAPS`; `taken` names a column's internal name as taken), `forbid(when)` (a 403),
  `failWrite({ at })`, `writes()`, `listSettings(key)`, `field(key, name)`, `without: ['logoLibrary']`. The other copy's lists stay on the site whatever `without`
  says. A test that names the `Test` prefix itself stays out of a recorded suite (the namespace suite reruns recorded suites on `Test` lists).
- **The participant page may not grow** (`PHASE_10C3`, allowance 0, from 155,574 B): it ended at 155,320 B. The export list is 103.
- **Found, and left:** the progress line says "1 of 1 columns"; a seed file's record over 60,000 characters is now refused when it is written, no longer before the
  import starts (the import moved out of the data layer, which checked it as it encoded).

## Rules from Phase 10f (the sample pictures and the release package for the new site; keep them holding)

Everything of this phase ran against the local server and the mocked SharePoint REST. **Nothing has met the real tenant or a real device**: QA-TESTING.md items 133 to
137, and the earlier ones the release package's RUNBOOK.md names. The report is [RELEASE-10F.md](history/RELEASE-10F.md). The new site is
`https://internal.global.deloitteonline.com/sites/PCOE`, folder `Shared Documents/PMS`, lists `PMS...` with no prefix; **no address is built into the pages**.

- **`Design-Docs/` is gone** (see the top of this file). A mention of a report in it says "in git history at `7347c72`".
- **The six sample pictures are what Brand Studio stores**, made by Brand Studio itself (`npm run build:sample-pictures`), never by a second copy of its rules:
  Kroger's and Domino's logo (800x400), hero (1200x1200) and background (1536x2048, or smaller to fit 350 KB: Domino's gingham is a JPEG at 1152x1536). The
  canonical files are `migration/src/assets/sample-pictures/`; the local server's uploads (`public/assets/images/clients/`) hold the same bytes, and
  `server/data/clients.json` points at them; `scripts/test-sample-pictures.js` holds the two copies, the list and the names together. The logos are the clients'
  real logos, supplied by VJR for this internal app: files only, never redrawn or imitated. To change one: replace the source in `.local/sample-images/`, run the
  generator, and commit both copies and the two generated modules.
- **"Seed sample clients" puts the pictures in the library first** (`lib/setup/sample-seed.js`, Setup's alone): for each client whose theme it writes (one that does not
  exist, or an empty theme), one GET of the library's files, then each picture not already there (`uploadClientAsset`, as Brand Studio's save), then the clients
  with the addresses in their theme and LogoUrl and the focal point Brand Studio stored. A client that exists gets nothing, its pictures included, so a second run
  uploads and writes nothing. A failed upload stops it before any client is written. On the local server there is no listing: a file is written again, the same bytes.
- **The participant and admin pages may not grow** (`PHASE_10F`, allowance 0, from 155,320 B and 605,064 B in this checkout; Phase 10g then took 100 B each, see its section). Setup carries the pictures (about
  757 kB gzip; at most 1 MB of pictures, `setupPictures`). The list of pictures holds no full hash: **no page may hold 64 hex digits in a row** (a PIN hash looks
  like that; `npm run test:bundle` and the package script check every page).
- **The scratch servers of the browser tests start with the six sample pictures in their `UPLOAD_DIR`** (`admin-local.ts`), as the real local server's uploads
  hold them, so a test that replaces one removes the scratch copy and never the file in `public/`. A test that needs a client with no picture says so and clears
  them (`brand-studio.spec.ts`, the older logo).
- **A release package is made by `npm run package:release` and nothing else**, from a committed tree, and is never committed. Its `pms-config.txt` is exactly
  `{"configVersion": 1, "listPrefix": "", "label": "PMS"}`. Its RUNBOOK.md is generated (`scripts/release-docs.js`): change the words there, with
  `scripts/test-release-docs.js`, not in a package. The permissions come from META's `reads` and `writes` (`scripts/permissions.js`): participant accounts write
  five lists, only read seven, and must not read PMSAdminUsers.
- **Rehearse a package before it is handed over:** `npm run test:rehearsal` (steps 3 to 15 of RUNBOOK.md, on an empty site and on a hand-built one with a misnamed
  column, and since Phase 10h the note for the PCOE site on a site already set up, in three engines). Step 11 (permissions; step 10 until Phase 10h) cannot be rehearsed: the mock has none. **Playwright's WebKit hands a route an EMPTY body for a Blob upload**, so the
  mock cannot store a picture uploaded from WebKit: Setup's upload is checked byte for byte in Chromium and Firefox (`playwright.config.ts` says why not WebKit), and in
  WebKit the rehearsal checks the names and puts the committed bytes in place (it fails, on purpose, if WebKit ever sends the body).
- **A test must not depend on a build lying in the tree** (`build-svelte/release` may be from another commit): the proofs on real pages are in `test:bundle`, which builds
  its own.

## Rules from Phase 10g (the settings file is pms-config.txt; keep them holding)

The first run on the real site (`https://internal.global.deloitteonline.com/sites/PCOE`, a classic SharePoint; the package `pms-50ae628` in `Shared Documents/PMS`,
14 Oct 2026, reported by VJR) is the first thing that has met a real tenant: the three pages opened, and `setup.html` worked out its site from its own address and
reported its build. Then it stopped with `PMS-CFG-002`: **this site will not serve `.json` files from a document library**. Opening `.../PMS/pms-config.json`
showed SharePoint's own "Sorry, something went wrong: File Not Found" page although the file was in the folder, and a page's request receives that page with a success
status (which `settings-file.js` classes as `page`, not as a 404). The same file renamed `pms-config.txt` is served as its text. Everything else (the lists, Setup's plan,
Create, Mark ready, Add an admin, Go live, an iPad) has still not run on the real site. The report is [RELEASE-10G.md](history/RELEASE-10G.md).

- **The settings file is `pms-config.txt`, and that is its only name.** `SETTINGS_FILE` in `lib/settings/deploy-settings.js` is the one place the code spells it. Its content is
  still JSON and its rules (`configVersion`, `listPrefix`, `lists`, `logoLibrary`, `batch`, `support`, `label`, `siteUrl`) are unchanged. The pages read it and nothing else:
  a `pms-config.json` in the folder is never asked for, never read and never a stand-in for a missing `.txt` (a 404 for the `.txt` is "no file", PMS-CFG-001, whatever else is
  there). Do not read both, so there is never a question of which wins. `scripts/test-settings-file.js` (a stand-in for fetch with a decoy `.json`),
  `settings-file.spec.ts` (a decoy `.json` served in a browser, in three engines) and a source guard (no file under `migration/` or `public/js` says `pms-config.json`)
  hold that. The example file is `pms-config.example.txt`. Tests that serve the file serve it as `text/plain`, as the tenant does.
- **PMS-CFG-002's Details carry the HTTP status for a web page or text that is not JSON** (`page 200`, `json 200`, as `status 503` always did): `settings-file.js` hands
  `fileError.status` back for those two as well, and `deploy-problems.js` words a web page in the file's place as "usually its sign-in page, or an error page such as
  'File Not Found' when the site will not hand out this kind of file". The participant page's stop screen is as it was (it already printed `kind` and `status`).
- **The package script proves the folder and the zip hold `pms-config.txt` exactly (`{"configVersion": 1, "listPrefix": "", "label": "PMS"}`) and no `.json` file**
  (`listingProblems` in `scripts/release-proofs.js`, shown to be able to fail in `scripts/test-release-docs.js`), and the rehearsal serves the package's own
  `pms-config.txt`, not a constant (`packageSettings` in `runbook.spec.ts`). RUNBOOK.md has a note before the steps for a site that already has the earlier upload (replace
  the three pages, the `pms-config.txt` there may stay, delete `pms-config.json`); change those words in `scripts/release-docs.js`, not in a package.
- **The participant page may grow by 100 B gzip in this phase and no more** (`PHASE_10G`: from 155,320 B, it is 155,328 B in this checkout, +8 B; the admin page 605,066 B,
  +2 B, held to the same allowance; a fresh checkout measures about 11 B less). The next phase starts from `participantAfter`/`adminAfter`. Phase 10f's check became a
  recorded-numbers one (it compared the build with figures the newest phase has moved past); the newest phase's test holds the build.
- **No request baseline moved**: the settings file is fetched by `settings-file.js` alone, which no recorded suite sends through.
- **Found, and left:** `npm run test:styleguide` fails one test, "Setup's pieces (Phase 10b)", at `98c9e03` as well as here: Phase 10c-3 numbered Setup's steps, so the
  heading is "1. This copy of the app" and the test still looks for "This copy of the app" exactly (`styleguide.spec.ts:201`). It is not part of any gate in this file and was not
  touched here (Phase 10h fixed it). QA-TESTING.md item 138 (a missing `pms-config.txt` comes back as a 404) is still to see.

## Rules from Phase 10h (three fixes from the first real-site run; keep them holding)

The real site (PCOE, `pms-969bf16`, steps 1 to 9 of the runbook on 14 Oct 2026) showed three things, and this phase fixed them and nothing else. The report is
[RELEASE-10H.md](history/RELEASE-10H.md). **These pages have not run on the real site yet**: QA-TESTING.md items 138 to 142.

- **Every item read names its columns.** That site left `ClientId` out of every PMSActivities item read that did not say which columns to return (`items?$top=200`) and returned it to one
  that did; why, and what else it leaves out, is not known (the self-test's third probe asks it, QA item 139). `migration/src/lib/schema/pms-schema.js` `selectOf(key)` is the `$select` of a list (`Id`,
  `AppId` and every column the schema maps, once), and in the data layer every item read's address is made by `spItems(list, query)`, which ends with it (`spFind`, the list GET of
  `spSend`, `spByAppId`, `spItemsAddress` and so `readLists`, and `probeSharePointRead` when its query names none). `PARTICIPANT_SELECT` was named before and is kept as it is.
  Setup's reads of items name theirs too (`provision.js`). `scripts/test-named-reads.js` checks the source (every `/items?` address names its columns) and walks the pages on the
  strict mock. The one read that names no columns on purpose is the probe's `$top=1` (`setup-checks.js`).
- **The mock answers an item read as that site did** (`scripts/sharepoint-fake.js`): with `$select`, exactly the named columns and `__metadata`, `Id`, `ID` (a column the list lacks is
  refused, 400, as SharePoint is believed to answer); without it, the columns in `leavesOut` (default `TENANT_LEAVES_OUT`, `ClientId`) left out, and the same for the item a create
  returns (assumed). By default it is **strict**: an item read without `$select` is refused (`UNNAMED_REFUSAL`) and noted in `UNNAMED`, which every recorded suite's last test holds empty
  beside `STRAYS` and `UNINDEXED` (add it to a new suite). `{ strict: false }` is the site as it was seen (the rehearsal runs on it). A `__next` link keeps its `$select`.
- **A create's reply is completed from what was written** (`spMade`, in `spCreate` and the scan's `createTrack`): a column the reply leaves out is taken from the record that was sent;
  what the reply says wins. Do not read a column of a create's reply that the caller did not write.
- **A duplicate is 409 however SharePoint says it** (`spHttp`): status 400, 409 or 500, and its error code names `SPDuplicateValuesFoundException` or its words match
  `/duplicate|unique value/i`. Any other refusal keeps its status (a 500 is a 500, a 503 is never a duplicate). Every refusal carries `sharePointStatus`, what SharePoint said, and its
  message still begins `SharePoint (<status>):`. The mock refuses a duplicate with 500 and the site's words by default (`DUPLICATE_WORDS`); `duplicateStatus: 400` is the old answer;
  `duplicateCode: true` adds `DUPLICATE_CODE`, which is ASSUMED (QA item 142). Every caller of 409 is listed in RELEASE-10H.md 4.3.
- **Setup carries the admin page's tokens** (`setup-main.ts` imports `tokens.css`, `fonts-admin.css` and `styles/admin/tokens.css` in `admin-main.ts`'s order). A page that uses `admin.css`
  must import them: every rule there reads a token. `setup-look.spec.ts` measures every button (an edge, and 4.5:1 when it can be pressed) because axe passes a switched-off button and
  calls words the colour of their background (1:1) "needs review"; on Setup `a11y.spec.ts` fails such an item.
- **A page names a list by its title under this copy's settings, never by a spelled name** (`dataService.sharePointListTitles()`, Setup's `listTitles()`; `scripts/test-shown-names.js`).
- **The request baselines followed the `$select` by translation, never by a new recording** (`scripts/schema-baseline/select-baselines.js`: each item read that named no columns gets
  `&$select=` and its list's columns at the end, a mock's `__next` link the same before its `$fakeskip`; `--check` held every node suite's fresh recording equal to it, `--order` held
  the number and order of every request to the last commit's, and the browser spec was pointed at `--to <dir>` in three engines before `--write`). A new item read is amended with
  `--amend ... --code` as before; never re-record.
- **Addresses**: the `$select` adds at most 164 characters to a read (PMSParticipants has the most columns); the part that grows with the content is still held to 1,500 characters, the
  whole to 1,700 (`scripts/test-live-display.js`). The longest is the open item of 10c-2a, `readNameSources` by 20 sessions, 1,872 on the PCOE address.
- **On a site where a column was deleted by hand after Setup marked it ready**, a page that reads that list now stops with SharePoint's words naming the column (Today used to show it as a
  readiness blocker): the decision is VJR's (QA item 141). Setup's Check Lists names it either way.
- **The participant page may grow by 300 B gzip in this phase and no more** (`PHASE_10H`: parts A and B, +167 B in this checkout, 155,495 B; the admin page 605,202 B, +136 B; C to F
  add nothing to the participant page). The next phase starts from `participantAfter`/`adminAfter`. Phase 10g's check became a recorded-numbers one.
- **RUNBOOK.md has sixteen steps** (the self-test is the optional step 10) and a note for the PCOE site before them; QA items 139 to 142 are new. A package is still made from a committed
  tree and rehearsed (`npm run test:rehearsal`: 9 rehearsals, three engines).
- **Found, and left:** two flakes, each failing once and passing alone: `admin-today.spec.ts:421` ("slugs") in Chromium on the untouched `5bc90fa` (a read-back before the save
  landed), and `live-display.spec.ts:208` (full screen on a phone and a tablet) in Firefox at `e250a36` (a chart redrawn late after a resize). The column
  descriptions in `pms-schema-meta.js` (SHAREPOINT-LISTS.md) still name the lists of before 10c-2b; no page shows them.

## Rules from Phase 10i (a column SharePoint will not return by name; keep them holding)

The real site (PCOE, `pms-e250a36`, 15 Oct 2026) passed the self-test (10 of 10), showed each client's activities, went live with Domino's and ran a participant's whole visit in
Chrome; then Admin → Results did not load: "SharePoint (400): Value does not fall within the expected range." The request was the visit log's read in `readNameSources`, which named
`DisplayName`. Read one column at a time, every custom column of every list came back but `PMSVisitLog.DisplayName`, and an unnamed read left it out: `DisplayName` is also a property
SharePoint gives every list item in REST (`SP.ListItem.DisplayName`). The report is [RELEASE-10I.md](history/RELEASE-10I.md). **These pages have not run on the real site yet**: QA-TESTING.md
items 143 to 145.

- **No column may be named like a SharePoint list-item property; the schema test lists them** (`LIST_ITEM_PROPERTIES`: the properties of `SP.ListItem` and what an unnamed read
  returns, and `BUILT_IN_COLUMNS`: the internal names SharePoint puts on every list, `Order` among them; case aside, the built-in `Title` allowed). Before 10i only the two `DisplayName`
  columns matched.
- **Schema version 3** (`VERSION = 3`): `PMSGuestList.GuestName` (a guest's name) and `PMSVisitLog.SignedInName` (a staff sign-in's name); the record field is `displayName` as it was.
  `pms-schema-meta.js` `RETIRED` names the columns an earlier version had (the two `DisplayName` columns, last in version 2, and what holds their value now); `retiredColumn()` and
  `columnNamesAt(key, version)` read it. Nothing reads or writes a retired column, the strict check does not look at it (it flags an extra column only when it is required), and
  Setup never deletes it.
- **Setup brings an older site up** (`lib/setup/provision.js`): the plan lists a retired column under what it will not touch, as harmless; Create adds the new columns and only adds; and
  **Mark the site as ready, once the check of this version is clean, raises a lower version (1 or 2) to `VERSION`** (SchemaVersion alone, If-Match on the item as read, read back)
  and says "Raised the lists from version 2 to version 3."; it never lowers a higher version ("Setup never lowers the version of the lists: upload the newer files."), leaves a
  value that is no version as it is, and writes nothing while a problem remains. A clean Create runs it by itself. PMS-LST-011's words in Setup say what to press (Show the plan,
  Create, Mark the site as ready); the stop screen of the other two pages is unchanged.
- **What was written to a retired column cannot be read back**: on PCOE the 15 Oct visit's sign-in name is in `PMSVisitLog.DisplayName`, so after the upgrade Results names that
  visit "Unnamed participant N"; a guest added before an upgrade would have no name. Visits after it are named.
- **The mock answers as the site did** (`scripts/sharepoint-fake.js`): `refusesByName` (default `TENANT_REFUSES_BY_NAME`, `['DisplayName']`) refuses an item read whose `$select` names
  such a column when it would return a row (400, `REFUSED_WORDS`, noted in `REFUSED_BY_NAME`; with no row it is answered, as PMSGuestList was); `leavesOut` is `['ClientId',
  'DisplayName']`; `listsVersion: 2` builds a site as Setup made it for version 2 (its settings item says 2 unless `schemaVersion` says otherwise); the default version follows `VERSION`.
- **Setup's self-test is eleven steps on SharePoint**: a fourth read-only probe, "columns this site will not return by name" (`lib/setup/setup-checks.js`): for each list with an item, its
  own columns from its fields, one item naming them all, and only when that is refused each alone. It reports and never fails.
- **The request baselines followed the rename by translation** (`scripts/schema-baseline/rename-baselines.js`): 34 entries in 10 files, each only the column in a `$select`; a fresh
  recording equalled it in every node suite (`--check`), 26,178 requests in the same number and order as `e07d2e3` (`--order e07d2e3`: part A was red, so the last green commit is
  the "before"), and the three browsers' start-up passed against it and failed against the untranslated files. No entry carries the version's number (bodies are not recorded).
- **Part A was committed red on purpose** (`7d47ba7`: the mock's new default and the guard, with the failing tests): asked at the start of the phase, the answer was "A red, B green".
  The rule "a failing test first, never a red commit" otherwise stands.
- **The participant page may grow by 100 B gzip in this phase and no more** (`PHASE_10I`: +8 B in this checkout, 155,503 B; the admin page 605,208 B, +6 B). The next phase starts
  from `participantAfter`/`adminAfter`. Phase 10h's check became a recorded-numbers one.
- **RUNBOOK.md's note for the PCOE site is now for its lists of version 2** (ten steps, up to the iPad by a guest's QR code); the self-test is eleven steps; QA items 143 to 145 are
  new (`QA_BY_NOTE`). The rehearsal has four runs (the fourth is that note), twelve in three engines.
- **Found, and left:** see RELEASE-10I.md, section "Found, and left".

## Rules from Phase 10j (fewer waits on the participant page; keep them holding)

On the real site (PCOE, `pms-da9fc8d`, its lists of version 3, 15 Oct 2026) VJR said the participant page "responds slowly (showing loading)". The live client has a handful of
activities: the data is small, and what cost was the number of requests the page waited for one after another (rounds) and the screens that waited on them. This phase made the
page wait for fewer of them, and changed nothing of what is saved or how. The report is [RELEASE-10J.md](history/RELEASE-10J.md). **These pages have not run on the real site yet**:
QA-TESTING.md items 146 to 149 (the timing check before and after, among them).

- **The participant page never waits on a read for something it already holds; `test-participant-waits.js` pins the rounds of each moment, and a change that adds a round must
  say why.** The targets: page open on the staff link 2 rounds (3 with an earlier visit today: its answers), a first QR scan no more than 4, "Click here to begin" 2 once the page has
  fetched ahead and 4 without, the hub drawn after 0, an activity opened from held content 0, Next 0, Submit (the earlier answers saved) 1.
- **The column check reads only what it checks** (`spMetadata`): `/fields?$select=InternalName,TypeAsString,Indexed,EnforceUniqueValues,RichText,AppendOnly,Required,ReadOnlyField`.
  A property the check reads must be in that list (a source check holds it). The schema checks (`checkSharePointSchema`: Today's, in one `$batch`, and Setup's), Setup's plan and
  its self-test probe still read every property. The mock answers `/fields` with the properties named, or, with no `$select`, every property and a SchemaXml on each field.
- **Beginning a visit** (`beginVisit`): AppSettings and the session are read side by side, and their checks keep their order and words (what AppSettings says wins over anything the
  session read says; tested on every refusal path). The session is moved to in progress with the version the check read (If-Match), so it is not read again; a 412 says nothing. With
  `waitForSession: false` (Welcome) the press does not wait for that write; the default waits, which keeps a test's set-up in order.
- **Fetching ahead** (`dataService.prepareWrites`, `lib/participant/boot.js` `writesAhead`; App.svelte after the visit log): the write token, the participants list's type and columns where a visit
  can begin, the sessions list's where it would be the session's first, the answers list's type for a visit with no answer item. They are the requests the writes make, shared
  (`spDigest`, `spMetadata`, and a type read prepareWrites started); a failed one is forgotten. Nothing is fetched that the page will not use (a later device does not fetch the
  sessions list's check).
- **The boot reads the session's visits in its second round**, beside the client, the session and the activities, before it knows the session is live and for staff: what that read
  finds is used only if it is, and is otherwise dropped, never offered on Welcome. If it fails, the first screen still comes up and Welcome looks for itself.
- **The activities' questions and options are held for the page's life** (`lib/participant/activity-content.js`, `experience.activityContent`): read for every enabled activity in one go (the data
  layer's `getSectionQuestions` handed every id: 20 to an address) once the first screen is up, beside a QR code's claim, or when an activity is opened before anything was read. An
  activity opens from them; a read on its way is waited for, never sent twice; what is not held (a new activity, a question added, a read that failed) is read when it opens.
  `FIRST_CONTENT_MS` and the boot's `content` are gone. Held by question id, in memory only: nothing of it is kept between page loads.
- **The hub draws at once from what the page holds, then reads behind it** (`experience.refreshActivities`, `activityContent.refreshWith`: the client's activities and the enabled ones'
  questions and options in one `readLists`, ONE `$batch` where the site can batch): an edit made in Content reaches a participant at the next activity they open after visiting the
  hub, and an activity already open keeps what it opened with. Once every activity is done the read is of the activities alone. A read that fails leaves what is held on the
  screen; the loading line and Try again are for a hub that holds no activity, and the read behind runs even when drawing what is held failed (it needs a read of the
  answers only when this page never read them). The reader within `HANDOFF_MS` of boot still takes boot's own read.
- **A wait that remains shows its loading line only after `LOADING_DELAY_MS` (300 ms)**, on the hub and in the pager.
- **The request baselines followed five kinds of change and no other** (each file's header says so; every entry is listed in RELEASE-10J.md): 1. the column check's `$select`
  (part B, by `fields-baselines.js`); 2. the boot's tracks read in round 2 (also sent, and dropped, where the session is not live: as asked during this phase); 3. the questions and
  options of every enabled activity, read once (part D, `--amend --code`, and by hand for the browsers); 4. the fetch-ahead after the first screen (the browsers, by hand); 5. the
  second read of the session gone, and the session read beside AppSettings even when AppSettings refuses (part C, `begin-baselines.js`, test by test). A fresh recording equalled each.
- **The whole visit** (open, begin, Kroger's two activities, finish) is 30 requests where it was 33 for the session's first device, 27 where it was 29 after it; **on a site that
  cannot batch it is 34 and 31** (each arrival on the hub reads three lists there): known, and left. PCOE batches.
- **The participant page may grow by 2,000 B gzip in this phase and no more** (`PHASE_10J`: +1,207 B in this checkout, 156,710 B; the admin page 606,141 B, +933 B; Setup
  +284 B in a fresh checkout, the data layer it carries). Phase 10c-2a's, 10c-2b's, 10c-3's and 10i's checks became recorded-numbers ones. The export list is 104 (`prepareWrites`).
- **Found, and left:** see RELEASE-10J.md, section "Found, and left".

## Rules from Phase 11a (the Results charts, names on the charts, Deloitte's colours; keep them holding)

On the real site (PCOE, `pms-0a1c701`, 15 Oct 2026) VJR saw Results' Live results as plain blue bars and totals, and nothing showed what a named guest who had joined by QR
code and finished four activities had picked. This phase changed how Results are drawn on the admin page and nothing else: not the exports, not what is counted or stored,
not the lists, Setup or the participant page. The report is [RELEASE-11A.md](history/RELEASE-11A.md). **These pages have not run on the real site, an iPad or a projector**:
QA-TESTING.md items 150 to 156.

- **One chart model, no drawing in it** (`migration/src/lib/results/results-chart-model.js`, plain JS): every share, headline, average, band, support score, rank and word a chart
  shows. Phase 11b's leader report builds on it; a number shown on the screen is worked out there and nowhere else. Its rules, each with a hand-worked test: shares are counts
  over the people who answered; single choice, true or false and a scale are rounded by the largest remainder to exactly 100 (answers to an answer that has gone take their
  share and are said under the chart); multiple choice is rounded alone; the support score is `(points - rankers) / (rankers x (options - 1)) x 100` (with every voter
  ranking every option, the brief's formula); equal scores share a place, shown as the same number on both bars ("1", "1", "3": since Phase 11a-3, "1=" before); a scale's three bands are by place (`bandOf`); the words that came up most are counted by
  comment, a plural folded only into a singular someone wrote, from a reviewed list of stop words, and are never called themes.
- **The charts are `migration/src/admin/charts/`, drawn by hand from HTML and SVG: no chart library** (Chart.js left the admin page with `public/js/resultsRenderer.js` and
  `ResultQuestion.svelte`; it is a dev dependency now, for the bundle test's negative control alone). `ResultCard` is the card: the headline, the question, "N answered", a
  4px Deloitte Green rule, the numbers view (the accessible twin of the chart), and on the wall Show answer. Bar rows and scale columns are 44px targets on the admin view
  and 24px (`--mark-target`) in full screen, where a bar opens nothing.
- **Names are on the admin view only.** The names a chart shows are `lib/results/participant-names.js`'s (as on the Results rows and in the report: "Name (2)", "Unnamed participant
  N"), through `namesFor`. **The wall (full screen, and `#live-display/<id>/wall`, which "Open in a new tab" opens: `lib/admin/live-wall.js`) is given a model with no names**, so
  no name is in its DOM: `LiveDisplay.svelte`'s `withNames` is `!wall && namesShown`, and `results-charts-wall-mutation.spec.ts` builds a page without that and shows the check
  finds names. `lib/common/admin-address.js` (carried by the participant page) is not where the wall's address is.
- **No request was added for names.** A guest's QR name is on the visit; a staff sign-in name is in the visit log, which Results reads and the Live display does not: Results
  keeps what it read for the page's life (`holdNameSources` in `lib/admin/admin-results.js`), so a Live display opened from Results names staff, and one opened straight from its
  address calls them "Unnamed participant N" (VJR's choice, 16 Oct 2026). The request baselines did not change.
- **The colours are `styles/results-tokens.css`** (the admin page's alone), held by `scripts/test-results-palette.js`: one series is one colour (the top choice Deloitte Blue
  with "Top choice", the rest the tint), Dark Green means correct and nothing else (with a tick and the word), Deloitte Green is the card's rule and never a bar, words never
  wear a data colour, the client's colours stay in the heading and never recolour a mark. Every chart sits on a white card, so there are no dark values. Most of the palette
  is not in the 2025 US brand style guide (page 42: only Deloitte Green and Dark Green are; the PDF is kept outside the repository); VJR kept the validated set.
- **The participant page may not change at all, to its Tailwind rules** (`PHASE_11A`: allowance 0, and `participantUtilities`, the class names of its `@layer utilities`, must
  be exactly what they were). Tailwind reads every file under `migration/` for class names, words a page shows and comments included: "View as table" is spelt in two parts in
  `admin/charts/chart-ui.ts`, no file there uses a size query (`@container` is a class to Tailwind), and `chart-ui.ts` keeps the word "container" on purpose (it was in the
  removed card, and without it the participant page loses its `.container` rule). Check a new file under `migration/` with `npm run test:bundle`.
- **The admin page may not grow past where Phase 10j left it** (606,141 B in this checkout; it is 552,083 B, 54,058 B smaller). Setup is byte for byte as it was (the Results
  grid's rules are in `AdminResults.svelte`, not `styles/admin/index.css`, which Setup loads too).
- **Full screen's fit**: the card's chart never shrinks below what it needs (so a card too tall overflows where the fit loop sees it and makes the type smaller, instead of
  drawing over its own words); written answers keep at least one comment's room. The wall specs run with the display's own cover (as on an iPad): Playwright's WebKit often
  ends its own element full screen by itself in a headless window.
- **Found, and left:** see RELEASE-11A.md, section "Found, and left".

## Rules from Phase 11a-2 (the charts fit their card, tooltips are never cut off, the headlines' words; keep them holding)

On the real site (PCOE, `pms-3fb312a`, 16 Oct 2026) a colleague's Windows laptop in Chrome showed a confidence question in full screen with a scrollbar inside its chart, its
tooltip cut off and over a step's label, and an empty space under the chart; a card stretched beside one with its names open; thin columns; figures off their gridlines; and
"Most people (50%)" and "co.."; and "34 answers from 5 iPads" with a visit that answered nothing. This phase fixed those and nothing else. The report is [RELEASE-11A2.md](history/RELEASE-11A2.md). **These pages have not run on the real site, the
laptop, an iPad or a projector**: QA-TESTING.md items 157 to 160.

- **Nothing inside a result card scrolls**: no `overflow: auto` or `scroll` on anything in `admin/charts/` (an `overflow-x: auto` makes a box scroll both ways, and a
  fraction of a pixel is enough for Windows to draw a scrollbar with arrows; Playwright's Chromium hides scrollbars and macOS draws them only while scrolling, which is why
  11a's tests never showed it). A scale of more steps than its card holds at 44px shares the width out. `results-charts-fit.spec.ts` fails on any such box, at nine sizes
  and at 125% and 150% scaling, in three engines.
- **A tooltip is drawn in a layer fixed to the window** (`ChartTip.svelte`, `lib/results/tip-place.js`, unit-tested by `scripts/test-results-chart-fit.js`): clear of its mark
  and the mark's own label (`data-label-of`), above them or under them, moved along to stay in the window, following its mark on scroll; z-index 50, over the sticky bar.
  A chart hands ChartTip the elements, never a place it worked out itself.
- **In full screen the chart takes the room its card gives it** (`fit` on BarChart, ScaleChart and SplitBar): the bars share out the height, a scale's plot grows, a
  true-or-false split sits in its middle. A question that cannot fit even at the smallest type **spills**: the card is as tall as it needs and the screen scrolls as one
  page, with "More below" floating above the controls, which stay in view (`scroll-padding-bottom` keeps a scrolled-to mark clear of them).
- **The full screen's effects follow the question by its id** (`currentId`), never `current?.id` read through the object: a refresh hands the page new objects for the
  same question, and the effects took it for a new one (the type jumped back to full size at every refresh; a test records every change).
- **Grids of result cards align their cards to the top** (`align-items: start` on the Live display's and Results' grids): a card never stretches to its neighbour.
- **A confidence column is 40% of its step**, at least 24px and at most 72px, times the size of type, never wider than its step. **Every figure of a bar chart's scale is
  centred on its gridline**, the ends too; the gridlines are elements (`.bars__gridline`, `data-at`) at `at x (100% - 1px)`, and `chartProblems` holds both to a pixel.
- **Headlines** (`results-chart-model.js`): "Most people (N%) chose X." only when the top share is more than half as counted and as shown (`isMost`; 51 of 101 is shown
  as 50%), else "The top choice (N%) was X."; true or false "Most people (N%) said X." / "The top answer (N%) was X."; multiple choice the same as single choice;
  `sentence()` adds no stop to words that end with one. Phase 11b prints these sentences.
- **"N answers from M iPads" counts the iPads that answered** (`answerCounts`/`answersFrom` in `results-chart-model.js`, VJR's choice after the phase stopped to ask):
  the distinct visits (`ownerOf`) of the answers counted, over the same questions as the answers (the Live display's live activities; a Results card's all). A visit that
  answered nothing is not counted, nor one whose answers could not be read. **The Live display's one-page PDF and PowerPoint (`resultsExport.js`) still print every visit**
  until Phase 11b redesigns them; the leader report's "participants" are every visit on purpose. QA item 160.
- **The participant page did not change**, byte for byte and in its Tailwind rules (`PHASE_11A`); words such as "grow", "absolute", "invisible" and "table" in a new file
  under `migration/` can still add a rule to it: run `npm run test:bundle`.

## Rules from Phase 11a-3 (the polish batch after the 11a-2 real-site checks; keep them holding)

On the real site (PCOE, `pms-283ad18`, 16 Oct 2026, photographed by Satyadev on the Windows laptop and an iPad) a chart's tooltip could lie over the question, the
"got it right first time" line and the Show answer / View as table buttons, client heroes were squares and a locked activity's title was too faint. The work was done on
Satyadev's Windows checkout of VJR's files, which has none of the earlier history: `pms-11a3` starts at `3a8b32b`, proven to build into `pms-283ad18`'s pages byte for byte.
The report is [RELEASE-11A3.md](history/RELEASE-11A3.md). **These pages have not run on the real site, an iPad or a projector**: QA-TESTING.md items 161 to 166.

- **A tooltip keeps clear of its card's words and buttons where there is room** (`placeTip(..., { avoid })` in `lib/results/tip-place.js`; ResultCard marks them `data-tip-avoid`):
  above, or above moved along while it still spans its mark, then under, or under moved along; with no room on either side, the place covering the fewest of their pixels.
  It is still always whole, inside the window and clear of its mark and the mark's own label. `tipProblems` fails a tooltip over the card's words when the place under its mark was clear.
- **The full screen's type steps are `lib/results/present-fit.js`** (`nextFit`, `scaleOf`, `SMALLEST`): the fit factor's floor is the one that gives 0.75 (it was 0.5, which left a window
  1,550 px wide or more stopped above 0.75, neither smaller nor spilling, and the card cut at its edge).
- **`online` during a look asks for one more look as soon as it ends** (`lib/common/page-watch.ts`, `scripts/test-page-watch.js`; a `Retry-After` is still a floor). Dropping it was the
  real cause of the `participant.spec.ts:91` flake.
- **A ranking's place is its number alone** ("1", "1", "3", "4", "5"; `rankLabel` in `results-chart-model.js`): "1=" for a shared place read as a typo on the
  real site, beside "3.".
- **A locked activity's title is white** (`ActivityPill`), as its caption and lock are. **A comment inside a Svelte style block is kept in the built page**: explain CSS in the script block.
- **VJR's decisions (16 Oct 2026):** names stay "Last, First" as the directory gives them; the wall page keeps the admin header, tabs, Lock and Export. **Heroes are squares when the
  uploaded picture has no transparency** (the sample sources were JPEGs); `build:sample-pictures` takes `<client>-<slot>.png` before `.jpg`.
- **`PHASE_11A3`** (`scripts/bundle-budget.js`): measured from the deployed `pms-283ad18` (participant 156,695 B, admin 553,987 B in that checkout), not from 11a, because 11a-2 grew
  the admin page and recorded no figure; allowance 500 B each; it ended at +34 B and +276 B, and the participant page's Tailwind rules are 11a's exactly. The next phase starts from
  `participantAfter`/`adminAfter`.
- **On a Windows checkout:** run the suites with Node 22 directly (`npm` puts its own Node first on the PATH, and under Node 20 a top-level `before` does not run before a
  `describe`'s tests); `node_modules` copied from a Mac lacks `@napi-rs/canvas-win32-x64-msvc`, which pdf.js needs (`npm install --no-save` at the lock file's version); set
  `core.autocrlf input`, or the pages built differ from an LF build; WebKit's sound specs and three others fail there before and after 11a-3 alike, and Firefox may be refused by Windows
  (`spawn UNKNOWN`). `test-named-reads.js` compares paths with `/` on every system.
- **The release documents** name the branch `pms-11a3` (`BRANCH` in `scripts/release-docs.js`) and say what changed since pms-283ad18, newest first. (Since Phase 11b: `pms-11b`, since pms-e2fbfb6.)

## Rules from Phase 11b (the leader report and the Live display's one-page PDF and PowerPoint on the chart model and palette; keep them holding)

Phase 11a-2 left the Live display's one-page PDF and PowerPoint counting every visit as an iPad (Kroger: "34 answers from 5 iPads" where the screen said 4) and drawing plain bars,
and the leader report's results in its own words and the client's colour. This phase put the three files on the screen's chart model and palette and changed nothing else: not the
lists, Setup, what is counted or stored, the CSV files, a request (the baselines did not move) or the participant page (byte for byte). The report is [RELEASE-11B.md](history/RELEASE-11B.md).
**None of it has been saved from the real site, opened in PowerPoint from there, or printed**: QA-TESTING.md items 167 to 170.

- **The one-pager is the Live display's chart, on paper** (`migration/src/lib/exports/resultsExport.js`): `buildReport` takes `chartOf(question, { names: null })` for each live question and
  `answerCounts` over them; the card is the headline, the question, "N answered", "N of M got it right first time" and the chart. **No name is in either file**: the model is made
  with no names. The PDF and the PowerPoint are still ONE layout of primitives (`rect`, `line`, `tick`, `text`, `image`), and still aim for one page with two or three cards
  across. The writers take their library (`pdfBytes(pages, report, { jsPDF })`, `pptxFile(pages, report, { PptxGenJS })`) so a node test writes and reads both files.
- **"N answers from M iPads" is `answersFrom(answerCounts(...))`, singular for one** ("1 answer from 1 iPad"), on the screen and in the files: the iPads that answered. The leader
  report counts everyone who opened the session, on purpose, and its last page says so (`LIVE_FILES_NOTE` in `lib/exports/leader-report.js`, after the rules and not one of them).
- **A chart on paper is `lib/results/results-chart-figure.js`** (`chartFigure`), shared by the one-pager and the leader report: it draws what the screen's charts draw (bars on white with
  gridlines at 0, 50 and 100%, the screen's order, the correct answer Dark Green with a tick and "Correct" in bold, the top choice blue with "Top choice", the rest the tint; a
  true-or-false split; a scale's columns against the tallest, every other band shaded, its average as a line; a ranking's places and support scores; the words that came up most) as
  neutral items each caller turns into its own (a text item is one line, `y` the top of its box). It counts nothing. A bar chart reports `breaks`, so the report can carry a long
  chart overleaf between two bars. Items carry a `role` (`bar`, `label`, `value`, `tag`, `rank`, `average` ...) that the tests read and the writers ignore.
- **Every colour of a chart on paper is read from `styles/results-tokens.css`** (`lib/results/results-palette.js` `readPalette` parses the file's text; the admin page imports it with
  `?raw` in `lib/results/results-palette-source.ts`, node reads it from disk in `scripts/results-palette-node.js`). A missing token is refused by name. `layoutReport` and
  `layoutLeaderReport` refuse to lay out without the palette. The client's colours stay in the one-pager's header and the report's structure (title band, rules, tiles, completion
  bars); D3 (the blues) is still VJR's to decide, and changing them is that one file.
- **The leader report's "Results by activity"** prints each question's `chart.headline` and `chart.gradedLine` (`chartOfQuestion` in `lib/exports/leader-report.js`: the chart model
  over the report's OWN counts, a graded question's first pick, no times and no names, so a report reads the same from either storage) and draws it with the figure. Every
  figure it printed before is still printed (the facts under each question, the bars' counts and shares, the points and average places); `COUNTING_RULES` are as they were and
  the oracle finds 0 differences. A ranking's bar value is "Support N · N pts". The correct answer's words are bold with a tick and "Correct" (it was "1887 (correct answer)").
- **Print**: `scripts/print-contrast.js` holds every word of a laid-out page to 4.5:1 against the fill under it and every meaningful mark to 3:1; a tint bar and a scale's light
  steps (the palette's 2:1, as on the screen) are listed with their ratios and must have their value written beside them. Nothing relies on colour alone: a test finds the tick and
  "Correct" beside every correct bar. The one-pager's header words are whichever of white and near-black reads better on the client's colour (a fixed threshold gave 3.7:1).
- **Mutations** (`npm run test:report:mutations`, 49): a mutation of a file other than `leader-report.js` names its file and the suites that hold it, and the broken copy is swapped
  in by a resolve hook (`scripts/mutation-redirect.mjs`), never written over the file. Add one when you add a rule of drawing or wording.
- **`PHASE_11B`** (`scripts/bundle-budget.js`): the participant page byte for byte (`participantSha256`, `f7fbfd67…`) and its Tailwind rules 11a's; the admin page at most
  12,000 B over 554,263 B. The next phase starts from `participantAfter`/`adminAfter`.
- **The PDF of the one-pager was Helvetica until Phase 13** (now Open Sans, embedded: see "Rules from Phase 13"; `pdfSafe` left in Phase 14): words in other scripts and emoji were left out of it; the PowerPoint keeps them. A comment written only in
  another script shows as empty quotation marks there. Known, and left (RELEASE-11B.md).
- **The release documents** name the branch `pms-11b` and say what changed since pms-e2fbfb6; RUNBOOK.md's note for the PCOE site has a ninth step, the files (QA items 167 to 170).

## Rules from Phase 12 (the local PCOE site and the approved UX fixes; keep them holding)

The local stand-in for PCOE is [LOCAL-SITE.md](LOCAL-SITE.md) (`npm run local:site -- --open`, `npm run test:local-site`, `npm run ux:shoot`); the review is
[UX-REVIEW.md](history/UX-REVIEW.md). Part 2 (branch `pms-12-fixes`) fixed F-01 to F-05, F-08, F-10, F-11, F-13 to F-15, F-17, F-20, F-24 and the font fallback, each test
first (`scripts/test-ux-12.js`, part of `npm test`). **Nothing of Part 2 has met the real site or a real device, and the heavy gates have not run.**

- **A poll is never a readiness blocker.** SharePoint stores the null Content writes for "not correct" as No, so a poll reads back with every answer `false`.
- **Open Sans stays embedded in every page** (VJR, 17 Oct 2026: the brand font on every device). `styles/fonts-fallback.css` (local Arial, measured overrides) is
  second in `--font-sans` so nothing moves while Open Sans decodes; its figures are held by `scripts/test-ux-12.js`.
- The wall says only how many answers could not be counted (`wallUnreadableNotice`); the admin view keeps the full notice.
- Confetti is cleared through `effects.ts` `clearEffects()` when an activity opens.
- **`PHASE_12`** (`scripts/bundle-budget.js`): participant +269 B, admin +340 B gzip over 11b (allowances 600 and 1,000); the next phase starts from its `*After`.
- F-16 (the staff-mode warning twice) is kept on purpose (Phase 9b, DI-1).

## Rules from Phase 13 (the Results files redesigned for leadership; keep them holding)

The brief is [EXPORT-DESIGN.md](history/EXPORT-DESIGN.md) (the brand and language guides' rules by page, the page maps, D3 to D5); the report is [RELEASE-13.md](history/RELEASE-13.md). **None of it
has been saved from the real site, opened in PowerPoint or Excel from there, projected or printed**: QA-TESTING.md items 171 to 176.

- **Every file opens with the answer, from one model.** `lib/results/export-summary.js` (`summarizeActivity`, `summarizeSession`, `scoreboardOf`) is each activity's takeaway, made of
  the chart model's own words and numbers by a rule (the average right first time and the most missed graded question; else the clearest single leader; else a tie, a
  ranking, the comments), with "Only N answers." under `FEW_ANSWERS` (5, in `results-chart-model.js` with `numberWords`: one to nine in words). It counts nothing; a test holds
  every number in a takeaway to the question it names. The leader report, the pack and the summary CSV print the same sentences.
- **The leader report's page 1 is "At a glance" and never needs a second page** (four tiles, one takeaway per activity, the hardest and easiest question, "How to read this
  report"; a list too long ends "And N more activities, each on its own pages."). Each activity starts a page under a band (title, purpose, "N questions · N answers · N of M
  finished", takeaway); each question is ONE framed card (`role: 'card'`) that is never split unless it is longer than a page; a graded activity ends with its scoreboard. The
  client's colour is the title band only (`role: 'title-band'`); rules and marks are the palette's (Deloitte Green), words black and `#53565A`. "Answered by N of M." stays
  on every card: the oracle reads it. The PDF's language is set.
- **The Live display's Export PDF and Export PPT are the summary pack** (`migration/src/lib/exports/resultsExport.js`): one layout of 16:9 pages (`PACK_PAGE`, 297 x 167 mm) measured in the
  embedded Open Sans (`layoutReport(report, logo, palette, measure)`), drawn by two writers: the PDF puts each page in the middle of an A4 landscape sheet and embeds Open Sans
  (`pdfBytes(..., { jsPDF, fonts })`), the PowerPoint is 16:9 native text and shapes with speaker notes (`page.notes`). Page 1 is the summary only; then each live activity.
  **No word under 12 pt; titles 28, takeaways and headlines 18.** Four cards a page is the MOST (at these sizes taller charts fit two); a row that does not fit goes to the next
  page; a card too tall for an empty page is laid out compact; nothing but the footer goes below `PACK_BODY_BOTTOM`. No name anywhere; the wall's unreadable notice on page 1.
- **Summary by activity (CSV)** (`summaryRows`, `resultsToCsv`, `summaryCsvFile`, `downloadCsv(results, { name })`) replaced the eight-column Live display CSV: `SUMMARY_COLUMNS` in
  reading order, numbers as numbers (whole shares, the screen's), ISO date, the headline once per question, comments last with no name, cells by `csvCell`. The Live display's
  Export CSV and the Results card's button save the same file. **All answers (CSV)** is the old "Participant answers (CSV)", its `CSV_COLUMNS` unchanged.
- **`PHASE_13`** (`scripts/bundle-budget.js`): the participant page byte for byte (`participantSha256`, the deployed pms-d19bd14 page's), the admin page at most 12,000 B
  over 12's. The next phase starts from its `*After`.
- **On this Windows checkout, write JavaScript with backslashes or newline escapes through a file or the editor**, never through `node -e` or a heredoc: the escapes arrive
  changed (Phase 9a already said so of `\uXXXX`); `node --check` the file after.

## Rules from Phase 14 (structure and documents; keep them holding)

A change in structure only: the three pages were proved byte for byte the earlier build's after each step, and the gates matched the untouched branch.
The report is [RELEASE-14.md](../RELEASE-14.md); what was removed, moved and kept, with the evidence, is [CLEANUP-LOG.md](../CLEANUP-LOG.md).

- **The modules are in folders by module** under `migration/src/lib/` (`data`, `schema`, `settings`, `participant`, `common`, `admin`, `results`,
  `exports`, `brand`, `effects`, `setup`), and the shared modules that were in `public/js` and `public/css` are among them
  (`lib/data/dataService.js`, `lib/schema/`, `lib/exports/resultsExport.js`, `lib/brand/branding.js` and `assets.js`, `styles/legacy/`). No file sits at
  `lib/`'s top, and **every module starts with a header** saying what it owns, what it reads and writes, and what it must not do
  (`scripts/test-module-headers.js`). A new module goes in its folder with a header; then `npm run docs:modules`.
- **A check that walks `migration/src`** now also sees the modules that were in `public/js`. Each such check keeps the reach it had and names what it
  leaves out, with the reason (the data layer fetches and saves by design; `branding.js`, `resultsExport.js` and `styles/legacy/app.css` still say
  "Pursuits CEC", which is left for VJR to decide). A scan of a folder recurses: one that did not would read fewer files after a move and pass quietly.
- **A move is proved by the build**: build with the baseline's name (`PMS_BUILD_ID=pms-<commit>`) and compare the three pages with the baseline package byte
  for byte. A comment inside a Svelte `<style>` block and a thrown message ship in the pages: a path in one is a byte of the page.
- **A record is not rewritten**: `docs/history/`, the request baselines and the schema snapshot of 10c-2b
  (`scripts/schema-baseline/schema-before-10c2b.json`) say what was; `scripts/schema-snapshot.js` follows a moved file only where the tree has nothing at
  the old place.
- **The documents name only what is there**: `scripts/check-docs.js` (in `npm test`, and `npm run docs:check`) fails on a path, link, anchor, npm script
  or list title in a document that the repository does not have; what a document names on purpose although it is gone is in its `GONE` list, with why.
  `docs/MODULES.md` (`npm run docs:modules`), `docs/project-map.json` (`npm run docs:project-map`), `SHAREPOINT-LISTS.md` and the lists at a glance in
  `docs/SHAREPOINT.md` (`npm run build:lists-reference`) are generated, and a test fails when one is stale.
- **Where things are said**: [CLAUDE.md](../CLAUDE.md) is the short version for agents (`AGENTS.md` points to it); [DECISIONS.md](DECISIONS.md) holds what
  binds, one line each, with what enforces it; this file the detail; [HISTORY.md](HISTORY.md) the phases. Say a fact once and link to it.
- **The release documents** name the branch `pms-14` and say what changed since pms-757be5c; RUNBOOK.md's PCOE note has a tenth step, the smoke test
  (QA items 177 to 181).
- **Found, and left:** see CLEANUP-LOG.md, "Found, and left" and "Proposed, not done".

## Rules from Phase 15 (alignment, the motion system, the Animations switch; keep them holding)

The report is [RELEASE-15.md](history/RELEASE-15.md); the alignment review is [ALIGNMENT-REVIEW.md](history/ALIGNMENT-REVIEW.md). **None of it has met a real iPad,
iPhone or the real site**: QA-TESTING.md items 182 to 187.

- **Motion is data, then CSS, then one small orchestrator.** `lib/motion/motion-plan.js` is the plan: a table from (moment, kind of question, part of the
  screen, index, count, direction, level) to a recipe that names a shape and tokens, never a number. `lib/motion/motion-tokens.css` holds the only durations,
  curves, stagger and distances (`--motion-*`) and the shapes (`@keyframes motion-*`: rise, from-left, from-right, converge-left, converge-right, draw-x,
  pop, settle, nudge, fade); each moves `transform` and `opacity` only and fills backwards only, so an element's own style is its end state.
  `lib/motion/motion.ts` is the one door: the action `use:motion={{ role, type, index, count }}` writes the recipe ONCE as `data-motion` and four custom
  properties; `setMotionDirection` ('forward' on Next, 'back' on Back, 'jump' on a move between screens) opens a moment that closes two frames after its first
  element, so the page's first screen and anything a refresh adds do not move; a verdict (right, wrong, revealed, picked) moves once per change.
  `scripts/test-motion-plan.js` fails if any other participant file declares a duration or a curve, or animates with `element.animate()`.
- **Every part of a screen settles on the same frame** (the recipe's `stretch`): each separate end of a transform animation costs Chromium a layout; with
  one end the motion adds one layout per entrance (`motion-perf.spec.ts`). Starts stay staggered.
- **The one level rule:** level = the lowest of the client's switch (ThemeJson `motion.enabled`), the device (`prefers-reduced-motion: reduce`: no motion and
  no confetti at all, as Phase 8 pinned, whatever the switch says), `?motion=off` on the participant address (kept for the tab's session), and the governor
  (it watches the frames of the first few entrances, at most 700 ms each, steps `full` to `reduced` (fades only) to `none` on dropped frames, never back up, keeps
  a step down for the tab's session (nothing else is stored, so the `?preview=` page keeps nothing),
  and stops after three smooth ones). The level is read once per moment and written on the root as `data-motion-level`; at `none` every transition of the
  page goes too, and `effects.ts` leaves the confetti out. Sound has its own switch and is not touched.
- **The budget:** an entrance (question and up to 12 answers, any direction) ends within 700 ms (the plan's `entranceLength`); at most 16 things move at once;
  no long task, no layout shift of its own, a tap handled at once (`pointer-events` are never touched); nothing at idle (no frame callback, timer or observer
  left), nothing at module load. Three listeners on the document, put there once.
- **The switch lives in ThemeJson** (`{ "motion": { "enabled": false } }`), no column and schema version 3: absent, damaged or anything but `false` reads as on
  (`motionEnabled` in `lib/brand/client-theme.js`). Every writer that rebuilds a theme carries it over, and one that never had it writes none. It is written
  only by `saveClientMotion` (`lib/admin/adminData.ts`) through `dataService.updateClientWith`: the client read with its ETag, `motion` changed and nothing else
  (not ThemeVersion), the write made with If-Match, read and made again once on 412. Brand Studio's save writes through the same function, so a flip and a
  colour saved at the same moment both stay (`scripts/test-motion-switch.js`). Both screens use `admin/MotionSwitch.svelte` (a `role="switch"` button, saved at
  once, put back on a failed save). A participant page picks a change up at its next boot: no request was added.
- **`PHASE_15`** (`scripts/bundle-budget.js`): participant +1,967 B gzip over 14 (allowance 2,000; its CSS is smaller: the legacy motion sheet `vfx.css` left the
  page), admin +6,914 B (allowance 8,000). Its Tailwind rules are 11a's.

## Rules from Phase 16 (Results newest first, Delete session, editing in place; keep them holding)

The report is [RELEASE-16.md](history/RELEASE-16.md). **None of it has met the real site or an iPad**: QA-TESTING.md items 188 to 194.

- **Results' order is one rule, in `lib/admin/admin-results.js`.** `newestFirst` sorts the sessions by `session.date`, newest first (a date compared as a
  date, never as words; a missing or unreadable one last, never a throw); on the same day by the most recent visit (`createdAt` of the session's tracks); then
  by the later item of the list. `keepShownOrder` keeps every card already on the screen where it is on any refresh (a new visit never moves a card under
  the person's hands; an open Live results panel, chosen answers and scroll stay), and puts a session that newly appears at its sorted place. Inside a card
  `rowsInOrder` puts the newest joiner first (`ROW_ORDER`; `'join-order'` puts them back); the names are still worked out in join order, as the report's.
  Only Results uses them: the leader report, the CSVs, the Live display and the oracle keep their own order (`scripts/test-admin-results.js`).
- **Delete session... deletes a session's data for good, and nothing else.** `lib/admin/session-delete.js` holds the rules: `SESSION_OWNED` names each list
  and its key (`responses`, `uservisitlogs`, `tracks`, `visitorroster`, `qrtokens` by `sessionId`, then `sessions` by `id`) in the order they are deleted,
  children first and the session item last; `KEPT` names a list that holds a session id and is never written (`appsettings`, which is only read); a list with
  a session id column in neither fails `scripts/test-session-delete.js`. The client, its activities, questions, options, pictures, Brand settings, the admins
  and the settings item are never touched, and no report already downloaded can be.
- **It refuses in the rules, not in the screen.** `deleteSessionData` reads everything again first, the settings item last (immediately before the first
  delete): the live session is refused ("This session is live. End it in Today first."); a session in progress that is not live may be deleted; numbers that
  differ from the ones the person confirmed are refused with the new numbers (`session-changed`), and the dialog asks again. Every item keyed by the id goes,
  so a session Today makes again under the same `<client>-<date>` starts empty.
- **Paced, one request an item, and safe to run again.** The deletes go through `dataService.runPaced` (three at a time, 120 ms apart on SharePoint), each one
  `dataService.deleteByKey` (one request, by the SharePoint ID that `listItemKeys` read, which decodes nothing, so a damaged answers item is deleted too); a 404
  is done. It stops at the first list where something could not be deleted and keeps the session item, so the session stays on Results and Try again removes
  only what is left; a 403 names the list ("Your account may not delete items in ..."). The requests are pinned for 0, 1, 60 and 200 iPads: the reads (one
  for each list, another for every 200 items more, the answers once for the numbers, the settings item) and one write for each item.
- **The dialog of an action with no undo.** `ConfirmDialog.svelte` with `tone="danger"`: the warning first, built from the session by `deleteSessionWarning`
  (never typed in per client), "permanently", what is kept, the leader report's buttons to keep the results first; Cancel has the focus and Escape; the
  button says **Delete permanently**; opening it reads and writes nothing; a second press while it runs does nothing; progress in a status region. On success
  the card goes with its open panel, chosen answers and names (`forgetNameSources`), a toast says "<client> <date> deleted", and focus moves to the next
  card's title or the page heading. The words are `DELETE_SESSION` and the functions beside it; plain words, never "purge" or "cascade".
- **A question is edited where it is.** `ContentQuestions.svelte` keeps the list and one `editingId` (a question's id, `'new'`, or none);
  `QuestionEditor.svelte` is the form, moved, not rewritten (its saving, option fields, layout and picture tidying are what they were). Edit opens it inside the
  row (Add question: a new row at the end); one at a time; Edit is a disclosure (`aria-expanded`, `aria-controls`) and the editor a region named by the
  question. On open it comes into view only if it is not (`block: 'nearest'`; an editor taller than the window by its top; smooth unless reduced motion; the
  sticky tab row is `--adm-sticky-room`) and the Question field takes focus; Save or Cancel gives focus back to that row's Edit. Save and Cancel are sticky at
  the editor's foot, above the safe area. "Unsaved changes" shows; a switch, Escape or leaving the tab with changes asks once (Keep editing / Discard changes);
  a clean one switches at once. Delete is off for the row being edited. A question deleted elsewhere while open is said in words and its text offered back
  as a new question. Results' Restart... opens its form under its iPad's row by the same rules.
- **`PHASE_16`** (`scripts/bundle-budget.js`): participant +128 B gzip over 15 (allowance 200: the participant page carries every export of the data service,
  so the two calls the delete needs are on it; the rules are the admin page's alone), admin +6,759 B (allowance 12,000). Its Tailwind rules are 11a's.

## Rules from Phase 18 (Brand Studio in the Content tab; keep them holding)

The report is [RELEASE-18.md](history/RELEASE-18.md); the design and its sources are in [DECISIONS.md](DECISIONS.md#the-content-tab-phase-18).
**None of it has met the real site or an iPad**: QA-TESTING.md items 198 to 204.

- **Content is one client's workspace.** `AdminContent.svelte` reads AppSettings, the clients and every activity in one batch (or takes the
  same three from Clients, when a row's **Brand** opens it, and reads nothing), and draws a client header (the logo through
  `withoutRetiredLogo` and `embeddedAssetUrl`, or the name's initial; the picker `#content-client` in name order; Live now or Archived) and
  the strip of views. A change of client asks the guards first (`mayLeave()`), then makes both views afresh and says "Showing <client>".
- **The views are one list**, `CONTENT_VIEWS` in `lib/admin/admin-content-views.js` (id, label, address segment, component key, heading id,
  badge, one default). The strip, its keys (Left, Right, Home, End), the address and the badges read only it; a third view is one row.
  `#content` is Activities, `#content/brand` Brand; `#sections` and an unknown segment are Activities. The view last shown is remembered in
  memory for the visit (`rememberView`, as `rememberClient`): **the admin page writes nothing to browser storage**.
- **A view is kept once opened.** `ContentView.svelte` is a view's tab panel, put out of sight with the `hidden` attribute; Activities
  (`ContentActivities.svelte`, moved unchanged from `AdminContent.svelte`) and Brand (`BrandStudio`, `embedded`) keep their state across a
  switch, and a switch asks nothing. The activities' 15-second read waits while Activities is out of sight.
- **The guards are a list** (`lib/admin/unsaved.ts`), asked in turn; a guard inside a view out of sight brings its view into sight first
  (`provideReveal`, `revealer`): a dialog under a `hidden` element opens with no size and blocks the page. Brand's guard, its
  `beforeunload` and the question editor's are the screens' own, as before.
- **The badges are words** worked out from what is in memory: "<activities> · <live> live"; "Standard look" or "Custom look"
  (`resolveClientTheme(client).source`), and "Unsaved changes" with a mark while Brand holds unsaved work.
- **The bridge reuses what is there.** "Look: <Standard|Custom>" with **Open Brand** on Activities; under Brand, "Preview an activity in this
  look..." opens `ActivityPreview` (the saved look), so it is off, with the reason in words, while Brand has unsaved changes. Brand's own
  preview keeps `brand-sample.js`'s client-neutral words.
- **The sticky part has a measured budget**: from 1100 by 700 CSS pixels the header and the strip are one row under the top tabs; elsewhere
  only the strip sticks. Its heights are `--adm-nav-height` and `--adm-content-sticky`; `--adm-sticky-top` (Brand's sticky preview) and
  `--adm-sticky-room` (the scroll padding) are worked out from them. With the top tabs it takes at most a fifth of the window at 1366 by 768
  and 1180 by 820 (`content-brand.spec.ts`).

## Rules from Prompt 19 (SharePoint session resilience; keep them holding)

The report is [RELEASE-19.md](history/RELEASE-19.md); why and what it cannot do, [SHAREPOINT.md](SHAREPOINT.md#sessions-tokens-and-the-403); the
sequence, [DATA-FLOW.md](DATA-FLOW.md#a-refused-sign-in-the-ladder). **None of it has met SharePoint Online**: QA-TESTING.md items 205 to 210.

- **Every refusal is classified by one rule book**, `REFUSALS` in `lib/data/session.js` (frozen; a comment beside each row says where it was
  seen; `scripts/test-session.js` holds each row to its own case, and holds that nothing a stale write token or a busy site covers is ever taken
  for a sign-in). A new kind of refusal is a row there, never an `if` somewhere else. Where a SharePoint behaviour is assumed, the comment and
  the documents say ASSUMED.
- **One place recovers**: `spRefused` in `lib/data/core.js`, for `spHttp` and `spBatch` (the only two calls of `fetch` against `/_api`). It
  records the evidence first, then one recovery for every request refused meanwhile (`recoverSession`, single flight) and none within the
  cooldown after one failed. The stale write token keeps its own handling, as before; so do 429, 503 and 504.
- **A write is sent at most twice**: again only after Step B renewed the sign-in, because SharePoint refused the request whole (it did not run);
  never after a part of a `$batch` was refused, a timeout or a 5xx, and never if it was already sent again for a stale token.
- **Nothing changes while the sign-in is good**: the request baselines and the admin request pins are as they were (never `--amend`), and so is
  every mocked suite, because a page with no renewer (every node suite) sends exactly what it always did. On the local server none of it runs.
- **The diagnostic record is never stored and never sent**: it lives in memory (the last 20 refusals) and holds the list's key, never an item id,
  a name or an answer. It is shown in the banner's Details and in Setup's self-test output, and nowhere else.
- **The words**: a lost sign-in is the banner's (`admin/SessionBanner.svelte`, the words in `lib/admin/session-notice.js`), and a screen that
  prints its own error line prints its own plain fallback for it through `errorText()` (Today's `failureText()` is the same function); a
  permission names the list by its title on this site and says whom to ask. Those are the only places SharePoint's "permission" or "access
  denied" may reach a person; "FedAuth", "digest" and "token" appear only in Details. The participant page keeps its own "Your sign-in has
  expired" screen (`isSignedOut()` is true for `session-lost`) and its answers not yet saved.
- **The banner never reloads by itself**, does not take focus, says when a screen holds unsaved work (`hasUnsaved()` in `lib/admin/unsaved.ts`:
  a guard may say whether its screen is dirty) and offers to stay.
- **Step B's frame** (`lib/common/session-renewer.ts`) is sandboxed without top navigation or downloads, is always removed, and never throws;
  `lib/settings/start.ts` installs it on SharePoint only.
- **The keep-alive** (`lib/common/session-keepalive.ts`) runs on `page-watch.ts`'s one timer: no timer while hidden, nothing while requests are
  answered, one light read after `SESSION_LIMITS.idleMs`. It decides idle inside its check, not through `enabled` (see RELEASE-19.md).

## Rules from Prompt 20 (the confidence check, Before and After; keep them holding)

The report is [RELEASE-20.md](history/RELEASE-20.md); the steps, [DATA-FLOW.md](DATA-FLOW.md#the-confidence-check-before-and-after). **None of it has met
SharePoint Online or an iPad**: QA-TESTING.md items 211 to 215.

- **The flow is one list of rules**, `FLOW_RULES` in `lib/participant/confidence-check.js`, and `nextStep()` is the only thing that decides where a
  visit goes when the session asks the check: Before (`#/check-in`) first, for a late joiner too, never skipped; the activities; After (`#/check-out`)
  when the last activity is finished (in order) or Finish is pressed on the hub (any order); Thank you. An ended session asks no After. A visit
  restarted from the very beginning loses both answers; one restarted at an activity keeps Before and loses After. Every row of board 14 is a
  case in `scripts/test-confidence-check.js`.
- **A session with the check off, and every client without one, behaves exactly as before**: the same screens, results and exports. The answers
  CSV gains its two columns only for a session that lists the client's check.
- **Storage**: the two answers are records `<questionId>@before` and `<questionId>@after` in the visit's `ResponsesJson`, saved, retried, merged,
  restored and restarted like any answer, through `participantData.ts` (`recordCheckAnswer`); Continue never waits for the network. A card
  picked and not confirmed is kept in this tab only (`cec-check-pick:`). The Before answer is never shown on the After screen.
- **The formulas live in `lib/results/confidence-shift.js` and nowhere else**; Results, the Live display, the leader report, the pack and the oracle
  read them:
  - Confidence shift (percent) = (mean After − mean Before) / `shiftDivisor(scaleMax)` × 100 over the guests who gave both; `shiftDivisor` is
    `scaleMax`, the full scale (the manager's choice, 30 Oct 2026, QA item 278; not `scaleMax − 1`, the largest possible move).
  - Moved to confident = of the paired guests whose Before ≤ `notConfidentMax` (`floor(0.4 × scaleMax)`: 2 of 5, 1 of 3), the share whose After ≥
    `confidentMin` (`ceil(0.8 × scaleMax)`: 4 of 5, 3 of 3).
  - `scaleMax` is the check question's highest OptionValue; a Before-only guest counts in the Before totals, never in a shift.
  - Confidence index = mean After of a group / mean After of the baseline × 100 (a function, for the multi-session dashboard).
  - `MIN_SAMPLE` is 10 (ASSUMED: no setting may be added). A session's Results show the shift whatever its size, with "N of M guests answered
    both" and "Low sample" under 10.
- **The check is not an activity**: not in the guest's list, not in Results by activity, not in "N answers from M iPads" (Before and After are not
  counted as answers), not a stray answer in the leader report. `buildResults` lifts it into `confidenceCheck`.
- **The producer's card** on the Live display counts Before and After over the iPads that joined: no name, no score, never on the wall, and no
  request of its own.
- **The screens** are built from the tokens of `styles/check-tokens.css` (a ratio test holds them to 1%); where they differ from the page's own
  rules, the page's win (the stage's gutter, the page's button, body text 16 px or more).

## Rules from Prompt 21, Phase 1 (roles and access: the engine; keep them holding)

The report is [RELEASE-21A.md](history/RELEASE-21A.md); the steps, [DATA-FLOW.md](DATA-FLOW.md#signing-in-to-the-admin-page-prompt-21). **None of it has met
SharePoint Online**: QA-TESTING.md items 216 to 221.

- **Schema version 5**: `PMSUsers` (a person, AppId their email in lower case, `Status` Active or Disabled), `PMSRoleAssignments` (one row for each
  person, role and place, AppId `user|role|scope|place`), `PMSAuditLog` (only grows) and `PMSAppSettings.FiscalYearStartMonth` and `MinSample`
  (empty reads as 6 and 10, ASSUMED). Indexed: exactly what Phase 1 filters on, AppId and `PMSRoleAssignments.UserKey`; the brief's other indexes
  come with the phase that first filters on them. A page on lists of version 4 or older stops with `PMS-LST-011`: its full read of the settings item
  is refused (400), so it reads the item's version alone (`versionSelect()`), one request more on such a site only.
- **The role matrix is reviewed data**: `lib/access/access-matrix.js` holds board 10 of the approved wireframes cell by cell (`MATRIX`), the places
  each role may have (`ROLE_SCOPES`), the extras (`content.edit` for a Designer, `users.manage` for an Admin) and `LIST_WRITES`, the actions that
  allow each write to each list. `scripts/test-access.js` prints it and fails on any change. Rules only allow, and add up.
- **One check**: `can(access, action, target)` in `lib/access/can.js`, with `ValidUntil` honoured at the call (its whole last day), a disabled
  person allowed nothing, the site owner always a Super admin. An empty target asks "anywhere"; a client's role covers its client, a session's its
  session, a period's every session dated inside it.
- **The data layer asks before every write**: `core.js` holds the page's write guard (`setAccessGuard`) and calls it in `spHttp` and the local
  `send()`; `lib/access/guard.js` reads the change from the request (list, create, update or delete), and throws `AccessDenied` (code
  `access-denied`, no `status`, plain words) when no action of its `LIST_WRITES` row is allowed, before anything is sent. Only the admin page
  installs one; the participant page and Setup install none. ASSUMED until Phase 4: a write whose item names no client is allowed when the role has
  the action anywhere.
- **Sign-in on the admin page**: who is signed in (one request), then their row and assignments (two indexed reads, one `$batch`), kept for the page.
  The site owner (a site collection administrator or a member of the owners group, ASSUMED) enters as a Super admin, with a banner until they have a
  row of their own; a listed, active person with a current role enters with no PIN and no Lock; a disabled person, or one with no current role,
  sees No access; anyone not listed gets the PIN screen exactly as before, and a PIN gives the legacy admin, everything the Phase 20 admin page did.
- **The switch-over** is Setup's copy of `PMSAdminUsers` (People and access, under 3. Admins): each admin given an email becomes Admin, Producer and
  Designer on all clients (ASSUMED, for the manager), idempotent, with counts; `PMSAdminUsers` is left as it was. Setup lists the Super admins now.
- **Grants**: `grantRole()` writes the row and one audit line, and a duplicate is "already granted"; only a Super admin gives Super admin, Admin or
  Leadership for a period; nobody changes their own roles (the site owner's own Super admin row aside); `revokeProblem()` keeps one Super admin.
- **The audit list only grows** (the guard refuses a change to a line), and a line never holds an answer (`writeAudit` refuses one).

## Rules from Prompt 21, Phase 2 (Manage Users: the People tab; keep them holding)

The report is [RELEASE-21B.md](history/RELEASE-21B.md); the steps, [DATA-FLOW.md](DATA-FLOW.md#people-prompt-21-phase-2). **None of it has met SharePoint
Online**: QA-TESTING.md items 222 to 228. Boards 3 and 4 of the approved wireframes.

- **The People tab** (`admin/AdminPeople.svelte`, `UserDetail.svelte`, `UserAdd.svelte`, `UserPicker.svelte`, `GiveAccess.svelte`) is in the menu only
  for a person whose access has `users.view` (a Super admin, or an Admin, who may look: `canView`), never for a PIN's legacy admin; `shownTabs` in
  `AdminApp.svelte` filters the tabs table. Add user shows only with `users.manage` (a Super admin, or an Admin with the extra, decision C). A screen
  never decides access alone: the data layer asks the same rules again.
- **The list** (`lib/access/people.js`, no DOM): one row for each person, with the roles and the reach their current assignment rows give (an ended
  access is not a role; the person's own page shows it as ended); role chips (All, Super admins, Admins, Producers, Designers, Leadership); search
  by name or email; a Client filter, and a Session filter that lists that client's sessions by date, time and title once a client is picked; Status;
  pages of 50. The four lists are read once in full pages and filtered in the page (ASSUMED: hundreds of people, below the 5,000-item view limit;
  Phase 7 revisits it). No index was added: nothing here filters on a column the lists do not already index.
- **Add user** searches the firm's directory as you type: `lib/access/picker.js` (two characters, a 250 ms pause, at most eight suggestions, one search
  in flight, a newer search aborts the older and its answer is dropped, Up and Down go round, Enter chooses, Escape closes the list before the
  dialog), `dataService.searchDirectory` sends `POST /_api/SP.UI.ApplicationPages.ClientPeoplePickerWebServiceInterface.clientPeoplePickerSearchUser`
  (verbose JSON, `ladder: false`, so that a refusal is not taken for a lost sign-in; the write guard lets it pass: it changes nothing). **ASSUMED** that
  the real PCOE site allows it (QA item 222); if it is refused, or on the local server, the screen says "unverified" and takes a full email typed by
  hand (`Source` Typed). Adding a person writes their row and one audit line and gives **no access**; Give access is on the person's own page.
- **A person's page**: Turn access off or on (`PMSUsers.Status`; never deleted, decision J); Super admin and Admin for all clients, and the Admin's
  extra "also allowed to add people" (a Super admin's to give); the access to clients and sessions, each with its end date and Remove, whose
  confirmation says what they lose (`loseWords`); **Give access** (`GiveAccess.svelte`: an existing person gets Producer, Designer or Leadership on one
  client or one session, with an optional last day, a Designer's "may also edit activities" extra, and, for a Super admin, Leadership for all clients
  in a period) is not Add user; and a read-only history from the audit list (`historyOf`), read whole and filtered in the page (ASSUMED: the audit
  list stays far below 5,000 lines; the phase that filters it on the server indexes `TargetUser`).
- **The guards also live in the data layer**: `lib/data/access-people.js` (`updateAccessRecord`, `removeAccessRecord`) reads both lists and hands the
  row to the guard's `record()` (`lib/access/guard.js`), which applies `revokeProblem` and `disableProblem` (`lib/access/grants.js`): you cannot change
  your own roles or turn yourself off, at least one Super admin remains, and an Admin never touches a Super admin or Admin row. A refusal is
  `AccessDenied` in words and nothing is sent. A role already gone is "already", not an error; a grant given twice is "already has this access".
- **Every change is one audit line** (`add-user`, `grant` (also an extra switched), `revoke`, `disable`, `enable`), written by `lib/access/people-ops.js`.
- **`core.js` is at its 600 lines**: the two changes it took (the request function's own abort signal, and `currentAccessGuard`, the guard's getter)
  are on lines that already existed. New calls go in `access-people.js` or a part of their own.
- **Tailwind reads every word under `migration/`**: the People files use lists (`ul.rows`), not table markup, and keep class words out of comments;
  the participant page's rules are unchanged (`npm run test:bundle`). A component's name must not be a retired list's title (`AdminUsers` was one:
  `scripts/test-shown-names.js`), so the tab's screen is `AdminPeople`.

## Rules from Prompt 21, Phase 3 (clients, sessions several a day, the team; keep them holding)

The report is [RELEASE-21C.md](history/RELEASE-21C.md); the steps, [DATA-FLOW.md](DATA-FLOW.md#a-clients-sessions-and-team-prompt-21-phase-3). **None of it
has met SharePoint Online**: QA-TESTING.md items 229 to 236. Boards 5 and 6 of the approved wireframes.

- **Schema version 6**: `PMSClientSessions` gains `StartTime` (text `HH:mm`), `Sequence` (a number: its place among its client's sessions that day, in
  the order they were planned), `Period` (text, like `FY27-Q2`) and `PlannedDate` (when an Admin planned it, ASSUMED: the brief names the column, not
  what it holds). A session's title is SharePoint's own `Title`, where the data layer has always written a session's id: a title equal to the id
  reads as none (`sessionTitle`, `lib/access/people.js`). Every read of the sessions names the four, so a site of version 5 stops with PMS-LST-011
  until Setup has added them. **Nothing new is indexed**: the brief marks `Period` as indexed, and the rule is exactly what a recorded request
  filters on (`scripts/test-schema.js`); the Leadership dashboard (Phase 5) indexes it when it filters on it. `PMSClients.Industry` and `Region` and
  `PMSGuestList.GuestGroup` are left to Phases 4 and 5: no screen of this phase uses them.
- **A session's id is opaque.** A planned one is `<slug>-<yyyy-mm-dd>-<hhmm>` (`plannedSessionId`, `lib/admin/session-plan.js`), built once; when
  SharePoint refuses it as a duplicate the data layer tries `-2`, then `-3`, up to `-9` (`planSession`, `lib/data/planning.js`). An existing id,
  `<slug>-<yyyy-mm-dd>` or older, keeps working everywhere. Nothing reads a date or a time out of an id: QR codes carry a code's own id, results and
  exports group by the session's id and only make a file name safe with it. An id is up to 58 characters now (51 before), so a read by many session
  ids takes 15 to an address (`NAME_SOURCE_SESSIONS` in `lib/admin/admin-results.js`, `SESSIONS_TO_A_READ` in `admin-clients.js`; 20 of the longer
  ids made 2,013 characters on the real site's address).
- **The period** of a session is worked out from its date and `PMSAppSettings.FiscalYearStartMonth` (empty reads as June) when it is
  planned (`periodOf`): the fiscal year is named by the year it ends in, a quarter is three months from the start month (June: Deloitte's fiscal year
  runs 1 June to 31 May and is named by the year it ends in, FY27 = June 2026 to May 2027; confirmed from Deloitte's published FY2026 results, year
  ended 31 May 2026, on 16 Dec 2026, Prompt 67). A session made
  before version 6 shows its date's period.
- **A client's page** (`admin/ClientWorkspace.svelte`, opened by **Sessions and team** on Clients) has the client's **Sessions**
  (`ClientSessions.svelte`: date and time, title, period, label, team; the latest day first, a day by start time, "1 of 2 today"), **New session** (a
  date and a start time; a title when the client has another session that day; "Use the client team": on, the client's team covers it; off, the
  team form opens on the new session) for a person who may create clients and sessions (`clients.manage`), and the **Client team**
  (`ClientTeam.svelte`, `lib/access/team.js`): Producer, Designer or Leadership, among the people registered (and active) under People only, for the
  whole client (one row) or for selected sessions (one row each, with the client named on it), a Designer's "may also edit activities"
  (`content.edit`), and Remove with `loseWords`; each change one audit line (`grantRole`, `removeRole`); Add and Remove for `team.assign` only (an
  Admin, a Super admin; not the PIN's legacy admin, which has nothing about people).
- **Planned, Live and Ended** are labels of the existing Status values (`stageOf`): Ended when `completed`; Live while it is the session
  `PMSAppSettings` names; Planned otherwise, a session that was visited and is no longer the live one included (ASSUMED).
- **The Admin plans, the Producer starts.** Making a session is `clients.manage`'s alone (`LIST_WRITES.sessions.create`, no longer `events.run`).
  Today offers the client's sessions of the day when one was planned (`daySessionsOf`, `sessionChoiceWords`) and its Go live is the data layer's
  `startSession` (`startPlannedSession`): the session keeps the activities it was planned with (until Prompt 52, Phase 3, the ones added since joined it), the codes nobody scanned for the session it replaces stop
  working, and the settings item names it. It is the only thing that makes a planned session live, and only a person with `events.run` may press it
  (a Producer, a Super admin, the PIN's legacy admin): an Admin is told who may. With nothing planned for the client that day, a person who may plan
  as well as run goes live as before (`activateClient`, the day's session `<slug>-<date>`), so that an existing admin's day does not change until
  the switch-over; anyone else meets the blocker "No session is planned for <client> on <date>." (`evaluateReadiness`, `mayPlan`).
- **One session is live at a time** (`PMSAppSettings.ActiveSessionId`): a known limit of this release, not solved. The client's page says it, and
  Today says what going live with another session does (`oneLiveWords`); starting one ends nothing.
- **A client's several open sessions**: the confidence check may not be deleted while any open session of the client asks it (`checkDeleteRefusal`
  takes them all; Content reads the client's sessions by `ClientId`).
- **Safari sends a date field's change again when it loses the focus**: Today ignores a date pick that did not change the date, so that pressing Go
  live does not re-check readiness under the press.
- **Day one**: existing clients and sessions keep their ids; until a client has a team, only Super admins and Admins see it on the screens Phase 4
  scopes (this phase gives the rows; Phase 4 builds the menus and screens from them).
- **`core.js` is still at its 600 lines**: the two calls are a part of their own, `lib/data/planning.js` (section 14). The Sessions list is a
  `<table>` with a caption and column headers: the word was already under `migration/`, and the participant page's Tailwind rules are unchanged.

## Rules from Prompt 21, Phase 4 (scoping Events, Content and Guests by role; keep them holding)

Every module of the admin page shows only what the person's role and its assignments allow (boards 7, 8 and 10). One rule file, `lib/access/scope.js`, and
one owner registry, `lib/access/owners.js`, both reading the role matrix; the data layer asks the page's guard before it reads.

1. **The menu is the role matrix's.** `TAB_ACTIONS` names the actions that open each tab; a tab shows when the role may at least look at one of them
   (`tabsFor`, `tabAllowed`). Producer: Today, Content, Guests and QR, Results. Designer: Content. Leadership: Results. Admin: Clients and People. Super
   admin: all six. The PIN's legacy admin: all but People, as before the switch-over. An address for a tab the role does not open is not followed (the
   first tab it does open is shown). An Admin has no Today: they plan on the client's page, and Today's words for someone who may not start remain for
   any role that reaches it (this changed Phase 3's `client-sessions.spec.ts` test of an Admin on Today, whose assertion is now that the tab is absent).
2. **View only is shown, not left out.** `contentModes(access, clientId)` gives each of Content's views 'edit', 'view' or 'none'. Editing needs the action
   for the whole client (`can()` with the client); a role that holds a Content action on the client (or one of its sessions) otherwise sees both views to
   read, wrapped in `admin/ViewOnly.svelte` (a notice and a disabled fieldset). DECIDED: the client owns its activities and its brand, so a Designer or
   Producer given one session only looks at them; the extra (`content.edit`) lets a client's Designer edit the activities, never a session's.
3. **A scoped role's requests name only the places it holds.** `reachOf(access)` gives the clients held whole, the sessions held one by one (with their
   clients, shown to read) and the periods; `readQueries(reach, list)` builds the `readLists` queries (the same plain query for a global role, so the
   requests it always sent are unchanged; `where` by id or `ClientId`, fifteen to an address, otherwise); `scopedReader(readLists, reach, readable)` does it for a
   screen that asks for the plain lists (Today) and leaves out a read by id of a session it does not hold. A person with no place reads nothing.
4. **The guard asks before it reads.** `guard.read(list, where)` throws `AccessDenied` for a scoped role that names no place or another's; `guard.learn`
   is told every read's rows, so a session's client and date, an activity's client and a question's activity are known (an activity names its questions).
   `readLists`, `listItems` and `queryItems` ask it first (`lib/data/read-scope.js`, which imports nothing); the participant page and Setup install no
   guard and are asked nothing. A session read by id before its client is known is refused for a client-scoped role: the screens read the client's
   sessions first (Guests and QR does so before it reads the live session).
5. **A write is held to the real client.** `targetOf` takes the client from the body (a section, a session, a code, a guest), or from the owners
   (a question's activity, an option's question, a session's start). An owner not known is `UNKNOWN_OWNER`, a client no assignment names, so a scoped role is
   refused and a global role is not. A write with no body (a SharePoint delete) names nothing and is held to the list, as before: Phase 7 hardens the lists.
   An allowed create tells the owners what it made, so what is made next under it is theirs at once.
6. **Day one.** A client nobody was given to is covered only by a global role: nothing more is needed for Super admins and Admins to be the only people
   who see it.
7. **Buttons show for the actions a role has.** Results offers Live display (`results.live`), Delete session (`results.delete`), the exports
   (`results.export`) and Remove or Restart a visit (`events.run`) only to those who have them, for that session.
8. **A live session that is not theirs.** Today says "A session you have not been given is live" (the status 'elsewhere'); Guests and QR offers only the
   sessions of the clients and sessions the person holds (Prompt 66) and says so in its own words; nothing of that session is read.
9. **A guest's group (schema version 7).** `PMSGuestList.GuestGroup` is optional text, not indexed until a screen filters on it (Phase 5). A paste may
   end a line with a bar or a tab and the group (`parseGuestList`); the form has a group, and `addGuests` takes `{ name, group }` as well as a name; a guest
   with no group is written exactly as before. Guests and QR narrows its list by group. `PMSClients.Industry` and `Region` are left to Phase 5 (the first
   screen that filters on them), so that the lists change when a reader needs them.
10. **Survey feedback.** The question type once shown as "Open text feedback" and, in the exports, "Written answer" is "Survey feedback" on screen and in
    the CSV, the PDF and the PowerPoint; the stored key `open-text-feedback` is unchanged.
11. **Words that Tailwind reads.** `lib/access/scope.js` and the schema's descriptions are read for class names like every file under `migration/`: the
    word "table" in a comment added a rule to the participant page (found by `npm run test:bundle`); say "matrix" or "list" instead.
12. **Request baselines** were translated for version 7's one column by `scripts/schema-baseline/guestgroup-baselines.js` (every recorded suite on
    `dda6eb2`'s tree and on today's, request by request; a fresh recording equal to the translation in all 13), never recorded again.

## Rules from Prompt 21, Phase 5 (the Leadership dashboard and its index arithmetic; keep them holding)

Results is a leader's view as well (boards 9 and 12): `admin/LeaderDashboard.svelte`, from the sessions' summaries, never every answer. The arithmetic is
`lib/results/index-math.js`, the figures `lib/results/dashboard-model.js`, their words `lib/results/metric-words.js`, the summary `lib/results/session-summary.js`.

1. **An index is a ratio.** `indexOf(segment, baseline)` = segment / baseline x 100, null (never Infinity) when the baseline is zero, missing or not a number
   (ASSUMED, open item 3: a ratio, not a difference). The **confidence index** is a group's mean After over the baseline's, with each session's mean
   After taken as a share of its own scale (`meanAfter / scaleMax`, each session weighed by its Afters: `shareAfterOf`; Prompt 67), so sessions on scales
   of different lengths compare by how far up their own scale guests ended, and with one scale in view the scale cancels; the **session index** is a
   session's share over its client's in view; the trend and the change take the same shares; the **priority index** is an option's share
   of first choices (polls with no correct answer, and the option a ranking puts first; options grouped by label, case and spaces aside) over its share in
   the baseline; **change** is now minus the period before (Prompt 67: as many quarters as the window, just before it), in points; the **pooled shift** is every paired guest's (After - Before) as a share of their
   session's scale (`confidence-shift.js`'s divisor); **moved to confident** adds the sessions' counts. **Low sample** is under `PMSAppSettings.MinSample`
   (10 when empty, ASSUMED); a low figure is shown and marked, never hidden (the manager's choice, QA item 278).
2. **The baselines.** All-client average (the default: every summary the person may read, in the same days), the quarter before (Prompt 67: the period
   before, the window moved back by as many quarters as it covers: `baselinePeriods`), the same quarter last year (each quarter in view moved back four),
   one chosen client; a session is in the quarter of its day (`periodFor`). Quarters come from `FiscalYearStartMonth` (June when empty) through `periodOf`,
   `periodRange` and `periodsBetween`. A person who holds one client sees its index against itself, 100 (ASSUMED: the baseline is what they may read).
3. **The dashboard reads summaries.** `PMSSessionSummary` (schema version 8) holds one item for each session, keyed by the session's id: its totals, the
   check's counts and means, and SummaryJson (title, time, writer, the paired means and scale, moved, the Before and After steps, first choices, kinds of
   question, guest groups, feedback themes and up to five comments with their author). Its numbers are the leader report's (`buildLeaderReport`, first
   answers only): nothing is counted twice. `readDashboard` sends two requests, the summaries and the clients, whatever the answers
   (`scripts/test-leader-dashboard.js`: 10,000 answers cost what none do).
4. **A summary is written when a session ends** (Today's End session, after the session is ended: one read of the leader report's records and one write,
   made or written over; a failure ends nothing and says to Rebuild) **and by Rebuild** (the dashboard, for ended sessions without one, for a person who may
   run sessions: each costs the leader report's reads of that session and a write; it says so before it starts). Delete session removes the summary too.
5. **Each person reads their scope.** By `ClientId` for the clients held whole, by AppId for the sessions held one by one, by `Period` for a Leadership
   period (the quarters it touches, the days outside it dropped in the page); a global role reads the list whole. The read check (`owners.js`) refuses
   anything else before a request is sent. A Producer sees the same dashboard, limited to their clients.
6. **Results has two views.** `admin/ResultsTab.svelte`: Dashboard and Sessions; a role that runs no session (Leadership) opens on the dashboard, every
   other on Sessions as before (this changed Phase 4's `role-scoping.spec.ts` test of Leadership's cards, which now opens Sessions first). Only the view
   shown is mounted.
7. **The board.** Filters (Prompt 56: one panel behind a Filters button, its choices waiting for **Apply filters**: Period, a choice of FY, Q1 to Q4, Month, Custom; Compare with; Clients; Industry; Region; Facilitator, the summary's writer,
   ASSUMED; Activity type; Guest group; Minimum sample; Hide names), Save this view (kept while the page is open: nothing is kept in the browser between
   loads, ASSUMED), Reset, Export report (one CSV row a session, through `csvCell`); the headline sentence built from the numbers; six tiles; the index by
   client against a line at 100; the trend of the four quarters up to the one in view, each against their mean (ASSUMED); By client with an arrow that opens
   the client's sessions in place, each with its own Export; the priority index; the steps Before and After (the most common scale); Survey feedback themes
   and comments. **Every figure has an i button** (`admin/MetricInfo.svelte`: hover, focus or a press shows the formula, meaning and example; Escape hides
   it), worded once in `metric-words.js`.
8. **Names follow decision B.** Comments show names, with **Hide names** giving Guest 1, Guest 2; `HIDE_NAMES_BY_DEFAULT` (one setting) turns the default
   round; a role without `results.names` never sees a name.
9. **Industry and Region** (`PMSClients`, version 8) are optional text the dashboard filters by in the page: not indexed (the index rule: exactly what a
   recorded request filters on; the summaries' `ClientId` and `Period` are). `PMSClientSessions.Period` stays unindexed: the dashboard filters the
   summaries, not the sessions.
10. **Request baselines** were translated for version 8 by `scripts/schema-baseline/summary-baselines.js` (every recorded suite on `ca3a16b`'s tree and on
    today's, request by request; a fresh recording equal to the translation in all 17); Delete session's removal of the summary amended
    `test-session-delete`'s with `--amend --code`.

## Rules from Prompt 21, Phase 6 (polish; keep them holding)

1. **Hide names is one switch for every Results surface.** `admin/ResultsTab.svelte` holds it, kept while the page is open and starting from
   `HIDE_NAMES_BY_DEFAULT` (decision B's one setting), and gives it to the dashboard (the Filters panel's Privacy, which acts at once) and to Sessions (the head, beside Refresh). With it on,
   everyone in a session is "Guest 1", "Guest 2" ..., numbered in the order they joined (`withNamesHidden` in `lib/results/participant-names.js`, the one
   rule that names a participant): the Sessions rows and each chart's names (`resultRows` and `namesFor` with `{ hide }`), and the leader report's pages,
   comments and answers to removed questions and All answers (CSV) (`buildLeaderReport(records, { hideNames })`, which adds `NAMES_HIDDEN_NOTE` to its notes
   and says how people are shown above What participants said). A role without `results.names` never sees a name and is not offered the switch. The wall,
   the Live display's PDF and PowerPoint and the summary CSV have no names at all, so nothing there changes; `COUNTING_RULES` is unchanged.
2. **A person turned off while the page is open is stopped.** The admin page reads the access again (`resolveAccess(..., { refresh: true })`, the
   requests of sign-in) when a tab is opened or the page is shown again, at most once every `RECHECK_AFTER_MS` (five minutes, ASSUMED: a normal visit asks
   nothing more). When `lostAccess` says `turned-off` (disabled) or `role-removed` (no current role, an end date passed, the row gone), the write guard
   gets `withoutGrants` (every write refused) and No access says what happened (`noAccessWords`). The site owner never loses access (decision I). A changed
   role changes the menu; a read that fails leaves the page as it was. A guardrail: Phase 7's list permissions are the boundary.
3. **The dashboard's empty states** (`emptyStateOf` in `lib/results/dashboard-model.js`, shown instead of the filters and figures). A person given no client,
   session or period: "No clients to show yet", and nothing is read (in practice such a person meets No access at sign-in, since `grantsOf` drops a row
   that names no place). No summary: "No session has ended yet", or "No summaries yet" when ended sessions wait for Rebuild. A session that ended with
   nobody answering reads "None yet" and "Not measured", never NaN.
4. **The words.** Rebuild asks with `rebuildQuestion` (nothing about requests); Export report saves `dashboardFileName`'s
   "dashboard-fy27-q2-2026-10-29.csv", named like the other exports. "Survey feedback" is the word wherever the type is shown (Phase 4); the stored key
   `open-text-feedback` is unchanged.
5. **The participant page did not change** (`PHASE_21F` in `scripts/bundle-budget.js`: +0 B and the same Tailwind rules).

## Rules from Prompt 21, Phase 7 (hardening; keep them holding)

1. **The access lists' own permissions are a site owner's, by hand.** `lib/setup/list-permissions.js` names them: `PMSUsers` and `PMSRoleAssignments`
   written only by the group "PMS access managers" (the Super admins and the Admins, who give team roles) and the site's owners, read by the members;
   `PMSAuditLog` taking new lines from the members through a permission level "PMS add only" (View, Add, Open; no Edit, no Delete). Setup's plan ends with
   those four steps (`permissionSteps`, shown by `setup/PlanView.svelte`) and **changes no permission itself**; its self-test reads each list's
   `HasUniqueRoleAssignments` and role assignments (`permissionProbe`, two GETs a list, no item) and says what differs (`permissionFindings`). The names,
   and that the owners' group's name ends in "Owners", are **ASSUMED** until tried on PCOE (QA item 263).
2. **The separation between clients in the content lists is the app's.** Producers and Designers must write the content, session and answer lists to do
   their work, and SharePoint's permissions are per list, not per client: someone who calls SharePoint's REST address by hand can write another client's
   items there. The page refuses it (`can()`, the write guard, the read check); only a server component between the page and the lists could hold it
   against a person who goes around the page. Written down in [SHAREPOINT.md](SHAREPOINT.md#who-may-do-what).
3. **Every reader of a session's answers asks the read check.** `readAnswers` (so `readSessionResponses`, `readSessionResponsesChecked` and the leader
   report), `listSessionParticipants` and the Live display's `readLiveFeed` call `askRead` in `lib/data/responses.js` (the guard's `read`, as
   `read-scope.js` asks it for the plain reads) before any request; a session the person does not hold is `AccessDenied` and nothing is sent. The
   participant page installs no guard, so nothing is asked there. `getParticipantResponses` (by a visit) and the QR scan's reads are the participant
   page's and are not checked.
4. **History of changes** (`admin/AuditReview.svelte`, opened from People) is a Super admin's alone (`audit.view` in the matrix: Super admin Yes, every
   other role no; an Admin keeps a person's own history on their page). It reads `PMSAuditLog` once and writes nothing; `lib/access/audit-review.js`
   filters it by what was done, by a person (who did it or to whom, by name or email) and by days, newest first, 50 to a page, and never shows a detail
   that looks like an answer.
5. **The participant page** grew by the read check alone (`PHASE_21G` in `scripts/bundle-budget.js`: +28 B gzip, allowance 100 B, the same Tailwind
   rules, the 450,000 B ceiling not raised).

## Rules from Prompt 22 (the shift by client, the reporting settings, Industry and Region; keep them holding)

1. **The shift by client and by session is `shiftOf` and `movedOf` of that group.** `lib/results/dashboard-model.js` gives each `byClient` row and each
   of its sessions `shift` (`shiftOf(mine)`, `shiftOf([each])`), `moved` (`movedOf`) and `shiftLow` / `movedLow` by the tiles' rule (the shift low on its
   paired guests, moved on those who started not confident; nothing measured is not low). No second formula: a client's shift is weighed by its paired
   guests, never a plain mean of its sessions' percents (`scripts/test-index-math.js` catches that mutant through the oracle). **The shift is the change
   on the scale itself: it is not compared with the baseline and ignores "Compare with"** (the i words say so).
2. **The screen.** The card is **Confidence index and shift by client**: under each bar "Shift +24%", "8% moved to confident" and "16 of 20 guests
   answered both" (`shiftWords`), with "Low sample (n = x)" beside a low figure, which is shown, never hidden; the same in each client's row and each
   session's. Two i buttons (Confidence shift, Moved to confident) head the column. Bars are `aria-hidden`; every figure is text. Each i button's words
   have an id of their own (`MetricInfo`, `$props.id()`).
3. **The headline** adds "Guests moved N% up (or down) the scale (X to Y), and P% of those who started not confident ended confident." only when the
   shift is measured; X and Y are the paired guests' means (`pairedMeansByScale`); when the sessions in view use scales of different lengths, each
   scale gives its own, "2.0 to 3.0 on the 5-point scale and 4.0 to 5.0 on the 7-point scale" (the manager's choice, QA item 278); "low sample" joins them when the shift tile is low. **Export report** adds `Shift %`, `Moved to confident %`,
   `Guests answered both` for the client and `Session shift %`, `Session moved to confident %`, `Session guests answered both`, whole numbers.
4. **Region** filters like Industry (`filters.region`, `filterOptions().regions`), in the same Filters panel (Prompt 56: every filter is in the one panel; there is no "More filters").
5. **The reporting settings are a Super admin's alone** (`settings.manage`: Super admin Yes, every other role no). Reporting settings
   (`admin/ReportingSettings.svelte`, a dialog opened from the dashboard since Prompt 56, its two questions the page's own dialogs) sets `FiscalYearStartMonth` (January to December) and `MinSample` (a whole number, 1 or
   more; empty means 10) with `updateAppSettings`, and writes one audit line (`settings`: who, the old value and the new).
6. **A client's Industry and Region** are set in Clients' drawer (**Add client**, **Edit client details**; Prompt 52: Industry is one of Deloitte's six,
   `INDUSTRIES`) by whoever has `clients.manage`; plain text, trimmed, spaces single, at most 60 characters, empty allowed (`lib/admin/client-tags.js`);
   one audit line (`client`). They show under the client's name in its workspace, on its Clients row, its dashboard row and in Content (to read). (Until
   Prompt 52, Phase 4, the client's page had an About this client card for them.)
7. **The guarded columns.** `FIELD_WRITES` in `lib/access/access-matrix.js` names the columns a list's rule does not decide alone: the two settings need
   `settings.manage` (the settings item takes the live session from a Producer), Industry and Region need `clients.manage` (a client takes its brand from
   a Designer). The write guard asks it, and `lib/access/field-values.js`'s value rules, before anything is sent: another role is `AccessDenied`, a value
   out of range is refused in plain words (`invalid-value`). The participant page and Setup install no guard and write none of these columns.
8. **What a new fiscal start month moves.** At once: the dashboard's year and quarter chips and the days each covers, which sessions are in view (by
   date), the all-client and one-client baselines, the tiles, the index and shift by client, and the quarter of every session planned after; since
   Prompt 67 also the trend by quarter, a client's change and the quarter-before and same-quarter-last-year baselines (each session in the quarter of
   its day, `periodFor`). Kept: the `Period` stored on each session when it was planned and copied into its summary, so the Fiscal year list and a
   Leadership period's reads keep the old quarters. The confirmation
   says both; the dashboard's Rebuild cannot move them (it writes only missing summaries and keeps a session's stored Period), so the screen offers
   **Move stored quarters** (`moveStoredPeriods`: each session's Period, each summary written again whole), only on the person's second yes.
9. **The participant page does not change**, to the byte (`PHASE_22`: +0 B, the same Tailwind rules); the admin page within its allowance.

## Rules from Prompt 23 (Art of the Possible and a guest's picture; keep them holding)

1. **Every formula is in `lib/results/aop-math.js`.** Results, the Live display, the exports, the summary and the dashboard call it; none has a copy. Low 1, Medium 2, High 3. `aligned` is the mean for a criterion that `favours`, 4 less the mean for one `against`, and none for `none`. `opportunity` = ((the mean of aligned) - 1) / 2 x 100. The band is High at 200/3 or more and Low under 100/3, on the unrounded number. `agreement` is the mean of the largest count / n; under 60% is a split (ASSUMED).
2. **First answers only, box by box.** A box counts its first rating; one the first answer left empty takes the guest's later answer. A sub-process nobody rated is not in scope.
3. **The pooling rule.** People are a client's, so each client's most recent session with the question gives its people, and clients add. A criterion's average pools by guests, by its name.
4. **Rows are options; criteria are `Criteria`.** A row's name is `Label` and its people `OptionValue`. A criterion's id is made once and never reused. Limits are `lib/schema/aop-rules.js`, asked by the screen and the data layer. An edit never deletes a rating.
5. **A picture is personal data.** It shows on Guests and QR, in the guest's own greeting, and in Results' people lists and who said High, and nowhere else: never on the wall, never in a file. `withNamesHidden` removes it. Its file name holds no name of a person. It goes with Remove picture and with Delete session, and each change writes an audit line with the guest's id, never the image.
6. **Colour.** Ratings are one blue ramp with the letter; red, amber and green are only the band, with its shape and word.

## Rules from Prompt 24 (the Activities hub's states and moment; keep them holding)

1. **States are visual only.** `activityStates` decides who is locked, as it always did; `done`, `progress` (some answers), `ready` (none yet; an empty activity too) and `locked` only say how an activity looks. `next` is the first unfinished activity with questions. A state is never colour alone: each has a word, an icon, and its place in the accessible name.
2. **The looks use existing tokens.** Done is `--success` mixed into `--bg-top`, in progress `--progress`, ready the glass `--surface`, locked `--action`. The ring sits on its own `--bg-top` disc. `scripts/test-hub-look.js` holds 4.5:1 for text and 3:1 for icons across every hue.
3. **The moment is a pure plan.** `lib/participant/hub-moment-plan.js` compares the last hub with this one by activity id. Only a change to done (from in progress or ready) and from locked to ready make beats, and every activity done once one has just been stamped. The first drawing, a reload and a new, removed or renamed activity make none. The last hub is in memory, by track, and never stored.
4. **Nothing waits for it.** A pill's paint may hold its old look until its beat; what it does when tapped and what a screen reader hears is its real state from the first frame. Leaving the hub clears every timer.
5. **The times.** Stamp 400 ms, journey line 580, unlock 360 ms after its stamp, ready pulse 1,150; every beat but the pulse's rings ends within 1,400 ms. Lengths are `TOKENS.hub` in `lib/motion/motion-plan.js` and `--motion-hub-*` in `motion-tokens.css`. Movement is transform and opacity only, but for the check, which draws. Nothing loops.
6. **The levels.** `full` has everything. `reduced` is a 150 ms fade, `none` an instant change, with no particles, sweep, shake or pulse in either. The device's reduced-motion setting is `none` (Phase 8's rule). Sound is the Sound switch's alone: reduced motion does not silence it.
7. **The cues are data.** `stamp`, `unlock`, `locked` and `allDone`, all in C major, are in `lib/effects/sound-cues.js`. The hub asks `effects.ts` for a moment (`hubStamp`, `hubJourney`, `hubUnlock`, `hubLocked`, `hubAllDone`) and never names a cue. No sound file.
8. **The sparks.** `sparkPlan` in `lib/effects/confetti-plan.js`: 6 from the check, 12 from the shackle, at most 24 live, on the one overlay; none below `full`. All-done's one medium burst is confetti and is outside that cap.
9. **A locked tap is a "not yet".** A shake, a knock and a polite line, no red; a second tap within 400 ms does not stack.

## Rules from Prompt 26 (speed, paging and scale; keep them holding)

- **A screen reads one page and a small index, never a list's every row in full.** People, Clients, Results sessions and the dashboard's clients show 5 to a page, Guests 20, History 10: one constant each (`PER_PAGE`, `lib/common/paging.js`). A Results card reads its session when opened. `$skip` is never used for list items.
- **Plain rows.** Only a read by `AppId` (or a removal's read of an answers item) asks for the version. Never a blind overwrite where a version was asked for.
- **A change of screen reads nothing on the participant page** while what is held is fresh (`hubRead`). A look at the server is one request.
- **Memory only.** What a page holds of a read is in its memory (`lib/admin/list-cache.js`), and any write of its own clears it. No answer or name in `localStorage`.
- **A style's comment does not ship** (`migration/svelte.config.js`): comment a component's CSS as much as it needs.
- `npm run perf` and `npm run console:errors` before a change that reads or writes.

## Rules from Prompt 27 (the PMS groups and Apply; keep them holding)

- **The matrix is `GROUP_MATRIX`** in `lib/setup/list-permissions.js`, settled with the owner. Participants hold nothing on the five secret lists.
- **Apply only adds:** rehearsal first, grants on a copy of what was inherited, grants added to a list with its own permissions (nothing removed there), a list where a PMS group holds another level left alone, never a whole library, and on the site itself nothing but "PMS site entry" for the four groups. Only **Remove the site's groups** takes anyone away, and never the site's owners or a PMS group.
- **The admin page changes no permission.** It changes who is in PMS access managers, PMS staff and PMS leadership only for a Super admin, only with Setup's switch on, only the difference (`syncSiteAccess` in `lib/access/site-access.js`), and the write guard refuses any other group (`LIST_WRITES.sitegroup`, the ids it learned). It reads the groups' row and members only when asked, so sign-in and a person's page cost no more requests.
- **Each copy has its own groups**, named with its list prefix (`groupNames`, `prefixOf` in `lib/setup/list-permissions.js`); its row holds their ids and titles, and nothing on the admin page names a group by a fixed title.
- **`desiredGroups` is the one rule** of who belongs where. The groups' ids are in the settings list's `site-groups` item, never in a page.

## Rules from Prompt 28 (the email about an access change; keep them holding)

- **Unticked every time.** "Email them about this" (`admin/EmailBox.svelte`) starts unticked whenever its screen, form or confirmation opens, and nothing stores it.
- **No address is typed.** The draft goes to the person's stored email, with a copy to the signed-in account's; neither is asked for.
- **The words are `lib/access/access-message.js`'s**, plain JS held by `scripts/test-access-message.js`: every name, client and role is escaped in the HTML, a draft is never longer than `MAILTO_MAX` and never cut, and a removal or a turn-off has no link. No PIN, QR code or participant link, ever.
- **The change first.** The message appears only after the change has saved (`admin/EmailPanel.svelte`), and a box left unticked costs no request. The app sends nothing: one `access-email` audit line per press of Open email draft or Copy message, none for showing it.
- **Only those who may give a role** (`team.assign`) see the box or the message.

## Rules from Prompt 32 (your role beside your name, the admin page on the whole laptop screen; keep them holding)

- **The words of who you are come from `identityOf`** (`lib/access/identity-words.js`, held by `scripts/test-identity-words.js`), made from the access the page already read: no request for the chip, the Your access popover or the welcome strip. A PIN sign-in has no chip. "Ends" shows within `ENDS_SOON_DAYS` (14); the popover names the person, never their email.
- **The welcome strip's one memory** is `localStorage` under `pms.welcome.<hash>`, read and written in try/catch; when storage is blocked it shows once in each tab. Nothing else of a person is stored.
- **No container is capped.** The admin page runs edge to edge with the gutter `clamp(1rem, 2vw, 2rem)`; running text is at most 72ch. (Prompt 39: the bar is one 56 px bar at every width, in the look (`styles/admin/look.css`); see its rules.) `scroll-padding-top` clears the bar, with room for the 9 px ring.
- **Each tab's columns start at 1,100 px**, by CSS grid, and below it the tab is as it was: Today's three zones (Controls sticky, End session always in view), People's person and Clients' client beside the list, Guests and QR's names and codes, Results' open sessions and the narrow list of the others, the dashboard's charts beside the By client rows. Content's two views were side by side already.
- **A column moves nothing's order.** What a test or a screen reader reads first stays first: Results keeps the open (newest) session on the left, and the card after a delete is found by its session, not its place in the page.
- **Colours only from `styles/admin/tokens.css`**, each pair with its contrast test (`scripts/test-admin-today.js`). The participant page's bytes do not change (`npm run test:bundle`): a comment's word such as "table" in a new admin file can add a Tailwind rule to it.
- `scripts/migration-tests/admin-wide.spec.ts`, `people-wide.spec.ts` and `identity-chip.spec.ts` hold the sizes 1366 by 650, 1440 by 780, 1536 by 740, 1920 by 950 and 683 by 700.

## Rules from Prompt 33 (the admin page explains itself; keep them holding)

The whole-panel rules. Each tab, sub-view, form and dialog of the admin page keeps them; `scripts/migration-tests/admin-review.spec.ts` reads every tab
against them at 1366 by 650, 1920 by 950 and 683 by 700, and `admin-explains.spec.ts` holds the parts below.

1. **One page pattern.** A tab's title line is its icon, its title, one plain sentence on what the tab is for, and at most one main action, on the right,
   in the deep green (`.btn--primary` is `--adm-green`). Under it, the work in the order it is done.
2. **Name the thing being changed.** A form, panel or dialog's title says the verb and the object, with the owner: "Add a session to Kroger", "Edit
   client details: Kroger", "Add a team member to Kroger", "Remove Admin from Mathur, Pulkit?". Its buttons repeat the verb: "Add session", "Save
   client", "Save brand", "Save question", "Save activity"; never a bare Save, OK or Submit.
3. **Show where you are.** Inside a client, a person or a part of Content, a breadcrumb (`admin/ui/Breadcrumb.svelte`) names the way there, every part
   but the last a button back.
4. **Show the steps** only where a task has an order (Guests and QR): numbered, the current one marked in words ("Do this now") and with its border,
   a done one with a check and a line of what was done; a step that cannot work yet is disabled with its reason beside it (aria-describedby).
5. **Fold what is not the main job** (`admin/ui/Fold.svelte`): a header button with aria-expanded and aria-controls (chevron, icon, title, a count or
   one-line summary, Show or Hide in words), the panel `hidden` while closed so Tab skips it. It starts closed on every visit: open or closed is held
   in the component alone, never stored. Folding reads nothing new; what is inside is read as it was.
6. **Icons** (`admin/Icon.svelte`, one 24 px grid, round caps, one of each; since Prompt 38 a 1.75 stroke and the table in `admin/icons.js`, see "Rules from Prompt 38"): plus adds, the pencil edits, the round
   minus (`minus-circle`) removes one grant, the bin (`trash`) is only for deleting a whole record, the chevrons fold, the eye shows or hides, the
   clock is history, the arrow goes back, the printer prints, the download arrow downloads, copy copies, the check is done. An icon beside words is
   aria-hidden; an icon alone is an `IconButton` with an aria-label naming what it acts on and a tooltip on hover and focus, 44 px.
7. **Empty states teach**: what the list is for and the button that fills it ("No sessions yet. Add the first one for Kroger with Add session.").
8. **Alignment**: gaps of 8 px steps (16 inside a card, 24 between sections), labels above their fields, a form's footer right-aligned with Cancel then
   the main action last, no sideways scroll, targets 44 px.
9. **Plain words**: no new help line longer than one sentence; a word of the code ("slug", "track") is replaced by what it means.

- **Roles for all clients are switches** (`admin/RoleSwitch.svelte`): role="switch", aria-checked, the name "Super admin for all clients: on", the
  state in words beside the track. On grants at once (the same `grantRole` the buttons called); off opens the confirmation that names the person and
  the role and removes as Remove did. A guard (`revokeProblem`: your own roles, only a Super admin, the last Super admin) disables the switch and
  shows its words beside it; nothing is hidden. There is no Undo: a removal deletes the role's item.
- **Remove a client role, a team entry or a grant** with the round red minus (`IconButton`, `--danger` and the icon's own shape), labelled "Remove
  Producer for Kroger from Aedla, Rajeshwar"; the confirmation still comes first.
- **The participant page does not change** (the same bytes: `npm run test:bundle`, `PHASE_33`); the Live display, the print sheet and the PDF do not
  change. New colours only as pairs of `styles/admin/tokens.css` with their contrast test (`scripts/test-admin-today.js`). (Prompt 34 lifted this for the
  Live display, the wall, the summary pack and the leader report; the print sheet is still as it was.)

## Rules from Prompt 34 (Live results, the PDF and the PowerPoint in one look; keep them holding)

- **The files' colours are written once**, in `lib/exports/report-look.js`: each one named after the admin token it equals, and
  `scripts/test-admin-today.js` fails when a value and its token differ. No file draws a colour of its own. The charts in a file take
  `packPalette(look, palette)` there: Light, the top choice deep green, the rest lime (each bar has its value written beside it), the correct
  answer link blue with its tick and "Correct", a green ramp; Dark, as the wall.
- **No client colour in a file or on the wall.** The client's name and logo keep their places; the logo sits on a white plate.
- **Dark or Light** is chosen on the Live display (Wall, for full screen; Packs, for the PDF and PowerPoint) and held for the visit only: nothing
  is stored. The wall starts Dark, the packs Light. The leader report, a printed A4 document, is Light only.
- **The wall's minimums:** words and figures 7:1 or better on black (white and lime; `WALL_PAIRS`), on white 7:1 for words and 4.5:1 for the hero
  figures (`LIGHT_WALL_PAIRS`); at 1920 by 1080 each hero figure 96 px or more and every label 28 px or more (`live-display.spec.ts`). The wall
  changes only colour, type, outlines and spacing: `present-fit.js`, the polling, held names and the not-ready states are as they were.
- **Emphasis only where a template puts it.** A chart's headline is written as parts in `lib/results/results-chart-model.js` (`headlineParts`):
  a figure is bold, the measure's name ("top choice", "Most people", "top answer", "support score", "Average") has the 4 px sky line under it, one
  at most, and an answer, a label, a word people wrote or a name is always plain. The wall draws them; the same model gives each question its
  `hero` figure. The highlighter (black on lime, 7.9:1: `HIGHLIGHT_PAIR`) is defined but not yet drawn anywhere.
- **The line under the measure is a border**, not text decoration: the one word for a line under text, anywhere under `migration/`, adds a
  Tailwind rule to the participant page. So does `table`: the CSV's icon is `sheet`.
- **No Deloitte mark or image is copied from the reference slides.** The leader report's cover keeps the wordmark it already had.
- **The pack's pages**, one model drawn by both writers: a small upper-case label (SUMMARY, ACTIVITY N OF M), the 28 pt title with a lime bar, the
  cover's figures in an outlined box, outlined cards with a band naming each, "Source: <session> · <n> people" at every foot. A Dark page fills
  its whole PDF sheet and its slide black. Speaker notes, the title, the language and the company are as they were.

- **Results shows one session at a time** (`admin/AdminResults.svelte`): the list of the page's sessions, the one chosen beside it. Its four
  figures come from `glanceOf` in `lib/admin/admin-results.js`, over what the screen already holds (nothing is read for them). Its charts are open
  unless folded, which reads the roster for the guests' pictures as opening them did (for someone who may see names, with guests). **Delete
  session...** is at the foot of the session, never in the list and never beside Live display or the downloads. With its charts open, Results
  may scroll past one and a half windows at 1366 by 650, as People does (the owner's choice; `admin-wide.spec.ts` measures the other tabs).
- **One maker of the session pack**, `migration/src/lib/exports/pack-download.js` (the client's brand, the two libraries, the look): the Live display's Download
  and Results' Downloads both call it. The pack never has names.

## Rules from Prompt 35 (the Art of Possibility on the guest's page; keep them holding)

- **Three level colours, each with a shape and a letter.** Low `#E63A2E` (a chevron down, L), Medium `#F5A623` (a dash, M), High `#3DBB5E` (a chevron
  up, H), in `migration/src/styles/aop-level-tokens.css` on a white well: the one set of colours on the participant page that is not the client's plate
  (the site owner's grant, for this question only). Medium and High are too light for white alone, so every rated box has an edge of its own darker
  colour (3:1 or more); Low's white letter is 19 px bold. `scripts/test-participant-contrast.js` reads the file and fails when a pair drops under its
  floor. The words "Colour shows the rating, not good or bad." stay under the strip (Prompt 42: under the legend).
- **Boxes are 48 px or more, headings are whole words, the page scrolls once.** A criterion heading wraps between words only (Prompt 42: in two lines at
  most, its qualifier in its note); the grid has no scroll
  of its own (only when a guest chose it on a screen narrower than `gridWidthFor`, `lib/participant/aop-view.js`); the strip stays at the top in the
  grid. The view starts from the width and the orientation (`defaultView`), and a choice lasts the visit.
- **The stored answer does not change.** A box changes in place (`setCell`) and `encodeAnswer` stores exactly what Prompt 34 stored
  (`scripts/test-aop-view.js`: random runs of taps against the old copy, and a golden answer).
- **Replaced by Prompt 42:** a tap opens the level menu, and only a choice in it rates the box; there is no press and hold, no tap-to-cycle and no
  Undo (see "Rules from Prompt 42"). Escape still closes the menu and puts the keyboard back on the box; it is never a trap.
- **Motion through the plan only.** Every effect is in `lib/motion/aop-motion-plan.js` (transform and opacity only, each length a token of
  `TOKENS.aop`, a fade at the reduced level, nothing at none) and is played by `lib/motion/motion.ts` (`playEffect`, `flyOff`, `playWave`). No
  more than `MAX_CONCURRENT` (16) things move at once: Clear all flies at most 15 copies, the wave is spaced to 13 or fewer, and many boxes changing in
  one go do not fade their colour. The milestones are 25, 50 and 75 percent rounded up (17, 33 and 49 of 65), each said once a visit.
- **Sound through `lib/effects/effects.ts` only** (`aopRate`, `aopRowDone`, `aopMilestone`, `aopClearAll`, `aopAllRated`; Prompt 42 took out the hold's cue), behind the
  Sound switch, started only inside a tap; the cues are data in `sound-cues.js`, in C major pentatonic, and the rating cues share one 60 ms gate.
- **"Your ratings at a glance" and the thank-you's count are the guest's own** (Prompt 42 took out the hub's mosaic), made on the device (`highestRated`, `glanceOf`;
  `lib/participant/aop-glance.svelte.ts` holds this visit's, in memory): nothing new is stored or sent and no one else sees them.
- **The admin page carries the participant's own rating grid** (Prompt 61; Prompt 35 had put an empty stand-in in its place, and the activity
  preview showed an Art of the Possible activity with nothing in it): `ActivityPreview.svelte` shows it as a guest sees it. No admin build alias
  stands in for a participant component (`scripts/test-boundaries.js`). The participant page may grow by 12,288 B gzip for this prompt (`PHASE_35`).

## Rules from Prompt 36 (the grand finale; keep them holding)

- **One finale, in five acts, over by 4.2 s.** When the thank-you page has checked that every activity is done, `finale()` (`lib/effects/effects.ts`)
  plays the `finale` cue and, at the full motion level only, the petal shower; the page plays its acts through `playFinale` (`lib/motion/motion.ts`)
  from `lib/motion/finale-motion-plan.js`: the hush (a 35 percent veil behind the content, in by 0.35 s, lifted from 3.6 s), the medal (lands at
  1.1 s with a spring, its rays turn once, three rings spread, the check draws itself), the name (rises in from 1.9 s, in by 3 s) and the cards
  (one after another from 2.3 s, each counting up from 0 over 800 ms, final by 3.6 s), the sheen at 3 s, and **Celebrate again** in the afterglow
  from 3.6 s, which replays all of it (sound included) and keeps its place and its focus. Every length is a `TOKENS.finale` token
  (`--motion-finale-*`); every part moves transform and opacity only (the check its stroke); no more than `MAX_CONCURRENT` move at once
  (`scripts/test-finale-motion.js`). Nothing else changed: the per-question, per-activity and hub celebrations are as they were.
- **Replace, not stack.** `EFFECTS.finale` is `{ cue: 'finale', confetti: 'shower' }`; the old `large` bottom bursts and their tests are gone,
  and `CONFETTI_SIZES` is small and medium. The shower is `showerPlan` (`lib/effects/confetti-plan.js`): small bursts from just above the top
  edge, aimed down, in three waves (a curtain sweeping left to right from 0.35 to 1.5 s, a full-width fall from 1.2 to 3.6 s, a fall over the
  middle from 2.4 to 4.2 s) and an afterglow of about six slow petals a second until 7.5 s; everything is gone by 11 s (at 60 frames a second, and
  in WebKit here at about 40). It is fired on the one
  overlay through canvas-confetti, which the page already carries (no new library), in petal and ribbon paths (each with its own matrix, so
  nothing is measured at run time) and discs, in `showerPalette` (the confetti palette, a pale lime and a warm pale yellow; never red).
- **The caps.** Never more than 160 pieces alive (90 below 560 px). The library ages its pieces by the frames it draws (60 a second at most), so
  the cap is kept in those frames: `showerGate` counts the overlay's frames as the library clears it for each, and lets a burst in only if what is
  still alive and the burst fit. A slower device, whose pieces live longer in seconds, gets fewer new ones; a hidden tab draws no frames and gets
  none. A piece crosses the screen in about its life, so what the cap counts is on the screen. A burst is fired only while the motion level is still
  full, so the governor stepping down mid-way stops the shower; the overlay goes when its last piece has fallen.
- **Each motion level.** Full: all of the above. Reduced (the governor has stepped down): no shower, veil, rings, turning rays, rise or count-up;
  the medal (its check drawn), the name and the cards fade in together in 200 ms, **Celebrate again** shows at once, and a still garland of petals
  (one CSS element along the top of the card, in pale lime and pale yellow) shows at once and is gone after 6 s. The medal keeps 1.5 rem
  above and below it, so its rays never reach behind the headline's words. None (the device's reduced motion, the client's switch,
  `?motion=off`): the final state at once, no garland. Sound, if the guest turned it on, is the same at every level. Brand Studio's preview shows
  the final state with the garland held still, no motion and no sound.
- **Never in the way.** The overlay is `pointer-events: none` and `aria-hidden`; the veil is behind the content, never over a button; nothing
  moves the layout (layout shift 0) and no long task starts it. The page says once, in a status line, "All activities done. Thank you, <name>!";
  the heading keeps its name and focus (`focusHeading`), and each card's sentence is one line of real text ("5 of 5 right on the first try").
- **No flashing** (WCAG 2.3.1): the page's average luminance, sampled about every 100 ms, changes by 0.1 or more at most twice in any second
  (`scripts/migration-tests/finale-perf.spec.ts`, which also writes the frame strip and the frame rate at 4x slowdown to `test-results/finale/`).
- **The cue.** `finale` (`sound-cues.js`, `max: 4.6`): a swell of noise whose band rises from 500 to 3,600 Hz (a noise note may have a `filter.to`),
  a C5 E5 G5 C6 bloom 60 ms apart at 1 s, then 14 bells from C major pentatonic about every 200 ms from 1.4 s, fading by 10 dB from -14 dBFS
  (the brief's -24 left the cue 10 dB under every other), each 0.55 s long; nothing in the afterglow.
- **The budget.** The participant page may grow by 4,096 B gzip for this prompt (`PHASE_36`); it ended 21 B under it, so the next change to that
  page will need room found first. The medal's ink on its lime and the cards' words on white are held to 4.5:1 (`scripts/test-participant-contrast.js`).

## Rules from Prompt 38 (the admin page, calm and premium; keep them holding)

- **Every screen answers "are we ready, and what next" first**, shows the one next action, and folds the rest with a line of what it holds now
  (`.adm-fold` and its `.adm-fold__summary`): advanced settings, history, filters, bulk tools, passed checks and danger actions. Nothing is folded
  blind.
- **The palette**: Prompt 38's colours were replaced by Prompt 41's Deloitte green (see "Rules from Prompt 41"); its names point at that
  palette. No black bar: the header is the surface with a line under it, and the Deloitte wordmark's letters are ink there.
- **The files keep their own look.** The PDF, the PowerPoint and the leader report draw with `migration/src/styles/look-tokens.css` (`--look-*`),
  which no page loads; `lib/exports/report-look.js` is held equal to it.
- **Type: Open Sans only**, embedded (400, 600, 700). Display 28/36, Title 20/28, H2 18/26, H3 16/24, Body 16/24, Label 13/16 upper case (column
  heads and eyebrows only, never a sentence), Figure 32/40. Running text keeps the 16 px floor of CLAUDE.md rule 9, so Body and Small are 16 px, not
  the brief's 14 and 13. A paragraph is at most 68 characters wide.
- **The grid** (Prompt 39 replaced the 1,280 px cap: see its rules): a 24 px gutter (16 under 900 px); Today is 8 + 4. Spacing only on the scale
  4, 8, 12, 16, 24, 32, 48 (and 6 between a label and its field): `scripts/test-admin-look.js` lints the look (`styles/admin/look.css`). Cards: radius 14, a 1 px
  line, the soft shadow; status goes in a chip, never in a border.
- **Icons**: `migration/src/admin/icons.js`, drawn by `admin/Icon.svelte` (its API as before): one 24 grid, a 1.75 stroke in `currentColor`, round
  caps, no fill, 20 px in the UI and 16 px in a chip. Each icon has one meaning (`admin/icon-meanings.js`, which the page does not carry): Today
  `calendar-check`, Clients `building`, Content `layers`, Guests and QR `qr`, Results `bar-chart`, People `users`, the person `user`, Go live
  `broadcast`, End `stop`, Reopen `refresh`, the participant link `link`, Copy `copy`, Open `external`, the wall `screen`, the confidence check
  `gauge`, Give access `key`, Turn off `power`, History `clock`, Add `plus`, Edit `pencil`, Delete `trash`, Hide and Show `eye-off` and `eye`, Print
  `printer`, Download `download`, Upload `upload`, Restart a guest `rotate-left`, Filters `sliders`, Brand `palette`, Pictures `image`, the question
  types (`radio`, `checks`, `toggle`, `slider`, `podium`, `message`, `matrix`), Move `arrow-up` and `arrow-down` (no more ▲ ▼), and readiness: a
  blocker `alert-octagon`, a warning `alert-triangle`, ready `check-circle`, information `info`, each a different shape. `scripts/test-admin-icons.js`
  holds the table, the meanings and the stroke. An icon beside a word is `aria-hidden`; an icon alone is a button named in words.
- **The sticky bar** (`admin/ui/StickyBar.svelte`): 64 px at the foot of the window, where the screen stands on the left ("Ready to go live", "Changes
  not saved") and exactly one primary action and at most one secondary on the right. A destructive action is never in it. The page leaves room
  under its content; a focused field stops above it (`scroll-padding-bottom`); on an iPad it rides above the keyboard (`lib/admin/sticky-bar.ts`
  follows the visual viewport). Today (Go live, or Show the wall once live), Add session (Create session), Brand (Save brand) and the QR sheet
  (Print) have one.
- **Smart defaults** (`lib/admin/admin-defaults.js`, always editable): a new session is "{Client} · {date}" on the next day the client has no
  session, at the start time the person used last (else 09:00); a new question is Single choice, a list of answers, four rows; a new user's role is
  Producer; the QR sheet is A4 (US Letter where the browser's language says so), 6 to a page. A person's last choices are kept in this browser under
  `pms.prefs.` and a hash of who they are, every read and write guarded (`scripts/test-participant-storage.js` lists it). A new session's
  identification, flow and confidence check are still written by the data layer as before: changing them would change the participant page.
- **Messages**: an error says what happened and what to do, in ink on the danger wash with the warning triangle; an empty list shows a muted icon,
  one sentence and one action; a list that is loading shows skeleton lines in the line colour, not a spinner.

## Rules from Prompt 39 (the admin page on the whole width, the bar, the popover, Results' charts; keep them holding)

The general alignment rules, for every admin screen:

1. **One page container, one 12-column grid, 24 px gutters, page padding `clamp(16px, 2vw, 32px)`.** The container is the window's width
   (`--adm-page-max` 1,920 px, centred only past it; `--adm-page-pad`; `styles/admin/tokens.css`). The bar and every page share it: the bar's inner
   edges are `--adm-inset`, so the wordmark and the first card's edge line up, and the person's chip ends on the content's right edge. No other
   side margin, wrapper or gutter element. `.adm-grid` and `.adm-span-N` in the look (`styles/admin/look.css`) are the grid; a screen's own split uses
   `repeat(12, minmax(0, 1fr))` and spans.
2. **The title row**: icon, title and a one-line description on the left, the page's actions on the right (`.panel__head`,
   `styles/admin/layout.css`, from 1,024 px). The description always goes under the title (Prompt 45, the design's pages 1, 4, 5, 18 and 20),
   never beside it and never beside a button; a client's Live now or Archived chip sits beside its name. The title is 32 px, 700; 32 px below
   the row before what follows.
3. **A split view's columns start on one top line** and use the same card padding: Today 8 + 4, Clients 4 (at least 340 px) + 8 with the title
   and Add client above both, Content's activities 5 + questions 7, Brand's controls 5 + preview 7 (Prompt 40), Results' sessions 3 (at least 280 px) + the
   session 9, People 4 + 8 with the title row above both. A side column sticks under the bar only while all of it fits above the bottom bar
   (`lib/admin/sticky-fit.js`, `data-sticky`); a taller one scrolls with the page.
4. **Cards in a row are one height**, and buttons in a row one height and one radius. The brief's 36 px buttons were 44 px here until Prompt 52's
   D7 (below): the admin's buttons are now the design's 36 px.
5. **Spacing only from the scale** 4, 8, 12, 16, 24, 32, 48 (`scripts/test-admin-look.js` lints the look (`styles/admin/look.css`); the page's padding and width
   and the bars' heights are tokens).
6. **No sideways scrolling** except inside a table or matrix card (the guest list, Art of the Possible), which scrolls inside its box.
7. **The sticky bottom bar** spans the page container's width: its buttons end on the content's right edge.

And for the parts:

- **The bar**: 56 px; the Deloitte wordmark and "PMS Admin" (`APP_SHORT_NAME`, `lib/common/app-name.ts`; a screen reader still hears
  "{APP_NAME} Admin", and the page's title is unchanged); no pill: a copy's label (Phase 10b) is the brand's tooltip and `data-label`. The six tabs
  in the middle, each an 18 px icon and its word, never wrapped, never cut, never a scrollbar from 1,024 px; the active one has the lime underline
  on the bar's bottom edge. Below 1,024 px the tabs are one **Menu** button and its list (Esc, a click outside or a tab chosen closes it). The
  chip: the initials and the role below 1,280 px ("Super admin"), the role and its reach from 1,280 px ("Super admin · All clients");
  `identityOf` gives `role` and `reach`. The long description is not in the chip.
- **Your access** (the popover): the name, the role's one line, the Role / Covers / Until table, What you can do, "Need a different role? Ask a
  Super admin." and Copy my details; 360 px wide, 20 px inside, one left edge, under the chip and never past the window. It no longer says how the
  person signed in or what is not available to them, for any role (`identityOf` has no `notAvailable`).
- **Results**: the Dashboard and Sessions switch, Hide names, Refresh and "Updated ..." in the title row, right-aligned. A session row is two
  lines (the client and its answers; the date and the status's chip), the chosen one a 3 px primary edge on the primary wash. The pager keeps
  Previous, "Page 1 of 2" and Next on one line; "Showing 1 to 5 of 8" shares it when there is room. The charts sit in
  `repeat(auto-fill, minmax(340px, 1fr))`, 24 px apart, each row's cards one width and one height; each activity's title is a full-width heading
  over a thin line. On the admin page (not the wall) a card is the headline, the question, the meta line, the numbers button on its own row, then
  the chart; a bar's row is the label (38%, wrapped whole: a two-line clamp cut words at 200% text, Correct and Top choice under it), the track, and the value right-aligned in a 72 px
  column of its own. The scale under the bars is 0, 50 and 100 on their gridlines.
- **Art of the Possible on Results** takes the whole row. Its rows are in the order the guests rated them (Original order first in Sort by, as the
  participant's screen has them), its criteria in their order with their own names, read across (wrapped, the label size); the
  sub-process column is sticky and 320 px; each average is printed on a teal tile, light to deep (`--viz-heat-1` to `--viz-heat-4` in
  `results-tokens.css`, each held to 4.5:1 by `scripts/test-results-palette.js`); the summary line on the left and Sort by, Show and the numbers
  button on the right of one row. When the card is narrower than the grid, the grid scrolls inside it with a shadow at the edge that has more. The
  data has no groups of sub-processes, so there is nothing to fold by group. The wall and the files keep the blue ramp.
- **Downloads** in the session shown: For leaders, For the room and Data in three equal columns from 1,280 px, each its label over buttons of one
  height; the Dark or Light look inside For the room.
- **The dashboard**: the six key figures on one row from 1,280 px; "Not measured" or "None yet" where a figure would be is muted words at the
  running size (16 px, not the brief's 14: rule 9); the two panels below 6 + 6.
- **People**: Check site access in the title row beside History of changes, Add user and Give access; Search wide, then Client, Session and Status
  on one line from 1,280 px; the role chips on their own row.
- **Guests and QR**: the three steps one width and one height; the guest list is a table of the guest, the group, the status, the code and what
  can be done.
- **Tailwind reads every file under `migration/`**: no bare word "table" and no "@container" in a new file (each added a rule to the participant
  page); `PHASE_39` in `scripts/bundle-budget.js` holds the participant page as it was.
- `scripts/migration-tests/admin-full-width.spec.ts` holds all of this at 1024, 1280, 1366, 1440, 1536 and 1920 px and writes the pictures of
  1440 and 1920 to `test-results/admin/full-width/`.

## Rules from Prompt 40 (tab dividers, a list and its detail kept side by side, edit left and preview right, labels in line; keep them holding)

- **Tab dividers.** Between each two neighbouring tabs of the bar, a 1 x 20 px divider in `--adm-line`, in the bar's middle: drawn as
  `.tab + .tab::before` in the look (`styles/admin/look.css`), so it is never read and there is none before the first tab or after the last, and it never meets the
  active tab's underline on the bar's bottom edge. Each tab has 14 px at each side (`--adm-tab-pad`) and 9 px between two tabs
  (`--adm-tab-gap`: 4 px, the divider, 4 px), so the word is as far from the divider on each side; the icon is 8 px from the word. Hover is the
  primary wash; the active tab is ink with the accent underline the tab's whole width. The row stays one line with no scrollbar: from 1,280 to
  1,365 px the tabs have 12 px at each side and the bar's parts 12 px between them, from 1,024 to 1,279 px 4 px and 4 px between tabs (the
  divider in its middle); below 1,024 px the Menu's list has no dividers.
- **A list and its detail stay side by side** (`.adm-sticky-col`, `.adm-selected`, `.adm-context` in the look (`styles/admin/look.css`)). In a split view the
  column that names the selection holds under the bar (and under Content's strip, `--adm-sticky-top`), 16 px down, as tall as the window leaves it
  less 32 px (and the bottom bar), and scrolls inside itself: Clients' and People's list on the left, Content's activities and its questions. The
  selection is the accent 3 px left edge on the primary wash (Prompt 41), in every list; when a client or person is opened its row is brought into the list's
  view by scrolling the list alone (`showInColumn`, `lib/admin/sticky-fit.js`). A client's page starts with a 48 px strip held at the top of its
  column: the logo, the name, the Active or Archived chip and Back to clients (the one Back button). Below 1,100 px the client or person replaces the
  list, as before, and the strip is what says which one it is. A row's more menu opens upward when below would run past its column. On a
  view-only screen (a disabled fieldset) nothing in a column can take the focus, so it scrolls with the page there (axe's scrollable-region rule).
- **Content's activities**: choosing an activity never moves the page and the focus stays on the row pressed; its questions are beside it, the
  panel's title its place and name ("5 · Straight Talk") with Add question, at the top of the panel at any scroll. A long list of activities
  fades at its foot. The question rows keep their own Edit and Delete.
- **Edit left, preview right.** Brand's controls are 5 of the 12 columns on the left and the preview 7 on the right, held under Content's strip
  16 px down, its Device and Screen switches above it. The controls in this order: Pictures, then Colours (both open), then Animations, folded
  to one line that says whether it is on; the reading and the keyboard order are the same. Below 1,100 px the controls come first and the preview
  under them. The sticky bar keeps where Brand stands on the left and Revert to saved and Save brand on the right.
- **Field labels in line.** Every `.field__label` over a field starts where the field's words do: `--adm-field-inset` (13 px, the field's 1 px
  border and its 12 px padding), one rule in the look (`styles/admin/look.css`) for every filter, editor and dialog. A label beside its field (Content's Client)
  has no inset. A `<select>` in a field is the page's drawn `.select` (`.select--block` for the full width): a native select draws its words a few
  px inside its padding, so they would not line up. The label stays 16 px (rule 9), not the brief's 12, and a field 44 px tall, not 40.
- `scripts/migration-tests/admin-related.spec.ts` holds the dividers, the Clients list and strip, the last activity's questions, Brand's order and
  People's labels at 1280, 1440 and 1920 px, and writes the pictures to `test-results/admin/related/`.

## Rules from Prompt 41 (the Deloitte green palette on the whole admin page; keep them holding)

- **One place for every colour.** `migration/src/styles/admin/tokens.css` holds every colour of the admin page and Setup (the brief's
  tokens file; it kept its name, which the tests and both pages' entries read). No admin style writes a hex, `rgb()` or `hsl()`
  of its own: `scripts/test-admin-palette.js` reads every `<style>`, `style=` and sheet of `migration/src/admin/`, `AdminApp.svelte`,
  `SetupApp.svelte`, `admin.css`, the look (`styles/admin/look.css`), `setup.css` and `dev/AdminStyleguide.svelte` and fails on one (the wordmark's
  `[fill='#fff']` selectors excepted). A colour a screen shows as data (a client's own brand colour) is not a style. The legacy sheets
  (`styles/legacy/`) are overridden, never edited. The participant page never loads the file.
- **The palette**, from six brand values only (neutral #222222 at 60%, accent #0DF200, secondary accent #26890D, graphs #0097A9, #00A3E0,
  #75787B) and tints and shades of them. The alpha values are written as the solid colour each makes on white:

  | Token | Value | Use |
  |---|---|---|
  | `--adm-ink` | #222222 | headings, body text, values |
  | `--adm-neutral` | #7A7A7A (#222222 at 60%) | icons at rest, placeholders, large figures; never words under 24 px |
  | `--adm-neutral-strong` | #595959 (75%) | every secondary word, hints, meta lines, inactive tabs |
  | `--adm-line` | #E9E9E9 (10%) | card strokes, dividers, table lines, a bar's track |
  | `--adm-line-strong` | #D3D3D3 (20%) | input borders |
  | `--adm-bg`, `--adm-surface`, `--adm-surface-2` | #F5F6F4, #FFFFFF, #FAFAF9 | the page; cards; stripes, insets, a neutral chip |
  | `--adm-primary` | #26890D | primary buttons (white words), Go live, active icons, the focus ring, a selected card's border, a switch that is on |
  | `--adm-primary-hover` | #1F7009 | hover and pressed; every word in the primary's colour (links, Show, quiet buttons: `--adm-link`) |
  | `--adm-primary-wash` | #EAF4E6 | selected rows, success chips, hover wash, group bands |
  | `--adm-accent` | #0DF200 | decoration only (below) |
  | `--adm-on-accent` | #222222 | words or an icon on an accent fill |
  | `--adm-graph-1`, `--adm-graph-2`, `--adm-graph-3` | #0097A9, #00A3E0, #75787B | charts, with their tints `--adm-graph-1-45` and the rest |
  | `--adm-dark` | #222222 | the dark live wall and any dark plate |

  Prompt 38's names (`--adm-card`, `--adm-muted`, `--adm-deep`, `--adm-lime`, `--adm-ink-2` and the rest) are aliases of these, so every screen
  took the palette at once. `--focus` is the primary on the admin page and Setup (the participant page keeps Deloitte green).
- **#0DF200 is decoration only.** It is 1.5:1 on white: the active tab's 3 px underline, a selected card's 3 px left edge (on the primary wash),
  a progress bar's end, the live dot, a card's top rule, an initials badge (ink words) and the focus ring's glow (`--adm-accent-glow`, 35%). It is
  never words, never behind words that are not ink, never a large fill. `scripts/test-admin-palette.js` fails on a `color:` of it in any admin
  style, and `scripts/migration-tests/admin-palette.spec.ts` on any drawn element with words in it or on it.
- **Contrast.** Words are 4.5:1 and marks (an icon, a graph mark, a ring, a selected edge) 3:1 on what they sit on, at every size: the page's
  16 px floor (rule 9) and axe leave no "14 px and larger" allowance. So the 60% neutral (4.29:1 on white) is never words, and words in the
  primary take its shade #1F7009 (the primary is 4.50:1 on white with white words on it, but 4.15:1 on the page, 4.36:1 on a stripe and 3.98:1 on
  its wash). `scripts/test-admin-palette.js` prints every pair with its ratio, and the brand's own pairs under a floor as REPORTED with the only use
  they may have: the accent on white (1.53) and on the page (1.41), the neutral on white (4.29), the primary on the page (4.15) and on its wash
  (3.98), #00A3E0 on white (2.87: a bar's value is always written beside it) and white on #0097A9 (3.50: no white words on a heat tile).
- **The focus ring** is 2 px of `--focus` (the primary), 2 px off the control, with the accent at 35% glowing 8 px from the control's edge
  (`box-shadow: 0 0 0 8px var(--adm-accent-glow)`); where the ring would be cut (a tab, an edge-to-edge summary, the panel) it is drawn inside.
- **Status keeps its meaning, shape and word**, and the green is never the only "OK": success is the primary with `check-circle` on the primary
  wash (words #1F7009); info is #0097A9 as the icon only, on its 10% wash, words ink; warning is #B7791F as the icon only (`alert-triangle`) on
  #FBF3E2, words #7A4E12; danger is #B4443A (`alert-octagon`) on #FBEDEB, its words in the same colour (4.8:1); Live is the accent dot with the
  word "Live" in ink; disabled is `--adm-disabled`. A chip's icon is in its status colour; a neutral chip is `--adm-surface-2` with a 1 px line
  edge and #595959 words. Low, Medium and High keep their letters and shapes: danger, the amber's shade and the primary.
- **Components.** The bar is white with a 1 px line under it; the active tab is ink with its icon in the primary and the accent underline;
  the other tabs #595959. Primary buttons are the primary with white words; secondary buttons white with a `--adm-line-strong` border, ink
  words and the primary wash on hover; danger buttons white with danger words and border, never green. Cards are white, 1 px line,
  `--adm-shadow` (`0 1px 2px rgb(34 34 34 / 0.05), 0 8px 24px rgb(34 34 34 / 0.06)`). Switches: on is the primary with a white knob; off keeps
  a #595959 edge (3:1 for the control's boundary; the brief's 20% line is 1.5:1).
- **Charts on the admin page** draw with the three graph colours and their tints only (`--viz-*` re-pointed in `styles/admin/tokens.css`, which loads
  after `results-tokens.css`). Every bar is `--viz-bar`, graph 1 from 45% to full, left to right, rounded 6 px at its end; the top choice and the
  correct answer keep the bar's colour and are told by their words (the "Correct" tick in the primary). A second series is graph 2, a third
  graph 3. Single-value meters, the dashboard's "Moved to confident" and its shift are graph 1, the baseline a 2 px ink line; "Not measured" is a
  grey track (graph 3 at 30%) with the word. A confidence scale is graph 1's tints. Art of Possibility's tiles run white to #0097A9 (10, 45, 65
  and 100% for its four steps) with every figure in ink (4.55:1 or better; white is under 4.5:1 on every step). Gridlines are the line. The
  dark wall was #222222 with white words and figures, the accent for lines and dots only and the bars in the graph colours (since Prompt 59
  it is the design's deep green with the question on a white card: see the rules from Prompt 59). "View as table" stays. The PDF, PowerPoint and leader report keep their own palettes
  (`results-tokens.css`, read by `lib/results/results-palette.js`, and `look-tokens.css`).
- **The styleguide** (`dev/AdminStyleguide.svelte`) shows every palette and status token with its name, value and contrast on white with a
  pass or fail badge (a mark and a word), a chart in the three graph colours, the heat scale, and the states of a button, a chip, a tab and a card.
- `scripts/migration-tests/admin-palette.spec.ts` checks, on the built page at 1440 px, the underline #0DF200, the primary button #26890D with
  white words, the page, the bar and the ring; runs axe on Today, Clients, Content's activities and Brand, Guests, Results and People; and
  writes their pictures (and a dialog's) to `test-results/admin/palette/`.

## Rules from Prompt 42 (the Art of Possibility, participant polish; keep them holding)

They change some of Prompt 35's rules above (each says so there); the rest of Prompt 35 holds.

- **The card's margins.** The white card (`.matrix`) has 32 px of padding (20 px under 600 px), and its instructions, its strip and the grid's first and
  last columns keep 8 px more (`--matrix-inset`), so the instructions and the first row's names start on one line. The summary card and the One at a
  time card take the same padding. The parts are 24 px apart, and the card is 24 px under the question's heading. The grid never gets a scroll of its
  own for this: when thirteen rows do not fit an iPad in landscape, the page scrolls.
- **One tap opens the choices; nothing else rates a box.** A tap or click on a box opens its level menu (`lib/participant/aop-menu.js`: `menuStep`),
  a second tap on the same box closes it, a tap on another box moves it there: one menu at a time. Low, Medium, High, and Clear only when the box has a
  rating (`menuChoices`), each row 48 px by 120 px or more, with the box's colour, shape and letter and its word; the chosen level has a check and a
  dark outline. A choice sets exactly that level, plays the rating's cue, closes the menu and leaves the keyboard on the box. The menu opens below the
  box with a 6 px gap, above when there is no room in the card or on the screen, and from the box's right edge on the last two columns (`placeMenu`);
  it never covers its box. Escape, a tap outside, a choice, Tab and a scroll of more than 24 px close it, and the keyboard goes back to the box (after a
  tap outside, only when the tap did not land on something of its own). There is no press and hold (a long press is a tap), no tap-to-cycle
  (`cycle` is gone from `aop-answer.js`) and no Undo: "Clear all", in the ⋯ menu, asks "Remove all your ratings?" with Cancel and Remove.
- **The keys.** A box is a button with `aria-haspopup="menu"` and `aria-expanded`, described by "Enter opens the choices; L, M or H rates; Delete
  clears." Enter, Space and Down open the menu (`role="menu"`, `role="menuitemradio"`); Up and Down move in it and go round; L, M and H set a box
  without the menu and in it; Delete and Backspace clear; Escape closes. Left and Right move along the rows, Up and Page Up and Page Down between them;
  the menu key, Shift+F10 and a right-click open the menu too.
- **Quick.** The menu is in the next frame after the tap and fades in over at most 120 ms (`TOKENS.aop.spring`), not at all at the reduced level or
  with motion off; a choice paints in under 100 ms at a 4x slower processor (`aop-tap-menu.spec.ts` measures and prints both).
- **Headings in two lines of whole words.** A criterion heading is its name, 13 px, 600, line height 1.25, centred and on the bottom line above its ⓘ,
  so every ⓘ is on one line and every heading cell one height. A qualifier in brackets at the end of a label ("(counts against)") is not in the
  heading: it is in the ⓘ note, in its exact words, and in the heading's accessible name (`headingParts`). The criteria columns are one width, at
  least 112 px (with six criteria or more, Prompt 35's 96 px); the first column takes an equal share where there is room and 100 px (86 px) below
  1,024 px (`GRID_MIN_WIDTH`, `gridWidthFor`). A heading that would take a third line closes its letters up a little, then the first column narrows,
  then the columns widen and the grid scrolls inside its card (`fitHeadings`, `data-fit`); a grid that scrolls inside its card keeps its headings at
  its own top. The sample fits an iPad upright at 112 px with nothing scrolling sideways.
- **The legend is colour and word.** Three 14 px swatches, each with Low, Medium or High: no figure, no shape, no letter. On a wide screen (1,024 px and
  more) it sits left of the view switch, one height and one line; on a narrower one under the switch, on its right edge. "Colour shows the rating,
  not good or bad." is under the legend, right-aligned, in the muted grey (16 px, CLAUDE.md rule 9, not the brief's 12 px). The counts are in the
  summary only ("You rated all 65 boxes" and its three figures). The strip has no count and no "rated": only the thin bar (`role="progressbar"`,
  "Your progress", its value spoken as "12 of 65 boxes") and Next empty box ("All done" at the end).
- **No grid icon.** The summary card has no mosaic beside its headline, and the hub's finished activity has none beside its pill (which keeps its own
  state icon). The mosaic component is gone; the thank-you still counts the visit's ratings (`glanceOf` now keeps only that total).
- **The stored answer did not change**: `encodeAnswer` and `decodeAnswer` are as they were, and the golden answer of `scripts/test-aop-view.js` reads
  back the same.
- **The budget.** The participant page may not grow for this prompt (CLAUDE.md rule 3; `PHASE_42` in `scripts/bundle-budget.js`): it ended 36 B
  smaller. The admin page carries the hub for Brand Studio's preview, so it shrank too; no admin file changed.

## Rules from Prompt 43 (Today, Session settings: chips and a Change / Hide toggle; keep them holding)

They replace Prompt 38's one line of the three settings with Change and Done (`controlsSummary` is gone).

- **Disclosure toggle.** A toggle that opens and folds a panel never turns into a save-style word ("Done"): it keeps its place and its width (both
  words share one cell, so the wider one sets it), says Change folded and Hide open, and only its chevron (`chevron-down`) turns, 180 degrees, up
  when open. It is a real `<button aria-expanded aria-controls>`, words in `--adm-primary-deep` on no border, 36 px high (D7, Prompt 52; it was 44 px), a wash on hover. Settings
  that save the moment they change say so in a footer line ("Changes save automatically", with `check-circle`); while a change is written it says
  "Saving…", and a write that fails says its error with `alert-triangle` and Retry. The footer is `aria-live="polite"`.
- **Session settings' chips** (`settingsChips` in `lib/admin/today-view.js`, `admin/TodayControls.svelte`): icon first, then a short word, one row,
  never wrapped or cut: `badge` Staff sign in or `qr` Guests scan QR; `steps` Sequential or `grid` Open; `gauge` Confidence off or on. The neutral
  chip is the look's `.chip` (`styles/admin/look-surfaces.css`); one changed from the default (`SETTINGS_DEFAULTS`: staff sign-in, sequential, the confidence check off) is
  `.chip--primary`, so a leader sees what is not standard. A chip is 44 px high (rule 9, not the brief's 32 px) with 12 px words, and its
  accessible name is its value and its group ("Sequential, Activity flow"), never "Change", which is the toggle's alone. When the chips do not fit beside the toggle they go under it together, and the toggle
  stays at the top right. A chip opens the panel at its group with that group's first control focused; a second click does not fold it: only the
  toggle, Esc (the focus goes back to the toggle), Go live and End session fold it. Folded is the default, and the state lasts only the tab's visit.
- **The panel**: a 3 px primary left edge on the primary wash at 40 percent, 16 px in, rounded 12; three groups (label 12 px, 600, +2 percent; a
  segmented control of two equal segments, 40 px high, the chosen one filled primary with white words and a tick; its one line under it). Inside a
  control Left and Right move the focus and Space or Enter chooses (an arrow alone never writes). A change never folds the panel, and a write that
  failed or a confirm that said no puts the control back on what is saved. The panel opens by its height in 200 ms and the chevron turns in 160 ms
  at full motion; at calm, off or the device's reduced motion (`motionLevel()` below full) both change at once.
- **The staff-mode notice is in the card once**: under How people are identified, in the open panel, only while Staff sign in is chosen
  (`staffNotice`). Folded, the Identification chip carries an `alert-triangle` marker whose tooltip and accessible name are the sentence. Readiness
  keeps its Staff mode warning.
- **Who may change them**: the chips and the toggle need `events.run` for the session shown (`can()`); without it the chips are plain words, with no
  pointer, no hover and no toggle. (Today itself is the tab of `events.run`, so no persona reaches that case now; `scripts/test-today-view.js` pins it.)
- **Icons**: `badge` (Staff sign in), `steps` (sequential activities) and `grid` (open activities, in any order) joined the table (paths only, one
  meaning each, `admin/icon-meanings.js`).
- **The budget.** The participant page did not change (`PHASE_43` in `scripts/bundle-budget.js`). The brief asked the admin page to stay under
  700,000 B; it already stood at 718,034 B, so it is held to its 720,000 B budget: 719,982 B when the work stopped.

## Rules from Prompt 45 (the admin page as the design draws it; keep them holding)

The designer's "PMS Admin - Updated designs" decides layout, look, order and words; where it is silent the code's behaviour stays. The record is
[REFACTOR-45.md](REFACTOR-45.md); the decisions D1 to D6 are in [DECISIONS.md](DECISIONS.md#the-client-workspace-prompt-45).

- **The bar** is black with Today, Clients, Results and People (`lib/admin/tabs.js`). Content and Guests & QR are tabs inside a client:
  `lib/admin/workspace.js` lists the four tab cards, builds and reads their addresses, redirects the old ones, and says which a role draws. A
  role's reach is unchanged (`workspaceTabsFor` over `tabAllowed` and `contentModes`); a tab it cannot reach is not drawn.
- **No old address is built** outside `workspace.js` (`#content`, `#sections`, `#guests`, `#people`): a link to a moved screen uses `tabAddress`.
- **Today** (pages 1 and 2): the title and one line (D1's words), the Session group (client and session since Prompt 47, and the pill), then the readiness card
  (its head says Ready or Not ready, with Check again, Go live or End session), each open check in its own decision box with a word and an
  icon, and Passed checks; then Previous sessions. Session settings are segmented radios and switches, saved as they change; Share and the
  status beside them. `readinessHead` and `sessionRowWords` (`lib/admin/today-view.js`) hold the words.
- **The shared look** is classes, not components: `.adm-seg`, `.adm-switch` (a 44 px target), `.adm-stat`, `.adm-message`, `.adm-decision`,
  `.chip` in `styles/admin/`. Body text stays 16 px (CLAUDE.md rule 9) where the design writes 14 px.
- **Guests & QR** (pages 14 to 16): the message strip, the top actions, four stat cards, Add guest beside the guest list (a table with QR
  status and the row's actions), the QR card with Copy link and Download PNG. Disable, Enable and Replace code are in the row's "···" menu.
- **Results** (pages 20 and 21): Charts then Downloads with answers, Downloads first without (`downloadsFirst`).
- **People** (pages 18 and 19): Active and Turned off as chips, role filters as pills, a card per person, "No people match" with Clear filters.
- A capability the design does not draw is kept in the quietest sensible place and listed in REFACTOR-45.md, "Found, not changed".

## Text wrapping (Prompt 46; keep it holding)

The record is [REFACTOR-46.md](REFACTOR-46.md).

- **Stacked sentences** where the design stacks them go through `lines`: PageHead's `lines` prop, or `admin/ui/Lines.svelte` inside a
  paragraph the screen owns. Each sentence is a `span.line` with a plain space between; a line is never joined to the next. No hard `<br>` in copy.
- **Balance and pretty** (`styles/admin/text.css`, last in `look.css`): titles, legends, `.page-desc` and the tab cards' lines balance;
  paragraphs, list items, cells and muted words are pretty (no one-word last line). Nothing page-specific goes in `text.css`, and no layout
  depends on `text-wrap` (a browser without it wraps as before).
- **Measures**: page description 60ch, card paragraphs and notices' words 68ch, `.hint` 52ch, paragraphs in a dialog 56ch.
- **No-break rules**: words are never hyphenated or split (`overflow-wrap: anywhere` only for `.email`, `.mono` and `code`); buttons, chips,
  pills, tags, tab titles, a list table's column heads and the pager never wrap (a Results chart's grid keeps wrapping heads).
- **`nb()`** (`lib/admin/text-wrap.js`) keeps a number with its unit or noun and a date or a size whole with non-breaking spaces. Call it
  where the words are drawn, never on words that are stored, exported or compared; never type a non-breaking space by hand in markup. A test
  that compares visible text reads U+00A0 as a space.
- `scripts/migration-tests/line-endings.spec.ts` holds these on every screen of the walk-through at 1024, 1280, 1440 and 1920 px.

## Rules from Prompt 47 (Today picks a client and a session, with no date; keep them holding)

The record is [REFACTOR-47.md](REFACTOR-47.md); the design is pages 1 and 2 of [PMS-Admin-Updated-designs.pdf](design/PMS-Admin-Updated-designs.pdf).

- **Today chooses among sessions that exist and never makes one.** Go live starts exactly the selected session: an id equal to
  `sessionIdFor(client, date)` through `goLive` (`activateClient` finds it, so nothing is created), any other through `startPlannedSession`. The
  writes, the access check and the requests are those of each path as it was. With no session selected Go live is off and says
  "Pick a session to go live." (`NO_SESSIONS.why`, `goLiveWhy`). Sessions are added on the client's page (Clients, Session and team).
- **Two listboxes** (`admin/TodayPicker.svelte`): a combobox button with `aria-haspopup="listbox"`, the list's options in groups; arrows, Home,
  End, type-ahead (each opening starts its own), Enter or Space, Esc; the focus stays on the field, which takes it when the list opens (Safari
  does not focus a clicked button); rows at least 44 px. The keys' rules are `listboxMove` and `typeAheadIndex`.
- **Client**: only clients the person may run (`can('events.run', …)` over the session's client, id and date), in three groups: Live now,
  Upcoming (soonest first), Other clients (by name); chips "Live" and "Next: 12 Dec". Choosing a client selects its own session (live, else the
  soonest upcoming). Sessions of an archived client are never offered.
- **Session**: the client's live and upcoming sessions (upcoming: not started, not live, dated today or later), live first, each
  "Session name | Date & Time" (`sessionOptionLabel`; no title is "<Client> session") with a chip, Upcoming (amber outline) or
  "Live | N participants" (green). A session chosen elsewhere (Previous sessions) is listed too while it is selected. Empty: the placeholder
  "No upcoming sessions" and one row, "Add a session in Clients", which opens `#clients/<client>`.
- **The pill** (`statusWords`, `role="status"`): Upcoming, "Live | N participants", In progress or Ended for the selected session; none without
  one. "Live since" is its tooltip. There is no meta row (client, date, session, participants, live since) and no session id on Today.
- **The default selection** (`defaultPick`): the live session; else the next upcoming; else the person's remembered choice (`rememberPick`,
  localStorage `todayPick` per person, memory when storage is refused); else nothing. Never a session the person may not run. A choice made
  while a load is reading wins over what that load chose. Since Prompt 52 the page opens on today and keeps that choice only when it is
  today's; since Prompt 55 an empty today selects nothing rather than opening on the choice's day (`openingPick`, `landing`).
- **Addresses**: links the app writes use `#today?session=<id>` (`todayHash`); the old `#today?client=&date=` still selects that day's session,
  and a link to a session the person cannot open says so (`linkPick`).
- **The ready card** offers Check again and End session while the selected session is the live one, else Check again and Go live; Check again
  stays on while live. The one-live notice shows under the fields only when another session is live.
- **Clients → Sessions**: Title optional (placeholder "<Client> session"), the date the next free day; status words Upcoming, Live, In progress,
  Ended (`sessionStatus`, also Previous sessions' word for a session not started); upcoming first, then the newest.
- `scripts/test-today-sessions.js` holds the rules; `scripts/migration-tests/today-pickers.spec.ts` (rewritten for Prompt 52's schedule) the
  strip, the schedule and its filter at 1280, 1440 and 1920 px, the empty day, a session added in Clients and run from Today, the links and the
  chips' contrast; `a11y.spec.ts` runs axe with the filter open.

## Rules from Prompt 52 (the Figma admin v2 set; keep them holding)

The record is [REFACTOR-52.md](REFACTOR-52.md); the design is [PMS-Admin-v2-designs.pdf](design/PMS-Admin-v2-designs.pdf). Where an earlier
section of this book holds the admin page to 16 px running text or 44 px controls (Prompts 38 to 45), this one replaces it for the admin page and
Setup.

- **D7: the admin follows the design's sizes; the participant page keeps the accessibility floors.** On the admin page and Setup, running text is
  14 px, sub-lines 12 to 13 px, buttons 36 px, a segmented control 34 px, a drawer's field 44 px (`--adm-fs-*`, `--adm-control-h`,
  `--adm-input-h`, `--adm-segment-h` in `styles/admin/tokens.css`). The participant page keeps 16 px body text and 44 px targets. axe runs on
  every page and finds nothing; every pair of words is 4.5:1 (`scripts/test-admin-palette.js` prints each).
- **Every admin button is 36 px** (Phase 8): the one `.btn` rule of `styles/admin/look-surfaces.css` sets `--adm-control-h`, the light edge
  (`--adm-line`, ink on hover) and the body size; the pager, the breadcrumb, a menu's rows, the icon buttons and the Animations switch take the
  same height. A screen does not set a button's height of its own. The charts' marks keep 44 px targets, and so does the Live display.
  Since Prompt 56 People's and Results' own controls are the design's 36 px, and Setup loads `look.css` too (`setup-main.ts`, before
  `setup.css`): its buttons and fields are the admin's, its status lines are notices on the design's washes with a mark
  (`setup/SetupStatus.svelte`), and it asks on the page's own dialog (`lib/setup/ask.svelte.ts`, `setup/SetupAsk.svelte`), never the
  browser's (`scripts/test-setup-look.js`).
- **Inter on the admin page and Setup, never on the participant page** (`styles/fonts-admin.css`, `--font-admin`). The faces are built by
  `scripts/build-fonts-inter.py` and committed; builds never need Python.
- **Every colour is a token of `styles/admin/tokens.css`**, as before: the file moved there from `styles/`, and it is the one file of
  `styles/admin/` that writes colours.
- **Today is a day at a time, and moving a day reads nothing** (`lib/admin/today-day.js`): the schedule filters the sessions Today read as it
  opened; readiness is read only for today's session before it goes live, and only its row shows Blocked, Warning or Ready. Session settings
  are the selected session's; Prompt 66 lets them change while it is upcoming or live, and an ended one's are read only: the writes refuse
  an ended session, not only the markup.
- **A session's end time is optional and after its start** (Phase 4, `lib/admin/session-plan.js` `END_BEFORE_START`): the Add and Edit session
  drawer says so in the data layer's own words, and the data layer refuses it again. It is fixed with the start once the session runs (Prompt 49's
  rule: a running session's date and time are fixed). An empty end on Edit clears it.
- **Edit access gives before it takes** (Phase 4, `lib/access/team.js` `changeTeamAccess`): the new role or place is given first, the old row is
  removed after, and a row the new places still hold is kept; each step is grantRole, removeRole or setExtras, so each asks the guard and writes
  its audit line. No screen writes a role assignment itself.
- **A client's workspace is a sidebar of the same tabs** (Phase 4, `WORKSPACE_TABS` in `lib/admin/workspace.js`): who sees which tab is still
  `workspaceTabsFor`; the tabs keep their tab roles, and the up and down arrows move between them.
- **Activities shows one owner at a time** (Phase 5, `lib/admin/activities-view.js`): a session of the client or the client's template, chosen in
  the head's picker, which opens on the session the address names (`?session=`; `template` for the template), else the live one, else the
  next. Every write of the view goes to the choice's own rows: a new activity of a session through `addSessionActivity`, a check through
  `addCheckActivity`, the session's copy of the template through `copyTemplateToSession` (lib/admin/session-activities.js). Never edit a
  template row from a session's view, or a session's row from the template's.
- **Reorder saves once** (`orderChanges`): the dialog moves a draft, and Save order writes the activities whose place changed, numbered 1 to n,
  and no others. Nothing is written while the dialog is open.
- **Save to client template only after its dialog, and only through `saveSessionAsTemplate`**: the new template is written first, the old one
  removed after; an old row a session still lists becomes that session's.
- **Guests & QR works on the session picked** (Phase 7, `lib/admin/guests-view.js`; the live session only until Prompt 66): Add and Edit guest are a drawer that writes the
  name, the group and the guest's Industry (one of `INDUSTRIES`, or a word already stored) and Region through `createVisitor` and
  `updateVisitor`; Add writes only the fields given, Edit only the fields that changed (`guestFields`, `guestChanges`), and a name already on
  the list is refused whatever its case (`guestProblems`).
- **Delete QR code keeps the guest and the row** (`deleteGuestCode`): it marks the guest's unscanned code used and expired, as Replace code and
  Disable do, so the code and its link stop working; a scanned code is refused. No QR code row is ever removed from the list.
- **The chips' words are the design's** (`chipWord`): No code yet, Unused, Scanned, Completed, Disabled; the status filter's Scanned holds the
  joined and the finished. A colour is never the only sign: each chip has its icon.
- **Brand customization is two parts and a preview** (Phase 6, design pages 33 to 36): Assets (the three pictures as rows) and Appearance
  (Colours, Logo plate, Contrast checks, Animations), chosen by two buttons that only show or hide; the participant preview beside them fits
  its stage (`fitToBox` in `lib/brand/brand-devices.js`, 400 px tall at most). Nothing about saving changed: the same draft, `save()` and
  StickyBar, Save brand and Revert to saved.
- **A look of its own is `customLook`** (`lib/brand/brand-studio.js`): a primary other than standard blue, an accent or the dark plate,
  exactly what Reset to standard blue changes; pictures do not count. Without one, Appearance says "No custom appearance yet", the plate
  shows the standard blue swatch and Contrast checks says there is nothing to check; Reset is drawn only with one, and its focus moves to
  Copy brand when it goes.
- **The preview's caption and the bar's words are `previewCaption` and `barWords`** (`lib/admin/brand-studio-view.js`): the device, its size,
  the screen and the colour's preset name (else its hex); Saving..., Unsaved changes, All changes saved (after a save) or No changes to save.

## Rules from Prompt 52, Phase 3 (schema 10; each session owns its activities; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#schema-10-and-per-session-activities-prompt-52-phase-3); the record is
[REFACTOR-52.md](REFACTOR-52.md), section 15.

- **An activity has one owner.** `PMSActivities.SessionId` empty: the client's template. Set: that session's own row. A session's copy keeps
  its `ClientId`. Questions and options have no column for it: they belong to their activity. Never write a row that two sessions own.
- **A session's `SectionIds` is written last.** A copy writes options, then questions, then the activity, activity by activity, paced
  (`runPaced`), and only then the session's list. A copy that fails removes what it made (and the session it was for, when that was new) or
  names what is left (`leftovers`); it never lists a half-made activity.
- **Go live and Start never add activities to a session that exists.** Only planning a session, Go live when it makes the session, and
  Setup's Sessions' own activities give a session its copy. A test that pins the old rule is wrong, not the code.
- **The template is what Clients counts and what Content lists** (and, until Prompt 58, what Copy activities copied into: it now copies into
  what the Activities page shows, `lib/admin/copy-into.js`). A reader that wants "the client's
  activities" takes `templateOf()`; one that wants a session's takes the rows its `SectionIds` names (`activitiesOf()`,
  `lib/admin/session-activities.js`). Never count a client's rows without one of the two: the list holds every session's copies.
- **The participant page's reads do not change.** They are by `ClientId`, and the page shows the rows the session names. A new join, or a
  read by `SessionId`, is a new request on every iPad: do not add one.
- **Session calls that the participant page never runs live in `lib/admin/`**, handed the data layer (`data`), as
  `lib/admin/session-delete.js` is: the participant page carries every byte of `lib/data/`.
- **An ended session, or one with answers, keeps its rows.** Its answers name those questions; nothing copies or replaces them, in the
  app or in Setup.
- **A session's end is after its start**, and the data layer refuses the other order whatever the form allowed.
- **Guest CSV:** Industry and Region are the two last columns, and every cell goes through `csvCell`.

## Rules from Prompt 54 (brand templates; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#brand-templates-prompt-54); the record is [REFACTOR-54.md](REFACTOR-54.md).

- **A template holds a look, never a client.** Primary, accent, plate, background and focal point (`themeOfTemplate`,
  `lib/brand/brand-studio.js`). Never write a client's name, logo, welcome picture or words into `PMSBrandTemplates`, and never put a real
  client's colours, logo or name in a starter (`lib/brand/template-starters.js`).
- **A look is copied, not linked.** Applying one fills the client's draft (`applyLookFrom`) and Save brand writes it. Nothing reads a template
  to draw a client; editing, hiding or deleting a template writes to no client.
- **A background that comes from elsewhere becomes a file of the client's own** before the client's theme names it: a template's picture is
  read (`readPictureBytes`) and saved under the client's name; a starter's drawing goes through `preparedArt` (`lib/brand/asset-image.ts`).
  Never store a template's or another client's picture address in a client's theme. A template's own picture is named by
  `templatePictureName` (`lib/brand/asset-names.js`) and removed only with its template.
- **The logo, the welcome picture and the words are never copied** by a template or by Copy brand from another client.
- **Access is the two actions, asked through `can()`:** `templates.manage` for the Templates tab and every write of the list; `templates.use`
  for the apply button and Copy brand. A person with `templates.use` alone saves through `dataService.applyClientLook`, never the brand's own write (`updateClientWith`),
  and the screen shows the fields switched off (`applyOnly`); do not add a second path.
- **The source note** (`source` in a client's theme) is written by an apply, kept by a hand edit (which adds "customised since"), and cleared
  by Copy brand from another client. Its words are `startedFromWords` (`lib/admin/template-use.js`).
- **The template editor is `BrandStudio.svelte` in its template mode.** Do not build a second editor; Save template stays off, with the reason
  in words, while `templateProblems` finds one.
- **A component never reads a look's accent itself:** it asks `tonesOf`, `artLookOf` or `brandReport` (`lib/brand/brand-studio.js`), which
  `scripts/test-seeds.js` pins.
- **A starter's background is drawn, not stored:** `paintArt` draws only from the look's own tones, in white and the accent, faintly. No file,
  no font, no network. A new kind of drawing is a name in `ART_KINDS` with its test.
- **A sector look's background is a scene** (Prompt 57; `lib/brand/template-scenes.js`, called by `paintArt`): things from the sector, in
  white and the look's accent only, each mark between 12% and 48% (the six generic kinds stay at 16% or less), the same picture every time,
  with no filled shape in the middle where the welcome words are. No picture, font, word or request; no brand, logo, model, insignia, flag,
  national symbol or person. `scripts/test-template-starters.js` holds each of these; `npm run look:templates` draws the contact sheets.
- **Setup installs starters by `StarterKey`, only where missing,** and never writes to a template that is there (`startersToInstall`,
  `lib/setup/starter-templates.js`). Create installs them only when its own plan makes the templates list (`installsWithCreate`).
- **The templates are read only when needed:** by the Templates tab, by the dialog as it opens, and by a client's Brand screen once when its
  look names a source. Do not add a read of them to a screen's opening.
- **None of it is on the participant page** beyond the schema's list and the data layer's calls: the templates' rules, the starters and the
  painter are the admin page's and Setup's (`npm run test:bundle`).

## Rules from Prompt 55 (keep them holding)

- **Today opens on today.** `landing` (`lib/admin/today-day.js`) decides where a load lands: a re-check with nothing held keeps the day the
  person is on; an address that names a session or a client opens on that session's day; else `openingPick`, whose day is always today. Do
  not open on a remembered or default session's day.
- **A Today address is followed whole.** A hash change to `#today?session=<id>` on an open page keeps its query (`onHashChange` in
  `AdminApp.svelte` passes it to `open`, as for Clients); before Prompt 55 it was cut to `#today` and the old opening rule hid it.
- **The Clients list draws no sample notice.** `SampleNotice` is drawn by Activities alone; `theme.sample` and the report's cover line stay.

## Rules from Prompt 58 (the page's own fields, Templates, Copy activities; keep them holding)

The record is [REFACTOR-58.md](REFACTOR-58.md); the decisions are in
[DECISIONS.md](DECISIONS.md#the-second-11-dec-design-set-prompt-58).

- **No native select, date or time field on the admin page or Setup.** Use `Select`, `DatePicker` and `TimeSelect`
  (`migration/src/admin/ui/`); `scripts/test-field-rules.js` fails on a native one. A spec works them through
  `scripts/migration-tests/fields.ts` (`chooseOption`, `pickDate`, `pickTime`, `expectFieldValue`), never `selectOption` or `fill`.
- **A field's list is fixed to the window** by `floating.ts`, so a drawer or a dialog never cuts it; Escape closes the list and does not
  reach the drawer or dialog around it.
- **The Templates tab's addresses:** the overview, an industry's page and a template's editor each have their own; the editor returns to
  the page it was opened from. Leaving with something unsaved asks, except through Cancel.
- **Copy activities is `lib/admin/copy-into.js`.** It copies into one owner (a session, or the client template), never both, and reads the
  target again before it writes. Do not add a path that writes activities into a live, started or ended session: `copyRefusal` is the one
  place that says who and what is refused, and the dialog and the write both ask it.
- **An update never shows a half-made activity:** new options, new questions, then the activity's own row, then the old rows are removed;
  whatever fails before the activity's row is undone (a row written over is written back). Keep that order.
- **A copy writes one audit line** (action `content`). The line holds counts and a client's name, never a question or an answer.
- **`copyActivities` stays as it is:** Setup, Go live and a new session's copy use it, and it still skips by title. Change the admin's copy
  in `copy-into.js`, not there.

## Rules from Prompt 59 (Results charts and speed; keep them holding)

The record is [REFACTOR-59.md](REFACTOR-59.md); the decisions are in
[DECISIONS.md](DECISIONS.md#results-as-the-design-draws-them-and-sooner-prompt-59).

- **A chart's colour is a token of `results-tokens.css`**, and the admin page's `--viz-*` (section 4 of `styles/admin/tokens.css`) must
  resolve to the same values (`scripts/test-admin-palette.js`). In full screen the wall (`LiveDisplay.svelte`) names none of them: the
  question is on a white card that draws in the admin page's colours. The `--wall-*` names are for what stands AROUND the card (the ground
  `--adm-wall-ground`, the band `--adm-wall-band`, white words, lime small capitals and outlines, each 7:1 or better): never draw a chart
  mark straight on the ground, where the dark green is under 3:1.
- **Never tell two things apart by colour alone.** On the admin page every bar is one green: the correct answer, the top choice, a side of
  a true-or-false, Before and After, the latest quarter each say so in words. A new chart adds its words first
  (`results-charts-greyscale.spec.ts` looks for them).
- **The design's chart forms belong to the admin page's card** (`.result-card--plain`, a card that is neither the wall's nor full
  screen's). Scope a new rule of that look under it; a rule on the chart's own class reaches the wall. A bar in full screen
  (`.bars--fit`) is the design's page 57: round, on a pale track, its value at the track's end, no gridlines and no scale.
- **The dashboard's list (`.dash__rows`) is not `.dash__grid`**, the name of the cards' two-column layout: a list given that name is laid
  out as one, its heads apart from its rows (`leader-dashboard.spec.ts` holds each head over its column).
- **The Live display's admin view keeps 44 px targets and 12 px type.**
- **A length a chart draws comes from `lib/results/chart-geometry.js`** (`barShare`, `columnShares`, `latestIndex`), from numbers the
  models already made. It works out no figure.
- **What Results keeps is keyed by the person's reach** (`reachKey`) and lives in the page's memory only. Do not key it by anything
  narrower than the reach, do not store it, and keep `forgetResults()` in Lock. A session that has not ended is read again behind every
  return; only an ended one may be shown from what is kept, and Refresh always reads everything.
- **The dashboard's missing-summaries check never holds the figures back.**
- **A request budget of Results only goes down.** `npm run perf:results` writes the table; `results-speed.spec.ts` pins the order of the
  reads. The tool looks for a mark every 15 ms: do not time a journey with Playwright's own `waitFor`, which looks every half second.
- **The role word "ta" + "ble" in `ConfidenceShift.svelte` is spelt in two parts** on purpose: whole, Tailwind adds a rule to the
  participant page.

## Rules from Prompt 61 (the Art of the Possible preview; keep them holding)

The record is [REFACTOR-61.md](REFACTOR-61.md); the decision on the budget is in
[DECISIONS.md](DECISIONS.md#the-art-of-the-possible-preview-prompt-61).

- **The admin shows a guest's screen with the guest's own components**, through `src/preview/index.ts`: never a stand-in, a lookalike or a build
  alias in a component's place. What the admin page cannot afford is a question for the owner, not a quiet swap.
- **A preview's fixes are the admin's own code** (`ActivityPreview.svelte`, `styles/admin/panels.css`), so the participant page stays byte for byte
  what it was: the shell takes the stage a guest's page would give (`stageRequest`, AppShell's `data-stage`); the frame, not the framed shell,
  is the scroller, so what a guest's screen pins pins to it; a press inside what the grid spares stops at the shadow root (past it the press's
  target is the frame, which the grid's "a press outside closes it" would take for outside); Escape closes what is open inside first.
- **The preview writes nothing and keeps no draft**: `ActivityPager`'s `preview` holds; `aop-preview.spec.ts` counts the requests (no POST,
  PATCH, PUT or DELETE). Its sound plays only if audio was started in this admin page (Brand customization's preview: its Sound switch, or "Click here to begin" with Sound on; the engine has no audio otherwise), and its confetti
  draws under the modal dialog: the 92 B that would keep both out were not worth a second module swap.
- **The Art of the Possible editor's names have the room**: while the drawer holds it, the drawer is 640 px (`--adm-drawer-w`, set by
  `MatrixEditor.svelte`); a name takes what the People field (6.5 rem) and the 54 px buttons leave, and every name and hint carries its whole
  text as a title tip. A 25-character name reads whole (`aop-preview.spec.ts`).

## Rules from Prompt 62 (the starter looks to the Deloitte brand; keep them holding)

The record is [REFACTOR-62.md](REFACTOR-62.md); the decisions are in
[DECISIONS.md](DECISIONS.md#the-starter-looks-to-the-deloitte-brand-prompt-62).

- **A starter look uses the palette only**: its page colour one of `GROUNDS`, its accent one of `ACCENTS` (`lib/brand/deloitte-brand-rules.js`),
  and every one of the 43 matches `brandCheck`. A new colour is added to the palette module with its page in the guide, or not at all.
- **A drawing is data** (`compositionOf` in `lib/brand/template-scenes.js`), checked as data: one full Deloitte Green circle on the right, at full
  strength; no circle overlaps another; no cut circle to its right; at most three inks; the portrait's middle calm for the words. A glyph is
  lines and simple shapes, never a person, likeness or insignia.
- **A starter's key never changes**; its name, colours and drawing may, and then `PREVIOUS_STARTERS` keeps the old values so Refresh can tell an
  untouched look from an edited one. Its rows are never changed.
- **The brand check informs and never blocks**; it shows a mark and words, and the card and the editor give the same verdict for the same look.
  On a client's Brand customization a look outside the palette is "Mixed brand: " (information colours), never "Needs a look": a client visit
  is a mixed brand. No legal line (a legal description, disclaimer, copyright or privacy notice) is written into the app without its wording
  from the firm's Legal, Risk, OGC or Privacy team (REFACTOR-62 section 12).
- **No word in a comment or a file under `migration/` may add a Tailwind rule to the participant page** ("table" did, once, in this prompt):
  `npm run test:bundle` after every new file or comment.

## Rules from Prompt 63 (the Dec 15 design, drag to rank, the calendar counts; keep them holding)

The record is [REFACTOR-63.md](REFACTOR-63.md); the decisions are in
[DECISIONS.md](DECISIONS.md#the-dec-15-design-drag-to-rank-the-calendar-counts-prompt-63).

- **A ranked question is one ordered list** (`pager/RankList.svelte`, its rules in `lib/participant/drag-rank.js`): a handle to drag by (Pointer
  Events with `setPointerCapture`, never the HTML drag and drop API; `touch-action: none` on the handle only), Move up and Move down buttons of
  44 px, the handle's keys (Space lifts, the arrows move, Space or Enter drops, Escape puts back) and a polite region that says each step. A tap
  still ranks. A move saves the whole list, top choice first: the shape a ranked answer always had. Single and multiple choice are never draggable.
- **The rows slide only through `slideRows`** in `lib/motion/motion.ts` (the quick duration and the standard curve of `TOKENS`), at the full
  level only: reduced motion, the client's switch and the governor turn it off.
- **The participant page grew by the drag code alone, 2,188 B** (`PHASE_63` in `scripts/bundle-budget.js`: 195,220 B to 197,408 B gzip), by
  the owner's answer 2. Nothing else of Prompt 63 is on it.
- **Straight Talk is ranked voting** in the seed. A site keeps its own question's type; the facilitator changes it in Content (QA-TESTING item 555).
- **One popover card on the admin page**: `admin/ui/InfoPopover.svelte` (title, lines, an EXAMPLE row; tokens only). A popover keeps its own
  behaviour and placement; a `title=` that carries information is the card, one that repeats the visible label stays. No other admin file writes
  `role="tooltip"` (`scripts/test-info-popover.js`).
- **The date picker's `counts`** (a day's key to a number) and `countLabel` are optional; only Today passes them. The badge shows from 1, "9+"
  past 9, never "0", nothing while loading; the day's name carries the number and the badge is `aria-hidden`. Today's counts come from the sessions
  it already holds, with the day list's own rules (`countSessionsByDate`): no request of their own.
- **"Copy from existing client"** is in the Activities header beside the Session picker; the bar under the cards keeps Save to client template.

## Rules from Prompt 65 (access management on Setup; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#access-management-on-setup-prompt-65).

- **`MATRIX` is the default and does not change** for a site's grid. The site's changes are cells that differ, in
  `PMSAppSettings.AccessOverrides`; `applyOverrides` (`lib/access/access-overrides.js`) is the only reader of a stored value, and it clamps:
  the Super admin column, the five locked rows (`LOCKED_ACTIONS`), a word an action does not allow (`ALLOWED_CELLS`) and a broken dependency
  (`DEPENDS`) are ignored and listed, never applied. Unreadable or of another version is the defaults: never fail open.
- **One effective matrix per page**: `can.js` reads `currentMatrix()`, set by `setMatrixOverrides` from the sign-in's own `$batch` and at
  each recheck. Nothing else reads `MATRIX` to decide access; a screen asks `can()` or `canView()`, never `role === ...`.
- **`access.configure` is No for every role**, and its column is nobody's on the admin page (`FIELD_WRITES.appsettings.accessOverrides`): the
  grid is changed on Setup only, by the site owner.
- **A View cell is a screen that shows and changes nothing**: Activities and Brand through `ViewOnly`, Today with the shared notice and no Go
  live, Start or End, Guests & QR with every write off. A new screen with a write must say what View means for it before View is allowed for
  its action (`VIEWABLE` in `lib/access/access-overrides.js`).
- **Every save and Reset to defaults writes one audit line** (`access-grid`), and a save is refused when the stored `rev` moved.
- **No request more**: the admin page's sign-in `$batch` carries the settings item; Setup reads only on Read the grid. The participant page's
  build leaves the column out (`__PMS_PARTICIPANT__` in `migration/vite.config.ts`), so its requests and bytes do not change.

## Rules from Prompt 66 (Go live, guests before live, settings while live; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#go-live-guests-before-live-settings-while-live-prompt-66).

- **A write names only what it changes.** `spMutate` (`lib/data/core.js`) reads the item for its ETag and MERGEs the changes alone; it never echoes
  a column it read. A new update path does the same (`updateItemIfUnchanged`, `updateClientWith` and `spWrite` already did).
- **A guarded column is asked only when it changes.** The write guard lets `PMSAppSettings.AccessOverrides` through when its value is the one the
  page last read (`storedOverrides()` in `lib/access/can.js`), or empty with nothing stored; any other value is refused for every role, the Super
  admin and the site owner too ("Only the site owner can change the access grid, on Setup."). The other guarded columns are checked as before.
- **A Super admin can do every action but `access.configure`**, whatever the stored grid says, and the site owner with no row of their own is a
  Super admin. No role is given `access.configure`.
- **Guests and personal QR codes belong to a session of the client that is upcoming or live** (`guestSession` in `lib/data/records.js`):
  `createVisitor`, `addGuests`, `provisionGuestCodes` and `provisionQrToken` refuse an ended session (`session-ended`), a missing one
  (`session-missing`) and an archived client's (`client-archived`), and the write guard still holds each to the person's clients and sessions.
- **Going live destroys nothing made beforehand**: the replaced live session's unscanned codes still expire; an upcoming session's codes are
  never touched by another session going live or ending.
- **A code scanned before its session is live** is refused before anything is written ("This session has not started yet. Please try again
  when your host says it is time."): the code stays unused and no visit or iPad row is written; it works once the session goes live.
- **Guests & QR picks a session** (`guestSessionChoices`, `pickGuestSession`): live first, then upcoming soonest first, then the latest ended;
  the default is the live one, else the next upcoming, else the latest ended; the address keeps it (`#clients/<id>/guests?session=<id>`), and a
  pick is remembered per client. Today's "Open Guests & QR" lands on the session it was about. With no session: "<Client> has no upcoming
  session. Add one under Sessions & team." and a button to the client's page.
- **The four Session settings change while the session is upcoming and while it is live** (`settingsState` in `lib/admin/today-day.js`),
  for a person with `events.run`; an ended or missed session's are read only. Each write names only its own column. A switch to Staff
  sign-in, and a switch to personal codes while live, asks first (`STAFF_SWITCH_CONFIRM`, `QR_SWITCH_CONFIRM`); neither deletes a guest, a
  code, a visit or an answer: Staff sign-in expires the codes nobody scanned, and switching back does not bring them back.
- **A switch is 32 px tall on a touch screen** (`.adm-switch` under `pointer: coarse`, `styles/admin/look-surfaces.css`): Today's switches
  show while live on the iPad that runs the day, and `devices.spec.ts` measures them there.

## Rules from Prompt 67 (the dashboard's calculations; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#the-dashboards-calculations-prompt-67). No schema change, no request, no counting rule changed.

- **Every index of confidence takes each session's mean After as a share of its scale** (`shareAfterOf` in `lib/results/index-math.js`:
  `meanAfter / summary.scaleMax`, each session weighed by its Afters): the confidence index, a client's, a session's, the trend and the change.
  A 5-point session at 4 and a 10-point one at 8 are alike (100 and 100). With one scale in view and in the baseline the scale cancels and every
  figure is the ratio of the raw means, as before. A summary with no scale keeps its raw mean, as a scale of its own (`summaryOf` has written the
  scale beside every mean After since summaries began: none is expected). `meanAfterOf` is the raw mean and gives the low-sample `n` (the Afters).
- **"The quarter before" is the period before** (`baselinePeriods`): the window moved back by as many quarters as it covers, as long as it, just
  before it, never overlapping: a quarter, or a month or days inside one, against the quarter before; FY27 against FY26; days over three quarters
  against the three before them. A client's **change** is against the same period. "Same quarter last year" moves each quarter back four (FY27
  against FY26); a custom range of more than four quarters would overlap its year-earlier window by the quarters past the fourth. The headline says
  "the period before" when the window covers more than one quarter, "the quarter before" otherwise.
- **A session is in the quarter of its day** for the moving baselines, the change and the trend (`periodFor`), as the window keeps it by day, so a new
  fiscal start month moves them at once; only the Fiscal year list and a Leadership period's reads keep the stored `Period`. With one start month
  the stored quarter is the day's (planning and Edit a session write both), so nothing moved.
- **Today is the person's own calendar day** (`localDay` in `lib/results/fiscal-period.js`), never the UTC date: the dashboard's default quarter and
  month and Export report's file name. (The leader report's and the summary pack's file names keep their UTC day: not part of the dashboard.)
- **June is Deloitte's fiscal start**, no longer an assumption: the year runs 1 June to 31 May and is named by the year it ends in (FY27 = June 2026 to
  May 2027), confirmed from Deloitte's published FY2026 results on 16 Dec 2026. The default and the setting did not change.
- **The oracle recounts both rules by its own code** (`scripts/oracle-results.js`: scales of 3, 4, 5, 6, 7 and 10 points side by side, every score in
  420ths of its scale; windows of a quarter, a year and two quarters, with each client's change), and `scripts/test-dashboard-calculations.js`
  shows it catching a raw-mean index and an overlapping baseline.

## Rules from Prompt 68 (planning a session; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#planning-a-session-prompt-68). No schema change, no counting rule, no access cell changed.

- **The day rule.** Planning uses the browser's own calendar day (`localDay` / `localDate`), never the UTC date; times are stored as planned,
  with no zone, and never converted. The Add and Edit session drawer says so under the date: "Dates and times are in your time zone (IST)."
- **Planning limits** (`lib/admin/plan-limits.js`). A session is planned from today to `PLAN_AHEAD_YEARS` (2) years ahead: the calendar greys
  the other days (`min`, `max`; the previous-month arrow is off when that month is wholly past), and the form says "Choose today or a later
  date." or "Choose a date within 2 years.". On today the start time list begins at the current quarter hour, floored, and an earlier time is
  refused: "Choose a start time from 4:15 PM on, or another date.". A new date that refuses the chosen start time clears it. The form is checked
  again with the clock of the moment Save is pressed.
- **Edit session.** An Upcoming or Not held session keeps to the limits only when its date or time changes (it may be renamed where it is, or moved
  to a later day); an Ended session may still be corrected to any day, with its confirmation; a Live or In progress one keeps its date and time.
- **The backstop is the write guard** (`lib/access/guard.js`, admin page only): `planSession`'s create and `updateSessionPlan`'s move of a session
  that has not ended are refused for a day before today or past the limit (`date-in-past`, the form's words). The data layer itself holds no date
  limit, so the participant page does not carry one.
- **One session of a client at one date and time**, on Add as on Edit (`SAME_TIME`, beside Start time). Two people adding the same at once: the
  second is told "Another session was just added at that time. Choose another start time." (`session-time-taken`, by the write guard: it refuses
  `<id>-2` when it knew `<id>` only as the same client, date and time, and allows it when it last knew `<id>` as another day or time, a moved
  session); `lib/data/planning.js` is as Prompt 67 left it, so the participant page is byte for byte unchanged.
- **The calendar says why a day is greyed** (`offWords`, `lib/admin/field-dates.js`): after the day's name, "not available, before {first day}"
  or "not available, after {last day}", on every DatePicker with `min` or `max`.
- **Not held.** A session planned on a day before today that nobody ran (not ended, live or in progress) is "Not held" on the screen
  (`sessionStatus(session, liveId, today)`): in the client's Sessions list and in Today's schedule of a past day, with the ended look, in the Ended
  group, never above Upcoming, never counted or picked as upcoming. Nothing is written; Edit and delete stay.
- **Go live on another day.** When the selected session's date is not today, Go live asks first: "Go live and set its date to today" (written as
  Edit session writes it, before it goes live) or "Go live, keep the planned date"; Cancel does nothing. Moving needs `clients.manage`; where it
  cannot be done the dialog says why and offers only to keep the date.
- **Give access.** The end date (`validUntil`) starts at today; one in the past is refused by the form and by `grants.js`. A Leadership period's
  first and last day may be past. Results', the Audit's and Today's date pickers look back by design and keep every day.

## Rules from Prompt 70 (the access email through SharePoint Server's own SendEmail; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#the-access-email-is-sent-through-sharepoint-servers-own-sendemail-prompt-70); what Send does, the
farm's needs and Setup's card in [MAIL.md](MAIL.md). Prompt 69's outbox and Power Automate flow are superseded: the site is SharePoint Server, which
a cloud flow cannot reach. Schema version 13 is unchanged but for the words `PMSMailOutbox.Status` may hold; no access cell, counting rule or names
rule changed.

- **One request sends mail**: `sendEmail` (`lib/data/mail.js`, over `core.js`'s `spHttp`, passed on by the staff door `lib/data/staffService.js`), `POST /_api/SP.Utilities.Utility.SendEmail`
  with the request digest. One To, the sender's copy or none, the header `content-type: text/html`, `Reply-To` the sender; never a `From`, never
  a list of addresses. A stale digest is renewed once; nothing else is sent again, a 429 and a 503 included. No Power Automate, no Microsoft Graph,
  no other address.
- **What the answer means is fixed**: 200 with anything but `false` (PCOE answers `{"d":{"SendEmail":null}}`) is Sent; `false` or a 4xx is
  Failed; a 500 about e-mail or SMTP, a 404 or a 410 is "not set up" (Failed); any other 5xx, a dropped connection, a time-out or a reply that is
  not JSON is Unconfirmed.
- **One module holds the rules** (`lib/access/mail-send.js`, handed the data service): who may send (`team.assign` or `users.manage`), the
  recipient (a person in PMSUsers at that stored address; a test only to the sender), one address, the copy (the sender or no one), a one-line
  subject of at most 200 characters, a body of at most 8,000, one message a RequestId (in the page's memory and the log), the two-minute rule unless
  the earlier one Failed, and one log row after the answer (add only). The admin page's write guard holds the same at the request
  (`checkSendEmail`, and `checkMail` for a log row: Sent, Failed or Unconfirmed), and refuses any update or delete of a log row.
- **Never claim more than SharePoint said.** "Sent to the mail server", never "delivered" or "arrived"; the audit says "Sent to mail server", "Send
  failed" or "Send unconfirmed". Send again: two minutes after Sent or Unconfirmed, at once after Failed. The panel's one tick goes through
  `lib/common/page-watch.ts` and sends nothing.
- **No PIN, QR code, participant link or another person's data in a message**: the access email names only the person's own role, places and dates.
- **The participant page carries none of it** (the owner, 17 Dec 2026): the schema adds the list on the staff pages only (`STAFF`); `sendEmail` is
  passed on by the staff pages' second door, `lib/data/staffService.js`, never by `dataService.js` (whose every name the participant page carries),
  and nothing the participant page reaches imports that door (`scripts/test-data-modules.js` walks its imports, lazy ones included). `core.js`'s two
  lines for sending are each one `if (typeof __PMS_PARTICIPANT__ === 'undefined' && ...)` statement, which its build drops whole. A call only the
  staff pages make, if it needs a new data-layer name, goes on that door.

## Rules from Prompt 71 (one rule for a session's status; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#one-rule-for-a-sessions-status-left-open-prompt-71) (the owner, 17 Dec 2026).

- **One rule.** A session's status is `sessionStatus(session, { now, today })` (`lib/admin/today-sessions.js`; until Prompt 72 it took the
  settings item's `liveId`) and nothing else, in this order:
  Ended (stored `completed`; never live, never left open), Live (its own row says so: Prompt 72), Left open (stored `in-progress`, its day
  before today) or In progress (stored `in-progress`, today, later or no date), Not held (before today) or Upcoming. The words: Live | N
  participants (Today's pill), Live, In progress, Left open, Ended, Not held, Upcoming (`statusWords`, `statusWord`). `today` is the browser's
  day and has no default: every call gives it (`''` only where the day cannot matter, as Copy activities' refusal). A screen that shows a
  session's status takes it from here; a new comparison of the stored Status is a data rule, listed in `scripts/test-session-status.js`.
- **Left open.** Started on an earlier day and never ended. Today: in the Ended group with the warning look, counted in "Ended"; its card says
  "This session was started but not ended" and "Scheduled for {day}, {time}. No one ended it." (the guests who joined only where the page holds
  them; Today does not, and reads nothing more), its settings are read only ("Settings used for this session."), no Go live, no readiness, and
  End session for a person with `events.run`. The client's page: sorted with the ended ones, never above Upcoming, counted in "Past sessions"
  (with Ended; never Not held), Edit for the title only. Results: its word, no refresh note. The wall: no Live mark.
- **Nothing is written by itself.** No session is ended, and no pointer cleared, without a person pressing End session. Ending a left-open session
  leaves what is live as it is (`endIt` replaces Today's live state only for the session `PMSAppSettings` names).
- **Live is the rule's, never the raw pointer.** End session leaves `PMSAppSettings` naming the ended session, so every "is live" asks the rule
  or `liveStatus` (`lib/admin/admin-today.js`): the Clients line says "Live: ..." only for a session it holds that has not ended; Today's
  one-live words and Go live's switch dialog use `liveStatus`; the Clients list's "live now" too.
- **Data, not words**: the places that compare the stored Status to decide what may be written, read, counted or refused (the data layer, the
  write guard, Copy activities' refusal, the delete dialog's point, the Leadership dashboard's ended sessions, the leader report's own line,
  Setup's tools) are listed with their reasons in `scripts/test-session-status.js` and are not the status a screen shows.

## Rules from Prompt 72 (many sessions live at the same time; keep them holding)

The decisions are in [DECISIONS.md](DECISIONS.md#many-sessions-live-at-the-same-time-prompt-72) (the owner, 18 Dec 2026); the design and
the record in [MULTI-LIVE.md](MULTI-LIVE.md). Where a rule of Prompt 71 above speaks of the session `PMSAppSettings` names, of `liveId` or of
`liveStatus`, this is what holds now.

- **Live is the session's own row.** `IsLive`, `LiveSince`, `LiveUntil` of `PMSClientSessions`. Whether a session is live is asked of
  `lib/schema/live-rule.js` and nowhere else: `isLiveNow(session, now)` (not ended, `IsLive`, now before `LiveUntil`) lets a guest in;
  `isHeldLive(session)` (not ended, `IsLive`) is what a person must stop or end and what refuses a delete. A session's status on a screen
  is `sessionStatus(session, { now, today })` (`statusOf` and `wordOf` for a screen that holds the day).
- **Go live writes one row.** `goLive({ sessionId })` (`lib/data/records.js`) writes the session's own item with the version it read, and
  nothing else: never another session, another session's codes or the settings item. `stopLive` writes `IsLive` false and ends nothing;
  `endSession` ends that session and expires only its own unused codes. A new way to go live goes through `goLive`.
- **The old pointer is nobody's.** Nothing under `migration/src` reads `ActiveSessionId`, `ActiveClientId` or `ActivatedAt` but Setup's
  one-time move (`lib/setup/provision.js`) and Setup's check (`lib/setup/live-sessions.js`); nothing writes them. No pointer write "for
  older pages". `scripts/test-multi-live.js` scans the source.
- **The limit.** `liveLimit(settings)`: `MaxLiveSessions`, 1 to 30, 10 when empty. Go live refuses at it with "The limit of {n} live
  sessions is reached. End one first, or ask a Super admin to raise the limit in Setup."; Today says the same before the press.
- **A guest's page goes by its session.** The link is `index.html?s=<sessionId>` (`lib/participant/session-link.js`); the page reads that
  session, its client and its activities and nothing of another. With no session named it never lists sessions: one live opens, several say
  so. No request is added to the participant's timer, and the timer never reads the settings item.
- **No request for each live session**, on any timer or load: Today, Results, the Live display's chooser and Setup read every live session
  in one query (`IsLive eq 1`, indexed) and their participants in one batch.
- **Nothing ends or stops a session by itself.** After its day a live session takes no guests and says "Left open"; a person presses End
  or Stop live.
- **The scale is rehearsed**, not assumed: `npm run load:multilive` after a change to the participant's timer, the saves, Go live or End.

## Rules from Prompt 73 (a full backup and its restore; keep them holding)

The runbook is [BACKUP.md](BACKUP.md), the decisions [DECISIONS.md](DECISIONS.md#a-full-backup-and-its-restore-prompt-73).

- **Every list of the schema is decided** in `BACKUP_PLAN` (`migration/src/lib/setup/backup.js`): always, with the answers, only when asked,
  or never. A new list needs a row there, or `scripts/test-setup-restore.js` fails. PMSAdminUsers is never; a column marked `secret` in
  `pms-schema-meta.js` is in no file.
- **Restore only creates.** `lib/setup/setup-restore.js` has no update and no delete; it keeps ids; a session is written with `IsLive` false.
  After a request that was not answered it reads which records are there before it sends again.
- **Setup's card is still `MoveContentCard.svelte`** with the heading id `import-heading`; its name is "Restore a backup". The version 1
  import (`lib/setup/setup-import.js`) is not to be changed: the owner's old files go through it.
- **The bulk calls are Setup's alone**: `lib/data/bulk.js` through `lib/data/setupService.js`. Nothing the participant page or the admin
  page reaches may import that door (`scripts/test-data-modules.js`, `scripts/test-boundaries.js`), and the participant page was allowed
  no byte (`PHASE_73` in `scripts/bundle-budget.js`). A new word in a file under `migration/` can still add a Tailwind rule to it.
- **Only Setup waits 60 seconds.** The longer wait is an argument of Setup's calls; the pages' 20 seconds is not to move.
- **The notes** `last-backup` and `last-restore` are items of PMSAppSettings with their own ids, never columns; a backup does not hold them,
  the `site-groups` item or the version item.
- If you touched Backup, Restore, the notes or Create's patience: run `node --test scripts/test-setup-backup.js scripts/test-setup-restore.js
  scripts/test-setup-restore-card.js scripts/test-setup-patient.js scripts/test-setup-backup-note.js`, `npm run test:bundle`, and the
  `setup-manage-backup`, `setup-provision` and `setup-overview` specs.

## Rules from Prompt 74 (who may open the participant page; keep them holding)

The model is [SHAREPOINT.md](SHAREPOINT.md#who-may-open-the-participant-page-prompt-74), the decisions
[DECISIONS.md](DECISIONS.md#who-may-open-the-participant-page-prompt-74).

- **The app adds to one site group from Setup: PMS participants.** `addToParticipants` (`migration/src/lib/setup/participant-access-tools.js`)
  refuses any other group's id before a request is sent, and its write filter lets through `/web/ensureuser` and that group's `users` only. It
  removes no one, from anywhere.
- **A name that means everyone is never added**, and is refused by name: "Everyone", "All Users", "Authenticated Users", an all-users claim
  (`everyoneProblem` in `migration/src/lib/setup/participant-access.js`), checked on what was typed and again on what the site resolved.
- **An iPad account is a participant and nothing else.** A Super admin, a site owner, a person with a role or a member of another PMS group
  named as one is a finding of the card; the admin page shows it No access (`signInStep`, reason `ipad-account`). That guard is not a
  boundary: the boundary is the account's lack of roles and groups.
- **The card reads only when its button is pressed, and keeps nothing**: no browser storage, nothing a reload needs.
- **The box "What everyone in this group can do" and SHAREPOINT.md say the same sentences.** Change them together.
- **No data call, column, version or audit word was added**, so the participant page carries nothing of this but its own "You do not have
  access" screen (`migration/src/lib/participant/no-access.js`).
- **A call no site has answered stays marked ASSUMED** in the code and in SHAREPOINT.md until its QA item (641 to 645) is done.

If you touched the card, its tools or the fake's groups: run `node --test scripts/test-participant-access.js scripts/test-ipad-guard.js`. If you
touched the participant page's start: `node --test scripts/test-participant-no-access.js scripts/test-participant-waits.js`, then `npm run test:bundle`.

## Rules from Prompt 77 (the restored people into the site groups; keep them holding)

The decisions are [DECISIONS.md](DECISIONS.md#the-restored-people-into-the-site-groups-prompt-77).

- **Setup adds to the three managed groups and removes no one.** Every write of `migration/src/lib/setup/site-groups-sync.js` goes through
  `onlyManagedGroups`: `/web/ensureuser` and the three groups' `users`, for a site owner. PMS participants is Prompt 74's card's alone.
- **Nothing says "Synced" that was not read.** A Re-check that read no membership says "Not checked".
- **Restore never overwrites.** Only Refresh summaries (`migration/src/lib/setup/summary-refresh.js`) replaces a row, a derived one, and it writes no
  other list. The numbers are `rebuildSummaries`': no second builder.
- **Compare excuses a picture's address, never its file.**

If you touched any of these: run `node --test scripts/test-site-groups-sync.js scripts/test-site-sync.js scripts/test-restore-follow-up.js
scripts/test-setup-restore.js`, and the `setup-site-groups` spec.

## Architecture (Prompt 44; keep it holding)

A refactor of structure only: the pages were compared with `pms-43`'s, picture by picture and byte by byte, after every step. The record is
[REFACTOR-44.md](REFACTOR-44.md).

- **Layers, low to high**: `lib/schema`; `lib/data` (its door `dataService.js`); `lib/common`, `lib/settings`, `lib/access`; `lib/participant`,
  `lib/results`, `lib/brand`, `lib/effects`, `lib/motion`; `lib/admin`, `lib/exports`, `lib/setup`; the screens and pieces (`components/`,
  `pager/`, `routes/`, `admin/`, `setup/`, `preview/`); the apps; the entries. A layer never imports a higher one; `styles/`, `assets/` and
  `unsupported/` are no layer and anyone may use them. Nothing the participant page reaches is in `admin/`, `lib/admin`, `lib/exports` or
  `lib/setup`. Outside `lib/data` only `dataService.js` is imported (and its two helpers with no state, `read-groups.js` and `session.js`).
  No import cycle; every `.js` and `.ts` module has its header. `scripts/test-boundaries.js` builds the import graph and prints each breach;
  its `ALLOWED` list holds the eleven known exceptions, each with why, and only shrinks.
- **The preview door**: the admin's screens show the participant's own pieces (Brand Studio's preview, the activity preview, a guest's
  avatar, the wordmark) only through `migration/src/preview/index.ts`, which re-exports them and holds no code.
- **The tab registry**: the admin page's six tabs are `ADMIN_TABS` in `lib/admin/tabs.js` (id, words, icon, the actions that open each from
  `TAB_ACTIONS`, order, whether the PIN's legacy admin sees it); its addresses are `lib/admin/router.ts`'s pure functions. `AdminApp.svelte`
  only wires them, and chooses each tab's screen by id (`scripts/test-admin-router.js`). A tab is one row there.
- **The admin's shared pieces** are `admin/ui/`: `PageHead` (a screen's title row: icon, title, one line, actions), `ConfirmDialog`, `Pager`,
  `StickyBar`, `Breadcrumb`, `Fold`. A piece goes there when three screens or more would write it. A screen's scoped styles do not reach the
  markup a child component draws: a screen that styles the title row (`.clients > *`) names it (`:global(.clients__head)`), or keeps its own
  markup (People, a person's page). `scripts/migration-tests/admin-ui.spec.ts` holds the title row.
- **The admin's sheets** are `styles/admin/`: `index.css` imports, in one order, the parts that were `admin.css` (Setup loads it too), and
  `look.css` the three parts of the look that were `admin-look.css` (the admin page alone, after it). Not cascade layers: the legacy sheet and
  every component's own styles are not in a layer and would beat every rule that is (Prompt 44 measured it: seven screens changed). A
  declaration that a later rule of the very same selector always overrides, on a selector Setup never draws, is not written. The one
  `!important` is print's `no-print`.
- **Colour** is a token (`styles/admin/tokens.css`, `styles/results-tokens.css`); a hex value in the admin's code is a data colour, marked
  `data colour:` where it is written and listed in `DATA_COLOURS` (`scripts/test-admin-palette.js`).
- **File sizes**: a `.svelte` under 450 lines and a `.js` or `.ts` under 500 is the target. A module over it is split by moving whole
  declarations into parts and passing every name on from the old path (`export { ... } from`), so no import changes; a test that reads its
  text by path reads the parts too. Known exceptions, with why: `lib/data/core.js` (all of the data layer's state and its one request path,
  under Phase 17's 600), and the fifteen components over
  450 lines (REFACTOR-44.md, "Chosen not to do"). The leader report's layout (Prompt 51, Phase E) is one frame,
  `leader-report-frame.js` (the page being filled, its fonts and helpers), handed to its four sections, `leader-report-glance.js`,
  `-activities.js`, `-people.js` and `-counting.js`; `leader-report-layout.js` calls them in order and passes their names on.
- **Tests and exports**: `npm test` runs `scripts/tests.manifest.json`'s groups; every `scripts/test-*.js` is in one group, or excluded with why
  (`scripts/test-package-scripts.js`, which also fails on a script key written twice). An exported name of `lib/` nothing else uses is listed,
  with why, in `scripts/unused-exports.baseline.json` (`npm run docs:check`). A `const` keeps its export even if only its own module reads it:
  the bundler treats an exported const otherwise, and taking the export away made the pages bigger. A long suite that records requests is
  split into parts in a folder of its own (`scripts/admin-today/`, `scripts/participant-storage/`: a `fixtures.js` and one file a theme, not
  named `test-*`), which the old file imports in their old order and runs in one process, so its request baseline and its closing check that
  no request reached another list still see every test (Prompt 51, Phase F).
- **The refactor's pictures**: `npm run test:refactor` (build first) compares 31 screens with `test-results/refactor-before/`; record them
  again only on purpose (`-- --update-snapshots`), on a branch whose pages are the ones to keep.

## Before finishing a change

- Always: `npm run check:svelte` and `npm test` (the documents, the module map and the project map among it). If you added, moved or renamed a
  module or a file a document names: `npm run docs:modules`, `npm run docs:project-map`, and `npm run docs:check` (see "Rules from Phase 14").
- If you touched session/track/response flow: run `npm test`.
- If you touched the data layer (`migration/src/lib/data/`): all of it is in the participant page, and every mocked suite sends its requests through it, so also run
  `npm run test:bundle`, `npm run test:baseline` and `npm run test:migration` (`scripts/test-data-modules.js` and `scripts/test-data-surface.js`, in `npm test`, hold its shape). If you removed or changed a test on purpose, or changed on purpose what the code sends, see `--amend`, `--code` and `--explain` under `npm run test:baseline`.
- If you touched how a page starts, its settings, a `PMS_` build value, or anything in `migration/src/lib/data/` that builds an address or spells a list
  title: run `npm run test:settings`, `npm run test:namespace`, `npm run test:baseline` and `npm run test:bundle` (the participant page has no allowance of its own
  to spend: it may not grow beyond where the newest phase left it, `PHASE_10J`), then `settings-file.spec.ts`, `setup-deployment.spec.ts` and `request-baseline.spec.ts` in
  all three engines.
- If you touched what the participant page reads or writes, when it reads it, or what a screen waits for (`lib/participant/boot.js`, `lib/participant/activity-content.js`, `experience.svelte.ts`,
  `participantData.ts`, `answer-store.js`, `App.svelte`, `Welcome.svelte`, `Agenda.svelte`, `ActivityPager.svelte`, or a participant path of `migration/src/lib/data/`): run
  `node --test scripts/test-participant-waits.js` and read its table; a moment that takes another round needs a reason (see "Rules from Phase 10j").
- If you added or changed an item read (in `migration/src/lib/data/`, or anywhere under `migration/src`): it must name its columns, through `selectOf` (see "Rules from Phase 10h"); run
  `node --test scripts/test-named-reads.js`, `npm run test:baseline` and `npm run test:namespace`, and the strict mock will refuse it in every suite if it does not.
- If you touched `spHttp`'s reading of a refusal, or a caller of 409: run `node --test scripts/test-duplicates.js` and `npm test`.
- If you named a new column, or renamed one: no column may be named like a SharePoint list-item property (`npm run test:schema` lists them); a rename is a new `VERSION`, an entry in
  `RETIRED`, and Setup's plan, Create and Mark ready bring an older site up (`node --test scripts/test-schema-upgrade.js`); the request baselines follow it by translation, never by a
  new recording (see "Rules from Phase 10i").
- If you touched a sentence a page shows that names a list: take the title from `sharePointListTitles()` (or `listTitles()` on Setup), never spell it; run
  `node --test scripts/test-shown-names.js`.
- If you touched `migration/src/lib/results/results-chart-model.js`, `admin/charts/`, `styles/results-tokens.css`, `LiveDisplay.svelte` (or its parts `LiveStage`, `LiveSections`) or `AdminResults.svelte`: run `npm run test:charts`,
  `npm run test:bundle` (the participant page's Tailwind rules) and the `results-charts-*` and `live-display*` specs in all three engines, and look at `test-results/charts/`.
- If you touched `lib/admin/session-delete.js`, `dataService.listItemKeys` or `deleteByKey`, or added a list or column that holds a session id: run
  `node --test scripts/test-session-delete.js` (it fails until the list is in `SESSION_OWNED` or `KEPT`) and `session-delete.spec.ts` in Chromium and WebKit.
  If you touched Results' order: `node --test scripts/test-admin-results.js` and `results-order.spec.ts`. If you touched Content's question editor or
  Results' Restart form: `content-edit-in-place.spec.ts`, `results-restart-inline.spec.ts` and `admin-content.spec.ts`.
- If you touched any `server/data/*.json` by hand: run `npm run validate:data`.
- If you touched Setup's plan, Create, Mark the site as ready, Add an admin, the seed-file import or the fake's site building: run `npm run test:provision`,
  `npm run test:baseline`, `npm run test:namespace` and `npm run test:bundle`, then `setup-provision.spec.ts` and `setup.spec.ts` in all three engines, and see
  "Rules from Phase 10c-3".
- If you touched who sees or reads what (`lib/access/scope.js`, `owners.js`, `guard.js`, `lib/data/read-scope.js`, a screen's reads or the buttons a role gets): run `node --test scripts/test-scope.js scripts/test-access.js`, `npm run test:baseline` (a global role's requests must not change) and `role-scoping.spec.ts` in Chromium and WebKit; every action must appear in the role matrix and every non-"no" cell must have its test.
- If you touched a list or a column: change `migration/src/lib/schema/pms-schema.js` and `pms-schema-meta.js` together, run `npm run build:lists-reference`,
  `npm run test:schema`, `npm run test:baseline` and `npm run test:bundle` (the participant page carries `pms-schema.js`), and see "Rules from Phase 10c-2b".
- If you touched the sample pictures, `lib/setup/sample-seed.js`, `lib/setup/sample-clients.js` or Setup's seed: run `npm run test:sample-pictures`, `npm run test:baseline`,
  `npm run test:namespace` and `npm run test:bundle`, then `sample-pictures.spec.ts`, `setup.spec.ts` and `brand-studio.spec.ts`.
- If you touched the release package, its documents or the permissions: run `npm run test:release-package`, then `npm run package:release` and
  `npm run test:rehearsal` on a committed tree.
- If you touched Brand Studio, a picture slot, `HeroPlate`, `AppShell`, `theme.js`, `client-theme.js` or `lib/data/pictures.js`: run
  `npm run test:brand` and `npm run test:migration`, and look at the screenshots `brand-*.png` in `test-results/admin/`.
- If you touched the leader report, its fonts or the participant CSV: run `npm run test:report`, `npm run test:report:mutations`,
  `npm run test:bundle` and `npm run test:migration`, and look at the pictures in `test-results/report/`.
- If you touched `migration/src/lib/exports/resultsExport.js`, `lib/results/results-chart-figure.js`, `lib/results/results-palette*.{js,ts}` or the report's results section: run `npm run test:report` (it holds the
  one-pager and the report's charts), `npm run test:report:mutations`, `npm run test:charts`, `npm run oracle -- --seeds 500` and `npm run test:bundle`, and LOOK at the pages
  (`npm run look:exports` renders every export, in greyscale too; `scripts/render-pdf-pages.js` renders any PDF; see "Rules from Phase 11b" and "Rules from Phase 13").
- If you touched any markup or CSS a person sees, a focus rule, a heading, a colour or a screen change in `migration/`: run `npm run test:a11y` (axe must find
  nothing: fix it, do not waive it) and `npm run test:devices`, and look at `test-results/a11y/reflow/` and `test-results/devices/`. If you touched an HTML shell,
  `src/unsupported/`, an entry's imports or the Vite configs: run `npm run test:unsupported`, `npm run test:bundle` and look at `test-results/unsupported/`.
- If you touched `lib/motion/`, a component's `use:motion` or a transition: run `node --test scripts/test-motion-plan.js scripts/test-motion-engine.js` and the
  `motion*` and `alignment` specs in Chromium and WebKit, read the table `motion-perf.spec.ts` prints, and look at the frames of
  `node scripts/local-site/filmstrip.js`. If you touched the Animations switch or a writer of ThemeJson: `node --test scripts/test-motion-switch.js`.
- If you touched `migration/`: run `npm run check:svelte`, `npm run test:foundation` and
  `npm run test:migration`; after changing a component, tokens or `app.css`, also
  `npm run test:styleguide` and look at the screenshots it writes.
- For UI/UX changes, check [QA-TESTING.md](../QA-TESTING.md) for the relevant manual
  checklist section (kiosk behavior, offline/reconnect, simultaneous-client merge, etc.) —
  most of this can't be caught by automated tests.
