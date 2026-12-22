// Prompt 77, Phase 1: Setup's card "Site groups: add the people who are waiting" (lib/setup/site-groups-sync.js), on the fake SharePoint. The plan
// (reads only), the typed SYNC GROUPS, the adds one person at a time, a stop and a second press, a busy site and an answer that never came, the guard
// (three groups, two requests, a site owner), the audit lines, and that no request ever removes anyone. The calls are those PCOE answered on 3 and
// 4 Nov 2026; anything more the fake does is an approximation. Run: node --test scripts/test-site-groups-sync.js (part of npm test).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it, beforeEach } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { siteApi } from '../migration/src/lib/setup/provision.js';
import { applyPermissions, permissionPlan, readPermissionState } from '../migration/src/lib/setup/list-permissions.js';
import { emailsToAdd, forgetGroupIds } from '../migration/src/lib/access/site-access.js';
import { SEARCH_BUDGET, SYNC_PHRASE, WORDS, addWaiting, onlyManagedGroups, readGroupsPlan } from '../migration/src/lib/setup/site-groups-sync.js';

const FOLDER = '/sites/test/Shared Documents/PMS';
const NOW = new Date('2026-12-22T12:00:00Z');
const OWNER = { Id: 42, Title: 'Owner', Email: 'owner@x.com', LoginName: 'i:0e.t|adfs|owner', IsSiteAdmin: true };
const person = (id, status = 'Active', loginName = '') => ({ id, email: id, fullName: `Name ${id.split('@')[0]}`, loginName, status, source: 'Directory' });
const role = (userKey, name, validUntil = null) => ({ id: `${userKey}|${name}|global`, userKey, role: name, scopeType: name === 'Leadership' ? 'period' : 'global', periodFrom: '2026-01-01', periodTo: '2027-12-31', clientId: null, sessionId: null, validUntil });
const inDirectory = (id) => ({ name: `Name ${id.split('@')[0]}`, email: id, jobTitle: '' });
const FAST = { gapMs: 0, pauseMs: 0, now: NOW };
const owned = { person: { key: 'owner@x.com', email: 'owner@x.com', name: 'Owner', loginName: '' }, owner: true, legacy: false, user: null, assignments: [] };

let pages = 0;
/** A site where Apply has run, with these people and roles, everyone named in `directory` known to the people search, and Setup open for a site owner. */
async function site({ people = [], roles = [], directory = people.map((each) => each.id), user = OWNER, pickerStatus, ...permissions } = {}) {
  forgetGroupIds();
  const fake = createSharePointFake({ sitePermissions: permissions, user, directory: directory.map(inDirectory), pickerStatus });
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?groupssync=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  const api = siteApi(ds);
  const titles = ds.sharePointListTitles();
  if (user.IsSiteAdmin) {
    const applied = await applyPermissions(api, permissionPlan(await readPermissionState(api.read, titles, FOLDER), titles), { titles, folder: FOLDER });
    assert.equal(applied.ok, true, applied.words);
  }
  for (const row of people) await ds.addAccessRecord('users', row);
  for (const row of roles) await ds.addAccessRecord('roleassignments', row);
  fake.reset();
  const doors = { api, dataService: ds, access: owned };
  const writes = () => fake.writes().filter((entry) => /sitegroups|ensureuser/.test(entry.path)).map((entry) => `${entry.method} ${entry.path.replace(/^.*\/_api/, '')}`);
  const inGroup = (title) => fake.permissions.group(title).users.map((each) => each.Email);
  const audit = () => (fake.exportState().lists.auditlog ?? []).filter((line) => line.Action === 'site-add').map((line) => [line.TargetUser, line.Detail]);
  return { fake, ds, api, titles, doors, writes, inGroup, audit, idOf: (title) => fake.permissions.group(title).Id, plan: (options = {}) => readGroupsPlan(doors, titles, { ...FAST, ...options }) };
}
const add = (s, plan, options = {}) => addWaiting(s.doors, s.titles, plan, { ...FAST, typed: SYNC_PHRASE, ...options });
/** No request of the run may take anyone out of a group, or name a group the app does not manage. */
function removedNoOne(s) {
  assert.deepEqual(s.fake.requests.filter((entry) => /removebyid|removeByLoginName|roleassignments\/remove/i.test(entry.path) || entry.method === 'DELETE').map((entry) => entry.path), []);
  const allowed = ['PMS staff', 'PMS access managers', 'PMS leadership'].map((title) => `POST /web/sitegroups/getbyid(${s.idOf(title)})/users`);
  for (const line of s.writes()) assert.ok(line === 'POST /web/ensureuser' || allowed.includes(line), line);
}
/** The owner's site: 36 people with a role and in no group (8 Admins, 24 Producers, 4 Leadership). */
const crowd = () => {
  const people = Array.from({ length: 36 }, (_, at) => person(`p${String(at + 1).padStart(2, '0')}@x.com`));
  return { people, roles: people.map((each, at) => role(each.id, at < 8 ? 'Admin' : at < 32 ? 'Producer' : 'Leadership')) };
};

