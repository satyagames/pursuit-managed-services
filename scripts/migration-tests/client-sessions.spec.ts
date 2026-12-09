import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { chooseToday, pickTodayClient } from './today-support.js';

// Prompt 21, Phase 3: a client's page (boards 5 and 6) and Today's new flow in the BUILT admin page, signed in as a person of the new lists (no PIN),
// against the mocked SharePoint REST. An Admin plans two sessions on one day (the second needs a title) and picks the team (whole client, or selected
// sessions; Remove with its confirmation); the Admin cannot start a session; a Producer picks one of the day's sessions on Today and starts it, is told
// plainly that one session is live at a time, and with nothing planned is told to ask an Admin. Axe on each screen. Nothing reaches a real tenant.

const DAY = '2026-11-04';
const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });

/** A site with the sample clients, some of the brief's people, and `who` as the signed-in account. */
async function site(who: ReturnType<typeof me>) {
  const fake = newFake({ user: who });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  const person = (name: string, full: string) => fake.add('users', { Title: mail(name), AppId: mail(name), FullName: full, Email: mail(name), Status: 'Active', Source: 'Typed' });
  const role = (name: string, kind: string, scope: string, place: Record<string, string> = {}) => fake.add('roleassignments', {
    Title: `${name}|${kind}`, AppId: `${mail(name)}|${kind}|${scope}|${place.ClientId ?? ''}`, UserKey: mail(name), Role: kind, ScopeType: scope, ClientId: '', SessionId: '', Extras: '', ...place,
  });
  person('vsatyadev', 'Satyadev, Vedala Venkata'); role('vsatyadev', 'Super admin', 'global');
  person('pulmathur', 'Mathur, Pulkit'); role('pulmathur', 'Admin', 'global');
  person('raedla', 'Aedla, Rajeshwar'); role('raedla', 'Producer', 'client', { ClientId: 'c-kroger' });
  person('mohammadahussain', 'Hussain, Mohammad Afrid');
  return fake;
}
/** A session planned ahead, as the client's page writes it. */
const planned = (fake: Fake, id: string, startTime: string, title: string, sequence: number, day = DAY) => fake.add('sessions', {
  Title: title, AppId: id, ClientId: 'c-kroger', SessionDate: `${day}T00:00:00Z`, SectionIds: '[]', Status: 'not-started', ParticipationMode: 'staff',
  ActivityFlow: 'sequential', ConfidenceCheck: false, StartTime: startTime, Sequence: sequence, Period: 'FY27-Q2', PlannedDate: '2026-10-29T09:00:00Z',
});

async function open(page: Page, fake: Fake) {
  const served = await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html'));
  return served;
}
const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};
const openKroger = async (page: Page) => {
  await page.getByRole('tab', { name: 'Clients' }).click();
  await page.getByRole('button', { name: 'View details: Kroger' }).click();
  await expect(page.getByRole('heading', { name: 'Kroger', level: 2 })).toBeFocused();
};

