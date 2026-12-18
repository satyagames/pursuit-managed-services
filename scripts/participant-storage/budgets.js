// The participant storage suite, part 1: the request budgets: boot, a first QR scan and saving an answer (Prompt 51, Phase F: moved
// unchanged out of scripts/test-participant-storage.js, which runs it).
import assert from 'node:assert/strict';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { nextDelay } from '../../migration/src/lib/common/poll-schedule.js';
import { createSharePointFake } from '../sharepoint-fake.js';
import {
  DAY, measured, mine, liveSharePoint, testStore, pageBoot, newVisit, visitOf, answer, writes, shape, settle, sorted, visitorCodes,
} from './fixtures.js';

// ---- (b) Request budgets ---------------------------------------------------------------------------

describe('boot: at most 8 requests to the first screen a participant can act on', () => {
  it('a first visit (staff, opening the plain link): AppSettings, then Client + Session + Sections + the session\'s visits; the activities once the screen is up', async () => {
    const { fake } = await liveSharePoint();
    const boot = await pageBoot(ds, { path: '/' });
    assert.equal(boot.experience.status, 'live');
    assert.equal(boot.experience.client.id, 'c-kroger');
    const sent = fake.requests.map(shape);
    assert.deepEqual(sorted(sent.slice(0, 2)), ['GET /web/currentuser', 'GET appsettings']);
    // (Phase 10j: the session's visits, "has this account visited today already?", in the same round as the rest.)
    assert.deepEqual(sorted(sent.slice(2)), ['GET clients', 'GET sections', 'GET sessions', 'GET tracks']);
    assert.ok(fake.count() <= 8);
    measured.push(['boot, first visit (staff): Welcome', fake.count(), 8]);
    // Once the screen is up (App.svelte): every enabled activity's questions and options, in one go, held for the pager.
    fake.reset();
    await boot.held.start(boot.experience.sections);
    assert.deepEqual(fake.requests.map(shape), ['GET questions', 'GET options']);
    const trivia = await boot.held.questionsOf(boot.experience.sections[0], boot.experience.sections);
    assert.equal(trivia.length, 5);
    assert.equal(trivia[0].options.length, 4);
    assert.equal(fake.count(), 2, 'the first activity then opens with no request');
  });

  it('nothing is written and nothing is read twice during boot, or by the read of the activities after it', async () => {
    const { fake } = await liveSharePoint();
    const boot = await pageBoot(ds, { path: '/' });
    await boot.held.start(boot.experience.sections);
    assert.equal(fake.count((entry) => entry.method !== 'GET'), 0);
    assert.equal(new Set(fake.requests.map((entry) => entry.url)).size, fake.count());
  });

  it('a returning visit (?t=) reads its track and its own answers alongside, and lands in its activity within 8', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [answer(mine('q-trivia-1'), mine('o-trivia-1-b'), { correct: true })] });
    fake.reset();
    const boot = await pageBoot(ds, { trackId: track.id, path: `/quiz/${mine('sec-trivia')}` });
    assert.equal(boot.track.id, track.id);
    assert.equal(boot.own.responses.length, 1, 'one indexed read restored the saved answer');
    assert.equal(boot.destination, null, 'it stays on the activity it was opened on');
    assert.deepEqual(fake.requests.map(shape), ['GET appsettings', 'GET tracks', 'GET responses', 'GET clients', 'GET sessions', 'GET sections']);
    assert.match(fake.select({ list: 'responses' })[0].query, /TrackId eq '/, 'the answers are read by the indexed TrackId');
    // What the pager then needs to show the question: the activity's questions and options, read (Phase 10j) with every other enabled activity's.
    const questions = await boot.held.questionsOf(boot.experience.sections.find((section) => section.id === mine('sec-trivia')), boot.experience.sections);
    assert.equal(questions.length, 5);
    assert.ok(fake.count() <= 8);
    measured.push(['boot, reload inside an activity (?t=): the question is answerable', fake.count(), 8]);
    assert.equal(boot.userDeferred, true, 'a staff visit asks who is signed in after the screen is up, not before');
  });

  it('a returning visit that opens on the hub needs 6', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    fake.reset();
    const boot = await pageBoot(ds, { trackId: track.id, path: '/' });
    assert.equal(boot.destination, '/agenda');
    assert.equal(boot.own, null, 'no answers yet: the read says so, and nothing else asks again');
    assert.equal(fake.count(), 6);
    measured.push(['boot, returning visit (?t=): the hub', fake.count(), 8]);
  });

  it('a staff member who already has a visit today is offered it, within 8, and its answers are not read twice', async () => {
    const { fake, session } = await liveSharePoint();
    const earlier = await newVisit(session.id, 'c-kroger', { sharePointUserId: '42' });
    await ds.saveParticipantResponses({ trackId: earlier.id, sessionId: session.id, clientId: 'c-kroger', responses: [answer('q-trivia-1', 'o-trivia-1-a', { correct: false })] });
    fake.reset();
    const boot = await pageBoot(ds, { path: '/' });
    assert.equal(boot.accountTrack.id, earlier.id);
    assert.equal(boot.accountOwn.responses.length, 1);
    assert.equal(fake.count((entry) => ['questions', 'options'].includes(entry.list)), 0, 'and no activity is read before the first screen');
    assert.ok(fake.count() <= 8);
    measured.push(['boot, staff with an earlier visit today', fake.count(), 8]);
  });

  // (Prompt 72: "what is live" is the sessions' own rows, one indexed read; the settings item is read at the open for the lists' version alone.
  // Until then the item also said nothing was live, and the boot stopped after it: 2 requests, 3 now.)
  it('when no session is live it stops after AppSettings and the one read of the sessions that are live', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    const boot = await pageBoot(ds, { path: '/agenda' });
    assert.equal(boot.experience.status, 'not-live');
    assert.equal(boot.experience.reason, 'no-session');
    assert.equal(boot.destination, '/welcome');
    assert.deepEqual(fake.requests.map(shape).sort(), ['GET /web/currentuser', 'GET appsettings', 'GET sessions']);
    assert.match(fake.select({ list: 'sessions' })[0].query, /\(IsLive eq 1\)/, 'by the indexed IsLive');
    measured.push(['boot, nothing live', fake.count(), 8]);
  });

  it('an archived client is not shown: the page says the experience is not live', async () => {
    const { fake } = await liveSharePoint('c-dominos');
    await ds.updateClient('c-dominos', { status: 'archived' });
    fake.reset();
    const boot = await pageBoot(ds, { path: '/' });
    assert.equal(boot.experience.status, 'archived');
    assert.equal(boot.experience.client, null, 'nothing about the archived client reaches the page');
    assert.deepEqual([boot.accountChecked, boot.accountTrack], [false, null], 'and nothing the boot read of its session is kept');
    await assert.rejects(ds.activateClient('c-dominos', DAY), { code: 'client-archived' });
  });

  it('a session that ended is not live either, and a visit to it is told so', async () => {
    const { session } = await liveSharePoint();
    const track = await newVisit(session.id);
    await ds.endSession(session.id);
    const boot = await pageBoot(ds, { trackId: track.id, path: '/agenda' });
    assert.equal(boot.experience.reason, 'session-ended');
    assert.equal(boot.code, 'session-ended');
    assert.equal(boot.track, null);
    assert.equal(boot.keepTrackInUrl, true);
  });

  // (Prompt 72, the owner's decision of 18 Dec 2026. Until then: "a visit from another day is turned away to Welcome": Domino's going live
  // replaced Kroger, the visit was refused as 'session-not-active' and the page became Domino's. Now both are live and the visit carries on;
  // it is turned away only when its own session is not live.)
  it('another client going live leaves a visit where it is; a visit whose own session is taken off live is turned away to Welcome', async () => {
    const { session } = await liveSharePoint();
    const track = await newVisit(session.id);
    await ds.activateClient('c-dominos', DAY);
    const still = await pageBoot(ds, { trackId: track.id, path: '/agenda' });
    assert.deepEqual([still.code, still.track?.id, still.experience.client.id], [null, track.id, 'c-kroger']);
    await ds.stopLive(session.id);
    const boot = await pageBoot(ds, { trackId: track.id, path: '/agenda' });
    assert.equal(boot.code, 'session-not-live');
    assert.equal(boot.notice, 'This session is not live any more. Ask your facilitator for help.');
    assert.equal(boot.track, null);
    assert.deepEqual([boot.experience.status, boot.experience.reason, boot.experience.client], ['not-live', 'session-not-live', null], 'nothing of another session is shown');
  });
});

