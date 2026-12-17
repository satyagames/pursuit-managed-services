import { test, expect, type Page } from '@playwright/test';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { open, settled, site } from './explain-support.js';
import { onSite } from './sharepoint.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { pickTodaySession, plannedSession } from './today-support.js';
import { brandPart, openWorkspace } from './workspace-support.js';

// Prompt 52, Phase 8: the v2 design's pages beside the page as built, at the design's 1,360 px. Each screen page of the designer's PDF (rendered
// first with `node scripts/render-pdf-pages.js docs/design/PMS-Admin-v2-designs.pdf test-results/design-compare/pdf --scale 1`) is copied to
// test-results/design-compare/pNN-design.png and the built admin page's matching screen is saved as pNN-page.png; `node
// scripts/design-compare-sheet.js` then sets each pair side by side in docs/design/REFACTOR-52-compare/. It asserts only that each screen opened.
// The BUILT admin page on the mocked SharePoint (explain-support.ts), signed in as a Super admin; what differs, and why, is in docs/REFACTOR-52.md.
// (Prompt 45's version compared the 21-page PMS-Admin-Updated-designs.pdf; its record is docs/REFACTOR-45.md.)

// (Prompt 56, Phase 7: with PMS_DESIGN_SET=v3 the same screens are set beside the Dec 11 set, docs/design/PMS-Admin-v3-designs.pdf, whose pages
// from 4 on are one later, the profile dropdown being its page 4; the pairs go to test-results/design-compare-56/ under the v3 page's number.
// The screens that set draws anew are design-compare-56.spec.ts's.)
const V3 = process.env.PMS_DESIGN_SET === 'v3';
const folder = V3 ? 'design-compare-56' : 'design-compare';
const out = fileURLToPath(new URL(`../../test-results/${folder}/`, import.meta.url));
const pdf = fileURLToPath(new URL(`../../test-results/${folder}/pdf/`, import.meta.url));
const SIZE = { width: 1360, height: 900 } as const;

async function pair(page: Page, v2Number: number, { full = true } = {}) {
  const name = String(V3 && v2Number >= 4 ? v2Number + 1 : v2Number).padStart(2, '0');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250); // (a drawer's or dialog's entrance)
  // (A whole-page picture is taken from the top, with no toast left from an earlier step: the bar sticks where the page was scrolled to, and a
  // toast belongs to the step before. Neither is on the design's page.)
  if (full) await page.evaluate(() => { window.scrollTo(0, 0); for (const element of document.querySelectorAll('*')) if (element.scrollTop) element.scrollTop = 0; });
  await page.screenshot({ path: `${out}p${name}-page.png`, fullPage: full, style: full ? '.toast { visibility: hidden !important; }' : undefined });
  await copyFile(`${pdf}PMS-Admin-${V3 ? 'v3' : 'v2'}-designs-p${name}.png`, `${out}p${name}-design.png`).catch(() => {});
}

const close = async (page: Page) => { await page.keyboard.press('Escape'); await expect(page.locator('dialog[open], [role="dialog"]')).toHaveCount(0); };

test.beforeAll(async () => { await mkdir(out, { recursive: true }); });
test.beforeEach(async ({ page }) => { await page.setViewportSize(SIZE); });

