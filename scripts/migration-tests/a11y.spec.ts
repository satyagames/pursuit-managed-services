import { test, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { PIN, activityRow, adminUrl, chooseTab, ds, openAdmin, startLocal, stopLocal, tabNamed, today, useServer, type Local } from './admin-local.js';
import { enterFullScreen, openDownload, openOptions, place } from './live-wall-support.js';
import { a11yPack, axeCheck, describeFindings, notLivePage, openParticipant, themedSite, THEMES, THEME_KEYS, walkParticipant, type Finding } from './a11y-support.js';
import { newFake, pageUrl, serveSharePoint } from './sharepoint.js';
import { sharePointFolderPath } from '../deployment-config.js';
import { expectToday, pickTodaySession, plannedSession } from './today-support.js';
import { openBrand, workspaceTab } from './workspace-support.js';

// Phase 8, part C: axe-core at WCAG 2.1 A and AA (wcag2a, wcag2aa, wcag21a, wcag21aa) on every participant screen and state, in four looks
// (the default one, Kroger's and Domino's sample themes, and one with a LIGHT primary colour), on the unsupported-browser page, and on every
// admin tab, dialog and view. Every violation fails the test; there are no silent waivers (a rule that cannot be satisfied would be written down
// in AGENTS.md and QA-TESTING.md with its reason, and named here). axe's "needs review" results (it cannot decide a contrast over a gradient)
// are counted and written to test-results/a11y/axe-incomplete.txt; the contrast of those is measured from pixels by contrast.spec.ts.
// axe-core is a dev dependency and is in no built page (scripts/test-bundle-budget.js says so). Run on Chromium.

const out = fileURLToPath(new URL('../../test-results/a11y/', import.meta.url));
const incomplete: string[] = [];
const checked: string[] = [];

test.beforeAll(async () => { await mkdir(out, { recursive: true }); });
test.afterAll(async () => {
  await writeFile(`${out}axe-incomplete.txt`, `${incomplete.join('\n')}\n`);
  await writeFile(`${out}axe-checked.txt`, `${checked.join('\n')}\n`);
  console.log(`axe: ${checked.length} screens and states checked, ${incomplete.length} "needs review" items (test-results/a11y/axe-incomplete.txt)`);
});

/**
 * axe counts words of exactly the colour of what is behind them (1:1) as "needs review", never as a violation (they may be hidden on purpose): the
 * Setup page's primary buttons were exactly that until Phase 10h. Where it is checked, it is a failure: the "needs review" items of `where` at 1:1.
 */
const sameColour = (where: string) => incomplete.filter((item) => item.startsWith(`${where}: color-contrast`) && /\b1:1 contrast ratio\b/.test(item));

async function check(page: Page, where: string, options?: Parameters<typeof axeCheck>[2]) {
  const result = await axeCheck(page, where, options);
  incomplete.push(...result.incomplete);
  checked.push(where);
  return result.findings;
}

test.describe('participant page', () => {
  test.use({ viewport: { width: 820, height: 1180 } });

  for (const theme of THEME_KEYS) {
    test(`every screen and state, ${theme} look`, async ({ page }) => {
      test.setTimeout(240_000);
      const { fake, pack } = await themedSite({ theme });
      await openParticipant(page, fake);
      const findings: Finding[] = [];
      await walkParticipant(page, { pack, clientId: THEMES[theme].clientId }, async (state) => { findings.push(...await check(page, `participant, ${theme}: ${state}`)); });
      expect(describeFindings(findings)).toBe('');
    });
  }

  test('on a phone, in the default look: the same screens, narrow', async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const { fake, pack } = await themedSite({ theme: 'default' });
    await openParticipant(page, fake);
    const findings: Finding[] = [];
    await walkParticipant(page, { pack, clientId: THEMES.default.clientId }, async (state) => { findings.push(...await check(page, `participant, phone: ${state}`)); });
    expect(describeFindings(findings)).toBe('');
  });

  test('not live, session ended, and a server that cannot be reached', async ({ page, context }) => {
    const findings: Finding[] = [];
    await notLivePage(page, 'not live');
    findings.push(...await check(page, 'participant: not live'));
    const ended = await context.newPage();
    await ended.setViewportSize({ width: 820, height: 1180 });
    await notLivePage(ended, 'ended');
    findings.push(...await check(ended, 'participant: session ended'));
    const unreachable = await context.newPage();
    await unreachable.setViewportSize({ width: 820, height: 1180 });
    await unreachable.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.endsWith('/index.html')) return route.continue();
      return route.abort();
    });
    await unreachable.goto(`${sharePointFolderPath}/index.html`);
    await expect(unreachable.getByRole('heading', { name: /We can.t reach the server/ })).toBeVisible();
    findings.push(...await check(unreachable, 'participant: the server cannot be reached'));
    expect(describeFindings(findings)).toBe('');
  });

  test('a participant page under Brand Studio\'s preview address (?preview=<client>)', async ({ page }) => {
    const { fake } = await themedSite({ theme: 'light', live: false });
    await (await import('./sharepoint.js')).serveSharePoint(page, fake);
    await page.goto((await import('./sharepoint.js')).pageUrl('index.html?preview=c-lemon'));
    await expect(page.getByRole('button', { name: /begin|Activities/i }).first()).toBeVisible();
    expect(describeFindings(await check(page, 'participant: preview address'))).toBe('');
  });
});

