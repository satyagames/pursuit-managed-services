// Prompt 54, Phase 4: using an industry template on a client's brand. Run: node --test scripts/test-template-use.js (part of `npm test`).
//
// The rules of the "Use an industry template" dialog and of the line that says where a look started, as plain JS; who may press the button and
// what a Producer's save may write, on the mocked SharePoint. The screens are admin/UseTemplateDialog.svelte and admin/BrandStudio.svelte.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { APPLY_STEPS, INDUSTRY_ICON, applyAuditWords, applySummary, isCurrent, keepsOwnBackground, openingIndustry, startedFromWords, stepNow, useButtonLabel } from '../migration/src/lib/admin/template-use.js';
import { applyLookFrom, changesForSave, customised, draftFromClient } from '../migration/src/lib/brand/brand-studio.js';
import { sectionsOf } from '../migration/src/lib/admin/templates-list.js';
import { INDUSTRIES } from '../migration/src/lib/schema/industries.js';
import { can, legacyAccess } from '../migration/src/lib/access/can.js';
import { AccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-10T09:00:00Z');
const template = (id, name, industry, more = {}) => ({ id, name, industry, status: 'Active', order: 1, kind: 'Custom', theme: { primary: '#1B6F47', accent: '#F5C242', assets: { background: null } }, ...more });
const FRESH = template('tpl-fresh', 'Fresh Green', 'Consumer', { theme: { primary: '#1B6F47', accent: '#F5C242', assets: { background: '/lib/t-fresh-bg-0123456789.jpg', backgroundFocus: { x: 40, y: 60 } } } });
const PLAIN = template('tpl-plain', 'Plain', 'Financial Services');
const CLIENT = { id: 'c-a', name: 'Acme', slug: 'acme', industry: 'Financial Services', themeVersion: 3, theme: { primary: '#5B3A99', accent: null, assets: { logo: '/lib/acme-logo-1.png', background: '/lib/acme-bg-1.jpg', backgroundFocus: { x: 10, y: 20 } }, copy: { eventTitle: 'Acme day' } } };

const accessOf = (role, scopeType = 'global', more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
  assignments: [{ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more }],
});

describe('the dialog', () => {
  it('opens on the client\'s industry when it is one of the six, and on the first one when it is not', () => {
    assert.equal(openingIndustry('Financial Services'), 'Financial Services');
    assert.equal(openingIndustry(''), INDUSTRIES[0]);
    assert.equal(openingIndustry(undefined), INDUSTRIES[0]);
    assert.equal(openingIndustry('Retail (an older value)'), INDUSTRIES[0]);
  });

  it('offers the Active options of every industry, whatever the client\'s own: a Producer sees all six', () => {
    const sections = sectionsOf([FRESH, PLAIN, template('tpl-off', 'Off', 'Consumer', { status: 'Hidden' })], { activeOnly: true });
    assert.deepEqual(sections.map((section) => section.options.map((option) => option.name)), [['Fresh Green'], [], ['Plain'], [], [], []]);
  });

  it('marks the look the client started from as Current, by its id', () => {
    assert.equal(isCurrent(FRESH, { templateId: 'tpl-fresh', name: 'Fresh Green', industry: 'Consumer', appliedAt: NOW.toISOString() }), true);
    assert.equal(isCurrent(PLAIN, { templateId: 'tpl-fresh', name: 'Fresh Green', industry: 'Consumer', appliedAt: NOW.toISOString() }), false);
    assert.equal(isCurrent(FRESH, null), false);
  });

  // (Prompt 56, Phase 3: the 11 Dec design writes the head's buttons without the three dots, page 35.)
  it('the button reads Use industry template, and Change template once the client has started from one', () => {
    assert.equal(useButtonLabel(null), 'Use industry template');
    assert.equal(useButtonLabel({ templateId: 'tpl-fresh', name: 'Fresh Green', industry: 'Consumer', appliedAt: '' }), 'Change template');
  });
});

