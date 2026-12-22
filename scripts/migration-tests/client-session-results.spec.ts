import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';

// Prompt 76: a client's Session results, the last item of its workspace (#clients/<slug>/results), in the BUILT admin page, signed in as a person of
// the new lists, against the mocked SharePoint REST. It is Results → Sessions for that client only: the same list, cards and buttons. A Producer of
// the client sees it with the client's sessions and never asks for another client's; a Producer on one session sees that session alone; an Admin,
// whose role does not view results, has no such item, and typing its address opens Sessions & team. Results → Sessions is as it was.
// (Written for Prompt 76 and not run in its session: the owner runs it with `npm run test:migration`.)

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
type Place = Record<string, string>;
const KROGER = ['kroger-2026-11-04-0900', 'kroger-2026-11-18-0900', 'kroger-2026-12-02-0900'];

/** A site with the sample clients, three Kroger sessions and one Domino's, and `who` holding `kind` for `scope`. */
async function site(who: ReturnType<typeof me>, kind: string, scope: string, place: Place = {}) {
  const fake = newFake({ user: who });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  const name = who.Email.split('@')[0];
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', {
    Title: `${name}|${kind}`, AppId: `${who.Email}|${kind}|${scope}|${place.SessionId ?? place.ClientId ?? ''}`, UserKey: who.Email, Role: kind, ScopeType: scope,
    ClientId: '', SessionId: '', Extras: '', ...place,
  });
  for (const id of [...KROGER, 'dominos-2026-11-04-0900']) {
    const day = id.slice(-15, -5);
    fake.add('sessions', {
      Title: id.startsWith('kroger') ? 'Morning workshop' : 'Kick-off', AppId: id, ClientId: id.startsWith('kroger') ? 'c-kroger' : 'c-dominos', SessionDate: `${day}T00:00:00Z`,
      SectionIds: '[]', Status: 'completed', ParticipationMode: 'staff', ActivityFlow: 'sequential', ConfidenceCheck: false, StartTime: '09:00', Sequence: 1,
      Period: 'FY27-Q2', PlannedDate: `${day}T09:00:00Z`,
    });
  }
  return fake;
}
async function open(page: Page, fake: Fake, hash = '') {
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}${hash}`);
}
/** Whether any request the page made named the text (in an address or a body). */
const asked = (fake: Fake, text: string) => (fake as unknown as { requests: { url?: string; query?: string; parts?: { url?: string; query?: string }[] }[] }).requests
  .some((entry) => [entry, ...(entry.parts ?? [])].some((each) => `${each.url ?? ''} ${each.query ?? ''}`.includes(text)));
const sidebar = (page: Page) => page.getByRole('tablist', { name: 'Kroger' }).getByRole('tab');
const listed = (page: Page) => page.locator('nav.session-list [data-open-session]');

test('a Producer of the client: Session results is the last item; the client\'s sessions only, newest first; its heading has the focus', async ({ page }) => {
  const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' });
  await open(page, fake, '#clients');
  await page.getByRole('button', { name: 'Open workspace: Kroger', exact: true }).click();
  await expect(sidebar(page).last()).toHaveText('Session results');
  await sidebar(page).last().click();
  await expect(page).toHaveURL(/#clients\/kroger\/results$/);
  await expect(page.locator('#ws-tab-results')).toHaveAttribute('aria-selected', 'true');
  const heading = page.locator('#client-results-heading');
  await expect(heading).toHaveText('Session results');
  await expect(heading).toBeFocused();
  for (const part of ['Clients', 'Kroger', 'Session results']) await expect(page.locator('.crumbs__list')).toContainText(part);
  await expect(listed(page)).toHaveCount(3);
  expect(await listed(page).evaluateAll((rows) => rows.map((row) => row.getAttribute('data-open-session')))).toEqual([...KROGER].reverse());
  await expect(page.locator('article[data-session]')).toHaveAttribute('data-session', KROGER[2]);
  await expect(page.getByTestId('results-download')).toBeVisible();
  await expect(page.locator('[data-delete-session]')).toHaveCount(0);
  expect(asked(fake, 'c-dominos'), 'another client\'s sessions are never asked for').toBe(false);
  expect(asked(fake, 'dominos-2026-11-04-0900')).toBe(false);
});

test('a Producer on one session sees that one only, and a deep link opens the item', async ({ page }) => {
  const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'session', { ClientId: 'c-kroger', SessionId: KROGER[1] });
  await open(page, fake, '#clients/kroger/results');
  await expect(page.locator('#client-results-heading')).toHaveText('Session results');
  await expect(listed(page)).toHaveCount(1);
  await expect(listed(page).first()).toHaveAttribute('data-open-session', KROGER[1]);
  expect(asked(fake, KROGER[0]) || asked(fake, KROGER[2]), 'its other sessions are not read').toBe(false);
});

test('Results → Sessions is as it was, and never shows the client view\'s chosen session', async ({ page }) => {
  const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' });
  await open(page, fake, '#clients/kroger/results');
  await expect(listed(page)).toHaveCount(3);
  await listed(page).nth(2).click();
  await expect(page.locator('article[data-session]')).toHaveAttribute('data-session', KROGER[0]);
  await page.getByRole('tab', { name: 'Results' }).click();
  await expect(page.getByRole('heading', { name: 'Results', level: 2 })).toBeVisible();
  await expect(listed(page)).toHaveCount(3);
  await expect(page.locator('article[data-session]')).toHaveAttribute('data-session', KROGER[2], { timeout: 10_000 });
  // (And back in the client: its own choice, kept for it.)
  await page.getByRole('tab', { name: 'Clients' }).click();
  await page.getByRole('button', { name: 'Open workspace: Kroger', exact: true }).click();
  await page.locator('#ws-tab-results').click();
  await expect(page.locator('article[data-session]')).toHaveAttribute('data-session', KROGER[0]);
});

test('an Admin has no Session results in the workspace, and its address opens Sessions & team, with no session list', async ({ page }) => {
  const fake = await site(me('pulmathur', 'Mathur, Pulkit'), 'Admin', 'global');
  await open(page, fake, '#clients/kroger/results');
  await expect(page.locator('#ws-tab-team')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#ws-tab-results')).toHaveCount(0);
  await expect(sidebar(page)).toHaveText(['Sessions & team', 'Activities', 'Brand customization']);
  await expect(page).toHaveURL(/#clients\/kroger$/);
  await expect(page.locator('#client-results-heading')).toHaveCount(0);
  await expect(listed(page)).toHaveCount(0);
});
