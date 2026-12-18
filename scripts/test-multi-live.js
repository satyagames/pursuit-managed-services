// Prompt 72 (the owner, 18 Dec 2026): many sessions live at the same time. Live is a property of the session's own row (IsLive, LiveSince,
// LiveUntil: schema version 14), not one pointer on the settings item; one rule says it (isLiveNow, lib/schema/live-rule.js) and one rule says a
// session's status on every screen (sessionStatus, lib/admin/today-sessions.js). Run: node --test scripts/test-multi-live.js (part of npm test).
//
// Part 1 (Phase 1): the columns, the rule, the status, the server's clock, the Yes/No filter, and the one-time stamp Setup makes of a site whose
// old pointer names today's session.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { LISTS, VERSION, selectOf } from '../migration/src/lib/schema/pms-schema.js';
import { META, RETIRED, columnsOf } from '../migration/src/lib/schema/pms-schema-meta.js';
import { dayEnd, isLiveNow } from '../migration/src/lib/schema/live-rule.js';
import { sessionStatus, statusWord } from '../migration/src/lib/admin/today-sessions.js';
import { create, markReady, showPlan, siteApi } from '../migration/src/lib/setup/provision.js';
import { schemaSpecs } from '../migration/src/lib/setup/setup-checks.js';
import { PHASE_72_COLUMNS, UNINDEXED, createSharePointFake } from './sharepoint-fake.js';

