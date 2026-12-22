import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { axeCheck, describeFindings } from './a11y-support.js';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { siteApi } from '../../migration/src/lib/setup/provision.js';
import { applyPermissions, permissionPlan, readPermissionState } from '../../migration/src/lib/setup/list-permissions.js';

// Prompt 74: Setup's card "Who can open the participant page", in the BUILT page against the mocked SharePoint REST (an approximation: the calls
// marked ASSUMED in lib/setup/participant-access.js have been answered by no real site; QA-TESTING.md, Prompt 74). Nothing is read until the
// button is pressed; the card says DTTL Users is not in PMS participants; the site owner names an iPad account, checks what it can do, and adds
// DTTL Users with the typed phrase: one group write, to PMS participants only. axe finds nothing on the card. Nothing reaches a real tenant.

const OWNER = { Id: 42, Title: 'Casey Example', Email: 'casey@deloitte.com', LoginName: 'i:0#.w|dttl\\casey', IsSiteAdmin: true };
const IPAD = { name: 'PMS iPad', email: 'pmsipad@deloitte.com' };
const FOLDER = '/sites/CreativeExpCOE/Shared Documents/staging-test'; // (where sharepoint.ts serves the pages from)

/** Pictures for the owner (not compared): test-results/participant-access/. */
const shots = fileURLToPath(new URL('../../test-results/participant-access/', import.meta.url));
test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

/** A site whose groups Setup has made (Apply), with DTTL Users known to the directory and in no group. */
async function appliedSite() {
  const fake = newFake({ user: OWNER, sitePermissions: { domainGroups: ['DTTL Users'] }, directory: [IPAD] });
  await onSite(fake, async (ds) => {
    const api = siteApi(ds);
    const titles = ds.sharePointListTitles();
    const done = await applyPermissions(api, permissionPlan(await readPermissionState(api.read, titles, FOLDER), titles), { titles, folder: FOLDER });
    expect(done.ok, done.words).toBe(true);
  });
  fake.reset();
  return fake;
}

async function openSetup(page: Page, fake: Fake) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}
const card = (page: Page) => page.getByRole('region', { name: 'Who can open the participant page', exact: true });
const groupWrites = (fake: Fake) => fake.writes().filter((entry) => /sitegroups|ensureuser/.test(entry.path)).map((entry) => `${entry.method} ${decodeURIComponent(entry.path.replace(/^.*\/_api/, ''))}`);

test('the card reads on the button only, says DTTL Users is not in the group, names an iPad account, checks it, and adds DTTL Users to PMS participants alone', async ({ page }) => {
  const fake = await appliedSite();
  await openSetup(page, fake);
  const region = card(page);
  await region.scrollIntoViewIfNeeded();
  const asked = () => fake.requests.filter((entry) => /AssociatedVisitorGroup|AssociatedMemberGroup/.test(String((entry as { path?: string }).path ?? ''))).length;
  expect(asked(), 'nothing of the card is read before the button').toBe(0);

  await region.getByRole('button', { name: 'Read who can open it' }).click();
  await expect(region.getByTestId('participant-access-staff')).toContainText('No');
  await expect(region.getByTestId('participant-access-status')).toContainText('Read with 58 requests. Nothing on the site was changed.');
  await expect(region.getByTestId('participant-access-lists')).toContainText('Contribute');
  await expect(region.getByTestId('participant-access-lists').getByText('Stop')).toHaveCount(0); // (after Apply every level is what the page needs)
  await expect(region.getByTestId('participant-access-box')).toContainText('What everyone in this group can do');
  expect(fake.writes().length, 'reading writes nothing').toBe(0);

  // The iPad account: found by the picker, named, then checked.
  const input = region.getByTestId('principal-picker-input');
  await input.fill('PMS iPad');
  await region.getByRole('option', { name: /PMS iPad/ }).click();
  await expect(region.getByTestId('participant-access-chosen')).toContainText('PMS iPad');
  await region.getByRole('button', { name: 'Add an iPad account' }).click();
  await expect(region.getByTestId('participant-access-ipads')).toContainText('pmsipad@deloitte.com'); // (the item keeps the account's key; it is in no group yet, so the card says Stop)
  await expect(region.getByTestId('participant-access-ipads')).toContainText('It is not in "PMS participants"');
  expect(groupWrites(fake), 'naming an iPad account changes no group').toEqual([]);
  await region.getByTestId('participant-access-ipads').getByRole('button', { name: 'Check what this account can do' }).click();
  await expect(region.getByTestId('participant-access-check')).toBeVisible();

  // DTTL Users: the button works only with the typed phrase.
  await region.getByRole('button', { name: 'Choose DTTL Users' }).click();
  const add = region.getByTestId('participant-access-add');
  await expect(add).toBeDisabled();
  await region.getByTestId('participant-access-phrase').fill('PMS participants');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(region.getByTestId('participant-access-undo')).toContainText('removebyid');
  await expect(region.getByTestId('participant-access-staff')).toContainText('Yes');
  const writes = groupWrites(fake);
  expect(writes.filter((line) => /sitegroups/.test(line)).length, writes.join('\n')).toBe(1);
  const participants = fake.permissions!.group('PMS participants') as { Id: number };
  expect(writes.find((line) => /sitegroups/.test(line))).toContain(`getbyid(${participants.Id})/users`);

  const { findings } = await axeCheck(page, 'Setup, who can open the participant page');
  expect(findings, describeFindings(findings)).toEqual([]);
  await region.screenshot({ path: `${shots}card.png` });
});
