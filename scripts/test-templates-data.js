// Prompt 54, Phase 1: brand templates in the role matrix, the write guard and the data layer. Run: node --test scripts/test-templates-data.js
// (part of `npm test`).
//
// What this holds: the two new actions and the Admin's brand.edit, cell by cell; who the guard lets write PMSBrandTemplates; the apply path, the
// one way a person with templates.use alone writes a client's look (and only its look columns, only for a client they hold); that a Producer's
// other writes of a client are refused exactly as before; the data calls on the mocked SharePoint and on the real local server (list, create,
// update, delete, a duplicate, a missing list, a picture's bytes); and that the legacy PIN admin gets neither action. What it does not hold: what
// the real site answers (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';
import { freePort } from './free-port.js';
import { ACTIONS, LEGACY_ACTIONS, LIST_WRITES, MATRIX, ROLES, ROLE_SUMMARY, matrixRows } from '../migration/src/lib/access/access-matrix.js';
import { isAccessDenied } from '../migration/src/lib/access/access-denied.js';
import { can, canView, legacyAccess } from '../migration/src/lib/access/can.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { contentModes } from '../migration/src/lib/access/scope.js';
import { templatePictureName } from '../migration/src/lib/brand/asset-names.js';
import { createSharePointFake } from './sharepoint-fake.js';

