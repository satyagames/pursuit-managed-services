import { expect, test, type Locator, type Page } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 59, Phase 3: Results is drawn sooner, and no figure changes. Against the mocked SharePoint with every answer held back 300 ms, so
// that what waits for what can be seen:
//   1. the list of sessions is drawn as soon as it is read, while the chosen session's results are still on their way;
//   2. the QR codes are asked for beside the session's results, not before them;
//   3. coming back to Results draws the session at once from what this page already read, and reads again behind it;
//   4. the dashboard draws on its summaries: the check for sessions with no summary does not hold it back;
//   5. coming back to the dashboard draws it at once;
//   6. the live session's answers are asked for beside its activities, not after its questions;
//   7. behind a return, an ended session's answers are not read again.
// The figures are the same before and after: (3) and (5) compare the words on the screen.

const PIN = '2468';
const WAIT = 300;

async function site() {
  const fake = newFake();
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: sha256Hex(PIN) });
  const session = await seedAndGoLive(fake, 'c-kroger', '2026-12-08');
  await onSite(fake, async (ds) => {
    const section = (await ds.getSection(session.sectionIds[0])) as { questionIds: string[] };
    for (let index = 0; index < 3; index += 1) {
      const track = await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger');
      await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [{ questionId: section.questionIds[0], answer: 'x', firstAnswer: 'x', attempts: 1, correct: null, answeredAt: '2026-12-08T10:00:00.000Z' }] });
    }
  });
  fake.add('sessionsummary', {
    Title: 's1', AppId: 'kroger-2026-10-14-0930', ClientId: 'c-kroger', Period: 'FY27-Q3', SessionDate: '2026-12-01T00:00:00Z', Guests: 12, Answers: 36, Completed: 12, BeforeCount: 12, AfterCount: 12, PairedCount: 12, MeanBefore: 2.3, MeanAfter: 3.3,
    SummaryJson: JSON.stringify({ v: 1, title: 'Morning workshop', startTime: '09:30', facilitator: 'A', scaleMax: 5, pairedBefore: 2.3, pairedAfter: 3.3, moved: { started: 4, moved: 2 }, distribution: { before: [1, 2, 3, 2, 2], after: [0, 1, 2, 4, 3] }, firstChoices: [], kinds: { choice: 12 }, groups: {}, feedback: { count: 0, themes: [], quotes: [] } }),
  });
  fake.reset(); // the log starts with the page's own requests
  return { fake, session };
}

type Sent = { list: string | null; parts?: { list: string | null }[] | null };
const sent = (fake: Fake) => (fake as unknown as { requests: Sent[] }).requests;
const listsOf = (fake: Fake) => sent(fake).flatMap((entry) => [entry.list, ...(entry.parts ?? []).map((part) => part.list)]).filter(Boolean) as string[];

