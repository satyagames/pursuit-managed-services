// The admin's one loader (Prompt 51, Phase C): how a screen that reads through a list gets its rows, as a state machine in plain JS (no DOM, no Svelte;
// scripts/test-loader-core.js). lib/admin/loader.svelte.ts makes it reactive and admin/ui/AsyncPanel.svelte draws its faces.
//
//   idle -> loading (nothing to show yet) -> ready (rows in hand)
//   with a held read (lib/admin/list-cache.js, `key`): idle -> refreshing (the held rows drawn, a read behind them) -> ready
//   a refresh: ready -> refreshing -> ready; an error on the first visit: -> error (whatever was drawn stays drawn)
//
// `settled` is whether a read of this visit (not a held one) has come back, right or wrong. The rule of Prompt 48, for every screen that says what an
// empty answer is (`isEmpty`): an empty answer is not believed from one read; after `pause()` it is read once more and that answer stands (not where
// `again()` is false: Clients, for a role that reaches only some clients), and an empty answer is never held. A refresh that fails rejects and leaves the
// screen as it was (the screen says why, as it did); fail() shows the error face. A screen may word its errors itself (`words` a function); with
// `quiet`, a first read that fails behind held rows keeps them and says nothing (the next read says what is wrong). Two refreshes at once are one
// read, unless a write was sent after that read began. After stop() nothing is drawn and nothing more is read: the read on its way is told to stop
// (its AbortSignal) and a late answer is dropped.

import { heldRead, holdRead } from './list-cache.js';
import { errorText } from './session-notice.js';

/**
 * @template T
 * @param {{
 *   read: (signal: AbortSignal) => Promise<T>,
 *   adopt: (data: T) => void,
 *   words: string | ((cause: unknown) => string),
 *   key?: string,
 *   writes?: () => number,
 *   isEmpty?: (data: T) => boolean,
 *   pause?: () => Promise<void>,
 *   quiet?: boolean,
 *   again?: () => boolean,
 *   onChange?: (core: { state: string, settled: boolean, error: string }) => void,
 * }} options
 */
export function createLoaderCore({ read, adopt, words, key, writes = () => 0, isEmpty, pause = async () => {}, quiet = false, again = () => true, onChange }) {
  const controller = new AbortController();
  const self = { state: 'idle', settled: false, error: '' };
  /** @type {Promise<void> | null} */
  let running = null;
  let runningWrites = 0;
  let had = false;
  const stopped = () => controller.signal.aborted;
  /** What the screen says for `cause`: its own words, or errorText() with its fallback. */
  const say = (cause, fallback = words) => (typeof fallback === 'function' ? fallback(cause) : errorText(cause, fallback));
  const set = (state, error = self.error) => { if (stopped()) return; self.state = state; self.error = error; onChange?.(self); };

  /** One read, and once more after a pause when it is empty; then held (unless empty) and drawn (unless the same as held). */
  async function readFresh() {
    let data = await read(controller.signal);
    if (!stopped() && isEmpty?.(data) && again()) { await pause(); if (!stopped()) data = await read(controller.signal); }
    if (stopped()) return;
    if (!key || holdRead(key, data, writes(), !isEmpty?.(data))) adopt(data);
    had = true;
  }

  function run() {
    runningWrites = writes();
    const done = readFresh().finally(() => { if (running === done) running = null; });
    running = done;
    return done;
  }

  return {
    get state() { return self.state; },
    get settled() { return self.settled; },
    get error() { return self.error; },
    /** The first read of a visit: the held rows at once when there are any, then a fresh read. Never rejects. */
    async load() {
      const held = key ? heldRead(key, writes()) : null;
      if (held) { adopt(/** @type {T} */ (held)); had = true; }
      set(held ? 'refreshing' : 'loading');
      try {
        await run();
        set('ready', '');
      } catch (cause) {
        if (quiet && held) set('ready', '');
        else set('error', say(cause));
      } finally {
        if (!stopped()) self.settled = true;
      }
    },
    /** Read again (after a write, or asked): rejects when it fails, and the screen stays as it was. */
    async refresh() {
      if (stopped()) return;
      if (running && runningWrites === writes()) return running;
      if (running) await running.catch(() => {});
      if (running) return running;
      const before = self.state;
      set(had ? 'refreshing' : 'loading');
      try {
        await run();
        set('ready', '');
      } catch (cause) {
        set(before === 'error' ? 'error' : had ? 'ready' : before);
        throw cause;
      }
    },
    /** Shows the error face for `cause` (a screen whose re-read failed and that says so there). */
    fail(cause, fallback = words) { set('error', say(cause, fallback)); },
    /** The screen is gone: tell the read to stop, and draw nothing more. */
    stop() { controller.abort(); },
  };
}
