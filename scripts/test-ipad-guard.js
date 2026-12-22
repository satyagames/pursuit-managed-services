// Prompt 74, Phase 2: the admin page refuses a named iPad account. Run: node --test scripts/test-ipad-guard.js (part of `npm test`).
//
// A guard, not the boundary (the boundary is the lists' own permissions): the admin page reads the settings list's item `ipad-accounts` as it signs a
// person in, and shows No access to an account named there, even when a role exists, and says why.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { lostAccess, signInStep } from '../migration/src/lib/access/resolve.js';
import { noAccessWords } from '../migration/src/lib/access/access-words.js';
import { IPAD_ACCOUNTS_ITEM, readIpadAccounts } from '../migration/src/lib/access/ipad-accounts.js';

const NOW = new Date('2026-12-19T12:00:00Z');
const IPAD = 'pmsipad@x.com';
const person = { key: IPAD, email: IPAD, name: 'PMS iPad', loginName: 'i:0e.t|adfs|pmsipad', id: 7 };
const grant = (role) => ({ id: `${IPAD}|${role}`, userKey: IPAD, role, scopeType: 'global', clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '' });
const accessOf = (assignments, more = {}) => ({ person, owner: false, legacy: false, user: { id: IPAD, email: IPAD, status: 'Active' }, assignments, ...more });
const REFUSED = { step: 'no-access', banner: null, reason: 'ipad-account' };

describe('the admin page refuses a named iPad account', () => {
  it('even if a role exists: a Producer, an Admin, a Super admin', () => {
    for (const role of ['Producer', 'Admin', 'Super admin']) {
      assert.deepEqual(signInStep(accessOf([grant(role)]), { now: NOW }), { step: 'enter', banner: null, reason: null }, `${role} enters while not named`);
      assert.deepEqual(signInStep(accessOf([grant(role)]), { now: NOW, ipadAccounts: [IPAD] }), REFUSED, role);
    }
  });
  it('even a site owner, and before the PIN is offered to an account with no row', () => {
    assert.deepEqual(signInStep(accessOf([], { owner: true, user: null }), { now: NOW, ipadAccounts: [IPAD] }), REFUSED);
    assert.deepEqual(signInStep(accessOf([], { user: null }), { now: NOW }), { step: 'pin', banner: null, reason: 'not-listed' });
    assert.deepEqual(signInStep(accessOf([], { user: null }), { now: NOW, ipadAccounts: [IPAD] }), REFUSED);
  });
  it('by the email, or by the sign-in name of an account with no email; nobody else is touched', () => {
    const noEmail = { ...person, key: null, email: '', loginName: 'i:0#.w|domain\\pmsipad' };
    assert.deepEqual(signInStep(accessOf([grant('Admin')], { person: noEmail }), { now: NOW, ipadAccounts: ['domain\\pmsipad'] }), REFUSED);
    assert.deepEqual(signInStep(accessOf([grant('Admin')]), { now: NOW, ipadAccounts: ['other@x.com'] }), { step: 'enter', banner: null, reason: null });
    assert.deepEqual(signInStep({ person: null, owner: false, legacy: false, user: null, assignments: [] }, { now: NOW, ipadAccounts: [IPAD] }), { step: 'pin', banner: null, reason: 'local' });
    assert.equal(lostAccess(accessOf([grant('Admin')]), { now: NOW }), null, 'the re-read while the page is open is as it was');
  });
  it('the screen says why', () => {
    assert.deepEqual(noAccessWords('Pursuit Managed Services', 'ipad-account'), {
      title: 'This account is for the iPads',
      line: 'It opens the participant page only, so the admin page of Pursuit Managed Services stays closed to it, whatever role it has. Sign in with your own account to use the admin page.',
    });
  });
  it('AdminApp.svelte reads the named accounts beside the access, and hands them to the sign-in step', () => {
    const source = readFileSync(new URL('../migration/src/AdminApp.svelte', import.meta.url), 'utf8');
    assert.match(source, /const \[found, ipadAccounts\] = await Promise\.all\(\[resolveAccess\(dataService, \{ withGrid: true \}\), readIpadAccounts\(dataService\)\]\);/);
    assert.match(source, /const step = signInStep\(found, \{ ipadAccounts \}\);/);
  });
});

describe('the one read of the named accounts', () => {
  let pages = 0;
  async function site(options = {}) {
    const fake = createSharePointFake(options);
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?ipadguard=${pages += 1}`);
    ds.configure({ sharePoint: fake.settings });
    return { fake, ds };
  }
  it('no item: none, in one request and no write', async () => {
    const { fake, ds } = await site();
    assert.deepEqual(await readIpadAccounts(ds), []);
    assert.equal(fake.requests.length, 1);
    assert.equal(fake.requests[0].method, 'GET');
    assert.match(fake.requests[0].query, /\$filter=AppId eq 'ipad-accounts'/);
    assert.match(fake.requests[0].query, /\$select=/, 'it names its columns');
  });
  it('the item\'s names, in lower case', async () => {
    const { fake, ds } = await site();
    fake.add('appsettings', { AppId: IPAD_ACCOUNTS_ITEM, Title: '["PMSiPad@x.com"]' });
    assert.deepEqual(await readIpadAccounts(ds), [IPAD]);
  });
  it('a refused read, or lists that are not made, answers none and never throws', async () => {
    const { fake, ds } = await site();
    fake.failNext({ status: 403, message: 'Access denied.', times: 9 });
    assert.deepEqual(await readIpadAccounts(ds), []);
    assert.deepEqual(await readIpadAccounts({ probeSharePointRead: async () => { throw new Error('no'); }, sharePointListTitles: () => ({ appsettings: 'x' }) }), []);
  });
});
