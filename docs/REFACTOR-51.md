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
| Admin page `admin.html` | 2,083,341 B; 721,143 B gzip -9 (budget 730,000 B: 8,857 B left); sha-256 `df995361a2cd91f78d585b3267d023f400d0f3acc209ee655acabe00bda353ca` |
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
- [ ] **B** Code moved down to the layer that needs it, the old path passing it on.
- [ ] **C** One loader for the admin's reads: a state machine in plain JS, its reactive wrapper, and one panel that draws its faces.
- [ ] **D** Thin screens: `AdminToday`, `AdminResults`, `LiveDisplay`, `AdminClients`.
- [ ] **E** The long JS modules, where the seam is clear.
- [ ] **F** The giant test files split by theme; `MatrixRating`'s sheet measured.
- [ ] **G** The documents and the rules that keep it.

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
