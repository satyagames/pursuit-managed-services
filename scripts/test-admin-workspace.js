// Prompt 45: a client's workspace (migration/src/lib/admin/workspace.js): the four tab cards inside a client, their addresses under #clients,
// the old addresses that land in them, and which tabs a role draws (no disabled tabs). Also: no admin source builds an old address any more.
// Run: node --test scripts/test-admin-workspace.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LAST, LIVE, WORKSPACE_TABS, clientKey, clientOfKey, redirectHash, sessionOfHash, tabAddress, workspaceHash, workspaceOfHash, workspaceTabsFor, workspaceView,
} from '../migration/src/lib/admin/workspace.js';
import { contentModes, tabAllowed } from '../migration/src/lib/access/scope.js';
import { can } from '../migration/src/lib/access/can.js';
import { MATRIX } from '../migration/src/lib/access/access-matrix.js';
import * as workspace from '../migration/src/lib/admin/workspace.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const accessOf = (role, scopeType = 'global', more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
  assignments: [{ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more }],
});

describe('a client\'s workspace tabs (Prompt 45, design pages 5 and 6)', () => {
  it('are the design\'s four and Session results last, in its order, with the words the code writes (D5: no placeholder copy)', () => {
    assert.deepEqual(WORKSPACE_TABS.map(({ id, label, meaning }) => [id, label, meaning]), [
      // (Prompt 52, Phase 4: the v2 design's sidebar names two of them anew, design page 17.)
      ['team', 'Sessions & team', 'Dates, sessions and team'], ['activities', 'Activities', 'What people answer'],
      ['brand', 'Brand customization', 'How it looks: logo, colours and fonts'], ['guests', 'Guests & QR', 'Visitors and their QR codes'],
      // (Prompt 76, S1: the client's own Session results, the last item.)
      ['results', 'Session results', 'How each session went'],
    ]);
    assert.equal(workspaceHash('dominos', 'results'), '#clients/dominos/results');
    assert.deepEqual(workspaceOfHash('#clients/dominos/results'), { key: 'dominos', view: 'results', activity: null });
    assert.deepEqual(workspaceOfHash('#clients/dominos/results?page=2'), { key: 'dominos', view: 'results', activity: null }, 'a page of the list');
    assert.equal(workspaceHash('dominos', 'results', 'x', 's-1'), '#clients/dominos/results', 'no activity or session under Session results');
    for (const tab of WORKSPACE_TABS) assert.doesNotMatch(`${tab.label} ${tab.meaning}`, /Lorem|ipsum|Customization| {2}/, tab.id);
  });

  it('read and write their addresses, round trip, with the client\'s short name or its id', () => {
    assert.equal(clientKey({ id: 'c1', slug: 'kroger' }), 'kroger');
    assert.equal(clientKey({ id: 'c1', slug: '' }), 'c1');
    for (const tab of WORKSPACE_TABS) assert.deepEqual(workspaceOfHash(workspaceHash('kroger', tab.id)), { key: 'kroger', view: tab.id, activity: null }, tab.id);
    assert.equal(workspaceHash('kroger', 'team'), '#clients/kroger');
    assert.equal(workspaceHash('kroger', 'activities', 's-9'), '#clients/kroger/activities/s-9');
    assert.deepEqual(workspaceOfHash('#clients/kroger/activities/s-9'), { key: 'kroger', view: 'activities', activity: 's-9' });
    assert.equal(workspaceHash('kroger', 'brand', 's-9'), '#clients/kroger/brand', 'an activity only under Activities');
    assert.deepEqual(workspaceOfHash('#clients/kroger/nothing'), { key: 'kroger', view: 'team', activity: null }, 'an unknown tab: Session and team');
    assert.equal(workspaceOfHash('#clients'), null, 'the list');
    // (Prompt 52, Phase 4: a session's View activities names the session after the address; the tab and the activity read as before.)
    assert.equal(workspaceHash('kroger', 'activities', null, 'kroger-2026-10-29-0930'), '#clients/kroger/activities?session=kroger-2026-10-29-0930');
    assert.deepEqual(workspaceOfHash('#clients/kroger/activities?session=s-1'), { key: 'kroger', view: 'activities', activity: null });
    assert.equal(sessionOfHash('#clients/kroger/activities?session=s%201'), 's 1');
    assert.equal(sessionOfHash('#clients/kroger/activities'), null);
    assert.equal(workspaceHash('kroger', 'team', null, 's-1'), '#clients/kroger', 'a session only under Activities');
    assert.equal(workspaceOfHash('#clients?page=2'), null);
    assert.equal(workspaceOfHash('#today'), null);
    assert.deepEqual(clientOfKey([{ id: 'c1', slug: 'kroger' }, { id: 'c2' }], 'kroger'), { id: 'c1', slug: 'kroger' });
    assert.deepEqual(clientOfKey([{ id: 'c1', slug: 'kroger' }, { id: 'c2' }], 'c2'), { id: 'c2' });
    assert.equal(clientOfKey([{ id: 'c1', slug: 'kroger' }], 'nobody'), null);
  });

  it('take every old address to where its screen is now (D4), keeping a query', () => {
    assert.equal(redirectHash('#content'), `#clients/${LAST}/activities`);
    assert.equal(redirectHash('#content/activities'), `#clients/${LAST}/activities`);
    assert.equal(redirectHash('#sections'), `#clients/${LAST}/activities`);
    assert.equal(redirectHash('#content/nothing'), `#clients/${LAST}/activities`);
    assert.equal(redirectHash('#content/brand'), `#clients/${LAST}/brand`);
    assert.equal(redirectHash('#guests'), `#clients/${LIVE}/guests`);
    assert.equal(redirectHash('#people'), '#users');
    assert.equal(redirectHash('#people?page=2'), '#users?page=2');
    for (const hash of ['#today', '#clients', '#clients/kroger', '#results', '#users', '#live-display', '#print-guests', '']) assert.equal(redirectHash(hash), null, hash);
    assert.equal(tabAddress('content'), `#clients/${LAST}/activities`, 'a readiness row\'s "Open Activities"');
    assert.equal(tabAddress('guests'), `#clients/${LIVE}/guests`);
    assert.equal(tabAddress('today'), '#today');
  });

  it('are drawn for a role from can() and the access matrix, the same reach as the old tabs (no disabled tabs)', () => {
    const acme = 'acme';
    const cases = [
      ['Super admin', 'global', {}, ['team', 'activities', 'brand', 'guests', 'results']],
      ['Admin', 'global', {}, null],
      ['Producer', 'client', { clientId: acme }, null],
      ['Designer', 'client', { clientId: acme }, null],
      // (Prompt 76, the owner, 22 Dec 2026: Leadership sees results on Results; nothing of a client's workspace.)
      ['Leadership', 'client', { clientId: acme }, []],
    ];
    for (const [role, scope, more, expected] of cases) {
      const access = accessOf(role, scope, more);
      const modes = contentModes(access, acme);
      const before = { team: tabAllowed(access, 'clients'), activities: modes.activities !== 'none', brand: modes.brand !== 'none', guests: tabAllowed(access, 'guests'),
        results: can(access, 'results.view', { clientId: acme }) && ['clients', 'content', 'guests'].some((screen) => tabAllowed(access, screen)) };
      const shown = workspaceTabsFor(access, acme);
      assert.deepEqual(shown, WORKSPACE_TABS.map((tab) => tab.id).filter((id) => before[id]), role);
      if (expected) assert.deepEqual(shown, expected, role);
    }
    assert.ok(!workspaceTabsFor(accessOf('Designer', 'client', { clientId: acme }), acme).includes('team'), 'Designer: no Session and team');
    assert.ok(workspaceTabsFor(accessOf('Designer', 'client', { clientId: acme }), acme).includes('brand'), 'Designer: Brand');
    assert.ok(workspaceTabsFor(accessOf('Producer', 'client', { clientId: acme }), acme).includes('guests'), 'Producer: Guests & QR');
    assert.deepEqual(workspaceTabsFor(null, acme), ['team', 'activities', 'brand', 'guests', 'results'], 'the PIN\'s legacy admin: all five');
    assert.equal(workspaceView(['activities', 'brand'], 'team'), 'activities', 'a tab the role does not draw opens the first it does');
    assert.equal(workspaceView(['team', 'brand'], 'brand'), 'brand');
  });
});

