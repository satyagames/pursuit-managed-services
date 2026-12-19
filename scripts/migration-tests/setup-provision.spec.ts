import { test, expect, type Page } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { pickTodayClient, plannedSession } from './today-support.js';
import { LIBRARY, LISTS, VERSION } from '../../migration/src/lib/schema/pms-schema.js';
import { makePlan } from '../../migration/src/lib/setup/provision.js';
import { answerSetup } from './setup-ask.js'; // (Prompt 56, Phase 6: Setup asks on the page's own dialog, not the browser's)

// Phase 10c-3: the built Setup page prepares a site, against the mocked SharePoint REST (scripts/sharepoint-fake.js). Nothing reaches a real
// tenant: what the real site answers to each request is QA-TESTING.md's to see.

/** Every list of the schema and the picture library, by key: `without` all of them is a site with nothing of the app on it. */
// (Prompt 22: read from the schema. Typed out, it missed Prompt 21's four lists, and its counts went stale at every new column.)
const EVERYTHING = [...Object.keys(LISTS), 'logoLibrary'];
/** What Show the plan says of a site with nothing on it, and what Create then makes (one write each), from Setup's own plan of an empty site. */
const EMPTY = makePlan({ lists: new Map(), fields: new Map(), reads: 0 }, { ...Object.fromEntries(Object.entries(LISTS).map(([key, list]) => [key, list.title])), logoLibrary: LIBRARY });
const PLAN_WORDS = `${EMPTY.summary}.`;
const WRITES = EMPTY.lists.length + EMPTY.columns.length + EMPTY.settings.length;
const CREATED = new RegExp(`^Created ${EMPTY.lists.length} lists, ${EMPTY.columns.length} columns and ${EMPTY.settings.length} settings in [\\d.]+ s \\(${WRITES} writes\\)\\.$`);
const READY_WORDS = `The site is marked ready: every list passed the check, and the settings item of PMSAppSettings now says version ${VERSION}.`;

async function openSetup(page: Page, fake: Fake) {
  const served = await serveSharePoint(page, fake);
  await page.goto(pageUrl('setup.html'));
  return served;
}
const lists = (page: Page) => page.getByRole('region', { name: /Lists/ });
async function showPlan(page: Page) {
  await lists(page).getByRole('button', { name: 'Show the plan' }).click();
  await expect(page.getByTestId('plan-status')).toHaveText('Nothing on the site was changed.');
}

test('Show the plan on a site with nothing on it: every list, column and setting, in words, and nothing written', async ({ page }) => {
  const fake = newFake({ without: EVERYTHING, schemaVersion: null });
  const served = await openSetup(page, fake);
  await showPlan(page);
  await expect(page.getByTestId('plan-summary')).toHaveText(PLAN_WORDS);
  const activities = page.locator('[data-testid="plan"] [data-list="sections"]');
  await expect(activities.getByRole('heading', { name: 'PMSActivities (new)' })).toBeVisible();
  await expect(activities).toContainText('Create the list PMSActivities.');
  await expect(activities).toContainText('Create 9 columns: AppId, SortOrder, Enabled, IndustryTags, QuestionIds, ClientId, Description, Kind, SessionId.');
  await expect(activities).toContainText('Turn attachments off, content approval off.');
  // The internal names and definitions are there, folded away.
  await activities.getByText('Technical details').click();
  await expect(activities).toContainText('<Field Type="Number" Name="SortOrder" StaticName="SortOrder" DisplayName="SortOrder" Required="FALSE" />');
  expect(fake.writes(), 'the plan writes nothing').toEqual([]);
  expect(served.unexpected).toEqual([]);
});

