import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 60: Results' last differences of look from the Dec 11 design (docs/design/PMS-Admin-v4-designs.pdf), on the BUILT admin page against
// the mocked SharePoint. Item 1, the page head (pages 49 and 61): the line of words on one line under "Results", Refresh at the right with its
// time under it, level with the title, the view switch and Hide names / Download in the row beneath, at 1024, 1280, 1360 and 1440 px. Item 2,
// the chosen session's card (page 50): the live note the whole width of its card, the four figures in four equal columns. Item 3, the
// dashboard (pages 61, 62, 64): the Results head over it, then its own title and line with its buttons at the right, the filters' row with the
// Names hidden chip at its right end, the snapshot; a caption under each of the six figures, in the code's own words. Every figure and word on
// the screens is the code's as it was; this is where things are and how they are drawn.

const PIN = '2468';
/** Pictures for docs/design/REFACTOR-60-compare (before and after): taken before any check, so a failing build is pictured too. */
const SHOTS = process.env.PMS_SHOTS ?? 'test-results/results-look-60';
const snap = async (page: Page, name: string, target?: Locator) => {
  await page.evaluate(() => document.fonts?.ready);
  if (target) await target.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
  else await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, animations: 'disabled' });
};
const WIDTHS = [1024, 1280, 1360, 1440];

async function sessionsSite() {
  const fake = newFake();
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: sha256Hex(PIN) });
  const session = await seedAndGoLive(fake, 'c-kroger', '2026-12-08');
  await onSite(fake, async (ds) => { for (let index = 0; index < 3; index += 1) await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger'); });
  return { fake, session };
}
async function openSessions(page: Page, fake: Fake, sessionId: string, width = 1360) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${pageUrl('admin.html')}#results`);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.locator(`article[data-session="${sessionId}"]`)).toBeVisible();
}
const box = async (locator: Locator) => (await locator.boundingBox())!;
const centre = (b: { y: number; height: number }) => b.y + b.height / 2;
/** How many lines of text an element's words take. */
const lines = (locator: Locator) => locator.evaluate((element) => Math.round(element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight)));
/** The head of Results, wherever it is drawn: the line of words, Refresh and its time, the switch and the row under it. */
async function expectHeadAsDrawn(page: Page, width: number, { row = true } = {}) {
  const head = page.locator('.results-head');
  const words = head.locator('.page-desc');
  const title = head.getByRole('heading', { name: 'Results', exact: true });
  const refresh = head.getByRole('button', { name: 'Refresh' });
  const stamp = head.getByTestId('results-updated');
  await expect(stamp).toContainText('Updated');
  const [h, t, d, r, s] = [await box(head), await box(title), await box(words), await box(refresh), await box(stamp)];
  if (width >= 1280) expect(await lines(words), `${width}: the line of words is one line, as drawn`).toBe(1);
  else expect(await lines(words), `${width}: at most two lines, never a word alone`).toBeLessThanOrEqual(2);
  expect(Math.abs(r.x + r.width - (h.x + h.width)), `${width}: Refresh at the head's right edge`).toBeLessThanOrEqual(1);
  expect(Math.abs(s.x + s.width - (r.x + r.width)), `${width}: its time right-aligned under it`).toBeLessThanOrEqual(1);
  expect(s.y, `${width}: the time under Refresh`).toBeGreaterThanOrEqual(r.y + r.height - 1);
  expect(r.x, `${width}: Refresh beside the words, not under them`).toBeGreaterThan(d.x + d.width);
  expect(centre(r), `${width}: Refresh level with the title`).toBeGreaterThanOrEqual(t.y);
  expect(centre(r), `${width}: Refresh level with the title`).toBeLessThanOrEqual(t.y + t.height);
  expect(Math.abs(centre(s) - centre(d)), `${width}: the time level with the line of words`).toBeLessThanOrEqual(4);
  if (!row) return;
  const under = page.locator('.results-actions');
  const sw = await box(under.getByRole('group', { name: 'Results view' }));
  expect(sw.y, `${width}: the switch in the row beneath`).toBeGreaterThanOrEqual(d.y + d.height);
  expect(Math.abs(sw.x - h.x), `${width}: the switch at the left`).toBeLessThanOrEqual(1);
  const hide = under.getByRole('checkbox', { name: 'Hide names' });
  if (await hide.count()) {
    const [tick, label, download] = [await box(hide), await box(under.locator('.choice span').first()), await box(under.getByRole('button', { name: 'Download' }))];
    expect(Math.abs(centre(tick) - centre(label)), `${width}: Hide names' box and its words on one line`).toBeLessThanOrEqual(2);
    expect(Math.abs(centre(tick) - centre(download)), `${width}: Hide names level with Download`).toBeLessThanOrEqual(2);
    expect(Math.abs(download.x + download.width - (h.x + h.width)), `${width}: Download at the right`).toBeLessThanOrEqual(1);
  }
}

