// The participant page's "you do not have access" screen (Prompt 74): the rule and the words. Plain JS with JSDoc and no DOM, so `node --test`
// imports it. App.svelte shows them when the page's first reads are refused.
import { isSignedOut } from './sign-in.js';

/**
 * Whether what the start threw is a refusal: SharePoint answered that this account may not (403), or that the sign-in ran out (401).
 * A busy server, no connection and answers that cannot be opened are not that.
 * @param {unknown} error
 */
export const isRefused = (error) => {
  const failure = /** @type {{ status?: number, code?: string } | null | undefined} */ (error);
  return !!failure && failure.code !== 'responses-unreadable' && (failure.status === 403 || isSignedOut(failure));
};

/**
 * @param {unknown} found The site's Support setting (pms-config.txt): `{ name?, contact? }`, or nothing.
 * @param {string} appName
 */
export function noAccessWords(found, appName) {
  const support = /** @type {{ name?: string, contact?: string } | null | undefined} */ (found);
  const who = support?.name ? `${support.name}${support.contact ? ` (${support.contact})` : ''}` : 'the person who sent you this link';
  return { title: 'You do not have access', lines: [`${appName} did not open for the account you are signed in with.`, `Ask ${who} for access. Signing in again may fix it.`] };
}