test('Show the plan on a complete site says "Nothing to create", and names what is already as the app needs', async ({ page }) => {
  const fake = newFake();
  await openSetup(page, fake);
  await showPlan(page);
  await expect(page.getByTestId('plan-summary')).toHaveText('Nothing to create.');
  await expect(page.getByTestId('plan-settled')).toContainText('Already as the app needs: PMSClients, PMSClientSessions');
  // (Prompt 27: the permissions moved out of the plan to a section with its own Apply, which the owner chose; showing the plan still writes nothing.)
  await expect(page.getByTestId('plan-permissions')).toHaveCount(0);
  await expect(page.getByTestId('permissions-matrix').getByRole('row')).toHaveCount(20); // (19 until Prompt 54: the brand templates' row)
  await expect(page.getByTestId('permissions-matrix')).toContainText('PMS add only');
  expect(fake.writes()).toEqual([]);
});

test('Show the plan reports a column of the wrong type and a rich-text column, with their fixes, and plans nothing for them', async ({ page }) => {
  const fake = newFake();
  fake.field('sections', 'SortOrder')!.TypeAsString = 'Text';
  fake.field('clients', 'ThemeJson')!.RichText = true;
  await openSetup(page, fake);
  await showPlan(page);
  await expect(page.getByTestId('plan-summary')).toHaveText('Nothing to create. 2 things Setup will not touch need fixing by hand (below).');
  await expect(page.locator('[data-testid="plan"] [data-list="sections"]')).toContainText('SortOrder is of type Text; the app needs Number. To fix: A column\'s type is not changed here.');
  await expect(page.locator('[data-testid="plan"] [data-list="clients"]')).toContainText('ThemeJson is rich text; the app keeps plain text in it. To fix: In the list\'s settings, edit ThemeJson: choose Plain text');
  expect(fake.writes()).toEqual([]);
});

// ---- Create (Phase 10c-3, part C) ---------------------------------------------------------------------------------------------------------

async function create(page: Page) {
  await lists(page).getByRole('button', { name: 'Create', exact: true }).click();
  expect(await answerSetup(page, true)).toContain('It only adds');
}

test('Create is off until the plan has been shown, then carries it out, says what it made, and reads the site again: "Nothing to create"', async ({ page }) => {
  const fake = newFake({ without: EVERYTHING, schemaVersion: null });
  const served = await openSetup(page, fake);
  await expect(lists(page).getByRole('button', { name: 'Create', exact: true })).toBeDisabled();
  await showPlan(page);
  await expect(lists(page).getByRole('button', { name: 'Create', exact: true })).toBeEnabled();
  await lists(page).getByRole('button', { name: 'Create', exact: true }).click();
  await answerSetup(page, false);
  expect(fake.writes(), 'cancelling writes nothing').toEqual([]);
  await create(page);
  await expect(page.getByTestId('create-progress')).toHaveText(CREATED, { timeout: 30_000 });
  await expect(page.getByTestId('plan-status')).toHaveText('The site was read again after Create.');
  await expect(page.getByTestId('plan-summary')).toHaveText('Nothing to create.');
  await expect(lists(page).getByRole('button', { name: 'Create', exact: true })).toBeDisabled();
  // A clean Create marks the site as ready by itself (part D).
  await expect(page.getByTestId('ready-status')).toHaveText(READY_WORDS);
  await expect(page.getByTestId('lists-version')).toHaveText('The lists are the version this app needs.');
  expect(fake.lists.size).toBe(Object.keys(LISTS).length); // (12 until Prompt 21; read from the schema since Prompt 22)
  expect(fake.libraryPresent).toBe(true);
  expect(fake.requests.some((entry) => entry.method === 'DELETE')).toBe(false);
  expect(served.unexpected).toEqual([]);
});

