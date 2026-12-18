import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ORPHAN_RULES } from '../../migration/src/lib/setup/orphans.js';
import { axeCheck, describeFindings } from './a11y-support.js';
import { isRead, newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 50, Phase C: Setup's Manage → Clients and Cleanup, a site owner's. Nothing is read until Read clients or Scan for orphans; the danger zones are
// folded; a client's Delete client... shows what would go, asks for the client's exact name and always needs a backup taken in this visit (so its
// button stays off, and says why); the live client is refused in words; Remove sample clients refuses while a sample is live; the orphans scan reads
// only, counts each list and shows a few ids, and Delete orphans removes exactly those after the site's list prefix is typed. No sideways scroll at
// 1440 or 1024 px; axe finds nothing. In Chromium and WebKit; the words are the page's.

const shots = fileURLToPath(new URL('../../test-results/setup/', import.meta.url));
const OWNER = { Id: 42, Title: 'Casey Example', IsSiteAdmin: true };
const KROGER = 'kroger-2026-10-11';

/** A site owner's site: Kroger on 11 Oct (one iPad, ended), Domino's live on 8 Dec; one admin; and orphans: an iPad of a session that is gone, an activity of a client that is gone, with a question and an answer option. */
async function managedSite(fake: Fake = newFake({ user: OWNER })) {
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: 'x'.repeat(64) });
  await seedAndGoLive(fake, 'c-kroger', '2026-10-11');
  await onSite(fake, async (ds) => {
    await ds.beginVisit(crypto.randomUUID(), KROGER, 'c-kroger');
    await ds.endSession(KROGER);
    await ds.activateClient('c-dominos', '2026-12-08');
  });
  fake.add('tracks', { AppId: 't-gone', Title: 't-gone', SessionId: 'kroger-2025-05-05', ClientId: 'c-kroger' });
  fake.add('sections', { AppId: 'a-lost', Title: 'Lost', ClientId: 'c-nobody', QuestionIds: '["q-lost"]' });
  fake.add('questions', { AppId: 'q-lost', Title: 'q-lost', SectionId: 'a-lost', QuestionType: 'single-select', Prompt: 'Lost?' });
  fake.add('options', { AppId: 'o-lost', Title: 'o-lost', QuestionId: 'q-lost', Label: 'Yes' });
  return fake;
}

async function openSetup(page: Page, fake: Fake, { width = 1280 } = {}) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}

const rowsOf = (fake: Fake, key: string) => (fake.lists.get(key) ?? []) as Record<string, unknown>[];
const clients = (page: Page) => page.getByRole('region', { name: 'Clients', exact: true });
const cleanup = (page: Page) => page.getByRole('region', { name: 'Cleanup', exact: true });
const rail = (page: Page) => page.getByRole('navigation', { name: 'Setup areas' });

async function readClients(page: Page) {
  await clients(page).getByRole('button', { name: 'Read clients' }).click();
  await expect(clients(page).getByTestId('clients-status')).toContainText('Read 2 clients. Nothing on the site was changed.');
}

test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

