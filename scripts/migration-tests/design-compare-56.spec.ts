import { test, expect, type Page } from '@playwright/test';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ME, open, settled, site } from './explain-support.js';
import { newFake, onSite, pageUrl, serveSharePoint } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';

// Prompt 56, Phase 7: the screens the Dec 11 design draws anew (docs/design/PMS-Admin-v3-designs.pdf), beside the page as built. It runs only
// with PMS_DESIGN_SET=v3, after `node scripts/render-pdf-pages.js docs/design/PMS-Admin-v3-designs.pdf test-results/design-compare-56/pdf --scale 1`;
// design-compare.spec.ts, run the same way, adds the screens that set left as they were. `node scripts/design-compare-sheet.js --from
// test-results/design-compare-56 --to docs/design/REFACTOR-56-compare` then sets each pair side by side. It asserts only that each screen
// opened; what differs, and why, is in docs/REFACTOR-56.md. The BUILT admin page on the mocked SharePoint, signed in as a Super admin.

const out = fileURLToPath(new URL('../../test-results/design-compare-56/', import.meta.url));
const pdf = fileURLToPath(new URL('../../test-results/design-compare-56/pdf/', import.meta.url));
const WIDE = { width: 1360, height: 900 } as const;

async function pair(page: Page, number: number, { full = true } = {}) {
  const name = String(number).padStart(2, '0');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250); // (a dialog's entrance)
  if (full) await page.evaluate(() => { window.scrollTo(0, 0); });
  await page.screenshot({ path: `${out}p${name}-page.png`, fullPage: full, style: full ? '.toast { visibility: hidden !important; }' : undefined });
  await copyFile(`${pdf}PMS-Admin-v3-designs-p${name}.png`, `${out}p${name}-design.png`).catch(() => {});
}

const dialog = (page: Page) => page.locator('dialog[open]');
const close = async (page: Page) => { await dialog(page).getByRole('button', { name: /^(Cancel|Done|Close)$/ }).first().click(); await expect(dialog(page)).toHaveCount(0); };
const card = (page: Page, sessionId: string) => page.locator(`article[data-session="${sessionId}"]`);

/** Results on another site (a new page, so the address loads again), with the Super admin's own rows in its access lists. */
async function go(page: Page, fake: ReturnType<typeof newFake>) {
  fake.add('users', { Title: ME.Email, AppId: ME.Email, FullName: ME.Title, Email: ME.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: 'me|Super admin', AppId: `${ME.Email}|Super admin|global|`, UserKey: ME.Email, Role: 'Super admin', ScopeType: 'global', ClientId: '', SessionId: '', Extras: '' });
  await serveSharePoint(page, fake);
  await page.goto('about:blank');
  await page.goto(`${pageUrl('admin.html')}#results`);
  await expect(page.locator('#admin-panel')).toBeVisible();
}

test.skip(process.env.PMS_DESIGN_SET !== 'v3', 'the comparison with the Dec 11 set: run with PMS_DESIGN_SET=v3');
test.beforeAll(async () => { await mkdir(out, { recursive: true }); });
test.beforeEach(async ({ page }) => { await page.setViewportSize(WIDE); });

test('the profile dropdown (page 4)', async ({ page }) => {
  const built = await site();
  await open(page, built, 'today');
  await settled(page);
  await page.getByTestId('identity-chip').click();
  await expect(page.getByTestId('access-popover')).toBeVisible();
  await pair(page, 4, { full: false });
});

test('Results > Sessions and its dialogs (pages 47 to 54)', async ({ page }) => {
  test.setTimeout(120_000);
  const built = await site();
  await open(page, built, 'results');
  await settled(page);
  const chosen = card(page, built.sessionId);
  await expect(chosen).toBeVisible();
  await pair(page, 47);
  await pair(page, 48);
  await chosen.getByRole('button', { name: /^People/ }).click();
  await expect(chosen.locator('li.row').first()).toBeVisible();
  await pair(page, 49);
  const row = chosen.locator('li.row').first();
  await row.getByRole('button', { name: 'Restart...' }).click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 50, { full: false });
  await close(page);
  await row.getByRole('button', { name: 'Remove...' }).click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 51, { full: false });
  await close(page);
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 54, { full: false });
  await close(page);
  // (Delete is offered for a session that has ended.)
  await onSite(built.fake, (ds) => ds.endSession(built.sessionId));
  await open(page, built, 'results');
  await settled(page);
  const danger = card(page, built.sessionId).locator('[data-danger]');
  await danger.scrollIntoViewIfNeeded();
  await danger.getByRole('button').first().click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 52, { full: false });
});

