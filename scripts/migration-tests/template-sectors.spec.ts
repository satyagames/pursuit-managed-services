import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { openBrand } from './workspace-support.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { STARTERS, startersToInstall } from '../../migration/src/lib/brand/template-starters.js';
import { INDUSTRIES } from '../../migration/src/lib/schema/industries.js';

// Prompt 57, Phase 3: the Templates tab and the "Use an industry template" dialog with the whole library of 43 (six to eight looks an
// industry, and names as long as "Infrastructure, Transport & Regional Government: Long span" since Prompt 62), in the BUILT admin page against the mocked SharePoint REST. Every
// name is shown whole, nothing scrolls sideways, the keyboard goes through the looks in the order they are shown, and axe finds nothing.

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
const LONGEST = STARTERS.reduce((a, b) => (b.name.length > a.name.length ? b : a)).name;
const byIndustry = (industry: string) => STARTERS.filter((starter) => starter.industry === industry).map((starter) => starter.name);

async function site() {
  const who = me('vsatyadev', 'Satyadev, Vedala Venkata');
  const fake = newFake({ user: who });
  await onSite(fake, async (ds) => {
    await seedPack(ds, samplePack());
    for (const template of startersToInstall([]).add) await ds.createBrandTemplate(template);
  });
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: 'vsatyadev|Super admin', AppId: `${who.Email}|Super admin|global|`, UserKey: who.Email, Role: 'Super admin', ScopeType: 'global', ClientId: '', SessionId: '', Extras: '' });
  return fake;
}

const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};

/** The names that are cut short (an ellipsis, or a line that does not fit its box). */
const cut = (names: Locator) => names.evaluateAll((all) => all.filter((each) => each.scrollWidth > each.clientWidth + 1 || each.scrollHeight > each.clientHeight + 1).map((each) => each.textContent));
/** Whether the element scrolls sideways. */
const sideways = (target: Locator) => target.evaluate((each) => each.scrollWidth > each.clientWidth + 1);
/** The cards that reach outside their list's box, or lie over another card. */
const astray = (cards: Locator) => cards.evaluateAll((all) => {
  const boxes = all.map((each) => each.getBoundingClientRect());
  const outer = all[0].parentElement!.closest('ul, section, div')!.getBoundingClientRect();
  const out: string[] = [];
  boxes.forEach((box, at) => {
    if (box.left < outer.left - 1 || box.right > outer.right + 1) out.push(`${all[at].textContent} outside`);
    boxes.forEach((other, next) => { if (next > at && box.left < other.right - 1 && other.left < box.right - 1 && box.top < other.bottom - 1 && other.top < box.bottom - 1) out.push(`${at} over ${next}`); });
  });
  return out;
});
/** Presses Tab `times` times and says, each time, which of `cards` holds the focus (-1 for none). */
async function tabThrough(page: Page, cards: Locator, times: number) {
  const seen: number[] = [];
  for (let at = 0; at < times; at += 1) {
    await page.keyboard.press('Tab');
    seen.push(await cards.evaluateAll((all) => all.findIndex((each) => each.contains(document.activeElement))));
  }
  return seen.filter((at, index) => at >= 0 && at !== seen[index - 1]);
}

