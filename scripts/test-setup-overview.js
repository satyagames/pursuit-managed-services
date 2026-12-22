// Prompt 50, Phase A: Setup's Overview and its rail, as plain rules (lib/setup/overview.js) and the one size read (lib/setup/setup-checks.js
// readListSizes). How full a list is, in a word and never colour alone; each rail item's state; the one or two next steps, in order; whether the page
// opens on Overview or on Set up; the live session in words; and the split of SetupApp.svelte (no Setup file over 400 lines).
// Run: node --test scripts/test-setup-overview.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AREAS, LOCK_LINE, SIZE_LIMIT_LINE, STATUS_WORDS, areaStatuses, checkSummary, nextSteps, opensOnSetup, sizeRows, sizeState, waitingLine,
} from '../migration/src/lib/setup/overview.js';
import { readListSizes } from '../migration/src/lib/setup/setup-checks.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** What the page knows as it opens on a ready site, before anything is pressed. */
const READY = { local: false, blocked: false, version: 'ok', check: null, admins: 2, sizes: null, selfTest: null };

describe('how full a list is', () => {
  it('fine under 3,000, getting full from 3,000, near the limit from 4,500, each with its word', () => {
    assert.deepEqual([0, 2_999, 3_000, 4_499, 4_500, 9_000].map((count) => sizeState(count).word),
      ['Fine', 'Fine', 'Getting full', 'Getting full', 'Near the limit', 'Near the limit']);
    assert.deepEqual([10, 3_000, 4_500].map((count) => sizeState(count).tone), ['ok', 'warn', 'danger']);
    assert.equal(sizeState(null).word, 'Not read');
  });

  it('the rows say SharePoint\'s 5,000 limit beside a list that is getting full, and keep the order they were read in', () => {
    const rows = sizeRows([{ key: 'clients', title: 'PMSClients', count: 12 }, { key: 'responses', title: 'PMSParticipantAnswers', count: 3_200 },
      { key: 'uservisitlogs', title: 'PMSVisitLog', count: null, message: '403: Access denied.' }]);
    assert.deepEqual(rows.map((row) => [row.title, row.items, row.word]),
      [['PMSClients', '12', 'Fine'], ['PMSParticipantAnswers', '3,200', 'Getting full'], ['PMSVisitLog', 'Could not be read', 'Not read']]);
    assert.equal(rows[1].note, SIZE_LIMIT_LINE);
    assert.equal(rows[0].note, '');
    assert.equal(rows[2].note, '403: Access denied.');
    assert.match(SIZE_LIMIT_LINE, /5,000/);
  });
});

