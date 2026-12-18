// The participant storage suite, part 3: the one reader of a session's answers, the local and SharePoint adapters side by side, what
// openQrScan refuses and writes, and activateClient (Prompt 51, Phase F: moved unchanged out of scripts/test-participant-storage.js, which
// runs it).
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { MAX_TEXT_LENGTH } from '../../migration/src/lib/participant/pager-logic.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { readSessionResults } from '../../migration/src/lib/results/session-results.js';
import { createSharePointFake } from '../sharepoint-fake.js';
import { DAY, measured, mine, liveSharePoint, newVisit, listOf, answer, shape, sorted, useLocal } from './fixtures.js';

// ---- (e) One reader of a session's answers --------------------------------------------------------

describe('readSessionResponses reads a session\'s answers: one record for each participant and question', () => {
  /** Five participants, each with an item of their own. One missed first and got it on the Retry. */
  async function fiveAnswer(session) {
    const tracks = [];
    for (let index = 0; index < 5; index += 1) tracks.push(await newVisit(session.id));
    const [rightA, wrong, retried, rightB, rightC] = tracks;
    const own = (track, responses) => ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses });
    const at = '2026-10-11T12:00:00.000Z';
    const first = (answer, correct) => [{ questionId: mine('q-trivia-1'), answer, firstAnswer: answer, attempts: 1, correct, answeredAt: at }];
    await own(rightA, first(mine('o-trivia-1-b'), true));
    await own(wrong, first(mine('o-trivia-1-a'), false));
    // `retried` missed first and got it on the Retry: the FIRST answer (a) is the one that counts.
    await own(retried, [{ questionId: mine('q-trivia-1'), answer: mine('o-trivia-1-b'), firstAnswer: mine('o-trivia-1-a'), attempts: 2, correct: false, answeredAt: at },
      { questionId: 'q-open-feedback', answer: 'Great session', firstAnswer: 'Great session', attempts: 1, correct: null, answeredAt: at }]);
    await own(rightB, first(mine('o-trivia-1-b'), true));
    await own(rightC, first(mine('o-trivia-1-b'), true));
    return { rightA, wrong, retried, rightB, rightC };
  }
  const byOwner = (answers, questionId) => Object.fromEntries(answers.filter((entry) => entry.questionId === questionId).map((entry) => [entry.clientTrackId, entry]));

  it('returns one normalised answer per participant and question, in one request', async () => {
    const { fake, session } = await liveSharePoint();
    const people = await fiveAnswer(session);
    fake.reset();
    const answers = await ds.readSessionResponses(session.id);
    assert.equal(fake.count(), 1, 'one indexed query returns every participant item');
    assert.match(fake.requests[0].query, /SessionId eq '/);
    const trivia = byOwner(answers, mine('q-trivia-1'));
    assert.deepEqual(Object.keys(trivia).sort(), Object.values(people).map((track) => track.id).sort());
    assert.deepEqual([trivia[people.rightA.id].answer, trivia[people.rightA.id].attempts, trivia[people.rightA.id].correct], [mine('o-trivia-1-b'), 1, true]);
    assert.deepEqual([trivia[people.retried.id].answer, trivia[people.retried.id].finalAnswer, trivia[people.retried.id].attempts, trivia[people.retried.id].correct], [mine('o-trivia-1-a'), mine('o-trivia-1-b'), 2, false]);
    assert.deepEqual(Object.keys(answers[0]).sort(), ['answer', 'attempts', 'clientId', 'clientTrackId', 'correct', 'finalAnswer', 'firstAnswer', 'questionId', 'timestamp']);
    assert.equal(answers.find((entry) => entry.questionId === 'q-open-feedback').answer, 'Great session');
  });

  it('the tally Results and the exports show counts everyone, by first try', async () => {
    const { session } = await liveSharePoint();
    await fiveAnswer(session);
    const results = await readSessionResults(session.id);
    const question = results.sections.flatMap((section) => section.questions).find((entry) => entry.id === mine('q-trivia-1'));
    assert.equal(question.respondents, 5);
    const counts = Object.fromEntries(question.options.map((option) => [option.id, option.count]));
    assert.deepEqual(counts, { [mine('o-trivia-1-a')]: 2, [mine('o-trivia-1-b')]: 3, [mine('o-trivia-1-c')]: 0, [mine('o-trivia-1-d')]: 0 });
    assert.equal(results.tracks.length, 5);
  });

  it('an item with no TrackId is nobody\'s: its answers are not read, not counted and not reported, whether it is whole or damaged', async () => {
    const { fake, session } = await liveSharePoint();
    const people = await fiveAnswer(session);
    const before = await ds.readSessionResponsesChecked(session.id);
    assert.equal(before.answers.length, 6);
    // What an older page left behind, or a row somebody added by hand: the session's id as its AppId, and no TrackId.
    fake.add('responses', { AppId: session.id, Title: session.id, SessionId: session.id, ResponsesJson: JSON.stringify([
      { questionId: mine('q-trivia-1'), clientId: 'c-kroger', clientTrackId: people.wrong.id, answer: mine('o-trivia-1-d'), timestamp: '2026-10-11T12:00:00.000Z' },
      { questionId: mine('q-trivia-2'), clientId: 'c-kroger', clientTrackId: 'somebody-else', answer: mine('o-trivia-2-a'), timestamp: '2026-10-11T12:00:00.000Z' },
    ]) });
    assert.deepEqual(await ds.readSessionResponsesChecked(session.id), before, 'the same answers, and nothing said to be unreadable');
    const results = await readSessionResults(session.id);
    assert.equal(results.sections.flatMap((section) => section.questions).find((entry) => entry.id === mine('q-trivia-2')).respondents, 0, 'nobody is counted for it');
    fake.item('responses', session.id).ResponsesJson = '{oops';
    assert.deepEqual(await ds.readSessionResponsesChecked(session.id), before, 'damaged, it is still not a participant whose answers could not be read');
    assert.deepEqual(await ds.readSessionResponses(session.id), before.answers, 'and the reader that stops at a damaged item does not stop for it');
    const feed = await ds.readLiveFeed(session.id, { sectionIds: [], tolerant: true });
    assert.deepEqual([feed.answers.length, feed.unreadable], [6, []], 'the Live display\'s feed likewise');
  });

  it("lists a session's participant items a page at a time: about 60 in one indexed query", async () => {
    const { fake, session } = await liveSharePoint();
    for (let index = 0; index < 60; index += 1) {
      fake.add('responses', { AppId: `track-${index}`, TrackId: `track-${index}`, SessionId: session.id, ClientId: 'c-kroger', ResponsesJson: JSON.stringify([{ questionId: mine('q-trivia-1'), answer: mine('o-trivia-1-b'), firstAnswer: mine('o-trivia-1-b'), attempts: 1, correct: true, answeredAt: '2026-10-11T12:00:00.000Z' }]) });
    }
    fake.add('responses', { AppId: session.id, SessionId: session.id, ResponsesJson: '[]' }); // an item with no TrackId is not a participant's
    fake.add('responses', { AppId: 'elsewhere', TrackId: 'elsewhere', SessionId: 'another-session', ResponsesJson: '[]' });
    fake.reset();
    const page = await ds.listSessionParticipants(session.id);
    assert.equal(page.items.length, 60);
    assert.equal(page.next, null);
    assert.equal(fake.count(), 1);
    measured.push(["a session's 60 participant items (the leader report's read)", fake.count(), 1]);
    assert.deepEqual(Object.keys(page.items[0]).sort(), ['clientId', 'responses', 'sessionId', 'trackId']);

    const collected = [];
    let cursor = null;
    let pages = 0;
    do {
      const next = await ds.listSessionParticipants(session.id, { pageSize: 25, cursor });
      collected.push(...next.items);
      cursor = next.next;
      pages += 1;
    } while (cursor);
    assert.equal(pages, 3);
    assert.equal(new Set(collected.map((item) => item.trackId)).size, 60);
  });
});

