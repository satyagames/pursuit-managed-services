// Prompt 52, Phase 3: Setup brings the sessions of a site from before version 10 to "each session owns its activities" (the owner's decision 3).
// Run: node --test scripts/test-setup-own-activities.js (part of `npm test`).
//
// What this holds: the dry run's rules as plain JS (lib/setup/own-activities.js planOwnActivities), the dry run and the run on the mocked SharePoint
// REST (scripts/sharepoint-fake.js), that a second run changes nothing, the backup the run needs, and the health check "Sessions without their own
// activities" (lib/setup/setup-checks.js, lib/setup/overview.js). What it does not hold: a real site's upgrade, its speed and its throttling
// (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { OWN_ACTIVITIES, ownActivitiesGate, planOwnActivities, readOwnActivities, runOwnActivities } from '../migration/src/lib/setup/own-activities.js';
import { CHECK_OWN_ACTIVITIES, sessionsWithout } from '../migration/src/lib/setup/setup-checks.js';
import { areaStatuses, nextSteps, ownActivitiesLine } from '../migration/src/lib/setup/overview.js';

const ROOT = path.join(import.meta.dirname, '..');
const realFetch = globalThis.fetch;
const DAY = '2026-12-09';
const FAST = { gapMs: 0 };
let copies = 0;

