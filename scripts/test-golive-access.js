// Prompt 66, Part A: a Super admin can always Go live. The owner found on the real site (schema 12, signed in as Super admin and site owner) that
// Today > Go live was refused with access.configure's words, although the access grid had never been changed. The cause: every update that went
// through core.js's PATCH path on SharePoint (spMutate) read the item and MERGEd the WHOLE item back, so a write of the settings item (Go live, Start,
// End session's neighbours) named every column the read had returned, AccessOverrides among them (SharePoint returns a named empty column as null),
// and the write guard refuses that column for every role (Prompt 65). Run: node --test scripts/test-golive-access.js (part of `npm test`).
//
// Part 1: the journeys on the mocked SharePoint at schema 12, with the column empty (null, as SharePoint returns it) and with a stored grid, as the
// Super admin, as the site owner with no Super admin row, and as a Producer given the client: Go live, the Producer's Start, every session setting,
// End session. A refused write is printed (method, address, body keys). Every settings write sends only the fields it changes.
// Part 2: the guard's unchanged-value rule: a body that names a guarded column with the value the page last read, or empty with nothing stored, is
// not a change; a real change of the grid from the admin page is refused for every role, the Super admin and the owner included.
// Part 3: a Super admin has full access, always: every action but access.configure, and every write the action governs, with the defaults and with
// a stored grid that tries to lower the Super admin column.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { after, afterEach, describe, it } from 'node:test';
import { ACTIONS, FIELD_WRITES, LIST_WRITES, MATRIX } from '../migration/src/lib/access/access-matrix.js';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { can, setMatrixOverrides } from '../migration/src/lib/access/can.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-16T12:00:00Z');
const grant = (role, scopeType = 'global', more = {}) => ({
  id: `x|${role}|${scopeType}|${more.clientId ?? ''}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null,
  periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...more,
});
const accessOf = (...grants) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' }, assignments: grants,
});
const SUPER = accessOf(grant('Super admin'));
/** The site owner with no Super admin row of their own (decision I: always a Super admin). */
const OWNER = { ...accessOf(), owner: true, user: null };
const ADMIN = accessOf(grant('Admin'));
const PRODUCER = accessOf(grant('Producer', 'client', { clientId: 'kroger' }));
const DESIGNER = accessOf(grant('Designer', 'client', { clientId: 'kroger' }));
const LEADER = accessOf(grant('Leadership', 'client', { clientId: 'kroger' }));

/** A stored grid: a real override, and a try at lowering the Super admin column, which access-overrides.js ignores. */
const GRID = JSON.stringify({ v: 1, rev: 4, cells: { 'results.export': { Leadership: 'no' }, 'events.run': { 'Super admin': 'no' }, 'qr.manage': { 'Super admin': 'no' } }, by: 'owner@deloitte.com', at: '2026-12-15T10:00:00Z' });

const TODAY = '2026-12-16';
const DAY_SESSION = `kroger-${TODAY}`;
const PLANNED = 'kroger-2026-12-17-1500';

after(() => setMatrixOverrides(null));

let pages = 0;
/**
 * A fresh admin page on the mocked SharePoint at schema 12, signed in as `access`, with the page's write guard installed as the admin page installs
 * it, and the settings item as the real site returns it: every named column, the empty ones as null. `refused` and `sent` log what the guard saw.
 */
async function siteAs(access, { grid = null } = {}) {
  const fake = createSharePointFake();
  fake.install();
  const settings = fake.lists.get('appsettings')[0];
  Object.assign(settings, { ActiveSessionId: null, ActiveClientId: null, ActivatedAt: null, FiscalYearStartMonth: null, MinSample: null, AccessOverrides: grid });
  fake.add('clients', { AppId: 'kroger', Title: 'Kroger', Name: 'Kroger', Slug: 'kroger', Status: 'active', Industry: 'Retail', Region: null, ThemeJson: null, LogoUrl: null });
  const session = (id, more) => ({ AppId: id, Title: '', ClientId: 'kroger', SectionIds: '[]', ActiveSectionId: null, Status: 'not-started', EndedAt: null,
    ParticipationMode: 'staff', ActivityFlow: 'sequential', ConfidenceCheck: false, StartTime: null, Sequence: null, Period: null, PlannedDate: null, EndTime: null, ...more });
  fake.add('sessions', session(DAY_SESSION, { SessionDate: `${TODAY}T00:00:00Z` }));
  fake.add('sessions', session(PLANNED, { SessionDate: '2026-12-17T00:00:00Z', StartTime: '15:00' }));
  const ds = await import(`../migration/src/lib/data/dataService.js?golive=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  setMatrixOverrides(grid);
  const guard = writeGuard(access, ds.sharePointListTitles(), { now: () => NOW });
  const refused = []; const sent = [];
  const watched = Object.assign((method, resource, headers = {}, body = undefined) => {
    const entry = { method: headers['X-HTTP-Method'] ?? method, url: resource, keys: body && typeof body === 'object' ? Object.keys(body) : [] };
    try { guard(method, resource, headers, body); } catch (error) { refused.push({ ...entry, action: error.action }); throw error; }
    sent.push(entry);
  }, guard);
  ds.setAccessGuard(watched);
  // (What Today's read of the client's sessions tells the guard on the page: whose sessions they are.)
  watched.learn('sessions', [{ id: DAY_SESSION, clientId: 'kroger', date: TODAY }, { id: PLANNED, clientId: 'kroger', date: '2026-12-17' }]);
  return { fake, ds, refused, sent };
}
const print = (refused) => refused.map((entry) => `${entry.method} ${entry.url} [${entry.keys.join(', ')}] refused by ${entry.action}`).join('\n');
const settingsWrites = (sent) => sent.filter((entry) => /PMSAppSettings/.test(entry.url) && entry.method !== 'GET');

describe('Part 1: the journeys on SharePoint at schema 12', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; setMatrixOverrides(null); });

  for (const [who, access] of [['the Super admin', SUPER], ['the site owner, with no Super admin row', OWNER]]) {
    for (const [what, grid] of [['the column empty', null], ['a stored grid', GRID]]) {
      it(`${who}, with ${what}: Go live, every setting, Start and End session are allowed and sent`, async () => {
        const { ds, refused, sent } = await siteAs(access, { grid });
        const steps = [
          ['Go live', () => ds.activateClient('kroger', TODAY)],
          ['How people are identified', () => ds.setSessionParticipationMode(DAY_SESSION, 'client-visit')],
          ['Activity order', () => ds.updateSession(DAY_SESSION, { activityFlow: 'open' })],
          ['Confidence check', () => ds.updateSession(DAY_SESSION, { confidenceCheck: true })],
          ['Animations', () => ds.updateClientWith('kroger', () => ({ theme: { motion: { enabled: false } } }))],
          ['Start a planned session', () => ds.goLive({ sessionId: PLANNED })],
          ['End session', () => ds.endSession(PLANNED)],
        ];
        const failures = [];
        for (const [name, run] of steps) await run().catch((error) => failures.push(`${name}: ${error.message}`));
        assert.deepEqual(failures, [], `refused:\n${print(refused)}`);
        assert.deepEqual(refused, []);
        const settings = await ds.getAppSettings();
        // (Prompt 72: Go live writes the session's own row. Until then it wrote the settings item's pointer, and this read it back there.)
        assert.equal((await ds.getSession(DAY_SESSION)).isLive, true, 'the day\'s session is live by its own row');
        assert.deepEqual([(await ds.getSession(PLANNED)).isLive, (await ds.getSession(PLANNED)).status], [false, 'completed'], 'started, then ended: off live');
        assert.equal(settings.activeSessionId ?? null, null, 'the old pointer is written by nothing');
        assert.equal(settings.accessOverrides ?? null, grid, 'the grid is untouched');
        assert.deepEqual(settingsWrites(sent), [], 'Go live, Start and End send nothing to the settings item');
      });
    }
  }

  for (const [what, grid] of [['the column empty', null], ['a stored grid', GRID]]) {
    it(`a Producer given Kroger, with ${what}: Go live, the settings, Start and End session, and no column rule refuses them`, async () => {
      const { ds, refused } = await siteAs(PRODUCER, { grid });
      const failures = [];
      for (const [name, run] of [
        ['Go live', () => ds.activateClient('kroger', TODAY)],
        ['How people are identified', () => ds.setSessionParticipationMode(DAY_SESSION, 'client-visit')],
        ['Activity order', () => ds.updateSession(DAY_SESSION, { activityFlow: 'open' })],
        ['Start a planned session', () => ds.goLive({ sessionId: PLANNED })],
        ['End session', () => ds.endSession(PLANNED)],
      ]) await run().catch((error) => failures.push(`${name}: ${error.message}`));
      assert.deepEqual(failures, [], `refused:\n${print(refused)}`);
    });
  }

  it('an update of any list sends only the fields it changes, never the whole item read back (a client\'s Industry stays out of a brand save)', async () => {
    const { ds, sent } = await siteAs(DESIGNER);
    await ds.updateClient('kroger', { primaryColor: '#123456' });
    const write = sent.find((entry) => /PMSClients/.test(entry.url) && entry.method === 'MERGE');
    assert.deepEqual(write.keys, ['PrimaryColor']);
    await ds.updateSession(DAY_SESSION, { title: 'Morning' }).catch(() => {}); // (a Designer may not: refused or not, the body is what matters below)
    const { ds: other, sent: theirs } = await siteAs(SUPER);
    await other.updateSession(DAY_SESSION, { title: 'Morning' });
    assert.deepEqual(theirs.find((entry) => /PMSClientSessions/.test(entry.url) && entry.method === 'MERGE').keys, ['Title']);
  });
});

