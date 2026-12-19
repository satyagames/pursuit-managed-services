// Setup's Backup reads (Prompt 50, Phase D; Prompt 73: the whole site, at any size). takeBackup reads every list a backup holds
// (lib/setup/backup.js BACKUP_PLAN), each whole and a page at a time, by the data layer's bulk read (lib/data/bulk.js readListPages, through Setup's
// pages' door), and hands each page to the file's writer, so the file is never one large string. On SharePoint it first reads which columns each
// list HAS (the lists' own check, checkSharePointSchema), names only those in its reads, and records the ones a list lacks: a site one version
// older is backed up without Apply (decision D6). It names the pictures of the library (their files are not held), reads the file back, and says
// what it found in words. It reads only: nothing here writes to the site. The rules and the file are lib/setup/backup.js. `data` and `staff` are
// the data layer's two doors, or a test's stand-ins. Only the Setup page imports it.
import * as dataService from '../data/dataService.js';
import * as setupService from '../data/setupService.js';
import { LISTS } from '../schema/pms-schema.js';
import { LIVE_FIELDS, SECRET_COLUMNS, SETTINGS_FIELDS, SETTINGS_ITEM, backupFileName, counted, createBackupWriter, fileRecord, listsHeld, readBack } from './backup.js';
import { LIBRARY_KEY, listAddress } from './provision-site.js';

