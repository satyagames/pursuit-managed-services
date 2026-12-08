// Prompt 51, Phase C: the admin's one loader, its rules in plain node. migration/src/lib/admin/loader-core.js is the state machine every admin screen
// that reads through a list uses (lib/admin/loader.svelte.ts wraps it for Svelte; admin/ui/AsyncPanel.svelte draws its faces). What it must hold:
// the held read drawn first and the fresh one behind it; Prompt 48's rule that an empty answer is read once more, after a pause, before it is believed,
// and is never held; an error keeps what was drawn; two refreshes at once are one read; an answer after stop() is dropped.
// Run: node --test scripts/test-loader-core.js (also part of npm test).
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createLoaderCore } from '../migration/src/lib/admin/loader-core.js';
import { forgetReads, heldRead, holdRead } from '../migration/src/lib/admin/list-cache.js';

/** A reader that answers `answers` one after another (an Error is thrown), and counts its reads, pauses and adoptions. */
function harness(answers, options = {}) {
  const seen = { reads: 0, pauses: 0, adopted: [], states: [] };
  const writes = { count: 0 };
  const core = createLoaderCore({
    read: async () => {
      const answer = answers[Math.min(seen.reads++, answers.length - 1)];
      await Promise.resolve();
      if (answer instanceof Error) throw answer;
      return answer;
    },
    adopt: (data) => { seen.adopted.push(data); },
    pause: async () => { seen.pauses += 1; },
    words: 'Could not load the list.',
    writes: () => writes.count,
    onChange: (state) => { seen.states.push(state.state); },
    ...options,
  });
  return { core, seen, writes };
}
const isEmpty = (rows) => rows.length === 0;

