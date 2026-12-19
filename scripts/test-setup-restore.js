// Prompt 73: a full backup (version 2 of the file) and a restore that puts it all on another site, on the mocked SharePoint. What is held here:
//   1. the round trip: a site with 3 clients, 10 sessions, 500 answer items and 10 people is backed up, restored on an empty site, and Compare finds
//      no difference; every stored row is the same; and the oracle's own tally (scripts/oracle-results.js) of every session is the same on both;
//   2. a restore stopped part way carries on, with no duplicate; a batch that times out is CHECKED (its ids are read) before anything is sent again;
//   3. a version 1 file (the ones the owner holds) still imports exactly as before, by the old path;
//   4. a site one version older (13: no IsLive column) is backed up without Apply, its missing columns named; restored, no session is live;
//   5. no secret is in a file; no restored session is live; the audit line is written;
//   6. 50,000 answer items: the file splits into parts, the largest single string stays small, every part reads back;
//   7. orphans (an answer of a session not in the file) are counted in words and not created.
// Run: node --test scripts/test-setup-restore.js (part of npm test).
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import * as staff from '../migration/src/lib/data/setupService.js';
import { LISTS, VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { BACKUP_PLAN, SECRET_COLUMNS, backupFileName, describeBackup, listsHeld, readBack } from '../migration/src/lib/setup/backup.js';
import { takeBackup } from '../migration/src/lib/setup/backup-tools.js';
import { importSeed } from '../migration/src/lib/setup/setup-import.js';
import { RESTORE_ORDER, compareRestore, openBackup, planRestore, runRestore } from '../migration/src/lib/setup/setup-restore.js';
import { generate, oracle, toRows } from './oracle-results.js';
import { PHASE_72_COLUMNS, createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const site = { data: ds, staff };
const PIN = 'f'.repeat(64);

/** Points the data layer at `fake`. */
function use(fake) {
  fake.install();
  ds.configure({ sharePoint: fake.settings });
  return fake;
}
/** The parts of a backup as the files a person chooses. */
const filesOf = (parts) => parts.map((part) => ({ name: part.name, size: part.blob.size, text: () => part.blob.text() }));
const quick = { gapMs: 0 };

/** A busy site, put in as SharePoint holds it: `clients` clients, `sessions` sessions, `each` iPads with an answer item in every session, 10 people. */
function busySite({ clients = 3, sessions = 10, each = 50, fake = createSharePointFake(), live = true } = {}) {
  const add = (list, row) => fake.add(list, { Title: row.AppId, ...row });
  for (let c = 1; c <= clients; c += 1) {
    add('clients', { AppId: `c-${c}`, Name: `Client ${c}`, Slug: `client-${c}`, Status: 'active', ThemeJson: JSON.stringify({ version: 1, primary: '#112233', assets: { logo: `client-${c}-logo.png` } }), ThemeVersion: 2, CreatedAt: '2026-10-01T09:00:00Z' });
    add('sections', { AppId: `sec-${c}`, Title: `Activity ${c}`, SortOrder: 1, Enabled: true, IndustryTags: '[]', QuestionIds: JSON.stringify([`q-${c}`]), ClientId: `c-${c}`, Kind: 'activity' });
    add('questions', { AppId: `q-${c}`, SectionId: `sec-${c}`, QuestionType: 'single', Prompt: `Question ${c}?`, OptionIds: JSON.stringify([`o-${c}-a`, `o-${c}-b`]), SortOrder: 1 });
    add('options', { AppId: `o-${c}-a`, QuestionId: `q-${c}`, Label: 'Yes', OptionValue: 'a', Correct: true });
    add('options', { AppId: `o-${c}-b`, QuestionId: `q-${c}`, Label: 'No', OptionValue: '2', Correct: false });
  }
  add('brandtemplates', { AppId: 'tpl-1', Title: 'Retail', Industry: 'Retail', SortOrder: 1, Status: 'active', ThemeJson: '{"version":1}', ThemeVersion: 1, Kind: 'custom' });
  for (let s = 1; s <= sessions; s += 1) {
    const c = ((s - 1) % clients) + 1;
    const id = `client-${c}-2026-11-${String(s).padStart(2, '0')}`;
    add('sessions', {
      AppId: id, ClientId: `c-${c}`, SessionDate: `2026-11-${String(s).padStart(2, '0')}T00:00:00Z`, SectionIds: JSON.stringify([`sec-${c}`]), Status: s === sessions ? 'active' : 'completed',
      EndedAt: s === sessions ? null : `2026-11-${String(s).padStart(2, '0')}T17:00:00Z`, ParticipationMode: 'open', Sequence: s, Period: 'FY27-Q2',
      ...(live && s === sessions ? { IsLive: true, LiveSince: '2026-11-10T08:00:00Z', LiveUntil: '2026-11-10T23:59:59Z' } : {}),
    });
    add('visitorroster', { AppId: `guest-${s}`, SessionId: id, GuestName: `Guest of ${s}`, Enabled: true });
    add('qrtokens', { AppId: `qr-${s}`, ClientId: `c-${c}`, SessionId: id, VisitorId: `guest-${s}`, Used: true, CreatedAt: '2026-11-01T08:00:00Z', ClientTrackId: `t-${s}-1` });
    add('sessionsummary', { AppId: id, ClientId: `c-${c}`, Period: 'FY27-Q2', SessionDate: `2026-11-${String(s).padStart(2, '0')}T00:00:00Z`, Guests: each, Answers: each, Completed: each, SummaryJson: '{"v":1}' });
    for (let t = 1; t <= each; t += 1) {
      const track = `t-${s}-${t}`;
      add('tracks', { AppId: track, SessionId: id, ClientId: `c-${c}`, JoinedVia: 'welcome', ParticipantName: `Guest ${t}`, CreatedAt: '2026-11-01T09:00:00Z', ResumeCount: 0 });
      add('responses', { AppId: track, SessionId: id, TrackId: track, ClientId: `c-${c}`, ResponsesJson: JSON.stringify([{ questionId: `q-${c}`, answer: t % 2 ? 'a' : 2, firstAnswer: 'a', attempts: 1, correct: t % 2 === 1, answeredAt: '2026-11-01T09:05:00.000Z' }]) });
    }
    add('uservisitlogs', { AppId: `visit-${s}`, SessionId: id, ClientId: `c-${c}`, Page: 'participant', EntryMode: 'welcome', TrackId: `t-${s}-1`, VisitedAt: '2026-11-01T09:00:00Z' });
  }
  for (let u = 1; u <= 10; u += 1) {
    const key = `person${u}@example.com`;
    add('users', { AppId: key, FullName: `Person ${u}`, Email: key, LoginName: `i:0#.w|corp\\person${u}`, Status: u === 10 ? 'disabled' : 'active', Source: 'directory', AddedBy: 'owner@example.com' });
    // (Person 9's role ended last month: it is restored as expired, not renewed.)
    add('roleassignments', { AppId: `${key}|Producer|client|c-1`, UserKey: key, Role: 'Producer', ScopeType: 'client', ClientId: 'c-1', ValidUntil: u === 9 ? '2026-11-30T00:00:00Z' : null, GrantedBy: 'owner@example.com' });
    add('auditlog', { AppId: `audit-${u}`, Actor: 'owner@example.com', Action: 'grant', TargetUser: key, Role: 'Producer', Detail: 'Given the role.', OccurredAt: '2026-10-02T10:00:00Z' });
  }
  add('adminusers', { AppId: 'admin-1', Name: 'Asha', PinHash: PIN });
  add('mailoutbox', { AppId: 'mail-1', RequestId: 'r-1', ToEmail: 'person1@example.com', Subject: 'Your access', BodyHtml: '<p>Hello</p>', Kind: 'access', Status: 'Sent', RequestedAt: '2026-10-02T10:00:00Z' });
  add('appsettings', { AppId: 'site-groups', Title: JSON.stringify({ staff: { id: 11, title: 'PMS staff' }, managers: { id: 12, title: 'PMS access managers' }, leadership: { id: 13, title: 'PMS leadership' }, sync: false }) });
  Object.assign(fake.item('appsettings', 'default'), { MaxLiveSessions: 12, MinSample: 5, FiscalYearStartMonth: 6, ActiveSessionId: 'client-1-2026-11-01' });
  for (let c = 1; c <= clients; c += 1) fake.files.set(`${fake.libraryFolder}/client-${c}-logo.png`, { bytes: new Uint8Array([1, 2, 3]), type: 'image/png' });
  return fake;
}

/** A stored row as it must come back: SharePoint's own Id, version and dates aside, and nothing for an empty column. */
function stored(key, row) {
  const columns = new Set(Object.values(LISTS[key].fields).map((field) => field.column));
  return Object.fromEntries(Object.entries(row).filter(([column, value]) => columns.has(column) && value !== null && value !== undefined && value !== '' && value !== false).sort(([a], [b]) => a.localeCompare(b)));
}
const rowsOf = (fake, key) => new Map((fake.lists.get(key) ?? []).map((row) => [row.AppId, stored(key, row)]));
const LIVE = ['IsLive', 'LiveSince', 'LiveUntil'];

/** Backs up the site the data layer points at, and opens the file as Restore does. */
async function backedUp(options = {}) {
  const taken = await takeBackup({ ...site, siteUrl: 'https://tenant.example/sites/old', at: new Date(2026, 11, 19, 9, 5), ...quick, ...options });
  assert.equal(taken.state, 'done');
  return { taken, source: await openBackup(filesOf(taken.parts)) };
}

after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

describe('what a backup holds, list by list (Prompt 73, Phase 0)', () => {
  it('decides every list of the schema: held always, with the answers, when asked, or never; and says why', () => {
    assert.deepEqual(BACKUP_PLAN.map((row) => row.key).sort(), Object.keys(LISTS).sort(), 'every list is decided, and nothing else');
    const by = Object.fromEntries(BACKUP_PLAN.map((row) => [row.key, row.hold]));
    assert.equal(by.adminusers, 'never');
    assert.equal(by.mailoutbox, 'optional');
    for (const key of ['clients', 'sessions', 'sections', 'questions', 'options', 'brandtemplates', 'users', 'roleassignments', 'auditlog', 'appsettings']) assert.equal(by[key], 'always', key);
    for (const key of ['tracks', 'responses', 'visitorroster', 'qrtokens', 'uservisitlogs', 'sessionsummary']) assert.equal(by[key], 'answers', key);
    assert.ok(BACKUP_PLAN.every((row) => row.why.length > 10));
    assert.ok(!listsHeld({ answers: true, mail: true }).includes('adminusers'));
    assert.ok(!listsHeld({ answers: true, mail: false }).includes('mailoutbox'));
    assert.deepEqual(listsHeld({ answers: true, mail: true }), RESTORE_ORDER.filter((key) => key !== 'adminusers'), 'the file is written in the order it is restored');
  });

  it('restores parents before children', () => {
    const before = (parent, child) => assert.ok(RESTORE_ORDER.indexOf(parent) < RESTORE_ORDER.indexOf(child), `${parent} before ${child}`);
    before('clients', 'sections'); before('sections', 'questions'); before('questions', 'options'); before('clients', 'sessions'); before('sessions', 'tracks');
    before('tracks', 'responses'); before('users', 'roleassignments'); before('sessions', 'visitorroster'); before('visitorroster', 'qrtokens'); before('sessions', 'sessionsummary');
    assert.equal(RESTORE_ORDER.at(-1), 'appsettings');
  });

  it('a part is named for the site, the minute and its place', () => {
    assert.equal(backupFileName('https://tenant.example/sites/cec', new Date(2026, 11, 8, 9, 5)), 'pms-backup-cec-2026-12-08-0905.json');
    assert.equal(backupFileName('https://tenant.example/sites/cec', new Date(2026, 11, 8, 9, 5), { n: 2, of: 3 }), 'pms-backup-cec-2026-12-08-0905-part2of3.json');
  });
});

describe('the round trip (Prompt 73, test 1)', () => {
  it('a site of 3 clients, 10 sessions, 500 answer items and 10 people comes back the same on an empty site; Compare finds no difference', async () => {
    const old = use(busySite());
    old.reset();
    const { taken, source } = await backedUp();
    assert.equal(old.writes().length, 0, 'a backup only reads');
    assert.deepEqual({ clients: taken.counts.clients, sessions: taken.counts.sessions, responses: taken.counts.responses, users: taken.counts.users, roleassignments: taken.counts.roleassignments },
      { clients: 3, sessions: 10, responses: 500, users: 10, roleassignments: 10 });
    assert.equal(source.ok, true);
    assert.equal(source.version, 2);

    const fresh = use(createSharePointFake());
    const plan = await planRestore(source, site);
    assert.equal(fresh.writes().length, 0, 'the plan writes nothing');
    assert.equal(plan.rows.find((row) => row.list === 'responses').create, 500);
    assert.deepEqual(plan.pictures.missing, ['client-1-logo.png', 'client-2-logo.png', 'client-3-logo.png'], 'the pictures the file names that are not here');
    const done = await runRestore(source, site, quick);
    assert.equal(done.state, 'done', done.words);
    const compared = await compareRestore(source, site);
    assert.equal(compared.same, true, compared.words);
    assert.ok(compared.rows.every((row) => row.same), 'every list is the same');

    for (const key of listsHeld({ answers: true, mail: false }).filter((list) => list !== 'appsettings')) {
      const was = rowsOf(old, key);
      const now = rowsOf(fresh, key);
      assert.equal(now.size, was.size + (key === 'auditlog' ? 1 : 0), `${key}: as many rows${key === 'auditlog' ? ', and Restore\'s own line' : ''}`);
      for (const [id, row] of was) {
        const expected = Object.fromEntries(Object.entries(row).filter(([column]) => !(key === 'sessions' && LIVE.includes(column))));
        const landed = now.get(id);
        // (The audit list gains Restore's own line; nothing else may differ.)
        assert.deepEqual(landed, expected, `${key} ${id}`);
      }
    }
    assert.equal(fresh.item('responses', 't-3-7').TrackId, 't-3-7', 'an answer item keeps its id, so every link holds');
    assert.equal(fresh.item('sessions', 'client-1-2026-11-10').Sequence, 10, 'a session keeps its number: a restore does not renumber');
    const settings = fresh.item('appsettings', 'default');
    assert.deepEqual([settings.MaxLiveSessions, settings.MinSample, settings.FiscalYearStartMonth, settings.SchemaVersion], [12, 5, 6, VERSION], 'the site settings came; the version is the new site\'s own');
    assert.ok(!settings.ActiveSessionId, 'the old pointer is not restored');
    assert.equal(fresh.item('appsettings', 'site-groups'), undefined, 'the old site\'s groups are not restored: their ids are that site\'s');
    assert.equal(fresh.lists.get('adminusers').length, 0, 'no admin');
    assert.equal(fresh.item('roleassignments', 'person9@example.com|Producer|client|c-1').ValidUntil, '2026-11-30T00:00:00Z', 'an expired role is restored as expired');
    assert.equal(fresh.item('users', 'person10@example.com').Status, 'disabled');

    const again = await runRestore(source, site, quick);
    assert.equal(again.created, 0, 'pressed again, it adds nothing');
    assert.equal(fresh.lists.get('responses').length, 500);
  });

  it('Results count the same on the new site: the oracle\'s own tally of every session, over 50 seeds', async () => {
    const SEEDS = Number(process.env.PMS_RESTORE_SEEDS ?? 50);
    const old = use(createSharePointFake());
    const fixtures = [];
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const fixture = generate(seed, { people: 8 });
      fixtures.push(fixture);
      for (const [list, entries] of Object.entries(toRows(fixture))) for (const row of entries) old.add(list, row);
    }
    const { taken, source } = await backedUp();
    assert.equal(taken.counts.sessions, SEEDS);
    const fresh = use(createSharePointFake());
    assert.equal((await runRestore(source, site, quick)).state, 'done');
    // (What the oracle counts from: each row as the app's columns hold it, without SharePoint's own number and stamps, which a new site gives anew.)
    const raw = (fake) => Object.fromEntries([...fake.lists].map(([key, rows]) => [key, rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column, value]) => !['Id', '__metadata'].includes(column) && value !== null).sort(([one], [two]) => one.localeCompare(two))))]));
    for (const fixture of fixtures) {
      // (The oracle's answer carries one function, `label`, which is never equal to another: every figure beside it is compared.)
      const figures = (fake) => { const { label, ...counted } = oracle(raw(fake), fixture.session.id); assert.equal(typeof label, 'function'); return counted; };
      assert.deepEqual(figures(fresh), figures(old), `seed ${fixture.seed}: every figure of ${fixture.session.id}`);
    }
    assert.ok(fixtures.some((fixture) => fixture.damaged.size), 'and some of those sessions hold an answer item that cannot be read: it is restored as it was');
    assert.equal((await compareRestore(source, site)).same, true);
  });
});

