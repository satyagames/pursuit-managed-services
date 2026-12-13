import { expect, type Locator } from '@playwright/test';

// One way for every spec to drive a dropdown, a date field or a time field (Prompt 58, Phase 2). The admin page and Setup draw their own
// (migration/src/admin/ui/Select.svelte, DatePicker.svelte, TimeSelect.svelte): a button that opens a list or a calendar. These helpers
// press what a person presses; they also still drive a native <select> or <input>, so a spec reads the same whichever the screen has.

const isNative = (field: Locator) => field.evaluate((node) => ['SELECT', 'INPUT'].includes(node.tagName));

/**
 * The field itself, held by its own mark from here on: an open list carries its field's name, and choosing can bring a second field
 * whose label holds the first one's words, so a locator by label alone could come to mean two things half way through.
 */
async function only(target: Locator) {
  const field = target.and(target.page().locator('button, select, input'));
  const mark = `f${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
  await field.evaluate((node, value) => node.setAttribute('data-spec-field', value), mark);
  return target.page().locator(`[data-spec-field="${mark}"]`);
}

/** The open list or calendar a field's button owns. */
const owned = async (field: Locator) => field.page().locator(`[id="${await field.getAttribute('aria-controls')}"]`);

/**
 * Chooses a row of a dropdown: by its value or its exact words (a string, as Playwright's own selectOption takes), or by one of them
 * ({ label } or { value }).
 */
export async function chooseOption(target: Locator, want: string | { label?: string; value?: string }) {
  const field = await only(target);
  if (await isNative(field)) { await field.selectOption(want as string); return; }
  if ((await field.getAttribute('aria-expanded')) !== 'true') await field.click();
  const rows = (await owned(field)).getByRole('option');
  const byValue = (value: string) => rows.and(field.page().locator(`[data-value="${value.replace(/["\\]/g, '\\$&')}"]`));
  const byLabel = (label: string) => rows.filter({ has: field.page().getByText(label, { exact: true }) });
  let row: Locator;
  if (typeof want === 'string') row = (await byValue(want).count()) ? byValue(want) : byLabel(want);
  else row = want.value !== undefined ? byValue(want.value) : byLabel(want.label ?? '');
  await row.first().click();
  await expect(field).toHaveAttribute('aria-expanded', 'false');
}

/** Picks a day (yyyy-mm-dd) in a date field's calendar, turning the months as far as it takes; '' presses Clear. */
export async function pickDate(target: Locator, iso: string) {
  const field = await only(target);
  if (await isNative(field)) { await field.fill(iso); return; }
  if ((await field.getAttribute('aria-expanded')) !== 'true') await field.click();
  const calendar = await owned(field);
  if (!iso) { await calendar.getByRole('button', { name: 'Clear' }).click(); return; }
  const day = calendar.locator(`[data-day="${iso}"]:not(.is-other)`);
  for (let turns = 0; turns < 600 && !(await day.count()); turns += 1) {
    const shown = await calendar.locator('[data-day]:not(.is-other)').first().getAttribute('data-day');
    await calendar.getByRole('button', { name: iso < (shown ?? '') ? 'Previous month' : 'Next month' }).click();
  }
  await day.click();
  await expect(field).toHaveAttribute('aria-expanded', 'false');
}

/** Chooses a time (HH:MM) in a time field's list; '' chooses its "no time" row. */
export async function pickTime(target: Locator, time: string) {
  const field = await only(target);
  if (await isNative(field)) { await field.fill(time); return; }
  await chooseOption(field, { value: time });
}

/** The field holds this value (a select's value, a date as yyyy-mm-dd, a time as HH:MM). */
export async function expectFieldValue(target: Locator, value: string) {
  const field = await only(target);
  if (await isNative(field)) await expect(field).toHaveValue(value);
  else await expect(field).toHaveAttribute('data-value', value);
}

/** The words the field shows for its value (a select's chosen row, a date as the screen writes it). */
export async function expectFieldWords(target: Locator, words: string | RegExp) {
  const field = await only(target);
  if (await field.evaluate((node) => node.tagName === 'SELECT')) await expect(field.locator('option:checked')).toHaveText(words);
  else await expect(field).toHaveText(words);
}

/** The words of every row a dropdown offers, in order (it is opened to read them and closed again). */
export async function optionWords(target: Locator) {
  const field = await only(target);
  if (await isNative(field)) return (await field.locator('option').allTextContents()).map((words) => words.trim());
  const wasOpen = (await field.getAttribute('aria-expanded')) === 'true';
  if (!wasOpen) await field.click();
  const words = (await (await owned(field)).getByRole('option').allTextContents()).map((each) => each.trim());
  if (!wasOpen) await field.press('Escape');
  return words;
}

/** The field's value now (a select's value, a date as yyyy-mm-dd, a time as HH:MM). */
export async function fieldValue(target: Locator) {
  const field = await only(target);
  return (await isNative(field)) ? field.inputValue() : (await field.getAttribute('data-value')) ?? '';
}
