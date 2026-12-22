// Prompt 72, Phase 5: Setup's Live sessions card. Its rules as plain JS (lib/setup/live-sessions.js: the rows, the health checks, the limit's
// words and the Overview's line) and its reads and writes on the mocked SharePoint: the card is read in two requests however many sessions are
// live, Stop live writes one column of one session and ends nothing, End ends that session only, and the limit is one column of the settings item.
// Run: node --test scripts/test-setup-live.js (also part of npm test).
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import {
  LIMIT_RULE, LIMIT_WORDS, endLiveSession, limitOf, liveChecks, liveLine, liveRows, readLive, saveLimit, stopWords,
} from '../migration/src/lib/setup/live-sessions.js';
import { clearLiveSession } from '../migration/src/lib/setup/session-tools.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const NOW = Date.parse('2026-12-18T10:00:00Z');
/** The local day it is run on: a session made live in the data layer is live until the end of today, and the old setting's check asks about today's sessions. */
const DAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const CLIENTS = [{ id: 'c-kroger', name: 'Kroger' }, { id: 'c-dominos', name: "Domino's" }];
const live = (since, until) => ({ isLive: true, liveSince: since, liveUntil: until });
const SESSIONS = [
  { id: 's-morning', clientId: 'c-kroger', date: '2026-12-18', status: 'in-progress', title: 'Morning', ...live('2026-12-18T09:05:00Z', '2026-12-18T23:59:59Z') },
  { id: 's-demo', clientId: 'c-dominos', date: '2026-12-18', status: 'not-started', title: 'Demo', ...live('2026-12-18T09:30:00Z', '2026-12-18T23:59:59Z') },
  { id: 's-old', clientId: 'c-kroger', date: '2026-12-16', status: 'in-progress', title: 'Tuesday', ...live('2026-12-16T09:00:00Z', '2026-12-16T23:59:59Z') },
  { id: 's-done', clientId: 'c-dominos', date: '2026-12-17', status: 'completed', title: 'Wrapped', ...live('2026-12-17T09:00:00Z', '2026-12-17T23:59:59Z') },
];

describe('the Live sessions card, as rules (Prompt 72, Phase 5)', () => {
  it('a row for every session marked live: live first (newest first), then left open, then ended ones still marked', () => {
    const rows = liveRows({ sessions: SESSIONS, clients: CLIENTS, counts: { 's-morning': 6, 's-demo': 0 }, now: NOW, timeZone: 'UTC' });
    assert.deepEqual(rows.map((row) => [row.id, row.state]), [['s-demo', 'Live'], ['s-morning', 'Live'], ['s-old', 'Left open'], ['s-done', 'Ended, still marked live']]);
    const morning = rows[1];
    assert.equal(morning.clientName, 'Kroger');
    assert.equal(morning.title, 'Morning');
    assert.equal(morning.since, '18 Dec 2026, 09:05');
    assert.equal(morning.until, '18 Dec 2026, 23:59');
    assert.equal(morning.participants, '6 participants');
    assert.equal(rows[0].participants, '0 participants');
    assert.equal(rows[2].participants, '', 'a count that was not read is not shown as a number');
    assert.equal(morning.mayEnd, true);
    assert.equal(rows[3].mayEnd, false, 'an ended session is only stopped');
  });

  it('the health checks: left open, ended but marked live, and the old setting naming a session that is not marked live', () => {
    const checks = liveChecks({ sessions: SESSIONS, clients: CLIENTS, now: NOW, today: '2026-12-18', timeZone: 'UTC' });
    assert.deepEqual(checks.map((check) => check.kind), ['left-open', 'ended-live']);
    assert.equal(checks[0].words, 'Left open: Kroger, Tuesday was live until 16 Dec 2026, 23:59 and takes no guests now. End it, or stop it.');
    assert.equal(checks[1].words, "Domino's, Wrapped has ended but is still marked live. Stop it.");
    const pointed = { id: 's-later', clientId: 'c-kroger', date: '2026-12-18', status: 'not-started', title: 'Afternoon' };
    const [check] = liveChecks({ sessions: [], clients: CLIENTS, pointer: pointed, now: NOW, today: '2026-12-18' });
    assert.equal(check.kind, 'pointer');
    assert.equal(check.words, 'The setting older versions used names Kroger, Afternoon as live, but that session is not live. If guests should be in it, go live with it from Today.');
    for (const quiet of [null, { ...pointed, status: 'completed' }, { ...pointed, date: '2026-12-17' }, { ...pointed, ...live('2026-12-18T09:00:00Z', '2026-12-18T23:59:59Z') }]) {
      assert.deepEqual(liveChecks({ sessions: [], clients: CLIENTS, pointer: quiet, now: NOW, today: '2026-12-18' }), [], JSON.stringify(quiet));
    }
    assert.deepEqual(liveChecks({ sessions: SESSIONS.slice(0, 2), clients: CLIENTS, now: NOW, today: '2026-12-18' }), []);
  });

  it('the limit: a whole number from 1 to 30, said in the data layer\'s own words', () => {
    assert.equal(LIMIT_WORDS, 'The most sessions that can be live at once.');
    assert.equal(LIMIT_RULE, 'The limit of live sessions is a whole number from 1 to 30.');
    assert.deepEqual(limitOf('12'), { value: 12, problem: '' });
    assert.deepEqual(limitOf(' 1 '), { value: 1, problem: '' });
    assert.deepEqual(limitOf(30), { value: 30, problem: '' });
    for (const bad of ['', '0', '31', '2.5', 'ten', '-3']) assert.deepEqual(limitOf(bad), { value: null, problem: LIMIT_RULE }, bad);
  });

  it('the Overview\'s line: not read, none, one with when it went live, several counted, and those left open', () => {
    const rows = liveRows({ sessions: SESSIONS, clients: CLIENTS, counts: {}, now: NOW, timeZone: 'UTC' });
    assert.equal(liveLine(null), 'Not read yet. Press Refresh.');
    assert.equal(liveLine([]), 'None');
    assert.equal(liveLine([rows[1]]), 'Kroger, Morning, live since 18 Dec 2026, 09:05');
    assert.equal(liveLine(rows.slice(0, 2)), "2 sessions live: Domino's, Demo; Kroger, Morning");
    assert.equal(liveLine(rows), "2 sessions live: Domino's, Demo; Kroger, Morning. 1 left open: Kroger, Tuesday. 1 ended but still marked live: Domino's, Wrapped");
    assert.equal(liveLine([rows[2]]), 'None live. 1 left open: Kroger, Tuesday');
  });

  it('what Stop live says it will do, before it does it', () => {
    assert.equal(stopWords({ clientName: 'Kroger', title: 'Morning' }),
      'Kroger, Morning stops taking guests. Nothing is ended or deleted: its answers and guest codes stay, and a Producer can go live with it again from Today.');
  });
});

