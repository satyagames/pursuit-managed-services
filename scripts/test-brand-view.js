// Prompt 52, Phase 6: a client's Brand customization as the v2 design draws it (pages 33 to 36). Run: node --test scripts/test-brand-view.js
// (part of `npm test`). What this holds, in plain JS (lib/admin/brand-studio-view.js): whether the draft has pictures and a look of its own (the
// "No assets uploaded" and "No custom appearance yet" cards, and Reset to standard blue), each picture row's two lines, the line under the
// card's buttons, the preview's caption, and the save bar's words. What it does not hold: the screen (brand-studio*.spec.ts, amended in Phase 8).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assetLines, barWords, colourName, footNote, hasAssets, previewCaption } from '../migration/src/lib/admin/brand-studio-view.js';
import { customLook } from '../migration/src/lib/brand/brand-studio.js';
import { slotSpec } from '../migration/src/lib/brand/asset-specs.js';
import { deviceById, fitToBox } from '../migration/src/lib/brand/brand-devices.js';

const standard = { primary: '#045BCC', accent: null, plate: 'light', assets: { hero: null, logo: null, background: null }, focus: null };

describe('Brand customization (Prompt 52, Phase 6)', () => {
  it('a draft has pictures when any slot holds one', () => {
    assert.equal(hasAssets(standard), false);
    assert.equal(hasAssets({ ...standard, assets: { ...standard.assets, logo: 'logo.webp' } }), true);
  });

  it('a look of its own is a primary other than standard blue, an accent, or the dark plate; pictures do not count', () => {
    assert.equal(customLook(standard), false);
    assert.equal(customLook({ ...standard, primary: '#045bcc' }), false, 'the case of a colour does not matter');
    assert.equal(customLook({ ...standard, assets: { ...standard.assets, hero: 'h.webp' } }), false);
    assert.equal(customLook({ ...standard, primary: '#0B3A75' }), true);
    assert.equal(customLook({ ...standard, accent: '#FFB000' }), true);
    assert.equal(customLook({ ...standard, plate: 'dark' }), true);
  });

  it('each picture row says its size and shape, then its limit', () => {
    assert.deepEqual(assetLines(slotSpec('hero')), { spec: '1200 × 1200 px · 1:1 square', limit: 'Up to 300 KB' });
    assert.deepEqual(assetLines(slotSpec('logo')), { spec: '800 × 400 px · 2:1 wide', limit: 'Up to 150 KB' });
    assert.deepEqual(assetLines(slotSpec('background')), { spec: '1536 × 2048 px · 3:4 tall', limit: 'Up to 350 KB' });
  });

  // (Prompt 56, Phase 3: the 11 Dec design's words, pages 34 and 35.)
  it('the line under the buttons: what Reset does once there is a look to reset, else what Copy brings', () => {
    assert.equal(footNote({ custom: true }), 'Standard blue is #045BCC. Resetting changes colors and the logo plate, not images.');
    assert.equal(footNote({ custom: false }), 'Copy an existing brand instead of uploading assets one at a time.');
  });

  it('a colour is named when it is a preset', () => {
    assert.equal(colourName('#045bcc'), 'Standard blue');
    assert.equal(colourName('#0A6B6B'), 'Teal');
    assert.equal(colourName('#123456'), '#123456');
  });

  it('the preview caption: the device, its size, the screen and the colour', () => {
    assert.equal(previewCaption({ device: deviceById('phone'), scene: { label: 'Welcome' }, primary: '#045BCC' }), 'iPhone · 390 × 844 px · Welcome · Standard blue');
    assert.equal(previewCaption({ device: deviceById('ipad-landscape'), scene: { label: 'Finale' }, primary: '#123456' }), 'iPad landscape · 1180 × 820 px · Finale · #123456');
  });

  it('the preview fits its stage both ways: a phone by its height, a desktop by its width, never enlarged', () => {
    assert.deepEqual(fitToBox(deviceById('phone'), 460, 400), { scale: 400 / 844, width: Math.round(390 * 400 / 844), height: 400 });
    assert.deepEqual(fitToBox(deviceById('desktop'), 720, 400), { scale: 0.4444444444444444, width: 640, height: 400 });
    assert.equal(fitToBox(deviceById('desktop'), 720, 2000).scale, 0.5);
    assert.equal(fitToBox(deviceById('phone'), 2000, 2000).scale, 1, 'never enlarged');
  });

  it("the save bar's words: saving, unsaved, saved this visit, or nothing changed", () => {
    assert.equal(barWords({ busy: true, dirty: true, saved: false }), 'Saving...');
    assert.equal(barWords({ busy: false, dirty: true, saved: true }), 'Unsaved changes');
    assert.equal(barWords({ busy: false, dirty: false, saved: true }), 'All changes saved');
    assert.equal(barWords({ busy: false, dirty: false, saved: false }), 'No changes to save');
  });
});
