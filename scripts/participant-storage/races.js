// The participant storage suite, part 2: races and throttling (five devices scanning one code at the same moment), and resume (Prompt 51,
// Phase F: moved unchanged out of scripts/test-participant-storage.js, which runs it).
import assert from 'node:assert/strict';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { BACKOFF_MS, SaveFailedError } from '../../migration/src/lib/participant/answer-store.js';
import {
  chooseGraded, firstTryScore, gradedRecord, gradedStateFromRecord, isRecordSettled, retryGraded, startGraded,
} from '../../migration/src/lib/participant/pager-logic.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { SUITE_PREFIX, TITLE } from '../sharepoint-fake.js';
import {
  measured, liveSharePoint, testStore, pageBoot, newVisit, visitOf, answer, shape, settle, visitorCodes, freshPage, localBase, useLocal,
} from './fixtures.js';

// ---- (c) Races and throttling ----------------------------------------------------------------------

describe('races', () => {
  it('two devices saving at the same moment never get a 412', async () => {
    const { fake, session } = await liveSharePoint();
    const [a, b] = [await newVisit(session.id), await newVisit(session.id)];
    const [first, second] = [testStore(), testStore()];
    await first.store.restore(visitOf(a), null);
    await second.store.restore(visitOf(b), null);
    fake.reset();
    const run = async ({ store }, track) => {
      for (let index = 1; index <= 10; index += 1) {
        store.record(visitOf(track), 'sec-trivia', answer(`q-${index}`, `o-${index}`));
        await settle();
      }
      await store.flush(visitOf(track), 'sec-trivia');
    };
    await Promise.all([run(first, a), run(second, b)]);
    const statuses = fake.requests.filter((entry) => entry.faulted);
    assert.equal(statuses.length, 0);
    assert.equal(fake.lists.get('responses').length, 2);
    for (const track of [a, b]) assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson).length, 10);
    assert.equal(first.sleeps.length + second.sleeps.length, 0, 'nothing had to be retried');
  });

  it('a double create leaves exactly one item, holding both sets of answers', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const fields = { trackId: track.id, sessionId: session.id, clientId: 'c-kroger' };
    fake.reset();
    // The same visit open on two devices, neither of which has seen the item yet.
    const [left, right] = await Promise.all([
      ds.saveParticipantResponses({ ...fields, responses: [{ ...answer('q-1', 'a'), answeredAt: '2026-10-11T10:00:00.000Z' }] }),
      ds.saveParticipantResponses({ ...fields, responses: [{ ...answer('q-2', 'b'), answeredAt: '2026-10-11T10:00:01.000Z' }] }),
    ]);
    assert.equal(fake.lists.get('responses').length, 1);
    assert.equal(fake.count({ method: 'POST', list: 'responses' }), 2, 'both tried to create');
    assert.deepEqual(JSON.parse(fake.item('responses', track.id).ResponsesJson).map((record) => record.questionId).sort(), ['q-1', 'q-2']);
    assert.deepEqual(left.ref, right.ref, 'and both now hold the same item');
  });

  it('a create whose reply was lost is not repeated as a second item', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const { store } = testStore();
    const visit = visitOf(track);
    await store.restore(visit, null);
    // The item gets created, but as far as the device knows the request failed.
    fake.hooks.beforeCreate = (list, fields) => { if (list === 'responses') fake.add(list, { ...fields }); };
    store.record(visit, 'sec-trivia', answer('q-1', 'a'));
    await store.flush(visit, 'sec-trivia');
    assert.equal(fake.lists.get('responses').length, 1);
    store.record(visit, 'sec-trivia', answer('q-2', 'b'));
    await store.flush(visit, 'sec-trivia');
    assert.deepEqual(JSON.parse(fake.item('responses', track.id).ResponsesJson).map((record) => record.questionId), ['q-1', 'q-2']);
  });

  it('the adapter waits as long as Retry-After asks before it tries again, on 429 and on 503', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const saved = await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [answer('q-1', 'a')] });
    for (const status of [429, 503]) {
      fake.reset();
      fake.failNext({ status, retryAfter: 1, when: (entry) => entry.method === 'MERGE' && entry.list === 'responses' });
      await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [answer('q-1', 'a'), answer(`q-${status}`, 'b')] }, saved.ref);
      const tries = fake.select({ method: 'MERGE', list: 'responses' });
      assert.equal(tries.length, 2);
      assert.equal(tries[0].faulted, status);
      assert.ok(tries[1].at - tries[0].at >= 1000, `waited ${tries[1].at - tries[0].at} ms after a ${status} with Retry-After: 1`);
    }
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson).length, 2);
  });

  it('when the adapter gives up, the store waits at least the Retry-After before its own next try', async () => {
    let calls = 0;
    const api = {
      mergeAnswerRecords: ds.mergeAnswerRecords,
      isUnreachable: ds.isUnreachable,
      getParticipantResponses: async () => null,
      saveParticipantResponses: async (fields) => {
        calls += 1;
        if (calls === 1) throw Object.assign(new Error('Too many requests'), { status: 429, retryAfter: 7000 });
        if (calls === 2) throw Object.assign(new Error('Server too busy'), { status: 503 });
        return { ref: { id: 1 }, responses: fields.responses };
      },
    };
    const { store, sleeps } = testStore({ api });
    const visit = { trackId: 't', sessionId: 's', clientId: 'c', restartedAt: null };
    store.record(visit, 'sec', answer('q-1', 'a'));
    await store.flush(visit, 'sec');
    assert.equal(calls, 3);
    assert.deepEqual(sleeps, [7000, BACKOFF_MS[1]], 'Retry-After: 7 s wins over the 0.4 s backoff; with none, the backoff applies');
  });

  it('a save that fails every try throws SaveFailedError, keeps the answers, and a later flush saves them', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const { store, storage } = testStore();
    const visit = visitOf(track);
    await store.restore(visit, null);
    fake.failNext({ status: 500, times: 99, when: (entry) => entry.list === 'responses' && entry.method !== 'GET' });
    store.record(visit, 'sec-trivia', answer('q-1', 'a'));
    await assert.rejects(store.flush(visit, 'sec-trivia'), SaveFailedError);
    assert.equal(store.pending(visit, 'sec-trivia').length, 1, 'still held');
    assert.equal(JSON.parse(storage.map.get(`cec-answers:${track.id}`)).sections['sec-trivia'].length, 1, 'and still in storage for a reload');
    assert.equal(fake.lists.get('responses').length, 0);
    fake.clearFaults();
    const saved = await store.flush(visit, 'sec-trivia');
    assert.equal(saved.length, 1);
    assert.equal(storage.map.has(`cec-answers:${track.id}`), false, 'saved answers are no longer held in storage');
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson).length, 1);
  });

  it('answers given during an outage do not each start a round of failing requests', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const { store } = testStore();
    const visit = visitOf(track);
    await store.restore(visit, null);
    fake.reset();
    fake.failNext({ status: 500, times: 99, when: (entry) => entry.list === 'responses' && entry.method === 'POST' });
    for (let index = 1; index <= 8; index += 1) {
      store.record(visit, 'sec-trivia', answer(`q-${index}`, 'a'));
      await new Promise((resolve) => { setTimeout(resolve, 5); });
    }
    assert.equal(fake.count({ method: 'POST', list: 'responses' }), 3, 'one round of three tries, then quiet until the next flush');
  });
});

