// Prompt 74: who can open the participant page. Run: node --test scripts/test-participant-access.js (part of `npm test`).
//
// Setup's card on the mocked SharePoint (scripts/sharepoint-fake.js with `sitePermissions`): what it reads and says, the iPad accounts, the one add to
// PMS participants and the check of an account. The fake is an APPROXIMATION: the calls marked ASSUMED in lib/setup/participant-access.js and
// participant-access-tools.js have been answered by no real site (QA-TESTING.md, Prompt 74).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSharePointFake, domainClaim } from './sharepoint-fake.js';
import { siteApi } from '../migration/src/lib/setup/provision.js';
import { applyPermissions, permissionPlan, readPermissionState, GROUP_MATRIX, SECRET_LISTS } from '../migration/src/lib/setup/list-permissions.js';
import { MARKS, STAFF_GROUP, SUPER_ADMIN_IPAD, WRITTEN_LISTS, accessFindings, accessState, everyoneProblem, levelWord, neededWord, readParticipantAccess } from '../migration/src/lib/setup/participant-access.js';
import { addPhrase, addToParticipants, changeIpadAccounts, checkAccount, ipadPrincipal, ipadProblem, searchPrincipals, staffPrincipal, typedPrincipal } from '../migration/src/lib/setup/participant-access-tools.js';
import { IPAD_ACCOUNTS_ITEM, accountKey, accountsOfRow, accountsRowTitle, isIpadAccount, readIpadAccounts } from '../migration/src/lib/access/ipad-accounts.js';

const NOW = new Date('2026-12-19T12:00:00Z');
const FOLDER = '/sites/test/Shared Documents/PMS';
const IPAD = 'pmsipad@x.com';
const OWNER = { Id: 42, Title: 'Owner', Email: 'owner@x.com', LoginName: 'i:0e.t|adfs|owner', IsSiteAdmin: false };
const ACCESS = { person: { key: 'owner@x.com', email: 'owner@x.com', name: 'Owner' }, owner: true, legacy: false, user: null, assignments: [] };
const user = (id) => ({ id, email: id, fullName: id, status: 'Active' });
const role = (userKey, name) => ({ id: `${userKey}|${name}`, userKey, role: name, scopeType: 'global', clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '' });

let pages = 0;
/** A site after Apply, with DTTL Users known to the directory. `people` are the access lists' rows the card is handed. */
async function site({ sitePermissions = {}, apply = true, people = { users: [], assignments: [] } } = {}) {
  const fake = createSharePointFake({ sitePermissions: { domainGroups: [STAFF_GROUP], ...sitePermissions }, user: OWNER, directory: [{ name: 'PMS iPad', email: IPAD }, { name: 'Dana Staff', email: 'dana@x.com' }] });
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?participantaccess=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  const api = siteApi(ds);
  const titles = ds.sharePointListTitles();
  if (apply) {
    const done = await applyPermissions(api, permissionPlan(await readPermissionState(api.read, titles, FOLDER), titles), { titles, folder: FOLDER });
    assert.equal(done.ok, true, done.words);
  }
  const s = { fake, ds, api, titles, look: fake.permissions, people };
  s.snapshot = () => readParticipantAccess(api.read, titles, FOLDER, { people: async () => s.people });
  s.findings = async () => accessFindings(await s.snapshot(), titles, { now: NOW });
  s.doors = { api, dataService: ds, access: ACCESS };
  return s;
}
const writesOf = (fake) => fake.writes().map((entry) => `${entry.method} ${entry.path.replace(/^.*\/_api/, '')}`);
const words = (found) => found.map((each) => each.words).join(' | ');
const groupWrites = (fake) => writesOf(fake).filter((line) => /sitegroups|ensureuser/.test(line));

