import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { ds, openAdmin, shoot, shots, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { plannedSession } from './today-support.js';

// Prompt 63, Part C (the owner: "each date shows the number of sessions on that date, in the upper right corner of the day cell"). Today's date
// picker shows, on each day of the month, how many sessions the person may see there: a 16 px pill at the cell's top right, never over the day's
// number, "9+" above nine, none for a day with none; the selected day's is inverted; the day's name says the count ("..., 2 sessions") and the
// badge itself is not read. The numbers come from what Today already read (no new request). The other date fields show no counts.
// The BUILT admin page against the local server. Pictures go to test-results/admin/today-calendar-*.png.

let local: Local | undefined;
test.beforeEach(async () => { local = await startLocal(); await mkdir(shots, { recursive: true }); });
test.afterEach(async () => { await stopLocal(local); local = undefined; });

/** A day of this month other than today, so the selected day and the counted day are not the same cell. */
const otherDay = () => (Number(today.slice(8)) > 15 ? `${today.slice(0, 8)}03` : `${today.slice(0, 8)}24`);
const cell = (page: Page, day: string) => page.locator(`.dp__day[data-day="${day}"]`);
const badge = (page: Page, day: string) => cell(page, day).locator('.dp__count');

test('a month with two sessions on one day: the badge says 2 at the top right, the day says so, a day with none has none', async ({ page }) => {
  const day = otherDay();
  await ds.planSession({ ...plannedSession('c-kroger', 'kroger', day), startTime: '09:30' });
  await ds.planSession({ ...plannedSession('c-dominos', 'dominos', day), startTime: '14:00', title: 'Afternoon' });
  await page.setViewportSize({ width: 1280, height: 900 });
  const requests = await openAdmin(page, local!);
  await expect(page.getByTestId('today-date')).toBeEnabled();
  const before = requests.length;
  await page.getByTestId('today-date').click();
  await expect(page.getByRole('dialog', { name: 'Choose a date' })).toBeVisible();

  await expect(badge(page, day)).toHaveText('2');
  await expect(badge(page, day)).toHaveAttribute('aria-hidden', 'true');
  await expect(cell(page, day)).toHaveAttribute('aria-label', /, 2 sessions$/);
  const quiet = Number(today.slice(8)) === 10 ? `${today.slice(0, 8)}11` : `${today.slice(0, 8)}10`;
  if (quiet !== day) await expect(badge(page, quiet), 'no badge for a day with none, not "0"').toHaveCount(0);

  const own = (await cell(page, day).boundingBox())!;
  const mark = (await badge(page, day).boundingBox())!;
  const number = (await cell(page, day).locator('.dp__num').boundingBox())!;
  expect(Math.round(mark.height)).toBe(16);
  expect(mark.x + mark.width, 'at the right').toBeGreaterThan(own.x + own.width - 6);
  expect(mark.y, 'at the top').toBeLessThan(own.y + 4);
  expect(mark.y + mark.height <= number.y + 0.5 || mark.x >= number.x + number.width - 0.5, 'never over the day\'s number').toBe(true);
  expect(own.width).toBeLessThanOrEqual(40);
  await expect(badge(page, day)).toHaveCSS('font-size', '11px');
  await expect(badge(page, day)).toHaveCSS('font-weight', '700');
  await shoot(page, 'today-calendar-counts', { full: false });

  // The keys and the month change are as they were; the badges come from what Today read: no request was made for them.
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageUp');
  await expect(badge(page, day)).toHaveText('2');
  expect(requests.slice(before).filter((entry) => entry.includes('sessions')), 'no read of the sessions for the calendar').toEqual([]);

  // The selected day's badge is inverted.
  await cell(page, day).click();
  await page.getByTestId('today-date').click();
  await expect(cell(page, day)).toHaveAttribute('aria-selected', 'true');
  const colours = await badge(page, day).evaluate((element) => ({ fill: getComputedStyle(element).backgroundColor, ink: getComputedStyle(element).color, cell: getComputedStyle(element.parentElement!).backgroundColor }));
  expect(colours.fill, 'on the selected day the badge is the cell\'s ink').toBe('rgb(255, 255, 255)');
  expect(colours.ink).toBe(colours.cell);
  await shoot(page, 'today-calendar-selected', { full: false });
});

test('more than nine sessions on a day reads 9+; the day\'s name says the true number', async ({ page }) => {
  const day = otherDay();
  for (let at = 1; at <= 11; at += 1) await ds.planSession({ ...plannedSession('c-kroger', 'kroger', day), id: `kroger-${day}-${at}`, sequence: at, startTime: `${String(7 + at).padStart(2, '0')}:00` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAdmin(page, local!);
  await expect(page.getByTestId('today-date')).toBeEnabled();
  await page.getByTestId('today-date').click();
  await expect(badge(page, day)).toHaveText('9+');
  await expect(cell(page, day)).toHaveAttribute('aria-label', /, 11 sessions$/);
});
