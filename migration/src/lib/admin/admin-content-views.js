// A client's Activities and Brand (Phase 18): the two views AdminContent.svelte draws inside a client's workspace. Since Prompt 45 the workspace's
// tab cards (lib/admin/workspace.js) are their strip and hold their addresses (#clients/<key>/activities, #clients/<key>/brand), so this list
// only names the views: the key each is drawn by, the id of its heading (where focus goes when it is opened) and the one a client opens on.
// Plain JS with JSDoc and no DOM, Svelte or requests (scripts/test-admin-content-views.js).

import { resolveClientTheme } from '../brand/client-theme.js';

/** A client's saved look in a word: its own colours, or the standard ones. @param {any} client @returns {'Standard' | 'Custom'} */
export const lookWord = (client) => (resolveClientTheme(client).source === 'default' ? 'Standard' : 'Custom');

/**
 * The views. `component` is the key the screen draws the view by; `heading` is the id of the view's heading; `isDefault` marks the view a client
 * opens on.
 * @type {readonly { id: string, label: string, component: string, heading: string, isDefault: boolean }[]}
 */
export const CONTENT_VIEWS = Object.freeze([
  Object.freeze({ id: 'activities', label: 'Activities', component: 'activities', heading: 'activities-heading', isDefault: true }),
  Object.freeze({ id: 'brand', label: 'Brand', component: 'brand', heading: 'brand-title', isDefault: false }),
]);

/** The view a client opens on. */
export const DEFAULT_VIEW = /** @type {string} */ (CONTENT_VIEWS.find((view) => view.isDefault)?.id);

/** A view by id; the default for anything else. @param {string | null | undefined} id */
export const viewById = (id) => CONTENT_VIEWS.find((view) => view.id === id) ?? /** @type {typeof CONTENT_VIEWS[number]} */ (CONTENT_VIEWS.find((view) => view.isDefault));
