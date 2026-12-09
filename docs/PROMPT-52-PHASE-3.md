# Prompt 52, Phase 3: schema 10 and per-session activities (a brief for a separate session)

This brief stands on its own. It is one phase of Prompt 52 ("implement the Figma admin v2 set"), handed to a colleague because the owner's own
plan does not include the model the prompt names for it. The rest of Prompt 52 (the screens) runs in the owner's session on the same branch.
Read [CLAUDE.md](../CLAUDE.md) first: its rules bind this work. The record of the whole prompt, and the owner's answers, is
[REFACTOR-52.md](REFACTOR-52.md) (sections 8 and 12 are about this phase).

## How to work

- **Model:** Claude Fable 5.2 if your plan offers it; otherwise Claude Opus 5.5 at high effort. Phase 3 is the one part of Prompt 52 that
  changes stored data, so it gets the most careful model you have.
- **Branch:** clone `satyagames/pursuit-managed-services`, check out `pms-52-figma-admin-v2` (the owner pushes it before you start), and make
  your own branch from it: `git switch -c pms-52-phase-3`. Never commit to or push `main`. Never `git add -A` (brand and local files must stay
  untracked): add files by name. Commit with `git -c core.autocrlf=input commit`. Push only `pms-52-phase-3`, and send the owner its link.
  Open no pull request to `main` and merge nothing.
- **Node 22.12 or later.** `npm install`, then `npm run doctor`. On Windows the system Node may be 20: see [TESTING.md](TESTING.md).
- **Tests first.** For every rule below, write the failing test, run it and see it fail, then write the code. Never loosen or delete a test
  that guards live behaviour. Never re-record a request baseline to make it pass: use `--amend` only, and say in the commit why each request
  changed ([TESTING.md](TESTING.md)).
- **Stop and ask the owner** if the design below would have to reach past the data layer (`migration/src/lib/data/`), the schema
  (`migration/src/lib/schema/`), Setup (`migration/src/lib/setup/`, `migration/src/setup/`), Content/Activities' calls, the Clients activity
  count, the Copy activities dialog and Results' reads. The screens are not yours: the owner's session redraws Today, Clients, Session and
  team, Activities and Guests & QR, and adds the new fields to them (Phases 4, 5 and 7). Do not edit `migration/src/admin/` beyond what a data
  call's new name or shape forces, and say where you did.
- **Gates before you push:** `npm run check:svelte`, `npm test`, `npm run docs:check`, `npm run test:bundle`, `npm run oracle -- --seeds 500`,
  `npm run test:report`, `npm run test:schema`, `npm run test:baseline`, and the Chromium browser specs that cover Content, Results and Setup
  (`npx playwright test --config migration/playwright.config.ts --project chromium admin-content results setup`). Report each one's numbers.

## What to build

The owner's decisions (9 Dec 2026), not to be asked again:

1. **Sessions get an End time.** `PMSClientSessions` gains `EndTime` (HH:mm, optional, like `StartTime`). The data calls that plan and change
   a session (`planSession`, `updateSessionPlan` in `lib/data/planning.js`) take it and keep it; an end before the start is refused with a
   plain message. Nothing that exists today needs one: a session with no end shows its start alone.
2. **Guests get Industry and Region.** `PMSGuestList` gains `Industry` and `Region` (optional, free text, not indexed). The guest calls
   (`lib/data/guests.js`) read and write them, and the guest CSV (export and import) carries them as two new columns at the end. Industry's
   words are the client list's: Deloitte's six industries, Consumer; Energy, Resources & Industrials; Financial Services; Government & Public
   Services; Life Sciences & Health Care; Technology, Media & Telecommunications. Put that list in one exported constant beside the schema's
   meta, so the screens and the CSV read the same words.
3. **Each session owns its activities.** Editing one session's activities never changes another session's.
4. **Save to client template** is wanted: a data call that writes the selected session's activities (with their questions and options) over
   the client's template.