describe('the words of a level, and what the page needs', () => {
  it('None, Read, PMS add only, Contribute and Full Control, from the rights alone', () => {
    assert.equal(levelWord(0), 'None');
    assert.equal(levelWord(0x10000), 'None', 'Open alone reads no item');
    assert.equal(levelWord(138612833), 'Read');
    assert.equal(levelWord(196611), 'PMS add only');
    assert.equal(levelWord(1011030767), 'Contribute');
    assert.equal(levelWord(4294967295), 'Full Control');
    assert.equal(levelWord(1 | 4), 'Read and some changes');
  });
  it('the page writes five lists, reads the content and must not read the secret ones', () => {
    assert.deepEqual(WRITTEN_LISTS, ['sessions', 'tracks', 'qrtokens', 'uservisitlogs', 'responses']);
    for (const key of WRITTEN_LISTS) assert.equal(neededWord(key), 'Contribute');
    for (const key of [...SECRET_LISTS, 'brandtemplates']) assert.equal(neededWord(key), 'None', key);
    for (const key of ['clients', 'sections', 'questions', 'options', 'appsettings', 'visitorroster', 'logoLibrary', 'pages']) assert.equal(neededWord(key), 'Read', key);
    assert.equal(Object.keys(GROUP_MATRIX).every((key) => ['None', 'Read', 'Contribute'].includes(neededWord(key))), true);
  });
});

describe('names that mean everyone are refused by name', () => {
  it('Everyone, All Users, Authenticated users and the all-users claims', () => {
    for (const name of ['Everyone', 'everyone', 'All Users', 'All Users (windows)', 'Authenticated Users', 'NT AUTHORITY\\authenticated users', 'Everyone except external users', 'All Authenticated Users']) {
      assert.match(everyoneProblem({ name }) ?? '', new RegExp(`^"${name.replace(/[\\()]/g, '\\$&')}" means everyone`), name);
    }
    for (const login of ['c:0(.s|true', 'c:0!.s|windows', 'c:0!.s|forms:membership', 'c:0-.f|rolemanager|spo-grid-all-users/abc', 'c:0+.w|s-1-1-0', 'c:0+.w|s-1-5-11', 'NT AUTHORITY\\authenticated users']) {
      assert.ok(everyoneProblem({ name: 'Some group', login }), login);
    }
  });
  it('a named group and a person are not', () => {
    assert.equal(everyoneProblem({ name: STAFF_GROUP, login: domainClaim(STAFF_GROUP) }), null);
    assert.equal(everyoneProblem({ name: 'PMS iPad', login: 'i:0e.t|adfs|pmsipad' }), null);
    assert.equal(everyoneProblem({ name: 'Everyone Else Ltd', login: 'i:0e.t|adfs|everyone.else' }), null);
  });
});

describe('the iPad accounts\' item', () => {
  it('holds names in lower case, once each, as JSON in the Title', () => {
    assert.equal(accountsRowTitle(['PMSiPad@X.com', 'pmsipad@x.com', ' b@x.com ']), '["pmsipad@x.com","b@x.com"]');
    assert.deepEqual(accountsOfRow({ Title: '["A@x.com","a@x.com",7,""]' }), ['a@x.com']);
    for (const Title of [undefined, '', 'not json', '{"a":1}']) assert.deepEqual(accountsOfRow({ Title }), []);
    assert.deepEqual(accountsOfRow(null), []);
  });
  it('an account is named by its email, else its sign-in name, and found by either or by the claim\'s last part', () => {
    assert.equal(accountKey({ email: 'PMSiPad@x.com', loginName: 'i:0e.t|adfs|pmsipad' }), 'pmsipad@x.com');
    assert.equal(accountKey({ login: 'DOMAIN\\PMSiPad' }), 'domain\\pmsipad');
    assert.equal(isIpadAccount({ email: 'pmsipad@x.com' }, ['pmsipad@x.com']), true);
    assert.equal(isIpadAccount({ key: 'pmsipad@x.com', email: '' }, ['pmsipad@x.com']), true);
    assert.equal(isIpadAccount({ Email: '', LoginName: 'i:0#.w|domain\\pmsipad' }, ['domain\\pmsipad']), true);
    assert.equal(isIpadAccount({ email: 'dana@x.com', loginName: 'i:0e.t|adfs|dana' }, ['pmsipad@x.com']), false);
    assert.equal(isIpadAccount(null, ['pmsipad@x.com']), false);
    assert.equal(isIpadAccount({ email: 'pmsipad@x.com' }, []), false);
  });
});

