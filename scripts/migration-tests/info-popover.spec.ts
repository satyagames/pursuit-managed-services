import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { ds, openAdmin, startLocal, stopLocal, type Local } from './admin-local.js';
import { seedVine } from '../results-charts-fixtures.js';

// Prompt 63, A6 (design page 62; the owner, 15 Dec 2026: one popover style everywhere). Two popovers on two screens of the BUILT admin page, a
// Leadership dashboard figure's i (the mocked SharePoint) and a Results chart bar's tooltip on the Live display (the local server), draw the same
// card: the same surface, edge, corners, shadow, padding and title. The figure's card has the green EXAMPLE row; the bar's names its option in
// its title and says the count and share in words. Hover, focus and Escape still open and close each. The shell's rules are
// scripts/test-info-popover.js.

test.describe.configure({ mode: 'serial' });

type Look = Record<string, string>;
const looks: Look[] = [];

/** The card's look, as the browser computed it. */
const lookOf = (page: Page, selector: string) => page.locator(selector).first().evaluate((card) => {
  const style = getComputedStyle(card);
  const title = card.querySelector('.info-pop__title');
  const titleStyle = title ? getComputedStyle(title) : null;
  return {
    background: style.backgroundColor, border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`, radius: style.borderTopLeftRadius,
    shadow: style.boxShadow, padding: style.padding, title: titleStyle ? `${titleStyle.fontSize} ${titleStyle.fontWeight} ${titleStyle.color}` : 'none',
  };
});

const mail = (name: string) => `${name}@deloitte.com`;

test('a Leadership dashboard figure: the i shows the page 62 card, with its EXAMPLE row; Escape hides it', async ({ page }) => {
  const who = { Id: 7, Title: 'Milder, Brian', Email: mail('bmilder'), LoginName: `i:0#.f|membership|${mail('bmilder')}`, IsSiteAdmin: false };
  const fake = newFake({ user: who });
  await onSite(fake, (data) => seedPack(data, samplePack()));
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: 'bmilder|Leadership', AppId: `${who.Email}|Leadership|period|`, UserKey: who.Email, Role: 'Leadership', ScopeType: 'period', ClientId: '', SessionId: '', Extras: '', PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' });
  // (One ended session in the period, as leader-dashboard.spec.ts has them, so the dashboard draws its figures and their i buttons.)
  fake.add('sessionsummary', {
    Title: 'kroger-2026-10-14-0930', AppId: 'kroger-2026-10-14-0930', ClientId: 'c-kroger', Period: 'FY27-Q2', SessionDate: '2026-10-14T00:00:00Z', Guests: 12, Answers: 36,
    Completed: 12, BeforeCount: 12, AfterCount: 12, PairedCount: 12, MeanBefore: 2.3, MeanAfter: 3.3,
    SummaryJson: JSON.stringify({ v: 1, title: 'Morning workshop', startTime: '09:30', scaleMax: 5, pairedBefore: 2.3, pairedAfter: 3.3, moved: { started: 4, moved: 2 }, kinds: { choice: 12 }, groups: {} }),
  });
  await page.clock.setFixedTime(new Date('2026-10-29T12:00:00Z'));
  await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html'));
  await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 })).toBeVisible();

  const info = page.getByRole('button', { name: 'About Guests', exact: true }).first();
  await info.focus();
  const card = page.locator('.metric-info__tip[data-open="true"]');
  await expect(card).toBeVisible();
  await expect(card).toHaveClass(/\binfo-pop\b/);
  await expect(card.locator('.info-pop__title')).toHaveText('Guests');
  await expect(card.locator('.info-pop__line')).toHaveText(['Everyone who opened a session, added up across all sessions.', 'Shows how many people took part.']);
  await expect(card.locator('.info-pop__example-label')).toHaveText('Example');
  await expect(card.locator('.info-pop__example-label')).toHaveCSS('text-transform', 'uppercase');
  await expect(card.locator('.info-pop__example-value')).toHaveText('212 guests');
  await expect(info).toHaveAccessibleDescription(/Everyone who opened a session/);
  looks.push(await lookOf(page, '.metric-info__tip[data-open="true"]'));
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
});

test('a Results chart bar on the Live display: its tooltip is the same card, named by its option, with the count and share', async ({ page }) => {
  test.setTimeout(120_000);
  let local: Local | undefined;
  try {
    local = await startLocal();
    const session = (await seedVine(ds)).session.id;
    await openAdmin(page, local);
    await page.evaluate((hash) => { window.location.hash = hash; }, `#live-display/${session}`);
    const mark = page.locator('.result-card [data-mark]').first();
    await expect(mark).toBeVisible();
    await mark.hover();
    const tip = page.locator('.chart-tip');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveClass(/\binfo-pop\b/);
    await expect(tip.locator('.info-pop__title')).not.toBeEmpty();
    await expect(tip.locator('.info-pop__line').first()).toContainText(/%/);
    looks.push(await lookOf(page, '.chart-tip'));
    await page.mouse.move(1, 1);
    await expect(tip).toHaveCount(0);
  } finally {
    await stopLocal(local);
  }
  expect(looks).toHaveLength(2);
  expect(looks[1], 'one popover style everywhere').toEqual(looks[0]);
});
