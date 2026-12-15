// Setup's Starter templates (Prompt 54, Phase 5), as plain rules over the data layer's own calls: Check reads the templates once and says what Install
// would add (the dry run); Install adds each starter look whose StarterKey no template carries, and never writes to one that is there, however an
// admin changed it; Refresh (Prompt 62) brings each starter look nobody edited to the current look, against PREVIOUS_STARTERS; the Overview's line;
// and whether a Create is followed by the install. The looks (43 since Prompt 57) and what "missing" means are
// lib/brand/template-starters.js. `data` is the data service, or a test's (scripts/test-setup-starters.js). No DOM. Only the Setup page imports it.
import { INDEX_TOP } from '../common/paging.js';
import { STARTERS, starterTemplate, startersToInstall } from '../brand/template-starters.js';
import { officialIndustry } from '../schema/industries.js';

export const STARTER_TEMPLATES = Object.freeze({ title: 'Starter templates' });

/** The industries as they were spelled when PREVIOUS_STARTERS was written (Technology, Media & Telecom was then spelled in full). */
const THEN = ['Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care',
  'Technology, Media & Telecommunications'];

/**
 * (Prompt 62) The 43 starter looks as they were from Prompt 57 until Prompt 62, frozen: the one thing Refresh compares a site's record with, to tell a
 * look nobody edited from one somebody did. Never change a row: a later retune adds its own list of rows and Refresh learns both.
 * Each row: key, industry (its place in THEN), name, primary, accent, plate, art.
 */
