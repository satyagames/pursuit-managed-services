// Phase 10i, part C: Setup brings a site of version 2 up to version 3 (since Phase 20: up to this build's version, 4, whose two columns its plan
// lists as well; scripts/test-confidence-check.js holds a site of version 3 brought to 4). Run: node --test scripts/test-schema-upgrade.js (part of `npm test`).
//
// The real site (PCOE) has lists Setup made for version 2, an admin, the sample clients and Domino's live, with a participant's visit logged in
// PMSVisitLog.DisplayName, a column that site will not return by name. Version 3 keeps the guest's name in PMSGuestList.GuestName and a staff
// sign-in's in PMSVisitLog.SignedInName. On such a site the participant and admin pages stop with PMS-LST-011 until Setup has run: Show the plan
// names the two new columns and nothing else (and the old DisplayName columns under what it will not touch, as harmless), Create adds them and
// only adds, and Mark the site as ready, once the check of version 3 is clean, raises the version from 2 to 3 and says so. Then the pages work.
// It never lowers a higher version. Against the mocked SharePoint REST in its PCOE modes; the real site is QA-TESTING.md's to see.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as admin from '../migration/src/lib/data/dataService.js';
import { LISTS, VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { RETIRED } from '../migration/src/lib/schema/pms-schema-meta.js';
import { readNameSources, resultRows, sessionsNeedingNames } from '../migration/src/lib/admin/admin-results.js';
import { problem } from '../migration/src/lib/settings/deploy-problems.js';
import { create, markReady, planLines, showPlan, siteApi } from '../migration/src/lib/setup/provision.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { readSessionResults } from '../migration/src/lib/results/session-results.js';
import { schemaSpecs } from '../migration/src/lib/setup/setup-checks.js';
import { PHASE_20_COLUMNS, PHASE_21_COLUMNS, PHASE_21C_COLUMNS, PHASE_21D_COLUMNS, PHASE_21E_COLUMNS, PHASE_21E_LISTS, PHASE_21_LISTS, PHASE_23_COLUMNS, PHASE_52_COLUMNS, PHASE_54_LISTS, PHASE_65_COLUMNS, PHASE_69_LISTS, PHASE_72_COLUMNS, REFUSED_BY_NAME, STRAYS, UNINDEXED, UNNAMED, createSharePointFake } from './sharepoint-fake.js';

const DAY = '2026-10-15';
const SESSION = `dominos-${DAY}`;
let pages = 0;
/** A data layer of its own (one module is one page), pointed at `fake`, with a stop handler that notes what it is handed (as lib/settings/start.ts's does). */
async function pageOn(fake) {
  const ds = await import(`../migration/src/lib/data/dataService.js?schema-upgrade=${pages += 1}`);
  const stops = [];
  ds.configure({ sharePoint: fake.settings, onStop: (code) => stops.push(code) });
  return { ds, stops };
}

/**
 * The PCOE site as it was on 15 Oct 2026: lists Setup made for version 2 (with their DisplayName columns), an admin, the sample clients, Domino's live
 * today, a participant's staff visit logged under DisplayName, and (beyond what that site had) a guest added under DisplayName. The records are the
 * ones the pages of version 2 wrote: the item said 3 while this test's own data layer wrote them, and says 2 again before anything is looked at.
 */
async function pcoe() {
  // (Phase 20: the records are written by this build's data layer, which names PMSActivities.Kind and PMSClientSessions.ConfidenceCheck in its
  // reads, so the site has them while they are written and loses them before anything is looked at, as a site of version 2 never had them.
  // Prompt 21: the same for the settings item's two columns of version 5, and its Phase 3 for a session's four of version 6. The three lists of
  // version 5 are not there at all.)
  const fake = createSharePointFake({ listsVersion: 2, keepColumns: [...PHASE_20_COLUMNS, ...PHASE_21_COLUMNS, ...PHASE_21C_COLUMNS, ...PHASE_21D_COLUMNS, ...PHASE_21E_COLUMNS, ...PHASE_23_COLUMNS, ...PHASE_52_COLUMNS, ...PHASE_65_COLUMNS, ...PHASE_72_COLUMNS] });
  fake.install();
  const { ds } = await pageOn(fake);
  fake.item('appsettings', 'default').SchemaVersion = VERSION;
  await seedPack(ds, samplePack());
  await ds.activateClient('c-dominos', DAY);
  fake.add('adminusers', { AppId: 'admin-1', Title: 'VJR', Name: 'VJR', PinHash: '0'.repeat(63) + '1' });
  const track = await ds.beginVisit(crypto.randomUUID(), SESSION, 'c-dominos', { sharePointUserId: '42' });
  fake.add('uservisitlogs', {
    AppId: 'visit-before', Title: 'visit-before', SessionId: SESSION, ClientId: 'c-dominos', Page: 'participant', EntryMode: 'staff', SharePointUserId: '42',
    DisplayName: 'Casey Example', VisitorId: null, VisitorName: '', TrackId: track.id, VisitedAt: `${DAY}T09:00:00.000Z`,
  });
  fake.add('visitorroster', { AppId: 'guest-before', Title: 'guest-before', SessionId: 'dominos-2026-10-14', DisplayName: 'Avery Stone', Enabled: true });
  fake.dropColumns([...PHASE_20_COLUMNS, ...PHASE_21_COLUMNS, ...PHASE_21C_COLUMNS, ...PHASE_21D_COLUMNS, ...PHASE_21E_COLUMNS, ...PHASE_23_COLUMNS, ...PHASE_52_COLUMNS, ...PHASE_65_COLUMNS, ...PHASE_72_COLUMNS]);
  // (Prompt 72: Go live no longer writes the settings item. A site of version 2 named its one live session there, so the pointer is put as that
  // build's Go live left it; the session's own IsLive went with the columns dropped above.)
  Object.assign(fake.item('appsettings', 'default'), { ActiveSessionId: SESSION, ActiveClientId: 'c-dominos', SchemaVersion: 2 });
  fake.reset();
  return { fake, track };
}
/** Setup on `fake`: its own data layer, the calls it makes of the site, and its strict check. */
async function setup(fake) {
  const { ds } = await pageOn(fake);
  const titles = ds.sharePointListTitles();
  return { ds, api: siteApi(ds), titles, check: () => ds.checkSharePointSchema({ specs: schemaSpecs }) };
}
const coded = (code) => (error) => error.code === code;
/** What the plan says of an old DisplayName column: what it found, then the fix. */
const retired = (holds, now) => `DisplayName is no longer used since version 3: ${now} holds ${holds} now. (SharePoint gives every list item a property called DisplayName, `
  + 'and would not return a column of that name when a read named it.) Harmless: nothing reads or writes it. Leave it as it is, or a site owner may delete it by hand.';

describe('a site of version 2 (the PCOE site), before Setup has run', () => {
  it('the participant and admin pages stop with PMS-LST-011 at their first read of the settings item, and send nothing more', async () => {
    const { fake } = await pcoe();
    const participant = await pageOn(fake);
    await assert.rejects(participant.ds.readParticipantWatch({ sessionId: SESSION }), coded('PMS-LST-011'));
    const admin = await pageOn(fake);
    assert.equal((await admin.ds.listAdminUsers()).length, 1, 'the PIN is checked as before');
    await assert.rejects(admin.ds.getAppSettings(), coded('PMS-LST-011'));
    assert.deepEqual([participant.stops, admin.stops], [['PMS-LST-011'], ['PMS-LST-011']]);
    assert.equal(fake.writes().length, 0);
  });

  it('Setup says the case in full: version 2, this build needs 6 (3 until Phase 20, 4 until Prompt 21, 5 until its Phase 3), and what to press, in order', async () => {
    const { fake } = await pcoe();
    const { ds } = await setup(fake);
    const found = await ds.getAppSettings().then(() => null, (error) => error);
    const said = problem({ id: found.code, version: found.version, wanted: found.wanted, list: ds.sharePointListTitles().appsettings });
    assert.equal(`${said.title}. ${said.what} ${said.next} (${said.technical})`,
      "This site's lists need an update before this version of the app can use them. The lists on this site are version 2; this version of the app needs version 14. "
      + 'Open Setup (setup.html, in the same folder as this page), press Show the plan, then Create, then Mark the site as ready: a clean Create does the last step by itself. '
      + '(PMS-LST-011, SchemaVersion 2, this build needs 14)');
  });
});

describe('Setup brings it to version 14 (13 until Prompt 72; 12 until Prompt 69; 11 until Prompt 65; 10 until Prompt 54; 3 until Phase 20, 4 until Prompt 21, 5 until its Phase 3, 6 until its Phase 4, 7 until its Phase 5, 8 until Prompt 23, 9 until Prompt 52 Phase 3)', () => {
  // (Prompt 21: version 5's three lists, every column of theirs and their settings come with the plan, and the settings item's two columns.)
  // (Prompt 21, Phase 5: and version 8's PMSSessionSummary, with the clients' Industry and Region.)
  // (Prompt 54: and version 11's PMSBrandTemplates. Prompt 69: and version 13's PMSMailOutbox.)
  const NEW_LISTS = [...PHASE_21_LISTS, ...PHASE_21E_LISTS, ...PHASE_54_LISTS, ...PHASE_69_LISTS];
  const newLists = (site) => NEW_LISTS.map((key) => site.titles[key]);
  it('Show the plan: the two new columns of version 3, the two of version 4, version 5\'s two settings and three lists, and nothing else; the old DisplayName columns under what it will not touch, as harmless', async () => {
    const { fake } = await pcoe();
    const site = await setup(fake);
    const { plan } = await showPlan(site.api, site.titles);
    assert.deepEqual(plan.columns.filter((item) => !newLists(site).includes(item.list)).map((item) => `${item.list}.${item.name}`).sort(), [`${site.titles.visitorroster}.GuestName`, `${site.titles.uservisitlogs}.SignedInName`, `${site.titles.sessions}.ConfidenceCheck`, `${site.titles.sections}.Kind`, `${site.titles.appsettings}.FiscalYearStartMonth`, `${site.titles.appsettings}.MinSample`,
      ...PHASE_21C_COLUMNS.map((name) => `${site.titles.sessions}.${name.split('.')[1]}`),
      ...PHASE_21D_COLUMNS.map((name) => `${site.titles.visitorroster}.${name.split('.')[1]}`),
      ...PHASE_21E_COLUMNS.map((name) => `${site.titles.clients}.${name.split('.')[1]}`),
      // (Prompt 23: version 9's two. Prompt 52, Phase 3: version 10's four. Prompt 65: version 12's one.)
      ...[...PHASE_23_COLUMNS, ...PHASE_52_COLUMNS, ...PHASE_65_COLUMNS, ...PHASE_72_COLUMNS].map((name) => `${site.titles[name.split('.')[0]]}.${name.split('.')[1]}`)].sort());
    // (Prompt 52, Phase 3: the index on an activity's SessionId is the one setting an older list gains.)
    assert.deepEqual(plan.settings.filter((item) => !NEW_LISTS.includes(item.key)).map((item) => `${item.key}.${item.column}`), ['sessions.IsLive', 'sections.SessionId']); // (Prompt 72: and the index on a session's IsLive)
    assert.equal(plan.lists.length, 6); // (5 until Prompt 69; 4 until Prompt 54)
    assert.equal(plan.summary, '6 lists, 86 columns, 25 settings to create'); // (82 and 24 until Prompt 72: a session's IsLive, LiveSince and LiveUntil, the settings' MaxLiveSessions, and the index on IsLive) (Prompt 69's outbox: 1 list, its 13 columns, AppId's, RequestId's and ToEmail's indexes, AppId's uniqueness and its list settings; 5, 69 and 19 until then; 68 columns until Prompt 65; 4, 60 and 16 until Prompt 54; 3, 39 and 10 until Prompt 21, Phase 5; 54 columns until Prompt 23; 56 until Prompt 52, Phase 3)
    assert.deepEqual(plan.untouched.map((item) => [item.list, item.column, item.harmless]), [[site.titles.visitorroster, 'DisplayName', true], [site.titles.uservisitlogs, 'DisplayName', true]]);
    assert.equal(plan.toFix, 0, 'nothing to fix by hand');
    // (The two lists that gain a column of version 4 say so in lines of their own: test-confidence-check.js holds them.)
    const own = (line) => newLists(site).some((title) => line.startsWith(title)) || ['  Create 4 columns: FiscalYearStartMonth, MinSample, AccessOverrides, MaxLiveSessions.', `${site.titles.appsettings} (exists)`].includes(line);
    let inNew = false;
    const lines = planLines(plan).filter((line) => { if (!line.startsWith('  ')) inNew = newLists(site).some((title) => line.startsWith(title)); return !inNew && !own(line); });
    assert.deepEqual(lines.filter((line) => ![`${site.titles.sessions} (exists)`, `${site.titles.sections} (exists)`, `${site.titles.questions} (exists)`, '  Create 9 columns: ConfidenceCheck, StartTime, Sequence, Period, PlannedDate, EndTime, IsLive, LiveSince, LiveUntil.', '  Index IsLive.', '  Create 2 columns: Kind, SessionId.', '  Index SessionId.', '  Create 1 column: Criteria.'].includes(line)), [
      `${site.titles.clients} (exists)`,
      '  Create 2 columns: Industry, Region.',
      `${site.titles.visitorroster} (exists)`,
      '  Create 5 columns: GuestName, GuestGroup, PictureUrl, Industry, Region.',
      `  Will not touch (harmless): ${retired('the guest\'s name', 'GuestName')}`,
      `${site.titles.uservisitlogs} (exists)`,
      '  Create 1 column: SignedInName.',
      `  Will not touch (harmless): ${retired('the signed-in name', 'SignedInName')}`,
      '6 lists, 86 columns, 25 settings to create', // (5, 69 and 19 until Prompt 69; 82 and 24 until Prompt 72)
    ]);
    assert.equal(fake.writes().length, 0, 'the plan reads and never writes');
  });

  it('Create adds the four columns (and version 5\'s and 6\'s) and only adds; Mark the site as ready raises the version: "Raised the lists from version 2 to version 14."', async () => {
    const { fake } = await pcoe();
    const site = await setup(fake);
    const { plan } = await showPlan(site.api, site.titles);
    fake.reset();
    const made = await create(site.api, plan, { gapMs: 0 });
    assert.equal(made.ok, true, made.failure?.words);
    assert.deepEqual(fake.writes().filter((entry) => entry.list && !NEW_LISTS.includes(entry.list)).map((entry) => `${entry.method} ${entry.list} ${entry.field ?? ''}`).sort(),
      ['POST appsettings FiscalYearStartMonth', 'POST appsettings MinSample', 'POST clients Industry', 'POST clients Region', 'POST questions Criteria', 'POST sections Kind', 'POST sessions ConfidenceCheck', 'POST sessions Period', 'POST sessions PlannedDate', 'POST sessions Sequence', 'POST sessions StartTime', 'POST uservisitlogs SignedInName', 'POST visitorroster GuestGroup', 'POST visitorroster GuestName', 'POST visitorroster PictureUrl',
        // (Prompt 52, Phase 3: version 10's four, and the index on an activity's SessionId.)
        'MERGE sections SessionId', 'POST sections SessionId', 'POST sessions EndTime', 'POST visitorroster Industry', 'POST visitorroster Region',
        // (Prompt 65: version 12's access grid.)
        'POST appsettings AccessOverrides',
        // (Prompt 72: version 14's four, and the index on a session's IsLive.)
        'POST appsettings MaxLiveSessions', 'POST sessions IsLive', 'MERGE sessions IsLive', 'POST sessions LiveSince', 'POST sessions LiveUntil'].sort());
    assert.ok(fake.field('visitorroster', 'DisplayName') && fake.field('uservisitlogs', 'DisplayName'), 'the old columns are where they were');
    assert.equal(fake.field('uservisitlogs', 'SignedInName').TypeAsString, 'Text');
    fake.reset();
    const ready = await markReady(site.api, site.titles, { check: site.check });
    assert.deepEqual([ready.ready, ready.wrote, ready.words], [true, 'raised', 'Raised the lists from version 2 to version 14.']);
    assert.deepEqual(ready.problems, [], 'the check of version 14 found nothing: the old DisplayName columns are not a problem');
    assert.deepEqual(fake.writes().map((entry) => `${entry.method} ${entry.list}`), ['MERGE appsettings'], 'one write: the version');
    assert.equal(fake.item('appsettings', 'default').SchemaVersion, 14);
    assert.equal(fake.item('appsettings', 'default').ActiveClientId, 'c-dominos', 'and nothing else of the item changed');
    const again = await markReady(site.api, site.titles, { check: site.check });
    assert.deepEqual([again.wrote, again.words], [null, 'The site was already marked ready (version 14). Nothing was written.']);
    const plan2 = (await showPlan(site.api, site.titles)).plan;
    assert.equal(plan2.summary, 'Nothing to create', 'and the plan has nothing left to create');
    assert.equal(plan2.untouched.length, 2, 'the old columns are still listed, as harmless');
  });

  it('then the pages work: Results names a member of staff who visits now, a named guest checks in by QR, and the admin\'s Today check is clean', async () => {
    const { fake, track: before } = await pcoe();
    const site = await setup(fake);
    assert.equal((await create(site.api, (await showPlan(site.api, site.titles)).plan, { gapMs: 0 })).ok, true);
    assert.equal((await markReady(site.api, site.titles, { check: site.check })).wrote, 'raised');
    // (The admin page's own data layer: Results' modules import it.)
    const ds = admin;
    const stops = [];
    ds.configure({ sharePoint: fake.settings, onStop: (code) => stops.push(code) });
    assert.equal((await ds.getAppSettings()).schemaVersion, 14);
    // (Prompt 72: the session the old pointer named was for an earlier day, so the upgrade left it off live; a facilitator presses Go live.)
    await ds.goLive({ sessionId: SESSION });
    // A member of staff visits, as the participant page logs it (App.svelte, logEntry).
    const now = await ds.beginVisit(crypto.randomUUID(), SESSION, 'c-dominos', { sharePointUserId: '17' });
    await ds.recordParticipantVisit({
      visitKey: 'visit-after', sessionId: SESSION, clientId: 'c-dominos', page: 'participant', entryMode: 'staff', sharePointUserId: '17', displayName: 'Priya Shah',
      visitorId: null, visitorName: '', trackId: now.id, visitedAt: new Date().toISOString(),
    });
    assert.equal(fake.item('uservisitlogs', 'visit-after').SignedInName, 'Priya Shah', 'written to the new column');
    const results = await readSessionResults(SESSION);
    const rows = resultRows(results, (await readNameSources(sessionsNeedingNames([results]))).get(SESSION));
    // The visit of before keeps its name only in the old column, which this site will not return by name: it is unnamed now.
    assert.deepEqual(rows.map((row) => [row.track.id, row.name]), [[before.id, 'Unnamed participant 1'], [now.id, 'Priya Shah']]);
    // A named guest is added, gets a code and checks in by QR.
    await ds.setSessionParticipationMode(SESSION, 'client-visit');
    const [guest] = (await ds.addGuests(SESSION, ['Jordan Lee'], { gapMs: 0 })).added;
    assert.equal(fake.item('visitorroster', guest.id).GuestName, 'Jordan Lee');
    const code = await ds.provisionQrToken('c-dominos', SESSION, { visitorId: guest.id });
    const scan = await ds.openQrScan(code.id);
    assert.equal(scan.failure, null);
    assert.equal((await scan.claim()).participantName, 'Jordan Lee');
    // Today's check (by kind and index) finds nothing wrong with the old columns either.
    assert.ok((await ds.checkSharePointSchema()).every((list) => list.ready));
    assert.deepEqual(stops, []);
  });

  it('a guest added before the upgrade has their name in the old column only: the guest list reads it as nameless', async () => {
    const { fake } = await pcoe();
    const site = await setup(fake);
    await create(site.api, (await showPlan(site.api, site.titles)).plan, { gapMs: 0 });
    await markReady(site.api, site.titles, { check: site.check });
    const { ds } = await pageOn(fake);
    const [roster] = await ds.readLists([{ list: 'visitorroster', where: { sessionId: 'dominos-2026-10-14' } }]);
    assert.deepEqual(roster.map((guest) => [guest.id, guest.displayName ?? null]), [['guest-before', null]]);
  });

  it('a site whose lists say version 15 (a newer one; 14 until Prompt 72, 7 until Prompt 21, Phase 4, 8 until its Phase 5, 9 until Prompt 23, 10 until Prompt 52 Phase 3, 11 until Prompt 54, 12 until Prompt 65, 13 until Prompt 69) is never lowered, and one with a problem left is not raised', async () => {
    const newer = createSharePointFake({ schemaVersion: 15 });
    newer.install();
    const site = await setup(newer);
    const result = await markReady(site.api, site.titles, { check: site.check });
    assert.deepEqual([result.ready, result.wrote], [false, null]);
    assert.equal(result.words, 'Not marked ready: the settings item says version 15; this version of the app is for version 14. Setup never lowers the version of the lists: upload the newer files.');
    assert.equal(newer.item('appsettings', 'default').SchemaVersion, 15);
    assert.equal(newer.writes().length, 0);

    const { fake } = await pcoe();
    const half = await setup(fake);
    const result2 = await markReady(half.api, half.titles, { check: half.check });
    assert.equal(result2.wrote, null, 'the four columns are not there yet');
    assert.deepEqual(result2.problems.map((entry) => `${entry.list}.${entry.column}: ${entry.problem}`).sort(), [`${half.titles.visitorroster}.GuestName: Missing.`, `${half.titles.uservisitlogs}.SignedInName: Missing.`, `${half.titles.sessions}.ConfidenceCheck: Missing.`, `${half.titles.sections}.Kind: Missing.`,
      // (Prompt 21: version 5's two settings and three lists.)
      `${half.titles.appsettings}.FiscalYearStartMonth: Missing.`, `${half.titles.appsettings}.MinSample: Missing.`,
      // (Prompt 21, Phase 3: a session's four columns of version 6.)
      ...PHASE_21C_COLUMNS.map((name) => `${half.titles.sessions}.${name.split('.')[1]}: Missing.`),
      // (Prompt 21, Phase 4: a guest's group, version 7.)
      ...PHASE_21D_COLUMNS.map((name) => `${half.titles.visitorroster}.${name.split('.')[1]}: Missing.`),
      // (Prompt 21, Phase 5: the clients' two tags and the summaries, version 8.)
      ...PHASE_21E_COLUMNS.map((name) => `${half.titles.clients}.${name.split('.')[1]}: Missing.`),
      // (Prompt 23: version 9's two.)
      ...PHASE_23_COLUMNS.map((name) => `${half.titles[name.split('.')[0]]}.${name.split('.')[1]}: Missing.`),
      ...PHASE_52_COLUMNS.map((name) => `${half.titles[name.split('.')[0]]}.${name.split('.')[1]}: Missing.`),
      ...PHASE_65_COLUMNS.map((name) => `${half.titles[name.split('.')[0]]}.${name.split('.')[1]}: Missing.`),
      ...PHASE_72_COLUMNS.map((name) => `${half.titles[name.split('.')[0]]}.${name.split('.')[1]}: Missing.`),
      ...NEW_LISTS.map((key) => `${half.titles[key]}.null: The list "${half.titles[key]}" does not exist.`)].sort());
    assert.equal(fake.item('appsettings', 'default').SchemaVersion, 2);
    assert.equal(fake.writes().length, 0);
  });

  it('every retired column is of a list of the schema, last used in an earlier version, and its new column is a column of that list today', () => {
    for (const [key, columns] of Object.entries(RETIRED)) {
      for (const column of columns) {
        assert.ok(column.lastIn < VERSION, `${key}.${column.name}`);
        assert.ok(Object.values(LISTS[key].fields).some((field) => field.column === column.now), `${key}.${column.now}`);
        assert.ok(!Object.values(LISTS[key].fields).some((field) => field.column === column.name), `${key}.${column.name} is not a column of today`);
      }
    }
  });
});

it('no request of this suite reached a list that is not its own, filtered on a column with no index, named no columns or was refused by name', () => {
  assert.deepEqual(STRAYS.map((entry) => `${entry.method} ${entry.title}`), []);
  assert.deepEqual(UNINDEXED.map((entry) => `${entry.list}.${entry.unindexed}`), []);
  assert.deepEqual(UNNAMED.map((entry) => `${entry.list}${entry.query}`), []);
  assert.deepEqual(REFUSED_BY_NAME.map((entry) => `${entry.list}${entry.query}`), []);
});
