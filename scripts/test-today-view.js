// Phase 17: what the admin's Today screen works out for itself before it draws (lib/admin/today-view.js): the words of its status, its Go live
// button and its readiness line, the clients it offers, the order of its other sessions, and how a changed session joins the list. These were
// written inside AdminToday.svelte until Phase 17 moved them out unchanged; each case here is what that screen showed.
import { liveAt } from './live-fixture.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  failureText, goLiveLabel, goLiveWhy, levelCounts, otherSessionsOf, readinessHead, readinessSummary, sessionRowWords, settingsChips, sinceText, staffNotice, upsertSession,
  END_SESSION_CONFIRM, QR_SWITCH_CONFIRM, STAFF_SWITCH_CONFIRM, canGoLive, keptPick, modeToast, notVerifiedText, rowGoal, settingUnchanged, verifiedText, wallAddress,
} from '../migration/src/lib/admin/today-view.js';
import { STAFF_MODE_WARNING, localDate } from '../migration/src/lib/admin/admin-today.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe("the admin's Today screen, worked out before it draws (Phase 17)", () => {
  it('"Live since": a time today, a date and time on another day, "not recorded" when there is none or it cannot be read', () => {
    const now = new Date(2026, 9, 22, 9, 5);
    const today = localDate(now);
    assert.equal(sinceText(now.toISOString(), today), now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    const earlier = new Date(2026, 9, 20, 14, 30);
    assert.equal(sinceText(earlier.toISOString(), today), earlier.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
    assert.equal(sinceText(null, today), 'not recorded');
    assert.equal(sinceText('not a date', today), 'not recorded');
  });

  it('Prompt 43: the three settings are three chips, icon first then a short word, for all eight combinations; an unset mode is staff sign-in', () => {
    assert.deepEqual(settingsChips(null), []);
    const words = (session) => settingsChips(session).map((chip) => `${chip.icon} ${chip.text}`);
    assert.deepEqual(words({}), ['badge Staff sign in', 'steps Sequential', 'gauge Confidence off']);
    const table = [
      ['staff', 'sequential', false, ['badge Staff sign in', 'steps Sequential', 'gauge Confidence off']],
      ['staff', 'sequential', true, ['badge Staff sign in', 'steps Sequential', 'gauge Confidence on']],
      ['staff', 'open', false, ['badge Staff sign in', 'grid Open', 'gauge Confidence off']],
      ['staff', 'open', true, ['badge Staff sign in', 'grid Open', 'gauge Confidence on']],
      ['client-visit', 'sequential', false, ['qr Guests scan QR', 'steps Sequential', 'gauge Confidence off']],
      ['client-visit', 'sequential', true, ['qr Guests scan QR', 'steps Sequential', 'gauge Confidence on']],
      ['client-visit', 'open', false, ['qr Guests scan QR', 'grid Open', 'gauge Confidence off']],
      ['client-visit', 'open', true, ['qr Guests scan QR', 'grid Open', 'gauge Confidence on']],
    ];
    for (const [participationMode, activityFlow, confidenceCheck, expected] of table) {
      const chips = settingsChips({ participationMode, activityFlow, confidenceCheck });
      assert.deepEqual(chips.map((chip) => `${chip.icon} ${chip.text}`), expected, `${participationMode} ${activityFlow} ${confidenceCheck}`);
      assert.deepEqual(chips.map((chip) => chip.group), ['mode', 'flow', 'check'], 'one chip per group, in the order of the panel');
    }
  });

  it('Prompt 43: a chip changed from the default (staff sign-in, sequential, confidence off) is marked, so a leader sees what is non-standard', () => {
    const changed = (session) => settingsChips(session).map((chip) => chip.changed);
    assert.deepEqual(changed({}), [false, false, false]);
    assert.deepEqual(changed({ participationMode: 'staff', activityFlow: 'sequential', confidenceCheck: false }), [false, false, false]);
    assert.deepEqual(changed({ participationMode: 'client-visit', activityFlow: 'sequential', confidenceCheck: false }), [true, false, false]);
    assert.deepEqual(changed({ participationMode: 'staff', activityFlow: 'open', confidenceCheck: false }), [false, true, false]);
    assert.deepEqual(changed({ participationMode: 'staff', activityFlow: 'sequential', confidenceCheck: true }), [false, false, true]);
    assert.deepEqual(changed({ participationMode: 'client-visit', activityFlow: 'open', confidenceCheck: true }), [true, true, true]);
  });

  it('Prompt 43: the staff-mode notice only while Staff sign in is chosen (and the session has not ended); the Identification chip carries it as a marker', () => {
    assert.equal(staffNotice(null), '');
    assert.equal(staffNotice({}), STAFF_MODE_WARNING);
    assert.equal(staffNotice({ participationMode: 'staff' }), STAFF_MODE_WARNING);
    assert.equal(staffNotice({ participationMode: 'client-visit' }), '');
    assert.equal(staffNotice({ participationMode: 'staff', status: 'completed' }), '');
    assert.equal(settingsChips({ participationMode: 'staff' })[0].warning, STAFF_MODE_WARNING);
    assert.equal(settingsChips({ participationMode: 'client-visit' })[0].warning, '');
    assert.ok(settingsChips({}).slice(1).every((chip) => chip.warning === ''), 'only the Identification chip carries it');
  });

  it('Prompt 52 (was Prompts 43 and 45): the settings are the selected session\'s; they are read, not changed, while it is live, on another day, or without events.run; else the controls', async () => {
    const read = (file) => readFile(path.join(ROOT, 'migration/src/admin', file), 'utf8');
    const [controls, today, state] = await Promise.all([read('TodayControls.svelte'), read('AdminToday.svelte'), readFile(path.join(ROOT, 'migration/src/lib/admin/today-state.svelte.ts'), 'utf8')]);
    // (Prompt 52: the owner reversed decision D1 on 9 Dec 2026: Session settings lock while the session is live, as the v2 design draws them.)
    assert.match(state, /mayChange = \$derived\(!access\(\) \|\| can\(access\(\), 'events\.run', \{ clientId: target\?\.clientId \}\)\)/, 'Today asks can() for the selected session');
    assert.match(state, /settingsView = \$derived\(settingsState\(phase, mayChange\)\)/, 'and the lock is settingsState() (lib/admin/today-day.js)');
    for (const write of ['setMode', 'setFlow', 'setCheck']) {
      assert.match(state, new RegExp(`async function ${write}\\([^)]*\\) \\{\\s*const session = target;\\s*if \\(!session \\|\\| !settingsView\\.editable`), `${write} writes nothing while the settings are locked`);
    }
    assert.match(today, /<TodayControls[^]*?editable=\{t\.settingsView\.editable\}[^]*?line=\{t\.settingsView\.line\}/, 'AdminToday hands the lock and its line to the card');
    const markup = controls.slice(controls.indexOf('</script>'), controls.indexOf('<style>'));
    const lockedAt = markup.indexOf('{:else if !editable}');
    const locked = markup.slice(lockedAt, markup.indexOf('{:else}', lockedAt));
    assert.ok(lockedAt > 0, 'a locked card');
    assert.match(locked, /settings__value/, 'locked: each choice\'s word in a grey field');
    assert.doesNotMatch(locked, /<button|onclick|type="radio"|<MotionSwitch/, 'which opens nothing and changes nothing');
    const panel = markup.slice(markup.indexOf('{:else}', lockedAt));
    assert.match(panel, /type="radio"[\s\S]*role="switch"[\s\S]*<MotionSwitch/, 'editable: the segmented radios, the confidence switch, Animations');
  });

  it('the readiness line: checking, blockers (and warnings), ready with warnings, ready', () => {
    assert.equal(readinessSummary({ inputsBusy: true, blockers: 2, warnings: 1 }), 'Checking...');
    assert.equal(readinessSummary({ inputsBusy: false, blockers: 1, warnings: 0 }), '1 thing to fix');
    assert.equal(readinessSummary({ inputsBusy: false, blockers: 2, warnings: 1 }), '2 things to fix, 1 warning');
    assert.equal(readinessSummary({ inputsBusy: false, blockers: 3, warnings: 2 }), '3 things to fix, 2 warnings');
    assert.equal(readinessSummary({ inputsBusy: false, blockers: 0, warnings: 1 }), 'Ready to go live, with 1 warning');
    assert.equal(readinessSummary({ inputsBusy: false, blockers: 0, warnings: 4 }), 'Ready to go live, with 4 warnings');
    assert.equal(readinessSummary({ inputsBusy: false, blockers: 0, warnings: 0 }), 'Ready to go live');
  });

  it('the counts of blockers and warnings among the rows', () => {
    assert.deepEqual(levelCounts([{ level: 'blocker' }, { level: 'warning' }, { level: 'blocker' }, { level: 'pass' }]), { blockers: 2, warnings: 1 });
    assert.deepEqual(levelCounts([]), { blockers: 0, warnings: 0 });
  });

  it('why Go live is off: nothing before loading, then a client, a session, checking, the first blocker; nothing when it can go', () => {
    const base = { loaded: true, client: { name: 'Kroger' }, session: { id: 'k-1' }, hasClients: true, inputsBusy: false, blockers: 0, reason: null, alreadyLive: false };
    assert.equal(goLiveWhy({ ...base, loaded: false }), '');
    // (Prompt 47: Today picks a session, not a date: "Choose a date." and "Kroger is already live for <date>." went with the date picker.)
    assert.equal(goLiveWhy({ ...base, client: null, session: null, hasClients: false }), 'Add a client first.');
    assert.equal(goLiveWhy({ ...base, client: null, session: null }), 'Pick a session to go live.');
    assert.equal(goLiveWhy({ ...base, session: null }), 'Pick a session to go live.');
    assert.equal(goLiveWhy({ ...base, inputsBusy: true }), 'Checking that everything is ready...');
    assert.equal(goLiveWhy({ ...base, blockers: 1, reason: 'Kroger has no activity switched on.' }), 'Kroger has no activity switched on.');
    assert.equal(goLiveWhy({ ...base, blockers: 1, reason: null }), '');
    assert.equal(goLiveWhy({ ...base, alreadyLive: true }), '');
    assert.equal(goLiveWhy(base), '');
  });

  it("the Go live button's words", () => {
    assert.equal(goLiveLabel({ goingLive: true, checking: true, alreadyLive: true }), 'Going live...');
    assert.equal(goLiveLabel({ goingLive: false, checking: true, alreadyLive: true }), 'Checking...');
    assert.equal(goLiveLabel({ goingLive: false, checking: false, alreadyLive: true }), 'Already live');
    assert.equal(goLiveLabel({ goingLive: false, checking: false, alreadyLive: false }), 'Go live');
  });

  // (Prompt 47: the clients offered are lib/admin/today-sessions.js clientGroups', tested in scripts/test-today-sessions.js: archived ones left out but
  // the picked one, by group then by name. pickableClients went with the native select.)

  // (Prompt 72: a session is live by its own row, so every live one is left out; the rule was handed the one live session's id until then.)
  it('the other sessions: newest date first, then the later id; every live one left out while it is live', () => {
    const sessions = [{ id: 's1', date: '2026-10-20' }, { id: 's3', date: '2026-10-22' }, { id: 's2', date: '2026-10-22' }, { id: 's0' }];
    assert.deepEqual(otherSessionsOf(liveAt(sessions, 's3'), '2026-10-22').map((s) => s.id), ['s2', 's1', 's0']);
    assert.deepEqual(otherSessionsOf(liveAt(sessions, ['s3', 's1']), '2026-10-22').map((s) => s.id), ['s2', 's0']);
    assert.deepEqual(otherSessionsOf(liveAt(sessions, 's3').map((s) => (s.id === 's3' ? { ...s, status: 'completed' } : s)), '2026-10-22').map((s) => s.id), ['s3', 's2', 's1', 's0'], 'ended: not live any more');
    assert.deepEqual(otherSessionsOf(sessions, '2026-10-22').map((s) => s.id), ['s3', 's2', 's1', 's0']);
    assert.equal(sessions[0].id, 's1', 'the list it was given is not reordered');
  });

  it('a changed session replaces its own entry (its fields merged), and a new one is added at the end', () => {
    const list = [{ id: 'a', status: 'not-started', date: 'x' }, { id: 'b' }];
    assert.deepEqual(upsertSession(list, { id: 'a', status: 'in-progress' }), [{ id: 'a', status: 'in-progress', date: 'x' }, { id: 'b' }]);
    assert.deepEqual(upsertSession(list, { id: 'c' }), [...list, { id: 'c' }]);
    assert.deepEqual(list[0], { id: 'a', status: 'not-started', date: 'x' }, 'and the list it was given is not changed');
  });

  it("what a failure says: the error's own words, else the screen's", () => {
    assert.equal(failureText(new Error('SharePoint (403): Access denied.'), 'Could not go live.'), 'SharePoint (403): Access denied.');
    assert.equal(failureText('a string', 'Could not go live.'), 'Could not go live.');
    assert.equal(failureText(undefined, 'Could not refresh.'), 'Could not refresh.');
  });
});