describe('a first QR scan: 8 requests to the first screen, and 9 for the device that starts the session', () => {
  /** A fresh page scanning `token`: the boot result and the requests it took, in order. */
  async function scan(fake, token, settings = {}) {
    ds.configure({ sharePoint: { ...fake.settings, ...settings } }); // a fresh page: no write token, no list metadata
    fake.reset();
    const boot = await pageBoot(ds, { qrToken: token.id, path: '/' });
    return { boot, sent: fake.requests.map(shape) };
  }
  const batched = (fake) => fake.requests.find((entry) => entry.parts).parts.map(shape);
  /**
   * A scan's requests by round, from what each one waits for rather than from where it falls in the list (Phase 17): round 1 is everything sent
   * before the $batch (which needs the write token round 1 asks for), round 2 the $batch, round 4 the writes that need the new track (the claim
   * and, for a session's first device, the session moved on), round 3 the rest (the track and the activities' content, which wait for the batch).
   * Requests of one round go out at the same moment, so their order within it is not held; that every round-4 write follows the track is.
   * @param {string[]} sent
   */
  function roundsOf(sent) {
    const batch = sent.indexOf('POST /$batch');
    const later = sent.slice(batch + 1);
    const needsTrack = (request) => request.startsWith('MERGE ');
    const track = sent.indexOf('POST tracks');
    assert.ok(sent.every((request, at) => !needsTrack(request) || at > track), `every write that needs the track follows it: ${sent.join(', ')}`);
    return [sorted(sent.slice(0, batch)), sent.slice(batch, batch + 1), sorted(later.filter((request) => !needsTrack(request))), sorted(later.filter(needsTrack))];
  }

  it("a visitor's code: the code beside AppSettings, one batch of reads, the track beside the first activity, then the claim", async () => {
    const { fake, session } = await liveSharePoint();
    const [first, second] = await visitorCodes(session, 2);

    // The session's first device also moves the session to in-progress.
    const opening = await scan(fake, first);
    assert.equal(opening.boot.claimed, true);
    const [one, two, three, four] = roundsOf(opening.sent);
    assert.deepEqual(one, ['GET appsettings', 'GET qrtokens', 'POST /contextinfo']);
    assert.deepEqual(two, ['POST /$batch']);
    assert.deepEqual(three, ['GET options', 'GET questions', 'POST tracks']);
    assert.deepEqual(four, ['MERGE qrtokens', 'MERGE sessions']);
    assert.equal(opening.sent.length, 9);
    assert.equal(fake.item('sessions', session.id).Status, 'in-progress');
    assert.equal(opening.boot.experience.session.status, 'in-progress', 'and the page was told');
    measured.push(["boot, first QR scan, the session's first device (it also moves the session to in-progress)", opening.sent.length, 12]);

    // Every device after it.
    const { boot, sent } = await scan(fake, second);
    const rounds = roundsOf(sent);
    assert.deepEqual(rounds[0], ['GET appsettings', 'GET qrtokens', 'POST /contextinfo'], 'round 1: the code, AppSettings and the write token, side by side');
    assert.deepEqual(rounds[1], ['POST /$batch'], 'round 2: one request');
    // (The first 'GET Tracks' is Phase 9a's look for a track an earlier, cut-off try of this code left: one more read in the same request.)
    assert.deepEqual(batched(fake), ['GET sessions', 'GET clients', 'GET sections', 'GET tracks', 'GET visitorroster']);
    assert.match(fake.requests[3].parts[3].query, /QrTokenId eq/, 'the look for earlier tries of this code');
    assert.deepEqual(rounds[2], ['GET options', 'GET questions', 'POST tracks'], 'round 3: the track, beside the first activity');
    assert.deepEqual(rounds[3], ['MERGE qrtokens'], 'round 4: the claim');
    assert.equal(sent.length, 8);
    measured.push(['boot, first QR scan (a visitor code): Welcome, with the activities read beside the track', sent.length, 8]);

    // What the page holds afterwards is what the 21-request path gave it.
    assert.equal(boot.experience.status, 'live');
    assert.equal(boot.experience.client.id, 'c-kroger');
    assert.deepEqual(boot.experience.sections.map((section) => section.id), [mine('sec-trivia'), mine('sec-guess-the-brand')]);
    // (Phase 10j: every enabled activity's questions and options, read beside the track and held; each opens with no request.)
    const before = fake.count();
    const trivia = await boot.held.questionsOf(boot.experience.sections[0], boot.experience.sections);
    assert.equal(trivia.length, 5);
    assert.equal(trivia[0].options.length, 4);
    assert.equal((await boot.held.questionsOf(boot.experience.sections[1], boot.experience.sections)).length, 1);
    assert.equal(fake.count(), before);
    assert.equal(boot.user, null, 'a named visitor is never asked who is signed in');
    assert.deepEqual([boot.track.participantName, boot.track.joinedVia, boot.track.qrTokenId, boot.track.sharePointUserId, boot.track.sessionId], ['Guest 2', 'qr', second.id, null, session.id]);
    assert.equal(boot.own, null);
    assert.equal(boot.destination, '/welcome');

    // And the site: the code is used, by this track, and there is one track per device.
    const stored = fake.item('qrtokens', second.id);
    assert.deepEqual([stored.Used, stored.ClientTrackId, typeof stored.UsedAt, stored.ExpiredAt ?? null], [true, boot.track.id, 'string', null]);
    assert.equal(fake.lists.get('tracks').length, 2);
    const claim = fake.select({ method: 'MERGE', list: 'qrtokens' })[0];
    assert.match(claim.ifMatch, /^"\d+"$/, 'the claim carries the version the code was read at: that is what keeps it single use');
    const reads = fake.requests.flatMap((entry) => entry.parts ?? [entry]).filter((entry) => entry.method === 'GET').map((entry) => entry.url);
    assert.equal(reads.length, 9, 'eight, and the look for earlier tries of the code (Phase 9a), which rides in the batch');
    assert.equal(new Set(reads).size, 9, 'nothing is read twice');
    assert.equal(fake.count((entry) => Boolean(entry.faulted)), 0);
  });

  it('the rounds are read from what each request waits for: a claim landing between the content reads is still round 4; a claim before its track fails', () => {
    // As the page could send them on a busy machine: the track is answered before the second content read goes out.
    const interleaved = ['GET qrtokens', 'POST /contextinfo', 'GET appsettings', 'POST /$batch', 'GET questions', 'POST tracks', 'MERGE qrtokens', 'GET options'];
    assert.deepEqual(roundsOf(interleaved), [['GET appsettings', 'GET qrtokens', 'POST /contextinfo'], ['POST /$batch'], ['GET options', 'GET questions', 'POST tracks'], ['MERGE qrtokens']]);
    assert.notDeepEqual(sorted(interleaved.slice(4, 7)), ['GET options', 'GET questions', 'POST tracks'], 'which the slices by position (until Phase 17) would have refused');
    assert.throws(() => roundsOf(['GET qrtokens', 'GET appsettings', 'POST /contextinfo', 'POST /$batch', 'MERGE qrtokens', 'POST tracks', 'GET questions', 'GET options']), /follows it/);
  });

  it('a staff code costs the same: the signed-in user rides in the batch in place of the visitor', async () => {
    const { fake, session } = await liveSharePoint();
    const tokens = [await ds.provisionQrToken('c-kroger', session.id), await ds.provisionQrToken('c-kroger', session.id)];
    assert.equal((await scan(fake, tokens[0])).sent.length, 9);
    const { boot, sent } = await scan(fake, tokens[1]);
    assert.equal(sent.length, 8);
    assert.deepEqual(batched(fake), ['GET sessions', 'GET clients', 'GET sections', 'GET tracks', 'GET /web/currentuser']);
    assert.deepEqual(boot.user, { id: '42', displayName: 'Casey Example' });
    assert.deepEqual([boot.track.sharePointUserId, boot.track.visitorId, boot.track.participantName], ['42', null, null]);
    measured.push(['boot, first QR scan (a staff code)', sent.length, 8]);
  });

  it('a code that was used already costs 7, writes nothing, and shows today\'s experience with the reason', async () => {
    const { fake, session } = await liveSharePoint();
    const [token] = await visitorCodes(session, 1);
    await scan(fake, token);
    const { boot, sent } = await scan(fake, token);
    assert.deepEqual([boot.claimed, boot.code, boot.track], [false, 'token-used', null]);
    assert.match(boot.notice, /already been used/);
    assert.equal(boot.experience.status, 'live');
    assert.deepEqual(sorted(sent), ['GET /web/currentuser', 'GET appsettings', 'GET clients', 'GET qrtokens', 'GET sections', 'GET sessions', 'POST /contextinfo']);
    assert.equal(fake.count((entry) => entry.method !== 'GET' && !entry.path.endsWith('/contextinfo')), 0);
    assert.equal(fake.lists.get('tracks').length, 1);
    measured.push(['boot, a QR code that was already used', sent.length, null]);
  });

  it('where $batch is refused the scan still works, read by read, and the page does not ask for a batch again', async () => {
    const { fake, session } = await liveSharePoint();
    const [first, second, third, fourth] = await visitorCodes(session, 4);
    await scan(fake, first);
    fake.failNext({ status: 400, times: 99, message: 'Invalid batch request.', when: (entry) => entry.path.endsWith('/$batch') });
    const { boot, sent } = await scan(fake, second);
    assert.equal(boot.claimed, true);
    assert.equal(boot.track.participantName, 'Guest 2');
    assert.deepEqual(sorted(sent.slice(4, 9)), ['GET clients', 'GET sections', 'GET sessions', 'GET tracks', 'GET visitorroster'], 'the same five reads, one by one');
    assert.equal(sent.length, 13, '12, and the one batch that was refused (no read of the type a new item names, since Prompt 26)');
    measured.push(['boot, first QR scan on a site that refuses $batch (each page load finds out once)', sent.length, null]);

    // The same page (nothing reset) scanning again: it remembers for as long as it is open.
    fake.reset();
    const again = await pageBoot(ds, { qrToken: third.id, path: '/' });
    assert.equal(again.claimed, true);
    assert.equal(fake.count((entry) => entry.path.endsWith('/$batch')), 0);

    // Told in its settings, a page never asks: 12, which is the floor without a batch.
    const told = await scan(fake, fourth, { batch: false });
    assert.equal(told.boot.claimed, true);
    assert.equal(told.sent.length, 12);
    assert.equal(told.sent.includes('POST /$batch'), false);
    measured.push(['boot, first QR scan with batch: false in the page settings', told.sent.length, null]);
  });

  it('one read failing inside the batch is asked for again by itself; a throttled batch waits as long as it is told', async () => {
    const { fake, session } = await liveSharePoint();
    const [first, second, third] = await visitorCodes(session, 3);
    await scan(fake, first);
    fake.failNext({ status: 503, when: (entry) => entry.batched === true && entry.list === 'sections' });
    const partial = await scan(fake, second);
    assert.equal(partial.boot.claimed, true);
    assert.equal(partial.sent.length, 9);
    assert.equal(partial.sent[4], 'GET sections');
    assert.equal(partial.boot.experience.sections.length, 2);

    fake.failNext({ status: 429, retryAfter: 1, when: (entry) => entry.path.endsWith('/$batch') });
    const throttled = await scan(fake, third);
    assert.equal(throttled.boot.claimed, true);
    const at = fake.requests.findIndex((entry) => entry.path.endsWith('/$batch'));
    assert.ok(fake.requests[at + 1].at - fake.requests[at].at >= 1000, 'Retry-After: 1 was honoured before the reads were sent one by one');
    // Being throttled is not being unsupported: the page asks for a batch the next time.
    const [fourth] = await visitorCodes(session, 1);
    fake.reset();
    await pageBoot(ds, { qrToken: fourth.id, path: '/' });
    assert.equal(fake.count((entry) => entry.path.endsWith('/$batch')), 1);
  });

  it('the mock is as strict about a batch as SharePoint: token, boundary, encoded address, and JSON only when asked', async () => {
    const fake = createSharePointFake();
    await fake.add('clients', { AppId: 'c one', Name: 'One' });
    const send = (body, headers = {}) => fake.fetch(`${fake.siteUrl}/_api/$batch`, {
      method: 'POST', headers: { 'Content-Type': 'multipart/mixed; boundary=b1', 'X-RequestDigest': 'digest-token', ...headers }, body,
    });
    const part = (line, accept = 'Accept: application/json;odata=verbose') => ['--b1', 'Content-Type: application/http', 'Content-Transfer-Encoding: binary', '', line, accept, ''].join('\r\n');
    const read = (address) => `GET ${address} HTTP/1.1`;
    const list = `${fake.siteUrl}/_api/web/lists/getbytitle('${fake.titleOf('clients')}')/items`;
    // (Every item read names its columns, as the strict mock insists since Phase 10h.)
    const encoded = `${list}?$filter=AppId%20eq%20%27c%20one%27&$select=Id,AppId,Name`;

    assert.equal((await send(`${part(read(encoded))}\r\n--b1--\r\n`, { 'X-RequestDigest': '' })).status, 403, 'no write token');
    assert.equal((await send(`${part(read(encoded))}\r\n--b1--\r\n`, { 'Content-Type': 'application/json' })).status, 400, 'not multipart');
    const reply = await send([part(read(encoded)), part(read(`${list}?$filter=AppId eq 'c one'&$select=Id,AppId,Name`)), part(read(encoded), 'Accept: */*'), part(`POST ${list} HTTP/1.1`), '--b1--', ''].join('\r\n'));
    assert.equal(reply.status, 200);
    const mark = /boundary=(.+)$/.exec(reply.headers.get('Content-Type'))[1];
    const answers = (await reply.text()).split(`--${mark}`).slice(1, -1);
    assert.equal(answers.length, 4);
    assert.match(answers[0], /HTTP\/1\.1 200 OK[\s\S]*"AppId":"c one"/);
    assert.match(answers[1], /HTTP\/1\.1 400 /, 'an address with spaces in it is not a request line');
    assert.match(answers[2], /application\/atom\+xml[\s\S]*<feed/, 'without Accept: application/json a part is answered in Atom XML');
    assert.match(answers[3], /HTTP\/1\.1 400 [\s\S]*change set/, 'a write must be in a change set');
    assert.equal(fake.count(), 3, 'each batch is one request, whatever it carries');
  });
});

