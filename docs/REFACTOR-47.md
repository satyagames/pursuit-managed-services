# Prompt 47: Today picks a client and a session (no date picker)

Branch `pms-47`, from `pms-46` (29cb8af). The design is [docs/design/PMS-Admin-Updated-designs.pdf](design/PMS-Admin-Updated-designs.pdf),
replaced by the owner's new export (21 pages; pages 1 and 2 changed). Pages 1 and 2 were rendered with `scripts/render-pdf-pages.js` (this
machine has no `pdftoppm`) and looked at before any code was written. Admin page only: no change to the participant page, the schema or the
data layer's requests.

## 1. What the code did before

**Where Today derived the session.** `AdminToday.svelte` held a client (`clientId`) and a date (`date`, a native `<input type="date">`, today
by default). From them it derived:

- `legacyId`: `dataService.sessionIdFor(client, date)`, `<slug>-<yyyy-mm-dd>` (`lib/data/today.js`).
- `daySessions`: the client's sessions on that date (`daySessionsOf`, `lib/admin/session-plan.js`), and `target`: the one picked among them, else
  the first that has not ended (`daySessionPick`). A third native `<select>` appeared only when the client had a session that day other than
  `legacyId` ("09:00, Morning, 2 of 3 today, Planned", `sessionChoiceWords`).
- `targetId`: `target?.id ?? legacyId`. Readiness (`evaluateReadiness`, `lib/admin/admin-today.js`) took the client, the date and `target`;
  `loadReadinessInputs` read the questions, options and (guest mode) the roster of `daySessionPick(sessions, client.id, date, sessionId)`.
- `loadToday` chose the starting client with `startingClientId` (the client asked for, else the live one, else the first active by name) and read
  the readiness inputs in the same round (4 requests on SharePoint), `pollToday` refreshed AppSettings, the live session and its tracks
  (1 request; 2 when something else became live).
- `lib/admin/live-session.js` is the Live display's reader (Results); Today does not use it.

**Go live created a session.** Yes. With no planned session for the client that day, `goLiveWanted()` ran `goLive(api, { clientId, date })`,
which calls `activateClient(clientId, date)` (`lib/data/today.js`): it reads AppSettings, the client, the client's activities and the session
`<slug>-<date>`, and **creates that session** (status `not-started`, staff sign-in, sequential, the confidence check on when the client has a
check activity) when it does not exist; then adds new activities to it, retires unscanned codes of the session it replaces and writes AppSettings.
A planned session (an id other than `<slug>-<date>`) went live through `startPlannedSession` → `startSession(sessionId)` (`lib/data/planning.js`):
the same writes, without the create. Previous sessions' Continue and Make live used `makeSessionLive` → `activateSession(sessionId)`. Each is
followed by one read of AppSettings to prove it.

