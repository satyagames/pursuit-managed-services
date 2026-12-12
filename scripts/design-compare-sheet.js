// Prompt 52, Phase 8: sets each pair design-compare.spec.ts saved (test-results/design-compare/pNN-design.png, the designer's PDF page, and
// pNN-page.png, the built admin page) side by side, design left and build right, each at half its 1,360 px, into one JPEG per page in
// docs/design/REFACTOR-52-compare/ (pNN.jpg). The pictures are drawn in Playwright's Chromium, a dev dependency, so no image library is needed.
//
//   node scripts/design-compare-sheet.js [--from test-results/design-compare] [--to docs/design/REFACTOR-52-compare] [--label "Build (...)"]
// (Prompt 56, Phase 7: the same sheet for the Dec 11 set, --from test-results/design-compare-56 --to docs/design/REFACTOR-56-compare.)

import { chromium } from '@playwright/test';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const argument = (name, fallback) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : fallback; };
const from = argument('--from', 'test-results/design-compare');
const to = argument('--to', 'docs/design/REFACTOR-52-compare');
const label = argument('--label', 'Build (Prompt 52, Phase 8)');
const HALF = 680;

const names = (await readdir(from)).filter((name) => /^p\d{2}-page\.png$/.test(name)).map((name) => name.slice(0, 3)).sort();
if (names.length === 0) throw new Error(`No pNN-page.png in ${from}: run design-compare.spec.ts first.`);
await mkdir(to, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: HALF * 2 + 24, height: 400 } });
const uri = async (file) => `data:image/png;base64,${(await readFile(file)).toString('base64')}`;
for (const name of names) {
  const design = await uri(path.join(from, `${name}-design.png`)).catch(() => '');
  const built = await uri(path.join(from, `${name}-page.png`));
  const cell = (label, src) => `<figure><figcaption>${label}</figcaption>${src ? `<img src="${src}">` : '<p>(no design page)</p>'}</figure>`;
  await page.setContent(`<!DOCTYPE html><html><head><style>
    body { margin: 0; padding: 8px; display: flex; gap: 8px; align-items: flex-start; background: #d9dedb; font: 600 13px system-ui, sans-serif; }
    figure { margin: 0; width: ${HALF}px; } figcaption { padding: 4px 0 6px; color: #12251e; } img { display: block; width: ${HALF}px; background: #fff; }
  </style></head><body>${cell(`Design, PDF page ${Number(name.slice(1))}`, design)}${cell(label, built)}</body></html>`);
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  await page.screenshot({ path: path.join(to, `${name}.jpg`), type: 'jpeg', quality: 70, fullPage: true });
  console.log(path.join(to, `${name}.jpg`));
}
await browser.close();
