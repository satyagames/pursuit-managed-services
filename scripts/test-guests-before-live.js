// Prompt 66, Part B: guests and QR codes before the session goes live. The owner found Guests & QR for Kroger showing "Another client is live ...
// go live with this client on Today first" while nothing was live, and no way to make guests or codes: an organiser must print the codes and hand
// them out beforehand. A client's guests and personal QR codes belong to a session of that client, and may be made for any session that is upcoming
// or live (not ended, not of an archived client). Run: node --test scripts/test-guests-before-live.js (part of `npm test`).
//
// Part 1: the data layer on the mocked SharePoint: guests, codes and a guest's code for an upcoming session, while another is live and while
// nothing is; an ended session and an archived client refused; a Producer given Kroger prepares Kroger's sessions only.
// Part 2: going live does not destroy codes made beforehand: no session's codes are expired by another going live or ending (Prompt 72: Go live
// replaces nothing; until then the replaced live session's unscanned codes expired); going live with the prepared session keeps its guests and codes.
// Part 3: a code scanned before its session is live: the "This session is not live" words, the code not used up, no visit written; it works after Go live.
// Part 4: the screen's rules: the session picker's order, labels and default, the address, the readiness link, the head's words, no dead end.
import { liveAt } from './live-fixture.js';
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, describe, it } from 'node:test';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { setMatrixOverrides } from '../migration/src/lib/access/can.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import {
  guestSessionChoices, liveWords, noSessionWords, pickGuestSession, recallGuestPick, rememberGuestPick, stageWords,
} from '../migration/src/lib/admin/guests-view.js';
import { sessionOfHash, workspaceHash } from '../migration/src/lib/admin/workspace.js';
import { evaluateReadiness } from '../migration/src/lib/admin/admin-today.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-16T12:00:00Z');
const TODAY = '2026-12-16';
const grant = (role, scopeType = 'global', more = {}) => ({
  id: `x|${role}|${scopeType}|${more.clientId ?? ''}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null,
  periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...more,
});
const accessOf = (...grants) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants,
});
const SUPER = accessOf(grant('Super admin'));
const PRODUCER = accessOf(grant('Producer', 'client', { clientId: 'kroger' }));

const UPCOMING = 'kroger-2026-12-18-1500';
const LATER = 'kroger-2026-12-20-0900';
const ENDED = 'kroger-2026-12-01-1000';
const GLOBEX = 'globex-2026-12-16-0900';

after(() => setMatrixOverrides(null));

let pages = 0;
/** An admin page on the mocked SharePoint, signed in as `access` with the page's guard, Kroger's sessions read (as the screens read them). */
async function siteAs(access, { live = null, archived = false } = {}) {
  const fake = createSharePointFake();
  fake.install();
  // (Prompt 72: a live session is live by its own row, below; until then the settings item named it.)
  Object.assign(fake.lists.get('appsettings')[0], { ActiveSessionId: null, ActiveClientId: null, ActivatedAt: null, FiscalYearStartMonth: null, MinSample: null, AccessOverrides: null });
  fake.add('clients', { AppId: 'kroger', Title: 'Kroger', Name: 'Kroger', Slug: 'kroger', Status: archived ? 'archived' : 'active' });
  fake.add('clients', { AppId: 'globex', Title: 'Globex', Name: 'Globex', Slug: 'globex', Status: 'active' });
  const session = (id, clientId, date, more = {}) => fake.add('sessions', { AppId: id, Title: '', ClientId: clientId, SessionDate: `${date}T00:00:00Z`, SectionIds: '[]', Status: 'not-started',
    EndedAt: null, ParticipationMode: 'client-visit', ActivityFlow: 'sequential', ConfidenceCheck: false, StartTime: id.slice(-4, -2) + ':' + id.slice(-2), ...more });
  session(UPCOMING, 'kroger', '2026-12-18');
  session(LATER, 'kroger', '2026-12-20');
  session(ENDED, 'kroger', '2026-12-01', { Status: 'completed', EndedAt: '2026-12-01T12:00:00Z' });
  session(GLOBEX, 'globex', TODAY, { Status: 'in-progress', ...(live === GLOBEX ? { IsLive: true, LiveSince: new Date().toISOString(), LiveUntil: new Date(Date.now() + 3_600_000).toISOString() } : {}) });
  const ds = await import(`../migration/src/lib/data/dataService.js?guests66=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  const guard = writeGuard(access, ds.sharePointListTitles(), { now: () => NOW });
  ds.setAccessGuard(guard);
  guard.learn('sessions', [
    { id: UPCOMING, clientId: 'kroger', date: '2026-12-18' }, { id: LATER, clientId: 'kroger', date: '2026-12-20' },
    { id: ENDED, clientId: 'kroger', date: '2026-12-01' }, { id: GLOBEX, clientId: 'globex', date: TODAY },
  ]);
  return { fake, ds };
}
const items = (fake, key) => [...(fake.lists.get(key) ?? [])];
const tokensOf = (fake, sessionId) => items(fake, 'qrtokens').filter((row) => row.SessionId === sessionId);

describe('Part 1: guests and codes for an upcoming session', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  for (const [what, live] of [['while another client is live', GLOBEX], ['while nothing is live', null]]) {
    it(`${what}: Add guest, Paste a list, Generate missing codes and a guest's own code all work`, async () => {
      const { fake, ds } = await siteAs(SUPER, { live });
      const one = await ds.createVisitor({ sessionId: UPCOMING, displayName: 'Jordan Lee', enabled: true });
      const pasted = await ds.addGuests(UPCOMING, ['Casey Park', 'Morgan Day']);
      assert.equal(pasted.added.length, 2);
      const codes = await ds.provisionGuestCodes(UPCOMING);
      assert.equal(codes.created.length, 3);
      assert.equal(codes.failed.length, 0);
      const extra = await ds.createVisitor({ sessionId: UPCOMING, displayName: 'Riley Fox', enabled: true });
      const own = await ds.provisionQrToken('kroger', UPCOMING, { visitorId: extra.id });
      assert.equal(own.sessionId, UPCOMING);
      assert.equal(tokensOf(fake, UPCOMING).length, 4);
      assert.ok(tokensOf(fake, UPCOMING).every((row) => row.Used === false));
      assert.equal(one.sessionId, UPCOMING);
    });
  }
  it('an ended session is read only: no guest, no code (session-ended)', async () => {
    const { fake, ds } = await siteAs(SUPER, { live: GLOBEX });
    await assert.rejects(ds.createVisitor({ sessionId: ENDED, displayName: 'Late Guest', enabled: true }), { code: 'session-ended' });
    await assert.rejects(ds.addGuests(ENDED, ['Late Guest']), { code: 'session-ended' });
    await assert.rejects(ds.provisionGuestCodes(ENDED), { code: 'session-ended' });
    await assert.rejects(ds.provisionQrToken('kroger', ENDED, { visitorId: 'nobody' }), { code: 'session-ended' });
    assert.equal(items(fake, 'visitorroster').length, 0);
    assert.equal(tokensOf(fake, ENDED).length, 0);
  });
  it('an archived client\'s session is refused (client-archived)', async () => {
    const { ds } = await siteAs(SUPER, { archived: true });
    for (const run of [() => ds.createVisitor({ sessionId: UPCOMING, displayName: 'X', enabled: true }), () => ds.addGuests(UPCOMING, ['X']), () => ds.provisionGuestCodes(UPCOMING),
      () => ds.provisionQrToken('kroger', UPCOMING, { visitorId: 'v' })]) {
      await assert.rejects(run(), (error) => error.code === 'client-archived' && /Kroger is archived/.test(error.message));
    }
  });
  it('the old refusal is gone: no session-not-active for a session that is not the live one', async () => {
    const { ds } = await siteAs(SUPER, { live: GLOBEX });
    await ds.addGuests(LATER, ['A Guest']).then((result) => assert.equal(result.added.length, 1));
  });
  it('a Producer given Kroger prepares Kroger\'s sessions, and never another client\'s', async () => {
    const { fake, ds } = await siteAs(PRODUCER, { live: GLOBEX });
    const pasted = await ds.addGuests(UPCOMING, ['Casey Park']);
    assert.equal(pasted.added.length, 1);
    assert.equal((await ds.provisionGuestCodes(UPCOMING)).created.length, 1);
    fake.add('visitorroster', { AppId: 'g-1', Title: 'g', SessionId: GLOBEX, GuestName: 'Globex Guest', Enabled: true });
    await assert.rejects(ds.provisionQrToken('globex', GLOBEX, { visitorId: 'g-1' }), AccessDenied);
    await assert.rejects(ds.addGuests(GLOBEX, ['Someone']), (error) => error instanceof AccessDenied || error.code === 'access-denied');
  });
});