describe('five devices scanning the same code at the same moment', () => {
  const claimWrite = (entry) => entry.method === 'MERGE' && entry.list === 'qrtokens';
  const USED = 'This QR code has already been used. Ask your facilitator for a new code.';

  /** Five pages of their own, each booting with the same code, all at once. */
  async function race(openPage, tokenId) {
    const pages = await Promise.all(Array.from({ length: 5 }, openPage));
    return Promise.all(pages.map((page) => pageBoot(page, { qrToken: tokenId, path: '/' })));
  }

  /** Exactly one device has the visit; the other four are on Welcome with the existing "already used" words, and have left nothing behind. */
  function assertSingleUse(boots, tracks, tokenTrackId) {
    const winners = boots.filter((boot) => boot.claimed);
    assert.equal(winners.length, 1, `${winners.length} devices were let in`);
    const losers = boots.filter((boot) => !boot.claimed);
    assert.deepEqual(losers.map((boot) => [boot.code, boot.notice, boot.track, boot.destination]), Array(4).fill(['token-used', USED, null, '/welcome']));
    assert.deepEqual(losers.map((boot) => boot.experience.status), Array(4).fill('live'), 'a device that lost still shows today\'s Welcome');
    assert.deepEqual(tracks, [winners[0].track.id], 'one track exists for the code: the winner\'s');
    assert.equal(tokenTrackId, winners[0].track.id);
    return winners[0];
  }

  const FAULTS = {
    'nothing going wrong': () => {},
    'a 412 on the first claim, although the code is still free': (fake) => fake.failNext({ status: 412, when: claimWrite }),
    '429 on the code list, reads and writes': (fake) => fake.failNext({ status: 429, retryAfter: 0, times: 3, when: (entry) => entry.list === 'qrtokens' }),
    '503 on the claim and on the new track': (fake) => {
      fake.failNext({ status: 503, retryAfter: 0, times: 2, when: claimWrite });
      fake.failNext({ status: 503, retryAfter: 0, times: 2, when: (entry) => entry.method === 'POST' && entry.list === 'tracks' });
    },
    '503 on a whole batch, 429 on a read inside one, 412 and 503 while the losers clean up': (fake) => {
      fake.failNext({ status: 503, retryAfter: 0, when: (entry) => entry.path.endsWith('/$batch') });
      fake.failNext({ status: 429, retryAfter: 0, when: (entry) => entry.batched === true && entry.list === 'sessions' });
      fake.failNext({ status: 412, when: claimWrite });
      fake.failNext({ status: 503, retryAfter: 0, times: 2, when: (entry) => entry.method === 'DELETE' && entry.list === 'tracks' });
    },
  };

  for (const [name, inject] of Object.entries(FAULTS)) {
    it(`SharePoint, ${name}: exactly one gets in, four are told "already used", and one track remains`, async () => {
      const { fake, session } = await liveSharePoint();
      const [token] = await visitorCodes(session, 1);
      fake.reset();
      inject(fake);
      const boots = await race(() => freshPage({ sharePoint: fake.settings }), token.id);
      const stored = fake.item('qrtokens', token.id);
      const winner = assertSingleUse(boots, fake.lists.get('tracks').filter((row) => row.QrTokenId === token.id).map((row) => row.AppId), stored.ClientTrackId);
      assert.equal(stored.Used, true);
      assert.equal(stored.ExpiredAt ?? null, null);
      assert.equal(winner.track.participantName, 'Guest 1');
      assert.equal(fake.select(claimWrite).filter((entry) => !entry.faulted && entry.ifMatch === '*').length, 0, 'no claim was ever sent without a version');
      const faulted = fake.requests.flatMap((entry) => [entry, ...(entry.parts ?? [])]).filter((entry) => entry.faulted).map((entry) => entry.faulted);
      if (name !== 'nothing going wrong') assert.ok(faulted.length > 0, 'the faults were really met');
      measured.push([`  5 devices, one code, ${name}: requests in all`, fake.count(), null]);
    });
  }

  it('the local server: exactly one gets in, and no stray track is left', async () => {
    useLocal();
    const { session } = await ds.activateClient('c-kroger', '2026-11-20');
    const token = await ds.provisionQrToken('c-kroger', session.id);
    const boots = await race(() => freshPage({ baseUrl: localBase }), token.id);
    const tracks = (await ds.listClientTracks(session.id)).filter((track) => track.qrTokenId === token.id).map((track) => track.id);
    assertSingleUse(boots, tracks, (await ds.getQrToken(token.id)).clientTrackId);
    assert.equal((await ds.getSession(session.id)).status, 'in-progress');
  });

  // ---- One device, and a connection that fails at the worst moment --------------------------------

  /** Runs `act` in place of the next request that `match` accepts; `act` is handed a function that really sends it. */
  function once(match, act) {
    const inner = globalThis.fetch;
    let done = false;
    globalThis.fetch = async (url, options = {}) => {
      if (done || !match(decodeURIComponent(String(url)), options)) return inner(url, options);
      done = true;
      return act(() => inner(url, options));
    };
  }
  const isClaim = (url, options) => options.headers?.['X-HTTP-Method'] === 'MERGE' && url.includes(`getbytitle('${SUITE_PREFIX}${TITLE.qrtokens}')`);
  const isCodeRead = (url, options) => (options.method ?? 'GET') === 'GET' && url.includes(`getbytitle('${SUITE_PREFIX}${TITLE.qrtokens}')`);
  const dropped = async () => { throw new TypeError('fetch failed'); };

  it('a claim that landed but whose reply was lost is still that device\'s: it is not told "already used" about its own code', async () => {
    const { fake, session } = await liveSharePoint();
    const [token] = await visitorCodes(session, 1);
    ds.configure({ sharePoint: fake.settings });
    fake.reset();
    once(isClaim, async (send) => {
      await send(); // SharePoint applied the write
      return new Response(JSON.stringify({ error: { message: { value: 'The server is busy.' } } }), { status: 503, headers: { 'Content-Type': 'application/json', 'Retry-After': '0' } });
    });
    const boot = await pageBoot(ds, { qrToken: token.id, path: '/' });
    assert.equal(boot.claimed, true);
    assert.deepEqual(fake.select(claimWrite).map((entry) => entry.ifMatch === '*'), [false, false], 'sent again after the 503, at the same version: refused, as it must be');
    assert.equal(fake.item('qrtokens', token.id).ClientTrackId, boot.track.id);
    assert.deepEqual(fake.lists.get('tracks').map((row) => row.AppId), [boot.track.id]);
  });

  for (const [what, landed] of [['after the claim landed', true], ['before the claim arrived', false]]) {
    it(`the connection drops ${what}: the page says it cannot reach the server, and "Try again" carries on with the same track`, async () => {
      const { fake, session } = await liveSharePoint();
      const [token] = await visitorCodes(session, 1);
      ds.configure({ sharePoint: fake.settings });
      fake.reset();
      once(isClaim, async (send) => {
        if (landed) await send();
        once(isCodeRead, dropped); // the device then asks the code whose it is, and that fails too
        return dropped();
      });
      await assert.rejects(pageBoot(ds, { qrToken: token.id, path: '/' }), (error) => error instanceof TypeError && !('code' in error), 'a connection error, not a refusal');
      assert.equal(fake.lists.get('tracks').length, 1, 'the track it wrote is kept while the outcome is unknown');

      const again = await pageBoot(ds, { qrToken: token.id, path: '/' }); // "Try again", same page
      assert.equal(again.claimed, true);
      assert.deepEqual(fake.lists.get('tracks').map((row) => row.AppId), [again.track.id]);
      assert.equal(fake.count({ method: 'POST', list: 'tracks' }), 1, 'no second track was written');
      assert.equal(fake.item('qrtokens', token.id).ClientTrackId, again.track.id);
      assert.equal(again.track.participantName, 'Guest 1');
    });
  }

  it('if another device takes the code while this one is cut off, "Try again" says "already used" and removes its track', async () => {
    const { fake, session } = await liveSharePoint();
    const [token] = await visitorCodes(session, 1);
    ds.configure({ sharePoint: fake.settings });
    once(isClaim, async () => {
      once(isCodeRead, dropped);
      return dropped();
    });
    await assert.rejects(pageBoot(ds, { qrToken: token.id, path: '/' }), TypeError);
    assert.equal(fake.lists.get('tracks').length, 1);
    const other = await pageBoot(await freshPage({ sharePoint: fake.settings }), { qrToken: token.id, path: '/' });
    assert.equal(other.claimed, true);
    const again = await pageBoot(ds, { qrToken: token.id, path: '/' });
    assert.deepEqual([again.claimed, again.code, again.notice], [false, 'token-used', USED]);
    assert.deepEqual(fake.lists.get('tracks').map((row) => row.AppId), [other.track.id]);
  });
});

