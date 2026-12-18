// Prompt 68: planning a session (the owner, 16 Dec 2026): no past dates, no past times today, no clashes, and the other real-time gaps of the
// audit. Run: node --test scripts/test-plan-limits.js (part of `npm test`).
//
// What this holds, in plain JS and on the mocked SharePoint REST: the limits of the Add and Edit session form (lib/admin/plan-limits.js: the local
// day, two years ahead, the current quarter hour on today), checked again at save with a fresh clock; the same date limits in the admin page's write
// guard (planSession's create, updateSessionPlan's move) as a backstop, none in the data layer the participant page carries; a second session of a client at the same date and time refused on Add, and the race of two
// people adding at once said plainly; "Not held" for a session planned on an earlier day that nobody ran (display only); Go live on a session
// planned for another day asks first; and Give access refuses an end date that would end the access at once. Every clock here is a local time
// (new Date(y, m, d, h, min)), so the local day is the same in every time zone this runs in.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { freePort } from './free-port.js';
import {
  PAST_DATE, PLAN_AHEAD_YEARS, TOO_FAR, earliestDate, earliestTime, latestDate, timeFromWords,
} from '../migration/src/lib/admin/plan-limits.js';
import { timeOptions } from '../migration/src/lib/admin/field-times.js';
import { offWords } from '../migration/src/lib/admin/field-dates.js';
import {
  SAME_TIME, TIME_TAKEN, editProblems, otherDayDialog, planProblems, planSessionFor, sessionRows, stageOf,
} from '../migration/src/lib/admin/session-plan.js';
import { saveSessionEdit } from '../migration/src/lib/admin/session-edit.js';
import { sessionStatus, statusWords } from '../migration/src/lib/admin/today-sessions.js';
import { daySchedule } from '../migration/src/lib/admin/today-day.js';
import { grantProblem, grantRole } from '../migration/src/lib/access/grants.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { createSharePointFake } from './sharepoint-fake.js';

/** 16 Dec 2026, 4:20 PM where the browser is. */
const NOW = new Date(2026, 11, 16, 16, 20);
const TODAY = '2026-12-16';
const of = (id, date, startTime, more = {}) => ({ id, clientId: 'c-kroger', date, startTime, sequence: 1, title: id, status: 'not-started', ...more });