describe('the rail: each area in a word', () => {
  it('a ready site: Overview, This copy and Lists ready, Admins ready, the optional ones optional', () => {
    const states = areaStatuses(READY);
    assert.deepEqual(Object.fromEntries(Object.entries(states).map(([id, state]) => [id, state.word])), {
      overview: 'Ready', copy: 'Ready', lists: 'Ready', participants: 'Not checked', admins: 'Ready', sitegroups: 'Not checked', mail: 'Optional', samples: 'Optional', templates: 'Optional', selftest: 'Optional', move: 'Optional', access: 'Not checked', sessions: 'Not checked', clients: 'Not checked', cleanup: 'Not checked', backup: 'Optional', capacity: 'Not checked', pins: 'Ready', activity: 'Optional',
    });
    assert.deepEqual(Object.values(STATUS_WORDS), ['Ready', 'Needs attention', 'Optional', 'Not checked']);
  });

  it('while the version is read, Overview and Lists are not checked; with no admin, Admins needs attention', () => {
    const states = areaStatuses({ ...READY, version: 'reading', admins: null });
    assert.equal(states.overview.word, 'Not checked');
    assert.equal(states.lists.word, 'Not checked');
    assert.equal(states.admins.word, 'Not checked');
    assert.equal(areaStatuses({ ...READY, admins: 0 }).admins.word, 'Needs attention');
  });

  it('lists of another version, a settings problem, a check with problems, a failed self-test or a list near its limit need attention', () => {
    assert.equal(areaStatuses({ ...READY, version: 'problem' }).lists.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, version: 'problem' }).overview.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, blocked: true }).copy.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, check: { lists: 16, problems: 3, listsWithProblems: 2 } }).lists.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, check: { lists: 16, problems: 0, listsWithProblems: 0 } }).lists.word, 'Ready');
    assert.equal(areaStatuses({ ...READY, selfTest: 'failed' }).selftest.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, selfTest: 'passed' }).selftest.word, 'Ready');
    assert.equal(areaStatuses({ ...READY, sizes: [{ key: 'responses', title: 'A', count: 4_600 }] }).overview.word, 'Needs attention');
  });

  it('every area the rail names has an id, a title and a group, and the Set up group is in today\'s order', () => {
    assert.deepEqual(AREAS.filter((area) => area.group === 'setup').map((area) => area.title),
      ['This copy', 'Lists', 'Who can open the participant page', 'Admins', 'Site groups', 'Email sending', 'Sample clients', 'Starter templates', 'Self-test', 'Restore a backup']); // (Starter templates: Prompt 54, Phase 5; Email sending: Prompt 69; Restore a backup, until then Move content: Prompt 73; Who can open the participant page, after Lists: Prompt 74; Site groups, after Admins: Prompt 77)
    // (Prompt 74) The card's word: Not checked until it is read on SharePoint, then Ready or Needs attention by its findings; the local server has no groups.
    assert.deepEqual(AREAS.find((area) => area.id === 'participants'), { id: 'participants', title: 'Who can open the participant page', group: 'setup', target: 'participant-access-heading' });
    assert.equal(areaStatuses({ ...READY, participantAccess: 'ready' }).participants.word, 'Ready');
    assert.equal(areaStatuses({ ...READY, participantAccess: 'attention' }).participants.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, local: true }).participants.word, 'Optional');
    // (Prompt 77) Site groups: not checked until read, then by whether someone waits; the number is a next step that leads to the card.
    assert.equal(areaStatuses(READY).sitegroups.word, 'Not checked');
    assert.equal(areaStatuses({ ...READY, waiting: 36 }).sitegroups.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, waiting: 0 }).sitegroups.word, 'Ready');
    assert.equal(areaStatuses({ ...READY, local: true }).sitegroups.word, 'Optional');
    assert.deepEqual(nextSteps({ ...READY, waiting: 36 })[0], { text: '36 people wait for site access. Add them to the site groups.', target: 'site-groups-heading' });
    assert.equal(waitingLine(1), '1 person waits for site access.');
    assert.equal(AREAS[0].id, 'overview');
    for (const area of AREAS) assert.match(area.target, /^[a-z-]+-heading$/, `${area.id} points at its card's heading`);
  });

  it('(Phase B) the Manage group: Sessions, not checked until read, ready once read, optional for anyone who does not own the site', () => {
    assert.deepEqual(AREAS.filter((area) => area.group === 'manage').map((area) => [area.title, area.target]), [['Access management', 'access-heading'], ['Sessions', 'sessions-heading'], ['Clients', 'manage-clients-heading'], ['Cleanup', 'cleanup-heading'], ['Backup', 'backup-heading'], ['Capacity', 'capacity-heading'], ['PIN list', 'manage-admins-heading'], ['Activity', 'activity-heading']]);
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: false, activity: 2 } }).activity.word, 'Ready', 'something was done in this visit');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: false, backup: true } }).backup.word, 'Ready', 'a backup taken in this visit');
    assert.equal(areaStatuses({ ...READY, admins: 0 }).pins.word, 'Needs attention', 'no admin: nobody can open the admin page by PIN');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: false, clients: true } }).clients.word, 'Ready', 'Clients read');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: false, orphans: 3 } }).cleanup.word, 'Needs attention', 'a scan that found orphans');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: false, orphans: 0 } }).cleanup.word, 'Ready', 'a scan that found none');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: false, read: false } }).cleanup.word, 'Optional');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: true } }).sessions.word, 'Ready');
    // (Prompt 65) Access management: not checked until read, ready, needs attention when part of what is stored is ignored or the column is missing.
    assert.equal(areaStatuses({ ...READY, access: 'ready', manage: { allowed: true } }).access.word, 'Ready');
    assert.equal(areaStatuses({ ...READY, access: 'ignored', manage: { allowed: true } }).access.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, access: 'missing', manage: { allowed: true } }).access.word, 'Needs attention');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: false, read: false } }).access.word, 'Optional');
    assert.equal(areaStatuses({ ...READY, manage: { allowed: false, read: false } }).sessions.word, 'Optional');
    assert.equal(nextSteps({ ...READY, check: { lists: 16, problems: 0, listsWithProblems: 0 }, sizes: [{ key: 'responses', title: 'A', count: 4_700 }] })[0].target, 'sessions-heading',
      'a list near its limit leads to Sessions, where old sessions are cleaned up');
  });
});