// Prompt 58, Phase 4 (the 11 Dec design, page 38): "Apply an industry template" in three steps.
describe('the three steps (Prompt 58)', () => {
  it('are Choose industry, Choose a look and Review & apply; the step is the first until a look is chosen, the third on the review', () => {
    assert.deepEqual([...APPLY_STEPS], ['Choose industry', 'Choose a look', 'Review & apply']);
    assert.equal(stepNow({ chosen: false, reviewing: false }), 1);
    assert.equal(stepNow({ chosen: true, reviewing: false }), 2);
    assert.equal(stepNow({ chosen: true, reviewing: true }), 3);
    assert.equal(stepNow({ chosen: false, reviewing: true }), 1, 'nothing is reviewed until a look is chosen');
  });

  it('each of the six industries has an icon of its own', () => {
    assert.deepEqual(Object.keys(INDUSTRY_ICON), [...INDUSTRIES]);
    assert.equal(new Set(Object.values(INDUSTRY_ICON)).size, 6);
  });

  it('the review says what will change: the colours, the logo plate and the background', () => {
    const draft = draftFromClient(CLIENT);
    assert.deepEqual(applySummary(draft, FRESH, { clientName: 'Acme', replaceBackground: false }), [
      { label: 'Colours', words: 'Primary #1B6F47, accent #F5C242' },
      { label: 'Logo plate', words: 'Light' },
      { label: 'Background', words: "Fresh Green's picture, copied as Acme's own file when you save" },
    ]);
  });

  it('a look with no background says the client keeps its own, or loses it when Replace background is on', () => {
    const draft = draftFromClient(CLIENT);
    assert.equal(applySummary(draft, PLAIN, { clientName: 'Acme', replaceBackground: false })[2].words, "Acme's own background stays");
    assert.equal(applySummary(draft, PLAIN, { clientName: 'Acme', replaceBackground: true })[2].words, "Acme's background picture is taken off");
    assert.equal(applySummary(draft, PLAIN, { clientName: 'Acme', replaceBackground: false })[0].words, 'Primary #1B6F47, accent #F5C242');
    const bare = draftFromClient({ ...CLIENT, theme: { primary: '#5B3A99', accent: null, assets: {} } });
    assert.equal(applySummary(bare, template('tpl-n', 'None', 'Consumer', { theme: { primary: '#123456', accent: null, plate: 'dark', assets: { background: null } } }), { clientName: 'Acme', replaceBackground: false }).map((row) => row.words).join(' | '), "Primary #123456, no accent | Dark | None: the page's colours");
  });
});

describe('where a look started', () => {
  const draft = draftFromClient(CLIENT);
  const applied = applyLookFrom(draft, FRESH, { from: 'template', now: NOW });

  it('a client that used no template says nothing', () => {
    assert.equal(startedFromWords(draft.source, [FRESH]), '');
  });

  it('applying a template notes it, and the line names it and its industry', () => {
    assert.deepEqual(applied.source, { templateId: 'tpl-fresh', name: 'Fresh Green', industry: 'Consumer', appliedAt: '2026-12-10T09:00:00.000Z' });
    assert.equal(startedFromWords(applied.source, [FRESH, PLAIN]), 'Started from: Fresh Green (Consumer)');
  });

  it('the note is saved with the client and read back', () => {
    const changes = changesForSave(CLIENT, { ...applied, copy: null, assets: { ...applied.assets, background: '/lib/acme-bg-2.jpg' } }, draft);
    assert.deepEqual(changes.theme.source, applied.source);
    assert.equal(changes.themeVersion, 4);
    assert.equal(startedFromWords(draftFromClient({ ...CLIENT, ...changes }).source, [FRESH]), 'Started from: Fresh Green (Consumer)');
  });

  it('a second template replaces the note', () => {
    const second = applyLookFrom(applied, PLAIN, { from: 'template', now: NOW });
    assert.equal(startedFromWords(second.source, [FRESH, PLAIN]), 'Started from: Plain (Financial Services)');
  });

  it('a colour changed by hand keeps the note and adds "customised since"', () => {
    assert.equal(startedFromWords(customised(applied).source, [FRESH]), 'Started from: Fresh Green (Consumer), customised since');
  });

  it('a copy from another client clears it', () => {
    assert.equal(startedFromWords(applyLookFrom(applied, { ...CLIENT, id: 'c-b' }, { from: 'client', now: NOW }).source, [FRESH]), '');
  });

  it('a template that was deleted since is said to be no longer available; until the templates are read, nothing is claimed', () => {
    assert.equal(startedFromWords(applied.source, [PLAIN]), 'Started from: Fresh Green (Consumer) (template no longer available)');
    assert.equal(startedFromWords(customised(applied).source, []), 'Started from: Fresh Green (Consumer), customised since (template no longer available)');
    assert.equal(startedFromWords(applied.source, null), 'Started from: Fresh Green (Consumer)');
  });

  it('a template renamed or changed since never changes the client: the line keeps the name the look had when it was used', () => {
    const renamed = { ...FRESH, name: 'Greener', theme: { primary: '#000000', assets: { background: null } } };
    assert.equal(startedFromWords(applied.source, [renamed]), 'Started from: Fresh Green (Consumer)');
    assert.equal(applied.primary, '#1B6F47');
  });
});

