import { test, expect, type Page } from '@playwright/test';
import { ds, openAdmin, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { axeCheck, describeFindings } from './a11y-support.js';
import { plannedSession } from './today-support.js';
import { openAnimations, openBrand as openStudio } from './workspace-support.js';

// Phase 15, part 3: the client's Animations switch on the admin page, against the real local server. Brand Studio's switch and Today's quick
// switch write the one stored value (ThemeJson `motion.enabled`), each is a switch a screen reader announces and the keyboard works, a failed
// save puts the switch back and says so, and axe finds nothing on either screen. What a participant then sees is motion.spec.ts.
// (Prompt 52: Today's Session settings lock while a session is live, so Today's switch is on the card of today's session before it goes live:
// Kroger has one planned. Brand's switch is in Appearance's Animations fold. The switch is the design's 36 px, D7.)

let local: Local;
test.beforeEach(async () => { local = await startLocal(); });
test.afterEach(async () => { await stopLocal(local); });

const theSwitch = (page: Page) => page.getByRole('switch', { name: /^Animations/ });
const stored = async (clientId = 'c-kroger') => ((await ds.getClient(clientId)) as { theme?: { motion?: { enabled?: unknown } } }).theme?.motion?.enabled;

async function openBrand(page: Page, name = 'Kroger') {
  await openAdmin(page, local, 'Clients');
  await openStudio(page, name);
  // (Prompt 40: Animations is folded, its state in one line: opened here to reach the switch.)
  await openAnimations(page);
}
const planToday = () => ds.planSession(plannedSession('c-kroger', 'kroger', today));

test('Today and Brand Studio flip the same stored value, by keyboard as well as by tap, and say so', async ({ page }) => {
  test.setTimeout(90_000);
  await planToday();
  const version = ((await ds.getClient('c-kroger')) as { themeVersion?: number }).themeVersion;
  await openAdmin(page, local);
  const quick = theSwitch(page);
  await expect(quick).toHaveAttribute('aria-checked', 'true');
  await expect(quick).toContainText('On');
  await quick.focus();
  await page.keyboard.press('Space');
  await expect(quick).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.toast')).toContainText('Animations are off for Kroger');
  await expect.poll(() => stored()).toBe(false);
  expect(((await ds.getClient('c-kroger')) as { themeVersion?: number }).themeVersion, 'the theme\'s version is not moved by the switch').toBe(version);

  await openBrand(page);
  await expect(page.getByTestId('brand-motion-fold').locator('summary'), 'the folded line says it too').toContainText('Off for participants');
  const studio = theSwitch(page);
  await expect(studio, 'Brand Studio shows what Today saved').toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Turns the screen transitions and the celebration confetti on or off for participants.')).toBeVisible();
  await expect(page.getByTestId('brand-status'), 'the switch is saved as it is flipped: it is never an unsaved change').toHaveText('All changes saved');
  await studio.focus();
  await page.keyboard.press('Enter');
  await expect(studio).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => stored()).toBe(true);
  await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
  const box = await studio.boundingBox();
  expect(box!.height, "the design's 36 px control (D7)").toBeGreaterThanOrEqual(36);
});

test('a save that fails puts the switch back to the saved value and says it could not save', async ({ page }) => {
  test.setTimeout(60_000);
  await planToday();
  await openAdmin(page, local);
  await page.route('**/api/clients/c-kroger', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"The list is busy."}' }) : route.fallback()));
  await theSwitch(page).click();
  await expect(page.locator('.toast')).toContainText('Could not save the animations setting.');
  await expect(theSwitch(page)).toHaveAttribute('aria-checked', 'true');
  expect(await stored()).not.toBe(false);
});

test('a colour saved in Brand Studio and the switch flipped on Today by another admin: both are kept', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await planToday();
  await openBrand(page);
  await page.getByRole('button', { name: /Teal/ }).click();
  const other = await browser.newContext();
  const second = await other.newPage();
  await openAdmin(second, local);
  await theSwitch(second).click();
  await expect(theSwitch(second)).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => stored()).toBe(false);
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
  const client = (await ds.getClient('c-kroger')) as { theme: { primary: string; motion?: { enabled: boolean } } };
  expect(client.theme.primary.toUpperCase(), 'the colour').toBe('#0A6B6B');
  expect(client.theme.motion?.enabled, 'and the switch').toBe(false);
  await other.close();
});

test('axe finds nothing on Today and in Brand Studio with the switch on them', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'axe runs in Chromium, as a11y.spec.ts does');
  test.setTimeout(90_000);
  await planToday();
  await openAdmin(page, local);
  await expect(theSwitch(page)).toBeVisible();
  const onToday = await axeCheck(page, 'Today with the Animations switch');
  expect(onToday.findings, describeFindings(onToday.findings)).toEqual([]);
  await openBrand(page);
  await expect(theSwitch(page)).toBeVisible();
  const inStudio = await axeCheck(page, 'Brand Studio with the Animations switch', { exclude: ['iframe'] });
  expect(inStudio.findings, describeFindings(inStudio.findings)).toEqual([]);
});
