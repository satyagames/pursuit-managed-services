<script lang="ts" generics="P extends { count: number; words: string; refused: string }">
  // The one safety pattern on Setup (Prompt 50, Phase B), drawn: its rules are lib/setup/destructive.js. First a preview that only reads (what would
  // go, in counts); then the backup line (required: the button stays off until a backup was downloaded in this visit; else a nudge); then the exact
  // phrase to type; then the button, which says what it does and is described by the preview. The run is the tool's: it reads again just before it
  // writes ('changed' shows the new numbers and asks for the phrase again), it is paced, Stop ends it part way, and Run again previews what is left. The
  // report says what was done and what is left, and goes to the Activity record. One action runs at a time on the page (page.busy).
  import { untrack } from 'svelte';
  import { DANGER, gate, initial, next, type Preview } from '../lib/setup/destructive.js';
  import { message, page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupProgress from './SetupProgress.svelte';

  type Outcome = { state: 'done' | 'stopped' | 'refused' | 'changed'; words: string };
  type Control = { signal: AbortSignal; onProgress: (step: { done: number; total: number }) => void };

  let {
    what, label, phrase = () => null, backup = () => 'none', preview, run, tone = 'danger', allowed = true, auto = false, previewLabel = 'Show what would go',
    onFinished = () => {}, testid,
  }: {
    /** What is running, for the bar and the Activity record ("Delete sessions"). */
    what: string;
    label: (found: P) => string;
    phrase?: (found: P) => string | null;
    backup?: (found: P) => 'required' | 'nudge' | 'none';
    preview: () => Promise<P>;
    run: (found: P, control: Control) => Promise<Outcome>;
    tone?: 'danger' | 'primary';
    /** False when the person may not use the tool (lib/setup/destructive.js manageGate): every button is off. */
    allowed?: boolean;
    /** Preview as soon as it is drawn (a row's Delete data...). */
    auto?: boolean;
    previewLabel?: string;
    onFinished?: (outcome: Outcome) => void;
    testid: string;
  } = $props();

  const uid = $props.id();
  let flow = $state(initial());
  let found = $state<P | null>(null);
  let stopper: AbortController | null = null;
  let stopping = $state(false);

  const needs = $derived(found ? backup(found) : 'none');
  const asked = $derived(found ? phrase(found) : null);
  const open = $derived(gate({
    preview: found as Preview | null, typed: flow.typed, phrase: asked, backup: needs, backupTaken: page.backupAt !== null, running: flow.step === 'running',
  }));
  const settled = $derived(flow.step === 'done' || flow.step === 'stopped' || flow.step === 'refused' || flow.step === 'failed');

  async function look() {
    if (page.busy || !allowed) return;
    page.busy = true;
    flow = next(flow, { type: 'preview' });
    found = null;
    try {
      found = await preview();
      flow = next(flow, { type: 'previewed', preview: found });
    } catch (cause) {
      flow = next(flow, { type: 'failed', words: `Could not read what would go: ${message(cause)}` });
    } finally {
      page.busy = false;
    }
  }

  async function go() {
    if (!found || !open.allowed || page.busy) return;
    page.busy = true;
    stopper = new AbortController();
    stopping = false;
    flow = next(flow, { type: 'run' });
    let ended: Outcome | null = null;
    try {
      const outcome = await run(found, { signal: stopper.signal, onProgress: ({ done, total }) => { flow = next(flow, { type: 'progress', done, total }); } });
      if (outcome.state === 'changed') {
        found = await preview();
        flow = next(flow, { type: 'finished', outcome: { ...outcome, preview: found } });
      } else {
        flow = next(flow, { type: 'finished', outcome });
      }
      record(what, outcome.words, outcome.state === 'done' ? 'ok' : outcome.state);
      ended = outcome;
    } catch (cause) {
      const words = `${what} stopped with an error: ${message(cause)}`;
      flow = next(flow, { type: 'failed', words });
      record(what, words, 'failed');
    } finally {
      stopper = null;
      page.busy = false;
    }
    // (After the page is free again: the card reads its list again.)
    if (ended) onFinished(ended);
  }

  function stop() { stopping = true; stopper?.abort(); }

  /** The backup line leads to Backup: its heading takes the focus, as the rail's links do. */
  function toBackup(event: MouseEvent) {
    const heading = document.getElementById('backup-heading');
    if (!heading) return;
    event.preventDefault();
    heading.scrollIntoView({ block: 'start' });
    heading.focus();
  }

  untrack(() => { if (auto) void look(); });
</script>

<div class="setup-destructive" data-testid={testid}>
  {#if !found || settled}
    <div class="setup-actions">
      <button class="btn" type="button" onclick={() => void look()} disabled={!allowed || page.busy}>
        {flow.step === 'stopped' || flow.step === 'refused' ? 'Run again' : previewLabel}
      </button>
    </div>
  {/if}
  {#if flow.step === 'previewing'}<p class="setup-status" role="status">Reading what would go...</p>{/if}
  {#if found && (flow.step === 'ready' || flow.step === 'running')}
    <p id="{uid}-preview" class="setup-preview" data-testid="{testid}-preview">{found.words}</p>
  {/if}
  {#if found && flow.step === 'ready'}
    {#if found.refused}
      <p class="setup-status setup-status--error" role="status">{found.refused}</p>
    {:else if found.count > 0}
      {#if needs !== 'none'}
        <p class="setup-backup" class:setup-backup--required={needs === 'required'} data-testid="{testid}-backup"><a href="#backup-heading" onclick={toBackup}>{DANGER.nudge}</a>{needs === 'required' ? DANGER.required.slice(DANGER.nudge.length) : ''}</p>
      {/if}
      {#if asked}
        <label class="setup-phrase" for="{uid}-phrase">Type <strong class="setup-phrase__words">{asked}</strong> to confirm.</label>
        <input
          id="{uid}-phrase" class="setup-phrase__input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value={flow.typed}
          oninput={(event) => { flow = next(flow, { type: 'type', typed: (event.currentTarget as HTMLInputElement).value }); }}
          disabled={!allowed} data-testid="{testid}-phrase"
        />
      {/if}
      <div class="setup-actions">
        <button
          class="btn {tone === 'danger' ? 'btn--danger' : 'btn--primary'}" type="button" onclick={() => void go()} disabled={!allowed || !open.allowed || page.busy}
          aria-describedby="{uid}-preview{open.why ? ` ${uid}-why` : ''}" data-testid="{testid}-run"
        >{label(found)}</button>
      </div>
      {#if open.why}<p id="{uid}-why" class="setup-why">{open.why}</p>{/if}
    {/if}
  {/if}
  {#if flow.words}
    <p class="setup-status" class:setup-status--success={flow.step === 'done'} class:setup-status--error={flow.step === 'failed' || flow.step === 'refused'} role="status" data-testid="{testid}-report">{flow.words}</p>
  {/if}
  {#if flow.step === 'running'}
    <SetupProgress {what} done={flow.progress?.done ?? 0} total={flow.progress?.total ?? found?.count ?? 0} {stopping} onStop={stop} />
  {/if}
</div>
