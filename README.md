# Pursuit Managed Services (PMS)

An interactive session app for Deloitte client visits. Guests answer short activities on iPads, a facilitator runs the day from the admin page
and shows live results on a projector, and leaders get a PDF report, a summary pack and CSVs. It is three single-file web pages in one
SharePoint document folder; everything is kept in SharePoint lists on the same site, through each person's own sign-in. There is no server and
nothing is loaded from outside the site.

| Page | Who opens it | What it does |
|---|---|---|
| `index.html` (participant) | Guests on iPads (a QR code each), the firm's staff on their own devices | Welcome, the activities one question a screen, Thank you |
| `admin.html` (admin) | People with a role: Super admin, Admin, Producer, Designer, Leadership | Today, Clients (a client's sessions, activities, brand, guests and QR codes, and its session results), Results and exports, Templates, People |
| `setup.html` (Setup) | The site's owner | Makes and checks the lists, the groups and the settings; backup and restore |

## The platform

The site is **SharePoint Server, on premises** (`/sites/PCOE`), not SharePoint Online. That decides three things:

- **Email** is sent by the admin page through the site's own SendEmail, which needs the farm's outgoing e-mail: [docs/MAIL.md](docs/MAIL.md).
  SendEmail carries no attachment, so Results' **Send by email** sends links to files stored in the report library, or makes an Outlook draft with
  the files attached ([docs/MAIL.md](docs/MAIL.md#results-email-prompt-75)).
  There is no Power Automate and no Microsoft Graph: a cloud flow does not reach an on-premises site.
- **Throttling** is the farm's own and is not known: ask the farm administrator ([docs/MULTI-LIVE.md](docs/MULTI-LIVE.md#the-limits)).
- **Sign-in and groups** are the farm's: the firm's staff are the directory group DTTL Users.

What SharePoint was found to do, call by call, is [docs/SHAREPOINT.md](docs/SHAREPOINT.md); what only a real site, iPad, projector or printer
can show is [QA-TESTING.md](QA-TESTING.md), open items first.

## Run it on your computer

Node 22.12 or later. A local Express server with JSON files (`server/`) stands in for SharePoint.

```
npm install
npm run doctor        # checks Node, the packages and the ports
npm run dev           # the local server and the three pages, with dummy data copied to .local-data/
```

`npm run dev -- --reset` starts from the seed data again, `-- --only admin` starts one page, `-- --open` opens the browser. On Windows, where
the system Node may be 20, run Node 22 and npm through it, and set `git config core.autocrlf input`: [docs/TESTING.md](docs/TESTING.md#before-you-run-anything).
A fuller stand-in for the PCOE site, with personas, is `npm run local:site -- --open` ([docs/LOCAL-SITE.md](docs/LOCAL-SITE.md)).

## Where the files go

`npm run build` writes four files to `build-svelte/upload/`: `index.html`, `admin.html`, `setup.html` and `pms-config.txt`. Upload them to one
document folder of the site (for example one named PMS), with those names and no sub-folder. Each page reads `pms-config.txt` from its own
folder before anything else; it is JSON:

| Key | What it is |
|---|---|
| `configVersion` | Must be `1` |
| `listPrefix` | What goes in front of every list title; `""` for none. A copy with a prefix has its own lists and its own site groups |
| `lists`, `logoLibrary` | A title for one list, or for the picture library, that does not follow the prefix |
| `siteUrl` | The site, when the page's address does not give it |
| `batch` | `false` when the site refuses `$batch` |
| `support` | `{ "name", "contact" }`: who to ask, shown with a problem |
| `label` | A short name for this copy |

A page that cannot start says why with a code: `PMS-CFG-*` is this file, `PMS-LST-*` the lists' version
([docs/SHAREPOINT.md](docs/SHAREPOINT.md#the-settings-file-pms-configtxt)). The lists and columns, generated from the schema (schema version 14),
are [SHAREPOINT-LISTS.md](SHAREPOINT-LISTS.md).

## Set up a new site

As a site owner, upload the four files, open `setup.html`, and work down its Set up group in order:

1. **This copy**: what the page worked out from `pms-config.txt`, and anything wrong with it.
2. **Lists**: Show the plan, Create, mark the site ready.
3. **Who can open the participant page**: whether DTTL Users is in PMS participants, the iPad accounts, and what the group can do. It has
   something to say once Admins' Apply has made the groups; read its box "What everyone in this group can do" with your security contact
   before adding anyone.
4. **Admins**: the people who may unlock the admin page with a PIN, and the site's groups and permissions: Apply makes the five site groups
   and gives each list its own permissions.
5. **Site groups**: after a restore, or whenever people with a role are not in their groups: reads who is waiting, and adds them all at once.
6. **Email sending**: says whether the site's SendEmail works, and sends a test to the site owner.
7. **Sample clients** and 8. **Starter templates**: optional content to begin with.
9. **Self-test**: optional, on a test site only: proves the answers list behaves the way saving depends on.
10. **Restore a backup**: only when moving a site. Then go back to **Site groups**: a restore brings the people and not their groups.

Then open `admin.html`. The Manage group (Access management, Sessions, Clients, Cleanup, Backup, Capacity, PIN list, Activity) is for later.
Adding a person to the site and to the app: [docs/ONBOARDING.md](docs/ONBOARDING.md).

**Backup and moving.** Setup's Backup downloads a file of the app's lists (never PMSAdminUsers, which holds PIN hashes); Restore a backup creates on another
site what is missing there, never changes or removes a record, and never makes a session live. The runbook is [docs/BACKUP.md](docs/BACKUP.md).

## Who has access to what

| Who | How | Where it is decided |
|---|---|---|
| Super admin, Admin, Producer, Designer, Leadership | A role in People (PMSUsers and PMSRoleAssignments), for everything, a client or a session | One check, `can()` in `migration/src/lib/access/can.js`, over `migration/src/lib/access/access-matrix.js`; the site owner can change cells in Setup's Access management |
| The same people, on SharePoint | The site groups PMS super admins, PMS access managers, PMS staff and PMS leadership, which Apply makes and grants list by list | [docs/SHAREPOINT.md](docs/SHAREPOINT.md#who-may-do-what), [docs/ONBOARDING.md](docs/ONBOARDING.md#the-group-each-role-needs) |
| The firm's staff, as participants | DTTL Users is a member of PMS participants | [docs/SHAREPOINT.md](docs/SHAREPOINT.md#who-may-open-the-participant-page-prompt-74) |
| The guests' iPads | A dedicated account, in PMS participants only; never a Super admin's. The admin page stays closed to it | the same section |

The page's check is a guardrail, not a wall: a list's permission is the same for every item in it, so anyone who may write a list can write any
item of it by calling SharePoint directly. The decisions and what enforces each: [docs/DECISIONS.md](docs/DECISIONS.md#roles-and-access-prompt-21).

**The access email.** Give access and Add user in People show the access email; Send asks the site's SendEmail to send it, and Open email draft and Copy message
stay as the fallback: [docs/MAIL.md](docs/MAIL.md).

## Sessions, live and status

- **Several sessions can be live at once.** Live is the session's own row (`IsLive`, `LiveSince`, `LiveUntil`), asked only through
  `migration/src/lib/schema/live-rule.js`. A session's link names it: `index.html?s=<sessionId>`; the plain link works while one session is
  live and says so when several are. [docs/MULTI-LIVE.md](docs/MULTI-LIVE.md).
- **One rule gives a session its status** on every screen, including "Left open" for one that was never ended:
  [docs/RULES.md](docs/RULES.md#rules-from-prompt-71-one-rule-for-a-sessions-status-keep-them-holding).
- **Names stay on the facilitator's view**: never on the wall display or in its files; Results' Hide names switch numbers everyone as guests.

## Commands

| What | Command |
|---|---|
| Run everything locally | `npm run dev` |
| The local server alone; one page alone | `npm run dev:api`; `npm run dev:svelte`, `npm run dev:svelte:admin`, `npm run dev:svelte:setup` |
| Build the files to upload | `npm run build` |
| Fast checks, after every change | `npm run check:svelte`, `npm test`, `npm run docs:check` |
| The schema and its reference | `npm run test:schema`, `npm run build:lists-reference` |
| What each page weighs, and what it may not carry | `npm run test:bundle`, `npm run analyze:bundle` |
| Browsers (Chromium, WebKit, Firefox; the long one) | `npm run test:migration` |
| Accessibility; device sizes | `npm run test:a11y`, `npm run test:devices` |
| After a change of structure (build first) | `npm run test:refactor` |
| Results and exports recounted | `npm run test:report`, `npm run oracle` |
| The load rehearsal on the mocked SharePoint | `npm run load:multilive` |
| What each journey costs in requests | `npm run perf` |
| The module map | `npm run docs:modules` |
| The release package | `npm run package:release` |

What each gate proves and how long it takes: [docs/TESTING.md](docs/TESTING.md). The node suites run against a mocked SharePoint
(`scripts/sharepoint-fake.js`), which is an approximation: a call marked ASSUMED in the documents has been answered by no real site.

## Release

1. On a branch, with a clean committed tree: `npm run package:release`. It builds the commit and writes the pages, `pms-config.txt`, the
   notices, the release notes, a runbook and checksums.
2. Check the checksums where you unzip it, try it in a test folder (a `listPrefix` of its own), then upload the four files over the old ones.
3. Open `setup.html`: bring the lists up if the schema version changed, and run the self-test.

The steps in full: [docs/SHAREPOINT.md](docs/SHAREPOINT.md#deploying-a-package).

## Rules for changing the code

The whole list is [CLAUDE.md](CLAUDE.md) and [docs/RULES.md](docs/RULES.md). The ones that bite first:

- Never commit to or push `main`: work on a branch; the owner pushes after testing on the real site. Never `git add -A`.
- No new dependency, and nothing loaded from an outside address.
- The participant page has a size ceiling and may not grow without the owner's word (`npm run test:bundle`).
- Only the data layer fetches (`migration/src/lib/data/`); a list or a column is named in one place (`migration/src/lib/schema/pms-schema.js`).
- Behaviour a test pins stays pinned: write the failing test first.
- A document states only what the code does (`npm run docs:check`).

The code is Svelte 5 and TypeScript under `migration/`; every module starts with a header saying what it owns, and
[docs/MODULES.md](docs/MODULES.md) is the map. How the data moves: [docs/DATA-FLOW.md](docs/DATA-FLOW.md). How it came to be:
[docs/HISTORY.md](docs/HISTORY.md).

## When something fails

| What you see | Where to look |
|---|---|
| A page "cannot start" with `PMS-CFG-*` or `PMS-LST-*` | The settings file, or the lists' version: [docs/SHAREPOINT.md](docs/SHAREPOINT.md#the-settings-file-pms-configtxt) |
| "You do not have access" on the participant page | The account is not in PMS participants: Setup, Who can open the participant page |
| A person cannot open the admin page | [docs/ONBOARDING.md](docs/ONBOARDING.md#which-message-means-what) |
| `npm test` red after a move or a rename | A test that reads source by path, a request baseline, or a document (`npm run docs:check`) |
| A bundle budget fails | `npm run analyze:bundle` lists what each page carries |
| A count looks wrong | `npm run oracle` recounts with independent rules |
| A browser spec fails | The known faults in [docs/TESTING.md](docs/TESTING.md) first |
