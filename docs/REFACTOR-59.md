# Prompt 59: Results charts and cards as the design draws them, and a faster Results tab

Branch `claude/jolly-hypatia-bbu6py`, from `main` at the merge of Prompt 58 (pull request 22). Nothing is pushed to `main`, and no pull request
is opened here.

This file is the plan (Phase 0). **No page code has changed.** What is added so far is for measuring and looking only: a local-site scenario
(`results-design`, `results-long`), the picture script (`scripts/results-shots.js`), the speed tool (`npm run perf:results`), the baseline
([perf/RESULTS-BEFORE.md](perf/RESULTS-BEFORE.md)), the owner's how-to ([perf/RESULTS-HOWTO.md](perf/RESULTS-HOWTO.md)) and the BEFORE pictures
(`docs/design/REFACTOR-59-compare/before/`). The record of each phase is added below as it is built, after the owner says to go on.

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
