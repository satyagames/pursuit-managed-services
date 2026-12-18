// Prompt 58, Phase 5: Copy activities from another client, into the session the Activities page shows (the owner's decisions 2 and 3).
// Run: node --test scripts/test-copy-into.js (part of `npm test`).
//
// What this holds, on the mocked SharePoint REST (scripts/sharepoint-fake.js): which of a source client's activities are offered (its latest
// session's, or its client's own set when it has no session), the plan the Review step shows (added, updated, counts), who and what is refused in
// words (a live, started or ended session, an archived client, a role that cannot edit), the paced write (an update keeps the activity's id, place,
// name and live switch; one that fails half way leaves it as it was; Stop and a second run), and the audit line. What it does not hold: the
// real site's speed and throttling (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { AUDIT_ACTIONS } from '../migration/src/lib/access/audit.js';
import {
  copyAuditWords, copyInto, copyIntoWords, copyRefusal, latestSession, planCopyInto, readCopySource, sourceOf, titleKey,
} from '../migration/src/lib/admin/copy-into.js';

const realFetch = globalThis.fetch;
let copies = 0;

async function site(access = null) {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?copy-into=${copies += 1}`);
  ds.configure({ sharePoint: fake.settings });
  if (access) ds.setAccessGuard(writeGuard(access, ds.sharePointListTitles()));
  return { fake, ds };
}
afterEach(() => { globalThis.fetch = realFetch; });

const accessOf = (role, scopeType = 'global', more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
  assignments: [{ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more }],
});

/** An activity as the list holds it, with `questions` questions of two options each. */
function addActivity(fake, id, { clientId, sessionId = '', title = `Activity ${id}`, order = 1, enabled = true, kind = '', questions = 1, description = '' }) {
  const questionIds = Array.from({ length: questions }, (_, at) => `q${at + 1}-${id}`);
  fake.add('sections', { AppId: id, Title: title, SortOrder: order, Enabled: enabled, IndustryTags: '[]', QuestionIds: JSON.stringify(questionIds), ClientId: clientId, Kind: kind, SessionId: sessionId, Description: description });
  for (const [at, question] of questionIds.entries()) {
    const [yes, no] = [`o-yes-${question}`, `o-no-${question}`];
    fake.add('questions', { AppId: question, Title: question, SectionId: id, QuestionType: 'poll', Prompt: `Question ${at + 1} of ${title}?`, OptionIds: JSON.stringify([yes, no]), SortOrder: at + 1 });
    fake.add('options', { AppId: yes, Title: yes, QuestionId: question, Label: `Yes (${id})`, OptionValue: 'yes' });
    fake.add('options', { AppId: no, Title: no, QuestionId: question, Label: `No (${id})`, OptionValue: 'no' });
  }
}
const addClient = (fake, id, name, status = 'active') => fake.add('clients', { AppId: id, Title: name, Name: name, Slug: id.replace(/^c-/, ''), Status: status });
const addSession = (fake, id, { clientId, date, startTime = '', sectionIds = [], status = 'not-started' }) => fake.add('sessions', {
  AppId: id, Title: id, ClientId: clientId, SessionDate: `${date}T00:00:00Z`, StartTime: startTime, Status: status, SectionIds: JSON.stringify(sectionIds), ParticipationMode: 'staff', ActivityFlow: 'sequential',
});
const idsOf = (fake, list, test = () => true) => fake.lists.get(list).map((row) => row.AppId).filter(test).sort();
const listed = (fake, session) => JSON.parse(fake.item('sessions', session).SectionIds);

/** Avangrid: an own set of one activity, an older session, and its latest session with three activities and a confidence check. Acme: one session with two. */
async function scene(access = null) {
  const { fake, ds } = await site(access);
  addClient(fake, 'c-avangrid', 'Avangrid');
  addClient(fake, 'c-acme', 'Acme');
  fake.add('appsettings', { AppId: 'default', Title: 'default', ActiveSessionId: '' });
  addActivity(fake, 'sec-own', { clientId: 'c-avangrid', title: 'From the own set' });
  addActivity(fake, 'sec-early~av-1', { clientId: 'c-avangrid', sessionId: 'av-1', title: 'From the earlier session' });
  addActivity(fake, 'sec-trivia~av-2', { clientId: 'c-avangrid', sessionId: 'av-2', title: 'Trivia', order: 1, questions: 3, description: 'Ten quick ones.' });
  addActivity(fake, 'sec-brand~av-2', { clientId: 'c-avangrid', sessionId: 'av-2', title: 'Guess the brand', order: 2, questions: 2 });
  addActivity(fake, 'sec-poll~av-2', { clientId: 'c-avangrid', sessionId: 'av-2', title: 'Quick poll', order: 3 });
  addActivity(fake, 'sec-check~av-2', { clientId: 'c-avangrid', sessionId: 'av-2', title: 'Confidence check', order: 0, kind: 'confidence-check' });
  addSession(fake, 'av-1', { clientId: 'c-avangrid', date: '2026-12-01', sectionIds: ['sec-early~av-1'], status: 'completed' });
  addSession(fake, 'av-2', { clientId: 'c-avangrid', date: '2026-12-05', startTime: '14:00', sectionIds: ['sec-check~av-2', 'sec-trivia~av-2', 'sec-brand~av-2', 'sec-poll~av-2'] });
  addSession(fake, 'av-0', { clientId: 'c-avangrid', date: '2026-12-05', startTime: '09:00', sectionIds: [] });
  addActivity(fake, 'sec-t1', { clientId: 'c-acme', sessionId: 'acme-1', title: ' trivia ', order: 1, enabled: true, questions: 1 });
  addActivity(fake, 'sec-t2', { clientId: 'c-acme', sessionId: 'acme-1', title: 'Welcome', order: 2 });
  addActivity(fake, 'sec-tpl', { clientId: 'c-acme', title: 'Quick poll' });
  addSession(fake, 'acme-1', { clientId: 'c-acme', date: '2026-12-12', sectionIds: ['sec-t1', 'sec-t2'] });
  return { fake, ds };
}
const FROM = { id: 'c-avangrid', name: 'Avangrid' };

describe('what a source client offers', () => {
  it('the latest session is the one with the latest date and start time, whatever its stage', () => {
    const sessions = [{ id: 'a', date: '2026-12-01' }, { id: 'b', date: '2026-12-05', startTime: '09:00' }, { id: 'c', date: '2026-12-05', startTime: '14:00', status: 'completed' }];
    assert.equal(latestSession(sessions).id, 'c');
    assert.equal(latestSession([]), null);
  });

  it('its latest session\'s activities in their order, without the confidence check; a client with no session offers its own set, and says so', () => {
    const sections = [
      { id: 's1', clientId: 'c', sessionId: 'z', order: 2, title: 'Two' }, { id: 's2', clientId: 'c', sessionId: 'z', order: 1, title: 'One' },
      { id: 's3', clientId: 'c', sessionId: 'z', order: 0, title: 'Check', kind: 'confidence-check' }, { id: 's4', clientId: 'c', title: 'Own' }, { id: 's5', clientId: 'other', title: 'Other' },
    ];
    const withSession = sourceOf({ clientId: 'c', sessions: [{ id: 'z', clientId: 'c', date: '2026-12-05', sectionIds: ['s1', 's2', 's3'] }], sections });
    assert.deepEqual([withSession.session.id, withSession.fromTemplate, withSession.sections.map((section) => section.id)], ['z', false, ['s2', 's1']]);
    const without = sourceOf({ clientId: 'c', sessions: [], sections });
    assert.deepEqual([without.session, without.fromTemplate, without.sections.map((section) => section.id)], [null, true, ['s4']]);
  });

  it('is read in two requests: the client\'s sessions and activities, then their questions and options', async () => {
    const { fake, ds } = await scene();
    fake.reset();
    const source = await readCopySource(ds, 'c-avangrid');
    assert.deepEqual(fake.requests.filter((entry) => !/contextinfo$/.test(entry.path)).length, 2);
    assert.equal(source.session.id, 'av-2');
    assert.deepEqual(source.sections.map((section) => section.title), ['Trivia', 'Guess the brand', 'Quick poll']);
    assert.deepEqual([source.questions.length, source.options.length], [6, 12]);
  });
});

describe('the plan the Review step shows', () => {
  it('an activity the target has by name is updated, the others are added; the counts are the source\'s, and an update says what it replaces', async () => {
    const { ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    const [all] = await ds.readLists([{ list: 'sections', where: { clientId: 'c-acme' } }]);
    const mine = all.filter((section) => section.sessionId === 'acme-1');
    const plan = planCopyInto(ds, { source, picked: source.sections.map((section) => section.id), target: { sections: mine, ...(await ds.readActivityContent(mine)) }, toClientId: 'c-acme', toSessionId: 'acme-1', fromClientName: 'Avangrid' });
    assert.deepEqual(plan.rows.map((row) => [row.source.title, row.kind, row.target?.id ?? null]), [['Trivia', 'updated', 'sec-t1'], ['Guess the brand', 'added', null], ['Quick poll', 'added', null]]);
    assert.deepEqual(plan.rows.map((row) => [row.questions.length, row.options.length]), [[3, 6], [2, 4], [1, 2]]);
    assert.deepEqual(plan.rows[0].was, { questions: 1, options: 2 });
    assert.deepEqual(plan.totals, { activities: 3, questions: 6, options: 12, added: 2, updated: 1, skipped: 0 });
    assert.equal(titleKey('  TRIVIA  '), titleKey('trivia'));
  });

  it('only what is picked is planned, and an activity copied here before and renamed since is left alone, in words', async () => {
    const { ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    const target = { sections: [{ id: 'sec-brand~acme-1', title: 'Renamed', clientId: 'c-acme', sessionId: 'acme-1', questionIds: [] }], questions: [], options: [] };
    const plan = planCopyInto(ds, { source, picked: ['sec-brand~av-2'], target, toClientId: 'c-acme', toSessionId: 'acme-1' });
    assert.deepEqual(plan.rows.map((row) => [row.source.title, row.kind]), [['Guess the brand', 'skipped']]);
    assert.match(plan.rows[0].message, /copied here before/);
    assert.deepEqual([plan.totals.activities, plan.totals.skipped], [0, 1]);
  });
});

describe('who and what is refused, in words', () => {
  const client = { id: 'c-acme', name: 'Acme', status: 'active' };
  it('a live session, one that has started and one that has ended cannot receive a copy; the client\'s own set and an upcoming session can', () => {
    const session = { id: 'acme-1', clientId: 'c-acme', status: 'not-started' };
    assert.equal(copyRefusal({ client, session, settings: { activeSessionId: '' } }), '');
    assert.equal(copyRefusal({ client, session: null, settings: { activeSessionId: 'acme-1' } }), '');
    assert.match(copyRefusal({ client, session, settings: { activeSessionId: 'acme-1' } }), /live session cannot receive a copy/);
    assert.match(copyRefusal({ client, session: { ...session, status: 'in-progress' }, settings: {} }), /has started/);
    assert.match(copyRefusal({ client, session: { ...session, status: 'completed' }, settings: {} }), /has ended/);
  });

  it('an archived client, and a role that cannot edit the client\'s activities', () => {
    assert.match(copyRefusal({ client: { ...client, status: 'archived' }, session: null, settings: {} }), /Acme is archived/);
    assert.equal(copyRefusal({ client, session: null, settings: {}, access: accessOf('Super admin') }), '');
    assert.equal(copyRefusal({ client, session: null, settings: {}, access: accessOf('Producer', 'client', { clientId: 'c-acme' }) }), '');
    assert.match(copyRefusal({ client, session: null, settings: {}, access: accessOf('Leadership', 'client', { clientId: 'c-acme' }) }), /Your role cannot change Acme's activities/);
    assert.match(copyRefusal({ client, session: null, settings: {}, access: accessOf('Producer', 'client', { clientId: 'c-other' }) }), /Your role cannot change/);
  });

  it('the write refuses a live session too, before anything is written', async () => {
    const { fake, ds } = await scene();
    Object.assign(fake.item('sessions', 'acme-1'), { IsLive: true, LiveUntil: new Date(Date.now() + 3_600_000).toISOString() }); // (Prompt 72: live is the session's own row)
    const source = await readCopySource(ds, 'c-avangrid');
    fake.reset();
    await assert.rejects(copyInto(ds, { from: FROM, toClientId: 'c-acme', toSessionId: 'acme-1', content: source, picked: ['sec-trivia~av-2'], gapMs: 0 }), /live session cannot receive a copy/);
    assert.equal(fake.writes().length, 0);
  });

  it('the data layer refuses a role that cannot edit: nothing is written', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    ds.setAccessGuard(writeGuard(accessOf('Leadership', 'client', { clientId: 'c-acme' }), ds.sharePointListTitles()));
    const result = await copyInto(ds, { from: FROM, toClientId: 'c-acme', toSessionId: 'acme-1', content: source, picked: ['sec-brand~av-2', 'sec-poll~av-2'], gapMs: 0 });
    assert.ok(result.failed.every((entry) => entry.error instanceof AccessDenied));
    assert.deepEqual([result.added.length, result.updated.length, result.failed.length], [0, 0, 2]);
    assert.deepEqual(listed(fake, 'acme-1'), ['sec-t1', 'sec-t2']);
    assert.deepEqual(idsOf(fake, 'sections', (id) => id.endsWith('~acme-1')), []);
  });
});

describe('the copy, on SharePoint (mocked)', () => {
  const run = async (ds, source, more = {}) => copyInto(ds, { from: FROM, toClientId: 'c-acme', toSessionId: 'acme-1', content: source, picked: source.sections.map((section) => section.id), gapMs: 0, ...more });

  it('adds what the session does not have, last and switched off, and the session lists it; updates what it has, keeping its id, place, name and live switch', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    const steps = [];
    const result = await run(ds, source, { onProgress: (step) => steps.push(step) });
    assert.deepEqual([result.added.map((entry) => entry.section.id), result.updated.map((entry) => entry.section.id)], [['sec-brand~acme-1', 'sec-poll~acme-1'], ['sec-t1']]);
    assert.deepEqual([result.failed, result.notAttempted, result.stopped], [[], [], null]);
    assert.deepEqual(listed(fake, 'acme-1'), ['sec-t1', 'sec-t2', 'sec-brand~acme-1', 'sec-poll~acme-1']);

    const trivia = fake.item('sections', 'sec-t1');
    assert.deepEqual([trivia.Title, trivia.SortOrder, trivia.Enabled, trivia.SessionId, trivia.Description], [' trivia ', 1, true, 'acme-1', 'Ten quick ones.']);
    assert.deepEqual(JSON.parse(trivia.QuestionIds), ['q1-sec-trivia~acme-1', 'q2-sec-trivia~acme-1', 'q3-sec-trivia~acme-1']);
    assert.equal(fake.item('questions', 'q1-sec-trivia~acme-1').SectionId, 'sec-t1');
    assert.equal(fake.item('questions', 'q1-sec-t1'), undefined, 'the question it had is gone');
    assert.deepEqual(idsOf(fake, 'options', (id) => id.includes('q1-sec-t1')), [], 'and its options');
    assert.equal(fake.item('options', 'o-yes-q1-sec-trivia~acme-1').Label, 'Yes (sec-trivia~av-2)');

    const brand = fake.item('sections', 'sec-brand~acme-1');
    assert.deepEqual([brand.Title, brand.SortOrder, brand.Enabled, brand.SessionId, brand.ClientId], ['Guess the brand', 3, false, 'acme-1', 'c-acme']);
    assert.equal(fake.item('sections', 'sec-poll~acme-1').SortOrder, 4);
    assert.equal(fake.item('sections', 'sec-tpl').Title, 'Quick poll', 'the client\'s own set is not the session: it is left alone');
    assert.deepEqual(idsOf(fake, 'sections', (id) => id.includes('av-')).length, 5, 'the source is only read');
    assert.equal(steps.at(-1).written, steps.at(-1).total);
    assert.equal(steps.at(-1).total, 6 + 12 + 3);

    const words = copyIntoWords(result, 'the 12 Dec 2026 session');
    assert.equal(words.headline, 'Added 2 and updated 1 activity in the 12 Dec 2026 session.');
    assert.deepEqual([words.level, words.rerun], ['success', false]);
  });

  it('a second run changes nothing but writes the same content over itself: nothing is made twice', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    await run(ds, source);
    const before = ['sections', 'questions', 'options'].map((list) => idsOf(fake, list));
    const again = await run(ds, source);
    assert.deepEqual([again.added.length, again.updated.length, again.failed.length], [0, 3, 0]);
    assert.deepEqual(['sections', 'questions', 'options'].map((list) => idsOf(fake, list)), before);
    assert.deepEqual(listed(fake, 'acme-1'), ['sec-t1', 'sec-t2', 'sec-brand~acme-1', 'sec-poll~acme-1']);
    assert.equal(copyIntoWords(again, 'the 12 Dec 2026 session').headline, 'Updated 3 activities in the 12 Dec 2026 session.');
  });

  it('an update that fails half way leaves the activity as it was, removes what it wrote, and the others are still copied', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    let questions = 0;
    fake.failNext({ status: 500, times: 1, when: (entry) => entry.method === 'POST' && entry.list === 'questions' && (questions += 1) === 2 });
    const result = await run(ds, source);
    assert.deepEqual(result.failed.map((entry) => [entry.source.title, entry.error.status]), [['Trivia', 500]]);
    assert.deepEqual(result.added.map((entry) => entry.section.id), ['sec-brand~acme-1', 'sec-poll~acme-1']);
    assert.deepEqual(JSON.parse(fake.item('sections', 'sec-t1').QuestionIds), ['q1-sec-t1'], 'the activity still lists its own question');
    assert.ok(fake.item('questions', 'q1-sec-t1') && fake.item('options', 'o-yes-q1-sec-t1'), 'which is still there, with its options');
    assert.deepEqual(idsOf(fake, 'questions', (id) => id.includes('sec-trivia~acme-1')), [], 'no new question is left');
    assert.deepEqual(idsOf(fake, 'options', (id) => id.includes('sec-trivia~acme-1')), [], 'and no new option');
    const words = copyIntoWords(result, 'the 12 Dec 2026 session');
    assert.deepEqual([words.level, words.rerun], ['warning', true]);
    assert.match(words.lines.join(' '), /Not copied: "Trivia" \(.*\)\. It is as it was\./);

    const again = await run(ds, source, { picked: ['sec-trivia~av-2'] });
    assert.deepEqual([again.updated.map((entry) => entry.section.id), again.failed], [['sec-t1'], []]);
    assert.equal(JSON.parse(fake.item('sections', 'sec-t1').QuestionIds).length, 3);
  });

  it('an update of an activity copied from the same source before writes over its rows, and a failure writes back what it had', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    await run(ds, source);
    fake.item('questions', 'q1-sec-brand~acme-1').Prompt = 'Edited here?';
    let sections = 0;
    fake.failNext({ status: 500, times: 1, when: (entry) => entry.list === 'sections' && entry.method !== 'GET' && (sections += 1) === 1 });
    const result = await run(ds, source, { picked: ['sec-brand~av-2'] });
    assert.equal(result.failed.length, 1);
    assert.equal(fake.item('questions', 'q1-sec-brand~acme-1').Prompt, 'Edited here?', 'the question is as it was before the run');
    const done = await run(ds, source, { picked: ['sec-brand~av-2'] });
    assert.equal(done.updated.length, 1);
    assert.equal(fake.item('questions', 'q1-sec-brand~acme-1').Prompt, 'Question 1 of Guess the brand?');
  });

  it('Stop ends the run between activities and says what was not tried; two failures in a row end it too', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    const controller = new AbortController();
    const stopped = await run(ds, source, { signal: controller.signal, onProgress: (step) => { if (step.written === 1) controller.abort(); } });
    assert.equal(stopped.stopped, 'aborted');
    assert.deepEqual([stopped.updated, stopped.added, stopped.failed], [[], [], []]);
    assert.deepEqual(stopped.notAttempted.map((entry) => entry.title), ['Trivia', 'Guess the brand', 'Quick poll']);
    assert.match(copyIntoWords(stopped, 'the 12 Dec 2026 session').lines.join(' '), /You stopped the copy/);
    assert.deepEqual(listed(fake, 'acme-1'), ['sec-t1', 'sec-t2']);
    assert.deepEqual(JSON.parse(fake.item('sections', 'sec-t1').QuestionIds), ['q1-sec-t1'], 'the activity in flight is as it was');
    assert.deepEqual(idsOf(fake, 'options', (id) => id.endsWith('~acme-1')), [], 'and what was written of it is removed');

    const other = await scene();
    addActivity(other.fake, 'sec-t3', { clientId: 'c-acme', sessionId: 'acme-1', title: 'Quick poll', order: 3 });
    const again = await readCopySource(other.ds, 'c-avangrid');
    other.fake.failNext({ status: 500, times: Infinity, when: (entry) => entry.method === 'POST' && entry.list === 'options' });
    const failed = await run(other.ds, again);
    assert.equal(failed.stopped, 'failures');
    assert.equal(failed.failed.length, 2);
    assert.deepEqual(failed.notAttempted.map((entry) => entry.title), ['Guess the brand']);
    assert.equal(copyIntoWords(failed, 'the 12 Dec 2026 session').headline, 'Nothing was copied.');
  });

  it('the client\'s own set is a target too: the same rules, and no session is touched', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    const result = await run(ds, source, { toSessionId: '' });
    assert.deepEqual([result.added.map((entry) => entry.section.id), result.updated.map((entry) => entry.section.id)], [['sec-trivia~c-acme', 'sec-brand~c-acme'], ['sec-tpl']]);
    assert.deepEqual(listed(fake, 'acme-1'), ['sec-t1', 'sec-t2']);
    assert.equal(fake.item('sections', 'sec-trivia~c-acme').SessionId ?? '', '');
    assert.equal(copyIntoWords(result, 'the client template').headline, 'Added 2 and updated 1 activity in the client template.');
  });

  it('one audit line per copy: who, the action, the two clients, the session and the counts; never an answer', async () => {
    assert.ok(AUDIT_ACTIONS.includes('content'));
    const access = accessOf('Super admin');
    const { fake, ds } = await scene(access);
    const source = await readCopySource(ds, 'c-avangrid');
    const result = await run(ds, source, { access });
    const lines = fake.lists.get('auditlog');
    assert.equal(lines.length, 1);
    assert.deepEqual([lines[0].Actor, lines[0].Action, lines[0].ClientId, lines[0].SessionId], ['x@deloitte.com', 'content', 'c-acme', 'acme-1']);
    assert.equal(lines[0].Detail, 'Copied activities from Avangrid: 2 added, 1 updated, 0 failed, 0 not tried.');
    assert.equal(copyAuditWords(result, 'Avangrid'), lines[0].Detail);
  });

  it('counts the requests of a copy of three', async () => {
    const { fake, ds } = await scene();
    const source = await readCopySource(ds, 'c-avangrid');
    fake.reset();
    await run(ds, source);
    const writes = fake.writes().length;
    // Written: 12 options, 6 questions, 2 new activities, 1 activity updated, 1 old question and 2 old options removed, the session's list, the audit line.
    assert.equal(writes, 12 + 6 + 2 + 1 + 3 + 1 + 1);
    // Read: two batches (the target as it is now; what the updated activity holds), four lists' columns (once a page), and the single rows the
    // data layer looks up before it changes or removes one (the activity, the old question and options, the client, the session twice).
    assert.equal(fake.requests.length - writes, 15);
  });
});
