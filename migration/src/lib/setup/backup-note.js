// What Setup remembers of a backup and of a restore (Prompt 73, Phase 6), and how big the site is. A backup is a file on the owner's computer
// (decision D1: no server, no schedule), so the app can only remind: when a backup has been downloaded, one line goes to the audit list and its
// (its Action is the list's existing word `content`, its Detail begins "Backup taken:": no new word, which every page would carry) and its
// time and counts to an item of the settings list with a key of its own (`last-backup`; as `site-groups` is, in the Title column, so no new
// column); a finished restore leaves `last-restore` the same way, until its to-dos are put away. The Overview reads both in one request and says
// "Last backup: 3 days ago, 1,204 answers", in amber when it is old or the site has grown since. Capacity says how full each list is against
// SharePoint's 5,000-item list view threshold, which lists gain items with every session, and what to do. Plain JS, no DOM; `data` is the data
// layer's door (dataService.js). Only the Setup page imports it.
import { ID, LISTS } from '../schema/pms-schema.js';
import { counted } from './backup.js';

export const LAST_BACKUP_ITEM = 'last-backup';
export const LAST_RESTORE_ITEM = 'last-restore';
/** A backup older than this many days is said in amber. */
export const BACKUP_OLD_DAYS = 7;
/** ... and so is one the site has outgrown: this many sessions, or this many answer items, more than the backup holds. */
const BACKUP_GROWN = Object.freeze({ sessions: 5, responses: 500 });
export const NO_BACKUP = 'No backup was taken from this page.';
const DAY = 24 * 60 * 60 * 1000;
const literal = (/** @type {string} */ text) => `'${String(text).replace(/'/g, "''")}'`;
const listOf = (/** @type {any} */ data) => `/web/lists/getbytitle(${literal(data.sharePointListTitles().appsettings)})`;
const n = (/** @type {number} */ count) => count.toLocaleString('en-US');

/** The one read of both notes. @param {any} data */
const notesAddress = (data) => `${listOf(data)}/items?$filter=(${ID} eq ${literal(LAST_BACKUP_ITEM)} or ${ID} eq ${literal(LAST_RESTORE_ITEM)})&$select=Id,${ID},Title&$top=4`;

const parsed = (/** @type {any} */ row) => { try { const note = JSON.parse(row?.Title ?? ''); return note && typeof note.at === 'string' ? { ...note, itemId: row.Id } : null; } catch { return null; } };

/**
 * Both notes, in one request; nulls where there is none (and on the local server, which keeps none). Never throws for a list that is not there.
 * @param {any} data @returns {Promise<{ backup: any | null, restore: any | null, words: string }>}
 */
export async function readNotes(data) {
  if (!data.isSharePointMode()) return { backup: null, restore: null, words: '' };
  const answer = await data.probeSharePointRead(null, notesAddress(data));
  if (!answer.ok) return { backup: null, restore: null, words: `The note of the last backup could not be read (${answer.status ?? 'no answer'}: ${answer.message}).` };
  const rows = answer.data?.results ?? answer.data?.value ?? [];
  const of = (/** @type {string} */ key) => parsed(rows.find((/** @type {any} */ row) => row[ID] === key));
  return { backup: of(LAST_BACKUP_ITEM), restore: of(LAST_RESTORE_ITEM), words: '' };
}

