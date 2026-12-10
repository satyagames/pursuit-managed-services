// Prompt 52, Phase 4: Team access on a client's Sessions & team (design pages 17 and 19). Run: node --test scripts/test-team-access.js (part of
// `npm test`). What this holds, in plain JS and on the mocked SharePoint REST: the roles' one-line notes the drawer shows; Edit access, which the
// design draws on each row and the code did not have: the form starts from the row, and saving it gives the new role or place before the old one is
// removed (so a person is never left with neither), keeps the old row when the new places still hold it, and changes only the extra when that is
// all that changed; each change goes through grantRole, removeRole or setExtras, so each writes its audit line and the guard asks first.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { ROLE_NOTES, accessForm, changeTeamAccess } from '../migration/src/lib/access/team.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-10-29T09:00:00Z');
let pages = 0;
async function siteWith() {
  const fake = createSharePointFake();
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?team-access=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  await seedPack(ds, samplePack());
  return { fake, ds };
}
const person = (email) => ({ key: email, email, name: email, loginName: `i:0#.f|membership|${email}` });
const rowOf = (userKey, role, scopeType = 'global', more = {}) => ({
  id: `${userKey}|${role}|${scopeType}|${more.clientId ?? more.sessionId ?? ''}`, userKey, role, scopeType, clientId: null, sessionId: null, periodFrom: null,
  periodTo: null, validUntil: null, extras: '', grantedBy: 'vsatyadev@deloitte.com', ...more,
});
const accessFor = (email, assignments) => ({ person: person(email), owner: false, legacy: false, user: { id: email, fullName: email, email, status: 'Active' }, assignments });
const ADMIN = accessFor('pulmathur@deloitte.com', [rowOf('pulmathur@deloitte.com', 'Admin')]);
const PRODUCER = accessFor('raedla@deloitte.com', [rowOf('raedla@deloitte.com', 'Producer', 'client', { clientId: 'c-kroger' })]);
const guarded = (ds, access) => ds.setAccessGuard(writeGuard(access, ds.sharePointListTitles(), { now: () => NOW }));
const WHO = 'mohammadahussain@deloitte.com';
const ids = (fake) => fake.lists.get('roleassignments').filter((row) => row.UserKey === WHO || String(row.AppId).startsWith(`${WHO}|`)).map((row) => [row.AppId, row.Extras ?? '']).sort();
async function given(ds, form) {
  const { addToTeam } = await import('../migration/src/lib/access/team.js');
  await addToTeam(ds, ADMIN, { clientId: 'c-kroger', userKey: WHO, sessionIds: [], ...form }, { now: NOW });
  return (await ds.listAccessRecords('roleassignments')).find((row) => row.userKey === WHO && row.role === form.role
    && (form.scope === 'client' ? row.scopeType === 'client' : row.sessionId === form.sessionIds[0]));
}

describe('the roles the drawer explains (design page 19)', () => {
  it('one line for each team role, in the design\'s words', () => {
    assert.deepEqual(ROLE_NOTES, { Producer: 'Run sessions', Designer: 'Customize the participant brand', Leadership: 'View results' });
  });
});

describe('Edit access', () => {
  it('starts from the row: its role, its place and its extra', () => {
    assert.deepEqual(accessForm(rowOf(WHO, 'Designer', 'session', { clientId: 'c-kroger', sessionId: 's-1', extras: 'content.edit' })),
      { role: 'Designer', scope: 'sessions', sessionIds: ['s-1'], editActivities: true });
    assert.deepEqual(accessForm(rowOf(WHO, 'Producer', 'client', { clientId: 'c-kroger' })), { role: 'Producer', scope: 'client', sessionIds: [], editActivities: false });
  });

  it('a new role: the new one is given, then the old one removed, each with its audit line', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const row = await given(ds, { role: 'Producer', scope: 'client' });
    const all = await ds.listAccessRecords('roleassignments');
    const done = await changeTeamAccess(ds, ADMIN, { assignment: row, clientId: 'c-kroger', role: 'Designer', scope: 'client', sessionIds: [], editActivities: false }, all, { now: NOW });
    assert.deepEqual(done, { added: 1, removed: 1 });
    assert.deepEqual(ids(fake), [[`${WHO}|Designer|client|c-kroger`, '']]);
    const lines = fake.lists.get('auditlog').filter((line) => line.TargetUser === WHO).map((line) => line.Action);
    assert.deepEqual(lines, ['grant', 'grant', 'revoke'], 'the first grant is the set-up\'s');
  });

  it('a new place: the whole client becomes one session', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const row = await given(ds, { role: 'Leadership', scope: 'client' });
    const all = await ds.listAccessRecords('roleassignments');
    await changeTeamAccess(ds, ADMIN, { assignment: row, clientId: 'c-kroger', role: 'Leadership', scope: 'sessions', sessionIds: ['kroger-a'], editActivities: false }, all, { now: NOW });
    assert.deepEqual(ids(fake), [[`${WHO}|Leadership|session|kroger-a`, '']]);
  });

  it('places that still hold the row keep it: only the new ones are given', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const row = await given(ds, { role: 'Producer', scope: 'sessions', sessionIds: ['kroger-a'] });
    const all = await ds.listAccessRecords('roleassignments');
    const done = await changeTeamAccess(ds, ADMIN, { assignment: row, clientId: 'c-kroger', role: 'Producer', scope: 'sessions', sessionIds: ['kroger-a', 'kroger-b'], editActivities: false }, all, { now: NOW });
    assert.deepEqual(done, { added: 1, removed: 0 });
    assert.deepEqual(ids(fake), [[`${WHO}|Producer|session|kroger-a`, ''], [`${WHO}|Producer|session|kroger-b`, '']]);
  });

  it('the extra alone: the row is kept and its extra changed', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const row = await given(ds, { role: 'Designer', scope: 'client' });
    const all = await ds.listAccessRecords('roleassignments');
    const done = await changeTeamAccess(ds, ADMIN, { assignment: row, clientId: 'c-kroger', role: 'Designer', scope: 'client', sessionIds: [], editActivities: true }, all, { now: NOW });
    assert.deepEqual(done, { added: 0, removed: 0 });
    assert.deepEqual(ids(fake), [[`${WHO}|Designer|client|c-kroger`, 'content.edit']]);
  });

  it('nothing changed: nothing written', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const row = await given(ds, { role: 'Producer', scope: 'client' });
    const all = await ds.listAccessRecords('roleassignments');
    const before = fake.writes().length;
    assert.deepEqual(await changeTeamAccess(ds, ADMIN, { assignment: row, clientId: 'c-kroger', role: 'Producer', scope: 'client', sessionIds: [], editActivities: false }, all, { now: NOW }), { added: 0, removed: 0 });
    assert.equal(fake.writes().length, before);
  });

  it('a Producer may not, and nothing is written', async () => {
    const { fake, ds } = await siteWith();
    guarded(ds, ADMIN);
    const row = await given(ds, { role: 'Producer', scope: 'client' });
    const all = await ds.listAccessRecords('roleassignments');
    guarded(ds, PRODUCER);
    await assert.rejects(changeTeamAccess(ds, PRODUCER, { assignment: row, clientId: 'c-kroger', role: 'Designer', scope: 'client', sessionIds: [], editActivities: false }, all, { now: NOW }), AccessDenied);
    assert.deepEqual(ids(fake), [[`${WHO}|Producer|client|c-kroger`, '']]);
  });
});
