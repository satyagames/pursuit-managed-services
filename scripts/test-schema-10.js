// Prompt 52, Phase 3: schema version 10. Run: node --test scripts/test-schema-10.js (part of `npm test`).
//
// What this holds: the lists are version 10; PMSClientSessions has EndTime (text, like StartTime), PMSGuestList has Industry and Region (text, not
// indexed), PMSActivities has SessionId (text, indexed: the data layer filters on it), each described in pms-schema-meta.js as added by version 10;
// no new column is named like a list-item property; and Deloitte's six industries are one constant beside the schema (lib/schema/industries.js),
// which the client's tags read too. What it does not hold: what the real site answers (QA-TESTING.md).
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { LISTS, VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { META, columnsOf } from '../migration/src/lib/schema/pms-schema-meta.js';

// (Prompt 68) The page's clock: the form and the data layer check a plan against it (no day before today, none more than two years ahead).
// It stands before every date planned here, which were fixed days that have since passed.
const PLANNED = new Date(2026, 9, 1, 9, 0);

const NEW = [
  ['sessions', 'endTime', 'EndTime', false],
  ['visitorroster', 'industry', 'Industry', false],
  ['visitorroster', 'region', 'Region', false],
  ['sections', 'sessionId', 'SessionId', true],
];

describe('schema version 10 (Prompt 52, Phase 3)', () => {
  it('the lists are version 10 or later (11 since Prompt 54: scripts/test-schema-11.js; 12 since Prompt 65: scripts/test-access-overrides.js)', () => {
    assert.equal(VERSION, 12);
  });

  for (const [list, field, column, indexed] of NEW) {
    it(`${LISTS[list].title} has ${column}, ${indexed ? 'indexed' : 'not indexed'}, added by version 10`, () => {
      const spec = LISTS[list].fields[field];
      assert.ok(spec, `${list}.${field} is in pms-schema.js`);
      assert.equal(spec.column, column);
      assert.equal(spec.kind, 'text');
      assert.equal(Boolean(spec.indexed), indexed);
      const meta = META[list].columns[column];
      assert.ok(meta, `${column} is described in pms-schema-meta.js`);
      assert.equal(meta.type, 'Text');
      assert.equal(meta.since, 10);
      assert.equal(Boolean(columnsOf(list).find((each) => each.name === column).indexed), indexed);
    });
  }

  it('the meta lists each list\'s columns in the schema\'s order', () => {
    for (const [list] of NEW) {
      assert.deepEqual(Object.keys(META[list].columns), Object.values(LISTS[list].fields).map((spec) => spec.column));
    }
  });

  it('no new column is named like a property SharePoint gives every list item', () => {
    const taken = ['displayname', 'title', 'id', 'created', 'modified', 'author', 'editor', 'name', 'attachments', 'guid'];
    for (const [, , column] of NEW) assert.ok(!taken.includes(column.toLowerCase()), column);
  });

  it('Deloitte\'s six industries are one constant beside the schema, and the client\'s tags read the same words', async () => {
    const { INDUSTRIES } = await import('../migration/src/lib/schema/industries.js');
    assert.deepEqual([...INDUSTRIES], [
      'Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care',
      'Technology, Media & Telecom',
    ]);
    assert.ok(Object.isFrozen(INDUSTRIES));
    const tags = await import('../migration/src/lib/admin/client-tags.js');
    assert.equal(tags.INDUSTRIES, INDUSTRIES, 'one list, not two');
  });
});

// ---- What the data calls do with the new columns, on the mocked SharePoint ------------------------------------------------------------------------
const realFetch = globalThis.fetch;
let pages = 0;
async function site() {
  await import('./fresh-page.js');
  const { createSharePointFake } = await import('./sharepoint-fake.js');
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?schema10=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings, now: () => PLANNED });
  fake.add('clients', { AppId: 'c-a', Title: 'A', Name: 'A', Slug: 'a', Status: 'active' });
  return { fake, ds };
}
const plan = (extra = {}) => ({ id: 'a-2026-12-09-0900', clientId: 'c-a', date: '2026-12-09', startTime: '09:00', title: 'Morning', ...extra });