// ---- (f) Both adapters -----------------------------------------------------------------------------

describe('the local adapter and the SharePoint adapter behave the same', () => {
  /** The same visit, the same steps; everything the app can observe is collected. */
  async function scenario() {
    const client = await ds.createClient({ id: 'c-parity', name: 'Parity & Co.', slug: 'parity', status: 'active', themeVersion: 3, theme: { version: 3, primary: '#045BCC', copy: { eventTitle: 'Parity Night' } } });
    await ds.createOption({ id: 'o-p-1', questionId: 'q-p-1', label: 'One', value: 'one', correct: false, imageUrl: null });
    await ds.createOption({ id: 'o-p-2', questionId: 'q-p-1', label: 'Two', value: 'two', correct: true, imageUrl: '/assets/two.png' });
    await ds.createQuestion({ id: 'q-p-1', sectionId: 'sec-p', type: 'single-select', prompt: 'Pick', optionIds: ['o-p-1', 'o-p-2'], order: 1, layout: 'image-grid' });
    await ds.createQuestion({ id: 'q-p-2', sectionId: 'sec-p', type: 'open-text-feedback', prompt: 'Say', optionIds: [], order: 2, layout: 'text-list' });
    await ds.createSection({ id: 'sec-p', title: 'Parity', order: 1, enabled: true, industryTags: [], questionIds: ['q-p-1', 'q-p-2'], clientId: client.id, description: 'Same on both' });
    const { session } = await ds.activateClient(client.id, '2026-12-01');
    // (Prompt 52, Phase 3: the session has its own copy of the activity; its answers name the copy's questions and options, on both adapters.)
    const copy = (id) => ds.copyIdFor(id, session.id);
    const again = await ds.activateClient(client.id, '2026-12-01');
    const live = await ds.getLiveExperience({ sessionId: session.id }); // (Prompt 72: by the session; other sessions of this folder are live too)
    const questions = await ds.getSectionQuestions(live.sections[0]);
    const fields = { trackId: 'track-parity', sessionId: session.id, clientId: client.id };
    const at = (seconds) => `2026-12-01T10:00:0${seconds}.000Z`;
    const none = await ds.getParticipantResponses('track-parity');
    const created = await ds.saveParticipantResponses({ ...fields, responses: [{ questionId: copy('q-p-1'), answer: copy('o-p-1'), firstAnswer: copy('o-p-1'), attempts: 1, correct: false, answeredAt: at(1) }] });
    await ds.saveParticipantResponses({ ...fields, responses: [
      { questionId: copy('q-p-1'), answer: copy('o-p-2'), firstAnswer: copy('o-p-1'), attempts: 2, correct: false, answeredAt: at(2) },
      { questionId: copy('q-p-2'), answer: 'Line one\n"quoted" & <b>', firstAnswer: 'Line one\n"quoted" & <b>', attempts: 1, correct: null, answeredAt: at(3) },
    ] }, created.ref);
    // A second device creating the same item collides and merges; the stored first answer wins.
    const collided = await ds.saveParticipantResponses({ ...fields, responses: [{ questionId: copy('q-p-1'), answer: copy('o-p-2'), firstAnswer: copy('o-p-2'), attempts: 1, correct: true, answeredAt: at(4) }] });
    const own = await ds.getParticipantResponses('track-parity');
    const all = (await ds.readSessionResponses(session.id)).map(({ timestamp, ...rest }) => ({ ...rest, stamped: typeof timestamp === 'string' }))
      .sort((left, right) => `${left.clientTrackId}${left.questionId}`.localeCompare(`${right.clientTrackId}${right.questionId}`));
    const page = await ds.listSessionParticipants(session.id);
    const tooLong = await ds.saveParticipantResponses({ ...fields, responses: [{ questionId: copy('q-p-2'), answer: 'x'.repeat(MAX_TEXT_LENGTH + 1) }] }, created.ref).then(() => 'saved', (error) => error.code);
    const results = await readSessionResults(session.id);
    // (The $batch step and the two probes of the tenant (Phase 9b) exist on SharePoint only: the local server has no batch endpoint and no such questions.)
    const selfTest = (await ds.runParticipantSelfTest()).filter(({ name }) => !name.includes('$batch') && !name.startsWith('Probe')).map(({ name, pass }) => [name, pass]);
    const removed = await ds.deleteParticipantResponses('track-parity');
    const hub = await ds.getClientActivities(client.id, live.session);
    const visitFields = { visitKey: 'visit-parity', sessionId: session.id, clientId: client.id, page: 'participant', entryMode: 'staff', displayName: 'Casey', visitedAt: '2026-12-01T10:00:00.000Z' };
    const visit = [await ds.recordParticipantVisit(visitFields), await ds.recordParticipantVisit(visitFields)];
    const visits = (await listOf('uservisitlogs', session.id)).map(({ id, page, displayName }) => [id, page, displayName]);
    return {
      hub, visit, visits,
      sessionId: session.id, sameSession: again.session.id === session.id,
      live: { status: live.status, client: live.client, flow: live.session.activityFlow, sectionIds: live.session.sectionIds, sections: live.sections },
      liveSince: typeof live.session.liveSince, liveUntil: typeof live.session.liveUntil, isLive: live.session.isLive, // (Prompt 72: the session's own row; the settings item's ActivatedAt and ActiveClientId until then)
      questions, none, collidedResponses: collided.responses, own: { ...own, ref: undefined }, all, page, tooLong,
      tally: results.sections[0].questions.map((question) => [question.id, question.respondents, question.options.map((option) => [option.id, option.count])]),
      selfTest, removed, after: await ds.getParticipantResponses('track-parity'),
    };
  }

  it('the same steps give identical records, answers, tallies and errors on both', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    const sharePoint = await scenario();
    useLocal();
    const local = await scenario();
    assert.deepEqual(local, sharePoint);
    // And the values are the ones intended, not merely equal.
    assert.equal(sharePoint.sessionId, 'parity-2026-12-01');
    assert.equal(sharePoint.sameSession, true);
    assert.equal(sharePoint.live.client.theme.copy.eventTitle, 'Parity Night');
    assert.equal(sharePoint.live.flow, 'sequential');
    assert.equal(sharePoint.questions[0].layout, 'image-grid');
    assert.equal(sharePoint.questions[0].options[1].imageUrl, '/assets/two.png');
    assert.equal(sharePoint.none, null);
    assert.deepEqual(sharePoint.collidedResponses.map((record) => [record.questionId, record.answer, record.firstAnswer, record.correct]), [
      ['q-p-1~parity-2026-12-01', 'o-p-2~parity-2026-12-01', 'o-p-1~parity-2026-12-01', false], ['q-p-2~parity-2026-12-01', 'Line one\n"quoted" & <b>', 'Line one\n"quoted" & <b>', null],
    ]);
    assert.equal(sharePoint.tooLong, 'answer-too-long');
    assert.equal(sharePoint.selfTest.every(([, pass]) => pass), true);
    assert.equal(sharePoint.after, null);
    assert.deepEqual(sharePoint.hub.map((section) => section.id), ['sec-p~parity-2026-12-01'], 'the session\'s own copy of the activity (Prompt 52, Phase 3), on both adapters');
    assert.deepEqual(sharePoint.tally[0].slice(0, 2), ['q-p-1~parity-2026-12-01', 1], 'and its answers are counted for the copy\'s question');
    assert.deepEqual(sharePoint.visits, [['visit-parity', 'participant', 'Casey']], 'logging the same visit twice leaves one row');
  });
});

