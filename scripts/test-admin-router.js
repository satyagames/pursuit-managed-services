// Prompt 44, rewritten for Prompt 45's four tabs: the admin page's addresses (migration/src/lib/admin/router.ts) and its one list of tabs
// (lib/admin/tabs.js).
//   1. The router reads and writes the addresses (#today, #clients and a client's workspace, #results, #users, the QR sheet, the Live display and
//      the wall); every old address (#content, #content/brand, #sections, #guests, #people) lands where its screen is now; a screen the role does
//      not open is held to the first tab shown, as before.
//   2. The four tabs hold the role matrix's screens, so the same people reach the same screens as before (Leadership: Results only), and
//      AdminApp.svelte has no list of its own, a panel for every tab, and no hash parsing of its own.
// Run: node --test scripts/test-admin-router.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformWithEsbuild } from 'vite';
import { ADMIN_TABS, DEFAULT_TAB, legacyTabs, tabShown, tabsShown } from '../migration/src/lib/admin/tabs.js';
import { TAB_ACTIONS, firstTab, tabAllowed, tabsFor } from '../migration/src/lib/access/scope.js';
import { seesAnyClientResults } from '../migration/src/lib/admin/workspace.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTER = path.join(ROOT, 'migration/src/lib/admin/router.ts');

/** Loads router.ts in Node: esbuild strips its types, and its relative imports are pointed at the files they name. */
async function loadRouter() {
  const source = await readFile(ROUTER, 'utf8');
  const { code } = await transformWithEsbuild(source, 'router.ts', { loader: 'ts', format: 'esm' });
  const pointed = code.replace(/from\s+['"](\.[^'"]+)['"]/g, (_, spec) => `from '${pathToFileURL(path.resolve(path.dirname(ROUTER), spec)).href}'`);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pms-router-'));
  const file = path.join(dir, 'router.mjs');
  await writeFile(file, pointed);
  return import(pathToFileURL(file).href);
}

const router = await loadRouter();
const ids = (tabs) => tabs.map((tab) => tab.id);

// (The access shape of scripts/test-scope.js.)
export const accessOf = (role, scopeType = 'global', more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
  assignments: [{ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more }],
});

