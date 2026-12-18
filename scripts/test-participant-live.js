// Prompt 72, Phase 3 (the owner, 18 Dec 2026): the participant page with many sessions live. A guest's link names its session
// (index.html?s=<sessionId>) and the page reads that session and no other; the plain link opens the one live session, waits when none is
// live, and when several are says so without naming any of them (decision D7: no list, no client's name); a session left live past its day
// is ended to a guest, and the page stops looking at it. Nothing here writes.
// Run: node --test scripts/test-participant-live.js (part of npm test).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { bootParticipant } from '../migration/src/lib/participant/boot.js';
import { createSharePointFake } from './sharepoint-fake.js';

const ROOT = path.join(import.meta.dirname, '..');
const DAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const link = () => import('../migration/src/lib/participant/session-link.js');

let pages = 0;
async function pageOn(fake) {
  const ds = await import(`../migration/src/lib/data/dataService.js?participant-live=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  return ds;
}

/** Kroger with two sessions and AT&T with one, each listing its client's one activity; `live` of them are made live. */
async function site(live = []) {
  const fake = createSharePointFake();
  fake.install();
  const ds = await pageOn(fake);
  for (const [id, name] of [['kroger', 'Kroger'], ['att', 'AT&T']]) {
    await ds.createClient({ id, name, slug: id, status: 'active' });
    await ds.createSection({ id: `${id}-act`, clientId: id, title: `${name} activity`, order: 1, enabled: true, questionIds: [] });
  }
  for (const [id, clientId] of Object.entries({ k1: 'kroger', k2: 'kroger', a1: 'att' })) {
    await ds.createSession({ id, clientId, date: DAY, status: 'not-started', sectionIds: [`${clientId}-act`], participationMode: 'staff', activityFlow: 'sequential' });
  }
  for (const id of live) await ds.goLive({ sessionId: id });
  fake.reset();
  return { fake, ds, page: await pageOn(fake) };
}
const asked = (fake) => fake.requests.flatMap((entry) => [entry, ...(entry.parts ?? [])]).filter((entry) => entry.method === 'GET').map((entry) => `${entry.list ?? entry.path.split('/_api')[1]}${entry.query ?? ''}`);
const shown = (boot) => [boot.experience.status, boot.experience.reason, boot.experience.session?.id ?? null, boot.experience.client?.id ?? null, boot.experience.sections.map((section) => section.id)];

describe('the link of a session: index.html?s=<sessionId>', () => {
  it('reads the id from the address, and nothing else is one', async () => {
    const { sessionFromSearch, sessionLink } = await link();
    assert.equal(sessionFromSearch('?s=kroger-2026-12-18'), 'kroger-2026-12-18');
    assert.equal(sessionFromSearch('?preview=1&s=kroger-2026-12-18-0930-2'), 'kroger-2026-12-18-0930-2');
    assert.equal(sessionFromSearch('?s=%20s-older%20'), 's-older', 'an older, hand-made id, trimmed');
    for (const none of ['', '?', '?t=abc', '?s=', '?s=%20', `?s=${'x'.repeat(256)}`]) assert.equal(sessionFromSearch(none), null, none);
    assert.equal(sessionLink('https://site.example/sites/pms/index.html', 'kroger-2026-12-18'), 'https://site.example/sites/pms/index.html?s=kroger-2026-12-18');
    assert.equal(sessionLink('https://site.example/sites/pms/index.html?x=1#/welcome', "o'brien & co"), 'https://site.example/sites/pms/index.html?s=o%27brien+%26+co', 'the address is the page alone, and an odd id is escaped');
  });

  it('opens that session and reads no other: its client and activities, in two rounds, with three sessions live', async () => {
    const { fake, page } = await site(['k1', 'k2', 'a1']);
    const boot = await bootParticipant(page, { path: '/', sessionId: 'k2' });
    assert.deepEqual(shown(boot), ['live', null, 'k2', 'kroger', ['kroger-act']]);
    const reads = asked(fake);
    assert.equal(reads.some((read) => /IsLive eq 1/.test(read)), false, 'the sessions that are live are not asked for: the link names its own');
    assert.equal(reads.some((read) => /'att'|'a1'|'k1'/.test(read)), false, `nothing of another session or client is asked for: ${reads.join(' | ')}`);
    assert.equal(reads.filter((read) => read.startsWith('sessions')).length, 1, 'the session, once');
    assert.equal(reads.filter((read) => read.startsWith('appsettings')).length, 1, 'the settings item once, for the lists\' version');
  });

  it('a session that is not live waits; one that ended, or was left live past its day, has ended; one that does not exist waits', async () => {
    const { fake, ds, page } = await site(['k1', 'a1']);
    assert.deepEqual(shown(await bootParticipant(page, { path: '/', sessionId: 'k2' })), ['not-live', 'session-not-live', null, null, []]);
    assert.deepEqual(shown(await bootParticipant(page, { path: '/', sessionId: 'nobody' })), ['not-live', 'session-missing', null, null, []]);
    await ds.endSession('k1');
    assert.deepEqual(shown(await bootParticipant(page, { path: '/', sessionId: 'k1' })), ['not-live', 'session-ended', null, null, []]);
    fake.item('sessions', 'a1').LiveUntil = new Date(Date.now() - 60_000).toISOString();
    const writes = fake.writes().length;
    assert.deepEqual(shown(await bootParticipant(page, { path: '/', sessionId: 'a1' })), ['not-live', 'session-ended', null, null, []]);
    assert.equal(fake.writes().length, writes, 'and nothing is written when its day passes');
    assert.equal(fake.item('sessions', 'a1').IsLive, true, 'the row still says live: a person ends it');
  });

  it('a visit resumed on a page whose link names a session goes by the visit\'s own session', async () => {
    const { ds, page } = await site(['k1', 'k2']);
    const track = await ds.beginVisit(crypto.randomUUID(), 'k1', 'kroger');
    const boot = await bootParticipant(page, { path: '/', sessionId: 'k2', trackId: track.id });
    assert.deepEqual([boot.track?.id, boot.experience.session.id], [track.id, 'k1']);
  });
});

describe('the plain link (decision D7)', () => {
  it('one live session is opened; none waits; several say so and hand on nothing of any of them', async () => {
    const none = await site([]);
    assert.deepEqual(shown(await bootParticipant(none.page, { path: '/' })), ['not-live', 'no-session', null, null, []]);
    const one = await site(['a1']);
    assert.deepEqual(shown(await bootParticipant(one.page, { path: '/' })), ['live', null, 'a1', 'att', ['att-act']]);
    const several = await site(['k1', 'a1']);
    const boot = await bootParticipant(several.page, { path: '/' });
    assert.deepEqual(shown(boot), ['not-live', 'several-live', null, null, []]);
    const reads = asked(several.fake);
    assert.equal(reads.some((read) => /^(clients|sections|tracks)/.test(read)), false, `no client, activity or visit is read: ${reads.join(' | ')}`);
    assert.equal(JSON.stringify(boot).includes('Kroger') || JSON.stringify(boot).includes('AT&T'), false, 'no client is named in what the page holds');
  });

  it('a boot is two rounds of requests whichever link it is (the live sessions, or the named one, beside the settings item)', async () => {
    const source = await readFile(path.join(ROOT, 'migration/src/lib/participant/boot.js'), 'utf8');
    assert.match(source, /api\.getAppSettings\(\),[\s\S]{0,400}api\.getLiveExperience\(/, 'the experience is asked for beside the settings item');
    assert.doesNotMatch(source, /await api\.getLiveExperience\(track \? [^;]*\{ live:/, 'not after it');
  });
});

describe('the words of a page that shows no session', () => {
  it('ended, several live, and waiting: three sets of words, none naming a client or a session', async () => {
    const { notLiveWords } = await link();
    assert.deepEqual(notLiveWords('session-ended'), { title: 'This session has ended.', line: 'Thank you. Your answers are saved.', check: false });
    assert.deepEqual(notLiveWords('several-live'), { title: 'Several sessions are live.', line: 'Use the link or QR code your facilitator gave you.', check: true });
    const waiting = { title: "Today's experience isn't live yet", line: 'Your facilitator will start it shortly. This page will update by itself.', check: true };
    for (const reason of [null, 'no-session', 'session-not-live', 'session-missing', 'client-missing', 'client-archived']) assert.deepEqual(notLiveWords(reason), waiting, String(reason));
  });

  it('the screen draws those words and no others of its own', async () => {
    const screen = await readFile(path.join(ROOT, 'migration/src/routes/NotLive.svelte'), 'utf8');
    assert.match(screen, /notLiveWords\(reason\)/);
    assert.doesNotMatch(screen, /isn't live yet|has ended|Several sessions/, 'the words are in lib/participant/session-link.js alone');
  });
});

describe('after its day', () => {
  it('a session left live past its day is over to the page, which stops looking at it; an ended or a live one is not', async () => {
    const { dayIsOver } = await link();
    const now = Date.parse('2026-12-18T12:00:00Z');
    const session = (extra) => ({ id: 's', status: 'in-progress', isLive: true, liveUntil: '2026-12-18T23:59:59.999Z', ...extra });
    assert.equal(dayIsOver(session(), now), false, 'live');
    assert.equal(dayIsOver(session({ liveUntil: '2026-12-17T23:59:59.999Z' }), now), true, 'left open');
    assert.equal(dayIsOver(session({ status: 'completed', liveUntil: '2026-12-17T23:59:59.999Z' }), now), false, 'ended by a person: a Reopen is still watched for, as before');
    assert.equal(dayIsOver(session({ isLive: false }), now), false, 'off live');
    assert.equal(dayIsOver(null, now), false);
  });

  it('the page: the timer asks nothing more once the day is over, looks by the link\'s session, and keeps the link when it starts again', async () => {
    const app = await readFile(path.join(ROOT, 'migration/src/App.svelte'), 'utf8');
    assert.match(app, /sessionFromSearch\(window\.location\.search\)/);
    assert.match(app, /if \(dayOver\) \{ resumePendingSaves\(\); return \{ requests: 0 \}; \}\s*const onHub[\s\S]*?readParticipantWatch\(/, 'once the day is over a look sends the server nothing about the session; answers still waiting are sent on');
    assert.match(app, /if \(dayIsOver\(session, dataService\.serverNow\(\)\)\) dayOver = true;/);
    assert.match(app, /bootParticipant\(dataService, \{[^}]*sessionId: linkSessionId/, 'the boot is handed the link\'s session');
    assert.match(app, /async function followFacilitator\(\) \{\s*const live = await dataService\.getLiveExperience\(linkSessionId \? \{ sessionId: linkSessionId \} : undefined\)/, 'and so is the look after a change');
    assert.match(app, /participant\.sessionId \?\? experience\.sessionId \?\? experience\.watchSessionId \?\? linkSessionId/, 'the timer watches the link\'s session when the page shows none');
    assert.doesNotMatch(app, /getAppSettings|activeSessionId/, 'and the page itself never reads the settings item or a pointer');
  });

  // (Phase 7, found by scripts/migration-tests/end-session.spec.ts: a guest's page reloaded after End lost its visit when the session was
  // reopened and went live again. It watched the sessions that are live, as the plain link does, and followed the plain link.)
  it('a page whose session has ended, or is not live yet, is told which session to watch; the plain link is told none', async () => {
    const { ds, page } = await site(['k1', 'k2']);
    await ds.endSession('k1');
    const ended = await page.getLiveExperience({ sessionId: 'k1', clientId: 'kroger' });
    assert.deepEqual([ended.status, ended.reason, ended.session, ended.sessionId], ['not-live', 'session-ended', null, 'k1']);
    const waiting = await page.getLiveExperience({ sessionId: 'a1' });
    assert.deepEqual([waiting.reason, waiting.session, waiting.sessionId], ['session-not-live', null, 'a1']);
    await ds.goLive({ sessionId: 'a1' });
    const several = await page.getLiveExperience();
    assert.deepEqual([several.reason, several.sessionId], ['several-live', null], 'several live: no session is named');
    assert.equal((await page.getLiveExperience({ sessionId: 'nobody' })).sessionId, null, 'a session that does not exist');
  });

  it('the page watches that session and, when it goes live again, starts again from its own visit', async () => {
    const app = await readFile(path.join(ROOT, 'migration/src/App.svelte'), 'utf8');
    const experience = await readFile(path.join(ROOT, 'migration/src/lib/participant/experience.svelte.ts'), 'utf8');
    assert.match(experience, /experience\.watchSessionId = isLive \? live\.session!\.id : live\.sessionId \?\? null;/);
    assert.match(app, /if \(isStale\(\{ session, live: live \?\? null \}\)\) \{\s*if \(currentTrackIdFromUrl\(\)\) void restoreParticipant\(\);\s*else await followFacilitator\(\);/, 'an address that names a visit starts again by the visit');
  });
});
