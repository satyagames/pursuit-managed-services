import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';

// Prompt 56, Phase 4: People as the Dec 11 design draws it (pages 63 to 83). The BUILT admin page, a Super admin on the mocked SharePoint, six
// people. What the screens do is users.spec.ts's and people-wide.spec.ts's; this file holds the drawn frame: the head, the filter card over both
// columns, the chips, the list's heads and rows, the numbered pager, the 36 px controls.

const mail = (name: string) => `${name}@deloitte.com`;
const ME = { Id: 7, Title: 'Satyadev, Vedala Venkata', Email: mail('vsatyadev'), LoginName: `i:0#.f|membership|${mail('vsatyadev')}`, IsSiteAdmin: false };
const PEOPLE = [
  ['vsatyadev', 'Satyadev, Vedala Venkata', 'Super admin', 'global', ''], ['pulmathur', 'Mathur, Pulkit', 'Admin', 'global', ''],
  ['raedla', 'Aedla, Rajeshwar', 'Producer', 'client', 'c-kroger'], ['mohammadahussain', 'Hussain, Mohammad Afrid', 'Designer', 'client', 'c-kroger'],
  ['ablepe', 'Lepe, Annabell', 'Leadership', 'client', 'c-dominos'], ['bmilder', 'Milder, Brian', 'Producer', 'client', 'c-dominos'],
] as const;

async function openPeople(page: Page) {
  const fake = newFake({ user: ME, directory: [{ name: 'Kim, Jordan', email: mail('jordankim'), jobTitle: 'Consultant' }] });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  for (const [name, title, role, scope, clientId] of PEOPLE) {
    fake.add('users', { Title: mail(name), AppId: mail(name), FullName: title, Email: mail(name), Status: 'Active', Source: 'Typed' });
    fake.add('roleassignments', { Title: `${name}|${role}`, AppId: `${mail(name)}|${role}|${scope}|${clientId}`, UserKey: mail(name), Role: role, ScopeType: scope, ClientId: clientId, SessionId: '', Extras: '' });
  }
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}#users`);
  await expect(page.getByTestId('user-row')).toHaveCount(5);
  if (await page.getByTestId('welcome-strip').count()) await page.getByTestId('welcome-strip').getByRole('button', { name: 'Got it' }).click();
  return fake;
}

/** The colour a token of the admin page computes to. */
const tokenColour = (page: Page, token: string) => page.evaluate((name) => {
  const probe = document.createElement('span');
  probe.style.backgroundColor = `var(${name})`;
  document.querySelector('.people')!.append(probe);
  const colour = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return colour;
}, token);

test('the list: the head, the filter card, the chips, the heads of the list, the numbered pager and 36 px buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  const people = page.locator('.people');
  await expect(people.locator('.page-eyebrow')).toHaveText('Access management');
  await expect(people.locator('.page-desc')).toHaveText('Manage who can use PMS Admin and what they can do.');
  const filters = page.getByTestId('people-filters');
  await expect(filters.getByLabel('Search', { exact: true })).toHaveAttribute('placeholder', 'Name or email');
  await expect(filters.getByLabel('Session', { exact: true })).toContainText('Select a client first');
  const all = filters.getByRole('button', { name: 'All', exact: true });
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  expect(await all.evaluate((chip) => getComputedStyle(chip).backgroundColor), 'the chosen chip is the wash, not ink').toBe(await tokenColour(page, '--adm-primary-wash'));
  await expect(page.getByTestId('people-heads')).toHaveText(/Person\s*Roles and scope\s*Action/);
  await expect(page.getByTestId('users-count')).toContainText('Showing 1 to 5 of 6 people');
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeDisabled(); // (nothing to clear yet)
  for (const name of ['Check site access', 'History of changes', 'Add user', 'Give access']) {
    expect((await page.getByRole('button', { name, exact: true }).boundingBox())!.height, `${name} is the design's 36 px`).toBe(36);
  }
  expect((await page.getByRole('button', { name: 'Open Mathur, Pulkit' }).boundingBox())!.height).toBe(36);
  // The numbered pager: a button a page, the one the person is on marked, and the line.
  const pager = page.getByRole('navigation', { name: 'Pages of people' });
  await expect(pager.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(pager).toContainText('Page 1 of 2');
  await pager.getByRole('button', { name: 'Page 2', exact: true }).click();
  await expect(page.getByTestId('user-row')).toHaveCount(1);
  await expect(pager.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'People' })).toBeFocused();
  await pager.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('user-row')).toHaveCount(5);
});

