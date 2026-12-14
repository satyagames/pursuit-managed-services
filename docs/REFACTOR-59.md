# Prompt 59: Results charts and cards as the design draws them, and a faster Results tab

Branch `claude/jolly-hypatia-bbu6py`, from `main` at the merge of Prompt 58 (pull request 22). Nothing is pushed to `main`, and no pull request
is opened here.

Sections 1 to 7 are the plan as it was sent before any page code changed (Phase 0). **Section 4's times were measured with a clock
that was right to half a second only; section 8 says why, and the tables of section 9 and of [perf/](perf/RESULTS-BEFORE.md) are measured
again with one finer clock.** Sections 8 and 9 are the record of Phases 1 to 4 and the final report. The owner said "complete all phases
with defaults": every open question of section 7 took its default (the code's figures and words, drawn in the design's shape).

## 1. The source and how it was read

- `docs/design/PMS-Admin-v4-designs.pdf` (91 pages) is byte for byte the owner's "PMS Admin - Updated designs_Dec_11_948.pdf", which is also
  still in the repository's root. Results > Sessions is pages 49 to 59 (57 is the Live display), Results > Dashboard pages 61 to 64.
- The pages were rendered at 120 dpi and looked at whole and in tiles. The PDF's text is Type 3 glyphs with no text layer, so **every word
  below was read from the pictures and every size and colour was measured from pixels** (sizes right to about 1 px; a design px is a PDF pt).
- The build was photographed at the design's width (1360 px) on the local site, scenario `results-design`, which has one question of every
  kind. The older scenarios (`confidence-check`, `art-of-the-possible`) write their answers against the client's template activities; since
  Prompt 52 a session answers its own copy, so on them Results shows no answers. They are left as they are (open question 12).
- Chromium only: this container has Chromium build 1243 standing in for Playwright's 1248, and no WebKit or Firefox.

## 2. The tokens: what the design draws and what the build has

| What | Design (sampled) | Build today (`results-tokens.css` or the sheet) |
|---|---|---|
| A bar, the "After" column, the latest quarter, the dark matrix cell | `#12613F` | `--viz-primary` `#0076A8` (blue), tint `#6CB1D1`; the confidence check `--viz-secondary` `#0097A9` (teal) |
| "Before", earlier quarters | `#8EAE9C` | the tint `#6CB1D1` |
| The bar's track, the light matrix cell, a Numbers head | `#F4F6F4` | no track: an axis, ticks and gridlines `#D0D0CE`; bands `#F4F4F3` |
| The False side of a split bar | `#E7EEEA` | the tint `#6CB1D1` |
| Wash: the selected row, Who picked, word chips, the mid matrix cell, the snapshot | `#E4F2E9` | word pills are outlined; the heat ramp is teal `#E6F4F1` to `#1F6F62` |
| The correct answer | words in `#12613F`: "Correct answer: Run a short pilot." | `--viz-correct` `#046A38` fill, a tick and "Correct" |
| Ink, second ink, line, card | `#192521`, `#52635C`, `#DEE6E0`, `#FFFFFF` | `--viz-text` `#000000`, `#53565A`, `#D0D0CE`, `#FFFFFF` |
| The low-sample chip and the notes | `#FFF5DC` ground, `#754B12` words | the admin's amber chip (same family) |
| The Charts and People panels' ground | `#EFEAE2` | white |
| The card's top edge | none | a 4 px rule in Deloitte Green `#86BC25` |
| The Live display: ground, band, eyebrow | `#12251E`, `#2B4739`, `#A9E36A`; a white card with green bars | the wall's own dark ground with the blue palette on a white card |
| Radii | card 12, bar and track fully round, matrix cell 6, chip fully round | card 12; bars 2 to 4 |
| Shadows | none on a chart card (a 1 px line `#DEE6E0`) | none |

