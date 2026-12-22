// The report library's files (Prompt 75): what may be stored in PMSReportFiles, the library the results email links to. One rule, read by the data
// layer before it sends an upload (lib/data/report-files.js), by the write guard at the request (lib/access/guard.js) and by the local server
// (server/api.js): a name `r-<10 hex>-<10 hex>.<pdf|pptx|csv>` (made from the file's bytes, lib/exports/report-store.js: it cannot be guessed, and
// the same file is stored once), of the type its extension says, at most 25 MB. Plain JS, no DOM.
import { LISTS, REPORT_LIBRARY } from './pms-schema.js';

export { REPORT_LIBRARY };
/**
 * The report library's title for a copy whose PMSUsers list has `usersTitle`: PMSReportFiles under the same prefix ("Test PMSUsers" gives
 * "Test PMSReportFiles"), or with none when the users list was named otherwise. The data layer and Setup both name it so.
 * @param {string} usersTitle
 */
export const reportTitleOf = (usersTitle) => {
  const title = String(usersTitle ?? '');
  return `${title.endsWith(LISTS.users.title) ? title.slice(0, -LISTS.users.title.length) : ''}${REPORT_LIBRARY}`;
};

/** The only names a report file is stored under. */
export const REPORT_FILE_NAME = /^r-[0-9a-f]{10}-[0-9a-f]{10}\.(pdf|pptx|csv)$/;
/** Each extension's type (a CSV's charset may follow it). */
export const REPORT_TYPES = Object.freeze({
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
});
/** The largest file stored: 25 MB. */
export const REPORT_FILE_MAX = 25 * 1024 * 1024;
/** Setup's tidy-up deletes report files older than this many days. */
export const REPORT_KEEP_DAYS = 30;

/**
 * What is wrong with a file and its name, in words; '' when it may be stored.
 * @param {{ type?: string, size?: number } | null | undefined} file @param {string} name
 */
export function reportFileProblem(file, name) {
  const found = REPORT_FILE_NAME.exec(String(name ?? ''));
  if (!found) return 'That is not a report file name this page makes.';
  const type = String(file?.type ?? '').split(';')[0].trim().toLowerCase();
  if (type !== REPORT_TYPES[found[1]]) return 'Only a PDF, a PowerPoint or a CSV of the type its name says is stored.';
  if (!(Number(file?.size) > 0)) return 'The file is empty.';
  if (Number(file.size) > REPORT_FILE_MAX) return 'That file is over 25 MB, too big to store.';
  return '';
}
