import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SESSION_OWNED } from '../../migration/src/lib/admin/session-delete.js';
import { axeCheck, describeFindings } from './a11y-support.js';
import { isRead, newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';
import { chooseOption } from './fields.js';
import { answerSetup } from './setup-ask.js';

// Prompt 50, Phase B: Setup's Manage → Sessions, a site owner's. Nothing is read until Read sessions; the danger zone is folded; a row's Delete data...
// shows what would go and asks for the exact phrase before its button is on; two sessions need a backup taken in this visit; a quick filter counts before
// it selects; Stop ends a run part way and Run again deletes what is left; Live sessions (Prompt 72) and Expire unused guest codes; anyone who does not own
// the site sees the tools off, in words. No sideways scroll at 1440 or 1024 px; axe finds nothing. In Chromium and WebKit; the words are the page's.

const shots = fileURLToPath(new URL('../../test-results/setup/', import.meta.url));
const OWNER = { Id: 42, Title: 'Casey Example', IsSiteAdmin: true };
const KROGER = 'kroger-2026-10-11';
const DOMINOS_OLD = 'dominos-2026-11-02';
const DOMINOS_LIVE = 'dominos-2026-12-08';

/** A site owner's site: Kroger on 11 Oct (one iPad, ended), Domino's on 2 Nov (ended, nobody came), Domino's live on 8 Dec; one admin. */
async function managedSite(fake: Fake = newFake({ user: OWNER })) {
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: 'x'.repeat(64) });
  await seedAndGoLive(fake, 'c-kroger', '2026-10-11');
  await onSite(fake, async (ds) => {
    await ds.beginVisit(crypto.randomUUID(), KROGER, 'c-kroger');
    await ds.endSession(KROGER);
    await ds.activateClient('c-dominos', '2026-11-02');
    await ds.endSession(DOMINOS_OLD);
    await ds.activateClient('c-dominos', '2026-12-08');
  });
  return fake;
}

