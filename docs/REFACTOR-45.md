# Prompt 45: the admin page to the designer's "PMS Admin - Updated designs"

Branch `pms-45`, from `pms-44` (5564d24). The design is [docs/design/PMS-Admin-Updated-designs.pdf](design/PMS-Admin-Updated-designs.pdf)
(21 pages, exported from Figma; it came into the checkout as `PMS Admin - Updated designs (1).pdf` and is committed here under the prompt's name).
Its pages are rendered with `node scripts/render-pdf-pages.js docs/design/PMS-Admin-Updated-designs.pdf test-results/design-compare/pdf --scale 1`
(pdf.js in Playwright's Chromium; this machine has no `pdftoppm`).

## The pages

| Page | Screen | What it shows | Status |
|---|---|---|---|
| 1 | Today, not live | Bar, Session group (Client, Date, "Not live yet"), Ready to go live with Check again / Go live, Decision needed, Passed checks, Previous sessions; Session settings (segmented, switches); Share | done (differences under Design compare) |
| 2 | Today, live | As 1 with "Live", Check again and End session | done (differences under Design compare) |
| 3 | Clients, empty | "No clients yet" and Add client | done (not pictured) |
| 4 | Clients, list | A card per client: chips, meta line, confirmed line, View details, "···" | done |
| 5 | Client workspace: Session and team | Back link, breadcrumb, title, four tab cards, Industry and region, the one-live note, Sessions table, Team rows | done |
| 6 | Workspace tab states | Selected (raised, underline), hover (green wash), default | done |
| 7 | Activities | Activity rows (switch Live, Preview, up, down), confidence strip; the opened activity's questions | done |
| 8 | Activities, no confidence check | The amber "No confidence check" card and its button; "Look: Custom · Open Brand" | done |
| 9 | Delete this question? | The dialog over Activities | done (the dialog was there before; not pictured) |
| 10 | Brand, pictures | Hero badge, Client logo, Background cards; Preview (device, screen pills, frame); sticky bar | done |
| 11 | Brand, logo plate | Light/Dark plate, sample strip, contrast table, two advisories, Reset / Copy brand | done |
| 12, 13 | Icons | The edit (pencil in a square) and delete (bin) icons | icons only |
| 14 | Guests & QR, empty | Info strip, Export CSV, Print QR sheet, four stat cards, Add guest, "Add your first guest to begin" | done |
| 15 | Guests & QR, list | Guest list table: picture, name, group, QR status, Show QR / Generate QR, edit, "···" | done |
| 16 | QR dialog | "QR code: name", group and scanned line, QR, Copy link, Download PNG, Print | partly done: inline under the list, no Print in it |
| 17 | Guest row menu | Copy link, Download PNG, Print, Delete | partly done: the menu holds Replace code and Disable or Enable; Copy link and Download PNG are in the QR card; guests are disabled, not deleted |
| 18 | People | Header actions, four filters, role pills, person cards, pager | done |
| 19 | People, no match | "No people match", Clear filters | done |
| 20 | Results, sessions | Dashboard / Sessions, Hide names, Refresh, Updated; session cards; four stats; Charts; Downloads | done |
| 21 | Results, no answers | Downloads above Charts; "No answers yet"; "Waiting for answers" | done |

## Decisions (defaults taken; each waits for the owner)

- **D1, settings locked while live.** Not done: nothing is locked (the code lets a facilitator change identification and flow while live, and
  the Staff-mode notice tells them to). The designer's sentences "Settings are locked while people are taking part." and "Settings can be
  changed until you go live." are **waiting for the owner's decision**. The page says, live: "The session is running. Changes apply to everyone
  straight away."; not live: "Nothing is live yet."; and "Changes are saved as you make them."
- **D2, font.** Open Sans kept, through one token, `--font-admin`. The PDF's outlined text looks like Inter; a change of face is that one line
  plus a subset font inlined and measured against the bundle ceiling.
- **D3, palette.** The design's: #00593E primary on a black bar (values in `styles/admin-tokens.css`). The graph colours #0097A9, #00A3E0 and
  #75787B stay for the chart kinds the design does not show.
- **D4, Content and Guests and QR leave the bar.** They are tabs inside a client (Activities, Brand, Guests & QR). Old addresses redirect.
- **D5, copy errors in the PDF, not copied.** "Lorem ipsum dolar amet" (written "Dates, sessions and team"); the Guests & QR subtitle
  repeated from Brand ("Visitors and their QR codes"); "Brand  Customization" with a double space (the tab is "Brand"; the designer's
  "Customization" is listed here for the owner); "G ive a role"; the Add guest card's Add-client sentence and its Industry and Region fields;
  "DUMMY CODE · for layout only, not scannable" and "Example values for layout only…" (real data only); "Needs a confidence question in
  Content." (written "in Activities").
- **D6, Results order.** Charts then Downloads when there are answers; Downloads first when there are none (pages 20 and 21).

## Conflicts with the repository's rules

- **Bundle.** The prompt asks for the admin page under 700,000 B gzip. It was 719,913 B when this prompt began (the ceiling in
  `scripts/bundle-budget.js` is 720,000 B, raised by the site owner for Prompt 38). The ceiling kept is 720,000 B; the redesign replaces old rules
  rather than adding beside them.
- **Body text.** The design's body is 14 px; CLAUDE.md rule 9 says body text is at least 16 px, so running text stays 16 px. Captions, chips and
  labels follow the design's 13 px where the old page already used the label size.

## Found, not changed

Each capability the old page had is still there; these are the places it went, or what the design dropped and the code kept as it was.

- **Content's strip.** Its "Custom look" badge and the client chip and initial are gone; the Look line in Activities stays. The "Showing
  <client>" status on a change of client is gone: focus goes to the tab's heading instead. The strip's client picker is gone: a client is chosen
  on Clients (View details, or its "···" menu), and the old `#content` and `#guests` addresses open the last or the live client.
- **The tab cards** are not sticky, and the Activities card's count comes from the Clients read (it does not follow a switch made in Activities).
- **Clients.** Prompt 39's list beside the open client is gone: the workspace takes the list's place, and Back to clients returns to it. The
  "New session" third breadcrumb is gone. A client's buttons (Activities, Brand, Guests & QR, Generate QR, Edit, Archive or Restore, Delete) are
  in its "···" menu; Archive, Restore and Delete still ask first.
- **Today.** Session settings is a card, open by default: the fold's 200 ms and 160 ms motion, Esc to fold it, the one-line summary with Change
  and the Confidence chip's shortcut are gone; Go live no longer folds it. The passed checks are listed, not folded. Check again stays enabled
  while live. Session settings apply to the live session only. Reopen is the ended session's button under Previous sessions (and the readiness
  row's, when the chosen session has ended). At 1366 x 650 Today now scrolls about two windows.
- **Guests & QR.** The QR card opens inline under the guest list; Print is not in it (Print QR sheet is at the top). Add guest uses Group, not
  the design's Industry and Region. Replace code, Disable and Enable are in the guest's "···" menu. `lib/data/guests.js` still says "Choose
  "Guests scan a personal QR" on Today…" (the data layer, which this prompt does not change).
- **Results.** The page is at most 1,440 px wide (the design's width), so the charts stay in two columns on a wide screen.
- **Requests.** Opening Content (now Activities inside the client) still takes 3 requests from the PIN, but its first batch reads the sessions as
  well (`GET sessions`, for the tab cards and the Live now chip): `admin-content-sharepoint.spec.ts` says so. The data layer's calls are unchanged.
- **Each tab of a client keeps its place**: a tab comes back scrolled where it was left (as Content's strip did), kept by the workspace now.
- **The "···" menu** is drawn fixed to the window when a box that scrolls sideways (the guest list's table) would cut it.
- **Switches** are 44 px high (the design draws 32): a target is at least 44 px.
- **The bar's focus ring** is white on the black bar, on the tabs and on Lock (the primary green measured 1.31:1 against black on Lock);
  everywhere else it is the primary.
- **Client logos on Clients.** The old row drew a small logo (decorative, no words); the design's card (page 4) has none, so the card draws none.
- **A phone (under 600 px).** The design has no narrow page. The bar takes two lines there: the wordmark and Lock, then Menu and the person's
  name, so nothing sits on the name; a client card's buttons go under its words.
- **Industry and region** saved in the workspace show on the client's card when Back to clients returns to the list (the list is not read again).
- **Guests are disabled, not deleted** (page 17's Delete): the data layer has no delete of a guest, and this prompt does not change it.
- **Shared pieces** (the tab card, the stat card, the switch, the chip) are CSS classes in `styles/admin/look-surfaces.css`, not components.
- **People** was not seen on the local server with the PIN (the local sign-in has no People); it was seen on the mocked SharePoint in the
  browser specs.

## Sizes (gzip -9, `build-svelte/release/`)

| Page | Before (pms-44) | After |
|---|---|---|
| Admin (`admin.html`) | 719,913 B | 719,621 B (719,069 B before the recheck) |
| Participant (`index.html`) | 193,942 B | 193,942 B (unchanged) |

The admin page is under the 720,000 B ceiling in `scripts/bundle-budget.js`, not under the prompt's 700,000 B (see the conflicts above).

## Design compare (1,360 px; `scripts/migration-tests/design-compare.spec.ts`, pictures in `test-results/design-compare/`, not committed)

- **Today (1, 2):** the bar, head, Session group, readiness card, Session settings and Share match in order and look. Differences: Check
  again, End session and Go live sit under the readiness title, not at its right; the live head adds Client, Date, Session, Participants and
  Live since (kept from the code); the headings are Open Sans 600 where the design's face is heavier (D2).
- **Workspace (4 to 6):** the four tab cards, the breadcrumb and the cards below match. The title's line sits beside it (the design puts it
  under); Industry and region show as a form when empty, as the code did. Back to clients was drawn as a boxed button: fixed to the design's
  green link.
- **Activities and Brand (7, 8, 10, 11):** order and cards match; page 9's dialog was not reached by the spec (no question menu on the sample).
- **Guests & QR (14 to 17):** stats, Add guest beside the guest list, the row's Show QR, edit and "···" match. Two faults found and fixed:
  the guest list sat 24 px below Add guest, and Add guest touched the four figures. Refresh and Make QR codes stay in the top row (the design
  shows Export CSV and Print only).
- **People (18, 19)** and **Results (20, 21):** layout and order match. The sample site has no answers, so page 20's "with answers" order was
  checked by the Results specs, not pictured; with none, Downloads come first (D6, page 21).
- Not pictured: page 3 (Clients with no clients) and pages 12 and 13 (icons only).

## The recheck (each screen against its page again, 1,360 px)

Each screen was set beside its page of the PDF again, for alignment, type sizes and colours, and the differences fixed:

- **Type.** Titles of 18 px and more are 700 (Open Sans 600 reads lighter than the design's face): the page title 32 px (was 28), card and
  section titles 20 px, card headings 18 px. 16 px group headings and labels stay 600. One rule in `styles/admin/look-type-bar.css`, as
  specific as the 600 default and after it. Results' eyebrow over its three figures was a 20 px heading in capitals: it is the label's 13 px.
- **Title rows.** A screen's line of words goes under its title, never beside it (pages 1, 4, 5, 18, 20); 32 px under the row. A client's Live
  now or Archived chip sits beside its name. Rule 2 of the alignment rules in [RULES.md](RULES.md) says so now.
- **Today (pages 1, 2).** Check again, End session and Go live sit at the right of the readiness title and its line, going under them only
  when the card is too narrow. The participant link's read-only field is on the inset grey (every read-only field is).
- **Clients and the workspace (4, 5).** The "···" button is bare, in the primary, with dots as heavy as the design's; edged on hover. The
  breadcrumb is grey without an underline (underlined on hover and focus) and on the Back link's line. A flat list's rows (the team) start at
  the card's edge of words, not inset.
- **Activities (7, 8).** "Live" beside a switch that is on is in the primary. An arrow that cannot move is a grey arrow, not a grey box.
  "No confidence check" is a 700 title.
- **Brand (10, 11).** Cards have the design's 24 px padding. The device names stay on one line each. The screens wrap to a second line when
  the column is narrower, rather than the design's one row that runs out of the column: a row that scrolls is a scroll box with nothing to
  focus in it when Brand is view only (axe, `role-scoping.spec.ts`). The contrast table's rows are in the body's type (they were 13 px capitals, as column heads are), with
  its head on the grey band.
- **Guests & QR (15).** Show QR, Generate QR and New visit code are outlined in the primary (the rule was there and lost to the look's ink
  edge). A guest's name is 600. The guest list's "···" keeps its edge, beside the edit button, as the design draws the pair.
- **People (18).** Each person's card has 16 by 24 px of room and 8 px between the name line and the roles; while a person is open beside the
  list on a laptop the rows stay compact, as Prompt 32 has them (`people-wide.spec.ts`). An end of the pager is grey on
  grey, as every disabled button is.
- **Results (20).** Dark and Light are one segmented control (joined, the chosen one in the primary), as the design draws them, on Results and
  the Live display. Downloads is a 20 px title.
- **Buttons the design does not draw** keep the design's three kinds (outline ink, primary filled, danger outlined), 44 px high, 16 px, 600:
  Refresh, Make QR codes, Add activity, Copy from another client, Copy brand, Show QR code, Open, Copy, Preview. Found, not changed: the
  charts' "View as table" stays 14 px with a grey edge, because it is drawn by the chart card the wall shares and scales
  (`migration/src/admin/charts/ResultCard.svelte`, rule 8).

Not done in the recheck: the date field stays the browser's own (the design draws "2 Dec 2026" with a calendar icon); the switches stay 44 px
high; running text stays 16 px (the design's 14 and 13 px).
