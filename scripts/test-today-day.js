// Prompt 52, Phase 2: Today as the v2 design draws it (pages 3 to 10): a day at a time, its schedule, the selected session's phase and the
// settings' lock. The rules are lib/admin/today-day.js (plain JS, no DOM). Run: node --test scripts/test-today-day.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKind, daySchedule, firstOfDay, landing, longDay, navDay, openingPick, pageLines, passedWords, readinessChip, readyWords, scheduleLine, scheduledWords,
  selectedPhase, settingsState, shiftDay, startWords, timeRange, toLine, zoneShort,
} from '../migration/src/lib/admin/today-day.js';

const s = (id, clientId, date, startTime, extra = {}) => ({ id, clientId, date, startTime, status: 'planned', ...extra });
const names = { k: 'Kroger', d: "Domino's" };
const nameOf = (id) => names[id] ?? id;

describe('the day navigator (design pages 3, 8, 10)', () => {
  it('moves a day at a time, across months and years', () => {
    assert.equal(shiftDay('2026-12-08', 1), '2026-12-09');
    assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
    assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  });

  it('names the day as the button and the title do', () => {
    assert.equal(navDay('2026-12-08'), 'Tue, 8 December 2026');
    assert.equal(longDay('2026-12-09'), 'Wednesday, 9 December');
  });

  it('says whether a day is today, past or future', () => {
    assert.equal(dayKind('2026-12-08', '2026-12-08'), 'today');
    assert.equal(dayKind('2026-12-07', '2026-12-08'), 'past');
    assert.equal(dayKind('2026-12-09', '2026-12-08'), 'future');
  });

  it('gives the page its title and line for each kind of day', () => {
    assert.deepEqual(pageLines('2026-12-08', '2026-12-08'), { title: 'Today', line: 'View the day’s sessions and prepare each one to go live.' });
    assert.deepEqual(pageLines('2026-12-09', '2026-12-08'), { title: 'Wednesday, 9 December', line: 'View and prepare the sessions scheduled for this date.' });
    assert.deepEqual(pageLines('2026-12-07', '2026-12-08'), { title: 'Monday, 7 December', line: 'Review sessions from this date.' });
  });
});

describe('a session\'s time (End time arrives with schema 10)', () => {
  it('is a range when the session has an end, else its start alone', () => {
    assert.equal(timeRange({ startTime: '09:30', endTime: '10:00' }), '9:30–10:00 AM');
    assert.equal(timeRange({ startTime: '11:30', endTime: '13:00' }), '11:30 AM–1:00 PM');
    assert.equal(timeRange({ startTime: '09:30' }), '9:30 AM');
    assert.equal(timeRange({}), '');
    assert.equal(toLine({ startTime: '09:30', endTime: '10:00' }), 'to 10:00 AM');
    assert.equal(toLine({ startTime: '09:30' }), '');
  });
});