**Every caller and test that passes a `date`.** `loadToday(api, { date })`, `loadReadinessInputs(api, { date })`, `goLive(api, { clientId, date })`,
`evaluateReadiness({ date, today })` and `switchDialog({ date })` in `lib/admin/admin-today.js`; `goLiveWhy({ dateValid, date })` in
`lib/admin/today-view.js`; `daySessionsOf`, `daySessionPick`, `sequenceWords` in `session-plan.js`. Tests: `scripts/test-admin-today.js`
(`loadToday(page, { date: DAY })`, `loadReadinessInputs(..., { date: DAY })`, `goLive(..., { date: DAY })`, `evaluateReadiness`, `switchDialog`),
`scripts/test-today-view.js` (`goLiveWhy`), `scripts/test-sessions-plan.js` (`daySessionPick`, `sessionChoiceWords`). Browser specs fill
`#today-date` or choose in `#today-client` (a native select): `admin-today.spec.ts` (8 places), `admin-smoke.spec.ts`, `admin-wide.spec.ts`,
`today-settings.spec.ts`, `participant.spec.ts`, `keyboard.spec.ts` (types a client's name in the list and tabs past the date field),
`client-sessions.spec.ts` (picks the client's session in the third select).

**Every place that links to Today with a client or a date.** None. Nothing in `migration/src`, the README or `docs/` writes `#today?client=` or
`?date=`: Guests & QR's two "Open Today" buttons and readiness rows call `onNavigate('today')`, which writes `#today`. `admin-links.ts` holds
the participant link, the QR image and copy; it has no Today link. The router (`lib/admin/router.ts`) already ignores what follows `?` in a
hash, and `AdminApp.open()` rewrote the address to the bare `#today`.

**The stored shape of a session** (PMSClientSessions, `lib/schema/pms-schema.js`): `id` (AppId), `clientId`, `date` (YYYY-MM-DD), `startTime`
(HH:mm; empty for a session Go live made), `title` (the built-in Title; a title equal to the id is none, `sessionTitle`), `sequence`,
`period` (FY27-Q2), `plannedDate`, `status` (`not-started`, `in-progress`, `completed`; `in-progress` is written when a participant joins,
not by Go live), `endedAt`, `sectionIds`, `participationMode`, `activityFlow`, `confidenceCheck`. Live is not a status: it is the session
PMSAppSettings names (`activeSessionId`, with `activeClientId` and `activatedAt`). The team is in PMSRoleAssignments (a session's own grants)
or the client's.

**The one rule kept.** Go live starts exactly the session that is selected, with the same writes, access checks and request counts as before:
a selected session whose id is `<slug>-<date>` goes live through `goLive` (`activateClient`, which finds it and so creates nothing), any other
through `startPlannedSession` (`startSession`). No schema change.

## 2. What changed

- **`lib/admin/today-sessions.js`** (new, plain JS, `scripts/test-today-sessions.js`): the session's status and its words (`sessionStatus`,
  `statusWords`), the option words (`sessionName`, `whenWords`, `sessionOptionLabel`, through `nb()`), the Client groups (`clientGroups`), the
  Session options (`sessionOptions`), the default selection (`clientSessionDefault`, `defaultPick`), the remembered choice (`rememberPick`,
  `recallPick`: `todayPick` per person in localStorage, a memory map when storage is refused), the addresses (`todayParams`, `todayHash`,
  `linkPick`) and the listbox keys (`listboxMove`, `typeAheadIndex`). Who may run a session is asked of `can('events.run')` by the caller.
- **`admin/TodayPicker.svelte`** (new): the select-only combobox and its listbox, used twice. It takes the focus when its list opens (Safari
  does not focus a clicked button, so Esc and the arrows were lost there), and each opening starts its own type-ahead.
- **`admin/AdminToday.svelte`**: holds a client and a session id (no date); the head is the title, its two lines, the SESSION label with the
  pill at the right, the two fields side by side from 1100 px; the meta row, the session id and "X is already live for <date>" are gone ("Live
  since" is the pill's tooltip). `loadToday` takes `choose` (the selection a load lands on); a choice made while a load is reading now wins over
  what that load chose (the poll's reload used to put the old client back). The ready card offers End session only while the selected session
  is the live one, else Go live.
- **TodayGoLive and TodayStatus** (two components of `migration/src/admin/`) removed: their parts are in AdminToday's head.
- **`lib/admin/today-view.js`**: `goLiveWhy` takes the session ("Pick a session to go live."); the not-live second line is "Pick the client and
  session, check it is ready, then go live."; Previous sessions says Upcoming for a session not started (was Planned); `pickableClients` gone.
- **`lib/admin/session-plan.js`**: Clients → Sessions' status words from `sessionStatus` (Upcoming, Live, In progress, Ended) and its order
  (live, upcoming soonest first, then the newest); `sessionChoiceWords` gone (the third select it served is gone).
- **`admin/ClientSessions.svelte`**: Title starts empty, placeholder "<Client> session", help "Optional. Without a title, Today calls it
  <Client> session."; the date was already the next free day (`nextFreeDate`).
- **Links**: `todayHash` (passed on by `admin-links.ts`) writes `#today?session=<id>`; Guests & QR's Open Today for a session uses it, the other
  Open Today writes `#today?client=<id>` (the old form, still read). `AdminApp.open()` keeps a `#today?…` address instead of rewriting it bare.
- **Styles**: `.chip[data-kind='upcoming']` (amber outline) and `.chip[data-kind='live']` (green) in `look-surfaces.css`.
- **Tests**: `scripts/test-today-sessions.js` (32, written first and seen failing); `test-today-view.js`, `test-sessions-plan.js`,
  `test-admin-today.js` (a load that picks a session costs the same requests as one by date), `test-text-wrap.js` changed with the words; the
  request baseline of `test-admin-today.txt` amended for the new test only (`--amend --code`), none re-recorded.
  `scripts/migration-tests/today-support.ts` holds the specs' picker helpers; `today-pickers.spec.ts` is new; the specs that chose in the old
  select, filled the date or read the meta row now use the fields and the pill, and plan the client's session first where they go live.

## 3. Against the design (pages 1 and 2)

| What the design draws | State | Note |
|---|---|---|
| Title, two description lines | Done | Live: "The session is running." / "Changes apply to everyone straight away." (Prompt 45's words: nothing is locked, so not the design's "Settings are locked"). Not live: "Nothing is live yet." / "Pick the client and session, check it is ready, then go live." |
| SESSION label, pill at the far right | Done | Pill: Upcoming (amber outline), "Live \| N participants" (green), In progress, Ended; none without a selection; `role=status`. |
| Client field with a chevron | Done | A listbox with groups and chips (the design shows the closed field only). |
| Session field "Session name \| Date & Time" | Done | "Kroger session \| 7 Dec 2026, 11:00 AM"; a session without a start time shows the date only. Ellipsis in the field, wrapped in the list. |
| Fields side by side | Done | From 1100 px; stacked under it. 44 px high (the design's look is about 40 px: the admin's 44 px target rule wins). |
| Cards right under the header | Done | The one-live notice, when another session is live, sits under the fields and pushes the cards down. |
| Ready card: Check again and Go live / Check again and End session | Done | Check again stays enabled while live (the design greys it on page 2; the prompt keeps it on). |
| Decision box, Passed checks, Session settings, Share, Previous sessions | Done (unchanged) | As Prompt 45 and 46 left them. |
| Previous sessions' dates "10 Nov 2026" | Partly | Rows still show `2026-12-07` (Prompt 45's format); not in this prompt's scope. |
| Session settings "Settings can be changed until you go live." | Not done | Kept "Changes are saved as you make them." (decision D1 of Prompt 45: nothing locks while live). |

## 4. Data gaps

- **Participants of a session that is not live** are not read (the poll counts the live session's tracks only), so an upcoming or in-progress
  pill has no count; only the live pill says "N participants".
- **A session without a start time** (every session Go live made before this prompt, and the seed's) has no time to show: its option is
  "Name | 7 Dec 2026".
- **Upcoming is a status, not a date**: a session dated in the past that never started is still "Upcoming" on Clients and the pill; Today's
  Session list leaves it out (it lists dated today or later), so it is reachable through Previous sessions only.
- **The Admin role** has no Today in the role matrix (`events.run` is a Producer's and a Super admin's): unchanged.

## 5. Suggestions

- **A session not dated today**: Go live starts it with only the readiness warning ("<date> is not today"). A confirmation ("This session is
  for 9 Dec. Go live today?") would stop a wrong pick; not done, as the prompt asked.
- **Times**: Today says 11:00 AM, Clients → Sessions 11:00 (24 h). One clock in both would read better.
- **Previous sessions' dates** in words ("10 Nov 2026") as the design draws them, through `dayWords`.
- **Guests & QR's first Open Today** could name the live session (`todayHash`) instead of the client.

## 6. Sizes

| Page | Before (pms-46) | After | Budget |
|---|---|---|---|
| admin.html (gzip) | 719,973 B | 722,668 B | 730,000 B (raised from 720,000 B by the owner for this prompt; 7,332 B of room) |
| index.html (gzip) | 193,942 B | 193,942 B | unchanged |
| setup.html (gzip) | 817,302 B | 817,302 B | unchanged |

The prompt's "under 700,000 B" was already passed at the start (719,973 B). The 2.7 KB is the listbox, the selection rules and the pill; the
two removed components gave back less. The owner chose to raise the budget to 730,000 B (`BUDGET.admin`), and `PHASE_47` in
`scripts/bundle-budget.js` records the prompt: the participant page unchanged, the admin page 719,973 B to 722,668 B. Prompt 44's "no larger
than it found it", which held the live page until now, is kept as that prompt's record.

## 7. Tests

| Run | Result |
|---|---|
| `npm run check:svelte` | 531 files, 0 errors, 0 warnings |
| `npm test` | 2,452 of 2,452 (one earlier run had 1 failure, not captured, that did not repeat) |
| `npm run test:bundle` | 69 of 69 (the Prompt 47 case written first and seen failing, then the budget raised) |
| `scripts/test-today-sessions.js` | 32 of 32 |
| `npm run docs:check` | passes (37 unused exports, as before) |
| `npm run test:refactor` | 7 of 7 |
| Chromium specs | `admin-today` 14, `today-pickers` 4, `admin-sharepoint` 5, `admin-smoke`, `admin-wide`, `today-settings`, `review-9b`, `sample-pictures`, `setup-provision`, `keyboard`, `role-scoping`, `design-compare`, `client-sessions` 78, `participant`, `a11y` (axe with each list open: 154 screens and states, nothing found), `session-keepalive` 45: all pass |
| WebKit specs | `today-pickers` 4, `admin-today` and `admin-smoke` 13: all pass |
| Not run | the whole `npm run test:migration` (about 45 minutes, three engines; Firefox does not start on this machine) |

Request budgets: the Today load, the poll and Go live on a session that exists cost what they did (`admin-sharepoint.spec.ts`). Go live on a
client with no session, which made `<slug>-<date>` (one POST more), is gone: its specs now plan the session first and expect AppSettings alone.
A site with nothing live and no session at all loads one batch fewer (nothing is selected, so no client's questions are read).
The pictures beside pages 1 and 2 are `test-results/design-compare/p01-*` and `p02-*` (1360 px, and `-1440` at 1440 px), not committed.
