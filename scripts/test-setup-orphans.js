// Prompt 50, Phase C: Setup's Cleanup finds orphans, items that point to a session, client, activity or question that no longer exists, read-only first
// (lib/setup/orphans.js, one rule per list, with the lists a session delete owns and keeps, lib/admin/session-delete.js, as the source of what points
// where), and deletes them through the safety pattern (lib/setup/cleanup-tools.js). Every list that names a session or a client is either scanned or
// kept on purpose, with a reason; the scan finds the fixtures and nothing else, never the live session's; the delete removes only what the scan found.
// Run: node --test scripts/test-setup-orphans.js (also part of npm test).
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import * as ds from '../migration/src/lib/data/dataService.js';
import { LISTS } from '../migration/src/lib/schema/pms-schema.js';
import { KEPT, SESSION_OWNED } from '../migration/src/lib/admin/session-delete.js';
import { samplePack } from '../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../migration/src/lib/setup/seed.js';
import { ORPHAN_KEPT, ORPHAN_RULES, findOrphans, orphanPhrase, orphanWords } from '../migration/src/lib/setup/orphans.js';
import { runOrphanDelete, scanOrphans } from '../migration/src/lib/setup/cleanup-tools.js';
import { createSharePointFake } from './sharepoint-fake.js';

const realFetch = globalThis.fetch;
const FAST = { gapMs: 0 };

/** Every list with a column that names a session or a client, and those columns. */
const pointing = (lists) => Object.entries(lists).flatMap(([key, { fields }]) => Object.keys(fields).filter((field) => /(session|client)id$/i.test(field)).map((field) => `${key}.${field}`));
const known = () => new Set([...ORPHAN_RULES.map((rule) => `${rule.list}.${rule.field}`), ...ORPHAN_KEPT.map((entry) => `${entry.list}.${entry.field}`)]);

describe('what the orphans scan looks at (Prompt 50, Phase C)', () => {
  it('every column that names a session or a client is scanned or kept on purpose, with a reason; nothing is both', () => {
    const covered = known();
    // (A list's own key is its id: a session's summary is keyed by its session's id, so its rule is on `id`.)
    for (const column of pointing(LISTS)) {
      const [list] = column.split('.');
      assert.ok(covered.has(column) || ORPHAN_RULES.some((rule) => rule.list === list), `${column} names a session or a client: add a rule to ORPHAN_RULES or a reason to ORPHAN_KEPT`);
    }
    for (const entry of ORPHAN_KEPT) assert.ok(entry.why.length > 20, `${entry.list} says why it is kept`);
    const scanned = ORPHAN_RULES.map((rule) => rule.list);
    assert.deepEqual(ORPHAN_KEPT.filter((entry) => scanned.includes(entry.list)), [], 'nothing is both scanned and kept');
  });

  it('the check can fail: a new list naming a session, in neither, is found', () => {
    const lists = { ...LISTS, newthing: { title: 'PMSNewThing', fields: { id: { column: 'AppId' }, sessionId: { column: 'SessionId' } } } };
    const scanned = new Set(ORPHAN_RULES.map((rule) => rule.list));
    assert.deepEqual(pointing(lists).filter((column) => !known().has(column) && !scanned.has(column.split('.')[0])), ['newthing.sessionId']);
  });

  it('a session delete\'s lists are the source: every list it owns is scanned, every list it keeps is kept', () => {
    for (const { list } of SESSION_OWNED) assert.ok(ORPHAN_RULES.some((rule) => rule.list === list), `${list}, which a session delete owns, is scanned`);
    for (const { list } of KEPT) assert.ok(ORPHAN_KEPT.some((entry) => entry.list === list), `${list}, which a session delete keeps, is kept`);
  });

  it('children before parents, in the order they are deleted', () => {
    assert.deepEqual(ORPHAN_RULES.map((rule) => rule.list),
      ['responses', 'uservisitlogs', 'tracks', 'visitorroster', 'qrtokens', 'sessionsummary', 'sessions', 'options', 'questions', 'sections']);
  });
});

