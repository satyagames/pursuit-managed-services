// Setup's Backup (Prompt 50, Phase D; Prompt 73: version 2 of the file), as plain rules: which lists a backup holds and why (BACKUP_PLAN, every list
// of the schema decided), what is never in a file (the admins and their PIN hashes, any column pms-schema-meta.js marks `secret`, which session is
// live, the version of the lists and the old site's groups), the file's name, the file itself built as parts of small pieces (createBackupWriter:
// never one large string), and reading it back before it is called ready (readBack: the counts, no id twice, and the records that point at a
// record the file does not hold, counted in words). A reader takes both versions (describeBackup): version 1 is { version: 1, data }, what
// `npm run export:sharepoint` makes and what Backup made until Prompt 73, which Moving content's old path imports (lib/setup/setup-import.js);
// version 2 is what lib/setup/setup-restore.js restores. It reads nothing of the site. No DOM. Only the Setup page imports it.
import { slugify } from '../data/dataService.js';
import { LISTS } from '../schema/pms-schema.js';
import { META } from '../schema/pms-schema-meta.js';

/** The version of the file this build writes. */
export const BACKUP_VERSION = 2;
/** A part of a file is closed at about this size, and the next one begun: 40 MB. */
export const MAX_PART_BYTES = 40 * 1024 * 1024;
/** The most text held as one string while a file is written: a piece of about a megabyte, then it is put away as a Blob. */
const PIECE_CHARS = 1_000_000;

/**
 * Every list of the schema, in the order a file holds them, which is the order they are restored in (parents before children): whether a backup
 * holds it (`always`; `answers`: with "Include answers", on unless unticked; `optional`: only when asked, off unless ticked; `never`), and why.
 */
export const BACKUP_PLAN = Object.freeze([
  { key: 'clients', hold: 'always', group: 'content', why: 'The clients and their looks: everything else belongs to one.' },
  { key: 'brandtemplates', hold: 'always', group: 'content', why: 'The industry looks, the starter ones and those made here.' },
  { key: 'sections', hold: 'always', group: 'content', why: 'The activities, the clients\' own and each session\'s copies.' },
  { key: 'questions', hold: 'always', group: 'content', why: 'The questions of the activities.' },
  { key: 'options', hold: 'always', group: 'content', why: 'The answer options of the questions, with which is right.' },
  { key: 'sessions', hold: 'always', group: 'content', why: 'The sessions, planned, held and ended. Which is live is not held: a restored session is never live.' },
  { key: 'users', hold: 'always', group: 'people', why: 'The people of the app, with their status.' },
  { key: 'roleassignments', hold: 'always', group: 'people', why: 'Who has which role, where and until when; an expired role stays expired.' },
  { key: 'visitorroster', hold: 'answers', group: 'answers', why: 'The guests of each session: names, so only with the answers.' },
  { key: 'qrtokens', hold: 'answers', group: 'answers', why: 'The guests\' QR codes and which iPad used each.' },
  { key: 'tracks', hold: 'answers', group: 'answers', why: 'The iPads (visits) of each session: without them Results show no guests.' },
  { key: 'responses', hold: 'answers', group: 'answers', why: 'The answer items, one for each iPad: without them Results show no answers.' },
  { key: 'uservisitlogs', hold: 'answers', group: 'answers', why: 'The visit log: who opened which page, when.' },
  { key: 'sessionsummary', hold: 'answers', group: 'answers', why: 'Each ended session\'s totals for the Leadership dashboard, which are made from its answers.' },
  { key: 'auditlog', hold: 'always', group: 'people', why: 'The record of who gave, changed or removed access, and of the settings changed.' },
  { key: 'mailoutbox', hold: 'optional', group: 'mail', why: 'The log of emails sent, with their text: history only, so off unless asked for.' },
  { key: 'appsettings', hold: 'always', group: 'settings', why: 'The site\'s settings that are no secret (the fiscal year, the smallest sample, the limit of live sessions, the access grid); not the version of the lists, not the old pointer to a live session, not the row of the old site\'s groups.' },
  { key: 'adminusers', hold: 'never', group: 'never', why: 'The admins\' PIN hashes are secrets: they are never in a file. Admins are added again on the new site.' },
]);

