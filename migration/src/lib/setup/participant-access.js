// Who can open the participant page (Prompt 74): Setup's card of that name, as plain rules. People reach the participant page as members of the
// site group PMS participants (decision E1: the firm's staff by their directory group being a member of it; decision E2: the guests' iPads by a
// dedicated account that is in that group and nothing else). This file READS what the site says and puts it in words: who is in the group, whether
// the staff's group is, what the site's Visitors and Members groups would give on a list that still inherits, what PMS participants hold on each
// list against what the page needs, and what is wrong with each named iPad account. It changes nothing; the two small writes are
// participant-access-tools.js's.
//
// Proven on PCOE (3 and 4 Nov 2026, QA items 302 and 303): the site's groups, a group's members, the role assignments of the site, of a list and of
// the pages' folder, HasUniqueRoleAssignments, the owners' group, the settings list's item by its AppId. ASSUMED until the real site answers
// (QA-TESTING.md, Prompt 74): `/web/AssociatedVisitorGroup` and `/web/AssociatedMemberGroup`, and that a member read with `PrincipalType` in its
// $select says 4 for a directory group. Plain JS with no DOM; only the Setup page imports it.
import { superAdmins } from '../access/grants.js';
import { accountsOfRow, ipadAccountsAddress, isIpadAccount } from '../access/ipad-accounts.js';
import { ADD_ONLY_LEVEL, results } from './list-permissions-check.js';
import { GROUP_MATRIX, SECRET_LISTS, SITE_ENTRY_LEVEL, matrixKeys, readPermissionState } from './list-permissions.js';

/** The firm's directory group whose members are the staff (decision E1). ASSUMED: the name the site's people picker shows for it. */
export const STAFF_GROUP = 'DTTL Users';
/** The five lists the participant page writes. */
export const WRITTEN_LISTS = Object.freeze(Object.keys(GROUP_MATRIX).filter((key) => GROUP_MATRIX[key].participants === 'contribute'));
/** A finding's mark, said in a word beside its sign: never colour alone. */
export const MARKS = Object.freeze({ ok: 'OK', look: 'Look', stop: 'Stop' });
/** The groups whose members the card reads, by key: the five of this copy, then the site's own three. */
const PMS_KEYS = Object.freeze(['participants', 'superadmins', 'staff', 'managers', 'leadership']);
const PAGES_WORDS = "The pages' folder";

const lower = (value) => String(value ?? '').trim().toLowerCase();
const nextOf = (data) => data?.__next ?? data?.['odata.nextLink'] ?? null;
const joined = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const titleOf = (titles, key) => (key === 'pages' ? PAGES_WORDS : titles[key] ?? key);

// SP.PermissionKind, as bits of BasePermissions.Low: View Items 1, Add Items 2, Edit Items 4, Delete Items 8; Manage Permissions 0x2000000 (which Contribute and Edit lack).
const VIEW = 1; const ADD = 2; const EDIT = 4; const DELETE = 8; const PERMISSIONS = 0x2000000;
/** Every right to a list or its items (bits 0 to 11), which the site entry level has none of. */
const LIST_BITS = 0xfff;

/**
 * What a set of rights lets an account do with a list, in the words of the matrix: None, Read, PMS add only, Contribute, or Full Control.
 * @param {number} low BasePermissions.Low
 */
export function levelWord(low) {
  const bits = Number(low) >>> 0;
  if (!(bits & VIEW)) return 'None';
  if (bits & PERMISSIONS) return 'Full Control';
  const writes = [ADD, EDIT, DELETE].filter((bit) => bits & bit).length;
  if (writes === 3) return 'Contribute';
  if (writes === 0) return 'Read';
  return (bits & ADD) && writes === 1 ? ADD_ONLY_LEVEL : 'Read and some changes';
}
const NEEDS = Object.freeze({ read: 'Read', contribute: 'Contribute' });
/** What the participant page needs of a list: Contribute on the five it writes, Read on the content, None on the rest. @param {string} key */
export const neededWord = (key) => NEEDS[GROUP_MATRIX[key]?.participants] ?? 'None';