/** Writes a note: its item is made the first time, and its Title replaced after that. Under the column's 255 characters. @param {any} data @param {string} key @param {Record<string, unknown>} note */
export async function writeNote(data, key, note) {
  if (!data.isSharePointMode()) return;
  const title = JSON.stringify(note);
  if (title.length > 255) throw new Error('The note is too long for the settings list.');
  const found = await data.probeSharePointRead(null, `${listOf(data)}/items?$filter=${ID} eq ${literal(key)}&$select=Id,${ID},Title&$top=1`);
  if (!found.ok) throw Object.assign(new Error(found.message), { status: found.status });
  const [row] = found.data?.results ?? found.data?.value ?? [];
  if (row) await data.sendToSharePoint('POST', `${listOf(data)}/items(${row.Id})`, { Title: title }, { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' });
  else await data.sendToSharePoint('POST', `${listOf(data)}/items`, { Title: title, [ID]: key });
}

/**
 * A backup was downloaded: one audit line, and the note. Neither is the backup, which is only ever the owner's download. Never throws: resolves
 * to '' or to the words of what could not be written (the backup itself is on the owner's computer either way).
 * @param {any} data @param {{ counts: Record<string, number>, parts: number, includes: string[], actor?: string | null, now?: Date }} taken
 */
export async function noteBackup(data, { counts, parts, includes, actor = null, now = new Date() }) {
  const held = ['sessions', 'tracks', 'responses'].filter((list) => includes.includes(list)).map((list) => counted(list, counts[list] ?? 0)).join(', ');
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const detail = `Backup taken: ${n(total)} ${total === 1 ? 'record' : 'records'}${held ? ` (${held})` : ''}${includes.includes('responses') ? '' : ', without the answers'}, in ${parts === 1 ? '1 file' : `${parts} files`}`;
  const failed = [];
  try {
    await data.addAccessRecord('auditlog', { id: `audit-${crypto.randomUUID()}`, actor: actor ?? 'unknown', action: 'content', targetUser: '', role: '', clientId: '', sessionId: '', detail: detail.slice(0, 255), occurredAt: now.toISOString() });
  } catch (cause) { failed.push(`the audit line (${/** @type {Error} */ (cause).message})`); }
  try {
    await writeNote(data, LAST_BACKUP_ITEM, { at: now.toISOString(), by: actor ?? '', records: total, sessions: counts.sessions ?? 0, answers: includes.includes('responses') ? counts.responses ?? 0 : null, parts });
  } catch (cause) { failed.push(`the note of when it was taken (${/** @type {Error} */ (cause).message})`); }
  return failed.length ? `The backup is on your computer; this site could not be told of it: ${failed.join(' and ')}.` : '';
}

/** A restore finished: the note that keeps its to-dos on the Overview until they are put away (`done`). @param {any} data @param {{ takenAt: string, site: string | null, created: number, done?: boolean, now?: Date }} restored */
export const noteRestore = (data, { takenAt, site, created, done = false, now = new Date() }) =>
  writeNote(data, LAST_RESTORE_ITEM, { at: now.toISOString(), takenAt, site: String(site ?? '').slice(0, 120), created, done });

/** How long ago, in the Overview's words. @param {number} ms */
export function agoWords(ms) {
  const days = Math.floor(ms / DAY);
  if (ms < 60 * 60 * 1000) return 'less than an hour ago';
  if (days < 1) { const hours = Math.floor(ms / (60 * 60 * 1000)); return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`; }
  return days === 1 ? 'yesterday' : `${n(days)} days ago`;
}

/**
 * The Overview's line of the last backup: its words, and whether it is said in amber (`attention`), with why. `sizes`: the lists' counts when
 * Read sizes has run (else the growth is not known, and only the age counts).
 * @param {{ at: string, answers?: number | null, sessions?: number } | null} note
 * @param {{ now?: number, sizes?: { key: string, count: number | null }[] | null }} [seen]
 * @returns {{ words: string, attention: boolean, why: string }}
 */
export function lastBackupLine(note, { now = Date.now(), sizes = null } = {}) {
  if (!note) return { words: NO_BACKUP, attention: true, why: 'Take one before a session day, and before the lists are changed: Backup, under Manage.' };
  const age = Math.max(0, now - Date.parse(note.at));
  const held = note.answers === null || note.answers === undefined ? 'without the answers' : `${n(note.answers)} ${note.answers === 1 ? 'answer' : 'answers'}`;
  const words = `Last backup: ${agoWords(age)}, ${held}.`;
  const countOf = (/** @type {string} */ key) => sizes?.find((size) => size.key === key)?.count ?? null;
  const more = { sessions: countOf('sessions') === null ? 0 : /** @type {number} */ (countOf('sessions')) - (note.sessions ?? 0), responses: countOf('responses') === null || note.answers == null ? 0 : /** @type {number} */ (countOf('responses')) - note.answers };
  if (age > BACKUP_OLD_DAYS * DAY) return { words, attention: true, why: `It is more than ${BACKUP_OLD_DAYS} days old: take a new one (Backup, under Manage).` };
  if (more.sessions >= BACKUP_GROWN.sessions) return { words, attention: true, why: `The site holds ${n(more.sessions)} more sessions than that backup: take a new one.` };
  if (more.responses >= BACKUP_GROWN.responses) return { words, attention: true, why: `The site holds ${n(more.responses)} more answer items than that backup: take a new one.` };
  if (note.answers == null) return { words, attention: true, why: 'It holds no answers: take one with Include answers.' };
  return { words, attention: false, why: '' };
}

/** What Create says before it changes lists that are in use: take a backup first, and when the last one was. @param {Parameters<typeof lastBackupLine>[0]} note @param {boolean} takenNow a backup was taken in this visit */
export function backupFirstWords(note, takenNow, now = Date.now()) {
  if (takenNow) return 'A backup was taken in this visit.';
  return `These lists are in use: take a backup first (Backup, under Manage), so that the site can be put back as it is. ${lastBackupLine(note, { now }).words}`;
}

// ---- Capacity: how big this site is ---------------------------------------------------------------------------------------------------

/** SharePoint's list view threshold, as it is set by default: above it a view shows nothing, and a read that filters on a column without an index is refused. */
export const THRESHOLD = 5000;
/** The lists that gain items with every session held (the rest get bigger only when a person adds a client, an activity or a role). */
const GROWING = Object.freeze(['tracks', 'responses', 'visitorroster', 'qrtokens', 'uservisitlogs', 'sessionsummary', 'auditlog', 'mailoutbox']);
const CAPACITY_WORDS = Object.freeze({ room: 'Room', watch: 'Watch', act: 'Act', unread: 'Not read' });
const POINTERS = Object.freeze({
  session: 'Take a backup, then delete the sessions that are no longer needed (Sessions): their guests, codes, iPads and answers go with them.',
  log: 'It is a log: take a backup; older lines can then be deleted in SharePoint by a site owner.',
  content: 'It grows only as people add to it: look for clients that are no longer needed (Clients), and for orphans (Cleanup).',
});
const pointerOf = (/** @type {string} */ key) => (['auditlog', 'mailoutbox', 'uservisitlogs'].includes(key) ? POINTERS.log : GROWING.includes(key) ? POINTERS.session : POINTERS.content);

/**
 * Each list against the threshold: Room below three fifths of it, Watch from there, Act from nine tenths; a list that grows with every session
 * says so; from Watch on, what to do. The fullest first.
 * @param {{ key: string, title: string, count: number | null, message?: string }[]} sizes @param {number} [threshold]
 */
export function capacityRows(sizes, threshold = THRESHOLD) {
  return sizes.filter((size) => LISTS[size.key]).map(({ key, title, count, message = '' }) => {
    const state = typeof count !== 'number' ? 'unread' : count >= threshold * 0.9 ? 'act' : count >= threshold * 0.6 ? 'watch' : 'room';
    return {
      key, title, state, word: CAPACITY_WORDS[state], tone: state === 'act' ? 'danger' : state === 'watch' ? 'warn' : state === 'room' ? 'ok' : 'neutral',
      items: typeof count === 'number' ? n(count) : 'Could not be read', count,
      share: typeof count === 'number' ? `${Math.min(999, Math.round((count / threshold) * 100))}%` : '',
      growing: GROWING.includes(key),
      pointer: state === 'act' || state === 'watch' ? pointerOf(key) : state === 'unread' ? message : '',
    };
  }).sort((one, two) => (two.count ?? -1) - (one.count ?? -1));
}

/** The card's one line. @param {ReturnType<typeof capacityRows>} rows */
export function capacityLine(rows, threshold = THRESHOLD) {
  const act = rows.filter((row) => row.state === 'act');
  const watch = rows.filter((row) => row.state === 'watch');
  const total = rows.reduce((sum, row) => sum + (row.count ?? 0), 0);
  const head = `${n(total)} items in ${rows.length} lists.`;
  if (act.length) return `${head} Act: ${act.map((row) => `${row.title} (${row.items})`).join(', ')} ${act.length === 1 ? 'is' : 'are'} at or near SharePoint's ${n(threshold)}-item list view threshold.`;
  if (watch.length) return `${head} Watch: ${watch.map((row) => `${row.title} (${row.items})`).join(', ')}. No list is near SharePoint's ${n(threshold)}-item list view threshold yet.`;
  return `${head} Every list has room: none is past three fifths of SharePoint's ${n(threshold)}-item list view threshold.`;
}
export const THRESHOLD_NOTE = 'Above 5,000 items SharePoint\'s own list views show nothing, and SharePoint refuses a read that filters on a column without an index. 5,000 is SharePoint Server\'s default: a farm administrator can have set another. It only reads: nothing here changes the site.';