describe('the day schedule (design pages 3 and 8 to 10)', () => {
  const sessions = [
    s('d-2', 'd', '2026-12-08', '10:30'), s('k-1', 'k', '2026-12-08', '10:30', { sequence: 2 }), s('d-1', 'd', '2026-12-08', '09:30'),
    s('k-0', 'k', '2026-12-08', '08:00', { status: 'completed' }), s('k-9', 'k', '2026-12-09', '08:00'), s('x-1', 'x', '2026-12-08', '07:00'),
  ];
  const mayRun = (target) => target.clientId !== 'x';

  it('today: Live now, then Upcoming by time; the ended ones go to Previous sessions; counts for the strip', () => {
    const day = daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: 'd-1', clientId: '', mayRun });
    assert.deepEqual(day.groups.map((group) => [group.label, group.items.map((item) => item.session.id)]), [['Live now', ['d-1']], ['Upcoming', ['d-2', 'k-1']]]);
    assert.deepEqual(day.previous.map((item) => item.session.id), ['k-0']);
    assert.deepEqual(day.counts, { total: 4, live: 1, upcoming: 2, ended: 1 });
    assert.equal(day.groups[0].items[0].clientName, "Domino's");
    assert.equal(day.groups[0].items[0].stage, 'live');
  });

  it('keeps to one client when filtered, and leaves out what the person may not run', () => {
    const day = daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: null, clientId: 'k', mayRun });
    assert.deepEqual(day.groups.flatMap((group) => group.items.map((item) => item.session.id)), ['k-1']);
    assert.equal(day.counts.total, 2);
    assert.ok(!JSON.stringify(daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: null, clientId: '', mayRun })).includes('x-1'));
  });

  // (Prompt 47 pinned it, and Phase 8 found the schedule had lost it: an archived client is not chosen on Today. Its sessions leave the schedule,
  // unless one is live, which an archived client cannot be unless someone else made it so.)
  it("leaves out an archived client's sessions, unless one is live", () => {
    const archived = (id) => id === 'd';
    const day = daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: null, clientId: '', mayRun, archived });
    assert.deepEqual(day.groups.flatMap((group) => group.items.map((item) => item.session.id)), ['k-1']);
    const live = daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: 'd-1', clientId: '', mayRun, archived });
    assert.deepEqual(live.groups.flatMap((group) => group.items.map((item) => item.session.id)), ['d-1', 'k-1']);
  });

  it('a past day lists its sessions under Ended (none under Previous); a future day under Upcoming', () => {
    const past = daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-10', liveId: null, clientId: '', mayRun });
    assert.deepEqual(past.groups.map((group) => group.label), ['Ended']);
    assert.equal(past.previous.length, 0);
    const future = daySchedule({ sessions, nameOf, day: '2026-12-09', today: '2026-12-08', liveId: null, clientId: '', mayRun });
    assert.deepEqual(future.groups.map((group) => [group.label, group.items.length]), [['Upcoming', 1]]);
  });

  it('the schedule\'s line says how the day stands', () => {
    assert.equal(scheduleLine('today', { total: 4, live: 1, upcoming: 2, ended: 1 }), 'Live and upcoming sessions');
    assert.equal(scheduleLine('future', { total: 6, live: 0, upcoming: 6, ended: 0 }), 'All sessions on this date are upcoming.');
    assert.equal(scheduleLine('past', { total: 6, live: 0, upcoming: 0, ended: 6 }), 'All sessions on this date have ended.');
    assert.equal(scheduleLine('today', { total: 0, live: 0, upcoming: 0, ended: 0 }), 'No sessions on this date.');
  });

  it('moving to a day selects its live session, else its first upcoming, else its first', () => {
    const day = daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: null, clientId: '', mayRun });
    assert.equal(firstOfDay(day)?.id, 'd-1');
    assert.equal(firstOfDay(daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-08', liveId: 'k-1', clientId: '', mayRun }))?.id, 'k-1');
    assert.equal(firstOfDay(daySchedule({ sessions, nameOf, day: '2026-12-08', today: '2026-12-10', liveId: null, clientId: '', mayRun }))?.id, 'k-0');
    assert.equal(firstOfDay(daySchedule({ sessions, nameOf, day: '2026-12-20', today: '2026-12-08', liveId: null, clientId: '', mayRun })), null);
  });
});