let pages = 0;
/** A data layer of its own (one module is one page), pointed at `fake`. */
async function pageOn(fake) {
  const ds = await import(`../migration/src/lib/data/dataService.js?multi-live=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  return ds;
}

const NOON = Date.parse('2026-12-18T12:00:00');
const TODAY = '2026-12-18';
const until = (iso) => ({ isLive: true, liveSince: '2026-12-18T09:30:00.000Z', liveUntil: iso });
const LATER = new Date(NOON + 6 * 3600_000).toISOString();
const EARLIER = new Date(NOON - 6 * 3600_000).toISOString();

describe('schema version 14: live is on the session\'s own row', () => {
  it('the lists are version 14', () => {
    assert.equal(VERSION, 14);
  });

  it('PMSClientSessions gains IsLive (Yes/No, indexed), LiveSince and LiveUntil, last, described in the same order', () => {
    const fields = LISTS.sessions.fields;
    assert.deepEqual(Object.keys(fields).slice(-3), ['isLive', 'liveSince', 'liveUntil']);
    assert.deepEqual([fields.isLive, fields.liveSince, fields.liveUntil], [
      { column: 'IsLive', kind: 'yesno', indexed: true }, { column: 'LiveSince', kind: 'date' }, { column: 'LiveUntil', kind: 'date' },
    ]);
    assert.deepEqual(Object.keys(META.sessions.columns).slice(-3), ['IsLive', 'LiveSince', 'LiveUntil']);
    for (const column of ['IsLive', 'LiveSince', 'LiveUntil']) assert.equal(META.sessions.columns[column].since, 14, column);
    assert.deepEqual(columnsOf('sessions').filter((column) => column.indexed).map((column) => column.name), ['AppId', 'ClientId', 'IsLive']);
    assert.ok(selectOf('sessions').endsWith(',IsLive,LiveSince,LiveUntil'), 'every read of a session names them');
  });

  it('PMSAppSettings gains MaxLiveSessions (a number, staff pages only), and keeps the old pointer columns, which are not retired', () => {
    assert.deepEqual(LISTS.appsettings.fields.maxLiveSessions, { column: 'MaxLiveSessions', kind: 'number' });
    assert.equal(Object.keys(LISTS.appsettings.fields).at(-1), 'maxLiveSessions');
    assert.equal(META.appsettings.columns.MaxLiveSessions.since, 14);
    for (const column of ['ActiveSessionId', 'ActiveClientId', 'ActivatedAt']) {
      assert.ok(columnsOf('appsettings').some((each) => each.name === column), `${column} is still a column`);
      assert.ok(!(RETIRED.appsettings ?? []).some((each) => each.name === column), `${column} is not retired yet`);
    }
  });

  it('no new column is named like a list-item property', () => {
    for (const name of PHASE_72_COLUMNS.map((entry) => entry.split('.')[1])) assert.ok(!['DisplayName', 'Name', 'Id', 'Title', 'Created', 'Modified'].includes(name), name);
    assert.deepEqual(PHASE_72_COLUMNS, ['sessions.IsLive', 'sessions.LiveSince', 'sessions.LiveUntil', 'appsettings.MaxLiveSessions']);
  });
});

describe('the one rule for live (isLiveNow)', () => {
  it('live: not ended, IsLive, and now before LiveUntil', () => {
    assert.equal(isLiveNow({ status: 'in-progress', ...until(LATER) }, NOON), true);
    assert.equal(isLiveNow({ status: 'not-started', ...until(LATER) }, NOON), true, 'nobody has joined yet: still live');
    assert.equal(isLiveNow({ status: 'completed', ...until(LATER) }, NOON), false, 'an ended session is never live');
    assert.equal(isLiveNow({ status: 'in-progress', ...until(EARLIER) }, NOON), false, 'past its day');
    assert.equal(isLiveNow({ status: 'in-progress', ...until(new Date(NOON).toISOString()) }, NOON), false, 'at LiveUntil it is over');
    assert.equal(isLiveNow({ status: 'in-progress', isLive: false, liveUntil: LATER }, NOON), false);
    assert.equal(isLiveNow({ status: 'in-progress', isLive: true }, NOON), false, 'no LiveUntil: not live (the safe side)');
    assert.equal(isLiveNow({ status: 'in-progress', isLive: true, liveUntil: 'nonsense' }, NOON), false);
    assert.equal(isLiveNow(null, NOON), false);
  });

  it('LiveUntil is the end of the local day Go live was pressed on', () => {
    const end = new Date(dayEnd(NOON));
    assert.deepEqual([end.getFullYear(), end.getMonth(), end.getDate(), end.getHours(), end.getMinutes(), end.getSeconds()], [2026, 11, 18, 23, 59, 59]);
    assert.equal(dayEnd(Date.parse('2026-12-18T23:59:00')), dayEnd(NOON), 'late in the evening it is still that day');
    assert.ok(Date.parse(dayEnd(NOON)) > NOON);
  });
});

describe('the one rule for a status (sessionStatus) takes the clock, not a pointer', () => {
  const of = (status, date, more = {}) => ({ id: 'x', status, date, ...more });
  const at = { now: NOON, today: TODAY };

  it('in this order: ended, live, left open (past LiveUntil), left open (started on an earlier day), in progress, not held, upcoming', () => {
    assert.equal(sessionStatus(of('completed', TODAY, until(LATER)), at), 'ended', 'ended wins over IsLive');
    assert.equal(sessionStatus(of('in-progress', TODAY, until(LATER)), at), 'live');
    assert.equal(sessionStatus(of('not-started', '2026-12-20', until(LATER)), at), 'live', 'live whatever its planned day');
    assert.equal(sessionStatus(of('in-progress', '2026-12-17', until(EARLIER)), at), 'left-open', 'left live overnight');
    assert.equal(sessionStatus(of('not-started', '2026-12-17', until(EARLIER)), at), 'left-open', 'left live with nobody joined: still left open, not "not held"');
    assert.equal(sessionStatus(of('in-progress', '2026-12-16'), at), 'left-open', 'Prompt 71: started, never ended, its day passed');
    assert.equal(sessionStatus(of('in-progress', TODAY), at), 'in-progress');
    assert.equal(sessionStatus(of('not-started', '2026-12-15'), at), 'not-held');
    assert.equal(sessionStatus(of('not-started', '2026-12-19'), at), 'upcoming');
    assert.equal(sessionStatus(null, at), '');
  });

  it('takes two arguments: the session and { now, today }, neither with a default', () => {
    assert.equal(sessionStatus.length, 2);
    assert.equal(statusWord(of('in-progress', TODAY, until(LATER)), at), 'Live');
    assert.equal(statusWord(of('in-progress', '2026-12-17', until(EARLIER)), at), 'Left open');
  });
});

describe('the data layer: a Yes/No filter, the new columns, the server\'s clock', () => {
  it('a session\'s live columns are written and read back as Yes/No and dates', async () => {
    const fake = createSharePointFake();
    fake.install();
    const ds = await pageOn(fake);
    await ds.createSession({ id: 's1', clientId: 'c1', date: TODAY, status: 'not-started', sectionIds: [] });
    await ds.updateSession('s1', { isLive: true, liveSince: '2026-12-18T09:30:00.000Z', liveUntil: LATER });
    const read = await ds.getSession('s1');
    assert.deepEqual([read.isLive, read.liveSince, read.liveUntil], [true, '2026-12-18T09:30:00.000Z', LATER]);
    assert.equal(fake.item('sessions', 's1').IsLive, true);
  });

  it('reads the live sessions by the indexed Yes/No column, written `IsLive eq 1`', async () => {
    const fake = createSharePointFake();
    fake.install();
    const ds = await pageOn(fake);
    for (const [id, isLive] of [['a', true], ['b', false], ['c', true]]) await ds.createSession({ id, clientId: 'c1', date: TODAY, status: 'not-started', sectionIds: [], isLive });
    fake.reset();
    const before = UNINDEXED.length;
    const [live] = await ds.readLists([{ list: 'sessions', where: { isLive: true } }]);
    assert.deepEqual(live.map((session) => session.id).sort(), ['a', 'c']);
    assert.equal(UNINDEXED.length, before, 'on the index');
    const sent = fake.requests.map((entry) => decodeURIComponent(`${entry.url ?? ''}${entry.body ?? ''}`)).join('\n');
    assert.match(sent, /\(IsLive eq 1\)/, 'unquoted, as SharePoint compares a Yes/No column');
    assert.doesNotMatch(sent, /IsLive eq '/);
  });

  it('says the server\'s time from the Date header of an answer, and the device\'s own until one is read', async () => {
    const fake = createSharePointFake();
    fake.install();
    const ds = await pageOn(fake);
    assert.ok(Math.abs(ds.serverNow() - Date.now()) < 50, 'before any answer: the device clock');
    fake.clockSkewMs = 3 * 3600_000; // the server is three hours ahead of this device
    await ds.getSession('nobody');
    assert.ok(Math.abs(ds.serverNow() - (Date.now() + 3 * 3600_000)) < 2500, 'within the header\'s whole seconds');
  });
});

describe('Setup brings a site of version 13 up: the columns, then the one-time stamp of the old pointer\'s session', () => {
  const localDay = (now) => new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const NOW = new Date('2026-12-18T10:00:00');
  /** A site of version 13 whose settings item points at `session` (a raw PMSClientSessions row), or at nothing. */
  async function site13(session, pointer = session?.AppId) {
    const fake = createSharePointFake({ listsVersion: 13, schemaVersion: 13 });
    fake.install();
    if (session) fake.add('sessions', { Title: session.AppId, ClientId: 'c-att', SectionIds: '[]', ...session });
    if (pointer) Object.assign(fake.item('appsettings', 'default'), { ActiveSessionId: pointer, ActiveClientId: 'c-att', ActivatedAt: '2026-12-18T08:15:00.000Z' });
    const ds = await pageOn(fake);
    const api = siteApi(ds);
    const titles = ds.sharePointListTitles();
    const apply = async () => {
      const { plan } = await showPlan(api, titles);
      await create(api, plan, { gapMs: 0 });
      return markReady(api, titles, { check: () => ds.checkSharePointSchema({ specs: schemaSpecs }), now: () => NOW });
    };
    return { fake, apply };
  }

  it('the plan adds exactly the four columns', async () => {
    const { fake } = await site13(null);
    const ds = await pageOn(fake);
    const titles = ds.sharePointListTitles();
    const { plan } = await showPlan(siteApi(ds), titles);
    assert.deepEqual(plan.columns.map((item) => `${item.list}.${item.name}`).sort(), PHASE_72_COLUMNS.map((name) => `${titles[name.split('.')[0]]}.${name.split('.')[1]}`).sort());
    assert.equal(plan.lists.length, 0, 'and no list');
  });

  it('a pointer on a session of today that has not ended: that session ends up live until the end of today, since the pointer\'s ActivatedAt', async () => {
    const { fake, apply } = await site13({ AppId: 'att-today', SessionDate: `${localDay(NOW)}T00:00:00Z`, Status: 'in-progress' });
    const result = await apply();
    assert.equal(result.ready, true, result.words);
    assert.equal(result.wrote, 'raised');
    const row = fake.item('sessions', 'att-today');
    assert.equal(row.IsLive, true);
    assert.equal(row.LiveSince, '2026-12-18T08:15:00.000Z');
    assert.equal(row.LiveUntil, dayEnd(NOW.getTime()));
    assert.match(result.words, /att-today/, 'the words say which session was stamped');
    const settings = fake.item('appsettings', 'default');
    assert.deepEqual([settings.ActiveSessionId, settings.ActiveClientId, settings.ActivatedAt], ['att-today', 'c-att', '2026-12-18T08:15:00.000Z'], 'the pointer is left as it was');
    assert.equal(settings.SchemaVersion, 14);
  });

  it('a session of a later day is stamped too; an ended one, a past one and a missing one are not', async () => {
    const later = await site13({ AppId: 'att-later', SessionDate: '2026-12-20T00:00:00Z', Status: 'not-started' });
    await later.apply();
    assert.equal(later.fake.item('sessions', 'att-later').IsLive, true);

    const ended = await site13({ AppId: 'att-ended', SessionDate: `${localDay(NOW)}T00:00:00Z`, Status: 'completed' });
    assert.equal((await ended.apply()).ready, true);
    assert.notEqual(ended.fake.item('sessions', 'att-ended').IsLive, true);

    const past = await site13({ AppId: 'att-past', SessionDate: '2026-12-16T00:00:00Z', Status: 'in-progress' });
    assert.equal((await past.apply()).ready, true);
    assert.notEqual(past.fake.item('sessions', 'att-past').IsLive, true, 'left open by Prompt 71\'s rule, not made live');

    const missing = await site13(null, 'no-such-session');
    assert.equal((await missing.apply()).ready, true);

    const none = await site13({ AppId: 'att-idle', SessionDate: `${localDay(NOW)}T00:00:00Z`, Status: 'not-started' }, null);
    assert.equal((await none.apply()).ready, true);
    assert.notEqual(none.fake.item('sessions', 'att-idle').IsLive, true, 'no pointer: nothing is stamped');
  });

  it('pressing it twice changes nothing more, even after a person stopped the session in between', async () => {
    const { fake, apply } = await site13({ AppId: 'att-today', SessionDate: `${localDay(NOW)}T00:00:00Z`, Status: 'in-progress' });
    await apply();
    fake.item('sessions', 'att-today').IsLive = false; // a person pressed Stop live
    fake.reset();
    const again = await apply();
    assert.equal(again.wrote, null);
    assert.equal(fake.writes().length, 0, 'nothing is written');
    assert.equal(fake.item('sessions', 'att-today').IsLive, false, 'and the session is not made live again');
  });
});

// ---- Part 7 (Phase 7): the old pointer is nobody's to read ------------------------------------------------------------------------------------
describe('the source: the settings item\'s old pointer (ActiveSessionId, ActiveClientId, ActivatedAt)', () => {
  const root = new URL('../migration/src/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).map(String).filter((name) => /\.(js|ts|svelte)$/.test(name)).map((name) => name.replaceAll('\\', '/'));
  const naming = (pattern, among = files) => among.filter((name) => pattern.test(readFileSync(new URL(name, root), 'utf8'))).sort();
  /** Everything but the schema's two files, which define the columns. */
  const code = files.filter((name) => !name.startsWith('lib/schema/'));
  /** Where the pointer may be named, and why. Everything else under migration/src says nothing of it. */
  const MAY_NAME = {
    'lib/schema/pms-schema.js': 'the columns stay in the schema (not retired: a site of version 13 still holds them)',
    'lib/schema/pms-schema-meta.js': 'their descriptions',
    'lib/setup/provision.js': 'the one-time move, as Setup raises a site past version 13',
    'lib/setup/live-sessions.js': 'Setup\'s check: the old setting naming a session that is not marked live',
    'lib/admin/session-delete.js': 'a line of the lists a session delete does not scan, with why (it reads nothing)',
    'lib/setup/orphans.js': 'a line of the lists the orphan scan does not scan, with why (it reads nothing)',
  };

  it('is named only by the schema, the one-time move, Setup\'s check and two "not scanned" notes', () => {
    assert.deepEqual(naming(/activeSessionId|activeClientId|activatedAt/i), Object.keys(MAY_NAME).sort());
  });

  it('is read as a value in two places only: the move and Setup\'s check', () => {
    assert.deepEqual(naming(/[.?]\s*(activeSessionId|ActiveSessionId|activeClientId|ActiveClientId|activatedAt|ActivatedAt)\b/, code), ['lib/setup/live-sessions.js', 'lib/setup/provision.js']);
  });

  it('is written by nothing: no object outside the schema sets it', () => {
    assert.deepEqual(naming(/(activeSessionId|ActiveSessionId|activeClientId|ActiveClientId|activatedAt|ActivatedAt)\s*:\s*(?!')/, code), []);
  });

  it('the two "not scanned" notes say what is true now', async () => {
    const { KEPT } = await import('../migration/src/lib/admin/session-delete.js');
    const { ORPHAN_KEPT } = await import('../migration/src/lib/setup/orphans.js');
    for (const entry of [...KEPT, ...ORPHAN_KEPT].filter((kept) => kept.list === 'appsettings')) {
      assert.match(entry.why, /^Until version 13 it named the live (session|client)\. Live is on the session's own row now: nothing reads it but Setup's check, and nothing writes it\.$/, entry.field);
    }
  });
});
