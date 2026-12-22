// The plan of a restore (Prompt 73): the chosen files opened as one backup, and what restoring them on this site would do, writing NOTHING.
// Plain JS with JSDoc and no DOM; only the Setup page imports it. lib/setup/setup-restore.js carries the plan out and compares; its header says
// what binds a restore (decisions D2, D3, D4, D5, D7), the order and why ids are kept.
//
//   openBackup      reads the chosen files (one, or the parts of one backup), checks they belong together and are all there, and keeps of each
//                   record only what a plan needs (its id, what it points at, any column this build does not know). One part at a time is held
//                   parsed, so a backup of many parts does not have to fit in memory at once.
//   planRestore     reads the ids on the site, list by list, and says for each list how many records the file holds, how many are here already,
//                   how many will be created, and how many are skipped and why (an orphan; a column this build does not know; an id that is
//                   twice in the file). It names the pictures the file names that this site's library lacks, and the columns the old site lacked.
//   restoredRecord  a record of the file as it is written here: never a session's live state; a picture's address moved to this site's library.
//   comparable      what a record comes to, for Compare.
//   withPicturesAtHome  the same with each picture's address in either site's library brought down to its file, for Compare (Prompt 77).
import { LISTS } from '../schema/pms-schema.js';
import { BACKUP_PLAN, LIVE_FIELDS, POINTS_AT, SETTINGS_FIELDS, SETTINGS_ITEM, countWords, describeBackup, namedMany } from './backup.js';
import { LIBRARY_KEY, listAddress } from './provision-site.js';

/** The order lists are restored in, which is the order a file holds them (lib/setup/backup.js BACKUP_PLAN): parents before children. */
export const RESTORE_ORDER = Object.freeze(BACKUP_PLAN.filter((row) => row.hold !== 'never').map((row) => row.key));
/** The largest file (one part) Restore takes: 250 MB. Backup closes a part at 40 MB. */
const MAX_FILE_BYTES = 250 * 1024 * 1024;
export const MAX_FILE_WORDS = 'A file (one part of a backup) can be 250 MB at most.';
/** The order in which it is worked out what will exist: what a record points at is settled before the record is. */
const SETTLE_ORDER = ['clients', 'brandtemplates', 'users', 'sessions', 'sections', 'questions', 'options', 'roleassignments', 'visitorroster', 'qrtokens', 'tracks', 'responses', 'uservisitlogs', 'sessionsummary', 'auditlog', 'mailoutbox', 'appsettings'];
const ANSWER_KEYS = ['id', 'trackId', 'sessionId', 'clientId', 'responses', 'damaged'];
const PARENT_WORDS = Object.freeze({ clients: 'client', sessions: 'session', sections: 'activity', questions: 'question', users: 'person', tracks: 'iPad' });
export const empty = (/** @type {unknown} */ value) => value === null || value === undefined || value === '' || value === false || (Array.isArray(value) && value.length === 0);
export const plural = (/** @type {number} */ count, /** @type {string} */ one, many = `${one}s`) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

/** The columns of a record this build does not know (a file made by a newer build, or edited by hand). */
function strayOf(/** @type {string} */ list, /** @type {Record<string, unknown>} */ record) {
  const known = list === 'responses' ? ANSWER_KEYS : Object.keys(LISTS[list].fields);
  return Object.keys(record).filter((key) => !known.includes(key));
}

/**
 * Opens the chosen files as one backup. `files` are [{ name, size, text() }] (a File is one). Resolves to a source:
 *   { ok: false, words } for anything that is not one whole backup (a file too large, not JSON, not a backup, two backups mixed, a part missing), or
 *   { ok: true, version: 1, file, words, holds, lacks, counts } for a version 1 file (lib/setup/setup-import.js imports it), or
 *   { ok: true, version: 2, meta, counts, includes, missingColumns, pictures, pictureFolder, index, parts, load, words, holds, lacks }
 * where `index[list]` is [{ id, part, links, stray }] and `load(n)` gives part n parsed (the last one loaded is kept, no more).
 * @param {{ name: string, size: number, text: () => Promise<string> }[]} files
 */