// Prompt 76, S3: who sees a client's Session results. No new switch, no matrix change: the item is drawn when can() says the person may view
// results for the client, or for one of its sessions they were given (a session's row does not cover its whole client, can.js covers()), and the
// person already works in a client's workspace (one of the Clients tab's own screens). The owner, 22 Dec 2026: Producers only (and Super admins):
// Leadership sees the same on Results, and keeps no Clients tab. A
// person who types its address without that access opens the first item they do have (workspaceView), as every other item; one who cannot read the
// client at all is not given it (clientOfKey finds nothing among the clients they may read), and the read guard refuses its sessions.
describe('who sees a client\'s Session results (Prompt 76, S3)', () => {
  const dominos = 'c-dominos';
  const kroger = 'c-kroger';
  const row = (role, scopeType, more = {}) => ({ id: `x|${role}|${scopeType}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more });
  const person = (rows, status = 'Active') => ({ person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status }, assignments: rows });
  const people = {
    'Super admin': person([row('Super admin', 'global')]),
    Admin: person([row('Admin', 'global')]),
    'Producer, whole client': person([row('Producer', 'client', { clientId: dominos })]),
    'Producer, one session': person([row('Producer', 'session', { clientId: dominos, sessionId: 'dominos-2026-10-01-0930' })]),
    Designer: person([row('Designer', 'client', { clientId: dominos })]),
    'Leadership, whole client': person([row('Leadership', 'client', { clientId: dominos })]),
    'Leadership, one session': person([row('Leadership', 'session', { clientId: dominos, sessionId: 'dominos-2026-10-01-0930' })]),
    'Producer of another client': person([row('Producer', 'client', { clientId: kroger })]),
    'Disabled Producer': person([row('Producer', 'client', { clientId: dominos })], 'Disabled'),
    'Admin given Producer on the client': person([row('Admin', 'global'), row('Producer', 'client', { clientId: dominos })]),
    'Leadership for a period': person([row('Leadership', 'period', { periodFrom: '2026-09-01', periodTo: '2026-12-31' })]),
  };
  const expected = {
    'Super admin': true, Admin: false, 'Producer, whole client': true, 'Producer, one session': true, Designer: false, 'Leadership, whole client': false,
    'Leadership, one session': false, 'Producer of another client': false, 'Disabled Producer': false, 'Admin given Producer on the client': true,
    // (Not a team row of the client: a period is given on People. The safe default: Results → Sessions, as today; an open question in the PR.)
    'Leadership for a period': false,
  };

  it('the matrix is as it was: results.view for Super admin, Producer and Leadership', () => {
    assert.deepEqual({ ...MATRIX['results.view'] }, { 'Super admin': 'yes', Admin: 'no', Producer: 'yes', Designer: 'no', Leadership: 'yes' });
  });

  it('the client\'s menu has the item for exactly these people', () => {
    assert.equal(typeof workspace.seesClientResults, 'function');
    for (const [who, access] of Object.entries(people)) {
      assert.equal(workspace.seesClientResults(access, dominos), expected[who], who);
      assert.equal(workspaceTabsFor(access, dominos).includes('results'), expected[who], `${who}: the menu`);
    }
    assert.equal(workspace.seesClientResults(null, dominos), true, 'the PIN\'s legacy admin, who has no access read');
    assert.equal(workspace.seesClientResults(people['Producer, whole client'], kroger), false, 'not another client\'s');
    assert.equal(workspace.seesClientResults(people['Producer, one session'], kroger), false);
    assert.equal(workspace.seesClientResults(people['Producer of another client'], kroger), true, 'their own client');
  });

  it('it is the last item; a Leadership person has no item of the workspace, and no Clients tab to reach it by', async () => {
    const { tabShown } = await import('../migration/src/lib/admin/tabs.js');
    assert.equal(workspaceTabsFor(people['Super admin'], dominos).at(-1), 'results');
    assert.equal(workspaceTabsFor(people['Producer, one session'], dominos).at(-1), 'results');
    assert.deepEqual(workspaceTabsFor(people['Leadership, whole client'], dominos), []);
    assert.deepEqual(workspaceTabsFor(people['Leadership, one session'], dominos), []);
    assert.equal(tabShown(people['Leadership, whole client'], 'clients'), false, 'Results only, as before');
    assert.equal(tabShown(people['Leadership, whole client'], 'results'), true);
  });

  it('typed without access, its address opens the first item the person has, never the results', () => {
    assert.equal(workspaceView(workspaceTabsFor(people.Admin, dominos), workspaceOfHash('#clients/dominos/results').view), 'team', 'an Admin: Sessions & team');
    assert.equal(workspaceView(workspaceTabsFor(people.Designer, dominos), 'results'), 'activities', 'a Designer: Activities');
    assert.equal(workspaceView(workspaceTabsFor(people['Producer, whole client'], dominos), 'results'), 'results');
  });
});

// Prompt 76, Phase 3: what a client's Session results reads, and what it lists. The reads name only this client (one list in one $batch, never
// more than Results → Sessions reads for the same sessions); the sessions kept are Results' own rule (sessionsFor) over them, then this client's.
// The read guard (lib/access/owners.js mayRead, which guard.read asks before every read) needs no new rule: it lets these reads through and
// refuses another client's.
describe('a client\'s Session results: its reads and its list (Prompt 76, Phase 3)', () => {
  const dominos = 'c-dominos';
  const kroger = 'c-kroger';
  const held = 'dominos-2026-10-01-0930';
  const row = (role, scopeType, more = {}) => ({ id: `x|${role}|${scopeType}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more });
  const person = (rows) => ({ person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: rows });
  const SESSIONS = [
    { id: held, clientId: dominos, date: '2026-10-01', status: 'completed' },
    { id: 'dominos-2026-11-12-1400', clientId: dominos, date: '2026-11-12', status: 'completed' },
    { id: 'dominos-2026-12-03-0900', clientId: dominos, date: '2026-12-03', status: 'active' },
    { id: 'kroger-2026-11-20-1000', clientId: kroger, date: '2026-11-20', status: 'completed' },
  ];
  /** The list as SharePoint would answer a read: the rows its where names (a value or any of an array's). */
  const answer = ({ list, where = {} }) => (list !== 'sessions' ? [] : SESSIONS.filter((each) => Object.entries(where).every(([key, value]) => [value].flat().includes(each[key]))));
  /** What the client's view lists: its reads, answered, through the guard's check, then the one rule. */
  const listed = async (access) => {
    const { clientSessionReads, clientSessionsFrom, reachOf } = await import('../migration/src/lib/access/scope.js');
    const { mayRead, newOwners } = await import('../migration/src/lib/access/owners.js');
    const reads = clientSessionReads(reachOf(access), dominos);
    for (const read of reads) assert.ok(mayRead(newOwners(), access, read.list, read.where), `the guard lets ${JSON.stringify(read)} through`);
    const { newestFirst } = await import('../migration/src/lib/admin/admin-results.js');
    return newestFirst(clientSessionsFrom(access, dominos, reads.flatMap(answer)).map((session) => ({ session })), (each) => each).map((each) => each.session.id);
  };

  it('reads one list, of this client only: no read of the clients, none of another client', async () => {
    const { clientSessionReads, reachOf } = await import('../migration/src/lib/access/scope.js');
    assert.deepEqual(clientSessionReads(reachOf(person([row('Super admin', 'global')])), dominos), [{ list: 'sessions', where: { clientId: [dominos] } }], 'a global role: by the client');
    assert.deepEqual(clientSessionReads(reachOf(person([row('Producer', 'client', { clientId: dominos })])), dominos), [{ list: 'sessions', where: { clientId: [dominos] } }], 'a whole-client row: by the client');
    assert.deepEqual(clientSessionReads(reachOf(person([row('Producer', 'session', { clientId: dominos, sessionId: held })])), dominos), [{ list: 'sessions', where: { id: [held] } }], 'a session row: by its sessions, never the whole client');
    assert.deepEqual(clientSessionReads(reachOf(person([row('Producer', 'client', { clientId: kroger })])), dominos), [], 'another client\'s team: nothing is read');
    assert.deepEqual(clientSessionReads(null, dominos), [{ list: 'sessions', where: { clientId: [dominos] } }], 'the PIN\'s legacy admin');
  });

  it('a Producer on one session of three sees one; a Producer on the whole client sees three, newest first; a Super admin three', async () => {
    assert.deepEqual(await listed(person([row('Producer', 'session', { clientId: dominos, sessionId: held })])), [held]);
    assert.deepEqual(await listed(person([row('Producer', 'client', { clientId: dominos })])), ['dominos-2026-12-03-0900', 'dominos-2026-11-12-1400', held]);
    assert.deepEqual(await listed(person([row('Super admin', 'global')])), ['dominos-2026-12-03-0900', 'dominos-2026-11-12-1400', held]);
    assert.deepEqual(await listed(person([row('Producer', 'client', { clientId: kroger })])), [], 'a Producer of another client: none');
  });

  it('a Producer of client A who asks for client B\'s sessions is refused by the read guard, by client and by id', async () => {
    const { mayRead, newOwners } = await import('../migration/src/lib/access/owners.js');
    const producerA = person([row('Producer', 'client', { clientId: kroger })]);
    const owners = newOwners();
    owners.learn('sessions', SESSIONS);
    assert.equal(mayRead(owners, producerA, 'sessions', { clientId: [dominos] }), false, 'B\'s sessions by client');
    assert.equal(mayRead(owners, producerA, 'sessions', { id: [held] }), false, 'one of B\'s sessions by id');
    assert.equal(mayRead(owners, producerA, 'tracks', { sessionId: [held] }), false, 'its visits');
    assert.equal(mayRead(owners, producerA, 'sessions', { clientId: [kroger] }), true, 'their own');
    const oneSession = person([row('Producer', 'session', { clientId: dominos, sessionId: held })]);
    assert.equal(mayRead(owners, oneSession, 'sessions', { clientId: [dominos] }), false, 'a session row may not read the whole client');
    assert.equal(mayRead(owners, oneSession, 'tracks', { sessionId: ['dominos-2026-11-12-1400'] }), false, 'nor another of its sessions');
  });
});

describe('no admin source builds an old address (Prompt 45)', () => {
  it('#content, #sections, #guests and #people are written only in workspace.js, the map of where they land', async () => {
    const files = [];
    const walk = async (dir) => {
      for (const entry of await readdir(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) await walk(rel);
        else if (/\.(svelte|js|ts)$/.test(entry.name)) files.push(rel);
      }
    };
    await walk('migration/src/admin');
    await walk('migration/src/lib');
    files.push('migration/src/AdminApp.svelte');
    const offences = [];
    for (const file of files) {
      if (file.endsWith('lib/admin/workspace.js')) continue;
      const code = (await readFile(path.join(ROOT, file), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
      if (/['"`]#(?:content|sections|guests|people)\b/.test(code)) offences.push(file);
    }
    assert.deepEqual(offences, []);
  });
});
