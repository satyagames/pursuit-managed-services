import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chooseTab, ds, openAdmin, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { expectToday, pickTodayClient, plannedSession } from './today-support.js';
import { openWorkspace } from './workspace-support.js';

// Prompt 32, step 1 (Prompt 45 redrew it: one centred container up to 1,440 px, a 64 px bar, a client's workspace): the admin page uses the whole laptop screen. No container is capped (the 1,120 px of admin.css and the 1,000 px of the legacy
// sheet are gone): the content runs edge to edge with clamp(16px, 2vw, 32px) at the sides. At 1,100 px and wider the brand, the section tabs and the
// person share one sticky bar, 52 px high; below it the bar is two rows as before, and only the tab row sticks. Each tab's heading and its help share
// one line. On the built admin page and the local server's sample data, at the page-area sizes of the common laptops and at a 200 percent zoom.

const pictures = fileURLToPath(new URL('../../test-results/admin/wide/', import.meta.url));
const LAPTOPS = [
  { width: 1366, height: 650 }, { width: 1440, height: 780 }, { width: 1536, height: 740 }, { width: 1920, height: 950 },
] as const;
const ZOOMED = { width: 683, height: 700 } as const;
const TABS = ['Today', 'Clients', 'Results'];

let local: Local | undefined;
test.beforeEach(async () => { local = await startLocal(); });
// (Prompt 47: Today goes live on a session that exists, so a test that picks Domino's plans its session today first.)
const planDominos = () => ds.planSession(plannedSession('c-dominos', 'dominos', today));
test.afterEach(async () => { await stopLocal(local); local = undefined; });

/** Where the bar's parts and the tab's first heading are, in the window's pixels. */
const geometry = (page: Page) => page.evaluate(() => {
  const box = (selector: string) => {
    const element = document.querySelector(selector);
    if (!element || element.getClientRects().length === 0) return null;
    const { top, bottom, left, right, height } = element.getBoundingClientRect();
    return { top, bottom, left, right, height };
  };
  const head = [...document.querySelectorAll<HTMLElement>('#admin-panel :is(header.panel__head, header.today__head)')].find((element) => element.getClientRects().length > 0);
  const title = head?.querySelector('h2')?.getBoundingClientRect();
  // (Prompt 52, design page 1: Today's eyebrow, "Session management", sits above its title; the help is the line after the title.)
  const help = head?.querySelector('h2 ~ p')?.getBoundingClientRect();
  const headBox = head?.getBoundingClientRect();
  return {
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bar: box('.shell__bar'), brand: box('.shell__brand'), tabs: box('[role="tablist"]'), user: box('.shell__end'),
    head: headBox ? { left: headBox.left, right: headBox.right } : null,
    title: title ? { top: title.top, bottom: title.bottom } : null,
    help: help ? { top: help.top, bottom: help.bottom } : null,
    scrollPadding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
    sticky: Math.max(...[...document.querySelectorAll<HTMLElement>('.shell__bar, .shell__nav')]
      .filter((element) => getComputedStyle(element).position === 'sticky').map((element) => element.getBoundingClientRect().height), 0),
  };
});

