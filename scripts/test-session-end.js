// Prompt 52, Phase 4: a session's end time on the client's page (Sessions & team, design pages 17 and 18). Run: node --test
// scripts/test-session-end.js (part of `npm test`). What this holds, in plain JS and on the mocked SharePoint REST: the Add and Edit session
// forms take an end time that is optional and after the start (the data layer's own words, so the page and the write agree); what Add plans and
// what Edit changes carry it (an empty one is not sent on Add, and clears on Edit); the Sessions rows give the day and the time range apart; the
// end time is fixed with the start once a session runs (Prompt 49's rule); and the Sessions & team page's two counts and its live line.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { END_BEFORE_START, editProblems, planProblems, planSessionFor, sessionRows, workspaceCounts, liveLine } from '../migration/src/lib/admin/session-plan.js';
import { sessionChanges, saveSessionEdit } from '../migration/src/lib/admin/session-edit.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { createSharePointFake } from './sharepoint-fake.js';

// (Prompt 68) The form's clock: it checks a plan against it (no day before today, none more than two years ahead). It stands before every date
// planned here, which were fixed days that have since passed. (The write guard's own clock, where a test installs one, is its `now`.)
const PLANNED = new Date(2026, 9, 1, 9, 0);

const NOW = new Date('2026-10-29T09:00:00Z');
const DAY = '2026-10-29';
const api = { slugify: (words) => String(words).toLowerCase().replace(/[^a-z0-9]+/g, '-') };
const kroger = { id: 'c-kroger', name: 'Kroger', slug: 'kroger' };
const of = (id, date, startTime, more = {}) => ({ id, clientId: 'c-kroger', date, startTime, title: id, ...more });

describe('the end time on the Add session form', () => {
  it('is optional', () => {
    assert.deepEqual(planProblems({ date: DAY, startTime: '09:30', endTime: '', title: '' }, { sessions: [], clientId: 'c-kroger', now: PLANNED }), {});
    assert.deepEqual(planProblems({ date: DAY, startTime: '09:30', title: '' }, { sessions: [], clientId: 'c-kroger', now: PLANNED }), {}, 'a form without the field');
  });
  it('must come after the start, in the data layer\'s words', () => {
    assert.equal(END_BEFORE_START, 'The end time must be after the start time.');
    assert.deepEqual(planProblems({ date: DAY, startTime: '09:30', endTime: '09:30', title: '' }, { sessions: [], clientId: 'c-kroger', now: PLANNED }), { endTime: END_BEFORE_START });
    assert.deepEqual(planProblems({ date: DAY, startTime: '09:30', endTime: '08:00', title: '' }, { sessions: [], clientId: 'c-kroger', now: PLANNED }), { endTime: END_BEFORE_START });
    assert.deepEqual(planProblems({ date: DAY, startTime: '09:30', endTime: '10:00', title: '' }, { sessions: [], clientId: 'c-kroger', now: PLANNED }), {});
  });
  it('says nothing of the end until there is a start to compare it with', () => {
    assert.deepEqual(planProblems({ date: DAY, startTime: '', endTime: '10:00', title: '' }, { sessions: [], clientId: 'c-kroger', now: PLANNED }), { startTime: 'Choose the start time.' });
  });
  it('is planned when given, and not sent when empty', () => {
    const fields = planSessionFor(api, kroger, { date: DAY, startTime: '09:30', endTime: '10:00', title: '' }, { sessions: [], now: NOW });
    assert.equal(fields.endTime, '10:00');
    const none = planSessionFor(api, kroger, { date: DAY, startTime: '09:30', endTime: '', title: '' }, { sessions: [], now: NOW });
    assert.equal('endTime' in none, false);
  });
});

describe('the end time on the Edit session form', () => {
  const session = of('a', DAY, '09:00', { endTime: '10:00', sequence: 1 });
  const check = (form) => editProblems(form, { sessions: [session], session, clientId: 'c-kroger', now: PLANNED });
  it('a session may keep its own end, or have none', () => {
    assert.deepEqual(check({ date: DAY, startTime: '09:00', endTime: '10:00', title: '' }), {});
    assert.deepEqual(check({ date: DAY, startTime: '09:00', endTime: '', title: '' }), {});
  });
  it('a new end, or a new start past the end, is refused when the end is not after the start', () => {
    assert.deepEqual(check({ date: DAY, startTime: '09:00', endTime: '08:30', title: '' }), { endTime: END_BEFORE_START });
    assert.deepEqual(check({ date: DAY, startTime: '10:30', endTime: '10:00', title: '' }), { endTime: END_BEFORE_START });
  });
  it('what changes carries the end time, and an emptied one clears it', () => {
    assert.deepEqual(sessionChanges({ session, form: { date: DAY, startTime: '09:00', endTime: '11:00', title: '' }, sessions: [session] }), { endTime: '11:00' });
    assert.deepEqual(sessionChanges({ session, form: { date: DAY, startTime: '09:00', endTime: '', title: '' }, sessions: [session] }), { endTime: '' });
    assert.deepEqual(sessionChanges({ session, form: { date: DAY, startTime: '09:00', endTime: '10:00', title: '' }, sessions: [session] }), {});
    assert.deepEqual(sessionChanges({ session: of('b', DAY, '09:00', { sequence: 1 }), form: { date: DAY, startTime: '09:00', title: '' }, sessions: [] }), {}, 'a form without the field changes nothing');
  });
});

