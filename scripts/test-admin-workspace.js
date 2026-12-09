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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const accessOf = (role, scopeType = 'global', more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
  assignments: [{ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more }],
});

describe('a client\'s workspace tabs (Prompt 45, design pages 5 and 6)', () => {
  it('are the design\'s four, in its order, with the words the code writes (D5: no placeholder copy)', () => {
    assert.deepEqual(WORKSPACE_TABS.map(({ id, label, meaning }) => [id, label, meaning]), [
      // (Prompt 52, Phase 4: the v2 design's sidebar names two of them anew, design page 17.)
      ['team', 'Sessions & team', 'Dates, sessions and team'], ['activities', 'Activities', 'What people answer'],
      ['brand', 'Brand customization', 'How it looks: logo, colours and fonts'], ['guests', 'Guests & QR', 'Visitors and their QR codes'],
    ]);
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
      ['Super admin', 'global', {}, ['team', 'activities', 'brand', 'guests']],
      ['Admin', 'global', {}, null],
      ['Producer', 'client', { clientId: acme }, null],
      ['Designer', 'client', { clientId: acme }, null],
      ['Leadership', 'client', { clientId: acme }, []],
    ];
    for (const [role, scope, more, expected] of cases) {
      const access = accessOf(role, scope, more);
      const modes = contentModes(access, acme);
      const before = { team: tabAllowed(access, 'clients'), activities: modes.activities !== 'none', brand: modes.brand !== 'none', guests: tabAllowed(access, 'guests') };
      const shown = workspaceTabsFor(access, acme);
      assert.deepEqual(shown, WORKSPACE_TABS.map((tab) => tab.id).filter((id) => before[id]), role);
      if (expected) assert.deepEqual(shown, expected, role);
    }
    assert.ok(!workspaceTabsFor(accessOf('Designer', 'client', { clientId: acme }), acme).includes('team'), 'Designer: no Session and team');
    assert.ok(workspaceTabsFor(accessOf('Designer', 'client', { clientId: acme }), acme).includes('brand'), 'Designer: Brand');
    assert.ok(workspaceTabsFor(accessOf('Producer', 'client', { clientId: acme }), acme).includes('guests'), 'Producer: Guests & QR');
    assert.deepEqual(workspaceTabsFor(null, acme), ['team', 'activities', 'brand', 'guests'], 'the PIN\'s legacy admin: all four');
    assert.equal(workspaceView(['activities', 'brand'], 'team'), 'activities', 'a tab the role does not draw opens the first it does');
    assert.equal(workspaceView(['team', 'brand'], 'brand'), 'brand');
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
