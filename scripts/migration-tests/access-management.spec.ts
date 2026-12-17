import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { axeCheck, describeFindings } from './a11y-support.js';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { chooseOption } from './fields.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';

// Prompt 65: access management on Setup, in the BUILT pages against the mocked SharePoint REST. The site owner's grid on Setup: nothing is read
// until Read the grid, a change is reviewed in a sentence and saved by a second press, the column holds the cells that differ and one audit line is
// written; axe finds nothing on the card. On the admin page, an Admin with the owner's intended set-up stored (Run the day, Content, Guests and QR
// View; See results, See people and Add people Yes; Export, Live and Names No, as by default) has the tabs the grid gives, Today and Guests & QR read-only with their notices, and Results
// without Download or Live; with nothing stored the same Admin has the defaults. Nothing reaches a real tenant.

const ADMIN_EMAIL = 'pulmathur@deloitte.com';
const ADMIN = { Id: 7, Title: 'Mathur, Pulkit', Email: ADMIN_EMAIL, LoginName: `i:0#.f|membership|${ADMIN_EMAIL}`, IsSiteAdmin: false };
const OWNER = { Id: 42, Title: 'Casey Example', IsSiteAdmin: true };
const TODAY = new Date().toLocaleDateString('en-CA'); // (the page's day is the computer's own, not UTC's: late in the evening they differ)

/** The owner's intended Admin set-up (the brief's fixture; never a default). */
const OWNERS_ADMIN = {
  v: 1, rev: 1, by: 'owner@deloitte.com', at: '2026-12-15T10:00:00.000Z',
  cells: {
    'events.run': { Admin: 'view' }, 'content.edit': { Admin: 'view' }, 'guests.manage': { Admin: 'view' }, 'qr.manage': { Admin: 'view' },
    'results.view': { Admin: 'yes' }, 'users.view': { Admin: 'yes' }, 'users.manage': { Admin: 'yes' },
  },
};

/** Pictures for the owner (not compared): test-results/access-management/. */
const shots = fileURLToPath(new URL('../../test-results/access-management/', import.meta.url));
test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

const settingsRow = (fake: Fake) => (fake.lists.get('appsettings') as Record<string, unknown>[]).find((row) => row.AppId === 'default')!;
const rowsOf = (fake: Fake, key: string) => (fake.lists.get(key) ?? []) as Record<string, unknown>[];

/** The sample clients, a planned Kroger session today, and the Admin as a person of the access lists, with `stored` in the grid's column. */
async function adminSite(stored: unknown) {
  const fake = newFake({ user: ADMIN });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  fake.add('users', { Title: ADMIN_EMAIL, AppId: ADMIN_EMAIL, FullName: ADMIN.Title, Email: ADMIN_EMAIL, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: 'pulmathur|Admin', AppId: `${ADMIN_EMAIL}|Admin|global|`, UserKey: ADMIN_EMAIL, Role: 'Admin', ScopeType: 'global', ClientId: '', SessionId: '', Extras: '' });
  fake.add('sessions', {
    Title: 'Morning workshop', AppId: `kroger-${TODAY}-0900`, ClientId: 'c-kroger', SessionDate: `${TODAY}T00:00:00Z`, SectionIds: '[]', Status: 'not-started',
    ParticipationMode: 'staff', ActivityFlow: 'sequential', ConfidenceCheck: false, StartTime: '09:00', Sequence: 1, Period: 'FY27-Q3', PlannedDate: `${TODAY}T08:00:00Z`,
  });
  if (stored !== null) settingsRow(fake).AccessOverrides = JSON.stringify(stored);
  return fake;
}

const tabs = async (page: Page) => {
  await expect(page.getByRole('tablist').first().getByRole('tab').first()).toBeVisible();
  return (await page.getByRole('tablist').first().getByRole('tab').allTextContents()).map((text) => text.trim());
};

async function openAdmin(page: Page, fake: Fake) {
  const served = await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(pageUrl('admin.html'));
  return served;
}