test('the version-history choice is unticked by default and changes the plan, with no request, for the four busy lists only', async ({ page }) => {
  const fake = newFake({ without: EVERYTHING, schemaVersion: null });
  await openSetup(page, fake);
  await showPlan(page);
  const choice = page.getByRole('checkbox', { name: /^Turn off version history on PMSParticipants, PMSParticipantAnswers, PMSGuestQRCodes and PMSVisitLog \(if your organisation's policy allows\)$/ });
  await expect(choice).not.toBeChecked();
  await expect(page.locator('[data-testid="plan"] [data-list="tracks"]')).toContainText('Turn attachments off, content approval off.');
  const reads = fake.count();
  await choice.check();
  await expect(page.locator('[data-testid="plan"] [data-list="tracks"]')).toContainText('Turn attachments off, content approval off, version history off.');
  await expect(page.locator('[data-testid="plan"] [data-list="sessions"]')).toContainText('Turn attachments off, content approval off.');
  expect(fake.count(), 'worked out again from the same reads').toBe(reads);
  await create(page);
  await expect(page.getByTestId('create-progress')).toHaveText(new RegExp(`^Created ${EMPTY.lists.length} lists`), { timeout: 30_000 });
  expect(fake.listSettings('tracks')!.EnableVersioning).toBe(false);
  expect(fake.listSettings('sessions')!.EnableVersioning).toBe(true);
});

test('an account that may not create lists: Create stops at the first write and says what to do', async ({ page }) => {
  const fake = newFake({ without: EVERYTHING, schemaVersion: null });
  fake.forbid();
  await openSetup(page, fake);
  await showPlan(page);
  await create(page);
  await expect(page.getByTestId('create-progress')).toHaveText('Your account cannot create lists on this site. A site owner must press Create, or create the lists by hand from SHAREPOINT-LISTS.md.');
  await expect(page.getByTestId('create-made')).toHaveText('Nothing was made before it stopped.');
  await expect(page.getByTestId('create-technical')).toContainText('403 at: create the list PMSClients. Access denied.');
  expect(fake.writes()).toHaveLength(1);
  await expect(page.getByTestId('plan-summary')).toHaveText(PLAN_WORDS);
});

// ---- Ready (Phase 10c-3, part D) ------------------------------------------------------------------------------------------------------------

test('before the site is marked ready the participant and admin pages stop with PMS-LST-010; after Create, which marks it ready, they open', async ({ page }) => {
  const fake = newFake({ without: EVERYTHING, schemaVersion: null });
  await serveSharePoint(page, fake);
  await page.goto(pageUrl('index.html'));
  await expect(page.getByText('Details: PMS-LST-010')).toBeVisible();
  await page.goto(pageUrl('admin.html'));
  await page.getByRole('textbox', { name: 'PIN' }).fill('246813');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('Details: PMS-LST-010')).toBeVisible();

  await page.goto(pageUrl('setup.html'));
  await showPlan(page);
  await create(page);
  await expect(page.getByTestId('ready-status')).toContainText('The site is marked ready', { timeout: 30_000 });
  expect(fake.item('appsettings', 'default')).toMatchObject({ Title: 'default', AppId: 'default', SchemaVersion: VERSION });

  await page.goto(pageUrl('index.html'));
  await expect(page.getByRole('heading', { name: "Today's experience isn't live yet" })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This page cannot start' })).toHaveCount(0);
  await page.goto(pageUrl('admin.html'));
  await page.getByRole('textbox', { name: 'PIN' }).fill('246813');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('Incorrect PIN.'), 'the admin page reads its lists: there is simply no admin yet (part E adds one)').toBeVisible();
  await expect(page.getByRole('heading', { name: 'This page cannot start' })).toHaveCount(0);
});

test('Mark the site as ready writes nothing on a site with one wrong column, and says why', async ({ page }) => {
  const fake = newFake({ schemaVersion: null });
  fake.field('sections', 'SortOrder')!.TypeAsString = 'Text';
  await openSetup(page, fake);
  await lists(page).getByRole('button', { name: 'Mark the site as ready' }).click();
  await expect(page.getByTestId('ready-status')).toHaveText('Not marked ready: the check found 1 problem. Fix it (it is listed below, with what Setup will not touch), then press Mark the site as ready again.');
  await expect(page.getByRole('table', { name: 'What to fix' })).toContainText('SortOrder');
  expect(fake.writes()).toEqual([]);
  expect(fake.lists.get('appsettings')).toEqual([]);
  await expect(page.getByTestId('lists-version')).toContainText("This site's lists have not been set up for this app yet");
});

// ---- Admins (Phase 10c-3, part E) -----------------------------------------------------------------------------------------------------------

const admins = (page: Page) => page.getByRole('region', { name: 'Admins' });
async function addAdmin(page: Page, name: string, pin: string, again = pin) {
  await admins(page).getByLabel('Name').fill(name);
  await admins(page).getByLabel('PIN (6 to 12 digits)').fill(pin);
  await admins(page).getByLabel('The same PIN again').fill(again);
  await admins(page).getByRole('button', { name: 'Add an admin' }).click();
}

test('Add an admin: the name and the hash are written, never the PIN; the admin page unlocks with that PIN and not with another', async ({ page }) => {
  const fake = newFake();
  const sent: string[] = [];
  page.on('request', (request) => { sent.push(`${request.url()} ${request.postData() ?? ''}`); });
  await openSetup(page, fake);
  await expect(admins(page).getByTestId('admin-names')).toHaveText('There is no admin on this site yet.');
  await addAdmin(page, 'Asha Rao', '482916', '482917');
  await expect(admins(page).getByTestId('admin-status')).toHaveText('Not added: The two PINs are not the same: type it again in both.');
  await expect(admins(page).getByLabel('PIN (6 to 12 digits)')).toHaveValue('');
  expect(fake.writes()).toEqual([]);
  await addAdmin(page, 'Asha Rao', '482916');
  await expect(admins(page).getByTestId('admin-status')).toHaveText('Added Asha Rao. They can unlock the admin page with their PIN.');
  await expect(admins(page).getByTestId('admin-names')).toHaveText('Admins on this site: Asha Rao.');
  const [row] = fake.lists.get('adminusers')!;
  expect(row).toMatchObject({ Name: 'Asha Rao', Title: 'Asha Rao', PinHash: sha256Hex('482916') });
  expect(sent.some((line) => line.includes('482916')), 'the PIN is in no request the page sent').toBe(false);
  await expect(page.getByText('482916')).toHaveCount(0);

  await page.goto(pageUrl('admin.html'));
  await page.getByRole('textbox', { name: 'PIN' }).fill('111111');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('Incorrect PIN.')).toBeVisible();
  await page.getByRole('textbox', { name: 'PIN' }).fill('482916');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('tab', { name: 'Today' })).toBeVisible();
});

