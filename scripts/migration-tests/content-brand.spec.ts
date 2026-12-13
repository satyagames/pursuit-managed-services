import { test, expect, type Page } from '@playwright/test';
import { makeImage } from './brand-images.js';
import { axeCheck, describeFindings } from './a11y-support.js';
import { CONTENT_VIEWS } from '../../migration/src/lib/admin/admin-content-views.js';
import { WORKSPACE_TABS } from '../../migration/src/lib/admin/workspace.js';
import { chooseTab, PIN, activityRow, activityTools, addActivity, adminUrl, ds, expectClient, expectFits, openAdmin, pickClient, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { brandPart } from './workspace-support.js';
import { fieldValue } from './fields.js';

// Phase 18: Brand Studio beside a client's activities. Since Prompt 45 they are two of the four tab cards of a client's workspace
// (lib/admin/workspace.js), at #clients/<key>/activities and #clients/<key>/brand; the old #content addresses land there. A view is made the
// first time it is opened and kept, out of sight, while the other shows, so a switch loses nothing and asks nothing; the guards still ask on a
// change of client, another top tab, Lock and closing the page, from a view out of sight too. The BUILT admin page against the REAL local
// server on a scratch copy of server/data, one server per test.

let local: Local;
// (Kroger is live in every test, so Content opens on it; with nobody live it would open on the first client by name.)
test.beforeEach(async () => { local = await startLocal(); await ds.activateClient('c-kroger', today); });
test.afterEach(async () => { await stopLocal(local); });

const strip = (page: Page) => page.locator('.ws__tabs');
const viewTab = (page: Page, id: string) => page.locator(`#ws-tab-${id}`);
const panel = (page: Page, id: string) => page.locator(`#content-view-${id}`);
// (Prompt 52, design page 33: Brand's heading is "Brand customization"; the client is the workspace's heading.)
const brandHeading = (page: Page, name: string) => page.locator('section.ws', { has: page.locator('#workspace-heading', { hasText: name }) }).locator('#brand-title');
const leave = (page: Page) => page.getByRole('dialog', { name: 'Leave Brand Studio?' });
const status = (page: Page) => page.getByTestId('brand-status');
const primary = (page: Page) => page.getByLabel('Primary', { exact: true });
// (Prompt 52, Phase 6: the colours are in Brand's Appearance part.)
const question = (page: Page) => page.getByLabel('Question', { exact: true });
/** A click on a tab card. (Prompt 45: the cards scroll with the page, so the click brings the card into view first, as a person would.) */
async function press(page: Page, id: string) {
  await viewTab(page, id).click();
}

/** Unlocks the admin page at an address (a reload does the same). */
async function unlockAt(page: Page, hash: string) {
  await page.goto('about:blank');
  await page.goto(`${adminUrl}${hash}`);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
}

/** Errors the page throws or logs, from now on. */
function watchErrors(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
  return problems;
}

/** A client with no look of its own, and one activity. */
async function plainClient() {
  await ds.createClient({ id: 'c-plain', name: 'Plain Co', slug: 'plain-co', status: 'active', logoUrl: '', primaryColor: '#045bcc', secondaryColor: '#64748b', createdAt: new Date().toISOString(), themeVersion: 1 });
  return addActivity('c-plain', { title: 'Plain Quiz', enabled: true, questions: [{ prompt: 'Plain question?', options: [['Yes', true], ['No', false]] }] });
}

test('the tab cards: the workspace\'s four, in order, with what each holds; #content/brand opens Brand and a reload keeps it', async ({ page }) => {
  const problems = watchErrors(page);
  await ds.activateClient('c-kroger', today);
  await openAdmin(page, local, 'Content');
  await expect(strip(page).getByRole('tab')).toHaveCount(WORKSPACE_TABS.length);
  for (const [index, tab] of WORKSPACE_TABS.entries()) await expect(strip(page).getByRole('tab').nth(index)).toContainText(tab.label);
  await expect(viewTab(page, 'activities')).toHaveAttribute('aria-selected', 'true');
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'false');
  await expect(viewTab(page, 'activities')).toHaveAttribute('aria-controls', 'content-view-activities');
  // (Prompt 52, Phase 5: the address names the choice Activities shows; chooseTab('Content') chooses the client template.)
  expect(new URL(page.url()).hash).toBe('#clients/kroger/activities?session=template');
  // (Prompt 52, design page 17: the side's tabs are their names alone; Activities says the look.)
  await expect(viewTab(page, 'activities').locator('.ws__name')).toHaveText('Activities');
  await expect(page.getByTestId('content-look')).toContainText('Participant look: Custom');
  // Only the view showing is in the page; the other is not made until it is opened.
  await expect(panel(page, 'brand')).toBeHidden();
  await expect(panel(page, 'brand').locator('#brand-title')).toHaveCount(0);

  // The address: the old one lands on the live client's Brand, and a reload keeps it.
  await unlockAt(page, '#content/brand');
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await expect(brandHeading(page, 'Kroger')).toBeVisible();
  await expect(panel(page, 'activities')).toBeHidden();
  expect(new URL(page.url()).hash).toBe('#clients/kroger/brand');
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(brandHeading(page, 'Kroger')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#clients/kroger/brand');
  // An address changed by hand is followed; an unknown view is the default, and so is the old #sections.
  await page.evaluate(() => { window.location.hash = '#content'; });
  await expect(viewTab(page, 'activities')).toHaveAttribute('aria-selected', 'true');
  await page.evaluate(() => { window.location.hash = '#content/brand'; });
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await unlockAt(page, '#content/colours');
  await expect(viewTab(page, 'activities')).toHaveAttribute('aria-selected', 'true');
  await unlockAt(page, '#sections');
  await expect(page.getByRole('tab', { name: 'Clients', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(viewTab(page, 'activities')).toHaveAttribute('aria-selected', 'true');
  expect(problems).toEqual([]);
});

test('the workspace comes back to the client of the visit, on the view asked for, kept in memory: nothing in browser storage, and blocked storage changes nothing', async ({ page, browser }) => {
  await openAdmin(page, local, 'Content');
  await viewTab(page, 'brand').click();
  await page.getByRole('tab', { name: 'Today', exact: true }).click();
  // (Prompt 45: #content is the client's Activities; its Brand is #content/brand, or the Brand card.)
  await page.evaluate(() => { window.location.hash = '#content/brand'; });
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  expect(new URL(page.url()).hash).toBe('#clients/kroger/brand');
  await viewTab(page, 'activities').click();
  await page.getByRole('tab', { name: 'Today', exact: true }).click();
  await chooseTab(page, 'Content');
  await expect(viewTab(page, 'activities')).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => sessionStorage.length + localStorage.length), 'the admin page writes nothing to browser storage').toBe(0);

  // sessionStorage that throws (a policy, some private windows): nothing changes.
  const context = await browser.newContext();
  const blocked = await context.newPage();
  await blocked.addInitScript(() => { Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } }); });
  const problems = watchErrors(blocked);
  await openAdmin(blocked, local, 'Content');
  await viewTab(blocked, 'brand').click();
  await expect(brandHeading(blocked, 'Kroger')).toBeVisible();
  await blocked.getByRole('tab', { name: 'Today', exact: true }).click();
  await blocked.evaluate(() => { window.location.hash = '#content/brand'; });
  await expect(viewTab(blocked, 'brand')).toHaveAttribute('aria-selected', 'true');
  expect(problems).toEqual([]);
  await context.close();
});

