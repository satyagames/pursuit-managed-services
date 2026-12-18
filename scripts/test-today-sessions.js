// Prompt 47: Today picks a client and a session (lib/admin/today-sessions.js), per the design's pages 1 and 2. The client list in three groups (Live
// now, Upcoming, Other clients), the session list (Live first, then upcoming by date and time), "Session name | Date & Time", the status words
// (Upcoming, Live | N participants, In progress, Ended), the default selection, the per-user memory, the empty states, old links and the
// listbox's keys. Plain JS, no DOM.
import { liveAt } from './live-fixture.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_SESSIONS, clientGroups, clientSessionDefault, defaultPick, linkPick, listboxMove, recallPick, rememberPick, sessionName, sessionOptionLabel, sessionOptions,
  sessionStatus, statusOf, statusWords, timeWords, todayHash, todayParams, typeAheadIndex, whenWords,
} from '../migration/src/lib/admin/today-sessions.js';

const NB = ' ';
const TODAY = '2026-12-07';
const clients = [
  { id: 'c-kroger', name: 'Kroger' },
  { id: 'c-dominos', name: "Domino's" },
  { id: 'c-acme', name: 'Acme' },
  { id: 'c-zeta', name: 'Zeta' },
  { id: 'c-old', name: 'Old Co', status: 'archived' },
];
const sessions = [
  { id: 'k-live', clientId: 'c-kroger', date: '2026-12-07', startTime: '11:00', title: 'Kickoff', status: 'in-progress' },
  { id: 'k-next', clientId: 'c-kroger', date: '2026-12-12', startTime: '09:30', title: '', status: 'not-started' },
  { id: 'k-ended', clientId: 'c-kroger', date: '2026-10-19', startTime: '', title: '', status: 'completed' },
  { id: 'd-soon', clientId: 'c-dominos', date: '2026-12-09', startTime: '14:30', title: 'Workshop', status: 'not-started' },
  { id: 'd-later', clientId: 'c-dominos', date: '2026-12-20', startTime: '10:00', title: 'Wrap-up', status: 'not-started' },
  { id: 'd-stale', clientId: 'c-dominos', date: '2026-11-01', startTime: '10:00', title: 'Missed', status: 'not-started' },
  { id: 'a-prog', clientId: 'c-acme', date: '2026-11-30', startTime: '', title: '', status: 'in-progress' },
  { id: 'o-next', clientId: 'c-old', date: '2026-12-08', startTime: '', title: '', status: 'not-started' },
];
const everyone = () => true;
// (Prompt 72: the live session is the one whose own row says so; the rules were handed its id, `liveId`, until then.)
const base = { clients, sessions: liveAt(sessions, 'k-live'), today: TODAY, mayRun: everyone };

describe('Today: the words of a session (Prompt 47)', () => {
  it('a time as the design writes it, 12-hour with AM or PM; nothing for no time', () => {
    assert.equal(timeWords('11:00'), '11:00 AM');
    assert.equal(timeWords('14:30'), '2:30 PM');
    assert.equal(timeWords('00:05'), '12:05 AM');
    assert.equal(timeWords('12:00'), '12:00 PM');
    assert.equal(timeWords(''), '');
    assert.equal(timeWords(undefined), '');
    assert.equal(timeWords('soon'), '');
  });

  it('"Date & Time" with non-breaking spaces inside the date and the time (nb, Prompt 46); the day alone without a time', () => {
    assert.equal(whenWords(sessions[0]), `7${NB}Dec${NB}2026, 11:00${NB}AM`);
    assert.equal(whenWords(sessions[2]), `19${NB}Oct${NB}2026`);
    assert.equal(whenWords({ id: 'x' }), '');
  });

  it('the name is the Title, else "<Client> session" (a title equal to the id is none)', () => {
    assert.equal(sessionName(sessions[0], 'Kroger'), 'Kickoff');
    assert.equal(sessionName(sessions[1], 'Kroger'), 'Kroger session');
    assert.equal(sessionName({ id: 'k-x', title: 'k-x' }, 'Kroger'), 'Kroger session');
  });

  it('the option reads "Session name | Date & Time"', () => {
    assert.equal(sessionOptionLabel(sessions[0], 'Kroger'), `Kickoff | 7${NB}Dec${NB}2026, 11:00${NB}AM`);
    assert.equal(sessionOptionLabel({ id: 'u', title: 'Undated' }, 'Kroger'), 'Undated');
  });

  it('the status: Live (the live session, whatever its stored status), Upcoming, In progress, Ended (ended wins over live)', () => {
    // (Prompt 72: the rule takes the clock; live is the session's own row. statusOf is the same rule by this device's clock.)
    const clock = { now: Date.parse('2026-12-07T12:00:00'), today: undefined };
    const live = { isLive: true, liveUntil: new Date('2026-12-07T23:59:59.999').toISOString() };
    assert.equal(sessionStatus({ ...sessions[0], ...live }, clock), 'live');
    assert.equal(sessionStatus({ ...sessions[1], ...live }, clock), 'live');
    assert.equal(sessionStatus(sessions[1], clock), 'upcoming');
    assert.equal(sessionStatus(sessions[6], clock), 'in-progress');
    assert.equal(sessionStatus({ ...sessions[2], ...live }, clock), 'ended');
    assert.equal(sessionStatus(sessions[0], clock), 'in-progress');
    assert.equal(sessionStatus(null, clock), '');
    assert.equal(statusOf(base.sessions[0], TODAY), 'live');
    assert.equal(statusOf(base.sessions[1], TODAY), 'upcoming');
    assert.equal(statusOf(liveAt(sessions, 'k-ended')[2], TODAY), 'ended');
  });

  it('the status words, as the pills say them', () => {
    assert.equal(statusWords('upcoming'), 'Upcoming');
    assert.equal(statusWords('live', 20), 'Live | 20 participants');
    assert.equal(statusWords('live', 1), 'Live | 1 participant');
    assert.equal(statusWords('live', 0), 'Live | 0 participants');
    assert.equal(statusWords('in-progress'), 'In progress');
    assert.equal(statusWords('ended'), 'Ended');
    assert.equal(statusWords(''), '');
  });
});

