import { test, expect, type Page } from '@playwright/test';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { open, settled, site } from './explain-support.js';
import { onSite } from './sharepoint.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { pickTodayClient, plannedSession } from './today-support.js';

// Prompt 45: the design's pages beside the page as built, at the design's 1,360 px. Each page of the designer's PDF (rendered first with
// `node scripts/render-pdf-pages.js docs/design/PMS-Admin-Updated-designs.pdf test-results/design-compare/pdf --scale 1`) is copied to
// test-results/design-compare/pNN-design.png and the built admin page's matching screen is saved as pNN-page.png, to be looked at side by side.
// It asserts only that each screen opened. The BUILT admin page on the mocked SharePoint (explain-support.ts), signed in as a Super admin, Kroger
// live with guests.

const out = fileURLToPath(new URL('../../test-results/design-compare/', import.meta.url));
const pdf = fileURLToPath(new URL('../../test-results/design-compare/pdf/', import.meta.url));
const SIZE = { width: 1360, height: 900 } as const;

async function pair(page: Page, number: number, { full = true, suffix = '' } = {}) {
  const name = String(number).padStart(2, '0');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}p${name}-page${suffix}.png`, fullPage: full });
  await copyFile(`${pdf}PMS-Admin-Updated-designs-p${name}.png`, `${out}p${name}-design.png`).catch(() => {});
}

test.beforeAll(async () => { await mkdir(out, { recursive: true }); });
test.beforeEach(async ({ page }) => { await page.setViewportSize(SIZE); });

// (Prompt 47: pages 1 and 2 again, at 1,360 px and at 1,440 px (p01-page-1440.png, p02-page-1440.png): Domino's has a session planned today, so it
// is the client picked for page 1.)
for (const width of [SIZE.width, 1440]) {
  test(`Today (pages 1 and 2) at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: SIZE.height });
    const built = await site();
    await onSite(built.fake, (ds) => ds.planSession({ ...plannedSession('c-dominos', 'dominos', localDate()), startTime: '11:00' }));
    await open(page, built, 'today');
    await settled(page);
    await expect(page.getByTestId('readiness-summary')).toBeVisible();
    await expect(page.locator('#today-date'), 'no date field').toHaveCount(0);
    const suffix = width === SIZE.width ? '' : `-${width}`;
    await pair(page, 2, { suffix });
    await pickTodayClient(page, "Domino's");
    await expect(page.getByTestId('readiness-summary')).toContainText(/go live/i);
    await pair(page, 1, { suffix });
  });
}

test('Clients and a client\'s workspace (pages 4 to 6)', async ({ page }) => {
  await open(page, await site(), 'clients');
  await settled(page);
  await pair(page, 4);
  await page.getByRole('button', { name: 'View details: Kroger' }).click();
  await expect(page.locator('.workspace')).toBeVisible();
  await settled(page);
  await pair(page, 5);
  await page.locator('#ws-tab-brand').hover();
  await pair(page, 6, { full: false });
});

test('Activities and Brand (pages 7 to 11)', async ({ page }) => {
  const built = await site();
  await open(page, built, 'clients/kroger/activities');
  await settled(page);
  await expect(page.locator('.content-activities')).toBeVisible();
  await pair(page, 7);
  await open(page, built, 'clients/dominos/activities');
  await settled(page);
  await expect(page.locator('.content-activities')).toBeVisible();
  await pair(page, 8);
  await page.locator('.content-activities .activity__select').first().click();
  const more = page.locator('.questions').getByRole('button', { name: /^More actions for / }).first();
  if (await more.count()) {
    await more.click();
    await page.getByRole('menuitem', { name: /^Delete/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await pair(page, 9, { full: false });
    await page.keyboard.press('Escape');
  }
  await open(page, built, 'clients/kroger/brand');
  await settled(page);
  await expect(page.locator('.brand__preview')).toBeVisible();
  await pair(page, 10);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await pair(page, 11, { full: false });
});

test('Guests & QR (pages 14 to 17)', async ({ page }) => {
  await open(page, await site({ guests: false }), 'clients/kroger/guests');
  await settled(page);
  await expect(page.getByTestId('guest-summary')).toBeVisible();
  await pair(page, 14);
  const built = await site();
  await open(page, built, 'clients/kroger/guests');
  await settled(page);
  await expect(page.locator('tr[data-guest]').first()).toBeVisible();
  await pair(page, 15);
  const show = page.locator('tr[data-guest]').getByRole('button', { name: /^(Show QR|Generate QR)$/ }).first();
  await show.click();
  await expect(page.getByRole('heading', { name: /^QR code: / })).toBeVisible();
  await pair(page, 16);
  await page.locator('tr[data-guest]').first().getByRole('button', { name: /^More actions for / }).click();
  await pair(page, 17, { full: false });
});

test('People (pages 18 and 19)', async ({ page }) => {
  await open(page, await site(), 'users');
  await settled(page);
  await pair(page, 18);
  const search = page.getByRole('searchbox').first();
  if (await search.count()) {
    await search.fill('nobody at all');
    await expect(page.getByTestId('people-none')).toBeVisible();
    await pair(page, 19);
  }
});

test('Results (pages 20 and 21)', async ({ page }) => {
  const built = await site();
  await open(page, built, 'results');
  await settled(page);
  await expect(page.locator('article.card[data-session]')).toBeVisible();
  await pair(page, 20);
  await pair(page, 21);
});