test('item 1: the head of Results is the design\'s at 1024, 1280, 1360 and 1440 px (page 49)', async ({ page }) => {
  const { fake, session } = await sessionsSite();
  await openSessions(page, fake, session.id);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SHOTS}/head-${width}.png`, clip: { x: 0, y: 0, width, height: 300 }, animations: 'disabled' });
  }
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await expectHeadAsDrawn(page, width);
  }
});

test('item 2: the live note is the whole width of its card, and the four figures stand in four equal columns (page 50)', async ({ page }) => {
  const { fake, session } = await sessionsSite();
  await openSessions(page, fake, session.id);
  const chosen = page.locator(`article[data-session="${session.id}"] .chosen`);
  await snap(page, 'selected-card', chosen);
  for (const width of [1280, 1360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const note = chosen.getByTestId('live-refresh-note');
    const [n, rule, glance] = [await box(note), await box(chosen.locator('.chosen__head')), await box(chosen.locator('ul.glance'))];
    expect(Math.abs(n.x - rule.x), `${width}: the note starts at the card's left`).toBeLessThanOrEqual(1);
    expect(Math.abs(n.width - rule.width), `${width}: the note is the card's width, as drawn (${n.width} of ${rule.width})`).toBeLessThanOrEqual(1);
    expect(n.y - (glance.y + glance.height), `${width}: the note stands clear of the figures, as drawn`).toBeGreaterThanOrEqual(20);
    const items = await chosen.locator('[data-glance]').evaluateAll((all) => all.map((each) => { const r = each.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }));
    expect(new Set(items.map((each) => Math.round(each.y))).size, `${width}: one row of four`).toBe(1);
    expect(Math.abs(items[0].x - glance.x), `${width}: the first at the card's left`).toBeLessThanOrEqual(1);
    const widths = items.map((each) => Math.round(each.w));
    expect(Math.max(...widths) - Math.min(...widths), `${width}: four equal columns`).toBeLessThanOrEqual(1);
  }
});