test('the seed-file import leaves the file\'s admins out, and says so', async ({ page }) => {
  const fake = newFake();
  await openSetup(page, fake);
  await page.getByRole('button', { name: 'Check Lists' }).click();
  await expect(page.getByTestId('lists-status')).toContainText('All list schemas ready');
  const seed = { version: 1, data: { clients: [{ id: 'seed-first', name: 'Synthetic First' }], sections: [], questions: [], options: [], sessions: [], adminusers: [{ id: 'admin-1', name: 'Demo Admin', pin: sha256Hex('1234') }] } };
  await page.getByLabel('Backup file, or all the parts of one backup').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(seed)) });
  await page.getByRole('button', { name: 'Import Missing Records' }).click();
  await answerSetup(page, true);
  await expect(page.getByTestId('import-status')).toHaveText("Complete: 1 imported, 0 already present. The file's admin was left out: admins are added with Add an admin.");
  expect(fake.lists.get('adminusers')).toEqual([]);
});

// ---- The steps of a new site (Phase 10c-3, part G) ---------------------------------------------------------------------------------------------

test('the Setup page reads as the steps of a new site: settings, lists, admins, then the optional ones, and moving content last', async ({ page }) => {
  await openSetup(page, newFake());
  // (Prompt 50: the rail replaced the numbers, as the owner's brief asked; on a ready site the Overview comes first. The order of the steps is as it was;
  // Phase B's Manage group follows them, with Phase C's Clients and Cleanup and Phase D's Backup and PIN list. Prompt 54: Starter templates, after Sample clients.
  // Prompt 65: Access management, first in Manage, as the owner's brief placed it.)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Overview', 'This copy of the app', 'Lists', 'Admins', 'Sample clients (optional)', 'Starter templates (optional)', 'SharePoint self-test (optional)', 'Where the lists are', 'Restore a backup',
    'Access management', 'Sessions', 'Sessions\' own activities', 'Clients', 'Cleanup', 'Backup', 'Capacity', 'PIN list', 'Activity',
  ]);
  await expect(lists(page).getByRole('heading', { level: 3 })).toHaveText(['Show the plan', 'Create', 'Check Lists', 'Mark the site as ready']);
});

