// Prompt 66, Part C: a session's four settings (How people are identified, Activity order, Confidence check, Animations) can be changed while the
// session is upcoming and while it is live, by a person who may run it (events.run); an ended session's stay as they were used. The owner reversed
// the lock of 9 Dec 2026. Run: node --test scripts/test-settings-live.js (part of `npm test`).
//
// Part 1: on the mocked SharePoint, with the session live: each setting is written, nothing refuses it, and each write names only its own column.
// Part 2: switching to Staff sign-in while live deletes nothing: guests, codes, visits and answers stay; codes nobody has scanned are expired, not
// deleted, and switching back does not bring them back. The confirmation says so.
// Part 3: back to In order: a finished activity stays finished, a started one keeps its answers (it waits its turn).
// Part 4: the screen asks settingsState() (lib/admin/today-day.js, pinned in scripts/test-today-day.js), and confirms a switch to personal codes while live.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, describe, it } from 'node:test';
import { setMatrixOverrides } from '../migration/src/lib/access/can.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { activityStates } from '../migration/src/lib/participant/pager-logic.js';
import { QR_SWITCH_CONFIRM, STAFF_SWITCH_CONFIRM } from '../migration/src/lib/admin/today-view.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-16T12:00:00Z');
const TODAY = '2026-12-16';
const LIVE = `kroger-${TODAY}-0900`;
const grant = (role, scopeType = 'global', more = {}) => ({
  id: `x|${role}|${scopeType}|${more.clientId ?? ''}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null,
  periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...more,
});
const accessOf = (...grants) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants,
});
const SUPER = accessOf(grant('Super admin'));
const PRODUCER = accessOf(grant('Producer', 'client', { clientId: 'kroger' }));

after(() => setMatrixOverrides(null));

let pages = 0;
/** An admin page on the mocked SharePoint with Kroger's session live, signed in as `access`; `sent` logs every write the guard let through. */
async function liveSiteAs(access) {
  const fake = createSharePointFake();
  fake.install();
  Object.assign(fake.lists.get('appsettings')[0], { ActiveSessionId: LIVE, ActiveClientId: 'kroger', ActivatedAt: '2026-12-16T09:00:00Z', FiscalYearStartMonth: null, MinSample: null, AccessOverrides: null });
  fake.add('clients', { AppId: 'kroger', Title: 'Kroger', Name: 'Kroger', Slug: 'kroger', Status: 'active', Industry: 'Retail', Region: null, ThemeJson: null });
  fake.add('sessions', { AppId: LIVE, Title: '', ClientId: 'kroger', SessionDate: `${TODAY}T00:00:00Z`, SectionIds: '[]', Status: 'in-progress', EndedAt: null,
    ParticipationMode: 'client-visit', ActivityFlow: 'open', ConfidenceCheck: false, StartTime: '09:00', Sequence: null, Period: null, EndTime: null });
  const ds = await import(`../migration/src/lib/data/dataService.js?settings66=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  const guard = writeGuard(access, ds.sharePointListTitles(), { now: () => NOW });
  const sent = [];
  ds.setAccessGuard(Object.assign((method, resource, headers = {}, body = undefined) => {
    guard(method, resource, headers, body);
    const verb = headers['X-HTTP-Method'] ?? method;
    if (verb !== 'GET') sent.push({ method: verb, url: resource, keys: body && typeof body === 'object' ? Object.keys(body).filter((key) => key !== '__metadata') : [] });
  }, guard));
  guard.learn('sessions', [{ id: LIVE, clientId: 'kroger', date: TODAY }]);
  return { fake, ds, sent };
}
const rows = (fake, key) => [...(fake.lists.get(key) ?? [])];

describe('Part 1: the four settings while the session is live', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  // (Animations is the client's brand (ThemeJson), so it asks brand.edit, which a Producer holds as View in the default grid: their switch was
  // never theirs to flip, before or while live, and Prompt 66 changes no cell. The Super admin, and anyone with brand.edit, flips it while live.)
  for (const [who, access, brand] of [['the Super admin', SUPER, true], ['a Producer given Kroger', PRODUCER, false]]) {
    it(`${who}: each setting is written while live, and each write names only its own column`, async () => {
      const { fake, ds, sent } = await liveSiteAs(access);
      const steps = [
        ['How people are identified', () => ds.setSessionParticipationMode(LIVE, 'staff'), 'PMSClientSessions', ['ParticipationMode']],
        ['Activity order', () => ds.updateSession(LIVE, { activityFlow: 'sequential' }), 'PMSClientSessions', ['ActivityFlow']],
        ['Confidence check', () => ds.updateSession(LIVE, { confidenceCheck: true }), 'PMSClientSessions', ['ConfidenceCheck']],
        ['Animations', () => ds.updateClientWith('kroger', () => ({ theme: { motion: { enabled: false } } })), 'PMSClients', ['ThemeJson']],
      ].filter(([name]) => brand || name !== 'Animations');
      for (const [name, run, list, columns] of steps) {
        sent.length = 0;
        await run().catch((error) => assert.fail(`${name} was refused while live: ${error.message}`));
        const writes = sent.filter((entry) => entry.url.includes(list));
        assert.ok(writes.length >= 1, `${name} is written`);
        for (const entry of writes) assert.deepEqual(entry.keys, columns, `${name}: ${entry.method} ${entry.url} names only ${columns.join(', ')}`);
      }
      const session = rows(fake, 'sessions').find((row) => row.AppId === LIVE);
      assert.equal(session.Status, 'in-progress', 'the session is still live');
      assert.equal(session.ParticipationMode, 'staff');
      assert.equal(session.ActivityFlow, 'sequential');
      assert.equal(session.ConfidenceCheck, true);
      assert.equal(rows(fake, 'appsettings')[0].ActiveSessionId, LIVE);
    });
  }
});

