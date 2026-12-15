// Prompt 62, Phase 1: the Deloitte brand rules as code (lib/brand/deloitte-brand-rules.js). Run: node --test scripts/test-deloitte-brand-rules.js
// (part of `npm test`, group "brand").
//
// Table-driven: each rule is shown failing on a look made to break it, and passing on a good one; then every one of the 43 starter looks passes
// `brandCheck`. The rules are the two guides' (US "Brand platform guidelines", June 2025, and the "Deloitte Language and Style Guide", May 2026),
// with the page numbers in the module; docs/REFACTOR-62.md lists them. The messages are plain, confident, human, in sentence case (language guide
// pp. 24, 30): this file pins the words of each.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACCENTS, GRADIENTS, GROUNDS, PALETTE, brandCheck, brandVerdict, draftBrandCheck, drawingFindings, paletteFamily, templateBrandCheck,
} from '../migration/src/lib/brand/deloitte-brand-rules.js';
import { STARTERS, starterTemplate } from '../migration/src/lib/brand/template-starters.js';
import { draftFromTemplate } from '../migration/src/lib/brand/brand-studio.js';
import { readFileSync } from 'node:fs';

/** A look that keeps every rule: charcoal page, Deloitte Green accent, the light plate, a drawn background. */
const GOOD = Object.freeze({ primary: '#282728', accent: '#86BC25', plate: 'light', art: 'rings' });
const rulesOf = (look) => brandCheck(look).map((finding) => finding.rule);

describe('the closed palette (visual guide pp. 40, 42, 44)', () => {
  it('holds the three primary and eight secondary colours, the light background and the three gradients, and nothing else', () => {
    assert.deepEqual(Object.values(PALETTE).sort(), ['#000000', '#005587', '#00A3E0', '#046A38', '#26890D', '#282728', '#86BC25', '#86EB22', '#A0DCFF', '#E2E2E2', '#E6E6E6', '#FFFFFF'].sort());
    assert.deepEqual(Object.values(GRADIENTS).map((stops) => [...stops]), [['#B7E320', '#63C631'], ['#FCFF5D', '#6BC930'], ['#86EB22', '#3FC3EC']]);
    assert.ok(Object.isFrozen(PALETTE) && Object.isFrozen(GRADIENTS));
  });

  it('a page colour is one of four dark grounds the page shows as they are; an accent one of six that show on all of them', () => {
    assert.deepEqual([...GROUNDS], ['#000000', '#282728', '#046A38', '#005587']);
    assert.deepEqual([...ACCENTS], ['#86BC25', '#86EB22', '#00A3E0', '#A0DCFF', '#26890D', '#E6E6E6']);
  });

  it('a colour is in the family when it is a palette colour, or the same hue made lighter or darker; greys belong to the greys', () => {
    assert.equal(paletteFamily('#86bc25'), '#86BC25');
    assert.equal(paletteFamily('#045732'), '#046A38', 'the page\'s darker shade of the deep green');
    assert.equal(paletteFamily('#00416F'), '#005587');
    assert.equal(paletteFamily('#000102'), '#000000', 'the page\'s near-black top');
    assert.equal(paletteFamily('#212021'), '#282728');
    assert.equal(paletteFamily('#B4232C'), null, 'red is not in it');
    assert.equal(paletteFamily('#0B1F3A'), null, 'nor is navy, though it is near a blue');
    assert.equal(paletteFamily('#5B3FD0'), null);
  });
});

