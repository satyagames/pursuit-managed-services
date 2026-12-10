import { expect, test, type Page } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { axeCheck, describeFindings } from './a11y-support.js';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';

// Phase 16, Part 3, in the BUILT admin page against the mocked SharePoint REST: in Content, Edit opened the question's editor inside its own row.
// Prompt 52 (v2 design page 30): the editor is the Add question / Edit question drawer, a modal beside the list. What Phase 16 pinned is kept as
// the drawer does it: one editor at a time (the drawer is modal); focus goes to the Question field and back to Edit; closing with unsaved changes
// asks once; Escape closes; Save and Cancel stay in reach in a tall editor; a question deleted by someone else is said in words. How a question is
// SAVED is unchanged (admin-content.spec.ts, test-admin-content.js).

const PIN = '2468';
const SECTION = 'sec-trivia';
const MANY = 12;

/** Kroger's trivia activity with twelve questions of its own (a long list), the tenth with eight picture tiles. */
async function site() {
  const fake = newFake();
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: sha256Hex(PIN) });
  await onSite(fake, async (ds) => {
    await seedPack(ds, samplePack());
    const ids: string[] = [];
    for (let index = 1; index <= MANY; index += 1) {
      const tiles = index === 10;
      const question = await ds.createQuestion({ id: `q-many-${index}`, sectionId: SECTION, type: 'single-select', prompt: `Question number ${index}`, optionIds: [], order: index, ...(tiles ? { layout: 'image-grid' } : {}) }) as { id: string };
      const options: string[] = [];
      for (let at = 1; at <= (tiles ? 8 : 2); at += 1) {
        const option = await ds.createOption({ id: `o-many-${index}-${at}`, questionId: question.id, label: `Answer ${index}.${at}`, value: `a${at}`, correct: null, ...(tiles ? { imageUrl: `https://img.test/${index}-${at}.png` } : {}) }) as { id: string };
        options.push(option.id);
      }
      await ds.updateQuestion(question.id, { optionIds: options });
      ids.push(question.id);
    }
    await ds.updateSection(SECTION, { questionIds: ids });
  });
  return fake;
}

async function openContent(page: Page, fake: Fake) {
  await page.route('https://img.test/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="#0B648F"/></svg>' }));
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}#clients/kroger/activities`); // (Prompt 45: Kroger's Activities, by its address)
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.locator('#workspace-heading')).toHaveText('Kroger');
  await page.locator(`[data-activity="${SECTION}"] .acts__select`).click();
  await expect(rowOf(page, MANY)).toBeVisible();
}
const rowOf = (page: Page, index: number) => page.locator(`.questions li[data-question="q-many-${index}"]`);
const editOf = (page: Page, index: number) => rowOf(page, index).getByRole('button', { name: `Edit question ${index}`, exact: true });
const drawer = (page: Page) => page.getByTestId('question-drawer');
const editors = (page: Page) => drawer(page).locator('.content-editor');
const question = (page: Page) => drawer(page).getByLabel('Question', { exact: true });
const saveButton = (page: Page) => drawer(page).getByRole('button', { name: 'Save question', exact: true });
const discard = (page: Page) => page.getByRole('dialog', { name: 'Discard your changes to this question?' });

test('Edit opens the question drawer on that question, with focus on the Question field; Cancel gives focus back to Edit (Phase 16; Prompt 52)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const fake = await site();
  await openContent(page, fake);
  // (The tenth of twelve: below the fold of a laptop screen, and the tallest editor, with eight picture tiles.)
  await editOf(page, 10).click();
  await expect(drawer(page)).toBeVisible();
  await expect(editors(page)).toHaveCount(1);
  await expect(drawer(page).getByRole('heading', { name: 'Edit question', level: 2 })).toBeVisible();
  await expect(editOf(page, 10)).toHaveAttribute('aria-expanded', 'true');
  await expect(editOf(page, 9)).toHaveAttribute('aria-expanded', 'false');
  await expect(question(page)).toBeFocused();
  await expect(question(page)).toHaveValue('Question number 10');
  // The list stays as it was behind the drawer.
  await expect(page.locator('.questions li[data-question] .questions__prompt')).toHaveCount(MANY);
  await expect(rowOf(page, 10).locator('.questions__prompt')).toHaveText('Question number 10');
  await drawer(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(drawer(page)).toHaveCount(0);
  await expect(editOf(page, 10)).toBeFocused();
  await expect(editOf(page, 10)).toHaveAttribute('aria-expanded', 'false');
});

test('Save keeps the change, closes the drawer and puts focus back on its Edit (Phase 16; Prompt 52)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const fake = await site();
  await openContent(page, fake);
  await editOf(page, 1).click();
  await expect(question(page)).toBeFocused();
  await question(page).fill('Question number 1, revised');
  await expect(drawer(page).getByTestId('question-status')).toHaveText('Unsaved changes');
  await saveButton(page).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(drawer(page)).toHaveCount(0);
  await expect(rowOf(page, 1).locator('.questions__prompt')).toHaveText('Question number 1, revised');
  await expect(editOf(page, 1)).toBeFocused();
  expect(fake.item('questions', 'q-many-1')!.Prompt).toBe('Question number 1, revised');
});