describe('the Live sessions card on the mocked SharePoint (Prompt 72, Phase 5)', () => {
  let fake;
  let ids;
  beforeEach(async () => {
    fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await seedPack(ds, samplePack());
    const kroger = await ds.activateClient('c-kroger', DAY);
    const dominos = await ds.activateClient('c-dominos', DAY);
    ids = [kroger.session.id, dominos.session.id];
    await ds.beginVisit(crypto.randomUUID(), ids[0], 'c-kroger');
    await ds.beginVisit(crypto.randomUUID(), ids[0], 'c-kroger');
    await ds.provisionQrToken('c-kroger', ids[0]);
    fake.reset();
  });
  after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

  const topLevel = () => fake.requests.filter((entry) => !entry.batched);

  it('the card is read in two requests, whether two sessions are live or ten: the live sessions, then every count together', async () => {
    const found = await readLive();
    assert.deepEqual(found.rows.map((row) => row.id).sort(), [...ids].sort());
    assert.equal(found.rows.find((row) => row.id === ids[0]).participants, '2 participants');
    assert.equal(found.rows.find((row) => row.id === ids[1]).participants, '0 participants');
    assert.equal(found.limit, 10);
    assert.deepEqual(found.checks, []);
    assert.equal(topLevel().length, 2, topLevel().map((entry) => entry.path).join('\n'));
    assert.ok(fake.requests.filter((entry) => entry.batched && entry.list === 'sessions').every((entry) => /IsLive eq 1/.test(decodeURIComponent(entry.path))), 'only the sessions marked live are read');
    for (let n = 0; n < 8; n += 1) {
      fake.add('sessions', { AppId: `extra-${n}`, Title: `extra-${n}`, ClientId: 'c-kroger', SessionDate: '2026-12-18T00:00:00Z', Status: 'not-started', IsLive: true, LiveSince: '2026-12-18T08:00:00Z', LiveUntil: '2999-12-31T23:59:59Z' });
    }
    fake.reset();
    assert.equal((await readLive()).rows.length, 10);
    assert.equal(topLevel().length, 2, 'never a request for each live session');
  });

  it('with nothing live the card is one request', async () => {
    await ds.stopLive(ids[0]);
    await ds.stopLive(ids[1]);
    fake.reset();
    const found = await readLive();
    assert.deepEqual(found.rows, []);
    assert.equal(topLevel().length, 1);
  });

  it('Stop live: one column of that session, nothing ended, its codes and the other session untouched', async () => {
    await clearLiveSession(ids[0]);
    assert.deepEqual(fake.writes().map((entry) => entry.list), ['sessions']);
    const stopped = await ds.getSession(ids[0]);
    assert.equal(stopped.isLive, false);
    assert.notEqual(stopped.status, 'completed');
    assert.equal((await ds.listQrTokens()).filter((code) => code.sessionId === ids[0] && !code.used).length, 1, 'its unused code still works when it goes live again');
    assert.equal((await ds.getSession(ids[1])).isLive, true);
    assert.equal((await ds.getAppSettings()).activeSessionId ?? '', '', 'the settings item is not written');
  });

  it('End: that session ends and comes off live, and only its own codes expire', async () => {
    await ds.provisionQrToken('c-dominos', ids[1]);
    fake.reset();
    await endLiveSession(ids[0]);
    const ended = await ds.getSession(ids[0]);
    assert.equal(ended.status, 'completed');
    assert.equal(ended.isLive, false);
    assert.equal((await ds.getSession(ids[1])).isLive, true);
    assert.equal((await ds.listQrTokens()).filter((code) => code.sessionId === ids[1] && !code.used).length, 1);
  });

  it('the limit: one column of the settings item; a number out of range is refused before anything is sent', async () => {
    await saveLimit(3);
    assert.deepEqual(fake.writes().map((entry) => entry.list), ['appsettings']);
    assert.equal((await readLive()).limit, 3);
    fake.reset();
    await assert.rejects(() => saveLimit(31), new RegExp(LIMIT_RULE.replace(/\./g, '\\.')));
    assert.equal(fake.writes().length, 0);
  });

  it('the old setting naming a session that is not live is found, in the same two requests', async () => {
    await ds.stopLive(ids[1]);
    await ds.updateAppSettings({ activeSessionId: ids[1], activeClientId: 'c-dominos' }); // (as an older version left it)
    fake.reset();
    const found = await readLive();
    assert.deepEqual(found.checks.map((check) => check.kind), ['pointer']);
    assert.match(found.checks[0].words, /^The setting older versions used names Domino's, /);
    assert.equal(topLevel().length, 2);
  });
});
