import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { newFake, onSite, pageUrl, serveSharePoint, type Fake } from './sharepoint.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { chooseOption } from './fields.js';

// Prompt 21, Phase 5: the Leadership dashboard (board 9) in the BUILT admin page, signed in as a person of the new lists, against the mocked SharePoint
// REST. Leadership opens Results on the dashboard; it reads the sessions' summaries and the clients, never an answer; a period's Leadership sees every
// client of the period, a client's Leadership that client only (another client's data is never asked for); the arrow opens a client's sessions in place,
// each with its Export; the i button of a figure shows its words on focus and hides them on Escape; the keyboard reaches every control; axe finds nothing.

const mail = (name: string) => `${name}@deloitte.com`;
const me = (name: string, title: string) => ({ Id: 7, Title: title, Email: mail(name), LoginName: `i:0#.f|membership|${mail(name)}`, IsSiteAdmin: false });

/** A summary item: `afters` Afters with a mean of `mean`, in FY27-Q2. */
const summary = (id: string, clientId: string, date: string, afters: number, mean: number, more: Record<string, unknown> = {}) => ({
  Title: id, AppId: id, ClientId: clientId, Period: 'FY27-Q2', SessionDate: `${date}T00:00:00Z`, Guests: afters, Answers: afters * 3, Completed: afters, BeforeCount: afters,
  AfterCount: afters, PairedCount: afters, MeanBefore: mean - 1, MeanAfter: mean,
  SummaryJson: JSON.stringify({ v: 1, title: 'Morning workshop', startTime: '09:30', facilitator: 'Aedla, Rajeshwar', scaleMax: 5, pairedBefore: mean - 1, pairedAfter: mean,
    moved: { started: 4, moved: 2 }, distribution: { before: [1, 2, 3, 2, 2], after: [0, 1, 2, 4, 3] }, firstChoices: [{ questionId: 'q', prompt: 'First?', options: [{ label: 'Speed', count: 6 }] }],
    kinds: { choice: afters }, groups: {}, feedback: { count: 1, themes: [{ word: 'clarity', count: 1 }], quotes: [{ name: 'Asha Rao', text: 'Clear and useful' }] } }),
  ...more,
});