beforeEach(() => forgetGroupIds());

describe('the plan: reads only', () => {
  it('some in, some out, one expired, one turned off, one the directory does not know: each says what it is, and nothing is written', async () => {
    const people = ['in@x.com', 'admin@x.com', 'half@x.com', 'lead@x.com', 'gone@x.com', 'expired@x.com', 'none@x.com'].map((id) => person(id));
    const s = await site({
      people: [...people, person('off@x.com', 'Disabled')],
      roles: [role('in@x.com', 'Producer'), role('admin@x.com', 'Super admin'), role('half@x.com', 'Admin'), role('lead@x.com', 'Leadership'), role('gone@x.com', 'Designer'), role('expired@x.com', 'Producer', '2026-12-01'), role('off@x.com', 'Admin')],
      directory: ['in@x.com', 'admin@x.com', 'half@x.com', 'lead@x.com'],
    });
    s.fake.permissions.addMembers('PMS staff', ['in@x.com', 'half@x.com', 'off@x.com', 'stranger@x.com']);
    const plan = await s.plan();
    assert.equal(plan.ready, true, plan.words);
    assert.equal(plan.owner, true);
    assert.deepEqual(plan.rows.map((row) => [row.key, row.status, row.missing]), [
      ['admin@x.com', 'add', ['staff', 'managers']], ['gone@x.com', 'unknown', ['staff']], ['half@x.com', 'add', ['managers']], ['in@x.com', 'there', []], ['lead@x.com', 'add', ['leadership']],
    ]);
    assert.deepEqual(plan.rows[0].roles, ['Super admin']);
    assert.deepEqual(plan.counts, { add: 3, there: 1, unknown: 1, hand: 0 });
    assert.equal(plan.waiting, 4);
    assert.deepEqual(plan.groups.map((group) => [group.title, group.members, group.missing, group.may]), [['PMS staff', 4, 2, true], ['PMS access managers', 0, 2, true], ['PMS leadership', 0, 1, true]]);
    assert.deepEqual(plan.more.map((each) => [each.key, each.extra]), [['off@x.com', ['staff']]]);
    assert.deepEqual(plan.strangers.map((each) => each.name), ['stranger@x.com']);
    assert.equal(WORDS.unknown, 'Not found in the directory yet');
    assert.deepEqual(s.writes(), []);
    assert.equal(s.fake.writes().filter((entry) => !/clientPeoplePickerSearchUser|contextinfo/.test(entry.path)).length, 0);
  });

  it('Copy emails: who is missing in a group, semicolons between, ready for SharePoint\'s Add users', async () => {
    const waiting = [{ email: 'a@x.com', missing: ['staff', 'managers'] }, { email: 'b@x.com', missing: ['staff'] }, { email: 'c@x.com', missing: ['leadership'] }];
    assert.equal(emailsToAdd(waiting, 'staff'), 'a@x.com; b@x.com');
    assert.equal(emailsToAdd(waiting, 'managers'), 'a@x.com');
    assert.equal(emailsToAdd([], 'staff'), '');
  });

  it('a group this account cannot change is said in words, with what to do by hand, and its people are not attempted', async () => {
    const people = [person('a@x.com'), person('p@x.com')];
    const s = await site({ people, roles: [role('a@x.com', 'Admin'), role('p@x.com', 'Producer')] });
    s.fake.permissions.refuseEdits('PMS staff');
    const plan = await s.plan();
    assert.deepEqual(plan.rows.map((row) => [row.key, row.status]), [['a@x.com', 'add'], ['p@x.com', 'hand']]);
    const staff = plan.groups[0];
    assert.equal(staff.may, false);
    assert.match(staff.words, /People and Groups, the group, Settings, Group Settings/);
    assert.match(staff.words, /"PMS super admins"/);
    const done = await add(s, plan);
    assert.deepEqual(s.inGroup('PMS staff'), []);
    assert.deepEqual(s.inGroup('PMS access managers'), ['a@x.com']);
    assert.equal(done.after, 2, 'both still wait for PMS staff');
    assert.match(done.rows.find((row) => row.key === 'a@x.com').words, /PMS staff: add by hand/);
    removedNoOne(s);
  });

  it('the row naming a group the app does not manage (its id is another group\'s) is not used', async () => {
    const people = [person('p@x.com')];
    const s = await site({ people, roles: [role('p@x.com', 'Producer')] });
    const row = s.fake.exportState().lists.appsettings.find((each) => each.AppId === 'site-groups');
    const bent = JSON.parse(row.Title);
    bent.staff.id = s.idOf('PMS participants');
    const api = { ...s.api, read: async (resource) => { const data = await s.api.read(resource); if (/site-groups/.test(resource)) (data.results ?? data.value)[0].Title = JSON.stringify(bent); return data; } };
    const plan = await readGroupsPlan({ ...s.doors, api }, s.titles, FAST);
    assert.equal(plan.groups[0].may, false);
    assert.match(plan.groups[0].words, /press Apply again/);
    await addWaiting({ ...s.doors, api }, s.titles, plan, { ...FAST, typed: SYNC_PHRASE });
    assert.deepEqual(s.writes(), []);
  });

  it('more people than the search budget: the directory is not asked, and the plan says so', async () => {
    const people = Array.from({ length: SEARCH_BUDGET + 1 }, (_, at) => person(`q${at}@x.com`));
    const s = await site({ people, roles: people.map((each) => role(each.id, 'Producer')) });
    const plan = await s.plan();
    assert.equal(s.fake.requests.filter((entry) => /clientPeoplePicker/.test(entry.path)).length, 0);
    assert.equal(plan.counts.add, SEARCH_BUDGET + 1);
    assert.match(plan.searchWords, new RegExp(`${SEARCH_BUDGET + 1} searches`));
  });

  it('a site that refuses the people search: asked once, said, and nobody is called missing from the directory', async () => {
    const people = [person('a@x.com'), person('b@x.com')];
    const s = await site({ people, roles: people.map((each) => role(each.id, 'Producer')), pickerStatus: 403 });
    const plan = await s.plan();
    assert.equal(s.fake.requests.filter((entry) => /clientPeoplePicker/.test(entry.path)).length, 1);
    assert.deepEqual(plan.rows.map((row) => row.status), ['add', 'add']);
    assert.match(plan.searchWords, /did not answer the people search/);
    // (Then the add asks by the email, as the admin page does.)
    const done = await add(s, plan);
    assert.equal(done.after, 0, done.words);
  });

  it('says so when Setup has not made the groups, and when a read is refused', async () => {
    const s = await site({ user: { ...OWNER, IsSiteAdmin: false }, runningIsOwner: false });
    assert.equal((await s.plan()).ready, false);
    const t = await site({ people: [person('a@x.com')], roles: [role('a@x.com', 'Producer')] });
    t.fake.failNext({ status: 403, when: (entry) => /getbyid\(\d+\)\/users/.test(entry.path) });
    const plan = await t.plan();
    assert.equal(plan.ready, false);
    assert.match(plan.words, /403/);
  });
});

