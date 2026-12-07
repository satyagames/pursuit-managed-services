import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';
import { pickTodayClient, plannedSession, todayPill } from './today-support.js';
import { STAFF_MODE_WARNING, localDate } from '../../migration/src/lib/admin/admin-today.js';

// Prompt 45 (design pages 1 and 2; it was Prompt 43's chips and Change / Hide): Today's Session settings. Its head says "Changes are saved as you
// make them." with a chevron that folds the card, open by default. How people are identified and the activity order are segmented controls of
// real radios, each with the chosen option's line under it; the confidence check is a switch, and Animations a switch on its row. A footer shows
// only while a write is under way ("Saving…") or failed (its words and Retry). The staff-mode notice is in the card once. The BUILT admin page
// against the mocked SharePoint REST, signed in as a Super admin (who may run the session) or a Producer of another client (who may not).

const pictures = fileURLToPath(new URL('../../test-results/admin/session-settings/', import.meta.url));
const today = localDate();
const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
const SUPER = me('vsatyadev', 'Satyadev, Vedala Venkata');
const PRODUCER = me('raedla', 'Aedla, Rajeshwar');
const WIDTHS = [{ width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }] as const;

/** A site with the sample clients, `live` live today, and `who` signed in holding `role` (for all clients, or for `clientId` alone). */
async function site(who: ReturnType<typeof me>, role: string, { live = 'c-kroger', clientId = '' } = {}) {
  const fake = newFake({ user: who });
  await seedAndGoLive(fake, live, today);
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', {
    Title: `${who.Email}|${role}`, AppId: `${who.Email}|${role}|${clientId ? 'client' : 'global'}|${clientId}`, UserKey: who.Email, Role: role, ScopeType: clientId ? 'client' : 'global', ClientId: clientId, SessionId: '', Extras: '',
  });
  return fake;
}

