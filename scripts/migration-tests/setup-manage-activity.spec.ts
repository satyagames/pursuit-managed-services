import { test, expect, type Locator, type Page } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { axeCheck, describeFindings } from './a11y-support.js';
import { isRead, newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Prompt 50, Phase E: Setup's Manage → Activity, what this page did in this visit, newest first (time, what, how it ended in a word, the counts), with
// Download as text; in the page's memory only, so keeping it and downloading it write nothing, and a reload starts again. Every Set up and Manage
// action that writes adds an entry: here Add an admin, Download a backup, Change PIN and Remove. Choosing Activity on the rail moves focus to its
// heading. Soft line endings (Chromium only, as line-endings.spec.ts): no lead line or paragraph of two or more lines ends on one word shorter than 8
// characters. No sideways scroll at 1440 or 1024 px; axe finds nothing. In Chromium and WebKit.

const shots = fileURLToPath(new URL('../../test-results/setup/', import.meta.url));
const OWNER = { Id: 42, Title: 'Casey Example', IsSiteAdmin: true };

/** A site owner's site: Kroger on 11 Oct, Domino's live on 8 Dec; two admins. */
async function managedSite(fake: Fake = newFake({ user: OWNER })) {
  fake.add('adminusers', { AppId: 'admin-asha', Title: 'Asha Rao', Name: 'Asha Rao', PinHash: 'a'.repeat(64) });
  fake.add('adminusers', { AppId: 'admin-ben', Title: 'Ben Ode', Name: 'Ben Ode', PinHash: 'b'.repeat(64) });
  await seedAndGoLive(fake, 'c-kroger', '2026-10-11');
  await onSite(fake, async (ds) => { await ds.activateClient('c-dominos', '2026-12-08'); });
  return fake;
}

async function openSetup(page: Page, fake: Fake, { width = 1280 } = {}) {
  await serveSharePoint(page, fake);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(pageUrl('setup.html'));
  await expect(page.getByTestId('overview-version')).toContainText('ready');
}

const activity = (page: Page) => page.getByRole('region', { name: 'Activity', exact: true });
const pins = (page: Page) => page.getByRole('region', { name: 'PIN list', exact: true });
const rail = (page: Page) => page.getByRole('navigation', { name: 'Setup areas' });
const entries = (page: Page) => activity(page).getByTestId('activity-list').getByRole('listitem');

/** Four actions that write: Add an admin, Download a backup, Change PIN and Remove (in that order). */
async function doFourThings(page: Page) {
  const admins = page.getByRole('region', { name: 'Admins', exact: true });
  await admins.getByLabel('Name').fill('Dee Park');
  await admins.getByLabel('PIN (6 to 12 digits)').fill('481516');
  await admins.getByLabel('The same PIN again').fill('481516');
  await admins.getByRole('button', { name: 'Add an admin' }).click();
  await expect(page.getByTestId('admin-status')).toContainText('Added Dee Park.');
  const backup = page.getByRole('region', { name: 'Backup', exact: true });
  await backup.getByRole('button', { name: 'Download a backup' }).click();
  await expect(backup.getByTestId('backup-status')).toContainText('Backup ready: ');
  await pins(page).getByRole('button', { name: 'Change the PIN of Asha Rao' }).click();
  await page.getByLabel('New PIN (6 to 12 digits)').fill('730561');
  await page.getByLabel('The new PIN again').fill('730561');
  await pins(page).getByRole('button', { name: 'Save the new PIN' }).click();
  await expect(pins(page).getByTestId('pins-status')).toContainText('Changed the PIN of Asha Rao.');
  await pins(page).getByRole('button', { name: 'Remove Ben Ode...' }).click();
  await page.getByTestId('pin-remove-phrase').fill('Ben Ode');
  await page.getByTestId('pin-remove-run').click();
  await expect(page.getByTestId('pin-remove-report')).toHaveText('Removed Ben Ode. 2 admins are left.');
}

test.beforeAll(async () => { await mkdir(shots, { recursive: true }); });

test('every action adds an entry, newest first, with how it ended in a word; Download as text writes nothing; a reload starts again', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await expect(activity(page).getByTestId('activity-count')).toHaveText('Nothing yet: actions that change the site are listed here as they run.');
  await expect(activity(page).getByTestId('activity-download')).toBeDisabled();
  await expect(rail(page).getByRole('link', { name: /^Activity/ })).toContainText('Optional');

  await doFourThings(page);
  await expect(activity(page).getByTestId('activity-count')).toHaveText('4 entries in this visit.');
  await expect(entries(page).locator('strong')).toHaveText(['Remove an admin', 'Change PIN', 'Backup', 'Add an admin']);
  await expect(entries(page).locator('.setup-log__outcome')).toHaveText(['Done', 'Done', 'Done', 'Done']);
  await expect(entries(page).nth(3)).toContainText('Added Dee Park.');
  await expect(entries(page).nth(0).locator('time')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
  await expect(page.locator('body')).not.toContainText('730561');
  await expect(rail(page).getByRole('link', { name: /^Activity/ })).toContainText('Ready');

  fake.reset();
  const waiting = page.waitForEvent('download');
  await activity(page).getByTestId('activity-download').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toMatch(/^pms-setup-activity-[a-z0-9-]+-\d{4}-\d{2}-\d{2}-\d{4}\.txt$/);
  const text = await readFile((await download.path())!, 'utf8');
  expect(text.split('\n').slice(0, 4)).toEqual([
    expect.stringMatching(/ Setup: what this page did in this visit$/),
    expect.stringMatching(/^Site: /),
    expect.stringMatching(/^Written down: /),
    'This record was kept in the page only: nothing of it was written to SharePoint.',
  ]);
  expect(text.indexOf('Remove an admin')).toBeLessThan(text.indexOf('Add an admin'));
  expect(fake.requests.filter((entry) => !isRead(entry)), 'the record and its download write nothing').toEqual([]);

  await page.reload();
  await expect(page.getByTestId('overview-version')).toContainText('ready');
  await expect(activity(page).getByTestId('activity-count')).toContainText('Nothing yet');
});

test('a refused or stopped action is listed too, in words', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  const admins = page.getByRole('region', { name: 'Admins', exact: true });
  await admins.getByLabel('Name').fill('Eve Lin');
  await admins.getByLabel('PIN (6 to 12 digits)').fill('481516');
  await admins.getByLabel('The same PIN again').fill('999999');
  await admins.getByRole('button', { name: 'Add an admin' }).click();
  await expect(page.getByTestId('admin-status')).toContainText('Not added: ');
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page).first().locator('.setup-log__outcome')).toHaveText('Failed');
  await expect(entries(page).first()).toContainText('Not added: ');
});

