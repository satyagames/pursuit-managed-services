// The site owner's overrides of the role matrix (Prompt 65): what Setup's Access management may change, and how a stored value is applied. MATRIX
// (access-matrix.js) stays the reviewed default; PMSAppSettings.AccessOverrides holds only the cells that differ from it, as JSON:
// { v: 1, rev, cells: { '<action>': { '<role>': 'yes' | 'view' | 'option' | 'no' } }, by, at }. Applying it is fail safe: a value that cannot be read,
// of another version, or a cell that names an unknown action or role, the Super admin column, a locked row, a cell not allowed for its action, or one
// that breaks a dependency, is left out and its default kept, and said in `ignored` (Setup shows it). The limits hold here, where the value is applied,
// not only on Setup's grid: a hand-edited column cannot lift one. Pure, no DOM, never throws; the admin page and Setup import it, the participant page
// never does (`npm run test:bundle`). The words a person reads about these rules are Setup's (lib/setup/access-grid.js).
import { ACTIONS, EXTRAS, ROLES } from './access-matrix.js';

/** The version of the stored shape. */
export const OVERRIDE_VERSION = 1;
/** The roles whose cells the owner may change. Super admin is never one (decision I); the legacy admin is not in the matrix at all. */
export const EDITABLE_ROLES = Object.freeze(ROLES.slice(1));
/** The rows that stay a Super admin's alone: giving global roles, the audit review, the reporting settings, deleting results (decision E), and this. */
export const LOCKED_ACTIONS = Object.freeze(['roles.global', 'audit.view', 'settings.manage', 'results.delete', 'access.configure']);
/** The actions whose screens have a read-only state (Phase 0: read with canView, and the screen shows "View only"): only these may be View. */
const VIEWABLE = ['users.view', 'events.run', 'guests.manage', 'qr.manage', 'content.edit', 'brand.edit'];
/** Each action's cells the grid may hold, in the grid's order. Option is for an action with an extra (EXTRAS), and only in that extra's role. */
export const ALLOWED_CELLS = Object.freeze(Object.fromEntries(Object.keys(ACTIONS).map((action) => [action, Object.freeze(LOCKED_ACTIONS.includes(action) ? ['no']
  : ['yes', ...(VIEWABLE.includes(action) ? ['view'] : []), ...(EXTRAS[action] ? ['option'] : []), 'no'])])));
/**
 * What a cell needs (Phase 0, from the screens): an action whose screen cannot open without one of these is not 'no' only while one of them is not
 * 'no' for the same role. Add user is on People (users.view); the team is on a client's Sessions & team (clients.manage); a look is applied from a
 * client's Brand customization (brand.edit or content.edit open it); Results' buttons are on Results (results.view).
 */
export const DEPENDS = Object.freeze({
  'users.manage': ['users.view'], 'team.assign': ['clients.manage'], 'templates.use': ['brand.edit', 'content.edit'],
  'results.export': ['results.view'], 'results.live': ['results.view'], 'results.names': ['results.view'],
});

/** Whether `cell` may stand for `role` on `action`. @param {string} action @param {string} role @param {unknown} cell */
export const cellAllowed = (action, role, cell) => EDITABLE_ROLES.includes(role) && (ALLOWED_CELLS[action] ?? []).includes(/** @type {string} */ (cell))
  && (cell !== 'option' || EXTRAS[action]?.role === role);

/** Whether a matrix meets `action`'s dependency for `role` (an action that is 'no', or has none, does). */
const met = (matrix, action, role) => matrix[action][role] === 'no' || !DEPENDS[action] || DEPENDS[action].some((need) => matrix[need][role] !== 'no');

/** A stored value as an object, or a reason it is not one. @returns {{ value: any, why?: string }} */
function readStored(stored) {
  if (stored === null || stored === undefined || stored === '') return { value: { cells: {} } };
  let value = stored;
  try { if (typeof stored === 'string') value = JSON.parse(stored); } catch { return { value: null, why: 'unreadable' }; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { value: null, why: 'unreadable' };
  if (value.v !== undefined && value.v !== OVERRIDE_VERSION) return { value: null, why: 'version' };
  if (value.cells !== undefined && (!value.cells || typeof value.cells !== 'object' || Array.isArray(value.cells))) return { value: null, why: 'unreadable' };
  return { value };
}

/**
 * The effective matrix: `defaults` with the stored cells that keep to every limit. Never throws.
 * @param {Record<string, Record<string, string>>} defaults @param {unknown} stored the column's text, or the object
 * @returns {{ matrix: Record<string, Record<string, string>>, ignored: { action: string, role: string, why: string }[], rev: number, by: string, at: string }}
 */
export function applyOverrides(defaults, stored) {
  const matrix = Object.fromEntries(Object.entries(defaults).map(([action, cells]) => [action, { ...cells }]));
  const { value, why } = readStored(stored);
  const ignored = why ? [{ action: '', role: '', why }] : [];
  const set = [];
  for (const [action, cells] of Object.entries(value?.cells ?? {})) {
    for (const [role, cell] of Object.entries(cells && typeof cells === 'object' ? cells : {})) {
      const wrong = !matrix[action] || !ROLES.includes(role) ? 'unknown' : role === ROLES[0] ? 'super-admin' : LOCKED_ACTIONS.includes(action) ? 'locked'
        : !cellAllowed(action, role, cell) ? 'not-allowed' : '';
      if (wrong) ignored.push({ action, role, why: wrong });
      else { matrix[action][role] = /** @type {string} */ (cell); set.push([action, role]); }
    }
  }
  // (A broken dependency puts back the defaults of the stored cells that broke it, until every one holds: the defaults keep to them all.)
  for (let again = true; again;) {
    again = false;
    for (const action of Object.keys(DEPENDS)) {
      for (const role of EDITABLE_ROLES) {
        if (met(matrix, action, role)) continue;
        for (const [at, [changed, who]] of [...set.entries()].reverse()) {
          if (who !== role || (changed !== action && !DEPENDS[action].includes(changed))) continue;
          matrix[changed][role] = defaults[changed][role];
          set.splice(at, 1);
          ignored.push({ action: changed, role, why: 'depends' });
          again = true;
        }
      }
    }
  }
  const rev = Number.isInteger(value?.rev) ? value.rev : 0;
  return { matrix, ignored, rev, by: String(value?.by ?? ''), at: String(value?.at ?? '') };
}

/**
 * The cells of `grid` that differ from `defaults`, in the matrix's order and then the roles'.
 * @param {Record<string, Record<string, string>>} defaults @param {Record<string, Record<string, string>>} grid
 * @returns {{ action: string, role: string, from: string, to: string }[]}
 */
export const diffOverrides = (defaults, grid) => Object.keys(defaults).flatMap((action) => ROLES
  .filter((role) => grid[action]?.[role] !== undefined && grid[action][role] !== defaults[action][role])
  .map((role) => ({ action, role, from: defaults[action][role], to: grid[action][role] })));

/**
 * What the column holds for a grid: only the editable cells that differ from the defaults, with the rev, who and when.
 * @param {Record<string, Record<string, string>>} defaults @param {Record<string, Record<string, string>>} grid @param {{ by: string, at: string, rev: number }} meta
 */
export function toStored(defaults, grid, { by, at, rev }) {
  const cells = {};
  for (const { action, role, to } of diffOverrides(defaults, grid)) if (EDITABLE_ROLES.includes(role)) (cells[action] ??= {})[role] = to;
  return { v: OVERRIDE_VERSION, rev, cells, by, at };
}

/** Reset to defaults: no cells at all. */
export const resetToDefaults = () => ({});
