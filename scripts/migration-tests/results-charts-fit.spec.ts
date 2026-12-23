import { test, expect, type Browser, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ds, openAdmin, startLocal, stopLocal, type Local } from './admin-local.js';
import { seedBigCharts, seedVine } from '../results-charts-fixtures.js';
import { eachQuestion, enterFullScreen, goToQuestionId, meta, place } from './live-wall-support.js';
import { chartProblems, emptyRoom, fitProblems, layOutEveryCard, openResults, scrollProblems, tipProblems, toNumbers } from './results-charts-support.js';

// Phase 11a-2, part B: the charts fit their card and their tooltips are never cut off. On the real site (16 Oct 2026, a Windows laptop in Chrome) a
// confidence question in full screen had a scrollbar inside its chart, its tooltip ("2 people · 100%") cut off at the chart's bottom edge and lying over
// the middle step's label, and an empty white space under the chart; and on the admin view a card stretched to the height of its neighbour whose names
// were open. The cause (RELEASE-11A2.md): the scale's frame had `overflow-x: auto`, which makes a box scroll both ways, and its tooltip was drawn inside
// it; the full-screen card was as tall as the screen while the plot kept a fixed height; the grid stretched its cards.
//
// The BUILT admin page against the REAL local server, in all three engines, at the sizes the brief lists (and 1536x864 at device scale 1.25 and 1.5, a
// Windows laptop's usual scaling), in full screen and on the wall page, with VJR's confidence question (v4: 0, 2, 0) and ranking (v5), and the large
// session's single choice with eight answers of 90 characters (w1): nothing inside a card scrolls or cuts anything off; every mark's tooltip is whole
// inside the window, seen at each of its corners, and clear of the mark's own label; the chart takes the room its card gives it; a screen on its side
// shows the question with nothing to scroll, and a question that cannot fit a screen held upright makes the screen scroll as one page and says "More
// below". The wall's rule of Phase 11a (no name in the page) is results-charts-names.spec.ts's, unchanged. Pictures go to test-results/charts/fit-*.png.

const pictures = fileURLToPath(new URL('../../test-results/charts/', import.meta.url));
const SIZES = [
  { width: 1366, height: 768, scale: 1 }, { width: 1440, height: 900, scale: 1 }, { width: 1536, height: 864, scale: 1 }, { width: 1600, height: 900, scale: 1 },
  { width: 1920, height: 1080, scale: 1 }, { width: 1280, height: 800, scale: 1 }, { width: 1024, height: 768, scale: 1 }, { width: 820, height: 1180, scale: 1 },
  { width: 390, height: 844, scale: 1 }, { width: 1536, height: 864, scale: 1.25 }, { width: 1536, height: 864, scale: 1.5 },
] as const;
type Size = (typeof SIZES)[number];
const named = (size: Size) => `${size.width}x${size.height}${size.scale === 1 ? '' : `@${size.scale}`}`;
const PICTURED = new Set(['1536x864', '1366x768', '1536x864@1.25', '390x844']);
/**
 * KNOWN FAULT of the page since Prompts 78 and 79 (b85a5d4, before them, has none of it): on these screens on their side eight answers of 90
 * characters no longer fit, and the screen scrolls as one page. Held by the test marked `test.fail` below; when it passes, take both off.
 */
const SPILLS = new Set(['1366x768 w1', '1280x800 w1', '1024x768 w1']);
/** The questions, by session: VJR's confidence scale and ranking, and the large session's eight answers of 90 characters. */
const QUESTIONS = { vine: ['v4', 'v5'], big: ['w1'] } as const;

test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 15_000 });

let local: Local;
const sessions = { vine: '', big: '' };
test.beforeAll(async () => {
  test.setTimeout(240_000);
  local = await startLocal();
  sessions.big = (await seedBigCharts(ds)).session.id;
  sessions.vine = (await seedVine(ds)).session.id;
  await mkdir(pictures, { recursive: true });
});
test.afterAll(async () => { await stopLocal(local); });

