# Prompt 61: the Art of the Possible preview shows its rating grid

Branch `claude/prompt-61-aop-preview`, from `main` at a77224f (which holds Prompts 59 and 60). 14 Dec 2026. Not pushed: the owner tests on
SharePoint. The rules to keep are in [RULES.md](RULES.md#rules-from-prompt-61-the-art-of-the-possible-preview-keep-them-holding), the decisions in
[DECISIONS.md](DECISIONS.md#the-art-of-the-possible-preview-prompt-61), the by-hand list in QA-TESTING.md (items 535 to 540).

## 1. The problem and its cause

On Clients > Domino's > Activities, Preview on "The Art of Possibility" opened the dialog with the blue intro heading and Back / Next, and
nothing between them (the owner's four photos). Reproduced on the local server with an activity of 13 sub-processes by the five default
criteria: [design/REFACTOR-61/before-preview.png](design/REFACTOR-61/before-preview.png).

Cause: `migration/vite.admin.config.ts` aliased `./MatrixRating.svelte` to an empty stand-in (the `MatrixRating.admin` component in `pager/`), which Prompt 35
put there because Brand Studio's sample activity had no Art of the Possible question. The activity preview (`ActivityPreview.svelte`, the
participant's own `Quiz` with `preview` on) has shown real activities since, so the stand-in hid the grid.

Removing the alias showed four more things the preview did differently from a guest's page. All four are in the admin's own code, so the
participant page did not change:

| What | Why it happened | The fix (admin only) |
|---|---|---|
| The grid squeezed: "More choices" stood past the white card | A guest's page gives the grid the full stage (`stageRequest.full`, AppShell `full`); the preview's AppShell stayed narrow in an 860 px dialog | The shell takes the stage the pager asks for (its `data-stage`, by the participant's own rule); the dialog is `min(1200px, 100vw - 2rem)` once a grid has shown, so it does not jump at Back / Next |
| A choice in a box's levels did nothing | Past the shadow root a press's target is the frame, so the grid's "a press outside closes it" (on the document) took every press for outside | A press inside what the grid spares (`[data-menu], [data-cell], [data-about], [data-more]`) stops at the shadow root; any other press goes on and closes them, as on a guest's page |
| Escape with a box's levels open closed the whole preview | The dialog's own Escape | Escape closes what is open inside first (anything `aria-expanded="true"` in the frame); the next Escape the preview |
| The progress strip and the criteria row did not stay at the top | AppShell's framing mode (`contained`) is `overflow: auto`: it became the sticky strip's scroller, and it never scrolls | The framed shell is not a scroller; the frame is, and takes the dialog's whole height while a grid shows |

## 2. What changed

- `migration/vite.admin.config.ts`: the alias is gone, and the stand-in (`MatrixRating.admin`) is deleted.
- `migration/src/admin/ActivityPreview.svelte`: the four fixes above. The preview reads only `getSectionContent`, as before; it saves nothing and
  keeps no draft (the pager's `preview`).
- `migration/src/styles/admin/panels.css`: `.preview-dialog--grid` (the width, the frame filling the dialog).
- `migration/src/admin/MatrixEditor.svelte` (Phase 3): while the Edit question drawer holds the Art of the Possible editor it is 640 px (the
  drawer's own `--adm-drawer-w`); a name takes what the People field (6.5 rem, it had an equal share, about 127 px) and the buttons (54 px, as
  they were) leave; every criterion name, sub-process name and hint carries its whole text as a title tip. Pictures:
  [before](design/REFACTOR-61/before-editor-criteria.png), [after](design/REFACTOR-61/after-editor-criteria.png),
  [after, the rows](design/REFACTOR-61/after-editor-rows.png). Measured in the 490 px drawer: the panel is 441 px, a 25-character name needs
  about 203 px at 14 px, and the line holds the name, the People field and three 54 px buttons; with the buttons kept, a 25-character name and
  the People field could not share one line, so the drawer is wider for this editor only.
- Tests: `scripts/migration-tests/aop-preview.spec.ts` (new), `scripts/test-boundaries.js` (a new test), `scripts/test-bundle-budget.js` (a pin
  moved, `PHASE_61`), `scripts/bundle-budget.js` (`PHASE_61`, the budget).
- Documents: RULES.md (the grid line replaced; Rules from Prompt 61), DECISIONS.md, MODULES.md (generated: `pager/` has 4 files), TESTING.md,
  QA-TESTING.md (items 535 to 540, and Prompt 60's 530 to 534 put in the open list, where they were missing).

After: [design/REFACTOR-61/after-preview.png](design/REFACTOR-61/after-preview.png) (1280 x 720),
[after-preview-scrolled.png](design/REFACTOR-61/after-preview-scrolled.png) (scrolled to the last row: the strip and the criteria row pinned,
Back and Next at the foot), [after-preview-1440x900.png](design/REFACTOR-61/after-preview-1440x900.png).

## 3. The bytes

Measured as `npm run test:bundle` measures them (gzip -9 of the finished page, `analyzePage` in `scripts/analyze-bundle.js`), on this machine.

| | Participant | Admin |
|---|---|---|
| Before (main, a77224f) | 195,220 B (497,526 raw) | 872,390 B |
| The alias taken out, nothing else | 195,220 B | 883,507 B (+11,117: the grid) |
| With the preview's four fixes | 195,220 B | 883,925 B (+418) |
| With Phase 3 (the editor) | 195,220 B (497,526 raw, the same bytes) | **884,011 B** (+86) |

(The brief said the admin page stood at 871,491 B; this machine measures 872,390 B for the same commit, as Prompt 60's report did.)

**The raise.** The budget was 875,000 B, 2,610 B over the page. Raised by the site owner for Prompt 61, 14 Dec 2026, so the activity preview can
show the Art of the Possible grid: by what this prompt measured, 11,621 B, to **886,621 B**, which leaves the same 2,610 B of room. `PHASE_61` in
`scripts/bundle-budget.js` holds the before (872,390 B), the allowance (11,621 B), the grid's part (11,117 B) and the after (884,011 B).

**The effects (Decision 2).** The grid's sounds, confetti and wave are mostly code the admin page carries already (`effects.ts`, `motion.ts`,
`sound-cues.js` are on it for the pager). Measured by swapping them out for the grid only in a scratch admin build: sound and confetti 92 B;
with the wave and Clear all's fly-off, 713 B. The only way to drop them is a second module swap in the admin build (how the grid went missing)
or a `preview` switch inside `MatrixRating.svelte` (which grows the participant page, which is byte-pinned). Neither was done. What the preview
does with them: no sound plays unless audio was started earlier in this admin page (the engine makes no audio context until a tap
starts it: in Brand customization's preview, its Sound switch, or "Click here to begin" while this browser's saved Sound choice is on); rating every box fires the small burst, which draws on a canvas in the page's body, under the modal
dialog, so it does not show over the preview; the wave and the box effects play, as a guest sees them.

## 4. The pin that moved

`scripts/test-bundle-budget.js`, the Prompt 35 test: `assert.doesNotMatch(built.admin.html, /matrix-cell|matrix-strip/, 'the admin page does not')`
became `assert.match(built.admin.html, /matrix-cell/, ...)`. Why: it pinned Prompt 35's reasoning (no Art of the Possible question can reach
an admin preview), which stopped being true when the activity preview began to show real activities. The participant page's half of the test
(`matrix-cell` on the participant page, its allowance, its Tailwind rules) is unchanged. On the old build the new assertion fails (the admin
page measured before has no `matrix-cell`); on the new it passes. The tests that named the admin budget as 875,000 B name 886,621 B, as Prompts
56 and 58 did with theirs, their words kept; a new `PHASE_61` test holds the participant page to its bytes and the raise to the allowance.

## 5. Tests

Written first and seen failing on the old build:

- `aop-preview.spec.ts` (Chromium): both preview tests failed with "the rating grid is drawn in the preview ... element(s) not found"; then, with
  the alias gone, on "More choices" outside the card (the squeeze), on the lost choice, and on the strip not pinned, each fixed in turn. The editor
  test failed with 13 names cut ("Outsourcing suitabilities" in 88 px, "Corporate accounting - GL" in 125 px). All three pass.
- `scripts/test-boundaries.js`: the new test failed naming the stand-in's file in `pager/`; it passes.

The gates, on this machine (Node 22, Chromium unless said):

| Command | Result |
|---|---|
| `npm run check:svelte` | 616 files, 0 errors, 0 warnings |
| `npm test` | 2,977 tests, 0 failures (one earlier run had a timing failure in `participant-storage/budgets.js`, "six answers recorded without waiting"; it passed alone, 19 of 19, and in the full run after) |
| `npm run test:bundle` (`scripts/test-bundle-budget.js`) | 76 of 76; participant 195,220 B, admin 884,011 B of 886,621 B |
| `npm run docs:check`, `npm run docs:modules` | clean; MODULES.md regenerated (`pager/` 4 files, the specs 127) |
| `npm run build` | the four files in `build-svelte/upload/` |
| `npm run test:refactor` | 8 pass, 3 pictures differ: the admin screens at 1440, the Live display, Setup. The same three as Prompt 60's report (the pictures date from 10 December, before Prompts 56 to 60); not re-recorded |
| `npm run console:errors` | the console is clean on all three pages |
| `npm run perf -- --check` | exits 1 on Prompt 26's targets, as before: every journey's requests and chain equal `docs/perf/AFTER.md` (the preview reads only `getSectionContent`, as it did); the misses (a chain of 4 at boot, 13 requests in Welcome's first minute, the 40% byte cuts) were there already, and only the fake's row bytes have grown since October |
| `npm run test:a11y` (Chromium) | 126 passed |
| `aop-preview`, `admin-content`, `admin-content-sharepoint`, `content-brand`, `content-edit-in-place`, `brand-studio`, `brand-studio-sharepoint`, `art-of-the-possible`, `aop-calm-screen`, `aop-tap-menu` | 118 passed |
| `aop-preview.spec.ts` in WebKit | 3 passed |

There is no `art-of-the-possible-preview` spec (the brief named one): the guest's grid is `art-of-the-possible`, `aop-calm-screen` and
`aop-tap-menu`, all run above.

## 6. Not verified

- Nothing has been seen on the real site, an iPad or with a screen reader: QA-TESTING.md items 535 to 540.
- Firefox did not run (it does not start on this machine); WebKit ran the new spec only. `npm run test:migration` (every spec, three engines,
  about 45 minutes) was not run.
- Producer and Designer were not tried in the browser: the preview is the same component for every role that can open it; item 535.
- The Edit question drawer's footer (Cancel, Save question) lets the rows scroll visibly under it by about 24 px at its foot, in every question
  type's editor (it shows in the before picture too). Not part of this prompt; not changed.
