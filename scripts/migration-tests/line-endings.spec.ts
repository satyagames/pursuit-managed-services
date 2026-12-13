import { test, expect, type Locator, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { open, settled, site } from './explain-support.js';
import { onSite } from './sharepoint.js';
import { plannedSession } from './today-support.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';

// Prompt 46: soft line endings on the admin page (styles/admin/text.css, lib/admin/text-wrap.js, admin/ui/Lines.svelte), at 1024, 1280, 1440
// and 1920 px. Today's description is one line at 1280 and up (live and not live; Prompt 52, v2 design page 3: one sentence, which was two), in every browser that runs. In
// Chromium only (WebKit and Firefox may not know `text-wrap: pretty`), on every screen of the walk-through: a paragraph of two or more lines
// never ends on one word shorter than 8 characters, no line of a balanced title is shorter than 40% of its longest, and buttons, chips, table
// headers and the pager never wrap. Lines are counted from the words' boxes (Range.getClientRects), so the check reads what the reader sees.
// Pictures of each screen go to test-results/line-endings/<PMS_SHOT or "after">-<screen>-<width>.png (not committed). The BUILT admin page on
// the mocked SharePoint (explain-support.ts), signed in as a Super admin.

const out = fileURLToPath(new URL('../../test-results/line-endings/', import.meta.url));
const SHOT = process.env.PMS_SHOT ?? 'after';
const WIDTHS = [1024, 1280, 1440, 1920] as const;

/** What a reader sees of an element's words: each line's words, its left and right edge. A non-breaking space keeps two words one. */
type Line = { words: string[]; left: number; right: number };

async function linesOf(target: Locator): Promise<Line[]> {
  return target.evaluate((element) => {
    const lines: { top: number; words: string[]; left: number; right: number }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      const words = /[^ \t\n\r]+/g;
      for (let match = words.exec(text); match; match = words.exec(text)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        // (A word that itself breaks over two lines, in an address, counts on each.)
        for (const rect of range.getClientRects()) {
          if (rect.width === 0) continue;
          const line = lines.find((one) => Math.abs(one.top - rect.top) < rect.height / 2);
          if (line) { line.words.push(match[0]); line.left = Math.min(line.left, rect.left); line.right = Math.max(line.right, rect.right); }
          else lines.push({ top: rect.top, words: [match[0]], left: rect.left, right: rect.right });
        }
      }
    }
    return lines.sort((a, b) => a.top - b.top).map(({ words, left, right }) => ({ words, left, right }));
  });
}

const READING = ['.page-desc', '.card-sub', '.hint', '.adm-message', '.notice', 'dialog p', '.confirm__lead', '.brand__caption'];
const BALANCED = ['.shell__body h2', '.shell__body h3', 'dialog h2', '.page-desc'];
const WHOLE = ['.shell__body .btn', '.shell__body .chip', '.shell__body table:not([class*="grid"], .shift__bars) > thead th', '.pager__line', '.pager__say', 'dialog .btn', '.ws__name'];

/** Every visible element of `selectors`, as a locator each. */
async function visible(page: Page, selectors: string[]) {
  const all: Locator[] = [];
  for (const selector of selectors) {
    // (Prompt 52: a heading kept for screen readers alone, .sr-only, is 1 px wide and draws no line on the screen.)
    for (const one of await page.locator(selector).all()) if (await one.isVisible() && !(await one.evaluate((element) => Boolean(element.closest('.sr-only'))))) all.push(one);
  }
  return all;
}

const say = async (one: Locator) => (await one.evaluate((element) => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}: "${(element.textContent ?? '').trim().slice(0, 90)}"`));

/** The faults of soft line endings on the screen as it is now; [] when there are none. */
async function faults(page: Page): Promise<string[]> {
  const found: string[] = [];
  for (const one of await visible(page, READING)) {
    // A paragraph whose sentences are stacked (Lines) is checked line by line.
    const parts = (await one.locator('.line').count()) ? await one.locator('.line').all() : [one];
    for (const part of parts) {
      const lines = await linesOf(part);
      const last = lines.at(-1);
      if (lines.length >= 2 && last && last.words.length === 1 && last.words[0].length < 8) found.push(`lone last word "${last.words[0]}" in ${await say(part)}`);
    }
  }
  for (const one of await visible(page, BALANCED)) {
    const parts = (await one.locator('.line').count()) ? await one.locator('.line').all() : [one];
    for (const part of parts) {
      const lines = await linesOf(part);
      if (lines.length < 2) continue;
      const widths = lines.map((line) => line.right - line.left);
      if (Math.min(...widths) < 0.4 * Math.max(...widths)) found.push(`uneven title (${widths.map(Math.round).join(' / ')} px) in ${await say(part)}`);
    }
  }
  for (const one of await visible(page, WHOLE)) {
    if ((await linesOf(one)).length > 1) found.push(`wraps: ${await say(one)}`);
  }
  return found;
}

/** Looks at the screen at every width: its picture, and its faults (Chromium only). */
async function walk(page: Page, name: string, browserName: string, ready: (page: Page) => Promise<void> = async () => {}) {
  const found: string[] = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${out}${SHOT}-${name}-${width}.png`, fullPage: true });
    if (browserName === 'chromium') found.push(...(await faults(page)).map((fault) => `${width}px ${fault}`));
  }
  expect(found, `${name}: soft line endings`).toEqual([]);
}