describe('where the page opens, and what to do next', () => {
  it('opens on Overview on a ready site, and on Set up when the settings or the lists are not right', () => {
    assert.equal(opensOnSetup(READY), false);
    assert.equal(opensOnSetup({ ...READY, version: 'reading' }), false);
    assert.equal(opensOnSetup({ ...READY, version: 'problem' }), true);
    assert.equal(opensOnSetup({ ...READY, version: 'error' }), true);
    assert.equal(opensOnSetup({ ...READY, blocked: true }), true);
  });

  it('one or two steps, in order: the settings, the lists, the check, an admin, then a list near its limit', () => {
    const texts = (facts) => nextSteps(facts).map((step) => step.text);
    assert.deepEqual(texts({ ...READY, blocked: true, admins: 0 }), ['Put this copy\'s settings right (This copy).']);
    assert.deepEqual(texts({ ...READY, version: 'problem', admins: 0 }), ['Make the lists: Show the plan, then Create.', 'Add an admin.']);
    assert.deepEqual(texts({ ...READY, admins: 0 }), ['Add an admin.', 'Run Check Lists.']);
    assert.deepEqual(texts(READY), ['Run Check Lists.']);
    assert.deepEqual(texts({ ...READY, check: { lists: 16, problems: 2, listsWithProblems: 1 } }), ['Fix what Check Lists found.']);
    assert.deepEqual(texts({ ...READY, check: { lists: 16, problems: 0, listsWithProblems: 0 }, sizes: [{ key: 'responses', title: 'PMSParticipantAnswers', count: 4_700 }] }),
      ['PMSParticipantAnswers is near its limit: clean up old sessions.']);
    assert.deepEqual(texts({ ...READY, check: { lists: 16, problems: 0, listsWithProblems: 0 } }), []);
    assert.ok(nextSteps({ ...READY, admins: 0 }).every((step) => /-heading$/.test(step.target)));
  });
});

describe('the words of the Overview', () => {
  it('the check in one line', () => {
    assert.equal(checkSummary(null), 'Not checked yet.');
    assert.equal(checkSummary({ lists: 16, problems: 0, listsWithProblems: 0 }), '16 lists checked: clean.');
    assert.equal(checkSummary({ lists: 16, problems: 3, listsWithProblems: 2 }), '16 lists checked: 3 problems in 2 lists.');
    assert.equal(checkSummary({ lists: 16, problems: 1, listsWithProblems: 1 }), '16 lists checked: 1 problem in 1 list.');
  });

  // (Prompt 72: the Overview's live line is of every session marked live: lib/setup/live-sessions.js liveLine, scripts/test-setup-live.js.)

  it('the Lock this page line names what the page can do', () => {
    assert.equal(LOCK_LINE, 'After setup, delete setup.html from the folder or limit it to site owners. It can make lists, add admins and delete data.');
  });
});

describe('the size read: one small read of each list and of the picture library, on request only', () => {
  const titles = { clients: 'PMSClients', responses: 'PMSParticipantAnswers', logoLibrary: 'PMSLogos' };
  it('reads each title once and says which could not be read, and whether the library is there', async () => {
    const asked = [];
    const probe = async (list, address) => {
      asked.push(address);
      if (address.includes('PMSLogos')) return { ok: false, status: 404, message: 'List does not exist.' };
      return { ok: true, data: { ItemCount: address.includes('Answers') ? 3_100 : 7 } };
    };
    const read = await readListSizes(probe, titles);
    assert.equal(asked.length, 3);
    assert.ok(asked.every((address) => /\?\$select=ItemCount$/.test(address)));
    assert.deepEqual(read.lists, [{ key: 'clients', title: 'PMSClients', count: 7 }, { key: 'responses', title: 'PMSParticipantAnswers', count: 3_100 }]);
    assert.deepEqual(read.library, { title: 'PMSLogos', present: false, words: 'Missing (404: List does not exist.)' });
  });
});

describe('Setup is split into one component per area, none over 400 lines', () => {
  it('SetupApp.svelte and every file of setup/ and lib/setup/ is under 400 lines', () => {
    const files = ['migration/src/SetupApp.svelte',
      ...readdirSync(path.join(ROOT, 'migration/src/setup')).filter((name) => !name.startsWith('sample-picture-data')).map((name) => `migration/src/setup/${name}`),
      ...readdirSync(path.join(ROOT, 'migration/src/lib/setup')).filter((name) => name !== 'list-permissions.js').map((name) => `migration/src/lib/setup/${name}`)];
    const over = files.map((file) => [file, readFileSync(path.join(ROOT, file), 'utf8').split('\n').length]).filter(([, lines]) => lines > 400);
    assert.deepEqual(over, []);
  });

  it('the page is a rail and cards: a nav of labelled groups, each area a section named by its heading', () => {
    const rail = readFileSync(path.join(ROOT, 'migration/src/setup/SetupRail.svelte'), 'utf8');
    assert.match(rail, /<nav[^>]*aria-label=/);
    assert.match(rail, /aria-current/);
    const app = readFileSync(path.join(ROOT, 'migration/src/SetupApp.svelte'), 'utf8');
    assert.doesNotMatch(app, /<h2[^>]*>\s*\d\./, 'no numbered headings: the rail replaced them');
  });
});
