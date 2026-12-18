// Prompt 49: editing a planned session (a client's page, Session and team, Sessions). Run: node --test scripts/test-session-edit.js (part of
// `npm test`). What this holds, in plain JS and on the mocked SharePoint REST: which fields each stage may change, the Edit form's rules, the
// order of a day recomputed on both days, the words of a period change, the data layer's updateSessionPlan (only what changed is written, a gone
// session and one that went live meanwhile are refused, the id never changes), who may write a session's plan, and the save of an ended session,
// whose summary moves with it. The screen is scripts/migration-tests/client-sessions.spec.ts's.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { editProblems, editableFields, needsConfirm, periodChange, planSessionFor, replanSessions, SAME_TIME } from '../migration/src/lib/admin/session-plan.js';
import { saveSessionEdit } from '../migration/src/lib/admin/session-edit.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { createSharePointFake } from './sharepoint-fake.js';

// (Prompt 68) The form's clock: it checks a plan against it (no day before today, none more than two years ahead). It stands before every date
// planned here, which were fixed days that have since passed. (The write guard's own clock, where a test installs one, is its `now`.)
const PLANNED = new Date(2026, 9, 1, 9, 0);

const NOW = new Date('2026-10-29T09:00:00Z');
const DAY = '2026-10-29';
let pages = 0;
async function siteWith() {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?session-edit=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  await seedPack(ds, samplePack());
  return { fake, ds };
}
const access = (email, role, scopeType = 'global', more = {}) => ({
  person: { key: email, email, name: email, loginName: `i:0#.f|membership|${email}` }, owner: false, legacy: false, user: { id: email, fullName: email, email, status: 'Active' },
  assignments: [{ id: `${email}|${role}`, userKey: email, role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', ...more }],
});
const SUPER = access('vsatyadev@deloitte.com', 'Super admin');
const ADMIN = access('pulmathur@deloitte.com', 'Admin');
const PRODUCER = access('raedla@deloitte.com', 'Producer', 'client', { clientId: 'c-kroger' });
const guarded = (ds, who) => ds.setAccessGuard(writeGuard(who, ds.sharePointListTitles(), { now: () => NOW }));
const writes = (fake) => fake.writes().length;
const plan = async (ds, date, startTime, title, sessions = []) => ds.planSession(planSessionFor(ds, await ds.getClient('c-kroger'), { date, startTime, title }, { sessions, now: NOW }));

const of = (id, date, startTime, sequence, more = {}) => ({ id, clientId: 'c-kroger', date, startTime, sequence, title: id, ...more });

describe('what each stage may change', () => {
  it('Upcoming and Ended: date, start time and title; Live and In progress: the title only', () => {
    assert.deepEqual(editableFields('Upcoming'), ['date', 'startTime', 'title']);
    assert.deepEqual(editableFields('Ended'), ['date', 'startTime', 'title']);
    assert.deepEqual(editableFields('Live'), ['title']);
    assert.deepEqual(editableFields('In progress'), ['title']);
  });
  it('only an ended session\'s new date or time asks first', () => {
    const session = of('a', DAY, '09:00', 1);
    assert.equal(needsConfirm('Ended', session, { date: '2026-10-30', startTime: '09:00' }), true);
    assert.equal(needsConfirm('Ended', session, { date: DAY, startTime: '10:00' }), true);
    assert.equal(needsConfirm('Ended', session, { date: DAY, startTime: '09:00' }), false, 'the title alone');
    assert.equal(needsConfirm('Upcoming', session, { date: '2026-10-30', startTime: '09:00' }), false);
  });
});

describe('the Edit session form', () => {
  const sessions = [of('a', DAY, '09:00', 1), of('b', DAY, '14:00', 2), of('x', '2026-11-02', '09:00', 1, { clientId: 'c-dominos' })];
  const check = (form, session = sessions[0]) => editProblems(form, { sessions, session, clientId: 'c-kroger', now: PLANNED });
  it('a session may keep its own date and time', () => {
    assert.deepEqual(check({ date: DAY, startTime: '09:00', title: 'Renamed' }), {});
  });
  it('another session of the client at the same date and time is refused; another client\'s is not', () => {
    assert.deepEqual(check({ date: DAY, startTime: '14:00', title: 'Morning' }), { startTime: SAME_TIME });
    assert.deepEqual(check({ date: '2026-11-02', startTime: '09:00', title: '' }), {});
  });
  it('the same rules as Add: date, start time, and a title when the client has another session that day (itself left out)', () => {
    assert.deepEqual(check({ date: '', startTime: '', title: 'x' }), { date: 'Choose the date.', startTime: 'Choose the start time.' });
    assert.deepEqual(check({ date: DAY, startTime: '09:00', title: ' ' }), { title: 'Give this session a title: the client has another session that day.' });
    assert.deepEqual(editProblems({ date: DAY, startTime: '09:00', title: '' }, { sessions: [sessions[0]], session: sessions[0], clientId: 'c-kroger', now: PLANNED }), {});
  });
  it('a session with no start time (made before times) keeps its title editable without being given one', () => {
    const old = of('old', '2026-09-01', '', 1);
    assert.deepEqual(editProblems({ date: '2026-09-01', startTime: '', title: 'Named' }, { sessions: [old], session: old, clientId: 'c-kroger', now: PLANNED }), {});
  });
});

describe('the order of a day, recomputed on the day left and the day joined', () => {
  const sessions = [of('a', DAY, '09:00', 1), of('b', DAY, '11:00', 2), of('c', DAY, '14:00', 3), of('d', '2026-11-02', '10:00', 1), of('x', DAY, '08:00', 1, { clientId: 'c-dominos' })];
  it('only the sessions whose number changes, by start time', () => {
    assert.deepEqual(replanSessions(sessions, { id: 'a', date: '2026-11-02', startTime: '12:00' }), [
      { id: 'b', sequence: 1 }, { id: 'c', sequence: 2 }, { id: 'a', sequence: 2 },
    ]);
  });
  it('a new time on the same day reorders that day', () => {
    assert.deepEqual(replanSessions(sessions, { id: 'c', date: DAY, startTime: '10:00' }), [{ id: 'c', sequence: 2 }, { id: 'b', sequence: 3 }]);
  });
  it('the same date and time changes nothing', () => {
    assert.deepEqual(replanSessions(sessions, { id: 'a', date: DAY, startTime: '09:00' }), []);
  });
});

describe('the words of a period change', () => {
  it('said only when the period differs', () => {
    assert.equal(periodChange('2026-10-29', '2027-01-15', 6), 'Results for this session will count in FY27-Q3 instead of FY27-Q2.');
    assert.equal(periodChange('2026-10-29', '2026-11-15', 6), '');
    assert.equal(periodChange('2026-10-29', '2026-11-15', 6, 'FY26-Q4'), 'Results for this session will count in FY27-Q2 instead of FY26-Q4.', 'the stored period is what it counts in now');
  });
});

describe('updateSessionPlan', () => {
  it('writes only the fields that changed, and never the id', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const made = await plan(ds, DAY, '09:00', 'Morning');
    fake.reset();
    const sent = [];
    fake.rewriteMerges({ list: 'sessions', rewrite: (changes) => { sent.push(changes); return changes; } });
    const saved = await ds.updateSessionPlan(made.id, { date: '2026-10-30', startTime: '09:00', title: 'Morning', period: 'FY27-Q2', sequence: 1 });
    assert.equal(saved.id, made.id);
    assert.equal(writes(fake), 1);
    const row = fake.lists.get('sessions').find((each) => each.AppId === made.id);
    assert.equal(String(row.SessionDate).slice(0, 10), '2026-10-30');
    assert.deepEqual(sent.flatMap((changes) => Object.keys(changes).filter((key) => key !== '__metadata')), ['SessionDate']);
    fake.reset();
    await ds.updateSessionPlan(made.id, { title: 'Morning' });
    assert.equal(writes(fake), 0, 'nothing differs: nothing written');
  });
  it('refuses a session that no longer exists', async () => {
    const { ds } = await siteWith();
    guarded(ds, ADMIN);
    await assert.rejects(ds.updateSessionPlan('kroger-gone', { title: 'x' }), (error) => error.code === 'session-missing' && error.message === 'That session no longer exists.');
  });
  it('refuses a new date or time once the session went live meanwhile, or has been visited; the title still saves', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, SUPER);
    const made = await plan(ds, DAY, '09:00', 'Morning');
    await ds.goLive({ sessionId: made.id }); // (Status stays not-started: PMSAppSettings is what says live)
    const running = (error) => error.code === 'session-running' && error.message === 'The session started while you were editing. Its date and time are fixed now.';
    fake.reset();
    await assert.rejects(ds.updateSessionPlan(made.id, { date: '2026-10-30' }), running);
    await assert.rejects(ds.updateSessionPlan(made.id, { startTime: '10:00' }), running);
    assert.equal(writes(fake), 0);
    assert.equal((await ds.updateSessionPlan(made.id, { title: 'Renamed' })).title, 'Renamed');
    await ds.updateSession(made.id, { status: 'in-progress' });
    await ds.updateAppSettings({ activeSessionId: null, activeClientId: null });
    await assert.rejects(ds.updateSessionPlan(made.id, { startTime: '10:00' }), running);
  });
  it('the guard refuses a role without clients.manage, title included, and still lets a Producer run the session', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const made = await plan(ds, DAY, '09:00', 'Morning');
    guarded(ds, PRODUCER);
    await ds.readLists([{ list: 'sessions', where: { clientId: 'c-kroger' } }]); // (the page reads before it writes: the guard learns whose the session is)
    fake.reset();
    await assert.rejects(ds.updateSessionPlan(made.id, { title: 'x' }), AccessDenied);
    await assert.rejects(ds.updateSessionPlan(made.id, { date: '2026-10-30' }), AccessDenied);
    assert.equal(writes(fake), 0);
    await ds.goLive({ sessionId: made.id });
    await ds.updateSession(made.id, { activityFlow: 'free' });
    await ds.endSession(made.id);
  });
});

