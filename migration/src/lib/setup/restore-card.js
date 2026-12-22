// The words of Setup's Restore a backup card (Prompt 73, Phase 4), as plain rules the card draws and scripts/test-setup-restore-card.js holds:
// the card's name and what it says of itself, why it cannot run yet and which card to open, the question it asks once before it writes, what a
// row of the plan says of the records it leaves out, and what to do by hand afterwards. No DOM; only the Setup page imports it.
import { counted } from './backup.js';
import { AFTER_RESTORE, GROUPS_STEP } from './restore-plan.js';

export const RESTORE_TITLE = 'Restore a backup';
export const RESTORE_LEAD = 'Puts what a backup file holds on this site where it is missing: the clients, activities, sessions and brand templates, the people and their roles, the guests, the answers and the logs. It never changes or removes a record that is here, never makes a session live, and can be pressed again at any point: it carries on. A new site does not need it.';
export const FILE_LABEL = 'Backup file, or all the parts of one backup';
export const NO_FILE = 'No file selected';
/** A version 1 file (a seed file, or a backup made before the full backup): imported as it always was. */
export const V1_NOTE = 'This is a version 1 file: it holds the content only (no guests, no answers, no people), and it is imported as before, with Import Missing Records.';

/**
 * Why Restore cannot run on this site yet, and which card to open; '' when the lists are ready. `checked`: Check Lists has run in this visit
 * (the card runs it itself when it has not); `status`: what the check said.
 * @param {{ ready: boolean, checked: boolean, status?: string, version?: { state: string, words: string } | null }} lists
 */
export function notReadyWords({ ready, checked, status = '', version = null }) {
  if (ready) return '';
  if (!checked) return 'The lists of this site are checked first (Check Lists): press the button again.';
  const why = version && version.state !== 'ok' ? version.words : status || 'List configuration needs attention.';
  return `Nothing can be restored yet: ${why.replace(/\.$/, '')}. Open Lists: on a new site press Show the plan, then Create; on a site of an older version press Apply; then Mark the site as ready. Then come back here: the file is still chosen.`;
}

/** The one question before Restore writes. @param {{ totals: { create: number, here: number, skipped: number } }} plan @param {{ takenAt: string, site: string | null }} meta */
export function restoreQuestion(plan, meta) {
  const n = (/** @type {number} */ count) => count.toLocaleString('en-US');
  return {
    title: `Restore ${n(plan.totals.create)} ${plan.totals.create === 1 ? 'record' : 'records'} on this site?`,
    lead: `From the backup of ${meta.takenAt.slice(0, 16).replace('T', ' ')} UTC taken at ${meta.site ?? 'the local server'}. It creates the records that are not here; the ${n(plan.totals.here)} that are here are not touched, and nothing is removed. No session is made live. You can press Stop, and Restore again later: it carries on.`,
    confirm: 'Restore',
  };
}

/** What a row of the plan leaves out, in words; '' when nothing. @param {{ list: string, skipped: { reason: string, count: number, words: string, columns?: string[] }[] }} row */
export function skippedWords(row) {
  return row.skipped.map((each) => `${row.list === 'appsettings' ? `${each.count}` : counted(row.list, each.count)}: ${each.words}${each.columns?.length ? ` (${each.columns.join(', ')})` : ''}`).join('; ');
}

/** The pictures the file names that this site's library lacks, in words: the first 12 by name, then how many more. @param {{ named: number, missing: string[], unread: boolean }} pictures */
export function pictureWords(pictures) {
  if (pictures.unread) return `The file names ${pictures.named.toLocaleString('en-US')} ${pictures.named === 1 ? 'picture' : 'pictures'}, and this site's picture library could not be read: copy the old library's files into it.`;
  if (!pictures.named) return 'The file names no picture.';
  if (!pictures.missing.length) return `All ${pictures.named.toLocaleString('en-US')} pictures the file names are in this site's picture library.`;
  const shown = pictures.missing.slice(0, 12);
  return `${pictures.missing.length.toLocaleString('en-US')} of the ${pictures.named.toLocaleString('en-US')} pictures the file names are not in this site's picture library; copy them from the old site's library (the same file names): ${shown.join(', ')}${pictures.missing.length > shown.length ? `, and ${(pictures.missing.length - shown.length).toLocaleString('en-US')} more` : ''}.`;
}

/** The columns the old site lacked when the backup was taken (decision D6), in words; '' when none. @param {Record<string, string[]>} missing @param {Record<string, string>} titles */
export function missingColumnWords(missing, titles) {
  const lists = Object.entries(missing).filter(([, columns]) => columns.length);
  if (!lists.length) return '';
  return `The old site's lists were of an older version, so the file holds nothing for: ${lists.map(([list, columns]) => `${titles[list] ?? list} (${columns.join(', ')})`).join('; ')}. Those columns stay empty here.`;
}

/** (Prompt 77) What Compare says of a list that is the same. @param {{ pictures?: number, leftOut: number, words: string }} row */
export const comparedWords = (row) => `Same${row.pictures ? ' (picture addresses are this site\'s)' : ''}${row.leftOut ? `. ${row.words}` : ''}`;

export { GROUPS_STEP };
/** What to do by hand after a restore (the card's checklist, and the Overview's until it is put away). */
export const NEXT_STEPS = AFTER_RESTORE;
