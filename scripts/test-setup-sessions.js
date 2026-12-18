// Prompt 50, Phase B: Setup's Sessions (Manage). The browser's rules as plain JS (lib/setup/sessions-browser.js: each session's stage, the rows, search,
// filters and order, the counts of a page of rows, and the quick filters that preselect), and its reads and writes on the mocked SharePoint
// (lib/setup/session-tools.js, composed from the data service's calls): the index in one request, the counts of a page in grouped reads (never one a
// session), deleting several sessions through Results' own Delete session (lib/admin/session-delete.js) with only their items going, a 403 that stops
// the run with the list's words, a run stopped part way and run again, a live session stopped (its own row; the settings item stays), and the unused guest codes
// of ended sessions expired (nothing deleted).
// Run: node --test scripts/test-setup-sessions.js (also part of npm test).
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import { SESSION_OWNED } from '../migration/src/lib/admin/session-delete.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import {
  QUICK, STAGES, countsFrom, cutoffOf, filterRows, quickMatch, sessionRows, stageOf,
} from '../migration/src/lib/setup/sessions-browser.js';
import {
  clearLiveSession, expireCodes, previewExpiry, previewSessionDelete, readSessionCounts, readSessionsIndex, runSessionDelete,
} from '../migration/src/lib/setup/session-tools.js';
import { createSharePointFake } from './sharepoint-fake.js';
import { LIVE_ROW, liveAt } from './live-fixture.js';

const realFetch = globalThis.fetch;
const FAST = { gapMs: 0 };

// ---- The rules --------------------------------------------------------------------------------------------------------------------------------

const CLIENTS = [{ id: 'c-kroger', name: 'Kroger' }, { id: 'c-dominos', name: "Domino's" }];
const SESSIONS = [
  { id: 'kroger-2026-12-01', clientId: 'c-kroger', date: '2026-12-01', status: 'completed', title: 'kroger-2026-12-01' },
  { id: 'kroger-2024-01-10', clientId: 'c-kroger', date: '2024-01-10', status: 'completed', title: 'Dry run' },
  { id: 'dominos-2026-12-08', clientId: 'c-dominos', date: '2026-12-08', status: 'in-progress', startTime: '09:00', title: 'Morning' },
  { id: 'dominos-2026-11-02', clientId: 'c-dominos', date: '2026-11-02', status: 'not-started', title: 'Planned' },
  { id: 'dominos-2026-12-20', clientId: 'c-dominos', date: '2026-12-20', status: 'not-started', title: 'Later' },
  { id: 'kroger-2026-10-05', clientId: 'c-kroger', date: '2026-10-05', status: 'in-progress', title: 'Left open' },
];
const LIVE = 'dominos-2026-12-08';
// (Prompt 72: whether a session is live is on its own row; these rules used to be handed the id the settings item named.)
const ROWS = liveAt(SESSIONS, LIVE);
const TODAY = '2026-12-08';

