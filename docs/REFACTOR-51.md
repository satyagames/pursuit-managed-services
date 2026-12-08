# Prompt 51: the refactor, round two (behaviour-preserving)

Branch `pms-51`, from `pms-50` (`cd3159c`). Not pushed. Round one is [REFACTOR-44.md](REFACTOR-44.md); this round picks up its "Found, not
changed" and "Chosen not to do" lists. The one rule is the same: nothing the user sees, and no stored data, may change: same pixels, same
words, same layout, same schema, same requests to SharePoint and the same number of them, same stored answers, same exports. A change that would
alter behaviour is not made; it is listed under "Found, not changed".

## How a phase is proved

- **The gate**, after every phase: `npm run check:svelte`, `npm test`, `npm run docs:modules`, `npm run docs:check`, `npm run test:bundle`,
  `npm run test:baseline`, the picture comparison, and the Playwright specs of what the phase touched, in Chromium and WebKit.
- **The pages' bytes**: the three pages are built under one name (`PMS_BUILD_ID=pms-cmp npm run build`), since Setup and the admin page embed
  the build's name. The participant page `index.html` must have the sha-256 below after every phase but F. The admin page must stay at or under
  its budget (730,000 B gzip, the owner's decision of Prompt 47) and should end smaller than it starts. The Phase A pages are kept, not
  committed, in `test-results/refactor51-pages-before/`.
- **The pictures** (`npm run test:refactor`, `scripts/migration-tests/refactor-baseline.spec.ts`, its config
  `migration/playwright.refactor.config.ts`): round one's spec still runs. Its 31 pictures were recorded again on `pms-50`, because the pages have
  changed since `pms-43`. The `pms-43` set is kept beside them in `test-results/refactor-before-pms43/`, and neither set is committed. The new set
  was checked stable over two more runs (31 of 31 the same, 0.1% of a page allowed).
- **The request baselines** (`scripts/request-baseline/*.txt`, 20 files) are never re-recorded. Their sha-256 values are listed below, and
  `npm test` (`scripts/test-request-baseline.js`) compares every recorded suite with them.

## Before (measured on `pms-50`, `cd3159c`, 8 Dec 2026)

| Measure | Before |
|---|---|
| Lines in `migration/src` (`.svelte`, `.js`, `.ts`; with the `.css`) | 53,617; 57,965 |
| Tracked files | 913 |
| `scripts/test-*.js`; Playwright specs | 138; 98 |
| `npm test` | 2,563 tests in 517 suites, all passing, 19.3 s (20 s by the clock) |
| `check:svelte` | 565 files, 0 errors, 0 warnings |
| `npm run test:bundle`; `npm run test:baseline`; `npm run docs:check` | 70 of 70; 38 of 38; passes (37 unused exports, each listed with why) |
| `.svelte` over 450 lines | 13: `MatrixRating` 1,497; `AdminResults` 912; `AdminToday` 832; `LeaderDashboard` 781; `AdminClients` 760; `LiveDisplay` 628; `ActivityPager` 567; `Styleguide` 509; `BrandStudio` 494; `AdminGuests` 480; `App` 475; `QuestionEditor` 464; `ContentActivities` 453 |
| `.js` / `.ts` over 500 lines | 3: `lib/exports/leader-report-layout.js` 612; `lib/data/core.js` 590 (its cap is 600); `lib/admin/admin-today.js` 504 |
| `ALLOWED` in `scripts/test-boundaries.js` | 11 (see below) |
| Admin screens on the loader | 0 of 11 |
| Participant page `index.html` | 495,253 B; 194,011 B gzip -9; sha-256 `984d769f0d3caae8335ac031226e1eadd932d2bfcfa7defae5ee34dfff6f1248` |
| Admin page `admin.html` | 2,083,341 B; 721,143 B gzip -9 by the system's gzip; 725,349 B by node's zlib, the budget test's measure (budget 730,000 B: 4,651 B left; see Phase G); sha-256 `df995361a2cd91f78d585b3267d023f400d0f3acc209ee655acabe00bda353ca` |
| Setup page `setup.html` | 1,378,751 B; 854,367 B gzip -9 (no budget); sha-256 `88aa7a9930f02fb7906ad9c0de23ac578a85a6fff26b346747854b08a39ac42a` |
| Pictures | 31, recorded on `pms-50`, stable over two more runs |
| Long suites | `test:report` 168 of 168; `test:report:mutations` 70 of 71 caught, the same one surviving as on `pms-43` ("The leader report's rules wear the client's colour again"); the oracle over 500 seeds, 0 differences, 7.1 s |

**The screens' scripts** (lines of the `<script>` blocks and of `<style>`, out of the file's total):

| Screen | Total | Script | Style |
|---|---|---|---|
| `admin/AdminToday.svelte` | 832 | 488 | 223 |
| `admin/AdminResults.svelte` | 912 | 467 | 306 |
| `admin/LiveDisplay.svelte` | 628 | 443 | 135 |
| `admin/AdminClients.svelte` | 760 | 430 | 185 |
| `App.svelte` | 475 | 417 | 0 |
| `pager/ActivityPager.svelte` | 567 | 400 | 82 |
| `admin/QuestionEditor.svelte` | 464 | 367 | 28 |
| `pager/MatrixRating.svelte` | 1,497 | 451 | 847 |

The eleven screens that write `let loading = $state`: `AdminClients`, `AdminContent`, `AdminGuests`, `AdminPeople`, `AdminResults`, `AuditReview`,
`ClientWorkspace`, `ContentQuestions`, `LeaderDashboard`, `PrintSheet`, `ReportingSettings`.

**The eleven `ALLOWED` edges**: `lib/data/pictures.js` to `lib/brand/asset-names.js`; `lib/data/planning.js`, `lib/data/responses.js` and
`lib/data/today.js` to `lib/participant/confidence-check.js`; `lib/data/responses.js` to `lib/participant/aop-answer.js`;
`lib/results/dashboard-model.js` to `lib/exports/leader-report.js`; `lib/results/dashboard-model.js`, `lib/results/index-math.js` and
`lib/results/session-summary.js` to `lib/admin/session-plan.js`; `lib/setup/setupData.ts` to `setup/sample-picture-data.ts`; `App.svelte` to
`dev/Styleguide.svelte`.

