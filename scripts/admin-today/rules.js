// The admin Today suite, part 1: the rules, as plain functions: dates, what is live, readiness, switching away from a live client, the
// clients' form and rows, and the colours of a theme (Prompt 51, Phase F: moved unchanged out of scripts/test-admin-today.js, which runs it).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import {
  STAFF_MODE_WARNING, blockedReason, evaluateReadiness, isCalendarDate, liveStatus, localDate, needsSwitchConfirmation, notLiveText,
  startingClientId, switchDialog,
} from '../../migration/src/lib/admin/admin-today.js';
import {
  SLUG_PATTERN, clientProblems, clientRows, defaultEventTitle, effectiveSlug, formOf, slugProblem, themeForSave,
} from '../../migration/src/lib/admin/admin-clients.js';
import { resolveClientTheme } from '../../migration/src/lib/brand/client-theme.js';
import { contrastRatio, deriveTheme } from '../../migration/src/lib/brand/theme.js';
import { resolver } from '../admin-token-values.js';
import { TITLE } from '../sharepoint-fake.js';
import { ROOT, DAY, client, section, question, option, goodInput, byId } from './fixtures.js';

// ---- The rules --------------------------------------------------------------------------------------

// (Prompt 52, Phase 3, the owner's decision 3: a session has its own activities, the ones it lists. The sessions of these tests list the fixture's two.)
const OWN = { sectionIds: ['sec-1', 'sec-2'] };

describe('dates', () => {
  it("today is the browser's local calendar day, not the UTC one", () => {
    // 02:00 UTC on the 12th is still the evening of the 11th in New York.
    const evening = { getTime: () => Date.parse('2026-10-12T02:00:00Z'), getTimezoneOffset: () => 240 };
    assert.equal(localDate(evening), '2026-10-11');
    const morning = { getTime: () => Date.parse('2026-10-11T22:00:00Z'), getTimezoneOffset: () => -120 };
    assert.equal(localDate(morning), '2026-10-12');
  });

  it('accepts a real calendar date and nothing else', () => {
    for (const good of ['2026-10-11', '2028-02-29']) assert.equal(isCalendarDate(good), true, good);
    for (const bad of ['', '2026-13-01', '2026-02-30', '11/10/2026', '2026-1-1', undefined]) assert.equal(isCalendarDate(bad), false, String(bad));
  });
});

describe('what is live', () => {
  const clients = [client(), client({ id: 'c-b', name: 'Beta', status: 'archived' })];
  const session = (extra = {}) => ({ id: 'alpha-2026-10-11', clientId: 'c-a', status: 'in-progress', ...extra });

  it('follows the same rules as the participant page', () => {
    const live = liveStatus({ settings: { activeSessionId: 'alpha-2026-10-11', activeClientId: 'c-a', activatedAt: '2026-10-11T09:00:00Z' }, session: session(), clients });
    assert.equal(live.live, true);
    assert.equal(live.client.name, 'Alpha');
    assert.equal(live.since, '2026-10-11T09:00:00Z');
    const reasons = (settings, found) => liveStatus({ settings, session: found, clients }).reason;
    assert.equal(reasons(null, null), 'no-session');
    assert.equal(reasons({ activeSessionId: 'x' }, null), 'session-missing');
    assert.equal(reasons({ activeSessionId: 'x', activeClientId: 'c-a' }, session({ status: 'completed' })), 'session-ended');
    assert.equal(reasons({ activeSessionId: 'x', activeClientId: 'c-nobody' }, session()), 'client-missing');
    assert.equal(reasons({ activeSessionId: 'x', activeClientId: 'c-a' }, session({ clientId: 'c-b' })), 'client-missing', 'a session of another client than the one named');
    assert.equal(reasons({ activeSessionId: 'x', activeClientId: 'c-b' }, session({ clientId: 'c-b' })), 'client-archived');
    // No ActiveClientId: nothing is live. (Only the legacy admin wrote a session without its client; Go live writes both, and the
    // participant page says the same: scripts/test-participant-storage.js.)
    assert.equal(reasons({ activeSessionId: 'x' }, session()), 'client-missing');
    assert.equal(liveStatus({ settings: { activeSessionId: 'x' }, session: session(), clients }).client, null);
  });

  it('says in words what participants see when nothing is live', () => {
    assert.match(notLiveText({ reason: 'no-session' }), /opens the page sees "Today's experience isn't live yet"/);
    assert.match(notLiveText({ reason: 'session-ended', client: { name: 'Alpha' } }), /The Alpha session has ended.*opens or reloads the page sees "This session has ended\.".*already open shows it within about 25 seconds/);
    assert.match(notLiveText({ reason: 'client-archived', client: { name: 'Beta' } }), /Beta is archived/);
  });

  it('starts the picker on the asked-for client, else the live one, else the first active one by name', () => {
    const all = [client({ id: 'c-z', name: 'Zed' }), client({ id: 'c-b', name: 'Beta', status: 'archived' }), client({ id: 'c-a', name: 'Alpha' })];
    assert.equal(startingClientId(all, 'c-z', null), 'c-z');
    assert.equal(startingClientId(all, 'c-b', 'c-z'), 'c-z', 'an archived client cannot be the starting point');
    assert.equal(startingClientId(all, null, null), 'c-a');
    assert.equal(startingClientId([], null, null), null);
  });
});

