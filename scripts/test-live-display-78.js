// Prompt 78: the Live display opens in a new tab as the wall, its step cards become two popups, and the wall carries no name. Run:
// node --test scripts/test-live-display-78.js (also part of npm test). The browser side is scripts/migration-tests/live-display.spec.ts (the owner runs it).

import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { wallLink, wallHash } from '../migration/src/lib/admin/live-wall.js';
import { toolbarShown } from '../migration/src/lib/admin/live-view.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'migration', 'src');
const read = (file) => readFile(path.join(SRC, file), 'utf8');

describe('Results → Live display opens the wall in a new tab (Phase 1)', () => {
  it('the link is the wall\'s address for the session, built by the router\'s helper', () => {
    assert.equal(wallLink('https://contoso.example/PMS/admin.html?x=1#results', 'vine-2026-10-15'), 'https://contoso.example/PMS/admin.html#live-display/vine-2026-10-15/wall');
    assert.equal(wallHash('vine-2026-10-15'), '#live-display/vine-2026-10-15/wall');
    assert.equal(new URL(wallLink('https://contoso.example/PMS/admin.html', 'a b')).hash, '#live-display/a%20b/wall');
  });

  it('Results → Sessions draws it as a real link that opens a new tab, with the new-tab words hidden and the same visible label', async () => {
    const results = await read('admin/AdminResults.svelte');
    const link = /<a\b[^>]*class="btn btn--small session__live"[^>]*>/.exec(results)?.[0] ?? '';
    assert.ok(link, 'a link with the session__live class');
    assert.match(link, /href=\{wallLink\(/);
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener"/);
    assert.match(results, /class="sr-only">\s*\(opens in a new tab\)/, 'the new tab is said to a screen reader');
    assert.match(results, />Live display</, 'the visible label is kept');
    assert.doesNotMatch(results, /session__live[^>]*onclick=/, 'it is no longer a button that changes the tab');
  });

  it('the link stays behind the same access check (results.live)', async () => {
    const results = await read('admin/AdminResults.svelte');
    assert.match(results, /\{#if t\.may\('results\.live', session\)\}<a\b/);
  });
});

describe('the wall is the Live display page, and carries no name (Phase 2, rule 7)', () => {
  it('the Live display page has no Names switch, and its names are never asked of the chart model', async () => {
    const state = await read('lib/admin/live-state.svelte.ts');
    const notices = await read('admin/LiveNotices.svelte');
    assert.doesNotMatch(state, /namesShown/, 'the state has no names switch');
    assert.doesNotMatch(notices, /namesShown|role="switch"/, 'the notices have no names switch');
    assert.match(state, /const wall = true;/, 'the page is the wall');
  });

  it('the wall\'s names are never in its markup: the names panel of the admin view is gone', async () => {
    const page = await read('admin/LiveDisplay.svelte');
    assert.doesNotMatch(page, /Names shown|namesShown/);
    assert.doesNotMatch(page, /data-testid="names"/);
  });
});

describe('the step cards are two popups (Phase 3)', () => {
  it('the page keeps a toolbar with two buttons, and the toolbar is not drawn in full screen', async () => {
    const page = await read('admin/LiveDisplay.svelte');
    assert.match(page, /toolbarShown\(t\.presenting\)[^}]*\}\s*\n?\s*<div class="live__toolbar"/, 'the toolbar is drawn only when toolbarShown says so (not in full screen)');
    assert.match(page, /Display options/);
    assert.match(page, /Download/);
    assert.equal(toolbarShown(false), true);
    assert.equal(toolbarShown(true), false, 'full screen hides the toolbar');
  });

  it('LiveSteps is gone: its checks, wall and share controls are in the Display options popup', async () => {
    const files = await readdir(path.join(SRC, 'admin'));
    assert.ok(!files.includes('LiveSteps.svelte'), 'LiveSteps.svelte was removed');
    const options = await read('admin/LiveDisplayOptions.svelte');
    assert.match(options, /Check the room is ready/);
    assert.match(options, /Show the wall/);
    assert.match(options, /Show the wall full screen/);
    assert.match(options, /Open the wall on a second screen/);
    assert.match(options, /Copy the wall link/);
    assert.match(options, /target="_blank" rel="noopener"/);
  });
});

describe('one Download dialog, opened from both places (Phase 3)', () => {
  it('the Live display and Results use ReportExports, the one component of the session files', async () => {
    const page = await read('admin/LiveDisplay.svelte');
    const results = await read('admin/AdminResults.svelte');
    assert.match(page, /import ReportExports from '\.\/ReportExports\.svelte'/);
    assert.match(results, /import ReportExports from '\.\/ReportExports\.svelte'/);
  });

  it('Download is behind the same permission Results asks (results.export), and Send by email stays with the dialog', async () => {
    const page = await read('admin/LiveDisplay.svelte');
    assert.match(page, /can\(props\.access, 'results\.export'/);
    assert.match(page, /\{#if mayExport\}<ReportExports/);
  });

  it('no other copy of the Live display\'s file buttons remains in the admin page', async () => {
    const files = (await readdir(path.join(SRC, 'admin'))).filter((name) => name.endsWith('.svelte'));
    const sources = await Promise.all(files.map(async (name) => [name, await read(`admin/${name}`)]));
    for (const [name, source] of sources) {
      if (name === 'ReportExports.svelte') continue;
      assert.doesNotMatch(source, /Download PDF pack|Download PowerPoint pack|Download CSV/, `${name} draws no file button of its own`);
      assert.doesNotMatch(source, /Download session results/, `${name} draws no dialog of its own`);
    }
  });
});