test('the Live display, a session nobody has joined, and no sessions yet (pages 55 to 57)', async ({ page }) => {
  test.setTimeout(90_000);
  const built = await site();
  await serveSharePoint(page, built.fake); // (the Live display has no title of the shell's for `open` to wait for)
  await page.goto(`${pageUrl('admin.html')}#live-display/${built.sessionId}/wall`); // (the room's screen, as page 55 draws it)
  await expect(page.locator('.live')).toBeVisible();
  await page.getByRole('button', { name: 'Show the wall full screen' }).click();
  await expect(page.locator('.live__wall-eyebrow')).toBeVisible();
  await pair(page, 55, { full: false });

  const quiet = newFake({ user: ME });
  await onSite(quiet, async (ds) => { await seedPack(ds, samplePack()); await ds.activateClient('c-kroger', '2026-10-11'); });
  await go(page, quiet);
  await settled(page);
  await pair(page, 56);

  const empty = newFake({ user: ME });
  await onSite(empty, (ds) => seedPack(ds, samplePack()));
  await go(page, empty);
  await settled(page);
  await pair(page, 57);
});

test('Results > Dashboard and Reporting settings (pages 59 to 62)', async ({ page }) => {
  test.setTimeout(90_000);
  const built = await site();
  // (Two ended sessions' summaries, as leader-dashboard.spec.ts writes them: twelve guests each, in the fiscal quarter of the day.)
  const summary = (id: string, clientId: string, date: string, mean: number) => ({
    Title: id, AppId: id, ClientId: clientId, Period: 'FY27-Q2', SessionDate: `${date}T00:00:00Z`, Guests: 12, Answers: 36, Completed: 12, BeforeCount: 12, AfterCount: 12, PairedCount: 12,
    MeanBefore: mean - 1, MeanAfter: mean,
    SummaryJson: JSON.stringify({ v: 1, title: 'Morning workshop', startTime: '09:30', facilitator: 'Aedla, Rajeshwar', scaleMax: 5, pairedBefore: mean - 1, pairedAfter: mean,
      moved: { started: 4, moved: 2 }, distribution: { before: [1, 2, 3, 2, 2], after: [0, 1, 2, 4, 3] }, firstChoices: [{ questionId: 'q', prompt: 'First?', options: [{ label: 'Speed', count: 6 }] }],
      kinds: { choice: 12 }, groups: {}, feedback: { count: 1, themes: [{ word: 'clarity', count: 1 }], quotes: [{ name: 'Asha Rao', text: 'Clear and useful' }] } }),
  });
  built.fake.add('sessionsummary', summary('kroger-2026-10-14-0930', 'c-kroger', '2026-10-14', 3.3));
  built.fake.add('sessionsummary', summary('dominos-2026-10-20-0930', 'c-dominos', '2026-10-20', 2.7));
  await page.clock.setFixedTime(new Date('2026-10-29T12:00:00Z'));
  await open(page, built, 'results');
  await settled(page);
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 })).toBeVisible();
  await settled(page);
  await pair(page, 59);
  await pair(page, 62);
  await page.locator('[data-testid="dash-filters"] > summary').click();
  await pair(page, 60);
  await page.locator('[data-testid="dash-filters"] > summary').click();
  await page.locator('#dash-settings').click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 61, { full: false });
});

test('People (pages 64 to 83)', async ({ page }) => {
  test.setTimeout(120_000);
  const built = await site();
  await open(page, built, 'users');
  await settled(page);
  await expect(page.getByTestId('user-row').first()).toBeVisible();
  await pair(page, 64);
  await page.getByRole('button', { name: 'Open Aedla, Rajeshwar' }).click();
  await expect(page.locator('.people__detail')).toBeVisible();
  await settled(page);
  await pair(page, 65);
  await page.locator('.people__detail').getByRole('button', { name: 'Give access' }).click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 73, { full: false });
  await close(page);
  await page.setViewportSize({ width: 1024, height: 900 });
  await pair(page, 83);
  await page.setViewportSize(WIDE);
  await open(page, built, 'users');
  await settled(page);
  await page.getByRole('button', { name: 'Add user', exact: true }).click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 72, { full: false });
  await close(page);
  await page.getByRole('button', { name: 'History of changes' }).click();
  await expect(dialog(page)).toBeVisible();
  await pair(page, 75, { full: false });
  await close(page);
  await page.getByLabel('Search', { exact: true }).fill('zzzz');
  await expect(page.getByTestId('people-none')).toBeVisible();
  await pair(page, 68);
});
