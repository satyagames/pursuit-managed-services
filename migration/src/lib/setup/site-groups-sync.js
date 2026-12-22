// Setup's card "Site groups: add the people who are waiting" (Prompt 77): after a restore the people and their roles are on the site, and the site's
// own groups are not. A site owner reads who is missing from the three managed groups (PMS staff, PMS access managers, PMS leadership:
// lib/access/site-access.js says who belongs in which), types SYNC GROUPS, and the app adds them, one person at a time.
//
//   - Reading (readGroupsPlan) writes nothing: the owner check, the people and their roles, the groups' row, each group's members, whether this
//     account may change each group, and one search of the directory for each person who waits (paced; none at all past SEARCH_BUDGET).
//   - Adding (addWaiting) reads all of that again first, so a second press, or a plan that is old, adds nobody twice. It only ever adds: the guard
//     (onlyManagedGroups) lets two requests through, ensureuser and the add to one of the three groups, and refuses every other before it is sent.
//   - Who is in a group and should not be is a list to read. Nobody is taken out of anything, and the undo is a list of names for the owner's hand.
//
// The calls are those PCOE answered on 3 and 4 Nov 2026 (docs/SHAREPOINT.md): ensureuser, a group's users, CanCurrentUserEditMembership. ASSUMED until
// the real site answers (QA-TESTING.md, Prompt 77): that a site owner's account may add dozens in one go at this pace, and that the directory search
// finds each person by the email People holds. Plain JS with no DOM; only the Setup page imports it.
import { writeAudit } from '../access/audit.js';
import { MANAGED_GROUPS, desiredGroups, isThem, membersOf, readDrift } from '../access/site-access.js';
import { grantsOf } from '../access/can.js';
import { groupNames, prefixOf } from './list-permissions.js';
import { everyoneProblem } from './participant-access.js';
import { unanswered } from './provision.js';

/** The typed confirmation. */
export const SYNC_PHRASE = 'SYNC GROUPS';
/** The most directory searches one reading makes: with more people waiting than this none is made, and each is looked up as they are added. */
export const SEARCH_BUDGET = 60;
/** The pause between two people, and between two searches. */
export const GAP_MS = 250;
/** How often one write is sent at most. */
export const TRIES = 4;
/** How many people in a row SharePoint may refuse before the run stops. */
export const REFUSED_IN_A_ROW = 3;

/** What a row of the plan says of a person. */
export const WORDS = Object.freeze({ add: 'Will be added', there: 'Already there', unknown: 'Not found in the directory yet', hand: 'Add by hand' });
/** What a row of the result says. */
export const RESULTS = Object.freeze({ added: 'Added', there: 'Already there', unknown: 'Could not find in the directory', refused: 'SharePoint refused' });

const KEYS = Object.keys(MANAGED_GROUPS);
const NOT_OWNER = 'Stopped before anything changed: your account is not a site owner. A site owner must do this.';
const lower = (value) => String(value ?? '').trim().toLowerCase();
const saidOf = (cause) => String(cause?.message ?? cause).replace(/^SharePoint \(\d+\):\s*/, '');
const joined = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const persons = (count) => `${count} ${count === 1 ? 'person' : 'people'}`;
const pause = (ms, signal) => new Promise((resolve) => {
  if (!ms || signal?.aborted) { resolve(undefined); return; }
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); resolve(undefined); }, { once: true });
});
const notThere = (cause) => /cannot be found|could not be found/i.test(saidOf(cause));

/**
 * The only two requests the add may send, for the three groups it may name, and only for a site owner. Anything else throws before it is sent.
 * @param {{ write: Function }} api @param {number[]} ids the managed groups' ids @param {boolean} owner whether the signed-in account owns the site
 */
export function onlyManagedGroups(api, ids, owner) {
  const allowed = new Set(['/web/ensureuser', ...ids.map((id) => `/web/sitegroups/getbyid(${id})/users`)]);
  return (method, resource, body) => {
    if (!owner) throw new Error('Refused before sending: only a site owner may add people to the site groups.');
    if (method !== 'POST' || !allowed.has(resource)) throw new Error(`Refused before sending: ${resource} is not a request this button makes.`);
    const everyone = everyoneProblem({ login: body?.logonName ?? body?.LoginName });
    if (everyone) throw new Error(`Refused before sending: ${everyone}`);
    return api.write(method, resource, body);
  };
}