const ROOT = path.join(import.meta.dirname, '..');
const realFetch = globalThis.fetch;
const NOW = new Date('2026-12-10T12:00:00Z');
const grant = (role, scopeType = 'global', more = {}) => ({
  id: `x|${role}|${scopeType}|${more.clientId ?? ''}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null,
  periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...more,
});
const accessOf = (grants, more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: 'i:0#.f|membership|x@deloitte.com' }, owner: false, legacy: false,
  user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants, ...more,
});
const ACCESS = {
  'Super admin': accessOf([grant('Super admin')]),
  Admin: accessOf([grant('Admin')]),
  Producer: accessOf([grant('Producer', 'client', { clientId: 'c-a' })]),
  Designer: accessOf([grant('Designer', 'client', { clientId: 'c-a' })]),
  Leadership: accessOf([grant('Leadership', 'client', { clientId: 'c-a' })]),
};
const WEBP = (extra = '') => new Uint8Array([...new TextEncoder().encode('RIFF'), 20, 0, 0, 0, ...new TextEncoder().encode(`WEBPVP8 ${extra}`)]);
const template = (more = {}) => ({
  id: 'tpl-consumer-fresh-green', name: 'Fresh Green', industry: 'Consumer', order: 2, status: 'Active',
  theme: { primary: '#1E7B4F', accent: '#F5C242', assets: { background: null }, art: 'consumer-fresh-green' }, themeVersion: 1, kind: 'Starter',
  starterKey: 'consumer-fresh-green', ...more,
});

let pages = 0;
async function siteWith(options = {}, access = null) {
  const fake = createSharePointFake(options);
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?templates=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  if (access) ds.setAccessGuard(writeGuard(access, ds.sharePointListTitles(), { now: () => NOW }));
  fake.add('clients', { AppId: 'c-a', Title: 'A', Name: 'A', Slug: 'a', Status: 'active', ThemeVersion: 1 });
  fake.add('clients', { AppId: 'c-b', Title: 'B', Name: 'B', Slug: 'b', Status: 'active', ThemeVersion: 1 });
  return { fake, ds };
}
const denied = (action) => (error) => isAccessDenied(error) && (!action || error.action === action);

describe('the role matrix (Prompt 54: decisions 3 and 3a)', () => {
  it('templates.manage is a Super admin\'s and an Admin\'s; templates.use is everyone\'s but Leadership\'s; an Admin now edits the brand', () => {
    const line = (action) => matrixRows().find(([code]) => code === action).join(' | ');
    assert.equal(line('templates.manage'), 'templates.manage | Yes | Yes | - | - | -');
    assert.equal(line('templates.use'), 'templates.use | Yes | Yes | Yes | Yes | -');
    assert.equal(line('brand.edit'), 'brand.edit | Yes | Yes | View | Yes | -');
    assert.equal(ACTIONS['templates.manage'].module, 'content');
    assert.equal(ACTIONS['templates.use'].module, 'content');
    assert.equal(Object.keys(MATRIX).length, 20, 'seventeen actions, the two new ones, and Prompt 65\'s access.configure');
  });

  it('can() answers for each role, and a Producer may still only look at the brand', () => {
    const expected = { 'Super admin': [true, true, true], Admin: [true, true, true], Producer: [false, true, false], Designer: [false, true, true], Leadership: [false, false, false] };
    for (const role of ROLES) {
      const target = { clientId: 'c-a' };
      assert.deepEqual(['templates.manage', 'templates.use', 'brand.edit'].map((action) => can(ACCESS[role], action, target, { now: NOW })), expected[role], role);
    }
    assert.equal(canView(ACCESS.Producer, 'brand.edit', { clientId: 'c-a' }, { now: NOW }), true);
    assert.equal(can(ACCESS.Producer, 'templates.use', { clientId: 'c-b' }, { now: NOW }), false, 'only for a client the Producer holds');
  });

  it('the legacy PIN admin gets neither action: no Templates tab and no apply button until Setup has copied the admins', () => {
    assert.ok(!LEGACY_ACTIONS.includes('templates.manage'));
    assert.ok(!LEGACY_ACTIONS.includes('templates.use'));
    assert.equal(can(legacyAccess(null), 'templates.manage'), false);
    assert.equal(can(legacyAccess(null), 'brand.edit'), true, 'the brand is still the legacy admin\'s to edit');
  });

  it('an Admin\'s Brand is to edit (Activities to read, as a Designer\'s without the extra)', () => {
    assert.deepEqual(contentModes(ACCESS.Admin, 'c-a', { now: NOW }), { activities: 'view', brand: 'edit' });
    assert.deepEqual(contentModes(ACCESS.Producer, 'c-a', { now: NOW }), { activities: 'edit', brand: 'view' });
    assert.deepEqual(contentModes(ACCESS.Leadership, 'c-a', { now: NOW }), { activities: 'none', brand: 'none' });
  });

  it('each role\'s one line still says what its cells say', () => {
    assert.match(ROLE_SUMMARY.Admin, /brand/i, 'an Admin may now edit the brand');
    assert.match(ROLE_SUMMARY.Producer, /template/i, 'a Producer may apply a template');
  });

  it('the write rules: templates are templates.manage\'s; a client\'s update is still clients.manage\'s or brand.edit\'s; the library takes the new actions too', () => {
    assert.deepEqual(LIST_WRITES.brandtemplates, { create: ['templates.manage'], update: ['templates.manage'], delete: ['templates.manage'] });
    assert.deepEqual(LIST_WRITES.clients.update, ['clients.manage', 'brand.edit'], 'templates.use is not here: it writes through the apply path alone');
    for (const op of ['create', 'update', 'delete']) {
      assert.ok(LIST_WRITES.library[op].includes('templates.manage'), `library ${op}`);
      assert.ok(LIST_WRITES.library[op].includes('templates.use'), `library ${op}`);
    }
  });
});

describe('the write guard and the data calls, on SharePoint (mocked REST)', () => {
  afterEach(() => { globalThis.fetch = realFetch; });

  it('lists the templates in one request that names its columns, and a site whose list is not made yet has none', async () => {
    const { fake, ds } = await siteWith();
    fake.add('brandtemplates', { AppId: 'tpl-a', Title: 'Fresh Green', Industry: 'Consumer', SortOrder: 2, Status: 'Active', ThemeJson: JSON.stringify({ primary: '#1E7B4F' }), ThemeVersion: 3, Kind: 'Custom', StarterKey: '' });
    const before = fake.requests.length;
    const rows = await ds.listBrandTemplates();
    assert.equal(fake.requests.length - before, 1);
    assert.match(decodeURIComponent(fake.requests.at(-1).url), /\$select=Id,AppId,Title,Industry,SortOrder,Status,ThemeJson,ThemeVersion,Kind,StarterKey/);
    assert.deepEqual(rows.map((row) => ({ ...row })), [{ id: 'tpl-a', name: 'Fresh Green', industry: 'Consumer', order: 2, status: 'Active', theme: { primary: '#1E7B4F' }, themeVersion: 3, kind: 'Custom', starterKey: '' }]);

    const old = await siteWith({ listsVersion: 10 });
    assert.deepEqual(await old.ds.listBrandTemplates(), [], 'no list: no templates yet, never an error on the Brand screen');
  });

  it('creates, changes and removes a template; a second one of the same id is a duplicate (409)', async () => {
    const { fake, ds } = await siteWith();
    const made = await ds.createBrandTemplate(template());
    assert.equal(made.id, 'tpl-consumer-fresh-green');
    assert.equal(fake.item('brandtemplates', made.id).Title, 'Fresh Green');
    assert.deepEqual(JSON.parse(fake.item('brandtemplates', made.id).ThemeJson).art, 'consumer-fresh-green');
    await assert.rejects(ds.createBrandTemplate(template()), (error) => error.status === 409);
    const changed = await ds.updateBrandTemplate(made.id, { status: 'Hidden', order: 5 });
    assert.equal(changed.status, 'Hidden');
    assert.equal(fake.item('brandtemplates', made.id).SortOrder, 5);
    await ds.deleteBrandTemplate(made.id);
    assert.equal(fake.item('brandtemplates', made.id), undefined);
  });

  for (const role of ROLES) {
    const may = role === 'Super admin' || role === 'Admin';
    it(`${role}: ${may ? 'may' : 'may not'} create, change or delete a template${may ? '' : ', and nothing is sent'}`, async () => {
      const { fake, ds } = await siteWith({}, ACCESS[role]);
      fake.add('brandtemplates', { AppId: 'tpl-x', Title: 'X', Industry: 'Consumer', SortOrder: 1, Status: 'Active', ThemeJson: '{}', ThemeVersion: 1, Kind: 'Custom', StarterKey: '' });
      const writes = () => fake.writes().length;
      const before = writes();
      if (may) {
        await ds.createBrandTemplate(template());
        await ds.updateBrandTemplate('tpl-x', { status: 'Hidden' });
        await ds.deleteBrandTemplate('tpl-x');
        assert.ok(writes() > before);
      } else {
        await assert.rejects(ds.createBrandTemplate(template()), denied('templates.manage'));
        await assert.rejects(ds.updateBrandTemplate('tpl-x', { status: 'Hidden' }), denied('templates.manage'));
        await assert.rejects(ds.deleteBrandTemplate('tpl-x'), denied('templates.manage'));
        assert.equal(writes(), before, 'a refused write is never sent');
      }
      assert.equal((await ds.listBrandTemplates()).length >= 0, true, 'reading is never refused: the Brand screen lists them for whoever may apply');
    });
  }

  const look = (latest) => ({ theme: { version: (latest.themeVersion ?? 0) + 1, primary: '#1E7B4F', accent: null, assets: {}, copy: {}, source: { templateId: 'tpl-x', name: 'X', industry: 'Consumer', appliedAt: '2026-12-10' } }, themeVersion: (latest.themeVersion ?? 0) + 1, primaryColor: '#1E7B4F', secondaryColor: '#1E7B4F' });

  it('the apply path: a Producer writes the look of a client they hold, and nothing else of it, by no other call', async () => {
    const { fake, ds } = await siteWith({}, ACCESS.Producer);
    const saved = await ds.applyClientLook('c-a', look);
    assert.equal(saved.themeVersion, 2);
    assert.equal(fake.item('clients', 'c-a').PrimaryColor, '#1E7B4F');
    assert.equal(JSON.parse(fake.item('clients', 'c-a').ThemeJson).source.templateId, 'tpl-x');
    assert.equal(fake.item('clients', 'c-a').Name, 'A', 'the name is as it was');

    // Exactly as before Prompt 54: the same change by the ordinary calls is refused, during and after an apply.
    await assert.rejects(ds.updateClientWith('c-a', look), denied('clients.manage'));
    await assert.rejects(ds.updateClient('c-a', { name: 'Renamed' }), denied());
    // The apply path writes the look's columns only: a name slipped into it is refused, and nothing is written.
    const writes = fake.writes().length;
    await assert.rejects(ds.applyClientLook('c-a', (latest) => ({ ...look(latest), name: 'Renamed' })), denied('brand.edit'));
    assert.equal(fake.writes().length, writes);
    assert.equal(fake.item('clients', 'c-a').Name, 'A');
    // And only for a client they hold.
    await assert.rejects(ds.applyClientLook('c-b', look), denied('templates.use'));
    assert.equal(fake.item('clients', 'c-b').PrimaryColor ?? '', '');
    // After a refused apply the guard is closed again.
    await assert.rejects(ds.updateClientWith('c-a', look), denied());
  });

  it('the apply path by role: Super admin, Admin, Designer and the legacy admin may; Leadership may not; an Admin and a Designer may also save by hand', async () => {
    for (const [role, access] of [...Object.entries(ACCESS), ['Legacy admin', legacyAccess(null)]]) {
      const { fake, ds } = await siteWith({}, access);
      if (role === 'Leadership') {
        await assert.rejects(ds.applyClientLook('c-a', look), denied('templates.use'), role);
        assert.equal(fake.writes().length, 0);
        continue;
      }
      assert.equal((await ds.applyClientLook('c-a', look)).themeVersion, 2, role);
      if (role !== 'Producer') assert.equal((await ds.updateClientWith('c-a', look)).themeVersion, 3, `${role} may edit the brand by hand`);
    }
  });

  it('with no guard (Setup, the participant page) the apply path is the plain write', async () => {
    const { fake, ds } = await siteWith();
    await ds.applyClientLook('c-a', look);
    assert.equal(fake.item('clients', 'c-a').ThemeVersion, 2);
  });

  it('reads a picture\'s bytes from the library by its address, once, changing nothing; a picture kept on another site is refused in words', async () => {
    const { fake, ds } = await siteWith();
    const bytes = WEBP('template');
    const name = templatePictureName('tpl-x', bytes, 'image/webp');
    const { url } = await ds.uploadClientAsset(new Blob([bytes], { type: 'image/webp' }), name);
    assert.match(url, new RegExp(`/${name}$`));
    const writes = fake.writes().length;
    const blob = await ds.readPictureBytes(url);
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
    assert.equal(blob.type, 'image/webp');
    assert.equal(fake.writes().length, writes);
    assert.deepEqual(fake.fileReads, [new URL(url).pathname]);
    await assert.rejects(ds.readPictureBytes('https://elsewhere.example/picture.webp'), (error) => error.code === 'picture-elsewhere' && /another site/.test(error.message));
    await assert.rejects(ds.readPictureBytes(url.replace(name, 't-gone-bg-0000000000.webp')), (error) => error.status === 404);
    // A template's own file is removed by its name, like a client's.
    assert.equal(await ds.removeClientAsset(url), true);
    assert.equal(fake.recycled.length, 1);
  });

  it('a Producer may store and remove pictures (as before), and Leadership may not', async () => {
    const bytes = WEBP('p');
    const producer = await siteWith({}, ACCESS.Producer);
    await producer.ds.uploadClientAsset(new Blob([bytes], { type: 'image/webp' }), `a-background-${'0'.repeat(10)}.webp`);
    const leader = await siteWith({}, ACCESS.Leadership);
    await assert.rejects(leader.ds.uploadClientAsset(new Blob([bytes], { type: 'image/webp' }), `a-background-${'0'.repeat(10)}.webp`), denied());
  });
});

describe('the same calls on the local server', () => {
  let server; let dataDir; let local; let base;
  before(async () => {
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'pms-templates-'));
    await cp(path.join(ROOT, 'server', 'data'), dataDir, { recursive: true });
    const port = await freePort();
    server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
      env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, UPLOAD_DIR: path.join(dataDir, 'uploads') }, stdio: ['ignore', 'pipe', 'inherit'],
    });
    await new Promise((resolve, reject) => {
      server.once('exit', (code) => reject(new Error(`server exited early (code ${code})`)));
      server.stdout.on('data', (chunk) => String(chunk).includes('running') && resolve());
    });
    base = `http://127.0.0.1:${port}`;
    local = await import(`../migration/src/lib/data/dataService.js?templates-local=${pages += 1}`);
    local.configure({ baseUrl: `${base}/api` });
  });
  after(async () => {
    server?.kill();
    if (dataDir) await rm(dataDir, { recursive: true, force: true });
  });

  it('creates, lists, changes and deletes a template, and refuses a duplicate with 409', async () => {
    const before = (await local.listBrandTemplates()).length;
    const made = await local.createBrandTemplate(template({ id: 'tpl-local-one', starterKey: '', kind: 'Custom' }));
    assert.equal(made.name, 'Fresh Green');
    await assert.rejects(local.createBrandTemplate(template({ id: 'tpl-local-one' })), (error) => error.status === 409);
    assert.equal((await local.listBrandTemplates()).length, before + 1);
    assert.equal((await local.updateBrandTemplate('tpl-local-one', { status: 'Hidden' })).status, 'Hidden');
    await local.deleteBrandTemplate('tpl-local-one');
    assert.equal((await local.listBrandTemplates()).length, before);
  });

  it('stores a template\'s picture under its own name, reads its bytes back, and removes it', async () => {
    const bytes = WEBP('local-template');
    const name = templatePictureName('tpl-local-one', bytes, 'image/webp');
    const { url } = await local.uploadClientAsset(new Blob([bytes], { type: 'image/webp' }), name);
    assert.equal(url, `/assets/images/clients/${name}`);
    const blob = await local.readPictureBytes(url);
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
    assert.equal(await local.removeClientAsset(url), true);
    await assert.rejects(local.readPictureBytes(url), (error) => error.status === 404);
  });

  it('the apply path writes a client\'s look, with the version it read', async () => {
    const [client] = await local.listClients();
    const saved = await local.applyClientLook(client.id, (latest) => ({ theme: { ...(latest.theme ?? {}), source: { templateId: 'tpl-x', name: 'X', industry: 'Consumer', appliedAt: '2026-12-10' } }, themeVersion: (latest.themeVersion ?? 0) + 1 }));
    assert.equal(saved.theme.source.templateId, 'tpl-x');
    assert.equal(saved.themeVersion, (client.themeVersion ?? 0) + 1);
  });
});
