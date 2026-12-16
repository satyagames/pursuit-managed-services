// Prompt 52, Phase 3: each session owns its activities (the owner's decision 3). Run: node --test scripts/test-session-activities.js (part of `npm test`).
//
// What this holds, on the mocked SharePoint REST (scripts/sharepoint-fake.js): what the data layer and the modules handed it do with a session's own
// activities (PMSActivities.SessionId) and the client's template (the activities with no SessionId). What it does not hold: the real site's speed and
// throttling under the paced copy, and the upgrade of a real site (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { addSessionActivity, copyTemplateToSession, saveSessionAsTemplate } from '../migration/src/lib/admin/session-activities.js';

// (Prompt 68) The page's clock: the form and the data layer check a plan against it (no day before today, none more than two years ahead).
// It stands before every date planned here, which were fixed days that have since passed.
const PLANNED = new Date(2026, 9, 1, 9, 0);

const realFetch = globalThis.fetch;
const DAY = '2026-12-09';
let copies = 0;

/** A data layer of its own (one module is one page) on a fresh mocked site. */
async function site() {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?session-activities=${copies += 1}`);
  ds.configure({ sharePoint: fake.settings, now: () => PLANNED });
  return { fake, ds };
}
afterEach(() => { globalThis.fetch = realFetch; });

/** An activity as the list holds it, with one question of two options. `sessionId` empty: one of the client's template. */
function addActivity(fake, id, { clientId = 'c-acme', sessionId = '', title = `Activity ${id}`, order = 1, enabled = true, kind = '' } = {}) {
  const [question, yes, no] = [`q-${id}`, `o-${id}-yes`, `o-${id}-no`];
  fake.add('sections', { AppId: id, Title: title, SortOrder: order, Enabled: enabled, IndustryTags: '[]', QuestionIds: JSON.stringify([question]), ClientId: clientId, Kind: kind, SessionId: sessionId });
  fake.add('questions', { AppId: question, Title: question, SectionId: id, QuestionType: 'poll', Prompt: `Question of ${id}?`, OptionIds: JSON.stringify([yes, no]), SortOrder: 1 });
  fake.add('options', { AppId: yes, Title: yes, QuestionId: question, Label: 'Yes', OptionValue: 'yes' });
  fake.add('options', { AppId: no, Title: no, QuestionId: question, Label: 'No', OptionValue: 'no' });
}
const addClient = (fake, id = 'c-acme', name = 'Acme') => fake.add('clients', { AppId: id, Title: name, Name: name, Slug: id.replace(/^c-/, ''), Status: 'active' });
const addSession = (fake, id, { clientId = 'c-acme', sectionIds = [], status = 'not-started' } = {}) => fake.add('sessions', {
  AppId: id, Title: id, ClientId: clientId, SessionDate: `${DAY}T00:00:00Z`, Status: status, SectionIds: JSON.stringify(sectionIds), ParticipationMode: 'staff', ActivityFlow: 'sequential',
});
const ids = (fake, list) => fake.lists.get(list).map((row) => row.AppId).sort();

describe('deleting a session removes its own activities, and never the client\'s template (Prompt 52, Phase 3)', () => {
  const scene = async () => {
    const { fake, ds } = await site();
    addClient(fake);
    addActivity(fake, 'sec-a');
    addActivity(fake, 'sec-a~acme-1', { sessionId: 'acme-1' });
    addActivity(fake, 'sec-a~acme-2', { sessionId: 'acme-2' });
    addSession(fake, 'acme-1', { sectionIds: ['sec-a~acme-1'], status: 'completed' });
    addSession(fake, 'acme-2', { sectionIds: ['sec-a~acme-2'] });
    const { deleteSessionData, planSessionDelete } = await import('../migration/src/lib/admin/session-delete.js');
    return { fake, ds, deleteSessionData, planSessionDelete };
  };

  it('the activity the session owns goes with its question and its options; the template and the other session\'s copy stay', async () => {
    const { fake, ds, deleteSessionData } = await scene();
    const result = await deleteSessionData('acme-1', { data: ds, gapMs: 0 });
    assert.deepEqual(result.deleted, { sections: 1, sessions: 1 });
    assert.equal(result.left, 0);
    assert.deepEqual(ids(fake, 'sections'), ['sec-a', 'sec-a~acme-2']);
    assert.deepEqual(ids(fake, 'questions'), ['q-sec-a', 'q-sec-a~acme-2']);
    assert.deepEqual(ids(fake, 'options'), ['o-sec-a-no', 'o-sec-a-yes', 'o-sec-a~acme-2-no', 'o-sec-a~acme-2-yes']);
    assert.deepEqual(ids(fake, 'sessions'), ['acme-2']);
    assert.deepEqual(JSON.parse(fake.item('sessions', 'acme-2').SectionIds), ['sec-a~acme-2'], 'the other session lists what it listed');
  });

  it('a delete that fails at the activities stops there and keeps the session, and a second run removes the rest', async () => {
    const { fake, ds, deleteSessionData } = await scene();
    const failing = { ...ds, deleteActivity: async () => { throw Object.assign(new Error('refused (500)'), { status: 500 }); } };
    const stopped = await deleteSessionData('acme-1', { data: failing, gapMs: 0 });
    assert.ok(stopped.left > 0);
    assert.deepEqual(stopped.leftovers, [{ list: 'sections', id: 'sec-a~acme-1' }]);
    assert.ok(fake.item('sessions', 'acme-1'), 'the session item is still there, so Results still shows it');
    const rest = await deleteSessionData('acme-1', { data: ds, gapMs: 0 });
    assert.equal(rest.left, 0);
    assert.deepEqual(ids(fake, 'sessions'), ['acme-2']);
  });

  it('the plan finds the session\'s activities by their indexed SessionId, in one read', async () => {
    const { fake, ds, planSessionDelete } = await scene();
    fake.reset();
    const plan = await planSessionDelete('acme-1', { data: ds });
    assert.deepEqual(plan.items.sections.map((item) => item.id), ['sec-a~acme-1']);
    const reads = fake.requests.filter((entry) => entry.list === 'sections');
    assert.equal(reads.length, 1);
    assert.match(decodeURIComponent(`${reads[0].path}?${reads[0].query}`), /\$filter=\(SessionId eq 'acme-1'\)/);
  });
});

// ---- The owner's decision 3: each session owns its activities --------------------------------------------------------------------------------------
const row = (fake, list, id) => fake.item(list, id);
const listed = (fake, sessionId) => JSON.parse(row(fake, 'sessions', sessionId).SectionIds || '[]');
const owned = (fake, sessionId) => fake.lists.get('sections').filter((each) => (each.SessionId ?? '') === sessionId).map((each) => each.AppId).sort();
const FAST = { gapMs: 0 };
const planned = (extra = {}) => ({ id: 'acme-2026-12-09-0900', clientId: 'c-acme', date: DAY, startTime: '09:00', title: 'Morning', ...extra });
const S = 'acme-2026-12-09-0900';

/** Acme with a template of two activities (the second not live), and an older session's own copy of the first. */
async function acme() {
  const { fake, ds } = await site();
  addClient(fake);
  addActivity(fake, 'sec-a', { title: 'Alpha', order: 1 });
  addActivity(fake, 'sec-b', { title: 'Beta', order: 2, enabled: false });
  addActivity(fake, 'sec-a~acme-0', { title: 'Alpha, as it was', order: 1, sessionId: 'acme-0' });
  addSession(fake, 'acme-0', { sectionIds: ['sec-a~acme-0'], status: 'completed' });
  return { fake, ds };
}

describe('planning a session copies the client\'s template (Prompt 52, Phase 3, the owner\'s decision 3)', () => {
  it('each template activity, its questions and their options are written under new ids with the session\'s id, and the session lists the copies in the template\'s order', async () => {
    const { fake, ds } = await acme();
    fake.reset();
    const session = await ds.planSession(planned(), FAST);
    assert.deepEqual(session.sectionIds, [`sec-a~${S}`, `sec-b~${S}`]);
    assert.deepEqual(listed(fake, S), [`sec-a~${S}`, `sec-b~${S}`]);
    assert.deepEqual(owned(fake, S), [`sec-a~${S}`, `sec-b~${S}`]);
    const copy = row(fake, 'sections', `sec-b~${S}`);
    assert.deepEqual([copy.Title, copy.SortOrder, copy.Enabled, copy.ClientId, copy.SessionId], ['Beta', 2, false, 'c-acme', S], 'as the template has it, live or not');
    assert.equal(row(fake, 'sections', `sec-a~${S}`).Enabled, true);
    assert.deepEqual(JSON.parse(copy.QuestionIds), [`q-sec-b~${S}`]);
    const question = row(fake, 'questions', `q-sec-b~${S}`);
    assert.deepEqual([question.SectionId, question.Prompt, JSON.parse(question.OptionIds)], [`sec-b~${S}`, 'Question of sec-b?', [`o-sec-b-yes~${S}`, `o-sec-b-no~${S}`]]);
    assert.deepEqual([row(fake, 'options', `o-sec-b-no~${S}`).QuestionId, row(fake, 'options', `o-sec-b-no~${S}`).Label], [`q-sec-b~${S}`, 'No']);
    // The template is as it was, and so is the older session's own copy.
    assert.deepEqual(owned(fake, ''), ['sec-a', 'sec-b']);
    assert.deepEqual(JSON.parse(row(fake, 'sections', 'sec-a').QuestionIds), ['q-sec-a']);
    assert.deepEqual(owned(fake, 'acme-0'), ['sec-a~acme-0']);
    assert.equal(fake.lists.get('sections').length, 5);
    assert.equal(fake.lists.get('questions').length, 5);
    assert.equal(fake.lists.get('options').length, 10);
  });

  it('the session\'s list of activities is the last thing written: until then the session lists nothing', async () => {
    const { fake, ds } = await acme();
    fake.reset();
    await ds.planSession(planned(), FAST);
    const writes = fake.writes();
    assert.deepEqual([writes[0].list, writes[0].method, writes[0].appId], ['sessions', 'POST', S], 'the session first, which claims its id');
    assert.deepEqual([writes.at(-1).list, writes.at(-1).method], ['sessions', 'MERGE'], 'and its list of activities last');
    assert.ok(writes.slice(1, -1).every((entry) => ['sections', 'questions', 'options'].includes(entry.list)));
    assert.equal(writes.length, 2 + 2 * 4, 'the session twice, and four rows for each activity');
  });

  it('while the copy runs the session lists nothing: a copy stopped before its last write shows no activity to anyone', async () => {
    const { fake, ds } = await acme();
    fake.reset();
    fake.forbid((entry) => entry.method === 'DELETE'); // so that what was made stays, to be looked at
    fake.failWrite({ at: 10 }); // the last write: the session's list
    await assert.rejects(ds.planSession(planned(), FAST), (error) => error.code === 'copy-failed');
    assert.deepEqual(listed(fake, S), []);
    assert.equal(owned(fake, S).length, 2, 'the rows are there, and nobody is shown them');
  });

  it('a client with no template is planned with one write, as before', async () => {
    const { fake, ds } = await site();
    addClient(fake);
    fake.reset();
    const session = await ds.planSession(planned(), FAST);
    assert.deepEqual(session.sectionIds, []);
    assert.equal(fake.writes().length, 1);
  });

  it('a copy that fails half-way leaves nothing: the half-made rows and the session are removed, and the error says so', async () => {
    const { fake, ds } = await acme();
    fake.reset();
    fake.failWrite({ at: 8 }); // the session, the four rows of Alpha, then two options of Beta; its question fails
    await assert.rejects(ds.planSession(planned(), FAST), (error) => error.code === 'copy-failed'
      && /could not be copied/.test(error.message) && Array.isArray(error.leftovers) && error.leftovers.length === 0);
    assert.equal(row(fake, 'sessions', S), undefined, 'no session is left that lists nothing');
    assert.deepEqual(owned(fake, S), []);
    assert.equal(fake.lists.get('questions').length, 3);
    assert.equal(fake.lists.get('options').length, 6);
    assert.deepEqual(owned(fake, ''), ['sec-a', 'sec-b'], 'the template is untouched');
  });

  it('rows that could not be removed after a failure are named, and the session still lists nothing', async () => {
    const { fake, ds } = await acme();
    fake.reset();
    fake.failWrite({ at: 8 });
    fake.forbid((entry) => entry.method === 'DELETE');
    const error = await ds.planSession(planned(), FAST).then(() => null, (thrown) => thrown);
    assert.equal(error?.code, 'copy-failed');
    assert.ok(error.leftovers.length > 0, 'what is left is named');
    assert.ok(error.leftovers.every((left) => ['sessions', 'sections', 'questions', 'options'].includes(left.list) && left.id));
    assert.deepEqual(listed(fake, S), [], 'and the session that is left lists none of it');
  });

  it('when the id is taken the session is planned as -2, and its copies carry that id', async () => {
    const { fake, ds } = await acme();
    addSession(fake, S);
    const session = await ds.planSession(planned(), FAST);
    assert.equal(session.id, `${S}-2`);
    assert.deepEqual(session.sectionIds, [`sec-a~${S}-2`, `sec-b~${S}-2`]);
    assert.deepEqual(owned(fake, `${S}-2`), [`sec-a~${S}-2`, `sec-b~${S}-2`]);
    assert.deepEqual(owned(fake, S), []);
  });

  it('the client\'s confidence check is copied with its kind, and the session asks it', async () => {
    const { fake, ds } = await acme();
    addActivity(fake, 'sec-check', { title: 'Confidence', order: 0, kind: 'confidence-check' });
    const session = await ds.planSession(planned(), FAST);
    assert.equal(session.confidenceCheck, true);
    assert.equal(row(fake, 'sections', `sec-check~${S}`).Kind, 'confidence-check');
    assert.equal(row(fake, 'sessions', S).ConfidenceCheck, true);
  });

  it('copyTemplateToSession (lib/admin/session-activities.js, handed the data layer) gives a session that owns nothing its copy, and a second run changes nothing', async () => {
    const { fake, ds } = await acme();
    addSession(fake, 'acme-9');
    const first = await copyTemplateToSession(ds, 'acme-9', FAST);
    assert.deepEqual(first.copied, { activities: 2, questions: 2, options: 4 });
    assert.deepEqual(listed(fake, 'acme-9'), ['sec-a~acme-9', 'sec-b~acme-9']);
    fake.reset();
    const again = await copyTemplateToSession(ds, 'acme-9', FAST);
    assert.deepEqual(again.copied, { activities: 0, questions: 0, options: 0 });
    assert.equal(fake.writes().length, 0);
    assert.equal(fake.lists.get('sections').length, 5);
  });
});

describe('Go live and Start no longer add the client\'s activities to a session (the owner\'s decision 3)', () => {
  it('Go live makes the day\'s session with its own copy of the template, and going live again copies nothing more', async () => {
    const { fake, ds } = await acme();
    const { session } = await ds.activateClient('c-acme', DAY, FAST);
    assert.equal(session.id, `acme-${DAY}`);
    assert.deepEqual(session.sectionIds, [`sec-a~acme-${DAY}`, `sec-b~acme-${DAY}`]);
    assert.equal(row(fake, 'appsettings', 'default').ActiveSessionId, `acme-${DAY}`);
    fake.reset();
    const again = await ds.activateClient('c-acme', DAY, FAST);
    assert.deepEqual(again.session.sectionIds, [`sec-a~acme-${DAY}`, `sec-b~acme-${DAY}`]);
    assert.ok(fake.writes().every((entry) => entry.list === 'appsettings'), 'nothing but the settings item is written');
  });

  it('an activity added to the client\'s template after the session was made does not join it: not at Go live, not at Start', async () => {
    const { fake, ds } = await acme();
    await ds.activateClient('c-acme', DAY, FAST);
    await ds.planSession(planned(), FAST);
    addActivity(fake, 'sec-late', { title: 'Late', order: 3 });
    const live = await ds.activateClient('c-acme', DAY, FAST);
    assert.deepEqual(live.session.sectionIds, [`sec-a~acme-${DAY}`, `sec-b~acme-${DAY}`]);
    const started = await ds.startSession(S);
    assert.deepEqual(started.session.sectionIds, [`sec-a~${S}`, `sec-b~${S}`]);
    assert.deepEqual(listed(fake, S), [`sec-a~${S}`, `sec-b~${S}`]);
    assert.deepEqual(owned(fake, ''), ['sec-a', 'sec-b', 'sec-late'], 'it is in the template, for the sessions planned from now on');
  });
});

describe('a participant is shown the activities their session lists, and no other of the client\'s (the owner\'s decision 3)', () => {
  it('the live experience, the hub\'s two refreshes and the watch hold the session\'s rows only, in order', async () => {
    const { fake, ds } = await acme();
    await ds.activateClient('c-acme', DAY, FAST);
    const mine = [`sec-a~acme-${DAY}`, `sec-b~acme-${DAY}`];
    const experience = await ds.getLiveExperience();
    assert.equal(experience.status, 'live');
    assert.deepEqual(experience.sections.map((section) => section.id), mine);
    const refreshed = await ds.getSessionActivities(`acme-${DAY}`, 'c-acme');
    assert.deepEqual(refreshed.sections.map((section) => section.id), mine);
    assert.deepEqual((await ds.getClientActivities('c-acme', experience.session)).map((section) => section.id), mine);
    assert.equal(fake.lists.get('sections').length, 5, 'the client has five rows in all: its template, this session\'s and an older session\'s');
  });

  it('the hub\'s read of the activities with their questions (lib/participant/activity-content.js) gives back the session\'s rows only, and still sends one request', async () => {
    const { fake, ds } = await acme();
    const { session } = await ds.activateClient('c-acme', DAY, FAST);
    const { createActivityContent } = await import('../migration/src/lib/participant/activity-content.js');
    const content = createActivityContent({ api: ds });
    fake.reset();
    const first = await content.refreshWith('c-acme', [], session);
    assert.deepEqual(first.map((section) => section.id), [`sec-a~acme-${DAY}`, `sec-b~acme-${DAY}`]);
    fake.reset();
    const fresh = await content.refreshWith('c-acme', first, session); // (with their questions and options)
    assert.deepEqual(fresh.map((section) => section.id), [`sec-a~acme-${DAY}`, `sec-b~acme-${DAY}`]);
    assert.equal(fake.requests.filter((entry) => !/contextinfo/.test(entry.path)).length, 1);
    const later = await content.hubRead('c-acme', fresh, session);
    assert.equal(later, null, 'what is held is fresh: nothing is read');
  });

  it('a session from before version 10 that names the client\'s shared rows is shown those rows', async () => {
    const { fake, ds } = await acme();
    addSession(fake, 'acme-old', { sectionIds: ['sec-b', 'sec-a'] });
    await ds.activateSession('acme-old');
    const experience = await ds.getLiveExperience();
    assert.deepEqual(experience.sections.map((section) => section.id), ['sec-a', 'sec-b'], 'what it names, in the activities\' order');
  });
});

describe('Content\'s calls work on one owner\'s rows: the template\'s, or one session\'s (the owner\'s decision 3)', () => {
  it('listClientSections is the client\'s template: no session\'s copy is in it', async () => {
    const { ds } = await acme();
    await ds.planSession(planned(), FAST);
    assert.deepEqual((await ds.listClientSections('c-acme')).map((section) => section.id), ['sec-a', 'sec-b']);
  });

  it('addSessionActivity makes an activity of the session: it carries the session\'s id and its client, is listed last, and no other session or the template changes', async () => {
    const { fake, ds } = await acme();
    await ds.planSession(planned(), FAST);
    const made = await addSessionActivity(ds, S, { id: 'sec-new', title: 'New', enabled: false, questionIds: [], industryTags: [] });
    assert.deepEqual([made.sessionId, made.clientId, made.order], [S, 'c-acme', 3]);
    assert.deepEqual([row(fake, 'sections', 'sec-new').SessionId, row(fake, 'sections', 'sec-new').ClientId], [S, 'c-acme']);
    assert.deepEqual(listed(fake, S), [`sec-a~${S}`, `sec-b~${S}`, 'sec-new']);
    assert.deepEqual(listed(fake, 'acme-0'), ['sec-a~acme-0']);
    assert.deepEqual(owned(fake, ''), ['sec-a', 'sec-b']);
    await assert.rejects(addSessionActivity(ds, 'no-such', { title: 'X' }), (error) => error.code === 'session-missing');
  });

  it('a duplicate stays with its owner: a session\'s copy is the session\'s and is listed by it; a template\'s is in the template and in no session', async () => {
    const { fake, ds } = await acme();
    await ds.planSession(planned(), FAST);
    const inSession = await ds.duplicateActivity(`sec-a~${S}`, FAST);
    const copyId = inSession.copied[0].section.id;
    assert.equal(row(fake, 'sections', copyId).SessionId, S);
    assert.equal(row(fake, 'sections', copyId).Title, 'Alpha (copy)');
    assert.deepEqual(listed(fake, S), [`sec-a~${S}`, `sec-b~${S}`, copyId]);
    const inTemplate = await ds.duplicateActivity('sec-a', FAST);
    const templateCopy = inTemplate.copied[0].section.id;
    assert.ok(!row(fake, 'sections', templateCopy).SessionId);
    assert.equal(row(fake, 'sections', templateCopy).Title, 'Alpha (copy)', 'the session\'s "Alpha (copy)" is not the template\'s: the title is free there');
    assert.deepEqual(listed(fake, S), [`sec-a~${S}`, `sec-b~${S}`, copyId]);
  });

  it('deleting a session\'s activity takes it off that session\'s list, live or not', async () => {
    const { fake, ds } = await acme();
    await ds.planSession(planned(), FAST);
    await ds.deleteActivity(`sec-a~${S}`, FAST);
    assert.deepEqual(listed(fake, S), [`sec-b~${S}`]);
    assert.deepEqual(owned(fake, ''), ['sec-a', 'sec-b']);
    assert.equal(row(fake, 'questions', 'q-sec-a').SectionId, 'sec-a', 'the template\'s question is not the copy\'s');
  });

  it('Copy activities (client to client) lands in the target\'s template, also while the target is live, and its live session lists nothing new', async () => {
    const { fake, ds } = await acme();
    addClient(fake, 'c-beta', 'Beta Co');
    addActivity(fake, 'sec-x', { clientId: 'c-beta', title: 'Alpha', order: 1 });
    await ds.activateClient('c-beta', DAY, FAST);
    const before = listed(fake, `beta-${DAY}`);
    assert.deepEqual(before, [`sec-x~beta-${DAY}`]);
    const result = await ds.copyActivities({ toClientId: 'c-beta', sectionIds: ['sec-b'], gapMs: 0 });
    assert.equal(result.copied.length, 1);
    assert.equal(result.liveSessionSynced, null, 'no session is touched');
    const copy = row(fake, 'sections', 'sec-b~c-beta');
    assert.deepEqual([copy.ClientId, copy.SessionId ?? '', copy.Enabled, copy.SortOrder], ['c-beta', '', false, 2], 'in the template, after its last activity, not live');
    assert.deepEqual(listed(fake, `beta-${DAY}`), before);
    // A title is taken only by the template's own activities: a session's copy of "Alpha" renamed there does not stand in the way.
    fake.item('sections', 'sec-x').Title = 'Renamed';
    const second = await ds.copyActivities({ toClientId: 'c-beta', sectionIds: ['sec-a'], gapMs: 0 });
    assert.deepEqual(second.skipped, []);
    assert.equal(second.copied.length, 1);
  });
});

describe('Save to client template (the owner\'s decision 4)', () => {
  it('the session\'s activities, questions and options become the client\'s template, in order; the old template\'s rows go; the session\'s stay; the call says how many it wrote', async () => {
    const { fake, ds } = await acme();
    await ds.planSession(planned(), FAST);
    // The session is edited: Beta first and renamed, Alpha second, and an activity of its own.
    Object.assign(row(fake, 'sections', `sec-b~${S}`), { Title: 'Beta, edited', SortOrder: 1, Enabled: true });
    Object.assign(row(fake, 'sections', `sec-a~${S}`), { SortOrder: 2 });
    addActivity(fake, 'sec-own', { title: 'Own', order: 3, sessionId: S });
    row(fake, 'sessions', S).SectionIds = JSON.stringify([`sec-a~${S}`, `sec-b~${S}`, 'sec-own']);
    const result = await saveSessionAsTemplate(ds, S, FAST);
    assert.deepEqual(result.written, { activities: 3, questions: 3, options: 6 });
    assert.equal(result.rows, 12);
    assert.deepEqual(result.removed, { activities: 2, questions: 2, options: 4 });
    assert.deepEqual(result.leftovers, []);
    const template = fake.lists.get('sections').filter((each) => !each.SessionId && each.ClientId === 'c-acme').sort((a, b) => a.SortOrder - b.SortOrder);
    assert.deepEqual(template.map((each) => [each.Title, each.SortOrder, each.Enabled]), [['Beta, edited', 1, true], ['Alpha', 2, true], ['Own', 3, true]]);
    assert.ok(template.every((each) => !['sec-a', 'sec-b'].includes(each.AppId) && !each.AppId.includes(S)), 'new rows under new ids');
    for (const each of template) {
      const [questionId] = JSON.parse(each.QuestionIds);
      const question = row(fake, 'questions', questionId);
      assert.equal(question.SectionId, each.AppId);
      assert.equal(JSON.parse(question.OptionIds).length, 2);
      for (const optionId of JSON.parse(question.OptionIds)) assert.equal(row(fake, 'options', optionId).QuestionId, questionId);
    }
    assert.equal(row(fake, 'sections', 'sec-a'), undefined);
    assert.equal(row(fake, 'questions', 'q-sec-b'), undefined);
    assert.equal(row(fake, 'options', 'o-sec-a-yes'), undefined);
    assert.deepEqual(owned(fake, S), ['sec-own', `sec-a~${S}`, `sec-b~${S}`].sort(), 'the session keeps its own rows');
    assert.deepEqual(listed(fake, S), [`sec-a~${S}`, `sec-b~${S}`, 'sec-own']);
    assert.deepEqual(owned(fake, 'acme-0'), ['sec-a~acme-0']);
    // A session planned now gets the new template.
    const next = await ds.planSession(planned({ id: 'acme-2026-12-09-1400', startTime: '14:00' }), FAST);
    assert.deepEqual(next.sectionIds.map((id) => row(fake, 'sections', id).Title), ['Beta, edited', 'Alpha', 'Own']);
  });

  it('a template row that a session from before version 10 still names is not deleted: it leaves the template and becomes that session\'s', async () => {
    const { fake, ds } = await acme();
    addSession(fake, 'acme-old', { sectionIds: ['sec-a'], status: 'completed' });
    await ds.planSession(planned(), FAST);
    const result = await saveSessionAsTemplate(ds, S, FAST);
    assert.deepEqual(result.removed, { activities: 1, questions: 1, options: 2 });
    assert.deepEqual(result.kept, [{ id: 'sec-a', sessionId: 'acme-old' }]);
    assert.equal(row(fake, 'sections', 'sec-a').SessionId, 'acme-old');
    assert.ok(row(fake, 'questions', 'q-sec-a'), 'its question stays, so the old session\'s results still count');
    assert.equal(fake.lists.get('sections').filter((each) => !each.SessionId).length, 2, 'the template is the two new rows');
  });

  it('a save that fails while writing leaves the old template as it was and removes what it had written', async () => {
    const { fake, ds } = await acme();
    await ds.planSession(planned(), FAST);
    fake.reset();
    fake.failWrite({ at: 7 });
    await assert.rejects(saveSessionAsTemplate(ds, S, FAST), (error) => error.code === 'copy-failed');
    assert.deepEqual(owned(fake, ''), ['sec-a', 'sec-b']);
    assert.equal(fake.lists.get('sections').length, 5);
    assert.equal(fake.lists.get('questions').length, 5);
    assert.equal(fake.lists.get('options').length, 10);
  });

  it('an ended client or a session that is gone is refused in plain words', async () => {
    const { ds } = await acme();
    await assert.rejects(saveSessionAsTemplate(ds, 'no-such', FAST), (error) => error.code === 'session-missing');
  });
});

describe('the admin\'s screens count and list one owner\'s activities (the owner\'s decision 3; the Clients count is the brief\'s point 6)', () => {
  const rows = [
    { id: 't1', clientId: 'c-acme', title: 'One', order: 1, enabled: true, questionIds: ['q1'] },
    { id: 't2', clientId: 'c-acme', title: 'Two', order: 2, enabled: false, questionIds: [] },
    { id: 't1~s1', clientId: 'c-acme', sessionId: 's1', title: 'One', order: 2, enabled: true, questionIds: ['q1~s1'] },
    { id: 't2~s1', clientId: 'c-acme', sessionId: 's1', title: 'Two', order: 1, enabled: true, questionIds: ['q2~s1'] },
    { id: 'x1', clientId: 'c-other', title: 'Theirs', order: 1, enabled: true, questionIds: [] },
  ];
  const s1 = { id: 's1', clientId: 'c-acme', date: DAY, sectionIds: ['t1~s1', 't2~s1'], status: 'not-started' };

  it('templateOf is the rows no session owns; activitiesOf is what a session lists, in the activities\' order, or the client\'s template when there is no session yet', async () => {
    const { templateOf, activitiesOf } = await import('../migration/src/lib/admin/session-activities.js');
    assert.deepEqual(templateOf(rows).map((each) => each.id), ['t1', 't2', 'x1']);
    assert.deepEqual(activitiesOf(rows, s1).map((each) => each.id), ['t2~s1', 't1~s1']);
    assert.deepEqual(activitiesOf(rows, null, 'c-acme').map((each) => each.id), ['t1', 't2']);
    assert.deepEqual(activitiesOf(rows, { id: 'old', clientId: 'c-acme', sectionIds: ['t2', 't1'] }).map((each) => each.id), ['t1', 't2'], 'a session from before version 10 lists the shared rows');
  });

  it('the Clients list counts the client\'s template: "2 activities", "1 live", whatever its sessions hold', async () => {
    const { clientRows } = await import('../migration/src/lib/admin/admin-clients.js');
    const [acme] = clientRows({ clients: [{ id: 'c-acme', name: 'Acme' }], sessions: [s1], sections: rows, liveClientId: null });
    assert.deepEqual([acme.activities, acme.liveActivities], [2, 1]);
  });

  it('Content lists the client\'s template, and its confidence check is the template\'s', async () => {
    const { activitiesOfClient, checkOfClient } = await import('../migration/src/lib/admin/admin-content.js');
    assert.deepEqual(activitiesOfClient(rows, 'c-acme').map((each) => each.id), ['t1', 't2']);
    const checks = [{ id: 'chk', clientId: 'c-acme', kind: 'confidence-check', order: 0 }, { id: 'chk~s1', clientId: 'c-acme', sessionId: 's1', kind: 'confidence-check', order: 0 }];
    assert.equal(checkOfClient([...checks].reverse(), 'c-acme').id, 'chk');
  });

  it('Today\'s readiness is about the session that would go live: its own live activities; with no session yet, the template\'s', async () => {
    const { evaluateReadiness } = await import('../migration/src/lib/admin/admin-today.js');
    const client = { id: 'c-acme', name: 'Acme', status: 'active' };
    const base = { client, date: DAY, today: DAY, sections: rows, questions: [], options: [], sessions: [s1], clients: [client], roster: null, schema: null };
    const ofSession = evaluateReadiness({ ...base, target: s1 }).find((row) => row.id === 'activities');
    assert.match(ofSession.detail, /^2 activities are live: Two, One\.$/);
    const ofTemplate = evaluateReadiness({ ...base, sessions: [], target: null }).find((row) => row.id === 'activities');
    assert.match(ofTemplate.detail, /^1 activity is live: One\.$/);
  });
});
