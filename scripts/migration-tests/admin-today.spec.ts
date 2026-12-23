import { test, expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { freePort } from '../free-port.js';
import { makeImage } from './brand-images.js';
import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { localDate } from '../../migration/src/lib/admin/admin-today.js';
import { sharePointFolderPath } from '../deployment-config.js';
import { clientRow, openBrand } from './workspace-support.js';
import { meta, wallTitle } from './live-wall-support.js';
import { expectToday, pickTodayClient, todayCard } from './today-support.js';
import { dayWords } from '../../migration/src/lib/access/people.js';
import { chooseOption } from './fields.js';

/** Opens a tab, through Menu below 1,024 px (Prompt 39; as admin-local.ts's chooseTab, which this file does not import). */
async function chooseTab(page: Page, name: string) {
  // (Prompt 45: Content and Guests & QR are tabs inside a client; their old addresses open them.)
  const moved = ({ Content: ['#content', 'activities'], 'Guests and QR': ['#guests', 'guests'] } as Record<string, [string, string]>)[name];
  if (moved) {
    await page.evaluate((hash) => { window.location.hash = hash; }, moved[0]);
    await expect(page.locator(`#ws-tab-${moved[1]}`)).toHaveAttribute('aria-selected', 'true');
    return;
  }
  const menu = page.getByTestId('tabs-menu');
  if (await menu.isVisible() && (await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
  await page.getByRole('tab', { name, exact: true }).click();
}
const tabNamed = (page: Page, id: string) => page.locator(`#admin-tab-${id}`);

// The facilitator's Today and Clients screens, end to end: the BUILT admin and participant pages
// against the REAL local server (server/index.js) on a scratch copy of server/data, one server per
// test so no test inherits another's clients, sessions or answers. What is on screen is what the data
// says. Screenshots go to test-results/admin/ and are looked at, not only taken.

const root = fileURLToPath(new URL('../..', import.meta.url));
const shots = fileURLToPath(new URL('../../test-results/admin/', import.meta.url));
const adminUrl = `${sharePointFolderPath}/admin.html`;
const participantUrl = `${sharePointFolderPath}/index.html`;
const today = localDate();
const PIN = '1234'; // server/data/adminusers.json

type Local = { api: string; dir: string; server: ChildProcess };
let local: Local;

test.beforeEach(async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cec-admin-spec-'));
  await cp(path.join(root, 'server', 'data'), dir, { recursive: true });
  const port = await freePort();
  const server = spawn(process.execPath, [path.join(root, 'server', 'index.js')], { env: { ...process.env, PORT: String(port), DATA_DIR: dir, UPLOAD_DIR: path.join(dir, 'uploads') }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((resolve, reject) => {
    server.once('exit', (code) => reject(new Error(`server exited early (code ${code})`)));
    server.stdout!.on('data', (chunk) => String(chunk).includes('running') && resolve());
  });
  local = { api: `http://127.0.0.1:${port}`, dir, server };
  ds.configure({ baseUrl: `${local.api}/api` });
  await mkdir(shots, { recursive: true });
});

test.afterEach(async () => {
  local?.server.kill();
  ds.configure({ baseUrl: '/api' });
  await rm(local.dir, { recursive: true, force: true });
});

/** Sends a page's /api requests to this test's server, and keeps a list of them. */
async function useServer(page: Page) {
  const requests: string[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push(`${request.method()} ${url.pathname.replace('/api/', '')}${url.search}`);
    // A page that outlives its test may ask once more after the server has gone: let it fail, not the test.
    const response = await route.fetch({ url: `${local.api}${url.pathname}${url.search}` }).catch(() => null);
    // (A page that is closing may take the answer back before it is delivered: not a failure of the test. admin-local.ts does the same.)
    if (response) await route.fulfill({ response }).catch(() => {});
    else await route.abort().catch(() => {});
  });
  return requests;
}

async function openAdmin(page: Page, tab?: string) {
  await useServer(page);
  await page.goto(adminUrl);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(tabNamed(page, 'today')).toHaveAttribute('aria-selected', 'true');
  if (tab) await chooseTab(page, tab);
}

/** A second admin, or a participant, in a browser of its own. */
async function another(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await useServer(page);
  return { context, page };
}

const goLiveButton = (page: Page) => page.getByRole('button', { name: /^(Go live|Going live\.\.\.|Checking\.\.\.|Already live)$/ });
const check = (page: Page, id: string) => page.locator(`[data-check="${id}"]`);
// (Prompt 47, design pages 1 and 2: Today's Client and Session fields are listboxes, and Today chooses among sessions that exist: a test plans the
// client's session first, with the id <slug>-<date> that Go live used to make. The pill above the fields says the selected session's status.)
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
async function choose(page: Page, field: 'client' | 'session', name: string) {
  await page.locator(`#today-${field}`).click();
  await page.getByRole('option', { name: new RegExp(`^${escapeRe(name)}`) }).click();
}
// (Prompt 52, design pages 1 and 2: a client is picked by its row in the day's schedule; the selected session's card says its status.)
const pickClient = (page: Page, name: string) => pickTodayClient(page, name);
const planToday = (clientId: string, slug: string, date = today) => ds.planSession({ id: `${slug}-${date}`, clientId, date, startTime: '', title: '', sequence: 1, period: '', plannedDate: new Date().toISOString() });
/** The clients of the day's schedule, in its order, once each (Prompt 52: the rows took the Client field's place). */
async function clientOptions(page: Page) {
  await expect(page.getByTestId('today-stats')).toBeVisible();
  const names = await page.locator('.slots button.slot .slot__what .small').allTextContents();
  return [...new Set(names.map((name) => name.trim()))].sort();
}
// (Prompt 45: the live session's facts were in Today's head. Prompt 52: the selected session's card holds its client and status.)
const status = (page: Page) => todayCard(page);
/** Lists an activity in a session's own (Prompt 52, Phase 3: readiness and the pager read the session's activities, not the client's). */
async function listInSession(sessionId: string, sectionId: string) {
  const session = await ds.getSession(sessionId);
  await ds.updateSession(sessionId, { sectionIds: [...(session.sectionIds ?? []), sectionId] });
}
// (Prompt 38) Re-check is the sticky bar's secondary; the session's three settings are one line with Change; a client row's Archive, Restore and
// Delete are in its more menu; a new client's short name and words are folded under More details, and its button says Add client.
// (Prompt 45, design pages 1 and 2: Check again is in the readiness card's head, and Session settings fold under a chevron, open by default.)
const recheck = (page: Page) => page.getByRole('button', { name: 'Check again' });
async function openSettings(page: Page) {
  const toggle = page.getByTestId('settings-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}
const moreButton = (row: Locator) => row.getByRole('button', { name: /^More actions for / });
async function rowAction(row: Locator, item: string | RegExp) {
  await moreButton(row).click();
  await row.getByRole('menuitem', { name: item }).click();
}
async function menuItem(row: Locator, item: string | RegExp, state: 'enabled' | 'disabled') {
  await moreButton(row).click();
  const entry = row.getByRole('menuitem', { name: item });
  if (state === 'disabled') await expect(entry).toBeDisabled(); else await expect(entry).toBeEnabled();
  await row.page().keyboard.press('Escape');
}
// (Prompt 52, Phase 2: Add client and Edit client details are a drawer.)
const clientForm = (page: Page) => page.getByTestId('client-drawer');
const saveClient = (page: Page) => clientForm(page).getByRole('button', { name: /^(Add client|Save changes)$/ });
const clientName = (page: Page) => clientForm(page).getByLabel(/^Client name/);
async function moreDetails(page: Page) {
  const fold = page.locator('details.client-more');
  if ((await fold.getAttribute('open')) === null) await fold.locator('summary').click();
}

let sequence = 0;
/** Content as the Content screen makes it: an activity that carries its client, with graded questions. */
async function addActivity(clientId: string, {
  title = 'Basics', enabled = true, questions = [{ prompt: 'Which year was it founded?', options: [['1901', true], ['1950', false]] }],
}: { title?: string; enabled?: boolean; questions?: { prompt: string; type?: string; options: [string, boolean | null][] }[] } = {}) {
  const id = `act-${clientId}-${sequence += 1}`;
  const questionIds: string[] = [];
  for (const [index, question] of questions.entries()) {
    const questionId = `${id}-q${index}`;
    const optionIds: string[] = [];
    for (const [position, [label, correct]] of question.options.entries()) {
      const optionId = `${questionId}-o${position}`;
      await ds.createOption({ id: optionId, questionId, label, value: label, correct });
      optionIds.push(optionId);
    }
    await ds.createQuestion({ id: questionId, sectionId: id, type: question.type ?? 'single-select', prompt: question.prompt, optionIds, order: index });
    questionIds.push(questionId);
  }
  await ds.createSection({ id, title, order: sequence, enabled, industryTags: [], questionIds, clientId, description: '' });
  return id;
}

/** A client in the stored shape the Clients screen writes. */
async function addClient(name: string, extra: Record<string, unknown> = {}) {
  const slug = (ds.slugify as (text: string) => string)(name);
  const id = `c-${slug}`;
  await ds.createClient({ id, name, slug, status: 'active', logoUrl: '', primaryColor: '#045bcc', secondaryColor: '#64748b', createdAt: new Date().toISOString(), themeVersion: 1,
    theme: { version: 1, primary: '#045BCC', accent: null, tokens: {}, assets: { hero: null, logo: null, background: null, tile: null }, copy: { eventTitle: `${name.toUpperCase()} TRIVIA NIGHT`, eventSubtitle: '', welcomeLine: '', logoText: name } }, ...extra });
  return id;
}

const shoot = async (page: Page, name: string, { full = true } = {}) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${shots}${name}.png`, fullPage: full });
};

// ---- The day: create, pick, go live, see it as a participant ---------------------------------------

test('create a client, find it in the Today picker, go live, and a second browser shows its title, theme and activities', async ({ page, browser }) => {
  await openAdmin(page, 'Clients');
  await page.getByRole('button', { name: 'Add client' }).first().click();
  await clientName(page).fill('Acme Foods');
  await moreDetails(page);
  await expect(page.getByLabel('Short name in session ids', { exact: true })).toHaveValue('acme-foods');
  await expect(page.getByLabel('Event title')).toHaveValue('ACME FOODS TRIVIA NIGHT');
  await page.getByLabel('Subtitle').fill('Fresh ideas since 1901.');
  await page.getByLabel('Welcome line').fill('Welcome to Acme night!');
  await saveClient(page).click();
  // (Prompt 45: a new client opens its workspace, which takes the list's place; Prompt 52: All clients returns to the list, a table.)
  await page.getByRole('button', { name: 'All clients' }).click();
  const row = clientRow(page, 'Acme Foods');
  await expect(row.locator('.client-row__status')).toHaveText('Active');
  await expect(row).toContainText('0 activities · 0 live');
  await expect(row).toContainText('Never');
  await expect(row).toContainText('acme-foods');
  const stored = await ds.getClient('c-acme-foods');
  expect(stored).toMatchObject({ name: 'Acme Foods', slug: 'acme-foods', status: 'active', themeVersion: 1 });
  expect(stored.theme).toMatchObject({ version: 1, primary: '#045BCC', copy: { eventTitle: 'ACME FOODS TRIVIA NIGHT', eventSubtitle: 'Fresh ideas since 1901.', welcomeLine: 'Welcome to Acme night!', logoText: 'Acme Foods' } });
  expect(stored.theme.tokens['--bg-mid']).toBe('#045BCC');

  // It is in the picker, but it has no activity yet: that is a blocker, and Go live says why. (Prompt 47: its session is planned in Clients.)
  await planToday('c-acme-foods', 'acme-foods');
  await chooseTab(page, 'Today');
  await pickClient(page, 'Acme Foods');
  await expect(goLiveButton(page)).toBeDisabled();
  await expect(check(page, 'activities')).toHaveAttribute('data-level', 'blocker');
  await expect(page.getByTestId('go-live-why')).toContainText('Fix this first: Live activities.');
  await listInSession(`acme-foods-${today}`, await addActivity('c-acme-foods', { title: 'Acme Basics' }));
  await recheck(page).click();
  await expect(goLiveButton(page)).toBeEnabled();
  await expect(check(page, 'logo')).toHaveAttribute('data-level', 'warning');
  await expect(check(page, 'one-activity')).toHaveAttribute('data-level', 'warning');

  await goLiveButton(page).click();
  await expect(page.getByText('Verified: participants now see Acme Foods')).toBeVisible();
  await expectToday(page, 'Live', 0);
  await expect(status(page)).toContainText('Acme Foods');
  await expect(status(page), 'Prompt 47: no session id on Today').not.toContainText(`acme-foods-${today}`);
  // The link, its QR image and the Live display (the old Master screen, now in the admin page). (Prompt 52, design page 3: Share's Participant
  // link row, its QR code in a dialog, and the room display.)
  await expect(page.getByText('Participant link', { exact: true }).first()).toBeVisible();
  await page.getByTestId('show-qr').click();
  await expect(page.getByRole('img', { name: 'QR code for the participant link' })).toBeVisible();
  await page.getByTestId('qr-dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('link', { name: 'Open display' })).toHaveAttribute('target', '_blank');
  await expect(page.getByRole('button', { name: 'Live display in Results' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Master screen' }), 'the participant page no longer has results to link to').toHaveCount(0);
  // (Prompt 72: live is the session's own row; the settings item is not written.)
  expect(await ds.getSession(`acme-foods-${today}`)).toMatchObject({ isLive: true, clientId: 'c-acme-foods' });

  // A browser of its own: the participant page shows that client's words, look and activities.
  const { context, page: guest } = await another(browser);
  await guest.goto(participantUrl);
  await expect(guest.getByText('Welcome to Acme night!', { exact: true })).toBeVisible();
  expect(await guest.evaluate(() => ({ client: document.documentElement.dataset.client, source: document.documentElement.dataset.themeSource, version: document.documentElement.dataset.themeVersion, mid: document.documentElement.style.getPropertyValue('--bg-mid') })))
    .toEqual({ client: 'c-acme-foods', source: 'stored', version: '1', mid: '#045BCC' });
  await expect(guest.locator('.pms-hero-text'), 'no logo file: the name in type').toHaveText('Acme Foods');
  await guest.getByRole('button', { name: 'Click here to begin' }).click();
  await expect(guest.getByRole('heading', { level: 1, name: 'ACME FOODS TRIVIA NIGHT' })).toBeVisible();
  await expect(guest.getByText('Fresh ideas since 1901.')).toBeVisible();
  await expect(guest.locator('button.activity')).toHaveText([/Acme Basics/]);
  await context.close();

  // The new participant is counted on the next refresh, and the client's row says it is live.
  await expect(todayCard(page).getByTestId('readiness-summary')).toContainText('· 1 participant.', { timeout: 15_000 });
  await chooseTab(page, 'Clients');
  await expect(clientRow(page, 'Acme Foods')).toContainText('Live now');
  await expect(clientRow(page, 'Acme Foods')).toContainText(dayWords(today));
});

// (Prompt 72, the owner, 18 Dec 2026: this was "switching to another client with participants present asks first, says what happens, and a
// fresh page then shows the new client". Go live no longer takes the place of anything: there is no question, the first session stays live
// with its guests and its codes, and each session has its own link.)
test('going live with another client while one is live asks nothing: both are live, the guest stays where they are, and each has its own link', async ({ page, browser }) => {
  await ds.activateClient('c-kroger', today);
  const krogerSession = `kroger-${today}`;
  const code = await ds.provisionQrToken('c-kroger', krogerSession);

  // A participant is partway through a Kroger activity, on a page that stays open.
  const { context, page: guest } = await another(browser);
  await guest.goto(participantUrl);
  await guest.getByRole('button', { name: 'Click here to begin' }).click();
  await guest.getByRole('button', { name: "Kroger's History" }).click();
  await guest.locator('.pms-options button').nth(1).click();
  await expect(guest.locator('.pms-options button').nth(1)).toHaveAttribute('data-state', 'correct');
  const [track] = await ds.listClientTracks(krogerSession);
  await expect.poll(async () => (await ds.getParticipantResponses(track.id))?.responses.length ?? 0).toBe(1);

  await planToday('c-dominos', 'dominos');
  await openAdmin(page);
  await expect(status(page)).toContainText('Kroger');
  await expectToday(page, 'Live', 1);
  await expect(page.getByTestId('live-now').locator('.livenow__card')).toHaveCount(1);
  await pickClient(page, "Domino's");
  await expect(page.getByText(/takes the place of/), 'the one-live notice is gone').toHaveCount(0);
  await goLiveButton(page).click();
  await expect(page.getByText("Verified: participants now see Domino's")).toBeVisible();
  await expect(page.getByRole('dialog'), 'no question: nothing is replaced').toHaveCount(0);
  await expect(status(page)).toContainText("Domino's");
  await expectToday(page, 'Live', 0);
  const cards = page.getByTestId('live-now').locator('.livenow__card');
  await expect(cards).toHaveCount(2);
  await expect(page.getByTestId('live-now')).toContainText('Kroger');
  await expect(page.getByTestId('live-now')).toContainText("Domino's");
  await expect(page.getByTestId('live-now')).toContainText('1 participant');
  await shoot(page, 'today-live-now-1440x900', { full: false });

  // Both are live on their own rows; Kroger's guest, answers and unscanned code are as they were.
  expect(await ds.getSession(krogerSession)).toMatchObject({ isLive: true, status: 'in-progress' });
  expect(await ds.getSession(`dominos-${today}`)).toMatchObject({ isLive: true });
  expect((await ds.getParticipantResponses(track.id))?.responses).toHaveLength(1);
  expect(await ds.listClientTracks(krogerSession)).toHaveLength(1);
  expect((await ds.getQrToken(code.id)).used).toBe(false);
  // The guest's page, left open over two of its looks, is still in the Kroger activity and was told nothing.
  await guest.waitForTimeout(7000);
  await expect(guest.locator('.pms-options button').nth(1)).toHaveAttribute('data-state', 'correct');
  await expect(guest.getByText(/Your facilitator changed the active session/)).toHaveCount(0);
  await context.close();

  // A fresh page at the plain address is told to use its own link, and is shown neither client; each session's link opens its own.
  const fresh = await another(browser);
  await fresh.page.goto(participantUrl);
  await expect(fresh.page.getByRole('heading', { name: 'Several sessions are live.' })).toBeVisible();
  await expect(fresh.page.getByText('Use the link or QR code your facilitator gave you.')).toBeVisible();
  await expect(fresh.page.getByText(/Kroger|Domino/)).toHaveCount(0);
  await fresh.page.goto(`${participantUrl}?s=dominos-${today}`);
  await expect(fresh.page.getByText("Welcome to the Domino's experience.", { exact: true })).toBeVisible();
  await fresh.page.goto(`${participantUrl}?s=${krogerSession}`);
  await expect(fresh.page.getByText('Welcome to the Kroger experience.', { exact: true })).toBeVisible();
  await fresh.context.close();
});

test('a double click and a second admin at the same moment make exactly one session, live once', async ({ page, browser }) => {
  await planToday('c-kroger', 'kroger');
  const requests = await useServer(page);
  await page.goto(adminUrl);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await pickClient(page, 'Kroger');
  const second = await another(browser);
  await second.page.goto(adminUrl);
  await second.page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await second.page.getByRole('button', { name: 'Unlock' }).click();
  await pickClient(second.page, 'Kroger');
  await expect(goLiveButton(page)).toBeEnabled();
  await expect(goLiveButton(second.page)).toBeEnabled();

  await Promise.all([goLiveButton(page).dblclick(), goLiveButton(second.page).click()]);
  await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
  await expect(second.page.getByText('Verified: participants now see Kroger')).toBeVisible();
  const sessions = (await ds.listSessions()).filter((session: { clientId: string }) => session.clientId === 'c-kroger');
  expect(sessions.filter((session: { id: string }) => session.id === `kroger-${today}`)).toHaveLength(1);
  // (Prompt 72: Go live writes the session's own row and never the settings item.)
  expect(await ds.listLiveSessions()).toHaveLength(1);
  expect(await ds.getSession(`kroger-${today}`)).toMatchObject({ isLive: true });
  expect(requests.filter((entry) => /^(POST|PATCH|PUT) appsettings/.test(entry))).toHaveLength(0);
  // The double click on one page was one call; and Today never makes a session (Prompt 47): it starts the one planned.
  expect(requests.filter((entry) => entry.startsWith('POST sessions'))).toHaveLength(0);
  await second.context.close();
});

// ---- Readiness --------------------------------------------------------------------------------------

test('each readiness blocker disables Go live and says why; each warning shows and still allows it', async ({ page }) => {
  // A client for each rule, made through the API so the page can be asked about all of them.
  const bare = await addClient('Bare Co'); // no activity at all
  const noOptions = await addClient('No Options Co', { logoUrl: '/assets/x.png' });
  await addActivity(noOptions, { questions: [{ prompt: 'A question with no answers', options: [] }, { prompt: 'Another', options: [['Yes', true], ['No', false]] }] });
  await addActivity(noOptions, { title: 'Second' });
  const noCorrect = await addClient('No Correct Co', { logoUrl: '/assets/x.png' });
  await addActivity(noCorrect, { questions: [{ prompt: 'Which one is right?', options: [['A', false], ['B', false]] }] });
  await addActivity(noCorrect, { title: 'Second' });
  const warn = await addClient('Warn Co'); // no logo, one activity
  await addActivity(warn);
  expect([bare, noOptions, noCorrect, warn]).toHaveLength(4);
  for (const [id, slug] of [[bare, 'bare-co'], [noOptions, 'no-options-co'], [noCorrect, 'no-correct-co'], [warn, 'warn-co']]) await planToday(id, slug);

  await openAdmin(page);
  const go = goLiveButton(page);
  const level = async (id: string) => check(page, id).getAttribute('data-level');

  await pickClient(page, 'Bare Co');
  await expect(go).toBeDisabled();
  await expect(check(page, 'activities')).toHaveAttribute('data-level', 'blocker');
  await expect(check(page, 'activities')).toContainText('Bare Co has no activities.');
  await expect(check(page, 'activities')).toContainText('Add activities under Activities');
  // (Prompt 52, design page 5: the head says Launch blocked, and what to resolve.)
  await expect(page.getByTestId('readiness-summary')).toContainText('Launch blocked');
  await expect(page.getByTestId('readiness-summary')).toContainText('Resolve the blocking issue, then check again to enable Go live.');

  await pickClient(page, 'No Options Co');
  await expect(go).toBeDisabled();
  await expect(check(page, 'no-options')).toHaveAttribute('data-level', 'blocker');
  await expect(check(page, 'no-options')).toContainText('"A question with no answers" (Basics) has no answer options.');
  await expect(page.getByTestId('go-live-why')).toContainText('Fix this first: Answer options.');

  // A single choice with no answer marked right is a poll, and never a blocker (Phase 12, F-01: SharePoint stores it as every answer "No").
  await pickClient(page, 'No Correct Co');
  await expect(check(page, 'no-correct')).toHaveCount(0);
  await expect(check(page, 'questions')).toHaveAttribute('data-level', 'pass');

  // A warning shows, and does not stop Go live.
  await pickClient(page, 'Warn Co');
  await expect(go).toBeEnabled();
  expect(await level('logo')).toBe('warning');
  expect(await level('one-activity')).toBe('warning');
  // Phase 9b (DI-1): a session that does not exist yet is made in staff mode, so its reminder is the third warning (it was 2 before).
  expect(await level('staff-signin')).toBe('warning');
  // (Prompt 45, design page 1: the head says it is ready, and how many things need a decision. Prompt 52, design page 4: "Ready with 4 warnings".)
  // (Prompt 47: Today never makes a session, so each client has one planned today, and the others' make "Another client on this date" the fourth.)
  expect(await level('same-date')).toBe('warning');
  await expect(page.getByTestId('readiness-summary')).toContainText('Ready with 4 warnings');
  await expect(page.getByTestId('readiness-summary')).toContainText('No blockers. You can go live without resolving the warnings.');
  await expect(page.getByTestId('go-live-why')).toHaveCount(0);
  await shoot(page, 'today-blockers-1440x900');
  // (Prompt 47 checked a session on another day here. Prompt 52, design pages 6 and 7: another day's session shows its scheduled start, and only
  // today's can go live, so that warning is never drawn.)

  // Phase 9b (DI-1): the session is in staff mode, so the rule is on the screen (Prompt 46: once, in Readiness's Decision needed box; the card's
  // "How people are identified" carries a marker). (Prompt 66: the settings are set before Go live, and can be changed while live.)
  const staffWarning = page.getByTestId('staff-mode-marker');
  await expect(staffWarning).toBeVisible();
  await expect(check(page, 'staff-signin')).toContainText("Staff mode: every person needs their own sign-in. iPads that share one sign-in must use Personal QR code, or two people's answers will be mixed.");
  await expect(page.getByText('own sign-in')).toHaveCount(1);
  await expect(check(page, 'staff-signin')).toHaveAttribute('data-level', 'warning');

  // Guests on, nobody added: a warning.
  await page.getByRole('radio', { name: 'Personal QR code' }).check();
  await expect(page.locator('.toast')).toContainText('Guests now scan a personal QR code');
  await expect(check(page, 'guests')).toHaveAttribute('data-level', 'warning');
  await expect(check(page, 'guests')).toContainText('no guests are added');
  // ... and in guest mode it is gone from both places.
  await expect(staffWarning).toHaveCount(0);
  await expect(check(page, 'staff-signin')).toHaveCount(0);
  await expect(page.getByText('own sign-in')).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept()); // "Switch to staff sign-in? Guest QR codes that nobody has scanned yet will stop working."
  await page.getByRole('radio', { name: 'Staff sign-in' }).check();
  await expect(staffWarning).toBeVisible();
  await page.getByRole('radio', { name: 'Personal QR code' }).check();
  await expect(staffWarning).toHaveCount(0);
  await expect(go).toBeEnabled();
  await go.click();
  await expect(page.getByText('Verified: participants now see Warn Co')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open display' }), 'a warning never blocks: it is live, and Share offers the wall').toBeVisible();

  // A client archived by someone else after this page loaded: a blocker, and Go live refuses.
  await pickClient(page, 'Bare Co');
  await ds.updateClient(bare, { status: 'archived' });
  await recheck(page).click();
  await expect(check(page, 'client')).toHaveAttribute('data-level', 'blocker');
  await expect(check(page, 'client')).toContainText('Bare Co is archived.');
  await expect(go).toBeDisabled();

  // A session that has ended for that day: no Go live, and Reopen in its card (Prompt 52, design page 7).
  await pickClient(page, 'Warn Co');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'End session' }).click();
  await expectToday(page, 'Ended');
  await expect(go).toHaveCount(0);
  await page.locator('.selected__actions').getByRole('button', { name: 'Reopen' }).click();
  // (Prompt 72: Reopen makes it not ended; Go live makes it live again.)
  await expectToday(page, 'Upcoming');
  await go.click();
  await expectToday(page, 'Live', 0);
});

// ---- Clients: archive, restore, slugs ---------------------------------------------------------------

test('an archived client is not selectable on Today, a live client cannot be archived, and restoring brings it back', async ({ page }) => {
  await planToday('c-kroger', 'kroger');
  await planToday('c-dominos', 'dominos');
  await openAdmin(page, 'Clients');
  const dominos = clientRow(page, "Domino's");
  page.once('dialog', (dialog) => dialog.accept());
  await rowAction(dominos, 'Archive');
  await expect(dominos).toContainText('Archived');
  expect((await ds.getClient('c-dominos')).status).toBe('archived');
  await menuItem(dominos, 'Generate QR', 'disabled'); // (Prompt 45: in the card's "···" menu)
  await chooseTab(page, 'Today');
  expect(await clientOptions(page)).toEqual([expect.stringMatching(/^Kroger/)]);
  // The server refuses it as well, whatever the page says.
  await expect(ds.activateClient('c-dominos', today)).rejects.toMatchObject({ code: 'client-archived' });
  await chooseTab(page, 'Clients');
  await rowAction(dominos, 'Restore');
  await expect(dominos).toContainText('Active');
  await chooseTab(page, 'Today');
  expect(await clientOptions(page)).toEqual([expect.stringMatching(/^Domino's/), expect.stringMatching(/^Kroger/)]);

  // A live client has no Archive button to press, and if it goes live after the page loaded, the click is refused.
  await pickClient(page, 'Kroger');
  await goLiveButton(page).click();
  await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
  await chooseTab(page, 'Clients');
  const kroger = clientRow(page, 'Kroger');
  await expect(kroger).toContainText('Live now');
  await menuItem(kroger, /^Archive/, 'disabled');
  await chooseTab(page, 'Today');
  await pickClient(page, "Domino's");
  await goLiveButton(page).click();
  await expect(page.getByText("Verified: participants now see Domino's")).toBeVisible();
  await chooseTab(page, 'Clients');
  await menuItem(dominos, /^Archive/, 'disabled');
  // (Prompt 72: Domino's going live took nothing from Kroger: both are live, and neither can be archived.)
  await menuItem(kroger, /^Archive/, 'disabled');
  // Kroger's session is stopped, the page reads that, and then another admin makes it live again behind this page's back: the page still thinks it is not.
  await ds.stopLive(`kroger-${today}`);
  await chooseTab(page, 'Today');
  await chooseTab(page, 'Clients');
  await menuItem(kroger, 'Archive', 'enabled');
  await ds.activateClient('c-kroger', today);
  page.once('dialog', (dialog) => dialog.accept());
  await rowAction(kroger, 'Archive');
  await expect(page.locator('.toast')).toContainText('Kroger is live now.');
  expect((await ds.getClient('c-kroger')).status).toBe('active');
});

test('slugs: made from the name, a to z and hyphens only, unique, and locked once a session exists', async ({ page }) => {
  await ds.activateClient('c-kroger', today); // Kroger now has a session
  await openAdmin(page, 'Clients');
  await page.getByRole('button', { name: 'Add client' }).first().click();
  const name = clientName(page);
  // (Prompt 52, Phase 2: a new client's short name is under More details; an edited client's is its Client slug, on the drawer itself.)
  const slug = page.locator('#client-slug');
  await name.fill("Domino's Pizza!");
  await moreDetails(page);
  await expect(slug).toHaveValue('dominos-pizza');
  // Typing in the slug stops it following the name.
  await slug.fill('Bad Slug');
  await expect(page.locator('#slug-help')).toContainText('Use a to z, 0 to 9 and hyphens');
  await name.fill('Something Else');
  await expect(slug).toHaveValue('Bad Slug');
  await slug.fill('kroger');
  await expect(page.locator('#slug-help')).toContainText('Kroger already uses this slug.');
  await saveClient(page).click();
  await expect(page.getByRole('alert')).toContainText('Kroger already uses this slug.');
  expect((await ds.listClients()).map((client: { id: string }) => client.id)).not.toContain('c-kroger-2');
  for (const [typed, message] of [['-start', /Use a to z/], ['two--hyphens', /Use a to z/], ['under_score', /Use a to z/], ['x'.repeat(41), /40 characters/]] as const) {
    await slug.fill(typed);
    await expect(page.locator('#slug-help')).toContainText(message);
  }
  await slug.fill('something-else');
  await expect(page.locator('#slug-help')).toContainText('Session ids are the slug, the date and the start time');
  await saveClient(page).click();
  await page.getByRole('button', { name: 'All clients' }).click(); // (Prompt 52: the workspace's way back)
  await expect(clientRow(page, 'Something Else')).toContainText('something-else');
  // Two admins adding the same slug together: the second is refused by the unique id, not by luck.
  await expect(ds.createClient({ id: 'c-something-else', name: 'Again', slug: 'something-else' })).rejects.toMatchObject({ status: 409 });

  // A client with a session has its slug locked; one without can still change it, and an edit bumps ThemeVersion.
  const kroger = clientRow(page, 'Kroger');
  await kroger.getByRole('button', { name: 'Edit: Kroger' }).click(); // (Prompt 45: in the card's "···" menu; Prompt 52: the row's own Edit)
  await expect(slug).toBeDisabled();
  await expect(page.locator('#slug-help')).toContainText('Locked: this client already has sessions');
  await page.getByLabel('Event title').fill('KROGER NIGHT');
  await saveClient(page).click();
  await expect(clientForm(page)).toHaveCount(0);
  await expect(kroger).toBeVisible();
  const edited = await ds.getClient('c-kroger');
  expect(edited).toMatchObject({ slug: 'kroger', themeVersion: 2 });
  expect(edited.theme).toMatchObject({ version: 2, copy: { eventTitle: 'KROGER NIGHT' } });
  expect(edited.theme.copy.eventSubtitle, 'the words it did not touch stayed').toBe("Celebrating 140+ years of Kroger's history and the people who built them.");
  expect(edited.theme.tokens['--action'], 'and so did its palette').toBe('#296CD4');
  const fresh = clientRow(page, 'Something Else');
  await fresh.getByRole('button', { name: 'Edit: Something Else' }).click();
  await expect(slug).toBeEnabled();
  await slug.fill('something-new');
  await saveClient(page).click();
  await expect(page.locator('tr.client-row', { hasText: 'something-new' })).toBeVisible();
  expect((await ds.getClient('c-something-else')).slug).toBe('something-new');
});

// ---- Every capability of the old tabs is still reachable --------------------------------------------

test.describe('capabilities that moved', () => {
  // (Prompt 45: any other session was made live from Previous sessions. Prompt 52, Phase 2, design pages 3 to 7: Previous sessions holds today's
  // ended sessions, and an earlier day's session opens on its own day, by the date navigator or its address, to be read: only today's goes live.)
  test("active session: Go live starts the session picked; an earlier day's session opens on its day, to read, with no Go live", async ({ page }) => {
    await planToday('c-kroger', 'kroger');
    await openAdmin(page);
    await pickClient(page, 'Kroger');
    await goLiveButton(page).click();
    await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
    expect(await ds.getSession(`kroger-${today}`)).toMatchObject({ isLive: true }); // (Prompt 72: the session's own row)
    await expect(status(page), 'Prompt 47: no session id on Today').not.toContainText(`kroger-${today}`);
    await expectToday(page, 'Live', 0);
    expect((await ds.getLiveExperience()).status).toBe('live');
    // The seed's own session (made before ids were <slug>-<date>), on 18 Sep 2026.
    // (The address is read as the page opens: today-pickers.spec.ts.)
    await page.evaluate(() => { window.location.hash = '#today?session=s-kroger-kickoff'; });
    await page.reload();
    await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
    await page.getByRole('button', { name: 'Unlock' }).click();
    const kickoff = page.locator('.slots button.slot[data-session="s-kroger-kickoff"]');
    await expect(kickoff).toHaveAttribute('aria-current', 'true');
    await expect(kickoff).toContainText('Kroger');
    await expect(page.getByTestId('today-date')).toHaveAttribute('aria-label', /18 September 2026/);
    await expect(goLiveButton(page)).toHaveCount(0);
  });

  // (Prompt 66, the owner, 16 Dec 2026: the settings are set before Go live and can still be changed while live.)
  test('visit mode, activity flow, end and reopen are controls on Today', async ({ page, browser }) => {
    await planToday('c-kroger', 'kroger');
    await openAdmin(page);
    await pickClient(page, 'Kroger');
    await page.getByRole('radio', { name: 'Personal QR code' }).check();
    await expect.poll(async () => (await ds.getSession(`kroger-${today}`)).participationMode).toBe('client-visit');
    await page.getByRole('radio', { name: 'Any order' }).check();
    await expect.poll(async () => (await ds.getSession(`kroger-${today}`)).activityFlow).toBe('open');
    // Back to staff: guest codes nobody scanned stop working, so it asks.
    page.once('dialog', (dialog) => { expect(dialog.message()).toContain('QR codes nobody has scanned yet, printed ones too, stop working'); void dialog.accept(); });
    await page.getByRole('radio', { name: 'Staff sign-in' }).check();
    await expect.poll(async () => (await ds.getSession(`kroger-${today}`)).participationMode).toBe('staff');
    await goLiveButton(page).click();
    await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
    await expect(page.getByTestId('controls-summary')).toHaveCount(0);
    await page.getByRole('radio', { name: 'In order' }).check();
    await expect.poll(async () => (await ds.getSession(`kroger-${today}`)).activityFlow).toBe('sequential');

    // End session: participants are told, by themselves, at their next check; Reopen brings it back.
    const guest = await another(browser);
    await guest.page.goto(participantUrl);
    await expect(guest.page.getByText('Welcome to the Kroger experience.', { exact: true })).toBeVisible();
    page.once('dialog', (dialog) => { expect(dialog.message()).toContain('End the Kroger session?'); void dialog.accept(); });
    await page.getByRole('button', { name: 'End session' }).click();
    await expectToday(page, 'Ended');
    await expect(status(page)).toContainText('This session has ended'); // (Prompt 52, design page 7)
    expect((await ds.getSession(`kroger-${today}`)).status).toBe('completed');
    // The page that was open notices by itself (the local server is checked every 3 seconds; SharePoint every 20), and a reloaded one says the same.
    const ended = guest.page.getByRole('heading', { name: 'This session has ended.' });
    await expect(ended).toBeVisible({ timeout: 12_000 });
    await expect(guest.page.getByText('Thank you. Your answers are saved.')).toBeVisible();
    // (Prompt 72: a page at the plain address, opened again, knows of no session: nothing is live. A page at the session's own link says it ended.)
    await guest.page.reload();
    await expect(guest.page.getByRole('heading', { name: "Today's experience isn't live yet" })).toBeVisible();
    const linked = await another(browser);
    await linked.page.goto(`${participantUrl}?s=kroger-${today}`);
    await expect(linked.page.getByRole('heading', { name: 'This session has ended.' })).toBeVisible();
    await linked.context.close();
    // (Prompt 45: Reopen is the ended session's button under Previous sessions.)
    await page.locator('.previous__row').filter({ hasText: 'Kroger' }).getByRole('button', { name: /^Reopen/ }).first().click();
    // (Prompt 72: Reopen makes the session not ended; it is live again when a person goes live with it. Until then End left it live by the
    // settings item's pointer, so Reopen alone brought the guests back.)
    await expectToday(page, 'Upcoming');
    await goLiveButton(page).click();
    await expectToday(page, 'Live', 0);
    // And the page that was waiting goes back to Welcome, again by itself.
    await expect(guest.page.getByText('Welcome to the Kroger experience.', { exact: true })).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole('button', { name: 'End session' })).toBeVisible();
    expect((await ds.getSession(`kroger-${today}`)).status).toBe('not-started');
    await guest.context.close();
  });

  test('Guests and QR: the roster, a code for each guest, replacing and disabling, and recent entries', async ({ page }) => {
    await ds.activateClient('c-kroger', today);
    await ds.setSessionParticipationMode(`kroger-${today}`, 'client-visit');
    await ds.recordUserVisit({ id: 'visit-1', sessionId: `kroger-${today}`, clientId: 'c-kroger', entryMode: 'client-visit', visitorName: 'Earlier Guest', visitedAt: new Date().toISOString() });
    await openAdmin(page, 'Guests and QR');
    // (Prompt 52, design pages 38 to 44: the live banner names the client and the day; Add guest is a drawer.)
    await expect(page.getByTestId('guests-live')).toContainText(`Live session Kroger · ${dayWords(today)}`);
    await page.getByRole('button', { name: 'Add guest' }).first().click();
    await page.getByTestId('guest-drawer').getByRole('textbox', { name: /^Guest name/ }).fill('Jordan Lee');
    await page.getByTestId('guest-drawer').getByRole('button', { name: 'Add guest', exact: true }).click();
    // (Prompt 39: the guest list is a table: a guest is a row.)
    const guest = page.getByRole('row').filter({ hasText: 'Jordan Lee' });
    await expect(guest).toContainText('No code');
    await guest.getByRole('button', { name: 'Generate QR' }).click();
    await expect(page.getByRole('img', { name: /Single-use check-in QR code for Jordan Lee/ })).toBeVisible();
    await page.keyboard.press('Escape'); // (Prompt 52: the code is shown in a dialog)
    await expect(guest).toContainText('Unused'); // (Prompt 52, design page 38: a code nobody has scanned is Unused)
    const before = (await ds.listQrTokens()).length;
    const first = (await ds.listQrTokens()).at(-1);
    await rowAction(guest, 'Replace code'); // (Prompt 45: a guest's other actions are in its "···" menu)
    await expect.poll(async () => (await ds.listQrTokens()).length).toBe(before + 1);
    await page.getByRole('dialog', { name: 'Guest QR code' }).getByRole('button', { name: 'Close' }).click(); // (the new code is shown too)
    expect((await ds.getQrToken(first.id)).used, 'the replaced code no longer works').toBe(true);
    await rowAction(guest, 'Disable');
    await expect(guest).toContainText('Disabled');
    await page.getByRole('button', { name: /^Recent app entries/ }).click(); // (Prompt 33: folded, closed on every visit.)
    await expect(page.getByText('Earlier Guest')).toBeVisible();
    // With staff sign-in on, the roster steps aside and points to Today.
    await ds.setSessionParticipationMode(`kroger-${today}`, 'staff');
    await chooseTab(page, 'Today');
    await chooseTab(page, 'Guests and QR');
    await expect(page.getByText(/Staff sign-in is on/)).toBeVisible();
    await page.getByRole('button', { name: 'Open Today' }).click();
    await expect(tabNamed(page, 'today')).toHaveAttribute('aria-selected', 'true');
  });

  test('Results: each iPad, the live tally, the Live display, and restarting one track', async ({ page, browser, context }) => {
    const session = (await ds.activateClient('c-kroger', today)).session;
    const guest = await another(browser);
    await guest.page.goto(participantUrl);
    await guest.page.getByRole('button', { name: 'Click here to begin' }).click();
    await guest.page.getByRole('button', { name: "Kroger's History" }).click();
    await guest.page.locator('.pms-options button').nth(1).click();
    await expect(guest.page.locator('.pms-options button').nth(1)).toHaveAttribute('data-state', 'correct');
    const [track] = await ds.listClientTracks(session.id);
    await expect.poll(async () => (await ds.getParticipantResponses(track.id))?.responses.length ?? 0).toBe(1);
    await openAdmin(page, 'Results');
    await expect(page.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
    const card = page.locator(`article[data-session="${session.id}"]`);
    // The card's Live display (it was the Master screen link, opening the participant page) opens the wall in a new tab (Prompt 78), and Results in its
    // breadcrumb goes to Results there; this page stays where it is.
    const [wall] = await Promise.all([context.waitForEvent('page'), card.getByRole('link', { name: /^Live display/ }).click()]);
    await useServer(wall);
    await wall.getByRole('textbox', { name: 'PIN' }).fill(PIN);
    await wall.getByRole('button', { name: 'Unlock' }).click();
    await expect(wallTitle(wall)).toHaveText('Kroger');
    await expect(meta(wall)).toContainText('1 answer from 1 iPad');
    await wall.getByRole('button', { name: 'Results', exact: true }).click();
    await expect(wall.locator(`article[data-session="${session.id}"]`)).toBeVisible();
    await wall.close();
    await expect(card).toContainText('1 of');
    await expect(card.locator('details.tally')).toHaveAttribute('open', ''); // (Prompt 34: the charts are open unless folded.)
    await expect(card.getByText(/1 answer from 1 iPad\b/)).toBeVisible();
    await expect(card.getByRole('button', { name: 'End session' }), 'ending a session is on Today').toHaveCount(0);
    await card.getByRole('button', { name: /^People/ }).click(); // (Prompt 33: the participants are folded under the charts.)
    await card.getByRole('button', { name: 'Restart...' }).click();
    // (Prompt 56, Phase 5, design page 50: Restart is a dialog; "Very beginning" and "Restart guest".)
    await page.getByRole('dialog').getByText('Very beginning').click();
    await page.getByRole('button', { name: 'Restart guest', exact: true }).click();
    await expect(page.locator('.toast')).toContainText('restarted · 1 answers removed');
    expect((await ds.getParticipantResponses(track.id))?.responses ?? []).toHaveLength(0);
    await guest.context.close();
  });

  test('Clients: a check-in code for iPads, logo upload, and delete protection', async ({ page }) => {
    // Phase 10c-2a: the visits and the QR codes are read by session, never as whole lists (which only grow).
    const wholeLists: string[] = [];
    page.on('request', (request) => { const url = new URL(request.url()); if (request.method() === 'GET' && /\/api\/(qrtokens|tracks)$/.test(url.pathname) && !url.search) wholeLists.push(url.pathname); });
    await openAdmin(page, 'Clients');
    const kroger = clientRow(page, 'Kroger');
    // Not live yet: the code needs the live session, and says so.
    await rowAction(kroger, 'Generate QR');
    await expect(page.locator('.toast')).toContainText('Kroger is not live. Go live with it on Today first');
    await ds.activateClient('c-kroger', today);
    await rowAction(kroger, 'Generate QR');
    await expect(page.getByRole('img', { name: 'QR code that checks an iPad in' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Check-in link' })).toHaveValue(/\/index\.html\?qr=/);
    const had = (await ds.listQrTokens()).length;
    await page.getByRole('button', { name: 'New code' }).click();
    await expect.poll(async () => (await ds.listQrTokens()).length).toBe(had + 1);
    // The codes listed are this session's two: the one that was showing and the new one, newest first.
    await expect(page.locator('.qr-editor .rows--flat .row')).toHaveCount(2);
    await expect(page.locator('.qr-editor .rows--flat .row').first()).toContainText('(showing)');
    await page.getByRole('button', { name: 'Done' }).click();
    // Delete protection: a client with activities and sessions is not deleted, and one that is live is said to be live. That comes from
    // what is live (AppSettings); the legacy look's one item ("the active theme") is not asked for.
    const themeAsked: string[] = [];
    page.on('request', (request) => { if (/\/api\/theme\b/.test(request.url())) themeAsked.push(request.url()); });
    await rowAction(kroger, 'Delete');
    await expect(page.locator('.toast')).toContainText("Can't delete Kroger: it's used by a session, a client track, a QR token, today's live session");
    await expect(page.locator('.toast')).not.toContainText('the active theme');
    expect(themeAsked).toEqual([]);
    expect(await ds.getClient('c-kroger')).toBeTruthy();
    // Logo upload (it moved from the Clients form to Brand Studio's Client logo, which also keeps Clients.LogoUrl in step for the legacy app).
    await openBrand(page, "Domino's"); // (Prompt 45: Brand is a tab of the client; Prompt 52: the workspace's Brand tab, Assets first)
    await page.locator('section.asset-row[data-slot="logo"] input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: await makeImage(page, { width: 900, height: 450, type: 'image/png', paint: 'logo' }) });
    await page.getByRole('dialog', { name: /Crop and fit/ }).getByRole('button', { name: 'Use this picture' }).click();
    await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
    await expect.poll(async () => (await ds.getClient('c-dominos')).logoUrl).toMatch(/^\/assets\/images\/clients\/dominos-logo-[0-9a-f]{10}\.(webp|png)$/);
    await expect(page.getByTestId('brand-status')).toHaveText('All changes saved');
    await chooseTab(page, 'Clients'); // (Phase 18: Brand is a view of Content; no Back button)
    // A client nothing refers to is deleted after a confirmation.
    const spare = await addClient('Spare Co');
    await chooseTab(page, 'Today');
    await chooseTab(page, 'Clients');
    page.once('dialog', (dialog) => dialog.accept());
    await rowAction(clientRow(page, 'Spare Co'), 'Delete');
    await expect(clientRow(page, 'Spare Co')).toHaveCount(0);
    expect(await ds.getClient(spare)).toBeNull();
    expect(wholeLists, 'no whole list of visits or codes was read').toEqual([]);
  });

  test('Content opens with the activities and their live switches, and the PIN gate still guards the page', async ({ page }) => {
    await useServer(page);
    await page.goto(adminUrl);
    await expect(page.getByText('The PIN gates navigation only. SharePoint permissions control data access.')).toBeVisible();
    await page.getByRole('textbox', { name: 'PIN' }).fill('0000');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByRole('alert')).toContainText('Incorrect PIN');
    await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByRole('tab')).toHaveText(['Today', 'Clients', 'Results']);
    await chooseTab(page, 'Content');
    // (Prompt 45: Content is Activities, a tab inside the client; the client is chosen by opening it.)
    await page.evaluate(() => { window.location.hash = '#clients/kroger/activities'; });
    await expect(page.locator('#workspace-heading')).toHaveText('Kroger');
    // (Prompt 52, design page 13: the client template is the whole list; the live switch is in the selected activity's panel.)
    await chooseOption(page.locator('#acts-session'), { label: 'Client template' });
    await page.locator('li.acts__row[data-activity="sec-trivia"] .acts__select').click();
    await expect(page.locator('.acts__detail').getByRole('checkbox', { name: "Set Kroger's History live" })).toBeChecked();
    await page.getByRole('button', { name: 'Lock' }).click();
    await expect(page.getByRole('textbox', { name: 'PIN' })).toBeVisible();
  });
});

// ---- Layout, keyboard and screenshots ---------------------------------------------------------------

const viewports = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

// (Prompt 52, D7: the admin's controls are the design's 32 to 36 px; Results and People keep 44, and live-display.spec.ts checks them there.)
async function expectFits(page: Page, label: string, floor = 32) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${label}: no horizontal page scroll`).toBe(true);
  const small = await page.evaluate((least) => {
    // (Prompt 52: the date navigator's native picker is an anchor nobody reaches, aria-hidden and out of the tab order, so not a target.)
    const clickable = [...document.querySelectorAll<HTMLElement>('button, a[href], select, input:not([type="hidden"]):not([type="file"]), textarea, summary, [role="tab"]')]
      .filter((element) => !(element.getAttribute('aria-hidden') === 'true' && element.tabIndex === -1));
    return clickable
      // A check box, radio or switch is operated through its label; a hidden input is not a target at all.
      .map((element) => (element.matches('input[type="radio"], input[type="checkbox"]') ? element.closest('label') ?? element : element))
      .filter((element, index, all) => all.indexOf(element) === index)
      // (The design's switch is 48 by 24, WCAG 2.5.8's 24 px least: Prompt 52, REFACTOR-52 Phase 8.)
      .map((element) => ({ name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 32), box: element.getBoundingClientRect(), hidden: getComputedStyle(element).visibility === 'hidden', floor: element.getAttribute('role') === 'switch' ? 23.5 : least }))
      .filter(({ box, hidden, floor }) => !hidden && box.width > 2 && box.height > 2 && (box.width < floor || box.height < floor))
      .map(({ name, box }) => `${name}: ${Math.round(box.width)}x${Math.round(box.height)}`);
  }, floor - 0.5);
  expect(small, `${label}: targets under ${floor}px`).toEqual([]);
}

test('the admin fits 390, 820 and 1440 wide on every tab: no sideways scroll, 32px targets, and screenshots', async ({ page, browser }) => {
  test.setTimeout(120_000);
  // A client with problems, so the blockers screen has something to show; Kroger live with a guest in the roster.
  const blocked = await addClient('Acme Foods');
  await addActivity(blocked, { questions: [{ prompt: 'A question with no answers', options: [] }, { prompt: 'Which one is right?', options: [['A', false], ['B', false]] }] });
  await planToday(blocked, 'acme-foods');
  const { session } = await ds.activateClient('c-kroger', today);
  await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger');
  await ds.setSessionParticipationMode(session.id, 'client-visit');
  const visitor = await ds.createVisitor({ sessionId: session.id, displayName: 'Jordan Lee', enabled: true });
  // The guest scans their code, which is what puts their name on the visit.
  const code = await ds.provisionQrToken('c-kroger', session.id, { visitorId: visitor.id });
  await (await ds.openQrScan(code.id)).claim();

  for (const size of viewports) {
    const tag = `${size.width}x${size.height}`;
    await page.setViewportSize(size);
    await openAdmin(page);
    await expectToday(page, 'Live', 2);
    await expectFits(page, `Today (live) at ${tag}`);
    await shoot(page, `today-live-${tag}`);
    await pickClient(page, 'Acme Foods');
    await expect(goLiveButton(page)).toBeDisabled();
    await expect(page.getByTestId('go-live-why')).toBeVisible();
    await expectFits(page, `Today (blockers) at ${tag}`);
    await shoot(page, `today-blockers-${tag}`);
    for (const tab of ['Clients', 'Content', 'Guests and QR', 'Results']) {
      await chooseTab(page, tab);
      // (Prompt 45: Content and Guests and QR are tabs inside a client, whose name is the heading.)
      if (tab === 'Content' || tab === 'Guests and QR') await expect(page.locator('#workspace-heading')).toBeVisible();
      else await expect(page.getByRole('heading', { name: tab, exact: true }).first()).toBeVisible();
      await page.waitForTimeout(150);
      await expectFits(page, `${tab} at ${tag}`);
      if (tab === 'Clients') {
        await page.getByRole('button', { name: 'Add client' }).first().click();
        await expectFits(page, `Clients, add form at ${tag}`);
        await clientName(page).fill('Brightside Grocers');
        await shoot(page, `clients-${tag}`);
        await page.getByRole('button', { name: 'Cancel' }).click();
      }
      if (tab === 'Guests and QR') await shoot(page, `guests-${tag}`);
    }
    // The tab the page is on is visible in the bar (from 1,024 px), or Menu is (below it: Prompt 39).
    const shown = (await page.getByTestId('tabs-menu').isVisible()) ? page.getByTestId('tabs-menu') : tabNamed(page, 'results');
    expect(await shown.evaluate((tab) => { const box = tab.getBoundingClientRect(); return box.left >= 0 && box.right <= window.innerWidth; })).toBe(true);
  }

  // Not live, at each width.
  await ds.endSession(session.id);
  for (const size of viewports) {
    await page.setViewportSize(size);
    await openAdmin(page);
    // (Prompt 52, design page 3: the head's line is the day's; nothing live is the strip's Live 0 and no End session.)
    await expect(page.getByTestId('today-line')).toHaveText('View the day’s sessions and prepare each one to go live.');
    await expect(page.getByTestId('end-session')).toHaveCount(0);
    await expectFits(page, `Today (not live) at ${size.width}`);
    await shoot(page, `today-not-live-${size.width}x${size.height}`);
  }
  // (Prompt 72: this was the switch confirmation at each width, which is gone.) The Live now panel at each width: Domino's is live with a
  // participant, and so is a session of Kroger's.
  await planToday('c-kroger', 'kroger-later');
  await ds.activateClient('c-dominos', today);
  await ds.beginVisit(crypto.randomUUID(), `dominos-${today}`, 'c-dominos');
  await ds.goLive({ sessionId: `kroger-later-${today}` });
  for (const size of viewports) {
    await page.setViewportSize(size);
    await openAdmin(page);
    const panel = page.getByTestId('live-now');
    await expect(panel.locator('.livenow__card')).toHaveCount(2);
    await expect(panel).toContainText('1 participant');
    await expectFits(page, `Live now at ${size.width}`);
    expect(await panel.evaluate((element) => { const box = element.getBoundingClientRect(); return box.left >= 0 && box.right <= window.innerWidth; })).toBe(true);
    await shoot(page, `today-live-now-${size.width}x${size.height}`, { full: false });
  }
  expect(browser).toBeTruthy();
});

test('keyboard: the tab row is one stop with arrows, every control shows the green ring, and Enter on Go live works', async ({ page }) => {
  await ds.activateClient('c-kroger', today);
  await planToday('c-dominos', 'dominos');
  await openAdmin(page);
  await expectToday(page, 'Live', 0);
  // Tab order: Lock, the tab row (one stop), the panel, then the page in reading order.
  const order: string[] = [];
  const rings: string[] = [];
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  for (let step = 0; step < 14; step += 1) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const style = getComputedStyle(element);
      return {
        name: (element.getAttribute('aria-label') || element.getAttribute('aria-controls') || element.textContent?.trim() || element.id || `${element.tagName} ${element.getAttribute('type') ?? ''}`).replace(/\s+/g, ' ').slice(0, 28),
        outline: `${style.outlineStyle} ${style.outlineWidth}`, halo: style.boxShadow !== 'none', role: element.getAttribute('role') ?? element.tagName.toLowerCase(),
      };
    });
    order.push(`${focused.role}:${focused.name}`);
    if (focused.outline !== 'solid 2px' || !focused.halo) rings.push(`${focused.role}:${focused.name} ${focused.outline}`);
  }
  expect(rings, 'every stop draws the 3px green ring with its halo').toEqual([]);
  // (Prompt 39: the bar is read left to right: the tabs, then the person and Lock.)
  // (Prompt 47: the Client and Session fields are comboboxes; there is no date field.)
  // (Prompt 52, design page 3: the head's date navigator comes first; the client filter is in the Day schedule.)
  expect(order.slice(0, 5)).toEqual(['tab:admin-panel', 'button:Lock', expect.stringMatching(/^tabpanel:/), 'button:Previous day', expect.stringMatching(/^button:Date: /)]);
  expect(order).toContain('combobox:today-client-list');
  expect(order.filter((entry) => entry.startsWith('tab:')), 'the six tabs are one tab stop').toHaveLength(1);

  // Arrow keys move along the row and open the tab; Home and End jump.
  await page.getByRole('tab', { name: 'Today' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Clients' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Clients' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Results' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByRole('tab', { name: 'Today' })).toBeFocused();

  // Pick Domino's, then Enter on Go live with the keyboard (nobody is in Kroger, so no confirmation).
  await page.locator('#today-client').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.type('Dom');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(page.locator('#today-client')).toBeFocused();
  // (Prompt 52: the filter keeps the schedule to Domino's and selects its first session; the Session field is gone.)
  await expect(page.locator('.slots button.slot[aria-current="true"] .slot__what .small')).toHaveText("Domino's");
  await expect(goLiveButton(page)).toBeEnabled();
  await goLiveButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText("Verified: participants now see Domino's")).toBeVisible();

  // (Prompt 72: this was the switch confirmation's focus and Escape; there is no confirmation.) With a participant in Domino's, Enter on Go
  // live for Kroger asks nothing and leaves Domino's live.
  await ds.beginVisit(crypto.randomUUID(), `dominos-${today}`, 'c-dominos');
  await expect(page.getByTestId('readiness-summary')).toContainText('· 1 participant.', { timeout: 15_000 }); // (Prompt 52: Check again is before Go live only; the live count comes every POLL_MS)
  // Kroger, live since the top of this test, is stopped so that it can go live again from the keyboard.
  await ds.stopLive((await ds.listLiveSessions()).find((session: { clientId: string }) => session.clientId === 'c-kroger').id);
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.locator('#today-client').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('Kro');
  await page.keyboard.press('Enter');
  await expect(page.locator('#today-client')).toHaveText('Kroger');
  await expect(page.getByText(/takes the place of/)).toHaveCount(0);
  await expect(goLiveButton(page), 'enabled once the readiness of the chosen session is read').toBeEnabled();
  await goLiveButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Verified: participants now see Kroger')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await ds.listLiveSessions()).map((session: { clientId: string }) => session.clientId).sort()).toEqual(['c-dominos', 'c-kroger']);
});
