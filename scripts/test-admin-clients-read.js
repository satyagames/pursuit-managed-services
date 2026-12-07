// Prompt 48: Clients does not settle on an empty list from one empty read. Run: node --test scripts/test-admin-clients-read.js (also part of npm test).
// The rules are in migration/src/lib/admin/list-cache.js; the screen itself is in scripts/migration-tests/clients-empty-read.spec.ts.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import * as cache from '../migration/src/lib/admin/list-cache.js';
import { readQueries, reachOf } from '../migration/src/lib/access/scope.js';

const two = [{ id: 'c-kroger' }, { id: 'c-dominos' }];
const answer = (clients) => [[], clients, [], []];
/** A reader that gives `lists` of clients one after another, and a pause that only counts. */
function reads(...lists) {
  const seen = { reads: 0, pauses: 0 };
  return {
    seen,
    read: async () => answer(lists[Math.min(seen.reads++, lists.length - 1)]),
    wait: async () => { seen.pauses += 1; },
  };
}
const global = { all: true, clientIds: new Set(), sessionIds: new Set(), sessionClients: new Set(), periods: [] };

describe('a first read of no clients', () => {
  beforeEach(() => cache.forgetReads());

  for (const [label, reach] of [['a global role', global], ['a page with no access to go by', null]]) {
    it(`is asked once more for ${label}, and the second answer is the one kept`, async () => {
      const { read, wait, seen } = reads([], two);
      assert.deepEqual((await cache.readClientsAgain(read, reach, wait))[1], two);
      assert.deepEqual(seen, { reads: 2, pauses: 1 });
    });
  }

  it('of a site that has none ends empty after one retry, no more', async () => {
    const { read, wait, seen } = reads([]);
    assert.deepEqual((await cache.readClientsAgain(read, global, wait))[1], []);
    assert.deepEqual(seen, { reads: 2, pauses: 1 });
  });

  it('is not asked again where the first read has clients', async () => {
    const { read, wait, seen } = reads(two);
    await cache.readClientsAgain(read, global, wait);
    assert.deepEqual(seen, { reads: 1, pauses: 0 });
  });

  it('is not asked again for a role that reaches no client: there is nothing to ask', async () => {
    // (A session given with no client on its row: readQueries names no client at all.)
    const reach = reachOf({ status: 'Active', roles: [{ role: 'Producer', scopeType: 'session', sessionId: 's-1' }] });
    assert.equal(reach.all, false);
    assert.deepEqual(readQueries(reach, 'clients'), []);
    const { read, wait, seen } = reads([]);
    await cache.readClientsAgain(read, reach, wait);
    assert.deepEqual(seen, { reads: 1, pauses: 0 });
  });

  it('is not held, so the next visit does not draw an empty list', () => {
    assert.equal(cache.holdRead('clients', answer([]), 0, false), true, 'draw it');
    assert.equal(cache.heldRead('clients', 0), null);
  });

  it('also drops what was held, so the same clients read again are drawn again', () => {
    cache.holdRead('clients', answer(two), 0);
    cache.holdRead('clients', answer([]), 0, false);
    assert.equal(cache.heldRead('clients', 0), null);
    assert.equal(cache.holdRead('clients', answer(two), 0), true);
  });
});
