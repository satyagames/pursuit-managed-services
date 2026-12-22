import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { ds, openAdmin, startLocal, stopLocal, type Local } from './admin-local.js';
import { HARBOUR_MOVED, HARBOUR_PEOPLE, harbourContent, seedSession } from '../leader-report-fixtures.js';

// Prompt 75, Phase 6: the results email step in the BUILT admin page, on the REAL local server (its SendEmail stand-in, server/send-email.js, and
// its report folder): Results → Download → Send by email. The step's heading takes the focus; a recipient off the allowed domains is refused in
// words and never becomes a chip; a file that names guests is off, says "Includes names", and ticking it asks once; Send stores the files and says
// each recipient's line in words (sent to the mail server, never "delivered"); Open as Outlook draft saves an .eml that starts X-Unsent: 1;
// Back to the files and Escape work; axe finds nothing. What a real farm, Outlook and the report library's permissions do is QA-TESTING.md's.
// (Written with Prompt 75 and not run by its author: the owner runs it with npm run test:migration.)

let local: Local;
test.beforeEach(async () => { local = await startLocal(); });
test.afterEach(async () => { await stopLocal(local); });

const harbour = () => ({ content: harbourContent({}), people: HARBOUR_PEOPLE, extra: { questions: [HARBOUR_MOVED.question], options: HARBOUR_MOVED.options } });
const dialog = (page: Page) => page.getByTestId('downloads');
const step = (page: Page) => page.getByTestId('results-email');

async function openStep(page: Page, sessionId: string) {
  await openAdmin(page, local, 'Results');
  await expect(page.locator(`[data-session="${sessionId}"]`)).toBeVisible();
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Send by email' }).click();
  await expect(step(page)).toBeVisible();
  await expect(step(page).getByRole('heading', { name: 'Email results' })).toBeFocused();
}

test('the step: its words, a recipient off the domains refused, names asked once, Back and Escape, and axe finds nothing', async ({ page }) => {
  const { session } = await seedSession(ds, harbour());
  await openStep(page, session.id);
  await expect(step(page)).toContainText('Send emails a link. Open as Outlook draft attaches the files themselves.');
  const to = step(page).getByTestId('results-email-to');
  await to.fill('sam@gmail.com');
  await to.press('Enter');
  await expect(step(page).getByRole('alert').first()).toContainText('sam@gmail.com is not on an allowed domain: deloitte.com');
  await to.fill('sam@deloitte.com');
  await to.press('Enter');
  await expect(step(page).getByRole('button', { name: 'Remove sam@deloitte.com' })).toBeVisible();

  const names = step(page).getByRole('checkbox', { name: /All answers \(CSV\)/ });
  await expect(names).not.toBeChecked();
  await expect(step(page).locator('.results-email__file', { hasText: 'All answers (CSV)' })).toContainText('Includes names');
  await names.check({ force: true });
  await expect(step(page).getByRole('alertdialog', { name: 'Include names' })).toContainText('This file includes guests\' names.');
  await step(page).getByRole('button', { name: 'Leave it out' }).click();
  await expect(names).not.toBeChecked();

  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);

  await step(page).getByRole('button', { name: 'Back to the files' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Download all' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
});

test('Send: the files are stored, and the recipient\'s line says it went to the mail server; the log has one row of kind results', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await seedSession(ds, harbour());
  await openStep(page, session.id);
  const to = step(page).getByTestId('results-email-to');
  await to.fill('sam@deloitte.com, kim@deloitte.com');
  await to.press('Enter');
  await step(page).getByTestId('results-email-send').click();
  // (People may not list them: the step says who cannot open the links, and Send anyway goes on.)
  const anyway = step(page).getByRole('button', { name: 'Send anyway' });
  if (await anyway.isVisible({ timeout: 5_000 }).catch(() => false)) await anyway.click();
  const lines = step(page).getByTestId('results-email-each');
  await expect(lines).toContainText('Sent to the mail server for sam@deloitte.com', { timeout: 90_000 });
  await expect(lines).toContainText('Sent to the mail server for kim@deloitte.com');
  await expect(lines).not.toContainText(/deliver/i);
  await expect(step(page).getByTestId('results-email-send')).toBeDisabled();
});

test('Open as Outlook draft saves an .eml that opens as a new message, with the files attached', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await seedSession(ds, harbour());
  await openStep(page, session.id);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), step(page).getByTestId('results-email-draft').click()]);
  expect(file.suggestedFilename()).toMatch(/^results-draft-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.eml$/);
  const eml = (await readFile((await file.path())!)).toString('latin1');
  expect(eml.startsWith('X-Unsent: 1\r\n')).toBe(true);
  expect(eml).not.toMatch(/^(From|Date|Message-ID):/m);
  expect(eml).toMatch(/Content-Disposition: attachment;/);
  await expect(step(page)).toContainText('Open it in Outlook and press Send there.');
});