export const PREVIOUS_STARTERS = Object.freeze(/** @type {[string, number, string, string, string, string, string][]} */ ([
  ['consumer-bold-retail', 0, 'Bold Retail', '#B4232C', '#F2A900', 'light', 'bands'],
  ['consumer-fresh-green', 0, 'Fresh Green', '#1B6F47', '#F5C242', 'light', 'dunes'],
  ['consumer-midnight-drive', 0, 'Midnight Drive', '#1F2A44', '#E85D2F', 'dark', 'arcs'],
  ['eri-industrial-steel', 1, 'Industrial Steel', '#2F4B63', '#F59E0B', 'light', 'lattice'],
  ['eri-clean-energy', 1, 'Clean Energy', '#0B6D7C', '#92C755', 'light', 'rings'],
  ['eri-deep-earth', 1, 'Deep Earth', '#3B3A36', '#D98E04', 'dark', 'dunes'],
  ['fs-trust-navy', 2, 'Trust Navy', '#0B3A6F', '#2E9E8F', 'light', 'arcs'],
  ['fs-ledger-green', 2, 'Ledger Green', '#14634A', '#CBA427', 'light', 'lattice'],
  ['fs-slate-capital', 2, 'Slate Capital', '#1E2430', '#4FA3E0', 'dark', 'bands'],
  ['gps-civic-blue', 3, 'Civic Blue', '#1F4E8C', '#D6A31B', 'light', 'rings'],
  ['gps-public-teal', 3, 'Public Teal', '#136D71', '#EBA97D', 'light', 'bands'],
  ['gps-charcoal-service', 3, 'Charcoal Service', '#2B323B', '#6BA3D6', 'dark', 'dots'],
  ['lshc-care-blue', 4, 'Care Blue', '#0A67A3', '#31CCB9', 'light', 'dots'],
  ['lshc-clinical-green', 4, 'Clinical Green', '#176E50', '#85C652', 'light', 'arcs'],
  ['lshc-deep-science', 4, 'Deep Science', '#2A2F6B', '#9B7BE0', 'dark', 'rings'],
  ['tmt-signal-violet', 5, 'Signal Violet', '#5B3FD0', '#1ABDD2', 'light', 'dots'],
  ['tmt-electric-blue', 5, 'Electric Blue', '#1457E0', '#F69BC6', 'light', 'lattice'],
  ['tmt-night-network', 5, 'Night Network', '#12182B', '#2ED3B7', 'dark', 'arcs'],
  ['consumer-automotive', 0, 'Automotive: Open Road', '#1D2B3A', '#E4572E', 'dark', 'automotive'],
  ['consumer-retail', 0, 'Retail: High Street', '#A62639', '#F2B134', 'light', 'retail'],
  ['consumer-hospitality', 0, 'Hospitality: Evening Lobby', '#5A3E36', '#D9A441', 'dark', 'hospitality'],
  ['consumer-transport', 0, 'Transport: Route Map', '#0F5E7A', '#F28F3B', 'light', 'transport'],
  ['consumer-products', 0, 'Consumer products: Shelf Line', '#2E6D4E', '#F4A45D', 'light', 'consumer-products'],
  ['eri-energy', 1, 'Energy: Wind and Sun', '#0B6E6E', '#E8B923', 'light', 'energy'],
  ['eri-manufacturing', 1, 'Manufacturing: Shop Floor', '#35495E', '#F28C28', 'light', 'manufacturing'],
  ['eri-mining', 1, 'Mining: Deep Seam', '#3E3A35', '#C98A2B', 'dark', 'mining'],
  ['eri-utilities', 1, 'Utilities: Grid and Water', '#1B5E8A', '#61B8B7', 'light', 'utilities'],
  ['eri-chemicals', 1, 'Chemicals: Lab Bench', '#4B2E83', '#5BC0BE', 'dark', 'chemicals'],
  ['fs-banking', 2, 'Banking: Stone Columns', '#12355B', '#C9A227', 'light', 'banking'],
  ['fs-insurance', 2, 'Insurance: Safe Harbour', '#1F4D4A', '#E2A03F', 'light', 'insurance'],
  ['fs-investment-management', 2, 'Investment management: Rising Line', '#17202E', '#3FB68B', 'dark', 'investment-management'],
  ['fs-real-estate', 2, 'Real estate: City Skyline', '#7A3B2E', '#E0B15C', 'light', 'real-estate'],
  ['gps-defence', 3, 'Defence: Radar Watch', '#2B3A2F', '#B9A05A', 'dark', 'defence'],
  ['gps-justice', 3, 'Justice: Fair Scales', '#3B2F4A', '#C7A44C', 'dark', 'justice'],
  ['gps-healthcare-services', 3, 'Healthcare services: Steady Pulse', '#0F6B73', '#EE9FA2', 'light', 'healthcare-services'],
  ['gps-public-infrastructure', 3, 'Public infrastructure: Long Span', '#2D4F73', '#E9A23B', 'light', 'public-infrastructure'],
  ['lshc-pharmaceuticals', 4, 'Pharmaceuticals: Helix', '#5B2A86', '#3DBE9E', 'dark', 'pharmaceuticals'],
  ['lshc-medical-technology', 4, 'Medical technology: Clear Signal', '#0A4F8F', '#2EC4B6', 'light', 'medical-technology'],
  ['lshc-healthcare-providers', 4, 'Healthcare providers: Care Ward', '#0C6E6D', '#F2A75B', 'light', 'healthcare-providers'],
  ['tmt-tech', 5, 'Tech: Circuit Board', '#1F2A5A', '#38D5E6', 'dark', 'tech'],
  ['tmt-entertainment', 5, 'Entertainment: Spotlight', '#4A1F5E', '#F25C54', 'dark', 'entertainment'],
  ['tmt-telecom', 5, 'Telecom: Open Signal', '#0B4F9C', '#1ED0C0', 'light', 'telecom'],
  ['tmt-digital-media', 5, 'Digital media: Play Screen', '#14213D', '#FCA311', 'dark', 'digital-media'],
]).map(([key, industry, name, primary, accent, plate, art]) => Object.freeze({ key, name, industry: THEN[industry], primary, accent, plate, art })));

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

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** A count as the language guide writes it: one to nine in words, 10 and up in figures. @param {number} count */
const counted = (count) => SMALL[count] ?? String(count);
const hex = (/** @type {unknown} */ value) => (typeof value === 'string' ? value.toUpperCase() : value ?? null);
const THEME_KEYS = new Set(['primary', 'accent', 'plate', 'assets', 'art']);

/**
 * Whether a stored template is still exactly the look `starter` defines: its name, industry (an old spelling counts as the same word) and theme, and
 * nothing added to the theme (no picture, logo or other setting). @param {any} template @param {{ name: string, industry: string, primary: string, accent: string, plate: string, art: string }} starter
 */