test.describe('a client\'s page: sessions and team', () => {
  test('an Admin plans two sessions on one day (the second needs a title), each its own row with 1 of 2 today, and axe finds nothing', async ({ page }) => {
    const fake = await site(me('pulmathur', 'Mathur, Pulkit'));
    const served = await open(page, fake);
    await openKroger(page);
    await expect(page.getByTestId('one-live-limit')).toContainText('One session can be live at a time');
    await axe(page, 'a client\'s page');
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await page.getByLabel('Date', { exact: true }).fill(DAY);
    await page.getByLabel('Start time').fill('09:00');
    await page.getByLabel('Title').fill('Morning');
    await axe(page, 'Add a session');
    await page.getByTestId('create-session').click(); // (Prompt 38: the sticky bar's Create session)
    await expect(page.getByTestId('client-sessions').locator('tbody tr')).toHaveCount(1);
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await page.getByLabel('Date', { exact: true }).fill(DAY);
    await page.getByLabel('Start time').fill('14:00');
    // (Prompt 47: the title is optional; the field starts empty and its placeholder is the name Today gives a session without one.)
    await expect(page.getByLabel('Title')).toHaveValue('');
    await expect(page.getByLabel('Title')).toHaveAttribute('placeholder', 'Kroger session');
    await page.getByTestId('create-session').click();
    await expect(page.getByRole('alert')).toHaveText('Give this session a title: the client has another session that day.');
    await page.getByLabel('Title').fill('Afternoon');
    await page.getByTestId('create-session').click();
    const rows = page.getByTestId('client-sessions').locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('4 Nov 2026, 09:00');
    await expect(rows.nth(0)).toContainText('1 of 2 today');
    await expect(rows.nth(1)).toContainText('2 of 2 today');
    await expect(rows.nth(1)).toContainText('Afternoon');
    await expect(rows.nth(1)).toContainText('FY27-Q2');
    await expect(rows.nth(1)).toContainText('Upcoming'); // (Prompt 47: Upcoming, Live, In progress or Ended)
    expect(fake.lists.get('sessions')!.filter((row) => row.ClientId === 'c-kroger' && String(row.AppId).startsWith(`kroger-${DAY}-`)).map((row) => row.AppId).sort())
      .toEqual([`kroger-${DAY}-0900`, `kroger-${DAY}-1400`]);
    // A session with a team of its own: once planned, the team form opens on it and the Client team heading takes the focus.
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await page.getByLabel('Date', { exact: true }).fill('2026-11-05');
    await page.getByLabel('Start time').fill('10:30');
    await page.getByLabel('Use the client team').uncheck();
    await page.getByTestId('create-session').click();
    await expect(page.getByRole('heading', { name: 'Team', exact: true })).toBeFocused();
    await expect(page.getByLabel('Selected sessions')).toBeChecked();
    await expect(page.getByLabel('5 Nov 2026, 10:30', { exact: true })).toBeChecked(); // (Prompt 49: the row's Edit button names the session too)
    expect(served.unexpected).toEqual([]);
  });

  test('the team: a person registered in People for selected sessions, a Designer\'s extra, Remove with what they lose; axe on the form and the confirmation', async ({ page }) => {
    const fake = await site(me('pulmathur', 'Mathur, Pulkit'));
    planned(fake, `kroger-${DAY}-0900`, '09:00', 'Morning', 1);
    planned(fake, `kroger-${DAY}-1400`, '14:00', 'Afternoon', 2);
    await open(page, fake);
    await openKroger(page);
    await expect(page.getByTestId('client-team')).toContainText('Aedla, Rajeshwar');
    await page.locator('.part__head').getByRole('button', { name: 'Add team member' }).click();
    await page.getByLabel('Role').selectOption('Designer');
    await page.getByLabel('Search people').fill('huss');
    await page.getByLabel('Person').selectOption({ label: 'Hussain, Mohammad Afrid (mohammadahussain@deloitte.com)' });
    await page.getByLabel('Selected sessions').check();
    await page.getByLabel('4 Nov 2026, 14:00, Afternoon').check();
    await page.getByLabel('May also edit activities').check();
    await axe(page, 'Add a team member');
    await page.locator('form').getByRole('button', { name: 'Add team member' }).click();
    await expect(page.getByTestId('client-team')).toContainText('Hussain, Mohammad Afrid');
    await expect(page.getByTestId('client-team')).toContainText('may also edit activities');
    expect(fake.lists.get('roleassignments')!.some((row) => row.AppId === `${mail('mohammadahussain')}|Designer|session|kroger-${DAY}-1400` && row.Extras === 'content.edit')).toBe(true);
    await page.getByRole('button', { name: /^Remove Designer for .* from Hussain, Mohammad Afrid/ }).click();
    await expect(page.getByRole('dialog')).toContainText('will no longer be a Designer');
    await axe(page, 'Remove from the team');
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByTestId('client-team')).not.toContainText('Hussain, Mohammad Afrid');
  });
});