describe('Part 2: going live does not destroy codes made beforehand', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  // (Prompt 72, the owner's decision of 18 Dec 2026: several sessions are live together, and Go live replaces nothing. Until then this read
  // "the replaced live session's unscanned codes expire as before", and Globex's code was expired by Kroger going live.)
  it('another session going live, or ending, leaves every other session\'s codes as they are: an upcoming one\'s and a live one\'s alike', async () => {
    const { fake, ds } = await siteAs(SUPER, { live: GLOBEX });
    await ds.addGuests(UPCOMING, ['Casey Park', 'Morgan Day']);
    await ds.provisionGuestCodes(UPCOMING);
    fake.add('qrtokens', { AppId: 'globex-code', Title: 'g', ClientId: 'globex', SessionId: GLOBEX, Used: false, ExpiredAt: null });
    const before = tokensOf(fake, UPCOMING).map((row) => ({ ...row }));
    await ds.goLive({ sessionId: LATER }); // (Globex stays live beside it: its unscanned code is as it was)
    assert.deepEqual([tokensOf(fake, GLOBEX)[0].Used, tokensOf(fake, GLOBEX)[0].ExpiredAt ?? null], [false, null]);
    assert.equal(fake.item('sessions', GLOBEX).IsLive, true);
    await ds.endSession(LATER);
    assert.deepEqual([tokensOf(fake, GLOBEX)[0].Used, tokensOf(fake, GLOBEX)[0].ExpiredAt ?? null], [false, null], 'ending Kroger\'s session expires only its own codes');
    await ds.goLive({ sessionId: GLOBEX });
    const now = tokensOf(fake, UPCOMING);
    assert.deepEqual(now.map((row) => [row.AppId, row.Used, row.ExpiredAt ?? null]), before.map((row) => [row.AppId, false, null]));
  });
  it('going live with the prepared session keeps its guests and codes: none expired, none new, none twice', async () => {
    const { fake, ds } = await siteAs(SUPER, { live: GLOBEX });
    await ds.addGuests(UPCOMING, ['Casey Park', 'Morgan Day']);
    await ds.provisionGuestCodes(UPCOMING);
    const guests = items(fake, 'visitorroster').map((row) => row.AppId).sort();
    const codes = tokensOf(fake, UPCOMING).map((row) => row.AppId).sort();
    await ds.goLive({ sessionId: UPCOMING });
    assert.deepEqual(items(fake, 'visitorroster').map((row) => row.AppId).sort(), guests);
    assert.deepEqual(tokensOf(fake, UPCOMING).map((row) => row.AppId).sort(), codes);
    assert.ok(tokensOf(fake, UPCOMING).every((row) => row.Used === false && !row.ExpiredAt));
    assert.equal((await ds.provisionGuestCodes(UPCOMING)).created.length, 0, 'Generate missing codes makes nothing more');
  });
});