**The request baselines** (sha-256, first 12 characters): `browser-participant-start.chromium` `5c308ab29b82`, `.firefox` `333fcab1eb6b`,
`.webkit` `1d729734dfe8`; `test-admin-content` `de3c05d9f5b4`; `test-admin-today` `d8cc9ff42437`; `test-brand-storage` `2fa8117180e4`;
`test-leader-report-pdf` `1eaf9b9a65b2`; `test-live-display` `cb70aaa2917d`; `test-named-reads` `0d2271d07f10`; `test-participant-names`
`ccf3741caccd`; `test-participant-storage` `ee182eacafb7`; `test-provision` `5a6a505c896b`; `test-review-9a` `d3d0b0a19ce5`;
`test-sample-pictures` `ff5fd80e9674`; `test-seeds` `0e49b5f37e1d`; `test-session-delete` `246693318024`; `test-setup-admins` `9b83f68a049a`;
`test-sharepoint` `566bad6b6ad7`; `test-site-ready` `b6c703dec67a`; `test-text-limits` `ab64e9db6a6b`.

**What was red on `pms-43`, on these pages** (Chromium, `reflow`, `participant.spec` and `admin-explains`: 50 of 50 pass):

| Red on `pms-43` | Now |
|---|---|
| `reflow.spec.ts`, admin: every tab at 200% text size at 820 px | passes |
| `participant.spec.ts`, Admin Today and Guests and QR: live session, visit mode, roster, QR codes ... | passes |
| `admin-explains.spec.ts`, every tab: ... at most one main action, green | passes |
| `admin-explains.spec.ts`, Content: the chosen part is on the primary wash | no longer in the spec: 45-11 took it out when Content became a client's workspace |

Not run here: WebKit and the long browser suite (both at the end of the work). Prompt 50 noted WebKit's admin keyboard Go live and reflow at
200% and 320 px as already failing there.

## The plan and where it stands

- [x] **A** Baselines: the pages' bytes, the tests, the request baselines, the pictures, what was red. No code changed.
- [x] **B** Code moved down to the layer that needs it, the old path passing it on: two of the five moves kept, three measured and left (below).
- [x] **C** One loader for the admin's reads: a state machine in plain JS, its reactive wrapper, and one panel that draws its faces. All eleven screens moved.
- [x] **D** Thin screens: `AdminToday`, `AdminResults`, `LiveDisplay`, `AdminClients`, each script now about 20 lines over a state module and tested rules.
- [x] **E** The long JS modules: `admin-content.js` (Guests & QR rules out) and `leader-report-layout.js` (frame and four sections) split; four left, with why.
- [x] **F** The two long node suites split by theme into parts their old files run in one process; `MatrixRating`'s sheet measured and its move dropped (it changed the page).
- [x] **G** The documents and the rules that keep it: the decisions, the budget's own measure, before and after, and the next prompt's list.

## Notes from Phase A

- The brief counts 137 `scripts/test-*.js` and 97 specs; the tree has 138 and 98. The brief names two `.js` modules over 500 lines; there are
  three, because `lib/admin/admin-today.js` is now 504.
- **`ALLOWED` has an edge the brief does not move.** Its Phase B lists ten edges in four moves. The eleventh, `lib/data/pictures.js` to
  `lib/brand/asset-names.js`, leaves the list at 3, not "at most 2", unless the picture naming rule (and the `asset-specs.js` it reads) moves
  down too. Phase B says which it does.
- **What the pictures do not show.** The Guests & QR picture is taken with staff sign-in on, so no guest roster is drawn. There is no picture of
  Reporting settings, History of changes, or a client's Session and team card. For the Phase C screens without a picture, the proof is their
  specs and request counts. If a picture is added for one, it is recorded against the Phase A pages kept in
  `test-results/refactor51-pages-before/`, not against changed code.
- The README.md change in the working tree is not this work's. It is left uncommitted, as Prompt 50 left it.

## Phase B: code moved down to the layer that needs it

Each move is whole declarations cut and pasted unchanged into a module of the lower layer. The old module imports them back and passes them on,
so no importer, no test that reads source by path, and no request baseline changed. Each move was built under one name and compared on its
own with the Phase A pages; the participant page decided which moves were kept.

| Move | Pages (gzip -9, against Phase A) | Kept? |
|---|---|---|
| The fiscal period (`DEFAULT_FISCAL_START`, `periodOf`, `periodLabel` and their helpers) from `lib/admin/session-plan.js` to `lib/results/fiscal-period.js` | participant and Setup the same bytes; admin +6 B | kept: 3 edges fewer |
| The CSV cell (`csvCell` and its two patterns) from `lib/exports/leader-report-csv.js` to `lib/results/csv-cell.js` | participant and Setup the same bytes; admin within the +6 B above | kept: 1 edge fewer |
| The confidence check's records (`CHECK_KIND`, `ACTIVITY_KIND`, `beforeId`, `afterId`, `parseCheckId`, `isCheckRecord`, `kindOf`, `isCheckActivity`) from `lib/participant/confidence-check.js` to a new module in `lib/schema/` | participant 194,011 -> 193,975 B (495,253 -> 495,249 B raw: an unused `Object.freeze([...])` of the check's five labels is no longer emitted; every name the same); admin 721,171 B; Setup 854,354 B | left: the participant page changes |
| The Art of the Possible stored format (`MATRIX_TYPE`, `MAX_MATRIX_ANSWER`, `LEVELS`, `encodeAnswer`, `decodeAnswer`, `Grid`, `Shape`) from `lib/participant/aop-answer.js` to a new module in `lib/schema/` | participant +342 B; with only `MAX_MATRIX_ANSWER` moved (all the data layer reads), participant +37 B | left: the participant page grows |
| The picture names (all of `lib/brand/asset-names.js`, with `extensionOf` of `lib/brand/asset-specs.js`) to a new module in `lib/schema/` (the owner asked for this fifth move) | participant -173 B, admin -73 B against Phase A, Setup -388 B: every page smaller | left: the participant page changes |

After Phase B (the two kept moves):

