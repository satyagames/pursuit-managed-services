import { expect, type Locator, type Page } from '@playwright/test';

// How the Live display's specs reach the page's parts since Prompt 78 made the page the wall: one question at a time, on the page and in full screen
// alike, with a toolbar of two buttons above it. Display options holds the look, Show the wall full screen and the second screen's link
// (admin/LiveDisplayOptions.svelte); Download holds the session's files (admin/ReportExports.svelte, Results' own dialog).

export const display = (page: Page) => page.locator('section.live');
/** "7 answers from 3 iPads · updated 8:20:22 AM", in the wall's heading (Display options says it too, while it is open). */
export const meta = (page: Page) => page.locator('.live__head .live__meta');
/** The wall's heading: the session's title, or its client's name when it has none; "Live results" until the session is read. */
export const wallTitle = (page: Page) => page.locator('.live__title h2');
/** "Kroger's History · Question 1 of 8", over the card. */
export const place = (page: Page) => page.locator('.live__eyebrow');

export async function openOptions(page: Page): Promise<Locator> {
  await page.getByTestId('live-toolbar').getByRole('button', { name: 'Display options' }).click();
  const options = page.getByTestId('display-options');
  await expect(options).toBeVisible();
  return options;
}

/** Display options, then Show the wall full screen; `look` presses Dark or Light on the way. */
export async function enterFullScreen(page: Page, look?: 'Dark' | 'Light') {
  const options = await openOptions(page);
  if (look) await options.getByRole('group', { name: 'Wall' }).getByRole('button', { name: look }).click();
  await options.getByRole('button', { name: 'Show the wall full screen' }).click();
  await expect(display(page)).toHaveAttribute('data-presenting', 'true');
}

export async function openDownload(page: Page): Promise<Locator> {
  await page.getByTestId('live-toolbar').getByRole('button', { name: 'Download' }).click();
  const downloads = page.getByTestId('downloads');
  await expect(downloads).toBeVisible();
  return downloads;
}

/** How many questions the wall goes through, from the place over its card. */
export async function questionCount(page: Page): Promise<number> {
  await expect(place(page)).toContainText(/Question \d+ of \d+/);
  return Number(/Question \d+ of (\d+)/.exec((await place(page).textContent()) ?? '')![1]);
}

/** Goes through every question with Next, from the first and round to it again, and hands each to `visit` with its activity's title. */
export async function eachQuestion(page: Page, visit: (at: number, activity: string) => Promise<void>) {
  const count = await questionCount(page);
  for (let at = 1; at <= count; at += 1) {
    await expect(place(page)).toContainText(`Question ${at} of ${count}`);
    await visit(at, ((await place(page).textContent()) ?? '').split(' · Question ')[0]);
    await page.getByRole('button', { name: 'Next question' }).click();
  }
  await expect(place(page)).toContainText(`Question 1 of ${count}`);
}

/** Presses Next until the question on the wall is the one with this id, and hands back its card. */
export async function goToQuestionId(page: Page, id: string): Promise<Locator> {
  const card = page.locator('section.live .result-card');
  for (let left = await questionCount(page); left > 0; left -= 1) {
    if ((await card.getAttribute('data-question')) === id) break;
    await page.getByRole('button', { name: 'Next question' }).click();
  }
  await expect(card, 'the wall has this question').toHaveAttribute('data-question', id);
  return card;
}

/** Presses Next until the question on the wall is this one. */
export async function goToQuestion(page: Page, prompt: string) {
  const shown = page.locator('.result-card__prompt');
  for (let left = await questionCount(page); left > 0; left -= 1) {
    if ((await shown.textContent())?.trim() === prompt) return;
    await page.getByRole('button', { name: 'Next question' }).click();
  }
  await expect(shown, 'the wall has this question').toHaveText(prompt);
}
