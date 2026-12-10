import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake, type SettingsFile } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';

// Prompt 48: the first Clients read answering no clients, in the BUILT admin page against the mocked SharePoint REST. The screen asks once more before it
// says "No clients yet", for a role that reaches every client; it logs one warning with no name or id in it. Nothing reaches a real tenant.

const mail = 'pulmathur@deloitte.com';
const me = { Id: 7, Title: 'Mathur, Pulkit', Email: mail, LoginName: `i:0#.f|membership|${mail}`, IsSiteAdmin: false };
type Entry = { path: string; parts?: Entry[]; list?: string };

/** A site with the sample clients and the signed-in person holding `role`. The clients are missing from the first `empty` reads of the Clients screen. */
async function site(empty: number, role: Record<string, string> = { Role: 'Admin', ScopeType: 'global' }) {
  const fake = newFake({ user: me });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  fake.add('users', { Title: mail, AppId: mail, FullName: me.Title, Email: mail, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: `pulmathur|${role.Role}`, AppId: `${mail}|${role.Role}`, UserKey: mail, ClientId: '', SessionId: '', Extras: '', ...role });
  fake.reset();
  const seen = { reads: 0 };
  const titles = ['clients', 'sections', 'appsettings'].map((key) => `'${fake.titleOf(key)}')`);
  const handle = fake.handle;
  const rows = (fake as unknown as { lists: Map<string, unknown[]> }).lists.get('clients')!;
  let turn: Promise<unknown> = Promise.resolve();
  // (One request at a time, so that taking the rows away for one batch touches no other.)
  fake.handle = (request) => {
    const run = turn.then(async () => {
      const body = decodeURIComponent(String(request.body ?? ''));
      const ofClients = request.url.endsWith('/_api/$batch') && titles.every((title) => body.includes(title));
      if (!ofClients || (seen.reads += 1) > empty) return handle(request);
      const taken = rows.splice(0);
      try { return await handle(request); } finally { rows.push(...taken); }
    });
    turn = run.catch(() => {});
    return run;
  };
  return { fake, seen };
}

async function open(page: Page, fake: Fake, settings?: SettingsFile) {
  const warnings: string[] = [];
  page.on('console', (message) => { if (message.text().startsWith('PMS clients read')) warnings.push(message.text()); });
  await serveSharePoint(page, fake, settings === undefined ? {} : { settings });
  await page.goto(pageUrl('admin.html'));
  return warnings;
}
const nothing = (page: Page) => page.getByRole('heading', { name: 'No clients yet' });
const card = (page: Page, name: string) => page.getByRole('button', { name: `Open workspace: ${name}`, exact: true }); // (Prompt 52: a client's row)

test('a first read of no clients, then two: the screen ends on the list, with one warning', async ({ page }) => {
  const { fake, seen } = await site(1);
  const warnings = await open(page, fake);
  await expect(card(page, 'Kroger')).toBeVisible();
  await expect(card(page, 'Domino\'s')).toBeVisible();
  await expect(nothing(page)).toHaveCount(0);
  expect(seen.reads).toBe(2);
  expect(warnings).toEqual(['PMS clients read: 0 clients {reach: global, batched: true, retry: 1}']);
});

test('a site with no clients still says so, after one retry and no more', async ({ page }) => {
  const { fake, seen } = await site(Infinity);
  const warnings = await open(page, fake);
  await expect(nothing(page)).toBeVisible();
  await page.waitForTimeout(1500);
  expect(seen.reads).toBe(2);
  expect(warnings).toHaveLength(1);
});

test('an empty read is not kept for the next visit', async ({ page }) => {
  const { fake } = await site(2);
  await open(page, fake);
  await expect(nothing(page)).toBeVisible();
  await page.getByRole('tab', { name: 'People' }).click();
  // (Every "No clients yet" drawn from here on is noted, however briefly it shows.)
  await page.evaluate(() => new MutationObserver(() => { if (document.body.textContent?.includes('No clients yet')) document.body.dataset.sawEmpty = '1'; })
    .observe(document.body, { childList: true, subtree: true, characterData: true }));
  await page.getByRole('tab', { name: 'Clients' }).click();
  await expect(card(page, 'Kroger')).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.sawEmpty ?? '')).toBe('');
});

test('a role that reaches no client is not retried and is told at once', async ({ page }) => {
  const { fake } = await site(0, { Role: 'Producer', ScopeType: 'session', SessionId: 's-none' });
  const warnings = await open(page, fake);
  await page.getByRole('tab', { name: 'Clients' }).click();
  await expect(nothing(page)).toBeVisible();
  await page.waitForTimeout(1500);
  const asked = (fake as unknown as { requests: Entry[] }).requests.flatMap((entry) => entry.parts ?? [entry]).filter((entry) => entry.list === 'clients' && /\/items$/.test(entry.path));
  expect(asked).toEqual([]);
  expect(warnings).toEqual([]);
});