describe('Part 3: a code scanned before its session is live', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  for (const [what, live] of [['nothing is live', null], ['another client is live', GLOBEX]]) {
    it(`while ${what}: the guest reads "This session is not live", the code stays unused, no visit is written; after Go live it works`, async () => {
      const { fake, ds } = await siteAs(SUPER, { live });
      await ds.addGuests(UPCOMING, ['Casey Park']);
      await ds.provisionGuestCodes(UPCOMING);
      const [code] = tokensOf(fake, UPCOMING);
      ds.setAccessGuard(null); // (the participant page installs no guard)
      const scan = await ds.openQrScan(code.AppId);
      // (Prompt 72: 'session-not-active', "This session has not started yet. ..." until live became the session's own row.)
      assert.equal(scan.failure?.code, 'session-not-live');
      assert.equal(scan.failure.message, 'This session is not live. Please try again when your host says it is time.');
      assert.equal(tokensOf(fake, UPCOMING)[0].Used, false, 'the single-use code is not used up');
      assert.equal(items(fake, 'tracks').length, 0, 'no visit is started');
      assert.equal(items(fake, 'uservisitlogs').length, 0, 'no visit is logged');
      await assert.rejects(scan.claim(), { code: 'session-not-live' });
      assert.equal(tokensOf(fake, UPCOMING)[0].Used, false);
      await ds.goLive({ sessionId: UPCOMING });
      const later = await ds.openQrScan(code.AppId);
      assert.equal(later.failure, null);
      const track = await later.claim();
      assert.equal(track.sessionId, UPCOMING);
      assert.equal(tokensOf(fake, UPCOMING)[0].Used, true);
    });
  }
});