describe('readiness', () => {
  it('a complete client is ready, with every row passing', () => {
    // Phase 9b (DI-1): a session that does not exist yet will be made in staff mode, so the staff-mode reminder is here on purpose.
    const rows = evaluateReadiness(goodInput());
    assert.deepEqual(rows.filter((row) => row.level !== 'pass').map((row) => row.id), ['empty-activity', 'staff-signin'], 'only the empty second activity and the staff-mode reminder are mentioned');
    assert.equal(blockedReason(rows), null);
    assert.ok(rows.every((row) => row.title && row.detail), 'every row says what it found');
  });

  it('Phase 9b, DI-1: staff mode warns that each person needs their own sign-in; guest mode does not; it never blocks', () => {
    const sentence = "Staff mode: every person needs their own sign-in. iPads that share one sign-in must use Personal QR code, or two people's answers will be mixed.";
    assert.equal(STAFF_MODE_WARNING, sentence);
    // Staff mode set on the session, set by default (no value stored), and a session that does not exist yet (Go live makes it staff).
    for (const target of [{ id: 'x', clientId: 'c-a', participationMode: 'staff', ...OWN }, { id: 'x', clientId: 'c-a', ...OWN }, null]) {
      const rows = evaluateReadiness(goodInput({ target }));
      const row = byId(rows)['staff-signin'];
      assert.equal(row?.level, 'warning', JSON.stringify(target));
      assert.equal(row.detail, sentence);
      // Prompt 46: the sentence is on Today once, in this box; its action opens Session settings at How people are identified.
      assert.deepEqual(row.go, { label: 'Open session settings', action: 'settings' });
      assert.equal(blockedReason(rows), null, 'a warning never blocks Go live');
    }
    // Guest mode: the sentence is not on the screen at all.
    const guest = evaluateReadiness(goodInput({ target: { id: 'x', clientId: 'c-a', participationMode: 'client-visit', ...OWN }, roster: [{ id: 'v1', enabled: true }] }));
    assert.equal(byId(guest)['staff-signin'], undefined);
    assert.ok(!JSON.stringify(guest).includes('own sign-in'));
  });

  it('blocks: an archived client', () => {
    const rows = byId(evaluateReadiness(goodInput({ client: client({ status: 'archived' }) })));
    assert.equal(rows.client.level, 'blocker');
    assert.match(rows.client.fix, /Restore/);
  });

  it('blocks: no live activity, whether there are none or none are switched on', () => {
    assert.equal(byId(evaluateReadiness(goodInput({ sections: [] }))).activities.level, 'blocker');
    const off = byId(evaluateReadiness(goodInput({ sections: [section({ enabled: false })] })));
    assert.equal(off.activities.level, 'blocker');
    assert.match(off.activities.detail, /1 activity, none switched on/);
    assert.match(off.activities.fix, /Activities/);
  });

  it('blocks: a question with no answer options, but not an open-text question, which has none by design', () => {
    const bare = byId(evaluateReadiness(goodInput({ options: [] })));
    assert.equal(bare['no-options'].level, 'blocker');
    assert.match(bare['no-options'].detail, /"Which year\?" \(History\) has no answer options/);
    const open = byId(evaluateReadiness(goodInput({ questions: [question({ type: 'open-text-feedback' })], options: [] })));
    assert.equal(open['no-options'], undefined);
  });

  it('a poll is never a blocker: a single choice or true-or-false with no answer marked right, whether stored as null (locally) or No (SharePoint) (Phase 12, F-01)', () => {
    // SharePoint keeps a Yes/No column as No when the app writes null (spEncode: value === true), so a poll Content saved with no answer
    // marked right reads back with every answer `correct: false`. Content allows that for both types ("Leave Correct off for a poll";
    // "Optionally mark the correct answer"), and the pager runs it as a poll (isGraded), so there is nothing to fix.
    for (const type of ['single-select', 'true-false']) {
      for (const flag of [null, false]) {
        const checks = byId(evaluateReadiness(goodInput({ questions: [question({ type })], options: [option('o-1', { correct: flag }), option('o-2', { correct: flag })] })));
        assert.equal(checks['no-correct'], undefined, `${type} with every answer ${flag}`);
        assert.equal(checks.questions.level, 'pass', `${type} with every answer ${flag}`);
      }
    }
    assert.equal(byId(evaluateReadiness(goodInput({ questions: [question({ type: 'multi-select' })], options: [option('o-1', { correct: false }), option('o-2', { correct: false })] })))['no-correct'], undefined);
  });

  it('blocks: the session for that date has ended, and offers to reopen it', () => {
    const rows = byId(evaluateReadiness(goodInput({ target: { id: 'alpha-2026-10-11', clientId: 'c-a', status: 'completed', ...OWN } })));
    assert.equal(rows['session-ended'].level, 'blocker');
    assert.equal(rows['session-ended'].go.action, 'reopen');
  });

  it('blocks on a missing SharePoint list or column, and only warns on a missing index', () => {
    const report = [{ list: TITLE.clients, ready: false, problems: [{ column: 'Slug', type: 'Single line of text', problem: 'Missing.', added: true }] }, { list: TITLE.tracks, ready: true, problems: [] }];
    const missing = byId(evaluateReadiness(goodInput({ schema: { report } })));
    assert.equal(missing.lists.level, 'blocker');
    assert.match(missing.lists.detail, new RegExp(`${TITLE.clients}\\.Slug \\(Single line of text\\): Missing\\.`));
    const noList = byId(evaluateReadiness(goodInput({ schema: { report: [{ list: TITLE.tracks, ready: false, problems: [{ column: null, type: null, problem: `The list "${TITLE.tracks}" does not exist.`, added: false }] }] } })));
    assert.equal(noList.lists.level, 'blocker');
    const slow = byId(evaluateReadiness(goodInput({ schema: { report: [{ list: TITLE.sections, ready: false, problems: [{ column: 'ClientId', type: 'Single line of text, indexed', problem: 'Not indexed.', added: true }] }] } })));
    assert.equal(slow.lists.level, 'warning');
    assert.equal(byId(evaluateReadiness(goodInput({ schema: { report: [] } }))).lists.level, 'pass');
    assert.equal(byId(evaluateReadiness(goodInput({ schema: { error: 'SharePoint (403): denied' } }))).lists.level, 'warning', 'a check that could not run is not a reason to stop');
  });

  it('warns, and still allows: no logo, guests mode without guests, one activity, another client the same day, a date that is not today', () => {
    const rows = byId(evaluateReadiness(goodInput({
      client: client({ logoUrl: '' }),
      sections: [section()],
      target: { id: 'alpha-2026-10-12', clientId: 'c-a', status: 'not-started', participationMode: 'client-visit', ...OWN },
      roster: [],
      date: '2026-10-12',
      sessions: [{ id: 'beta-2026-10-12', clientId: 'c-b', date: '2026-10-12', status: 'in-progress' }],
      clients: [client(), client({ id: 'c-b', name: 'Beta' })],
    })));
    for (const id of ['logo', 'guests', 'one-activity', 'same-date', 'date']) assert.equal(rows[id]?.level, 'warning', id);
    assert.match(rows['same-date'].detail, /Beta already has a session on 2026-10-12/);
    assert.match(rows.date.detail, /not today \(2026-10-11\)/);
    assert.equal(blockedReason(Object.values(rows)), null, 'warnings never block');
    // A guest who is added, or a hero image, takes the warning away.
    const fixed = byId(evaluateReadiness(goodInput({ client: client({ logoUrl: '', theme: { assets: { hero: '/hero.png' } } }), target: { id: 'x', participationMode: 'client-visit', ...OWN }, roster: [{ id: 'v1', enabled: true }] })));
    assert.equal(fixed.logo, undefined);
    assert.equal(fixed.guests, undefined);
  });

  it('lists blockers first and says why Go live is disabled', () => {
    const rows = evaluateReadiness(goodInput({ client: client({ status: 'archived', logoUrl: '' }), sections: [], date: '2026-10-12' }));
    assert.deepEqual(rows.map((row) => row.level), [...rows.map((row) => row.level)].sort((a, b) => ['blocker', 'warning', 'pass'].indexOf(a) - ['blocker', 'warning', 'pass'].indexOf(b)));
    assert.match(blockedReason(rows), /^Fix these first: .*Client.*Live activities/);
    assert.match(blockedReason(rows.filter((row) => row.id === 'client')), /^Fix this first: Client\.$/);
  });
});

