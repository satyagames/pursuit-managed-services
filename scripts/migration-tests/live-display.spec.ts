import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { legacyColours } from '../../migration/src/lib/brand/brand-studio.js';
import { resultsToCsv } from '../../migration/src/lib/exports/resultsExport.js';
import { readSessionResults } from '../../migration/src/lib/results/session-results.js';
import { inspectPdf, squash } from '../pdf-inspect.js';
import {
  PIN, adminUrl, addActivity, another, ds, expectFits, openAdmin, participantUrl, shoot, startLocal, stopLocal, today, useServer, viewports, type Local,
} from './admin-local.js';
import { holdClock, setHidden } from './polling-support.js';
import { display, eachQuestion, enterFullScreen, goToQuestion, meta, openDownload, openOptions, place, questionCount, wallTitle } from './live-wall-support.js';
import { copyIdFor } from '../../migration/src/lib/data/content-copy.js';
import { wallHeadingOf } from '../../migration/src/lib/admin/live-view.js';
import { wallBrandOf, wallTokens } from '../../migration/src/lib/brand/wall-brand.js';
// (Prompt 52, Phase 3: a session made by Go live answers its own copy of the client's template, each id `<template id>~<session id>`.)
const own = (id: string, sessionId = `kroger-${today}`) => copyIdFor(id, sessionId);

// Phase 7: the facilitator's live results display moved from the participant page's #/master-results/<id> to the admin page (Results →
// Live display, also from Today), with Full screen for projecting and the CSV, PDF and PowerPoint exports. The BUILT admin and
// participant pages against the REAL local server on a scratch copy of server/data. Screenshots are in test-results/admin/live-*.png.
// Since Phase 11a each question is a chart of its own kind (admin/charts/ResultCard.svelte, no chart library); the charts' own rules, the names
// and the wall are scripts/migration-tests/results-charts*.spec.ts. What is held here is the display around them, as it was.
// Since Prompt 78 the page is the wall: one question at a time, on the page as in full screen, in the client's brand; its controls are two popups,
// Display options and Download (live-wall-support.ts opens them). The wall's layout is live-wall-79.spec.ts.

let local: Local;
test.beforeEach(async () => { local = await startLocal(); });
test.afterEach(async () => { await stopLocal(local); });

type Live = { session: { id: string; sectionIds: string[]; clientId: string }; tracks: { id: string }[]; extraId: string };

/** Kroger live, with its two activities and a third of other kinds (a ranking, written feedback), and three iPads that answered. */
async function liveKroger(): Promise<Live> {
  const { session } = await ds.activateClient('c-kroger', today);
  const extraId = await addActivity('c-kroger', {
    title: 'Live extras',
    questions: [
      { prompt: 'Rank what mattered most', type: 'ranked-voting', options: [['Speed', null], ['Quality', null], ['Price', null]] },
      { prompt: 'What would you change?', type: 'open-text-feedback', options: [] },
    ],
  });
  await ds.updateSession(session.id, { sectionIds: [...(session.sectionIds ?? []), extraId] }); // (Prompt 52, Phase 3: a session lists its own activities; nothing joins it by itself)
  const tracks = [];
  for (let index = 0; index < 3; index += 1) tracks.push(await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger'));
  const give = (trackId: string, picks: Record<string, unknown>) => ds.saveParticipantResponses({
    trackId, sessionId: session.id, clientId: 'c-kroger',
    responses: Object.entries(picks).map(([questionId, answer]) => ({ questionId, answer, firstAnswer: answer, attempts: 1, correct: null, answeredAt: new Date().toISOString() })),
  });
  await give(tracks[0].id, { [own('q-trivia-1')]: own('o-trivia-1-b'), [own('q-trivia-2')]: own('o-trivia-2-a'), [`${extraId}-q0`]: [`${extraId}-q0-o2`, `${extraId}-q0-o0`, `${extraId}-q0-o1`], [`${extraId}-q1`]: 'Faster check-in' });
  await give(tracks[1].id, { [own('q-trivia-1')]: own('o-trivia-1-b'), [own('q-trivia-2')]: own('o-trivia-2-c') });
  await give(tracks[2].id, { [own('q-trivia-1')]: own('o-trivia-1-a') });
  return { session: (await ds.getSession(session.id)) as Live['session'], tracks, extraId };
}

/** Puts keyboard focus on a control by Tab and Shift+Tab (a script's focus() is not a keyboard focus in every engine: in Firefox it is only after a keyboard focus). */
async function focusWithKeys(page: Page, target: ReturnType<Page['locator']>) {
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let step = 0; step < 14; step += 1) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press(key);
    }
  }
  if (!(await target.evaluate((element) => element === document.activeElement))) throw new Error('the keyboard did not reach the control');
}
const cards = (page: Page) => page.locator('.result-card');
/** A card's chart, whatever its kind: bars, the true-or-false split, a scale's columns, or written answers. */
const CHART = '.bars, .split, .scale, .words';
const brandOf = (page: Page) => display(page).evaluate((element) => [element.style.getPropertyValue('--brand-primary'), element.style.getPropertyValue('--brand-secondary')]);
/** The wall's colours for a client as it is stored now (lib/brand/wall-brand.js), as the browser says them. */
const wallColours = async (look: 'dark' | 'light' = 'dark') => {
  const { tokens } = wallTokens(wallBrandOf((await ds.getClient('c-kroger')) as Record<string, unknown>), look);
  const rgb = (hex: string) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
  return { ground: rgb(tokens['--wall-ground']), band: rgb(tokens['--wall-band']) };
};
/** Any of the labels a person without a name is given: none may be on the wall ("Guests 3", the figure, is a count). */
const A_PERSON = /Person \d|Guest \d|iPad \d|participant \d/i;
const unlock = async (page: Page) => {
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
};