describe('Today, as the design draws it (Prompt 45, design pages 1 and 2)', () => {
  it('the readiness card title and line: checks passed first, then what needs a decision; what to fix leads', () => {
    assert.deepEqual(readinessHead({ inputsBusy: true, blockers: 1, warnings: 1, passed: 3 }), { title: 'Checking...', detail: 'Reading what the session needs.', tone: 'busy' });
    assert.deepEqual(readinessHead({ inputsBusy: false, blockers: 0, warnings: 1, passed: 4 }), { title: 'Ready to go live', detail: '4 checks passed. 1 thing needs your decision.', tone: 'warning' });
    assert.deepEqual(readinessHead({ inputsBusy: false, blockers: 0, warnings: 0, passed: 1 }), { title: 'Ready to go live', detail: '1 check passed.', tone: 'pass' });
    assert.deepEqual(readinessHead({ inputsBusy: false, blockers: 2, warnings: 3, passed: 0 }), { title: 'Not ready to go live', detail: '2 things to fix. 3 things need your decision.', tone: 'blocker' });
    assert.deepEqual(readinessHead({ inputsBusy: false, blockers: 1, warnings: 0, passed: 2 }), { title: 'Not ready to go live', detail: '1 thing to fix. 2 checks passed.', tone: 'blocker' });
  });

  it('a row of Previous sessions: its state in a word, and the button it offers (Reopen, Continue, Make live)', () => {
    assert.deepEqual(sessionRowWords({ status: 'completed' }), { state: 'Ended', action: 'Reopen' });
    assert.deepEqual(sessionRowWords({ status: 'in-progress' }), { state: 'In progress', action: 'Continue' });
    assert.deepEqual(sessionRowWords({ status: 'not-started' }), { state: 'Upcoming', action: 'Make live' });
    assert.deepEqual(sessionRowWords({}), { state: 'Upcoming', action: 'Make live' });
  });
});