const TODAY_LINE = 'View the day’s sessions and prepare each one to go live.';
/** Today's description: exactly one line at 1280 and up, its one sentence (Prompt 52, v2 design page 3): today's, or on another day (a live
 * session of the site's own day) that day's. */
async function oneLine(page: Page) {
  const line = page.getByTestId('today-line');
  const isToday = (await page.getByTestId('today-title').textContent())?.trim() === 'Today';
  for (const width of WIDTHS.filter((one) => one >= 1280)) {
    await page.setViewportSize({ width, height: 900 });
    const lines = await linesOf(line);
    expect(lines.length, `${width}px: one line`).toBe(1);
    const said = lines[0].words.join(' ').replaceAll('\u00a0', ' ');
    if (isToday) expect(said, `${width}px: the sentence`).toBe(TODAY_LINE);
    else expect(said, `${width}px: the sentence`).toMatch(/^(Review sessions from this date|View and prepare the sessions scheduled for this date|View the schedule for the selected date)\.$/);
  }
}

test.beforeAll(async () => { await mkdir(out, { recursive: true }); });

test('Today, live: one line; soft endings', async ({ page, browserName }) => {
  await open(page, await site(), 'today');
  await settled(page);
  await oneLine(page);
  await walk(page, 'today-live', browserName);
});

test('Today, not live: one line; soft endings', async ({ page, browserName }) => {
  const built = await site();
  await onSite(built.fake, (ds) => ds.endSession(built.sessionId));
  await open(page, built, 'today');
  await settled(page);
  await oneLine(page);
  await walk(page, 'today-not-live', browserName);
});

test('Today, staff mode (Decision needed): soft endings', async ({ page, browserName }) => {
  const built = await site();
  // (Prompt 52: readiness is today's session's, before it goes live; Kroger has one planned today, in staff mode.)
  const id = `kroger-${localDate()}`;
  await onSite(built.fake, async (ds) => { await ds.planSession(plannedSession('c-kroger', 'kroger', localDate())); await ds.setSessionParticipationMode(id, 'staff'); });
  await open(page, built, `today?session=${id}`);
  await settled(page);
  await expect(page.locator('[data-check="staff-signin"]')).toBeVisible();
  await walk(page, 'today-decision', browserName);
});

test('Clients and the client\'s four tabs: soft endings', async ({ page, browserName }) => {
  const built = await site();
  await open(page, built, 'clients');
  await settled(page);
  await walk(page, 'clients', browserName);
  for (const tab of ['team', 'activities', 'brand', 'guests']) {
    await open(page, built, `clients/kroger/${tab}`);
    await settled(page);
    await walk(page, `client-${tab}`, browserName);
  }
});

test('The Add activity, Add client and Edit dialogs, the QR dialog, the identity popover: soft endings', async ({ page, browserName }) => {
  // (Deleting a question or an activity asks with the browser's own confirm box, which the page cannot style; REFACTOR-46 reports it.)
  const built = await site();
  await open(page, built, 'clients/kroger/activities');
  await settled(page);
  await page.getByRole('button', { name: 'Add activity' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await walk(page, 'activity-add', browserName);
  await page.keyboard.press('Escape');
  await open(page, built, 'clients');
  await settled(page);
  await page.getByRole('button', { name: 'Add client' }).first().click();
  await expect(page.locator('form.editor-form')).toBeVisible();
  await walk(page, 'client-add', browserName);
  await page.keyboard.press('Escape');
  await open(page, built, 'clients/kroger/team');
  await settled(page);
  await page.getByRole('button', { name: /^Edit/ }).first().click();
  await walk(page, 'client-edit', browserName);
  await open(page, built, 'today');
  await settled(page);
  await page.locator('.shell__bar').getByRole('button', { name: /Super admin/ }).click();
  await expect(page.getByTestId('access-popover')).toBeVisible();
  await walk(page, 'identity', browserName);
  await open(page, built, 'clients/kroger/guests');
  await settled(page);
  await page.locator('tr[data-guest]').getByRole('button', { name: /^(Show QR|Generate QR)$/ }).first().click();
  await expect(page.getByTestId('guest-qr')).toBeVisible(); // (Prompt 52, the v2 design page 42: the dialog is "Guest QR code", the guest named under it)
  await walk(page, 'guests-qr', browserName);
});

test('Results and People: soft endings', async ({ page, browserName }) => {
  const built = await site();
  await open(page, built, 'results');
  await settled(page);
  await walk(page, 'results', browserName);
  await open(page, built, 'users');
  await settled(page);
  await walk(page, 'people', browserName);
  await page.getByRole('searchbox').first().fill('nobody at all');
  await expect(page.getByTestId('people-none')).toBeVisible();
  await walk(page, 'people-none', browserName);
});

// (Prompt 56, Phase 4: the Dec 11 design, page 64, gives People one short line, "Manage who can use PMS Admin and what they can do." It was a
// sentence of two lines, held to break evenly with "one session." never alone. The short one fits one line from 1280; where it wraps, beside
// the four buttons at 1024, no word is left alone.)
test('The People description is one line at 1280 and up, and never leaves a word alone', async ({ page }) => {
  await open(page, await site(), 'users');
  await settled(page);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const lines = await linesOf(page.locator('.people__head .page-desc'));
    if (width >= 1280) expect(lines.length, `${width}px`).toBe(1);
    if (lines.length > 1) expect(lines.at(-1)!.words.length, `${width}px: the last line is more than one word`).toBeGreaterThan(1);
  }
});
