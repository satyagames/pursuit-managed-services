// The starter looks' contact sheets (Prompt 57): every look's drawn background, painted in a real browser by the app's own code, shown as it
// is and as a guest sees it (covered by the page's dark layer, with sample words over it). For looking at, not for a test: the owner judges
// from these whether a scene reads as its sector and how strong the drawings should be. Run: npm run look:templates
//   (writes docs/design/REFACTOR-57-looks/: one sheet for each industry, and one of the 25 sector looks alone).
// Prompt 62: `npm run look:templates -- --contact <file.png>` writes one contact sheet of all 43 instead, one row for each industry: each look's
//   picture as a card shows it (16:9) over the guest's view under the page's dark layer (docs/design/REFACTOR-62/before-43.png and after-43.png).
// The guest's view here is a mock of the page, drawn by this script: the same picture, cut the way the page cuts it (it covers the screen from
// its middle), under the page's own dark layer (lib/brand/scrim.js). The words are samples in the computer's own font.

import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { artLookOf, draftFromTemplate } from '../migration/src/lib/brand/brand-studio.js';
import { STARTERS, starterTemplate } from '../migration/src/lib/brand/template-starters.js';
import { SCRIM_ALPHA, SCRIM_COLOUR } from '../migration/src/lib/brand/scrim.js';
import { INDUSTRIES } from '../migration/src/lib/schema/industries.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'design', 'REFACTOR-57-looks');
const BRAND = path.join(ROOT, 'migration', 'src', 'lib', 'brand');

/** The painter's source as the browser can load it with nothing else: its two files, the second inside the first. */
export async function painterSource() {
  const scenes = await readFile(path.join(BRAND, 'template-scenes.js'), 'utf8');
  const starters = await readFile(path.join(BRAND, 'template-starters.js'), 'utf8');
  return starters
    .replace(/^import \{ INDUSTRIES \}.*$/m, `const INDUSTRIES = ${JSON.stringify(INDUSTRIES)};`)
    .replace(/^import \{ compositionOf \}.*$/m, `import { compositionOf } from ${JSON.stringify(`data:text/javascript;charset=utf-8,${encodeURIComponent(scenes)}`)};`);
}

const looks = STARTERS.map((starter, at) => ({ name: starter.name, industry: starter.industry, plate: starter.plate, sector: at >= 18, ...artLookOf(draftFromTemplate(starterTemplate(starter, 1))) }));
const scrim = `rgba(${[1, 3, 5].map((at) => parseInt(SCRIM_COLOUR.slice(at, at + 2), 16)).join(',')},${SCRIM_ALPHA})`;

const page = (title, note, cells, columns) => `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 28px; width: max-content; background: #F4F4F2; color: #1B1B1B; font: 14px/1.4 system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 22px; } p { margin: 0 0 20px; color: #555; }
  .sheet { display: grid; grid-template-columns: repeat(${columns}, max-content); gap: 22px 26px; }
  .look h2 { margin: 0 0 6px; font-size: 14px; } .look small { color: #666; font-weight: normal; }
  .row { display: flex; gap: 8px; align-items: flex-end; } figure { margin: 0; } figcaption { margin-top: 3px; font-size: 11px; color: #666; }
  .pic, .guest { display: block; background-size: cover; background-position: center; border-radius: 6px; }
  .guest { position: relative; overflow: hidden; }
  .guest::before { content: ""; position: absolute; inset: 0; background: ${scrim}; }
  .guest div { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #fff; text-align: center; padding: 0 12%; }
  .guest b { font-size: 18px; } .guest span { font-size: 11px; color: #D6E4FA; } .guest i { font-style: normal; font-size: 11px; font-weight: 600; padding: 7px 18px; border-radius: 99px; background: #fff; color: #111; }
</style><h1>${title}</h1><p>${note}</p><div class="sheet">${cells}</div>`;