let pages = 0;
async function siteWith() {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?plan-limits=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  await seedPack(ds, samplePack());
  return { fake, ds };
}
const person = (email) => ({ key: email, email, name: email, loginName: `i:0#.f|membership|${email}` });
const accessOf = (email, role, scopeType = 'global', more = {}) => ({
  person: person(email), owner: false, legacy: false, user: { id: email, fullName: email, email, status: 'Active' },
  assignments: [{ id: `${email}|${role}`, userKey: email, role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', ...more }],
});
const SUPER = accessOf('vsatyadev@deloitte.com', 'Super admin');
const ADMIN = accessOf('pulmathur@deloitte.com', 'Admin');
const guarded = (ds, who) => ds.setAccessGuard(writeGuard(who, ds.sharePointListTitles(), { now: () => NOW }));
const plan = async (ds, date, startTime, title = '', sessions = []) => ds.planSession(planSessionFor(ds, await ds.getClient('c-kroger'), { date, startTime, title }, { sessions, now: NOW }));

describe('the limits (lib/admin/plan-limits.js)', () => {
  it('the earliest day is the local calendar day, never the UTC one', () => {
    assert.equal(earliestDate(NOW), TODAY);
    assert.equal(earliestDate(new Date(2026, 11, 17, 0, 30)), '2026-12-17', 'half past midnight is already the next day here');
    assert.equal(earliestDate(new Date(2026, 11, 16, 23, 50)), TODAY);
  });
  it('the latest day is two years ahead (PLAN_AHEAD_YEARS)', () => {
    assert.equal(PLAN_AHEAD_YEARS, 2);
    assert.equal(latestDate(NOW), '2028-12-16');
  });
  it('the earliest start time: none for a later day, the current quarter hour floored on today', () => {
    assert.equal(earliestTime('2026-12-17', NOW), '');
    assert.equal(earliestTime(TODAY, NOW), '16:15', '4:20 PM gives 4:15 PM: a session may start now');
    assert.equal(earliestTime(TODAY, new Date(2026, 11, 16, 9, 0)), '09:00');
    assert.equal(earliestTime(TODAY, new Date(2026, 11, 16, 9, 59), 30), '09:30');
  });
  it('the words', () => {
    assert.equal(PAST_DATE, 'Choose today or a later date.');
    assert.equal(TOO_FAR, 'Choose a date within 2 years.');
    assert.equal(timeFromWords('16:15'), 'Choose a start time from 4:15 PM on, or another date.');
  });
  it('the start time list keeps only times from `notBefore` on, as `after` keeps those after it; the held value keeps its row', () => {
    const list = timeOptions({ notBefore: '16:15' }).map((row) => row.value);
    assert.equal(list[0], '16:15');
    assert.equal(list.at(-1), '23:45');
    assert.deepEqual(timeOptions({ notBefore: '16:15', value: '09:00' }).map((row) => row.value).slice(0, 2), ['09:00', '16:15']);
    assert.equal(timeOptions({ after: '16:15' })[0].value, '16:30', 'after is unchanged');
  });
});

describe('the calendar says why a day cannot be chosen (the shared DatePicker, for every field with min or max)', () => {
  it('a day before the first or after the last says so after its name; a day in range says nothing more', () => {
    assert.equal(offWords('2026-12-15', TODAY, '2028-12-16'), 'not available, before Wednesday, 16 December 2026');
    assert.equal(offWords('2028-12-17', TODAY, '2028-12-16'), 'not available, after Saturday, 16 December 2028');
    assert.equal(offWords(TODAY, TODAY, '2028-12-16'), '');
    assert.equal(offWords('2020-01-01'), '', 'no limits, nothing to say');
  });
});

describe('Add session: no past date, no past time today, two years at most, no clash (gaps 1, 3, 4, 8)', () => {
  const sessions = [of('a', '2026-12-18', '09:00')];
  const check = (form, now = NOW) => planProblems({ title: '', ...form }, { sessions, clientId: 'c-kroger', now });
  it('a day before today is refused; today and later are not', () => {
    assert.deepEqual(check({ date: '2026-12-15', startTime: '17:00' }), { date: PAST_DATE });
    assert.deepEqual(check({ date: '2026-12-01', startTime: '09:00' }), { date: PAST_DATE });
    assert.deepEqual(check({ date: TODAY, startTime: '17:00' }), {});
    assert.deepEqual(check({ date: '2026-12-17', startTime: '09:00' }), {});
  });
  it('more than two years ahead is refused (a typo like 2062)', () => {
    assert.deepEqual(check({ date: '2028-12-16', startTime: '09:00' }), {});
    assert.deepEqual(check({ date: '2028-12-17', startTime: '09:00' }), { date: TOO_FAR });
    assert.deepEqual(check({ date: '2062-12-17', startTime: '09:00' }), { date: TOO_FAR });
  });
  it('today, a start before the current quarter hour is refused; the current quarter hour itself is allowed', () => {
    assert.deepEqual(check({ date: TODAY, startTime: '09:00' }), { startTime: 'Choose a start time from 4:15 PM on, or another date.' });
    assert.deepEqual(check({ date: TODAY, startTime: '16:15' }), {});
    assert.deepEqual(check({ date: '2026-12-17', startTime: '09:00' }), {}, 'another day: any time');
  });
  it('the form is checked again at save: open at 3:50 PM for 4:00 PM, saved at 4:20 PM, refused', () => {
    const form = { date: TODAY, startTime: '16:00' };
    assert.deepEqual(check(form, new Date(2026, 11, 16, 15, 50)), {});
    assert.deepEqual(check(form, NOW), { startTime: 'Choose a start time from 4:15 PM on, or another date.' });
  });
  it('midnight between open and save: yesterday\'s "today" is refused', () => {
    const form = { date: TODAY, startTime: '23:45' };
    assert.deepEqual(check(form, new Date(2026, 11, 16, 23, 40)), {});
    assert.deepEqual(check(form, new Date(2026, 11, 17, 0, 5)), { date: PAST_DATE });
  });
  it('a second session of the client at the same date and time is refused beside the start time (as Edit does); another client\'s is not', () => {
    assert.deepEqual(check({ date: '2026-12-18', startTime: '09:00', title: 'Second' }), { startTime: SAME_TIME });
    assert.deepEqual(planProblems({ date: '2026-12-18', startTime: '09:00', title: '' }, { sessions, clientId: 'c-dominos', now: NOW }), {});
  });
});

describe('Edit session: the limits apply to an upcoming session only when its date or time changes; an ended one keeps its freedom (gap 2)', () => {
  const stale = of('stale', '2026-12-10', '09:00');
  const ended = of('done', '2026-12-10', '09:00', { status: 'completed' });
  const soon = of('soon', '2026-12-20', '09:00');
  const sessions = [stale, ended, soon];
  const check = (session, stage, form) => editProblems({ title: session.title, endTime: '', ...form }, { sessions, session, clientId: 'c-kroger', now: NOW, stage });
  it('an upcoming session moved into the past is refused', () => {
    assert.deepEqual(check(soon, 'Upcoming', { date: '2026-12-15', startTime: '09:00' }), { date: PAST_DATE });
    assert.deepEqual(check(soon, 'Upcoming', { date: TODAY, startTime: '10:00' }), { startTime: 'Choose a start time from 4:15 PM on, or another date.' });
    assert.deepEqual(check(soon, 'Upcoming', { date: '2029-01-01', startTime: '09:00' }), { date: TOO_FAR });
  });
  it('a stale session left on its date may be renamed; moved, it must go to today or later', () => {
    assert.deepEqual(check(stale, 'Not held', { date: '2026-12-10', startTime: '09:00', title: 'Renamed' }), {});
    assert.deepEqual(check(stale, 'Not held', { date: '2026-12-10', startTime: '10:00' }), { date: PAST_DATE });
    assert.deepEqual(check(stale, 'Not held', { date: '2026-12-21', startTime: '10:00' }), {});
  });
  it('an ended session may still be corrected to an earlier date (it is in the past by nature)', () => {
    assert.deepEqual(check(ended, 'Ended', { date: '2026-12-09', startTime: '09:00' }), {});
    assert.deepEqual(check(ended, 'Ended', { date: '2026-12-10', startTime: '08:00' }), {});
  });
});

describe('"Not held": planned on an earlier day, never run (display only; gap 5)', () => {
  const CLOCK = { now: Date.parse(`${TODAY}T12:00:00`), today: TODAY };
  it('sessionStatus says not-held for a session dated before today that is not ended, live or in progress', () => {
    assert.equal(sessionStatus(of('x', '2026-12-10', '09:00'), CLOCK), 'not-held');
    assert.equal(sessionStatus(of('x', TODAY, '09:00'), CLOCK), 'upcoming', 'today\'s, even past its time, is still upcoming');
    assert.equal(sessionStatus(of('x', '2026-12-10', '09:00', { status: 'completed' }), CLOCK), 'ended');
    // (Prompt 71, the owner, 17 Dec 2026: a session started on an earlier day and never ended is Left open, never Not held; and today has no
    // default, so a screen cannot leave it out and fall back on a wrong word: scripts/test-session-status.js holds every call to it.)
    assert.equal(sessionStatus(of('x', '2026-12-10', '09:00', { status: 'in-progress' }), CLOCK), 'left-open');
    assert.equal(sessionStatus(of('x', TODAY, '09:00', { status: 'in-progress' }), CLOCK), 'in-progress');
    // (Prompt 72: the rule takes the clock, { now, today }; a live session says so on its own row.)
    assert.equal(sessionStatus(of('x', '2026-12-10', '09:00', { isLive: true, liveUntil: new Date(CLOCK.now + 3600_000).toISOString() }), CLOCK), 'live');
    assert.equal(sessionStatus.length, 2, 'the clock is required');
    assert.equal(statusWords('not-held'), 'Not held');
  });
  it('the client\'s Sessions list: Not held sorts with Ended, never above Upcoming, and keeps Edit', () => {
    const list = [of('stale', '2026-12-10', '09:00'), of('soon', '2026-12-20', '09:00'), of('done', '2026-12-12', '09:00', { status: 'completed' })];
    const rows = sessionRows(list, { clientId: 'c-kroger', settings: null, today: TODAY });
    assert.deepEqual(rows.map((row) => [row.session.id, row.stage]), [['soon', 'Upcoming'], ['done', 'Ended'], ['stale', 'Not held']]);
    assert.equal(stageOf(list[0], null, TODAY), 'Not held');
  });
  it('Today\'s schedule of an earlier day: the Not held pill, in the Ended group, never counted as upcoming', () => {
    const sessions = [of('stale', '2026-12-10', '09:00'), of('done', '2026-12-10', '11:00', { status: 'completed' })];
    const view = daySchedule({ sessions, nameOf: () => 'Kroger', day: '2026-12-10', today: TODAY, liveId: null, clientId: '', mayRun: () => true });
    assert.deepEqual(view.groups.map((group) => [group.id, group.items.map((item) => [item.session.id, item.stage])]), [['ended', [['stale', 'not-held'], ['done', 'ended']]]]);
    assert.equal(view.counts.upcoming, 0);
    assert.equal(view.counts.ended, 2);
  });
});

describe('Go live on a session planned for another day asks first (gap 6)', () => {
  const later = of('later', '2026-12-20', '09:00', { title: 'Workshop', period: 'FY27-Q3' });
  const base = { sessions: [later], today: TODAY, fiscalStartMonth: 6, mayPlan: true };
  it('nothing to ask when the session is today\'s', () => {
    assert.equal(otherDayDialog({ ...base, session: { ...later, date: TODAY } }), null);
  });
  it('the dialog: its words and both choices, the date move first', () => {
    const dialog = otherDayDialog({ ...base, session: later });
    assert.equal(dialog.lead, 'This session is planned for 20 Dec 2026. Go live now?');
    assert.equal(dialog.confirm, 'Go live and set its date to today');
    assert.equal(dialog.keep, 'Go live, keep the planned date');
    assert.equal(dialog.move, true);
  });
  it('the period moving at a fiscal boundary is said', () => {
    const march = of('march', '2027-03-01', '09:00', { period: 'FY27-Q4' });
    const dialog = otherDayDialog({ ...base, sessions: [march], session: march });
    assert.ok(dialog.points.includes('Results for this session will count in FY27-Q3 instead of FY27-Q4.'), dialog.points.join(' | '));
  });
  it('a client with another session today at that time, or with another session today when this one has no title: the date stays', () => {
    const clash = otherDayDialog({ ...base, sessions: [later, of('here', TODAY, '09:00')], session: later });
    assert.equal(clash.move, false);
    assert.equal(clash.confirm, 'Go live, keep the planned date');
    assert.ok(clash.points.includes(`Its date cannot be set to today: ${SAME_TIME}`), clash.points.join(' | '));
    const untitled = { ...later, title: '' };
    const needsTitle = otherDayDialog({ ...base, sessions: [untitled, of('here', TODAY, '14:00')], session: untitled });
    assert.equal(needsTitle.move, false);
  });
  it('someone who may not plan sessions (no clients.manage) is offered only to keep the date', () => {
    const dialog = otherDayDialog({ ...base, session: later, mayPlan: false });
    assert.equal(dialog.move, false);
    assert.ok(dialog.points.includes('Only someone who plans sessions can change its date.'));
  });
  it('setting the date to today writes the date and its period, renumbers both days, and needs clients.manage as Edit does', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const made = await plan(ds, '2027-03-01', '09:00', 'Workshop');
    const { session } = await saveSessionEdit(ds, { session: made, stage: 'Upcoming', form: { date: TODAY, startTime: '09:00', endTime: '', title: 'Workshop' }, sessions: [made], fiscalStartMonth: 6 });
    assert.equal(session.date, TODAY);
    const row = fake.lists.get('sessions').find((each) => each.AppId === made.id);
    assert.equal(row.Period, 'FY27-Q3');
    assert.equal(String(row.SessionDate).slice(0, 10), TODAY);
  });
});

describe('the backstop: the admin page\'s write guard refuses the same dates on every write of a plan (lib/access/guard.js)', () => {
  it('the participant page carries none of it: the data layer\'s planning part names no date limit and no race words', async () => {
    const source = await readFile(path.join(import.meta.dirname, '..', 'migration', 'src', 'lib', 'data', 'planning.js'), 'utf8');
    assert.doesNotMatch(source, /Choose today|within \d+ years|date-in-past|just added|session-time-taken/);
  });
  it('without a guard (a page that installs none) the data layer writes what it is given, as before', async () => {
    const { ds } = await siteWith();
    assert.equal((await plan(ds, '2026-12-15', '09:00')).date, '2026-12-15');
  });
  it('planSession refuses a day before today and one more than two years ahead, in the form\'s words', async () => {
    const { ds } = await siteWith();
    guarded(ds, SUPER);
    await assert.rejects(plan(ds, '2026-12-15', '09:00'), (error) => error.code === 'date-in-past' && error.message === PAST_DATE);
    await assert.rejects(plan(ds, '2028-12-17', '09:00'), (error) => error.code === 'date-in-past' && error.message === TOO_FAR);
    assert.equal((await plan(ds, TODAY, '17:00')).date, TODAY);
  });
  it('updateSessionPlan refuses a not-ended session moved into the past; an ended one may be; an unchanged past date with a new title saves', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, SUPER);
    const soon = await plan(ds, '2026-12-20', '09:00', 'Soon');
    await assert.rejects(ds.updateSessionPlan(soon.id, { date: '2026-12-15' }), (error) => error.code === 'date-in-past' && error.message === PAST_DATE);
    fake.add('sessions', { AppId: 'kroger-old', Title: 'Old', ClientId: 'c-kroger', SessionDate: '2026-12-01T00:00:00Z', StartTime: '09:00', Status: 'not-started', SectionIds: '[]', ParticipationMode: 'staff', ActivityFlow: 'sequential' });
    assert.equal((await ds.updateSessionPlan('kroger-old', { title: 'Renamed' })).title, 'Renamed');
    await assert.rejects(ds.updateSessionPlan('kroger-old', { startTime: '10:00' }), (error) => error.code === 'date-in-past');
    fake.add('sessions', { AppId: 'kroger-done', Title: 'Done', ClientId: 'c-kroger', SessionDate: '2026-12-02T00:00:00Z', StartTime: '09:00', Status: 'completed', SectionIds: '[]', ParticipationMode: 'staff', ActivityFlow: 'sequential' });
    assert.equal((await ds.updateSessionPlan('kroger-done', { date: '2026-11-30' })).date, '2026-11-30');
  });
  it('two people adding at the same date and time: the second is told by the guard, not given a -2 twin (no read: it knew the id only from its own try)', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, SUPER);
    await plan(ds, '2026-12-20', '09:30', 'First');
    await assert.rejects(plan(ds, '2026-12-20', '09:30', 'Second'), (error) => error.code === 'session-time-taken' && error.message === TIME_TAKEN);
    assert.equal(TIME_TAKEN, 'Another session was just added at that time. Choose another start time.');
    assert.equal(fake.lists.get('sessions').filter((row) => String(row.AppId).startsWith('kroger-2026-12-20-0930')).length, 1);
  });
});