test.describe('the admin page applies the site\'s grid', () => {
  test('with nothing stored an Admin has the defaults: Clients, Templates and People', async ({ page }) => {
    await openAdmin(page, await adminSite(null));
    expect(await tabs(page)).toEqual(['Clients', 'Templates', 'People']);
  });

  test('the owner\'s Admin set-up: Today, Clients, Results, Templates, People; Today and Guests & QR read-only; Results without Download or Live', async ({ page, browserName }) => {
    const fake = await adminSite(OWNERS_ADMIN);
    fake.reset();
    await openAdmin(page, fake);
    expect(await tabs(page)).toEqual(['Today', 'Clients', 'Results', 'Templates', 'People']);
    // (No request more: the settings item came in the sign-in's own $batch. Not in WebKit, whose fulfilled $batch loses its boundary, so the page
    // there reads plainly: migration/playwright.config.ts, WEBKIT_NOT_RUN.)
    const signIn = fake.requests.filter((entry) => (entry as { parts?: { url?: string }[] }).parts?.some((part) => String(part.url ?? '').includes('PMSAppSettings')));
    if (browserName === 'chromium') expect(signIn.length, 'the settings item is read in a $batch').toBeGreaterThan(0);

    await page.getByRole('tab', { name: 'Today' }).click();
    await expect(page.getByTestId('view-only').filter({ hasText: 'not start or end them' })).toBeVisible();
    await expect(page.getByTestId('today-stats')).toBeVisible(); // (the day is read: the absent buttons below are absent, not still to come)
    await expect(page.getByText('Morning workshop').first()).toBeVisible(); // (the planned session is there to look at)
    await expect(page.getByRole('button', { name: /^Go live/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^End session/ })).toHaveCount(0);
    await page.screenshot({ path: `${shots}admin-today-view-only.png` });

    await page.getByRole('tab', { name: 'Results' }).click();
    await expect(page.getByRole('heading', { name: 'Results', level: 2 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Live display' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);

    await page.evaluate(() => { window.location.hash = '#clients/kroger/guests'; }); // (Prompt 45: Guests & QR inside the client)
    await expect(page.getByTestId('view-only').filter({ hasText: 'guests and QR codes but not change them' })).toBeVisible();
    await page.screenshot({ path: `${shots}admin-guests-view-only.png` });
    await page.evaluate(() => { window.location.hash = '#clients/kroger/activities'; });
    await expect(page.locator('[data-testid="view-only"]:visible').first()).toBeVisible();
  });
});

test.describe('Setup: Access management', () => {
  async function openSetup(page: Page, fake: Fake) {
    await serveSharePoint(page, fake);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(pageUrl('setup.html'));
    await expect(page.getByTestId('overview-version')).toContainText('ready');
  }
  const card = (page: Page) => page.getByRole('region', { name: 'Access management', exact: true });

  test('the site owner reads the grid, changes a cell, reviews it in a sentence and saves it: the column holds the change and one audit line is written', async ({ page }) => {
    const fake = newFake({ user: OWNER });
    await onSite(fake, (ds) => seedPack(ds, samplePack()));
    fake.reset();
    await openSetup(page, fake);
    await expect(card(page).getByTestId('access-grid'), 'nothing of the grid is shown until it is read').toHaveCount(0);
    expect(rowsOf(fake, 'auditlog').length, 'nothing written as the page opens').toBe(0);
    await card(page).getByRole('button', { name: 'Read the grid' }).click();
    await expect(card(page).getByTestId('access-last-changed')).toContainText('Never changed on this site');
    await expect(card(page).getByTestId('access-differ')).toHaveText('Every cell has its default.');
    // The Super admin column and the locked rows are not fields.
    await expect(card(page).getByTestId('cell-roles.global-Admin')).toHaveCount(0);
    await expect(card(page).getByTestId('cell-events.run-Super admin')).toHaveCount(0);
    // A cell that needs another is refused beside it.
    await chooseOption(card(page).getByTestId('cell-results.export-Designer'), 'Yes');
    await expect(card(page).getByText('Needs "See results" first.')).toBeVisible();
    await chooseOption(card(page).getByTestId('cell-events.run-Admin'), 'View');
    await expect(card(page).getByTestId('access-differ')).toHaveText('1 cell differs from the defaults.');
    await expect(card(page).locator('tr[data-action="events.run"] td[data-role="Admin"]')).toContainText('Default: No');

    await card(page).screenshot({ path: `${shots}setup-grid-changed.png` });
    const { findings } = await axeCheck(page, 'Setup, Access management with a change');
    expect(findings, describeFindings(findings)).toEqual([]);

    await card(page).getByTestId('access-review-open').click();
    await expect(card(page).getByTestId('access-review')).toContainText('Admin may now look at, not change: start or end a session (was: no)');
    await expect(card(page).getByTestId('access-review')).toContainText('within 5 minutes');
    await card(page).getByTestId('access-review').screenshot({ path: `${shots}setup-review.png` });
    await card(page).getByTestId('access-save').click();
    await expect(card(page).getByTestId('access-grid-status')).toContainText('1 cell changed, rev 1');
    const stored = JSON.parse(String(settingsRow(fake).AccessOverrides));
    expect([stored.v, stored.rev, stored.cells]).toEqual([1, 1, { 'events.run': { Admin: 'view' } }]);
    const lines = rowsOf(fake, 'auditlog').filter((row) => row.Action === 'access-grid');
    expect(lines.map((row) => row.Detail)).toEqual(['Access grid changed: 1 cell. Admin events.run no to view']);
    await expect(card(page).getByTestId('access-last-changed')).toContainText('rev 1');
  });
});
