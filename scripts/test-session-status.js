// Prompt 71 (the owner, 17 Dec 2026): one rule for a session's status on every screen. A session that was started but never ended, whose day has
// passed, is "Left open" everywhere; nothing closes it by itself (a person who may run sessions presses End session). The rule is sessionStatus()
// in lib/admin/today-sessions.js, and every screen takes its word from it: Today's row and selected card, Previous sessions, the client's Sessions
// list and its counts, Results' list and card, the wall's Live mark, and the Clients line "Live: ..." (never for an ended session).
// Run: node --test scripts/test-session-status.js (part of npm test).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { isRunning, sessionStatus, statusOf, statusWord, statusWords } from '../migration/src/lib/admin/today-sessions.js';
import { daySchedule, leftOpenWords, phaseChip, selectedPhase, settingsState, stageChip } from '../migration/src/lib/admin/today-day.js';
import { sessionRowWords } from '../migration/src/lib/admin/today-view.js';
import { editableFields, liveLine, sessionRows, stageOf, workspaceCounts } from '../migration/src/lib/admin/session-plan.js';
import { sessionWord } from '../migration/src/lib/admin/admin-results.js';
import { can } from '../migration/src/lib/access/can.js';

const TODAY = '2026-12-17';
const ATT = { id: 'att', name: 'AT&T' };
const SOLVENTUM = { id: 'solventum', name: 'Solventum' };
const clients = [ATT, SOLVENTUM];
const of = (id, date, startTime, status, more = {}) => ({ id, clientId: 'att', date, startTime, title: id, status, sequence: 1, ...more });

// (Prompt 72) The clock the rule is given, and what a live session's row holds.
const CLOCK = { now: Date.parse(`${TODAY}T12:00:00`), today: TODAY };
// (Live until the far future: the screens' rules read this device's clock, and the test must say the same whatever day it runs on.)
const LIVE = { isLive: true, liveSince: `${TODAY}T08:00:00.000Z`, liveUntil: '2999-12-31T23:59:59.999Z' };

// One session per case. The owner's own: "Check Session 400", planned for 16 Dec 4:00 PM, run (3 guests, 6 answers), never ended.
const CASES = [
  { session: of('ended', TODAY, '09:00', 'completed'), word: 'Ended', card: 'Ended', action: 'Reopen' },
  // (Prompt 72: live is the session's own row, IsLive and a LiveUntil not yet reached; no screen is handed "the live session's id" any more.)
  { session: of('live', TODAY, '10:00', 'in-progress', LIVE), word: 'Live', card: 'Live', action: '' },
  // (Today's card for a session of today that has not gone live shows its readiness and Go live, which continues it, not a status chip.)
  { session: of('started', TODAY, '11:00', 'in-progress'), word: 'In progress', card: null, action: 'Continue' },
  { session: of('att-2026-12-16-1600', '2026-12-16', '16:00', 'in-progress', { title: 'Check Session 400' }), word: 'Left open', card: 'Left open', action: 'End session' },
  { session: of('stale', '2026-12-15', '09:00', 'not-started'), word: 'Not held', card: 'Not held', action: 'Make live' },
  { session: of('soon', '2026-12-18', '09:00', 'not-started'), word: 'Upcoming', card: 'Upcoming', action: 'Make live' },
];
const sessions = CASES.map((entry) => entry.session);
const mayRun = () => true;
const nameOf = (id) => clients.find((client) => client.id === id)?.name ?? id;

/** Every word a screen shows for `session`, each from its own module. */
function wordsOf(session, list = sessions) {
  const schedule = daySchedule({ sessions: list, nameOf, day: session.date, today: TODAY, clientId: '', mayRun });
  const item = [...schedule.groups.flatMap((group) => group.items), ...schedule.previous].find((entry) => entry.session.id === session.id);
  return {
    rule: statusWord(session, CLOCK),
    todayRow: stageChip(item.stage).word,
    todayCard: phaseChip(selectedPhase({ session, today: TODAY }))?.word ?? null,
    previous: sessionRowWords(session, TODAY).state,
    clientsRow: sessionRows(list, { clientId: session.clientId, today: TODAY }).find((row) => row.session.id === session.id).stage,
    results: sessionWord(session, TODAY),
  };
}

