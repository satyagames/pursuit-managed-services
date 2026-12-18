// Prompt 50, Phase C: Setup's Clients (Manage). The rules as plain JS (lib/setup/clients-browser.js: each client's counts and status, the pictures that
// are the client's own to remove, which clients Remove sample clients may take, and the words), and a client deleted for good on the mocked SharePoint
// (lib/setup/client-tools.js): a real cascade, children first (its sessions through Results' own Delete session, what is left keyed by the client, its
// answer options, questions and activities, its own picture files, then the client item), a live client refused in words, a 403 that names its list,
// a run stopped part way and run again, numbers that changed refused, and the sample clients removed only while they are still unconfirmed samples.
// Run: node --test scripts/test-setup-clients.js (also part of npm test).
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import { SESSION_OWNED } from '../migration/src/lib/admin/session-delete.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { NO_SAMPLES, SAMPLE_PHRASE, clientRows, clientWords, liveClientWords, ownPictures, sampleTargets } from '../migration/src/lib/setup/clients-browser.js';
import { previewClientDelete, readClientsIndex, runClientDelete } from '../migration/src/lib/setup/client-tools.js';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const FAST = { gapMs: 0 };
const SITE = 'https://tenant.example';

// ---- The rules --------------------------------------------------------------------------------------------------------------------------------

describe('the clients, as rows and words (Prompt 50, Phase C)', () => {
  it('each client with its sessions, activities, questions, iPads that saved answers and its own pictures; live and sample marked', () => {
    const rows = clientRows({
      clients: [
        { id: 'c-b', name: 'Beta', status: 'archived', theme: { assets: { logo: `${SITE}/l/beta-logo-0123456789.png` } } },
        { id: 'c-a', name: 'Alpha', theme: {} },
      ],
      sessions: [{ id: 's1', clientId: 'c-a' }, { id: 's2', clientId: 'c-a' }, { id: 's3', clientId: 'c-b' }],
      sections: [{ id: 'a1', clientId: 'c-a', questionIds: ['q1', 'q2'] }, { id: 'b1', clientId: 'c-b', questionIds: ['q3'] }, { id: 'shared', clientId: '', questionIds: ['q9'] }],
      options: [{ id: 'o1', questionId: 'q1', imageUrl: `${SITE}/l/alpha-tile-0123456789.webp` }],
      tracks: [{ id: 't1', clientId: 'c-a' }, { id: 't2', clientId: 'c-a' }],
      answerIds: ['t1'],
      liveClientIds: ['c-a'],
    });
    assert.deepEqual(rows.map((row) => row.name), ['Alpha', 'Beta'], 'by name');
    assert.deepEqual(rows[0], { id: 'c-a', name: 'Alpha', status: 'Active', live: true, sample: false, sessions: 2, activities: 1, questions: 2, answered: 1, pictures: 1 });
    assert.deepEqual({ ...rows[1], id: undefined }, { id: undefined, name: 'Beta', status: 'Archived', live: false, sample: false, sessions: 1, activities: 1, questions: 1, answered: 0, pictures: 1 });
  });

  it('a client\'s own pictures: its uploads in its theme, its logo and its answer options; never a seeded picture, another client\'s file, or one another client uses', () => {
    const own = (name) => `${SITE}/sites/cec/ClientLogos/${name}`;
    const client = { id: 'c-kroger', name: 'Kroger', logoUrl: own('kroger-logo-aaaaaaaaaa.png'), theme: { assets: { hero: own('kroger-hero-bbbbbbbbbb.webp'), logo: own('kroger-logo-aaaaaaaaaa.png') }, nested: [{ deep: own('kroger-background-cccccccccc.jpg') }] } };
    const options = [{ imageUrl: own('kroger-tile-dddddddddd.png') }, { imageUrl: own('kroger-tile-eeeeeeeeee.png') }, { imageUrl: own('dominos-tile-ffffffffff.png') }, { imageUrl: '/assets/images/clients/kroger-seed.png' }];
    const urls = ownPictures({ client, options, others: [{ theme: {}, logoUrl: '' }], otherOptions: [{ imageUrl: own('kroger-tile-eeeeeeeeee.png') }] });
    assert.deepEqual(urls.map((url) => url.split('/').pop()).sort(), ['kroger-background-cccccccccc.jpg', 'kroger-hero-bbbbbbbbbb.webp', 'kroger-logo-aaaaaaaaaa.png', 'kroger-tile-dddddddddd.png']);
  });

  it('the preview in words, and the live client refused in words', () => {
    assert.equal(clientWords({ clients: 1, sessions: 2, answers: 3, ipads: 4, codes: 5, activities: 3, questions: 10, options: 40, pictures: 2 }),
      '1 client: 2 sessions (3 answers, 4 iPads, 5 guest codes), 3 activities, 10 questions, 40 answer options, 2 pictures');
    assert.equal(liveClientWords('Kroger'), "Kroger has a live session. End it in Today, or stop it in Setup's Live sessions, before deleting the client.");
  });

  it('Remove sample clients takes the seeds\' Kroger and Domino\'s while they are unconfirmed samples, and nothing else', () => {
    const seeded = samplePack().clients;
    assert.deepEqual(sampleTargets(seeded).map((client) => client.id).sort(), ['c-dominos', 'c-kroger']);
    const confirmed = seeded.map((client) => (client.id === 'c-kroger' ? { ...client, theme: { ...client.theme, sample: { ...client.theme.sample, confirmedBy: 'Casey', confirmedAt: '2026-11-01T00:00:00Z' } } } : client));
    assert.deepEqual(sampleTargets(confirmed).map((client) => client.id), ['c-dominos'], 'a sample somebody confirmed is in real use');
    assert.deepEqual(sampleTargets([{ id: 'c-kroger', name: 'Kroger', createdAt: '2026-12-01T09:00:00Z', theme: {} }]), [], 'a Kroger made by hand is not a sample');
    assert.equal(NO_SAMPLES, 'No sample clients here.');
    assert.equal(SAMPLE_PHRASE, 'REMOVE SAMPLE CLIENTS');
  });
});

