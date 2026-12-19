/**
 * setupService.js: Setup's own door to the data layer (Prompt 73), beside dataService.js and the staff door (staffService.js). A call only the
 * Setup page makes is passed on here, so that neither the participant page (which carries every name dataService.js passes on) nor the admin
 * page (which is handed the staff door whole) carries it. Nothing those two pages reach imports this file (scripts/test-data-modules.js and
 * scripts/test-boundaries.js walk their imports).
 *
 * Like the other doors it holds no code: it passes on public calls of a part of lib/data, over the same core.js, so a page that imports several
 * doors is one data layer (one configure(), one write token, one write guard).
 *
 *    bulk.js          section 18, Setup's whole-list reads and creates in bulk for Backup and Restore, and its patient request (60 s, for
 *                     Create a list and Add a column); the rules are lib/setup/backup-tools.js's, setup-restore.js's and provision-site.js's
 */
export {
  readListPages, readItemIds, createItemsBatch, sendPatiently,
} from './bulk.js';