async function site() {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?own-activities=${copies += 1}`);
  ds.configure({ sharePoint: fake.settings });
  return { fake, ds };
}
afterEach(() => { globalThis.fetch = realFetch; });

function addActivity(fake, id, { clientId = 'c-acme', sessionId = '', title = `Activity ${id}`, order = 1 } = {}) {
  const [question, yes, no] = [`q-${id}`, `o-${id}-yes`, `o-${id}-no`];
  fake.add('sections', { AppId: id, Title: title, SortOrder: order, Enabled: true, IndustryTags: '[]', QuestionIds: JSON.stringify([question]), ClientId: clientId, Kind: '', SessionId: sessionId });
  fake.add('questions', { AppId: question, Title: question, SectionId: id, QuestionType: 'poll', Prompt: `Question of ${id}?`, OptionIds: JSON.stringify([yes, no]), SortOrder: 1 });
  fake.add('options', { AppId: yes, Title: yes, QuestionId: question, Label: 'Yes', OptionValue: 'yes' });
  fake.add('options', { AppId: no, Title: no, QuestionId: question, Label: 'No', OptionValue: 'no' });
}
const addClient = (fake, id = 'c-acme', name = 'Acme') => fake.add('clients', { AppId: id, Title: name, Name: name, Slug: id.replace(/^c-/, ''), Status: 'active' });
const addSession = (fake, id, { clientId = 'c-acme', sectionIds = [], status = 'not-started', title = `Visit ${id}` } = {}) => fake.add('sessions', {
  AppId: id, Title: title, ClientId: clientId, SessionDate: `${DAY}T00:00:00Z`, Status: status, SectionIds: JSON.stringify(sectionIds), ParticipationMode: 'staff', ActivityFlow: 'sequential',
});
const addAnswers = (fake, sessionId, visit = `v-${sessionId}`) => fake.add('responses', { AppId: visit, Title: visit, SessionId: sessionId, ClientId: 'c-acme', TrackId: visit, ResponsesJson: '[]' });
const ids = (fake, list) => fake.lists.get(list).map((row) => row.AppId).sort();
const listedBy = (fake, id) => JSON.parse(fake.item('sessions', id).SectionIds);
const writes = (fake) => fake.writes().filter((entry) => !/contextinfo/.test(entry.path ?? ''));

// ---- The rules, from what was read ----------------------------------------------------------------------------------------------------------
const section = (id, extra = {}) => ({ id, clientId: 'c-acme', sessionId: '', title: `Activity ${id}`, order: 1, ...extra });
const session = (id, extra = {}) => ({ id, clientId: 'c-acme', date: `${DAY}T00:00:00Z`, status: 'not-started', title: `Visit ${id}`, sectionIds: [], ...extra });
const CLIENTS = [{ id: 'c-acme', name: 'Acme' }, { id: 'c-bolt', name: 'Bolt' }];

describe('the dry run\'s rules (planOwnActivities)', () => {
  const read = {
    clients: CLIENTS,
    sections: [section('sec-a'), section('sec-b', { order: 2 }), section('sec-c', { order: 3 }), section('sec-a~owner', { sessionId: 'owner' })],
    sessions: [
      session('upcoming', { sectionIds: ['sec-a', 'sec-b', 'sec-c'] }),
      session('ended-1', { status: 'completed', sectionIds: ['sec-a', 'sec-b'] }),
      session('ended-2', { status: 'completed', sectionIds: ['sec-b', 'sec-c'] }),
      session('answered', { status: 'in-progress', sectionIds: ['sec-b'] }),
      session('owner', { sectionIds: ['sec-a~owner'] }),
      session('bolt-1', { clientId: 'c-bolt' }),
    ],
    answered: ['answered'],
  };
  const plan = planOwnActivities(read);
  const row = (id) => plan.rows.find((each) => each.id === id);

  it('a session that has not ended, has no answers and owns nothing gets the copy of its client\'s template', () => {
    assert.equal(row('upcoming').action, 'copy');
    assert.equal(row('upcoming').copy, 3);
    assert.match(row('upcoming').words, /gets its own copy of 3 activities/);
  });

  it('a session that has ended, or has answers, keeps the rows it names: one no other session lists becomes its own, a shared one is listed with the sessions that share it', () => {
    assert.equal(row('ended-1').action, 'keep');
    assert.deepEqual(row('ended-1').mark, ['sec-a'], 'only the upcoming session lists it too, and that one takes a copy');
    assert.deepEqual(row('ended-1').shared, [{ id: 'sec-b', title: 'Activity sec-b', sessions: ['Acme, Visit ended-2', 'Acme, Visit answered'] }]);
    assert.deepEqual(row('ended-2').mark, ['sec-c']);
    assert.equal(row('answered').action, 'keep');
    assert.deepEqual(row('answered').mark, []);
    assert.match(row('answered').words, /^Has answers: keeps the 1 activity it names\. 1 is shared and stays as it is \("Activity sec-b" with Acme, Visit ended-1 and Acme, Visit ended-2\)\.$/);
    assert.match(row('ended-1').words, /^Ended: keeps the 2 activities it names\. 1 becomes its own, and a copy of each stays in the client's template; 1 is shared/);
  });

  it('a session that owns an activity is skipped, and one whose client has no activities is said, with what to do', () => {
    assert.deepEqual([row('owner').action, row('owner').words], ['skip', OWN_ACTIVITIES.owns]);
    assert.deepEqual([row('bolt-1').action, row('bolt-1').words], ['none', OWN_ACTIVITIES.noTemplate]);
    assert.match(OWN_ACTIVITIES.noTemplate, /Add them on the client's Activities page/);
  });

  it('the totals and the summary say what would change, and that nothing was', () => {
    assert.deepEqual(plan.totals, { copy: 1, activities: 3, mark: 2, shared: 1, none: 1, skip: 1 });
    assert.equal(plan.changes, 3);
    assert.equal(plan.summary, '1 session would get its own copy (3 activities in all); 2 activities would become the own of the ended session that names them; '
      + '1 activity shared by several sessions would stay as it is; 1 session cannot be given any: its client has no activities. Nothing was changed.');
  });

  it('with nothing to change it says so', () => {
    const done = planOwnActivities({ clients: CLIENTS, sections: [section('sec-a'), section('sec-a~owner', { sessionId: 'owner' })], sessions: [session('owner', { sectionIds: ['sec-a~owner'] })], answered: [] });
    assert.equal(done.changes, 0);
    assert.equal(done.summary, OWN_ACTIVITIES.nothing);
  });
});

// ---- On the mocked SharePoint -----------------------------------------------------------------------------------------------------------------
/** A site as version 9 left it: Acme's three activities, listed by an upcoming session, two ended ones and one that has answers. */
async function versionNine() {
  const { fake, ds } = await site();
  addClient(fake);
  addClient(fake, 'c-bolt', 'Bolt');
  addActivity(fake, 'sec-a');
  addActivity(fake, 'sec-b', { order: 2 });
  addActivity(fake, 'sec-c', { order: 3 });
  addSession(fake, 'upcoming', { sectionIds: ['sec-a', 'sec-b', 'sec-c'] });
  addSession(fake, 'ended-1', { status: 'completed', sectionIds: ['sec-a', 'sec-b'] });
  addSession(fake, 'ended-2', { status: 'completed', sectionIds: ['sec-b', 'sec-c'] });
  addSession(fake, 'answered', { status: 'in-progress', sectionIds: ['sec-b'] });
  addAnswers(fake, 'answered');
  addSession(fake, 'bolt-1', { clientId: 'c-bolt' });
  return { fake, ds };
}

describe('the dry run and the run, on the mocked SharePoint', () => {
  it('the dry run only reads: one request for the lists, and one small read of the answers for each session that has not ended and owns nothing', async () => {
    const { fake, ds } = await versionNine();
    fake.reset();
    const plan = await readOwnActivities({ data: ds });
    assert.deepEqual(plan.rows.map((row) => [row.id, row.action]), [['upcoming', 'copy'], ['ended-1', 'keep'], ['ended-2', 'keep'], ['answered', 'keep'], ['bolt-1', 'none']]);
    assert.deepEqual(writes(fake).filter((entry) => !entry.path.endsWith('/$batch')), []);
    const requests = fake.requests.filter((entry) => !/contextinfo/.test(entry.path));
    assert.equal(requests.filter((entry) => entry.path.endsWith('/$batch')).length, 1);
    assert.deepEqual(requests.filter((entry) => !entry.path.endsWith('/$batch')).map((entry) => entry.list), ['responses', 'responses', 'responses'], 'upcoming, answered and bolt-1');
  });

  it('the run gives the upcoming session its copies, makes the unshared rows the ended sessions\' own with a copy of each left in the template, and leaves the shared row', async () => {
    const { fake, ds } = await versionNine();
    const plan = await readOwnActivities({ data: ds });
    const steps = [];
    const result = await runOwnActivities(plan, { data: ds, onProgress: (step) => steps.push(step), ...FAST });
    assert.deepEqual([result.state, result.copied, result.marked, result.left], ['done', 1, 2, []]);
    assert.deepEqual(steps[0], { done: 0, total: 3 });
    assert.deepEqual(steps.at(-1), { done: 3, total: 3 });
    assert.deepEqual(listedBy(fake, 'upcoming'), ['sec-a~upcoming', 'sec-b~upcoming', 'sec-c~upcoming']);
    assert.equal(fake.item('sections', 'sec-a~upcoming').SessionId, 'upcoming');
    assert.equal(fake.item('sections', 'sec-a').SessionId, 'ended-1');
    assert.equal(fake.item('sections', 'sec-c').SessionId, 'ended-2');
    assert.ok(!fake.item('sections', 'sec-b').SessionId, 'the shared row stays in the template');
    assert.deepEqual(listedBy(fake, 'ended-1'), ['sec-a', 'sec-b'], 'an ended session lists what it listed: its answers point there');
    assert.deepEqual(listedBy(fake, 'answered'), ['sec-b']);
    const template = fake.lists.get('sections').filter((row) => row.ClientId === 'c-acme' && !row.SessionId);
    assert.deepEqual(template.map((row) => row.Title).sort(), ['Activity sec-a', 'Activity sec-b', 'Activity sec-c'], 'the client still has every activity for its next session');
    for (const row of template.filter((each) => each.AppId !== 'sec-b')) {
      const [question] = JSON.parse(row.QuestionIds);
      assert.equal(fake.item('questions', question).SectionId, row.AppId, 'the template\'s copy has its own question');
      assert.equal(JSON.parse(fake.item('questions', question).OptionIds).length, 2);
    }
    assert.match(result.words, /^1 session got its own activities; 2 activities became an ended session's own\.$/);
  });

  it('running it again changes nothing: the second check finds nothing to do, and a second run writes nothing', async () => {
    const { fake, ds } = await versionNine();
    const first = await readOwnActivities({ data: ds });
    await runOwnActivities(first, { data: ds, ...FAST });
    const before = JSON.stringify([...fake.lists].map(([list, rows]) => [list, rows]));
    const again = await readOwnActivities({ data: ds });
    assert.equal(again.changes, 0);
    assert.deepEqual(again.rows.map((row) => [row.id, row.action]), [['upcoming', 'skip'], ['ended-1', 'skip'], ['ended-2', 'skip'], ['answered', 'keep'], ['bolt-1', 'none']]);
    fake.reset();
    await runOwnActivities(again, { data: ds, ...FAST });
    await runOwnActivities(first, { data: ds, ...FAST }); // (even the first check, run a second time)
    assert.deepEqual(writes(fake).filter((entry) => !entry.path.endsWith('/$batch')), []);
    assert.equal(JSON.stringify([...fake.lists].map(([list, rows]) => [list, rows])), before);
  });

  it('a session that got an answer between the check and the run is left, and said', async () => {
    const { fake, ds } = await versionNine();
    const plan = await readOwnActivities({ data: ds });
    addAnswers(fake, 'upcoming');
    const result = await runOwnActivities(plan, { data: ds, ...FAST });
    assert.deepEqual(result.left.map((each) => [each.id, each.words]), [['upcoming', OWN_ACTIVITIES.answeredSince]]);
    assert.deepEqual(listedBy(fake, 'upcoming'), ['sec-a', 'sec-b', 'sec-c']);
    assert.equal(result.copied, 0);
  });

  it('a row whose mark fails keeps the template as it was: the copy made for the template is removed again, the session is named, and the others are done', async () => {
    const { fake, ds } = await versionNine();
    const plan = await readOwnActivities({ data: ds });
    const failing = { ...ds, updateSection: async (id, fields) => { if (id === 'sec-a') throw new Error('refused (500)'); return ds.updateSection(id, fields); } };
    const result = await runOwnActivities(plan, { data: failing, ...FAST });
    assert.deepEqual(result.left.map((each) => each.id), ['ended-1']);
    assert.match(result.left[0].words, /^Not done: refused \(500\)/);
    assert.deepEqual([result.copied, result.marked], [1, 1]);
    assert.ok(!fake.item('sections', 'sec-a').SessionId);
    assert.equal(fake.lists.get('sections').filter((row) => row.Title === 'Activity sec-a' && !row.SessionId).length, 1, 'the template holds the activity once');
    assert.match(result.words, /1 session left: Acme, Visit ended-1 \(Not done: refused \(500\)\) Check again to see what is left\.$/);
    const rest = await runOwnActivities(await readOwnActivities({ data: ds }), { data: ds, ...FAST });
    assert.deepEqual([rest.marked, rest.left], [1, []]);
    assert.equal(fake.item('sections', 'sec-a').SessionId, 'ended-1');
  });

  it('Stop ends it between sessions, and says how far it got', async () => {
    const { ds } = await versionNine();
    const plan = await readOwnActivities({ data: ds });
    const stopper = new AbortController();
    const result = await runOwnActivities(plan, { data: ds, signal: stopper.signal, onProgress: ({ done }) => { if (done === 1) stopper.abort(); }, ...FAST });
    assert.equal(result.state, 'stopped');
    assert.match(result.words, /^Stopped after 1 of 3 sessions\./);
  });
});

describe('the backup comes first', () => {
  const plan = planOwnActivities({ clients: CLIENTS, sections: [section('sec-a')], sessions: [session('upcoming', { sectionIds: ['sec-a'] })], answered: [] });
  it('the run is shut until a check found something and a backup was downloaded in this visit', () => {
    assert.deepEqual(ownActivitiesGate({ plan: null, backupTaken: true, running: false }), { ready: false, words: OWN_ACTIVITIES.dryRun });
    assert.deepEqual(ownActivitiesGate({ plan, backupTaken: false, running: false }), { ready: false, words: 'Download a backup first. This run needs one, taken in this visit.' });
    assert.deepEqual(ownActivitiesGate({ plan, backupTaken: true, running: false }), { ready: true, words: '' });
    assert.equal(ownActivitiesGate({ plan, backupTaken: true, running: true }).ready, false);
    assert.equal(ownActivitiesGate({ plan: { ...plan, changes: 0 }, backupTaken: true, running: false }).ready, false);
  });

  it('the card asks the gate, takes its backup state from the page, and is on the Setup page', () => {
    const card = readFileSync(path.join(ROOT, 'migration', 'src', 'setup', 'OwnActivitiesCard.svelte'), 'utf8');
    assert.match(card, /ownActivitiesGate\(\{ plan, backupTaken: Boolean\(page\.backupAt\), running \}\)/);
    assert.match(card, /disabled=\{!gate\.ready/);
    assert.match(readFileSync(path.join(ROOT, 'migration', 'src', 'SetupApp.svelte'), 'utf8'), /<OwnActivitiesCard \{local\} \{blocked\}/);
  });
});

describe('the health check: Sessions without their own activities', () => {
  const plan = planOwnActivities({
    clients: CLIENTS,
    sections: [section('sec-a'), section('sec-a~owner', { sessionId: 'owner' })],
    sessions: [session('upcoming', { sectionIds: ['sec-a'] }), session('owner', { sectionIds: ['sec-a~owner'] }), session('bolt-1', { clientId: 'c-bolt' }),
      session('ended-1', { status: 'completed', sectionIds: ['sec-a'] }), session('ended-2', { status: 'completed', sectionIds: ['sec-a'] })],
    answered: [],
  });

  it('counts and names the sessions that have not ended and own nothing, and says what to do about each kind', () => {
    assert.equal(CHECK_OWN_ACTIVITIES, 'Sessions without their own activities');
    const found = sessionsWithout(plan);
    assert.equal(found.count, 2);
    assert.deepEqual(found.names, ['Acme, Visit upcoming', 'Bolt, Visit bolt-1']);
    assert.equal(found.ok, false);
    assert.equal(found.words, '2 sessions: Acme, Visit upcoming; Bolt, Visit bolt-1.');
    assert.equal(found.todo, 'Take a backup, then run Sessions\' own activities (Manage) for 1 session. 1 session\'s client has no activities: add them on the client\'s Activities page, then run it again.');
  });

  it('ended sessions that share the rows they name are not counted: their answers point at those rows, and nothing is to do', () => {
    const ended = sessionsWithout(planOwnActivities({ clients: CLIENTS, sections: [section('sec-a')], answered: [],
      sessions: [session('ended-1', { status: 'completed', sectionIds: ['sec-a'] }), session('ended-2', { status: 'completed', sectionIds: ['sec-a'] })] }));
    assert.deepEqual([ended.count, ended.ok, ended.words, ended.todo], [0, true, 'None: every session that has not ended has its own activities.', '']);
  });

  it('the Overview says it in a line, makes it a next step, and marks Sessions as needing attention; before the check it says how to read it', () => {
    const READY = { local: false, blocked: false, version: 'ok', check: { lists: 16, problems: 0, listsWithProblems: 0 }, admins: 2, sizes: null, selfTest: null };
    assert.equal(ownActivitiesLine(null), 'Not read yet: press Check under Sessions\' own activities.');
    const found = sessionsWithout(plan);
    assert.equal(ownActivitiesLine(found), `${found.words} ${found.todo}`);
    const facts = { ...READY, manage: { allowed: true, read: true, without: found.count } };
    assert.deepEqual(nextSteps(facts), [{ text: '2 sessions have no activities of their own: check Sessions\' own activities.', target: 'own-activities-heading' }]);
    assert.equal(areaStatuses(facts).sessions.state, 'attention');
    assert.deepEqual(nextSteps({ ...READY, manage: { allowed: true, read: true, without: 0 } }), []);
    assert.equal(areaStatuses({ ...READY, manage: { allowed: true, read: true, without: 0 } }).sessions.state, 'ready');
  });
});
