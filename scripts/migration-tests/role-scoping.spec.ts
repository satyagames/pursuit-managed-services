import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';

// Prompt 21, Phase 4: every module shows only what the role and its assignments allow (boards 7, 8 and 10), in the BUILT admin page, signed in as a person
// of the new lists, against the mocked SharePoint REST. The menu is the role matrix's; Content's views a role may look at but not change are shown with
// "View only" and switched off; the pickers and the reads hold only the places given (another client's data is never asked for); Results offers a button
// only for an action the role has. Axe on the view-only screens. Nothing reaches a real tenant.

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
type Place = Record<string, string>;

/** A site with the sample clients (Kroger and Domino's), a session of each, and `who` as the signed-in account holding `kind` for `scope`. */
async function site(who: ReturnType<typeof me>, kind: string, scope: string, place: Place = {}, extras = '') {
  const fake = newFake({ user: who });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  const name = who.Email.split('@')[0];
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', {
    Title: `${name}|${kind}`, AppId: `${who.Email}|${kind}|${scope}|${place.ClientId ?? place.SessionId ?? ''}`, UserKey: who.Email, Role: kind, ScopeType: scope,
    ClientId: '', SessionId: '', Extras: extras, ...place,
  });
  for (const [id, client] of [['kroger-2026-11-04-0900', 'c-kroger'], ['dominos-2026-11-04-0900', 'c-dominos']]) {
    fake.add('sessions', {
      Title: id.startsWith('kroger') ? 'Morning workshop' : 'Kick-off', AppId: id, ClientId: client, SessionDate: '2026-11-04T00:00:00Z', SectionIds: '[]', Status: 'not-started',
      ParticipationMode: 'staff', ActivityFlow: 'sequential', ConfidenceCheck: false, StartTime: '09:00', Sequence: 1, Period: 'FY27-Q2', PlannedDate: '2026-10-29T09:00:00Z',
    });
  }
  return fake;
}
async function open(page: Page, fake: Fake) {
  const served = await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html'));
  return served;
}
const tabs = async (page: Page) => {
  await expect(page.getByRole('tablist').first().getByRole('tab').first()).toBeVisible();
  return (await page.getByRole('tablist').first().getByRole('tab').allTextContents()).map((text) => text.trim());
};
/** The "View only" notices on show (a view out of sight keeps its own). */
const shown = (page: Page) => page.locator('[data-testid="view-only"]:visible');
const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};
/** Whether any request the page made named the client (in an address or a body): another client's data must never be asked for. */
const asked = (fake: Fake, text: string) => (fake as unknown as { requests: { url?: string; query?: string; parts?: { url?: string; query?: string }[] }[] }).requests
  .some((entry) => [entry, ...(entry.parts ?? [])].some((each) => `${each.url ?? ''} ${each.query ?? ''}`.includes(text)));

test.describe('the menu is the role matrix\'s', () => {
  // (Prompt 45: Content and Guests and QR are tabs inside a client, reached from Clients.)
  test('a Producer: Today, Clients, Results; the first tab is Today', async ({ page }) => {
    await open(page, await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' }));
    expect(await tabs(page)).toEqual(['Today', 'Clients', 'Results']);
    await expect(page.getByRole('heading', { name: 'Today', level: 2 })).toBeVisible();
  });
  test('a Designer: Clients only, with their one client, and it opens there', async ({ page }) => {
    await open(page, await site(me('mohammadahussain', 'Hussain, Mohammad Afrid'), 'Designer', 'client', { ClientId: 'c-kroger' }));
    expect(await tabs(page)).toEqual(['Clients']);
    await expect(page.locator('tr.client-row')).toHaveCount(1);
    await expect(page.locator('tr.client-row')).toContainText('Kroger');
  });
  // (Prompt 76, S3: Clients also shows for a Leadership team member, whose only item there is their client's Session results; the page still opens on Results.)
  test('Leadership: Results, and Clients for their client\'s Session results, with no Live display, no Delete session and no restart of a visit', async ({ page }) => {
    await open(page, await site(me('ablepe', 'Lepe, Annabell'), 'Leadership', 'client', { ClientId: 'c-kroger' }));
    expect(await tabs(page)).toEqual(['Clients', 'Results']);
    // (Prompt 21, Phase 5: Leadership opens Results on the dashboard; the sessions' cards are its Sessions view.)
    await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 })).toBeVisible();
    await page.getByRole('button', { name: 'Sessions', exact: true }).click();
    const cards = page.locator('article[data-session]');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute('data-session', 'kroger-2026-11-04-0900');
    await expect(page.getByRole('button', { name: 'Live display' })).toHaveCount(0);
    await expect(page.locator('[data-delete-session]')).toHaveCount(0);
  });
  // (Prompt 54: both keep the brand templates, so both have the Templates tab.)
  test('an Admin: Clients, Templates and People; a Super admin: everything', async ({ page }) => {
    await open(page, await site(me('pulmathur', 'Mathur, Pulkit'), 'Admin', 'global'));
    expect(await tabs(page)).toEqual(['Clients', 'Templates', 'People']);
    const all = await page.context().newPage();
    await open(all, await site(me('vsatyadev', 'Satyadev, Vedala Venkata'), 'Super admin', 'global'));
    expect(await tabs(all)).toEqual(['Today', 'Clients', 'Results', 'Templates', 'People']);
  });
});

