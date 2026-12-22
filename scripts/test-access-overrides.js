// Prompt 65: access management on Setup. The site owner overrides cells of the role matrix within safe limits; the code's MATRIX stays the reviewed
// default. Run: node --test scripts/test-access-overrides.js (part of `npm test`).
//
// Part 1: the rules (lib/access/access-overrides.js): no overrides is the defaults exactly; what a stored value may not do (an unknown action or role,
// a locked row, the Super admin column, a cell not allowed for that action, a dependency broken), and a hand-edited value cannot lift a limit; the
// round trip of diffOverrides and toStored; a property test over many random values. The page's one effective matrix (can.js setMatrixOverrides).
// Part 2: the write guard: the new column is nobody's on the admin page; an Admin with roles given cannot give Super admin or Admin, nor their
// own roles. Part 3: the save on Setup (lib/setup/access-grid.js): the stored rev's conflict, one audit line per save and per reset, a site
// whose lists are older. Part 4: the Setup card's rules and its Preview, held to what the admin page shows. Part 5: the owner's intended Admin
// set-up, as a fixture only (never a default).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { ACTIONS, EXTRAS, FIELD_WRITES, LEGACY_ACTIONS, LEGACY_ADMIN, MATRIX, ROLES } from '../migration/src/lib/access/access-matrix.js';
import {
  ALLOWED_CELLS, DEPENDS, EDITABLE_ROLES, LOCKED_ACTIONS, OVERRIDE_VERSION, applyOverrides, cellAllowed, diffOverrides, resetToDefaults, toStored,
} from '../migration/src/lib/access/access-overrides.js';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { can, canView, changedRoles, currentMatrix, setMatrixOverrides } from '../migration/src/lib/access/can.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { tabsFor, contentModes } from '../migration/src/lib/access/scope.js';
import { identityOf } from '../migration/src/lib/access/identity-words.js';
import { tabsShown } from '../migration/src/lib/admin/tabs.js';
import { workspaceTabsFor } from '../migration/src/lib/admin/workspace.js';
import {
  CELL_WORDS, GROUPS, IGNORED_WHY, LOCKED_WHY, changeSentence, dependencyProblem, gridRows, ignoredLines, previewRole, readAccessGrid, resetAccessGrid,
  saveAccessGrid, accessGridState,
} from '../migration/src/lib/setup/access-grid.js';
import { AREAS, areaStatuses, nextSteps } from '../migration/src/lib/setup/overview.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-16T12:00:00Z');
const grant = (role, scopeType = 'global', more = {}) => ({
  id: `x|${role}|${scopeType}|${more.clientId ?? ''}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null,
  periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...more,
});
const accessOf = (...grants) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants,
});
const OWNER = { ...accessOf(), owner: true };
const SUPER = accessOf(grant('Super admin'));
const ADMIN = accessOf(grant('Admin'));
const PRODUCER = accessOf(grant('Producer', 'client', { clientId: 'acme' }));
const DESIGNER = accessOf(grant('Designer', 'client', { clientId: 'acme' }));
const LEADER = accessOf(grant('Leadership', 'period', { periodFrom: '2026-01-01', periodTo: '2027-12-31' }));
const EVERY = { OWNER, SUPER, ADMIN, PRODUCER, DESIGNER, LEADER };
const stored = (cells, more = {}) => ({ v: 1, rev: 3, cells, by: 'owner@deloitte.com', at: '2026-12-16T10:00:00Z', ...more });

/** The owner's intended Admin set-up (Prompt 65, Part 5): a fixture of the tests, never a default. */
const OWNERS_ADMIN = Object.freeze({
  'events.run': { Admin: 'view' }, 'content.edit': { Admin: 'view' }, 'guests.manage': { Admin: 'view' }, 'qr.manage': { Admin: 'view' },
  'results.view': { Admin: 'yes' }, 'results.export': { Admin: 'no' }, 'results.live': { Admin: 'no' }, 'results.names': { Admin: 'no' },
  'users.view': { Admin: 'yes' }, 'users.manage': { Admin: 'yes' },
});

after(() => setMatrixOverrides(null));

describe('Part 1: the rules', () => {
  it('no overrides is the defaults exactly: null, undefined, empty text, an empty object, empty cells', () => {
    for (const value of [null, undefined, '', '{}', {}, stored({}), JSON.stringify(stored({}))]) {
      const result = applyOverrides(MATRIX, value);
      assert.deepEqual(result.matrix, JSON.parse(JSON.stringify(MATRIX)), JSON.stringify(value));
      assert.deepEqual(result.ignored, [], JSON.stringify(value));
    }
    assert.equal(OVERRIDE_VERSION, 1);
  });
  it('the defaults themselves keep to every limit: each cell allowed, each dependency met, the locked rows Super admin only', () => {
    for (const action of Object.keys(MATRIX)) {
      for (const role of EDITABLE_ROLES) {
        assert.ok(cellAllowed(action, role, MATRIX[action][role]), `${action} ${role} ${MATRIX[action][role]}`);
        assert.equal(dependencyProblem(MATRIX, action, role, MATRIX[action][role]), null, `${action} ${role}`);
      }
    }
    for (const action of LOCKED_ACTIONS) for (const role of EDITABLE_ROLES) assert.equal(MATRIX[action][role], 'no', `${action} ${role}`);
  });
  it('the editable roles, the locked rows and the allowed cells, as Phase 0 derived them', () => {
    assert.deepEqual(EDITABLE_ROLES, ['Admin', 'Producer', 'Designer', 'Leadership']);
    assert.deepEqual(LOCKED_ACTIONS, ['roles.global', 'audit.view', 'settings.manage', 'results.delete', 'access.configure']);
    const viewable = Object.keys(ALLOWED_CELLS).filter((action) => ALLOWED_CELLS[action].includes('view'));
    assert.deepEqual(viewable, ['users.view', 'events.run', 'guests.manage', 'qr.manage', 'content.edit', 'brand.edit']);
    assert.deepEqual(Object.keys(ALLOWED_CELLS).filter((action) => ALLOWED_CELLS[action].includes('option')), Object.keys(EXTRAS).reverse());
    assert.ok(cellAllowed('content.edit', 'Designer', 'option') && !cellAllowed('content.edit', 'Producer', 'option'), 'Option only for the extra\'s own role');
    assert.ok(cellAllowed('users.manage', 'Admin', 'option') && !cellAllowed('users.manage', 'Leadership', 'option'));
    assert.ok(!cellAllowed('results.view', 'Admin', 'view') && !cellAllowed('results.view', 'Admin', 'maybe'));
    assert.deepEqual(DEPENDS, {
      'users.manage': ['users.view'], 'team.assign': ['clients.manage'], 'templates.use': ['brand.edit', 'content.edit'],
      'results.export': ['results.view'], 'results.live': ['results.view'], 'results.names': ['results.view'],
    });
    assert.deepEqual(Object.keys(ALLOWED_CELLS), Object.keys(ACTIONS));
  });
  it('a valid cell applies; unknown actions and roles, the Super admin column, locked rows and cells not allowed are ignored, with why', () => {
    const result = applyOverrides(MATRIX, stored({
      'results.view': { Designer: 'yes', Wizard: 'yes', 'Super admin': 'no' }, 'make.coffee': { Admin: 'yes' }, 'roles.global': { Admin: 'yes' },
      'results.export': { Admin: 'view' }, 'content.edit': { Producer: 'option' },
    }));
    assert.equal(result.matrix['results.view'].Designer, 'yes');
    assert.equal(result.matrix['results.view']['Super admin'], 'yes', 'the Super admin column is fixed');
    assert.equal(result.matrix['roles.global'].Admin, 'no');
    assert.equal(result.matrix['results.export'].Admin, 'no');
    assert.equal(result.matrix['content.edit'].Producer, 'yes', 'an invalid cell falls back to its default');
    assert.deepEqual(result.ignored.map(({ action, role, why }) => `${action}|${role}|${why}`).sort(), [
      'content.edit|Producer|not-allowed', 'make.coffee|Admin|unknown', 'results.export|Admin|not-allowed', 'results.view|Super admin|super-admin',
      'results.view|Wizard|unknown', 'roles.global|Admin|locked',
    ]);
    assert.equal(result.rev, 3);
  });
  it('a dependency broken by a stored value is ignored, both ways, and the defaults come back', () => {
    const lifted = applyOverrides(MATRIX, stored({ 'results.export': { Admin: 'yes' } }));
    assert.equal(lifted.matrix['results.export'].Admin, 'no', 'export without seeing results');
    assert.deepEqual(lifted.ignored, [{ action: 'results.export', role: 'Admin', why: 'depends' }]);
    const lowered = applyOverrides(MATRIX, stored({ 'results.view': { Producer: 'no' } }));
    assert.equal(lowered.matrix['results.view'].Producer, 'yes', 'a Producer still exports, so still sees results');
    assert.deepEqual(lowered.ignored, [{ action: 'results.view', role: 'Producer', why: 'depends' }]);
    const together = applyOverrides(MATRIX, stored({ 'results.view': { Producer: 'no' }, 'results.export': { Producer: 'no' }, 'results.live': { Producer: 'no' }, 'results.names': { Producer: 'no' } }));
    assert.deepEqual(together.ignored, [], 'all four off together is fine');
    assert.equal(together.matrix['results.view'].Producer, 'no');
  });
  it('a value that cannot be read, or of another version, is ignored whole and never fails open', () => {
    for (const [value, why] of [['{not json', 'unreadable'], ['[1,2]', 'unreadable'], [JSON.stringify({ v: 2, rev: 1, cells: { 'results.view': { Admin: 'yes' } } }), 'version'], [stored(5), 'unreadable']]) {
      const result = applyOverrides(MATRIX, value);
      assert.deepEqual(result.matrix, JSON.parse(JSON.stringify(MATRIX)), String(value));
      assert.equal(result.ignored[0]?.why, why, String(value));
    }
  });
  it('a hand-edited value cannot lift a limit or raise the Super admin column, whatever it holds', () => {
    const result = applyOverrides(MATRIX, JSON.stringify(stored(Object.fromEntries(Object.keys(MATRIX).map((action) => [action, Object.fromEntries(ROLES.map((role) => [role, 'yes']))])))));
    for (const action of LOCKED_ACTIONS) for (const role of EDITABLE_ROLES) assert.equal(result.matrix[action][role], 'no', `${action} ${role}`);
    for (const action of Object.keys(MATRIX)) assert.equal(result.matrix[action]['Super admin'], MATRIX[action]['Super admin']);
  });
  it('diffOverrides and toStored: only the differing cells, in the matrix\'s order; a round trip gives the same matrix; reset is empty', () => {
    const grid = JSON.parse(JSON.stringify(MATRIX));
    grid['results.view'].Designer = 'yes';
    grid['events.run'].Admin = 'view';
    assert.deepEqual(diffOverrides(MATRIX, grid), [
      { action: 'events.run', role: 'Admin', from: 'no', to: 'view' }, { action: 'results.view', role: 'Designer', from: 'no', to: 'yes' },
    ]);
    const written = toStored(MATRIX, grid, { by: 'owner@deloitte.com', at: NOW.toISOString(), rev: 4 });
    assert.deepEqual(written, { v: 1, rev: 4, cells: { 'events.run': { Admin: 'view' }, 'results.view': { Designer: 'yes' } }, by: 'owner@deloitte.com', at: NOW.toISOString() });
    assert.deepEqual(applyOverrides(MATRIX, JSON.stringify(written)).matrix, grid);
    assert.deepEqual(resetToDefaults(), {});
    assert.deepEqual(diffOverrides(MATRIX, MATRIX), []);
  });
  it('a property: for 500 random stored values, no editable role ever holds a locked action, and every cell is one the grid allows with its dependencies met', () => {
    let seed = 65;
    const random = () => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed / 2_147_483_648; };
    const pick = (list) => list[Math.floor(random() * list.length)];
    const actions = [...Object.keys(MATRIX), 'make.coffee'];
    const roles = [...ROLES, LEGACY_ADMIN, 'Wizard'];
    for (let round = 0; round < 500; round += 1) {
      const cells = {};
      for (let count = Math.floor(random() * 30); count > 0; count -= 1) (cells[pick(actions)] ??= {})[pick(roles)] = pick(['yes', 'view', 'option', 'no', 'maybe', 1]);
      const { matrix } = applyOverrides(MATRIX, stored(cells));
      for (const action of Object.keys(MATRIX)) {
        assert.equal(matrix[action]['Super admin'], MATRIX[action]['Super admin']);
        for (const role of EDITABLE_ROLES) {
          if (LOCKED_ACTIONS.includes(action)) assert.equal(matrix[action][role], 'no');
          assert.ok(cellAllowed(action, role, matrix[action][role]), `${round}: ${action} ${role} ${matrix[action][role]}`);
          assert.equal(dependencyProblem(matrix, action, role, matrix[action][role]), null, `${round}: ${action} ${role}`);
        }
      }
      assert.deepEqual(Object.keys(matrix), Object.keys(MATRIX), 'no action is added');
    }
  });
  it('the page\'s one matrix: MATRIX until overrides are set; can() and canView() follow it; empty overrides answer exactly as the defaults', () => {
    setMatrixOverrides(null);
    assert.equal(currentMatrix(), MATRIX);
    const answers = () => Object.values(EVERY).flatMap((access) => Object.keys(MATRIX).flatMap((action) => [can(access, action, { clientId: 'acme' }, { now: NOW }), canView(access, action, {}, { now: NOW })]));
    const before = answers();
    setMatrixOverrides(stored({}));
    assert.deepEqual(answers(), before, 'empty overrides: every answer identical');
    assert.deepEqual(changedRoles(), []);
    const result = setMatrixOverrides(JSON.stringify(stored({ 'results.view': { Designer: 'yes' } })));
    assert.equal(result.rev, 3);
    assert.equal(can(DESIGNER, 'results.view', { clientId: 'acme' }, { now: NOW }), true);
    assert.deepEqual(changedRoles(), ['Designer']);
    assert.equal(can(PRODUCER, 'results.view', { clientId: 'acme' }, { now: NOW }), true, 'nobody else changes');
    setMatrixOverrides(null);
    assert.equal(can(DESIGNER, 'results.view', { clientId: 'acme' }, { now: NOW }), false);
  });
  it('the site owner is a Super admin whatever the grid says, and the legacy admin keeps the Phase 20 page', () => {
    setMatrixOverrides(stored(Object.fromEntries(Object.keys(MATRIX).map((action) => [action, Object.fromEntries(EDITABLE_ROLES.map((role) => [role, 'no']))]))));
    try {
      assert.equal(can(OWNER, 'settings.manage', {}, { now: NOW }), true);
      assert.equal(can(OWNER, 'users.manage', {}, { now: NOW }), true);
      const legacy = { person: null, owner: false, legacy: true, user: null, assignments: [] };
      for (const action of LEGACY_ACTIONS) assert.equal(can(legacy, action, {}, { now: NOW }), true, action);
    } finally {
      setMatrixOverrides(null);
    }
  });
});

describe('Part 2: the write guard', () => {
  const guardOf = (access, titles = {}) => writeGuard(access, titles, { now: () => NOW });
  it('the new action: access.configure, the settings module, no role\'s in MATRIX; the column needs it', () => {
    assert.deepEqual(ACTIONS['access.configure'], { what: 'change the access grid', module: 'settings' });
    assert.deepEqual(MATRIX['access.configure'], { 'Super admin': 'no', Admin: 'no', Producer: 'no', Designer: 'no', Leadership: 'no' });
    assert.equal(FIELD_WRITES.appsettings.accessOverrides, 'access.configure');
  });
  it('the admin page refuses the column for every role, the site owner included, locally and on SharePoint; the live session still goes', () => {
    for (const [name, access] of Object.entries(EVERY)) {
      assert.throws(() => guardOf(access)('PATCH', '/appsettings/default', {}, { accessOverrides: '{}' }), AccessDenied, name);
      const sp = guardOf(access, { appsettings: 'PMSAppSettings' });
      assert.throws(() => sp('POST', "/web/lists/getbytitle('PMSAppSettings')/items(1)", { 'X-HTTP-Method': 'MERGE' }, { AccessOverrides: '{}' }), AccessDenied, name);
    }
    assert.doesNotThrow(() => guardOf(PRODUCER)('PATCH', '/appsettings/default', {}, { activeSessionId: 'acme-1', activeClientId: 'acme' }));
  });
  it('an overridden grid does not open the column either: no cell of access.configure can be set', () => {
    setMatrixOverrides(stored({ 'access.configure': { Admin: 'yes', Producer: 'yes' } }));
    try {
      assert.throws(() => guardOf(ADMIN)('PATCH', '/appsettings/default', {}, { accessOverrides: '{}' }), AccessDenied);
    } finally {
      setMatrixOverrides(null);
    }
  });
  it('only roles.global gives Super admin or Admin, or a role for all clients; nobody gives themself a role', () => {
    setMatrixOverrides(stored({ 'users.manage': { Admin: 'yes' } }));
    try {
      const guard = guardOf(ADMIN);
      const row = (role, scopeType, more = {}) => ({ id: `y@deloitte.com|${role}|${scopeType}|`, userKey: 'y@deloitte.com', role, scopeType, ...more });
      assert.throws(() => guard('POST', '/roleassignments', {}, row('Admin', 'global')), AccessDenied);
      assert.throws(() => guard('POST', '/roleassignments', {}, row('Super admin', 'global')), AccessDenied);
      assert.throws(() => guard('POST', '/roleassignments', {}, row('Leadership', 'period', { periodFrom: '2026-01-01', periodTo: '2026-12-31' })), AccessDenied);
      assert.doesNotThrow(() => guard('POST', '/roleassignments', {}, row('Producer', 'client', { clientId: 'acme' })));
      assert.throws(() => guard('POST', '/roleassignments', {}, { ...row('Producer', 'client', { clientId: 'acme' }), userKey: 'x@deloitte.com' }), AccessDenied, 'not your own');
      const sp = guardOf(ADMIN, { roleassignments: 'PMSRoleAssignments' });
      assert.throws(() => sp('POST', "/web/lists/getbytitle('PMSRoleAssignments')/items", {}, { AppId: 'y|Admin|global|', UserKey: 'y@deloitte.com', Role: 'Admin', ScopeType: 'global' }), AccessDenied);
      assert.doesNotThrow(() => guardOf(SUPER)('POST', '/roleassignments', {}, row('Admin', 'global')));
      assert.doesNotThrow(() => guardOf(OWNER)('POST', '/roleassignments', {}, { ...row('Super admin', 'global'), userKey: 'x@deloitte.com' }), 'the owner\'s own Super admin row');
    } finally {
      setMatrixOverrides(null);
    }
  });
  it('the guard leaves the end of a session to the list\'s rule: the guard does not tell an end from an edit, so an ended session\'s edit by an Admin still goes through', () => {
    // (Prompt 65: Today's End session is shown by events.run alone; the guard cannot tell an end from an edit of an ended session, which carried its
    // EndedAt on SharePoint until Prompt 66 sent only what changed, so it does not try. The honest limit, in docs/DECISIONS.md.)
    const guard = guardOf(ADMIN);
    assert.doesNotThrow(() => guard('PATCH', '/sessions/acme-1', {}, { title: 'Day two', status: 'completed', endedAt: NOW.toISOString() }));
    assert.doesNotThrow(() => guard('POST', '/sessions', {}, { id: 'acme-2', clientId: 'acme', status: 'not-started', endedAt: null }), 'a planned session is made with no end');
  });
});

describe('Part 3: the save on Setup', () => {
  const realFetch = globalThis.fetch;
  after(() => { globalThis.fetch = realFetch; });
  let pages = 0;
  async function site(version = null) {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?grid=${pages += 1}`);
    ds.configure({ sharePoint: fake.settings });
    await ds.updateAppSettings({ activeSessionId: '' });
    if (version !== null) fake.lists.get('appsettings')[0].SchemaVersion = version;
    return { fake, ds };
  }
  const audit = (fake) => [...(fake.lists.get('auditlog') ?? [])];

  it('a site with no overrides reads as the defaults, rev 0', async () => {
    const { ds } = await site();
    const read = await readAccessGrid(ds);
    assert.equal(read.missing, false);
    assert.equal(read.rev, 0);
    assert.deepEqual(read.matrix, JSON.parse(JSON.stringify(MATRIX)));
    assert.deepEqual(read.ignored, []);
    assert.equal(accessGridState(read), 'ready');
  });
  it('a save writes only the differences, raises the rev and writes one audit line with who, when and what; Setup has no guard to ask', async () => {
    const { fake, ds } = await site();
    const grid = JSON.parse(JSON.stringify(MATRIX));
    grid['results.view'].Designer = 'yes';
    const saved = await saveAccessGrid(ds, SUPER, grid, { expectedRev: 0, now: NOW });
    assert.equal(saved.stored.rev, 1);
    assert.deepEqual(saved.stored.cells, { 'results.view': { Designer: 'yes' } });
    const read = await readAccessGrid(ds);
    assert.equal(read.rev, 1);
    assert.equal(read.by, 'x@deloitte.com');
    assert.equal(read.matrix['results.view'].Designer, 'yes');
    const lines = audit(fake);
    assert.equal(lines.length, 1, 'one line a save');
    assert.equal(lines[0].Action, 'access-grid');
    assert.equal(lines[0].Actor, 'x@deloitte.com');
    assert.match(lines[0].Detail, /^Access grid changed: 1 cell\. Designer results\.view no to yes$/);
  });
  it('a stale rev is a conflict: nothing is written, nothing is audited', async () => {
    const { fake, ds } = await site();
    const grid = JSON.parse(JSON.stringify(MATRIX));
    grid['events.run'].Admin = 'view';
    await saveAccessGrid(ds, SUPER, grid, { expectedRev: 0, now: NOW });
    grid['events.run'].Admin = 'no';
    await assert.rejects(saveAccessGrid(ds, SUPER, grid, { expectedRev: 0, now: NOW }), (error) => error.status === 409 && error.message === 'Someone else changed this; reload.');
    assert.equal((await readAccessGrid(ds)).matrix['events.run'].Admin, 'view');
    assert.equal(audit(fake).length, 1);
  });
  it('a long diff is cut to the audit column, never failing the save', async () => {
    const { fake, ds } = await site();
    const grid = JSON.parse(JSON.stringify(MATRIX));
    for (const action of ['events.run', 'guests.manage', 'qr.manage', 'content.edit']) for (const role of ['Admin', 'Designer', 'Leadership']) grid[action][role] = 'view';
    await saveAccessGrid(ds, SUPER, grid, { expectedRev: 0, now: NOW });
    assert.equal(audit(fake)[0].Detail.length, 255);
    assert.match(audit(fake)[0].Detail, /^Access grid changed: 12 cells\./);
  });
  it('Reset to defaults: every cell back, the rev still rises, one audit line', async () => {
    const { fake, ds } = await site();
    const grid = JSON.parse(JSON.stringify(MATRIX));
    grid['results.view'].Designer = 'yes';
    grid['events.run'].Admin = 'view';
    await saveAccessGrid(ds, SUPER, grid, { expectedRev: 0, now: NOW });
    const reset = await resetAccessGrid(ds, SUPER, { expectedRev: 1, now: NOW });
    assert.deepEqual(reset.stored.cells, {});
    const read = await readAccessGrid(ds);
    assert.equal(read.rev, 2);
    assert.deepEqual(read.matrix, JSON.parse(JSON.stringify(MATRIX)));
    assert.equal(audit(fake).length, 2);
    assert.match(audit(fake)[1].Detail, /^Access grid reset to the defaults: 2 cells\./);
  });
  it('a site whose lists are older (version 11) says Apply the lists first, and is not read as the defaults', async () => {
    const { ds } = await site(11);
    const read = await readAccessGrid(ds);
    assert.equal(read.missing, true);
    assert.equal(accessGridState(read), 'missing');
  });
  it('a stored value with something ignored needs attention, and "Remove these" saves the cleaned value', async () => {
    const { fake, ds } = await site();
    fake.lists.get('appsettings')[0].AccessOverrides = JSON.stringify(stored({ 'results.export': { Admin: 'yes' }, 'results.view': { Designer: 'yes' } }, { rev: 1 }));
    const read = await readAccessGrid(ds);
    assert.equal(accessGridState(read), 'ignored');
    assert.deepEqual(ignoredLines(read.ignored), ['Admin · export results: needs another cell that is off, using the default']);
    await saveAccessGrid(ds, SUPER, read.matrix, { expectedRev: 1, now: NOW });
    const clean = await readAccessGrid(ds);
    assert.deepEqual(clean.ignored, []);
    assert.equal(clean.matrix['results.view'].Designer, 'yes', 'the good cell stays');
  });
});

