# Prompt 58: the second 11 Dec 2026 design set (Templates, the two dialogs, the fields)

Branch `claude/quirky-knuth-mz0p8k`, from `main` at the merge of Prompts 52, 54, 55, 56 and 57 (5ea6f3f). Nothing is pushed to `main`, and no
pull request is opened here.

This file is the plan (Phase 0). No code has changed: the only commits so far are the design file and this document. The record of each phase
is added below as it is built, after the owner says to go on.

## 1. The source and how it was read

- `docs/design/PMS-Admin-v4-designs.pdf` is a byte copy of the owner's "PMS Admin - Updated designs_Dec_11_948.pdf" (91 pages). The older sets
  stay (`docs/design/PMS-Admin-v3-designs.pdf`, 83 pages, Prompt 56; `docs/design/PMS-Admin-v2-designs.pdf`, 44 pages, Prompt 52).
- Every page was rendered with `pdftoppm -r 100` and looked at; the fields were rendered again at 200 dpi and measured by reading pixels along
  a line across each one. The PDF's text is Type 3 glyphs with no readable font names and no text layer, so **every word below was read from
  the pictures and every size and colour was measured from pixels** (sizes are right to about 1 px). Each phase renders its pages again before
  it is built.
- **The set draws no open field.** No page shows an open dropdown list, an open calendar or an open time list: every select, date and time
  field is drawn closed. The only open list in the set is the row menu of page 45 (Guests & QR). So the closed fields are built to the
  design, and every open state (the list of a select, the calendar, the time list) is **extended from design**, in the language of the page
  45 menu and of the Today picker the app already has. This is the first open question for the owner (section 10).

## 2. Page map (verified)

Pages 1, 2, 12, 17, 21, 33, 40, 48, 60, 65 and 86 are the title strips between groups.

| PDF pages | Screen | What this prompt does |
|---|---|---|
| 3, 5 to 11 | Today (4 is the profile dropdown) | Compare. The date button ("Tue, 8 December 2026", page 3) opens the new calendar |
| 13 to 16 | Clients, Add and Edit client | Fields: the Industry select of the panel, the two filters ("All industries", "All statuses") |
| 18 to 20 | Sessions & team, Add session, Add team member | Page 19: "Select date", "Select time", Period (read-only words), Assigned team. Page 20: Team member, Role, Access scope |
| 22 to 32 | Activities | The SESSION select (page 22: "4 Dec 2026 · Live session"); page 31: Question type. **None of these pages draws "Copy from another client..."** |
| 34 to 37 | Brand customization | Compare. The head still reads "Reset to standard blue", "Copy brand from another client", "Use industry template" |
| 38 | **Apply an industry template** | New (Phase 4). Drawn over AT&T's Brand screen |
| 39 | **Copy activities** dialog, and the button's place | New (Phase 5). Drawn over Domino's Activities; the button shows at the right of the foot, under the Questions card |
| 41 to 47 | Guests & QR | Fields: "All QR statuses"; the Add and Edit guest panel's Group and Industry. Page 45 is the one open menu of the set |
| 49 to 59 | Results > Sessions, the Live display | Fields: the Restart dialog's Activity select (page 52) |
| 61 to 64 | Results > Dashboard | Fields: the eleven filters (page 62); Reporting settings' two selects (page 63) |
| 66 to 85 | People | Fields: Client, Session ("Select a client first", greyed), Status (pages 66 on); Give access' Client, Session and dates (pages 75, 76, 82) |
| 87, 90 | **Templates: the overview** | New (Phase 3). 87: nine looks, three industries, no "View all". 90: 21 looks, counts 8, 7, 6, "View all >" on each |
| 88 | **Templates: Edit** | New (Phase 3) |
| 89 | **Templates: New template** | New (Phase 3) |
| 91 | **Templates: one industry** | New (Phase 3). Consumer, eight cards, three to a row |

Where the map differs from the prompt's: the Activities group is pages 22 to 32 and the title strip is 21; Brand's strip is 33; pages 38 and 39
sit in the Brand group but 39 is drawn over Activities.

## 3. The fields: what the design draws (measured)

All values are from pixels, in design px. "Now" is what the code has (`migration/src/styles/admin/base.css`,
`migration/src/styles/admin/look-surfaces.css`, `migration/src/styles/admin/tokens.css`).

| Thing | The design | Now | Plan |
|---|---|---|---|
| Height, toolbar and filter fields (Clients' filters 15, Guests' status 43, the dashboard's filters 62, Today's date button 3) | 36 | 36 on the dashboard and Setup; 44 for a `.select` elsewhere | 36 (`--adm-control-h`) |
| Height, People's filter card (66) and the Give access dialog (75, 76) | 40 | 44 | 40 (a new token) |
| Height, the panels (19, 20, 14, 42), the template editor (88), the copy dialog's client field (39) | 44 | 44 (`--adm-input-h`) | 44, unchanged |
| Border | 1 px, #DEE6E0 in the panels and on the dashboard; #D9E2DD on People; #C7D2C9 in the template editor; #D5E1DF in the copy dialog | 1 px `--adm-line` (#DEE6E0) | One border, `--adm-line`. The three near shades are the designer's drift between frames (listed in section 9) |
| Radius | 8 to 10 (the corner reads 8 on the 36 px fields and nearer 10 on the 44 px ones) | 8 (`--adm-radius-sm`) | 8; looked at again beside each page in Phase 6 |
| Fill | White; a disabled field is #EFF2F0 with #5C6B63 words (page 66, "Select a client first") | White; disabled `--adm-disabled-bg` (#E7EEEA), `--adm-disabled-text` (#52635C) | Keep the tokens (the same look; the text passes 4.5:1) |
| Words in the field | 14 px on 36 and 40 px fields, 16 px in the 44 px fields; ink #192521 | The same | Unchanged |
| A placeholder ("Select date", "Select time", "Select an industry") | #52635C, the secondary ink | The option's own colour | `--adm-ink-2` (it passes 4.5:1 on white) |
| The mark at the right of a select | Two are drawn: a small filled triangle on pages 13 to 47 (frames carried over from the v2 set) and an open chevron on every frame new or redrawn since (38, 39, 62, 66 to 91) | The chevron `--adm-chevron` | The chevron everywhere, 16 px, 12 px from the edge (the newer frames win; section 9) |
| The mark at the right of a date field | A calendar, 16 px, #52635C (75, 76); page 19 draws "Select date" with the old triangle | The browser's own | The calendar icon everywhere a date is chosen |
| A leading icon | Page 39's client field (a grid mark before "Avangrid"); Today's date button (a calendar before the words) | None on a select | An optional leading icon on the Select |
| Focus | Not drawn | 2 px outline and the green glow (`base.css`) | Unchanged, on the field's button |
| The open list (page 45's menu is the only one drawn) | White, 1 px #DEE6E0, radius 12, a soft shadow, about 193 px wide, rows about 36 px, 14 px semibold words, a hairline before a danger row | `MoreMenu`: radius 8, rows 36, `--adm-shadow`; the Today picker: rows 44, `--adm-shadow-pop` | **Extended from design:** white, 1 px `--adm-line`, radius 8, `--adm-shadow-pop`, 4 px padding, rows 36 px (44 px on a touch pointer), at least the field's width, at most 320 px high and then it scrolls; the chosen row has a check at its right and semibold words; the row under the pointer or the keys has the `--adm-surface-2` wash |
| The calendar | Not drawn | The browser's own | **Extended from design:** a popover 296 px wide: a head with the month and year ("December 2026") between Previous month and Next month (the 36 px outlined arrows of Today's navigator, page 3); a row of weekday letters (Monday first is not assumed: Sunday first, as the US firm reads a week); a grid of 36 px cells; today has a ring in the primary green, the chosen day is filled with it and written in white, a day outside `min` and `max` is greyed and cannot be chosen; a foot with **Today** and, where the field is optional, **Clear** |
| The time list | Not drawn | The browser's own | **Extended from design:** the Select's list, 15 minutes a row ("9:30 AM"), opening on the chosen time or 9:00 AM |

