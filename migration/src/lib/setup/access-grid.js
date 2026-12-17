// Setup's Access management (Prompt 65): the site owner's grid of the role matrix, in words. The rows and their groups, each cell's choices, what
// changed from the defaults, why a cell is locked or refused, the review's sentences, Preview as a role (the admin page's own rules, run on the draft
// grid: lib/access/can.js withMatrix), and the read, the save and Reset to defaults of PMSAppSettings.AccessOverrides with their audit line. The rules
// themselves are lib/access/access-overrides.js, which the admin page applies; this is Setup's alone (`npm run test:bundle`).
//
// Storage goes through the data layer's public calls (getAppSettings, updateAppSettings, listAccessRecords) and lib/access/audit.js, handed in as
// `data`: every page carries every name lib/data/dataService.js passes on, so a call made for Setup alone would add to the participant page's bytes.
import { ACTIONS, MATRIX, ROLES } from '../access/access-matrix.js';
import { DEPENDS, EDITABLE_ROLES, LOCKED_ACTIONS, ALLOWED_CELLS, applyOverrides, cellAllowed, diffOverrides, toStored } from '../access/access-overrides.js';
import { withMatrix } from '../access/can.js';
import { identityOf } from '../access/identity-words.js';
import { writeAudit } from '../access/audit.js';
import { tabsShown } from '../admin/tabs.js';

/** A cell's word. */
export const CELL_WORDS = Object.freeze({ yes: 'Yes', view: 'View', option: 'Option', no: 'No' });
/** The groups' headings, by the module of ACTIONS. */
export const GROUPS = Object.freeze({ users: 'People', clients: 'Clients', events: 'Run the day', content: 'Content', results: 'Results', settings: 'Settings' });
/** Why each locked row stays a Super admin's alone, in one line. */
export const LOCKED_WHY = Object.freeze({
  'roles.global': 'Only a Super admin gives Super admin or Admin, so nobody can raise their own access.',
  'audit.view': 'The history of access changes is a Super admin\'s review, so nobody reviews their own changes.',
  'settings.manage': 'The reporting settings change every leader\'s figures, so they stay a Super admin\'s.',
  'results.delete': 'Deleting a session\'s results cannot be undone, so only a Super admin may (decision E).',
  'access.configure': 'The grid itself is the site owner\'s, here on Setup, and never changed from the admin page.',
});
/** Why a stored cell was ignored (applyOverrides' `why`), in words. */
export const IGNORED_WHY = Object.freeze({
  unknown: 'not an action or a role this version knows', locked: 'a locked row', 'not-allowed': 'not allowed here', 'super-admin': 'the Super admin column is fixed',
  depends: 'needs another cell that is off', unreadable: 'the stored value could not be read', version: 'stored by another version of the app',
});
/** A short note under a row, where a cell means more than its words say. */
const NOTES = Object.freeze({
  'content.edit': 'Yes includes deleting activities, questions and options. Give View to let a role look without changing them.',
  'users.manage': 'Yes lets the role add people and give Producer, Designer or Leadership; Super admin and Admin stay a Super admin\'s.',
});

