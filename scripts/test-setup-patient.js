// Prompt 73, Phase 5: Create on a slow SharePoint. The owner's Create of PMSClientSessions was not answered in 20 s, and Create stopped though
// the list was being made. Setup's long writes now wait 60 s (lib/data/bulk.js sendPatiently, through Setup's own door; every page's request
// still waits 20 s), and a write that is not answered in time is neither assumed failed nor assumed made: the list or the column is read, and
// only when it is not there is the write sent again, three times at most; then Create stops with words that say nothing is wrong.
// On the mocked SharePoint (scripts/sharepoint-fake.js: delayNext answers late, loseNext loses the request on the way).
// Run: node --test scripts/test-setup-patient.js (also part of npm test)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LISTS } from '../migration/src/lib/schema/pms-schema.js';
import { CREATE_TRIES, SLOW, create, showPlan, siteApi } from '../migration/src/lib/setup/provision.js';
import { createSharePointFake } from './sharepoint-fake.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVERYTHING = [...Object.keys(LISTS), 'logoLibrary'];
const WAIT = 80; // (the test's own "60 s")

let pages = 0;
async function siteWith(options = {}) {
  const fake = createSharePointFake({ schemaVersion: null, ...options });
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?patient=${pages += 1}`);
  const setup = await import(`../migration/src/lib/data/setupService.js?patient=${pages}`);
  ds.configure({ sharePoint: fake.settings });
  const api = siteApi(ds, { sendPatiently: (method, resource, body, headers) => setup.sendPatiently(method, resource, body, headers, WAIT) });
  return { fake, ds, api, titles: ds.sharePointListTitles() };
}
const createNow = async (site) => {
  const { plan } = await showPlan(site.api, site.titles);
  const progress = [];
  const lists = [];
  const result = await create(site.api, plan, { onProgress: (line) => progress.push(line), onLists: (done, total) => lists.push(`${done} of ${total}`), gapMs: 0 });
  return { plan, result, progress, lists };
};

describe('Create on a slow SharePoint (Prompt 73, Phase 5)', () => {
  it('a list whose answer comes too late is read, found, and not created twice; Create goes on to the end', async () => {
    const site = await siteWith({ without: EVERYTHING });
    let seen = 0;
    // (The create of the third list is carried out, and answered after Setup's wait has ended.)
    site.fake.delayNext({ ms: WAIT * 4, when: (asked) => asked.method === 'POST' && asked.path.endsWith('/web/lists') && (seen += 1) === 3 });
    const { plan, result, lists } = await createNow(site);
    assert.equal(result.ok, true, result.summary);
    const asked = site.fake.writes().filter((entry) => entry.path.endsWith('/web/lists')).map((entry) => entry.list);
    assert.equal(asked.length, plan.lists.length, 'each list was asked for once: the read found the one whose answer was late');
    assert.equal(new Set(asked).size, asked.length);
    assert.equal(result.done.lists.length, plan.lists.length);
    assert.equal(lists.at(-1), `${plan.lists.length} of ${plan.lists.length}`, 'the card is told how many lists are made, as each is');
    assert.equal((await showPlan(site.api, site.titles)).plan.empty, true, 'nothing is left to create');
  });

  it('a column whose answer comes too late is read back, and not created twice', async () => {
    const site = await siteWith({ without: ['sessions.Sequence'] });
    site.fake.delayNext({ ms: WAIT * 4, when: (asked) => asked.path.endsWith('/createfieldasxml') });
    const { result } = await createNow(site);
    assert.equal(result.ok, true, result.summary);
    assert.equal(site.fake.writes().filter((entry) => entry.path.endsWith('/createfieldasxml')).length, 1);
    assert.deepEqual(result.done.columns.map((column) => column.name), ['Sequence']);
  });

  it('a write that never arrives is sent again after a read finds nothing, three times at most; then Create says SharePoint is slow, how many lists are made, and to press Create again', async () => {
    const site = await siteWith({ without: EVERYTHING });
    // Once lost: the read finds no list, the second send makes it.
    site.fake.loseNext({ times: 1, when: (asked) => asked.method === 'POST' && asked.path.endsWith('/web/lists') });
    const once = await createNow(site);
    assert.equal(once.result.ok, true, once.result.summary);
    assert.equal(site.fake.lost.length, 1);
    assert.equal(site.fake.lists.size >= Object.keys(LISTS).length, true);

    // Lost every time: three sends, then it stops, in words that say nothing is wrong.
    const slow = await siteWith({ without: EVERYTHING });
    slow.fake.loseNext({ times: Infinity, when: (asked) => asked.method === 'POST' && asked.path.endsWith('/web/lists') });
    const { plan, result } = await createNow(slow);
    assert.equal(result.ok, false);
    assert.equal(slow.fake.lost.length, CREATE_TRIES, 'three tries, each after a read that found nothing');
    assert.equal(result.summary, `${SLOW} 0 of the plan's ${plan.lists.length} lists are made.`);
    assert.equal(SLOW, 'SharePoint is slow: it is still working. Press Create again, it carries on.');
    assert.equal(slow.fake.writes().length, 0, 'nothing reached the site');

    // Pressed again once the site answers: it carries on to the end.
    slow.fake.clearFaults();
    const again = await createNow(slow);
    assert.equal(again.result.ok, true, again.result.summary);
  });

  it('a refusal is still a refusal at once: a 403 is not tried three times', async () => {
    const site = await siteWith({ without: EVERYTHING });
    site.fake.forbid();
    const { result } = await createNow(site);
    assert.equal(result.ok, false);
    assert.match(result.summary, /^Your account cannot create lists on this site\./);
    assert.equal(site.fake.count((entry) => entry.method === 'POST' && entry.path.endsWith('/web/lists')), 1);
  });
});

describe('who waits how long (Prompt 73, Phase 5)', () => {
  const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

  it('every page\'s request waits 20 s as it did; only a call through Setup\'s door may wait longer, and the participant page\'s build drops even that', () => {
    const core = read('migration/src/lib/data/core.js');
    assert.match(core, /AbortSignal\.timeout\(typeof __PMS_PARTICIPANT__ === 'undefined' \? arguments\[2\]\?\.wait \?\? 20_000 : 20_000\)/);
    assert.equal(core.split('20_000').length - 1, 5, 'the page\'s wait is spelled where it was, and in the one line that may lengthen it');
    assert.match(read('migration/src/lib/data/bulk.js'), /const LONG_WAIT = 60_000;/);
  });

  it('Create is handed the patient write; the Lists card says how many lists are made while it runs', () => {
    assert.match(read('migration/src/lib/setup/setupData.ts'), /create\(siteApi\(dataService as never, setupService as never\), plan, \{ onProgress, onLists \}\)/);
    const card = read('migration/src/setup/ListsCard.svelte');
    assert.match(card, /data-testid="create-lists">\{listsMade\.done\} of \{listsMade\.total\} lists made\./);
  });
});
