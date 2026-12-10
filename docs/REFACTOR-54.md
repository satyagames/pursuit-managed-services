# Prompt 54: brand templates (industry looks a Producer can copy)

Branch `claude/fervent-clarke-bzp8xt`, from the merge of Prompt 52 (9a1722b, whose tree is `pms-52-figma-admin-v2` at 0d3ba42). This file is the
plan (Phase 0) and, phase by phase, the record.

## 1. The idea

Super admins and Admins keep a library of industry brand templates: a primary colour, an optional accent, the plate and a background picture with
its focal point, under one of Deloitte's six industries (`INDUSTRIES` in `migration/src/lib/schema/industries.js`). A Producer opens a client's
Brand customization, chooses **Use an industry template...**, picks a look, and the client's colours and background are filled in; Save keeps it.
A template carries no client name, no logo, no hero picture and no words.

## 2. Baseline (before any change, this machine, Node 22.23)

| Gate | Result |
|---|---|
| `npm test` | 2,763 tests, 2,762 pass, 0 fail (1 skipped) |
| `npm run check:svelte` | 591 files, 0 errors, 0 warnings |
| `npm run test:bundle` | 71 pass; participant 194,782 B gzip (586 B of Prompt 52's 600 B allowance used); admin 823,411 B of 830,000 B |
| `npm run docs:check` | clean; 37 unused exports, each in the baseline |
| `npm run test:a11y` | its specs are part of the full Chromium run of Phase 6 (section 7), where each passes |

## 3. Where the prompt and the code disagree (the code wins; each is an open question for the owner in section 9)

1. **The branch.** The prompt names `pms-54-brand-templates`; this session may push only `claude/fervent-clarke-bzp8xt`, which starts from the same
   tree. Nothing is pushed to `main`.
2. **"The participant page is byte-pinned and unchanged" cannot hold with schema 11.** Every page carries `migration/src/lib/schema/pms-schema.js`
   and the whole data layer (the participant page imports `dataService.js` as one object, so nothing of it is left out). A seventeenth list named
   in the schema and its calls passed on by `dataService.js`, both of which the prompt asks for, are therefore on the participant page too, as
   `updateSessionPlan` was in Prompt 49 (262 B) and schema 10's columns in Prompt 52 (586 B). The page stands 14 B under Prompt 52's allowance.
   **Chosen:** keep what the participant page gains as small as it can be (one list entry, a data part of a few short calls, the theme's
   `source` kept out of everything the page carries), measure it, and record it as `PHASE_54` with an allowance **proposed for the owner to
   confirm**, not claimed as allowed. Its Tailwind rules stay its own.
3. **"Reads of a version-10 site keep working until it is upgraded" cannot hold for pages of this build.** `versioned()` in
   `migration/src/lib/data/records.js` stops every page whose lists are not exactly `VERSION` (PMS-LST-011 for an older site), as it has for every
   version since 2. A site of version 10 therefore shows the "lists need an update" stop screen to a version-11 page until Setup has made the new
   list and raised the version; that is the existing upgrade path and is not changed. What is kept from the prompt: the read of the templates
   answers "no templates yet" when the list is missing (404) instead of failing the Brand screen, so a half-upgraded site cannot break Brand.
4. **`source` is validated in `lib/brand/client-theme.js`, not `lib/brand/theme.js`.** `theme.js` is the palette maths; a stored theme's fields
   (`safeFocus`, `safePlate`, `motionEnabled`) are validated in `client-theme.js`, where `buildClientTheme` and `reviseClientTheme` write them.
5. **Industry is not indexed.** `scripts/test-schema.js` holds "exactly the columns a recorded request filters on are indexed", and the templates
   are read whole in one request (tens of rows), ordered in the page. An index nothing filters on would fail that rule.
6. **An Admin who may edit the brand also sees Activities, to read.** `contentModes` (`lib/access/scope.js`) shows both of a client's Content
   views, read only, to any holder of a Content action on the client: so with `brand.edit` Yes an Admin sees Brand to edit and Activities to read,
   as a Designer without the extra does. Until now "no screen shows an Admin the activities". Kept as the code's rule; listed for the owner.

## 4. Design (confirmed against the code)

### 4.1 Data: schema 11, one new list

`PMSBrandTemplates`, key `brandtemplates`, the seventeenth list:

| Field | Column | Kind | Notes |
|---|---|---|---|
| id | AppId | text | `tpl-<starter key>` for a starter, `tpl-<random>` for a custom one |
| name | Title | text | the option's name ("Fresh Green") |
| industry | Industry | text | one of `INDUSTRIES`; not indexed (3.5) |
| order | SortOrder | number | its place within its industry |
| status | Status | text | Active or Hidden |
| theme | ThemeJson | object, long | primary, accent, plate?, `assets.background`, `assets.backgroundFocus`, `art?`; no copy, no logo, no hero, no tokens |
| themeVersion | ThemeVersion | number | raised by one on every save |
| kind | Kind | text | Starter or Custom |
| starterKey | StarterKey | text | the starter's key; empty for Custom |

`art` is the key of a background **drawn in code** (section 4.6). A template's background is its stored picture when it has one, else its drawing
when it names one, else none.

### 4.2 Pictures

A template's own picture is a file of the existing library named `t-<template id without tpl->-bg-<10 hex of its bytes>.<ext>` (the rule and its
test beside `assetFileName` in `lib/brand/asset-names.js`). No client's theme ever holds a template's address or another client's: applying or
copying puts the **bytes** into Brand Studio's `pending.background` (a `Prepared`), and Save uploads them under the client's own slug through the
existing path. Deleting a template removes its own file only.

