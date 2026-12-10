// Prompt 54, Phase 2: what a look copies. Run: node --test scripts/test-brand-look.js (part of `npm test`).
// applyLookFrom (lib/brand/brand-studio.js) field by field, from a template and from another client: the colours, the plate, the background and
// its focal point, never the logo, the welcome picture, the words or the name; the note of the template a look started from (decision 3b) as it
// is read, kept, marked "customised since", cleared and saved inside ThemeJson; a background of another's never saved by its address; and a
// mutation: a copy that takes the logo too is caught.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import * as studio from '../migration/src/lib/brand/brand-studio.js';
import { buildClientTheme, resolveClientTheme, reviseClientTheme, safeSource, withMotion } from '../migration/src/lib/brand/client-theme.js';

const ROOT = path.join(import.meta.dirname, '..');
const NOW = new Date('2026-12-10T09:30:00Z');

const kroger = Object.freeze({
  id: 'c-kroger', name: 'Kroger', slug: 'kroger', logoUrl: '/pictures/kroger-logo-aaaaaaaaaa.png', themeVersion: 4,
  theme: {
    version: 4, primary: '#0B3A75', accent: '#F2A900',
    assets: { hero: '/pictures/kroger-hero-bbbbbbbbbb.webp', logo: '/pictures/kroger-logo-aaaaaaaaaa.png', background: '/pictures/kroger-background-cccccccccc.webp', backgroundFocus: { x: 20, y: 30 }, tile: null },
    copy: { eventTitle: 'Kroger day', eventSubtitle: 'Fresh thinking', welcomeLine: 'Welcome, Kroger.', logoText: 'Kroger' },
    motion: { enabled: false },
  },
});
const dominos = Object.freeze({
  id: 'c-dominos', name: 'Dominos', slug: 'dominos', themeVersion: 2,
  theme: {
    version: 2, primary: '#0B648F', accent: '#E21737', plate: 'dark',
    assets: { hero: '/pictures/dominos-hero-1111111111.webp', logo: '/pictures/dominos-logo-2222222222.png', background: '/pictures/dominos-background-3333333333.webp', backgroundFocus: { x: 70, y: 10 }, tile: null },
    copy: { eventTitle: 'Dominos day', eventSubtitle: '', welcomeLine: 'Hello, Dominos.', logoText: 'Dominos' },
    source: { templateId: 'tpl-old', name: 'Old look', industry: 'Consumer', appliedAt: '2026-11-01T10:00:00.000Z' },
  },
});
const plain = Object.freeze({ id: 'c-plain', name: 'Plain', themeVersion: 1, theme: { version: 1, primary: '#5B3A99', accent: null, assets: { hero: null, logo: null, background: null, tile: null }, copy: {} } });

const withPicture = Object.freeze({
  id: 'tpl-fresh-green', name: 'Fresh Green', industry: 'Consumer', order: 1, status: 'Active', kind: 'Starter', starterKey: 'consumer-fresh-green', themeVersion: 3,
  theme: { primary: '#166534', accent: '#F2A900', plate: 'dark', assets: { background: '/pictures/t-fresh-green-bg-4444444444.webp', backgroundFocus: { x: 40, y: 60 } } },
});
const drawn = Object.freeze({
  id: 'tpl-harbour', name: 'Harbour', industry: 'Financial Services', order: 2, status: 'Active', kind: 'Starter', starterKey: 'fs-harbour', themeVersion: 1,
  theme: { primary: '#0B3A75', accent: null, art: 'fs-harbour' },
});
const coloursOnly = Object.freeze({ id: 'tpl-plum', name: 'Plum', industry: 'Life Sciences & Health Care', status: 'Active', kind: 'Custom', starterKey: '', themeVersion: 1, theme: { primary: '#8B2F6F', accent: null } });

