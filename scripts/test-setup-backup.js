// Prompt 50, Phase D: Setup's Backup builds, in the browser, the seed file `npm run export:sharepoint` makes ({ version: 1, data }), from the site's own
// lists, with the sessions' answers when "Include answers" is on and never the admins' hashes; it is read back before it is called ready, and it is the
// format Moving content imports: imported into an empty site it gives back the same content, and into the site it came from it changes nothing. And
// Copy as pms-config.txt prints the settings in use in the file's own format (lib/setup/setup-deployment.js configText). Run:
// node --test scripts/test-setup-backup.js (part of npm test).
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import { wrongSetting } from '../migration/src/lib/settings/deploy-settings.js';
import { BACKUP_LISTS, backupFileName, backupText, readBack } from '../migration/src/lib/setup/backup.js';
import { takeBackup } from '../migration/src/lib/setup/backup-tools.js';
import { configText } from '../migration/src/lib/setup/setup-deployment.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { importSeed } from '../migration/src/lib/setup/setup-import.js';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
// (Prompt 54, Phase 5: and the brand templates, which the import puts back as well; scripts/test-setup-starters.js holds their round trip.)
const CONTENT = ['clients', 'sections', 'questions', 'options', 'sessions', 'brandtemplates'];

describe('the backup file, as plain rules (Prompt 50, Phase D)', () => {
  it('is named for the site and the minute it was taken', () => {
    assert.equal(backupFileName('https://tenant.example/sites/cec', new Date(2026, 11, 8, 9, 5)), 'pms-backup-cec-2026-12-08-0905.json');
    assert.equal(backupFileName('https://tenant.example', new Date(2026, 0, 2, 17, 45)), 'pms-backup-tenant-example-2026-01-02-1745.json');
    assert.equal(backupFileName(null, new Date(2026, 0, 2, 17, 45)), 'pms-backup-local-2026-01-02-1745.json');
  });

  it('holds the content lists always, the answers when asked, and never the admins', () => {
    assert.deepEqual(BACKUP_LISTS.content, CONTENT, 'the lists the import puts on a site, in its order');
    assert.deepEqual(BACKUP_LISTS.answers, ['tracks', 'responses']);
    assert.ok(![...BACKUP_LISTS.content, ...BACKUP_LISTS.answers].includes('adminusers'));
  });

  it('is read back before it is ready: a file that parses to the counts that were read; anything else is refused in words', () => {
    const backup = { version: 1, data: { clients: [{ id: 'c-a' }], sections: [], questions: [], options: [], sessions: [{ id: 's1' }, { id: 's2' }] } };
    const counts = { clients: 1, sections: 0, questions: 0, options: 0, sessions: 2 };
    const text = backupText(backup);
    assert.deepEqual(JSON.parse(text), backup);
    assert.deepEqual(readBack(text, counts), { ok: true, words: '1 client, 0 activities, 0 questions, 0 answer options, 2 sessions' });
    assert.deepEqual(readBack(text.slice(0, -2), counts).ok, false);
    assert.match(readBack(text.slice(0, -2), counts).words, /^The file could not be read back/);
    assert.deepEqual(readBack(text, { ...counts, sessions: 3 }), { ok: false, words: 'The file could not be read back: it holds 2 sessions, and 3 were read.' });
  });

  it('Copy as pms-config.txt: the settings in use, in the file\'s format; what the page works out for itself is left out', () => {
    const text = configText({
      known: { siteUrl: 'https://tenant.example/sites/cec', batch: true, listPrefix: 'PMS3', logoLibrary: 'PMS3ClientLogos', label: 'PMS', support: { name: 'Help desk' } },
      sources: { siteUrl: 'derived', batch: 'default', listPrefix: 'file', logoLibrary: 'default', label: 'built in', support: 'file' },
    });
    assert.equal(text, '{\n  "configVersion": 1,\n  "listPrefix": "PMS3",\n  "support": {\n    "name": "Help desk"\n  },\n  "label": "PMS"\n}\n');
    assert.equal(wrongSetting(JSON.parse(text)), '', 'a file the page accepts');
    assert.equal(configText({ known: { siteUrl: 'https://tenant.example/sites/cec', listPrefix: '' }, sources: { siteUrl: 'file', listPrefix: 'file' } }),
      '{\n  "configVersion": 1,\n  "siteUrl": "https://tenant.example/sites/cec",\n  "listPrefix": ""\n}\n', 'a value the file gave is kept, even one the page could work out');
  });
});