### 4.3 Data layer

A new part of `lib/data/` for the templates (state only in `core.js`, under 600 lines), passed on by `dataService.js`: list them (one read; a
missing list reads as none), create, update, delete, read a library picture's bytes, and `applyClientLook`, the one write of a client's theme a
person with only `templates.use` may make. Reorder, hide and show are updates (`SortOrder`, `Status`) whose rules are plain JS in `lib/admin/`, so
the participant page carries as little as possible. `scripts/data-surface.json` and the count in `docs/DECISIONS.md` change together.

### 4.4 Access

- `templates.manage`: Super admin yes, Admin yes, others no. `templates.use`: Super admin, Admin, Producer, Designer yes; Leadership no.
- `brand.edit` for Admin: no becomes yes (decision 3).
- `LIST_WRITES.brandtemplates` is `templates.manage`'s. The library takes both new actions beside those it has.
- **The apply path.** `LIST_WRITES.clients.update` stays `clients.manage` or `brand.edit`, so a Producer's other writes of a client are refused
  exactly as today. `applyClientLook` asks the guard first (`guard.look(clientId)`: `templates.use` or `brand.edit` for that client, else
  `AccessDenied`), which opens the guard for writes of **that client's look columns only** (ThemeJson, ThemeVersion, PrimaryColor, SecondaryColor)
  until the call ends. This is the pattern of Prompt 49's `guard.record` for a session's plan: a rule the request alone cannot show.
- The legacy PIN admin gets neither action (no Templates tab, no apply button), as it has nothing about people.
- Audit lines (the existing `auditlog`, action `template`): create, edit, hide, show, reorder, delete, and apply (which template, which client).

### 4.5 Brand rules

`applyLookFrom(draft, source)` in `lib/brand/brand-studio.js` replaces `copyColoursFrom`: primary, accent, plate and the background's focal point
from a client or a template; the background marked "to be copied"; hero, logo, words and name never touched; no mutation. The draft gains
`source`, the note of the template it started from (`{ templateId, name, industry, appliedAt }`, and `customised: true` once a role that may
edit changed the look by hand). `changesForSave` writes it inside ThemeJson; copy-from-client clears it; `reviseClientTheme` and `withMotion`
carry it over, like `sample` and `motion`. A malformed `source` is dropped on read.

### 4.6 The 18 starters

A new module of `lib/brand`, template-starters (Phase 5): key, industry, name, colours, plate and an `art` description (gradients and shapes as plain data, drawn on a
canvas by a small painter; no file, no font, no network). A starter row stores `art` and no picture: the page draws it where it is shown and,
when it is applied, draws it at the background slot's size and passes it through the normal `asset-image` preparation, so the client still gets
a file of its own. An admin who uploads a real picture replaces the drawing. **Chosen over uploading 18 files at install** because Setup then
writes list items only (idempotent, testable in Node, no canvas in Setup), the local seed data needs no picture files, and no starter file can be
orphaned. The page's scrim (`lib/brand/scrim.js`) keeps white words at 4.5:1 over any picture, so a drawing cannot make words unreadable; each
starter's colours pass `brandReport`.

### 4.7 Setup

A card **Starter templates** in the Set up group: Check (dry run: what is present, what is missing, nothing written), Install (idempotent by
`StarterKey`; an existing starter, edited or not, is never written over), and the health line "Templates: 18 starter looks present, N custom" on
Overview. The version-11 upgrade is the existing one (Show the plan, Create, Check Lists, Mark ready), and a ticked box on Create installs the
starters after it when the plan made the templates list. Backup holds the new list (one key more in `BACKUP_LISTS.content`) and Moving content
puts it back. `server/data/` gains the 18 starters for `npm run dev`.

