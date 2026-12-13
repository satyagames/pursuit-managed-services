import { expect, test, type Page } from '@playwright/test';
import { sha256Hex } from '../../migration/src/lib/admin/sha256.js';
import { newFake, onSite, pageUrl, seedAndGoLive, serveSharePoint, type Fake } from './sharepoint.js';

// Phase 16, Part 3: Results' Restart... opened its form under the row of the iPad it restarts, one at a time, with focus on the first choice,
// Escape to close and focus back on the row's button. Prompt 56, Phase 5 (design page 50): the form is a dialog of the page, so "under the
// row" and "one at a time" are gone with the inline form (a dialog is alone by nature); what is still pinned here is what guarded behaviour:
// focus on the first choice, Escape and Cancel give the focus back to the row's button, and a restart writes what it wrote, once.

const PIN = '2468';

async function site() {
  const fake = newFake();
  fake.add('adminusers', { AppId: 'admin', Title: 'Facilitator', Name: 'Facilitator', PinHash: sha256Hex(PIN) });
  const session = await seedAndGoLive(fake, 'c-kroger', '2026-10-11');
  const tracks = await onSite(fake, async (ds) => {
    const made = [];
    for (let index = 0; index < 3; index += 1) made.push(await ds.beginVisit(crypto.randomUUID(), session.id, 'c-kroger'));
    const section = (await ds.getSection(session.sectionIds[0])) as { questionIds: string[] };
    await ds.saveParticipantResponses({ trackId: made[1].id, sessionId: session.id, clientId: 'c-kroger', responses: [{ questionId: section.questionIds[0], answer: 'x', firstAnswer: 'x', attempts: 1, correct: null, answeredAt: '2026-10-11T10:00:00.000Z' }] });
    return made as { id: string }[];
  });
  const rows = fake.lists.get('tracks')!;
  tracks.forEach((track, index) => Object.assign(rows.find((row) => row.AppId === track.id)!, { ParticipantName: `Person ${index + 1}`, CreatedAt: `2026-10-11T09:0${index}:00.000Z` }));
  return { fake, session, tracks };
}

async function openResults(page: Page, fake: Fake, sessionId: string) {
  await serveSharePoint(page, fake);
  await page.goto(`${pageUrl('admin.html')}#results`);
  await page.getByRole('textbox', { name: 'PIN' }).fill(PIN);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.locator(`article[data-session="${sessionId}"] .row`)).toHaveCount(3);
  await page.locator(`article[data-session="${sessionId}"]`).getByRole('button', { name: /^People/ }).click(); // (Prompt 33: the participants are folded under the charts.)
}
const rowNamed = (page: Page, name: string) => page.locator('article[data-session] li.row').filter({ has: page.locator('.row__title', { hasText: name }) });

test('Restart... opens its dialog, takes focus, and Escape or Cancel gives it back to the row (Phase 16; a dialog since Prompt 56)', async ({ page }) => {
  const { fake, session } = await site();
  await openResults(page, fake, session.id);
  const row = rowNamed(page, 'Person 2');
  await row.getByRole('button', { name: 'Restart...' }).click();
  const form = page.getByRole('dialog', { name: 'Restart Person 2' });
  await expect(form).toBeVisible();
  await expect(form.getByRole('radio', { name: /Very beginning/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Restart...' })).toBeFocused();
  await rowNamed(page, 'Person 1').getByRole('button', { name: 'Restart...' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'Restart Person 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(rowNamed(page, 'Person 1').getByRole('button', { name: 'Restart...' })).toBeFocused();
});

test('a restart from the dialog does what it did, with the same requests, and focus comes back to the row (Phase 16)', async ({ page }) => {
  const { fake, session, tracks } = await site();
  await openResults(page, fake, session.id);
  const row = rowNamed(page, 'Person 2');
  await row.getByRole('button', { name: 'Restart...' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: /Very beginning/ }).check();
  fake.reset();
  await page.getByRole('button', { name: 'Restart guest', exact: true }).click();
  await expect(page.getByText('Person 2 restarted · 1 answers removed')).toBeVisible();
  const writes = fake.writes().map((entry) => `${entry.method} ${entry.list}`);
  // restartParticipantTrack: the answers item rewritten, then the visit stamped. Nothing else is written.
  expect(writes).toEqual(['MERGE responses', 'MERGE tracks']);
  expect(fake.item('tracks', tracks[1].id)!.RestartedAt).toBeTruthy();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(rowNamed(page, 'Person 2').getByRole('button', { name: 'Restart...' })).toBeFocused();
});
