import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { pickTodaySession } from './today-support.js';
import { openWorkspace } from './workspace-support.js';
import { chooseOption, expectFieldValue, pickDate, pickTime } from './fields.js';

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

// (Prompt 68) DAY (4 Nov 2026) has passed, and a session is now planned from today only: a spec that plans on it gives the page the clock of
// 29 Oct 2026, 9:00 AM, as it was when the spec was written (timers run as usual; only the date is held). The others keep the real clock.
const BEFORE_DAY = new Date(2026, 9, 29, 9, 0);
async function open(page: Page, fake: Fake, clock?: Date) {
  if (clock) await page.clock.setFixedTime(clock);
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
  await openWorkspace(page, 'Kroger');
  await expect(page.getByRole('heading', { name: 'Kroger', level: 2 })).toBeFocused();
};

test.describe('a client\'s page: sessions and team', () => {
  test('an Admin plans two sessions on one day (the second needs a title), each its own row with 1 of 2 today, and axe finds nothing', async ({ page }) => {
    const fake = await site(me('pulmathur', 'Mathur, Pulkit'));
    const served = await open(page, fake, BEFORE_DAY);
    await openKroger(page);
    // (Prompt 72, the owner, 18 Dec 2026: it said "Only one session can be live at a time." Several can be; the line says what is live.)
    await expect(page.getByTestId('live-line')).toHaveText('Nothing is live. A Producer starts sessions from Today.');
    await axe(page, 'a client\'s page');
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await pickDate(page.getByLabel(/^Visit date/), DAY);
    await pickTime(page.getByLabel(/^Start time/), '09:00');
    await page.getByLabel('Session title').fill('Morning');
    await axe(page, 'Add a session');
    await page.getByTestId('create-session').click(); // (Prompt 52: the drawer's Add session)
    await expect(page.getByTestId('client-sessions').locator('tbody tr')).toHaveCount(1);
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await pickDate(page.getByLabel(/^Visit date/), DAY);
    await pickTime(page.getByLabel(/^Start time/), '14:00');
    // (Prompt 47: the title is optional and the field starts empty; Prompt 52, design page 9: its placeholder is an example.)
    await expect(page.getByLabel('Session title')).toHaveValue('');
    await expect(page.getByLabel('Session title')).toHaveAttribute('placeholder', 'e.g. Client workshop');
    await page.getByTestId('create-session').click();
    await expect(page.getByRole('alert')).toHaveText('Give this session a title: the client has another session that day.');
    await page.getByLabel('Session title').fill('Afternoon');
    await page.getByTestId('create-session').click();
    const rows = page.getByTestId('client-sessions').locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('4 Nov 2026'); // (Prompt 52, design page 8: the date, then the time under it)
    await expect(rows.nth(0)).toContainText('9:00 AM');
    await expect(rows.nth(0)).toContainText('1 of 2 today');
    await expect(rows.nth(1)).toContainText('2 of 2 today');
    await expect(rows.nth(1)).toContainText('Afternoon');
    await expect(rows.nth(1)).toContainText('FY27-Q2');
    await expect(rows.nth(1)).toContainText('Upcoming'); // (Prompt 47: Upcoming, Live, In progress or Ended)
    expect(fake.lists.get('sessions')!.filter((row) => row.ClientId === 'c-kroger' && String(row.AppId).startsWith(`kroger-${DAY}-`)).map((row) => row.AppId).sort())
      .toEqual([`kroger-${DAY}-0900`, `kroger-${DAY}-1400`]);
    // A session with a team of its own: once planned, the team drawer opens on it, scoped to that session (Prompt 52: Assigned team's second choice).
    await page.locator('.part__head').getByRole('button', { name: 'Add session' }).click();
    await pickDate(page.getByLabel(/^Visit date/), '2026-11-05');
    await pickTime(page.getByLabel(/^Start time/), '10:30');
    await chooseOption(page.getByLabel('Assigned team'), 'own');
    await page.getByTestId('create-session').click();
    const team = page.getByTestId('team-drawer');
    await expect(team).toBeVisible();
    await expectFieldValue(team.getByLabel(/^Access scope/), 'sessions');
    await expect(team.getByLabel('5 Nov 2026, 10:30', { exact: true })).toBeChecked(); // (Prompt 49: the row's Edit button names the session too)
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
    // (Prompt 52, design page 10: the drawer's Team member search, Role, and Access scope.)
    const drawer = page.getByTestId('team-drawer');
    await chooseOption(drawer.getByLabel(/^Role/), 'Designer');
    await drawer.getByLabel(/^Team member/).fill('huss');
    await chooseOption(drawer.getByLabel('Person'), { label: 'Hussain, Mohammad Afrid (mohammadahussain@deloitte.com)' });
    await chooseOption(drawer.getByLabel(/^Access scope/), 'sessions');
    await drawer.getByLabel('4 Nov 2026, 14:00, Afternoon').check();
    await drawer.getByLabel('May also edit activities').check();
    await axe(page, 'Add a team member');
    await drawer.getByRole('button', { name: 'Add team member', exact: true }).click();
    await expect(page.getByTestId('client-team')).toContainText('Hussain, Mohammad Afrid');
    await expect(page.getByTestId('client-team')).toContainText('may also edit activities');
    expect(fake.lists.get('roleassignments')!.some((row) => row.AppId === `${mail('mohammadahussain')}|Designer|session|kroger-${DAY}-1400` && row.Extras === 'content.edit')).toBe(true);
    await page.getByRole('button', { name: /^Remove Designer for .* from Hussain, Mohammad Afrid/ }).click();
    await expect(page.locator('dialog.confirm')).toContainText('will no longer be a Designer');
    await axe(page, 'Remove from the team');
    await page.locator('dialog.confirm').getByRole('button', { name: 'Remove' }).click();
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

  // (Prompt 47: Today listed the client's sessions in its Session field. Prompt 52, design pages 1 and 2: the day's schedule, one row a session; only
  // today's sessions can go live, a later day's show their scheduled start, so the two are planned today.)
  test('a Producer picks one of the day\'s two sessions and starts it, then the other: both are live, and nothing says only one can be', async ({ page }) => {
    const day = localDate(new Date());
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'));
    planned(fake, `kroger-${day}-0900`, '09:00', 'Morning', 1, day);
    planned(fake, `kroger-${day}-1400`, '14:00', 'Afternoon', 2, day);
    // (Prompt 52, Phase 5: each session carries its own activities, and one with none is blocked; these two run Kroger's.)
    const activities = JSON.stringify(fake.lists.get('sections')!.filter((row) => row.ClientId === 'c-kroger').map((row) => row.AppId));
    for (const row of fake.lists.get('sessions')!.filter((each) => String(each.AppId).startsWith(`kroger-${day}-`))) row.SectionIds = activities;
    const served = await open(page, fake);
    await page.getByRole('tab', { name: 'Today' }).click();
    const rows = page.locator('.slots button.slot');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Morning');
    await expect(rows.nth(1)).toContainText('Afternoon');
    await pickTodaySession(page, `kroger-${day}-0900`);
    await axe(page, 'Today with a session picked');
    const ready = page.getByTestId('readiness-summary').filter({ hasText: /^Ready/ }); // (readiness is checked again after each pick: Go live waits for it)
    await expect(ready).toBeVisible();
    await page.getByRole('button', { name: 'Go live' }).click();
    await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
    expect(fake.item('sessions', `kroger-${day}-0900`).IsLive).toBe(true);
    await pickTodaySession(page, `kroger-${day}-1400`);
    // (Prompt 72, the owner, 18 Dec 2026: it said "One session can be live at a time. Going live with this one takes the place of Kroger, Morning".
    // Go live replaces nothing: there is no notice, and the readiness says both can be live.)
    await expect(page.getByTestId('one-live')).toHaveCount(0);
    await expect(page.getByText(/takes the place of/)).toHaveCount(0);
    await expect(ready).toBeVisible();
    await page.getByRole('button', { name: 'Go live' }).click();
    await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
    expect(fake.item('sessions', `kroger-${day}-1400`).IsLive).toBe(true);
    expect(fake.item('sessions', `kroger-${day}-0900`).IsLive, 'the first is still live').toBe(true);
    expect(fake.item('appsettings', 'default').ActiveSessionId ?? null, 'and the old pointer is not written').toBeNull();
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
    // (Prompt 56, Phase 2; design page 18: one last column, headed Actions in words, with View activities and Edit side by side in its cell,
    // View activities first; Edit is the word alone. There is no column named Activities any more.)
    const heads = page.getByTestId('client-sessions').getByRole('columnheader');
    await expect(heads).toHaveText(['Date & time', 'Title', 'Period', 'Status', 'Team', 'Actions']);
    await expect(heads.last()).toBeVisible();
    const cells = row(page, 'kroger-a').getByRole('cell');
    await expect(cells).toHaveCount(6);
    const view = cells.last().getByRole('button', { name: /^View activities of / });
    const edit = cells.last().getByRole('button', { name: /^Edit session / });
    await expect(edit).toHaveText('Edit');
    await expect(edit.locator('svg')).toHaveCount(0);
    const [viewBox, editBox] = [(await view.boundingBox())!, (await edit.boundingBox())!];
    expect(viewBox.x + viewBox.width, 'View activities, then Edit').toBeLessThanOrEqual(editBox.x);
    expect(Math.abs(viewBox.y - editBox.y), 'on one line').toBeLessThanOrEqual(1);
    const button = row(page, 'kroger-a').getByRole('button', { name: /^Edit session / });
    // (Prompt 52, D7: the admin follows the design's 36 px buttons; the participant page keeps 44 px.)
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(36);
    await button.click();
    // (Prompt 52, design page 9: the Edit session drawer, its first field focused.)
    const drawer = page.getByTestId('session-drawer');
    await expect(drawer.getByRole('heading', { name: 'Edit session', exact: true })).toBeVisible();
    // (Prompt 56: a required field's star is the danger colour in this panel too, as in the team's and the client's.)
    const colours = await drawer.evaluate((element) => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--adm-danger)';
      element.append(probe);
      const danger = getComputedStyle(probe).color;
      probe.remove();
      return { danger, stars: [...element.querySelectorAll('.field__star')].map((star) => getComputedStyle(star).color) };
    });
    expect(colours.stars.length).toBeGreaterThanOrEqual(2);
    for (const star of colours.stars) expect(star).toBe(colours.danger);
    await expect(page.getByLabel('Session title')).toBeFocused();
    await expectFieldValue(page.getByLabel(/^Visit date/), day);
    await expectFieldValue(page.getByLabel(/^Start time/), '09:00');
    await expect(page.getByLabel('Session title')).toHaveValue('Morning');
    await expect(row(page, 'kroger-a')).toContainText('Editing');
    await expect(page.getByTestId('save-session')).toBeDisabled();
    await axe(page, 'Edit a session');
    await expect(drawer.getByRole('button', { name: 'Change the team in Team access' })).toBeVisible();
    await pickTime(page.getByLabel(/^Start time/), '14:00');
    await page.getByTestId('save-session').click();
    await expect(page.getByRole('alert')).toHaveText('The client already has a session at that date and time.');
    await pickTime(page.getByLabel(/^Start time/), '16:00');
    await page.getByLabel('Session title').fill('Evening');
    await page.getByTestId('save-session').click();
    await expect(page.getByText(`Session updated: ${day} at 16:00`)).toBeVisible();
    await expect(row(page, 'kroger-a')).toContainText('Just updated');
    await expect(row(page, 'kroger-a')).toContainText('Evening');
    await expect(row(page, 'kroger-a')).toContainText('2 of 2 today');
    await expect(button).toBeFocused();
    expect([stored(fake, 'kroger-a').StartTime, stored(fake, 'kroger-a').Title, stored(fake, 'kroger-a').Sequence, stored(fake, 'kroger-b').Sequence]).toEqual(['16:00', 'Evening', 2, 1]);
    expect(served.unexpected).toEqual([]);
  });

  // (Prompt 52, Phase 8: the form is a modal drawer, so no other form can open beside it; a changed one asks before Cancel, Close or Escape
  // closes it, where it asked before another opened.)
  test('Cancel goes back to the Edit button; a form with changes asks before it closes', async ({ page }) => {
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, later(7));
    await open(page, fake);
    await openKroger(page);
    const button = row(page, 'kroger-a').getByRole('button', { name: /^Edit session / });
    await button.click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(button).toBeFocused();
    await button.click();
    await page.getByLabel('Session title').fill('Changed');
    await page.getByTestId('session-drawer').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('dialog.confirm')).toContainText('You have changes that are not saved.');
    await axe(page, 'Leave without saving');
    await page.locator('dialog.confirm').getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByLabel('Session title')).toHaveValue('Changed');
    await page.getByLabel('Session title').press('Escape');
    await page.locator('dialog.confirm').getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page.getByTestId('session-drawer')).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(stored(fake, 'kroger-a').Title).toBe('Morning');
  });

  test('a live session changes its title only; one that went live while being edited keeps its date and time', async ({ page }) => {
    const day = later(7);
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, day);
    await open(page, fake);
    await openKroger(page);
    await row(page, 'kroger-a').getByRole('button', { name: /^Edit session / }).click();
    await pickTime(page.getByLabel(/^Start time/), '10:00');
    Object.assign(fake.item('sessions', 'kroger-a'), { IsLive: true, LiveSince: new Date().toISOString(), LiveUntil: '2999-12-31T23:59:59.000Z' }); // (Prompt 72: live is the session's own row)
    await page.getByTestId('save-session').click();
    await expect(page.getByRole('alert').filter({ hasText: 'started' }).first()).toContainText('The session started while you were editing. Its date and time are fixed now.');
    await expect(page.getByText('The session is running, so its date and time are fixed.')).toBeVisible();
    await expect(page.getByLabel(/^Start time/)).toHaveCount(0);
    await expect(page.getByTestId('fixed-time')).toHaveText('09:00');
    await axe(page, 'Edit a live session');
    await page.getByLabel('Session title').fill('Renamed');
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
    await pickDate(page.getByLabel(/^Visit date/), '2027-01-15');
    await page.getByTestId('save-session').click();
    await expect(page.locator('dialog.confirm')).toContainText('Results for this session will count in FY27-Q3 instead of FY27-Q2.');
    await axe(page, 'Change an ended session');
    await page.locator('dialog.confirm').getByRole('button', { name: 'Keep editing' }).click();
    expect(String(stored(fake, 'kroger-a').SessionDate).slice(0, 10)).toBe('2026-10-29');
    await page.getByTestId('save-session').click();
    await page.locator('dialog.confirm').getByRole('button', { name: 'Save changes' }).click();
    await expect(row(page, 'kroger-a')).toContainText('FY27-Q3');
    expect(String(stored(fake, 'kroger-a').SessionDate).slice(0, 10)).toBe('2027-01-15');
  });

  test('a Producer opens the client without the Session and team tab, so no Edit (the data layer refuses the write anyway: scripts/test-session-edit.js)', async ({ page }) => {
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'));
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, later(7));
    await open(page, fake);
    await page.getByRole('tab', { name: 'Clients' }).click();
    const view = page.getByRole('button', { name: 'Open workspace: Kroger', exact: true });
    const heading = page.getByRole('heading', { name: 'Kroger', level: 2 });
    await expect(view.or(heading).first()).toBeVisible();
    if (await view.isVisible()) await view.click();
    await expect(heading).toBeVisible();
    await expect(page.locator('#ws-tab-team')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Edit session / })).toHaveCount(0);
  });

  test('an archived client says to restore it', async ({ page }) => {
    const fake = await admin();
    planned(fake, 'kroger-a', '09:00', 'Morning', 1, later(7));
    fake.item('clients', 'c-kroger').Status = 'archived';
    await open(page, fake);
    await page.getByRole('tab', { name: 'Clients' }).click();
    await openWorkspace(page, 'Kroger'); // (Prompt 52: an archived client's row is in the list, its status Archived)
    await expect(page.getByText('Restore the client to edit its sessions.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edit session / })).toHaveCount(0);
    // (Prompt 56: with nothing to edit the Actions column stays, for View activities alone.)
    await expect(page.getByTestId('client-sessions').getByRole('columnheader')).toHaveText(['Date & time', 'Title', 'Period', 'Status', 'Team', 'Actions']);
    await expect(page.getByTestId('client-sessions').getByRole('row').nth(1).getByRole('cell').last().getByRole('button')).toHaveText(['View activities']);
  });
});