describe('the rules, on fixtures (Prompt 50, Phase C)', () => {
  const index = {
    clients: [{ id: 'c-a' }],
    sessions: [{ id: 's-ok', clientId: 'c-a' }, { id: 's-lost', clientId: 'c-gone' }, { id: 's-live', clientId: 'c-gone' }],
    sections: [{ id: 'a-ok', clientId: 'c-a' }, { id: 'a-lost', clientId: 'c-gone' }, { id: 'a-shared', clientId: '' }],
    questions: [{ id: 'q-ok', sectionId: 'a-ok' }, { id: 'q-of-lost', sectionId: 'a-lost' }, { id: 'q-gone', sectionId: 'a-nowhere' }],
    options: [{ id: 'o-ok', questionId: 'q-ok' }, { id: 'o-of-lost', questionId: 'q-of-lost' }, { id: 'o-gone', questionId: 'q-nowhere' }],
    tracks: [{ id: 't-ok', sessionId: 's-ok' }, { id: 't-gone', sessionId: 's-deleted' }, { id: 't-of-lost', sessionId: 's-lost' }, { id: 't-live', sessionId: 's-live' }],
    uservisitlogs: [{ id: 'v-gone', sessionId: 's-deleted' }],
    visitorroster: [{ id: 'g-ok', sessionId: 's-ok' }, { id: 'g-gone', sessionId: 's-deleted' }],
    qrtokens: [{ id: 'code-gone', sessionId: 's-deleted' }, { id: 'code-ok', sessionId: 's-ok' }],
    sessionsummary: [{ id: 's-ok' }, { id: 's-deleted' }],
  };

  it('finds what points nowhere, and what hangs from something that does, and nothing else; never the live session or what is its', () => {
    const found = findOrphans(index, { liveSessionIds: ['s-live'] });
    assert.deepEqual(found.lists, {
      responses: [], uservisitlogs: ['v-gone'], tracks: ['t-gone', 't-of-lost'], visitorroster: ['g-gone'], qrtokens: ['code-gone'], sessionsummary: ['s-deleted'],
      sessions: ['s-lost'], options: ['o-of-lost', 'o-gone'], questions: ['q-of-lost', 'q-gone'], sections: ['a-lost'],
    });
    assert.deepEqual(found.goneSessions.sort(), ['s-deleted', 's-lost'], 'the sessions whose answers are looked for');
    assert.equal(found.count, 12);
  });

  it('a clean site has none', () => {
    const clean = { ...index, sessions: [index.sessions[0]], sections: [index.sections[0], index.sections[2]], questions: [index.questions[0]], options: [index.options[0]], tracks: [index.tracks[0]], uservisitlogs: [], visitorroster: [index.visitorroster[0]], qrtokens: [index.qrtokens[1]], sessionsummary: [index.sessionsummary[0]] };
    assert.equal(findOrphans(clean, { liveSessionIds: [] }).count, 0);
  });

  it('in words: counts per list, and a few ids of each to look at; the widest tool\'s phrase is the list prefix', () => {
    const found = findOrphans(index, { liveSessionIds: ['s-live'] });
    const words = orphanWords(found);
    assert.equal(words.summary, '12 orphans: 1 visit log entry, 2 iPads, 1 guest, 1 guest code, 1 dashboard summary, 1 session, 2 answer options, 2 questions, 1 activity');
    assert.deepEqual(words.lists.find((entry) => entry.list === 'tracks'), { list: 'tracks', what: 'iPads', count: 2, sample: ['t-gone', 't-of-lost'] });
    assert.equal(orphanPhrase('PMS3'), 'PMS3');
    assert.equal(orphanPhrase(''), 'DELETE ORPHANS');
  });
});

// ---- On the mocked SharePoint ----------------------------------------------------------------------------------------------------------------------

const GONE = 'kroger-2025-05-05';