async function openSetup(page: Page, fake: Fake, { width = 1280, latencyMs = 0 } = {}) {
  await serveSharePoint(page, fake, { latencyMs });
  await page.setViewportSize({ width, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}

/** The rows the fake holds in one list. */
const rowsOf = (fake: Fake, key: string) => (fake.lists.get(key) ?? []) as Record<string, unknown>[];
const card = (page: Page) => page.getByRole('region', { name: 'Sessions', exact: true });
const danger = (page: Page) => page.getByTestId('sessions-danger');

async function readSessions(page: Page) {
  await card(page).getByRole('button', { name: 'Read sessions' }).click();
  await expect(card(page).getByTestId('sessions-status')).toContainText('Read 3 sessions. Nothing on the site was changed.');
  await expect(card(page).getByTestId('sessions-table').getByText('Reading...')).toHaveCount(0);
}

test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

test('nothing is read until Read sessions; the danger zone is folded; the live session cannot be ticked or deleted', async ({ page }) => {
  const fake = await managedSite();
  fake.reset();
  await openSetup(page, fake);
  await expect(page.getByTestId('super-admins')).toBeVisible();
  expect(fake.requests.some((entry) => entry.list === 'sessions' || entry.list === 'tracks'), 'Sessions reads nothing as the page opens').toBe(false);
  await readSessions(page);
  const table = card(page).getByTestId('sessions-table');
  await expect(table.getByRole('row')).toHaveCount(4);
  const live = table.locator(`tr[data-session="${DOMINOS_LIVE}"]`);
  await expect(live).toContainText('Live');
  await expect(live.getByRole('checkbox')).toBeDisabled();
  await expect(live).toContainText('Live: end it in Today first');
  await expect(table.locator(`tr[data-session="${KROGER}"]`)).toContainText('Ended');
  await expect(danger(page).getByRole('button', { name: /Deletes data for good/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('navigation', { name: 'Setup areas' }).getByRole('link', { name: /^Sessions/ })).toContainText('Ready');
});

test('a row\'s Delete data...: what would go, the nudge, the exact phrase, then only that session goes', async ({ page }, info) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await readSessions(page);
  fake.reset();
  await card(page).getByRole('button', { name: "Delete data of Domino's, 2 Nov 2026..." }).click();
  await expect(danger(page).getByRole('button', { name: /Deletes data for good/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(danger(page)).toContainText('There is no undo. Take a backup first.');
  await expect(page.getByTestId('sessions-delete-preview')).toHaveText('1 session: 0 answers, 0 iPads, 0 guest codes, 0 pictures');
  await expect(page.getByTestId('sessions-delete-backup')).toHaveText('Download a backup first.');
  const run = page.getByTestId('sessions-delete-run');
  await expect(run).toHaveText('Delete 1 session');
  await expect(run).toBeDisabled();
  await page.getByTestId('sessions-delete-phrase').fill('delete 1 session');
  await expect(run).toBeDisabled();
  await expect(page.getByText('Type DELETE 1 SESSION to go on.')).toBeVisible();
  await page.getByTestId('sessions-delete-phrase').fill('DELETE 1 SESSION');
  await expect(run).toBeEnabled();
  expect(fake.requests.filter((entry) => !isRead(entry)), 'the preview wrote nothing').toEqual([]);
  await page.screenshot({ path: `${shots}manage-delete-${info.project.name}.png`, fullPage: false });
  await run.click();
  await expect(page.getByTestId('sessions-delete-report')).toHaveText('Deleted 1 session: 0 answers, 0 iPads, 0 guest codes, 0 pictures. Nothing is left.');
  await expect(card(page).getByTestId('sessions-status')).toContainText('Read 2 sessions.');
  const writes = fake.requests.filter((entry) => !isRead(entry) && entry.list);
  expect(writes.length).toBeGreaterThan(0);
  // (Prompt 52, Phase 3: a session owns its copy of the activities, so their questions and options go with it.)
  expect(writes.every((entry) => ['questions', 'options'].includes(String(entry.list)) || SESSION_OWNED.some(({ list }) => list === entry.list)), 'only a session\'s lists are written to').toBe(true);
  expect(rowsOf(fake, 'sessions').map((row) => row.AppId).sort()).toEqual([DOMINOS_LIVE, KROGER].sort());
});

test('Delete selected: two sessions need a backup taken in this visit, so the button stays off, and says why', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await readSessions(page);
  await card(page).getByRole('checkbox', { name: 'Select Kroger, 11 Oct 2026' }).check();
  await card(page).getByRole('checkbox', { name: "Select Domino's, 2 Nov 2026" }).check();
  await expect(card(page).getByTestId('sessions-selected')).toHaveText('2 selected');
  await card(page).getByRole('button', { name: 'Delete selected...' }).click();
  await danger(page).getByRole('button', { name: 'Show what would go' }).click();
  await expect(page.getByTestId('sessions-delete-preview')).toHaveText('2 sessions: 0 answers, 1 iPad, 0 guest codes, 0 pictures');
  await expect(page.getByTestId('sessions-delete-backup')).toHaveText('Download a backup first. This delete needs one, taken in this visit.');
  await page.getByTestId('sessions-delete-phrase').fill('DELETE 2 SESSIONS');
  await expect(page.getByTestId('sessions-delete-run')).toBeDisabled();
  await expect(page.getByTestId('sessions-delete-run')).toHaveAccessibleDescription(/Download a backup first\. This delete needs one, taken in this visit\./);
});

test('a quick filter counts what it would pick before anything is selected, then selects them', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await readSessions(page);
  const quick = card(page).getByTestId('sessions-quick');
  await chooseOption(quick.getByLabel('Pick'), { label: 'Ended with no answers' });
  await quick.getByRole('button', { name: 'Count them' }).click();
  await expect(quick.getByTestId('sessions-quick-words')).toHaveText('2 sessions match: 1 iPad, 0 guest codes, 0 with answers. Nothing is selected yet.');
  await expect(card(page).getByTestId('sessions-selected')).toHaveText('0 selected');
  await quick.getByRole('button', { name: 'Select these 2' }).click();
  await expect(card(page).getByTestId('sessions-selected')).toHaveText('2 selected');
});

test('Stop ends a run part way and says what is left; Run again deletes only that, and the bar says how far it got as a number', async ({ page }) => {
  const fake = await managedSite();
  for (let at = 0; at < 24; at += 1) fake.add('uservisitlogs', { AppId: `v-${at}`, Title: `v-${at}`, SessionId: DOMINOS_OLD, ClientId: 'c-dominos' });
  await openSetup(page, fake, { latencyMs: 120 });
  await readSessions(page);
  await card(page).getByRole('button', { name: "Delete data of Domino's, 2 Nov 2026..." }).click();
  await page.getByTestId('sessions-delete-phrase').fill('DELETE 1 SESSION');
  await page.getByTestId('sessions-delete-run').click();
  const bar = page.getByTestId('setup-running');
  await expect(bar.getByTestId('setup-progress')).toHaveText(/^\d+ of 27$/); // (25 until Prompt 52, Phase 3: and the session's two own activities)
  await bar.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByTestId('sessions-delete-report')).toContainText(/^Stopped: \d+ items? (is|are) left\. 1 session stays in Sessions: press Run again to delete what is left\./);
  expect(rowsOf(fake, 'sessions').some((row) => row.AppId === DOMINOS_OLD), 'the session item is the last to go').toBe(true);
  await danger(page).getByRole('button', { name: 'Run again' }).click();
  await expect(page.getByTestId('sessions-delete-preview')).toHaveText('1 session: 0 answers, 0 iPads, 0 guest codes, 0 pictures');
  await page.getByTestId('sessions-delete-phrase').fill('DELETE 1 SESSION');
  await page.getByTestId('sessions-delete-run').click();
  await expect(page.getByTestId('sessions-delete-report')).toContainText('Nothing is left.', { timeout: 20_000 });
  expect(rowsOf(fake, 'uservisitlogs').filter((row) => row.SessionId === DOMINOS_OLD)).toEqual([]);
  expect(rowsOf(fake, 'sessions').some((row) => row.AppId === DOMINOS_OLD)).toBe(false);
});

// (Prompt 72, the owner, 18 Dec 2026: this was "Clear the live session: the exact phrase, then no session is live and the settings item stays".
// Live is on the session's own row and several can be live, so the tool is the Live sessions card: every live session, Stop live for one.)
test('Live sessions: every live session is listed with the limit; Stop live asks, stops that one alone, ends nothing and leaves the settings item', async ({ page }) => {
  const fake = await managedSite();
  await onSite(fake, (ds) => ds.activateClient('c-kroger', '2026-12-09'));
  await openSetup(page, fake);
  const live = page.getByTestId('live-sessions');
  await expect(live.getByTestId('live-limit')).toHaveValue('10');
  const settingsBefore = JSON.stringify(rowsOf(fake, 'appsettings'));
  await live.getByRole('button', { name: 'Show live sessions' }).click();
  await expect(live.getByTestId('live-sessions-status')).toContainText('2 of 10 live now.');
  const rows = live.getByTestId('live-sessions-rows').locator('li');
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId('overview-live')).toContainText('2 sessions live: ');
  const dominos = live.locator(`li[data-session="${DOMINOS_LIVE}"]`);
  await expect(dominos).toContainText("Domino's");
  await expect(dominos.locator('.setup-stage')).toHaveText('Live');
  // No stops nothing.
  await dominos.getByRole('button', { name: /^Stop live/ }).click();
  expect(await answerSetup(page, false)).toContain('Stop this session being live?');
  expect(rowsOf(fake, 'sessions').find((row) => row.AppId === DOMINOS_LIVE)?.IsLive).toBe(true);
  // Yes stops Domino's alone: its row is not live and has not ended; Kroger's is as it was; the settings item is not written.
  await dominos.getByRole('button', { name: /^Stop live/ }).click();
  await answerSetup(page, true);
  await expect(live.getByTestId('live-sessions-status')).toContainText('is no longer live. Nothing was ended.');
  await expect(rows).toHaveCount(1);
  const stopped = rowsOf(fake, 'sessions').find((row) => row.AppId === DOMINOS_LIVE)!;
  expect(stopped.IsLive).toBe(false);
  expect(stopped.Status).not.toBe('completed');
  expect(rowsOf(fake, 'sessions').find((row) => row.AppId === 'kroger-2026-12-09')?.IsLive).toBe(true);
  expect(JSON.stringify(rowsOf(fake, 'appsettings'))).toBe(settingsBefore);
  await expect(page.getByTestId('overview-live')).not.toContainText("Domino's");
});

test('Expire unused guest codes: a count first, then the codes of ended sessions only, nothing deleted', async ({ page }) => {
  const fake = await managedSite();
  fake.add('qrtokens', { AppId: 'code-old', Title: 'code-old', SessionId: KROGER, ClientId: 'c-kroger', Used: false });
  fake.add('qrtokens', { AppId: 'code-live', Title: 'code-live', SessionId: DOMINOS_LIVE, ClientId: 'c-dominos', Used: false });
  await openSetup(page, fake);
  fake.reset();
  const expire = page.getByTestId('expire-codes');
  await expire.getByRole('button', { name: 'Count unused codes' }).click();
  await expect(page.getByTestId('expire-codes-preview')).toHaveText('1 unused guest code of 1 ended session.');
  await page.getByTestId('expire-codes-run').click();
  await expect(page.getByTestId('expire-codes-report')).toHaveText('Expired 1 guest code. Nothing was deleted.');
  expect(rowsOf(fake, 'qrtokens').find((row) => row.AppId === 'code-old')?.Used).toBe(true);
  expect(rowsOf(fake, 'qrtokens').find((row) => row.AppId === 'code-live')?.Used).toBe(false);
  expect(fake.requests.filter((entry) => !isRead(entry) && entry.list).every((entry) => entry.list === 'qrtokens')).toBe(true);
});

test('someone who does not own the site: the Manage tools are off, in words, and read nothing', async ({ page }) => {
  const fake = await managedSite(newFake());
  fake.reset();
  await openSetup(page, fake);
  await expect(card(page).getByTestId('manage-refused')).toHaveText('Ask a site owner. These tools delete data.');
  await expect(card(page).getByRole('button', { name: 'Read sessions' })).toBeDisabled();
  await expect(page.getByTestId('live-sessions').getByRole('button', { name: 'Show live sessions' })).toBeDisabled(); // (Prompt 72: it was Show the live session)
  await expect(page.getByTestId('live-limit')).toBeDisabled();
  await expect(page.getByRole('navigation', { name: 'Setup areas' }).getByRole('link', { name: /^Sessions/ })).toContainText('Optional');
  expect(fake.requests.some((entry) => entry.list === 'sessions' || entry.list === 'tracks')).toBe(false);
});

for (const width of [1440, 1024]) {
  test(`Sessions read, a preview open: no sideways scroll at ${width} px, and axe finds nothing`, async ({ page }, info) => {
    const fake = await managedSite();
    await openSetup(page, fake, { width });
    await readSessions(page);
    await card(page).getByTestId('sessions-table').screenshot({ path: `${shots}manage-table-${width}-${info.project.name}.png` });
    await card(page).getByRole('button', { name: "Delete data of Domino's, 2 Nov 2026..." }).click();
    await expect(page.getByTestId('sessions-delete-preview')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await card(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}manage-${width}-${info.project.name}.png`, fullPage: false });
    if (info.project.name === 'chromium') expect(describeFindings((await axeCheck(page, `setup manage ${width}`)).findings)).toBe('');
  });
}