/** The lists of each group, in the file's order (`content` in the order a version 1 import puts them on a site). */
export const BACKUP_LISTS = Object.freeze({
  content: Object.freeze(['clients', 'sections', 'questions', 'options', 'sessions', 'brandtemplates']),
  people: Object.freeze(['users', 'roleassignments', 'auditlog']),
  answers: Object.freeze(BACKUP_PLAN.filter((row) => row.group === 'answers').map((row) => row.key)),
  mail: Object.freeze(['mailoutbox']),
  settings: Object.freeze(['appsettings']),
});

/** The lists a backup holds with these choices, in the file's order. @param {{ answers?: boolean, mail?: boolean }} [choices] */
export const listsHeld = ({ answers = true, mail = false } = {}) => BACKUP_PLAN
  .filter((row) => row.hold === 'always' || (row.hold === 'answers' && answers) || (row.hold === 'optional' && mail)).map((row) => row.key);

/** The columns the schema names as secret, as [list key, column]: never in a file (scripts/test-setup-restore.js holds every file to it). */
export const SECRET_COLUMNS = Object.freeze(Object.entries(META).flatMap(([key, list]) => Object.entries(list.columns ?? {})
  .filter(([, column]) => column.secret === true).map(([column]) => Object.freeze([key, column]))));

/** The one settings item a file holds, and the fields of it that are held: the site's own settings, none of them a secret. */
export const SETTINGS_ITEM = 'default';
export const SETTINGS_FIELDS = Object.freeze(['fiscalYearStartMonth', 'minSample', 'accessOverrides', 'maxLiveSessions']);
/** What a session's record never carries in a file or onto a site: which session is live is decided by a person, on the site, never by a restore (D4). */
export const LIVE_FIELDS = Object.freeze(['isLive', 'liveSince', 'liveUntil']);

const secretFields = (/** @type {string} */ list) => SECRET_COLUMNS.filter(([key]) => key === list)
  .map(([, column]) => Object.entries(LISTS[list].fields).find(([, spec]) => spec.column === column)?.[0]);
const empty = (/** @type {unknown} */ value) => value === null || value === undefined || value === '';

/**
 * A record as a file holds it: without a secret, without what is never held (a session's live state; of the settings item all but SETTINGS_FIELDS),
 * and without the columns that are empty (an empty column is left out). Null for a record that is not held at all (a settings row other than `default`).
 * @param {string} list @param {Record<string, any>} record
 */
export function fileRecord(list, record) {
  if (list === 'appsettings' && record.id !== SETTINGS_ITEM) return null;
  const leave = new Set([...secretFields(list), ...(list === 'sessions' ? LIVE_FIELDS : [])]);
  const keep = list === 'appsettings' ? new Set(['id', ...SETTINGS_FIELDS]) : null;
  return Object.fromEntries(Object.entries(record).filter(([key, value]) => !leave.has(key) && (!keep || keep.has(key)) && !empty(value)));
}

/** What each list's records are called, one and many. */
const WHAT = Object.freeze({
  clients: ['client', 'clients'], sections: ['activity', 'activities'], questions: ['question', 'questions'], options: ['answer option', 'answer options'],
  sessions: ['session', 'sessions'], brandtemplates: ['template', 'templates'], tracks: ['iPad', 'iPads'], responses: ['answer item', 'answer items'],
  users: ['person', 'people'], roleassignments: ['role', 'roles'], auditlog: ['audit line', 'audit lines'], visitorroster: ['guest', 'guests'],
  qrtokens: ['guest code', 'guest codes'], uservisitlogs: ['visit', 'visits'], sessionsummary: ['session summary', 'session summaries'],
  mailoutbox: ['email', 'emails'], appsettings: ['settings item', 'settings items'], adminusers: ['admin', 'admins'],
});
/** "3 clients", "1 answer item". @param {string} list @param {number} count */
export const counted = (list, count) => `${count.toLocaleString('en-US')} ${WHAT[/** @type {keyof typeof WHAT} */ (list)]?.[count === 1 ? 0 : 1] ?? list}`;
/** The name of a list's records, many: "answer items". @param {string} list */
export const namedMany = (list) => WHAT[/** @type {keyof typeof WHAT} */ (list)]?.[1] ?? list;