describe('Part 4: the Setup card\'s rules', () => {
  it('Access management is the first area of the Manage group, at access-heading', () => {
    const manage = AREAS.filter((area) => area.group === 'manage');
    assert.deepEqual(manage[0], { id: 'access', title: 'Access management', group: 'manage', target: 'access-heading' });
  });
  it('its state: Ready, Needs attention for an ignored value or a missing column, Not checked before it is read; Optional for anyone who does not own the site, as every Manage card', () => {
    const base = { local: false, blocked: false, version: 'ok', check: null, admins: 1, sizes: null, selfTest: null };
    assert.equal(areaStatuses({ ...base, access: 'ready' }).access.word, 'Ready');
    assert.equal(areaStatuses({ ...base, access: 'ignored' }).access.word, 'Needs attention');
    assert.equal(areaStatuses({ ...base, access: 'missing' }).access.word, 'Needs attention');
    assert.equal(areaStatuses(base).access.word, 'Not checked');
    assert.equal(areaStatuses({ ...base, manage: { allowed: false, read: false } }).access.word, 'Optional');
    assert.deepEqual(nextSteps({ ...base, check: { lists: 1, problems: 0, listsWithProblems: 0 }, access: 'ignored' }), [{ text: 'Access management ignored part of what is stored: look at it.', target: 'access-heading' }]);
    assert.deepEqual(nextSteps({ ...base, check: { lists: 1, problems: 0, listsWithProblems: 0 }, access: 'ready' }), []);
  });
  it('the grid: grouped by module in ACTIONS\' order, a select per editable cell named for screen readers, the Super admin column and the locked rows fixed', () => {
    const groups = gridRows(MATRIX, MATRIX);
    assert.deepEqual(groups.map((group) => group.title), ['People', 'Clients', 'Run the day', 'Content', 'Results', 'Settings']);
    assert.deepEqual(groups.flatMap((group) => group.rows.map((row) => row.action)), Object.keys(ACTIONS));
    const run = groups[2].rows.find((row) => row.action === 'events.run');
    assert.equal(run.what, 'Start or end a session');
    assert.deepEqual(run.cells.map((cell) => [cell.role, cell.locked, cell.label]), [
      ['Super admin', true, 'Super admin, start or end a session'], ['Admin', false, 'Admin, start or end a session'], ['Producer', false, 'Producer, start or end a session'],
      ['Designer', false, 'Designer, start or end a session'], ['Leadership', false, 'Leadership, start or end a session'],
    ]);
    assert.deepEqual(run.cells[1].options.map((option) => option.label), ['Yes', 'View', 'No']);
    const locked = groups[0].rows.find((row) => row.action === 'roles.global');
    assert.ok(locked.cells.every((cell) => cell.locked) && locked.why === LOCKED_WHY['roles.global']);
    for (const action of LOCKED_ACTIONS) assert.ok(LOCKED_WHY[action]?.length > 10, action);
    assert.deepEqual(CELL_WORDS, { yes: 'Yes', view: 'View', option: 'Option', no: 'No' });
    assert.deepEqual(GROUPS.users, 'People');
    for (const why of ['unknown', 'locked', 'not-allowed', 'super-admin', 'depends', 'unreadable', 'version']) assert.ok(IGNORED_WHY[why], why);
    const edit = groups[3].rows.find((row) => row.action === 'content.edit');
    assert.match(edit.note, /Yes includes deleting activities, questions and options/);
  });
  it('a changed cell shows "Changed" and its default in words; the header counts them', () => {
    const draft = JSON.parse(JSON.stringify(MATRIX));
    draft['events.run'].Admin = 'view';
    const cell = gridRows(MATRIX, draft)[2].rows.find((row) => row.action === 'events.run').cells[1];
    assert.deepEqual([cell.value, cell.changed, cell.defaultWords], ['view', true, 'Default: No']);
  });
  it('a dependency refusal is said in words, both ways', () => {
    assert.equal(dependencyProblem(MATRIX, 'results.export', 'Admin', 'yes'), 'Needs "See results" first.');
    assert.equal(dependencyProblem(MATRIX, 'results.view', 'Producer', 'no'), 'First turn off: Export results, Open the Live display, See guests\' names.');
    assert.equal(dependencyProblem(MATRIX, 'templates.use', 'Leadership', 'yes'), 'Needs "Edit the brand" or "Edit activities and questions" first.');
    assert.equal(dependencyProblem(MATRIX, 'results.view', 'Admin', 'yes'), null);
  });
  it('the review: each change in a sentence', () => {
    assert.equal(changeSentence({ action: 'results.view', role: 'Admin', from: 'no', to: 'yes' }), 'Admin may now see results (was: no)');
    assert.equal(changeSentence({ action: 'events.run', role: 'Admin', from: 'no', to: 'view' }), 'Admin may now look at, not change: start or end a session (was: no)');
    assert.equal(changeSentence({ action: 'results.export', role: 'Producer', from: 'yes', to: 'no' }), 'Producer may no longer export results (was: yes)');
  });
  it('Preview as a role is what the admin page shows for the same grid: its tabs (through the stored value and can()) and its ticks', () => {
    const draft = JSON.parse(JSON.stringify(MATRIX));
    for (const [action, cells] of Object.entries(OWNERS_ADMIN)) Object.assign(draft[action], cells);
    for (const role of EDITABLE_ROLES) {
      const preview = previewRole(draft, role);
      setMatrixOverrides(toStored(MATRIX, draft, { by: '', at: '', rev: 1 }));
      try {
        const access = role === 'Leadership' ? LEADER : accessOf(grant(role));
        assert.deepEqual(preview.tabs, tabsShown(access).map((tab) => tab.title), role);
        assert.deepEqual(preview.canDo, identityOf(access, { now: NOW }).canDo, role);
      } finally {
        setMatrixOverrides(null);
      }
      assert.equal(currentMatrix(), MATRIX, 'the preview leaves the page\'s matrix as it was');
    }
    assert.deepEqual(previewRole(MATRIX, 'Admin').tabs, ['Clients', 'Templates', 'People'], 'the defaults: an Admin has Clients, Templates and People');
  });
});