// Prompt 51, Phase D: the rules AdminToday.svelte wrote inline until its state moved to lib/admin/today-state.svelte.ts; each case is what the
// screen did.
describe("the admin's Today screen, its rules out of the component (Prompt 51)", () => {
  const ready = { loaded: true, target: { id: 's-1' }, inputsBusy: false, blockers: 0, alreadyLive: false, busy: false, mayRun: true };
  it('Go live is possible only when loaded, with a session, checked, nothing to fix, not live yet, nothing running, and the role may run it', () => {
    assert.equal(canGoLive(ready), true);
    for (const [key, value] of [['loaded', false], ['target', null], ['inputsBusy', true], ['blockers', 1], ['alreadyLive', true], ['busy', true], ['mayRun', false]]) {
      assert.equal(canGoLive({ ...ready, [key]: value }), false, key);
    }
  });

  it('a re-check keeps the session chosen while it still exists, else its client’s default', () => {
    const sessions = [{ id: 's-1' }, { id: 's-2' }];
    let asked = 0;
    const fallback = () => { asked += 1; return 's-2'; };
    assert.deepEqual(keptPick({ clientId: 'c-1', sessionId: 's-1', sessions }, fallback), { clientId: 'c-1', sessionId: 's-1' });
    assert.equal(asked, 0, 'the default is not worked out when not needed');
    assert.deepEqual(keptPick({ clientId: 'c-1', sessionId: 's-9', sessions }, fallback), { clientId: 'c-1', sessionId: 's-2' });
  });

  it('the words of going live, verified or not', () => {
    assert.equal(verifiedText('Kroger'), 'Verified: participants now see Kroger');
    // (Prompt 72: Go live writes the session's own row and nothing names "the" live client; the words said the settings item named another.)
    assert.equal(notVerifiedText({ list: 'PMS_Sessions', name: 'Kroger' }),
      'Not verified: PMS_Sessions does not show the Kroger session as live. Another admin may have stopped or ended it. Check the status above.');
  });

  it('a readiness row’s action: Session settings, Reopen (only with a session chosen), or a tab', () => {
    assert.deepEqual(rowGoal({ go: { action: 'settings', tab: 'clients' } }, true), { action: 'settings' });
    assert.deepEqual(rowGoal({ go: { action: 'reopen' } }, true), { action: 'reopen' });
    assert.equal(rowGoal({ go: { action: 'reopen' } }, false), null);
    assert.deepEqual(rowGoal({ go: { action: 'reopen', tab: 'clients' } }, false), { tab: 'clients' });
    assert.deepEqual(rowGoal({ go: { tab: 'content' } }, false), { tab: 'content' });
    assert.equal(rowGoal({}, true), null);
  });

  it('a setting already as asked is not written again; unset is staff sign-in, sequential, the check off', () => {
    assert.equal(settingUnchanged({}, 'participationMode', 'staff'), true);
    assert.equal(settingUnchanged({ participationMode: 'client-visit' }, 'participationMode', 'staff'), false);
    assert.equal(settingUnchanged({}, 'activityFlow', 'sequential'), true);
    assert.equal(settingUnchanged({ activityFlow: 'open' }, 'activityFlow', 'open'), true);
    assert.equal(settingUnchanged({}, 'confidenceCheck', false), true);
    assert.equal(settingUnchanged({ confidenceCheck: null }, 'confidenceCheck', true), false);
    assert.equal(settingUnchanged({ confidenceCheck: true }, 'confidenceCheck', true), true);
  });

  it('the wall’s address while something is live; the confirmations and the toast in their words', () => {
    assert.equal(wallAddress('/sites/x/admin.html', { live: true, session: { id: 's-1' } }), '/sites/x/admin.html#live-display/s-1/wall');
    assert.equal(wallAddress('/admin.html', { live: false, session: { id: 's-1' } }), '');
    assert.equal(wallAddress('/admin.html', { live: true, session: null }), '');
    // (Prompt 66: the switch can be made while live; the words say what happens to guests already in and to printed codes, and that nothing is deleted.)
    assert.equal(STAFF_SWITCH_CONFIRM, 'Switch to staff sign-in? Guests already in keep their visit and answers. QR codes nobody has scanned yet, printed ones too, stop working, and switching back does not bring them back: you would generate new ones. Nothing is deleted.');
    assert.equal(QR_SWITCH_CONFIRM, 'Switch to personal QR codes while the session is live? People already in keep their visit and answers. Anyone who joins from now on needs their own code from Guests & QR. Nothing is deleted.');
    assert.equal(END_SESSION_CONFIRM('Kroger'), "End the Kroger session? iPads can't join or resume afterwards, and QR codes nobody has scanned stop working.");
    assert.equal(modeToast('client-visit'), 'Guests now scan a personal QR code');
    assert.equal(modeToast('staff'), 'Staff now sign in');
  });
});
