import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { addActivity, ds, chooseTab, openAdmin, shots, startLocal, stopLocal, today, type Local } from './admin-local.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { chooseToday, pickTodayClient, plannedSession, todayPill } from './today-support.js';

// Prompt 47 (design pages 1 and 2): Today picks a client and a session, with no date field. The BUILT admin page against the real local server, one
// server per test (admin-local.ts), at 1,280, 1,440 and 1,920 px: the two listboxes (groups, chips, keys), the pill, the empty state and its link
// to the client's page, a session added there and then started from Today, End, an old #today?client=&date= link and the new #today?session=, and
// the pill's colours. Pictures go to test-results/admin/today-pickers-*.png.

const WIDTHS = [1280, 1440, 1920] as const;
let local: Local | undefined;
test.beforeEach(async () => { local = await startLocal(); await mkdir(shots, { recursive: true }); });
test.afterEach(async () => { await stopLocal(local); local = undefined; });

const later = (days: number) => localDate(new Date(Date.now() + days * 86_400_000));
const goLive = (page: Page) => page.getByRole('button', { name: 'Go live', exact: true });
async function addClient(name: string) {
  const slug = (ds.slugify as (text: string) => string)(name);
  await ds.createClient({ id: `c-${slug}`, name, slug, status: 'active', logoUrl: '', primaryColor: '#045bcc', secondaryColor: '#64748b', createdAt: new Date().toISOString(), themeVersion: 1,
    theme: { version: 1, primary: '#045BCC', accent: null, tokens: {}, assets: { hero: null, logo: null, background: null, tile: null }, copy: { eventTitle: name.toUpperCase(), eventSubtitle: '', welcomeLine: '', logoText: name } } });
  return { id: `c-${slug}`, slug };
}
/** The open list's group labels and its options' words. */
async function listOf(page: Page, field: 'client' | 'session') {
  await page.locator(`#today-${field}`).click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  const groups = await list.locator('.pick__group').allTextContents();
  const options = (await list.getByRole('option').allTextContents()).map((text) => text.replace(/\s+/g, ' ').trim());
  return { groups, options };
}

