// Prompt 56, Phase 6: Setup in the admin's design language. Setup has no frames in the Dec 11 design; it is "extended from design": it loads the
// admin's look (styles/admin/look.css) after the admin's sheets, writes no colour of its own and reads no legacy colour variable, sizes no
// control at the old 44 px, and asks its questions on the page's own dialog (admin/ui/ConfirmDialog.svelte, through lib/setup/ask.svelte.ts),
// never the browser's. The built page is looked at in scripts/migration-tests/setup-look.spec.ts.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(ROOT, file), 'utf8');
const bare = (text) => text.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

async function setupFiles() {
  const names = (await readdir(path.join(ROOT, 'migration/src/setup'))).filter((name) => name.endsWith('.svelte')).sort();
  return ['migration/src/setup.css', 'migration/src/SetupApp.svelte', ...names.map((name) => `migration/src/setup/${name}`)];
}

describe('Setup in the admin\'s design language (Prompt 56, Phase 6)', () => {
  it('Setup loads the admin\'s look after the admin\'s sheets, and its own sheet last', async () => {
    const main = await read('migration/src/setup-main.ts');
    const at = (name) => main.indexOf(`'${name}'`);
    assert.ok(at('./styles/admin/index.css') > 0 && at('./styles/admin/look.css') > at('./styles/admin/index.css'), 'the look after the sheets');
    assert.ok(at('./setup.css') > at('./styles/admin/look.css'), "Setup's own sheet after the look");
  });

  it('no Setup file writes a colour or reads a legacy colour variable: tokens of styles/admin/tokens.css only', async () => {
    const found = [];
    for (const file of await setupFiles()) {
      const text = bare(await read(file));
      const styles = file.endsWith('.css') ? text : (text.split('<style>')[1] ?? '').split('</style>')[0];
      for (const match of styles.matchAll(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*(?:white|black)\b|var\(--(?!adm-|target-min|font-|fw-|focus|safe-|setup-|viz-)[a-z0-9-]+/gi)) found.push(`${file}: ${match[0]}`);
    }
    assert.deepEqual(found, []);
  });

  it('no Setup control is sized at the old 44 px: the admin\'s sizes are the look\'s', async () => {
    const found = [];
    for (const file of await setupFiles()) {
      const text = bare(await read(file));
      for (const match of text.matchAll(/min-height:\s*(?:44px|var\(--target-min[^)]*\))/g)) found.push(`${file}: ${match[0]}`);
    }
    assert.deepEqual(found, []);
  });

  it('Setup never asks with the browser\'s own question', async () => {
    const found = [];
    for (const file of await setupFiles()) if (/\b(?:window\.)?confirm\(/.test(bare(await read(file)))) found.push(file);
    assert.deepEqual(found, []);
    assert.match(await read('migration/src/SetupApp.svelte'), /<SetupAsk\b/, 'the one dialog is in the page');
  });
});