// (Prompt 45: Brand was in the client card's "···" menu. Prompt 52, design pages 14 and 17: the row opens the workspace, whose side has Brand.)
test("a client's Brand, from its workspace on Clients, opens the workspace's Brand on that client, an archived client too", async ({ page }) => {
  await openAdmin(page, local, 'Clients');
  const brandOf = async (name: string) => {
    await page.getByRole('button', { name: `Open workspace: ${name}`, exact: true }).click();
    await viewTab(page, 'brand').click();
  };
  await brandOf("Domino's");
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await expectClient(page, 'c-dominos');
  await expect(brandHeading(page, "Domino's")).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#clients/dominos/brand');

  await ds.updateClient('c-dominos', { status: 'archived' });
  await page.getByRole('tab', { name: 'Today', exact: true }).click();
  await page.getByRole('tab', { name: 'Clients', exact: true }).click();
  await brandOf("Domino's");
  await expectClient(page, 'c-dominos');
  await expect(page.getByTestId('ws-state')).toHaveText('Archived');
  await expect(brandHeading(page, "Domino's")).toBeVisible();
  await viewTab(page, 'activities').click();
  await expect(page.getByRole('button', { name: 'Add activity' })).toBeDisabled();
});

// (Prompt 52, design page 30: a question is typed in a modal drawer, so no view can be switched to while one is open; what a switch keeps in
// Activities is the selection and the scroll.)
test('a switch keeps everything: the draft colour, device, screen and picture in Brand; the selection and scroll in Activities; nothing asks', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => { dialogs.push(dialog.type()); void dialog.dismiss(); });
  await openAdmin(page, local, 'Content');
  // Activities: the second activity, the page scrolled.
  const second = page.locator('.acts__rows .acts__row').nth(1);
  const secondId = await second.getAttribute('data-activity');
  await second.locator('.acts__select').click();
  await page.evaluate(() => window.scrollTo({ top: 300 }));
  const scrolledTo = await page.evaluate(() => window.scrollY);

  // Brand: a colour typed, a device and a screen chosen, a picture picked; nothing saved. (Prompt 45: the tab cards are not sticky, and a
  // click() scrolls its target into view first, so the switch away from Activities is a click event where the page is, 300 px down.)
  await page.locator('#ws-tab-brand').dispatchEvent('click');
  await expect(brandHeading(page, 'Kroger')).toBeVisible();
  await brandPart(page, 'Appearance'); await primary(page).fill('#5B3A99');
  await page.getByRole('group', { name: 'Device' }).getByRole('button', { name: 'iPad portrait' }).click();
  await page.getByRole('group', { name: 'Screen' }).getByRole('button', { name: 'Question' }).click();
  await brandPart(page, 'Assets'); // (Prompt 52: the pictures are in Assets)
  await page.locator('input[type="file"][data-slot="hero"]').setInputFiles({ name: 'hero.png', mimeType: 'image/png', buffer: await makeImage(page, { width: 1200, height: 1200, type: 'image/png', paint: 'logo' }) });
  await page.getByRole('dialog', { name: /Crop and fit/ }).getByRole('button', { name: 'Use this picture' }).click();
  const hero = page.locator('section.asset-row[data-slot="hero"]');
  await expect(hero.getByTestId('hero-status')).toHaveText('Not saved yet');
  const heroSrc = await hero.locator('img').first().getAttribute('src');
  await expect(status(page)).toHaveText('Unsaved changes');

  // To Activities: no prompt; the Brand tab says it holds unsaved changes, in words and with a mark.
  await press(page, 'activities');
  await expect(leave(page)).toHaveCount(0);
  await expect(page.getByTestId('content-flag-brand')).toHaveText('Unsaved changes');
  await expect(page.getByTestId('content-flag-brand').locator('.ws__dot')).toHaveCount(1);
  await expect(activityRow(page, secondId!).locator('.acts__select')).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolledTo);

  // And back: Brand is as it was left.
  await press(page, 'brand');
  await expect(primary(page)).toHaveValue('#5B3A99');
  await expect(page.getByRole('group', { name: 'Device' }).getByRole('button', { name: 'iPad portrait' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Screen' }).getByRole('button', { name: 'Question' })).toHaveAttribute('aria-pressed', 'true');
  await expect(hero.locator('img').first()).toHaveAttribute('src', heroSrc!);
  await expect(status(page)).toHaveText('Unsaved changes');
  await press(page, 'activities');
  await expect(activityRow(page, secondId!).locator('.acts__select')).toHaveAttribute('aria-current', 'true');
  expect(dialogs, 'no prompt on a switch').toEqual([]);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

// (Prompt 45: the design's tab cards carry no "Custom look" badge and the workspace no client chip; the Look line in Activities says the look.)
test('Save clears the flag and reaches the Look line and the activity preview with no reload', async ({ page }) => {
  const plain = await plainClient();
  await openAdmin(page, local, 'Content');
  await pickClient(page, 'Plain Co');
  await expect(page.getByTestId('content-look')).toContainText('Participant look: Standard');

  await viewTab(page, 'brand').click();
  await brandPart(page, 'Appearance'); await primary(page).fill('#8B2F6F');
  await expect(page.getByTestId('content-flag-brand')).toHaveText('Unsaved changes');
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(status(page)).toHaveText('All changes saved');
  await expect(page.getByTestId('content-flag-brand')).toHaveCount(0);
  await viewTab(page, 'activities').click();
  await expect(page.getByTestId('content-look')).toContainText('Participant look: Custom');
  await (await activityTools(page, plain)).getByRole('button', { name: /^Preview/ }).click(); // (Prompt 52: Preview is in the selected activity's detail)
  const frame = page.locator('.preview__frame');
  await expect(frame).toBeVisible();
  expect(await frame.evaluate((element) => (element as HTMLElement).dataset.themeSource)).not.toBe('default');
  expect(await frame.evaluate((element) => getComputedStyle(element).getPropertyValue('--bg-mid').trim().toUpperCase())).toBe('#8B2F6F');
});

test('changing client with unsaved colours asks; Cancel keeps the draft; Leave shows the new client and nothing of the old one', async ({ page }) => {
  await openAdmin(page, local, 'Content');
  await viewTab(page, 'brand').click();
  await brandPart(page, 'Appearance'); await primary(page).fill('#5B3A99');
  await viewTab(page, 'activities').click();
  // From Activities, with Brand out of sight: Brand comes into sight and asks.
  void pickClient(page, "Domino's").catch(() => {});
  await expect(leave(page)).toBeVisible();
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await leave(page).getByRole('button', { name: 'Keep editing' }).click();
  await expectClient(page, 'c-kroger');
  await expect(primary(page)).toHaveValue('#5B3A99');
  await expect(brandHeading(page, 'Kroger')).toBeVisible();

  void pickClient(page, "Domino's").catch(() => {});
  await leave(page).getByRole('button', { name: 'Leave without saving' }).click();
  await expect(brandHeading(page, "Domino's")).toBeVisible();
  await expectClient(page, 'c-dominos');
  await expect(page.getByTestId('content-flag-brand')).toHaveCount(0);
  await expect(page.locator('.content-view').filter({ hasText: 'Kroger' }), 'nothing of the old client is left in the views').toHaveCount(0);
  await viewTab(page, 'activities').click();
  await expect(page.locator('.content-view').filter({ hasText: 'Kroger' })).toHaveCount(0);
  expect((await ds.getClient('c-kroger')).theme.primary, 'nothing was saved').not.toBe('#5B3A99');
});

// (Prompt 52: a question being typed is in a modal drawer, so it is never out of sight; leaving it asks from the drawer, content-edit-in-place.)
test('another tab, Lock and closing the page still ask about Brand out of sight', async ({ page }) => {
  await openAdmin(page, local, 'Content');
  await viewTab(page, 'brand').click();
  await brandPart(page, 'Appearance'); await primary(page).fill('#5B3A99');
  await viewTab(page, 'activities').click();
  await page.getByRole('tab', { name: 'Today', exact: true }).click();
  await expect(leave(page)).toBeVisible();
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await leave(page).getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('tab', { name: 'Clients', exact: true })).toHaveAttribute('aria-selected', 'true');
  await viewTab(page, 'activities').click();
  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(leave(page)).toBeVisible();
  await leave(page).getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('button', { name: 'Lock' })).toBeVisible();

  // Closing the page: the browser's own prompt, with Brand out of sight.
  await viewTab(page, 'brand').click();
  await brandPart(page, 'Appearance'); await primary(page).fill('#0A6B6B');
  await viewTab(page, 'activities').click();
  const asked = new Promise<string>((resolve) => page.once('dialog', (dialog) => { resolve(dialog.type()); void dialog.dismiss(); }));
  await page.close({ runBeforeUnload: true });
  expect(await asked).toBe('beforeunload');
});

test('the bridge: Open Brand switches view; "Preview an activity in this look..." waits for a save, says why, then opens the activity in the saved look', async ({ page }) => {
  const requests = await openAdmin(page, local, 'Content');
  await page.getByRole('button', { name: 'Open brand', exact: true }).click();
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(':focus')).toHaveAttribute('id', 'brand-title');
  const bridge = page.getByRole('region', { name: 'Preview an activity in this look...' });
  const preview = bridge.getByRole('button', { name: 'Preview' });
  await expect(preview).toBeEnabled();
  await expect(page.getByTestId('content-bridge-why')).toHaveText('Opens the activity with its real questions, in the saved look (not unsaved changes).');
  await brandPart(page, 'Appearance'); await primary(page).fill('#5B3A99');
  await expect(preview).toBeDisabled();
  await expect(page.getByTestId('content-bridge-why')).toHaveText('Save to preview your activities in this look.');
  const before = requests.length;
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(status(page)).toHaveText('All changes saved');
  await expect(preview).toBeEnabled();
  const chosen = await fieldValue(bridge.getByLabel('Activity'));
  expect(requests.slice(before).some((entry) => entry.startsWith('GET sections')), 'the picker reads what Content holds').toBe(false);
  await preview.click();
  const frame = page.locator('.preview__frame');
  await expect(frame).toBeVisible();
  expect(await frame.evaluate((element) => (element as HTMLElement).dataset.client)).toBe('c-kroger');
  expect(await frame.evaluate((element) => getComputedStyle(element).getPropertyValue('--bg-mid').trim().toUpperCase())).toBe('#5B3A99');
  await expect(page.locator('dialog[open]')).toContainText(await bridge.getByLabel('Activity').locator(`option[value="${chosen}"]`).innerText());
});