async function site(who: ReturnType<typeof me>, kind: string, scope: string, place: Record<string, string> = {}) {
  const fake = newFake({ user: who });
  await onSite(fake, (ds) => seedPack(ds, samplePack()));
  const name = who.Email.split('@')[0];
  fake.add('users', { Title: who.Email, AppId: who.Email, FullName: who.Title, Email: who.Email, Status: 'Active', Source: 'Typed' });
  fake.add('roleassignments', {
    Title: `${name}|${kind}`, AppId: `${who.Email}|${kind}|${scope}|${place.ClientId ?? ''}`, UserKey: who.Email, Role: kind, ScopeType: scope, ClientId: '', SessionId: '', Extras: '', ...place,
  });
  // Kroger 12 Afters at 3.3, Domino's 12 at 2.7: the all-client average is 3.0, so Kroger is 110 and Domino's 90.
  fake.add('sessionsummary', summary('kroger-2026-10-14-0930', 'c-kroger', '2026-10-14', 12, 3.3));
  fake.add('sessionsummary', summary('dominos-2026-10-20-0930', 'c-dominos', '2026-10-20', 12, 2.7));
  return fake;
}
async function open(page: Page, fake: Fake) {
  await page.clock.setFixedTime(new Date('2026-10-29T12:00:00Z'));
  const served = await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html'));
  await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 })).toBeVisible();
  return served;
}
const axe = async (page: Page, label: string) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`), label).toEqual([]);
};
const requests = (fake: Fake) => (fake as unknown as { requests: { url?: string; query?: string; path?: string; parts?: { url?: string; query?: string }[] }[] }).requests
  .flatMap((entry) => [entry, ...(entry.parts ?? [])]).map((each) => decodeURIComponent(`${each.path ?? ''}${each.url ?? ''} ${each.query ?? ''}`));

test('Leadership for a period: every client of the period against 100, the headline and the six tiles, from summaries alone', async ({ page }) => {
  const fake = await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' });
  await open(page, fake);
  await expect(page.locator('.dash__headline')).toHaveText("2 sessions with 24 guests at 2 clients in FY27 Q2. Confidence matched the all-client average (index 100); Kroger was highest at 110."
    + ' Guests moved 20% up the scale (2.0 to 3.0), and 50% of those who started not confident ended confident.');
  await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 }), 'the dashboard\'s heading has the focus when it opens').toBeFocused();
  await expect(page.getByRole('list', { name: 'Key figures' }).getByRole('listitem')).toHaveCount(6);
  await expect(page.locator('.dash__bar-row', { hasText: 'Kroger' }).first()).toContainText('110');
  const sent = requests(fake);
  expect(sent.some((line) => /PMSParticipantAnswers/.test(line)), 'no answer is read').toBe(false);
  expect(sent.some((line) => /PMSSessionSummary.*Period eq 'FY27-Q2'/.test(line)), 'the summaries by period').toBe(true);
  await axe(page, 'the dashboard');
});

test('Leadership on one client: that client only, and another client\'s data is never asked for; the arrow opens its sessions in place with an Export', async ({ page }) => {
  const fake = await site(me('ablepe', 'Lepe, Annabell'), 'Leadership', 'client', { ClientId: 'c-kroger' });
  await open(page, fake);
  await expect(page.locator('.dash__client')).toHaveCount(1);
  const arrow = page.getByRole('button', { name: /sessions of Kroger/ });
  await expect(arrow).toHaveAttribute('aria-expanded', 'false');
  await arrow.focus();
  await page.keyboard.press('Enter');
  await expect(arrow).toHaveAttribute('aria-expanded', 'true');
  const sessions = page.getByRole('list', { name: 'Sessions of Kroger' });
  await expect(sessions.getByRole('listitem')).toHaveCount(1);
  await expect(sessions).toContainText('14 Oct 09:30 Morning workshop');
  // (Prompt 56, Phase 5, design page 50: a session's files are one Download button, which opens the Download session results dialog.)
  await sessions.getByRole('button', { name: 'Download' }).click();
  const files = page.getByRole('dialog', { name: 'Download session results' });
  await expect(files.getByRole('button', { name: 'Leader report (PDF)' })).toBeVisible();
  await files.getByRole('button', { name: 'Close' }).click();
  expect(requests(fake).some((line) => line.includes('c-dominos') || line.includes('dominos-2026')), 'nothing of Domino\'s is asked for').toBe(false);
  await axe(page, 'a client\'s sessions open');
});

test('Prompt 80: the one Send by email dialog opens from the Dashboard, with no way back to downloads, and from a session\'s Download there', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, await site(me('ablepe', 'Lepe, Annabell'), 'Leadership', 'client', { ClientId: 'c-kroger' }));
  const opener = page.getByTestId('dash-send-by-email');
  // (Off until the figures are read, and a button that is off cannot take the focus: the key would go to the heading.)
  await expect(opener).toBeEnabled();
  await opener.press('Enter'); // (Safari gives a clicked button no focus to go back to)
  const dialog = page.getByRole('dialog', { name: 'Send by email' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('results-email-to')).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Back to downloads' }), 'there is no Download dialog behind it').toHaveCount(0);
  await expect(dialog.locator('.results-email__actions').getByRole('button')).toHaveText(['Send email']);
  await expect(dialog).toContainText('1 of 1 selected');
  await expect(dialog.getByRole('button', { name: 'Open as Outlook draft' }), 'the dashboard\'s report has no other way to a draft').toBeVisible();
  expect(await dialog.evaluate((box: HTMLElement) => box.scrollHeight - box.clientHeight), 'nothing to scroll').toBeLessThanOrEqual(0);
  await axe(page, 'the Send by email dialog');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();

  await page.getByRole('button', { name: /sessions of Kroger/ }).click();
  await page.getByRole('list', { name: 'Sessions of Kroger' }).getByRole('button', { name: 'Download' }).click();
  await page.getByRole('dialog', { name: 'Download session results' }).getByRole('button', { name: 'Send by email' }).click();
  await expect(dialog.getByRole('button', { name: 'Back to downloads' })).toBeVisible();
  await expect(dialog.getByTestId('results-email')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('Prompt 26: every i bubble is whole in the window, over no other i or label, one at a time, and closes on a scroll and a tap elsewhere', async ({ page }) => {
  await open(page, await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2027-08-31T00:00:00Z' }));
  for (const size of [{ width: 1024, height: 768 }, { width: 390, height: 852 }]) {
    await page.setViewportSize(size);
    const buttons = await page.getByRole('button', { name: /^About / }).all();
    for (const button of buttons) {
      if (!await button.isVisible()) continue;
      await button.scrollIntoViewIfNeeded();
      await button.click();
      const tip = page.locator('.metric-info__tip[data-open="true"]');
      await expect(tip).toHaveCount(1);
      const box = (await tip.boundingBox())!;
      const own = (await button.boundingBox())!;
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height, 'whole in the window').toBe(true);
      expect(box.x < own.x + own.width && box.x + box.width > own.x && box.y < own.y + own.height && box.y + box.height > own.y, 'over its own button').toBe(false);
      await page.keyboard.press('Escape');
      await button.blur();
    }
  }
  const first = page.getByRole('button', { name: /^About / }).first();
  await first.click();
  await expect(page.locator('.metric-info__tip[data-open="true"]')).toHaveCount(1);
  await page.mouse.click(2, 2);
  await expect(page.locator('.metric-info__tip[data-open="true"]')).toHaveCount(0);
});

test('the i button: focus shows the formula, Escape hides it, and every figure has one', async ({ page }) => {
  await open(page, await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' }));
  const info = page.getByRole('button', { name: 'About Confidence index', exact: true });
  await info.focus();
  const tip = page.getByRole('tooltip').filter({ hasText: 'Mean confidence after the session' });
  await expect(tip).toBeVisible();
  await expect(info).toHaveAccessibleDescription(/Mean confidence after the session \/ the same for the baseline x 100/);
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  expect(await page.getByRole('button', { name: /^About / }).count()).toBeGreaterThanOrEqual(10);
});

// (Prompt 56, Phase 5, design pages 59 and 60: the period is a choice in the Filters panel, not a row of chips; every filter is in the one panel, no
// "More filters"; the panel's choices wait for Apply filters, which is off until something differs. Hide names is Results' one switch and acts at once.)
test('the keyboard: Period, Compare with and Apply filters, then Hide names, and the headline follows', async ({ page }) => {
  await open(page, await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' }));
  const line = page.getByTestId('dash-filter-line');
  await expect(line).toContainText('FY27 Q2');
  await page.locator('[data-testid="dash-filters"] > summary').focus();
  await page.keyboard.press('Enter');
  const apply = page.getByRole('button', { name: 'Apply filters' });
  await expect(apply).toBeDisabled();
  await expect(page.getByText('More filters')).toHaveCount(0);
  const before = await page.locator('.dash__headline').textContent();
  await chooseOption(page.getByLabel(/^Period/), { label: 'Q1' });
  await expect(page.locator('.dash__headline'), 'nothing changes before Apply').toHaveText(before!);
  await expect(apply).toBeEnabled();
  await apply.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.dash__headline')).toHaveText('No session in FY27 Q1 has a summary yet.');
  await expect(line).toContainText('FY27 Q1');
  await chooseOption(page.getByLabel(/^Period/), { label: 'Q2' });
  await chooseOption(page.getByLabel('Compare with'), 'client');
  await chooseOption(page.getByLabel('Client to compare with'), { label: "Domino's" });
  await apply.click();
  await expect(page.locator('.dash__headline')).toContainText("above Domino's");
  await expect(line).toContainText("Compare: Domino's");
  await expect(page.getByTestId('dash-comments')).toContainText('Asha Rao');
  await page.getByLabel('Hide names').check();
  await expect(page.getByTestId('dash-comments')).not.toContainText('Asha Rao');
  await expect(page.getByTestId('dash-comments')).toContainText('Guest 1');
  await expect(page.locator('[data-testid="dash-filters"] > summary')).toContainText('Names hidden');
  // (Phase 6: Hide names is Results' one switch: the Sessions view shows it on.)
  await page.getByRole('button', { name: 'Sessions', exact: true }).click();
  await expect(page.getByLabel('Hide names')).toBeChecked();
});

test('Prompt 56 (design page 59): the head, the period\'s snapshot, the key figures as one strip, how they are calculated, 36 px controls', async ({ page }) => {
  await open(page, await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' }));
  await page.setViewportSize({ width: 1440, height: 900 });
  const head = page.locator('.dash .panel__head');
  // (Prompt 60, design pages 61 and 62: "Session reporting" is the eyebrow of the Results head over the dashboard, as over Sessions; the
  // dashboard's own title has none.)
  await expect(page.locator('.results-head .page-eyebrow')).toHaveText('Session reporting');
  await expect(head.locator('.page-eyebrow')).toHaveCount(0);
  await expect(head).toContainText('Based on summaries from ended sessions. Saved views last only while this page is open.');
  const actions = await head.getByRole('button').allTextContents();
  expect(actions.map((each) => each.trim())).toEqual(['Save this view', 'Reset', 'Send by email', 'Export report (CSV)']); // (Prompt 75: Send by email beside Export report)
  await expect(head.getByRole('button', { name: 'Export report (CSV)' })).toHaveClass(/btn--primary/);
  await expect(page.locator('.dash__snapshot .page-eyebrow')).toHaveText('FY27 Q2 snapshot');
  await expect(page.locator('.dash__snapshot .dash__headline')).toContainText('2 sessions with 24 guests at 2 clients in FY27 Q2.');
  const strip = page.getByRole('list', { name: 'Key figures' });
  await expect(strip).toHaveClass(/adm-card/);
  expect(await page.locator('.dash__tile').evaluateAll((tiles) => tiles.map((tile) => getComputedStyle(tile).borderTopWidth)), 'the tiles are one strip, not six cards').toEqual(Array(6).fill('0px'));
  const how = page.getByTestId('dash-how');
  await expect(how.getByRole('heading', { name: 'How the key figures are calculated', level: 3 })).toBeVisible();
  for (const button of await head.getByRole('button').all()) expect((await button.boundingBox())!.height, 'the design\'s control height').toBeLessThanOrEqual(36);
  expect((await page.getByRole('button', { name: 'About Confidence index', exact: true }).boundingBox())!.height, 'the i is a 36 px target').toBe(36);
  await axe(page, 'the dashboard as drawn');
});

test('a Producer opens Results on Sessions, as before, and the dashboard shows their client only', async ({ page }) => {
  const fake = await site(me('raedla', 'Aedla, Rajeshwar'), 'Producer', 'client', { ClientId: 'c-kroger' });
  await page.clock.setFixedTime(new Date('2026-10-29T12:00:00Z'));
  await serveSharePoint(page, fake);
  await page.goto(pageUrl('admin.html'));
  await page.getByRole('tab', { name: 'Results' }).click();
  await expect(page.getByRole('heading', { name: 'Results', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Leadership dashboard', level: 2 })).toBeVisible();
  await expect(page.locator('.dash__client')).toHaveCount(1);
  await expect(page.locator('.dash__client')).toContainText('Kroger');
});

test('no summary yet (Prompt 21, Phase 6): the dashboard says no session has ended yet, instead of empty figures', async ({ page }) => {
  const fake = await site(me('ablepe', 'Lepe, Annabell'), 'Leadership', 'client', { ClientId: 'c-kroger' });
  (fake as unknown as { lists: Map<string, unknown[]> }).lists.get('sessionsummary')!.length = 0;
  await open(page, fake);
  await expect(page.getByRole('heading', { name: 'No session has ended yet', level: 3 })).toBeVisible();
  await expect(page.getByText('A session\'s figures appear here once it has ended.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Key figures' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export report' })).toBeDisabled();
  await axe(page, 'no summary yet');
});

test('Prompt 22: each client shows its shift and moved to confident beside its bar, in its row and in each session; the i buttons by keyboard; no sideways scroll', async ({ page }) => {
  const fake = await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, fake);
  const card = page.getByRole('region', { name: 'Confidence index and shift by client' });
  // Kroger: 12 paired, 2.3 to 3.3 on 5 (+20%); 2 of the 4 who started not confident ended confident (50%, under the minimum of 10: low sample).
  const kroger = card.locator('.dash__bar-row', { hasText: 'Kroger' });
  await expect(kroger).toContainText('110');
  await expect(kroger).toContainText('Shift +20%');
  await expect(kroger).toContainText('50% moved to confident');
  await expect(kroger).toContainText('Low sample (n = 4)');
  await expect(kroger).toContainText('12 of 12 guests answered both');
  const row = page.locator('.dash__client', { hasText: 'Kroger' });
  await expect(row.locator('.dash__client-head')).toContainText('Shift +20%');
  await row.getByRole('button', { name: /sessions of Kroger/ }).press('Enter');
  const session = page.getByRole('list', { name: 'Sessions of Kroger' }).getByRole('listitem');
  await expect(session).toContainText('Session index 100');
  await expect(session).toContainText('Shift +20%');
  await expect(session).toContainText('12 of 12 guests answered both');

  // The i buttons of the shift column: Tab reaches them from the card's own, Enter or Space keeps the words open, Escape hides them.
  await card.getByRole('button', { name: 'About Confidence index by client' }).focus();
  await page.keyboard.press('Tab');
  const shift = card.getByRole('button', { name: 'About Confidence shift' });
  await expect(shift).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(shift).toHaveAttribute('aria-expanded', 'true');
  const shiftTip = card.getByRole('tooltip').filter({ hasText: 'Confidence shift' });
  await expect(shiftTip).toBeVisible();
  await expect(shiftTip).toContainText('not compared with the baseline');
  await page.keyboard.press('Escape');
  await expect(shiftTip).toBeHidden();
  await page.keyboard.press('Tab');
  const moved = card.getByRole('button', { name: 'About Moved to confident' });
  await expect(moved).toBeFocused();
  await page.keyboard.press('Space');
  await expect(card.getByRole('tooltip').filter({ hasText: 'Moved to confident' })).toBeVisible();
  await page.keyboard.press('Escape');
  const ids = await page.locator('[id^="metric-tip-"]').evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size, 'no two i buttons share the id of their words').toBe(ids.length);
  // (Prompt 32: the welcome strip moves the page down, so the keyboard walk above scrolls the header's buttons under the sticky bar, which axe's
  // target-size rule counts as covered. The page is checked from its top, as a person sees it on arrival.)
  await page.evaluate(() => window.scrollTo(0, 0));
  await axe(page, 'the shift by client at 1280');
  for (const width of [1280, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sideways, `no sideways scroll at ${width}`).toBeLessThanOrEqual(0);
  }
  await axe(page, 'the shift by client at 375');
});

// Prompt 32, step 3: on a laptop the six tiles are one strip the whole width, and under them the shift charts (by client, by quarter) and the By
// client table stood in two columns. Since Prompt 59 the design's order: the charts, then the By client rows the whole width, at every width.
test('Prompt 32 and 59: on a laptop the tiles are one full-width strip, then the shift charts, then the By client rows the whole width', async ({ page }) => {
  const fake = await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' });
  for (const size of [{ width: 1366, height: 650 }, { width: 1440, height: 780 }, { width: 1536, height: 740 }, { width: 1920, height: 950 }]) {
    await page.setViewportSize(size);
    await open(page, fake);
    const at = `the dashboard at ${size.width} x ${size.height}`;
    const tops = await page.locator('.dash__tile').evaluateAll((tiles) => tiles.map((tile) => Math.round(tile.getBoundingClientRect().top)));
    expect(new Set(tops).size, `${at}: the six tiles on one line`).toBe(1);
    const strip = await page.getByRole('list', { name: 'Key figures' }).boundingBox();
    const panel = await page.locator('.dash').boundingBox();
    expect(strip!.width, `${at}: the strip the whole width`).toBeGreaterThanOrEqual(panel!.width - 64);
    const charts = await page.getByRole('region', { name: /Confidence index and shift by client/ }).boundingBox();
    const table = await page.getByRole('region', { name: 'By client', exact: true }).boundingBox();
    // (Prompt 59, the 11 Dec 2026 design, page 61) The By client rows take the whole width under the charts: Prompt 32's two columns are gone.
    expect(table!.y, `${at}: the By client rows under the charts`).toBeGreaterThanOrEqual(charts!.y + charts!.height);
    expect(table!.width, `${at}: the By client rows the whole width`).toBeGreaterThanOrEqual(panel!.width - 64);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: no sideways scroll`).toBe(true);
    if (size.width === 1366 || size.width === 1920) await page.screenshot({ path: `test-results/admin/wide/dashboard-${size.width}x${size.height}.png` });
  }
  await page.setViewportSize({ width: 683, height: 700 });
  await open(page, fake);
  const charts = await page.getByRole('region', { name: /Confidence index and shift by client/ }).boundingBox();
  const table = await page.getByRole('region', { name: 'By client', exact: true }).boundingBox();
  expect(table!.y, 'at 683 px the table under the charts, as before').toBeGreaterThanOrEqual(charts!.y + charts!.height);
});

