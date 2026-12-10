import { test, expect, type Page } from '@playwright/test';
import { axeCheck, describeFindings } from './a11y-support.js';
import { isRead, newFake, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 52, Phase 3: Setup's Manage → Sessions' own activities, which brings the sessions of a site from before version 10 to "each session owns
// its activities" (the owner's decision 3). Check only reads and lists, session by session, what the run would do; Run stays off until a backup
// was downloaded in this visit; the run gives the upcoming session its copy and makes the ended session's rows its own, with the client's template
// kept; the Overview's health check "Sessions without their own activities" follows; a second check finds nothing to do. No sideways scroll; axe
// finds nothing.

const OWNER = { Id: 42, Title: 'Casey Example', IsSiteAdmin: true };
type Row = Record<string, unknown>;
const rowsOf = (fake: Fake, key: string) => (fake.lists.get(key) ?? []) as Row[];

/** Kroger live (version 10's own copies), and Domino's as version 9 left it: an ended session and an upcoming one that name its template's rows. */
async function olderSite() {
  const fake = newFake({ user: OWNER });
  fake.add('adminusers', { AppId: 'admin-asha', Title: 'Asha Rao', Name: 'Asha Rao', PinHash: 'a'.repeat(64) });
  await seedAndGoLive(fake, 'c-kroger', '2026-10-11');
  const template = rowsOf(fake, 'sections').filter((row) => row.ClientId === 'c-dominos' && !row.SessionId).map((row) => String(row.AppId));
  const session = (id: string, date: string, status: string, title: string, sectionIds: string[]) => fake.add('sessions', {
    AppId: id, Title: title, ClientId: 'c-dominos', SessionDate: `${date}T00:00:00Z`, Status: status, SectionIds: JSON.stringify(sectionIds), ParticipationMode: 'staff', ActivityFlow: 'sequential',
  });
  session('dominos-2026-09-01', '2026-09-01', 'completed', 'Autumn visit', template.slice(0, 1));
  session('dominos-2027-01-15', '2027-01-15', 'not-started', 'Winter visit', template);
  return { fake, template };
}

async function openSetup(page: Page, fake: Fake) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}
const card = (page: Page) => page.getByRole('region', { name: 'Sessions\' own activities', exact: true });

test('Check reads only and lists each session; Run waits for a backup; the run copies and marks; the health check follows; a second check finds nothing to do', async ({ page }) => {
  const { fake, template } = await olderSite();
  await openSetup(page, fake);
  await expect(page.getByTestId('overview-own-activities')).toHaveText('Not read yet: press Check under Sessions\' own activities.');
  fake.reset();
  await card(page).getByRole('button', { name: 'Check' }).click();
  await expect(card(page).getByTestId('own-status')).toContainText('1 session would get its own copy');
  await expect(card(page).getByTestId('own-status')).toContainText('Nothing was changed.');
  expect(fake.requests.filter((entry) => !isRead(entry) && !entry.path.endsWith('/$batch')), 'the check writes nothing').toEqual([]);
  const rows = card(page).getByTestId('own-rows').getByRole('listitem');
  await expect(rows.filter({ hasText: 'Winter visit' })).toContainText(`gets its own copy of ${template.length} activities`);
  await expect(rows.filter({ hasText: 'Autumn visit' })).toContainText('Ended: keeps the 1 activity it names. 1 becomes its own');
  await expect(page.getByTestId('overview-own-activities')).toContainText('1 session: Domino\'s, Winter visit.');
  await expect(page.getByTestId('next-steps')).toContainText('1 session has no activities of its own');

  await expect(card(page).getByRole('button', { name: 'Run' })).toBeDisabled();
  await expect(card(page).getByTestId('own-gate')).toContainText('Download a backup first. This run needs one, taken in this visit.');
  const waiting = page.waitForEvent('download');
  await page.getByRole('region', { name: 'Backup', exact: true }).getByRole('button', { name: 'Download a backup' }).click();
  await waiting;
  await expect(card(page).getByRole('button', { name: 'Run' })).toBeEnabled();
  await card(page).getByRole('button', { name: 'Run' }).click();
  await expect(card(page).getByTestId('own-status')).toHaveText('1 session got its own activities; 1 activity became an ended session\'s own.');

  const winter = rowsOf(fake, 'sessions').find((row) => row.AppId === 'dominos-2027-01-15')!;
  expect(JSON.parse(String(winter.SectionIds))).toEqual(template.map((id) => `${id}~dominos-2027-01-15`));
  expect(rowsOf(fake, 'sections').find((row) => row.AppId === template[0])!.SessionId).toBe('dominos-2026-09-01');
  expect(rowsOf(fake, 'sections').filter((row) => row.ClientId === 'c-dominos' && !row.SessionId).length, 'the template still has every activity').toBe(template.length);
  await expect(page.getByTestId('overview-own-activities')).toHaveText('None: every session that has not ended has its own activities.');

  fake.reset();
  await card(page).getByRole('button', { name: 'Check' }).click();
  await expect(card(page).getByTestId('own-status')).toHaveText('Nothing to do: every session that needs its own activities has them.');
  await expect(card(page).getByRole('button', { name: 'Run' })).toBeDisabled();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll').toBe(true);
  expect(describeFindings((await axeCheck(page, 'setup own activities')).findings)).toBe('');
});