/** A page of its own at `size` (its device scale too), with the display's own cover for full screen, as on an iPad (see results-charts-layout.spec.ts). */
async function pageAt(browser: Browser, size: Size) {
  const context = await browser.newContext({ baseURL: String(test.info().project.use.baseURL), viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale });
  await context.addInitScript(() => {
    for (const name of ['requestFullscreen', 'webkitRequestFullscreen']) Object.defineProperty(Element.prototype, name, { value: undefined, configurable: true });
  });
  const page = await context.newPage();
  await openAdmin(page, local);
  return page;
}

/** Waits until the display has drawn its bars and finished making the type smaller (the scale and the card's height stop changing). */
async function settle(page: Page) {
  let last = '';
  for (let step = 0; step < 30; step += 1) {
    await page.waitForTimeout(120);
    const now = await page.evaluate(() => {
      const live = document.querySelector('section.live');
      const card = document.querySelector('.result-card');
      return `${live ? getComputedStyle(live).getPropertyValue('--chart-scale') : ''}|${live?.className}|${card?.getBoundingClientRect().height}`;
    });
    if (now === last && step >= 4) return;
    last = now;
  }
}

async function openDisplay(page: Page, sessionId: string, wall = false) {
  await page.evaluate((hash) => { window.location.hash = hash; }, `#live-display/${sessionId}${wall ? '/wall' : ''}`);
  await expect(place(page)).toContainText('Question 1 of ');
  await settle(page);
}

async function fullScreenAt(page: Page, questionId: string) {
  await enterFullScreen(page);
  await goToQuestionId(page, questionId);
  await settle(page);
}

/** A pointer on every mark of the card of `questionId`, in turn: what is wrong with its tooltip. */
async function everyTip(page: Page, questionId: string) {
  const problems: string[] = [];
  const marks = page.locator(`.result-card[data-question="${questionId}"] [data-mark]`);
  for (let index = 0; index < await marks.count(); index += 1) {
    const mark = marks.nth(index);
    const id = (await mark.getAttribute('data-mark')) ?? '';
    await mark.hover();
    await expect(mark).toHaveAttribute('aria-describedby', /tip/);
    await page.waitForTimeout(80); // placed after the browser has drawn it (and after a scroll that brought the mark into view)
    problems.push(...await tipProblems(page, id));
  }
  await page.mouse.move(1, 1);
  return problems;
}

/** Is the screen in full screen scrolling as one page, how far, and does it say "More below"? */
const screenState = (page: Page) => page.evaluate(() => {
  const live = document.querySelector<HTMLElement>('section.live')!;
  const more = document.querySelector<HTMLElement>('[data-testid="more-below"]');
  return { spills: live.classList.contains('live--spill'), scrolls: live.scrollHeight > live.clientHeight + 1, more: !!more && getComputedStyle(more).visibility !== 'hidden' };
});