async function open(page: Page, fake: Fake, query = '') {
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}${query}`);
  await expect(todayPill(page)).toContainText('Live | '); // (Prompt 47: the pill of the selected session, the live one)
  await expect(card(page).getByRole('heading', { name: 'Session settings' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const card = (page: Page) => page.locator('section.controls');
const panel = (page: Page) => page.locator('#today-settings');
const toggle = (page: Page) => page.getByTestId('settings-toggle');
const foot = (page: Page) => page.getByTestId('settings-foot');
const checkSwitch = (page: Page) => page.getByTestId('check-switch');
const box = async (locator: Locator) => (await locator.boundingBox())!;
const shoot = (page: Page, name: string) => card(page).screenshot({ path: `${pictures}${name}.png` });

test.beforeAll(async () => { await mkdir(pictures, { recursive: true }); });

for (const size of WIDTHS) {
  test(`at ${size.width} px: open by default with the two segmented controls and the switches; the chevron folds it in place, and no Done`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, await site(SUPER, 'Super admin'));
    await expect(card(page)).toContainText('Changes are saved as you make them.');
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle(page)).toHaveAccessibleName('Hide session settings');
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).toHaveAttribute('role', 'group');
    for (const [group, choices] of [['How people are identified', ['Personal QR code', 'Staff sign-in']], ['Activity order', ['In order', 'Any order']]] as const) {
      const radios = card(page).getByRole('group', { name: group }).getByRole('radio');
      await expect(radios, group).toHaveCount(2);
      for (const [index, name] of choices.entries()) await expect(radios.nth(index)).toHaveAccessibleName(name);
    }
    await expect(card(page).getByRole('radio', { name: 'Staff sign-in' })).toBeChecked();
    await expect(card(page).getByRole('radio', { name: 'In order' })).toBeChecked();
    await expect(page.getByTestId('flow-meaning')).toHaveText('In order: each activity unlocks when the one before it is finished.');
    await expect(checkSwitch(page)).toHaveAttribute('role', 'switch');
    await expect(checkSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(foot(page)).toHaveCount(0);
    await expect(card(page).getByRole('button', { name: 'Done' })).toHaveCount(0);
    await expect.poll(() => toggle(page).locator('.toggle__chevron').evaluate((element) => getComputedStyle(element).transform)).toBe('matrix(-1, 0, 0, -1, 0, 0)');
    if (size.width === 1440) await shoot(page, 'open-staff-1440');
    const before = await box(toggle(page));
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle(page)).toHaveAccessibleName('Show session settings');
    await expect(panel(page)).toBeHidden();
    const after = await box(toggle(page));
    for (const key of ['x', 'y', 'width'] as const) expect(Math.abs(after[key] - before[key]), `toggle ${key}`).toBeLessThanOrEqual(1);
  });
}

test('each change is written at once: Saving… while it is written, then no footer; the card stays open', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await open(page, fake);
  await shoot(page, 'open-1440');
  const states: string[] = [];
  await page.exposeFunction('footState', (state: string) => { states.push(state); });
  await card(page).evaluate((element) => {
    new MutationObserver(() => {
      const shown = element.querySelector<HTMLElement>('[data-testid="settings-foot"]');
      (window as unknown as { footState: (s: string) => void }).footState(shown?.dataset.state ?? 'none');
    }).observe(element, { childList: true, subtree: true, attributes: true });
  });

  await card(page).getByRole('radio', { name: 'Personal QR code' }).check();
  await expect(page.getByTestId('mode-meaning')).toContainText('Each guest scans their own code');
  await expect(foot(page)).toHaveCount(0);
  await card(page).getByRole('radio', { name: 'Any order' }).check();
  await expect(page.getByTestId('flow-meaning')).toHaveText('Any order: guests can open every activity from the start.');
  await expect.poll(() => fake.item('sessions', `kroger-${today}`)?.ActivityFlow).toBe('open');
  await checkSwitch(page).click();
  await expect(checkSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expect(foot(page)).toHaveCount(0);
  expect(states, 'a write said Saving…').toContain('saving');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(panel(page)).toBeVisible();
});

test('the keyboard: the chevron, then the groups; the arrows move inside a control without choosing, Space chooses', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await open(page, fake);
  await toggle(page).focus();
  await page.keyboard.press('Tab');
  await expect(card(page).getByRole('radio', { name: 'Staff sign-in' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card(page).getByRole('radio', { name: 'In order' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(card(page).getByRole('radio', { name: 'Any order' })).toBeFocused();
  await expect(card(page).getByRole('radio', { name: 'In order' }), 'an arrow does not choose').toBeChecked();
  await page.keyboard.press('Space');
  await expect.poll(() => fake.item('sessions', `kroger-${today}`)?.ActivityFlow).toBe('open');
  await page.keyboard.press('Tab');
  await expect(checkSwitch(page)).toBeFocused();
});

test('the staff-mode notice: once on Today, in Readiness; a marker on How people are identified, only while Staff sign-in is chosen', async ({ page }) => {
  // Prompt 46: the design shows the sentence once, in the Decision needed box. The card keeps a marker on the setting, and the box's action
  // opens the card and focuses the chosen option.
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, await site(SUPER, 'Super admin'));
  const box = page.locator('[data-check="staff-signin"]');
  await expect(box).toHaveAttribute('data-level', 'warning');
  await expect(box).toContainText(STAFF_MODE_WARNING);
  await expect(page.getByText('own sign-in')).toHaveCount(1);
  await expect(card(page).getByText('own sign-in')).toHaveCount(0);
  const marker = card(page).getByRole('group', { name: 'How people are identified' }).getByTestId('staff-mode-marker');
  await expect(marker).toBeVisible();
  await shoot(page, 'open-staff-notice-1440');
  await page.getByTestId('settings-toggle').click();
  await expect(page.getByTestId('settings-toggle')).toHaveAttribute('aria-expanded', 'false');
  await box.getByRole('button', { name: 'Open session settings' }).click();
  await expect(page.getByTestId('settings-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(card(page).getByRole('radio', { name: 'Staff sign-in' })).toBeFocused();
  await card(page).getByRole('radio', { name: 'Personal QR code' }).check();
  await expect(marker).toHaveCount(0);
  await expect(page.getByText('own sign-in')).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await card(page).getByRole('radio', { name: 'Staff sign-in' }).check();
  await expect(marker).toBeVisible();
  await expect(page.getByText('own sign-in')).toHaveCount(1);
});

test('a write that fails says so in the footer with Retry, and Retry writes it again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await open(page, fake);
  const handle = fake.handle.bind(fake);
  let failing = true;
  fake.handle = (async (request: Parameters<Fake['handle']>[0]) => (failing && request.method !== 'GET' && !/contextinfo/i.test(request.url)
    ? { status: 403, headers: { 'content-type': 'application/json;odata=nometadata' }, body: JSON.stringify({ 'odata.error': { code: '-2147024891, System.UnauthorizedAccessException', message: { lang: 'en-US', value: 'Access denied.' } } }) }
    : handle(request))) as Fake['handle'];
  await card(page).getByRole('radio', { name: 'Any order' }).check();
  await expect(foot(page)).toHaveAttribute('data-state', 'error');
  await expect(foot(page).locator('svg[data-icon="alert-triangle"]')).toBeVisible();
  await expect(foot(page).getByRole('button', { name: 'Retry' })).toBeVisible();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  // (Nothing was written: the control still says what is saved.)
  await expect(card(page).getByRole('radio', { name: 'In order' })).toBeChecked();
  await shoot(page, 'error-saving-1440');
  failing = false;
  await foot(page).getByRole('button', { name: 'Retry' }).click();
  await expect(foot(page)).toHaveCount(0);
  await expect(card(page).getByRole('radio', { name: 'Any order' })).toBeChecked();
  await expect.poll(() => fake.item('sessions', `kroger-${today}`)?.ActivityFlow).toBe('open');
});

// (Today is the tab of events.run, granted per client, and a Producer reads only their own clients' sessions: a Kroger Producer, while Domino's is
// live, never reads Domino's session, so the card has no settings to show and nothing to change. The second guard, chips without controls when
// events.run is missing for the session shown, is pinned on TodayControls' source in scripts/test-today-view.js: no persona reaches it today.)
test('a person without events.run for the live session (a Kroger Producer while Domino\'s is live) gets no toggle and no controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await serveSharePoint(page, await site(PRODUCER, 'Producer', { live: 'c-dominos', clientId: 'c-kroger' }));
  await page.goto(pageUrl('admin.html'));
  await expect(card(page)).toContainText('Go live first. These apply to the live session.');
  await expect(toggle(page)).toHaveCount(0);
  await expect(card(page).getByRole('radio')).toHaveCount(0);
  await expect(checkSwitch(page)).toHaveCount(0);
});

test('axe finds nothing open or folded; segments, the switch and the chevron are 4.5:1 for words and 3:1 for icons', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, await site(SUPER, 'Super admin'));
  const scan = async () => (await new AxeBuilder({ page }).include('section.controls').analyze()).violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target).join(', ')}`);
  expect(await scan()).toEqual([]);
  await card(page).getByRole('radio', { name: 'Any order' }).check();
  await expect(foot(page)).toHaveCount(0);
  expect(await scan()).toEqual([]);
  const ratios = await card(page).evaluate((root) => {
    const rgb = (value: string) => { const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number); return { r, g, b, a }; };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a: string, b: string) => { const x = lum(rgb(a)); const y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const background = (element: Element): string => {
      for (let at: Element | null = element; at; at = at.parentElement) { const value = getComputedStyle(at).backgroundColor; if (rgb(value).a > 0) return value; }
      return 'rgb(255, 255, 255)';
    };
    const measure = (selector: string) => [...root.querySelectorAll(selector)].map((element) => ({
      selector, words: ratio(getComputedStyle(element).color, background(element)),
      icon: (() => { const svg = element.querySelector('svg'); return svg ? ratio(getComputedStyle(svg).color, background(svg)) : null; })(),
    }));
    return [...measure('.seg__option'), ...measure('.settings__toggle')];
  });
  for (const entry of ratios) {
    if (entry.selector !== '.settings__toggle') expect(entry.words, `${entry.selector} words`).toBeGreaterThanOrEqual(4.5);
    if (entry.icon !== null) expect(entry.icon, `${entry.selector} icon`).toBeGreaterThanOrEqual(3);
  }
  await toggle(page).click();
  expect(await scan()).toEqual([]);
});

test('motion off: the card folds and opens with no animation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, await site(SUPER, 'Super admin'), '?motion=off');
  await toggle(page).click();
  await expect(panel(page)).toBeHidden();
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => (animation.effect as KeyframeEffect | null)?.target?.closest?.('section.controls')).length)).toBe(0);
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
});

test('Go live on another client: the card stays open and speaks of the new live session', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await onSite(fake, (ds) => ds.planSession(plannedSession('c-dominos', 'dominos', today))); // (Prompt 47: Today goes live on a session that exists)
  await open(page, fake);
  await pickTodayClient(page, "Domino's");
  await page.getByTestId('go-live').click();
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible().catch(() => false)) await dialog.getByRole('button').last().click();
  await expect(todayPill(page)).toContainText('Live | 0 participants');
  await expect(card(page)).toContainText("For Domino's");
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
});
