import { test, expect } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { newFake, onSite, pageUrl, serveSharePoint } from './sharepoint.js';
import { expectToday, plannedSession, todayCard } from './today-support.js';
import { clientRow, openWorkspace } from './workspace-support.js';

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
  // (Prompt 52, Phase 2: the day's counts say nothing is live; the date navigator is the design's; Kroger's session, today's only one, is
  // selected, and its settings change before Go live, since they lock while it is live.)
  await expect(page.getByTestId('today-stats').locator('.stats__live dd')).toHaveText('0');
  await expect(page.getByTestId('today-date')).toBeVisible();
  await expectToday(page, 'Upcoming');
  await expect(page.locator('[data-check="lists"]')).toHaveAttribute('data-level', 'pass');
  await expect(page.getByRole('radio', { name: 'Staff sign-in' })).toBeChecked();
  await page.getByRole('radio', { name: 'Any order' }).check();
  await expect.poll(() => fake.item('sessions', `kroger-${today}`)?.ActivityFlow).toBe('open');
  await page.getByRole('button', { name: 'Go live' }).click();
  await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
  await expectToday(page, 'Live', 0);
  await page.getByTestId('show-qr').click();
  await expect(page.getByRole('img', { name: 'QR code for the participant link' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The keyboard reaches the tab row, and arrows move along it.
  await page.getByRole('tab', { name: 'Today' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Clients' })).toHaveAttribute('aria-selected', 'true');
  await expect(clientRow(page, 'Kroger')).toContainText('Live now');
  await expect(clientRow(page, "Domino's")).toContainText('Never');
  // (Prompt 45: Activities, Brand and Guests & QR are tabs inside the client; Prompt 52: its sidebar.)
  await openWorkspace(page, 'Kroger');
  for (const view of ['activities', 'brand', 'guests']) {
    await page.locator(`#ws-tab-${view}`).click();
    await expect(page.locator(`#ws-tab-${view}`)).toHaveAttribute('aria-selected', 'true');
  }
  await page.getByRole('tab', { name: 'Results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Results', exact: true }).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Today' }).click();
  await expect(todayCard(page)).toContainText('Kroger');
  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(page.getByRole('textbox', { name: 'PIN' })).toBeVisible();

  expect(served.unexpected).toEqual([]);
  expect(problems).toEqual([]);
});
