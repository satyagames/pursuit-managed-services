// The admin's one loader, reactive (Prompt 51, Phase C): lib/admin/loader-core.js's state machine as Svelte state, started when the screen is drawn
// and stopped when it goes. A screen calls createLoader() while it is set up (where its onMount was) and draws its faces with admin/ui/AsyncPanel.svelte.
// The pause before an empty answer is read once more (Prompt 48) is one wait on the page's own timer (lib/common/page-watch.ts): a hidden tab waits
// until it is shown. The same pattern as lib/setup/setup-state.svelte.ts: state and rules out of the component. Only the admin page imports it.

import { onMount } from 'svelte';
import { createLoaderCore } from './loader-core.js';
import { createPageWatcher } from '../common/page-watch.js';

/** One short wait on the page's own kind of timer (a hidden tab waits until it is shown). */
export const shortWait = (ms = 600) => new Promise<void>((done) => {
  const timer = createPageWatcher({ wait: () => ms, check: async () => { timer.stop(); done(); } });
  timer.start();
});

type Options<T> = {
  /** The read; told to stop (its signal) when the screen goes. */
  read: (signal: AbortSignal) => Promise<T>;
  /** Takes an answer into the screen's state. */
  adopt: (data: T) => void;
  /** The words of an error with none of its own; or the screen's own wording of any error. */
  words: string | ((cause: unknown) => string);
  /** Held in this page's memory under this name (lib/admin/list-cache.js), drawn first on the next visit. */
  key?: string;
  writes?: () => number;
  /** An answer that is not believed from one read (Prompt 48). */
  isEmpty?: (data: T) => boolean;
  /** False: an empty answer is believed from one read (it is still not held); asked at each read. */
  again?: () => boolean;
  /** A first read that fails behind held rows keeps them and says nothing. */
  quiet?: boolean;
  /** The pause before that one more read; shortWait() unless given. */
  pause?: () => Promise<void>;
  /** After the first read of the visit, right or wrong (a screen focuses its heading); not after a later load(). */
  done?: () => void;
  /** False: the screen starts the first read itself (load()). */
  auto?: boolean;
};

export function createLoader<T>({ done, auto = true, pause = () => shortWait(), ...options }: Options<T>) {
  const view = $state({ state: 'idle', settled: false, error: '' });
  const core = createLoaderCore<T>({
    ...options,
    pause,
    onChange: (now) => { view.state = now.state; view.error = now.error; },
  });
  let first = true;
  /** The first read; called again, a read that shows the loading face again (the dashboard's reload). */
  const load = () => core.load().then(() => { view.settled = core.settled; if (first) { first = false; done?.(); } });
  onMount(() => {
    if (auto) void load();
    return () => core.stop();
  });
  return {
    /** idle, loading, ready, refreshing or error. */
    get state() { return view.state; },
    /** Nothing to show yet. */
    get loading() { return view.state === 'loading' || view.state === 'idle'; },
    /** A read of this visit has come back (a held one does not count). */
    get settled() { return view.settled; },
    get error() { return view.error; },
    load,
    refresh: () => core.refresh(),
    fail: (cause: unknown, words?: string) => core.fail(cause, words),
  };
}
