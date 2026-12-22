// Prompt 73, Phase 6: what Setup remembers of a backup, and how big the site is (lib/setup/backup-note.js). A backup is a download (decision
// D1), so the app reminds: a downloaded backup leaves one audit line and a note in the settings list under a key of its own (no new column);
// the Overview says "Last backup: 3 days ago, 1,204 answers", in amber after 7 days or when the site has grown since; Create says to take a
// backup before it changes lists that are in use; Capacity sets each list against SharePoint's 5,000-item threshold. On the mocked SharePoint.
// Run: node --test scripts/test-setup-backup-note.js (also part of npm test)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as ds from '../migration/src/lib/data/dataService.js';
import { AUDIT_ACTIONS } from '../migration/src/lib/access/audit.js';
import {
  BACKUP_OLD_DAYS, LAST_BACKUP_ITEM, LAST_RESTORE_ITEM, NO_BACKUP, THRESHOLD, agoWords, backupFirstWords, capacityLine, capacityRows, lastBackupLine,
  noteBackup, noteRestore, readNotes,
} from '../migration/src/lib/setup/backup-note.js';
import { fileRecord } from '../migration/src/lib/setup/backup.js';
import { AREAS, areaStatuses } from '../migration/src/lib/setup/overview.js';
import { createSharePointFake } from './sharepoint-fake.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-19T12:00:00Z');

describe('the note of the last backup (Prompt 73, Phase 6)', () => {
  it('a downloaded backup leaves one audit line and one item of the settings list, under its own key; a second backup changes that item, and adds no other', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    assert.deepEqual(await readNotes(ds), { backup: null, restore: null, words: '' });
    fake.reset();
    const untold = await noteBackup(ds, { counts: { clients: 3, sessions: 10, tracks: 500, responses: 1204 }, parts: 1, includes: ['clients', 'sessions', 'tracks', 'responses'], actor: 'owner@example.com', now: new Date(NOW - 3 * DAY) });
    assert.equal(untold, '');
    assert.deepEqual(fake.writes().map((entry) => entry.list), ['auditlog', 'appsettings'], 'two writes: the line and the note');
    const [line] = fake.lists.get('auditlog');
    assert.ok(AUDIT_ACTIONS.includes(line.Action), 'a word the audit list already has: no page carries a new one');
    assert.deepEqual([line.Action, line.Actor, line.Detail], ['content', 'owner@example.com', 'Backup taken: 1,717 records (10 sessions, 500 iPads, 1,204 answer items), in 1 file']);
    const item = fake.item('appsettings', LAST_BACKUP_ITEM);
    assert.deepEqual(JSON.parse(item.Title), { at: new Date(NOW - 3 * DAY).toISOString(), by: 'owner@example.com', records: 1717, sessions: 10, answers: 1204, parts: 1 });
    assert.ok(item.Title.length <= 255);
    assert.deepEqual(Object.keys(item).filter((column) => !['Id', 'Title', 'AppId', '__metadata'].includes(column)), [], 'no column but the key and the Title');

    const notes = await readNotes(ds);
    assert.equal(lastBackupLine(notes.backup, { now: NOW }).words, 'Last backup: 3 days ago, 1,204 answers.');
    fake.reset();
    await readNotes(ds);
    assert.equal(fake.count(), 1, 'both notes in one read');

    await noteBackup(ds, { counts: { sessions: 11 }, parts: 2, includes: ['sessions'], now: new Date(NOW) });
    assert.equal(fake.lists.get('appsettings').filter((row) => row.AppId === LAST_BACKUP_ITEM).length, 1, 'the same item');
    assert.equal(fake.lists.get('auditlog').at(-1).Detail, 'Backup taken: 11 records (11 sessions), without the answers, in 2 files');
    assert.equal(lastBackupLine((await readNotes(ds)).backup, { now: NOW }).words, 'Last backup: less than an hour ago, without the answers.');
  });

  it('a restore leaves its note until its to-dos are put away; neither note is ever in a backup', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await noteRestore(ds, { takenAt: '2026-12-19T09:05:00.000Z', site: 'https://tenant.example/sites/old', created: 1700, now: new Date(NOW) });
    assert.deepEqual((({ itemId, ...note }) => note)((await readNotes(ds)).restore), { at: new Date(NOW).toISOString(), takenAt: '2026-12-19T09:05:00.000Z', site: 'https://tenant.example/sites/old', created: 1700, done: false });
    await noteRestore(ds, { takenAt: '2026-12-19T09:05:00.000Z', site: 'https://tenant.example/sites/old', created: 1700, done: true, now: new Date(NOW) });
    assert.equal((await readNotes(ds)).restore.done, true);
    assert.equal(fake.lists.get('appsettings').filter((row) => row.AppId === LAST_RESTORE_ITEM).length, 1);
    for (const key of [LAST_BACKUP_ITEM, LAST_RESTORE_ITEM]) assert.equal(fileRecord('appsettings', { id: key, name: '{}' }), null, `${key} is this site's own: not in a file`);
  });

  it('what could not be written is said, and never stops the download', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    fake.forbid();
    const untold = await noteBackup(ds, { counts: { sessions: 1 }, parts: 1, includes: ['sessions'], now: new Date(NOW) });
    assert.match(untold, /^The backup is on your computer; this site could not be told of it: the audit line \(.*\) and the note of when it was taken \(.*\)\.$/);
  });
});