function isLook(template, starter) {
  const theme = template.theme ?? {};
  return template.name === starter.name && officialIndustry(template.industry) === officialIndustry(starter.industry)
    && hex(theme.primary) === hex(starter.primary) && hex(theme.accent) === hex(starter.accent) && (theme.plate ?? 'light') === starter.plate
    && (theme.art ?? null) === starter.art && Object.keys(theme).every((key) => THEME_KEYS.has(key))
    && Object.values(theme.assets ?? {}).every((value) => value === null || value === undefined || value === '');
}

/**
 * (Prompt 62) Refresh starter looks: one read, then for each starter look on the site: one nobody edited (it still equals PREVIOUS_STARTERS) is
 * rewritten to the new look (name, industry, theme, a theme version up; its status and place kept); one somebody edited is kept and named; one that
 * is current already is left; one that is missing is added. An admin's own looks and the clients are never touched; a second press writes nothing.
 * Never throws for a write that fails: it stops, says how far it got, and pressing it again carries on.
 * @param {any} data
 * @param {{ onProgress?: (step: { done: number, total: number }) => void }} [options]
 * @returns {Promise<{ state: 'done' | 'stopped' | 'no-list', refreshed: number, kept: string[], added: number, current: number, custom: number, words: string }>}
 */
export async function refreshStarters(data, { onProgress = () => {} } = {}) {
  let existing;
  try {
    [existing] = await data.readLists([{ list: 'brandtemplates', top: INDEX_TOP }]);
  } catch (error) {
    if (error?.status !== 404) throw error;
    const title = data.sharePointListTitles().brandtemplates;
    return { state: 'no-list', refreshed: 0, kept: [], added: 0, current: 0, custom: 0, words: `${title} is not made yet: Show the plan, then Create (Lists). ${UNCHANGED}` };
  }
  const byKey = new Map(existing.filter((/** @type {any} */ template) => template.kind === 'Starter').map((/** @type {any} */ template) => [template.starterKey, template]));
  const custom = existing.filter((/** @type {{ kind?: string }} */ template) => template.kind !== 'Starter').length;
  const previous = new Map(PREVIOUS_STARTERS.map((starter) => [starter.key, starter]));
  /** @type {(() => Promise<unknown>)[]} */
  const writes = [];
  const kept = [];
  let current = 0;
  let refreshing = 0;
  for (const [at, starter] of STARTERS.entries()) {
    const template = byKey.get(starter.key);
    if (!template) continue;
    if (isLook(template, starter)) { current += 1; continue; }
    const then = previous.get(starter.key);
    if (!then || !isLook(template, then)) { kept.push(template.name); continue; }
    const fresh = starterTemplate(starter, template.order ?? at + 1);
    const version = (Number.isFinite(template.themeVersion) ? template.themeVersion : 1) + 1;
    refreshing += 1;
    writes.push(() => data.updateBrandTemplate(template.id, { name: fresh.name, industry: fresh.industry, kind: 'Starter', theme: fresh.theme, themeVersion: version }));
  }
  const { add } = startersToInstall(existing);
  for (const template of add) writes.push(() => data.createBrandTemplate(template));
  let done = 0;
  for (const write of writes) {
    onProgress({ done, total: writes.length });
    try {
      await write();
    } catch (error) {
      const why = error instanceof Error ? error.message : 'Unknown error.';
      return { state: 'stopped', refreshed: Math.min(done, refreshing), kept, added: Math.max(0, done - refreshing), current, custom,
        words: `Stopped after ${done} of ${looks(writes.length)}: ${why} Pressing Refresh again carries on from there.` };
    }
    done += 1;
  }
  onProgress({ done, total: writes.length });
  const parts = [];
  if (current) parts.push(`${counted(current)} already current`);
  if (refreshing) parts.push(`${counted(refreshing)} refreshed`);
  if (add.length) parts.push(`${counted(add.length)} added`);
  if (kept.length) parts.push(`${counted(kept.length)} kept because someone edited ${kept.length === 1 ? 'it' : 'them'} (${kept.join(', ')})`);
  const end = writes.length ? 'Custom templates and clients were not touched.' : UNCHANGED;
  return { state: 'done', refreshed: refreshing, kept, added: add.length, current, custom, words: `${TOTAL} starter looks: ${parts.join(', ')}. ${end}` };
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
