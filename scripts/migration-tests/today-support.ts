import { expect, type Page } from '@playwright/test';

// What the specs share about Today's two fields (Prompt 47, design pages 1 and 2): Client and Session are listboxes (a combobox button that opens
// a list of options, each with its chip), not native selects, and the pill above them says the selected session's status. Today chooses among
// sessions that exist and never makes one, so a spec that goes live on a client plans the client's session first (plannedSession, given to the
// spec's own data layer's planSession), with the id <slug>-<date> that Go live used to make.

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Opens Today's Client or Session field and chooses the option whose words start with `name`. */
export async function chooseToday(page: Page, field: 'client' | 'session', name: string) {
  await page.locator(`#today-${field}`).click();
  await page.getByRole('option', { name: new RegExp(`^${escapeRe(name)}`) }).click();
}

/** Chooses a client on Today: its first row of the day's schedule (live first, then upcoming), as a facilitator does in the v2 design
 * (Prompt 52, Phase 2; the All clients filter shows only when two clients have sessions that day). */
export async function pickTodayClient(page: Page, name: string) {
  const row = page.locator('.slots button.slot').filter({ has: page.locator('.slot__what .small', { hasText: new RegExp(`^${escapeRe(name)}$`) }) }).first();
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
}

/** Chooses a session's row on Today by its id. */
export async function pickTodaySession(page: Page, id: string) {
  const row = page.locator(`.slots button.slot[data-session="${id}"]`);
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
}

/** The pill on the selected session's card once it is not today's to prepare: "Live", "Ended", "Scheduled" (Prompt 52, Phase 2). */
export const todayPill = (page: Page) => page.getByTestId('session-pill');

/** Prompt 52 (Phase 2): the selected session's card, whose data-phase is 'prepare' (today's, readiness and Go live), 'live', 'future', 'ended'
 * or 'missed'; the live card's summary says "Started at … · N participants". */
export const todayCard = (page: Page) => page.locator('section.selected');

/** Prompt 52: what Prompt 47's pill said, on the v2 card: Upcoming (today's to prepare, or a later day's), Live with its count, or Ended. */
export async function expectToday(page: Page, status: 'Upcoming' | 'Live' | 'Ended', participants?: number) {
  const phase = { Upcoming: /^(prepare|future)$/, Live: /^live$/, Ended: /^ended$/ }[status];
  await expect(todayCard(page)).toHaveAttribute('data-phase', phase);
  if (participants !== undefined) await expect(page.getByTestId('readiness-summary')).toContainText(`· ${participants} participant${participants === 1 ? '' : 's'}.`);
}

/** A session planned for a client on a day (today by default), as Clients → Sessions adds one, with the id Go live used to make. */
export const plannedSession = (clientId: string, slug: string, date: string) => (
  { id: `${slug}-${date}`, clientId, date, startTime: '', title: '', sequence: 1, period: '', plannedDate: new Date().toISOString() }
);
