import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { expectToday, pickTodaySession, plannedSession } from './today-support.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { STAFF_MODE_WARNING, localDate } from '../../migration/src/lib/admin/admin-today.js';
import { QR_SWITCH_CONFIRM, STAFF_SWITCH_CONFIRM } from '../../migration/src/lib/admin/today-view.js';

// Prompt 52 (v2 design pages 3, 4, 8 and 10; it was Prompt 45's folding card and Prompt 43's chips): Today's Session settings are the selected
// session's. Its line says what may be done with them; it does not fold (the design draws no chevron). Before today's session goes live, how
// people are identified and the activity order are segmented controls of real radios, each with the chosen option's line under it; the
// confidence check is a switch, and Animations a switch on its row. A footer shows only while a write is under way ("Saving…") or failed (its
// words and Retry). Prompt 66 (the owner, 16 Dec 2026): they can be changed while the session is upcoming, on any day, and while it is
// live; once it has ended they show read only: each choice's word and each switch's On or Off. The staff-mode sentence is Readiness's; the card carries a marker. The BUILT
// admin page against the mocked SharePoint REST, signed in as a Super admin.

const pictures = fileURLToPath(new URL('../../test-results/admin/session-settings/', import.meta.url));
const today = localDate();
const KROGER = `kroger-${today}`;
const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
const SUPER = me('vsatyadev', 'Satyadev, Vedala Venkata');
const WIDTHS = [{ width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }] as const;
const PREPARE_LINE = 'Changes save automatically.';
const LIVE_LINE = 'Changes save automatically and reach guests within about 25 seconds, or about 75 seconds for someone on a question. Animations change when a page next loads.';

/** A site with the sample clients, nothing live, Kroger's session planned today in staff mode, and `who` signed in holding `role`. */
async function site(who: ReturnType<typeof me>, role: string) {
  const fake = newFake({ user: who });
  await onSite(fake, async (ds) => {
    await seedPack(ds, samplePack());
    await ds.planSession(plannedSession('c-kroger', 'kroger', today));
    await ds.updateSession(KROGER, { participationMode: 'staff', activityFlow: 'sequential', confidenceCheck: false });
  });
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', {
    Title: `${who.Email}|${role}`, AppId: `${who.Email}|${role}|global|`, UserKey: who.Email, Role: role, ScopeType: 'global', ClientId: '', SessionId: '', Extras: '',
  });
  return fake;
}

/** Opens Today on today with Kroger's session selected, its settings ready to change. */
async function open(page: Page, fake: Fake, query = '') {
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}${query}`);
  await pickTodaySession(page, KROGER);
  await expectToday(page, 'Upcoming');
  await expect(card(page).getByRole('heading', { name: 'Session settings' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const card = (page: Page) => page.locator('section.controls');
const panel = (page: Page) => page.locator('#today-settings');
const locked = (page: Page) => page.getByTestId('controls-summary');
const foot = (page: Page) => page.getByTestId('settings-foot');
const checkSwitch = (page: Page) => page.getByTestId('check-switch');
const shoot = (page: Page, name: string) => card(page).screenshot({ path: `${pictures}${name}.png` });

test.beforeAll(async () => { await mkdir(pictures, { recursive: true }); });

for (const size of WIDTHS) {
  test(`at ${size.width} px: today's session before Go live shows the two segmented controls and the switches, with nothing to fold and no Done`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, await site(SUPER, 'Super admin'));
    await expect(page.getByTestId('settings-line')).toHaveText(PREPARE_LINE);
    await expect(page.getByTestId('settings-toggle')).toHaveCount(0);
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).toHaveAttribute('role', 'group');
    for (const [group, choices] of [['How people are identified', ['Personal QR code', 'Staff sign-in']], ['Activity order', ['In order', 'Any order']]] as const) {
      const radios = card(page).getByRole('group', { name: group }).getByRole('radio');
      await expect(radios, group).toHaveCount(2);
      for (const [index, name] of choices.entries()) await expect(radios.nth(index)).toHaveAccessibleName(name);
    }
    await expect(card(page).getByRole('radio', { name: 'Staff sign-in' })).toBeChecked();
    await expect(card(page).getByRole('radio', { name: 'In order' })).toBeChecked();
    await expect(page.getByTestId('flow-meaning')).toHaveText('Each activity unlocks when the one before it is finished.');
    await expect(checkSwitch(page)).toHaveAttribute('role', 'switch');
    await expect(checkSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(foot(page)).toHaveCount(0);
    await expect(card(page).getByRole('button', { name: 'Done' })).toHaveCount(0);
    if (size.width === 1440) await shoot(page, 'open-staff-1440');
  });
}

