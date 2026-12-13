import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Locator, type Page } from '@playwright/test';

// Prompt 58, Phase 1: the admin's own fields (admin/ui/Select.svelte, DatePicker.svelte, TimeSelect.svelte) as the dev styleguide shows
// them: their roles and names, every key, the value going in and out, the limits of a date, an open list inside a drawer and a dialog
// (never cut, and Escape closes the list alone), and axe on each open state.
//
//   npm run test:styleguide

const NOW = new Date('2026-12-13T15:00:00Z');

async function open(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  await page.clock.setFixedTime(NOW);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#/styleguide');
  await expect(page.locator('#sg-fields')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return problems;
}

const listOf = (page: Page, field: Locator) => field.getAttribute('aria-controls').then((id) => page.locator(`[id="${id}"]`));
const active = async (page: Page, field: Locator) => page.locator(`[id="${await field.getAttribute('aria-activedescendant')}"]`);

async function axe(page: Page, what: string) {
  const found = await new AxeBuilder({ page }).include('#sg-fields').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(found.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`), `axe, ${what}`).toEqual([]);
}

/** Every corner of the box is inside the window, and the box is on top at its middle and near each corner (nothing cuts or covers it). */
async function expectWhole(page: Page, box: Locator, what: string) {
  const verdict = await box.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const inside = rect.top >= 0 && rect.left >= 0 && rect.bottom <= window.innerHeight && rect.right <= window.innerWidth;
    const points = [[rect.left + rect.width / 2, rect.top + rect.height / 2], [rect.left + 3, rect.top + 3], [rect.right - 3, rect.top + 3], [rect.left + 3, rect.bottom - 3], [rect.right - 3, rect.bottom - 3]];
    const onTop = points.every(([x, y]) => node.contains(document.elementFromPoint(x, y)));
    return { inside, onTop, height: rect.height };
  });
  expect(verdict.height, `${what}: has a height`).toBeGreaterThan(30);
  expect(verdict.inside, `${what}: inside the window`).toBe(true);
  expect(verdict.onTop, `${what}: not cut or covered`).toBe(true);
}

test('Select: a combobox with a listbox; arrows, Home, End, typing, Enter, Escape and Tab; the value comes back', async ({ page }) => {
  const problems = await open(page);
  const field = page.locator('#sg-select');
  const out = page.locator('#sg-select-out');

  // Closed: named by its label, showing the placeholder.
  await expect(page.getByRole('combobox', { name: 'Industry', exact: true })).toHaveId('sg-select');
  await expect(field).toHaveAttribute('aria-haspopup', 'listbox');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(field).toHaveText('Select an industry');
  await expect(field).toHaveAttribute('data-value', '');
  await axe(page, 'fields closed');

  // A press opens the list; it is a listbox of options, one of them off.
  await field.click();
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  const list = await listOf(page, field);
  await expect(list).toHaveRole('listbox');
  await expect(list.getByRole('option')).toHaveText(['Consumer', 'Energy', 'Financial services', 'Government', 'Health care', 'Technology']);
  await expect(list.getByRole('option', { name: 'Government' })).toHaveAttribute('aria-disabled', 'true');
  await expect(field).toBeFocused();
  await expectWhole(page, list, 'the open list');
  await axe(page, 'the Select open');

  // The keys: Down and Up move, stepping over the row that is off; Home and End; typing finds a row.
  await expect(await active(page, field)).toHaveText('Consumer');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(await active(page, field)).toHaveText('Financial services');
  await page.keyboard.press('ArrowDown');
  await expect(await active(page, field)).toHaveText('Health care');
  await page.keyboard.press('ArrowUp');
  await expect(await active(page, field)).toHaveText('Financial services');
  await page.keyboard.press('End');
  await expect(await active(page, field)).toHaveText('Technology');
  await page.keyboard.press('Home');
  await expect(await active(page, field)).toHaveText('Consumer');
  await page.keyboard.type('he');
  await expect(await active(page, field)).toHaveText('Health care');

  // Escape closes without choosing, and the focus stays on the field.
  await page.keyboard.press('Escape');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(out).toHaveText('');
  await expect(field).toBeFocused();

  // Down opens it again; Enter chooses.
  await page.keyboard.press('ArrowDown');
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(field).toHaveText('Energy');
  await expect(field).toHaveAttribute('data-value', 'energy');
  await expect(out).toHaveText('energy');
  await expect(field).toBeFocused();

  // Open again: the chosen row is the selected and the active one. Tab chooses the active row and moves on.
  await page.keyboard.press(' ');
  const again = await listOf(page, field);
  await expect(again.getByRole('option', { name: 'Energy' })).toHaveAttribute('aria-selected', 'true');
  await expect(await active(page, field)).toHaveText('Energy');
  await page.keyboard.press('End');
  await page.keyboard.press('Tab');
  await expect(out).toHaveText('technology');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(field).not.toBeFocused();

  // A press on a row chooses it; a row that is off does nothing; a press outside closes.
  await field.click();
  await (await listOf(page, field)).getByRole('option', { name: 'Government' }).click({ force: true });
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  await (await listOf(page, field)).getByRole('option', { name: 'Consumer' }).click();
  await expect(out).toHaveText('consumer');
  await field.click();
  await page.locator('#sg-fields h3').first().click();
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(out).toHaveText('consumer');

  // A field that is off does not open.
  await expect(page.locator('#sg-select-off')).toBeDisabled();
  expect(problems, 'console and page errors').toEqual([]);
});

test('DatePicker: a button that opens a calendar; arrows, PageDown, Home, End, Enter and Escape; min and max; Today and Clear', async ({ page }) => {
  const problems = await open(page);
  const field = page.locator('#sg-date');
  const out = page.locator('#sg-date-out');

  await expect(page.getByRole("button", { name: "Session date", exact: true })).toHaveId("sg-date");
  await expect(field).toHaveAccessibleDescription("10 Dec 2026");
  await expect(field).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(field).toContainText('10 Dec 2026');
  await expect(field).toHaveAttribute('data-value', '2026-12-10');

  await field.click();
  const calendar = page.getByRole('dialog', { name: 'Choose a date' });
  await expect(calendar).toBeVisible();
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  await expect(calendar.locator('[data-month]')).toHaveText('December 2026');
  await expect(calendar.getByRole('grid', { name: 'December 2026' })).toBeVisible();
  await expect(calendar.getByRole('columnheader')).toHaveCount(7);
  await expectWhole(page, calendar, 'the open calendar');
  await axe(page, 'the calendar open');

  // The chosen day has the focus and says so; today is marked.
  const chosen = calendar.locator('[data-day="2026-12-10"]');
  await expect(chosen).toBeFocused();
  await expect(chosen).toHaveAttribute('aria-selected', 'true');
  await expect(chosen).toHaveAccessibleName('Thursday, 10 December 2026');
  await expect(calendar.locator('[data-day="2026-12-13"]')).toHaveAttribute('aria-current', 'date');
  // One day of the grid is in the tab order.
  await expect(calendar.locator('[data-day][tabindex="0"]')).toHaveCount(1);

  // The keys move the focus: a day, a week, the week's ends, a month.
  await page.keyboard.press('ArrowRight');
  await expect(calendar.locator('[data-day="2026-12-11"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(calendar.locator('[data-day="2026-12-18"]')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(calendar.locator('[data-day="2026-12-13"]')).toBeFocused();
  await page.keyboard.press('End');
  await expect(calendar.locator('[data-day="2026-12-19"]')).toBeFocused();
  await page.keyboard.press('PageDown');
  await expect(calendar.locator('[data-month]')).toHaveText('January 2027');
  await expect(calendar.locator('[data-day="2027-01-19"]')).toBeFocused();

  // max is 20 January 2027: the days after it are off, the keys stop at it, and a press on one does nothing.
  await page.keyboard.press('ArrowDown');
  await expect(calendar.locator('[data-day="2027-01-20"]')).toBeFocused();
  await expect(calendar.locator('[data-day="2027-01-21"]')).toHaveAttribute('aria-disabled', 'true');
  await calendar.locator('[data-day="2027-01-21"]').click({ force: true });
  await expect(calendar).toBeVisible();
  await expect(out).toHaveText('2026-12-10');
  await expect(calendar.getByRole('button', { name: 'Next month' })).toBeDisabled();

  // Enter chooses the day under the focus, closes the calendar and puts the focus back on the field.
  await calendar.locator('[data-day="2027-01-20"]').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(calendar).toHaveCount(0);
  await expect(out).toHaveText('2027-01-19');
  await expect(field).toContainText('19 Jan 2027');
  await expect(field).toBeFocused();

  // Escape closes without choosing.
  await page.keyboard.press('Enter');
  await expect(calendar).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await expect(calendar).toHaveCount(0);
  await expect(out).toHaveText('2027-01-19');
  await expect(field).toBeFocused();

  // The arrows of the head turn the month; min is 5 December 2026, so November cannot be reached.
  await field.click();
  await calendar.getByRole('button', { name: 'Previous month' }).click();
  await expect(calendar.locator('[data-month]')).toHaveText('December 2026');
  await expect(calendar.getByRole('button', { name: 'Previous month' })).toBeDisabled();
  await expect(calendar.locator('[data-day="2026-12-04"]')).toHaveAttribute('aria-disabled', 'true');
  await calendar.locator('[data-day="2026-12-08"]').click();
  await expect(out).toHaveText('2026-12-08');

  // Today and Clear.
  await field.click();
  await calendar.getByRole('button', { name: 'Today' }).click();
  await expect(out).toHaveText('2026-12-13');
  await expect(calendar).toHaveCount(0);
  await field.click();
  await calendar.getByRole('button', { name: 'Clear' }).click();
  await expect(out).toHaveText('');
  await expect(field).toContainText('Select date');
  await expect(field).toHaveAttribute('data-value', '');

  // With no date it opens on today's month, today under the focus; a press outside closes it.
  await field.click();
  await expect(calendar.locator('[data-day="2026-12-13"]')).toBeFocused();
  await page.locator('#sg-fields h3').first().click();
  await expect(calendar).toHaveCount(0);
  expect(problems, 'console and page errors').toEqual([]);
});

test('TimeSelect: a list of times a quarter of an hour apart; it opens at 9:00 AM; an end time offers only later times', async ({ page }) => {
  const problems = await open(page);
  const start = page.locator('#sg-time-start');
  const end = page.locator('#sg-time-end');

  await expect(page.getByRole('combobox', { name: 'Start time' })).toHaveId('sg-time-start');
  await expect(start).toHaveText('Select time');
  await start.click();
  const list = await listOf(page, start);
  await expect(list.getByRole('option')).toHaveCount(96);
  await expect(await active(page, start)).toHaveText('9:00 AM');
  await expect(await active(page, start)).toBeInViewport();
  await axe(page, 'the time list open');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(start).toHaveText('9:30 AM');
  await expect(page.locator('#sg-time-start-out')).toHaveText('09:30');

  // Typing finds a time: the next one after the row the list is on, so "2" from 9:30 AM is 2:00 PM.
  await start.press('2');
  await expect(await active(page, start)).toHaveText('2:00 PM');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sg-time-start-out')).toHaveText('09:30');

  // The end: only the times after the start, and "No end time" first.
  await end.click();
  const later = await listOf(page, end);
  await expect(later.getByRole('option').first()).toHaveText('No end time');
  await expect(later.getByRole('option').nth(1)).toHaveText('9:45 AM');
  await later.getByRole('option', { name: '11:00 AM' }).click();
  await expect(page.locator('#sg-time-end-out')).toHaveText('11:00');

  // A stored time that is not on a quarter hour keeps a row of its own.
  const odd = page.locator('#sg-time-odd');
  await expect(odd).toHaveText('9:20 AM');
  await odd.click();
  await expect(await active(page, odd)).toHaveText('9:20 AM');
  await expect((await listOf(page, odd)).getByRole('option')).toHaveCount(97);
  await page.keyboard.press('Escape');
  expect(problems, 'console and page errors').toEqual([]);
});

for (const surface of [{ name: 'drawer', button: 'Open a drawer with fields', title: 'Fields in a drawer' }, { name: 'modal', button: 'Open a dialog with fields', title: 'Fields in a dialog' }]) {
  test(`inside a ${surface.name}: the list, the calendar and the times are never cut, and Escape closes them alone`, async ({ page }) => {
    const problems = await open(page);
    // A short window, so the surface's own body scrolls and the fields sit near its foot.
    await page.setViewportSize({ width: 1024, height: 560 });
    await page.getByRole('button', { name: surface.button }).click();
    const dialog = page.getByRole('dialog', { name: surface.title });
    await expect(dialog).toBeVisible();

    const select = dialog.locator(`#sg-${surface.name}-select`);
    await select.scrollIntoViewIfNeeded();
    await select.click();
    const list = await listOf(page, select);
    await expect(list).toBeVisible();
    await expectWhole(page, list, `the list in the ${surface.name}`);
    await page.keyboard.press('Escape');
    await expect(select).toHaveAttribute('aria-expanded', 'false');
    await expect(dialog, 'Escape closed the list alone').toBeVisible();
    await expect(select).toBeFocused();

    const date = dialog.locator(`#sg-${surface.name}-date`);
    await date.scrollIntoViewIfNeeded();
    await date.click();
    const calendar = page.getByRole('dialog', { name: 'Choose a date' });
    await expect(calendar).toBeVisible();
    await expectWhole(page, calendar, `the calendar in the ${surface.name}`);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(calendar).toHaveCount(0);
    await expect(date).toContainText('14 Dec 2026');
    await date.click();
    await page.keyboard.press('Escape');
    await expect(calendar).toHaveCount(0);
    await expect(dialog, 'Escape closed the calendar alone').toBeVisible();

    const time = dialog.locator(`#sg-${surface.name}-time`);
    await time.scrollIntoViewIfNeeded();
    await time.click();
    const times = await listOf(page, time);
    await expectWhole(page, times, `the times in the ${surface.name}`);
    await times.getByRole('option', { name: '10:00 AM' }).click();
    await expect(time).toHaveText('10:00 AM');

    // The list follows its field when the surface's body scrolls.
    await select.click();
    const open2 = await listOf(page, select);
    const gap = async () => (await open2.boundingBox())!.y - (await select.boundingBox())!.y;
    const before = await gap();
    await select.evaluate((node) => { for (let box = node.parentElement; box; box = box.parentElement) if (box.scrollHeight > box.clientHeight + 4) { box.scrollTop += 24; break; } });
    await expect.poll(gap).toBe(before);
    await page.keyboard.press('Escape');

    // With everything closed, Escape closes the surface.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(problems, 'console and page errors').toEqual([]);
  });
}

