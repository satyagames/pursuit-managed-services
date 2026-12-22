import { test, expect, type Page } from '@playwright/test';
import { axeCheck, describeFindings } from './a11y-support.js';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { siteApi } from '../../migration/src/lib/setup/provision.js';
import { applyPermissions, permissionPlan, readPermissionState } from '../../migration/src/lib/setup/list-permissions.js';

// Prompt 77: Setup's card "Site groups: add the people who are waiting", in the BUILT page against the mocked SharePoint REST (an approximation:
// QA-TESTING.md items 671 to 675 are the real site's). People with roles came back and are in no group. Nothing is read until the button is pressed,
// and the plan writes nothing; Add works only with SYNC GROUPS typed, adds to the managed groups alone and takes nobody out; read again, nobody
// waits. axe finds nothing on the card. Nothing reaches a real tenant.

const OWNER = { Id: 42, Title: 'Casey Example', Email: 'casey@deloitte.com', LoginName: 'i:0#.w|dttl\\casey', IsSiteAdmin: true };
const FOLDER = '/sites/CreativeExpCOE/Shared Documents/staging-test'; // (where sharepoint.ts serves the pages from)
const PEOPLE = [
  { email: 'asha@deloitte.com', name: 'Asha Rao', role: 'Admin' },
  { email: 'ben@deloitte.com', name: 'Ben Carter', role: 'Producer' },
  { email: 'gone@deloitte.com', name: 'Gone Person', role: 'Producer' }, // (has left: the directory does not know them)
];

/** A site after Apply and a restore: three people with a role, none of them in a group; one member of PMS staff who is not in People. */
async function restoredSite() {
  const fake = newFake({ user: OWNER, sitePermissions: {}, directory: PEOPLE.filter((each) => each.email !== 'gone@deloitte.com').map(({ name, email }) => ({ name, email })) });
  await onSite(fake, async (ds) => {
    const api = siteApi(ds);
    const titles = ds.sharePointListTitles();
    const done = await applyPermissions(api, permissionPlan(await readPermissionState(api.read, titles, FOLDER), titles), { titles, folder: FOLDER });
    expect(done.ok, done.words).toBe(true);
    for (const { email, name, role } of PEOPLE) {
      await ds.addAccessRecord('users', { id: email, email, fullName: name, loginName: '', status: 'Active', source: 'Directory' });
      await ds.addAccessRecord('roleassignments', { id: `${email}|${role}|global`, userKey: email, role, scopeType: 'global' });
    }
  });
  fake.permissions!.addMembers('PMS staff', ['stranger@deloitte.com']);
  fake.reset();
  return fake;
}

async function openSetup(page: Page, fake: Fake) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}
const groupWrites = (fake: Fake) => fake.writes().filter((entry) => /sitegroups|ensureuser/.test(entry.path)).map((entry) => `${entry.method} ${decodeURIComponent(entry.path.replace(/^.*\/_api/, ''))}`);
const members = (fake: Fake, title: string) => (fake.permissions!.group(title) as { users: { Email: string }[] }).users.map((each) => each.Email).sort();

test('the card reads who waits on the button only, adds them with SYNC GROUPS typed, and takes nobody out', async ({ page }) => {
  const fake = await restoredSite();
  await openSetup(page, fake);
  const region = page.getByRole('region', { name: 'Site groups: add the people who are waiting', exact: true });
  await region.scrollIntoViewIfNeeded();
  expect(fake.requests.filter((entry) => /sitegroups\/getbyid\(\d+\)\/users/i.test(entry.path)).length, 'no group is read before the button').toBe(0);

  await region.getByRole('button', { name: 'Read who is waiting' }).click();
  await expect(region.getByTestId('groups-sync-status')).toContainText('3 people wait for site access. Nothing on the site was changed.');
  const people = region.getByTestId('groups-sync-people');
  await expect(people.getByRole('row', { name: /Asha Rao/ })).toContainText('Will be added');
  await expect(people.getByRole('row', { name: /Gone Person/ })).toContainText('Not found in the directory yet');
  await expect(region.getByTestId('groups-sync-strangers')).toContainText('in PMS staff');
  expect(groupWrites(fake), 'the plan writes nothing').toEqual([]);

  const add = region.getByTestId('groups-sync-add');
  await expect(add).toBeDisabled();
  await region.getByTestId('groups-sync-phrase').fill('sync groups');
  await expect(add, 'the words exactly').toBeDisabled();
  await region.getByTestId('groups-sync-phrase').fill('SYNC GROUPS');
  await add.click();

  const result = region.getByTestId('groups-sync-result');
  await expect(result.getByRole('row', { name: /Asha Rao/ })).toContainText('Added');
  await expect(result.getByRole('row', { name: /Ben Carter/ })).toContainText('Added');
  await expect(result.getByRole('row', { name: /Gone Person/ })).toContainText('Could not find in the directory');
  await expect(region.getByTestId('groups-sync-undo')).toContainText('asha@deloitte.com');
  expect(members(fake, 'PMS staff')).toEqual(['asha@deloitte.com', 'ben@deloitte.com', 'stranger@deloitte.com']);
  expect(members(fake, 'PMS access managers')).toEqual(['asha@deloitte.com']);
  expect(members(fake, 'PMS participants')).toEqual([]);
  expect(fake.requests.filter((entry) => /removebyid|removeByLoginName/i.test(entry.path)).length, 'no one is removed').toBe(0);

  // Read again: only the person the directory does not know still waits, and a second run would add no one twice.
  await region.getByRole('button', { name: 'Read again' }).click();
  await expect(region.getByTestId('groups-sync-status')).toContainText('1 person waits for site access.');
  await expect(people.getByRole('row', { name: /Asha Rao/ })).toContainText('Already there');

  const { findings } = await axeCheck(page, 'Setup, Site groups');
  expect(findings, describeFindings(findings)).toEqual([]);
});
