# Prompt 56: the 11 Dec 2026 Figma update and the Setup page

Branch `claude/focused-mendel-l16min`, from `main` at the merge of Prompts 52, 54 and 55. The prompt names `pms-56-figma-dec11`; a cloud session
may push only its own branch, and the owner said that is fine. Nothing is pushed to `main`, and no pull request is opened here.

This file is the plan (Phase 0). No code has changed: the only commits so far are the design file and this document. The record of each phase
is added below as it is built, after the owner says to go on.

## 1. The source and how it was read

- `docs/design/PMS-Admin-v3-designs.pdf` is a byte copy of the owner's "PMS Admin - Updated designs_Dec_11.pdf" (83 pages). The older set stays as
  `docs/design/PMS-Admin-v2-designs.pdf` (44 pages, Prompt 52).
- Every page was rendered with `pdftoppm -r 100` and looked at. The PDF's text is Type 3 glyphs with no readable font names and no text layer,
  so **every word below was read from the pictures and every size and colour was measured from pixels**. A word read wrongly is possible; each
  phase renders its pages again before it is built.
- Every page of the new set was compared, pixel by pixel, with every page of the v2 set, to prove which "compare only" pages are unchanged and
  where a changed page differs.

## 2. Page map (verified; where it differs from the prompt's map it says so)

Pages 1, 2, 12, 17, 21, 33, 38, 46, 58 and 63 are the title strips between groups.