describe('the rule (sessionStatus): ended, live, in progress or left open, not held or upcoming', () => {
  it('in that order, with today required', () => {
    // (Prompt 72: the rule takes the clock, { now, today }, in place of the pointer's id; a live session says so on its own row.)
    assert.deepEqual(sessions.map((session) => sessionStatus(session, CLOCK)), ['ended', 'live', 'in-progress', 'left-open', 'not-held', 'upcoming']);
    assert.equal(sessionStatus.length, 2, 'the clock has no default: a screen that leaves it out cannot fall back on a wrong word');
    assert.equal(sessionStatus({ ...CASES[0].session, ...LIVE }, CLOCK), 'ended', 'an ended session is never live');
    assert.equal(sessionStatus({ ...CASES[3].session, ...LIVE }, CLOCK), 'live', 'a session that is live, not ended, is live whatever its day');
    assert.equal(sessionStatus(of('x', '', '', 'in-progress'), CLOCK), 'in-progress', 'no date: it can still be continued');
    assert.equal(sessionStatus(of('x', '2026-12-20', '', 'in-progress'), CLOCK), 'in-progress');
    assert.equal(sessionStatus(null, CLOCK), '');
  });

  it('the words: Live | N participants on Today\'s pill, Live elsewhere, and the new Left open', () => {
    assert.equal(statusWords('left-open'), 'Left open');
    assert.equal(statusWords('live', 3), 'Live | 3 participants');
    assert.deepEqual(CASES.map((entry) => statusWord(entry.session, CLOCK)), CASES.map((entry) => entry.word));
  });

  it('only Live and In progress are running: the Results refresh note and the wall\'s Live mark', () => {
    assert.deepEqual(sessions.map((session) => isRunning(sessionStatus(session, CLOCK))), [false, true, true, false, false, false]);
  });
});

describe('every screen says the same word for each case', () => {
  for (const entry of CASES) {
    it(`${entry.session.title}: ${entry.word}`, () => {
      const words = wordsOf(entry.session);
      assert.deepEqual(words, {
        rule: entry.word, todayRow: entry.word, todayCard: entry.card, previous: entry.word, clientsRow: entry.word, results: entry.word,
      });
      assert.equal(sessionRowWords(entry.session, TODAY).action, entry.action);
    });
  }
});

describe('the owner\'s case (17 Dec 2026): AT&T "Check Session 400" and Solventum', () => {
  const check400 = CASES[3].session;
  // (Prompt 72: Solventum is ended and its row still carries the live mark, as the settings item still named it then: ended wins.)
  const solventum = { id: 'solventum-2026-12-17-1300', clientId: 'solventum', date: TODAY, startTime: '13:00', title: 'Solventum', status: 'completed', ...LIVE };
  const later = of('att-2026-12-17-0900', TODAY, '09:00', 'completed', { title: 'Later AT&T session' });
  const site = [check400, later, solventum];

  it('"Check Session 400" is Left open on every screen, and its card says it was started but not ended', () => {
    const words = wordsOf(check400, site);
    assert.deepEqual(new Set(Object.values(words)), new Set(['Left open']));
    assert.equal(selectedPhase({ session: check400, today: TODAY }), 'left-open', 'never "did not go live"');
    assert.deepEqual(phaseChip('left-open'), { kind: 'warning', word: 'Left open' });
    assert.equal(leftOpenWords(check400, 'CT'), 'Scheduled for Wednesday, 16 December, 4:00 PM CT. No one ended it.');
    assert.equal(leftOpenWords(check400, 'CT', 3), 'Scheduled for Wednesday, 16 December, 4:00 PM CT. 3 guests joined. No one ended it.');
    assert.equal(leftOpenWords(check400, '', 1), 'Scheduled for Wednesday, 16 December, 4:00 PM. 1 guest joined. No one ended it.');
    assert.deepEqual(settingsState('left-open', true), { editable: false, line: 'Settings used for this session.' });
    assert.deepEqual(editableFields(stageOf(check400, TODAY)), ['title'], 'Edit keeps the title only: it ran on its day');
  });

  // (Prompt 72, the owner's decision of 18 Dec 2026: many sessions are live at once. The line said "Live: Solventum. Only one session can be live
  // at a time."; it now counts the live sessions, "Live now: {n} sessions", and never counts an ended one.)
  it('Solventum, ended with the live mark still on its row, is Ended everywhere, and the Clients line counts nothing live', () => {
    assert.deepEqual(new Set(Object.values(wordsOf(solventum, site))), new Set(['Ended']));
    const none = 'Nothing is live. A Producer starts sessions from Today.';
    assert.equal(liveLine({ sessions: site, client: ATT, today: TODAY }), none);
    assert.equal(liveLine({ sessions: site, client: SOLVENTUM, today: TODAY }), none);
  });

  it('the Clients line counts a live session only when the page holds it and it has not ended, this client\'s or another\'s', () => {
    const running = { ...solventum, status: 'in-progress' };
    assert.equal(liveLine({ sessions: [check400, running], client: ATT, today: TODAY }), 'Live now: 1 session.');
    assert.equal(liveLine({ sessions: [check400, running], client: SOLVENTUM, today: TODAY }), 'Live now: 1 session. Solventum: 17 Dec 2026 · 1:00 PM.');
    assert.equal(liveLine({ sessions: [check400], client: ATT, today: TODAY }), 'Nothing is live. A Producer starts sessions from Today.', 'a session the page does not hold is not said to be live; Left open is not live');
  });

  it('AT&T\'s counts: Past sessions counts Ended and Left open (both ran), never Not held; Today\'s strip puts Left open in Ended', () => {
    const stale = CASES[4].session;
    assert.deepEqual(workspaceCounts({ sessions: [...site, stale], assignments: [], clientId: 'att', today: TODAY }), { past: 2, team: 0 });
    const day = daySchedule({ sessions: site, nameOf, day: '2026-12-16', today: TODAY, clientId: '', mayRun });
    assert.deepEqual(day.counts, { total: 1, live: 0, upcoming: 0, ended: 1 });
    assert.deepEqual(day.groups.map((group) => [group.id, group.items.map((item) => item.stage)]), [['ended', ['left-open']]]);
    const today = daySchedule({ sessions, nameOf, day: TODAY, today: TODAY, clientId: '', mayRun });
    assert.deepEqual(today.counts, { total: 3, live: 1, upcoming: 1, ended: 1 }, 'a session started today and not live is counted as before, with Upcoming');
  });

  it('the client\'s Sessions list: Left open sorts with the ended ones, never above Upcoming', () => {
    const list = [check400, CASES[5].session, later];
    assert.deepEqual(sessionRows(list, { clientId: 'att', today: TODAY }).map((row) => [row.session.id, row.stage]),
      [['soon', 'Upcoming'], ['att-2026-12-17-0900', 'Ended'], ['att-2026-12-16-1600', 'Left open']]);
  });

  it('End session on it: Ended on every screen; the End button is for those who may run sessions (Super admin, Producer), not an Admin', () => {
    const ended = { ...check400, status: 'completed', endedAt: '2026-12-17T21:55:00Z' };
    const after = site.map((session) => (session.id === check400.id ? ended : session));
    assert.deepEqual(new Set(Object.values(wordsOf(ended, after))), new Set(['Ended']));
    assert.deepEqual(workspaceCounts({ sessions: after, assignments: [], clientId: 'att', today: TODAY }), { past: 2, team: 0 });
    const grant = (role, scopeType = 'global', more = {}) => ({ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null,
      periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...more });
    const accessOf = (...grants) => ({ person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants });
    const target = { clientId: 'att', sessionId: check400.id, date: check400.date };
    const now = { now: new Date(2026, 11, 17, 21, 50) };
    assert.equal(can(accessOf(grant('Super admin')), 'events.run', target, now), true);
    assert.equal(can(accessOf(grant('Producer', 'client', { clientId: 'att' })), 'events.run', target, now), true);
    assert.equal(can(accessOf(grant('Admin')), 'events.run', target, now), false);
  });
});