describe('Today: the client list (Prompt 47)', () => {
  it('Live now, Upcoming (soonest first), Other clients (by name); archived clients left out; a chip "Live" or "Next: 12 Dec"', () => {
    const groups = clientGroups(base);
    assert.deepEqual(groups.map((group) => group.label), ['Live now', 'Upcoming', 'Other clients']);
    assert.deepEqual(groups[0].clients, [{ id: 'c-kroger', name: 'Kroger', chip: 'Live' }]);
    assert.deepEqual(groups[1].clients, [{ id: 'c-dominos', name: "Domino's", chip: `Next: 9${NB}Dec` }]);
    assert.deepEqual(groups[2].clients.map((entry) => [entry.name, entry.chip]), [['Acme', ''], ['Zeta', '']]);
  });

  it('a client with an upcoming session but none live is in Upcoming with its soonest date; a group with no entries is not drawn', () => {
    const groups = clientGroups({ ...base, sessions });
    assert.deepEqual(groups.map((group) => group.label), ['Upcoming', 'Other clients']);
    assert.deepEqual(groups[0].clients.map((entry) => [entry.id, entry.chip]), [['c-dominos', `Next: 9${NB}Dec`], ['c-kroger', `Next: 12${NB}Dec`]]);
  });

  it('a past session never started is not upcoming', () => {
    const groups = clientGroups({ ...base, sessions: sessions.filter((session) => session.id === 'd-stale') });
    assert.deepEqual(groups.map((group) => group.label), ['Other clients']);
  });

  it('the picked client stays offered even when it is archived', () => {
    const names = clientGroups({ ...base, keepClientId: 'c-old' }).flatMap((group) => group.clients.map((entry) => entry.id));
    assert.ok(names.includes('c-old'));
  });

  it('only the clients the person may run: a client-scoped Producer one client, a session-scoped one the client of that session only', () => {
    const krogerOnly = (target) => target.clientId === 'c-kroger';
    assert.deepEqual(clientGroups({ ...base, mayRun: krogerOnly }).flatMap((group) => group.clients.map((entry) => entry.id)), ['c-kroger']);
    // (A session's grant covers a target naming that session, not its whole client: can.js covers().)
    const oneSession = (target) => target.sessionId === 'd-soon';
    const groups = clientGroups({ ...base, mayRun: oneSession });
    assert.deepEqual(groups.map((group) => group.label), ['Upcoming']);
    assert.deepEqual(groups[0].clients.map((entry) => entry.id), ['c-dominos']);
    assert.deepEqual(clientGroups({ ...base, mayRun: () => false }), []);
  });
});