test('Today (pages 3 to 10)', async ({ page, context, browserName }) => {
  test.setTimeout(90_000);
  // (Chromium's clipboard permissions, so that Copy link says it copied, as page 6 draws it. WebKit knows no clipboard-write permission: there the
  // page's copy may fail and say so, and a toast still shows.)
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const built = await site();
  const today = localDate();
  const day = (offset: number) => localDate(new Date(Date.now() + offset * 86_400_000));
  // Kroger live today (page 3), Domino's ready with warnings at 11:00 (page 4) and blocked, with no activity, at 14:00 (page 5); Domino's again
  // tomorrow (page 8); nothing the day after (page 9); Kroger's visit on 11 Oct 2026 has ended (page 10).
  await onSite(built.fake, async (ds) => {
    await ds.endSession(built.sessionId); // (the visit of 11 Oct 2026 ran and was ended, as page 10 draws it; a past day never ended is "Not held", Prompt 68)
    await ds.planSession({ ...plannedSession('c-kroger', 'kroger', today), startTime: '09:30', endTime: '10:00', title: 'Store leadership Q&A' });
    await ds.activateClient('c-kroger', today);
    await ds.planSession({ ...plannedSession('c-dominos', 'dominos', today), id: `dominos-${today}-1100`, startTime: '11:00', endTime: '11:45', title: 'Innovation walkthrough' });
    await ds.planSession({ ...plannedSession('c-dominos', 'dominos', today), id: `dominos-${today}-1400`, startTime: '14:00', endTime: '14:30', title: 'Regional briefing', sectionIds: [] });
    // (Prompt 52, Phase 3: a planned session takes its copy of the template whatever it was given; the blocked one lists none of it.)
    await ds.updateSession(`dominos-${today}-1400`, { sectionIds: [] });
    await ds.planSession({ ...plannedSession('c-dominos', 'dominos', day(1)), startTime: '10:00', endTime: '11:00', title: 'Follow-up session' });
  });
  await open(page, built, 'today');
  await settled(page);
  await expect(page.locator('section.selected')).toContainText('This session is live');
  await pair(page, 3);
  await page.getByRole('button', { name: /^Copy link/ }).first().click();
  await expect(page.locator('.toast')).toBeVisible();
  await pair(page, 6, { full: false });
  await page.getByTestId('show-qr').click();
  await expect(page.getByTestId('qr-dialog')).toBeVisible();
  await pair(page, 7, { full: false });
  await page.getByTestId('qr-dialog').getByRole('button', { name: 'Done' }).click();
  await pickTodaySession(page, `dominos-${today}-1100`);
  await expect(page.getByTestId('readiness-summary')).toContainText(/^(Ready|Launch)/);
  await settled(page);
  await pair(page, 4);
  await pickTodaySession(page, `dominos-${today}-1400`);
  await expect(page.getByTestId('readiness-summary')).toContainText('Launch blocked');
  await pair(page, 5);
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.locator('section.selected')).toContainText('Scheduled');
  await pair(page, 8);
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByText('No sessions scheduled')).toBeVisible();
  await pair(page, 9);
  await page.evaluate((id) => { window.location.hash = `#today?session=${id}`; }, built.sessionId);
  await page.reload();
  await settled(page);
  await expect(page.locator('section.selected')).toContainText('This session has ended');
  await pair(page, 10);
});

test('Clients, empty (page 12)', async ({ page }) => {
  const built = await site();
  built.fake.lists.get('clients')!.length = 0;
  await open(page, built, 'clients');
  await settled(page);
  await expect(page.getByText('No clients yet')).toBeVisible();
  await pair(page, 12);
});

test('Clients and the client drawers (pages 13 to 15)', async ({ page }) => {
  await open(page, await site(), 'clients');
  await settled(page);
  await expect(page.locator('tr.client-row').first()).toBeVisible();
  await pair(page, 14);
  await page.getByRole('button', { name: 'Add client' }).first().click();
  await expect(page.getByTestId('client-drawer')).toBeVisible();
  await pair(page, 13, { full: false });
  await page.getByTestId('client-drawer').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Edit: Kroger', exact: true }).click();
  await expect(page.getByTestId('client-drawer')).toBeVisible();
  await pair(page, 15, { full: false });
});

test('Sessions and team (pages 17 to 19)', async ({ page }) => {
  await open(page, await site(), 'clients');
  await settled(page);
  await openWorkspace(page, 'Kroger');
  await settled(page);
  await pair(page, 17);
  await page.getByRole('button', { name: 'Add session' }).first().click();
  await expect(page.getByTestId('session-drawer')).toBeVisible();
  await pair(page, 18, { full: false });
  await page.getByTestId('session-drawer').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Add team member' }).first().click();
  await expect(page.getByTestId('team-drawer')).toBeVisible();
  await pair(page, 19, { full: false });
});

