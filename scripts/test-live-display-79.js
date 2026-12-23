// Prompt 79: the Live display's wall, fixed. The layout's rules are read from the sheets that own them (a control row never shares an area with the
// stat band; the question card grows with its content; the wall is one surface in the client's brand; the room's type sizes), and the default brand
// (the Deloitte dark green for a client with no colour) is checked as a function. The browser side is scripts/migration-tests/live-wall-79.spec.ts.
// Run: node --test scripts/test-live-display-79.js (also part of npm test).

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { WALL_DEFAULT_BRAND, wallBrandOf, wallTokens } from '../migration/src/lib/brand/wall-brand.js';
import { contrastRatio } from '../migration/src/lib/brand/theme.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'migration', 'src');
const read = (file) => readFile(path.join(SRC, file), 'utf8');

/** The bodies of every rule whose selector is exactly `selector` (whitespace-normalised, joined), or '' when there is none. */
function ruleOf(sheet, selector) {
  const pattern = new RegExp(`(^|\\n)\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g');
  return [...sheet.matchAll(pattern)].map((match) => match[2].replace(/\s+/g, ' ').trim()).join(' ');
}

describe('the wall\'s default brand (Prompt 79, fix 3): the Deloitte dark green when the client has no colour', () => {
  it('a client with no colour of its own is drawn in the design\'s dark green, with its lime', () => {
    assert.deepEqual(wallBrandOf(null), { primary: '#12251E', secondary: '#A9E36A' });
    assert.deepEqual(wallBrandOf({ name: 'No colours' }), WALL_DEFAULT_BRAND);
    assert.deepEqual(wallBrandOf({ name: 'Blank', primaryColor: '   ' }), WALL_DEFAULT_BRAND);
  });

  it('a client with a colour is drawn in its own; its secondary falls back to its primary', () => {
    assert.deepEqual(wallBrandOf({ primaryColor: '#0060A9', secondaryColor: '#E31837' }), { primary: '#0060A9', secondary: '#E31837' });
    assert.deepEqual(wallBrandOf({ primaryColor: '#0060A9' }), { primary: '#0060A9', secondary: '#0060A9' });
  });

  it('the default wall is the deep green with white words, and passes the contrast guard without a move', () => {
    const { tokens, adjustments } = wallTokens(wallBrandOf(null), 'dark');
    assert.equal(tokens['--wall-ground'], '#12251E');
    assert.equal(tokens['--wall-ink'], '#FFFFFF');
    assert.ok(contrastRatio('#FFFFFF', tokens['--wall-ground']) >= 4.5);
    assert.deepEqual(adjustments, []);
  });

  it('the figures pass 4.5:1 on their band too, not only on the ground, for every sample client in both looks', async () => {
    const clients = JSON.parse(await readFile(path.join(ROOT, 'server', 'data', 'clients.json'), 'utf8'));
    for (const client of [null, ...clients]) {
      for (const look of ['dark', 'light']) {
        const { tokens } = wallTokens(wallBrandOf(client), look);
        for (const under of ['--wall-ground', '--wall-band']) assert.ok(contrastRatio(tokens['--wall-figure'], tokens[under]) >= 4.5, `${client?.name ?? 'no client'}, ${look}: figures on ${under}`);
      }
    }
  });

  it('the page draws the wall with the wall\'s own brand (the section reads it through wallBrandOf, never the admin grey)', async () => {
    const state = await read('lib/admin/live-state.svelte.ts');
    assert.match(state, /wallTokens\(wallBrandOf\(structure\?\.client \?\? null\), wallLook\)/);
  });
});

describe('the control row and the stat band never share an area (Prompt 79, fix 1)', () => {
  it('the stage takes what its content needs on the page; only full screen gives it what is left', async () => {
    const stage = await read('admin/LiveStage.svelte');
    assert.match(ruleOf(stage, '.live__stage'), /flex: 0 0 auto;/);
    assert.doesNotMatch(ruleOf(stage, '.live__stage'), /flex: 1 1 0/, 'the page\'s stage has no basis of 0 (it collapsed under the controls)');
    assert.match(stage, /:global\(\.live--present\) \.live__stage \{\s*flex: 1 1 0;/, 'full screen alone gives the stage what is left');
  });

  it('the foot follows the stage as a column: the footer line, then the controls, each a row of its own', async () => {
    const stage = await read('admin/LiveStage.svelte');
    assert.match(ruleOf(stage, '.live__foot'), /flex-direction: column;/);
    assert.doesNotMatch(ruleOf(stage, '.live__pager'), /grid-(row|column)|position/);
    const at = ['class="live__stage"', '<LiveFigures', '<ResultCard', 'class="live__foot"', 'data-testid="wall-footer"', 'class="live__pager"'].map((part) => stage.indexOf(part));
    assert.ok(at.every((place, index) => place > (at[index - 1] ?? 0)), 'figures, card, footer, controls, in that order');
  });

  it('the footer is the design\'s: the place and that no name is shown, then when the results were read', async () => {
    const stage = await read('admin/LiveStage.svelte');
    assert.match(stage, /Question \{at \+ 1\} of \{count\} · <span data-testid="wall-no-names">Names are never shown on the room display\.<\/span>/);
    assert.match(stage, /Updated \{updated\}/);
  });

  it('the figures are never hidden on a tablet: only a phone is too narrow for them', async () => {
    const figures = await read('admin/LiveFigures.svelte');
    assert.match(figures, /@media \(max-width: 639px\) \{\s*\.live__figures \{ display: none; \}/);
    assert.doesNotMatch(figures, /max-width: 1099px/);
  });
});

describe('the question card grows with its content (Prompt 79, fix 2)', () => {
  it('the card has no fixed height and clips nothing on the page', async () => {
    const card = await read('admin/charts/ResultCard.svelte');
    const fit = ruleOf(card, '.result-card--fit');
    assert.doesNotMatch(fit, /height: 100%/, 'no fixed height');
    assert.doesNotMatch(fit, /overflow: hidden/, 'nothing clipped');
    assert.match(card, /:global\(\.live--present\) \.result-card--fit \{\s*flex: 1 1 0;/, 'only full screen gives the card the stage\'s room');
    assert.doesNotMatch(card, /(^|\n)\s*\.result-card--fit\[data-kind='text'\] \.result-card__body \{/, 'the written answers\' basis of 0 is full screen only');
    assert.match(card, /:global\(\.live--present\) \.result-card--fit\[data-kind='text'\]:not\(\.result-card--spill\) \.result-card__body \{/, 'and never once the screen scrolls as one page: the card then grows with its answers');
  });

  it('the full-screen wall keeps the cover, the chart and the question text sized to the room', async () => {
    const display = await read('admin/LiveDisplay.svelte');
    assert.match(ruleOf(display, '.live--present'), /position: fixed;/);
    assert.match(ruleOf(display, '.live--present .live__wall'), /flex: 1 1 0;/);
  });
});

describe('the wall is one full-bleed surface in the client\'s brand (Prompt 79, fix 3)', () => {
  it('the wall is the content width, at least the window\'s height, in the wall\'s ground', async () => {
    const display = await read('admin/LiveDisplay.svelte');
    const wall = ruleOf(display, '.live__wall');
    assert.match(wall, /min-height: 100vh;/);
    assert.match(wall, /background: var\(--wall-ground\);/);
    assert.match(wall, /color: var\(--wall-ink\);/);
    assert.match(display, /<div class="live__wall" data-testid="live-wall">/);
  });

  it('the heading sits on the wall, with no box of its own, and the toolbar stays outside the wall', async () => {
    const display = await read('admin/LiveDisplay.svelte');
    assert.match(ruleOf(display, '.live__wall > .live__head'), /background: none;/);
    const toolbar = display.indexOf('class="live__toolbar"');
    const wallAt = display.indexOf('class="live__wall"');
    assert.ok(toolbar > 0 && wallAt > toolbar, 'the toolbar is drawn above the wall');
  });

  it('the page measures the window for its type always (the room\'s size, not 1 on the page)', async () => {
    const state = await read('lib/admin/live-state.svelte.ts');
    assert.match(state, /const scale = \$derived\(presenting \? scaleOf\(presentScale, fitFactor\) : presentScale\);/);
    assert.doesNotMatch(state, /\$effect\(\(\) => \{\s*if \(!presenting\) return;\s*\/\/ Larger type/);
  });
});

describe('the wall\'s type for a room (Prompt 79, fix 4)', () => {
  it('the stat numbers are at least 48 px (3rem) and the labels at least 16 px (1rem)', async () => {
    const figures = await read('admin/LiveFigures.svelte');
    assert.match(ruleOf(figures, '.live__figure strong'), /font-size: max\(3rem, calc\(1\.6rem \* var\(--chart-scale, 1\)\)\);/);
    assert.match(ruleOf(figures, '.live__figures'), /font-size: max\(1rem, calc\(1rem \* var\(--chart-scale, 1\)\)\);/);
  });

  it('the question text is 1.2 rem at the wall\'s scale: 32 px or more at 1920 wide, and still after one step of the fit', async () => {
    const card = await read('admin/charts/ResultCard.svelte');
    assert.match(ruleOf(card, '.result-card--fit .result-card__prompt'), /font-size: calc\(1\.2rem \* var\(--chart-scale, 1\)\);/);
    const { presentScaleFor } = await import('../migration/src/lib/admin/live-view.js');
    const { nextFit, scaleOf } = await import('../migration/src/lib/results/present-fit.js');
    const wide = presentScaleFor(1920);
    assert.ok(wide * 1.2 * 16 >= 32);
    assert.ok(scaleOf(wide, nextFit(wide, 1)) * 1.2 * 16 >= 32);
  });
});
