// Prompt 54, Phase 3: the Templates tab's rules. Run: node --test scripts/test-templates-list.js (part of `npm test`).
// lib/admin/templates-list.js (the six sections, the order within an industry, a move, a copy, what stops a save, the record a save writes) as
// plain functions; lib/admin/templates-ops.js (save, hide and show, move, duplicate, delete, each with its audit line and its picture) on the
// mocked SharePoint; the tab and its addresses, role by role.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { TAB_ACTIONS, tabAllowed } from '../migration/src/lib/access/scope.js';
import { legacyAccess } from '../migration/src/lib/access/can.js';
import { ADMIN_TABS, legacyTabs, tabsShown } from '../migration/src/lib/admin/tabs.js';
import { brandReport, draftFromTemplate, themeOfTemplate, tonesOf } from '../migration/src/lib/brand/brand-studio.js';
import { isTemplatePicture } from '../migration/src/lib/brand/asset-names.js';
import {
  INDUSTRIES, SOFT_LIMIT, canMove, duplicateOf, industryHash, industryPageOf, industrySlug, moveChanges, newTemplateId, nextOrder, overviewOf, recordOf,
  sectionsOf, templateHash, templateOfHash, templateProblems,
} from '../migration/src/lib/admin/templates-list.js';
import { deleteTemplate, duplicateTemplate, moveTemplate, saveTemplate, setTemplateStatus } from '../migration/src/lib/admin/templates-ops.js';