test('Activities (pages 21 to 31)', async ({ page }) => {
  test.setTimeout(90_000);
  const built = await site();
  await onSite(built.fake, (ds) => ds.planSession({ ...plannedSession('c-dominos', 'dominos', '2026-12-20'), startTime: '14:00', title: 'Regional briefing', sectionIds: [] }));
  await open(page, built, 'clients/dominos/activities?session=dominos-2026-12-20');
  await settled(page);
  await expect(page.locator('#acts-session')).toBeVisible();
  await pair(page, 21);
  await open(page, built, 'clients/kroger/activities');
  await settled(page);
  await expect(page.locator('.acts__detail')).toBeVisible();
  await pair(page, 22);
  await open(page, built, 'clients/dominos/activities?session=template');
  await settled(page);
  await expect(page.locator('.acts__detail')).toBeVisible();
  await pair(page, 23);
  await open(page, built, 'clients/kroger/activities');
  await settled(page);
  await page.getByRole('button', { name: 'Add activity' }).first().click();
  await expect(page.getByTestId('activity-drawer')).toBeVisible();
  await pair(page, 24, { full: false });
  await close(page);
  await page.locator('.acts__detail').getByRole('button', { name: 'Edit activity' }).click();
  await expect(page.getByTestId('activity-drawer')).toBeVisible();
  await pair(page, 25, { full: false });
  await close(page);
  await page.getByRole('button', { name: 'Reorder' }).click();
  const reorder = page.getByTestId('reorder-dialog');
  await expect(reorder).toBeVisible();
  await pair(page, 26, { full: false });
  await reorder.getByRole('button', { name: /^Move .+ up$/ }).nth(1).click();
  await expect(reorder).toContainText('moved from 02 to 01.');
  await pair(page, 27, { full: false });
  await close(page);
  await page.locator('.acts__detail').getByRole('button', { name: 'Delete activity' }).click();
  await expect(page.locator('dialog.confirm')).toBeVisible();
  await pair(page, 28, { full: false });
  await close(page);
  await page.locator('.acts__detail').getByRole('button', { name: 'Add question' }).click();
  await expect(page.getByTestId('question-drawer')).toBeVisible();
  await pair(page, 30, { full: false });
  await close(page);
  await page.locator('.acts__detail').getByRole('button', { name: 'Delete question 1' }).click();
  await expect(page.locator('dialog.confirm')).toBeVisible();
  await pair(page, 31, { full: false });
  await close(page);
  // Last, as it changes the order: Save order and its toast.
  await page.getByRole('button', { name: 'Reorder' }).click();
  await reorder.getByRole('button', { name: /^Move .+ up$/ }).nth(1).click();
  await reorder.getByRole('button', { name: 'Save order' }).click();
  await expect(page.locator('.toast')).toContainText('Activity order saved');
  await pair(page, 29, { full: false });
});

test('Brand customization (pages 33 to 36)', async ({ page }) => {
  const built = await site();
  await open(page, built, 'clients/dominos/brand');
  await settled(page);
  await expect(page.locator('#brand-title')).toHaveText('Brand customization');
  await pair(page, 33);
  await brandPart(page, 'Appearance');
  await pair(page, 35);
  await open(page, built, 'clients/kroger/brand');
  await settled(page);
  await expect(page.locator('#brand-title')).toHaveText('Brand customization');
  await pair(page, 34);
  await brandPart(page, 'Appearance');
  await pair(page, 36);
});

test('Guests & QR (pages 38 to 44)', async ({ page }) => {
  await open(page, await site({ guests: false }), 'clients/kroger/guests');
  await settled(page);
  await expect(page.getByTestId('guest-summary')).toBeVisible();
  await pair(page, 38);
  const built = await site();
  await open(page, built, 'clients/kroger/guests');
  await settled(page);
  await expect(page.locator('tr[data-guest]').first()).toBeVisible();
  await pair(page, 40);
  await page.getByRole('button', { name: 'Add guest' }).first().click();
  await expect(page.getByTestId('guest-drawer')).toBeVisible();
  await pair(page, 39, { full: false });
  await close(page);
  const jordan = page.locator('tr[data-guest]').filter({ hasText: 'Jordan Lee' });
  await jordan.getByRole('button', { name: 'Edit guest Jordan Lee' }).click();
  await expect(page.getByTestId('guest-drawer')).toBeVisible();
  await pair(page, 41, { full: false });
  await close(page);
  await jordan.getByRole('button', { name: 'More actions for Jordan Lee' }).click();
  await expect(page.getByRole('menuitem', { name: 'Delete QR code' })).toBeVisible();
  await pair(page, 42, { full: false });
  await page.getByRole('menuitem', { name: 'Delete QR code' }).click();
  await expect(page.locator('dialog.confirm, [role="dialog"]').first()).toBeVisible();
  await pair(page, 44, { full: false });
  await close(page);
  await jordan.getByRole('button', { name: 'Show QR' }).click();
  await expect(page.getByTestId('guest-qr')).toBeVisible();
  await pair(page, 43, { full: false });
});