test('at 1,280, 1,440 and 1,920: no date field and no meta row; two listboxes side by side with the pill at the right; groups, chips, 44 px rows', async ({ page }) => {
  // Kroger live now, Domino's upcoming in two days (11:00), Acme with nothing planned.
  await ds.activateClient('c-kroger', today);
  await ds.planSession({ ...plannedSession('c-dominos', 'dominos', later(2)), startTime: '11:00', title: 'Leadership day' });
  await addClient('Acme Foods');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await openAdmin(page, local!);
    const at = `at ${width}`;
    await expect(page.locator('input[type="date"]'), `${at}: no date field`).toHaveCount(0);
    for (const gone of ['participants', 'live-chip', 'session-id']) await expect(page.getByTestId(gone), `${at}: no ${gone}`).toHaveCount(0);
    await expect(page.getByText(/is already live for/), `${at}: no "already live for" line`).toHaveCount(0);
    // The selection is the live session; the pill says so, with "Live since" in its tooltip.
    await expect(todayPill(page)).toHaveText(/^Session status: ?Live \| 0 participants$/);
    await expect(todayPill(page)).toHaveAttribute('role', 'status');
    await expect(todayPill(page)).toHaveAttribute('title', /^Live since /);
    await expect(page.locator('#today-client')).toHaveText('Kroger');
    await expect(page.locator('#today-session')).toHaveText(`Kroger session | ${(await page.locator('#today-session').textContent())!.split(' | ')[1]}`);
    // The two fields side by side (from 1,100 px), each 44 px high; the pill's right edge is the fields' right edge.
    const client = (await page.locator('#today-client').boundingBox())!;
    const session = (await page.locator('#today-session').boundingBox())!;
    const pill = (await todayPill(page).boundingBox())!;
    expect(Math.abs(client.y - session.y), `${at}: side by side`).toBeLessThanOrEqual(1);
    expect(session.x, `${at}: Session right of Client`).toBeGreaterThan(client.x + client.width - 1);
    expect(client.height, `${at}: 44 px field`).toBeGreaterThanOrEqual(44);
    expect(Math.abs((pill.x + pill.width) - (session.x + session.width)), `${at}: the pill at the far right`).toBeLessThanOrEqual(2);
    expect(pill.y + pill.height, `${at}: the pill above the fields`).toBeLessThanOrEqual(client.y);
    // The cards start right under the header.
    const head = (await page.locator('.today__head').boundingBox())!;
    const card = (await page.locator('section:has(> .ready__head)').boundingBox())!;
    expect(card.y - (head.y + head.height), `${at}: the cards right under the header`).toBeLessThanOrEqual(40);

    const clients = await listOf(page, 'client');
    expect(clients.groups, `${at}: the groups`).toEqual(['Live now', 'Upcoming', 'Other clients']);
    expect(clients.options[0]).toMatch(/^Kroger\s*Live$/);
    expect(clients.options[1]).toMatch(/^Domino's\s*Next: \d{1,2}\s[A-Z][a-z]{2}$/);
    expect(clients.options, 'Other clients, by name').toContain('Acme Foods');
    for (const box of await page.getByRole('option').evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: `${shots}today-pickers-client-list-${width}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(page.locator('#today-client')).toBeFocused();

    // Domino's: its upcoming session is selected with it, "Leadership day | <date>, 11:00 AM" with an Upcoming chip; the pill says Upcoming.
    await pickTodayClient(page, "Domino's");
    await expect(page.locator('#today-session')).toContainText('Leadership day | ');
    await expect(page.locator('#today-session')).toHaveText(/11:00\sAM$/);
    await expect(todayPill(page)).toContainText('Upcoming');
    await expect(page.getByTestId('one-live')).toContainText('One session can be live at a time.');
    const sessions = await listOf(page, 'session');
    expect(sessions.options).toHaveLength(1);
    expect(sessions.options[0]).toMatch(/^Leadership day \| .+11:00\sAM\s*Upcoming$/);
    await page.screenshot({ path: `${shots}today-pickers-session-list-${width}.png` });
    await page.keyboard.press('Escape');
    // The not-live description's second line, once nothing is live (checked below); here, the ready card offers Check again and Go live.
    await expect(page.locator('.ready__head').getByRole('button', { name: 'Check again' })).toBeEnabled();
    await expect(goLive(page)).toBeVisible();
    await expect(page.locator('.ready__head').getByRole('button', { name: 'End session' }), 'End session only on the live session').toHaveCount(0);
    await page.screenshot({ path: `${shots}today-pickers-${width}.png`, fullPage: true });
    await page.goto('about:blank');
  }
});

test('no session: the placeholder, one row that opens the client\'s page, Go live off with why; a session added there is started from Today, then ended', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const acme = await addClient('Acme Foods');
  await addActivity(acme.id);
  await addActivity(acme.id, { title: 'Second' });
  await openAdmin(page, local!);
  await expect(page.getByTestId('today-line')).toContainText('Pick the client and session, check it is ready, then go live.');
  await pickTodayClient(page, 'Acme Foods');
  await expect(page.locator('#today-session')).toHaveText('No upcoming sessions');
  await expect(todayPill(page), 'no pill without a session').toHaveCount(0);
  await expect(goLive(page)).toBeDisabled();
  await expect(page.getByTestId('go-live-why')).toHaveText('Pick a session to go live.');
  const empty = await listOf(page, 'session');
  expect(empty.options).toEqual(['Add a session in Clients']);
  await page.getByRole('option', { name: 'Add a session in Clients' }).click();
  await expect(page).toHaveURL(new RegExp(`#clients/${acme.slug}`));

  // Add session: the title is optional (its placeholder is the name Today gives it), the date the next free day.
  await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('');
  await expect(page.getByLabel('Title')).toHaveAttribute('placeholder', 'Acme Foods session');
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(today);
  await page.getByLabel('Start time').fill('15:30');
  await page.getByTestId('create-session').click();
  const rows = page.getByTestId('client-sessions').locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Upcoming');
  const [made] = (await ds.listSessions()).filter((session: { clientId: string }) => session.clientId === acme.id) as { id: string }[];

  // Back on Today: Acme's session is there, named for the client, and Go live starts exactly it.
  await chooseTab(page, 'Today');
  await pickTodayClient(page, 'Acme Foods');
  await expect(page.locator('#today-session')).toContainText('Acme Foods session | ');
  await expect(page.locator('#today-session')).toHaveText(/3:30\sPM$/);
  await expect(goLive(page)).toBeEnabled();
  await goLive(page).click();
  await expect(page.getByText('Verified: participants now see Acme Foods')).toBeVisible();
  expect(await ds.getAppSettings()).toMatchObject({ activeSessionId: made.id, activeClientId: acme.id });
  expect((await ds.listSessions()).filter((session: { clientId: string }) => session.clientId === acme.id), 'Go live made no session').toHaveLength(1);
  await expect(todayPill(page)).toContainText('Live | 0 participants');
  await expect(page.locator('.ready__head').getByRole('button', { name: 'Check again' }), 'Check again stays on while live').toBeEnabled();
  await expect(page.locator('.ready__head').getByRole('button', { name: 'End session' })).toBeVisible();
  await expect(goLive(page)).toHaveCount(0);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.locator('.ready__head').getByRole('button', { name: 'End session' }).click();
  await expect(todayPill(page)).toContainText('Ended');
  expect((await ds.getSession(made.id)).status).toBe('completed');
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
  await expect(page.locator('#today-client')).toHaveText("Domino's");
  await expect(page.locator('#today-session')).toContainText('Kick-off | ');

  await page.evaluate(() => { window.location.hash = '#clients'; });
  await page.evaluate((hash) => { window.location.hash = hash; }, `#today?session=dominos-${day}`);
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.locator('#today-session')).toContainText('Kick-off | ');

  await page.evaluate(() => { window.location.hash = '#today?session=no-such-session'; });
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('You cannot open that session here: it is not one of yours, or it no longer exists.')).toBeVisible();
});