describe('the page opens on today (Prompt 47\'s default pick, kept inside the day)', () => {
  const sessions = [s('a', 'k', '2026-12-08', '09:00'), s('b', 'k', '2026-12-12', '09:00')];
  const mayRun = () => true;
  const none = { clientId: '', sessionId: '' };
  it('keeps the pick when it is today\'s; else selects today\'s first', () => {
    assert.deepEqual(openingPick({ sessions, nameOf, today: '2026-12-08', liveId: null, mayRun, pick: { clientId: 'k', sessionId: 'a' } }), { day: '2026-12-08', pick: { clientId: 'k', sessionId: 'a' } });
    assert.deepEqual(openingPick({ sessions, nameOf, today: '2026-12-08', liveId: null, mayRun, pick: { clientId: 'k', sessionId: 'b' } }), { day: '2026-12-08', pick: { clientId: 'k', sessionId: 'a' } });
  });

  // (Prompt 55, the owner on 10 Dec 2026: Today always opens on today's date. This case pinned the old rule, "a day with nothing keeps the pick
  // and shows its day", which opened on the remembered session's day: "Wednesday, 2 December" for an old Kroger session on 10 December.)
  it('a day with nothing opens on today with nothing selected', () => {
    assert.deepEqual(openingPick({ sessions, nameOf, today: '2026-12-10', liveId: null, mayRun, pick: { clientId: 'k', sessionId: 'b' } }), { day: '2026-12-10', pick: none });
    assert.deepEqual(openingPick({ sessions, nameOf, today: '2026-12-10', liveId: null, mayRun, pick: { clientId: 'k', sessionId: 'a' } }), { day: '2026-12-10', pick: none });
    assert.deepEqual(openingPick({ sessions, nameOf, today: '2026-12-20', liveId: null, mayRun, pick: none }), { day: '2026-12-20', pick: none });
  });

  it('an address that names a session (or a client) still opens on that session\'s day', () => {
    const where = { sessions, nameOf, today: '2026-12-10', liveId: null, mayRun, shown: '2026-12-10', keep: false };
    assert.deepEqual(landing({ ...where, linked: true, pick: { clientId: 'k', sessionId: 'a' } }), { day: '2026-12-08', pick: { clientId: 'k', sessionId: 'a' } });
    assert.deepEqual(landing({ ...where, linked: true, pick: { clientId: 'k', sessionId: 'b' } }), { day: '2026-12-12', pick: { clientId: 'k', sessionId: 'b' } });
    assert.deepEqual(landing({ ...where, linked: false, pick: { clientId: 'k', sessionId: 'b' } }), { day: '2026-12-10', pick: none }, 'a remembered pick is not a link');
  });

  it('a re-check keeps the day the person chose: nothing selected on an empty day, else that day\'s first', () => {
    const where = { sessions, nameOf, today: '2026-12-10', liveId: null, mayRun, keep: true, linked: false, pick: none };
    assert.deepEqual(landing({ ...where, shown: '2026-12-15' }), { day: '2026-12-15', pick: none });
    assert.deepEqual(landing({ ...where, shown: '2026-12-12' }), { day: '2026-12-12', pick: { clientId: 'k', sessionId: 'b' } });
    assert.deepEqual(landing({ ...where, shown: '2026-12-10' }), { day: '2026-12-10', pick: none }, 'on today: the opening rule');
  });
});

describe('the selected session (design pages 3 to 5, 8 and 10)', () => {
  it('is live, to prepare (today, not started), upcoming on a later day, ended, or missed (a past day, never run)', () => {
    assert.equal(selectedPhase({ session: s('a', 'k', '2026-12-08', '09:00'), liveId: 'a', today: '2026-12-08' }), 'live');
    assert.equal(selectedPhase({ session: s('a', 'k', '2026-12-08', '09:00'), liveId: null, today: '2026-12-08' }), 'prepare');
    assert.equal(selectedPhase({ session: s('a', 'k', '2026-12-09', '09:00'), liveId: null, today: '2026-12-08' }), 'future');
    assert.equal(selectedPhase({ session: s('a', 'k', '2026-12-08', '09:00', { status: 'completed' }), liveId: null, today: '2026-12-08' }), 'ended');
    assert.equal(selectedPhase({ session: s('a', 'k', '2026-12-07', '09:00'), liveId: null, today: '2026-12-08' }), 'missed');
    assert.equal(selectedPhase({ session: null, liveId: null, today: '2026-12-08' }), '');
  });

  it('only the selected row shows readiness (owner, 9 Dec 2026): Blocked, Warning or Ready', () => {
    assert.deepEqual(readinessChip({ inputsBusy: false, blockers: 1, warnings: 2 }), { kind: 'blocked', word: 'Blocked' });
    assert.deepEqual(readinessChip({ inputsBusy: false, blockers: 0, warnings: 1 }), { kind: 'warning', word: 'Warning' });
    assert.deepEqual(readinessChip({ inputsBusy: false, blockers: 0, warnings: 0 }), { kind: 'ready', word: 'Ready' });
    assert.equal(readinessChip({ inputsBusy: true, blockers: 0, warnings: 0 }), null);
  });
});