describe('Part 2: the guard\'s unchanged-value rule', () => {
  afterEach(() => setMatrixOverrides(null));
  const address = "/web/lists/getbytitle('PMSAppSettings')/items(1)";
  const merge = { 'X-HTTP-Method': 'MERGE' };
  const guardOf = (access) => writeGuard(access, { appsettings: 'PMSAppSettings' }, { now: () => NOW });

  it('a body that names AccessOverrides empty, with nothing stored, is not a change', () => {
    setMatrixOverrides(null);
    for (const access of [SUPER, OWNER, PRODUCER]) {
      for (const empty of [null, '', undefined]) assert.doesNotThrow(() => guardOf(access)('POST', address, merge, { ActiveSessionId: DAY_SESSION, AccessOverrides: empty }));
      assert.doesNotThrow(() => guardOf(access)('PATCH', '/appsettings/default', {}, { activeSessionId: DAY_SESSION, accessOverrides: null }));
    }
  });
  it('a body that names it with the value the page last read is not a change', () => {
    setMatrixOverrides(GRID);
    for (const access of [SUPER, OWNER, PRODUCER]) assert.doesNotThrow(() => guardOf(access)('POST', address, merge, { ActiveSessionId: DAY_SESSION, AccessOverrides: GRID }));
  });
  it('a real change of the grid from the admin page is refused for every role, the Super admin and the owner included', () => {
    const other = JSON.stringify({ v: 1, rev: 5, cells: {}, by: 'x@deloitte.com', at: '2026-12-16T10:00:00Z' });
    for (const stored of [null, GRID]) {
      setMatrixOverrides(stored);
      for (const access of [SUPER, OWNER, ADMIN, PRODUCER, DESIGNER, LEADER]) {
        assert.throws(() => guardOf(access)('POST', address, merge, { AccessOverrides: other }), AccessDenied);
        assert.throws(() => guardOf(access)('PATCH', '/appsettings/default', {}, { accessOverrides: other }), AccessDenied);
      }
    }
    setMatrixOverrides(GRID);
    for (const access of [SUPER, OWNER]) assert.throws(() => guardOf(access)('POST', address, merge, { AccessOverrides: null }), AccessDenied, 'clearing a stored grid is a change');
  });
  it('the other guarded columns keep their rule, empty or not (the page knows only the grid\'s stored value; an empty one is a real clear)', () => {
    assert.throws(() => guardOf(PRODUCER)('POST', address, merge, { ActiveSessionId: DAY_SESSION, MinSample: null }), AccessDenied);
    assert.throws(() => guardOf(PRODUCER)('POST', address, merge, { MinSample: 3 }), AccessDenied);
    assert.throws(() => writeGuard(DESIGNER, { clients: 'PMSClients' }, { now: () => NOW })('POST', "/web/lists/getbytitle('PMSClients')/items(4)", merge, { AppId: 'kroger', Industry: '' }), AccessDenied);
    assert.doesNotThrow(() => guardOf(SUPER)('POST', address, merge, { MinSample: 3 }));
  });
  it('the access grid cell stays nobody\'s: the Super admin column is as Prompt 65 locked it', () => {
    assert.deepEqual(MATRIX['access.configure'], { 'Super admin': 'no', Admin: 'no', Producer: 'no', Designer: 'no', Leadership: 'no' });
    assert.equal(FIELD_WRITES.appsettings.accessOverrides, 'access.configure');
  });
  it('the refusal of access.configure says the site owner changes the grid, on Setup', () => {
    const words = new AccessDenied('access.configure').message;
    assert.equal(words, 'Only the site owner can change the access grid, on Setup.');
    assert.doesNotMatch(words, /Ask an admin/);
  });
});

