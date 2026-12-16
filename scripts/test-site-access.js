// Prompt 27: the PMS groups, Setup's Apply and the drift report. Run: node --test scripts/test-site-access.js (part of `npm test`).
//
// Parts 1 to 3 only. The SharePoint answers come from scripts/sharepoint-fake.js with `sitePermissions` on, which is an APPROXIMATION of the calls as the
// brief describes them: every one of them is ASSUMED until tried on the real site (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { siteApi } from '../migration/src/lib/setup/provision.js';
import {
  GROUP_MATRIX, PMS_GROUPS, SECRET_LISTS, SITE_ENTRY_LEVEL, applyPermissions, groupNames, prefixOf, matrixTable, permissionFindings, permissionPlan, readPermissionState, removeSiteGroups, removalPlan,
} from '../migration/src/lib/setup/list-permissions.js';
import { selfTestProbes, PROBE_SITE_ACCESS } from '../migration/src/lib/setup/setup-checks.js';
import { MANAGED_GROUPS, desiredGroups, driftOf, groupsOfRow, readDrift, siteGroupsAddress } from '../migration/src/lib/access/site-access.js';
import { SITE_ACCESS_ADD_USER, siteAccessNote } from '../migration/src/lib/access/access-words.js';

const NOW = new Date('2026-11-02T12:00:00Z');
const FOLDER = '/sites/test/Shared Documents/PMS';
const user = (id, status = 'Active', more = {}) => ({ id, email: id, fullName: id, status, ...more });
const role = (userKey, name, more = {}) => ({ id: `${userKey}|${name}`, userKey, role: name, scopeType: name === 'Leadership' ? 'client' : 'global', clientId: name === 'Leadership' ? 'c' : null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', ...more });

let pages = 0;
async function site(sitePermissions = {}) {
  const fake = createSharePointFake({ sitePermissions, user: { Id: 42, Title: 'Owner', IsSiteAdmin: false } });
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?siteaccess=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  return { fake, ds, api: siteApi(ds), titles: ds.sharePointListTitles(), read: fake.permissions };
}
const stateOf = ({ api, titles }) => readPermissionState(api.read, titles, FOLDER);
const paths = (fake) => fake.writes().map((entry) => entry.path.replace(/^.*\/_api/, ''));
const targetOf = (s, title) => s.read.scope(title);

describe('desiredGroups: what the app wants of a person', () => {
  const wanted = (u, ...roles) => desiredGroups(u, roles, NOW);
  const me = user('a@x.com');
  it('Super admin and Admin: staff and access managers', () => {
    assert.deepEqual(wanted(me, role(me.id, 'Super admin')), ['staff', 'managers']);
    assert.deepEqual(wanted(me, role(me.id, 'Admin')), ['staff', 'managers']);
  });
  it('Producer or Designer: staff', () => {
    assert.deepEqual(wanted(me, role(me.id, 'Producer')), ['staff']);
    assert.deepEqual(wanted(me, role(me.id, 'Designer')), ['staff']);
  });
  it('Leadership: leadership', () => assert.deepEqual(wanted(me, role(me.id, 'Leadership')), ['leadership']));
  it('turned off, expired or no role: none', () => {
    assert.deepEqual(wanted(user(me.id, 'Disabled'), role(me.id, 'Admin')), []);
    assert.deepEqual(wanted(me, role(me.id, 'Admin', { validUntil: '2026-01-01' })), []);
    assert.deepEqual(wanted(me), []);
  });
  it('mixed roles are the union', () => {
    assert.deepEqual(wanted(me, role(me.id, 'Leadership'), role(me.id, 'Producer')), ['staff', 'leadership']);
  });
  it('another person\'s row does not count', () => assert.deepEqual(wanted(me, role('b@x.com', 'Admin')), []));
});

describe('the list matrix', () => {
  it('covers the eighteen lists (sixteen until Prompt 54, seventeen until Prompt 69), the picture library and the pages', async () => {
    const { LISTS } = await import('../migration/src/lib/schema/pms-schema.js');
    assert.equal(Object.keys(GROUP_MATRIX).length, 20);
    assert.ok(GROUP_MATRIX.pages && GROUP_MATRIX.logoLibrary);
    assert.deepEqual(Object.keys(LISTS).filter((key) => !GROUP_MATRIX[key]), [], 'no list of the schema is left out of the matrix');
  });
  it('the brand templates (Prompt 54): staff Contribute, and nobody else: the participant page and Leadership never read them', () => {
    assert.deepEqual(GROUP_MATRIX.brandtemplates, { staff: 'contribute' });
  });
  it('the mail outbox (Prompt 69): the access managers add rows, and no other group has anything (the flow runs as an owner)', () => {
    assert.deepEqual(GROUP_MATRIX.mailoutbox, { managers: 'add-only' });
  });
  it('the six secret lists (five until Prompt 69) are closed to participants', () => {
    assert.deepEqual([...SECRET_LISTS].sort(), ['adminusers', 'auditlog', 'mailoutbox', 'roleassignments', 'sessionsummary', 'users']);
    for (const key of SECRET_LISTS) assert.equal(GROUP_MATRIX[key].participants, undefined, key);
  });
  it('the audit list: staff add only, everyone else nothing', () => {
    assert.deepEqual(GROUP_MATRIX.auditlog, { staff: 'add-only' });
  });
  it('the people lists: access managers Contribute, staff and leadership Read', () => {
    for (const key of ['users', 'roleassignments']) assert.deepEqual(GROUP_MATRIX[key], { staff: 'read', managers: 'contribute', leadership: 'read' });
  });
  it('leadership never reads the old admins list', () => assert.deepEqual(GROUP_MATRIX.adminusers, { staff: 'read' }));
  it('no list gives the super admins\' group anything: it only owns the managed groups', () => {
    for (const cells of Object.values(GROUP_MATRIX)) assert.equal(cells.superadmins, undefined);
  });
  it('prints as a table, one row each', () => {
    const table = matrixTable({ users: 'PMSUsers' });
    assert.equal(table.rows.length, 20); // (18 until Prompt 54: the brand templates; 19 until Prompt 69: the mail outbox)
    assert.deepEqual(table.rows.find((row) => row[0] === 'PMSUsers').slice(1), ['None', 'Read', 'Contribute', 'Read']);
  });
});

describe('the existing check under plain reads (Prompt 26)', () => {
  it('sees the levels when RoleDefinitionBindings is a plain array', () => {
    const contribute = { Name: 'Contribute', BasePermissions: { High: '432', Low: '1011030767' } };
    const read = { users: { unique: true, bindings: [{ Member: { Title: 'Site Members' }, RoleDefinitionBindings: [contribute] }] }, roleassignments: { unique: true, bindings: [] }, auditlog: { unique: true, bindings: [] } };
    assert.equal(permissionFindings(read, { users: 'PMSUsers', roleassignments: 'PMSRoleAssignments', auditlog: 'PMSAuditLog' })[0].ok, false);
  });
});

describe('the plan: Done, To do, Differs', () => {
  it('a fresh site is all To do, and reading it writes nothing', async () => {
    const s = await site();
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.ok(plan.steps.every((step) => step.state === 'To do'), JSON.stringify(plan.steps.filter((step) => step.state !== 'To do')));
    assert.deepEqual(s.fake.writes(), []);
  });
  // (The owner, 3 Nov 2026, option 1: PCOE's four access lists were set by hand. Apply adds the matrix's grants to such a list, removes nothing,
  // and changes no grant already there; it still leaves alone a list where a PMS group already holds another level.)
  it('a list with its own permissions that hold nothing for the PMS groups: Apply adds to them, with no break and nothing removed', async () => {
    const s = await site({ handmade: ['PMSUsers'] });
    const plan = permissionPlan(await stateOf(s), s.titles);
    const step = plan.steps.find((each) => each.id === 'list:users');
    assert.equal(step.state, 'To do');
    assert.match(step.words, /adds to its own permissions/);
    const before = targetOf(s, s.titles.users).holders;
    const result = await applyPermissions(s.api, plan, { titles: s.titles, folder: FOLDER });
    assert.equal(result.ok, true, result.words);
    const mine = paths(s.fake).filter((path) => path.includes(`'${s.titles.users}'`));
    assert.ok(!mine.some((path) => /breakroleinheritance|removeroleassignment|resetroleinheritance/.test(path)), mine.join(' '));
    const after = targetOf(s, s.titles.users);
    for (const holder of before) assert.ok(after.holders.includes(holder), holder);
    assert.deepEqual(after.levels['PMS staff'], ['Read']);
    assert.deepEqual(after.levels['PMS access managers'], ['Contribute']);
    assert.ok(result.undo.some((line) => /PMSUsers.*removeroleassignment/.test(line)), 'its undo takes the grants back, not the hand-set permissions');
    assert.ok(!result.undo.some((line) => /PMSUsers.*resetroleinheritance/.test(line)));
    assert.equal(permissionPlan(await stateOf(s), s.titles).steps.find((each) => each.id === 'list:users').state, 'Done');
  });
  it('a list where a PMS group already holds another level Differs and is left alone', async () => {
    const s = await site();
    await applyPermissions(s.api, permissionPlan(await stateOf(s), s.titles), { titles: s.titles, folder: FOLDER });
    const where = `/web/lists/getbytitle('${s.titles.users}')/roleassignments`;
    await s.api.write('POST', `${where}/addroleassignment(principalid=${s.read.group('PMS staff').Id},roledefid=1073741827)`);
    await s.api.write('POST', `${where}/removeroleassignment(principalid=${s.read.group('PMS staff').Id},roledefid=1073741826)`);
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.equal(plan.steps.find((step) => step.id === 'list:users').state, 'Differs');
    const before = JSON.stringify(targetOf(s, s.titles.users));
    await applyPermissions(s.api, plan, { titles: s.titles, folder: FOLDER });
    assert.equal(JSON.stringify(targetOf(s, s.titles.users)), before);
  });
  it('a pages folder that is the library\'s root Differs: Apply never breaks a whole library', async () => {
    const s = await site({ rootFolders: [FOLDER] });
    assert.equal(permissionPlan(await stateOf(s), s.titles).steps.find((step) => step.id === 'list:pages').state, 'Differs');
  });
  it('an existing "PMS add only" with other bits Differs', async () => {
    const s = await site({ levels: [{ Id: 77, Name: 'PMS add only', RoleTypeKind: 0, BasePermissions: { High: '0', Low: '7' } }] });
    assert.equal(permissionPlan(await stateOf(s), s.titles).steps.find((step) => step.id === 'level').state, 'Differs');
  });
});

describe('Apply', () => {
  const run = async (s, options = {}) => applyPermissions(s.api, permissionPlan(await stateOf(s), s.titles), { titles: s.titles, folder: FOLDER, ...options });

  it('rehearses first, on a scratch list and a scratch folder, and leaves neither', async () => {
    const s = await site();
    const result = await run(s);
    assert.equal(result.ok, true, result.words);
    const all = paths(s.fake);
    const firstReal = all.findIndex((path) => /sitegroups|roledefinitions/.test(path));
    const rehearsal = all.slice(0, firstReal);
    // (First what an earlier rehearsal may have left is deleted; then the scratch list is made.)
    assert.ok(rehearsal.slice(0, 2).every((path) => /PMSPermissionProbe|_pms-probe/.test(path)), rehearsal.slice(0, 2).join(' '));
    assert.match(rehearsal[2], /\/web\/lists$/);
    assert.ok(rehearsal.some((path) => /PMSPermissionProbe.*breakroleinheritance/.test(path)));
    assert.ok(rehearsal.some((path) => /PMSPermissionProbe.*addroleassignment/.test(path)));
    assert.ok(rehearsal.some((path) => /PMSPermissionProbe.*removeroleassignment/.test(path)));
    assert.ok(rehearsal.some((path) => /PMSPermissionProbe.*resetroleinheritance/.test(path)));
    assert.ok(rehearsal.some((path) => /\/web\/folders$/.test(path)));
    assert.equal(s.read.scope('PMSPermissionProbe'), undefined);
    assert.equal(s.read.folders().length, 0);
  });
  it('the rehearsal deletes its scratch list and folder with IF-MATCH, as PCOE asks (412 without it)', async () => {
    const s = await site();
    assert.equal((await run(s)).ok, true);
    const deletes = s.fake.writes().filter((entry) => entry.method === 'DELETE' && /PMSPermissionProbe|_pms-probe/.test(entry.path));
    assert.equal(deletes.length, 4, 'two before, to clear an earlier run, and two after');
    assert.ok(deletes.every((entry) => entry.ifMatch === '*'));
  });
  it('a scratch list and folder left by a rehearsal that stopped are deleted first, then the rehearsal runs', async () => {
    const s = await site();
    s.read.leaveScratch(FOLDER);
    const result = await run(s);
    assert.equal(result.ok, true, result.words);
    assert.equal(s.read.scope('PMSPermissionProbe'), undefined);
    assert.equal(s.read.folders().length, 0);
  });
  it('a rehearsal that differs stops before a real list or group is touched', async () => {
    const s = await site();
    s.fake.forbid((entry) => /PMSPermissionProbe.*removeroleassignment/.test(entry.path));
    const result = await run(s);
    assert.equal(result.ok, false);
    assert.match(result.words, /rehearsal/i);
    assert.ok(!paths(s.fake).some((path) => /sitegroups|roledefinitions|PMSUsers/.test(path)));
    assert.equal(s.read.scope('PMSPermissionProbe'), undefined, 'the scratch list is cleaned up');
  });
  it('makes the groups and the level, with the verbose body type (a __metadata body under nometadata is refused)', async () => {
    const s = await site();
    assert.equal((await run(s)).ok, true);
    for (const title of Object.values(PMS_GROUPS)) assert.ok(s.read.group(title), title);
    assert.equal(s.read.level('PMS add only').BasePermissions.Low, '196611');
  });
  it('the owners: PMS super admins owns the three managed groups; the site\'s owners own the other two', async () => {
    const s = await site();
    await run(s);
    for (const title of Object.values(MANAGED_GROUPS)) assert.equal(s.read.group(title).OwnerTitle, 'PMS super admins');
    assert.equal(s.read.group('PMS super admins').OwnerTitle, 'Site Owners');
    assert.equal(s.read.group('PMS participants').OwnerTitle, 'Site Owners');
  });
  it('an owner that does not land stops Apply and points to the group\'s settings page', async () => {
    const s = await site({ ownerNotSet: true });
    const result = await run(s);
    assert.equal(result.ok, false);
    assert.match(result.words, /group's settings page/);
  });
  // (PCOE, 3 Nov 2026: SharePoint Server 16.0.19725 answers "Cannot find resource for the request SetUserAsOwner." The brief's fallback: the group's settings page.)
  it('no SetUserAsOwner on this farm: Apply carries on with the lists and names each owner to set by hand', async () => {
    const s = await site({ noOwnerCall: true });
    const result = await run(s);
    assert.equal(result.ok, true, result.words);
    assert.match(result.words, /on each group's settings page/);
    for (const [title, owner] of [['PMS staff', 'PMS super admins'], ['PMS access managers', 'PMS super admins'], ['PMS leadership', 'PMS super admins'], ['PMS super admins', 'Site Owners'], ['PMS participants', 'Site Owners']]) {
      assert.ok(result.words.includes(`"${title}": owner "${owner}"`), title);
    }
    assert.equal(paths(s.fake).filter((path) => /SetUserAsOwner/.test(path)).length, 1, 'asked once: a call that is not there is not asked again');
    assert.equal(targetOf(s, s.titles.users).unique, true, 'the lists were still done');
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.ok(plan.steps.filter((step) => step.id.startsWith('owner:')).every((step) => step.state === 'To do'));
    assert.ok(plan.steps.filter((step) => step.id.startsWith('list:')).every((step) => step.state === 'Done'));
  });
  it('a level whose bits read back differently stops Apply: the read-back is trusted, not the sum', async () => {
    const s = await site({ levelLow: '7' });
    const result = await run(s);
    assert.equal(result.ok, false);
    assert.match(result.words, /PMS add only/);
  });
  it('each list: break with the copy, then grant; nothing is removed; the site\'s groups stay', async () => {
    const s = await site();
    await run(s);
    const mine = paths(s.fake).filter((path) => path.includes(`'${s.titles.users}'`));
    assert.match(mine[0], /breakroleinheritance\(copyRoleAssignments=true,clearSubscopes=false\)/);
    assert.ok(mine.slice(1).every((path) => /addroleassignment/.test(path)));
    const scope = targetOf(s, s.titles.users);
    assert.equal(scope.unique, true);
    assert.ok(scope.holders.includes('Site Members'), 'Members keep what they had until the removal step');
    assert.ok(scope.holders.includes('Site Owners'));
  });
  it('the grants match the matrix, list by list, and the pages folder is changed, not its library', async () => {
    const s = await site();
    await run(s);
    for (const key of Object.keys(GROUP_MATRIX)) {
      const title = key === 'pages' ? FOLDER : s.titles[key];
      const scope = targetOf(s, title);
      for (const [group, level] of Object.entries(GROUP_MATRIX[key])) {
        assert.deepEqual(scope.levels[PMS_GROUPS[group]], [{ read: 'Read', contribute: 'Contribute', 'add-only': 'PMS add only' }[level]], `${key} ${group}`);
      }
    }
    assert.ok(!paths(s.fake).some((path) => /getbytitle\('Shared Documents'\)/.test(path)));
  });
  it('stops on a 403 with words that say what to do, and prints the undo of each list it changed', async () => {
    const s = await site();
    s.fake.forbid((entry) => entry.path.includes(`'${s.titles.responses}'`));
    const result = await run(s);
    assert.equal(result.ok, false);
    assert.match(result.words, /A site owner must/);
    assert.ok(result.undo.length > 0);
    assert.ok(result.undo.filter((line) => !line.startsWith('The site:')).every((line) => /resetroleinheritance/.test(line)));
  });
  it('refuses to start when the running account is not a site owner: it would not keep Full Control', async () => {
    const s = await site({ runningIsOwner: false });
    const result = await run(s);
    assert.equal(result.ok, false);
    assert.match(result.words, /Full Control/);
    assert.deepEqual(s.fake.writes(), []);
  });
  it('saves the ids as the settings list\'s second row, in its Title, and adds no column', async () => {
    const s = await site();
    await run(s);
    const rows = [s.fake.item('appsettings', 'site-groups')].filter(Boolean);
    assert.equal(rows.length, 1);
    const groups = groupsOfRow(rows[0]);
    assert.deepEqual(Object.keys(groups).sort(), ['leadership', 'managers', 'staff', 'sync']);
    assert.equal(groups.sync, false, 'the switch starts off');
    assert.equal(groups.staff.title, 'PMS staff');
    assert.ok(Number.isInteger(groups.staff.id));
    assert.ok(rows[0].Title.length <= 255);
  });
  it('a second run finds everything Done and changes nothing', async () => {
    const s = await site();
    await run(s);
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.ok(plan.steps.every((step) => step.state === 'Done'), JSON.stringify(plan.steps.filter((step) => step.state !== 'Done')));
    const before = s.fake.writes().length;
    await applyPermissions(s.api, plan, { titles: s.titles, folder: FOLDER });
    assert.equal(paths(s.fake).slice(before).filter((path) => !/PMSPermissionProbe|\/web\/folders|_pms-probe/.test(path) && !/\/web\/lists$/.test(path)).length, 0);
  });
});

describe('Remove the site\'s groups: a separate step', () => {
  const applied = async (options) => {
    const s = await site(options);
    await applyPermissions(s.api, permissionPlan(await stateOf(s), s.titles), { titles: s.titles, folder: FOLDER });
    return s;
  };
  it('removes every other principal, never the owners and never a PMS group', async () => {
    const s = await applied();
    const plan = removalPlan(await stateOf(s), s.titles);
    assert.ok(plan.some((each) => each.who.includes('Site Members')));
    assert.ok(!plan.some((each) => each.who.includes('Site Owners')));
    const result = await removeSiteGroups(s.api, await stateOf(s), s.titles);
    assert.equal(result.ok, true, result.words);
    const scope = targetOf(s, s.titles.users);
    assert.deepEqual([...scope.holders].sort(), ['PMS access managers', 'PMS leadership', 'PMS staff', 'Site Owners']);
    assert.equal(paths(s.fake).filter((path) => /getbyprincipalid\(3\)/.test(path)).length, 0);
  });
  it('then the existing check is clean', async () => {
    const s = await applied();
    await removeSiteGroups(s.api, await stateOf(s), s.titles);
    const state = await stateOf(s);
    const read = Object.fromEntries(['users', 'roleassignments', 'auditlog', 'mailoutbox'].map((key) => [key, { unique: state.targets[key].unique, bindings: state.targets[key].raw }])); // (mailoutbox: Prompt 69)
    const found = permissionFindings(read, s.titles);
    assert.ok(found.every((each) => each.ok), JSON.stringify(found));
  });
  it('touches no list that is not Done, and refuses a list whose owners do not hold Full Control', async () => {
    const s = await applied();
    const where = `/web/lists/getbytitle('${s.titles.users}')/roleassignments`;
    await s.api.write('POST', `${where}/addroleassignment(principalid=${s.read.group('PMS staff').Id},roledefid=1073741827)`);
    assert.ok(!removalPlan(await stateOf(s), s.titles).some((each) => each.key === 'users'));
    const t = await applied();
    t.read.dropOwners(t.titles.clients);
    const result = await removeSiteGroups(t.api, await stateOf(t), t.titles);
    assert.equal(result.ok, false);
    assert.match(result.words, /owners/);
  });
  it('after the removal, participants cannot read the five secret lists', async () => {
    const s = await applied();
    await removeSiteGroups(s.api, await stateOf(s), s.titles);
    for (const key of SECRET_LISTS) assert.equal(targetOf(s, s.titles[key]).levels['PMS participants'], undefined, key);
  });
});

describe('the drift report (read only)', () => {
  const members = (...pairs) => pairs.map(([email, login = `i:0e.t|adfs|${email}`]) => ({ Id: 1, Title: email, Email: email, LoginName: login }));
  const a = user('a@x.com');
  const b = user('b@x.com');
  const off = user('off@x.com', 'Disabled');
  it('waiting, more than the role says, and not in People', () => {
    const found = driftOf({
      users: [a, b, off], assignments: [role(a.id, 'Producer'), role(b.id, 'Leadership'), role(off.id, 'Admin')], now: NOW,
      members: { staff: members([b.id], [off.id], ['stranger@x.com']), managers: [], leadership: members([b.id]) },
    });
    assert.deepEqual(found.waiting.map((each) => [each.key, each.missing]), [['a@x.com', ['staff']]]);
    assert.deepEqual(found.more.map((each) => [each.key, each.extra]), [['b@x.com', ['staff']], ['off@x.com', ['staff']]]);
    assert.deepEqual(found.strangers.map((each) => each.name), ['stranger@x.com']);
  });
  it('matches on the stored claim when the email differs (ADFS)', () => {
    const claimed = user('c@x.com', 'Active', { loginName: 'i:0e.t|adfs|CALIAS' });
    const found = driftOf({ users: [claimed], assignments: [role(claimed.id, 'Producer')], now: NOW, members: { staff: [{ Id: 2, Title: 'C', Email: '', LoginName: 'I:0E.T|ADFS|calias' }], managers: [], leadership: [] } });
    assert.deepEqual(found, { waiting: [], more: [], strangers: [] });
  });
  it('reads one group at a time, follows __next, never $skip, writes nothing', async () => {
    const s = await site({ memberPage: 1 });
    await applyPermissions(s.api, permissionPlan(await stateOf(s), s.titles), { titles: s.titles, folder: FOLDER });
    s.read.addMembers('PMS staff', ['one@x.com', 'two@x.com', 'three@x.com']);
    const writes = s.fake.writes().length;
    const log = [];
    const reader = (resource) => { log.push(resource); return s.api.read(resource); };
    const found = await readDrift(reader, s.titles, { users: [], assignments: [], now: NOW });
    assert.deepEqual(found.drift.strangers.map((each) => each.name).sort(), ['one@x.com', 'three@x.com', 'two@x.com']);
    assert.ok(!log.some((address) => /\$skip=/.test(address)));
    assert.equal(s.fake.writes().length, writes);
  });
  it('says so when Setup has not made the groups', async () => {
    const s = await site();
    assert.equal((await readDrift(s.api.read, s.titles, { users: [], assignments: [], now: NOW })).ready, false);
  });
  it('a refused group is said, not failed', async () => {
    const s = await site();
    await applyPermissions(s.api, permissionPlan(await stateOf(s), s.titles), { titles: s.titles, folder: FOLDER });
    const read = (address) => (/users/.test(address) ? Promise.reject(Object.assign(new Error('Access denied.'), { status: 403 })) : s.api.read(address));
    const found = await readDrift(read, s.titles, { users: [], assignments: [], now: NOW });
    assert.equal(found.ready, false);
    assert.match(found.words, /403/);
  });
  it('Setup\'s self-test has the step, read only, and only with the titles', () => {
    const steps = selfTestProbes(async () => ({ ok: true }), {});
    assert.ok(steps.some((step) => step.name === PROBE_SITE_ACCESS));
    assert.ok(!selfTestProbes(async () => ({ ok: true })).some((step) => step.name === PROBE_SITE_ACCESS));
  });
  it('the settings row is found by its own filter and names its columns', () => {
    assert.match(siteGroupsAddress({ appsettings: 'PMSAppSettings' }), /\$filter=AppId eq 'site-groups'.*\$select=.*,Title$/);
  });
});

describe('Part 3: the hand-off', () => {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const person = { key: 'a@x.com' };
  const me = { key: 'boss@x.com' };
  it('the note says what is left and who does it, by group', () => {
    assert.match(siteAccessNote('Producer', { person, me }), /A Super admin adds them to PMS staff/);
    assert.match(siteAccessNote('Designer', { person, me }), /PMS staff/);
    assert.match(siteAccessNote('Admin', { person, me }), /PMS staff and PMS access managers/);
    assert.match(siteAccessNote('Leadership', { person, me }), /A Super admin adds them to PMS leadership/);
  });
  it('Add user says who gives site access', () => assert.match(SITE_ACCESS_ADD_USER, /A Super admin does that/));
  it('a person\'s page and the client team show the button; only a Super admin sees it', () => {
    const hand = read('migration/src/admin/SiteAccessHandoff.svelte');
    assert.match(hand, /Open site groups/);
    assert.match(hand, /roles\.global/);
    assert.match(read('migration/src/admin/UserDetail.svelte'), /SiteAccessHandoff/);
    assert.match(read('migration/src/admin/ClientTeam.svelte'), /SiteAccessHandoff/);
  });
  it('the People page has the drift report for a Super admin', () => {
    assert.match(read('migration/src/admin/AdminPeople.svelte'), /SiteAccessDrift/);
    assert.match(read('migration/src/admin/SiteAccessDrift.svelte'), /Waiting for site access/);
  });
  it('the words name no site', () => {
    for (const file of ['migration/src/lib/access/site-access.js', 'migration/src/lib/setup/list-permissions.js', 'migration/src/lib/setup/list-permissions-check.js']) assert.doesNotMatch(read(file).replace(/^\s*\/\/.*$/gm, ''), /PCOE/);
  });
});

// (PCOE, 4 Nov 2026: with rights on its lists and folder alone, an account in no site group was refused every REST call, the site itself included (403),
// because a grant made through REST adds no Limited Access on the site. A site owner made "PMS site entry" by hand, granted it on the site to PMS staff,
// and every read then answered 200. Apply now does the same for the four groups.)
describe('PMS site entry: the four groups may get into the site, and no further', () => {
  const run = async (s) => applyPermissions(s.api, permissionPlan(await stateOf(s), s.titles), { titles: s.titles, folder: FOLDER });
  it('the plan has the level and the site grant, To do on a fresh site', async () => {
    const s = await site();
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.equal(plan.steps.find((step) => step.id === 'entry-level').state, 'To do');
    assert.equal(plan.steps.find((step) => step.id === 'site').state, 'To do');
  });
  it('Apply makes the level with Open, View Pages, Browse User Information and the two remote rights, and no right to any item', async () => {
    const s = await site();
    assert.equal((await run(s)).ok, true);
    const level = s.read.level(SITE_ENTRY_LEVEL);
    // (The set a site owner made by hand on PCOE, 4 Nov 2026, with which every read answered 200: Open, View Pages, Browse User Information, Use Remote
    // Interfaces, Use Client Integration Features.)
    assert.deepEqual(level.BasePermissions, { High: '48', Low: '134414336' });
  });
  it('Apply grants it on the site to participants, staff, access managers and leadership, never to PMS super admins, and removes nothing there', async () => {
    const s = await site();
    const before = s.read.scope('/web').holders;
    const result = await run(s);
    assert.equal(result.ok, true, result.words);
    const web = s.read.scope('/web');
    for (const title of ['PMS participants', 'PMS staff', 'PMS access managers', 'PMS leadership']) assert.deepEqual(web.levels[title], [SITE_ENTRY_LEVEL], title);
    assert.equal(web.levels['PMS super admins'], undefined);
    for (const holder of before) assert.ok(web.holders.includes(holder), holder);
    assert.ok(result.undo.some((line) => /\/web\/roleassignments\/removeroleassignment/.test(line)));
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.equal(plan.steps.find((step) => step.id === 'site').state, 'Done');
    assert.equal(plan.steps.find((step) => step.id === 'entry-level').state, 'Done');
  });
  it('a level made by hand that holds those rights and others SharePoint ticked with them is used as it is', async () => {
    const s = await site({ levels: [{ Id: 88, Name: SITE_ENTRY_LEVEL, RoleTypeKind: 0, BasePermissions: { High: '48', Low: String(134287360 + 131072) } }] });
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.equal(plan.steps.find((step) => step.id === 'entry-level').state, 'Done');
    assert.equal((await run(s)).ok, true);
    assert.deepEqual(s.read.scope('/web').levels['PMS staff'], [SITE_ENTRY_LEVEL]);
  });
  it('the level PCOE has, made by hand without View Application Pages, is used as it is', async () => {
    const s = await site({ levels: [{ Id: 88, Name: SITE_ENTRY_LEVEL, RoleTypeKind: 0, BasePermissions: { High: '48', Low: '134414336' } }] });
    assert.equal(permissionPlan(await stateOf(s), s.titles).steps.find((step) => step.id === 'entry-level').state, 'Done');
  });
  it('a level of that name without Use Remote Interfaces Differs, and says a right is missing, not that it gives too much', async () => {
    const s = await site({ levels: [{ Id: 88, Name: SITE_ENTRY_LEVEL, RoleTypeKind: 0, BasePermissions: { High: '16', Low: '134414336' } }] });
    const step = permissionPlan(await stateOf(s), s.titles).steps.find((each) => each.id === 'entry-level');
    assert.equal(step.state, 'Differs');
    assert.match(step.words, /lacks/);
    assert.doesNotMatch(step.words, /right to items/);
  });
  it('a level of that name that gives any right to items Differs, and the site grant is not made with it', async () => {
    const s = await site({ levels: [{ Id: 88, Name: SITE_ENTRY_LEVEL, RoleTypeKind: 0, BasePermissions: { High: '48', Low: String(134287360 + 1) } }] });
    const plan = permissionPlan(await stateOf(s), s.titles);
    assert.equal(plan.steps.find((step) => step.id === 'entry-level').state, 'Differs');
    assert.equal(plan.steps.find((step) => step.id === 'site').state, 'Differs');
    await run(s);
    assert.equal(s.read.scope('/web').levels['PMS staff'], undefined);
  });
  it('Remove the site\'s groups never touches the site itself', async () => {
    const s = await site();
    await run(s);
    const before = JSON.stringify(s.read.scope('/web'));
    await removeSiteGroups(s.api, await stateOf(s), s.titles);
    assert.equal(JSON.stringify(s.read.scope('/web')), before);
  });
});

// (PCOE, 4 Nov 2026: the test copy's People took a person out of the live copy's PMS access managers: a site's groups are shared by every copy on it.
// A copy with a list prefix now has groups of its own, named with it.)
describe('each copy of the app has its own groups', () => {
  it('the names carry the prefix; the copy with none keeps the plain names', () => {
    assert.deepEqual(groupNames('Test'), { superadmins: 'Test PMS super admins', staff: 'Test PMS staff', managers: 'Test PMS access managers', leadership: 'Test PMS leadership', participants: 'Test PMS participants' });
    assert.equal(groupNames('').staff, 'PMS staff');
    assert.equal(prefixOf({ users: 'TestPMSUsers' }), 'Test');
    assert.equal(prefixOf({ users: 'PMSUsers' }), '');
  });
  it('Apply on a prefixed copy makes and uses only its own groups, keeps their titles in its row, and leaves another copy\'s groups alone', async () => {
    const fake = createSharePointFake({ prefix: 'Test', sitePermissions: {}, user: { Id: 42, Title: 'Owner', IsSiteAdmin: false } });
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?siteaccess=${pages += 1}`);
    ds.configure({ sharePoint: fake.settings });
    const s = { fake, ds, api: siteApi(ds), titles: ds.sharePointListTitles(), read: fake.permissions };
    const titles = s.titles;
    const prefix = prefixOf(titles);
    assert.equal(prefix, 'Test');
    const result = await applyPermissions(s.api, permissionPlan(await stateOf(s), titles), { titles, folder: FOLDER });
    assert.equal(result.ok, true, result.words);
    for (const title of Object.values(groupNames(prefix))) assert.ok(s.read.group(title), title);
    assert.equal(s.read.group('PMS staff'), undefined, 'no plain group is made for a prefixed copy');
    const groups = groupsOfRow([s.fake.item('appsettings', 'site-groups')][0]);
    assert.equal(groups.staff.title, `${prefix} PMS staff`);
    assert.equal(groups.staff.id, s.read.group(`${prefix} PMS staff`).Id);
    assert.deepEqual(targetOf(s, titles.users).levels[`${prefix} PMS access managers`], ['Contribute']);
  });
  it('the matrix Setup prints names the copy\'s own groups', () => {
    assert.deepEqual(matrixTable({ users: 'TestPMSUsers' }).head.slice(1), ['Test PMS participants', 'Test PMS staff', 'Test PMS access managers', 'Test PMS leadership']);
  });
});
