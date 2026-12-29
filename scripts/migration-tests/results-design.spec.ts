import { expect, test, type Page } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';
import { expectFieldValue, optionWords } from './fields.js';

// Prompt 56, Phase 5: Results > Sessions as the Dec 11 design draws it (pages 47 to 54). The head with its eyebrow, Refresh and the time; the
// row with the view switch, Hide names and Download; the three figures in one strip; the sessions' card; the chosen session's card with
// "At a glance"; Charts and People as panels; a guest a row under six heads; Restart, Remove a visit and the files as dialogs; 36 px
// controls. What each action asks of the site is pinned where it always was (results-restart-inline, review-9b, leader-report, session-delete).

const PIN = '2468';

async function site() {
  const fake = newFake();
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: sha256Hex(PIN) });
  const session = await seedAndGoLive(fake, 'c-kroger', '2026-12-08');
  const tracks = await onSite(fake, async (ds) => {
    const made = [];
    for (let index = 0; index < 3; index += 1) made.push(await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger'));
    const section = (await ds.getSection(session.sectionIds[0])) as { questionIds: string[] };
    await ds.saveParticipantResponses({ trackId: made[1].id, sessionId: session.id, clientId: 'c-kroger', responses: [{ questionId: section.questionIds[0], answer: 'x', firstAnswer: 'x', attempts: 1, correct: null, answeredAt: '2026-12-08T10:00:00.000Z' }] });
    return made as { id: string }[];
  });
  const rows = fake.lists.get('tracks')!;
  tracks.forEach((track, index) => Object.assign(rows.find((row) => row.AppId === track.id)!, { ParticipantName: `Person ${index + 1}`, CreatedAt: `2026-12-08T09:0${index}:00.000Z`, ...(index === 1 ? { ResumeCount: 2 } : {}) }));
  return { fake, session, tracks };
}

async function openResults(page: Page, fake: Fake, sessionId: string) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${pageUrl('admin.html')}#results`);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.locator(`article[data-session="${sessionId}"]`)).toBeVisible();
}
const card = (page: Page, sessionId: string) => page.locator(`article[data-session="${sessionId}"]`);
const rowNamed = (page: Page, name: string) => page.locator('article[data-session] li.row').filter({ has: page.locator('.row__title', { hasText: name }) });

test('the head, the row under it, the strip and the two cards are the design\'s (pages 47 and 48)', async ({ page }) => {
  const { fake, session } = await site();
  await openResults(page, fake, session.id);
  const head = page.locator('.results-head');
  await expect(head.locator('.page-eyebrow')).toHaveText('Session reporting');
  await expect(head.getByRole('heading', { name: 'Results' })).toBeVisible();
  await expect(head.locator('.page-desc')).toHaveText('How each session went: open one for its charts, the people who took part and the reports for leaders.');
  await expect(head.getByRole('button', { name: 'Refresh' })).toBeVisible();
  await expect(head.getByTestId('results-updated')).toContainText('Updated');
  const row = page.locator('.results-actions');
  await expect(row.getByRole('button', { name: 'Sessions' })).toHaveAttribute('aria-pressed', 'true');
  await expect(row.getByRole('checkbox', { name: 'Hide names' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Download' })).toBeEnabled();
  // The strip: a label over each figure, a line under it.
  const lead = page.getByTestId('results-lead');
  await expect(lead.locator('[data-lead="guests"]')).toHaveText('Guests3');
  await expect(lead.locator('[data-lead="completion"]')).toContainText('Finished every activity');
  await expect(lead.locator('[data-lead="completion"]')).toContainText('0 of 3 guests');
  await expect(lead.locator('[data-lead="shift"]')).toContainText('Confidence shift');
  // The sessions' card, and the chosen session's.
  const list = page.getByRole('navigation', { name: 'Sessions' });
  await expect(list.getByRole('heading', { name: 'Sessions' })).toBeVisible();
  await expect(list).toContainText('Open a session to see its results.');
  await expect(list.locator(`[data-open-session="${session.id}"]`)).toContainText('8 Dec 2026');
  // (Prompt 71, the owner, 17 Dec 2026: Results says the one rule's word; the session AppSettings names is Live there too, as on Today and Clients.)
  await expect(list.locator(`[data-open-session="${session.id}"]`).locator('.session-list__status')).toHaveText(/^Live \| \d+$/); // (Prompt 72: every live session's chip carries how many joined; it was "Live")
  const chosen = card(page, session.id);
  await expect(chosen.locator('.page-eyebrow')).toHaveText('Selected session');
  await expect(chosen).toContainText('Tue, 8 December 2026');
  await expect(chosen.getByRole('link', { name: /^Live display/ })).toBeVisible(); // (Prompt 78: a link, to a new tab)
  await expect(chosen.getByRole('heading', { name: 'At a glance' })).toBeVisible();
  await expect(chosen.locator('[data-glance]')).toHaveText(['Joined3', 'Answered1', 'Total answers1', 'Finished every activity0 of 3']);
  await expect(chosen.getByTestId('live-refresh-note')).toHaveText('Live results refresh every 15 seconds on SharePoint, and every few seconds locally.');
  await expect(chosen.locator('details.tally > summary')).toContainText('One card per question, grouped by activity.');
  // Every button of the screen is the design's 36 px (the pager's and the file rows aside).
  const heights = await page.locator('#admin-panel .btn:visible').evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().height)));
  expect(heights.length).toBeGreaterThan(3);
  expect(heights.filter((height) => height !== 36), 'every .btn is 36 px high').toEqual([]);
});

