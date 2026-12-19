// Who can open the participant page, the tools half (Prompt 74): what a site owner does from Setup's card besides reading it.
//
//   - Find an account or a group by its name (the site's people search, asked for groups too).
//   - The iPad accounts (Phase 2): add a name to, or take one out of, the settings list's item `ipad-accounts`. It changes no group and no permission.
//   - The ONE write to a group (Phase 3): add a named group or person to PMS participants, and to no other group. A request that names any other
//     group is refused here before anything is sent; a name that means everyone is refused by its name. It removes no one; its undo is printed.
//   - Check what an account can do (Phase 4): list by list, None / Read / Contribute, by SharePoint's own effective-permissions call for a person,
//     and worked out from the role assignments for a group or where the farm refuses the call. Reads only.
//
// Proven on PCOE on 3 Nov 2026 (QA item 302): `CanCurrentUserEditMembership`, `/web/ensureuser`, a group's `users` add with the verbose SP.User
// body, and `users/removebyid`. ASSUMED until the real site answers (QA-TESTING.md, Prompt 74): that `ensureuser` resolves a directory group by the
// name the people search gives, that the people search finds groups when asked for every kind of principal, and every
// `getusereffectivepermissions` call. Plain JS with no DOM; only the Setup page imports it.
import { writeAudit } from '../access/audit.js';
import { IPAD_ACCOUNTS_ITEM, TITLE_MAX, accountKey, accountsOfRow, accountsRowTitle, ipadAccountsAddress, isIpadAccount } from '../access/ipad-accounts.js';
import { address, results } from './list-permissions-check.js';
import { GROUP_MATRIX, SECRET_LISTS } from './list-permissions.js';
import { STAFF_GROUP, SUPER_ADMIN_IPAD, WRITTEN_LISTS, everyoneProblem, levelWord, neededWord } from './participant-access.js';