Geometry measured: a choice or ranking bar is 10 px thick on a full-width track (553 px in a two-column page, the card's width otherwise), rows
27 px apart, the value at the right ("5 · 62.5%"); the true or false bar is one 32 px bar split in two with the words inside; a scale column is
47 px wide with the count above and the step below, a zero a thin base line; the confidence check's paired columns are about 24 px each; a matrix
cell is about 100 by 31 px with a 4 px gap; a dashboard index bar is 8 px with a dark tick at the baseline of 100, taller than the bar; a trend
column is about 55 px wide; the paired before and after columns of the dashboard about 22 px.

**Right and wrong are never colour alone.** The design marks the correct answer only by a green line of words under the chart, after "Show
answer". That is already words, not colour, and it will be kept as words; the cases where the build must add a cue the design does not draw
are listed in each phase as they are met. Known now: the split bar's two sides (dark and pale) each carry their word and count inside the bar;
the paired columns carry a legend with words and the value above each column; the three matrix shades always carry the average as a number.

## 3. The gap list, card by card

"Kept" means a difference this prompt does not close without the owner's word, because it changes a figure or words (section 7).

### Results > Sessions (pages 49 to 56, 58, 59)

| Card or part | Design | Build | Phase |
|---|---|---|---|
| Page head | One line of description; "Updated 9:43 AM CT" | The description wraps to two lines (a narrow measure); "Updated 6:30:00 AM", seconds and no zone | 2 |
| Lead strip (five figures) | "+12.5 pts" for the shift; dashes when nothing is answered | "+13%"; "0%" when nothing is answered | 2 (the dash); the unit is kept, question 1 |
| Session list | Foot "1–5 of 8 sessions" with two arrows | "Previous, Page 1 of 2, Next, Showing 1 to 5 of 10" | 2 |
| Session card head | Name, status chip, a full-width live note | Same words; the live note is as wide as its words | 2 |
| Charts panel | Warm ground `#EFEAE2`, up or down chevron, summary "8 questions" | White, right or down chevron, summary adds "46 answers from 8 iPads" | 2 |
| Confidence check | Paired upright columns per step, Before muted and After dark, counts above, a legend, the axis "1 · Not confident … 5 · Very confident", then "Moved to confident 2 of 8" and "25% of guests who answered both" | A STEP, BEFORE, AFTER grid of flat teal bars, "+13% (3.5 to 4.1)" and "0% (0 of 1 who started not confident)" | 1 (the chart); the two lines of figures are kept, question 2 |
| Question card, the frame | One card per row at full width; no top rule; at the right "Chart, Numbers" as one two-part switch and "Show answer" | Two narrow cards per row, a 4 px Deloitte Green top rule, a "View as table" button | 2 |
| Question card, the words | A headline ("Most guests picked a shorter pilot"), "8 answered", and after Show answer "Correct answer: Run a short pilot." | "Most people (63%) chose Run a short pilot." and "8 answered · 5 of 8 got it right first time." | kept, question 3 |
| Choice (bars) | 10 px bars `#12613F`, round ends, on a full-width track, no axis; "5 · 62.5%" at the right | Blue and tint bars on an axis with ticks and gridlines at 0, 50, 100%; "Correct ✓" and "Top choice" tags; whole percents | 1; one decimal is question 4 |
| True or false | One 32 px bar in two parts, "True · 6 (75%)" inside in white, False pale with dark words | Two labels over a thin teal and blue bar | 1 |
| Scale | Plain dark columns, the count above, the step below | A blue ramp, shaded bands, an average marker, "1, Middle, 5" | 1; the average stays as words |
| Ranking | Bars with "17 pts" and "Support score: 3 points for first, 2 for second, 1 for third." | A rank number, a support score out of 100 on an axis, its own caption | 1 (the bar); the figure is kept, question 5 |
| Matrix | Ideas down, criteria across; each cell the average out of 5 in one of three green shades; "Average rating out of 5 · darker cells indicate higher ratings." | The Art of the Possible grid: sub-process rows, criteria out of 3, Opportunity, Band, a sort, "Where to start", people in scope | kept, question 6; the shades move to the green family in 1 |
| Open text | Wash chips "Training · 4"; two quoted comments with a line between; "View all 7 comments" | Outlined pills with ringed counts; every comment in a grey box with a name and a time | 1 and 2 |
| Numbers view | Heads OPTION, COUNT, SHARE on `#F4F6F4` | ANSWER, PEOPLE, SHARE, NOTE (PEOPLE breaks in two) and an "Answered" row | 2; the words are question 7 |
| Who picked | A wash panel: "Who picked · Run a short pilot", "Opened from the selected bar. Times shown in CT.", "9:32 AM CT" | An outlined box with pictures, a close cross, "(5 people)" | 2 |
| People panel | Warm ground, the same summary line | White; the words match | 2 |
| No answers yet | "No answers yet. Charts appear as guests respond." | Empty chart cards | 2 |
| No sessions (page 59) | Two cards: "No sessions yet." with "Sessions appear after one goes live on Today.", and "Session details, No session selected" | One "No sessions yet" state | 2 |
| Delete (page 54) | Shown on its own state only | A Danger card under every session | none: the access rules place it; noted |

### Results > Dashboard (pages 61 to 64)

| Card or part | Design | Build | Phase |
|---|---|---|---|
| Head | The Results head and the Sessions, Dashboard switch, then "Leadership dashboard" as a section heading | The switch, an eyebrow, and "Leadership dashboard" as the page's large heading | 2 |
| Filter line | "FY27 Q2, All clients, Compare: all-client average", a "Names hidden" chip | "FY 2027 · Q2 …", a "Minimum sample" part; the chip only when names are hidden | 2; the words are question 8 |
| Snapshot | A short sentence on the wash | The code's longer sentence (Prompt 56, kept) | kept, question 8 |
| Six figures | A caption under each; the shift in green; the low-sample chip beside the strip | No captions; the chip inside a tile | 2 |
| Confidence index and shift by client | 8 px dark bars, a tick at 100, "112 index · +15.0 pts", "+4 index vs prior quarter", an amber "Low sample (n = 8)" chip | 18 px teal gradient bars, extra lines of explanation and chips | 1 |
| Trend by quarter | Upright columns of the shift in points, earlier quarters muted and the latest dark, "Latest quarter: +4.5 pts vs Q1 FY27." Beside the index card | Flat index bars, under the index card | 1 (the columns) and 2 (the place); which figure it plots is question 9 |
| By client | A full-width list with heads CLIENT / SESSION, SESSIONS, GUESTS, COMPLETION, SESSION INDEX and rows that open | Button rows beside the index card | 2; the columns are question 10 |
| Priority index | Flat bars with a tick and the value at the right | Lines of words | 1 |
| Confidence before and after | Paired upright columns with counts and a legend | Two lists of flat bars with percents | 1 |
| Art of the Possible | A list: CLIENT, SESSIONS WITH RATINGS, IMPACT, FEASIBILITY, READINESS, and an amber note | Three tiles and a grid about bands | kept, question 6 |
| Survey themes | Bars with "18 mentions" | A list of words, "training (28)" | 1 |
| Comments | Quoted blocks, "Guest 1 · Domino's", a line between | Inline quotes | 2 |
| How the key figures are calculated (page 64) | Worked examples | The card is there with the code's own words | 2 (the frame); words kept |

### The Live display (page 57)

| Part | Design | Build | Phase |
|---|---|---|---|
| Ground and card | Deep green `#12251E`, a band `#2B4739`, a lime eyebrow, a white card with green bars | The wall's own look, kept by Prompt 56, with the blue palette | 1: the bars follow the tokens; the ground is question 11 |

Names stay off the wall, its PDF, its PowerPoint and the summary CSV whatever is drawn.

## 4. The speed baseline

The whole of it is [perf/RESULTS-BEFORE.md](perf/RESULTS-BEFORE.md): the built admin page in Chromium on the local site, 400 ms added to every
request, scenario `results-design`. How the owner measures the real site: [perf/RESULTS-HOWTO.md](perf/RESULTS-HOWTO.md).

| Journey | Requests | Lists read | Longest chain | kB | First card (s) | First chart (s) |
|---|---:|---:|---:|---:|---:|---:|
| (a) Open Results (Sessions) | 12 | 19 | 6 | 9.5 | 2.82 | 2.82 |
| (b) Open the Dashboard | 4 | 4 | 3 | 3.9 | 1.31 | 1.31 |
| (c) Sessions to Dashboard | 4 | 4 | 3 | 3.9 | 1.32 | 1.33 |
| (c) Dashboard back to Sessions | 12 | 19 | 6 | 9.5 | 2.80 | 2.80 |
| (d) Open a second session | 6 | 7 | 4 | 4.7 | 1.86 | 1.86 |
| (e) Refresh (two sessions read) | 17 | 25 | 6 | 14.2 | | |
| (f) Leave Results and come back | 12 | 19 | 6 | 9.5 | 2.80 | 2.80 |

Drawing, with no delay and the CPU slowed four times (the median of three): the design's session (8 questions) 565 ms of main-thread work,
first chart at 0.52 s; the long session (36 questions, 60 guests, 3,495 elements) 1,404 ms, of which script 363 ms and layout 390 ms, first
chart at 0.94 s.

The page itself: `admin.html` is 869,364 B of the 875,000 B budget (5,636 B of room). Results is part of the one file, so there is nothing to
fetch when the tab opens.

### The hypotheses

| | Hypothesis | Verdict | Evidence |
|---|---|---|---|
| 1 | The reads run one after another | **Confirmed** | A chain of six: the session list, then the QR codes alone, then the session, then its activities, then its questions, then the live feed. At 400 ms a request that is 2.4 s before anything but the list could show; and nothing shows until the last read ends (first card = first chart = 2.82 s) |
| 2 | Reads that could share a `$batch` do not | **Partly** | Questions and options already share one. The session, its participants and its answers go as three requests; the first open reads a planned session and the live one, each in full |
| 3 | The Dashboard waits for a check it does not need to draw | **Confirmed** | Step 3 reads the whole ClientSessions list, after the summaries, only to count sessions without a summary |
| 4 | Coming back re-reads everything | **Confirmed** | (c) back and (f) are the same 12 requests and 2.8 s as the first open; the state lives in the screen and is dropped when it leaves |
| 5 | A long session draws everything at once | **Confirmed** | 36 cards and 3,495 elements drawn in one go: 1.4 s of main-thread work at 4x |
| 6 | Results waits for code to arrive | **Rejected** | One file; no request for script when the tab opens |
| 7 | Timers overlap | **Rejected** | One watcher (`lib/common/page-watch.ts`), started after the first load and stopped when the screen leaves; (e) shows no second feed |

### Targets proposed for Phase 3 (on the same tool, same delay)

| Journey | Today | Target | How |
|---|---|---|---|
| (a) First card | 2.82 s, chain 6 | 1.0 s or less (chain 2) | Draw the list and the session's head as soon as the list is read; the QR codes beside the results, not before them |
| (a) First chart | 2.82 s | 2.0 s or less (chain 4) | The session, participants and answers in one `$batch`; the live session's structure not read twice; no planned session read when a live one is shown |
| (a) Requests | 12 | 8 or fewer | The same |
| (b) Dashboard first card | 1.31 s, chain 3 | 0.9 s (chain 2) | Draw on the summaries; the missing-summary check after, and with only the columns it needs |
| (c) back, (f) | 2.8 s, 12 requests | under 0.2 s to the cards from what was read, then one quiet re-read | Keep what was read for the life of the page (through `lib/admin/list-cache.js`, which writes already clear) |
| (d) | 1.86 s, chain 4 | 1.4 s (chain 3) | One `$batch` for the session's three reads; the codes beside |
| Long session, 4x CPU | 1,404 ms | 700 ms or less | Draw the cards near the screen first, the rest as they come near |

Every figure the screens show stays as it is: each change is one commit with its before and after and a test that pins the count of requests.
A request baseline is only ever lowered, with `--amend` and the two numbers.

## 5. What each phase will do

1. **Tokens and chart geometry**, tests first: the green family in `results-tokens.css` (and with it the PDF, PowerPoint and report charts,
   which read the same file), the palette test and the greyscale check moved with it, then each chart in `admin/charts/` to the measures of
   section 2. Numbers only from `lib/results/results-chart-model.js`.
2. **Cards and layout**: the rows of section 3 marked 2.
3. **Speed**: the targets of section 4, one change a commit.
4. **Sweep**: pictures beside the design in `docs/design/REFACTOR-59-compare/`, every gate, the documents, the BEFORE and AFTER table.

## 6. The gates before any change

On this branch, with only the Phase 0 files added: `npm run check:svelte` 0 errors in 615 files; `npm test` 2,966 pass, 0 fail, 1 skipped;
`npm run docs:check` clean; `npm run test:charts` 71 pass; `npm run test:report` 168 pass; `npm run oracle -- --seeds 500` agrees;
`npm run test:bundle` passes (participant 195,220 B, admin 869,364 B of 875,000 B, Setup 944,369 B); the `results-design` browser spec 5 pass
in Chromium. The long browser run (`npm run test:migration`) is left for Phase 4.

## 7. Open questions for the owner

Each is a place where the design shows a different **figure or word** from the code. The prompt says no figure, count, rule or export changes,
so the default in every case is: **keep the code's figure and words, draw them in the design's shape.** Say so if any should change.

1. **The shift's unit.** Design "+12.5 pts"; code "+13%" (kept by Prompt 56, question 5). Default: keep.
2. **The confidence check's two lines.** Design "Moved to confident 2 of 8, 25% of guests who answered both"; code counts those who started
   not confident ("0 of 1"). Default: keep the code's rule and sentence.
3. **A question card's headline and meta.** Design writes a headline by hand ("Most guests picked a shorter pilot"); the code makes
   "Most people (63%) chose …" and "5 of 8 got it right first time." Default: keep the code's.
4. **One decimal.** Design "62.5%"; code whole percents everywhere (screen, PDF, CSV). Default: keep whole percents.
5. **Ranking.** Design "17 pts" (3, 2, 1 points); code a support score of 0 to 100. Default: keep the support score, in the design's bar.
6. **The matrix and the dashboard's Art of the Possible.** The design draws averages out of 5 per idea and criterion; the code is the Art of
   the Possible model of Prompt 23 (criteria out of 3, opportunity, bands, people in scope). Default: keep the model and its grid, in the
   green shades.
7. **The Numbers view's heads.** Design OPTION, COUNT, SHARE; code ANSWER, PEOPLE, SHARE, NOTE and an "Answered" row. Default: keep the
   code's columns (they carry the correct mark as a word), fix the broken head.
8. **The dashboard's filter line and snapshot sentence.** Default: keep the code's words (Prompt 56, question 10).
9. **Trend by quarter.** The design plots the shift in points as columns; the code plots the index. Default: the code's figure as the
   design's columns.
10. **By client's columns.** The design adds GUESTS and COMPLETION per client; the code shows what the summaries hold today. Default: the
    design's list with the columns the code already has; no new figure.
11. **The Live display's ground.** The design draws deep green; Prompt 56 kept the wall's own ground. Default: the bars follow the new
    tokens, the ground stays.
12. **The stale local scenarios** (`confidence-check`, `art-of-the-possible`) show no answers in Results since Prompt 52. Default: leave
    them; `results-design` stands in. Say if they should be mended.
13. **The palette is a decision of record.** VJR chose the blue set on 15 Oct 2026 and it was validated; this prompt replaces it with the
    design's greens through the same tokens. The paper (PDF, PowerPoint, leader report) changes colour with the screen, since all read one
    file. Say if paper should stay blue.
14. **The budget.** 5,636 B of room. The charts are redrawn, not added, so the aim is to stay inside; any raise would be asked for and
    recorded as `PHASE_59`.

## 8. What was built (Phases 1 to 4)

### Phase 1: the tokens and the charts

- **The palette.** `migration/src/styles/results-tokens.css` is the design's greens (section 2's table); the admin page's `--viz-*`
  (`styles/admin/tokens.css`, section 4) resolve to the same values, with two new admin tokens (`--adm-graph-muted` `#8EAE9C`,
  `--adm-heat-3` `#C2DFCD`). The tests were rewritten first and shown failing: `scripts/test-results-palette.js` (every pair of the new
  palette at its ratio, the two series 2.5:1 apart, the heat steps darker one by one) and `scripts/test-admin-palette.js` (the admin page's
  chart tokens equal the paper's). The PDF, the PowerPoint and the leader report read the same file and are green with the screen.
- **The wall keeps its own colours.** On the wall's dark ground the dark green is about 1.9:1, so `LiveDisplay.svelte` sets the wall's bar,
  second series and heat ink to what they were. This is a difference from the design's page 57 (question 11's default).
