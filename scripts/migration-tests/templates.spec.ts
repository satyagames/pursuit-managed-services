import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { makeImage } from './brand-images.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { chooseOption } from './fields.js';

// Prompt 54, Phase 3: the Templates tab in the BUILT admin page, signed in as a person of the lists (no PIN), against the mocked SharePoint
// REST. (The local server has no sign-in: its PIN gives the legacy admin, who has no Templates tab, so this runs where roles exist.) A Super
// admin adds an option, edits it, hides it, moves it and deletes it; a starter look asks twice; who sees the tab; axe on the list and the editor.

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
const CONSUMER = 'Consumer';

async function site(who: ReturnType<typeof me>, kind: string, place: Record<string, string> = {}) {
  const fake = newFake({ user: who });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  const name = who.Email.split('@')[0];
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: `${name}|${kind}`, AppId: `${who.Email}|${kind}|${place.ClientId ? 'client' : 'global'}|${place.ClientId ?? ''}`, UserKey: who.Email, Role: kind, ScopeType: place.ClientId ? 'client' : 'global', ClientId: '', SessionId: '', Extras: '', ...place });
  return fake;
}

const look = (primary: string) => JSON.stringify({ primary, accent: null, plate: 'light', assets: { background: null }, focus: null });
const option = (fake: Fake, id: string, name: string, order: number, more: Record<string, unknown> = {}) => fake.add('brandtemplates', {
  Title: name, AppId: id, Industry: CONSUMER, Status: 'Active', SortOrder: order, Kind: 'Custom', StarterKey: '', ThemeVersion: 1, ThemeJson: look('#1E7B4F'), ...more,
});

async function open(page: Page, fake: Fake, hash = '') {
  const served = await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html') + hash);
  return served;
}

const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};