const guest = (width, height, caption) => (look) => `<figure><div class="guest" data-look="${look.name}" style="width:${width}px;height:${height}px"><div><b>Welcome</b><span>Tell us what matters most to you today.</span><i>Start</i></div></div><figcaption>${caption}</figcaption></figure>`;
const plain = (width) => (look) => `<figure><div class="pic" data-look="${look.name}" style="width:${width}px;height:${(width * 4) / 3}px"></div><figcaption>the picture</figcaption></figure>`;
const cell = (look, parts) => `<div class="look"><h2>${look.name} <small>${look.plate} plate</small></h2><div class="row">${parts.map((part) => part(look)).join('')}</div></div>`;

/** Prompt 62: one row for each industry, every look as a card picture and as a guest's iPad sees it. */
const contact = () => {
  const card = (look) => `<figure><div class="pic" data-look="${look.name}" data-size="704x396" style="width:176px;height:99px"></div></figure>`;
  const rows = INDUSTRIES.map((industry) => `<h2 class="industry">${industry}</h2><div class="strip">${looks.filter((look) => look.industry === industry)
    .map((look) => `<div class="look"><h3>${look.name} <small>${look.plate} plate</small></h3>${card(look)}${guest(176, 132, '')(look)}</div>`).join('')}</div>`).join('');
  return page('The 43 starter looks', 'One row for each industry. Each look: its card picture, then a guest\'s iPad on its side, under the page\'s dark layer.', rows, 1)
    .replace('</style>', '.industry { margin: 18px 0 8px; font-size: 16px; } .strip { display: flex; gap: 14px; } .strip .look { width: 176px; } .strip h3 { margin: 0 0 4px; font-size: 11px; height: 30px; } figure { margin-bottom: 6px; }</style>');
};

async function main() {
  const at = process.argv.indexOf('--contact');
  const target = at > 0 ? path.resolve(ROOT, process.argv[at + 1]) : null;
  await mkdir(target ? path.dirname(target) : OUT, { recursive: true });
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const source = await painterSource();
  const shoot = async (file, html) => {
    await tab.setContent(html);
    await tab.evaluate(async ({ source, looks }) => {
      const { paintArt } = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`);
      const urls = new Map();
      for (const element of document.querySelectorAll('[data-look]')) {
        const look = looks.find((one) => one.name === element.dataset.look);
        // (Prompt 62: a card is painted at its own shape, as TemplateThumb paints it; everything else as the saved 3:4 picture.)
        const [width, height] = (element.dataset.size ?? '768x1024').split('x').map(Number);
        const key = `${look.name} ${width}x${height}`;
        if (!urls.has(key)) {
          const canvas = Object.assign(document.createElement('canvas'), { width, height });
          paintArt(canvas.getContext('2d'), width, height, look);
          urls.set(key, canvas.toDataURL('image/png'));
        }
        element.style.backgroundImage = `url(${urls.get(key)})`;
      }
    }, { source, looks });
    const box = await tab.locator('body').boundingBox();
    await tab.setViewportSize({ width: Math.ceil(box.width), height: Math.ceil(box.height) });
    await tab.screenshot({ path: path.isAbsolute(file) ? file : path.join(OUT, file), fullPage: true, ...(file.endsWith('.png') ? {} : { type: 'jpeg', quality: 88 }) });
    await tab.setViewportSize({ width: 1600, height: 1000 });
    console.log(`  ${file}`);
  };
  if (target) { await shoot(target, contact()); await browser.close(); return; }
  const parts = [plain(210), guest(210, 280, 'a guest, iPad upright'), guest(300, 225, 'a guest, iPad on its side'), guest(130, 280, 'a guest, phone')];
  for (const [at, industry] of INDUSTRIES.entries()) {
    const own = looks.filter((look) => look.industry === industry);
    await shoot(`${String(at + 1).padStart(2, '0')}-${industry.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`, page(industry,
      'Each look: the drawn picture as it is, then as a guest sees it under the page\'s dark layer. The sector looks first, then the three generic looks, which have not changed.',
      [...own.filter((look) => look.sector), ...own.filter((look) => !look.sector)].map((look) => cell(look, parts)).join(''), 2));
  }
  await shoot('00-the-25-sector-looks.jpg', page('The 25 sector looks', 'The drawn picture of each, as it is (before the page\'s dark layer).',
    looks.filter((look) => look.sector).map((look) => cell(look, [plain(260)])).join(''), 5));
  await browser.close();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