describe('switching away from a live client', () => {
  const alpha = client();
  const beta = client({ id: 'c-b', name: 'Beta' });
  const live = { live: true, session: { id: 'alpha-2026-10-11', date: '2026-10-11', clientId: 'c-a' }, client: alpha };

  it('asks only when a different session is live and people have joined it', () => {
    assert.equal(needsSwitchConfirmation({ status: live, participants: 3, targetSessionId: 'beta-2026-10-11' }), true);
    assert.equal(needsSwitchConfirmation({ status: live, participants: 0, targetSessionId: 'beta-2026-10-11' }), false);
    assert.equal(needsSwitchConfirmation({ status: live, participants: 3, targetSessionId: 'alpha-2026-10-11' }), false, 'the same session again');
    assert.equal(needsSwitchConfirmation({ status: { live: false, session: null }, participants: 3, targetSessionId: 'beta-2026-10-11' }), false);
  });

  it('names the client and the count, and says what an open participant page does, no more', () => {
    const dialog = switchDialog({ from: alpha, to: beta, participants: 12, fromSession: live.session, date: '2026-10-11' });
    assert.equal(dialog.title, 'Switch from Alpha to Beta?');
    assert.equal(dialog.lead, 'Alpha is live now with 12 participants.');
    const text = dialog.points.join(' ');
    assert.match(text, /within about 25 seconds for someone on Welcome or the Activities hub/);
    assert.match(text, /within about a minute and a half for someone with a question on screen/);
    assert.match(text, /Beta Welcome screen, in that client's colours/);
    assert.match(text, /partway through an activity is taken out of it/);
    assert.match(text, /Answers already saved stay in the Alpha session and in its results/);
    assert.match(text, /not ended/);
    assert.match(text, /codes for Alpha that nobody has scanned yet stop working/);
    assert.match(switchDialog({ from: alpha, to: beta, participants: 1, fromSession: live.session, date: DAY }).lead, /1 participant\./);
    assert.equal(dialog.confirm, 'Switch to Beta');
    const sameClient = switchDialog({ from: alpha, to: alpha, participants: 2, fromSession: live.session, date: '2026-10-12' });
    assert.equal(sameClient.title, 'Switch Alpha to 2026-10-12?');
    assert.match(sameClient.lead, /The Alpha session for 2026-10-11 is live now with 2 participants/);
    assert.doesNotMatch(switchDialog({ from: client({ name: "Domino's" }), to: beta, participants: 1, fromSession: live.session, date: DAY }).points.join(' '), /'s's/, 'no doubled possessive');
  });

  it('the participant page really does what the confirmation says (read from its source, not guessed)', async () => {
    const app = await readFile(path.join(ROOT, 'migration/src/App.svelte'), 'utf8');
    // How often, and when not: lib/common/poll-schedule.js decides the wait, lib/common/page-watch.ts the rest, App.svelte what is checked.
    const schedule = await readFile(path.join(ROOT, 'migration/src/lib/common/poll-schedule.js'), 'utf8');
    assert.match(schedule, /idlePerMinute: 3,/, 'a waiting page checks 3 times a minute (every 20 seconds), so "within about 25 seconds" holds (20 s plus up to 20% jitter)');
    assert.match(schedule, /questionPerMinute: 1,/, 'a page with a question on screen checks once a minute, so "about a minute and a half" holds');
    assert.match(schedule, /jitter: 0\.2,/);
    assert.match(app, /createPageWatcher\(\{[\s\S]*mode: \(\) => modeOf\(router\.location\)/, 'the page watches through the one timer, by what is on screen');
    assert.match(app, /enabled: \(\) => !\(previewId \|\|/, 'a preview page, which shows no live session, never checks');
    const watcher = await readFile(path.join(ROOT, 'migration/src/lib/common/page-watch.ts'), 'utf8');
    assert.match(watcher, /document\.hidden/, 'a hidden page does not check');
    assert.match(watcher, /visibilitychange', onVisibility/, 'and checks as soon as it comes back');
    assert.match(app, /async function followFacilitator[\s\S]*clearTrack\(\);[\s\S]*navigateTo\('\/welcome'\)/, 'it drops the visit and lands on Welcome');
    // (Prompt 72, the owner's decision of 18 Dec 2026: many sessions are live at once. Until then: "a visit is dropped when the active session
    // is no longer its own", read from the one pointer. Another session going live is nothing to this page now; a visit starts again only
    // when its OWN session is taken off live. The confirmation whose words this test checks goes with Phase 4 of that prompt.)
    assert.match(app, /else if \(track && sessionOffLive\(session\)\) \{[\s\S]{0,260}void restoreParticipant\(\);/, 'a visit starts again when its own session is taken off live');
    assert.doesNotMatch(app, /activeSessionId/, 'and the page reads no pointer');
    const cache = await readFile(path.join(ROOT, 'migration/src/lib/participant/experience.svelte.ts'), 'utf8');
    assert.match(cache, /export (const|function) isStale/, 'a page with no visit follows too');
  });
});

describe('clients', () => {
  const clients = [
    client({ id: 'c-kroger', name: 'Kroger', slug: 'kroger' }),
    client({ id: 'c-old', name: 'Older Co.', slug: undefined }), // no slug: sessionIdFor() falls back to the name
  ];

  it('a slug is a to z, 0 to 9 and single hyphens, and unique among every client, archived or not', () => {
    const check = (slug, editingId = null) => slugProblem(slug, { api: ds, clients, editingId });
    assert.equal(check('domino-s-2'), '');
    assert.equal(check('x'.repeat(40)), '');
    assert.match(check(''), /Enter a slug/);
    assert.match(check('x'.repeat(41)), /40 characters/);
    for (const bad of ['Kroger', 'kroger_2', '-kroger', 'kroger-', 'kro--ger', 'kro ger', "domino's", 'ünï']) assert.match(check(bad), /Use a to z/, bad);
    assert.match(check('kroger'), /Kroger already uses this slug/);
    assert.equal(check('kroger', 'c-kroger'), '', 'a client may keep its own slug');
    assert.match(check('older-co'), /Older Co\. already uses this slug/, 'a client with no slug uses the one its name makes');
    assert.equal(SLUG_PATTERN.test('a-b-c'), true);
    assert.equal(effectiveSlug(ds, clients[1]), 'older-co');
  });

  it('the form needs a name and a good slug', () => {
    const form = { name: 'Beta', slug: 'beta', eventTitle: '', eventSubtitle: '', welcomeLine: '' };
    assert.deepEqual(clientProblems(form, { api: ds, clients }), {});
    assert.match(clientProblems({ ...form, name: '  ' }, { api: ds, clients }).name, /Enter the client name/);
    assert.match(clientProblems({ ...form, slug: 'Bad Slug' }, { api: ds, clients }).slug, /Use a to z/);
    assert.equal(defaultEventTitle("Domino's"), "DOMINO'S TRIVIA NIGHT");
    assert.equal(defaultEventTitle('  '), '');
  });

  it('a new client gets the default palette in the Phase 4 shape, at ThemeVersion 1', () => {
    const { theme, themeVersion } = themeForSave(null, { name: 'Beta', slug: 'beta', eventTitle: 'BETA TRIVIA NIGHT', eventSubtitle: 'Sub', welcomeLine: '' });
    assert.equal(themeVersion, 1);
    assert.deepEqual(Object.keys(theme).sort(), ['accent', 'assets', 'copy', 'primary', 'tokens', 'version']);
    assert.equal(theme.version, 1);
    assert.equal(theme.primary, '#045BCC');
    assert.deepEqual(theme.tokens, deriveTheme('#045BCC').tokens, 'the default Deloitte blue, from deriveTheme');
    assert.deepEqual(theme.copy, { eventTitle: 'BETA TRIVIA NIGHT', eventSubtitle: 'Sub', welcomeLine: '', logoText: 'Beta' });
    const resolved = resolveClientTheme({ name: 'Beta', theme, themeVersion });
    assert.equal(resolved.source, 'stored');
    assert.equal(resolved.copy.eventTitle, 'BETA TRIVIA NIGHT');
    assert.equal(resolved.copy.welcomeLine, 'Welcome to the Beta experience.', 'an empty welcome line falls back to the default words');
  });

  it("an edit keeps the client's palette, accent and pictures, takes the new words, and bumps the version", () => {
    const existing = {
      name: 'Domino\'s', themeVersion: 3,
      theme: { version: 3, primary: '#0B648F', accent: '#E21737', tokens: {}, assets: { hero: null, logo: '/dom.png', background: null, tile: null }, copy: { eventTitle: 'OLD', eventSubtitle: '', welcomeLine: '', logoText: "Domino's" } },
    };
    const { theme, themeVersion } = themeForSave(existing, { name: "Domino's Pizza", slug: 'dominos', eventTitle: 'NEW', eventSubtitle: 'Sub', welcomeLine: 'Hello' });
    assert.equal(themeVersion, 4);
    assert.equal(theme.version, 4);
    assert.equal(theme.primary, '#0B648F');
    assert.equal(theme.accent, '#E21737');
    assert.equal(theme.assets.logo, '/dom.png');
    assert.deepEqual(theme.tokens, deriveTheme('#0B648F', '#E21737').tokens);
    assert.deepEqual(theme.copy, { eventTitle: 'NEW', eventSubtitle: 'Sub', welcomeLine: 'Hello', logoText: "Domino's Pizza" }, 'the plate text followed the name, because it was the name');
    const custom = themeForSave({ ...existing, theme: { ...existing.theme, copy: { ...existing.theme.copy, logoText: 'DOM' } } }, { name: 'X', slug: 'x', eventTitle: '', eventSubtitle: '', welcomeLine: '' });
    assert.equal(custom.theme.copy.logoText, 'DOM', 'a plate text somebody chose is left alone');
    assert.deepEqual(formOf(existing), { name: "Domino's", slug: '', eventTitle: 'OLD', eventSubtitle: '', welcomeLine: '' });
  });

  it('the list derives its columns from existing data: status, activities, last live date, live now, slug lock', () => {
    const rows = clientRows({
      clients: [client({ id: 'c-b', name: 'Beta', status: 'archived' }), client()],
      sessions: [{ id: 'a1', clientId: 'c-a', date: '2026-09-01' }, { id: 'a2', clientId: 'c-a', date: '2026-10-11' }],
      sections: [section(), section({ id: 's2', enabled: false }), section({ id: 's3', clientId: 'c-b' })],
      liveClientId: 'c-a',
    });
    assert.deepEqual(rows.map((row) => row.client.name), ['Alpha', 'Beta']);
    assert.deepEqual(rows[0], { client: rows[0].client, archived: false, activities: 2, liveActivities: 1, lastLive: '2026-10-11', liveNow: true, sessionCount: 2, slugLocked: true });
    assert.deepEqual([rows[1].archived, rows[1].activities, rows[1].lastLive, rows[1].liveNow, rows[1].slugLocked], [true, 1, null, false, false]);
  });
});

describe('colours', () => {
  it('every text pair on the admin page is at least 4.5:1', async () => {
    const css = await readFile(path.join(ROOT, 'migration/src/styles/admin/tokens.css'), 'utf8');
    const value = resolver(css); // (Prompt 41: the names are aliases of the palette; a value follows its var() chain)
    const pairs = [
      ['adm-ink', 'adm-bg'], ['adm-ink', 'adm-card'], ['adm-muted', 'adm-bg'], ['adm-muted', 'adm-card'],
      ['adm-ok-ink', 'adm-ok-bg'], ['adm-warn-ink', 'adm-warn-bg'], ['adm-bad-ink', 'adm-bad-bg'], ['adm-idle-ink', 'adm-idle-bg'],
    ];
    for (const [ink, ground] of pairs) {
      assert.ok(value(ink) && value(ground), `${ink} and ${ground} are defined`);
      assert.ok(contrastRatio(value(ink), value(ground)) >= 4.5, `${ink} on ${ground}: ${contrastRatio(value(ink), value(ground)).toFixed(2)}`);
    }
    // White text on the primary button, and on the navy bar.
    const action = deriveTheme('#045BCC').tokens['--action'];
    assert.ok(contrastRatio('#ffffff', action) >= 4.5, `white on ${action}`);
    assert.ok(contrastRatio('#ffffff', value('adm-bar')) >= 4.5);
  });

  // Prompt 31: the Deloitte look's tokens. Text pairs are held to 4.5:1; an icon, check mark or underline that
  // carries meaning to 3:1 against its surface. Lime and sky are never text, so they appear only as marks.
  const DELOITTE_TEXT = [
    ['adm-text', 'adm-wash'], ['adm-text', 'adm-card'], ['adm-text', 'adm-green-wash'], ['adm-text', 'adm-teal-wash'],
    ['adm-text-muted', 'adm-wash'], ['adm-text-muted', 'adm-card'], ['adm-text-muted', 'adm-green-wash'],
    ['adm-deep', 'adm-card'], ['adm-deep', 'adm-wash'], ['adm-deep', 'adm-green-wash'],
    ['adm-teal', 'adm-card'], ['adm-teal', 'adm-teal-wash'], ['adm-link', 'adm-card'], ['adm-link', 'adm-wash'],
    ['adm-on-deep', 'adm-green'], ['adm-on-deep', 'adm-teal'], ['adm-on-deep', 'adm-deep'], ['adm-on-deep', 'adm-bar-black'],
    ['adm-text', 'adm-lime'],
  ];
  const DELOITTE_MARKS = [
    ['adm-green', 'adm-card'], ['adm-green', 'adm-wash'], ['adm-green', 'adm-green-wash'], ['adm-teal', 'adm-teal-wash'],
    ['adm-deep', 'adm-card'], ['adm-lime', 'adm-bar-black'],
  ];
  function lookFailures(css) {
    const value = resolver(css);
    const failures = [];
    for (const [pairs, least] of [[DELOITTE_TEXT, 4.5], [DELOITTE_MARKS, 3]]) {
      for (const [ink, ground] of pairs) {
        if (!value(ink) || !value(ground)) { failures.push(`${ink} or ${ground} is not defined`); continue; }
        const ratio = contrastRatio(value(ink), value(ground));
        if (ratio < least) failures.push(`${ink} on ${ground}: ${ratio.toFixed(2)} (needs ${least})`);
      }
    }
    return failures;
  }

  it('the Deloitte look: every text pair is at least 4.5:1, every mark that carries meaning at least 3:1', async () => {
    const css = await readFile(path.join(ROOT, 'migration/src/styles/admin/tokens.css'), 'utf8');
    assert.deepEqual(lookFailures(css), []);
  });

  // Prompt 32: the role chip in the black bar, its initials badge, the "Ends" word, the popover and the welcome strip. Each pair is a token pair, and
  // the two components write no colour of their own (no hex, rgb or named colour: only var(--adm-*) and currentColor).
  const IDENTITY_TEXT = [
    ['adm-on-deep', 'adm-bar-black'], // the chip's name and role line
    ['adm-text', 'adm-lime'], // the initials
    ['adm-text', 'adm-green-wash'], // the "Ends 12 Dec" word, and the strip's sentence
    ['adm-ink', 'adm-card'], // the strip's buttons
    ['adm-text', 'adm-card'], ['adm-text-muted', 'adm-card'], // the popover
    // (Prompt 56, design page 4: the initials on their disc, the role line in the primary, the table's quieter words on its band.)
    ['adm-bar-text-active', 'adm-avatar'], ['adm-primary', 'adm-surface'], ['adm-muted', 'adm-surface-2'],
  ];
  it('the chip, the "Ends" word and the strip\'s words and buttons are at least 4.5:1 on their surfaces', async () => {
    const css = await readFile(path.join(ROOT, 'migration/src/styles/admin/tokens.css'), 'utf8');
    const value = resolver(css);
    for (const [ink, ground] of IDENTITY_TEXT) {
      assert.ok(value(ink) && value(ground), `${ink} and ${ground} are defined`);
      assert.ok(contrastRatio(value(ink), value(ground)) >= 4.5, `${ink} on ${ground}: ${contrastRatio(value(ink), value(ground)).toFixed(2)}`);
    }
    for (const file of ['IdentityChip.svelte', 'WelcomeStrip.svelte']) {
      const style = /<style>([\s\S]*)<\/style>/.exec(await readFile(path.join(ROOT, 'migration/src/admin', file), 'utf8'))?.[1] ?? '';
      assert.ok(style, `${file} has its styles`);
      assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*(?:white|black)\b/i, `${file}: a colour of its own`);
      const used = [...style.matchAll(/var\(--(adm-[a-z-]+)\)/g)].map((match) => match[1]);
      for (const token of used) assert.ok(value(token), `${file}: --${token} is a colour of styles/admin/tokens.css`);
    }
  });

  // Prompt 33: the main action, the fold, the switches, the icon buttons, the breadcrumb, Guests and QR's steps and Content's two parts. Words are
  // held to 4.5:1 and marks (an icon, a track, a segment's line) to 3:1, and the new components write no colour of their own: only the tokens,
  // currentColor, and the system colours of forced-colors mode.
  const EXPLAINS_TEXT = [
    ['adm-on-deep', 'adm-green'], // the main action; a switch that is on
    ['adm-on-deep', 'adm-deep'], // Content's chosen part; a done step's mark
    ['adm-text', 'adm-card'], ['adm-text-muted', 'adm-card'], // a part not chosen, with its meaning
    ['adm-link', 'adm-card'], ['adm-link', 'adm-bg'], // Show and Hide; the breadcrumb on a card and on the page
    ['adm-muted', 'adm-card'], // a fold's count; a switch's reason
    ['adm-text', 'adm-green-wash'], // "Do this now"
    ['adm-on-deep', 'adm-bar-black'], // a tooltip
  ];
  const EXPLAINS_MARKS = [['adm-deep', 'adm-card'], ['adm-deep', 'adm-bg'], ['adm-green', 'adm-card'], ['adm-muted', 'adm-card']];
  it('the fold, the switches, the icon buttons, the breadcrumb, the steps and the two parts pass on their surfaces, with no colour of their own', async () => {
    const css = await readFile(path.join(ROOT, 'migration/src/styles/admin/tokens.css'), 'utf8');
    const value = resolver(css);
    for (const [pairs, least] of [[EXPLAINS_TEXT, 4.5], [EXPLAINS_MARKS, 3]]) {
      for (const [ink, ground] of pairs) {
        assert.ok(value(ink) && value(ground), `${ink} and ${ground} are defined`);
        assert.ok(contrastRatio(value(ink), value(ground)) >= least, `${ink} on ${ground}: ${contrastRatio(value(ink), value(ground)).toFixed(2)}`);
      }
    }
    for (const file of ['Icon.svelte', 'ui/Fold.svelte', 'IconButton.svelte', 'RoleSwitch.svelte', 'ui/Breadcrumb.svelte']) {
      const source = await readFile(path.join(ROOT, 'migration/src/admin', file), 'utf8');
      const style = /<style>([\s\S]*)<\/style>/.exec(source)?.[1] ?? '';
      assert.ok(style, `${file} has its styles`);
      assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*(?:white|black)\b/i, `${file}: a colour of its own`);
      const used = [...style.matchAll(/var\(--(adm-[a-z-]+)\)/g)].map((match) => match[1]);
      // (Prompt 41: the focus ring's glow is the accent at 35%, a token written as rgb() in styles/admin/tokens.css. Prompt 52, Phase 8: a
      // size of that file, such as the design's 36 px control, is no colour; a token is either.)
      const size = (token) => new RegExp(`--${token}:\\s*\\d+px;`).test(css);
      for (const token of used) assert.ok(value(token) || size(token) || (token === 'adm-accent-glow' && css.includes('--adm-accent-glow: rgb(')), `${file}: --${token} is a colour or a size of styles/admin/tokens.css`);
    }
  });

  it('the Deloitte look fails when a text pair is set to 4.4:1', async () => {
    const css = await readFile(path.join(ROOT, 'migration/src/styles/admin/tokens.css'), 'utf8');
    // #787878 on white is 4.42:1.
    // (Prompt 41: --adm-text-muted is an alias of --adm-neutral-strong, so the palette's colour is the one weakened.)
    const weakened = css.replace(/--adm-neutral-strong:\s*#[0-9a-f]{6}/i, '--adm-neutral-strong: #787878');
    assert.notEqual(weakened, css);
    assert.ok(lookFailures(weakened).some((failure) => failure.startsWith('adm-text-muted on adm-card: 4.4')));
  });

  // Prompt 34: the exported files (the pack and the leader report) and the projected wall take the same colours. The files' hex values are written
  // once, in lib/exports/report-look.js, and must equal the tokens; the wall's words and figures are held to 7:1 on black (read from the back of a
  // room), the files' words to 4.5:1 and their marks to 3:1, and the highlighter's black words to 7.9:1 on lime.
  const tokensCss = () => readFile(path.join(ROOT, 'migration/src/styles/look-tokens.css'), 'utf8');
  const look = () => import('../../migration/src/lib/exports/report-look.js');

  it('the files\' colours equal the admin tokens they are named after', async () => {
    const css = await tokensCss();
    const { LOOK, LOOK_TOKENS } = await look();
    const value = (name) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css)?.[1]?.toUpperCase();
    assert.deepEqual(Object.keys(LOOK).sort(), Object.keys(LOOK_TOKENS).sort());
    for (const [key, token] of Object.entries(LOOK_TOKENS)) assert.equal(LOOK[key], value(token), `${key} is --${token}`);
  });

  it('the wall\'s words and figures are 7:1 on black, the files\' words 4.5:1 and marks 3:1, the highlighter 7.9:1', async () => {
    const { LOOK, lookFailures: fileFailures, WALL_PAIRS, HIGHLIGHT_PAIR } = await look();
    assert.deepEqual(fileFailures(LOOK), []);
    assert.ok(WALL_PAIRS.some(([ink, ground]) => ink === 'lime' && ground === 'black'), 'lime figures on black are held');
    assert.ok(contrastRatio(LOOK[HIGHLIGHT_PAIR[0]], LOOK[HIGHLIGHT_PAIR[1]]) >= 7.9);
  });

  it('the light wall: its words 7:1 on white, its hero figures 4.5:1 (they are 96 px and more)', async () => {
    const { LOOK, LIGHT_WALL_PAIRS } = await look();
    for (const [ink, ground, least] of LIGHT_WALL_PAIRS) assert.ok(contrastRatio(LOOK[ink], LOOK[ground]) >= least, `${ink} on ${ground}`);
    assert.deepEqual(LIGHT_WALL_PAIRS.map(([ink, ground]) => `${ink} on ${ground}`), ['text on page', 'deep on page', 'link on page']);
  });

  it('the checks fail when a file pair is set to 4.4:1 and when a wall pair is set under 7:1', async () => {
    const { LOOK, lookFailures: fileFailures } = await look();
    // #787878 on white is 4.42:1; #3c8f0f on black is 5.13:1 (a pass on white paper's rule, not on the wall's).
    assert.ok(fileFailures({ ...LOOK, textMuted: '#787878' }).some((failure) => failure.startsWith('textMuted on page: 4.4')));
    assert.ok(fileFailures({ ...LOOK, lime: '#3C8F0F' }).includes('lime on black: 5.13 (needs 7)'));
  });

  it('the wall is flat black: no gradient, no colour of its own beside the tokens', async () => {
    for (const file of ['LiveDisplay.svelte', 'LiveStage.svelte', 'LiveHead.svelte']) {
      const style = /<style>([\s\S]*)<\/style>/.exec(await readFile(path.join(ROOT, 'migration/src/admin', file), 'utf8'))?.[1] ?? '';
      assert.doesNotMatch(style, /gradient\(|#000102/i, `${file}: the wall's old gradient or near-black`);
    }
  });
});

