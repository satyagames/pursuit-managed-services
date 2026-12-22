# Backup and restore: the runbook (Prompt 73)

A backup is a file the site's owner downloads from Setup. A restore puts what the file holds on a site where it is missing. Nothing here runs by
itself: there is no server and no schedule, so the app can only remind (the Overview's **Backup** line). The rules are
`migration/src/lib/setup/backup.js` (the file), `backup-tools.js` (taking it), `restore-plan.js` and `setup-restore.js` (the restore),
`backup-note.js` (the reminder and the sizes), `summary-refresh.js` (Refresh summaries); the cards are `migration/src/setup/BackupCard.svelte`, `MoveContentCard.svelte` (the card named
**Restore a backup**) and `CapacityCard.svelte`. What each costs in requests is [perf/BACKUP.md](perf/BACKUP.md).

## What a backup holds

Version 2 of the file holds every list of the app but one. The order below is the order of the file, and the order a restore works in (what a
record points at comes before the record).

| List | Key | In a backup | Why |
|---|---|---|---|
| PMSClients | `clients` | Always | The clients and their looks: everything else belongs to one. |
| PMSBrandTemplates | `brandtemplates` | Always | The industry looks, the starter ones and those made on the site. |
| PMSActivities | `sections` | Always | The activities, the clients' own and each session's copies. |
| PMSActivityQuestions | `questions` | Always | The questions of the activities. |
| PMSAnswerOptions | `options` | Always | The answer options, with which is right. |
| PMSClientSessions | `sessions` | Always, without `IsLive`, `LiveSince`, `LiveUntil` | Planned, held and ended sessions. Which is live is not held: a restored session is never live. |
| PMSUsers | `users` | Always | The people of the app, with their status. |
| PMSRoleAssignments | `roleassignments` | Always | Who has which role, where and until when. An expired role is restored as expired. |
| PMSGuestList | `visitorroster` | With **Include answers** (on unless unticked) | The guests of each session: names, so only with the answers. |
| PMSGuestQRCodes | `qrtokens` | With Include answers | The guests' QR codes and which iPad used each. |
| PMSParticipants | `tracks` | With Include answers | The iPads (visits) of each session: without them Results show no guests. |
| PMSParticipantAnswers | `responses` | With Include answers | The answer items, one for each iPad. |
| PMSVisitLog | `uservisitlogs` | With Include answers | Who opened which page, when. |
| PMSSessionSummary | `sessionsummary` | With Include answers | Each ended session's totals for the Leadership dashboard. |
| PMSAuditLog | `auditlog` | Always | The record of who gave, changed or removed access, and of settings changed. |
| PMSMailOutbox | `mailoutbox` | Only with **Include the email log** (off unless ticked) | The log of emails sent, with their text: history only. |
| PMSAppSettings | `appsettings` | Always, the `default` item's four settings only | `FiscalYearStartMonth`, `MinSample`, `AccessOverrides`, `MaxLiveSessions`. Not the version of the lists, not the old pointer to a live session, not the `site-groups` item (its ids belong to the old site's groups), not the backup's own notes. |
| PMSAdminUsers | `adminusers` | **Never** | A PIN hash is a secret. Admins are added again on the new site. |

A backup **never** holds:

- an admin or a PIN hash, or any column the schema marks as secret (`scripts/test-setup-restore.js` holds every file to it);
- a picture file: it holds the file names of the picture library (`pictures`) and the library's folder (`pictureFolder`), nothing of the files;
- the settings file `pms-config.txt`, or the three pages;
- SharePoint's own groups, their members, and the lists' permissions.

The file is `pms-backup-<site>-<yyyy-mm-dd-hhmm>.json`. A part is closed at about 40 MB and the next begun
(`...-part1of3.json`): every part is a version 2 file of its own, and each says the counts of the whole backup. The page reads every part back
(each parses, the counts are what was read, no id is there twice) before it says the backup is ready, and counts in words the records that
point at a record the file does not hold. Taking a backup only reads the lists; when it has downloaded, the page writes two small things to
the site: one line in PMSAuditLog ("Backup taken: ...") and the `last-backup` item of PMSAppSettings, which the Overview reads.

A version 1 file (`{ "version": 1, "data": ... }`: what `npm run export:sharepoint` makes, and what Backup made before this release) is
still imported as it always was, the content lists only, with **Import Missing Records** on the same card.

## Taking a backup

1. Open `setup.html` as a site owner. Manage, **Backup**.
2. Leave **Include answers** ticked. Tick **Include the email log** only if the history of emails matters.
3. Press **Download a backup**. It reads list by list and says which; **Stop** ends it with nothing downloaded.
4. It works on a site whose lists are one version older than the page, **without Apply**: it reads the columns each list has, and the file
   names the ones it lacked (`missingColumns`).
5. Keep the file, or all its parts together, **somewhere that is not this SharePoint site**: a site that is lost takes a file stored on it
   along. It holds guests' names and answers: keep it as private as they are.

How often: before every **Apply** (a change of the lists' version; Create's question asks for one and names the last it knows of), before any
cleanup (a client delete and a delete of several sessions need one taken in the same visit), and weekly while visits are running. The
Overview's Backup line turns amber when the last backup is more than 7 days old, when the site has five sessions or 500 answer items more
than the backup held, when the backup held no answers, and when none was ever taken from the page.

## Restoring on a new site

1. Upload the package to the new site's folder and write its `pms-config.txt` ([SHAREPOINT.md](SHAREPOINT.md#deploying-a-package)).
2. Open `setup.html`. Lists: **Show the plan**, **Create**, then **Mark the site as ready**. On a slow farm Create waits up to 60 seconds
   for each list and column, tries each up to three times after reading whether the first try landed, and if it still stops says
   "SharePoint is slow: it is still working. Press Create again, it carries on" with how many of the lists are made.