const openTab = async (page: Page, tab: string) => {
  await chooseTab(page, tab);
  // (Prompt 45: Content and Guests & QR are tabs of a client's workspace, whose title is the client's name; chooseTab waits for their card.)
  if (tab !== 'Content' && tab !== 'Guests and QR') await expect(page.getByRole('heading', { name: tab, exact: true }).first()).toBeVisible();
  // Measured once the tab has read what it shows: a loading line is shorter than the screen it stands for.
  await expect(page.locator('#admin-panel [aria-busy="true"]')).toHaveCount(0);
  await expect(page.locator('#admin-panel').getByRole('status').filter({ hasText: /^Loading/ })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
};

// (Prompt 45, the design: the page and the bar share one container, at most 1,440 px wide and centred, clamp(16px, 2.5vw, 32px) at each side;
// the bar is 64 px at every width. It was Prompt 39's whole width up to 1,920 px and a 56 px bar. The help sits beside the heading only when it
// fits there on one line, else under it.)
test('on a laptop the content is one centred container up to 1,440 px, and the brand, tabs and person share one 64 px bar', async ({ page }) => {
  await mkdir(pictures, { recursive: true });
  for (const size of LAPTOPS) {
    await page.setViewportSize(size);
    await openAdmin(page, local!);
    for (const tab of TABS) {
      await openTab(page, tab);
      const at = `${tab} at ${size.width} x ${size.height}`;
      const g = await geometry(page);
      expect(g.scrollWidth, `${at}: no sideways scroll`).toBeLessThanOrEqual(g.innerWidth);
      expect(g.head, `${at}: the tab has a heading`).not.toBeNull();
      const pad = Math.min(32, Math.max(16, g.width * 0.025));
      const margin = Math.max(pad, (g.width - 1440) / 2 + pad);
      expect(Math.abs(g.head!.left - margin), `${at}: the gap at the left`).toBeLessThanOrEqual(2);
      expect(Math.abs(g.width - g.head!.right - margin), `${at}: the gap at the right`).toBeLessThanOrEqual(2);
      expect(g.bar!.height, `${at}: the bar's height`).toBe(64);
      for (const [part, where] of [['the brand', g.brand], ['the tabs', g.tabs], ['the person', g.user]] as const) {
        expect(where, `${at}: ${part} is shown`).not.toBeNull();
        expect(where!.top, `${at}: ${part} is in the bar`).toBeGreaterThanOrEqual(g.bar!.top - 1);
        expect(where!.bottom, `${at}: ${part} is in the bar`).toBeLessThanOrEqual(g.bar!.bottom + 1);
      }
      expect(g.brand!.right, `${at}: the brand comes before the tabs`).toBeLessThanOrEqual(g.tabs!.left + 1);
      expect(g.tabs!.right, `${at}: the tabs come before the person`).toBeLessThanOrEqual(g.user!.left + 1);
      // The help beside the heading or under it, never above it.
      expect(g.help!.top, `${at}: the help is beside or under the heading`).toBeGreaterThanOrEqual(g.title!.top - 1);
      // A control the keyboard scrolls to stops below the sticky bar, with room for its 9 px ring.
      expect(g.scrollPadding, `${at}: scroll-padding-top clears the sticky bar and the ring`).toBeGreaterThanOrEqual(g.sticky + 9);
      if (size.width === 1366 || size.width === 1920) await page.screenshot({ path: `${pictures}${tab.split(' ')[0].toLowerCase()}-${size.width}x${size.height}.png` });
    }
  }
});

// (Prompt 39: below 1,024 px the tabs are one Menu in the one sticky bar.)
test('at 683 px (a 1366 px laptop at 200 percent) the tabs are a Menu in the one bar, which sticks, and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize(ZOOMED);
  await openAdmin(page, local!);
  for (const tab of TABS) {
    await openTab(page, tab);
    const at = `${tab} at 683 x 700`;
    const g = await geometry(page);
    expect(g.scrollWidth, `${at}: no sideways scroll`).toBeLessThanOrEqual(g.innerWidth);
    await expect(page.getByTestId('tabs-menu'), `${at}: Menu`).toBeVisible();
    expect(await page.locator('.shell__bar').evaluate((element) => getComputedStyle(element).position), `${at}: the bar sticks`).toBe('sticky');
    expect(g.scrollPadding, `${at}: scroll-padding-top clears the bar and the ring`).toBeGreaterThanOrEqual(g.sticky + 9);
  }
  await mkdir(pictures, { recursive: true });
  await openTab(page, 'Today');
  await page.screenshot({ path: `${pictures}today-683x700.png` });
});

// Step 3, Today: column A (the live card, Go live, the sessions), B (Readiness, with only warnings and failures open), C (Controls, sticky under the
// bar). Three columns from 1,100 px: A over B is taller than a 1366 x 650 window, and C under B would push End session out of it. On Domino's,
// ready with one warning.
const columnsOf = (page: Page) => page.evaluate(() => Object.fromEntries(['main', 'side'].map((zone) => {
  const box = document.querySelector(`.today__${zone}`)?.getBoundingClientRect();
  return [zone, box ? { left: Math.round(box.left), right: Math.round(box.right), top: Math.round(box.top), bottom: Math.round(box.bottom) } : null];
})));
const inView = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).evaluate((element) => {
  const box = element.getBoundingClientRect();
  return box.top >= 64 && box.bottom <= window.innerHeight && box.left >= 0 && box.right <= document.documentElement.clientWidth;
});