describe('the add: typed, one person at a time, only adds', () => {
  it('the owner\'s 36 people: 36 before, 0 after, an audit line for each add, a list to undo by hand, and what it costs', async () => {
    const s = await site(crowd());
    const plan = await s.plan();
    assert.equal(plan.waiting, 36);
    const asked = s.fake.requests.length;
    assert.equal(asked, 46, 'the plan: 1 for the owner, 2 lists, 1 row, 3 groups\' members, 3 "may I", 36 searches');
    const rows = [];
    const done = await add(s, plan, { onRow: (row) => rows.push(row) });
    assert.equal(done.ok, true, done.words);
    assert.match(done.words, /Waiting: 36 before, 0 after\./);
    assert.deepEqual([done.before, done.after], [36, 0]);
    assert.equal(rows.length, 36);
    assert.ok(rows.every((row) => row.word === 'Added'));
    assert.equal(s.inGroup('PMS staff').length, 32);
    assert.equal(s.inGroup('PMS access managers').length, 8);
    assert.equal(s.inGroup('PMS leadership').length, 4);
    assert.equal(s.audit().length, 44);
    assert.deepEqual(s.audit().slice(0, 2), [['p01@x.com', 'staff'], ['p01@x.com', 'managers']]);
    assert.equal(done.undo.length, 44);
    assert.equal(done.undo[0], 'PMS staff: Name p01 (p01@x.com)');
    assert.equal(s.fake.requests.length - asked, 139, 'the add: 10 reads first, the write token, 36 ensureuser, 44 adds, 44 audit lines, 4 reads after');
    removedNoOne(s);
  });

  it('pressed twice: the second adds no one, writes nothing and says who was there', async () => {
    const people = [person('a@x.com'), person('b@x.com')];
    const s = await site({ people, roles: people.map((each) => role(each.id, 'Producer')) });
    const plan = await s.plan();
    await add(s, plan);
    s.fake.reset();
    const again = await add(s, plan);
    assert.deepEqual(s.writes(), []);
    assert.deepEqual(again.rows.map((row) => row.word), ['Already there', 'Already there']);
    assert.equal(again.after, 0);
    assert.deepEqual(again.undo, []);
  });

  it('Stop ends it after the person in hand; read again and add carries on from there, with nobody added twice', async () => {
    const s = await site(crowd());
    const control = new AbortController();
    const stopped = await add(s, await s.plan(), { signal: control.signal, onRow: (row) => { if (row.key === 'p10@x.com') control.abort(); } });
    assert.equal(stopped.stopped, true);
    assert.deepEqual([stopped.before, stopped.after], [36, 26]);
    assert.match(stopped.words, /^Stopped\. .*Waiting: 36 before, 26 after\./);
    const rest = await add(s, await s.plan());
    assert.deepEqual([rest.before, rest.after], [26, 0]);
    assert.equal(new Set(s.inGroup('PMS staff')).size, 32);
    assert.equal(s.audit().length, 44);
    removedNoOne(s);
  });

  it('a person the directory does not know is listed and skipped: no write for them, and the rest go on', async () => {
    const people = [person('gone@x.com'), person('here@x.com')];
    const s = await site({ people, roles: people.map((each) => role(each.id, 'Producer')), directory: ['here@x.com'] });
    const done = await add(s, await s.plan());
    assert.deepEqual(done.rows.map((row) => [row.key, row.word]), [['gone@x.com', 'Could not find in the directory'], ['here@x.com', 'Added']]);
    assert.deepEqual(s.inGroup('PMS staff'), ['here@x.com']);
    assert.equal(done.after, 1);
    assert.equal(done.ok, false);
  });

  it('a claim SharePoint will not resolve is tried once by the email; one it does not know either way is said', async () => {
    const people = [person('a@x.com')];
    const s = await site({ people, roles: [role('a@x.com', 'Producer')], claimsRefused: true });
    const done = await add(s, await s.plan());
    assert.equal(done.rows[0].word, 'Added', done.rows[0].words);
    const t = await site({ people, roles: [role('a@x.com', 'Producer')] });
    const plan = await t.plan();
    t.fake.failNext({ status: 500, times: 2, message: 'User cannot be found.', when: (entry) => /ensureuser$/.test(entry.path) });
    assert.equal((await add(t, plan)).rows[0].word, 'Could not find in the directory');
    assert.equal(t.writes().filter((line) => /ensureuser/.test(line)).length, 2);
  });

  it('a busy site (503) is waited for and asked again', async () => {
    const people = [person('a@x.com')];
    const s = await site({ people, roles: [role('a@x.com', 'Producer')] });
    const plan = await s.plan();
    s.fake.failNext({ status: 503, times: 2, when: (entry) => entry.method === 'POST' && /getbyid\(\d+\)\/users$/.test(entry.path) });
    const done = await add(s, plan);
    assert.equal(done.rows[0].word, 'Added', done.rows[0].words);
    assert.equal(s.audit().length, 1);
  });

  it('an add whose answer never came: the group is read again before trying again, and one that landed is not sent twice', async () => {
    const people = [person('a@x.com')];
    const adds = (entry) => entry.method === 'POST' && /getbyid\(\d+\)\/users$/.test(entry.path);
    const s = await site({ people, roles: [role('a@x.com', 'Producer')] });
    const plan = await s.plan();
    // The add is carried out, and its answer is lost.
    let sent = 0;
    const api = { ...s.api, write: async (method, resource, body, headers) => { const data = await s.api.write(method, resource, body, headers); if (/\/users$/.test(resource)) { sent += 1; throw new DOMException('The request took too long.', 'TimeoutError'); } return data; } };
    const done = await addWaiting({ ...s.doors, api }, s.titles, plan, { ...FAST, typed: SYNC_PHRASE });
    assert.equal(sent, 1);
    assert.equal(done.rows[0].word, 'Added', done.rows[0].words);
    assert.equal(s.audit().length, 1);
    // The add never arrives: the group is read, they are not in it, and it is sent again.
    const t = await site({ people, roles: [role('a@x.com', 'Producer')] });
    const second = await t.plan();
    let tried = 0;
    const lossy = { ...t.api, write: async (method, resource, body, headers) => { if (/\/users$/.test(resource) && (tried += 1) === 1) throw new TypeError('Failed to fetch'); return t.api.write(method, resource, body, headers); } };
    const from = t.fake.requests.length;
    const landed = await addWaiting({ ...t.doors, api: lossy }, t.titles, second, { ...FAST, typed: SYNC_PHRASE });
    assert.equal(landed.rows[0].word, 'Added', landed.rows[0].words);
    assert.equal(tried, 2);
    const after = t.fake.requests.slice(from);
    const ensured = after.findIndex((entry) => /ensureuser$/.test(entry.path));
    assert.match(after[ensured + 1].path, /getbyid\(\d+\)\/users/, 'the members are read before the add is sent again');
    assert.equal(after[ensured + 1].method, 'GET');
    assert.ok(adds(after[ensured + 2]));
    assert.deepEqual(t.inGroup('PMS staff'), ['a@x.com']);
  });

  it('a refusal is said in SharePoint\'s words, and three people refused in a row stop the run', async () => {
    const s = await site(crowd());
    const plan = await s.plan();
    s.fake.failNext({ status: 403, times: 100, message: 'Access denied.', when: (entry) => /ensureuser$/.test(entry.path) });
    const done = await add(s, plan);
    assert.equal(done.rows.length, 3);
    assert.ok(done.rows.every((row) => row.word === 'SharePoint refused' && /Access denied/.test(row.words)));
    assert.match(done.words, /refused three people in a row/);
    assert.equal(done.after, 36);
    assert.deepEqual(s.audit(), []);
  });

  it('never says synced', () => {
    const code = readFileSync(new URL('../migration/src/lib/setup/site-groups-sync.js', import.meta.url), 'utf8') + readFileSync(new URL('../migration/src/setup/SiteGroupsSyncCard.svelte', import.meta.url), 'utf8');
    assert.doesNotMatch(code, /synced/i);
  });
});

