# Prompt 53 (proposed): Results and People in the v2 look

A plan, not yet built. It follows Prompt 52, which redrew Today and the Clients family from the designer's v2 set
([design/PMS-Admin-v2-designs.pdf](design/PMS-Admin-v2-designs.pdf); the record is [REFACTOR-52.md](REFACTOR-52.md)). The v2 set draws no page
of Results or People. Both already have the v2 colours, Inter and the bar, but keep the layout of Prompts 34 to 51.

## 1. Where they stand

**Results** (`migration/src/admin/ResultsTab.svelte`, two views):
- **Sessions** (`AdminResults.svelte`, state in `lib/admin/results-state.svelte.ts`):
  - a head with Dashboard and Sessions, Hide names, Refresh and the time of the last read;
  - three totals;
  - a list of sessions down the left, with a pager;
  - the chosen session on the right: its four counts, Live display, the charts by activity (`admin/charts/`, numbers from
    `lib/results/results-chart-model.js`, colours from `styles/results-tokens.css`), Downloads (`ReportExports.svelte`), People (folded) and
    Danger (Delete session).
- **Leadership dashboard** (`LeaderDashboard.svelte`, rules in `lib/results/dashboard-model.js`): Save this view, Reset, Export report,
  Reporting settings, the figures and their "i" notes, or "No session has ended yet".
- **Live display** (`LiveDisplay.svelte` and the `Live*.svelte` parts): the room's screen and its wall.

**People** (`AdminPeople.svelte`, `UserDetail.svelte`, `UserAdd.svelte`, `UserPicker.svelte`; rules in `lib/access/people.js`):
- a head with Check site access, History of changes, Add user and Give access;
- four fields (search, Client, Session, Status) and the role chips;
- a list of people as cards with Open;
- an opened person beside the list: their site access, Email them about this, the two global roles as switches, Access to clients and
  sessions with Give access, and History of changes.

D7 (DECISIONS.md, Prompt 52) keeps Results', People's and the Live display's own buttons at 44 px. Every other admin button is 36 px.

## 2. What the redraw takes from the v2 set (no new invention)

| v2 piece (design page) | Where it goes |
|---|---|
| The head: eyebrow, 32 px title, one line, actions right (p3, p12) | Results ("Session results"), Leadership dashboard, People ("Access management") |
| The stats strip (p3) | Results' totals and a session's four counts; the dashboard's headline figures |
| The schedule's rows: time, name and client, status chip, chevron, the selected row's green edge (p3) | Results' list of sessions |
| The list card: search, count and filters in its head, column heads, rows, pager (p14, p40) | People's list (name and email, roles as chips, scope, status, Open) |
| The workspace page: breadcrumb, title with its chip, meta line, a card per part (p17) | An opened person, and a chosen session |
| The drawer (p13, p18, p19) | Add user, Give access, Reporting settings |
| The dialog (p28, p44) | Delete session, Turn access off, Remove access |
| Chips: Live, Upcoming, Ended, roles in the two tones (p3, p17) | Session status in Results, roles in People |
| The amber and red strips (p4, p5) | Results' notices and Danger |

