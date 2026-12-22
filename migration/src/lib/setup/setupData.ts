// The Setup page's door to the data layer and to the Setup-only modules (the plan and Create, Mark the site as ready, the admins,
// the seed-file import, the sample clients and the self-test). SetupApp.svelte (and the dev-only styleguide) call these and nothing else. Setup is the only page
// that creates lists or columns on SharePoint, and only ever adds (lib/setup/provision.js).
import * as dataService from '../data/dataService.js';
import * as setupService from '../data/setupService.js';
import { reportTitleOf } from '../schema/report-file-rules.js';
import { SAMPLE_PICTURE_DATA } from '../../setup/sample-picture-data.js';
import { seedSampleClients as seedWithPictures } from './sample-seed.js';
import { readListSizes, schemaSpecs, selfTestProbes } from './setup-checks.js';
import { sessionLabel } from '../access/people.js';
import { problem } from '../settings/deploy-problems.js';
import { create, makePlan, markReady, showPlan, siteApi } from './provision.js';
import { addAdmin, adminRows, changeAdminPin, previewAdminRemoval, removeAdmin } from './setup-admins.js';
import { applyPermissions, permissionPlan, readPermissionState, removalPlan, removeSiteGroups, setSiteGroupsSync } from './list-permissions.js';
import { adminsInSeed, importSeed } from './setup-import.js';
import { evidenceLine } from '../data/session.js';
import { installStarters, readStarters, refreshStarters } from './starter-templates.js';
import { accessFindings, readParticipantAccess } from './participant-access.js';
import { addToParticipants, changeIpadAccounts, checkAccount, searchPrincipals } from './participant-access-tools.js';
import { addWaiting, readGroupsPlan } from './site-groups-sync.js';
import { superAdmins } from '../access/grants.js';
import { resolveAccess } from '../access/resolve.js';

type SetupListCheck = { list: string; status: string };
export type SetupImportResult = { list: string; id: string; status: string };
/** One list of the schema check: `problems` names every column to fix, with its internal name and type. */
export type SchemaList = {
  list: string;
  ready: boolean;
  problems: { column: string | null; type: string | null; problem: string; added: boolean }[];
};
export type SelfTestStep = { name: string; pass: boolean; detail: string; requests: number; ms: number };

export const checkSharePointLists = dataService.checkSharePointLists as unknown as () => Promise<SetupListCheck[]>;
/** The schema check's report, with what Setup expects of every column (from pms-schema-meta.js, Phase 10c-2b): every type checked strictly. */
const schemaCheck = dataService.checkSharePointSchema as unknown as (options?: { batch?: boolean; specs?: typeof schemaSpecs }) => Promise<SchemaList[]>;
export async function checkSharePointSchema(): Promise<{ checks: SchemaList[] }> {
  return { checks: [...await schemaCheck({ specs: schemaSpecs })] };
}

/** The import of a seed file (lib/setup/setup-import.js, Setup's alone since Phase 10c-3): what is missing is created; a file's admins are left out. */
export const importSharePointSeed = (seed: unknown, onProgress: (result: SetupImportResult) => void) =>
  importSeed(dataService, seed, onProgress) as Promise<SetupImportResult[]>;
export { adminsInSeed };

/** A sample picture's bytes, from the data: address this page carries it as. */
function samplePicture(name: string, type: string): Blob {
  const address = SAMPLE_PICTURE_DATA[name];
  if (!address) throw new Error(`This page does not carry the sample picture ${name}.`);
  const text = atob(address.slice(address.indexOf(',') + 1));
  return new Blob([Uint8Array.from(text, (character) => character.charCodeAt(0))], { type });
}

/**
 * Creates the sample clients (Kroger, Domino's) and their activities where they are missing, and first puts each new client's pictures in
 * the picture library (lib/setup/sample-seed.js, Phase 10f). Never overwrites. `siteUrl` is this copy's site (on SharePoint).
 */
export const seedSampleClients = (siteUrl: string | null, onProgress: (result: SetupImportResult) => void) =>
  seedWithPictures(dataService, { file: samplePicture, siteUrl, onProgress }) as Promise<SetupImportResult[]>;

/** The self-test, with the three read-only probes of this tenant that only the Setup page asks (lib/setup/setup-checks.js, Phase 9b and Phase 10h). */
export const runParticipantSelfTest = (onStep: (step: SelfTestStep) => void) => (dataService.runParticipantSelfTest as unknown as (
  onStep: (step: SelfTestStep) => void, extraSteps: { name: string; run: () => Promise<string> }[],
) => Promise<SelfTestStep[]>)(onStep, selfTestProbes(dataService.probeSharePointRead as never, listTitles()));

/**
 * The sign-in refusals this page has seen (Prompt 19: the data layer's evidence, at most 20, in memory only), one line each, for the self-test's
 * output: the SPRequestGuid in each is what a site owner gives IT or Microsoft. Nothing is asked of the site.
 */
export const sessionRefusals = (): string[] => dataService.sessionEvidence().map(evidenceLine as (entry: unknown) => string);

