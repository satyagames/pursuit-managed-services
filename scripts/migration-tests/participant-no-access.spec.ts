import { test, expect } from '@playwright/test';
import { axeCheck, describeFindings } from './a11y-support.js';
import { newFake, pageUrl, seedAndGoLive, serveSharePoint, settingsOf } from './sharepoint.js';

// Prompt 74, Phase 5: an account SharePoint refuses (403: it is not in PMS participants) sees "You do not have access", who to ask and that signing
// in again may fix it, with the heading focused; not "We can't reach the server". The BUILT participant page against the mocked SharePoint REST.

test('a refused account sees "You do not have access" and the Support setting\'s name; axe finds nothing', async ({ page }) => {
  const fake = newFake();
  await seedAndGoLive(fake);
  fake.failNext({ status: 403, times: Infinity, message: 'Access denied. You do not have permission to perform this action or access this resource.' });
  await serveSharePoint(page, fake, { settings: { ...settingsOf(fake), support: { name: 'Casey Example', contact: 'casey@example.com' } } as never });
  await page.goto(pageUrl('index.html'));
  const heading = page.getByRole('heading', { level: 1, name: 'You do not have access' });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(page.getByText('Ask Casey Example (casey@example.com) for access. Signing in again may fix it.')).toBeVisible();
  await expect(page.getByText('We can’t reach the server')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  const { findings } = await axeCheck(page, 'participant, no access');
  expect(findings, describeFindings(findings)).toEqual([]);
});

test('with no Support setting it is the person who sent the link', async ({ page }) => {
  const fake = newFake();
  await seedAndGoLive(fake);
  fake.failNext({ status: 403, times: Infinity, message: 'Access denied.' });
  await serveSharePoint(page, fake);
  await page.goto(pageUrl('index.html'));
  await expect(page.getByText('Ask the person who sent you this link for access. Signing in again may fix it.')).toBeVisible();
});
