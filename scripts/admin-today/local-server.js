// The admin Today suite, part 3: the same on the real local server, on a scratch copy of server/data; then that no request of the suite
// reached another list, and the Clients screen's words (Prompt 51, Phase F: moved unchanged out of scripts/test-admin-today.js, which runs
// it last, so that the check sees every request the suite sent).
import assert from 'node:assert/strict';
import { freePort } from '../free-port.js';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { goLive, loadToday, makeSessionLive, pollToday } from '../../migration/src/lib/admin/admin-today.js';
import {
  archiveConfirm, clientUsage, clientUsedBy, qrAddress, qrFailureText, recentCodes, statusToast, tabHeadingId, usedByText,
} from '../../migration/src/lib/admin/admin-clients.js';
import { STRAYS, UNINDEXED } from '../sharepoint-fake.js';
import { heldLive } from '../../migration/src/lib/admin/today-sessions.js';
import { ROOT, realFetch, DAY, measured, EARLIER, usageScene, usageFromWholeLists, usageIds } from './fixtures.js';

// ---- The local server ----------------------------------------------------------------------------

describe('on the local server', () => {
  let server;
  let dataDir;

  before(async () => {
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'cec-admin-'));
    await cp(path.join(ROOT, 'server', 'data'), dataDir, { recursive: true });
    const port = await freePort();
    server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((resolve, reject) => {
      server.once('exit', (code) => reject(new Error(`server exited early (code ${code})`)));
      server.stdout.on('data', (chunk) => String(chunk).includes('running') && resolve());
    });
    globalThis.fetch = realFetch;
    ds.configure({ baseUrl: `http://localhost:${port}/api` });
  });

  after(async () => {
    server?.kill();
    ds.configure({ baseUrl: '/api' });
    await rm(dataDir, { recursive: true, force: true });
  });

  it('readLists answers the same as the single reads, with array filters and empty filters', async () => {
    const [sections, clients, none] = await ds.readLists([{ list: 'sections', where: { clientId: 'c-kroger' } }, { list: 'clients', where: { id: ['c-dominos', 'c-kroger'] } }, { list: 'tracks', where: { sessionId: [] } }]);
    assert.deepEqual(sections.map((entry) => entry.id), (await ds.listClientSections('c-kroger')).map((entry) => entry.id));
    assert.deepEqual(clients.map((entry) => entry.id).sort(), ['c-dominos', 'c-kroger']);
    assert.deepEqual(none, []);
  });

  // (Prompt 72, the owner's decision of 18 Dec 2026: many sessions are live at once. Until then this read `status` (the one live client) and
  // `participants` (its count) and called the second Go live a switch; now both sessions are live and each has its own count.)
  it('loads Today, goes live, polls and goes live with a second client, on the same code path as SharePoint', async () => {
    const before = await loadToday(ds, { date: DAY });
    assert.deepEqual(heldLive(before.sessions), []);
    assert.equal(before.schema, null, 'there are no SharePoint lists to check locally');
    const result = await goLive(ds, { clientId: 'c-kroger', date: DAY });
    assert.equal(result.verified, true);
    const poll = await pollToday(ds, { liveIds: [] });
    assert.equal(poll.changed, true);
    assert.deepEqual(poll.sessions.map((row) => row.clientId), ['c-kroger']);
    await ds.beginVisit(crypto.randomUUID(), `kroger-${DAY}`, 'c-kroger');
    const state = await loadToday(ds, { date: DAY });
    assert.equal(state.counts[`kroger-${DAY}`], 1);
    assert.equal(state.pickedClientId, 'c-kroger');
    await goLive(ds, { clientId: 'c-dominos', date: DAY });
    const both = await pollToday(ds, { liveIds: [`kroger-${DAY}`] });
    assert.equal(both.changed, true);
    assert.deepEqual(both.sessions.map((row) => row.clientId).sort(), ['c-dominos', 'c-kroger'], 'both are live: the second did not take the place of the first');
    // Going live with another client did not end the first session or touch its participant.
    assert.equal((await ds.getSession(`kroger-${DAY}`)).status, 'in-progress');
    assert.equal((await ds.listClientTracks(`kroger-${DAY}`)).length, 1);
  });

  it('a session whose id is not <slug>-<date> is made live with its client named, so that participants see it', async () => {
    await ds.createSession({ id: 's-older', clientId: 'c-kroger', date: '2026-09-18', sectionIds: [], status: 'in-progress' });
    await makeSessionLive(ds, 's-older');
    const live = await ds.getLiveExperience({ sessionId: 's-older' }); // (Prompt 72: by its own link; other sessions are live beside it)
    assert.equal(live.status, 'live');
    assert.equal(live.session.id, 's-older');
  });

  it('what uses a client, and a session\'s newest codes, are the same on the local server (Phase 10c-2a, F3)', async () => {
    await usageScene(ds);
    for (const clientId of ['c-kroger', 'c-dominos', 'c-acme']) assert.deepEqual(usageIds(await clientUsage(ds, clientId)), await usageFromWholeLists(ds, clientId), clientId);
    const kroger = usageIds(await clientUsage(ds, 'c-kroger'));
    assert.ok(kroger.sessions.includes(`kroger-${EARLIER}`) && kroger.sessions.includes(`kroger-${DAY}`) && kroger.sessions.includes('s-kroger-kickoff'), 'the seeded session and the two made here');
    assert.ok(kroger.tracks.length >= 8 && kroger.tokens.length >= 4, 'the seeded visits and codes are found by their session too');
    assert.deepEqual(usageIds(await clientUsage(ds, 'c-acme')), { live: false, sessions: [], tracks: [], tokens: [] });
    const codes = (await ds.listQrTokens()).filter((token) => token.sessionId === `kroger-${DAY}`).map((token) => token.id);
    assert.deepEqual((await recentCodes(ds, `kroger-${DAY}`, 'c-kroger')).map((token) => token.id), codes.reverse().slice(0, 6));
  });

  it('prints what was measured', () => {
    if (!measured.length) return;
    console.log('\nMeasured against the mocked SharePoint REST:');
    for (const [what, count, budget] of measured) console.log(`  ${String(count).padStart(3)}  ${budget ? `(budget ${budget})`.padEnd(13) : ''.padEnd(13)} ${what}`);
  });
});

