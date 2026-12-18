// The participant storage suite, part 5: Phase 9a: "Click here to begin" makes one visit, and a scan that was cut off leaves none behind
// (Prompt 51, Phase F: moved unchanged out of scripts/test-participant-storage.js, which runs it).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { SUITE_PREFIX, TITLE, createSharePointFake } from '../sharepoint-fake.js';
import { ROOT, DAY, liveSharePoint, newVisit, visitorCodes, freshPage, localBase, useLocal } from './fixtures.js';

// ---- Phase 9a: "Click here to begin" -------------------------------------------------------------------
// The legacy pages' own way in made a new track every call and then had to write the session. A press whose reply was lost, pressed
// again, left a second visit that the results count as a participant who answered nothing; and on a site where participants may only
// read Sessions (which is what the runbook's permission list said) nobody could begin at all, each press leaving one more.
// beginVisit() is the participant page's own: the caller's id, and the session write tried, not required. (Until Phase 10c-2a these
// tests held it to the legacy function, which is gone; what it makes and what it refuses are now written out here.)

describe('beginVisit: one visit however often it is pressed, and no need to write the session', () => {
  const tracksOf = async (sessionId) => (await ds.listClientTracks(sessionId)).length;

  for (const adapter of ['SharePoint', 'the local server']) {
    const open = async (date) => {
      let fake = null;
      if (adapter === 'SharePoint') {
        fake = createSharePointFake();
        fake.install();
        ds.configure({ sharePoint: fake.settings });
        await seedPack(ds, samplePack());
      } else useLocal();
      const { session } = await ds.activateClient('c-kroger', date);
      return { fake, session };
    };

    it(`${adapter}: the visit it makes is a manual visit of that account in that session, with the id it was given`, async () => {
      const { session } = await open('2026-12-01');
      const id = crypto.randomUUID();
      const track = await ds.beginVisit(id, session.id, 'c-kroger', { sharePointUserId: '42' });
      const expected = {
        id, sessionId: session.id, clientId: 'c-kroger', joinedVia: 'manual', qrTokenId: null, visitorId: null, participantName: null,
        sharePointUserId: '42', resumeCount: 0, lastResumedAt: null, restartedAt: null, restartSectionId: null, createdAt: 'a time',
      };
      const plain = ({ createdAt, ...rest }) => ({ ...rest, createdAt: Number.isNaN(Date.parse(createdAt)) ? createdAt : 'a time' });
      assert.deepEqual(plain(track), expected);
      assert.deepEqual(plain(await ds.getClientTrack(id)), expected, 'and so is what was stored');
      assert.equal((await ds.getSession(session.id)).status, 'in-progress', 'the first visit moves the session on');
    });

    it(`${adapter}: pressed again with the same id, it finds the visit it made and makes no other`, async () => {
      const { session } = await open('2026-12-02');
      const id = crypto.randomUUID();
      const first = await ds.beginVisit(id, session.id, 'c-kroger', { sharePointUserId: '42' });
      const second = await ds.beginVisit(id, session.id, 'c-kroger', { sharePointUserId: '42' });
      assert.equal(second.id, first.id);
      assert.equal(second.createdAt, first.createdAt, 'the same record, not a new one');
      assert.equal(await tracksOf(session.id), 1);
    });

    it(`${adapter}: it refuses with these codes and these words, and writes nothing`, async () => {
      const { session } = await open('2026-12-03');
      const said = async (sessionId) => { try { await ds.beginVisit(crypto.randomUUID(), sessionId, 'c-kroger'); return null; } catch (error) { return [error.code, error.message]; } };
      // Guests only: a visit needs a personal code.
      await ds.setSessionParticipationMode(session.id, 'client-visit');
      assert.deepEqual(await said(session.id), ['visitor-required', 'Scan the visitor QR code provided by your facilitator.']);
      await ds.setSessionParticipationMode(session.id, 'staff');
      // Ended.
      await ds.endSession(session.id);
      assert.deepEqual(await said(session.id), ['session-ended', 'This session has ended.']);
      await ds.reopenSession(session.id);
      // (Prompt 72: reopened, it is not live until Go live is pressed again; and a session left live past its day has ended for a guest. Until
      // then the refusal here was 'session-not-active', "Your facilitator changed the active session. ...", once another client went live.)
      assert.deepEqual(await said(session.id), ['session-not-live', 'This session is not live. Please try again when your host says it is time.']);
      await ds.updateSession(session.id, { isLive: true, liveUntil: '2026-01-01T23:59:59.999Z' });
      assert.deepEqual(await said(session.id), ['session-ended', 'This session has ended.']);
      await ds.updateSession(session.id, { isLive: false });
      // Something else going live changes nothing for this session.
      const other = await ds.activateClient('c-dominos', '2026-12-03');
      assert.deepEqual(await said(session.id), ['session-not-live', 'This session is not live. Please try again when your host says it is time.']);
      // No such session.
      assert.deepEqual(await said('no-such-session'), ['session-missing', 'That session no longer exists.']);
      assert.equal(await tracksOf(session.id), 0);
      assert.equal(await tracksOf(other.session.id), 0);
    });
  }

  it('SharePoint: the track was written but the reply was lost (503): the next press finds it, and there is one visit', async () => {
    const { fake, session } = await liveSharePoint();
    const id = crypto.randomUUID();
    // The server applies the create and then answers 503: beforeCreate runs inside the fake, so the row is there when the fault is returned.
    let applied = false;
    const realFetch9a = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const response = await realFetch9a(url, options);
      if (!applied && (options.method ?? 'GET') === 'POST' && new RegExp(`${TITLE.tracks}'\\)\\/items$`).test(decodeURIComponent(String(url)))) {
        applied = true;
        return new Response(JSON.stringify({ error: { message: { value: 'The server is busy.' } } }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }
      return response;
    };
    try {
      await assert.rejects(ds.beginVisit(id, session.id, 'c-kroger', { sharePointUserId: '42' }), (error) => error.status === 503);
      assert.equal(fake.lists.get('tracks').length, 1, 'the visit is there although the page was told it failed');
      const track = await ds.beginVisit(id, session.id, 'c-kroger', { sharePointUserId: '42' });
      assert.equal(track.id, id);
      assert.equal(fake.lists.get('tracks').length, 1, 'a press with a new id each time would have made a second');
    } finally { globalThis.fetch = realFetch9a; }
  });

  it('SharePoint: where participants may not write Sessions, everyone still gets in, each with one visit', async () => {
    const { fake, session } = await liveSharePoint();
    fake.failNext({ status: 403, times: 99, message: 'Access denied. You do not have permission to perform this action or access this resource.', when: (entry) => entry.list === 'sessions' && entry.method !== 'GET' });
    const warn = console.warn;
    const warned = [];
    console.warn = (...parts) => { warned.push(parts.join(' ')); };
    try {
      for (let person = 0; person < 3; person += 1) {
        const page = await freshPage({ sharePoint: fake.settings });
        const track = await page.beginVisit(crypto.randomUUID(), session.id, 'c-kroger', { sharePointUserId: String(100 + person) });
        assert.equal(track.sessionId, session.id);
      }
    } finally { console.warn = warn; fake.clearFaults(); }
    assert.equal(fake.lists.get('tracks').length, 3, 'three people, three visits (when the session write was required: three errors and three orphans)');
    assert.equal(fake.item('sessions', session.id).Status, 'not-started', 'the session could not be moved on, and nothing depends on that');
    assert.ok(warned.some((line) => /Could not mark the session as in progress/.test(line)));
  });

  it('a visit id that is somebody else’s visit in another session is not handed over', async () => {
    const { session } = await liveSharePoint();
    const other = await newVisit(session.id);
    const { session: later } = await ds.activateClient('c-dominos', DAY);
    await assert.rejects(ds.beginVisit(other.id, later.id, 'c-dominos'), (error) => error.status === 409);
  });

  it('Welcome begins a visit with beginVisit, with the id kept for that session until the visit is known to have begun', async () => {
    const welcome = await readFile(path.join(ROOT, 'migration', 'src', 'routes', 'Welcome.svelte'), 'utf8');
    assert.match(welcome, /dataService\.beginVisit\(visitIdFor\(live\.id\), live\.id, live\.clientId, \{/);
    assert.match(welcome, /if \(!trackId && live\) visitBegun\(live\.id\);/);
    assert.doesNotMatch(welcome, /dataService\.joinSession\(/);
  });

  it('the id: the same for a session while a try is unfinished, another session\'s is its own, and a new one once the visit has begun', async () => {
    const { newVisitId, visitBegun, visitIdFor } = await import('../../migration/src/lib/participant/visit-id.js');
    const first = visitIdFor('session-a');
    assert.equal(visitIdFor('session-a'), first, 'pressed again after a lost reply: the same visit');
    assert.notEqual(visitIdFor('session-b'), first, 'the facilitator went live with something else meanwhile: never the other session\'s id');
    visitBegun('session-a');
    assert.notEqual(visitIdFor('session-a'), first, '"Start a new visit" later is a new visit, not the earlier one again');
    assert.match(first, /^[0-9a-f-]{32,36}$/);
    // Without randomUUID (plain http on the LAN): 16 random bytes as hex.
    let drawn = 0;
    const plain = newVisitId({ getRandomValues: (bytes) => { for (let index = 0; index < bytes.length; index += 1) bytes[index] = (drawn += 7) % 256; return bytes; } });
    assert.match(plain, /^[0-9a-f]{32}$/);
  });

  it('SharePoint: a visit left by a lost reply in one session is not what begins a visit in the next (each session has its own id)', async () => {
    const { visitBegun, visitIdFor } = await import('../../migration/src/lib/participant/visit-id.js');
    const { session } = await liveSharePoint();
    const stale = visitIdFor(session.id);
    await ds.beginVisit(stale, session.id, 'c-kroger'); // made; the page never heard, so the id is still held
    const { session: next } = await ds.activateClient('c-dominos', DAY);
    const track = await ds.beginVisit(visitIdFor(next.id), next.id, 'c-dominos');
    assert.equal(track.sessionId, next.id);
    assert.notEqual(track.id, stale);
    visitBegun(session.id);
    visitBegun(next.id);
  });
});

// ---- Phase 9a: a scan that was cut off leaves no visit behind ------------------------------------------
// A device writes its track, then claims the code. If the connection drops in between and the page is then loaded afresh (the
// guest scans again from the camera, which opens a new page with nothing in memory), the first track was left for good: the
// results counted "Guest One" twice, once as someone who answered nothing, and the admin has no way to remove a visit.

describe('openQrScan: the device that gets the code removes what an earlier, cut-off try of that code left', () => {
  for (const adapter of ['SharePoint', 'the local server']) {
    it(`${adapter}: a claim that never arrived, then a fresh page: one visit, the second one`, async () => {
      let fake = null;
      let settings;
      if (adapter === 'SharePoint') {
        ({ fake } = await liveSharePoint());
        settings = { sharePoint: fake.settings };
      } else {
        useLocal();
        settings = { baseUrl: localBase };
      }
      // (Prompt 72: the session Go live answers with. Until then "the live session" was asked for, and there was only ever one.)
      const { session } = await ds.activateClient('c-kroger', adapter === 'SharePoint' ? DAY : '2026-12-10');
      const [token] = await visitorCodes(session, 1);
      const before = (await ds.listClientTracks(session.id)).length;

      // The first page writes its track; then every request about the code fails (the claim, and the look at whose it is).
      const first = await freshPage(settings);
      const scan = await first.openQrScan(token.id);
      const real = globalThis.fetch;
      globalThis.fetch = async (url, options) => {
        if (new RegExp(`/qrtokens|getbytitle\\('${SUITE_PREFIX}${TITLE.qrtokens}'\\)`, 'i').test(decodeURIComponent(String(url)))) throw new TypeError('Load failed');
        return real(url, options);
      };
      try { await assert.rejects(scan.claim(), TypeError); } finally { globalThis.fetch = real; }
      assert.equal((await ds.listClientTracks(session.id)).length, before + 1, 'the cut-off try left its track');
      assert.equal((await ds.getQrToken(token.id)).used, false, 'and the code is still free');

      // The guest scans again: a new page, which knows nothing of the first.
      const second = await freshPage(settings);
      const again = await second.openQrScan(token.id);
      assert.equal(again.failure, null);
      const track = await again.claim();
      const tracks = (await ds.listClientTracks(session.id)).filter((entry) => entry.qrTokenId === token.id);
      assert.deepEqual(tracks.map((entry) => entry.id), [track.id], 'one visit for the guest, not two');
      assert.equal((await ds.getQrToken(token.id)).clientTrackId, track.id);
    });
  }

  it('SharePoint: it costs no request where the site can batch, and a look for earlier tries that fails never stops a scan', async () => {
    const { fake, session } = await liveSharePoint();
    const [one, two] = await visitorCodes(session, 2);
    const page = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    const scan = await page.openQrScan(one.id);
    await scan.claim();
    assert.ok(fake.count() <= 9, `a first scan took ${fake.count()} requests`);
    const batch = fake.requests.find((entry) => entry.parts);
    assert.ok(batch.parts.some((part) => part.list === 'tracks' && /QrTokenId eq/.test(part.query)), 'the look for earlier tries rides in the one batch');
    // The look fails, in the batch and alone: the scan goes through all the same.
    const other = await freshPage({ sharePoint: fake.settings });
    fake.failNext({ status: 500, times: 9, when: (entry) => entry.list === 'tracks' && entry.method === 'GET' && /QrTokenId eq/.test(entry.query) });
    const second = await other.openQrScan(two.id);
    const track = await second.claim();
    fake.clearFaults();
    assert.equal(track.qrTokenId, two.id);
  });

  it('SharePoint: five devices on one code at once still end with one visit, and nobody removes the winner’s', async () => {
    const { fake, session } = await liveSharePoint();
    const [token] = await visitorCodes(session, 1);
    const pages = await Promise.all(Array.from({ length: 5 }, () => freshPage({ sharePoint: fake.settings })));
    // Staggered, so that later devices see earlier ones' tracks as "earlier tries" while those are still claiming.
    const outcomes = await Promise.all(pages.map(async (page, index) => {
      await new Promise((resolve) => { setTimeout(resolve, index * 2); });
      try { const scan = await page.openQrScan(token.id); return scan.failure ? scan.failure.code : (await scan.claim()).id; } catch (error) { return error.code ?? String(error); }
    }));
    const winners = outcomes.filter((outcome) => !/^token-/.test(outcome));
    assert.equal(winners.length, 1, outcomes.join(', '));
    const tracks = fake.lists.get('tracks').filter((row) => row.QrTokenId === token.id);
    assert.deepEqual(tracks.map((row) => row.AppId), winners, 'exactly the winner’s track is left');
    assert.equal(fake.item('qrtokens', token.id).ClientTrackId, winners[0]);
  });
});

