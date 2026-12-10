// Section 16 (Prompt 54), the brand templates: the industry looks Super admins and Admins keep (PMSBrandTemplates), read whole and written one at a
// time; a picture's bytes read by its address, so that a look's background becomes a file of the client's own and never a shared address; and the
// apply path, the one write of a client's look a person who may only apply looks makes. The rules (what a look copies, the starters, the order
// within an industry) are lib/brand's and lib/admin's, which the participant page does not carry: every page carries this part, so it is short.

import { baseUrl, createItem, currentAccessGuard, deleteItem, fetchBytes, listItems, sharePoint, spSite, updateItem } from './core.js';
import { updateClientWith } from './records.js';

/** Every template, as stored (the page orders them). A site whose list is not made yet has none: the Brand screen must not fail on it. */
export async function listBrandTemplates() {
  try {
    return await listItems('brandtemplates');
  } catch (error) {
    if (sharePoint && error.status === 404 && error.code !== 'item-missing') return [];
    throw error;
  }
}

/** Adds a template. One whose id is there already is refused with status 409. */
export const createBrandTemplate = (fields) => createItem('brandtemplates', fields);
/** Changes a template: its name, industry, place, status or look. One that is not there is a 404. */
export const updateBrandTemplate = (id, changes) => updateItem('brandtemplates', id, changes);
/** Removes a template. Its own picture is the caller's to remove (removeClientAsset); no client is touched. */
export const deleteBrandTemplate = (id) => deleteItem('brandtemplates', id);

/**
 * The bytes of a picture of this site, by the address a theme holds: what Brand Studio uploads again under the client's own name. A picture kept
 * on another site is refused (the page could not read it, and must not try).
 * @param {string} url @returns {Promise<Blob>}
 */
export async function readPictureBytes(url) {
  const here = new URL(sharePoint ? `${spSite()}/` : baseUrl, globalThis.location?.href ?? 'http://local.invalid/');
  const address = new URL(url, here);
  if (address.origin !== here.origin) throw Object.assign(new Error('That picture is kept on another site, so it cannot be copied. Upload a picture instead.'), { code: 'picture-elsewhere' });
  return fetchBytes(address.href);
}

/**
 * Writes a client's look as a template or another client's look gave it (updateClientWith, on the client as it is now). The page's write guard is
 * asked first (lib/access/guard.js `look`): whoever may apply a look to this client, or edit its brand, and for the look's columns alone.
 * @param {string} id @param {(latest: any) => Record<string, unknown>} change
 */
export async function applyClientLook(id, change) {
  const close = currentAccessGuard()?.look?.(id);
  try {
    return await updateClientWith(id, change);
  } finally {
    close?.();
  }
}
