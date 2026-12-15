import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CRITERIA } from '../../migration/src/lib/admin/aop-editor.js';
import { activityTools, ds, openAdmin, pickClient, startLocal, stopLocal, type Local } from './admin-local.js';

// Prompt 61: Clients > a client > Activities > Preview on an Art of the Possible activity shows the rating grid as a guest sees it (the owner's photos
// of 14 Dec 2026 showed the intro heading, Back and Next, and nothing between: the admin build put an empty stand-in in the grid's place). Read-only:
// the boxes answer to the hand and nothing is written. Like Domino's on the real site: 13 sub-processes by the five criteria, 106 people in scope.
// In the BUILT admin page against the local server, Chromium.

const pictures = fileURLToPath(new URL('../../test-results/aop-preview/', import.meta.url));
const SECTION = 'sec-dominos-aop';
const PROMPT = 'Rate each sub-process on five criteria';
const ROWS: [string, number][] = [
  ['Corp accounting – GL', 12], ['Franchise finance', 9], ['National admin', 8], ['Accounts payable', 14], ['Accounts receivable', 10], ['Payroll', 6],
  ['Treasury', 4], ['Tax', 5], ['Fixed assets', 3], ['Financial planning', 11], ['Store audit', 9], ['Supplier onboarding', 7], ['Expense reports', 8],
];
const CRITERIA = DEFAULT_CRITERIA.map((criterion, at) => ({ id: `c-${String(at + 1).repeat(6)}`, ...criterion }));

let local: Local;
test.beforeEach(async () => { local = await startLocal(); await mkdir(pictures, { recursive: true }); });
test.afterEach(async () => { await stopLocal(local); });

/** Domino's gets an activity of its own: the grid, then a second question, so Back and Next have somewhere to go. Not live. */
async function aopActivity() {
  const optionIds: string[] = [];
  for (const [at, [label, people]] of ROWS.entries()) {
    const id = `o-dom-aop-${at + 1}`;
    await ds.createOption({ id, questionId: 'q-dom-aop', ...ds.matrixRowFields({ label, people: String(people) }) });
    optionIds.push(id);
  }
  await ds.createQuestion({ id: 'q-dom-aop', sectionId: SECTION, type: 'art-of-the-possible', prompt: PROMPT, optionIds, order: 1, criteria: CRITERIA });
  await ds.createOption({ id: 'o-dom-next-1', questionId: 'q-dom-next', label: 'Finance first', value: 'Finance first', correct: null });
  await ds.createOption({ id: 'o-dom-next-2', questionId: 'q-dom-next', label: 'Stores first', value: 'Stores first', correct: null });
  await ds.createQuestion({ id: 'q-dom-next', sectionId: SECTION, type: 'single-select', prompt: 'Where would you start?', optionIds: ['o-dom-next-1', 'o-dom-next-2'], order: 2 });
  await ds.createSection({ id: SECTION, title: 'The Art of Possibility', order: 9, enabled: false, industryTags: [], questionIds: ['q-dom-aop', 'q-dom-next'], clientId: 'c-dominos', description: '' });
}

const dialogOf = (page: Page) => page.locator('dialog.preview-dialog');
const frameOf = (page: Page) => page.locator('.preview__frame');
/** Every request the page sent that is not a read. */
const writes = (requests: string[]) => requests.filter((line) => !/^(GET|HEAD) /.test(line));

async function openPreview(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  const requests = await openAdmin(page, local, 'Content');
  await pickClient(page, "Domino's");
  await (await activityTools(page, SECTION)).getByRole('button', { name: 'Preview The Art of Possibility' }).click();
  await expect(dialogOf(page)).toBeVisible();
  await expect(frameOf(page).getByRole('heading', { name: PROMPT })).toBeVisible();
  return requests;
}