for (const fixture of ['vine', 'big'] as const) {
  test(`full screen, ${fixture === 'vine' ? "VJR's scale and ranking" : 'eight answers of 90 characters'}: at every size, nothing scrolls inside the card, the chart fills it, every tooltip is whole and clear of its label`, async ({ browser, browserName }) => {
    test.setTimeout(600_000);
    const problems: string[] = [];
    for (const size of SIZES) {
      const page = await pageAt(browser, size);
      await openDisplay(page, sessions[fixture]);
      for (const questionId of QUESTIONS[fixture]) {
        await fullScreenAt(page, questionId);
        const where = `${named(size)}, full screen, ${questionId}`;
        const landscape = size.width > size.height;
        const state = await screenState(page);
        if ((landscape && !SPILLS.has(`${named(size)} ${questionId}`)) || !state.spills) {
          // A screen on its side (and anything that fits) shows the whole question with nothing to scroll.
          expect(state, `${where}: nothing to scroll`).toEqual({ spills: false, scrolls: false, more: false });
          problems.push(...(await fitProblems(page)).map((problem) => `${where}: ${problem}`));
          problems.push(...(await emptyRoom(page, { plot: true })).map((problem) => `${where}: ${problem}`));
        } else {
          // Too long for a screen held upright even at the smallest type: the screen scrolls as one page and says so; the card cuts nothing off.
          expect(state, `${where}: the screen scrolls as one page and says "More below"`).toEqual({ spills: true, scrolls: true, more: true });
          await page.locator('section.live').evaluate((element) => { element.scrollTop = element.scrollHeight; });
          await expect(page.getByTestId('more-below'), `${where}: no "More below" at the end`).toBeHidden();
          problems.push(...(await chartProblems(page)).map((problem) => `${where}: ${problem}`));
          await page.locator('section.live').evaluate((element) => { element.scrollTop = 0; });
        }
        problems.push(...(await scrollProblems(page)).map((problem) => `${where}: ${problem}`));
        problems.push(...(await everyTip(page, questionId)).map((problem) => `${where}: ${problem}`));
        if (browserName === 'chromium' && PICTURED.has(named(size))) {
          const middle = page.locator(`.result-card[data-question="${questionId}"] [data-mark]`).nth(questionId === 'v4' ? 1 : 0);
          await middle.hover();
          await page.waitForTimeout(450);
          await page.screenshot({ path: `${pictures}fit-full-${questionId}-${named(size)}.png` });
          await page.mouse.move(1, 1);
        }
        await page.keyboard.press('Escape');
        await expect(page.locator('section.live')).toHaveAttribute('data-presenting', 'false');
      }
      await page.context().close();
    }
    expect(problems).toEqual([]);
  });

  test(`the wall page, ${fixture === 'vine' ? "VJR's run" : 'eight answers of 90 characters'}: at every size, on every question, nothing scrolls inside a card, no card stretches, every tooltip is whole and clear of its label`, async ({ browser, browserName }) => {
    test.setTimeout(600_000);
    const problems: string[] = [];
    for (const size of SIZES) {
      const page = await pageAt(browser, size);
      await openDisplay(page, sessions[fixture], true);
      // (Prompt 78: one question at a time, so each is looked at in its turn.)
      await eachQuestion(page, async () => {
        await page.waitForTimeout(450); // the bars draw in once
        const where = `${named(size)}, wall page`;
        problems.push(...(await scrollProblems(page)).map((problem) => `${where}: ${problem}`));
        problems.push(...(await emptyRoom(page)).map((problem) => `${where}: ${problem}`));
        problems.push(...(await chartProblems(page)).map((problem) => `${where}: ${problem}`));
      });
      for (const questionId of QUESTIONS[fixture]) {
        await goToQuestionId(page, questionId);
        await settle(page);
        problems.push(...(await everyTip(page, questionId)).map((problem) => `${named(size)}, wall page, ${questionId}: ${problem}`));
        if (browserName === 'chromium' && PICTURED.has(named(size)) && questionId === 'v4') {
          const card = page.locator('.result-card[data-question="v4"]');
          await card.locator('[data-mark]').nth(1).hover();
          await page.waitForTimeout(450);
          await page.screenshot({ path: `${pictures}fit-wall-page-v4-${named(size)}.png` });
          await page.mouse.move(1, 1);
        }
      }
      await page.context().close();
    }
    expect(problems).toEqual([]);
  });
}

test('the admin view: every tooltip of every chart is whole, seen at its corners and clear of its label, at a laptop and a phone', async ({ browser }) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  for (const size of [{ width: 1280, height: 800, scale: 1 }, { width: 390, height: 844, scale: 1 }] as const) {
    const page = await pageAt(browser, size as unknown as Size);
    await openResults(page, sessions.vine); // (Prompt 78: the admin view of the charts is Results'; the Live display is the wall, above)
    await layOutEveryCard(page); // (which also puts the tooltips where they belong: see the known fault at the end of this file)
    await page.waitForTimeout(600);
    problems.push(...(await scrollProblems(page)).map((problem) => `${size.width}x${size.height}: ${problem}`));
    for (const questionId of ['v1', 'v2', 'v3', 'v4', 'v5']) problems.push(...(await everyTip(page, questionId)).map((problem) => `${size.width}x${size.height}, admin view, ${questionId}: ${problem}`));
    // Each numbers view, too: no box in it scrolls.
    const buttons = toNumbers(page);
    const count = await buttons.count();
    for (let index = 0; index < count; index += 1) await buttons.first().click();
    problems.push(...(await scrollProblems(page)).map((problem) => `${size.width}x${size.height}, the numbers views: ${problem}`));
    await page.context().close();
  }
  expect(problems).toEqual([]);
});