3. **Restore a backup**: choose the file, or all the parts of one backup at once (250 MB a part at most).
4. **Check the file**. It writes nothing. It shows, list by list: in the file, already here, will be created, skipped and why (a record
   whose parent is neither in the file nor on the site; a record with a column this build does not know; of the settings, the values this
   site has already set, which are kept). It also says which pictures the file names that this site's library lacks, and which columns the
   old site lacked.
5. **Restore**. It asks once. It creates what is missing, fifty records to a request, a list at a time, and never changes or removes a
   record that is here. No session is made live. **Stop** ends it after the request in hand; **Restore** again carries on, as it does after
   a closed page: a record whose id is here is skipped. A request the site did not answer in 60 seconds is never sent again blind: the page
   first reads which of its records are there.
6. **Compare**. It reads the site again and shows file against site for each list; a list that differs is in red and named. A picture's address
   that stands in the old site's library in the file and in this site's here is not a difference: the list says "Same (picture addresses are
   this site's)". Another picture file, or any other value, still is.
7. **Add the people to the site groups from Setup** (Set up, **Site groups**; Admins' Apply must have made the groups first). The people and
   their roles came back and the groups did not, so the admin page is still shut to everyone but the site owner. Press **Read who is
   waiting**, read the plan, type SYNC GROUPS and press Add. The step's line on the card and on the Overview says how many people wait.
   Then press **Check site access** in the admin page's People: "Waiting for site access" is empty.
8. **Refresh summaries**, on the same card, if anything was opened or ended on the new site before the answers were restored. The dashboard
   reads one stored summary for each ended session, and Restore never overwrites one that is here, so a summary made too early keeps its
   empty numbers. This counts the restored answers again and replaces the summary of each ended session that has answers here. It writes
   PMSSessionSummary and no other list. A site owner's or a Super admin's.
9. Do by hand what no backup can do (the card lists these, and the Overview keeps them until **Done: put this list away**):
   - add the admins and their PINs again (Admins);
   - copy the picture files from the old site's library into the new one's, with the same file names (the restore has already written
     each record's picture address as the new library's);
   - add the people to the site groups (step 7): a restore never changes SharePoint's own groups;
   - put the iPads' accounts in their group (PMS participants);
   - press **Check Lists**, and run the Self-test;
   - send a test email (Email sending).

A restore leaves one line in PMSAuditLog: "Restored from backup of <date> taken at <site>", with who, when and the counts.

## What SharePoint itself should hold

The file is the app's own net. The farm's are under it, and are the farm administrator's to answer for. Ask:

- **Farm backups.** How often is the content database of this site collection backed up, how long is a backup kept, and how long does a
  restore of one site take? Can a single list be restored from it?
- **The recycle bin.** How long does the site's recycle bin keep a deleted item, list or file, and is the second-stage (site collection)
  recycle bin on? A deleted list or client comes back from there faster than from any file.
- **Version history of the PMS folder.** Is versioning on for the document library that holds the three pages and `pms-config.txt`? It is
  the way back to yesterday's pages.
- **The list view threshold.** What is it on this web application (5,000 is the default)? The Capacity card counts each list against it.
- **Outgoing e-mail**, if the site sends access emails ([MAIL.md](MAIL.md)).

## The five disaster cases

**1. A client was deleted.** Setup's delete is permanent, item by item. First look in the site's recycle bin: SharePoint puts deleted
items there. Otherwise: Restore a backup with the newest file that holds the client, Check the file, Restore. Only what is missing is
created: the client, its activities, sessions, guests and answers; everything else on the site is left as it is. Its pictures, if their files
were deleted too, are copied back by hand.

**2. A list was deleted.** Restore it from the recycle bin if it is there (its columns, indexes and permissions come back with it). If it
is not: Lists, Show the plan, Create makes the list again, empty; then Restore a backup puts its records back. The list's own permissions
are set again with the permissions' Apply.

**3. The site is lost.** Ask the farm administrator for a restore of the site first: it brings back the pictures, the groups and the
permissions, which no file holds. Then, or instead, follow "Restoring on a new site" with the newest backup: what was written after that
backup was taken is gone.

**4. Moving to a new site.** On the old site take a backup (it need not be at this version: no Apply). Follow "Restoring on a new site".
Compare must be clean before the old site is retired. Then point the iPads' links and QR codes to the new address: a printed QR code holds
the old one.

**5. Going back one release.** If the lists were not changed (no Apply was pressed), put the previous package's pages back in the folder:
from the document library's version history, or from the package's zip. If Apply raised the lists' version, the older pages stop with
`PMS-LST-012`: Setup never removes a column and cannot lower a version. The way back is then the farm's restore of the site from before
Apply. A backup file taken before Apply holds the data, but only this release's Setup (or a later one) restores it, and onto lists of its
own version: it is the way forward again after the site is put right, not a way to an older version. This is why Apply asks for a backup
first and why the farm's own backup matters.

## The sizes

Manage, **Capacity** ("How big is this site") reads the number of items in every list and holds each against SharePoint's list view
threshold of 5,000: room below three fifths of it, watch from there, act from nine tenths. It names the lists that grow with every session
(PMSParticipants, PMSParticipantAnswers, PMSGuestList, PMSGuestQRCodes, PMSVisitLog, PMSSessionSummary, PMSAuditLog,
PMSMailOutbox) and, from watch on, says what to do: take a backup, then
delete the sessions no longer needed. 5,000 is SharePoint Server's default: a farm administrator can have set another, and the card says so.
It only reads.