test('each change is written at once: Saving… while it is written, then no footer', async ({ page }) => {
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
  await expect(page.getByTestId('flow-meaning')).toHaveText('Guests can open any activity from the start.');
  await expect.poll(() => fake.item('sessions', KROGER)?.ActivityFlow).toBe('open');
  await checkSwitch(page).click();
  await expect(checkSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expect(foot(page)).toHaveCount(0);
  expect(states, 'a write said Saving…').toContain('saving');
  await expect(panel(page)).toBeVisible();
});

test('the keyboard: the groups in turn; the arrows move inside a control without choosing, Space chooses', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await open(page, fake);
  await card(page).getByRole('radio', { name: 'Staff sign-in' }).focus();
  await page.keyboard.press('Tab');
  await expect(card(page).getByRole('radio', { name: 'In order' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(card(page).getByRole('radio', { name: 'Any order' })).toBeFocused();
  await expect(card(page).getByRole('radio', { name: 'In order' }), 'an arrow does not choose').toBeChecked();
  await page.keyboard.press('Space');
  await expect.poll(() => fake.item('sessions', KROGER)?.ActivityFlow).toBe('open');
  await page.keyboard.press('Tab');
  await expect(checkSwitch(page)).toBeFocused();
});

test('the staff-mode notice: once on Today, in Readiness; a marker on How people are identified, only while Staff sign-in is chosen', async ({ page }) => {
  // Prompt 46: the design shows the sentence once, in Readiness. The card keeps a marker on the setting, and the row's action focuses the
  // chosen option.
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
  await box.getByRole('button', { name: 'Open session settings' }).click();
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
  // (Nothing was written: the control still says what is saved.)
  await expect(card(page).getByRole('radio', { name: 'In order' })).toBeChecked();
  await shoot(page, 'error-saving-1440');
  failing = false;
  await foot(page).getByRole('button', { name: 'Retry' }).click();
  await expect(foot(page)).toHaveCount(0);
  await expect(card(page).getByRole('radio', { name: 'Any order' })).toBeChecked();
  await expect.poll(() => fake.item('sessions', KROGER)?.ActivityFlow).toBe('open');
});

// (Prompt 66: another day's upcoming session is set ahead, as today's is. A person who may not run a session (events.run) reads its settings, as an
// ended session's are read: lib/admin/today-day.js settingsState, pinned in scripts/test-today-day.js.)
test("another day's session can be set ahead: its settings are the controls, and a change is written", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  const later = new Date(Date.now() + 7 * 864e5);
  const day = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
  await onSite(fake, (ds) => ds.planSession(plannedSession('c-dominos', 'dominos', day)));
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}#today?session=dominos-${day}`);
  await expect(page.locator(`.slots button.slot[data-session="dominos-${day}"]`)).toHaveAttribute('aria-current', 'true');
  await expectToday(page, 'Upcoming');
  await expect(page.getByTestId('settings-line')).toHaveText(PREPARE_LINE);
  await expect(locked(page)).toHaveCount(0);
  await expect(card(page).getByRole('radio')).toHaveCount(4);
  await card(page).getByRole('radio', { name: 'Any order' }).check();
  await expect.poll(() => fake.item('sessions', `dominos-${day}`)?.ActivityFlow).toBe('open');
  await checkSwitch(page).click();
  await expect.poll(() => fake.item('sessions', `dominos-${day}`)?.ConfidenceCheck).toBe(true);
});

test('axe finds nothing before Go live, after a change and while live; segments and the switch are 4.5:1 for words and 3:1 for icons', async ({ page }) => {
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
    return [...root.querySelectorAll('.seg__option, .adm-switch')].map((element) => ({
      selector: element.className, words: ratio(getComputedStyle(element).color, background(element)),
      icon: (() => { const svg = element.querySelector('svg'); return svg ? ratio(getComputedStyle(svg).color, background(svg)) : null; })(),
    }));
  });
  expect(ratios.length).toBeGreaterThanOrEqual(4);
  for (const entry of ratios) {
    expect(entry.words, `${entry.selector} words`).toBeGreaterThanOrEqual(4.5);
    if (entry.icon !== null) expect(entry.icon, `${entry.selector} icon`).toBeGreaterThanOrEqual(3);
  }
  await page.getByTestId('go-live').click();
  await expect(page.getByTestId('settings-line')).toHaveText(LIVE_LINE);
  await expect(card(page).getByRole('radio')).toHaveCount(4);
  expect(await scan()).toEqual([]);
});

