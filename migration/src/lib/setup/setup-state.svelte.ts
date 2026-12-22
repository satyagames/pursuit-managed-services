// What Setup's cards share (Prompt 50, Phase A: SetupApp.svelte was split into one component per area): one action at a time (`busy`), the version of
// the lists and the settings item's live session (read once as the page opens), Check Lists and Mark the site as ready (whose clean check switches on
// seeding and the import), the admins' names, the self-test's outcome, and what the Overview read when asked. The actions that more than one card starts
// are here, unchanged from the page before the split; each card keeps its own. Phase B adds what the Manage tools share: whether the person owns the
// site (decision 2: read with the access lists as the page opens, or with the first Manage read), whether a backup was downloaded in this visit
// (decision 3), and the Activity record of what this page did (decision 4). In memory only: a reload starts again. Only the Setup page imports it.

import { addEntry, type Entry } from './activity.js';
import {
  checkSharePointSchema, listAdminRows, markSiteReady, readOwner, readSiteSettings, readSizes, readWaitingPlan, type LiveSettings, type ReadyResult,
  type SchemaList,
} from './setupData.js';
import { manageGate } from './destructive.js';
import { checkCounts } from './overview.js';
import { readLive, type LiveRow } from './live-sessions.js';
import * as dataService from '../data/dataService.js';
import { readNotes } from './backup-note.js';

type Version = { state: 'reading' | 'ok' | 'problem' | 'error'; words: string };
type Sizes = Awaited<ReturnType<typeof readSizes>>;

export const page = $state({
  busy: false,
  version: { state: 'reading', words: '' } as Version,
  settings: null as LiveSettings | null,
  /** Every session marked live, as the Live sessions card reads them (Prompt 72): null until Overview's Refresh or the card reads them. */
  live: null as LiveRow[] | null,
  checks: [] as SchemaList[],
  checked: false,
  ready: false,
  status: 'Not checked',
  readied: null as ReadyResult | null,
  admins: null as string[] | null,
  adminRows: null as { id: string; name: string }[] | null,
  adminStatus: '',
  selfTest: null as 'passed' | 'failed' | null,
  sizes: null as Sizes | null,
  overviewStatus: '',
  /** Whether the signed-in person owns the site: null until known. */
  owner: null as boolean | null,
  /** When a backup was downloaded in this visit (Backup), or null. */
  backupAt: null as string | null,
  /** The health check "Sessions without their own activities", once Sessions' own activities has checked (Prompt 52, Phase 3), or null. */
  ownActivities: null as { ok: boolean; count: number; names: string[]; words: string; todo: string } | null,
  /** The starter templates as Check or Install last found them (Prompt 54, lib/setup/starter-templates.js), or null. */
  templates: null as { state: string; present: number; custom: number } | null,
  /** Access management's state once read (Prompt 65, lib/setup/access-grid.js accessGridState), or null. */
  accessGrid: null as 'ready' | 'ignored' | 'missing' | null,
  /** Who can open the participant page, once read (Prompt 74, lib/setup/participant-access.js accessState): the rail's word, or null. */
  participantAccess: null as 'ready' | 'attention' | null,
  /** (Prompt 77) How many people's roles ask for a site group they are not in, as last read (the Site groups card, or a restore): null until then. */
  waiting: null as number | null,
  /** Email sending's state once read (Prompt 69, lib/access/mail-send.js emailSendingState's area): the rail's word, or null. */
  mail: null as 'ready' | 'attention' | 'optional' | null,
  /** What this page did in this visit, newest first (lib/setup/activity.js). */
  /** (Prompt 73, Phase 6) The notes of the last backup and the last restore, as the settings list holds them: null until read. */
  notes: null as Awaited<ReturnType<typeof readNotes>> | null,
  /** (Prompt 73) When a restore finished in this visit: the Overview then lists what to do by hand. Null until then. */
  restoredAt: null as string | null,
  activity: [] as Entry[],
});

/** Adds an entry to the Activity record (in this page only: nothing is written to the site; decision 4). */
export function record(what: string, words: string, state: string) {
  page.activity = addEntry(page.activity, { what, words, state });
}

/**
 * Whether the Manage tools may run, asked of the site first when not known yet (one request: lib/data's readSignedInPerson, a $batch of the signed-in
 * account and the owners group). False, with the gate's words shown, for anyone who does not own the site.
 */
export async function ensureOwner(local: boolean) {
  if (!manageGate({ local, owner: page.owner }).known) page.owner = await readOwner();
  return manageGate({ local, owner: page.owner }).allowed;
}