// ---- On the mocked SharePoint ----------------------------------------------------------------------------------------------------------------------

const PNG = (extra) => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode(`IHDR..${extra}`)])], { type: 'image/png' });
const KROGER_SESSION = 'kroger-2026-10-11';

/** Kroger: a session (ended, an iPad with answers), its logo and a tile of its own uploaded, and a tile Domino's uses too; Domino's live. */
async function scene() {
  await seedPack(ds, samplePack());
  await ds.activateClient('c-kroger', '2026-10-11');
  const track = await ds.beginVisit(crypto.randomUUID(), KROGER_SESSION, 'c-kroger');
  const section = await ds.getSection((await ds.getSession(KROGER_SESSION)).sectionIds[0]);
  await ds.saveParticipantResponses({ trackId: track.id, sessionId: KROGER_SESSION, clientId: 'c-kroger', responses: [{ questionId: section.questionIds[0], answer: 'x', firstAnswer: 'x', attempts: 1, correct: null }] });
  await ds.endSession(KROGER_SESSION);
  const logo = await ds.uploadClientAsset(PNG('logo'), 'kroger-logo-0123456789.png');
  const tile = await ds.uploadClientAsset(PNG('tile'), 'kroger-tile-0123456789.png');
  const shared = await ds.uploadClientAsset(PNG('shared'), 'kroger-tile-abcdefabcd.png');
  const kroger = await ds.getClient('c-kroger');
  await ds.updateClient('c-kroger', { theme: { ...kroger.theme, assets: { ...(kroger.theme?.assets ?? {}), logo: logo.url } } });
  const krogerQuestion = await ds.getQuestion(section.questionIds[0]);
  await ds.updateOption(krogerQuestion.optionIds[0], { imageUrl: tile.url });
  await ds.updateOption(krogerQuestion.optionIds[1], { imageUrl: shared.url });
  const dominos = (await ds.listSections()).find((each) => each.clientId === 'c-dominos');
  const dominosQuestion = await ds.getQuestion(dominos.questionIds[0]);
  await ds.updateOption(dominosQuestion.optionIds[0], { imageUrl: shared.url });
  await ds.activateClient('c-dominos', '2026-12-08');
  return { logo, tile, shared };
}