// Phase 10b: every fake also holds the other set of lists (the prefixed ones; or the plain ones, when this suite is run a second time
// with PMS_TEST_LIST_PREFIX and its own lists are the prefixed ones). A request to them is answered, as a second copy's lists would
// answer on a real site, so nothing else in this suite would notice one: this does.
it('no request of this suite reached a list that is not its own', () => {
  assert.deepEqual(STRAYS.map((entry) => `${entry.method} ${entry.title}`), []);
  assert.deepEqual(UNINDEXED.map((entry) => `${entry.list}.${entry.unindexed}`), [], 'and none filtered on a column the schema does not index');
});

// Prompt 51, Phase D: the words and small rules AdminClients.svelte wrote inline until its state moved to lib/admin/clients-state.svelte.ts.
describe('Clients, its words and small rules (Prompt 51, Phase D)', () => {
  it('a client still in use is not deleted, and the toast says by what', () => {
    assert.deepEqual(clientUsedBy({ sessions: 0, tracks: 0, tokens: 0, live: false, activities: 0, answers: 0 }), []);
    assert.deepEqual(clientUsedBy({ sessions: 2, tracks: 1, tokens: 3, live: true, activities: 1, answers: 1 }),
      ['a session', 'a client track', 'a QR token', "today's live session", '1 activity', '1 recorded answer']);
    assert.deepEqual(clientUsedBy({ sessions: 0, tracks: 0, tokens: 0, live: false, activities: 4, answers: 12 }), ['4 activities', '12 recorded answers']);
    assert.equal(usedByText('Kroger', ['a session', '4 activities']), "Can't delete Kroger: it's used by a session, 4 activities.");
  });

  it('archive asks first; archive and restore say what happened', () => {
    assert.equal(archiveConfirm('Kroger'), 'Archive Kroger? It stops appearing on Today and cannot go live until you restore it. Nothing is deleted.');
    assert.equal(statusToast('Kroger', 'archived'), 'Kroger archived');
    assert.equal(statusToast('Kroger', 'active'), 'Kroger restored');
  });

  it('a check-in code that could not be made says why', () => {
    for (const code of ['session-not-active', 'session-missing', 'client-session-mismatch']) {
      assert.equal(qrFailureText({ code }, 'Kroger'), 'Kroger is not live. Go live with it on Today first; a check-in code joins the live session.', code);
    }
    assert.equal(qrFailureText({ code: 'visitor-required' }, 'Kroger'), 'The live session is set to guests with personal codes. Make their codes under Guests & QR, inside the client.');
    assert.equal(qrFailureText(new Error('Throttled'), 'Kroger'), 'Throttled');
    assert.equal(qrFailureText(null, 'Kroger'), 'Could not create a check-in code.');
    assert.equal(qrFailureText('nope', 'Kroger'), 'Could not create a check-in code.');
  });

  it('the address a check-in code is made for: a full http(s) address, and one the iPads can open', () => {
    assert.deepEqual(qrAddress('https://site.example/sites/pms/index.html'), { ok: true, warning: '' });
    assert.deepEqual(qrAddress('http://localhost:5173/'), { ok: true, warning: 'Participant devices cannot open localhost. Enter the address they use.' });
    assert.deepEqual(qrAddress('http://127.0.0.1/'), { ok: true, warning: 'Participant devices cannot open 127.0.0.1. Enter the address they use.' });
    assert.deepEqual(qrAddress('http://[::1]:8080/'), { ok: true, warning: 'Participant devices cannot open [::1]. Enter the address they use.' });
    for (const bad of ['', 'site.example/index.html', 'ftp://site.example/', 'not a url']) {
      assert.deepEqual(qrAddress(bad), { ok: false, warning: 'Enter a full address, like https://your-site/path/index.html.' }, bad);
    }
  });

  it('a tab card pressed puts the focus on Activities\u2019 or Brand\u2019s heading, and on nothing for the others', () => {
    assert.equal(tabHeadingId('brand'), 'brand-title');
    assert.equal(tabHeadingId('activities'), 'activities-heading');
    assert.equal(tabHeadingId('team'), '');
    assert.equal(tabHeadingId('guests'), '');
  });
});