test('Preview on an Art of the Possible activity draws the rating grid as a guest sees it, writes nothing, and walks, scrolls and closes as any preview does', async ({ page }) => {
  await aopActivity();
  const requests = await openPreview(page, { width: 1280, height: 720 });
  const opened = requests.length;
  const frame = frameOf(page);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${pictures}preview-1280x720.png` });

  // The grid, as a guest sees it: the heading, a row for each sub-process, a column for each criterion, the level words, every box named.
  const grid = frame.getByTestId('matrix');
  await expect(grid, 'the rating grid is drawn in the preview').toBeVisible();
  await expect(frame.getByRole('button', { name: 'All at once' })).toHaveAttribute('aria-pressed', 'true'); // a laptop starts in the grid
  for (const [label] of ROWS) await expect(frame.getByRole('rowheader', { name: label })).toBeVisible();
  for (const criterion of CRITERIA) await expect(frame.getByRole('columnheader', { name: criterion.label })).toBeAttached();
  await expect(frame.getByTestId('matrix-legend')).toHaveText(/Low\s*Medium\s*High/);
  await expect(frame.getByText('Colour shows the rating, not good or bad.')).toBeVisible();
  const cells = frame.locator('.matrix-cell');
  await expect(cells).toHaveCount(ROWS.length * CRITERIA.length);
  const names = await cells.evaluateAll((boxes) => boxes.map((box) => box.getAttribute('aria-label') ?? ''));
  expect(names.filter((name) => !/^.+, .+: not rated$/.test(name)), 'every box carries its sub-process, its criterion and its state').toEqual([]);
  await expect(frame.getByRole('progressbar', { name: 'Your progress' })).toHaveAttribute('aria-valuetext', `0 of ${ROWS.length * CRITERIA.length} boxes`);

  // Its own styles reach it inside the shadow root: the white card (aop-level-tokens.css's well), and the level colours once a box is rated (below).
  expect(await grid.evaluate((card) => getComputedStyle(card).backgroundColor)).toBe('rgb(255, 255, 255)');
  // The guest's laptop gives the grid the full stage (AppShell's 'full', from stageRequest): so does the preview, and nothing pokes out of the card.
  const card = (await grid.boundingBox())!;
  const more = (await frame.getByRole('button', { name: 'More choices' }).boundingBox())!;
  expect(more.x + more.width, '"More choices" is inside the white card').toBeLessThanOrEqual(card.x + card.width);
  expect(await frame.locator('.matrix-well').evaluate((well) => well.scrollWidth - well.clientWidth), 'the grid needs no sideways scroll').toBe(0);

  // The boxes answer to the hand: a tap opens the levels, a choice shows on the box. Nothing is written.
  await frame.getByRole('button', { name: `${ROWS[0][0]}, ${CRITERIA[0].label}: not rated` }).click();
  const menu = frame.getByRole('menu');
  await expect(menu.getByRole('menuitemradio')).toHaveText([/Low/, /Medium/, /High/]);
  // Escape closes the levels first, as on a guest's iPad, and leaves the preview open.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(dialogOf(page)).toBeVisible();
  await frame.getByRole('button', { name: `${ROWS[0][0]}, ${CRITERIA[0].label}: not rated` }).click();
  await menu.getByRole('menuitemradio', { name: 'High' }).click();
  const rated = frame.getByRole('button', { name: `${ROWS[0][0]}, ${CRITERIA[0].label}: High` });
  await expect(rated).toBeVisible();
  await expect(rated, "High's colour, from aop-level-tokens.css (after its fade)").toHaveCSS('background-color', 'rgb(61, 187, 94)');
  await expect(frame.getByRole('progressbar', { name: 'Your progress' })).toHaveAttribute('aria-valuetext', `1 of ${ROWS.length * CRITERIA.length} boxes`);
  // A press elsewhere in the screen closes the levels, as on a guest's page; a criterion's note and More choices open and close.
  await frame.getByRole('button', { name: `${ROWS[1][0]}, ${CRITERIA[1].label}: not rated` }).click();
  await expect(menu).toBeVisible();
  await frame.getByText('Tap a box and choose Low, Medium or High.').click();
  await expect(menu).toHaveCount(0);
  await frame.getByRole('button', { name: `About ${CRITERIA[0].label}` }).click();
  await expect(frame.getByTestId('matrix-about')).toContainText(CRITERIA[0].hint);
  await frame.getByRole('button', { name: `About ${CRITERIA[0].label}` }).click();
  await expect(frame.getByTestId('matrix-about')).toHaveCount(0);
  await frame.getByRole('button', { name: 'More choices' }).click();
  await expect(frame.getByRole('button', { name: 'Clear all' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(frame.getByRole('button', { name: 'Clear all' })).toHaveCount(0);
  await expect(dialogOf(page)).toBeVisible();

  // axe, on the open preview.
  const axe = await new AxeBuilder({ page }).include('dialog.preview-dialog').analyze();
  expect(axe.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);

  // A tall grid scrolls inside the dialog; Close and Go live stay on screen; Back and Next are at the foot of the scroll.
  expect(await frame.evaluate((element) => element.scrollHeight > element.clientHeight), 'the grid is taller than the frame and scrolls in it').toBe(true);
  for (const name of ['Close', 'Go live']) await expect(dialogOf(page).getByRole('button', { name, exact: true })).toBeInViewport();
  // Scrolled to the last row, the progress strip is still pinned at the top of the frame, as it is at the top of a guest's screen.
  const last = frame.getByRole('button', { name: `${ROWS.at(-1)![0]}, ${CRITERIA.at(-1)!.label}: not rated` });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await expect(frame.getByRole('progressbar', { name: 'Your progress' })).toBeInViewport();
  await page.screenshot({ path: `${pictures}preview-1280x720-scrolled.png` });
  const next = frame.getByRole('button', { name: 'Next', exact: true });
  await next.scrollIntoViewIfNeeded();
  await expect(next).toBeInViewport();
  await expect(frame.getByRole('button', { name: 'Back', exact: true })).toBeDisabled();
  await next.click();
  await expect(frame.getByRole('heading', { name: 'Where would you start?' })).toBeVisible();
  await expect(frame.getByTestId('matrix')).toHaveCount(0);
  await frame.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(frame.getByTestId('matrix')).toBeVisible();

  // One at a time is there too, with its level words.
  await frame.getByRole('button', { name: 'One at a time' }).click();
  await expect(frame.getByTestId('matrix-card')).toContainText(ROWS[0][0]);
  await expect(frame.getByTestId('matrix-card').getByRole('button', { name: 'Medium' }).first()).toBeVisible();
  await frame.getByRole('button', { name: 'All at once' }).click();

  expect(writes(requests.slice(opened)), 'the preview writes nothing').toEqual([]);

  // Escape closes the preview; so does Close.
  await page.keyboard.press('Escape');
  await expect(dialogOf(page)).toHaveCount(0);
  await (await activityTools(page, SECTION)).getByRole('button', { name: 'Preview The Art of Possibility' }).click();
  await expect(frame.getByTestId('matrix')).toBeVisible();
  // A new preview starts empty: nothing of the last one was kept.
  await expect(frame.getByRole('progressbar', { name: 'Your progress' })).toHaveAttribute('aria-valuetext', `0 of ${ROWS.length * CRITERIA.length} boxes`);
  await dialogOf(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialogOf(page)).toHaveCount(0);
  expect(writes(requests.slice(opened)), 'opening it again wrote nothing either').toEqual([]);
  expect(await ds.getSection(SECTION)).toMatchObject({ enabled: false });
});

test('at 1440 x 900 the 13 by 5 grid fits the dialog with no sideways scroll, and Close and Go live stay in reach', async ({ page }) => {
  await aopActivity();
  await openPreview(page, { width: 1440, height: 900 });
  const frame = frameOf(page);
  await expect(frame.getByTestId('matrix'), 'the rating grid is drawn in the preview').toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${pictures}preview-1440x900.png` });
  const sideways = await frame.evaluate((element) => {
    const root = element.shadowRoot!;
    const well = root.querySelector<HTMLElement>('.matrix-well')!;
    return { frame: element.scrollWidth - element.clientWidth, well: well.scrollWidth - well.clientWidth };
  });
  expect(sideways, 'neither the frame nor the grid scrolls sideways').toEqual({ frame: 0, well: 0 });
  for (const name of ['Close', 'Go live']) await expect(dialogOf(page).getByRole('button', { name, exact: true })).toBeInViewport();
  await frame.getByRole('button', { name: `${ROWS.at(-1)![0]}, ${CRITERIA.at(-1)!.label}: not rated` }).scrollIntoViewIfNeeded();
  await expect(frame.getByRole('button', { name: `${ROWS.at(-1)![0]}, ${CRITERIA.at(-1)!.label}: not rated` })).toBeInViewport();
});

