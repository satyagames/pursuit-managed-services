import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LISTS, VERSION } from '../../migration/src/lib/schema/pms-schema.js';
import { isRead, newFake, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 50, Phase A: Setup is a rail and cards. On a ready site it opens on the Overview with the Set up group folded in the rail (its cards stay on
// the page); on a site whose lists are not this version it opens on Set up. The rail marks the card in view with aria-current and moves focus to the
// heading it leads to. The Overview reads nothing more as the page opens: how full each list is waits for Read sizes. No sideways scroll at 1280 or
// 1024 px. In Chromium and WebKit; the words are the page's.

const shots = fileURLToPath(new URL('../../test-results/setup/', import.meta.url));
const rail = (page: Page) => page.getByRole('navigation', { name: 'Setup areas' });
/** The order of the cards on the page, by their headings' ids. */
const order = (page: Page) => page.locator('main .setup-card > h2').evaluateAll((headings) => headings.map((heading) => heading.id));

/** A site with one PIN admin, so that "Add an admin" is not a next step. */
const withAdmin = (fake: Fake) => { fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: 'x'.repeat(64) }); return fake; };

async function openSetup(page: Page, fake: Fake, width = 1280) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

test('a ready site opens on the Overview: the version, the next step, the live session; Set up folded in the rail, its cards still there', async ({ page }, info) => {
  const fake = withAdmin(newFake());
  await seedAndGoLive(fake, 'c-kroger');
  fake.reset();
  await openSetup(page, fake);
  const overview = page.getByRole('region', { name: 'Overview' });
  await expect(overview.getByTestId('overview-version')).toHaveText(`Version ${VERSION}, ready.`);
  await expect(page.getByTestId('lists-version')).toContainText('The lists are the version this app needs.');
  await expect(overview.getByTestId('next-steps')).toContainText('Run Check Lists.');
  await expect(overview.getByTestId('overview-check')).toHaveText('Not checked yet.');
  await expect(overview.getByTestId('overview-live')).toHaveText('Not read yet. Press Refresh.'); // (Prompt 72: it was the settings item's pointer, "Session ... of client c-kroger"; live is on the sessions' rows, which the page does not read as it opens)
  await expect(overview.getByTestId('overview-sizes')).toContainText('Not read yet.');
  await expect(overview.getByTestId('lock-card')).toContainText('After setup, delete setup.html from the folder or limit it to site owners. It can make lists, add admins and delete data.');
  await expect(overview.getByTestId('lock-folder')).toHaveText(/\/Shared Documents\/staging-test\/$/);
  expect((await order(page))[0], 'the Overview is the first card').toBe('overview-heading');
  await expect(rail(page).getByRole('button', { name: /^Set up/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Check Lists', exact: true })).toBeVisible();
  // Nothing more was asked as the page opened: the version of the lists, the admins, and who has access; only reads.
  await expect(page.getByTestId('super-admins')).toBeVisible();
  expect(fake.requests.filter((entry) => !isRead(entry))).toEqual([]);
  expect([...new Set(fake.requests.map((entry) => entry.list).filter(Boolean))].sort()).toEqual(['adminusers', 'appsettings', 'roleassignments', 'users']);
  expect(fake.requests.some((entry) => /ItemCount/.test(entry.path)), 'no size is read on load').toBe(false);

  // Refresh reads the live session's names (one request); Check Lists makes the next step go away.
  await overview.getByRole('button', { name: 'Refresh' }).click();
  await expect(overview.getByTestId('overview-live')).toHaveText(/^Kroger, .+, live since /);
  await page.getByRole('button', { name: 'Check Lists', exact: true }).click();
  await expect(page.getByTestId('lists-status')).toContainText('All list schemas ready.');
  await expect(overview.getByTestId('overview-check')).toHaveText(`${Object.keys(LISTS).length} lists checked: clean.`);
  await expect(overview.getByTestId('next-steps')).toHaveText('Nothing needs doing.');
  await page.screenshot({ path: `${shots}overview-ready-${info.project.name}.png`, fullPage: true });
});

test('Read sizes: one small read of each list, its count, and a list that is getting full says so in words', async ({ page }) => {
  const fake = withAdmin(newFake());
  for (let at = 0; at < 3_050; at += 1) fake.add('uservisitlogs', { AppId: `v-${at}`, Title: `v-${at}`, SessionId: 's' });
  await openSetup(page, fake);
  const overview = page.getByRole('region', { name: 'Overview' });
  await expect(overview.getByTestId('overview-version')).toHaveText(`Version ${VERSION}, ready.`);
  fake.reset();
  await overview.getByRole('button', { name: 'Read sizes' }).click();
  await expect(overview.getByTestId('overview-status')).toContainText(`Read ${Object.keys(LISTS).length} lists. Nothing on the site was changed.`);
  const sizes = fake.requests.filter((entry) => /ItemCount/.test(entry.url));
  expect(sizes.length, 'one read of each list and of the picture library').toBe(Object.keys(LISTS).length + 1);
  expect(fake.requests.filter((entry) => !isRead(entry))).toEqual([]);
  const row = overview.getByTestId('overview-sizes').getByRole('row').filter({ hasText: LISTS.uservisitlogs.title });
  await expect(row).toContainText('3,050');
  await expect(row).toContainText('Getting full');
  await expect(row).toContainText('SharePoint shows at most 5,000 items in a list view');
  await expect(overview.getByTestId('overview-library')).toHaveText('Present');
  await expect(rail(page).getByRole('link', { name: /^Overview/ })).toContainText('Ready');
  await expect(overview.getByTestId('next-steps')).toContainText(`${LISTS.uservisitlogs.title} is getting full.`);
});

test('lists of an older version: the page opens on Set up, the rail says so in words, and the next step is to make the lists', async ({ page }) => {
  await openSetup(page, newFake({ schemaVersion: VERSION - 1 }));
  await expect(page.getByTestId('lists-version')).toContainText('need an update');
  const cards = await order(page);
  expect(cards.indexOf('overview-heading'), 'the Overview comes after Set up').toBe(cards.indexOf('import-heading') + 1);
  expect(cards.slice(-8), 'then Manage (Phases B to E; Prompt 52, Phase 3: Sessions\' own activities; Prompt 73: Capacity, after Backup)').toEqual(['sessions-heading', 'own-activities-heading', 'manage-clients-heading', 'cleanup-heading', 'backup-heading', 'capacity-heading', 'manage-admins-heading', 'activity-heading']);
  expect((await order(page))[0]).toBe('copy-heading');
  await expect(rail(page).getByRole('button', { name: /^Set up/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(rail(page).getByRole('link', { name: /^Lists/ })).toContainText('Needs attention');
  await expect(page.getByTestId('next-steps')).toContainText('Make the lists: Show the plan, then Create.');
});

test('the rail: choosing an area marks it, moves focus to its heading, and follows the page as it scrolls', async ({ page }) => {
  await openSetup(page, newFake());
  await expect(page.getByTestId('overview-version')).toHaveText(`Version ${VERSION}, ready.`);
  await expect(rail(page).getByRole('link', { name: /^Overview/ })).toHaveAttribute('aria-current', 'location');
  await rail(page).getByRole('button', { name: /^Set up/ }).click();
  await rail(page).getByRole('link', { name: /^Admins/ }).click();
  await expect(page.getByRole('heading', { name: 'Admins', exact: true })).toBeFocused();
  await expect(rail(page).getByRole('link', { name: /^Admins/ })).toHaveAttribute('aria-current', 'location');
  await expect(rail(page).locator('[aria-current]')).toHaveCount(1);
  await page.getByRole('heading', { name: 'Overview', exact: true }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(rail(page).getByRole('link', { name: /^Overview/ })).toHaveAttribute('aria-current', 'location');
});

for (const width of [1280, 1024]) {
  test(`no sideways scroll at ${width} px, the rail ${width >= 1024 ? 'beside' : 'above'} the cards`, async ({ page }, info) => {
    await openSetup(page, newFake(), width);
    await expect(page.getByTestId('overview-version')).toHaveText(`Version ${VERSION}, ready.`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const box = await rail(page).boundingBox();
    const main = await page.locator('main.setup-shell').boundingBox();
    expect(box!.x + box!.width, 'the rail is beside the cards').toBeLessThanOrEqual(main!.x);
    await page.screenshot({ path: `${shots}overview-${width}-${info.project.name}.png`, fullPage: false });
  });
}