test('a new site from nothing: plan, Create (which marks it ready), an admin, the sample clients, the admin page with that PIN, Go live, and a participant checks in', async ({ page }) => {
  test.setTimeout(120_000);
  const fake = newFake({ without: EVERYTHING, schemaVersion: null });
  const served = await openSetup(page, fake);
  await expect(page.getByTestId('lists-version')).toContainText("This site's lists have not been set up for this app yet");

  await showPlan(page);
  await expect(page.getByTestId('plan-summary')).toHaveText(PLAN_WORDS);
  await create(page);
  await expect(page.getByTestId('create-progress')).toHaveText(CREATED, { timeout: 60_000 });
  await expect(page.getByTestId('ready-status')).toHaveText(READY_WORDS);
  await expect(page.getByTestId('lists-version')).toHaveText('The lists are the version this app needs.');
  await expect(page.getByTestId('plan-summary')).toHaveText('Nothing to create.');

  await expect(admins(page).getByTestId('admin-names')).toHaveText('There is no admin on this site yet.');
  await addAdmin(page, 'Asha Rao', '482916');
  await expect(admins(page).getByTestId('admin-names')).toHaveText('Admins on this site: Asha Rao.');

  const samples = page.getByRole('region', { name: 'Sample clients' });
  await samples.getByRole('button', { name: 'Seed sample clients' }).click();
  await answerSetup(page, true);
  await expect(samples.getByRole('status')).toContainText('Complete: 76 created, 0 completed, 0 already present.', { timeout: 30_000 });

  // (Prompt 47: Today goes live on a session that exists; the producer plans Kroger's under Clients, here through the data layer.)
  await onSite(fake, (ds) => ds.planSession(plannedSession('c-kroger', 'kroger', localDate())));
  await page.goto(pageUrl('admin.html'));
  await page.getByRole('textbox', { name: 'PIN' }).fill('482916');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('tab', { name: 'Today' })).toBeVisible();
  await pickTodayClient(page, 'Kroger');
  const goLive = page.getByRole('button', { name: /^(Go live|Going live\.\.\.|Checking\.\.\.)$/ });
  await expect(goLive).toBeEnabled({ timeout: 15_000 });
  await goLive.click();
  await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible({ timeout: 15_000 });

  await page.goto(pageUrl('index.html'));
  await page.getByRole('button', { name: 'Click here to begin' }).click();
  await expect(page.locator('button.activity').first()).toBeVisible();
  await expect.poll(() => fake.lists.get('tracks')!.length, { message: 'the participant\'s visit is on the site' }).toBe(1);
  expect(fake.item('appsettings', 'default')).toMatchObject({ SchemaVersion: VERSION });
  // (Prompt 72: live is the session's own row; the settings item's ActiveClientId is not written.)
  expect(fake.lists.get('sessions')!.filter((row) => row.IsLive === true).map((row) => row.ClientId)).toEqual(['c-kroger']);
  expect(fake.item('appsettings', 'default').ActiveClientId ?? null).toBeNull();
  expect(fake.strays, 'nothing reached a list that is not this copy\'s').toEqual([]);
  expect(fake.requests.some((entry) => entry.method === 'DELETE')).toBe(false);
  expect(served.unexpected).toEqual([]);
});