describe('the sessions, as rows (Prompt 50, Phase B)', () => {
  it('a stage in a word: Live (its own row says so), Left open past its day, Ended, Upcoming, and Not ended for one in progress that is not live', () => {
    assert.deepEqual(STAGES, { live: 'Live', left: 'Left open', ended: 'Ended', upcoming: 'Upcoming', open: 'Not ended' });
    assert.equal(stageOf(ROWS[2]), 'live');
    assert.equal(stageOf(ROWS[0]), 'ended');
    assert.equal(stageOf(ROWS[3]), 'upcoming');
    assert.equal(stageOf(ROWS[5]), 'open');
    assert.equal(stageOf({ ...SESSIONS[5], isLive: true, liveUntil: '2026-10-05T23:59:59Z' }, Date.parse('2026-12-08T10:00:00Z')), 'left', 'marked live after its day: left open');
    assert.equal(stageOf({ ...SESSIONS[0], isLive: true, liveUntil: '2999-01-01T00:00:00Z' }), 'ended', 'an ended session is never live');
    assert.equal(stageOf(liveAt(SESSIONS, [LIVE, SESSIONS[4].id])[4]), 'live', 'several can be live');
  });

  it('every session of every client, newest first, with its client\'s name and when in words; a title that is the id is none', () => {
    const rows = sessionRows(ROWS, CLIENTS);
    assert.deepEqual(rows.map((row) => row.id), ['dominos-2026-12-20', 'dominos-2026-12-08', 'kroger-2026-12-01', 'dominos-2026-11-02', 'kroger-2026-10-05', 'kroger-2024-01-10']);
    const live = rows.find((row) => row.id === LIVE);
    assert.equal(live.clientName, "Domino's");
    assert.equal(live.when, '8 Dec 2026, 09:00');
    assert.equal(live.title, 'Morning');
    assert.equal(live.stageWord, 'Live');
    assert.equal(rows.find((row) => row.id === 'kroger-2026-12-01').title, '');
    assert.equal(sessionRows([{ id: 's-x', clientId: 'c-gone', date: '2026-01-01', status: 'completed' }], CLIENTS)[0].clientName, 'c-gone', 'a client that is gone shows its id');
  });

  it('search (client, title, id, day), a client, a stage and the order, together', () => {
    const rows = sessionRows(ROWS, CLIENTS);
    assert.deepEqual(filterRows(rows, { search: 'dry' }).map((row) => row.id), ['kroger-2024-01-10']);
    assert.deepEqual(filterRows(rows, { search: 'DOMINO' }).length, 3);
    assert.deepEqual(filterRows(rows, { search: '10 jan 2024' }).map((row) => row.id), ['kroger-2024-01-10']);
    assert.deepEqual(filterRows(rows, { clientId: 'c-kroger', stage: 'ended' }).map((row) => row.id), ['kroger-2026-12-01', 'kroger-2024-01-10']);
    assert.deepEqual(filterRows(rows, { clientId: 'c-kroger', stage: 'ended', order: 'oldest' }).map((row) => row.id), ['kroger-2024-01-10', 'kroger-2026-12-01']);
    assert.equal(filterRows(rows, {}).length, rows.length);
  });

  it('a page\'s counts, from the grouped reads: iPads, iPads that saved answers, guest codes (and how many unused), and the last visit', () => {
    const counts = countsFrom(['kroger-2026-12-01', 'kroger-2024-01-10'], {
      tracks: [
        { id: 't1', sessionId: 'kroger-2026-12-01', createdAt: '2026-12-01T09:00:00Z' },
        { id: 't2', sessionId: 'kroger-2026-12-01', createdAt: '2026-12-01T09:05:00Z', lastResumedAt: '2026-12-01T11:30:00Z' },
      ],
      codes: [{ id: 'q1', sessionId: 'kroger-2026-12-01', used: true }, { id: 'q2', sessionId: 'kroger-2026-12-01', used: false }],
      answerIds: ['t2', 't-of-another-session'],
    });
    assert.deepEqual(counts['kroger-2026-12-01'], { ipads: 2, answered: 1, codes: 2, unused: 1, lastVisit: '2026-12-01T11:30:00Z' });
    assert.deepEqual(counts['kroger-2024-01-10'], { ipads: 0, answered: 0, codes: 0, unused: 0, lastVisit: null });
  });
});

