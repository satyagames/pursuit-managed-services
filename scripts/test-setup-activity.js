// Prompt 50, Phase E: Setup's Activity record, what this page did in this visit, newest first: each entry's time, what ran, its words (the counts) and
// how it ended, in a word, never colour alone; Download as text gives the same, as a file named for the site and the minute. In the page's memory only:
// nothing is written to SharePoint and no list is made (lib/setup/activity.js). Run: node --test scripts/test-setup-activity.js (part of npm test).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACTIVITY_LIMIT, OUTCOMES, activityFileName, activityText, addEntry } from '../migration/src/lib/setup/activity.js';

const at = (hour, minute, second = 0) => new Date(2026, 11, 8, hour, minute, second).toISOString();

describe('the Activity record (Prompt 50, Phase E)', () => {
  it('newest first; every way an action ends has a word', () => {
    let entries = [];
    entries = addEntry(entries, { what: 'Backup', words: 'Backup ready: 2 clients.', state: 'ok', at: at(9, 1) });
    entries = addEntry(entries, { what: 'Delete sessions', words: 'Stopped: 3 items are left.', state: 'stopped', at: at(9, 2) });
    assert.deepEqual(entries.map((entry) => entry.what), ['Delete sessions', 'Backup']);
    assert.deepEqual(OUTCOMES, { ok: 'Done', stopped: 'Stopped', refused: 'Refused', changed: 'Not run: the numbers changed', failed: 'Failed' });
    assert.equal(entries[0].outcome, 'Stopped');
    assert.equal(addEntry([], { what: 'X', words: 'y', state: 'odd', at: at(9, 3) })[0].outcome, 'odd', 'a state with no word is shown as it is');
  });

  it('keeps the newest entries only, so a long visit cannot fill the page', () => {
    let entries = [];
    for (let count = 0; count < ACTIVITY_LIMIT + 5; count += 1) entries = addEntry(entries, { what: `Step ${count}`, words: '', state: 'ok', at: at(9, 0, count % 60) });
    assert.equal(entries.length, ACTIVITY_LIMIT);
    assert.equal(entries[0].what, `Step ${ACTIVITY_LIMIT + 4}`);
  });

  it('Download as text: a heading, the site, when, the line that nothing was written, then each entry, newest first', () => {
    const entries = addEntry(addEntry([], { what: 'Add an admin', words: 'Added Asha Rao.', state: 'ok', at: at(9, 1, 5) }),
      { what: 'Delete client', words: 'Your account may not delete items in PMSActivities.', state: 'refused', at: at(9, 4, 30) });
    const text = activityText(entries, { title: 'Pursuit Managed Services Setup', siteUrl: 'https://tenant.example/sites/cec', at: new Date(2026, 11, 8, 9, 5) });
    assert.equal(text, [
      'Pursuit Managed Services Setup: what this page did in this visit',
      'Site: https://tenant.example/sites/cec',
      'Written down: 8 Dec 2026, 09:05',
      'This record was kept in the page only: nothing of it was written to SharePoint.',
      '',
      '09:04:30  Delete client  Refused',
      '          Your account may not delete items in PMSActivities.',
      '09:01:05  Add an admin  Done',
      '          Added Asha Rao.',
      '',
    ].join('\n'));
    assert.match(activityText([], { title: 'T', siteUrl: null, at: new Date(2026, 11, 8, 9, 5) }), /^T: what this page did in this visit\nSite: the local server\n.*\n.*\n\nNothing yet\.\n$/);
  });

  it('the file is named for the site and the minute', () => {
    assert.equal(activityFileName('https://tenant.example/sites/cec', new Date(2026, 11, 8, 9, 5)), 'pms-setup-activity-cec-2026-12-08-0905.txt');
    assert.equal(activityFileName(null, new Date(2026, 11, 8, 9, 5)), 'pms-setup-activity-local-2026-12-08-0905.txt');
  });
});
