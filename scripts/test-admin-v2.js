// Prompt 52, Phase 1: the Figma admin v2 set's foundation (docs/REFACTOR-52.md, sections 3 to 5). Held here:
//   1. The admin tokens live in styles/admin/tokens.css, loaded by the admin page and Setup, with the colours measured from the design.
//   2. Inter is the admin's and Setup's face (D2 resolved): four subset WOFF2 faces with the OFL beside them, no external address,
//      and never on the participant page, which keeps Open Sans.
//   3. The type scale and the sizes of the design (D7: the admin follows the design's sizes; the participant page keeps 16 px and 44 px).
// Run: node --test scripts/test-admin-v2.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolver } from './admin-token-values.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(ROOT, file), 'utf8');
export const TOKENS_V2 = 'migration/src/styles/admin/tokens.css';

/** The colours of the design, by the admin's names (REFACTOR-52.md section 3: measured at 2:1 from the PDF's pixels). */
export const PALETTE_V2 = {
  'adm-bar': '#12251e', 'adm-bar-pill': '#2b4739', 'adm-bar-text': '#ffffff', 'adm-bar-text-active': '#e4fbcf', 'adm-bar-text-2': '#cddbd3',
  'adm-bg': '#f4f6f4', 'adm-surface': '#ffffff', 'adm-surface-2': '#f4f6f4', 'adm-ink': '#192521', 'adm-neutral-strong': '#52635c',
  'adm-line': '#dee6e0', 'adm-primary': '#12613f', 'adm-primary-wash': '#e4f2e9', 'adm-avatar': '#365744', 'adm-disabled-bg': '#e7eeea',
  'adm-disabled-text': '#52635c', 'adm-warn-wash': '#fff5dc', 'adm-warn-ink': '#754b12', 'adm-warn-row': '#fffcf5', 'adm-warn-chip': '#fff0c9',
  'adm-danger-wash': '#fbeaec', 'adm-danger': '#a32930', 'adm-chip-idle': '#eef1ef',
  'adm-role-1-bg': '#e6eff6', 'adm-role-1-ink': '#235b74', 'adm-role-2-bg': '#eeeaf8', 'adm-role-2-ink': '#52417d',
  'adm-blue': '#045bcc', 'adm-blue-wash': '#e4eefa',
};

describe('the v2 tokens (Prompt 52)', () => {
  it('live in styles/admin/tokens.css, loaded by the admin page and Setup and never by the participant page', async () => {
    await access(path.join(ROOT, TOKENS_V2));
    await assert.rejects(access(path.join(ROOT, 'migration/src/styles/admin-tokens.css')), 'the old file is moved, not copied');
    for (const file of ['admin-main.ts', 'setup-main.ts']) assert.match(await read(`migration/src/${file}`), /import '\.\/styles\/admin\/tokens\.css';/, file);
    assert.doesNotMatch(await read('migration/src/main.ts'), /admin\/tokens\.css|fonts-admin\.css/, 'the participant page');
  });

  it('carry every colour of the design with its measured value', async () => {
    const value = resolver(await read(TOKENS_V2));
    for (const [name, hex] of Object.entries(PALETTE_V2)) assert.equal(value(name), hex, `--${name}`);
    const css = await read(TOKENS_V2);
    assert.match(css, /--adm-scrim: rgb\(18 37 30 \/ 0\.38\);/, 'the drawer scrim: the bar at 38%');
    assert.match(css, /--adm-scrim-dialog: rgb\(18 37 30 \/ 0\.52\);/, 'the dialog scrim: the bar at 52%');
  });

  it('the Prompt 45 palette is gone', async () => {
    const css = (await read(TOKENS_V2)).toLowerCase();
    for (const old of ['#00593e', '#f4f4f2', '#1a1a1a', '#5c5c5c', '#d9d9d6', '#2e5e00', '#a4262c', '#fff4d6', '#6b4a00']) assert.ok(!css.includes(old), old);
  });
});

describe('Inter on the admin page and Setup (D2 resolved)', () => {
  it('ships as four subset WOFF2 faces with the OFL beside them', async () => {
    const dir = path.join(ROOT, 'migration/src/assets/fonts');
    for (const weight of [400, 500, 600, 700]) {
      const bytes = await readFile(path.join(dir, `inter-${weight}.woff2`));
      assert.equal(bytes.toString('latin1', 0, 4), 'wOF2', `inter-${weight} is WOFF2`);
      assert.ok(bytes.length < 20_000, `inter-${weight} is a Latin subset (${bytes.length} B)`);
    }
    assert.match(await readFile(path.join(dir, 'LICENSE-Inter-OFL-1.1.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
  });

  it('fonts-admin.css declares the four faces from the bundle and no external address', async () => {
    const css = await read('migration/src/styles/fonts-admin.css');
    for (const weight of [400, 500, 600, 700]) {
      assert.match(css, new RegExp(`font-family: 'Inter';[^}]*font-weight: ${weight};[^}]*url\\('\\.\\./assets/fonts/inter-${weight}\\.woff2'\\)`), `Inter ${weight}`);
    }
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /https?:/, 'nothing from the network');
  });

  it('is the admin face, with Open Sans and the system faces behind it', async () => {
    assert.match(await read(TOKENS_V2), /--font-admin: 'Inter', var\(--font-sans\);/);
  });

  it('is listed in the third-party notices with its licence', async () => {
    const { RUNTIME_DEPENDENCIES } = await import('./build-third-party-notices.js');
    const inter = RUNTIME_DEPENDENCIES.find((entry) => entry.name === 'Inter');
    assert.ok(inter?.font, 'Inter is a font entry');
    assert.deepEqual(inter.files, ['migration/src/assets/fonts/LICENSE-Inter-OFL-1.1.txt']);
  });
});

describe('the design\'s type and sizes (D7)', () => {
  it('the type scale is the design\'s (Inter: cap height / 0.727)', async () => {
    const css = await read(TOKENS_V2);
    const sizes = {
      'adm-fs-display': '2.5rem', 'adm-fs-heading': '2rem', 'adm-fs-title': '1.5rem', 'adm-fs-h2': '1.25rem', 'adm-fs-h3': '1rem',
      'adm-fs-row': '0.9375rem', 'adm-fs-body': '0.875rem', 'adm-fs-small': '0.8125rem', 'adm-fs-label': '0.75rem', 'adm-fs-head': '0.6875rem',
      'adm-fs-figure': '1.5rem',
    };
    for (const [name, size] of Object.entries(sizes)) assert.match(css, new RegExp(`--${name}: ${size.replace('.', '\\.')};`), `--${name}`);
  });

  it('the controls and surfaces are the design\'s', async () => {
    const css = await read(TOKENS_V2);
    for (const [name, size] of Object.entries({ 'adm-bar-h': '64px', 'adm-control-h': '36px', 'adm-input-h': '44px', 'adm-segment-h': '34px',
      'adm-drawer-w': '490px', 'adm-dialog-w': '520px', 'adm-sidebar-w': '240px', 'adm-chip-h': '24px' })) {
      assert.match(css, new RegExp(`--${name}: ${size};`), `--${name}`);
    }
  });
});