test('one editor at a time: the drawer is modal; closing one with changes asks once (keep editing, or discard) (Phase 16; Prompt 52)', async ({ page }) => {
  const fake = await site();
  await openContent(page, fake);
  await editOf(page, 2).click();
  await expect(question(page)).toHaveValue('Question number 2');
  // (A clean one closes at once, and the next opens.)
  await drawer(page).getByRole('button', { name: 'Close Edit question' }).click();
  await expect(drawer(page)).toHaveCount(0);
  await editOf(page, 3).click();
  await expect(editors(page)).toHaveCount(1);
  await expect(question(page)).toHaveValue('Question number 3');
  await question(page).fill('Typed and not saved');
  await drawer(page).getByRole('button', { name: 'Close Edit question' }).click();
  await expect(discard(page)).toBeVisible();
  await expect(discard(page).getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await discard(page).getByRole('button', { name: 'Keep editing' }).click();
  await expect(question(page)).toHaveValue('Typed and not saved');
  await expect(question(page)).toBeFocused();
  await drawer(page).getByRole('button', { name: 'Close Edit question' }).click();
  await discard(page).getByRole('button', { name: 'Discard changes' }).click();
  await expect(drawer(page)).toHaveCount(0);
  expect(fake.item('questions', 'q-many-3')!.Prompt, 'nothing was saved').toBe('Question number 3');
  await expect(editOf(page, 3)).toBeFocused();
});

test('Escape closes a clean drawer, and asks about one with changes; Add question adds at the end of the list (Phase 16; Prompt 52)', async ({ page }) => {
  const fake = await site();
  await openContent(page, fake);
  await editOf(page, 5).click();
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await expect(editOf(page, 5)).toBeFocused();
  await editOf(page, 5).click();
  await question(page).fill('Changed');
  await page.keyboard.press('Escape');
  await expect(discard(page)).toBeVisible();
  await discard(page).getByRole('button', { name: 'Discard changes' }).click();
  await expect(drawer(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Add question' }).click();
  await expect(drawer(page).getByRole('heading', { name: 'Add question', level: 2 })).toBeVisible();
  await expect(question(page)).toBeFocused();
  await question(page).fill('A brand new question');
  await drawer(page).getByLabel('Option 1 text').fill('Yes');
  await drawer(page).getByLabel('Option 2 text').fill('No');
  await saveButton(page).click();
  await expect(drawer(page)).toHaveCount(0);
  const last = page.locator('.questions li.questions__row').last();
  await expect(last.locator('.questions__prompt')).toHaveText('A brand new question');
  await expect(last.getByRole('button', { name: `Edit question ${MANY + 1}`, exact: true })).toBeFocused();
});

test('a question deleted by someone else while it is open: said in words, the drawer closes, and the typed text is offered back (Phase 16)', async ({ page }) => {
  const fake = await site();
  await openContent(page, fake);
  await editOf(page, 6).click();
  await question(page).fill('My careful wording');
  // Another admin deletes it.
  await onSite(fake, async (ds) => {
    const section = await ds.getSection(SECTION) as { questionIds: string[] };
    await ds.updateSection(SECTION, { questionIds: section.questionIds.filter((id) => id !== 'q-many-6') });
    await ds.deleteQuestion('q-many-6');
    for (const id of ['o-many-6-1', 'o-many-6-2']) await ds.deleteOption(id);
  });
  await saveButton(page).click();
  await expect(page.getByTestId('question-gone')).toContainText('This question was deleted by someone else while you were editing it, so your changes were not saved. You wrote: "My careful wording"');
  await expect(drawer(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Add it as a new question' }).click();
  await expect(drawer(page).getByRole('heading', { name: 'Add question', level: 2 })).toBeVisible();
  await expect(question(page)).toHaveValue('My careful wording');
});

for (const size of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }, { width: 1366, height: 768 }]) {
  test(`a tall editor (eight picture tiles) keeps Save and Cancel in reach at ${size.width} x ${size.height} (Phase 16; Prompt 52)`, async ({ page }) => {
    await page.setViewportSize(size);
    const fake = await site();
    await openContent(page, fake);
    await editOf(page, 10).click();
    await expect(drawer(page).getByLabel(/picture address/)).toHaveCount(8);
    const height = await editors(page).evaluate((element) => element.getBoundingClientRect().height);
    expect(height, 'taller than the window').toBeGreaterThan(size.height);
    // Wherever the person is in the editor, the buttons are on the screen. (Prompt 52, D7: the admin's buttons are the design's 36 px.)
    for (const label of ['Option 1 picture address', 'Option 5 picture address', 'Option 8 picture address']) {
      await drawer(page).getByLabel(label).scrollIntoViewIfNeeded();
      for (const name of ['Save question', 'Cancel']) {
        const box = await editors(page).getByRole('button', { name, exact: true }).boundingBox();
        expect(box && box.y >= 0 && box.y + box.height <= size.height + 1, `${name} is on the screen near ${label}`).toBe(true);
        expect(box!.height).toBeGreaterThanOrEqual(32);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll').toBe(true);
  });
}

test('keyboard only: Edit, type, Save, and the drawer passes axe (Phase 16; Prompt 52)', async ({ page }) => {
  const fake = await site();
  await openContent(page, fake);
  await editOf(page, 2).focus();
  await page.keyboard.press('Enter');
  await expect(question(page)).toBeFocused();
  await page.keyboard.type(' (keyboard)');
  if (test.info().project.name === 'chromium') {
    const { findings } = await axeCheck(page, 'Content: a question in the drawer');
    expect(findings, describeFindings(findings)).toEqual([]);
  }
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(question(page)).toBeFocused();
  await saveButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(drawer(page)).toHaveCount(0);
  await expect(rowOf(page, 2).locator('.questions__prompt')).toHaveText('Question number 2 (keyboard)');
  await expect(editOf(page, 2)).toBeFocused();
});
