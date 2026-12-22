// Setup's Overview and its rail (Prompt 50, Phase A), as plain rules: the areas the rail names and the card each points at; each area's state in a
// word (Ready, Needs attention, Optional, Not checked: the dot beside it is never the only sign); how full a list is (SharePoint shows at most 5,000
// items in a list view); the one or two next steps, in order; whether the page opens on Overview or on Set up; and the live session in words. It reads
// nothing: SetupApp.svelte hands it what the page already knows. No DOM (scripts/test-setup-overview.js). Only the Setup page imports it.

// (A list is "Getting full" and "Near the limit" at the counts the self-test's size probe warns at.)
import { SIZE_WARNINGS } from './setup-checks.js';

/** The words of the four states. */
export const STATUS_WORDS = Object.freeze({ ready: 'Ready', attention: 'Needs attention', optional: 'Optional', unchecked: 'Not checked' });

/**
 * The areas of the page, in the rail's order: `target` is the id of the card's heading (kept from the page before the rail, which tests name).
 * The Manage group (Phase B on) holds the tools that find and remove data, for a site owner (lib/setup/destructive.js manageGate); first of them, the
 * access grid (Prompt 65), the site owner's too.
 */
export const AREAS = Object.freeze([
  { id: 'overview', title: 'Overview', group: 'overview', target: 'overview-heading' },
  { id: 'copy', title: 'This copy', group: 'setup', target: 'copy-heading' },
  { id: 'lists', title: 'Lists', group: 'setup', target: 'lists-heading' },
  { id: 'participants', title: 'Who can open the participant page', group: 'setup', target: 'participant-access-heading' },
  { id: 'admins', title: 'Admins', group: 'setup', target: 'admins-heading' },
  { id: 'sitegroups', title: 'Site groups', group: 'setup', target: 'site-groups-heading' },
  { id: 'mail', title: 'Email sending', group: 'setup', target: 'mail-heading' },
  { id: 'samples', title: 'Sample clients', group: 'setup', target: 'clients-heading' },
  { id: 'templates', title: 'Starter templates', group: 'setup', target: 'templates-heading' },
  { id: 'selftest', title: 'Self-test', group: 'setup', target: 'selftest-heading' },
  { id: 'move', title: 'Restore a backup', group: 'setup', target: 'import-heading' },
  { id: 'access', title: 'Access management', group: 'manage', target: 'access-heading' },
  { id: 'sessions', title: 'Sessions', group: 'manage', target: 'sessions-heading' },
  { id: 'clients', title: 'Clients', group: 'manage', target: 'manage-clients-heading' },
  { id: 'cleanup', title: 'Cleanup', group: 'manage', target: 'cleanup-heading' },
  { id: 'backup', title: 'Backup', group: 'manage', target: 'backup-heading' },
  { id: 'capacity', title: 'Capacity', group: 'manage', target: 'capacity-heading' },
  { id: 'pins', title: 'PIN list', group: 'manage', target: 'manage-admins-heading' },
  { id: 'activity', title: 'Activity', group: 'manage', target: 'activity-heading' },
]);

export const SIZE_LIMIT_LINE = 'SharePoint shows at most 5,000 items in a list view, and refuses some reads above that.';
export const LOCK_LINE = 'After setup, delete setup.html from the folder or limit it to site owners. It can make lists, add admins and delete data.';

/** @param {number | null | undefined} count @returns {{ state: 'fine' | 'full' | 'limit' | 'unread', word: string, tone: 'ok' | 'warn' | 'danger' | 'neutral' }} */
export function sizeState(count) {
  if (typeof count !== 'number') return { state: 'unread', word: 'Not read', tone: 'neutral' };
  if (count >= SIZE_WARNINGS[1]) return { state: 'limit', word: 'Near the limit', tone: 'danger' };
  if (count >= SIZE_WARNINGS[0]) return { state: 'full', word: 'Getting full', tone: 'warn' };
  return { state: 'fine', word: 'Fine', tone: 'ok' };
}

/**
 * The rows of the sizes: each list as it was read, its count in figures, its state and a note (the limit, beside a list that is getting full; the
 * reason a list could not be read).
 * @param {{ key: string, title: string, count: number | null, message?: string }[]} sizes
 */
export function sizeRows(sizes) {
  return sizes.map(({ key, title, count, message = '' }) => {
    const state = sizeState(count);
    return {
      key, title, ...state,
      items: typeof count === 'number' ? count.toLocaleString('en-US') : 'Could not be read',
      note: state.state === 'full' || state.state === 'limit' ? SIZE_LIMIT_LINE : state.state === 'unread' ? message : '',
    };
  });
}