test('the three sizes: 36, 40 and 44 px fields, and rows of 44 px on a touch screen', async ({ page, browser }) => {
  await open(page);
  await page.locator('#sg-field-sizes summary').click();
  for (const size of [36, 40, 44]) {
    expect((await page.locator(`#sg-size-${size}`).boundingBox())!.height, `the ${size} px Select`).toBe(size);
    expect((await page.locator(`#sg-size-date-${size}`).boundingBox())!.height, `the ${size} px DatePicker`).toBe(size);
  }
  await page.locator('#sg-select').click();
  const row = (await listOf(page, page.locator('#sg-select'))).getByRole('option').first();
  expect((await row.boundingBox())!.height, 'a row with a mouse').toBe(36);

  const touch = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } });
  const pad = await touch.newPage();
  await pad.clock.setFixedTime(NOW);
  await pad.goto('/#/styleguide');
  await pad.locator('#sg-select').tap();
  const padRow = (await listOf(pad, pad.locator('#sg-select'))).getByRole('option').first();
  expect((await padRow.boundingBox())!.height, 'a row under a finger').toBeGreaterThanOrEqual(44);
  await pad.keyboard.press('Escape');
  await pad.locator('#sg-date').tap();
  const cell = pad.locator('[data-day="2026-12-10"]');
  expect((await cell.boundingBox())!.height, 'a day under a finger').toBeGreaterThanOrEqual(44);
  await touch.close();
});