test('Clients: nothing read until Read clients; each client with its counts; the live client cannot be deleted; the danger zone is folded', async ({ page }) => {
  const fake = await managedSite();
  fake.reset();
  await openSetup(page, fake);
  await expect(page.getByTestId('super-admins')).toBeVisible();
  expect(fake.requests.some((entry) => entry.list === 'options' || entry.list === 'questions'), 'Clients and Cleanup read nothing as the page opens').toBe(false);
  await readClients(page);
  const table = clients(page).getByTestId('clients-table');
  await expect(table.getByRole('row')).toHaveCount(3);
  const kroger = table.locator('tr[data-client="c-kroger"]');
  await expect(kroger).toContainText('Kroger');
  await expect(kroger.getByRole('rowheader')).toHaveText(/Kroger\s*Active, sample/);
  await expect(kroger.getByRole('cell').first()).toHaveText('1');
  const dominos = table.locator('tr[data-client="c-dominos"]');
  await expect(dominos.getByRole('rowheader')).toHaveText(/Domino's\s*Live, sample/);
  await expect(dominos).toContainText('Live: end its session in Today first');
  await expect(dominos.getByRole('button')).toHaveCount(0);
  await expect(page.getByTestId('clients-danger').getByRole('button', { name: /Deletes data for good/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(rail(page).getByRole('link', { name: /^Clients/ })).toContainText('Ready');
});

test('Delete client...: what would go, the client\'s exact name, and a backup always: the button stays off and says why; nothing is written', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await readClients(page);
  fake.reset();
  await clients(page).getByRole('button', { name: 'Delete Kroger...' }).click();
  const zone = page.getByTestId('clients-danger');
  await expect(zone.getByRole('button', { name: /Deletes data for good/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('client-delete-preview')).toHaveText(/^1 client: 1 session \(0 answers, 1 iPad, \d+ guest codes?\), \d+ activit(y|ies), \d+ questions?, \d+ answer options?, 0 pictures$/);
  await expect(page.getByTestId('client-delete-backup')).toHaveText('Download a backup first. This delete needs one, taken in this visit.');
  const run = page.getByTestId('client-delete-run');
  await expect(run).toHaveText('Delete Kroger');
  await page.getByTestId('client-delete-phrase').fill('kroger');
  await expect(run).toBeDisabled();
  await page.getByTestId('client-delete-phrase').fill('Kroger');
  await expect(run).toBeDisabled();
  await expect(run).toHaveAccessibleDescription(/Download a backup first\. This delete needs one, taken in this visit\./);
  expect(fake.requests.filter((entry) => !isRead(entry)), 'the preview wrote nothing').toEqual([]);
  expect(rowsOf(fake, 'clients').some((row) => row.AppId === 'c-kroger')).toBe(true);
});

test('Remove sample clients refuses while a sample client is live, in words, and writes nothing', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  fake.reset();
  await page.getByTestId('samples-danger').getByRole('button', { name: /Deletes data for good/ }).click();
  await page.getByTestId('samples-remove').getByRole('button', { name: 'Find the sample clients' }).click();
  await expect(page.getByTestId('samples-remove').getByRole('status')).toHaveText("Domino's has a live session. End it in Today, or stop it in Setup's Live sessions, before deleting the client."); // (Prompt 72: it was "is live now. End its session in Today, or go live with another client, before deleting it.")
  await expect(page.getByTestId('samples-remove-run')).toHaveCount(0);
  expect(fake.requests.filter((entry) => !isRead(entry))).toEqual([]);
});

test('Cleanup: the scan reads only, counts each list and shows ids; Delete orphans asks for the list prefix and removes exactly those', async ({ page }, info) => {
  const fake = await managedSite(newFake({ user: OWNER, prefix: 'PMS3' }));
  await openSetup(page, fake);
  fake.reset();
  await cleanup(page).getByRole('button', { name: 'Scan for orphans' }).click();
  await expect(cleanup(page).getByTestId('cleanup-status')).toHaveText('4 orphans: 1 iPad, 1 answer option, 1 question, 1 activity. Nothing on the site was changed.');
  const table = cleanup(page).getByTestId('cleanup-table');
  await expect(table.locator('tr[data-list="tracks"]')).toContainText(/iPads\s*1\s*t-gone/);
  await expect(table.locator('tr[data-list="sections"]')).toContainText('a-lost');
  expect(fake.requests.filter((entry) => !isRead(entry)), 'the scan wrote nothing').toEqual([]);
  await expect(rail(page).getByRole('link', { name: /^Cleanup/ })).toContainText('Needs attention');
  await cleanup(page).getByRole('button', { name: 'Delete orphans...' }).click();
  await expect(page.getByTestId('orphans-delete-preview')).toHaveText('4 orphans: 1 iPad, 1 answer option, 1 question, 1 activity');
  await expect(page.getByTestId('orphans-delete-backup')).toHaveText('Download a backup first.');
  const run = page.getByTestId('orphans-delete-run');
  await expect(run).toHaveText('Delete 4 orphans');
  await expect(run).toBeDisabled();
  await expect(page.getByTestId('orphans-delete').getByText('Type PMS3 to confirm.')).toBeVisible();
  await page.getByTestId('orphans-delete-phrase').fill('PMS3');
  await expect(run).toBeEnabled();
  await page.screenshot({ path: `${shots}manage-orphans-${info.project.name}.png`, fullPage: false });
  await run.click();
  await expect(page.getByTestId('orphans-delete-report')).toHaveText('Deleted 4 orphans. Nothing is left.');
  await expect(cleanup(page).getByTestId('cleanup-status')).toHaveText('No orphans: every item points to something that is there. Nothing on the site was changed.');
  await expect(rail(page).getByRole('link', { name: /^Cleanup/ })).toContainText('Ready');
  const writes = fake.requests.filter((entry) => !isRead(entry) && entry.list);
  expect(writes.every((entry) => ORPHAN_RULES.some(({ list }) => list === entry.list)), 'only the scanned lists are written to').toBe(true);
  expect(rowsOf(fake, 'tracks').some((row) => row.AppId === 't-gone')).toBe(false);
  expect(rowsOf(fake, 'sections').some((row) => row.AppId === 'a-lost')).toBe(false);
  expect(rowsOf(fake, 'sessions').length, 'every session stays').toBe(2);
});

test('someone who does not own the site: Clients and Cleanup are off, in words, and read nothing', async ({ page }) => {
  const fake = await managedSite(newFake());
  fake.reset();
  await openSetup(page, fake);
  await expect(clients(page).getByTestId('manage-refused')).toHaveText('Ask a site owner. These tools delete data.');
  await expect(clients(page).getByRole('button', { name: 'Read clients' })).toBeDisabled();
  await expect(cleanup(page).getByRole('button', { name: 'Scan for orphans' })).toBeDisabled();
  await expect(rail(page).getByRole('link', { name: /^Cleanup/ })).toContainText('Optional');
  expect(fake.requests.some((entry) => entry.list === 'options' || entry.list === 'questions')).toBe(false);
});

for (const width of [1440, 1024]) {
  test(`Clients read, a delete previewed, orphans scanned: no sideways scroll at ${width} px, and axe finds nothing`, async ({ page }, info) => {
    const fake = await managedSite();
    await openSetup(page, fake, { width });
    await readClients(page);
    await clients(page).getByTestId('clients-table').screenshot({ path: `${shots}manage-clients-${width}-${info.project.name}.png` });
    await clients(page).getByRole('button', { name: 'Delete Kroger...' }).click();
    await expect(page.getByTestId('client-delete-preview')).toBeVisible();
    await cleanup(page).getByRole('button', { name: 'Scan for orphans' }).click();
    await expect(cleanup(page).getByTestId('cleanup-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await cleanup(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}manage-cleanup-${width}-${info.project.name}.png`, fullPage: false });
    if (info.project.name === 'chromium') expect(describeFindings((await axeCheck(page, `setup manage clients ${width}`)).findings)).toBe('');
  });
}
