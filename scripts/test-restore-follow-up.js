// Prompt 77, Phase 3: what the owner found after restoring a backup on a new site (22 Dec 2026). Compare called three lists different because their
// pictures' addresses are this site's library now; the site groups' step says how many wait and where to add them; and the summaries made here before
// the answers came are rebuilt from the answers, by the dashboard's own builder, to the figures an independent recount gives.
// Run: node --test scripts/test-restore-follow-up.js (part of npm test).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import * as staff from '../migration/src/lib/data/setupService.js';
import { takeBackup } from '../migration/src/lib/setup/backup-tools.js';
import { GROUPS_STEP, NEXT_STEPS, comparedWords } from '../migration/src/lib/setup/restore-card.js';
import { compareRestore, openBackup, runRestore } from '../migration/src/lib/setup/setup-restore.js';
import { mayRefresh, refreshQuestion, refreshSummaries } from '../migration/src/lib/setup/summary-refresh.js';
import { generate, oracle, toRows } from './oracle-results.js';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const OLD = 'https://tenant.example/sites/old';
const NEW = 'https://tenant.example/sites/new';
const quick = { gapMs: 0 };
function use(fake) { fake.install(); ds.configure({ sharePoint: fake.settings }); return fake; }
after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

describe('Compare: a picture\'s address in this site\'s library is not a difference', () => {
  /** The three lists the owner saw in red, with whole addresses of the old site's library in them. */
  async function moved() {
    const old = use(createSharePointFake({ siteUrl: OLD }));
    const at = (name) => `${new URL(OLD).origin}${old.libraryFolder}/${name}`;
    const add = (list, row) => old.add(list, { Title: row.AppId, ...row });
    add('clients', { AppId: 'c-1', Name: 'Client 1', Slug: 'c1', Status: 'active', ThemeVersion: 1, ThemeJson: JSON.stringify({ version: 1, primary: '#112233', logoUrl: at('c 1 logo.png') }), CreatedAt: '2026-10-01T09:00:00Z' });
    add('brandtemplates', { AppId: 'tpl-1', Title: 'Retail', Industry: 'Retail', SortOrder: 1, Status: 'active', ThemeVersion: 1, Kind: 'custom', ThemeJson: JSON.stringify({ version: 1, assets: { hero: at('hero.jpg') } }) });
    add('sections', { AppId: 'sec-1', Title: 'Activity', SortOrder: 1, Enabled: true, IndustryTags: '[]', QuestionIds: '["q-1"]', ClientId: 'c-1', Kind: 'activity' });
    add('questions', { AppId: 'q-1', SectionId: 'sec-1', QuestionType: 'single', Prompt: 'Which?', OptionIds: '["o-1"]', SortOrder: 1 });
    add('options', { AppId: 'o-1', QuestionId: 'q-1', Label: 'This', OptionValue: 'a', Correct: true, ImageUrl: at('o-1.png') });
    for (const name of ['c 1 logo.png', 'hero.jpg', 'o-1.png']) old.files.set(`${old.libraryFolder}/${name}`, { bytes: new Uint8Array([1]), type: 'image/png' });
    const taken = await takeBackup({ data: ds, staff, siteUrl: OLD, at: new Date(2026, 11, 19, 9, 5), ...quick });
    const source = await openBackup(taken.parts.map((part) => ({ name: part.name, size: part.blob.size, text: () => part.blob.text() })));
    assert.equal(source.ok, true, source.words);
    const fresh = use(createSharePointFake({ siteUrl: NEW }));
    const site = { data: ds, staff, siteUrl: NEW };
    assert.equal((await runRestore(source, site, quick)).state, 'done');
    return { source, site, fresh };
  }
  const row = (compared, list) => compared.rows.find((each) => each.list === list);
  const THREE = ['clients', 'brandtemplates', 'options'];

  it('after a restore the three lists are the same, and say whose the picture addresses are', async () => {
    const { source, site, fresh } = await moved();
    assert.match(fresh.item('options', 'o-1').ImageUrl, /\/sites\/new\//, 'Restore wrote this site\'s address');
    const compared = await compareRestore(source, site);
    assert.equal(compared.same, true, compared.words);
    for (const list of THREE) {
      assert.equal(row(compared, list).pictures, 1, list);
      assert.equal(comparedWords(row(compared, list)), 'Same (picture addresses are this site\'s)');
    }
    assert.equal(comparedWords(row(compared, 'questions')), 'Same');
  });

  it('the same when this site spells the address another way: encoded or not, in other capitals, without the site\'s own address', async () => {
    const { source, site, fresh } = await moved();
    const spelt = fresh.item('options', 'o-1').ImageUrl;
    fresh.item('options', 'o-1').ImageUrl = new URL(spelt).pathname.toUpperCase();
    fresh.item('clients', 'c-1').ThemeJson = fresh.item('clients', 'c-1').ThemeJson.replace('c 1 logo.png', 'c%201%20logo.png');
    const compared = await compareRestore(source, site);
    assert.equal(compared.same, true, compared.words);
  });

  it('the same when the picture library cannot be read while comparing (the owner\'s three red lists)', async () => {
    const { source, site, fresh } = await moved();
    fresh.failNext({ status: 403, times: 50, message: 'Access denied.', when: (entry) => /RootFolder/.test(entry.path) });
    const compared = await compareRestore(source, site);
    assert.equal(compared.same, true, compared.words);
    for (const list of THREE) assert.equal(row(compared, list).pictures, 1, list);
  });

  it('a real difference stays one: another file, an address in neither library, another colour beside the same picture', async () => {
    for (const change of [
      (fresh) => { fresh.item('options', 'o-1').ImageUrl = fresh.item('options', 'o-1').ImageUrl.replace('o-1.png', 'o-2.png'); return 'options'; },
      (fresh) => { fresh.item('options', 'o-1').ImageUrl = 'https://tenant.example/sites/other/Pictures/o-1.png'; return 'options'; },
      (fresh) => { fresh.item('clients', 'c-1').ThemeJson = fresh.item('clients', 'c-1').ThemeJson.replace('#112233', '#445566'); return 'clients'; },
    ]) {
      const { source, site, fresh } = await moved();
      const list = change(fresh);
      const compared = await compareRestore(source, site);
      assert.equal(compared.same, false);
      assert.equal(row(compared, list).different, 1);
      assert.equal(row(compared, list).same, false);
    }
  });
});

describe('the site groups\' step: how many wait, and the card that adds them', () => {
  it('the step names the card; the count is live and links to it, on the restore card and on the Overview', () => {
    assert.ok(NEXT_STEPS.includes(GROUPS_STEP));
    assert.match(GROUPS_STEP, /^Add the people to the site groups \(Site groups\)/);
    const steps = read('migration/src/setup/AfterRestoreSteps.svelte');
    assert.match(steps, /waitingLine\(page\.waiting\)/);
    assert.match(steps, /goTo\('site-groups-heading'\)/);
    for (const card of ['MoveContentCard', 'OverviewCard']) assert.match(read(`migration/src/setup/${card}.svelte`), /<AfterRestoreSteps/, card);
    assert.match(read('migration/src/setup/MoveContentCard.svelte'), /if \(source\.counts\.users\) await readWaiting\(\);/, 'read after a restore that brought People');
  });
});

describe('Refresh summaries: rebuilt from the answers that are here', () => {
  const SEEDS = 12;
  const owner = { person: { key: 'owner@x.com', email: 'owner@x.com', name: 'Owner', loginName: '' }, owner: true, legacy: false, user: null, assignments: [] };
  /** Sessions with answers, the ended ones with a summary made before the answers came (nothing in it), and an ended session nobody answered. */
  function site() {
    const fake = use(createSharePointFake());
    const fixtures = [];
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const fixture = generate(seed, { people: 6 });
      fixtures.push(fixture);
      for (const [list, entries] of Object.entries(toRows(fixture))) for (const each of entries) fake.add(list, each);
      if (fixture.session.status === 'completed') fake.add('sessionsummary', { AppId: fixture.session.id, Title: fixture.session.id, ClientId: fixture.client.id, Period: 'FY27-Q2', SessionDate: '2026-10-13T00:00:00Z', Guests: 0, Answers: 0, Completed: 0, SummaryJson: JSON.stringify({ v: 1, facilitator: `Facilitator ${seed}` }) });
    }
    fake.add('sessions', { AppId: 'quiet', Title: 'quiet', ClientId: fixtures[0].client.id, SessionDate: '2026-10-13T00:00:00Z', SectionIds: '[]', Status: 'completed', EndedAt: '2026-10-13T20:00:00Z', ParticipationMode: 'open' });
    fake.add('sessionsummary', { AppId: 'quiet', Title: 'quiet', ClientId: fixtures[0].client.id, Period: 'FY27-Q2', SessionDate: '2026-10-13T00:00:00Z', Guests: 3, Answers: 0, Completed: 0, SummaryJson: '{"v":1}' });
    fake.reset();
    return { fake, fixtures, ended: fixtures.filter((fixture) => fixture.session.status === 'completed') };
  }
  const raw = (fake) => Object.fromEntries([...fake.lists].map(([key, rows]) => [key, rows]));

  it('each ended session with answers: the stored numbers are an independent recount\'s; no other list is written; who ran it stays', async () => {
    const { fake, ended } = site();
    assert.ok(ended.length > 2);
    const before = Object.fromEntries([...fake.lists].filter(([key]) => key !== 'sessionsummary').map(([key, rows]) => [key, JSON.stringify(rows)]));
    const seen = [];
    const done = await refreshSummaries({ data: ds, staff, access: owner }, { onProgress: (step) => seen.push(step) });
    assert.equal(done.ok, true, done.words);
    assert.match(done.words, new RegExp(`^Refreshed ${ended.length} of ${ended.length} summaries\\.`));
    for (const { session, seed } of ended) {
      const row = fake.item('sessionsummary', session.id);
      const truth = oracle(raw(fake), session.id);
      assert.deepEqual([row.Guests, row.Completed], [truth.summary.joined, truth.summary.finishedAll], `seed ${seed}`);
      const records = truth.people.reduce((sum, person) => sum + person.answered, 0);
      assert.equal(row.Answers, records, `seed ${seed}: answers`);
      assert.equal(JSON.parse(row.SummaryJson).facilitator, `Facilitator ${seed}`);
    }
    assert.equal(fake.item('sessionsummary', 'quiet').Guests, 3, 'no answers here: left as it is');
    assert.ok(fake.writes().length > 0 && fake.writes().every((entry) => entry.list === 'sessionsummary'), [...new Set(fake.writes().map((entry) => entry.list))].join(', '));
    for (const [key, rows] of Object.entries(before)) assert.equal(JSON.stringify(fake.lists.get(key)), rows, `${key} is untouched`);
    assert.deepEqual(seen.at(-1), { done: ended.length, total: ended.length });
  });

  it('Stop ends it between two sessions; pressed again it does them all', async () => {
    const { ended } = site();
    const control = new AbortController();
    const done = await refreshSummaries({ data: ds, staff, access: owner }, { signal: control.signal, onProgress: (step) => { if (step.done === 1) control.abort(); } });
    assert.match(done.words, new RegExp(`^Stopped\\. Refreshed 1 of ${ended.length} summaries\\.`));
    assert.equal(done.ok, false);
    assert.equal((await refreshSummaries({ data: ds, staff, access: owner })).written, ended.length);
  });

  it('a session whose write is refused is named, and the rest go on', async () => {
    const { fake, ended } = site();
    fake.failNext({ status: 403, times: 1, message: 'Access denied.', when: (entry) => entry.list === 'sessionsummary' && entry.method !== 'GET' });
    const done = await refreshSummaries({ data: ds, staff, access: owner });
    assert.equal(done.written, ended.length - 1);
    assert.match(done.words, /1 could not be refreshed: o\d+-2026-10-13/);
  });

  it('a site owner or a Super admin only; anyone else is refused before anything is read', async () => {
    const { fake } = site();
    const as = (role) => ({ ...owner, person: { ...owner.person, key: 'a@x.com' }, owner: false, user: { id: 'a@x.com', status: 'Active' }, assignments: [{ id: '1', userKey: 'a@x.com', role, scopeType: 'global' }] });
    assert.equal(mayRefresh(owner), true);
    assert.equal(mayRefresh(as('Super admin')), true);
    assert.equal(mayRefresh(as('Admin')), false);
    const done = await refreshSummaries({ data: ds, staff, access: as('Admin') });
    assert.match(done.words, /site owner or a Super admin/);
    assert.equal(fake.requests.length, 0);
  });

  it('asks in words first, and Restore itself never overwrites', () => {
    const asked = refreshQuestion();
    assert.match(asked.title, /Refresh the summaries\?/);
    assert.match(asked.lead, /replaces .* summar.*No other list is written/);
    const card = read('migration/src/setup/MoveContentCard.svelte');
    assert.match(card, /await ask\(refreshQuestion\(\)\)/);
    assert.match(read('migration/src/lib/setup/summary-refresh.js'), /import \{ rebuildSummaries \} from '\.\.\/admin\/session-summaries\.js'/, 'the dashboard\'s own builder');
  });
});
