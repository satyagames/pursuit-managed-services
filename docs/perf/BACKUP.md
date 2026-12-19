# Backup and restore: what they cost (Prompt 73)

Measured on the mocked SharePoint (`scripts/sharepoint-fake.js`), which counts every request. It is the fake, not the real site: how long the
farm takes to answer a page of 1,000 items or a request of 50 creates is [QA-TESTING.md](../../QA-TESTING.md)'s to see (items 627 to 640). The
runbook is [docs/BACKUP.md](../BACKUP.md).

Two sites, each with one client: **A**, 10 ended sessions with 50 iPads each (500 iPads, 500 answer items; 1,011 records in the file);
**B**, one session with 50,000 iPads and 50,000 answer items (100,002 records). Restore is onto an empty site whose lists are made.

| Step | A: 10 sessions, 50 iPads each | B: 1 session, 50,000 answer items |
|---|---|---|
| **Backup** (reads only) | 21 requests | 317 requests |
| **Check the file** (the plan; reads only) | 19 requests | 19 requests |
| **Restore** (its own plan included) | 48 requests, of which 21 `$batch` | 2,028 requests, of which 2,000 `$batch` |
| **Compare** (reads only) | 36 requests | 350 requests |
| Records created | 1,011 | 100,002 |
| The file | 1 part | 1 part |

## How the figures come about

- **Backup:** one token and one `$batch` to learn which columns each list has (so a site one version older is read without Apply), then
  every list page by page through the next link: 1,000 items a page, 200 where an item can be long (the answer items, the session
  summaries, the email log, the clients and the brand templates). One read of the picture library's file names. Site A is one page a list
  (the answer items three). Site B: 50 pages of iPads, 250 of answer items. On SharePoint it waits 100 ms between pages, and on a 429, 503
  or 504 waits longer and asks again.
- **After the download** the page writes one audit line and the `last-backup` note (one read of the notes, one write) and reads the
  notes again: up to four small requests more, not counted above.
- **Check the file:** the ids of each list on the site, page by page, the settings item, and the library's file
  names. It writes nothing.
- **Restore:** the plan again, then each list's missing records, 50 creates to a `$batch`, one request at a time. The first record of
  a list SharePoint has not written to yet goes alone (it settles the list's item type), which is the single POSTs. One audit line at
  the end. 100,000 records are 2,000 requests.
- **Compare:** every list of the file read whole from the site, in the same pages as Backup, and its ids once more.

## Memory

The file is never one string: each page of a list is turned to text, at most about a megabyte at a time, and put away as a `Blob`
(`createBackupWriter` in `migration/src/lib/setup/backup.js`). `scripts/test-setup-restore.js` takes a backup of 50,000 answer items with a
small part size and asserts the largest single string held, that it splits into parts, and that every part reads back. A part is closed at
about 40 MB; Restore takes parts of up to 250 MB.

## Patience

Setup's long writes (Create's lists and columns, the restore's requests) wait 60 seconds for an answer where the pages wait 20, and are
tried up to three times, each new try only after a read that says whether the last one landed (`sendPatiently` in
`migration/src/lib/data/bulk.js`; `migration/src/lib/setup/provision.js`). The pages' own 20-second wait is unchanged.

To measure again: take the two sites of `scripts/test-setup-restore.js`'s round trip at the sizes above and count `fake.requests` around
`takeBackup`, `planRestore`, `runRestore` and `compareRestore`.