describe('a look with no background of its own', () => {
  const draft = draftFromClient(CLIENT);

  it('leaves the client\'s own background where it is, and the dialog says so', () => {
    assert.equal(keepsOwnBackground(draft, PLAIN), true);
    assert.equal(keepsOwnBackground(draft, FRESH), false, 'a look with a background brings it');
    assert.equal(keepsOwnBackground(draftFromClient({ id: 'c-n', name: 'None' }), PLAIN), false, 'a client with no background has none to keep');
    assert.equal(keepsOwnBackground(draft, template('tpl-art', 'Drawn', 'Consumer', { theme: { primary: '#1B6F47', assets: { background: null }, art: 'dunes' } })), false, 'a drawn background is a background');
    const kept = applyLookFrom(draft, PLAIN, { from: 'template', now: NOW });
    assert.deepEqual([kept.assets.background, kept.focus, kept.copy], ['/lib/acme-bg-1.jpg', { x: 10, y: 20 }, null]);
  });

  it('with Replace background chosen, the client\'s background is taken off: the plain page of the look', () => {
    const replaced = applyLookFrom(draft, PLAIN, { from: 'template', now: NOW, replaceBackground: true });
    assert.deepEqual([replaced.assets.background, replaced.focus, replaced.copy], [null, null, null]);
    assert.equal(replaced.assets.logo, '/lib/acme-logo-1.png', 'the logo stays');
    const brought = applyLookFrom(draft, FRESH, { from: 'template', now: NOW, replaceBackground: true });
    assert.deepEqual(brought.copy, { url: '/lib/t-fresh-bg-0123456789.jpg' }, 'a look with a background brings it either way');
  });
});

describe('who may use a template', () => {
  it('a Super admin, an Admin, a Producer and a Designer may, for a client they work on; Leadership and the PIN\'s legacy admin may not', () => {
    const at = { clientId: 'c-a' };
    assert.deepEqual(['Super admin', 'Admin'].map((role) => can(accessOf(role), 'templates.use', at)), [true, true]);
    assert.deepEqual(['Producer', 'Designer', 'Leadership'].map((role) => can(accessOf(role, 'client', { clientId: 'c-a' }), 'templates.use', at)), [true, true, false]);
    assert.equal(can(accessOf('Producer', 'client', { clientId: 'c-b' }), 'templates.use', at), false, 'another client\'s Producer');
    assert.equal(can(legacyAccess(null), 'templates.use', at), false);
    assert.equal(can(accessOf('Producer', 'client', { clientId: 'c-a' }), 'brand.edit', at), false, 'a Producer still cannot edit the brand by hand');
  });

  it('what is written about it in the audit list', () => {
    assert.equal(applyAuditWords(FRESH, CLIENT), 'Applied the template "Fresh Green" (Consumer) to Acme');
  });
});

describe('a Producer\'s save, on SharePoint (mocked REST)', () => {
  async function site(access) {
    const fake = createSharePointFake({});
    const restore = fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?use=${Math.random()}`);
    ds.configure({ sharePoint: fake.settings });
    fake.add('clients', { Title: 'Acme', AppId: 'c-a', Slug: 'acme', Status: 'active', ThemeVersion: 3, ThemeJson: JSON.stringify(CLIENT.theme), PrimaryColor: '#5B3A99' });
    ds.setAccessGuard(writeGuard(access, ds.sharePointListTitles()));
    return { fake, ds, restore };
  }

  it('writes the look through the apply path: colours, the note and the version, and nothing else of the client', async () => {
    const { fake, ds, restore } = await site(accessOf('Producer', 'client', { clientId: 'c-a' }));
    try {
      const client = await ds.getClient('c-a');
      const saved = draftFromClient(client);
      const next = { ...applyLookFrom(saved, PLAIN, { from: 'template', now: NOW }), copy: null };
      await ds.applyClientLook('c-a', (latest) => changesForSave(latest, next, saved));
      const stored = fake.item('clients', 'c-a');
      assert.equal(stored.ThemeVersion, 4);
      const theme = JSON.parse(stored.ThemeJson);
      assert.deepEqual([theme.primary, theme.source.templateId, theme.assets.logo, theme.copy.eventTitle], ['#1B6F47', 'tpl-plain', '/lib/acme-logo-1.png', 'Acme day']);
      assert.equal(stored.Title, 'Acme');
    } finally { restore(); }
  });

  it('the same person cannot write the client any other way, nor another client\'s look', async () => {
    const { fake, ds, restore } = await site(accessOf('Producer', 'client', { clientId: 'c-a' }));
    try {
      await assert.rejects(ds.updateClientWith('c-a', () => ({ themeVersion: 9 })), AccessDenied);
      await assert.rejects(ds.applyClientLook('c-a', () => ({ name: 'Renamed' })), AccessDenied);
      await assert.rejects(ds.applyClientLook('c-zzz', () => ({ themeVersion: 9 })), AccessDenied);
      assert.equal(fake.item('clients', 'c-a').ThemeVersion, 3);
    } finally { restore(); }
  });

  it('Leadership can write no look at all', async () => {
    const { ds, restore } = await site(accessOf('Leadership', 'client', { clientId: 'c-a' }));
    try {
      await assert.rejects(ds.applyClientLook('c-a', () => ({ themeVersion: 9 })), AccessDenied);
    } finally { restore(); }
  });
});
