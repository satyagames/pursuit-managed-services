// Prompt 51, Phase C: every admin screen that reads through a list uses the one loader (migration/src/lib/admin/loader.svelte.ts, its faces drawn by
// admin/ui/AsyncPanel.svelte), not a `let loading = $state(...)` of its own. A source scan of migration/src/admin/. The screens not moved yet are
// listed in WAITING, each with why; the list only shrinks: a listed screen that has moved fails too.
// Run: node --test scripts/test-loader-use.js (also part of npm test).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const ADMIN = path.join(ROOT, 'migration', 'src', 'admin');

/** The screens that still declare their own loading flag, and why. */
export const WAITING = {
  'PrintSheet.svelte': 'not moved yet (Phase C goes smallest first)',
  'AuditReview.svelte': 'not moved yet (Phase C goes smallest first)',
  'AdminPeople.svelte': 'not moved yet (Phase C goes smallest first)',
  'ContentQuestions.svelte': 'not moved yet (Phase C goes smallest first)',
  'ClientWorkspace.svelte': 'not moved yet (Phase C goes smallest first)',
  'AdminGuests.svelte': 'not moved yet (Phase C goes smallest first)',
  'LeaderDashboard.svelte': 'not moved yet (Phase C goes smallest first)',
  'AdminResults.svelte': 'not moved yet (Phase C goes smallest first)',
  'AdminContent.svelte': 'not moved yet (Phase C goes smallest first)',
  'AdminClients.svelte': 'not moved yet (Phase C goes smallest first)',
};

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = path.join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const screens = walk(ADMIN).filter((file) => file.endsWith('.svelte'));
const ownFlag = (file) => /\blet\s+loading\s*=\s*\$state\s*\(/.test(readFileSync(file, 'utf8'));

describe('the admin screens read through the one loader', () => {
  it('no screen declares its own loading flag, unless it is waiting with a reason', () => {
    const own = screens.filter(ownFlag).map((file) => path.relative(ADMIN, file).split(path.sep).join('/'));
    assert.deepEqual(own.filter((name) => !(name in WAITING)), [], 'use createLoader() and AsyncPanel (lib/admin/loader.svelte.ts)');
  });

  it('a waiting screen that has moved leaves the list (it only shrinks)', () => {
    const moved = Object.keys(WAITING).filter((name) => !ownFlag(path.join(ADMIN, name)));
    assert.deepEqual(moved, [], 'take these out of WAITING');
  });

  it('a screen on the loader draws its faces with AsyncPanel', () => {
    const users = screens.filter((file) => /\bcreateLoader\s*\(/.test(readFileSync(file, 'utf8')));
    assert.ok(users.length > 0);
    for (const file of users) assert.match(readFileSync(file, 'utf8'), /<AsyncPanel\b/, `${path.basename(file)} uses the loader without AsyncPanel`);
  });
});