describe('the card on a site after Apply (reads only)', () => {
  it('reads and writes nothing, and counts its requests', async () => {
    const s = await site();
    s.fake.reset();
    const snapshot = await s.snapshot();
    assert.deepEqual(writesOf(s.fake), [], 'the card sends no write');
    const gets = s.fake.requests.filter((entry) => entry.method === 'GET').length;
    assert.equal(snapshot.reads, gets, 'the count it shows is the requests it sent');
    // readPermissionState's 5 + the site's bindings + 2 a target + the groups' row; then Visitors and Members, eight groups' members, the iPad item.
    assert.equal(snapshot.reads, 5 + 1 + 2 * Object.keys(GROUP_MATRIX).length + 1 + 2 + 8 + 1);
  });

  it('DTTL Users out: the group is there and empty, the answer is No', async () => {
    const s = await site();
    const found = await s.findings();
    assert.equal(found.group.present, true);
    assert.equal(found.group.mark, 'look');
    assert.match(found.group.words, /"PMS participants" is empty/);
    assert.equal(found.staff.inGroup, false);
    assert.match(found.staff.words, /^No: DTTL Users is not in "PMS participants"/);
    assert.equal(found.staff.word, MARKS.look, 'the mark is a word, not a colour alone');
    assert.equal(found.isOwner, true);
  });

  it('DTTL Users in: shown as a group by its name, not as a number of people', async () => {
    const s = await site();
    s.look.addGroupMember('PMS participants', STAFF_GROUP);
    s.look.addMembers('PMS participants', [IPAD]);
    const found = await s.findings();
    assert.equal(found.staff.inGroup, true);
    assert.match(found.staff.words, /^Yes: DTTL Users is in "PMS participants", as a group\./);
    assert.deepEqual(found.group.groups, [STAFF_GROUP]);
    assert.deepEqual(found.group.people, [IPAD]);
    assert.equal(found.group.words, `"PMS participants" holds the group DTTL Users and 1 account (${IPAD}).`);
  });

  it('every list holds what the page needs: no mismatch', async () => {
    const s = await site();
    const found = await s.findings();
    assert.equal(found.mismatches, 0, words(found.lists.filter((each) => !each.ok)));
    const by = Object.fromEntries(found.lists.map((each) => [each.key, each]));
    assert.equal(by.responses.holds, 'Contribute');
    assert.equal(by.clients.holds, 'Read');
    assert.equal(by.users.holds, 'None');
    assert.equal(by.pages.title, "The pages' folder");
    assert.equal(found.lists.length, Object.keys(GROUP_MATRIX).length);
  });

  it('a mismatch of a list\'s level is a finding', async () => {
    const s = await site();
    const group = s.look.group('PMS participants').Id;
    const read = s.look.level('Read').Id;
    const contribute = s.look.level('Contribute').Id;
    const answers = `/web/lists/getbytitle('${encodeURIComponent(s.titles.responses)}')/roleassignments`;
    await s.api.write('POST', `${answers}/removeroleassignment(principalid=${group},roledefid=${contribute})`);
    await s.api.write('POST', `${answers}/addroleassignment(principalid=${group},roledefid=${read})`);
    const users = `/web/lists/getbytitle('${encodeURIComponent(s.titles.users)}')/roleassignments`;
    await s.api.write('POST', `${users}/addroleassignment(principalid=${group},roledefid=${read})`);
    const found = await s.findings();
    assert.equal(found.mismatches, 2);
    const by = Object.fromEntries(found.lists.map((each) => [each.key, each]));
    assert.equal(by.responses.words, `${s.titles.responses}: "PMS participants" holds Read; the participant page needs Contribute.`);
    assert.equal(by.responses.mark, 'stop');
    assert.equal(by.users.words, `${s.titles.users}: "PMS participants" holds Read; its members must not read this list.`);
    assert.equal(accessState(found), 'attention');
  });

  it('Visitors holding List Permission on the site: said in a sentence, and worse while a secret list inherits', async () => {
    const after = await site();
    const kept = (await after.findings()).site;
    // (After Apply no list inherits; Visitors' Read was copied onto each list, which Apply removes nothing of.)
    assert.match(words(kept), /The site's Visitors group, "Site Visitors", holds Read on the site, which includes List Permission: its members read any list that inherits the site's permissions \(none of the secret lists does now\)\./);
    assert.match(words(kept), /"Site Visitors" still holds a level on .*PMSUsers.*\(Apply keeps what was there\): its members read them\./);
    assert.doesNotMatch(words(kept), /delete|remove/i, 'nothing is suggested for deletion');

    const before = await site({ apply: false });
    const found = await before.findings();
    const visitors = found.site.find((each) => /Visitors group/.test(each.words));
    assert.equal(visitors.mark, 'stop');
    assert.match(visitors.words, /its members read .*PMSAdminUsers.*, which still inherit the site's permissions\./);
    assert.equal(found.group.present, false);
    assert.match(found.group.words, /is not on this site yet: a site owner presses Apply/);
    assert.equal(found.lists.every((each) => !each.ok), true, 'every list still inherits: each is a finding');
  });

  it('DTTL Users shared with the site through Visitors is said, and so is anyone who means everyone', async () => {
    const s = await site({ sitePermissions: { domainGroups: [STAFF_GROUP, 'Everyone'] } });
    s.look.addGroupMember('Site Visitors', STAFF_GROUP);
    s.look.addGroupMember('PMS participants', 'Everyone');
    const found = await s.findings();
    assert.match(words(found.site), /DTTL Users is in "Site Visitors": every member of DTTL Users has what that group has on the site, which is more than the participant page needs\./);
    const everyone = found.site.find((each) => /"Everyone" is in "PMS participants"/.test(each.words));
    assert.equal(everyone.mark, 'stop');
  });

  it('a site whose own groups give nothing says so', async () => {
    const s = await site();
    const snapshot = await s.snapshot();
    snapshot.state.site = snapshot.state.site.filter((binding) => !/Visitors|Members/.test(binding.title));
    for (const key of SECRET_LISTS) snapshot.state.targets[key].bindings = snapshot.state.targets[key].bindings.filter((binding) => !/Visitors|Members/.test(binding.title));
    const found = accessFindings(snapshot, s.titles, { now: NOW });
    assert.deepEqual(found.site.map((each) => each.mark), ['ok']);
  });
});

describe('the iPad accounts (Phase 2)', () => {
  async function named(s, principal = { login: `i:0#.f|membership|${IPAD}`, name: 'PMS iPad', email: IPAD }) {
    const done = await changeIpadAccounts(s.doors, await s.snapshot(), s.titles, { add: principal, now: NOW });
    assert.equal(done.ok, true, done.words);
    return done;
  }
  const ipad = async (s) => (await s.findings()).ipads[0];

  it('Add an iPad account writes the item with a key of its own and one audit line; Remove takes the name out', async () => {
    const s = await site();
    s.fake.reset();
    const done = await named(s);
    assert.deepEqual(done.keys, [IPAD]);
    const sent = writesOf(s.fake);
    assert.equal(sent.length, 2, sent.join('\n'));
    assert.match(sent[0], /^POST \/web\/lists\/getbytitle\('.*AppSettings'\)\/items$/);
    const item = s.fake.lists.get('appsettings').find((row) => row.AppId === IPAD_ACCOUNTS_ITEM);
    assert.equal(item.Title, `["${IPAD}"]`);
    const audit = s.fake.lists.get('auditlog').at(-1);
    assert.equal(audit.Action, 'settings');
    assert.equal(audit.TargetUser, IPAD);
    assert.equal(audit.Detail, 'iPad account named');
    assert.deepEqual(groupWrites(s.fake), [], 'naming an account changes no group');
    assert.deepEqual(await readIpadAccounts(s.ds), [IPAD], 'the admin page reads the same item');

    const second = await changeIpadAccounts(s.doors, await s.snapshot(), s.titles, { add: { login: 'x', name: 'PMS iPad', email: IPAD }, now: NOW });
    assert.deepEqual([second.ok, second.words], [false, 'This account is named already.']);
    const gone = await changeIpadAccounts(s.doors, await s.snapshot(), s.titles, { remove: IPAD, now: NOW });
    assert.equal(gone.ok, true);
    assert.deepEqual(gone.keys, []);
    assert.equal(s.fake.lists.get('appsettings').find((row) => row.AppId === IPAD_ACCOUNTS_ITEM).Title, '[]');
    assert.equal(s.fake.lists.get('auditlog').at(-1).Detail, 'iPad account no longer named');
  });

  it('none of these: in PMS participants only, it is OK', async () => {
    const s = await site();
    await named(s);
    s.look.addMembers('PMS participants', [IPAD]);
    const found = await ipad(s);
    assert.equal(found.ok, true, words(found.problems));
    assert.equal(found.problems[0].words, 'In "PMS participants" only: no other PMS group, not a site owner, no row in People and no role.');
    assert.equal(found.login, 'i:0e.t|adfs|pmsipad');
  });

  it('not in PMS participants yet: the page does not open for it', async () => {
    const s = await site();
    await named(s);
    const found = await ipad(s);
    assert.equal(found.ok, false);
    assert.match(words(found.problems), /It is not in "PMS participants": the participant page does not open for it\./);
  });

  it('one in PMS staff', async () => {
    const s = await site();
    await named(s);
    s.look.addMembers('PMS participants', [IPAD]);
    s.look.addMembers('PMS staff', [IPAD]);
    const found = await ipad(s);
    assert.match(words(found.problems), /It is in "PMS staff": an iPad account is in "PMS participants" only\./);
    assert.equal(found.problems.every((each) => each.mark === 'stop'), true);
    assert.doesNotMatch(words(found.problems), /can change access/);
  });

  it('one with a role row', async () => {
    const s = await site();
    await named(s);
    s.look.addMembers('PMS participants', [IPAD]);
    s.people = { users: [user(IPAD)], assignments: [role(IPAD, 'Producer')] };
    const found = await ipad(s);
    assert.match(words(found.problems), /It has a row in PMSUsers and 1 role: the admin page could open for it\. An iPad account has no row and no role\./);
  });

  it('one that is also a Super admin: red, and the sentence', async () => {
    const s = await site();
    await named(s);
    s.look.addMembers('PMS participants', [IPAD]);
    s.people = { users: [user(IPAD)], assignments: [role(IPAD, 'Super admin')] };
    const found = await ipad(s);
    assert.equal(found.problems[0].words, SUPER_ADMIN_IPAD);
    assert.equal(SUPER_ADMIN_IPAD, 'This account can change access. Use a dedicated account.');
    assert.equal(found.problems[0].mark, 'stop');
    assert.equal(found.problems[0].word, 'Stop');
  });

  it('a Super admin, a site owner or a group is never named; a list of names too long is refused', async () => {
    const s = await site();
    s.look.addMembers('Site Owners', ['boss@x.com']);
    s.look.addMembers('PMS super admins', ['chief@x.com']);
    const snapshot = await s.snapshot();
    const person = (email) => ({ login: `i:0#.f|membership|${email}`, name: email, email });
    for (const [principal, supers] of [[person('boss@x.com'), []], [person('chief@x.com'), []], [person('sa@x.com'), [{ id: 'sa@x.com' }]]]) {
      assert.equal(ipadProblem(snapshot, principal, { supers }), `${SUPER_ADMIN_IPAD} It is not named as an iPad account.`);
    }
    assert.equal(ipadProblem(snapshot, { login: domainClaim(STAFF_GROUP), name: STAFF_GROUP, group: true }), 'An iPad account is one account, not a group.');
    assert.match(ipadProblem(snapshot, { login: 'c:0(.s|true', name: 'Everyone' }), /means everyone/);
    assert.equal(ipadProblem(snapshot, { login: '', name: '' }), 'Choose an account first.');
    const full = { ...snapshot, ipads: Array.from({ length: 9 }, (_, at) => `pms-ipad-room-${at}@deloitte.com`) };
    assert.match(ipadProblem(full, person('one-more-account@deloitte.com')), /at most 255 characters of names/);
    s.fake.reset();
    const refused = await changeIpadAccounts(s.doors, snapshot, s.titles, { add: person('boss@x.com'), now: NOW });
    assert.equal(refused.ok, false);
    assert.deepEqual(writesOf(s.fake), [], 'a refusal sends nothing');
  });

  it('only a site owner names one', async () => {
    const s = await site({ sitePermissions: { domainGroups: [STAFF_GROUP], runningIsOwner: false }, apply: false });
    s.fake.reset();
    const done = await changeIpadAccounts(s.doors, await s.snapshot(), s.titles, { add: { login: 'a', name: 'PMS iPad', email: IPAD }, now: NOW });
    assert.equal(done.ok, false);
    assert.match(done.words, /your account is not a site owner/);
    assert.deepEqual(writesOf(s.fake), []);
  });
});

describe('add to PMS participants (Phase 3, the one write)', () => {
  const staff = { login: domainClaim(STAFF_GROUP), name: STAFF_GROUP, group: true };

  it('adds the named group to PMS participants: ensureuser, the add, one audit line, and its undo', async () => {
    const s = await site();
    const snapshot = await s.snapshot();
    assert.equal(addPhrase(snapshot), 'PMS participants');
    s.fake.reset();
    const done = await addToParticipants(s.doors, snapshot, staff, { typed: 'PMS participants', now: NOW });
    assert.equal(done.ok, true, done.words);
    const id = s.look.group('PMS participants').Id;
    assert.deepEqual(groupWrites(s.fake), ['POST /web/ensureuser', `POST /web/sitegroups/getbyid(${id})/users`]);
    const member = s.look.group('PMS participants').users.find((each) => each.Title === STAFF_GROUP);
    assert.ok(member, 'DTTL Users is a member');
    assert.equal(done.undo, `POST /web/sitegroups/getbyid(${id})/users/removebyid(${member.Id})`);
    assert.equal(done.words, 'Added DTTL Users to "PMS participants". Nobody was removed from anything.');
    const audit = s.fake.lists.get('auditlog').at(-1);
    assert.deepEqual([audit.Action, audit.TargetUser, audit.Detail], ['site-add', STAFF_GROUP, 'PMS participants']);
    assert.equal((await s.findings()).staff.inGroup, true);
    // (the undo, sent as printed, takes it back)
    await s.api.write('POST', done.undo.replace(/^POST /, ''));
    assert.equal((await s.findings()).staff.inGroup, false);
  });

  it('a request for any other group id is refused before it is sent', async () => {
    const s = await site();
    const snapshot = await s.snapshot();
    s.fake.reset();
    for (const title of ['PMS staff', 'PMS access managers', 'PMS leadership', 'PMS super admins', 'Site Owners', 'Site Members', 'Site Visitors']) {
      const done = await addToParticipants(s.doors, snapshot, staff, { typed: 'PMS participants', groupId: s.look.group(title).Id, now: NOW });
      assert.deepEqual([done.ok, done.words], [false, 'Refused before sending: this button adds to "PMS participants" only, never to another group.'], title);
    }
    assert.deepEqual(s.fake.requests.length, 0, 'not one request, read or write');
    for (const title of ['PMS staff', 'Site Visitors']) assert.equal(s.look.group(title).users.some((each) => each.Title === STAFF_GROUP), false);
  });

  it('Everyone and the all-users claims are refused by name, before anything is sent', async () => {
    const s = await site();
    const snapshot = await s.snapshot();
    s.fake.reset();
    for (const principal of [{ login: 'Everyone', name: 'Everyone' }, { login: 'c:0(.s|true', name: 'Everyone', group: true }, { login: 'All Users', name: 'All Users' }, { login: 'c:0!.s|windows', name: 'All Users (windows)' }, { login: 'NT AUTHORITY\\authenticated users', name: 'Authenticated users' }]) {
      const done = await addToParticipants(s.doors, snapshot, principal, { typed: 'PMS participants', now: NOW });
      assert.equal(done.ok, false);
      assert.match(done.words, /^Refused before sending: ".+" means everyone who can sign in\. This app never adds it to a group/);
    }
    assert.equal(s.fake.requests.length, 0);
  });

  it('a typed name the site resolves to everyone is added to no group', async () => {
    const s = await site({ sitePermissions: { domainGroups: [STAFF_GROUP, 'Everyone'] } });
    const snapshot = await s.snapshot();
    s.fake.reset();
    // (a name that hides it: the site's answer is what is checked)
    const done = await addToParticipants(s.doors, snapshot, { login: domainClaim('Everyone'), name: 'The firm' }, { typed: 'PMS participants', now: NOW });
    assert.equal(done.ok, false);
    assert.match(done.words, /^Stopped: "Everyone" means everyone/);
    assert.deepEqual(groupWrites(s.fake), ['POST /web/ensureuser']);
    assert.equal(s.look.group('PMS participants').users.length, 0);
  });

  it('the typed confirmation, a site owner, and SharePoint\'s own leave to change the group', async () => {
    const s = await site();
    const snapshot = await s.snapshot();
    s.fake.reset();
    for (const typed of ['', 'pms participants', 'PMS participants ', 'PMS staff']) {
      const done = await addToParticipants(s.doors, snapshot, staff, { typed, now: NOW });
      assert.deepEqual([done.ok, done.words], [false, 'Type PMS participants to go on.']);
    }
    const notOwner = await addToParticipants(s.doors, { ...snapshot, state: { ...snapshot.state, keepsFullControl: false } }, staff, { typed: 'PMS participants', now: NOW });
    assert.match(notOwner.words, /your account is not a site owner/);
    assert.equal(s.fake.requests.length, 0);
    s.look.refuseEdits('PMS participants');
    const refused = await addToParticipants(s.doors, snapshot, staff, { typed: 'PMS participants', now: NOW });
    assert.match(refused.words, /SharePoint does not let your account change who is in "PMS participants"/);
    assert.deepEqual(writesOf(s.fake), []);
  });

  it('before Apply there is no group to add to', async () => {
    const s = await site({ apply: false });
    const done = await addToParticipants(s.doors, await s.snapshot(), staff, { typed: 'PMS participants', now: NOW });
    assert.match(done.words, /the group "PMS participants" is not on this site yet/);
  });

  it('a copy with a list prefix adds to its own group, by its own name', async () => {
    assert.match(readFileSync(new URL('../migration/src/lib/setup/participant-access-tools.js', import.meta.url), 'utf8'), /export const addPhrase = \(snapshot\) => snapshot\.state\.names\.participants;/);
  });
});

describe('finding an account or a group', () => {
  it('the people search, asked for every kind, finds the directory group and people', async () => {
    const s = await site();
    s.fake.reset();
    const found = await searchPrincipals(s.ds.sendToSharePoint, 'dttl');
    assert.deepEqual(found, [{ key: domainClaim(STAFF_GROUP), login: domainClaim(STAFF_GROUP), name: STAFF_GROUP, email: '', group: true }]);
    const people = await searchPrincipals(s.ds.sendToSharePoint, 'ipad');
    assert.deepEqual(people, [{ key: `i:0#.f|membership|${IPAD}`, login: `i:0#.f|membership|${IPAD}`, name: 'PMS iPad', email: IPAD, group: false }]);
    assert.deepEqual(await searchPrincipals(s.ds.sendToSharePoint, 'zzz'), []);
  });
  it('a name typed by hand is taken as it is', () => {
    assert.deepEqual(typedPrincipal(' DTTL Users '), { login: 'DTTL Users', name: 'DTTL Users', email: '' });
    assert.deepEqual(typedPrincipal('PMSiPad@x.com'), { login: 'PMSiPad@x.com', name: 'PMSiPad@x.com', email: 'pmsipad@x.com' });
  });
});

describe('check what this account can do (Phase 4, reads only)', () => {
  it('a member of DTTL Users: opens the site, writes an answer, reaches no secret list', async () => {
    const s = await site();
    s.look.addGroupMember('PMS participants', STAFF_GROUP);
    s.look.joinDomain(STAFF_GROUP, 'dana@x.com');
    const snapshot = await s.snapshot();
    s.fake.reset();
    const found = await checkAccount(s.api.read, snapshot, { login: 'i:0e.t|adfs|dana', name: 'Dana Staff', email: 'dana@x.com' }, s.titles);
    assert.equal(found.how, 'effective');
    assert.deepEqual(writesOf(s.fake), []);
    assert.equal(found.reads, 1 + Object.keys(GROUP_MATRIX).length, 'one request for the site and one a list');
    assert.equal(s.fake.requests.length, found.reads);
    assert.equal(s.fake.requests.every((entry) => /getusereffectivepermissions\(@u\)/.test(entry.path)), true);
    assert.deepEqual(found.lines, [
      'Can open the site: yes.',
      'Reaches the secret lists: no.',
      `Can write an answer (Contribute on ${['sessions', 'tracks', 'qrtokens', 'uservisitlogs'].map((key) => s.titles[key]).join(', ')} and ${s.titles.responses}): yes.`,
    ]);
    assert.equal(found.asParticipant, true);
    assert.equal(found.rows.find((row) => row.key === 'users').can, 'None');
  });

  it('a person the site\'s Visitors still give Read: reaches the secret lists, said in capitals', async () => {
    const s = await site();
    s.look.addMembers('Site Visitors', ['vera@x.com']);
    const found = await checkAccount(s.api.read, await s.snapshot(), { login: 'i:0e.t|adfs|vera', name: 'Vera', email: 'vera@x.com' }, s.titles);
    assert.match(found.lines[1], /^Reaches the secret lists: YES \(.*PMSAdminUsers/);
    assert.equal(found.lines[2].endsWith('no.'), true);
    assert.equal(found.asParticipant, false);
  });

  it('the iPad account, by the sign-in name the card read', async () => {
    const s = await site();
    s.look.addMembers('PMS participants', [IPAD]);
    const snapshot = { ...await s.snapshot(), ipads: [IPAD] };
    const principal = ipadPrincipal(snapshot, IPAD);
    assert.deepEqual(principal, { login: 'i:0e.t|adfs|pmsipad', name: IPAD, email: IPAD });
    assert.equal((await checkAccount(s.api.read, snapshot, principal, s.titles)).asParticipant, true);
    assert.deepEqual(ipadPrincipal(snapshot, 'other@x.com'), { login: 'other@x.com', name: 'other@x.com', email: 'other@x.com' });
  });

  it('a group is worked out from the role assignments, and says so', async () => {
    const s = await site();
    s.look.addGroupMember('PMS participants', STAFF_GROUP);
    const snapshot = await s.snapshot();
    s.fake.reset();
    const principal = staffPrincipal(snapshot);
    assert.deepEqual(principal, { login: domainClaim(STAFF_GROUP), name: STAFF_GROUP, group: true });
    const found = await checkAccount(s.api.read, snapshot, principal, s.titles);
    assert.equal(found.how, 'worked-out');
    assert.equal(s.fake.requests.length, 0, 'nothing more is asked');
    assert.match(found.note, /DTTL Users is a group: SharePoint answers what a person can do, not a group\./);
    assert.equal(found.asParticipant, true);
    assert.equal(found.lines[1], 'Reaches the secret lists: no.');
  });

  it('a farm that refuses the call says so in words and still answers, from the role assignments', async () => {
    const s = await site({ sitePermissions: { domainGroups: [STAFF_GROUP], effectiveRefused: true } });
    s.look.addMembers('PMS participants', [IPAD]);
    const snapshot = await s.snapshot();
    s.fake.reset();
    const found = await checkAccount(s.api.read, snapshot, { login: 'i:0e.t|adfs|pmsipad', name: 'PMS iPad', email: IPAD }, s.titles);
    assert.equal(found.how, 'worked-out');
    assert.equal(found.reads, 1, 'the first refusal ends the asking');
    assert.match(found.note, /^SharePoint did not answer the effective-permissions call for this account \(403: Access denied/);
    assert.match(found.note, /cannot see a directory group it belongs to/);
    assert.equal(found.asParticipant, true);
  });
});

describe('a reload keeps nothing the card needs', () => {
  it('the rules hold no state: two readings of the same site are equal, and the modules keep nothing in a browser store', async () => {
    const s = await site();
    s.look.addGroupMember('PMS participants', STAFF_GROUP);
    assert.deepEqual(await s.findings(), await s.findings());
    for (const file of ['lib/setup/participant-access.js', 'lib/setup/participant-access-tools.js', 'lib/access/ipad-accounts.js', 'setup/ParticipantAccessCard.svelte']) {
      const source = readFileSync(new URL(`../migration/src/${file}`, import.meta.url), 'utf8');
      assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|document\.cookie/, file);
      if (file.endsWith('.js')) assert.doesNotMatch(source, /^let /m, `${file} keeps no variable between calls`);
    }
  });
});

describe('the box and the document say the same', () => {
  it('docs/SHAREPOINT.md holds every sentence of "What everyone in this group can do" and of its options', async () => {
    const { groupCanWords } = await import('../migration/src/lib/setup/participant-access.js');
    const ds = await import('../migration/src/lib/data/dataService.js?boxwords=1');
    ds.configure({ baseUrl: '/api' }); // (no prefix: the lists' own titles, as the document names them)
    const box = groupCanWords(ds.sharePointListTitles());
    const doc = readFileSync(new URL('../docs/SHAREPOINT.md', import.meta.url), 'utf8');
    assert.match(doc, new RegExp(`^### ${box.title}$`, 'm'));
    assert.equal(box.lines.length, 5);
    assert.equal(box.options.length, 3);
    for (const sentence of [...box.lines, ...box.options]) assert.ok(doc.includes(`- ${sentence}\n`), `docs/SHAREPOINT.md lacks: ${sentence}`);
  });
});