const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);
const what = (action) => capital(ACTIONS[action]?.what ?? action);
const copy = (matrix) => JSON.parse(JSON.stringify(matrix));
const joined = (words, last) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`);

/**
 * What stops `role` having `value` on `action` in the draft, in words, or null: a cell needs its dependency, and a dependency cannot go while a cell
 * that needs it is on.
 * @param {Record<string, Record<string, string>>} draft @param {string} action @param {string} role @param {string} value
 */
export function dependencyProblem(draft, action, role, value) {
  if (value !== 'no' && DEPENDS[action] && !DEPENDS[action].some((need) => draft[need][role] !== 'no')) {
    return `Needs ${joined(DEPENDS[action].map((need) => `"${what(need)}"`), 'or')} first.`;
  }
  if (value === 'no') {
    const blocked = Object.keys(DEPENDS).filter((other) => DEPENDS[other].includes(action) && draft[other][role] !== 'no'
      && !DEPENDS[other].some((need) => need !== action && draft[need][role] !== 'no'));
    if (blocked.length) return `First turn off: ${blocked.map(what).join(', ')}.`;
  }
  return null;
}

/**
 * The grid: one group a module, in ACTIONS' order; each row its words, its code, its note or why it is locked, and a cell a role, with the value in
 * the draft, its choices, its default and whether it changed.
 * @param {Record<string, Record<string, string>>} defaults @param {Record<string, Record<string, string>>} draft
 */
export function gridRows(defaults, draft) {
  /** @type {{ module: string, title: string, rows: { action: string, what: string, why: string, note: string, cells: { role: string, value: string, default: string, changed: boolean, defaultWords: string, locked: boolean, label: string, options: { value: string, label: string }[] }[] }[] }[]} */
  const groups = [];
  for (const [action, { module }] of Object.entries(ACTIONS)) {
    let group = groups.find((each) => each.module === module);
    if (!group) groups.push(group = { module, title: GROUPS[module] ?? module, rows: [] });
    const locked = LOCKED_ACTIONS.includes(action);
    group.rows.push({
      action, what: what(action), why: locked ? LOCKED_WHY[action] : '', note: NOTES[action] ?? '',
      cells: ROLES.map((role) => {
        const value = draft[action][role];
        return {
          role, value, default: defaults[action][role], changed: value !== defaults[action][role], defaultWords: `Default: ${CELL_WORDS[defaults[action][role]]}`,
          locked: locked || !EDITABLE_ROLES.includes(role), label: `${role}, ${ACTIONS[action].what}`,
          options: ALLOWED_CELLS[action].filter((cell) => cellAllowed(action, role, cell)).map((cell) => ({ value: cell, label: CELL_WORDS[cell] })),
        };
      }),
    });
  }
  return groups;
}

/** One change, as the review says it: "Admin may now see results (was: no)". @param {{ action: string, role: string, from: string, to: string }} change */
export function changeSentence({ action, role, from, to }) {
  const words = ACTIONS[action]?.what ?? action;
  const said = to === 'yes' ? `may now ${words}` : to === 'view' ? `may now look at, not change: ${words}` : to === 'option' ? `may ${words} with the extra` : `may no longer ${words}`;
  return `${role} ${said} (was: ${CELL_WORDS[from].toLowerCase()})`;
}

/** The ignored cells, one line each: "Designer · edit activities: not allowed here, using the default". @param {{ action: string, role: string, why: string }[]} ignored */
export const ignoredLines = (ignored) => ignored.map(({ action, role, why }) => (action
  ? `${role} · ${ACTIONS[action]?.what ?? action}: ${IGNORED_WHY[why] ?? why}, using the default`
  : `The whole value: ${IGNORED_WHY[why] ?? why}, using the defaults`));

/** A person who holds `role` everywhere it may be held (Leadership for a period: it has no global role), for Preview. */
const someone = (role) => ({
  person: { key: 'preview', email: '', name: '', loginName: '' }, owner: false, legacy: false, user: { id: 'preview', status: 'Active' },
  assignments: [{ id: 'preview', userKey: 'preview', role, scopeType: role === 'Leadership' ? 'period' : 'global', periodFrom: '2000-01-01', periodTo: '2999-12-31', extras: '' }],
});

/**
 * Preview as a role: what that role would see with the draft grid, by the admin page's own rules (its tabs, "What you can do"), and which actions it
 * only looks at and which it cannot do. Option cells count as off: a person's extra switches them on.
 * @param {Record<string, Record<string, string>>} draft @param {string} role
 */
export function previewRole(draft, role) {
  return withMatrix(draft, () => {
    const access = someone(role);
    return {
      tabs: tabsShown(access).map((tab) => tab.title),
      canDo: identityOf(access).canDo,
      viewOnly: Object.keys(ACTIONS).filter((action) => draft[action][role] === 'view').map(what),
      off: Object.keys(ACTIONS).filter((action) => !['yes', 'view'].includes(draft[action][role])).map(what),
    };
  });
}

/** The card's state: 'missing' (the lists are older: Apply them first), 'ignored' (part of the stored value is not used) or 'ready'. */
export const accessGridState = (read) => (read.missing ? 'missing' : read.ignored.length ? 'ignored' : 'ready');

/**
 * The stored grid, as the admin page will apply it: { matrix, ignored, rev, by, at, cells, missing }. `missing` when this site's lists are of an older
 * version (the column is not there yet: Setup's Apply adds it).
 * @param {{ getAppSettings: () => Promise<any> }} data
 */
export async function readAccessGrid(data) {
  let item;
  try {
    item = await data.getAppSettings();
  } catch (cause) {
    if (/** @type {{ code?: string }} */ (cause)?.code === 'PMS-LST-011') return { matrix: copy(MATRIX), ignored: [], rev: 0, by: '', at: '', cells: 0, missing: true };
    throw cause;
  }
  const result = applyOverrides(MATRIX, item?.accessOverrides ?? null);
  return { ...result, cells: diffOverrides(MATRIX, result.matrix).length, missing: false };
}

/** The refusal of a save over someone else's: the status SharePoint gives a changed item. */
const conflict = () => Object.assign(new Error('Someone else changed this; reload.'), { status: 409, code: 'conflict' });

/**
 * Saves a grid: only if the stored rev is still `expectedRev` (else a 409 and nothing written), then the column, then one audit line with what changed.
 * The data layer's update reads the item and writes it with that read's ETag. Setup installs no guard: the lists' own permissions hold the column.
 * @param {any} data @param {any} access @param {Record<string, Record<string, string>>} grid
 * @param {{ expectedRev: number, now?: Date, reset?: boolean }} options
 */
export async function saveAccessGrid(data, access, grid, { expectedRev, now = new Date(), reset = false }) {
  const before = await readAccessGrid(data);
  if (before.missing) throw Object.assign(new Error('Apply the lists first: this site has no place for the access grid yet.'), { code: 'PMS-LST-011' });
  if (before.rev !== expectedRev) throw conflict();
  const stored = toStored(MATRIX, reset ? MATRIX : grid, { by: access?.person?.key ?? '', at: now.toISOString(), rev: expectedRev + 1 });
  await data.updateAppSettings({ accessOverrides: JSON.stringify(stored) });
  const changes = diffOverrides(before.matrix, applyOverrides(MATRIX, stored).matrix);
  const count = `${changes.length} cell${changes.length === 1 ? '' : 's'}`;
  const detail = `${reset ? `Access grid reset to the defaults: ${count}.` : `Access grid changed: ${count}.`}${changes.length ? ` ${changes.map((change) => `${change.role} ${change.action} ${change.from} to ${change.to}`).join('; ')}` : ''}`;
  await writeAudit(data, access, { action: 'access-grid', detail }, { now });
  return { stored, changes };
}

/** Reset to defaults: every cell back to the code's, audited as a reset. @param {any} data @param {any} access @param {{ expectedRev: number, now?: Date }} options */
export const resetAccessGrid = (data, access, options) => saveAccessGrid(data, access, MATRIX, { ...options, reset: true });

/** The last ten lines of the access grid's history, newest first: one read of the audit list, when asked. @param {{ listAccessRecords: (key: string) => Promise<any[]> }} data */
export const accessHistory = async (data) => (await data.listAccessRecords('auditlog')).filter((line) => line.action === 'access-grid')
  .sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt))).slice(0, 10);

const dayOf = (at) => (at && !Number.isNaN(Date.parse(at)) ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const timeOf = (at) => (at && !Number.isNaN(Date.parse(at)) ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');

/** The card's history line: "Last changed by <name> on <date> · rev N", or that the defaults were never changed. @param {{ rev: number, by: string, at: string }} read */
export const lastChangedLine = (read) => (read.rev > 0
  ? `Last changed by ${read.by || 'someone'}${dayOf(read.at) ? ` on ${dayOf(read.at)}` : ''} · rev ${read.rev}`
  : 'Never changed on this site: every role has the defaults.');

/** One line of Show history. @param {{ occurredAt?: string, actor?: string, detail?: string }} line */
export const historyEntry = (line) => `${dayOf(line.occurredAt)} ${timeOf(line.occurredAt)} · ${line.actor || 'someone'} · ${line.detail ?? ''}`.trim();

/** Review changes' note: when an open admin page takes the new grid (its recheck, lib/access/resolve.js). @param {number} recheckMs */
export const takesEffectNote = (recheckMs) => `Admin pages that are already open use the new grid within ${Math.round(recheckMs / 60_000)} minutes, when they next check who is signed in; a page opened after saving uses it at once.`;

/** Reset to defaults' words: "All 5 changed cells go back to the defaults." @param {number} count */
export const resetLead = (count) => `All ${count} changed cell${count === 1 ? '' : 's'} go${count === 1 ? 'es' : ''} back to the defaults. This is saved at once and written to the history.`;
