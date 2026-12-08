// Prompt 50, Phase D: Setup's Manage → Admins looks after the PIN list (only: the people and roles of Admin → People are not touched). Change PIN takes
// a new PIN twice (6 to 12 digits), hashes it as Add an admin does, refuses one another admin has, and leaves the admin unlocking with the new PIN and
// not the old; the PIN is never sent, stored or given back. Remove deletes one admin; the last admin is never removed, in words. Both are composed
// from the data service's own calls (lib/setup/setup-admins.js), so no data-layer name is added. Run: node --test scripts/test-setup-pins.js (part of
// npm test).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { ID } from '../migration/src/lib/schema/pms-schema.js';
import { sha256Hex } from '../migration/src/lib/admin/sha256.js';
import { login } from '../migration/src/lib/admin/admin-pin.js';
import * as ds from '../migration/src/lib/data/dataService.js';
import { LAST_ADMIN, addAdmin, adminRows, changeAdminPin, previewAdminRemoval, removeAdmin } from '../migration/src/lib/setup/setup-admins.js';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const OLD = '482916';
const NEW = '730561';

describe('the PIN list, on SharePoint (mocked) (Prompt 50, Phase D)', () => {
  let fake;
  let sent;
  beforeEach(async () => {
    fake = createSharePointFake();
    sent = [];
    globalThis.fetch = async (url, init = {}) => {
      sent.push(`${String(url)} ${typeof init.body === 'string' ? init.body : ''}`);
      return fake.fetch(url, init);
    };
    ds.configure({ sharePoint: fake.settings });
    await addAdmin(ds, { name: 'Asha Rao', pin: OLD, again: OLD });
    await addAdmin(ds, { name: 'Ben Ode', pin: '135792', again: '135792' });
    fake.reset();
    sent.length = 0;
  });
  after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

  const idOf = (name) => fake.lists.get('adminusers').find((row) => row.Name === name)[ID];

  it('the rows: each admin\'s id and name, never the hash', async () => {
    const rows = await adminRows(ds);
    assert.deepEqual(rows.map((row) => row.name), ['Asha Rao', 'Ben Ode']);
    assert.ok(rows.every((row) => Object.keys(row).join() === 'id,name'), 'nothing of the PIN');
  });

  it('Change PIN: the new PIN unlocks the admin page and the old one does not; the PIN is in nothing sent or kept', async () => {
    const changed = await changeAdminPin(ds, { id: idOf('Asha Rao'), pin: NEW, again: NEW });
    assert.deepEqual(changed, { name: 'Asha Rao' });
    assert.equal((await login(NEW))?.name, 'Asha Rao');
    assert.equal(await login(OLD), null, 'the old PIN no longer unlocks');
    const rows = fake.lists.get('adminusers');
    assert.deepEqual(rows.map((row) => row.Name).sort(), ['Asha Rao', 'Ben Ode'], 'still two admins, one item each');
    assert.equal(rows.find((row) => row.Name === 'Asha Rao').PinHash, sha256Hex(NEW));
    assert.ok(!sent.some((line) => line.includes(NEW) || line.includes(OLD)), 'no PIN in anything sent');
  });

  it('Change PIN refuses in words before anything is written: a PIN that breaks the rules, two that differ, one another admin has', async () => {
    await assert.rejects(changeAdminPin(ds, { id: idOf('Asha Rao'), pin: '12', again: '12' }), { message: 'A PIN is 6 to 12 digits.' });
    await assert.rejects(changeAdminPin(ds, { id: idOf('Asha Rao'), pin: NEW, again: '730562' }), { message: 'The two PINs are not the same: type it again in both.' });
    await assert.rejects(changeAdminPin(ds, { id: idOf('Asha Rao'), pin: '135792', again: '135792' }), { message: 'Another admin already has that PIN: choose another.' });
    await assert.rejects(changeAdminPin(ds, { id: 'admin-nobody', pin: NEW, again: NEW }), { message: 'That admin is not on this site any more.' });
    assert.equal(fake.writes().length, 0);
  });

  it('Remove: one admin goes; the last admin is refused, in words, before anything is written', async () => {
    const preview = await previewAdminRemoval(ds, idOf('Ben Ode'));
    assert.deepEqual({ count: preview.count, refused: preview.refused, name: preview.name }, { count: 1, refused: '', name: 'Ben Ode' });
    assert.equal(preview.words, 'Ben Ode, one of 2 admins. They can no longer unlock the admin page with their PIN.');
    const result = await removeAdmin(ds, preview);
    assert.equal(result.state, 'done');
    assert.equal(result.words, 'Removed Ben Ode. 1 admin is left.');
    assert.deepEqual(fake.lists.get('adminusers').map((row) => row.Name), ['Asha Rao']);
    fake.reset();
    const last = await previewAdminRemoval(ds, idOf('Asha Rao'));
    assert.equal(last.refused, LAST_ADMIN);
    assert.equal(LAST_ADMIN, 'At least one admin is needed, or nobody can open the admin page by PIN.');
    assert.deepEqual(await removeAdmin(ds, last), { state: 'refused', words: LAST_ADMIN });
    assert.equal(fake.writes().length, 0);
  });

  it('Remove reads again first: an admin removed meanwhile, which leaves the last one, is refused', async () => {
    const preview = await previewAdminRemoval(ds, idOf('Ben Ode'));
    fake.lists.set('adminusers', fake.lists.get('adminusers').filter((row) => row.Name === 'Ben Ode'));
    assert.deepEqual(await removeAdmin(ds, preview), { state: 'refused', words: LAST_ADMIN });
    assert.equal(fake.writes().length, 0);
  });

  it('only the admins list is written to', async () => {
    await changeAdminPin(ds, { id: idOf('Asha Rao'), pin: NEW, again: NEW });
    await removeAdmin(ds, await previewAdminRemoval(ds, idOf('Ben Ode')));
    assert.ok(fake.writes().length > 0);
    assert.ok(fake.writes().every((entry) => entry.list === 'adminusers'));
  });
});