test('keyboard: Up, Down, Home and End on the tab cards; a click puts focus on the new heading without moving the page', async ({ page }) => {
  // (Prompt 52, Phase 4, design page 17: the tabs go down a sidebar, so Up and Down move along them.)
  await page.setViewportSize({ width: 1366, height: 768 });
  await openAdmin(page, local, 'Content');
  await viewTab(page, 'activities').focus();
  await page.keyboard.press('ArrowDown');
  await expect(viewTab(page, 'brand')).toBeFocused();
  await expect(viewTab(page, 'brand')).toHaveAttribute('aria-selected', 'true');
  await expect(viewTab(page, 'brand')).toHaveAttribute('tabindex', '0');
  await expect(viewTab(page, 'activities')).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('ArrowUp');
  await expect(viewTab(page, 'activities')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(viewTab(page, 'brand')).toBeFocused();
  // (Prompt 45: four cards, so Home is Session and team and End is Guests & QR.)
  await page.keyboard.press('Home');
  await expect(viewTab(page, 'team')).toBeFocused();
  await page.keyboard.press('End');
  await expect(viewTab(page, 'guests')).toBeFocused();
  // A click (or Enter): focus on the view's heading, the page where it was.
  await viewTab(page, 'activities').click();
  await expect(page.locator('#activities-heading')).toBeFocused();
  const top = await page.evaluate(() => window.scrollY);
  await viewTab(page, 'brand').click();
  await expect(page.locator('#brand-title')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
  await viewTab(page, 'activities').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#activities-heading')).toBeFocused();
  // Each tab is a 32px target at least (Prompt 52, D7).
  for (const tab of WORKSPACE_TABS) expect((await viewTab(page, tab.id).boundingBox())!.height).toBeGreaterThanOrEqual(31.5);
});

test('no request for opening, switching or keeping a view; the hidden view runs no timer or frame; 20 switches do not grow the page', async ({ page, browserName }) => {
  await page.clock.install();
  const requests = await openAdmin(page, local, 'Content');
  await expect(page.locator('.acts__order h3')).toBeVisible();
  // Brand made for the first time: only what Brand Studio asks for on its own (the participant page's address on a local server, GET host).
  let before = requests.length;
  await viewTab(page, 'brand').click();
  await expect(brandHeading(page, 'Kroger')).toBeVisible();
  await page.waitForTimeout(300);
  expect(requests.slice(before).filter((entry) => !entry.startsWith('GET host')), 'opening Brand').toEqual([]);
  before = requests.length;
  for (let index = 0; index < 4; index += 1) { await viewTab(page, 'activities').click(); await viewTab(page, 'brand').click(); }
  expect(requests.slice(before), 'switching').toEqual([]);
  // Kept while Brand shows: the activities' 15-second read waits.
  await page.clock.fastForward(46_000);
  await page.waitForTimeout(200);
  expect(requests.slice(before).filter((entry) => entry.includes('sections')), 'no read of the activities while they are out of sight').toEqual([]);
  // (And it does run while they show, so the count above is measuring something.)
  await viewTab(page, 'activities').click();
  await page.clock.fastForward(16_000);
  await expect.poll(() => requests.slice(before).filter((entry) => entry.includes('sections')).length).toBeGreaterThan(0);

  // Out of sight, Brand asks for no frame and starts no timer.
  await viewTab(page, 'activities').click();
  await page.evaluate(() => {
    const counts = { frames: 0, intervals: 0 };
    (window as unknown as { __counts: typeof counts }).__counts = counts;
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => { counts.frames += 1; return frame(callback); };
    const every = window.setInterval.bind(window);
    window.setInterval = ((handler: TimerHandler, timeout?: number, ...rest: unknown[]) => { counts.intervals += 1; return every(handler, timeout, ...rest); }) as typeof window.setInterval;
  });
  await page.clock.runFor(5_000);
  expect(await page.evaluate(() => (window as unknown as { __counts: unknown }).__counts)).toEqual({ frames: 0, intervals: 0 });

  // Memory (Chromium shows the heap): 20 switches, garbage collected before and after.
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
    const start = await heap();
    for (let index = 0; index < 20; index += 1) { await viewTab(page, 'brand').click(); await viewTab(page, 'activities').click(); }
    const end = await heap();
    expect(end - start, `heap grew by ${end - start} bytes over 20 switches`).toBeLessThan(1_000_000);
  }
});

for (const size of [{ width: 1366, height: 768 }, { width: 1180, height: 820 }]) {
  // (Prompt 45: the design draws the tab cards in the page, not stuck; only the 64 px bar sticks. The question's Save and Brand's preview are
  // not under it.)
  test(`at ${size.width} x ${size.height} the bar covers neither a question's Save nor Brand's preview`, async ({ page }) => {
    // A long list of activities, so that the page scrolls well past the header.
    for (let index = 0; index < 12; index += 1) await addActivity('c-kroger', { title: `Long list ${index + 1}`, enabled: false, questions: [{ prompt: 'Long?', options: [['Yes', true], ['No', false]] }] });
    await page.setViewportSize(size);
    await openAdmin(page, local, 'Content');
    await expect(page.locator('.acts__order h3')).toBeVisible();
    const barBottom = () => page.evaluate(() => document.querySelector('.shell__bar')!.getBoundingClientRect().bottom);

    // (Prompt 52, design page 30: the question is edited in a drawer, above the bar; its Save is on the screen.)
    await page.locator('.questions [data-edit-question]').last().click();
    await expect(question(page)).toBeVisible();
    const save = page.getByTestId('question-drawer').getByRole('button', { name: 'Save question', exact: true });
    const box = (await save.boundingBox())!;
    expect(box.y, 'the Save button is not under the bar').toBeGreaterThanOrEqual(await barBottom() - 0.5);
    expect(box.y + box.height, 'and on the screen').toBeLessThanOrEqual(size.height + 0.5);
    await page.getByTestId('question-drawer').getByRole('button', { name: 'Cancel', exact: true }).click();

    // (Prompt 52, Phase 6: Brand is in two parts; Appearance is the long one, beside which the preview stays in view. Assets is shorter than
    // the preview, so the preview is the column that sets the height there and scrolls with the page.)
    await viewTab(page, 'brand').click();
    await brandPart(page, 'Appearance');
    // (Prompt 56, Phase 3: the three buttons and their line moved from the editor's foot to the section's head, so the editor is some 130 px
    // shorter and a fixed 900 px now scrolls past its end on a short screen, where the preview rightly leaves with its row. The scroll is to the
    // last place the preview has room to stay beside the editor, 900 px at most: the same claim, measured from the layout. It is still a real
    // scroll, well past the head.)
    const top = await page.evaluate(() => {
      const editor = document.querySelector('.brand__editor')!.getBoundingClientRect();
      const preview = document.querySelector('.brand__preview')!;
      const room = editor.bottom + window.scrollY - preview.getBoundingClientRect().height - parseFloat(getComputedStyle(preview).top);
      const to = Math.min(900, Math.floor(room));
      window.scrollTo({ top: to });
      return to;
    });
    expect(top, 'the page is scrolled past the head').toBeGreaterThan(300);
    await page.waitForTimeout(100);
    const preview = await page.locator('.brand__preview').evaluate((element) => element.getBoundingClientRect().top);
    expect(preview, "Brand's preview is not under the bar").toBeGreaterThanOrEqual(await barBottom() - 0.5);
  });
}

test('axe finds nothing on either view or the tab cards; no sideways scroll and 32px targets (D7) at 320, 820, 1180, 1366 and 125% zoom', async ({ page }) => {
  test.setTimeout(180_000);
  await openAdmin(page, local, 'Content');
  for (const size of [{ width: 320, height: 640 }, { width: 820, height: 1180 }, { width: 1180, height: 820 }, { width: 1366, height: 768 }, { width: 1093, height: 614 }]) {
    await page.setViewportSize(size);
    for (const view of CONTENT_VIEWS) {
      await viewTab(page, view.id).click();
      await expect(page.locator(`#${view.heading}`)).toBeVisible();
      await expectFits(page, `Content, ${view.label} at ${size.width}x${size.height}`);
      // The chosen view's card is on the screen.
      const box = (await viewTab(page, view.id).boundingBox())!;
      expect(box.x >= -0.5 && box.x + box.width <= size.width + 0.5, `the ${view.label} tab is on the screen`).toBe(true);
      await expect(strip(page)).toBeVisible();
      if (size.width === 1366 || size.width === 320) {
        const { findings } = await axeCheck(page, `Content, ${view.label} at ${size.width}`);
        expect(findings, describeFindings(findings)).toEqual([]);
      }
    }
  }
});
