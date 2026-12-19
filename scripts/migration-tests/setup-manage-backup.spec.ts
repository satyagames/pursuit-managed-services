import { test, expect, type Page } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { axeCheck, describeFindings } from './a11y-support.js';
import { isRead, newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 50, Phase D: Setup's Manage → Backup and PIN list, and This copy's Copy as pms-config.txt. Download a backup reads, reads the file back, and
// downloads pms-backup-<site>-<yyyy-mm-dd-hhmm>.json, the version 2 file Restore a backup takes (Prompt 73), with no admin in it; a backup taken in this visit opens the
// deletes that need one (a client, deleted for good, here); the backup line in a delete leads to Backup. The PIN list changes a PIN (never shown) and
// removes an admin after the exact name, and never the last one. No sideways scroll at 1440 or 1024 px; axe finds nothing. In Chromium and WebKit.

const shots = fileURLToPath(new URL('../../test-results/setup/', import.meta.url));
const OWNER = { Id: 42, Title: 'Casey Example', IsSiteAdmin: true };
const KROGER = 'kroger-2026-10-11';
const HASH = 'a'.repeat(64);

/** A site owner's site: Kroger on 11 Oct (one iPad, ended), Domino's live on 8 Dec; two admins. */
async function managedSite(fake: Fake = newFake({ user: OWNER })) {
  fake.add('adminusers', { AppId: 'admin-asha', Title: 'Asha Rao', Name: 'Asha Rao', PinHash: HASH });
  fake.add('adminusers', { AppId: 'admin-ben', Title: 'Ben Ode', Name: 'Ben Ode', PinHash: 'b'.repeat(64) });
  await seedAndGoLive(fake, 'c-kroger', '2026-10-11');
  await onSite(fake, async (ds) => {
    await ds.beginVisit(crypto.randomUUID(), KROGER, 'c-kroger');
    await ds.endSession(KROGER);
    await ds.activateClient('c-dominos', '2026-12-08');
  });
  return fake;
}

async function openSetup(page: Page, fake: Fake, { width = 1280 } = {}) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}

const rowsOf = (fake: Fake, key: string) => (fake.lists.get(key) ?? []) as Record<string, unknown>[];
const backup = (page: Page) => page.getByRole('region', { name: 'Backup', exact: true });
const pins = (page: Page) => page.getByRole('region', { name: 'PIN list', exact: true });
const rail = (page: Page) => page.getByRole('navigation', { name: 'Setup areas' });

/** Download a backup, and the file it gave. */
async function takeBackup(page: Page) {
  const waiting = page.waitForEvent('download');
  await backup(page).getByRole('button', { name: 'Download a backup' }).click();
  const download = await waiting;
  await expect(backup(page).getByTestId('backup-status')).toContainText('Backup ready: ');
  return { name: download.suggestedFilename(), file: JSON.parse(await readFile((await download.path())!, 'utf8')) };
}

test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

test('Download a backup: read back, then the version 2 file Restore a backup takes, named for the site and the minute; no admin in it; the site is told of it in one audit line and one note, and nothing else is written', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  fake.reset();
  await expect(rail(page).getByRole('link', { name: /^Backup/ })).toContainText('Optional');
  await expect(backup(page).getByRole('checkbox', { name: 'Include answers' })).toBeChecked();
  const { name, file } = await takeBackup(page);
  expect(name).toMatch(/^pms-backup-[a-z0-9-]+-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  // (Prompt 73: the full backup, version 2: what it is, where and when it was taken, what it holds and lacks, then the records, parents first.)
  expect(Object.keys(file)).toEqual(['version', 'app', 'schema', 'takenAt', 'site', 'part', 'includes', 'missingColumns', 'pictures', 'pictureFolder', 'counts', 'data']);
  expect([file.version, file.part]).toEqual([2, { n: 1, of: 1 }]);
  const always = ['clients', 'brandtemplates', 'sections', 'questions', 'options', 'sessions', 'users', 'roleassignments'];
  expect(Object.keys(file.data)).toEqual([...always, 'visitorroster', 'qrtokens', 'tracks', 'responses', 'uservisitlogs', 'sessionsummary', 'auditlog', 'appsettings']);
  expect(file.data.adminusers).toBeUndefined();
  expect(file.data.sessions.every((session: Record<string, unknown>) => !('isLive' in session) && !('liveSince' in session)), 'a session\'s live state is not in a file').toBe(true);
  expect(file.data.clients.map((client: { id: string }) => client.id).sort()).toEqual(['c-dominos', 'c-kroger']);
  expect(JSON.stringify(file)).not.toContain(HASH);
  await expect(backup(page).getByTestId('backup-status')).toHaveText(new RegExp(`^Backup ready: 2 clients, 0 templates, \\d+ activities, \\d+ questions, \\d+ answer options, 2 sessions, .*1 iPad, \\d+ answer items?.* Saved as ${name.replace(/\./g, '\\.')}\\.$`));
  await expect(backup(page).getByTestId('backup-taken')).toBeVisible();
  await expect(rail(page).getByRole('link', { name: /^Backup/ })).toContainText('Ready');
  // (Prompt 73, Phase 6: the backup itself is only the download; the site is told of it: one audit line, and the note the Overview reads.)
  expect(fake.requests.filter((entry) => !isRead(entry) && !entry.path.endsWith('/$batch')).map((entry) => entry.list), 'a backup writes one audit line and its note, and nothing else').toEqual(['auditlog', 'appsettings']);
  await expect(page.getByTestId('overview-backup')).toContainText('Last backup: less than an hour ago');
  await backup(page).getByRole('checkbox', { name: 'Include answers' }).uncheck();
  const without = await takeBackup(page);
  expect(Object.keys(without.file.data)).toEqual([...always, 'auditlog', 'appsettings']);
});

