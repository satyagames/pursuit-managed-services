// Prompt 52, Phase 2: the Clients list as the v2 design draws it (pages 12 to 15): rows with a search, an industry and a status filter, each
// row's status, activities, last live and avatar, the count, and the drawers' industry choices. The rules are lib/admin/clients-list.js and
// lib/admin/client-tags.js (plain JS, no DOM). Run: node --test scripts/test-clients-list.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { activitiesWords, avatarOf, clientCount, clientStatus, filterRows, industryChoices, lastLiveWords } from '../migration/src/lib/admin/clients-list.js';
import { INDUSTRIES } from '../migration/src/lib/admin/client-tags.js';

const row = (id, name, extra = {}, flags = {}) => ({ client: { id, name, slug: id, status: 'active', ...extra }, activities: 0, liveActivities: 0, lastLive: null, liveNow: false, archived: false, ...flags });

describe('the six industries (the owner, 9 Dec 2026)', () => {
  it('are Deloitte\'s, in their order', () => {
    assert.deepEqual([...INDUSTRIES], ['Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care', 'Technology, Media & Telecommunications']);
    assert.ok(Object.isFrozen(INDUSTRIES));
  });

  it('the drawer offers them, and keeps a client\'s own older word as a choice of its own', () => {
    assert.deepEqual(industryChoices(''), [...INDUSTRIES]);
    assert.deepEqual(industryChoices('Consumer'), [...INDUSTRIES]);
    assert.deepEqual(industryChoices('Retail'), [...INDUSTRIES, 'Retail']);
  });
});

describe('a row (design page 14)', () => {
  it('says Live now, Archived or Active', () => {
    assert.deepEqual(clientStatus(row('a', 'A', {}, { liveNow: true })), { kind: 'live', word: 'Live now' });
    assert.deepEqual(clientStatus(row('a', 'A', {}, { archived: true })), { kind: 'archived', word: 'Archived' });
    assert.deepEqual(clientStatus(row('a', 'A')), { kind: 'active', word: 'Active' });
  });

  it('counts its activities and says when it was last live', () => {
    assert.equal(activitiesWords(5, 5), '5 activities · 5 live');
    assert.equal(activitiesWords(1, 0), '1 activity · 0 live');
    assert.equal(lastLiveWords('2026-11-10'), '10 Nov 2026');
    assert.equal(lastLiveWords(null), 'Never');
  });

  it('has an initial and one of two tones, by its place in the list', () => {
    assert.deepEqual(avatarOf("Domino's", 0), { letter: 'D', tone: 1 });
    assert.deepEqual(avatarOf('kroger', 1), { letter: 'K', tone: 2 });
    assert.deepEqual(avatarOf('  ', 2), { letter: '?', tone: 1 });
  });

  it('the count: "2 clients", "1 client"', () => {
    assert.equal(clientCount(2), '2 clients');
    assert.equal(clientCount(1), '1 client');
  });
});

describe('the search and the filters (design page 14)', () => {
  const rows = [
    row('dominos', "Domino's", { industry: 'Consumer', region: 'South' }),
    row('kroger', 'Kroger', { industry: 'Consumer' }, { liveNow: true }),
    row('acme', 'Acme Bank', { industry: 'Financial Services', region: 'West' }, { archived: true }),
  ];
  const ids = (list) => list.map((entry) => entry.client.id);

  it('the search finds a name, a slug, an industry or a region, whatever its case', () => {
    assert.deepEqual(ids(filterRows(rows, { query: 'domino', industry: '', status: '' })), ['dominos']);
    assert.deepEqual(ids(filterRows(rows, { query: 'WEST', industry: '', status: '' })), ['acme']);
    assert.deepEqual(ids(filterRows(rows, { query: 'consumer', industry: '', status: '' })), ['dominos', 'kroger']);
    assert.deepEqual(ids(filterRows(rows, { query: '  ', industry: '', status: '' })), ['dominos', 'kroger', 'acme']);
  });

  it('the industry filter and the status filter (Active, Live now, Archived)', () => {
    assert.deepEqual(ids(filterRows(rows, { query: '', industry: 'Financial Services', status: '' })), ['acme']);
    assert.deepEqual(ids(filterRows(rows, { query: '', industry: '', status: 'live' })), ['kroger']);
    assert.deepEqual(ids(filterRows(rows, { query: '', industry: '', status: 'active' })), ['dominos', 'kroger'], 'a live client is active too');
    assert.deepEqual(ids(filterRows(rows, { query: '', industry: '', status: 'archived' })), ['acme']);
    assert.deepEqual(ids(filterRows(rows, { query: 'kroger', industry: 'Consumer', status: 'archived' })), []);
  });
});