describe('Part 2: switching how people are identified deletes nothing', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  it('to Staff sign-in while live: guests, codes, visits and answers stay; unscanned codes expire; switching back does not revive them', async () => {
    const { fake, ds, sent } = await liveSiteAs(SUPER);
    await ds.addGuests(LIVE, ['Casey Park', 'Morgan Day']);
    await ds.provisionGuestCodes(LIVE);
    const tokens = () => rows(fake, 'qrtokens').filter((row) => row.SessionId === LIVE);
    const scanned = tokens()[0];
    Object.assign(scanned, { Used: true, UsedAt: '2026-12-16T09:05:00Z' });
    fake.add('tracks', { AppId: 'track-1', Title: 't', SessionId: LIVE, ClientId: 'kroger', VisitorId: scanned.VisitorId });
    fake.add('responses', { Title: 'a', SessionId: LIVE, TrackId: 'track-1', ResponsesJson: '[]' });
    const count = () => ({ guests: rows(fake, 'visitorroster').length, codes: tokens().length, tracks: rows(fake, 'tracks').length, answers: rows(fake, 'responses').length });
    const before = count();
    sent.length = 0;
    await ds.setSessionParticipationMode(LIVE, 'staff');
    assert.deepEqual(count(), before, 'nothing is deleted');
    assert.equal(sent.filter((entry) => entry.method === 'DELETE').length, 0, 'no DELETE is sent');
    const unscanned = tokens().filter((row) => row.AppId !== scanned.AppId);
    assert.ok(unscanned.every((row) => row.Used === true && row.ExpiredAt), 'codes nobody scanned are expired');
    assert.equal(tokens().find((row) => row.AppId === scanned.AppId).ExpiredAt ?? null, null, 'the scanned code is left as it was');
    await ds.setSessionParticipationMode(LIVE, 'client-visit');
    assert.ok(tokens().filter((row) => row.AppId !== scanned.AppId).every((row) => row.Used === true), 'switching back does not bring them back');
    assert.deepEqual(count(), before);
  });

  it('the confirmations say what happens to guests already in and to printed codes, and that nothing is deleted', () => {
    assert.match(STAFF_SWITCH_CONFIRM, /Guests already in keep their visit and answers/);
    assert.match(STAFF_SWITCH_CONFIRM, /printed ones too, stop working/);
    assert.match(STAFF_SWITCH_CONFIRM, /switching back does not bring them back/);
    assert.match(STAFF_SWITCH_CONFIRM, /Nothing is deleted\.$/);
    assert.match(QR_SWITCH_CONFIRM, /People already in keep their visit and answers/);
    assert.match(QR_SWITCH_CONFIRM, /Nothing is deleted\.$/);
  });
});

describe('Part 3: back to In order keeps what was done', () => {
  it('a finished activity stays finished, a started one keeps its answers and waits its turn, the first unfinished one is next', () => {
    const sections = [
      { id: 'a', questionIds: ['q1', 'q2'], answered: 0, complete: false },
      { id: 'b', questionIds: ['q3'], answered: 1, complete: true },
      { id: 'c', questionIds: ['q4', 'q5'], answered: 1, complete: false },
    ];
    const open = activityStates(sections, 'open');
    const ordered = activityStates(sections, 'sequential');
    assert.deepEqual(open.map((entry) => entry.state), ['ready', 'done', 'progress']);
    assert.deepEqual(ordered.map((entry) => entry.state), ['ready', 'done', 'locked']);
    assert.deepEqual(ordered.map((entry) => entry.answered), [0, 1, 1], 'no answer is reset');
    assert.equal(ordered.find((entry) => entry.next).id, 'a');
  });
});

describe('Part 4: the screen', () => {
  const state = readFileSync(new URL('../migration/src/lib/admin/today-state.svelte.ts', import.meta.url), 'utf8');
  const controls = readFileSync(new URL('../migration/src/admin/TodayControls.svelte', import.meta.url), 'utf8');
  it('every setting is guarded by settingsState() alone, and a switch to personal codes while live is confirmed', () => {
    for (const name of ['setMode', 'setFlow', 'setCheck']) assert.match(state, new RegExp(`async function ${name}[\\s\\S]{0,200}!settingsView\\.editable`), `${name} asks settingsState()`);
    assert.match(state, /mode === 'client-visit' && phase === 'live' && !window\.confirm\(QR_SWITCH_CONFIRM\)/);
    assert.match(state, /mode === 'staff' && session\.participationMode === 'client-visit' && !window\.confirm\(STAFF_SWITCH_CONFIRM\)/);
  });
  it('the Staff mode warning on readiness no longer waits for Go live to switch', () => {
    const today = readFileSync(new URL('../migration/src/lib/admin/admin-today.js', import.meta.url), 'utf8');
    assert.match(today, /fix: 'Fine when every person signs in as themselves\. Otherwise switch to Personal QR code under Session settings\.'/);
  });
  it('the controls say they can be changed while live', () => {
    assert.doesNotMatch(controls, /while it is live they are\s+\/\/\s*locked/);
    assert.match(controls, /while it is live/);
  });
});