test('the backup line in a delete leads to Backup; once a backup is taken, a client is deleted for good, children first', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  const clients = page.getByRole('region', { name: 'Clients', exact: true });
  await clients.getByRole('button', { name: 'Read clients' }).click();
  await clients.getByRole('button', { name: 'Delete Kroger...' }).click();
  await expect(page.getByTestId('client-delete-backup')).toHaveText('Download a backup first. This delete needs one, taken in this visit.');
  await page.getByTestId('client-delete-backup').getByRole('link', { name: 'Download a backup first.' }).click();
  await expect(page.getByRole('heading', { name: 'Backup', exact: true })).toBeFocused();
  await takeBackup(page);
  await page.getByTestId('client-delete-phrase').fill('Kroger');
  const run = page.getByTestId('client-delete-run');
  await expect(run).toBeEnabled();
  await run.click();
  await expect(page.getByTestId('client-delete-report')).toHaveText(/^Deleted 1 client: 1 session .*\. Nothing is left\.$/, { timeout: 20_000 });
  expect(rowsOf(fake, 'clients').map((row) => row.AppId)).toEqual(['c-dominos']);
  expect(rowsOf(fake, 'sessions').some((row) => row.ClientId === 'c-kroger')).toBe(false);
  expect(rowsOf(fake, 'sections').some((row) => row.ClientId === 'c-kroger')).toBe(false);
  await expect(clients.getByTestId('clients-status')).toContainText('Read 1 client.');
});

test('the PIN list: Change PIN (never shown) and Remove after the exact name; the last admin is refused in words', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await expect(pins(page).getByTestId('pins-table').getByRole('row')).toHaveCount(3);
  await pins(page).getByRole('button', { name: 'Change the PIN of Asha Rao' }).click();
  await expect(page.getByLabel('New PIN (6 to 12 digits)')).toBeFocused();
  await page.getByLabel('New PIN (6 to 12 digits)').fill('730561');
  await page.getByLabel('The new PIN again').fill('730561');
  await pins(page).getByRole('button', { name: 'Save the new PIN' }).click();
  await expect(pins(page).getByTestId('pins-status')).toHaveText('Changed the PIN of Asha Rao. The old PIN no longer unlocks the admin page.');
  const asha = rowsOf(fake, 'adminusers').filter((row) => row.Name === 'Asha Rao');
  expect(asha.map((row) => row.PinHash)).toEqual([sha256Hex('730561')]);
  await expect(page.locator('body')).not.toContainText('730561');

  await pins(page).getByRole('button', { name: 'Remove Ben Ode...' }).click();
  await expect(page.getByTestId('pin-remove-preview')).toHaveText('Ben Ode, one of 2 admins. They can no longer unlock the admin page with their PIN.');
  await expect(page.getByTestId('pin-remove-run')).toBeDisabled();
  await page.getByTestId('pin-remove-phrase').fill('Ben Ode');
  await page.getByTestId('pin-remove-run').click();
  await expect(page.getByTestId('pin-remove-report')).toHaveText('Removed Ben Ode. 1 admin is left.');
  expect(rowsOf(fake, 'adminusers').map((row) => row.Name)).toEqual(['Asha Rao']);
  await pins(page).getByRole('button', { name: 'Remove Asha Rao...' }).click();
  await expect(page.getByTestId('pin-remove').getByRole('status')).toHaveText('At least one admin is needed, or nobody can open the admin page by PIN.');
  await expect(page.getByTestId('pin-remove-run')).toHaveCount(0);
});

test('Copy as pms-config.txt shows the settings in use in the file\'s format', async ({ page, browserName }) => {
  if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const fake = await managedSite(newFake({ user: OWNER, prefix: 'PMS3' }));
  await openSetup(page, fake);
  await page.getByTestId('copy-config').click();
  await expect(page.getByTestId('copy-config-text')).toHaveText('{\n  "configVersion": 1,\n  "listPrefix": "PMS3"\n}');
  await expect(page.getByTestId('copy-config-status')).toBeVisible();
});

test('someone who does not own the site: Backup and the PIN list are off, in words', async ({ page }) => {
  const fake = await managedSite(newFake());
  await openSetup(page, fake);
  await expect(backup(page).getByTestId('manage-refused')).toHaveText('Ask a site owner. These tools delete data.');
  await expect(backup(page).getByRole('button', { name: 'Download a backup' })).toBeDisabled();
  await expect(pins(page).getByRole('button', { name: 'Change the PIN of Asha Rao' })).toBeDisabled();
});

for (const width of [1440, 1024]) {
  test(`Backup and the PIN list: no sideways scroll at ${width} px, and axe finds nothing`, async ({ page }, info) => {
    const fake = await managedSite();
    await openSetup(page, fake, { width });
    await takeBackup(page);
    await pins(page).getByRole('button', { name: 'Change the PIN of Asha Rao' }).click();
    await pins(page).getByRole('button', { name: 'Remove Ben Ode...' }).click();
    await expect(page.getByTestId('pin-remove-preview')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.evaluate(() => document.getElementById('backup-heading')?.closest('section')?.scrollIntoView({ block: 'start' }));
    await expect(rail(page).getByRole('link', { name: /^Backup/ }), 'the rail follows the page to Backup').toHaveAttribute('aria-current', 'location');
    await page.screenshot({ path: `${shots}manage-backup-${width}-${info.project.name}.png`, fullPage: false });
    await pins(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}manage-pins-${width}-${info.project.name}.png`, fullPage: false });
    if (info.project.name === 'chromium') expect(describeFindings((await axeCheck(page, `setup manage backup ${width}`)).findings)).toBe('');
  });
}
