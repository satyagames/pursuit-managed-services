# Data flow

How data moves, from a tap on an iPad to an item in a SharePoint list, to a chart, to a file a leader opens. The lists are in
[SHAREPOINT.md](SHAREPOINT.md); the code of each step is named in [MODULES.md](MODULES.md). Request counts are the ones the tests pin
(`scripts/test-participant-waits.js`, `scripts/test-participant-storage.js`, `scripts/test-admin-today.js`, `scripts/test-live-display.js`).

## The whole picture

```mermaid
flowchart LR
  iPad[Participant page<br/>index.html] -->|answers, one item per visit| Answers[(PMSParticipantAnswers)]
  iPad -->|visit| Visits[(PMSParticipants)]
  iPad -->|scan| Codes[(PMSGuestQRCodes)]
  iPad -->|one row per tab| Log[(PMSVisitLog)]
  Admin[Admin page<br/>admin.html] -->|clients, activities, questions, answers offered| Content[(PMSClients, PMSActivities,<br/>PMSActivityQuestions, PMSAnswerOptions)]
  Admin -->|Go live| Settings[(PMSAppSettings)]
  Admin -->|guests, codes| Codes
  Settings -->|what is live| iPad
  Content -->|today's client and activities| iPad
  Answers --> Tally[results-tally.js] --> Model[results-chart-model.js]
  Model --> Charts[Results and Live display charts]
  Model --> Summary[export-summary.js] --> Files[Leader report PDF, summary pack PDF/PPT, CSVs]
  Setup[Setup page<br/>setup.html] -->|creates lists, version, admins| Settings
```

Every arrow into a list is a REST request from the browser, with the person's own sign-in, through `lib/data/dataService.js` (the data layer's door; behind it
`lib/data/core.js` is the only module that fetches, beside the settings reader). On the local server the same calls go to `server/` instead, which keeps the same records in JSON files.

## A page starts

```mermaid
sequenceDiagram
  participant P as Page
  participant F as Its folder
  participant S as SharePoint REST
  P->>P: support.ts: a recent browser? (else the notice)
  P->>F: GET pms-config.txt (8 s, no cache)
  F-->>P: settings (404 = none; anything else wrong = stop, PMS-CFG-002)
  P->>P: start.ts: which site and lists are mine? (else stop, PMS-CFG-001/004)
  P->>S: round 1: PMSAppSettings item default (and who is signed in)
  Note over P,S: SchemaVersion read here: missing/older/newer stops the page (PMS-LST-010/011/012)
  P->>S: round 2, one $batch: the client, the session, its activities, the session's visits
  P->>P: first screen (Welcome, or "not live", or the ended notice)
  P->>S: after it: the visit log row, the resume stamp, the write token and list types (fetched ahead)
  P->>S: and the questions and options of every enabled activity, held for the page's life
```

**The client's Animations switch** comes with the client in round 2 (ThemeJson `motion`, Phase 15): no request of its own. An open page applies a change at
its next boot (a reload, or the boot that a restart or a change of what is live makes). Admin writes it on the client as it is at that moment (read with its
ETag, written with If-Match). The motion level a device settles on is kept for the tab's session only (`pms.motion`).

**Two rounds and 6 requests to the first screen** on the staff link (8 at most, plus the settings file), in `lib/participant/boot.js`. Nothing is kept
between page loads: browser storage holds only answers not yet saved (`cec-answers:<track>`), this tab's visit-log keys and the sound choice.

## A participant answers

```mermaid
sequenceDiagram
  participant Q as Question screen (pager)
  participant D as participantData.ts / answer-store.js
  participant S as PMSParticipantAnswers
  Q->>D: recordAnswer (a graded question at its FIRST pick)
  D-->>Q: returns at once (Next never waits)
  D->>S: save in the background: ONE request, the whole answer list, blind (no read, no If-Match)
  Note over D,S: one request in flight per device; answers given meanwhile ride on the next
  Q->>D: flushActivity (the activity's last step)
  D->>S: waits for every save; retries with backoff, at least as long as Retry-After asks
  D-->>Q: done, or SaveFailedError after 3 tries (nothing lost: the screen offers Retry)
```