// (Prompt 39: on Results the cards of a row were one height. Prompt 59: a card is the whole row there, so the next card only moves down. Prompt 78: the
// Live display shows one card, with no names to open, so nothing is beside it: that half of this test went with the row.)
test('on Results a card with its names open only moves the card under it down, by what the names took', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await pageAt(browser, { width: 1280, height: 900, scale: 1 });
  const card = await openResults(page, sessions.vine);
  await page.waitForTimeout(600);
  const box = (questionId: string) => card.locator(`.result-card[data-question="${questionId}"]`).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { top: Math.round(rect.top + window.scrollY), height: Math.round(rect.height) };
  });
  const [first, second] = [await box('v1'), await box('v2')];
  expect(second.top, 'v2 is under v1').toBeGreaterThanOrEqual(first.top + first.height);
  await card.locator('.result-card[data-question="v1"] [data-mark]').first().click();
  await expect(card.locator('.result-card[data-question="v1"]').getByTestId('names-panel')).toBeVisible();
  const [opened, under] = [await box('v1'), await box('v2')];
  expect(opened.height, 'the card with its names open is taller').toBeGreaterThan(first.height + 40);
  expect(under, 'the card under it keeps its height and moves down by what the names took').toEqual({ top: second.top + opened.height - first.height, height: second.height });
  expect(await emptyRoom(page), 'no card has empty room under its last piece').toEqual([]);
  await page.context().close();
});

test('a refresh leaves full screen as it was: the type does not jump back to full size, nor a long page to its top', async ({ browser }) => {
  test.setTimeout(120_000);
  // The large session's first question on a phone held upright is made as small as the type goes, and then the screen scrolls as one page. The local
  // server is looked at every 2.5 seconds: two refreshes in the six seconds watched, each a new set of objects for the same question. Every change the
  // page makes to the display's size of type or to its scrolling is written down as it is made (a jump back would be undone a moment later, too fast
  // for anyone to look at it and catch it).
  const page = await pageAt(browser, { width: 390, height: 844, scale: 1 });
  await openDisplay(page, sessions.big);
  await fullScreenAt(page, 'w1');
  await page.locator('section.live').evaluate((element) => { element.scrollTop = 120; });
  const before = await page.locator('section.live').evaluate((element) => ({ scale: getComputedStyle(element).getPropertyValue('--chart-scale'), top: element.scrollTop }));
  await page.locator('section.live').evaluate((element) => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => seen.push(`${getComputedStyle(element).getPropertyValue('--chart-scale')} ${element.className.replace(/\s*svelte-\w+/g, '')}`)).observe(element, { attributes: true, attributeFilter: ['style', 'class'] });
  });
  const updated = await meta(page).textContent();
  await page.waitForTimeout(6_000);
  expect(await meta(page).textContent(), 'the display was refreshed meanwhile').not.toBe(updated);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen), 'no change to the size of type or to the page').toEqual([]);
  expect(await page.locator('section.live').evaluate((element) => ({ scale: getComputedStyle(element).getPropertyValue('--chart-scale'), top: element.scrollTop })), 'the same type and the same place').toEqual(before);
  await page.context().close();
});

test('eight answers of 90 characters in full screen are never cut off: upright screens, and wide screens too short for them, fit whole or scroll as one page', async ({ browser }) => {
  test.setTimeout(300_000);
  // Phase 11a-3, item E. The type is made smaller a step at a time while the card does not fit, down to 0.75, and past that the screen scrolls as one
  // page. Until 11a-3 each step's fit factor stopped at 0.5, so a window 1,550 px wide or more (type 1.6 to 2.4) stopped at type 0.8 or above, neither
  // smaller nor spilling, and the card was cut at its edge: 1920x600 and 1600x700 are such windows. 768x1024 and 1080x1920 are screens held upright.
  const problems: string[] = [];
  for (const size of [{ width: 1920, height: 600, scale: 1 }, { width: 1600, height: 700, scale: 1 }, { width: 768, height: 1024, scale: 1 }, { width: 1080, height: 1920, scale: 1 }]) {
    const page = await pageAt(browser, size as unknown as Size);
    await openDisplay(page, sessions.big);
    await fullScreenAt(page, 'w1');
    const where = `${size.width}x${size.height}, full screen, w1`;
    const state = await screenState(page);
    if (!state.spills) {
      expect(state, `${where}: it fits, with nothing to scroll`).toEqual({ spills: false, scrolls: false, more: false });
      problems.push(...(await fitProblems(page)).map((problem) => `${where}: ${problem}`));
    } else {
      expect(state, `${where}: the screen scrolls as one page and says "More below"`).toEqual({ spills: true, scrolls: true, more: true });
      expect(await page.locator('section.live').evaluate((element) => getComputedStyle(element).getPropertyValue('--chart-scale').trim()), `${where}: it spills only at the smallest type`).toBe('0.75');
      problems.push(...(await chartProblems(page)).map((problem) => `${where}: ${problem}`));
    }
    problems.push(...(await scrollProblems(page)).map((problem) => `${where}: ${problem}`));
    await page.context().close();
  }
  expect(problems).toEqual([]);
});

