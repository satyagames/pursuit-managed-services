import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ds, openAdmin, startLocal, stopLocal, type Local } from './admin-local.js';
import { openDownload } from './live-wall-support.js';
import { HARBOUR_MOVED, HARBOUR_PEOPLE, harbourContent, seedSession } from '../leader-report-fixtures.js';

// Prompt 75, Phase 6: the results email step in the BUILT admin page, on the REAL local server (its SendEmail stand-in, server/send-email.js, and
// its report folder): Results → Download → Send by email. To takes the focus; a recipient off the allowed domains is refused in
// words and never becomes a chip; a file that names guests is off, says "Includes names", and ticking it asks once; Send stores the files and says
// each recipient's line in words (sent to the mail server, never "delivered"); Open as Outlook draft saves an .eml that starts X-Unsent: 1;
// Back to downloads and Escape work; axe finds nothing. What a real farm, Outlook and the report library's permissions do is QA-TESTING.md's.
// Prompt 80: the dialog is the compact one: Send email alone in the bottom row, Back to downloads and a named X at the top, the whole of it in a
// 1366 x 768 window with nothing to scroll, words of 16 px or more and targets of 44 px; the Outlook draft is a button of the Download dialog.
// (The Dashboard's opener is leader-dashboard.spec.ts's; the Delete warning's Download, with no email, is session-delete.spec.ts's.)

let local: Local;
test.beforeEach(async () => { local = await startLocal(); });
test.afterEach(async () => { await stopLocal(local); });

const harbour = () => ({ content: harbourContent({}), people: HARBOUR_PEOPLE, extra: { questions: [HARBOUR_MOVED.question], options: HARBOUR_MOVED.options } });
const dialog = (page: Page) => page.getByTestId('downloads');
const step = (page: Page) => page.getByTestId('results-email');

/** What the local server's SendEmail stand-in "sent", oldest first (nothing leaves this computer). */
const sentMail = async () => (await readFile(path.join(local.dir, 'mail-sent.jsonl'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((line) => JSON.parse(line) as { to: string });

async function openStep(page: Page, sessionId: string) {
  await openAdmin(page, local, 'Results');
  await expect(page.locator(`[data-session="${sessionId}"]`)).toBeVisible();
  // (From the keyboard: Safari gives a clicked button no focus, so there would be none to give back when the dialog closes.)
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).press('Enter');
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Send by email' }).click();
  await expect(step(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Send by email' })).toBeVisible();
  await expect(step(page).getByTestId('results-email-to')).toBeFocused();
}

test('the step: its words, a recipient off the domains refused, names asked once, Back and Escape, and axe finds nothing', async ({ page }) => {
  const { session } = await seedSession(ds, harbour());
  await openStep(page, session.id);
  await expect(dialog(page)).toContainText('Sends each recipient a link to the chosen reports.');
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
  // (A click, not check(): the box stays unticked until the question is answered.)
  const ask = step(page).getByRole('alertdialog', { name: 'Include names' });
  await names.click();
  await expect(ask).toContainText('This file includes guests\' names.');
  await expect(names, 'not ticked while it asks').not.toBeChecked();
  await step(page).getByRole('button', { name: 'Leave it out' }).click();
  await expect(ask).toHaveCount(0);
  await expect(names).not.toBeChecked();

  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);

  // Left out, it asks again; included, it is ticked, and it does not ask a second time.
  await names.click();
  await step(page).getByRole('button', { name: 'Include it' }).click();
  await expect(names).toBeChecked();
  await names.uncheck();
  await names.check();
  await expect(ask).toHaveCount(0);

  await dialog(page).getByRole('button', { name: 'Back to downloads' }).click();
  await expect(page.getByRole('dialog', { name: 'Download session results' }).getByRole('button', { name: 'Download all' })).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Send by email' }), 'the focus goes back to the button that opened it').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.results-actions').getByRole('button', { name: 'Download' })).toBeFocused();
});

test('Send: the files are stored, and the recipient\'s line says it went to the mail server; the log has a row of kind results for each', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await seedSession(ds, harbour());
  await openStep(page, session.id);
  const to = step(page).getByTestId('results-email-to');
  await to.fill('sam@deloitte.com, kim@deloitte.com');
  await to.press('Enter');
  await step(page).getByTestId('results-email-send').click();
  // People lists neither of them: the step says who cannot open the links and sends nothing until Send anyway.
  const cannot = step(page).getByTestId('results-email-cannot-open');
  for (const who of ['sam', 'kim']) await expect(cannot).toContainText(`${who}@deloitte.com can't open the links: they don't have access to the results site.`);
  expect(await sentMail(), 'nothing goes before the answer').toEqual([]);
  await cannot.getByRole('button', { name: 'Send anyway' }).click();
  const lines = step(page).getByTestId('results-email-each');
  await expect(lines).toContainText('Sent to the mail server for sam@deloitte.com', { timeout: 90_000 });
  await expect(lines).toContainText('Sent to the mail server for kim@deloitte.com');
  await expect(lines).not.toContainText(/deliver/i);
  await expect(step(page).getByTestId('results-email-send')).toBeDisabled();
  // One message each, and a row of the log for each.
  expect((await sentMail()).map((mail) => mail.to)).toEqual(['sam@deloitte.com', 'kim@deloitte.com']);
  const log = JSON.parse(await readFile(path.join(local.dir, 'mailoutbox.json'), 'utf8')) as { toEmail: string; kind: string; status: string; targetUser: string }[];
  expect(log.map(({ toEmail, kind, status, targetUser }) => ({ toEmail, kind, status, targetUser })))
    .toEqual(['sam', 'kim'].map((who) => ({ toEmail: `${who}@deloitte.com`, kind: 'results', status: 'Sent', targetUser: session.id })));
});

