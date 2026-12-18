// The participant storage suite, part 6: Phase 9b (a damaged answer item, removing a visit with no answers) and Phase 10c-2a (no answer
// item of a session's own, no filter on a Yes/No column); then that no request of the suite reached another list (Prompt 51, Phase F: moved
// unchanged out of scripts/test-participant-storage.js, which runs it last, so that the check sees every request the suite sent).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { STRAYS, TITLE, UNINDEXED } from '../sharepoint-fake.js';
import { measured, liveSharePoint, newVisit, listOf, answer, shape, sorted, visitorCodes, freshPage, localBase, useLocal } from './fixtures.js';

// ---- Phase 9b (DI-6): one damaged answer item must not stop the rest -------------------------------------------------------
// A Responses item whose ResponsesJson is not a JSON list (a hand edit, a rich-text column) used to make readSessionResponses, readLiveFeed
// and getSessionResults throw for the WHOLE session. Reading it as empty would drop a participant without a word, so the decision is:
// show the rest and say what could not be read. readSessionResponsesChecked() and readLiveFeed({ tolerant: true }) return the readable
// answers and `unreadable: [{ id, reason }]`; the readers that throw, and the participant page's own reads, are untouched.

describe('Phase 9b, DI-6: one damaged answer item does not stop the rest of a session\'s results', () => {
  const at = '2026-10-11T12:00:00.000Z';
  const good = (questionId, value) => [{ questionId, answer: value, firstAnswer: value, attempts: 1, correct: null, answeredAt: at }];
  const DAMAGE = ['{oops', '{"a":1}', '"words"', '7', 'null'];
  const sortedIds = (list) => list.map((entry) => entry.id).sort();

  /** Six visits: two with good items, then one damaged item for each kind of damage on SharePoint (four of them are enough on the local server). */
  async function visits(session) {
    const tracks = [];
    for (let index = 0; index < 2 + DAMAGE.length; index += 1) tracks.push(await newVisit(session.id));
    for (const track of tracks.slice(0, 2)) await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: good('q-trivia-1', 'o-trivia-1-b') });
    return tracks;
  }

  it('SharePoint: the readable answers come back, the damaged items are named with a reason, and still in ONE request', async () => {
    const { fake, session } = await liveSharePoint();
    const tracks = await visits(session);
    const damaged = tracks.slice(2);
    damaged.forEach((track, index) => fake.add('responses', { AppId: track.id, Title: track.id, TrackId: track.id, SessionId: session.id, ClientId: 'c-kroger', ResponsesJson: DAMAGE[index] }));
    fake.reset();
    const checked = await ds.readSessionResponsesChecked(session.id);
    assert.equal(fake.count(), 1, 'one indexed query for every item');
    assert.deepEqual(sorted(checked.answers.map((entry) => entry.clientTrackId)), sorted(tracks.slice(0, 2).map((track) => track.id)), 'only the readable items are counted');
    assert.deepEqual(sortedIds(checked.unreadable), sorted(damaged.map((track) => track.id)), 'exactly the damaged ones are named');
    for (const entry of checked.unreadable) assert.match(entry.reason, /^its saved answers are not (valid JSON|a list)$/);
    assert.equal(checked.unreadable.find((entry) => entry.id === damaged[0].id).reason, 'its saved answers are not valid JSON');
    assert.equal(checked.unreadable.find((entry) => entry.id === damaged[1].id).reason, 'its saved answers are not a list');
    // The reader everything else uses is as it was: a hard stop, with the item named.
    await assert.rejects(ds.readSessionResponses(session.id), /ResponsesJson (must contain a JSON array|contains invalid JSON)|contains invalid JSON/);
  });

  it('SharePoint: an item with nothing in it is an empty list, not a damaged one', async () => {
    const { fake, session } = await liveSharePoint();
    const [track] = await visits(session);
    const blank = await newVisit(session.id);
    fake.add('responses', { AppId: blank.id, Title: blank.id, TrackId: blank.id, SessionId: session.id, ClientId: 'c-kroger', ResponsesJson: '' });
    const checked = await ds.readSessionResponsesChecked(session.id);
    assert.deepEqual(checked.unreadable, []);
    assert.ok(checked.answers.some((entry) => entry.clientTrackId === track.id));
  });

  it('SharePoint: the Live display\'s feed does the same, in its one request, and only when asked to', async () => {
    const { fake, session } = await liveSharePoint();
    const tracks = await visits(session);
    fake.add('responses', { AppId: tracks[2].id, Title: tracks[2].id, TrackId: tracks[2].id, SessionId: session.id, ClientId: 'c-kroger', ResponsesJson: '{oops' });
    const sectionIds = session.sectionIds ?? [];
    fake.reset();
    const feed = await ds.readLiveFeed(session.id, { sectionIds, tolerant: true });
    assert.equal(feed.requests, 1);
    assert.deepEqual(feed.unreadable.map((entry) => entry.id), [tracks[2].id]);
    assert.equal(new Set(feed.answers.map((entry) => entry.clientTrackId)).size, 2);
    await assert.rejects(ds.readLiveFeed(session.id, { sectionIds }), /ResponsesJson|JSON/);
    const clean = await liveSharePoint();
    assert.deepEqual((await ds.readLiveFeed(clean.session.id, { sectionIds: [], tolerant: true })).unreadable, [], 'a session with nothing damaged says so');
  });

  it('SharePoint: a participant whose OWN item is damaged still cannot start, but is told in words, with a code the page can recognise', async () => {
    const { fake, session } = await liveSharePoint();
    const [track] = await visits(session);
    const item = fake.lists.get('responses').find((row) => row.AppId === track.id);
    item.ResponsesJson = '{oops';
    const failure = await ds.getParticipantResponses(track.id).then(() => null, (error) => error);
    assert.ok(failure, 'it still fails');
    assert.equal(failure.code, 'responses-unreadable');
    assert.match(failure.message, /^Your saved answers could not be read/);
    assert.doesNotMatch(failure.message, /ResponsesJson|JSON|undefined|Error:/, 'no jargon and no stack');
    assert.match(failure.message, /facilitator/);
  });

  it('the local server: the same session, the same answers and the same list of damaged items', async () => {
    useLocal();
    const { session } = await ds.activateClient('c-kroger', '2026-10-21');
    const tracks = await visits(session);
    const damaged = tracks.slice(2, 6);
    const kinds = ['garbage', { a: 1 }, 7, 'null'];
    for (const [index, track] of damaged.entries()) {
      const sent = await fetch(`${localBase}/participantresponses`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: track.id, trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: kinds[index] }) });
      assert.equal(sent.status, 201);
    }
    const checked = await ds.readSessionResponsesChecked(session.id);
    assert.deepEqual(sorted(checked.answers.map((entry) => entry.clientTrackId)), sorted(tracks.slice(0, 2).map((track) => track.id)));
    assert.deepEqual(sortedIds(checked.unreadable), sorted(damaged.map((track) => track.id)));
    assert.ok(checked.unreadable.every((entry) => entry.reason === 'its saved answers are not a list'));
    const feed = await ds.readLiveFeed(session.id, { sectionIds: [], tolerant: true });
    assert.deepEqual(sortedIds(feed.unreadable), sorted(damaged.map((track) => track.id)));
    assert.equal(new Set(feed.answers.map((entry) => entry.clientTrackId)).size, 2);
  });

  it('the tolerant reader is beside the others: the readers that throw, and the participant page\'s own reads, are the functions they were', () => {
    assert.equal(typeof ds.readSessionResponsesChecked, 'function');
    assert.equal(ds.readSessionResponses.length, 1);
    assert.equal(ds.readLiveFeed.length, 1, 'readLiveFeed keeps its one required argument');
  });
});

