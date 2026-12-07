import { test, expect } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { newFake, onSite, pageUrl, serveSharePoint } from './sharepoint.js';
import { pickTodayClient, plannedSession, todayPill } from './today-support.js';

// A short pass over the built admin page, run on Chromium and on WebKit (the engine of every iPad
// browser): unlock, go live, every tab opens, nothing throws, nothing is asked of any host but the
// site. The mocked SharePoint REST answers; it is not the real tenant.

const today = localDate();

test('admin smoke: unlock, go live, switch tabs, no errors and no stray requests', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
  const fake = newFake();
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: sha256Hex('2468') });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  // (Prompt 47: Today goes live on a session that exists, so Kroger has one planned today, as Clients → Sessions adds it.)
  await onSite(fake, (ds) => ds.planSession(plannedSession('c-kroger', 'kroger', today)));
  const served = await serveSharePoint(page, fake);

  await page.goto(pageUrl('admin.html'));
  await page.getByRole('textbox', { name: 'PIN' }).fill('2468');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('tab')).toHaveText(['Today', 'Clients', 'Results']);
  await expect(page.getByTestId('today-line')).toContainText('Nothing is live yet.');
  await expect(page.locator('#today-date'), 'Prompt 47: no date field').toHaveCount(0);
  await pickTodayClient(page, 'Kroger');
  await expect(todayPill(page)).toContainText('Upcoming');
  await expect(page.locator('[data-check="lists"]')).toHaveAttribute('data-level', 'pass');
  await page.getByRole('button', { name: 'Go live' }).click();
  await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
  await expect(todayPill(page)).toContainText('Live | 0 participants');
  await expect(page.getByRole('img', { name: 'QR code for the participant link' })).toBeVisible();
  // (Prompt 45: Session settings is a card, open by default.)
  await expect(page.getByRole('radio', { name: 'Staff sign-in' })).toBeChecked();
  await page.getByRole('radio', { name: 'Any order' }).check();
  await expect.poll(() => fake.item('sessions', `kroger-${today}`)?.ActivityFlow).toBe('open');

  // The keyboard reaches the tab row, and arrows move along it.
  await page.getByRole('tab', { name: 'Today' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Clients' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.client-card').filter({ hasText: 'Kroger' })).toContainText('Live now');
  await expect(page.locator('.client-card').filter({ hasText: "Domino's" })).toContainText('Last live never');
  // (Prompt 45: Activities, Brand and Guests & QR are tabs inside the client.)
  await page.getByRole('button', { name: 'View details: Kroger' }).click();
  await expect(page.locator('#workspace-heading')).toHaveText('Kroger');
  for (const view of ['activities', 'brand', 'guests']) {
    await page.locator(`#ws-tab-${view}`).click();
    await expect(page.locator(`#ws-tab-${view}`)).toHaveAttribute('aria-selected', 'true');
  }
  await page.getByRole('tab', { name: 'Results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Results', exact: true }).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Today' }).click();
  await expect(page.locator('.today__head')).toContainText('Kroger');
  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(page.getByRole('textbox', { name: 'PIN' })).toBeVisible();

  expect(served.unexpected).toEqual([]);
  expect(problems).toEqual([]);
});
