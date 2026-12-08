# Prompt 46: soft line endings across the admin page

Branch `pms-46`, from `pms-45` (d8e5d1e). The design is [docs/design/PMS-Admin-Updated-designs.pdf](design/PMS-Admin-Updated-designs.pdf); its
pages were rendered for Prompt 45 into `test-results/design-compare/pdf/` (this machine has no `pdftoppm`). Admin page only: the participant
page is the same bytes (193,942 B gzip), and no request, permission or stored value changes.

## What changed

- **One sentence per line where the design stacks them.** `admin/ui/Lines.svelte` puts each sentence in a `span.line` (a block of its own,
  styles/admin/text.css) with a plain space between them, so a screen reader and `textContent` read one run. `admin/ui/PageHead.svelte` takes
  `lines` (an array, or a string with a newline) and draws its words as one `p.page-desc`; `description` still works and is one line.
- **Soft endings for everything else.** `styles/admin/text.css`, last in `styles/admin/look.css` (the admin sheets have no cascade layers, so
  "last" is how it has the last word on wrapping). Titles, legends, the page description and the tab cards' lines `text-wrap: balance`;
  paragraphs, list items, cells and muted words `text-wrap: pretty`; measures of 60ch (page description), 68ch (card paragraphs and notices'
  words), 52ch (`.hint`) and 56ch (paragraphs in a dialog); `overflow-wrap: anywhere` only for `.email`, `.mono` and `code`; `white-space:
  nowrap` on buttons, pills, tags, tab titles and the column heads of a list table (chips and the pager already had it). A chart's grid in
  Results (`*__grid`, `.shift__bars`) is left out: its columns have a set width and its long heads must wrap (the first try overlapped the Art
  of Possibility matrix's heads; `test:refactor` caught it). A browser that does not know `text-wrap` wraps as it did.
- **Non-breaking spaces.** `nb()` in `lib/admin/text-wrap.js`: after a number, before a number that follows a word, and around the sign of a
  size, so "390 × 844 px", "1200 × 1200 px", "Up to 300 KB", "5 questions", "Showing 1 to 5 of 16" and "Page 1 of 4" never break inside. Used
  where those words are drawn: Brand's picture specs (`AssetUploader`), its preview caption (`BrandPreviewPanel`), Activities' question counts,
  People's and the history's "Showing ..." lines and the history's page line. (The pager's own words already never wrap.) A period (`FY27-Q2`) in the Sessions
  table does not break at its hyphen (`white-space: nowrap` on its cell; nb() handles spaces only).
- **Today.** The description is `todayLines()` (lib/admin/today-view.js): live "The session is running." / "Changes apply to everyone straight
  away."; not live "Nothing is live yet." / "Pick the client and date, check it is ready, then go live." (the second sentence is new: the code
  said only "Nothing is live yet.", and the prompt spells out both lines and tests both as two lines; recorded as a change of words). Session
  settings: "Changes are saved as you make them." / "For Kroger, 2026-10-11." in one paragraph; the identification and confidence hints two lines.
- **The staff-mode sentence once.** It is no longer under How people are identified in Session settings; it is in Readiness's Decision needed
  box only. The setting carries a marker (alert triangle, "Decision needed: Staff mode"), and the box has an action, "Open session settings",
  which opens the card if it is folded and focuses the chosen option. `admin-today.spec.ts`, `review-9b.spec.ts` and `today-settings.spec.ts`
  now pin that instead of the sentence in the card (a change the owner asked for).

## Stacked sentences in the design

| Page | Where | Lines | Here |
|---|---|---|---|
| 1, 2 | Today, under the title | two sentences | `todayLines()`, two lines (the design's words, "Settings are locked while people are taking part.", are not used: decision D1 keeps settings open while live, and the prompt keeps today's words) |
| 1, 2 | Session settings, under its title | "Changes are saved as you make them." / a second line | two lines (the second is "For <client>, <date>.") |
| 1, 2 | How people are identified, Personal QR code | "Each guest scans their own code." / "Best for shared devices ..." | two lines |
| 1, 2 | Confidence check | "Asked before the first activity and after the last." / "Needs a confidence question in ..." | two lines |
| 14 to 17 | Guests & QR, Profile image (optional) | three sentences, the last alone | not in this page (its Add guest form has no picture field) |

Every other text the design draws (Clients' and the workspace's descriptions, the one-live note, the Sessions and Team lines, Brand's notes and
advisories, the Guests & QR strip, Results' description, People's description, the dialogs) is one sentence run that wraps; those wrap softly.

## The walk-through

`scripts/migration-tests/line-endings.spec.ts` opens, at 1024, 1280, 1440 and 1920 px: Today live, not live and with a decision; Clients; the
workspace's four tabs; the Add activity dialog, Add client, Edit client, the QR card and the identity popover; Results; People and People with
no match. Today's description is exactly two lines at 1280 and up, the first line the first sentence (all browsers). In Chromium only: no
paragraph of two or more lines (`.page-desc`, `.card-sub`, `.hint`, `.adm-message`, `.notice`, dialog paragraphs, Brand's caption) ends on a
single word shorter than 8 characters; no line of a balanced title is under 40% of its longest; buttons, chips, table column heads and the pager
never wrap; People's description is two lines at 1280 and up and its last line is never "one session." alone. Before (the pms-45 build) all
seven tests failed; after, all pass. Pictures: `test-results/line-endings/before-*.png` and `after-*.png` (not committed; the before set has no
Today pictures, as the two-line check stopped those tests first).

## Bundle

Admin page 719,973 B gzip, under its 720,000 B budget and Prompt 44's 719,982 B (the prompt's 700,000 B conflicts with the budget, as recorded
for Prompt 45). To make room, CSS that no markup, script or test uses was taken out: the `adm-context` strip, `adm-grid` / `adm-span-*`,
`adm-divider`, `adm-scroll`, `btn--quiet`, `adm-meter*`, `adm-dialog__actions`, `adm-message--warn` and `--ok` (the staff-mode notice was the
last user of `--warn`), `adm-page-title`, `adm-title`, `adm-h2`, `adm-h3`, `adm-danger`, `content-bar__pick`, `guests-actions` and
`user-setup__visits` (admin sheets only; `styles/legacy/` untouched).

## Found, not changed (report)

- **Deleting a question or an activity** asks with the browser's own `confirm()`, not a dialog the page draws; the design's page 9 dialog
  ("away." alone on its last line) cannot be styled until it is a `ConfirmDialog`.
- **The meta row under Today's title** (Client, Date, Session, Participants, Live since) is not in the design.
- **The passed-check rows' wash**: the build has `--adm-primary-wash: #f1f7e8`, the design's value exactly. A darker look on the SharePoint photo
  is the screen or the photo, not the token.
- **People at 1024 px**: the title shares its row with four buttons, so the description has a narrow column there and runs to three even lines
  (two from 1280 px). The design is drawn at 1360 px.
- **The design-tokens test** still pins `--adm-grad-*` gradients nothing uses any more (`scripts/test-admin-look.js`); they were left.
- `.row__title` (legacy) and the QR print sheet's name keep `overflow-wrap: anywhere`.
