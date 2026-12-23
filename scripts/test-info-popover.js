// Prompt 63, A6 (design page 62, the owner's request of 15 Dec 2026: one popover style everywhere): every info popover and hover or focus bubble
// of the admin page is drawn by one shell, migration/src/admin/ui/InfoPopover.svelte: a small white card with a title, its lines (the first in the
// ink, the rest quieter) and, where a number in context helps, a green-washed row with a small-caps EXAMPLE and the value in bold green. Each
// popover supplies only its words; its own placement and keys stay its own (lib/results/tip-place.js; hover, focus, Escape, press to pin).
// Held here, from the sources: the shell's structure and that it names tokens only; the EXAMPLE value's contrast on its wash (4.5:1); the
// words of lib/results/metric-words.js mapped onto the rows for every figure; and that every popover of the inventory uses the shell and keeps
// no look of its own. The browser side (a dashboard figure and a chart bar show the same card; the keys) is info-popover.spec.ts.
// Run: node --test scripts/test-info-popover.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio } from '../migration/src/lib/brand/theme.js';
import { METRICS, metricWords, popoverRows } from '../migration/src/lib/results/metric-words.js';
import { resolver } from './admin-token-values.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'migration/src/';
const read = (file) => readFile(path.join(ROOT, file), 'utf8');
const SHELL = `${SRC}admin/ui/InfoPopover.svelte`;
const styleOf = (source) => /<style>([\s\S]*?)<\/style>/.exec(source)?.[1] ?? '';

/** Every popover and hover or focus bubble of the admin page (the Phase 0 inventory): each draws its card with the shell. */
const USERS = [
  [`${SRC}admin/MetricInfo.svelte`, 'the i beside every Leadership dashboard figure (and the Art of the Possible matrix)'],
  [`${SRC}admin/charts/ChartTip.svelte`, 'the tooltip of every Results chart mark: bars, the scale, the split bar, the ranking'],
  [`${SRC}admin/LiveDisplayOptions.svelte`, "the Live display's Refresh: what it does"],
  [`${SRC}admin/TodayReadiness.svelte`, "Today's passed checks: each check's detail"],
  [`${SRC}admin/BrandColours.svelte`, "Brand customization's preset swatches: each colour's name and hex"],
  [`${SRC}admin/IconButton.svelte`, 'the shared icon-only button\'s tip (no screen draws one today)'],
];

describe('the shell (design page 62)', () => {
  it('a title, its lines, an optional EXAMPLE row with a small-caps label and the value', async () => {
    const shell = await read(SHELL);
    assert.match(shell, /class="info-pop__title"/);
    assert.match(shell, /class="info-pop__line"/);
    assert.match(shell, /class="info-pop__example"/);
    assert.match(shell, /class="info-pop__example-label"/);
    assert.match(shell, /class="info-pop__example-value"/);
    assert.match(shell, /exampleLabel = 'Example'/, 'the label is the word Example, drawn in small capitals');
    const css = styleOf(shell);
    assert.match(css, /\.info-pop__example-label\s*\{[^}]*text-transform: uppercase/);
    assert.match(css, /\.info-pop__example-value\s*\{[^}]*font-weight: var\(--fw-bold\)/);
  });

  it('names tokens only: no colour, shadow or radius of its own', async () => {
    const css = styleOf(await read(SHELL));
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, 'no colour of its own');
    for (const [property, token] of [['background', '--adm-surface'], ['border', '--adm-line'], ['border-radius', '--adm-radius'], ['box-shadow', '--adm-shadow-pop']]) {
      assert.match(css, new RegExp(`\\.info-pop\\s*\\{[^}]*${property}: [^;]*var\\(${token}\\)`), `${property} is ${token}`);
    }
    assert.match(css, /\.info-pop__example\s*\{[^}]*background: var\(--adm-primary-wash\)/);
    assert.match(css, /\.info-pop__example-value\s*\{[^}]*color: var\(--adm-primary\)/);
  });

  it('the EXAMPLE value is words: the green on its wash is 4.5:1 or better, and so are the label and the quiet lines', async () => {
    const value = resolver(await read(`${SRC}styles/admin/tokens.css`));
    const pairs = [['adm-primary', 'adm-primary-wash', 'the EXAMPLE value and label'], ['adm-ink', 'adm-surface', 'the title and first line'], ['adm-neutral-strong', 'adm-surface', 'the quieter lines']];
    for (const [ink, ground, where] of pairs) {
      const ratio = contrastRatio(value(ink), value(ground));
      console.log(`  ${where}: --${ink} on --${ground} ${ratio.toFixed(2)}:1`);
      assert.ok(ratio >= 4.5, `${where}: ${ratio.toFixed(2)}:1`);
    }
  });
});

describe('the dashboard figures\' words on the card', () => {
  it('title the figure, the first line what it is, the second what it shows, the example its value', () => {
    assert.deepEqual(popoverRows(metricWords('guests')), {
      title: 'Guests',
      lines: ['Everyone who opened a session, added up across all sessions.', 'Shows how many people took part.'],
      example: '212 guests',
    });
  });

  it('every figure has its rows, none empty, and an example with no full stop at its end', () => {
    for (const id of Object.keys(METRICS)) {
      const rows = popoverRows(metricWords(id));
      assert.ok(rows.title && rows.lines.length === 2 && rows.lines.every(Boolean) && rows.example, id);
      assert.ok(!rows.example.endsWith('.'), `${id}: ${rows.example}`);
    }
  });
});

describe('every popover of the inventory uses the shell', () => {
  for (const [file, what] of USERS) {
    it(`${path.basename(file)}: ${what}`, async () => {
      const source = await read(file);
      assert.match(source, /import InfoPopover from '\.\.?\/(?:\.\.\/)?(?:admin\/)?ui\/InfoPopover\.svelte'/, 'imports the shell');
      assert.match(source, /<InfoPopover\b/, 'draws it');
      assert.doesNotMatch(source, /role="tooltip"/, 'no tooltip of its own: the shell is the tooltip');
      assert.doesNotMatch(source, / title=\{row\.detail\}|title="Read the questions|title="\{preset\.name\}/, 'no browser title tip for words the shell shows');
    });
  }

  it('no other element of the admin page is a tooltip', async () => {
    const { readdir } = await import('node:fs/promises');
    const walk = async (dir) => (await Promise.all((await readdir(path.join(ROOT, dir), { withFileTypes: true }))
      .map((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`])))).flat();
    const files = (await walk(`${SRC}admin`)).filter((file) => file.endsWith('.svelte'));
    const own = [];
    for (const file of files) if (/role="tooltip"/.test(await read(file)) && !file.endsWith('ui/InfoPopover.svelte')) own.push(file);
    assert.deepEqual(own, []);
  });
});
