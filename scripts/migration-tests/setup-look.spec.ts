import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { newFake, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';

// Phase 10h, part C: Setup's buttons can be seen. On the real site (PCOE, 14 Oct 2026) the deployer pressed Create, Add an admin and Seed sample
// clients with the keyboard: the primary buttons were white words on no background, the others looked like plain text, and the page was in a serif
// face. setup-main.ts had never imported the token files admin-main.ts imports (tokens.css, fonts-admin.css, admin-tokens.css, now styles/admin/tokens.css), so every rule of
// admin.css that reads a token read nothing. The other specs press buttons by their names, so none of them failed, and axe passes a button that is
// switched off (as the primary ones are when the page opens). This looks at every button the way a person does: each has an edge (a background that
// is not the page's, or a border), and each that can be pressed has words of 4.5:1 or better against what is really behind them. In all three engines.

const shots = fileURLToPath(new URL('../../test-results/setup/', import.meta.url));

type Seen = { name: string; enabled: boolean; edge: boolean; ratio: number; words: string; behind: string; face: string };

/** Every visible button on the page, measured: colours are painted on a canvas and read back, so any way of writing a colour is understood. */
const measure = (page: Page): Promise<Seen[]> => page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  /** A CSS colour as [r, g, b, a], a from 0 to 1. */
  const rgba = (value: string): number[] => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = 'rgba(0, 0, 0, 0)';
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top: number[], below: number[]) => [0, 1, 2].map((index) => top[index] * top[3] + below[index] * (1 - top[3])).concat(1);
  /** What is painted behind an element: every background from the page down to it, laid one over the other on white. */
  const behind = (element: Element | null): number[] => {
    const chain: Element[] = [];
    for (let at = element; at; at = at.parentElement) chain.unshift(at);
    return chain.reduce((below, each) => over(rgba(getComputedStyle(each).backgroundColor), below), [255, 255, 255, 1]);
  };
  const luminance = ([r, g, b]: number[]) => {
    const channel = (value: number) => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const contrast = (a: number[], b: number[]) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const same = (a: number[], b: number[]) => a.slice(0, 3).every((value, index) => Math.abs(value - b[index]) < 3);
  const show = (value: number[]) => `rgb(${value.slice(0, 3).map(Math.round).join(' ')})`;
  return [...document.querySelectorAll('button')].filter((button) => button.getClientRects().length > 0 && getComputedStyle(button).visibility !== 'hidden').map((button) => {
    const style = getComputedStyle(button);
    const page = behind(button.parentElement);
    const own = over(rgba(style.backgroundColor), page);
    const border = rgba(style.borderTopColor);
    const bordered = parseFloat(style.borderTopWidth) >= 1 && style.borderTopStyle !== 'none' && border[3] > 0 && !same(over(border, page), page);
    const filled = rgba(style.backgroundColor)[3] > 0 && !same(own, page);
    const words = over(rgba(style.color), own);
    return {
      name: (button.textContent ?? '').replace(/\s+/g, ' ').trim() || button.getAttribute('aria-label') || '(no name)',
      enabled: !button.disabled, edge: filled || bordered, ratio: Math.round(contrast(words, own) * 100) / 100,
      words: show(words), behind: show(own), face: style.fontFamily,
    };
  });
});

/** The buttons that cannot be seen as buttons, in words: an empty list when every one can. */
const unseen = (found: Seen[]) => found.flatMap((button) => [
  ...(button.edge ? [] : [`"${button.name}" has no edge: no background of its own and no border (words ${button.words} on ${button.behind})`]),
  ...(!button.enabled || button.ratio >= 4.5 ? [] : [`"${button.name}" has words of ${button.ratio}:1 against what is behind them (${button.words} on ${button.behind})`]),
]);

async function openSetup(page: Page, fake: Fake) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

