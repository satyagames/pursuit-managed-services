import { test, expect, type Page } from '@playwright/test';
import { sharePointFolderPath } from '../deployment-config.js';
import { addQuestionTypeFixture, mockApi } from './fixtures.js';

// Prompt 63, Part B (the owner's answer 1): a ranked question is one ordered list the guest puts in order. Drag a row by its handle (Pointer
// Events, a finger or a mouse), or use its Move up and Move down buttons, or lift it with Space on the handle, move it with the arrows and drop it
// with Space or Enter (Escape puts it back). Position 1 is the top choice; the numbers follow at once; each step is said in a polite live region.
// Tapping an option still ranks it (the first tapped is first). The answer saved is the one the ranked screen always saved: every option once,
// top choice first. The BUILT participant page against the mocked API (fixtures.ts), the "Rank candidates" question of the types fixture.

const appPath = (page: string) => `${sharePointFolderPath}${page}`;

async function openRanked(page: Page) {
  const fixture = await mockApi(page);
  addQuestionTypeFixture(fixture);
  await page.goto(appPath('/index.html#/quiz/section-types?t=track-a'));
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await page.getByRole('button', { name: /Multi A/ }).click();
  await next.click();
  await page.getByRole('button', { name: 'True', exact: true }).click();
  await next.click();
  await page.getByRole('button', { name: 'Very confident' }).click();
  await next.click();
  await expect(page.getByRole('group', { name: 'Rank candidates' })).toBeVisible();
  return fixture;
}

const order = (page: Page) => page.locator('.pms-rank__row').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-option')));
const live = (page: Page) => page.getByTestId('rank-live');
const submit = (page: Page) => page.getByRole('button', { name: 'Submit', exact: true });

test('Move up and Move down: 44 px buttons; the numbers follow; each move is said; the order is saved as the answer', async ({ page }) => {
  const fixture = await openRanked(page);
  expect(await order(page)).toEqual(['rank-one', 'rank-two', 'rank-three']);
  const down = page.getByRole('button', { name: 'Move Candidate A down' });
  const box = (await down.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('button', { name: 'Move Candidate A up' })).toBeDisabled();
  await down.click();
  expect(await order(page)).toEqual(['rank-two', 'rank-one', 'rank-three']);
  await expect(live(page)).toHaveText('Moved Candidate A to position 2 of 3');
  await expect(page.getByRole('button', { name: 'Candidate B, rank 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Candidate A, rank 2' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Candidate C, rank 3' })).toBeVisible();
  await expect(submit(page)).toBeEnabled();
  await submit(page).click();
  await expect(page.getByRole('heading', { name: /Nice work/ })).toBeVisible();
  expect(fixture.saved().find((record) => record.questionId === 'question-ranked')?.answer).toEqual(['rank-two', 'rank-one', 'rank-three']);
});

test('the keyboard: Space lifts, the arrows move, Space drops; Escape puts it back; every step is said', async ({ page }) => {
  await openRanked(page);
  const handle = page.getByRole('button', { name: 'Reorder Candidate C' });
  await handle.focus();
  await page.keyboard.press('Space');
  await expect(live(page)).toHaveText('Candidate C picked up, position 3 of 3. Use the arrow keys to move it, Space to drop, Escape to cancel.');
  await page.keyboard.press('ArrowUp');
  await expect(live(page)).toHaveText('Moved Candidate C to position 2 of 3');
  await page.keyboard.press('ArrowUp');
  expect(await order(page)).toEqual(['rank-three', 'rank-one', 'rank-two']);
  await page.keyboard.press('Escape');
  await expect(live(page)).toHaveText('Move cancelled. Candidate C is back at position 3 of 3');
  expect(await order(page)).toEqual(['rank-one', 'rank-two', 'rank-three']);
  await expect(submit(page), 'a cancelled move ranks nothing').toBeDisabled();
  await expect(page.getByRole('button', { name: 'Reorder Candidate C' })).toBeFocused();

  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(live(page)).toHaveText('Candidate C dropped at position 2 of 3');
  expect(await order(page)).toEqual(['rank-one', 'rank-three', 'rank-two']);
  await expect(page.getByRole('button', { name: 'Candidate C, rank 2' })).toBeVisible();
  await expect(submit(page)).toBeEnabled();
});

test('a drag by the handle (Pointer Events, as a finger or a mouse does it) puts the row where it is let go', async ({ page }) => {
  await openRanked(page);
  const handle = page.getByRole('button', { name: 'Reorder Candidate C' });
  await expect(handle).toHaveCSS('touch-action', 'none');
  await expect(page.locator('.pms-rank__row').first()).not.toHaveCSS('touch-action', 'none');
  const from = (await handle.boundingBox())!;
  const top = (await page.locator('.pms-rank__row').first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 8; step += 1) await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - ((from.y - top.y + 10) * step) / 8);
  await expect(page.locator('.pms-rank__row[data-lifted="true"]')).toHaveCount(1);
  await page.mouse.up();
  expect(await order(page)).toEqual(['rank-three', 'rank-one', 'rank-two']);
  await expect(live(page)).toHaveText('Candidate C dropped at position 1 of 3');
  await expect(page.getByRole('button', { name: 'Candidate C, rank 1' })).toBeVisible();
});

test('tapping still ranks: the first tapped goes first, and a tap on a ranked one takes it out', async ({ page }) => {
  await openRanked(page);
  await page.getByRole('button', { name: 'Candidate C, not ranked' }).click();
  expect(await order(page)).toEqual(['rank-three', 'rank-one', 'rank-two']);
  await page.getByRole('button', { name: 'Candidate A, not ranked' }).click();
  await expect(page.getByRole('button', { name: 'Candidate A, rank 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Candidate C, rank 1' }).click();
  await expect(page.getByRole('button', { name: 'Candidate A, rank 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Candidate C, not ranked' })).toBeVisible();
});