/**
 * What the page knows, as the rules read it.
 * @typedef {{ local: boolean, blocked: boolean, version: 'reading' | 'ok' | 'problem' | 'error',
 *   check: { lists: number, problems: number, listsWithProblems: number } | null, admins: number | null,
 *   sizes: { key: string, title: string, count: number | null }[] | null, selfTest: 'passed' | 'failed' | null,
 *   templates?: { state: string, present: number, total: number } | null,
 *   manage?: { allowed: boolean, read: boolean, clients?: boolean, orphans?: number | null, backup?: boolean, activity?: number, without?: number | null },
 *   access?: 'ready' | 'ignored' | 'missing' | null, mail?: 'ready' | 'attention' | 'optional' | null,
 *   participantAccess?: 'ready' | 'attention' | null, waiting?: number | null }} Facts
 *   (`without`: how many sessions have no activities of their own, once Sessions' own activities has checked: Prompt 52, Phase 3)
 *   (`mail`, Prompt 69: Email sending's state once read, lib/access/mail-send.js emailSendingState's area: Optional until read, as the feature is)
 *   (`participantAccess`, Prompt 74: Who can open the participant page, once read: lib/setup/participant-access.js accessState)
 *   (`waiting`, Prompt 77: how many people's roles ask for a site group they are not in, once read: lib/setup/site-groups-sync.js)
 *   (`access`, Prompt 65: the access grid's state once read, lib/setup/access-grid.js accessGridState: 'ready', 'ignored' or 'missing')
 */

const word = (state) => ({ state, word: STATUS_WORDS[state] });
const worst = (sizes, state) => (sizes ?? []).filter((size) => sizeState(size.count).state === state);

/** The Lists card's state: the check when it has run, else the version (which is written only after a clean check). @param {Facts} facts */
function listsState(facts) {
  if (facts.blocked) return 'attention';
  if (facts.check) return facts.check.problems ? 'attention' : 'ready';
  if (facts.local) return 'unchecked';
  return facts.version === 'ok' ? 'ready' : facts.version === 'reading' ? 'unchecked' : 'attention';
}

/** Each area's state, by its id. @param {Facts} facts @returns {Record<string, { state: string, word: string }>} */
export function areaStatuses(facts) {
  const lists = listsState(facts);
  const overview = facts.blocked || lists === 'attention' || facts.admins === 0 || worst(facts.sizes, 'limit').length ? 'attention'
    : !facts.local && facts.version === 'reading' ? 'unchecked' : 'ready';
  return {
    overview: word(overview),
    copy: word(facts.blocked ? 'attention' : 'ready'),
    lists: word(lists),
    // (Prompt 74) Not checked until the card is read (SharePoint only), then by what it found.
    participants: word(facts.participantAccess ?? (facts.local ? 'optional' : 'unchecked')),
    admins: word(facts.admins === null ? 'unchecked' : facts.admins === 0 ? 'attention' : 'ready'),
    // (Prompt 77) Not checked until it is read (SharePoint only); Needs attention while someone waits for a group.
    sitegroups: word(facts.waiting == null ? (facts.local ? 'optional' : 'unchecked') : facts.waiting ? 'attention' : 'ready'),
    // (Prompt 69) Optional until the flow has sent a message in the last 30 days (Ready); Needs attention while the newest message failed.
    mail: word(facts.mail ?? 'optional'),
    samples: word('optional'),
    // (Prompt 54) Optional until every starter look is found here; a site whose templates list is not made needs its lists first.
    templates: word(facts.templates?.state === 'no-list' ? 'attention' : facts.templates && facts.templates.present >= facts.templates.total ? 'ready' : 'optional'),
    selftest: word(facts.selfTest === 'passed' ? 'ready' : facts.selfTest === 'failed' ? 'attention' : 'optional'),
    move: word('optional'),
    // (Prompt 65) Never Optional: the grid is in use on every site, at its defaults or not.
    access: word(facts.manage?.allowed === false ? 'optional' : facts.access === 'ready' ? 'ready' : facts.access ? 'attention' : 'unchecked'),
    sessions: word(facts.manage?.allowed === false ? 'optional' : facts.manage?.without ? 'attention' : facts.manage?.read ? 'ready' : 'unchecked'),
    clients: word(facts.manage?.allowed === false ? 'optional' : facts.manage?.clients ? 'ready' : 'unchecked'),
    cleanup: word(facts.manage?.allowed === false ? 'optional' : facts.manage?.orphans == null ? 'unchecked' : facts.manage.orphans > 0 ? 'attention' : 'ready'),
    backup: word(facts.manage?.backup ? 'ready' : 'optional'),
    // (Prompt 73, Phase 6) Not checked until the sizes are read; Needs attention while a list is at nine tenths of the threshold.
    capacity: word(!facts.sizes ? (facts.local ? 'optional' : 'unchecked') : facts.sizes.some((size) => typeof size.count === 'number' && size.count >= 4500) ? 'attention' : 'ready'),
    pins: word(facts.admins === null ? 'unchecked' : facts.admins === 0 ? 'attention' : 'ready'),
    activity: word(facts.manage?.activity ? 'ready' : 'optional'),
  };
}