describe('Part 4: the screen\'s rules', () => {
  const sessions = [
    { id: ENDED, clientId: 'kroger', date: '2026-12-01', startTime: '10:00', status: 'completed' },
    { id: 'kroger-2026-11-20-1000', clientId: 'kroger', date: '2026-11-20', startTime: '10:00', status: 'completed' },
    { id: LATER, clientId: 'kroger', date: '2026-12-20', startTime: '09:00', status: 'not-started' },
    { id: UPCOMING, clientId: 'kroger', date: '2026-12-18', startTime: '15:00', status: 'not-started' },
    { id: 'kroger-2026-12-16-1500', clientId: 'kroger', date: TODAY, startTime: '15:00', status: 'not-started' },
    { id: GLOBEX, clientId: 'globex', date: TODAY, startTime: '09:00', status: 'in-progress' },
  ];
  it('the picker: this client\'s live session first, then upcoming soonest first, then the latest ended; "15 Dec 2026 · 3:00 PM · Upcoming"', () => {
    const choices = guestSessionChoices(liveAt(sessions, 'kroger-2026-12-16-1500'), { clientId: 'kroger', today: TODAY });
    assert.deepEqual(choices.map((choice) => choice.value), ['kroger-2026-12-16-1500', UPCOMING, LATER, ENDED]);
    assert.deepEqual(choices.map((choice) => choice.label), ['16 Dec 2026 · 3:00 PM · Live', '18 Dec 2026 · 3:00 PM · Upcoming', '20 Dec 2026 · 9:00 AM · Upcoming', '1 Dec 2026 · 10:00 AM · Ended']);
    assert.deepEqual(choices.map((choice) => choice.stage), ['live', 'upcoming', 'upcoming', 'ended']);
    const none = guestSessionChoices(liveAt(sessions, GLOBEX), { clientId: 'kroger', today: TODAY });
    assert.deepEqual(none.map((choice) => choice.value), ['kroger-2026-12-16-1500', UPCOMING, LATER, ENDED], 'another client live changes nothing here');
    assert.ok(!none.some((choice) => choice.value === GLOBEX), 'never another client\'s session');
  });
  it('the default: the live session, else the next upcoming, else the latest ended; the address\'s and the remembered pick when they are choices', () => {
    const live = guestSessionChoices(liveAt(sessions, 'kroger-2026-12-16-1500'), { clientId: 'kroger', today: TODAY });
    assert.equal(pickGuestSession(live), 'kroger-2026-12-16-1500');
    const upcoming = guestSessionChoices(sessions, { clientId: 'kroger', today: TODAY });
    assert.equal(pickGuestSession(upcoming), 'kroger-2026-12-16-1500');
    const ended = guestSessionChoices(sessions.filter((session) => session.status === 'completed'), { clientId: 'kroger', today: TODAY });
    assert.deepEqual(ended.map((choice) => choice.value), [ENDED]);
    assert.equal(pickGuestSession(ended), ENDED);
    assert.equal(pickGuestSession(upcoming, { asked: LATER }), LATER);
    assert.equal(pickGuestSession(upcoming, { asked: GLOBEX }), 'kroger-2026-12-16-1500', 'another client\'s session is not given');
    assert.equal(pickGuestSession(upcoming, { remembered: LATER }), 'kroger-2026-12-16-1500', 'as Today: the live or next upcoming first');
    assert.equal(pickGuestSession(ended, { remembered: 'gone' }), ENDED);
    assert.equal(pickGuestSession([]), '');
  });
  it('the pick is remembered per person and client, as Today\'s is', () => {
    const store = new Map();
    const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) };
    rememberGuestPick(storage, 'x@deloitte.com', 'kroger', UPCOMING);
    rememberGuestPick(storage, 'x@deloitte.com', 'globex', GLOBEX);
    assert.equal(recallGuestPick(storage, 'x@deloitte.com', 'kroger'), UPCOMING);
    assert.equal(recallGuestPick(storage, 'x@deloitte.com', 'globex'), GLOBEX);
    assert.equal(recallGuestPick(storage, 'y@deloitte.com', 'kroger'), null);
  });
  it('the address keeps the session: #clients/<key>/guests?session=<id>', () => {
    assert.equal(workspaceHash('kroger', 'guests', null, UPCOMING), `#clients/kroger/guests?session=${UPCOMING}`);
    assert.equal(sessionOfHash(`#clients/kroger/guests?session=${UPCOMING}`), UPCOMING);
    assert.equal(workspaceHash('kroger', 'guests'), '#clients/kroger/guests');
    assert.equal(workspaceHash('kroger', 'brand', null, UPCOMING), '#clients/kroger/brand', 'only Activities and Guests & QR name a session');
  });
  it('Today\'s readiness warning opens Guests & QR on that session', () => {
    const target = { id: UPCOMING, clientId: 'kroger', date: '2026-12-18', participationMode: 'client-visit', status: 'not-started' };
    const rows = evaluateReadiness({ client: { id: 'kroger', name: 'Kroger', slug: 'kroger', logoUrl: 'x.png' }, date: '2026-12-18', today: TODAY, sections: [], questions: [], options: [], sessions: [target], target, roster: [], schema: null });
    const guests = rows.find((row) => row.id === 'guests');
    assert.equal(guests.detail, 'Personal QR code is on, but no guests are added.');
    assert.equal(guests.go.tab, `clients/kroger/guests?session=${UPCOMING}`);
  });
  it('the head\'s words: Upcoming, Live or Ended session, with the date and the time', () => {
    assert.deepEqual(['live', 'upcoming', 'ended'].map(stageWords), ['Live session', 'Upcoming session', 'Ended session']);
    assert.equal(liveWords({ name: 'Kroger' }, { date: '2026-12-15', startTime: '15:00' }), 'Kroger · 15 Dec 2026 · 3:00 PM');
    assert.equal(liveWords({ name: 'Domino’s' }, { date: '2026-12-04' }), 'Domino’s · 4 Dec 2026', 'a session with no time, as before');
  });
  it('no dead end: a client with no upcoming or live session is told where to add one', () => {
    assert.equal(noSessionWords('Kroger'), 'Kroger has no upcoming session. Add one under Sessions & team.');
    const screen = readFileSync(new URL('../migration/src/admin/AdminGuests.svelte', import.meta.url), 'utf8');
    assert.doesNotMatch(screen, /Another client is live/);
    assert.doesNotMatch(screen, /Nothing is live, so there is no session/);
    assert.doesNotMatch(screen, /works on the session that is live/);
    assert.match(screen, /noSessionWords\(/);
    assert.match(screen, /id="guests-session"/, 'the session picker, the shared Select');
  });
});
