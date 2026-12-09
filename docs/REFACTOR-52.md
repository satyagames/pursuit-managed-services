# Prompt 52: the "PMS Admin - Updated designs" Figma set, version 2 (Today and the Clients family)

Branch `pms-52-figma-admin-v2`, from `pms-51` (3aefb8f). This file is the plan (Phase 0) and, phase by phase, the record.

## 1. The source and how it was read

- The design is the owner's new 44-page export, committed here as [design/PMS-Admin-v2-designs.pdf](design/PMS-Admin-v2-designs.pdf)
  (sha-256 `45646db7850600f6b571611b20d31b39b71f635c9256da2919136b389878fc34`, 36,949,503 B). It is not the 21-page
  [design/PMS-Admin-Updated-designs.pdf](design/PMS-Admin-Updated-designs.pdf) of Prompts 45 and 47.
- **Found:** the repository root's `PMS Admin - Updated designs.pdf` is not untracked, as the prompt says: commit 3aefb8f ("updated UI design")
  added an earlier export under that name (sha-256 `7dea8308…`, 13,950,608 B), and the working tree holds the new one over it. The root file is
  left as it is (not staged); the docs copy is the record.
- This machine has no `pdftoppm`. Every page was rendered with pdf.js inside Playwright's Chromium (as `scripts/render-pdf-pages.js` does) at
  100 dpi and looked at, all 44, before this plan was written. Frames are 1,360 pt wide, drawn 1 pt = 1 px, so a 1:1 render is the frame.
- The text is Type 3 glyphs ("FigmaGlyphs"): no font name, size or colour can be read from the file. **Every value in sections 3 to 5 was measured
  from pixels**, at 2:1, by a scratch script: a colour is the pixel at a point inside a flat area; a font size is the measured cap height of a
  capital (T, D, S, H, C, A, V) divided by Inter's cap height, 0.727 em, and rounded to the nearest pixel; a box is the extent of the pixels that
  differ from the area's first pixel. A measure within 1 px of two sizes says so.
- The face is Inter: the section header strips (pages 2, 11, 16, 20, 32, 37) are set in it at display size, where its shapes (the flat-topped t,
  the single-storey y tail, the 1 with a flag) are plain. The screens' text has the same shapes.

## 2. Page map (verified against the PDF; the prompt's starting map was off by the header strips)