describe('Part 3: a Super admin has full access, always', () => {
  afterEach(() => setMatrixOverrides(null));
  /** One write of each list and change, as the guard sees it on the local server, with a body that names a Kroger item. */
  const writeOf = (key, op) => {
    const body = { id: 'w-1', clientId: 'kroger', sessionId: DAY_SESSION, ...(key === 'roleassignments' ? { role: 'Producer', scopeType: 'client', userKey: 'y@deloitte.com' } : {}),
      // (Prompt 70: a mail log row as the app writes one. Since Prompt 69 the guard's backstop refuses a row with no Status, which this generic body
      // lacked, so these four cases failed from Prompt 69 on: the refusal was the body's, never the Super admin's access.)
      ...(key === 'mailoutbox' ? { status: 'Sent' } : {}) };
    if (key === 'sitegroup') return op === 'create' ? ['POST', '/web/ensureuser', {}, { logonName: 'y@deloitte.com' }] : null;
    return [{ create: 'POST', update: 'PATCH', delete: 'DELETE' }[op], `/${key === 'library' ? 'uploads' : key}/w-1`, {}, op === 'delete' ? undefined : body];
  };
  for (const [who, access] of [['a Super admin', SUPER], ['the site owner with no Super admin row', OWNER]]) {
    for (const [what, grid] of [['the defaults', null], ['a stored grid that tries to lower the Super admin column', GRID]]) {
      it(`${who}, with ${what}: every action but access.configure, and every write it governs`, () => {
        setMatrixOverrides(grid);
        const guard = writeGuard(access, {}, { now: () => NOW });
        for (const action of Object.keys(ACTIONS)) {
          if (action === 'access.configure') { assert.equal(can(access, action, {}, { now: NOW }), false); continue; }
          assert.equal(can(access, action, { clientId: 'kroger', sessionId: DAY_SESSION }, { now: NOW }), true, action);
          for (const [key, ops] of Object.entries(LIST_WRITES)) {
            for (const [op, actions] of Object.entries(ops)) {
              if (!Array.isArray(actions) || !actions.includes(action)) continue;
              const write = writeOf(key, op);
              if (write) assert.doesNotThrow(() => guard(...write), `${action}: ${op} ${key}`);
            }
          }
        }
      });
    }
  }
  it('a Producer can Go live with the default grid: events.run for their client, and the settings write it makes', () => {
    assert.equal(can(PRODUCER, 'events.run', { clientId: 'kroger', sessionId: DAY_SESSION }, { now: NOW }), true);
    const guard = writeGuard(PRODUCER, { appsettings: 'PMSAppSettings' }, { now: () => NOW });
    assert.doesNotThrow(() => guard('POST', "/web/lists/getbytitle('PMSAppSettings')/items(1)", { 'X-HTTP-Method': 'MERGE' }, { ActiveSessionId: DAY_SESSION, ActiveClientId: 'kroger', ActivatedAt: NOW.toISOString() }));
  });
});
