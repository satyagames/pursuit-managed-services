import type { Page } from '@playwright/test';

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

/** Chooses a client on Today; its own session (live, else the soonest upcoming) is selected with it. */
export const pickTodayClient = (page: Page, name: string) => chooseToday(page, 'client', name);

/** The pill above the fields: "Upcoming", "Live | N participants", "In progress" or "Ended" (none without a selection). */
export const todayPill = (page: Page) => page.getByTestId('session-pill');

/** A session planned for a client on a day (today by default), as Clients → Sessions adds one, with the id Go live used to make. */
export const plannedSession = (clientId: string, slug: string, date: string) => (
  { id: `${slug}-${date}`, clientId, date, startTime: '', title: '', sequence: 1, period: '', plannedDate: new Date().toISOString() }
);