describe('Today: the session list (Prompt 47)', () => {
  it('the client\'s live and upcoming sessions, Live first then by date and time; ended, in progress and past ones left out', () => {
    const kroger = sessionOptions({ ...base, clientId: 'c-kroger', counts: { 'k-live': 20 } });
    assert.deepEqual(kroger.map((option) => [option.id, option.kind, option.chip]), [['k-live', 'live', 'Live | 20 participants'], ['k-next', 'upcoming', 'Upcoming']]);
    assert.equal(kroger[1].label, `Kroger session | 12${NB}Dec${NB}2026, 9:30${NB}AM`);
    const dominos = sessionOptions({ ...base, clientId: 'c-dominos' });
    assert.deepEqual(dominos.map((option) => option.id), ['d-soon', 'd-later']);
  });

  it('a session chosen in Previous sessions (in progress or ended) joins the list with its own status', () => {
    const list = sessionOptions({ ...base, clientId: 'c-kroger', selectedId: 'k-ended' });
    assert.deepEqual(list.map((option) => [option.id, option.chip]), [['k-live', 'Live | 0 participants'], ['k-next', 'Upcoming'], ['k-ended', 'Ended']]);
    // (Prompt 71, the owner, 17 Dec 2026: 'a-prog' was started on 30 Nov and never ended; seen on 7 Dec it is Left open, no longer In progress.)
    assert.deepEqual(sessionOptions({ ...base, clientId: 'c-acme', selectedId: 'a-prog' }).map((option) => option.chip), ['Left open']);
    assert.deepEqual(sessionOptions({ ...base, today: '2026-11-30', clientId: 'c-acme', selectedId: 'a-prog' }).map((option) => option.chip), ['In progress'], 'on its own day');
  });

  it('only the sessions the person may run', () => {
    const list = sessionOptions({ ...base, clientId: 'c-dominos', mayRun: (target) => target.sessionId === 'd-later' });
    assert.deepEqual(list.map((option) => option.id), ['d-later']);
  });

  it('empty: no options, and the placeholder and the one row say so', () => {
    assert.deepEqual(sessionOptions({ ...base, clientId: 'c-zeta' }), []);
    assert.deepEqual(NO_SESSIONS, { placeholder: 'No upcoming sessions', add: 'Add a session in Clients', why: 'Pick a session to go live.' });
  });
});

describe('Today: the default selection (Prompt 47)', () => {
  it('the live session first, client and session both', () => {
    assert.deepEqual(defaultPick(base), { clientId: 'c-kroger', sessionId: 'k-live' });
  });

  it('else the next upcoming session across the person\'s clients', () => {
    assert.deepEqual(defaultPick({ ...base, sessions }), { clientId: 'c-dominos', sessionId: 'd-soon' });
  });

  it('a live session the person may not run is not selected', () => {
    assert.deepEqual(defaultPick({ ...base, mayRun: (target) => target.clientId !== 'c-kroger' }), { clientId: 'c-dominos', sessionId: 'd-soon' });
  });

  it('else the remembered choice if it still exists (a session, or a client)', () => {
    const none = { ...base, sessions: sessions.filter((session) => !['k-live', 'k-next', 'd-soon', 'd-later'].includes(session.id)) };
    assert.deepEqual(defaultPick({ ...none, remembered: { clientId: 'c-acme', sessionId: 'a-prog' } }), { clientId: 'c-acme', sessionId: 'a-prog' });
    assert.deepEqual(defaultPick({ ...none, remembered: { clientId: 'c-zeta', sessionId: 'gone' } }), { clientId: 'c-zeta', sessionId: '' });
    assert.deepEqual(defaultPick({ ...none, remembered: { clientId: 'c-gone', sessionId: 'gone' } }), { clientId: '', sessionId: '' });
  });

  it('else empty', () => {
    assert.deepEqual(defaultPick({ ...base, sessions: [] }), { clientId: '', sessionId: '' });
  });

  it('after a client change: that client\'s live session, else its soonest upcoming, else none', () => {
    assert.equal(clientSessionDefault({ ...base, clientId: 'c-kroger' }), 'k-live');
    assert.equal(clientSessionDefault({ ...base, sessions, clientId: 'c-kroger' }), 'k-next');
    assert.equal(clientSessionDefault({ ...base, clientId: 'c-zeta' }), '');
  });
});

describe('Today: the choice kept per signed-in person (Prompt 47)', () => {
  const storage = () => { const held = new Map(); return { getItem: (key) => held.get(key) ?? null, setItem: (key, value) => { held.set(key, String(value)); } }; };

  it('kept in localStorage under the person\'s key, and read back', () => {
    const store = storage();
    rememberPick(store, 'pms.prefs.a', { clientId: 'c-kroger', sessionId: 'k-next' });
    assert.deepEqual(recallPick(store, 'pms.prefs.a'), { clientId: 'c-kroger', sessionId: 'k-next' });
    assert.equal(recallPick(store, 'pms.prefs.b'), null, 'another person sees nothing of it');
  });

  it('blocked storage: kept in memory for this page instead, never a throw', () => {
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    rememberPick(blocked, 'pms.prefs.c', { clientId: 'c-acme', sessionId: '' });
    assert.deepEqual(recallPick(blocked, 'pms.prefs.c'), { clientId: 'c-acme', sessionId: '' });
    rememberPick(null, 'pms.prefs.d', { clientId: 'c-zeta', sessionId: '' });
    assert.deepEqual(recallPick(null, 'pms.prefs.d'), { clientId: 'c-zeta', sessionId: '' });
  });
});