- **The chart forms**, on the admin page's card only (`.result-card--plain`; the wall page and full screen are as they were):
  - choice, multiple choice and ranking (`BarChart.svelte`): a 10 px round bar in the one green on a pale track the width of its column,
    no scale and no gridlines, the value at the right;
  - true or false (`SplitBar.svelte`): one bar in two parts, each part the button, as wide as its share and never narrower than its
    words, the words and count inside;
  - a scale (`ScaleChart.svelte`): plain columns 47 px wide, the count above and the step below, a step nobody chose a thin base line;
    no bands and no average line (the average is in the card's headline and in Numbers);
  - open text (`WordsChart.svelte`): wash chips "word · n" over the comments, each in quotation marks with a line between;
  - the confidence check (`ConfidenceShift.svelte`): paired upright columns per step, Before muted and After dark, the count above each,
    a legend; it is still one grid of rows and cells to a screen reader;
  - the dashboard (`LeaderDashboard.svelte`): 8 px index bars with an ink tick at the baseline, the trend by quarter as upright columns
    of the index (the latest dark, the others muted), the priority index as bars under its sentences, Before and After as paired columns,
    theme bars, comments as quoted blocks.
- **Lengths** come from one new module, `lib/results/chart-geometry.js` (`barShare`, `columnShares`, `latestIndex`), tested first
  (`scripts/test-chart-geometry.js`). It turns numbers the models already made into shares; it works out no figure.

### Phase 2: the cards

- A card is the whole row (two narrow cards a row before), with no top rule, a 12 px radius, the headline at 15 px and the prompt at
  13 px, and its tools at the right: **Chart, Numbers** as one switch (it says which is pressed), and on a quiz question **Hide answer /
  Show answer** (the answer starts shown on the facilitator's view, as before).
- Under a quiz question's chart: "Correct answer: ..." in green words, with the tick and "Correct" beside the label as before.
- Numbers: small-capital heads on a pale band, whole words (they break again on a phone, where five columns have no room).
- Who picked: a wash panel with no edge, one column of names, a 32 px close button.
- The Charts panel: the chevron points down when shut and up when open; an activity's title is 13 px.
- The dashboard: the index and the trend side by side, the By client rows the whole width under them.
- The Live display's admin view takes the same card, and keeps its 44 px targets and 12 px type.

### Phase 3: speed

Each change has a test in `scripts/migration-tests/results-speed.spec.ts` (the mocked SharePoint, every answer held 300 ms), written
first and shown failing against the order before it.

1. **The list of sessions is drawn as soon as it is read**; the chosen session's card follows. (The page was blank until the last read.)
2. **The QR codes are asked for beside the sessions' results**, not before them; a session's card is drawn when its own results and the
   codes are in, without waiting for a slower session.
3. **A live session's first feed is asked for beside its structure** (`openLive`, `lib/admin/live-session.js`): one answer sooner. A
   first cut also took the session's row from the list just read, to save one more: the list's row does not carry the session's
   activities, the feed then disagreed and everything was read the old way, slower. It was taken out; the session is read in full.
4. **Results keeps what it read** for the life of the page, in memory, under the person's reach (`reachKey`). A return draws from it at
   once and reads behind it: the list, and in full every session kept that has not ended. An ended session is not read again behind a
   return (Refresh reads it). Lock forgets everything. Restart, Remove a visit and Delete read again as they did.
5. **The dashboard draws on its summaries.** The check for ended sessions with no summary (the whole list of sessions) is asked for
   after the figures are drawn. A return to the dashboard draws from the held read (`dashboard:<reach>`, gone after any write).
6. **A far card is laid out when it comes near the window** (`content-visibility: auto`, with the height it had remembered). Every card
   is in the page from the start, so the reader, Tab, find-in-page and print reach it.

**Not done, and why.** Putting a session's three reads in one `$batch` (hypothesis 2) would not shorten the chain and would change a
request baseline for no time gained. Not reading the first session of the page when a live one is shown would change what the screen
shows first. So the count of requests is what it was (12 to open Results; the target of 8 is missed).

**The clock.** The speed tool first timed a mark with Playwright's own `waitFor`, which looks again after 0, 20, 100, 100 and then every
500 ms: every time in section 4 is rounded up by as much as half a second. The tool now looks every 15 ms, and BEFORE was measured
again with it from the Phase 0 commit (`c046257`), so both tables use one clock. The requests, chains and bytes of section 4 stand.

### Tests whose pin moved, and why

Every one pinned the look that this prompt was asked to change; none guards a figure, a count, an export or a rule of access.

| Test | It pinned | It pins now |
|---|---|---|
| `scripts/test-results-palette.js`, `scripts/test-admin-palette.js` | The blue palette's values and ratios | The design's greens and theirs; the admin page's chart tokens equal the paper's |
| `results-charts-greyscale.spec.ts` | On the admin view, the highlighted bar against the tint, 1.5:1 in grey | On the admin view, a mark against its track or card, and that the words are there; on the wall, the highlighted mark against the tint as before |
| `results-charts-layout.spec.ts` | On the admin view a scale's average line and bands at their places, a column 40% of its step | The same on the wall page and in full screen; on the admin view no line and no bands, a column 47 px |
| `results-charts-fit.spec.ts` | On Results two cards share a row and grow together | On Results a card is the row and the next only moves down; the Live display as before |
| `results-charts-support.ts`, `-a11y`, `-fit`, `-layout`, `scripts/rehearsal-tests/runbook.spec.ts` | The button "View as table" | "Numbers" on the admin view, "View as table" on the wall |
| `leader-dashboard.spec.ts` | Prompt 32: the By client rows beside the charts on a laptop | The rows under the charts, the whole width |

## 9. The final report

### BEFORE and AFTER

The built admin page in Chromium on the local site, 400 ms added to every request, scenario `results-design`, both measured with the
15 ms clock ([perf/RESULTS-BEFORE.md](perf/RESULTS-BEFORE.md) from commit `c046257`, [perf/RESULTS-AFTER.md](perf/RESULTS-AFTER.md)).

| Journey | Requests | Longest chain | Session list (s) | First card (s) | First chart (s) | Target | Met |
|---|---|---|---|---|---|---|---|
| (a) Open Results | 12 → 12 | 6 → 4 | 2.55 → 0.47 | 2.55 → 1.74 | 2.55 → 1.74 | card 1.0 s, chart 2.0 s, 8 requests | chart yes; card no (the list is there at 0.47 s); requests no |
| (b) Open the Dashboard | 4 → 4 | 3 → 3 | | 1.27 → 0.87 | 1.27 → 0.87 | 0.9 s | yes |
| (c) Sessions to Dashboard | 4 → 4 | 3 → 3 | | 1.30 → 0.88 | 1.30 → 0.88 | 0.9 s | yes |
| (c) Dashboard back to Sessions | 12 → 12 | 6 → 1 | 2.50 → 0.07 | 2.50 → 0.07 | 2.50 → 0.07 | under 0.2 s | yes |
| (d) A second session (ended) | 6 → 6 | 4 → 3 | | 1.70 → 1.30 | 1.69 → 1.30 | 1.4 s | yes |
| (e) Refresh (network quiet) | 17 → 17 | 6 → 4 | | 2.50 → 1.69 | | | |
| (f) Leave Results and come back | 12 → 12 | 6 → 1 | 2.51 → 0.07 | 2.51 → 0.07 | 2.51 → 0.07 | under 0.2 s | yes |

(The dashboard's chain is still 3 because its third request, the missing-summaries check, is still sent; the figures no longer wait for
it. A return still sends its 12 requests, behind what is already on the screen.)

Drawing, no delay, CPU slowed four times (the median of three runs). **These move by a third from one run to the next on this shared
machine**: BEFORE's long session read 1,404, 1,930 and 1,870 ms on three days' runs, AFTER's 1,093 and 1,474. The tables hold the last
run of each.

| | Main-thread work (ms) | Script | Layout | First chart (s) | Target |
|---|---|---|---|---|---|
| The design's session (8 questions) | 540 → 778 | 208 → 272 | 58 → 77 | 0.51 → 0.70 | none: no change beyond the noise is claimed |
| A long session (36 questions, 60 guests) | 1,870 → 1,474 | 621 → 691 | 445 → 176 | 1.37 → 1.23 | 700 ms: **missed** |

What holds across the runs is the long session's layout, which fell by more than half every time (390, 532, 445 before; 149, 176 after):
that is the far cards not being laid out until they come near. The script to build 36 cards is unchanged, and is what is left.

No request baseline was re-recorded and no budget rose.

### Every place where colour needed another cue

| Where | The colours | What says it without colour |
|---|---|---|
| A quiz question's correct answer | Every bar is the one green | A tick and "Correct" beside the label; "Correct answer: ..." under the chart; "the correct answer" in the bar's name for a screen reader; a NOTE column in Numbers |
| The top choice | The same green | "Top choice" beside the label; the headline says it |
| True or false | A dark part and a pale part | Each part carries its word, share and count inside; the correct one its tick and "Correct" |
| Before and After (the confidence check, the dashboard) | Muted green and dark green | A legend with the two words, the value over every column, and "Before" / "After" read out for each |
| The latest quarter of the trend | Dark among muted | "(latest)" read out; it is the last column, and its quarter is named under it |
| The matrix's shades | Three greens | The average is printed in every cell; the band is a shape and a word |
| The low-sample chip, the bands | Amber, red | Their words ("Low sample (n = 8)", "High", "Medium") |
| The baseline of an index bar | An ink tick | The index is printed at the right, and "the line is 100" above |

### The differences from the design that remain, and why

Kept because the prompt changes no figure, count, rule, word or export (section 7's defaults): the shift as "+13%", not "+12.5 pts";
the confidence check's two lines; the headline and meta the code makes; whole percents; a ranking's support score; the Art of the
Possible grid and its dashboard card; the Numbers view's columns; the dashboard's filter line and snapshot sentence; the trend plots the
index; By client's columns; "Updated 6:30:00 AM"; the pager's words; "0%" where the design draws a dash; the one "No sessions yet" state;
the Danger card under a session.

Kept for a rule of the code:

- **The wall in full screen** is page 57's since section 10 (the ground, the band, the white card, the bars). What it keeps for the room:
  the heading's words ("Live results", the answers and the time), the hero figure and the type sizes of Prompt 34, the three figures on
  the place's line (on the band, not as a band of their own), the controls, the scale's bands and average line.
- **The Live display's admin view** keeps 44 px targets and 12 px type, so its rows and switch are taller than the design's.
- **A bar's row is 32 px**, not the design's 27: a row is a button, and 32 px is the admin page's smallest target.
- **Tags beside a label** ("Correct", "Top choice") and the "Hide answer" button are not in the design: they are the cue that colour
  no longer gives, and the control the facilitator's view had.
- **The scale's average** is not drawn as a line on the admin page (the design draws none); it stays in the headline and in Numbers.

Not done in this prompt (look only, no rule against them; left for the owner to ask for): the page head's description on one line; the
live note the full width of its card; captions under the dashboard's six figures and the chip beside the strip; the dashboard's head
order; "View all N comments" as the design words it.

Found, and mended in section 10: on the dashboard, the Art of the Possible card's small list was out of line with its heads. It is the
same in the BEFORE picture (`docs/design/REFACTOR-59-compare/before/dashboard.png`), so it came with `main`.

### The pictures

`docs/design/REFACTOR-59-compare/before/` and `after/` hold the same twelve states at 1360 px (`node scripts/results-shots.js`); the
design's pages are in `docs/design/PMS-Admin-v4-designs.pdf` (49 to 59, 61 to 64).

### The gates

| Gate | Result |
|---|---|
| `npm run check:svelte` | 0 errors, 0 warnings, 616 files |
| `npm test` | 2,971 tests: 2,970 pass, 0 fail, 1 skipped (2,966 pass before; 4 added) |
| `npm run docs:check`, `npm run docs:modules` | clean |
| `npm run test:bundle` | participant 195,220 B (unchanged to the byte); admin 871,364 B of 875,000 B (869,364 B before: +2,000 B, 3,636 B of room); setup 944,392 B. **No budget rose; there is no `PHASE_59`.** |
| `npm run test:charts` | 75 pass (71 before) |
| `npm run test:report` | 168 pass, the same 168 |
| `npm run oracle -- --seeds 500` | 0 differences |
| `npm run look:exports` | every file made; the PDF, PowerPoint and report charts are green with the screen |
| `npm run console:errors` | the console is clean on all three pages |
| `npm run perf:results` | the tables above |
| The browser specs, Chromium (873 tests) | 841 passed on the first whole run, 27 failed, 5 skipped. Of the 27: 8 were this prompt's (bar rows under 32 px in four specs, a pin of two columns, a helper waiting for an animation in a card not yet laid out, and the Art of the Possible card's guest picture, which passed on the last build) and pass now; 19 are not this prompt's and are listed below. The 96 tests of Results, the Live display, the dashboard and `a11y.spec.ts` were run again on the last build: 96 pass. |

**The nineteen that fail here and are not this prompt's:**

- `refactor-baseline.spec.ts` (all eleven of its tests): its pictures are recorded for Windows and there are none for Linux, so `npm run test:refactor`
  cannot say anything in this container. **Not verified.**
- `performance.spec.ts`: it opens the real site's address, which this container's network refuses.
- `participant.spec.ts` (two tests of Today's End session), `sharepoint.spec.ts` (two request counts of the participant page) and
  `devices.spec.ts` (iPhone landscape, three Clients buttons in the safe area): each fails the same way on the Phase 0 commit, whose page
  code is `main`'s.
- `motion-perf.spec.ts`: one long task under the 4x CPU while the whole suite ran; it passes run alone.
- `art-of-the-possible.spec.ts`, the guest's axe check: it reads a button's colour half way through its change (1 pass in 6 here, 1 in 1 on
  the Phase 0 commit). The participant page's code is untouched and its file is the same size to the byte.

### What was not verified

- **WebKit and Firefox**: neither runs in this container. Chromium was build 1243 standing in for Playwright's 1248.
- **The real SharePoint site, an iPad, a projector, paper**: QA-TESTING.md items 521 to 527. `content-visibility` is in Safari 18 and
  later; on an older Safari every card is laid out at once, as before.
- **`npm run test:refactor`**: no Linux pictures (above).
- **The times** are the fake's at 400 ms a request. The real site's are for the owner to measure
  ([perf/RESULTS-HOWTO.md](perf/RESULTS-HOWTO.md)).

### Open questions

Section 7's fourteen took their defaults. New ones:

1. **A bar's row is 32 px, the design's is 27.** Say if the design's should win over the 32 px target on the admin page.
2. **The wall** was left as it was. Say if page 57's deep-green wall should be drawn (it needs its own lighter bar colour).
3. **The three failures on `main`'s code** (Today's End session, the participant page's request counts, Clients on an iPhone on its
   side) may be this container's clock or Chromium build, or real: worth one run on the Windows checkout.
4. **The dashboard's Art of the Possible list** is out of line with its heads on `main`; say if it should be mended with the design's
   list (question 6).
5. **The request target of 8** was missed on purpose (it needed the first session of the page not to be read beside the live one). Say
   if that trade is wanted.

## 10. After the report: the owner's four answers

1. **A bar's row stays 32 px.** Nothing changed.
2. **The wall is drawn as page 57** ("follow as it is in figma design pdf"). Test first (`scripts/test-admin-palette.js`, "the wall is the
   design's page 57", shown failing on the missing tokens), then:
   - two tokens, `--adm-wall-ground` (#12251E) and `--adm-wall-band` (#2B4739); white is 15.9:1 and 10.2:1 on them, the lime
     `--adm-wall-accent` 10.6:1 on the ground;
   - `LiveDisplay.svelte` in full screen: the ground, white words, lime outlines; the place and the three figures on the band
     (`LiveStage.svelte`); it names no chart colour any more, so the question's white card draws in the admin page's greens. Light is
     the page's pale ground, the band in the primary's wash, the same card;
   - a bar in full screen (`.bars--fit`, `BarChart.svelte`) is the design's: round, the one dark green on a pale track, its value at
     the track's end, no gridlines and no scale; the rating grid's four steps there are its tiles' four steps on the admin page.
   - Kept for the room, and so not as the page draws them: the heading's words, the hero figure (96 px at 1080p) and the 28 px labels,
     one question a screen sized to fit, the controls, and the three figures on the place's line. The design's own title (the session's
     name and date), its hand-written headline and "62.5%" are section 7's questions 3 and 4, which kept the code's words and figures.
   - The pin that moved: `live-display.spec.ts`, "the wall at 1080p", held the ground at #222222; it now holds #12251E, the white card
     and the band. The PDF and PowerPoint packs keep their own Dark and Light (`lib/exports/report-look.js`): no export changed.
3. **The five failures on `main`'s code** are the owner's to run on Windows. Nothing changed.
4. **The dashboard's Art of the Possible list is mended.** The list's element had the class of the cards' two-column layout
   (`.dash__grid`), so its heads and its rows were laid out as two cells of that layout. It is `.dash__rows` now: a washed band of
   heads, one line a client, each figure under its own head (the form of the design's lists, page 61). Its columns and figures are
   the code's, unchanged (the design's own columns are question 6). Test first: `leader-dashboard.spec.ts`, "the Art of the Possible
   list by client has each head over its own column", shown failing on the old build (the first row's cells began at 691 px, their
   heads at 104 px).

Pictures: `docs/design/REFACTOR-59-compare/after/live-wall.png` and `live-wall-light.png` (new, 1920 by 1080), and `dashboard.png`
(retaken). `scripts/results-shots.js` takes them.
