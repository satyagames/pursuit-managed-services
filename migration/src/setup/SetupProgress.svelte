<script lang="ts">
  // Work that is running on Setup (Prompt 50, Phase B): one bar fixed to the foot of the window while it runs, saying what is running, how far it has
  // got as a number ("12 of 40", never only a bar), and Stop. Its number is said politely at most every few seconds, so a screen reader is not flooded.
  import { onDestroy } from 'svelte';
  import { progressWords } from '../lib/setup/destructive.js';

  let { what, done, total, stopping = false, onStop }: { what: string; done: number; total: number; stopping?: boolean; onStop: () => void } = $props();

  /** How often the number is said, at most. */
  const SAY_EVERY_MS = 4000;
  let said = $state('');
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const words = `${what}: ${progressWords({ done, total })}`;
    const wait = SAY_EVERY_MS - (Date.now() - last);
    clearTimeout(timer);
    if (wait <= 0 || done === total) { said = words; last = Date.now(); } else timer = setTimeout(() => { said = words; last = Date.now(); }, wait);
  });
  onDestroy(() => clearTimeout(timer));
</script>

<div class="setup-running" role="group" aria-label="Running" data-testid="setup-running">
  <p class="setup-running__what">{what}: <strong data-testid="setup-progress">{progressWords({ done, total })}</strong></p>
  <progress class="setup-running__bar" max={Math.max(total, 1)} value={done} aria-hidden="true"></progress>
  <button class="btn" type="button" onclick={onStop} disabled={stopping}>{stopping ? 'Stopping...' : 'Stop'}</button>
  <p class="sr-only" role="status" aria-live="polite">{said}</p>
</div>