test('choosing Activity on the rail moves focus to its heading', async ({ page }) => {
  const fake = await managedSite();
  await openSetup(page, fake);
  await rail(page).getByRole('link', { name: /^Activity/ }).click();
  await expect(page.getByRole('heading', { name: 'Activity', exact: true })).toBeFocused();
});

/** The words of each line a reader sees (as line-endings.spec.ts counts them). */
async function lastLine(target: Locator) {
  return target.evaluate((element) => {
    const lines: { top: number; words: string[] }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      const words = /[^ \t\n\r]+/g;
      for (let match = words.exec(text); match; match = words.exec(text)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        for (const rect of range.getClientRects()) {
          if (rect.width === 0) continue;
          const line = lines.find((one) => Math.abs(one.top - rect.top) < rect.height / 2);
          if (line) line.words.push(match[0]); else lines.push({ top: rect.top, words: [match[0]] });
        }
      }
    }
    lines.sort((a, b) => a.top - b.top);
    return { count: lines.length, last: lines.at(-1)?.words ?? [] };
  });
}

for (const width of [1440, 1024]) {
  test(`Activity: no sideways scroll at ${width} px, no lead line ends on one short word, and axe finds nothing`, async ({ page, browserName }, info) => {
    const fake = await managedSite();
    await openSetup(page, fake, { width });
    await doFourThings(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.evaluate(() => document.getElementById('activity-heading')?.closest('section')?.scrollIntoView({ block: 'start' }));
    await expect(rail(page).getByRole('link', { name: /^Activity/ }), 'the rail follows the page to Activity').toHaveAttribute('aria-current', 'location');
    await page.screenshot({ path: `${shots}manage-activity-${width}-${info.project.name}.png`, fullPage: false });
    if (browserName === 'chromium') {
      const lone: string[] = [];
      for (const one of await page.locator('.setup-shell .setup-lead, .setup-shell .setup-card p.muted').all()) {
        if (!(await one.isVisible())) continue;
        const { count, last } = await lastLine(one);
        if (count >= 2 && last.length === 1 && last[0].length < 8) lone.push(`"${last[0]}" in "${((await one.textContent()) ?? '').trim().slice(0, 80)}"`);
      }
      expect(lone, 'no lead line ends on one short word').toEqual([]);
      expect(describeFindings((await axeCheck(page, `setup manage activity ${width}`)).findings)).toBe('');
    }
  });
}