describe('saving: one cheap request per answer', () => {
  it('the first answer creates the item; every later answer is exactly one write, with no read and no version check', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const { store } = testStore();
    const visit = visitOf(track);
    await store.restore(visit, null); // boot read it: there is nothing saved yet
    fake.reset();

    store.record(visit, 'sec-trivia', answer('q-trivia-1', 'o-trivia-1-b', { correct: true }));
    await store.flush(visit, 'sec-trivia');
    const first = fake.requests.map(shape);
    assert.deepEqual(first, ['POST responses'], 'the item is created: a write names no item type since Prompt 26');
    measured.push(['first answer of a visit (the create)', fake.count(), null]);

    const per = [];
    for (let index = 2; index <= 15; index += 1) {
      fake.reset();
      store.record(visit, 'sec-trivia', answer(`q-extra-${index}`, `option-${index}`));
      await store.flush(visit, 'sec-trivia');
      per.push(fake.count());
      assert.deepEqual(fake.requests.map(shape), ['MERGE responses']);
      assert.equal(fake.requests[0].ifMatch, '*', 'a blind overwrite: no version to collide on');
    }
    assert.deepEqual(per, Array(14).fill(1));
    measured.push(['each answer after the first', 1, 1]);
    const stored = JSON.parse(fake.item('responses', track.id).ResponsesJson);
    assert.equal(stored.length, 15);
    assert.deepEqual(Object.keys(stored[0]), ['questionId', 'answer', 'firstAnswer', 'attempts', 'correct', 'answeredAt']);
    const item = fake.item('responses', track.id);
    assert.deepEqual([item.AppId, item.TrackId, item.SessionId, item.ClientId], [track.id, track.id, session.id, 'c-kroger']);
  });

  it('recording never waits for the network, and answers given while a save is out ride on the next one', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const { store } = testStore();
    const visit = visitOf(track);
    await store.restore(visit, null);
    fake.reset();
    const started = performance.now();
    store.record(visit, 'sec-trivia', answer('q-1', 'o-1'));
    await settle(); // the first answer's request is out now
    for (let index = 2; index <= 6; index += 1) store.record(visit, 'sec-trivia', answer(`q-${index}`, `o-${index}`));
    assert.ok(performance.now() - started < 50, 'six answers recorded without waiting for a reply');
    assert.equal(writes(fake).length, 1, 'one request is out, and only one');
    await store.flush(visit, 'sec-trivia');
    assert.equal(writes(fake).length, 2, 'six answers, two writes: the first, and one carrying the other five');
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson).length, 6);
    // And the store keeps working afterwards: a flush with nothing to save sends nothing and breaks nothing.
    await store.flush(visit, 'sec-trivia');
    store.record(visit, 'sec-trivia', answer('q-7', 'o-7'));
    await store.flush(visit, 'sec-trivia');
    assert.equal(writes(fake).length, 3);
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson).length, 7);
  });

  it('10 devices on one account answering 15 questions each stay under 20% of 3,000 requests per 5 minutes', async () => {
    const { fake, session } = await liveSharePoint();
    // Ten visitors with a personal QR code each, on firm iPads that share one signed-in account.
    const tokens = await visitorCodes(session, 10);
    fake.reset();

    /**
     * One device, start to finish, making the calls the screens make. Each device is its own
     * browser, so it starts with nothing remembered: no write token and no list metadata.
     */
    const idleCounts = [];
    async function device(token) {
      ds.configure({ sharePoint: fake.settings }); // a fresh page: every cache is empty
      const boot = await pageBoot(ds, { qrToken: token.id, path: '/' });
      assert.equal(boot.claimed, true);
      const { store } = testStore();
      const visit = visitOf(boot.track);
      await store.restore(visit, boot.own);
      await ds.recordParticipantVisit({ visitKey: `visit-${token.id}`, sessionId: session.id, clientId: 'c-kroger', page: 'participant', entryMode: 'client-visit', visitorId: boot.track.visitorId, visitorName: boot.track.participantName, trackId: boot.track.id, visitedAt: new Date().toISOString() });
      let answered = 0;
      // The hub, then each activity in turn until 15 questions are answered (the sample Kroger has
      // 6, so the rest are extra answers to one activity: the count is what matters here). Each activity opens from what the page holds
      // (Phase 10j: the scan read every enabled activity's questions beside the track).
      const liveSession = boot.experience.session;
      const sections = (await ds.getClientActivities('c-kroger', liveSession)).filter((section) => section.enabled);
      for (const section of sections) {
        const questions = await boot.held.questionsOf(section, sections);
        for (const question of questions) {
          if (answered === 15) break;
          const wrongFirst = answered % 5 === 0 && question.options.some((option) => option.correct === false);
          if (wrongFirst) {
            // A wrong first pick is saved at once, then the Retry settles it: two writes for this question.
            const miss = question.options.find((option) => option.correct === false).id;
            store.record(visit, section.id, { questionId: question.id, answer: miss, firstAnswer: miss, attempts: 1, correct: false });
            await settle();
          }
          const pick = question.options.find((option) => option.correct === true)?.id ?? question.options[0]?.id ?? 'Typed feedback';
          store.record(visit, section.id, { questionId: question.id, answer: pick, firstAnswer: pick, attempts: wrongFirst ? 2 : 1, correct: question.options.some((option) => option.correct === true) ? !wrongFirst : null });
          answered += 1;
          await settle();
        }
        await store.flush(visit, section.id); // completion waits for pending saves
        await ds.getClientActivities('c-kroger', liveSession); // back on the hub
      }
      // A third activity for the rest of the 15, opened like the others (held: no read).
      await boot.held.questionsOf(sections[0], sections);
      for (let extra = answered; extra < 15; extra += 1) {
        store.record(visit, 'sec-more', answer(`q-extra-${extra}`, 'option'));
        await settle();
      }
      await store.flush(visit, 'sec-more');
      await ds.getClientActivities('c-kroger', liveSession); // back on the hub
      // The finale checks progress against the server; the score comes from the answers already held.
      await ds.getClientActivities('c-kroger', liveSession);
      const stored = JSON.parse(fake.item('responses', boot.track.id).ResponsesJson).length;

      // Then the device sits on the hub or the finale for five minutes, and the page looks at what the facilitator did on its timer
      // (App.svelte's checkServer: ONE read of AppSettings, the session, its own track and, on the hub, the activities), every
      // 20 seconds give or take 20%, drawn from the same rule the page uses.
      const idleStart = fake.count();
      let at = nextDelay({ mode: 'idle' });
      let looks = 0;
      while (at <= 300_000) {
        const before = fake.count();
        const watch = await ds.readParticipantWatch({ sessionId: session.id, trackId: boot.track.id, clientId: 'c-kroger' });
        assert.equal(fake.count() - before, 1, 'a look is ONE request');
        assert.equal(watch.requests, 1);
        assert.equal(watch.session.id, session.id);
        assert.equal(watch.track.id, boot.track.id);
        assert.ok(watch.sections.length > 0, 'the hub gets its activities in the same request');
        looks += 1;
        at += nextDelay({ mode: 'idle' });
      }
      idleCounts.push({ requests: fake.count() - idleStart, looks });
      return stored;
    }

    // One after another, so each device's own share can be told apart; the fake counts them all
    // against the one account. (Saving at the same moment is the races suite's job.)
    const perDevice = [];
    const counts = [];
    for (const token of tokens) {
      const before = fake.count();
      counts.push(await device(token));
      perDevice.push(fake.count() - before);
    }
    assert.deepEqual(counts, Array(10).fill(15), 'every device has its 15 answers stored');
    assert.equal(fake.lists.get('responses').length, 10, 'one item per participant');
    const total = fake.count();
    const saves = writes(fake).length;
    const claim = fake.select((entry) => ['qrtokens', 'tracks'].includes(entry.list) || entry.path.endsWith('/$batch')).length;
    const idle = idleCounts.reduce((sum, entry) => sum + entry.requests, 0);
    assert.equal(idleCounts.length, 10);
    assert.ok(idle < 0.1 * 3000, `${idle} requests from ten devices sitting idle for five minutes: under 10% of 3,000 (300)`);
    assert.ok(idleCounts.every((entry) => entry.requests / 5 <= 4), 'and each device made at most 4 requests a minute');
    // The visit itself (QR scan to finale) is what this test has always counted; the idle minutes are reported on their own and added to the whole.
    const visit = total - idle;
    assert.ok(visit < 0.2 * 3000, `${visit} requests in all (${perDevice.join(', ')}); the budget is under 600`);
    assert.ok(total < 0.2 * 3000, `${total} requests with the idle five minutes added: still under 20% of 3,000`);
    assert.equal(fake.count((entry) => entry.faulted), 0);
    assert.equal(fake.select((entry) => entry.list === 'responses' && entry.ifMatch && entry.ifMatch !== '*').length, 0, 'no save carried a version to collide on');
    measured.push(['10 devices x 15 questions each, QR scan to finale, every device a fresh page (no idle polling)', visit, '< 600']);
    measured.push(['10 devices then idle on the hub for 5 minutes, one look every ~20 s (' + idleCounts.map((entry) => entry.looks).join(', ') + ' looks)', idle, '< 300']);
    measured.push(['  the visit and the idle five minutes together', total, '< 600']);
    measured.push(['  the first device (it also moves the session to in-progress)', perDevice[0], null]);
    measured.push(['  each later device', perDevice[9], null]);
    measured.push(['  answer saves in all (10 creates + overwrites; 3 questions per device were missed first and saved twice)', saves, null]);
    measured.push(['  requests that check the ten devices in (the code, one batch of reads, the track, the claim)', claim, null]);
  });
});