const section = (page: Page, industry: string) => page.getByTestId('template-section').filter({ has: page.getByRole('heading', { name: industry, exact: true }) });
const names = (page: Page, industry: string) => section(page, industry).getByTestId('template-card').locator('.tpl__name').allTextContents();
const menu = async (page: Page, name: string, item: string) => {
  await page.getByRole('button', { name: `More actions for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
};
const rows = (fake: Fake, list: string): Record<string, any>[] => (fake.exportState().lists as Record<string, Record<string, any>[]>)[list] ?? [];
const stored = (fake: Fake) => rows(fake, 'brandtemplates');
const audit = (fake: Fake) => rows(fake, 'auditlog').map((row) => row.Detail);

test.describe('the Templates tab', () => {
  test('a Super admin adds an option, edits it, hides it, moves it and deletes it; the list and the editor pass axe', async ({ page }) => {
    const fake = await site(me('vsatyadev', 'Satyadev, Vedala Venkata'), 'Super admin');
    option(fake, 'tpl-aaaaaaaaaaaa', 'First look', 1);
    await open(page, fake);
    await page.getByRole('tab', { name: 'Templates', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toBeFocused();
    await expect(page).toHaveURL(/#templates$/);
    await expect(page.getByTestId('template-section')).toHaveCount(6);
    await expect(section(page, 'Financial Services').getByTestId('template-empty')).toHaveText('No options yet');
    expect(await names(page, CONSUMER)).toEqual(['First look']);
    await axe(page, 'Templates, the list');

    // Add: no name stops the save, in words; then it is written, Active and last in its industry.
    await page.getByRole('button', { name: 'Add option to Consumer' }).click();
    await expect(page).toHaveURL(/#templates\/new\?industry=Consumer$/);
    await expect(page.getByRole('heading', { name: 'New template' })).toBeFocused();
    await expect(page.getByTestId('template-industry')).toHaveValue(CONSUMER);
    await expect(page.getByTestId('template-problem')).toHaveText('Give the template a name.');
    await expect(page.getByRole('button', { name: 'Save template' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Copy brand from another client' })).toHaveCount(0);
    await expect(page.locator('.asset-row')).toHaveCount(1); // (the background alone: no logo, no welcome picture)
    await expect(page.frameLocator('iframe[data-device]').getByText('Welcome to the Sample client experience.')).toBeVisible(); // (a neutral name: no client's)
    await page.getByTestId('template-name').fill('Second look');
    await page.locator('.asset-row input[type="file"]').setInputFiles({ name: 'back.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, { width: 1536, height: 2048, type: 'image/jpeg', paint: 'photo' }) });
    await page.getByRole('button', { name: 'Use this picture' }).click();
    await expect(page.locator('.asset-row')).toContainText('Not saved yet'); // (prepared here, in the browser; uploaded by Save)
    await page.getByRole('button', { name: 'Appearance' }).click();
    await page.getByLabel('Primary', { exact: true }).fill('#B4232C');
    await page.getByLabel('Primary', { exact: true }).press('Tab');
    await axe(page, 'Templates, the editor');
    await page.getByRole('button', { name: 'Save template' }).click();
    await expect(page.getByText('Template saved.')).toBeVisible();
    const made = stored(fake).find((row) => row.Title === 'Second look')!;
    expect([made.Industry, made.Status, made.SortOrder, made.Kind, made.ThemeVersion]).toEqual([CONSUMER, 'Active', 2, 'Custom', 1]);
    const theme = JSON.parse(made.ThemeJson);
    expect(theme.primary).toBe('#B4232C');
    expect(theme.assets.background).toContain(`t-${made.AppId.slice(4)}-bg-`);
    expect(Object.keys(theme.assets)).toEqual(['background', 'backgroundFocus']); // (no logo, no welcome picture)
    await expect(page).toHaveURL(new RegExp(`#templates/${made.AppId}$`));
    expect(audit(fake)).toContain('Created the template "Second look" (Consumer)');

    // Edit: the name and the industry; the card moves to its new section.
    await page.getByTestId('template-name').fill('Second look, renamed');
    await chooseOption(page.getByTestId('template-industry'), 'Financial Services');
    await page.getByRole('button', { name: 'Save template' }).click();
    await expect(page.getByText('Template saved.')).toBeVisible();
    await page.getByTestId('breadcrumb').getByRole('button', { name: 'Templates' }).click();
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toBeFocused();
    expect(await names(page, 'Financial Services')).toEqual(['Second look, renamed']);
    expect(await names(page, CONSUMER)).toEqual(['First look']);

    // Hide, then show.
    await menu(page, 'First look', 'Hide');
    await expect(section(page, CONSUMER).getByText('Hidden', { exact: true })).toBeVisible();
    expect(fake.item('brandtemplates', 'tpl-aaaaaaaaaaaa').Status).toBe('Hidden');
    await menu(page, 'First look', 'Show');
    await expect(section(page, CONSUMER).getByText('Hidden', { exact: true })).toHaveCount(0);

    // Duplicate, then move the copy up.
    await menu(page, 'First look', 'Duplicate');
    await expect.poll(() => names(page, CONSUMER)).toEqual(['First look', 'First look (copy)']);
    await menu(page, 'First look (copy)', 'Move up');
    await expect.poll(() => names(page, CONSUMER)).toEqual(['First look (copy)', 'First look']);

    // Delete: asks first, and says what clients keep.
    await menu(page, 'First look (copy)', 'Delete');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Clients that already used this look keep it.');
    await dialog.getByRole('button', { name: 'Delete template' }).click();
    await expect.poll(() => names(page, CONSUMER)).toEqual(['First look']);
    expect(audit(fake).some((line: string) => line.startsWith('Deleted the template "First look (copy)"'))).toBe(true);
  });

  test('a starter look asks twice before it is deleted; an address of an option that is gone says so', async ({ page }) => {
    const fake = await site(me('pulmathur', 'Mathur, Pulkit'), 'Admin');
    option(fake, 'tpl-bbbbbbbbbbbb', 'Fresh Green', 1, { Kind: 'Starter', StarterKey: 'consumer-fresh-green' });
    await open(page, fake, '#templates/tpl-gone');
    await expect(page.getByTestId('template-gone')).toBeVisible();
    await menu(page, 'Fresh Green', 'Delete');
    await page.getByRole('dialog').getByRole('button', { name: 'Delete template' }).click();
    await expect(page.getByRole('dialog')).toContainText('Setup can install it again.');
    expect(stored(fake)).toHaveLength(1);
    await page.getByRole('dialog').getByRole('button', { name: 'Delete starter look' }).click();
    await expect(page.getByTestId('template-card')).toHaveCount(0);
    expect(stored(fake)).toHaveLength(0);
  });

  test('a Producer has no Templates tab, and its address opens another screen', async ({ page }) => {
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', { ClientId: 'c-kroger' });
    await open(page, fake, '#templates');
    await expect(page.getByRole('tab', { name: 'Today', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Templates', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toHaveCount(0);
  });
});