test('Send by email fits a 1366 x 768 window whole: one button at the bottom, the way back and a named X at the top, 16 px words, 44 px targets', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const { session } = await seedSession(ds, harbour());
  await openStep(page, session.id);
  await expect(step(page).locator('.results-email__file')).toHaveCount(5);
  await expect(step(page)).toContainText('2 of 5 selected');
  const fits = () => dialog(page).evaluate((box: HTMLElement) => ({ height: box.getBoundingClientRect().height, over: box.scrollHeight - box.clientHeight, wide: box.scrollWidth - box.clientWidth }));
  let size = await fits();
  expect(size.height).toBeLessThanOrEqual(768);
  expect(size.over, 'nothing to scroll').toBeLessThanOrEqual(0);
  expect(size.wide).toBeLessThanOrEqual(0);

  // (With a recipient and every report ticked it still fits.)
  await step(page).getByTestId('results-email-to').fill('sam@deloitte.com');
  await step(page).getByTestId('results-email-to').press('Enter');
  await step(page).getByRole('checkbox', { name: 'Select all' }).click();
  await expect(step(page).getByRole('alertdialog', { name: 'Include names' })).toContainText('These files include guests\' names.');
  await step(page).getByRole('button', { name: 'Include them' }).click();
  await expect(step(page)).toContainText('5 of 5 selected');
  size = await fits();
  expect(size.over, 'nothing to scroll with a recipient and five reports').toBeLessThanOrEqual(0);

  await expect(step(page).locator('.results-email__actions').getByRole('button')).toHaveText(['Send email']);
  await expect(dialog(page).getByRole('button', { name: 'Open as Outlook draft' })).toHaveCount(0);
  const [box, back, close, send] = await Promise.all([dialog(page), dialog(page).getByRole('button', { name: 'Back to downloads' }), dialog(page).getByRole('button', { name: 'Close', exact: true }), step(page).getByTestId('results-email-send')].map((each) => each.boundingBox()));
  expect(back!.x - box!.x, 'at the left').toBeLessThan(40);
  expect(back!.y - box!.y, 'at the top').toBeLessThan(40);
  expect(box!.x + box!.width - close!.x - close!.width, 'at the right').toBeLessThan(40);
  expect(close!.y - box!.y, 'at the top').toBeLessThan(40);
  expect(box!.x + box!.width - send!.x - send!.width, 'Send email at the right').toBeLessThan(40);

  const small = await dialog(page).evaluate((root: HTMLElement) => {
    const found: string[] = [];
    for (const each of root.querySelectorAll<HTMLElement>('*')) {
      const own = [...each.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()) || each.matches('input:not([type="checkbox"]), textarea');
      if (own && parseFloat(getComputedStyle(each).fontSize) < 16) found.push(`${each.className || each.tagName}: ${getComputedStyle(each).fontSize}`);
    }
    for (const each of root.querySelectorAll<HTMLElement>('button, label:has(input[type="checkbox"]), input:not([type="checkbox"]), textarea')) {
      const { width, height } = each.getBoundingClientRect();
      if (height < 43.5 || width < 43.5) found.push(`${each.textContent!.trim() || each.getAttribute('aria-label') || each.id}: ${Math.round(width)} x ${Math.round(height)}`);
    }
    return found;
  });
  expect(small).toEqual([]);

  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.results-actions').getByRole('button', { name: 'Download' }), 'the focus goes back to the page').toBeFocused();
});