test.describe('the 43 looks on the Templates tab and in the dialog (Prompt 57)', () => {
  for (const [width, height] of [[1440, 900], [1024, 768], [768, 1024]]) {
    test(`the Templates tab at ${width} px: six to eight looks an industry, every name whole, nothing sideways, the keyboard in order, axe`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const fake = await site();
      await serveSharePoint(page, fake);
      await page.goto(`${pageUrl('admin.html')}#templates`);
      await expect(page.getByTestId('template-section')).toHaveCount(6);
      // (Prompt 58, the 11 Dec design, pages 87 and 91: the overview shows an industry's first three looks; all of them are on the industry's own
      // page, behind View all. What was checked on the overview for every look is checked there, for every look as before.)
      for (const industry of INDUSTRIES) {
        const section = page.getByTestId('template-section').filter({ has: page.getByRole('heading', { name: industry, exact: true }) });
        await expect(section.getByTestId('template-card').locator('.tpl__name')).toHaveText(byIndustry(industry).slice(0, 3));
        expect(await cut(section.locator('.tpl__name')), `${industry}: a name cut short`).toEqual([]);
        expect(await astray(section.getByTestId('template-card')), industry).toEqual([]);
      }
      expect(await sideways(page.locator('html')), 'the page scrolls sideways').toBe(false);
      await axe(page, `the Templates tab at ${width}`);
      let longest = false;
      for (const industry of INDUSTRIES) {
        await page.getByTestId('template-section').filter({ has: page.getByRole('heading', { name: industry, exact: true }) }).getByTestId('template-all').click();
        await expect(page.getByRole('heading', { name: industry, level: 2 })).toBeFocused();
        const cards = page.getByTestId('template-card');
        await expect(cards.locator('.tpl__name')).toHaveText(byIndustry(industry));
        expect(await cut(cards.locator('.tpl__name')), `${industry}: a name cut short`).toEqual([]);
        expect(await astray(cards), industry).toEqual([]);
        // (Prompt 62, Phase 4) Each card carries the Deloitte brand check, a mark and words; every starter look matches.
        await expect(cards.getByTestId('brand-check')).toHaveText(byIndustry(industry).map(() => 'Matches the Deloitte brand'));
        longest ||= await page.getByText(LONGEST, { exact: true }).isVisible();
        expect(await sideways(page.locator('html')), `${industry}: the page scrolls sideways`).toBe(false);
        if (industry === INDUSTRIES[0]) {
          await cards.first().locator('a, button').first().focus();
          await page.keyboard.press('Shift+Tab');
          expect(await tabThrough(page, cards, 16)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); // (two stops a card: Edit and its menu)
          await axe(page, `one industry's page at ${width}`);
          if (process.env.PMS_SHOOT) await page.screenshot({ path: `${process.env.PMS_SHOOT}/templates-industry-${width}.png`, fullPage: true });
        }
        await page.getByRole('button', { name: 'Back to templates' }).click();
      }
      expect(longest, 'the longest name is shown whole on its industry\'s page').toBe(true);
      if (process.env.PMS_SHOOT) await page.screenshot({ path: `${process.env.PMS_SHOOT}/templates-${width}.png`, fullPage: true });
    });
  }

  for (const [width, height] of [[1280, 800], [768, 1024]]) {
    test(`the dialog at ${width} px: eight Consumer looks, every name whole, nothing sideways, the keyboard in order, the buttons in reach, axe`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const fake: Fake = await site();
      await serveSharePoint(page, fake);
      await page.goto(`${pageUrl('admin.html')}#clients`);
      await openBrand(page, 'Kroger');
      await page.getByRole('button', { name: 'Use industry template' }).click();
      const dialog = page.getByTestId('use-template');
      // (Prompt 58, the 11 Dec design, page 38: the industries and the looks are two groups of radio cards, so the keyboard reaches a group with
      // Tab and moves through it with the arrows; a look is applied from the review, the dialog's third step.)
      const industryCard = (industry: string) => dialog.locator('label.use__ind').filter({ has: page.getByRole('radio', { name: industry, exact: true }) });
      const noSideways = async () => {
        for (const part of await dialog.locator('*').evaluateAll((all) => all.filter((each) => each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).overflowX !== 'visible' && getComputedStyle(each).overflowX !== 'hidden').map((each) => each.className))) expect(part, 'a part of the dialog scrolls sideways').toBe('');
        expect(await sideways(page.locator('html')), 'the page scrolls sideways').toBe(false);
      };
      for (const industry of INDUSTRIES) {
        await industryCard(industry).click();
        const cards = dialog.locator('.use__card');
        await expect(cards).toHaveCount(byIndustry(industry).length);
        await expect(dialog.locator('.use__name')).toHaveText(byIndustry(industry).map((name) => new RegExp(`^${name}`)));
        expect(await cut(dialog.locator('.use__name')), `${industry}: a name cut short`).toEqual([]);
        expect(await astray(cards), industry).toEqual([]);
      }
      await industryCard('Consumer').click();
      const cards = dialog.locator('.use__card');
      const held = () => cards.evaluateAll((all) => all.findIndex((each) => each.contains(document.activeElement)));
      await page.keyboard.press('Tab');
      const order = [await held()];
      for (let at = 1; at < 8; at += 1) { await page.keyboard.press('ArrowRight'); order.push(await held()); }
      expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      await expect(dialog.getByRole('radio', { name: 'Consumer Products: Shelf line' })).toBeChecked();
      await noSideways();
      const use = dialog.getByRole('button', { name: 'Use this template' });
      await use.scrollIntoViewIfNeeded();
      await expect(use).toBeInViewport({ ratio: 1 });
      await expect(use).toBeEnabled();
      await axe(page, `the dialog at ${width}`);
      if (process.env.PMS_SHOOT) await page.screenshot({ path: `${process.env.PMS_SHOOT}/dialog-${width}.png` });
      await use.click();
      await expect(dialog.getByTestId('use-preview')).toContainText('Consumer Products: Shelf line');
      await noSideways();
      const applyButton = dialog.getByRole('button', { name: 'Apply template' });
      await applyButton.scrollIntoViewIfNeeded();
      await expect(applyButton).toBeInViewport({ ratio: 1 });
      await axe(page, `the dialog's review at ${width}`);
      if (process.env.PMS_SHOOT) await page.screenshot({ path: `${process.env.PMS_SHOOT}/dialog-review-${width}.png` });
    });
  }
});