/** The counts in words, in the file's order: "2 clients, 6 activities, ...". @param {Record<string, number>} counts */
export const countWords = (counts) => Object.entries(counts).map(([list, count]) => counted(list, count)).join(', ');

const two = (/** @type {number} */ value) => String(value).padStart(2, '0');

/**
 * The part of a file's name that says which site and when: <site>-<yyyy-mm-dd-hhmm>, the site the last part of its address (or its host), `local` on
 * the local server, and the time this computer's. Backup's and the Activity record's files share it.
 * @param {string | null | undefined} siteUrl @param {Date} [at]
 */
export function fileStamp(siteUrl, at = new Date()) {
  let site = 'local';
  if (siteUrl) {
    const url = new URL(siteUrl);
    const parts = url.pathname.split('/').filter(Boolean);
    site = slugify(parts.at(-1) ?? url.hostname.split('.').slice(0, 2).join('-')) || 'site';
  }
  return `${site}-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`;
}

/**
 * The backup's file name: pms-backup-<site>-<yyyy-mm-dd-hhmm>.json, and for a file in several parts ...-part2of3.json.
 * @param {string | null | undefined} siteUrl @param {Date} [at] @param {{ n: number, of: number }} [part]
 */
export const backupFileName = (siteUrl, at = new Date(), part = { n: 1, of: 1 }) => `pms-backup-${fileStamp(siteUrl, at)}${part.of > 1 ? `-part${part.n}of${part.of}` : ''}.json`;

/** The text of a version 1 file (what Backup wrote until Prompt 73; kept for the tests of the old import). @param {{ version: 1, data: Record<string, unknown[]> }} backup */
export const backupText = (backup) => `${JSON.stringify(backup, null, 2)}\n`;

/**
 * Builds a version 2 file without ever holding it as one string: each list's records are added a page at a time (`add`), written a record to a
 * line into pieces of about a megabyte, and each piece is put away as a Blob. When a part reaches `maxPartBytes` the next one begins, so a long list
 * runs over several parts (each part is a whole version 2 file: its `data` holds that part's records). `finish` writes each part's opening, which
 * says the part's place and the counts of the whole backup, and gives the parts. `largest` is the longest string it held.
 * @param {{ app?: string | null, site: string | null, takenAt: string, schema: number | null, includes: string[], maxPartBytes?: number }} meta
 *   (`app`: the product's name, APP_NAME, handed in by the card: Node cannot load it)
 */
