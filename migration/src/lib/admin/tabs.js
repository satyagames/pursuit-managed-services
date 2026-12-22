// The admin page's tabs (Prompt 44; four since Prompt 45, five since Prompt 54's Templates): the one list of them. Each tab's id (its address, `#<id>`), its label, the role
// matrix's screens it holds (TAB_ACTIONS in lib/access/scope.js: a tab shows when the person may at least look at one of them), and its place in
// the bar, the Menu and "the first tab a person sees". AdminApp.svelte draws the bar, the Menu and the panel from it,
// and lib/admin/router.ts reads addresses by it. Plain data and JSDoc, no DOM, no request; the participant page never imports it.
//
// What is not here, and why: the screen each tab shows. lib/admin is a lower layer than the screens (scripts/test-boundaries.js), so the panel
// is chosen in AdminApp.svelte by the tab's id, and scripts/test-admin-router.js holds every tab to a panel there.

import { tabAllowed } from '../access/scope.js';
import { seesAnyClientResults } from './workspace.js';

/**
 * The tabs in the bar's order (Prompt 45: four, words only). `screens` are the role matrix's screens (TAB_ACTIONS) a tab holds: Clients holds
 * the clients' list and each client's workspace, whose tabs were the Content and Guests and QR tabs until Prompt 45 (lib/admin/workspace.js),
 * so it shows for whoever may open any of the three. `legacy` says whether the PIN's legacy admin, who has no access read, sees it.
 * Templates (Prompt 54) is the library of industry looks, for whoever keeps it; the legacy admin does not see it.
 * @typedef {'today' | 'clients' | 'results' | 'templates' | 'users'} TabId
 * @type {readonly { id: TabId, title: string, screens: readonly string[], legacy: boolean }[]}
 */
export const ADMIN_TABS = Object.freeze([
  Object.freeze({ id: 'today', title: 'Today', screens: Object.freeze(['today']), legacy: true }),
  Object.freeze({ id: 'clients', title: 'Clients', screens: Object.freeze(['clients', 'content', 'guests']), legacy: true }),
  Object.freeze({ id: 'results', title: 'Results', screens: Object.freeze(['results']), legacy: true }),
  Object.freeze({ id: 'templates', title: 'Templates', screens: Object.freeze(['templates']), legacy: false }),
  Object.freeze({ id: 'users', title: 'People', screens: Object.freeze(['users']), legacy: false }),
]);

/**
 * Whether a person's role opens a tab: any of its screens. (Prompt 76, S3: Clients also opens for a team row of a client, or of its sessions, whose
 * role may view results there: a Leadership one, whose only item in the workspace is that client's Session results. The page does not open on it:
 * lib/admin/router.ts openingScreen.) @param {any} access @param {string} id
 */
export const tabShown = (access, id) => (ADMIN_TABS.find((tab) => tab.id === id)?.screens ?? [id]).some((screen) => tabAllowed(access, screen))
  || (id === 'clients' && seesAnyClientResults(access));

/** The tabs a person's role opens, in the bar's order. @param {any} access */
export const tabsShown = (access) => ADMIN_TABS.filter((tab) => tabShown(access, tab.id));

/** The tab a page with no address, and no tab it may open, falls back to. */
export const DEFAULT_TAB = 'today';

/** The tabs shown before an access is read (the PIN's legacy admin): all but People, as before. */
export const legacyTabs = () => ADMIN_TABS.filter((tab) => tab.legacy);