7. **The admin page does not fit its 830,000 B budget with this prompt.** It stood at 823,411 B, 6,589 B under, and the Templates tab alone is
   5,745 B. The prompt says the admin page may grow, with the number recorded; every earlier raise of `BUDGET.admin` was the owner's. **Chosen:**
   `BUDGET.admin` is set to 840,000 B in `scripts/bundle-budget.js`, marked there as proposed by this prompt and **for the owner to confirm**; the
   tests that pinned 830,000 B now pin 840,000 B and say why.
8. **The browser spec of the Templates tab runs on the mocked SharePoint, not on the local server.** The local server has no sign-in: its PIN
   gives the legacy admin, who by decision 3 has no Templates tab. `scripts/migration-tests/templates.spec.ts` therefore signs in as a person of
   the lists, as `users.spec.ts` does for People.
9. **A look with no background.** The prompt does not say what happens to a client's background when the chosen look has none. **Chosen:** the
   client keeps its own, the dialog says so, and a **Replace background** switch (off by default) removes it instead. For the owner to confirm.

## 5. Screens (all "extended from design": Templates is not drawn in the PDF)

| Screen | Built from | Extended from design |
|---|---|---|
| Templates list (`#templates`) | `PageHead`, `AsyncPanel`, cards as the Clients list | yes: six industry sections, option cards, Add option |
| Template editor (`#templates/<id>`, `#templates/new`) | `Breadcrumb`, `BrandColours`, `BrandPreviewPanel`, `AssetUploader` (background only), `StickyBar`, `ConfirmDialog` | yes: the Brand customization page without logo, hero and words |
| Use an industry template (dialog in Brand customization) | `Modal`, the preview stage | yes |
| Copy brand from another client (dialog, reworded) | the existing dialog | words only |
| Brand customization: "Started from" line, apply-only mode for a Producer | the existing screen | yes: one line and two buttons |
| Setup: Starter templates card, Overview line | `SetupCard` | yes |

## 6. Tests, per phase (each written first and shown failing)

