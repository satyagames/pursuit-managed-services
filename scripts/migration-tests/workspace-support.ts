import { expect, type Page } from '@playwright/test';

// Prompt 52 (the v2 design): what the specs share about Clients and a client's workspace. Clients is one card of rows (design page 14), a
// client opens by its row's Open workspace, and the workspace is a sidebar of four tabs (Sessions & team, Activities, Brand customization,
// Guests & QR: `#ws-tab-team`, `-activities`, `-brand`, `-guests`). Brand has two parts, Assets and Appearance; the Animations switch is in
// Appearance's fold (design pages 33 to 36).

/** A client's row on Clients. */
export const clientRow = (page: Page, name: string) => page.locator('tr.client-row').filter({ has: page.getByRole('button', { name: `Open workspace: ${name}`, exact: true }) });

/** Opens a client's workspace from Clients, by its row's Open workspace; it opens on Sessions & team. */
export async function openWorkspace(page: Page, name: string) {
  await page.getByRole('button', { name: `Open workspace: ${name}`, exact: true }).click();
  await expect(page.locator('#workspace-heading')).toHaveText(name);
}

/** Chooses one of the workspace's sidebar tabs: 'team', 'activities', 'brand' or 'guests'. */
export async function workspaceTab(page: Page, id: 'team' | 'activities' | 'brand' | 'guests') {
  await page.locator(`#ws-tab-${id}`).click();
  await expect(page.locator(`#ws-tab-${id}`)).toHaveAttribute('aria-selected', 'true');
}

/** Opens a client's Brand customization from Clients. */
export async function openBrand(page: Page, name: string) {
  await openWorkspace(page, name);
  await workspaceTab(page, 'brand');
  await expect(page.locator('#brand-title')).toHaveText('Brand customization');
}

/** Shows one of Brand's two parts. */
export async function brandPart(page: Page, part: 'Assets' | 'Appearance') {
  const button = page.locator('.brand__parts').getByRole('button', { name: part, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

/** Shows Appearance and opens its Animations fold, where the switch is. */
export async function openAnimations(page: Page) {
  await brandPart(page, 'Appearance');
  const fold = page.getByTestId('brand-motion-fold');
  if (!(await fold.evaluate((element) => (element as HTMLDetailsElement).open))) await fold.locator('summary').click();
}
