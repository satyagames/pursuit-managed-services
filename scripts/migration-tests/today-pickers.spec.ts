import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { addActivity, ds, chooseTab, openAdmin, shots, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { expectToday, pickTodaySession, plannedSession } from './today-support.js';
import { expectFieldValue, pickDate, pickTime } from './fields.js';

// Prompt 47 (design pages 1 and 2) picked a client and a session in two listboxes. Prompt 52 (v2 design pages 3 to 10): a Day schedule of the
// day's sessions (rows you click, arrow keys between them), an "All clients" filter (Prompt 47's client listbox, same keys), a date navigator and
// a stats strip. The BUILT admin page against the real local server, one server per test (admin-local.ts), at 1,280, 1,440 and 1,920 px: the
// strip, the groups, the filter, the rows' chips, the empty day and its link to Clients, a session added there and then started from Today, End,
// an old #today?client=&date= link and the new #today?session=, and the chips' colours. Pictures go to test-results/admin/today-pickers-*.png.

const WIDTHS = [1280, 1440, 1920] as const;
let local: Local | undefined;
test.beforeEach(async () => { local = await startLocal(); await mkdir(shots, { recursive: true }); });
test.afterEach(async () => { await stopLocal(local); local = undefined; });

const later = (days: number) => localDate(new Date(Date.now() + days * 86_400_000));
const longDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const goLive = (page: Page) => page.getByRole('button', { name: 'Go live', exact: true });
const selectedRow = (page: Page) => page.locator('.slots button.slot[aria-current="true"]');
const stat = (page: Page, name: string) => page.getByTestId('today-stats').locator('div').filter({ hasText: name }).locator('dd');
async function addClient(name: string) {
  const slug = (ds.slugify as (text: string) => string)(name);
  await ds.createClient({ id: `c-${slug}`, name, slug, status: 'active', logoUrl: '', primaryColor: '#045bcc', secondaryColor: '#64748b', createdAt: new Date().toISOString(), themeVersion: 1,
    theme: { version: 1, primary: '#045BCC', accent: null, tokens: {}, assets: { hero: null, logo: null, background: null, tile: null }, copy: { eventTitle: name.toUpperCase(), eventSubtitle: '', welcomeLine: '', logoText: name } } });
  return { id: `c-${slug}`, slug };
}

test('at 1,280, 1,440 and 1,920: the strip, the Day schedule\'s groups and rows, the client filter and its keys, 32 px rows', async ({ page }) => {
  // Kroger live now; Domino's at 11:00 today; Acme with nothing planned.
  await ds.planSession({ ...plannedSession('c-kroger', 'kroger', today), startTime: '09:30' });
  await ds.activateClient('c-kroger', today);
  await ds.planSession({ ...plannedSession('c-dominos', 'dominos', today), startTime: '11:00', title: 'Leadership day' });
  await addClient('Acme Foods');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await openAdmin(page, local!);
    const at = `at ${width}`;
    await expect(page.getByTestId('today-title'), `${at}: the day's title`).toHaveText('Today');
    await expect(stat(page, 'Total sessions')).toHaveText('2');
    await expect(stat(page, 'Live now')).toHaveText('1');
    await expect(stat(page, 'Upcoming')).toHaveText('1');
    await expect(page.locator('.slots__group')).toHaveText(['Live now', 'Upcoming']);
    // The selection is the live session, and its card says so.
    await expect(selectedRow(page)).toHaveAttribute('data-session', `kroger-${today}`);
    await expect(selectedRow(page).locator('.slot__chip')).toHaveText('Live');
    await expectToday(page, 'Live', 0);
    for (const box of await page.locator('.slots button.slot').evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height))) expect(box, `${at}: a row is a 32 px target`).toBeGreaterThanOrEqual(32);
    // Arrow keys move between the rows.
    await selectedRow(page).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator(`.slots button.slot[data-session="dominos-${today}"]`)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(selectedRow(page)).toBeFocused();

    // The filter: All clients, then the clients with sessions the person may run, by name; keys as a select-only combobox.
    await page.locator('#today-client').click();
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(['All clients', "Domino's", 'Kroger']);
    await page.screenshot({ path: `${shots}today-pickers-client-list-${width}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(page.locator('#today-client')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.type('Dom');
    await page.keyboard.press('Enter');
    await expect(page.locator('#today-client')).toHaveText("Domino's");
    // Domino's: its session is selected with it, with its readiness; the ready card offers Check again and Go live, and no End session.
    await expect(page.locator('.slots button.slot')).toHaveCount(1);
    await expect(selectedRow(page)).toContainText('Leadership day');
    await expect(selectedRow(page)).toContainText('11:00');
    await expectToday(page, 'Upcoming');
    // (Prompt 72: it said "One session can be live at a time." here. Several can be: the notice is gone, and Kroger stays in the Live now panel.)
    await expect(page.getByTestId('one-live')).toHaveCount(0);
    await expect(page.getByTestId('live-now').locator('.livenow__card')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Check again' })).toBeEnabled();
    await expect(goLive(page)).toBeVisible();
    await expect(page.getByTestId('end-session'), 'End session only on the live session').toHaveCount(0);
    await page.screenshot({ path: `${shots}today-pickers-${width}.png`, fullPage: true });
    await page.goto('about:blank');
  }
});

test('an empty day: No sessions scheduled and the link to Clients; a session added there is started from Today, then ended', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const acme = await addClient('Acme Foods');
  await addActivity(acme.id);
  await addActivity(acme.id, { title: 'Second' });
  await openAdmin(page, local!);
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByTestId('schedule-empty')).toContainText('No sessions scheduled');
  await page.getByRole('button', { name: 'Previous day' }).click();
  await page.getByTestId('schedule-empty').getByRole('button', { name: 'Add a session in Clients' }).click();
  await expect(page).toHaveURL(/#clients$/);
  await page.getByRole('button', { name: 'Open workspace: Acme Foods', exact: true }).click();

  // Add session: the title is optional (its placeholder is an example), the date the next free day.
  await page.getByRole('button', { name: 'Add session' }).first().click();
  const drawer = page.getByTestId('session-drawer');
  await expect(drawer.getByLabel('Session title')).toHaveValue('');
  await expectFieldValue(drawer.getByLabel(/^Visit date/), today);
  // (Prompt 68: on today the list starts at the current quarter hour, so the spec takes the day's last one, which any run before 11:45 PM offers.)
  await pickTime(drawer.getByLabel('Start time'), '23:45');
  await page.getByTestId('create-session').click();
  const rows = page.getByTestId('client-sessions').locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Upcoming');
  const [made] = (await ds.listSessions()).filter((session: { clientId: string }) => session.clientId === acme.id) as { id: string }[];

  // Back on Today: Acme's session is there, named for the client, and Go live starts exactly it.
  await chooseTab(page, 'Today');
  await pickTodaySession(page, made.id);
  await expect(selectedRow(page)).toContainText('Acme Foods session');
  await expect(selectedRow(page)).toContainText('11:45');
  await expect(goLive(page)).toBeEnabled();
  await goLive(page).click();
  await expect(page.getByText('Verified: participants now see Acme Foods')).toBeVisible();
  expect(await ds.getSession(made.id), 'live is on the session\'s own row (Prompt 72; it was the settings item\'s pointer)').toMatchObject({ isLive: true, clientId: acme.id });
  expect((await ds.listSessions()).filter((session: { clientId: string }) => session.clientId === acme.id), 'Go live made no session').toHaveLength(1);
  await expectToday(page, 'Live', 0);
  await expect(page.getByTestId('end-session')).toBeVisible();
  await expect(goLive(page)).toHaveCount(0);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByTestId('end-session').click();
  await expectToday(page, 'Ended');
  expect((await ds.getSession(made.id)).status).toBe('completed');
});

// (Prompt 55, the owner on 10 Dec 2026: Today opened on the remembered session's day, "Wednesday, 2 December" for an old Kroger session; it opens on
// today's date, whatever was chosen before, and the navigator goes to other days.)
test('with only a past session, remembered from an earlier visit, Today opens on today: its date, an empty day, 0 0 0 0, nothing selected', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // The seed's one session, on 18 Sep 2026, opened by its address and chosen (Today remembers the choice in this browser).
  await openAdmin(page, local!);
  await page.evaluate(() => { window.location.hash = '#today?session=s-kroger-kickoff'; });
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByTestId('today-date')).toHaveAttribute('aria-label', /18 September 2026/);
  await page.locator('.slots button.slot[data-session="s-kroger-kickoff"]').click();
  await expect(selectedRow(page)).toHaveAttribute('data-session', 's-kroger-kickoff');

  // Opened again without an address: today's date, nothing selected, the empty day, no error.
  await page.evaluate(() => { window.location.hash = '#today'; });
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByTestId('today-date')).toHaveAttribute('aria-label', new RegExp(longDay(today)));
  await expect(page.getByTestId('today-today')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('today-title')).toHaveText('Today');
  await expect(page.getByTestId('today-line')).toHaveText('View the day’s sessions and prepare each one to go live.');
  await expect(page.getByTestId('schedule-empty')).toContainText('No sessions scheduled');
  for (const name of ['Total sessions', 'Live now', 'Upcoming', 'Ended']) await expect(stat(page, name)).toHaveText('0');
  await expect(selectedRow(page)).toHaveCount(0);
  await expect(goLive(page)).toHaveCount(0);
  await expect(page.getByText(/Could not load Today/)).toHaveCount(0);

  // The navigator still reaches the old session's day.
  await pickDate(page.getByTestId('today-date'), '2026-09-18');
  await expect(page.getByTestId('today-date')).toHaveAttribute('aria-label', /18 September 2026/);
  await expect(selectedRow(page)).toHaveAttribute('data-session', 's-kroger-kickoff');
});

test('links: the old #today?client=&date= still selects that session, #today?session= is the new form, and one the person cannot open says so', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const day = later(3);
  await ds.planSession({ ...plannedSession('c-dominos', 'dominos', day), startTime: '09:00', title: 'Kick-off' });
  await openAdmin(page, local!);
  await page.evaluate((hash) => { window.location.hash = hash; }, `#today?client=c-dominos&date=${day}`);
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(selectedRow(page)).toHaveAttribute('data-session', `dominos-${day}`);
  await expect(selectedRow(page)).toContainText('Kick-off');

  await page.evaluate(() => { window.location.hash = '#clients'; });
  await page.evaluate((hash) => { window.location.hash = hash; }, `#today?session=dominos-${day}`);
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(selectedRow(page)).toHaveAttribute('data-session', `dominos-${day}`);
  await expect(page.getByTestId('today-date')).toHaveAttribute('aria-label', new RegExp(longDay(day)));

  await page.evaluate(() => { window.location.hash = '#today?session=no-such-session'; });
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('You cannot open that session here: it is not one of yours, or it no longer exists.')).toBeVisible();
});

test('the rows\' chips: Live in green, Upcoming in amber, each at least 4.5:1 on its own background', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ds.planSession({ ...plannedSession('c-kroger', 'kroger', today), startTime: '09:30' });
  await ds.activateClient('c-kroger', today);
  await ds.planSession({ ...plannedSession('c-dominos', 'dominos', today), startTime: '16:00' });
  await openAdmin(page, local!);
  const ratio = (selector: string) => page.locator(selector).first().evaluate((element) => {
    const rgb = (value: string) => (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => [r, g, b].map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((sum, v, index) => sum + v * [0.2126, 0.7152, 0.0722][index], 0);
    const style = getComputedStyle(element);
    let back = style.backgroundColor;
    for (let at: Element | null = element; at && /rgba\(0, 0, 0, 0\)|transparent/.test(back); at = at.parentElement) back = getComputedStyle(at).backgroundColor;
    const [a, b] = [lum(rgb(style.color)), lum(rgb(back))].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  expect(await ratio('.slot__chip[data-kind="live"]'), 'Live chip').toBeGreaterThanOrEqual(4.5);
  expect(await ratio('.slot__chip[data-kind="upcoming"]'), 'Upcoming chip').toBeGreaterThanOrEqual(4.5);
});