export async function openBackup(files) {
  const no = (/** @type {string} */ words) => ({ ok: /** @type {const} */ (false), version: null, words });
  if (!files.length) return no('Choose the backup file, or all the parts of one backup.');
  const large = files.find((file) => file.size > MAX_FILE_BYTES);
  if (large) return no(`${large.name} is larger than 250 MB. ${MAX_FILE_WORDS}`);
  /** @type {Map<number, { name: string, text: () => Promise<string> }>} */
  const byPart = new Map();
  /** @type {Record<string, { id: string, part: number, links: (string | null)[], stray: string[] }[]>} */
  const index = {};
  let head = null;
  let cached = /** @type {{ n: number, file: any } | null} */ (null);
  for (const chosen of files) {
    let file;
    try { file = JSON.parse(await chosen.text()); } catch { return no(`${chosen.name} could not be read: it is not whole, or it is not a backup file.`); }
    const told = describeBackup(file);
    if (!told.ok) return no(`${chosen.name}: ${told.words}`);
    if (told.version === 1) {
      if (files.length > 1) return no(`${chosen.name} is a version 1 file: choose it alone.`);
      return { ok: /** @type {const} */ (true), version: /** @type {const} */ (1), file, words: told.words, holds: told.holds, lacks: told.lacks, counts: told.counts };
    }
    const place = file.part ?? { n: 1, of: 1 };
    if (head && (head.takenAt !== file.takenAt || head.site !== file.site || head.part.of !== place.of)) return no(`${chosen.name} is of another backup than the first file: choose the parts of ONE backup.`);
    if (byPart.has(place.n)) return no(`Part ${place.n} of ${place.of} was chosen twice.`);
    if (place.n === 1 || !head) head = { ...file, data: undefined, part: place, told: place.n === 1 ? told : head?.told ?? told };
    byPart.set(place.n, chosen);
    for (const [list, records] of Object.entries(file.data)) {
      if (!LISTS[list] || !Array.isArray(records)) continue;
      index[list] ??= [];
      for (const record of /** @type {Record<string, any>[]} */ (records)) {
        index[list].push({
          id: record?.id === undefined || record?.id === null ? '' : String(record.id), part: place.n,
          links: (POINTS_AT[/** @type {keyof typeof POINTS_AT} */ (list)] ?? []).map(([field]) => (empty(record?.[field]) ? null : String(record[field]))),
          stray: record && typeof record === 'object' ? strayOf(list, record) : ['(not a record)'],
        });
      }
    }
    cached = { n: place.n, file };
  }
  const of = head.part.of;
  const missing = Array.from({ length: of }, (_, at) => at + 1).filter((n) => !byPart.has(n));
  if (missing.length) return no(`${missing.map((n) => `Part ${n} of ${of}`).join(' and ')} ${missing.length === 1 ? 'is' : 'are'} missing: choose all ${of} files of the backup together.`);
  const first = byPart.size === 1 ? cached?.file : null;
  const meta = first ?? JSON.parse(await /** @type {{ text: () => Promise<string> }} */ (byPart.get(1)).text());
  if (!first) cached = { n: 1, file: meta };
  const told = describeBackup({ ...meta, part: { n: 1, of: 1 }, data: Object.fromEntries(Object.keys(index).map((list) => [list, []])) });
  const counts = Object.fromEntries(RESTORE_ORDER.filter((list) => index[list]).map((list) => [list, index[list].length]));
  return {
    ok: /** @type {const} */ (true), version: /** @type {const} */ (2),
    meta: { takenAt: String(meta.takenAt ?? ''), site: meta.site ?? null, schema: meta.schema ?? null, app: meta.app ?? null },
    counts, includes: meta.includes ?? Object.keys(index), missingColumns: meta.missingColumns ?? {}, pictures: meta.pictures ?? [], pictureFolder: meta.pictureFolder ?? null,
    index, parts: of, holds: told.holds, lacks: told.lacks,
    words: `A version 2 backup of ${meta.site ?? 'the local server'}, taken ${String(meta.takenAt).slice(0, 16).replace('T', ' ')} UTC${of > 1 ? `, in ${of} parts` : ''}: ${countWords(counts)}.${told.lacks.length ? ` It does not hold: ${told.lacks.map(namedMany).join(', ')}.` : ''}`,
    /** Part `n`, parsed: read again from its file unless it is the one held. @param {number} n */
    async load(n) {
      if (cached?.n !== n) {
        cached = null; // (let the part that was held go before the next is read)
        cached = { n, file: JSON.parse(await /** @type {{ text: () => Promise<string> }} */ (byPart.get(n)).text()) };
      }
      return cached.file;
    },
  };
}