test.describe('Today: the Admin plans, the Producer starts', () => {
  // (Prompt 21, Phase 4: the menu is the role matrix's, and an Admin has no Events module, so Today is not theirs: they plan on the client's page.
  // In Phase 3 this test opened Today as an Admin and found Go live off with the words "Only a Producer or a Super admin starts a session"; those words
  // stay in Today for any role that reaches it without the right to start.)
  test('an Admin cannot start a session: Today is not in their menu, and no Go live is on the client\'s page', async ({ page }) => {
    const fake = await site(me('pulmathur', 'Mathur, Pulkit'));
    planned(fake, `kroger-${DAY}-0900`, '09:00', 'Morning', 1);
    await open(page, fake);
    await expect(page.getByRole('tab', { name: 'Today' })).toHaveCount(0);
    await openKroger(page);
    await expect(page.getByTestId('client-sessions')).toContainText('Morning');
    await expect(page.getByRole('button', { name: 'Go live' })).toHaveCount(0);
  });

  // (Prompt 47: Today lists the client's live and upcoming sessions in its Session field, so the day is a week ahead; there is no date field.)
  test('a Producer picks one of the day\'s two sessions and starts it; the next is told plainly that one session is live at a time', async ({ page }) => {
    const day = localDate(new Date(Date.now() + 7 * 86_400_000));
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'));
    planned(fake, `kroger-${day}-0900`, '09:00', 'Morning', 1, day);
    planned(fake, `kroger-${day}-1400`, '14:00', 'Afternoon', 2, day);
    const served = await open(page, fake);
    await page.getByRole('tab', { name: 'Today' }).click();
    await expect(page.locator('#today-date')).toHaveCount(0);
    await pickTodayClient(page, 'Kroger');
    await expect(page.locator('#today-session')).toContainText('Morning | ');
    await page.locator('#today-session').click();
    const options = page.getByRole('listbox').getByRole('option');
    await expect(options).toHaveCount(2);
    await expect(options.nth(0)).toContainText('Morning | ');
    await expect(options.nth(0)).toContainText('9:00\u00a0AM');
    await expect(options.nth(0)).toContainText('Upcoming');
    await expect(options.nth(1)).toContainText('Afternoon | ');
    await expect(options.nth(1)).toContainText('2:00\u00a0PM');
    await axe(page, 'Today with the session list open');
    await page.keyboard.press('Escape');
    const ready = page.getByTestId('readiness-summary').filter({ hasText: /^Ready to go live/ }); // (readiness is checked again after each pick: Go live waits for it)
    await expect(ready).toBeVisible();
    await page.getByRole('button', { name: 'Go live' }).click();
    await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
    expect(fake.item('appsettings', 'default').ActiveSessionId).toBe(`kroger-${day}-0900`);
    await chooseToday(page, 'session', 'Afternoon');
    await expect(page.getByTestId('one-live')).toContainText('One session can be live at a time. Going live with this one takes the place of Kroger, ');
    await expect(page.getByTestId('one-live')).toContainText('Morning for participants; that session is not ended.');
    await expect(ready).toBeVisible();
    await page.getByRole('button', { name: 'Go live' }).click();
    await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
    expect(fake.item('appsettings', 'default').ActiveSessionId).toBe(`kroger-${day}-1400`);
    expect(served.unexpected).toEqual([]);
  });
});

