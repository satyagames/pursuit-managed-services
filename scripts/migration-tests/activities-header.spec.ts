import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { chooseTab, openAdmin, pickClient, shoot, shots, startLocal, stopLocal, type Local } from './admin-local.js';

// Prompt 63, A1 (the 15 Dec design, pages 22, 23 and 28): "Copy from existing client" is in the Activities header at the top right, beside the
// SESSION picker and before Add activity, above the Activity order and Questions cards; the bar under the cards keeps "Save to client template"
// only. At a laptop's widths (1,024, 1,280 and 1,440 px) the header wraps without anything overlapping. The BUILT admin page against the local
// server. Pictures go to test-results/admin/activities-header-<width>.png.

let local: Local | undefined;
test.beforeEach(async () => { local = await startLocal(); await mkdir(shots, { recursive: true }); });
test.afterEach(async () => { await stopLocal(local); local = undefined; });

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

for (const width of [1024, 1280, 1440] as const) {
  test(`at ${width}: the button is in the header beside the SESSION picker, above the cards, and nothing overlaps`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAdmin(page, local!);
    await chooseTab(page, 'Clients');
    await pickClient(page, 'Kroger');
    const copy = page.getByRole('button', { name: 'Copy from existing client', exact: true });
    await expect(copy).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy from another client...' })).toHaveCount(0);
    await expect(page.locator('.acts__head .acts__tools')).toContainText('Copy from existing client');
    await expect(page.locator('.acts__foot')).not.toContainText('Copy from');
    // (The client template is open here, so the bar has nothing of its own: Save to client template is a session's.)
    await expect(page.locator('.acts__foot-tools button')).toHaveCount(0);

    const picker = await box(page, '#acts-session');
    const button = (await copy.boundingBox())!;
    const cards = await box(page, '.acts__layout');
    const words = await box(page, '.acts__words');
    expect(button.x, 'after the picker').toBeGreaterThan(picker.x);
    expect(button.y + button.height, 'above the cards').toBeLessThanOrEqual(cards.y);
    // (The picker's own trigger button sits inside .acts__pick, so the header's buttons are its direct ones.)
    const tools = await page.locator('.acts__tools > button, .acts__tools > .acts__pick').all();
    const boxes = [words, ...await Promise.all(tools.map(async (tool) => (await tool.boundingBox())!))];
    for (let a = 0; a < boxes.length; a += 1) for (let b = a + 1; b < boxes.length; b += 1) expect(overlap(boxes[a], boxes[b]), `at ${width}: ${a} and ${b} overlap`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll').toBe(true);
    await expect(copy).toHaveCSS('height', '36px');
    await shoot(page, `activities-header-${width}`, { full: false });
  });
}

test('the button opens the copy dialog, titled as the owner said, with its X; the dialog closes from the X', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAdmin(page, local!);
  await chooseTab(page, 'Clients');
  await pickClient(page, 'Kroger');
  await page.getByRole('button', { name: 'Copy from existing client', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy activities from another client' });
  await expect(dialog).toBeVisible();
  // (The X is for a pointer: the dialog's own Close and Escape are the keyboard's and the screen reader's, so there is one Close, not two.)
  const x = dialog.locator('.modal__close');
  await expect(x).toBeVisible();
  await expect(x).toHaveAttribute('tabindex', '-1');
  await expect(x).toHaveAttribute('aria-hidden', 'true');
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true }), 'the dialog keeps its own way out').toBeVisible();
  await x.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy from existing client', exact: true })).toBeFocused();
});