describe('Cleanup on the mocked SharePoint (Prompt 50, Phase C)', () => {
  let fake;
  beforeEach(async () => {
    fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await seedPack(ds, samplePack());
    await ds.activateClient('c-dominos', '2026-12-08');
    await ds.beginVisit(crypto.randomUUID(), 'dominos-2026-12-08', 'c-dominos');
    // A session deleted long ago by hand, its items left behind; an activity of a client that is gone, with a question and an option.
    fake.add('tracks', { AppId: 't-gone', Title: 't-gone', SessionId: GONE, ClientId: 'c-kroger' });
    fake.add('responses', { AppId: 't-gone', Title: 't-gone', SessionId: GONE, TrackId: 't-gone', ClientId: 'c-kroger', ResponsesJson: '[]' });
    fake.add('qrtokens', { AppId: 'code-gone', Title: 'code-gone', SessionId: GONE, ClientId: 'c-kroger', Used: false });
    fake.add('sections', { AppId: 'a-lost', Title: 'Lost', ClientId: 'c-nobody', QuestionIds: '["q-lost"]' });
    fake.add('questions', { AppId: 'q-lost', Title: 'q-lost', SectionId: 'a-lost', QuestionType: 'single-select', Prompt: 'Lost?' });
    fake.add('options', { AppId: 'o-lost', Title: 'o-lost', QuestionId: 'q-lost', Label: 'Yes' });
    fake.reset();
  });
  after(() => { globalThis.fetch = realFetch; ds.configure({ baseUrl: '/api' }); });

  it('the scan finds the fixtures and nothing else, reads only, and never the live session\'s items', async () => {
    const found = await scanOrphans();
    assert.deepEqual(Object.fromEntries(Object.entries(found.lists).filter(([, ids]) => ids.length)), {
      responses: ['t-gone'], tracks: ['t-gone'], qrtokens: ['code-gone'], options: ['o-lost'], questions: ['q-lost'], sections: ['a-lost'],
    });
    assert.equal(found.count, 6);
    assert.equal(fake.writes().length, 0);
  });

  it('Delete orphans removes exactly what the scan found; a second scan finds none', async () => {
    const before = { tracks: (await ds.readLists([{ list: 'tracks' }]))[0].length, sections: (await ds.readLists([{ list: 'sections' }]))[0].length };
    const result = await runOrphanDelete(await scanOrphans(), FAST);
    assert.equal(result.state, 'done', result.words);
    assert.equal(result.words, 'Deleted 6 orphans. Nothing is left.');
    assert.equal((await ds.readLists([{ list: 'tracks' }]))[0].length, before.tracks - 1);
    assert.equal((await ds.readLists([{ list: 'sections' }]))[0].length, before.sections - 1);
    assert.equal((await scanOrphans()).count, 0);
    assert.ok(fake.writes().every((entry) => ORPHAN_RULES.some((rule) => rule.list === entry.list)));
  });

  it('a recheck that finds other numbers stops before anything is deleted', async () => {
    const preview = await scanOrphans();
    fake.add('tracks', { AppId: 't-late', Title: 't-late', SessionId: GONE, ClientId: 'c-kroger' });
    const result = await runOrphanDelete(preview, FAST);
    assert.equal(result.state, 'changed');
    assert.equal(fake.writes().length, 0);
  });

  it('a 403 names the list and stops there', async () => {
    const refusing = { ...ds, deleteByKey: async (name, key) => { if (name === 'qrtokens') throw Object.assign(new Error('refused'), { status: 403 }); return ds.deleteByKey(name, key); } };
    const result = await runOrphanDelete(await scanOrphans(), { ...FAST, data: refusing });
    assert.equal(result.state, 'refused');
    assert.match(result.words, new RegExp(`^Your account may not delete items in ${ds.sharePointListTitles().qrtokens}, so the delete stopped there\\.`));
    assert.ok((await ds.readLists([{ list: 'sections' }]))[0].some((each) => each.id === 'a-lost'), 'the lists after it are not touched');
  });
});