// ---- The dashboard ------------------------------------------------------------------------------------------------------------------------

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });
const summary = (id: string, clientId: string, date: string, afters: number, mean: number) => ({
  Title: id, AppId: id, ClientId: clientId, Period: 'FY27-Q2', SessionDate: `${date}T00:00:00Z`, Guests: afters, Answers: afters * 3, Completed: afters - 1, BeforeCount: afters,
  AfterCount: afters, PairedCount: afters, MeanBefore: mean - 1, MeanAfter: mean,
  SummaryJson: JSON.stringify({ v: 1, title: 'Morning workshop', startTime: '09:30', facilitator: 'Aedla, Rajeshwar', scaleMax: 5, pairedBefore: mean - 1, pairedAfter: mean,
    moved: { started: 4, moved: 2 }, distribution: { before: [1, 2, 3, 2, 2], after: [0, 1, 2, 4, 3] }, firstChoices: [], kinds: { choice: afters }, groups: {},
    feedback: { count: 1, themes: [{ word: 'clarity', count: 1 }], quotes: [{ name: 'Asha Rao', text: 'Clear and useful' }] } }),
});
async function dashboardSite(role: string, scope: string, place: Record<string, string> = {}) {
  const who = me('vsatyadev', 'Satyadev, Vedala Venkata');
  const fake = newFake({ user: who });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', { Title: `${who.Email}|${role}`, AppId: `${who.Email}|${role}|${scope}|${place.ClientId ?? ''}`, UserKey: who.Email, Role: role, ScopeType: scope, ClientId: '', SessionId: '', Extras: '', ...place });
  fake.add('sessionsummary', summary('kroger-2026-10-14-0930', 'c-kroger', '2026-10-14', 12, 3.3));
  fake.add('sessionsummary', summary('dominos-2026-10-20-0930', 'c-dominos', '2026-10-20', 12, 2.7));
  // An ended session with no summary: the notice that says so (a Super admin's), between the filters and the snapshot (page 62).
  fake.add('sessions', { Title: 'Afternoon workshop', AppId: 'kroger-2026-10-15-1400', ClientId: 'c-kroger', SessionDate: '2026-10-15T00:00:00Z', SectionIds: '[]', Status: 'completed',
    ParticipationMode: 'staff', ActivityFlow: 'sequential', ConfidenceCheck: true, StartTime: '14:00', Sequence: 1, Period: 'FY27-Q2' });
  return fake;
}
async function openDashboard(page: Page, fake: Fake, width = 1360) {
  await page.clock.setFixedTime(new Date('2026-10-29T12:00:00Z'));
  await page.setViewportSize({ width, height: 900 });
  await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html'));
  await page.getByRole('tab', { name: 'Results' }).click();
  const dashboard = page.getByRole('button', { name: 'Dashboard', exact: true });
  if (await dashboard.isVisible()) await dashboard.click();
  await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Key figures' })).toBeVisible();
}
const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};

test('item 3: the dashboard\'s head in the design\'s order, as a Super admin: Results, the switch, its title and buttons, the filters, the notice, the snapshot (page 62)', async ({ page }) => {
  await openDashboard(page, await dashboardSite('Super admin', 'global'));
  await expect(page.getByTestId('dash-rebuild')).toBeVisible();
  await snap(page, 'dashboard-super-admin');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await expectHeadAsDrawn(page, width, { row: false });
    const results = await box(page.locator('.results-head'));
    const views = await box(page.getByRole('group', { name: 'Results view' }));
    const dash = page.locator('.dash .panel__head');
    const title = await box(dash.getByRole('heading', { name: 'Leadership dashboard', level: 2 }));
    const buttons = dash.getByRole('button');
    // (Prompt 75: Send by email, which the design does not draw, stands beside Export report; Export stays last.)
    expect((await buttons.allTextContents()).map((each) => each.trim()), `${width}: the buttons in the design's order`).toEqual(['Save this view', 'Reset', 'Reporting settings', 'Send by email', 'Export report (CSV)']);
    const last = await box(buttons.last());
    const filters = await box(page.getByTestId('dash-filters'));
    const notice = await box(page.getByTestId('dash-rebuild'));
    const snapshot = await box(page.locator('.dash__snapshot'));
    expect(views.y, `${width}: the switch under the Results head`).toBeGreaterThanOrEqual(results.y + results.height);
    expect(Math.abs(views.x - results.x), `${width}: the switch at the left`).toBeLessThanOrEqual(1);
    expect(title.y, `${width}: the dashboard's title under the switch`).toBeGreaterThanOrEqual(views.y + views.height);
    expect(parseFloat(await dash.getByRole('heading', { level: 2 }).evaluate((element) => getComputedStyle(element).fontSize)), `${width}: a section's title, under the page's`)
      .toBeLessThan(parseFloat(await page.locator('.results-head h2').evaluate((element) => getComputedStyle(element).fontSize)));
    expect(Math.abs(last.x + last.width - (filters.x + filters.width)), `${width}: Export at the right edge`).toBeLessThanOrEqual(1);
    if (width >= 1280) expect(Math.abs(centre(last) - centre(title)), `${width}: the buttons level with the title`).toBeLessThanOrEqual(12);
    // (With five buttons the words are wider than the room beside them: they run under the buttons, never squeezed into lines and never over one.)
    const words = dash.locator('.page-desc');
    expect(await lines(words), `${width}: the dashboard's line of words on one line, as drawn`).toBe(1);
    expect((await box(words)).y, `${width}: the words clear of the buttons`).toBeGreaterThanOrEqual(last.y + last.height);
    expect(filters.y, `${width}: the filters under the head`).toBeGreaterThanOrEqual(last.y + last.height);
    expect(notice.y, `${width}: the notice under the filters`).toBeGreaterThanOrEqual(filters.y + filters.height);
    expect(snapshot.y, `${width}: then the snapshot`).toBeGreaterThanOrEqual(notice.y + notice.height);
  }
  await page.setViewportSize({ width: 1360, height: 900 });
  await axe(page, 'the dashboard with the Results head');
});