describe('a restore stopped part way, or cut off (Prompt 73, test 2)', () => {
  it('stopped after a list, pressed again: it carries on; no duplicate; the same end state', async () => {
    use(busySite({ sessions: 4, each: 5 }));
    const { source } = await backedUp();
    const fresh = use(createSharePointFake());
    const stop = new AbortController();
    const first = await runRestore(source, site, { ...quick, signal: stop.signal, onProgress: (step) => { if (step.list === 'sessions' && step.done === step.total) stop.abort(); } });
    assert.equal(first.state, 'stopped');
    assert.equal(fresh.lists.get('sessions').length, 4);
    assert.equal(fresh.lists.get('tracks').length, 0, 'nothing after the list it stopped at');
    fresh.reset();
    const second = await runRestore(source, site, quick);
    assert.equal(second.state, 'done');
    assert.equal(fresh.writes().filter((entry) => entry.list === 'sessions').length, 0, 'what is there is not sent again');
    for (const key of ['clients', 'sessions', 'tracks', 'responses']) {
      const ids = fresh.lists.get(key).map((row) => row.AppId);
      assert.equal(new Set(ids).size, ids.length, `${key}: no duplicate`);
    }
    assert.equal((await compareRestore(source, site)).same, true);
  });

  it('a batch whose answer does not come in time is checked, not assumed: its ids are read, and nothing is created twice', async () => {
    use(busySite({ sessions: 2, each: 30 }));
    const { source } = await backedUp();
    const fresh = use(createSharePointFake());
    let tracksBatches = 0;
    // The first batch of iPads is carried out, and answered after the wait has ended.
    fresh.delayNext({ ms: 400, when: (asked) => asked.path.endsWith('/$batch') && asked.method === 'POST' && fresh.lists.get('tracks').length > 0 && (tracksBatches += 1) === 1 });
    const done = await runRestore(source, site, { ...quick, waitMs: 60, batchSize: 20 });
    assert.equal(done.state, 'done', done.words);
    assert.equal(done.checked > 0, true, 'the cut-off batch was checked');
    const ids = fresh.lists.get('tracks').map((row) => row.AppId);
    assert.equal(ids.length, 60);
    assert.equal(new Set(ids).size, 60, 'nothing twice');
    const creates = fresh.writes().filter((entry) => entry.list === 'tracks');
    assert.equal(creates.length, 60, 'each iPad was sent once: the first batch was read, found whole, and not sent again');
    assert.equal(creates.filter((entry) => entry.faulted).length, 0);
    assert.ok(fresh.requests.some((entry) => entry.method === 'GET' && entry.list === 'tracks' && /AppId eq /.test(entry.query)), 'the ids of the cut-off batch were read');
  });

  it('a busy site (429, 503) is waited for and tried again; a duplicate is a skip', async () => {
    use(busySite({ sessions: 2, each: 4 }));
    const { source } = await backedUp();
    const fresh = use(createSharePointFake());
    fresh.add('clients', { AppId: 'c-1', Title: 'Here already', Name: 'Here already', Slug: 'client-1' });
    fresh.failNext({ status: 503, retryAfter: 0, times: 2, when: (entry) => entry.path.endsWith('/$batch') && entry.method === 'POST' });
    const done = await runRestore(source, site, { ...quick, pauseMs: 0 });
    assert.equal(done.state, 'done', done.words);
    assert.equal(fresh.item('clients', 'c-1').Name, 'Here already', 'a record that is there is never overwritten');
    const compared = await compareRestore(source, site);
    assert.equal(compared.same, false);
    assert.match(compared.rows.find((row) => row.list === 'clients').words, /1 .*differ/, 'and Compare says that one client here differs from the file');
    assert.deepEqual(compared.rows.filter((row) => !row.same).map((row) => row.list), ['clients'], 'the difference names its list');
  });

  it('where the site cannot batch, the records are created one by one, to the same end', async () => {
    use(busySite({ sessions: 2, each: 3 }));
    const { source } = await backedUp();
    const fresh = createSharePointFake();
    fresh.install();
    ds.configure({ sharePoint: { ...fresh.settings, batch: false } });
    const done = await runRestore(source, site, quick);
    assert.equal(done.state, 'done', done.words);
    assert.equal(fresh.count((entry) => entry.path.endsWith('/$batch')), 0);
    assert.equal((await compareRestore(source, site)).same, true);
  });
});