const maskOf = (levels) => levels.reduce((sum, level) => (sum | (Number(level?.BasePermissions?.Low ?? 0) >>> 0)) >>> 0, 0);
/** The rights one principal holds in a list's (or the site's) role assignments, as read. */
const heldBy = (bindings, id) => maskOf((bindings ?? []).filter((binding) => binding.principalId === id).flatMap((binding) => binding.levels));

/** Every member of a group, a page at a time. `PrincipalType` 4 is a directory group (ASSUMED), 8 a SharePoint group; a person is 1. */
async function membersOf(read, id) {
  const members = [];
  for (let address = `/web/sitegroups/getbyid(${id})/users?$select=Id,Title,Email,LoginName,PrincipalType&$top=500`; address;) {
    const data = await read(address);
    members.push(...results(data));
    address = nextOf(data);
  }
  return members;
}

/**
 * Everything the card needs, by reads alone, one at a time: the permission state Apply plans from (lib/setup/list-permissions.js), the site's
 * Visitors and Members groups, the members of the five PMS groups and of the site's three, the iPad accounts' item, and (handed in) the people
 * and their roles. `reads` counts the requests.
 * @param {(resource: string) => Promise<any>} read one GET that throws on a refusal (siteApi().read)
 * @param {Record<string, string>} titles @param {string} folder the server-relative address of the folder the pages are in
 * @param {{ people?: () => Promise<{ users: any[], assignments: any[] }> }} [options] the people and their roles (the access lists, read whole)
 */
export async function readParticipantAccess(read, titles, folder, { people } = {}) {
  let reads = 0;
  const counted = (resource) => { reads += 1; return read(resource); };
  const state = await readPermissionState(counted, titles, folder);
  const optional = async (resource) => { try { return await counted(resource); } catch (cause) { return { refused: `${cause.status ?? 'no answer'}: ${cause.message}` }; } };
  const [visitors, membersGroup] = [await optional('/web/AssociatedVisitorGroup?$select=Id,Title'), await optional('/web/AssociatedMemberGroup?$select=Id,Title')];
  const groups = {};
  for (const key of PMS_KEYS) groups[key] = state.groups.find((group) => lower(group.Title) === lower(state.names[key])) ?? null;
  Object.assign(groups, { owners: state.owners ?? null, visitors: visitors?.Id ? visitors : null, members: membersGroup?.Id ? membersGroup : null });
  const members = {};
  const unread = [];
  for (const [key, group] of Object.entries(groups)) {
    if (!group?.Id) continue;
    try { members[key] = await membersOf(counted, group.Id); } catch (cause) { unread.push(`${group.Title} (${cause.status ?? 'no answer'}: ${cause.message})`); }
  }
  let ipads = [];
  try { ipads = accountsOfRow(results(await counted(ipadAccountsAddress(titles)))[0]); } catch (cause) { if (cause.status !== 404) throw cause; }
  let rows = { users: [], assignments: [], unread: '' };
  if (people) {
    try { rows = { ...await people(), unread: '' }; } catch (cause) { rows = { users: [], assignments: [], unread: `${cause.status ?? 'no answer'}: ${cause.message}` }; }
  }
  return {
    state, groups, members, unread, ipads, users: rows.users, assignments: rows.assignments, peopleUnread: rows.unread,
    refused: [visitors, membersGroup].map((each) => each?.refused).filter(Boolean), reads,
  };
}

/** A member as the card names it. */
const isGroup = (member) => Number(member?.PrincipalType) === 4 || Number(member?.PrincipalType) === 8;
const nameOf = (member) => String(member?.Title || member?.Email || member?.LoginName || 'someone');

// ---- Names that are never offered ----------------------------------------------------------------------------------------------------------------