test('Open as Outlook draft, in the Download dialog, saves an .eml that opens as a new message, with all the files attached once names are included, and no second dialog', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await seedSession(ds, harbour());
  await openAdmin(page, local, 'Results');
  await expect(page.locator(`[data-session="${session.id}"]`)).toBeVisible();
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  await expect(dialog(page)).toContainText('Downloads an .eml draft with all 5 reports attached.');
  await expect(dialog(page)).toContainText('5 files available');
  const opener = dialog(page).getByRole('button', { name: 'Open as Outlook draft' });
  const ask = dialog(page).getByRole('alertdialog', { name: 'Include names' });
  await opener.click();
  await expect(ask).toContainText('Leader report and All answers include guests\' names. Attach them?');
  await expect(ask.getByRole('button', { name: 'Leave them out' }), 'the keyboard starts on the answer that shares less').toBeFocused();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((each) => each.id)).toEqual([]);
  // Closed with no answer, nothing is made, and the question is gone the next time.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  await expect(opener).toBeEnabled();
  await expect(ask).toHaveCount(0);

  await opener.click();
  // (Pressed twice, as people do: Stop, drawn where the question was, is not under the second press.)
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), ask.getByRole('button', { name: 'Include them' }).dblclick()]);
  await expect(ask).toHaveCount(0);
  expect(file.suggestedFilename()).toMatch(/^results-draft-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.eml$/);
  const eml = (await readFile((await file.path())!)).toString('latin1');
  expect(eml.startsWith('X-Unsent: 1\r\n')).toBe(true);
  expect(eml).not.toMatch(/^(From|Date|Message-ID):/m);
  expect(eml.match(/Content-Disposition: attachment;/g)).toHaveLength(5);
  await expect(dialog(page)).toContainText('Open it in Outlook and press Send there.');
  await expect(step(page)).toHaveCount(0);
  await expect(dialog(page).getByRole('button', { name: 'Download all' })).toBeEnabled();
});

test('the draft with the names left out has the three files that name nobody; with Hide names on it does not ask, and has all five', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await seedSession(ds, harbour());
  await openAdmin(page, local, 'Results');
  await expect(page.locator(`[data-session="${session.id}"]`)).toBeVisible();
  const attached = async (press: () => Promise<void>) => {
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), press()]);
    const eml = (await readFile((await file.path())!)).toString('latin1');
    return [...eml.matchAll(/Content-Disposition: attachment;\s+filename="([^"]+)"/g)].map(([, name]) => name.split('.').pop());
  };
  const opener = dialog(page).getByRole('button', { name: 'Open as Outlook draft' });
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  await opener.click();
  expect(await attached(() => dialog(page).getByRole('button', { name: 'Leave them out' }).click())).toEqual(['pdf', 'pptx', 'csv']);
  await expect(opener).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'Hide names' }).check();
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  expect(await attached(() => opener.click())).toEqual(['pdf', 'pdf', 'pptx', 'csv', 'csv']);
  await expect(dialog(page).getByRole('alertdialog')).toHaveCount(0);
});

test('the Live display opens the same dialog; its files never name a guest, so its draft does not ask, and Send by email turns to the same step', async ({ page }) => {
  test.setTimeout(120_000);
  const { session } = await seedSession(ds, harbour());
  await openAdmin(page, local, 'Results');
  await expect(page.locator(`[data-session="${session.id}"]`)).toBeVisible();
  await page.evaluate((id) => { window.location.hash = `#live-display/${id}/wall`; }, session.id);
  await openDownload(page);
  const opener = dialog(page).getByRole('button', { name: 'Open as Outlook draft' });
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), opener.click()]);
  await expect(dialog(page).getByRole('alertdialog')).toHaveCount(0);
  const eml = (await readFile((await file.path())!)).toString('latin1');
  expect(eml.match(/Content-Disposition: attachment;/g)).toHaveLength(5);
  await expect(opener).toBeEnabled();
  await dialog(page).getByRole('button', { name: 'Send by email' }).click();
  await expect(step(page).locator('.results-email__file')).toHaveCount(5);
  await expect(step(page)).not.toContainText('Includes names');
  await dialog(page).getByRole('button', { name: 'Back to downloads' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Download all' })).toBeVisible();
});

test('a draft whose files cannot be made says so in the Download dialog, and the buttons work again', async ({ page }) => {
  const { session } = await seedSession(ds, harbour());
  await openAdmin(page, local, 'Results');
  await expect(page.locator(`[data-session="${session.id}"]`)).toBeVisible();
  await page.locator('.results-actions').getByRole('button', { name: 'Download' }).click();
  await stopLocal(local);
  await dialog(page).getByRole('button', { name: 'Open as Outlook draft' }).click();
  await dialog(page).getByRole('button', { name: 'Include them' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText(/\w/, { timeout: 25_000 });
  await expect(dialog(page).getByRole('button', { name: 'Open as Outlook draft' })).toBeEnabled();
});