/** Records to a page: fewer where a record can be long (an answer item holds up to 60,000 characters). */
const PAGE = Object.freeze({ responses: 200, sessionsummary: 200, mailoutbox: 200, clients: 200, brandtemplates: 200, appsettings: 200 });
const PAGE_USUAL = 1000;
/** The pause between two pages of a list on SharePoint, so a long backup does not crowd the site out for the people using it. */
const GAP_MS = 100;
const pause = (/** @type {number} */ ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** The field keys of a list a backup reads: never a secret, never a session's live state, and of the settings item only what is held and the version. */
function fieldsRead(/** @type {string} */ list) {
  const secret = new Set(SECRET_COLUMNS.filter(([key]) => key === list).map(([, column]) => column));
  return Object.entries(LISTS[list].fields).filter(([key, spec]) => !secret.has(spec.column) && !(list === 'sessions' && LIVE_FIELDS.includes(key))
    && (list !== 'appsettings' || ['id', 'schemaVersion', ...SETTINGS_FIELDS].includes(key))).map(([key]) => key);
}

/**
 * Which columns each list lacks on this site, from the lists' own check: { missing: { list: [column] }, absent: [list] } (`absent`: the whole list
 * is not there). SharePoint only; the local server has every column.
 */
async function columnsLacking(/** @type {any} */ data, /** @type {string[]} */ lists) {
  /** @type {Record<string, string[]>} */
  const missing = {};
  const absent = [];
  const titles = data.sharePointListTitles();
  const report = await data.checkSharePointSchema({ batch: true });
  for (const list of lists) {
    const found = report.find((/** @type {{ list: string }} */ entry) => entry.list === titles[list]);
    if (!found) continue;
    if (found.problems.some((/** @type {{ column: string | null }} */ problem) => problem.column === null)) { absent.push(list); continue; }
    const columns = found.problems.filter((/** @type {{ problem: string }} */ problem) => problem.problem === 'Missing.').map((/** @type {{ column: string }} */ problem) => problem.column);
    const inOrder = Object.values(LISTS[list].fields).map((spec) => spec.column).filter((column) => columns.includes(column));
    if (inOrder.length) missing[list] = inOrder;
  }
  return { missing, absent };
}

/** The names of the files in the picture library (their bytes are never in a backup): one read, and the pages after it. None on the local server. */
async function pictureNames(/** @type {any} */ data) {
  const names = [];
  let folder = /** @type {string | null} */ (null); // (the library's own address on this site, as the pictures' addresses in the records begin: Restore moves them to the new site's)
  let resource = `${listAddress(data.sharePointListTitles()[LIBRARY_KEY])}/RootFolder/Files?$select=Name,ServerRelativeUrl`;
  while (resource) {
    const answer = await data.probeSharePointRead(null, resource);
    if (!answer.ok) return { names, folder, words: `The picture library could not be read (${answer.status ?? 'no answer'}: ${answer.message}), so the file names no picture.` };
    for (const file of answer.data?.results ?? answer.data?.value ?? []) {
      names.push(String(file.Name));
      if (!folder && typeof file.ServerRelativeUrl === 'string' && file.ServerRelativeUrl.includes('/')) folder = file.ServerRelativeUrl.slice(0, file.ServerRelativeUrl.lastIndexOf('/'));
    }
    resource = answer.data?.__next ?? answer.data?.['odata.nextLink'] ?? null;
  }
  return { names: names.sort(), folder, words: '' };
}

/**
 * Takes a backup. Resolves to
 *   { state: 'done', parts: [{ n, of, name, blob, counts }], counts, missingColumns, pictures, schema, words, largestString, requests }
 * (`words`: the counts, the orphans, the columns the site lacked and the pictures it names, as the card says them), to
 *   { state: 'failed', parts: null, words } when the file could not be read back, or, when Stop was pressed, to { state: 'stopped', parts: null }.
 * Progress is by list: { list, done, total, records } (`done` lists of `total`, `records` read of this one so far).
 * @param {{ app?: string | null, data?: any, staff?: any, includeAnswers?: boolean, includeMail?: boolean, siteUrl?: string | null, at?: Date, signal?: AbortSignal | null,
 *   onProgress?: (step: { list: string, done: number, total: number, records: number }) => void, maxPartBytes?: number, pageSize?: number | null, gapMs?: number | null }} [options]
 */
export async function takeBackup({ app = null, data = dataService, staff = setupService, includeAnswers = true, includeMail = false, siteUrl = null, at = new Date(), signal = null, onProgress = () => {}, maxPartBytes = undefined, pageSize = null, gapMs = null } = {}) {
  const stopped = /** @type {const} */ ({ state: 'stopped', parts: null, counts: null });
  if (signal?.aborted) return stopped;
  const onSharePoint = data.isSharePointMode();
  const gap = gapMs ?? (onSharePoint ? GAP_MS : 0);
  const lists = listsHeld({ answers: includeAnswers, mail: includeMail });
  const { missing, absent } = onSharePoint ? await columnsLacking(data, lists) : { missing: {}, absent: [] };
  /** @type {Record<string, string[]>} */
  const missingColumns = { ...missing, ...Object.fromEntries(absent.map((list) => [list, Object.values(LISTS[list].fields).map((spec) => spec.column)])) };
  const writer = createBackupWriter({ app, site: siteUrl, takenAt: at.toISOString(), schema: null, includes: lists, ...(maxPartBytes ? { maxPartBytes } : {}) });
  /** @type {Record<string, number>} */
  const counts = {};
  const unreadable = [];
  let schema = null;
  let requests = 0;
  try {
    for (const [index, list] of lists.entries()) {
      counts[list] = 0;
      writer.add(list, []);
      onProgress({ list, done: index, total: lists.length, records: 0 });
      if (absent.includes(list)) continue;
      const lacking = new Set(missing[list] ?? []);
      const read = await staff.readListPages(list, {
        columns: fieldsRead(list).filter((key) => !lacking.has(LISTS[list].fields[key].column)), top: pageSize ?? PAGE[/** @type {keyof typeof PAGE} */ (list)] ?? PAGE_USUAL, signal,
        onPage: async (/** @type {Record<string, any>[]} */ records) => {
          if (list === 'appsettings') schema = records.find((record) => record.id === SETTINGS_ITEM)?.schemaVersion ?? schema;
          const held = records.map((record) => fileRecord(list, record)).filter(Boolean);
          writer.add(list, /** @type {Record<string, unknown>[]} */ (held));
          counts[list] += held.length;
          onProgress({ list, done: index, total: lists.length, records: counts[list] });
          if (gap) await pause(gap);
        },
      });
      requests += read.requests;
      for (const entry of read.unreadable) unreadable.push({ list, ...entry });
    }
  } catch (cause) {
    if (/** @type {{ code?: string }} */ (cause)?.code === 'stopped' || signal?.aborted) return stopped;
    throw cause;
  }
  if (signal?.aborted) return stopped;
  const pictures = onSharePoint ? await pictureNames(data) : { names: [], folder: null, words: '' };
  onProgress({ list: lists.at(-1) ?? '', done: lists.length, total: lists.length, records: 0 });
  // (The version of the lists is known only once the settings list was read, the last of all: each part's opening is written after it.)
  const parts = writer.finish({ counts, missingColumns, pictures: pictures.names, pictureFolder: pictures.folder, schema, name: (part) => backupFileName(siteUrl, at, part) });
  const check = await readBack(parts, counts);
  if (!check.ok) return { state: /** @type {const} */ ('failed'), parts: null, counts: null, words: check.words };
  const lackWords = Object.keys(missingColumns).length
    ? ` This site's lists are an older version: these columns were not there, which is not an error: ${Object.entries(missingColumns).map(([list, columns]) => `${data.sharePointListTitles()[list] ?? list}: ${absent.includes(list) ? 'the whole list' : columns.join(', ')}`).join('; ')}.` : '';
  const unreadWords = unreadable.length ? ` ${unreadable.length} ${unreadable.length === 1 ? 'record' : 'records'} could not be read and ${unreadable.length === 1 ? 'is' : 'are'} not in the file: ${unreadable.slice(0, 5).map((entry) => `${entry.list} ${entry.id}`).join(', ')}${unreadable.length > 5 ? ', ...' : ''}.` : '';
  const pictureWords = pictures.words ? ` ${pictures.words}` : pictures.names.length ? ` It names ${pictures.names.length} ${pictures.names.length === 1 ? 'picture' : 'pictures'} of the library; the pictures themselves are not in the file.` : '';
  return {
    state: /** @type {const} */ ('done'), parts, counts, missingColumns, pictures: pictures.names, schema, orphans: check.orphans, unreadable,
    words: `${check.words}.${lackWords}${unreadWords}${pictureWords}`, largestString: writer.largest, requests,
  };
}

/** How many answer items a backup's counts hold, in words: "1,204 answer items". @param {Record<string, number>} counts */
export const answersWords = (counts) => counted('responses', counts.responses ?? 0);