/** The settings item, as Setup holds it: the limit of live sessions is on it (Prompt 72); which sessions are live is on the sessions' own rows. */
export type LiveSettings = { maxLiveSessions?: number | null };
/**
 * The version of this site's lists (Phase 10c-2b), read from the AppSettings item as every page reads it: Setup never stops on it, it says
 * it. `problem` is null when the lists are this build's version, else the problem in six parts (lib/settings/deploy-problems.js); `settings` is the
 * item (the same one request, nothing more is asked).
 */
export async function readSiteSettings(): Promise<{ problem: ReturnType<typeof problem> | null; settings: LiveSettings | null }> {
  try {
    const settings = await (dataService.getAppSettings as unknown as () => Promise<LiveSettings | null>)();
    return { problem: null, settings };
  } catch (cause) {
    const found = cause as { code?: string; version?: number | null; wanted?: number };
    if (!found.code?.startsWith('PMS-LST-')) throw cause;
    return { problem: problem({ id: found.code, version: found.version, wanted: found.wanted, list: listTitles().appsettings } as never), settings: null };
  }
}

/** (Prompt 50) Each list's item count and whether the picture library is there (Prompt 75: and the report library, with its file count): one small read of each, side by side, only when asked. SharePoint only. */
export const readSizes = () => readListSizes(dataService.probeSharePointRead as never, titlesWithReports()) as Promise<{
  lists: { key: string; title: string; count: number | null; message?: string }[];
  library: { title: string; present: boolean; words: string } | null;
  /** (Prompt 75) The report library: there or not, and how many files. */
  reports: { title: string; present: boolean; count: number | null; words: string } | null;
}>;

/** (Prompt 50, Phase B) Whether the signed-in account owns the site (a site collection administrator or in the owners group); null on the local server. */
export async function readOwner(): Promise<boolean | null> {
  const person = await (dataService.readSignedInPerson as unknown as () => Promise<{ owner: boolean } | null>)();
  return person ? person.owner === true : null;
}

/** The title of every list, by key, and of the picture library (`logoLibrary`) under some settings. Nothing is asked of the site. */
export const listTitles = dataService.sharePointListTitles as unknown as (settings?: Record<string, unknown>) => Record<string, string>;

/** (Prompt 75) The titles and the report library's (`reportLibrary`): what the plan and the permissions are handed, so that both make and guard it. */
export const titlesWithReports = () => { const titles = listTitles(); return { ...titles, reportLibrary: reportTitleOf(titles.users) }; };

/** One GET of the site's REST API (the address after `/_api`), never throwing: what "Where the lists are" is read with. SharePoint only. */
export const readResource = (resource: string) => (dataService.probeSharePointRead as unknown as (
  list: null, resource: string,
) => Promise<{ ok: true; data: unknown } | { ok: false; status?: number; message: string }>)(null, resource);

/** Setup's plan for this copy's lists (Phase 10c-3, lib/setup/provision.js): what is missing and what is wrong, from the site as it is. Reads only. */
export type SitePlan = ReturnType<typeof makePlan>;
export type SiteRead = Awaited<ReturnType<typeof showPlan>>['site'];
export const planSite = (options: { versioning?: boolean } = {}) => showPlan(siteApi(dataService as never), titlesWithReports(), options);
/** The plan again from the same reads, with other options (the version-history choice): no request. */
export const replan = (site: SiteRead, options: { versioning?: boolean } = {}) => makePlan(site, titlesWithReports(), options);
/** Create (Phase 10c-3): carries out exactly `plan` on the site, and only adds. Never throws: the result says what was made and why it stopped. */
export type CreateResult = Awaited<ReturnType<typeof create>>;
export const createFromPlan = (plan: SitePlan, onProgress: (line: string) => void, onLists: (done: number, total: number) => void = () => {}) =>
  create(siteApi(dataService as never, setupService as never), plan, { onProgress, onLists });