async function unlock(page: Page, fake: Fake, hash: string) {
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00Z'));
  await serveSharePoint(page, fake, { latencyMs: WAIT });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${pageUrl('admin.html')}${hash}`);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
}

/**
 * The words of a session's first chart card, as the next frame paints them. The card's cell has `content-visibility: auto` (AdminResults.svelte): from
 * the moment it is put in the page until the browser's next frame it is not laid out, wherever it is, and `innerText` is '' though every word is
 * there. Nobody sees that: the browser decides what is near the window in the same frame, before it paints. A ResizeObserver is told once, in that
 * frame, after the layout and before the paint. It is one frame and never a retry, so a card drawn late still reads as empty and fails.
 * (`requestAnimationFrame` will not do: Playwright's clock replaces it with a timer.)
 */
async function firstCardWords(card: Locator) {
  await card.locator('.tally__cell').first().evaluate((cell) => new Promise<void>((done) => { const watch = new ResizeObserver(() => { watch.disconnect(); done(); }); watch.observe(cell); }));
  const words = await card.locator('.result-card').first().innerText();
  expect(words, 'the first card is drawn with its words').not.toBe('');
  return words;
}

test('the list of sessions is drawn while the chosen session is still being read', async ({ page }) => {
  const { fake, session } = await site();
  await unlock(page, fake, '#results');
  await expect(page.getByRole('navigation', { name: 'Sessions' }).locator('[data-open-session]').first()).toBeVisible();
  const whenListed = listsOf(fake);
  expect(whenListed, 'no answer has been read when the list is drawn').not.toContain('responses');
  await expect(page.locator(`article[data-session="${session.id}"] .result-card`).first()).toBeVisible();
  expect(listsOf(fake)).toContain('responses');
});

test('the QR codes are asked for beside the results, not before them', async ({ page }) => {
  const { fake, session } = await site();
  const started = new Map<string, number>();
  page.on('request', (request) => {
    const url = decodeURIComponent(request.url());
    const body = decodeURIComponent(request.postData() ?? '');
    for (const [name, title] of [['codes', 'GuestQRCodes'], ['activities', 'PMSActivities']] as const) if (!started.has(name) && (url.includes(title) || body.includes(title))) started.set(name, Date.now());
  });
  await unlock(page, fake, '#results');
  await expect(page.locator(`article[data-session="${session.id}"] .result-card`).first()).toBeVisible();
  expect(started.has('codes') && started.has('activities'), 'both were asked for').toBe(true);
  // The session's activities are its second read (after the session itself): one answer after the codes are asked for, where it was two.
  expect(started.get('activities')! - started.get('codes')!, 'the session is read beside the codes: its activities are asked for one answer later, not two').toBeLessThan(WAIT * 1.6);
});

test('the live session\'s answers are asked for beside its activities, not after its questions', async ({ page }) => {
  const { fake, session } = await site();
  await unlock(page, fake, '#results');
  await expect(page.locator(`article[data-session="${session.id}"] .result-card`).first()).toBeVisible();
  // The fake notes a request when it answers it. The answers used to be the last thing answered, a step after the questions.
  const order = sent(fake).map((entry) => [entry.list, ...(entry.parts ?? []).map((part) => part.list)].filter(Boolean).join('+'));
  const [answers, questions] = [order.findIndex((lists) => lists.includes('responses')), order.findIndex((lists) => lists.includes('questions'))];
  expect(answers, `the answers were read: ${order.join(', ')}`).toBeGreaterThanOrEqual(0);
  expect(answers, `the answers come back before the questions do: ${order.join(', ')}`).toBeLessThan(questions);
});

test('coming back to Results draws the session at once from what was read, with the same figures, and reads again behind it', async ({ page }) => {
  const { fake, session } = await site();
  await unlock(page, fake, '#results');
  const card = page.locator(`article[data-session="${session.id}"]`);
  await expect(card.locator('.result-card').first()).toBeVisible();
  const figures = async () => ({ glance: await card.locator('.glance').innerText(), lead: await page.getByTestId('results-lead').innerText(), first: await firstCardWords(card) });
  const before = await figures();
  await page.getByRole('tab', { name: 'Today' }).click();
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(WAIT * 3); // Today's own reads are done
  const asked = sent(fake).length;
  await page.getByRole('tab', { name: 'Results' }).click();
  await expect(card.locator('.result-card').first()).toBeVisible({ timeout: WAIT - 50 });
  expect(await figures()).toEqual(before);
  expect(sent(fake).length, 'drawn, with its figures, before any answer came back').toBe(asked);
  // The read behind it: the list again, and the live session (never shown stale).
  await expect.poll(() => sent(fake).length).toBeGreaterThan(asked);
  await page.waitForTimeout(WAIT * 6);
  expect(await figures()).toEqual(before);
});

test('behind a return, an ended session\'s answers are not read again; Refresh reads them', async ({ page }) => {
  const { fake, session } = await site();
  await onSite(fake, (ds) => ds.endSession(session.id));
  fake.reset();
  await unlock(page, fake, '#results');
  const card = page.locator(`article[data-session="${session.id}"]`);
  await expect(card.locator('.result-card').first()).toBeVisible();
  const words = await firstCardWords(card);
  await page.getByRole('tab', { name: 'Today' }).click();
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(WAIT * 3);
  fake.reset();
  await page.getByRole('tab', { name: 'Results' }).click();
  await expect(card.locator('.result-card').first()).toBeVisible();
  await expect.poll(() => listsOf(fake), 'the list of sessions is read again behind it').toContain('sessions');
  await page.waitForTimeout(WAIT * 6);
  expect(listsOf(fake), 'an ended session\'s answers do not change by themselves').not.toContain('responses');
  expect(await firstCardWords(card)).toBe(words);
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect.poll(() => listsOf(fake), 'Refresh reads everything').toContain('responses');
});

test('a session that was live when Results kept it and has ended since is read again behind a return: never an old figure', async ({ page }) => {
  const { fake, session } = await site();
  await unlock(page, fake, '#results');
  const card = page.locator(`article[data-session="${session.id}"]`);
  await expect(card.locator('.result-card').first()).toBeVisible();
  await expect(card.locator('.glance')).toContainText('3');
  await page.getByRole('tab', { name: 'Today' }).click();
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(WAIT * 3);
  // On another device: one more guest answers, and the session is ended.
  await onSite(fake, async (ds) => {
    const section = (await ds.getSection(session.sectionIds[0])) as { questionIds: string[] };
    const track = await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger');
    await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: 'c-kroger', responses: [{ questionId: section.questionIds[0], answer: 'x', firstAnswer: 'x', attempts: 1, correct: null, answeredAt: '2026-12-08T11:00:00.000Z' }] });
    await ds.endSession(session.id);
  });
  fake.reset();
  await page.getByRole('tab', { name: 'Results' }).click();
  await expect(card.locator('.result-card').first()).toBeVisible();
  await expect.poll(() => listsOf(fake), 'its answers are read again').toContain('responses');
  await expect(card.locator('.glance'), 'the fourth guest is counted').toContainText('4');
});

test('the dashboard draws on its summaries: the check for sessions with no summary does not hold it back; a return draws it at once', async ({ page }) => {
  const { fake } = await site();
  await unlock(page, fake, '#results');
  await expect(page.locator('article[data-session] .result-card').first()).toBeVisible();
  await page.waitForTimeout(WAIT * 3);
  fake.reset();
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  const headline = page.locator('.dash__headline');
  await expect(headline).toBeVisible();
  expect(listsOf(fake), 'the whole list of sessions has not come back when the figures are drawn').not.toContain('sessions');
  const words = await headline.innerText();
  await expect.poll(() => listsOf(fake)).toContain('sessions');
  await page.getByRole('button', { name: 'Sessions', exact: true }).click();
  await expect(page.locator('article[data-session] .result-card').first()).toBeVisible();
  await page.waitForTimeout(WAIT * 3);
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(headline).toBeVisible({ timeout: WAIT - 50 });
  expect(await headline.innerText()).toBe(words); // drawn sooner than any answer can come back (each is held 300 ms)
});