describe('the admin page\'s tabs (lib/admin/tabs.js, Prompt 45)', () => {
  // (Prompt 54: Templates is the fifth, between Results and People; whoever may not keep templates sees the four as before.)
  it('are the design\'s four and Templates, in order, with their words and no icons', () => {
    assert.deepEqual(ADMIN_TABS.map(({ id, title }) => [id, title]), [['today', 'Today'], ['clients', 'Clients'], ['results', 'Results'], ['templates', 'Templates'], ['users', 'People']]);
    for (const tab of ADMIN_TABS) assert.equal('icon' in tab, false, `${tab.id}: words only`);
    assert.equal(DEFAULT_TAB, 'today');
    assert.deepEqual(ids(legacyTabs()), ['today', 'clients', 'results'], 'the PIN\'s legacy admin: all but People, as before, and no Templates');
  });

  it('hold the role matrix\'s screens (TAB_ACTIONS), each screen in exactly one tab; Clients holds the old Content and Guests and QR', () => {
    assert.deepEqual(ADMIN_TABS.flatMap((tab) => tab.screens).sort(), Object.keys(TAB_ACTIONS).sort());
    assert.deepEqual(ADMIN_TABS.find((tab) => tab.id === 'clients').screens, ['clients', 'content', 'guests']);
  });

  it('show for a role exactly when it may open one of the tab\'s screens: the same people reach the same screens as before', () => {
    const roles = [['Super admin'], ['Admin'], ['Producer', 'client', { clientId: 'acme' }], ['Designer', 'client', { clientId: 'acme' }], ['Leadership', 'client', { clientId: 'acme' }]];
    for (const [role, scope, more] of roles) {
      const access = accessOf(role, scope, more);
      const before = ids(tabsFor(access, Object.keys(TAB_ACTIONS).map((id) => ({ id }))));
      const now = ids(tabsShown(access));
      // (Prompt 76, S3: Clients also shows for a team row of a client or of its sessions whose role may view results there, a Leadership one,
      // whose only item in the workspace is that client's Session results. Every other tab, and every other role, as before.)
      for (const tab of ADMIN_TABS) assert.equal(now.includes(tab.id), tab.screens.some((screen) => before.includes(screen)) || (tab.id === 'clients' && seesAnyClientResults(access)), `${role}: ${tab.id}`);
      assert.equal(tabShown(access, 'clients'), now.includes('clients'));
    }
    assert.deepEqual(ids(tabsShown(accessOf('Super admin'))), ['today', 'clients', 'results', 'templates', 'users']);
    assert.deepEqual(ids(tabsShown(accessOf('Admin'))), ['clients', 'templates', 'users'], 'an Admin keeps templates too (Prompt 54)');
    assert.deepEqual(ids(tabsShown(accessOf('Producer', 'client', { clientId: 'acme' }))), ['today', 'clients', 'results']);
    assert.deepEqual(ids(tabsShown(accessOf('Designer', 'client', { clientId: 'acme' }))), ['clients']);
    assert.deepEqual(ids(tabsShown(accessOf('Leadership', 'client', { clientId: 'acme' }))), ['clients', 'results'], 'Leadership on a client: its Session results in Clients (Prompt 76), and Results');
    assert.deepEqual(ids(tabsShown(accessOf('Leadership', 'session', { clientId: 'acme', sessionId: 's1' }))), ['clients', 'results'], 'Leadership on one session too');
    assert.deepEqual(ids(tabsShown(accessOf('Leadership', 'period', { periodFrom: '2026-09-01', periodTo: '2026-12-31' }))), ['results'], 'Leadership for a period: Results only, as before');
    assert.equal(firstTab(accessOf('Leadership', 'client', { clientId: 'acme' }), ADMIN_TABS.map(({ id }) => ({ id: id === 'clients' ? 'content' : id }))), 'results');
  });

  it('a Leadership team member still opens on Results: Clients shown only for a client\'s Session results is not where the page opens (Prompt 76)', () => {
    const leader = accessOf('Leadership', 'client', { clientId: 'acme' });
    const allowed = (tab) => tabAllowed(leader, tab);
    assert.equal(router.openingScreen('', tabsShown(leader), allowed).tab, 'results', 'no address: Results, as before');
    assert.equal(router.openingScreen('#today', tabsShown(leader), allowed).tab, 'results', 'a tab it does not have: Results');
    assert.equal(router.openingScreen('#clients/acme/results', tabsShown(leader), allowed).tab, 'clients', 'a deep link to the item opens it');
    // (Everybody else opens where they always did.)
    for (const [role, scope, more] of [['Super admin'], ['Admin'], ['Producer', 'client', { clientId: 'acme' }], ['Designer', 'client', { clientId: 'acme' }]]) {
      const access = accessOf(role, scope, more);
      assert.equal(router.openingScreen('', tabsShown(access), (tab) => tabAllowed(access, tab)).tab, tabsShown(access)[0].id, role);
    }
  });

  it('are AdminApp.svelte\'s: it has no list of its own, draws a panel for every tab, and reads addresses only through the router', async () => {
    const app = await readFile(path.join(ROOT, 'migration/src/AdminApp.svelte'), 'utf8');
    assert.match(app, /import \{[^}]*ADMIN_TABS[^}]*\} from '\.\/lib\/admin\/tabs\.js'/);
    assert.match(app, /from '\.\/lib\/admin\/router\.js'/);
    assert.doesNotMatch(app, /title: '(Today|Clients|Content|Guests and QR|Results|People)'/, 'no tab written out in AdminApp.svelte');
    assert.doesNotMatch(app, /wallOfHash|liveDisplayOfHash|viewOfHash|workspaceOfHash|'#print-guests'/, 'no address read or written out in AdminApp.svelte');
    for (const tab of ADMIN_TABS) assert.match(app, new RegExp(`activeTab === '${tab.id}'`), `a panel for ${tab.id}`);
    assert.doesNotMatch(app, /activeTab === '(content|guests)'/, 'no Content or Guests and QR tab');
  });
});