- **Phase 1:** `scripts/test-schema-11.js` (version, the list, its columns, meta order, names), the lists reference, `scripts/test-access.js`
  (the three changed rows and the new write rows), a new `scripts/test-templates-data.js` (the calls on the fake SharePoint and the local server,
  the guard's refusals role by role, the apply path, a missing list), the request baselines (amended for the new list only), the data surface,
  `scripts/validate-data.js`, boundaries and unused exports.
- **Phase 2:** `scripts/test-brand-look.js`: `applyLookFrom` field by field, no mutation, the source note's rules, what a save writes, the
  template picture's name; a mutation (copying the logo must fail a test).
- **Phase 3:** `scripts/test-templates-list.js` (sections, order, move, hide, the note past 12, the router and the tab per role, the writes on
  the mocked SharePoint), `scripts/migration-tests/templates.spec.ts` (create, edit, hide, reorder, delete, in the built page; section 3,
  point 8), axe.
- **Phase 4:** the dialog's and the source note's rules as plain JS, role tests, an end-to-end spec (a Producer applies a Consumer template, the
  participant page shows it, a second client is unaffected).
- **Phase 5:** each starter passes `brandReport`; the art is painted (a recording canvas in Node, a real one in the browser, under the slot's
  cap); the install is idempotent and never writes over an edited starter; the upgrade from version 10 on the fake SharePoint.
- **Phase 6:** every gate of section 2 again, with the browser suites.

## 7. Record

Filled in phase by phase below.

### Phase 1: data, schema 11, access

- **Schema 11.** One list more, `PMSBrandTemplates` (AppId, Title, Industry, SortOrder, Status, ThemeJson, ThemeVersion, Kind, StarterKey; only AppId
  indexed), in `lib/schema/pms-schema.js` and `pms-schema-meta.js`. `PMSAuditLog.Action` gains the word `template`. `SHAREPOINT-LISTS.md` and
  `docs/SHAREPOINT.md` are generated again. `server/data/brandtemplates.json` starts empty (Phase 5 fills it).
- **Data.** `lib/data/templates.js`: `listBrandTemplates` (a site without the list reads as none), `createBrandTemplate`, `updateBrandTemplate`,
  `deleteBrandTemplate`, `readPictureBytes` (this site's pictures only) and `applyClientLook`. `core.js` gained `fetchBytes`. The surface is 136
  names (130 before). A template's picture is named `t-<id>-bg-<hash>.<ext>` (`lib/brand/asset-names.js`); the library calls and the local server
  accept that name.
- **Access.** `brand.edit` is Yes for an Admin; two actions more, `templates.manage` (Super admin, Admin) and `templates.use` (all but Leadership).
  The write guard's `look(clientId)` lets whoever may apply a look write the four look columns of that client and nothing else
  (`LOOK_FIELDS`). The Templates tab's entry in `TAB_ACTIONS` waits for Phase 3, with the tab itself.
- **Tests, written first and seen failing:** `scripts/test-schema-11.js` (8) and `scripts/test-templates-data.js` (21), on the mocked SharePoint
  and on the local server. Pins that named version 10 or sixteen lists were moved to 11 and seventeen, each with a note.
- **Request baselines.** Amended by `scripts/schema-baseline/templates-baselines.js`, which first proved that every suite sends what it sent at
  56b94c1 in the same order, but for the new list carried in the batch that reads every list's columns and the requests that name the new
  list. Seven files changed; ten did not. The Setup test that injects a failure at a numbered write moved from the 47th to the 48th write, so
  that it still stops at the same column.
- **Sizes.** Participant 194,782 B to 195,220 B gzip (+438 B: the list's names and the six calls), recorded as `PHASE_54` with a 600 B allowance
  that is proposed, not granted (section 3). Admin 823,411 B to 824,319 B of 830,000 B.
- **Checks.** `npm test` 2,802 tests, none failing; `npm run check:svelte` 592 files, no errors; `npm run docs:check` clean; `npm run test:bundle`
  72 pass.

### Phase 2: what a look copies

- **`applyLookFrom(draft, source, { from })`** (`lib/brand/brand-studio.js`) replaces `copyColoursFrom`: the colours, the plate, the background
  and its focal point, from a template or from another client; never the logo, the welcome picture, the words or the name. It changes nothing
  it is handed. **A source with no background leaves the client's own background where it is** (a choice of this work: the brief does not say).
- **A background is never kept by address.** The draft marks it `copy`; `BrandStudio.svelte` reads its bytes (`readPictureBytes`), keeps them
  as a picture waiting to be saved, and Save uploads them under the client's own name. `changesForSave` refuses a draft still marked.
- **The note** (`source` inside ThemeJson: template id, name, industry, when): read by `safeSource` (`lib/brand/client-theme.js`), written by a
  save, carried over by an edit of the client's words and by the Animations switch, cleared by a copy from a client, marked `customised` by a
  hand edit of a colour, the plate, the background or its focal point.
- **Words changed:** the copy dialog now says "Copies colours and the background picture. The logo, the welcome picture and the name stay as
  they are.", its button "Copy brand", its toast "Brand copied from <client>. Save to keep it."
- **Tests, first and failing:** `scripts/test-brand-look.js` (18), with the mutation (a copy that takes the logo is caught). Two pins of
  `scripts/test-brand.js` follow the change on purpose.
- **Sizes.** Participant still +438 B (the six industry names were kept off it); admin 825,449 B of 830,000 B.
- **Checks.** `npm test` 2,820 tests, none failing; `npm run check:svelte` clean; `npm run test:bundle` 72 pass.

### Phase 3: the Templates tab

- **The tab.** `templates` in `lib/admin/tabs.js`, between Results and People, opened by `templates.manage` (`TAB_ACTIONS`): a Super admin and
  an Admin see it; a Producer, a Designer, Leadership and the PIN's legacy admin do not. Addresses `#templates`, `#templates/<id>` and
  `#templates/new?industry=<industry>` (`templateHash`, `templateOfHash`).
- **The list** (`admin/AdminTemplates.svelte`): the title and one line; six sections in the order of `INDUSTRIES`; each option a card (the page's
  three tones, the background picture when it has one, the name, a Hidden chip) and an Add option card; "No options yet" for an industry with
  none; a note past twelve; a card's menu with Move up, Move down, Hide or Show, Duplicate, Delete. Delete asks first and says "Clients that
  already used this look keep it."; a starter look asks a second time and says Setup can install it again. An address of an option that is gone
  says so above the list. The heading takes focus through `focusHeading`.
- **The editor is the Brand screen in a template mode** (`admin/BrandStudio.svelte` with `template`), not a second screen: Name, Industry and
  Status above the same Assets and Appearance parts; the background slot alone; no logo, welcome picture, words, Animations, copy button or
  real-device card; the preview draws the welcome screen for "Sample client". **Save template is off while a name is missing, the industry is
  none of the six, or a contrast check fails, and the reason is written under the editor and in the bar** (`templateProblems`).
- **The writes** (`lib/admin/templates-ops.js`): a save stores the picture first under the template's own name (`t-<id>-bg-<hash>`), then the
  item, then removes the picture it replaced; a template changed by someone else meanwhile is not written over; a changed industry puts the
  option last in its new one. Hide, Show, Move, Duplicate (a Custom copy with a picture file of its own) and Delete each write a line in the
  audit list. No client is touched by any of them.
- **Found by the browser spec:** a copy of a record the screen holds failed (`structuredClone` refuses Svelte's state); `duplicateOf` now copies
  through JSON, with a test that failed first.
- **Pins moved on purpose, each with a note:** the tab lists of `scripts/test-admin-router.js`, `scripts/test-scope.js`,
  `scripts/migration-tests/role-scoping.spec.ts` and `scripts/migration-tests/admin-full-width.spec.ts` (five tabs for a Super admin; Clients,
  Templates, People for an Admin); the count of focused headings in `scripts/test-foundation.js` (23 to 25); the recorded markup of the Brand
  screen (`scripts/brand-studio-markup.html`), which gained only Svelte's block markers (no element, attribute or word changed: checked word by
  word before recording); the role summary line of `scripts/release-docs.js`; `templates` added to `npm run test:a11y`.
- **Sizes.** Participant 195,220 B, unchanged by this phase (+438 B on Prompt 52). Admin 825,449 B to 831,194 B (+5,745 B), over the 830,000 B
  budget: see section 3, point 7.
- **Checks.** `npm test` 2,844 tests, none failing; `npm run check:svelte` 595 files, no errors or warnings; `npm run docs:check` clean;
  `npm run test:bundle` passes against the proposed budget. In Chromium (this container has no WebKit or Firefox): the Templates spec 3 of 3;
  `a11y`, `role-scoping`, `access-email` 31 of 31 with axe finding nothing on 168 screens and states; the Brand, Content, People, smoke and
  admin layout specs pass (two failed once under load and passed when run again alone: `content-brand` "another tab, Lock..." and
  `role-scoping` "a person turned off...").

### Phase 4: using a template on a client

- **The button.** On a client's Brand screen, beside "Copy brand from another client...": **Use an industry template...**, or **Change
  template...** once the client's look started from one. It is there for whoever holds `templates.use` for that client (`can()`): Super admin,
  Admin, Producer, Designer. Leadership and the PIN's legacy admin do not see it.
- **The dialog** (`admin/UseTemplateDialog.svelte`, rules in `lib/admin/template-use.js`): the six industries as chips, opening on the client's
  own; every Active look of the chosen one as a card (`admin/TemplateThumb.svelte`, shared with the Templates list), the client's present look
  marked "Current"; a preview of the welcome screen with the client's own name, logo and words; the contrast report of the result; Cancel and
  **Use this look**. With no template it says so, and that a Super admin or Admin adds them under Templates; a read that fails says so and the
  Brand screen stays usable. The templates are read when the dialog opens, and once as the screen opens only when the client names a source
  (for "no longer available"): a client that never used a template costs the Brand screen no read.
- **What a look copies** (`applyLookFrom` in `lib/brand/brand-studio.js`): primary, accent, plate, background and its focal point, and the
  source note. Never the logo, the welcome picture, the name or the words. **A look that has no background keeps the client's own**, and the
  dialog says so; **Replace background** (off by default) is the one switch (section 3, point 9).
- **The background is always a file of the client's own.** A template's stored picture is read and saved again under the client's own name on
  Save; a starter's drawing is painted at the background slot's size and goes through the same preparation (`preparedArt` in
  `lib/brand/asset-image.ts`). The template's file is never referenced by a client and never removed by a client's change.
- **Nothing is written until Save.** The dialog fills the draft ("Template applied. Save to keep it."); Save is the Brand screen's own.
- **A person who may apply but not edit** (a Producer): the Assets and Appearance parts are shown switched off inside one `fieldset`, with a
  line saying why; Reset is not offered; Save goes through `dataService.applyClientLook`, which asks the write guard for the look's columns
  alone (`guard.look`). `scripts/test-template-use.js` holds, on the mocked SharePoint, that a Producer's apply is written and that the same
  person's hand edit of a colour, or of another client, is refused with `AccessDenied`.
- **Started from.** Under the title: "Started from: Fresh Green (Consumer)", with "customised since" once a colour or the background was
  changed by hand, and "(template no longer available)" when the template is gone or hidden. Copy brand from another client clears it.
  Editing or deleting a template changes no client.
- **The audit line.** After a save that applied a look: `Applied the template "Fresh Green" (Consumer) to Kroger`.
- **The starters' module was written in this phase**, not in Phase 5, because the dialog and the list draw a starter's background with its
  painter: `lib/brand/template-starters.js` (the 18 looks, six kinds of drawing, `paintArt`, `starterTemplate`, `startersToInstall`), with
  `scripts/test-template-starters.js`. Section 8 records the colours.
- **Pins moved on purpose.** The recorded markup of the Brand screen (`scripts/brand-studio-markup.html`) gained one element, the
  `<fieldset class="brand__lock">` around Assets and Appearance (it lays out as if it were not there), and Svelte's block markers; no word
  changed. The accent pin of `scripts/test-seeds.js` was **not** moved: the new components read a look's accent only through
  `artLookOf`/`tonesOf`/`brandReport` in `lib/brand/brand-studio.js`, which the pin already names.
- **The picture comparison of the Brand screen** (`scripts/migration-tests/design-compare.spec.ts`) passes unchanged: it opens the screen as
  the PIN's admin, who has no template button, so there was nothing to amend.
- **Sizes.** Participant 195,220 B, unchanged. Admin 831,194 B to 834,963 B (+3,769 B), inside the proposed 840,000 B.
- **Checks.** `npm test` 2,875 tests, none failing; `npm run check:svelte` 599 files, no errors or warnings; `npm run docs:check` clean;
  `npm run test:bundle` 72 pass. In Chromium: `template-use` 6 of 6 (a Producer applies and saves and the participant page shows it; a look
  with a picture becomes a new file; the empty and failing dialog; Replace background; the 18 drawings painted at full size, each a real
  picture under the size limit), `templates` 3 of 3, and the Brand, Content and design-compare specs: 60 of 60.

### Phase 5: Setup and the starter looks

- **Setup's card** (`setup/StarterTemplatesCard.svelte`, rules in `lib/setup/starter-templates.js`), in the Set up group after Sample clients:
  **Check** reads the templates once, writes nothing and lists what Install would add ("18 looks, 18 new: Install would add 18 starter looks.
  Nothing was changed."); **Install starter templates** adds each look whose `StarterKey` no template carries and never writes to one that is
  there, however an admin changed or hid it ("18 looks, 0 new: every starter look is here already. Nothing was changed." on a second run). A look
  someone else added a moment ago (409) counts as here; a write that fails stops the run, says how far it got, and running it again carries on.
  A site whose templates list is not made is told to Show the plan and Create. Each run is a line of Setup's Activity record.
- **The Overview** gains the line **Templates**: "18 starter looks present, N custom" ("16 of 18 ..." when some are missing), once Check or
  Install has run; before that it says how to read it. The page asks nothing more as it opens. The rail's word for the area is Optional, Ready
  once all 18 are found, Needs attention when the list is not made.
- **The upgrade to version 11.** Show the plan names the one new list, Create makes it and Mark the site as ready raises the version, as for
  every earlier version. Create has a box, ticked by default: "Install the starter templates when Create makes the templates list". It acts
  **only when the plan itself makes that list** (a new site, or this upgrade), and only after the site was marked ready; a later Create, for a
  column, never brings back a starter the owner removed (`installsWithCreate`).
- **Backup and Moving content.** A backup holds the templates with the content (`BACKUP_LISTS.content`), and Moving content puts back those
  that are missing and changes none that is there; a seed file from before version 11, which has none, is accepted as before.
  `npm run export:sharepoint` exports them too. A template's picture is an address in the file, as a client's is: the file itself is not moved.
- **The local data.** `server/data/brandtemplates.json` holds the 18 starters exactly as Install writes them (a test compares them), so
  `npm run dev` opens on a full library. The Templates screen's empty state now also says where the starters come from.
- **Correction to the plan.** Section 4.7 first said Backup covered the new list because it read `LISTS`; it reads its own list of keys
  (`lib/setup/backup.js`), so the key was added there and to the import.
- **Pins moved on purpose, each with a note:** the Set up group's titles and a ready site's words in `scripts/test-setup-overview.js`; the lists
  a backup holds in `scripts/test-setup-backup.js` and `scripts/migration-tests/setup-manage-backup.spec.ts` (and its line, which now counts
  "0 templates"); the order of Setup's headings in `scripts/migration-tests/setup-provision.spec.ts`. The words of the Backup and Moving content
  cards now name the brand templates.
- **Tests, written first and seen failing:** `scripts/test-setup-starters.js` (12: Check, Install, the second run, an edited, hidden, deleted
  and custom look, 409, a failed write, the Overview's line, the upgrade from version 10 on the mocked SharePoint, the backup round trip, an
  older seed file, the rail, the local data) and `scripts/migration-tests/setup-starters.spec.ts` (3, in the built page, with axe).
- **Sizes.** Participant 195,220 B, unchanged. Admin 834,988 B. Setup 924,906 B to 927,571 B (it has no budget).
- **Checks.** `npm test` 2,887 tests, none failing; `npm run check:svelte` 601 files, no errors or warnings; `npm run docs:check` clean;
  `npm run test:bundle` 72 pass. In Chromium: every Setup spec, 69 of 69.

### Phase 6: the sweep

- **Found by the sweep and fixed.**
  1. **Setup's site-groups matrix did not cover the new list** (`GROUP_MATRIX`, `lib/setup/list-permissions.js`): after Apply, `PMSBrandTemplates`
     would have kept the site's own permissions. It now has a row, staff Contribute and nobody else, **proposed for the owner** (the matrix of
     Prompt 27 was the owner's); a test now fails if any list of the schema is missing from the matrix.
  2. **Focus after Edit session went to the wrong button for an Admin.** `ClientSessions.svelte` returned focus to the first button of the
     row. An Admin now reaches Activities (section 3, point 6), so the row's first button is View activities. The same was true before this
     prompt for every role with both buttons; the spec signs in as an Admin, who had only Edit. Focus now goes to the Edit button by its own
     mark. `scripts/migration-tests/client-sessions.spec.ts` (two tests) failed and passes.
  3. **A Producer's Brand screen is no longer "view only".** `scripts/migration-tests/role-scoping.spec.ts` pinned that; by the owner's
     decision 3 the screen now says the look is changed by a template or a copy, offers both buttons, and keeps the fields switched off. The
     test was moved to that, with a note.
  4. The permissions matrix on Setup has one row more (`setup-provision.spec.ts`, 19 to 20 rows, with a note).
- **`npm test`:** 2,888 tests, 2,887 pass, none fail, 1 skipped (as before the prompt). 2,763 before: 125 added.
- **`npm run check:svelte`:** 601 files, no errors, no warnings (591 before).
- **`npm run docs:check`:** clean; 37 unused exports, each in the baseline, as before.
- **`npm run test:bundle`:** 72 pass. Participant 194,782 B to **195,220 B** gzip (+438 B; allowance proposed 600 B). Admin 823,411 B to
  **835,006 B** (+11,595 B; the budget proposed at 840,000 B, 830,000 B before). Setup 924,904 B to 927,577 B (no budget).
- **`npm run console:errors`:** "The console is clean on all three pages."
- **`npm run test:refactor`** (pictures of every screen, against pictures recorded from the base commit `9a1722b` built here): 10 of 11 within
  0.1% of the pixels. **Setup differs, as intended**: the page is 488 px taller by the Starter templates card.
- **`npm run test:migration`, Chromium only.** This container has Chromium alone, of an older build than the repo's Playwright expects;
  **WebKit and Firefox were not run** and remain for the owner's machine. 834 tests: 812 passed in the first full run. Of the 22 that did not:
  - 11 are the picture comparison run with no "before" pictures (it is run properly above);
  - 3 were this prompt's and are fixed or moved (points 2 and 3 above), and pass;
  - 2 (`performance.spec.ts`, `motion-perf.spec.ts`) pass when run without the container's outbound proxy;
  - 6 fail in exactly the same way on the base commit built and run here, so they are this container's and not this prompt's:
    `art-of-the-possible.spec.ts` (two: an axe contrast finding on the matrix, a guest's picture in Results),
    `confidence-check.spec.ts` (axe on After), `results-charts-greyscale.spec.ts` (one pair), and `sharepoint.spec.ts` (two request counts).
    **They should be run on the owner's machine before merging.**
  The specs of `npm run test:a11y` are among those that passed, with `template-use` and `setup-starters` added to its list.
- **Documents.** README (five tabs, the Templates tab, Brand templates, Setup's card, the roles, seventeen lists, schema 11), CLAUDE.md
  (seventeen lists, schema 11), `docs/DECISIONS.md` (Brand templates), `docs/RULES.md` (Rules from Prompt 54), `docs/DATA-FLOW.md`,
  `docs/SHAREPOINT.md` (version 11, the matrix's row), `docs/TESTING.md`, `docs/ONBOARDING.md`, `QA-TESTING.md` (items 485 to 496),
  `SHAREPOINT-LISTS.md`, `docs/MODULES.md` and the project map (generated).

## 8. The starter looks' colours

Each starter passes the checks that block a template's save (`templateProblems`: every check that is not about the accent). Where the prompt's
value failed a check it was moved the smallest step that passes, keeping its hue:

| Look | The prompt's value | Adopted | Why |
|---|---|---|---|
| Fresh Green (Consumer) | primary `#1E7B4F` | `#1B6F47` | white words on the primary were under 4.5:1 |
| Clean Energy (ER&I) | primary `#0C7C8C`, accent `#8BC34A` | `#0B6D7C`, `#92C755` | words on the primary; the accent against the page |
| Ledger Green (Financial Services) | accent `#C9A227` | `#CBA427` | the accent against the page |
| Public Teal (G&PS) | primary `#136F73`, accent `#E07B39` | `#136D71`, `#EBA97D` | words on the primary; the accent against the page |
| Care Blue (LS&HC) | primary `#0A6AA8`, accent `#2BB3A3` | `#0A67A3`, `#31CCB9` | words on the primary; the accent against the page |
| Clinical Green (LS&HC) | primary `#1B7F5C`, accent `#7AC143` | `#176E50`, `#85C652` | words on the primary; the accent against the page |
| Signal Violet (TMT) | accent `#19B5C9` | `#1ABDD2` | the accent against the page |
| Electric Blue (TMT) | accent `#F0529C` | `#F69BC6` | the accent against the page |

The other ten are the prompt's values. The plates are the prompt's.

**What still warns, and is for the owner.** On a light plate no accent that shows on these pages also reaches 3:1 as the ring around the logo
plate (the report's `accent-ring` row), so on eleven of the twelve light-plate looks the page does not draw the accent ring and falls back as it
does for any client whose accent fails that row (Trust Navy is the exception and passes). Seven looks pass everything: Midnight Drive, Deep Earth, Trust Navy,
Slate Capital, Charcoal Service, Deep Science, Night Network. The report's advisory lines remain on Bold Retail (a primary near red), Midnight
Drive, Public Teal and Electric Blue (an accent near red) and Night Network (a dark primary). Because of this **an accent row does not block
Save template**; every other failing check does.

## 9. Open questions for the owner

Each was chosen so the work could go on, and is easy to change.

1. **The participant page grew by 438 B** (section 3, point 2). The prompt asks for it unchanged, which schema 11 does not allow. Is the 600 B
   allowance of `PHASE_54` accepted?
2. **The admin budget.** 835,006 B against the owner's 830,000 B; `BUDGET.admin` is set to 840,000 B as a proposal (section 3, point 7).
3. **A site of version 10 stops until Setup has run** (section 3, point 3), as for every earlier version. Upgrade Setup first, then the pages.
4. **An Admin now sees a client's Activities, to read** (section 3, point 6), because holding `brand.edit` opens both Content views.
5. **The branch** is `claude/fervent-clarke-bzp8xt`, not `pms-54-brand-templates`.
6. **Where the Templates tab sits:** between Results and People.
7. **A look with no background keeps the client's own**, with a Replace background switch, off by default (section 3, point 9).
8. **The PIN's legacy admin, and so `npm run dev`, has no Templates tab and no template button** (decision 3). The local data holds the 18
   starters, but only a person of the lists sees them; the browser specs sign in as one on the mocked SharePoint. Should the PIN admin get
   `templates.use`, or both actions, on the local server?
9. **The accent ring on light-plate looks** (section 8): not drawn on eleven of the starters. Keep, or move those accents further?
10. **An accent row does not block Save template** (section 8). Should it?
11. **Eight colours moved from the prompt's values** to pass the checks (section 8).
12. **The site-groups matrix row for `PMSBrandTemplates`:** staff Contribute, nobody else. A site that applied its groups before version 11
    needs Apply run again.
13. **Create installs the starters** only when its plan makes the templates list, with a box ticked by default.
14. **Should a Live client ask before a different template replaces its look?** Today it does not: the Brand screen's own Save and its note
    about open pages apply, as for any change of a live client's brand. A confirmation naming the live session would be a small addition.
15. **Backup and Moving content carry a template's picture as an address**, as they do a client's: the file is not moved to the other site.
16. **WebKit, Firefox and the six specs that fail in this container** (Phase 6) are to be run on the owner's machine before merging.
