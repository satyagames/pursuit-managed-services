// Setup's Backup (Prompt 50, Phase D), as plain rules: which lists a backup holds (the ones Moving content imports, in its order, always; the iPads and
// their answers when "Include answers" is on; never the admins, whose PIN hashes the import leaves out too), the file's name, its text, and reading it
// back before it is called ready. The file is the seed file `npm run export:sharepoint` makes, { version: 1, data }, so Moving content imports it
// (lib/setup/setup-import.js; scripts/test-setup-backup.js holds the round trip). It reads nothing. No DOM. Only the Setup page imports it.
import { slugify } from '../data/dataService.js';

/** The lists a backup holds: the content Moving content imports, in its order, and the answers, when asked. */
export const BACKUP_LISTS = Object.freeze({
  content: Object.freeze(['clients', 'sections', 'questions', 'options', 'sessions', 'brandtemplates']),
  answers: Object.freeze(['tracks', 'responses']),
});

/** What each list's records are called, one and many. */
const WHAT = Object.freeze({
  clients: ['client', 'clients'], sections: ['activity', 'activities'], questions: ['question', 'questions'], options: ['answer option', 'answer options'],
  sessions: ['session', 'sessions'], brandtemplates: ['template', 'templates'], tracks: ['iPad', 'iPads'], responses: ['answer item', 'answer items'],
});
const counted = (/** @type {string} */ list, /** @type {number} */ count) => `${count} ${WHAT[/** @type {keyof typeof WHAT} */ (list)]?.[count === 1 ? 0 : 1] ?? list}`;

/** The counts in words, in the file's order: "2 clients, 6 activities, ...". @param {Record<string, number>} counts */
const countWords = (counts) => Object.entries(counts).map(([list, count]) => counted(list, count)).join(', ');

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

/** The backup's file name: pms-backup-<site>-<yyyy-mm-dd-hhmm>.json. @param {string | null | undefined} siteUrl @param {Date} [at] */
export const backupFileName = (siteUrl, at = new Date()) => `pms-backup-${fileStamp(siteUrl, at)}.json`;

/** The file's text. @param {{ version: 1, data: Record<string, unknown[]> }} backup */
export const backupText = (backup) => `${JSON.stringify(backup, null, 2)}\n`;

/**
 * Reads a file's text back: it must parse, be a seed file, and hold as many records of each list as were read. Resolves to { ok, words }: the counts
 * in words when it is right, or what is wrong.
 * @param {string} text @param {Record<string, number>} counts
 */
export function readBack(text, counts) {
  let file;
  try { file = JSON.parse(text); } catch { return { ok: false, words: 'The file could not be read back: it is not whole.' }; }
  if (file?.version !== 1 || !file.data || typeof file.data !== 'object') return { ok: false, words: 'The file could not be read back: it is not a seed file.' };
  for (const [list, count] of Object.entries(counts)) {
    const held = Array.isArray(file.data[list]) ? file.data[list].length : 0;
    if (held !== count) return { ok: false, words: `The file could not be read back: it holds ${counted(list, held)}, and ${count} were read.` };
  }
  return { ok: true, words: countWords(counts) };
}