test('item 3: the Names hidden chip is at the right end of the filters\' row, on its line, in the green wash (page 61)', async ({ page }) => {
  await openDashboard(page, await dashboardSite('Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' }));
  const row = page.getByTestId('dash-filters').locator(':scope > summary');
  const chip = row.getByText('Names hidden', { exact: true });
  // (Leadership may see names here: page 61 draws the dashboard with Hide names ticked, under Filters' Privacy.)
  await row.click();
  await page.getByRole('form', { name: 'Filters' }).getByRole('checkbox', { name: 'Hide names' }).check();
  await row.click();
  await expect(chip).toBeVisible();
  await snap(page, 'dashboard-leadership-names-hidden');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const [r, c, line] = [await box(row), await box(chip), await box(page.getByTestId('dash-filter-line'))];
    expect(Math.abs(c.x + c.width - (r.x + r.width)), `${width}: at the row's right end`).toBeLessThanOrEqual(1);
    expect(Math.abs(centre(c) - centre(line)), `${width}: on the line of the filters, not a line of its own`).toBeLessThanOrEqual(3);
  }
  const look = await chip.evaluate((element) => { const style = getComputedStyle(element); return [style.backgroundColor, style.borderRadius]; });
  expect(look[0], 'the green wash').toBe('rgb(228, 242, 233)');
  expect(parseFloat(look[1]), 'a round chip').toBeGreaterThanOrEqual(10);
  await axe(page, 'Leadership\'s dashboard, names hidden');
});

test('item 3: each of the six figures has its caption under it, in the code\'s own words and numbers (pages 61 and 64)', async ({ page }) => {
  await openDashboard(page, await dashboardSite('Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' }));
  const tiles = page.getByRole('list', { name: 'Key figures' }).getByRole('listitem');
  await snap(page, 'dashboard-figures', page.getByRole('list', { name: 'Key figures' }));
  // 24 guests, 22 finished; 24 answered both; 4 of the 8 who started not confident ended confident.
  await expect(tiles.locator('.dash__tile-caption')).toHaveText(['Ended sessions', 'Joined a session', '22 of 24 guests', '100 = baseline', '24 guests answered both', '4 of 8 who started not confident']);
  for (const tile of await tiles.all()) {
    const [value, caption] = [await box(tile.locator('.dash__tile-value')), await box(tile.locator('.dash__tile-caption'))];
    expect(caption.y, 'the caption under its figure').toBeGreaterThanOrEqual(value.y + value.height - 1);
  }
  await expect(page.locator('.dash__tile-value').nth(4), 'the shift in the primary green, as drawn').toHaveCSS('color', 'rgb(18, 97, 63)');
});

test('item 5: a Survey feedback theme is one row, its word and count at the left of its bar, as drawn (page 61)', async ({ page }) => {
  await openDashboard(page, await dashboardSite('Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' }));
  const row = page.locator('.dash__themes li').first();
  await expect(row).toContainText('clarity (2)');
  await snap(page, 'dashboard-themes', page.locator('section[aria-labelledby="dash-themes"]'));
  const [word, bar] = [await box(row.locator(':scope > span').first()), await box(row.locator('.dash__bar-track'))];
  expect(Math.abs((word.y + word.height / 2) - (bar.y + bar.height / 2)), 'the word and its bar on one line').toBeLessThanOrEqual(4);
  expect(bar.x, 'the bar to the right of its word').toBeGreaterThanOrEqual(word.x + word.width);
});