describe('the backstop on the local server (server/, the development stand-in)', () => {
  let server;
  let dataDir;
  const realFetch = globalThis.fetch;
  after(async () => {
    server?.kill();
    globalThis.fetch = realFetch;
    if (dataDir) await rm(dataDir, { recursive: true, force: true });
  });
  it('a past date and the same time twice are refused there too, in the same words', async () => {
    globalThis.fetch = realFetch;
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'pms-plan-limits-'));
    await cp(path.join(import.meta.dirname, '..', 'server', 'data'), dataDir, { recursive: true });
    const port = await freePort();
    server = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'server', 'index.js')], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((resolve, reject) => {
      server.once('exit', (code) => reject(new Error(`server exited early (code ${code})`)));
      server.stdout.on('data', (chunk) => String(chunk).includes('running') && resolve());
    });
    const ds = await import(`../migration/src/lib/data/dataService.js?plan-limits-local=${pages += 1}`);
    ds.configure({ baseUrl: `http://localhost:${port}/api` });
    guarded(ds, SUPER);
    await assert.rejects(plan(ds, '2026-12-15', '09:00'), (error) => error.code === 'date-in-past' && error.message === PAST_DATE);
    await plan(ds, '2026-12-21', '10:45', 'First');
    await assert.rejects(plan(ds, '2026-12-21', '10:45', 'Second'), (error) => error.code === 'session-time-taken' && error.message === TIME_TAKEN);
  });
});