describe('Prompt 68\'s Not held stays as it was', () => {
  it('a planned session on an earlier day that nobody ran: Not held, in the Ended group; settings read only', () => {
    assert.equal(selectedPhase({ session: CASES[4].session, today: TODAY }), 'missed');
    assert.deepEqual(stageChip('not-held'), { kind: 'ended', word: 'Not held' });
    assert.deepEqual(settingsState('missed', true), { editable: false, line: 'Settings used for this session.' });
  });
});

// ---- The source: one rule, and no screen with a copy of its own ----

const ROOT = path.resolve(import.meta.dirname, '../migration/src');
async function sourceFiles(dir = ROOT) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await sourceFiles(full));
    else if (/\.(js|ts|svelte)$/.test(entry.name)) out.push(full);
  }
  return out;
}
const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');

/** The arguments of each call of `name(` in `text`, split at the top level. */
function callsOf(text, name) {
  const calls = [];
  const pattern = new RegExp(`(?<![\\w.])${name}\\(`, 'g');
  for (let match; (match = pattern.exec(text));) {
    if (/function\s+$/.test(text.slice(Math.max(0, match.index - 9), match.index))) continue;
    let depth = 1; let at = match.index + match[0].length; const args = ['']; let quote = '';
    for (; at < text.length && depth > 0; at += 1) {
      const char = text[at];
      if (quote) { if (char === quote && text[at - 1] !== '\\') quote = ''; args[args.length - 1] += char; continue; }
      if (char === '\'' || char === '"' || char === '`') quote = char;
      if ('([{'.includes(char)) depth += 1;
      if (')]}'.includes(char)) depth -= 1;
      if (depth === 1 && char === ',') args.push('');
      else if (depth > 0) args[args.length - 1] += char;
    }
    calls.push(args.map((arg) => arg.trim()).filter(Boolean));
  }
  return calls;
}