// Prompt 45 (design pages 1 and 2; it was Prompt 38's sticky bar and folded passed checks): two columns, the readiness card and Previous sessions
// on the left, Session settings and Share on the right. The readiness card's head says Ready or Not ready, with Check again and Go live in it;
// the open checks come first, each in its own box, then the passed checks, listed. On Domino's, ready with one warning.
test('Today on a laptop: two columns; the readiness head first, with Go live in it and in view; the passed checks listed', async ({ page }) => {
  await mkdir(pictures, { recursive: true });
  await planDominos();
  for (const size of LAPTOPS) {
    await page.setViewportSize(size);
    await openAdmin(page, local!);
    await pickTodayClient(page, "Domino's");
    await expect(page.getByTestId('readiness-summary')).toContainText('Ready with a warning'); // (Prompt 52, design page 2)
    const at = `Today at ${size.width} x ${size.height}`;
    const zones = await columnsOf(page);
    expect(zones.main && zones.side, `${at}: the two columns`).toBeTruthy();
    expect(zones.side!.left, `${at}: the side beside the main column`).toBeGreaterThanOrEqual(zones.main!.right);
    await expect(page.locator('[data-check][data-level="warning"]')).toBeVisible();
    await expect(page.locator('[data-check][data-level="pass"]').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Passed checks' })).toBeVisible();
    expect(await inView(page, 'Go live'), `${at}: Go live in view, in the readiness head`).toBe(true);
    await expect(page.locator('.selected__actions').getByRole('button', { name: 'Go live', exact: true }) /* (Prompt 52, design page 2: in the selected session's head) */).toBeVisible();
    await page.screenshot({ path: `${pictures}today-ready-${size.width}x${size.height}.png` });
  }
});

// (Prompt 39: the settings column sticks only while all of it fits in the window; at 1366 x 650 it does not, so it scrolls with the page. Prompt 45:
// End session is in the readiness card's head, and Session settings are open by default. Prompt 52, the owner on 9 Dec 2026: the radios set the
// session before it goes live, and are locked while it is live.)
test('Today live at 1366 x 650: the settings column scrolls with the page when it does not fit; End session is in the readiness head; the radios set the session before it is live', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await planDominos();
  await openAdmin(page, local!);
  await pickTodayClient(page, "Domino's");
  for (const group of ['How people are identified', 'Activity order']) {
    await expect(page.getByRole('group', { name: group }).getByRole('radio'), `${group}: radios`).toHaveCount(2);
  }
  await page.getByRole('radio', { name: 'Any order' }).check();
  await expect(page.getByTestId('flow-meaning')).toHaveText('Guests can open any activity from the start.'); // (Prompt 52, design page 4: the chosen option's line)
  await page.getByRole('button', { name: 'Go live', exact: true }).click();
  await expectToday(page, 'Live', 0);
  const side = page.locator('.today__side');
  const fits = await side.evaluate((element) => element.scrollHeight + 88 <= window.innerHeight);
  await expect(side).toHaveAttribute('data-sticky', String(fits));
  await expect(page.locator('.selected__actions').getByRole('button', { name: 'End session', exact: true })).toBeVisible();
  expect(await inView(page, 'End session'), 'End session in view').toBe(true);
  await expect(page.getByTestId('controls-summary'), 'the settings are locked while live').toHaveAttribute('data-locked', 'true');
  await expect(page.getByTestId('controls-summary').getByRole('radio')).toHaveCount(0);
  await page.screenshot({ path: `${pictures}today-live-1366x650.png` });
});