What stays: the charts themselves, every number and word they show, Hide names, the counting rules, the exports (PDF, PowerPoint, CSV),
the Live display and wall (the room's screen), the request budgets and every access check (`can()`).

## 3. Phases (each a commit, failing test first where it is a rule)

1. **Shared pieces.** The stats strip, the schedule row and the list card as shared parts in `admin/ui/`, taken out of `AdminToday.svelte`,
   `TodaySessions.svelte` and `AdminClients.svelte`. Nothing changes on screen (`npm run test:refactor` must stay 11 of 11).
2. **People, the list.** The v2 head, the list card (search and filters in its head, role chips as a filter row), rows with column heads, and
   the pager. The rules stay in `lib/access/people.js`.
3. **People, a person.** The person as a page of its own (breadcrumb, name with status chip, email as the meta line), with cards for Site
   access, Roles for all clients and Access to clients and sessions, and History folded at the foot. Add user and Give access become
   drawers, as Team access's are.
4. **Results, Sessions.** The head with Hide names and Refresh, the stats strip, the sessions as schedule rows (status chips, a client filter
   when there are two or more), and the chosen session as a workspace-like page: its counts, the charts card by activity, Downloads, People
   and Danger. The charts are restyled only where they sit (card, head, spacing), never redrawn.
5. **Results, the Leadership dashboard.** The head, the filters as one card, the figures as a stats strip with their "i" notes, the charts as
   cards; Reporting settings as a drawer.
6. **The walk, the specs, the gates.** Pictures of each screen beside its Prompt 52 neighbour (no design page to compare with), the browser
   specs in their new form, every gate in Chromium and WebKit, the record and the report, as Phase 8 of Prompt 52 did.

## 4. Tests that pin these screens (to keep, or amend with a comment citing Prompt 53)

- **Node:** `scripts/test-admin-results.js`, `test-leader-dashboard.js`, `test-users.js`, `test-results-chart-model.js` and the other
  `test-results-*.js` and `test-leader-report-*.js` suites. These hold rules and numbers, so the redraw should leave them unchanged.
- **Browser:** `users.spec.ts`, `people-wide.spec.ts`, `role-scoping.spec.ts`, `leader-dashboard.spec.ts`, `reporting-settings.spec.ts`,
  `results-order.spec.ts`, `results-restart-inline.spec.ts`, the `results-charts-*.spec.ts` set, `session-keepalive.spec.ts`, and the Results
  and People steps of `a11y`, `contrast`, `keyboard`, `reflow`, `admin-explains`, `admin-ui` and `admin-palette`.
- **Unchanged and guarded throughout:** names off the wall and exports (`results-charts-names.spec.ts`, `results-charts-wall-mutation.spec.ts`),
  the chart colours (`scripts/test-results-palette.js`), the request budgets, the participant page (no byte of it changes).

## 5. Cost

- **Admin page:** 823,411 B of its 830,000 B budget (6,589 B of room).
  - The redraw mostly replaces styles; the shared parts of phase 1 should save some of what they move.
  - Drawers and the person page are new markup. The estimate is +4 to +9 KB gzip in all, measured at each phase.
- **Participant page:** unchanged.
- **Setup:** unchanged.

## 6. The owner's answers so far (10 Dec 2026)

- **Status: waiting for the design.** The designer is drawing Results and People in Figma. Nothing is built until those screens arrive; this
  plan is then checked against them, and the design wins where they differ (section 2 maps only the v2 pieces known today).
- **Buttons:** 36 px, as on Today and Clients; the Live display keeps 44 px. D7 is amended in DECISIONS.md when Prompt 53 is built.
- **A person:** a page of its own, as a client's workspace is.
- **Budget:** the admin budget may rise to 840,000 B; growth is still measured and recorded at each phase.
- **Not answered yet:** question 5 below (whether the Live display, the wall and the exports stay out of scope).

## 7. Questions for the owner (asked before the design was commissioned)

1. **The design.** No v2 page draws Results or People. Should the designer draw them, or should Prompt 53 build them from the v2 pieces in
   section 2, with a picture of each screen for the owner's yes before its phase is coded?
2. **D7's 44 px.** Results and People keep 44 px buttons today (D7). Should they take the admin's 36 px with the redraw? The Live display,
   which faces the room, would keep 44.
3. **A person: page or drawer?** A person opened as a page of its own (as a client's workspace is), or in a wide drawer over the list?
4. **The budget.** The redraw may pass the 830,000 B budget by a few KB. Should it rise (for example to 840,000 B), or should the redraw find
   the room itself?
5. **Out of scope.** The Live display, the wall and the exports keep their look: is that right?
