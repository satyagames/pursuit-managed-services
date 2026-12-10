// What the Templates tab writes (Prompt 54): a template saved (its picture first, under the template's own name, then the item, then the
// picture it replaced away), its status, its place, a copy of it and its removal. Each is followed by a line in the audit list, which never
// undoes the change when it cannot be written. No client is ever touched: a client that used a look keeps its own copy of it. Plain JS with no
// DOM, handed the data layer (scripts/test-templates-list.js runs it on the mocked SharePoint); the write guard refuses whoever may not keep
// templates (lib/access/guard.js).

import { writeAudit } from '../access/audit.js';
import { isTemplatePicture, templatePictureName } from '../brand/asset-names.js';
import { duplicateOf, moveChanges, nextOrder, recordOf } from './templates-list.js';

const said = (template) => `"${template.name}" (${template.industry})`;
const note = (data, access, detail) => writeAudit(data, access, { action: 'template', detail }).catch(() => {});

/** Stores a picture as a template's own file and resolves to its address. */
async function store(data, id, blob, mime) {
  const name = templatePictureName(id, new Uint8Array(await blob.arrayBuffer()), mime);
  return (await data.uploadClientAsset(blob, name)).url;
}

/**
 * Saves a template, new (`fresh`) or changed. `picture` is a background just chosen (a prepared picture), or none: the draft then says
 * whether the stored one stays or goes. A template that was changed by someone else since it was opened is not written over.
 * @param {any} data @param {any} access
 * @param {{ record: any, draft: import('../brand/brand-studio.js').Draft, picture: { blob: Blob, mime: string } | null, templates: any[], fresh?: boolean }} input
 */
export async function saveTemplate(data, access, { record, draft, picture, templates, fresh = false }) {
  const stored = fresh ? null : (await data.listBrandTemplates()).find((each) => each.id === record.id);
  if (!fresh && !stored) throw new Error('This template is no longer there. It may have been deleted.');
  if (stored && (stored.themeVersion ?? 0) !== (record.themeVersion ?? 0)) throw new Error('This template was changed by someone else since you opened it. Go back to the list and open it again.');
  const old = stored?.theme?.assets?.background ?? null;
  const url = picture ? await store(data, record.id, picture.blob, picture.mime) : null;
  const look = picture ? { ...draft, assets: { ...draft.assets, background: url }, focus: draft.focus ?? { x: 50, y: 50 } } : draft;
  const moved = fresh || stored.industry !== record.industry;
  const next = recordOf({ ...record, order: moved ? nextOrder(templates.filter((each) => each.id !== record.id), record.industry) : record.order }, look);
  let saved;
  try {
    const { id, ...changes } = next;
    saved = fresh ? await data.createBrandTemplate(next) : await data.updateBrandTemplate(id, changes);
  } catch (cause) {
    if (url) await data.removeClientAsset(url).catch(() => false);
    throw cause;
  }
  if (old && old !== next.theme.assets.background && isTemplatePicture(old, record.id)) await data.removeClientAsset(old).catch(() => false);
  await note(data, access, `${fresh ? 'Created' : 'Edited'} the template ${said(next)}`);
  return { ...next, ...saved };
}

/** Offers a template to apply (Active) or takes it out of the offer (Hidden). Clients that used it keep their look. */
export async function setTemplateStatus(data, access, template, status) {
  const saved = await data.updateBrandTemplate(template.id, { status });
  await note(data, access, `${status === 'Hidden' ? 'Hid' : 'Showed'} the template ${said(template)}`);
  return { ...template, ...saved, status };
}

/** Moves a template up (-1) or down (1) within its industry; resolves to the places written. */
export async function moveTemplate(data, access, templates, id, step) {
  const changes = moveChanges(templates, id, step);
  for (const change of changes) await data.updateBrandTemplate(change.id, { order: change.order });
  const template = templates.find((each) => each.id === id);
  if (changes.length) await note(data, access, `Moved the template "${template.name}" ${step < 0 ? 'up' : 'down'} (${template.industry})`);
  return changes;
}

/** Makes a Custom copy of a template, its picture copied to a file of the copy's own. */
export async function duplicateTemplate(data, access, template, templates, id) {
  const copy = duplicateOf(template, templates, id);
  const from = template.theme?.assets?.background;
  if (from) {
    const blob = await data.readPictureBytes(from);
    copy.theme.assets.background = await store(data, id, blob, blob.type || `image/${/\.png$/i.test(from) ? 'png' : /\.jpe?g$/i.test(from) ? 'jpeg' : 'webp'}`);
  }
  let saved;
  try {
    saved = await data.createBrandTemplate(copy);
  } catch (cause) {
    if (from) await data.removeClientAsset(copy.theme.assets.background).catch(() => false);
    throw cause;
  }
  await note(data, access, `Duplicated the template "${template.name}" as "${copy.name}" (${copy.industry})`);
  return { ...copy, ...saved };
}

/** Removes a template, then its own picture. Clients that used the look keep theirs: their pictures are files of their own. */
export async function deleteTemplate(data, access, template) {
  await data.deleteBrandTemplate(template.id);
  const picture = template.theme?.assets?.background;
  if (picture && isTemplatePicture(picture, template.id)) await data.removeClientAsset(picture).catch(() => false);
  await note(data, access, `Deleted the template ${said(template)}`);
}