describe('Part 5: the owner\'s Admin set-up, a fixture of the tests (not a default)', () => {
  const ownersAdmin = () => setMatrixOverrides(stored(OWNERS_ADMIN));
  it('is a grid the rules accept whole', () => {
    assert.deepEqual(applyOverrides(MATRIX, stored(OWNERS_ADMIN)).ignored, []);
  });
  it('tabs: Today, Clients, Results, Templates, People; the client\'s Activities and Guests & QR to look at', () => {
    ownersAdmin();
    try {
      assert.deepEqual(tabsShown(ADMIN).map((tab) => tab.id), ['today', 'clients', 'results', 'templates', 'users']);
      assert.deepEqual(tabsFor(ADMIN, [{ id: 'guests' }, { id: 'content' }]).map((tab) => tab.id), ['guests', 'content']);
      // (Prompt 76, the owner, 22 Dec 2026: an Admin the grid lets view results gets the client's Session results too: they see those sessions on Results.)
      assert.deepEqual(workspaceTabsFor(ADMIN, 'acme'), ['team', 'activities', 'brand', 'guests', 'results']);
      assert.deepEqual(contentModes(ADMIN, 'acme'), { activities: 'view', brand: 'edit' });
      for (const action of ['events.run', 'content.edit', 'guests.manage', 'qr.manage']) {
        assert.equal(can(ADMIN, action, { clientId: 'acme' }, { now: NOW }), false, action);
        assert.equal(canView(ADMIN, action, { clientId: 'acme' }, { now: NOW }), true, action);
      }
      for (const action of ['results.export', 'results.live', 'results.names', 'results.delete']) assert.equal(canView(ADMIN, action, {}, { now: NOW }), false, action);
      assert.equal(can(ADMIN, 'users.manage', {}, { now: NOW }), true);
    } finally {
      setMatrixOverrides(null);
    }
  });
  it('"What you can do" says the view-only cells as such', () => {
    ownersAdmin();
    try {
      assert.deepEqual(identityOf(ADMIN, { now: NOW }).canDo, ['See today\'s sessions (view only)', 'Create or edit clients and sessions', 'See activities (view only)', 'See results']);
    } finally {
      setMatrixOverrides(null);
    }
    assert.deepEqual(identityOf(ADMIN, { now: NOW }).canDo, ['Create or edit clients and sessions', 'Edit the brand', 'See the list of people', 'Pick the team of a client or session'], 'the defaults, as before');
  });
  // (End session is not among them: the guard does not tell an end from an edit of an ended one (on SharePoint every change sent the whole item
  // until Prompt 66); Today's End button is shown by events.run alone. The honest limit in docs/DECISIONS.md.)
  it('the data layer refuses every write the screens hide', () => {
    ownersAdmin();
    try {
      const guard = writeGuard(ADMIN, {}, { now: () => NOW });
      const refused = [
        ['PATCH', '/appsettings/default', { activeSessionId: 'acme-1', activeClientId: 'acme' }], // (Go live)
        ['PATCH', '/sections/s1', { clientId: 'acme', title: 'x' }], ['DELETE', '/sections/s1', undefined],
        ['PATCH', '/questions/q1', { sectionId: 's1', prompt: 'x' }], ['DELETE', '/questions/q1', undefined],
        ['PATCH', '/options/o1', { questionId: 'q1', label: 'x' }], ['DELETE', '/options/o1', undefined],
        ['POST', '/qrtokens', { id: 't1', sessionId: 'acme-1', clientId: 'acme' }], ['PATCH', '/qrtokens/t1', { used: true }],
        ['POST', '/visitorroster', { id: 'v1', sessionId: 'acme-1' }], ['PATCH', '/visitorroster/v1', { enabled: false }],
        ['DELETE', '/participantresponses/r1', undefined], ['DELETE', '/sessions/acme-1', undefined], ['DELETE', '/sessionsummary/acme-1', undefined],
      ];
      for (const [method, path, body] of refused) assert.throws(() => guard(method, path, {}, body), AccessDenied, `${method} ${path}`);
      assert.doesNotThrow(() => guard('POST', '/sections', {}, { id: 's2', clientId: 'acme', title: 'Planned' }), 'planning a session still writes its own copy (Prompt 52)');
    } finally {
      setMatrixOverrides(null);
    }
  });
});