/** The event that asks a card (setup/SetupCard.svelte) to come into view and take focus on its heading. */
export const GO_EVENT = 'pms-setup-go';
/** Brings the card whose heading has id `target` into view, its heading focused: the rail's items and the next steps. */
export const goTo = (target: string) => { window.dispatchEvent(new CustomEvent(GO_EVENT, { detail: target })); };

export const message = (cause: unknown) => (cause instanceof Error ? cause.message : 'Unknown error.');

/** The check's counts for the Overview and the rail, once it has run. */
export const checkFacts = () => (page.checked ? checkCounts(page.checks) : null);

/** The admins' names, and (Prompt 50, Phase D) their ids for Manage → PIN list: one read. */
export async function loadAdmins() {
  try {
    page.adminRows = await listAdminRows();
    page.admins = page.adminRows.map((row) => row.name);
  } catch (cause) { page.admins = null; page.adminRows = null; page.adminStatus = message(cause); }
}

/** (Prompt 73, Phase 6) The notes of the last backup and restore: one read, on SharePoint; on the local server there are none. Never throws. */
export async function readBackupNotes() {
  try {
    page.notes = await readNotes(dataService);
  } catch (cause) {
    page.notes = { backup: null, restore: null, words: `The note of the last backup could not be read: ${message(cause)}` };
  }
}

/** (Prompt 77) How many people wait for a site group, counted without the directory: ten reads, on SharePoint. Null when it cannot be read. Never throws. */
export async function readWaiting() {
  const found = dataService.isSharePointMode() ? await readWaitingPlan({ search: false }).catch(() => null) : null;
  page.waiting = found?.ready ? found.waiting : null;
}

/** Reads the version again (and the live session with it): as the page opens, once Mark the site as ready has run, and on Refresh. */
export async function readVersion() {
  try {
    const found = await readSiteSettings();
    page.settings = found.settings;
    page.version = found.problem
      ? { state: 'problem', words: `${found.problem.title}. ${found.problem.what} ${found.problem.next} (${found.problem.technical})` }
      : { state: 'ok', words: 'The lists are the version this app needs.' };
    // On lists of this version the admins can be listed (one read).
    if (!found.problem) await loadAdmins();
    // ... and the notes of the last backup and restore (one read: Prompt 73).
    if (!found.problem) await readBackupNotes();
  } catch (cause) {
    page.version = { state: 'error', words: `The version of the lists could not be read: ${message(cause)}` };
  }
}

function takeReport(checks: SchemaList[]) {
  page.checks = checks;
  page.checked = true;
  page.ready = checks.length > 0 && checks.every((check) => check.ready);
  page.status = page.ready ? 'All list schemas ready. Write permissions have not been tested.' : 'List configuration needs attention.';
}

/** Check Lists: every list and column, read-only. */
export async function checkLists() {
  page.busy = true;
  page.ready = false;
  page.checks = [];
  page.status = 'Checking list columns...';
  try {
    takeReport((await checkSharePointSchema()).checks);
  } catch (cause) {
    page.status = cause instanceof Error ? cause.message : 'Could not check SharePoint lists.';
  } finally {
    page.busy = false;
  }
}

/** Runs the strict check and, only when it and the picture library are clean, writes the version of the lists. Shows what the check found. */
export async function markReadyNow() {
  page.readied = null;
  page.status = 'Checking list columns...';
  try {
    page.readied = await markSiteReady();
    takeReport(page.readied.report);
    record('Mark the site as ready', page.readied.words, page.readied.ready ? 'ok' : 'stopped');
    await readVersion();
  } catch (cause) {
    page.status = `Could not mark the site as ready: ${message(cause)}`;
    record('Mark the site as ready', page.status, 'failed');
  }
}

/** Overview's Read sizes: each list's item count and the picture library (SharePoint only; never on load). */
export async function readTheSizes() {
  page.sizes = await readSizes();
}

/**
 * Overview's Refresh: the version (one read), the admins (one), the sessions marked live (two at most: Prompt 72), and the sizes again if they were
 * read. Reads only.
 */
export async function refreshOverview(local: boolean) {
  if (page.busy) return;
  page.busy = true;
  page.overviewStatus = 'Reading...';
  try {
    if (local) {
      // (The local server's lists have no version to read.)
      page.settings = (await readSiteSettings()).settings;
      await loadAdmins();
    } else {
      await readVersion();
    }
    page.live = (await readLive()).rows;
    if (local) await readBackupNotes();
    // (Prompt 77) While the restore's to-dos are up, how many people wait for their site groups.
    if (!local && page.notes?.restore && !page.notes.restore.done) await readWaiting();
    if (page.sizes && !local) await readTheSizes();
    page.overviewStatus = 'Read again just now. Nothing on the site was changed.';
  } catch (cause) {
    page.overviewStatus = `Could not read the Overview again: ${message(cause)}`;
  } finally {
    page.busy = false;
  }
}