describe('the files the owner already holds (Prompt 73, test 3)', () => {
  it('a version 1 file is told apart, says what it holds, and imports by the old path exactly as before', async () => {
    use(busySite({ sessions: 2, each: 2 }));
    const { taken } = await backedUp();
    const v2 = JSON.parse(await taken.parts[0].blob.text());
    // A version 1 file: { version: 1, data } with the six content lists, and (with "Include answers") the iPads and answer items as that backup read them.
    const v1 = { version: 1, data: Object.fromEntries(['clients', 'sections', 'questions', 'options', 'sessions', 'brandtemplates', 'tracks'].map((key) => [key, v2.data[key]])) };
    v1.data.responses = v2.data.responses.map(({ id, ...rest }) => rest);
    const text = `${JSON.stringify(v1, null, 2)}\n`;
    const told = describeBackup(v1);
    assert.equal(told.version, 1);
    assert.match(told.words, /version 1/);
    assert.match(told.words, /not restored|content/i, 'it says plainly that only the content of a version 1 file is put back');
    const source = await openBackup([{ name: 'old.json', size: text.length, text: async () => text }]);
    assert.equal(source.version, 1);

    const fresh = use(createSharePointFake());
    const results = await importSeed(ds, JSON.parse(text));
    assert.ok(results.every((result) => result.status === 'Imported'));
    assert.equal(fresh.count((entry) => entry.path.endsWith('/$batch') && entry.parts?.some((part) => part.changeset)), 0, 'the old path: one request a record, no batch of writes');
    assert.equal(fresh.lists.get('clients').length, 3);
    assert.equal(fresh.lists.get('tracks').length, 0, 'as before: a version 1 import puts back the content lists only');
  });
});