test('motion off: a change in the card starts no animation', async ({ page }) => {
  // (Prompt 52: the card no longer folds, which was what this pinned; a change, with its Saving… footer, is what moves in it now.)
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await open(page, fake, '?motion=off');
  await card(page).getByRole('radio', { name: 'Any order' }).check();
  await expect.poll(() => fake.item('sessions', KROGER)?.ActivityFlow).toBe('open');
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => (animation.effect as KeyframeEffect | null)?.target?.closest?.('section.controls')).length)).toBe(0);
});

test('while live every setting can still be changed, each switch of how people are identified asks first, and End session makes them read only', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await site(SUPER, 'Super admin');
  await open(page, fake);
  await card(page).getByRole('radio', { name: 'Personal QR code' }).check();
  await expect.poll(() => fake.item('sessions', KROGER)?.ParticipationMode).toBe('client-visit');
  await page.getByTestId('go-live').click();
  await expectToday(page, 'Live', 0);
  await expect(page.getByTestId('settings-line')).toHaveText(LIVE_LINE);
  await expect(locked(page)).toHaveCount(0);
  await expect(card(page).getByRole('radio', { name: 'Personal QR code' })).toBeChecked();
  await card(page).getByRole('radio', { name: 'Any order' }).check();
  await expect.poll(() => fake.item('sessions', KROGER)?.ActivityFlow).toBe('open');
  await card(page).getByRole('radio', { name: 'In order' }).check();
  await expect.poll(() => fake.item('sessions', KROGER)?.ActivityFlow).toBe('sequential');
  await checkSwitch(page).click();
  await expect.poll(() => fake.item('sessions', KROGER)?.ConfidenceCheck).toBe(true);
  const asked: string[] = [];
  page.once('dialog', (dialog) => { asked.push(dialog.message()); void dialog.accept(); });
  await card(page).getByRole('radio', { name: 'Staff sign-in' }).check();
  await expect.poll(() => fake.item('sessions', KROGER)?.ParticipationMode).toBe('staff');
  page.once('dialog', (dialog) => { asked.push(dialog.message()); void dialog.accept(); });
  await card(page).getByRole('radio', { name: 'Personal QR code' }).check();
  await expect.poll(() => fake.item('sessions', KROGER)?.ParticipationMode).toBe('client-visit');
  expect(asked).toEqual([STAFF_SWITCH_CONFIRM, QR_SWITCH_CONFIRM]);
  await shoot(page, 'live-editable-1440');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'End session' }).click();
  await expectToday(page, 'Ended');
  await expect(page.getByTestId('settings-line')).toHaveText('Settings used for this session.');
  await expect(locked(page)).toHaveAttribute('data-locked', 'true');
  await expect(card(page).getByRole('radio')).toHaveCount(0);
  await expect(locked(page).locator('[data-group="mode"] .settings__value')).toHaveText('Personal QR code');
  await shoot(page, 'ended-read-only-1440');
});