/** Asks the directory for one person by their email: their sign-in name, or null when it does not know them. Throws when the search is refused. */
async function searchFor(dataService, user) {
  const email = lower(user.email || user.id);
  const found = await dataService.searchDirectory(email, { max: 5 });
  const them = (found ?? []).find((each) => each.email === email) ?? (found ?? []).find((each) => user.loginName && lower(each.loginName) === lower(user.loginName));
  return them?.loginName ?? null;
}

/** For each group: may this account change who is in it, and is it still the group Apply made? In words, with what to do by hand, when not. */
async function readGroups(read, groups, titles) {
  const names = groupNames(prefixOf(titles));
  const found = [];
  for (const key of KEYS) {
    const title = groups[key].title ?? names[key];
    let words = '';
    try {
      const group = await read(`/web/sitegroups/getbyid(${groups[key].id})?$select=Id,Title,CanCurrentUserEditMembership`);
      if (group?.Title && group.Title !== names[key]) words = `The settings list says "${title}" is group ${groups[key].id}, and on this site that is "${group.Title}". Nobody is added to it: press Apply again (Admins, Site groups and permissions), then read this card again.`;
      else if (!group?.CanCurrentUserEditMembership) words = `SharePoint does not let your account change who is in "${title}". On its settings page (People and Groups, the group, Settings, Group Settings) "Who can edit the membership of the group" is its owner, "${names.superadmins}": one of them adds these people, with Copy emails below.`;
    } catch (cause) { words = `SharePoint did not say whether your account may change "${title}" (${cause.status ?? 'no answer'}: ${saidOf(cause)}). Nobody is added to it.`; }
    found.push({ key, id: groups[key].id, title, may: words === '', words });
  }
  return found;
}

/**
 * Who waits for which group, and what Add would do. Reads only. Never throws for a refusal: `ready` false says why.
 * @param {{ api: { read: (resource: string) => Promise<any> }, dataService: any }} doors @param {Record<string, string>} titles
 * @param {{ search?: boolean, now?: Date, gapMs?: number, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void }} [options]
 */
export async function readGroupsPlan({ api, dataService }, titles, { search = true, now = new Date(), gapMs = GAP_MS, signal = null, onProgress = () => {} } = {}) {
  let owner;
  let users;
  let assignments;
  try {
    owner = (await dataService.readSignedInPerson())?.owner === true;
    users = await dataService.listAccessRecords('users');
    assignments = await dataService.listAccessRecords('roleassignments');
  } catch (cause) {
    return { ready: /** @type {false} */ (false), words: `Could not read the people and their roles (${cause.status ?? 'no answer'}: ${saidOf(cause)})` };
  }
  const found = await readDrift(api.read, titles, { users, assignments, now });
  if (!found.ready) return { ready: /** @type {false} */ (false), words: found.words ?? '' };
  const groups = (await readGroups(api.read, found.groups, titles)).map((group) => ({
    ...group, members: found.members[group.key].length, missing: found.drift.waiting.filter((each) => each.missing.includes(group.key)).length,
  }));
  const may = groups.filter((group) => group.may).map((group) => group.key);
  const missingOf = new Map(found.drift.waiting.map((each) => [each.key, each.missing]));
  const rows = users.filter((user) => desiredGroups(user, assignments, now).length).map((user) => {
    const missing = missingOf.get(user.id) ?? [];
    const roles = [...new Set(grantsOf({ person: null, owner: false, legacy: false, user, assignments: assignments.filter((each) => each.userKey === user.id) }, { now }).map((grant) => grant.role))];
    return {
      key: user.id, name: user.fullName || user.email || user.id, email: user.email || user.id, loginName: user.loginName ?? '', roles, missing, login: '',
      status: !missing.length ? 'there' : missing.some((key) => may.includes(key)) ? 'add' : 'hand',
    };
  }).sort((a, b) => a.email.localeCompare(b.email));

  // The directory, for those who would be added: one search each, one at a time, or none.
  const due = rows.filter((row) => row.status === 'add');
  let searches = 0;
  let searchWords = '';
  if (search && due.length > SEARCH_BUDGET) searchWords = `The directory was not asked: ${due.length} searches are more than the ${SEARCH_BUDGET} one reading makes. Each person is looked up as they are added.`;
  else if (search) {
    for (const row of due) {
      if (signal?.aborted) { searchWords = `Stopped after ${searches} of ${due.length} searches: the rest are looked up as they are added.`; break; }
      onProgress({ done: searches, total: due.length });
      if (searches) await pause(gapMs, signal);
      searches += 1;
      try {
        row.login = await searchFor(dataService, row) ?? '';
        if (!row.login) row.status = 'unknown';
      } catch (cause) {
        searchWords = `This site did not answer the people search (${cause.status ?? 'no answer'}: ${saidOf(cause)}). Each person is looked up by their email as they are added.`;
        break;
      }
    }
  }
  const count = (status) => rows.filter((row) => row.status === status).length;
  return {
    ready: /** @type {true} */ (true), words: '', owner, groups, rows, searches, searchWords, people: { users, assignments },
    waiting: found.drift.waiting.length, waitingRows: found.drift.waiting, more: found.drift.more, strangers: found.drift.strangers,
    counts: { add: count('add'), there: count('there'), unknown: count('unknown'), hand: count('hand') },
  };
}