test('every button on Setup can be seen, and every one that can be pressed reads at 4.5:1: a ready site, with an admin to add and a file to import', async ({ page }, info) => {
  await openSetup(page, newFake());
  await expect(page.getByTestId('lists-version')).toContainText('The lists are the version this app needs.');
  // (Seeding and the import are switched on by a clean Check Lists.)
  await page.getByRole('button', { name: 'Check Lists', exact: true }).click();
  await expect(page.getByTestId('lists-status')).toContainText('All list schemas ready.');
  await page.getByLabel('Name', { exact: true }).fill('Casey Example');
  await page.getByLabel('Backup file, or all the parts of one backup').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, data: { clients: [] } })) });
  for (const name of ['Add an admin', 'Seed sample clients', 'Import Missing Records', 'Check Lists', 'Run self-test']) {
    await expect(page.getByRole('button', { name, exact: true }), `${name} can be pressed here`).toBeEnabled();
  }
  const found = await measure(page);
  expect(found.length).toBeGreaterThanOrEqual(8);
  expect(unseen(found)).toEqual([]);
  expect(found.filter((button) => button.name === 'Add an admin' || button.name === 'Seed sample clients').every((button) => button.ratio >= 4.5)).toBe(true);
  expect(found[0].face, 'the page is in Inter, as the admin page is (Prompt 52, D2 resolved)').toMatch(/^"?Inter"?/);
  await page.screenshot({ path: `${shots}look-ready-${info.project.name}.png`, fullPage: true });
});

test('Create can be seen once the plan has something to make', async ({ page }, info) => {
  await openSetup(page, newFake({ without: ['uservisitlogs'] }));
  await page.getByRole('button', { name: 'Show the plan', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Create/ })).toBeEnabled();
  const found = await measure(page);
  expect(found.some((button) => /^Create/.test(button.name) && button.enabled)).toBe(true);
  expect(unseen(found)).toEqual([]);
  await page.screenshot({ path: `${shots}look-plan-${info.project.name}.png`, fullPage: true });
});

// Prompt 56, Phase 6: Setup in the admin's design language ("extended from design": the Dec 11 set has no frame of Setup). The admin's
// buttons and fields (36 px), the workspace's sidebar look for the rail, notices on the design's washes with a mark, and the page's own
// dialog where the browser's question was.
test('Prompt 56: Setup\'s controls are the admin\'s 36 px, its rail marks the open area with the wash, a status is a notice with a mark', async ({ page }, info) => {
  await openSetup(page, newFake());
  await page.getByRole('button', { name: 'Check Lists', exact: true }).click();
  await expect(page.getByTestId('lists-status')).toContainText('All list schemas ready.');
  const sizes = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.setup-shell button, .setup-shell select, .setup-shell input:not([type=checkbox]):not([type=radio]):not([type=file])')]
    .filter((each) => each.getClientRects().length > 0 && !each.closest('.fold__heading'))
    .map((each) => ({ name: (each.textContent || each.getAttribute('aria-label') || each.id || each.tagName).replace(/\s+/g, ' ').trim().slice(0, 40), height: Math.round(each.getBoundingClientRect().height) })));
  expect(sizes.length).toBeGreaterThanOrEqual(12);
  expect(sizes.filter((each) => each.height > 36 || each.height < 32).map((each) => `${each.name}: ${each.height} px`), 'every control is the design\'s 32 to 36 px').toEqual([]);
  const status = page.getByTestId('lists-status');
  await expect(status).toHaveClass(/setup-status--success/);
  await expect(status.locator('svg[data-icon]'), 'a notice has a mark, never colour alone').toHaveCount(1);
  expect(await status.evaluate((element) => getComputedStyle(element).backgroundColor), 'on the success wash').not.toBe('rgba(0, 0, 0, 0)');
  const rail = page.getByRole('navigation', { name: /areas/i });
  const current = rail.locator('[aria-current]');
  await expect(current).toHaveCount(1);
  expect(await current.evaluate((element) => [getComputedStyle(element).backgroundColor, getComputedStyle(element).borderInlineStartWidth]), 'the open area: the wash, no bar at its side').toEqual(['rgb(228, 242, 233)', '0px']);
  await page.screenshot({ path: `${shots}look-design-${info.project.name}.png`, fullPage: true });
});

test('Prompt 56: a question is the page\'s own dialog, saying what will happen; Cancel and Escape change nothing; the browser is never asked', async ({ page }) => {
  const asked: string[] = [];
  page.on('dialog', (dialog) => { asked.push(dialog.message()); void dialog.dismiss(); });
  await openSetup(page, newFake());
  const run = page.getByRole('button', { name: 'Run self-test', exact: true });
  await run.click();
  const dialog = page.getByRole('dialog', { name: 'Run the self-test?' });
  await expect(dialog).toContainText('Run it on the test site only.');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(run).toBeFocused();
  await run.click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('region', { name: /self-test/i })).not.toContainText(/Running|Passed/);
  await run.click();
  await dialog.getByRole('button', { name: 'Run self-test' }).click();
  await expect(page.getByRole('region', { name: /self-test/i })).toContainText(/Passed: \d+ of \d+ steps/);
  expect(asked, 'no browser question').toEqual([]);
});
