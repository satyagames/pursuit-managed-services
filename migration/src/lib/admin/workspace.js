// A client's workspace (Prompt 45, design pages 5 to 17): the tab cards inside a client (Session and team, Activities, Brand, Guests & QR; Prompt 76: Session results),
// their addresses under #clients, the old addresses that land in them, and which of them a person's role draws. Plain JS, no DOM, no request:
// AdminClients.svelte draws what it says and AdminApp.svelte follows the addresses (scripts/test-admin-workspace.js).
//
// Addresses: #clients (the list), #clients/<key> (Session and team), #clients/<key>/activities[/<activityId>], #clients/<key>/brand,
// #clients/<key>/guests, and (Prompt 76) #clients/<key>/results, the client's Session results. <key> is the client's short name (its slug), or its id when it has none. Two keys stand for a client the page works
// out once the clients are read: @last (the client last opened this visit, else the live one, else the first active client by name, as the old Content tab opened) and @live (the live session's client).

import { contentModes, tabAllowed } from '../access/scope.js';
import { can, grantsOf } from '../access/can.js';

/** The tab cards, in their order. `segment` is the address after #clients/<key>/ ('' for Session and team). Prompt 52, Phase 4: the v2 design's
 * sidebar lists them (design page 17), and names two anew: Sessions & team, Brand customization. */
export const WORKSPACE_TABS = Object.freeze([
  Object.freeze({ id: 'team', label: 'Sessions & team', meaning: 'Dates, sessions and team', segment: '' }),
  Object.freeze({ id: 'activities', label: 'Activities', meaning: 'What people answer', segment: 'activities' }),
  Object.freeze({ id: 'brand', label: 'Brand customization', meaning: 'How it looks: logo, colours and fonts', segment: 'brand' }),
  Object.freeze({ id: 'guests', label: 'Guests & QR', meaning: 'Visitors and their QR codes', segment: 'guests' }),
  // (Prompt 76, S1: the client's own Session results, Results → Sessions for this client only, the last item.)
  Object.freeze({ id: 'results', label: 'Session results', meaning: 'How each session went', segment: 'results' }),
]);

export const LAST = '@last';
export const LIVE = '@live';

/** A client's key in the address. @param {{ id: string, slug?: string | null }} client */
export const clientKey = (client) => client.slug || client.id;

/** The client a key names, among those read. @template {{ id: string, slug?: string | null }} C @param {C[]} clients @param {string} key */
export const clientOfKey = (clients, key) => clients.find((client) => clientKey(client) === key) ?? clients.find((client) => client.id === key) ?? null;

/**
 * The workspace an address asks for: null when it is not a client's (the list, another tab's), else the key, the tab and an activity.
 * @param {string} hash
 * @returns {{ key: string, view: string, activity: string | null } | null}
 */
export function workspaceOfHash(hash) {
  const match = /^#clients\/([^/?]+)(?:\/([^/?]+))?(?:\/([^/?]+))?/.exec(hash);
  if (!match) return null;
  const view = WORKSPACE_TABS.find((tab) => tab.segment && tab.segment === match[2])?.id ?? 'team';
  return { key: decodeURIComponent(match[1]), view, activity: view === 'activities' && match[3] ? decodeURIComponent(match[3]) : null };
}

/**
 * The address of a client's tab (and its open activity). (Prompt 52, Phase 4) Under Activities, `session` names the session whose activities to
 * show, after the address: `?session=<id>`; (Prompt 66) under Guests & QR, the session whose guests and codes to show.
 * @param {string} key @param {string} view @param {string | null} [activity] @param {string | null} [session]
 */
export function workspaceHash(key, view, activity = null, session = null) {
  const segment = WORKSPACE_TABS.find((tab) => tab.id === view)?.segment ?? '';
  const activities = segment === 'activities';
  return `#clients/${encodeURIComponent(key)}${segment ? `/${segment}` : ''}${activities && activity ? `/${encodeURIComponent(activity)}` : ''}${(activities || segment === 'guests') && session ? `?session=${encodeURIComponent(session)}` : ''}`;
}