// Prompt 45 (design page 5; it was Prompt 39's list with the client beside it): a client opens its own workspace, its heading focused; Back to
// clients brings the list back with the focus on the client's View details. Prompt 52, Phase 4 (design page 17): the tabs are down a sidebar at
// the left, the chosen one the green wash with green words; All clients is the way back.
test('Clients on a laptop: a client opens its workspace, four tabs down its sidebar; All clients returns to the list', async ({ page }) => {
  await mkdir(pictures, { recursive: true });
  for (const size of LAPTOPS) {
    await page.setViewportSize(size);
    await openAdmin(page, local!);
    await openTab(page, 'Clients');
    const at = `Clients at ${size.width} x ${size.height}`;
    await openWorkspace(page, 'Kroger');
    await expect(page.getByRole('heading', { name: 'Kroger', level: 2 }), `${at}: the client's page has the focus`).toBeFocused();
    const tabs = await page.locator('.ws__tab').evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().left)));
    expect(tabs.length, `${at}: four tabs`).toBe(4);
    expect(new Set(tabs).size, `${at}: the tabs in one column`).toBe(1);
    const [side, main] = await Promise.all([page.locator('.ws__side').boundingBox(), page.locator('.ws__main').boundingBox()]);
    expect(main!.x, `${at}: the sidebar at the left`).toBeGreaterThanOrEqual(side!.x + side!.width - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: no sideways scroll`).toBe(true);
    const look = (id: string) => page.locator(`#ws-tab-${id}`).evaluate((card) => [getComputedStyle(card).backgroundColor, getComputedStyle(card).color]);
    const [chosenFill, chosenInk] = await look('team');
    expect(chosenInk, `${at}: the chosen tab's words are green`).toBe('rgb(18, 97, 63)');
    await page.locator('#ws-tab-activities').hover();
    const [hoverFill] = await look('activities');
    expect(hoverFill, `${at}: a hovered tab is tinted`).not.toBe('rgba(0, 0, 0, 0)');
    expect(hoverFill, `${at}: and not as the chosen one`).not.toBe(chosenFill);
    await page.screenshot({ path: `${pictures}clients-${size.width}x${size.height}.png` });
    await page.getByRole('button', { name: 'All clients' }).click();
    await expect(page.locator('.ws')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open workspace: Kroger', exact: true })).toBeVisible();
  }
});

test('Clients at 683 px: a client\'s workspace fits, its tabs wrap above it, nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize(ZOOMED);
  await openAdmin(page, local!);
  await openTab(page, 'Clients');
  await openWorkspace(page, 'Kroger');
  await expect(page.locator('.ws')).toBeVisible();
  const [side, main] = await Promise.all([page.locator('.ws__side').boundingBox(), page.locator('.ws__main').boundingBox()]);
  expect(main!.y, 'the tabs above the workspace').toBeGreaterThanOrEqual(side!.y + side!.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'All clients' }).click();
  await expect(page.getByRole('button', { name: 'Open workspace: Kroger', exact: true })).toBeVisible();
});

