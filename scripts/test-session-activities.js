// Prompt 52, Phase 3: each session owns its activities (the owner's decision 3). Run: node --test scripts/test-session-activities.js (part of `npm test`).
//
// What this holds, on the mocked SharePoint REST (scripts/sharepoint-fake.js): what the data layer and the modules handed it do with a session's own
// activities (PMSActivities.SessionId) and the client's template (the activities with no SessionId). What it does not hold: the real site's speed and
// throttling under the paced copy, and the upgrade of a real site (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const DAY = '2026-12-09';
let copies = 0;

/** A data layer of its own (one module is one page) on a fresh mocked site. */
async function site() {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?session-activities=${copies += 1}`);
  ds.configure({ sharePoint: fake.settings });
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