// ---- openQrScan: what it refuses, in which words, and what a claim writes -----------------------------
// Until Phase 10c-2a this held openQrScan() to claimQrToken(), the legacy pages' check-in, case by case and word for word. That
// function is gone, so the codes and the words are written out here: they are what a guest reads on Welcome when a code cannot be used.

describe('openQrScan refuses with these codes and these words, and a claim writes this visit, on both adapters', () => {
  const REFUSALS = {
    unknown: ['token-unknown', "This QR code isn't recognized. Ask your facilitator for a new one."],
    used: ['token-used', 'This QR code has already been used. Ask your facilitator for a new code.'],
    'no-visitor': ['visitor-token-required', 'This code is not assigned to a visitor. Ask your facilitator for a visitor-specific code.'],
    'visitor-off': ['visitor-missing', 'This visitor code is no longer enabled. Ask your facilitator for help.'],
    'stray-visitor': ['unexpected-visitor', 'This visitor code is not valid for the active session mode.'],
    // (Prompt 66: a code made ahead for a session not yet live says so, and waits; it was 'This code is for a different session. ...'.
    // Prompt 72: live is the code's own session's row, whichever others are live. It was 'other-session': 'session-not-active', "This session
    // has not started yet. ...", asked while the settings item pointed at another session.)
    'not-live': ['session-not-live', 'This session is not live. Please try again when your host says it is time.'],
    // (Prompt 72, D4: a session left live past its day has ended for a guest; nothing is written, a person ends it.)
    'past-its-day': ['session-ended', 'This session has ended.'],
    'ended-unretired': ['token-expired', 'This QR code has expired because the session has ended.'],
    expired: ['token-expired', 'This QR code has expired because the session has ended.'],
  };

  /** Every refusal, each asked of a code in that state. Returns what the scan said, and what claim() then rejected with, by case. */
  async function refusals(day) {
    const { session } = await ds.activateClient('c-kroger', day);
    const said = {};
    const ask = async (name, tokenId) => {
      const scan = await ds.openQrScan(tokenId);
      const viaClaim = await scan.claim().then(() => null, ({ code, message }) => [code, message]);
      said[name] = { scan: scan.failure ? [scan.failure.code, scan.failure.message] : null, viaClaim, live: scan.experience.status };
    };
    const code = (options) => ds.provisionQrToken('c-kroger', session.id, options).then((token) => token.id);

    await ask('unknown', 'no-such-code');
    const spent = await code();
    await (await ds.openQrScan(spent)).claim();
    await ask('used', spent);
    const tracksBefore = (await ds.listClientTracks(session.id)).length;

    const staffCode = await code();
    const elsewhere = await code();
    await ds.updateSession(session.id, { participationMode: 'client-visit' });
    await ask('no-visitor', staffCode);
    const guest = await ds.createVisitor({ sessionId: session.id, displayName: 'Guest', enabled: true });
    const guestCode = await code({ visitorId: guest.id });
    const strayCode = await code({ visitorId: guest.id });
    await ds.updateVisitor(guest.id, { enabled: false }); // directly: setVisitorEnabled() would retire the codes too
    await ask('visitor-off', guestCode);
    await ds.updateVisitor(guest.id, { enabled: true });
    await ds.updateSession(session.id, { participationMode: 'staff' });
    await ask('stray-visitor', strayCode);

    await ds.stopLive(session.id);
    await ask('not-live', elsewhere);
    await ds.updateSession(session.id, { isLive: true, liveUntil: '2026-01-01T23:59:59.999Z' }); // (left live past its day)
    await ask('past-its-day', elsewhere);
    assert.equal((await ds.getQrToken(elsewhere)).used, false, 'neither refusal uses the code up');
    await ds.goLive({ sessionId: session.id });

    const late = await code();
    await ds.updateSession(session.id, { status: 'completed' }); // ended by hand: the code was never retired
    await ask('ended-unretired', late);
    const retired = ds.qrTokenStatus(await ds.getQrToken(late));
    await ds.reopenSession(session.id);
    const lapsed = await code();
    await ds.endSession(session.id); // retires it
    await ask('expired', lapsed);
    await ds.reopenSession(session.id);
    return { said, retired, tracksAdded: (await ds.listClientTracks(session.id)).length - tracksBefore };
  }

  /** A staff code and a visitor's code, each scanned and claimed. Returns the visit each made, and the state its code was left in. */
  async function claims(day) {
    const { session } = await ds.activateClient('c-kroger', day);
    const user = await ds.getCurrentUser();
    const scanned = async (options) => {
      const token = await ds.provisionQrToken('c-kroger', session.id, options);
      const scan = await ds.openQrScan(token.id);
      const track = await scan.claim();
      const now = await ds.getQrToken(token.id);
      return {
        track, tokenId: token.id, live: scan.experience.status, failure: scan.failure,
        code: [track.qrTokenId === token.id, now.used, now.clientTrackId === track.id, typeof now.usedAt, ds.qrTokenStatus(now)],
      };
    };
    const staff = await scanned();
    await ds.setSessionParticipationMode(session.id, 'client-visit');
    const guest = await ds.createVisitor({ sessionId: session.id, displayName: 'Jordan Lee', enabled: true });
    const visitor = await scanned({ visitorId: guest.id });
    return { session, user, guest, staff, visitor, status: (await ds.getSession(session.id)).status, tracks: (await ds.listClientTracks(session.id)).length };
  }

  for (const adapter of ['SharePoint', 'the local server']) {
    const open = async () => {
      if (adapter === 'SharePoint') {
        const fake = createSharePointFake();
        fake.install();
        ds.configure({ sharePoint: fake.settings });
        await seedPack(ds, samplePack());
      } else useLocal();
    };

    it(`${adapter}: every refusal has its code and its words, from the scan and from claim() alike, and writes no track`, async () => {
      await open();
      const { said, retired, tracksAdded } = await refusals('2026-11-21');
      assert.deepEqual(Object.keys(said).sort(), Object.keys(REFUSALS).sort(), 'the cases are the ones intended');
      for (const [name, { scan, viaClaim }] of Object.entries(said)) {
        assert.deepEqual(scan, REFUSALS[name], name);
        assert.deepEqual(viaClaim, REFUSALS[name], `${name}: claim() rejects with the same`);
      }
      assert.equal(retired, 'expired', 'a code whose session ended is retired by the scan');
      assert.equal(tracksAdded, 0);
      assert.equal(said['not-live'].live, 'not-live', 'the experience shown is the code\'s own session, which is not live');
      assert.equal(said['past-its-day'].live, 'not-live');
      assert.equal(said.expired.live, 'not-live');
      assert.equal(said.used.live, 'live');
    });

    it(`${adapter}: a claim that goes through writes the visit, with the guest's name or the account, and leaves the code used and linked to it`, async () => {
      await open();
      const { session, user, guest, staff, visitor, status, tracks } = await claims('2026-11-22');
      const plain = ({ id, createdAt, qrTokenId, ...rest }) => ({ ...rest, hasId: typeof id === 'string' && id.length > 0, stamped: !Number.isNaN(Date.parse(createdAt)) });
      const made = { sessionId: session.id, clientId: 'c-kroger', joinedVia: 'qr', resumeCount: 0, lastResumedAt: null, restartedAt: null, restartSectionId: null, hasId: true, stamped: true };
      // A staff code records the signed-in account (the local server has none); a visitor's code records the roster's name and no account.
      assert.deepEqual(plain(staff.track), { ...made, visitorId: null, participantName: null, sharePointUserId: user?.id ?? null });
      assert.deepEqual(plain(visitor.track), { ...made, visitorId: guest.id, participantName: 'Jordan Lee', sharePointUserId: null });
      assert.equal(user?.id ?? null, adapter === 'SharePoint' ? '42' : null);
      for (const kind of [staff, visitor]) {
        assert.equal(kind.failure, null);
        assert.equal(kind.live, 'live');
        assert.deepEqual(kind.code, [true, true, true, 'string', 'used']);
      }
      assert.equal(status, 'in-progress');
      assert.equal(tracks, 2);
    });
  }
});

