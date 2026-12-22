// The admin page's addresses (Prompt 44; Prompt 45's four tabs): pure functions that read a hash, write one, and hold a screen to what the
// person's role opens. The addresses: `#today`, `#clients` and a client's workspace `#clients/<key>[/activities|/brand|/guests]`
// (lib/admin/workspace.js), `#results`, `#templates` and one template `#templates/<id>` (lib/admin/templates-list.js), `#users`, the guest QR sheet `#print-guests` (Prompt 66: `?session=<id>`, the session Guests & QR showed), the Live display `#live-display` and `#live-display/<id>`,
// and the wall `#live-display/<id>/wall`. The old `#content`, `#content/brand`, `#sections`, `#guests` and `#people` land where their screens
// are now (redirectHash). No DOM, no history, no request: AdminApp.svelte keeps the wiring (when to read, when to write the address).

import { liveDisplayHash, liveDisplayOfHash } from '../common/admin-address.js';
import { wallHash, wallOfHash } from './live-wall.js';
import { redirectHash, workspaceOfHash } from './workspace.js';
import { DEFAULT_TAB } from './tabs.js';

/** The address of the guest QR sheet: a view of the page, not a tab; Back returns to the live client's Guests & QR. */
export const PRINT_HASH = '#print-guests';

/** The Live display an address asks for, and whether it is the wall; null when the address is not the Live display's. */
export function liveOfHash(hash: string): { sessionId: string; wall: boolean } | null {
  const wall = wallOfHash(hash);
  if (wall !== null) return { sessionId: wall, wall: true };
  const live = liveDisplayOfHash(hash);
  return live === null ? null : { sessionId: live, wall: false };
}

/** The address of the Live display for a session ('' for whichever is live), as the wall or not. */
export const liveHash = (sessionId: string, wall: boolean) => (wall ? wallHash(sessionId) : liveDisplayHash(sessionId));

/** The tab an address names, among the tabs shown (a client's workspace is Clients'); null for any other address. */
export function tabOfHash<T extends string>(hash: string, shown: readonly { id: T }[]): T | null {
  const path = (redirectHash(hash) ?? hash).split('?')[0];
  const id = workspaceOfHash(path) ? 'clients' : path.startsWith('#templates/') ? 'templates' : path.slice(1);
  return shown.find((tab) => tab.id === id)?.id ?? null;
}

/** The address of a tab. */
export const hashOfTab = (tab: string) => `#${tab}`;

export type Screen<T extends string> = { tab: T | string; printing: boolean; liveDisplay: string | null; wall: boolean };

/**
 * Where the shell opens for an address: the QR sheet, the Live display (a view of Results), or a tab. An address for a screen the role does not
 * open is not followed (`allowed(tab)` says whether the role opens a tab; null when there is no access to ask): the first tab shown instead,
 * (Prompt 76) the first whose own screen the role opens: Clients, shown to a Leadership team member only for a client's Session results, is not
 * where their page opens (Results is, as before). Everyone else's first such tab is their first tab shown.
 */
export function openingScreen<T extends string>(hash: string, shown: readonly { id: T }[], allowed: ((tab: string) => boolean) | null): Screen<T> {
  let printing = hash.split('?')[0] === PRINT_HASH;
  const view = liveOfHash(hash);
  let liveDisplay = view?.sessionId ?? null;
  let wall = view?.wall ?? false;
  if (printing && allowed && !allowed('guests')) printing = false;
  hash = redirectHash(hash) ?? hash;
  if (liveDisplay !== null && allowed && !allowed('results')) { liveDisplay = null; wall = false; }
  const tab = printing ? 'clients' : liveDisplay !== null ? 'results' : tabOfHash(hash, shown) ?? (allowed ? shown.find((each) => allowed(each.id)) : undefined)?.id ?? shown[0]?.id ?? DEFAULT_TAB;
  return { tab, printing, liveDisplay, wall };
}

/** The tab an arrow, Home or End moves to in the bar (Left and Right wrap); null for any other key. */
export function tabKeyTarget(key: string, index: number, count: number, vertical = false): number | null {
  // (Prompt 52, Phase 4: tabs listed down a sidebar, a client's workspace's, move with the up and down arrows instead.)
  if (key === (vertical ? 'ArrowDown' : 'ArrowRight')) return (index + 1) % count;
  if (key === (vertical ? 'ArrowUp' : 'ArrowLeft')) return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