/** A write that a busy site is given time for, and whose lost answer is looked for before it is sent again. Resolves to the answer, or null when `landed` says it is done. */
async function patiently(run, { landed = async () => false, pauseMs, signal }) {
  for (let attempt = 0; ; attempt += 1) {
    try { return await run(); } catch (cause) {
      const lost = unanswered(cause) || cause?.status === 504;
      if (!lost && ![429, 503].includes(cause?.status)) throw cause;
      const last = attempt === TRIES - 1 || signal?.aborted;
      if (!last) await pause(pauseMs ?? Math.min(cause.retryAfter ?? 2000 * 2 ** attempt, 5 * 60_000), signal);
      if (lost && await landed()) return null;
      if (last) throw cause;
    }
  }
}

/** The sign-in name to add a person by: the plan's, else a search now; the one People holds, or the email, where the search is refused. '' when the directory does not know them. */
async function loginOf(dataService, row) {
  if (row.login) return row.login;
  try { return await searchFor(dataService, row) ?? ''; } catch { return row.loginName || row.email; }
}

/** The site's account of a person: by their sign-in name, once more by the email, or null when SharePoint knows neither. */
async function ensured(send, login, email, wait) {
  for (const logonName of new Set([login, email])) {
    try { return await patiently(() => send('POST', '/web/ensureuser', { logonName }), wait); } catch (cause) { if (!notThere(cause)) throw cause; }
  }
  return null;
}

/**
 * Adds the people the plan shows to the groups they are missing from, one person at a time. Refused with nothing sent: no typed words, an account that
 * does not own the site. Everything is read again first, and only who is on the plan AND still missing is added. Never throws:
 * { ok, stopped, words, rows, before, after, undo }, `undo` a line for each add ("PMS staff: Name (email)"), for the owner's own hand.
 * @param {{ api: { read: Function, write: Function }, dataService: any, access: any }} doors @param {Record<string, string>} titles @param {any} plan readGroupsPlan's
 * @param {{ typed: string, now?: Date, gapMs?: number, pauseMs?: number | null, signal?: AbortSignal | null, onRow?: (row: any) => void,
 *   onProgress?: (step: { done: number, total: number }) => void }} options `pauseMs`: a test's own wait
 */