describe('the Overview\'s line (Prompt 73, Phase 6)', () => {
  const note = { at: new Date(NOW - 3 * DAY).toISOString(), answers: 1204, sessions: 10 };

  it('says when, and how many answers; or that none was taken from this page', () => {
    assert.deepEqual(lastBackupLine(note, { now: NOW }), { words: 'Last backup: 3 days ago, 1,204 answers.', attention: false, why: '' });
    const none = lastBackupLine(null, { now: NOW });
    assert.equal(none.words, 'No backup was taken from this page.');
    assert.equal(NO_BACKUP, none.words);
    assert.equal(none.attention, true);
    assert.equal(agoWords(DAY), 'yesterday');
    assert.equal(agoWords(5 * 60 * 60 * 1000), '5 hours ago');
    assert.equal(agoWords(60 * 60 * 1000), '1 hour ago');
  });

  it('is in amber, with why, after 7 days, or when the site holds 5 sessions or 500 answer items more than the backup', () => {
    assert.equal(BACKUP_OLD_DAYS, 7);
    assert.equal(lastBackupLine({ ...note, at: new Date(NOW - 7 * DAY).toISOString() }, { now: NOW }).attention, false, '7 days is not yet old');
    const old = lastBackupLine({ ...note, at: new Date(NOW - 8 * DAY).toISOString() }, { now: NOW });
    assert.deepEqual([old.words, old.attention, old.why], ['Last backup: 8 days ago, 1,204 answers.', true, 'It is more than 7 days old: take a new one (Backup, under Manage).']);
    const sizes = (sessions, responses) => [{ key: 'sessions', count: sessions }, { key: 'responses', count: responses }];
    assert.equal(lastBackupLine(note, { now: NOW, sizes: sizes(14, 1204) }).attention, false);
    assert.equal(lastBackupLine(note, { now: NOW, sizes: sizes(15, 1204) }).why, 'The site holds 5 more sessions than that backup: take a new one.');
    assert.equal(lastBackupLine(note, { now: NOW, sizes: sizes(10, 1704) }).why, 'The site holds 500 more answer items than that backup: take a new one.');
    assert.equal(lastBackupLine(note, { now: NOW, sizes: [{ key: 'sessions', count: null }] }).attention, false, 'a count that could not be read says nothing');
    assert.equal(lastBackupLine({ ...note, answers: null }, { now: NOW }).why, 'It holds no answers: take one with Include answers.');
  });

  it('the Overview shows it with a word beside the dot and a way to Backup, and lists what a restore left to do until it is put away', () => {
    const card = read('migration/src/setup/OverviewCard.svelte');
    assert.match(card, /data-testid="overview-backup"/);
    assert.match(card, /lastBackupLine\(page\.notes\?\.backup \?\? null, \{ sizes: page\.sizes\?\.lists \?\? null \}\)/);
    assert.match(card, /setup-dot--warn" aria-hidden="true"><\/span>Needs attention<\/span>/);
    assert.match(card, /data-testid="after-restore"/);
    // (Prompt 77: the list is one component, the restore card's and the Overview's; every step is drawn, and the site groups' step has its count and link.)
    assert.match(card, /<AfterRestoreSteps labelledby="after-restore-heading" \/>/);
    assert.match(read('migration/src/setup/AfterRestoreSteps.svelte'), /\{#each NEXT_STEPS as step \(step\)\}\s*<li>\{step\}/);
    assert.match(card, />Done: put this list away<\/button>/);
    const state = read('migration/src/lib/setup/setup-state.svelte.ts');
    assert.match(state, /if \(!found\.problem\) await readBackupNotes\(\);/, 'read with the version, as the page opens and on Refresh');
  });
});

describe('before the lists of a site in use are changed (Prompt 73, Phase 6)', () => {
  it('Create\'s question says to take a backup first and names the last one; a backup taken in this visit is enough', () => {
    assert.equal(backupFirstWords({ at: new Date(NOW - 3 * DAY).toISOString(), answers: 1204, sessions: 10 }, false, NOW),
      'These lists are in use: take a backup first (Backup, under Manage), so that the site can be put back as it is. Last backup: 3 days ago, 1,204 answers.');
    assert.equal(backupFirstWords(null, false, NOW), 'These lists are in use: take a backup first (Backup, under Manage), so that the site can be put back as it is. No backup was taken from this page.');
    assert.equal(backupFirstWords(null, true, NOW), 'A backup was taken in this visit.');
    const card = read('migration/src/setup/ListsCard.svelte');
    assert.match(card, /const inUse = Boolean\(site\?\.lists\.has\(String\(titles\?\.clients \?\? ''\)\.toLowerCase\(\)\)\);/, 'in use: the clients list is on the site');
    assert.match(card, /backupFirstWords\(page\.notes\?\.backup \?\? null, page\.backupAt !== null\)/);
  });

  it('the Backup card tells the site once the file is downloaded, and says the app cannot take a backup by itself', () => {
    const card = read('migration/src/setup/BackupCard.svelte');
    assert.ok(card.indexOf('for (const part of taken.parts) download(part.blob, part.name);') < card.indexOf('await noteBackup(dataService,'), 'the note after the download, never before');
    assert.match(card, /The app cannot take a backup by itself: it is a file you download/);
  });
});

describe('Capacity: how big this site is (Prompt 73, Phase 6)', () => {
  const sizes = [
    { key: 'clients', title: 'PMSClients', count: 12 }, { key: 'responses', title: 'PMSResponses', count: 4600 }, { key: 'tracks', title: 'PMSParticipantTracks', count: 3000 },
    { key: 'auditlog', title: 'PMSAuditLog', count: 2999 }, { key: 'sessions', title: 'PMSClientSessions', count: null, message: '404: no list' },
  ];

  it('each list against the 5,000 threshold: Room, Watch from three fifths, Act from nine tenths; the fullest first; what to do from Watch on', () => {
    assert.equal(THRESHOLD, 5000);
    const rows = capacityRows(sizes);
    assert.deepEqual(rows.map((row) => [row.title, row.items, row.share, row.word, row.growing]), [
      ['PMSResponses', '4,600', '92%', 'Act', true], ['PMSParticipantTracks', '3,000', '60%', 'Watch', true], ['PMSAuditLog', '2,999', '60%', 'Room', true],
      ['PMSClients', '12', '0%', 'Room', false], ['PMSClientSessions', 'Could not be read', '', 'Not read', false],
    ]);
    assert.match(rows[0].pointer, /^Take a backup, then delete the sessions that are no longer needed \(Sessions\)/);
    assert.equal(rows[2].pointer, '');
    assert.equal(rows[4].pointer, '404: no list');
    assert.equal(capacityRows([{ key: 'auditlog', title: 'PMSAuditLog', count: 4500 }])[0].pointer, 'It is a log: take a backup; older lines can then be deleted in SharePoint by a site owner.');
    assert.equal(capacityRows([{ key: 'clients', title: 'PMSClients', count: 3000 }])[0].pointer, 'It grows only as people add to it: look for clients that are no longer needed (Clients), and for orphans (Cleanup).');
    assert.deepEqual(capacityRows([{ key: 'logoLibrary', title: 'PMSClientImages', count: 3 }]), [], 'the lists only');
  });

  it('says it in one line', () => {
    assert.equal(capacityLine(capacityRows(sizes)), '10,611 items in 5 lists. Act: PMSResponses (4,600) is at or near SharePoint\'s 5,000-item list view threshold.');
    assert.equal(capacityLine(capacityRows(sizes.slice(2))), '5,999 items in 3 lists. Watch: PMSParticipantTracks (3,000). No list is near SharePoint\'s 5,000-item list view threshold yet.');
    assert.equal(capacityLine(capacityRows(sizes.slice(0, 1))), '12 items in 1 lists. Every list has room: none is past three fifths of SharePoint\'s 5,000-item list view threshold.');
  });

  it('is a card of Manage that only reads: Not checked until read, Needs attention while a list is at nine tenths', () => {
    assert.deepEqual(AREAS.find((area) => area.id === 'capacity'), { id: 'capacity', title: 'Capacity', group: 'manage', target: 'capacity-heading' });
    const facts = { local: false, blocked: false, version: 'ok', check: null, admins: 1, sizes: null, selfTest: null };
    assert.equal(areaStatuses(facts).capacity.word, 'Not checked');
    assert.equal(areaStatuses({ ...facts, sizes: sizes.slice(2) }).capacity.word, 'Ready');
    assert.equal(areaStatuses({ ...facts, sizes }).capacity.word, 'Needs attention');
    const card = read('migration/src/setup/CapacityCard.svelte');
    assert.match(card, /<SetupCard id="capacity-heading" title="Capacity" lead="How big is this site:/);
    assert.doesNotMatch(card, /sendToSharePoint|addAccessRecord|writeNote|noteBackup/, 'it writes nothing');
    assert.match(card, /setup-dot--\{row\.tone\}" aria-hidden="true"><\/span>\{row\.word\}<\/span>/, 'a word beside the dot');
  });
});