// Step 3, Content: the activities on the left and the chosen activity's questions on the right (from 960 px, since Phase 16); Brand's controls on the
// left and its preview on the right, the preview held under the bar and the client strip as the controls scroll. Already so before Prompt 32: this
// pins it at the laptop sizes, now that the page is the whole width.
test('Content on a laptop: activities beside their questions, and Brand\'s controls beside the preview, which stays in view', async ({ page }) => {
  await mkdir(pictures, { recursive: true });
  for (const size of LAPTOPS) {
    await page.setViewportSize(size);
    await openAdmin(page, local!);
    await openTab(page, 'Content');
    const at = `Content at ${size.width} x ${size.height}`;
    const activities = await page.locator('.acts__order').boundingBox();
    const questions = await page.locator('.acts__detail').boundingBox();
    expect(questions!.x, `${at}: the questions beside the activities`).toBeGreaterThanOrEqual(activities!.x + activities!.width);
    await page.locator('#ws-tab-brand').click();
    await page.locator('.brand__parts button', { hasText: 'Appearance' }).click(); // (Prompt 52: Appearance, the longer of Brand's two parts)
    const controls = await page.locator('.brand__controls').boundingBox();
    const preview = page.locator('.brand__preview');
    // (Prompt 40: the controls first, the preview beside them on the right.)
    const shown = (await preview.boundingBox())!;
    expect(shown.x, `${at}: the preview beside the controls`).toBeGreaterThanOrEqual(controls!.x + controls!.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: no sideways scroll`).toBe(true);
    if (size.width === 1366 || size.width === 1920) await page.screenshot({ path: `${pictures}content-brand-${size.width}x${size.height}.png` });
    // (Part of the way down the controls: the preview is held until the controls end, and an iPhone's preview is taller than a 650 px window.)
    await page.evaluate(() => window.scrollTo(0, 400));
    const bar = await page.locator('.shell__bar').boundingBox(); // (Prompt 45: only the bar sticks; the tab cards scroll with the page)
    const held = await preview.boundingBox();
    expect(held!.y, `${at}: the preview under the bar`).toBeGreaterThanOrEqual(bar!.y + bar!.height - 1);
    expect(held!.y, `${at}: the preview stays in view`).toBeLessThan(size.height);
  }
});

// Guests & QR (Prompt 45, design pages 14 and 15; it was Prompt 33's three steps): the four figures in one row, then the guest list. Prompt 52,
// design pages 38 to 44: Add guest is in the head, above the figures and the list, at every width. Kroger live, guests scanning a personal QR code.
async function guestsLive(count: number) {
  const { session } = await ds.activateClient('c-kroger', today);
  await ds.setSessionParticipationMode(session.id, 'client-visit');
  for (let index = 1; index <= count; index += 1) await ds.createVisitor({ sessionId: session.id, displayName: `Guest ${String(index).padStart(2, '0')}`, enabled: true });
}
const cardBoxes = async (page: Page) => [await page.locator('#admin-panel').getByRole('button', { name: 'Add guest', exact: true }).first().boundingBox(),
  await page.locator('tr[data-guest]').first().locator('xpath=ancestor::table').boundingBox()] as DOMRect[];

test('Guests & QR on a laptop: four figures in one row; Add guest in the head, above the guest list', async ({ page }) => {
  await mkdir(pictures, { recursive: true });
  await guestsLive(8);
  for (const size of LAPTOPS) {
    await page.setViewportSize(size);
    await openAdmin(page, local!, 'Guests and QR');
    const at = `Guests & QR at ${size.width} x ${size.height}`;
    await expect(page.locator('tr[data-guest]').first()).toBeVisible();
    const tops = await page.locator('.gq__stats > .gq__stat').evaluateAll((stats) => stats.map((stat) => Math.round(stat.getBoundingClientRect().top)));
    expect(tops.length, `${at}: four figures`).toBe(4);
    expect(new Set(tops).size, `${at}: the figures in one row`).toBe(1);
    const [add, list] = await cardBoxes(page);
    expect(list.y, `${at}: the guest list under Add guest`).toBeGreaterThanOrEqual(add.y + add.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: no sideways scroll`).toBe(true);
    if (size.width === 1366 || size.width === 1920) await page.screenshot({ path: `${pictures}guests-${size.width}x${size.height}.png` });
  }
});