describe('Today: addresses, old and new (Prompt 47)', () => {
  it('reads ?session=, ?client= and ?date= from #today; nothing from another address', () => {
    assert.deepEqual(todayParams('#today?session=k-next'), { session: 'k-next', client: '', date: '' });
    assert.deepEqual(todayParams('#today?client=c-kroger&date=2026-12-12'), { session: '', client: 'c-kroger', date: '2026-12-12' });
    assert.deepEqual(todayParams('#today'), { session: '', client: '', date: '' });
    assert.deepEqual(todayParams('#clients?session=x'), { session: '', client: '', date: '' });
  });

  it('writes the new form, #today?session=<id>, encoded', () => {
    assert.equal(todayHash('k-next'), '#today?session=k-next');
    assert.equal(todayHash('a b&c'), '#today?session=a%20b%26c');
    assert.equal(todayHash(''), '#today');
  });

  it('?session= selects that session and its client', () => {
    assert.deepEqual(linkPick({ ...base, params: { session: 'd-later', client: '', date: '' } }), { pick: { clientId: 'c-dominos', sessionId: 'd-later' }, notice: '' });
  });

  it('a session the person may not run (or that is gone) is not selected by address: the default, and the no-access words', () => {
    const result = linkPick({ ...base, mayRun: (target) => target.clientId !== 'c-dominos', params: { session: 'd-later', client: '', date: '' } });
    assert.deepEqual(result.pick, { clientId: 'c-kroger', sessionId: 'k-live' });
    assert.match(result.notice, /^You cannot open that session here/);
    assert.match(linkPick({ ...base, params: { session: 'nope', client: '', date: '' } }).notice, /^You cannot open that session here/);
  });

  it('an old link, ?client= and ?date=, resolves to that client\'s session on that date', () => {
    assert.deepEqual(linkPick({ ...base, params: { session: '', client: 'c-dominos', date: '2026-12-20' } }), { pick: { clientId: 'c-dominos', sessionId: 'd-later' }, notice: '' });
    assert.deepEqual(linkPick({ ...base, params: { session: '', client: 'c-kroger', date: '2026-10-19' } }).pick, { clientId: 'c-kroger', sessionId: 'k-ended' });
  });

  it('an old link with no session on that date: the client\'s default, and a notice that says so', () => {
    const result = linkPick({ ...base, params: { session: '', client: 'c-dominos', date: '2026-12-25' } });
    assert.deepEqual(result.pick, { clientId: 'c-dominos', sessionId: 'd-soon' });
    assert.equal(result.notice, `Domino's has no session on${NB}25${NB}Dec${NB}2026.`);
  });

  it('?client= alone: that client and its default session; no address: the default selection, no notice', () => {
    assert.deepEqual(linkPick({ ...base, params: { session: '', client: 'c-kroger', date: '' } }), { pick: { clientId: 'c-kroger', sessionId: 'k-live' }, notice: '' });
    assert.deepEqual(linkPick({ ...base, params: { session: '', client: '', date: '' } }), { pick: { clientId: 'c-kroger', sessionId: 'k-live' }, notice: '' });
  });
});

describe('Today: the listbox keys (Prompt 47)', () => {
  it('arrows move one (and stop at the ends), Home and End go to the ends; any other key is not the list\'s', () => {
    assert.equal(listboxMove('ArrowDown', 0, 3), 1);
    assert.equal(listboxMove('ArrowDown', 2, 3), 2);
    assert.equal(listboxMove('ArrowUp', 0, 3), 0);
    assert.equal(listboxMove('ArrowUp', 2, 3), 1);
    assert.equal(listboxMove('ArrowDown', -1, 3), 0);
    assert.equal(listboxMove('Home', 2, 3), 0);
    assert.equal(listboxMove('End', 0, 3), 2);
    assert.equal(listboxMove('x', 0, 3), null);
    assert.equal(listboxMove('ArrowDown', 0, 0), null);
  });

  it('type-ahead: the next entry whose words start with what was typed, from after the active one, wrapping; -1 for none', () => {
    const labels = ['Acme', 'Kroger', 'Kroger East', "Domino's"];
    assert.equal(typeAheadIndex(labels, 'k', 0), 1);
    assert.equal(typeAheadIndex(labels, 'k', 1), 2);
    assert.equal(typeAheadIndex(labels, 'k', 2), 1);
    assert.equal(typeAheadIndex(labels, 'kroger e', 0), 2);
    assert.equal(typeAheadIndex(labels, 'DOM', -1), 3);
    assert.equal(typeAheadIndex(labels, 'z', 0), -1);
  });
});