describe('a session\'s end time (the owner\'s decision 1)', () => {
  afterEach(() => { globalThis.fetch = realFetch; });

  it('planSession keeps the end time it is given, and a session planned with none has none', async () => {
    const { fake, ds } = await site();
    const session = await ds.planSession(plan({ endTime: '10:30' }));
    assert.equal(session.endTime, '10:30');
    assert.equal(fake.item('sessions', 'a-2026-12-09-0900').EndTime, '10:30');
    const other = await ds.planSession(plan({ id: 'a-2026-12-09-1300', startTime: '13:00' }));
    assert.ok(!other.endTime, 'no end: the session shows its start alone');
    assert.ok(!fake.item('sessions', 'a-2026-12-09-1300').EndTime);
  });

  it('an end at or before the start is refused in plain words, and nothing is written', async () => {
    const { fake, ds } = await site();
    for (const endTime of ['08:59', '09:00']) {
      await assert.rejects(ds.planSession(plan({ endTime })), (error) => error.code === 'end-before-start' && error.message === 'The end time must be after the start time.');
    }
    assert.equal(fake.writes().length, 0);
    assert.equal(fake.lists.get('sessions').length, 0);
  });

  it('updateSessionPlan writes a new end time, clears it with an empty one, and refuses an end before the start (the new start, if that moves too)', async () => {
    const { fake, ds } = await site();
    await ds.planSession(plan({ endTime: '10:30' }));
    assert.equal((await ds.updateSessionPlan('a-2026-12-09-0900', { endTime: '11:00' })).endTime, '11:00');
    assert.equal(fake.item('sessions', 'a-2026-12-09-0900').EndTime, '11:00');
    await assert.rejects(ds.updateSessionPlan('a-2026-12-09-0900', { endTime: '08:00' }), (error) => error.code === 'end-before-start');
    await assert.rejects(ds.updateSessionPlan('a-2026-12-09-0900', { startTime: '11:30' }), (error) => error.code === 'end-before-start', 'the start moved past the end it has');
    assert.equal(fake.item('sessions', 'a-2026-12-09-0900').EndTime, '11:00', 'nothing was written by the refusals');
    assert.equal(fake.item('sessions', 'a-2026-12-09-0900').StartTime, '09:00');
    const both = await ds.updateSessionPlan('a-2026-12-09-0900', { startTime: '11:30', endTime: '12:15' });
    assert.deepEqual([both.startTime, both.endTime], ['11:30', '12:15']);
    const cleared = await ds.updateSessionPlan('a-2026-12-09-0900', { endTime: '' });
    assert.ok(!cleared.endTime);
    assert.ok(!fake.item('sessions', 'a-2026-12-09-0900').EndTime);
  });
});

describe('a guest\'s industry and region (the owner\'s decision 2)', () => {
  afterEach(() => { globalThis.fetch = realFetch; });

  it('addGuests writes them when they are given, reads them back, and writes a guest with neither exactly as before', async () => {
    const { fake, ds } = await site();
    await ds.activateClient('c-a', '2026-12-09');
    const result = await ds.addGuests('a-2026-12-09', [
      { name: 'Jordan Lee', group: 'Finance', industry: 'Financial Services', region: 'EMEA' }, 'Sam Ng', { name: 'Amal Khan', region: ' APAC ' },
    ]);
    assert.deepEqual(result.added.map((guest) => [guest.displayName, guest.industry ?? null, guest.region ?? null]), [['Jordan Lee', 'Financial Services', 'EMEA'], ['Sam Ng', null, null], ['Amal Khan', null, 'APAC']]);
    const rows = fake.lists.get('visitorroster');
    assert.deepEqual(rows.map((row) => [row.GuestName, row.Industry ?? null, row.Region ?? null]), [['Jordan Lee', 'Financial Services', 'EMEA'], ['Sam Ng', null, null], ['Amal Khan', null, 'APAC']]);
    assert.deepEqual(rows.map((row) => ['Industry' in row, 'Region' in row]), [[true, true], [false, false], [false, true]], 'a column with no value is not in the request');
    const [read] = await ds.readLists([{ list: 'visitorroster', where: { sessionId: 'a-2026-12-09' } }]);
    assert.deepEqual(read.map((guest) => [guest.displayName, guest.industry ?? null, guest.region ?? null]), [['Jordan Lee', 'Financial Services', 'EMEA'], ['Sam Ng', null, null], ['Amal Khan', null, 'APAC']]);
  });

  it('the guest CSV carries Industry and Region as its two last columns, and no cell starts a formula', async () => {
    const { guestsCsv } = await import('../migration/src/lib/admin/admin-guests.js');
    const row = (visitor, label = 'No code', joined = false) => ({ visitor, label, joined });
    const csv = guestsCsv([row({ displayName: 'Jordan Lee', industry: 'Financial Services', region: 'EMEA' }, 'Joined', true), row({ displayName: 'Sam Ng' }), row({ displayName: 'Kim', industry: '=1+1', region: 'Energy, Resources' })]);
    assert.deepEqual(csv.replace(/^﻿/, '').trimEnd().split('\r\n'), [
      'Name,Code status,Joined,Industry,Region',
      'Jordan Lee,Joined,Yes,Financial Services,EMEA',
      'Sam Ng,No code,No,,',
      'Kim,No code,No,\'=1+1,"Energy, Resources"',
    ]);
  });

  it('a pasted guest list reads industry and region after the group (bars or tabs), and a line without them is read as before', async () => {
    const { parseGuestList } = await import('../migration/src/lib/admin/admin-guests.js');
    const parsed = parseGuestList('Jordan Lee | Finance | Financial Services | EMEA\nAmal Khan\tOps\t\tAPAC\nSam Ng | Walk-ins\nKim Roe', { group: 'Form' });
    assert.deepEqual(parsed.guests, [
      { name: 'Jordan Lee', group: 'Finance', industry: 'Financial Services', region: 'EMEA' },
      { name: 'Amal Khan', group: 'Ops', region: 'APAC' },
      { name: 'Sam Ng', group: 'Walk-ins' },
      { name: 'Kim Roe', group: 'Form' },
    ]);
  });
});