// Prompt 49: Edit a session.
test.describe('a client\'s page: editing a session', () => {
  const admin = () => site(me('pulmathur', 'Mathur, Pulkit'));
  const row = (page: Page, id: string) => page.getByTestId('client-sessions').locator(`tr[data-session-id="${id}"]`);
  const stored = (fake: Fake, id: string) => fake.lists.get('sessions')!.find((each) => each.AppId === id)!;
  const later = (days: number) => localDate(new Date(Date.now() + days * 86_400_000));

  test('Edit opens the form filled in; Save waits for a change; the row updates, keeps the id, and the focus comes back to its Edit button', async ({ page }) => {
    const day = later(7);
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, day);
    planned(fake, 'kroger-b', '14:00', 'Afternoon', 2, day);
    const served = await open(page, fake);
    await openKroger(page);
    await expect(page.getByTestId('client-sessions').getByRole('columnheader', { name: 'Actions' })).toBeAttached();
    const button = row(page, 'kroger-a').getByRole('button', { name: /^Edit session / });
    // (Prompt 52, D7: the admin follows the design's 36 px buttons; the participant page keeps 44 px.)
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(36);
    await button.click();
    const heading = page.getByRole('heading', { name: 'Edit session for Kroger' });
    await expect(heading).toBeFocused();
    await expect(page.getByTestId('breadcrumb')).toContainText('Edit session');
    await expect(page.getByLabel('Date', { exact: true })).toHaveValue(day);
    await expect(page.getByLabel('Start time')).toHaveValue('09:00');
    await expect(page.getByLabel('Title')).toHaveValue('Morning');
    await expect(row(page, 'kroger-a')).toContainText('Editing');
    await expect(page.getByTestId('save-session')).toBeDisabled();
    await axe(page, 'Edit a session');
    await page.getByRole('button', { name: 'Change team below' }).click();
    await expect(page.getByRole('heading', { name: 'Team', exact: true })).toBeFocused();
    await page.getByLabel('Start time').fill('14:00');
    await page.getByTestId('save-session').click();
    await expect(page.getByRole('alert')).toHaveText('The client already has a session at that date and time.');
    await page.getByLabel('Start time').fill('16:00');
    await page.getByLabel('Title').fill('Evening');
    await page.getByTestId('save-session').click();
    await expect(page.getByText(`Session updated: ${day} at 16:00`)).toBeVisible();
    await expect(row(page, 'kroger-a')).toContainText('Just updated');
    await expect(row(page, 'kroger-a')).toContainText('Evening');
    await expect(row(page, 'kroger-a')).toContainText('2 of 2 today');
    await expect(button).toBeFocused();
    expect([stored(fake, 'kroger-a').StartTime, stored(fake, 'kroger-a').Title, stored(fake, 'kroger-a').Sequence, stored(fake, 'kroger-b').Sequence]).toEqual(['16:00', 'Evening', 2, 1]);
    expect(served.unexpected).toEqual([]);
  });

  test('Cancel goes back to the Edit button; a form with changes asks before the other one opens', async ({ page }) => {
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, later(7));
    await open(page, fake);
    await openKroger(page);
    const button = row(page, 'kroger-a').getByRole('button', { name: /^Edit session / });
    await button.click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(button).toBeFocused();
    await button.click();
    await page.getByLabel('Title').fill('Changed');
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await expect(page.getByRole('dialog')).toContainText('You have changes that are not saved.');
    await axe(page, 'Leave without saving');
    await page.getByRole('dialog').getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByLabel('Title')).toHaveValue('Changed');
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page.getByRole('heading', { name: 'Add a session to Kroger' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Edit session for Kroger' })).toHaveCount(0);
    expect(stored(fake, 'kroger-a').Title).toBe('Morning');
  });

  test('a live session changes its title only; one that went live while being edited keeps its date and time', async ({ page }) => {
    const day = later(7);
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, day);
    await open(page, fake);
    await openKroger(page);
    await row(page, 'kroger-a').getByRole('button', { name: /^Edit session / }).click();
    await page.getByLabel('Start time').fill('10:00');
    fake.item('appsettings', 'default').ActiveSessionId = 'kroger-a';
    await page.getByTestId('save-session').click();
    await expect(page.getByRole('alert').filter({ hasText: 'started' }).first()).toContainText('The session started while you were editing. Its date and time are fixed now.');
    await expect(page.getByText('The session is running, so its date and time are fixed.')).toBeVisible();
    await expect(page.getByLabel('Start time')).toHaveCount(0);
    await expect(page.getByTestId('fixed-time')).toHaveText('09:00');
    await axe(page, 'Edit a live session');
    await page.getByLabel('Title').fill('Renamed');
    await page.getByTestId('save-session').click();
    await expect(row(page, 'kroger-a')).toContainText('Renamed');
    expect(stored(fake, 'kroger-a').StartTime).toBe('09:00');
  });

  test('an ended session\'s new date asks first, and says the period it will count in', async ({ page }) => {
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, '2026-10-29');
    stored(fake, 'kroger-a').Status = 'completed';
    await open(page, fake);
    await openKroger(page);
    await row(page, 'kroger-a').getByRole('button', { name: /^Edit session / }).click();
    await page.getByLabel('Date', { exact: true }).fill('2027-01-15');
    await page.getByTestId('save-session').click();
    await expect(page.getByRole('dialog')).toContainText('Results for this session will count in FY27-Q3 instead of FY27-Q2.');
    await axe(page, 'Change an ended session');
    await page.getByRole('dialog').getByRole('button', { name: 'Keep editing' }).click();
    expect(String(stored(fake, 'kroger-a').SessionDate).slice(0, 10)).toBe('2026-10-29');
    await page.getByTestId('save-session').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
    await expect(row(page, 'kroger-a')).toContainText('FY27-Q3');
    expect(String(stored(fake, 'kroger-a').SessionDate).slice(0, 10)).toBe('2027-01-15');
  });

  test('a Producer opens the client without the Session and team tab, so no Edit (the data layer refuses the write anyway: scripts/test-session-edit.js)', async ({ page }) => {
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'));
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, later(7));
    await open(page, fake);
    await page.getByRole('tab', { name: 'Clients' }).click();
    const view = page.getByRole('button', { name: 'View details: Kroger' });
    const heading = page.getByRole('heading', { name: 'Kroger', level: 2 });
    await expect(view.or(heading).first()).toBeVisible();
    if (await view.isVisible()) await view.click();
    await expect(heading).toBeVisible();
    await expect(page.getByRole('tab', { name: /^Session and team/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Edit session / })).toHaveCount(0);
  });

  test('an archived client says to restore it', async ({ page }) => {
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, later(7));
    fake.item('clients', 'c-kroger').Status = 'archived';
    await open(page, fake);
    await page.getByRole('tab', { name: 'Clients' }).click();
    await page.getByText(/archived/i).first().click();
    await expect(page.getByRole('heading', { name: 'Kroger', level: 2 })).toBeVisible();
    await expect(page.getByText('Restore the client to edit its sessions.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edit session / })).toHaveCount(0);
  });
});