describe('a site one version older (Prompt 73, test 4, decision D6)', () => {
  it('is backed up without Apply: the columns it lacks are named, not an error; restored, its sessions are not live', async () => {
    const old = use(busySite({ sessions: 3, each: 2, live: false, fake: createSharePointFake({ listsVersion: 13 }) }));
    assert.equal(old.field('sessions', 'IsLive'), undefined, 'a site of version 13 has no IsLive');
    const { taken, source } = await backedUp();
    assert.equal(taken.schema, 13);
    assert.deepEqual(taken.missingColumns, { sessions: ['IsLive', 'LiveSince', 'LiveUntil'], appsettings: ['MaxLiveSessions'] });
    assert.deepEqual(Object.entries(taken.missingColumns).flatMap(([key, columns]) => columns.map((column) => `${key}.${column}`)).sort(), [...PHASE_72_COLUMNS].sort());
    assert.match(taken.words, /IsLive/, 'and the card says which');
    assert.equal(old.requests.some((entry) => /IsLive/.test(entry.query)), false, 'no read names a column the site lacks');

    const fresh = use(createSharePointFake());
    const plan = await planRestore(source, site);
    assert.deepEqual(plan.missingColumns, taken.missingColumns);
    assert.equal((await runRestore(source, site, quick)).state, 'done');
    assert.equal(fresh.lists.get('sessions').length, 3);
    assert.ok(fresh.lists.get('sessions').every((row) => row.IsLive !== true && !row.LiveSince && !row.LiveUntil));
    assert.equal((await compareRestore(source, site)).same, true);
  });
});

