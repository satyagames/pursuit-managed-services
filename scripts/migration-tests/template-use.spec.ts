import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { makeImage } from './brand-images.js';
import { brandPart, openBrand } from './workspace-support.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { STARTERS, starterTemplate } from '../../migration/src/lib/brand/template-starters.js';
import { slotSpec } from '../../migration/src/lib/brand/asset-specs.js';
import { artLookOf, draftFromTemplate } from '../../migration/src/lib/brand/brand-studio.js';
import { SCRIM_ALPHA, worstTextContrast } from '../../migration/src/lib/brand/scrim.js';
import { painterSource } from '../shoot-templates.js';

// Prompt 54, Phase 4: using an industry template on a client's brand, in the BUILT admin and participant pages, signed in as a person of the
// lists, against the mocked SharePoint REST. A Producer uses a starter look and saves: the client's colours and background change, the
// background is a new file named for the client, the template and a second client are as they were, and the participant page shows it. The
// dialog's states; the line that says where the look started; who has the button. And the drawn backgrounds (43 since Prompt 57), painted in a real browser.

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
const FRESH = STARTERS.find((starter) => starter.key === 'consumer-fresh-green')!;
const today = '2026-12-10';

async function site(who: ReturnType<typeof me>, kind: string, place: Record<string, string> = {}, { starters = true, live = false } = {}) {
  const fake = newFake({ user: who });
  await onSite(fake, async (ds) => {
    await seedPack(ds, samplePack());
    if (starters) for (const starter of STARTERS.filter((each) => each.industry === 'Consumer')) await ds.createBrandTemplate(starterTemplate(starter, 1 + STARTERS.indexOf(starter)));
    if (live) await ds.activateClient('c-kroger', today);
  });
  const name = who.Email.split('@')[0];
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: `${name}|${kind}`, AppId: `${who.Email}|${kind}|${place.ClientId ? 'client' : 'global'}|${place.ClientId ?? ''}`, UserKey: who.Email, Role: kind, ScopeType: place.ClientId ? 'client' : 'global', ClientId: '', SessionId: '', Extras: '', ...place });
  return fake;
}
const producer = () => site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', { ClientId: 'c-kroger' }, { live: true });

async function openKrogerBrand(page: Page, fake: Fake) {
  const served = await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}#clients`);
  await openBrand(page, 'Kroger');
  return served;
}

const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};

const dialog = (page: Page) => page.getByTestId('use-template');
// Prompt 58 (the 11 Dec design, page 38): the industries and the looks are radio cards, and a look is applied in two presses: "Use this
// template" opens the review (the preview, the checks, Replace background), "Apply template" fills the draft.
const industryRadio = (page: Page, name: string) => dialog(page).getByRole('radio', { name, exact: true });
const industryCard = (page: Page, name: string) => dialog(page).locator('label.use__ind').filter({ has: page.getByRole('radio', { name, exact: true }) });
async function review(page: Page, look: string) {
  await dialog(page).getByTestId(look).click();
  await dialog(page).getByRole('button', { name: 'Use this template' }).click();
  await expect(dialog(page).getByRole('heading', { name: 'Review & apply' })).toBeFocused();
}
const apply = (page: Page) => dialog(page).getByRole('button', { name: 'Apply template' }).click();
const themeOf = (fake: Fake, id: string) => JSON.parse(fake.item('clients', id).ThemeJson || '{}');
const rows = (fake: Fake, list: string): Record<string, any>[] => (fake.exportState().lists as Record<string, Record<string, any>[]>)[list] ?? [];
const files = (fake: Fake) => (fake.exportState().files as [string, { type: string; base64: string }][]).map(([path, file]) => ({ name: path.split('/').pop()!, bytes: Buffer.from(file.base64, 'base64').length }));

