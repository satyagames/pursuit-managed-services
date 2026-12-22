// Prompt 72, Phase 2 (the owner, 18 Dec 2026): the data layer of many live sessions. Go live is ONE function (goLive) and one write, to the
// session's own row; it never touches another session, another session's QR codes or the settings item. End session ends its own session and
// expires its own unscanned codes; Stop live takes a session off live and ends nothing. The participant's reads go by the session, not by a
// pointer: getLiveExperience({ sessionId }), the timer's look without the settings item, a QR code and a visit judged by their own session.
// Run: node --test scripts/test-go-live.js (part of npm test). Its requests are recorded (scripts/request-baseline/test-go-live.txt).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { FIELD_WRITES, MATRIX } from '../migration/src/lib/access/access-matrix.js';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { dayEnd, isLiveNow } from '../migration/src/lib/schema/live-rule.js';
import { createSharePointFake } from './sharepoint-fake.js';

const ROOT = path.join(import.meta.dirname, '..');
const DAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const CAP_WORDS = (limit) => `The limit of ${limit} live sessions is reached. End one first, or ask a Super admin to raise the limit in Setup.`;

let pages = 0;
/** A data layer of its own (one module is one page), pointed at `fake`. */
async function pageOn(fake) {
  const ds = await import(`../migration/src/lib/data/dataService.js?go-live=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  return ds;
}

/**
 * A site with two clients (Kroger with two sessions today, AT&T with one, and one more of each for the cap), each session listing one activity
 * of its client, and two unscanned codes for each of the first three.
 */
async function site({ limit = undefined } = {}) {
  const fake = createSharePointFake();
  fake.install();
  if (limit !== undefined) fake.item('appsettings', 'default').MaxLiveSessions = limit;
  const ds = await pageOn(fake);
  for (const [id, name] of [['kroger', 'Kroger'], ['att', 'AT&T']]) {
    await ds.createClient({ id, name, slug: id, status: 'active' });
    await ds.createSection({ id: `${id}-act`, clientId: id, title: `${name} activity`, order: 1, enabled: true, questionIds: [] });
  }
  const sessions = { k1: 'kroger', k2: 'kroger', a1: 'att', k3: 'kroger', a2: 'att' };
  for (const [id, clientId] of Object.entries(sessions)) {
    await ds.createSession({ id, clientId, date: DAY, status: 'not-started', sectionIds: [`${clientId}-act`], participationMode: 'staff', activityFlow: 'sequential' });
  }
  const codes = {};
  for (const id of ['k1', 'k2', 'a1']) codes[id] = [await ds.provisionQrToken(sessions[id], id), await ds.provisionQrToken(sessions[id], id)].map((token) => token.id);
  fake.reset();
  return { fake, ds, codes };
}

const row = (fake, id) => fake.item('sessions', id);
const writesTo = (fake, list) => fake.writes().filter((entry) => entry.list === list);
const liveNow = (fake, id) => { const item = row(fake, id); return isLiveNow({ status: item.Status, isLive: item.IsLive, liveUntil: item.LiveUntil }, Date.now()); };

describe('Go live: one function, one write, to the session\'s own row', () => {
  it('two sessions of one client and one of another go live, and all three are live', async () => {
    const { fake, ds } = await site();
    for (const id of ['k1', 'k2', 'a1']) {
      const result = await ds.goLive({ sessionId: id });
      assert.deepEqual([result.session.id, result.session.isLive, result.client.id], [id, true, id.startsWith('k') ? 'kroger' : 'att']);
    }
    assert.deepEqual(['k1', 'k2', 'a1', 'k3'].map((id) => liveNow(fake, id)), [true, true, true, false]);
    assert.equal(row(fake, 'k1').LiveUntil, dayEnd(Date.now()), 'until the end of the local day Go live was pressed on');
    assert.ok(Math.abs(Date.parse(row(fake, 'k1').LiveSince) - Date.now()) < 60_000);
    assert.equal(row(fake, 'k1').Status, 'not-started', 'the stored Status is left as it is: a first visit moves it on, as before');
  });

  it('writes the session and nothing else: not the settings item, not another session, not a QR code', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    fake.reset();
    const before = JSON.stringify([row(fake, 'k1'), fake.item('appsettings', 'default'), fake.lists.get('qrtokens')]);
    await ds.goLive({ sessionId: 'a1' });
    const writes = fake.writes();
    assert.deepEqual(writes.map((entry) => [entry.method, entry.list, entry.ifMatch !== null && entry.ifMatch !== '*']), [['MERGE', 'sessions', true]], 'one write, with the session\'s ETag');
    assert.equal(JSON.stringify([row(fake, 'k1'), fake.item('appsettings', 'default'), fake.lists.get('qrtokens')]), before);
    const settings = fake.item('appsettings', 'default');
    assert.deepEqual([settings.ActiveSessionId ?? null, settings.ActiveClientId ?? null, settings.ActivatedAt ?? null], [null, null, null], 'the old pointer is written by nothing');
  });

  it('going live on B does not expire A\'s unscanned QR codes (the old behaviour is the regression)', async () => {
    const { fake, ds, codes } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'k2' });
    await ds.goLive({ sessionId: 'a1' });
    for (const id of [...codes.k1, ...codes.k2, ...codes.a1]) {
      const token = fake.item('qrtokens', id);
      assert.deepEqual([token.Used, token.ExpiredAt ?? null], [false, null], id);
    }
    assert.equal(writesTo(fake, 'qrtokens').length, 0);
  });

  it('is idempotent: a session that is live is answered as live with no write', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    const since = row(fake, 'k1').LiveSince;
    fake.reset();
    const again = await ds.goLive({ sessionId: 'k1' });
    assert.equal(again.session.isLive, true);
    assert.equal(fake.writes().length, 0, 'no write');
    assert.equal(row(fake, 'k1').LiveSince, since);
  });

  it('two people press at the same moment: different sessions both go live; the same session is live once, and both are answered', async () => {
    const { fake, ds } = await site();
    const other = await pageOn(fake);
    const [first, second] = await Promise.all([ds.goLive({ sessionId: 'k1' }), other.goLive({ sessionId: 'a1' })]);
    assert.deepEqual([first.session.id, second.session.id, liveNow(fake, 'k1'), liveNow(fake, 'a1')], ['k1', 'a1', true, true]);
    const [mine, theirs] = await Promise.all([ds.goLive({ sessionId: 'k2' }), other.goLive({ sessionId: 'k2' })]);
    assert.deepEqual([mine.session.isLive, theirs.session.isLive, liveNow(fake, 'k2')], [true, true, true]);
    assert.deepEqual([mine.session.liveSince, theirs.session.liveSince], [row(fake, 'k2').LiveSince, row(fake, 'k2').LiveSince], 'both hold the row as it was written, once');
  });

  it('a session left live past its day ("Left open") is continued: LiveUntil is renewed, LiveSince kept', async () => {
    const { fake, ds } = await site();
    Object.assign(row(fake, 'k1'), { IsLive: true, LiveSince: '2026-12-01T09:00:00.000Z', LiveUntil: '2026-12-01T23:59:59.999Z', Status: 'in-progress' });
    assert.equal(liveNow(fake, 'k1'), false);
    const result = await ds.goLive({ sessionId: 'k1' });
    assert.deepEqual([result.session.isLive, row(fake, 'k1').LiveSince, row(fake, 'k1').LiveUntil], [true, '2026-12-01T09:00:00.000Z', dayEnd(Date.now())]);
    assert.equal(fake.writes().length, 1);
  });

  it('refuses what it always refused, in the same words, before anything is written', async () => {
    const { fake, ds } = await site();
    await assert.rejects(ds.goLive({ sessionId: 'nobody' }), (error) => error.code === 'session-missing' && error.message === 'That session no longer exists.');
    row(fake, 'k1').Status = 'completed';
    await assert.rejects(ds.goLive({ sessionId: 'k1' }), (error) => error.code === 'session-ended' && error.message === 'That session has ended. Reopen it before going live.');
    fake.item('clients', 'att').Status = 'archived';
    await assert.rejects(ds.goLive({ sessionId: 'a1' }), (error) => error.code === 'client-archived' && error.message === 'AT&T is archived. Restore it before going live.');
    fake.lists.get('clients').splice(fake.lists.get('clients').indexOf(fake.item('clients', 'att')), 1);
    await assert.rejects(ds.goLive({ sessionId: 'a1' }), (error) => error.code === 'client-missing' && error.message === 'That session\'s client no longer exists.');
    assert.equal(fake.writes().length, 0);
  });

  it('on lists of another version it stops before anything is written', async () => {
    const { fake, ds } = await site();
    fake.item('appsettings', 'default').SchemaVersion = 13;
    await assert.rejects(ds.goLive({ sessionId: 'k1' }), (error) => error.code === 'PMS-LST-011');
    assert.equal(fake.writes().length, 0);
  });

  it('activateClient(client, day) finds or makes the day\'s session and makes it live the same way: no pointer', async () => {
    const { fake, ds } = await site();
    // (One fixed day: the session's id holds it, and scripts/request-baseline/test-go-live.txt holds the request that asks for that id.)
    const day = '2026-12-18';
    const made = await ds.activateClient('kroger', day);
    assert.equal(made.session.id, `kroger-${day}`);
    assert.equal(liveNow(fake, `kroger-${day}`), true);
    assert.equal(writesTo(fake, 'appsettings').length, 0);
    assert.equal(fake.item('appsettings', 'default').ActiveSessionId ?? null, null);
  });
});

describe('the limit of live sessions (MaxLiveSessions): a soft cap', () => {
  it('at the limit Go live is refused in the words; an already live session is not; raising the limit allows it', async () => {
    const { fake, ds } = await site({ limit: 2 });
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    fake.reset();
    await assert.rejects(ds.goLive({ sessionId: 'k2' }), (error) => error.code === 'live-cap' && error.message === CAP_WORDS(2) && error.limit === 2);
    assert.equal(fake.writes().length, 0);
    assert.equal((await ds.goLive({ sessionId: 'k1' })).session.isLive, true, 'a session that is live is never refused by the limit');
    fake.item('appsettings', 'default').MaxLiveSessions = 3;
    assert.equal((await ds.goLive({ sessionId: 'k2' })).session.isLive, true);
    await assert.rejects(ds.goLive({ sessionId: 'k3' }), (error) => error.code === 'live-cap' && error.message === CAP_WORDS(3));
  });

  it('an empty limit reads as 10; a value out of 1 to 30 reads as the nearest of them', async () => {
    const { ds } = await site();
    assert.equal(ds.liveLimit(null), 10);
    assert.equal(ds.liveLimit({ maxLiveSessions: null }), 10);
    assert.equal(ds.liveLimit({ maxLiveSessions: 4 }), 4);
    assert.equal(ds.liveLimit({ maxLiveSessions: 0 }), 1);
    assert.equal(ds.liveLimit({ maxLiveSessions: 99 }), 30);
    assert.equal(ds.liveLimit({ maxLiveSessions: 2.5 }), 10, 'not a whole number: the default');
  });

  it('counts the sessions that are live by the one rule, in one indexed read: an ended or left-open row does not use the limit', async () => {
    const { fake, ds } = await site({ limit: 2 });
    await ds.goLive({ sessionId: 'k1' });
    Object.assign(row(fake, 'a1'), { IsLive: true, LiveSince: '2026-12-01T09:00:00.000Z', LiveUntil: '2026-12-01T23:59:59.999Z' }); // left open
    Object.assign(row(fake, 'a2'), { IsLive: true, LiveUntil: dayEnd(Date.now()), Status: 'completed' }); // ended by hand in the list
    fake.reset();
    assert.equal((await ds.goLive({ sessionId: 'k2' })).session.isLive, true);
    const counted = fake.requests.filter((entry) => entry.list === 'sessions' && /IsLive eq 1/.test(entry.query));
    assert.equal(counted.length, 1, 'one read of the live sessions');
  });
});

describe('End session and Stop live touch only their own session', () => {
  it('ending A leaves B live and untouched, and expires only A\'s unscanned codes', async () => {
    const { fake, ds, codes } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'k2' });
    const scanned = fake.item('qrtokens', codes.k1[0]);
    Object.assign(scanned, { Used: true, UsedAt: '2026-12-18T10:00:00.000Z', ClientTrackId: 'someone' });
    const before = JSON.stringify(row(fake, 'k2'));
    fake.reset();
    const ended = await ds.endSession('k1');
    assert.deepEqual([ended.status, ended.isLive, row(fake, 'k1').IsLive, liveNow(fake, 'k1')], ['completed', false, false, false]);
    assert.equal(JSON.stringify(row(fake, 'k2')), before, 'B is as it was');
    assert.equal(liveNow(fake, 'k2'), true);
    assert.deepEqual(writesTo(fake, 'qrtokens').map((entry) => entry.appId ?? null).length, 1, 'one code written: A\'s unscanned one');
    assert.equal(fake.item('qrtokens', codes.k1[1]).ExpiredAt !== null && fake.item('qrtokens', codes.k1[1]).Used, true);
    assert.equal(scanned.ExpiredAt ?? null, null, 'a scanned code is left as it is');
    for (const id of codes.k2) assert.deepEqual([fake.item('qrtokens', id).Used, fake.item('qrtokens', id).ExpiredAt ?? null], [false, null]);
    assert.equal(writesTo(fake, 'appsettings').length, 0);
  });

  it('Stop live takes a session off live and ends nothing: its Status, its codes and the other sessions stay', async () => {
    const { fake, ds, codes } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    row(fake, 'k1').Status = 'in-progress';
    fake.reset();
    const stopped = await ds.stopLive('k1');
    assert.deepEqual([stopped.isLive, stopped.status, row(fake, 'k1').IsLive, row(fake, 'k1').EndedAt ?? null], [false, 'in-progress', false, null]);
    assert.deepEqual(fake.writes().map((entry) => [entry.method, entry.list]), [['MERGE', 'sessions']]);
    assert.equal(liveNow(fake, 'a1'), true);
    for (const id of codes.k1) assert.equal(fake.item('qrtokens', id).Used, false);
    assert.equal(await ds.stopLive('nobody'), null, 'a session that is gone: nothing to stop');
  });

  it('listLiveSessions is one indexed read of the rows marked live (the one rule says which are live now)', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    Object.assign(row(fake, 'k2'), { IsLive: true, LiveUntil: '2026-12-01T23:59:59.999Z' });
    fake.reset();
    const rows = await ds.listLiveSessions();
    assert.deepEqual(rows.map((session) => session.id).sort(), ['a1', 'k1', 'k2']);
    assert.deepEqual(rows.filter((session) => isLiveNow(session, Date.now())).map((session) => session.id).sort(), ['a1', 'k1']);
    assert.equal(fake.count(), 1);
    assert.match(fake.requests[0].query, /\(IsLive eq 1\)/);
    assert.deepEqual((await ds.listLiveSessions({ clientId: 'kroger' })).map((session) => session.id).sort(), ['k1', 'k2'], 'narrowed to a client, for a role that holds one');
  });
});

describe('the surface and the guard', () => {
  it('goLive, stopLive, listLiveSessions and liveLimit are passed on; activateSession and startSession are gone', async () => {
    const ds = await import('../migration/src/lib/data/dataService.js');
    for (const name of ['goLive', 'stopLive', 'listLiveSessions', 'liveLimit', 'activateClient', 'endSession']) assert.equal(typeof ds[name], 'function', name);
    for (const name of ['activateSession', 'startSession']) assert.equal(name in ds, false, name);
  });

  it('a session\'s live columns are written with events.run for that session\'s client; no cell of the matrix changed', async () => {
    assert.deepEqual(FIELD_WRITES.sessions, { isLive: 'events.run', liveSince: 'events.run', liveUntil: 'events.run' });
    assert.equal(FIELD_WRITES.appsettings.maxLiveSessions, 'settings.manage');
    assert.deepEqual(MATRIX['events.run'], { 'Super admin': 'yes', Admin: 'no', Producer: 'yes', Designer: 'no', Leadership: 'no' });
  });

  const grant = (role, clientId) => ({ id: `x|${role}|${clientId}`, userKey: 'x@deloitte.com', role, scopeType: clientId ? 'client' : 'global', clientId: clientId ?? null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com' });
  const accessOf = (...grants) => ({ person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants });
  async function as(access) {
    const { fake, ds } = await site();
    const guard = writeGuard(access, ds.sharePointListTitles(), { now: () => new Date() });
    ds.setAccessGuard(guard);
    guard.learn('sessions', ['k1', 'k2', 'k3'].map((id) => ({ id, clientId: 'kroger', date: DAY })).concat(['a1', 'a2'].map((id) => ({ id, clientId: 'att', date: DAY }))));
    return { fake, ds };
  }

  it('a Producer of a client goes live, stops and ends that client\'s sessions, and no other client\'s', async () => {
    const { fake, ds } = await as(accessOf(grant('Producer', 'kroger')));
    assert.equal((await ds.goLive({ sessionId: 'k1' })).session.isLive, true);
    await assert.rejects(ds.goLive({ sessionId: 'a1' }), AccessDenied);
    assert.equal(liveNow(fake, 'a1'), false);
    assert.equal((await ds.stopLive('k1')).isLive, false);
    await assert.rejects(ds.stopLive('a1'), AccessDenied);
  });

  it('a Designer, who may edit a session\'s activities, may not make it live; nor may Leadership or an Admin (who sees)', async () => {
    for (const role of ['Designer', 'Leadership']) {
      const { fake, ds } = await as(accessOf(grant(role, 'kroger')));
      await assert.rejects(ds.goLive({ sessionId: 'k1' }), (error) => error instanceof AccessDenied && error.action === 'events.run', role);
      assert.equal(writesTo(fake, 'sessions').length, 0, role);
    }
    const admin = await as(accessOf(grant('Admin')));
    await assert.rejects(admin.ds.goLive({ sessionId: 'k1' }), AccessDenied);
    const boss = await as(accessOf(grant('Super admin')));
    assert.equal((await boss.ds.goLive({ sessionId: 'a1' })).session.isLive, true);
  });
});

describe('the participant\'s reads go by the session, never by the settings item', () => {
  const settingsReads = (fake) => fake.requests.flatMap((entry) => [entry, ...(entry.parts ?? [])]).filter((entry) => entry.list === 'appsettings').length;

  it('getLiveExperience({ sessionId }): that session, its client and that client\'s activities; three reads, none of the settings item', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    fake.reset();
    const live = await ds.getLiveExperience({ sessionId: 'a1' });
    assert.deepEqual([live.status, live.reason, live.session.id, live.client.id, live.sections.map((section) => section.id)], ['live', null, 'a1', 'att', ['att-act']]);
    assert.equal(fake.count(), 3);
    assert.equal(settingsReads(fake), 0);
    assert.equal('settings' in live, false, 'no settings item in the answer');
  });

  it('a session that is not live, is past its day, has ended or is gone says so, and nothing else is read for it', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    const off = async (id) => { fake.reset(); const found = await ds.getLiveExperience({ sessionId: id }); return [found.status, found.reason, found.client, found.session, fake.count()]; };
    assert.deepEqual(await off('k2'), ['not-live', 'session-not-live', null, null, 1]);
    Object.assign(row(fake, 'k2'), { IsLive: true, LiveUntil: '2026-12-01T23:59:59.999Z' });
    assert.deepEqual(await off('k2'), ['not-live', 'session-ended', null, null, 1], 'left live past its day: it behaves as ended');
    row(fake, 'k1').Status = 'completed';
    assert.deepEqual(await off('k1'), ['not-live', 'session-ended', null, null, 1]);
    assert.deepEqual(await off('nobody'), ['not-live', 'session-missing', null, null, 1]);
    fake.item('clients', 'att').Status = 'archived';
    await ds.stopLive('a1').catch(() => {});
    Object.assign(row(fake, 'a1'), { IsLive: true, LiveUntil: dayEnd(Date.now()) });
    fake.reset();
    const archived = await ds.getLiveExperience({ sessionId: 'a1' });
    assert.deepEqual([archived.status, archived.reason], ['archived', 'client-archived']);
  });

  it('the plain link (no session): none live is "no-session", one live is opened, several say "several-live" and name no client', async () => {
    const { fake, ds } = await site();
    const none = await ds.getLiveExperience();
    assert.deepEqual([none.status, none.reason], ['not-live', 'no-session']);
    await ds.goLive({ sessionId: 'a1' });
    fake.reset();
    const one = await ds.getLiveExperience();
    assert.deepEqual([one.status, one.session.id, one.client.id], ['live', 'a1', 'att']);
    assert.equal(settingsReads(fake), 0);
    await ds.goLive({ sessionId: 'k1' });
    const several = await ds.getLiveExperience();
    assert.deepEqual([several.status, several.reason, several.client, several.session, several.sections], ['not-live', 'several-live', null, null, []]);
  });

  it('the timer\'s look (readParticipantWatch) is one request and reads the session, the visit and the activities: not the settings item', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    const track = await ds.beginVisit(crypto.randomUUID(), 'k1', 'kroger');
    fake.reset();
    const watch = await ds.readParticipantWatch({ sessionId: 'k1', trackId: track.id, clientId: 'kroger' });
    assert.equal(fake.count(), 1, 'one request');
    assert.deepEqual(fake.requests[0].parts.map((part) => part.list), ['sessions', 'tracks', 'sections'], 'three reads: one fewer than with the settings item');
    assert.deepEqual([watch.session.id, watch.session.isLive, watch.track.id, watch.sections.length, watch.requests], ['k1', true, track.id, 1, 1]);
    assert.equal('settings' in watch, false);
  });

  it('with no session yet, the look reads the live sessions in the same one request (the plain link waiting)', async () => {
    const { fake, ds } = await site();
    fake.reset();
    const idle = await ds.readParticipantWatch({ live: true });
    assert.deepEqual([idle.live, idle.session, fake.count()], [[], null, 1]);
    await ds.goLive({ sessionId: 'a1' });
    fake.reset();
    const found = await ds.readParticipantWatch({ live: true });
    assert.deepEqual([found.live.map((session) => session.id), fake.count(), settingsReads(fake)], [['a1'], 1, 0]);
  });
});

describe('a QR code and a visit are judged by their own session', () => {
  it('a code of each of two live sessions checks its guest in to its own session; answers carry their own session', async () => {
    const { fake, ds, codes } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    const tracks = {};
    for (const id of ['k1', 'a1']) {
      const scan = await (await pageOn(fake)).openQrScan(codes[id][0]);
      assert.equal(scan.failure, null, id);
      assert.deepEqual([scan.experience.status, scan.experience.session.id], ['live', id]);
      tracks[id] = await scan.claim();
      assert.equal(tracks[id].sessionId, id);
    }
    for (const [id, clientId] of [['k1', 'kroger'], ['a1', 'att']]) {
      await ds.saveParticipantResponses({ trackId: tracks[id].id, sessionId: id, clientId, responses: [{ questionId: `q-${id}`, sectionId: `${clientId}-act`, answer: 'x', answeredAt: new Date().toISOString() }] });
    }
    assert.deepEqual(fake.lists.get('responses').map((item) => [item.SessionId, item.TrackId]).sort(), [['a1', tracks.a1.id], ['k1', tracks.k1.id]].sort());
  });

  it('a code of a session that is not live is refused in words, and is not used up', async () => {
    const { fake, ds, codes } = await site();
    await ds.goLive({ sessionId: 'k1' });
    const scan = await ds.openQrScan(codes.k2[0]);
    assert.deepEqual([scan.failure?.code, scan.failure?.message], ['session-not-live', 'This session is not live. Please try again when your host says it is time.']);
    assert.equal(fake.item('qrtokens', codes.k2[0]).Used, false);
    await assert.rejects(scan.claim(), (error) => error.code === 'session-not-live');
  });

  it('a code of a session left live past its day says the session has ended, and nothing is written', async () => {
    const { fake, ds, codes } = await site();
    Object.assign(row(fake, 'k1'), { IsLive: true, LiveUntil: '2026-12-01T23:59:59.999Z', Status: 'in-progress' });
    fake.reset();
    const scan = await ds.openQrScan(codes.k1[0]);
    assert.deepEqual([scan.failure?.code, scan.failure?.message], ['session-ended', 'This session has ended.']);
    assert.equal(fake.writes().length, 0, 'nothing is ended or expired by itself');
  });

  it('"Click here to begin" starts a visit in a live session, whichever other sessions are live; a session that is not live is refused', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    assert.equal((await ds.beginVisit(crypto.randomUUID(), 'k1', 'kroger')).sessionId, 'k1');
    assert.equal((await ds.beginVisit(crypto.randomUUID(), 'a1', 'att')).sessionId, 'a1');
    await assert.rejects(ds.beginVisit(crypto.randomUUID(), 'k2', 'kroger'), (error) => error.code === 'session-not-live' && error.message === 'This session is not live. Please try again when your host says it is time.');
    Object.assign(row(fake, 'k2'), { IsLive: true, LiveUntil: '2026-12-01T23:59:59.999Z' });
    await assert.rejects(ds.beginVisit(crypto.randomUUID(), 'k2', 'kroger'), (error) => error.code === 'session-ended' && error.message === 'This session has ended.');
    assert.equal(fake.lists.get('tracks').length, 2);
  });

  it('a visit is resumed by its own session: live, it carries on; not live any more, it says so', async () => {
    const { fake, ds } = await site();
    await ds.goLive({ sessionId: 'k1' });
    await ds.goLive({ sessionId: 'a1' });
    const track = await ds.beginVisit(crypto.randomUUID(), 'k1', 'kroger');
    assert.equal((await ds.resumeClientTrack(track.id)).resumeCount, 1, 'another session being live changes nothing for this visit');
    await ds.stopLive('k1');
    await assert.rejects(ds.resumeClientTrack(track.id), (error) => error.code === 'session-not-live' && error.message === 'This session is not live any more. Ask your facilitator for help.');
    await ds.goLive({ sessionId: 'k1' });
    await ds.endSession('k1');
    await assert.rejects(ds.resumeClientTrack(track.id), (error) => error.code === 'session-ended' && error.message === 'This session has ended.');
    assert.equal(fake.item('tracks', track.id).ResumeCount, 1);
  });

  it('a new code with no session named joins the client\'s live session, else its open one', async () => {
    const { ds } = await site();
    assert.equal((await ds.provisionQrToken('kroger')).sessionId, 'k1', 'none live: the client\'s first open session, as before');
    await ds.goLive({ sessionId: 'k2' });
    assert.equal((await ds.provisionQrToken('kroger')).sessionId, 'k2', 'the client\'s live session');
    assert.equal((await ds.provisionQrToken('kroger', 'k3')).sessionId, 'k3', 'a session named is the session');
  });
});

describe('in the source: the data layer has no pointer', () => {
  it('nothing in lib/data reads or writes activeSessionId, activeClientId or activatedAt', async () => {
    const dir = path.join(ROOT, 'migration', 'src', 'lib', 'data');
    const found = [];
    for (const name of (await readdir(dir)).filter((file) => /\.(js|ts)$/.test(file))) {
      const lines = (await readFile(path.join(dir, name), 'utf8')).split('\n');
      lines.forEach((line, at) => { if (/\b(activeSessionId|activeClientId|activatedAt)\b/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) found.push(`${name}:${at + 1}: ${line.trim()}`); });
    }
    assert.deepEqual(found, []);
  });
});