describe('secrets, live sessions and the audit line (Prompt 73, test 5)', () => {
  it('no file holds a PIN hash, an admin, or any column the schema names as secret', async () => {
    use(busySite({ sessions: 2, each: 2 }));
    const { taken } = await backedUp({ includeMail: true });
    assert.ok(SECRET_COLUMNS.some(([list, column]) => list === 'adminusers' && column === 'PinHash'), 'the schema names PinHash as secret');
    for (const part of taken.parts) {
      const text = await part.blob.text();
      assert.ok(!text.includes(PIN), 'no hash');
      const file = JSON.parse(text);
      assert.equal(file.data.adminusers, undefined);
      for (const [list, column] of SECRET_COLUMNS) {
        const field = Object.entries(LISTS[list].fields).find(([, spec]) => spec.column === column)[0];
        assert.ok(!(file.data[list] ?? []).some((record) => field in record), `${list}.${column}`);
        assert.ok(!new RegExp(`"${column}"`).test(text), `${column} is not a word of the file`);
      }
      assert.ok(!text.includes('site-groups'), 'not the row of the old site\'s groups');
    }
    assert.equal(taken.counts.mailoutbox, 1, 'the email log comes when it is asked for');
  });

  it('a session that was live is restored not live (D4), and Restore writes one audit line saying where the backup came from', async () => {
    use(busySite({ sessions: 2, each: 2 }));
    const { taken, source } = await backedUp();
    const held = JSON.parse(await taken.parts[0].blob.text()).data.sessions;
    assert.ok(held.every((session) => !('isLive' in session) && !('liveSince' in session) && !('liveUntil' in session)), 'live is not in the file at all');
    const fresh = use(createSharePointFake());
    const done = await runRestore(source, site, { ...quick, actor: 'owner@example.com' });
    assert.ok(fresh.lists.get('sessions').every((row) => row.IsLive !== true && !row.LiveSince && !row.LiveUntil), 'no restored session is live');
    const lines = fresh.lists.get('auditlog').filter((row) => /^Restored from backup of /.test(row.Detail ?? ''));
    assert.equal(lines.length, 1);
    assert.match(lines[0].Detail, /taken at https:\/\/tenant\.example\/sites\/old/);
    assert.equal(lines[0].Actor, 'owner@example.com');
    assert.match(done.words, /Check site access/, 'and it says what to press next for the site\'s groups');
    await runRestore(source, site, { ...quick, actor: 'owner@example.com' });
    assert.equal(fresh.lists.get('auditlog').filter((row) => /^Restored from backup of /.test(row.Detail ?? '')).length, 1, 'a second press that adds nothing writes no second line');
  });
});

