import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { addActivity, ds, openAdmin, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { wallBrandOf, wallTokens } from '../../migration/src/lib/brand/wall-brand.js';
import { contrastRatio } from '../../migration/src/lib/brand/theme.js';
import { copyIdFor } from '../../migration/src/lib/data/content-copy.js';

// Prompt 79: the Live display's wall, as the owner saw it on the real site (23 Dec 2026): the controls drawn over the stat band, the question card
// clipped to a strip, the admin page's grey ground instead of the wall, and small type for a room. Run with the built pages:
//   npm run build:svelte:release && npx playwright test --config migration/playwright.config.ts live-wall-79 --project=chromium
// The screenshots of each run go to .local/79/ (git-ignored): WALL_SHOTS=before for the first run, after for the second.

const own = (id: string, sessionId = `kroger-${today}`) => copyIdFor(id, sessionId);
const SHOTS = fileURLToPath(new URL('../../.local/79/', import.meta.url));
const SHOT = process.env.WALL_SHOTS ?? 'after';

/** The three sizes the wall is held to: a laptop, a 1080p room screen, and an iPad held landscape. */
const SIZES = [
  { width: 1366, height: 768, name: '1366x768' },
  { width: 1920, height: 1080, name: '1920x1080' },
  { width: 1024, height: 768, name: 'ipad-landscape-1024x768' },
] as const;

let local: Local;
test.beforeEach(async () => { local = await startLocal(); });
test.afterEach(async () => { await stopLocal(local); });

const rgb = (colour: string) => `rgb(${[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)).join(', ')})`;
const hex = (colour: string) => `#${colour.match(/\d+/g)!.slice(0, 3).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;

/** Kroger live with one iPad's answers, and two more questions of other kinds (a ranking, written answers). */
async function liveKroger(): Promise<string> {
  const { session } = await ds.activateClient('c-kroger', today);
  const extraId = await addActivity('c-kroger', {
    title: 'Live extras',
    questions: [
      { prompt: 'Rank what mattered most', type: 'ranked-voting', options: [['Speed', null], ['Quality', null], ['Price', null]] },
      { prompt: 'What would you change?', type: 'open-text-feedback', options: [] },
    ],
  });
  await ds.updateSession(session.id, { sectionIds: [...(session.sectionIds ?? []), extraId] });
  const track = await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger');
  await ds.saveParticipantResponses({
    trackId: track.id, sessionId: session.id, clientId: 'c-kroger',
    responses: [
      { questionId: own('q-trivia-1'), answer: own('o-trivia-1-b'), firstAnswer: own('o-trivia-1-b'), attempts: 1, correct: null, answeredAt: new Date().toISOString() },
      { questionId: `${extraId}-q0`, answer: [`${extraId}-q0-o2`, `${extraId}-q0-o0`, `${extraId}-q0-o1`], firstAnswer: [`${extraId}-q0-o2`, `${extraId}-q0-o0`, `${extraId}-q0-o1`], attempts: 1, correct: null, answeredAt: new Date().toISOString() },
      { questionId: `${extraId}-q1`, answer: 'Faster check-in', firstAnswer: 'Faster check-in', attempts: 1, correct: null, answeredAt: new Date().toISOString() },
      { questionId: own('q-trivia-2'), answer: own('o-trivia-2-a'), firstAnswer: own('o-trivia-2-a'), attempts: 1, correct: null, answeredAt: new Date().toISOString() },
    ],
  });
  return session.id;
}

/** The wall of the session, on the admin page: the wall's own address, read after the PIN, as a tab opened from "Open the wall in a new tab" is. */
async function openWall(page: Page, sessionId: string) {
  await openAdmin(page, local);
  await page.evaluate((hash) => { window.location.hash = hash; }, `#live-display/${sessionId}/wall`);
  await expect(page.getByTestId('wall-figures')).toBeVisible();
}

type Box = { x: number; y: number; right: number; bottom: number; height: number } | null;
/** Whether two boxes share any area (a touching edge is not an overlap). */
const overlaps = (a: Box, b: Box) => Boolean(a && b && a.x < b.right - 0.5 && b.x < a.right - 0.5 && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5);

/** The boxes the layout rules are about, read from the page in one call. */
const layoutOf = (page: Page) => page.evaluate(() => {
  const box = (selector: string) => {
    const rect = document.querySelector(selector)?.getBoundingClientRect();
    return rect ? { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, height: rect.height } : null;
  };
  const card = document.querySelector<HTMLElement>('.result-card')!;
  return {
    toolbar: box('[data-testid="live-toolbar"]'), title: box('.live__title'), logo: box('.live__logo'), chip: box('.live__on'), figures: box('[data-testid="wall-figures"]'),
    card: box('.result-card'), body: box('.result-card__body'), footer: box('[data-testid="wall-footer"]'), pager: box('.live__pager'),
    client: card.clientHeight, content: card.scrollHeight, clipped: [card, card.parentElement!].some((element) => getComputedStyle(element).overflowY === 'hidden'),
    sideways: document.documentElement.scrollWidth - window.innerWidth,
  };
});

