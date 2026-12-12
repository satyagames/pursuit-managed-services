import { expect, type Page } from '@playwright/test';

// Prompt 56, Phase 6: Setup asks on the page's own dialog (admin/ui/ConfirmDialog.svelte through lib/setup/ask.svelte.ts), where it used the
// browser's. A spec that answered the browser's question answers this one: press the button that asks, then call this.

/** Waits for Setup's question, answers it (yes: its confirm button; no: Cancel) and gives back its title and its words, as one line. */
export async function answerSetup(page: Page, yes: boolean): Promise<string> {
  const dialog = page.locator('dialog.confirm[open]');
  await expect(dialog).toBeVisible();
  const words = `${await dialog.locator('h2').innerText()} ${await dialog.locator('.confirm__lead').innerText()}`.replace(/\s+/g, ' ');
  await dialog.locator('.confirm__actions button').nth(yes ? 1 : 0).click();
  await expect(dialog).toHaveCount(0);
  return words;
}