export function createBackupWriter({ app = null, site, takenAt, schema, includes, maxPartBytes = MAX_PART_BYTES }) {
  /** @type {{ bytes: number, lists: { list: string, pieces: Blob[], count: number }[] }[]} */
  const parts = [{ bytes: 0, lists: [] }];
  let largest = 0;
  const put = (/** @type {string} */ list, /** @type {string} */ text, /** @type {number} */ count) => {
    const piece = new Blob([text]);
    largest = Math.max(largest, text.length);
    if (parts.at(-1).bytes > 0 && parts.at(-1).bytes + piece.size > maxPartBytes) parts.push({ bytes: 0, lists: [] });
    const part = parts.at(-1);
    let held = part.lists.at(-1);
    if (held?.list !== list) { held = { list, pieces: [], count: 0 }; part.lists.push(held); }
    held.pieces.push(piece);
    held.count += count;
    part.bytes += piece.size;
  };
  return {
    /** Adds a page of a list's records (none: the list is in the file, empty). @param {string} list @param {Record<string, unknown>[]} records */
    add(list, records) {
      if (!parts.some((part) => part.lists.some((held) => held.list === list))) {
        const part = parts.at(-1);
        if (part.lists.at(-1)?.list !== list) part.lists.push({ list, pieces: [], count: 0 });
      }
      let text = '';
      let count = 0;
      for (const record of records) {
        const line = JSON.stringify(record);
        if (text && text.length + line.length > PIECE_CHARS) { put(list, text, count); text = ''; count = 0; }
        text += `${text ? ',\n' : ''}${line}`;
        count += 1;
      }
      if (text) put(list, text, count);
    },
    get largest() { return largest; },
    /**
     * The parts, each { n, of, name, blob, counts } (`counts`: what this part holds of each list).
     * @param {{ counts: Record<string, number>, missingColumns: Record<string, string[]>, pictures: string[], pictureFolder?: string | null, name?: (part: { n: number, of: number }) => string, schema?: number | null }} end
     * (`schema`: the version of the site's lists, when it was only learned while the lists were read)
     */
    finish({ counts, missingColumns, pictures, pictureFolder = null, name = (part) => `pms-backup-part${part.n}of${part.of}.json`, schema: known = schema }) {
      return parts.map((part, at) => {
        const place = { n: at + 1, of: parts.length };
        const head = JSON.stringify({ version: BACKUP_VERSION, app, schema: known, takenAt, site, part: place, includes, missingColumns, pictures: at === 0 ? pictures : [], pictureFolder, counts });
        largest = Math.max(largest, head.length);
        /** @type {(string | Blob)[]} */
        const pieces = [`${head.slice(0, -1)},"data":{`];
        part.lists.forEach((held, index) => {
          pieces.push(`${index ? ',' : ''}\n${JSON.stringify(held.list)}:[${held.pieces.length ? '\n' : ''}`);
          held.pieces.forEach((piece, position) => { if (position) pieces.push(',\n'); pieces.push(piece); });
          pieces.push(held.pieces.length ? '\n]' : ']');
        });
        pieces.push('\n}}\n');
        return { ...place, name: name(place), blob: new Blob(pieces, { type: 'application/json' }), counts: Object.fromEntries(part.lists.map((held) => [held.list, held.count])) };
      });
    },
  };
}

/**
 * Which record of a list points at which other list: [field, the list it names, whether a restore leaves the record out when that record is
 * neither in the file nor on the site]. An answer item whose iPad is gone is counted and still restored (Results count it on the old site, so
 * they must on the new one); an answer item, an iPad, a guest or a code of a session that is gone, and a session of a client that is gone, are
 * orphans: counted, and not created.
 */
export const POINTS_AT = Object.freeze({
  sessions: [['clientId', 'clients', true]],
  sections: [['clientId', 'clients', true], ['sessionId', 'sessions', true]],
  questions: [['sectionId', 'sections', true]],
  options: [['questionId', 'questions', true]],
  roleassignments: [['userKey', 'users', true]],
  visitorroster: [['sessionId', 'sessions', true]],
  qrtokens: [['sessionId', 'sessions', true]],
  tracks: [['sessionId', 'sessions', true]],
  responses: [['sessionId', 'sessions', true], ['trackId', 'tracks', false]],
  sessionsummary: [['id', 'sessions', true]],
});
const ONE = Object.freeze({ clients: 'a client', sessions: 'a session', sections: 'an activity', questions: 'a question', users: 'a person', tracks: 'an iPad' });

/**
 * What a file is, in words, for either version: { ok, version, holds, lacks, counts, words }. `holds` are the lists it has, `lacks` the lists of
 * the schema it has not (the admins never). Not ok: something that is no backup of this app, or a version this build does not know.
 * @param {any} file the parsed file (one part)
 */
