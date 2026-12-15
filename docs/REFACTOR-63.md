# Prompt 63: the Dec 15 design, drag to rank on Straight Talk, session counts in the Today calendar

Branch `claude/prompt-63-dec15-figma-drag-counts`, from `main` at `582a4fb` (PR #24). The design is `PMS Admin - Updated designs_Dec_15.pdf`
(92 pages, at the root, already in git from `8effaf2`); pages were rendered to pixels and measured, and compared with the Dec 11 set where the
same screen exists. Schema version 11; no list, column, role, counting rule or names rule changed. The rules to keep are in
[RULES.md](RULES.md#rules-from-prompt-63-the-dec-15-design-drag-to-rank-the-calendar-counts-keep-them-holding); the decisions in
[DECISIONS.md](DECISIONS.md#the-dec-15-design-drag-to-rank-the-calendar-counts-prompt-63).

## 1. Phase 0: what the design changes, measured

Design pixels are the PDF's frame (1440 wide); built pixels are the admin page in Chromium at 1360 px unless said.

| Item | Design (Dec 15) | Built before | Done |
|---|---|---|---|
| A1 Activities header (pp. 22, 23, 28) | Picker at x 833 to 1020; **Copy from existing client** at 1035 to 1205 (170 × 34); Add activity 1221 to 1327; gaps about 15 px | Picker 220 × 36, Add activity 143 × 36, tools gap 12 px; Copy in the bar under the cards, "Copy from another client..." (215 × 36) | Moved to the header after the picker, before Add activity; the bar keeps Save to client template only. Same disabled rule, title and access. 36 px high (D7) |
| A2 Copy activities dialog (p. 39) | Layers mark in a tile, close X, the three steps spread with connector lines and the active one underlined, summary rows with icons, about 966 px wide, title about 20 px | 1,000 px wide, 24 px title, lead 583 px, no X, no mark, steps packed left, no summary icons; title already "Copy activities from another client" | Mark, X, connectors (green once a step is done) and the three summary icons. Not changed: the width (34 px), the title's size (the Modal's own, shared by every dialog) and the "Copying into the ... session." line, which the design does not draw but which says where the copy goes |
| A3 Brand head (pp. 34 to 37) | Under Reset and Copy: a resting line ("Copy an existing brand instead of uploading assets one at a time." on the standard look; the reset line on a custom one); p. 36 draws the Copy line with Reset off | The resting line only | A helper line that follows hover and keyboard focus (below); the resting line unchanged |
| A4 Copy brand dialog | Pages 34 to 37 draw the head, not the dialog | (Prompt 56's) | No change |
| A5 Use template dialog (p. 38) | As built (side rail with the layers mark, steps, "What this does", the industry cards, Choose a look, Cancel / Use this template), plus a close X; the participant preview behind it | As built, no X | The X. Question for the owner: should the page's preview behind the dialog follow the look chosen in it? Not done (it would change the dialog's rule that nothing is applied until Use this template) |
| A6 Popover (p. 62) | One card: about 303 × 164, padding 16, radius 12; title 16 bold; body 14; second line muted; an EXAMPLE row about 34 high, radius 8, small capitals in green, the value bold in green | Each popover its own look | One shell, `admin/ui/InfoPopover.svelte` (below) |

### A3: the helper line

| Button | Line on hover and focus | Source |
|---|---|---|
| Reset to standard blue | Standard blue is #045BCC. Resetting changes colors and the logo plate, not images. | the prompt (and the existing reset line) |
| Copy brand from another client | Copy saved branding from another client. | the prompt |
| Use industry template (Change template once one is used) | Start from an industry look; you can still edit every color. | written here, in the same voice (`HEAD_HELP.use`) |

Each button is described by its own line (`aria-describedby`); the resting line stays the polite live region and is hidden from view, not from
the reader, while the helper shows, so a screen reader hears the description once and nothing twice. `HEAD_HELP` in `lib/admin/brand-studio-view.js`.

### A6: every popover and tooltip

| Where | What it shows | Now |
|---|---|---|
| `MetricInfo` (Leadership dashboard, matrix charts) | A figure's formula, meaning and example | The card, with the EXAMPLE row (`popoverRows`) |
| `ChartTip` (bar, scale, split bar, result card) | The option, its count and share | The card; no figure changed (the chart model's own) |
| `IconButton`'s tip | (no screen uses it) | The card |
| Live steps, Refresh | "Read the questions and answers again now" | The card, anchored; the title gone |
| Today's readiness, a passed check | The check's detail | The card, anchored; the row is focusable |
| Brand colours, a preset swatch | Its name and hex | The card, anchored (`aria-hidden`: the button's name says it) |
| `IdentityChip`'s access panel | A labelled region you can act in | Left: a panel, not a popover |
| `DatePicker`, `Select` | Pickers | Left |
| The matrix editor's inputs, Move / Remove / More / Close / day arrows, a disabled button's title | Repeat the visible label, or pinned by Prompt 61 | Left |

`lib/admin/popover-place.js` and `lib/results/tip-place.js` are not merged: each popover keeps its own placement. On the participant page,
`SoundToggle`'s title and the rating grid's "People in scope" header title are listed and unchanged.

### Part B: Straight Talk

The seed's `q-straight-talk-objective` was `single-select`. It is `ranked-voting` now (`server/data/questions.json`). No stored answer had to
change (the seed has none for it); `scripts/test-sessions.js` sets its scratch copy back to single-select, because its single-choice counting tests
use that question. A real site keeps its own type: the facilitator sets Straight Talk to Ranked voting in Content (QA-TESTING item 555).

### Part C: the calendar

Today already reads every session in the person's reach (`loadToday`). The counts are worked out from what it holds (`countSessionsByDate`,
`lib/admin/today-day.js`), with the same rules as the day's list: the client filter, `events.run`, archived clients only when live. **The
calendar costs no request.**

## 2. Words changed (rule 10)

- "Copy from another client..." is now **"Copy from existing client"** (the design's).
- The Brand head's helper lines (A3 above); the third is mine.
- The Guests figure's popover: "Everyone who opened a session, added up across all sessions." and "Shows how many people took part." (the
  design's, p. 62).
- The ranked hint: "Tap your choices in order: the first you tap is your top choice." is now **"Tap your choices in order, or drag them: the top
  one is your first choice."**
- New: "Reorder X", "Move X up", "Move X down", and the live region's "X picked up, position 1 of 5. Use the arrow keys to move it, Space to drop,
  Escape to cancel.", "Moved X to position 2 of 5", "X dropped at position 2 of 5", "Move cancelled. X is back at position 1 of 5".
- New: a calendar day's name ends ", 3 sessions" (or "1 session").
- The dialogs' X has no words of its own: it is for a pointer (`tabindex="-1"`, `aria-hidden`), because each of these dialogs has its own Close or Cancel and Escape, and a screen reader should meet one Close, not two.

## 3. Sizes (gzip -9)

| Page | Before | After | Change |
|---|---|---|---|
| Participant | 195,220 B | 197,408 B | +2,188 B: the ranked list, its rules and the slide (`PHASE_63`, the owner's answer 2) |
| Admin | 884,186 B | 888,616 B | +4,430 B; 1,995 B past the 886,621 B budget, which is **proposed** at 891,051 B (by what was measured) for the owner to confirm |
| Setup | 946,694 B | 947,005 B | +311 B (no budget) |

The earlier phases' checks that hold the live participant page to an earlier size take `PHASE_63.participantAllowance` off first, as Prompt 54
did for Prompts 49 and 52; the checks that named the admin budget name 891,051 B.

## 4. Checks (15 Dec 2026, this machine, Chromium unless named)

- Written first and seen failing: `test-drag-rank.js`, `test-info-popover.js`, `test-dec15-admin.js` (red before the code), and the four new specs
  (`drag-rank`, `today-calendar-counts`, `activities-header`, `info-popover`: 11 failed and 1 did not run on the build before); all pass now.
- `check:svelte` 0 errors, 0 warnings; `npm test` 3,060, all pass but `test-store.js` once (an EPERM rename under load; it passes alone,
  `server/store.js` is not touched); `docs:check`, `docs:modules`, `test-bundle-budget` 78 of 78.
- `test:a11y` 127 of 127, after two fixes it found: a ranked row at 200% text on a 320 to 390 px phone now puts its Move buttons under the
  option; the dialogs' X is for a pointer only (`tabindex="-1"`, `aria-hidden`), since each dialog keeps its own Close or Cancel and Escape.
- `test:devices` 19 of 20: "iPhone landscape: every tab fits" fails the same way on `main` (582a4fb), at the Clients list's row buttons.
- The changed screens' specs: all pass but `participant.spec.ts` "Admin session end/reopen …" and "Admin Today ignores action completions …",
  which fail the same way on `main` (the fixture session is 9 Oct; Today opens on today, so End session is not on the page).
  `admin-content.spec.ts`'s keyboard walk takes one stop more (the Copy button now in the head) and walks one step longer; the copy specs close the
  dialog by its own Close as before; `results-charts-support.ts` samples a tooltip's corners in by its own radius (3 px for 0.4rem as before,
  5 px for the shared 12 px card).
- `npm run build` passes. `test:refactor`, with its pictures recorded fresh from `main` (582a4fb): 10 of 11, the one change the ranked
  question (handle, Move buttons, the new hint), as Part B means.
- `test:migration` in Chromium and WebKit (1.5 h; Firefox does not start on this machine): 1,541 passed, 125 failed, 32 skipped. Every spec
  file with a failure was run again on `main` (582a4fb, built in a scratch worktree) and on this branch: Chromium 13 failures on each, the same
  13 (`devices` iPhone landscape, `identity-chip` five roles (the copied line carries trailing spaces), `line-endings` (the Brand tab's
  "Mixed brand" chip wraps at 1280), the two `participant` admin tests, `performance`, `results-design` page 49 (a joined time in IST), the
  two `sharepoint` request counts); WebKit 38 on this branch, every one also failing on `main` (40 there). The rest of the 125 are
  `refactor-baseline` (no pictures in `test:migration`, as TESTING.md says), WebKit's `effects-audio`, and this prompt's
  `activities-header` in WebKit, which stops where `admin-content.spec.ts:576` stops on `main` in WebKit: `pickClient` opening a workspace
  by its address. None of these is made by this prompt.

## 5. Open

- The failures above that `main` has too (a fault of this machine or of an earlier prompt): not fixed here.

- The owner: confirm the admin budget (891,051 B); answer A5's question.
- QA-TESTING items 551 to 558: drag on an iPad and with VoiceOver, Straight Talk's type on the real site, the calendar counts for a Super
  admin and a one-client role, the header button at laptop and projector widths.
