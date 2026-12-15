import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { makeImage } from './brand-images.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { chooseOption, expectFieldValue } from './fields.js';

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
    await expect(section(page, 'Financial Services').getByTestId('template-empty')).toHaveText('No templates yet');
    expect(await names(page, CONSUMER)).toEqual(['First look']);
    await axe(page, 'Templates, the list');

    // Add: no name stops the save, in words; then it is written, Active and last in its industry.
    await page.getByRole('button', { name: 'Add template to Consumer' }).click();
    await expect(page).toHaveURL(/#templates\/new\?industry=Consumer$/);
    await expect(page.getByRole('heading', { name: 'New template' })).toBeFocused();
    await expectFieldValue(page.getByTestId('template-industry'), CONSUMER);
    await expect(page.getByTestId('template-problem')).toHaveCount(0); // (Prompt 58: what stops the save is the bar's line, as page 89 draws it)
    await expect(page.getByTestId('sticky-context')).toHaveText('Enter a template name to continue.');
    await expect(page.getByRole('button', { name: 'Create template' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Save template' })).toHaveCount(0);
    for (const card of ['Template details', 'Brand styling', 'Participant preview']) await expect(page.getByRole('heading', { name: card, level: 3 })).toBeVisible();
    await expect(page.locator('.asset-row')).toContainText('Background image (optional)');
    await expect(page.getByTestId('asset-none')).toHaveText('No image uploaded. The background uses the template colours.');
    await expect(page.locator('.asset-row')).toContainText('1536 × 2048 px · 3:4 portrait');
    await expect(page.locator('.asset-row')).toContainText('PNG, JPEG or WebP · Up to 350 KB');
    await expect(page.getByTestId('brand-caption')).toHaveText('iPhone · 390 × 844 px / Welcome / Standard blue');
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
    // (Prompt 62, Phase 4) The Deloitte brand check of the draft: a red outside the palette needs a look; it informs, and the save goes ahead.
    await expect(page.getByTestId('brand-check')).toContainText(/^Needs a look: /);
    await axe(page, 'Templates, the editor');
    await page.getByRole('button', { name: 'Create template' }).click();
    await expect(page.getByText('Template saved.')).toBeVisible();
    const made = stored(fake).find((row) => row.Title === 'Second look')!;
    expect([made.Industry, made.Status, made.SortOrder, made.Kind, made.ThemeVersion]).toEqual([CONSUMER, 'Active', 2, 'Custom', 1]);
    const theme = JSON.parse(made.ThemeJson);
    expect(theme.primary).toBe('#B4232C');
    expect(theme.assets.background).toContain(`t-${made.AppId.slice(4)}-bg-`);
    expect(Object.keys(theme.assets)).toEqual(['background', 'backgroundFocus']); // (no logo, no welcome picture)
    await expect(page).toHaveURL(new RegExp(`#templates/${made.AppId}$`));
    await expect(page.getByRole('heading', { name: 'Edit Second look', level: 2 })).toBeVisible();
    await expect(page.getByTestId('sticky-context')).toHaveText('No changes to save');
    await expect(page.getByRole('button', { name: 'Revert to saved' })).toBeDisabled();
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
    await expect(dialog).toContainText('Projects that already use this look keep it.');
    await dialog.getByRole('button', { name: 'Delete template' }).click();
    await expect.poll(() => names(page, CONSUMER)).toEqual(['First look']);
    expect(audit(fake).some((line: string) => line.startsWith('Deleted the template "First look (copy)"'))).toBe(true);
  });

  // Prompt 58, Phase 3 (the 11 Dec design, pages 87, 90 and 91).
  test('the overview shows the first three of an industry, the count and a search; View all opens the industry, which the address keeps', async ({ page }) => {
    const fake = await site(me('vsatyadev', 'Satyadev, Vedala Venkata'), 'Super admin');
    for (const n of [1, 2, 3, 4, 5]) option(fake, `tpl-c0000000000${n}`, `Consumer look ${n}`, n);
    option(fake, 'tpl-f00000000001', 'Ledger', 1, { Industry: 'Financial Services' });
    await open(page, fake, '#templates');
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toBeVisible();
    await expect(page.locator('.page-desc')).toHaveText('Create and manage reusable looks for your projects, organized by industry.');
    await expect(page.getByLabel('About templates')).toContainText('Available in Brand customization');
    await expect(page.getByLabel('About templates')).toContainText("Applying a template copies its look to the project. Later template edits don't change existing projects.");
    await expect(page.getByTestId('template-count')).toHaveText('6 templates across 2 industries');
    expect(await names(page, CONSUMER)).toEqual(['Consumer look 1', 'Consumer look 2', 'Consumer look 3']);
    await expect(section(page, CONSUMER).getByTestId('template-total')).toHaveText('5');
    await expect(section(page, CONSUMER).getByTestId('template-all')).toBeVisible();
    await expect(section(page, 'Financial Services').getByTestId('template-all')).toHaveCount(0);
    await expect(section(page, CONSUMER).getByRole('button', { name: 'Add template to Consumer' })).toBeVisible();

    // Search: a name; only the sections with a match, and every match.
    await page.getByLabel('Search templates').fill('look 4');
    await expect(page.getByTestId('template-count')).toHaveText('1 template across 1 industry');
    await expect(page.getByTestId('template-section')).toHaveCount(1);
    expect(await names(page, CONSUMER)).toEqual(['Consumer look 4']);
    await page.getByLabel('Search templates').fill('zebra');
    await expect(page.getByTestId('template-count')).toHaveText('No templates match "zebra"');
    await page.getByLabel('Search templates').fill('');
    await expect(page.getByTestId('template-section')).toHaveCount(6);

    // View all, by keyboard: the industry's page, its heading in focus, all of its cards, its own search and count.
    await section(page, CONSUMER).getByTestId('template-all').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#templates\/industry\/consumer$/);
    await expect(page.getByRole('heading', { name: 'Consumer', level: 2 })).toBeFocused();
    await expect(page.locator('.page-desc')).toHaveText('Browse and manage reusable looks for Consumer projects.');
    await expect(page.getByTestId('template-card')).toHaveCount(5);
    await expect(page.getByTestId('template-count')).toHaveText('5 templates');
    await page.getByLabel('Search Consumer templates').fill('look 2');
    await expect(page.getByTestId('template-card')).toHaveCount(1);
    await expect(page.getByTestId('template-count')).toHaveText('1 template');
    await page.getByLabel('Search Consumer templates').fill('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll').toBe(true);
    await axe(page, 'Templates, one industry');

    // A card's menu works here as on the overview; Edit opens the editor and its way back is this page.
    await menu(page, 'Consumer look 5', 'Move up');
    await expect.poll(() => page.getByTestId('template-card').locator('.tpl__name').allTextContents()).toEqual(['Consumer look 1', 'Consumer look 2', 'Consumer look 3', 'Consumer look 5', 'Consumer look 4']);
    await page.getByRole('button', { name: 'Edit Consumer look 5', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Edit Consumer look 5', level: 2 })).toBeFocused();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Consumer', level: 2 })).toBeVisible();
    await page.getByRole('button', { name: 'Back to templates' }).click();
    await expect(page).toHaveURL(/#templates$/);
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toBeFocused();

    // The address alone opens the industry's page.
    await page.goto(pageUrl('admin.html') + '#templates/industry/financial-services');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Financial Services', level: 2 })).toBeVisible();
    await expect(page.getByTestId('template-card')).toHaveCount(1);
  });

  test('a new template: Cancel leaves without asking; the browser\'s Back from an edited template asks first', async ({ page }) => {
    const fake = await site(me('vsatyadev', 'Satyadev, Vedala Venkata'), 'Super admin');
    option(fake, 'tpl-aaaaaaaaaaaa', 'First look', 1);
    await open(page, fake, '#templates');
    await page.getByRole('button', { name: 'Add template to Consumer' }).click();
    await expect(page.getByRole('heading', { name: 'New template', level: 2 })).toBeFocused();
    await page.getByTestId('template-name').fill('Half made');
    await expect(page.getByTestId('sticky-context')).toHaveText('Unsaved changes');
    await expect(page.getByRole('button', { name: 'Create template' })).toBeEnabled();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toBeFocused();
    expect(stored(fake)).toHaveLength(1);

    await page.getByRole('button', { name: 'Edit First look', exact: true }).click();
    await page.getByTestId('template-name').fill('First look, changed');
    await page.goBack();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('You have changes that are not saved.');
    await dialog.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByTestId('template-name')).toHaveValue('First look, changed');
    await expect(page).toHaveURL(/#templates\/tpl-aaaaaaaaaaaa$/);
    await page.goBack();
    await page.getByRole('dialog').getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page.getByRole('heading', { name: 'Templates', level: 2 })).toBeVisible();
    expect(stored(fake)[0].Title).toBe('First look');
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