| Pages | What | Notes |
|---|---|---|
| 1 | "Approved design option" strip | nothing to build |
| 2 | "Today tab - V1" header strip | |
| 3 | Today, a live session selected (Store leadership Q&A): stats strip, Day schedule (Live now, Upcoming), Previous sessions, Selected session "In progress / This session is live", Session settings locked, Share session | |
| 4 | Today, an upcoming session with a warning selected: Check again, Go live, "Ready with a warning", 5 of 6 passed, amber "Warning · can still go live" with Use personal QR, pass strip, settings editable (segmented controls, switches) | |
| 5 | Today, a blocked session selected: Go live off, "Launch blocked", two red Blocking issues with Review questions and Review confidence check, 4 of 6 passed | |
| 6 | Page 3 with a toast "Participant link copied" and the Copy link button as "Copied" | |
| 7 | Page 3 with the Participant QR code dialog (Copy link, Done); Share session adds Room display: Open display, Copy display link | |
| 8 | Wednesday 9 December (a future day): every session Upcoming; Selected session "Scheduled start" | |
| 9 | Thursday 10 December: no sessions ("No sessions scheduled", "No session selected") | the only empty state drawn for Today; **no error state is drawn** |
| 10 | Monday 7 December (a past day): every session Ended; "Session status / This session has ended" | |
| 11 | "Clients tab - Add/Edit clients" header strip | |
| 12 | Clients, empty: "No clients yet", Add client, three steps 01 to 03 | |
| 13 | Clients list with the Add client drawer (Client name, Industry select, Region) | |
| 14 | Clients list: search, "2 clients", All industries, All statuses, table (Client, Industry / Region, Status, Activities, Last live, Actions: Open workspace, Edit), footer "Both clients confirmed on …" | |
| 15 | Edit client details drawer (Client name, Industry, Region, Client slug) | **no delete confirmation is drawn**: client delete stays in Setup (Prompt 50) |
| 16 | "Clients tab - Sessions & Team" header strip | |
| 17 | Client workspace, Sessions & team: left sidebar (All clients, Client workspace name, Sessions & team, Activities, Brand customization, Guests & QR), breadcrumb, client title with Active chip, meta line, two stat cards, live info strip, Sessions table (Date & time, Title, Period, Status, Team, Activities: View activities), Team access table (Team member, Role chip, Scope, Edit access, Remove) | |
| 18 | Add session drawer (Session title, Visit date, Start time, Period, Assigned team) | no End time drawn (owner decision 2 adds it) |
| 19 | Add team member drawer (Team member search, Role, the four roles' one-liners, Access scope) | |
| 20 | "Clients tab - Activities" header strip | |
| 21 | Activities, empty session: SESSION selector, Activity order "No activities yet", Questions "No questions yet", "Participant look: Custom" Open brand | |
| 22 | Activities: "Confidence check is on" strip, Activity order list (number badge, title, n questions, description, Live chip), Reorder; activity detail (Activity 01, Preview, Edit activity, Delete activity, Live switch "Changes are visible to participants immediately."), Questions (5) with Add question, rows with Edit and Delete | |
| 23 | Page 22 with the amber "No confidence check" strip and "Add confidence check" | |
| 24 | Add activity drawer (Activity name, Description, "Next: add questions") | |
| 25 | Edit activity drawer with the amber "Live activity" note | |
| 26 | Reorder activities dialog, no change ("The live session keeps its current order until you save.", Move up / Move down, No changes yet, Save order off) | |
| 27 | Reorder dialog after a move ("Guess the Innovation moved from 02 to 01.", Unsaved changes, Save order on) | |
| 28 | Delete this activity? dialog | |
| 29 | After the reorder: toast "Activity order saved" | |
| 30 | Add question drawer, Multiple choice (Question, Question type, Answer options with the correct radio, Add option) | the only question type drawn |
| 31 | Delete this question? dialog | |
| 32 | "Clients tab - Brand customization" header strip | |
| 33 | Brand, Assets tab, nothing uploaded; Participant preview (iPhone, iPad portrait, iPad landscape, Desktop; Welcome, Activities, Question, Correct answer, Finale), Read-only; sticky bar "No changes to save", Revert to saved, Save brand | |
| 34 | Brand, Assets uploaded (Saved chips, Replace picture…, Remove), Reset to standard blue | |
| 35 | Brand, Appearance tab, no custom look: Logo plate (Light / Dark), "Standard blue #045BCC", Contrast checks empty | |
| 36 | Brand, Appearance with a dark plate and a custom palette: Contrast checks table (Pairing, Contrast, Needs, Result) | |
| 37 | "Clients tab - Guests & QR" header strip | |
| 38 | Guests & QR, empty: live session strip, four stat cards at 0, "Add your first guest" | |
| 39 | Add guest drawer (Guest name, Group, Industry select, Region, Profile image) | |
| 40 | Guests & QR: Export CSV, Print QR sheet, stat cards (Need a code amber), Guest list with search, All QR statuses, Generate 2 missing codes, table (Guest, Group, QR status, Actions: Show QR or Generate QR, Edit guest, ⋯), pager | |
| 41 | Edit guest drawer (with Industry and Region) | |
| 42 | The ⋯ menu (Copy link, Download PNG, Print, Delete QR code) | |
| 43 | Guest QR code dialog (Copy link, Download PNG, Print) | |
| 44 | Delete this QR code? dialog | |

Not drawn: an error state for any screen, the guest import, Edit session, Edit question, the question types other than Multiple choice, Results,
People, Setup.

## 3. Tokens (measured)

| Token (proposed) | Value | Measured at | Replaces (styles/admin-tokens.css today) |
|---|---|---|---|
| `--adm-bar` | #12251E | p3 top bar | #000000 |
| `--adm-bar-tab-on` | #2B4739 | p3 the active tab's pill | (underline) |
| `--adm-bar-text-2` | #BDCEC4 | p3 "PMS Admin" | #C5C5C5 |
| `--adm-bg`, `--adm-surface-2` | #F4F6F4 | p3 page, table head band, search field, segmented track, Upcoming and Ended chips, a dialog's inset | #F4F4F2 |
| `--adm-surface` | #FFFFFF | cards, drawer, dialogs | same |
| `--adm-ink` | #192521 | p3 the title's stem | #1A1A1A |
| `--adm-neutral-strong` (muted words) | #52635C | subtitles, table heads, chips' words | #5C5C5C |
| `--adm-line` | #DEE6E0 | card, row, input and divider edges | #D9D9D6 |
| `--adm-primary` | #12613F | buttons, links, eyebrows, selected segment, switch on, selected row edge, toast | #00593E |
| `--adm-primary-wash` | #E4F2E9 | selected row, Live and Ready chips, pass strip, in-progress panel, sidebar's selected item, icon tiles | #F1F7E8 |
| `--adm-avatar` | #365744 | the initials disc | #2E5E00 |
| `--adm-disabled-bg` | #E7EEEA | Go live off, a disabled Move up, a locked field | #E6E6E3 |
| `--adm-warn-wash` | #FFF5DC | amber banners, Need a code card, Live activity note | #FFF4D6 |
| `--adm-warn-ink` | #754B12 | Warning chip and amber words | #6B4A00 |
| `--adm-warn-row` | #FFFCF5 | a guest row without a code | (new) |
| `--adm-danger-wash` | #FBEAEC | blocking issues | #FCEDEE |
| `--adm-danger` | #A32930 | Delete buttons, Remove, Blocked chip, red words | #A4262C |
| `--adm-chip-blue`, `--adm-chip-violet` | #E6EFF6, #EEEAF8 | the Designer and Leadership role chips; the D and K client tiles | (new) |
| `--adm-scrim-drawer`, `--adm-scrim-dialog` | #12251E at 38 %, at 52 % | p13 and p28: the measured blend over #F4F6F4 | (new) |
| participant default brand | #045BCC "Standard blue" | p33 the preview's button | already `DEFAULT_PRIMARY` in `lib/brand/theme.js` |
| Brand's standard blue band | #E4EEFA | p35 | (new, Brand only) |

The prompt's table is close; the measures differ in three places: the switch's on colour is the primary #12613F (not #156342), the segmented
track is #F4F6F4 (not #F0F2F0), and the ink is #192521 (the prompt has none). The design's Deloitte wordmark dot is the Deloitte green, as
today's `--adm-accent` #86BC25 (decoration).

**Contrast, computed (WCAG 2):** #52635C on white 6.4:1 and on #F4F6F4 5.9:1; #12613F on white 7.5:1 and on #E4F2E9 6.5:1; #754B12 on #FFF5DC
7.0:1; #A32930 on #FBEAEC 6.2:1; #BDCEC4 on #12251E about 9.8:1. No text colour measured so far fails; Phase 1's palette test computes every
pair, and any that fails keeps its design colour as decoration with the nearest passing shade for words, listed here.

## 4. Type (measured; Inter)

| Role | Size | Weight (by eye) | Where measured |
|---|---|---|---|
| Page title (Today, Clients) | 40 px | bold | p3 "T" cap 29.5 px |
| Client title in the workspace | 32 px | bold | p17 "D" cap 23.5 px |
| Selected session, drawer and dialog titles | 24 px | bold | p3, p13, p28 caps 17.5 to 18.5 px |
| Stat figure | 24 px | semibold | p3 "6" 17.5 px |
| Card title (Day schedule, Session settings) | 20 px | bold | p3 "D" 14.5 px |
| Workspace sidebar's client name | 20 to 22 px | bold | p17 15.5 px (between) |
| Client name in the table | 16 px | semibold | p14 12 px |
| Page subtitle | 15 px | regular | p3 "V" 11 px |
| Row title (schedule) | 15 px | semibold | p3 "S" 11 px |
| Field label | 14 px | semibold | p13 "C" 10.5 px (C overshoots: 14) |
| Bar tabs, stat labels, settings labels | 13 px | medium | caps 9.5 px |
| Row sub-line, descriptions | 12 to 13 px | regular | caps 9 px (between) |
| Eyebrow (SESSION MANAGEMENT), breadcrumb | 12 px | semibold, uppercase eyebrow with tracking | caps 9 px |
| Table head (TIME (CT)) | 11 px | semibold uppercase | cap 8 px |

The prompt's guide (eyebrow about 10 px, page title 32 to 36 px) is smaller than what is drawn; by owner decision 1 the drawn sizes win.

## 5. Sizes and layout (measured)

| What | Measure |
|---|---|
| Top bar | 64 px; logo at 34 px from the left; tabs as pills (#2B4739 when on) |
| Page | 40 px at each side of a 1,360 px frame (content 1,280 px); 40 px title to the eyebrow |
| Buttons | 36 px (date navigator, Go live, All clients, Add client, a dialog's Delete); 38 px (Open workspace, a drawer's footer buttons) |
| Inputs and selects | 44 px |
| Segmented control | 34 px; Switch 38 × 20 px |
| Chips | 23 px (role, status); the Live chip on a row 33 px with its white ring |
| Stats strip | 55 px high, four equal cells with 1 px dividers |
| Schedule row | 59 px; table rows about 67 px |
| Workspace sidebar | 240 px, nav items 40 px high |
| Drawer | 490 px wide, full height under the bar, header rule under the subtitle, footer with Cancel and the primary at the right |
| Dialogs | 520 px (delete), 670 px (Reorder), 610 px (QR) |
| Toast | 375 × 86 px, bottom right, primary green |
| Radius | cards about 12 px, buttons and inputs about 8 px, chips full (measured by eye; Phase 1 measures them at 4:1) |

## 6. Screens that change

Shell: the top bar (logo, "PMS Admin", tabs as pills, the role button "SS Super admin · All clients"), the page container, the page head
(eyebrow, title, subtitle, actions at the right), the workspace sidebar (replacing Prompt 45's four tab cards), breadcrumb, one drawer, one modal
and one toast. Then Today, Clients (list, empty, Add and Edit drawers), Session and team, Activities (Content), Brand, Guests & QR. Results,
People and Setup keep their layout and take the tokens, the face and the shell.

## 7. Where the design differs from the code (and what each phase does about it)

| # | The design | The code now | Plan |
|---|---|---|---|
| 1 | Today has no client and session pickers: a Day schedule (Live now, Upcoming; rows you click), an "All clients" filter and a date navigator | Prompt 47's two listboxes (`TodayPicker.svelte`) | The client picker becomes the "All clients" filter (same listbox, same keys, same remembered choice); the session picker becomes the schedule's rows (a listbox of rows, arrow keys, the same default selection rule: live, else next upcoming, else remembered). The date navigator filters the sessions Today already reads (all sessions, one batch): **no new request**. Supersedes Prompt 47's "no date picker" for the schedule only, as the prompt says. |
| 2 | Each upcoming row has Ready, Warning or Blocked | Readiness is read for the selected session only (`loadReadinessInputs`: its questions, options, roster) | A row's readiness needs that session's questions and options: a new read per row. **Dropped for rows that are not selected**: they show their stage (Upcoming); the selected row shows its readiness. Question 1 for the owner. |
| 3 | Session settings locked while live ("Settings are locked while this session is live.", read-only fields) | Decision D1 (Prompt 45): nothing locks while live; the designer's lock "waits for the owner" | Kept unlocked until the owner decides (question 2). |
| 4 | Stats strip (Total, Live now, Upcoming, Ended) for the chosen day | none | From the sessions already read. |
| 5 | "Started at 9:30 AM CT · 24 participants" | participants are counted for the live session only | Same: the count shows for the live session only. |
| 6 | Time ranges "9:30 – 10:00 AM CT", "Central Time (CT)" | sessions have a start time only (HH:mm, no zone) | Phase 3 adds End time; the zone label is the page's own zone, named by `Intl` (the site stores local times), shown as drawn. |
| 7 | Clients' Industry is a select ("Select an industry") | free text (schema 8, "ASSUMED free text, open item 4") | A fixed list, the same for guests. Which words: question 3. The column stays text, so no schema change for clients. |
| 8 | Clients list: Activities "5 activities · 5 live", Last live, footer "Both clients confirmed on … by …" | Clients reads clients and sessions | Counted from what Clients already reads where it can; whatever needs a new read is dropped and listed in Phase 2's record. |
| 9 | No client delete in the admin | Client delete is in Setup (Prompt 50) | Unchanged: the admin draws no delete for clients. |
| 10 | Workspace: a left sidebar | Prompt 45's four tab cards (`WORKSPACE_TABS`) | The same list drives the sidebar; reach unchanged (`workspaceTabsFor`). |
| 11 | Add session: no End time | — | Owner decision 2: End time added; Edit session (not drawn) built from Add session and Prompt 49's rules, "extended from design". |
| 12 | Activities: SESSION selector, per-session activities | Activities belong to the client; a session lists its activity ids (`sectionIds`) | Phase 3 (section 8). |
| 13 | Only Multiple choice is drawn | seven question types | The other six in the same drawer, "extended from design". |
| 14 | Guests: Industry and Region on Add and Edit guest | none (D5 of Prompt 45 called them a PDF mistake) | Owner decision 4: schema 10 adds them; D5's row is amended. |
| 15 | Guest import, error states | exist in the code, not drawn | Restyled in the new language, "extended from design". |
| 16 | Type sizes 11 to 15 px, controls 36 px | 16 px floor, 44 px targets (rule 9) | Owner decision 1: D7, admin and Setup follow the design; the participant page keeps its floors. |
| 17 | Inter | Open Sans (`--font-admin`, D2) | Inter, embedded. **No Inter file is on this machine or in `node_modules`** (searched): question 4. |

Records the prompt names but this repository does not have: REFACTOR-49 and REFACTOR-50 (in `docs/`) do not exist. Prompt 49's rules are
in [DECISIONS.md](DECISIONS.md#roles-and-access-prompt-21) (the Edit session row) and QA items 450 to 455; Prompt 50's in
[DECISIONS.md](DECISIONS.md#setup-is-the-developers-control-room-prompt-50).

## 8. Per-session activities (Phase 3 proposal)

**How it is stored now.** An activity (`PMSActivities`) belongs to a client (`ClientId`); its questions (`PMSActivityQuestions`) point at it by
`SectionId` and it lists them in `QuestionIds`; options point at their question. A session (`PMSClientSessions`) already lists its own activities
and their order in `SectionIds`, and that list is what the participant page loads and what Results tallies (`results-tally.js`,
`session-results.js`). Planning a session copies the client's activity ids into it (`planSession`), and Go live and Start add any client activity
made since (`activateClient`, `startSession`: "an activity added since the session was made joins it"). Answers name question ids.

So two sessions of a client share the same activity and question rows: editing a question in Content changes it for every session, past ones
included (their Results then show the new words against old answers).

**Smallest design.**

1. `PMSActivities` gains `SessionId` (indexed; empty = the client's **template**). Questions and options need no new column: they belong to
   their activity, which belongs to its session.
2. Planning a session copies the template activities, their questions and options, under new ids with `SessionId` set, and the session's
   `SectionIds` lists the copies in order. Go live and Start no longer add the client's activities (owner decision 3 replaces that rule).
3. The Activities page edits the selected session's copies only. The template is not edited there; "Save to client template" (not drawn) writes
   the session's activities over it: the owner wants it (answer 5).
4. Results and the participant page need no change of join: they follow the session's `SectionIds` and answers name the session's own question
   ids. The counting rules are untouched.
5. **Existing sessions (Setup upgrade to 10):** a backup first, a dry run that lists each session and what it would copy, then, for each
   session that has not ended, has no answers and owns no activity yet, the copy above. A session that has ended, or has answers, keeps the rows it
   names: its answers point at those rows, so copying would cut Results from them; those rows become its own by use and are never edited again
   (an ended session cannot be edited, Prompt 49). Idempotent: a session that owns an activity is skipped. The health view gains "Sessions without
   their own activities".
6. "The live session keeps its current order until you save": as drawn, Reorder writes the session's `SectionIds` once, on Save.

**What it touches:** the data layer (`planning.js`, `today.js`, a copy helper), Content/Activities, Setup (upgrade, dry run, backup, health),
Results' reads (none expected), the oracle and `validate-data.js`. Also, and outside the prompt's list: **Clients' "N activities" count** and
the **Copy activities dialog** (`CopyActivitiesDialog.svelte`, client to client), which today copy and count the client's rows. The prompt says
to stop and ask if the design reaches past its list: it does, a little (question 6).

**Cost:** a session with 5 activities of 5 questions and 4 options is about 130 item writes when planned (paced, as Setup's runs are).

## 9. Bundle (estimate; measured at each phase)

The admin page is 729,071 B gzip of its 730,000 B budget (929 B of room, Prompt 51). Inter embedded as a Latin subset in woff2 (400, 500, 600, 700,
or one variable file) is roughly 60 to 100 KB, and woff2 does not compress further; Open Sans stays on the admin page for the participant previews
(Brand, activity preview), so Inter is added, not swapped. The shared drawer, modal and toast components and the new screens add more. A
PHASE_52 entry will state the measured growth; question 7 asks for the ceiling.

The participant page: schema 10's column names are in `pms-schema.js`, which every page carries, and any new data-layer name lands on every page
(Prompt 49 precedent: +254 B, allowed by the owner as PHASE_49). So the participant page **will** grow by a few hundred bytes in Phase 3, against
rule 3 (question 8).

## 10. Tests by phase (failing first, as the rule asks)

| Phase | New or changed tests |
|---|---|
| 1 | Inter on admin and Setup with no external request (built pages: an `@font-face` with a `data:` woff2, no `http` font URL); the palette test retargeted to `styles/admin/tokens.css` (every admin colour a token or listed); D7: the size and target checks run on the participant page only (`foundation.spec.ts`, `devices.spec.ts`, `confidence-check`, `session`, `hub-states`, `art-of-the-possible` keep theirs), the admin ones amended (`admin-explains:154`, `client-sessions:193`, `content-edit-in-place:198`, `motion-switch:51`, `today-pickers:59,72`, `settings-file:208`, and `scripts/test-admin-look.js`'s scale); axe on every page; drawer, modal and toast (focus trap, Escape, return focus, `aria-live`) in plain JS where they can be and in a spec; styleguide entries; the picture comparison amended for the shell (`--amend`, with why) |
| 2 | Today: date navigation filters without a request (`scripts/test-admin-today.js` budget), the default selection, the stats strip; Clients: filters, drawers, the empty state |
| 3 | `test-schema.js` (version 10, the four columns), baselines amended where the columns appear, the oracle with sessions that hold different copies (`--seeds 500`), `validate-data.js`, the upgrade on the fake SharePoint (dry run, idempotence, the skip rules), the access matrix (who edits a session's activities), `test-participant-waits.js` (no growth of the boot budget) |
| 4 | End time validation (after the start; next day only when said), the range on Today; Prompt 49's rules kept (`test-session-edit.js`, `client-sessions.spec.ts`) |
| 5 | The selector edits only that session's copy; Reorder saves once; the seven types in one drawer |
| 6 | Brand: the preview only through `preview/index.ts` (`test-boundaries.js`); the participant page unchanged |
| 7 | Guest CSV with Industry and Region through `csvCell`; names off the wall and exports; the hide-names switch |
| 8 | Everything in the prompt's list; side-by-side pictures in `design/REFACTOR-52-compare/` |

## 11. Baseline (pms-51 + this branch, before any code)

Run on 8 Dec 2026 with Node 22 (`.local/node22`), the sandbox off; the outputs are in `test-results/p52-baseline/` (not committed).

| Run | Result |
|---|---|
| `npm run check:svelte` | 580 files, 0 errors, 0 warnings |
| `npm test` | 2,609 of 2,609 (523 suites, 21.5 s) |
| `npm run test:bundle` | 70 of 70 |
| `npm run test:a11y` | 190 passed, 3 skipped, 88 failed (with retries) in 11.7 min. **Chromium: all pass.** Firefox: all 68 of its tests fail at once (it does not start on this machine, as known). WebKit: 3 tests, `keyboard.spec.ts:343` (pre-existing, listed in Prompt 51) and `reflow.spec.ts:140` at 200 % text at 820 px and at 320 px (the admin's tabs; not on Prompt 51's list, so recorded here as found before any change) |
| participant page (gzip -9) | 194,196 B (495,253 B raw) |
| admin page | 729,071 B of 730,000 B (929 B of room; 2,096,095 B raw) |
| setup page | 852,597 B (no budget; 1,378,780 B raw) |

## 12. The owner's answers (9 Dec 2026)

| # | Question | Answer, and what follows |
|---|---|---|
| 1 | Readiness on every row | **Only the selected row shows its readiness.** The other rows show their stage (Upcoming, Live, Ended). The selected session's panel shows its warnings and blocking issues as drawn (pages 4 and 5). No new read. |
| 2 | Session settings while live | **Lock as drawn.** Decision D1 is reversed: while the selected session is live, How people are identified and Activity order are read-only fields and the two switches read On or Off ("Settings are locked while this session is live."). |
| 3 | Industry words | **Deloitte's six industries**: Consumer; Energy, Resources & Industrials; Financial Services; Government & Public Services; Life Sciences & Health Care; Technology, Media & Telecommunications. One list, for clients and guests. |
| 4 | Inter | **Downloaded** from the official release (rsms/inter v4.1, `Inter-4.1.zip`, 33,707,794 B, SIL OFL 1.1) and subset to Latin WOFF2, as the Open Sans faces are. |
| 5 | Save to client template | **Wanted**: on the Activities page, it writes the selected session's activities over the client's template (Phase 5, "extended from design", since it is not drawn). |
| 6 | Clients' count and Copy activities | **Go ahead.** Also: the Sessions table keeps the session's **Edit** as a column of its own, in the design's language (an outline button, as Edit access). |
| 7 | Admin budget | **Go ahead**: the rise is measured and stated in PHASE_52. |
| 8 | Participant growth from schema 10 | **Allowed** as PHASE_52 (the column names in `pms-schema.js`). |
| 9 | Model for Phase 3 | The owner has neither Fable model. A colleague with a Max or Ultra plan runs Phase 3: the owner pushes this branch (never `main`) to GitHub after Phase 2, the colleague works from the Phase 3 brief, [PROMPT-52-PHASE-3.md](PROMPT-52-PHASE-3.md) (written after Phase 1, so Phase 3 runs beside Phase 2: they touch different files) on a branch of their own, and the owner shares the link back. Phases 4, 5 and 7 (End time, the session selector, Industry and Region on guests) wait for it to land; Phase 6 (Brand) does not depend on it. |

## 13. Phase 2: Today (the record)

- **What it is now** (design pages 3 to 10): the head (Session management, the day's title and line, the date navigator, the time zone in the
  browser's words), the stats strip, the Day schedule and Previous sessions on the left, the selected session, Session settings and Share session
  on the right. The rules are `lib/admin/today-day.js` (`scripts/test-today-day.js`, written first and seen failing); the state is
  `lib/admin/today-state.svelte.ts` (the day, the client filter, the schedule, the phase, the lock).
- **Kept from Prompts 47 and 48:** Today chooses among sessions that exist; the remembered pick and the address (`#today?session=`, which opens
  on that session's day); the first visit's load. The client listbox is the "All clients" filter (`TodayPicker`, the same keys).
- **Requests:** none new. Moving a day filters the sessions Today read as it opened; readiness is read only when today's session before it goes
  live is selected (before, every selection read it).
- **Where it differs from the design, and why:**
  - End session stays on the selected live session's card, and Reopen on an ended one's and in Previous sessions: the design draws neither, and
    both are what a facilitator needs on the day.
  - Share session keeps the room display (Copy display link, Open display) under the participant link, and Live display in Results while live.
  - The switch for client animations keeps its words ("Animations", screen changes and confetti on participants' devices): the design's
    "Animations on the wall" is not what it does.
  - Times read "9:30 AM" until schema 10 gives a session its end (Phase 3); then "9:30–10:00 AM" and "to 10:00 AM", already written.
  - The zone's short name (CT) is shown only where the browser gives letters; India's is a GMT offset, so its line says "India Standard Time"
    and the times have no suffix.
  - Today's buttons are the design's 36 px; the other screens take them in Phase 8's sweep.
- **Browser specs to amend in Phase 8** (they drive Prompt 47's Session listbox and the readiness card's old head): `today-pickers.spec.ts`,
  `admin-today.spec.ts`, `admin-smoke.spec.ts`, `admin-wide.spec.ts`, `client-sessions.spec.ts`, `role-scoping.spec.ts`,
  `session-keepalive.spec.ts`, `line-endings.spec.ts`, `keyboard.spec.ts`, `a11y.spec.ts`, `design-compare.spec.ts` (with `--amend`), and the
  helpers in `today-support.ts`.

## 14. Phase 2: Clients (the record)

- **What it is now** (design pages 12 to 15): the head (Client workspace, Clients, its line, + Add client), then one card: the search, the count,
  All industries and All statuses, and a row per client under column heads (its initial on one of the two role tones, its name and slug,
  industry and region, Active, Live now or Archived, "5 activities · 5 live", its last live day, Open workspace, Edit and the "···" menu). The
  empty list is the mark, "No clients yet", Add client and the three steps. Add client and Edit client details are a drawer: Client name,
  Industry (Deloitte's six, `INDUSTRIES` in `lib/admin/client-tags.js`; a client's older word stays a choice), Region, and on Edit the slug. The
  rules are `lib/admin/clients-list.js` (`scripts/test-clients-list.js`, written first and seen failing).
- **Industry and Region** are saved as the client's tags were (`saveClientTags`: what changed only, and an audit line), after the client itself.
  A new client with neither writes nothing more than before.
- **Requests:** none new; the search and filters work on the rows Clients already read.
- **Where it differs from the design, and why:**
  - The event's words (title, subtitle, welcome line) stay in the drawer under More details, and a new client's short name with them: the
    design draws none of them, and the participant page shows them.
  - Generate QR, Archive, Restore and Delete stay in each row's "···" menu: the design draws only Open workspace and Edit.
  - The footer "Both clients confirmed on … by …" is not drawn: each sample client's own confirmation line stays under its name (Prompt 26).
  - "Last live" is still the client's latest session day, as the card said before; it can be a planned day.
- **Phase 3:** the guests' Industry takes the same six words; when Phase 3's constant lands beside the schema's meta, `client-tags.js` re-exports
  it, so there is one list.
- **Browser specs to amend in Phase 8:** every spec that opens a client by its old "View details" button, or fills the old in-page editor ("Add a
  client", "Save client"): `access-email`, `admin-calm`, `admin-explains`, `admin-full-width`, `admin-related`, `admin-smoke`, `admin-today`,
  `admin-wide`, `brand-smoke`, `brand-studio-sharepoint`, `brand-studio`, `client-sessions`, `clients-empty-read`, `design-compare`,
  `motion-switch`, `participant`, `refactor-baseline`, `reporting-settings`, `review-9b`, `role-scoping`, `sample-pictures`,
  `session-keepalive`, `session` (`.spec.ts` each).