test.describe('in a time zone of its own', () => {
  // The row says when a guest joined in the browser's own time, so the test says which: on a computer half an hour off UTC, 9:01 there is 2:31 here.
  test.use({ timezoneId: 'America/New_York', locale: 'en-US' });
  test('People: a guest a row under six heads, with the facts the one line held (page 49)', async ({ page }) => {
    const { fake, session } = await site();
    await openResults(page, fake, session.id);
    await card(page, session.id).getByRole('button', { name: /^People/ }).click();
    await expect(page.getByTestId('guest-heads').locator('span')).toHaveText(['Guest', 'Answers', 'Joined / method', 'Visit history', 'Status', 'Actions']);
    const row = rowNamed(page, 'Person 2');
    await expect(row.locator('[data-cell="answers"]')).toContainText(/^1 of \d+/);
    await expect(row.locator('[data-cell="joined"]'), '09:01 UTC, in New York').toHaveText(/4:01\sAM · Participant link$/);
    await expect(row.locator('[data-cell="history"]')).toHaveText('Resumed 2×');
    await expect(row).toContainText('In progress');
    await expect(row.getByRole('button', { name: 'Restart...' })).toBeVisible();
    await expect(rowNamed(page, 'Person 1').locator('[data-cell="history"]')).toHaveText('—');
    await expect(rowNamed(page, 'Person 1').getByRole('button', { name: 'Remove...' })).toBeVisible();
  });
});

test('Remove... asks in a dialog of the page, and only "Remove visit" removes (page 51)', async ({ page }) => {
  const { fake, session, tracks } = await site();
  await openResults(page, fake, session.id);
  await card(page, session.id).getByRole('button', { name: /^People/ }).click();
  let asked = 0;
  page.on('dialog', (dialog) => { asked += 1; void dialog.dismiss(); });
  await rowNamed(page, 'Person 1').getByRole('button', { name: 'Remove...' }).click();
  const dialog = page.getByRole('dialog', { name: "Remove Person 1's visit?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('This visit has no answers to keep. Removing it deletes this visit from the session only.');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(fake.item('tracks', tracks[0].id), 'Cancel removes nothing').toBeTruthy();
  await rowNamed(page, 'Person 1').getByRole('button', { name: 'Remove...' }).click();
  await dialog.getByRole('button', { name: 'Remove visit' }).click();
  await expect(page.getByText('Person 1 removed')).toBeVisible();
  await expect(rowNamed(page, 'Person 1')).toHaveCount(0);
  expect(asked, 'the browser\'s own confirm is never used').toBe(0);
});

test('Download opens "Download session results": five files in three groups, and Download all makes them in turn (page 54)', async ({ page }) => {
  test.setTimeout(120_000);
  const { fake, session } = await site();
  await openResults(page, fake, session.id);
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  const dialog = page.getByRole('dialog', { name: 'Download session results' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Files are prepared in your browser. Nothing is stored.');
  for (const group of ['For leaders', 'For the room', 'Data']) await expect(dialog.getByRole('group', { name: group })).toBeVisible();
  for (const name of ['Leader report (PDF)', 'PDF pack', 'PowerPoint pack', 'Summary by activity (CSV)', 'All answers (CSV)']) await expect(dialog.getByRole('button', { name, exact: true })).toBeEnabled();
  await expect(dialog.getByRole('group', { name: 'Look' }).getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).toContainText('5 files available');
  const files: string[] = [];
  page.on('download', (download) => files.push(download.suggestedFilename()));
  await dialog.getByRole('button', { name: 'Download all' }).click();
  await expect(dialog.locator('.report-exports__status')).toHaveText('Saved all 5 files', { timeout: 90_000 });
  expect(files.map((name) => name.replace(/^(.*?)-(?:c-kroger|\d).*(\.\w+)$/, '$1$2')).sort()).toEqual(expect.arrayContaining([expect.stringMatching(/^leader-report.*\.pdf$/), expect.stringMatching(/\.pptx$/), expect.stringMatching(/^summary-by-activity.*\.csv$/), expect.stringMatching(/^participant-answers.*\.csv$/)]));
  expect(files.length).toBe(5);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.results-actions').getByRole('button', { name: 'Download' })).toBeFocused();
});

test('Restart... opens a dialog: the very beginning, or the start of an activity chosen in a select (page 50)', async ({ page }) => {
  const { fake, session } = await site();
  await openResults(page, fake, session.id);
  await card(page, session.id).getByRole('button', { name: /^People/ }).click();
  await rowNamed(page, 'Person 2').getByRole('button', { name: 'Restart...' }).click();
  const dialog = page.getByRole('dialog', { name: 'Restart Person 2' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Choose where this guest should start again. Only their answers from that point onward will be removed.');
  await expect(dialog.getByRole('radiogroup', { name: 'Restart point' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: /Very beginning/ })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Restart guest' }), 'nothing is chosen at first').toBeDisabled();
  await expect(dialog.getByRole('combobox', { name: 'Activity' })).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'Start of an activity' }).check();
  await expectFieldValue(dialog.getByRole('combobox', { name: 'Activity' }), session.sectionIds[0]);
  expect((await optionWords(dialog.getByRole('combobox', { name: 'Activity' })))[0]).toMatch(/^01 · .+ \(1 of \d+ answered/);
  await expect(dialog.getByRole('button', { name: 'Restart guest' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(rowNamed(page, 'Person 2').getByRole('button', { name: 'Restart...' })).toBeFocused();
});