test('the pill and the chips: Upcoming in an amber outline, Live in green, each at least 4.5:1 on its own background', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ds.activateClient('c-kroger', today);
  await ds.planSession({ ...plannedSession('c-dominos', 'dominos', later(1)), startTime: '10:00' });
  await openAdmin(page, local!);
  const ratio = (selector: string) => page.locator(selector).first().evaluate((element) => {
    const rgb = (value: string) => (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => [r, g, b].map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((sum, v, index) => sum + v * [0.2126, 0.7152, 0.0722][index], 0);
    const style = getComputedStyle(element);
    let back = style.backgroundColor;
    for (let at: Element | null = element; at && /rgba\(0, 0, 0, 0\)|transparent/.test(back); at = at.parentElement) back = getComputedStyle(at).backgroundColor;
    const [a, b] = [lum(rgb(style.color)), lum(rgb(back))].sort((x, y) => y - x);
    return { ratio: (a + 0.05) / (b + 0.05), outline: style.boxShadow };
  });
  const live = await ratio('[data-testid="session-pill"][data-kind="live"]');
  expect(live.ratio, 'Live pill').toBeGreaterThanOrEqual(4.5);
  await chooseToday(page, 'client', "Domino's");
  const upcoming = await ratio('[data-testid="session-pill"][data-kind="upcoming"]');
  expect(upcoming.ratio, 'Upcoming pill').toBeGreaterThanOrEqual(4.5);
  expect(upcoming.outline, 'an outline, not a fill').toContain('inset');
  await page.locator('#today-client').click();
  for (const kind of ['live', 'upcoming']) {
    const chip = await ratio(`[role="option"] .pick__chip[data-kind="${kind}"], [role="option"] .pick__chip`);
    expect(chip.ratio, `${kind} chip in the list`).toBeGreaterThanOrEqual(4.5);
  }
});
