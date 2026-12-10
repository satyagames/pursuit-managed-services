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

## 15. Phase 3, as built (schema 10; each session owns its activities)

Branch `pms-52-phase-3`, from `pms-52-figma-admin-v2` at `de60e54`. Three commits, each a step with its tests: `52-3a` (schema 10; a session's
delete takes its own activities), `52-3b` (the copy, the end time, the guests' tags), `52-3c` (Setup's upgrade and health check, the documents).
The decisions are in [DECISIONS.md](DECISIONS.md#schema-10-and-per-session-activities-prompt-52-phase-3), the rules in
[RULES.md](RULES.md#rules-from-prompt-52-phase-3-schema-10-each-session-owns-its-activities-keep-them-holding).

### What was done

- **Schema 10** (`lib/schema/pms-schema.js`, `pms-schema-meta.js`): `PMSClientSessions.EndTime`, `PMSActivities.SessionId` (indexed),
  `PMSGuestList.Industry` and `Region`. Nothing retired. `INDUSTRIES` is `lib/schema/industries.js`; `lib/admin/client-tags.js` passes it on.
- **A session's end** (`lib/data/planning.js`): `planSession` and `updateSessionPlan` keep `endTime`; an end at or before the start is refused
  with "The end time must be after the start time." and nothing is written. No screen offers the field yet (Phase 4 draws it).
- **A guest's industry and region** (`lib/data/guests.js`, `lib/admin/admin-guests.js`): written when given; the paste reads them after the
  group (`Name | group | industry | region`, bars or tabs); the guest CSV's header is `Name,Code status,Joined,Industry,Region`.
- **Each session owns its activities** (`lib/data/today.js` `fillNewSession`, `lib/data/content-copy.js`): planning a session, and Go live when
  it makes the session, create the session listing nothing, copy the client's template (options, then questions, then the activity; three
  writes at a time with Setup's pause between), and write `SectionIds` and the confidence check last. A copy that fails deletes what it made
  and the session, and throws `copy-failed` ("The session's activities could not be copied. Try again.") with `leftovers` naming any row it
  could not remove. Go live and Start add nothing to a session that exists.
- **The session's calls** (`lib/admin/session-activities.js`, handed the data layer): `copyTemplateToSession`, `addSessionActivity`,
  `saveSessionAsTemplate` (it answers `rows`, how many it wrote, for the screen's toast), and the two rules the screens share (`templateOf`,
  `activitiesOf`). Content's existing calls (`updateSection`, `createQuestion`, `duplicateActivity`, `deleteActivity` and the rest) change only
  the row they are handed; a duplicate stays with its owner, and a delete takes the activity off its owner's list.
- **Template only:** the Clients count (`lib/admin/admin-clients.js`), Content's lists (`lib/admin/admin-content.js`) and Copy activities
  (`copyActivities`), which copies into the target client's template and touches no session.
- **Setup** (`lib/setup/own-activities.js`, `setup/OwnActivitiesCard.svelte`, `lib/setup/setup-checks.js`, `lib/setup/overview.js`): Lists
  adds the four columns and raises the version, as for every version before. Manage has a new card, Sessions' own activities: Check (the dry
  run: one `$batch`, and one small read of the answers for each session that has not ended and owns nothing), Run (off until a backup was
  downloaded in this visit), and the health check "Sessions without their own activities" on the Overview, with the count, the sessions' names
  and what to do, and a next step that leads to the card.
- **One public name left the data layer** (`addSectionsToLiveSession`: 131 names became 130, in `scripts/data-surface.json` and DECISIONS.md
  together); `getClientActivities` takes the session as its second argument. No part of `lib/data/` is over 600 lines.

### Requests, before and after

Counted on the mocked SharePoint with the sample pack (`gapMs: 0`; contextinfo left out), at `de60e54` and now.

| What | Before | Now |
|---|---|---|
| Planning a session (Kroger: 2 activities, 30 questions and options) | 3 requests, 1 write | 39 requests, 34 writes: the session, the 32 rows of its copy, the session's list |
| Go live with no session yet (Domino's: 43 rows to copy) | 9 requests, 2 writes | 55 requests, 45 writes |
| Go live, or Start, on a session that exists | 7 requests, 1 write | 6 requests, 1 write (the client's activities are no longer read) |
| Opening Activities (the read of one client's activities) | 1 request | 1 request; it now returns the sessions' copies too (4 rows for Kroger's 2), which the screen leaves out |
| A participant's first screen, the hub's read, the watch | unchanged | unchanged: the same requests, by `ClientId` (`scripts/test-participant-waits.js`, `scripts/test-participant-storage.js`) |

The rule of thumb: planning costs one write for each activity, question and option of the template, and two for the session. On SharePoint
the writes go three at a time with 120 ms between a lane's writes, so the 130 rows of section 8's example are about 45 rounds: how many
seconds that is on PCOE is item 470 of [QA-TESTING.md](../QA-TESTING.md).

### What it costs, and what is not done yet

- **Content still edits the client's template only.** Until the Activities screens are redrawn for a session (Phase 5), an edit in Content, or
  a switch of an activity to live, does not reach a session that was already planned or is live. A session planned before its client had any
  activity lists nothing; Today's readiness says so, and Setup's Sessions' own activities (or `copyTemplateToSession`) gives it its copy.
  The toast "New sessions ask it; switch it on for today on Today." in `ContentActivities.svelte` was left as it reads.
- **The participant's reads bring more rows.** They are by `ClientId`, so they return the template and every session's copies of that client,
  and the page keeps the session's. The reply grows with the client's sessions (a client with 20 sessions of 5 activities returns 105
  activity rows where it returned 5); the questions and options are still read by id, for the session's rows only. The watch's stamp moves
  when any of the client's activity rows changes, so an edit to the template makes each iPad of that client read once more.
- **An Admin's failed copy can leave an empty session.** The copy removes its rows as the person who made them, but only a Super admin may
  delete a session (`results.delete`). When an Admin's copy fails, the session is named in `leftovers`, lists nothing, and shows in the
  health check; a Super admin deletes it on Results or in Setup.
- **Two people pressing Go live for the same client at the same moment:** one makes the session and its copy; the other may read the session
  before its list is written and see it list nothing for that moment.
- **The live session and the upgrade:** Sessions' own activities treats the live session as any other (no answers yet: it gets its copy;
  answers: it keeps its rows). It reads the answers again just before each copy. Run it when nothing is live.

### The gates

Run on this branch at its last commit, in the cloud container (Linux, Node 22, Chromium only).

| Gate | Result |
|---|---|
| `npm run check:svelte` | 589 files, 0 errors, 0 warnings |
| `npm test` | 2,707 tests: 2,706 pass, 0 fail, 1 skipped |
| `npm run docs:check` | "The documents name only what is there."; unused exports 37, each listed |
| `npm run test:bundle` | 71 of 71. Participant 194,782 B gzip: +586 B on the 194,196 B it stood at, inside `PHASE_52`'s 600 B. Admin 808,188 B of its 830,000 B. Setup 923,910 B. |
| `npm run oracle -- --seeds 500` | 500 sessions, 5,620 participants, 0 differences |
| `npm run test:report` | 168 of 168 |
| `npm run test:schema` | 65 of 65 |
| `npm run test:baseline` | 38 of 38, with eight baselines amended (`--amend --code`) |
| Chromium specs `admin-content results setup` | 117 tests: 114 pass, 3 fail. The three fail the same way on `pms-52-figma-admin-v2` at `de60e54` (built and run there to see): `results-charts-greyscale.spec.ts` (the correct answer against the tint, 1.01:1), `setup-deployment.spec.ts` (the label of this copy in the admin bar) and `setup-provision.spec.ts` ("a new site from nothing", which drives Today's old client picker: one of Phase 8's). None is of this phase, and none was changed. |

Six specs pinned what this phase changes on purpose and were changed, each with a note naming it: `admin-content.spec.ts` (an activity made in
Content while its client is live no longer joins the live session: decision 3), `setup-manage.spec.ts` (a session's delete takes its own
activities: two expectations), `setup-overview.spec.ts` and `setup-provision.spec.ts` (the new card's heading; the activities' ninth column).

The brief's Playwright command needs `--project=chromium` (with a space, this Playwright reads the spec names as projects). The container's
Chromium is one build older than the one the pinned Playwright asks for; the specs ran on it.

### For the owner to test on the real site

Items 466 to 474 of [QA-TESTING.md](../QA-TESTING.md): the upgrade on a copy of the live site, Sessions' own activities checked and run
there, old sessions' Results compared before and after, how long planning and Go live take, the paced writes under throttling, an Admin
planning and a copy cut off, Today and Content after the upgrade, and the new columns in the lists and in Excel.

### Every place touched outside the brief's list

The brief's list: `lib/data/`, `lib/schema/`, Setup, Content's calls, the Clients count, the Copy activities dialog, Results' reads.

| Place | What, and why |
|---|---|
| `lib/participant/activity-content.js`, `lib/participant/experience.svelte.ts` | The hub's read keeps the rows the session names (it is handed the live session). Without it an iPad would show the template and every session's copies. Asked before it was touched, and approved (9 Dec 2026). |
| `lib/admin/admin-today.js` | Readiness counts the selected session's activities (`activitiesOf`), two places. |
| `lib/admin/adminData.ts` | Guests reads the session's activities, and a guest's type gains `industry` and `region`. |
| `lib/admin/admin-guests.js` | The paste and the CSV carry Industry and Region. |
| `lib/admin/session-delete.js` | A session's delete takes its own activities, and `DELETE_SESSION.kept` says so. |
| `lib/admin/session-activities.js` (new) | The session's calls live here and not in `lib/data/`: in the data layer they added 1,628 B gzip to the participant page, over the 600 B allowed. |
| `lib/admin/admin-clients.js`, `lib/admin/admin-content.js` | The count and Content's lists take the template (in the list: the Clients count, Content's calls; named here because they are `lib/admin/`). |
| `migration/src/admin/ContentActivities.svelte` | Two calls of `addSectionsToLiveSession` removed, because the name is gone. Nothing else in `migration/src/admin/` changed. |
| `lib/access/access-matrix.js` | `clients.manage` may create activities, questions and options (asked before it was touched, and approved, 9 Dec 2026): planning makes the copy, and an Admin plans. |
| `lib/data/common.js`, `scripts/sharepoint-fake.js` | `sharePoint.writeGapMs`, a seam for the tests only (the mocked site sets 0, so that a copy's 120 ms pauses do not slow every suite); it is not a key of `pms-config.txt`. |
| `migration/src/SetupApp.svelte`, `setup/OverviewCard.svelte`, `lib/setup/setup-state.svelte.ts` | The new card is mounted, and the Overview shows the health check (Setup, in the list; named for completeness). |
| `scripts/test-package-scripts.js`, `scripts/tests.manifest.json`, `scripts/test-boundaries.js` | The three new suites are listed; `lib/data/planning.js` no longer reads the confidence check's module. |
| Tests that pinned the old rule, changed and naming decision 3 | `scripts/test-admin-content.js`, `scripts/test-sessions-plan.js`, `scripts/admin-today/*`, `scripts/test-participant-waits.js`, `scripts/participant-storage/*`, `scripts/test-session-delete.js`, `scripts/test-confidence-check.js`, `scripts/test-fewer-calls.js`, `scripts/test-named-reads.js`, `scripts/test-setup-clients.js`, `scripts/test-setup-sessions.js`, `scripts/test-scope.js`, and `live-display.spec.ts`, `live-display-smoke.spec.ts`. |
| Request baselines | Eight amended with `--amend --code`, never re-recorded; `52-3b`'s message says why each request changed. |

Added beyond the brief, and why: before a row becomes an ended session's own, Setup leaves a copy of it in the client's template. Marking
alone would leave a client whose only session has ended with no activities, a Clients row saying "0 activities", and nothing for its next
session to copy.

## 16. Phase 4: Sessions & team (the record)

- **What it is now** (design pages 17 to 19): a client's workspace is a 240 px sidebar at the left (All clients, Client workspace and the
  client's name, then Sessions & team, Activities, Brand customization and Guests & QR, each with its icon) beside the page: the trail
  (Clients / the client / the tab), the client's name at 32 px with Active, Live now or Archived, and its industry, region and short name under
  it. The tabs are the same list as before (`WORKSPACE_TABS`, `workspaceTabsFor`), still tabs to a screen reader, moved with the up and down
  arrows. Sessions & team has two counts (past sessions; the people with a team role on the client or one of its sessions, each once), the live
  line ("Live: Domino’s · 7 Dec 2026. Only one session can be live at a time. A Producer starts sessions from Today."), then two cards of rows:
  Sessions (Date & time, the day over the time range; Title; Period; Status; Team; View activities; Edit) and Team access (Team member, Role
  on its tone, Scope, Edit access, Remove). The rules are `lib/admin/session-plan.js` (`END_BEFORE_START`, `workspaceCounts`, `liveLine`, the
  rows' `day` and `time`), `lib/access/team.js` (`ROLE_NOTES`, `accessForm`, `changeTeamAccess`) and `lib/admin/workspace.js` (`sessionOfHash`),
  with `scripts/test-session-end.js` and `scripts/test-team-access.js` (written first and seen failing) and new cases in
  `scripts/test-admin-workspace.js` and `scripts/test-admin-router.js`.
- **Add and Edit session** are a drawer: Session title, Visit date, Start time, End time (new: optional, after the start, in the data layer's
  words), Period, and the team (on Add, Client team or "Choose people once it is added"; on Edit, the session's team and a way to Team access).
  A running session's date and times are read, not typed (Prompt 49). Planning now copies the client's activities (Phase 3), so Add session can
  take a few seconds on SharePoint; the button says "Adding..." meanwhile.
- **Add team member and Edit access** are a drawer: the person (searched among People, as before), Role with the roles' one-line notes, a
  Designer's "May also edit activities", and Access scope (Whole client, or Selected sessions with their boxes). Edit access is new: it gives
  the new role or place first and removes the old row after, and keeps a row the new places still hold.
- **About this client is gone** (its component, ClientAbout, deleted): Industry and Region are set in Clients' drawer since Phase 2, and shown
  under the client's name.
- **Requests:** none new. The counts and the live line come from what the page read already (the settings item and the client's sessions in
  one request; the people and the roles).
- **Bundle:** participant 194,782 B (unchanged by this phase); admin 810,013 B of 830,000 B (+1,825 B on Phase 3's 808,188 B).
- **Where it differs from the design, and why:**
  - Period is read, not a choice: it follows the date and the fiscal year (`periodOf`), as it always has; a choice would let a session count in
    another quarter than its date.
  - Start time keeps its star: a session's id is built from it, so it is required, as before.
  - The end time is fixed with the start while the session runs; the data layer would take a new end, but Prompt 49's rule (a running
    session's date and time are fixed) is kept whole.
  - "Past sessions" counts the client's ended sessions; the design's "Past sessions shown" counts a list that shows only past ones, which the
    code's list does not (it shows the live and upcoming ones first).
  - The roles' notes list the three team roles and "Admin · Manage client setup (given under People)": an Admin is not a team role.
  - The trail's separators are the shared Breadcrumb's (`›`), as on every other page.
- **Not seen in a browser yet:** the Team access drawers. The local server's PIN gives a legacy admin, who may not pick a team, so they show
  only to a signed-in Admin; `scripts/test-team-access.js` holds their rules, and Phase 8's amended `client-sessions.spec.ts` will drive them.
- **Browser specs to amend in Phase 8,** besides §13 and §14's: every spec that names the old tab cards ("Session and team", "Brand"), the
  Back to clients link, the in-page session form ("Add a session to", "Create session", its heading's focus), the Team list (`client-team` as a
  list of rows, "Add a team member to") or About this client: `a11y`, `admin-content-sharepoint`, `admin-content`, `admin-explains`,
  `admin-full-width`, `admin-related`, `admin-smoke`, `admin-today`, `admin-wide`, `brand-smoke`, `brand-studio-sharepoint`, `brand-studio`,
  `client-sessions`, `content-brand`, `contrast`, `design-compare`, `flow`, `live-display-sharepoint`, `motion-switch`, `participant`,
  `reporting-settings`, `review-9b`, `role-scoping`, `sample-pictures`, `today-pickers` (`.spec.ts` each), and `admin-local.ts`.

## 17. Phase 5: Activities for each session (the record)

- **What it is now** (design pages 21 to 31): the head is "Activities", one line, the Session picker and Add activity. The picker lists the
  client's sessions as Sessions orders them ("4 Dec 2026 · Live session", "15 Jan 2027 · Upcoming", with the time when two share a day) and the
  Client template last; it opens on the session the address names (`?session=`, written by View activities and by the picker; `template` for
  the template), else the live session, else the first that has not ended, else the template. Under it: the choice's confidence check
  ("Confidence check is on", with Open its question, Preview and Delete; or the amber "No confidence check" with Add confidence check), then the
  Activity order card (count "2 activities · 2 live", Reorder; each row its place 01, title, questions, description and Live or Off) beside the
  selected activity (its place, title, Preview, Edit activity, Delete activity, Duplicate in "···", the Live switch and its sentence, then
  Questions (n) with Add question and each question's place, words, kind, Edit and Delete). Under both: the participant look and Open brand,
  and Save to client template (a session) or Copy from another client (the template).
- **The rules** are `lib/admin/activities-view.js` (new: `sessionChoices`, `pickSession`, `ownedActivities`, `ownedCheck`, `moveInOrder`,
  `movedWords`, `orderChanges`, `orderSummary`, `savedOrderWords`, `deleteActivityLead`, `templateSavedWords`) and
  `lib/admin/session-activities.js` (`addCheckActivity`, new: a check for the template or one session, which that session lists and asks),
  with `scripts/test-activities-view.js` (written first and seen failing).
- **Drawers and dialogs:** Add and Edit activity are a drawer (`ActivityFormDialog.svelte`, now on the shared Drawer; "Next: add questions" on
  Add, "Live activity" on an edit of a live one). Add and Edit question are a drawer holding the same editor (`QuestionEditor.svelte`, `framed`:
  no card of its own, its heading for screen readers), so every question type is edited there as before. Reorder is a dialog
  (`ReorderActivities.svelte`): Move up and Move down change a draft, the line says "X moved from 02 to 01.", the foot says "No changes yet" or
  "Unsaved changes", and Save order writes the rows whose place changed, once; the toast says who is now first. Delete activity and Delete
  question are dialogs with the item in a grey box and, for a live activity, what participants will see; the warning about recorded answers
  is kept as a point.
- **Seen in a browser** (local server, 1360 px): the picker opening on the address's session; Reorder (two writes, both to the session's own
  rows); the question drawer (Edit and Add, Escape back to the row's Edit); Delete question and Delete activity dialogs; Copy the client template
  into a session that owned none; Save to client template (new template rows written; the old rows a session listed became that session's);
  the template's view and its Add activity drawer. No console errors.
- **Requests:** opening Activities reads nothing new. Choosing another session reads the activities once (a session planned since the view
  opened has rows Content did not read). The picker's sessions come from Sessions & team's own read when it has run, else from Clients' read.
- **Bundle:** participant 194,782 B (unchanged); admin 816,171 B of 830,000 B (+6,158 B on Phase 4's 810,013 B; 13,829 B left for Phases 6
  to 8).
- **A fix to Phase 4:** Clients' address follower wrote the workspace's address again without `?session=`, so View activities lost its
  session at once; it keeps it now (`clients-state.svelte.ts` `follow`).
- **Where it differs from the design, and why:**
  - The design draws no place for Save to client template (the owner's decision 5) or Copy from another client: they sit under the cards, the
    first on a session's view, the second on the template's (Copy activities writes into the template, Phase 3).
  - "Copy the client template" is added to a session's empty card when the template has activities and the session has not ended: sessions
    planned before version 10 (and the local seed's) own none, and would otherwise show nothing to edit.
  - Duplicate is kept, in the selected activity's "···" menu; the design drops it.
  - The confidence check banner carries Open its question (its question is edited like any other), Preview and Delete; the design draws the
    words only.
  - The question kind keeps the code's words ("MCQ", "Poll", "Survey feedback") and its icon; the design writes "Multiple choice".
  - The template's view says so in its line ("The activities each new session of Domino's starts with.").
- **Browser specs to amend in Phase 8,** besides §13 to §16's: every spec that drives the old Activities view (the row's arrows, Preview and
  "···" menu, "Add an activity" and "Rename and describe" dialogs, the in-row question editor, `window.confirm` on delete, "Look:", the
  "N · title" questions heading, the Live switch on the row): `a11y`, `admin-calm`, `admin-content`, `admin-content-sharepoint`,
  `admin-related`, `admin-today`, `brand-smoke`, `brand-studio`, `brand-studio-sharepoint`, `confidence-check`, `content-brand`,
  `content-edit-in-place`, `contrast`, `design-compare`, `end-session`, `motion-switch`, `participant` and `sample-pictures` (`.spec.ts`
  each; some only open Activities on the way), checked again when Phase 8 runs them.

## 18. Phase 7: Guests & QR (the record)

- **What it is now** (design pages 38 to 44): the head "Guests & QR" with Paste a list and Add guest; the live banner (Live session, the client
  and the day, "Only the live session is available on participant devices.", Export CSV and Print QR sheet once there are guests); four
  counts (Guests, QR codes ready, Need a code amber above 0, Scanned); then, with no guest, "Add your first guest" with Add guest, Paste a list
  and "How guests and QR codes work", or the Guest list card: "N guests still need a code.", the pictures line, Refresh and "Generate N
  missing codes", a search (a name or a group) and the status filter (All QR statuses, No code yet, Unused, Scanned, Disabled), the rows
  (Guest, Group, QR status, Actions: Show QR, Generate QR or New visit code, Edit guest and "···"), rows with no code tinted amber, and
  "Showing 1–6 of 6 guests" with the pager. Recent app entries stays under it.
- **The rules** are `lib/admin/guests-view.js` (new: `chipWord`, `STATUS_FILTERS`, `filterGuests`, `needWords`, `generateWords`,
  `showingWords`, `liveWords`, `qrLine`, `deleteCodeLead`, `guestProblems`, `guestFields`, `guestChanges`, `deleteGuestCode`), with
  `scripts/test-guests-view.js` (written first and seen failing: 13 tests, two on the mocked SharePoint).
- **Drawers and dialogs:** Add and Edit guest are one drawer (Guest name, Group as a choice of the session's groups or "New group...",
  Industry of Deloitte's six, Region, the profile picture through the existing picture dialog, and the design's note). Paste a list is a
  drawer of its own. The QR code is a dialog (the code, "Unused · 7 Dec 2026 session", the link, Copy link, Download PNG, Print, Close, and
  "This code can be used once."). Delete QR code is a dialog with the design's sentence. "How guests and QR codes work" is a short dialog.
  Focus goes back to the row's button after each (the opener is disabled while the page is busy, so the dialogs' own return found nothing).
- **The "···" menu** holds Copy link, Download PNG, Print, Replace code, Disable or Enable, and Delete QR code (red); the first four and the
  last only for a code nobody has scanned. Print opens the one code in a window of its own; Print QR sheet is unchanged.
- **Seen in a browser** (local server, 1360 px): the empty state; Add guest's check (an empty name), then a guest with a new group, Industry
  and Region (all four written); Paste a list of five; Generate 6 missing codes; the "···" menu; Delete QR code (the code expired, the guest
  kept, the counts and the button following); the QR dialog, and Escape back to its Show QR; Edit guest (group and region changed, focus
  back on Edit guest); the filter and the search, and the row that says nothing matches. No console errors.
- **An icon added:** `search` (a lens), for the search field; `admin/icon-meanings.js` says "Search a list".
- **Requests:** none new. Edit guest is one PATCH of the fields that changed; Delete QR code one PATCH of the code.
- **Bundle:** participant 194,782 B (unchanged); admin 820,725 B of 830,000 B (+4,554 B on Phase 5's 816,171 B, after removing the old Guests
  rules from `styles/admin/guests.css` and `explains.css`; 9,275 B left for Phases 6 and 8).
- **Where it differs from the design, and why:**
  - Paste a list is kept (a drawer, beside Add guest and in the empty card); so are Replace code, New visit code for a scanned guest, Disable
    and Enable, Refresh and Recent app entries. The design draws none of them; nothing the page did is lost.
  - Delete QR code expires the code rather than removing its row: the codes are the record of who joined.
  - The "···" menu has no heading with the guest's name: the shared menu has none; its button's name says whose it is.
  - The list keeps 20 guests a page; the design's six rows show five.
  - The picture is chosen in the existing picture dialog (Choose file opens it), which makes it small before saving; the drawer does not say
    "up to 10 MB".
  - A guest who has finished says Completed and one switched off says Disabled, beside the design's three words.
  - An ended live session says "Ended session" in the banner, and no new code can be made.
- **Browser specs to amend in Phase 8,** besides §13 to §17's: every spec that drives the old Guests & QR (the side-by-side Add guest card,
  "Group and picture", "Add many at once", "Make QR codes", the old chip words "No code" and "Not scanned", the QR panel under the list,
  "Add picture" and "Replace picture" on the row, `.guests-grid` and `.guests-stats`): `admin-calm`, `admin-content-sharepoint`,
  `admin-explains`, `admin-guests`, `admin-review`, `admin-today`, `admin-wide`, `art-of-the-possible`, `design-compare` and `participant`
  (`.spec.ts` each), checked again when Phase 8 runs them.

## 19. Phase 6: Brand customization (the record)

- **What it is now** (design pages 33 to 36): the head "Brand customization" and "Customize the participant experience and check it at each
  device size."; two buttons, Assets and Appearance, that show one part or the other; Save stays the StickyBar at the foot (Revert to saved,
  Save brand; its words Saving..., Unsaved changes, All changes saved or No changes to save). Assets is "No assets uploaded" when there is no
  picture, then the hero badge, client logo and background as rows: the picture or "No image", its size and shape, its limit and "PNG, JPEG
  or WebP", Upload or Replace picture..., Remove in red, the background's focal point, and a Saved or Unsaved chip. Appearance is "No custom
  appearance yet" for the standard look, then Colours (primary, presets, accent), Logo plate (Light or Dark as chips, the page strip, or the
  standard blue swatch), Contrast checks (the table, the warnings as amber boxes, or "No custom colours to check"), Animations, and Reset to
  standard blue (only for a look of its own) with Copy brand from another client. The preview is a card, "Participant preview" with
  Read-only, the device and screen chips, the frame on a grey stage fitted to 400 px tall, and "iPhone · 390 × 844 px · Welcome · Standard
  blue. The real screen with sample content." The real-iPad card stays under it.
- **The rules** are new in `lib/admin/brand-studio-view.js` (`hasAssets`, `assetLines`, `footNote`, `colourName`, `previewCaption`,
  `barWords`), `lib/brand/brand-studio.js` (`customLook`, beside `resetColours`: `scripts/test-seeds.js` keeps the readers of a theme's
  accent to the brand libraries) and `lib/brand/brand-devices.js` (`fitToBox`), with `scripts/test-brand-view.js` (written first and seen
  failing: 8 tests).
- **A test re-recorded:** `scripts/brand-studio-markup.html`, the stand-alone markup `scripts/test-brand-studio-embedded.js` compares with,
  recorded again with `PMS_RECORD_MARKUP=1` for this deliberate change (it was Phase 17's). The stand-alone form is mounted nowhere in the
  app; the test still holds that embedded differs only in its head. Embedded, the heading is now the design's level 2 "Brand customization"
  (as Guests & QR's is), not the level 3 "Brand · <client>"; the test says so.
- **Words changed:** the real-iPad card says "the saved look of Domino's", not "Domino's's saved look" (a name ending in s). The head's
  status pill is gone; the StickyBar says the same, and a hidden copy keeps `data-testid="brand-status"` for `scripts/build-sample-pictures.js`.
- **Seen in a browser** (local server, 1360 px): Assets for Domino's (three pictures, Saved), the preview fitted, Appearance with the contrast
  table and three warnings; Reset to standard blue (the swatch, "No custom colours to check", Unsaved changes, the caption "Standard blue",
  focus on Copy brand); Revert to saved (back to #0B648F, "Back to the saved look"); Kroger's standard look with its pictures. No console
  errors from the page as loaded.
- **Requests:** none new; saving is Phase 17's.
- **Bundle:** participant 194,782 B (unchanged); admin 822,764 B of 830,000 B (+2,039 B on Phase 7's 820,725 B; 7,236 B left for Phase 8).
- **Where it differs from the design, and why:**
  - The primary and accent colours stay, in Appearance's Colours; the design draws only the plate and the checks, but without them there is no
    way to set a look.
  - Copy brand from another client copies the colours and the plate, never pictures (a file belongs to one client).
  - The background's limit is 350 KB (the design says 1 MB): it keeps the participant page quick on a visit's Wi-Fi.
  - The device sizes are the code's, the ones the participant page is checked at: iPad landscape is 1180 × 820 (the design's 1024 × 768).
  - "Sample preview" is not drawn; the caption says the real screen with sample content.
  - The real-iPad card and the Animations switch are kept; the StickyBar stays the full width of the page.
  - The screen chips wrap Finale onto a second line at 1360 px.
  - After Revert to saved the focus falls to the page, as it always has: the bar's buttons are switched off once nothing is unsaved.
- **Browser specs to amend in Phase 8,** besides §13 to §18's: every spec that drives the old Brand Studio (the head pill `brand-status`, the
  `.brand__devices` segmented control, "Choose picture for ...", the "Not set" chips, the Colours card, the caption "Welcome on iPhone: ...",
  the level 3 "Brand · <client>"): `admin-today`, `brand-smoke`, `brand-studio-sharepoint`, `brand-studio`, `content-brand`, `line-endings`,
  `motion-switch` (now inside Appearance), `participant`, `sample-pictures` and `session` (`.spec.ts` each), checked again when Phase 8 runs them.

## 20. Phase 8: the walk against the design, the specs, the gates (the record)

- **Product fixes found by the specs** (each with its test, written first where it is a rule):
  - Today's schedule and its client filter leave out an archived client's sessions, unless one is live (`daySchedule`'s `archived`,
    `filterClients`; `scripts/test-today-day.js` "leaves out an archived client's sessions, unless one is live"). The filter lists the
    clients by name (`today-pickers.spec.ts`).
  - Previous sessions' links are 32 px tall (D7's least), the 4 px above them folded in so the row keeps its height.
  - Today's side column is sticky again when it fits (`use:stickyIfFits` on `.today__side`, lost in Phase 2).
  - The session drawer asks before it drops a change (Close, Escape, Cancel and "Change the team in Team access"): it is modal, so leaving it
    is where the unsaved-changes guard belongs.
  - The workspace's main column is `minmax(0, 1fr)`: Guests & QR scrolled sideways at 683 px.
  - Brand's background row: a click on its picture sets the focal point again, as the large frame did (the number fields stay the way for a
    keyboard); Phase 6's row had only the fields.
  - Brand's preview stays in view beside Appearance again: the real-iPad card moved out of the sticky column into the grid's second row, under
    the preview (`BrandPreviewPanel`'s `part`). With both cards the column was 942 px tall at 1366 × 768 and scrolled away. The stand-alone
    markup `scripts/brand-studio-markup.html` was recorded again (`PMS_RECORD_MARKUP=1`) for this change alone: the aside ends after the
    preview, and a `brand__device-slot` follows it.
- **The switch's floor:** the design's switch is 48 × 24 px; the specs' target check takes 24 px for a switch (WCAG 2.5.8's floor) and 32 px
  for every other admin control.
- **Specs rewritten for the v2 screens** (the behaviour each pinned, in its v2 form, with a comment citing Prompt 52 and the design page or
  the owner's decision): `today-pickers` (the strip, the schedule, its filter, the empty day, the links, the chips' contrast), `today-settings`
  (the card does not fold; settings change before Go live, are locked while live and are read only on another day), `content-edit-in-place`
  (the question drawer: one editor at a time is now structural), and the Today, Clients, Activities, Brand and Guests steps of
  `admin-today`, `participant`, `review-9b`, `brand-studio`, `content-brand`, `a11y` (axe also on the four drawers), `contrast`, `keyboard`,
  `line-endings` (Today's line is one sentence, one line), `admin-explains`, `admin-guests`, `admin-sharepoint`, `flow` and `text-limits`.
- **Sessions own their activities (Phase 3) in the specs:** answers seeded by a spec name the session's own copies (`copyIdFor`); a fixture
  whose session lists the client's activities and owns none (as before version 10) is edited through the client template.
- **More product fixes from the later specs:**
  - D7's 44 px stays where D7 keeps it: Results', People's and the Live display's own buttons (`look-surfaces.css`, after `.btn`), and
    People's icon buttons. Phase 8a's sweep had made them 36.
  - The Live display's step numbers: Inter's taller line box reached the ring's curve, and the green ring sat 1.8:1 behind the number's box
    (`.step__mark` `line-height: 1`).
  - The empty schedule's "Add a session in Clients" link is 32 px tall, as the Previous links are.
  - Team's table scrolls sideways on a phone, so its box is a named region the keyboard can reach (`tabindex="0"`, axe's
    scrollable-region-focusable at 390 px).
  - The question editor's heading is an `h3` in the drawer and an `h4` inside a card (`svelte:element`): the drawer had skipped a level.
  - The Edit guest drawer shows the guest's new picture when it is saved from inside the drawer (`withVisitor`).
- **Session deletes (Phase 3):** deleting a session also deletes its own activities' questions and options (ids ending `~<session id>`);
  `session-delete.spec.ts` counts them and checks that everything else, the client's template included, is unchanged.

### The walk against the design (`design-compare.spec.ts`, pictures in `docs/design/REFACTOR-52-compare/`)

Each JPEG puts the PDF page on the left and the built page on the right, at the design's 1,360 px, each at half size. The build runs on the
mocked SharePoint with the sample clients, so names, dates and counts are the fixture's, not the PDF's. Pages 1, 2, 11, 16, 20, 32 and 37 are
header strips and have no picture. Whole-page pictures are taken from the top with toasts hidden (Playwright's `style` option: the page's
content security policy refuses an injected style tag). In a whole-page picture the sticky Save bar of Brand and the workspace's sticky
sidebar (the viewport's height) stop where the first screen ends. In a browser they stay in view.

**Fixed in the walk:**
- Page 6: the copy toast reads "Participant link copied" with "Ready to paste and share with guests." under it (it said "Link copied").
- Page 7: the QR dialog is "Participant QR code", with the session's name under it and the design's line, "Guests can scan this code with
  their phone camera to join." It said "Scan to join".
- Pages 28, 31 and 44: a confirm dialog's Delete button is the admin's danger red, #a32930 (7.0:1 with white), as the PDF's darker red. It
  was the participant page's "wrong" red, #e00000.

**Different on purpose** (each kept by an earlier decision, the owner's answers, or a feature the design does not draw):
- Today (pages 3 to 10):
  - The time zone is the viewer's own (India Standard Time here; the PDF's Central Time is an example).
  - Readiness lists every check it runs (Logo, Staff mode, Another client on this date), each with its own action, where the PDF draws one
    or two.
  - The settings show a warning mark on "How people are identified" while Staff sign-in is chosen.
  - Share session adds Room display (Copy display link, Open display), and, while live, "Live display in Results".
  - A live session's head has End session.
  - An ended session has Reopen.
  - A past day's session that never went live is "Not run", with "This session did not go live".
  - The empty day keeps "Add a session in Clients".
- Pages 1 and 11 in the PDF are drawings of the earlier design, behind the strips. Nothing is built from them.
- Clients (pages 12 to 15):
  - The sample clients carry the "Sample content: confirm with the client team" note and Mark as confirmed (Prompt 45). The PDF's footer,
    "Both clients confirmed on …", appears once both are confirmed.
  - Each row keeps the "···" menu (Archive).
  - The Add and Edit drawers keep "Participants see this name on their screens.", More details (short name, event title, subtitle), and the
    slug locked once the client has sessions.
- Sessions & team (pages 17 to 19):
  - The first stat is "Past sessions".
  - Each session row keeps Edit (Prompt 49).
  - The Add session drawer keeps End time (owner decision 2), the period worked out from the date, and the line under Assigned team.
  - Add team member keeps "Choose a person" (only people added under People), Admin's "(given under People)", and "Email them about this"
    (Prompt 28).
- Activities (pages 21 to 31):
  - A planned session owns copies of the client's template (Phase 3), so a new session is not empty as page 21 draws it. The empty state is
    built and shows for a client with no activities.
  - "Save to client template" sits under the activities (owner's answer).
  - The confidence check strip shows its "No confidence check" form for the sample session.
  - The question drawer keeps every question type and its controls: Correct, move up and down, Remove, and Layout. The PDF draws only
    multiple choice.
- Brand (pages 33 to 36):
  - The sample clients have a custom look, so Appearance opens on Colours and the checks table rather than "No custom appearance yet".
  - The preview keeps the real participant screen.
  - "Check it on a real iPad" and "Preview an activity in this look…" sit under the two columns (Prompt 47).
- Guests & QR (pages 38 to 44):
  - The head keeps Paste a list.
  - Print QR sheet shows its count.
  - The list keeps Refresh and the picture count.
  - "Recent app entries" folds under the list.
  - The "···" menu keeps Replace code and Disable. It opens upward near the foot of the window.
  - The Guest QR dialog keeps the participant link field and Close. The PDF's "Sample code - not scannable" is the designer's placeholder.

**Not built, by the owner's decision (10 Dec 2026):**
- Pages 21 to 23 and 26 to 28 draw "Edit client details" in the workspace head on Activities only. The owner: Edit stays in the Clients
  list, and no workspace tab carries it, because only Super admins and Admins add or edit clients (`clients.manage`, yes for those two roles
  alone in `lib/access/access-matrix.js`).

### The gates (10 Dec 2026, on c740ed4 and cc4f0f1, the pages built from them)

| Gate | Result |
|---|---|
| `npm run check:svelte` | 591 files, 0 errors, 0 warnings |
| `npm test` | 2,763 tests; all pass once `docs/design/REFACTOR-52-compare/` is committed (before that, the documents check finds the folder missing) |
| `npm run test:bundle` | passes: participant 194,782 B, admin 823,411 B of 830,000 B, setup 923,512 B (gzip -9) |
| `npm run console:errors` | the console is clean on all three pages |
| `npm run docs:modules` | the module map is current |
| `npm run test:refactor` | 11 of 11. The participant's four pictures matched the "before" pictures unchanged. The admin group's seven (Setup is in that group) were recorded again for this branch: v2 redraws every admin screen, and Inter (Phase 1) is Setup's face. The pictures are local (`test-results/refactor-before/`). |
| axe | `a11y.spec.ts` passes in Chromium (the four drawers included); `admin-palette.spec.ts` passes in Chromium and WebKit |
| `npm run test:migration`, Chromium | 809 passed, 14 failed, all known: the 11 refactor pictures the main config has none of (see TESTING.md), `results-charts-greyscale.spec.ts` and `sharepoint.spec.ts` 42 and 84 (request counts), which fail the same way before this work |
| `npm run test:migration`, WebKit | 633 passed, 74 failed, 22 skipped. 45 sound tests, the 11 refactor pictures, brand-smoke, flow, one keyboard test and `sharepoint.spec.ts` 42 are the known list. `admin-calm` (1), `admin-related` (3) and `clients-empty-read` (3) fail the same way on 3aefb8f, before Prompt 52, built and run in WebKit. Three are timing: `art-of-the-possible` twice (each passed alone; axe read the guest screen while it faded in, and 3aefb8f did the same) and the finale's 11 s (missed by 13 ms). The last four came from this phase's specs and pass now: `design-compare` (Chromium's clipboard permission, now granted in Chromium alone), and `admin-palette` and `reflow` twice (the Guests helper took a workspace still on the page for the answer; it now waits for the redirect and the selected tab). |
| Firefox | does not start on this machine (known) |

## 21. The final report

**What each phase did:**
- **Phase 1 (52-1a to 52-1c):**
  - The v2 palette, measured from the PDF, in `styles/admin/tokens.css`.
  - Inter on the admin page and Setup, embedded, with no external request.
  - Rule D7: the admin page and Setup use the design's sizes.
  - The shell bar's pills, and the shared Drawer, Modal and Toast.
- **Phase 2:**
  - Today, a day at a time: the date navigator, the stats strip, the Day schedule with its client filter, readiness for the selected session
    only, Session settings locked while live, and Share session.
  - Clients as one card of rows, with search, two filters, the six industries, and Add and Edit client drawers.
  - Merged to `main` by the owner (PR 16).
- **Phase 3 (a colleague, merged here):** schema 10. Each session owns copies of its client's activities. A session has an end time, and a
  client and a guest have an industry and a region. Setup brings an older site up.
- **Phase 4:** Sessions & team: the workspace sidebar, counts, the live line, the session drawer with an end time, and Team access rows with
  Add and Edit access drawers.
- **Phase 5:** Activities for each session: the session picker (the client template last), the confidence check banner, the order card and
  detail, the activity and question drawers, Reorder saving once, and Save to client template.
- **Phase 6:** Brand customization: Assets and Appearance, asset rows with Saved chips, the preview card, and Contrast checks.
- **Phase 7:** Guests & QR: the live banner, four counts, and the Guest list (search, status filter, chips). Also the guest, Paste a list and
  QR drawers and dialog, and the "···" menu with Delete QR code.
- **Phase 8:**
  - Every admin button is 36 px, as D7 asks; Results', People's and the Live display's own buttons keep 44 px.
  - The specs in their v2 form.
  - The walk against the design (section 20), with its fixes.
  - The gates.

**Beyond the design** (kept so that nothing the page did is lost, or added by the owner's answers):
- Every readiness check with its own action.
- End session, Reopen, and "Not run" on Today.
- Room display in Share session.
- The sample-content note on Clients.
- The "···" (Archive) on each client row.
- More details in the client drawer.
- Edit on each session row.
- End time in the session drawer.
- "Email them about this" in the team drawer.
- Every question type in the question drawer, and Duplicate in an activity's "···" menu.
- Save to client template.
- The primary and accent colours, Copy brand from another client, the real-iPad card and the activity preview in Brand.
- On Guests & QR: Paste a list, Refresh, Recent app entries, and Replace code and Disable.

The full list, page by page, is in section 20.

**Contrast:**
- No colour the design writes words in is under 4.5:1 (section 3).
- The colours under 4.5:1 are decoration only: the Deloitte green #86BC25, the amber outline #B87500, the neutral #7D8C85 and the teal
  #0097A9.
- Phase 8 moved a confirm dialog's Delete from the participant page's #e00000 to the admin's #a32930 (7.0:1 with white), as the PDF draws it.
- It gave the Live display's step numbers 3:1 again under Inter.

**Bundle (gzip -9), before Prompt 52 and now:**

| Page | Before | Now | Change |
|---|---|---|---|
| participant | 194,196 B | 194,782 B | +586 B (schema 10's names, within the owner's 600 B) |
| admin | 729,071 B | 823,411 B | +94,340 B (Inter is about 67 KB of it); 6,589 B of room under the 830,000 B budget |
| setup | 852,597 B | 923,512 B | +70,915 B (Inter); no budget |

**Tests:**
- `npm test` grew from 2,609 to 2,763.
- The browser counts are in the gates above.

**For the owner:**
1. Results and People are not in the v2 set. They have the v2 colours, Inter and the bar, and keep their earlier layout. Should they be
   redrawn next?
2. Before pushing, test on the SharePoint site: QA-TESTING.md items 466 to 474 (schema 10 and Setup's upgrade, on a copy of the live site
   first) and 475 to 484 (the v2 admin look).
3. Pre-existing failures, unchanged by this work, that a later prompt could take up:
   - `sharepoint.spec.ts` 42 and 84 (request counts);
   - `results-charts-greyscale.spec.ts`;
   - in WebKit, `admin-calm`, `admin-related` and `clients-empty-read`.