/** (Prompt 52, Phase 4) The session an Activities (or, Prompt 66, a Guests & QR) address names, or null. @param {string} hash */
export function sessionOfHash(hash) {
  const value = new URLSearchParams(hash.split('?')[1] ?? '').get('session');
  return value ? value : null;
}

/** The old addresses (Content and Guests and QR were top tabs until Prompt 45; People's address is #users): where each lands now. */
const OLD = Object.freeze({
  '#content': `#clients/${LAST}/activities`, '#content/activities': `#clients/${LAST}/activities`, '#sections': `#clients/${LAST}/activities`,
  '#content/brand': `#clients/${LAST}/brand`, '#guests': `#clients/${LIVE}/guests`, '#people': '#users',
});

/** Where an old address lands, or null when it is not an old one. A page number or another query is kept. @param {string} hash */
export function redirectHash(hash) {
  const [path, query] = hash.split('?');
  const to = OLD[/** @type {keyof typeof OLD} */ (path)] ?? (path.startsWith('#content/') ? `#clients/${LAST}/activities` : null);
  return to === null ? null : `${to}${query !== undefined ? `?${query}` : ''}`;
}

/** The address a screen's "open X" asks for, by the old tab names the readiness rows and notices use. @param {string} tab */
export const tabAddress = (tab) => redirectHash(`#${tab}`) ?? `#${tab}`;

/**
 * The tab cards a person's role draws for a client (no disabled tabs): Session and team with Clients' action, Activities and Brand when Content
 * shows that view (to change or to read), Guests & QR with its actions, Session results when seesClientResults says. No access (the PIN's legacy admin): all five.
 * @param {any} access @param {string} clientId @returns {string[]}
 */
export function workspaceTabsFor(access, clientId) {
  if (!access) return WORKSPACE_TABS.map((tab) => tab.id);
  const modes = contentModes(access, clientId);
  const shown = { team: tabAllowed(access, 'clients'), activities: modes.activities !== 'none', brand: modes.brand !== 'none', guests: tabAllowed(access, 'guests'), results: seesClientResults(access, clientId) };
  return WORKSPACE_TABS.filter((tab) => shown[/** @type {keyof typeof shown} */ (tab.id)]).map((tab) => tab.id);
}

/** The tab a client opens on: the one asked for when the role draws it, else the first it draws. @param {string[]} shown @param {string} asked */
export const workspaceView = (shown, asked) => (shown.includes(asked) ? asked : shown[0] ?? 'team');

/**
 * (Prompt 76, S3) Whether a person sees a client's Session results: can() says they may view results for the client, or for one of its sessions
 * they were given. No new rule and no matrix change: a session's row does not cover its whole client (can.js covers()), so can() is asked for the
 * client, then for each of the client's sessions the person holds. A period (Leadership's, given on People) is not a team row of the client: such a
 * person keeps Results → Sessions. No access (the PIN's legacy admin): yes.
 * @param {any} access @param {string} clientId @param {{ now?: Date }} [options]
 */
export function seesClientResults(access, clientId, options) {
  if (!access) return true;
  if (can(access, 'results.view', { clientId }, options)) return true;
  return grantsOf(access, options).some((grant) => grant.scopeType === 'session' && grant.clientId === clientId && can(access, 'results.view', { clientId, sessionId: grant.sessionId }, options));
}

/**
 * (Prompt 76) Whether a person sees some client's Session results through a row on that client or one of its sessions: the Clients tab shows for
 * them (a Leadership team member has no other item in a workspace). @param {any} access @param {{ now?: Date }} [options]
 */
export const seesAnyClientResults = (access, options) => grantsOf(access, options)
  .some((grant) => (grant.scopeType === 'client' || grant.scopeType === 'session') && Boolean(grant.clientId) && seesClientResults(access, grant.clientId, options));