/** The checks a copy must pass, whatever module does the copying (the mutation runs them on a broken copy). */
function holdsALook({ applyLookFrom, draftFromClient }) {
  const before = draftFromClient(kroger);
  const kept = structuredClone(before);
  const applied = applyLookFrom(before, withPicture, { from: 'template', now: NOW });
  assert.deepEqual(before, kept, 'the draft handed in is not changed');
  assert.deepEqual([applied.primary, applied.accent, applied.plate], ['#166534', '#F2A900', 'dark'], 'the colours and the plate are the template\'s');
  assert.deepEqual(applied.focus, { x: 40, y: 60 }, 'and its focal point');
  assert.deepEqual(applied.copy, { url: '/pictures/t-fresh-green-bg-4444444444.webp' }, 'its background is still to be copied into a file of the client\'s own');
  assert.equal(applied.assets.background, '/pictures/t-fresh-green-bg-4444444444.webp', 'and is shown meanwhile');
  assert.equal(applied.assets.logo, '/pictures/kroger-logo-aaaaaaaaaa.png', 'the client keeps its own logo');
  assert.equal(applied.assets.hero, '/pictures/kroger-hero-bbbbbbbbbb.webp', 'and its own welcome picture');
  const fromClient = applyLookFrom(before, dominos, { from: 'client', now: NOW });
  assert.equal(fromClient.assets.logo, '/pictures/kroger-logo-aaaaaaaaaa.png', 'another client\'s logo is never copied');
  assert.equal(fromClient.assets.hero, '/pictures/kroger-hero-bbbbbbbbbb.webp', 'nor its welcome picture');
}

describe('applyLookFrom: a template\'s look on a client\'s draft', () => {
  const { applyLookFrom, draftFromClient } = studio;

  it('copies the colours, the plate, the background and its focal point; never the logo or the welcome picture; and changes nothing it was handed', () => holdsALook(studio));

  it('notes the template it started from: its id, name and industry, and when', () => {
    const applied = applyLookFrom(draftFromClient(kroger), withPicture, { from: 'template', now: NOW });
    assert.deepEqual(applied.source, { templateId: 'tpl-fresh-green', name: 'Fresh Green', industry: 'Consumer', appliedAt: '2026-12-10T09:30:00.000Z' });
  });

  it('a template whose background is drawn in code hands on the drawing\'s key, to be drawn as a file of the client\'s own', () => {
    const applied = applyLookFrom(draftFromClient(kroger), drawn, { from: 'template', now: NOW });
    assert.deepEqual(applied.copy, { art: 'fs-harbour' });
    assert.deepEqual(applied.focus, { x: 50, y: 50 }, 'a background with no focal point of its own is centred');
    assert.deepEqual([applied.primary, applied.accent, applied.plate], ['#0B3A75', null, 'light']);
    assert.equal(applied.art, null, 'a client\'s draft never keeps a drawing\'s key: its background is a file');
  });

  it('a template with no background leaves the client\'s own background, and its focal point, where they are', () => {
    const applied = applyLookFrom(draftFromClient(kroger), coloursOnly, { from: 'template', now: NOW });
    assert.equal(applied.copy, null);
    assert.equal(applied.assets.background, '/pictures/kroger-background-cccccccccc.webp');
    assert.deepEqual(applied.focus, { x: 20, y: 30 });
    assert.equal(applied.primary, '#8B2F6F');
    assert.equal(applied.source.templateId, 'tpl-plum');
  });

  it('applying a second template replaces the note and the background of the first', () => {
    const first = applyLookFrom(draftFromClient(kroger), withPicture, { from: 'template', now: NOW });
    const second = applyLookFrom(first, drawn, { from: 'template', now: new Date('2026-12-11T08:00:00Z') });
    assert.deepEqual(second.source, { templateId: 'tpl-harbour', name: 'Harbour', industry: 'Financial Services', appliedAt: '2026-12-11T08:00:00.000Z' });
    assert.deepEqual(second.copy, { art: 'fs-harbour' });
  });

  it('a template with a damaged look applies the standard blue, never a broken colour', () => {
    const applied = applyLookFrom(draftFromClient(kroger), { id: 'tpl-x', name: 'X', industry: 'Consumer', theme: { primary: 'red; background:url(x)', accent: 7, plate: 'sideways', assets: { background: 'javascript:alert(1)' } } }, { from: 'template', now: NOW });
    assert.deepEqual([applied.primary, applied.accent, applied.plate, applied.copy], ['#045BCC', null, 'light', null]);
  });
});

