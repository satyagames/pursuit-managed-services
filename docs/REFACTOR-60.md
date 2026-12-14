# Prompt 60: Results, the last look differences

A follow-up to Prompt 59 ([REFACTOR-59.md](REFACTOR-59.md), section 9 listed what was still different). The source of truth is the design,
`docs/design/PMS-Admin-v4-designs.pdf`, pages 49 to 59 (57 is the Live display) and 61 to 64 (the Leadership dashboard). Look and layout only:
no figure, count, rule, word of a chart or export changed; schema 11, no list or column, the role matrix as it was.

Branch `claude/prompt-60-results-look`, from `claude/jolly-hypatia-bbu6py` (Prompt 59, 9130e92). Pictures before and after are in
[design/REFACTOR-60-compare/](design/REFACTOR-60-compare/) (`before/` is the Prompt 59 build, `after/` this one; same names).

## 1. The head of Results (pages 49 and 61)

**Was:** the line under "Results" wrapped at 60 characters into two lines; Refresh and "Updated ..." sat lower than the title; the dashboard
drew its own head, without Refresh or the time.

**Now:** one head for both views, `migration/src/admin/ResultsHead.svelte` (new): the eyebrow, "Results", its line on one line from 1,024 px up
(two even lines narrower), and at the right Refresh with "Updated ..." under it, Refresh level with the title. The row of Dashboard / Sessions,
Hide names and Download comes under it, closer, as drawn. The dashboard has its own Refresh (it reloads the dashboard's reads only, on a click)
and its own time. Hide names' label is regular weight and centred on its box, as drawn.

Test: `scripts/migration-tests/results-look-60.spec.ts`, item 1 (1024, 1280, 1360, 1440 px). Failed on the Prompt 59 build ("1024: Refresh
level with the title").

## 2. The selected session's card (page 50)

**Was:** the live note "Live results refresh ..." was 538 px of an 844 px card (the measure of a paragraph) and close under the figures.

**Now:** the note is the card's full width, in the green wash with its small dot, clear of "At a glance" (20 px or more); the four figures stand in four
equal columns from the card's left (they already did; the test pins it).

Test: item 2. Failed on the Prompt 59 build ("the note is the card's width, as drawn (538.28125 of 844)").

## 3. The Leadership dashboard (pages 61, 62, 64)

**Now:**

- **The head in page 62's order:** Results' head and the view switch, then "Leadership dashboard" (the section's title, at the title size of
  1.5 rem; its line on one line) with **Save this view**, **Reset**, **Reporting settings** (Super admin only, through `can()` as before)
  and **Export report (CSV)** at its right; the filters; the notice that an ended session has no summary (it was above the filters); then the
  snapshot.
- **A caption under each of the six figures**, in the code's words, from `lib/results/dashboard-model.js` (each tile gains `caption`):

  | Figure | Caption | The design's | Why it differs |
  |---|---|---|---|
  | Sessions | Ended sessions | Ended sessions | |
  | Guests | Joined a session | Joined a session | |
  | Completion | N of M guests | 78 of 96 guests | |
  | Confidence index | 100 = baseline | 100 = baseline | |
  | Confidence shift | N guests answered both | 64 paired responses | The code counts guests who answered both checks; "responses" is not a word the code uses for them. |
  | Moved to confident | N of M who started not confident | 24 of 64 paired responses | The design's 64 is every guest who answered both; the code's figure is a share of those who *started* not confident, so its M is that count. Showing the design's M would describe a different figure. |

  A figure the code cannot give (no guests, no pairs) has no caption: nothing is invented. The shift's figure is in the primary green, as drawn.
- **Names hidden** at the right end of the filters' row in the green wash: already so on Prompt 59's build; the test now pins it.
- **Survey feedback themes:** each theme is one row, the word and its count at the left of its bar (they were stacked). Found by the sweep.
- **"View more comments"** already matches the design's button and its meaning; unchanged.

Tests: items 3 and 5 of the spec (Super admin's order with axe, Leadership's chip with axe, the captions, the themes row);
`scripts/test-leader-dashboard.js` (the captions, singular and plural, and a board with nothing to show). The order, captions and themes
tests failed on the Prompt 59 build; the chip test passed there (see above).

## 4. The Live display wall (page 57)

**Now**, full screen (the page view is as it was):

- **The heading is the session:** "Deloitte. / Live display" in small capitals over it (it was in the controls' left corner), the session's
  name, and under it its client and long date (`wallHeadingOf` in `lib/admin/live-view.js`; "Live results" when the session has neither).
  The answers line ("N answers from N iPads · updated ...") stays, as a quiet line beside the date. The client's logo, Live and Exit full
  screen stay at the right.
- **The three figures are a band of their own** under the heading (`#2B4739` on Dark, the primary's wash on Light), labels small, figures
  larger; the place ("KROGER'S HISTORY · QUESTION 1 OF 10") is a line of lime capitals on the ground over the card, no longer on the band.
- **Room-sized type stays:** the 96 px hero at 1080p and the 28 px labels; one question a screen, sized to fit. The new rows cost the card
  about 50 px at 1920 x 1080, which made VJR's 1-to-5 question take one fit step down (1.9 to 1.7; `results-charts-layout.spec.ts` pins
  that VJR's questions are never made smaller on a wall). The room came back from spacing, not type: the gap between the heading and the
  stage is 0.45 rem a scale step (was 0.9), the stage's gaps 0.3 (were 0.5), the band's padding 0.25, and the heading, day, place and band
  lines are set closer (line heights 1.05 to 1.15). Measured: that question needed 11 to 20 px back; these give about 27.
- **The foot is three columns** (empty, the controls, "Names are never shown on the room display."), so the names line can never run under
  the controls: at 1280 x 720 on a larger fit step it did, by 18 px; it now wraps in its own column.

Fits without scrolling at 1920 x 1080 and 1280 x 720, Dark and Light (the spec checks each, and that nothing spills or scrolls sideways).
Contrast, recorded in `scripts/test-admin-palette.js` ("the wall's band of figures and its heading"):

| Look | Words | On | Ratio |
|---|---|---|---:|
| Dark | labels and figures (white) | the band #2B4739 | 10.18:1 |
| Dark | small capitals, place line (#A9E36A) | the ground #12251E | 10.60:1 |
| Dark | name, day, answers line (white) | the ground | 16.04:1 |
| Light | labels (ink) | the primary's wash #E4F2E9 | 13.69:1 |
| Light | figures (deep green #0C4A30) | the wash | 8.92:1 |
| Light | small capitals, place line (#12613F) | the page ground #F4F6F4 | 6.89:1 |
| Light | name, day, answers line (ink) | the page ground | 14.56:1 |

Dark keeps 7:1 throughout; Light keeps 4.5:1, and its small capitals at 6.89:1 are the one pair under 7. No guest's name is on the wall
(the spec looks for every name of the session).

## 5. The sweep (pages 49 to 59, 61 to 64)

Fixed here: the themes row (above). Also checked: Hide names on and off (`sessions-live-names-hidden.png`), the empty Results
(`empty-sessions.png`), the Leadership view (`dashboard-leadership-names-hidden.png`), Reporting settings (page 63, a dialog as drawn).

Left as they are, with the reason:

| Where | The design | The build | Why |
|---|---|---|---|
| Page 59, no sessions | Two cards: Sessions "No sessions yet." and Session details "No session selected" | One centred line with an icon | The design's words ("Sessions appear after one goes live on Today", "Session details", "No session selected") are not the code's; the owner's answer 1 keeps the code's words. |
| Page 61, By client | A table: client, sessions, guests, completion, session index, with sessions under each client | Rows of buttons that open each client's sessions | The table needs figures per session the summary rows do not all carry in this form; a model change, not a look. |
| Page 61, Confidence index and shift by client | A bar per client with "112 index · +15.0 pts" and "+4 index vs prior quarter" | A bar per client, then the shift, moved to confident and answered-both lines | The code's model and words (answer 1). |
| Page 61, Trend by quarter | Shift in points per quarter | The index per quarter | The code's figure (answer 1). |
| Page 61, Priority index | Word, bar, value on one row | The code's sentence over its bar ("first for 60% here, ...") | The code's words (answer 1). |
| Page 61, Art of the Possible | Average ratings by client | People in High band, by client | The code's model (answer 2). |
| Page 50, Art of the Possible card | The design's ratings | The code's model, its headline "No people in scope yet." while ratings show | The model (answer 2); the headline is the model's, not a broken word. |
| Page 57, the wall | The place line inside the card | The place line on the ground over the card | Inside the card it would take a line of the card's height at every size; the fit tests hold the chart at 140 px at least. |
| Loading and error states | Not drawn in pages 49 to 64 | AsyncPanel's states, as before | Nothing to compare with. |
| "Updated 6:30:00 AM" | "Updated 6:45 AM CT" | The code's time | Answer 1. |

## 6. Pins that moved

- `scripts/migration-tests/live-display.spec.ts`, "the wall at 1080p ...": the place line no longer has the band's colour; the band
  (`wall-figures`) does. The old pin said `.live__eyebrow` was `rgb(43, 71, 57)`; it is now transparent and the figures' band is
  `rgb(43, 71, 57)`. Reason: the owner's item 4 (the figures in a band of their own).
- `scripts/migration-tests/live-display.spec.ts`, "Prompt 56: the wall has its eyebrow and Live mark ..." became "Prompt 56 and 60: the
  wall is headed by its session ...". It held "Live results" as the heading, the figures on the place's line and "Deloitte. / Live
  display" in the controls' row; it now holds the session's name and day, the band under the heading, the eyebrow over the title, and checks
  1920 x 1080 and 1280 x 720 in Dark and Light. Reason: item 4. Its check that the names line is clear of the controls is now polled (the
  controls take their size a frame after the card); the assertion is the same.
- `scripts/migration-tests/leader-dashboard.spec.ts`, Prompt 56's head: "Session reporting" is the eyebrow of Results' head, and the
  dashboard's own head has none. Reason: item 3 (page 62's order).
- `scripts/test-foundation.js`, the focus guard: `admin/ResultsHead.svelte` hands `focusable` on to PageHead, as PageHead does, so it is
  read as PageHead is; Results still focuses its heading through `focusHeading` and the count stays 25. Not loosened: a screen that draws
  `ResultsHead focusable` without `focusHeading` fails it.

No request baseline was re-recorded.

## 7. Numbers

- **Bundle** (`npm run test:bundle`): participant 195,220 B (unchanged); admin 872,390 B gzip -9 of the 875,000 B budget (+899 B on
  Prompt 59's 871,491 B; 2,610 B left). No `PHASE_60` needed.
- **Requests** (`npm run perf:results`, the fake, 400 ms a request): every journey as Prompt 59's [AFTER](perf/RESULTS-AFTER.md): (a) 12,
  (b) 4, (c) 4 and 12, (d) 6, (e) 17, (f) 12; chains 4, 3, 3, 1, 3, 4, 1. `perf-results.js` and `results-shots.js` now serve the working
  tree's build (`--package` for another): the local site otherwise picks the newest package, which here was an old one.
- **Tests:** see section 8.

## 8. What was run

Chromium only for the browsers unless said; Firefox does not start on this machine (docs/TESTING.md).

| Check | Result |
|---|---|
| `npm run check:svelte` | 617 files, 0 errors, 0 warnings |
| `npm test` | 2,975 tests, 2,973 pass. The 2 failures are `scripts/test-store.js` (the local server's store, a write meeting a read): EPERM on a temp-file rename under the full parallel run on Windows; the suite passes alone (3 of 3); `server/` is untouched. |
| `npm run test:bundle` | passes (numbers above) |
| `npm run docs:check`, `npm run docs:modules` | pass; MODULES.md regenerated (ResultsHead.svelte) |
| `npm run test:charts`, `npm run test:report`, `npm run oracle -- --seeds 500`, `npm run look:exports`, `npm run console:errors`, `npm run build` | pass |
| `npm run test:a11y` | Chromium 126 of 126 pass. WebKit 93 pass, 5 fail: one test of `keyboard.spec.ts` (listed as failing in WebKit here in docs/TESTING.md), three of `template-use.spec.ts` and one of `templates.spec.ts` (Brand templates, not touched here; all pass in Chromium). Firefox does not start. |
| `npm run perf -- --check` | exits 1 on Prompt 26's byte and participant red lines, as before this branch; every admin journey's requests and chain equal [perf/AFTER.md](perf/AFTER.md) (Results Sessions 9 and 2, Dashboard 3 and 2, Live display 2 and 2). |
| `npm run perf:results` | equal to Prompt 59's AFTER, journey by journey (section 7) |
| `npm run test:refactor` | 3 pictures differ: Results and People, the Live display (this prompt's look), and Setup (no Setup file changed; the pictures in `test-results/refactor-before/` date from 10 December, before Prompts 56 to 59). Not re-recorded. |
| Chromium specs: results*, leader-dashboard, live-display*, reporting-settings, session-delete, focus, keyboard | One batch of 108: 105 pass. `results-charts-layout` (the wall's lost fit step, fixed above, then passes); `results-speed`, "coming back to Results" (failed once in the batch, passes alone three times); `results-design`, "People" (expects a time ending :01; this machine is +5:30, so 2:31 PM; fails the same on Prompt 59's build). After the fix, the wall, layout, fit, look, speed and design-compare specs: 58 of 58. |
| `results-look-60.spec.ts` on Prompt 59's build | 5 of 6 fail, as they should (the chip test passes: it was already right) |

Not run: the full `npm run test:migration` (about 45 minutes in three engines; Firefox does not start here), and WebKit beyond `test:a11y`.

## 9. By hand

`QA-TESTING.md` items 530 to 534; how to look and measure is
[perf/RESULTS-HOWTO.md](perf/RESULTS-HOWTO.md#prompt-60-the-look-on-the-real-site-and-no-more-requests-than-prompt-59).

## What to look at on the real site

1. Results as a **Super admin**: the head (one line under "Results", Refresh and its time at the right), a live session's green note the
   card's width, the dashboard's head in page 62's order with **Reporting settings**, and the line under each of the six figures.
2. Results as **Leadership**: the dashboard without **Reporting settings**; tick **Hide names** in Filters and see the chip at the right end.
3. The **Live display** on the projector, full screen, Dark and Light: the session's name and day at the top, the three figures on their
   band, the whole card with nothing to scroll, the names line clear of the controls, and no guest's name.
4. **DevTools Network**, journeys (a) to (f), first open and return: no journey with more requests than Prompt 59 on the same site.
