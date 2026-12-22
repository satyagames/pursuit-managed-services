/**
 * staffService.js: the staff pages' second door to the data layer (Prompt 70, the owner's choice of 17 Dec 2026: the participant page does not
 * grow). The participant page imports dataService.js whole, so it carries every name that door passes on; a call only the admin page and Setup
 * make is passed on here instead, and nothing the participant page reaches imports this file (scripts/test-data-modules.js walks its imports).
 *
 * Like dataService.js it holds no code: it passes on public calls of the parts of lib/data, over the same core.js, so a page that imports both
 * doors is one data layer (one configure(), one write token, one write guard).
 *
 *    mail.js          section 17, one email through the site's own SharePoint Server SendEmail (docs/MAIL.md); the rules are
 *                     lib/access/mail-send.js's, handed both doors
 *    report-files.js  section 18 (Prompt 75), the report library PMSReportFiles: the results email's files stored, listed and recycled
 */
export {
  sendEmail, sendResultsEmail,
} from './mail.js';
export {
  listReportFiles, recycleReportFile, reportLibraryTitle, storeReportFiles,
} from './report-files.js';