test('Guests & QR at 683 px: the guest list follows Add guest', async ({ page }) => {
  await guestsLive(3);
  await page.setViewportSize(ZOOMED);
  await openAdmin(page, local!, 'Guests and QR');
  await expect(page.locator('tr[data-guest]').first()).toBeVisible();
  const [add, list] = await cardBoxes(page);
  expect(list.y).toBeGreaterThanOrEqual(add.y + add.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// Step 3, Results (Prompt 34): on a laptop the page's sessions are a narrow list on the left and the session chosen is beside it, its charts in
// two columns and in three from 1,600 px (the newest is shown by itself). Below 1,100 px the list is above the session. Choosing a session read
// before reads nothing again.
const chartColumns = (page: Page) => page.locator('.tally__grid').first().evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);

test('Results on a laptop: the sessions a narrow list on the left, the one chosen beside it, its charts in 2 columns', async ({ page }) => {
  await mkdir(pictures, { recursive: true });
  await ds.activateClient('c-dominos', today);
  for (const size of LAPTOPS) {
    await page.setViewportSize(size);
    await openAdmin(page, local!, 'Results');
    const at = `Results at ${size.width} x ${size.height}`;
    await expect(page.locator('[data-open-session]')).toHaveCount(2);
    await expect(page.locator('article.card[data-session]'), `${at}: one session shown`).toHaveCount(1);
    const list = await page.locator('.session-list').boundingBox();
    const shown = await page.locator('.results-layout__session').boundingBox();
    expect(list, `${at}: the list`).not.toBeNull();
    expect(shown!.x, `${at}: the session beside the list`).toBeGreaterThanOrEqual(list!.x + list!.width);
    expect(list!.width, `${at}: the list is narrow`).toBeLessThanOrEqual(shown!.width / 2);
    await expect(page.locator('details.tally')).toHaveAttribute('open', '');
    await expect(page.locator('.tally__grid').first()).toBeVisible();
    // (Prompt 45: the page is at most 1,440 px wide, as the design draws it, so the charts stay in 2 columns on a wide screen too.)
    expect(await chartColumns(page), `${at}: the charts' columns`).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: no sideways scroll`).toBe(true);
    if (size.width === 1366 || size.width === 1920) await page.screenshot({ path: `${pictures}results-${size.width}x${size.height}.png` });
    // The other session, chosen in the list: it takes the place of the first, which is marked no more.
    const other = page.locator('[data-open-session]').nth(1);
    await other.click();
    await expect(other).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('[aria-current="true"][data-open-session]')).toHaveCount(1);
    await expect(page.locator(`article.card[data-session="${await other.getAttribute('data-open-session')}"]`)).toBeVisible();
    await expect(page.locator('article.card[data-session]')).toHaveCount(1);
  }
});

test('Results at 683 px: the list of sessions above the session chosen', async ({ page }) => {
  await ds.activateClient('c-dominos', today);
  await page.setViewportSize(ZOOMED);
  await openAdmin(page, local!, 'Results');
  await expect(page.locator('[data-open-session]')).toHaveCount(2);
  const list = (await page.locator('.session-list').boundingBox())!;
  const shown = (await page.locator('.results-layout__session').boundingBox())!;
  expect(shown.y, 'the session under the list').toBeGreaterThanOrEqual(list.y + list.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Widening the window past 1,100 px rebuilds nothing: the same session element moves beside the list.
  await page.locator('article.card[data-session]').evaluate((card) => { (card as HTMLElement).dataset.kept = 'yes'; });
  await page.setViewportSize({ width: 1366, height: 650 });
  await expect(page.locator('article.card[data-session][data-kept="yes"]')).toHaveCount(1);
  expect((await page.locator('.results-layout__session').boundingBox())!.x).toBeGreaterThan((await page.locator('.session-list').boundingBox())!.x);
});

// Step 3, the measures across the tabs: at 1366 x 650 no tab but People and Results (which the owner chose to let scroll, 5 Nov 2026: Results
// shows its session's charts open, Prompt 34) is taller than one and a half windows on the sample data; and axe finds nothing on any tab at the
// four laptop sizes and at 683 px.
// (Prompt 45: Today as the design draws it, pages 1 and 2, has Session settings open beside the checks and Previous sessions under them, so it
// scrolls too, about two windows at 650 px high.)
test('at 1366 x 650 each tab scrolls no more than one and a half windows (People, Results and Today scroll)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await openAdmin(page, local!);
  for (const tab of TABS.filter((each) => each !== 'Results' && each !== 'Today')) {
    await openTab(page, tab);
    const tall = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    expect(tall, `${tab}: ${tall.toFixed(2)} windows`).toBeLessThanOrEqual(1.5);
  }
});

test('axe finds nothing on any tab at the four laptop sizes and at 683 px', async ({ page }) => {
  test.setTimeout(240_000);
  for (const size of [...LAPTOPS, ZOOMED]) {
    await page.setViewportSize(size);
    await openAdmin(page, local!);
    for (const tab of TABS) {
      await openTab(page, tab);
      await page.evaluate(() => window.scrollTo(0, 0));
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), `${tab} at ${size.width} x ${size.height}`).toEqual([]);
    }
  }
});