describe('applyLookFrom: another client\'s look (decision 2)', () => {
  const { applyLookFrom, draftFromClient } = studio;

  it('copies the colours, the plate, the background and its focal point, and clears the note of a template', () => {
    const start = applyLookFrom(draftFromClient(kroger), withPicture, { from: 'template', now: NOW });
    const copied = applyLookFrom(start, dominos, { from: 'client', now: NOW });
    assert.deepEqual([copied.primary, copied.accent, copied.plate], ['#0B648F', '#E21737', 'dark']);
    assert.deepEqual(copied.copy, { url: '/pictures/dominos-background-3333333333.webp' });
    assert.deepEqual(copied.focus, { x: 70, y: 10 });
    assert.equal(copied.source, null, 'a look copied from a client started from no template, whatever that client started from');
  });

  it('a client with no background leaves this client\'s own', () => {
    const copied = applyLookFrom(draftFromClient(kroger), plain, { from: 'client', now: NOW });
    assert.equal(copied.copy, null);
    assert.equal(copied.assets.background, '/pictures/kroger-background-cccccccccc.webp');
    assert.equal(copied.primary, '#5B3A99');
  });
});

describe('the note of the template a look started from (decision 3b)', () => {
  const { applyLookFrom, changesForSave, cloneDraft, customised, draftFromClient, sameDraft } = studio;

  it('is read from a stored theme, and a damaged one is dropped', () => {
    assert.deepEqual(draftFromClient(dominos).source, { templateId: 'tpl-old', name: 'Old look', industry: 'Consumer', appliedAt: '2026-11-01T10:00:00.000Z' });
    assert.equal(draftFromClient(kroger).source, null);
    for (const bad of [null, 'tpl-x', [], { name: 'No id' }, { templateId: '', name: 'Empty id' }, { templateId: 7, name: 'A number' }, { templateId: 'tpl-x' }]) {
      assert.equal(safeSource(bad), null, JSON.stringify(bad));
    }
    assert.deepEqual(safeSource({ templateId: 'tpl-x', name: 'X', industry: 42, appliedAt: 'yesterday', customised: 'yes', extra: 1 }), { templateId: 'tpl-x', name: 'X', industry: '', appliedAt: '' }, 'an industry that is no words, a date that is none, and anything else are left out');
    assert.deepEqual(safeSource({ templateId: 'tpl-x', name: 'X', industry: 'Consumer', appliedAt: '2026-12-10T09:30:00.000Z', customised: true }).customised, true);
    assert.equal(safeSource({ templateId: 'tpl-x', name: 'n'.repeat(400) }).name.length, 120, 'a name is cut to a line');
  });

  it('a hand edit keeps the note and adds "customised since"; a draft with no note stays without one', () => {
    const applied = applyLookFrom(draftFromClient(kroger), withPicture, { from: 'template', now: NOW });
    const edited = customised({ ...applied, primary: '#123456' });
    assert.deepEqual(edited.source, { ...applied.source, customised: true });
    assert.equal(applied.source.customised, undefined, 'the draft handed in is not changed');
    assert.equal(customised(draftFromClient(kroger)).source, null);
    assert.equal(customised(edited), edited, 'a draft already marked is handed back as it is');
  });

  it('applying the same template again takes the mark away', () => {
    const edited = customised(applyLookFrom(draftFromClient(kroger), withPicture, { from: 'template', now: NOW }));
    assert.equal(applyLookFrom(edited, withPicture, { from: 'template', now: NOW }).source.customised, undefined);
  });

  it('is part of what makes two drafts differ, and is copied with a draft', () => {
    const base = draftFromClient(dominos);
    const applied = applyLookFrom(base, { ...withPicture, theme: { primary: base.primary, accent: base.accent, plate: base.plate } }, { from: 'template', now: NOW });
    assert.equal(sameDraft(applied, base), false, 'the same colours started from another template is a change to save');
    assert.equal(sameDraft(customised(base), base), false);
    const copy = cloneDraft(applied);
    assert.deepEqual(copy, applied);
    assert.notEqual(copy.source, applied.source);
  });

  it('a save writes it inside ThemeJson, beside the words, the Animations switch and the pictures it keeps', () => {
    const saved = draftFromClient(kroger);
    const next = { ...applyLookFrom(saved, coloursOnly, { from: 'template', now: NOW }) };
    const changes = changesForSave(kroger, next, saved);
    assert.deepEqual(changes.theme.source, { templateId: 'tpl-plum', name: 'Plum', industry: 'Life Sciences & Health Care', appliedAt: '2026-12-10T09:30:00.000Z' });
    assert.deepEqual(changes.theme.copy, kroger.theme.copy, 'the words stay the client\'s');
    assert.deepEqual(changes.theme.motion, { enabled: false });
    assert.equal(changes.theme.assets.logo, kroger.theme.assets.logo);
    assert.equal(changes.theme.assets.hero, kroger.theme.assets.hero);
    assert.equal(changes.themeVersion, 5);
    assert.equal(changes.primaryColor, '#8B2F6F');
    assert.equal('logoUrl' in changes, false, 'the logo address is not written: it did not change');
    assert.equal('art' in changes.theme, false, 'a client\'s theme never holds a drawing\'s key');
    assert.deepEqual(resolveClientTheme({ ...kroger, ...changes }).copy.welcomeLine, 'Welcome, Kroger.');
  });

  it('a look with no note is saved with none, exactly as before', () => {
    const saved = draftFromClient(kroger);
    const changes = changesForSave(kroger, { ...saved, primary: '#166534' }, saved);
    assert.equal('source' in changes.theme, false);
    const cleared = changesForSave(dominos, applyLookFrom(draftFromClient(dominos), plain, { from: 'client', now: NOW }), draftFromClient(dominos));
    assert.equal('source' in cleared.theme, false, 'copy from a client clears the note in what is stored');
  });

  it('a background of a template or of another client is never saved by its address: the save is refused until it is a file of the client\'s own', () => {
    const saved = draftFromClient(kroger);
    const applied = applyLookFrom(saved, withPicture, { from: 'template', now: NOW });
    assert.throws(() => changesForSave(kroger, applied, saved), /background .* not .* copied/i);
    const own = { ...applied, copy: null, assets: { ...applied.assets, background: '/pictures/kroger-background-dddddddddd.webp' } };
    const changes = changesForSave(kroger, own, saved);
    assert.equal(changes.theme.assets.background, '/pictures/kroger-background-dddddddddd.webp');
    assert.deepEqual(changes.theme.assets.backgroundFocus, { x: 40, y: 60 });
  });

  it('the other writers of a theme carry the note over: an edit of the client\'s words, and the Animations switch', () => {
    const revised = reviseClientTheme(dominos.theme, { version: 3, copy: { eventTitle: 'New words' } });
    assert.deepEqual(revised.source, dominos.theme.source);
    assert.deepEqual(withMotion(dominos.theme, false).source, dominos.theme.source);
    assert.equal('source' in reviseClientTheme(kroger.theme, { version: 5, copy: {} }), false);
    assert.equal('source' in buildClientTheme({ primary: '#045BCC', source: { name: 'no id' } }), false, 'a damaged note is not written');
  });

  it('what a participant\'s page resolves from a theme is the same with a note as without one', () => {
    const { source: _note, ...without } = dominos.theme;
    assert.deepEqual(resolveClientTheme(dominos), resolveClientTheme({ ...dominos, theme: without }));
  });
});

describe('the check can fail: a copy that takes the logo too is caught', () => {
  it('a mutant of applyLookFrom that copies the source\'s logo fails the same checks', async () => {
    const file = path.join(ROOT, 'migration', 'src', 'lib', 'brand', 'brand-studio.js');
    const code = await readFile(file, 'utf8');
    const marker = 'assets: { ...draft.assets, background:';
    assert.equal(code.split(marker).length, 2, 'applyLookFrom builds the pictures in one place');
    const mutant = code.replace(marker, 'assets: { ...draft.assets, logo: from.assets.logo, background:')
      .replace(/from '\.\/([\w-]+\.js)'/g, (_all, name) => `from '${pathToFileURL(path.join(path.dirname(file), name)).href}'`);
    const dir = await mkdtemp(path.join(os.tmpdir(), 'pms-look-mutant-'));
    try {
      await writeFile(path.join(dir, 'mutant.mjs'), mutant);
      const broken = await import(pathToFileURL(path.join(dir, 'mutant.mjs')).href);
      assert.throws(() => holdsALook(broken), /logo/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