| PDF pages | Screen | What changed since the v2 set |
|---|---|---|
| 3, 5 to 11 | Today | Nothing but the bar, which now draws a **Templates** tab between Results and People (built in Prompt 54) |
| 4 | **The profile dropdown** | New |
| 13 to 16 | Clients, Add and Edit client | Nothing but the bar |
| 18 | **Sessions & team: the table** | The last column's head reads ACTIONS (was ACTIVITIES); each row holds "View activities →" and an outlined **Edit** side by side |
| 19, 20 | Add session, Add team member | **Pixel-identical to v2 pages 18 and 19** apart from the bar: both panels were built from these frames in Prompt 52 |
| 22 to 32 | Activities | The "Edit client details" button is gone from the workspace head (pages 22 to 24, 27 to 30, 32). The code already has none there (the owner's decision in `docs/REFACTOR-52.md`) |
| 34 to 37 | **Brand customization** | The three buttons moved into the section head, with one line under them; 34 is the empty state |
| 39 to 45 | Guests & QR | Nothing but the bar |
| 47 to 49 | **Results > Sessions** | New: the head, the strip, the session picker, the selected session, Charts, People |
| 50 | **Restart a guest** (dialog) | The prompt's map calls 50 to 52 "remove-guest and delete-results": 50 is Restart |
| 51 | **Remove a visit** (dialog) | |
| 52 | **Delete a session** (dialog), and the Danger card behind it | |
| 53 | **Preparing the leader report** (a banner with a progress bar, not a dialog) | |
| 54 | **Download session results** (dialog) | |
| 55 | **Live display** (the room's screen) | New look |
| 56 | A session nobody has joined | |
| 57 | No sessions yet | |
| 59, 60 | **Results > Dashboard** (filters folded; filters open) | New look |
| 61 | **Reporting settings** (dialog) | Today it takes the dashboard's place; the design draws a dialog |
| 62 | The dashboard's foot: "How the key figures are calculated" | New |
| 64 | **People**: the list at full width | New |
| 65, 67, 76 to 80 | A person **beside the list** (1,360 px wide) | |
| 66 | The same with a third column, "Waiting for site access" | |
| 68 | No people match | |
| 69, 70, 71 | Nobody added yet, loading, could not load | |
| 72 | Add user (dialog) | |
| 73, 74 | Give access (dialog; 74 with a refusal) | |
| 75 | History of changes (dialog) | Today it takes People's place; the design draws a dialog |
| 81, 82 | An Admin's view (Add user and Give access only; no site-access section) | |
| 83 | A person as **a page of its own** (1,024 px wide) | |

**The person's layout (the prompt asked to check).** The design draws both: beside the list at 1,360 px (pages 65 to 82) and a page of its own
at 1,024 px (page 83). That is the rule the code already has (beside the list from 1,100 px, alone below it; the waiting column from 1,600 px),
so the layout rule stays, and the owner's earlier decision "a person: a page of its own" holds at the widths where the design draws it.

## 3. Tokens (sampled from the new set, against `migration/src/styles/admin/tokens.css`)

| What | Sampled | Token today | Decision |
|---|---|---|---|
| The bar | #12251e | `--adm-bar` #12251e | Same |
| The bar's active pill, its words | #2b4739, #e4fbcf | `--adm-bar-pill`, `--adm-bar-text-active` | Same |
| The page ground | #f4f6f4 | `--adm-surface-2` | Same |
| A card | #ffffff, 1 px #dee6e0, radius 12 | `--adm-surface`, `--adm-line`, `--adm-radius` | Same |
| Primary | #12613f | `--adm-primary` | Same |
| Primary wash (selected chip, Active pill, green notice) | #e2f1e8 to #e4f2e9 | `--adm-primary-wash` #e4f2e9 | Same within the PDF's rendering (2 of 255); no change |
| Danger, its wash | #a32930, #fbeaec | `--adm-danger`, `--adm-danger-wash` | Same |
| The outlined-danger edge | #e4b8bc | `--adm-danger-line` #e2b8ba | Same within rendering; no change |
| A neutral chip ("Turned off") | #f1f4f2, words #5c6b63 | `--adm-chip` #eef1ef | Same within rendering; no change |
| The amber notice | #fff2d9, words #745414 | `--adm-warn-wash` #fff5dc, `--adm-warn-ink` #754b12 | Same within rendering; no change |
| A switch that is off | #87998f | `--adm-line-strong` #8a9a93 | Same within rendering; no change |
| Controls | 36 px high, radius 8 | `--adm-control-h`, `--adm-radius-sm` | Same |
| A dialog | 520 px, radius 12, the dialog shadow | the dialog width, `--adm-radius`, `--adm-shadow-dialog` | Same |
| The Live display's eyebrow and "Live" words | #a9e36a on #12251e | none | **New token** (the wall's accent words, 9.6:1 on the bar colour) |
| The Charts and People panels in Results | a warm ground, about #f1ede6 | none | **New token** (decoration only: no words are drawn in it) |
| The lighter bar ("Before", the earlier quarters) | #8eae9c | none | A chart colour: see the gap list, section 5.6 (rule 8) |
| The profile card's role line | #245940 | `--adm-primary` #12613f | Text in the primary; no new token |

So no existing token changes its value. Two are added, in the token file only, in the phase that first draws them (Phase 5).

**Contrast (decision 1), the cases found so far.** Each is confirmed with axe when it is built:
1. The off switch's track (#87998f) is decoration; its label carries the words. No change.
2. The "Low sample" tag and the grey "Turned off" pill: #5c6b63 on #f1f4f2 measures 5.0:1. Passes.
3. The trend chart's light bars (#8eae9c) are 2.4:1 on white: decoration only; every bar's value is written in ink beside it, as today.
4. The Live display's footer line is drawn in a muted grey on white at about 4.3:1: the nearest passing shade (`--adm-ink-2`) is used.

## 4. Decisions already taken (from the prompt, not re-asked)

D7 stands (36 px controls and 12 to 14 px text on the admin page; the participant page keeps its floors). End time stays in Add and Edit
session. Setup has no frames and is "extended from design". The role matrix, counting rules, names rule, schema version 11 and every rule of
CLAUDE.md are unchanged. Template artwork is Prompt 57's and is not touched.

One consequence of D7 to note: `migration/src/styles/admin/look-surfaces.css` still holds People's and Results' buttons at 44 px, left from
before Prompt 52. Under decision 1 they become 36 px in Phases 4 and 5.

## 5. The gap list

The rule for each gap: draw what exists; do not invent a feature; where the design draws something that needs data or a rule the code lacks,
it is not built and is an open question (section 9, by its Q number). "Kept" means the code does it, the design does not draw it, and it stays.

### 5.1 The bar and the profile dropdown (page 4; Phase 1)

| Design | Code today (`migration/src/admin/IdentityChip.svelte`) | Decision |
|---|---|---|
| Chip: initials, "Super admin · All clients", a chevron that turns when open | The same parts, plus "+1" for more roles and "Ends 12 Dec" when a role ends | Restyle. "+1" and the end date are **kept** |
| Card eyebrow YOUR ACCESS | A heading "Your access" | Design wins (the heading stays a heading, drawn as the eyebrow) |
| A large avatar, the name, the role line in green | Name and the role's summary line | Build: the avatar is the chip's initials, larger |
| Role assignments: Role, Covers, **Expires** | Role, Covers, **Until** | Word change |
| "What you can do", the summary "Full access, including managing access and settings, and deleting results.", a check list | The summary of `ROLE_SUMMARY` ("Everything, including access, settings and deleting results") and up to four lines | Word change for the Super admin's summary; the other roles' summaries are not drawn and stay. The check marks are a mark and the words |
| Primary, full width: **Copy role details** | **Copy my details**, which copies "name, email" | Word change. What it copies: **Q1** |
| "Need a different role? Ask a Super admin." | The same | Same |
| "Covers: All clients" | A client's role reads "1 client" (the page passes no client names to the chip) | Kept as is: naming the client would need the clients read on every screen |

`RoleSwitch.svelte` is People's on/off switch for a role, not a way to change role in the chip; the chip has no role switch and none is added.

### 5.2 Sessions & team (pages 18 to 20; Phase 2)

| Design | Code today | Decision |
|---|---|---|
| One last column, ACTIONS: "View activities →" and an outlined text button "Edit" | Two columns: a visible "Activities" with the link, and one whose head is read aloud as "Actions" with an outlined "Edit" and a pencil | Build: one column headed Actions, both controls in it, Edit without the pencil. Edit session's rules (Prompt 49) unchanged |
| Add session (19) | Built from this frame in Prompt 52, plus End time and a read-only Period | No difference found. End time is **kept beyond the design** (decision 2) |
| Add team member (20) | Built from this frame in Prompt 52 | No difference found |
| The red star of a required field | Styled in the team and client panels only; the session panel's stars are unstyled | Fix: one shared rule |

So Phase 2 is small: the column, the star, and a pixel walk of both panels against pages 19 and 20.

### 5.3 Activities, Clients, Today, Guests & QR (compare only)

No real difference was found beyond the Templates tab, which exists. The Phase 7 walk puts each page beside the build again.

### 5.4 Brand customization (pages 34 to 37; Phase 3)

| Design | Code today (`migration/src/admin/BrandStudio.svelte`) | Decision |
|---|---|---|
| Three outlined buttons in the section head, right: Reset to standard blue, Copy brand from another client, Use industry template | At the foot of the editor card, in the order Reset, template, copy | Move and reorder |
| No "..." on the buttons | "Use an industry template...", "Copy brand from another client..." | Design wins: "Use industry template", "Copy brand from another client". "Change template..." (not drawn) is **kept**, as "Change template" to match |
| Under them, right-aligned: "Standard blue is #045BCC. Resetting changes colors and the logo plate, not images." | "...changes the colours and the logo plate, not the pictures." | Word change (the design's spelling) |
| Empty state (34): Reset drawn but disabled; the line reads "Copy an existing brand instead of uploading assets one at a time." | Reset is absent when the brand is standard; another line | Build as drawn: Reset disabled with its reason for a screen reader |
| Not drawn: the "Started from: ..." note | Shown under the buttons (Prompt 54) | **Kept beyond the design**, under the line, right-aligned |
| Not drawn: a Producer's view | The two copy buttons work, the rest is read only, no Reset | Kept |
| The bottom bar, the tabs, the preview, "Read-only" | As drawn | Compare in the walk |

The golden markup `scripts/brand-studio-markup.html` and the words in `scripts/test-brand-view.js` and `scripts/test-template-use.js` change with
this, each amended in the same commit as the failing test that asks for the new place and words.

### 5.5 People (pages 64 to 83; Phase 4)

| Design | Code today | Decision |
|---|---|---|
| Head: eyebrow ACCESS MANAGEMENT, "People", "Manage who can use PMS Admin and what they can do." | A head of its own, a longer line | Build on `PageHead`; word change. "PMS Admin" comes from `APP_SHORT_NAME` |
| Buttons: Check site access, History of changes, Add user, primary Give access; an Admin sees the last two | The same buttons by the same rules (an Admin without the extra sees none) | Restyle; the rules stay |
| Filters in one card: Search ("Name or email"), Client, Session ("Select a client first"), Status | The same four ("Search people", "Choose a client first") | Word change |
| Role chips; the chosen one is a green wash with a green edge | The chosen one is filled with ink | Restyle; `aria-pressed` stays |
| "Showing 1 to 5 of 12 people" and a "Clear filters" link | The count line; no Clear filters | Build: Clear filters resets the four filters and the chip (no new rule) |
| A list with heads Person, Roles and scope, Action; a row has the name, a pill, the email, the roles as words, "Open" | A list of cards with the same facts | Build as the drawn rows at full width, the drawn cards when a person is open beside it ("Opened" on the chosen row) |
| A numbered pager: ‹ 1 2 3 › and "Page 1 of 3" | The shared `Pager`: Previous, "Page X of Y", Next | Build as a numbered face of the shared `Pager`, used by People only; five a page stays |
| Nobody yet: "No one has been added yet", a line, a primary "Add user" | One line | Build (the button only for a person who may add) |
| Loading: "Loading people..." and "Getting people, role assignments, clients and sessions.", a skeleton | `AsyncPanel`, "Loading people..." | Build inside `AsyncPanel` |
| Could not load: "Could not load people", a line, "Try again" | "Could not load the people." and Try again | Word change |
| A person: breadcrumb, "‹ Back", name, pill, Turn access off (outlined red) or on (primary), email | The same ("← Back to people") | Restyle; word change |
| SharePoint site access: "Not checked yet..." and "Check site access"; "Needs attention", what is missing, "Automatic sync is off. Add this person in SharePoint, then re-check.", "Copy email and open group", "Re-check"; "Synced" | `SiteAccessHandoff`: "Check and fix", "Open site groups: {group}", copy the email | Restyle with the design's words where the same action exists; one button doing two things ("Copy email and open group"): **Q2** |
| "Email them about this. Optional. Preview the message after saving a change."; after a change a green box with To, Subject, the message and **Send email** | The box, then a draft with "Open email draft" (the person's own mail program) and "Copy message". The app sends no mail | Restyle. "Send email" is **not built as sending**: **Q3** |
| Roles for all clients: switches Super admin, Admin, and a third switch "Admin can add people" | Two switches and a checkbox "Also allowed to add people" | Restyle the checkbox as the drawn switch; the rule (only when Admin is on) stays. The roles' lines change to the design's words |
| "This is you: you cannot change your own roles or turn off your own access." / "Your own roles are read-only." | The same rule, other words | Word change |
| An Admin: "Only a Super admin can give or remove roles for all clients."; no site-access section | The same rules | Word change |
| Access to clients and sessions: rows with "− Remove" (outlined red), a Designer's "May also edit activities" | Rows with an icon button Remove and the same checkbox | Restyle |
| History of changes on the person: a count and the latest date, Show / Hide | `Fold` "History of changes" | Restyle; the summary line is built from the entries already read |
| Add user (72): a dialog, a search of the firm directory, a result card "Selected", a green note | A native dialog with the same steps | Rebuild on the shared `Modal`; word change |
| Give access (73, 74): Person; Role as three segments (Producer, Designer, Leadership) with a line each; "Applies to" as segments (Client, One session, All clients); **Start date** and End date (optional); Client and Session; "May also edit activities" | A native dialog: Role (a select), "Where", Client, Session, First day and Last day (for all clients over a period), "Access ends on (optional)" | Rebuild on `Modal` with segments. The roles offered and every guard stay. **Start date exists in the code only for Leadership over a period**: it is drawn there and nowhere else: **Q4** |
| History of changes (75): a dialog with Date and time, Changed by, Person, Change; "Done" | A view that takes People's place, with a filter fold, groups and a pager | Build as the drawn dialog; the filters and the pager are **kept** inside it |
| Turn off (dialog): what happens, the sync line, "Roles are kept..." | A confirmation with other words | Build on `ConfirmDialog`; the sync line only when sync is on, as the code knows it |
| Remove a role (dialog): what is lost, a grey box naming the role, "Other roles won't change..." | A confirmation with other words | Build on `ConfirmDialog` |
| Waiting for site access (66): "2 waiting", "Checked just now", rows "Missing: PMS Designers" | `SiteAccessDrift`: three lists | Restyle. All three lists are **kept** (the design draws the first) |

Tests this moves: the words pinned in `scripts/test-site-access-words.js`, `scripts/test-users.js` and the specs `users.spec.ts`,
`people-wide.spec.ts`, `access-email.spec.ts`; and `scripts/test-foundation.js`, which counts the screens that focus their heading (25).

### 5.6 Results > Sessions and the Live display (pages 47 to 57; Phase 5)

| Design | Code today | Decision |
|---|---|---|
| Head: eyebrow SESSION REPORTING, "Results", a line; top right Refresh with "Updated 9:43 AM CT" under it | `PageHead` without an eyebrow; Refresh and the time in a row under the head; the line ends "; the live session refreshes every 15 seconds." | Restyle. The line becomes the design's; the 15 seconds moves to the green notice the design draws in the session card |
| A row: Dashboard / Sessions on the left; Hide names and a primary **Download** on the right | The switch and Hide names; **no Download in the head** | Build: Download opens the dialog of page 54 for the chosen session; off with no session |
| The strip: "Guests 9", "Finished every activity 78% / 7 of 9 guests", "Confidence shift **+12.5 pts** / 8 guests answered both" | The same three figures, labels in lower case; the shift is written as a percent of the scale ("+12%") | Restyle and the labels' case. **The shift's unit is a number format the code fixes** (`lib/results/confidence-shift.js`): not changed: **Q5** |
| The session picker: cards with client, status, title, "8 Dec 2026 · 61 answers", "1–5 of 8 sessions", ‹ › | The same list, five a page | Restyle |
| The session card: eyebrow SELECTED SESSION, client, title and day, a status pill, "Live display ↗" | The same parts | Restyle |
| At a glance: Joined, Answered, Total answers, Finished every activity | The glance items | Restyle |
| Charts, folded: "One card per question, grouped by activity."; a card has a takeaway, the question, "8 answered", Chart / Numbers, Show answer | The same cards and switches | Restyle the frame. **Bars are drawn in the admin's green; the charts' colours are fixed in `migration/src/styles/results-tokens.css` (a blue ramp) and shared with the exports**: not changed: **Q6** |
| Confidence check: "Low sample (n = 8)", "Moved to confident 2 of 8 / 25% of guests who answered both", Before and After bars | `ConfidenceShift.svelte`, the same figures | Restyle |
| People as rows under heads: Guest, Answers ("8 of 8"), Joined / method, **Visit history** ("Resumed 9:36 AM", "Restarted 9:38 AM"), Status, Actions | One line a guest: "8 of 8 questions answered · joined 9:30 AM via QR code · resumed 2× · restarted 9:38 AM" | Build the drawn rows from the same facts. The code holds **how many times** a guest resumed, not when: the cell reads "Resumed 2×": **Q7** |
| "One answer could not be read", a line, in amber | The same notice, other words | Restyle; the code's words are kept where they say more (which list to correct) |
| Restart (50): a dialog; "Very beginning" or "Start of an activity" with an Activity select; "Restart guest" | A form that opens under the row; a radio for the beginning and one for each activity | Build as the drawn dialog on `Modal`; the rule and what is removed are unchanged. `results-restart-inline.spec.ts` is rewritten for the dialog, with the reason |
| Remove a visit (51): a dialog, red "Remove visit" | The browser's own confirm | Build on `ConfirmDialog` |
| Delete a session (52): eyebrow DANGER, "Delete Regional briefing?", a red box listing what goes, "Save results first" with Download, red "Delete session"; the Danger card's "Delete session..." | `ConfirmDialog` "Delete this session's data permanently?", "Delete permanently"; a Danger foot | Word change; the counts in the box are the ones the code already shows. `scripts/test-session-delete.js` pins the words and changes with them |
| Preparing (53): a green banner, "Rendering question charts and counting rules.", a progress bar, Cancel | "Preparing page N of M" and Cancel, inside the Downloads box | Build the banner; the bar is N of M |
| Download session results (54): For leaders, For the room, Data; five files; "5 files available"; Close; primary **Download all** | An always-open Downloads box in the session card with the same five files, and a Dark / Light choice for the packs | Build the dialog from `ReportExports.svelte`. Dark / Light is **kept**. **Download all is new behaviour**: **Q8** |
| Live display (55): eyebrow "DELOITTE. / LIVE DISPLAY", the session, "● Live", a band with the three figures, one question a screen, "Question 1 of 8 · Names are never shown on the room display.", "Updated 9:43 AM CT" | A facilitator's page (steps, a "Names shown" switch) and a wall page: a full-screen stage with Previous, Next and Auto-advance | Restyle **the wall** to the drawn look. The facilitator's page, its switch and the stage's controls are not drawn and are **kept**. Names stay off the wall (rule 7), and a spec holds that |
| Nobody joined (56); no sessions (57) | The same states, other words | Word change |

Not drawn and kept: the "Hide names" rule on every surface, the request budget of the Live display, the By-client rows' downloads.

### 5.7 Results > Dashboard (pages 59 to 62; Phase 5)

| Design | Code today (`migration/src/admin/LeaderDashboard.svelte`) | Decision |
|---|---|---|
| Head: "Leadership dashboard", "Based on summaries from ended sessions. Saved views last only while this page is open." | The same head, another line | Word change |
| Save this view, Reset, Reporting settings (Super admin), primary **Export report (CSV)** | The same; "Export report" | Word change |
| A filters row: a "Filters" button, the choices as a line ("FY 2027 · Q2 \| All clients \| Compare: all clients \| Minimum sample: 10"), a "Names hidden" chip | A fold holding the filters | Build the row from the filters' state |
| The panel: Period (a select), Fiscal year, Compare with, Clients, Industry, Region, Facilitator, Activity type, Guest group, Minimum sample, **Privacy** (Hide names), and a primary **Apply filters** | Period as chips; the same filters, the last four under "More filters"; **each choice applies at once** | Build the drawn panel. Whether choices wait for Apply: **Q9** |
| An amber notice: "2 ended sessions are missing summaries" and "Rebuild summaries" | The same notice and button, other words; the browser's own confirm | Word change; the question moves to `ConfirmDialog` |
| A green wash: eyebrow "Q2 SNAPSHOT" and a sentence | A headline sentence made by `lib/results/dashboard-model.js` and pinned word for word by `scripts/test-leader-dashboard.js` | Draw the code's sentence in the wash under the period's eyebrow. The sentence itself is not changed: **Q10** |
| Six figures with an info mark: Sessions, Guests, Completion, Confidence index, Confidence shift ("+12.5 pts"), Moved to confident | Six tiles with `MetricInfo` (a 44 px mark) | Restyle; the mark becomes 36 px (decision 1). The shift's unit: Q5 |
| Confidence index and shift by client; Trend by quarter; By client; Priority index; Confidence before and after; Art of the Possible; Survey feedback themes | The same seven cards | Restyle. Colours: Q6 |
| "Comments: Survey responses · names hidden" and "View more comments" | A list of comments in the themes card, named as Hide names says | Build as its own card from the same list; "View more" shows the rest of what was read |
| "How the key figures are calculated", six tiles with a worked example each | The words behind each info mark | Build the card from those words. **The worked examples would be new text and arithmetic**: **Q11** |
| Reporting settings (61): a dialog; "Fiscal-year start month"; "Minimum sample" as a select "10 guests" | A view in the dashboard's place; "Fiscal year starts in"; a number field; the browser's own confirm | Build on `Modal`; word change. The minimum stays a number field (any whole number is allowed today; a select would need a list of allowed values) |

Every figure still comes from `lib/results/results-chart-model.js` and `lib/results/dashboard-model.js`. The oracle, `npm run test:report`,
`npm run test:charts` and `npm run look:exports` run unchanged.

### 5.8 Setup (no frames; Phase 6; every screen below is "extended from design")

The screens: the bar; the rail (Overview; Set up: This copy, Lists, Admins, Sample clients, Starter templates, Self-test, Move content; Manage:
Sessions, Clients, Cleanup, Backup, PIN list, Activity); and the cards Overview (with "Lock this page"), This copy of the app, Lists (the plan,
Create, Check Lists, Mark the site as ready), Admins (with People and access, and Site groups and permissions), Sample clients, Starter templates,
SharePoint self-test, Where the lists are, Moving content made on another copy, Sessions (with the live session and guest codes), Sessions' own
activities, Clients, Cleanup, Backup, PIN list, Activity; the running bar; and the "Deletes data for good" areas.

| Setup today | Phase 6 |
|---|---|
| Loads the admin's base sheets but **not** `migration/src/styles/admin/look.css`; `scripts/test-admin-look.js` asserts that it does not | Setup loads the look. That assertion guarded the earlier choice that Setup keeps its own look, which this prompt reverses; it is changed to assert the opposite, and said so in the commit |
| Buttons 44 px with a 10 px radius; text 16 px; faded disabled buttons | The admin's buttons (36 px, primary, outlined, outlined danger), type and disabled look |
| A bar of its own in `migration/src/setup.css` | The admin's bar classes; the links Admin and Participant stay |
| The rail: links with a dot and a word | The workspace's sidebar look (a wash on the current item); dots, words and `aria-current` unchanged |
| Fields sized by Setup's own rules | The admin's field classes |
| Status lines in plain coloured words; one reads the legacy `--danger`, which is not an admin colour | Notices with the design's washes (info, success, warning, error), each with a mark and the words |
| Tables with a legacy line colour | The sessions table's look (a head band, 11 px heads) |
| Seven uses of the browser's own confirm | `ConfirmDialog`, saying what will happen |
| Deletes: the typed-phrase steps drawn in place, inside "Deletes data for good" (Prompt 50) | **Kept in place**, restyled: the steps and their words are pinned by Setup's specs and are the safety pattern itself |
| The rail has no entry for "Sessions' own activities" | Not changed (a look change only): **Q12** |

New checks, written first: no hard-coded colour and no legacy colour variable in `migration/src/setup/` or `migration/src/setup.css` (the
palette test reads only two of Setup's files today); every Setup button is 36 px high; axe on Setup, as now.

## 6. Words that change

The design wins where it draws different words; each change is in the tables above and is listed again, old beside new, in the phase's record
when it is made. Words the design does not draw stay as they are. Where a word is pinned by a test, the test's new expectation is written first
and shown failing.

## 7. Phases, and the tests written first

| Phase | Work | Failing first |
|---|---|---|
| 1 | The chip and its card | The card's parts for each role, "Expires", the copy button's words, Escape and focus return, axe |
| 2 | The Actions column; the star | One column headed Actions holding both controls, for each role; Edit session's and the team's tests stay green |
| 3 | Brand's head | The three buttons' order, place and words; Reset disabled on a standard brand; a Producer's states; the line; the golden markup recorded again, and said so |
| 4 | People | Each state; a Super admin's and an Admin's buttons; the rows; Clear filters; the numbered pager; each dialog's fields and refusals; a person's actions; axe |
| 5 | Results, the dashboard, the Live display | The head and Download; the dialogs (restart, remove, delete, download); the People rows; no names on the wall; Hide names everywhere; the dashboard's row, panel and dialogs; the oracle and the report tests unchanged |
| 6 | Setup | Tokens only; button sizes; the confirm dialogs; Setup's specs stay green |
| 7 | The walk (a folder REFACTOR-56-compare under `docs/design/`), every gate, the documents, the final report | |

Request baselines are not re-recorded: no phase adds or removes a read. If one moves, it stops the phase and is reported.

## 8. Bundle (estimate; measured at each phase)

The admin page stands at 834,915 B of its 840,000 B budget: 5,085 B of room. Phases 1 to 3 move markup and are about level. Phase 4 (three
dialogs onto the shared modal, the rows, the pager's face) and Phase 5 (the download dialog, the wall's look, the dashboard's panel and card) add
markup and scoped styles: an estimated 6,000 to 10,000 B gzip together, partly paid back by the native dialogs and inline forms that go. So the
budget will most likely need to rise, by a measured amount, with a `PHASE_56` entry in `scripts/bundle-budget.js`: asked as **Q13** before it
is done. The participant page must not change by a byte from this work, apart from Tailwind's reading of new files, which is watched at every
phase. Setup has no budget; loading the admin's look adds to it, and the number is recorded.

## 9. Open questions for the owner

Each has what will be done if there is no answer.

- **Q1. "Copy role details".** Today the button copies "name, email". Under its new name it would copy the name, the email and each role line as
  the card shows them (nothing that is not on the screen). Without an answer: that.
- **Q2. "Copy email and open group".** Today copying the email and opening the site group are two controls. Without an answer: one button that
  does both, as drawn.
- **Q3. "Send email".** The app sends no mail (no server; only the data layer fetches). Without an answer: the drawn preview box with the
  existing "Open email draft" and "Copy message", and no "Send email".
- **Q4. "Start date" in Give access.** A role has an end date; only Leadership over a period has a first day. Without an answer: Start date is
  drawn for that case only. A start date for every role would be a new rule and, possibly, a column (the schema stays at 11).
- **Q5. "+12.5 pts".** The code writes the confidence shift as a percent of the scale ("+12%"), on the screens, the report and the CSV. Without
  an answer: the code's figure and unit stay.
- **Q6. Chart colours.** The design draws bars in the admin's green; the charts and every export take their colours from one fixed palette (a
  blue ramp, green only for the right answer). Without an answer: the palette stays, and only the frames around the charts change.
- **Q7. Visit history.** The design draws the time of each resume; the lists hold a count of resumes and the time of the last restart. Without
  an answer: "Resumed 2×" and "Restarted 9:38 AM".
- **Q8. "Download all".** It would make the five files one after another with the code that makes each today. Without an answer: built so, with
  the banner's progress and Cancel.
- **Q9. "Apply filters".** Today each filter applies as it is chosen. Without an answer: as drawn (choices wait for Apply; the row above shows
  what is applied).
- **Q10. The snapshot's sentence.** Without an answer: the code's sentence, in the drawn wash.
- **Q11. "How the key figures are calculated".** Without an answer: the card with the six explanations the info marks already give, and no
  worked examples.
- **Q12. Setup's rail** has no entry for "Sessions' own activities". Without an answer: left as it is.
- **Q13. The admin budget.** May it rise by the measured amount (estimate: up to 10,000 B gzip, to about 850,000 B)?
- **Q14. The browsers here.** This machine has one Chromium and no WebKit or Firefox, so `npm run test:migration` can run in Chromium only in
  this session; WebKit is for the owner's machine (section 10).

## 10. Baseline (before any code; this machine, Node 22.23)

| Gate | Result |
|---|---|
| `npm test` | 2,892 tests: 2,891 pass, 0 fail, 1 skipped |
| `npm run check:svelte` | 601 files, 0 errors, 0 warnings |
| `npm run docs:check` | Clean; 37 unused exports, each in the baseline |
| `npm run test:bundle` | 72 pass. Participant 195,220 B gzip; admin 834,915 B of 840,000 B; setup 927,559 B (no budget) |
| `npm run test:a11y` | Chromium only (see below): 121 specs, 120 pass, 1 fails before any change: `motion-perf.spec.ts`, "motion adds no long task (1 vs 0)", a timing measure of the participant page under a 4x slower CPU. It fails here three runs of three; every axe, keyboard, reflow and contrast spec passes |

**The browsers on this machine.** The project's Playwright (1.64) asks for Chromium build 1248; the container holds build 1243 and may not
download another, and has no WebKit or Firefox. The Chromium run above used the installed build through a browsers path set for the run (no file
of the repository changed). So the long-task failure may be this machine's speed or the older build, not the code: it is a baseline failure to
carry, not one to fix in this prompt, and it is checked again on the owner's machine. WebKit and Firefox runs are the owner's (Q14).

## 11. The owner's answers (11 Dec 2026)

- **Q3:** no "Send email"; the message is copied ("Copy message").
- **Q5:** the confidence shift's number format is left alone. The designer's note, kept here for Phase 5: the design's "+12.5 pts" is the change in
  the average (3.5 to 4.0 of 5) on a 0 to 100 scale, so half a point over the 4 steps of the scale; the code divides by the top of the scale, so
  the same half point reads "+10%". The two differ in the rule, not only in the unit, and the code's rule stays (rule 8). "Moved to confident"
  (1 to 3 before, 4 or 5 after), the Before and After bars and the Low sample tag in the note are what the code already counts.
- **Q6:** the chart palette stays; only the frames change.
- **Q4, Q7, Q8:** as proposed (Start date for Leadership over a period only; "Resumed 2×"; Download all makes the five files in turn).
- **Q13:** the admin budget may rise by the measured amount.
- Q1, Q2, Q9 to Q12 and Q14 were not answered: each goes as section 9 says "without an answer".

## 12. Phase 1: the profile dropdown (the record)

Built from page 4 on `migration/src/admin/IdentityChip.svelte`: the same labelled region, Escape, a press outside, focus back on the chip, and
"What can I do?" opening it with the heading focused. Nothing new is read.

**As drawn.** The chip sits on the bar with no edge of its own (the disc, the role line, a chevron that turns). The card is 384 px wide (360
before; the design's is 386) with 20 px inside: the heading "Your access" drawn as the eyebrow; a 56 px disc with the chip's initials; the name;
the role line in the primary; "Role assignments" over the roles in a box with a head band; "What you can do", the role's one line, and the lines
each with a check mark; a rule; the primary button as wide as the card, with the copy icon; the ask line under it.

**Words that changed** (the design's):

| Was | Is |
|---|---|
| Until (the third column) | Expires |
| Copy my details | Copy role details |
| Copied your name and email. | Copied your role details. |
| (a Super admin's line) Everything, including access, settings and deleting results | Full access, including managing access and settings, and deleting results |
| (no heading over the roles) | Role assignments |

The button now copies the name and email, then one line a role as the card shows it ("Producer: 1 client, until 13 Nov 2026"): `roleDetails` in
`migration/src/lib/access/identity-words.js` (Q1, as proposed). The "no access" screen's own "Copy my details" is another screen, not drawn, and
is unchanged.

**Kept beyond the design:** "+1" for further roles and "Ends 12 Dec" in the chip; the days left beside an end date in the card; the site
owner's line when there is no role row; the chip's 44 px height on the bar (the bar's tabs beside it are the design's size; the chip is the one
control that opens from a phone's bar too).

**Tests, failing first.** `scripts/migration-tests/identity-chip.spec.ts` asked for the avatar, the role line, the two headings, the heads Role,
Covers, Expires, a Super admin's line, a primary button as wide as the card, what the clipboard holds, and 384 px: 7 of its 13 failed, then all
passed. `scripts/test-access.js` holds `roleDetails` and the Super admin's line (it failed on the missing export first).
`scripts/admin-today/rules.js` now also holds the card's three new pairs of colours to 4.5:1.

**Found, not changed.** `scripts/test-identity-words.js` is kept out of `npm test` (`scripts/tests.manifest.json` says why) and two of its cases
have failed since Prompt 54 gave an Admin "Edit the brand". They fail the same way before and after this phase.

**Gates (Phase 1).** `npm test`: 2,895 tests, 2,894 pass, 0 fail, 1 skipped. `npm run check:svelte`: 601 files, 0 errors. `npm run test:bundle`:
72 pass; participant 195,220 B (unchanged); admin 835,585 B (+670 B; 4,415 B of room, so no budget change yet). Chromium: the chip's spec with
`a11y`, `keyboard`, `contrast`, `aria`, `reflow`, `admin-full-width`, `role-scoping` and `admin-wide`: 81 pass.

## 13. Phase 2: Sessions & team (the record)

Pages 19 and 20 are pixel-identical to the v2 set's panels (section 2), so the panels were walked against them again and not rebuilt.

**Built (page 18).** The sessions' last column is headed **Actions**, in words (it was a visible "Activities" and a column whose head was only
read aloud). Its one cell holds "View activities →" and then "Edit", side by side, 8 px apart; Edit is the word alone, without the pencil. Its
spoken name ("Edit session 5 Nov 2026..."), its mark for the focus coming back, and every rule of Edit session (Prompt 49: what cannot change
when Live or Ended; an archived client is not edited) are as they were. With nothing to edit (an archived client, a person who may not edit) the
column stays for View activities alone. In `migration/src/admin/ClientSessions.svelte`.

**The star.** A required field's star was the danger colour in the team's and the client's panels only, each by a rule of its own. One rule in
`migration/src/styles/admin/look-surfaces.css` now colours it in every panel and dialog (Add session, Add activity, Add guest too); the two
scoped rules are gone.

**Words that changed:** the column head "Activities" is gone and "Actions" is now seen as well as read. Nothing else.

**The walk (pages 18 to 20, at 1,360 px).** The list, Add session and Add team member match. What the build draws beyond the design, each
decided in Prompt 52 and kept: End time and the read-only Period's line in Add session (decision 2); the helper lines under Session title and
Assigned team; the "Choose a person" list under the team search; "Email them about this" in Add team member.

**Tests, failing first.** `scripts/migration-tests/client-sessions.spec.ts`: the six heads in order ending in Actions, both controls in the last
cell on one line with View activities first, Edit without an icon, the stars in the danger colour, and an archived client's column with View
activities alone. Two of its ten failed, then all passed. The existing Edit session and team tests are unchanged and green.

**Gates (Phase 2).** `npm test`: 2,895 tests, 2,894 pass, 0 fail, 1 skipped. `npm run check:svelte`: 601 files, 0 errors. `npm run test:bundle`:
72 pass; participant 195,220 B (unchanged); admin 835,419 B (166 B less than Phase 1). Chromium: `client-sessions`, `a11y`, `admin-explains`,
`design-compare`, and the specs of the team, the clients, the workspace, guests and activities: 60 pass.

## 14. Phase 3: the Brand customization head (the record)

**Built (pages 34 and 35), in `migration/src/admin/BrandStudio.svelte`.** The three buttons left the foot of the editor card for the section's
head, on the right, outlined, in the design's order: Reset to standard blue, Copy brand from another client, Use industry template. Under them,
right-aligned, is one small line; under that, the "Started from: ..." note when the look came from a template. Below the width where the head
becomes one column they sit under the title, to the left. Every behaviour is as it was: what Reset changes, what Copy copies (the background
too), the template dialog, where the focus goes back to, who may press which.

- **Reset on a standard look** was absent; it is now drawn and off, as page 34 draws it, and is described by the line under it. After a reset
  the focus still moves to Copy brand.
- **A Producer** has the two that copy, in the same order, and no Reset; the rest is read only, as before. A Designer and an Admin have all three.
- **The template editor** (not drawn) keeps Reset alone in its head, only while its look is not the standard one, as before.
- The editor card's foot now shows only when it has something to say (a save that failed, the note after a save, a template's problems).

**Words that changed** (the design's):

| Was | Is |
|---|---|
| Use an industry template... | Use industry template |
| Change template... (kept beyond the design) | Change template |
| Copy brand from another client... | Copy brand from another client |
| Standard blue is #045BCC. Resetting changes the colours and the logo plate, not the pictures. | Standard blue is #045BCC. Resetting changes colors and the logo plate, not images. |
| Copy another client's colours and logo plate instead of choosing them here. Pictures are not copied. | Copy an existing brand instead of uploading assets one at a time. |

**Kept beyond the design:** "Change template" once a look has started from one; the "Started from" note; a Producer's view.

**Tests, failing first.** `scripts/test-brand-view.js` and `scripts/test-template-use.js` (the line's and the buttons' words: 2 failed, then
passed). `brand-studio.spec.ts`: the buttons in the head in order, none primary, the line, Reset off after a reset and described by the line,
the focus on Copy brand. `template-use.spec.ts`: a Producer's two, a Designer's three with Reset off on a standard look, "Started from" in the
head. The specs' button names follow the new words.

**Two tests amended, and why.**
1. `scripts/brand-studio-markup.html`, the recorded markup of the screen, was recorded again (`PMS_RECORD_MARKUP=1`): it failed, as it should,
   on the buttons' new place and words, and on nothing else.
2. `content-brand.spec.ts`, "the bar covers neither a question's Save nor Brand's preview": it scrolled a fixed 900 px and looked for the preview
   still under the bar. With the buttons gone from its foot the editor is about 130 px shorter, so on the 1,366 by 768 screen 900 px now passes
   the end of the editor, where the preview rightly leaves with its row. The test now scrolls to the last place the preview has room to stay
   beside the editor (900 px at most, and more than 300), and holds the same claim there. It passed before the change and fails after it
   without this; the sticky rule itself is untouched.

**The walk (pages 34 to 37).** The head matches. The bottom bar, the Assets and Appearance tabs, the preview's tabs and "Read-only" were
compared and are as Prompt 52 left them; no difference found.

**Gates (Phase 3).** `npm test`: 2,895 tests, 2,894 pass, 0 fail, 1 skipped. `npm run check:svelte`: 601 files, 0 errors. `npm run test:bundle`:
72 pass; participant 195,220 B (unchanged); admin 835,552 B (+133 B; 4,448 B of room). Chromium: `brand-studio`, `template-use`, `templates`,
`role-scoping`, `brand-smoke`, `content-brand`, `design-compare` and `a11y`: 86 pass. No request baseline moved.

## 15. Phase 4: People (the record)

**Built (pages 64 to 83).** People is rebuilt in three steps; every rule is as it was (who sees which button, the five a page, the guards of
the data layer, the two steps of Give access from the list, what is written to the history).

*The list* (`migration/src/admin/AdminPeople.svelte`, pages 64 to 71):

- The head is the shared `PageHead` with the eyebrow "Access management", "People" and the design's one line; the four buttons keep their rules.
- The filters are a card of their own over both columns: Search (with its icon), Client, Session, Status, and the role chips under them. The
  chosen chip is the green wash with a green edge; it is still `aria-pressed`.
- The list is one card: the count line with a Clear filters link (off while nothing is filtered), the heads Person, Roles and scope, Action,
  a rule between people, and the pager. With a person open beside it each row is the drawn card of three lines, and the open person's row
  is the green wash with "Opened" on its button. Below 1,100 px the person still replaces the list (and now its filters).
- The pager is a numbered face of the shared `Pager` (`numbered`): arrows named Previous and Next, a button a page with the one you are on
  marked `aria-current`, and "Page 1 of 3". Past seven pages it draws the first, the last and the three around you
  (`pageNumbers` in `migration/src/lib/common/paging.js`). People alone uses it.
- The states are cards: loading ("Loading people..." and what is being read), could not load ("Could not load people", the reason, Try again),
  nobody yet (with Add user for a person who may add), and no match.
- Waiting for site access (page 66, from 1,600 px): a count chip, when it was checked, and each person with their email, the groups they are
  missing and Open. The full drift report (its three lists) is kept, as a card over the list once Check site access has run.
- People's buttons are the design's 36 px: the carve-out that kept them at 44 px is gone from `migration/src/styles/admin/look-surfaces.css`
  (Results keeps its own until Phase 5).

*The person* (`UserDetail.svelte`, pages 65 and 76 to 83): a column of cards.

- The head's card: the breadcrumb and "Back", the name, the pill (Active green, Turned off grey), Turn access off (red outline) or on
  (primary), the email, then SharePoint site access (`SiteAccessHandoff.svelte`, its `drawn` face): the line, a chip for what the check found,
  "Check site access" and then "Re-check", and a button a group that copies the email and opens the group (Q2's default).
- "Email them about this" is a card with the design's line; the draft that follows a saved change is on the green wash under "Change saved ·
  Email preview ready", with To and Subject. It still offers Open email draft and Copy message (Q3: nothing is sent by the app).
- Roles for all clients: three switches. The third, "Admin can add people", was a tick box under Admin; it moves only while Admin is on, for
  a Super admin, never on your own page (the same rule). The switch is the drawn track alone (`RoleSwitch.svelte`); On and Off stay in the
  button for a reader.
- Access to clients and sessions: rows with a red-outlined "Remove" button (it was a round icon), named as before for the role, place and person.
- Turn off and Remove ask on the shared `ConfirmDialog` with the design's titles, a box for what is affected, and one line of what is kept.

*The dialogs* (pages 72 to 75), all on the shared `Modal`:

- Add user: the design's line, the chosen person in a card marked "Selected", the note that adding gives no access on the green wash.
- Give access: Role and "Applies to" are segments of real radios. All clients is always drawn and can be chosen only when a Super admin gives
  Leadership (the rule is unchanged); its two days are Start date and End date (Q4). Anywhere else the one date is "End date (optional)".
- History of changes: a dialog over People (it took People's place), its title focused, each change a row under Date and time, Changed by,
  Person, Change; "Done" closes it. The filters fold and the pages are kept inside it.

**Words that changed** (the design's, unless marked):

| Was | Is |
|---|---|
| Who can use the admin page, and what each person may do for all clients, one client or one session. | Manage who can use PMS Admin and what they can do. (with the eyebrow "Access management") |
| Search people | Search |
| Choose a client first (People's filter, Give access) | Select a client first |
| Showing 1 to 5 of 6 people. | Showing 1 to 5 of 6 people |
| No one has been added yet. Use Add user to start. | No one has been added yet / Add a person, then give them access to all clients, one client or one session. (the line is ours: page 69's is not legible enough to copy) |
| Back to people (a person) | Back |
| Back to people (History of changes) | Done |
| {email}: what they may do, for all clients and for each client. | {email} |
| Site access: Not checked. This person belongs in ... (a person's page) | SharePoint site access / Not checked yet. This person belongs in ... |
| Check and fix; Try again (a person's page) | Check site access; Re-check |
| Open site groups: {group} (a person's page) | Copy email and open group (with ": {group}" when there is more than one) |
| To: {email}. A copy comes to you. | Optional. Preview the message after saving a change. To: {email}. A copy comes to you. |
| Manages people, clients, sessions, content and results. | Everything, including access, settings and deleting results. |
| Creates clients and sessions and chooses each team. | Manage clients, sessions and their teams. |
| Also allowed to add people (a tick box) | Admin can add people / Available when the Admin role is on. (a switch) |
| You cannot change your own roles. | Your own roles are read-only. |
| Turn off {name}'s access? / They will not be able to use the admin page. | Turn off access for {name}? / {name} will not be able to use the admin page. |
| Their roles stay as they are, so turning access on again gives everything back. They are not deleted, and what they did stays in the history. | Their roles are kept. Turning access back on restores them. Nothing is deleted. |
| Remove {role} from {name}? / Remove | Remove {role} access? / Remove access |
| You can give the access again later. | Their other roles won't change. You can give this role again later. |
| Search for a colleague by name or email. Adding someone gives them no access to any client: you choose that on their page afterwards. | Search the firm directory or enter a full email address. / Adding someone does not give them access. Give them a role separately when they need one. |
| Give access to {name} | Give access / Assign one role to {name}. |
| Where: One client, One session, All clients, for a period | Applies to: Client, One session, All clients |
| First day, Last day | Start date, End date |
| Access ends on (optional) | End date (optional) (still "Access ends on (optional)" beside a period's two days) |
| Every time access was given, removed, turned off or on, and every person added, newest first. Nothing here can be changed. | Review changes to people, roles and access across all clients. This history is read-only. |

**Where the code's words or behaviour were kept, for the owner to see.**

1. **Give access from the list is still two steps** (choose or add the person, then the role on their page). The design draws one dialog with a
   Person field. The two steps carry the code's rule that a person exists before a role is written; one dialog would be a change of behaviour.
2. **The sentence a confirmation leads with.** Remove keeps the code's "... will no longer be a Producer for Kroger: they will not be able
   to ..." (it says what is lost, and is tested); the design's is "will lose Designer access for ...". The design says "Her"; the code does
   not know, and says "Their".
3. **The site-sync line in Turn off** shows only when sync is on, and names the groups ("This also removes them from ..."), on the design's
   amber box. The design's is conditional words ("If site sync is on ...").
4. **The chip beside SharePoint site access** is "Synced" after a check that found or made the groups right, "Needs attention" after one that
   failed, and "Not synced" where the app does not change groups (the switch is off): there the code has not read who is in a group, so it
   cannot say "missing". The sentence beside it is the code's.
5. **"Checked at 10:42"** in the waiting column, not "Checked just now", which stops being true.
6. **A person who is there already** is still said in the toast ("That person is in the list already."); page 79 draws a green band.
7. **The list's roles line** keeps the code's form ("Producer: Kroger"); the design's sample joins extras with a dot ("Admin: all clients ·
   Can add people"), which the list's rows do not carry.
8. **No close cross** in the dialogs' corners: the shared `Modal` and `ConfirmDialog` have Cancel (or Done) and Escape, as on every other screen.
9. **The person's History of changes** is the shared `Fold`, its count and latest day beside the title, not under it.
10. **The loading and could-not-load lines** under their titles are the code's own reasons.

**Tests, failing first.** `scripts/test-paging.js` (`pageNumbers`: failed, then passed). A new spec, `scripts/migration-tests/people-design.spec.ts`,
eight tests, each shown failing on the build before its step: the list (3 of 3 failed), the person (2 of 2), the dialogs (3 of 3).

**Tests amended, and why** (each follows a drawn change; none is loosened beyond it):

1. `people-wide.spec.ts`: a row beside an open person was held to 80 px (two lines). Page 65 draws three lines; the bound is now 124 px.
2. `users.spec.ts`, `admin-explains.spec.ts`, `access-email.spec.ts`: the names in the table above (Search, Back, Remove access, the dialogs'
   titles, Copy email and open group, the switch's reason); Role is chosen as a radio, not from a select; History of changes is looked for
   as a dialog of rows with Done, and its Clear filters inside the dialog, since People stays behind it.
3. `admin-explains.spec.ts`: Remove on a person's page was pinned as a round 44 px icon with a tooltip. It is the design's worded red button
   at 36 px, as a client's Team has been since Prompt 45; the test holds its name, its word, its size and that it still asks.
4. `reflow.spec.ts`, `devices.spec.ts`: People is no longer in the list of screens held to 44 px (D7; the design now draws People).
5. `scripts/test-site-sync.js` and `scripts/test-site-access-words.js` read source: the sync sentence is looked for in the confirmation's
   amber box (it was the lead's second sentence), and Give access's site line above the dialog's `actions` (they were a `div`).
6. `scripts/test-foundation.js`: 24 screens focus a heading of their own, not 25: History of changes' title is now the shared dialog's,
   focused through `focusHeading` when asked (`focusTitle`). `users.spec.ts` still checks that focus.

**Gates (Phase 4).** `npm test`: 2,896 tests, 2,895 pass, 0 fail, 1 skipped. `npm run check:svelte`: 601 files, 0 errors. `npm run docs:check`:
clean. `npm run test:bundle`: 72 pass; participant 195,220 B (unchanged); admin 838,920 B (+3,368 B; 1,080 B of room, so Phase 5 opens with
the `PHASE_56` entry the owner allowed). No request baseline moved. Chromium: `people-design`, `people-wide`, `users`, `admin-explains`, `access-email`, `a11y`, `keyboard`,
`contrast`, `aria`, `reflow`, `admin-full-width`, `role-scoping`, `admin-wide`, `line-endings`, `admin-ui`, `admin-calm`, `admin-related`,
`focus`, `identity-chip`, `client-sessions` and the `site-` specs: all pass (151 on the wide run, and `line-endings` after item 7 below).

7. `line-endings.spec.ts`: People's description was held to break in two even lines, "one session." never alone. The design's line is one
   short sentence; the test now holds it to one line from 1,280 px, and to no word left alone where it wraps.

`refactor-baseline.spec.ts` (Prompt 44's pixel pictures, `npm run test:refactor`) has no "before" pictures on this machine, so it compares
nothing here; it is the owner's to record on the Windows checkout if wanted, and People's pictures are meant to differ.

## 16. Phase 5: Results (the record)

**Built (pages 46 to 62).** Results is rebuilt in three steps. No number, counting rule or export changed: every figure is still
`lib/results/results-chart-model.js`'s and `lib/results/dashboard-model.js`'s, every file is made as it was, and names are still never on the
wall or in its files.

*Sessions* (`migration/src/admin/AdminResults.svelte`, pages 47 to 54 and 57):

- The head is the shared `PageHead` with the eyebrow "Session reporting"; Refresh and when it was last read are at its right. Under it one
  row: the Dashboard / Sessions switch, Hide names, and one primary **Download**.
- Three lead figures in one strip (Guests, Finished every activity, Confidence shift), each with its note; the figures are
  `leadFigures`' as before (Q5: "+12%" stays as it is written).
- The sessions are a list at the left ("Sessions", "Open a session to see its results."); the chosen session is a stack of cards at the
  right: the session's own card (eyebrow "Selected session", the client, its title and long day, its status chip, Live display, and
  "At a glance": four figures, a label over each), Charts (a fold; one card per question, grouped by activity, headed "01 · Title"),
  People (the shared `Fold`'s new `drawn` face) and a Danger zone card.
- People's rows are columns under heads: Guest, Answers, Joined / method, Visit history, Status, Actions. "Resumed 2×" is the design's
  short form of the visit's history (Q7).
- **Download** opens one dialog, "Download session results": the five files as rows in three groups (For leaders, For the room, Data), the
  look choice, a status line, and "Download all", which makes the five in turn (Q8). While a file is being made a banner with a progress
  bar says so. The dashboard's By-client rows and the Delete warning's "Save results first" open the same dialog.
- Restart is a dialog ("Restart point": "Very beginning" or "Start of an activity", then "Restart guest"); it was a form under the row.
- Remove asks on the shared `ConfirmDialog` (it was the browser's own question). Delete session's warning lists what goes under "This will
  permanently delete:", a line each, and what is kept under it.
- Results' buttons are the design's 36 px: the carve-out that kept them at 44 px is gone from `styles/admin/look-surfaces.css`. The Live
  display alone keeps 44 px (it is used on a touch screen across a room).

*The Live display* (pages 55 and 56): additions only.

- In full screen the wall says "Deloitte. / Live display", shows a **Live** chip beside the way out while the session is in progress, the
  session's three lead figures (counts and a percentage, read with names hidden), and "Names are never shown on the room display."
- `LiveFigures.svelte` is new; `lib/admin/live-state.svelte.ts` gives it `figures`.

*The dashboard* (`LeaderDashboard.svelte`, `ReportingSettings.svelte`, pages 59 to 62):

- The view switch on its own row; the head with the eyebrow and the design's line; Save this view, Reset, Reporting settings (a Super
  admin's), and **Export report (CSV)** last and primary.
- The filters are one row (a Filters button, what is applied now as a line, a "Names hidden" chip) over one panel. The panel's choices wait
  for **Apply filters** (Q9's default), which is off until something differs. Period is a choice in the panel (it was a row of chips), and
  every filter is in the one panel (there is no "More filters"). Hide names is Results' one switch and still acts at once.
- The headline sentence (the code's own, Q10) stands in a green wash under "{period} snapshot". The six key figures are one strip. Comments
  is a card of its own (three, then "View more comments"). "How the key figures are calculated" is a card made of the words the i buttons
  already say (Q11: no worked examples). The i button is 36 px.
- Ended sessions without a summary are said in an amber notice; Rebuild asks on `ConfirmDialog`.
- Reporting settings is a dialog over the dashboard (eyebrow "Super admin"; it was a view in its place). A save closes it, unless stored
  quarters wait to be moved; its two questions are `ConfirmDialog`s, not the browser's own.

**Words that changed** (the design's, unless marked):

| Was | Is |
|---|---|
| (no eyebrow on Results or the dashboard) | Session reporting |
| joined / answered / answers / finished every activity (At a glance, the word after each figure) | Joined / Answered / Total answers / Finished every activity (a label over each figure) |
| Remove this visit? It has no answers. (the browser's question) | Remove {name}'s visit? / This visit has no answers to keep. Removing it deletes this visit from the session only. / Remove visit |
| Restart from: The very beginning, or a radio for each activity / Restart | Restart point: Very beginning, or Start of an activity with an Activity choice / Restart guest |
| Downloads (a box of buttons, a file each, in each session's card) | Download, then "Download session results" with its five rows, Close and Download all |
| Download PDF pack / Download PowerPoint pack | PDF pack / PowerPoint pack |
| Delete this session's data permanently? / Delete permanently / Download the leader report first if you want to keep the results: | Delete {session}? / Delete session / Save results first |
| {n} iPads, {n} answers, {n} guest codes ... This is permanent | This cannot be undone. Save the results before you delete the session. / This will permanently delete: (a line each) |
| Export report | Export report (CSV) |
| More filters | (gone: one Filters panel, with Apply filters) |
| Fiscal year starts in (the field's label) | Fiscal-year start month (the history of changes still says "Fiscal year starts in: June to July") |
| Back to the dashboard | Cancel (Close while stored quarters wait) |
| The browser's two questions in Reporting settings | Change the fiscal-year start month? / Move the stored quarters? (the same sentences under them) |
| (new, the wall) | Deloitte. / Live display; Live; Names are never shown on the room display. |

**Differences from the design that are kept, and why:**

1. **The wall's ground, card and palette** (page 55 draws a deep green ground, a white card and green bars). The wall keeps its #222222
   ground, its own card and the chart palette of `results-tokens.css` (Q6: the palette stays; rule 8), and its large type: a 96 px figure and
   a card fitted to the screen are pinned by `live-display.spec.ts` and the `results-charts-*` specs for a room to read.
2. **The wall's three figures are not a band of their own.** Drawn as the design's band they took about 110 px from the card, and five of
   those pinned tests failed (the hero figure fell to 87 px). They stand at the right of the question's place instead, and the two new
   lines in the corners of the controls' row: nothing takes room from the card. Below 1,100 px of width (a phone as the wall) they are not drawn.
3. **A session with no guests shows "0%"** for Finished every activity, not a dash: the figure is the code's.
4. **The dialogs have no × in the corner**: Close, Cancel and Escape, as every dialog of the page.
5. **The Clients filter stays a list of tick boxes** (more than one client can be chosen; the design draws a select).
6. **The minimum sample stays a number field** (the design draws a select of "10 guests"): any whole number from 1 is allowed, as before.
7. **The dashboard has no Refresh or "updated" time** and its tiles have no second line: nothing in the model gives them.
8. **A chart card keeps its own frame and "View as table"**; Charts' summary keeps its line of counts.
9. **The download banner and status lines are the code's own words** ("Preparing...", "Saved all 5 files").

**Tests, failing first.** `scripts/test-admin-results.js`, `scripts/test-session-delete.js`, `scripts/test-review-9b.js` amended first
(7 failed, then passed). A new spec, `scripts/migration-tests/results-design.spec.ts`, five tests (5 of 5 failed on the old build, then
passed). In `leader-dashboard.spec.ts` two tests (the keyboard through Period and Apply filters; the head, snapshot, strip and 36 px
controls), in `reporting-settings.spec.ts` the dialog, and in `live-display.spec.ts` the wall's additions: 4 of 4 failed on the old build,
then passed.

**Tests amended, and why** (each follows a drawn change; none is loosened beyond it):

1. `results-restart-inline.spec.ts`, `admin-today.spec.ts`: Restart is a dialog with the design's words; the same rules are held (nothing
   chosen at first, the activity's answered count, what is written).
2. `review-9b.spec.ts`, `scripts/test-review-9b.js`: Remove asks on the page's dialog (`REMOVE_VISIT`), not the browser's.
3. `leader-report.spec.ts`, `results-order.spec.ts`, `session-delete.spec.ts`, `leader-dashboard.spec.ts`: a file is reached through
   Download and its dialog; the names PDF pack and PowerPoint pack; the Delete warning's title, list and buttons.
4. `admin-explains.spec.ts`: Results' People fold no longer draws the users icon; its spoken name is unchanged.
5. `reflow.spec.ts`, `devices.spec.ts`: Results is no longer in the list of screens held to 44 px (D7); the Live display still is.
6. `leader-dashboard.spec.ts`: the period is chosen in the panel and applied; "More filters" is looked for as gone; comments are read in
   their own card.
7. `reporting-settings.spec.ts`: the dialog (its title focused, no "Back to the dashboard", the new label, Escape and a save close it), and
   the two questions as the page's dialogs; a browser question is now a failure. What is written and audited is held as it was.
8. `scripts/test-foundation.js`: 23 screens focus a heading of their own, not 24 (Reporting settings' title is the shared dialog's).
9. `scripts/test-bundle-budget.js`, `scripts/bundle-budget.js`: the admin budget is 860,000 B (it was 840,000 B), with a `PHASE_56` entry
   and its test; the owner allowed the raise (Q13). The participant page is held to no growth at all.

No request baseline moved.

**Gates (Phase 5).** `npm test`: 2,897 tests, 2,896 pass, 0 fail, 1 skipped. `npm run check:svelte`: 602 files, 0 errors. `npm run docs:check`:
clean. `npm run test:bundle`: 73 pass; participant 195,220 B (unchanged); admin 845,879 B of the 860,000 B budget (+6,959 B in this phase).
`npm run oracle -- --seeds 500`: no difference. `npm run test:report`: 168 pass. `npm run test:charts`: 71 pass. Chromium (the wide run on this phase's build, and every spec the wall's last change could touch run again
on the final build): `results-design`, `results-restart-inline`, `review-9b`, `leader-report`, `results-order`, `session-delete`, `admin-explains`,
`leader-dashboard`, `reporting-settings`, `live-display` (and its `-smoke` and `-sharepoint`), `results-charts-fit`, `results-charts-layout`,
`confidence-check`, `a11y`, `contrast`, `keyboard`, `aria`, `reflow`, `line-endings`, `admin-wide`, `admin-full-width`, `alignment`,
`clients`, `admin-today`, `role-scoping`, `hide-names`, `admin-palette`, `motion`: all pass.

**Two browser tests fail, and failed before this phase** (each was run on the build of the Phase 4 commit, 618be15, with the same result):

1. `results-charts-greyscale.spec.ts`: "choice: the correct answer (Dark Green) against the tint" measures 1.01:1, under its 1.5:1. The
   bars of a choice chart are all drawn in one gradient. No chart file changed in Prompt 56.
2. `devices.spec.ts`, iPhone landscape, the admin page: on Clients, the row buttons of one client end past the right edge. Clients is not
   part of this prompt.

Both are left as found, for the owner to say whether they belong to Phase 7's sweep. `motion-perf.spec.ts`'s long-task test and
`refactor-baseline.spec.ts` are as section 15 says.

## 17. Phase 6: Setup in the design language (the record)

**Built ("extended from design": the Dec 11 set draws no frame of Setup).** No action of Setup changed: what each button reads and writes,
the order of the cards, the rail's areas, the typed-phrase steps of every delete and the words of every status are as they were.

- **Setup loads the admin's look** (`migration/src/setup-main.ts`: `styles/admin/look.css` after `styles/admin/index.css`, then
  `setup.css`). Its buttons are the admin's (36 px; primary, outlined, outlined danger; the look's disabled face), its type the admin's
  scale (14 px text, a 20 px card title, a 32 px page title).
- **Fields** (every select and typed field of Setup) are the admin's field: 36 px, the line's edge, the small radius. Tick boxes are
  18 px in the primary green.
- **The rail** takes the workspace sidebar's look: the open area is the green wash with deeper, heavier words (it had a bar at its
  side); `aria-current`, the dots and their words are unchanged. A group's header keeps its edge.
- **Status lines are notices**: `setup/SetupStatus.svelte` draws every one (twelve were plain paragraphs in their cards), on the wash of
  its kind (info, success, error) with a mark before the words, so a result is never colour alone. With no words it takes no room.
- **Tables** have the sessions table's look: a head band, 11 px upper-case heads, soft rules. Heads may wrap (a phone).
- **The seven questions** that used the browser's own box are asked on the page's dialog (`lib/setup/ask.svelte.ts`,
  `setup/SetupAsk.svelte`, drawing the shared `ConfirmDialog`): a title, what will happen, and the action's own word on the confirm
  button. Cancel and Escape answer no; the focus goes back to the button pressed.
- **Deletes are kept in place**, restyled by the look: the typed-phrase steps inside "Deletes data for good" are the safety pattern
  itself and are pinned by Setup's specs.
- **No colour is written in Setup and no legacy colour variable is read** (`--line`, `--danger` and `--muted` are gone from
  `setup.css`, `CopyPanel`, `ListAddresses`, `PlanView`); the rows of "This copy of the app" are plain ruled lines again (a rule of
  Content's with the same class name had boxed them).
- Not changed (Q12's default): the rail has no entry for "Sessions' own activities".

**Words that changed.** Only the seven questions, which gained a title and lost "Continue?"; what each says will happen is the sentence
it was.

| Was (the browser's question) | Is (title / what will happen / the confirm button) |
|---|---|
| Create the sample clients (Kroger and Domino's), their activities and their pictures? Records that already exist ... | Create the sample clients? / It creates Kroger and Domino's, their activities and their pictures. Records that already exist ... / Seed sample clients |
| Create missing starter records in SharePoint? Existing records will not be overwritten. | Create missing starter records? / It creates in SharePoint the records of the file that are not there yet. Existing records will not be overwritten. / Import Missing Records |
| The self-test creates, changes and then deletes one test item in the {list} list of THIS site. Run it on the test site only. Continue? | Run the self-test? / (the same two sentences) / Run self-test |
| Create what the plan shows on this site ({summary})? It only adds: ... | Create what the plan shows? / It creates on this site what the plan shows ({summary}). It only adds: ... / Create |
| Apply makes the PMS groups and gives these their own permissions ... and removes nothing. Continue? | Apply the groups and permissions? / (the same sentences) / Apply |
| Remove {groups} from {n} lists? Anyone who reaches the app only through them ... | Remove {groups} from {n} lists? / Anyone who reaches the app only through them ... / Remove |
| Let Super admins add people to and take them out of PMS access managers, PMS staff and PMS leadership from the admin page? Only those three groups; ... | Let Super admins manage three site groups? / Super admins will add people to and take them out of ... Only those three groups; ... / Allow |

**Tests, failing first.** `scripts/test-setup-look.js` (new, in the manifest's admin group): the look is loaded after the sheets; no
colour and no legacy variable in Setup's files; no control sized at 44 px; no browser question (4 of 4 failed, then passed). In
`scripts/migration-tests/setup-look.spec.ts`, two tests: every control 32 to 36 px, the rail's wash, a status as a notice with a mark;
and a question as the page's dialog, with Cancel, Escape, the focus back and no browser question (2 of 2 failed on the old build, then passed).

**Tests amended, and why:**

1. `scripts/test-admin-look.js` held that Setup does **not** load the look. That guarded the earlier choice that Setup keeps a look of
   its own, which this prompt reverses; it now holds that Setup loads it, and that the participant page still does not.
2. `setup.spec.ts`, `setup-provision.spec.ts`, `sample-pictures.spec.ts`, `schema-upgrade.spec.ts`, `setup-starters.spec.ts`: twenty
   answers to the browser's question are answers to the page's dialog (`scripts/migration-tests/setup-ask.ts`); where a test read the
   question's words it reads the dialog's, and the words it looks for are the same.
3. `scripts/test-package-scripts.js`: the new test file is in the list of what `npm test` runs.
4. `scripts/rehearsal-tests/runbook.spec.ts` (three answers) and `scripts/test-local-site.js` (one) answer the page's dialog too. Neither
   could be run in the cloud session: the rehearsal needs a release package (a clean committed tree) and the local site's own host name
   is refused by the session's network. Both are for the owner's computer (`npm run test:rehearsal`, `npm run test:local-site`).

**Gates.** `npm run check:svelte`: 604 files, no errors. `npm test`: 2,901 tests, 2,900 pass, none fail, 1 skipped (as before).
`npm run docs:check`: clean. `npm run test:bundle`: 73 pass; the participant page is 195,220 B, as it was; the admin page is unchanged by
this phase (Setup has no budget: `setup.html` is 1,525,076 bytes on disk, from 1,497,359, the look's sheets and the shared dialog).
Chromium, every Setup spec with accessibility, keyboard, focus, reflow and contrast: 179 pass, none fail (axe finds nothing on Setup;
the bar's two links had to keep the bar's own colour over the look's link colour, 1.55:1 otherwise).

**Left for the owner's eye** (`QA-TESTING.md` way): Setup on the real site at 1280 and 1440 px, and each of the seven questions once.

## 18. Phase 7: the sweep, and the final report

### The walk: each design page beside the build

`docs/design/REFACTOR-56-compare/` holds 59 sheets, `pNN.jpg` for the design's page NN: the design on the left, the built admin page on the
right, both at the design's 1,360 px (page 83 at its 1,024 px). They are made by two specs run with `PMS_DESIGN_SET=v3` on the built page
(`design-compare.spec.ts`, the screens the Dec 11 set left as they were, under their new page numbers; `design-compare-56.spec.ts`, the
screens it draws anew) and `scripts/design-compare-sheet.js`. The header comment of `design-compare-56.spec.ts` gives the three commands.

Not every page has a sheet: the title strips (1, 2, 12, 17, 21, 33, 38, 46, 58, 63) are not screens, and where several pages draw one
screen in different states one stands for them: 53 (the report's banner, which shows only while a file is being made); 66, 67 and 76 to 82
(a person beside the list in other states and an Admin's view: 65 is the layout, and `people-design.spec.ts` and `users.spec.ts` hold the
states); 69 to 71 (nobody yet, loading, could not load); 74 (Give access with a refusal).

**Fixed in the walk and the full run:**

1. People's role pills were 28 px high and "Clear filters" 24 px, as the design draws them. The admin's own review (`admin-review.spec.ts`)
   holds every control to 32 px or more (D7), and it was not among the specs Phase 4 ran. Both are 32 px now; the pills look the same.
2. `participant.spec.ts`'s old Restart test still pressed the radio of an activity; it now uses the dialog of page 50 (a select under
   "Start of an activity", then "Restart guest"). What it checks is written is unchanged. It was not among the specs Phase 5 ran.
3. `admin-ui.spec.ts`'s title-row test: Results now carries its eyebrow over the title and Refresh in the title row (page 47), as Clients
   carries its eyebrow; the test says so for Results. The other screens are held as before.

**Differences seen in the walk and kept** (beyond those each phase's record lists: sections 12 to 17):

| Pages | Difference | Why it stays |
|---|---|---|
| 47, 59 | The line under "Results" and under "Leadership dashboard" wraps to two lines at 1,360 px; the design draws one | The shared rule for a screen's line (Prompt 46, `styles/admin/text.css`) keeps it to a readable width on every screen; `line-endings.spec.ts` pins it |
| 47 to 49 | Charts are two cards to a row with the chart palette's bars; the design draws one column of green bars | Q6: the palette stays; the cards' layout and "View as table" are the charts' own, pinned by the `results-charts-*` specs |
| 59 | The view switch is above the title and the title is "Leadership dashboard"; the design keeps the "Results" head, with Refresh, over a smaller "Leadership dashboard" | The dashboard is what Leadership opens Results on, and its heading takes the focus (`leader-dashboard.spec.ts`); nothing in the dashboard's model gives a time it was read (section 16, item 7) |
| 59, 60 | Trend by quarter, the index by client and Confidence before and after are the chart model's horizontal bars; "By client" is a card of folds, not a wide table; no Art of the Possible table without such answers | Every number and mark comes from `results-chart-model.js` and the dashboard's model (rule 8); the frames around them are the design's |
| 55 | The wall: the #222222 ground, the large type, the controls' row | Section 16, items 1 and 2 |
| 64, 65 | The build's samples show fewer people and other names | The test site's data; the frame matches |
| 4 | The design's sample has two role rows and other initials | The test site's person; the card matches |

### What changed, phase by phase

| Phase | Commit | What |
|---|---|---|
| 0 | 7c9e14e, 9abdd86, c1598a8 | The Dec 11 set kept as `docs/design/PMS-Admin-v3-designs.pdf`; the plan (page map, tokens, gaps, questions, baselines) |
| 1 | 08ad8c5 | The profile dropdown (page 4): the card, "Role assignments" with Expires, "Copy role details" |
| 2 | 1ba4dff | Sessions & team (page 18): one Actions column with "View activities" and an outlined Edit |
| 3 | 923f790 | Brand customization (pages 34, 35): the three buttons in the section's head with one line |
| 4 | 618be15 | People (pages 64 to 83): the head, the filter card, pills, the list's rows and numbered pager, a person's cards and switches, Add user, Give access and History of changes as dialogs |
| 5 | 3c9bacc | Results (pages 47 to 62): the head, the strip, the sessions' card, the chosen session, People a row each, Restart, Remove and Download as dialogs, the Live display's lines, the dashboard's Filters with Apply, Reporting settings as a dialog, "How the key figures are calculated" |
| 6 | 2365a53 | Setup in the admin's look; its seven questions on the page's own dialog |
| 7 | this commit | The walk and its sheets, three fixes, the documents |

### Where the build goes beyond, or differs from, the design

Each phase's record lists them with the reason: section 12 (the chip's "+1" and "Ends", its 44 px height on the bar), 13 (End time, the
helper lines and "Email them about this" in the panels), 14 (Change template, "Started from", a Producer's view), 15 (ten items: Give access
in two steps, the confirmations' sentences, the site-sync words, the chips beside site access, "Checked at", no close cross, the History
fold), 16 (nine items: the wall, "0%", the Clients filter's tick boxes, the minimum sample's field, no Refresh on the dashboard, the charts'
frames, the code's status words), 17 (Setup: extended from the design; deletes in place; the rail's entries), and the table above.

### Contrast adjustments

- Phase 1: the card's three new pairs of colours are held to 4.5:1 in `scripts/admin-today/rules.js`.
- Phase 6: the two links on Setup's bar took the admin look's link colour, 1.55:1 on the dark bar; they keep the bar's own text colour.
- Phase 5 added two tokens to `styles/admin/tokens.css`: `--adm-wall-accent` (the wall's small capitals, 11.1:1 on #222222) and
  `--adm-warm` (the ground of the Charts and People panels). No token changed its value, and the chart palette is untouched (Q6). axe finds nothing on the
  admin page or Setup.

### Bundle (gzip -9, as `scripts/bundle-budget.js` measures)

| Page | Before Prompt 56 | After | Budget |
|---|---|---|---|
| Participant | 195,220 B | 195,220 B (unchanged) | 400,000 B target |
| Admin | 834,915 B of 840,000 B | 845,878 B (+10,963 B) | 860,000 B, raised by the owner (Q13); `PHASE_56` records the numbers before |
| Setup | 927,559 B | 933,965 B (+6,406 B) | none |

### Tests

| Gate | Before (section 10) | After |
|---|---|---|
| `npm test` | 2,892 tests, 2,891 pass, 1 skipped | 2,901 tests, 2,900 pass, none fail, 1 skipped |
| `npm run check:svelte` | 601 files, no errors | 604 files, no errors |
| `npm run docs:check`, `npm run docs:modules` | clean | clean |
| `npm run test:bundle` | 72 pass | 73 pass |
| `npm run oracle -- --seeds 500` | | 500 sessions, 0 differences |
| `npm run test:migration`, Chromium | | 852 tests: 828 passed and 24 failed in the first whole run; of the 24, three were this prompt's and are fixed (above), and 21 fail the same way on a build of the commit before the prompt (c1598a8), listed below |

**The 21 that fail on this machine before and after the prompt** (each run on the build of c1598a8 with the same result, except the picture
baselines, which section 15 explains):

- `refactor-baseline.spec.ts`, 11 tests: its pictures are not kept in the repository, so a first run on a machine records them and
  reports each as failed (the ones this run wrote were deleted, not committed). They are the owner's to run (`npm run test:refactor`);
  after this prompt the admin's and Setup's pictures on the owner's machine must be recorded again, since the screens changed on purpose.
- `motion-perf.spec.ts` (a long task) and `performance.spec.ts` (time to a usable screen on a slowed CPU): timings of this container.
- `sharepoint.spec.ts`, 2 tests, and `participant.spec.ts`, 2 tests (end and reopen; Today after switching tabs): the participant page's
  and Today's request counts and timing; no file of theirs changed in this prompt.
- `art-of-the-possible.spec.ts`, 2 tests: a guest's picture is asked of the real site's address, which this session's network refuses;
  and a contrast finding on the guest's matrix, a participant screen this prompt did not touch.
- `devices.spec.ts`, iPhone landscape, Clients: a row's buttons end past the right edge. Clients is not part of this prompt.
- `results-charts-greyscale.spec.ts`: a choice chart's correct answer against the tint, 1.01:1 in greyscale. No chart file changed in
  this prompt.

WebKit and Firefox could not be run: the container has one Chromium and may not download another browser (Q14). They are the owner's.
`npm run test:rehearsal`, `npm run test:local-site` and `npm run console:errors` are the owner's too: each opens the local site's own host
name, which this session's network refuses (section 17, item 4). After the fixes above, the People, access, accessibility, keyboard,
reflow, contrast, line-endings and review specs ran again in Chromium: 98 pass, none fail.

### Open questions for the owner

1. **The gaps of Phase 0 that were not built**, each with what was built instead (section 9 and 11): "Send email" (Q3: the message is
   copied); a Start date for every role (Q4: for Leadership over a period only); "+12.5 pts" (Q5: the code's percent of the scale);
   green chart bars (Q6: the palette stays); the time of each resume (Q7: "Resumed 2×"); the design's snapshot sentence and worked
   examples under "How the key figures are calculated" (Q10, Q11: the code's sentence, the six explanations); Setup's rail (Q12: as it is).
2. **Unanswered and built as proposed:** Q1 (Copy role details copies the name, the email and each role line), Q2 (one button copies the
   email and opens the group), Q9 (filters wait for Apply filters).
3. **The differences kept** in sections 15 and 16 and in the table above: each is the code's rule or a pinned test against the drawing.
   Any of them can be changed if the owner prefers the drawing; each would be a change of behaviour with its own test.
4. **Tests that fail before and after** (the list above): which belong to a later piece of work. The two that are about the app and not
   the machine are the iPhone-landscape Clients row and the greyscale contrast of a choice chart's correct answer.
5. **The picture baselines** (`npm run test:refactor`), kept on the owner's machine, need recording again after looking at the new screens.
6. **The real site**: items 499 to 508 of `QA-TESTING.md`.
