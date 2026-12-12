import { test, expect, type Page } from '@playwright/test';
import { axeCheck, describeFindings } from './a11y-support.js';
import { VERSION } from '../../migration/src/lib/schema/pms-schema.js';
import { newFake, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { answerSetup } from './setup-ask.js'; // (Prompt 56, Phase 6: Setup asks on the page's own dialog, not the browser's)

// Prompt 54, Phase 5: Setup's Starter templates, in the built page on the mocked SharePoint. Check reads and lists what Install would add; Install
// adds the 18 looks and says so; the Overview's Templates line and the rail's word follow; a second Install adds nothing and writes nothing. A site
// of version 10 is brought to 11 by Show the plan and Create, and the starters follow the Create while its box is ticked, not when it is not. The
// card passes axe. The words are the page's.

const withAdmin = (fake: Fake) => { fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: 'x'.repeat(64) }); return fake; };
const card = (page: Page) => page.getByRole('region', { name: 'Starter templates (optional)' });
const templateWrites = (fake: Fake) => fake.writes().filter((entry: { list: string | null }) => entry.list === 'brandtemplates').length;

async function openSetup(page: Page, fake: Fake) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('Check lists the 18 looks and writes nothing; Install adds them; the Overview and the rail say so; a second Install adds nothing', async ({ page }) => {
  const fake = withAdmin(newFake());
  await openSetup(page, fake);
  const overview = page.getByRole('region', { name: 'Overview' });
  await expect(overview.getByTestId('overview-templates')).toHaveText('Not read yet: press Check under Starter templates.');

  fake.reset();
  await card(page).getByTestId('starters-check').click();
  await expect(card(page).getByTestId('starters-status')).toHaveText('18 looks, 18 new: Install would add 18 starter looks. Nothing was changed.');
  await expect(card(page).getByTestId('starters-missing').getByRole('listitem')).toHaveCount(18);
  await expect(card(page).getByTestId('starters-missing')).toContainText('Consumer: Fresh Green');
  expect(fake.writes()).toEqual([]);
  await expect(overview.getByTestId('overview-templates')).toHaveText('0 of 18 starter looks present, 0 custom');
  expect(describeFindings((await axeCheck(page, 'setup starter templates')).findings)).toBe('');

  await card(page).getByTestId('starters-install').click();
  await expect(card(page).getByTestId('starters-status')).toHaveText('18 looks, 18 new: 18 starter looks added.');
  expect(templateWrites(fake)).toBe(18);
  await expect(overview.getByTestId('overview-templates')).toHaveText('18 starter looks present, 0 custom');
  await expect(page.getByRole('navigation', { name: 'Setup areas' })).toContainText(/Starter templates\s*Ready/);

  fake.reset();
  await card(page).getByTestId('starters-install').click();
  await expect(card(page).getByTestId('starters-status')).toHaveText('18 looks, 0 new: every starter look is here already. Nothing was changed.');
  expect(fake.writes()).toEqual([]);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sideways).toBeLessThanOrEqual(0);
});

for (const ticked of [true, false]) {
  test(`a site of version 10: Create makes the templates list and raises the version; the starters ${ticked ? 'follow it' : 'do not follow it when the box is unticked'}`, async ({ page }) => {
    const fake = withAdmin(newFake({ without: ['brandtemplates'], schemaVersion: 10 }));
    await openSetup(page, fake);
    const lists = page.getByRole('region', { name: 'Lists', exact: true });
    await card(page).getByTestId('starters-check').click();
    await expect(card(page).getByTestId('starters-status')).toContainText('is not made yet: Show the plan, then Create (Lists). Nothing was changed.');

    await lists.getByRole('button', { name: 'Show the plan' }).click();
    await expect(lists.getByTestId('plan-status')).toHaveText('Nothing on the site was changed.');
    await expect(lists.getByTestId('create-starters')).toBeChecked();
    if (!ticked) await lists.getByTestId('create-starters').uncheck();
    await lists.getByRole('button', { name: 'Create', exact: true }).click();
    await answerSetup(page, true);
    await expect(lists.getByTestId('ready-status')).toHaveText(`Raised the lists from version 10 to version ${VERSION}.`);
    if (ticked) {
      await expect(lists.getByTestId('create-starters-status')).toHaveText('Starter templates: 18 looks, 18 new: 18 starter looks added.');
      expect(fake.exportState().lists.brandtemplates).toHaveLength(18);
      await expect(page.getByTestId('overview-templates')).toHaveText('18 starter looks present, 0 custom');
    } else {
      await expect(lists.getByTestId('create-starters-status')).toHaveCount(0);
      expect(fake.exportState().lists.brandtemplates).toHaveLength(0);
    }
  });
}
