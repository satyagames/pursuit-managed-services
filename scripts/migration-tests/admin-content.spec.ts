import { test, expect, type Page } from '@playwright/test';
import {
  activityRow, activityTitles, activityTools, addActivity, another, answerQuestions, chooseTab, ds, expectClient, expectFits, openAdmin, participantUrl, pickClient, shoot, startLocal, stopLocal,
  today, viewports, type Local,
} from './admin-local.js';
import { chooseOption, expectFieldValue, expectFieldWords } from './fields.js';

// Phase 5b: the Content screen, scoped by client, end to end. The BUILT admin and participant pages
// against the REAL local server on a scratch copy of server/data, one server per test. What is on
// screen is what the data says, and what a participant sees is what the data says. Screenshots go to
// test-results/admin/ and are looked at, not only taken.

let local: Local;
test.beforeEach(async () => { local = await startLocal(); });
test.afterEach(async () => { await stopLocal(local); });

const logoSvg = (text: string, fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect x="30" y="20" width="180" height="80" rx="40" fill="${fill}"/><text x="120" y="72" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="30" fill="#fff">${text}</text></svg>`;
const hub = (page: Page) => page.locator('button.activity');
const confirmWith = (page: Page, accept = true) => {
  const seen: string[] = [];
  page.once('dialog', (dialog) => { seen.push(dialog.message()); void (accept ? dialog.accept() : dialog.dismiss()); });
  return seen;
};
// (Prompt 52, Phase 5: Add and Edit activity are a drawer, its name "Activity name"; Delete is a dialog, the shared ConfirmDialog.)
const dialogOf = (page: Page) => page.getByTestId('activity-drawer');
const nameOf = (page: Page) => dialogOf(page).getByLabel(/^Activity name/);
const confirmOf = (page: Page) => page.locator('dialog.confirm');
// (Prompt 38) An activity's Rename or describe, Duplicate and Delete were in its more menu. Prompt 52, design page 22: Edit activity and Delete
// activity are buttons in the selected activity's head, Duplicate is in its "···" menu.
async function activityAction(page: Page, id: string, title: string, item: 'Rename or describe' | 'Duplicate' | 'Delete') {
  const detail = await activityTools(page, id);
  if (item === 'Rename or describe') await detail.getByRole('button', { name: 'Edit activity', exact: true }).click();
  else if (item === 'Delete') await detail.getByRole('button', { name: 'Delete activity', exact: true }).click();
  else {
    await detail.getByRole('button', { name: `More actions for ${title}` }).click();
    await detail.getByRole('menuitem', { name: item }).click();
  }
}
async function openLayout(page: Page) {
  const fold = page.locator('details').filter({ has: page.locator('summary', { hasText: /^Layout/ }) });
  if ((await fold.getAttribute('open')) === null) await fold.locator('summary').click();
}

/** A participant's hub. (Prompt 72: `sessionId` is the session's own link, index.html?s=, for when several sessions are live.) */
async function participantHub(browser: Parameters<typeof another>[0], sessionId = '') {
  const guest = await another(browser, local);
  await guest.page.goto(sessionId ? `${participantUrl}?s=${encodeURIComponent(sessionId)}` : participantUrl);
  await guest.page.getByRole('button', { name: 'Click here to begin' }).click();
  await expect(guest.page.locator('button.activity').first()).toBeVisible();
  return guest;
}

// ---- Scoped by client ---------------------------------------------------------------------------------

test("the client switcher shows only that client's activities, and an activity made under Domino's is neither on Kroger's list nor on a Kroger participant page", async ({ page, browser }) => {
  await openAdmin(page, local, 'Content');
  // Nothing is live: the first active client by name.
  await expectClient(page, 'c-dominos');
  await expect(activityTitles(page)).toHaveText(["Domino's History", 'Guess the Innovation']);
  await pickClient(page, 'Kroger');
  await expect(activityTitles(page)).toHaveText(["Kroger's History", 'Guess the Brand', 'Confidence Continuum', 'Open Feedback', 'Straight Talk']);
  await expectFieldWords(page.locator('#acts-session'), 'Client template'); // (Prompt 52: the client's whole list)

  await pickClient(page, "Domino's");
  await page.getByRole('button', { name: 'Add activity' }).first().click();
  await nameOf(page).fill('Menu Deep Dive');
  await dialogOf(page).getByLabel('Description').fill('Pizzas, sides and desserts');
  await dialogOf(page).getByRole('button', { name: 'Add activity', exact: true }).click();
  await expect(activityTitles(page)).toHaveText(["Domino's History", 'Guess the Innovation', 'Menu Deep Dive']);
  const created = (await ds.listClientSections('c-dominos')).at(-1);
  expect(created).toMatchObject({ title: 'Menu Deep Dive', clientId: 'c-dominos', enabled: false, order: 3, description: 'Pizzas, sides and desserts', questionIds: [] });

  await pickClient(page, 'Kroger');
  await expect(activityTitles(page)).toHaveText(["Kroger's History", 'Guess the Brand', 'Confidence Continuum', 'Open Feedback', 'Straight Talk']);
  expect((await ds.listClientSections('c-kroger')).map((section: { title: string }) => section.title)).not.toContain('Menu Deep Dive');

  // Switch it on (it has no questions, so the screen asks first).
  await pickClient(page, "Domino's");
  const asked = confirmWith(page);
  await (await activityTools(page, created.id)).locator('label.switch').click();
  await expect.poll(async () => (await ds.getSection(created.id)).enabled).toBe(true);
  expect(asked[0]).toContain('"Menu Deep Dive" has no questions');

  // A Kroger participant sees Kroger's switched-on activities and nothing of Domino's.
  await ds.activateClient('c-kroger', today);
  const kroger = await participantHub(browser);
  await expect(hub(kroger.page)).toHaveText([/Kroger's History/, /Guess the Brand/, /Confidence Continuum/, /Open Feedback/]);
  await kroger.context.close();
  // And a Domino's participant sees the new one beside Domino's own.
  // (Prompt 72: Kroger stays live when Domino's goes live, so the plain link names no session; Domino's guests open its own link.)
  await ds.activateClient('c-dominos', today);
  const dominos = await participantHub(browser, `dominos-${today}`);
  await expect(hub(dominos.page)).toHaveText([/Domino's History/, /Guess the Innovation/, /Menu Deep Dive/]);
  await dominos.context.close();
  await shoot(page, 'content-dominos-after-add', { full: false });
});

test('it opens on the live client; a client picked this visit stays picked while the live client is unchanged, and the screen follows a new live client', async ({ page }) => {
  await ds.createClient({ id: 'c-acme', name: 'Acme Foods', slug: 'acme-foods', status: 'active', logoUrl: '', primaryColor: '#045bcc', secondaryColor: '#64748b', createdAt: new Date().toISOString(), themeVersion: 1 });
  await ds.activateClient('c-kroger', today);
  await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-kroger');
  await expect(page.getByTestId('ws-state')).toHaveText('Live now');
  await pickClient(page, "Domino's");
  await expect(page.getByTestId('ws-state')).toHaveText('Active'); // (Prompt 52, design page 17: every client's status beside its name)
  await page.getByRole('tab', { name: 'Today', exact: true }).click();
  await chooseTab(page, 'Content');
  await expectClient(page, 'c-dominos');
  // Another client goes live: Content opens on it, whatever was picked before.
  await ds.activateClient('c-acme', today);
  await page.getByRole('tab', { name: 'Today', exact: true }).click();
  await chooseTab(page, 'Content');
  await expectClient(page, 'c-acme');
  // (Prompt 45: the address names the client, so a reload keeps it.) A reload forgets the visit: the old #content starts from what is live again.
  await pickClient(page, "Domino's");
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expectClient(page, 'c-dominos');
  await page.evaluate(() => { window.location.hash = '#content'; });
  await expectClient(page, 'c-acme');
});

// ---- An activity: rename, describe, switch, duplicate, reorder, delete ----------------------------------

test('an activity can be renamed and described, switched, duplicated, moved and deleted', async ({ page }) => {
  await openAdmin(page, local, 'Content');
  await pickClient(page, 'Kroger');

  // Rename: a name the client already has is refused, and nothing is written.
  await activityAction(page, 'sec-straight-talk', 'Straight Talk', 'Rename or describe');
  const form = dialogOf(page);
  await expect(nameOf(page)).toBeFocused();
  await nameOf(page).fill('  guess  the BRAND ');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form.getByRole('alert')).toContainText('already has an activity called "Guess the Brand"');
  expect((await ds.getSection('sec-straight-talk')).title).toBe('Straight Talk');
  await nameOf(page).fill('Straight Talk, revised');
  await form.getByLabel('Description').fill('Plain answers to plain questions.');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(activityRow(page, 'sec-straight-talk')).toContainText('Straight Talk, revised');
  await expect(activityRow(page, 'sec-straight-talk')).toContainText('Plain answers to plain questions.');
  expect(await ds.getSection('sec-straight-talk')).toMatchObject({ title: 'Straight Talk, revised', description: 'Plain answers to plain questions.' });

  // The live switch writes through, and says so.
  const straight = await activityTools(page, 'sec-straight-talk');
  expect((await ds.getSection('sec-straight-talk')).enabled).toBe(false);
  await straight.locator('label.switch').click();
  await expect(page.locator('.toast')).toContainText('Straight Talk, revised is live');
  await expect.poll(async () => (await ds.getSection('sec-straight-talk')).enabled).toBe(true);

  // Duplicate: a whole copy beside the original, not live, with ids of its own.
  const original = await ds.getSection('sec-confidence');
  await activityAction(page, 'sec-confidence', 'Confidence Continuum', 'Duplicate');
  await expect(activityTitles(page).last()).toHaveText('Confidence Continuum (copy)');
  const copy = (await ds.listClientSections('c-kroger')).find((section: { title: string }) => section.title === 'Confidence Continuum (copy)');
  expect(copy).toMatchObject({ enabled: false, clientId: 'c-kroger', order: 6 });
  expect(copy.id).not.toBe(original.id);
  expect(copy.questionIds).toHaveLength(original.questionIds.length);
  expect(copy.questionIds.every((id: string) => !original.questionIds.includes(id))).toBe(true);
  const copiedQuestion = await ds.getQuestion(copy.questionIds[0]);
  expect(copiedQuestion.optionIds).toHaveLength((await ds.getQuestion(original.questionIds[0])).optionIds.length);
  await expect(page.locator('.acts__detail')).toContainText('Confidence Continuum (copy)');

  // Move: Open Feedback goes above Confidence Continuum. The order is the section's Order field, and focus stays on the control. (Prompt 52, design
  // pages 29 and 30: in the Reorder dialog, a draft until Save order, which writes the rows whose place changed.)
  const orderBefore = Object.fromEntries((await ds.listClientSections('c-kroger')).map((section: { id: string; order: number }) => [section.id, section.order]));
  expect([orderBefore['sec-confidence'], orderBefore['sec-open-feedback']]).toEqual([3, 4]);
  await page.locator('.acts__order').getByRole('button', { name: 'Reorder' }).click();
  const reorder = page.getByTestId('reorder-dialog');
  const up = reorder.getByRole('button', { name: 'Move Open Feedback up' });
  await up.click();
  await expect(reorder).toContainText('Open Feedback moved from 04 to 03.');
  await expect(up).toBeFocused();
  await up.click();
  await up.click();
  await expect(up).toBeDisabled();
  await expect(reorder.getByRole('button', { name: 'Move Open Feedback down' }), 'at the top the focus moves to the other arrow').toBeFocused();
  await reorder.getByRole('button', { name: 'Save order' }).click();
  await expect(page.locator('.toast')).toContainText('Activity order saved. Open Feedback is now first.');
  await expect(activityTitles(page)).toHaveText(['Open Feedback', "Kroger's History", 'Guess the Brand', 'Confidence Continuum', 'Straight Talk, revised', 'Confidence Continuum (copy)']);
  await expect.poll(async () => Object.fromEntries((await ds.listClientSections('c-kroger')).map((section: { id: string; order: number }) => [section.id, section.order])), { message: 'every write lands' })
    .toMatchObject({ 'sec-open-feedback': 1, 'sec-trivia': 2, 'sec-guess-the-brand': 3, 'sec-confidence': 4 });

  // Delete: cancelling keeps everything.
  await activityAction(page, 'sec-guess-the-brand', 'Guess the Brand', 'Delete');
  await expect(confirmOf(page)).toContainText('Delete this activity?');
  await confirmOf(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(confirmOf(page)).toHaveCount(0);
  expect(await ds.getSection('sec-guess-the-brand')).toBeTruthy();
});

test('deleting an activity or a question that has recorded answers says how many answers it orphans, and deletes every record of it', async ({ page }) => {
  const history = await ds.getSection('sec-trivia');
  // An earlier day of Kroger's holds an answer to the first question: the screen counts every session of the client, not only today's.
  // (Until Phase 10c-2a the local seed's own answers stood for that. They were in the older shared shape, which nothing reads now.)
  const earlier = await ds.activateClient('c-kroger', '2026-09-30');
  const before = await ds.beginVisit(crypto.randomUUID(), earlier.session.id, 'c-kroger');
  await answerQuestions(before.id, earlier.session.id, 'c-kroger', history.questionIds.slice(0, 1));
  const { session } = await ds.activateClient('c-kroger', today);
  const track = await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger');
  const options = (await Promise.all(history.questionIds.map((id: string) => ds.getQuestion(id)))).flatMap((question: { optionIds: string[] }) => question.optionIds);
  await answerQuestions(track.id, session.id, 'c-kroger', history.questionIds.slice(0, 2));
  const everyAnswer = (await Promise.all((await ds.listSessions()).map((entry: { id: string }) => ds.readSessionResponses(entry.id)))).flat();
  const answersTo = (ids: string[]) => everyAnswer.filter((answer: { questionId: string }) => ids.includes(answer.questionId)).length;
  expect(answersTo([history.questionIds[0]]), 'the first question has today\'s answer and the earlier day\'s').toBe(2);
  expect(answersTo(history.questionIds)).toBe(3);
  await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-kroger');

  // A question first.
  // (Prompt 52, design pages 27 and 28: Delete question and Delete activity are dialogs, the item in a grey box; recorded answers stay a point.)
  await activityTools(page, 'sec-trivia');
  await page.locator('.acts__detail .questions__row').filter({ hasText: 'In 1883, Barney Kroger' }).getByRole('button', { name: /^Delete question/ }).click();
  await expect(confirmOf(page)).toContainText('Delete this question?');
  await expect(confirmOf(page)).toContainText(`This also orphans ${answersTo([history.questionIds[0]])} recorded answers.`);
  await confirmOf(page).getByRole('button', { name: 'Cancel' }).click();
  expect(await ds.getQuestion(history.questionIds[0])).toBeTruthy();

  // Then the whole activity, which is live.
  await activityAction(page, 'sec-trivia', "Kroger's History", 'Delete');
  await expect(confirmOf(page)).toContainText("Kroger's History");
  await expect(confirmOf(page)).toContainText('5 questions in this activity');
  await expect(confirmOf(page)).toContainText(`This also orphans ${answersTo(history.questionIds)} recorded answers.`);
  await expect(confirmOf(page)).toContainText('This activity is live. Deleting it removes it from the client template and participants will see the change straight away.');
  await confirmOf(page).getByRole('button', { name: 'Delete activity' }).click();
  await expect(activityRow(page, 'sec-trivia')).toHaveCount(0);
  expect(await ds.getSection('sec-trivia')).toBeNull();
  for (const id of history.questionIds) expect(await ds.getQuestion(id), id).toBeNull();
  for (const id of options) expect(await ds.getOption(id), id).toBeNull();
  expect((await ds.getSession(session.id)).sectionIds).not.toContain('sec-trivia');
  // The answers are not touched: they are the participant's record.
  expect((await ds.getParticipantResponses(track.id)).responses).toHaveLength(2);
  await expect(page.locator('.toast')).toContainText('"Kroger\'s History" is deleted');
});

// ---- Layout and pictures ----------------------------------------------------------------------------------

test('Layout and option pictures round-trip through the editor, and the participant pager draws a picture tile or a text tile to match', async ({ page, browser }) => {
  await page.route('https://img.test/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: logoSvg(new URL(route.request().url()).pathname.slice(1, 5), '#0B648F') }));
  // An open flow, so the new activity (the third) is not locked behind the two before it.
  const { session } = await ds.activateClient('c-dominos', today);
  await ds.updateSession(session.id, { activityFlow: 'open' });
  await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-dominos');
  await page.getByRole('button', { name: 'Add activity' }).first().click();
  await nameOf(page).fill('Which logo?');
  await dialogOf(page).getByRole('button', { name: 'Add activity', exact: true }).click();
  await expect(activityTitles(page).last()).toHaveText('Which logo?');

  await page.getByRole('button', { name: 'Add question' }).click();
  await page.getByLabel('Question', { exact: true }).fill('Which of these is the pizza logo?');
  await page.getByLabel('Option 1 text').fill('Alpha');
  await page.getByLabel('Option 2 text').fill('Bravo');
  await page.getByLabel('Option 3 text').fill('Charlie');
  await expect(page.getByLabel('Option 4 text'), 'a new question starts with four answer rows').toHaveValue('');
  await page.getByRole('button', { name: 'Remove option' }).nth(3).click();
  await expect(page.getByLabel('Option 4 text')).toHaveCount(0);
  await expect(page.getByLabel(/picture address/), 'a list has no picture fields').toHaveCount(0);
  await openLayout(page);
  await chooseOption(page.getByLabel('Layout'), 'image-grid');
  await expect(page.getByLabel(/picture address/)).toHaveCount(3);
  await expect(page.getByTestId('tile-hint')).toContainText('A text tile will be used for any option with no picture (none has one yet, so every tile shows text)');
  // A link that is not a web address is refused, with the reason.
  await page.getByLabel('Option 1 picture address').fill('javascript:alert(1)');
  await expect(page.locator('.opt__preview').first()).toContainText('Use an address that starts with https://');
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(page.getByRole('alert')).toContainText('Option 1 (Alpha): Use an address that starts with https://');
  // Two pictures and one text tile.
  await page.getByLabel('Option 1 picture address').fill('https://img.test/alpha.svg');
  await page.getByLabel('Option 2 picture address').fill('https://img.test/bravo.svg');
  await expect(page.locator('.opt__preview img').first()).toHaveJSProperty('complete', true);
  await expect(page.locator('.opt__preview').nth(2)).toContainText('A text tile will be used');
  await shoot(page, 'content-question-picture-tiles', { full: false });
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(page.locator('.toast')).toContainText('Saved');
  const section = (await ds.listClientSections('c-dominos')).find((entry: { title: string }) => entry.title === 'Which logo?');
  const question = await ds.getQuestion(section.questionIds[0]);
  expect(question.layout).toBe('image-grid');
  const stored = await Promise.all(question.optionIds.map((id: string) => ds.getOption(id)));
  expect(stored.map((option: { label: string; imageUrl?: string | null }) => [option.label, option.imageUrl ?? null])).toEqual([['Alpha', 'https://img.test/alpha.svg'], ['Bravo', 'https://img.test/bravo.svg'], ['Charlie', null]]);

  // Switch it on; the participant page draws tiles: two pictures and one text tile.
  await (await activityTools(page, section.id)).locator('label.switch').click();
  await expect.poll(async () => (await ds.getSection(section.id)).enabled).toBe(true);
  // (Prompt 52, Phase 3, the owner's decision 3: a session has its own activities, and Go live no longer adds the client's to it. Content still
  // edits the client's template, so this session is made to list the template's rows, as a session from before version 10 does: what the editor
  // writes is then what the pager draws.)
  await ds.updateSession(session.id, { sectionIds: (await ds.listClientSections('c-dominos')).map((entry: { id: string }) => entry.id) });
  const guest = await participantHub(browser);
  await guest.page.route('https://img.test/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: logoSvg('x', '#0B648F') }));
  await guest.page.getByRole('button', { name: 'Which logo?' }).click();
  await expect(guest.page.locator('.pms-options.pms-grid')).toBeVisible();
  await expect(guest.page.locator('.pms-options .tile')).toHaveCount(3);
  await expect(guest.page.locator('.pms-options .tile img')).toHaveCount(2);
  await expect(guest.page.locator('.pms-options .tile .text')).toHaveText(['Charlie']);
  await shoot(guest.page, 'participant-picture-and-text-tiles', { full: false });

  // Back to a list: the picture fields go, the stored layout says so, and the participant draws rows of text.
  await activityRow(page, section.id).locator('.acts__select').click();
  await page.locator('.acts__detail .questions__row').filter({ hasText: 'pizza logo' }).getByRole('button', { name: /^Edit question/ }).click();
  await expectFieldValue(page.getByLabel('Layout'), 'image-grid');
  await expect(page.getByLabel('Option 1 picture address')).toHaveValue('https://img.test/alpha.svg');
  await openLayout(page);
  await chooseOption(page.getByLabel('Layout'), 'text-list');
  await expect(page.getByLabel(/picture address/)).toHaveCount(0);
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(page.locator('.toast')).toContainText('Saved');
  expect((await ds.getQuestion(question.id)).layout).toBe('text-list');
  expect((await ds.getOption(question.optionIds[0])).imageUrl, 'the picture is kept for when tiles are chosen again').toBe('https://img.test/alpha.svg');
  await guest.page.reload();
  await expect(guest.page.locator('.pms-options button')).toHaveCount(3);
  await expect(guest.page.locator('.pms-options.pms-grid')).toHaveCount(0);

  // Tiles again, and one picture is cleared: it is stored as none, and that tile is text.
  await page.locator('.acts__detail .questions__row').filter({ hasText: 'pizza logo' }).getByRole('button', { name: /^Edit question/ }).click();
  await openLayout(page);
  await chooseOption(page.getByLabel('Layout'), 'image-grid');
  await page.getByLabel('Option 1 picture address').fill('');
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(page.locator('.toast')).toContainText('Saved');
  // (Polled: the toast may be the previous save's, so the write can still be on its way when it shows.)
  await expect.poll(async () => (await ds.getOption(question.optionIds[0])).imageUrl).toBeNull();
  await guest.page.reload();
  await expect(guest.page.locator('.pms-options .tile img')).toHaveCount(1);
  await expect(guest.page.locator('.pms-options .tile .text')).toHaveText(['Alpha', 'Charlie']);
  await guest.context.close();
});

test('an older question with no stored layout opens as tiles when every answer has a picture, and saving keeps what it was', async ({ page }) => {
  const id = await addActivity('c-dominos', { title: 'Older pictures', questions: [{ prompt: 'Pick one', options: [['One', null, 'https://img.test/1.svg'], ['Two', null, 'https://img.test/2.svg']] }] });
  await openAdmin(page, local, 'Content');
  await activityRow(page, id).locator('.acts__select').click();
  await expect(page.locator('.acts__detail')).toContainText('picture tiles');
  await page.getByRole('button', { name: /^Edit question/ }).click();
  await expectFieldValue(page.getByLabel('Layout'), 'image-grid');
  await page.getByLabel('Question', { exact: true }).fill('Pick one now');
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await expect(page.locator('.toast')).toContainText('Saved');
  expect((await ds.getQuestion(`${id}-q0`)).layout).toBe('image-grid');
});

test('picking another activity while a question is being saved does not move the save to it', async ({ page }) => {
  await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-dominos');
  await page.route('**/api/questions', async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => { setTimeout(resolve, 700); });
    return route.fallback();
  });
  await page.getByRole('button', { name: 'Add question' }).click();
  await page.getByLabel('Question', { exact: true }).fill('A question that takes a moment');
  await page.getByLabel('Option 1 text').fill('One');
  await page.getByLabel('Option 2 text').fill('Two');
  await page.getByRole('button', { name: /^Save (activity|brand|question|client)$/ }).click();
  await activityRow(page, 'sec-dominos-innovation').locator('.acts__select').click();
  await expect.poll(async () => (await ds.getSection('sec-dominos-history')).questionIds.length, { timeout: 10_000 }).toBe(6);
  expect((await ds.getSection('sec-dominos-innovation')).questionIds, 'the other activity was not touched').toHaveLength(3);
  await expect(activityRow(page, 'sec-dominos-history')).toContainText('6 questions');
  await expect(activityRow(page, 'sec-dominos-innovation')).toContainText('3 questions');
  await expect(page.locator('.acts__detail')).toContainText('Guess the Innovation');
});

// ---- Preview, in the selected client's colours ---------------------------------------------------------------

test("Preview opens the real participant pager in the selected client's colours", async ({ page }) => {
  await openAdmin(page, local, 'Content');
  const frame = page.locator('.preview__frame');
  const look = async (clientName: string, id: string) => {
    await pickClient(page, clientName);
    await (await activityTools(page, id)).getByRole('button', { name: /^Preview / }).click(); // (Prompt 52: in the selected activity's head)
    await expect(page.locator('dialog button.pill').first()).toBeVisible();
    return frame.evaluate((element) => ({
      client: (element as HTMLElement).dataset.client, source: (element as HTMLElement).dataset.themeSource, mid: getComputedStyle(element).getPropertyValue('--bg-mid').trim(),
      shell: getComputedStyle(element.shadowRoot!.querySelector('.shell')!).backgroundImage,
    }));
  };
  const dominos = await look("Domino's", 'sec-dominos-history');
  expect(dominos).toMatchObject({ client: 'c-dominos', source: 'stored', mid: '#0B648F' });
  expect(dominos.shell).toContain('rgb(11, 100, 143)');
  await expect(page.getByTestId('preview-look')).toHaveText("Look: Domino's");
  await shoot(page, 'content-preview-dominos', { full: false });
  await page.keyboard.press('Escape');
  const kroger = await look('Kroger', 'sec-trivia');
  expect(kroger).toMatchObject({ client: 'c-kroger', source: 'stored', mid: '#045BCC' });
  expect(kroger.shell).toContain('rgb(4, 91, 204)');
  await shoot(page, 'content-preview-kroger', { full: false });
  await page.keyboard.press('Escape');
  expect(await ds.getSection('sec-trivia')).toMatchObject({ enabled: true }); // looking changed nothing
});

// ---- Copy from another client ------------------------------------------------------------------------------------

// (Prompt 58, Phase 5, design page 39; the owner's decisions 2 and 3. The dialog is three steps: choose, review, copy. The source is the other
// client's latest session's activities; the copy goes into what the Activities page shows, here the client template, since Domino's has no
// session; an activity the target has by name is UPDATED after the Review step, where it was skipped before. These journeys changed for that
// reason alone: the writes, their order, the failure rule and "Run it again" are held as they were.)
const copyOf = (page: Page) => page.getByRole('dialog', { name: 'Copy activities from another client' });
async function openCopy(page: Page) {
  await page.getByRole('button', { name: 'Copy from existing client' }).click();
  await expect(copyOf(page).getByRole('heading', { name: 'Copy activities from another client' })).toBeVisible();
  await expect(copyOf(page).getByRole('checkbox', { name: /^Kroger's History/ })).toBeVisible();
}
const tick = (page: Page, title: string) => copyOf(page).getByRole('checkbox', { name: new RegExp(`^${title}`) }).check();
/** Ticks these activities and no other. */
async function only(page: Page, ...titles: string[]) {
  const all = copyOf(page).getByRole('checkbox', { name: 'Select all' });
  await all.check();
  await all.uncheck();
  for (const title of titles) await tick(page, title);
}

test('copying from Kroger to Domino\'s: the counts are shown first, then a review; the copy has new ids, the same questions, is not live and goes last; copying again updates what is there', async ({ page }) => {
  const requests = await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-dominos');
  await openCopy(page);
  const dialog = copyOf(page);
  await expectFieldWords(dialog.getByLabel('Copy from client'), 'Kroger');
  await expect(dialog.getByTestId('copy-where')).toContainText('Copying into the client template.');
  await expect(dialog.getByTestId('copy-origin')).toHaveText("These are the activities of Kroger's latest session, 18 Sep 2026.");
  await expect(dialog.getByTestId('copy-count')).toHaveText('5 of 5 selected');
  await expect(dialog.locator('.copy__row').nth(1)).toContainText('5 questions · 20 options');
  await dialog.getByRole('checkbox', { name: 'Select all' }).uncheck();
  await expect(dialog.getByTestId('copy-count')).toHaveText('0 of 5 selected');
  await expect(dialog.getByRole('button', { name: 'Review & copy' })).toBeDisabled();
  await dialog.getByLabel('Search activities').fill('guess');
  await expect(dialog.locator('.copy__row')).toHaveCount(2); // Select all, and the one match
  await dialog.getByLabel('Search activities').fill('');
  await tick(page, "Kroger's History");
  await tick(page, 'Guess the Brand');
  await expect(dialog.getByTestId('copy-summary')).toContainText('2 activities');
  await expect(dialog.getByTestId('copy-summary')).toContainText('6 questions');
  await expect(dialog.getByTestId('copy-summary')).toContainText('24 options');
  await expect(dialog.getByTestId('copy-update-note')).toHaveCount(0);
  await shoot(page, 'content-copy-dialog', { full: false });
  await dialog.getByRole('button', { name: 'Review & copy' }).click();
  await expect(dialog.getByRole('heading', { name: 'Review what will change in the client template' })).toBeFocused();
  await expect(dialog.getByTestId('copy-adds')).toContainText('Added (2)');
  await expect(dialog.getByTestId('copy-adds')).toContainText('switched off');
  await expect(dialog.getByTestId('copy-updates')).toHaveCount(0);
  const before = requests.length;
  await dialog.getByRole('button', { name: 'Copy 2 activities' }).click();
  await expect(dialog.getByTestId('copy-result')).toContainText('Added 2 activities to the client template.');
  const writes = requests.slice(before).filter((entry) => entry.startsWith('POST '));
  expect(writes.filter((entry) => entry.startsWith('POST options')).length).toBe(24);
  expect(writes.filter((entry) => entry.startsWith('POST questions')).length).toBe(6);
  expect(writes.filter((entry) => entry.startsWith('POST sections')).length).toBe(2);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(activityTitles(page)).toHaveText(["Domino's History", 'Guess the Innovation', "Kroger's History", 'Guess the Brand']);

  const copies = (await ds.listClientSections('c-dominos')).filter((section: { id: string }) => section.id.includes('~'));
  expect(copies.map((section: { id: string; enabled: boolean; order: number; clientId: string }) => [section.id, section.enabled, section.order, section.clientId])).toEqual([
    ['sec-trivia~c-dominos', false, 3, 'c-dominos'], ['sec-guess-the-brand~c-dominos', false, 4, 'c-dominos'],
  ]);
  const source = await ds.getSection('sec-trivia');
  const copy = copies[0];
  expect(copy.questionIds).toEqual(source.questionIds.map((id: string) => `${id}~c-dominos`));
  const [sourceQuestions, copiedQuestions] = await Promise.all([Promise.all(source.questionIds.map((id: string) => ds.getQuestion(id))), Promise.all(copy.questionIds.map((id: string) => ds.getQuestion(id)))]);
  expect(copiedQuestions.map((question: { prompt: string; type: string; order: number }) => [question.prompt, question.type, question.order])).toEqual(sourceQuestions.map((question: { prompt: string; type: string; order: number }) => [question.prompt, question.type, question.order]));
  const sourceOptions = await Promise.all(sourceQuestions[0].optionIds.map((id: string) => ds.getOption(id)));
  const copiedOptions = await Promise.all(copiedQuestions[0].optionIds.map((id: string) => ds.getOption(id)));
  expect(copiedOptions.map((option: { label: string; correct: boolean | null }) => [option.label, option.correct])).toEqual(sourceOptions.map((option: { label: string; correct: boolean | null }) => [option.label, option.correct]));
  expect(copiedOptions.every((option: { questionId: string }) => option.questionId === copiedQuestions[0].id)).toBe(true);
  expect((await ds.getSection('sec-trivia')).enabled, 'the source is untouched').toBe(true);

  // Again (decision 3): both are there already, which the dialog says; they are updated, not made twice, and a third is added beside them.
  await ds.updateSection('sec-trivia~c-dominos', { enabled: true });
  await ds.updateQuestion(copy.questionIds[0], { prompt: 'Changed at Domino\'s?' });
  await openCopy(page);
  await expect(dialog.locator('.copy__row').nth(1).getByTestId('copy-already')).toHaveText("Already in Domino's");
  await only(page, "Kroger's History", 'Guess the Brand');
  await expect(dialog.getByTestId('copy-update-note')).toContainText('All 2 selected activities already exist in the client template. Copying will update them with the latest content from Kroger.');
  await tick(page, 'Confidence Continuum');
  await expect(dialog.getByTestId('copy-update-note')).toContainText('2 of the 3 selected activities already exist in the client template.');
  await dialog.getByRole('button', { name: 'Review & copy' }).click();
  await expect(dialog.getByTestId('copy-adds')).toContainText('Confidence Continuum');
  await expect(dialog.getByTestId('copy-updates')).toContainText("Kroger's History 5 questions · 20 options replace 5 questions · 20 options");
  await expect(dialog.getByTestId('copy-updates')).toContainText('keeps its place, its name and its live switch');
  await shoot(page, 'content-copy-review', { full: false });
  await dialog.getByRole('button', { name: 'Back' }).click();
  await expect(dialog.getByTestId('copy-count')).toHaveText('3 of 5 selected');
  await dialog.getByRole('button', { name: 'Review & copy' }).click();
  await dialog.getByRole('button', { name: 'Copy 3 activities' }).click();
  await expect(dialog.getByTestId('copy-result')).toContainText('Added 1 and updated 2 activities in the client template.');
  await dialog.getByRole('button', { name: 'Close' }).click();
  const after = await ds.listClientSections('c-dominos');
  expect(after.length, 'nothing is made twice').toBe(5);
  const updated = after.find((section: { id: string }) => section.id === 'sec-trivia~c-dominos');
  expect([updated.enabled, updated.order, updated.questionIds], 'it keeps its live switch, its place and its ids').toEqual([true, 3, copy.questionIds]);
  expect((await ds.getQuestion(copy.questionIds[0])).prompt, 'its content is the source\'s again').toBe(sourceQuestions[0].prompt);
});

test('a copy that fails part way leaves no half-built activity, the others are copied, and running it again completes only what is missing', async ({ page }) => {
  const requests = await openAdmin(page, local, 'Content');
  let optionWrites = 0;
  let failing = true;
  await page.route('**/api/options', async (route) => {
    // The 8th option written, inside the first activity (20 options), is refused.
    if (route.request().method() === 'POST' && failing && (optionWrites += 1) === 8) return route.fulfill({ status: 503, json: { error: 'Injected failure' } });
    return route.fallback();
  });
  await openCopy(page);
  const dialog = copyOf(page);
  await only(page, "Kroger's History", 'Guess the Brand');
  await dialog.getByRole('button', { name: 'Review & copy' }).click();
  await dialog.getByRole('button', { name: 'Copy 2 activities' }).click();
  const result = dialog.getByTestId('copy-result');
  await expect(result).toContainText('Added 1 activity to the client template.');
  await expect(result).toContainText('Not copied: "Kroger\'s History" (Injected failure). Nothing of it was kept.');
  await expect(result).toContainText('Run it again to copy what is missing');
  await expect(result).toHaveClass(/copy-result--warning/);
  await shoot(page, 'content-copy-partial-failure', { full: false });

  // Nothing of the failed activity is in the data: no activity, no question, no option.
  const left = await Promise.all([ds.getSection('sec-trivia~c-dominos'), ...['q-trivia-1', 'q-trivia-2', 'q-trivia-3', 'q-trivia-4', 'q-trivia-5'].map((id) => ds.getQuestion(`${id}~c-dominos`))]);
  expect(left.every((record) => record === null)).toBe(true);
  expect((await ds.listOptions()).filter((option: { id: string }) => option.id.startsWith('o-trivia-') && option.id.endsWith('~c-dominos'))).toEqual([]);
  expect((await ds.getSection('sec-guess-the-brand~c-dominos')).questionIds).toHaveLength(1);

  // Run it again: only the activity that was not whole is written.
  failing = false;
  const before = requests.length;
  await dialog.getByRole('button', { name: 'Run it again' }).click();
  await expect(result).toContainText('Added 1 activity to the client template.');
  await expect(result).not.toContainText('Not copied');
  const writes = requests.slice(before).filter((entry) => entry.startsWith('POST '));
  expect(writes.filter((entry) => entry.startsWith('POST options')).length).toBe(20);
  expect(writes.filter((entry) => entry.startsWith('POST questions')).length).toBe(5);
  expect(writes.filter((entry) => entry.startsWith('POST sections')).length).toBe(1);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(activityTitles(page)).toHaveText(["Domino's History", 'Guess the Innovation', 'Guess the Brand', "Kroger's History"]);
  expect((await ds.getSection('sec-trivia~c-dominos')).questionIds).toHaveLength(5);
});

test('the copy goes into the session the page shows, and that session lists it; a session that has started is refused in words', async ({ page }) => {
  // Kroger's session has started in the seed (it lists the client's five). Domino's gets a session of its own, planned with its two activities.
  const planned = await ds.planSession({ clientId: 'c-dominos', date: today, startTime: '10:00', participationMode: 'staff' });
  const day = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-dominos');
  await chooseOption(page.getByLabel('Session', { exact: true }), { value: planned.id });
  await expect(page.getByTestId('save-template')).toBeVisible(); // a session is chosen: both buttons are in the foot
  await openCopy(page);
  const dialog = copyOf(page);
  await expect(dialog.getByTestId('copy-where')).toHaveText(`Copying into the ${day} session.`);
  await only(page, 'Straight Talk');
  await dialog.getByRole('button', { name: 'Review & copy' }).click();
  await dialog.getByRole('button', { name: 'Copy 1 activity' }).click();
  await expect(dialog.getByTestId('copy-result')).toContainText(`Added 1 activity to the ${day} session.`);
  await dialog.getByRole('button', { name: 'Close' }).click();
  const session = await ds.getSession(planned.id);
  expect(session.sectionIds.at(-1)).toBe(`sec-straight-talk~${planned.id}`);
  expect(await ds.getSection(`sec-straight-talk~${planned.id}`)).toMatchObject({ sessionId: planned.id, clientId: 'c-dominos', enabled: false });
  expect((await ds.listClientSections('c-dominos')).length, 'the client template is not touched').toBe(2);
  const audit = ((await ds.readLists([{ list: 'auditlog' }]))[0] as { action: string; clientId: string; sessionId: string; detail: string }[]).filter((line: { action: string }) => line.action === 'content');
  expect(audit.map((line: { clientId: string; sessionId: string; detail: string }) => [line.clientId, line.sessionId, line.detail])).toEqual([['c-dominos', planned.id, 'Copied activities from Kroger: 1 added, 0 updated, 0 failed, 0 not tried.']]);

  // Kroger's session has started: it cannot receive a copy, and the dialog says why (a live one is refused the same way: scripts/test-copy-into.js).
  await pickClient(page, 'Kroger');
  await chooseOption(page.getByLabel('Session', { exact: true }), { value: 's-kroger-kickoff' });
  await page.getByRole('button', { name: 'Copy from existing client' }).click();
  await expect(dialog.getByTestId('copy-refusal')).toHaveText('This session has started. A session that has started keeps its activities as they are.');
  await expect(dialog.getByRole('button', { name: 'Review & copy' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
});

test('an archived client is not the first choice, and cannot have activities added or copied into it', async ({ page }) => {
  await ds.updateClient('c-dominos', { status: 'archived' });
  await openAdmin(page, local, 'Content');
  await expectClient(page, 'c-kroger'); // the archived one is not the first choice
  await pickClient(page, "Domino's");
  await expect(page.getByTestId('ws-state')).toHaveText('Archived');
  await expect(page.getByRole('button', { name: 'Add activity' }).first()).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Copy from existing client' })).toBeDisabled();
});

// ---- Everything the old Activities tab did is reachable --------------------------------------------------------------

test('every capability of the old Activities tab is in Content: the list, the live switch, Preview, and the old address', async ({ page }) => {
  // One of Kroger's that is switched off, to switch on and off again.
  await ds.createSection({ id: 'loose', title: 'Loose activity', order: 9, enabled: false, industryTags: [], questionIds: ['q-trivia-1'], clientId: 'c-kroger' });
  await openAdmin(page, local);
  await expect(page.getByRole('navigation', { name: 'Admin sections' }).getByRole('tab')).toHaveText(['Today', 'Clients', 'Results']);
  // The old address for the Activities tab lands on Content.
  await page.evaluate(() => { window.location.hash = '#sections'; });
  await page.reload();
  await page.getByRole('textbox', { name: 'PIN' }).fill('1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.locator('#ws-tab-activities')).toHaveAttribute('aria-selected', 'true');

  // Every activity, whichever client it belongs to, has a switch, a Preview and a question count.
  for (const [client, id, title, count] of [["Domino's", 'sec-dominos-history', "Domino's History", '5 questions'], ['Kroger', 'sec-trivia', "Kroger's History", '5 questions']] as const) {
    await pickClient(page, client);
    await expect(activityRow(page, id)).toContainText(count);
    // (Prompt 52, design page 22: the switch and Preview are in the selected activity's head.)
    const detail = await activityTools(page, id);
    await expect(detail.getByRole('checkbox', { name: `Set ${title} live` })).toBeChecked();
    await expect(detail.getByRole('button', { name: `Preview ${title}` })).toBeVisible();
  }
  const loose = await activityTools(page, 'loose');
  await expect(loose.getByRole('checkbox', { name: 'Set Loose activity live' })).not.toBeChecked();
  await loose.locator('label.switch').click();
  await expect(page.locator('.toast')).toContainText('Loose activity is live');
  await expect.poll(async () => (await ds.getSection('loose')).enabled).toBe(true);
  await loose.locator('label.switch').click();
  await expect.poll(async () => (await ds.getSection('loose')).enabled).toBe(false);
  // Preview, with its own live switch, opens the real pager and closes with Escape.
  await loose.getByRole('button', { name: 'Preview Loose activity' }).click();
  await expect(page.locator('dialog button.pill').first()).toBeVisible();
  await page.getByRole('button', { name: 'Go live' }).click();
  await expect.poll(async () => (await ds.getSection('loose')).enabled).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(loose.getByRole('checkbox', { name: 'Set Loose activity live' })).toBeChecked();
});

test("the live switches follow what another admin does, with one read of the activities every 15 seconds", async ({ page }) => {
  await page.clock.install();
  const requests = await openAdmin(page, local, 'Content');
  await pickClient(page, 'Kroger');
  const box = (await activityTools(page, 'sec-straight-talk')).getByRole('checkbox', { name: 'Set Straight Talk live' });
  await expect(box).not.toBeChecked();
  await ds.updateSection('sec-straight-talk', { enabled: true });
  const before = requests.length;
  await page.clock.runFor(15_000);
  await expect(box).toBeChecked();
  expect(requests.slice(before).filter((entry) => entry.startsWith('GET sections'))).toHaveLength(1);
});

// ---- Layout, keyboard, screenshots ---------------------------------------------------------------------------------

test('Content fits 390, 820 and 1440 wide, with its dialogs: no sideways scroll, 32px targets (D7), and screenshots', async ({ page }) => {
  test.setTimeout(120_000);
  for (const id of ['loose-1', 'loose-2']) await ds.createSection({ id, title: `Spare activity with a longer name ${id}`, order: 8, enabled: false, industryTags: [], questionIds: ['q-trivia-1'], clientId: 'c-dominos' });
  const logos = await addActivity('c-dominos', { title: 'Logos', enabled: false, questions: [{ prompt: 'Which logo?', layout: 'image-grid', options: [['Alpha', null, 'https://img.test/a.svg'], ['Bravo', null]] }] });
  await page.route('https://img.test/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: logoSvg('Logo', '#0B648F') }));
  await ds.activateClient('c-dominos', today);
  for (const size of viewports) {
    const tag = `${size.width}x${size.height}`;
    await page.setViewportSize(size);
    await openAdmin(page, local, 'Content');
    await expect(activityTitles(page).first()).toBeVisible();
    await expectFits(page, `Content at ${tag}`);
    await shoot(page, `content-${tag}`);

    // The question editor, on picture tiles (Prompt 52: in its drawer).
    await activityTools(page, logos);
    await page.getByRole('button', { name: /^Edit question/ }).first().click();
    await expect(page.getByLabel('Option 1 picture address')).toBeVisible();
    await expectFits(page, `Content, question editor at ${tag}`);
    await shoot(page, `content-editor-${tag}`);
    await page.getByTestId('question-drawer').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);

    for (const [name, box, open] of [
      ['add-activity', dialogOf(page), async () => page.getByRole('button', { name: 'Add activity' }).first().click()],
      ['copy', copyOf(page), async () => { await page.getByRole('button', { name: 'Copy from existing client' }).click(); await expect(copyOf(page).getByRole('checkbox', { name: /^Kroger's History/ })).toBeChecked(); }],
    ] as const) {
      await open();
      await expect(box).toBeVisible();
      await expectFits(page, `Content, ${name} dialog at ${tag}`);
      expect(await box.evaluate((element) => { const edge = element.getBoundingClientRect(); return edge.left >= 0 && edge.right <= window.innerWidth + 0.5 && edge.top >= 0 && edge.bottom <= window.innerHeight + 0.5; }), `${name} dialog inside the screen at ${tag}`).toBe(true);
      await shoot(page, `content-${name}-dialog-${tag}`, { full: false });
      await box.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
  }
});

test('keyboard: the controls come in reading order and show the green ring, dialogs take focus and give it back, Escape closes them', async ({ page }) => {
  await ds.activateClient('c-dominos', today);
  await openAdmin(page, local, 'Content');
  await expect(activityTitles(page).first()).toBeVisible();
  const order: string[] = [];
  const rings: string[] = [];
  // (A keyboard focus: in Firefox a script's focus() alone is not one, so go away and come back with the keys.)
  await page.locator('#ws-tab-activities').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  // (Prompt 45: the walk starts at the workspace's Activities tab card, where the client picker and the strip were.)
  // (Prompt 63: one stop more, Copy from existing client in the head, so the walk is one step longer and still ends at the Live switch.)
  for (let step = 0; step < 16; step += 1) {
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const style = getComputedStyle(element);
      return { name: (element.getAttribute('aria-label') || ((element.tagName === 'SELECT' || element.getAttribute('role') === 'combobox') ? element.id : element.textContent?.trim()) || element.id || element.tagName).replace(/\s+/g, ' ').slice(0, 40), outline: `${style.outlineStyle} ${style.outlineWidth}`, halo: style.boxShadow !== 'none' };
    });
    order.push(focused.name);
    if (focused.outline !== 'solid 2px' || !focused.halo) rings.push(`${focused.name} ${focused.outline}`);
    await page.keyboard.press('Tab');
  }
  expect(rings, 'every stop draws the 3px green ring with its halo').toEqual([]);
  expect(order).toEqual([
    // (Phase 9b, SAM-2: Domino's is a sample client, so "Mark as confirmed" is the next stop after the two buttons, before the activities.)
    // (Prompt 20: a client without a confidence check offers to add one, above its activities: one stop more, so the list ends a stop earlier.)
    // (Prompt 45: the walk starts at the Activities tab card, so the client picker's stop is gone; one more at the end, the second row's Move up.)
    // (Prompt 52, design pages 21 and 22: the breadcrumb, the Session picker and Add activity in the head; the check's card; the Activity order card,
    // Reorder and each row (one stop, it selects); then the selected activity's head: Preview, Edit activity, Delete activity, "···", the Live switch.)
    expect.stringContaining('Activities'), 'Clients', "Domino's", 'acts-session', 'Copy from existing client', 'Add activity', 'Mark as confirmed', 'Add confidence check', 'Reorder',
    expect.stringContaining("Domino's History"), expect.stringContaining('Guess the Innovation'), "Preview Domino's History", 'Edit activity', 'Delete activity',
    "More actions for Domino's History", "Set Domino's History live",
  ]);

  // Dialogs: focus goes in, Escape comes out, and the button that opened it has the focus again.
  const add = page.getByRole('button', { name: 'Add activity' }).first();
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(nameOf(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(add).toBeFocused();
  await page.getByRole('button', { name: 'Copy from existing client' }).focus();
  await page.keyboard.press('Enter');
  await expect(copyOf(page).getByLabel('Copy from client')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Copy from existing client' })).toBeFocused();
  // Edit activity by the keyboard (Prompt 52: a button in the selected activity's head): Enter opens the drawer on the name, Escape gives the
  // focus back to the button. The more menu opens on its first item, Duplicate, and Escape gives the focus back to its button.
  const edit = page.locator('.acts__detail').getByRole('button', { name: 'Edit activity', exact: true });
  await edit.focus();
  await page.keyboard.press('Enter');
  await expect(nameOf(page)).toBeFocused();
  await expect(nameOf(page)).toHaveValue("Domino's History");
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  const more = page.getByRole('button', { name: "More actions for Domino's History" });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
});