describe('the quick filters (Prompt 50, Phase B)', () => {
  const rows = sessionRows(ROWS, CLIENTS);
  const counts = {
    'kroger-2026-12-01': { ipads: 3, answered: 2, codes: 2, unused: 0, lastVisit: null },
    'kroger-2024-01-10': { ipads: 1, answered: 0, codes: 0, unused: 0, lastVisit: null },
    'dominos-2026-11-02': { ipads: 0, answered: 0, codes: 0, unused: 0, lastVisit: null },
  };

  it('their words', () => {
    assert.deepEqual(Object.values(QUICK).map((quick) => quick.label), ['Ended with no answers', 'Older than...', 'Upcoming that never started and are past']);
  });

  it('Ended with no answers: the test sessions; the live one never', () => {
    assert.deepEqual(quickMatch(rows, counts, { kind: 'ended-empty', today: TODAY }), ['kroger-2024-01-10']);
  });

  it('Older than 1, 2 or 3 years, or a day: by the session\'s day; the live one never', () => {
    assert.equal(cutoffOf({ years: 2, today: TODAY }), '2024-12-08');
    assert.equal(cutoffOf({ date: '2026-11-03', today: TODAY }), '2026-11-03');
    assert.deepEqual(quickMatch(rows, counts, { kind: 'older', years: 2, today: TODAY }), ['kroger-2024-01-10']);
    assert.deepEqual(quickMatch(rows, counts, { kind: 'older', date: '2026-11-03', today: TODAY }), ['dominos-2026-11-02', 'kroger-2026-10-05', 'kroger-2024-01-10']);
    assert.deepEqual(quickMatch(sessionRows(SESSIONS.map((session) => (session.id === 'kroger-2024-01-10' ? { ...session, status: 'in-progress', ...LIVE_ROW() } : session)), CLIENTS), counts, { kind: 'older', years: 1, today: TODAY }), [], 'a live one is never picked');
  });

  it('Upcoming that never started and are past: not started, before today, no iPad', () => {
    assert.deepEqual(quickMatch(rows, counts, { kind: 'past-unstarted', today: TODAY }), ['dominos-2026-11-02']);
  });
});

// ---- On the mocked SharePoint ----------------------------------------------------------------------------------------------------------------------

const OLD = 'kroger-2024-01-10';
const ENDED = 'kroger-2026-12-01';
const LIVE_ID = 'dominos-2026-12-08';

/** Kroger's dry run of 2024 (ended, no answers, one unused code left from before End expired codes); Kroger on 1 Dec (ended, two iPads, one with
 * answers, a guest with a picture and a code); then Domino's live on 8 Dec with one iPad and an unused code. */
async function scene(fake) {
  await ds.activateClient('c-kroger', '2024-01-10');
  await ds.activateClient('c-kroger', '2026-12-01');
  // (A code made after Go live moved on, then ended as older builds did: it stayed unused.)
  fake.add('qrtokens', { AppId: 'code-old', Title: 'code-old', SessionId: OLD, ClientId: 'c-kroger', Used: false, CreatedAt: '2024-01-10T09:00:00Z' });
  await ds.updateSession(OLD, { status: 'completed', isLive: false }); // (an older build never marked a row live: Prompt 72)
  const tracks = [await ds.beginVisit(crypto.randomUUID(), ENDED, 'c-kroger'), await ds.beginVisit(crypto.randomUUID(), ENDED, 'c-kroger')];
  const section = await ds.getSection((await ds.getSession(ENDED)).sectionIds[0]);
  await ds.saveParticipantResponses({ trackId: tracks[0].id, sessionId: ENDED, clientId: 'c-kroger', responses: section.questionIds.slice(0, 2).map((questionId) => ({ questionId, answer: 'x', firstAnswer: 'x', attempts: 1, correct: null, answeredAt: '2026-12-01T10:00:00.000Z' })) });
  await ds.setSessionParticipationMode(ENDED, 'client-visit');
  const guest = await ds.createVisitor({ sessionId: ENDED, displayName: 'Ada Guest', enabled: true });
  await ds.provisionQrToken('c-kroger', ENDED, { visitorId: guest.id });
  await ds.endSession(ENDED);
  await ds.activateClient('c-dominos', '2026-12-08');
  await ds.beginVisit(crypto.randomUUID(), LIVE_ID, 'c-dominos');
  await ds.provisionQrToken('c-dominos', LIVE_ID);
  return { tracks };
}

/** How many items each list holds for a session. */
async function holding(sessionId) {
  const out = {};
  for (const { list, key } of SESSION_OWNED) out[list] = (await ds.listItemKeys(list, { [key]: sessionId })).length;
  return out;
}
const empty = Object.fromEntries(SESSION_OWNED.map(({ list }) => [list, 0]));
/** The data service with one list's deletes refused (403). */
const refusing = (list) => ({ ...ds, deleteByKey: async (name, key) => { if (name === list) throw Object.assign(new Error('refused (403)'), { status: 403 }); return ds.deleteByKey(name, key); } });