const ALL_NAMES = /^(everyone|everyone except external users|all users|all users \(.*\)|authenticated users|all authenticated users|nt authority\\authenticated users|domain users)$/i;
/** The claims that mean "everyone who can sign in" (`c:0(.s|true`, `c:0!.s|...`, a role provider's all users), and Windows' own Everyone and Authenticated Users. */
const ALL_LOGINS = /^c:0\(\.s\|true|^c:0!\.s\||^c:0-\.f\|rolemanager\||spo-grid-all-users|^nt authority\\authenticated users$|\|s-1-1-0$|\|s-1-5-11$|^s-1-1-0$|^s-1-5-11$/i;

/**
 * Whether a name or a sign-in name means everyone, and so is never put in a group by this app: the words that refuse it, by its name, or null.
 * @param {{ name?: string, login?: string }} principal
 */
export function everyoneProblem({ name = '', login = '' } = {}) {
  const said = [name, login].map((each) => String(each ?? '').trim()).find((each) => ALL_NAMES.test(each) || ALL_LOGINS.test(each));
  return said ? `"${said}" means everyone who can sign in. This app never adds it to a group: name the people's own group (${STAFF_GROUP}), or a person.` : null;
}

// ---- The findings ---------------------------------------------------------------------------------------------------------------------------------

const finding = (mark, words) => ({ mark, word: MARKS[mark], words });

/** 1. The group and who is in it: people by name and count, a group inside it by its name. */
function groupFinding(snapshot) {
  const title = snapshot.state.names.participants;
  if (!snapshot.groups.participants) return { present: false, title, people: [], groups: [], ...finding('stop', `The group "${title}" is not on this site yet: a site owner presses Apply (Admins, Site groups and permissions) first.`) };
  const all = snapshot.members.participants;
  if (!all) return { present: true, title, people: [], groups: [], ...finding('look', `The members of "${title}" could not be read: ${snapshot.unread.join('; ')}`) };
  const groups = all.filter(isGroup).map(nameOf);
  const people = all.filter((member) => !isGroup(member)).map(nameOf);
  const parts = [groups.length ? `the ${groups.length === 1 ? 'group' : 'groups'} ${joined(groups)}` : '', people.length ? `${plural(people.length, 'account')} (${joined(people)})` : ''].filter(Boolean);
  return { present: true, title, people, groups, ...finding(all.length ? 'ok' : 'look', all.length ? `"${title}" holds ${joined(parts)}.` : `"${title}" is empty: nobody opens the participant page through it yet.`) };
}

/** 2. Whether the staff's group is in it: the first thing the owner wants to see. */
function staffFinding(snapshot) {
  const title = snapshot.state.names.participants;
  const inside = (snapshot.members.participants ?? []).some((member) => lower(member.Title) === lower(STAFF_GROUP));
  return { inGroup: inside, ...finding(inside ? 'ok' : 'look', inside ? `Yes: ${STAFF_GROUP} is in "${title}", as a group.` : `No: ${STAFF_GROUP} is not in "${title}". Staff who open the participant link themselves are refused, or get in another way (below).`) };
}

/** 3. What the site's own groups would give, and anyone who means everyone. One sentence a finding; nothing is suggested for deletion. */
function siteFindings(snapshot, titles) {
  const found = [];
  const { state } = snapshot;
  const inheriting = SECRET_LISTS.filter((key) => state.targets[key] && !state.targets[key].missing && !state.targets[key].unique).map((key) => titles[key]);
  for (const [key, what] of [['visitors', 'Visitors'], ['members', 'Members']]) {
    const group = snapshot.groups[key];
    if (!group) continue;
    const levels = state.site.filter((binding) => binding.principalId === group.Id).flatMap((binding) => binding.levels);
    if (maskOf(levels) & LIST_BITS) {
      found.push(finding(inheriting.length ? 'stop' : 'look', `The site's ${what} group, "${group.Title}", holds ${joined(levels.map((level) => level.Name))} on the site, which includes List Permission: its members read ${inheriting.length ? `${joined(inheriting)}, which still ${inheriting.length === 1 ? 'inherits' : 'inherit'} the site's permissions` : 'any list that inherits the site\'s permissions (none of the secret lists does now)'}.`));
    }
    const kept = SECRET_LISTS.filter((list) => state.targets[list]?.unique && heldBy(state.targets[list].bindings, group.Id) & VIEW).map((list) => titles[list]);
    if (kept.length) found.push(finding('look', `"${group.Title}" still holds a level on ${joined(kept)} (Apply keeps what was there): its members read ${kept.length === 1 ? 'it' : 'them'}.`));
    for (const member of snapshot.members[key] ?? []) {
      if (lower(member.Title) === lower(STAFF_GROUP)) found.push(finding('look', `${STAFF_GROUP} is in "${group.Title}": every member of ${STAFF_GROUP} has what that group has on the site, which is more than the participant page needs.`));
    }
  }
  for (const [key, members] of Object.entries(snapshot.members)) {
    for (const member of members) {
      if (everyoneProblem({ name: member.Title, login: member.LoginName })) found.push(finding('stop', `"${nameOf(member)}" is in "${snapshot.groups[key].Title}": that is everyone who can sign in, not a named group.`));
    }
  }
  for (const binding of state.site) {
    if (lower(binding.title) === lower(STAFF_GROUP) && binding.levels.length) found.push(finding('look', `${STAFF_GROUP} holds ${joined(binding.levels.map((level) => level.Name))} on the site itself, not through "${state.names.participants}".`));
  }
  const entry = state.site.some((binding) => lower(binding.title) === lower(state.names.participants) && binding.levels.some((level) => level.Name === SITE_ENTRY_LEVEL));
  if (snapshot.groups.participants && !entry) found.push(finding('stop', `"${state.names.participants}" does not hold "${SITE_ENTRY_LEVEL}" on the site: its members are refused every request. A site owner presses Apply (Admins).`));
  for (const refused of snapshot.refused) found.push(finding('look', `One of the site's own groups could not be read (${refused}).`));
  for (const each of snapshot.unread) found.push(finding('look', `The members of ${each} could not be read.`));
  if (!found.length) found.push(finding('ok', "The site's Visitors and Members groups give nothing on the secret lists, and nobody who means everyone is in a group."));
  return found;
}

/** 4. Each list: what PMS participants can do against what the page needs. A mismatch is a finding. */
function listFindings(snapshot, titles) {
  const { state } = snapshot;
  const id = snapshot.groups.participants?.Id;
  return matrixKeys(titles).map((key) => {
    const title = titleOf(titles, key);
    const needs = neededWord(key);
    const target = state.targets[key];
    if (!target || target.missing) return { key, title, needs, holds: 'Not found', ok: false, ...finding('stop', `${title} was not found.`) };
    if (target.root) return { key, title, needs, holds: 'Not read', ok: false, ...finding('look', `${title} is the root of a library: its permissions are the library's, which Setup does not read.`) };
    // (A list that inherits has the site's own role assignments.)
    const holds = levelWord(heldBy(target.unique ? target.bindings : state.site, id));
    if (!target.unique) return { key, title, needs, holds, ok: false, ...finding('stop', `${title} still inherits the site's permissions: "${state.names.participants}" holds ${holds} there and needs ${needs}.`) };
    const ok = holds === needs;
    const more = needs === 'None' ? 'its members must not read this list' : `the participant page needs ${needs}`;
    return { key, title, needs, holds, ok, ...finding(ok ? 'ok' : 'stop', ok ? `${title}: ${holds}, as the page needs.` : `${title}: "${state.names.participants}" holds ${holds}; ${more}.`) };
  });
}

/** Where an account is among the members read: the member, and the keys of the groups it is in. */
function placeOf(snapshot, key) {
  const inGroups = Object.entries(snapshot.members).filter(([, members]) => members.some((member) => isIpadAccount(member, [key]))).map(([group]) => group);
  const member = Object.values(snapshot.members).flat().find((each) => isIpadAccount(each, [key])) ?? null;
  return { member, inGroups };
}

/** The sentence under an account that can change access. */
export const SUPER_ADMIN_IPAD = 'This account can change access. Use a dedicated account.';

/** 5. The named iPad accounts: each with what makes it more, or less, than a participant. */
function ipadFindings(snapshot, { now = new Date() } = {}) {
  const { names } = snapshot.state;
  const supers = superAdmins(snapshot.users, snapshot.assignments, { now });
  return snapshot.ipads.map((key) => {
    const { member, inGroups } = placeOf(snapshot, key);
    const person = member ?? { Email: key, LoginName: key };
    const problems = [];
    const row = snapshot.users.find((user) => isIpadAccount({ email: user.email || user.id, loginName: user.loginName }, [key]));
    const roles = snapshot.assignments.filter((assignment) => row && assignment.userKey === row.id);
    const superAdmin = inGroups.includes('owners') || inGroups.includes('superadmins') || supers.some((user) => row && user.id === row.id);
    if (superAdmin) problems.push(finding('stop', SUPER_ADMIN_IPAD));
    if (inGroups.includes('owners')) problems.push(finding('stop', `It is in "${snapshot.groups.owners.Title}": a site owner, who may do anything on the site.`));
    const others = ['superadmins', 'staff', 'managers', 'leadership'].filter((group) => inGroups.includes(group)).map((group) => names[group]);
    if (others.length) problems.push(finding('stop', `It is in ${joined(others.map((title) => `"${title}"`))}: an iPad account is in "${names.participants}" only.`));
    for (const group of ['visitors', 'members']) if (inGroups.includes(group)) problems.push(finding('look', `It is in "${snapshot.groups[group].Title}", one of the site's own groups: it has what that group has on the site.`));
    if (row) problems.push(finding('stop', `It has a row in ${snapshot.peopleTitle ?? 'People'}${roles.length ? ` and ${plural(roles.length, 'role')}` : ''}: the admin page could open for it. An iPad account has no row and no role.`));
    if (!inGroups.includes('participants')) problems.push(finding('stop', `It is not in "${names.participants}": the participant page does not open for it.`));
    return { key, name: nameOf(person), login: member?.LoginName ?? '', ok: problems.length === 0, problems: problems.length ? problems : [finding('ok', `In "${names.participants}" only: no other PMS group, not a site owner, no row in People and no role.`)] };
  });
}

/**
 * The card's findings, in its order, from what was read: nothing is asked of the site.
 * @param {Awaited<ReturnType<typeof readParticipantAccess>>} snapshot @param {Record<string, string>} titles @param {{ now?: Date }} [options]
 */
export function accessFindings(snapshot, titles, options = {}) {
  const lists = listFindings(snapshot, titles);
  return {
    group: groupFinding(snapshot), staff: staffFinding(snapshot), site: siteFindings(snapshot, titles), lists,
    mismatches: lists.filter((each) => !each.ok).length,
    ipads: ipadFindings({ ...snapshot, peopleTitle: titles.users }, options),
    notes: [
      snapshot.peopleUnread ? `The people and their roles could not be read (${snapshot.peopleUnread}): the iPad accounts' rows and roles are not checked.` : '',
      'A group inside a group is shown by its name: SharePoint does not list who is in a directory group, so a person who is in one is not seen here.',
    ].filter(Boolean),
    isOwner: snapshot.state.keepsFullControl, reads: snapshot.reads,
  };
}

/** The rail's word for the card: Needs attention on a Stop, Ready when nothing needs a look. @param {ReturnType<typeof accessFindings>} findings */
export function accessState(findings) {
  const all = [findings.group, findings.staff, ...findings.site, ...findings.lists, ...findings.ipads.flatMap((each) => each.problems)];
  return all.some((each) => each.mark !== 'ok') ? 'attention' : 'ready';
}

// ---- What everyone in this group can do (decision E5: nothing about security is accepted silently) ---------------------------------------------------

/**
 * The box the card shows before its Add button works, for the owner and the security contact, in plain words. docs/SHAREPOINT.md holds the same
 * sentences (scripts/test-participant-access.js keeps the two alike).
 * @param {Record<string, string>} titles
 */
export function groupCanWords(titles) {
  const written = joined(WRITTEN_LISTS.map((key) => titles[key]));
  const secret = joined([...SECRET_LISTS, 'brandtemplates'].map((key) => titles[key]));
  return {
    title: 'What everyone in this group can do',
    lines: [
      'They can open the participant page and answer.',
      `Through SharePoint's own addresses, without this app, they can also read and change every item of the five lists the participant page writes (${written}): other clients' sessions, guest names and answers included.`,
      "That is because a list's permission is the same for every item in it, and this app has no server: the separation between clients is the page's, not SharePoint's.",
      "They can read the content lists (clients, activities, questions, options, the guest list, the settings) and the pictures, every client's.",
      `They hold nothing on ${secret}.`,
    ],
    optionsTitle: 'If that is not acceptable',
    options: [
      `A smaller group: put a security group of the facilitators and the iPad accounts in the group instead of all of ${STAFF_GROUP}. Fewer people, the same rights.`,
      `Item-level permissions on ${titles.responses}, by session: each session's answers for that session's accounts only. SharePoint slows down with many items that have permissions of their own, and this app does not set them.`,
      'A server component between the pages and the lists, which checks each request. This app has none, by design.',
    ],
  };
}
