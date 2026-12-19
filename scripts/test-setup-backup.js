// Prompt 50, Phase D, and Prompt 73: Setup's Backup builds, in the browser, a file of the site's own lists. Since Prompt 73 it is version 2 of the
// file ({ version: 2, app, schema, takenAt, site, part, includes, missingColumns, pictures, counts, data }): the content, the people, the site's
// settings, and with "Include answers" the guests, iPads and answers; never the admins' hashes. It is read back before it is called ready. A version 1
// file ({ version: 1, data }, what `npm run export:sharepoint` makes and what Backup made until Prompt 73) is still what Moving content's old path
// imports: imported into an empty site it gives back the same content, and into the site it came from it changes nothing (that test now makes its
// version 1 file from the version 2 one, list for list, since Backup no longer writes version 1). And Copy as pms-config.txt prints the settings in
// use in the file's own format (lib/setup/setup-deployment.js configText). scripts/test-setup-restore.js holds the restore.
// Run: node --test scripts/test-setup-backup.js (part of npm test).
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import * as staff from '../migration/src/lib/data/setupService.js';
import { wrongSetting } from '../migration/src/lib/settings/deploy-settings.js';
import { BACKUP_LISTS, backupFileName, createBackupWriter, describeBackup, readBack } from '../migration/src/lib/setup/backup.js';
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

  it('holds the content, the people and the settings always, the visits when asked, the email log only when asked, and never the admins', () => {
    assert.deepEqual(BACKUP_LISTS.content, CONTENT, 'the lists a version 1 import puts on a site, in its order');
    assert.deepEqual(BACKUP_LISTS.people, ['users', 'roleassignments', 'auditlog']);
    assert.deepEqual(BACKUP_LISTS.answers, ['visitorroster', 'qrtokens', 'tracks', 'responses', 'uservisitlogs', 'sessionsummary']);
    assert.deepEqual(BACKUP_LISTS.mail, ['mailoutbox']);
    assert.deepEqual(BACKUP_LISTS.settings, ['appsettings']);
    assert.ok(!Object.values(BACKUP_LISTS).flat().includes('adminusers'));
  });

  it('is read back before it is ready: every part parses, holds the counts that were read and no id twice; anything else is refused in words', async () => {
    const writer = createBackupWriter({ site: 'https://tenant.example/sites/cec', takenAt: '2026-12-08T09:05:00.000Z', schema: 14, includes: ['clients', 'sessions'] });
    await writer.add('clients', [{ id: 'c-a', name: 'A' }]);
    await writer.add('sessions', [{ id: 's1', clientId: 'c-a' }, { id: 's2', clientId: 'c-gone' }]);
    const counts = { clients: 1, sessions: 2 };
    const parts = writer.finish({ counts, missingColumns: {}, pictures: ['a.png'], name: (part) => `x-${part.n}.json` });
    assert.equal(parts.length, 1);
    const file = JSON.parse(await parts[0].blob.text());
    assert.deepEqual(Object.keys(file), ['version', 'app', 'schema', 'takenAt', 'site', 'part', 'includes', 'missingColumns', 'pictures', 'pictureFolder', 'counts', 'data']);
    assert.deepEqual([file.version, file.schema, file.site, file.part, file.pictures, file.counts], [2, 14, 'https://tenant.example/sites/cec', { n: 1, of: 1 }, ['a.png'], counts]);
    assert.deepEqual(file.data, { clients: [{ id: 'c-a', name: 'A' }], sessions: [{ id: 's1', clientId: 'c-a' }, { id: 's2', clientId: 'c-gone' }] });
    const good = await readBack(parts, counts);
    assert.equal(good.ok, true);
    assert.match(good.words, /^1 client, 2 sessions/);
    assert.match(good.words, /1 record points to a client that is not in the file/, 'an orphan is counted in words, and is not a failure');
    assert.deepEqual(await readBack(parts, { ...counts, sessions: 3 }), { ok: false, words: 'The file could not be read back: it holds 2 sessions, and 3 were read.' });
    const cut = [{ ...parts[0], blob: new Blob([(await parts[0].blob.text()).slice(0, -3)]) }];
    assert.match((await readBack(cut, counts)).words, /^The file could not be read back: it is not whole/);
    const twice = createBackupWriter({ site: null, takenAt: '2026-12-08T09:05:00.000Z', schema: 14, includes: ['clients'] });
    await twice.add('clients', [{ id: 'c-a' }, { id: 'c-a' }]);
    assert.match((await readBack(twice.finish({ counts: { clients: 2 }, missingColumns: {}, pictures: [] }), { clients: 2 })).words, /^The file could not be read back: the id c-a is twice in clients/);
  });

  it('a file says plainly which lists it holds and which it does not, in either version', () => {
    const v1 = describeBackup({ version: 1, data: { clients: [], sections: [], questions: [], options: [], sessions: [] } });
    assert.deepEqual([v1.ok, v1.version], [true, 1]);
    assert.deepEqual(v1.lacks.slice(0, 2), ['brandtemplates', 'users']);
    const v2 = describeBackup({ version: 2, app: 'PMS', schema: 14, takenAt: '2026-12-08T09:05:00.000Z', site: 'https://tenant.example/sites/cec', part: { n: 1, of: 1 }, includes: ['clients'], missingColumns: {}, pictures: [], counts: { clients: 0 }, data: { clients: [] } });
    assert.deepEqual([v2.ok, v2.version, v2.holds], [true, 2, ['clients']]);
    assert.match(v2.words, /does not hold/);
    assert.ok(v2.lacks.includes('responses'));
    assert.equal(describeBackup({ version: 3, data: {} }).ok, false);
    assert.equal(describeBackup([]).ok, false);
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

  it('reads every list it holds and, with answers, the iPads and their answers; writes nothing; holds no admin', async () => {
    const fake = await busySite();
    fake.reset();
    const steps = [];
    const { parts, counts, state } = await takeBackup({ data: ds, staff, includeAnswers: true, gapMs: 0, onProgress: (step) => steps.push(step) });
    assert.equal(state, 'done');
    assert.equal(fake.writes().length, 0);
    assert.equal(parts.length, 1);
    const backup = JSON.parse(await parts[0].blob.text());
    assert.equal(backup.version, 2);
    assert.deepEqual(Object.keys(backup.data), ['clients', 'brandtemplates', 'sections', 'questions', 'options', 'sessions', 'users', 'roleassignments', 'visitorroster', 'qrtokens', 'tracks', 'responses', 'uservisitlogs', 'sessionsummary', 'auditlog', 'appsettings']);
    assert.equal(counts.clients, 2);
    assert.equal(backup.data.tracks.length, 1);
    assert.equal(backup.data.responses.length, 1);
    assert.equal(backup.data.responses[0].responses[0].firstAnswer, 'x', 'an answer as saved');
    assert.ok(!JSON.stringify(backup).includes('f'.repeat(64)), 'no admin\'s hash');
    assert.ok(steps.length > 3 && steps.every((step) => typeof step.list === 'string'), 'progress names the list it is reading');
    assert.deepEqual([steps.at(-1).done, steps.at(-1).total], [steps.at(-1).total, steps.at(-1).total]);
    const without = await takeBackup({ data: ds, staff, includeAnswers: false, gapMs: 0 });
    assert.deepEqual(Object.keys(JSON.parse(await without.parts[0].blob.text()).data), ['clients', 'brandtemplates', 'sections', 'questions', 'options', 'sessions', 'users', 'roleassignments', 'auditlog', 'appsettings']);
  });

  it('round-trips with Moving content: into an empty site it gives back the same content; into its own site it changes nothing', async () => {
    await busySite();
    const taken = await takeBackup({ data: ds, staff, includeAnswers: true, gapMs: 0 });
    const held = JSON.parse(await taken.parts[0].blob.text()).data;
    // (A version 1 file of the same content: what Backup wrote until Prompt 73, and what the old path imports.)
    const file = { version: 1, data: Object.fromEntries(CONTENT.map((list) => [list, held[list]])) };
    const before = createSharePointFake();
    before.install();
    ds.configure({ sharePoint: before.settings });
    const results = await importSeed(ds, file);
    assert.ok(results.every((result) => result.status === 'Imported'), 'everything is put on the empty site');
    const again = JSON.parse(await (await takeBackup({ data: ds, staff, includeAnswers: false, gapMs: 0 })).parts[0].blob.text()).data;
    for (const list of CONTENT) assert.deepEqual(byId(again[list]), byId(held[list]), `${list} comes back the same`);
    before.reset();
    const twice = await importSeed(ds, file);
    assert.ok(twice.every((result) => result.status === 'Skipped existing'));
    assert.equal(before.writes().length, 0, 'into the site it came from, it changes nothing');
  });

  it('Stop part way says so and gives no file', async () => {
    await busySite();
    const stop = new AbortController();
    stop.abort();
    const result = await takeBackup({ data: ds, staff, includeAnswers: true, signal: stop.signal });
    assert.equal(result.state, 'stopped');
    assert.equal(result.parts, null);
  });
});