// Phase 3 (the owner's photos): in the Edit question panel the criterion and sub-process names showed about 12 characters ("Strateg", "Corp accounti")
// and the hint was cut at the panel's edge. Layout only: the names get the room (the People field is narrow), grow with the panel, and carry the
// whole name as a title tip.
test('the Edit question panel shows a 25-character criterion name and sub-process name whole, and nothing in it is cut at its edge', async ({ page }) => {
  await aopActivity();
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAdmin(page, local, 'Content');
  await pickClient(page, "Domino's");
  await (await activityTools(page, SECTION)).locator('.questions__row').filter({ hasText: PROMPT }).getByRole('button', { name: /^Edit question/ }).click();
  const drawer = page.getByTestId('question-drawer');
  await expect(drawer.getByTestId('matrix-criteria')).toBeVisible();
  const criterion = drawer.getByRole('textbox', { name: 'Criterion 1 name' });
  const row = drawer.getByRole('textbox', { name: 'Sub-process 1 name' });
  const LONG_CRITERION = 'Outsourcing suitabilities';
  const LONG_ROW = 'Corporate accounting - GL';
  expect([LONG_CRITERION.length, LONG_ROW.length]).toEqual([25, 25]);
  await criterion.fill(LONG_CRITERION);
  await row.fill(LONG_ROW);
  await page.evaluate(() => document.fonts.ready);
  await drawer.getByTestId('matrix-criteria').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${pictures}editor-criteria.png` });
  /** Every name field whose text runs past its box. */
  const cut = (selector: string) => drawer.locator(selector).evaluateAll((fields) => fields
    .map((field) => field as HTMLInputElement)
    .filter((field) => field.scrollWidth > field.clientWidth + 1)
    .map((field) => `${field.getAttribute('aria-label')}: "${field.value}" in ${field.clientWidth} px`));
  expect(await cut('input[aria-label$=" name"]'), 'every criterion and sub-process name is readable whole').toEqual([]);
  // The whole name, as a title tip, for one longer than the field can ever be (the limits allow more than fits).
  await expect(criterion).toHaveAttribute('title', LONG_CRITERION);
  await expect(row).toHaveAttribute('title', LONG_ROW);
  // Nothing in the panel runs past its edge: the hint fields end inside it.
  const panel = (await drawer.getByTestId('matrix-criteria').boundingBox())!;
  for (const hint of await drawer.getByRole('textbox', { name: /what High means/ }).all()) {
    const box = (await hint.boundingBox())!;
    expect(box.x + box.width, 'the hint field ends inside the panel').toBeLessThanOrEqual(panel.x + panel.width + 0.5);
  }
  // Nothing is cut sideways: no field's words (a direction's 'Counts against' included) and no part of the panel (what is hidden for screen readers aside).
  expect(await drawer.evaluate((element) => [...element.querySelectorAll<HTMLElement>('*')].filter((node) => !node.closest('.sr-only') && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== 'visible' && !(node instanceof HTMLInputElement) && !(node instanceof HTMLTextAreaElement)).map((node) => `${node.className}: ${node.textContent?.trim().slice(0, 24)}`)), 'nothing in the panel is cut sideways').toEqual([]);
  // The People field still shows a four-figure number whole.
  const people = drawer.getByRole('textbox', { name: 'Sub-process 1: people (FTE)' });
  await people.fill('1,200.5');
  expect(await people.evaluate((field) => (field as HTMLInputElement).scrollWidth <= (field as HTMLInputElement).clientWidth + 1)).toBe(true);
  await drawer.getByTestId('matrix-rows').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${pictures}editor-rows.png` });
  const axe = await new AxeBuilder({ page }).include('[data-testid="question-drawer"]').analyze();
  expect(axe.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
});
