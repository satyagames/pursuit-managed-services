// Prompt 74, Phase 5: the participant page's "you do not have access" screen. Run: node --test scripts/test-participant-no-access.js (part of `npm test`).
//
// When the page's first reads are refused (403: the account is not in PMS participants; 401: the sign-in ran out), the page used to say "We can't
// reach the server / Check your connection", which is not true. It now says the account has no access, who to ask (the Support setting, else the
// person who sent the link) and that signing in again may fix it. The rule and the words are lib/participant/no-access.js; App.svelte shows them
// with the heading focused.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { isRefused, noAccessWords } from '../migration/src/lib/participant/no-access.js';

/** The product's name as the page passes it (lib/common/app-name.ts is TypeScript: the words take the name). */
const APP_NAME = 'The App';
const app = readFileSync(new URL('../migration/src/App.svelte', import.meta.url), 'utf8');

describe('the participant page says "no access" for a refusal, not "check your connection"', () => {
  it('a 403 and a 401 are refusals; a busy server, no connection and unreadable answers are not', () => {
    assert.equal(isRefused(Object.assign(new Error('SharePoint (403): Access denied.'), { status: 403 })), true);
    assert.equal(isRefused(Object.assign(new Error('x'), { status: 401 })), true);
    assert.equal(isRefused(Object.assign(new Error('x'), { code: 'session-lost' })), true);
    assert.equal(isRefused(Object.assign(new Error('x'), { status: 503 })), false);
    assert.equal(isRefused(new TypeError('Failed to fetch')), false);
    assert.equal(isRefused(Object.assign(new Error('x'), { status: 403, code: 'responses-unreadable' })), false);
    assert.equal(isRefused(null), false);
  });
  it('the words name the product, who to ask (the Support setting) and that signing in again may fix it', () => {
    const words = noAccessWords({ name: 'Casey Example', contact: 'casey@example.com' }, APP_NAME);
    assert.equal(words.title, 'You do not have access');
    assert.equal(words.lines[0], `${APP_NAME} did not open for the account you are signed in with.`);
    assert.equal(words.lines[1], 'Ask Casey Example (casey@example.com) for access. Signing in again may fix it.');
    assert.equal(noAccessWords({ name: 'Casey Example' }, APP_NAME).lines[1], 'Ask Casey Example for access. Signing in again may fix it.');
  });
  it('with no Support setting it is the person who sent the link', () => {
    for (const none of [undefined, null, {}, { contact: 'x@example.com' }]) assert.equal(noAccessWords(none, APP_NAME).lines[1], 'Ask the person who sent you this link for access. Signing in again may fix it.');
  });
  it('App.svelte shows them for a refused start, with the heading focused, and keeps the old words for every other failure', () => {
    assert.match(app, /isRefused\(cause\)/);
    assert.match(app, /noAccessWords\(deployment\(\)\?\.settings\?\.support, APP_NAME\)/);
    assert.match(app, /<h1 tabindex="-1" \{@attach focusHeading\}>\{noAccess\.title\}<\/h1>/);
    assert.match(app, /We can’t reach the server/);
  });
});