// Prompt 59, after its report: the Art of the Possible list by client drew its heads bunched at the left and its rows adrift in the middle (the
// list's element carried the name of the cards' own two-column layout, so it was laid out as one). Each head now stands over its own column, the
// client's name at the card's left edge, as the design draws its lists (page 61): a washed band of heads, then one line a client.
test('Prompt 59: the Art of the Possible list by client has each head over its own column, the whole width, at a laptop and at a phone', async ({ page }) => {
  const fake = await site(me('bmilder', 'Milder, Brian'), 'Leadership', 'period', { PeriodFrom: '2026-09-01T00:00:00Z', PeriodTo: '2026-11-30T00:00:00Z' });
  const aop = (fteInScope: number, fteHigh: number, name: string) => ({ questionId: 'q', fteInScope, fteHigh, shareHigh: fteHigh / fteInScope, respondents: 12, rowsRated: 3, opportunityIndex: 0.5,
    criteria: [{ id: 'x', label: 'Impact', direction: 'favours', mean: 2, agreement: 0.8 }], top: [{ name, people: 5, opportunity: 80, band: 'High' }] });
  for (const item of fake.lists.get('sessionsummary')!) {
    const json = JSON.parse(String(item.SummaryJson));
    item.SummaryJson = JSON.stringify({ ...json, aop: item.ClientId === 'c-kroger' ? aop(110, 55, 'General ledger close') : aop(40, 10, 'Shift planning') });
  }
  for (const size of [{ width: 1366, height: 800 }, { width: 390, height: 800 }]) {
    await page.setViewportSize(size);
    await open(page, fake);
    const card = page.getByTestId('dash-aop');
    const at = `at ${size.width} px`;
    await expect(card.getByRole('columnheader')).toHaveText(['Client', /^Top sub-process/, /^People in High band/, /^Share/, /^Index/]);
    await expect(card.getByRole('row')).toHaveCount(3);
    await expect(card.getByRole('row').nth(1)).toHaveText(/Kroger\s*General ledger close\s*55 of 110\s*50%\s*0\.50/);
    const lefts = await card.locator('tr').evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => Math.round(cell.getBoundingClientRect().left))));
    expect(lefts[1], `${at}: the first client's cells start where their heads do`).toEqual(lefts[0]);
    expect(lefts[2], `${at}: the second client's cells too`).toEqual(lefts[0]);
    expect(new Set(lefts[0]).size, `${at}: five columns side by side`).toBe(5);
    const tops = await card.locator('tr').evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().top)));
    expect(tops[1], `${at}: the rows under the heads`).toBeGreaterThan(tops[0]);
    expect(tops[2], `${at}: one line a client`).toBeGreaterThan(tops[1]);
    const [list, inside] = [await card.locator('table').boundingBox(), await card.locator('.dash__tiles').boundingBox()];
    expect(list!.x, `${at}: the list starts at the card's left edge`).toBeCloseTo(inside!.x, 0);
    if (size.width >= 1100) expect(list!.width, `${at}: the list is the card's width`).toBeGreaterThanOrEqual(inside!.width - 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: the page does not scroll sideways`).toBe(true);
    await axe(page, `the dashboard with the list ${at}`);
  }
});