describe('Give access: an end date in the past is refused (gap 9)', () => {
  const wanted = { userKey: 'raedla@deloitte.com', role: 'Producer', scopeType: 'client', clientId: 'c-kroger' };
  const WORDS = 'An end date in the past would end the access at once. Choose today or later.';
  // (9:00 AM here is the same UTC day in every zone, so today's end date is current by can.js's reckoning too.)
  const MORNING = new Date(2026, 11, 16, 9, 0);
  it('the form and the write: yesterday refused, today and later given, none given', () => {
    assert.equal(grantProblem(SUPER, { ...wanted, validUntil: '2026-12-15' }, { now: MORNING }), WORDS);
    assert.equal(grantProblem(SUPER, { ...wanted, validUntil: TODAY }, { now: MORNING }), null);
    assert.equal(grantProblem(SUPER, { ...wanted, validUntil: '2027-01-31' }, { now: MORNING }), null);
    assert.equal(grantProblem(SUPER, wanted, { now: MORNING }), null);
  });
  it('a period\'s first and last day may be past, as before', () => {
    const period = { userKey: 'raedla@deloitte.com', role: 'Leadership', scopeType: 'period', periodFrom: '2026-06-01', periodTo: '2026-08-31' };
    assert.equal(grantProblem(SUPER, period, { now: MORNING }), null);
  });
  it('grantRole refuses it too, and writes nothing', async () => {
    const { fake, ds } = await siteWith();
    fake.reset();
    await assert.rejects(grantRole(ds, SUPER, { ...wanted, validUntil: '2026-12-15' }, { now: MORNING }), (error) => error.message === WORDS);
    assert.equal(fake.writes().length, 0);
  });
});
