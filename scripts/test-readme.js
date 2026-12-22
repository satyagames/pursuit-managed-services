// Prompt 74, Phase 6: README.md is true. Run: node --test scripts/test-readme.js (part of `npm test`).
//
// What a test can hold of a document written for people: every `npm run` it names is a script of package.json, the cards of Setup it names are
// the cards Setup has, in its order, the roles and the site groups are the code's, it names the platform the site is on, and it stays short.
// (scripts/check-docs.js holds its paths, links and list titles.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { AREAS } from '../migration/src/lib/setup/overview.js';
import { ROLES } from '../migration/src/lib/access/access-matrix.js';
import { groupNames } from '../migration/src/lib/setup/list-permissions.js';
import { VERSION } from '../migration/src/lib/schema/pms-schema.js';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;

describe('README.md', () => {
  it('names no npm script that package.json lacks', () => {
    const named = [...readme.matchAll(/npm run ([a-z][\w:-]*)/g)].map((match) => match[1]);
    assert.ok(named.length >= 10, 'it has a commands part');
    assert.deepEqual(named.filter((name) => !Object.hasOwn(scripts, name)), []);
  });
  it('names Setup\'s set-up cards, every one, in Setup\'s order', () => {
    const cards = AREAS.filter((area) => area.group === 'setup').map((area) => area.title);
    assert.ok(cards.includes('Who can open the participant page'));
    const places = cards.map((title) => readme.indexOf(`**${title}**`));
    assert.deepEqual(places.map((at, index) => (at < 0 ? cards[index] : null)).filter(Boolean), [], 'a card is not named');
    assert.deepEqual([...places].sort((a, b) => a - b), places, 'the cards are in Setup\'s order');
  });
  it('names the five roles and the five site groups as the code does, and the schema version', () => {
    for (const role of ROLES) assert.ok(readme.includes(role), role);
    for (const group of Object.values(groupNames(''))) assert.ok(readme.includes(group), group);
    assert.match(readme, new RegExp(`schema version ${VERSION}\\b`));
  });
  it('says the site is SharePoint Server, and says nothing that is no longer so', () => {
    assert.match(readme, /SharePoint Server, on premises/);
    assert.doesNotMatch(readme, /ActiveSessionId|one session is live at a time|mail outbox/i);
    assert.doesNotMatch(readme, /Power Automate (flow )?sends/i);
    assert.match(readme, /no Power Automate/i);
    for (const link of ['docs/BACKUP.md', 'docs/ONBOARDING.md', 'docs/MULTI-LIVE.md', 'docs/MAIL.md', 'docs/SHAREPOINT.md', 'QA-TESTING.md']) assert.ok(readme.includes(`(${link}`), link);
  });
  it('is short: a new colleague reads it in one sitting', () => {
    assert.ok(readme.split('\n').length <= 220, `${readme.split('\n').length} lines`);
  });
});