/** The address of a site's picture library as records hold it (whole, no slash at its end), or null. */
const folderAddress = (/** @type {string | null | undefined} */ siteUrl, /** @type {string | null | undefined} */ serverRelative) => {
  try { return siteUrl && serverRelative ? new URL(serverRelative, siteUrl).href.replace(/\/+$/, '') : null; } catch { return null; }
};

/**
 * A record of the file as it is written here: without a session's live state (D4), and with each picture's address moved from the old site's
 * library to this one's (`move`: { from, to } whole addresses and { fromPath, toPath } the same as the server's paths; null when either is unknown).
 * @param {string} list @param {Record<string, any>} record @param {{ from: string, to: string, fromPath: string, toPath: string } | null} move
 */
export function restoredRecord(list, record, move) {
  let out = list === 'sessions' ? Object.fromEntries(Object.entries(record).filter(([key]) => !LIVE_FIELDS.includes(key))) : record;
  if (move && move.from !== move.to) {
    const text = JSON.stringify(out);
    if (text.includes(move.fromPath)) {
      const inJson = (/** @type {string} */ value) => JSON.stringify(value).slice(1, -1);
      out = JSON.parse(text.split(`${inJson(move.from)}/`).join(`${inJson(move.to)}/`).split(`"${inJson(move.fromPath)}/`).join(`"${inJson(move.toPath)}/`));
    }
  }
  return out;
}

/** What a record comes to, for comparing a record of the file with the record on the site: nothing for an empty column, a date as its moment, and never a session's live state. */
export function comparable(/** @type {string} */ list, /** @type {Record<string, any>} */ record) {
  const fields = LISTS[list].fields;
  const out = Object.entries(record).filter(([key, value]) => !empty(value) && !(list === 'sessions' && LIVE_FIELDS.includes(key)))
    .map(([key, value]) => {
      const kind = /** @type {Record<string, { kind?: string }>} */ (fields)[key]?.kind;
      if (kind === 'date' && key !== 'date' && typeof value === 'string' && Number.isFinite(Date.parse(value))) return [key, Date.parse(value)];
      if (key === 'value') return [key, String(value)];
      return [key, value];
    }).sort(([a], [b]) => String(a).localeCompare(String(b)));
  return JSON.stringify(out);
}

/**
 * (Prompt 77) The picture libraries a picture may stand in for Compare: the old site's (as the file names it) and this one's, each as a whole address
 * and as the server's path, decoded and in lower case. Where this site's library cannot be read, its address is taken from the site's and its title.
 * @param {any} source @param {string | null | undefined} siteUrl @param {{ path: string | null } | null} library @param {string | undefined} title
 */
function pictureHomes(source, siteUrl, library, title) {
  const whole = [folderAddress(source.meta.site, source.pictureFolder), folderAddress(siteUrl, library?.path) ?? (siteUrl && title ? `${siteUrl.replace(/\/+$/, '')}/${title}` : null)];
  return [...new Set(whole.filter((each) => each !== null).flatMap((each) => [plainAddress(each), plainAddress(new URL(each).pathname)]))];
}
const plainAddress = (/** @type {string} */ value) => { try { return decodeURIComponent(value).toLowerCase(); } catch { return value.toLowerCase(); } };

/**
 * (Prompt 77) What a record comes to once every picture's address in one of `homes` is only its file: where the library stands is each site's own, and
 * the file is what a record names. Another file, or an address in neither library, is kept as it is, and so still differs.
 * @param {string} list @param {Record<string, any>} record @param {string[]} homes planRestore's
 */
export function withPicturesAtHome(list, record, homes) {
  const walk = (/** @type {any} */ value) => {
    if (typeof value === 'string') {
      if (!value.includes('/')) return value;
      const plain = plainAddress(value);
      const home = homes.find((each) => plain.startsWith(`${each}/`));
      return home ? `picture:${plain.slice(home.length + 1)}` : value;
    }
    if (Array.isArray(value)) return value.map(walk);
    return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, walk(each)])) : value;
  };
  return comparable(list, walk(record));
}

/** The names of the files in this site's picture library, in lower case, and the library's own address; null where it cannot be read (or on the local server). */
async function libraryHere(/** @type {any} */ data) {
  if (!data.isSharePointMode()) return null;
  const address = listAddress(data.sharePointListTitles()[LIBRARY_KEY]);
  const names = new Set();
  let resource = `${address}/RootFolder/Files?$select=Name`;
  while (resource) {
    const answer = await data.probeSharePointRead(null, resource);
    if (!answer.ok) return null;
    for (const file of answer.data?.results ?? answer.data?.value ?? []) names.add(String(file.Name).toLowerCase());
    resource = answer.data?.__next ?? answer.data?.['odata.nextLink'] ?? null;
  }
  const folder = await data.probeSharePointRead(null, `${address}/RootFolder?$select=ServerRelativeUrl`);
  return { names, path: folder.ok ? String(folder.data?.ServerRelativeUrl ?? '').replace(/\/+$/, '') : null };
}