| Measure | Phase A | After B |
|---|---|---|
| `ALLOWED` | 11 | 7: the data layer's four (the picture names; the check's records from `planning.js`, `responses.js`, `today.js`; the Art of the Possible answer from `responses.js`), Setup's sample pictures, the styleguide |
| Participant `index.html` | sha-256 `984d769f...` | the same bytes (`984d769f0d3caae8335ac031226e1eadd932d2bfcfa7defae5ee34dfff6f1248`) |
| Admin page (gzip -9) | 721,143 B | 721,149 B (+6 B; budget 730,000 B). The code is the same; the minifier's short names shift when a module is added, and that costs a few bytes of gzip |
| Setup page | 854,367 B | the same bytes |
| Lines | `session-plan.js` 191, `leader-report-csv.js` 79 | `session-plan.js` 167, `leader-report-csv.js` 64, `fiscal-period.js` 33, `csv-cell.js` 24 (headers included) |
| `npm test` | 2,563 tests, 19.3 s | 2,563 tests, all passing, 18.8 s (one earlier run failed the storage suite's 50 ms timing check while the machine was busy: see below) |
| `check:svelte` | 565 files | 567 files, 0 errors, 0 warnings |
| Request baselines; `test:baseline`; `test:bundle` | 20 files | unchanged; 38 of 38; 70 of 70 |
| Pictures | 31 | 31 of 31, no difference |
| `test:report`; mutations; the oracle; `test:charts` | 168; 70 of 71; 0 differences | 168 of 168; 70 of 71, the same one surviving; 0 differences over 500 seeds; 71 of 71 |
| Browser specs (Chromium and WebKit) | | `client-sessions`, `leader-dashboard`, `leader-report`, `reporting-settings`, `role-scoping`, `admin-guests`: 109 passed, 4 skipped by the config's WebKit lists |

Tests changed to keep their reach (none loosened): `scripts/mutate-leader-report.js` looks for a mutation's text in `lib/results/csv-cell.js`
too (`REPORT_PARTS`, `PASSED_ON`), so the three CSV-guard mutations are still made and still caught. `scripts/test-bundle-budget.js` also reads
`csv-cell.js` when it checks that report code uses nothing the admin build stubs. `scripts/test-boundaries.js` lost the four rows whose imports
are gone, and its comment says why the remaining data-layer rows stay. `docs/MODULES.md` was regenerated.

**Chosen otherwise than the brief.** Step 4 names `COUNTING_RULES`, but `lib/results/dashboard-model.js` never imports it. Its one import from the
leader report is `csvCell`, so `csvCell` is what moved. `COUNTING_RULES` stays in `lib/exports/leader-report.js`, where `CLAUDE.md` rule 8 names it.
The fiscal period went to `lib/results`, the lowest layer that reads it (`lib/data` does not). Two of its helpers, `text` and `safeDay`, are now
exported from `fiscal-period.js`, because `session-plan.js` uses them too.

**Held for the owner.** The three moves left out are kept, not committed, in `test-results/refactor51-held/`: the picture-names move as a patch,
and the check-records module. If the owner allows a participant page that is smaller but not byte-identical, the check's records and the picture
names can go in as they are: together they take `ALLOWED` to 3, the Art of the Possible answer's edge and the two non-data rows. The Art of the
Possible move grows the page, so it stays out either way.

**Found, not changed (Phase B).**
- `lib/admin/admin-content.js` has its own `csvCell` for the guest list's CSV. It works like the report's, except that a number becomes text and
  gets the guard (`-2` becomes `'-2`). Merging the two would change one file's cells, so both are left.
- The build does not catch an undefined name in plain JS. A first cut of the fiscal-period move left `periodLabel` unimported in
  `session-plan.js`. The page built, `svelte-check` passed (the `.js` files are not type-checked), and only `scripts/test-sessions-plan.js` failed.
  It was fixed before any of the checks above. A check for unresolved names in `lib/` would close this gap; it is not added here.
- `scripts/test-participant-storage.js`, "recording never waits for the network ...", asserts that six recordings take under 50 ms by the
  clock. It failed once in `npm test` while the machine was busy, then passed three times out of three alone and in the next full run (Prompt 50
  noted the same flake). It is left as it is: it guards live behaviour.

## Phase C: one loader for the admin's reads

Three new pieces, and the eleven screens moved onto them one at a time, smallest first, a commit each (`51C-1` to `51C-11`):

- `lib/admin/loader-core.js`: the state machine in plain JS (idle, loading, ready, refreshing, error; `settled`; the error's words). It holds
  Prompt 26's held read (`key`: drawn at once, read again behind), Prompt 48's rule for every screen that says what an empty answer is
  (`isEmpty`: read once more after a pause, never held), a stop signal that drops a late answer, and refreshes that collapse into one read
  unless a write was sent meanwhile. Its options, each added test first: `words` as a function (a screen's own wording), `quiet` (a first read
  that fails behind held rows says nothing: Content), `again()` (whether an empty answer is read once more: not for a role that reaches only
  some clients). `scripts/test-loader-core.js`, 20 tests.
- `lib/admin/loader.svelte.ts`: `createLoader()`, the core as Svelte state, started and stopped with the screen. The pause before the one more
  read is one wait on the page's own timer (`shortWait`, lib/common/page-watch.ts): a hidden tab waits until it is shown, as Clients' did.
- `admin/ui/AsyncPanel.svelte`: the four faces (skeleton, error, empty, content), drawn with the classes and words the screens already used.
  It adds no element, so each screen's sheet and `aria-busy` stay where they were. Its faces are in the admin styleguide.

`scripts/test-loader-use.js` scans `migration/src/admin/`: no screen keeps a `let loading = $state(...)` of its own, and a screen on the loader
draws its faces with `AsyncPanel`. Its list of screens waiting shrank screen by screen and is empty.

| Screen | Commit | What it reads | `isEmpty` (Prompt 48, owner decision 4) | Admin gzip -9 after |
|---|---|---|---|---|
| Reporting settings | 51C-1 (with the loader) | the settings item | none: one item, not a list | 722,028 B (+879 B over Phase B: the loader itself) |
| The QR sheet | 51C-2 | builds the sheet | none: not a list | 722,087 B |
| History of changes | 51C-3 | the audit rows | no rows | 722,117 B |
| People | 51C-4 | the people index | no people | 722,060 B |
| An activity's questions | 51C-5 | the section and its questions | no questions | 723,870 B (see below) |
| A client's Session and team | 51C-6 | settings and sessions, people, roles | no sessions | 723,872 B |
| Guests & QR | 51C-7 | the session, roster and codes | none: the timer reads again | 723,878 B |
| Leadership dashboard | 51C-8 | the summaries | no summaries | 723,874 B |
| Results | 51C-9 | the sessions, then the cards opened | none: the timer reads again within 15 s | 723,931 B |
| Content | 51C-10 | settings, clients, activities (or Clients' rows) | no clients, global role only | measured with Clients |
| Clients | 51C-11 | settings, clients, sessions, activities | no clients, global role only (`readsEmptyAgain`) | 724,149 B |

What each screen kept:
- **Polled screens keep their timer.** Guests & QR keeps its `setInterval`; Results keeps its page watcher and its choice of read (the live
  session alone, or everything). The loader does the first read and the reads asked for. Results' reads are each one of their own (`writes` is
  the read's number): an action's read waits for the timer's on its way and then reads, so the requests are the same.
- **Results' skeleton waits for the first read only** (`settled`): after an error the error stays drawn until a read comes back, as before.
- **Clients carries Prompt 48's fix in the loader.** `readClientsAgain` is gone from `lib/admin/list-cache.js`; `readsEmptyAgain(reach)` says
  for whom the empty answer is read again, and `scripts/test-admin-clients-read.js` asks the same cases of the loader with Clients' options.
  The console warning (the evidence Prompt 48 asked for) and the `clients` key are unchanged; `fresh` is the loader's `settled`.
- **Errors after a write** still reach the screen's toast: a refresh that fails rejects and leaves what is drawn; `fail()` shows the error face
  where the screen showed it (Session and team, People, Results).

After Phase C:

| Measure | Phase A | After C |
|---|---|---|
| Admin screens on the loader | 0 of 11 | 11 of 11 |
| Participant `index.html` | sha-256 `984d769f...` | the same bytes |
| Admin page (gzip -9) | 721,143 B | 724,149 B (+3,006 B, the system's gzip; the budget test measures higher, see Phase G) |
| Setup page | 854,367 B | the same bytes |
| `npm test` | 2,563 tests | 2,587 tests, all passing |
| `check:svelte` | 565 files | 570 files, 0 errors, 0 warnings |
| Request baselines; `test:baseline`; `test:bundle` | 20 files | unchanged; 38 of 38; 70 of 70 |
| Pictures | 31 | 31 of 31, no difference |
| Browser specs (Chromium and WebKit), by screen as it moved | | every screen's specs, its request counts and the pictures; for the last three, 175 and 163 passed. The failures below fail the same way on the Phase A pages |

**Why the admin page did not end smaller.** The loader, its wrapper and the panel cost about 880 B of gzip on their own (51C-1), and each
screen's own flags and faces were only a few lines, so taking them out gave little back. In 51C-5 the source got 13 B smaller, yet gzip grew by
1.8 KB with the raw bytes unchanged. The minifier gave Svelte's internal flags new short names across the whole page, because one more file now
used them. The page ends 3,006 B over Phase A, within the budget. Phase D (thin screens) is where it can get smaller.

**Chosen otherwise than the brief.** The brief says polled screens keep their poll. Guests & QR keeps its `setInterval` as it was; it is not moved
to the page watcher, since that would change when it reads. Content and Clients needed two options the brief does not name: `quiet`, because
Content's read behind its held rows never said it failed, and `again()`, because Prompt 48 never read again for a role that reaches only some
clients. `aria-busy` stays on each screen's own section: the panel adds no element.

**Found, not changed (Phase C).** These fail the same way on the Phase A pages (the pages kept in `test-results/refactor51-pages-before/`, copied
into `build-svelte/release/` and run again):
- `admin-calm.spec.ts:64` in WebKit: the focused field ends at 582.56 px, and the bar's top is 576.
- `clients-empty-read.spec.ts`, its three tests, in WebKit: no warning is counted (2 expected, 0 received), and the list is not found. They pass
  in Chromium.
- `results-charts-greyscale.spec.ts:62` in Chromium: in greyscale, a choice chart's correct answer against the tint measures 1.01:1, and the spec
  wants 1.5:1.
- `sharepoint.spec.ts:41` and `:83` (the participant's first visit and first QR scan, counted) in Chromium, and `:41` in WebKit: the requests
  after the screen is up are not seen. The participant page is the same bytes as in Phase A, so this is the machine or the spec, not this work.

## Phase D: thin screens

Four admin screens did what Prompt 50 did for Setup: each component keeps its markup, its bindings, its snippets and its own sheet, unchanged; its
script moved, unchanged, into `lib/admin/<screen>-state.svelte.ts`, over plain JS rules in `lib/admin/` that are tested without Svelte. The
markup reads the state through `t.` and calls its actions there; the screens call `dataService` only through their state module. Every
`data-testid`, id, heading, aria attribute and word is where it was; each timer and each write goes the way it went.

First, and tests first, each screen's inline words and small decisions went into its rules module; then the reactive state into the factory.

| Screen | Commit | Rules moved out (tested) | Script lines | File lines | State module | Admin gzip -9 after |
|---|---|---|---|---|---|---|
| Today | 51D-1 | `lib/admin/today-view.js`: `canGoLive`, `keptPick`, `verifiedText`, `notVerifiedText`, `rowGoal`, `settingUnchanged`, `wallAddress`, `STAFF_SWITCH_CONFIRM`, `END_SESSION_CONFIRM`, `modeToast` | 488 -> 26 | 832 -> 370 | `today-state.svelte.ts`, 518 | 724,723 B (+574) |
| Results | 51D-2 | `lib/admin/admin-results.js`: `sessionWord`, `rowStatusText`, `rowStatusClass`, `answersWords`, `codeStates`, `codeCounts`, `guestGroups` | 479 -> 24 | 924 -> 469 | `results-state.svelte.ts`, 475 | 725,274 B (+551) |
| Live display | 51D-3 | `lib/admin/live-view.js`: `LIVE_WORDS`, `pickerMessage`, `metaLineOf`, `crumbLabelOf`, `csvClientName`, `exportFailedText` | 443 -> 18 | 628 -> 203 | `live-state.svelte.ts`, 468 | 725,776 B (+502) |
| Clients | 51D-4 | `lib/admin/admin-clients.js`: `clientUsedBy`, `usedByText`, `archiveConfirm`, `statusToast`, `qrFailureText`, `qrAddress`, `tabHeadingId` | 421 -> 23 | 751 -> 353 | `clients-state.svelte.ts`, 438 | 726,465 B (+689) |

(Script lines run from `<script>` to `</script>`, measured at the end of Phase C (`4b6bf05`) and now; the brief counted 487, 466, 442 and 429.) No `.svelte` file grew, and no sheet was touched.

**How the state is shaped: a factory, not a class.** `createToday(props)` and the three after it keep their state in local `$state` and
`$derived` runes and hand the markup one object of getters (and setters for what the markup binds or sets) and plain functions. A class with
`$state` fields was tried first for Today and cost 1,026 B of gzip; the factory cost 574 B, because the minifier shortens local names but not
property names. The component passes its `$props()` object itself, and each prop is a `$derived` of it in the factory, so the moved code reads
the props by the same names, reactively.

**Why the admin page grew.** About 500 to 700 B a screen: the getters' names, which the minifier keeps (Clients most, its markup reads about 60 names). The page ends 2,316 B over Phase C
(and 5,322 B over Phase A), within the budget. Phase D was not expected to make it smaller once each screen's state had to be reachable
from its markup through an object.

**Tests that read source.** Where a test read a screen's file for code that moved, it now reads the state module, as strictly: the Results
order and its removal of a visit, `getSessionResults` imported beside `adminData.ts`, the Live display's exports and its pack maker, Today's
`mayChange`. `test-foundation`'s focused-heading check reads a screen's state module with it when the screen imports one, so its count (24)
is unchanged. The Phase 16 rule that the Live display keeps its own order now also reads `live-state.svelte.ts`.

**Chosen otherwise than the brief.**
- Today keeps its own `setInterval` and `visibilitychange` timer, as it had; it is not moved to the page watcher, since that would change when it
  reads (as Guests & QR in Phase C).
- The Live display's `Look` type comes from the pack maker's own signature (`Parameters<typeof downloadPack>[2]`), because `lib/admin/` may not
  import `LookChoice.svelte`, where the type is written.

**Next (not touched in Phase D, as the brief says):** `App.svelte` (script 416 lines), `pager/ActivityPager.svelte` (399),
`admin/QuestionEditor.svelte` (365, of which 19 are its module script).

After Phase D:

| Measure | Phase A | After C | After D |
|---|---|---|---|
| Participant `index.html` | sha-256 `984d769f...` | the same bytes | the same bytes |
| Admin page (gzip -9) | 721,143 B | 724,149 B | 726,465 B (the system's gzip; the budget test measures higher, see Phase G) |
| Setup page | 854,367 B | the same bytes | the same bytes |
| `npm test` | 2,563 tests | 2,587 tests | 2,609 tests, all passing (about 20 s) |
| `check:svelte` | 565 files | 570 files | 574 files, 0 errors, 0 warnings |
| Request baselines; `test:baseline`; `test:bundle` | 20 files | 38 of 38; 70 of 70 | unchanged; 38 of 38; 70 of 70 |
| Pictures | 31 | 31 of 31 | 31 of 31, no difference |
| Browser specs (Chromium and WebKit) | | | each screen's specs as it moved: Today 196 passed, Results 129, the Live display 115, Clients 175; the failures are below |

**Found, not changed (Phase D).** Each fails the same way on the Phase A pages (copied into `build-svelte/release/` and run again):
- the Phase C list where its specs ran: `results-charts-greyscale.spec.ts:62` in Chromium; `admin-calm.spec.ts:64` and `clients-empty-read.spec.ts`'s
  three tests in WebKit;
- `keyboard.spec.ts:343` in WebKit (PIN, the tab row and Today -> Go live);
- `brand-smoke.spec.ts:41` in WebKit: the words "This browser can only save it as a PNG" are not found. It fails each time, and Brand Studio's
  image saving was not touched.

One spec followed the code it tests: `results-charts-wall-mutation.spec.ts` takes the wall's rule out of the Live display's `withNames` and
checks that the wall then shows names. It now takes the rule out where the rule lives, `lib/admin/live-state.svelte.ts`: the same rule, the same
mutation, and the same result (224 names found).

## Phase E: the long JS modules

Each module was split only where its own seams were clear, by moving whole declarations unchanged into a part and passing every name on from the
old path (`export { ... } from`), so no import changed. Two were split, four left, each with why.

| Module | Commit | Before | After | Admin gzip -9 after |
|---|---|---|---|---|
| `lib/admin/admin-content.js` | 51E-1 | 453 | 238, and `lib/admin/admin-guests.js` 229 | 726,152 B (-313) |
| `lib/exports/leader-report-layout.js` | 51E-2 | 612 | 89, and `leader-report-frame.js` 190, `-glance.js` 178, `-activities.js` 119, `-people.js` 104, `-counting.js` 43 | 727,588 B (+1,436) |

**`admin-content.js`: the Guests & QR rules moved out (51E-1).** What a pasted list of names and groups means, each guest's status, the guests'
CSV and the print sheet's cards and pages (`guestKey` to `paginate`, 18 names, with `MAX_GUEST_NAME` and `CARDS_PER_PAGE`) are used only by
`AdminGuests.svelte` and `PrintSheet.svelte`; they are now `lib/admin/admin-guests.js`. `collapse`, which tidies a name or a title, went with them,
and `admin-content.js` imports it back for Content's titles. The page got smaller.

**`leader-report-layout.js`: the frame and four sections (51E-2).** The layout was one `compose` closure over the page being filled. Its frame,
`createFrame(report, measure, palette)` in `leader-report-frame.js`, holds that page, its fonts, its colours and the helpers that put text and
blocks on it (`wrap`, `fit`, `paragraph`, `block`, `newPage`, `startSection` and the rest), moved unchanged; it hands them to the four sections as
one object: the at-a-glance page (`layoutGlance`, with `HOW_TO_READ`, `SESSION_ENDED`, `SESSION_NOT_ENDED`, `WORDMARK_RATIO`), the activity pages
(`layoutActivities`), the written answers and participants (`layoutPeople`) and the counting rules (`layoutCounting`). `leader-report-layout.js`
calls them in order, then sets the running head and foot, and passes `PAGE`, `CONFIDENTIAL` and the glance page's words on.

The report is the same: for five sessions (sixty people and fifteen questions among them), the layout's boxes as JSON, the text read back from the
PDF with pdf.js with each line's position, and the PDF's size match before and after; `look:exports` drew the same 226 pictures and the same CSVs
(the PDF and PowerPoint files differ only in their creation date and `/ID`); `test:report` passes 168 of 168; the mutations still catch 70 of
71, the survivor the same ("The leader report's rules wear the client's colour again", Prompt 44). Each of the eight layout mutations now edits
the part that holds its line, with the same text and the same tests. `test-bundle-budget.js` reads the five parts too, for calls the
participant page may not carry.

**Why the admin page grew by 1,436 B, and why it was kept.** Inside one closure the minifier shortened the helpers' names; across files they
travel as properties of the frame, whose names it keeps. The owner chose to keep the split (929 B of the budget left by the budget test's measure; 2,412 B by the system's gzip, the figure given when the owner chose).

**Left, with why.**
- `lib/data/core.js` (590, cap 600): the batch reader sends requests and reads core's own state (`batchOff`, the digest, the request count, the
  session), and `scripts/test-data-modules.js` keeps state and fetching in `core.js` alone; the sign-in ladder's rules are already
  `lib/data/session.js`. Nothing in this phase needed a line in it, and nothing was added.
- `lib/admin/admin-today.js` (504): it is Today's, but `localDate` is shared with `ClientSessions.svelte` and `liveStatus` with the Clients
  screen, so no part of it is one screen's alone beyond the module itself.
- `lib/setup/list-permissions.js` (460): only Setup uses it, all of it; a split would cut one screen's rules in two.
- `lib/admin/admin-content.js` after 51E-1 (238): Content's alone.

After Phase E:

| Measure | Phase A | After D | After E |
|---|---|---|---|
| Participant `index.html` | sha-256 `984d769f...` | the same bytes | the same bytes |
| Admin page (gzip -9) | 721,143 B | 726,465 B | 727,588 B (the system's gzip; 729,071 B by the budget test's measure: 929 B left, see Phase G) |
| Setup page | 854,367 B | the same bytes | the same bytes |
| `npm test` | 2,563 tests | 2,609 tests | 2,609 tests, all passing (19 s; one run took 34 s while the machine was busy) |
| `check:svelte` | 565 files | 574 files | 580 files, 0 errors, 0 warnings |
| Request baselines; `test:baseline`; `test:bundle` | 20 files | unchanged; 38 of 38; 70 of 70 | unchanged; 38 of 38; 70 of 70 |
| Pictures | 31 | 31 of 31 | 31 of 31, no difference |
| Browser specs (Chromium and WebKit) | | | Guests & QR and Content 63 passed (51E-1); `leader-report.spec.ts` 21 passed, 3 skipped (51E-2); `a11y.spec.ts` 15 passed, axe finding nothing |

**Found, not changed (Phase E).** `content-edit-in-place.spec.ts:91` fails in Chromium and in WebKit: after Save the page has moved 5 px and
45 px, where 2 are allowed. It fails the same way on the Phase A pages, and Content's editor was not touched.

## Phase F: the long test files, and MatrixRating's sheet measured

**The two long node suites, split by theme (51F-1).** Each is now a short entry that imports its parts, in the order the tests had, from a folder
of its own; the tests moved unchanged, and only the paths that resolve from a file's own folder (`ROOT`, the dynamic imports of the data
service and of two modules) gained a `../`.

| Suite | Before | After |
|---|---|---|
| `scripts/test-participant-storage.js` | 2,421 lines | 20, and `scripts/participant-storage/`: `fixtures.js` 130, `budgets.js` 493, `races.js` 432, `adapters.js` 399, `site-checks.js` 486, `phase-9a.js` 245, `phase-9b-10c.js` 303 |
| `scripts/test-admin-today.js` | 1,113 lines | 17, and `scripts/admin-today/`: `fixtures.js` 71, `rules.js` 469, `sharepoint.js` 458, `local-server.js` 147 |

The test names and their order are identical, compared line by line from a reporter that prints each test's suites and name (116 and 67, all
passing; the lists are in `test-results/refactor51-f/`).

**Chosen otherwise than the brief: one process each, so the manifest did not change.** The brief expected new suites in
`scripts/tests.manifest.json`. Three things hold each suite to one process:
- its request baseline is recorded by running the file (`scripts/request-baseline.js`, `recordSuite`), and may not be re-recorded;
- each ends with a check over every request the whole suite sent (that none reached another list);
- `scripts/test-package-scripts.js` requires `npm test` to run both files by name.

So each old file runs its parts in one process, as before. The parts are not named `test-*`, so nothing runs them twice, and the manifest
and `test-package-scripts.js` stand. `scripts/build-modules-map.js` gained the two folders' purposes, and credits what a part imports to its
suite (`SUITE_PARTS`), so `docs/MODULES.md` names the same suites as before. `docs/RULES.md` ("Tests and exports") and `docs/TESTING.md`
say where the parts are.

**MatrixRating's sheet: measured, and dropped.** On a scratch branch (`pms-51-f-matrix`, `34c9aff`, not merged), its 846 lines of style went
to a new sheet under `migration/src/styles/` (a file named for the matrix, on that branch only), imported by the component itself.

| Measure | Result |
|---|---|
| Participant page | 495,253 -> 490,499 B raw, 194,011 -> 193,203 B gzip -9 (smaller) |
| Admin page | unchanged |
| The 31 pictures | the same (the refactor pictures show no matrix) |
| Art of the Possible specs | `art-of-the-possible.spec.ts:122` failed in WebKit: axe finds `color-contrast` on the first view button (`.matrix-view:nth-child(1)`), and it passes without the move |
| Its pictures (`test-results/art-of-the-possible/`) | the guest's grid on an iPad differs in 275,349 pixels, one at a time in 217,359. The cells and rows change size, and so does the sound switch outside the matrix (`test-results/refactor51-f/matrix-grid-before-after.png`) |

A component's sheet is scoped: each selector carries the component's class, one class stronger, and the bundle places the sheet after the
others. Imported as a file, the sheet is global and weaker, and sits elsewhere in the cascade, so rules of other sheets win where they did
not. Smaller, but not the same page: dropped, as the brief says. `MatrixRating.svelte` is unchanged.

After Phase F:

| Measure | Phase A | After E | After F |
|---|---|---|---|
| Participant `index.html` | sha-256 `984d769f...` | the same bytes | the same bytes (the sheet's move was dropped) |
| Admin page (gzip -9) | 721,143 B | 727,588 B | 727,588 B (the system's gzip; 729,071 B by the budget test's measure: 929 B left, see Phase G) |
| Setup page | 854,367 B | the same bytes | the same bytes |
| `npm test` | 2,563 tests | 2,609 tests | 2,609 tests, all passing (20 s) |
| `check:svelte` | 565 files | 580 files | 580 files, 0 errors, 0 warnings |
| Request baselines; `test:baseline`; `test:bundle` | 20 files | unchanged; 38 of 38; 70 of 70 | unchanged, not re-recorded; 38 of 38; 70 of 70 |
| Pictures | 31 | 31 of 31 | 31 of 31, no difference |
| Browser specs (Chromium and WebKit) | | | no page changed; the matrix measurement ran the Art of the Possible specs (below) |

**Found, not changed (Phase F).** `art-of-the-possible.spec.ts:277` fails in WebKit on pms-51 too: the admin's Results card shows no guest's
picture. Playwright's WebKit on Windows cannot open a chosen picture (`docs/TESTING.md`, Prompt 23's suites). The other 103 tests of the four
Art of the Possible specs pass (4 skipped).

## Phase G: the documents, and the budget's own measure

- `docs/DECISIONS.md`, "The codebase": three rows. The loader, enforced by `scripts/test-loader-use.js`, `test-loader-core.js` and
  `test-admin-clients-read.js`. A screen's state and rules in `lib/admin/` (Phase D kept to it for its four screens). A moved name's old path
  passing it on. The schema version is 9 there (it said 8, also in Prompt 50's decision 4), and in `CLAUDE.md` rule 5.
- `CLAUDE.md`, "How to make a common change": "An admin screen that reads" (`createLoader` and `AsyncPanel`).
- `docs/DATA-FLOW.md`, "What a long list reads": the admin's list reads run through the loader; the polled screens keep their timer.
- `docs/MODULES.md` and `docs/project-map.json` regenerated; `npm run docs:check` passes.
- The Phase C section of this record had lost its heading when it was written (51C); it is back.

**The admin page was measured with another gzip than the budget's.** Every admin figure above is the system's `gzip -9`. The budget test
(`npm run test:bundle`, `scripts/analyze-bundle.js`) measures with node's zlib at level 9, which reads higher on this page, and only its figure
is held to the 730,000 B budget. By that measure the admin page was 725,349 B at Phase A (4,651 B of room, not 8,857) and is 729,071 B now:
**929 B of room**, not 2,412. The test passes at every phase; the room left was smaller than this record said. The participant and Setup
pages are the same bytes either way, so their figures stand. The tables above now say which measure each figure is.

## Before and after

| Measure | Before (`pms-50`, `cd3159c`) | After (`pms-51`) |
|---|---|---|
| Lines in `migration/src` (`.svelte`, `.js`, `.ts`; with the `.css`) | 53,617; 57,965 | 54,320; 58,668 (the loader, the four state modules, the parts' headers) |
| Tracked files | 913 | 942 |
| `scripts/test-*.js`; Playwright specs | 138; 98 | 140 (`test-loader-core.js`, `test-loader-use.js`); 98, and the suites' parts in `scripts/admin-today/` and `scripts/participant-storage/` |
| `.svelte` over 450 lines | 13 | 10: `MatrixRating` 1,497; `LeaderDashboard` 782; `ActivityPager` 567; `Styleguide` 509; `BrandStudio` 494; `AdminGuests` 486; `App` 475; `AdminResults` 469; `QuestionEditor` 464; `ContentActivities` 453. `AdminToday` (370), `AdminClients` (353) and `LiveDisplay` (203) came under |
| `.js` / `.ts` over 500 lines | 3: `leader-report-layout.js` 612; `core.js` 590; `admin-today.js` 504 | 3: `core.js` 590 (cap 600); `lib/admin/today-state.svelte.ts` 518 (Today's script, moved whole); `admin-today.js` 504. `leader-report-layout.js` is 89 |
| `ALLOWED` in `scripts/test-boundaries.js` | 11 | 7 (Phase B: the fiscal period and the CSV cell moved down; three moves left, below) |
| Admin screens on the loader | 0 of 11 | 11 of 11; no screen keeps a `let loading = $state` of its own |
| The four screens' scripts (lines) | Today 488, Results 467, Live display 443, Clients 430 | 26, 24, 18, 23 |
| Participant page `index.html` | 495,253 B; 194,011 B gzip -9; sha-256 `984d769f...` | the same bytes, the same sha-256 |
| Admin page `admin.html` | 2,083,341 B; 721,143 B by the system's gzip; 725,349 B by the budget test | 2,096,095 B; 727,588 B by the system's gzip; 729,071 B by the budget test (budget 730,000 B: 929 B left) |
| Setup page `setup.html` | 1,378,751 B; sha-256 `88aa7a99...` | the same bytes |
| `npm test` | 2,563 tests in 517 suites, 19.3 s | 2,609 tests in 523 suites, all passing, 19.2 s |
| `check:svelte` | 565 files, 0 errors, 0 warnings | 580 files, 0 errors, 0 warnings |
| `test:bundle`; `test:baseline`; `docs:check` | 70 of 70; 38 of 38; passes (37 unused exports) | 70 of 70; 38 of 38; passes (37 unused exports) |
| Request baselines | 20 files | the same 20 files, byte for byte (each sha-256 as listed under "Before"); none re-recorded or amended |
| Pictures | 31 | 31 of 31, no difference, after every phase |
| Long suites | `test:report` 168; mutations 70 of 71; the oracle 0 differences over 500 seeds, 7.1 s | `test:report` 168 of 168; mutations 70 of 71, the same survivor ("The leader report's rules wear the client's colour again"); the oracle 0 differences over 500 seeds, 7.1 s; `test:charts` 71 of 71 |
| The long browser suite (Chromium and WebKit) | not run at Phase A | 1,442 passed, 86 failed, 22 skipped, 72 minutes. The failed tests run again on the Phase A pages: 64 fail the same way, and the other 22 are the picture spec run outside its own config (below). None is this work's. Firefox does not start on this machine |

## What was done

- **B**: the fiscal period to `lib/results/fiscal-period.js`, the CSV cell to `lib/results/csv-cell.js`; each old path passes them on.
- **C**: one loader for the admin's reads (`loader-core.js`, `loader.svelte.ts`, `AsyncPanel.svelte`), and all eleven screens on it. Prompt 48's
  one more read of an empty first answer is the loader's, for every list.
- **D**: Today, Results, the Live display and Clients thin: each script about 20 lines over a factory in `lib/admin/<screen>-state.svelte.ts`,
  and their words and small decisions in tested plain JS.
- **E**: the Guests & QR rules out of `admin-content.js` into `admin-guests.js`; the leader report's layout into its frame and four sections.
- **F**: the two long node suites into parts by theme, run by their old files in one process.
- **G**: the documents and the decisions that keep it.

## Found, not changed

- **The admin page's room**: 929 B by the budget test's measure (above). The next change to the admin page has almost nothing to spend.
- **Splitting costs the admin page bytes.** The minifier shortens a module's local names but not property names, so state handed to markup
  through an object (Phase D, about 500 to 700 B a screen) and helpers handed between files (Phase E's layout, 1,436 B) cost bytes that the
  same code in one closure did not.
- `lib/admin/admin-content.js` has its own `csvCell` for the guest list, which guards a number as text (`-2` becomes `'-2`) where the report's
  does not. Merging them would change one file's cells.
- The build and `svelte-check` do not catch an undefined name in plain JS (Phases B and D each met one; a suite caught it).
- `scripts/test-participant-storage.js`, "recording never waits for the network", asserts six recordings under 50 ms by the clock, and failed once
  while the machine was busy (as Prompt 50 noted).
- Browser specs that fail the same way on the Phase A pages: `admin-calm.spec.ts:64`, `clients-empty-read.spec.ts` (three tests),
  `keyboard.spec.ts:343`, `brand-smoke.spec.ts:41` and `art-of-the-possible.spec.ts:277` in WebKit; `results-charts-greyscale.spec.ts:62` in
  Chromium; `content-edit-in-place.spec.ts:91` in both; `sharepoint.spec.ts:41` and `:83`.
- **The long browser suite** (`npm run test:migration`, Chromium and WebKit) adds, each failing the same way on the Phase A pages:
  `effects-audio.spec.ts` (45 tests: WebKit here has no `OfflineAudioContext`), `admin-related.spec.ts` (3: focus after a jump),
  `reflow.spec.ts` (2: every tab at 200% text at 820 px, and at 320 px wide, as Prompt 50 noted), `admin-palette.spec.ts`, `finale.spec.ts` (the shower not gone
  by 11 s) and `flow.spec.ts` (the header), all in WebKit.
- **`refactor-baseline.spec.ts` runs in the long suite too**, where its reference pictures (kept in `test-results/refactor-before/` for its own
  config) are not found: its 11 tests fail in each browser, and Playwright writes the pictures it took into a folder beside the spec
  (untracked; deleted after this run). Run again on the Phase A pages, every picture but Setup matched those of `pms-51`, in both browsers;
  Setup shows the build's name, and the two builds had different names (under one name its bytes are the same). Leaving the spec out of the
  long suite's config would stop both the failures and the stray folder.

## Chosen not to do

- **Three moves of Phase B**: the confidence check's records and the picture names (each makes the participant page smaller, so not
  byte-identical) and the Art of the Possible stored format (it grows the page). Held in `test-results/refactor51-held/`. `ALLOWED` ends at 7,
  not 2.
- **`MatrixRating`'s sheet in a file**: 808 B smaller, but a global sheet loses its scoping and draws the matrix and the sound switch otherwise
  (Phase F).
- **`lib/data/core.js`, `lib/admin/admin-today.js`, `lib/setup/list-permissions.js`** not split: no part of each is one screen's alone, and
  the batch reader keeps core's state (Phase E).
- **`App.svelte`, `ActivityPager.svelte`, `QuestionEditor.svelte`** not thinned, as the brief says (the first two are byte-pinned participant
  code; the third shares a sheet with the pager's editor).
- **Timers**: Today and Guests & QR keep their own timers rather than the page watcher, which would change when they read.
- **The test manifest**: unchanged, since the split suites still run as one process each (Phase F).
- **A smaller admin page**: the brief hoped it would end smaller; it ends 3,722 B larger by the budget's measure (6,445 B by the system's
  gzip), for the loader (about 880 B) and the property names above.

## The owner's decisions, as built

1. No component is split into children: logic moved to `lib/admin/*.svelte.ts` and plain JS, as Setup did.
2. Code moves down to the layer that needs it and the old path passes it on, so nothing that imports it or reads it by path changed.
3. The participant page is byte-identical after every phase. In F its one candidate change was dropped, because it changed the page.
4. The loader's one extra read of an empty first result, from Prompt 48, applies to every admin list (except where a screen's `again()` says
   not: a role that reaches only some clients, as Prompt 48 had it).

## For the next prompt

1. **The admin budget**: 929 B left by the test's measure. Decide the next budget, or a pass that only takes bytes away.
2. **A participant page that may change if it gets smaller**: with that allowed, the check's records and the picture names can go in as held
   (`ALLOWED` to 3; the page about 200 B smaller).
3. **`lib/admin/today-state.svelte.ts`** (518) is over the 500-line target: Today's readiness and its schema check are the seams, if bytes allow.
4. **`App.svelte`** (script 417), **`ActivityPager.svelte`** (400), **`QuestionEditor.svelte`** (367): participant code needs the page to change.
5. **A check for undefined names in `lib/`'s plain JS**, with what the repository already has (`tsc` with `checkJs`), so the build's gap closes.
6. **The surviving mutation**: a test that catches the leader report's rules wearing the client's colour.
7. **The browser failures listed above**, and the long suite's below, to be triaged one by one; none is this work's.
8. **`lib/data/core.js`** is at 590 of its 600 lines.
9. **`refactor-baseline.spec.ts` out of the long suite's config** (`migration/playwright.config.ts`), so `npm run test:migration` neither fails
   its 22 tests nor writes pictures beside the spec.