describe('Sessions on the mocked SharePoint (Prompt 50, Phase B)', () => {
  let fake;
  beforeEach(async () => {
    fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await seedPack(ds, samplePack());
    await scene(fake);
    fake.reset();
  });
  after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

  const topLevel = () => fake.requests.filter((entry) => !entry.batched);

  it('the index: every session (its index columns only, which say whether it is live) and the clients\' names, in one request', async () => {
    const index = await readSessionsIndex();
    assert.deepEqual(index.sessions.map((session) => session.id).sort(), [ENDED, OLD, LIVE_ID].sort());
    assert.deepEqual(index.sessions.filter((session) => session.isLive === true).map((session) => session.id), [LIVE_ID]);
    assert.ok(index.clients.some((client) => client.name === 'Kroger'));
    assert.equal(topLevel().length, 1, topLevel().map((entry) => entry.path).join('\n'));
    assert.ok(fake.requests.filter((entry) => entry.batched && entry.list === 'sessions').every((entry) => /\$select=/.test(decodeURIComponent(entry.path))));
  });

  it('a page\'s counts in grouped reads: two requests for the whole page, never one a session', async () => {
    const counts = await readSessionCounts([ENDED, OLD, LIVE_ID]);
    assert.deepEqual({ ...counts[ENDED], lastVisit: null }, { ipads: 2, answered: 1, codes: 1, unused: 0, lastVisit: null });
    assert.deepEqual(counts[OLD], { ipads: 0, answered: 0, codes: 1, unused: 1, lastVisit: null });
    assert.equal(counts[LIVE_ID].ipads, 1);
    assert.ok(counts[ENDED].lastVisit, 'when an iPad was last there');
    assert.equal(topLevel().length, 2, topLevel().map((entry) => entry.path).join('\n'));
  });

  it('a preview counts what would go, and refuses the live session in Today\'s words', async () => {
    const preview = await previewSessionDelete([ENDED, OLD]);
    const { items, ...totals } = preview.totals;
    assert.deepEqual(totals, { sessions: 2, answers: 2, ipads: 2, codes: 2, pictures: 0 });
    assert.ok(items > totals.ipads + totals.codes, 'every item that would go, the sessions themselves included');
    assert.equal(preview.refused, '');
    assert.equal(fake.writes().length, 0, 'a preview writes nothing');
    const live = await previewSessionDelete([ENDED, LIVE_ID]);
    assert.equal(live.refused, 'This session is live. End it in Today first.');
  });

  it('deleting several sessions removes only their items: the other sessions and the content stay', async () => {
    const templateBefore = (await ds.listClientSections('c-kroger')).map((section) => section.id);
    assert.ok(templateBefore.length > 0);
    const preview = await previewSessionDelete([ENDED, OLD]);
    const steps = [];
    const result = await runSessionDelete(preview, { ...FAST, onProgress: (step) => steps.push(step) });
    assert.equal(result.state, 'done');
    assert.deepEqual(result.deleted, [ENDED, OLD]);
    assert.deepEqual(await holding(ENDED), empty);
    assert.deepEqual(await holding(OLD), empty);
    assert.equal((await holding(LIVE_ID)).sessions, 1);
    assert.equal((await holding(LIVE_ID)).tracks, 1);
    assert.ok((await ds.listClients()).some((client) => client.id === 'c-kroger'), 'the client stays');
    assert.equal(steps.at(-1).done, steps.at(-1).total, 'progress reaches the end');
    // (Prompt 52, Phase 3: a session owns its copy of the activities, so their questions and options go with it. The client's template stays.)
    assert.ok(fake.writes().every((entry) => ['questions', 'options'].includes(entry.list) || SESSION_OWNED.some(({ list }) => list === entry.list)), 'only the lists a session owns, and its own activities\' questions and options, are written to');
    assert.deepEqual((await ds.listClientSections('c-kroger')).map((section) => section.id), templateBefore, 'the client\'s template stays');
  });

  it('numbers that changed since the preview stop the run before that session is touched, with the new numbers', async () => {
    const preview = await previewSessionDelete([ENDED]);
    fake.add('tracks', { AppId: 't-late', Title: 't-late', SessionId: ENDED, ClientId: 'c-kroger', CreatedAt: '2026-12-01T12:00:00Z' });
    const result = await runSessionDelete(preview, FAST);
    assert.equal(result.state, 'changed');
    assert.match(result.words, /^Something changed while this was open: there are now 3 iPads, 2 answers, 1 guest code\./);
    assert.equal((await holding(ENDED)).tracks, 3, 'nothing was deleted');
  });

  it('a 403 on one list stops the run there and says which list, in words; what is left can be deleted again', async () => {
    const preview = await previewSessionDelete([OLD, ENDED]);
    const result = await runSessionDelete(preview, { ...FAST, data: refusing('qrtokens') });
    assert.equal(result.state, 'refused');
    assert.match(result.words, new RegExp(`^Your account may not delete items in ${ds.sharePointListTitles().qrtokens}, so the delete stopped there\\.`));
    assert.deepEqual(result.deleted, []);
    assert.equal((await holding(OLD)).sessions, 1, 'the session stays, to be deleted again');
    assert.equal((await holding(ENDED)).sessions, 1, 'the next session was not started');
  });

  it('Stop part way leaves the session in place; run again, it deletes only what is left', async () => {
    const preview = await previewSessionDelete([ENDED, OLD]);
    const stop = new AbortController();
    const result = await runSessionDelete(preview, { ...FAST, concurrency: 1, signal: stop.signal, onProgress: ({ done }) => { if (done === 2) stop.abort(); } });
    assert.equal(result.state, 'stopped');
    assert.match(result.words, /^Stopped: \d+ items? (is|are) left\./);
    assert.equal((await holding(ENDED)).sessions, 1, 'the session item is the last to go');
    assert.equal((await holding(OLD)).sessions, 1);
    fake.reset();
    const again = await previewSessionDelete([ENDED, OLD]);
    assert.ok(again.totals.items < preview.totals.items, 'the second preview counts only what is left');
    assert.equal((await runSessionDelete(again, FAST)).state, 'done');
    assert.deepEqual(await holding(ENDED), empty);
    assert.deepEqual(await holding(OLD), empty);
  });

  // (Prompt 72, the owner, 18 Dec 2026: this pinned "both ids of the settings item emptied". Live is the session's own row now, so the tool
  // stops that session and the settings item is not written: scripts/test-setup-live.js holds the rest.)
  it('Stop this session (it was Clear the live session): its own row comes off live, nothing ended, the settings item not written', async () => {
    const before = await ds.getAppSettings();
    await clearLiveSession(LIVE_ID);
    assert.deepEqual(await ds.getAppSettings(), before, 'the settings item stays as it was');
    assert.deepEqual([...new Set(fake.writes().map((entry) => entry.list))], ['sessions']);
    const stopped = await ds.getSession(LIVE_ID);
    assert.equal(stopped.isLive, false);
    assert.notEqual(stopped.status, 'completed', 'nothing is ended');
    assert.equal((await holding(LIVE_ID)).tracks, 1, 'its iPads stay');
  });

  it('Expire unused guest codes: of ended sessions only, marked used and expired, nothing deleted', async () => {
    const preview = await previewExpiry();
    assert.deepEqual(preview.codes.map((code) => code.sessionId), [OLD]);
    assert.equal(preview.sessions, 1);
    assert.equal(fake.writes().length, 0);
    const result = await expireCodes(preview, FAST);
    assert.equal(result.state, 'done');
    assert.equal(result.done, 1);
    const [old] = (await ds.listQrTokens()).filter((code) => code.sessionId === OLD);
    assert.equal(old.used, true);
    assert.ok(old.expiredAt);
    assert.equal((await ds.listQrTokens()).filter((code) => code.sessionId === LIVE_ID && !code.used).length, 1, 'the live session\'s code is untouched');
    assert.ok(fake.writes().every((entry) => entry.list === 'qrtokens' && entry.method !== 'DELETE' && !/DELETE/.test(JSON.stringify(entry))), 'nothing deleted');
  });
});