/** True when the page should open on the Set up group: this copy's settings or its lists are not right. @param {Facts} facts */
export const opensOnSetup = (facts) => facts.blocked || facts.version === 'problem' || facts.version === 'error';

/**
 * The one or two things to do next, in order, each with the heading it leads to. None when nothing needs doing.
 * @param {Facts} facts @returns {{ text: string, target: string }[]}
 */
export function nextSteps(facts) {
  if (facts.blocked) return [{ text: 'Put this copy\'s settings right (This copy).', target: 'copy-heading' }];
  const steps = [];
  if (facts.version === 'problem') steps.push({ text: 'Make the lists: Show the plan, then Create.', target: 'lists-heading' });
  if (facts.version === 'error') steps.push({ text: 'Read the version of the lists again: press Refresh.', target: 'overview-heading' });
  if (facts.check?.problems) steps.push({ text: 'Fix what Check Lists found.', target: 'lists-heading' });
  if (facts.admins === 0) steps.push({ text: 'Add an admin.', target: 'admins-heading' });
  if (facts.waiting) steps.push({ text: `${waitingLine(facts.waiting)} Add them to the site groups.`, target: 'site-groups-heading' });
  if (!facts.check && (facts.version === 'ok' || facts.local)) steps.push({ text: 'Run Check Lists.', target: 'lists-heading' });
  for (const size of worst(facts.sizes, 'limit')) steps.push({ text: `${size.title} is near its limit: clean up old sessions.`, target: 'sessions-heading' });
  for (const size of worst(facts.sizes, 'full')) steps.push({ text: `${size.title} is getting full.`, target: 'overview-heading' });
  if (facts.mail === 'attention') steps.push({ text: 'Email sending is not working: look at the newest test email\'s reason.', target: 'mail-heading' });
  if (facts.access === 'ignored') steps.push({ text: 'Access management ignored part of what is stored: look at it.', target: 'access-heading' });
  if (facts.manage?.without) steps.push({ text: `${facts.manage.without} session${facts.manage.without === 1 ? ' has' : 's have'} no activities of ${facts.manage.without === 1 ? 'its' : 'their'} own: check Sessions' own activities.`, target: 'own-activities-heading' });
  return steps.slice(0, 2);
}

/** (Prompt 77) How many people wait for site access, in words. @param {number} count */
export const waitingLine = (count) => (count ? `${count} ${count === 1 ? 'person waits' : 'people wait'} for site access.` : 'Nobody waits for site access.');

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The check in one line. @param {Facts['check']} check */
export const checkSummary = (check) => (!check ? 'Not checked yet.'
  : `${plural(check.lists, 'list')} checked: ${check.problems ? `${plural(check.problems, 'problem')} in ${plural(check.listsWithProblems, 'list')}` : 'clean'}.`);

/** The check's counts from its report (setupData.ts SchemaList[]). @param {{ ready: boolean, problems: unknown[] }[]} checks */
export const checkCounts = (checks) => ({
  lists: checks.length,
  problems: checks.reduce((sum, check) => sum + check.problems.length, 0),
  listsWithProblems: checks.filter((check) => !check.ready).length,
});

/**
 * The Overview's line for the health check "Sessions without their own activities" (lib/setup/setup-checks.js sessionsWithout), or how to read it.
 * @param {{ words: string, todo: string } | null} found
 */
export const ownActivitiesLine = (found) => (found ? [found.words, found.todo].filter(Boolean).join(' ') : 'Not read yet: press Check under Sessions\' own activities.');
