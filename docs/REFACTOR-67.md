# Prompt 67: Results > Dashboard calculations audit: three fixes and the fiscal-year words

Branch `claude/prompt-67-dashboard-calculations`, from `claude/prompt-66-golive-qr-settings` (d37e307: Prompts 65 and 66 are not merged). Schema
version 12, unchanged. No new dependency, no new request, no counting rule, names rule or default changed. Not pushed. The rules to keep are in
[RULES.md](RULES.md#rules-from-prompt-67-the-dashboards-calculations-keep-them-holding), the decisions in
[DECISIONS.md](DECISIONS.md#the-dashboards-calculations-prompt-67), what only the real site can show in QA-TESTING.md items 573 to 577.

## Phase 0: every use, before anything changed

| Name | Used by (outside its own module) |
|---|---|
| `meanAfterOf` | `dashboard-model.js`: the index tile's `n` (Afters), each client's low sample, each trend quarter's low sample. Inside `index-math.js`: `clientIndex` and `sessionIndex` (the defect). Tests: `test-index-math.js`. |
| `clientIndex` | `dashboard-model.js`: the index tile, each client's index and its index in the quarter before (the change), each trend quarter. `scripts/oracle-results.js` (`compareIndexes`). Tests: `test-index-math.js`. |
| `sessionIndex` | `dashboard-model.js`: each session's index in a client's row. `scripts/oracle-results.js`. Tests: `test-index-math.js`. |
| `baselineOf` | `dashboard-model.js` (`baselineFor`, the quarter before and same quarter last year). `scripts/oracle-results.js`. Tests: `test-index-math.js`. |
| `priorQuarter` | `dashboard-model.js`: the change's `priorWindow` (the defect) and the trend's four quarters. Inside `index-math.js`: `baselineOf` (the defect). Tests: `test-index-math.js`. |
| `defaultFilters` | `admin/LeaderDashboard.svelte` (four places: the first state, the draft, Save this view's restore, Reset). Tests: `test-leader-dashboard.js`. |

Not users of the index family: `lib/exports/` (the leader report, the summary pack, the CSVs count a session's own answers), `lib/results/export-summary.js`,
the Live display, and `scripts/validate-data.js` (its `clientIndex` and `sessionIndex` are local maps by id). The dashboard's Export report (`reportCsv`)
carries the client's and the session's index from `dashboardOf`, so it follows the fix with the screen. `lib/admin/session-summaries.js` reads
`periodsBetween` for a Leadership period's reads (stored quarters, unchanged).

**Pinned tests that encoded a defect, or a word the fix changes:**

1. `scripts/oracle-results.js` recounted the index with raw means over scales of 3 to 6 (`meanIndex` summed raw scores): the independent check agreed
   with the defect. It now counts every score in 420ths of its own scale (scales of 3, 4, 5, 6, 7 and 10; one seed in four on one scale), and adds
   windows of a year and of two quarters with the period before, the same quarters a year before and each client's change.
2. `scripts/test-leader-dashboard.js` Part 6: `A1` (Acme) had `scaleMax: null` beside a mean After of 3, a summary `summaryOf` never writes (a mean
   After needs the scale's steps). Under the new rule its raw 3 stood against Domino's 3 of 5 (0.6): Acme 214. The fixture is given the 5-point scale
   its mean was on; every expectation is as it was. The no-scale rule has its own test.
3. `scripts/test-reporting-settings.js`: the fiscal start's confirmation said the trend, the change and the moving baselines keep the stored quarters
   ("Also check" 1, below, made them follow the day). Its expected sentence changed with the words, the reason in a comment.
4. `scripts/test-bundle-budget.js`: the Prompt 62, 65 and 66 tests subtract `PHASE_67.adminAllowance` (430 B), as each prompt's measured growth is
   held; a Prompt 67 test pins the participant page's SHA-256.

## The tests, failing first

`scripts/test-dashboard-calculations.js` (in `npm test`). On the old code: 33 tests, **16 failing** (every defect, and "Also check" 1), 17 passing (the
guards that must hold before and after: one scale unchanged, the no-scale raw mean, the month windows, last year by four, checks 2 to 4). After: 36 of
36 (three oracle tests added once the oracle was rewritten: the app agrees over 120 seeds, and a raw-mean index and an overlapping baseline are caught).

| Demonstration | Before | After |
|---|---|---|
| Alpha 4 of 5, Beta 8 of 10, 10 guests each | Alpha 66.7, Beta 133.3 | 100 and 100 (tile, by client, the CSV) |
| A client's change when each quarter has the same shares on mixed scales | Alpha +65.5 | 0 |
| FY27, Compare with: The quarter before | baseline FY26-Q4, FY27-Q1, FY27-Q2, FY27-Q3: index 114.3 in the test | FY26-Q1 to FY26-Q4: 133.3, "the period before" |
| A custom range 15 Aug 2026 to 10 Jan 2027 | baseline FY26-Q4, FY27-Q1, FY27-Q2: 88.9 | FY26-Q2 to FY26-Q4: 200 |
| FY27 with the year starting in January | baseline FY26-Q4, FY27-Q1 to Q3: 100 | FY26: 133.3 |
| A client's change over FY27 | 0 (FY27-Q1 was in "the quarter before") | +33.3 |
| 2026-11-30T20:00Z in India (01:30, 1 Dec) | FY27-Q2, November, file "...-2026-11-30.csv" | FY27-Q3, December, "...-2026-12-01.csv" |
| 2026-12-01T03:00Z in California (19:00, 30 Nov) | FY27-Q3 (the UTC day) | FY27-Q2, November |
| Start month changed June to July, FY27-Q2 against the quarter before | 60 (the stored FY27-Q1: June's session) | 100 (July to September by day) |

## What changed

- **Defect 1** (`index-math.js`): `clientIndex` and `sessionIndex` divide `shareAfterOf`, each session's `meanAfter / summary.scaleMax` weighed by its
  Afters, so the index, a client's, a session's, the trend and the change all take shares. `meanAfterOf` is unchanged (the raw mean; its `n`, the
  Afters, is the low-sample count). A summary with no scale keeps its raw mean: `summaryOf` has written `scaleMax` beside every mean After since
  summaries began (Prompt 21, Phase 5, commit 6c71c3b: `meanOn` of an empty distribution is null), so **none is expected**; the local seed has no
  summaries at all (`server/data/sessionsummary.json` is `[]`). The index is still null when the baseline is not above zero.
- **Defect 2** (`index-math.js` `baselinePeriods`, `quartersBack`; `dashboard-model.js`): "The quarter before" moves the window back by as many
  quarters as it covers; a client's change uses the same period; "Same quarter last year" still moves each quarter back four (FY27 against FY26; a
  custom range of more than four quarters would overlap its year-earlier window by the quarters past the fourth: said in the code, not changed).
- **Defect 3** (`fiscal-period.js` `localDay`): the dashboard's default quarter and month, and Export report's file name, are the person's calendar
  day. The file-name test pins 12:00Z, the same day in every zone from UTC-11 to UTC+11, so it passes unchanged.
- **The fiscal year's words**: "ASSUMED June until the manager confirms it" is gone from `fiscal-period.js`, `LeaderDashboard.svelte`,
  `index-math.js`, the `FiscalYearStartMonth` column's description (`pms-schema-meta.js`, so `SHAREPOINT-LISTS.md`) and `docs/RULES.md`; in its
  place the confirmed sentence. `reporting-settings.js` had no such comment. The default and the setting are unchanged.

## User-visible words that changed (rule 10)

1. The headline, with Compare with: The quarter before and more than one quarter in view: "... above **the period before** (index N)" (it said "the
   quarter before"). One quarter, a month or days inside one quarter: unchanged.
2. The i words: Confidence index ("... x 100, with each session's mean as a share of its scale.", a meaning sentence "Sessions on scales of different
   lengths compare by how far up their own scale guests ended.", and the example "... 3.3, all on a 5-point scale, is 109."); Confidence index by client,
   Session index (example "... 3.6, both on a 5-point scale, is 108.") and Trend by quarter, each "..., with each session's mean as a share of its
   scale."; Change: "The index now - the index in the period just before, of the same length (the quarter before a quarter, the year before a year),
   in points." `leader-dashboard.spec.ts`'s check of the Confidence index's words still matches (the new words follow the old ones).
3. Reporting settings, a new start month: "At once, the dashboard's year and quarter choices, the days each one covers, its trend by quarter, each
   client's change and the comparisons with the quarter before and the same quarter last year, and the quarter of every session planned from now on
   follow July. 2 sessions and 1 summary keep the quarter they were given under June, so the Fiscal year list and the quarters a Leadership period
   reads still use June's quarters until you move them. After saving you can move them." The notice under it: "The Fiscal year list and a Leadership
   period's reads use them until they are moved." (it said "The trend and the quarter-before comparisons").
4. Export report's file name takes the local day (the same name except in the hours either side of midnight UTC).

## Also check

1. **Stored period against the window: fixed, option (a).** The test changes `FiscalYearStartMonth` from 6 to 7 with summaries stored under June:
   the quarter before FY27-Q2 (October to December) read the stored FY27-Q1 (June's session, mean 5: index 60) instead of July to September (100), and
   the trend put June's session in FY27-Q1. `periodFor` now gives the quarter of the session's day for the moving baselines, the change and the
   trend, as the window does. With one start month nothing moves: planning and Edit a session write the Period and the day together
   (`session-edit.js`), so the stored quarter is the day's; every existing single-start-month suite passes unchanged.
2. **Completion: OK.** `completed` is the leader report's `finishedAll`: a final answer to every question of every switched-on activity; the
   confidence check is not an activity (`isCheckActivity`, skipped), so a guest who did only the check is a guest and not completed (test: a fifth guest
   with Before and After only: guests 5, completed 2, Afters 4, paired 3). A guest is one visit (a track), counted once in the session; by the fixed
   counting rules someone who joined twice is two visits ("listed once for each visit"), and Finished means a final answer (scores use first answers).
   Guests across sessions are added up, as the Guests tile's words say.
3. **Low sample: OK.** The index tile on the Afters, the shift tile on the paired guests, moved on those who started not confident (Prompt 22 tests),
   each client's and each trend quarter's index on its own Afters, the headline's "low sample" from the tiles' own flags. Test: two clients of 6
   Afters each with a minimum of 10: the tile (12) is not low, each client is.
4. **Rounding: OK.** `whole()` is `Math.round`, which rounds a half up (towards +infinity), not away from zero; for an index (never below 0) that is
   the same. The headline's `Math.round(index) - 100` and the tile's `whole(index)` are the same rounding, so they cannot disagree (test: 100.4 shows
   "100" and "matched"; 102.4 "102" and "ran 2% above"). The CSV rounds with `Math.round` too, so it carries the screen's figures (test). A shift of
   exactly -12.5 shows "-12%" on screen and -12 in the CSV: they agree.

## Bytes

The participant page is byte for byte what Prompt 66 left (197,397 B gzip, SHA-256 a51bd1db..., measured on the base and after). The admin page
892,147 B to 892,577 B gzip, **+430 B**, inside the 892,860 B budget (283 B left), which is not raised (`PHASE_67`). Setup 955,788 B to 955,862 B
(the column's words; no budget of its own).

## What ran

`npm run check:svelte` (624 files, 0 errors), `npm test` (3,178 pass, 0 fail), `npm run test:report` (168 pass), `npm run test:report:mutations`
(70 of 71 caught; the one missed, "The leader report's rules wear the client's colour again", is missed the same way on the base commit d37e307),
`npm run oracle -- --seeds 500` (500 sessions, 4,399 dashboard summaries, 0 differences), `npm run test:charts` (75 pass), `npm run test:bundle`
(81 pass), `npm run docs:modules`, `npm run docs:check`, `npm run build`. `npm run test:refactor`: 7 pass, 4 fail, all known from Prompt 66 (Today's
three pictures changed on purpose there and were not re-recorded; Setup at 1440 fails on the base build too); none shows the dashboard. Results specs
in Chromium (`leader-dashboard`, `reporting-settings`, `leader-report`, `results-*`): 72 pass, 2 fail: `results-design.spec.ts` "People: a guest a row"
(fails on the base, Prompt 66's list) and `results-speed.spec.ts` "coming back to Results" (passed alone, 7 of 7, as in Prompt 66).
`npm run test:migration` (1.6 h): 1,550 passed, 941 failed, 43 skipped, 18 did not run. Almost all of the failures are Firefox, which does not
start on this computer (docs/TESTING.md). Chromium and WebKit failures, each checked:

- **Chromium (25):** devices (iPhone landscape), identity-chip (5), line-endings, participant (2), performance, results-design "People",
  sharepoint (2) and refactor-baseline (11). All of them are on Prompt 66's list of failures that also fail on the base. results-speed "coming back
  to Results" is the known flake.
- **WebKit:** leader-dashboard (1) passed when rerun alone. session-delete (6), review-9b (4), setup-look (1) and template-use (3) fail in the same
  tests on the base, d37e307, built and run in WebKit. activities-header fails on the base as well, the same way (the "Kroger" workspace heading is
  never found after the hash change), at whichever width that run happens to hit. finale fails at a different size each run (a motion-timing
  flake). Both pass in Chromium on this branch, 13 of 13. effects-audio, clients-empty-read, admin-related, brand-smoke, refactor-baseline and the
  rest are Prompt 66's known WebKit faults on Windows.

None of the failures is in the dashboard or its calculations, and none is new with this change.

## Open items

- "Same quarter last year" keeps its words for a year in view ("the same quarter last year" for FY27 against FY26): not asked to change; a word for
  the owner.
- The leader report's and the summary pack's file names (`leader-report-csv.js`, `summary-csv.js`) still take the UTC day: not part of the dashboard.
- `lib/admin/admin-today.js` has its own `localDate`; the dashboard's `localDay` sits in `lib/results/` (the results layer may not import the admin's).
- Nothing of this has been seen on the real site: QA-TESTING.md items 573 to 577.
