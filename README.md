# Pursuit Managed Services (PMS)

**An interactive session app for Deloitte client visits.** Guests answer short activities on iPads, a facilitator runs the day from a laptop and shows live
results on a projector, and leaders get a report of what the room said. It runs as three web pages in one SharePoint folder and keeps everything in
SharePoint lists: no server to run, nothing to install on the devices, nothing loaded from outside the tenant.

| | |
|---|---|
| **What it is** | A tool for running a hosted workshop or client visit: planned sessions, guided activities, live results, exports |
| **Who uses it** | Guests, producers (facilitators), admins, designers, leadership, and the developer who owns the SharePoint site |
| **Where it runs** | Three single-file pages (`index.html`, `admin.html`, `setup.html`) in a SharePoint document folder, using each person's own SharePoint sign-in |
| **Where data lives** | Eighteen SharePoint lists and one picture library on the same site (schema version 14) |
| **Built with** | Svelte 5, TypeScript, Vite, Tailwind CSS 4; tested with Node's test runner, Playwright and axe |

## How to read this document

| If you are... | Read |
|---|---|
| New, and not technical: you want to know what this is | [The idea in plain words](#the-idea-in-plain-words), [Who uses it](#who-uses-it), [A session from start to finish](#a-session-from-start-to-finish) |
| A producer, admin or designer who will use it | [What each page does](#what-each-page-does), [Roles and access](#roles-and-access), [Running a session day](#running-a-session-day) |
| An owner or leader who needs to trust it | [Data, privacy and security](#data-privacy-and-security), [Results and exports](#results-and-exports), [Quality and what is proven](#quality-and-what-is-proven) |
| The developer or site owner | [Architecture](#architecture), [SharePoint at a glance](#sharepoint-at-a-glance), [Run it and ship it](#run-it-and-ship-it), [Troubleshooting](#troubleshooting) |
| Changing the code | [Working on the code](#working-on-the-code), then [CLAUDE.md](CLAUDE.md) |

**Contents:** [The idea](#the-idea-in-plain-words) · [Who uses it](#who-uses-it) · [A session from start to finish](#a-session-from-start-to-finish) ·
[What each page does](#what-each-page-does) · [Question types](#question-types) · [Results and exports](#results-and-exports) ·
[Roles and access](#roles-and-access) · [Data, privacy and security](#data-privacy-and-security) · [Architecture](#architecture) ·
[SharePoint at a glance](#sharepoint-at-a-glance) · [Run it and ship it](#run-it-and-ship-it) · [Running a session day](#running-a-session-day) ·
[Quality and what is proven](#quality-and-what-is-proven) · [Troubleshooting](#troubleshooting) · [Glossary](#glossary) ·
[Working on the code](#working-on-the-code) · [Documents](#documents) · [Wish list](#wish-list) · [Licence and notices](#licence-and-notices)

---

## The idea in plain words

### The problem

A client visit is a few hours with a room of people. The team wants to ask them things, in a planned order, in the client's own look and words,
see how the room answers while it is still in the room, and leave the client with something they can read afterwards. Doing that with paper, a
survey link and a spreadsheet means no live view, no consistent look, answers scattered across tools, and a report written by hand the next week.

### The answer

PMS is one small system for the whole visit.

1. **Before the day**, a producer or admin sets up the client: its name, its look (logo, colours, pictures), its activities (the questions people
   will answer), its team, and the planned sessions with their date and time. Guests can be named, and each gets a personal QR code.
2. **On the day**, the producer opens **Today**, picks the client and the session, and presses **Go live**. Every guest's iPad moves to that client's
   welcome screen. Guests answer one question per screen, are told at once whether a graded answer was right, and see how far they have come.
3. **In the room**, the producer opens the **Live display**: charts that update as answers arrive, and a full-screen **wall** for the projector that never
   shows anyone's name.
4. **After the day**, leaders get a **leader report (PDF)**, a **summary pack (PDF and PowerPoint)** and spreadsheets (CSV) of every answer, plus a
   **Leadership dashboard** across clients and sessions, with a confidence index that shows how much the room moved.

### Why it is built the way it is

- **No server.** The three pages are plain files in a SharePoint folder. They talk to the same SharePoint site, with the browser's own sign-in, so
  access rides on what the tenant already controls, and there is nothing extra to host, patch or approve.
- **Nothing leaves the tenant.** No CDN, no external fonts, no analytics, no outside API. Pictures, fonts and libraries are inside the pages or the site.
- **Made for an iPad in a room.** One question per screen, large touch targets (44 px), text at least 16 px, portrait and landscape, a reload picks up
  where the guest was, answers are saved as they are given, and a flaky connection retries quietly.
- **Right for each client.** Each client has its own look, words and activities; the app's own look stays out of the way.
- **Honest numbers.** Every number on a screen, the wall, the PDF, the PowerPoint and the CSV comes from one place and counts each person's **first**
  answer only, so the files agree with the screen.
- **Privacy by design.** Names appear on the facilitator's screens only. The wall display and the files made for the room carry none, and a
  **Hide names** switch numbers everyone "Guest 1", "Guest 2" everywhere on Results and in exports.
- **The right person sees the right thing.** Five roles, each limited to the clients or sessions they were given, decided by one reviewed matrix.

---

## Who uses it

| Persona | In one line | Page and device | Mostly does | Never sees |
|---|---|---|---|---|
| **Guest** (participant) | A person in the room answering on an iPad or phone | `index.html`, any browser | Joins by a link or personal QR code, answers each activity, sees their own progress and a thank-you | Other people's answers, any admin screen |
| **Producer** (facilitator) | Runs the sessions of their clients | `admin.html`, a laptop | **Today** (go live, end), guests and QR codes, activities, Live display, results | People and roles; other producers' clients |
| **Admin** | Sets up clients and who works on them | `admin.html` | Creates clients and sessions, chooses each team; may add people when a Super admin allows it | Running a session; results |
| **Designer** | Makes a client look right | `admin.html` | **Brand**: logo, colours, hero and background pictures, previewed on real participant screens; may edit activities when allowed | Sessions, results, people |
| **Leadership** | Wants the outcome, not the machinery | `admin.html` | Reads **Results**, downloads the leader report and files, opens the Leadership dashboard | Anything that changes data |
| **Super admin** | Owns access in the app | `admin.html` | Everything above, plus **People** (add people, give and remove roles, turn access off), the history of changes, reporting settings, deleting a session's results | Nothing |
| **Site owner / developer** | Owns the SharePoint site | `setup.html` | Creates and checks the lists, makes the app's SharePoint groups, adds the PIN list, checks the site's health, and finds and removes data safely | Not a role in the app: the page is for whoever owns the site |
| **Facilitator with the PIN** (legacy) | An admin carried over from before roles | `admin.html` with a PIN | Today, guests, activities, results, as before; roles replace this once Setup copies the old list | People |

A person's role says what they may do **in the app**. Separately, they must be allowed into the **SharePoint site** itself. Both are set from the admin
page's **People** tab: see [Roles and access](#roles-and-access) and [docs/ONBOARDING.md](docs/ONBOARDING.md).

---

## A session from start to finish

```mermaid
flowchart LR
  A[Site owner: Setup<br/>lists, groups, first admin] --> B[Admin: add the client<br/>and its team]
  B --> C[Designer: Brand<br/>Producer: Activities]
  C --> D[Admin: plan sessions<br/>date, time, title]
  D --> E[Producer: add guests,<br/>make QR codes]
  E --> F[Today: pick client<br/>and session, Go live]
  F --> G[Guests answer<br/>on their iPads]
  G --> H[Live display and wall<br/>on the projector]
  H --> I[End the session]
  I --> J[Results: leader report,<br/>pack, CSVs, dashboard]
```

**The life of one session**

| Stage | What it means | Who moves it |
|---|---|---|
| **Upcoming** | Planned on the client's page with a date, a start time and a title. Its date, time and title can still be edited. | Admin plans and edits it |
| **Not held** | Was planned for an earlier day and never started (Prompt 68). A word on the screen only; Edit moves it to a later day | Admin plans and edits it |
| **Live** | Today's session: guests see this client's welcome screen. Only **one** session is live at a time; starting another replaces it for guests and ends nothing. A live session's title can be edited, its date and time are fixed. | Producer, on **Today** |
| **In progress** | Was started today, is no longer the live one (another took its place) and has not ended; its answers are kept. Go live continues it | Producer |
| **Left open** | Was started on an earlier day and never ended; its answers are kept. Nothing ends it by itself: a Producer or a Super admin presses **End session** on **Today** | Producer, Super admin |
| **Ended** | The session was ended: guests see "This session has ended. Thank you. Your answers are saved." Its results stay for reports. | Producer, on **Today** (it can be reopened) |

**What a guest experiences**

1. Opens the link or scans their QR code. The welcome screen is in the client's logo, colours and words.
2. Sees the **Activities hub**: which activities are done, started, ready or locked, and how far they have come. The producer chooses whether
   activities open one after another (sequential) or all at once (open).
3. Answers **one question per screen** with Next and Back. A graded question says right or wrong at once, offers one Retry, and reveals the answer
   after a second wrong pick. Progress is saved after every answer.
4. When every activity is done, a short **thank-you finale** plays (reduced for anyone with reduced motion), with their own totals.

---

## What each page does

The product is three pages built from one codebase. Each is one HTML file; `index.html` is the guests', `admin.html` the team's, `setup.html` the site owner's.

### Participant page: `index.html`

| Part | What it does |
|---|---|
| **Joining** | By the session link (staff sign-in mode) or a guest's personal single-use QR code (guest mode). A check-in QR can serve shared iPads. |
| **Welcome** | The client's logo, hero picture, colours and welcome line; "not live" and "ended" notices when there is nothing to answer. |
| **Activities hub** | What is done, started, ready, locked; progress; a moment of sound and motion when the next activity opens (the client's **Animations** switch and the device's reduced-motion setting turn motion down or off). |
| **The pager** | One question per screen, Next and Back, the right controls for each [question type](#question-types), graded feedback, one Retry, save as you go, resume after a reload. |
| **Confidence check** | An optional **Before** and **After** question set around the activities, so leaders can see how confidence moved. |
| **Art of the Possible** | A calm rating screen: the guest rates a client's sub-processes against criteria as Low, Medium or High. A grid across the width on a laptop or an iPad in landscape, one sub-process at a time on a phone or an iPad in portrait; a tap takes the next level, press and hold opens the choices; each level has its own colour, shape and letter. A guest may have a picture, shown only where a name may be shown. |
| **Finale** | The thank-you page: falling petals in the client's tints, a medal, "Thank you, name!", counts of activities finished, ratings given and answers right first time. Still and calm with reduced motion. |
| **Everywhere** | Works from a phone to a desktop, with the keyboard and a screen reader, in portrait and landscape. The participant page is held to a size budget and carries none of the admin page's libraries. |

### Admin page: `admin.html`

A black bar with the Deloitte mark and **PMS Admin**, a **Menu**, and the signed-in person's **role chip**. Pressing the chip opens the profile dropdown, **Your access**:
the person's name and role, their role assignments (role, where it holds, when it expires), what the role can do, **Copy role details**, and whom to ask. There are five tabs, and each person sees only the tabs their role
opens. On a laptop the page uses the whole screen.

| Tab | For | What is on it | Roles |
|---|---|---|---|
| **Today** | Running the day | A **day schedule** (Live now, Upcoming, Ended; each session's time range, such as "9:30 – 10:00 AM CT"), an **All clients** filter and a date navigator, four counts for the day; choose a session to see what is not ready; **Go live** (checked: it says "Verified" only when SharePoint confirms what guests now see); End and Reopen; staff sign-in or guests with QR codes; sequential or open activities; the **Animations** switch; each session's own participant link and its QR; a **Live now** panel with every live session (several can be live at once, up to the limit Setup holds; [docs/MULTI-LIVE.md](docs/MULTI-LIVE.md)). | Producer, Super admin |
| **Clients** | Setting a client up | The **client list** (name, Active or archived, Industry and Region tags, activity counts, last live date, **Live now**, paging, **Add client**). Add and Edit client are drawers (Industry is one of Deloitte's six). No sample-content notice (Activities shows it). Opening a client opens its **workspace**: a sidebar with **Sessions & team**, **Activities**, **Brand customization** and **Guests & QR** (below). Admins can archive and edit a client. | Admin, Producer, Designer, Super admin (each sees their own clients) |
| **Results** | Reading the outcome | **Sessions**: three figures in a strip, the sessions' card, and the chosen session (At a glance, Charts, People a row each, **Restart...** and **Remove...** as dialogs, **Download** as one dialog of five files); every session, newest first, with its people and progress; the **Live results** page; the **Live display** and its full-screen **wall**; downloads; the **Leadership dashboard**; **Delete session** (permanent, after a warning, never the live one). | Producer, Leadership, Super admin |
| **Templates** | The looks a client's brand can start from | **Brand templates** by industry (Deloitte's six): each a primary colour, an optional accent, the logo plate and a background, with no client's name, logo or colours. Add, edit (the Brand screen without its logo and words), reorder, hide, duplicate and delete. A look is copied into a client when it is used; changing one never changes a client. | Super admin, Admin |
| **People** | Access | Add a person, give and remove roles, turn access on or off, see each person's history of changes (a dialog), **Check site access**. The list and its filter card; a person opens beside the list on a wide screen and as a page of its own on a narrow one. (**Reporting settings** is a dialog on the Leadership dashboard.) | Super admin (Admin may be allowed to add people) |

**Inside a client's workspace (Clients tab)**

| Workspace tab | What it holds |
|---|---|
| **Sessions & team** | Two counts, the live line; **Sessions**: a table of the client's sessions (date and time with the **end time**, title, period, status, team, View activities) with **Add session** and **Edit** as drawers (an upcoming session's date, times and title; a live one's title; an ended one's date and time only after a confirmation that says the results move to another period); **Team access**: who may work on the client and, optionally, on a single session, with Add team member and Edit access as drawers. |
| **Activities** | **Each session owns its activities** (schema 10): a Session picker (each session, and the **Client template** a new session copies), the order with each activity's detail, Add and Edit activity and question as drawers (all seven question types), **Reorder** (saved once), delete dialogs, **Save to client template**, and a preview. Editing one session never changes another. **Copy from existing client** (Prompt 58; in the header beside the Session picker since Prompt 63) brings another client's latest session's activities into the session shown, in three steps with a review: a new activity comes last and switched off, one the session already has by name is updated, and a live session takes no copy. |
| **Brand customization** | Two parts: **Assets** (hero badge, client logo, background, cropped and compressed in the browser) and **Appearance** (colours, the logo plate, contrast checks, the Animations switch), with the **participant preview** at real device sizes, **Use industry template** (below), Copy brand from another client (colours, plate and background; never the logo or the welcome picture), and a preview of an activity in this look. |
| **Guests & QR** | Add and Edit guest as a drawer (name, group, **Industry** and **Region**), paste a list, a search and a status filter, generate single-use QR codes, show one in a dialog (Copy link, Download PNG, Print), a "···" menu (Replace, Disable, Delete QR code), print a sheet of cards, and a list of recent app entries. |

**Brand templates (Prompt 54)**

A Producer does not design a client's look by hand: they pick one. On a client's Brand customization, **Use industry template** opens "Apply an industry template"
(Prompt 58): the six industries as cards (it opens on the client's own), the looks of the chosen one as pictures, then a review that shows the
welcome screen with the client's own name, logo and words; **Apply template** fills the draft with the chosen look's colours, plate and background; **Save brand** keeps it. The client's logo, welcome picture and words
are never touched. A look's background always becomes **a file of the client's own** (a template's picture is copied, a starter's drawing is
painted), so no two clients and no template share a picture. A look with no background keeps the client's, unless **Replace background** is
ticked. The screen then says "Started from: Fresh Green (Consumer)", "customised since" after a hand edit, and **Change template...** picks
another. A Producer can apply a look but not edit colours or pictures by hand; a Designer, an Admin and a Super admin can do both; Leadership
sees none of it. The library starts with **43 starter looks**, three generic ones for each industry and, since Prompt 57, one for each of its sectors (25: "Automotive: Open Road", "Mining: Deep Seam"...), which Setup installs (**Starter templates**); their
backgrounds are drawn by the page, so nothing is downloaded: a pattern for a generic look, a scene of things from the sector for a sector look (`npm run look:templates` draws the contact sheets in `docs/design/REFACTOR-57-looks/`). Super admins and Admins keep the library on the **Templates** tab: an overview with a search and the first three looks of each industry, a page for each industry, and an editor (Template details, Brand styling, a sample preview).

Every screen opens the same way: its title, one sentence on what it is for, and at most one main action in green. Since Prompt 52 the admin page follows the
design's v2 look (`docs/design/PMS-Admin-v2-designs.pdf`): Inter, 12 to 14 px text and 36 px buttons (decision D7); the participant page keeps its 16 px
text and 44 px targets. Prompt 56 brought the profile dropdown, Sessions & team, Brand customization's head, People and Results to the designer's
Dec 11 set (`docs/design/PMS-Admin-v3-designs.pdf`; each page beside the build in `docs/design/REFACTOR-56-compare/`, the record in
[docs/REFACTOR-56.md](docs/REFACTOR-56.md)), and gave Setup the same look. Prompt 58 applied the designer's second 11 Dec set
(`docs/design/PMS-Admin-v4-designs.pdf`): the page's own dropdown, date and time fields on every screen in place of the browser's, the
Templates tab, "Apply an industry template" and Copy activities (the pictures in `docs/design/REFACTOR-58-compare/`, the record in
[docs/REFACTOR-58.md](docs/REFACTOR-58.md)).

### Setup page: `setup.html`

For the site owner or developer. It opens even when the other two pages stop, and says what is wrong in full. A **rail** on the left names every area with
its state in a word (**Ready**, **Needs attention**, **Optional**, **Not checked**). The page opens on **Overview** once the site is ready, and on
**Set up** when it is not. Since Prompt 56 it wears the admin page's look (the design draws no Setup screen: it is extended from the design): the same
buttons and fields, each result a notice with a mark, and each question ("Run the self-test?", "Create what the plan shows?") asked on the page's
own dialog, where Cancel and Escape answer no.

| Group | Area | What it does |
|---|---|---|
| Overview | **Overview** | The site's health at a glance: lists' version, the strict check, the picture library, the live sessions, how full each list is against SharePoint's 5,000-item list-view limit, and the next steps. |
| Set up | **This copy** | What this copy of the pages uses and where each value came from; where each list is. |
| | **Lists** | **Show the plan** (reads only: what is missing and what it will not touch), **Create** (only adds; never deletes, renames or retypes a column), **Check Lists** (strict), **Mark the site as ready**. |
| | **Admins** | The PIN list for facilitators; a name and a 6 to 12 digit PIN, stored only as a hash. Also the SharePoint groups the app uses, and the access lists' permissions (**Apply**). |
| | **Sample clients** | Optional: Kroger and Domino's with their activities and pictures. Run twice, it makes nothing. |
| | **Starter templates** | Optional: the 43 starter brand templates (a site that has the first 18 gets the 25 sector looks). **Check** says what is missing and writes nothing; **Install** adds only what is missing and never changes a look that is there. Create installs them when it makes the templates list. |
| | **Self-test** | Optional, on a test site: a step-by-step check of how this SharePoint site answers, with each step's request count. |
| | **Move content** | Import the seed file exported from another copy (never brings admins). |
| Manage (site owners) | **Sessions** | Find sessions and see how much data each holds; delete the data of one or several; **Live sessions** (the limit of live sessions, 1 to 30, and Stop live or End for each live session); expire unused guest codes. |
| | **Clients** | Delete a client for good with everything under it; remove the sample clients. |
| | **Cleanup** | Find items that point at a session or client that no longer exists, and delete them. |

**Every delete in Setup follows one safety pattern:** a **preview** of exactly what will go (counts per list), a **typed confirmation** of an exact phrase
(for example `DELETE 3 SESSIONS` or the client's name), a **recheck** just before writing, then a **paced, resumable** run with progress and **Stop**, and
a report. It never deletes the lists, columns, picture library, settings item or anything outside the app's own lists, and it refuses a live client
or session. The Manage tools show only to a site owner. Deleting is permanent: there is no undo, so take a copy of what you need first.

After setup, **delete `setup.html` from the folder or limit it to site owners**: it can make lists, add admins and delete data.

---

## Question types

Seven kinds of question; the guest, the counting and the chart for each:

| Type | The guest | Counted as | Charted as |
|---|---|---|---|
| Single choice (`single-select`) | picks one answer | graded when one answer is marked correct (first pick right = right first time), else a poll | bars that add up to 100%; the correct answer in dark green with a tick and "Correct" |
| Multiple choice (`multi-select`) | ticks any number | never graded | bars, each share on its own |
| True or false (`true-false`) | picks one | graded when one is marked correct | one split bar |
| Confidence scale (`confidence-continuum`) | picks a place on a scale | the place's value | a column per step, the average as a line, three bands |
| Ranking (`ranked-voting`) | orders every answer | support score 0 to 100 (100 = everyone ranked it first) | bars of support, with places |
| Survey feedback (`open-text-feedback`) | writes up to 1,000 characters | not graded | the words that came up most, and the comments |
| Art of the Possible (`art-of-the-possible`) | rates sub-processes against criteria: Low, Medium, High | an opportunity score and band per sub-process | a heat map, the opportunity and band of each sub-process, and where to start |

A graded question is never shown as colour alone: right and wrong are always a mark and a word.

---

## Results and exports

| What | Where | Notes |
|---|---|---|
| **Charts** | Results, a session | Open by default, the confidence check first; every question as a chart that matches its type, one card a row in the design's greens, with a **Chart, Numbers** switch. Right, wrong and highest are said in words, never by colour alone. Coming back to Results shows what the page already read at once and reads again behind it. |
| **Live results** | Results, a session, Live | Three steps: check the room is ready (how many answered), show the wall, share the wall. |
| **The wall** | Full screen, or in a new tab | For the projector. **Dark** (deep green, white words, the question on a white card with green bars) or **Light**. One large figure per question and a line saying what it is. **Never shows names.** |
| **Leader report (PDF)** | Downloads, "For leaders" | At a glance on page 1, then each activity on its own pages, every question as a chart, the counting rules on the last page. |
| **Summary pack (PDF and PowerPoint, 16:9)** | Downloads, "For the room" | A cover with the session's figures and one takeaway per activity, then a page per activity; speaker notes in the PowerPoint. Light or Dark. |
| **Summary by activity (CSV), All answers (CSV)** | Downloads, "Data" | Cells that could start a formula are neutralised. |
| **Hide names** | Results | Numbers everyone Guest 1, Guest 2 in the order they joined, on every Results screen and in every export. |
| **Leadership dashboard** | Results | Each client's confidence index with its shift and how many moved to confident, by client and by session; a Super admin sets the fiscal-year start month and the minimum sample on **Reporting settings**. |

All files are made in the browser on demand and stored nowhere. **The counting rules are fixed** and printed on the report: only each person's first answer
counts, so the screen, the wall, the PDF, the PowerPoint and the CSVs agree.

---

## Roles and access

Access has **two layers**, and both must say yes:

1. **The app's roles** (the People tab): what a person may do in the app, and for which clients, sessions or period.
2. **The SharePoint site's groups**: whether they may open the site at all. Each role puts the person in the app's matching group (PMS staff, PMS access
   managers, PMS leadership), and a site owner chooses who is in **PMS super admins** and **PMS participants**.

| Role | What it lets them do | Can be given for |
|---|---|---|
| **Super admin** | Everything, including access, settings and deleting results | the whole app |
| **Admin** | Clients, sessions and their teams, a client's brand and the brand templates; may also add people when a Super admin allows it | the whole app |
| **Producer** | Runs the day: sessions, guests, QR codes, content and results; applies a brand template to a client | a client, a session, or (for migrated admins) everything |
| **Designer** | The brand; may also edit activities when a Super admin allows it | a client, a session, or everything |
| **Leadership** | Results and their exports, to read | a client, a session, or all clients for a period |
| **Participant** | Answers on `index.html`; no role in People | the SharePoint group PMS participants |

The rules are in one reviewed matrix (`lib/access/access-matrix.js`) and one check (`can()`); screens never decide access on their own, and the data layer
refuses every write the signed-in role may not make. A change to the matrix is a decision with its test, not a refactor. A role can end on a date, and
a Super admin can turn a person off without deleting them (their roles come back when access is turned on).

### Access management

A site owner can change what each role may do, on Setup: **Manage, Access management**. The grid lists every action of the matrix against every
role; each cell is **Yes**, **View** (look, change nothing), **Option** (only with the extra a Super admin gives a person in People) or **No**.
The app's own matrix is the default; the site keeps only the cells it changed (in `PMSAppSettings.AccessOverrides`), and every save writes a
line to the audit log.

- **What cannot change**: the Super admin column, and five rows that stay a Super admin's (give Super admin or Admin, review the history of
  access changes, change the reporting settings, delete a session's data, and change the access grid itself). A cell that needs another (Export
  results needs See results, Add or disable people needs See the list of people) is refused beside the cell.
- **Review, then save**: Review changes says each change in a sentence ("Admin may now see results (was: no)"); Save is a second press. Reset to
  defaults puts every changed cell back. Preview as a role shows the tabs and "What you can do" the draft gives.
- **When it takes effect**: an admin page opened after the save uses it at once; one already open within five minutes, at its next check of who is
  signed in.
- **The honest limit**: the grid changes what the app shows and what it sends. It does not change SharePoint's own permissions on the lists.

**How to give an Admin the Today tab and view access** (the owner's own set-up, as an example):

1. Open Setup as the site owner, go to Manage, Access management, and press **Read the grid**.
2. In the Admin column set **Start or end a session** to View: the Today tab, to look at sessions, without Go live, Start or End.
3. Set **Edit activities and questions**, **Add or remove guests** and **Manage QR codes** to View: Activities and Guests & QR open read-only,
   with "View only".
4. Set **See results** to Yes, and leave **Export results**, **Open the Live display** and **See guests' names** at No (their defaults for
   an Admin): Results numbers the guests "Guest 1", "Guest 2", with Hide names ticked and greyed out, and has no Download or Live display.
5. Set **See the list of people** and **Add or disable people** to Yes (View and Option by default): People offers Producer, Designer and
   Leadership only.
6. Choose Admin in **Preview as a role** to check the tabs (Today, Clients, Results, Templates, People), then press **Review changes** and **Save**.

**What a person sees when something is missing**

| What they see | What it means |
|---|---|
| "Sorry, this item hasn't been shared with you" | They are not on the site, so the app never started. A role in People does not fix this: add them to their SharePoint group. |
| "You do not have access to *the app* yet" | They can open the site but have no role in People. |
| "Your access to *the app* is turned off" or "has changed" | Their row is turned off, has no current role, or the end date passed. |

How to add, change and remove people step by step (with the optional "Email them about this" message): [docs/ONBOARDING.md](docs/ONBOARDING.md).

### Sending the access email

After a change in People, the access email can be sent from the page: **Send** asks the site's own SharePoint Server to send it through the
farm's outgoing e-mail (`SP.Utilities.Utility.SendEmail`), with a copy to the sender, and logs what SharePoint answered. The page says "Sent to the
mail server", "Not sent" or "Could not confirm", never that a message arrived. It goes only to people already in People. The farm must have outgoing
e-mail set up, and on PCOE SharePoint let only site owners send (Setup's **Email sending** card tests it). **Open email draft** and **Copy
message** always work. The pages call no address but their own site: [docs/MAIL.md](docs/MAIL.md).

---

## Data, privacy and security

- **What is stored:** content, sessions, each visit's answers, guests' names, staff sign-in names and SharePoint user ids, a visit log, roles and the
  history of access changes, and the PIN list's hashes, all in the site's lists. Nothing is kept in the browser between page loads except unsaved
  answers, the tab's visit keys and the sound choice.
- **Who sees names:** facilitators on the admin page, and only there. The wall and the files made for the room carry none. Anyone SharePoint lets read
  the lists can read them directly, so **site permissions are the real boundary**.
- **Deleting:** **Delete session** on Results removes everything a session holds, including its guests' picture files, permanently after a warning. Setup's
  Manage tools do the same for several sessions, a whole client, and orphaned items, each with a preview and a typed confirmation.
- **The PIN** only gates the admin page's screens for the old facilitator list. The PIN list must be unreadable to participant accounts.
- **No external calls:** the pages talk only to their own SharePoint site; the access email is sent by the site's own SharePoint Server, through its farm's outgoing e-mail (docs/MAIL.md). Lock the iPads on the day (Guided Access or a kiosk profile) so no address can be typed.
- **Accessibility:** body text at least 16 px, targets at least 44 px, axe finds nothing on the screens it checks, and every graded answer is a mark and a word.

---

## Architecture

### The picture

```text
 iPads ──── index.html ──┐                          ┌── clients, activities, questions, answer options
                         │   SharePoint REST, the   ├── sessions, app settings (what is live)
 Laptop ─── admin.html ──┼── browser's own sign-in ─┼── participants, answers, visit log, guests, QR codes
                         │   (same site, no server) ├── users, role assignments, audit log, session summaries
 Owner ──── setup.html ──┘                          └── client pictures (library)
```

```mermaid
flowchart LR
  P[index.html] -- answers, visits, scans --> L[(SharePoint lists)]
  A[admin.html] -- content, Go live, guests, people --> L
  S[setup.html] -- creates lists, version, admins, deletes --> L
  L -- what is live, today's client --> P
  L -- answers --> T[tally] --> M[chart model] --> C[charts and wall]
  M --> F[report, pack, CSVs]
```

### How it behaves

- **Starting:** a page reads its settings file (`pms-config.txt`, beside the pages), then which session is live (one request), then the client, the
  session and its activities together (one more): two rounds before the first screen. A wrong or missing setting, or lists of another version, stops the
  page with a code (`PMS-CFG-*`, `PMS-LST-*`) and Setup says what to do.
- **Saving:** each answer is saved in the background as it is given, one request per save.
- **Looking for news:** waiting guest pages look every 20 seconds (60 on a question); the facilitator's screens every 10 to 15; the Live display every 12.
- **Sign-in:** SharePoint's own. A refused or expired sign-in goes through a renewal ladder; a banner says "reload" only when it could not renew.
- **Scale:** long lists are read by index columns and by page, never whole; every screen has a request budget that tests count.

More, with sequence diagrams: [docs/DATA-FLOW.md](docs/DATA-FLOW.md).

### Technology

| Part | What | Version (`package.json`) |
|---|---|---|
| UI | Svelte with TypeScript | `svelte` ^5.57.2, `typescript` ^5.9.3 |
| Build | Vite, with `vite-plugin-singlefile` (each page one HTML file) | `vite` ^8.3.4, `vite-plugin-singlefile` ^2.3.3 |
| Styles | Tailwind CSS 4 and design tokens; Open Sans embedded in every page, Inter (four weights) in the admin page and Setup | `tailwindcss` ^4.3.3 |
| Routing | `svelte-spa-router` (hash routes) | ^5.1.1 |
| Exports | jsPDF, PptxGenJS (admin page only, loaded on first use) | `jspdf` ^4.2.1, `pptxgenjs` ^4.0.1 |
| Other | lean-qr (QR codes), canvas-confetti | `lean-qr` ^2.7.4, `canvas-confetti` 1.9.4 |
| Runtime | Three static pages in one SharePoint folder; same-origin REST with the user's sign-in | |
| Local stand-in | Express over JSON files (`server/`), for development and tests only | `express` ^5.2.1 |
| Tests | Node's test runner; Playwright in Chromium, WebKit and Firefox; axe-core; pdf.js to read back PDFs; a local copy of the PCOE site | `@playwright/test` ^1.64.0, `@axe-core/playwright` 4.13.0, `pdfjs-dist` 5.4.624 |

Node 22.12 or later. `docs/project-map.json` lists every library with its version and role.

### Modules of the code (`migration/src/lib/`)

| Folder | What it holds |
|---|---|
| `data/` | The data layer. `dataService.js` is the one door every importer uses; `core.js` holds its state and is the **only** code that talks to SharePoint (or the local server); the other files are one job each (records, today, responses, QR scan, watch, removal, planning, pictures...). |
| `schema/` | The lists and columns, named **once** (`pms-schema.js`), described in `pms-schema-meta.js` |
| `settings/` | How a page starts and finds its settings file |
| `access/` | Roles, the matrix, `can()`, scope (which clients a role reads), the write guard, sign-in resolution |
| `participant/` | The boot sequence, the visit, the pager's rules, saving answers |
| `admin/` | The admin screens' rules and data: Today, session planning, client rules, workspace addresses, tabs, the router |
| `results/` | The tally, the chart model, the palette, names, takeaways |
| `exports/` | The leader report, the summary pack, the CSVs |
| `brand/` | A client's look and Brand Studio's pictures |
| `effects/`, `motion/` | Sound and confetti through one door; motion's plan, tokens and one door |
| `setup/` | Setup's plan, Create, admins, sample clients, the Overview rules, and every Manage tool |
| `common/` | The product name, focus, kiosk mode, polling, paging |

The screens are in `migration/src/admin/` (admin), `routes/`, `pager/` and `components/` (participant), and `setup/` (Setup); styles in `styles/`.
Every file starts with a header saying what it owns. Each folder, file and dependency: [docs/MODULES.md](docs/MODULES.md) (generated from the code).

### Rules that hold the design together

| Rule | Why |
|---|---|
| Only the data layer fetches (`lib/data/core.js`, plus the settings reader) | One place for sign-in, retries, request budgets and the local-server switch |
| A list or column is named in one file | Renames are a schema version and a Setup upgrade, not a search |
| Every number a chart shows comes from one chart model, every colour from one token file | The screen, the wall and the files cannot disagree |
| Access is checked in one place, over one reviewed matrix | A screen can never be more generous than the data layer |
| The participant page may not grow, and must not carry admin libraries, charts, exports or Setup | An iPad on hotel Wi-Fi must open fast |
| Names appear on the facilitator's view only | Privacy is a rule of the model, not of each screen |

The full list and the reasons: [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/RULES.md](docs/RULES.md).

---

## SharePoint at a glance

Eighteen lists and one picture library, schema version 14. Every column is described in [SHAREPOINT-LISTS.md](SHAREPOINT-LISTS.md) (generated from the
schema); setting up, the settings file and what SharePoint does are in [docs/SHAREPOINT.md](docs/SHAREPOINT.md).

| List | Holds |
|---|---|
| PMSClients | each client: name, slug, look, Industry, Region |
| PMSClientSessions | each planned session: client, date, start time, title, order in the day, period, status |
| PMSActivities, PMSActivityQuestions, PMSAnswerOptions | the content, per client |
| PMSParticipants | each visit (one person on one device in one session) |
| PMSParticipantAnswers | each visit's answers, in one item |
| PMSGuestList, PMSGuestQRCodes | named guests and their single-use codes |
| PMSVisitLog | one row per browser tab: how staff are named in Results |
| PMSAppSettings | which session and client are live; the lists' version; reporting settings |
| PMSSessionSummary | each ended session's totals, which the Leadership dashboard reads instead of every answer |
| PMSUsers, PMSRoleAssignments, PMSAuditLog | who may do what, for which place, and the history of changes |
| PMSBrandTemplates | the brand templates: an industry look (colours, plate, background) a client's brand can start from |
| PMSMailOutbox | the mail log: each access email Send sent, and what SharePoint answered ([docs/MAIL.md](docs/MAIL.md)) |
| PMSAdminUsers | the old facilitators' names and PIN hashes |
| PMSClientImages (library) | the clients' pictures |

**Permissions:** participant accounts write the session, visit, code, visit-log and answer lists and only read the rest, and must have **no access** to the
PIN list. Producers and designers edit the content lists. A site owner runs Setup, whose **Apply** makes the app's own groups and gives its lists and
folder their permissions.

---

## Run it and ship it

### Try it on your computer

Needs Node 22.12 or newer (`.nvmrc` says 22). On a computer the project was just moved to, install with `npm ci` (never copy `node_modules`) and check it with `npm run doctor`:

```bash
npm ci
```

```bash
npm run doctor
```

```bash
npm run dev
```

That starts the local server (the stand-in for SharePoint) and the three pages: participant http://localhost:5173, admin http://localhost:5175/admin.html,
Setup http://localhost:5176/setup.html, and prints the address for an iPad. The dummy data is a copy of `server/data` made into `.local-data/` (ignored by
git), so trying the app never changes a tracked file; `npm run dev -- --reset` starts again from the seed. The seed's admin PIN is the demo PIN 1234, on the local server only.

### Make the files to upload

```bash
npm run build
```

That puts `index.html`, `admin.html`, `setup.html` and `pms-config.txt` in `build-svelte/upload/` (`npm run build -- --zip` also makes `upload.zip`).

### Put it on SharePoint (the short version)

1. A site owner uploads the four files to one document folder, with `pms-config.txt` filled in for that site (copy `pms-config.example.txt`).
2. Open `setup.html`: **Show the plan**, **Create**, **Mark the site as ready**; add the first Super admin and the PIN list if needed; **Apply** the permissions.
3. Open `admin.html`, sign in, add the client and its team; add people from **People**.
4. When done, delete `setup.html` from the folder or limit it to site owners.

For an official, checksummed release use `npm run package:release` (from a clean commit): it makes `build-svelte/package/pms-<commit>/` with the pages,
`pms-config.txt`, checksums and a `RUNBOOK.md` with every step. Upload to a test folder first. See [docs/SHAREPOINT.md](docs/SHAREPOINT.md#deploying-a-package).

### Commands

| Command | What it does |
|---|---|
| `npm ci` | Installs the packages exactly as the lock file says. |
| `npm run doctor` | Checks this computer (Node version, Vite install, git, free ports) and prints the fix for anything wrong. Changes nothing. |
| `npm run dev` | Everything for local work, on a dummy database in `.local-data/`. `-- --reset` starts from the seed; `-- --only admin` runs one page (`participant`, `admin` or `setup`); `-- --open` opens the browser. |
| `npm run dev:api` | The local server alone. The single pages are `npm run dev:svelte`, `dev:svelte:admin` and `dev:svelte:setup`. |
| `npm run build` | The four files to upload, in `build-svelte/upload/`. |
| `npm run package:release` | The official package with checksums and `RUNBOOK.md`, from a clean commit. |
| `npm run local:site -- --open` | Serves a built package as a stand-in of the real SharePoint site (run `package:release` first; it needs `https`). |
| `npm run check:svelte`, `npm test` | The fast checks to run after every change. |
| `npm run docs:check`, `npm run docs:modules` | Check the documents against the code; regenerate the module map. |

---

## Running a session day

A short checklist for a producer. Everything is on the admin page.

**The day before**
- [ ] The client exists, with its logo, colours and welcome line (**Clients › the client › Brand**).
- [ ] The activities are what you want, in order, and previewed (**Activities**).
- [ ] The session is planned with the right date, start time and title (**Sessions & team › Add session**, **Edit** to correct it).
- [ ] The team is right (**Sessions & team › Team access**).
- [ ] Guests are added and QR codes made if you use personal codes (**Guests & QR**); sheets are printed.
- [ ] The iPads are charged, on the venue's Wi-Fi and locked to the browser (Guided Access).

**On the day**
- [ ] **Today**: pick the client and the session. Read what is "not ready". Press **Go live** and wait for "Verified".
- [ ] Open the participant link on one iPad to see what guests see.
- [ ] **Results › the session › Live display**: put the wall on the projector (no names).
- [ ] When finished, **End** the session on Today.

**Afterwards**
- [ ] **Results**: download the leader report (PDF), the summary pack, the CSVs.
- [ ] Use **Hide names** before sharing any screen or file beyond the facilitation team.
- [ ] Delete what you must not keep (**Delete session**); a live session cannot be deleted.

---

## Quality and what is proven

| Gate | Proves |
|---|---|
| `npm run check:svelte` | types and Svelte diagnostics clean |
| `npm test` | the node test suites: both data adapters, request baselines, size budgets, counting, exports, schema, access, documents |
| `npm run test:report:mutations` | the report tests catch deliberate breakages |
| `npm run oracle -- --seeds 500` | 500 random sessions recounted by independent rules: no differences |
| `npm run test:bundle` | the participant page has not grown and carries none of the admin libraries; the admin page stays inside its budget |
| `npm run test:a11y` | axe finds nothing on the checked screens |
| `npm run test:migration` | every screen in real browsers, devices, request counts (long: about 45 minutes) |
| `npm run test:local-site` | the local site answers as the real one, and Setup's self-test passes |

What each proves and how to run one: [docs/TESTING.md](docs/TESTING.md). How to watch the calls in a browser: [docs/DEVTOOLS-NETWORK.md](docs/DEVTOOLS-NETWORK.md).
**Proven on the real site (PCOE, October 2026):** the lists, Setup, Go live, guest and staff visits, the Results charts on a Windows laptop and an iPad,
and the self-test. **Still to confirm on real devices:** the newest exports opened in PowerPoint and Excel, printing, the projector, and the open items at
the top of [QA-TESTING.md](QA-TESTING.md).

---

## Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| `npm run dev` or `npm run build` says Node is too old, or Vite fails on `crypto.hash` | Node older than 22.12. | Install Node 22 (`winget install OpenJS.NodeJS.LTS`, or `nvm install 22`), open a new window, run `npm run doctor`. |
| `ERR_MODULE_NOT_FOUND`, or Vite cannot find a native file | `node_modules` was copied from another computer or the install was cut short. | Delete `node_modules`, run `npm ci`. |
| `npm run dev` says a port is in use | An earlier `npm run dev` is still open. | Close it (Ctrl+C), or set `PORT`, `VITE_PORT`, `VITE_ADMIN_PORT` or `VITE_SETUP_PORT`. |
| "This page cannot start", `PMS-CFG-001` | No `pms-config.txt` beside the pages. | Upload it (RUNBOOK.md step 2). |
| `PMS-CFG-002` with `page 200` | A web page came back for the settings file: the sign-in page, or "File Not Found" (a `.json` name). | Sign in; the file must be `pms-config.txt`; open its address to check. |
| `PMS-LST-010` | The site is not marked ready. | Setup: Show the plan, Create, Mark the site as ready. |
| `PMS-LST-011` / `012` | The lists are older / newer than the pages. | Run Setup / upload the newer pages. |
| The admin page says the account may not open it | The account cannot read the PIN list or has no role. | Use an account with a role in People, or a facilitator account. |
| "Your sign-in has expired" | The SharePoint session ended. | Reload and sign in; unsaved answers are kept. |
| Admin or Setup: "Your SharePoint sign-in needs refreshing. Reload this page to carry on." | SharePoint stopped accepting the tab's sign-in (often after the tab sat idle or the network changed) and the page could not renew it. | Press **Reload** (save unsaved work first if the banner warns). If it returns after the same time every day, a tenant policy ends sessions: [docs/SHAREPOINT.md](docs/SHAREPOINT.md#sessions-tokens-and-the-403). Send **Details** to IT. |
| "Your account cannot read PMSClients. Ask the site owner for Contribute access to the PMS lists." (or "change", or another list) | The account is signed in, and that list refuses it. | A site owner gives the account Contribute on the PMS lists; nothing is wrong with the page. |
| Participants still see the old client | Their page looks every 20 s (60 s on a question). | Wait, or reload. After a Brand save, reload open pages. |
| Two iPads overwrite each other | They share one sign-in in staff mode. | Use guests with personal QR codes. |
| "Answers could not be read" on Results | One answer item was edited by hand and is not valid JSON. | Fix or delete that item in PMSParticipantAnswers. |
| Printed QR codes do not work | The files moved to another folder. | Print the codes again from the new folder. |
| A list is "Getting full" or "Near the limit" on Setup's Overview | SharePoint shows at most 5,000 items in a list view. | Delete old sessions' data from Setup's Manage tools after exporting what you need. |

More in [docs/SHAREPOINT.md](docs/SHAREPOINT.md) and the package's RUNBOOK.md.

---

## Glossary

The screens, the code and the lists use different words for some things.

| On screen | In the code | List | Meaning |
|---|---|---|---|
| Client | `clients` | PMSClients | An organisation you visit, with its look, content and team |
| Session | `sessions` | PMSClientSessions | One planned run for a client, with a date and a start time |
| Activity | `sections` | PMSActivities | A set of questions guests answer together |
| Visit | `tracks` | PMSParticipants | One person on one device in one session |
| Answers | `responses` | PMSParticipantAnswers | One visit's answers |
| Guest list | `visitorroster` | PMSGuestList | Named guests of a session |
| Guest QR code | `qrtokens` | PMSGuestQRCodes | A single-use code that signs a guest in |
| Visit log | `uservisitlogs` | PMSVisitLog | One row per browser tab, used to name staff in Results |
| Live | `isLive`, `liveSince`, `liveUntil` | PMSClientSessions | A session guests can join now, by its own link (`index.html?s=<session>`); several can be live at once |
| Wall | | | The full-screen results view for the projector, with no names |
| Pack | | | The summary pack: PDF and PowerPoint made from the Live display |
| Period | | | The fiscal period a session's date falls in, from the fiscal-year start month |
| Confidence index | | | How confident the room is, before and after, shown on the Leadership dashboard |

---

## Working on the code

Read [CLAUDE.md](CLAUDE.md) first: the commands, where things are, the rules that must not break, and how to make a common change. In short:

- Work on a branch, never on `main`. Write the failing test first. Run `npm run check:svelte` and `npm test` before every commit.
- Never `git add -A`: untracked brand and local files stay untracked.
- No new dependency and nothing loaded from an external address without asking.
- Documents state only what the code does: `npm run docs:check` fails on a dead path, link, anchor, script or list title.

```text
migration/            the app: HTML shells, Vite and Playwright configs, tsconfig
  src/                entries (main.ts, admin-main.ts, setup-main.ts) and the three apps
    lib/              the modules, in folders (see above)
    admin/            admin screens; admin/charts the hand-drawn Results charts; admin/ui shared pieces
    routes/ pager/    participant screens; one question per screen
    components/       participant building blocks
    setup/ dev/       Setup's cards; the styleguide (dev only)
    styles/ assets/   tokens, fonts, palette; inlined fonts and sample pictures
server/               the local stand-in for SharePoint (Express + JSON, data/ is seed data)
scripts/              node tests, the mocked SharePoint, oracle, baselines, generators, packager
  migration-tests/    the Playwright specs
  local-site/         the local PCOE site and screenshot harness
public/assets/        the local server's pictures, and the brand files
docs/                 the documents (history/ is the record)
CLAUDE.md, AGENTS.md  for coding agents
QA-TESTING.md         what only a real site, iPad, projector or printer can show
```

## Documents

| Document | Read it for |
|---|---|
| [CLAUDE.md](CLAUDE.md) | The commands, where things are, the rules not to break, how to make a common change |
| [docs/RULES.md](docs/RULES.md) | The rule book, by part and phase |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What binds, and what enforces it |
| [docs/DATA-FLOW.md](docs/DATA-FLOW.md) | How data moves: a page starts, a guest answers, going live, results |
| [docs/SHAREPOINT.md](docs/SHAREPOINT.md) | Setting up, the settings file, who may do what, what SharePoint does, deploying |
| [SHAREPOINT-LISTS.md](SHAREPOINT-LISTS.md) | Every list and column (generated) |
| [docs/ONBOARDING.md](docs/ONBOARDING.md) | Adding, changing and removing people |
| [docs/MAIL.md](docs/MAIL.md) | Sending the access email: SharePoint Server's SendEmail, what "sent to the mail server" means, the farm's needs, Setup's Email sending card |
| [docs/MODULES.md](docs/MODULES.md) | The module map (generated) |
| [docs/TESTING.md](docs/TESTING.md) | What each gate proves and how to run one |
| [docs/LOCAL-SITE.md](docs/LOCAL-SITE.md) | The local copy of the real site |
| [docs/DEVTOOLS-NETWORK.md](docs/DEVTOOLS-NETWORK.md) | Watching the calls in a browser |
| [docs/HISTORY.md](docs/HISTORY.md) | How the project got here |
| [QA-TESTING.md](QA-TESTING.md) | What only a real site, iPad, projector or printer can show |

---

## Wish list

Proposals, not features: nothing below exists yet. Size: S (days), M (a week or two), L (more). ◆ needs a decision from the owner.

**Content and authoring**
- Import activities from a spreadsheet (CSV or Excel), with a preview before anything is saved. M
- Session templates: a set of activities to start a client from. M
- Follow-up questions and an activity's purpose in the content. M ◆
- A "reveal" line after "Guess the brand". M ◆

**Participant experience**
- Multi-language content and screens. L ◆
- An offline queue for flaky iPad Wi-Fi beyond today's in-tab retry. M
- A motion profile per activity, and a "personality" per client beside the Animations switch. M ◆

**Facilitation and live**
- A pace panel: who is on which question, and who is stuck. M
- A read-only leadership link to a session's results. M ◆

**Admin and governance**
- SharePoint groups only, instead of the PIN. M ◆
- A stored audit trail of what Setup deleted (a new list, so a new schema version). M ◆
- Retention rules that archive or delete old sessions on a schedule. M ◆

**Data and platform**
- Power Automate or Teams messages (a session went live, a report is ready). M ◆
- A smaller admin page: jsPDF, PptxGenJS and their parts are a large share of its size. M

**Quality and operations**
- Run the browser suite in Firefox on Windows (it will not start there today). S
- Real-device checks as a routine: iPad Safari, the projector, printing. S
- A CI run of the gates on every push. M ◆

---

## Licence and notices

The repository is private (`"private": true`) and carries no licence file: it is for internal Deloitte use. The open-source libraries in the pages are
listed with their licences in `THIRD-PARTY-NOTICES.txt` of each release package (`npm run build:notices`); Open Sans is under the Apache License 2.0
and Inter under the SIL Open Font License 1.1 (their texts are beside the inlined fonts, in `migration/src/assets/fonts/`). Deloitte's brand files and logos in `public/assets/` are Deloitte's, under its
brand terms; client logos are supplied for this internal app only and must not be redrawn or reused; the dummy pictures of the local site are never committed.