## 4. The field inventory

56 fields today: 47 native selects, 7 date inputs, 2 time inputs (`grep -rn '<select\|type="date"\|type="time"' migration/src`). "D" is the
shared drawer, "M" the shared modal; both are a `<dialog>` whose body scrolls, so the list of a field inside one is placed with fixed
coordinates measured from the field (as `migration/src/admin/MoreMenu.svelte` does) and is never clipped. Escape inside an open list closes
the list only (it prevents the dialog's own cancel, as the Today picker does).

| # | Where | Field | Options | Drawn? | Becomes |
|---|---|---|---|---|---|
| 1 | Today (`AdminToday.svelte`) | The hidden date input behind the date button | A date | 3 (the button) | DatePicker's calendar, opened by the button; the navigator's rules are unchanged |
| 2 to 4 | Clients (`AdminClients.svelte`) | The panel's Industry; the list's Industry and Status filters | 6 + a placeholder; 7; 4 | 14, 16; 15 | Select (44; 36, 36) |
| 5 to 7 | Add and Edit session (`ClientSessions.svelte`, D) | Visit date, Start time, End time | A date; two times | 19 (End time is the owner's addition of Prompt 56) | DatePicker, TimeSelect, TimeSelect (the end list starts after the start; "No end time" is its first row) |
| 8 | The same | Assigned team | 2 | 19 | Select |
| 9 to 11 | Add team member (`ClientTeam.svelte`, D) | Person (filtered by the search box above it), Role, Access scope | One per person found; 3; 2, one of them disabled when the client has no session | 20 | Select (a disabled option is supported) |
| 12 | Activities (`ContentActivities.svelte`) | Session | One per session and "Client template" | 22 | Select (36) |
| 13 | Activities (`AdminContent.svelte`) | The bridge's Activity | One per activity | No | Select |
| 14, 15 | The question panel (`QuestionEditor.svelte`, D) | Type, Layout | 7; 2 | 31 (Type) | Select |
| 16 | The matrix editor (`MatrixEditor.svelte`, D) | A criterion's direction, in each row | 3 | No | Select, by its `aria-label` |
| 17 | Copy activities (`CopyActivitiesDialog.svelte`) | Copy from client | One per other client | 39 | Select with a leading icon (Phase 5) |
| 18, 19 | The template editor (`BrandStudio.svelte`) | Industry, Status | 6; 2 | 88, 89 | Select (44) (Phase 3) |
| 20 to 22 | Guests & QR (`AdminGuests.svelte`) | The QR status filter; the panel's Group (with "New group...") and Industry | 5; one per group; 7 | 43; 42, 44 | Select (the "New group..." row keeps its meaning) |
| 23 | Results (`AdminResults.svelte`, M) | The Restart dialog's Activity | One per activity | 52 | Select |
| 24 to 34 | The dashboard (`LeaderDashboard.svelte`) | Period, Fiscal year, From, To, Compare with, Client to compare with, Industry, Region, Facilitator, Activity type, Guest group | 7; by data; two dates; 4; by data | 62 | Select (36) and DatePicker (36) |
| 35 | Reporting settings (`ReportingSettings.svelte`, M) | Fiscal-year start month (Minimum sample is a number field today; page 63 draws it as a select, kept as Prompt 56 left it) | 12 | 63 | Select |
| 36 to 38 | People (`AdminPeople.svelte`) | Client, Session ("Select a client first" while no client is chosen), Status | By data; by data; 3 | 66 | Select (40) |
| 39 to 43 | Give access (`GiveAccess.svelte`, M) | Client, Session, Start date, End date, the optional end date | By data; three dates | 75, 76, 82 | Select and DatePicker (40) |
| 44 to 46 | History of changes (`AuditReview.svelte`, M) | What was done, From, To | 9; two dates | No | Select and DatePicker |
| 47, 48 | The matrix chart (`MatrixChart.svelte`) | Sort by, Show | 4; by data | No | Select (36) |
| 49 to 54 | Setup's Sessions card (`SessionsCard.svelte`) | Client, Stage, Order, Pick, Years, "or before" | By data; 5; 2; 3; 3 (numbers); a date | No frames for Setup | Select and DatePicker (36). A number value stays a number |

Left as they are, restyled to the same closed field: the dashboard's month field (`type="month"`, shown only for the "Month" span: the
browser's own month chooser, which the design does not draw) and its Minimum sample number field. No list is too long for the Select: the
longest are the clients and the people, and the list scrolls and takes type-ahead.

## 5. The three components (Phase 1)

New files in `migration/src/admin/ui/` (Select, DatePicker, TimeSelect, and one shared popover placer), with their rules as plain JS in
`migration/src/lib/admin/` (a month's grid, a date's words, the list of times, type-ahead). The admin page and Setup import them; the
participant page does not (`npm run test:bundle` holds that).

- **Select.** A button with `role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`; the
  list is `role="listbox"` with `role="option"` rows and `aria-selected`. A `<label for>` names it, or `aria-label`; `aria-describedby`,
  `aria-invalid`, `aria-required` and `disabled` pass through. `value` binds like a native select's and `onchange` fires once per choice.
  Keys: Down, Up, Home, End, typing a letter (the type-ahead rule the Today picker already has, `listboxMove` and `typeAheadIndex` in
  `migration/src/lib/admin/today-sessions.js`), Enter or Space to choose, Escape to close without choosing, Tab to choose and move on (as a
  native select does). A press outside closes it. An option may be disabled; a placeholder shows while the value is empty.
- **DatePicker.** A button showing "Select date" or the date as the design writes it ("10 Dec 2026"), with the calendar icon; it opens a
  `role="dialog"` popover holding a `role="grid"` of days. Keys: the arrows move a day or a week, PageUp and PageDown a month, Shift with
  them a year, Home and End the week's ends, Enter chooses, Escape closes. The value is `yyyy-mm-dd`. Every date is built at noon UTC, the
  rule of `migration/src/lib/admin/today-day.js`, so no time zone moves a day. `min` and `max` grey the days outside them. Today's navigator
  uses the calendar alone (its own button stays the trigger).
- **TimeSelect.** The Select with a list of times, 15 minutes apart, written "9:30 AM"; the value is `HH:MM`. A stored time that is not on a
  quarter hour (an older session at 9:20) is shown as a row of its own, so opening the panel never changes it. The design draws a select,
  not a typing field, so a time is chosen, not typed; type-ahead finds "2" for 2:00 PM. The end-after-start rule stays where it is
  (`migration/src/lib/admin/session-plan.js` and the data layer's own check).
- All three are in the styleguide (`migration/src/dev/AdminStyleguide.svelte`), closed and open.

## 6. Copy activities: how it works now, and what changes (decisions 2 and 3)

**Now** (`migration/src/admin/CopyActivitiesDialog.svelte`, `migration/src/lib/data/content-copy.js`, `migration/src/lib/admin/admin-content.js`):

- The button "Copy from another client..." shows at the right of the Activities foot **only while the Session picker is on "Client template"**.
  While a session is chosen, that place holds "Save to client template".
- The dialog lists the other clients that have a **template** (activities no session owns), reads the chosen client's template with its
  questions and options (one batch), and shows a tick list and the counts.
- A copy lands in the **target client's template**, after its last activity, switched off, with ids derived from the source's
  (`copyIdFor`). An activity is **skipped** when the target's template already has one of that title (the key is the title with its spaces
  collapsed, trimmed and lower-cased: `titleKey`), or one copied from the same source before. No session is touched, live or not.
- Each activity is written options first, then questions, then the activity; one that fails is removed again; two failures in a row, or
  Stop, end the run; "Run it again" writes only what is missing. No audit line is written.
- Access: the data layer's write guard asks `content.edit` for every row; an archived client refuses.

**After:**

| | Now | After |
|---|---|---|
| The button | In the "Client template" view only | In every view, at the right of the foot where page 39 draws it; in a session's view "Save to client template" stays to its left |
| The source | The source client's template | The source client's **latest session's** activities: the session with the latest date and start time among the source's sessions (its confidence check is left out, as now). One read of the source's sessions and activities, then one of their questions and options: two batches for a source, as now plus the sessions |
| The target | The client's template | The **session chosen in the picker**: the copies carry its id and it lists them last |
| An activity the target has | Skipped | **Updated**, after the Review step. The match is the same title key. The target activity keeps its id, its place, its name and its live switch; its questions and options are replaced by the source's, and its description follows the source's |
| A Live session | Not touched (the copy went to the template) | The dialog says in words that a live session cannot receive a copy, and Copy is disabled |
| An Ended session | Not touched | Refused in words: the screen already refuses "Copy the client template" and "Add confidence check" for an ended session, and a copy is the same kind of change (not loosened) |
| A client with no session | Copies into its template | "Plan a session on Sessions & team first": no copy (see question 2 in section 10) |
| Audit | None | One line per copy, action `content` (a new word of the audit list's text column, as `template` was in Prompt 54: no new column and no new version): the source client, the target session, and how many were added, updated, failed and not attempted |

**How an update is written**, so that nothing half-made is ever on show: the new options, then the new questions (ids derived from the
source's and the session's, so a second run writes over the first), then the activity's own row with its new list of questions (the moment
the change shows), then the old questions and options are deleted. A failure before the activity's row leaves the activity as it was and
removes what was written; when the new ids are the ones already in use (the activity was copied from this source before), the content read
for the Review step is written back. The run stays paced (`runPaced`), stoppable between activities, and "Run it again" completes what is
missing.

**The plan** (a pure function beside `planCopy`, with tests first): for each chosen activity, **added** or **updated**; for an update, the
questions and options it has now and will have, so the Review step can say "5 questions, 20 options replace 4 questions, 16 options" and
warn where answers exist. The counts are the ones the first step shows ("5 questions · 20 options"), counted the same way in both.

**The tests that change, and why** (decisions 2 and 3; nothing else about them is loosened): in `scripts/test-admin-content.js` "copying
again does nothing; skipping is by title" and "a copy made for the live client lands in its template"; in
`scripts/test-session-activities.js` "Copy activities (client to client) lands in the target's template, also while the target is live";
in `scripts/migration-tests/admin-content.spec.ts` and `scripts/migration-tests/admin-content-sharepoint.spec.ts` the two copy journeys
each (the request counts are counted again and amended, with the reason). `scripts/test-local-site.js` copies the Template client's
activities to a new client through the data layer, into its template: that call (`copyActivities` with no session) keeps working as it does,
because Setup and Go live use it.

## 7. The gap list

### 7.1 Templates (pages 87 to 91; Phase 3)

| The design | Now (`AdminTemplates.svelte`, `BrandStudio.svelte` in template mode) | Plan |
|---|---|---|
| Title "Templates"; "Create and manage reusable looks for your projects, organized by industry." | "Looks a client's brand can start from, by industry. ..." | The design's words |
| An info panel at the right of the head: "Available in Brand customization" / "Applying a template copies its look to the project. Later template edits don't change existing projects." | Part of the description | Build |
| "Search templates" and "9 templates across 3 industries" | Neither | Build: the search matches a look's name and its industry; the count follows it ("2 templates across 1 industry") |
| One section per industry: the name, a count badge, "View all >" when it has more than three, "+ Add template" (outlined) | The name; a dashed "Add option" card at the end of the grid | Build. All six industries are listed, an empty one with "No templates yet" and its Add template (pages 87 and 90 draw three industries because their sample has three) |
| The first three looks of each industry | All of them, wrapping | The first three, in their saved order; the rest behind View all |
| A card: a picture band (about 3.9:1), the name, "Edit >", a "..." button | A 16:9 picture and a strip of the three tones; the whole picture is the Edit button; a "..." menu | The band is `TemplateThumb` at the design's shape, still the look's own background and scene; "Edit" is a link by name; the menu keeps Move up, Move down, Hide or Show, Duplicate, Delete. A hidden look keeps its "Hidden" chip beside the name (not drawn; without it nothing says which looks are hidden) |
| One industry's page (91): "< Back to templates", the name, "Browse and manage reusable looks for Consumer projects.", "Search Consumer templates", "8 templates", Add template, every card three to a row | None | Build, at `#templates/industry/<slug>` (the slug is the industry's name in lower case with dashes); `#templates/<id>` and `#templates/new?industry=` stay |
| The editor (88): breadcrumb, "Edit Bold Retail", the lead, three cards (Template details, Brand styling, Participant preview), the bar | One card of fields and tabs, the preview beside it, the bar | Build the three cards from the same parts (`BrandColours.svelte`, `AssetUploader.svelte`, `BrandPreviewPanel.svelte`), so the client's Brand screen is not touched and its pinned markup (`scripts/brand-studio-markup.html`) does not change |
| Background image (optional): a dashed box, "No image uploaded. The background uses the template colours.", "1536 × 2048 px · 3:4 portrait", "PNG, JPEG or WebP · Up to 350 KB", "Upload picture..." | The Brand screen's asset row | The design's box and words (the sizes are the ones the code already enforces for a template's picture; checked in Phase 3) |
| The preview's caption "iPhone · 390 × 844 px / Welcome / #B4232C" | "iPhone · 390 × 844 px · Welcome · (colour). The real screen with sample content." | The design's caption in the template editor |
| The bar: "No changes to save", "Revert to saved", "Save template"; a new one: "Enter a template name to continue.", "Cancel", "Create template" | "No changes to save", "Revert to saved", "Save template" for both | The design's. Create template is disabled until there is a name and no blocking contrast failure |
| Contrast checks | In the Appearance tab | They stay in the Appearance tab (the design's tab is not drawn open); the bar says the first failure, as now |

Kept from Prompt 54, each with its test: Save blocked while a contrast check fails (the accent's never blocks); the picture stored as the
template's own file; an audit line for every change; a starter look asks twice before it is deleted; the unsaved-changes guard. One fault found
while reading is fixed here, with a test first: the browser's Back button from an edited template drops the edits without asking
(`AdminTemplates.svelte` follows the address without the guard).

### 7.2 Apply an industry template (page 38; Phase 4)

| The design | Now (`UseTemplateDialog.svelte`) | Plan |
|---|---|---|
| A wide dialog (about 1,040 px) in two panels | One 670 px modal | Build; under about 900 px the left panel becomes a strip above |
| Left: an icon, "Apply an industry template", steps 1 Choose industry, 2 Choose a look, 3 Review & apply, and "What this does": "Fills AT&T's colours, logo plate and background from a proven industry look. You can still customize everything later." | The title "Use an industry template" and a lead | Build. The steps are a list with the current one marked (`aria-current="step"`) |
| Right: "Choose an industry template for AT&T" and its lead | The lead | The design's words |
| **Industry**: six cards with an icon each, the chosen one with a check | Six chips | Radio cards (one `radiogroup`); six new icons, each with its meaning in `migration/src/admin/icon-meanings.js`. Opens on the client's industry; every role that may apply sees all six (as now) |
| **Choose a look**: picture cards with a radio and the name; "Current" on the one the client started from | Cards with a "Current" chip | Radio cards, three to a row, wrapping (an industry has up to eight today; no sideways scroll, which `scripts/migration-tests/template-sectors.spec.ts` holds) |
| Cancel and "Use this template →" | Cancel and "Use this look" | The design's |
| Step 3 is not drawn | The preview, the contrast line and the Replace background switch sit under the cards | **Extended from design:** the same dialog, "Review & apply": the chosen look on the real welcome screen with the client's logo and words, the contrast result, what will change (colours, logo plate, background), the "Replace background" switch (off by default), **Back** and **Apply template** |

Kept: applying fills the draft only, and nothing is saved until Save brand; the background becomes the client's own file at that save; the
"Started from" line; the audit line.

### 7.3 Copy activities (page 39; Phase 5)

Built as section 6 says, in three steps as page 39 draws them: a head with an icon, the title **"Copy activities from another client"**
(the page writes "Copy brand from another client": a slip of the design, section 9) and the lead; the step bar; "Copy from client";
"Select activities to copy" with "5 of 5 selected", "Search activities...", the Select all row with its count, and a row per activity (a
checkbox, the name, "5 questions · 20 options", the chip "Already in Domino's"); the Copy summary panel (activities, questions, options, the
note, "View details"); Cancel and "Review & copy →". Then Review (extended from design: added or updated per activity, what changes, a warning
where questions are replaced) with Back and Copy; then Copy (progress, Stop, the outcome in words: copied, updated, failed, not attempted, and
Close), as the dialog does now.

**The button's place.** Page 39 shows "Copy from another client..." at the right end of the foot under the two cards, level with
"Participant look: Custom" and "Open brand →" at its left. That is the place the code's foot tools already have. Pages 22 to 32 (frames
carried over from the v2 set) draw the foot without it. Plan: the button is always there for a role that may edit content and a client that
is not archived (disabled, with its reason, as now).

### 7.4 Compare only

Today, Clients, Sessions & team, Brand, Guests & QR, Results and People were built from these frames in Prompts 52 and 56; the contact sheets
show no new difference beyond the fields. Each page is put beside the build in Phase 6 and any real difference is fixed or listed.

## 8. Words that change

| Where | Now | After |
|---|---|---|
| Templates, the lead | "Looks a client's brand can start from, by industry. A look is copied into a client when it is used; changing one here never changes a client." | "Create and manage reusable looks for your projects, organized by industry." and the info panel's two lines |
| Templates, the add button | "Add option" | "Add template" |
| Templates, an empty industry | "No options yet" | "No templates yet" (not drawn) |
| The editor's title | The look's name | "Edit Bold Retail" |
| The editor's lead | "A look a client's brand can start from: ..." | "Define a reusable look with colours, a logo plate and an optional background. Templates don't store client names, logos or copy." |
| The Status help | "Active is offered when a look is chosen for a client. ..." | "Active templates can be selected in Brand customization. Hidden templates stay in the library. Projects that already use this look keep it either way." |
| The delete dialog's point | "Clients that already used this look keep it." | "Projects that already use this look keep it." (not drawn; changed so the tab says one word throughout) |
| The apply dialog | "Use an industry template", "Use this look" | "Apply an industry template", "Choose an industry template for AT&T", "Use this template", "Apply template" |
| The copy dialog | "Copy activities to Domino's", "Copy from", "Copy 2 activities" | "Copy activities from another client", "Copy from client", "Review & copy", "Copy" |
| The copy's outcome | "Copied 2 activities to Domino's. They are not live yet." | "Added 2 and updated 3 activities in the 12 Dec 2026 session." (an added activity is still not live; an updated one keeps its switch) |
| A date field with no date | The browser's "mm/dd/yyyy" | "Select date"; a chosen date reads "10 Dec 2026" |
| A time field | The browser's "--:-- --" | "Select time"; "9:30 AM" |

The Brand screen's button stays "Use industry template" (pages 34 to 37) and its own dialog "Copy brand from another client" is not touched.

## 9. Where the build will differ from the design, and why

1. Every open list, the calendar and the time list: not drawn (section 1).
2. Step 3 of the apply dialog and steps 2 and 3 of the copy dialog: not drawn.
3. Page 39's title "Copy brand from another client" is built as "Copy activities from another client" (the owner's decision 6).
4. One border colour and one mark for every select, where the frames drift between four greys and two marks (section 3).
5. A hidden look's "Hidden" chip on its card; all six industries on the overview.
6. Contrast, expected (each is measured and listed in Phase 6): the placeholder and disabled words use the passing secondary ink; the count
   badge and "Current" chip use the chip tokens that already pass.

## 10. Open questions for the owner

1. **Open lists and the calendar are not in the design.** Section 3 says how I will draw them. If the designer has frames for them, send
   them before Phase 1; otherwise I build as described.
2. **"Client template" as a place to copy to.** The Session picker's last choice is the client's template (what each new session starts
   with), and today that is the only place a copy can go. The decision says a copy goes to the selected session and a client with no
   session cannot receive one. Read strictly, the template can no longer be filled from another client. I recommend keeping it: when the
   picker is on "Client template", the same dialog copies into the template with the same added and updated rules. Say if you want it
   refused there instead.
3. **A source client with no session.** I recommend it is still offered, with its template as the source and a line saying so; the strict
   reading leaves it out of the list.
4. **"Latest session" of the source:** the one with the latest date and start time, whatever its stage (so a session planned for next week
   wins over last week's ended one). Say if you mean the latest that has ended or is live.
5. **An Ended session as the target:** refused, as section 6 says. Confirm.
6. **"Use this template →" then "Apply template".** With a third step, the first screen's button moves on to Review, and Review's button
   applies. Confirm, or say that "Use this template" should apply at once and step 3 only confirms what was done.
7. **"Project" for "client"** on the Templates tab: I change every sentence of the tab and its editor, drawn or not, and nothing outside
   it. Confirm.
8. **The bundle.** The admin page has 5,874 B of room. My estimate for the whole prompt is 12 to 18 kB gzip on the admin page (the three
   field components about 7, the Templates pages and the two dialogs about 8, less what they replace), so the budget would go to about
   875,000 B; each phase measures, and the `PHASE_58` entry will hold the real figure and the reasons.

## 11. Phases, and the tests written first

| Phase | Tests first (each shown failing before the code) |
|---|---|
| 1 | Node: a month's grid (a leap February, a 31-day month, the weeks of a month that starts on a Saturday), a date's words, noon UTC under three time zones, `min` and `max`, the time list and an off-step time, type-ahead. Browser (the styleguide): each component's keys, ARIA, value round trip, a list inside a drawer and a modal (not clipped; Escape closes the list only), axe on each open state |
| 2 | One helper for the specs (choose an option by label or value, pick a date, pick a time), then each spec that drives a native field moved to it with its assertions unchanged: about 35 `selectOption` calls and 20 date or time fills in 20 files. New: Today's button opens the calendar and the navigator still opens on today; Add session by keyboard alone; the People filters; axe |
| 3 | Node: the first three, View all above three, the counts and the search, the industry address both ways. Browser: the overview, the industry page, the menu's five actions, New template's disabled button and its line, the editor's fields and bar states, Back with unsaved changes, keyboard, axe |
| 4 | Node: the steps' rules. Browser: the three steps, the choice and "Current", six industries for a Producer, focus on open, on each step and on close, Escape, axe, no sideways scroll at 1280 and 768 |
| 5 | Node: the plan (added, updated, counts), the live and ended refusals, the paced write on the mocked SharePoint with a stop and a second run, an update that fails half way leaves the activity as it was, the audit line, who may copy. Browser: the three steps, keyboard, axe, the request counts |
| 6 | The side-by-side pictures in a compare folder under `docs/design/`, the full run of section 12, the documents |

## 12. Baseline (before any code; this machine, Node 22.23)

| Check | Result |
|---|---|
| `npm test` | 2,910 tests in 794 files: 2,909 pass, 1 skipped, 0 fail |
| `npm run check:svelte` | 605 files, 0 errors, 0 warnings |
| `npm run docs:check` | Passes; 37 unused exports, each listed with why |
| `npm run test:bundle` | 74 pass. Participant 195,220 B; admin 854,126 B of 860,000 B (5,874 B of room); Setup 935,075 B (no budget) |
| `npm run test:a11y` | Chromium: 123 of 123 pass (its specs, run with `--project chromium`) |

This machine has Chromium only (WebKit and Firefox are not installed), and the project's Playwright asks for a Chromium build this machine
does not have; the installed one is used through a link made outside the repository. Browser checks here are Chromium; WebKit is for the
owner's machine or CI.

## 13. The owner's answer (13 Dec 2026)

The owner read the plan and said to go on, without changing any of the eight recommendations of section 10. They stand: the open lists and
the calendar as section 3 describes them; "Client template" stays a place a copy can go; a source client with no session offers its template;
"latest session" is the latest date and start time; an Ended session is refused; "Use this template" moves to Review and "Apply template"
applies; "project" on the Templates tab and its editor only; the budget is raised by what each phase measures.

## 14. Phase 1: the three fields (done, 13 Dec 2026)

**What was built.** Nothing on the admin page or Setup uses them yet (that is Phase 2); they are in the dev styleguide.

| File | What it is |
|---|---|
| `migration/src/admin/ui/FieldButton.svelte` | The closed field: white, a 1 px `--adm-line` edge, 8 px corners, 36, 40 or 44 px high, the words at the left (the secondary ink while a placeholder), a mark at the right, an optional icon first |
| `migration/src/admin/ui/Select.svelte` | The dropdown: a combobox button that owns a listbox. The chosen row is semibold, in the primary green, with a check; a row may be off |
| `migration/src/admin/ui/DatePicker.svelte` | The date field and its calendar: one month as a grid, Sunday first, today ringed, the chosen day filled, **Today** and (for an optional date) **Clear** |
| `migration/src/admin/ui/TimeSelect.svelte` | The Select with times a quarter of an hour apart; `after` for an end after its start, `none` for a "No end time" row |
| `migration/src/admin/ui/floating.ts` | Holds an open list or calendar to its field, fixed to the window, and follows it when anything scrolls |
| `migration/src/lib/admin/field-dates.js`, `migration/src/lib/admin/field-times.js`, `migration/src/lib/admin/listbox.js`, `migration/src/lib/admin/popover-place.js` | The rules, as plain JS: a month's weeks, a day's words, the calendar's keys and limits; the list of times; a list's keys and type-ahead (moved out of `migration/src/lib/admin/today-sessions.js`, which passes them on under the same names); where a popover opens |
| `migration/src/styles/admin/tokens.css` | One new token, `--adm-field-h` (40 px) |

**Keys.** Select: Down, Up (a row that is off is stepped over), Home, End, PageUp, PageDown, typing the start of a row's words, Enter or
Space to choose, Tab to choose and move on, Escape to close and change nothing. DatePicker: the arrows a day or a week, Home and End the
week's ends, PageUp and PageDown a month (a year with Shift), Enter or Space to choose, Escape to close. Escape closes the list or the
calendar alone: the drawer or dialog around it stays open, and a second Escape closes that.

**Names.** A `<label for>` beside a field names it, as it names a native one. A date field's button is named by its label and described
by its date ("Session date", then "10 Dec 2026"), because a button named by a label would otherwise never say its value. A label that
wraps its field is safe too: the field takes the label's words without its own as its name, and a press inside the open list never
reaches the label. (Phase 2 changed this from "Session date, 10 Dec 2026" as one name: a spec that looks a label up exactly could not
find it.)

**Tests, each seen failing first.**

| Suite | Before the code | After |
|---|---|---|
| `scripts/test-field-rules.js` (in `npm test`) | Could not load the rule modules | 26 pass: the grids (a leap February, 31 days, a month that starts on a Saturday), the words, noon UTC under four time zones, the limits, the times, the list's keys, the placement |
| `scripts/styleguide-tests/fields.spec.ts` (`npm run test:styleguide`) | 6 of 6 fail: no fields on the styleguide | 6 pass: roles and names, every key, the value in and out, `min` and `max`, inside a drawer and a dialog (never cut, Escape closes the list alone, the list follows its field when the body scrolls), the three heights, 44 px rows and days under a finger, and nothing for axe closed and on each open state |

**The full run.**

| Check | Result |
|---|---|
| `npm test` | 2,936 tests: 2,935 pass, 1 skipped, 0 fail (26 more than the baseline) |
| `npm run check:svelte` | 614 files, 0 errors, 0 warnings |
| `npm run docs:check` | Passes |
| `npm run test:bundle` | Passes. Participant 195,220 B (unchanged); admin 854,182 B of 860,000 B (56 B more: the token and the moved list rules; the fields arrive with Phase 2); Setup 935,098 B |
| `npm run test:styleguide` | 12 of 14 pass. The two that fail are in `scripts/styleguide-tests/styleguide.spec.ts` and fail the same way on the tree before this phase: sideways scroll at 390 px wide, and the count of Setup's sample headings. Neither is touched here |

**Two tests changed, neither loosened.** `scripts/test-package-scripts.js` pins the list of files `npm test` runs: the new suite is named
in it (`ADDED_58`), as each earlier prompt named its own. `scripts/tests.manifest.json` gained the same file.

**Differences from the plan.**

- The styleguide holds every control it can measure to the participant page's 44 px, and a closed disclosure is still measured. The 36 and
  40 px samples are therefore drawn only while their disclosure is open.
- Typing in a closed Select opens it and moves to the row (a native select changes its value without opening). Nothing is chosen until
  Enter, Tab or a press, so a stray key never changes a saved value.
- Type-ahead looks on from the row the list is on, so "2" from 9:30 AM finds 2:00 PM, not 2:00 AM.
- The calendar is 298 px wide (seven 36 px days, 2 px between, 16 px at each side, the 1 px edge), not the 296 px of section 3.

**For Phase 2 to watch.** The fields take the page's tokens and write no colour of their own (the palette lint holds that). The admin's
global rules for a button (its minimum height, its ring) have not met them yet; Phase 2 checks each of the 56 places beside its design page.

## 15. Phase 2: the fields on every screen (done, 13 Dec 2026)

**What changed.** Every native dropdown, date field and time field on the admin page and Setup is now `Select`, `DatePicker` or
`TimeSelect` from `migration/src/admin/ui/`, except the three named below. Nothing a screen saves or reads changed: the values are the
same strings (`yyyy-mm-dd`, `HH:MM`, the option's own value), and no request baseline moved.

| Screen | Fields now the shared components |
|---|---|
| `migration/src/admin/AdminToday.svelte` | The day button opens the calendar itself (`DatePicker` in its bare form); the concealed date input and its rules are gone |
| `migration/src/admin/AdminClients.svelte` | Status and industry filters (36 px), the drawer's selects |
| `migration/src/admin/ClientSessions.svelte` | Date, start time, end time (only times after the start, and "No end time"), team |
| `migration/src/admin/ContentActivities.svelte`, `AdminContent.svelte`, `QuestionEditor.svelte`, `MatrixEditor.svelte` | Session picker, the bridge's Activity, question type, the grid's selects |
| `migration/src/admin/AdminResults.svelte`, `migration/src/admin/charts/MatrixChart.svelte`, `LeaderDashboard.svelte`, `ReportingSettings.svelte` | Restart's Activity, the chart's tool, the dashboard's eleven filters, the settings |
| `migration/src/admin/AdminGuests.svelte`, `AdminPeople.svelte`, `ClientTeam.svelte`, `GiveAccess.svelte`, `AuditReview.svelte` | Status, group ("New group..." is still a row), industry; role and scope; person; access dates (with Clear); the audit's filters |
| `migration/src/setup/SessionsCard.svelte` | Six fields |

**Left native, on purpose.** The two selects in `migration/src/admin/BrandStudio.svelte` (Phase 3 rebuilds that screen), the source
client in `migration/src/admin/CopyActivitiesDialog.svelte` (Phase 5 rebuilds that dialog), and the dashboard's month field
(`type="month"`: the design shows no month picker, and the prompt names dropdowns, dates and times).

**Names.** A label beside a field names it as before (`for`). A date field is named by its label alone and described by its date, so
"Start date" still finds one field. `aria-required` is not on the date button (axe refuses it on a plain button); the form's own check
and the word in the label carry it.

**The specs.** `scripts/migration-tests/fields.ts` is new: `chooseOption`, `pickDate`, `pickTime`, `expectFieldValue`,
`expectFieldWords`, `optionWords`, `fieldValue`. Each drives the new field as a person does (open, press the row or the day) and still
drives a native one. Eighteen files in that folder and `scripts/rehearsal-tests/runbook.spec.ts` call it where they called `selectOption`, `fill`
on a date or read an `option`. No assertion was removed or weakened: each still checks the same value, words or request. Two rules were
restated for the new element, not loosened: the tab-order rule in `scripts/migration-tests/admin-content.spec.ts` reads a combobox by
its id as it reads a select, and the bridge test in `content-brand.spec.ts` reads the chosen activity's title from the field's own words.

**Failing first, said plainly.** In this phase the screens were swapped before the specs were moved, so the failing run is the old
specs against the new fields (14 of the first 112), not a new test written ahead. The fields' own rules were tested first in Phase 1.

**The full run.**

| Check | Result |
|---|---|
| `npm test` | 2,936 tests: 2,935 pass, 1 skipped, 0 fail |
| `npm run check:svelte` | 0 errors, 0 warnings |
| `npm run docs:check` | Passes |
| `npm run test:bundle` | Passes. Participant 195,220 B (unchanged, the file is byte for byte Phase 1's); admin 859,331 B of 860,000 B (5,149 B more); Setup 944,123 B (9,025 B more; Setup has no budget) |
| Styleguide, the fields' spec | 6 of 6 pass |
| `npm run test:migration`, Chromium only (the one browser on this machine) | 863 tests: 837 pass, 5 skipped, 21 fail on the first full run. Of the 21, 19 fail the same way on the Phase 1 commit, and one passes there only now and then; the one that was this phase's (the bridge test) is mended and its file passes 13 of 13 |

The 19 that fail before this phase too: eleven in `refactor-baseline.spec.ts` (the repo keeps no Linux pictures), the Results picture in
`art-of-the-possible.spec.ts`, the iPhone landscape admin in `devices.spec.ts`, two Admin Today tests in `participant.spec.ts` ("End
session" not found), `performance.spec.ts`, `results-charts-greyscale.spec.ts`, and two request counts in `sharepoint.spec.ts`. The guest
contrast check in `art-of-the-possible.spec.ts` passes one time in four on the Phase 1 commit as well. WebKit and Firefox were not run
here; the owner's machine runs them.

**Differences from the plan.**

- The dashboard's field edges moved from `--adm-line-strong` to `--adm-line`, so its native inputs match the new fields beside them.
- The admin page has 669 B of room left. Phase 3 will need the budget raised by what it measures, with the `PHASE_58` entry.
- `scripts/local-site/shoot.js` still calls `selectOption` once, inside a catch; it takes pictures and pins nothing, and is left for Phase 6.

## 16. Phase 3: the Templates tab (done, 13 Dec 2026)

**Built** (pages 87 to 91), in `migration/src/admin/AdminTemplates.svelte`, `migration/src/admin/BrandStudio.svelte` (its template mode),
`migration/src/admin/BrandPreviewPanel.svelte`, `migration/src/admin/AssetUploader.svelte`, `migration/src/admin/TemplateThumb.svelte` and
the rules in `migration/src/lib/admin/templates-list.js` (`overviewOf`, `industryPageOf`, `industryHash`, `industrySlug`).

- **Overview.** The title and the design's line, the "Available in Brand customization" panel, "Search templates" with the count
  ("43 templates across 6 industries"), and one section for each of the six industries: its name, a count, "View all" above three, "Add
  template", and its first three looks as cards (the picture band, the name, a "Hidden" chip where it applies, "Edit", the menu).
- **One industry** at `#templates/industry/<slug>`: "Back to templates", the name, its line, its own search and count, Add template, every
  card three to a row.
- **The editor**: "Edit Bold Retail" or "New template" and the design's line; the cards Template details (Name, Industry and Status as the
  shared Select), Brand styling (Assets and Appearance, the dashed "Background image (optional)" box, "Reset to standard blue" at its foot)
  and Participant preview (its line, "Device" and "Screen", the caption in three parts); the bar "Save template" and "Revert to saved", and
  for a new one "Enter a template name to continue.", "Cancel" and "Create template".
- **The fault of section 7.1, mended.** Each page of the tab is now an entry of the browser's history, and the browser's Back from a
  template with unsaved changes asks first and stays when told to.

**Tests first.** Node: six new tests of the overview, the counts, the search, an industry's page and its address, failing on the missing
functions before they were written. Browser: `scripts/migration-tests/templates.spec.ts` gained two tests and its first test the design's
words; run against the build before the change, 3 of its 5 failed; they pass now.

**Tests that changed, and why.** All for the design's words or its first-three rule (decision 6), none loosened:

- `scripts/migration-tests/templates.spec.ts`: "Add template to Consumer", "No templates yet", "Create template" for a new one, "Projects
  that already use this look keep it."; the name's line is read from the bar, where page 89 draws it.
- `scripts/migration-tests/template-sectors.spec.ts`: the overview is held to each industry's first three looks, and everything it checked
  for all 43 (every name whole, no card astray, no sideways scroll, the keyboard's order, axe) is checked on each industry's page.
- `scripts/migration-tests/template-use.spec.ts`: one press of "Create template" where it pressed "Save template" on a new one.
- `scripts/test-templates-list.js`: the name's line is "Enter a template name to continue."

**Checks.** `npm test` 2,943 tests, 2,942 pass, 1 skipped, 0 fail. `check:svelte` 0 and 0. `docs:check` passes. Browser (Chromium): the
template, brand and accessibility specs, 77 of 77. The client's Brand screen is as recorded (`scripts/brand-studio-markup.html` unchanged).

**The budget.** The admin page is 861,744 B, over the 860,000 B it had. `scripts/bundle-budget.js` raises it to 875,000 B with the
`PHASE_58` entry and its test (question 8 of section 10); the participant page is 195,220 B, unchanged.

**Differences from the design.**

- All six industries are listed, an empty one with "No templates yet" (section 9, item 5); a search leaves only the sections with a match
  and shows every match, not three.
- A hidden look's "Hidden" chip (section 9).
- The background box keeps a small picture tile at its left ("No image" until one is chosen) where the design draws an icon, so a chosen
  picture and its focal point are shown in the same place.
- A starter look whose background is drawn in code keeps its line "This look's background is drawn from its colours..." above the box.
- Only the first thing that stops a save is in the bar; any further ones (a contrast check) are listed at the card's foot.
- Contrast checks stay in the Appearance tab (section 7.1).

## 17. Phase 4: "Apply an industry template" (done, 13 Dec 2026)

**Built** (page 38) in `migration/src/admin/UseTemplateDialog.svelte`, with a side panel added to `migration/src/admin/ui/Modal.svelte`
(the `side` snippet; a dialog that passes none is drawn as before) and the rules in `migration/src/lib/admin/template-use.js`
(`APPLY_STEPS`, `stepNow`, `INDUSTRY_ICON`, `applySummary`).

- A 1,040 px dialog in two panels. Left: the mark, "Apply an industry template", the steps 1 Choose industry, 2 Choose a look, 3 Review &
  apply (the current one carries `aria-current="step"`), and "What this does" with the client's name. Under 900 px the panel is above.
- Right: "Choose an industry template for Kroger", the design's line, **Industry** as six radio cards with an icon each and a tick on the
  chosen one (it opens on the client's own; every role that may apply sees all six), **Choose a look** as picture radio cards three to a
  row, "Current" on the one the client started from, **Cancel** and **Use this template**.
- **Review & apply** (extended from the design): the look on the real welcome screen with the client's logo and words, what will change
  (colours, logo plate, background), the contrast result, the "Replace background" switch (off) where it applies, **Cancel**, **Back**
  and **Apply template**. Its heading takes the focus; Back returns it to the chosen look.
- Unchanged: applying fills the draft only; Save brand stores it, makes the background the client's own file and writes the audit line.

**Tests first.** Node: four tests of the steps, the six icons and the review's summary, failing on the missing exports. Browser:
`scripts/migration-tests/template-use.spec.ts` and the dialog tests of `template-sectors.spec.ts` rewritten for the steps; on the build
before the change 6 of the 10 failed; all 10 pass now.

**Tests that changed, and why** (the design's controls and words, decision 6; none loosened):

- `template-use.spec.ts`: an industry is a radio (checked, not pressed); "Use this template" then "Apply template" where it pressed "Use
  this look"; the preview, the checks and Replace background are read on the review; "No templates yet for Consumer...".
- `template-sectors.spec.ts`: the eight looks are one radio group, so the keyboard's order is checked with Tab into the group and the
  arrows through it; the reach of the buttons, no sideways scroll and axe are checked on both screens of the dialog.
- `scripts/test-foundation.js`: its count of screens that focus a heading through the shared helper goes from 23 to 24 (the review).

**Checks.** `npm test` 2,947 tests, 0 fail. Browser (Chromium): template, brand, role and accessibility specs, 67 of 67. Admin page
864,231 B of 875,000 B; participant 195,220 B.

**Differences from the design.** The close button at the top right is not built (Cancel and Escape close it, as every dialog of the page).
The step list marks step 2 once a look is chosen, where the page marks step 1 with both drawn. A look's card has no strip of tones here.

## 18. Phase 5: Copy activities (done, 13 Dec 2026)

**Built** (page 39; decisions 2 and 3) in `migration/src/admin/CopyActivitiesDialog.svelte`, with every rule, the plan, the write and the
words in a new module, `migration/src/lib/admin/copy-into.js`, which is handed the data layer as
`migration/src/lib/admin/session-activities.js` is. The data layer gained no call: `copyActivities` (Setup, Go live and a new session's
copy use it) is as it was, and the new copy is built from the calls the data layer already had.

- **The button** "Copy from another client..." is at the right of the Activities foot in every view; while a session is chosen "Save to
  client template" is to its left. It is disabled for an archived client, with the reason as its title.
- **The dialog**, 1,000 px, "Copy activities from another client", in three steps drawn across its top (the current one carries
  `aria-current="step"`), with a line saying where the copy goes: "Copying into the 12 Dec 2026 session." or "Copying into the client
  template."
  1. **Choose source & activities**: "Copy from client" (the shared Select with the client icon; it takes the focus), a line saying whose
     activities these are ("the activities of Kroger's latest session, 18 Sep 2026", or the client template's when the source has no
     session), "Select activities to copy" with "5 of 5 selected" (all ticked on opening, as drawn), "Search activities...", **Select all**,
     and a row for each activity with its questions and options and the chip "Already in Domino's" where the target has one of that name.
     At the right, **Copy summary**: activities, questions and options, and, where any will be updated, the note "Activities already in
     Domino's" with the design's sentence and "View details".
  2. **Review**: what is **Added** (last, switched off) and what is **Updated** ("5 questions · 20 options replace 4 questions · 16
     options"), with the line that an update keeps the activity's place, name and live switch and cannot be undone. Its heading takes the
     focus. **Cancel**, **Back**, **Copy 3 activities**.
  3. **Copy**: the progress bar and **Stop**, then the outcome: "Added 2 and updated 3 activities in the 12 Dec 2026 session.", with what
     failed or was not tried, and **Run it again** for what is missing.
- **The source** is the other client's latest session (latest date and start time, any stage), without its confidence check; a client with
  no session offers its client template. Read in two batches; what the target holds is read only for activities it has by name.
- **An update** keeps the activity's id, place, name and live switch. Its new options, then its new questions, are written first, then its
  own row with the new list of questions, then what it had is removed. A failure before its own row puts back or removes what was
  written, so it is as it was. Its description follows the source's.
- **Refused in words**, in the dialog and again by the write: a live session ("A live session cannot receive a copy. Choose another
  session, or the client template."), a session that has ended, a session that has started (see the differences below), an archived
  client, and a role that cannot edit the client's activities (`can()` with `content.edit`; the data layer's guard refuses each row too).
- **Audit**: one line for each copy, action `content` (a new word of the audit list's text column, in the schema's words and in the audit
  review; no new column, schema version 11 stays): the target client and session, and "Copied activities from Kroger: 2 added, 3 updated,
  0 failed, 0 not tried."

**Tests first.** Node: `scripts/test-copy-into.js`, 17 tests (which activities a source offers, the plan, every refusal, add and update on
the mocked SharePoint with the request counts, a second run, an update failing half way, an update over rows copied before, Stop and two
failures in a row, the client template as a target, the audit line), written before the module and failing on its absence. Browser: the
copy journeys were rewritten with the dialog and were not run against the build before it.

**Tests that changed, and why** (decisions 2 and 3 alone; the writes, their order, the failure rule and "Run it again" are held as before):

- `scripts/migration-tests/admin-content.spec.ts`: the copy journey goes through the three steps, and its second half now checks that a
  second copy **updates** the two activities (same ids, its live switch and place kept, the source's words back) where it checked they
  were skipped; the failure journey reads the new words; a new journey copies into a session, reads the audit line and checks a started
  session is refused.
- `scripts/migration-tests/admin-content-sharepoint.spec.ts`: choosing a source is two batches where it was one (the source's sessions are
  read to find its latest); the writes of a copy and of a second run are counted as before (32 and 26).
- `scripts/test-foundation.js`: the count of screens that focus a heading through the shared helper goes from 24 to 25 (the Review step).
- `scripts/test-schema.js` and `scripts/test-access.js`: the audit list's new word, recorded as `template` was in Prompt 54.
- No request baseline was re-recorded. The data layer's own copy tests (`scripts/test-admin-content.js`,
  `scripts/test-session-activities.js`) are unchanged, because `copyActivities` is unchanged.

**Checks.** `npm test` 2,965 tests, 0 fail. Browser (Chromium): the two Content specs, 23 of 23. Admin page 869,346 B of 875,000 B;
participant 195,220 B.

**Differences from the design, and one thing for the owner.**

- The title is "Copy activities from another client" (the page's "Copy brand..." is a slip, section 9), and the lead says "from another
  client".
- The summary's three counts have no icons (the admin's icon set has one meaning for each icon and none for a question or an option), and
  the dialog has no close button at its top right (Cancel and Escape close it, as every dialog of the page).
- A line under the steps says where the copy goes; the design does not draw it, and decision 2 makes it matter.
- **A session that has started but is not the live one** (another session took its place) is refused like a live one, because an update
  would replace questions that already have answers. The owner's decision named live and ended sessions; the owner confirmed on 14 Dec 2026
  that a started session is refused too.
- An activity copied here before and renamed since is left alone and shown as "Copied before, renamed since": the match is by name
  (decision 3), and its old rows share their ids with the new copy.
- The Activities page's own "Copy the client template" and the Brand screen's "Copy brand from another client" are untouched.

## 19. Phase 6: the sweep, the documents and the pictures (done, 13 Dec 2026)

**The guard.** `scripts/test-field-rules.js` now reads every screen under `migration/src/admin` and `migration/src/setup` and fails on the
browser's own list, date or time field, so the three shared fields stay the only ones (rule 1 of the Prompt 58 rules in
[RULES.md](RULES.md)).

**The documents.** `README.md`, [DECISIONS.md](DECISIONS.md) ("The second 11 Dec design set (Prompt 58)"), [RULES.md](RULES.md) ("Rules
from Prompt 58"), [DATA-FLOW.md](DATA-FLOW.md) ("Copy activities from another client (Prompt 58)") and `QA-TESTING.md` (open item 38,
items 513 to 520: what only a real site can show) say what the code does now.

**The pictures.** `docs/design/REFACTOR-58-compare/` holds the design page beside the build for pages 19, 38, 39, 88, 89, 90 and 91, and
the build alone for the three fields open and the two Review steps (`apply-review.jpg`, `copy-review.jpg`, `field-select-open.jpg`,
`field-date-open.jpg`, `field-time-open.jpg`). They were taken at 1360 px from the local server's seed data, so the clients and counts
differ from the design's.

**The full browser run (Chromium, 866 journeys, 46 minutes): 838 passed, 5 skipped, 23 failed.**

- Two were this prompt's and are repaired: Copy activities' totals were a list carrying a status role, which axe refuses (the role is on a
  wrapper now); and Activities scrolled sideways at 390 px once its foot held two buttons (the foot wraps).
- One timed out once and passed alone (`devices`, iPhone portrait).
- Nineteen fail the same way on the commit of Phase 1, before any screen changed: eleven of `refactor-baseline` (this computer has no
  recorded pictures for Linux), the Results picture of `art-of-the-possible`, `devices` iPhone landscape, two Admin Today journeys of
  `participant.spec`, `performance`, `results-charts-greyscale`, and two request counts of `sharepoint.spec`.
- One is not explained: the guest's axe check of `art-of-the-possible` finds a contrast fault on the matrix view of the participant page,
  twice. This prompt changed no byte of that page (195,220 B before and after), and it was not run against the older build.

**The numbers at the end.** Participant 195,220 B (unchanged). Admin 854,126 B before the prompt, 869,364 B after it, of 875,000 B.
`npm test` 2,967 tests, 0 fail, 1 skipped. The recount (`npm run oracle -- --seeds 500`): 0 differences. The console is clean on all
three pages (`npm run console:errors`). After the two repairs, the two Content specs and the accessibility spec: 38 of 38.

**Not checked here.** The browser journeys of Copy activities were rewritten with the screen and were not shown failing against the old
one (the plain tests of `scripts/test-copy-into.js` were). The change to `scripts/local-site/shoot.js` (Today's Client field is the
page's own now) was not run. Firefox and WebKit were not run. A real site, iPad and projector: `QA-TESTING.md`, items 513 to 520.