/** Mark the site as ready (Phase 10c-3): Setup's strict check and the picture library first; the version of the lists is written only when both are clean. */
export type ReadyResult = Awaited<ReturnType<typeof markReady>>;
export const markSiteReady = () => markReady(siteApi(dataService as never), listTitles(), { check: async () => (await checkSharePointSchema()).checks });
/** The PMS groups and the lists' permissions (Prompt 27, lib/setup/list-permissions.js): a plan from reads alone, Apply, and later the removal. Neither ever throws for a refusal. */
export type PermissionPlan = ReturnType<typeof permissionPlan>;
export const readSitePermissions = async (folder: string) => permissionPlan(await readPermissionState(siteApi(dataService as never).read, titlesWithReports(), folder) as never, titlesWithReports());
export const applySitePermissions = (plan: PermissionPlan, folder: string, onProgress: (line: string) => void) => applyPermissions(siteApi(dataService as never), plan as never, { titles: titlesWithReports(), folder, onProgress });
export const siteGroupsRemoval = (plan: PermissionPlan) => removalPlan(plan.state as never, listTitles());
export const setSiteGroupsSyncNow = (on: boolean) => setSiteGroupsSync(siteApi(dataService as never), listTitles(), on);
export const removeSiteGroupsNow = (plan: PermissionPlan, onProgress: (line: string) => void) => removeSiteGroups(siteApi(dataService as never), plan.state as never, listTitles(), { onProgress });
/** Add an admin (Phase 10c-3,lib/setup/setup-admins.js): a name and the hash of a PIN in PMSAdminUsers, as the admin page compares it. Resolves to { name }. */
export const addAnAdmin = (input: { name: string; pin: string; again: string }) => addAdmin(dataService as never, input);
/** The admins' names, and nothing else of them. */
/** (Prompt 50, Phase D) Manage → PIN list: each admin's id and name (the one read the page makes for the names), Change PIN and Remove. */
export const listAdminRows = () => adminRows(dataService) as Promise<{ id: string; name: string }[]>;
export const changePin = (input: { id: string; pin: string; again: string }) => changeAdminPin(dataService, input) as Promise<{ name: string }>;
export const previewRemoval = (id: string) => previewAdminRemoval(dataService, id);
export const removeAnAdmin = (preview: Awaited<ReturnType<typeof previewAdminRemoval>>) => removeAdmin(dataService, preview);

/** (Prompt 54) Starter templates: Check (one read, nothing written) and Install (adds the looks that are missing; never writes to one that is there). */
export type StartersFound = Awaited<ReturnType<typeof readStarters>>;
export const checkStarterTemplates = () => readStarters(dataService);
export const installStarterTemplates = (found: StartersFound | null, onProgress: (step: { done: number; total: number }) => void) => installStarters(dataService, { found, onProgress });
/** (Prompt 62) Refresh starter looks: rewrites each starter look nobody edited to the current look; keeps and names the edited ones; adds the missing. */
export const refreshStarterTemplates = (onProgress: (step: { done: number; total: number }) => void) => refreshStarters(dataService, { onProgress });

/**
 * (Prompt 74) Who can open the participant page (lib/setup/participant-access.js): everything its card shows, by reads alone, and the tools a site
 * owner has there (participant-access-tools.js). The people and their roles are the access lists read whole, as People and access reads them.
 */
export type Principal = { login: string; name: string; email?: string; group?: boolean };
type AccessSnapshot = Awaited<ReturnType<typeof readParticipantAccess>>;
export type WhoCanOpen = { snapshot: AccessSnapshot; findings: ReturnType<typeof accessFindings> };
export async function readWhoCanOpen(folder: string): Promise<WhoCanOpen> {
  const people = async () => {
    const [users, assignments] = await Promise.all([dataService.listAccessRecords('users') as Promise<any[]>, dataService.listAccessRecords('roleassignments') as Promise<any[]>]);
    return { users, assignments };
  };
  const snapshot = await readParticipantAccess(siteApi(dataService as never).read, titlesWithReports(), folder, { people });
  return { snapshot, findings: accessFindings(snapshot as never, titlesWithReports()) };
}
const accessDoors = async () => ({ api: siteApi(dataService as never), dataService, access: await resolveAccess(dataService as never) });
/** The site's people search, asked for groups too. Null when the site will not answer it: the card then takes the name as typed. */
export const findPrincipals = (text: string) => searchPrincipals(dataService.sendToSharePoint as never, text).catch(() => null) as Promise<(Principal & { key: string })[] | null>;
export const changeIpads = async (snapshot: AccessSnapshot, change: { add?: Principal; remove?: string }) =>
  changeIpadAccounts(await accessDoors() as never, snapshot as never, titlesWithReports(), { ...change, supers: superAdmins(snapshot.users, snapshot.assignments) } as never);
export const addPrincipalToParticipants = async (snapshot: AccessSnapshot, principal: Principal, typed: string) =>
  addToParticipants(await accessDoors() as never, snapshot as never, principal, { typed });
/**
 * (Prompt 77) The people whose roles ask for a site group they are not in (lib/setup/site-groups-sync.js): who they are and what Add would do, by reads
 * alone; and Add, a site owner's, behind the typed words. Only the three managed groups, and only ever an add.
 */
type Progress = { signal?: AbortSignal; onProgress?: (step: { done: number; total: number }) => void };
export type SiteGroupsPlan = Awaited<ReturnType<typeof readGroupsPlan>>;
export type SiteGroupsResult = Awaited<ReturnType<typeof addWaiting>>;
export const readWaitingPlan = (options: Progress & { search?: boolean } = {}) => readGroupsPlan({ api: siteApi(dataService as never), dataService }, listTitles(), options);
export const addWaitingPeople = async (plan: SiteGroupsPlan, options: Progress & { typed: string; onRow: (row: SiteGroupsResult['rows'][number]) => void }) =>
  addWaiting(await accessDoors() as never, listTitles(), plan, options);
export const checkPrincipal = (snapshot: AccessSnapshot, principal: Principal) => checkAccount(siteApi(dataService as never).read, snapshot as never, principal, titlesWithReports());