describe('the loader core', () => {
  beforeEach(() => forgetReads());

  it('a first visit with nothing held: loading, then ready with the answer, and settled', async () => {
    const { core, seen } = harness([['a']]);
    assert.equal(core.state, 'idle');
    assert.equal(core.settled, false);
    const loading = core.load();
    assert.equal(core.state, 'loading');
    await loading;
    assert.equal(core.state, 'ready');
    assert.equal(core.settled, true);
    assert.deepEqual(seen.adopted, [['a']]);
    assert.deepEqual(seen.states, ['loading', 'ready']);
  });

  it('cached then fresh: the held read is drawn at once (refreshing), the fresh one replaces it only when it differs', async () => {
    holdRead('list', ['old'], 0);
    const { core, seen } = harness([['new']], { key: 'list' });
    const loading = core.load();
    assert.equal(core.state, 'refreshing', 'data in hand, a read behind it');
    assert.deepEqual(seen.adopted, [['old']]);
    assert.equal(core.settled, false, 'a held read is not a settled one');
    await loading;
    assert.deepEqual(seen.adopted, [['old'], ['new']]);
    assert.equal(core.settled, true);
    assert.deepEqual(heldRead('list', 0), ['new'], 'the fresh read is held');

    const same = harness([['new']], { key: 'list' });
    await same.core.load();
    assert.deepEqual(same.seen.adopted, [['new']], 'the same answer again is not drawn twice');
  });

  it('a held read is not used once a write has been sent', async () => {
    holdRead('list', ['old'], 0);
    const { core, seen, writes } = harness([['new']], { key: 'list' });
    writes.count = 1;
    const loading = core.load();
    assert.equal(core.state, 'loading');
    await loading;
    assert.deepEqual(seen.adopted, [['new']]);
  });

  it('empty, then read once more after a pause, then empty: the second answer stands, and it is not held', async () => {
    const { core, seen } = harness([[], []], { key: 'list', isEmpty });
    await core.load();
    assert.equal(seen.reads, 2);
    assert.equal(seen.pauses, 1);
    assert.deepEqual(seen.adopted, [[]]);
    assert.equal(core.state, 'ready');
    assert.equal(heldRead('list', 0), null, 'an empty answer is never held');
  });

  it('empty, then read once more, then rows: the rows are drawn and held', async () => {
    const { core, seen } = harness([[], ['a', 'b']], { key: 'list', isEmpty });
    await core.load();
    assert.equal(seen.reads, 2);
    assert.deepEqual(seen.adopted, [['a', 'b']]);
    assert.deepEqual(heldRead('list', 0), ['a', 'b']);
  });

  it('an answer with rows is believed at once; with no isEmpty an empty answer is too', async () => {
    const rows = harness([['a']], { isEmpty });
    await rows.core.load();
    assert.equal(rows.seen.reads, 1);
    const plain = harness([[]]);
    await plain.core.load();
    assert.equal(plain.seen.reads, 1);
    assert.equal(plain.seen.pauses, 0);
  });

  it('an empty answer is read once more on a refresh too (Prompt 48: every read of Clients), never twice', async () => {
    const { core, seen } = harness([['a'], [], [], []], { isEmpty });
    await core.load();
    await core.refresh();
    assert.equal(seen.reads, 3);
    assert.equal(seen.pauses, 1);
    assert.deepEqual(seen.adopted, [['a'], []]);
  });

  it('an error on the first visit: the error state with its words, settled, and nothing thrown', async () => {
    const { core, seen } = harness([new Error('The list is gone.')]);
    await core.load();
    assert.equal(core.state, 'error');
    assert.equal(core.error, 'The list is gone.');
    assert.equal(core.settled, true);
    assert.deepEqual(seen.adopted, []);
  });

  it('an error keeps what was held and drawn', async () => {
    holdRead('list', ['old'], 0);
    const { core, seen } = harness([new Error('Offline.')], { key: 'list' });
    await core.load();
    assert.equal(core.state, 'error');
    assert.equal(core.error, 'Offline.');
    assert.deepEqual(seen.adopted, [['old']], 'the held rows stay drawn');
    assert.deepEqual(heldRead('list', 0), ['old']);
  });

  it('again() false: an empty answer is believed from one read (a role that reaches only some clients), and still not held', async () => {
    const { core, seen } = harness([[], ['a']], { key: 'list', isEmpty, again: () => false });
    await core.load();
    assert.equal(seen.reads, 1);
    assert.equal(seen.pauses, 0);
    assert.deepEqual(seen.adopted, [[]]);
    assert.equal(heldRead('list', 0), null, 'an empty answer is never held');
  });

  it('quiet: an error behind held rows keeps them and says nothing (Content); with nothing held it is said', async () => {
    holdRead('list', ['old'], 0);
    const { core, seen } = harness([new Error('Offline.')], { key: 'list', quiet: true });
    await core.load();
    assert.equal(core.state, 'ready');
    assert.equal(core.error, '');
    assert.equal(core.settled, true);
    assert.deepEqual(seen.adopted, [['old']]);
    forgetReads();
    const bare = harness([new Error('Offline.')], { key: 'list', quiet: true });
    await bare.core.load();
    assert.equal(bare.core.state, 'error');
    assert.equal(bare.core.error, 'Offline.');
  });

  it('a refresh that fails rejects and leaves the screen as it was; fail() shows the error face', async () => {
    const { core } = harness([['a'], new Error('Busy.')]);
    await core.load();
    await assert.rejects(core.refresh(), /Busy/);
    assert.equal(core.state, 'ready');
    assert.equal(core.error, '');
    core.fail(new Error('Busy.'), 'Could not read the list again.');
    assert.equal(core.state, 'error');
    assert.equal(core.error, 'Busy.');
  });

  it('a refresh that succeeds after an error clears it', async () => {
    const { core } = harness([new Error('Offline.'), ['a']]);
    await core.load();
    await core.refresh();
    assert.equal(core.state, 'ready');
    assert.equal(core.error, '');
  });

  it('refresh while refreshing collapses to one read; a write sent meanwhile asks for one more', async () => {
    const { core, seen, writes } = harness([['a'], ['b'], ['c'], ['d']]);
    await core.load();
    const one = core.refresh();
    assert.equal(core.state, 'refreshing');
    const two = core.refresh();
    await Promise.all([one, two]);
    assert.equal(seen.reads, 2, 'one read for both');

    const three = core.refresh();
    writes.count += 1;
    const four = core.refresh();
    await Promise.all([three, four]);
    assert.equal(seen.reads, 4, 'the write came after the read began: one more read');
    assert.deepEqual(seen.adopted.at(-1), ['d']);
  });

  it('an answer after stop() is dropped, and the read is told to stop', async () => {
    let signal;
    let release;
    const core = createLoaderCore({
      read: (given) => { signal = given; return new Promise((resolve) => { release = resolve; }); },
      adopt: () => { throw new Error('nothing is drawn after stop()'); },
      words: 'x',
    });
    const loading = core.load();
    core.stop();
    assert.equal(signal.aborted, true);
    release(['late']);
    await loading;
    assert.equal(core.state, 'loading', 'nothing changes once stopped');
  });

  it('the error words: the fallback for an error with no message of its own', async () => {
    const { core } = harness([], { words: 'Could not load the list.', read: async () => { throw { status: 500 }; } });
    await core.load();
    assert.equal(core.error, 'Could not load the list.');
  });

  it('a screen may word its errors itself (words as a function of the cause)', async () => {
    const refusal = Object.assign(new Error('403 on the list'), { kind: 'permission', listTitle: 'PMSClients', method: 'GET' });
    const { core } = harness([], { words: (cause) => (cause instanceof Error ? cause.message : 'Could not build the sheet.'), read: async () => { throw refusal; } });
    await core.load();
    assert.equal(core.error, '403 on the list', 'its own words, not the permission sentence of errorText');
  });

  it('a refresh after stop() reads nothing', async () => {
    const { core, seen } = harness([['a'], ['b']]);
    await core.load();
    core.stop();
    await core.refresh();
    assert.equal(seen.reads, 1);
  });

  it('load() again (the dashboard reloads): the loading face again, a fresh read, and an old error cleared on success', async () => {
    const { core, seen } = harness([new Error('Offline.'), ['a']]);
    await core.load();
    assert.equal(core.state, 'error');
    const again = core.load();
    assert.equal(core.state, 'loading');
    await again;
    assert.equal(core.state, 'ready');
    assert.equal(core.error, '');
    assert.deepEqual(seen.adopted, [['a']]);
  });
});
