// Prompt 73, Phase 4: Setup's Restore a backup card. Its words as plain rules (lib/setup/restore-card.js): the card's name, why it cannot run yet
// and which card to open, the one question before it writes, what a row leaves out, the pictures, the old site's missing columns, and what to do
// by hand afterwards. And the card's source: it keeps the id the rail and the specs know (import-heading), takes several files, has the three
// steps of a version 2 file, keeps the version 1 import as it was, and runs Check Lists itself, so it works after a reload.
// Run: node --test scripts/test-setup-restore-card.js (also part of npm test)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  FILE_LABEL, NEXT_STEPS, RESTORE_LEAD, RESTORE_TITLE, V1_NOTE, missingColumnWords, notReadyWords, pictureWords, restoreQuestion, skippedWords,
} from '../migration/src/lib/setup/restore-card.js';
import { AREAS } from '../migration/src/lib/setup/overview.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const card = readFileSync(path.join(ROOT, 'migration/src/setup/MoveContentCard.svelte'), 'utf8');

describe('the words of Restore a backup (Prompt 73, Phase 4)', () => {
  it('the card is named Restore a backup, and says what it never does', () => {
    assert.equal(RESTORE_TITLE, 'Restore a backup');
    assert.match(RESTORE_LEAD, /never changes or removes a record that is here, never makes a session live, and can be pressed again/);
    assert.equal(FILE_LABEL, 'Backup file, or all the parts of one backup');
    assert.match(V1_NOTE, /version 1 file: it holds the content only .* imported as before, with Import Missing Records/);
  });

  it('says why it cannot run yet, and which card to open', () => {
    assert.equal(notReadyWords({ ready: true, checked: true }), '');
    assert.match(notReadyWords({ ready: false, checked: false }), /checked first \(Check Lists\)/);
    const words = notReadyWords({ ready: false, checked: true, status: 'List configuration needs attention.', version: { state: 'ok', words: 'The lists are the version this app needs.' } });
    assert.equal(words, 'Nothing can be restored yet: List configuration needs attention. Open Lists: on a new site press Show the plan, then Create; on a site of an older version press Apply; then Mark the site as ready. Then come back here: the file is still chosen.');
    assert.match(notReadyWords({ ready: false, checked: true, status: 'x', version: { state: 'problem', words: 'The lists are of version 13. Apply them.' } }), /^Nothing can be restored yet: The lists are of version 13\. Apply them\. Open Lists/);
  });

  it('asks once before it writes: how many records, from which backup, and that nothing here is touched and no session goes live', () => {
    const asked = restoreQuestion({ totals: { create: 1204, here: 3, skipped: 2 } }, { takenAt: '2026-12-19T09:05:00.000Z', site: 'https://tenant.example/sites/old' });
    assert.equal(asked.title, 'Restore 1,204 records on this site?');
    assert.equal(asked.confirm, 'Restore');
    assert.match(asked.lead, /^From the backup of 2026-12-19 09:05 UTC taken at https:\/\/tenant\.example\/sites\/old\. It creates the records that are not here; the 3 that are here are not touched, and nothing is removed\. No session is made live\./);
    assert.equal(restoreQuestion({ totals: { create: 1, here: 0, skipped: 0 } }, { takenAt: '2026-12-19T09:05:00.000Z', site: null }).title, 'Restore 1 record on this site?');
  });

  it('a row says what it leaves out and why; the pictures this site lacks by name; the columns the old site lacked', () => {
    assert.equal(skippedWords({ list: 'tracks', skipped: [] }), '');
    assert.equal(skippedWords({ list: 'tracks', skipped: [{ reason: 'orphan', count: 2, words: 'its session is neither in the file nor on this site' }, { reason: 'unsupported column', count: 1, words: 'a column this build does not know', columns: ['mood'] }] }),
      '2 iPads: its session is neither in the file nor on this site; 1 iPad: a column this build does not know (mood)');
    assert.equal(pictureWords({ named: 0, missing: [], unread: false }), 'The file names no picture.');
    assert.equal(pictureWords({ named: 3, missing: [], unread: false }), 'All 3 pictures the file names are in this site\'s picture library.');
    assert.equal(pictureWords({ named: 3, missing: ['a.png', 'b.png'], unread: false }), '2 of the 3 pictures the file names are not in this site\'s picture library; copy them from the old site\'s library (the same file names): a.png, b.png.');
    assert.match(pictureWords({ named: 40, missing: Array.from({ length: 30 }, (_, at) => `p${at}.png`), unread: false }), /p11\.png, and 18 more\.$/);
    assert.match(pictureWords({ named: 3, missing: [], unread: true }), /could not be read: copy the old library's files into it\.$/);
    assert.equal(missingColumnWords({}, {}), '');
    assert.equal(missingColumnWords({ sessions: ['IsLive', 'LiveSince'] }, { sessions: 'PMSClientSessions' }),
      'The old site\'s lists were of an older version, so the file holds nothing for: PMSClientSessions (IsLive, LiveSince). Those columns stay empty here.');
  });

  it('lists what a restore cannot do, in order: the admins\' PINs, the pictures, the site groups and site access, the iPads\' accounts, Check Lists, a test email', () => {
    assert.equal(NEXT_STEPS.length, 6);
    const order = [/admins and their PINs/, /Copy the pictures/, /Add the people to the site groups \(Site groups\).*Check site access in People/, /iPads' accounts in their group/, /Check Lists/, /Send a test email/];
    order.forEach((words, at) => assert.match(NEXT_STEPS[at], words));
  });
});

describe('the card (Prompt 73, Phase 4)', () => {
  it('keeps its id, which the rail and the specs know, under its new name', () => {
    assert.match(card, /<SetupCard id="import-heading" title=\{RESTORE_TITLE\}>/);
    assert.equal(AREAS.find((area) => area.id === 'move').target, 'import-heading');
    assert.doesNotMatch(card, /title="Moving content/);
  });

  it('takes several files, labelled, and reads them as they are chosen', () => {
    assert.match(card, /<label class="setup-file-label" for="seed">\{FILE_LABEL\}<\/label>/);
    assert.match(card, /<input id="seed" type="file" accept="\.json,application\/json" multiple /);
    assert.match(card, /await openBackup\(files\)/);
  });

  it('a version 2 file has Check the file, Restore and Compare; Restore asks once, plans first, and can be stopped', () => {
    for (const name of ['Check the file', 'Restore', 'Compare']) assert.match(card, new RegExp(`>${name}</button>`));
    assert.match(card, /if \(!await ask\(restoreQuestion\(planned, source\.meta\)\)\)/);
    assert.equal(card.split('await ask(').length - 1, 3, 'one question for a restore, the version 1 import\'s own, and Refresh summaries\' (Prompt 77)');
    assert.ok(card.indexOf('await planRestore(source, site);\n      plan = planned;') < card.indexOf('await runRestore('), 'the plan before any write');
    assert.match(card, /<SetupProgress [^>]*onStop=/);
  });

  it('works after a reload: it runs Check Lists itself, and says why and where when the lists are not ready; it is not greyed for a version 2 file', () => {
    assert.match(card, /if \(!page\.ready && !page\.checked\) await checkLists\(\);/);
    assert.match(card, /notReadyWords\(\{ ready: page\.ready, checked: page\.checked, status: page\.status, version: page\.version \}\)/);
    for (const id of ['restore-check', 'restore-run', 'restore-compare']) assert.match(card, new RegExp(`disabled=\\{page\\.busy \\|\\| blocked\\} data-testid="${id}"`), `${id} does not wait for Check Lists`);
  });

  it('a version 1 file is imported as before: the same button, question, limit and words', () => {
    assert.match(card, /disabled=\{page\.busy \|\| !page\.ready \|\| !files\.length\}>/);
    assert.match(card, /'Import Missing Records'\}/);
    assert.match(card, /title: 'Create missing starter records\?'/);
    assert.match(card, /Select a seed JSON file smaller than 5 MB\./);
    assert.match(card, /`Complete: \$\{imported\} imported, \$\{results\.length - imported\} already present\./);
    assert.match(card, /Earlier successful records remain; a retry skips them\./);
  });

  it('a difference is said in a word, not by colour alone, and names the list', () => {
    assert.match(card, /<strong>Different:<\/strong> \{row\.words\}/);
    assert.match(card, /<th scope="row">\{row\.title\}<\/th>/);
  });
});