// ---- (d) Resume ------------------------------------------------------------------------------------

describe('resume', () => {
  const trivia = (pack = samplePack()) => {
    const question = pack.questions.find((entry) => entry.id === 'q-trivia-1');
    return { ...question, options: question.optionIds.map((id) => pack.options.find((option) => option.id === id)) };
  };

  it('a reload mid-activity restores the saved answers with one indexed read', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const visit = visitOf(track);
    const before = testStore();
    await before.store.restore(visit, null);
    before.store.record(visit, 'sec-trivia', answer('q-trivia-1', 'o-trivia-1-b', { correct: true }));
    before.store.record(visit, 'sec-trivia', answer('q-trivia-2', 'o-trivia-2-c', { correct: false, attempts: 2 }));
    await before.store.flush(visit, 'sec-trivia');
    fake.reset();
    // The reload: a new page, the same tab (its storage is empty because everything was saved).
    const reloaded = testStore({ storage: before.storage });
    await reloaded.store.restore(visit);
    assert.deepEqual(fake.requests.map(shape), ['GET responses']);
    assert.deepEqual((await reloaded.store.saved(visit)).map((record) => record.questionId), ['q-trivia-1', 'q-trivia-2']);
    assert.equal(fake.count(), 1, 'asking again reads nothing more');
    // Another device entirely (no storage in common) sees the same thing.
    const elsewhere = testStore();
    await elsewhere.store.restore(visit);
    assert.equal((await elsewhere.store.saved(visit)).length, 2);
  });

  it('a first wrong pick survives a reload: it is saved at the pick, and comes back as the first try', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const visit = visitOf(track);
    const question = trivia();
    const wrong = 'o-trivia-1-a';
    const right = 'o-trivia-1-b';

    // The pick: wrong. The pager records it then and there, although the question is still open.
    const first = testStore();
    await first.store.restore(visit, null);
    const picked = chooseGraded(question, startGraded(), wrong);
    assert.equal(picked.phase, 'wrong');
    first.store.record(visit, 'sec-trivia', gradedRecord(question, picked));
    await first.store.flush(visit, 'sec-trivia');
    const stored = JSON.parse(fake.item('responses', track.id).ResponsesJson)[0];
    assert.deepEqual([stored.answer, stored.firstAnswer, stored.attempts, stored.correct], [wrong, wrong, 1, false]);
    assert.equal(isRecordSettled(stored), false, 'an open question does not count as answered');

    // Reload, on a device that kept nothing. The question comes back waiting for its Retry.
    const second = testStore();
    await second.store.restore(visit);
    const record = second.store.recordFor(visit, question.id);
    const restored = gradedStateFromRecord(question, record);
    assert.deepEqual(restored, { phase: 'wrong', attempts: 1, firstAnswer: wrong, choice: wrong });

    // Retry, right this time. The first answer does not change, so the score does not either.
    const settled = chooseGraded(question, retryGraded(restored), right);
    assert.equal(settled.phase, 'correct');
    second.store.record(visit, 'sec-trivia', gradedRecord(question, settled));
    await second.store.flush(visit, 'sec-trivia');
    const final = JSON.parse(fake.item('responses', track.id).ResponsesJson)[0];
    assert.deepEqual([final.answer, final.firstAnswer, final.attempts, final.correct], [right, wrong, 2, false]);
    assert.equal(isRecordSettled(final), true);
    assert.deepEqual(firstTryScore([question], new Map([[question.id, final.firstAnswer]])), { right: 0, total: 1 });
  });

  it('a reload cannot swap the first answer even if the page is told a different one', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const visit = visitOf(track);
    const first = testStore();
    await first.store.restore(visit, null);
    first.store.record(visit, 'sec-trivia', { questionId: 'q-trivia-1', answer: 'o-trivia-1-a', firstAnswer: 'o-trivia-1-a', attempts: 1, correct: false });
    await first.store.flush(visit, 'sec-trivia');
    const second = testStore();
    await second.store.restore(visit);
    // A caller claiming a fresh, correct first try:
    second.store.record(visit, 'sec-trivia', { questionId: 'q-trivia-1', answer: 'o-trivia-1-b', firstAnswer: 'o-trivia-1-b', attempts: 1, correct: true });
    await second.store.flush(visit, 'sec-trivia');
    const stored = JSON.parse(fake.item('responses', track.id).ResponsesJson)[0];
    assert.deepEqual([stored.firstAnswer, stored.correct], ['o-trivia-1-a', false]);
  });

  it('answers a reload interrupted before they were saved are saved by the next page, without being asked', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const visit = visitOf(track);
    const first = testStore();
    await first.store.restore(visit, null);
    fake.failNext({ status: 500, times: 99, when: (entry) => entry.list === 'responses' && entry.method !== 'GET' });
    first.store.record(visit, 'sec-trivia', answer('q-trivia-1', 'o-trivia-1-b', { correct: true }));
    await assert.rejects(first.store.flush(visit, 'sec-trivia'), SaveFailedError);
    fake.clearFaults();
    const second = testStore({ storage: first.storage });
    await second.store.restore(visit);
    await second.store.flush(visit, 'sec-trivia');
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson)[0].questionId, 'q-trivia-1');
  });

  it("a facilitator restart removes the activity's answers from the participant's item and from the device, and they cannot come back", async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const visit = visitOf(track);
    const { store } = testStore();
    await store.restore(visit, null);
    store.record(visit, 'sec-trivia', answer('q-trivia-1', 'o-trivia-1-b', { correct: true }));
    store.record(visit, 'sec-guess-the-brand', answer('q-brand-1', 'o-brand-1-b', { correct: true }));
    await store.flush(visit, 'sec-trivia');

    const { removed } = await ds.restartParticipantTrack(track.id, { sectionId: 'sec-trivia' });
    assert.equal(removed, 1, 'the one answer to that activity, from their own item');
    assert.deepEqual(JSON.parse(fake.item('responses', track.id).ResponsesJson).map((record) => record.questionId), ['q-brand-1']);
    const restarted = await ds.getClientTrack(track.id);
    assert.equal(restarted.restartSectionId, 'sec-trivia');

    // The device had not noticed yet and saved once more: the old answer is back on the server...
    store.record(visit, 'sec-guess-the-brand', answer('q-brand-1', 'o-brand-1-c', { correct: true }));
    await store.flush(visit, 'sec-guess-the-brand');
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson).length, 2);
    // ...until it notices the restart, drops the activity's answers and rewrites its item without them.
    await store.restart({ ...visit, restartedAt: restarted.restartedAt }, ['q-trivia-1', 'q-trivia-2', 'q-trivia-3', 'q-trivia-4', 'q-trivia-5']);
    await store.flush({ ...visit, restartedAt: restarted.restartedAt }, 'sec-trivia');
    assert.deepEqual(JSON.parse(fake.item('responses', track.id).ResponsesJson).map((record) => record.questionId), ['q-brand-1']);
    assert.equal(store.recordFor({ ...visit, restartedAt: restarted.restartedAt }, 'q-trivia-1'), null);
    assert.equal((await ds.readSessionResponses(session.id)).some((entry) => entry.questionId === 'q-trivia-1'), false);
  });

  it('answers held from before a restart are dropped by a page that loads after it', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const first = testStore();
    await first.store.restore(visitOf(track), null);
    fake.failNext({ status: 500, times: 99, when: (entry) => entry.list === 'responses' && entry.method !== 'GET' });
    first.store.record(visitOf(track), 'sec-trivia', answer('q-trivia-1', 'o-trivia-1-b', { correct: true }));
    await assert.rejects(first.store.flush(visitOf(track), 'sec-trivia'));
    fake.clearFaults();
    await ds.restartParticipantTrack(track.id);
    const restartedAt = (await ds.getClientTrack(track.id)).restartedAt;
    const second = testStore({ storage: first.storage });
    await second.store.restore(visitOf(track, restartedAt));
    assert.equal(second.store.hasPending(visitOf(track, restartedAt)), false);
    assert.equal(first.storage.map.has(`cec-answers:${track.id}`), false);
    assert.equal(fake.item('responses', track.id), undefined, 'and nothing of theirs reaches the server');
  });
});

