// Prompt 54, Phase 5, and Prompt 57: Setup's Starter templates. Run: node --test scripts/test-setup-starters.js (part of `npm test`).
//
// What this holds, on the mocked SharePoint: Check reads once and writes nothing; Install adds the 43 starter looks by their StarterKey (18 until Prompt 57,
// whose owner added 25 sector looks: the counts here changed for that reason alone); a second run adds nothing and writes nothing ("43 looks, 0 new"); a starter an admin edited or hid is left exactly as it is, one that was deleted comes
// back, and an admin's own looks are counted and never touched; a site whose templates list is not made yet is said so, in words; the Overview's
// line; a site of version 10 brought to 11 by Setup (the plan names the one list, Create makes it, Mark the site as ready raises the version) and
// then given its starters; and Backup holds the templates, which Moving content puts back where they are missing. What it does not hold: what a
// real site answers (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { STARTERS, starterTemplate, startersToInstall } from '../migration/src/lib/brand/template-starters.js';
import { areaStatuses, AREAS } from '../migration/src/lib/setup/overview.js';
import { VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { create, markReady, showPlan, siteApi } from '../migration/src/lib/setup/provision.js';
import { schemaSpecs } from '../migration/src/lib/setup/setup-checks.js';
import { PREVIOUS_STARTERS, STARTER_TEMPLATES, installStarters, installsWithCreate, readStarters, refreshStarters, templatesLine } from '../migration/src/lib/setup/starter-templates.js';
import { BACKUP_LISTS } from '../migration/src/lib/setup/backup.js';
import { takeBackup } from '../migration/src/lib/setup/backup-tools.js';
import { importSeed } from '../migration/src/lib/setup/setup-import.js';
import { createSharePointFake } from './sharepoint-fake.js';

let pages = 0;
async function siteWith(options = {}) {
  const fake = createSharePointFake(options);
  fake.install();
  const ds = await import(`../migration/src/lib/data/dataService.js?setup-starters=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  // (Prompt 73: Setup's own door over the same data layer, for Backup's whole-list reads.)
  const staff = await import(`../migration/src/lib/data/setupService.js?setup-starters=${pages}`);
  return { fake, ds, staff, titles: ds.sharePointListTitles() };
}
const rows = (fake) => fake.exportState().lists.brandtemplates;

describe('Setup: Starter templates (Prompt 54, Phase 5)', () => {
  it('Check reads the templates once, writes nothing, and says what Install would add', async () => {
    const { fake, ds } = await siteWith();
    fake.reset();
    const found = await readStarters(ds);
    assert.deepEqual([found.state, found.add.length, found.present, found.custom], ['read', 43, 0, 0]);
    assert.equal(found.words, '43 looks, 43 new: Install would add 43 starter looks. Nothing was changed.');
    assert.equal(fake.writes().length, 0);
    assert.equal(fake.count(), 1, 'one read');
  });

  it('Install adds the 43 starter looks, each under its key, filed and ordered within its industry', async () => {
    const { fake, ds } = await siteWith();
    const done = await installStarters(ds);
    assert.deepEqual([done.state, done.added, done.present], ['done', 43, 0]);
    assert.equal(done.words, '43 looks, 43 new: 43 starter looks added.');
    const made = rows(fake);
    assert.equal(made.length, 43);
    assert.deepEqual(made.map((row) => row.StarterKey).sort(), STARTERS.map((starter) => starter.key).sort());
    assert.ok(made.every((row) => row.Kind === 'Starter' && row.Status === 'Active' && row.AppId === `tpl-${row.StarterKey}`));
    for (const industry of new Set(STARTERS.map((starter) => starter.industry))) {
      // (Prompt 57: three generic looks and the industry's sector looks, in places 1 to 6, 7 or 8.)
      const places = made.filter((row) => row.Industry === industry).map((row) => row.SortOrder).sort((a, b) => a - b);
      assert.deepEqual(places, places.map((_, at) => at + 1), industry);
      assert.ok(places.length >= 6 && places.length <= 8, industry);
    }
    assert.equal(JSON.parse(made[0].ThemeJson).assets.background, null, 'a starter stores no picture: its background is drawn');
  });

  it('a second run changes nothing and writes nothing: "43 looks, 0 new"', async () => {
    const { fake, ds } = await siteWith();
    await installStarters(ds);
    const before = JSON.stringify(rows(fake));
    fake.reset();
    const again = await installStarters(ds);
    assert.deepEqual([again.state, again.added, again.present], ['done', 0, 43]);
    assert.equal(again.words, '43 looks, 0 new: every starter look is here already. Nothing was changed.');
    assert.equal(fake.writes().length, 0);
    assert.equal(JSON.stringify(rows(fake)), before);
    assert.equal((await readStarters(ds)).words, '43 looks, 0 new: every starter look is here already. Nothing was changed.');
  });

  it('an edited or hidden starter is left exactly as it is; a deleted one comes back; an admin\'s own looks are counted and never touched', async () => {
    const { fake, ds } = await siteWith();
    await installStarters(ds);
    await ds.updateBrandTemplate('tpl-consumer-fresh-green', { name: 'Our Green', theme: { primary: '#123456', accent: null, assets: { background: null } } });
    await ds.updateBrandTemplate('tpl-consumer-bold-retail', { status: 'Hidden' });
    await ds.deleteBrandTemplate('tpl-fs-trust-navy');
    await ds.createBrandTemplate({ id: 'tpl-mine', name: 'Mine', industry: 'Consumer', status: 'Active', order: 9, kind: 'Custom', starterKey: '', themeVersion: 1, theme: { primary: '#224466', accent: null, assets: { background: null } } });
    const edited = JSON.stringify(fake.item('brandtemplates', 'tpl-consumer-fresh-green'));
    const check = await readStarters(ds);
    assert.deepEqual([check.add.map((template) => template.id), check.present, check.custom], [['tpl-fs-trust-navy'], 42, 1]);
    assert.equal(check.words, '43 looks, 1 new: Install would add 1 starter look. Nothing was changed.');
    fake.reset();
    const done = await installStarters(ds);
    assert.equal(done.words, '43 looks, 1 new: 1 starter look added.');
    assert.deepEqual(fake.writes().map((entry) => `${entry.method} ${entry.list}`), ['POST brandtemplates'], 'one write: the look that was missing');
    assert.equal(JSON.stringify(fake.item('brandtemplates', 'tpl-consumer-fresh-green')), edited, 'the edited starter is as the admin left it');
    assert.equal(fake.item('brandtemplates', 'tpl-consumer-bold-retail').Status, 'Hidden');
    assert.equal(fake.item('brandtemplates', 'tpl-mine').Title, 'Mine');
    assert.equal(templatesLine(await readStarters(ds)), '43 starter looks present, 1 custom');
  });

  it('Prompt 57: a site that has the 18 looks of Prompt 54: Check says "43 looks, 25 new", Install adds the 25 and touches none of the 18, a second run adds none', async () => {
    const { fake, ds } = await siteWith();
    for (const template of startersToInstall([]).add.slice(0, 18)) await ds.createBrandTemplate(template);
    await ds.updateBrandTemplate('tpl-consumer-fresh-green', { name: 'Our Green', theme: { primary: '#123456', accent: null, assets: { background: null } } });
    const before = JSON.stringify(rows(fake));
    fake.reset();
    const check = await readStarters(ds);
    assert.deepEqual([check.add.length, check.present, check.custom], [25, 18, 0]);
    assert.equal(check.words, '43 looks, 25 new: Install would add 25 starter looks. Nothing was changed.');
    assert.equal(templatesLine(check), '18 of 43 starter looks present, 0 custom');
    assert.equal(fake.writes().length, 0);
    const done = await installStarters(ds, { found: check });
    assert.deepEqual([done.state, done.added, done.present], ['done', 25, 18]);
    assert.equal(done.words, '43 looks, 25 new: 25 starter looks added.');
    assert.deepEqual(fake.writes().map((entry) => `${entry.method} ${entry.list}`), Array.from({ length: 25 }, () => 'POST brandtemplates'), 'one write a new look, and none to a look that was there');
    assert.equal(JSON.stringify(rows(fake).slice(0, 18)), before, 'the eighteen, the edited one among them, are as they were');
    assert.equal(fake.item('brandtemplates', 'tpl-consumer-automotive').Title, 'Automotive: Open road');
    assert.equal(fake.item('brandtemplates', 'tpl-consumer-automotive').SortOrder, 4, 'after the three its industry had');
    fake.reset();
    const again = await installStarters(ds);
    assert.deepEqual([again.added, again.present, fake.writes().length], [0, 43, 0]);
    assert.equal(templatesLine(await readStarters(ds)), '43 starter looks present, 0 custom');
  });

  it('a look someone else added a moment ago (409) is counted as here, not as a failure', async () => {
    const { fake, ds } = await siteWith();
    const check = await readStarters(ds);
    fake.add('brandtemplates', { AppId: 'tpl-consumer-fresh-green', Title: 'Fresh Green', Industry: 'Consumer', SortOrder: 1, Status: 'Active', Kind: 'Starter', StarterKey: 'consumer-fresh-green', ThemeVersion: 1, ThemeJson: '{}' });
    const done = await installStarters(ds, { found: check });
    assert.deepEqual([done.state, done.added, done.present], ['done', 42, 1]);
  });

  it('a write that fails stops the run and says what was added; running it again carries on', async () => {
    const { fake, ds } = await siteWith();
    const check = await readStarters(ds);
    fake.failWrite({ at: 5, status: 500 });
    const stopped = await installStarters(ds, { found: check });
    assert.equal(stopped.state, 'stopped');
    assert.match(stopped.words, /^Stopped after \d+ of 43 starter looks: .+ Running it again carries on from there\.$/);
    const again = await installStarters(ds);
    assert.equal(again.state, 'done');
    assert.equal(rows(fake).length, 43);
  });

  it('the Overview\'s line: how many starter looks are here and how many are an admin\'s own', () => {
    assert.equal(templatesLine(null), 'Not read yet: press Check under Starter templates.');
    assert.equal(templatesLine({ state: 'read', present: 43, custom: 0 }), '43 starter looks present, 0 custom');
    assert.equal(templatesLine({ state: 'read', present: 18, custom: 3 }), '18 of 43 starter looks present, 3 custom');
    assert.equal(templatesLine({ state: 'no-list', present: 0, custom: 0 }), 'The templates list is not made yet: Show the plan, then Create (Lists).');
    assert.equal(STARTER_TEMPLATES.title, 'Starter templates');
  });
});

// Prompt 62, Phase 3: Refresh starter looks. A site that installed the looks before Prompt 62 has them in the old colours; Refresh rewrites each one
// nobody edited (the record still equals PREVIOUS_STARTERS, its definition until Prompt 62) to the new look, keeps each one someone edited and names
// it, adds each one that is missing, and never touches an admin's own looks or a client. A second press writes nothing.
const oldSite = async () => {
  const site = await siteWith();
  const order = new Map();
  for (const previous of PREVIOUS_STARTERS) {
    order.set(previous.industry, (order.get(previous.industry) ?? 0) + 1);
    await site.ds.createBrandTemplate(starterTemplate(previous, order.get(previous.industry)));
  }
  return site;
};
const look = (row) => ({ name: row.Title, industry: row.Industry, theme: JSON.parse(row.ThemeJson) });

describe('Setup: Refresh starter looks (Prompt 62, Phase 3)', () => {
  it('PREVIOUS_STARTERS holds the 43 looks as they were before Prompt 62, under the same keys, frozen', () => {
    assert.equal(PREVIOUS_STARTERS.length, 43);
    assert.deepEqual(PREVIOUS_STARTERS.map((previous) => previous.key), STARTERS.map((starter) => starter.key));
    assert.ok(Object.isFrozen(PREVIOUS_STARTERS) && PREVIOUS_STARTERS.every(Object.isFrozen));
    assert.deepEqual(PREVIOUS_STARTERS[0], { key: 'consumer-bold-retail', name: 'Bold Retail', industry: 'Consumer', primary: '#B4232C', accent: '#F2A900', plate: 'light', art: 'bands' });
    assert.equal(PREVIOUS_STARTERS.find((previous) => previous.key === 'tmt-tech').industry, 'Technology, Media & Telecommunications', 'the spelling stored then');
  });

  it('a site with the 43 old looks, none edited: one read, 43 writes, each record the new look with its status and place kept', async () => {
    const { fake, ds } = await oldSite();
    await ds.updateBrandTemplate('tpl-consumer-bold-retail', { status: 'Hidden' });
    const places = new Map(rows(fake).map((row) => [row.AppId, row.SortOrder]));
    fake.reset();
    const done = await refreshStarters(ds);
    assert.deepEqual([done.state, done.refreshed, done.kept, done.added, done.current], ['done', 43, [], 0, 0]);
    assert.equal(done.words, '43 starter looks: 43 refreshed. Custom templates and clients were not touched.');
    assert.deepEqual([fake.count() - fake.writes().length, fake.writes().length], [1 + 43, 43], 'one read of the list; then a look, the data layer finding its item (one read) and writing it (one write)');
    assert.ok(fake.writes().every((entry) => entry.list === 'brandtemplates' && entry.method !== 'POST' && entry.method !== 'DELETE'));
    for (const [at, starter] of STARTERS.entries()) {
      const row = fake.item('brandtemplates', `tpl-${starter.key}`);
      const fresh = starterTemplate(starter, at);
      assert.deepEqual(look(row), { name: fresh.name, industry: fresh.industry, theme: fresh.theme }, starter.key);
      assert.equal(row.Kind, 'Starter');
      assert.equal(row.ThemeVersion, 2, 'the version moves, so a client that used the look can tell');
      assert.equal(row.SortOrder, places.get(row.AppId), 'its place is kept');
    }
    assert.equal(fake.item('brandtemplates', 'tpl-consumer-bold-retail').Status, 'Hidden', 'a hidden look stays hidden');
    assert.equal(fake.item('brandtemplates', 'tpl-tmt-tech').Industry, 'Technology, Media & Telecom', 'the official spelling');
  });

  it('an edited look is kept and named; a deleted one is added; an admin\'s own look is never touched; a second press writes nothing', async () => {
    const { fake, ds } = await oldSite();
    await ds.updateBrandTemplate('tpl-consumer-fresh-green', { name: 'Our Green' });
    await ds.updateBrandTemplate('tpl-fs-ledger-green', { theme: { ...starterTemplate(PREVIOUS_STARTERS[7], 2).theme, accent: '#FFFFFF' } });
    await ds.deleteBrandTemplate('tpl-fs-trust-navy');
    await ds.createBrandTemplate({ id: 'tpl-mine', name: 'Mine', industry: 'Consumer', status: 'Active', order: 9, kind: 'Custom', starterKey: '', themeVersion: 1, theme: { primary: '#B4232C', accent: '#F2A900', assets: { background: null }, art: 'bands' } });
    const mine = JSON.stringify(fake.item('brandtemplates', 'tpl-mine'));
    const edited = JSON.stringify(fake.item('brandtemplates', 'tpl-consumer-fresh-green'));
    fake.reset();
    const done = await refreshStarters(ds);
    assert.deepEqual([done.refreshed, done.kept, done.added, done.current], [40, ['Our Green', 'Ledger Green'], 1, 0]);
    assert.equal(done.words, '43 starter looks: 40 refreshed, one added, two kept because someone edited them (Our Green, Ledger Green). Custom templates and clients were not touched.');
    assert.deepEqual([fake.count() - fake.writes().length, fake.writes().length], [1 + 40, 41], 'one read; 40 rewrites (a find and a write each) and one add');
    assert.equal(JSON.stringify(fake.item('brandtemplates', 'tpl-consumer-fresh-green')), edited);
    assert.equal(JSON.stringify(fake.item('brandtemplates', 'tpl-mine')), mine);
    assert.equal(fake.item('brandtemplates', 'tpl-fs-trust-navy').Title, 'Trust Navy');
    assert.equal(rows(fake).length, 44, 'no duplicate');

    const before = JSON.stringify(rows(fake));
    fake.reset();
    const again = await refreshStarters(ds);
    assert.deepEqual([again.refreshed, again.kept.length, again.added, again.current], [0, 2, 0, 41]);
    assert.equal(again.words, '43 starter looks: 41 already current, two kept because someone edited them (Our Green, Ledger Green). Nothing was changed.');
    assert.deepEqual([fake.count(), fake.writes().length], [1, 0], 'one read, no write');
    assert.equal(JSON.stringify(rows(fake)), before);
  });

  it('a site installed after Prompt 62 is current already: one read, nothing written', async () => {
    const { fake, ds } = await siteWith();
    await installStarters(ds);
    fake.reset();
    const done = await refreshStarters(ds);
    assert.equal(done.words, '43 starter looks: 43 already current. Nothing was changed.');
    assert.deepEqual([fake.count(), fake.writes().length], [1, 0]);
  });

  it('one kept look is said in the singular', async () => {
    const { ds } = await oldSite();
    await ds.updateBrandTemplate('tpl-consumer-fresh-green', { name: 'Our Green' });
    const done = await refreshStarters(ds);
    assert.equal(done.words, '43 starter looks: 42 refreshed, one kept because someone edited it (Our Green). Custom templates and clients were not touched.');
  });

  it('a site whose templates list is not made yet is said so, and nothing is written', async () => {
    const { fake, ds, titles } = await siteWith({ without: ['brandtemplates'], schemaVersion: 10 });
    fake.reset();
    const done = await refreshStarters(ds);
    assert.deepEqual([done.state, done.words], ['no-list', `${titles.brandtemplates} is not made yet: Show the plan, then Create (Lists). Nothing was changed.`]);
    assert.equal(fake.writes().length, 0);
  });

  it('a write that fails stops the run and says how far it got; pressing it again carries on', async () => {
    const { fake, ds } = await oldSite();
    fake.failWrite({ at: 4, status: 500 });
    const stopped = await refreshStarters(ds);
    assert.equal(stopped.state, 'stopped');
    assert.match(stopped.words, /^Stopped after 3 of 43 starter looks: .+ Pressing Refresh again carries on from there\.$/);
    const again = await refreshStarters(ds);
    assert.deepEqual([again.state, again.refreshed, again.current], ['done', 40, 3]);
    assert.ok(rows(fake).every((row) => row.ThemeVersion === 2));
  });
});

describe('a site of version 10 brought to version 11 (Prompt 54, Phase 5)', () => {
  it('before: Check says the list is not made and Install writes nothing; Setup makes the one list, raises the version, and then the starters go in', async () => {
    const { fake, ds, titles } = await siteWith({ without: ['brandtemplates'], schemaVersion: 10 });
    const before = await readStarters(ds);
    assert.deepEqual([before.state, before.words], ['no-list', `${titles.brandtemplates} is not made yet: Show the plan, then Create (Lists). Nothing was changed.`]);
    fake.reset();
    const refused = await installStarters(ds);
    assert.equal(refused.state, 'no-list');
    assert.equal(fake.writes().length, 0);

    const api = siteApi(ds);
    const { plan } = await showPlan(api, titles);
    assert.deepEqual(plan.lists.map((item) => item.key), ['brandtemplates'], 'the plan names the one new list');
    assert.equal(installsWithCreate(plan, true), true, 'switched on, and the plan makes the templates list: the starters follow a clean Create');
    assert.equal(installsWithCreate(plan, false), false, 'switched off: they do not');
    const made = await create(api, plan, { gapMs: 0 });
    assert.equal(made.ok, true, made.failure?.words);
    const ready = await markReady(api, titles, { check: () => ds.checkSharePointSchema({ specs: schemaSpecs }) });
    assert.deepEqual([ready.ready, ready.words], [true, `Raised the lists from version 10 to version ${VERSION}.`]);
    const after = (await showPlan(api, titles)).plan;
    assert.equal(installsWithCreate(after, true), false, 'a plan that does not make the templates list installs nothing: a site whose owner removed a starter keeps it removed');

    const done = await installStarters(ds);
    assert.equal(done.words, '43 looks, 43 new: 43 starter looks added.');
    assert.equal((await ds.listBrandTemplates()).length, 43);
    assert.equal(templatesLine(await readStarters(ds)), '43 starter looks present, 0 custom');
  });
});

describe('Backup and Moving content hold the templates (Prompt 54, Phase 5)', () => {
  // (Prompt 73: Backup writes a version 2 file, in parts of Blobs, read by Setup's own door. `backup` is the same content as the version 1 file
  // Moving content imports, which is what this suite holds: the templates are in a backup, and the old import puts them back.)
  const backup = async ({ ds: data, staff }) => {
    const taken = await takeBackup({ data, staff, includeAnswers: false, gapMs: 0 });
    const held = JSON.parse(await taken.parts[0].blob.text()).data;
    return { ...taken, backup: { version: 1, data: Object.fromEntries(BACKUP_LISTS.content.map((list) => [list, held[list]])) } };
  };
  it('a backup holds the templates with the content; into another site Moving content puts back what is missing and changes nothing that is there', async () => {
    assert.ok(BACKUP_LISTS.content.includes('brandtemplates'));
    const from = await siteWith();
    await installStarters(from.ds);
    await from.ds.updateBrandTemplate('tpl-consumer-fresh-green', { name: 'Our Green' });
    const taken = await backup(from);
    assert.equal(taken.state, 'done');
    assert.equal(taken.counts.brandtemplates, 43);

    const to = await siteWith();
    await to.ds.createBrandTemplate({ ...taken.backup.data.brandtemplates.find((template) => template.id === 'tpl-consumer-fresh-green'), name: 'Kept as it is here' });
    const results = await importSeed(to.ds, JSON.parse(JSON.stringify(taken.backup)));
    const mine = results.filter((result) => result.list === to.titles.brandtemplates);
    assert.equal(mine.filter((result) => result.status === 'Imported').length, 42);
    assert.deepEqual(mine.filter((result) => result.status === 'Skipped existing').map((result) => result.id), ['tpl-consumer-fresh-green']);
    assert.equal(to.fake.item('brandtemplates', 'tpl-consumer-fresh-green').Title, 'Kept as it is here');
    assert.equal(rows(to.fake).length, 43);
  });

  it('a seed file from before version 11 holds no templates and is still accepted', async () => {
    const from = await siteWith();
    const taken = await backup(from);
    const file = JSON.parse(JSON.stringify(taken.backup));
    delete file.data.brandtemplates;
    const to = await siteWith();
    await assert.doesNotReject(importSeed(to.ds, file));
    assert.equal(rows(to.fake).length, 0);
  });
});

describe('the rail and the local data (Prompt 54, Phase 5)', () => {
  it('Starter templates is an area of Set up, after Sample clients: optional until every starter look is found, and it needs the lists when theirs is not made', () => {
    const setup = AREAS.filter((area) => area.group === 'setup').map((area) => area.id);
    assert.equal(setup[setup.indexOf('samples') + 1], 'templates');
    assert.equal(AREAS.find((area) => area.id === 'templates').target, 'templates-heading');
    const facts = { local: false, blocked: false, version: 'ok', check: null, admins: 1, sizes: null, selfTest: null };
    assert.equal(areaStatuses(facts).templates.word, 'Optional');
    assert.equal(areaStatuses({ ...facts, templates: { state: 'read', present: 18, total: 43 } }).templates.word, 'Optional');
    assert.equal(areaStatuses({ ...facts, templates: { state: 'read', present: 43, total: 43 } }).templates.word, 'Ready');
    assert.equal(areaStatuses({ ...facts, templates: { state: 'no-list', present: 0, total: 43 } }).templates.word, 'Needs attention');
  });

  it('the local server starts with the 43 starter looks, exactly as Install writes them: npm run dev shows a full library', () => {
    const seeded = JSON.parse(readFileSync(new URL('../server/data/brandtemplates.json', import.meta.url), 'utf8'));
    assert.deepEqual(seeded, startersToInstall([]).add);
    assert.equal(startersToInstall(seeded).add.length, 0, 'and Install on it adds nothing');
  });
});
