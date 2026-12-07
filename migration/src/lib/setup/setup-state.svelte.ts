// What Setup's cards share (Prompt 50, Phase A: SetupApp.svelte was split into one component per area): one action at a time (`busy`), the version of
// the lists and the settings item's live session (read once as the page opens), Check Lists and Mark the site as ready (whose clean check switches on
// seeding and the import), the admins' names, the self-test's outcome, and what the Overview read when asked. The actions that more than one card starts
// are here, unchanged from the page before the split; each card keeps its own. In memory only: a reload starts again. Only the Setup page imports it.

import {
  checkSharePointSchema, listAdminNames, markSiteReady, readLiveNames, readSiteSettings, readSizes, type LiveSettings, type ReadyResult, type SchemaList,
} from './setupData.js';
import { checkCounts } from './overview.js';

type Version = { state: 'reading' | 'ok' | 'problem' | 'error'; words: string };
type Sizes = Awaited<ReturnType<typeof readSizes>>;

export const page = $state({
  busy: false,
  version: { state: 'reading', words: '' } as Version,
  settings: null as LiveSettings | null,
  liveNames: null as { client: string; session: string } | null,
  checks: [] as SchemaList[],
  checked: false,
  ready: false,
  status: 'Not checked',
  readied: null as ReadyResult | null,
  admins: null as string[] | null,
  adminStatus: '',
  selfTest: null as 'passed' | 'failed' | null,
  sizes: null as Sizes | null,
  overviewStatus: '',
});

/** The event that asks a card (setup/SetupCard.svelte) to come into view and take focus on its heading. */
export const GO_EVENT = 'pms-setup-go';
/** Brings the card whose heading has id `target` into view, its heading focused: the rail's items and the next steps. */
export const goTo = (target: string) => { window.dispatchEvent(new CustomEvent(GO_EVENT, { detail: target })); };

export const message = (cause: unknown) => (cause instanceof Error ? cause.message : 'Unknown error.');

/** The check's counts for the Overview and the rail, once it has run. */
export const checkFacts = () => (page.checked ? checkCounts(page.checks) : null);

/** The admins' names (one read). */
export async function loadAdmins() {
  try { page.admins = await listAdminNames(); } catch (cause) { page.admins = null; page.adminStatus = message(cause); }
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
    await readVersion();
  } catch (cause) {
    page.status = `Could not mark the site as ready: ${message(cause)}`;
  }
}

/** Overview's Read sizes: each list's item count and the picture library (SharePoint only; never on load). */
export async function readTheSizes() {
  page.sizes = await readSizes();
}

/**
 * Overview's Refresh: the version and the live session (one read), the admins (one), the live session's names (one), and the sizes again if they were
 * read. Reads only.
 */
export async function refreshOverview(local: boolean) {
  if (page.busy) return;
  page.busy = true;
  page.overviewStatus = 'Reading...';
  try {
    if (local) {
      // (The local server's lists have no version to read; its settings item names the live session as the site's does.)
      page.settings = (await readSiteSettings()).settings;
      await loadAdmins();
    } else {
      await readVersion();
    }
    page.liveNames = page.settings ? await readLiveNames(page.settings) : null;
    if (page.sizes && !local) await readTheSizes();
    page.overviewStatus = 'Read again just now. Nothing on the site was changed.';
  } catch (cause) {
    page.overviewStatus = `Could not read the Overview again: ${message(cause)}`;
  } finally {
    page.busy = false;
  }
}