describe('the People page points to it (Prompt 77)', () => {
  const drift = readFileSync(new URL('../migration/src/admin/SiteAccessDrift.svelte', import.meta.url), 'utf8');
  it('Copy emails for each group someone waits for, and where a site owner adds them all', () => {
    assert.match(drift, /Copy emails: \{titles\[each\.key\]\}/);
    assert.match(drift, /emailsToAdd\(drift\?\.waiting/);
    assert.match(drift, /A site owner can add them all at once: Setup, Site groups\./);
  });
});

describe('the guard: a site owner, the three groups, two requests', () => {
  const people = [person('a@x.com')];
  const roles = [role('a@x.com', 'Producer')];
  it('ensureuser and an add to each of the three groups pass', async () => {
    const s = await site();
    const sent = [];
    const send = onlyManagedGroups({ write: (...each) => { sent.push(each); return null; } }, [11, 12, 13], true);
    send('POST', '/web/ensureuser', { logonName: 'a@x.com' });
    for (const id of [11, 12, 13]) send('POST', `/web/sitegroups/getbyid(${id})/users`, { LoginName: 'x' });
    assert.equal(sent.length, 4);
    assert.ok(s);
  });
  const send = (owner = true) => onlyManagedGroups({ write: () => { throw new Error('It was sent.'); } }, [11, 12, 13], owner);
  it('another group\'s id is refused before sending', () => assert.throws(() => send()('POST', '/web/sitegroups/getbyid(3)/users', { LoginName: 'x' }), /Refused before sending/));
  it('the remove call is refused, for the three groups too', () => {
    assert.throws(() => send()('POST', '/web/sitegroups/getbyid(11)/users/removebyid(7)'), /Refused before sending/);
    assert.throws(() => send()('DELETE', '/web/sitegroups/getbyid(11)/users'), /Refused before sending/);
    assert.throws(() => send()('MERGE', '/web/sitegroups/getbyid(11)', {}), /Refused before sending/);
  });
  it('someone who does not own the site is refused every request', () => {
    assert.throws(() => send(false)('POST', '/web/ensureuser', { logonName: 'a@x.com' }), /site owner/);
    assert.throws(() => send(false)('POST', '/web/sitegroups/getbyid(11)/users', { LoginName: 'x' }), /site owner/);
  });
  it('a sign-in name that means everyone is refused', () => assert.throws(() => send()('POST', '/web/ensureuser', { logonName: 'c:0(.s|true' }), /Refused before sending/));
  it('the participants\' group is never among the ids: its id is refused on a real plan', async () => {
    const s = await site({ people, roles });
    const plan = await s.plan();
    const guard = onlyManagedGroups(s.api, plan.groups.map((group) => group.id), true);
    for (const title of ['PMS participants', 'PMS super admins', 'Site Owners', 'Site Members', 'Site Visitors']) {
      assert.throws(() => guard('POST', `/web/sitegroups/getbyid(${s.idOf(title)})/users`, { LoginName: 'x' }), /Refused before sending/, title);
    }
    assert.deepEqual(s.writes(), []);
  });
  it('without the typed words, or by someone who is not an owner, nothing is sent', async () => {
    const s = await site({ people, roles });
    const plan = await s.plan();
    s.fake.reset();
    assert.match((await add(s, plan, { typed: 'sync groups' })).words, /Type SYNC GROUPS/);
    assert.match((await add(s, { ...plan, owner: false })).words, /not a site owner/);
    assert.equal(s.fake.requests.length, 0);
  });
  it('ownership is read again at the add: a plan made by an owner does not carry it', async () => {
    let who = OWNER;
    const s = await site({ people, roles });
    const plan = await s.plan();
    const ds = { ...s.ds, readSignedInPerson: async () => ({ owner: who === null }) };
    const done = await addWaiting({ ...s.doors, dataService: ds }, s.titles, plan, { ...FAST, typed: SYNC_PHRASE });
    assert.match(done.words, /not a site owner/);
    assert.deepEqual(s.writes(), []);
  });
});
