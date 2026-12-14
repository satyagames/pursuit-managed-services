// Prompt 59: pictures of Results (Sessions, the Dashboard, the Live display) as the BUILT admin page draws them, on the local PCOE site
// (scripts/local-site/server.js) at the design's width (1360 px), to put beside the pages of docs/design/PMS-Admin-v4-designs.pdf.
//
//   node scripts/results-shots.js --out docs/design/REFACTOR-59-compare/before     (build first: npm run build:svelte:release)
//   node scripts/results-shots.js --out <folder> --scale 2
//   node scripts/results-shots.js --out <folder> --package build-svelte/package/pms-1234567   (default: build-svelte/release, the build of this tree)
//
// Development only: no page imports it. The scenarios are scripts/local-site/scenarios.js's; the clock starts at their "now" (16 Oct 2026).
import './fresh-page.js';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { startLocalSite } from './local-site/server.js';
import { ADMIN, HOST, NOW, pageUrl } from './local-site/site-shape.js';

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(`--${name}`); return at === -1 ? fallback : args[at + 1]; };
const OUT = path.resolve(option('out', 'test-results/results-shots'));
const SCALE = Number(option('scale', '1'));
mkdirSync(OUT, { recursive: true });

const running = await startLocalSite({ port: 0, scenario: 'ready', latency: 'none', persist: false, fresh: true, packageDir: path.resolve(option('package', 'build-svelte/release')) });
const browser = await chromium.launch({ args: running.browserArgs });

async function open(persona = 'admin') {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: SCALE, ignoreHTTPSErrors: true, timezoneId: 'America/Chicago', locale: 'en-US' });
  await context.addCookies([{ name: 'pms-local-persona', value: persona, domain: HOST, path: '/', secure: true }]);
  const page = await context.newPage();
  await page.clock.install({ time: new Date(NOW) });
  return page;
}
async function unlock(page, hash = '#results') {
  await page.goto(`${pageUrl('admin.html')}${hash}`);
  await page.getByRole('textbox', { name: 'PIN' }).fill(ADMIN.pin);
  await page.getByRole('button', { name: 'Unlock' }).click();
}
const quiet = async (page, ms = 900) => { await page.evaluate(() => document.fonts?.ready).catch(() => {}); await page.clock.runFor(ms).catch(() => {}); await page.waitForTimeout(350); };
// (A card far below the window is laid out when it comes near, Prompt 59: a picture of the whole page draws them all first.)
const shot = async (page, name, fullPage = true) => { await quiet(page); await page.addStyleTag({ content: '.tally__cell { content-visibility: visible !important; }' }); await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage, animations: 'disabled', caret: 'hide' }); console.log(name); };
const attempt = async (label, work) => { try { await work(); } catch (cause) { console.log(`(not taken) ${label}: ${String(cause?.message ?? cause).split('\n')[0]}`); } };

await running.site.load('results-design', { rebuild: true });
{
  const page = await open();
  await unlock(page);
  await page.locator('article[data-session]').first().waitFor({ timeout: 30_000 });
  await page.locator('.result-card').first().waitFor({ timeout: 30_000 });
  await shot(page, 'sessions-not-started');
  await page.locator('[data-open-session]', { hasText: 'In progress' }).first().click();
  await page.locator('article[data-session] .chosen__status', { hasText: 'In progress' }).waitFor({ timeout: 30_000 });
  await shot(page, 'sessions-live');
  await attempt('numbers and names', async () => {
    const card = page.locator('.result-card').first();
    await card.locator('[data-mark]').first().click();
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'card-names', false);
    await card.getByRole('button', { name: 'Numbers', exact: true }).click();
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'card-numbers', false);
    await card.getByRole('button', { name: 'Chart', exact: true }).click();
  });
  await attempt('people', async () => {
    await page.getByTestId('participant-details').locator('.fold__button').click();
    await page.getByTestId('participant-details').scrollIntoViewIfNeeded();
    await shot(page, 'people', false);
  });
  await attempt('hide names', async () => {
    await page.getByRole('checkbox', { name: 'Hide names' }).check();
    await shot(page, 'sessions-live-names-hidden');
    await page.getByRole('checkbox', { name: 'Hide names' }).uncheck();
  });
  await attempt('an ended session', async () => {
    await page.locator('[data-open-session]', { hasText: 'Ended' }).first().click();
    await page.locator('article[data-session] .chosen__status', { hasText: 'Ended' }).waitFor({ timeout: 30_000 });
    await page.locator('.result-card').first().waitFor({ timeout: 30_000 });
    await shot(page, 'sessions-ended');
  });
  await attempt('download dialog', async () => {
    await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
    await shot(page, 'download', false);
    await page.getByRole('button', { name: 'Close' }).click();
  });
  await attempt('dashboard', async () => {
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
    await page.getByRole('heading', { name: 'Leadership dashboard' }).waitFor({ timeout: 30_000 });
    await shot(page, 'dashboard');
    await page.locator('summary', { has: page.locator('.dash__fold-button') }).first().click();
    await shot(page, 'dashboard-filters');
  });
  await attempt('live display', async () => {
    await page.goto(`${pageUrl('admin.html')}#live-display`);
    await page.locator('.result-card').first().waitFor({ timeout: 30_000 });
    await shot(page, 'live-display');
  });
  await attempt('the wall', async () => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.getByRole('button', { name: 'Show the wall full screen' }).click();
    await page.locator('.live[data-presenting="true"] .result-card').waitFor({ timeout: 30_000 });
    await shot(page, 'live-wall', false);
    await page.getByRole('button', { name: 'Exit full screen' }).click();
    await page.getByRole('group', { name: 'Wall' }).getByRole('button', { name: 'Light' }).click();
    await page.getByRole('button', { name: 'Show the wall full screen' }).click();
    await page.locator('.live[data-presenting="true"] .result-card').waitFor({ timeout: 30_000 });
    await shot(page, 'live-wall-light', false);
  });
  await page.context().close();
}

await running.site.load('ready', { rebuild: true });
{
  const page = await open();
  await unlock(page);
  await page.getByText('No sessions yet').first().waitFor({ timeout: 30_000 });
  await shot(page, 'empty-sessions');
  await page.context().close();
}

await browser.close();
await running.close();
process.exit(0);