export async function addWaiting({ api, dataService, access }, titles, plan, { typed, now = new Date(), gapMs = GAP_MS, pauseMs = null, signal = null, onRow = () => {}, onProgress = () => {} }) {
  const rows = [];
  const undo = [];
  const no = (words) => ({ ok: false, stopped: false, words, rows, undo, before: plan?.waiting ?? null, after: null });
  if (!plan?.ready) return no('Read who is waiting first.');
  if (!plan.owner) return no(NOT_OWNER);
  if (typed !== SYNC_PHRASE) return no(`Type ${SYNC_PHRASE} to go on.`);
  const fresh = await readGroupsPlan({ api, dataService }, titles, { search: false, now });
  if (!fresh.ready) return no(`Stopped before anything changed: ${fresh.words}`);
  if (!fresh.owner) return no(NOT_OWNER);
  const groupOf = new Map(fresh.groups.map((group) => [group.key, group]));
  const send = onlyManagedGroups(api, fresh.groups.filter((group) => group.may).map((group) => group.id), fresh.owner);
  const wait = { pauseMs, signal };
  const due = plan.rows.filter((row) => row.missing.length);
  let refusedInARow = 0;
  let auditWords = '';

  for (const row of due) {
    if (signal?.aborted || refusedInARow === REFUSED_IN_A_ROW) break;
    onProgress({ done: rows.length, total: due.length });
    const still = fresh.rows.find((each) => each.key === row.key)?.missing ?? [];
    const missing = row.missing.filter((key) => still.includes(key));
    const mine = missing.filter((key) => groupOf.get(key).may);
    const byHand = missing.filter((key) => !groupOf.get(key).may).map((key) => `${groupOf.get(key).title}: add by hand.`);
    const added = [];
    const tell = (word, words = []) => {
      const result = { key: row.key, name: row.name, email: row.email, word, words: [added.length ? `Added to ${joined(added.map((key) => groupOf.get(key).title))}.` : '', ...words, ...byHand].filter(Boolean).join(' ') };
      rows.push(result);
      onRow(result);
    };
    if (!missing.length) { tell(RESULTS.there); continue; }
    if (!mine.length) { tell(WORDS.hand); continue; }
    if (rows.length) await pause(gapMs, signal);
    try {
      const login = await loginOf(dataService, row);
      const made = login ? await ensured(send, login, row.email, wait) : null;
      if (!made) { refusedInARow = 0; tell(RESULTS.unknown); continue; }
      const LoginName = made.LoginName ?? login;
      const refusals = [];
      for (const key of mine) {
        const { id, title } = groupOf.get(key);
        try {
          await patiently(() => send('POST', `/web/sitegroups/getbyid(${id})/users`, { __metadata: { type: 'SP.User' }, LoginName }),
            { ...wait, landed: async () => (await membersOf(api.read, id)).some((member) => isThem({ id: row.key, email: row.email, loginName: LoginName }, member)) });
        } catch (cause) { refusals.push(`${title}: ${saidOf(cause)}`); continue; }
        added.push(key);
        undo.push(`${title}: ${row.name} (${row.email})`);
        try { await writeAudit(dataService, access, { action: 'site-add', targetUser: row.key, detail: key }, { now }); } catch (cause) { auditWords = ` An audit line could not be written (${saidOf(cause)}).`; }
      }
      refusedInARow = refusals.length && !added.length ? refusedInARow + 1 : 0;
      tell(refusals.length ? RESULTS.refused : RESULTS.added, refusals);
    } catch (cause) {
      refusedInARow += 1;
      tell(RESULTS.refused, [saidOf(cause)]);
    }
  }
  onProgress({ done: rows.length, total: due.length });

  const stopped = rows.length < due.length;
  // (Who waits now: the groups' row and the three groups' members, read again.)
  const again = await readDrift(api.read, titles, { ...fresh.people, now });
  const after = again.ready ? again.drift.waiting.length : null;
  const count = (word) => rows.filter((row) => row.word === word).length;
  const parts = [`${persons(count(RESULTS.added))} added`, ...[RESULTS.there, RESULTS.unknown, RESULTS.refused, WORDS.hand].filter((word) => count(word)).map((word) => `${count(word)}: ${word}`)];
  const why = !stopped ? 'Done.' : refusedInARow === REFUSED_IN_A_ROW ? 'Stopped: SharePoint refused three people in a row.' : 'Stopped.';
  return {
    ok: !stopped && after === 0, stopped, rows, undo, before: fresh.waiting, after,
    words: `${why} ${parts.join('; ')}. ${again.ready ? `Waiting: ${fresh.waiting} before, ${after} after.` : `The groups could not be read again: ${again.words}`}${auditWords} Nobody was removed from anything.`,
  };
}