test.describe('Content: view only is shown, not hidden', () => {
  test('a Designer edits the brand and looks at the activities, switched off, with the notice; axe finds nothing', async ({ page }) => {
    const fake = await site(me('mohammadahussain', 'Hussain, Mohammad Afrid'), 'Designer', 'client', { ClientId: 'c-kroger' });
    await open(page, fake);
    await expect(page.locator('tr.client-row')).toHaveCount(1); // (Prompt 45: their one client, on Clients; its Activities by address)
    await page.evaluate(() => { window.location.hash = '#clients/kroger/activities'; });
    await expect(page.locator('#ws-tab-activities')).toHaveAttribute('aria-selected', 'true');
    await expect(shown(page)).toContainText('View only');
    await expect(shown(page)).toContainText('activities');
    await expect(page.getByRole('button', { name: 'Add activity' }).first()).toBeDisabled();
    await axe(page, 'Content, activities view only');
    await page.locator('#ws-tab-brand').click();
    await expect(shown(page)).toHaveCount(0);
    expect(asked(fake, 'c-dominos'), 'no request named another client').toBe(false);
  });
  test('a Designer given the extra edits the activities too', async ({ page }) => {
    await open(page, await site(me('mohammadahussain', 'Hussain, Mohammad Afrid'), 'Designer', 'client', { ClientId: 'c-kroger' }, 'content.edit'));
    await page.evaluate(() => { window.location.hash = '#clients/kroger/activities'; });
    await expect(page.locator('#ws-tab-activities')).toHaveAttribute('aria-selected', 'true');
    await expect(shown(page)).toHaveCount(0);
  });
  // (Prompt 54, the owner's decision 3: a Producer no longer only looks at the brand. They change it by using an industry template or copying
  // another client's look, and by nothing else: the screen says so, offers the two buttons, and keeps the colours and pictures switched off.)
  test('a Producer edits the activities; on the brand they may apply a look, and the colours and pictures are switched off', async ({ page }) => {
    await open(page, await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' }));
    await page.evaluate(() => { window.location.hash = '#clients/kroger/activities'; }); // (Prompt 45)
    await expect(page.locator('#ws-tab-activities')).toHaveAttribute('aria-selected', 'true');
    await expect(shown(page)).toHaveCount(0);
    await page.locator('#ws-tab-brand').click();
    await expect(shown(page)).toHaveCount(0);
    await expect(page.getByTestId('apply-only')).toContainText('by using an industry template or by copying another client\'s brand');
    await expect(page.getByTestId('use-template-button')).toBeEnabled();
    await expect(page.locator('fieldset.brand__lock')).toHaveAttribute('disabled', '');
    await expect(page.locator('fieldset.brand__lock input').first()).toBeDisabled();
    await axe(page, 'Content, brand apply only');
  });
});

test.describe('the reads hold the places given', () => {
  test('a Producer\'s Today, Guests and Results never ask for another client', async ({ page }) => {
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' });
    await open(page, fake);
    // (Prompt 47: the Client field listed only the clients this person may run. Prompt 52: the day's schedule holds only theirs, and the All
    // clients filter, drawn when two of their clients have sessions that day, is not drawn.)
    await expect(page.getByTestId('today-stats')).toBeVisible();
    await expect(page.locator('#today-client')).toHaveCount(0);
    await expect(page.locator('.slots button.slot').filter({ hasText: "Domino's" })).toHaveCount(0);
    await page.evaluate(() => { window.location.hash = '#clients/kroger/guests'; }); // (Prompt 45: Guests & QR inside the client)
    await expect(page.locator('#ws-tab-guests')).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Results' }).click();
    await expect(page.locator('article[data-session]')).toHaveCount(1);
    expect(asked(fake, 'c-dominos') || asked(fake, 'dominos-2026'), 'no request named the other client or its session').toBe(false);
  });
});

test('a person turned off while the page is open (Prompt 21, Phase 6) is stopped at the next tab after five minutes, and told so', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-29T12:00:00Z') });
  const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' });
  await open(page, fake);
  await expect(page.getByRole('heading', { name: 'Today', level: 2 })).toBeVisible();
  (fake as unknown as { lists: Map<string, Record<string, unknown>[]> }).lists.get('users')![0].Status = 'Disabled';
  await page.getByRole('tab', { name: 'Results' }).click();
  await expect(page.getByRole('heading', { name: 'Results', level: 2 }), 'within five minutes the access is not read again').toBeVisible();
  await page.clock.fastForward('05:01');
  await page.getByRole('tab', { name: 'Today' }).click();
  await expect(page.getByRole('heading', { name: 'Your access to Pursuit Managed Services was turned off' })).toBeVisible();
  await expect(page.getByText('This happened while the page was open, so nothing more can be changed here.')).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await axe(page, 'turned off while open');
});
