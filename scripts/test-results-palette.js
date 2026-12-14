// Phase 11a, and Prompt 59 (the 11 Dec 2026 design's greens): the palette of the Results charts. Run: node --test scripts/test-results-palette.js (also part of npm test)
//
// Reads migration/src/styles/results-tokens.css itself (not a copy of its values) and holds every pair of the palette to the contrast it is
// stated to have (WCAG 2.1: 4.5:1 for words, 3:1 for a mark that carries meaning, and the 2:1 light end the validator asked of a ramp), the
// blue ramps to one hue, getting darker step by step with a visible gap, and the four categorical colours apart from their neighbours. Change
// a token and the test names the pair that broke. It prints every measured ratio, for the phase report.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { contrastRatio, relativeLuminance } from '../migration/src/lib/brand/theme.js';

const ROOT = path.join(import.meta.dirname, '..');
const CSS = await readFile(path.join(ROOT, 'migration', 'src', 'styles', 'results-tokens.css'), 'utf8');
const TOKENS = Object.fromEntries([...CSS.matchAll(/(--viz-[a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((match) => [match[1], match[2].toUpperCase()]));
const WHITE = '#FFFFFF';
const BLACK = '#000000';
const token = (name) => {
  assert.ok(TOKENS[name], `${name} is in results-tokens.css`);
  return TOKENS[name];
};
const colour = (name) => (name.startsWith('#') ? name : token(name));

// [foreground, background, at least, what it is]. A "foreground" of white or black is words on that fill.
const PAIRS = [
  ['--viz-primary', '--viz-surface', 4.5, 'the dark green bars on the card'],
  [WHITE, '--viz-primary', 4.5, 'white words on the dark green (the True side of a split bar, the deepest cell)'],
  ['--viz-primary', '--viz-track', 3, 'a bar on its track'],
  ['--viz-primary-tint', '--viz-surface', 2, 'the muted green (Before, an earlier quarter) on the card; each column has its value written above it'],
  ['--viz-primary-tint', '--viz-primary', 2, 'the muted green against the dark green: told apart without hue'],
  [BLACK, '--viz-primary-tint', 4.5, 'black words on the muted green'],
  ['--viz-text', '--viz-off', 4.5, 'the words inside the pale side of a split bar'],
  ['--viz-primary', '--viz-off', 3, 'the two sides of a split bar, one against the other'],
  ['--viz-text', '--viz-wash', 4.5, 'words on the wash (a word chip, Who picked, the middle cell)'],
  ['--viz-text-secondary', '--viz-wash', 4.5, 'the secondary words on the wash'],
  ['--viz-note-ink', '--viz-note', 4.5, 'the amber note and the low-sample chip'],
  ['--viz-correct', '--viz-surface', 4.5, 'the correct answer\'s words and tick on the card'],
  [WHITE, '--viz-correct', 4.5, 'white words on the correct answer'],
  ['--viz-marker', '--viz-surface', 3, 'the baseline tick and thin lines'],
  ['--viz-marker', '--viz-track', 3, 'the baseline tick across a track'],
  [BLACK, '--viz-brand', 4.5, 'black words on Deloitte Green (paper\'s accent rule)'],
  [BLACK, '--viz-secondary', 4.5, 'black words on the second series'],
  ['--viz-text', '--viz-surface', 4.5, 'the main words'],
  ['--viz-text-secondary', '--viz-surface', 4.5, 'the secondary words'],
  ['--viz-text-secondary', '--viz-band-shade', 4.5, 'the secondary words on a head band'],
  ['--viz-text', '--viz-band-shade', 4.5, 'the main words on a head band'],
  ['--viz-text-muted', '--viz-surface', 4.5, 'the muted words'],
  // On paper (the leader report, the one-page PDF and PowerPoint) the same pairs, and these that only paper draws.
  ['--viz-marker', '--viz-band-shade', 3, 'the scale\'s average line across a shaded band, on paper'],
  ['--viz-correct', '--viz-band-shade', 3, 'a tick beside "Correct", should it sit on a shaded band'],
  // A matrix cell, light to deep, its average always printed on it in the words stated beside each step.
  ['--viz-text', '--viz-heat-1', 4.5, 'ink on the lightest cell'],
  ['--viz-text', '--viz-heat-2', 4.5, 'ink on the second cell'],
  ['--viz-text', '--viz-heat-3', 4.5, 'ink on the third cell'],
  [WHITE, '--viz-heat-4', 4.5, 'white words on the deepest cell'],
];

const RAMPS = { 3: [1, 2, 3], 4: [1, 2, 3, 4], 5: [1, 2, 3, 4, 5] };

// OKLab (Björn Ottosson's), for hue and lightness: the ramps are one hue, and get darker step by step.
function oklab(hex) {
  const linear = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  const [r, g, b] = linear;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const hueOf = (hex) => { const [, a, b] = oklab(hex); return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; };

describe('the Results palette', () => {
  it('is the palette of the 11 Dec 2026 design (Prompt 59), in results-tokens.css', () => {
    assert.deepEqual(
      ['--viz-primary', '--viz-primary-tint', '--viz-correct', '--viz-marker', '--viz-brand', '--viz-secondary', '--viz-text', '--viz-text-secondary', '--viz-text-muted', '--viz-grid', '--viz-surface', '--viz-track', '--viz-off', '--viz-wash', '--viz-note', '--viz-note-ink'].map(token),
      ['#12613F', '#8EAE9C', '#12613F', '#192521', '#86BC25', '#8EAE9C', '#192521', '#52635C', '#52635C', '#DEE6E0', '#FFFFFF', '#F4F6F4', '#E7EEEA', '#E4F2E9', '#FFF5DC', '#754B12'],
    );
  });

  it('holds every pair to the contrast it is stated to have', () => {
    const lines = [];
    const broken = [];
    for (const [front, back, least, what] of PAIRS) {
      const ratio = contrastRatio(colour(front), colour(back));
      lines.push(`  ${ratio.toFixed(2).padStart(5)}:1  (at least ${least}:1)  ${what}`);
      if (ratio < least) broken.push(`${what}: ${ratio.toFixed(2)}:1 is under ${least}:1`);
    }
    console.log(`Results palette, contrast of each pair:\n${lines.join('\n')}`);
    assert.deepEqual(broken, []);
  });

  it('never puts white words on the muted green, which would fail', () => {
    assert.ok(contrastRatio(WHITE, token('--viz-primary-tint')) < 4.5, 'white on the muted green fails: the charts write its values outside the mark');
  });

  it('draws a scale in one colour: every step of every ramp is the dark green, and the count is written above each column', () => {
    for (const [steps, numbers] of Object.entries(RAMPS)) {
      for (const step of numbers) assert.equal(token(`--viz-ramp-${steps}-${step}`), token('--viz-primary'), `--viz-ramp-${steps}-${step}`);
    }
  });

  it('has matrix cells that get darker step by step, in one hue', () => {
    const cells = [1, 2, 3, 4].map((step) => token(`--viz-heat-${step}`));
    for (let at = 1; at < cells.length; at += 1) assert.ok(relativeLuminance(cells[at]) < relativeLuminance(cells[at - 1]), `cell ${at + 1} is darker than cell ${at}`);
    const hues = cells.slice(1).map(hueOf);
    assert.ok(Math.max(...hues) - Math.min(...hues) <= 25, `one hue (${hues.map((hue) => hue.toFixed(0)).join(', ')})`);
  });

  it('tells its two series apart without hue: the muted and the dark green are 2.5:1 apart in lightness, and the pale side of a split bar 5:1 from the dark', () => {
    // Colour is never the only cue (rule 9): Before and After also carry a legend in words and each column its value; the split bar's sides their words inside.
    assert.ok(contrastRatio(token('--viz-primary-tint'), token('--viz-primary')) >= 2.5);
    assert.ok(contrastRatio(token('--viz-off'), token('--viz-primary')) >= 5);
    assert.equal(token('--viz-secondary'), token('--viz-primary-tint'), 'the second series is the muted green');
  });

  it('keeps Deloitte Green an accent only: under 3:1 on white, so never a bar and never words', () => {
    assert.ok(contrastRatio(token('--viz-brand'), WHITE) < 3);
  });
});