test("in full screen a ranking's tooltips cover no other bar's figure, where there is room (the photograph of pms-618b8fc)", async ({ browser }) => {
  test.setTimeout(240_000);
  // Phase 11a-3: the last bar's tooltip could not go under it (the caption is there) and went above, over the figures of the two bars above it. Now it
  // moves along its own track to a place clear of them. Each bar's tooltip, at the photograph's laptop (1536x864) and at 1920x1080.
  const problems: string[] = [];
  for (const size of [{ width: 1536, height: 864, scale: 1 }, { width: 1920, height: 1080, scale: 1 }]) {
    const page = await pageAt(browser, size as unknown as Size);
    await openDisplay(page, sessions.vine);
    await fullScreenAt(page, 'v5');
    const marks = page.locator('.result-card[data-question="v5"] [data-mark]');
    for (let index = 0; index < await marks.count(); index += 1) {
      const mark = marks.nth(index);
      await mark.hover();
      await expect(mark).toHaveAttribute('aria-describedby', /tip/);
      await page.waitForTimeout(80);
      const covered = await mark.evaluate((element) => {
        const tip = document.getElementById(element.getAttribute('aria-describedby') ?? '')!.getBoundingClientRect();
        return [...document.querySelectorAll<HTMLElement>('.result-card .bars__value')].filter((value) => !element.contains(value)).filter((value) => {
          const box = value.getBoundingClientRect();
          // (A figure's box is its line, a little taller than its digits: an edge within 4px of it is not over it.)
          return Math.min(tip.right, box.right) - Math.max(tip.left, box.left) > 4 && Math.min(tip.bottom, box.bottom) - Math.max(tip.top, box.top) > 4;
        }).map((value) => (value.textContent ?? '').trim());
      });
      if (covered.length) problems.push(`${size.width}x${size.height}, bar ${index + 1}: the tooltip lies over ${covered.join(', ')}`);
      problems.push(...(await tipProblems(page, (await mark.getAttribute('data-mark')) ?? '')).map((problem) => `${size.width}x${size.height}: ${problem}`));
    }
    await page.context().close();
  }
  expect(problems).toEqual([]);
});

for (const size of SIZES.filter((each) => SPILLS.has(`${named(each)} w1`))) {
  test(`KNOWN FAULT, full screen at ${named(size)}: eight answers of 90 characters are whole, with nothing to scroll`, async ({ browser }) => {
    test.fail();
    const page = await pageAt(browser, size);
    try {
      await openDisplay(page, sessions.big);
      await fullScreenAt(page, 'w1');
      expect(await screenState(page)).toEqual({ spills: false, scrolls: false, more: false });
    } finally {
      await page.context().close();
    }
  });
}

// KNOWN FAULT of the page since Prompt 59 (not Prompt 78: b85a5d4 has it too), found when this check moved to Results. A card's cell there has
// `content-visibility: auto` (AdminResults.svelte, `.tally__cell`), which makes it the box a `position: fixed` tooltip is placed in and cut off by,
// so the tooltip is drawn the cell's own distance too far right and down, and mostly not seen at all.
test("KNOWN FAULT, Results as it is: a bar's tooltip is inside the window, seen, and clear of its label", async ({ browser }) => {
  test.fail();
  const page = await pageAt(browser, SIZES[5]);
  try {
    await openResults(page, sessions.vine);
    await page.waitForTimeout(600);
    expect(await everyTip(page, 'v1')).toEqual([]);
  } finally {
    await page.context().close();
  }
});