/** How a picture's address moves from the old site's library to this one's, or null when either is not known (then addresses are left as they are). */
function moveOf(/** @type {any} */ source, /** @type {string | null | undefined} */ siteUrl, /** @type {{ path: string | null } | null} */ library) {
  const from = folderAddress(source.meta.site, source.pictureFolder);
  const to = folderAddress(siteUrl, library?.path);
  if (!from || !to || from === to) return null;
  return { from, to, fromPath: new URL(from).pathname, toPath: new URL(to).pathname };
}

/**
 * The plan of a restore: reads the site, writes nothing. `site` is { data, staff, siteUrl? }: the data layer's two doors, and this site's address
 * (for the pictures' addresses). Resolves to
 *   { ok, version: 2, rows: [{ list, title, inFile, here, create, skipped: [{ reason, count, words, columns? }], problem?, settings? }],
 *     pictures: { named, missing, unread }, missingColumns, move, totals: { inFile, here, create, skipped }, words }
 * (`rows` in RESTORE_ORDER; a row's `createIds` are the ids runRestore creates). Not ok: a list of the file is not on this site.
 * @param {Awaited<ReturnType<typeof openBackup>>} source @param {{ data: any, staff: any, siteUrl?: string | null }} site
 */
export async function planRestore(source, site) {
  if (!source.ok || source.version !== 2) throw new Error('planRestore takes a version 2 backup that openBackup has opened.');
  const { data, staff } = site;
  const titles = data.isSharePointMode() ? data.sharePointListTitles() : Object.fromEntries(Object.keys(LISTS).map((key) => [key, key]));
  /** @type {Record<string, Set<string>>} */
  const here = {};
  /** @type {Record<string, string>} */
  const problems = {};
  for (const list of RESTORE_ORDER.filter((key) => source.index[key])) {
    try { here[list] = await staff.readItemIds(list); } catch (cause) {
      here[list] = new Set();
      problems[list] = /** @type {{ status?: number }} */ (cause)?.status === 404 ? `This site has no list ${titles[list]}: press Show the plan, then Create, under Lists.` : `${titles[list]} could not be read: ${/** @type {Error} */ (cause).message}`;
    }
  }
  /** @type {Record<string, Set<string>>} */
  const alive = {}; // what will exist of each list once the restore has run: what is here, and what will be created
  /** @type {Record<string, any>} */
  const rows = {};
  for (const list of SETTLE_ORDER.filter((key) => source.index[key])) {
    const seen = new Set();
    const createIds = new Set();
    let there = 0;
    /** @type {Record<string, { reason: string, count: number, words: string, columns?: string[] }>} */
    const skipped = {};
    const skip = (/** @type {string} */ reason, /** @type {string} */ key, /** @type {string} */ words, /** @type {string[]} */ columns = []) => {
      skipped[key] ??= { reason, count: 0, words, ...(columns.length ? { columns: [] } : {}) };
      skipped[key].count += 1;
      for (const column of columns) if (!skipped[key].columns?.includes(column)) skipped[key].columns?.push(column);
    };
    alive[list] = new Set(here[list]);
    for (const entry of source.index[list]) {
      if (!entry.id || seen.has(entry.id)) { skip('id clash', 'clash', entry.id ? 'the same id is twice in the file: the second is left out' : 'a record has no id'); continue; }
      seen.add(entry.id);
      if (entry.stray.length) { skip('unsupported column', 'stray', 'a column this build does not know', entry.stray); continue; }
      if (here[list].has(entry.id)) { there += 1; continue; }
      const lost = (POINTS_AT[/** @type {keyof typeof POINTS_AT} */ (list)] ?? []).find(([, parent, needed], at) => needed && entry.links[at] !== null && !(alive[parent] ?? new Set()).has(/** @type {string} */ (entry.links[at])));
      if (lost) { skip('orphan', `orphan-${lost[1]}`, `its ${PARENT_WORDS[/** @type {keyof typeof PARENT_WORDS} */ (lost[1])] ?? lost[1]} is neither in the file nor on this site`); continue; }
      createIds.add(entry.id);
      alive[list].add(entry.id);
    }
    rows[list] = { list, title: titles[list] ?? list, inFile: source.index[list].length, here: there, create: createIds.size, skipped: Object.values(skipped), createIds, ...(problems[list] ? { problem: problems[list] } : {}) };
  }
  // The settings: the item `default` is this site's own (Mark the site as ready made it). A setting is filled in only where this site has none.
  if (rows.appsettings) {
    const row = rows.appsettings;
    row.createIds = new Set();
    row.create = 0;
    const held = (await source.load(source.index.appsettings[0]?.part ?? 1)).data.appsettings?.find((/** @type {{ id: string }} */ record) => record.id === SETTINGS_ITEM) ?? null;
    let mine = null;
    if (!problems.appsettings) await staff.readListPages('appsettings', { columns: ['id', ...SETTINGS_FIELDS], onPage: (/** @type {any[]} */ records) => { mine = records.find((record) => record.id === SETTINGS_ITEM) ?? mine; } });
    const wanted = held ? SETTINGS_FIELDS.filter((field) => !empty(held[field])) : [];
    const fill = mine ? wanted.filter((field) => empty(/** @type {Record<string, unknown>} */ (mine)[field])) : [];
    const kept = mine ? wanted.filter((field) => !fill.includes(field) && comparable('appsettings', { v: held[field] }) !== comparable('appsettings', { v: /** @type {Record<string, unknown>} */ (mine)[field] })) : [];
    row.here = mine ? 1 : 0;
    row.settings = { fill, kept, values: held ? Object.fromEntries(fill.map((field) => [field, held[field]])) : {}, columns: (/** @type {string[]} */ fields) => fields.map((field) => LISTS.appsettings.fields[field].column) };
    row.skipped = [
      ...(!mine && held ? [{ reason: 'not ready', count: 1, words: 'this site has no settings item yet: press Mark the site as ready under Lists, then Restore again' }] : []),
      ...(kept.length ? [{ reason: 'set here', count: kept.length, words: `this site has its own value, which is kept: ${kept.map((field) => LISTS.appsettings.fields[field].column).join(', ')}` }] : []),
    ];
  }
  const library = await libraryHere(data);
  const move = moveOf(source, site.siteUrl, library);
  const missing = library ? source.pictures.filter((/** @type {string} */ name) => !library.names.has(String(name).toLowerCase())) : [];
  const ordered = RESTORE_ORDER.filter((list) => rows[list]).map((list) => rows[list]);
  const totals = ordered.reduce((sum, row) => ({ inFile: sum.inFile + row.inFile, here: sum.here + row.here, create: sum.create + row.create + (row.settings?.fill.length ?? 0), skipped: sum.skipped + row.skipped.reduce((count, each) => count + each.count, 0) }), { inFile: 0, here: 0, create: 0, skipped: 0 });
  const trouble = Object.values(problems);
  return {
    ok: trouble.length === 0, version: /** @type {const} */ (2), rows: ordered,
    pictures: { named: source.pictures.length, missing, unread: !library && source.pictures.length > 0 }, missingColumns: source.missingColumns, move, totals,
    homes: pictureHomes(source, site.siteUrl, library, data.isSharePointMode() ? titles[LIBRARY_KEY] : undefined),
    words: trouble.length ? trouble.join(' ') : `${plural(totals.create, 'record')} will be created; ${totals.here.toLocaleString('en-US')} ${totals.here === 1 ? 'is' : 'are'} here already and will not be touched; ${totals.skipped.toLocaleString('en-US')} will be skipped. Nothing was written.`,
  };
}

/** (Prompt 77) The step whose count is live, and which the Site groups card does. */
export const GROUPS_STEP = 'Add the people to the site groups (Site groups): a restore never changes SharePoint\'s own groups. Then press Check site access in People.';
/** The words of what Restore cannot do, to do by hand afterwards, in order (the card's checklist and the Overview's). */
export const AFTER_RESTORE = Object.freeze([
  'Add the admins and their PINs again (Admins): a PIN is never in a backup.',
  'Copy the pictures: the files of the old site\'s picture library into this site\'s. Check the file names those that are missing.',
  GROUPS_STEP,
  'Put the iPads\' accounts in their group (PMS participants).',
  'Press Check Lists (Lists), and run the Self-test.',
  'Send a test email (Email sending).',
]);