// (The access shape of scripts/test-scope.js.)
const accessOf = (role, scopeType = 'global', more = {}) => ({
  person: { key: 'x@deloitte.com', email: 'x@deloitte.com', name: 'X', loginName: '' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
  assignments: [{ id: `x|${role}`, userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'v@deloitte.com', ...more }],
});

const look = (primary, more = {}) => ({ primary, accent: null, assets: { background: null }, ...more });
const tpl = (id, industry, order, more = {}) => ({ id, name: id.replace('tpl-', ''), industry, order, status: 'Active', kind: 'Custom', starterKey: '', themeVersion: 1, theme: look('#166534'), ...more });
const CONSUMER = 'Consumer';
const FINANCE = 'Financial Services';
const some = () => [
  tpl('tpl-b', CONSUMER, 2), tpl('tpl-a', CONSUMER, 1), tpl('tpl-c', CONSUMER, 3, { status: 'Hidden' }),
  tpl('tpl-navy', FINANCE, 1, { kind: 'Starter', starterKey: 'fs-trust-navy' }),
];

describe('the list: six sections, in the order of the industries', () => {
  it('each industry has its section, its options in their order, and Hidden ones stay in the list', () => {
    const sections = sectionsOf(some());
    assert.deepEqual(sections.map((section) => section.industry), [...INDUSTRIES]);
    assert.equal(INDUSTRIES.length, 6);
    assert.deepEqual(sections.find((section) => section.industry === CONSUMER).options.map((option) => option.id), ['tpl-a', 'tpl-b', 'tpl-c']);
    assert.deepEqual(sections.find((section) => section.industry === FINANCE).options.map((option) => option.id), ['tpl-navy']);
    assert.deepEqual(sections.filter((section) => section.options.length === 0).length, 4, 'an industry with none still has its section');
  });

  it('for the people who apply a look: only the Active ones', () => {
    assert.deepEqual(sectionsOf(some(), { activeOnly: true }).find((section) => section.industry === CONSUMER).options.map((option) => option.id), ['tpl-a', 'tpl-b']);
  });

  it('options with the same place are told apart by name, then by id: the order never depends on how the list was read', () => {
    const tied = [tpl('tpl-z', CONSUMER, 1, { name: 'Same' }), tpl('tpl-y', CONSUMER, 1, { name: 'Same' }), tpl('tpl-x', CONSUMER, 1, { name: 'Earlier' })];
    const ids = (list) => sectionsOf(list)[0].options.map((option) => option.id);
    assert.deepEqual(ids(tied), ['tpl-x', 'tpl-y', 'tpl-z']);
    assert.deepEqual(ids([...tied].reverse()), ['tpl-x', 'tpl-y', 'tpl-z']);
  });

  it('a template whose industry is none of the six is not lost: it is listed last, under Other', () => {
    const sections = sectionsOf([...some(), tpl('tpl-odd', 'Mining', 1)]);
    assert.equal(sections.length, 7);
    assert.deepEqual([sections[6].industry, sections[6].options.map((option) => option.id)], ['Other', ['tpl-odd']]);
  });

  it('there is no limit, and a soft note past twelve', () => {
    const many = Array.from({ length: SOFT_LIMIT + 1 }, (_, at) => tpl(`tpl-n${at}`, CONSUMER, at + 1));
    assert.equal(SOFT_LIMIT, 12);
    assert.equal(sectionsOf(many)[0].options.length, 13);
    assert.equal(sectionsOf(many)[0].note, '13 options. A shorter list is easier to choose from.');
    assert.equal(sectionsOf(many.slice(0, 12))[0].note, '');
  });

  it('a card shows the three tones of its page, as a participant would see them', () => {
    const tones = tonesOf(draftFromTemplate(tpl('tpl-a', CONSUMER, 1)));
    assert.equal(tones.length, 3);
    for (const tone of tones) assert.match(tone, /^#[0-9A-F]{6}$/i);
    assert.equal(tonesOf(draftFromTemplate({ theme: { primary: 'nonsense' } })).length, 3, 'a damaged look shows the standard blue, never nothing');
  });
});

describe('the order within an industry', () => {
  it('a new option goes last in its industry', () => {
    assert.equal(nextOrder(some(), CONSUMER), 4);
    assert.equal(nextOrder(some(), FINANCE), 2);
    assert.equal(nextOrder(some(), 'Government & Public Services'), 1);
  });

  it('Move up and Move down swap two neighbours and write only what changed', () => {
    assert.deepEqual(moveChanges(some(), 'tpl-b', -1), [{ id: 'tpl-b', order: 1 }, { id: 'tpl-a', order: 2 }]);
    assert.deepEqual(moveChanges(some(), 'tpl-b', 1), [{ id: 'tpl-c', order: 2 }, { id: 'tpl-b', order: 3 }]);
    assert.deepEqual(moveChanges(some(), 'tpl-a', -1), [], 'the first cannot move up');
    assert.deepEqual(moveChanges(some(), 'tpl-c', 1), [], 'the last cannot move down');
    assert.deepEqual(moveChanges(some(), 'tpl-navy', 1), [], 'an option moves within its own industry');
    assert.deepEqual(moveChanges(some(), 'tpl-none', 1), []);
    assert.deepEqual([canMove(some(), 'tpl-a', -1), canMove(some(), 'tpl-a', 1), canMove(some(), 'tpl-c', 1)], [false, true, false]);
  });

  it('places that were tied or had gaps are numbered again from 1 by the same move', () => {
    const untidy = [tpl('tpl-a', CONSUMER, 5), tpl('tpl-b', CONSUMER, 5), tpl('tpl-c', CONSUMER, 9)];
    assert.deepEqual(moveChanges(untidy, 'tpl-c', -1), [{ id: 'tpl-a', order: 1 }, { id: 'tpl-c', order: 2 }, { id: 'tpl-b', order: 3 }]);
  });
});

describe('a template\'s record', () => {
  it('a new id is tpl- and twelve letters and digits, so its picture can be named for it', () => {
    const id = newTemplateId('0a1b2c3d-4e5f-6789-abcd-ef0123456789');
    assert.equal(id, 'tpl-0a1b2c3d4e5f');
    assert.match(newTemplateId(), /^tpl-[0-9a-f]{12}$/);
    assert.equal(isTemplatePicture('/pictures/t-0a1b2c3d4e5f-bg-0123456789.webp', id), true);
  });

  it('what a save writes: the name trimmed, the look without a logo, a welcome picture, words or tokens, and the version one higher', () => {
    const draft = { ...draftFromTemplate({ theme: look('#0B3A75', { accent: '#F2A900', plate: 'dark', assets: { background: '/pictures/t-x-bg-0123456789.webp', backgroundFocus: { x: 10, y: 20 }, logo: '/pictures/kroger-logo-aaaaaaaaaa.png', hero: '/pictures/kroger-hero-bbbbbbbbbb.webp' }, copy: { eventTitle: 'Kroger day' } }) }) };
    const record = recordOf({ id: 'tpl-x', name: '  Trust Navy ', industry: FINANCE, status: 'Hidden', order: 3, kind: 'Starter', starterKey: 'fs-trust-navy', themeVersion: 4 }, draft);
    assert.deepEqual(record, {
      id: 'tpl-x', name: 'Trust Navy', industry: FINANCE, status: 'Hidden', order: 3, kind: 'Starter', starterKey: 'fs-trust-navy', themeVersion: 5,
      theme: { primary: '#0B3A75', accent: '#F2A900', plate: 'dark', assets: { background: '/pictures/t-x-bg-0123456789.webp', backgroundFocus: { x: 10, y: 20 } } },
    });
    assert.deepEqual(themeOfTemplate(draftFromTemplate({ theme: look('#166534', { art: 'consumer-fresh-green' }) })), { primary: '#166534', accent: null, assets: { background: null }, art: 'consumer-fresh-green' }, 'a drawn background is kept by its key, and only while there is no picture');
    assert.deepEqual(recordOf({ id: 'tpl-new', name: 'New', industry: CONSUMER }, draftFromTemplate({ theme: look('#166534') })), {
      id: 'tpl-new', name: 'New', industry: CONSUMER, status: 'Active', order: 0, kind: 'Custom', starterKey: '', themeVersion: 1, theme: { primary: '#166534', accent: null, assets: { background: null } },
    });
  });

  it('a save is stopped, in words, by a missing name, a name too long, an industry that is none of the six, and a contrast check that fails', () => {
    const fine = brandReport(draftFromTemplate({ theme: look('#166534') }));
    assert.deepEqual(templateProblems({ name: 'Fresh Green', industry: CONSUMER }, fine), []);
    assert.deepEqual(templateProblems({ name: '  ', industry: CONSUMER }, fine), ['Enter a template name to continue.']);
    assert.deepEqual(templateProblems({ name: 'n'.repeat(81), industry: CONSUMER }, fine), ['A template\'s name is 80 characters at most.']);
    assert.deepEqual(templateProblems({ name: 'Fresh Green', industry: 'Mining' }, fine), ['Choose one of the six industries.']);
    const failing = { ...fine, rows: fine.rows.map((row, at) => (at === 0 ? { ...row, pass: false, ratio: 3.2 } : row)) };
    assert.deepEqual(templateProblems({ name: 'Fresh Green', industry: CONSUMER }, failing), ['Words on the page have 3.2:1 and need 4.5:1. Choose a darker primary, or press Auto-fix, before you save.']);
    const accent = { ...fine, rows: [...fine.rows, { id: 'accent-rule', label: 'Accent rule on the page', pass: false, ratio: 1.4, need: 3, applies: true }] };
    assert.deepEqual(templateProblems({ name: 'Fresh Green', industry: CONSUMER }, accent), [], 'an accent that is too faint is not drawn: it never makes words unreadable, so it does not stop a save');
  });

  it('a copy is a Custom option of the same industry, last in it, under a name that is free', () => {
    const list = [...some(), tpl('tpl-d', CONSUMER, 4, { name: 'a (copy)' })];
    const copy = duplicateOf(list.find((entry) => entry.id === 'tpl-a'), list, 'tpl-fresh');
    assert.deepEqual([copy.id, copy.name, copy.industry, copy.order, copy.kind, copy.starterKey, copy.status, copy.themeVersion], ['tpl-fresh', 'a (copy 2)', CONSUMER, 5, 'Custom', '', 'Active', 1]);
    const starter = duplicateOf(list.find((entry) => entry.id === 'tpl-navy'), list, 'tpl-two');
    assert.deepEqual([starter.kind, starter.starterKey, starter.order], ['Custom', '', 2], 'a copy of a starter is not a starter');
    assert.notEqual(copy.theme, list.find((entry) => entry.id === 'tpl-a').theme, 'the look is copied, not shared');
  });
});

describe('a copy of a template the screen holds', () => {
  // The screen's records are Svelte state, which is a Proxy: the browser's structuredClone refuses one (found by templates.spec.ts).
  it('is made from a record that cannot be cloned as a structure, and shares nothing with it', () => {
    const theme = { primary: '#1E7B4F', accent: null, plate: 'light', assets: { background: null } };
    const held = { id: 'tpl-a', name: 'One', industry: 'Consumer', status: 'Active', order: 1, theme: new Proxy(theme, {}) };
    const copy = duplicateOf(held, [held], 'tpl-b');
    assert.deepEqual(copy.theme, theme);
    assert.notEqual(copy.theme.assets, theme.assets);
  });
});

describe('the addresses', () => {
  it('#templates is the list, #templates/<id> an option, #templates/new a new one (with the industry it was added in)', () => {
    assert.deepEqual(templateOfHash('#templates'), { id: null, industry: '' });
    assert.deepEqual(templateOfHash('#templates/tpl-0a1b2c3d4e5f'), { id: 'tpl-0a1b2c3d4e5f', industry: '' });
    assert.deepEqual(templateOfHash(`#templates/new?industry=${encodeURIComponent(FINANCE)}`), { id: 'new', industry: FINANCE });
    assert.deepEqual(templateOfHash('#templates/new?industry=Mining'), { id: 'new', industry: '' }, 'an industry that is none of the six is not carried');
    assert.equal(templateOfHash('#clients'), null);
    assert.equal(templateHash(), '#templates');
    assert.equal(templateHash('tpl-x'), '#templates/tpl-x');
    assert.equal(templateHash('new', 'Energy, Resources & Industrials'), '#templates/new?industry=Energy%2C%20Resources%20%26%20Industrials');
    assert.deepEqual(templateOfHash(templateHash('new', 'Energy, Resources & Industrials')), { id: 'new', industry: 'Energy, Resources & Industrials' });
  });
});

// Prompt 58, Phase 3 (the 11 Dec design, pages 87, 90 and 91): the overview shows the first three of an industry, the rest behind View all;
// the count and the search; one industry's page and its address.
describe('the overview: the first three, View all, the count and the search (Prompt 58)', () => {
  const nine = [1, 2, 3, 4, 5].map((n) => tpl(`tpl-c${n}`, CONSUMER, n, { name: `Consumer look ${n}` })).concat([1, 2, 3].map((n) => tpl(`tpl-f${n}`, FINANCE, n, { name: `Ledger ${n}` })), [tpl('tpl-t1', 'Technology, Media & Telecommunications', 1, { name: 'Signal' })]);

  it('shows the first three of each industry in their saved order, and View all only above three', () => {
    const view = overviewOf(nine);
    assert.equal(view.sections.length, 6);
    const consumer = view.sections.find((each) => each.industry === CONSUMER);
    assert.deepEqual(consumer.shown.map((each) => each.id), ['tpl-c1', 'tpl-c2', 'tpl-c3']);
    assert.equal(consumer.total, 5);
    assert.equal(consumer.more, true);
    const finance = view.sections.find((each) => each.industry === FINANCE);
    assert.equal(finance.shown.length, 3);
    assert.equal(finance.more, false);
    assert.equal(view.words, '9 templates across 3 industries');
  });

  it('counts in words: one template, one industry, none', () => {
    assert.equal(overviewOf([tpl('tpl-a', CONSUMER, 1)]).words, '1 template across 1 industry');
    assert.equal(overviewOf([]).words, 'No templates yet');
  });

  it('a search matches a name or an industry, whatever its case; only the sections with a match are left, with every match', () => {
    const byName = overviewOf(nine, '  consumer LOOK ');
    assert.deepEqual(byName.sections.map((each) => each.industry), [CONSUMER]);
    assert.equal(byName.sections[0].shown.length, 5);
    assert.equal(byName.sections[0].more, false);
    assert.equal(byName.words, '5 templates across 1 industry');
    assert.deepEqual(overviewOf(nine, 'financial').sections.map((each) => each.industry), [FINANCE]);
    const none = overviewOf(nine, 'zebra');
    assert.deepEqual(none.sections, []);
    assert.equal(none.words, 'No templates match "zebra"');
  });

  it('a template of no known industry is kept under Other, all of them, with no page of its own', () => {
    const view = overviewOf([1, 2, 3, 4].map((n) => tpl(`tpl-o${n}`, 'Space', n)));
    const other = view.sections.at(-1);
    assert.equal(other.industry, 'Other');
    assert.equal(other.shown.length, 4);
    assert.equal(other.more, false);
  });

  it('one industry: all of its templates, its count and its search', () => {
    const all = industryPageOf(nine, CONSUMER);
    assert.deepEqual(all.options.map((each) => each.id), ['tpl-c1', 'tpl-c2', 'tpl-c3', 'tpl-c4', 'tpl-c5']);
    assert.equal(all.words, '5 templates');
    const found = industryPageOf(nine, CONSUMER, 'look 4');
    assert.deepEqual(found.options.map((each) => each.id), ['tpl-c4']);
    assert.equal(found.words, '1 template');
    assert.equal(industryPageOf(nine, CONSUMER, 'zebra').words, 'No templates match "zebra"');
  });

  it('an industry has an address of its own, read both ways', () => {
    assert.equal(industrySlug('Energy, Resources & Industrials'), 'energy-resources-industrials');
    assert.equal(industryHash(CONSUMER), '#templates/industry/consumer');
    for (const industry of INDUSTRIES) assert.deepEqual(templateOfHash(industryHash(industry)), { id: null, industry, page: 'industry' });
    assert.deepEqual(templateOfHash('#templates/industry/nowhere'), { id: null, industry: '' }, 'an industry that is not one of the six is the list');
    assert.deepEqual(templateOfHash('#templates/tpl-abc'), { id: 'tpl-abc', industry: '' });
    assert.deepEqual(templateOfHash('#templates/new?industry=Consumer'), { id: 'new', industry: CONSUMER });
  });
});

describe('the tab: Templates, for whoever keeps the templates', () => {
  const roles = [['Super admin'], ['Admin'], ['Producer', 'client', { clientId: 'acme' }], ['Designer', 'client', { clientId: 'acme' }], ['Leadership', 'client', { clientId: 'acme' }]];

  it('is in the bar after Results and before People, holds the templates screen, and opens for templates.manage alone', () => {
    assert.deepEqual(ADMIN_TABS.map((tab) => tab.id), ['today', 'clients', 'results', 'templates', 'users']);
    const tab = ADMIN_TABS.find((entry) => entry.id === 'templates');
    assert.deepEqual([tab.title, [...tab.screens], tab.legacy], ['Templates', ['templates'], false]);
    assert.deepEqual([...TAB_ACTIONS.templates], ['templates.manage']);
  });

  it('a Super admin and an Admin see it; a Producer, a Designer and Leadership do not; nor does the PIN\'s legacy admin', () => {
    assert.deepEqual(roles.map(([role, scope, more]) => tabsShown(accessOf(role, scope, more)).some((tab) => tab.id === 'templates')), [true, true, false, false, false]);
    assert.deepEqual(roles.map(([role, scope, more]) => tabAllowed(accessOf(role, scope, more), 'templates')), [true, true, false, false, false]);
    assert.equal(legacyTabs().some((tab) => tab.id === 'templates'), false);
    assert.equal(tabAllowed(legacyAccess(null), 'templates'), false);
  });
});

describe('what the screen does, on SharePoint (mocked REST)', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const picture = (bytes = PNG) => ({ blob: new Blob([bytes], { type: 'image/png' }), mime: 'image/png', url: 'blob:x', bytes: bytes.length, width: 1, height: 1, quality: null, scaledDown: false, encodes: 0 });
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  let pages = 0;
  async function site(role = 'Admin') {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?templates-list=${pages += 1}`);
    ds.configure({ sharePoint: fake.settings });
    const access = accessOf(role);
    ds.setAccessGuard(writeGuard(access, ds.sharePointListTitles()));
    return { fake, ds, access };
  }
  const audit = async (ds) => (await ds.listAccessRecords('auditlog')).filter((line) => line.action === 'template').map((line) => line.detail);

  it('a new template is saved with its picture under its own name, last in its industry, and an audit line says so', async () => {
    const { ds, access, fake } = await site();
    const draft = draftFromTemplate({ theme: look('#166534') });
    const saved = await saveTemplate(ds, access, { record: { id: 'tpl-0a1b2c3d4e5f', name: 'Fresh Green', industry: CONSUMER }, draft, picture: picture(), templates: [], fresh: true });
    assert.equal(saved.order, 1);
    assert.equal(saved.themeVersion, 1);
    assert.ok(isTemplatePicture(saved.theme.assets.background, 'tpl-0a1b2c3d4e5f'), saved.theme.assets.background);
    assert.deepEqual(saved.theme.assets.backgroundFocus, { x: 50, y: 50 });
    assert.deepEqual((await ds.listBrandTemplates()).map((entry) => [entry.id, entry.name, entry.kind]), [['tpl-0a1b2c3d4e5f', 'Fresh Green', 'Custom']]);
    assert.deepEqual(await audit(ds), ['Created the template "Fresh Green" (Consumer)']);
    assert.equal(fake.count((entry) => entry.list === 'clients' && entry.method !== 'GET'), 0, 'no client is written');
  });

  it('an edit writes the look with the version one higher, replaces the picture and removes the old file; a picture removed leaves none', async () => {
    const { ds, access } = await site();
    const first = await saveTemplate(ds, access, { record: { id: 'tpl-aaaaaaaaaaaa', name: 'One', industry: CONSUMER }, draft: draftFromTemplate({ theme: look('#166534') }), picture: picture(), templates: [], fresh: true });
    const old = first.theme.assets.background;
    const next = await saveTemplate(ds, access, { record: { ...first, name: 'One, renamed' }, draft: { ...draftFromTemplate(first), primary: '#0B3A75' }, picture: picture(new Uint8Array([...PNG, 9])), templates: [first] });
    assert.equal(next.themeVersion, 2);
    assert.equal(next.theme.primary, '#0B3A75');
    assert.notEqual(next.theme.assets.background, old);
    await assert.rejects(ds.readPictureBytes(old), 'the picture it replaced is gone');
    const bare = await saveTemplate(ds, access, { record: next, draft: { ...draftFromTemplate(next), assets: { hero: null, logo: null, background: null }, focus: null }, picture: null, templates: [next] });
    assert.equal(bare.theme.assets.background, null);
    await assert.rejects(ds.readPictureBytes(next.theme.assets.background));
    assert.deepEqual(await audit(ds), ['Created the template "One" (Consumer)', 'Edited the template "One, renamed" (Consumer)', 'Edited the template "One, renamed" (Consumer)']);
  });

  it('a template someone else changed meanwhile is not written over', async () => {
    const { ds, access } = await site();
    const first = await saveTemplate(ds, access, { record: { id: 'tpl-aaaaaaaaaaaa', name: 'One', industry: CONSUMER }, draft: draftFromTemplate({ theme: look('#166534') }), picture: null, templates: [], fresh: true });
    await ds.updateBrandTemplate(first.id, { themeVersion: 7 });
    await assert.rejects(saveTemplate(ds, access, { record: first, draft: draftFromTemplate(first), picture: null, templates: [first] }), /changed by someone else/);
  });

  it('an industry changed moves the option to the end of its new industry', async () => {
    const { ds, access } = await site();
    const other = await saveTemplate(ds, access, { record: { id: 'tpl-bbbbbbbbbbbb', name: 'There', industry: FINANCE }, draft: draftFromTemplate({ theme: look('#166534') }), picture: null, templates: [], fresh: true });
    const first = await saveTemplate(ds, access, { record: { id: 'tpl-aaaaaaaaaaaa', name: 'One', industry: CONSUMER }, draft: draftFromTemplate({ theme: look('#166534') }), picture: null, templates: [other], fresh: true });
    const moved = await saveTemplate(ds, access, { record: { ...first, industry: FINANCE }, draft: draftFromTemplate(first), picture: null, templates: [other, first] });
    assert.deepEqual([moved.industry, moved.order], [FINANCE, 2]);
  });

  it('Hide and Show change the status alone; Move writes the two places; each says so in the audit list', async () => {
    const { ds, access } = await site();
    const a = await saveTemplate(ds, access, { record: { id: 'tpl-aaaaaaaaaaaa', name: 'A', industry: CONSUMER }, draft: draftFromTemplate({ theme: look('#166534') }), picture: null, templates: [], fresh: true });
    const b = await saveTemplate(ds, access, { record: { id: 'tpl-bbbbbbbbbbbb', name: 'B', industry: CONSUMER }, draft: draftFromTemplate({ theme: look('#166534') }), picture: null, templates: [a], fresh: true });
    await setTemplateStatus(ds, access, a, 'Hidden');
    await moveTemplate(ds, access, [a, b], 'tpl-bbbbbbbbbbbb', -1);
    const now = await ds.listBrandTemplates();
    assert.deepEqual(sectionsOf(now)[0].options.map((entry) => [entry.id, entry.order, entry.status, entry.themeVersion]), [['tpl-bbbbbbbbbbbb', 1, 'Active', 1], ['tpl-aaaaaaaaaaaa', 2, 'Hidden', 1]]);
    await setTemplateStatus(ds, access, a, 'Active');
    assert.deepEqual((await audit(ds)).slice(2), ['Hid the template "A" (Consumer)', 'Moved the template "B" up (Consumer)', 'Showed the template "A" (Consumer)']);
  });

  it('Duplicate makes a Custom copy with a picture file of its own; Delete removes the template and its own picture, and no other', async () => {
    const { ds, access } = await site();
    const first = await saveTemplate(ds, access, { record: { id: 'tpl-aaaaaaaaaaaa', name: 'One', industry: CONSUMER, kind: 'Starter', starterKey: 'consumer-one' }, draft: draftFromTemplate({ theme: look('#166534') }), picture: picture(), templates: [], fresh: true });
    const copy = await duplicateTemplate(ds, access, first, [first], 'tpl-cccccccccccc');
    assert.deepEqual([copy.name, copy.kind, copy.starterKey, copy.order], ['One (copy)', 'Custom', '', 2]);
    assert.ok(isTemplatePicture(copy.theme.assets.background, 'tpl-cccccccccccc'));
    assert.notEqual(copy.theme.assets.background, first.theme.assets.background);
    await deleteTemplate(ds, access, first);
    assert.deepEqual((await ds.listBrandTemplates()).map((entry) => entry.id), ['tpl-cccccccccccc']);
    await assert.rejects(ds.readPictureBytes(first.theme.assets.background));
    assert.equal((await ds.readPictureBytes(copy.theme.assets.background)).size, PNG.length, 'the copy keeps its picture');
    assert.deepEqual((await audit(ds)).slice(1), ['Duplicated the template "One" as "One (copy)" (Consumer)', 'Deleted the template "One" (Consumer)']);
  });

  it('a Producer can do none of it: the write guard refuses, and nothing is written', async () => {
    const { ds, fake } = await site('Admin');
    const producer = accessOf('Producer', 'client', { clientId: 'acme' });
    ds.setAccessGuard(writeGuard(producer, ds.sharePointListTitles()));
    await assert.rejects(saveTemplate(ds, producer, { record: { id: 'tpl-aaaaaaaaaaaa', name: 'One', industry: CONSUMER }, draft: draftFromTemplate({ theme: look('#166534') }), picture: null, templates: [], fresh: true }), (error) => error.name === 'AccessDenied');
    assert.equal(fake.count((entry) => entry.list === 'brandtemplates' && entry.method !== 'GET'), 0);
  });
});