test('the Live display is reached from Today and from Results, and shows the tally, the counts and the client\'s own colours', async ({ page }) => {
  const live = await liveKroger();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAdmin(page, local);
  // From Today: the button sits with the participant link, and the Results tab is the one that is selected.
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(wallTitle(page)).toHaveText('Kroger'); // (Prompt 78: the wall is headed by its session, or by the client of one with no title)
  await expect(page.getByRole('tab', { name: 'Results', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(new RegExp(`#live-display/${live.session.id}$`));
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);
  const first = cards(page).first();
  await expect(first).toContainText('Barney Kroger');
  await expect(first).toContainText('3 answered');
  await expect(first.getByRole('button', { name: /^Great Western Tea co\.: 2 people, 67%/ })).toBeVisible();
  await page.waitForTimeout(600); // the bars draw in once (400 ms), so the picture shows them settled
  await shoot(page, 'live-display-1440x900');
  // A card for every question of every live activity (the seed's own, and the two added here), one at a time since Prompt 78; a chart for each, the
  // words and comments for the written one.
  const titles: string[] = [];
  const prompts = new Set<string>();
  let written = 0;
  await eachQuestion(page, async (at, activity) => {
    await expect(cards(page), `question ${at}: one card`).toHaveCount(1);
    await expect(cards(page).locator(`:is(${CHART})`), `question ${at}: its chart`).toHaveCount(1);
    const prompt = (await cards(page).locator('.result-card__prompt').textContent()) ?? '';
    prompts.add(prompt);
    written += await cards(page).locator('.words').count();
    if (prompt === 'What would you change?') await expect(cards(page).locator('.words__text')).toHaveText(['Faster check-in']);
    if (titles.at(-1) !== activity) titles.push(activity);
  });
  expect(titles.slice(0, 2)).toEqual(["Kroger's History", 'Guess the Brand']);
  expect(titles).toContain('Live extras');
  const inSession = await Promise.all(((await ds.getSession(live.session.id)) as { sectionIds: string[] }).sectionIds.map((id) => ds.getSection(id) as Promise<{ enabled: boolean }>));
  expect(titles.length, 'one run of questions for each activity of the session that is on').toBe(inSession.filter((section) => section.enabled).length);
  expect(prompts.size, 'every question once').toBe(await questionCount(page));
  expect(prompts.size).toBeGreaterThanOrEqual(5 + 1 + 2);
  expect(written, 'the seed has a written question, and so does the activity added here').toBeGreaterThanOrEqual(2);
  // The colours are the client's own: the stored theme's, as the Master screen has always taken them, and the wall is drawn in them.
  expect(await brandOf(page)).toEqual(Object.values(legacyColours({ primary: '#045BCC' })));
  await expect(page.getByTestId('live-wall')).toHaveCSS('background-color', (await wallColours()).ground);

  // The breadcrumb goes back to the list; there, each session's card has a link that opens the wall in a tab of its own (Prompt 78, P78-1).
  await page.getByRole('button', { name: 'Results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/#results$/);
  const link = page.locator(`article[data-session="${live.session.id}"]`).getByRole('link', { name: 'Live display' });
  await expect(link).toHaveAttribute('target', '_blank');
  const [tab] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await useServer(tab, local);
  await unlock(tab);
  await expect(tab).toHaveURL(new RegExp(`#live-display/${live.session.id}/wall$`));
  await expect(wallTitle(tab)).toHaveText('Kroger');
  await expect(meta(tab)).toContainText(/7 answers from 3 iPads/);
  await expect(page.getByRole('heading', { name: 'Results', exact: true }), 'Results stays where it was').toBeVisible();
  // The tab is how you leave it.
  await tab.getByRole('tab', { name: 'Clients' }).click();
  await expect(display(tab)).toHaveCount(0);
});

test('it keeps up by itself: a new answer moves the bars and the counts without a reload, and a new activity appears', async ({ page }) => {
  const live = await liveKroger();
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const first = cards(page).first();
  await expect(first.getByRole('button', { name: /^Great Western Tea co\.: 2 people, 67%/ })).toBeVisible();
  const firstPrompt = ((await first.locator('.result-card__prompt').textContent()) ?? '').trim();
  await ds.saveParticipantResponses({
    trackId: live.tracks[2].id, sessionId: live.session.id, clientId: 'c-kroger',
    responses: [{ questionId: own('q-trivia-1'), answer: own('o-trivia-1-b'), firstAnswer: own('o-trivia-1-b'), attempts: 1, correct: true, answeredAt: new Date().toISOString() }],
  });
  await expect(first.getByRole('button', { name: /^Great Western Tea co\.: 3 people, 100%/ })).toBeVisible({ timeout: 10_000 });
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);
  // An activity switched off disappears from the display (the next refresh finds it in the feed), and back on, it returns: its two questions leave the
  // count of the wall and nothing of it is met on the way round, though one of them was on the screen.
  const activities = async () => {
    const met = new Set<string>();
    await eachQuestion(page, async (_at, activity) => { met.add(activity); });
    return met;
  };
  const count = await questionCount(page);
  expect(await activities()).toContain('Live extras');
  await goToQuestion(page, 'Rank what mattered most');
  await expect(place(page)).toContainText('Live extras');
  await ds.updateSection(live.extraId, { enabled: false });
  await expect(place(page)).toContainText(new RegExp(`Question \\d+ of ${count - 2}$`), { timeout: 10_000 });
  await expect(place(page)).not.toContainText('Live extras');
  await goToQuestion(page, firstPrompt);
  expect(await activities()).not.toContain('Live extras');
  await ds.updateSection(live.extraId, { enabled: true });
  await expect(place(page)).toContainText(new RegExp(`Question \\d+ of ${count}$`), { timeout: 10_000 });
  await goToQuestion(page, firstPrompt);
  expect(await activities()).toContain('Live extras');
  // A fourth iPad joins. Since Phase 11a-2 (VJR's choice, 16 Oct 2026) "M iPads" are the visits that answered: it is not counted through two refreshes
  // that read it, and is counted once it has answered.
  const fourth = await ds.beginVisit(crypto.randomUUID(), live.session.id, 'c-kroger');
  const stamp = async () => /updated (.+)$/.exec((await meta(page).textContent()) ?? '')?.[1] ?? '';
  for (let refresh = 0; refresh < 2; refresh += 1) {
    const before = await stamp();
    await expect.poll(stamp, { timeout: 10_000 }).not.toBe(before);
  }
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);
  await ds.saveParticipantResponses({
    trackId: fourth.id, sessionId: live.session.id, clientId: 'c-kroger',
    responses: [{ questionId: own('q-trivia-1'), answer: own('o-trivia-1-a'), firstAnswer: own('o-trivia-1-a'), attempts: 1, correct: true, answeredAt: new Date().toISOString() }],
  });
  await expect(meta(page)).toContainText(/8 answers from 4 iPads/, { timeout: 10_000 });
});

test('Full screen covers the page with large type, no navigation and a way out; Escape and the button both leave it', async ({ page }) => {
  await liveKroger();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(cards(page).first()).toBeVisible();
  const sizes = () => page.evaluate(() => ({
    prompt: parseFloat(getComputedStyle(document.querySelector('.result-card__prompt')!).fontSize),
    chart: document.querySelector('.result-card__body')!.getBoundingClientRect().height,
    title: parseFloat(getComputedStyle(document.querySelector('.live__title h2')!).fontSize),
  }));
  const normal = await sizes();
  await shoot(page, 'live-display-normal-1920x1080', { full: false });

  await enterFullScreen(page);
  // It covers the whole window, and the admin's bar and tabs are out of reach (they are inert, not just covered).
  const box = (await display(page).boundingBox())!;
  // (The whole window, whatever size the engine made it: Firefox's real full screen is the size of its screen.)
  const [wide, high] = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
  expect([Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)]).toEqual([0, 0, wide, high]);
  expect(await page.evaluate(() => document.elementFromPoint(40, 20)?.closest('section.live') !== null), 'what is on top, at the corner where the admin bar was, is the display').toBe(true);
  await expect(page.locator('.shell__bar')).toHaveAttribute('inert', '');
  await expect(page.locator('.shell__nav')).toHaveAttribute('inert', '');
  // Large type, for the back of a room: the question, the heading and the chart text all scale with the window (1.9 at this width). The page has the
  // same type since Prompt 79 (P79-2), so it is held as a size here and not as a multiple of the page's: 1.7 times the page's old 16 px and 24 px.
  await page.waitForTimeout(600); // (the fit has settled)
  expect((await sizes()).prompt).toBeGreaterThanOrEqual(32);
  expect((await sizes()).title).toBeGreaterThan(24 * 1.7);
  // (The chart's HEIGHT is no multiple of the page's: it takes the room the one card on screen leaves, and the next test holds that to the screen.)
  expect((await sizes()).chart).toBeGreaterThan(140);
  // No navigation of the page inside it: no popups, no Back, no tabs; the way out, which appears when the pointer moves, and (Phase 7c) Previous, Next and Auto-advance.
  await expect(page.getByTestId('live-toolbar')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  for (const name of ['Display options', 'Download', 'Results', 'Refresh', 'Show the wall full screen']) await expect(display(page).getByRole('button', { name, exact: true }), name).toHaveCount(0);
  await expect(display(page).getByRole('link')).toHaveCount(0);
  const controls = (await display(page).locator('button:not([data-mark])').allTextContents()).map((text) => text.trim().replace(/\s+/g, ' '));
  expect(controls, 'every button in full screen').toEqual(['Exit full screen', 'Show answer', 'View as table', '← Previous', 'Next →', 'Auto-advance every 15 s Off']);
  // The way out shows at first, fades with the pointer after a few idle seconds, and any movement brings it back.
  const exit = display(page).getByRole('button', { name: 'Exit full screen' });
  await expect(exit).toHaveCSS('opacity', '1');
  await expect(display(page)).toHaveAttribute('data-idle', 'true', { timeout: 8000 });
  await expect(exit).toHaveCSS('opacity', '0');
  expect(await display(page).evaluate((element) => getComputedStyle(element).cursor)).toBe('none');
  await page.mouse.move(900, 500);
  await expect(display(page)).toHaveAttribute('data-idle', 'false');
  await expect(exit).toHaveCSS('opacity', '1');
  await page.keyboard.press('Tab'); // a keyboard user reaches it too, and then it stays
  await expect(exit).toBeFocused();
  await page.waitForTimeout(3300);
  await expect(exit, 'a focused way out stays visible').toHaveCSS('opacity', '1');
  // The page is a projector's: still the client's colours, answers counted, readable meta text.
  await expect(meta(page)).toContainText(/answers from 3 iPads/);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(display(page)).toHaveAttribute('data-idle', 'true', { timeout: 8000 });
  await shoot(page, 'live-display-fullscreen-1920x1080', { full: false });

  // Escape leaves it. (Where the browser gave the whole screen, Escape is the browser's own and it ends it the same way.)
  await page.keyboard.press('Escape');
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  await expect(page.locator('.shell__bar')).not.toHaveAttribute('inert', '');
  await expect.poll(async () => (await sizes()).prompt).toBeCloseTo(normal.prompt, 0);

  // The type is the window's: smaller on a laptop (1.35 at 1366 wide) than on the wall screen (1.9 at 1920).
  await page.setViewportSize({ width: 1366, height: 768 });
  await enterFullScreen(page);
  await expect.poll(async () => (await sizes()).title / normal.title).toBeCloseTo(1.35 / 1.9, 1);
  await page.keyboard.press('Escape');
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');

  // The button leaves it too, and so does ending the browser's own full screen from outside.
  await enterFullScreen(page);
  await exit.click();
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null), { message: 'the browser\'s own full screen ended too' }).toBe(true);
  await enterFullScreen(page);
  if (await page.evaluate(() => document.fullscreenElement !== null)) {
    await page.evaluate(() => document.exitFullscreen());
    await expect(display(page), 'the browser ended its full screen by itself: so does the display').toHaveAttribute('data-presenting', 'false');
  } else {
    await page.keyboard.press('Escape');
    await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  }
});