test('with a person open the filter card stays over both columns, the chosen row says Opened and the heads go', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  await page.getByRole('button', { name: 'Open Mathur, Pulkit' }).click();
  const filters = (await page.getByTestId('people-filters').boundingBox())!;
  const list = (await page.locator('.people__list').boundingBox())!;
  const detail = (await page.locator('.people__detail').boundingBox())!;
  expect(filters.y + filters.height, 'the filters are above the list').toBeLessThanOrEqual(list.y);
  expect(filters.width, 'and as wide as both columns').toBeGreaterThanOrEqual(detail.x + detail.width - list.x - 1);
  const chosen = page.locator('[data-testid="user-row"][aria-current="true"]');
  await expect(chosen.getByRole('button')).toHaveText('Opened');
  expect(await chosen.evaluate((row) => getComputedStyle(row).backgroundColor)).toBe(await tokenColour(page, '--adm-primary-wash'));
  await expect(page.getByTestId('people-heads')).toBeHidden();
  // Each row is the drawn card: the name and its pill, the email, the roles, one under the other.
  const tops = await page.getByTestId('user-row').first().locator('.person__name, .person__email, .person__roles').evaluateAll((parts) => parts.map((part) => Math.round(part.getBoundingClientRect().top)));
  expect(tops.length).toBe(3);
  expect(tops[0]).toBeLessThan(tops[1]);
  expect(tops[1]).toBeLessThan(tops[2]);
});

test('nobody matches: the design\'s empty card, and Clear filters brings everyone back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  await page.getByLabel('Search', { exact: true }).fill('zzzz');
  await expect(page.getByTestId('people-none')).toContainText('No people match');
  await page.getByTestId('people-none').getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByTestId('user-row')).toHaveCount(5);
});