Schema version 9 becomes **10**. Every new column is one entry in `lib/schema/pms-schema.js` and its description in `pms-schema-meta.js`, in the
same order; then `npm run build:lists-reference`, `npm run test:schema`, `npm run test:baseline` ([SHAREPOINT-LISTS.md](../SHAREPOINT-LISTS.md#how-to-change-a-list)).
No column may be named like a list-item property.

### Per-session activities: the design (REFACTOR-52.md, section 8)

How it works now: an activity (`PMSActivities`) belongs to a client (`ClientId`); its questions point at it (`SectionId`) and it lists them in
`QuestionIds`; options point at their question. A session already lists its activities and their order in `SectionIds`, which is what the
participant page loads and what Results tally (`lib/results/results-tally.js`, `lib/results/session-results.js`). Planning a session copies
the client's activity ids into it, and Go live and Start add any client activity made since. So two sessions share rows, and an edit reaches
every session, past ones included.

The design:

1. `PMSActivities` gains `SessionId` (indexed). Empty means the row is the client's **template**. Questions and options need no new column.
2. **Planning a session copies the template**: each template activity, its questions and their options, under new ids, with `SessionId` set;
   the session's `SectionIds` lists the copies in the template's order. Writes are paced as Setup's runs are (`runPaced`). A copy that fails
   half-way leaves nothing the session lists: write the session's `SectionIds` last, and remove the half-made rows, or say plainly which are left.
3. **Go live and Start stop adding the client's activities** (`activateClient` in `lib/data/today.js`, `startSession` in `lib/data/planning.js`).
   Change the tests that pin "an activity added since the session was made joins it" to the new rule, and name the owner's decision 3 there.
4. **Content's calls edit only the session's rows.** Every call that adds, changes, orders, enables or deletes an activity, a question or an
   option takes the session it belongs to, or works on a row that already carries it. A new activity made for a session has its `SessionId`.
5. **Save to client template** (`saveSessionAsTemplate` or a better name): removes the client's template rows and copies the session's rows in
   as the new template (`SessionId` empty), in order. It needs a confirming dialog on the screen (the owner's session builds it); the data call
   says how many rows it wrote.
6. **The Clients list's activity count** counts the client's template ("5 activities"); "5 live" counts the template's enabled ones. Keep the
   one read Clients already makes, or say what it costs.
7. **Copy activities** (`CopyActivitiesDialog.svelte` and `lib/data/content-copy.js`, client to client) copies into the target client's template.
8. **Results and the participant page need no new join**: they follow `SectionIds`, and answers name the session's own question ids. The
   counting rules (`COUNTING_RULES` in `lib/exports/leader-report.js`) do not change. Prove it: the oracle and the report tests stay green.

### Existing sites: Setup brings a version 9 site to 10

- **Backup first** (Setup's backup, `lib/setup/backup.js`), then a **dry run** that lists, per session, what would be copied and what is left,
  then the run.
- Add the three columns where they are missing.
- For each session that **has not ended, has no answers, and owns no activity yet**: the copy of point 2 above.
- A session that **has ended, or has answers**, keeps the rows it names: its answers point at them, so copying would cut its Results from them.
  Those rows become its own by use; mark them with its `SessionId` only where no other session lists them, and list the shared ones in the dry
  run with the sessions that share them.
- **Idempotent**: running it again changes nothing. A session that owns an activity is skipped.
- **The health check** (Setup's Overview, `lib/setup/overview.js` and `lib/setup/setup-checks.js`) gains "Sessions without their own
  activities", with a count and the sessions' names, and what to do about it.
- `PMS-LST-*` messages ([SHAREPOINT.md](SHAREPOINT.md)) say version 10 where they name the version.

### What must not change

- Only the data layer fetches (`lib/data/core.js`; every caller imports `lib/data/dataService.js`). A new public name changes
  `scripts/data-surface.json` and the count in [DECISIONS.md](DECISIONS.md#the-data-layer) together. No part of `lib/data/` over 600 lines.
- Every read names its columns (`selectOf`); a duplicate is 409 for 400, 409 or 500; list titles only through `spTitle()`.
- The access matrix: `can()` decides, and the data layer asks the page's write guard before every write (`AccessDenied`).
- Names stay off the wall display and the exports ([CLAUDE.md](../CLAUDE.md), rule 7).
- **The participant page** carries the whole data layer and schema, so it grows by the new names. The owner allowed that growth up to 600 B
  gzip (`PHASE_52` in `scripts/bundle-budget.js`). Nothing else may grow it: no screen code, no Setup code. `npm run test:bundle` says.
- No new dependency, nothing from a CDN.

## What to hand back

- Commits on `pms-52-phase-3`, each one a step with its tests, the last one green on every gate above.
- [DECISIONS.md](DECISIONS.md): a "Schema 10 and per-session activities (Prompt 52, Phase 3)" section, a table of decision, why, enforced by.
- [RULES.md](RULES.md): the rules a later change must keep.
- [REFACTOR-52.md](REFACTOR-52.md): a "Phase 3, as built" section: what was done, the request counts before and after (planning a session, Go
  live, opening Activities), the gates' numbers, anything left for the owner to test on the real SharePoint site, and every place you had to
  touch outside the list above.
- `QA-TESTING.md` (root): the checks only a real site shows (the upgrade on a copy of the live site, the copy's speed on SharePoint, the paced
  writes under throttling).
- The link to the pushed branch, sent to the owner.