test('Full screen on a phone and a tablet: the cards fit, nothing scrolls sideways, and the way out is a tap', async ({ page }) => {
  await liveKroger();
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(cards(page).first()).toBeVisible();
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(500); // the charts lay themselves out again for the new width
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), { message: `the page stops scrolling sideways at ${viewport.width}`, timeout: 5000 }).toBe(true);
    // (D7: Results keeps its 44 px, the Live display among it; the bar and the breadcrumb are the admin page's, 36 px since Prompt 52.)
    // (Every question's card is looked at, one at a time: every control, a chart's bars and a word of the written answers among them, keeps its 44 px.)
    await eachQuestion(page, async (at) => {
      await expectFits(page, `Live display at ${viewport.width}, question ${at}`, 44, { within: '.live', except: 'nav' });
    });
    await expectFits(page, `Live display at ${viewport.width}, the page around it`, 32);
    await shoot(page, `live-display-${viewport.width}x${viewport.height}`, { full: false });
    // The two popups fit too: they hold the controls that were on the page.
    const options = await openOptions(page);
    await expectFits(page, `Display options at ${viewport.width}`, 44, { within: '[data-testid="display-options"]', except: '.modal__actions' });
    await options.getByRole('button', { name: 'Close' }).click();
  }
  await page.setViewportSize({ width: 820, height: 1180 });
  await enterFullScreen(page);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shoot(page, 'live-display-fullscreen-820x1180', { full: false });
  await display(page).getByRole('button', { name: 'Exit full screen' }).tap().catch(() => display(page).getByRole('button', { name: 'Exit full screen' }).click());
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');
});