describe('Session settings lock while the session is live (owner, 9 Dec 2026, reversing D1; design pages 3, 4, 8, 10)', () => {
  it('can be changed only for today\'s session before it goes live, by a person who may run it', () => {
    assert.deepEqual(settingsState('prepare', true), { editable: true, line: 'Changes save automatically. Settings lock when this session goes live.' });
    assert.deepEqual(settingsState('live', true), { editable: false, line: 'Settings are locked while this session is live.' });
    assert.deepEqual(settingsState('future', true), { editable: false, line: 'Review the settings for this upcoming session.' });
    assert.deepEqual(settingsState('ended', true), { editable: false, line: 'Settings used for this session.' });
    assert.deepEqual(settingsState('missed', true), { editable: false, line: 'Settings used for this session.' });
    assert.equal(settingsState('prepare', false).editable, false, 'without events.run they are read, not changed');
  });
});

describe('the selected session\'s panel words (design pages 3 to 5, 8, 10)', () => {
  it('readiness: blocked, ready with a warning, ready; and how many checks passed', () => {
    assert.deepEqual(readyWords({ inputsBusy: false, blockers: 2, warnings: 0 }), { title: 'Launch blocked', detail: 'Resolve both blocking issues, then check again to enable Go live.', tone: 'blocker' });
    assert.deepEqual(readyWords({ inputsBusy: false, blockers: 1, warnings: 1 }), { title: 'Launch blocked', detail: 'Resolve the blocking issue, then check again to enable Go live.', tone: 'blocker' });
    assert.deepEqual(readyWords({ inputsBusy: false, blockers: 3, warnings: 0 }).detail, 'Resolve the 3 blocking issues, then check again to enable Go live.');
    assert.deepEqual(readyWords({ inputsBusy: false, blockers: 0, warnings: 1 }), { title: 'Ready with a warning', detail: 'No blockers. You can go live without resolving the warning.', tone: 'warning' });
    assert.deepEqual(readyWords({ inputsBusy: false, blockers: 0, warnings: 2 }).title, 'Ready with 2 warnings');
    assert.deepEqual(readyWords({ inputsBusy: false, blockers: 0, warnings: 0 }), { title: 'Ready to go live', detail: 'Every check passed.', tone: 'pass' });
    assert.equal(readyWords({ inputsBusy: true, blockers: 0, warnings: 0 }).tone, 'busy');
    assert.equal(passedWords(5, 6), '5 of 6 passed');
  });

  it('the scheduled start, and an ended or missed session\'s line', () => {
    const session = { date: '2026-12-09', startTime: '09:30', endTime: '10:00' };
    assert.equal(startWords(session, 'CT'), 'Wednesday, 9 December at 9:30 AM CT');
    assert.equal(startWords({ date: '2026-12-09' }, ''), 'Wednesday, 9 December');
    assert.equal(scheduledWords({ ...session, date: '2026-12-07' }, 'CT'), 'Scheduled for Monday, 7 December, 9:30–10:00 AM CT.');
    assert.equal(scheduledWords({ date: '2026-12-07' }, ''), 'Scheduled for Monday, 7 December.');
  });

  it('an empty day other than today has its own line (design page 9)', () => {
    assert.equal(pageLines('2026-12-10', '2026-12-08', 0).line, 'View the schedule for the selected date.');
    assert.equal(pageLines('2026-12-08', '2026-12-08', 0).line, 'View the day’s sessions and prepare each one to go live.');
  });

  it('the zone\'s short name only when it is letters (CT, IST); a GMT offset is left out', () => {
    assert.equal(zoneShort(new Date('2026-12-08T12:00:00Z'), 'America/Chicago'), 'CST');
    assert.equal(zoneShort(new Date('2026-12-08T12:00:00Z'), 'Asia/Kolkata'), '');
  });
});