/** A site with the sample clients, a session with an iPad that answered, and an admin. */
async function busySite() {
  const fake = createSharePointFake();
  fake.install();
  ds.configure({ sharePoint: fake.settings });
  await seedPack(ds, samplePack());
  await ds.activateClient('c-kroger', '2026-10-11');
  const track = await ds.beginVisit(crypto.randomUUID(), 'kroger-2026-10-11', 'c-kroger');
  const section = await ds.getSection((await ds.getSession('kroger-2026-10-11')).sectionIds[0]);
  await ds.saveParticipantResponses({ trackId: track.id, sessionId: 'kroger-2026-10-11', clientId: 'c-kroger', responses: [{ questionId: section.questionIds[0], answer: 'x', firstAnswer: 'x', attempts: 1, correct: null }] });
  await ds.addAdminUser({ id: 'admin-1', name: 'Asha', pin: 'f'.repeat(64) });
  return fake;
}
const byId = (records) => [...records].sort((a, b) => String(a.id).localeCompare(String(b.id)));

describe('Backup on the mocked SharePoint (Prompt 50, Phase D)', () => {
  after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

  it('reads every content list and, with answers, the iPads and their answers; writes nothing; holds no admin', async () => {
    const fake = await busySite();
    fake.reset();
    const steps = [];
    const { backup, counts, state } = await takeBackup({ includeAnswers: true, onProgress: (step) => steps.push(step) });
    assert.equal(state, 'done');
    assert.equal(fake.writes().length, 0);
    assert.equal(backup.version, 1);
    assert.deepEqual(Object.keys(backup), ['version', 'data'], 'the seed file\'s own shape');
    assert.deepEqual(Object.keys(backup.data), [...CONTENT, 'tracks', 'responses']);
    assert.equal(counts.clients, 2);
    assert.equal(backup.data.tracks.length, 1);
    assert.equal(backup.data.responses.length, 1);
    assert.equal(backup.data.responses[0].responses[0].firstAnswer, 'x', 'an answer as saved');
    assert.ok(!JSON.stringify(backup).includes('f'.repeat(64)), 'no admin\'s hash');
    assert.deepEqual(steps.at(-1), { done: steps.at(-1).total, total: steps.at(-1).total });
    const without = await takeBackup({ includeAnswers: false });
    assert.deepEqual(Object.keys(without.backup.data), CONTENT);
  });

  it('round-trips with Moving content: into an empty site it gives back the same content; into its own site it changes nothing', async () => {
    await busySite();
    const { backup } = await takeBackup({ includeAnswers: true });
    const file = JSON.parse(backupText(backup));
    const before = createSharePointFake();
    before.install();
    ds.configure({ sharePoint: before.settings });
    const results = await importSeed(ds, file);
    assert.ok(results.every((result) => result.status === 'Imported'), 'everything is put on the empty site');
    const again = await takeBackup({ includeAnswers: false });
    for (const list of CONTENT) assert.deepEqual(byId(again.backup.data[list]), byId(backup.data[list]), `${list} comes back the same`);
    before.reset();
    const twice = await importSeed(ds, file);
    assert.ok(twice.every((result) => result.status === 'Skipped existing'));
    assert.equal(before.writes().length, 0, 'into the site it came from, it changes nothing');
  });

  it('Stop part way says so and gives no file', async () => {
    await busySite();
    const stop = new AbortController();
    stop.abort();
    const result = await takeBackup({ includeAnswers: true, signal: stop.signal });
    assert.equal(result.state, 'stopped');
    assert.equal(result.backup, null);
  });
});