describe('a large site (Prompt 73, test 6)', () => {
  it('50,000 answer items: the file splits into parts; no single string is large; every part reads back', async () => {
    const fake = use(createSharePointFake());
    fake.add('clients', { AppId: 'c-1', Title: 'Client 1', Name: 'Client 1', Slug: 'client-1' });
    fake.add('sessions', { AppId: 's-1', Title: 's-1', ClientId: 'c-1', SessionDate: '2026-11-01T00:00:00Z', SectionIds: '[]', Status: 'completed' });
    const answers = JSON.stringify(Array.from({ length: 6 }, (_, at) => ({ questionId: `q-${at}`, answer: 'x'.repeat(100), firstAnswer: 'x'.repeat(100), attempts: 1, correct: null, answeredAt: '2026-11-01T09:05:00.000Z' })));
    const rows = fake.lists.get('responses');
    // (Put in directly: 50,000 rows through the mock's own add would check 50,000 times for a stray column.)
    for (let at = 1; at <= 50_000; at += 1) rows.push({ Id: 200_000 + at, AppId: `t-${at}`, Title: `t-${at}`, SessionId: 's-1', TrackId: `t-${at}`, ClientId: 'c-1', ResponsesJson: answers, __metadata: { etag: '"1"' } });
    fake.reset();
    const taken = await takeBackup({ ...site, siteUrl: 'https://tenant.example/sites/old', ...quick, pageSize: 1000 });
    assert.equal(taken.state, 'done', taken.words);
    assert.equal(taken.counts.responses, 50_000);
    assert.ok(taken.parts.length >= 2, `split into parts: ${taken.parts.length}`);
    assert.ok(taken.parts.every((part) => part.blob.size <= 41 * 1024 * 1024), 'no part is over the limit');
    assert.match(taken.parts[0].name, /-part1of\d+\.json$/);
    assert.ok(taken.largestString <= 2 * 1024 * 1024, `the largest single string was ${taken.largestString}`);
    const first = JSON.parse(await taken.parts[0].blob.text());
    assert.equal(first.counts.responses, 50_000, 'part 1 holds the counts of all');
    assert.deepEqual(first.part, { n: 1, of: taken.parts.length });
    const check = await readBack(taken.parts, taken.counts);
    assert.equal(check.ok, true, check.words);
    // The requests: the lists' columns, the settings and the pictures, then a page at a time.
    console.log(`  50,000 answer items: ${fake.count()} requests, ${taken.parts.length} parts, largest string ${taken.largestString} B`);
    const source = await openBackup(filesOf(taken.parts));
    assert.equal(source.ok, true);
    assert.equal(source.counts.responses, 50_000);
    const missing = await openBackup(filesOf(taken.parts.slice(1)));
    assert.equal(missing.ok, false);
    assert.match(missing.words, /part 1 of/i, 'a set with a part missing says which');
  });
});