describe('the Sessions rows', () => {
  it('give the day and the time range apart, with the full label kept for what reads it', () => {
    const [row] = sessionRows([of('a', DAY, '09:30', { endTime: '10:00' })], { clientId: 'c-kroger', settings: null });
    assert.equal(row.day, '29 Oct 2026');
    assert.equal(row.time, '9:30–10:00 AM');
    assert.equal(row.when, '29 Oct 2026, 09:30');
    const [bare] = sessionRows([of('b', DAY, '')], { clientId: 'c-kroger', settings: null });
    assert.equal(bare.time, '');
  });
});

describe('the Sessions & team page\'s counts and live line (design page 17)', () => {
  const sessions = [of('a', '2026-10-01', '09:00', { status: 'completed' }), of('b', '2026-10-02', '09:00', { status: 'completed' }), of('c', '2026-11-30', '09:00')];
  it('counts the past sessions and the people on the client\'s team', () => {
    const assignments = [
      { userKey: 'a@x.com', role: 'Producer', scopeType: 'client', clientId: 'c-kroger' },
      { userKey: 'a@x.com', role: 'Designer', scopeType: 'client', clientId: 'c-kroger' },
      { userKey: 'b@x.com', role: 'Leadership', scopeType: 'session', clientId: 'c-kroger', sessionId: 'c' },
      { userKey: 'c@x.com', role: 'Producer', scopeType: 'client', clientId: 'c-dominos' },
    ];
    assert.deepEqual(workspaceCounts({ sessions, settings: null, assignments, clientId: 'c-kroger' }), { past: 2, team: 2 });
  });
  it('names the live session, this client\'s or another\'s, and the rule', () => {
    const live = { activeSessionId: 'c', activeClientId: 'c-kroger' };
    assert.equal(liveLine({ settings: live, sessions, client: kroger, clients: [kroger] }), 'Live: Kroger · 30 Nov 2026. Only one session can be live at a time. A Producer starts sessions from Today.');
    // (Prompt 71: another client's live session is named when the page holds it, as Clients' own read does, and it has not ended.)
    const dominos = { id: 'x-1', clientId: 'c-dominos', date: '2026-11-30', status: 'in-progress' };
    assert.equal(liveLine({ settings: { activeSessionId: 'x-1', activeClientId: 'c-dominos' }, sessions: [...sessions, dominos], client: kroger, clients: [kroger, { id: 'c-dominos', name: 'Domino’s' }] }),
      'Live: Domino’s. Only one session can be live at a time. A Producer starts sessions from Today.');
    assert.equal(liveLine({ settings: { activeSessionId: 'x-1', activeClientId: 'c-dominos' }, sessions: [...sessions, { ...dominos, status: 'completed' }], client: kroger, clients: [kroger, { id: 'c-dominos', name: 'Domino’s' }] }),
      'Only one session can be live at a time. A Producer starts sessions from Today.', 'ended: AppSettings still names it, but it is not live');
    assert.equal(liveLine({ settings: null, sessions, client: kroger, clients: [kroger] }), 'Only one session can be live at a time. A Producer starts sessions from Today.');
  });
});

describe('on the mocked SharePoint', () => {
  it('a session planned with an end keeps it, and Edit changes it and clears it', async () => {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import('../migration/src/lib/data/dataService.js?session-end=1');
    ds.configure({ sharePoint: fake.settings });
    await seedPack(ds, samplePack());
    const client = await ds.getClient('c-kroger');
    const made = await ds.planSession(planSessionFor(ds, client, { date: DAY, startTime: '09:30', endTime: '10:30', title: 'Morning' }, { sessions: [], now: NOW }));
    assert.equal((await ds.getSession(made.id)).endTime, '10:30');
    const form = { date: DAY, startTime: '09:30', endTime: '11:00', title: 'Morning' };
    await saveSessionEdit(ds, { session: await ds.getSession(made.id), stage: 'Upcoming', form, sessions: [made] });
    assert.equal((await ds.getSession(made.id)).endTime, '11:00');
    await saveSessionEdit(ds, { session: await ds.getSession(made.id), stage: 'Upcoming', form: { ...form, endTime: '' }, sessions: [made] });
    assert.equal((await ds.getSession(made.id)).endTime ?? '', '');
  });
});