describe('brandCheck: each rule fails on a look made to break it, and passes on a good one', () => {
  it('a good look has no findings, and its verdict says so', () => {
    assert.deepEqual(brandCheck(GOOD), []);
    assert.deepEqual(brandVerdict(brandCheck(GOOD)), { ok: true, words: 'Matches the Deloitte brand' });
  });

  /** [rule, a look that breaks it, the first finding's words]. */
  const CASES = [
    ['ground', { ...GOOD, primary: '#B4232C' }, 'Its page colour, #B4232C, is not a Deloitte brand colour.'],
    ['accent', { ...GOOD, accent: '#F2A900' }, 'Its accent, #F2A900, is not a Deloitte brand colour.'],
    ['text', { ...GOOD, primary: '#00A3E0' }, 'White words on #00A3E0 read at 2.4:1 and need 4.5:1, so the page would darken it.'],
    ['green-text', { ...GOOD, primary: '#86BC25', accent: '#A0DCFF' }, 'Deloitte Green cannot carry white words (2.2:1). Use it for the circle or the accent.'],
    ['neon', { ...GOOD, primary: '#E6E6E6', accent: '#86EB22' }, 'Neon green is for dark pages only.'],
    ['logo', { ...GOOD, primary: '#E6E6E6', accent: '#00A3E0' }, 'The page is too light for the white Deloitte logo with its green dot.'],
    ['plate', { ...GOOD, plate: 'grey' }, 'Choose the light or the dark plate for the logo.'],
    ['green', { ...GOOD, accent: '#A0DCFF', art: null }, 'Deloitte Green is missing. Draw the circle in it, or make it the accent.'],
  ];
  for (const [rule, look, words] of CASES) {
    it(`${rule}: "${words}"`, () => {
      const findings = brandCheck(look);
      assert.ok(findings.some((finding) => finding.rule === rule), `${rule} in ${JSON.stringify(findings)}`);
      assert.equal(findings.find((finding) => finding.rule === rule).words, words);
      assert.deepEqual(brandVerdict(findings), { ok: false, words: `Needs a look: ${findings[0].words}` });
      assert.ok(!rulesOf({ ...GOOD }).includes(rule));
    });
  }

  it('words are plain sentences in sentence case, with no jargon and no colour said by colour alone', () => {
    for (const [, look] of CASES) {
      for (const { words } of brandCheck(look)) {
        // (Sentence case: a capital only at the start of a sentence, in a hex value, and in the brand's proper names.)
        const rest = words.replace(/Deloitte Green|Deloitte|#[0-9A-F]{6}/g, '').replace(/(^|[.!?]\s+)[A-Z]/g, '$1');
        assert.doesNotMatch(rest, /[A-Z]/, words);
        assert.match(words, /\.$/, words);
        assert.doesNotMatch(words, /\b(WCAG|AA|luminance|hex|delta|ratio)\b/i, words);
      }
    }
  });

  it('a look with a picture of its own is checked for its colours, not its drawing', () => {
    assert.deepEqual(brandCheck({ ...GOOD, art: null, picture: true }), []);
    assert.deepEqual(rulesOf({ ...GOOD, accent: '#A0DCFF', art: null, picture: true }), ['green']);
  });
});

describe('the drawing, read as data (visual guide pp. 64 to 71)', () => {
  const W = 1536;
  const H = 2048;
  const hero = { type: 'circle', x: W * 0.76, y: H * 0.62, r: W * 0.17, stroke: 'green', alpha: 1, hero: true };
  const plan = (...more) => ({ width: W, height: H, gradient: 'G1', elements: [hero, ...more] });
  const ring = (r, extra = {}) => ({ type: 'circle', x: hero.x, y: hero.y, r, stroke: 'white', alpha: 0.3, ...extra });
  const inks = { accent: '#A0DCFF' };

  /** [rule, a drawing that breaks it, its words]. */
  const CASES = [
    ['full-circle', { ...plan(), elements: [{ ...hero, x: W * 0.3 }] }, 'Its drawing does not end with a full circle on the right.'],
    ['full-circle', { ...plan(), elements: [{ ...hero, x: W - hero.r / 2 }] }, 'Its drawing does not end with a full circle on the right.'],
    ['cut-right', plan({ type: 'arc', x: W * 0.95, y: H * 0.2, r: 80, from: 0, to: 2, stroke: 'white', alpha: 0.3 }), 'A cut circle sits to the right of the full circle. The drawing should end with the full circle.'],
    ['overlap', plan({ type: 'circle', x: hero.x - hero.r, y: hero.y, r: hero.r, stroke: 'white', alpha: 0.3 }), 'Two circles overlap in its drawing, which can read as another brand\'s mark.'],
    ['cut-up', plan(...[0, 1, 2, 3].map((at) => ({ type: 'arc', x: hero.x, y: hero.y, r: hero.r * 1.5, from: at, to: at + 0.5, stroke: 'white', alpha: 0.3 }))), 'A circle in its drawing is cut into more than three pieces.'],
    ['motif-colours', plan(ring(hero.r * 1.3), ring(hero.r * 1.6, { stroke: 'accent' }), ring(hero.r * 1.9, { stroke: 'gradient' })), 'Its drawing uses four colours. Keep it to three.'],
    ['green-strength', { ...plan(), elements: [{ ...hero, alpha: 0.4 }] }, 'Its Deloitte Green circle is faint. Draw it at full strength.'],
  ];
  for (const [rule, drawing, words] of CASES) {
    it(`${rule}: "${words}"`, () => {
      const findings = drawingFindings(drawing, inks);
      assert.deepEqual(findings.map((finding) => finding.rule), [rule]);
      assert.equal(findings[0].words, words);
    });
  }

  it('concentric rings, nested circles, dots apart from one another and a cut circle to the left are all fine', () => {
    const fine = plan(ring(hero.r * 1.3), ring(hero.r * 1.6), { type: 'circle', x: hero.x, y: hero.y, r: hero.r * 0.4, fill: 'white', alpha: 0.3 },
      { type: 'arc', x: W * 0.1, y: H * 1.05, r: W * 0.3, from: Math.PI, to: Math.PI * 2, stroke: 'accent', alpha: 0.3 },
      ...[0, 1, 2].map((at) => ({ type: 'dot', x: W * 0.1 + at * 40, y: H * 0.1, r: 10, fill: 'white', alpha: 0.3 })));
    assert.deepEqual(drawingFindings(fine, inks), []);
  });
});

describe('the 43 starter looks', () => {
  it('every one matches the Deloitte brand: palette colours only, readable words, Deloitte Green prominent, and a drawing that keeps the circle rules', () => {
    const failing = STARTERS.map((starter) => [starter.name, brandCheck(starter).map((finding) => finding.words)]).filter(([, words]) => words.length);
    assert.deepEqual(failing, []);
  });

  it('every page colour is one of the four grounds and every accent one of the six', () => {
    for (const starter of STARTERS) {
      assert.ok(GROUNDS.includes(starter.primary), `${starter.name}: ${starter.primary}`);
      assert.ok(ACCENTS.includes(starter.accent), `${starter.name}: ${starter.accent}`);
    }
  });
});

// Phase 4: the "Deloitte brand check" chip, on a template's card (its stored look) and in Brand Studio's template mode (the draft being edited).
// Both say the same thing for the same look; it informs and never stops a save.
describe('the brand check chip (Phase 4)', () => {
  it('a card and the editor agree: the stored look and the draft made from it give the same verdict', () => {
    for (const [at, starter] of STARTERS.entries()) {
      const template = starterTemplate(starter, at);
      assert.deepEqual(brandVerdict(draftBrandCheck(draftFromTemplate(template))), brandVerdict(templateBrandCheck(template)), starter.name);
    }
    const off = { id: 'tpl-x', name: 'Off', theme: { primary: '#123456', accent: '#F2A900', assets: { background: null }, art: 'rings' } };
    assert.deepEqual(brandVerdict(draftBrandCheck(draftFromTemplate(off))), brandVerdict(templateBrandCheck(off)));
    assert.equal(brandVerdict(templateBrandCheck(off)).ok, false);
  });

  it('the editor checks the draft as it is now: a colour changed by hand, or a picture chosen but not saved yet', () => {
    const draft = draftFromTemplate(starterTemplate(STARTERS[0], 1));
    assert.equal(brandVerdict(draftBrandCheck(draft)).words, 'Matches the Deloitte brand');
    assert.match(brandVerdict(draftBrandCheck({ ...draft, primary: '#B4232C' })).words, /^Needs a look: /);
    assert.deepEqual(draftBrandCheck(draft, { picture: true }), brandCheck({ primary: draft.primary, accent: draft.accent, plate: draft.plate, art: null, picture: true }));
  });

  it('the chip shows a mark and words, never colour alone; it sits on each card and in the editor of a template only; it never stops a save', () => {
    const chip = readFileSync(new URL('../migration/src/admin/BrandCheck.svelte', import.meta.url), 'utf8');
    assert.match(chip, /<Icon name=\{verdict\.ok \? 'check-circle' : 'info'\}/);
    assert.match(chip, /\{verdict\.words\}/);
    assert.match(chip, /data-testid="brand-check"/);
    const list = readFileSync(new URL('../migration/src/admin/AdminTemplates.svelte', import.meta.url), 'utf8');
    assert.match(list, /<BrandCheck verdict=\{brandVerdict\(templateBrandCheck\(template\)\)\}/);
    const studio = readFileSync(new URL('../migration/src/admin/BrandStudio.svelte', import.meta.url), 'utf8');
    assert.match(studio, /\{#if template\}\s*<h2[\s\S]*?<BrandCheck verdict=\{checked\} \/>\s*\{:else\}/, 'the template editor draws it under its heading');
    assert.doesNotMatch(studio.slice(studio.indexOf('const problems')), /^.*brandCheck|draftBrandCheck.*problems/m, 'the check is not among what stops the save');
  });
});

// The owner's answer to decision 5 (15 Dec 2026): a client's Brand customization shows the check too, as information only. A client visit is a
// mixed brand, the client's and Deloitte's, and changes with the session's deal, so a client's look outside the palette is "Mixed brand", not
// something to fix.
describe('the brand check on a client\'s look (decision 5)', () => {
  it('a client\'s look in its own colours is a mixed brand, said with the first finding; one in the palette matches', () => {
    const own = brandCheck({ primary: '#B4232C', accent: '#F2A900', plate: 'light', picture: true });
    assert.deepEqual(brandVerdict(own, { client: true }), { ok: false, mixed: true, words: `Mixed brand: ${own[0].words}` });
    assert.deepEqual(brandVerdict([], { client: true }), { ok: true, words: 'Matches the Deloitte brand' });
    assert.deepEqual(brandVerdict(own), { ok: false, words: `Needs a look: ${own[0].words}` }, 'a template\'s words do not change');
  });

  it('the chip shows a mixed brand as information (an i and the info colours); the client\'s Brand customization draws it, and it stops nothing', () => {
    const chip = readFileSync(new URL('../migration/src/admin/BrandCheck.svelte', import.meta.url), 'utf8');
    assert.match(chip, /verdict\.ok \? 'chip--ok' : verdict\.mixed \? 'chip--info' : 'chip--warn'/);
    const studio = readFileSync(new URL('../migration/src/admin/BrandStudio.svelte', import.meta.url), 'utf8');
    assert.match(studio, /brandVerdict\(draftBrandCheck\(draft, \{ picture: Boolean\(pending\.background\) \}\), \{ client: !template \}\)/);
    assert.match(studio, /\{#if !template\}<BrandCheck verdict=\{checked\} \/>\{\/if\}/);
  });
});