const lower = (value) => String(value ?? '').trim().toLowerCase();
const saidOf = (cause) => String(cause?.message ?? cause).replace(/^SharePoint \(\d+\):\s*/, '');
const quoted = (text) => encodeURIComponent(String(text).replace(/'/g, "''"));
const joined = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const NOT_OWNER = 'Stopped before anything changed: your account is not a site owner. A site owner must do this.';

/** @typedef {{ login: string, name: string, email?: string, group?: boolean }} Principal a person or a group, as the people search or a typed name gives it */

// ---- Finding an account or a group ---------------------------------------------------------------------------------------------------------------

const PICKER = '/SP.UI.ApplicationPages.ClientPeoplePickerWebServiceInterface.clientPeoplePickerSearchUser';

/**
 * The site's own people search, asked for every kind of principal (15: people, distribution lists, security groups, SharePoint groups), so that a
 * directory group such as DTTL Users is found by its name. It changes nothing. Throws when the site refuses it (the card then takes a typed name).
 * @param {(method: string, resource: string, body?: object) => Promise<any>} send dataService.sendToSharePoint
 * @param {string} text @param {{ max?: number }} [options] @returns {Promise<(Principal & { key: string })[]>}
 */
export async function searchPrincipals(send, text, { max = 8 } = {}) {
  const data = await send('POST', PICKER, { queryParams: {
    __metadata: { type: 'SP.UI.ApplicationPages.ClientPeoplePickerQueryParameters' },
    QueryString: text, MaximumEntitySuggestions: max, AllowEmailAddresses: false, AllowOnlyEmailAddresses: false, AllowMultipleEntities: false,
    PrincipalSource: 15, PrincipalType: 15, SharePointGroupID: 0,
  } });
  const raw = data?.ClientPeoplePickerSearchUser ?? data?.d?.ClientPeoplePickerSearchUser ?? data?.value ?? '[]';
  let found = [];
  try { found = JSON.parse(raw); } catch { /* an answer that is not a list: no one */ }
  return (Array.isArray(found) ? found : []).slice(0, max).map((entry) => {
    const kind = `${entry.EntityType ?? ''} ${entry.EntityData?.PrincipalType ?? ''}`;
    return {
      key: String(entry.Key ?? ''), login: String(entry.Key ?? ''), name: String(entry.DisplayText ?? '').trim(),
      email: String(entry.EntityData?.Email ?? '').trim().toLowerCase(), group: /group|role|dl/i.test(kind) && !/user/i.test(entry.EntityType ?? ''),
    };
  }).filter((entry) => entry.login);
}

/** A name typed by hand, when the search is not available: taken as it is, and resolved by the site at the write. @param {string} text @returns {Principal} */
export const typedPrincipal = (text) => ({ login: String(text).trim(), name: String(text).trim(), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(text).trim()) ? lower(text) : '' });

// ---- The iPad accounts (Phase 2) -----------------------------------------------------------------------------------------------------------------

/**
 * What stops an account being named as an iPad account, in words, or null: a group, a name that means everyone, an account that can change access
 * (a site owner, a member of PMS super admins, a Super admin by its roles), one named already, or a list of names too long for the item.
 * @param {any} snapshot readParticipantAccess's @param {Principal} principal @param {{ supers?: { id: string }[] }} [known]
 */
export function ipadProblem(snapshot, principal, { supers = [] } = {}) {
  const key = accountKey(principal);
  if (!key) return 'Choose an account first.';
  if (principal.group) return 'An iPad account is one account, not a group.';
  const everyone = everyoneProblem(principal);
  if (everyone) return everyone;
  const person = { email: principal.email, loginName: principal.login };
  const inGroup = (group) => (snapshot.members[group] ?? []).some((member) => isIpadAccount(member, [key]) || isIpadAccount(person, [accountKey({ email: member.Email, loginName: member.LoginName })]));
  if (inGroup('owners') || inGroup('superadmins') || supers.some((user) => lower(user.id) === key)) return `${SUPER_ADMIN_IPAD} It is not named as an iPad account.`;
  if (snapshot.ipads.includes(key)) return 'This account is named already.';
  if (accountsRowTitle([...snapshot.ipads, key]).length > TITLE_MAX) return `The item holds at most ${TITLE_MAX} characters of names: take one out first.`;
  return null;
}

/** Writes the item's names: the item is found by its AppId, then changed or made. */
async function writeAccounts(api, titles, change) {
  const row = results(await api.read(ipadAccountsAddress(titles)))[0];
  const keys = change(accountsOfRow(row));
  const Title = accountsRowTitle(keys);
  if (Title.length > TITLE_MAX) throw new Error(`The item holds at most ${TITLE_MAX} characters of names.`);
  const list = address(titles.appsettings);
  if (row) await api.write('MERGE', `${list}/items(${row.Id})`, { Title });
  else await api.write('POST', `${list}/items`, { Title, AppId: IPAD_ACCOUNTS_ITEM });
  return keys;
}

/**
 * Names an account as an iPad account, or takes a name out. A site owner's; one audit line (`settings`, as a change of this copy's settings is).
 * It changes no group: the card then shows whether the account is in PMS participants and nothing else. Never throws: { ok, words, keys }.
 * @param {{ api: { read: Function, write: Function }, dataService: any, access: any }} doors @param {any} snapshot @param {Record<string, string>} titles
 * @param {{ add?: Principal, remove?: string, supers?: { id: string }[], now?: Date }} change
 */
export async function changeIpadAccounts({ api, dataService, access }, snapshot, titles, { add, remove, supers, now = new Date() }) {
  if (!snapshot.state.keepsFullControl) return { ok: false, words: NOT_OWNER, keys: snapshot.ipads };
  const key = add ? accountKey(add) : lower(remove);
  if (add) {
    const problem = ipadProblem(snapshot, add, { supers });
    if (problem) return { ok: false, words: problem, keys: snapshot.ipads };
  }
  try {
    const keys = await writeAccounts(api, titles, (now_) => (add ? [...now_, key] : now_.filter((each) => each !== key)));
    await writeAudit(dataService, access, { action: 'settings', targetUser: key, detail: add ? 'iPad account named' : 'iPad account no longer named' }, { now });
    return { ok: true, keys, words: add ? `${add.name || key} is named as an iPad account. Read the card again to see its checks.` : `${key} is no longer named as an iPad account. Nothing else about the account was changed.` };
  } catch (cause) {
    return { ok: false, words: `Not changed: ${saidOf(cause)}`, keys: snapshot.ipads };
  }
}

// ---- The one write to a group (Phase 3) ----------------------------------------------------------------------------------------------------------

/** The typed confirmation: the group's own name. @param {any} snapshot */
export const addPhrase = (snapshot) => snapshot.state.names.participants;

/**
 * The only two requests the add may send, for the one group it may name. Anything else throws before it is sent.
 * @param {{ write: Function }} api @param {number} participantsId
 */
function onlyParticipants(api, participantsId) {
  const allowed = new Set(['/web/ensureuser', `/web/sitegroups/getbyid(${participantsId})/users`]);
  return (method, resource, body) => {
    if (method !== 'POST' || !allowed.has(resource)) throw new Error(`Refused before sending: ${resource} is not a request this button makes.`);
    return api.write(method, resource, body);
  };
}

/**
 * Adds a named group or person to PMS participants. A site owner's, behind the typed name of the group. Refused, with nothing sent: any other
 * group (`groupId`), a name that means everyone, an account that is not a site owner's, a group SharePoint will not let this account change. It
 * removes no one. One audit line (`site-add`, with the group's name). Never throws: { ok, words, undo } and `undo` is the request that takes it back.
 * @param {{ api: { read: Function, write: Function }, dataService: any, access: any }} doors @param {any} snapshot @param {Principal} principal
 * @param {{ typed: string, groupId?: number, now?: Date }} options `groupId` is the group asked for: the card never sends one, and any but PMS participants is refused
 */
export async function addToParticipants({ api, dataService, access }, snapshot, principal, { typed, groupId, now = new Date() }) {
  const no = (words) => ({ ok: false, words, undo: '' });
  const group = snapshot.groups.participants;
  const title = snapshot.state.names.participants;
  if (!group?.Id) return no(`Stopped before anything changed: the group "${title}" is not on this site yet. A site owner presses Apply first.`);
  if (groupId !== undefined && groupId !== group.Id) return no(`Refused before sending: this button adds to "${title}" only, never to another group.`);
  if (!snapshot.state.keepsFullControl) return no(NOT_OWNER);
  if (!principal?.login) return no('Choose a group or a person first.');
  const everyone = everyoneProblem(principal);
  if (everyone) return no(`Refused before sending: ${everyone}`);
  if (typed !== addPhrase(snapshot)) return no(`Type ${addPhrase(snapshot)} to go on.`);
  const send = onlyParticipants(api, group.Id);
  let doing = 'ask whether this account may change the group';
  try {
    const may = await api.read(`/web/sitegroups/getbyid(${group.Id})?$select=CanCurrentUserEditMembership`);
    if (!may?.CanCurrentUserEditMembership) return no(`Stopped before anything changed: SharePoint does not let your account change who is in "${title}". Its owner does (People and Groups, the group, Settings).`);
    doing = `find ${principal.name || principal.login} on the site`;
    const made = await send('POST', '/web/ensureuser', { logonName: principal.login });
    // (What the site resolved the name to is checked too: a typed name could be another word for everyone.)
    const resolved = everyoneProblem({ name: made?.Title, login: made?.LoginName });
    if (resolved) return no(`Stopped: ${resolved} (The site knows the name now; it was added to no group.)`);
    doing = `add ${principal.name || principal.login} to "${title}"`;
    await send('POST', `/web/sitegroups/getbyid(${group.Id})/users`, { __metadata: { type: 'SP.User' }, LoginName: made?.LoginName ?? principal.login });
    const undo = `POST /web/sitegroups/getbyid(${group.Id})/users/removebyid(${made?.Id})`;
    const name = principal.name || made?.Title || principal.login;
    let audit = '';
    try {
      await writeAudit(dataService, access, { action: 'site-add', targetUser: name, detail: title }, { now });
    } catch (cause) { audit = ` The audit line could not be written (${saidOf(cause)}).`; }
    return { ok: true, undo, words: `Added ${name} to "${title}". Nobody was removed from anything.${audit}` };
  } catch (cause) {
    return no(cause.status === 403 ? `Stopped: your account cannot do this: ${doing}. (${saidOf(cause)})` : `Stopped at: ${doing}. SharePoint said: ${saidOf(cause)}`);
  }
}

// ---- Check what an account can do (Phase 4) ------------------------------------------------------------------------------------------------------

const folderItem = (folder) => `/web/GetFolderByServerRelativeUrl('${quoted(folder)}')/ListItemAllFields`;
const whereOf = (key, titles, folder) => (key === 'pages' ? folderItem(folder) : address(titles[key]));
const lowOf = (data) => Number((data?.GetUserEffectivePermissions ?? data)?.Low ?? 0) >>> 0;
const maskOf = (levels) => levels.reduce((sum, level) => (sum | (Number(level?.BasePermissions?.Low ?? 0) >>> 0)) >>> 0, 0);
const OPEN = 0x10000;

/** The principals whose role assignments count for an account, from what the card read: itself, and each group read that names it as a member. */
function idsOf(snapshot, principal) {
  const mine = (member) => lower(member.LoginName) === lower(principal.login) || (principal.email && lower(member.Email) === lower(principal.email))
    || lower(member.Title) === lower(principal.name) || lower(member.LoginName).split('|').at(-1) === lower(principal.login);
  const ids = new Set();
  for (const [key, members] of Object.entries(snapshot.members)) {
    const found = members.find(mine);
    if (found) { ids.add(snapshot.groups[key].Id); ids.add(found.Id); }
  }
  for (const binding of snapshot.state.site) if (lower(binding.title) === lower(principal.name) || lower(binding.raw?.Member?.LoginName) === lower(principal.login)) ids.add(binding.principalId);
  return ids;
}

/**
 * What an account or a group can do with each PMS list and the pages' folder, and whether it can open the site. A person is asked of SharePoint
 * (`getusereffectivepermissions`, one request a list: it counts every group the person is in, a directory group too); a group, or a farm that
 * refuses the call, is worked out from the role assignments the card read, which cannot see inside a directory group, and says so. Reads only, one
 * at a time. Never throws.
 * @param {(resource: string) => Promise<any>} read @param {any} snapshot @param {Principal} principal @param {Record<string, string>} titles
 */
export async function checkAccount(read, snapshot, principal, titles) {
  const { state } = snapshot;
  const keys = Object.keys(GROUP_MATRIX).filter((key) => state.targets[key] && !state.targets[key].missing && !state.targets[key].root);
  const asked = `@u='${quoted(principal.login)}'`;
  let reads = 0;
  let how = 'effective';
  let note = '';
  const masks = {};
  let site = 0;
  if (principal.group) {
    how = 'worked-out';
    note = `${principal.name} is a group: SharePoint answers what a person can do, not a group. This is worked out from the role assignments the card read, for the group itself and the site groups it is in.`;
  } else {
    try {
      reads += 1;
      site = lowOf(await read(`/web/getusereffectivepermissions(@u)?${asked}`));
      for (const key of keys) {
        reads += 1;
        masks[key] = lowOf(await read(`${whereOf(key, titles, state.folder)}/getusereffectivepermissions(@u)?${asked}`));
      }
    } catch (cause) {
      how = 'worked-out';
      note = `SharePoint did not answer the effective-permissions call for this account (${cause.status ?? 'no answer'}: ${saidOf(cause)}). What follows is worked out from the role assignments the card read: it counts the site groups the account is named in, and cannot see a directory group it belongs to.`;
    }
  }
  if (how === 'worked-out') {
    const ids = idsOf(snapshot, principal);
    const held = (bindings) => maskOf((bindings ?? []).filter((binding) => ids.has(binding.principalId)).flatMap((binding) => binding.levels));
    site = held(state.site);
    for (const key of keys) masks[key] = held(state.targets[key].unique ? state.targets[key].bindings : state.site);
  }
  const rows = keys.map((key) => ({ key, title: key === 'pages' ? "The pages' folder" : titles[key], can: levelWord(masks[key]), needs: neededWord(key), secret: SECRET_LISTS.includes(key) }));
  const reached = rows.filter((row) => row.secret && row.can !== 'None').map((row) => row.title);
  const answers = rows.filter((row) => WRITTEN_LISTS.includes(row.key));
  const writes = answers.length > 0 && answers.every((row) => row.can === 'Contribute' || row.can === 'Full Control');
  const opens = Boolean(site & OPEN);
  return {
    name: principal.name || principal.login, how, note, reads, rows, opens,
    lines: [
      `Can open the site: ${opens ? 'yes' : 'no'}.`,
      `Reaches the secret lists: ${reached.length ? `YES (${joined(reached)})` : 'no'}.`,
      `Can write an answer (Contribute on ${joined(answers.map((row) => row.title))}): ${writes ? 'yes' : 'no'}.`,
    ],
    asParticipant: opens && !reached.length && writes && rows.every((row) => row.can === row.needs),
  };
}

/** The principal of a named iPad account, from the members the card read (its sign-in name is what the check asks by). @param {any} snapshot @param {string} key */
export function ipadPrincipal(snapshot, key) {
  const member = Object.values(snapshot.members).flat().find((each) => isIpadAccount(each, [key]));
  return member ? { login: member.LoginName, name: member.Title || key, email: lower(member.Email) } : { login: key, name: key, email: key.includes('@') ? key : '' };
}

/** The staff's group as a principal, from the members read, or by its name. @param {any} snapshot @returns {Principal} */
export function staffPrincipal(snapshot) {
  const member = Object.values(snapshot.members).flat().find((each) => lower(each.Title) === lower(STAFF_GROUP));
  return { login: member?.LoginName ?? STAFF_GROUP, name: STAFF_GROUP, group: true };
}