/** Every item of a list, as the data service reads it. */
const all = async (list) => (await ds.readLists([{ list }]))[0];
const refusing = (list) => ({ ...ds, deleteByKey: async (name, key) => { if (name === list) throw Object.assign(new Error('refused (403)'), { status: 403 }); return ds.deleteByKey(name, key); } });

describe('Clients on the mocked SharePoint (Prompt 50, Phase C)', () => {
  let fake;
  let files;
  beforeEach(async () => {
    fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    files = await scene();
    fake.reset();
  });
  after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

  it('the index: each client with its counts, the live one marked, in two requests', async () => {
    const { rows } = await readClientsIndex();
    const kroger = rows.find((row) => row.id === 'c-kroger');
    assert.equal(kroger.sessions, 1);
    assert.equal(kroger.answered, 1);
    assert.equal(kroger.pictures, 2, 'its logo and its own tile; the tile Domino\'s uses too is not counted');
    assert.equal(kroger.sample, true);
    assert.equal(rows.find((row) => row.id === 'c-dominos').live, true);
    assert.equal(fake.requests.filter((entry) => !entry.batched).length, 2, fake.requests.filter((entry) => !entry.batched).map((entry) => entry.path).join('\n'));
  });

  it('a preview counts what would go and writes nothing; the live client is refused in words', async () => {
    const preview = await previewClientDelete(['c-kroger']);
    assert.equal(preview.refused, '');
    assert.equal(preview.totals.clients, 1);
    assert.equal(preview.totals.sessions, 1);
    assert.equal(preview.totals.answers, 1);
    assert.equal(preview.totals.pictures, 2);
    assert.ok(preview.totals.activities > 0 && preview.totals.questions > 0 && preview.totals.options > 0);
    assert.match(preview.words, /^1 client: 1 session \(1 answer, 1 iPad, \d+ guest codes?\), \d+ activities, \d+ questions, \d+ answer options, 2 pictures$/);
    assert.equal(fake.writes().length, 0);
    assert.equal((await previewClientDelete(['c-dominos'])).refused, liveClientWords("Domino's"));
  });

  it('the cascade, children first: the sessions\' data, then options, questions, activities, the client\'s own pictures, and the client last', async () => {
    const dominosBefore = (await all('sections')).filter((each) => each.clientId === 'c-dominos').length;
    const preview = await previewClientDelete(['c-kroger']);
    const result = await runClientDelete(preview, FAST);
    assert.equal(result.state, 'done', result.words);
    assert.match(result.words, /^Deleted 1 client: /);
    for (const list of ['clients', 'sessions', 'sections']) assert.equal((await all(list)).filter((each) => each.id === 'c-kroger' || each.clientId === 'c-kroger').length, 0, `nothing of Kroger in ${list}`);
    for (const { list, key } of SESSION_OWNED) assert.equal((await ds.listItemKeys(list, { [key]: KROGER_SESSION })).length, 0, `nothing of its session in ${list}`);
    assert.equal((await all('sections')).filter((each) => each.clientId === 'c-dominos').length, dominosBefore, 'Domino\'s keeps its activities');
    const recycled = fake.recycled.map((file) => file.path.split('/').pop()).sort();
    assert.deepEqual(recycled, ['kroger-logo-0123456789.png', 'kroger-tile-0123456789.png'], 'its own pictures, not the one Domino\'s uses');
    const order = fake.writes().map((entry) => (/\/recycle\(\)/.test(entry.path) ? 'picture' : entry.list));
    const first = (name) => order.indexOf(name);
    const last = (name) => order.lastIndexOf(name);
    // (Prompt 52, Phase 3: a session owns its copy of the activities, which goes with the session's data, before the session item. What is left of the
    // content after the last session is the client's template: options, questions, then activities.)
    const template = order.slice(last('sessions') + 1);
    assert.ok(order.slice(0, last('sessions')).includes('sections'), 'the sessions\' own activities go with the sessions\' data');
    assert.ok(template.includes('options') && template.includes('questions') && template.includes('sections'), 'the sessions before the template\'s content');
    assert.ok(template.lastIndexOf('options') < template.indexOf('questions') && template.lastIndexOf('questions') < template.indexOf('sections'), 'options, questions, then activities');
    assert.ok(last('sections') < first('picture') && last('picture') < first('clients'), 'then the pictures, then the client');
    assert.equal(order.at(-1), 'clients');
  });

  it('a 403 stops the run at that list and names it; the client stays, to be deleted again', async () => {
    const result = await runClientDelete(await previewClientDelete(['c-kroger']), { ...FAST, data: refusing('sections') });
    assert.equal(result.state, 'refused');
    assert.match(result.words, new RegExp(`^Your account may not delete items in ${ds.sharePointListTitles().sections}, so the delete stopped there\\.`));
    assert.ok((await all('clients')).some((each) => each.id === 'c-kroger'));
  });

  it('Stop part way leaves the client in place; run again, it deletes only what is left', async () => {
    const stop = new AbortController();
    const preview = await previewClientDelete(['c-kroger']);
    const result = await runClientDelete(preview, { ...FAST, concurrency: 1, signal: stop.signal, onProgress: ({ done }) => { if (done === 8) stop.abort(); } });
    assert.equal(result.state, 'stopped');
    assert.match(result.words, /^Stopped: \d+ items? (is|are) left\./);
    assert.ok((await all('clients')).some((each) => each.id === 'c-kroger'), 'the client item is the last to go');
    const again = await previewClientDelete(['c-kroger']);
    assert.equal((await runClientDelete(again, FAST)).state, 'done');
    assert.equal((await all('clients')).some((each) => each.id === 'c-kroger'), false);
  });

  it('numbers that changed since the preview stop the run before anything is deleted', async () => {
    const preview = await previewClientDelete(['c-kroger']);
    const question = (await all('questions')).find((each) => (preview.plans[0].questionIds ?? []).includes(each.id));
    fake.add('options', { AppId: 'o-late', Title: 'o-late', QuestionId: question.id, Label: 'Late' });
    const result = await runClientDelete(preview, FAST);
    assert.equal(result.state, 'changed');
    assert.match(result.words, /^Something changed while this was open: there are now /);
    assert.equal(fake.writes().length, 0);
  });

  it('Remove sample clients: the seeds\' two, once neither is live; a client made by hand stays', async () => {
    await ds.createClient({ id: 'c-acme', name: 'Acme', status: 'active', createdAt: '2026-12-01T00:00:00Z' });
    const refused = await previewClientDelete(sampleTargets((await readClientsIndex()).clients).map((client) => client.id));
    assert.equal(refused.refused, liveClientWords("Domino's"));
    await ds.stopLive('dominos-2026-12-08'); // (Prompt 72: live is the session's own row; until then this cleared the one pointer in AppSettings)
    const ids = sampleTargets((await readClientsIndex()).clients).map((client) => client.id).sort();
    assert.deepEqual(ids, ['c-dominos', 'c-kroger']);
    assert.equal((await runClientDelete(await previewClientDelete(ids), FAST)).state, 'done');
    assert.deepEqual((await all('clients')).map((each) => each.id), ['c-acme']);
    assert.deepEqual(sampleTargets((await readClientsIndex()).clients), []);
  });
});