describe('orphans (Prompt 73, test 7)', () => {
  it('an answer of a session that is not in the file is counted in words, and not created', async () => {
    const old = use(busySite({ sessions: 2, each: 2 }));
    old.add('responses', { AppId: 't-lost', Title: 't-lost', SessionId: 'gone-session', TrackId: 't-lost', ClientId: 'c-1', ResponsesJson: '[]' });
    old.add('tracks', { AppId: 't-stray', Title: 't-stray', SessionId: 'gone-session', ClientId: 'c-1' });
    const { taken, source } = await backedUp();
    assert.match(taken.words, /2 .*orphan|orphans?: 2|2 records? point/i, 'the read-back counts them in words, and it is not a failure');
    assert.equal(taken.counts.responses, 5, 'they are in the file: a backup holds what the site holds');
    const fresh = use(createSharePointFake());
    const plan = await planRestore(source, site);
    const answers = plan.rows.find((row) => row.list === 'responses');
    assert.equal(answers.create, 4);
    assert.deepEqual(answers.skipped.map((skip) => [skip.reason, skip.count]), [['orphan', 1]]);
    assert.match(answers.skipped[0].words, /session/);
    await runRestore(source, site, quick);
    assert.equal(fresh.item('responses', 't-lost'), undefined);
    assert.equal(fresh.item('tracks', 't-stray'), undefined);
    const compared = await compareRestore(source, site);
    assert.equal(compared.same, true, 'an orphan left out on purpose is not a difference');
    assert.match(compared.words, /orphan/);
  });

  it('a record with a column this build does not know is skipped, and the column is named', async () => {
    use(busySite({ sessions: 1, each: 1 }));
    const { taken } = await backedUp();
    const file = JSON.parse(await taken.parts[0].blob.text());
    file.data.clients[0].futureColumn = 'x';
    file.data.clients.push({ ...file.data.clients[1] });
    const text = JSON.stringify(file);
    const source = await openBackup([{ name: 'edited.json', size: text.length, text: async () => text }]);
    use(createSharePointFake());
    const plan = await planRestore(source, site);
    const clients = plan.rows.find((row) => row.list === 'clients');
    assert.deepEqual(clients.skipped.map((skip) => skip.reason).sort(), ['id clash', 'unsupported column']);
    assert.deepEqual(clients.skipped.find((skip) => skip.reason === 'unsupported column').columns, ['futureColumn']);
  });
});