test.describe('using an industry template', () => {
  test('a Producer uses a Consumer look and saves: the client takes its colours and a background file of its own; the participant page shows it; nothing else changes', async ({ page, browser }) => {
    test.slow(); // (each use paints or copies a 1536 x 2048 picture and each save stores it)
    const fake = await producer();
    const before = { dominos: structuredClone(fake.item('clients', 'c-dominos')), template: structuredClone(fake.item('brandtemplates', 'tpl-consumer-fresh-green')), version: fake.item('clients', 'c-kroger').ThemeVersion ?? 0 };
    await openKrogerBrand(page, fake);

    // The Producer's Brand: the two copy buttons work; the colours and pictures cannot be changed by hand.
    await expect(page.getByTestId('apply-only')).toContainText('by using an industry template or by copying another client\'s brand');
    await expect(page.getByTestId('view-only')).toHaveCount(0);
    await expect(page.locator('.asset-row input[type="file"]').first()).toBeDisabled();
    await brandPart(page, 'Appearance');
    await expect(page.getByLabel('Primary', { exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Copy brand from another client' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Save brand' })).toBeDisabled();
    await expect(page.getByTestId('started-from')).toHaveCount(0);
    // (Prompt 56, Phase 3; design page 35: the buttons are in the section's head. A Producer has the two that copy, in the design's order, and no Reset.)
    await expect(page.getByTestId('brand-head-actions').getByRole('button')).toHaveText(['Copy brand from another client', 'Use industry template']);
    await expect(page.getByTestId('brand-head-actions').getByRole('button', { name: 'Use industry template' })).toBeEnabled();

    await page.getByRole('button', { name: 'Use industry template' }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('heading', { name: 'Choose an industry template for Kroger' })).toBeVisible();
    await expect(industryRadio(page, 'Consumer')).toBeChecked(); // (Kroger has no industry: the first)
    await expect(dialog(page).getByRole('radiogroup', { name: 'Industry' }).getByRole('radio')).toHaveCount(6);
    await expect(dialog(page).locator('.use__step')).toHaveText(['1Choose industry', '2Choose a look', '3Review & apply']);
    await expect(dialog(page).locator('.use__step[aria-current="step"]')).toHaveText('1Choose industry');
    await expect(dialog(page)).toContainText("Fills Kroger's colours, logo plate and background from a proven industry look. You can still customize everything later.");
    await expect(dialog(page).locator('.use__card')).toHaveCount(8); // (Consumer: three generic looks and, since Prompt 57, its five sector looks)
    await expect(dialog(page).getByRole('button', { name: 'Use this template' })).toBeDisabled();
    await dialog(page).getByTestId('use-fresh-green').click();
    await expect(dialog(page).getByRole('radio', { name: 'Fresh Green' })).toBeChecked();
    await expect(dialog(page).locator('.use__step[aria-current="step"]')).toHaveText('2Choose a look');
    await dialog(page).getByRole('button', { name: 'Use this template' }).click();
    await expect(dialog(page).getByRole('heading', { name: 'Review & apply' })).toBeFocused();
    await expect(dialog(page).locator('.use__step[aria-current="step"]')).toHaveText('3Review & apply');
    await expect(dialog(page).getByTestId('use-summary')).toContainText('Colours');
    // Back keeps the choice and returns the focus to it.
    await dialog(page).getByRole('button', { name: 'Back', exact: true }).click();
    await expect(dialog(page).getByRole('radio', { name: 'Fresh Green' })).toBeFocused();
    await dialog(page).getByRole('button', { name: 'Use this template' }).click();
    await expect(dialog(page).getByTestId('use-preview')).toBeVisible();
    await expect(dialog(page).getByTestId('use-checks')).toHaveText(/contrast checks pass\.$/);
    await expect(dialog(page).frameLocator('iframe[data-device]').getByText('Welcome to the Kroger experience.')).toBeVisible(); // (the client's own words and name)
    await axe(page, 'Use an industry template, a look chosen');
    await apply(page);
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText('Template applied. Save to keep it.')).toBeVisible();
    expect(fake.item('clients', 'c-kroger').ThemeVersion ?? 0, 'nothing is saved until Save').toBe(before.version);
    await expect(page.getByTestId('started-from')).toHaveText('Started from: Fresh Green (Consumer)');
    await expect(page.getByRole('button', { name: 'Change template' })).toBeVisible();
    await expect(page.getByTestId('brand-head-actions').getByTestId('started-from'), 'kept beyond the design, under the head\'s line').toBeVisible();

    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    const stored = fake.item('clients', 'c-kroger');
    const theme = themeOf(fake, 'c-kroger');
    expect(stored.ThemeVersion).toBe(before.version + 1);
    expect([theme.primary, theme.accent]).toEqual([FRESH.primary, FRESH.accent]);
    expect(theme.source).toMatchObject({ templateId: 'tpl-consumer-fresh-green', name: 'Fresh Green', industry: 'Consumer' });
    expect(theme.assets.background, 'a file of the client\'s own, named for its slug').toMatch(/\/kroger-background-[0-9a-f]{10}\.jpg$/);
    const picture = files(fake).find((file) => theme.assets.background.endsWith(`/${file.name}`))!;
    expect(picture.bytes).toBeGreaterThan(5_000);
    expect(picture.bytes).toBeLessThanOrEqual(slotSpec('background').maxBytes);
    expect(fake.item('brandtemplates', 'tpl-consumer-fresh-green'), 'the template is untouched').toEqual(before.template);
    expect(fake.item('clients', 'c-dominos'), 'a second client is untouched').toEqual(before.dominos);
    expect(stored.Title).toBe('Kroger');
    expect(rows(fake, 'auditlog').map((row) => row.Detail)).toContain('Applied the template "Fresh Green" (Consumer) to Kroger');

    // The participant page of the live client: the look's page tone and the background picture.
    const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const guestPage = await guest.newPage();
    const served = await serveSharePoint(guestPage, fake);
    await guestPage.goto(pageUrl('index.html'));
    await expect.poll(() => guestPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-mid').trim().toUpperCase())).toBe(FRESH.primary);
    await expect.poll(() => served.pictures.some((path) => /\/kroger-background-[0-9a-f]{10}\.jpg$/.test(path)), 'the page asked for the background').toBe(true);
    await guest.close();

    // Opened again: the line is read from the client, the look is marked Current, and the button offers a change.
    await page.reload(); // (the address keeps the client and its Brand view)
    await expect(page.locator('#brand-title')).toHaveText('Brand customization');
    await expect(page.getByTestId('started-from')).toHaveText('Started from: Fresh Green (Consumer)');
    await page.getByRole('button', { name: 'Change template' }).click();
    await expect(dialog(page).getByTestId('use-started')).toHaveText('Started from: Fresh Green (Consumer)');
    await expect(dialog(page).getByTestId('use-fresh-green')).toContainText('Current');
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'Change template' })).toBeFocused();
  });

  test('a look with a picture: the client gets a copy of it as a new file, and the template\'s file stays', async ({ page }) => {
    test.slow(); // (each use paints or copies a 1536 x 2048 picture and each save stores it)
    const fake = await site(me('pulmathur', 'Mathur, Pulkit'), 'Admin', {}, { starters: false });
    await serveSharePoint(page, fake);
    await page.goto(`${pageUrl('admin.html')}#templates/new?industry=${encodeURIComponent('Financial Services')}`);
    await page.getByTestId('template-name').fill('Harbour');
    await page.locator('.asset-row input[type="file"]').setInputFiles({ name: 'back.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, { width: 1536, height: 2048, type: 'image/jpeg', paint: 'photo' }) });
    await page.getByRole('button', { name: 'Use this picture' }).click();
    await expect(page.locator('.asset-row')).toContainText('Not saved yet');
    await page.getByRole('button', { name: 'Create template' }).click();
    await expect(page.getByText('Template saved.')).toBeVisible();
    const source = JSON.parse(rows(fake, 'brandtemplates')[0].ThemeJson).assets.background as string;
    fake.item('clients', 'c-kroger').Industry = 'Financial Services';

    await page.goto(`${pageUrl('admin.html')}#clients`);
    await page.reload();
    await openBrand(page, 'Kroger');
    await page.getByRole('button', { name: 'Use industry template' }).click();
    await expect(industryRadio(page, 'Financial Services')).toBeChecked(); // (the client's own industry)
    await industryCard(page, 'Consumer').click();
    await expect(dialog(page).getByTestId('use-empty')).toHaveText('No templates yet for Consumer. Choose another industry.');
    await industryCard(page, 'Financial Services').click();
    await review(page, 'use-harbour');
    await apply(page);
    await expect(page.getByText('Template applied. Save to keep it.')).toBeVisible();
    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    const copy = themeOf(fake, 'c-kroger').assets.background as string;
    expect(copy).toMatch(/\/kroger-background-[0-9a-f]{10}\.(jpg|webp)$/);
    expect(copy).not.toBe(source);
    const names = files(fake).map((file) => file.name);
    expect(names).toContain(source.split('/').pop());
    expect(names).toContain(copy.split('/').pop());

    // A colour changed by hand afterwards (an Admin may): the line says so. The template deleted: the line says that too, and the client keeps its look.
    await brandPart(page, 'Appearance');
    await page.getByLabel('Primary', { exact: true }).fill('#5B3A99');
    await page.getByLabel('Primary', { exact: true }).press('Tab');
    await expect(page.getByTestId('started-from')).toHaveText('Started from: Harbour (Financial Services), customised since');
    // (Prompt 62, decision 5) The client's own colour: the Deloitte brand check says a mixed brand, as information, and the save goes ahead.
    await expect(page.getByTestId('brand-check')).toHaveText('Mixed brand: Its page colour, #5B3A99, is not a Deloitte brand colour.');
    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    await onSite(fake, async (ds) => { await ds.deleteBrandTemplate((await ds.listBrandTemplates())[0].id); });
    await page.reload(); // (the address keeps the client and its Brand view)
    await expect(page.locator('#brand-title')).toHaveText('Brand customization');
    await expect(page.getByTestId('started-from')).toHaveText('Started from: Harbour (Financial Services), customised since (template no longer available)');
    expect(themeOf(fake, 'c-kroger').primary).toBe('#5B3A99');
  });

  test('the dialog with no templates, and when they cannot be read', async ({ page }) => {
    const fake = await site(me('mohammadahussain', 'Hussain, Mohammad Afrid'), 'Designer', { ClientId: 'c-kroger' }, { starters: false });
    await openKrogerBrand(page, fake);
    await expect(page.getByTestId('apply-only')).toHaveCount(0); // (a Designer edits by hand as well)
    // (Prompt 56, Phase 3; design pages 34 and 35: a Designer has all three in the head, in the design's order; Reset is off on a standard look.)
    await expect(page.getByTestId('brand-head-actions').getByRole('button')).toHaveText(['Reset to standard blue', 'Copy brand from another client', 'Use industry template']);
    await expect(page.getByRole('button', { name: 'Reset to standard blue' })).toBeDisabled();
    await expect(page.getByTestId('brand-head-line')).toHaveText('Copy an existing brand instead of uploading assets one at a time.');
    await page.getByRole('button', { name: 'Use industry template' }).click();
    await expect(dialog(page).getByTestId('use-none')).toHaveText('There are no templates yet. A Super admin or an Admin adds them on the Templates tab.');
    await expect(dialog(page).getByRole('button', { name: 'Use this template' })).toBeDisabled();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    fake.failNext({ status: 500, times: Infinity, when: (entry: { path: string }) => /BrandTemplates/.test(decodeURIComponent(entry.path)) });
    await page.getByRole('button', { name: 'Use industry template' }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await expect(dialog(page).locator('.use__card')).toHaveCount(0);
  });

  test('a look with no background keeps the client\'s own, in words, unless Replace background is chosen', async ({ page }) => {
    test.slow(); // (each use paints or copies a 1536 x 2048 picture and each save stores it)
    const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', { ClientId: 'c-kroger' }, { starters: false });
    await onSite(fake, async (ds) => {
      await ds.createBrandTemplate({ id: 'tpl-plain', name: 'Plain', industry: 'Consumer', status: 'Active', order: 1, kind: 'Custom', starterKey: '', themeVersion: 1, theme: { primary: '#14634A', accent: null, assets: { background: null } } });
      await ds.createBrandTemplate(starterTemplate(FRESH, 2));
    });
    await openKrogerBrand(page, fake);
    await page.getByRole('button', { name: 'Use industry template' }).click();
    await review(page, 'use-fresh-green');
    await apply(page);
    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    const own = themeOf(fake, 'c-kroger').assets.background as string;

    await page.getByRole('button', { name: 'Change template' }).click();
    await review(page, 'use-plain');
    await expect(dialog(page).getByTestId('use-keeps')).toHaveText('This look has no background picture, so Kroger\'s own background stays.');
    await apply(page);
    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    expect([themeOf(fake, 'c-kroger').primary, themeOf(fake, 'c-kroger').assets.background]).toEqual(['#14634A', own]);
    await expect(page.getByTestId('started-from')).toHaveText('Started from: Plain (Consumer)');

    await page.getByRole('button', { name: 'Change template' }).click();
    await review(page, 'use-fresh-green');
    await apply(page);
    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    await page.getByRole('button', { name: 'Change template' }).click();
    await review(page, 'use-plain');
    await dialog(page).getByRole('checkbox', { name: /Replace background/ }).check();
    await expect(dialog(page).getByTestId('use-summary')).toContainText("Kroger's background picture is taken off");
    await apply(page);
    await page.getByRole('button', { name: 'Save brand' }).click();
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    expect(themeOf(fake, 'c-kroger').assets.background ?? null).toBeNull();
  });
});

test('the starter backgrounds, painted in a browser at the background\'s size: each a real picture under the size limit, and the words over it readable', async ({ page }) => {
  // The painter is two files since Prompt 57 (the sector looks' scenes): scripts/shoot-templates.js makes one source of them for a browser.
  const source = await painterSource();
  const spec = slotSpec('background');
  const looks = STARTERS.map((starter) => ({ name: starter.name, ...artLookOf(draftFromTemplate(starterTemplate(starter, 1))) }));
  await page.goto('about:blank');
  const sizes = await page.evaluate(async ({ source, looks, width, height }) => {
    const { paintArt } = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`);
    const out: [string, number, number, string][] = [];
    for (const look of looks) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      paintArt(ctx, width, height, look);
      const blob = await new Promise<Blob | null>((done) => { canvas.toBlob(done, 'image/jpeg', 0.86); });
      const pixels = ctx.getImageData(0, 0, width, height).data;
      const colours = new Set<number>();
      let brightest = 0;
      for (let at = 0; at < pixels.length; at += 4) {
        const colour = (pixels[at] << 16) | (pixels[at + 1] << 8) | pixels[at + 2];
        if (at % (4 * 997) === 0) colours.add(colour);
        if (pixels[at] + pixels[at + 1] + pixels[at + 2] > ((brightest >> 16) & 255) + ((brightest >> 8) & 255) + (brightest & 255)) brightest = colour;
      }
      out.push([look.name, blob?.size ?? 0, colours.size, `#${brightest.toString(16).padStart(6, '0')}`]);
    }
    return out;
  }, { source, looks, width: spec.width, height: spec.height });
  expect(sizes).toHaveLength(43); // (18 until Prompt 57: the owner added the 25 sector looks)
  for (const [name, bytes, colours, brightest] of sizes) {
    expect(bytes, `${name}: under the limit`).toBeLessThanOrEqual(spec.maxBytes);
    expect(bytes, `${name}: a picture`).toBeGreaterThan(5_000);
    expect(colours, `${name}: not one flat colour`).toBeGreaterThan(20);
    // The page lays its dark layer over the picture: the words over the picture's brightest point still pass.
    expect(worstTextContrast(SCRIM_ALPHA, { photo: brightest }), `${name}: words over ${brightest}`).toBeGreaterThanOrEqual(4.5);
  }
});
