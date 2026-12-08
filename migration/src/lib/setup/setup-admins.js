// Setup's "Add an admin" (Phase 10c-3): the first facilitator of a new site, and any after; and Manage → Admins' Change PIN and Remove (Prompt 50,
// Phase D), below. Plain JS with JSDoc and no DOM, and ONLY the Setup page
// imports it (`npm run test:bundle` holds that).
//
// Before this phase an admin reached a SharePoint site only through the seed-file import, which carried the demo admin with PIN 1234; the import now
// leaves admins out (dataService.importSharePointSeed). An admin is a name and the hash of a PIN, stored in PMSAdminUsers exactly as the admin page
// compares it: the hash is lib/admin/admin-pin.js's own function, exported for this, and `login` is unchanged (decision 10: how a PIN is hashed, stored and
// compared does not change). The PIN itself is never stored, sent, logged or shown, and the page lists the admins by name only.
import { META } from '../schema/pms-schema-meta.js';
import { hashPin } from '../admin/admin-pin.js';

/** A PIN is digits only, and 6 to 12 of them: the admin page's PIN field takes 12. */
export const ADMIN_PIN = Object.freeze({ min: 6, max: 12 });
/** The longest name PMSAdminUsers.Name holds (pms-schema-meta.js). */
const NAME_MAX = META.adminusers.columns.Name.max;
const NOT_MADE = 'The admins list does not exist yet: make the lists first (Show the plan, then Create).';

/**
 * What is wrong with a new admin as typed, in words, or null.
 * @param {{ name: string, pin: string, again: string }} input
 */
export function newAdminProblem({ name, pin, again }) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return 'Type the admin\'s name.';
  if (trimmed.length > NAME_MAX) return `A name can be ${NAME_MAX} characters at most.`;
  if (!/^\d*$/.test(String(pin ?? ''))) return 'A PIN is digits only (0 to 9).';
  if (String(pin).length < ADMIN_PIN.min || String(pin).length > ADMIN_PIN.max) return `A PIN is ${ADMIN_PIN.min} to ${ADMIN_PIN.max} digits.`;
  if (pin !== again) return 'The two PINs are not the same: type it again in both.';
  return null;
}

/** The admins, read through the data layer; a site whose lists were never made says so in words. */
async function admins(dataService) {
  try {
    return await dataService.listAdminUsers();
  } catch (cause) {
    if (cause?.code === 'PMS-LST-010') throw new Error(NOT_MADE);
    throw cause;
  }
}

/** The admins' names, and nothing else of them. */
export const adminNames = async (dataService) => (await admins(dataService)).map((user) => user.name);

/**
 * Adds an admin: checks what was typed, refuses a PIN another admin has (the admin page lets in the first admin whose hash matches), and writes
 * { id: admin-<8 hex>, name, pin: <hash> }. Resolves to { name }: nothing of the PIN comes back.
 * @param {{ listAdminUsers: () => Promise<{ name: string, pin: string }[]>, addAdminUser: (fields: object) => Promise<unknown> }} dataService
 * @param {{ name: string, pin: string, again: string }} input
 * @param {{ hash?: (pin: string) => Promise<string> }} [options] the hash (lib/admin/admin-pin.js hashPin)
 */
export async function addAdmin(dataService, input, { hash = hashPin } = {}) {
  const problem = newAdminProblem(input);
  if (problem) throw new Error(problem);
  const pinHash = await hash(input.pin);
  if ((await admins(dataService)).some((user) => user.pin === pinHash)) throw new Error('Another admin already has that PIN: choose another.');
  const name = input.name.trim();
  await dataService.addAdminUser({ id: `admin-${crypto.randomUUID().slice(0, 8)}`, name, pin: pinHash });
  return { name };
}

// ---- Manage → Admins (Prompt 50, Phase D): the PIN list only. Who may do what (Admin → People) is not touched. Composed from the data service's own
// calls (listAdminUsers, addAdminUser, listItemKeys, deleteByKey), so no data-layer name is added and the participant page does not change.

/** The words when the last admin would go. */
export const LAST_ADMIN = 'At least one admin is needed, or nobody can open the admin page by PIN.';
const GONE = 'That admin is not on this site any more.';

/** Each admin as Manage → Admins lists them: the id and the name, nothing of the PIN. @param {any} dataService */
export const adminRows = async (dataService) => (await admins(dataService)).map((user) => ({ id: String(user.id), name: String(user.name) }));

/** Deletes one admin's item, by its id (an item already gone counts as deleted). @param {any} dataService @param {string} id */
async function deleteAdminItem(dataService, id) {
  for (const item of await dataService.listItemKeys('adminusers', { id })) await dataService.deleteByKey('adminusers', item.key);
}

/**
 * Change PIN: the new PIN typed twice, hashed as Add an admin hashes it, refused when another admin has it. The admin list has no write of a PIN in the
 * data layer, so the change is the new item (the same name, a new id) and then the old item deleted: the new PIN works before the old one stops, and an
 * admin is never left with neither. Resolves to { name }: nothing of the PIN comes back.
 * @param {any} dataService @param {{ id: string, pin: string, again: string }} input @param {{ hash?: (pin: string) => Promise<string> }} [options]
 */
export async function changeAdminPin(dataService, { id, pin, again }, { hash = hashPin } = {}) {
  const everyone = await admins(dataService);
  const target = everyone.find((user) => String(user.id) === id);
  if (!target) throw new Error(GONE);
  const problem = newAdminProblem({ name: target.name, pin, again });
  if (problem) throw new Error(problem);
  const pinHash = await hash(pin);
  if (everyone.some((user) => user !== target && user.pin === pinHash)) throw new Error('Another admin already has that PIN: choose another.');
  const name = String(target.name);
  await dataService.addAdminUser({ id: `admin-${crypto.randomUUID().slice(0, 8)}`, name, pin: pinHash });
  try {
    await deleteAdminItem(dataService, id);
  } catch (cause) {
    throw new Error(`The new PIN works, but the old one could not be taken away: ${cause instanceof Error ? cause.message : String(cause)}. Remove the older ${name} below.`);
  }
  return { name };
}

/**
 * What Remove would do, read now: the admin's name, how many admins there are, and the refusal of the last one.
 * @param {any} dataService @param {string} id
 */
export async function previewAdminRemoval(dataService, id) {
  const everyone = await admins(dataService);
  const target = everyone.find((user) => String(user.id) === id);
  if (!target) return { id, name: '', count: 0, admins: everyone.length, words: GONE, refused: '' };
  const refused = everyone.length <= 1 ? LAST_ADMIN : '';
  return {
    id, name: String(target.name), count: 1, admins: everyone.length, refused,
    words: `${target.name}, one of ${everyone.length} admins. They can no longer unlock the admin page with their PIN.`,
  };
}

/**
 * Removes the admin of a preview, after reading the list again: the last admin is refused (also when another was removed meanwhile).
 * @param {any} dataService @param {Awaited<ReturnType<typeof previewAdminRemoval>>} preview
 * @returns {Promise<{ state: 'done' | 'refused' | 'changed', words: string }>}
 */
export async function removeAdmin(dataService, preview) {
  const now = await previewAdminRemoval(dataService, preview.id);
  if (now.refused) return { state: 'refused', words: now.refused };
  if (now.count === 0) return { state: 'changed', words: GONE };
  await deleteAdminItem(dataService, preview.id);
  const left = now.admins - 1;
  return { state: 'done', words: `Removed ${now.name}. ${left} ${left === 1 ? 'admin is' : 'admins are'} left.` };
}