describe('saving the Edit form', () => {
  it('the moved session takes its period and the days\' numbers; the others are written only where theirs differ', async () => {
    const { ds } = await siteWith();
    guarded(ds, ADMIN);
    const first = await plan(ds, DAY, '09:00', 'First');
    const second = await plan(ds, DAY, '14:00', 'Second', [first]);
    const sessions = [first, second];
    await saveSessionEdit(ds, { session: first, stage: 'Upcoming', form: { date: '2027-01-15', startTime: '09:00', title: 'First' }, sessions, fiscalStartMonth: 6 });
    const moved = await ds.getSession(first.id);
    assert.deepEqual([moved.date, moved.period, moved.sequence, moved.title, moved.plannedDate], ['2027-01-15', 'FY27-Q3', 1, 'First', first.plannedDate]);
    assert.equal((await ds.getSession(second.id)).sequence, 1, 'now the only one that day');
  });
  it('an ended session\'s summary moves with it, so the dashboard counts it where the confirmation said', async () => {
    const { ds } = await siteWith();
    guarded(ds, SUPER);
    const made = await plan(ds, DAY, '09:00', 'Morning');
    await ds.goLive({ sessionId: made.id });
    await ds.endSession(made.id);
    await ds.saveSessionSummary({ id: made.id, clientId: 'c-kroger', period: 'FY27-Q2', sessionDate: DAY, guests: 3, summaryJson: { v: 1, title: 'Morning', startTime: '09:00', kinds: {} } });
    guarded(ds, ADMIN); // (an Admin edits; an Admin runs no session)
    const session = await ds.getSession(made.id);
    await saveSessionEdit(ds, { session, stage: 'Ended', form: { date: '2027-01-15', startTime: '10:00', title: 'Moved' }, sessions: [session], fiscalStartMonth: 6 });
    const [summary] = await ds.readSessionSummaries({ sessionIds: [made.id] });
    assert.deepEqual([summary.period, String(summary.sessionDate).slice(0, 10), summary.guests, summary.summaryJson.title, summary.summaryJson.startTime], ['FY27-Q3', '2027-01-15', 3, 'Moved', '10:00']);
  });
});