- **One item per visit** (`AppId` = the visit's id). The first save creates it; a create that meets an existing item reads it, merges and updates.
- **A first answer is never rewritten**: `correct` means the first try was right; a wrong first try with tries left is an open question.
- Unsaved answers are mirrored to `sessionStorage`, so a reload finishes saving them. A written answer is 1,000 characters at most; a whole record
  60,000.
- **A first QR scan** is 8 requests (9 for a session's first device): the code and the settings beside the write token; one `$batch` of the session,
  client, activities and the guest; the new visit beside the activities' content; then the claim, ONE write with `If-Match` on the code's version,
  so only one device can win. The loser removes the visit it wrote.

### The confidence check, Before and After

Prompt 20. When the live session's `ConfidenceCheck` is Yes and the client has a check (an activity of `Kind` `confidence-check` with a question),
`nextStep()` in `lib/participant/confidence-check.js` decides each move: the boot (a resumed visit), Welcome, the hub, the pager's last activity and
Thank you all ask it. Before (`#/check-in`) comes first; the hub sends a visit without it back there. After (`#/check-out`) comes when the last
activity is finished, or when Finish is pressed on the hub of an any-order session; an ended session asks none. Each answer is one more record in
the visit's own item (`<questionId>@before`, `<questionId>@after`), saved by the same store as every answer; the check's question and options are
the client's activities' content, read with them, so no request is added. Thank you shows "Your confidence moved up / stayed the same / moved
down" once both exist. A restart at an activity drops that activity's answers and After (on the device and in the list); from the very beginning,
everything. On the facilitator's side the session's results carry `confidenceCheck` (`buildResults`), from the answers and activities already read.

## The facilitator

```mermaid
sequenceDiagram
  participant A as Admin page (Today)
  participant S as SharePoint REST
  participant P as Open participant pages
  A->>S: load: write token, then $batch (settings, clients, sessions, activities), the columns check, the picked client's content: 4 requests
  A->>S: Go live: activateClient (the session <slug>-<date>, unique AppId), then read PMSAppSettings back
  A-->>A: "Verified: participants now see <client>" only if that read says so
  P->>S: each page's next look (every 20 s waiting, ±20%) sees the new session
  P->>P: back to Welcome of the new client
  A->>S: End session: the session's Status = completed, unscanned codes retired
  P->>S: next look: "This session has ended. Thank you. Your answers are saved."
```

Results and the Live display read the same answers: `readLiveFeed` (one `$batch` of the session, its visits, every answer and its activities) every
12 seconds on the Live display, and `readSessionResponsesChecked` on Results, which names an item it cannot read instead of stopping
(`lib/results/unreadable.js`). Both count with `lib/results/results-tally.js`; `lib/results/results-chart-model.js` turns the tally into what a chart
shows (shares, headlines, the correct answer, a scale's average, a ranking's support score, the words that came up most). Names come from
`lib/results/participant-names.js` and are on the admin view only: the wall (full screen, and `#live-display/<id>/wall`) is given none.

**The order Results reads in** (Prompt 59; `lib/admin/results-state.svelte.ts`). Opening Results on SharePoint is 12 requests, four answers
deep:

1. The settings item beside one `$batch` of the sessions and the clients. The list of sessions is drawn from it.
2. For the first session of the page (and the live one when it is on the page), side by side: its results (`getSessionResults`: the session,
   its visits and answers, then its activities, then their questions and options) and the QR codes of those sessions. A live session is
   opened by `openLive` (`lib/admin/live-session.js`): the session, then its activities and client beside its first feed, then the questions.
3. One more request (two lists) only when somebody's name is not on their visit.

A session's card is drawn when its own results and the codes are in. What was read is kept in the page's memory under the person's reach:
a return to Results draws from it at once, then reads the list again and every kept session that has not ended. Refresh reads everything;
Lock forgets it.

The files: the leader report reads the session in 4 requests (`lib/exports/leader-report-data.js`), counts with `lib/exports/leader-report.js` (the
counting rules it prints on its last page), lays out with `lib/exports/leader-report-layout.js` (its page frame in `leader-report-frame.js`, one part a section) and draws with jsPDF. The Live display's summary pack
(PDF and PowerPoint) and Summary by activity (CSV) are `lib/exports/resultsExport.js`, from the same chart model and `lib/results/export-summary.js`.
All of them are made in the browser on demand and stored nowhere.

### Deleting a session's data (Results, Phase 16)

```mermaid
sequenceDiagram
  participant R as Results (admin page)
  participant D as lib/admin/session-delete.js
  participant S as SharePoint REST
  R-->>R: Delete session...: the warning, from the card's own numbers (no request)
  R->>D: Delete permanently: deleteSessionData(id, expected numbers)
  D->>S: listItemKeys for each list of SESSION_OWNED (one read each, another per 200 items), the answers for the numbers
  D->>S: PMSAppSettings, last, just before anything is removed
  D-->>R: refused: a live session, or numbers that changed (the dialog shows them and asks again)
  D->>S: deleteByKey, one request an item, paced (3 at a time): answers, visit log, iPads, guest list, guest codes
  D->>S: the session item, only when everything else is gone
  D-->>R: { deleted, left, leftovers, refused }: the card goes, or stays with "Stopped: N items are left" and Try again
```

The lists and their order are `SESSION_OWNED`; nothing else is read for writing, and the client, its content, the admins and the settings item are never
written. A participant page open on that session is at Welcome already (a session that can be deleted is not the live one); a printed guest code of it
is no longer recognised; the Live display open on it says "That session no longer exists."

## Signing in to the admin page (Prompt 21)

The admin page, on SharePoint, once its lists are this build's version (Phase 1 of Prompt 21; [RULES.md](RULES.md) has the rules):

1. **Who is this?** `resolveAccess()` (`lib/access/resolve.js`) asks the data layer (`readSignedInPerson`, `lib/data/access-reads.js`) for the
   signed-in account (`/web/currentuser`: its name, email, login name, whether it is a site collection administrator, its groups) and the site's
   owners group, in one `$batch`. The person's key is their email in lower case.
2. **Their row and roles**: `readAccessRows(key)` reads the `PMSUsers` item whose AppId is the key and the `PMSRoleAssignments` items whose
   `UserKey` is the key, two indexed reads in one `$batch` (one by one where the site will not batch). The answer is kept for the page.
3. **Which screen**: `signInStep()`. The site owner enters as a Super admin (a banner until a Super admin row of their own exists); a listed,
   active person with a current role enters, with no PIN; a disabled person, or one with no current role, sees No access
   (`admin/NoAccess.svelte`); anyone not listed gets the PIN screen as before, and a PIN unlocks the Phase 20 admin page (the legacy admin). If
   the reads fail, the PIN screen too. On the local server nobody is signed in: the PIN.
4. **Every write after that** is asked of the page's write guard (`lib/access/guard.js`, installed with `dataService.setAccessGuard`) inside the
   data layer before it is sent. A refusal is `AccessDenied`, in words, and nothing is sent. Lock (PIN only) takes the guard away.

Setup's People and access reads `PMSUsers` and `PMSRoleAssignments` whole (`listAccessRecords`) to list the Super admins, and writes through
`lib/access` (`makeMeSuperAdmin`, `migrateAdmins`): a person's row, their roles, and a line in `PMSAuditLog` for each.

## People (Prompt 21, Phase 2)

The admin page's People tab, for a person whose access allows it ([RULES.md](RULES.md) has the rules):

1. **Open**: `listAccessRecords` reads `PMSUsers` and `PMSRoleAssignments` whole (pages of the lists' own size), and `listClients` and `listSessions`
   read the clients and sessions: four reads, once. The list, its filters and its pages are worked out in the page (`lib/access/people.js`).
2. **Add user**: each pause in typing sends one `clientPeoplePickerSearchUser` (an earlier one still in flight is aborted); a choice, or a typed
   email, becomes `addPerson()`: one `PMSUsers` item (a duplicate is 409, "in the list already") and one `PMSAuditLog` line. No role is written.
3. **A person's page** reads `PMSAuditLog` whole once, for the history. **Give access** is `grantRole()` (one `PMSRoleAssignments` item, one audit
   line); **Remove** is `removeRole()`; **Turn access off** and an extra are `updateAccessRecord()`. Each of these first reads both access lists
   (`lib/data/access-people.js`) and asks the guard's `record()` check, which refuses your own roles, the last Super admin and an Admin touching a
   Super admin or Admin row, before anything is sent; then it writes, then writes its audit line, and the list is read again.

## A client's sessions and team (Prompt 21, Phase 3)

A client's page (Clients, **Sessions and team**) and Today's start ([RULES.md](RULES.md) has the rules):

1. **Open**: one `readLists` of the settings item and the client's sessions (by the indexed `ClientId`; one `$batch` on SharePoint), beside
   `listAccessRecords` of `PMSUsers` and `PMSRoleAssignments` read whole: three reads, once, and again after each change.
2. **New session**: `planSession()` writes one `PMSClientSessions` item under the id the page gave it, listing no activity
   (`<slug>-<yyyy-mm-dd>-<hhmm>`, with the period and the order in the day worked out in the page); a 409 (a duplicate) is tried again as `-2`, `-3`.
   Then it gives the session its own activities (Prompt 52, Phase 3): the client's template and its questions and options are read (one `$batch`),
   each row is written again under a new id (`<id>~<session id>`, the activities with `SessionId`), paced, and the session's `SectionIds` is
   written last, in one `MERGE`. Two activities with 30 questions and options between them are 39 requests where they were 3. A copy that fails
   removes what it made and the session.
   It needs `clients.manage`: the write guard refuses anyone else before anything is sent.
3. **Client team**: Add is `grantRole()` for each place (one `PMSRoleAssignments` item and one audit line each); Remove is `removeRole()`, which reads
   both access lists for the guard's `record()` check first, as on People.
4. **Today, a planned session**: Go live is `goLive({ sessionId })` (Prompt 72; `startSession()` until then): the settings item read (the limit of live sessions), the session with its version and its client, one indexed read of the sessions that are live (the limit), and one conditional write of the session's own row (`IsLive`, `LiveSince`, `LiveUntil`). No other session is touched and the settings item is not written
   (`events.run`), then one read of the settings item to prove it. A session keeps the activities it was planned with: nothing is added at Go live (Prompt 52, Phase 3). With nothing planned for the client that day, Go live is `activateClient()`, which makes the
   session and gives it its copy of the template, as planning does.
   One session is live at a time: the settings item names one.

## What a scoped role reads (Prompt 21, Phase 4)

The admin page installs the write guard after sign-in (`lib/access/guard.js`); since Phase 4 the guard also checks reads and learns whose things are
([RULES.md](RULES.md) has the rules):

1. **Menu.** `tabsFor(access, tabs)` (the role matrix's) decides the tabs; the first one the role opens is the page it opens on.
2. **Today.** `loadToday` and `pollToday` read through `readerOf(api, access)`: for a global role `api.readLists`, as always; for a scoped role
   `scopedReader`, which turns the plain reads of clients, sessions and activities into `where` reads for the places held and does not send a read by id of
   a session it has not found to be readable. A live session the person does not hold is status 'elsewhere'.
3. **Content.** `AdminContent` sends `[appsettings, clients, sections]` for a global role (three plain reads in one `$batch`) and the same lists by `id` and
   `ClientId` for a scoped one; each view is `edit`, `view` (read only, `ViewOnly`) or `none` for the picked client (`contentModes`).
4. **Guests and QR.** A scoped role first reads its sessions (`readQueries`), which teaches the guard whose each is; the session picked (Prompt 66: upcoming,
   live or the latest ended; the live one only before) and its roster, codes, visits and answers are then read by session. A session that is not theirs
   throws `AccessDenied`, which the screen says in words. A guest or a code is written for an upcoming or live session only (`guestSession`).
5. **Results.** `readBasics` lists the sessions and clients for a scoped role by `readQueries`, filters the sessions to the ones the role may see
   (a period of Leadership by date), and reads the codes of those sessions fifteen to an address; a global role reads `listSessions`, `listClients`
   and `listQrTokens` as always.
6. **The guard.** Every `readLists`, `listItems` and `queryItems` asks `guard.read(list, where)` first (nothing is sent when it throws) and tells
   `guard.learn(list, rows)` what came back. A global role is asked nothing.

## The Leadership dashboard (Prompt 21, Phase 5)

The dashboard reads totals, never answers ([RULES.md](RULES.md) has the rules):

1. **When a session ends.** Today's End session ends it (`endSession`), then `writeSummary` (`lib/admin/session-summaries.js`) reads the leader report's
   records of that session (`readLeaderReportRecords`: the session, its activities, tracks, visits, roster, questions, options and answers), builds the
   report (`buildLeaderReport`), takes the summary from it (`summaryOf`) and writes one item of `PMSSessionSummary` under the session's id
   (`saveSessionSummary`: made, or written over when SharePoint answers 409). A failure ends nothing.
2. **Rebuild.** For a person who may run sessions, the dashboard lists the ended sessions they may run (`readQueries` of the sessions) without a summary, and
   writes theirs one after another (`rebuildSummaries`), the same way.
3. **Opening the dashboard.** `getAppSettings` (the fiscal start month and the minimum sample), then `readDashboard`: the summaries (`readSessionSummaries`:
   whole for a global role; by `ClientId`, AppId or `Period`, fifteen to an address, for a scoped one) beside the clients (`readQueries` of the clients), two
   requests. The read check holds a scoped role to its places before anything is sent. Every figure is then worked out in the page
   (`dashboardOf`), filters included: a filter sends nothing. The figures are drawn then; for a person who may run sessions, the list of ended
   sessions with no summary (step 2) is asked for after, and only feeds the Rebuild notice (Prompt 59). A return to the dashboard draws
   from what was read (held under the person's reach until a write is sent) and reads behind it.
4. **Export.** Export report is a CSV made in the page from the figures; each session's Export (in a client's row) is that session's leader report, read
   as Results always read it.
5. **Delete session** removes the session's summary with its other data, before the session item.
- **Art of the Possible and pictures** (Prompt 23). A guest's ratings stay in the page and `sessionStorage` (`cec-matrix:`) and are written by Send, as one answer, through `participantData`. A guest's picture address comes with the guest record the QR scan reads and is kept for the tab (`cec-guest-picture:`), never on the track. Results reads the session's roster when Live results is opened, for someone who may see names with Hide names off, once a session.

6. **The shift by client and by session** (Prompt 22) is worked out in the page from the same summaries (`shiftOf`, `movedOf`, `pairedMeansByScale`): no
   request of its own.
7. **Reporting settings** (Prompt 22, a Super admin's): opening it reads the settings item (`getAppSettings`); Save sends what changed with
   `updateAppSettings` (the item, then its merge) and one audit line (`addAccessRecord`). A new start month first reads the sessions and the summaries
   whole (two requests, side by side) to count the stored quarters it would leave behind; **Move stored quarters** then writes each session's `Period`
   (`updateSession`), reads those summaries by AppId and writes each again whole (`saveSessionSummary`: made, refused as a duplicate, written over),
   and one audit line. Nothing is read or written for answers.
8. **About this client** (Prompt 22): Save sends what changed of Industry and Region with `updateClient` and one audit line; the suggestions come from
   the clients Clients has already read.

## Hide names and an access that changes while the page is open (Prompt 21, Phase 6)

1. **Hide names** sends nothing: the names a screen or a file prints are worked out in the page from what was already read (`withNamesHidden` over
   `nameParticipants`), so turning it on or off renames the Sessions cards from what they hold, and the next export is made with it.
2. **The access read again.** On opening a tab or coming back to the page, at most once every five minutes (`RECHECK_AFTER_MS`, ASSUMED), the admin page
   asks again who is signed in and reads their `PMSUsers` row and `PMSRoleAssignments` rows (`resolveAccess` with `refresh`: the requests of sign-in, three
   on SharePoint). A person who may still enter keeps working (a changed role changes the menu); one turned off is stopped, and every write after that
   is refused before it is sent. Nothing is read again on the local server, where nobody is signed in, or after a PIN.

## The access lists' permissions and History of changes (Prompt 21, Phase 7)

1. **Setup's self-test** reads, for each of `PMSUsers`, `PMSRoleAssignments` and `PMSAuditLog`, whether it has its own permissions and who holds which
   level (`/web/lists/getbytitle(...)?$select=HasUniqueRoleAssignments` and `.../roleassignments?$expand=Member,RoleDefinitionBindings`): six GETs, no
   item, nothing written. Setup's plan shows the steps; nothing sends them.
2. **History of changes** reads `PMSAuditLog` whole, once, as a person's history does (ASSUMED far below 5,000 lines), and filters it in the page.
3. **A session's answers and the Live feed** ask the page's read check before their first request (`askRead`): a scoped role's refused read sends
   nothing, as the plain reads already did since Phase 4.

## Brand templates (Prompt 54)

1. **The Templates tab** (a Super admin or an Admin) reads `PMSBrandTemplates` whole, once, as it opens (`listBrandTemplates`; a site without
   the list answers none) and orders the rows in the page, by industry and `SortOrder`. Saving a template with a new picture stores the picture
   first (`t-<id>-bg-<hash>` in the picture library), then the item, then removes the picture it replaced. Move, Hide, Show, Duplicate and Delete
   are one write of the list each (Duplicate also a read and a save of the picture) and one line in `PMSAuditLog`. No client is read or written.
2. **A client's Brand screen** reads the templates only when the client's look names a source (once, to say "no longer available"), and when
   **Use industry template** is pressed. Choosing a look writes nothing: it fills the draft. A template's picture, if it has one, is read
   then by its address (`readPictureBytes`, one GET); a starter's drawing is painted in the page. Either is held in the page until Save.
3. **Save brand, after a look was applied:** the held picture is uploaded under the client's own name, as any background is; then the client's
   item is written on the client as it is now, by `updateClientWith` for a person who may edit the brand, or by `applyClientLook` (the look's
   columns alone, after the write guard) for one who may only apply; then one line in `PMSAuditLog`. The participant page reads the client's theme as it always did, and never a template.
4. **Setup's Starter templates:** Check is one read of the list; Install is that read and one create for each missing look. Backup reads the
   list with the content lists in the same request.
5. **Setup's Refresh starter looks** (Prompt 62): one read of the list; then, for each starter look nobody edited, the data layer's update (a
   find and a write); for each missing look, one create. An edited look, an admin's own look and every client are not written. A second press is
   the one read.

## Copy activities from another client (Prompt 58)

1. **Opening the dialog** reads nothing: the clients and activities are the ones the Activities page holds. **Choosing a source** reads its
   sessions and activities in one batch (to find its latest session), then the questions and options of that session's activities in
   another; what the target holds is read, in a third, only for the activities it already has by name. Ticking and the Review step read
   nothing: the plan is worked out in the page (`planCopyInto`, `lib/admin/copy-into.js`).
2. **Copy** reads the target again (its client, its sessions, which say on their own rows whether they are live, and its activities, one batch) and refuses in words a
   live, started or ended session, an archived client, or a role that may not edit. Then, paced three at a time: for each activity to
   update, its new options, its new questions, its own row with the new list of questions, and the removal of what it had; for the new
   activities, the data layer's `copyActivities` (options, questions, the activity, switched off); last, the session's list of activities
   with the new ones at its end, and one line in `PMSAuditLog`.
3. **Nothing else is written:** not the source, not another session of the target, not the client template when a session is the target.
   The participant page reads the session's activities as it always did.

## Results by email (Prompt 75)

Results → Download → **Send by email**, and the Dashboard's **Send by email**: the step reads the allowed domains (one read of PMSAppSettings,
AppId `mail-domains`, on SharePoint) when it opens. A press of **Send** reads People once (`listAccessRecords` of PMSUsers and PMSRoleAssignments)
to say who cannot open the links, makes the chosen files in the browser, then `storeReportFiles` (staff door): the report library's folder and the
write token together, then one `Files/add` each into `PMSReportFiles`. Then, for each recipient, `sendMail`: one `$batch` of the log's two
indexed reads, one `SendEmail`, one PMSMailOutbox row; then one PMSAuditLog line for the press. For one recipient and one file that is about 1 + 2
+ 2 + 1 + 3 + 1 requests (with each list's columns once a page); for ten, 30 for the messages instead of 3 (`scripts/test-results-send.js` pins
the messages' part). **Open as Outlook draft** (the Download dialog's button, and the Dashboard's) makes the files and the `.eml` in the
browser and writes one audit line; nothing is stored or sent.
[MAIL.md](MAIL.md#results-email-prompt-75).

## How often each open page looks

| Page | Every | Notes |
|---|---|---|
| Participant, waiting (Welcome, hub, finale, "not live") | 20 s ±20% | ONE request (`readParticipantWatch`); 3 a minute against a budget of 4 |
| Participant, a question on screen | 60 s | |
| Participant, hidden tab | never | one look at once when shown again (not within 5 s of the last) |
| Today | 10 s | one `$batch` (the sessions marked live and every live session's participants), with one session live or ten; when the set of live sessions changed the screen loads again |
| Content, Guests and QR | 15 s | |
| Results | 15 s | the live sessions only: one request with one live session, two when several are live, never one a session |
| Live display | 12 s | one request; the structure (3 requests) every 5 minutes; 5.6 a minute against a budget of 6 |
| Any page, on the local server | 2 to 3 s | no throttle there |

A look that cost more than one request (a site that cannot batch) makes the next wait that many times longer. A failure doubles the wait up to 5
minutes; a 429 or 503's `Retry-After` is a floor (15 minutes at most). One timer per page (`lib/common/page-watch.ts`), never an interval.

## What a long list reads (Prompt 26)

People reads `PEOPLE_INDEX`, one batch (`lib/admin/list-index.js`); its chips, search and filters run over that in memory, and it draws five. Results reads `RESULTS_INDEX`, draws five shut cards, and reads a session (its answers, its codes, the names it needs) when its card opens; the first of a page opens by itself, and the live one too. An opened card stays in memory when the person pages away. Clients and Content draw at once from what the page last read, and read behind it. Every admin screen that reads a list does so through one loader (Prompt 51: `createLoader`, `lib/admin/loader.svelte.ts`, over `lib/admin/loader-core.js`): what is held first, the read behind it, and an empty first answer read once more after a short pause before the screen says it is empty (not for a role that reaches only some clients); its skeleton, error and empty words are drawn by `admin/ui/AsyncPanel.svelte`. A screen with a timer (Guests & QR, Results) keeps it; the loader does the first read and the reads it is asked for. The participant page holds the activities' content for five minutes, or until its watch reports a change.

## When things go wrong

| What happens | What the person sees | What is kept |
|---|---|---|
| Wi-Fi drops while answering | Nothing at first: Next never waits. Completion waits, then offers Retry. | Answers in memory and in `sessionStorage`; sent when the network returns. |
| SharePoint is busy (429, 503) | Slower; the timers back off. | Everything. |
| The sign-in expires, or SharePoint stops accepting it while a tab is open | Usually nothing: the ladder (below) renews it. If it cannot: the participant page says "Your sign-in has expired. Reload this page to sign in again."; the admin page and Setup show "Your SharePoint sign-in needs refreshing. Reload this page to carry on." with Reload and Details. | Unsaved answers, sent after the reload; on the admin page, unsaved work stays until the person reloads (the banner warns first). |
| A list refuses an account that is signed in (403 with the sign-in proven) | "Your account cannot read <list>. Ask the site owner for Contribute access to the PMS lists." | Everything. |
| The facilitator goes live with another client | The page returns to Welcome of the new client. | Saved answers stay in the old session, which is not ended. |
| The facilitator restarts a participant | The device drops the answers and rewrites its item (a save already on its way cannot bring them back). | Nothing of the earlier answers. |
| The session is ended | Welcome and the hub say it has ended; an activity under way is finished and saved first. | Everything. |
| A visit is removed in Results (only one with no answers) | "This visit is no longer on record." and what to do. | Nothing to keep. |
| One answer item is damaged (a hand edit) | Results, the Live display and the report name it and count the rest. | The rest of the session. |
| A QR claim's answer is lost | The device asks the code whose it is; "Try again" carries on with the visit it made. | The visit, in memory. |

## A refused sign-in: the ladder

Prompt 19 ([SHAREPOINT.md](SHAREPOINT.md#sessions-tokens-and-the-403) says why and what it cannot do). Every 401, 403 and sign-in page is classified
by `REFUSALS` in `lib/data/session.js`; a stale write token and a busy site are handled as before, a refused sign-in goes up this ladder in
`lib/data/core.js`, once for all the requests refused meanwhile. On the local server none of it runs.

```mermaid
sequenceDiagram
  participant S as Screen
  participant D as Data layer (core.js)
  participant R as SharePoint REST
  participant F as Hidden frame (session-renewer.ts)
  S->>D: a read (or a write)
  D->>R: GET .../items
  R-->>D: 403 "Access denied" (SPRequestGuid)
  D->>D: evidence: status, code, guid, list key, time since the last answer
  Note over D: single flight: every request refused now waits for this one recovery
  D->>R: Step A: pause 0.25 to 0.75 s, POST /contextinfo (a fresh write token)
  alt the sign-in works
    R-->>D: 200
    D->>R: the read once more (a write is not: the account may not)
    R-->>D: 200, or 403 again: a permission, said with the list's title
  else refused too
    R-->>D: 403
    D->>F: Step B: navigate to pms-config.txt (10 s at most), then remove it
    D->>R: GET /_api/web?$select=Id
    alt renewed
      R-->>D: 200
      D->>R: the request once more (a write too: refused whole, it never ran)
      R-->>D: 200
      D-->>S: the answer, nothing said
    else not renewed
      R-->>D: 403
      D-->>S: Step C: session-lost (401): the banner; 5 s cooldown
    end
  end
```

**The admin page also checks by itself** (`lib/common/session-keepalive.ts`): after 10 minutes with no answer, one `GET /_api/web?$select=Id`, at
once when the tab is shown again after that long, never while it is hidden; a screen that refreshes adds nothing.