describe('the admin page\'s addresses (lib/admin/router.ts, Prompt 45)', () => {
  const all = ADMIN_TABS;
  const noPeople = legacyTabs();

  it('reads a tab from its address; a client\'s workspace is Clients\'; every old address lands where its screen is now', () => {
    for (const tab of all) assert.equal(router.tabOfHash(`#${tab.id}`, all), tab.id);
    for (const hash of ['#clients/kroger', '#clients/kroger/activities', '#clients/kroger/activities/s1', '#clients/kroger/brand', '#clients/kroger/guests', '#clients/kroger/results', '#clients/kroger/results?page=2']) {
      assert.equal(router.tabOfHash(hash, all), 'clients', hash);
    }
    for (const hash of ['#content', '#content/activities', '#content/brand', '#sections', '#content/nothing', '#guests']) assert.equal(router.tabOfHash(hash, all), 'clients', hash);
    assert.equal(router.tabOfHash('#people', all), 'users', '#people is People');
    assert.equal(router.tabOfHash('#results?x=1', all), 'results', 'a query after the tab is ignored');
    assert.equal(router.tabOfHash('#users', noPeople), null, 'a tab not shown is not followed');
    assert.equal(router.tabOfHash('#live-display', all), null);
    assert.equal(router.tabOfHash('', all), null);
  });

  it('writes a tab\'s address', () => {
    assert.equal(router.hashOfTab('today'), '#today');
    assert.equal(router.hashOfTab('clients'), '#clients');
    assert.equal(router.hashOfTab('users'), '#users');
  });

  it('reads and writes the Live display and the wall', () => {
    assert.deepEqual(router.liveOfHash('#live-display'), { sessionId: '', wall: false });
    assert.deepEqual(router.liveOfHash('#live-display/kroger-2026-10-20'), { sessionId: 'kroger-2026-10-20', wall: false });
    assert.deepEqual(router.liveOfHash('#live-display/kroger-2026-10-20/wall'), { sessionId: 'kroger-2026-10-20', wall: true });
    assert.equal(router.liveOfHash('#results'), null);
    assert.equal(router.liveHash('kroger-2026-10-20', false), '#live-display/kroger-2026-10-20');
    assert.equal(router.liveHash('kroger-2026-10-20', true), '#live-display/kroger-2026-10-20/wall');
    assert.equal(router.liveHash('', false), '#live-display');
    assert.equal(router.PRINT_HASH, '#print-guests');
  });

  it('opens the shell where the address says, and holds a screen the role does not open to the first tab shown', () => {
    const yes = () => true;
    assert.deepEqual(router.openingScreen('#print-guests', all, yes), { tab: 'clients', printing: true, liveDisplay: null, wall: false });
    assert.deepEqual(router.openingScreen('#live-display/s1/wall', all, yes), { tab: 'results', printing: false, liveDisplay: 's1', wall: true });
    assert.deepEqual(router.openingScreen('#content/brand', all, yes), { tab: 'clients', printing: false, liveDisplay: null, wall: false });
    assert.deepEqual(router.openingScreen('#guests', all, yes), { tab: 'clients', printing: false, liveDisplay: null, wall: false });
    assert.deepEqual(router.openingScreen('#nothing', all, yes), { tab: 'today', printing: false, liveDisplay: null, wall: false });
    const resultsOnly = [{ id: 'results' }];
    const only = (tab) => tab === 'results';
    assert.deepEqual(router.openingScreen('#print-guests', resultsOnly, only), { tab: 'results', printing: false, liveDisplay: null, wall: false }, 'no QR sheet without Guests');
    assert.deepEqual(router.openingScreen('#guests', resultsOnly, only), { tab: 'results', printing: false, liveDisplay: null, wall: false }, 'no workspace without Clients');
    const clientsOnly = [{ id: 'clients' }];
    assert.deepEqual(router.openingScreen('#live-display/s1', clientsOnly, (tab) => tab === 'content'), { tab: 'clients', printing: false, liveDisplay: null, wall: false }, 'no Live display without Results');
    assert.deepEqual(router.openingScreen('#print-guests', all, null), { tab: 'clients', printing: true, liveDisplay: null, wall: false }, 'no access to ask: as the address says');
    assert.equal(router.openingScreen('', [], yes).tab, 'today', 'no tab at all: Today');
  });

  it('moves along the bar with the arrows, Home and End, wrapping', () => {
    assert.equal(router.tabKeyTarget('ArrowRight', 3, 4), 0);
    assert.equal(router.tabKeyTarget('ArrowLeft', 0, 4), 3);
    assert.equal(router.tabKeyTarget('ArrowRight', 1, 4), 2);
    assert.equal(router.tabKeyTarget('Home', 3, 4), 0);
    assert.equal(router.tabKeyTarget('End', 1, 4), 3);
    assert.equal(router.tabKeyTarget('Enter', 1, 4), null);
    // (Prompt 52, Phase 4: a client's workspace lists its tabs down a sidebar, so there the up and down arrows move, and left and right do not.)
    assert.equal(router.tabKeyTarget('ArrowDown', 3, 4, true), 0);
    assert.equal(router.tabKeyTarget('ArrowUp', 0, 4, true), 3);
    assert.equal(router.tabKeyTarget('ArrowRight', 0, 4, true), null);
    assert.equal(router.tabKeyTarget('ArrowDown', 0, 4), null, 'a row of tabs keeps left and right');
  });
});
