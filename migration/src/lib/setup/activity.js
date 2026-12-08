// Setup's Activity record (Prompt 50, Phase E), as plain rules: what this page did in this visit, newest first, each entry with its time, what ran,
// its words (the counts) and how it ended in a word (never colour alone); the newest ACTIVITY_LIMIT only; and the same as text for Download as text,
// in a file named for the site and the minute. The record lives in the page's memory only (decision 4): nothing is written to SharePoint and no list
// is made. lib/setup/setup-state.svelte.ts record() adds to it. No DOM (scripts/test-setup-activity.js). Only the Setup page imports it.
import { fileStamp } from './backup.js';

/** How an action ended, in a word. */
export const OUTCOMES = Object.freeze({ ok: 'Done', stopped: 'Stopped', refused: 'Refused', changed: 'Not run: the numbers changed', failed: 'Failed' });
/** How many entries the page keeps (the newest). */
export const ACTIVITY_LIMIT = 200;

/** @typedef {{ at: string, what: string, words: string, state: string, outcome: string }} Entry */

/**
 * The record with one more entry, newest first.
 * @param {Entry[]} entries @param {{ what: string, words: string, state: string, at?: string }} entry
 * @returns {Entry[]}
 */
export function addEntry(entries, { what, words, state, at = new Date().toISOString() }) {
  const outcome = OUTCOMES[/** @type {keyof typeof OUTCOMES} */ (state)] ?? state;
  return [{ at, what, words, state, outcome }, ...entries].slice(0, ACTIVITY_LIMIT);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (/** @type {number} */ value) => String(value).padStart(2, '0');
/** An entry's time of day, this computer's: 09:04:30. @param {string} at */
export const timeOf = (at) => { const when = new Date(at); return `${two(when.getHours())}:${two(when.getMinutes())}:${two(when.getSeconds())}`; };

/**
 * The record as text, for Download as text.
 * @param {Entry[]} entries @param {{ title: string, siteUrl: string | null | undefined, at?: Date }} about
 */
export function activityText(entries, { title, siteUrl, at = new Date() }) {
  const head = [
    `${title}: what this page did in this visit`,
    `Site: ${siteUrl || 'the local server'}`,
    `Written down: ${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${two(at.getHours())}:${two(at.getMinutes())}`,
    'This record was kept in the page only: nothing of it was written to SharePoint.',
    '',
  ];
  const body = entries.length ? entries.flatMap((entry) => [`${timeOf(entry.at)}  ${entry.what}  ${entry.outcome}`, ...(entry.words ? [`          ${entry.words}`] : [])]) : ['Nothing yet.'];
  return `${[...head, ...body].join('\n')}\n`;
}

/** The file's name: pms-setup-activity-<site>-<yyyy-mm-dd-hhmm>.txt. @param {string | null | undefined} siteUrl @param {Date} [at] */
export const activityFileName = (siteUrl, at = new Date()) => `pms-setup-activity-${fileStamp(siteUrl, at)}.txt`;