// ---- Phase 9b (DI-9): removing a visit that has no answers -------------------------------------------------------------------
// A visit nobody uses (a guest whose first scan was cut off, a visit made while testing) used to stay in Results and the report for ever.
// removeEmptyVisit() takes it away, and only it: it re-reads the visit's answers first and refuses if any have arrived, it refuses on an ended
// session (a past report must not change silently), it never touches the QR code (which stays used) or the roster, and it removes the visit's
// own answer item only when that item is empty.

let visitDays = 0;
for (const [name, open] of [
  ['SharePoint', () => liveSharePoint()],
  ['the local server', async () => {
    useLocal();
    const { session } = await ds.activateClient('c-kroger', `2026-11-${String(10 + (visitDays += 1)).padStart(2, '0')}`);
    return { fake: null, session };
  }],
]) {
  describe(`Phase 9b, DI-9: removeEmptyVisit, on ${name}`, () => {
    const REFUSAL = 'This visit now has answers, so it was not removed.';
    const answerOf = () => [{ questionId: 'q-trivia-1', answer: 'o-trivia-1-b', firstAnswer: 'o-trivia-1-b', attempts: 1, correct: null, answeredAt: '2026-10-11T12:00:00.000Z' }];
    const tracksOf = async (session) => (await ds.listClientTracks(session.id)).map((track) => track.id);
    const page = (fake) => (fake ? freshPage({ sharePoint: fake.settings }) : Promise.resolve(ds));
    const visit = (session) => newVisit(session.id);
    const save = (session, track, responses) => ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses });

    it('removes a visit with no answers, and nothing else: the QR code stays used, the guest stays on the roster, other visits stay', async () => {
      const { fake, session } = await open();
      const other = await visit(session); // (made before the session is switched to guests: a staff visit)
      const [token] = await visitorCodes(session, 1);
      const guest = await (await (await page(fake)).openQrScan(token.id)).claim();
      const roster = await listOf('visitorroster', session.id);
      assert.deepEqual(sorted(await tracksOf(session)), sorted([guest.id, other.id]));
      assert.equal((await ds.getQrToken(token.id)).used, true);
      assert.deepEqual(await ds.removeEmptyVisit(guest.id), { removed: true, leftovers: 0 });
      assert.deepEqual(await tracksOf(session), [other.id], 'only that visit went');
      const code = await ds.getQrToken(token.id);
      assert.equal(code.used, true, 'the code stays used: the guest needs a replacement code to start again');
      assert.equal(code.clientTrackId, guest.id, 'and it was not touched at all');
      assert.deepEqual(await listOf('visitorroster', session.id), roster, 'the roster is as it was');
      await assert.rejects(ds.removeEmptyVisit(guest.id), (error) => error.code === 'visit-missing' && /already gone/.test(error.message), 'asked twice, it says it is gone');
    });

    it('removes the visit\'s own answer item too when that item is empty, and not before the visit itself', async () => {
      const { session } = await open();
      const track = await visit(session);
      await save(session, track, []);
      assert.notEqual(await ds.getParticipantResponses(track.id), null, 'an empty item exists');
      assert.deepEqual(await ds.removeEmptyVisit(track.id), { removed: true, leftovers: 0 });
      assert.deepEqual(await tracksOf(session), []);
      assert.equal(await ds.getParticipantResponses(track.id), null, 'and it is gone');
    });

    it('re-reads the visit\'s answers first: one that arrived since the screen was drawn stops the removal, and nothing is deleted', async () => {
      const { session } = await open();
      const track = await visit(session);
      const other = await visit(session);
      await save(session, track, answerOf()); // the iPad answered a moment after Results showed "not started"
      await assert.rejects(ds.removeEmptyVisit(track.id), (error) => error.code === 'visit-has-answers' && error.message === REFUSAL);
      assert.deepEqual(sorted(await tracksOf(session)), sorted([track.id, other.id]), 'the visit is still there');
      assert.equal((await ds.getParticipantResponses(track.id)).responses.length, 1, 'and so is its answer');
    });

    it('never on an ended session: a past report must not change silently', async () => {
      const { session } = await open();
      const track = await visit(session);
      await ds.endSession(session.id);
      await assert.rejects(ds.removeEmptyVisit(track.id), (error) => error.code === 'session-ended' && /has ended/.test(error.message));
      assert.deepEqual(await tracksOf(session), [track.id], 'nothing was removed');
      await ds.reopenSession(session.id);
      assert.deepEqual(await ds.removeEmptyVisit(track.id), { removed: true, leftovers: 0 }, 'reopened, it can be');
    });

    it('a visit whose saved answers cannot be read is not "empty": it is refused, and left for the facilitator to mend', async () => {
      const { fake, session } = await open();
      const track = await visit(session);
      await save(session, track, answerOf());
      if (fake) fake.lists.get('responses').find((row) => row.AppId === track.id).ResponsesJson = '{oops';
      else await fetch(`${localBase}/participantresponses/${track.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ responses: 'oops' }) });
      await assert.rejects(ds.removeEmptyVisit(track.id), (error) => error.code === 'visit-unreadable' && /cannot be read/.test(error.message));
      assert.deepEqual(await tracksOf(session), [track.id]);
    });
  });
}

// ---- Phase 10c-2a: a session has no answer item of its own, so nothing looks for one, clears one or makes one ----------------------
// Until then a restart cleared the visit's answers in "the session's shared item" as well (AppId = the session's id), which only the
// legacy pages wrote; on SharePoint that clearing MADE the item, empty, when there was none. Removing a visit read it.

describe('Phase 10c-2a: nothing looks for a session\'s own answer item', () => {
  const forTheSession = (session) => (entry) => entry.list === 'responses' && entry.query.includes(`AppId eq '${session.id}'`);

  it('SharePoint: a restart reads the activity once, clears the participant\'s own item and stamps the visit: 8 requests on a fresh page, and no item is made for the session', async () => {
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [answer('q-trivia-1', 'o-trivia-1-b', { correct: true }), answer('q-brand-1', 'o-brand-1-b', { correct: true })] });
    const page = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    assert.deepEqual(await page.restartParticipantTrack(track.id, { sectionId: 'sec-trivia' }), { removed: 1 });
    // The activity; the participant's item and its overwrite (with the write token); the visit, then its update (which reads it at its
    // version, and the list's columns the first time a page writes to Tracks).
    assert.deepEqual(sorted(fake.requests.map(shape)), ['GET responses', 'GET sections', 'GET tracks', 'GET tracks', 'GET tracks', 'MERGE responses', 'MERGE tracks', 'POST /contextinfo']);
    measured.push(['restarting one activity of a visit (fresh page; 14 before Phase 10c-2a, 9 before Prompt 26)', fake.count(), 8]);
    assert.equal(fake.count(forTheSession(session)), 0, 'nothing asks for an item with the session\'s id');
    assert.equal(fake.count((entry) => entry.list === 'responses' && entry.method === 'POST'), 0, 'and none is made');
    assert.deepEqual(fake.lists.get('responses').map((row) => row.AppId), [track.id], 'the list holds the participant\'s item and nothing else');
    assert.ok((await ds.getClientTrack(track.id)).restartedAt);
    fake.reset();
    assert.deepEqual(await page.restartParticipantTrack(track.id), { removed: 1 });
    assert.deepEqual(sorted(fake.requests.map(shape)), ['GET responses', 'GET tracks', 'GET tracks', 'MERGE responses', 'MERGE tracks']);
    measured.push(['restarting a visit from the beginning (the same page again; 7 before)', fake.count(), 5]);
  });

  it('SharePoint: removing a visit is five requests: the visit, its session, its own item, and the delete (six with an empty item)', async () => {
    const { fake, session } = await liveSharePoint();
    const empty = await newVisit(session.id);
    const withItem = await newVisit(session.id);
    await ds.saveParticipantResponses({ trackId: withItem.id, sessionId: session.id, clientId: 'c-kroger', responses: [] });
    fake.reset();
    await ds.removeEmptyVisit(empty.id);
    const bare = fake.count();
    fake.reset();
    await ds.removeEmptyVisit(withItem.id);
    const full = fake.count();
    assert.deepEqual([bare, full], [5, 6], `${bare} and ${full} requests`);
    assert.ok(fake.requests.every((entry) => !new RegExp(`${TITLE.qrtokens}|${TITLE.visitorroster}`).test(entry.path)), 'it never asked for a code or the roster');
    assert.equal(fake.count(forTheSession(session)), 0, 'nor for an item with the session\'s id');
    measured.push(['removing a visit with no answers (6 before Phase 10c-2a)', bare, 5], ['removing a visit that has an empty answer item (7 before)', full, 6]);
  });
});

// ---- Phase 10c-2a (F1): no request filters on a Yes/No column -------------------------------------------------------------------
// Five things retire the codes nobody scanned: disabling a guest, changing how people are identified, End session, Go live over another
// session, and making an existing session live. Each asked for them with `Used eq 'false'`: a Yes/No column compared with a quoted
// word, which only the mocked REST had ever answered (it compares text). They now read the session's codes by the indexed SessionId
// (and VisitorId for one guest) and test `used` in the browser, so nothing rests on how SharePoint compares a Yes/No column.

for (const adapter of ['SharePoint', 'the local server']) {
  it(`${adapter}: the three ways codes are retired (Go live retires none, Prompt 72) read them by session and never filter on Used; they retire exactly the unscanned ones`, async () => {
    let fake = null;
    let session;
    if (adapter === 'SharePoint') ({ fake, session } = await liveSharePoint());
    else { useLocal(); ({ session } = await ds.activateClient('c-kroger', '2026-11-25')); }
    const day = session.date ?? session.id.slice(-10);
    const state = async (token) => { const now = await ds.getQrToken(token.id); return [ds.qrTokenStatus(now), now.used, Boolean(now.expiredAt)]; };
    const RETIRED = ['expired', true, true];
    const SCANNED = ['used', true, false];
    const scan = async (token) => (await ds.openQrScan(token.id)).claim();
    const guestWithCode = async (name) => {
      const visitor = await ds.createVisitor({ sessionId: session.id, displayName: name, enabled: true });
      return { visitor, code: await ds.provisionQrToken('c-kroger', session.id, { visitorId: visitor.id }) };
    };

    // 1. Disabling a guest retires that guest's unscanned code, and only theirs.
    await ds.setSessionParticipationMode(session.id, 'client-visit');
    const [joined, off, other] = [await guestWithCode('Joined'), await guestWithCode('Switched off'), await guestWithCode('Another')];
    await scan(joined.code);
    await ds.setVisitorEnabled(off.visitor.id, false);
    assert.deepEqual([await state(joined.code), await state(off.code), await state(other.code)], [SCANNED, RETIRED, ['unused', false, false]]);
    // 2. Back to staff sign-in: every visitor's unscanned code is retired; a scanned one is as it was.
    await ds.setSessionParticipationMode(session.id, 'staff');
    assert.deepEqual([await state(joined.code), await state(other.code)], [SCANNED, RETIRED]);
    // 3. End session retires the unscanned codes of that session.
    const [used, waiting] = [await ds.provisionQrToken('c-kroger', session.id), await ds.provisionQrToken('c-kroger', session.id)];
    await scan(used);
    await ds.endSession(session.id);
    assert.deepEqual([await state(used), await state(waiting)], [SCANNED, RETIRED]);
    // 4. (Prompt 72, the owner's decision of 18 Dec 2026: many sessions are live at once.) Going live with another client replaces
    //    nothing, so the codes of this session are as they were.
    await ds.reopenSession(session.id);
    const left = await ds.provisionQrToken('c-kroger', session.id);
    const dominos = await ds.activateClient('c-dominos', day);
    assert.deepEqual(await state(left), ['unused', false, false]);
    // 5. And neither does making an existing session live.
    const theirs = await ds.provisionQrToken('c-dominos', dominos.session.id);
    await ds.goLive({ sessionId: session.id });
    assert.deepEqual([await state(theirs), await state(left), await state(used), await state(joined.code)], [['unused', false, false], ['unused', false, false], SCANNED, SCANNED]);

    if (fake) {
      const reads = fake.requests.flatMap((entry) => [entry, ...(entry.parts ?? [])]).filter((entry) => entry.list === 'qrtokens' && entry.method === 'GET');
      assert.deepEqual(reads.filter((entry) => /\bUsed eq\b/.test(entry.query)).map((entry) => entry.query), [], 'no read of the codes filters on the Yes/No column');
      // (The columns a read names come after its filter since Phase 10h.)
      const filterOf = (entry) => entry.query.replace(/&\$select=[^&]*$/, '');
      const bySession = reads.filter((entry) => /\(SessionId eq '[^']+'\)$/.test(filterOf(entry)) && !entry.query.includes('AppId eq'));
      assert.ok(bySession.length >= 2, `the codes are read by the indexed SessionId (${bySession.length} such reads)`);
      assert.equal(reads.filter((entry) => /\(VisitorId eq '[^']+'\) and \(SessionId eq '[^']+'\)$/.test(filterOf(entry))).length, 1, 'and by VisitorId and SessionId for one guest');
    }
  });
}

// Phase 10b: every fake also holds the other set of lists (the prefixed ones; or the plain ones, when this suite is run a second time
// with PMS_TEST_LIST_PREFIX and its own lists are the prefixed ones). A request to them is answered, as a second copy's lists would
// answer on a real site, so nothing else in this suite would notice one: this does.
it('no request of this suite reached a list that is not its own', () => {
  assert.deepEqual(STRAYS.map((entry) => `${entry.method} ${entry.title}`), []);
  assert.deepEqual(UNINDEXED.map((entry) => `${entry.list}.${entry.unindexed}`), [], 'and none filtered on a column the schema does not index');
});