// ---- Activation ------------------------------------------------------------------------------------

describe('activateClient', () => {
  // (Prompt 72: "... and points AppSettings at it" until live became the session's own row. The settings item is not written.)
  it("finds or creates the client's session for the day under a deterministic id, and makes it live by its own row", async () => {
    const { fake } = await liveSharePoint('c-dominos');
    const settings = fake.item('appsettings', 'default');
    assert.deepEqual([settings.ActiveSessionId ?? null, settings.ActiveClientId ?? null, settings.ActivatedAt ?? null], [null, null, null]);
    const session = fake.item('sessions', `dominos-${DAY}`);
    assert.equal(session.IsLive, true);
    assert.ok(!Number.isNaN(Date.parse(session.LiveSince)) && Date.parse(session.LiveUntil) > Date.now());
    // (Prompt 52, Phase 3, the owner's decision 3: the session lists its own copies of the client's two activities.)
    assert.deepEqual(JSON.parse(session.SectionIds), [mine('sec-dominos-history', 'dominos'), mine('sec-dominos-innovation', 'dominos')]);
    assert.deepEqual([session.ClientId, session.Status, session.ActivityFlow, session.ParticipationMode], ['c-dominos', 'not-started', 'sequential', 'staff']);
    assert.equal(session.SessionDate, `${DAY}T00:00:00Z`);
    // Another day is another session; the same day again is the same one.
    await ds.activateClient('c-dominos', '2026-10-12');
    await ds.activateClient('c-dominos', DAY);
    assert.deepEqual(fake.lists.get('sessions').map((row) => row.AppId).sort(), [`dominos-${DAY}`, 'dominos-2026-10-12']);
    assert.deepEqual([fake.item('sessions', `dominos-${DAY}`).IsLive, fake.item('sessions', 'dominos-2026-10-12').IsLive], [true, true], 'both are live: going live with one takes nothing from the other');
  });

  it('two admins going live at once cannot create a duplicate session', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await seedPack(ds, samplePack());
    const results = await Promise.allSettled([ds.activateClient('c-kroger', DAY), ds.activateClient('c-kroger', DAY), ds.activateClient('c-kroger', DAY)]);
    assert.deepEqual(results.map((result) => result.status), ['fulfilled', 'fulfilled', 'fulfilled']);
    assert.equal(fake.lists.get('sessions').filter((row) => row.AppId === `kroger-${DAY}`).length, 1);
    assert.equal(fake.lists.get('appsettings').length, 1);
    assert.deepEqual(new Set(results.map((result) => result.value.session.id)), new Set([`kroger-${DAY}`]));
  });

  it('refuses a bad date, a missing client, and a day whose session has ended', async () => {
    const { session } = await liveSharePoint();
    await assert.rejects(ds.activateClient('c-kroger', '11/10/2026'), { code: 'date-invalid' });
    await assert.rejects(ds.activateClient('c-nobody', DAY), { code: 'client-missing' });
    await ds.endSession(session.id);
    await assert.rejects(ds.activateClient('c-kroger', DAY), { code: 'session-ended' });
  });

  // (Prompt 52, Phase 3, the owner's decision 3. Until then: "an activity added later joins the session". A session owns its activities now: Go live
  // adds nothing of the client's to a session that exists.)
  // (Prompt 72, the owner's decision of 18 Dec 2026: Go live replaces nothing. Until then "switching client retires the previous session's
  // unscanned codes", and the code below was used up by Domino's going live.)
  it("another client going live leaves the first session's unscanned codes as they are, and an activity added to the client later does not join the session", async () => {
    const { fake, session } = await liveSharePoint();
    const token = await ds.provisionQrToken('c-kroger', session.id);
    await ds.activateClient('c-dominos', DAY);
    assert.deepEqual([fake.item('qrtokens', token.id).Used, fake.item('qrtokens', token.id).ExpiredAt ?? null], [false, null]);
    await ds.createSection({ id: 'sec-late', title: 'Late', order: 9, enabled: true, industryTags: [], questionIds: [], clientId: 'c-kroger' });
    const again = await ds.activateClient('c-kroger', DAY);
    assert.ok(!again.session.sectionIds.includes('sec-late'));
    assert.deepEqual(again.session.sectionIds, session.sectionIds, 'the session lists what it listed');
  });

  // (Prompt 72: live is the session's own row, and its client is the one the session names. Until then the settings item named both, and a
  // session named there with no client beside it was 'client-missing' at two reads; this test began with that case.)
  it('a session that is not live is not shown, a live one is its client\'s, and an activity with no client is shown to nobody and costs no read', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await ds.createClient({ id: 'c-own', name: 'Own Co.', status: 'active' });
    await ds.createSection({ id: 'sec-none', title: 'Nobody\'s', order: 1, enabled: true, industryTags: [], questionIds: [] });
    await ds.createSession({ id: 's-own', clientId: 'c-own', date: DAY, sectionIds: ['sec-none'], status: 'not-started' });
    fake.reset();
    const unnamed = await ds.getLiveExperience({ sessionId: 's-own' });
    assert.deepEqual([unnamed.status, unnamed.reason, unnamed.client, unnamed.sections], ['not-live', 'session-not-live', null, []]);
    assert.deepEqual(fake.requests.map(shape), ['GET sessions'], 'the session says whether it is live, missing or ended; nothing else is read for it');

    // Live as Go live makes it. The activity the session lists belongs to no client, so it is not among this client's: there are none.
    await ds.goLive({ sessionId: 's-own' });
    fake.reset();
    const live = await ds.getLiveExperience();
    assert.deepEqual([live.status, live.client.id, live.sections], ['live', 'c-own', []]);
    assert.deepEqual(sorted(fake.requests.map(shape)), ['GET clients', 'GET sections', 'GET sessions'], 'three reads: the settings item is not one of them');
    assert.equal(fake.count((entry) => entry.list === 'sections' && entry.query.includes('AppId eq')), 0, 'and none of them for the session\'s own list of activities');
    // The hub's two reads and the page's timer say the same, at the same cost.
    fake.reset();
    assert.deepEqual((await ds.getSessionActivities('s-own', 'c-own')).sections, []);
    assert.deepEqual(await ds.getClientActivities('c-own', live.session), []);
    assert.deepEqual((await ds.readParticipantWatch({ sessionId: 's-own', clientId: 'c-own' })).sections, []);
    assert.equal(fake.count((entry) => [entry, ...(entry.parts ?? [])].some((read) => read.list === 'sections' && read.query.includes('AppId eq'))), 0);
    assert.equal(fake.count((entry) => entry.method !== 'GET' && !entry.path.endsWith('/$batch') && !entry.path.endsWith('/contextinfo')), 0, 'a participant load writes nothing');

    // Given the client, it is that client's.
    await ds.updateSection('sec-none', { clientId: 'c-own' });
    assert.deepEqual((await ds.getLiveExperience()).sections.map((section) => section.id), ['sec-none']);
  });
});

