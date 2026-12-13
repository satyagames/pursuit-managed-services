// Setup's Starter templates (Prompt 54, Phase 5), as plain rules over the data layer's own calls: Check reads the templates once and says what Install
// would add (the dry run); Install adds each starter look whose StarterKey no template carries, and never writes to one that is there, however an
// admin changed it; the Overview's line; and whether a Create is followed by the install. The looks (43 since Prompt 57) and what "missing" means are
// lib/brand/template-starters.js. `data` is the data service, or a test's (scripts/test-setup-starters.js). No DOM. Only the Setup page imports it.
import { INDEX_TOP } from '../common/paging.js';
import { STARTERS, startersToInstall } from '../brand/template-starters.js';

export const STARTER_TEMPLATES = Object.freeze({ title: 'Starter templates' });

const TOTAL = STARTERS.length;
const looks = (/** @type {number} */ count) => `${count} starter look${count === 1 ? '' : 's'}`;
const UNCHANGED = 'Nothing was changed.';

/**
 * @typedef {{ state: 'read' | 'no-list', add: ReturnType<typeof startersToInstall>['add'], present: number, custom: number, words: string }} Found
 */

/**
 * Check: what Install would do, from one read. A site whose templates list is not made yet (lists of an earlier version) is said so.
 * @param {any} data @returns {Promise<Found>}
 */
export async function readStarters(data) {
  let existing;
  try {
    [existing] = await data.readLists([{ list: 'brandtemplates', top: INDEX_TOP }]);
  } catch (error) {
    if (error?.status !== 404) throw error;
    const title = data.sharePointListTitles().brandtemplates;
    return { state: 'no-list', add: [], present: 0, custom: 0, words: `${title} is not made yet: Show the plan, then Create (Lists). ${UNCHANGED}` };
  }
  const { add, present } = startersToInstall(existing);
  const custom = existing.filter((/** @type {{ kind?: string }} */ template) => template.kind !== 'Starter').length;
  const words = add.length ? `${TOTAL} looks, ${add.length} new: Install would add ${looks(add.length)}. ${UNCHANGED}`
    : `${TOTAL} looks, 0 new: every starter look is here already. ${UNCHANGED}`;
  return { state: 'read', add, present, custom, words };
}

/**
 * Install: adds what Check found missing (`found`, or a fresh read), one look at a time. A look someone else added meanwhile (409) counts as here.
 * Never throws for a write that fails: it stops, says how far it got, and running it again carries on.
 * @param {any} data
 * @param {{ found?: Found | null, onProgress?: (step: { done: number, total: number }) => void }} [options]
 * @returns {Promise<{ state: 'done' | 'stopped' | 'no-list', added: number, present: number, custom: number, words: string }>}
 */
export async function installStarters(data, { found = null, onProgress = () => {} } = {}) {
  const plan = found ?? await readStarters(data);
  if (plan.state === 'no-list') return { state: 'no-list', added: 0, present: 0, custom: 0, words: plan.words };
  let added = 0;
  let here = plan.present;
  for (const [at, template] of plan.add.entries()) {
    onProgress({ done: at, total: plan.add.length });
    try {
      await data.createBrandTemplate(template);
      added += 1;
    } catch (error) {
      if (/** @type {{ status?: number }} */ (error)?.status === 409) { here += 1; continue; }
      const why = error instanceof Error ? error.message : 'Unknown error.';
      return { state: 'stopped', added, present: here, custom: plan.custom, words: `Stopped after ${added} of ${looks(plan.add.length)}: ${why} Running it again carries on from there.` };
    }
  }
  onProgress({ done: plan.add.length, total: plan.add.length });
  const words = added ? `${TOTAL} looks, ${added} new: ${looks(added)} added.` : `${TOTAL} looks, 0 new: every starter look is here already. ${UNCHANGED}`;
  return { state: 'done', added, present: here, custom: plan.custom, words };
}

/**
 * The Overview's line, from what Check or Install last found; before either, how to read it.
 * @param {{ state: string, present: number, custom: number } | null} found
 */
export function templatesLine(found) {
  if (!found) return `Not read yet: press Check under ${STARTER_TEMPLATES.title}.`;
  if (found.state === 'no-list') return 'The templates list is not made yet: Show the plan, then Create (Lists).';
  return `${found.present === TOTAL ? TOTAL : `${found.present} of ${TOTAL}`} starter looks present, ${found.custom} custom`;
}

/**
 * Whether a clean Create is followed by the install: only when the owner left it switched on and the plan itself makes the templates list (the
 * upgrade to version 11, or a new site). A later Create, for a column, never brings back a starter the owner removed.
 * @param {{ lists: { key: string }[] } | null} plan @param {boolean} on
 */
export const installsWithCreate = (plan, on) => on && Boolean(plan?.lists.some((item) => item.key === 'brandtemplates'));