export function describeBackup(file) {
  const no = (/** @type {string} */ words) => ({ ok: false, version: null, holds: [], lacks: [], counts: {}, words });
  if (!file || typeof file !== 'object' || Array.isArray(file) || !file.data || typeof file.data !== 'object' || Array.isArray(file.data)) return no('This is not a backup of this app: it has no lists in it.');
  if (file.version !== 1 && file.version !== BACKUP_VERSION) return no(`This file says version ${String(file.version)}; this build reads versions 1 and ${BACKUP_VERSION}. Use the build that made it.`);
  const all = BACKUP_PLAN.filter((row) => row.hold !== 'never').map((row) => row.key);
  const holds = all.filter((key) => Array.isArray(file.data[key]));
  const lacks = all.filter((key) => !holds.includes(key));
  const counts = Object.fromEntries(holds.map((key) => [key, file.version === 1 ? file.data[key].length : file.counts?.[key] ?? file.data[key].length]));
  const lackWords = lacks.length ? ` It does not hold: ${lacks.map(namedMany).join(', ')}.` : ' It holds every list a backup can.';
  const words = file.version === 1
    ? `A version 1 file: ${countWords(counts)}. Only its content (clients, activities, questions, answer options, sessions and templates) is put back, as before; any iPads and answers in it are not restored.${lackWords}`
    : `A version 2 backup of ${file.site ?? 'the local server'}, taken ${String(file.takenAt).slice(0, 16).replace('T', ' ')} UTC${file.part?.of > 1 ? ` (part ${file.part.n} of ${file.part.of})` : ''}: ${countWords(counts)}.${lackWords}`;
  return { ok: true, version: file.version, holds, lacks, counts, words };
}

/**
 * Reads the parts of a file back before it is called ready: each must parse, be a version 2 file in its place, and together they must hold as
 * many records of each list as were read, with no id twice in a list. Records that point at a record the file does not hold are counted in
 * words (an orphan is not a failure: the site holds it, so the file does). Resolves to { ok, words, orphans }.
 * @param {{ n?: number, blob: Blob }[]} parts @param {Record<string, number>} counts
 */
export async function readBack(parts, counts) {
  const no = (/** @type {string} */ why) => ({ ok: false, words: `The file could not be read back: ${why}` });
  /** @type {Record<string, Set<string>>} */
  const ids = {};
  /** @type {Record<string, number>} */
  const held = {};
  /** @type {[string, string, string][]} */
  const links = []; // (child list, parent list, the id it names)
  for (const [at, part] of parts.entries()) {
    let file;
    try { file = JSON.parse(await part.blob.text()); } catch { return no('it is not whole.'); }
    if (file?.version !== BACKUP_VERSION || !file.data || typeof file.data !== 'object') return no('it is not a backup file.');
    if (file.part?.n !== at + 1 || file.part?.of !== parts.length) return no(`part ${at + 1} of ${parts.length} says it is part ${file.part?.n} of ${file.part?.of}.`);
    for (const [list, records] of Object.entries(file.data)) {
      if (!Array.isArray(records)) return no(`${list} is not a list.`);
      ids[list] ??= new Set();
      held[list] = (held[list] ?? 0) + records.length;
      for (const record of records) {
        const id = String(record?.id ?? '');
        if (!id) return no(`a record of ${list} has no id.`);
        if (ids[list].has(id)) return no(`the id ${id} is twice in ${list}.`);
        ids[list].add(id);
        for (const [field, parent] of POINTS_AT[/** @type {keyof typeof POINTS_AT} */ (list)] ?? []) if (!empty(record[field])) links.push([list, parent, String(record[field])]);
      }
    }
  }
  for (const [list, count] of Object.entries(counts)) {
    if ((held[list] ?? 0) !== count) return no(`it holds ${counted(list, held[list] ?? 0)}, and ${count} were read.`);
  }
  /** @type {Record<string, number>} */
  const orphans = {};
  for (const [, parent, id] of links) if (ids[parent] && !ids[parent].has(id)) orphans[parent] = (orphans[parent] ?? 0) + 1;
  const orphanWords = Object.entries(orphans).map(([parent, count]) => `${count.toLocaleString('en-US')} ${count === 1 ? 'record points' : 'records point'} to ${ONE[/** @type {keyof typeof ONE} */ (parent)] ?? parent} that is not in the file${count === 1 ? ' (an orphan)' : ' (orphans)'}`);
  return { ok: true, words: [`${countWords(counts)}${parts.length > 1 ? `, in ${parts.length} parts` : ''}`, ...orphanWords].join('. '), orphans };
}