test('a person: the drawn cards, the three switches, Remove and Turn off with the design\'s words', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  await page.getByRole('button', { name: 'Open Aedla, Rajeshwar' }).click();
  const person = page.locator('.people__detail');
  await expect(person.getByRole('heading', { name: 'Aedla, Rajeshwar' })).toBeFocused();
  await expect(person.getByRole('button', { name: 'Back', exact: true })).toBeVisible();
  await expect(person.getByTestId('person-email')).toHaveText('raedla@deloitte.com');
  expect(await person.locator('.adm-card').count(), 'the head, the email box, the roles, the access').toBeGreaterThanOrEqual(4);
  // SharePoint site access, in the head's card.
  const site = person.getByTestId('site-handoff');
  await expect(site.getByRole('heading', { name: 'SharePoint site access' })).toBeVisible();
  await expect(site).toContainText('Not checked yet.');
  await expect(site.getByRole('button', { name: 'Check site access' })).toBeVisible();
  await expect(person.getByTestId('email-box')).toContainText('Optional. Preview the message after saving a change.');
  // Roles for all clients: the design's lines, and the third switch, which waits for Admin.
  await expect(person).toContainText('All-client admin roles apply across every client and session.');
  await expect(person).toContainText('Everything, including access, settings and deleting results.');
  await expect(person).toContainText('Manage clients, sessions and their teams.');
  const extra = person.getByRole('switch', { name: /^Admin can add people/ });
  await expect(extra).toBeDisabled();
  await expect(person).toContainText('Available when the Admin role is on.');
  // Remove: a button with its word, and the drawn confirmation.
  const remove = person.getByRole('button', { name: /^Remove Producer/ });
  await expect(remove).toHaveText(/Remove/);
  await remove.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Remove Producer access?');
  await expect(dialog).toContainText('will no longer be a Producer for Kroger');
  await expect(dialog.getByTestId('confirm-what')).toHaveText(/Producer\s*·\s*Kroger/);
  await expect(dialog).toContainText('Their other roles won\'t change. You can give this role again later.');
  await expect(dialog.getByRole('button', { name: 'Remove access', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await person.getByRole('button', { name: 'Turn access off' }).click();
  await expect(dialog.getByRole('heading')).toHaveText('Turn off access for Aedla, Rajeshwar?');
  await expect(dialog).toContainText('Aedla, Rajeshwar will not be able to use the admin page.');
  await expect(dialog).toContainText('Their roles are kept. Turning access back on restores them. Nothing is deleted.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(person.getByTestId('person-history')).toContainText('History of changes');
});

test('an Admin\'s third switch, Admin can add people, turns the extra on; your own roles are read-only', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  await page.getByRole('button', { name: 'Open Mathur, Pulkit' }).click();
  const person = page.locator('.people__detail');
  const extra = person.getByRole('switch', { name: /^Admin can add people/ });
  await expect(extra).toHaveAttribute('aria-checked', 'false');
  await extra.click();
  await expect(extra).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('navigation', { name: 'Pages of people' }).getByRole('button', { name: 'Page 2', exact: true }).click();
  await page.getByRole('button', { name: 'Open Satyadev, Vedala Venkata' }).click();
  await expect(person.getByTestId('own-note')).toHaveText('This is you: you cannot change your own roles or turn off your own access.');
  await expect(person.getByRole('switch', { name: /^Super admin/ })).toHaveAccessibleDescription('Your own roles are read-only.');
});

test('Add user: the design\'s dialog, the chosen person marked Selected, the note that adding gives no access', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  await page.getByRole('button', { name: 'Add user', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Add user');
  await expect(dialog).toContainText('Search the firm directory or enter a full email address.');
  await expect(dialog.getByRole('combobox', { name: 'Name or email' })).toBeFocused();
  await dialog.getByRole('combobox', { name: 'Name or email' }).pressSequentially('jordan');
  await expect(dialog.getByRole('listbox', { name: 'People found' }).getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(dialog.getByTestId('user-chosen')).toContainText('Kim, Jordan');
  await expect(dialog.getByTestId('user-chosen')).toContainText('Selected');
  await expect(dialog).toContainText('Adding someone does not give them access. Give them a role separately when they need one.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
});

test('Give access: the role and where it applies are segments; All clients waits for Leadership; the dates are Start date and End date', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPeople(page);
  await page.getByRole('button', { name: 'Open Aedla, Rajeshwar' }).click();
  await page.locator('.people__detail').getByRole('button', { name: 'Give access' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Give access');
  await expect(dialog).toContainText('Assign one role to Aedla, Rajeshwar.');
  const role = dialog.getByRole('radiogroup', { name: 'Role' });
  await expect(role.getByRole('radio')).toHaveCount(3);
  await expect(role.getByRole('radio', { name: 'Producer' })).toBeChecked();
  const where = dialog.getByRole('radiogroup', { name: 'Applies to' });
  await expect(where.getByRole('radio', { name: 'Client', exact: true })).toBeChecked();
  await expect(where.getByRole('radio', { name: 'All clients' })).toBeDisabled();
  await expect(dialog).toContainText('All clients is available only to Super admins giving Leadership access.');
  await expect(dialog.getByLabel('End date (optional)')).toBeVisible();
  await role.getByRole('radio', { name: 'Leadership' }).check();
  await expect(dialog.getByTestId('role-does')).toContainText('Results and their exports');
  await where.getByRole('radio', { name: 'All clients' }).check();
  await expect(dialog.getByLabel('Start date', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('End date', { exact: true })).toBeVisible();
  await where.getByRole('radio', { name: 'One session' }).check();
  await expect(dialog.getByRole('combobox', { name: /^Session/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
});

test('History of changes: a dialog over People with the design\'s four heads, and Done', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = await openPeople(page);
  void fake;
  await page.getByRole('button', { name: 'History of changes' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'History of changes' })).toBeFocused();
  await expect(dialog).toContainText('Review changes to people, roles and access across all clients. This history is read-only.');
  await expect(page.getByTestId('user-row'), 'People stays behind the dialog').toHaveCount(5);
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