// The places that test a stored Status against a word for DATA (what may be written, read, counted or refused), not to show a status. Prompt 71's
// Phase 0 lists each; a new comparison is either a screen's word, which must come from sessionStatus(), or a data rule added here with its reason.
const DATA_ONLY = {
  'admin/AdminGuests.svelte': 1, // an ended session's guests and codes are read only (Prompt 66)
  'admin/LeaderDashboard.svelte': 1, // the Leadership dashboard counts ended sessions only (Prompt 21, Phase 5)
  'lib/admin/admin-content.js': 1, // a check before deleting, for sessions not ended
  'lib/admin/admin-results.js': 3, // a visit's (track's) status, not a session's; Remove a visit only before the session ends
  'lib/admin/admin-today.js': 1, // readiness: Go live refuses an ended session (liveStatus, the pointer's reading, went with Prompt 72)
  'lib/admin/results-state.svelte.ts': 2, // an ended session's card is not read again behind a return visit
  'lib/admin/session-delete.js': 1, // the delete dialog's point "This session was never ended...": true of In progress and Left open alike
  'lib/admin/session-edit.js': 1, // a session ended while it was edited moves its summary
  'lib/admin/session-plan.js': 1, // a day's pick lands on a session not ended
  'lib/admin/today-sessions.js': 3, // the rule itself (2) and an old link's pick (the live session Today offers is read by the rule since Prompt 72)
  'lib/admin/today-view.js': 1, // the staff-mode notice, until a session ends
  'lib/common/poll-schedule.js': 2, // the participant page's poll: has the facilitator ended it; was it taken off live without being ended (Prompt 72)
  'lib/data/planning.js': 2, // a started or live session keeps its date (Go live's own refusal went to records.js's goLive, Prompt 72)
  'lib/data/qr-scan.js': 1, // starting it (a scan of an ended session is liveProblem's, in records.js, since Prompt 72)
  'lib/data/records.js': 5, // the data layer's own rules, with Go live's refusal of an ended session and liveProblem (Prompt 72)
  'lib/data/removal.js': 1,
  'lib/data/today.js': 1, // activateClient refuses an ended session (getLiveExperience asks liveProblem since Prompt 72)
  'lib/exports/leader-report.js': 2, // the report's own line: Ended, or "Not ended when this report was made" (true of Left open too)
  'lib/setup/own-activities.js': 3, // Setup's tool: an ended session keeps its activities
  'lib/setup/session-tools.js': 1, // Setup's clean up: ended sessions but the live one
  'lib/setup/sessions-browser.js': 2, // Setup's own browser and its clean-up filters (Prompt 50): left as it is, an open item
  'lib/setup/summary-refresh.js': 1, // Setup's Refresh summaries (Prompt 77): which sessions have a summary to make again, the ended ones
};

describe('one rule in the source', () => {
  it('every call of sessionStatus() gives the clock (two arguments), and every call of statusOf() and wordOf() the day (two at least)', async () => {
    const short = [];
    for (const file of await sourceFiles()) {
      const text = await readFile(file, 'utf8');
      // (A bare "sessionStatus()" is a comment naming the rule, not a call.)
      for (const args of callsOf(text, 'sessionStatus')) if (args.length && args.length !== 2) short.push(`${rel(file)}: sessionStatus(${args.join(', ')})`);
      for (const name of ['statusOf', 'wordOf']) for (const args of callsOf(text, name)) if (args.length && args.length < 2) short.push(`${rel(file)}: ${name}(${args.join(', ')})`);
      assert.doesNotMatch(text, /pointerStatus|pointerWord|livePointer/, `${rel(file)}: no screen holds a pointer to the live session (Prompt 72)`);
    }
    assert.deepEqual(short, []);
  });

  it('no screen compares a session\'s stored Status to a word to show a status: only the rule and the data places listed', async () => {
    const found = {};
    const compare = /\.status\s*[!=]==\s*'(?:in-progress|completed)'|'(?:in-progress|completed)'\s*[!=]==/g;
    for (const file of await sourceFiles()) {
      if (rel(file).startsWith('lib/schema/')) continue;
      const count = ((await readFile(file, 'utf8')).match(compare) ?? []).length;
      if (count) found[rel(file)] = count;
    }
    assert.deepEqual(found, DATA_ONLY);
  });

  it('Results and the wall take their word and their Live mark from the rule', async () => {
    const results = await readFile(path.join(ROOT, 'admin/AdminResults.svelte'), 'utf8');
    assert.doesNotMatch(results, /sessionWord\([^,()]*\.status\)/, 'never the stored Status alone');
    assert.doesNotMatch(results, /status === 'in-progress'/);
    const live = await readFile(path.join(ROOT, 'admin/LiveDisplay.svelte'), 'utf8');
    assert.doesNotMatch(live, /status === 'in-progress'/);
  });
});