/** Nothing on the wall is over anything else, and the card holds all of its question. */
async function expectWhole(page: Page, label: string) {
  await expect.poll(async () => { const now = await layoutOf(page); return now.content - now.client; }, { message: `${label}: the card is as tall as its content` }).toBeLessThanOrEqual(1);
  const at = await layoutOf(page);
  const parts = Object.entries({ toolbar: at.toolbar, title: at.title, logo: at.logo, chip: at.chip, figures: at.figures, card: at.card, footer: at.footer, controls: at.pager });
  for (const [index, [name, box]] of parts.entries()) {
    for (const [other, second] of parts.slice(index + 1)) expect(overlaps(box, second), `${label}: ${name} and ${other} share an area`).toBe(false);
  }
  expect(at.clipped, `${label}: nothing clips the card`).toBe(false);
  expect(at.body!.height, `${label}: the chart is drawn`).toBeGreaterThan(40);
  expect(at.body!.bottom, `${label}: the chart is inside the card`).toBeLessThanOrEqual(at.card!.bottom + 1);
  expect(at.sideways, `${label}: no sideways scroll`).toBeLessThanOrEqual(0);
}

const fullScreen = async (page: Page) => {
  await page.getByRole('button', { name: 'Display options' }).click();
  await page.getByRole('button', { name: 'Show the wall full screen' }).click();
  await expect(page.locator('section.live')).toHaveAttribute('data-presenting', 'true');
};

for (const size of SIZES) {
  test(`the wall at ${size.name}: the controls are never over the figures, and every question's card is whole, on the page and in full screen`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await openWall(page, await liveKroger());
    await mkdir(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}${SHOT}-${size.name}.png`, fullPage: true });
    for (const mode of ['page', 'full screen']) {
      if (mode === 'full screen') {
        await fullScreen(page);
        await page.waitForTimeout(700); // (the bars draw in once)
        await page.screenshot({ path: `${SHOTS}${SHOT}-full-screen-${size.name}.png` });
        await expect(page.getByTestId('live-toolbar')).toHaveCount(0);
        expect(await page.locator('section.live').boundingBox()).toEqual({ x: 0, y: 0, width: size.width, height: size.height });
      }
      const count = Number(/of (\d+)/i.exec(await page.locator('.live__eyebrow').innerText())![1]);
      for (let at = 1; at <= count; at += 1) {
        await expect(page.locator('.live__eyebrow')).toContainText(new RegExp(`question ${at} of`, 'i'));
        await expectWhole(page, `${size.name}, ${mode}, question ${at}`);
        await page.getByRole('button', { name: 'Next question' }).click();
      }
    }
  });
}

test('the wall is one surface in the client\'s brand, the content\'s width and at least the window\'s height, with the design\'s footer', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openWall(page, await liveKroger());
  const wall = page.getByTestId('live-wall');
  await expect(wall).toBeVisible();
  const [box, column] = [(await wall.boundingBox())!, (await page.locator('section.live').boundingBox())!];
  expect(box.width).toBeGreaterThanOrEqual(column.width - 1);
  expect(box.height).toBeGreaterThanOrEqual(1080 - 1);
  const { tokens } = wallTokens(wallBrandOf((await ds.getClient('c-kroger')) as Record<string, unknown>), 'dark');
  await expect(wall).toHaveCSS('background-color', rgb(tokens['--wall-ground']));
  await expect(wall).toHaveCSS('background-image', 'none');
  await expect(page.getByTestId('wall-footer')).toContainText(/Question 1 of \d+ · Names are never shown on the room display\.\s*Updated \d/);
});

test('a client with no colour of its own has the Deloitte dark green wall', async ({ page }) => {
  const sessionId = await liveKroger();
  await ds.updateClient('c-kroger', { theme: null, primaryColor: '', secondaryColor: '' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openWall(page, sessionId);
  await page.screenshot({ path: `${SHOTS}${SHOT}-no-brand-1920x1080.png` });
  await expect(page.getByTestId('live-wall')).toHaveCSS('background-color', 'rgb(18, 37, 30)');
});

test('type for a room at 1920 wide, on the page and in full screen: figures 48 px, the question 32 px, labels 16 px, every pair 4.5:1', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openWall(page, await liveKroger());
  for (const mode of ['page', 'full screen']) {
    if (mode === 'full screen') {
      await fullScreen(page);
      await expectWhole(page, mode);
    }
    const read = await page.evaluate(() => {
      const of = (selector: string) => { const style = getComputedStyle(document.querySelector(selector)!); return { size: parseFloat(style.fontSize), colour: style.color, ground: style.backgroundColor }; };
      return { figure: of('.live__figure strong'), label: of('.live__figure'), band: of('.live__figures'), prompt: of('.result-card__prompt'), hero: of('.result-card__hero-figure'), card: of('.result-card'), eyebrow: of('.live__wall-eyebrow'), meta: of('.live__meta'), footer: of('[data-testid="wall-footer"]') };
    });
    expect(read.figure.size, `${mode}: figures`).toBeGreaterThanOrEqual(48);
    expect(read.prompt.size, `${mode}: the question`).toBeGreaterThanOrEqual(32);
    for (const name of ['label', 'eyebrow', 'meta', 'footer'] as const) expect(read[name].size, `${mode}: ${name}`).toBeGreaterThanOrEqual(16);
    expect(contrastRatio(hex(read.figure.colour), hex(read.band.ground)), `${mode}: figures on their band`).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(hex(read.hero.colour), hex(read.card.ground)), `${mode}: the hero figure on the card`).toBeGreaterThanOrEqual(4.5);
  }
});

test('the wall on a phone: nothing overlaps and nothing scrolls sideways', async ({ page }) => {
  const sessionId = await liveKroger();
  await page.setViewportSize({ width: 1366, height: 768 });
  await openWall(page, sessionId);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectWhole(page, '390');
});