test('negative control: axe does find what is wrong (an image with no text, a button with no name, a field with no label, and poor contrast)', async ({ page }) => {
  const { fake } = await themedSite({ theme: 'kroger' });
  await openParticipant(page, fake);
  await expect(page.getByRole('button', { name: 'Click here to begin' })).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('main')!.insertAdjacentHTML('beforeend', '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button></button><input type="text"><p style="color:#777;background:#888">Hard to read</p>');
  });
  const found = (await check(page, 'negative control')).map((finding) => finding.rule);
  for (const rule of ['image-alt', 'button-name', 'label', 'color-contrast']) expect(found, `axe reports ${rule}`).toContain(rule);
});

test.describe('the unsupported-browser notice', () => {
  for (const file of ['index.html', 'admin.html', 'setup.html']) {
    // (With scripting off axe cannot run at all: it is a script. That state is the same words in the same black on white; the notice spec looks at it.)
    test(`${file}: shown by a missing feature, on an iPad and on a phone`, async ({ page }) => {
      await page.addInitScript(() => { Object.defineProperty(window, 'structuredClone', { value: undefined, configurable: true }); });
      const findings: Finding[] = [];
      for (const size of [{ width: 820, height: 1180 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.goto(`${sharePointFolderPath}/${file}`);
        await expect(page.locator('#pms-unsupported')).toBeVisible();
        findings.push(...await check(page, `unsupported notice, ${file}, ${size.width} wide`));
      }
      expect(describeFindings(findings)).toBe('');
    });
  }
});

// ---- The admin ------------------------------------------------------------------------------------------------------------------------

test.describe('admin', () => {
  // (A step that cannot find its control says so in seconds, not at the end of the test.)
  test.use({ actionTimeout: 8_000 });
  let local: Local;
  test.beforeEach(async () => { local = await startLocal(); });
  test.afterEach(async () => { await stopLocal(local); });

  const PERSON = (trackId: string, sessionId: string, clientId: string, questionIds: string[]) => ds.saveParticipantResponses({
    trackId, sessionId, clientId, responses: questionIds.map((questionId) => ({ questionId, answer: 'x', firstAnswer: 'x', attempts: 1, correct: null, answeredAt: new Date().toISOString() })),
  });

  test('the PIN gate, then every tab, its dialogs and views, at a laptop width and on a phone', async ({ page }) => {
    test.setTimeout(240_000);
    await seedPack(ds, a11yPack());
    await ds.planSession(plannedSession('c-kroger', 'kroger', today)); // (Prompt 47: Today goes live on a session that exists)
    await ds.planSession(plannedSession('c-dominos', 'dominos', today)); // (Prompt 52: the schedule's client filter is drawn for two clients that day)
    const findings: Finding[] = [];
    await useServer(page, local);
    for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      const at = `${size.width}`;
      await page.setViewportSize(size);
      await page.goto(adminUrl);
      await expect(page.getByRole('textbox', { name: 'PIN' })).toBeVisible();
      findings.push(...await check(page, `admin ${at}: PIN gate`));
      await page.getByRole('textbox', { name: 'PIN' }).fill('0000');
      await page.getByRole('button', { name: 'Unlock' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      findings.push(...await check(page, `admin ${at}: PIN gate, wrong PIN`));
      await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
      await page.getByRole('button', { name: 'Unlock' }).click();
      await expect(tabNamed(page, 'today')).toHaveAttribute('aria-selected', 'true');

      // Today: the day's schedule, Kroger's session selected, then live. (Prompt 52, v2 design pages 3 to 10: the schedule's rows and its client
      // filter replace Prompt 47's Client and Session fields.)
      findings.push(...await check(page, `admin ${at}: Today, nothing live`));
      await pickTodaySession(page, `kroger-${today}`);
      await page.locator('#today-client').click();
      await expect(page.getByRole('listbox')).toBeVisible();
      findings.push(...await check(page, `admin ${at}: Today, the client filter open`));
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      // (Prompt 32: on a laptop the ready checks fold into one line; Prompt 38: "N checks passed", at every width. It is opened, so that axe reads
      // the fold's control and every ready row too. Prompt 52: a live session shows no checks, and the second pass finds Kroger live, so the
      // checks are Domino's, planned today.)
      await pickTodaySession(page, `dominos-${today}`);
      await expect(page.locator('[data-check="lists"]')).toBeAttached();
      // (Prompt 45, design page 1: the passed checks are listed under the open ones, not folded.)
      await expect(page.locator('[data-check="lists"]')).toBeVisible();
      findings.push(...await check(page, `admin ${at}: Today, a client picked, with readiness`));
      await pickTodaySession(page, `kroger-${today}`);
      // (The second pass finds Kroger already live from the first.)
      if (await page.getByRole('button', { name: 'Go live', exact: true }).count()) {
        await page.getByRole('button', { name: 'Go live', exact: true }).click();
      }
      await expectToday(page, 'Live');
      findings.push(...await check(page, `admin ${at}: Today, live`));

      // Clients, its form, and Brand Studio for each look.
      await chooseTab(page, 'Clients');
      await expect(page.getByRole('heading', { name: 'Clients', exact: true }).first()).toBeVisible();
      findings.push(...await check(page, `admin ${at}: Clients`));
      await page.getByRole('button', { name: /Add client/ }).click();
      await expect(page.getByTestId('client-drawer')).toBeVisible();
      findings.push(...await check(page, `admin ${at}: Clients, the Add client drawer`));
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('client-drawer')).toHaveCount(0);
      // (Prompt 52: Brand customization is a tab of the client's workspace, in two parts; the session drawer is Sessions & team's.)
      for (const [theme, name] of [['kroger', 'Kroger'], ['dominos', "Domino's"], ['light', 'Lemon Co'], ['default', 'Plain Co']] as const) {
        await chooseTab(page, 'Clients');
        await openBrand(page, name);
        findings.push(...await check(page, `admin ${at}: Brand, Assets, ${theme} look`));
        await page.locator('.brand__parts').getByRole('button', { name: 'Appearance', exact: true }).click();
        findings.push(...await check(page, `admin ${at}: Brand, Appearance, ${theme} look`));
        if (theme === 'kroger') {
          await workspaceTab(page, 'team');
          findings.push(...await check(page, `admin ${at}: Sessions and team`));
          await page.getByRole('button', { name: 'Add session', exact: true }).first().click();
          await expect(page.getByTestId('session-drawer')).toBeVisible();
          findings.push(...await check(page, `admin ${at}: Sessions and team, the Add session drawer`));
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('session-drawer')).toHaveCount(0);
        }
      }

      // Content with its dialogs.
      await chooseTab(page, 'Content');
      await expect(page.locator('#workspace-heading')).toBeVisible(); // (Prompt 45: Activities inside the client)
      findings.push(...await check(page, `admin ${at}: Content`));
      for (const [button, label] of [[/Add activity/, 'the Add activity form'], [/Copy from existing client/, 'the Copy dialog']] as const) {
        const control = page.getByRole('button', { name: button }).first();
        if (await control.isVisible().catch(() => false)) {
          await control.click();
          findings.push(...await check(page, `admin ${at}: Content, ${label}`));
          await page.keyboard.press('Escape');
        }
      }
      // (Prompt 52, design pages 26 to 31: a question is edited in a drawer.)
      const editQuestion = page.getByRole('button', { name: 'Edit question 1', exact: true });
      if (await editQuestion.isVisible().catch(() => false)) {
        await editQuestion.click();
        await expect(page.getByTestId('question-drawer')).toBeVisible();
        findings.push(...await check(page, `admin ${at}: Content, the question drawer`));
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('question-drawer')).toHaveCount(0);
      }

      // Guests and QR (a few guests, a code each), and the print sheet. (Prompt 52, v2 design page 38: in staff sign-in the screen says so and
      // offers no guest, so the live session takes personal QR codes first.)
      await ds.setSessionParticipationMode(`kroger-${today}`, 'client-visit');
      await chooseTab(page, 'Guests and QR');
      await expect(page.locator('#ws-tab-guests')).toHaveAttribute('aria-selected', 'true'); // (Prompt 45: a tab inside the live client)
      findings.push(...await check(page, `admin ${at}: Guests and QR`));
      await page.getByRole('button', { name: 'Add guest', exact: true }).first().click();
      await expect(page.getByTestId('guest-drawer')).toBeVisible();
      findings.push(...await check(page, `admin ${at}: Guests and QR, the Add guest drawer`));
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('guest-drawer')).toHaveCount(0);

      // Results.
      await chooseTab(page, 'Results');
      await expect(page.getByRole('heading', { name: 'Results', exact: true }).first()).toBeVisible();
      findings.push(...await check(page, `admin ${at}: Results`));
      await page.getByRole('button', { name: 'Lock' }).click();
    }
    expect(describeFindings(findings)).toBe('');
  });

  test('the Live display (and full screen) in each look, and the print sheet, with a few people in the session', async ({ page }) => {
    test.setTimeout(240_000);
    await seedPack(ds, a11yPack());
    const findings: Finding[] = [];
    await page.setViewportSize({ width: 1280, height: 900 });
    const sessions: Record<string, { id: string }> = {};
    for (const theme of THEME_KEYS) {
      const clientId = THEMES[theme].clientId;
      const { session } = await ds.activateClient(clientId, today);
      sessions[theme] = session;
      const first = (await ds.listSections()).find((section: { clientId: string }) => section.clientId === clientId) as { id: string; questionIds: string[] };
      for (let person = 0; person < 3; person += 1) {
        const track = await ds.beginVisit(crypto.randomUUID(), session.id, clientId);
        await PERSON(track.id, session.id, clientId, first.questionIds.slice(0, person + 1));
      }
    }
    await openAdmin(page, local);
    // (Each client's session by its address, #live-display/<session>: the display paints the client's own colours.)
    for (const theme of THEME_KEYS) {
      await page.evaluate((hash) => { location.hash = hash; }, `#live-display/${sessions[theme].id}`);
      await expect(place(page)).toContainText('Question 1 of ');
      await expect(page.locator('.result-card').first()).toBeVisible();
      findings.push(...await check(page, `Live display, ${theme} look`));
      // (Prompt 78: the controls that were on the page are in its two popups.)
      const options = await openOptions(page);
      findings.push(...await check(page, `Live display, Display options, ${theme} look`));
      await options.getByRole('button', { name: 'Close' }).last().click();
      const downloads = await openDownload(page);
      findings.push(...await check(page, `Live display, Download, ${theme} look`));
      await downloads.getByRole('button', { name: 'Close' }).last().click();
      await expect(downloads).toHaveCount(0);
      await enterFullScreen(page);
      findings.push(...await check(page, `Live display, full screen, ${theme} look`));
      await page.keyboard.press('Escape');
      await expect(page.locator('section.live')).toHaveAttribute('data-presenting', 'false');
    }
    // The print sheet: the live session (the last client activated), guests with a code each.
    const live = sessions.light; // the last client made live is the live one
    await ds.setSessionParticipationMode(live.id, 'client-visit');
    for (const name of ['Jordan Lee', 'Łukasz Żółć', 'José Álvarez']) {
      const guest = await ds.createVisitor({ sessionId: live.id, displayName: name, enabled: true });
      await ds.provisionQrToken(THEMES.light.clientId, live.id, { visitorId: guest.id });
    }
    await page.evaluate(() => { location.hash = '#guests'; });
    await chooseTab(page, 'Guests and QR');
    await expect(page.locator('tr[data-guest]').first()).toBeVisible();
    findings.push(...await check(page, 'Guests and QR, with three guests and their codes'));
    await page.getByRole('button', { name: /^Print QR sheet/ }).click();
    await expect(page.locator('[data-card]').first()).toBeVisible();
    findings.push(...await check(page, 'the print sheet'));
    expect(describeFindings(findings)).toBe('');
  });

  test('the setup page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${sharePointFolderPath}/setup.html`);
    await expect(page.getByRole('heading').first()).toBeVisible();
    expect(describeFindings(await check(page, 'setup page'))).toBe('');
    expect(sameColour('setup page'), 'words the colour of their background (Phase 10h)').toEqual([]);
  });

  // Phase 10h: axe passes a button that is switched off, and Setup's primary buttons are off as the page opens, so the white words on no background
  // the real site's deployer met were never measured. Here every one of them is on: a ready site after Check Lists, a name typed, a file chosen.
  test('the setup page on a ready site, with Add an admin, Seed sample clients and Import switched on', async ({ page }) => {
    const fake = newFake();
    await serveSharePoint(page, fake);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(pageUrl('setup.html'));
    await page.getByRole('button', { name: 'Check Lists', exact: true }).click();
    await expect(page.getByTestId('lists-status')).toContainText('All list schemas ready.');
    await page.getByLabel('Name', { exact: true }).fill('Casey Example');
    await page.getByLabel('Backup file, or all the parts of one backup').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, data: { clients: [] } })) });
    for (const name of ['Add an admin', 'Seed sample clients', 'Import Missing Records']) await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
    expect(describeFindings(await check(page, 'setup page, a ready site, its primary buttons on'))).toBe('');
    expect(sameColour('setup page, a ready site, its primary buttons on'), 'words the colour of their background (Phase 10h)').toEqual([]);
  });
});