test('on a tablet a bar of a chart on the page is 44 px for a finger', async ({ page }) => {
  await liveKroger();
  await page.setViewportSize({ width: 820, height: 1180 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const heights: number[] = [];
  await eachQuestion(page, async () => {
    heights.push(...await cards(page).locator('[data-mark]:not(.words__word)').evaluateAll((marks) => marks.map((mark) => mark.getBoundingClientRect().height)));
  });
  expect(heights.length, 'there are bars to measure').toBeGreaterThan(0);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(43.5);
});

// ---- Full screen: one question at a time, and the whole card on the screen (Phase 7c) ---------------------------------------------------

/** Where the card on screen is, and whether any of it is cut off: everything a projector would lose. */
const placed = (page: Page) => page.evaluate(() => {
  const box = (element: Element | null) => { const rect = element?.getBoundingClientRect(); return rect ? { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height } : null; };
  const live = document.querySelector('section.live') as HTMLElement;
  const card = document.querySelector('.result-card') as HTMLElement;
  return {
    cards: document.querySelectorAll('.result-card').length,
    view: { width: window.innerWidth, height: window.innerHeight },
    card: box(card),
    chart: box(card.querySelector('.result-card__body')),
    count: box(card.querySelector('.result-card__meta')),
    prompt: box(card.querySelector('.result-card__prompt')),
    comments: box(card.querySelector('.words__comments')),
    cut: card.scrollHeight - card.clientHeight,
    displayCut: live.scrollHeight - live.clientHeight,
    pager: box(document.querySelector('.live__pager')),
    scale: getComputedStyle(live).getPropertyValue('--chart-scale'),
    eyebrow: document.querySelector('.live__eyebrow')?.textContent ?? '',
  };
});

/** The least height of a chart that is read from the back of a room. */
const READABLE = 140;

/** The whole card is inside the window, and nothing in it is cut off by the card's own edge. */
async function expectWholeCard(page: Page, label: string, { chartAtLeast = READABLE } = {}) {
  const at = await placed(page);
  expect(at.cards, `${label}: one card`).toBe(1);
  expect(at.card!.x, `${label}: left`).toBeGreaterThanOrEqual(0);
  expect(at.card!.y, `${label}: top`).toBeGreaterThanOrEqual(0);
  expect(at.card!.right, `${label}: right`).toBeLessThanOrEqual(at.view.width + 0.5);
  expect(at.card!.bottom, `${label}: bottom ${at.card!.bottom} against ${at.view.height}`).toBeLessThanOrEqual(at.view.height + 0.5);
  expect(at.cut, `${label}: the card's own contents run ${at.cut}px past its edge`).toBeLessThanOrEqual(1);
  expect(at.displayCut, `${label}: the display scrolls`).toBeLessThanOrEqual(1);
  // The question, its count, and the chart (its scale and labels too) are all within the card.
  for (const [name, part] of [['prompt', at.prompt], ['count', at.count], ['chart', at.chart], ['written answers', at.comments]] as const) {
    if (!part) continue;
    expect(part.bottom, `${label}: the ${name} is within the card`).toBeLessThanOrEqual(at.card!.bottom + 1);
    expect(part.right, `${label}: the ${name} is within the card`).toBeLessThanOrEqual(at.card!.right + 1);
    expect(part.y, `${label}: the ${name} is within the card`).toBeGreaterThanOrEqual(at.card!.y - 1);
  }
  if (at.chart) expect(at.chart.height, `${label}: a chart you can read`).toBeGreaterThan(chartAtLeast);
  // The controls are on the screen too.
  expect(at.pager!.bottom, `${label}: the controls`).toBeLessThanOrEqual(at.view.height + 0.5);
  return at;
}

const SIZES = [
  { width: 1920, height: 1080, name: '1920x1080' }, // a wall screen, or a 1080p projector
  { width: 1366, height: 768, name: '1366x768' }, // a laptop
  { width: 1280, height: 720, name: '1280x720' }, // a 720p projector
  { width: 1024, height: 768, name: '1024x768' }, // an iPad on its side
];

test('Full screen shows ONE question at a time, and the whole card fits: 1920x1080, 1366x768, 1280x720 and 1024x768, for every kind of question', async ({ page }) => {
  test.setTimeout(180_000);
  await liveKroger();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const total = await questionCount(page);
  expect(total).toBeGreaterThanOrEqual(8);
  const prompts = new Set<string>();
  for (const size of SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await enterFullScreen(page);
    await expect(cards(page)).toHaveCount(1);
    await expect(page.locator('.live__eyebrow')).toContainText(`Question 1 of ${total}`);
    for (let index = 0; index < total; index += 1) {
      await page.waitForTimeout(600); // the bars draw in once (400 ms), so the picture shows them settled and the measure is of the finished card
      const at = await expectWholeCard(page, `${size.name}, question ${index + 1} of ${total}`);
      prompts.add((await page.locator('.result-card__prompt').textContent()) ?? '');
      if (index === 0) await shoot(page, `live-display-fit-${size.name}`, { full: false });
      if (index === 0) expect(at.eyebrow).toContain('Question 1 of');
      await page.keyboard.press('ArrowRight');
    }
    // Round again: after the last, the first.
    await expect(page.locator('.live__eyebrow')).toContainText(`Question 1 of ${total}`);
    await page.keyboard.press('Escape');
    await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  }
  // Every question was on the screen, once each: bar charts, the ranking and the written answers among them.
  expect(prompts.size).toBe(total);
  expect([...prompts]).toEqual(expect.arrayContaining(['Rank what mattered most', 'What would you change?']));
});

test('at 1280x720 a ranking of three and a true or false have a chart you can read', async ({ page }) => {
  const live = await liveKroger();
  const quizId = await addActivity('c-kroger', { title: 'Quiz', questions: [{ prompt: 'True or false: the harbour opened in 1887.', type: 'true-false', options: [['True', true], ['False', false]] }] });
  await ds.updateSession(live.session.id, { sectionIds: [...((await ds.getSession(live.session.id)) as { sectionIds: string[] }).sectionIds, quizId] });
  await ds.saveParticipantResponses({
    trackId: live.tracks[0].id, sessionId: live.session.id, clientId: 'c-kroger',
    responses: [{ questionId: `${quizId}-q0`, answer: `${quizId}-q0-o0`, firstAnswer: `${quizId}-q0-o0`, attempts: 1, correct: true, answeredAt: new Date().toISOString() }],
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await enterFullScreen(page);
  const heights: number[] = [];
  for (const prompt of ['Rank what mattered most', 'True or false: the harbour opened in 1887.']) {
    await goToQuestion(page, prompt);
    await page.waitForTimeout(600); // (the fit has settled)
    heights.push((await placed(page)).chart!.height);
  }
  expect(Math.min(...heights), `the charts are ${heights.map(Math.round).join(' and ')} px`).toBeGreaterThan(READABLE);
});

test('a question too long for the room is made smaller until the card is whole, and a ranking of eight, a wall of written answers, a scale, a multi-select and a true or false fit too', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await ds.activateClient('c-kroger', today);
  const long = Array.from({ length: 20 }, (_unused, index) => `part ${index + 1} of a question that goes on and on and asks about a great many things at once`).join(', ');
  const extraId = await addActivity('c-kroger', {
    title: 'Stress',
    questions: [
      { prompt: long, type: 'single-select', options: [['A fairly long answer that wraps', null], ['Another long answer that also wraps onto lines', null], ['Short', null], ['Medium answer', null]] },
      { prompt: 'Rank all eight, most important first', type: 'ranked-voting', options: Array.from({ length: 8 }, (_unused, index) => [`Priority number ${index + 1}`, null] as [string, null]) },
      { prompt: 'What would you change?', type: 'open-text-feedback', options: [] },
      { prompt: 'Scale: how confident are you in the plan?', type: 'confidence-continuum', options: [['Not confident', null], ['Fairly confident', null], ['Very confident', null]] },
      { prompt: 'Pick any: which channels do you use?', type: 'multi-select', options: [['Phone', null], ['Email', null], ['App', null], ['In person', null], ['Post', null]] },
      { prompt: 'True or false: the harbour opened in 1887.', type: 'true-false', options: [['True', true], ['False', false]] },
    ],
  });
  await ds.updateSession(session.id, { sectionIds: [...(session.sectionIds ?? []), extraId] }); // (Prompt 52, Phase 3: a session lists its own activities; nothing joins it by itself)
  // Forty people with a written answer each (more than a card can show), a pick on the scale, any number of channels, and true or false.
  for (let index = 0; index < 40; index += 1) {
    const track = await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger');
    const answer = (questionId: string, value: unknown) => ({ questionId, answer: value, firstAnswer: value, attempts: 1, correct: null, answeredAt: new Date().toISOString() });
    await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [
      { ...answer(`${extraId}-q2`, `Comment ${index + 1}: a sentence of some length about what to change`) },
      answer(`${extraId}-q3`, `${extraId}-q3-o${index % 3}`),
      answer(`${extraId}-q4`, [`${extraId}-q4-o${index % 5}`, `${extraId}-q4-o${(index + 2) % 5}`]),
      answer(`${extraId}-q5`, `${extraId}-q5-o${index % 2}`),
    ] });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(cards(page).first()).toBeVisible();
  for (const size of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await enterFullScreen(page);
    await expect(cards(page)).toHaveCount(1);
    const scaleOfFirst = Number((await placed(page)).scale);
    const seen = new Map<string, number>();
    const kind = async (heading: string) => (heading.startsWith('part 1 of') ? 'long' : heading.startsWith('Rank all eight') ? 'ranking'
      : heading.startsWith('Scale:') ? 'scale' : heading.startsWith('Pick any') ? 'multi' : heading.startsWith('True or false') ? 'truefalse'
        : heading.startsWith('What would you change') && (await cards(page).locator('.words__comment').count()) > 5 ? 'written' : '');
    for (let guard = 0; guard < 40 && seen.size < 6; guard += 1) {
      const heading = (await cards(page).locator('.result-card__prompt').textContent()) ?? '';
      const which = await kind(heading);
      if (which && !seen.has(which)) {
        await page.waitForTimeout(1400); // the card is laid out again for each step the type is made smaller
        await shoot(page, `live-display-fit-${which}-${size.width}x${size.height}`, { full: false });
        // (A question of 1,700 characters leaves the chart little room, but the card is whole: that is what the shrinking is for.)
        const at = await expectWholeCard(page, `${size.width}x${size.height}: ${which}`, { chartAtLeast: which === 'long' ? 60 : which === 'scale' ? 80 : 140 });
        seen.set(which, Number(at.scale));
        if (which === 'written') {
          // 40 answers cannot all be shown, and the card says how many it left out instead of cutting them off without a word.
          await expect(cards(page).locator('.words__more')).toContainText(/\d+ more written answers are not shown/);
        }
      }
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(120);
    }
    expect([...seen.keys()].sort(), 'every kind was on the screen').toEqual(['long', 'multi', 'ranking', 'scale', 'truefalse', 'written']);
    expect(seen.get('long')!, 'the long question is smaller than an ordinary one, and whole').toBeLessThan(scaleOfFirst);
    await page.keyboard.press('Escape');
    await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  }
});

test('Previous and Next, and the left and right arrow keys, walk the questions and go round at either end', async ({ page }) => {
  test.setTimeout(90_000);
  await liveKroger();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.install({ time: new Date() });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const total = await questionCount(page);
  await enterFullScreen(page);
  const prompt = () => page.locator('.result-card__prompt').textContent();
  const place = () => page.locator('.live__eyebrow').textContent();
  const first = await prompt();
  expect(await place()).toContain(`Question 1 of ${total}`);
  const next = page.getByRole('button', { name: 'Next question' });
  const previous = page.getByRole('button', { name: 'Previous question' });

  await next.click();
  expect(await place()).toContain(`Question 2 of ${total}`);
  const second = await prompt();
  expect(second).not.toBe(first);
  await page.keyboard.press('ArrowRight');
  expect(await place()).toContain(`Question 3 of ${total}`);
  await page.keyboard.press('ArrowLeft');
  expect(await place()).toContain(`Question 2 of ${total}`);
  expect(await prompt()).toBe(second);
  await previous.click();
  expect(await prompt()).toBe(first);
  // Round again at either end.
  await previous.click();
  expect(await place()).toContain(`Question ${total} of ${total}`);
  await next.click();
  expect(await place()).toContain('Question 1 of');
  await page.keyboard.press('ArrowLeft');
  expect(await place()).toContain(`Question ${total} of ${total}`);
  await page.keyboard.press('ArrowRight');
  expect(await prompt()).toBe(first);
  // A key with a modifier is the browser's own (alt + arrow is Back), and moves nothing.
  await page.keyboard.press('Alt+ArrowRight');
  expect(await prompt()).toBe(first);

  // Moving about is not a request: with the page's clock held (so the display's own timer cannot fire), six moves send nothing.
  await holdClock(page);
  await page.waitForTimeout(800);
  const sent: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/api/')) sent.push(request.url()); });
  for (let index = 0; index < 6; index += 1) await next.click();
  await page.keyboard.press('ArrowLeft');
  expect(sent, 'seven moves, no request').toEqual([]);
  // The controls are targets of 44px or more.
  for (const control of [next, previous, page.getByRole('switch', { name: 'Auto-advance every 15 s' })]) {
    const box = (await control.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect(box.width).toBeGreaterThanOrEqual(43.5);
  }
});

test('the controls fade with the way out when the pointer is idle, and come back on any movement, a touch or a key', async ({ page }) => {
  await liveKroger();
  await page.setViewportSize({ width: 1280, height: 720 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await enterFullScreen(page);
  const pager = page.locator('.live__pager');
  const exit = display(page).getByRole('button', { name: 'Exit full screen' });
  await expect(pager).toHaveCSS('opacity', '1');
  // Press Next with the mouse (that leaves the button focused, but not "focus-visible"): the controls still fade.
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(display(page)).toHaveAttribute('data-idle', 'true', { timeout: 8000 });
  await expect(pager).toHaveCSS('opacity', '0');
  await expect(exit).toHaveCSS('opacity', '0');
  expect(await display(page).evaluate((element) => getComputedStyle(element).cursor)).toBe('none');
  // The card does not move or change size when they fade: the room for them is kept.
  const before = (await placed(page)).card!;
  await page.mouse.move(600, 400);
  await expect(display(page)).toHaveAttribute('data-idle', 'false');
  await expect(pager).toHaveCSS('opacity', '1');
  await expect(exit).toHaveCSS('opacity', '1');
  const after = (await placed(page)).card!;
  expect([after.x, after.y, after.width, after.height]).toEqual([before.x, before.y, before.width, before.height]);
  // A key brings them back too (an arrow key moves, and shows them).
  await expect(display(page)).toHaveAttribute('data-idle', 'true', { timeout: 8000 });
  await page.keyboard.press('ArrowRight');
  await expect(display(page)).toHaveAttribute('data-idle', 'false');
  await expect(pager).toHaveCSS('opacity', '1');
  // A control reached by the keyboard stays in view while the rest fades: the way out, and then a control of the pager. (A key press came last, so a
  // script's focus() is a keyboard focus, as Tab would make it.)
  await page.keyboard.press('ArrowRight');
  await focusWithKeys(page, exit);
  await page.waitForTimeout(3400);
  await expect(display(page)).toHaveAttribute('data-idle', 'true');
  await expect(exit, 'the way out, reached by the keyboard, stays visible').toHaveCSS('opacity', '1');
  await expect(pager, 'while the controls fade').toHaveCSS('opacity', '0');
  await focusWithKeys(page, page.getByRole('button', { name: 'Previous question' }));
  await page.waitForTimeout(3400);
  await expect(pager, 'a control of the pager, reached by the keyboard, stays visible').toHaveCSS('opacity', '1');
});

test('Auto-advance works on the page too, where a second screen shows the wall without full screen: the question changes every 15 seconds, and a move by hand holds it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'it runs on Playwright\'s clock, as the test below does');
  await liveKroger();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.install({ time: new Date() });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const total = await questionCount(page);
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  const auto = page.getByRole('switch', { name: 'Auto-advance every 15 s' });
  /** Moves the page's clock on, a second at a time so that what it asks the server for arrives. */
  const run = async (ms: number) => { for (let done = 0; done < ms; done += 1000) { await page.clock.runFor(Math.min(1000, ms - done)); await page.waitForTimeout(30); } };
  const at = (question: number) => expect(place(page)).toContainText(`Question ${question} of ${total}`);

  // Off by default: nothing moves.
  await expect(auto).toHaveAttribute('aria-checked', 'false');
  await run(20_000);
  await at(1);

  await auto.click();
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await run(14_000);
  await at(1);
  await run(1_500);
  await at(2);
  // A move by hand starts the 15 seconds again.
  await run(10_000);
  await page.getByRole('button', { name: 'Next question' }).click();
  await run(14_000);
  await at(3);
  await run(1_500);
  await at(4);

  // Off again: it stays where it is.
  await auto.click();
  await expect(auto).toHaveAttribute('aria-checked', 'false');
  await run(20_000);
  await at(4);

  // Full screen starts with it off, whatever the page had.
  await auto.click();
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await enterFullScreen(page);
  await expect(auto).toHaveAttribute('aria-checked', 'false');
});

test('Auto-advance is off until it is switched on, then moves to the next question every 15 seconds and goes round; a move by hand or a hidden tab holds it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'it runs on Playwright\'s clock, as the other clock-driven specs do (WebKit drops the boundary of a fulfilled $batch)');
  test.setTimeout(90_000);
  await liveKroger();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.install({ time: new Date() });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const total = await questionCount(page);
  await enterFullScreen(page);
  const place = async () => Number(((await page.locator('.live__eyebrow').textContent()) ?? '').match(/Question (\d+) of/)?.[1]);
  const auto = page.getByRole('switch', { name: 'Auto-advance every 15 s' });
  /** Moves the page's clock on, a second at a time so that what it asks the server for arrives. */
  const run = async (ms: number) => { for (let done = 0; done < ms; done += 1000) { await page.clock.runFor(Math.min(1000, ms - done)); await page.waitForTimeout(30); } };

  // Off by default: a minute goes by and nothing moves.
  await expect(auto).toHaveAttribute('aria-checked', 'false');
  await expect(auto).toContainText('Off');
  await run(60_000);
  expect(await place()).toBe(1);

  await auto.click();
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await expect(auto).toContainText('On');
  await run(14_000);
  expect(await place(), '14 s: not yet').toBe(1);
  await run(1_500);
  expect(await place(), '15 s: the next one').toBe(2);
  await run(15_000);
  expect(await place()).toBe(3);

  // A move by hand starts the 15 seconds again, so the question you went to is not taken away at once.
  await run(10_000);
  await page.keyboard.press('ArrowRight');
  expect(await place()).toBe(4);
  await run(14_000);
  expect(await place(), '14 s after a move by hand').toBe(4);
  await run(1_500);
  expect(await place()).toBe(5);

  // A hidden tab holds it; shown again, it starts a fresh 15 seconds.
  await setHidden(page, true);
  await run(60_000);
  expect(await place(), 'a minute hidden: it did not move').toBe(5);
  await setHidden(page, false);
  await run(14_000);
  expect(await place(), 'shown again: a fresh 15 s').toBe(5);
  await run(1_500);
  expect(await place()).toBe(6);

  // It goes round: from the last to the first.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await place(), 'from 6, six back: the last').toBe(total);
  await run(15_500);
  expect(await place(), 'and then round to the first').toBe(1);

  // Switched off again, it stops; leaving full screen puts it back to off.
  await auto.click();
  await expect(auto).toHaveAttribute('aria-checked', 'false');
  await run(60_000);
  expect(await place()).toBe(1);
  await auto.click();
  await page.keyboard.press('Escape');
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  await enterFullScreen(page);
  await expect(page.getByRole('switch', { name: 'Auto-advance every 15 s' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.live__eyebrow')).toContainText('Question 1 of');
});

// ---- The exports, from the admin page --------------------------------------------------------------------------------

test('Export CSV downloads exactly the rows the tally has, through the one reader of answers', async ({ page }) => {
  const live = await liveKroger();
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(meta(page)).toContainText(/7 answers/);
  const files = await openDownload(page);
  const download = page.waitForEvent('download');
  await files.getByRole('button', { name: 'Summary by activity (CSV)' }).click();
  const file = await download;
  // Phase 13: the summary by activity, with the client's name in every row.
  expect(file.suggestedFilename()).toBe(`summary-by-activity-${live.session.id}-${new Date().toISOString().slice(0, 10)}.csv`);
  const text = (await readFile((await file.path())!, 'utf8')).replace(/^﻿/, '');
  // What the exporter writes for the session as dataService reads it now: the same file, to the byte.
  expect(text).toBe(resultsToCsv(await readSessionResults(live.session.id), { name: 'Kroger' }));
  expect(text.split('\r\n')[0]).toBe('Client,Session date,Activity,Question number,Question,Question type,Option,Answers,Share of answers (%),Rank or score,Correct option,Top choice,Answers to this question,Takeaway');
  expect(text).toContain('Great Western Tea co.,2,67,');
  expect(text).toContain('Faster check-in');
  await expect(files.getByRole('status').filter({ hasText: /^Saved summary-by-activity-.*\.csv$/ })).toBeVisible();
});

test('Export PDF and Export PPT download real files from the admin page, branded with the session\'s client and this product\'s name', async ({ page }) => {
  const live = await liveKroger();
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(meta(page)).toContainText(/7 answers/);

  const files = await openDownload(page);
  const pdfDownload = page.waitForEvent('download');
  await files.getByRole('button', { name: 'PDF pack', exact: true }).click();
  const pdf = await readFile(((await (await pdfDownload).path()))!);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  const pdfText = pdf.toString('latin1');
  expect(pdfText).toContain('/Creator (Pursuit Managed Services)');
  // (Since Phase 13 the pack embeds Open Sans and its pages are compressed: the words are read as a reader gets them.)
  const read = await inspectPdf(pdf);
  const words = squash(read.pages.map((each) => each.text).join(' '));
  expect(words).toContain('Kroger');
  expect(words).toContain(squash("Kroger's History"));
  expect(squash(read.pages[0].text)).toContain(squash('What each activity found'));
  expect(pdf.length).toBeGreaterThan(5000);

  const pptDownload = page.waitForEvent('download');
  await files.getByRole('button', { name: 'PowerPoint pack', exact: true }).click();
  const file = await pptDownload;
  expect(file.suggestedFilename()).toBe(`results-${live.session.id}-${new Date().toISOString().slice(0, 10)}.pptx`);
  const archive = await JSZip.loadAsync(await readFile((await file.path())!));
  const slide = await archive.file('ppt/slides/slide1.xml')!.async('string');
  expect(slide).toContain('Kroger');
  // (Prompt 34: the pack wears the app's look, its titles in the deep green, and no client colour; the client's name and logo stay.)
  expect(slide).not.toContain(Object.values(legacyColours({ primary: '#045BCC' }))[0].slice(1));
  expect(slide).toContain('046A38');
  expect(await archive.file('docProps/app.xml')!.async('string')).toContain('<Company>Pursuit Managed Services</Company>');
  // Neither export left the page in a bad state.
  await expect(files.getByRole('button', { name: 'PowerPoint pack', exact: true })).toBeEnabled();
  await expect(files.getByRole('status')).toHaveText(/^Saved results-.*\.pptx$/);
  await expect(page.getByRole('alert'), 'no file failed').toHaveCount(0);
  await expect(display(page).locator('.live__status'), 'and the wall says nothing is wrong').toHaveCount(0);
});

test('each session\'s exports use that session\'s client colours: Domino\'s PPT is Domino\'s, not the live client\'s', async ({ page }) => {
  await liveKroger();
  const { session: dominos } = await ds.activateClient('c-dominos', today);
  await useServer(page, local);
  await page.goto(`${adminUrl}#live-display/kroger-${today}`);
  await unlock(page);
  await expect(wallTitle(page)).toHaveText('Kroger');
  const files = await openDownload(page);
  const download = page.waitForEvent('download');
  await files.getByRole('button', { name: 'PowerPoint pack', exact: true }).click();
  const slide = await (await JSZip.loadAsync(await readFile(((await (await download).path()))!))).file('ppt/slides/slide1.xml')!.async('string');
  expect(slide).toContain('Kroger');
  expect(slide).not.toContain("Domino's");
  expect(dominos.id).toBe(`dominos-${today}`);
});

// ---- The old address, and addresses of the display --------------------------------------------------------------------

test('the old participant address #/master-results/<id> only says where results went, reads nothing, and links to the admin page in the same folder', async ({ page }) => {
  const live = await liveKroger();
  const requests = await useServer(page, local);
  await page.goto(`${participantUrl}#/master-results/${live.session.id}`);
  await expect(page.getByRole('heading', { name: 'Results have moved to the admin page' })).toBeVisible();
  const link = page.getByRole('link', { name: 'Open the live display' });
  const href = (await link.getAttribute('href'))!;
  expect(href).toBe(new URL(`admin.html#live-display/${live.session.id}`, page.url()).href);
  expect(new URL(href).pathname).toBe(adminUrl);
  // It sent no request to the API at all, and the page carries none of the export code.
  expect(requests, 'the notice reads nothing').toEqual([]);
  expect(await page.evaluate(() => ({ jspdf: typeof (window as unknown as { jspdf?: unknown }).jspdf, pptx: typeof (window as unknown as { PptxGenJS?: unknown }).PptxGenJS, charts: document.querySelectorAll('canvas').length }))).toEqual({ jspdf: 'undefined', pptx: 'undefined', charts: 0 });
  await expect(page.getByRole('button', { name: /Export/ })).toHaveCount(0);
  // With no session in the address it points at the display of whatever is live.
  await page.goto(`${participantUrl}#/master-results`);
  await expect(page.getByTestId('moved-link')).toHaveAttribute('href', new URL('admin.html#live-display', page.url()).href);
  // The link works: the admin page asks for its PIN, and then opens the display.
  await page.getByTestId('moved-link').click();
  await unlock(page);
  await expect(wallTitle(page)).toHaveText('Kroger');
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);
  await shoot(page, 'live-display-moved-notice-phone', { full: false });
});

test('the notice on a phone and a desktop: nothing scrolls sideways', async ({ page }) => {
  const live = await liveKroger();
  await useServer(page, local);
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto(`${participantUrl}#/master-results/${live.session.id}`);
    await expect(page.getByRole('heading', { name: 'Results have moved to the admin page' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shoot(page, `live-display-moved-notice-${viewport.width}`, { full: false });
  }
});

test('the address #live-display opens whichever session is live, and a picker when none is; #live-display/<id> opens that session; an unknown id says so', async ({ page, browser }) => {
  const live = await liveKroger();
  await useServer(page, local);
  await page.goto(`${adminUrl}#live-display`);
  await unlock(page);
  await expect(wallTitle(page)).toHaveText('Kroger');
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);
  // A reload (after the PIN) comes back to it.
  await page.reload();
  await unlock(page);
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);

  // Nothing live: a list of sessions to choose from, and choosing one opens it.
  await ds.stopLive(live.session.id); // (Prompt 72: it emptied the settings item's pointer)
  const second = await another(browser, local);
  await second.page.goto(`${adminUrl}#live-display`);
  await unlock(second.page);
  await expect(second.page.getByRole('status').filter({ hasText: 'Nothing is live. Choose a session.' })).toBeVisible();
  await second.page.getByRole('button', { name: new RegExp(`Kroger · ${today}`) }).click();
  await expect(wallTitle(second.page)).toHaveText('Kroger');
  await expect(second.page).toHaveURL(new RegExp(`#live-display/${live.session.id}$`));
  await expect(meta(second.page)).toContainText(/7 answers from 3 iPads/);
  await second.context.close();

  // A session that does not exist: a clear message and a way to try again.
  await page.goto('about:blank');
  await page.goto(`${adminUrl}#live-display/no-such-session`);
  await unlock(page);
  await expect(page.getByRole('alert')).toContainText('That session no longer exists');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  // An address changed by hand in a tab that is already open is followed: no reload, no new PIN.
  await page.evaluate((hash) => { window.location.hash = hash; }, `#live-display/${live.session.id}`);
  await expect(wallTitle(page)).toHaveText('Kroger');
  await expect(meta(page)).toContainText(/7 answers from 3 iPads/);
  await page.evaluate(() => { window.location.hash = '#clients'; });
  await expect(page.getByRole('tab', { name: 'Clients' })).toHaveAttribute('aria-selected', 'true');
  await expect(display(page)).toHaveCount(0);
});

test('"Open the wall on a second screen" is a link to the same session\'s wall display on the admin page, and a tab opened from it shows it after the PIN', async ({ page, context }) => {
  const live = await liveKroger();
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  const link = (await openOptions(page)).getByRole('link', { name: 'Open the wall on a second screen' });
  await expect(link).toHaveAttribute('target', '_blank');
  // Phase 11a: the new tab is the wall (no names in it), told apart from the facilitator's own view by the end of its address.
  expect(new URL((await link.getAttribute('href'))!).hash).toBe(`#live-display/${live.session.id}/wall`);
  const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await useServer(tab, local);
  await unlock(tab);
  await expect(wallTitle(tab)).toHaveText('Kroger');
  await expect(meta(tab)).toContainText(/7 answers from 3 iPads/);
  // No names on it, and no switch that would show them.
  await expect(tab.getByRole('switch', { name: /Names shown/ })).toHaveCount(0);
  await expect(tab.getByTestId('wall-no-names')).toHaveText('Names are never shown on the room display.');
  await eachQuestion(tab, async (at) => { expect(await display(tab).innerText(), `question ${at}: no name`).not.toMatch(A_PERSON); });
});

test('every capability the Master screen had is in the Live display: live tally, counts, brand colours, Full screen, CSV, PDF, PowerPoint, a session picker, Try again', async ({ page }) => {
  await liveKroger();
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(meta(page)).toContainText(/\d+ answers from \d+ iPads · updated /);
  await expect(display(page).locator(`.result-card :is(${CHART})`).first()).toBeVisible();
  const options = await openOptions(page);
  await expect(options.getByRole('button', { name: 'Show the wall full screen' })).toBeEnabled();
  await options.getByRole('button', { name: 'Close' }).click();
  await expect(options).toHaveCount(0);
  const files = await openDownload(page);
  for (const name of ['Summary by activity (CSV)', 'PDF pack', 'PowerPoint pack']) await expect(files.getByRole('button', { name, exact: true }), name).toBeEnabled();
  expect((await brandOf(page))[0]).toMatch(/^#[0-9A-F]{6}$/);
});

// Prompt 34: the wall's dark data look, read from the back of a room. At 1920 by 1080 each question's hero figure is 96 px or more and every label
// 28 px or more; the wall is flat black; neither the wall at 1366 or 1920 nor the admin view scrolls sideways; the headline's figures are Bold and
// one measure is underlined, never an answer.
test('the wall at 1080p: a hero figure of 96 px, labels of 28 px, flat deep green with a white card for a client with no colour, the headline\'s figures in Bold, no sideways scroll', async ({ page }) => {
  await liveKroger();
  // (Prompt 78: the wall is in the client's brand; the design's deep green is a client's with no colour of its own, Prompt 79. Kroger's own blue is
  // held by the first test here, and by the last one in both looks.)
  await ds.updateClient('c-kroger', { theme: null, primaryColor: '', secondaryColor: '' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(meta(page)).toContainText(/answers from/);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Results');
  await enterFullScreen(page);
  expect(await display(page).evaluate((element) => getComputedStyle(element).backgroundImage)).toBe('none');
  // (Prompt 38: no pure black anywhere, still flat: no gradient, no picture. Prompt 41: the dark wall was the brand's #222222. Prompt 59, at the
  // owner's word: the wall is the design's page 57, a deep green #12251E, with the question on a white card.)
  expect(await display(page).evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(18, 37, 30)');
  expect(await display(page).locator('.result-card').evaluate((element) => getComputedStyle(element).backgroundColor), 'the question on a white card').toBe('rgb(255, 255, 255)');
  // (Prompt 60, design page 57: the three figures are a band of their own, under the heading; the place is on the ground, over the card. Since Prompt
  // 78 the band is worked out from the ground, a little lighter: rgb(46, 63, 57), where the design's own was rgb(43, 71, 57).)
  expect(await display(page).getByTestId('wall-figures').evaluate((element) => getComputedStyle(element).backgroundColor), 'the three figures on the band').toBe('rgb(46, 63, 57)');
  expect(await display(page).locator('.live__eyebrow').evaluate((element) => getComputedStyle(element).backgroundColor), 'the place on the ground').toBe('rgba(0, 0, 0, 0)');
  const hero = display(page).getByTestId('wall-hero');
  await expect(hero).toBeVisible();
  const px = (selector: string) => display(page).locator(selector).evaluateAll((elements) => elements.map((element) => parseFloat(getComputedStyle(element).fontSize)));
  for (const size of await px('.result-card__hero-figure')) expect(size).toBeGreaterThanOrEqual(96);
  for (const size of await px('.result-card__hero-context, .result-card__meta, .live__eyebrow, .bars__ticks, .bars__tag, .result-card__tool')) expect(size).toBeGreaterThanOrEqual(28);
  const strong = await display(page).locator('.result-card__headline strong').allTextContents();
  for (const text of strong) expect(text).toMatch(/^\d+(\.\d)?%?$/);
  expect(await display(page).locator('.result-card__headline .result-card__measure').count()).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1920);
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await page.setViewportSize({ width: 1366, height: 768 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1366);
});

// Prompt 56, Phase 5 (design page 55, "Full Screen Result"): the wall says whose display it is and that it is live, shows the session's three
// lead figures, and says that names are never shown. Nothing of a person is on it: the figures are counts and a percentage. (Prompts 78 and 79: the
// page is the wall too, and the names line is in the footer, under the card and over the controls.) Prompt 60 (design
// page 57, at the owner's word): the heading is the session's own, its client and day under it, with how many answered and when as a quiet line
// beside them; "Deloitte. / Live display" over it; the three figures a band of their own under it. The question's card still fits whole at
// 1920 by 1080 and at 1280 by 720, in Dark and in Light, with its 96 px hero figure at 1080p.
test('Prompt 56 and 60: the wall is headed by its session, the three lead figures are a band of their own, the names line, no name anywhere, the card whole', async ({ page }) => {
  const { session } = await liveKroger();
  const client = (await ds.getClient('c-kroger')) as { name: string };
  const heading = wallHeadingOf(session as unknown as { id: string; title?: string; date?: string }, client.name);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openAdmin(page, local);
  await page.getByRole('button', { name: 'Live display in Results' }).click(); // (Prompt 72: by its whole name; the Live now card has a "Live display" of its own)
  await expect(meta(page)).toContainText(/answers from/);
  // (Prompt 78: the page is the wall, so its figures, its Live mark and its names line are on the page as well.)
  await expect(display(page).getByTestId('wall-figures').locator('[data-wall-figure]')).toHaveCount(3);
  await expect(display(page).getByTestId('wall-live')).toHaveText('Live');
  await expect(display(page).getByTestId('wall-no-names')).toBeVisible();
  expect(await display(page).innerText(), 'no name on the page').not.toMatch(A_PERSON);
  await enterFullScreen(page);
  await expect(display(page).getByRole('heading', { level: 2 })).toHaveText(heading.title);
  await expect(display(page).getByTestId('wall-day')).toHaveText(heading.line);
  await expect(meta(page), 'how many answered and when, kept').toContainText(/answers from 3 iPads · updated/);
  await expect(display(page).locator('.live__wall-eyebrow')).toHaveText('Deloitte. / Live display');
  await expect(display(page).getByTestId('wall-live')).toHaveText('Live');
  const figures = display(page).getByTestId('wall-figures');
  await expect(figures.locator('[data-wall-figure]')).toHaveCount(3);
  await expect(figures.locator('[data-wall-figure="guests"]')).toHaveText('Guests 3');
  await expect(figures).toContainText('Finished every activity');
  await expect(figures).toContainText('Confidence shift');
  await expect(display(page).getByTestId('wall-no-names')).toHaveText('Names are never shown on the room display.');
  const words = await display(page).innerText();
  expect(words, 'no name on the wall').not.toMatch(A_PERSON);
  const box = async (selector: string) => (await display(page).locator(selector).first().boundingBox())!;
  for (const [width, height, look] of [[1920, 1080, 'Dark'], [1280, 720, 'Dark'], [1920, 1080, 'Light'], [1280, 720, 'Light']] as const) {
    // (A window in the browser's own full screen cannot be resized: out, the size and the look, and in again.)
    await page.getByRole('button', { name: 'Exit full screen' }).click();
    await page.setViewportSize({ width, height });
    await enterFullScreen(page, look);
    const at = `${width}x${height} ${look}`;
    await expect.poll(async () => (await box('.result-card')).y + (await box('.result-card')).height, `${at}: the whole card is on the screen`).toBeLessThanOrEqual(height);
    const [eyebrow, title, band, place, card] = [await box('.live__wall-eyebrow'), await box('.live__title h2'), (await figures.boundingBox())!, await box('.live__eyebrow > span'),
      await box('.result-card')];
    expect(eyebrow.y + eyebrow.height, `${at}: Deloitte. / Live display over the heading`).toBeLessThanOrEqual(title.y + 1);
    expect(band.y, `${at}: the figures' band under the heading`).toBeGreaterThanOrEqual(title.y + title.height);
    expect(band.y + band.height, `${at}: and over the place`).toBeLessThanOrEqual(place.y + 1);
    expect(card.y, `${at}: the card under the place`).toBeGreaterThanOrEqual(place.y + place.height - 1);
    // (Polled: after a resize the controls take their new size a frame or two after the card does.)
    await expect.poll(async () => { const [line, controls] = [await box('[data-testid="wall-footer"]'), await box('.live__pager')]; return controls.y - (line.y + line.height); },
      `${at}: the names line clear of the controls, over them`).toBeGreaterThanOrEqual(0);
    await expect.poll(async () => { const [line, above] = [await box('[data-testid="wall-footer"]'), await box('.result-card')]; return line.y - (above.y + above.height); },
      `${at}: and under the card`).toBeGreaterThanOrEqual(0);
    const controls = await box('.live__pager');
    expect(controls.y + controls.height, `${at}: the controls on the screen`).toBeLessThanOrEqual(height);
    await expect(display(page), `${at}: nothing scrolls`).not.toHaveClass(/live--spill/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${at}: no sideways scroll`).toBeLessThanOrEqual(width);
    const colours = await wallColours(look === 'Dark' ? 'dark' : 'light');
    expect(colours.band, `${at}: the band is not the ground`).not.toBe(colours.ground);
    expect(await display(page).evaluate((element) => getComputedStyle(element).backgroundColor), `${at}: the ground, in the client's brand`).toBe(colours.ground);
    expect(await figures.evaluate((element) => getComputedStyle(element).backgroundColor), `${at}: the band`).toBe(colours.band);
    if (width === 1920) for (const size of await display(page).locator('.result-card__hero-figure').evaluateAll((all) => all.map((each) => parseFloat(getComputedStyle(each).fontSize)))) expect(size, `${at}: the hero figure as large as it was`).toBeGreaterThanOrEqual(96);
    await shoot(page, `live-display-wall-${look.toLowerCase()}-${width}x${height}`, { full: false });
  }
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await expect(display(page)).toHaveAttribute('data-presenting', 'false');
  await expect(display(page).getByTestId('wall-figures'), 'still on the page').toBeVisible();
});
